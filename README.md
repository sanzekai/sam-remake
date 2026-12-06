<p align="center">
  <img src="build/appicon.png" alt="SAM Remake Logo" width="140" />
</p>

<h1 align="center">SAM Remake</h1>

<p align="center">
  A lightweight, modern cross-platform re-implementation of Steam Achievement Manager built with <strong>Go</strong>, <strong>React</strong>, and <strong>Wails</strong>, bridging directly to <code>steamclient64.dll</code> (Windows) and <code>steamclient.so</code> (Linux).
</p>

---

## Features

- **Direct Steam Client Bridge:** Communicates directly with the local Steam client IPC pipe via `steamclient64.dll` (Windows) or `steamclient.so` (Linux) without relying on per-game `steam_api64.dll` / `libsteam_api.so` files.
- **Full Library Support (Installed & Uninstalled):** Automatically discovers owned games via `ISteamApps` (`BIsSubscribedApp` & `GetAppData`) and supports direct manual `AppID` lookup for uninstalled, playtest, or delisted titles.
- **Achievement & Stat Management:** View, filter, lock, unlock, and commit achievement/stat changes cleanly in real time.
- **Cross-Platform Ready:** OS-specific backends separated via Go build tags (`windows` & `linux`).
- **Modern Dark UI:** Built with React and Tailwind CSS featuring a custom startup animation and Steam-inspired dark slate palette.

## Prerequisites

- **Go:** 1.22+
- **Node.js:** 18+
- **Wails CLI:** v2 (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)
- **Windows:** Windows 10/11 (x64) with Steam Desktop Client running
- **Linux:** x64 Linux distribution with Steam Desktop Client running, `libgtk-3-dev`, `libwebkit2gtk-4.1-dev` (or `4.0-dev`), and `gcc`/`pkg-config` for Wails

## Quick Start

```bash
# Clone the repository
git clone https://github.com/sanzekai/sam-remake.git
cd sam-remake

# Run in development mode
wails dev

# Build standalone executable
wails build -clean
```

## Disclaimer

> **Warning:** Do **NOT** run SAM Remake simultaneously with any VAC-protected (Valve Anti-Cheat) game. Modifying achievements or stats while connected to a VAC-secured server may trigger a VAC ban. Use at your own risk.
