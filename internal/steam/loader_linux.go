//go:build linux

package steam

/*
#cgo LDFLAGS: -ldl
#include <dlfcn.h>
#include <stdint.h>
#include <stdlib.h>

typedef void* (*CreateInterfaceFn)(const char* name, int* returnCode);
typedef unsigned char (*BGetCallbackFn)(int pipe, void* msg);
typedef void (*FreeLastCallbackFn)(int pipe);

static void* call_create_interface(void* fn, const char* name, int* returnCode) {
	return ((CreateInterfaceFn)fn)(name, returnCode);
}

static unsigned char call_bget_callback(void* fn, int pipe, void* msg) {
	return ((BGetCallbackFn)fn)(pipe, msg);
}

static void call_free_last_callback(void* fn, int pipe) {
	((FreeLastCallbackFn)fn)(pipe);
}

typedef uintptr_t (*vfn0)(uintptr_t);
typedef uintptr_t (*vfn1)(uintptr_t, uintptr_t);
typedef uintptr_t (*vfn2)(uintptr_t, uintptr_t, uintptr_t);
typedef uintptr_t (*vfn3)(uintptr_t, uintptr_t, uintptr_t, uintptr_t);
typedef uintptr_t (*vfn4)(uintptr_t, uintptr_t, uintptr_t, uintptr_t, uintptr_t);

static uintptr_t call_vtable(uintptr_t obj, int index, int nargs, uintptr_t a0, uintptr_t a1, uintptr_t a2, uintptr_t a3) {
	uintptr_t* vtable = *(uintptr_t**)obj;
	uintptr_t fn = vtable[index];
	switch (nargs) {
		case 0: return ((vfn0)fn)(obj);
		case 1: return ((vfn1)fn)(obj, a0);
		case 2: return ((vfn2)fn)(obj, a0, a1);
		case 3: return ((vfn3)fn)(obj, a0, a1, a2);
		case 4: return ((vfn4)fn)(obj, a0, a1, a2, a3);
		default: return 0;
	}
}
*/
import "C"
import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"unsafe"
)

type nativeLoader struct {
	handle           unsafe.Pointer
	createInterface  unsafe.Pointer
	bGetCallback     unsafe.Pointer
	freeLastCallback unsafe.Pointer
}

func loadSteamClient(installPath string, appID uint32) (*nativeLoader, error) {
	if appID != 0 {
		_ = os.Setenv("SteamAppId", strconv.FormatUint(uint64(appID), 10))
	}

	soPath := filepath.Join(installPath, "linux64", "steamclient.so")
	if _, err := os.Stat(soPath); err != nil {
		return nil, fmt.Errorf("steamclient.so not found at %s: %w", soPath, err)
	}

	cPath := C.CString(soPath)
	defer C.free(unsafe.Pointer(cPath))

	handle := C.dlopen(cPath, C.RTLD_NOW)
	if handle == nil {
		return nil, fmt.Errorf("dlopen failed for %s: %s", soPath, C.GoString(C.dlerror()))
	}

	resolve := func(sym string) (unsafe.Pointer, error) {
		cSym := C.CString(sym)
		defer C.free(unsafe.Pointer(cSym))
		ptr := C.dlsym(handle, cSym)
		if ptr == nil {
			return nil, fmt.Errorf("symbol %s not found", sym)
		}
		return ptr, nil
	}

	ci, err := resolve("CreateInterface")
	if err != nil {
		return nil, err
	}
	bgc, err := resolve("Steam_BGetCallback")
	if err != nil {
		return nil, err
	}
	flc, err := resolve("Steam_FreeLastCallback")
	if err != nil {
		return nil, err
	}

	return &nativeLoader{
		handle:           handle,
		createInterface:  ci,
		bGetCallback:     bgc,
		freeLastCallback: flc,
	}, nil
}

func (l *nativeLoader) CreateInterface(name string) (uintptr, error) {
	cName := C.CString(name)
	defer C.free(unsafe.Pointer(cName))
	var returnCode C.int
	ptr := C.call_create_interface(l.createInterface, cName, &returnCode)
	if ptr == nil {
		return 0, fmt.Errorf("CreateInterface(%q) returned null (code=%d)", name, int(returnCode))
	}
	return uintptr(ptr), nil
}

func (l *nativeLoader) BGetCallback(pipe int32, msg *CallbackMessage) bool {
	ret := C.call_bget_callback(l.bGetCallback, C.int(pipe), unsafe.Pointer(msg))
	return ret != 0
}

func (l *nativeLoader) FreeLastCallback(pipe int32) {
	C.call_free_last_callback(l.freeLastCallback, C.int(pipe))
}

func (l *nativeLoader) Unload() {
	if l != nil && l.handle != nil {
		C.dlclose(l.handle)
		l.handle = nil
	}
}

func vtableCall(obj uintptr, index int, args ...uintptr) uintptr {
	var a [4]uintptr
	for i := 0; i < len(args) && i < 4; i++ {
		a[i] = args[i]
	}
	return uintptr(C.call_vtable(
		C.uintptr_t(obj),
		C.int(index),
		C.int(len(args)),
		C.uintptr_t(a[0]),
		C.uintptr_t(a[1]),
		C.uintptr_t(a[2]),
		C.uintptr_t(a[3]),
	))
}

func cStringToGo(ptr uintptr) string {
	if ptr == 0 {
		return ""
	}
	return C.GoString((*C.char)(unsafe.Pointer(ptr)))
}

func goStringToC(s string) (uintptr, func(), error) {
	cStr := C.CString(s)
	return uintptr(unsafe.Pointer(cStr)), func() { C.free(unsafe.Pointer(cStr)) }, nil
}
