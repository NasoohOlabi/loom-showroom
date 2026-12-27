#!/usr/bin/env bash
# The verification runner has no production credentials.
set -euo pipefail

tmp=$(mktemp -d "$RUNNER_TEMP/nawla-scan.XXXXXXXX")
archive=gitleaks_8.30.1_linux_x64.tar.gz
curl --fail --silent --show-error --location --proto '=https' --retry 3 --max-time 90 \
  "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/$archive" -o "$tmp/$archive"
echo "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb  $tmp/$archive" | sha256sum --check
tar -xzf "$tmp/$archive" -C "$tmp" gitleaks
scan() {
  "$tmp/gitleaks" dir --config .gitleaks.toml --redact=100 --no-banner --exit-code 23 "$1"
}

# Verify the Cargo exception covers just the adjacent dependency names.
mkdir -p "$tmp/probe/service/worker"
lock="$tmp/probe/service/worker/Cargo.lock"
printf ' "libcrux-secrets",\n "libcrux-sha3",\n' > "$lock"
scan "$tmp/probe"
marker=$(printf 'Nawla scanner self-test' | openssl dgst -sha256 -binary | openssl base64 -A)
printf 'api_key = "%s"\n' "$marker" >> "$lock"
status=0
scan "$tmp/probe" >/dev/null 2>&1 || status=$?
if [[ "$status" != 23 ]]; then
  echo '::error::The secret scanner missed the test value in the lockfile or failed to run.'
  exit 1
fi

# Export the index to exclude dependencies, private working files and caches.
git checkout-index --all --prefix="$tmp/source/"
for tree in "$tmp/source" dist artifacts/service; do
  echo "Checking $tree"
  scan "$tree"
done
