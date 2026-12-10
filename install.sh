#!/bin/sh
# Install digua on macOS or Linux: curl -fsSL https://raw.githubusercontent.com/coco40725/digua/main/install.sh | sh
set -eu

RELEASE_URL="${DIGUA_RELEASE_URL:-https://github.com/coco40725/digua/releases/latest/download}"
INSTALL_DIR="${DIGUA_INSTALL_DIR:-$HOME/.local/share/digua}"
BIN_DIR="${DIGUA_BIN_DIR:-$HOME/.local/bin}"

fail() {
  echo "digua install: $*" >&2
  exit 1
}

detect_platform() {
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=macos ;;
    MINGW* | MSYS* | CYGWIN*) fail "on Windows, run in PowerShell: irm https://raw.githubusercontent.com/coco40725/digua/main/install.ps1 | iex" ;;
    *) fail "unsupported system $(uname -s); digua is released for Linux, macOS and Windows (install.ps1)" ;;
  esac

  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) fail "unsupported processor $(uname -m); digua is released for x64 and arm64" ;;
  esac

  echo "$os-$arch"
}

download() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$2" "$1"
  else
    fail "curl or wget is needed to download digua"
  fi
}

compute_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d ' ' -f 1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d ' ' -f 1
  else
    fail "sha256sum or shasum is needed to verify the download"
  fi
}

verify_checksum() {
  archive_path="$1"
  sums_path="$2"
  archive_name="$(basename "$archive_path")"
  expected="$(awk -v name="$archive_name" '$2 == name || $2 == "*" name { print $1 }' "$sums_path")"

  [ -n "$expected" ] || fail "SHA256SUMS has no line for $archive_name"

  actual="$(compute_sha256 "$archive_path")"

  [ "$expected" = "$actual" ] || fail "checksum mismatch for $archive_name (expected $expected, got $actual); nothing was installed"
}

replace_install() {
  staging="$1"
  parent="$(dirname "$INSTALL_DIR")"
  previous="$parent/.digua-previous-$$"

  if [ -e "$INSTALL_DIR" ]; then
    mv "$INSTALL_DIR" "$previous"
  fi

  if ! mv "$staging" "$INSTALL_DIR"; then
    [ -e "$previous" ] && mv "$previous" "$INSTALL_DIR"
    fail "could not move the new version into $INSTALL_DIR"
  fi

  rm -rf "$previous"
}

print_hints() {
  case ":$PATH:" in
    *":$BIN_DIR:"*) ;;
    *)
      echo
      echo "$BIN_DIR is not on your PATH. Add this line to your shell profile (~/.bashrc, ~/.zshrc):"
      echo "  export PATH=\"$BIN_DIR:\$PATH\""
      ;;
  esac

  echo
  echo "Start it with: digua serve"

  if [ "$os_name" = macos ]; then
    echo "Or double-click digua.command in $INSTALL_DIR (Finder: Go > Go to Folder)."
  else
    echo "To add digua to your applications menu:"
    echo "  mkdir -p ~/.local/share/applications && sed 's|^Exec=.*|Exec=sh -c \"cd $INSTALL_DIR \\&\\& DIGUA_LAUNCHER=1 exec ./digua serve\"|' '$INSTALL_DIR/digua.desktop' > ~/.local/share/applications/digua.desktop"
  fi
}

main() {
  platform="$(detect_platform)"
  os_name="${platform%-*}"
  asset="digua-$platform.tar.gz"
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT

  echo "Downloading $asset"
  download "$RELEASE_URL/$asset" "$work/$asset" || fail "could not download $RELEASE_URL/$asset"
  download "$RELEASE_URL/SHA256SUMS" "$work/SHA256SUMS" || fail "could not download $RELEASE_URL/SHA256SUMS"
  verify_checksum "$work/$asset" "$work/SHA256SUMS"

  mkdir -p "$(dirname "$INSTALL_DIR")" "$BIN_DIR"
  staging="$(dirname "$INSTALL_DIR")/.digua-staging-$$"
  rm -rf "$staging"
  mkdir -p "$staging"
  tar -xzf "$work/$asset" -C "$staging" || { rm -rf "$staging"; fail "could not unpack $asset"; }
  [ -f "$staging/digua" ] || { rm -rf "$staging"; fail "$asset has no digua executable"; }
  chmod 755 "$staging/digua"

  replace_install "$staging"
  ln -sf "$INSTALL_DIR/digua" "$BIN_DIR/digua"

  version=""
  if download "$RELEASE_URL/VERSION" "$work/VERSION" 2>/dev/null; then
    version="$(head -n 1 "$work/VERSION")"
  fi
  [ -n "$version" ] || version="$("$INSTALL_DIR/digua" --version 2>/dev/null || echo unknown)"

  echo "Installed digua $version to $INSTALL_DIR ($BIN_DIR/digua)"
  print_hints
}

main "$@"
