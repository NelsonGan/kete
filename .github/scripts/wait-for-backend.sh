#!/usr/bin/env bash
# Waits until the backend this commit ships with has deployed, so an
# over-the-air update never reaches a phone before the code it calls exists.
# Every push to main deploys Cloudflare. A newer successful run also
# qualifies when several pushes land while the previous deploy is running.
set -uo pipefail

timeout=${WAIT_TIMEOUT_SECONDS:-1800}
deadline=$(( $(date +%s) + timeout ))
repo="repos/$GITHUB_REPOSITORY"

change=$GITHUB_SHA
cache=$(mktemp -d)
trap 'rm -rf "$cache"' EXIT

# Every call to GitHub goes through here, in this shell (never inside `$(...)`,
# which would lose both the counter and the exit), and writes its answer to
# $answer. A failure returns 1; the fifth in a row ends the script.
api_failures=0
answer=""
api() {
  if answer=$(gh api "$@" 2> "$cache/err"); then
    api_failures=0
    return 0
  fi
  api_failures=$((api_failures + 1))
  if [ "$api_failures" -ge 5 ]; then
    echo "::error::Could not read GitHub's API five times in a row: $(tail -n 1 "$cache/err")"
    exit 1
  fi
  return 1
}

# Whether commit $1 includes the change: it is the change or a descendant of
# it. Asked of GitHub, since a run newer than this commit is not checked out,
# and remembered per commit once GitHub has answered. A comparison GitHub
# could not make reads as "no" this round and is asked again the next.
includes_change() {
  local sha=$1
  [ "$sha" = "$change" ] && return 0
  if [ ! -f "$cache/$sha" ]; then
    api "$repo/compare/$change...$sha" --jq '.status' || return 1
    printf '%s\n' "$answer" > "$cache/$sha"
  fi
  grep -qxE 'ahead|identical' "$cache/$sha"
}

# A run created before the change was committed cannot include it, so only
# later ones are compared.
[ -n "$change" ] && since=$(git log -1 --format=%ct "$change")

# Sets $cloudflare to ok, pending:<why> or failed:<why>.
cloudflare=""
check_cloudflare() {
  if ! api "$repo/actions/workflows/cloudflare.yml/runs?branch=main&per_page=50" \
    --jq ".workflow_runs[] | select(.event == \"push\" or .event == \"workflow_dispatch\")
          | select((.created_at | fromdateiso8601) >= $since)
          | [.id, .head_sha, .status, (.conclusion // \"\")] | @tsv"; then
    cloudflare="pending:GitHub did not answer"
    return
  fi
  local runs=$answer id sha status conclusion verdict=""
  local going="" ended=""
  while IFS=$'\t' read -r id sha status conclusion; do
    [ -n "$sha" ] || continue
    includes_change "$sha" || continue
    if [ "$status" != completed ]; then
      going="cloudflare.yml on ${sha:0:7} is $status"
      continue
    fi
    if [ "$conclusion" = success ]; then
      verdict=ok
      break
    else
      [ -n "$ended" ] || ended="cloudflare.yml on ${sha:0:7}: $conclusion"
    fi
  done <<< "$runs"

  if [ "$verdict" = ok ]; then
    cloudflare=ok
  elif [ -n "$going" ]; then
    cloudflare="pending:$going"
  elif [ -n "$ended" ]; then
    cloudflare="failed:no run that includes ${change:0:7} succeeded (newest: $ended)"
  else
    cloudflare="pending:no cloudflare.yml run on main includes ${change:0:7} yet"
  fi
}

while :; do
  check_cloudflare
  case "$cloudflare" in
    ok) echo "Cloudflare has deployed this commit or a newer one."; exit 0 ;;
    pending:*) echo "Waiting for ${cloudflare#pending:}" ;;
    *) echo "::error::Cloudflare deployment was not confirmed ($cloudflare)."; exit 1 ;;
  esac
  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "::error::Still waiting for Cloudflare after $timeout seconds."
    exit 1
  fi
  sleep 15
done
