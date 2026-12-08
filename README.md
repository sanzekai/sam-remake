<p align="center">
  <img src="build/appicon.png" alt="SAM Remake Logo" width="140" />
</p>

<h1 align="center">SAM Remake</h1>

<p align="center">
  A modern cross-platform desktop Steam Achievement Manager built with <strong>Go</strong>, <strong>React</strong>, and <strong>Wails</strong>, featuring a direct bridge to <code>steamclient64.dll</code> (Windows) and <code>steamclient.so</code> (Linux).
</p>

---

## Features

- **Direct Steam IPC Bridge:** Communicates directly with the local Steam client via `steamclient64.dll` (Windows) and `steamclient.so` (Linux) without relying on per-game `steam_api64.dll` or `libsteam_api.so` files.
- **Full Library Support:** Automatically discovers *installed* and *uninstalled* owned games, plus *manual AppID lookup* for delisted or playtest titles.
- **Real-Time Achievement & Stats Management:** View, filter, lock, unlock, and commit achievement and stat changes cleanly in real time.
- **Steam-Inspired Dark UI:** Modern dark interface built with React and Tailwind CSS.

## Installation & Usage

### Windows (GUI Only)

[![Download for Windows](https://img.shields.io/badge/Download-sam--remake.exe-blue?style=for-the-badge&logo=windows)](https://github.com/sanzekai/sam-remake/releases/latest/download/sam-remake.exe)

Simply download and run `sam-remake.exe` directly—no installation or terminal required. Make sure the Steam Desktop Client is logged in and running.

### Linux (GUI & CLI — One-Line Install)

Install both the GUI and CLI binaries (including system dependencies, desktop entry, and icon) with a single command:

```bash
curl -sL https://raw.githubusercontent.com/sanzekai/sam-remake/master/install.sh | bash
```

Supports **Fedora / RHEL**, **Ubuntu / Debian / Pop!_OS / Mint**, **Arch Linux / SteamOS**, and **openSUSE**.

Ensure the Steam Desktop Client is logged in and running, then launch either binary:
- **GUI:** `sam-remake` (or from your Application Launcher)
- **CLI:** `sam-remake-cli --help` (e.g., `sam-remake-cli -appid 440 -list`)

## Build from Source

Requires **Go 1.22+**, **Node.js 18+**, and **Wails CLI v2**.

```bash
# Run in development mode
wails dev

# Build standalone executable
wails build -clean
```

## Disclaimer

> **Warning:** Do **NOT** run SAM Remake simultaneously with any VAC-protected (Valve Anti-Cheat) game. Modifying achievements or stats while connected to a VAC-secured server may trigger a VAC ban. Use at your own risk.
