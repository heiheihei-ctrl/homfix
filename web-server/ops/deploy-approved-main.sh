#!/usr/bin/env bash
set -euo pipefail

manual=false
check=false
if [[ ${0##*/} == homfix-deploy ]]; then
  manual=true
  archive_input=
  if [[ ${1:-} == --archive ]]; then
    archive_input=${2:?Specify a trusted git archive}
    shift 2
  fi
  case "$*" in
    "") ;;
    --check) check=true ;;
    -h|--help) echo "homfix-deploy [--archive FILE] [--check]  Deploy GitHub main, or build and check without switching."; exit 0 ;;
    *) echo "Usage: homfix-deploy [--archive FILE] [--check]" >&2; exit 2 ;;
  esac
elif (( $# )); then
  exit 2
fi

root=/opt/homfix
live=$root/web-server
state=$root/releases
api=https://api.github.com/repos/heiheihei-ctrl/homfix
umask 027
mkdir -p "$state"

exec 9>"$state/deploy.lock"
if ! flock -n 9; then
  if $manual; then echo "Deployment already running" >&2; exit 75; fi
  exit 0
fi

main_sha() {
  curl -fsS --retry 2 --max-time 15 "$api/branches/main" |
    python3 -c 'import json,sys; print(json.load(sys.stdin)["commit"]["sha"])'
}

if $manual; then
  if [[ -n $archive_input ]]; then
    sha=$(gzip -dc "$archive_input" | { git get-tar-commit-id; cat >/dev/null; })
  else
    sha=$(main_sha)
  fi
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || exit 1
  echo "Manual main: $sha"
else
  sha=$(curl -fsS --max-time 15 "$api/actions/workflows/deploy-web-server.yml/runs?branch=main&status=completed&per_page=1" |
    python3 -c 'import json,sys; runs=json.load(sys.stdin)["workflow_runs"]; print(runs[0]["head_sha"] if runs and runs[0]["conclusion"] == "success" else "")')
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || exit 0
  [[ $(main_sha) == "$sha" ]] || exit 0
fi
if ! $check && [[ -f $state/current && $(cat "$state/current") == "$sha" ]]; then
  if $manual; then echo "Already deployed"; fi
  exit 0
fi

release=$(mktemp -d "$state/$sha.XXXXXX")
chmod 750 "$release"
archive="$release/source.tar.gz"
if $manual && [[ -n ${archive_input:-} ]]; then
  cp "$archive_input" "$archive"
  [[ $(gzip -dc "$archive" | { git get-tar-commit-id; cat >/dev/null; }) == "$sha" ]]
else
  curl -fsS --connect-timeout 20 --max-time 360 --retry 2 --retry-max-time 750 "https://codeload.github.com/heiheihei-ctrl/homfix/tar.gz/$sha" -o "$archive"
fi
tar -xzf "$archive" --no-same-owner --strip-components=1 -C "$release" \
  "homfix-$sha/web-server/backend" "homfix-$sha/web-server/frontend"
rm "$archive"
sed -i '/^# syntax=/d; s|^FROM node:|FROM public.ecr.aws/docker/library/node:|; s|^FROM nginx:|FROM public.ecr.aws/docker/library/nginx:|'   "$release/web-server/backend/Dockerfile" "$release/web-server/frontend/Dockerfile"

compose=(docker compose --project-directory "$live" -f "$live/docker-compose.yml" -f "$live/docker-compose.override.yml")
if [[ -r "$root/acceleration/hf1/runtime.yml" ]]; then compose+=(-f "$root/acceleration/hf1/runtime.yml"); fi
tag=$sha
if $manual; then tag=manual-${release##*/}; fi
override=$release/release.yml
cat > "$override" <<EOF
services:
  backend:
    image: homfix-backend:$tag
    build:
      context: $release/web-server/backend
  frontend:
    image: homfix-frontend:$tag
    build:
      context: $release/web-server/frontend
EOF

deployment=("${compose[@]}" -f "$override")
"${deployment[@]}" build backend frontend

# Apply schema changes separately before deploying a release that requires them.
"${deployment[@]}" run --rm --no-deps -T --entrypoint npx backend prisma migrate status

healthy() {
  curl -fsS --retry 4 --retry-all-errors --max-time 5 -o /dev/null http://127.0.0.1:18080/ &&
  curl -fsS --retry 4 --retry-all-errors --max-time 5 http://127.0.0.1:18080/api/health |
    python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("status") != "ok")'
}

activate() {
  local file=$1 frontend
  "${compose[@]}" -f "$file" up -d --no-deps --no-build --wait --wait-timeout 120 backend frontend || return 1
  frontend=$("${compose[@]}" ps -q frontend) || return 1
  docker exec "$frontend" nginx -t && docker exec "$frontend" nginx -s reload && healthy
}

if $check; then
  healthy
  echo "Build, migration status and live health OK. No switch."
  exit 0
fi
if $manual; then
  if [[ -z $archive_input ]]; then
    [[ $(main_sha) == "$sha" ]] || { echo "main changed, retry" >&2; exit 1; }
  fi
else
  [[ $(main_sha) == "$sha" ]] || exit 0
fi
rollback=$release/rollback.yml
cat > "$rollback" <<EOF
services:
  backend:
    image: homfix-backend:rollback-$tag
  frontend:
    image: homfix-frontend:rollback-$tag
EOF
for service in backend frontend; do
  container=$("${compose[@]}" ps -q "$service")
  [[ -n $container ]]
  docker tag "$(docker inspect --format '{{.Image}}' "$container")"     "homfix-$service:rollback-$tag"
done

restore() {
  trap - EXIT
  if activate "$rollback"; then
    echo "Restored previous containers" >&2
  else
    echo "ROLLBACK FAILED: inspect $rollback" >&2
  fi
  exit 1
}
trap restore EXIT
activate "$override"
printf '%s\n' "$sha" > "$state/current.tmp"
mv "$state/current.tmp" "$state/current"
trap - EXIT
echo "Deployed $sha"
