package library

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// Game represents a Steam game discovered from local ACF manifests or Steam library.
type Game struct {
	AppID       uint32 `json:"appId"`
	Name        string `json:"name"`
	IsInstalled bool   `json:"isInstalled"`
	InstallDir  string `json:"installDir"`
	LibraryDir  string `json:"libraryDir"`
	HeaderURL   string `json:"headerUrl"`
}

// InstalledGame is an alias for Game kept for compatibility.
type InstalledGame = Game

var kvRegex = regexp.MustCompile(`^\s*"([^"]+)"\s+"([^"]*)"\s*$`)

// DiscoverInstalledGames parses steamapps/libraryfolders.vdf and appmanifest_*.acf files.
func DiscoverInstalledGames(steamInstallPath string) ([]InstalledGame, error) {
	vdfPath := filepath.Join(steamInstallPath, "steamapps", "libraryfolders.vdf")
	libPaths, err := parseLibraryFolders(vdfPath)
	if err != nil {
		// Fallback to the main Steam install path if libraryfolders.vdf is missing.
		libPaths = []string{steamInstallPath}
	}

	seen := make(map[uint32]bool)
	var games []InstalledGame

	for _, libPath := range libPaths {
		steamappsDir := filepath.Join(libPath, "steamapps")
		entries, err := os.ReadDir(steamappsDir)
		if err != nil {
			continue
		}
		for _, entry := range entries {
			name := entry.Name()
			if !strings.HasPrefix(name, "appmanifest_") || !strings.HasSuffix(name, ".acf") {
				continue
			}
			game, err := parseAppManifest(filepath.Join(steamappsDir, name), libPath)
			if err != nil || game.AppID == 0 {
				continue
			}
			if !seen[game.AppID] {
				seen[game.AppID] = true
				games = append(games, game)
			}
		}
	}

	sort.Slice(games, func(i, j int) bool {
		return strings.ToLower(games[i].Name) < strings.ToLower(games[j].Name)
	})

	return games, nil
}

func parseLibraryFolders(vdfPath string) ([]string, error) {
	f, err := os.Open(vdfPath)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	var paths []string
	seen := make(map[string]bool)
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		matches := kvRegex.FindStringSubmatch(scanner.Text())
		if len(matches) == 3 && strings.EqualFold(matches[1], "path") {
			p := filepath.Clean(strings.ReplaceAll(matches[2], `\\`, `\`))
			if p != "" && !seen[p] {
				seen[p] = true
				paths = append(paths, p)
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	if len(paths) == 0 {
		return nil, fmt.Errorf("no library paths found in %s", vdfPath)
	}
	return paths, nil
}

func parseAppManifest(acfPath string, libPath string) (InstalledGame, error) {
	f, err := os.Open(acfPath)
	if err != nil {
		return InstalledGame{}, err
	}
	defer f.Close()

	game := Game{
		IsInstalled: true,
		LibraryDir:  libPath,
	}
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		matches := kvRegex.FindStringSubmatch(scanner.Text())
		if len(matches) != 3 {
			continue
		}
		key, val := strings.ToLower(matches[1]), matches[2]
		switch key {
		case "appid":
			if id, err := strconv.ParseUint(val, 10, 32); err == nil {
				game.AppID = uint32(id)
				game.HeaderURL = fmt.Sprintf("https://cdn.cloudflare.steamstatic.com/steam/apps/%d/header.jpg", game.AppID)
			}
		case "name":
			game.Name = val
		case "installdir":
			game.InstallDir = val
		}
	}
	return game, scanner.Err()
}
