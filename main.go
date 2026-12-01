package main

import (
	"embed"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"sam-remake/internal/steam"
)

//go:embed all:frontend/dist
var assets embed.FS

func runIdleWorker(appID uint32) {
	if appID == 0 {
		os.Exit(1)
	}
	client := &steam.Client{}
	if err := client.Connect(appID); err != nil {
		fmt.Fprintf(os.Stderr, "idle-worker connect failed: %v\n", err)
		os.Exit(1)
	}
	defer client.Disconnect()

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)

	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-sigCh:
			return
		case <-ticker.C:
			client.RunCallbacks()
		}
	}
}

func main() {
	idleWorker := flag.Bool("idle-worker", false, "Run in headless Steam idle worker mode")
	idleAppID := flag.Uint("appid", 0, "Steam AppID for --idle-worker mode")
	flag.Parse()

	if *idleWorker {
		runIdleWorker(uint32(*idleAppID))
		return
	}

	app := NewApp()

	err := wails.Run(&options.App{
		Title:     "SAM Remake",
		Width:     1280,
		Height:    800,
		MinWidth:  960,
		MinHeight: 640,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 27, G: 40, B: 56, A: 1},
		OnStartup:        app.startup,
		OnBeforeClose:    app.beforeClose,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
