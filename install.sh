#!/usr/bin/env bash
set -euo pipefail

REPO="sanzekai/sam-remake"
INSTALL_DIR="${HOME}/.local/bin"
BIN_PATH="${INSTALL_DIR}/sam-remake"

mkdir -p "${INSTALL_DIR}"

echo "Checking latest GitHub release for ${REPO}..."
RELEASE_URL=""
if command -v curl >/dev/null 2>&1; then
  RELEASE_URL=$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" 2>/dev/null \
    | grep -Eo '"browser_download_url":\s*"[^"]*linux[^"]*"' \
    | head -n 1 \
    | cut -d'"' -f4 || true)
fi

if [[ -n "${RELEASE_URL}" ]]; then
  echo "Downloading release binary from ${RELEASE_URL}..."
  curl -fsSL "${RELEASE_URL}" -o "${BIN_PATH}"
  chmod +x "${BIN_PATH}"
  echo "Installed sam-remake to ${BIN_PATH}"
else
  echo "No pre-built Linux release found. Falling back to building from source..."
  for cmd in git go node wails; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "Error: '${cmd}' is required to build from source. Please install it first." >&2
      exit 1
    fi
  done

  TMP_DIR=$(mktemp -d)
  trap 'rm -rf "${TMP_DIR}"' EXIT

  git clone --depth 1 "https://github.com/${REPO}.git" "${TMP_DIR}/sam-remake"
  cd "${TMP_DIR}/sam-remake"
  wails build -clean
  cp "build/bin/sam-remake" "${BIN_PATH}"
  chmod +x "${BIN_PATH}"
  echo "Built and installed sam-remake to ${BIN_PATH}"
fi

if [[ ":${PATH}:" != *":${INSTALL_DIR}:"* ]]; then
  echo "Note: Add ${INSTALL_DIR} to your PATH (e.g. export PATH=\"\$HOME/.local/bin:\$PATH\") to run 'sam-remake' directly."
fi
