//go:build windows

package power

import "syscall"

const (
	esContinuous     = 0x80000000
	esSystemRequired = 0x00000001
)

var (
	kernel32                = syscall.NewLazyDLL("kernel32.dll")
	procSetThreadExecState  = kernel32.NewProc("SetThreadExecutionState")
)

// SetPreventSleep enables or disables the OS anti-sleep guard while background tasks run.
func SetPreventSleep(prevent bool) {
	if prevent {
		_, _, _ = procSetThreadExecState.Call(uintptr(esContinuous | esSystemRequired))
	} else {
		_, _, _ = procSetThreadExecState.Call(uintptr(esContinuous))
	}
}
