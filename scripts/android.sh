#!/usr/bin/env bash
set -euo pipefail
sdk="${ANDROID_HOME:?Set ANDROID_HOME}"
tools="$sdk/build-tools/${ANDROID_TOOLS:-36.0.0}"
android="$sdk/platforms/${ANDROID_PLATFORM:-android-37.0}/android.jar"
work=build/android
version=$(node -p "require('./package.json').version")
grep -Fq "android:versionName=\"$version\"" android/AndroidManifest.xml || { echo "Android version mismatch" >&2; exit 1; }
apk="release/ExamPass-$version-android.apk"
mkdir -p "$work"/{classes,res/drawable,res/drawable-anydpi-v26,res/drawable-xxxhdpi,res/xml,assets,dex} release
node scripts/icon.mjs
cp build/logo.png "$work/res/drawable"
cp build/logo_foreground.png "$work/res/drawable-xxxhdpi"
cp android/logo.xml "$work/res/drawable-anydpi-v26"
cp android/backup.xml "$work/res/xml"
cp dist/index.html "$work/assets/"
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -o "$work/base.apk" -I "$android" --manifest android/AndroidManifest.xml -A "$work/assets" "$work/resources.zip"
javac --release 11 -encoding UTF-8 -classpath "$android" -d "$work/classes" android/MainActivity.java
"$tools/d8" --lib "$android" --min-api 26 --output "$work/dex" "$work"/classes/app/exampass/local/*.class
(cd "$work/dex" && zip -q ../base.apk classes.dex)
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
# A development-only signature for sideloading and updating local previews.
if [ ! -f build/preview.keystore ]; then
  keytool -genkeypair -keystore build/preview.keystore -alias preview -storepass android -keypass android \
    -dname 'CN=ExamPass local preview' -validity 9000 -keyalg RSA -keysize 3072
fi
"$tools/apksigner" sign --ks build/preview.keystore --ks-pass pass:android --out "$apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$apk"
"$tools/aapt" dump badging "$apk" | grep -E '^(package:|application-label:|sdkVersion|targetSdkVersion|launchable-activity|uses-permission:)'
