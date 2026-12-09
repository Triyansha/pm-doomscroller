#!/usr/bin/env bash
# Publishes the reviewed staging build to the live app (docs/release-process.md). Run by the owner:
#   npm run ship -- <reviewed-commit>
# Refuses unless: the commit is the staging head, CI passed, the preview is built and passes the
# smoke test, and new migrations only add. Then fast-forwards main, waits for the production build,
# smoke-tests the live app (and rolls back to the previous production deploy if it fails), and
# records the release in docs/CHANGELOG.md.
source "$(dirname "$0")/release-lib.sh"
REVIEWED=${1:-}
[ -n "$REVIEWED" ] || die "usage: npm run ship -- <commit you reviewed> (shown by npm run preview)"
require_staging_pushed
SHA=$(git rev-parse HEAD)
[ "$(git rev-parse "$REVIEWED^{commit}" 2>/dev/null)" = "$SHA" ] || die "$STAGING has moved since ${REVIEWED} was reviewed; review ${SHA:0:7} first"
git merge-base --is-ancestor origin/main HEAD || die "main has commits $STAGING lacks; rebase first"
PREV=$(git rev-parse origin/main)
wait_ci "$SHA"
wait_vercel "$SHA"
migrate_additive
smoke "$PREVIEW_URL" "$(bypass_secret)"
git push -q origin "$STAGING:main"
say "pushed ${SHA:0:7} to main"
wait_vercel "$SHA"
if ! ( smoke "$PROD_URL" ); then
  say "LIVE CHECK FAILED: rolling back to the previous release ${PREV:0:7}"
  DEP=$(curl -s -H "Authorization: Bearer $(envval VERCEL_TOKEN)" "https://api.vercel.com/v6/deployments?projectId=$PROJECT&teamId=$TEAM&target=production&state=READY&limit=20" |
    python3 -c "import json,sys; d=json.load(sys.stdin); print(next((x['uid'] for x in d['deployments'] if x['meta'].get('githubCommitSha')=='$PREV'), ''))")
  [ -n "$DEP" ] && curl -s -X POST -H "Authorization: Bearer $(envval VERCEL_TOKEN)" "https://api.vercel.com/v9/projects/$PROJECT/rollback/$DEP?teamId=$TEAM" >/dev/null
  die "asked Vercel to roll the live app back to ${PREV:0:7} (check it loads); main still points at ${SHA:0:7} — fix forward on $STAGING"
fi
{
  echo "## $(TZ=America/Los_Angeles date '+%Y-%m-%d %H:%M %Z') — ${SHA:0:7}"
  git log --format='- %s' "$PREV..$SHA"
  echo
} > .changelog.new
[ -f docs/CHANGELOG.md ] || printf '# Changelog\n\nReleases of the live app, newest first. Written by `npm run ship`.\n\n' > docs/CHANGELOG.md
python3 - <<'PY'
p='docs/CHANGELOG.md'; s=open(p).read(); new=open('.changelog.new').read()
head, sep, rest = s.partition('\n## ')
open(p,'w').write(head.rstrip('\n') + '\n\n' + new + (('## ' + rest) if sep else ''))
PY
rm -f .changelog.new
git add docs/CHANGELOG.md && git commit -q -m "docs: changelog for release ${SHA:0:7}" && git push -q origin "$STAGING"
say "SHIPPED ${SHA:0:7} — live at $PROD_URL"
