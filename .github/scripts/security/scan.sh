#!/usr/bin/env bash
# Exécuter depuis la racine de la copie de recette sur Ubuntu x86_64.
set -euo pipefail

tools="$(mktemp -d)"
archive=trivy_0.77.0_Linux-64bit.tar.gz
curl --fail --silent --show-error --location --retry 2 \
  "https://github.com/aquasecurity/trivy/releases/download/v0.77.0/$archive" -o "$tools/$archive"
echo "c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6  $tools/$archive" | sha256sum --check
tar -xzf "$tools/$archive" -C "$tools" trivy
options=(--scanners vuln --severity HIGH,CRITICAL --no-progress --format json)

"$tools/trivy" image "${options[@]}" --image-src docker --output "$tools/front.json" "$MICROCRM_FRONT_IMAGE"
"$tools/trivy" image "${options[@]}" --image-src docker --output "$tools/back.json" "$MICROCRM_BACK_IMAGE"
"$tools/trivy" fs "${options[@]}" --include-dev-deps --output "$tools/npm.json" front/package-lock.json
python3 .github/scripts/security/summarize.py "$tools"
