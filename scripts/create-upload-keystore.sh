#!/usr/bin/env bash
# Creates the Google Play upload keystore and android/keystore.properties.
# Both files are ignored by git. Back them up: this key identifies your app.
# Requires keytool (part of JDK 17+).
set -euo pipefail
cd "$(dirname "$0")/.."

KEYSTORE="android/vikingraid-upload.keystore"
PROPS="android/keystore.properties"
ALIAS="vikingraid"

if ! command -v keytool >/dev/null 2>&1; then
  echo "keytool was not found. Install JDK 17+ (or Android Studio) and run this script again."
  exit 1
fi

echo "This creates your Play upload key: $KEYSTORE"
echo "Use a strong password. Store a backup in a password manager and offline."
echo "Turn on Play App Signing on the first upload so Google can help if the key is lost."
echo
read -r -s -p "Keystore password: " STORE_PASS; echo
read -r -s -p "Repeat password: " STORE_PASS2; echo
if [ "$STORE_PASS" != "$STORE_PASS2" ]; then
  echo "Passwords do not match."
  exit 1
fi
if [ ${#STORE_PASS} -lt 8 ]; then
  echo "Use at least 8 characters."
  exit 1
fi
if [ -e "$KEYSTORE" ] || [ -e "$PROPS" ]; then
  read -r -p "A keystore or properties file already exists. Overwrite? [y/N] " yn
  [[ "$yn" =~ ^[Yy]$ ]] || { echo "Stopped. Nothing changed."; exit 1; }
fi

keytool -genkeypair -v \
  -keystore "$KEYSTORE" \
  -alias "$ALIAS" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$STORE_PASS" -keypass "$STORE_PASS" \
  -dname "CN=New Era Studios LLC, O=New Era Studios LLC, C=US"

cat > "$PROPS" <<EOF
storeFile=vikingraid-upload.keystore
storePassword=$STORE_PASS
keyAlias=$ALIAS
keyPassword=$STORE_PASS
EOF
chmod 600 "$KEYSTORE" "$PROPS"

echo
echo "Done. Local builds sign the release AAB with $PROPS."
echo
echo "For the GitHub Release AAB workflow, add these repository secrets"
echo "(GitHub repo -> Settings -> Secrets and variables -> Actions):"
echo "  ANDROID_KEYSTORE_BASE64    run: base64 -w0 $KEYSTORE   (paste the output)"
echo "  ANDROID_KEYSTORE_PASSWORD  the password you just typed"
echo "  ANDROID_KEY_ALIAS          $ALIAS"
echo "  ANDROID_KEY_PASSWORD       the password you just typed"
echo
echo "Back up $KEYSTORE and the password now. Do not commit either file."
