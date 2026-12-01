package backup

import (
	"encoding/json"
	"fmt"
	"os"
	"time"

	"sam-remake/internal/steam"
)

// AchievementBackup represents a single achievement state in a JSON snapshot.
type AchievementBackup struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Unlocked   bool   `json:"unlocked"`
	UnlockTime uint32 `json:"unlockTime"`
}

// StatBackup represents a single stat value in a JSON snapshot.
type StatBackup struct {
	ID          string  `json:"id"`
	DisplayName string  `json:"displayName"`
	Type        string  `json:"type"`
	IntValue    int32   `json:"intValue"`
	FloatValue  float32 `json:"floatValue"`
}

// Snapshot is the full JSON backup of a game's achievements and stats.
type Snapshot struct {
	AppID        uint32              `json:"appId"`
	GameName     string              `json:"gameName"`
	ExportedAt   string              `json:"exportedAt"`
	Achievements []AchievementBackup `json:"achievements"`
	Stats        []StatBackup        `json:"stats"`
}

// RestorePreview summarizes the differences between a backup file and the current Steam state.
type RestorePreview struct {
	FilePath      string `json:"filePath"`
	AppID         uint32 `json:"appId"`
	ExportedAt    string `json:"exportedAt"`
	ToUnlock      int    `json:"toUnlock"`
	ToLock        int    `json:"toLock"`
	StatsToChange int    `json:"statsToChange"`
	TotalDiffs    int    `json:"totalDiffs"`
}

// BuildSnapshot constructs a Snapshot from current achievements and stats.
func BuildSnapshot(appID uint32, gameName string, achievements []steam.Achievement, stats []steam.StatDefinition) Snapshot {
	achList := make([]AchievementBackup, 0, len(achievements))
	for _, a := range achievements {
		achList = append(achList, AchievementBackup{
			ID:         a.ID,
			Name:       a.Name,
			Unlocked:   a.IsUnlocked,
			UnlockTime: a.UnlockTime,
		})
	}

	statList := make([]StatBackup, 0, len(stats))
	for _, s := range stats {
		statList = append(statList, StatBackup{
			ID:          s.ID,
			DisplayName: s.DisplayName,
			Type:        s.Type,
			IntValue:    s.IntValue,
			FloatValue:  s.FloatValue,
		})
	}

	return Snapshot{
		AppID:        appID,
		GameName:     gameName,
		ExportedAt:   time.Now().UTC().Format(time.RFC3339),
		Achievements: achList,
		Stats:        statList,
	}
}

// SaveSnapshotToFile writes the Snapshot JSON to disk.
func SaveSnapshotToFile(filePath string, snap Snapshot) error {
	data, err := json.MarshalIndent(snap, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(filePath, data, 0o644)
}

// LoadSnapshotFromFile reads and parses a Snapshot JSON file.
func LoadSnapshotFromFile(filePath string) (*Snapshot, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}
	var snap Snapshot
	if err := json.Unmarshal(data, &snap); err != nil {
		return nil, fmt.Errorf("invalid snapshot JSON: %w", err)
	}
	if snap.AppID == 0 {
		return nil, fmt.Errorf("snapshot missing valid appId")
	}
	return &snap, nil
}

// DiffSnapshot computes how many achievements and stats differ from the current state.
func DiffSnapshot(filePath string, snap *Snapshot, currentAch []steam.Achievement, currentStats []steam.StatDefinition) *RestorePreview {
	curAchMap := make(map[string]bool, len(currentAch))
	for _, a := range currentAch {
		curAchMap[a.ID] = a.IsUnlocked
	}

	curStatMap := make(map[string]steam.StatDefinition, len(currentStats))
	for _, s := range currentStats {
		curStatMap[s.ID] = s
	}

	preview := &RestorePreview{
		FilePath:   filePath,
		AppID:      snap.AppID,
		ExportedAt: snap.ExportedAt,
	}

	for _, b := range snap.Achievements {
		curUnlocked, exists := curAchMap[b.ID]
		if !exists {
			continue
		}
		if b.Unlocked && !curUnlocked {
			preview.ToUnlock++
		} else if !b.Unlocked && curUnlocked {
			preview.ToLock++
		}
	}

	for _, b := range snap.Stats {
		cur, exists := curStatMap[b.ID]
		if !exists {
			continue
		}
		if b.Type == "INT" && b.IntValue != cur.IntValue {
			preview.StatsToChange++
		} else if b.Type == "FLOAT" && b.FloatValue != cur.FloatValue {
			preview.StatsToChange++
		}
	}

	preview.TotalDiffs = preview.ToUnlock + preview.ToLock + preview.StatsToChange
	return preview
}
