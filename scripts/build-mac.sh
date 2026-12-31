#!/bin/bash
# Modified by the Folia project, 2026-12-31. See CHANGES.
# Folia project • 2026-12-31 • builds from source, never installs into /Applications.
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(uname -s)" = Darwin && test "$(uname -m)" = arm64 || { echo "Requires an Apple Silicon Mac.";exit 1; }
command -v node >/dev/null
command -v npm >/dev/null
node -e "if(process.arch!=='arm64'||process.versions.node!=='22.22.0')throw Error('Use official Node.js 22.22.0 darwin-arm64')"
nodeexe="$(node -p 'process.execPath')"
prefix="$(dirname "$(dirname "$nodeexe")")"
test -f "$prefix/include/node/node.h" && test -f "$prefix/LICENSE" || { echo "Use the official Node archive with headers and LICENSE."; exit 1; }
for x in swiftc clang codesign ditto iconutil;do command -v "$x" >/dev/null;done
export npm_config_audit=false npm_config_fund=false npm_config_update_notifier=false
export npm_config_nodedir="$prefix"
npm --prefix frontend ci --ignore-scripts
npm --prefix backend ci --ignore-scripts --omit=dev
(cd backend/node_modules/better-sqlite3
  GYP_DEFINES=force_build=1 node "$prefix/lib/node_modules/npm/node_modules/node-gyp/bin/node-gyp.js" rebuild --release --force_build=1 --nodedir="$prefix"
  test -s build/Release/better_sqlite3.node
)
npm --prefix frontend run build
npm --prefix frontend test
npm --prefix backend test
DATA_DIR="$(mktemp -d "${TMPDIR:-/tmp}/folia-module-tests.XXXXXXXX")" node --test mac/test-policy.mjs mac/test-revision.mjs
mkdir -p build
output="$(mktemp -d "$PWD/build/release.XXXXXXXX")"
target="$output/Folia Local.app/Contents"
mac="$target/MacOS"
app="$target/Resources/app"
mkdir -p "$mac" "$app/backend" "$app/frontend/dist" "$output/modules"
swiftc -swift-version 5 -module-cache-path "$output/modules" mac/icon.swift -o "$output/make-icon"
"$output/make-icon" "$PWD/mac/icon-png" "$output/Folia.iconset"
iconutil -c icns -o "$target/Resources/Folia.icns" "$output/Folia.iconset"
swiftc -swift-version 5 -module-cache-path "$output/modules" mac/main.swift -o "$mac/FoliaLocal"
swiftc -swift-version 5 -module-cache-path "$output/modules" mac/pdftext.swift -o "$mac/folia-pdftext"
clang -O2 -Wall -Wextra -Werror mac/attach.c -o "$mac/folia-attach"
clang -O2 -Wall -Wextra -Werror mac/move.c -o "$mac/folia-move"
cp "$nodeexe" "$mac/folia-node"
cp mac/Info.plist "$target/Info.plist"
cp LICENSE NOTICE CHANGES MODIFICATIONS.tsv THIRD_PARTY.md README.md README.zh-CN.md "$app/"
cp "$prefix/LICENSE" "$app/Node-LICENSE.txt"
cp backend/package.json "$app/backend/"
for d in backend/src backend/templates shared frontend/dist;do ditto "$d" "$app/$d";done
# Keep the SQLite runtime only. .node is built locally using this Node's ABI.
mkdir -p "$app/backend/node_modules"
(cd backend/node_modules; tar --exclude='./better-sqlite3/prebuilds' --exclude='./better-sqlite3/build' --exclude='./better-sqlite3/deps' --exclude='./.bin' --exclude='./.package-lock.json' -cf - .) | (cd "$app/backend/node_modules";tar -xf -)
sqlite=backend/node_modules/better-sqlite3/build/Release/better_sqlite3.node
mkdir -p "$app/$(dirname "$sqlite")"
cp "$sqlite" "$app/$sqlite"
for d in cmaps standard_fonts;do ditto "frontend/node_modules/pdfjs-dist/$d" "$app/frontend/dist/$d";done
node scripts/notices.mjs "$app/ThirdParty"
for f in "$mac/folia-pdftext" "$mac/folia-attach" "$mac/folia-node" "$mac/folia-move" "$app/$sqlite";do codesign --force --sign - --timestamp=none "$f";done
codesign --force --sign - --timestamp=none "$output/Folia Local.app"
codesign --verify --deep --strict --verbose "$output/Folia Local.app"
printf '%s\n' "$output/Folia Local.app" >build/last-path.txt
echo "Built $output/Folia Local.app"

