<p align="center">
  <img src="build/appicon.png" alt="SAM Remake Logo" width="140" />
</p>

<h1 align="center">SAM Remake</h1>

<p align="center">
  A lightweight, modern desktop re-implementation of Steam Achievement Manager built with <strong>Go</strong>, <strong>React</strong>, and <strong>Wails</strong>.
</p>

---

## Features

- **Direct `steamclient64.dll` Bridge:** Communicates directly with the local Steam client IPC pipe without relying on `steam_api64.dll` constraints.
- **Full Library Support (Installed & Uninstalled):** Automatically discovers owned games via `ISteamApps` (`BIsSubscribedApp` & `GetAppData`) and supports direct `AppID` lookup for uninstalled, playtest, or delisted titles.
- **Achievement Management:** View, filter, lock, unlock, and commit achievement/stat changes cleanly in real time.
- **Modern Dark UI:** Built with React and Tailwind CSS featuring a custom startup animation and Steam-inspired dark slate palette.

## Prerequisites

- **OS:** Windows 10/11 (x64) with Steam Desktop Client running
- **Go:** 1.22+
- **Node.js:** 18+
- **Wails CLI:** v2 (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)

## Quick Start

```bash
# Clone the repository
git clone [https://github.com/sanzekai/sam-remake.git](https://github.com/sanzekai/sam-remake.git)
cd sam-remake

# Run in development mode
wails dev

# Build standalone Windows executable
wails build -clean