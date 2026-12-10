# Shared helpers for tools/preview.sh and tools/ship.sh. Never prints secrets.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

REPO=Triyansha/pm-doomscroller
TEAM=team_RLqTudee5ADg2by2cZGL5nYf
PROJECT=prj_HRifttjRryyRc9BB2tSfObp9VOM7
STAGING=build/v1
PROD_URL=https://pm-doomscroller.vercel.app
PREVIEW_URL=https://pm-doomscroller-git-build-v1-triya2.vercel.app

say() { printf '%s %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { printf 'STOP: %s\n' "$*" >&2; exit 1; }
envval() { grep "^$1=" .env.local | head -1 | cut -d= -f2- | tr -d '"'; }

# The staging branch, clean and pushed.
require_staging_pushed() {
  [ "$(git branch --show-current)" = "$STAGING" ] || die "not on $STAGING"
  [ -z "$(git status --porcelain --untracked-files=no)" ] || die "uncommitted changes; commit them first"
  git fetch -q origin
  [ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$STAGING")" ] || die "$STAGING is not pushed (run: git push origin $STAGING)"
}

# Waits for the CI workflow on a commit; fails unless it passed.
wait_ci() {
  local sha=$1 i st concl
  for i in $(seq 1 150); do
    st=$(gh run list -R "$REPO" --workflow ci.yml --commit "$sha" -L 1 --json status,conclusion --jq '.[0] | "\(.status) \(.conclusion)"' 2>/dev/null || true)
    case "$st" in
      "completed success") say "CI passed for ${sha:0:7}"; return 0 ;;
      completed*) die "CI failed for ${sha:0:7} ($st): gh run list -R $REPO --commit $sha" ;;
    esac
    sleep 10
  done
  die "CI did not finish within 25 min for ${sha:0:7}"
}

# Waits for Vercel's commit status on a commit (preview or production build).
wait_vercel() {
  local sha=$1 i st
  for i in $(seq 1 90); do
    st=$(gh api "repos/$REPO/commits/$sha/statuses" --jq '[.[] | select(.context == "Vercel")][0].state' 2>/dev/null || true)
    case "$st" in
      success) say "Vercel build ready for ${sha:0:7}"; return 0 ;;
      failure|error) die "Vercel build failed for ${sha:0:7}" ;;
    esac
    sleep 10
  done
  die "Vercel build did not finish within 15 min for ${sha:0:7}"
}

# The preview protection bypass secret (Vercel API), for automated checks only.
bypass_secret() {
  curl -s -H "Authorization: Bearer $(envval VERCEL_TOKEN)" "https://api.vercel.com/v9/projects/$PROJECT?teamId=$TEAM" |
    python3 -c 'import json,sys; d=json.load(sys.stdin); print(next(iter((d.get("protectionBypass") or {}).keys()), ""))'
}

# Smoke test: page loads, feed refuses without the unlock cookie, unlock works, feed and cost answer.
smoke() {
  local base=$1 extra=${2:-} jar code
  jar=$(mktemp)
  trap 'rm -f "$jar"' RETURN
  local H=()
  [ -n "$extra" ] && H=(-H "x-vercel-protection-bypass: $extra")
  code=$(curl -s -o /dev/null -w '%{http_code}' ${H[@]+"${H[@]}"} "$base/"); [ "$code" = 200 ] || die "smoke $base: page $code"
  code=$(curl -s -o /dev/null -w '%{http_code}' ${H[@]+"${H[@]}"} "$base/api/feed"); [ "$code" = 401 ] || die "smoke $base: feed without unlock gave $code, expected 401"
  curl -s -o /dev/null -c "$jar" ${H[@]+"${H[@]}"} "$base/api/unlock?key=$(envval OWNER_KEY)"
  grep -q pmds_owner "$jar" || die "smoke $base: unlock did not set the cookie"
  for p in /api/feed /api/cost /api/state "/api/feedback?since=2100-01-01T00:00:00Z"; do
    code=$(curl -s -o /dev/null -w '%{http_code}' -b "$jar" ${H[@]+"${H[@]}"} "$base$p"); [ "$code" = 200 ] || die "smoke $base: $p gave $code"
  done
  say "smoke passed: $base"
}

# New migrations since main must only add (no DROP, RENAME, or column type changes); then apply them.
migrate_additive() {
  local files
  files=$(git diff --name-only --diff-filter=AM "origin/main...HEAD" -- 'drizzle/*.sql' || true)
  if [ -n "$files" ]; then
    if grep -inE '\b(drop|rename)\b|alter column .* (type|set data type)|truncate|delete from' $files; then
      die "a new migration removes or rewrites data ($files); that needs a separate, deliberate plan"
    fi
    say "applying migrations: $files"
  fi
  cp .env.local .env.migrate.tmp
  if ! npx tsx --env-file=.env.migrate.tmp server/db/migrate.ts >/dev/null; then rm -f .env.migrate.tmp; die "migrations failed"; fi
  rm -f .env.migrate.tmp
  say "database migrations up to date"
}
