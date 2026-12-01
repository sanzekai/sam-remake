# SAM Remake — Sprint Plan

## Sprint 1: Core Steamworks Bridge & CLI Verification
- Implement OS-specific Steamworks loader (`steamclient64.dll` via Windows Registry `HKCU\Software\Valve\Steam`, `steamclient.so` via `~/.steam/steam` on Linux) using `//go:build windows` and `//go:build linux`.
- Implement `ISteamClient` and `ISteamUserStats` vtable bindings.
- Implement `libraryfolders.vdf` / local Steam appinfo parser to list owned/installed games.
- Build a CLI test command to verify fetching and unlocking achievements for a target AppID.

## Sprint 2: Modern Desktop UI (Wails + React + Tailwind)
- Build Wails Go-to-Frontend bindings for game list, achievements, stats, and commit operations.
- Implement Dark Mode UI with React TypeScript + Tailwind CSS:
  - **Game Picker** (search, filter, AppID input).
  - **Achievement List** (icon, name, description, lock/unlock toggle, search/filter).
  - **Stats Editor** (view/edit numeric & avg-rate stats).
  - **Commit Changes** workflow with confirmation and status feedback.

## Sprint 3: Smart Queue Scheduler & Rarity Sort
- Implement **Auto-Sort by Global Rarity** using Steam Web API (`GetGlobalAchievementPercentagesForApp`).
- Implement **Smart Queue & Timed Unlocker**:
  - Configurable base interval + **Random Jitter**.
  - **Multi-Phase Pause** (e.g., unlock N achievements, pause X minutes).
  - **Persistent State** (save/resume queue state across restarts).
- Add Scheduler UI controls and live progress indicators.

## Sprint 4: Multi-Game Idler, Backup/Restore, Tray & Release
- Implement **Multi-Game Headless Idler** (idle multiple AppIDs concurrently).
- Implement **Snapshot Backup / Restore (JSON)** for achievements and stats.
- Add **System Tray** integration and **Anti-Sleep Guard** (OS-specific build tags).
- Configure cross-platform release builds (Windows & Linux).
