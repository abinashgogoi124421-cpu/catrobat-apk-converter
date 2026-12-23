#!/usr/bin/env bash
# Generate a Google Play upload keystore and (optionally) set the four GitHub
# Actions secrets the converter workflow needs.
#
# Usage:
#   ./scripts/create-upload-keystore.sh [OWNER/REPO]
#
# Requires: keytool (from any JDK 17+). `gh` CLI is optional but convenient.
# Never commit upload-key.jks or the password to git!

set -euo pipefail

REPO="${1:-}"
KEYSTORE_FILE="upload-key.jks"

command -v keytool >/dev/null 2>&1 || {
  echo "keytool not found. Install a JDK (17 or newer) first." >&2
  exit 1
}

if [ -e "$KEYSTORE_FILE" ]; then
  echo "$KEYSTORE_FILE already exists in this folder." >&2
  echo "Move it somewhere safe before generating a new one." >&2
  exit 1
fi

read -rp "Key alias [upload]: " ALIAS
ALIAS="${ALIAS:-upload}"

read -rsp "Choose a keystore/key password (min 6 characters): " PASS
echo
if [ "${#PASS}" -lt 6 ]; then
  echo "Password must be at least 6 characters." >&2
  exit 1
fi
read -rsp "Repeat password: " PASS2
echo
if [ "$PASS" != "$PASS2" ]; then
  echo "Passwords do not match." >&2
  exit 1
fi

keytool -genkeypair -v \
  -keystore "$KEYSTORE_FILE" \
  -storetype PKCS12 \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -storepass "$PASS" \
  -keypass "$PASS" \
  -dname "CN=Catrobat Upload Key, O=Catrobat Publisher, C=IN"

BASE64="$(base64 < "$KEYSTORE_FILE" | tr -d '\n')"
echo
echo "Created $KEYSTORE_FILE"
echo "IMPORTANT: back up $KEYSTORE_FILE and the password. You need them for every future update."
echo

if [ -n "$REPO" ]; then
  if command -v gh >/dev/null 2>&1; then
    echo "Setting GitHub Actions secrets on $REPO ..."
    printf '%s' "$BASE64" | gh secret set SIGNING_KEYSTORE_BASE64 -R "$REPO"
    printf '%s' "$PASS"   | gh secret set SIGNING_KEYSTORE_PASSWORD -R "$REPO"
    printf '%s' "$ALIAS"  | gh secret set SIGNING_KEY_ALIAS -R "$REPO"
    printf '%s' "$PASS"   | gh secret set SIGNING_KEY_PASSWORD -R "$REPO"
    echo "Done. Four secrets were set on $REPO."
    echo "Optional: delete the workflow run/logs that contain the keystore values? (Secrets were piped via stdin and were not printed.)"
  else
    echo "gh CLI not found. Add these repository secrets manually (Settings -> Secrets and variables -> Actions):"
    echo "  SIGNING_KEYSTORE_BASE64     = (run: base64 < $KEYSTORE_FILE | tr -d '\\n')"
    echo "  SIGNING_KEYSTORE_PASSWORD   = <your password>"
    echo "  SIGNING_KEY_ALIAS           = $ALIAS"
    echo "  SIGNING_KEY_PASSWORD        = <your password>"
  fi
else
  echo "Add these repository secrets (Settings -> Secrets and variables -> Actions):"
  echo "  SIGNING_KEYSTORE_BASE64     = base64 of $KEYSTORE_FILE"
  echo "  SIGNING_KEYSTORE_PASSWORD   = <your password>"
  echo "  SIGNING_KEY_ALIAS           = $ALIAS"
  echo "  SIGNING_KEY_PASSWORD        = <your password>"
  echo
  echo "Then re-run this script with OWNER/REPO to set them automatically via gh,"
  echo "or copy the base64 output manually."
fi
