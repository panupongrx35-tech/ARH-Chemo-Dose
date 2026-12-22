// ARH Chemo Dose LAN server: เก็บข้อมูลชุดเดียวไว้ที่เครื่องแม่ ให้คอมในฝ่ายเปิดผ่านเบราว์เซอร์
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	bolt "go.etcd.io/bbolt"
)

// version ใส่ตอนประกอบ (build.sh): วันที่ / รหัสของไฟล์แอป ใช้บอกว่าเครื่องแม่เป็นชุดไหน
var version = "dev"

func main() {
	exe, _ := os.Executable()
	base := filepath.Dir(exe)
	dir := flag.String("data", filepath.Join(base, "data"), "data folder")
	port := flag.Int("port", 8443, "HTTPS port")
	app := flag.String("app", "", "use this app HTML instead of the built-in one")
	quiet := flag.Bool("no-browser", false, "do not open the browser")
	flag.Parse()
	if err := run(base, *dir, *app, *port, *quiet); err != nil {
		fmt.Println("\nERROR:", err)
		if !*quiet {
			fmt.Println("\nPress Enter to close.")
			fmt.Scanln()
		}
		os.Exit(1)
	}
}

func run(base, dir, app string, port int, quiet bool) error {
	console()
	self := fmt.Sprintf("https://localhost:%d", port)
	st, err := openStore(dir)
	if errors.Is(err, bolt.ErrTimeout) {
		if !quiet {
			openBrowser(self)
		}
		return errors.New("the server is already running on this PC (see the other window)")
	}
	if err != nil {
		return err
	}
	defer st.Close()
	s, err := newServer(st, app, port)
	if err != nil {
		return err
	}
	cert, err := ensureCert(dir)
	if err != nil {
		return err
	}
	if err := writeClientKit(filepath.Join(base, "Client-Setup"), dir, s.urls()); err != nil {
		return err
	}
	ln, err := net.Listen("tcp", fmt.Sprintf(":%d", port))
	if err != nil {
		return err
	}
	if !st.NeedsSetup() { // สำรองสภาพของวันก่อนไว้ก่อนเริ่มงานทุกเช้า
		if err := st.Backup(); err != nil {
			fmt.Println("WARNING: backup failed:", err)
		}
	}
	srv := &http.Server{Handler: s.Handler(), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 2 * time.Minute, IdleTimeout: 2 * time.Minute,
		ErrorLog: log.New(io.Discard, "", 0), TLSConfig: &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		for range time.Tick(2 * time.Hour) {
			if err := st.Backup(); err != nil {
				fmt.Println("WARNING: backup failed:", err)
			}
		}
	}()
	keepAwake()
	fmt.Println("==============================================================")
	fmt.Println("  ARH Chemo Dose - LAN server is RUNNING")
	fmt.Println("  Version", version)
	fmt.Println("  Keep this window open during working hours.")
	fmt.Println("==============================================================")
	for _, u := range s.urls() {
		fmt.Println("  ", u)
	}
	fmt.Println("\n  Other PCs: copy the folder Client-Setup and run Install.bat")
	fmt.Println("  To stop  : close this window")
	if !quiet {
		openBrowser(self)
	}
	errc := make(chan error, 1)
	go func() { errc <- srv.ServeTLS(ln, "", "") }()
	select {
	case err = <-errc:
		return err
	case <-ctx.Done():
		c, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		srv.Shutdown(c)
		return nil
	}
}
