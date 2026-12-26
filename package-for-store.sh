#!/bin/bash
# Builds dist/css-magpie-v<version>.zip for the Chrome Web Store.
set -euo pipefail
cd "$(dirname "$0")"

version=$(node -p "require('./manifest.json').version")
zip_file="dist/css-magpie-v${version}.zip"

mkdir -p dist
rm -f "$zip_file"
zip -q -X "$zip_file" manifest.json background.js content.js colorUtils.js codegen.js snapshot.js \
    print.html print.js sidepanel.html sidepanel.css sidepanel.js icons/icon{16,24,32,48,128}.png \
    icons/magpie.svg fonts/*.woff2 fonts/*.txt LICENSE
echo "Created $zip_file"
