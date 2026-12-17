#!/usr/bin/env bash
# Seul le scanner utilise cette copie compatible avec JGit.
set -euo pipefail

work="${RUNNER_TEMP:?}/sonar-src"
mkdir "$work"
git init --quiet --object-format=sha1 --initial-branch=analysis "$work"

# HEAD peut être détachée sur une PR. Garder la cible pour le calcul du diff.
ref="$(git rev-parse --symbolic-full-name HEAD)"
git fast-export --use-done-feature --refspec "$ref:refs/heads/analysis" HEAD refs/remotes/origin/main |
  git -C "$work" fast-import --quiet
git -C "$work" checkout --quiet analysis

# Refuser l’analyse si la copie diverge du checkout GitHub.
cmp <(git ls-files -z) <(git -C "$work" ls-files -z)
git ls-files -z | xargs -0 sha256sum | (cd "$work" && sha256sum --quiet --check -)
echo "Révision GitHub vérifiée $(git rev-parse HEAD)"
