//go:build linux

package main

func startSystemTray(app *App) {
	// System tray integration on Linux is optional / no-op without GTK appindicator.
}
