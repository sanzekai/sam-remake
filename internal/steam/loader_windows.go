//go:build windows

package steam

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"unsafe"
)

type nativeLoader struct {
	dll              *syscall.LazyDLL
	createInterface  *syscall.LazyProc
	bGetCallback     *syscall.LazyProc
	freeLastCallback *syscall.LazyProc
}

func loadSteamClient(installPath string, appID uint32) (*nativeLoader, error) {
	if appID != 0 {
		_ = os.Setenv("SteamAppId", strconv.FormatUint(uint64(appID), 10))
	} else {
		_ = os.Unsetenv("SteamAppId")
	}

	// Ensure Steam install directory and its bin folder are in PATH so dependent DLLs resolve.
	currentPath := os.Getenv("PATH")
	binPath := filepath.Join(installPath, "bin")
	if !strings.Contains(strings.ToLower(currentPath), strings.ToLower(installPath)) {
		newPath := installPath + ";" + binPath + ";" + currentPath
		_ = os.Setenv("PATH", newPath)
	}

	dllPath := filepath.Join(installPath, "steamclient64.dll")
	if _, err := os.Stat(dllPath); err != nil {
		return nil, fmt.Errorf("steamclient64.dll not found at %s: %w", dllPath, err)
	}

	dll := syscall.NewLazyDLL(dllPath)
	if err := dll.Load(); err != nil {
		return nil, fmt.Errorf("failed to load steamclient64.dll: %w", err)
	}

	loader := &nativeLoader{
		dll:              dll,
		createInterface:  dll.NewProc("CreateInterface"),
		bGetCallback:     dll.NewProc("Steam_BGetCallback"),
		freeLastCallback: dll.NewProc("Steam_FreeLastCallback"),
	}

	if err := loader.createInterface.Find(); err != nil {
		return nil, fmt.Errorf("CreateInterface symbol not found: %w", err)
	}
	if err := loader.bGetCallback.Find(); err != nil {
		return nil, fmt.Errorf("Steam_BGetCallback symbol not found: %w", err)
	}
	if err := loader.freeLastCallback.Find(); err != nil {
		return nil, fmt.Errorf("Steam_FreeLastCallback symbol not found: %w", err)
	}

	return loader, nil
}

func (l *nativeLoader) CreateInterface(name string) (uintptr, error) {
	cName, err := syscall.BytePtrFromString(name)
	if err != nil {
		return 0, err
	}
	var returnCode int32
	ptr, _, _ := l.createInterface.Call(
		uintptr(unsafe.Pointer(cName)),
		uintptr(unsafe.Pointer(&returnCode)),
	)
	if ptr == 0 {
		return 0, fmt.Errorf("CreateInterface(%q) returned null (code=%d)", name, returnCode)
	}
	return ptr, nil
}

func (l *nativeLoader) BGetCallback(pipe int32, msg *CallbackMessage) bool {
	ret, _, _ := l.bGetCallback.Call(
		uintptr(pipe),
		uintptr(unsafe.Pointer(msg)),
	)
	return byte(ret) != 0
}

func (l *nativeLoader) FreeLastCallback(pipe int32) {
	_, _, _ = l.freeLastCallback.Call(uintptr(pipe))
}

func (l *nativeLoader) Unload() {
	if l != nil && l.dll != nil {
		_ = syscall.FreeLibrary(syscall.Handle(l.dll.Handle()))
		l.dll = nil
	}
}

// vtableCall invokes a C++ virtual method on obj at the given vtable index.
func vtableCall(obj uintptr, index int, args ...uintptr) uintptr {
	vtable := *(*uintptr)(unsafe.Pointer(obj))
	fnPtr := *(*uintptr)(unsafe.Pointer(vtable + uintptr(index)*unsafe.Sizeof(uintptr(0))))
	callArgs := make([]uintptr, 0, len(args)+1)
	callArgs = append(callArgs, obj)
	callArgs = append(callArgs, args...)
	ret, _, _ := syscall.SyscallN(fnPtr, callArgs...)
	return ret
}

func cStringToGo(ptr uintptr) string {
	if ptr == 0 {
		return ""
	}
	var bytes []byte
	for i := uintptr(0); i < 4096; i++ {
		b := *(*byte)(unsafe.Pointer(ptr + i))
		if b == 0 {
			break
		}
		bytes = append(bytes, b)
	}
	return string(bytes)
}

func goStringToC(s string) (uintptr, func(), error) {
	ptr, err := syscall.BytePtrFromString(s)
	if err != nil {
		return 0, func() {}, err
	}
	return uintptr(unsafe.Pointer(ptr)), func() {}, nil
}
