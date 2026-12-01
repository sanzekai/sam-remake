package main

import (
	"flag"
	"fmt"
	"os"
	"time"

	"sam-remake/internal/library"
	"sam-remake/internal/steam"
)

func main() {
	listInstalled := flag.Bool("list-installed", false, "List all installed Steam games from libraryfolders.vdf")
	appID := flag.Uint("appid", 0, "Steam AppID to connect to")
	listAch := flag.Bool("list", false, "List all achievements for the specified AppID")
	unlockID := flag.String("unlock", "", "Unlock the specified achievement ID")
	lockID := flag.String("lock", "", "Lock (clear) the specified achievement ID")
	flag.Parse()

	if *listInstalled {
		steamPath, err := steam.GetSteamInstallPath()
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error: %v\n", err)
			os.Exit(1)
		}
		games, err := library.DiscoverInstalledGames(steamPath)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Found %d installed games (Steam: %s):\n", len(games), steamPath)
		for _, g := range games {
			fmt.Printf("  [%d] %s\n", g.AppID, g.Name)
		}
		return
	}

	if *appID == 0 {
		flag.Usage()
		os.Exit(1)
	}

	client := &steam.Client{}
	if err := client.Connect(uint32(*appID)); err != nil {
		fmt.Fprintf(os.Stderr, "Connect failed: %v\n", err)
		os.Exit(1)
	}
	defer client.Disconnect()

	if err := client.RequestStats(10 * time.Second); err != nil {
		fmt.Fprintf(os.Stderr, "RequestStats failed: %v\n", err)
		os.Exit(1)
	}

	if *unlockID != "" {
		if err := client.SetAchievement(*unlockID); err != nil {
			fmt.Fprintf(os.Stderr, "SetAchievement failed: %v\n", err)
			os.Exit(1)
		}
		if err := client.StoreStats(); err != nil {
			fmt.Fprintf(os.Stderr, "StoreStats failed: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Unlocked achievement: %s\n", *unlockID)
	}

	if *lockID != "" {
		if err := client.ClearAchievement(*lockID); err != nil {
			fmt.Fprintf(os.Stderr, "ClearAchievement failed: %v\n", err)
			os.Exit(1)
		}
		if err := client.StoreStats(); err != nil {
			fmt.Fprintf(os.Stderr, "StoreStats failed: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Locked achievement: %s\n", *lockID)
	}

	if *listAch {
		achievements, err := client.GetAchievements()
		if err != nil {
			fmt.Fprintf(os.Stderr, "GetAchievements failed: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("AppID %d — %d achievements:\n", *appID, len(achievements))
		for _, a := range achievements {
			status := "[LOCKED]  "
			if a.IsUnlocked {
				status = "[UNLOCKED]"
			}
			fmt.Printf("  %s %-32s | %s (%.1f%%)\n", status, a.ID, a.Name, a.GlobalPercent)
		}
	}
}
