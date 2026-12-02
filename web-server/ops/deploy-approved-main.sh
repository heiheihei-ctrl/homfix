#!/usr/bin/env bash
set -euo pipefail

root=/opt/homfix
live=$root/web-server
state=$root/releases
repo=https://github.com/heiheihei-ctrl/homfix.git
api=https://api.github.com/repos/heiheihei-ctrl/homfix
umask 027
mkdir -p "$state"

exec 9>"$state/deploy.lock"
flock -n 9 || exit 0

sha=$(curl -fsS --max-time 15 "$api/actions/workflows/deploy-web-server.yml/runs?branch=main&status=completed&per_page=1" |
  python3 -c 'import json,sys; runs=json.load(sys.stdin)["workflow_runs"]; print(runs[0]["head_sha"] if runs and runs[0]["conclusion"] == "success" else "")')
[[ $sha =~ ^[0-9a-f]{40}$ ]] || exit 0
[[ $(git ls-remote "$repo" refs/heads/main | cut -f1) == "$sha" ]] || exit 0
[[ ! -f $state/current || $(cat "$state/current") != "$sha" ]] || exit 0

git_dir=$state/source.git
[[ -d $git_dir ]] || git init --bare "$git_dir"
git --git-dir="$git_dir" fetch --no-tags --depth=1 "$repo" "$sha"

if [[ -f $state/current ]]; then
  previous=$(cat "$state/current")
  if git --git-dir="$git_dir" cat-file -e "$previous^{commit}" 2>/dev/null &&
    git --git-dir="$git_dir" diff --quiet "$previous" "$sha" -- web-server; then
    printf '%s\n' "$sha" > "$state/current"
    exit 0
  fi
fi

release=$(mktemp -d "$state/$sha.XXXXXX")
chmod 750 "$release"
git --git-dir="$git_dir" archive "$sha" web-server/backend web-server/frontend |
  tar -x --no-same-owner -C "$release"
sed -i '/^# syntax=/d; s|^FROM node:|FROM public.ecr.aws/docker/library/node:|; s|^FROM nginx:|FROM public.ecr.aws/docker/library/nginx:|'   "$release/web-server/backend/Dockerfile" "$release/web-server/frontend/Dockerfile"

compose=(docker compose --project-directory "$live" -f "$live/docker-compose.yml" -f "$live/docker-compose.override.yml")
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
