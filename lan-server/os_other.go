//go:build !windows

package main

import "os/exec"

func console()             {}
func keepAwake()           {}
func openBrowser(u string) { exec.Command("xdg-open", u).Start() }
