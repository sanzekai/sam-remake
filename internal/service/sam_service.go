package service

import (
	"fmt"
	"sync"
	"time"

	"sam-remake/internal/library"
	"sam-remake/internal/steam"
)

// GameSessionData holds the loaded achievements and stats for an active Steam AppID session.
type GameSessionData struct {
	AppID        uint32                 `json:"appId"`
	Achievements []steam.Achievement    `json:"achievements"`
	Stats        []steam.StatDefinition `json:"stats"`
}

// AchievementChange represents a pending unlock/lock change for a single achievement.
type AchievementChange struct {
	ID     string `json:"id"`
	Unlock bool   `json:"unlock"`
}

// StatChange represents a pending stat value update.
type StatChange struct {
	ID         string  `json:"id"`
	Type       string  `json:"type"` // "INT" or "FLOAT"
	IntValue   int32   `json:"intValue"`
	FloatValue float32 `json:"floatValue"`
}

// SAMService provides a thread-safe bridge between the Wails UI and Steamworks.
type SAMService struct {
	mu           sync.Mutex
	client       *steam.Client
	currentAppID uint32
}

// NewSAMService creates a new SAMService instance.
func NewSAMService() *SAMService {
	return &SAMService{}
}

// GetInstalledGames returns all locally installed Steam games from libraryfolders.vdf.
func (s *SAMService) GetInstalledGames() ([]library.Game, error) {
	steamPath, err := steam.GetSteamInstallPath()
	if err != nil {
		return nil, err
	}
	return library.DiscoverInstalledGames(steamPath)
}

// ConnectGame disconnects any active session, connects to the given AppID, and returns achievements & stats.
func (s *SAMService) ConnectGame(appID uint32) (*GameSessionData, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if appID == 0 {
		return nil, fmt.Errorf("invalid AppID: 0")
	}

	if s.client != nil {
		s.client.Disconnect()
		s.client = nil
		s.currentAppID = 0
	}

	client := &steam.Client{}
	if err := client.Connect(appID); err != nil {
		return nil, err
	}

	if err := client.RequestStats(10 * time.Second); err != nil {
		client.Disconnect()
		return nil, err
	}

	achievements, err := client.GetAchievements()
	if err != nil {
		client.Disconnect()
		return nil, err
	}

	var stats []steam.StatDefinition
	if steamPath, err := steam.GetSteamInstallPath(); err == nil {
		if schema, err := steam.LoadGameSchema(steamPath, appID); err == nil {
			for i := range achievements {
				if info, ok := schema.AchievementIcons[achievements[i].ID]; ok {
					if info.Icon != "" {
						achievements[i].IconURL = fmt.Sprintf("https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/%d/%s", appID, info.Icon)
					}
					if info.IconGray != "" {
						achievements[i].IconGrayURL = fmt.Sprintf("https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/%d/%s", appID, info.IconGray)
					}
					if info.Hidden {
						achievements[i].Hidden = true
					}
				}
			}

			for _, st := range schema.Stats {
				if st.Type == "INT" {
					if v, err := client.GetStatInt(st.ID); err == nil {
						st.IntValue = v
					}
				} else if st.Type == "FLOAT" {
					if v, err := client.GetStatFloat(st.ID); err == nil {
						st.FloatValue = v
					}
				}
				stats = append(stats, st)
			}
		}
	}

	s.client = client
	s.currentAppID = appID

	return &GameSessionData{
		AppID:        appID,
		Achievements: achievements,
		Stats:        stats,
	}, nil
}

// DisconnectGame releases the active Steamworks session.
func (s *SAMService) DisconnectGame() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.client != nil {
		s.client.Disconnect()
		s.client = nil
		s.currentAppID = 0
	}
	return nil
}

// CommitChanges applies pending achievement and stat updates and calls StoreStats.
func (s *SAMService) CommitChanges(appID uint32, changes []AchievementChange, statChanges []StatChange) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.client == nil || s.currentAppID != appID {
		return fmt.Errorf("not connected to AppID %d", appID)
	}

	for _, ch := range changes {
		if ch.Unlock {
			if err := s.client.SetAchievement(ch.ID); err != nil {
				return err
			}
		} else {
			if err := s.client.ClearAchievement(ch.ID); err != nil {
				return err
			}
		}
	}

	for _, st := range statChanges {
		switch st.Type {
		case "INT":
			if err := s.client.SetStatInt(st.ID, st.IntValue); err != nil {
				return err
			}
		case "FLOAT":
			if err := s.client.SetStatFloat(st.ID, st.FloatValue); err != nil {
				return err
			}
		}
	}

	if err := s.client.StoreStats(); err != nil {
		return err
	}
	s.client.RunCallbacks()
	return nil
}

// ResetAllStats resets all stats (and optionally achievements) for the connected AppID.
func (s *SAMService) ResetAllStats(appID uint32, alsoAchievements bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.client == nil || s.currentAppID != appID {
		return fmt.Errorf("not connected to AppID %d", appID)
	}

	if err := s.client.ResetAllStats(alsoAchievements); err != nil {
		return err
	}
	if err := s.client.StoreStats(); err != nil {
		return err
	}
	s.client.RunCallbacks()
	return nil
}
