#!/usr/bin/env bash
set -euo pipefail
umask 077

HERE=$(cd "$(dirname "$0")" && pwd)
WEB="$HERE/../dist-android"
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
: "${SDK:?Set ANDROID_HOME to the Android SDK root}"
: "${SIGNING_DIR:?Set SIGNING_DIR to a private directory containing release.p12 and password.txt}"
OUT=${OUTPUT_DIR:-"$HERE/out"}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
KEYDIR=$(cd "$SIGNING_DIR" && pwd)
TOOLS="$SDK/build-tools/36.0.0"
LIB="$SDK/platforms/android-36/android.jar"
VERSION=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$HERE/AndroidManifest.xml")
APK="$OUT/fanbibi-$VERSION.apk"

for file in "$WEB"/{index.html,logo.png,ocr/worker.min.js,ocr/tesseract-core-lstm.wasm,ocr/chi_sim.traineddata.gz} "$KEYDIR"/{release.p12,password.txt} "$LIB"; do
    if [[ ! -f "$file" ]]; then echo "Missing $file" >&2; exit 1; fi
done
if [[ -n "$(find "$WEB" -type l -print -quit)" ]]; then echo "Unexpected symlink in web assets" >&2; exit 1; fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP"/{res/drawable-nodpi,gen,classes,dex}
cp -R "$HERE/res/." "$TMP/res/"
cp "$WEB/logo.png" "$TMP/res/drawable-nodpi/brand.png"
"$TOOLS/aapt2" compile --dir "$TMP/res" -o "$TMP/resources.zip"
"$TOOLS/aapt2" link -I "$LIB" --manifest "$HERE/AndroidManifest.xml" \
    -A "$WEB" -0 gz -0 wasm --java "$TMP/gen" -o "$TMP/base.apk" "$TMP/resources.zip"

java --module jdk.compiler/com.sun.tools.javac.Main -source 11 -target 11 -Xlint:-options -encoding UTF-8 \
    -classpath "$LIB" -d "$TMP/classes" "$HERE"/src/io/github/impulseeee/waimai/*.java \
    "$TMP/gen"/io/github/impulseeee/waimai/R.java
java --module jdk.jartool/sun.tools.jar.Main --create --file "$TMP/classes.jar" -C "$TMP/classes" .
"$TOOLS/d8" --release --min-api 26 --lib "$LIB" --output "$TMP/dex" "$TMP/classes.jar"
(cd "$TMP/dex" && zip -q -0 "$TMP/base.apk" classes.dex)
"$TOOLS/zipalign" -f -P 16 4 "$TMP/base.apk" "$TMP/aligned.apk"

"$TOOLS/apksigner" sign --ks "$KEYDIR/release.p12" --ks-type PKCS12 \
    --ks-key-alias waimai --ks-pass "file:$KEYDIR/password.txt" \
    --v4-signing-enabled false --out "$TMP/final.apk" "$TMP/aligned.apk"
"$TOOLS/zipalign" -c -P 16 4 "$TMP/final.apk"
"$TOOLS/apksigner" verify --verbose --print-certs "$TMP/final.apk"
"$TOOLS/aapt2" dump badging "$TMP/final.apk" | grep -E '^(package:|minSdkVersion:|sdkVersion:|targetSdkVersion:|launchable-activity:|application-label:)'
if "$TOOLS/aapt2" dump permissions "$TMP/final.apk" | grep '^uses-permission'; then
    echo 'Unexpected runtime permission' >&2; exit 1
fi
python3 - "$WEB" "$TMP/final.apk" <<'PY'
import pathlib, sys, zipfile
web = pathlib.Path(sys.argv[1])
files = {f'assets/{p.relative_to(web)}':p for p in web.rglob('*') if p.is_file()}
with zipfile.ZipFile(sys.argv[2]) as apk:
    assert apk.testzip() is None and 'classes.dex' in apk.namelist()
    packaged = {p for p in apk.namelist() if p.startswith('assets/')}
    assert packaged == files.keys(), sorted(packaged ^ files.keys())
    for name, path in files.items():
        assert apk.read(name) == path.read_bytes(), name
    print(f'All {len(packaged)} bundled web assets verified.')
PY
cp "$TMP/final.apk" "$APK"
chmod 644 "$APK"
echo "Built $APK"
