package main

import (
	"context"

	"sam-remake/internal/library"
	"sam-remake/internal/service"
)

// App struct exposes backend methods to the Wails frontend.
type App struct {
	ctx context.Context
	sam *service.SAMService
}

// NewApp creates a new App application struct.
func NewApp() *App {
	return &App{
		sam: service.NewSAMService(),
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

func (a *App) shutdown(ctx context.Context) {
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
