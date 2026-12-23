#!/usr/bin/env bash
set -euo pipefail

version=$(node -p "require('./package.json').version")
apk="ExamPass-$version-android.apk"
installer="ExamPass-$version-windows-x64.exe"

npm test
npm run build
npm run android
npm run windows

# Both hosts must embed the native HTML from this build.
unzip -p "release/$apk" assets/index.html | cmp - dist/index.html
node --input-type=module -e '
  import { readFileSync } from "node:fs"
  if (!readFileSync("build/windows/ExamPass.exe").includes(readFileSync("dist/index.html")))
    throw Error("Windows embedded UI does not match dist/index.html")
'

cp dist/ExamPass.html release/ExamPass.html
cd release
sha256sum "$apk" "$installer" ExamPass.html > SHA256SUMS.txt.tmp
sha256sum --check SHA256SUMS.txt.tmp
mv SHA256SUMS.txt.tmp SHA256SUMS.txt

cd ..
node scripts/download.mjs
