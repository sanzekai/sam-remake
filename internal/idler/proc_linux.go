//go:build linux

package idler

import "os/exec"

func configureProc(cmd *exec.Cmd) {
	// No Windows-specific SysProcAttr needed on Linux.
}
