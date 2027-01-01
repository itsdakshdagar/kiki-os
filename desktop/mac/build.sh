#!/bin/bash
# Builds the Mac app for Apple and Intel Macs, then puts it in a disk image. Needs only Apple's own tools. Run on a Mac after: node scripts/apps.mjs
set -euo pipefail; cd "$(dirname "$0")/.."; OUT=release; APP="$OUT/KIKI OS.app"; SITE=$(node -p 'JSON.parse(require("fs").readFileSync("config.json","utf8")).site')
[ -n "$SITE" ] || { echo "No website address yet. Run: node scripts/apps.mjs"; exit 1; }
rm -rf "$APP" "$OUT/disk" "$OUT/KIKI-OS.dmg"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/parts" "$OUT/icon.iconset"
cp bar.html cursor.html ask.html offline.html local.js page.js risk.js core.js bar.js cursor.js ask.js offline.js mac/glue.js ../web/js/notch.js ../web/fonts/kiki-text.ttf ../web/fonts/kiki-text-bold.ttf ../web/fonts/kiki-key.ttf "$APP/Contents/Resources/parts/"; cp ../web/js/cursor.js "$APP/Contents/Resources/parts/cursor-draw.js"
for s in 16 32 128 256 512; do sips -z $s $s icon.png --out "$OUT/icon.iconset/icon_${s}x${s}.png" >/dev/null; sips -z $((s*2)) $((s*2)) icon.png --out "$OUT/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null; done; iconutil -c icns "$OUT/icon.iconset" -o "$APP/Contents/Resources/icon.icns"; rm -rf "$OUT/icon.iconset"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>KIKI OS</string><key>CFBundleIdentifier</key><string>dev.kikios.desktop</string><key>CFBundleName</key><string>KIKI OS</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1.0.0</string><key>CFBundleVersion</key><string>${GITHUB_RUN_NUMBER:-1}</string>
<key>CFBundleIconFile</key><string>icon</string><key>LSMinimumSystemVersion</key><string>13.0</string><key>LSApplicationCategoryType</key><string>public.app-category.productivity</string><key>NSHighResolutionCapable</key><true/><key>KikiSite</key><string>$SITE</string>
<key>NSMicrophoneUsageDescription</key><string>To hear what you say when you press the microphone or use the wake word.</string><key>NSSpeechRecognitionUsageDescription</key><string>To notice when you say its name.</string></dict></plist>
PLIST
for a in arm64 x86_64; do swiftc -O -swift-version 5 -parse-as-library -target "$a-apple-macos13.0" mac/App.swift -o "$OUT/kiki-$a"; done
lipo -create "$OUT/kiki-arm64" "$OUT/kiki-x86_64" -output "$APP/Contents/MacOS/KIKI OS"; strip -x "$APP/Contents/MacOS/KIKI OS"; rm "$OUT"/kiki-*
codesign --force --sign - "$APP"; codesign --verify --strict "$APP"
mkdir "$OUT/disk"; cp -R "$APP" "$OUT/disk/"; ln -s /Applications "$OUT/disk/Applications"; for i in 1 2 3; do hdiutil create -quiet -ov -volname "KIKI OS" -srcfolder "$OUT/disk" -format ULFO "$OUT/KIKI-OS.dmg" && break; sleep 10; done; [ -f "$OUT/KIKI-OS.dmg" ]; rm -rf "$OUT/disk"; ls -la "$OUT/KIKI-OS.dmg"
