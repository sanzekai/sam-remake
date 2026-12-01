package main

import (
	"context"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"sam-remake/internal/library"
	"sam-remake/internal/scheduler"
	"sam-remake/internal/service"
)

// App struct exposes backend methods to the Wails frontend.
type App struct {
	ctx context.Context
	sam *service.SAMService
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
}

func (a *App) shutdown(ctx context.Context) {
	_ = a.sam.PauseQueue()
	_ = a.sam.DisconnectGame()
}

// GetInstalledGames returns locally installed Steam games.
func (a *App) GetInstalledGames() ([]library.Game, error) {
	return a.sam.GetInstalledGames()
}

// ConnectGame connects to a Steam AppID and loads achievements and stats.
func (a *App) ConnectGame(appID uint32) (*service.GameSessionData, error) {
	return a.sam.ConnectGame(appID)
}

// DisconnectGame disconnects the active Steam session.
func (a *App) DisconnectGame() error {
	return a.sam.DisconnectGame()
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
