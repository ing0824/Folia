#!/bin/bash
# Modified by the Folia project, 2026-12-31. See CHANGES.
# Download the pinned public toolchain into a fresh directory, then build and test.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $(uname -s) != Darwin || $(uname -m) != arm64 ]]; then
  echo "Use a native arm64 terminal on an Apple Silicon Mac." >&2
  exit 1
fi
export PATH="/Library/TeX/texbin:$PATH"
for tool in curl tar shasum swiftc clang git python3 zip unzip iconutil latexmk pdflatex xelatex lualatex synctex; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. See docs/BUILD.md." >&2; exit 1; }
done
for package in geometry.sty booktabs.sty xcolor.sty ctexart.cls; do
  kpsewhich "$package" >/dev/null || { echo "Missing TeX package $package. See docs/BUILD.md." >&2; exit 1; }
done
temp="$(mktemp -d "${TMPDIR:-/tmp}/folia-toolchain.XXXXXXXX")"
trap 'rm -rf -- "$temp"' EXIT
name=node-v22.22.0-darwin-arm64
digest=5ed4db0fcf1eaf84d91ad12462631d73bf4576c1377e192d222e48026a902640
if [[ -n "${FOLIA_NODE_ARCHIVE:-}" ]]; then
  cp "$FOLIA_NODE_ARCHIVE" "$temp/$name.tar.gz"
else
  curl -q --proto '=https' --proto-redir '=https' -fLsS \
    "https://nodejs.org/dist/v22.22.0/$name.tar.gz" -o "$temp/$name.tar.gz"
fi
(cd "$temp" && echo "$digest  $name.tar.gz" | shasum -a 256 -c -)
tar -xzf "$temp/$name.tar.gz" -C "$temp"
export PATH="$temp/$name/bin:$PATH"
bash scripts/build-mac.sh
app="$(cat build/last-path.txt)"
node scripts/check.mjs "$app"
node scripts/check-assistant.mjs "$app"
echo "Ready. Run this from the source root to open your build:"
echo 'open "$(cat build/last-path.txt)"'

