package service

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"sam-remake/internal/backup"
	"sam-remake/internal/idler"
	"sam-remake/internal/library"
	"sam-remake/internal/power"
	"sam-remake/internal/scheduler"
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
	mu             sync.Mutex
	client         *steam.Client
	currentAppID   uint32
	activeGameName string
	achievements   []steam.Achievement
	stats          []steam.StatDefinition
	scheduler      *scheduler.Scheduler
	idler          *idler.Manager
}

// ActiveSession represents the currently locked Steam game session.
type ActiveSession struct {
	AppID    uint32 `json:"appId"`
	GameName string `json:"gameName"`
}

// NewSAMService creates a new SAMService instance.
func NewSAMService(emit scheduler.EventEmitter) *SAMService {
	svc := &SAMService{
		idler: idler.NewManager(),
	}
	sched, err := scheduler.NewScheduler(svc, func(snap scheduler.QueueSnapshot) {
		svc.updateSleepGuard(snap.Running)
		if emit != nil {
			emit(snap)
		}
	})
	if err == nil {
		svc.scheduler = sched
	}
	return svc
}

func (s *SAMService) updateSleepGuard(queueRunning bool) {
	idlerActive := s.idler != nil && s.idler.ActiveCount() > 0
	power.SetPreventSleep(queueRunning || idlerActive)
}

// GetInstalledGames returns all locally installed Steam games from libraryfolders.vdf.
func (s *SAMService) GetInstalledGames() ([]library.Game, error) {
	steamPath, err := steam.GetSteamInstallPath()
	if err != nil {
		return nil, err
	}
	return library.DiscoverInstalledGames(steamPath)
}

func (s *SAMService) withSteamAppsChecker(fn func(library.SteamAppsChecker)) {
	s.mu.Lock()
	activeClient := s.client
	s.mu.Unlock()

	if activeClient != nil {
		fn(activeClient)
		return
	}

	var checker library.SteamAppsChecker
	client := &steam.Client{}
	if err := client.Connect(0); err == nil {
		defer client.Disconnect()
		checker = client
	}
	fn(checker)
}

// GetLibraryGames returns all owned Steam games (both installed and uninstalled).
func (s *SAMService) GetLibraryGames() ([]library.Game, error) {
	steamPath, err := steam.GetSteamInstallPath()
	if err != nil {
		return nil, err
	}

	var games []library.Game
	var discoverErr error
	s.withSteamAppsChecker(func(checker library.SteamAppsChecker) {
		games, discoverErr = library.DiscoverOwnedGames(steamPath, checker)
	})
	return games, discoverErr
}

// ResolveCustomAppID verifies ownership of an arbitrary AppID and resolves its metadata.
func (s *SAMService) ResolveCustomAppID(appID uint32) (library.Game, error) {
	installed := false
	if steamPath, err := steam.GetSteamInstallPath(); err == nil {
		if games, err := library.DiscoverInstalledGames(steamPath); err == nil {
			for _, g := range games {
				if g.AppID == appID {
					installed = true
					break
				}
			}
		}
	}

	var resolved library.Game
	var resolveErr error
	s.withSteamAppsChecker(func(checker library.SteamAppsChecker) {
		resolved, resolveErr = library.ResolveCustomAppID(appID, checker, installed)
	})
	return resolved, resolveErr
}

// ConnectGame disconnects any active session, connects to the given AppID, and returns achievements & stats.
func (s *SAMService) ConnectGame(appID uint32) (*GameSessionData, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if appID == 0 {
		return nil, fmt.Errorf("invalid AppID: 0")
	}

	if s.currentAppID != 0 && s.currentAppID != appID {
		name := s.activeGameName
		if name == "" {
			name = fmt.Sprintf("AppID %d", s.currentAppID)
		}
		return nil, fmt.Errorf("Gagal: Sesi game %s (AppID: %d) masih aktif. Harap putuskan koneksi (disconnect) terlebih dahulu.", name, s.currentAppID)
	}

	if s.client != nil {
		s.client.Disconnect()
		s.client = nil
		s.currentAppID = 0
		s.activeGameName = ""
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

	// Enrich with Steam Web API global rarity if available
	if rarityMap, err := steam.FetchGlobalRarity(appID); err == nil && len(rarityMap) > 0 {
		for i := range achievements {
			if pct, ok := rarityMap[achievements[i].ID]; ok {
				achievements[i].GlobalPercent = float32(pct)
			}
		}
	}

	s.client = client
	s.currentAppID = appID
	s.activeGameName = fmt.Sprintf("AppID %d", appID)
	if steamPath, err := steam.GetSteamInstallPath(); err == nil {
		if games, err := library.DiscoverInstalledGames(steamPath); err == nil {
			for _, g := range games {
				if g.AppID == appID && g.Name != "" {
					s.activeGameName = g.Name
					break
				}
			}
		}
	}
	s.achievements = achievements
	s.stats = stats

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
	}
	s.currentAppID = 0
	s.activeGameName = ""
	s.achievements = nil
	s.stats = nil
	return nil
}

// GetActiveSession returns the currently active locked game session, if any.
func (s *SAMService) GetActiveSession() (ActiveSession, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return ActiveSession{
		AppID:    s.currentAppID,
		GameName: s.activeGameName,
	}, nil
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

// FetchGlobalRarity fetches global achievement percentages from Steam Web API.
func (s *SAMService) FetchGlobalRarity(appID uint32) (map[string]float64, error) {
	return steam.FetchGlobalRarity(appID)
}

// UnlockAchievement implements scheduler.SteamUnlocker.
func (s *SAMService) UnlockAchievement(appID uint32, achievementID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.client == nil || s.currentAppID != appID {
		return fmt.Errorf("not connected to AppID %d", appID)
	}
	if err := s.client.SetAchievement(achievementID); err != nil {
		return err
	}
	if err := s.client.StoreStats(); err != nil {
		return err
	}
	s.client.RunCallbacks()
	return nil
}

// RunCallbacks implements scheduler.SteamUnlocker.
func (s *SAMService) RunCallbacks(appID uint32) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.client != nil && s.currentAppID == appID {
		s.client.RunCallbacks()
	}
}

// BuildSmartQueue builds and persists a timed unlock queue for the given achievement IDs.
func (s *SAMService) BuildSmartQueue(appID uint32, achievementIDs []string, config scheduler.SchedulerConfig) ([]scheduler.QueueItem, error) {
	if s.scheduler == nil {
		return nil, fmt.Errorf("scheduler not initialized")
	}

	s.mu.Lock()
	achByID := make(map[string]steam.Achievement, len(s.achievements))
	for _, a := range s.achievements {
		achByID[a.ID] = a
	}
	s.mu.Unlock()

	items := make([]scheduler.QueueItem, 0, len(achievementIDs))
	for _, id := range achievementIDs {
		a := achByID[id]
		name := a.Name
		if name == "" {
			name = id
		}
		items = append(items, scheduler.QueueItem{
			AchievementID: id,
			Name:          name,
			Description:   a.Description,
			RarityPercent: float64(a.GlobalPercent),
		})
	}

	return s.scheduler.BuildQueue(appID, items, config)
}

// StartQueue starts or resumes the Smart Queue worker.
func (s *SAMService) StartQueue(appID uint32) error {
	if s.scheduler == nil {
		return fmt.Errorf("scheduler not initialized")
	}
	return s.scheduler.StartQueue(appID)
}

// PauseQueue pauses the Smart Queue worker.
func (s *SAMService) PauseQueue() error {
	if s.scheduler == nil {
		return fmt.Errorf("scheduler not initialized")
	}
	return s.scheduler.PauseQueue()
}

// ClearQueue stops and clears the Smart Queue.
func (s *SAMService) ClearQueue() error {
	if s.scheduler == nil {
		return fmt.Errorf("scheduler not initialized")
	}
	return s.scheduler.ClearQueue()
}

// ReorderQueue updates the order of pending items in the Smart Queue.
func (s *SAMService) ReorderQueue(orderedIDs []string) error {
	if s.scheduler == nil {
		return fmt.Errorf("scheduler not initialized")
	}
	return s.scheduler.ReorderQueue(orderedIDs)
}

// RemoveQueueItem removes an item from the Smart Queue.
func (s *SAMService) RemoveQueueItem(id string) error {
	if s.scheduler == nil {
		return fmt.Errorf("scheduler not initialized")
	}
	return s.scheduler.RemoveItem(id)
}

// GetQueueState returns the current Smart Queue snapshot.
func (s *SAMService) GetQueueState() (*scheduler.QueueSnapshot, error) {
	if s.scheduler == nil {
		return nil, fmt.Errorf("scheduler not initialized")
	}
	snap := s.scheduler.GetState()
	return &snap, nil
}

// StartIdleGame starts a headless idle worker for the given AppID.
func (s *SAMService) StartIdleGame(appID uint32) error {
	if err := s.idler.StartIdleGame(appID); err != nil {
		return err
	}
	queueRunning := s.scheduler != nil && s.scheduler.GetState().Running
	s.updateSleepGuard(queueRunning)
	return nil
}

// StopIdleGame stops the headless idle worker for the given AppID.
func (s *SAMService) StopIdleGame(appID uint32) error {
	if err := s.idler.StopIdleGame(appID); err != nil {
		return err
	}
	queueRunning := s.scheduler != nil && s.scheduler.GetState().Running
	s.updateSleepGuard(queueRunning)
	return nil
}

// StopAllIdle stops all running headless idle workers.
func (s *SAMService) StopAllIdle() error {
	if err := s.idler.StopAllIdle(); err != nil {
		return err
	}
	queueRunning := s.scheduler != nil && s.scheduler.GetState().Running
	s.updateSleepGuard(queueRunning)
	return nil
}

// GetActiveIdlers returns all currently active idle sessions.
func (s *SAMService) GetActiveIdlers() ([]idler.IdlerSession, error) {
	return s.idler.GetActiveIdlers(), nil
}

// HasActiveBackgroundTasks reports whether the Smart Queue or any Idler is currently active.
func (s *SAMService) HasActiveBackgroundTasks() (bool, int) {
	queueRunning := s.scheduler != nil && s.scheduler.GetState().Running
	idlerCount := 0
	if s.idler != nil {
		idlerCount = s.idler.ActiveCount()
	}
	return queueRunning, idlerCount
}

// ExportGameSnapshot opens a SaveFileDialog and exports current achievements and stats to JSON.
func (s *SAMService) ExportGameSnapshot(ctx context.Context, appID uint32, gameName string) (string, error) {
	s.mu.Lock()
	if s.client == nil || s.currentAppID != appID {
		s.mu.Unlock()
		return "", fmt.Errorf("not connected to AppID %d", appID)
	}
	achCopy := append([]steam.Achievement(nil), s.achievements...)
	statCopy := append([]steam.StatDefinition(nil), s.stats...)
	s.mu.Unlock()

	defaultName := fmt.Sprintf("sam-backup-%d.json", appID)
	filePath, err := runtime.SaveFileDialog(ctx, runtime.SaveDialogOptions{
		Title:           "Export Game Snapshot",
		DefaultFilename: defaultName,
		Filters: []runtime.FileFilter{
			{DisplayName: "JSON Files (*.json)", Pattern: "*.json"},
		},
	})
	if err != nil || filePath == "" {
		return "", err
	}

	snap := backup.BuildSnapshot(appID, gameName, achCopy, statCopy)
	if err := backup.SaveSnapshotToFile(filePath, snap); err != nil {
		return "", err
	}
	return filePath, nil
}

// PreviewRestoreSnapshot opens an OpenFileDialog and computes the diff against the active game.
func (s *SAMService) PreviewRestoreSnapshot(ctx context.Context, appID uint32) (*backup.RestorePreview, error) {
	s.mu.Lock()
	if s.client == nil || s.currentAppID != appID {
		s.mu.Unlock()
		return nil, fmt.Errorf("not connected to AppID %d", appID)
	}
	achCopy := append([]steam.Achievement(nil), s.achievements...)
	statCopy := append([]steam.StatDefinition(nil), s.stats...)
	s.mu.Unlock()

	filePath, err := runtime.OpenFileDialog(ctx, runtime.OpenDialogOptions{
		Title: "Select Snapshot Backup JSON",
		Filters: []runtime.FileFilter{
			{DisplayName: "JSON Files (*.json)", Pattern: "*.json"},
		},
	})
	if err != nil || filePath == "" {
		return nil, err
	}

	snap, err := backup.LoadSnapshotFromFile(filePath)
	if err != nil {
		return nil, err
	}
	if snap.AppID != appID {
		return nil, fmt.Errorf("snapshot is for AppID %d, but current game is AppID %d", snap.AppID, appID)
	}

	return backup.DiffSnapshot(filePath, snap, achCopy, statCopy), nil
}

// ApplyRestoreSnapshot applies a previously previewed snapshot JSON file to Steam.
func (s *SAMService) ApplyRestoreSnapshot(appID uint32, filePath string) error {
	snap, err := backup.LoadSnapshotFromFile(filePath)
	if err != nil {
		return err
	}
	if snap.AppID != appID {
		return fmt.Errorf("snapshot AppID %d mismatch", snap.AppID)
	}

	s.mu.Lock()
	if s.client == nil || s.currentAppID != appID {
		s.mu.Unlock()
		return fmt.Errorf("not connected to AppID %d", appID)
	}
	curAchMap := make(map[string]bool, len(s.achievements))
	for _, a := range s.achievements {
		curAchMap[a.ID] = a.IsUnlocked
	}
	curStatMap := make(map[string]steam.StatDefinition, len(s.stats))
	for _, st := range s.stats {
		curStatMap[st.ID] = st
	}
	s.mu.Unlock()

	var achChanges []AchievementChange
	for _, b := range snap.Achievements {
		if cur, ok := curAchMap[b.ID]; ok && cur != b.Unlocked {
			achChanges = append(achChanges, AchievementChange{ID: b.ID, Unlock: b.Unlocked})
		}
	}

	var statChanges []StatChange
	for _, b := range snap.Stats {
		cur, ok := curStatMap[b.ID]
		if !ok {
			continue
		}
		if b.Type == "INT" && b.IntValue != cur.IntValue {
			statChanges = append(statChanges, StatChange{ID: b.ID, Type: "INT", IntValue: b.IntValue})
		} else if b.Type == "FLOAT" && b.FloatValue != cur.FloatValue {
			statChanges = append(statChanges, StatChange{ID: b.ID, Type: "FLOAT", FloatValue: b.FloatValue})
		}
	}

	return s.CommitChanges(appID, achChanges, statChanges)
}
