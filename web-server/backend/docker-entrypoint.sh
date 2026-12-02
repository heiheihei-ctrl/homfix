#!/bin/sh
set -e

echo "[entrypoint] 执行数据库迁�?.."
npx prisma migrate deploy

if [ "$SEED_ON_START" = "true" ]; then
  echo "[entrypoint] 写入种子数据..."
  node dist-seed/seed.js
fi

echo "[entrypoint] 启动 Homfix API..."
exec node dist/main.js
