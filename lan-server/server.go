package main

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	stdhtml "html"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

//go:embed all:web
var webFS embed.FS

//go:embed shim.js
var shimJS []byte

const (
	cookieName  = "arh_chemo"
	idleLimit   = 20 * time.Minute // หน้าเว็บล็อกเองที่ 15 นาที นี่คือชั้นสำรองฝั่งเครื่องแม่
	sessionMax  = 12 * time.Hour
	maxCommit   = 8 << 20
	maxBlob     = 25 << 20
	streamQueue = 256
)

var userRe = regexp.MustCompile(`^[a-z0-9._-]{3,30}$`)

type session struct {
	user    User
	created time.Time
	seen    time.Time
	stop    chan struct{} // ปิดเมื่อออกจากระบบ เพื่อตัดสายข้อมูลสดทันที
}

type failRec struct {
	n     int
	until time.Time
}

type stream struct {
	ch   chan []byte
	user string
}

type Server struct {
	st       *Store
	page     []byte
	csp      string
	port     int
	mu       sync.Mutex
	sess     map[string]*session
	fails    map[string]*failRec
	streams  map[*stream]bool
	done     map[string][]byte // ผลของคำสั่งบันทึกล่าสุด กันบันทึกซ้ำเมื่อเครือข่ายหลุดแล้วส่งใหม่
	doneList []string
	commitMu sync.Mutex
	hashing  chan struct{} // จำกัดการคำนวณรหัสผ่านพร้อมกัน
}

// buildPage เติมส่วนเชื่อมเครื่องแม่เข้าไปในไฟล์แอปตัวเดิม โดยไม่แก้สูตรหรือ protocol ใดๆ
// ถ้าโครงของแอปเปลี่ยนจนหาจุดต่อไม่เจอ ให้หยุดทันที ดีกว่าเปิดแอปที่บันทึกไม่ลงเครื่องแม่
func buildPage(html []byte) ([]byte, error) {
	rep := func(old, new string) error {
		if n := bytes.Count(html, []byte(old)); n != 1 {
			return fmt.Errorf("ไฟล์แอปไม่ตรงรุ่น: พบจุดต่อ %q จำนวน %d แห่ง (ต้องมี 1)", old, n)
		}
		html = bytes.Replace(html, []byte(old), []byte(new), 1)
		return nil
	}
	if err := rep(` S.db=db;$("#st")`, ` S.db=db=window.LAN_DB;$("#st")`); err != nil {
		return nil, err
	}
	if err := rep("gate().then(init);", string(shimJS)+"\ngate().then(init);"); err != nil {
		return nil, err
	}
	// เบราว์เซอร์คิด hash ของสคริปต์จาก LF เสมอ แต่ไฟล์ที่ดึงบน Windows (รวม shim.js) อาจเป็น CRLF
	return bytes.ReplaceAll(html, []byte("\r\n"), []byte("\n")), nil
}

var (
	scriptRe  = regexp.MustCompile(`(?s)<script>(.*?)</script>`)
	handlerRe = regexp.MustCompile(`\son[a-z]+="([^"]*)"`)
)

// scriptPolicy อนุญาตเฉพาะสคริปต์ที่อยู่ในไฟล์แอปตอนเปิดโปรแกรม
// สคริปต์ที่มีคนฝังมากับข้อมูล (ชื่อผู้ป่วย หมายเหตุยา ฯลฯ) จึงไม่ทำงาน แม้แอปลืม escape
func scriptPolicy(page []byte) (string, error) {
	src := []string{"script-src 'self' 'unsafe-hashes'"}
	seen := map[string]bool{}
	add := func(b string) {
		h := sha256.Sum256([]byte(b))
		if v := "'sha256-" + base64.StdEncoding.EncodeToString(h[:]) + "'"; !seen[v] {
			seen[v] = true
			src = append(src, v)
		}
	}
	for _, m := range scriptRe.FindAllSubmatch(page, -1) {
		add(string(m[1]))
	}
	for _, m := range handlerRe.FindAllSubmatch(page, -1) {
		if bytes.Contains(m[1], []byte("${")) {
			return "", fmt.Errorf("ไฟล์แอปมีคำสั่งในปุ่มที่ประกอบจากข้อมูล (%s) ใช้ในวงแลนไม่ได้ ให้เปลี่ยนเป็น data- และผูกคำสั่งในสคริปต์", m[0])
		}
		add(stdhtml.UnescapeString(string(m[1])))
	}
	return strings.Join(src, " "), nil
}

func newServer(st *Store, appFile string, port int) (*Server, error) {
	html, err := webFS.ReadFile("web/index.html")
	if appFile != "" {
		html, err = os.ReadFile(appFile)
	}
	if err != nil {
		return nil, err
	}
	page, err := buildPage(html)
	if err != nil {
		return nil, err
	}
	csp, err := scriptPolicy(page)
	if err != nil {
		return nil, err
	}
	s := &Server{st: st, page: page, csp: csp, port: port, sess: map[string]*session{}, fails: map[string]*failRec{}, streams: map[*stream]bool{},
		done: map[string][]byte{}, hashing: make(chan struct{}, 2)}
	st.onCommit = func(d []Doc) { s.broadcast(map[string]any{"docs": d}) }
	return s, nil
}

/* ---------- ตัวช่วย ---------- */

func writeJSON(w http.ResponseWriter, code int, v any) {
	b, _ := json.Marshal(v)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	w.Write(b)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		fail(w, 415, "ต้องเป็น JSON")
		return false
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxCommit)).Decode(v); err != nil {
		fail(w, 400, "ข้อมูลที่ส่งมาไม่ถูกต้อง")
		return false
	}
	return true
}

func remoteIP(r *http.Request) net.IP {
	h, _, _ := net.SplitHostPort(r.RemoteAddr)
	return net.ParseIP(h)
}

// isServerPC บอกว่าคำขอมาจากหน้าจอของเครื่องแม่เองหรือไม่
func isServerPC(r *http.Request) bool {
	ip := remoteIP(r)
	return ip != nil && (ip.IsLoopback() || slices.ContainsFunc(lanIPs(), ip.Equal))
}

func (s *Server) current(r *http.Request) (string, *session) {
	c, err := r.Cookie(cookieName)
	if err != nil {
		return "", nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	x := s.sess[c.Value]
	if x == nil {
		return "", nil
	}
	if time.Since(x.seen) > idleLimit || time.Since(x.created) > sessionMax {
		s.drop(c.Value)
		return "", nil
	}
	return c.Value, x
}

func (s *Server) drop(id string) { // ต้องถือ s.mu
	if x := s.sess[id]; x != nil {
		close(x.stop)
		delete(s.sess, id)
	}
}

func (s *Server) dropUser(u, except string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, x := range s.sess {
		if x.user.U == u && id != except {
			s.drop(id)
		}
	}
}

func (s *Server) start(w http.ResponseWriter, u User) {
	id := fmt.Sprintf("%x", randBytes(32))
	now := time.Now()
	s.mu.Lock()
	for k, x := range s.sess {
		if now.Sub(x.seen) > idleLimit {
			s.drop(k)
		}
	}
	s.sess[id] = &session{user: u, created: now, seen: now, stop: make(chan struct{})}
	s.mu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: id, Path: "/", HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode})
}

func pubUser(u User) map[string]any {
	return map[string]any{"u": u.U, "name": u.Name, "role": u.Role, "must": u.Must, "at": u.At}
}

type handler func(http.ResponseWriter, *http.Request, string, *session)

func (s *Server) auth(h handler, admin bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, x := s.current(r)
		switch {
		case x == nil:
			fail(w, 401, "กรุณาเข้าสู่ระบบใหม่")
		case x.user.Must:
			fail(w, 403, "กรุณาตั้งรหัสผ่านใหม่ก่อน")
		case admin && x.user.Role != "admin":
			fail(w, 403, "เฉพาะผู้ดูแลระบบ")
		default:
			h(w, r, id, x)
		}
	}
}

func badPw(pw string) bool { n := utf8.RuneCountInString(pw); return n < 8 || n > 200 }

/* ---------- เส้นทาง ---------- */

func (s *Server) Handler() http.Handler {
	m := http.NewServeMux()
	sub, _ := fs.Sub(webFS, "web")
	static := http.FileServerFS(sub)
	m.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(s.page)
	})
	m.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		// ไม่เสิร์ฟ sw.js: หน้าที่ค้างแคชไว้จะแสดงข้อมูลเก่าได้เมื่อเครื่องแม่ปิด
		if p := path.Clean(r.URL.Path); strings.HasPrefix(p, "/icons/") || p == "/manifest.webmanifest" {
			static.ServeHTTP(w, r)
			return
		}
		http.NotFound(w, r)
	})
	m.HandleFunc("GET /api/state", func(w http.ResponseWriter, r *http.Request) {
		o := map[string]any{"setup": s.st.NeedsSetup(), "serverPC": isServerPC(r), "user": nil, "ver": version}
		if _, x := s.current(r); x != nil {
			o["user"] = pubUser(x.user)
		}
		writeJSON(w, 200, o)
	})
	m.HandleFunc("POST /api/setup", s.setup)
	m.HandleFunc("POST /api/login", s.login)
	m.HandleFunc("POST /api/recover", s.recover)
	m.HandleFunc("POST /api/logout", func(w http.ResponseWriter, r *http.Request) {
		if id, x := s.current(r); x != nil {
			s.mu.Lock()
			s.drop(id)
			s.mu.Unlock()
		}
		writeJSON(w, 200, true)
	})
	m.HandleFunc("POST /api/password", s.password)
	m.HandleFunc("POST /api/ping", s.auth(func(w http.ResponseWriter, r *http.Request, _ string, x *session) {
		s.mu.Lock()
		x.seen = time.Now()
		s.mu.Unlock()
		writeJSON(w, 200, true)
	}, false))
	m.HandleFunc("GET /api/events", s.auth(s.events, false))
	m.HandleFunc("POST /api/commit", s.auth(s.commit, false))
	m.HandleFunc("POST /api/blob", s.auth(s.putBlob, false))
	m.HandleFunc("GET /api/blob/{id}", s.auth(s.getBlob, false))
	m.HandleFunc("DELETE /api/blob/{id}", s.auth(func(w http.ResponseWriter, r *http.Request, _ string, x *session) {
		if err := s.st.DelBlob(r.PathValue("id")); err != nil {
			fail(w, 500, err.Error())
			return
		}
		s.st.Log(x.user, "ลบไฟล์แนบ", "")
		writeJSON(w, 200, true)
	}, false))
	m.HandleFunc("GET /api/admin", s.auth(s.adminInfo, true))
	m.HandleFunc("POST /api/users", s.auth(s.users, true))
	m.HandleFunc("GET /api/backup", s.auth(func(w http.ResponseWriter, r *http.Request, _ string, x *session) {
		s.st.Log(x.user, "ดาวน์โหลดไฟล์สำรอง", "")
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", `attachment; filename="ARH-Chemo-backup-`+time.Now().Format("20060102-1504")+`.db"`)
		s.st.Dump(w)
	}, true))
	return s.guard(m)
}

func (s *Server) guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if ip := remoteIP(r); ip == nil || !isPrivate(ip) {
			http.Error(w, "LAN only", 403)
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			if o := r.Header.Get("Origin"); o != "" && o != "https://"+r.Host {
				fail(w, 403, "คำขอมาจากเว็บอื่น")
				return
			}
		}
		h := w.Header()
		h.Set("Cache-Control", "no-store")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Frame-Options", "SAMEORIGIN")
		h.Set("Content-Security-Policy", s.csp+"; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
		next.ServeHTTP(w, r)
	})
}

/* ---------- เข้าสู่ระบบ ---------- */

func (s *Server) setup(w http.ResponseWriter, r *http.Request) {
	var q struct{ U, Name, Pw string }
	if !readJSON(w, r, &q) {
		return
	}
	if !isServerPC(r) {
		fail(w, 403, "ตั้งค่าครั้งแรกได้จากหน้าจอของเครื่องแม่เท่านั้น")
		return
	}
	q.Name = strings.TrimSpace(q.Name)
	if !userRe.MatchString(q.U) || q.Name == "" || badPw(q.Pw) {
		fail(w, 400, "กรอกข้อมูลไม่ครบ: ชื่อผู้ใช้ใช้ a-z 0-9 . _ - ยาว 3–30 ตัว และรหัสผ่านอย่างน้อย 8 ตัว")
		return
	}
	code, err := s.st.Setup(q.U, q.Name, q.Pw)
	if err != nil {
		fail(w, 409, err.Error())
		return
	}
	u, _ := s.st.getUser(q.U)
	s.st.Log(u, "ตั้งค่าระบบ", "")
	s.start(w, u)
	writeJSON(w, 200, map[string]any{"user": pubUser(u), "code": code})
}

// attempt คุมจำนวนครั้งที่ใส่รหัสผิด ผิด 5 ครั้งต้องรอ 1 นาที และเพิ่มขึ้นจนถึง 15 นาที
func (s *Server) attempt(w http.ResponseWriter, key string, fn func() (User, error)) (User, bool) {
	s.mu.Lock()
	f := s.fails[key]
	if f != nil && time.Now().Before(f.until) {
		wait := time.Until(f.until)
		s.mu.Unlock()
		fail(w, 429, fmt.Sprintf("ใส่รหัสผิดหลายครั้ง กรุณารอ %d วินาที", int(wait.Seconds())+1))
		return User{}, false
	}
	s.mu.Unlock()
	s.hashing <- struct{}{}
	u, err := fn()
	<-s.hashing
	s.mu.Lock()
	defer s.mu.Unlock()
	if err == nil {
		delete(s.fails, key)
		return u, true
	}
	if !errors.Is(err, errBadLogin) {
		fail(w, 500, err.Error())
		return User{}, false
	}
	if f = s.fails[key]; f == nil {
		if len(s.fails) > 10000 {
			clear(s.fails)
		}
		f = &failRec{}
		s.fails[key] = f
	}
	if f.n++; f.n >= 5 {
		f.until = time.Now().Add(time.Duration(min(15, f.n-4)) * time.Minute)
	}
	fail(w, 403, "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง") // 401 สงวนไว้สำหรับหมดเวลาเข้าสู่ระบบ
	return User{}, false
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var q struct{ U, Pw string }
	if !readJSON(w, r, &q) {
		return
	}
	q.U = strings.ToLower(strings.TrimSpace(q.U))
	if !userRe.MatchString(q.U) {
		q.U = "-"
	}
	// นับแยกตามเครื่อง เพื่อไม่ให้เครื่องอื่นแกล้งล็อกบัญชีของแอดมินได้
	u, ok := s.attempt(w, q.U+"|"+remoteIP(r).String(), func() (User, error) { return s.st.Login(q.U, q.Pw) })
	if !ok {
		return
	}
	s.st.Log(u, "เข้าสู่ระบบ", remoteIP(r).String())
	s.start(w, u)
	writeJSON(w, 200, map[string]any{"user": pubUser(u)})
}

func (s *Server) recover(w http.ResponseWriter, r *http.Request) {
	var q struct{ Code, Pw string }
	if !readJSON(w, r, &q) {
		return
	}
	if !isServerPC(r) {
		fail(w, 403, "ใช้รหัสกู้คืนได้จากหน้าจอของเครื่องแม่เท่านั้น")
		return
	}
	if badPw(q.Pw) {
		fail(w, 400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัว")
		return
	}
	u, ok := s.attempt(w, "recover", func() (User, error) { return s.st.Recover(q.Code, q.Pw) })
	if !ok {
		return
	}
	s.dropUser(u.U, "")
	s.st.Log(u, "กู้คืนรหัสผ่านแอดมิน", "")
	s.start(w, u)
	writeJSON(w, 200, map[string]any{"user": pubUser(u)})
}

func (s *Server) password(w http.ResponseWriter, r *http.Request) {
	id, x := s.current(r)
	if x == nil {
		fail(w, 401, "กรุณาเข้าสู่ระบบใหม่")
		return
	}
	var q struct{ Old, Pw string }
	if !readJSON(w, r, &q) {
		return
	}
	if badPw(q.Pw) || q.Pw == q.Old {
		fail(w, 400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัว และไม่ซ้ำรหัสเดิม")
		return
	}
	if _, ok := s.attempt(w, x.user.U+"|"+remoteIP(r).String(), func() (User, error) { return x.user, s.st.ChangePassword(x.user.U, q.Old, q.Pw) }); !ok {
		return
	}
	s.mu.Lock()
	x.user.Must = false
	s.mu.Unlock()
	s.dropUser(x.user.U, id)
	s.st.Log(x.user, "เปลี่ยนรหัสผ่าน", "")
	writeJSON(w, 200, true)
}

func (s *Server) users(w http.ResponseWriter, r *http.Request, _ string, x *session) {
	var q struct{ Act, U, Name, Pw string }
	if !readJSON(w, r, &q) {
		return
	}
	q.U, q.Name = strings.ToLower(strings.TrimSpace(q.U)), strings.TrimSpace(q.Name)
	var err error
	label := ""
	switch q.Act {
	case "add", "reset":
		if !userRe.MatchString(q.U) || (q.Act == "add" && q.Name == "") || badPw(q.Pw) {
			fail(w, 400, "กรอกชื่อ ชื่อผู้ใช้ (a-z 0-9 . _ - ยาว 3–30 ตัว) และรหัสผ่านอย่างน้อย 8 ตัว")
			return
		}
		if q.U == x.user.U {
			fail(w, 400, "บัญชีของตัวเองให้ใช้ช่อง “เปลี่ยนรหัสผ่านของฉัน”")
			return
		}
		label = map[string]string{"add": "เพิ่มผู้ใช้", "reset": "ตั้งรหัสใหม่ให้"}[q.Act]
		err = s.st.SetUser(q.U, q.Name, q.Pw, q.Act == "add")
	case "del":
		label = "ลบผู้ใช้"
		err = s.st.DelUser(q.U)
	default:
		err = errors.New("ไม่รู้จักคำสั่ง")
	}
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	s.dropUser(q.U, "")
	s.st.Log(x.user, label, q.U)
	writeJSON(w, 200, true)
}

func (s *Server) adminInfo(w http.ResponseWriter, r *http.Request, _ string, _ *session) {
	U := []map[string]any{}
	online := map[string]int{}
	s.mu.Lock()
	for c := range s.streams {
		online[c.user]++
	}
	s.mu.Unlock()
	for _, u := range s.st.Users() {
		p := pubUser(u)
		p["online"] = online[u.U]
		U = append(U, p)
	}
	log, err := s.st.AuditTail(200)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	s.st.mu.RLock()
	lb := s.st.LastBackup
	s.st.mu.RUnlock()
	writeJSON(w, 200, map[string]any{"users": U, "log": log, "urls": s.urls(), "ver": version, "backup": lb.UnixMilli()})
}

func (s *Server) urls() []string {
	L := []string{fmt.Sprintf("https://%s:%d", hostName(), s.port)}
	for _, ip := range lanIPs() {
		L = append(L, fmt.Sprintf("https://%s:%d", ip, s.port))
	}
	return L
}

/* ---------- ข้อมูลสดและการบันทึก ---------- */

func (s *Server) broadcast(v any) {
	b, _ := json.Marshal(v)
	s.mu.Lock()
	defer s.mu.Unlock()
	for c := range s.streams {
		select {
		case c.ch <- b:
		default: // เครื่องลูกรับไม่ทัน ตัดสายให้ต่อใหม่แล้วโหลดทั้งหมด
			delete(s.streams, c)
			close(c.ch)
		}
	}
}

func (s *Server) events(w http.ResponseWriter, r *http.Request, _ string, x *session) {
	c := &stream{ch: make(chan []byte, streamQueue), user: x.user.U}
	var first []byte
	err := s.st.WithAll(func(d []Doc) { // ลงทะเบียนรับสายขณะถือล็อก จึงไม่มีรายการตกหล่น
		first, _ = json.Marshal(map[string]any{"all": true, "docs": d})
		s.mu.Lock()
		s.streams[c] = true
		s.mu.Unlock()
	})
	if err != nil {
		fail(w, 401, "กรุณาเข้าสู่ระบบใหม่")
		return
	}
	defer func() {
		s.mu.Lock()
		delete(s.streams, c)
		s.mu.Unlock()
	}()
	w.Header().Set("Content-Type", "text/event-stream")
	rc := http.NewResponseController(w)
	rc.SetReadDeadline(time.Time{}) // สายนี้เปิดค้างทั้งวัน
	send := func(b []byte) bool {
		rc.SetWriteDeadline(time.Now().Add(20 * time.Second))
		_, err := fmt.Fprintf(w, "data: %s\n\n", b)
		return err == nil && rc.Flush() == nil
	}
	if !send(first) {
		return
	}
	t := time.NewTicker(8 * time.Second)
	defer t.Stop()
	for {
		select {
		case b, ok := <-c.ch:
			if !ok || !send(b) {
				return
			}
		case <-t.C:
			if !send([]byte(`{"hb":1}`)) {
				return
			}
		case <-x.stop:
			send([]byte(`{"bye":1}`))
			return
		case <-r.Context().Done():
			return
		}
	}
}

// ผู้ใช้ทั่วไปแก้ค่ากลางได้เฉพาะที่ใช้ในงานประจำวัน ที่เหลือ (เกณฑ์เตือน บัญชียา protocol สูตร BUD โลโก้
// และค่ากลางใหม่ๆ ที่แอปอาจเพิ่มภายหลัง) เป็นของแอดมินเท่านั้น
var userSettings = []string{"stock", "vial_shares", "holidays"}

func denied(o Op, u User) string {
	switch {
	case u.Role == "admin":
		return ""
	case o.Col == "settings" && !slices.Contains(userSettings, o.ID):
		return "ค่านี้ใช้ร่วมกันทั้งฝ่าย เฉพาะแอดมินแก้ได้"
	case o.Op == "del" && slices.Contains([]string{"patients", "visits", "pcare"}, o.Col):
		return "เฉพาะแอดมินลบประวัติผู้ป่วยได้"
	}
	return ""
}

func (s *Server) commit(w http.ResponseWriter, r *http.Request, _ string, x *session) {
	var q struct {
		Mid string
		Ops []Op
	}
	if !readJSON(w, r, &q) {
		return
	}
	if q.Mid == "" || len(q.Ops) == 0 || len(q.Ops) > 500 {
		fail(w, 400, "คำสั่งบันทึกไม่ถูกต้อง")
		return
	}
	for _, o := range q.Ops {
		if msg := denied(o, x.user); msg != "" {
			s.st.Log(x.user, "ถูกปฏิเสธ (ไม่ใช่แอดมิน): "+o.Op, o.Col+"/"+o.ID)
			fail(w, 403, msg)
			return
		}
	}
	s.commitMu.Lock()
	defer s.commitMu.Unlock()
	key := x.user.U + "|" + q.Mid
	if b, ok := s.done[key]; ok {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Write(b)
		return
	}
	docs, err := s.st.Commit(q.Ops, x.user)
	var ce ConflictError
	if errors.As(err, &ce) {
		writeJSON(w, 409, map[string]any{"error": "conflict", "docs": ce.Docs})
		return
	}
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	b, _ := json.Marshal(map[string]any{"docs": docs})
	s.done[key] = b
	if s.doneList = append(s.doneList, key); len(s.doneList) > 500 {
		delete(s.done, s.doneList[0])
		s.doneList = s.doneList[1:]
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Write(b)
}

var blobTypes = []string{"image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"}

func (s *Server) putBlob(w http.ResponseWriter, r *http.Request, _ string, _ *session) {
	typ := r.Header.Get("Content-Type")
	if !slices.Contains(blobTypes, typ) {
		fail(w, 415, "รับเฉพาะรูป JPG, PNG, WebP, GIF หรือ PDF")
		return
	}
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBlob))
	if err != nil {
		fail(w, 413, "ไฟล์ใหญ่เกิน 25 MB")
		return
	}
	id, err := s.st.PutBlob(typ, b)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]string{"id": id, "url": "/api/blob/" + id})
}

func (s *Server) getBlob(w http.ResponseWriter, r *http.Request, _ string, _ *session) {
	typ, b, err := s.st.GetBlob(r.PathValue("id"))
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", typ)
	w.Write(b)
}
