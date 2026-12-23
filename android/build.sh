#!/bin/bash
# Builds the APK with open-source tools only (no Android Studio, no SDK licence).
# TOOLS holds: aapt2 (com.android.tools.build:aapt2), r8.jar (com.android.tools:r8), aa33.jar (org.robolectric:android-all:13-...)
# KEY is the signing keystore and KEY_PASS its password: both stay out of this repository.
set -e
cd "$(dirname "$0")"
: "${TOOLS:?folder with aapt2, r8.jar, aa33.jar}" "${KEY:?keystore}" "${KEY_PASS:?password}"
VC=${VC:-3}; VN=${VN:-1.2}; O=$(mktemp -d)
"$TOOLS/aapt2" compile --dir app/res -o "$O/res.zip"
"$TOOLS/aapt2" link -I "$TOOLS/aa33.jar" --manifest app/AndroidManifest.xml --min-sdk-version 23 --target-sdk-version 33 \
  --version-code "$VC" --version-name "$VN" --java "$O/gen" -o "$O/app.apk" "$O/res.zip"
mkdir "$O/cls" "$O/dex"
javac -nowarn -encoding UTF-8 --release 11 -cp "$TOOLS/aa33.jar" -d "$O/cls" $(find app/src "$O/gen" -name '*.java')
java -cp "$TOOLS/r8.jar" com.android.tools.r8.D8 --release --min-api 23 --lib "$TOOLS/aa33.jar" --lib "$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")" --output "$O/dex" $(find "$O/cls" -name '*.class')
(cd "$O/dex" && zip -q "$O/app.apk" classes.dex)
zipalign -f -p 4 "$O/app.apk" "$O/aligned.apk"
apksigner sign --ks "$KEY" --ks-pass "pass:$KEY_PASS" --v1-signing-enabled true --v2-signing-enabled true --out vride-bridge.apk "$O/aligned.apk"
rm -f vride-bridge.apk.idsig; [ -n "$KEEP" ] && cp -r "$O/cls" "$O/gen" "$KEEP"/; rm -rf "$O"
apksigner verify --min-sdk-version 23 -v vride-bridge.apk | head -4; ls -la vride-bridge.apk
