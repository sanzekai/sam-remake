//go:build windows

package steam

import (
	"fmt"

	"golang.org/x/sys/windows/registry"
)

// GetSteamInstallPath resolves the Steam installation directory from the Windows Registry.
func GetSteamInstallPath() (string, error) {
	keys := []struct {
		root registry.Key
		path string
		name string
	}{
		{registry.CURRENT_USER, `Software\Valve\Steam`, "SteamPath"},
		{registry.CURRENT_USER, `Software\Valve\Steam`, "InstallPath"},
		{registry.LOCAL_MACHINE, `SOFTWARE\WOW6432Node\Valve\Steam`, "InstallPath"},
		{registry.LOCAL_MACHINE, `SOFTWARE\Valve\Steam`, "InstallPath"},
	}

	for _, k := range keys {
		regKey, err := registry.OpenKey(k.root, k.path, registry.QUERY_VALUE)
		if err != nil {
			continue
		}
		val, _, err := regKey.GetStringValue(k.name)
		regKey.Close()
		if err == nil && val != "" {
			return val, nil
		}
	}

	return "", fmt.Errorf("steam installation path not found in Windows Registry")
}
