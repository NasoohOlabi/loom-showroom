#!/usr/bin/env bash
# This script runs only in the protected GitHub production job.
set -euo pipefail

: "${RAILWAY_TOKEN:?Missing production project token}"
: "${RAILWAY_PROJECT_ID:?Missing production project ID}"
: "${RAILWAY_SERVICE_ID:?Missing website service ID}"
: "${RAILWAY_CHAT_SERVICE_ID:?Missing order service ID}"
[[ "$GITHUB_REPOSITORY" == NasoohOlabi/loom-showroom && "$GITHUB_REF" == refs/heads/main ]]
[[ "$SITE_ORIGIN" == https://nawla.up.railway.app && "$API_ORIGIN" == https://nawla-chat-production.up.railway.app ]]
[[ "$RAILWAY_SERVICE_ID" != "$RAILWAY_CHAT_SERVICE_ID" ]]
railway="$RUNNER_TEMP/railway"
message="GitHub $GITHUB_SHA (run $GITHUB_RUN_ID.$GITHUB_RUN_ATTEMPT)"
project=(--project "$RAILWAY_PROJECT_ID" --environment production)
web=("${project[@]}" --service "$RAILWAY_SERVICE_ID")
api=("${project[@]}" --service "$RAILWAY_CHAT_SERVICE_ID")

require_main() {
  local current
  current=$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)
  if [[ "$current" != "$GITHUB_SHA" ]]; then
    echo "::error::main has advanced. Only its current commit can deploy."
    exit 1
  fi
}

check_domain() {
  local origin=$1
  shift
  "$railway" domain list --json "$@" |
    jq -e --arg origin "$origin" '
      [.domains[] | select(.type == "service" and .syncStatus == "ACTIVE" and
        ("https://" + .domain) == $origin)] | length == 1' > /dev/null
}

# Poll by the exact upload ID. Static sites can finish without ever emitting
# the final build-log event awaited by the CLI's attached output mode.
publish() {
  local kind=$1 path=$2 seconds=$3 deployment deadline state
  shift 3
  local target=("$@") flags=()
  if [[ "$kind" == Website ]]; then flags+=(--website); fi
  require_main
  echo "Publishing $kind from the tested artifact."
  deployment=$("$railway" up "$path" "${flags[@]}" --path-as-root --no-gitignore \
    --detach --json "${target[@]}" --message "$message" |
    jq -er '.deploymentId | select(type == "string" and length > 0)')
  deadline=$((SECONDS + seconds))
  while true; do
    state=$("$railway" deployment list --json --limit 8 "${target[@]}" |
      jq -r --arg id "$deployment" '[.[] | select(.id == $id)][0].status // "PENDING"')
    case "$state" in
      SUCCESS) return ;;
      FAILED|CRASHED|REMOVED|SKIPPED|CANCELED|CANCELLED)
        echo "::error::$kind deployment ended in $state"
        exit 1 ;;
    esac
    if (( SECONDS >= deadline )); then
      echo "::error::$kind did not activate before the deployment timeout."
      exit 1
    fi
    sleep 5
  done
}

# Both domains and the persistent order volume must already exist. Never
# create another Railway service or publish to a different project by accident.
require_main
check_domain "$SITE_ORIGIN" "${web[@]}"
check_domain "$API_ORIGIN" "${api[@]}"
"$railway" deployment list --json --limit 8 "${api[@]}" |
  jq -e 'any(.[]; .status == "SUCCESS" and ((.meta.volumeMounts // []) | index("/data") != null))' > /dev/null ||
  { echo "::error::Check the order service and its /data volume."; exit 1; }

expected=$(<service/release.txt)
[[ "$expected" =~ ^[0-9a-f]{64}$ ]]
active_release() {
  curl --silent --show-error --fail --retry 2 --max-time 12 --proto '=https' \
    -D - -o /dev/null "$API_ORIGIN/health" |
    awk 'tolower($1)=="x-nawla-release:" {gsub("\r","",$2); print $2}'
}

if [[ "$(active_release)" == "$expected" ]]; then
  echo "Order service and catalog are already current. No restart." >> "$GITHUB_STEP_SUMMARY"
else
  publish "Order service" ./service 1200 "${api[@]}"
  deadline=$((SECONDS + 120))
  until [[ "$(active_release)" == "$expected" ]]; do
    if (( SECONDS >= deadline )); then
      echo "::error::The tested order service is not serving traffic. The website was left in place."
      exit 1
    fi
    sleep 4
  done
  echo "Updated and verified the order service and catalog." >> "$GITHUB_STEP_SUMMARY"
fi
publish Website ./dist 240 "${web[@]}"
