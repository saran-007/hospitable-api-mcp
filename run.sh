#!/usr/bin/env bash
set -euo pipefail

if [ -z "${HOSPITABLE_ACCESS_TOKEN:-}" ] && [ -n "${HOSPITABLE_1PASSWORD_URI:-}" ]; then
  if [ -n "${OP_ACCOUNT:-}" ]; then
    HOSPITABLE_ACCESS_TOKEN="$(OP_ACCOUNT="$OP_ACCOUNT" op read "$HOSPITABLE_1PASSWORD_URI")"
  else
    HOSPITABLE_ACCESS_TOKEN="$(op read "$HOSPITABLE_1PASSWORD_URI")"
  fi
  export HOSPITABLE_ACCESS_TOKEN
fi

if [ -z "${HOSPITABLE_ACCESS_TOKEN:-}" ]; then
  echo "HOSPITABLE_ACCESS_TOKEN is required. Set it directly or set HOSPITABLE_1PASSWORD_URI." >&2
  exit 1
fi

export HOSPITABLE_API_BASE_URL="${HOSPITABLE_API_BASE_URL:-https://public.api.hospitable.com/v2}"

exec node "$(dirname "$0")/index.mjs"
