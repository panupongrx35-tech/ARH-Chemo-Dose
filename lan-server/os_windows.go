package main

import (
	"os/exec"
	"runtime"
	"syscall"
)

var kernel32 = syscall.NewLazyDLL("kernel32.dll")

func console() {
	kernel32.NewProc("SetConsoleOutputCP").Call(65001)
	// ปิด QuickEdit: คลิกโดนหน้าต่างแล้วโปรแกรมจะหยุดค้าง
	h, err := syscall.GetStdHandle(syscall.STD_INPUT_HANDLE)
	if err == nil {
		var m uint32
		if syscall.GetConsoleMode(h, &m) == nil {
			kernel32.NewProc("SetConsoleMode").Call(uintptr(h), uintptr(m&^0x40|0x80))
		}
	}
}

// keepAwake กันเครื่องแม่หลับระหว่างที่เปิดโปรแกรม (จอดับได้ตามปกติ)
func keepAwake() {
	const continuous, systemRequired = 0x80000000, 0x1
	go func() { // สถานะนี้ผูกกับเธรด จึงต้องจองเธรดไว้ตลอดการทำงาน
		runtime.LockOSThread()
		kernel32.NewProc("SetThreadExecutionState").Call(continuous | systemRequired)
		select {}
	}()
}

func openBrowser(u string) { exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start() }
