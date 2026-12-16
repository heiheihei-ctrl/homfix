# Homfix 数据库连接池和目录缓存

## 现有正式服

正式部署脚本会加载 /opt/homfix/acceleration/hf1/runtime.yml。
该文件使用本机离线镜像和权限为 600 的 pool.env，无需再叠加下文的通用配置。
数据库凭据轮换时需同步更新 pool.env 和原 DATABASE_URL，再重建 pgbouncer 与 backend。
首次切换的回滚脚本为 /opt/homfix/acceleration/hf1/rollback.sh，
仅适用于回到 43c0d34 版本。后续发布应使用对应版本的回滚镜像。
若长期停用加速配置，先移走 runtime.yml 再用原 Compose 配置重建后台。
发布镜像必须包含运行时连接池和缓存代码，仅传入环境变量无法使旧版代码启用缓存。

从 web-server 目录运行。正式环境在原 Compose 文件和服务器已有覆盖文件之后追加
`-f compose.acceleration.yml`，保留原项目名。日常发布、回滚时也应使用相同文件组合。
新后台镜像需要包含 ioredis 和 CatalogCache。不要在正式环境加载检查用的端口映射。

## 连接

后台保留原有 DATABASE_URL 直连 PostgreSQL，供迁移和种子脚本使用。
Nest 运行时通过 PGBOUNCER_HOST 选择池化连接。仅支持默认 public schema。
外部 RDS 需在部署环境中提供 POOL_DB_HOST、POOL_DB_PORT、POOL_DB_NAME、
POOL_DB_USER 和 POOL_DB_PASSWORD，使用原始密码，避免重复 URL 编码。
保证上述参数与直连地址指向同一个数据库。不要提交环境文件或输出包含密码的 Compose 配置。
POOL_DB_TLS 默认为 prefer。对开启 TLS 的 RDS 应设为 require 或配置证书校验。
应用与 PgBouncer 应在同一主机的私有 Docker 网络内。

PgBouncer 使用 transaction 模式，允许 410 条客户端连接，每库最多 400 条服务端连接。
正式服 Prisma 单实例上限为 400。该上限与其他客户端共享 RDS 配额，隔离测试仍按 20 条验证复用。
仅重建后台容器导致地址变化时，检查前端 Nginx 配置并重载，随后验证 /api/health。
Redis 仅在内部网络提供服务，限制 128 MB，缓存有效期 30 秒。
目录更新成功后切换缓存版本，Redis 不可用时回源。用户、订单、支付、报价不缓存。

## 上线顺序

确认现有覆盖文件中的 DATABASE_URL 指向目标库，并记录原镜像及 Compose 配置。
先用原有的 Compose 命令追加加速文件，执行
`up -d --wait pgbouncer redis`。确认健康后用新后台镜像执行
`up -d --no-deps --wait backend`，检查 /api/health 和服务目录。
若失败，移除附加的加速文件并以原镜像重建 backend，验证直连恢复。
无需更改数据库表或重启 RDS。不要对正式项目执行 down -v。

## 隔离验证

以下命令在未设置其他 POOL_DB_* 和 POSTGRES_* 变量的 Bash 中运行。
检查使用单独项目、空环境文件和回环地址，禁止指向线上库。

```bash
export POSTGRES_PASSWORD=hf_local_check POSTGRES_USER=postgres POSTGRES_DB=homfix POOL_DB_TLS=disable
dc=(docker compose --env-file /dev/null -p homfix-infra-qa -f docker-compose.yml -f compose.acceleration.yml -f ops/check-acceleration.yml)
"${dc[@]}" up -d --wait db redis pgbouncer
(cd backend && npm run build && node scripts/check-acceleration.cjs)
"${dc[@]}" down
```
