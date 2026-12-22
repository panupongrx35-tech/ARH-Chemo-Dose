package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base32"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	bolt "go.etcd.io/bbolt"
)

// ข้อมูลทุกชิ้นเข้ารหัส AES-256-GCM ด้วยกุญแจข้อมูล (DEK) ตัวเดียว
// DEK ถูกห่อด้วยกุญแจจากรหัสผ่านของแต่ละบัญชี และรหัสกู้คืน ไม่มีการเก็บรหัสผ่านหรือ DEK ลงดิสก์
// หลังเปิดเครื่องแม่ใหม่ ข้อมูลจึงถูกล็อกไว้จนกว่าจะมีคนเข้าสู่ระบบคนแรก

const (
	kdfIter     = 600000
	recoverUser = "\x00recovery"
	keepBackups = 60
	maxAudit    = 5000
)

var (
	bDocs, bUsers, bBlobs, bAudit = []byte("docs"), []byte("users"), []byte("blobs"), []byte("audit")

	errLocked   = errors.New("locked")
	errBadLogin = errors.New("bad login")
)

type User struct {
	U    string `json:"u"`
	Name string `json:"name"`
	Role string `json:"role"`
	Salt []byte `json:"salt"`
	Iter int    `json:"iter"`
	Wrap []byte `json:"wrap"`
	Must bool   `json:"must"` // ต้องตั้งรหัสใหม่เมื่อเข้าครั้งแรก
	At   int64  `json:"at"`
}

type Doc struct {
	Col  string          `json:"col"`
	ID   string          `json:"id"`
	Rev  uint64          `json:"rev"`
	Data json.RawMessage `json:"data"` // null = ถูกลบ
}

type Op struct {
	Op   string          `json:"op"` // create | set | del
	Col  string          `json:"col"`
	ID   string          `json:"id"`
	Rev  uint64          `json:"rev"` // เลขรุ่นที่ผู้บันทึกเห็นล่าสุด 0 = ยังไม่มี
	Data json.RawMessage `json:"data"`
}

type Audit struct {
	At   int64           `json:"at"`
	U    string          `json:"u"`
	Name string          `json:"name"`
	Act  string          `json:"act"`
	Col  string          `json:"col,omitempty"`
	ID   string          `json:"id,omitempty"`
	Prev json.RawMessage `json:"prev,omitempty"` // ค่าก่อนแก้ ใช้ตรวจย้อนหลัง
}

type ConflictError struct{ Docs []Doc }

func (ConflictError) Error() string { return "conflict" }

type Store struct {
	mu         sync.RWMutex
	db         *bolt.DB
	dir        string
	dek        []byte
	aead       cipher.AEAD
	docs       map[string]Doc // key = col + "/" + id
	rev        uint64
	onCommit   func([]Doc) // เรียกขณะถือล็อก เพื่อให้ลำดับการกระจายตรงกับลำดับการบันทึก
	LastBackup time.Time
}

func openStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	db, err := bolt.Open(filepath.Join(dir, "chemo.db"), 0o600, &bolt.Options{Timeout: time.Second})
	if err != nil {
		return nil, err
	}
	err = db.Update(func(tx *bolt.Tx) error {
		for _, b := range [][]byte{bDocs, bUsers, bBlobs, bAudit} {
			if _, e := tx.CreateBucketIfNotExists(b); e != nil {
				return e
			}
		}
		return nil
	})
	if err != nil {
		db.Close()
		return nil, err
	}
	return &Store{db: db, dir: dir}, nil
}

func (s *Store) Close() error { return s.db.Close() }

func newAEAD(key []byte) cipher.AEAD {
	b, err := aes.NewCipher(key)
	if err != nil {
		panic(err)
	}
	g, err := cipher.NewGCM(b)
	if err != nil {
		panic(err)
	}
	return g
}

func randBytes(n int) []byte { b := make([]byte, n); rand.Read(b); return b }

func seal(a cipher.AEAD, plain, ad []byte) []byte {
	n := randBytes(a.NonceSize())
	return a.Seal(n, n, plain, ad)
}

func unseal(a cipher.AEAD, ct, ad []byte) ([]byte, error) {
	if len(ct) < a.NonceSize() {
		return nil, errors.New("ข้อมูลเสียหาย")
	}
	return a.Open(nil, ct[:a.NonceSize()], ct[a.NonceSize():], ad)
}

func deriveKEK(pw string, salt []byte, iter int) cipher.AEAD {
	k, err := pbkdf2.Key(sha256.New, pw, salt, iter, 32)
	if err != nil {
		panic(err)
	}
	return newAEAD(k)
}

// HN เป็นข้อมูลผู้ป่วย จึงไม่เก็บเป็นชื่อคีย์ตรงๆ
func (s *Store) hashKey(parts ...string) []byte {
	m := hmac.New(sha256.New, s.dek)
	for _, p := range parts {
		fmt.Fprintf(m, "%d:%s", len(p), p)
	}
	return m.Sum(nil)
}

/* ---------- บัญชีผู้ใช้ ---------- */

func (s *Store) getUser(u string) (r User, ok bool) {
	s.db.View(func(tx *bolt.Tx) error {
		if v := tx.Bucket(bUsers).Get([]byte(u)); v != nil {
			ok = json.Unmarshal(v, &r) == nil
		}
		return nil
	})
	return
}

func (s *Store) putUser(r User) error {
	b, _ := json.Marshal(r)
	return s.db.Update(func(tx *bolt.Tx) error { return tx.Bucket(bUsers).Put([]byte(r.U), b) })
}

func (s *Store) Users() []User {
	L := []User{}
	s.db.View(func(tx *bolt.Tx) error {
		return tx.Bucket(bUsers).ForEach(func(k, v []byte) error {
			var r User
			if string(k) != recoverUser && json.Unmarshal(v, &r) == nil {
				L = append(L, r)
			}
			return nil
		})
	})
	sort.Slice(L, func(i, j int) bool { return L[i].At < L[j].At })
	return L
}

func (s *Store) NeedsSetup() bool { return len(s.Users()) == 0 }

func wrapUser(r User, pw string, dek []byte) User {
	r.Salt, r.Iter = randBytes(16), kdfIter
	r.Wrap = seal(deriveKEK(pw, r.Salt, r.Iter), dek, []byte(r.U))
	return r
}

func normCode(c string) string {
	return strings.NewReplacer("-", "", " ", "").Replace(strings.ToUpper(c))
}

// Setup สร้างแอดมินคนเดียวของระบบ และคืนรหัสกู้คืนที่แสดงครั้งเดียว
func (s *Store) Setup(u, name, pw string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.NeedsSetup() {
		return "", errors.New("ตั้งค่าไว้แล้ว")
	}
	dek := randBytes(32)
	code := base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(randBytes(15))
	rec := wrapUser(User{U: recoverUser}, code, dek)
	adm := wrapUser(User{U: u, Name: name, Role: "admin", At: time.Now().UnixMilli()}, pw, dek)
	err := s.db.Update(func(tx *bolt.Tx) error {
		for _, r := range []User{rec, adm} {
			b, _ := json.Marshal(r)
			if e := tx.Bucket(bUsers).Put([]byte(r.U), b); e != nil {
				return e
			}
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	parts := []string{}
	for i := 0; i < len(code); i += 4 {
		parts = append(parts, code[i:min(i+4, len(code))])
	}
	return strings.Join(parts, "-"), s.unlock(dek)
}

// check ตรวจรหัสผ่านและคืน DEK
func (s *Store) check(u, pw string) (User, []byte, error) {
	r, ok := s.getUser(u)
	if !ok { // ใช้เวลาเท่ากัน เพื่อไม่ให้เดาชื่อผู้ใช้ได้จากเวลาตอบ
		deriveKEK(pw, make([]byte, 16), kdfIter)
		return r, nil, errBadLogin
	}
	dek, err := unseal(deriveKEK(pw, r.Salt, r.Iter), r.Wrap, []byte(r.U))
	if err != nil {
		return r, nil, errBadLogin
	}
	return r, dek, nil
}

func (s *Store) Login(u, pw string) (User, error) {
	r, dek, err := s.check(u, pw)
	if err != nil {
		return r, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return r, s.unlock(dek)
}

func (s *Store) Recover(code, newPw string) (User, error) {
	_, dek, err := s.check(recoverUser, normCode(code))
	if err != nil {
		return User{}, err
	}
	for _, r := range s.Users() {
		if r.Role == "admin" {
			r = wrapUser(r, newPw, dek)
			r.Must = false
			if err := s.putUser(r); err != nil {
				return r, err
			}
			s.mu.Lock()
			defer s.mu.Unlock()
			return r, s.unlock(dek)
		}
	}
	return User{}, errBadLogin
}

func (s *Store) ChangePassword(u, old, pw string) error {
	r, dek, err := s.check(u, old)
	if err != nil {
		return err
	}
	r = wrapUser(r, pw, dek)
	r.Must = false
	return s.putUser(r)
}

// SetUser เพิ่มผู้ใช้หรือตั้งรหัสใหม่ (เฉพาะแอดมินเรียก)
func (s *Store) SetUser(u, name, pw string, create bool) error {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.dek == nil {
		return errLocked
	}
	r, ok := s.getUser(u)
	if create && ok {
		return errors.New("มีชื่อผู้ใช้นี้แล้ว")
	}
	if !create && !ok {
		return errors.New("ไม่พบผู้ใช้")
	}
	if create {
		r = User{U: u, Name: name, Role: "user", At: time.Now().UnixMilli()}
	}
	r.Must = true
	return s.putUser(wrapUser(r, pw, s.dek))
}

func (s *Store) DelUser(u string) error {
	r, ok := s.getUser(u)
	if !ok || r.Role == "admin" {
		return errors.New("ลบบัญชีนี้ไม่ได้")
	}
	return s.db.Update(func(tx *bolt.Tx) error { return tx.Bucket(bUsers).Delete([]byte(u)) })
}

/* ---------- เอกสาร ---------- */

// unlock ถอดรหัสเอกสารทั้งหมดเข้าหน่วยความจำ (ต้องถือ s.mu)
func (s *Store) unlock(dek []byte) error {
	if s.dek != nil {
		return nil
	}
	a, docs, rev := newAEAD(dek), map[string]Doc{}, uint64(0)
	err := s.db.View(func(tx *bolt.Tx) error {
		return tx.Bucket(bDocs).ForEach(func(k, v []byte) error {
			p, e := unseal(a, v, k)
			if e != nil {
				return e
			}
			var d Doc
			if e := json.Unmarshal(p, &d); e != nil {
				return e
			}
			docs[d.Col+"/"+d.ID] = d
			rev = max(rev, d.Rev)
			return nil
		})
	})
	if err != nil {
		return fmt.Errorf("เปิดฐานข้อมูลไม่สำเร็จ: %w", err)
	}
	s.dek, s.aead, s.docs = dek, a, docs
	s.rev = max(rev, uint64(time.Now().UnixMilli())) // เลขรุ่นไม่ย้อนกลับ แม้กู้คืนจากไฟล์สำรองเก่า
	return nil
}

func (s *Store) Locked() bool { s.mu.RLock(); defer s.mu.RUnlock(); return s.dek == nil }

// WithAll เรียก fn ด้วยเอกสารทั้งหมด โดยไม่มีการบันทึกแทรกระหว่างนั้น
func (s *Store) WithAll(fn func([]Doc)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.dek == nil {
		return errLocked
	}
	L := make([]Doc, 0, len(s.docs))
	for _, d := range s.docs {
		L = append(L, d)
	}
	fn(L)
	return nil
}

// Commit บันทึกทุก op พร้อมกัน ถ้ามีตัวใดที่คนอื่นแก้ไปก่อน จะไม่บันทึกเลยสักตัว
func (s *Store) Commit(ops []Op, by User) ([]Doc, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.dek == nil {
		return nil, errLocked
	}
	var clash []Doc
	for _, o := range ops {
		if o.Col == "" || o.ID == "" || strings.Contains(o.Col, "/") || (o.Op != "del" && (len(o.Data) == 0 || o.Data[0] != '{')) {
			return nil, errors.New("คำสั่งบันทึกไม่ถูกต้อง")
		}
		cur, ok := s.docs[o.Col+"/"+o.ID]
		if !ok {
			cur = Doc{Col: o.Col, ID: o.ID, Data: json.RawMessage("null")}
		}
		if cur.Rev != o.Rev {
			clash = append(clash, cur)
		}
	}
	if clash != nil {
		return nil, ConflictError{clash}
	}
	out, rev, now := []Doc{}, s.rev, time.Now().UnixMilli()
	err := s.db.Update(func(tx *bolt.Tx) error {
		for _, o := range ops {
			rev++
			d := Doc{Col: o.Col, ID: o.ID, Rev: rev, Data: o.Data}
			k := s.hashKey(o.Col, o.ID)
			if o.Op == "del" {
				d.Data = json.RawMessage("null")
				if e := tx.Bucket(bDocs).Delete(k); e != nil {
					return e
				}
			} else {
				p, e := json.Marshal(d)
				if e != nil {
					return e
				}
				if e := tx.Bucket(bDocs).Put(k, seal(s.aead, p, k)); e != nil {
					return e
				}
			}
			a := Audit{At: now, U: by.U, Name: by.Name, Act: o.Op, Col: o.Col, ID: o.ID, Prev: s.docs[o.Col+"/"+o.ID].Data}
			if e := s.putAudit(tx, a); e != nil {
				return e
			}
			out = append(out, d)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("เขียนดิสก์ไม่สำเร็จ: %w", err)
	}
	s.rev = rev
	for _, d := range out {
		if string(d.Data) == "null" {
			delete(s.docs, d.Col+"/"+d.ID)
		} else {
			s.docs[d.Col+"/"+d.ID] = d
		}
	}
	if s.onCommit != nil {
		s.onCommit(out)
	}
	return out, nil
}

/* ---------- ประวัติการใช้งาน ---------- */

func (s *Store) putAudit(tx *bolt.Tx, a Audit) error {
	b := tx.Bucket(bAudit)
	n, err := b.NextSequence()
	if err != nil {
		return err
	}
	k := binary.BigEndian.AppendUint64(nil, n)
	p, _ := json.Marshal(a)
	if err := b.Put(k, seal(s.aead, p, k)); err != nil {
		return err
	}
	if n > maxAudit {
		return b.Delete(binary.BigEndian.AppendUint64(nil, n-maxAudit))
	}
	return nil
}

func (s *Store) Log(u User, act, id string) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.dek == nil {
		return
	}
	s.db.Update(func(tx *bolt.Tx) error {
		return s.putAudit(tx, Audit{At: time.Now().UnixMilli(), U: u.U, Name: u.Name, Act: act, ID: id})
	})
}

func (s *Store) AuditTail(n int) ([]Audit, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.dek == nil {
		return nil, errLocked
	}
	L := []Audit{}
	err := s.db.View(func(tx *bolt.Tx) error {
		c := tx.Bucket(bAudit).Cursor()
		for k, v := c.Last(); k != nil && len(L) < n; k, v = c.Prev() {
			p, e := unseal(s.aead, v, k)
			if e != nil {
				return e
			}
			var a Audit
			if e := json.Unmarshal(p, &a); e != nil {
				return e
			}
			L = append(L, a)
		}
		return nil
	})
	return L, err
}

/* ---------- ไฟล์แนบ (ใบสั่งยาแพทย์) ---------- */

type blobMeta struct {
	Type string `json:"type"`
	Len  int    `json:"len"`
}

func (s *Store) PutBlob(typ string, data []byte) (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.dek == nil {
		return "", errLocked
	}
	id := fmt.Sprintf("%x", randBytes(16))
	m, _ := json.Marshal(blobMeta{typ, len(data)})
	p := append(binary.BigEndian.AppendUint32(nil, uint32(len(m))), append(m, data...)...)
	k := s.hashKey("blob", id)
	return id, s.db.Update(func(tx *bolt.Tx) error { return tx.Bucket(bBlobs).Put(k, seal(s.aead, p, k)) })
}

func (s *Store) GetBlob(id string) (typ string, data []byte, err error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.dek == nil {
		return "", nil, errLocked
	}
	k := s.hashKey("blob", id)
	err = s.db.View(func(tx *bolt.Tx) error {
		v := tx.Bucket(bBlobs).Get(k)
		if v == nil {
			return os.ErrNotExist
		}
		p, e := unseal(s.aead, v, k)
		if e != nil {
			return e
		}
		n := binary.BigEndian.Uint32(p)
		var m blobMeta
		if e := json.Unmarshal(p[4:4+n], &m); e != nil {
			return e
		}
		typ, data = m.Type, p[4+n:]
		return nil
	})
	return
}

func (s *Store) DelBlob(id string) error {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.dek == nil {
		return errLocked
	}
	k := s.hashKey("blob", id)
	return s.db.Update(func(tx *bolt.Tx) error { return tx.Bucket(bBlobs).Delete(k) })
}

/* ---------- สำรองข้อมูล ---------- */

// Backup คัดลอกฐานข้อมูลทั้งก้อน (ยังเข้ารหัสอยู่) เก็บ 60 ชุดล่าสุด
func (s *Store) Backup() error {
	dir := filepath.Join(s.dir, "backup")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	now := time.Now()
	dst := filepath.Join(dir, "chemo-"+now.Format("20060102-150405")+".db")
	err := s.db.View(func(tx *bolt.Tx) error { return tx.CopyFile(dst+".tmp", 0o600) })
	if err == nil {
		err = os.Rename(dst+".tmp", dst)
	}
	if err != nil {
		os.Remove(dst + ".tmp")
		return err
	}
	s.mu.Lock()
	s.LastBackup = now
	s.mu.Unlock()
	L, _ := filepath.Glob(filepath.Join(dir, "chemo-*.db"))
	sort.Strings(L)
	for len(L) > keepBackups {
		os.Remove(L[0])
		L = L[1:]
	}
	return nil
}

func (s *Store) Dump(w interface{ Write([]byte) (int, error) }) error {
	return s.db.View(func(tx *bolt.Tx) error { _, e := tx.WriteTo(w); return e })
}
