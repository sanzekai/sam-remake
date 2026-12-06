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

## Linux Prerequisites & Build

- **System Dependencies:**
  - **Fedora:** `sudo dnf install -y gcc-c++ gtk3-devel webkit2gtk4.1-devel`
  - **Ubuntu / Debian:** `sudo apt install -y build-essential libgtk-3-dev libwebkit2gtk-4.1-dev` (or `libwebkit2gtk-4.0-dev` on older releases)
  - **Arch Linux:** `sudo pacman -S --needed base-devel gtk3 webkit2gtk-4.1`
- **Steam Client:** Steam Desktop Client must be logged in and running (supports both native Linux games and Proton titles, as well as native and Flatpak Steam installations).
- **Verify & Build:**

```bash
# Verify Wails and system dependencies
wails doctor

# Run in development mode
wails dev

# Build standalone Linux binary (outputs to build/bin/sam-remake)
wails build -clean
```

## Installation

### Windows (GUI)

[![Download for Windows](https://img.shields.io/badge/Download-sam--remake.exe-blue?style=for-the-badge&logo=windows)](https://github.com/sanzekai/sam-remake/releases/latest/download/sam-remake.exe)

Cukup unduh dan jalankan `sam-remake.exe` langsung tanpa instalasi (pastikan Steam Desktop Client sedang berjalan).

### Linux (GUI & CLI)

```bash
curl -sL https://raw.githubusercontent.com/sanzekai/sam-remake/main/install.sh | bash
```

Setelah instalasi selesai, jalankan dari terminal:
- **GUI:** `sam-remake`
- **CLI:** `sam-remake-cli`

## Quick Start (Manual Build)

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
