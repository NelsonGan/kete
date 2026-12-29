---
name: create-pr
description: Write or refresh a pull request title and description for Kete.
---

Read AGENTS.md and inspect the full diff against the base. Write a sentence about
the result as the title. Start the body with a one-line summary, then describe
what changed, verification and possible regression risks. Cover the whole branch
as it stands. Omit the history of review rounds.

Say which schemas and Workers a merge deploys, whether the merge builds the
app for the stores and whether a registered store build can also take the change over the
air.
Report the checks actually run, including any gaps. Keep private data out of
examples and screenshots. Upload evidence as GitHub attachments when authorized.
Never commit it or link local files.

End the body with `<!-- describes <sha> -->` using the current full head SHA.
Run `node .github/scripts/check-pr-body.mjs --file "$body" --head "$(git rev-parse HEAD)"`
before publishing. After a push, refresh the entire description and verify it
with `node .github/scripts/check-pr-body.mjs <number>`. Opening a PR does not
authorize a merge or a deployment.
