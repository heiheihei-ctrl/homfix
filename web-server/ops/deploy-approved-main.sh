#!/usr/bin/env bash
set -euo pipefail

root=/opt/homfix
live=$root/web-server
state=$root/releases
api=https://api.github.com/repos/heiheihei-ctrl/homfix
umask 027
mkdir -p "$state"

exec 9>"$state/deploy.lock"
flock -n 9 || exit 0

sha=$(curl -fsS --max-time 15 "$api/actions/workflows/deploy-web-server.yml/runs?branch=main&status=completed&per_page=1" |
  python3 -c 'import json,sys; runs=json.load(sys.stdin)["workflow_runs"]; print(runs[0]["head_sha"] if runs and runs[0]["conclusion"] == "success" else "")')
[[ $sha =~ ^[0-9a-f]{40}$ ]] || exit 0
main=$(curl -fsS --max-time 15 "$api/branches/main" |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["commit"]["sha"])')
[[ $main == "$sha" ]] || exit 0
[[ ! -f $state/current || $(cat "$state/current") != "$sha" ]] || exit 0

release=$(mktemp -d "$state/$sha.XXXXXX")
chmod 750 "$release"
archive="$release/source.tar.gz"
curl -fsS --connect-timeout 20 --max-time 360 --retry 2 --retry-max-time 750 "https://codeload.github.com/heiheihei-ctrl/homfix/tar.gz/$sha" -o "$archive"
tar -xzf "$archive" --no-same-owner --strip-components=1 -C "$release" \
  "homfix-$sha/web-server/backend" "homfix-$sha/web-server/frontend"
rm "$archive"
sed -i '/^# syntax=/d; s|^FROM node:|FROM public.ecr.aws/docker/library/node:|; s|^FROM nginx:|FROM public.ecr.aws/docker/library/nginx:|'   "$release/web-server/backend/Dockerfile" "$release/web-server/frontend/Dockerfile"

compose=(docker compose --project-directory "$live" -f "$live/docker-compose.yml" -f "$live/docker-compose.override.yml")
if [[ -r "$root/acceleration/hf1/runtime.yml" ]]; then compose+=(-f "$root/acceleration/hf1/runtime.yml"); fi
override=$release/release.yml
cat > "$override" <<EOF
services:
  backend:
    image: homfix-backend:$sha
    build:
      context: $release/web-server/backend
  frontend:
    image: homfix-frontend:$sha
    build:
      context: $release/web-server/frontend
EOF

deployment=("${compose[@]}" -f "$override")
"${deployment[@]}" build backend frontend

# Apply schema changes separately before deploying a release that requires them.
"${deployment[@]}" run --rm --no-deps -T --entrypoint npx backend prisma migrate status

rollback=$release/rollback.yml
cat > "$rollback" <<EOF
services:
  backend:
    image: homfix-backend:rollback-$sha
  frontend:
    image: homfix-frontend:rollback-$sha
EOF
for service in backend frontend; do
  container=$("${compose[@]}" ps -q "$service")
  [[ -n $container ]]
  docker tag "$(docker inspect --format '{{.Image}}' "$container")"     "homfix-$service:rollback-$sha"
done

if "${deployment[@]}" up -d --no-deps --no-build --wait --wait-timeout 120 backend frontend &&
  curl -fsS --retry 4 --retry-all-errors --max-time 5 -o /dev/null http://127.0.0.1:18080/ &&
  curl -fsS --retry 4 --retry-all-errors --max-time 5 http://127.0.0.1:18080/api/health |
    python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("status") != "ok")'; then
  printf '%s\n' "$sha" > "$state/current.tmp"
  mv "$state/current.tmp" "$state/current"
  echo "Deployed $sha"
else
  "${compose[@]}" -f "$rollback" up -d --no-deps --no-build --wait --wait-timeout 120 backend frontend
  echo "Restored previous containers after release $sha failed" >&2
  exit 1
fi
