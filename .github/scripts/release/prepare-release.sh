#!/usr/bin/env bash
# Ne sélectionner que les artefacts d’un push validé du même commit sur main.
set -euo pipefail

number='(0|[1-9][0-9]*)'
pattern="^v$number[.]$number[.]$number(-rc[.][1-9][0-9]*)?$"
if [[ ! "$GITHUB_REF_NAME" =~ $pattern ]]; then
  echo '::error::Version attendue au format vX.Y.Z ou vX.Y.Z-rc.N'
  exit 1
fi

sha="$(git rev-parse HEAD)"
endpoint="repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs"
run_id="$(gh api "$endpoint?branch=main&event=push&head_sha=$sha&status=success" \
  --jq '[.workflow_runs[] | select(.run_attempt == 1)][0].id // empty')"
if [[ ! "$run_id" =~ ^[0-9]+$ ]]; then
  echo "::error::Aucune livraison initiale validée sur main pour $sha"
  exit 1
fi

prerelease=false
if [[ "$GITHUB_REF_NAME" == *-rc.* ]]; then
  prerelease=true
fi
echo "run_id=$run_id" >> "$GITHUB_OUTPUT"
echo "revision=$sha" >> "$GITHUB_OUTPUT"
echo "prerelease=$prerelease" >> "$GITHUB_OUTPUT"
echo "Révision $sha · $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$run_id" >> "$GITHUB_STEP_SUMMARY"
