#!/usr/bin/env bash
# Prints main's commit when it holds an app change this one does not, and nothing when it
# holds none. Usage: newer-app-change.sh <commit on main>
#
# EAS gives every build the next build number, so building an older commit after a newer one
# puts older code on top in TestFlight and Google Play. The newer merge's own run builds the
# app. A later merge that cannot change the app (NON_APP_PATHS in deploy.yml) builds nothing,
# so it does not count.
#
# Needs GH_TOKEN. A failed lookup fails, rather than reading as "nothing newer".
set -euo pipefail
sha=${1:?usage: newer-app-change.sh <commit>}
repo="repos/$GITHUB_REPOSITORY"
main=$(gh api "$repo/commits/main" --jq .sha)
[ "$sha" != "$main" ] || exit 0
non_app=$(sed -n "s/^  NON_APP_PATHS: '\(.*\)'\$/\1/p" "$(dirname "$0")/../workflows/deploy.yml")
: "${non_app:?NON_APP_PATHS not found in deploy.yml}"
# GitHub lists at most 300 files, so a full list counts as an app change.
files=$(gh api "$repo/compare/$sha...$main" --jq '
  if (.files | length) >= 300 then "more than GitHub lists" else .files[] | .filename, (.previous_filename // empty) end')
app=$(sed '/^$/d' <<< "$files" | grep -vE "$non_app" || [ $? -eq 1 ])
[ -z "$app" ] || echo "$main"
