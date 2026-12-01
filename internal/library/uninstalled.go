package library

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	samGamesXMLURL     = "https://gib.me/sam/games.xml"
	steamAppDetailsURL = "https://store.steampowered.com/api/appdetails?appids=%d"
	appListCacheTTL    = 24 * time.Hour
)

// SteamAppsChecker abstracts ISteamApps calls for ownership and name resolution.
type SteamAppsChecker interface {
	IsSubscribedApp(appID uint32) bool
	GetAppName(appID uint32) string
}

type gamesXML struct {
	Games []struct {
		Type  string `xml:"type,attr"`
		AppID uint32 `xml:",chardata"`
	} `xml:"game"`
}

type appListEntry struct {
	AppID uint32 `json:"appid"`
	Name  string `json:"name,omitempty"`
}

// DiscoverOwnedGames merges locally installed games with owned uninstalled games
// discovered from the cached SAM games list filtered by ISteamApps::IsSubscribedApp.
func DiscoverOwnedGames(steamInstallPath string, checker SteamAppsChecker) ([]Game, error) {
	installed, err := DiscoverInstalledGames(steamInstallPath)
	if err != nil {
		installed = nil
	}

	if checker == nil {
		return installed, nil
	}

	seen := make(map[uint32]bool, len(installed))
	games := make([]Game, 0, len(installed))
	for _, g := range installed {
		seen[g.AppID] = true
		games = append(games, g)
	}

	entries, err := loadAppList()
	if err == nil {
		for _, entry := range entries {
			if entry.AppID == 0 || seen[entry.AppID] {
				continue
			}
			if !checker.IsSubscribedApp(entry.AppID) {
				continue
			}
			seen[entry.AppID] = true
			name := strings.TrimSpace(entry.Name)
			if name == "" {
				name = strings.TrimSpace(checker.GetAppName(entry.AppID))
			}
			if name == "" {
				name = fmt.Sprintf("App %d", entry.AppID)
			}
			games = append(games, Game{
				AppID:       entry.AppID,
				Name:        name,
				IsInstalled: false,
				HeaderURL:   fmt.Sprintf("https://cdn.cloudflare.steamstatic.com/steam/apps/%d/header.jpg", entry.AppID),
			})
		}
	}

	sort.Slice(games, func(i, j int) bool {
		return strings.ToLower(games[i].Name) < strings.ToLower(games[j].Name)
	})

	return games, nil
}

// ResolveCustomAppID verifies ownership of an arbitrary AppID and resolves its metadata.
func ResolveCustomAppID(appID uint32, checker SteamAppsChecker, installed bool) (Game, error) {
	if appID == 0 {
		return Game{}, fmt.Errorf("invalid AppID 0")
	}
	if checker != nil && !checker.IsSubscribedApp(appID) {
		return Game{}, fmt.Errorf("akun Steam saat ini tidak memiliki AppID %d", appID)
	}

	var name string
	if checker != nil {
		name = strings.TrimSpace(checker.GetAppName(appID))
	}
	if name == "" {
		name = fetchStoreAppName(appID)
	}
	if name == "" {
		name = fmt.Sprintf("App %d", appID)
	}

	return Game{
		AppID:       appID,
		Name:        name,
		IsInstalled: installed,
		HeaderURL:   fmt.Sprintf("https://cdn.cloudflare.steamstatic.com/steam/apps/%d/header.jpg", appID),
	}, nil
}

func loadAppList() ([]appListEntry, error) {
	cachePath, err := appListCachePath()
	if err == nil {
		if info, statErr := os.Stat(cachePath); statErr == nil && time.Since(info.ModTime()) < appListCacheTTL {
			if data, readErr := os.ReadFile(cachePath); readErr == nil {
				var cached []appListEntry
				if jsonErr := json.Unmarshal(data, &cached); jsonErr == nil && len(cached) > 0 {
					return cached, nil
				}
			}
		}
	}

	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Get(samGamesXMLURL)
	if err != nil {
		// Fall back to stale cache if network fails.
		if cachePath != "" {
			if data, readErr := os.ReadFile(cachePath); readErr == nil {
				var cached []appListEntry
				if jsonErr := json.Unmarshal(data, &cached); jsonErr == nil && len(cached) > 0 {
					return cached, nil
				}
			}
		}
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("games.xml returned HTTP %d", resp.StatusCode)
	}

	var parsed gamesXML
	if err := xml.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return nil, err
	}

	entries := make([]appListEntry, 0, len(parsed.Games))
	for _, g := range parsed.Games {
		if g.AppID != 0 {
			entries = append(entries, appListEntry{AppID: g.AppID})
		}
	}

	if cachePath != "" && len(entries) > 0 {
		if encoded, err := json.Marshal(entries); err == nil {
			_ = os.MkdirAll(filepath.Dir(cachePath), 0o755)
			_ = os.WriteFile(cachePath, encoded, 0o644)
		}
	}

	return entries, nil
}

func appListCachePath() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(cfgDir, "sam-remake", "applist_cache.json"), nil
}

func fetchStoreAppName(appID uint32) string {
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Get(fmt.Sprintf(steamAppDetailsURL, appID))
	if err != nil {
		return ""
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return ""
	}

	var raw map[string]struct {
		Success bool `json:"success"`
		Data    struct {
			Name string `json:"name"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return ""
	}
	key := strconv.FormatUint(uint64(appID), 10)
	if entry, ok := raw[key]; ok && entry.Success {
		return strings.TrimSpace(entry.Data.Name)
	}
	return ""
}
