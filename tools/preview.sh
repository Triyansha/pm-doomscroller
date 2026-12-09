#!/usr/bin/env bash
# Gets a feature build ready for the owner's review (docs/release-process.md):
# staging branch pushed -> CI green -> preview built -> migrations (additive only) -> preview smoke test
# -> prints what changed and puts the preview unlock link on the clipboard. Publishes nothing.
source "$(dirname "$0")/release-lib.sh"
require_staging_pushed
SHA=$(git rev-parse HEAD)
[ "$(git rev-list --count origin/main..HEAD)" -gt 0 ] || die "nothing new on $STAGING since main"
wait_ci "$SHA"
wait_vercel "$SHA"
migrate_additive
smoke "$PREVIEW_URL" "$(bypass_secret)"
printf '%s/api/unlock?key=%s' "$PREVIEW_URL" "$(envval OWNER_KEY)" | pbcopy
say "READY FOR REVIEW: ${SHA:0:7}"
echo "Preview: $PREVIEW_URL  (unlock link is on the clipboard; sign in to Vercel if asked)"
echo "Changes since the live app:"
git log --format='  - %s' origin/main..HEAD
