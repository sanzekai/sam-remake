#!/usr/bin/env bash
set -euo pipefail

REPO="sanzekai/sam-remake"
INSTALL_DIR="${HOME}/.local/bin"
GUI_BIN="${INSTALL_DIR}/sam-remake"
CLI_BIN="${INSTALL_DIR}/sam-remake-cli"

echo "=== SAM Remake Linux Installer (GUI + CLI) ==="

# 1. Check required tools
MISSING_CMDS=()
for cmd in go node npm wails; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    MISSING_CMDS+=("${cmd}")
  fi
done

if [[ ${#MISSING_CMDS[@]} -gt 0 ]]; then
  echo "Error: Missing required dependencies: ${MISSING_CMDS[*]}" >&2
  echo "Please install Go, Node.js, npm, and Wails CLI (go install github.com/wailsapp/wails/v2/cmd/wails@latest)." >&2
  exit 1
fi

# 2. Check system libraries (GTK3 & WebKit2GTK)
if command -v pkg-config >/dev/null 2>&1; then
  if ! pkg-config --exists gtk+-3.0 2>/dev/null || ! (pkg-config --exists webkit2gtk-4.1 2>/dev/null || pkg-config --exists webkit2gtk-4.0 2>/dev/null); then
    echo "Warning: Required GTK3 / WebKit2GTK development libraries were not detected." >&2
    echo "If the build fails, install the system packages for your distro:" >&2
    echo "  - Fedora/RHEL:   sudo dnf install gtk3-devel webkit2gtk4.1-devel" >&2
    echo "  - Ubuntu/Debian: sudo apt install libgtk-3-dev libwebkit2gtk-4.1-dev" >&2
    echo "  - Arch Linux:    sudo pacman -S gtk3 webkit2gtk-4.1" >&2
  fi
fi

mkdir -p "${INSTALL_DIR}"

# 3. Use current directory if inside the repo, otherwise clone
WORK_DIR=""
if [[ -f "go.mod" && -f "wails.json" && -d "cmd/sam-cli" ]]; then
  WORK_DIR="$(pwd)"
else
  if ! command -v git >/dev/null 2>&1; then
    echo "Error: 'git' is required to clone ${REPO}." >&2
    exit 1
  fi
  TMP_DIR=$(mktemp -d)
  trap 'rm -rf "${TMP_DIR}"' EXIT
  echo "Cloning ${REPO}..."
  git clone --depth 1 "https://github.com/${REPO}.git" "${TMP_DIR}/sam-remake"
  WORK_DIR="${TMP_DIR}/sam-remake"
fi

cd "${WORK_DIR}"

# 4. Build GUI (Wails)
echo "Building GUI (wails build -clean)..."
wails build -clean
cp "build/bin/sam-remake" "${GUI_BIN}"
chmod +x "${GUI_BIN}"

# 5. Build CLI
echo "Building CLI (sam-remake-cli)..."
go build -o "${CLI_BIN}" ./cmd/sam-cli
chmod +x "${CLI_BIN}"

echo ""
echo "Installation complete!"
echo "  GUI: ${GUI_BIN}"
echo "  CLI: ${CLI_BIN}"
echo ""
echo "You can now run:"
echo "  sam-remake      # Launch the GUI"
echo "  sam-remake-cli  # Run the terminal CLI"

if [[ ":${PATH}:" != *":${INSTALL_DIR}:"* ]]; then
  echo ""
  echo "Note: ${INSTALL_DIR} is not in your PATH."
  echo "Add it with: export PATH=\"\$HOME/.local/bin:\$PATH\""
fi
