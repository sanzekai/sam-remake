package main

import (
	"context"
	"sync/atomic"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"sam-remake/internal/backup"
	"sam-remake/internal/idler"
	"sam-remake/internal/library"
	"sam-remake/internal/power"
	"sam-remake/internal/scheduler"
	"sam-remake/internal/service"
)

// App struct exposes backend methods to the Wails frontend.
type App struct {
	ctx       context.Context
	sam       *service.SAMService
	forceQuit atomic.Bool
}

// NewApp creates a new App application struct.
func NewApp() *App {
	app := &App{}
	app.sam = service.NewSAMService(func(snap scheduler.QueueSnapshot) {
		if app.ctx != nil {
			runtime.EventsEmit(app.ctx, "queue:tick", snap)
		}
	})
	return app
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	startSystemTray(a)
}

func (a *App) beforeClose(ctx context.Context) bool {
	if a.forceQuit.Load() {
		return false
	}
	queueActive, idlerCount := a.sam.HasActiveBackgroundTasks()
	if queueActive || idlerCount > 0 {
		runtime.WindowHide(ctx)
		return true
	}
	return false
}

func (a *App) shutdown(ctx context.Context) {
	_ = a.sam.PauseQueue()
	_ = a.sam.StopAllIdle()
	_ = a.sam.DisconnectGame()
	power.SetPreventSleep(false)
}

// RequestQuit forces the application to close even if background tasks are running.
func (a *App) RequestQuit() {
	a.forceQuit.Store(true)
	if a.ctx != nil {
		runtime.Quit(a.ctx)
	}
}

// GetInstalledGames returns locally installed Steam games.
func (a *App) GetInstalledGames() ([]library.Game, error) {
	return a.sam.GetInstalledGames()
}

// GetLibraryGames returns all owned Steam games (installed and uninstalled).
func (a *App) GetLibraryGames() ([]library.Game, error) {
	return a.sam.GetLibraryGames()
}

// ResolveCustomAppID verifies ownership of an arbitrary AppID and resolves its metadata.
func (a *App) ResolveCustomAppID(appID uint32) (library.Game, error) {
	return a.sam.ResolveCustomAppID(appID)
}

// ConnectGame connects to a Steam AppID and loads achievements and stats.
func (a *App) ConnectGame(appID uint32) (*service.GameSessionData, error) {
	return a.sam.ConnectGame(appID)
}

// DisconnectGame disconnects the active Steam session.
func (a *App) DisconnectGame() error {
	return a.sam.DisconnectGame()
}

// GetActiveSession returns the currently locked Steam game session, if any.
func (a *App) GetActiveSession() (service.ActiveSession, error) {
	return a.sam.GetActiveSession()
}

// CommitChanges applies pending achievement and stat updates to Steam.
func (a *App) CommitChanges(appID uint32, changes []service.AchievementChange, statChanges []service.StatChange) error {
	return a.sam.CommitChanges(appID, changes, statChanges)
}

// ResetAllStats resets all stats (and optionally achievements) for the connected AppID.
func (a *App) ResetAllStats(appID uint32, alsoAchievements bool) error {
	return a.sam.ResetAllStats(appID, alsoAchievements)
}

// FetchGlobalRarity fetches global achievement percentages from Steam Web API.
func (a *App) FetchGlobalRarity(appID uint32) (map[string]float64, error) {
	return a.sam.FetchGlobalRarity(appID)
}

// BuildSmartQueue builds and persists a timed achievement unlock queue.
func (a *App) BuildSmartQueue(appID uint32, achievementIDs []string, config scheduler.SchedulerConfig) ([]scheduler.QueueItem, error) {
	return a.sam.BuildSmartQueue(appID, achievementIDs, config)
}

// StartQueue starts or resumes the Smart Queue worker.
func (a *App) StartQueue(appID uint32) error {
	return a.sam.StartQueue(appID)
}

// PauseQueue pauses the running Smart Queue worker.
func (a *App) PauseQueue() error {
	return a.sam.PauseQueue()
}

// ClearQueue clears the Smart Queue and stops any active worker.
func (a *App) ClearQueue() error {
	return a.sam.ClearQueue()
}

// ReorderQueue reorders pending items in the Smart Queue.
func (a *App) ReorderQueue(orderedIDs []string) error {
	return a.sam.ReorderQueue(orderedIDs)
}

// RemoveQueueItem removes a single item from the Smart Queue.
func (a *App) RemoveQueueItem(id string) error {
	return a.sam.RemoveQueueItem(id)
}

// GetQueueState returns the current Smart Queue snapshot.
func (a *App) GetQueueState() (*scheduler.QueueSnapshot, error) {
	return a.sam.GetQueueState()
}

// StartIdleGame starts a headless idle sub-process for the given AppID.
func (a *App) StartIdleGame(appID uint32) error {
	return a.sam.StartIdleGame(appID)
}

// StopIdleGame stops the headless idle sub-process for the given AppID.
func (a *App) StopIdleGame(appID uint32) error {
	return a.sam.StopIdleGame(appID)
}

// StopAllIdle stops all running headless idle sub-processes.
func (a *App) StopAllIdle() error {
	return a.sam.StopAllIdle()
}

// GetActiveIdlers returns all currently active idle sessions.
func (a *App) GetActiveIdlers() ([]idler.IdlerSession, error) {
	return a.sam.GetActiveIdlers()
}

// ExportGameSnapshot exports the active game's achievements and stats to a JSON file.
func (a *App) ExportGameSnapshot(appID uint32, gameName string) (string, error) {
	return a.sam.ExportGameSnapshot(a.ctx, appID, gameName)
}

// PreviewRestoreSnapshot opens a backup JSON file and previews differences against Steam.
func (a *App) PreviewRestoreSnapshot(appID uint32) (*backup.RestorePreview, error) {
	return a.sam.PreviewRestoreSnapshot(a.ctx, appID)
}

// ApplyRestoreSnapshot applies the selected backup JSON file to Steam.
func (a *App) ApplyRestoreSnapshot(appID uint32, filePath string) error {
	return a.sam.ApplyRestoreSnapshot(appID, filePath)
}
