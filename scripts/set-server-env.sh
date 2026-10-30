#!/usr/bin/env bash
# Gives the deployed server (EAS Hosting) the keys it needs, copying them from your own .env.local so you never paste a secret by hand.
#
#   scripts/set-server-env.sh              sets them for real (run `npx eas-cli init` first, so the project exists)
#   scripts/set-server-env.sh --dry-run    only lists which variables it WOULD set; values are never printed
#
# EAS Hosting accepts only "plaintext" and "sensitive" variables (not "secret"), so keys are stored as sensitive:
# they are hidden in the Expo dashboard and in logs, and only the deployed server can read them.
# Only variables that exist in .env.local are sent; the others are listed as skipped.

set -euo pipefail
cd "$(dirname "$0")/.."

ENVIRONMENT="production"
FILE=".env.local"
DRY_RUN=false
[ "${1:-}" = "--dry-run" ] && DRY_RUN=true

[ -f "$FILE" ] || { echo "No $FILE found. Copy .env.example to .env.local and fill it in first."; exit 1; }

# The value of a variable from .env.local ("" when missing or empty). Only the first = splits: keys may contain more.
value_of() { grep -E "^$1=" "$FILE" | head -n1 | cut -d= -f2- || true; }

# name:visibility. Keys are sensitive; addresses and the public Clerk key are plaintext.
VARIABLES=(
  "GEMINI_API_KEY:sensitive"
  "SUPABASE_SECRET_KEY:sensitive"
  "CLERK_SECRET_KEY:sensitive"
  "CLERK_JWT_KEY:sensitive"
  "UPSTASH_REDIS_REST_TOKEN:sensitive"
  "SUPABASE_URL:plaintext"
  "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:plaintext"
  "UPSTASH_REDIS_REST_URL:plaintext"
  "AI_DAILY_BUDGET:plaintext"
  "TUTOR_PROVIDER:plaintext"
)

sent=0
for entry in "${VARIABLES[@]}"; do
  name="${entry%%:*}"
  visibility="${entry##*:}"
  value="$(value_of "$name")"
  if [ -z "$value" ]; then
    echo "  skipped   $name (not set in $FILE)"
    continue
  fi
  if $DRY_RUN; then
    echo "  would set $name ($visibility) in the $ENVIRONMENT environment"
  else
    npx --yes eas-cli env:set --environment "$ENVIRONMENT" --name "$name" --value "$value" --visibility "$visibility" --non-interactive >/dev/null
    echo "  set       $name ($visibility)"
  fi
  sent=$((sent + 1))
done

echo
if $DRY_RUN; then echo "Dry run: $sent variable(s) would be set. Nothing was sent."; else echo "$sent variable(s) set in the $ENVIRONMENT environment."; fi
for required in GEMINI_API_KEY SUPABASE_URL SUPABASE_SECRET_KEY EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY; do
  [ -n "$(value_of "$required")" ] || echo "WARNING: $required is not in $FILE, and the server needs it."
done
[ -n "$(value_of CLERK_SECRET_KEY)" ] || echo "Note: without CLERK_SECRET_KEY, \"Delete my account\" erases a student's data but not their login."
[ -n "$(value_of UPSTASH_REDIS_REST_URL)" ] || echo "Note: without Upstash Redis the daily limits reset whenever the server restarts (fine for a small test, not for launch)."
