#!/bin/zsh
# Builds Deckhand.app (a menu bar app) next to server.mjs.
#   ./mac-app/build.sh            build only, for this Mac: uses the Node.js or Bun you have installed
#   ./mac-app/build.sh --install  build and copy to /Applications
#   ./mac-app/build.sh --dmg      build a DMG for Apple Silicon and one for Intel, each with Node.js inside
set -e
ROOT="${0:A:h:h}"
cd "${0:A:h}"
VERSION="$(plutil -extract CFBundleShortVersionString raw Info.plist)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# The Node.js that goes into the DMGs: official builds, checked against these sums from nodejs.org/dist/SHASUMS256.txt.
NODE=v26.15.1
typeset -A SHA=(
  arm64 6c0bb15defe2f5ce840456c1fbb47a9e53a5783ae6a6da0014b73bb81f0d2d20
  x64   ebe87985d5839d0a8e44eadaab59b7beb8c06e5f76edd492c3f00c4859311fc9
)

for arch in arm64 x86_64; do
  swiftc -O -target "$arch-apple-macos13.0" -o "$TMP/$arch" main.swift -framework Cocoa -framework WebKit &
  pids+=($!)
done
for pid in $pids; do wait $pid; done

# bundle APP BINARY: everything except the signature
bundle() {
  rm -rf "$1"
  mkdir -p "$1/Contents/MacOS" "$1/Contents/Resources"
  cp "$2" "$1/Contents/MacOS/Deckhand"
  cp Info.plist "$1/Contents/Info.plist"
  cp AppIcon.icns "$ROOT"/*.mjs "$ROOT/index.html" "$ROOT/LICENSE" "$1/Contents/Resources/"
  cp -R "$ROOT/ui" "$1/Contents/Resources/ui"
}

fetch_node() {   # arm64 | x64, prints the unpacked folder
  local name="node-$NODE-darwin-$1" cache="$PWD/.cache"
  mkdir -p "$cache"
  [[ -f "$cache/$name.tar.xz" ]] || { curl -fsSL -o "$cache/$name.part" "https://nodejs.org/dist/$NODE/$name.tar.xz" && mv "$cache/$name.part" "$cache/$name.tar.xz"; }
  echo "${SHA[$1]}  $cache/$name.tar.xz" | shasum -a 256 -c - >/dev/null || { echo "$name does not match its checksum. Delete mac-app/.cache and try again." >&2; return 1; }
  tar -xJf "$cache/$name.tar.xz" -C "$TMP" "$name/bin/node" "$name/LICENSE"
  echo "$TMP/$name"
}

if [[ "$1" == "--dmg" ]]; then
  for arch label node in arm64 "Apple Silicon" arm64 x86_64 Intel x64; do
    DIR="$TMP/dmg-$arch"; APP="$DIR/Deckhand.app"; DMG="$ROOT/Deckhand $VERSION ($label).dmg"
    NODE_DIR="$(fetch_node $node)"
    bundle "$APP" "$TMP/$arch"
    mkdir "$APP/Contents/Helpers"
    cp "$NODE_DIR/bin/node" "$APP/Contents/Helpers/node"            # keeps its own signature from the Node.js project
    cp "$NODE_DIR/LICENSE" "$APP/Contents/Resources/Node.js LICENSE"
    plutil -replace LSMinimumSystemVersion -string 13.5 "$APP/Contents/Info.plist"   # what this Node.js needs
    codesign --force --sign - "$APP" 2>/dev/null
    ln -s /Applications "$DIR/Applications"
    hdiutil create -quiet -ov -volname Deckhand -srcfolder "$DIR" -fs HFS+ -format ULFO "$DMG"
    echo "Packed: $DMG"
  done
  exit
fi

APP="$ROOT/Deckhand.app"
lipo -create "$TMP/arm64" "$TMP/x86_64" -output "$TMP/universal"
bundle "$APP" "$TMP/universal"
codesign --force --sign - "$APP" 2>/dev/null
echo "Built: $APP"
if [[ "$1" == "--install" ]]; then
  osascript -e 'quit app "Deckhand"' 2>/dev/null || true
  rm -rf /Applications/Deckhand.app
  cp -R "$APP" /Applications/
  echo "Installed: /Applications/Deckhand.app"
  # The app was called Storage Cleaner before 2.0. Don't leave two running.
  OLD="/Applications/Storage Cleaner.app"
  if [[ -d "$OLD" ]]; then
    osascript -e 'quit app "Storage Cleaner"' 2>/dev/null || true
    mv "$OLD" "$HOME/.Trash/Storage Cleaner $(date +%Y%m%d-%H%M%S).app"
    echo "Moved the old Storage Cleaner.app to the Trash"
  fi
fi
