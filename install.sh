#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/sanzekai/sam-remake.git"
BRANCH="master"
BIN_DIR="/usr/local/bin"
ICON_PATH="/usr/local/share/icons/hicolor/256x256/apps/sam-remake.png"
DESKTOP_PATH="/usr/local/share/applications/sam-remake.desktop"

log_step() {
  echo ""
  echo "==> $1"
}

log_info() {
  echo "    $1"
}

log_err() {
  echo "Error: $1" >&2
}

if [[ "${EUID}" -eq 0 ]]; then
  SUDO=""
elif command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
else
  log_err "This script requires root privileges or 'sudo' to install system packages and binaries."
  exit 1
fi

echo "=== SAM Remake Linux Installer (GUI + CLI) ==="

# 1. Detect distro package manager & install system dependencies
log_step "Detecting package manager and installing system dependencies..."

if command -v dnf >/dev/null 2>&1; then
  log_info "Detected Fedora / RHEL (dnf)"
  ${SUDO} dnf install -y git golang nodejs npm gcc pkg-config gtk3-devel
  if ! ${SUDO} dnf install -y webkit2gtk4.1-devel; then
    log_info "webkit2gtk4.1-devel not available, falling back to webkit2gtk4.0-devel..."
    ${SUDO} dnf install -y webkit2gtk4.0-devel
  fi
elif command -v apt-get >/dev/null 2>&1; then
  log_info "Detected Ubuntu / Debian / Pop!_OS / Mint (apt-get)"
  ${SUDO} apt-get update
  ${SUDO} apt-get install -y git golang nodejs npm build-essential pkg-config libgtk-3-dev
  if ! ${SUDO} apt-get install -y libwebkit2gtk-4.1-dev; then
    log_info "libwebkit2gtk-4.1-dev not available, falling back to libwebkit2gtk-4.0-dev..."
    ${SUDO} apt-get install -y libwebkit2gtk-4.0-dev
  fi
elif command -v pacman >/dev/null 2>&1; then
  log_info "Detected Arch Linux / SteamOS (pacman)"
  ${SUDO} pacman -Sy --needed --noconfirm git go nodejs npm base-devel pkgconf gtk3
  if ! ${SUDO} pacman -S --needed --noconfirm webkit2gtk-4.1; then
    log_info "webkit2gtk-4.1 not available, falling back to webkit2gtk..."
    ${SUDO} pacman -S --needed --noconfirm webkit2gtk
  fi
elif command -v zypper >/dev/null 2>&1; then
  log_info "Detected openSUSE (zypper)"
  ${SUDO} zypper --non-interactive install git go nodejs npm gcc pkg-config gtk3-devel webkit2gtk3-devel
else
  log_err "Unsupported Linux distribution. No supported package manager (dnf, apt-get, pacman, zypper) was found."
  exit 1
fi

# 2. Ensure wails CLI is installed and in PATH
log_step "Checking Wails CLI..."
GOPATH_BIN="$(go env GOPATH)/bin"
export PATH="${GOPATH_BIN}:${PATH}"

GOBIN_DIR="$(go env GOBIN || true)"
if [[ -n "${GOBIN_DIR}" ]]; then
  export PATH="${GOBIN_DIR}:${PATH}"
fi

if ! command -v wails >/dev/null 2>&1; then
  log_info "Installing wails CLI..."
  go install github.com/wailsapp/wails/v2/cmd/wails@latest
fi

if ! command -v wails >/dev/null 2>&1; then
  log_err "'wails' command not found in PATH after installation."
  exit 1
fi
log_info "Using wails: $(command -v wails)"

# 3. Clone source to temporary directory with automatic cleanup
log_step "Cloning SAM Remake (${BRANCH}) into temporary directory..."
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

git clone --branch "${BRANCH}" --depth 1 "${REPO_URL}" "${TMP_DIR}/sam-remake"
cd "${TMP_DIR}/sam-remake"

# 4. Detect WebKit2GTK version and build GUI + CLI
log_step "Detecting WebKit2GTK version and building GUI..."
if pkg-config --exists webkit2gtk-4.1; then
  log_info "Detected webkit2gtk-4.1 -> building with -tags webkit2_41"
  wails build -clean -tags webkit2_41
else
  log_info "Using webkit2gtk-4.0 -> building with default tags"
  wails build -clean
fi

log_step "Building CLI (sam-remake-cli)..."
go build -o sam-remake-cli ./cmd/sam-cli

# 5. Install binaries, icon, and desktop entry
log_step "Installing binaries to ${BIN_DIR}..."
${SUDO} install -Dm755 "build/bin/sam-remake" "${BIN_DIR}/sam-remake"
${SUDO} install -Dm755 "sam-remake-cli" "${BIN_DIR}/sam-remake-cli"

log_step "Installing application icon and desktop entry..."
${SUDO} install -Dm644 "build/appicon.png" "${ICON_PATH}"
${SUDO} mkdir -p "$(dirname "${DESKTOP_PATH}")"
${SUDO} tee "${DESKTOP_PATH}" >/dev/null <<EOF
[Desktop Entry]
Name=SAM Remake
Comment=Modern Cross-Platform Steam Achievement Manager
Exec=${BIN_DIR}/sam-remake
Icon=sam-remake
Terminal=false
Type=Application
Categories=Utility;Game;
StartupWMClass=sam-remake
EOF
${SUDO} chmod 644 "${DESKTOP_PATH}"

if command -v update-desktop-database >/dev/null 2>&1; then
  ${SUDO} update-desktop-database /usr/local/share/applications >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  ${SUDO} gtk-update-icon-cache -f -t /usr/local/share/icons/hicolor >/dev/null 2>&1 || true
fi

echo ""
echo "=== Installation complete! ==="
echo "  GUI: ${BIN_DIR}/sam-remake"
echo "  CLI: ${BIN_DIR}/sam-remake-cli"
echo ""
echo "You can now launch SAM Remake from your Application Launcher or run:"
echo "  sam-remake            # Launch the GUI"
echo "  sam-remake-cli --help # Show CLI usage and options"
