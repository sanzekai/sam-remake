//go:build windows

package main

import (
	_ "embed"
	"fmt"
	"time"

	"github.com/energye/systray"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed build/windows/icon.ico
var trayIconBytes []byte

func startSystemTray(app *App) {
	go systray.Run(func() {
		systray.SetIcon(trayIconBytes)
		systray.SetTitle("SAM Remake")
		systray.SetTooltip("SAM Remake — Steam Achievement Manager")

		mOpen := systray.AddMenuItem("Open SAM Remake", "Show main window")
		mStatus := systray.AddMenuItem("Queue: Idle | Idlers: 0", "Active Queue / Idler status")
		mStatus.Disable()
		systray.AddSeparator()
		mQuit := systray.AddMenuItem("Quit", "Exit SAM Remake")

		mOpen.Click(func() {
			if app.ctx != nil {
				runtime.WindowShow(app.ctx)
			}
		})

		mQuit.Click(func() {
			app.RequestQuit()
			systray.Quit()
		})

		go func() {
			ticker := time.NewTicker(2 * time.Second)
			defer ticker.Stop()

			for range ticker.C {
				queueActive, idlerCount := app.sam.HasActiveBackgroundTasks()
				qStr := "Idle"
				if queueActive {
					qStr = "Running"
				}
				mStatus.SetTitle(fmt.Sprintf("Queue: %s | Idlers: %d", qStr, idlerCount))
			}
		}()
	}, func() {})
}
