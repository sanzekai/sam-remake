//go:build linux

package steam

import (
	"fmt"
	"os"
	"path/filepath"
)

// GetSteamInstallPath resolves the Steam installation directory on Linux.
func GetSteamInstallPath() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("failed to get user home directory: %w", err)
	}

	candidates := []string{
		filepath.Join(home, ".steam", "steam"),
		filepath.Join(home, ".local", "share", "Steam"),
		filepath.Join(home, ".var", "app", "com.valvesoftware.Steam", ".local", "share", "Steam"),
	}

	for _, dir := range candidates {
		if info, err := os.Stat(dir); err == nil && info.IsDir() {
			return dir, nil
		}
	}

	return "", fmt.Errorf("steam installation path not found in ~/.steam/steam, ~/.local/share/Steam, or Flatpak Steam")
}
