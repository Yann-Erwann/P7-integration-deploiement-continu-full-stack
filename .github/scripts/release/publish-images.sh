#!/usr/bin/env bash
# Le job de publication a chargé les images de l’exécution courante.
set -euo pipefail
[[ "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == refs/heads/main ]]
[[ "$GITHUB_RUN_ATTEMPT" == 1 ]]
registry="ghcr.io/${GITHUB_REPOSITORY_OWNER,,}"
: > images.env
for component in front back; do
  image="$registry/microcrm-$component"
  tag="$image:$GITHUB_SHA"
  source="microcrm-$component:ci"
  revision="$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$source")"
  [[ "$revision" == "$GITHUB_SHA" ]]
  docker tag "$source" "$tag"
  docker push "$tag" | tee "push-$component.log"
  pushed="$(awk '/digest: sha256:/ {print $3}' "push-$component.log")"
  remote="$(docker buildx imagetools inspect "$tag" | awk '/^Digest:/ {print $2}')"
  [[ "$remote" =~ ^sha256:[a-f0-9]{64}$ && "$pushed" == "$remote" ]]
  echo "MICROCRM_${component^^}_IMAGE=$image@$remote" >> images.env
done
cat images.env >> "$GITHUB_STEP_SUMMARY"
