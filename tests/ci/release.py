"""Exercise the actual production shell script with an isolated fake network and CLI."""
import subprocess
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / ".github/scripts/release.sh"
CHECKS = {
    "first": ["service", "web"],
    "unchanged": ["web"],
    "stale": [],
    "other-repo": [],
    "other-branch": [],
    "wrong-domain": [],
    "missing-volume": [],
    "cli-error": [],
    "same-target": [],
    "missing-token": [],
    "malformed": [],
    "bad-upload": ["service"],
    "failed-api": ["service"],
    "cancelled-api": ["service"],
    "failed-web": ["service", "web"],
    "superseded": ["service"],
}
GH = """
[[ "$1" == api && "$2" == repos/NasoohOlabi/loom-showroom/commits/main && "$3" == --jq && "$4" == .sha ]]
if [[ $CASE == stale || ($CASE == superseded && -e api-started) ]]; then echo newer; else echo "$GITHUB_SHA"; fi
"""
CURL = """
[[ "${!#}" == "$API_ORIGIN/health" ]]
if [[ $CASE == unchanged || -e api-started ]]; then
  printf 'x-nawla-release: %s\\r\\n' "$(<service/release.txt)"
else
  printf 'HTTP/2 200\\r\\n'
fi
"""
RAILWAY = """
args=" $* "
[[ "$args" == *" --project shop --environment production --service "* ]]
if [[ "$args" == *" --service backend "* ]]; then
  target=service
  origin=$API_ORIGIN
  mark=api-started
else
  [[ "$args" == *" --service storefront "* ]]
  target=web
  origin=$SITE_ORIGIN
  mark=web-started
fi
case "$1" in
  domain)
    [[ $2 == list && $CASE != cli-error ]]
    [[ $CASE != wrong-domain || $target != service ]] || origin=https://example.invalid
    printf '{"domains":[{"domain":"%s","type":"service","syncStatus":"ACTIVE"}]}\\n' "${origin#https://}"
    ;;
  deployment)
    [[ $2 == list ]]
    if [[ ! -e $mark ]]; then
      mount=/data
      [[ $CASE != missing-volume ]] || mount=/other
      printf '[{"status":"SUCCESS","id":"previous","meta":{"volumeMounts":["%s"]}}]\\n' "$mount"
    else
      status=SUCCESS
      if [[ $target == service && $CASE == failed-api ]]; then status=FAILED; fi
      if [[ $target == service && $CASE == cancelled-api ]]; then status=CANCELLED; fi
      if [[ $target == web && $CASE == failed-web ]]; then status=CRASHED; fi
      printf '[{"status":"SUCCESS","id":"unrelated"},{"id":"new-%s","status":"%s"}]\\n' "$target" "$status"
    fi
    ;;
  up)
    [[ "$args" == *" --path-as-root --no-gitignore --detach --json "* ]]
    if [[ $target == web ]]; then
      [[ $2 == ./dist && "$args" == *" --website "* ]]
    else
      [[ $2 == ./service && "$args" != *" --website "* ]]
    fi
    echo "$target" >> uploads
    touch "$mark"
    if [[ $CASE == bad-upload ]]; then echo '{}'; else printf '{"deploymentId":"new-%s"}\\n' "$target"; fi
    ;;
  *) exit 49 ;;
esac
"""

def verify(case, expected):
    with tempfile.TemporaryDirectory(prefix="nawla-release-") as folder:
        root = Path(folder)
        for name, body in {"gh": GH, "railway": RAILWAY, "curl": CURL}.items():
            tool = root / name
            tool.write_text("#!/usr/bin/env bash\nset -euo pipefail\n" + body)
            tool.chmod(0o700)
        (root / "service").mkdir()
        (root / "service/release.txt").write_text("bad" if case == "malformed" else "a" * 64)
        (root / "uploads").touch()
        env = {
            "PATH": folder + ":/usr/bin:/bin",
            "RUNNER_TEMP": folder,
            "GITHUB_STEP_SUMMARY": str(root / "summary"),
            "GITHUB_REPOSITORY": "other/repo" if case == "other-repo" else "NasoohOlabi/loom-showroom",
            "GITHUB_REF": "refs/heads/topic" if case == "other-branch" else "refs/heads/main",
            "GITHUB_SHA": "current",
            "GITHUB_RUN_ID": "99",
            "GITHUB_RUN_ATTEMPT": "1",
            "SITE_ORIGIN": "https://nawla.up.railway.app",
            "API_ORIGIN": "https://nawla-chat-production.up.railway.app",
            "RAILWAY_TOKEN": "" if case == "missing-token" else "fake",
            "RAILWAY_PROJECT_ID": "shop",
            "RAILWAY_SERVICE_ID": "storefront",
            "RAILWAY_CHAT_SERVICE_ID": "storefront" if case == "same-target" else "backend",
            "CASE": case,
        }
        run = subprocess.run(["bash", SCRIPT], cwd=root, env=env, capture_output=True, timeout=12, text=True)
        operations = (root / "uploads").read_text().splitlines()
        assert operations == expected, (case, operations, run.stderr)
        assert (run.returncode == 0) == (case in ("first", "unchanged")), (case, run.stderr)

for scenario, uploads in CHECKS.items():
    verify(scenario, uploads)
print(f"Verified {len(CHECKS)} deployment scenarios with no network or production credentials.")
