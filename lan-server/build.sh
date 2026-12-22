#!/bin/sh
# ประกอบชุดติดตั้งสำหรับ Windows: ./build.sh [ไฟล์แอป.html]
set -e
cd "$(dirname "$0")"
APP="${1:-../index.html}"
rm -rf web dist && mkdir -p web dist/ARH-Chemo-LAN && touch web/.keep
cp "$APP" web/index.html
cp -r ../icons ../manifest.webmanifest web/
VER="$(TZ=Asia/Bangkok date +%d-%m-)$(( $(TZ=Asia/Bangkok date +%Y) + 543 )) / $(sha256sum web/index.html | cut -c1-8)"
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -X 'main.version=$VER'" -o dist/ARH-Chemo-LAN/ARH-Chemo-Server.exe .
cp kit/* dist/ARH-Chemo-LAN/
printf '%s\r\n' "$VER" > dist/ARH-Chemo-LAN/VERSION.txt
echo "version $VER"
