#!/bin/sh
set -eu

repo_root="$(cd "$(dirname "$0")/../.." && pwd)"
sandbox="$(mktemp -d)"
trap 'rm -rf "$sandbox"' EXIT

case "$(uname -s)" in
  Linux) os=linux; launcher=digua.desktop ;;
  Darwin) os=macos; launcher=digua.command ;;
  *) echo "test-install: unsupported system $(uname -s)" >&2; exit 1 ;;
esac

case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  aarch64 | arm64) arch=arm64 ;;
  *) echo "test-install: unsupported processor $(uname -m)" >&2; exit 1 ;;
esac

asset="digua-$os-$arch.tar.gz"
release="$sandbox/release"
export HOME="$sandbox/home"
export DIGUA_RELEASE_URL="file://$release"
export DIGUA_INSTALL_DIR="$HOME/.local/share/digua"
export DIGUA_BIN_DIR="$HOME/.local/bin"

fail() {
  echo "test-install: FAIL: $*" >&2
  exit 1
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d ' ' -f 1
  else
    shasum -a 256 "$1" | cut -d ' ' -f 1
  fi
}

publish_release() {
  version="$1"
  contents="$sandbox/contents"

  rm -rf "$contents" "$release"
  mkdir -p "$contents/extractor" "$release" "$HOME"
  printf '#!/bin/sh\necho "digua %s"\n' "$version" > "$contents/digua"
  chmod 755 "$contents/digua"
  echo placeholder > "$contents/extractor/digua-extractor-typescript.cjs"
  cp "$repo_root/packaging/launchers/$launcher" "$contents/"
  tar -czf "$release/$asset" -C "$contents" .
  printf '%s  %s\n' "$(sha256 "$release/$asset")" "$asset" > "$release/SHA256SUMS"
  printf '%s\n' "$version" > "$release/VERSION"
}

run_install() {
  sh "$repo_root/install.sh" > "$sandbox/install.log" 2>&1
}

publish_release 0.1.0
run_install || { cat "$sandbox/install.log"; fail "first install failed"; }
[ -L "$DIGUA_BIN_DIR/digua" ] || fail "no symlink in the bin folder"
[ "$("$DIGUA_BIN_DIR/digua")" = "digua 0.1.0" ] || fail "the symlink does not run the installed digua"
[ -f "$DIGUA_INSTALL_DIR/extractor/digua-extractor-typescript.cjs" ] || fail "extractor folder missing"
[ -f "$DIGUA_INSTALL_DIR/$launcher" ] || fail "launcher missing"
grep -q "Installed digua 0.1.0" "$sandbox/install.log" || fail "the version is not reported"
grep -q "is not on your PATH" "$sandbox/install.log" || fail "no PATH hint"

publish_release 0.2.0
run_install || { cat "$sandbox/install.log"; fail "upgrade failed"; }
[ "$("$DIGUA_BIN_DIR/digua")" = "digua 0.2.0" ] || fail "the upgrade did not replace digua"
leftovers="$(find "$(dirname "$DIGUA_INSTALL_DIR")" -maxdepth 1 -name '.digua-*')"
[ -z "$leftovers" ] || fail "staging folders left behind: $leftovers"

publish_release 0.3.0
printf '%s  %s\n' "0000000000000000000000000000000000000000000000000000000000000000" "$asset" > "$release/SHA256SUMS"
if run_install; then
  fail "a tampered checksum was accepted"
fi
grep -q "checksum mismatch" "$sandbox/install.log" || fail "the mismatch is not explained"
[ "$("$DIGUA_BIN_DIR/digua")" = "digua 0.2.0" ] || fail "a failed install touched the previous version"

publish_release 0.3.0
printf '%s  %s\n' "$(sha256 "$release/$asset")" "digua-other.tar.gz" > "$release/SHA256SUMS"
if run_install; then
  fail "a checksum list without the asset was accepted"
fi
grep -q "has no line for $asset" "$sandbox/install.log" || fail "the missing line is not explained"

echo "test-install: ok"
