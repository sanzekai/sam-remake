# SAM Remake — System Architecture

## Overview
**SAM Remake** is a modern, cross-platform Steam Achievement Manager built with **Go + Wails v2 + React (TypeScript) + Tailwind CSS**.

## Core Architectural Principles

### 1. Direct Steamworks Integration (No Per-Game DLLs, No Game Install Required)
- **Windows:** Backend Go loads `steamclient64.dll` directly by resolving the Steam installation path from Windows Registry (`HKCU\Software\Valve\Steam\SteamPath` / `SteamExe`).
- **Linux:** Backend Go loads `steamclient.so` directly from `~/.steam/steam` (or standard Steam Linux paths).
- **No `steam_api64.dll`:** We never rely on per-game `steam_api64.dll` / `libsteam_api.so` files, allowing achievement and stat management even when games are not installed.
- **Vtable & Structs:** Interfaces such as `ISteamClient` and `ISteamUserStats` are called via native Go FFI / syscall / cgo-free or minimal-cgo vtable dispatch, referencing `references/SteamAchievementManager` (`SAM.API`) for exact vtable offsets and struct layouts.

### 2. OS-Specific Code Separation
- All OS-specific implementations (DLL/SO loading, registry lookup, anti-sleep guard, system tray) MUST be separated using Go build tags:
  - `//go:build windows`
  - `//go:build linux`
- Shared business logic, Steamworks interface abstractions, schedulers, and Wails bindings remain OS-agnostic.

### 3. Key Features
1. **Manual Achievement & Stats Editor:** Fetch, toggle, and commit achievement states and user stats for any owned Steam AppID.
2. **Smart Queue & Timed Unlocker:**
   - Schedule achievement unlocks over time.
   - **Random Jitter:** Randomized intervals between unlocks to mimic natural play.
   - **Multi-Phase Pause:** Configurable pause intervals between batches/phases.
   - **Persistent State:** Queue state persisted to disk so schedules survive app restarts.
3. **Auto-Sort by Global Rarity:** Fetch global achievement unlock percentages via Steam Web API and sort achievements by rarity.
4. **Multi-Game Headless Idler:** Run multiple AppIDs simultaneously in headless mode to idle playtime/trading cards.
5. **Snapshot Backup & Restore (JSON):** Export and import full achievement/stat snapshots per game in JSON format.
6. **System Tray & Anti-Sleep Guard:** Minimize to system tray and prevent OS sleep/idle while the scheduler or idler is active.
