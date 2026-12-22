package main

import (
	"embed"
	"os"
	"path/filepath"
	"strings"
)

//go:embed clientkit
var clientFS embed.FS

// writeClientKit สร้างโฟลเดอร์ติดตั้งเครื่องลูก ให้ตรงกับชื่อเครื่องและ IP ปัจจุบันเสมอ
func writeClientKit(out, data string, urls []string) error {
	if err := os.MkdirAll(out, 0o755); err != nil {
		return err
	}
	for _, n := range []string{"Install.bat", "make-shortcut.ps1", "ARH-Chemo.ico"} {
		b, err := clientFS.ReadFile("clientkit/" + n)
		if err != nil {
			return err
		}
		if err := os.WriteFile(filepath.Join(out, n), b, 0o644); err != nil {
			return err
		}
	}
	ca, err := os.ReadFile(filepath.Join(data, "ca.crt"))
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(out, "ARH-Chemo-LAN.crt"), ca, 0o644); err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(out, "server-address.txt"), []byte(strings.Join(urls, "\r\n")+"\r\n"), 0o644)
}
