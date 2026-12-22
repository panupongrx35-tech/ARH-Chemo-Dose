#!/bin/sh
# ประกอบชุดติดตั้งสำหรับ Windows: ./build.sh [ไฟล์แอป.html]
set -e
cd "$(dirname "$0")"
APP="${1:-../index.html}"
rm -rf web dist && mkdir -p web dist/ARH-Chemo-LAN && touch web/.keep
cp "$APP" web/index.html
cp -r ../icons ../manifest.webmanifest web/
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o dist/ARH-Chemo-LAN/ARH-Chemo-Server.exe .
cp kit/* dist/ARH-Chemo-LAN/
