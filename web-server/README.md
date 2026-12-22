# Homfix 后台

[全端 API 接口文档](docs/api/README.md) · [管理后台与业务中心](docs/api/README.md#管理后台与业务中心接口) · [OpenAPI 3.0.3](docs/api/openapi.json)

马来西亚家居维修服务平台脚手架。时间按 `Asia/Kuala_Lumpur`，金额按 RM 展示。

| 层 | 技术栈 |
| --- | --- |
| 前端 | React 18、TypeScript、Vite 5、Ant Design 5、React Router v6、Zustand、React Query、Axios、ECharts |
| 后端 | NestJS 11、TypeScript、Prisma 6、PostgreSQL 16、JWT + RBAC |
| 部署 | Docker Compose、Nginx |

## 页面与角色

管理后台一级菜单：工作台、订单管理、分类管理、服务管理、营销中心、审核中心、加盟店管理、人员资源池、财务中心、监理中心、培训与认证、系统管理。业务中心账号登录后仅看到首页、订单管理、服务管理。

管理后台的分类、订单、服务、财务、报表和业务中心管理使用后端接口；营销活动、优惠券、加盟店列表、监理与培训记录是少量演示数据。工作台地图用 ECharts 和马来西亚州级 GeoJSON，地图独占一行，支持滚轮缩放、拖拽平移、缩放按钮和指标切换。

首次运行种子脚本创建 `admin` 时设置 `SEED_ADMIN_PASSWORD`，长度 12 至 64 位且不超过 72 字节。初始化后请移除该变量。其他种子账号由管理员在后台设置密码。重复运行种子脚本保留已有账号和密码。升级旧部署时请先轮换所有曾使用演示密码的账号，业务中心重置后首登需改密。

业务中心账号必须绑定中心。后端同时核对订单的城市和业务中心 ID，同城的不同中心不能互相查看或操作订单。服务和可派单师傅仍按中心城市筛选。仅管理员可在“用户管理”创建或调整业务中心账号的归属。

## 升级与运营

- 上线前执行 `npx prisma migrate deploy`，持久化并备份 `private_credentials` 卷。历史证件图片仍兼容读取，新图片保存在私有目录。
- 双端生产构建需设置 `EXPO_PUBLIC_API_URL`，使用以 `/api` 结尾的 HTTPS 地址，支持域名或 IP。发布 Android 版本只需填写版本号、HTTPS 安装包直链和更新说明。为兼容已安装的旧客户端，后台会自动尝试从本站或 HomFix 下载服务器的 `/uploads/apk/` 目录读取安装包并计算 SHA-256，无需手动填写。
- 手动抢单按技师登记城市和技能匹配，不限制实时位置和距离。启用自动派单后，优先派给同城技能匹配、能计算距离且离服务地址最近的合格技师。无法计算距离时按评分从高到低派单。
- 上门打卡和售后返工需至少一张现场照片，无需开启定位、共享位置或申请报备。旧版客户端提交的有效定位可随照片保存，定位缺失或不准确不影响打卡。
- 每门课程的考试间隔至少 10 分钟，每天最多 3 次，按马来西亚时间计算。选修技能通过实操审核后生效。

## 本地运行

前置条件：Node.js 20+、PostgreSQL 16。复制示例环境变量并设置数据库连接。分别运行两次 `openssl rand -hex 32`，将结果填入 `JWT_SECRET` 与 `WORKER_PAYOUT_ENCRYPTION_SECRET`。请妥善保存独立的银行卡加密密钥。旧部署若使用 JWT 密钥作为银行卡加密密钥，切换前需保留原始密钥并安排历史账户数据重新加密。应用迁移后，旧令牌需重新登录。

```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate dev
npx prisma db seed
npm run start:dev
```

另开终端：

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

前端地址 `http://localhost:5173`，后端 API `http://localhost:3000/api`。Vite 将 `/api` 代理到后端；后端也开启 CORS。测试类型检查：在两侧目录分别执行 `npx tsc -b`（前端）和 `npx tsc --noEmit -p tsconfig.json`（后端）。

## Docker Compose

```bash
cp .env.example .env
# 分别设置 JWT_SECRET、WORKER_PAYOUT_ENCRYPTION_SECRET 和 POSTGRES_PASSWORD
docker compose up -d --build
```

前端默认 `http://localhost:8080`，Nginx 将 `/api` 反向代理到后端。后端容器启动时执行 `prisma migrate deploy`，`SEED_ON_START=true` 时写入演示数据。生产环境关闭种子数据，并避免对公网暴露数据库端口。Docker 构建需在 Docker daemon 可用的环境中验证。

## 主要 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 公开健康检查 |
| POST | `/api/auth/login` | 用户名密码登录，返回 JWT 和所属业务中心 |
| GET | `/api/auth/profile` | 当前用户与角色 |
| GET | `/api/dashboard/stats`、`/regions`、`/trend`、`/todo`、`/history` | 管理后台经营数据 |
| GET | `/api/orders`、`/summary`、`/:id` | 订单与状态统计 |
| PATCH | `/api/orders/:id/assign`、`/:id/status` | 派单和取消订单 |
| GET | `/api/services`、`/categories`、`/areas` | 服务项目、分类统计、服务区域 |
| GET | `/api/business-centers` | 业务中心列表（管理员 / 经理） |
| GET | `/api/business-centers/overview` | 当前业务中心经营概览 |
| PATCH | `/api/business-centers/:id` | 管理员调整营业状态和管理费比例（百分数） |
| GET | `/api/technicians`、`/available` | 师傅列表 / 可派单师傅 |
| GET | `/api/finance/*`、`/reports/*`、`/users/*` | 财务、报表、用户管理 |

上表中除健康检查和登录外均要求 Bearer JWT。后台接口同时校验角色和菜单，详见[模块与权限](docs/api/README.md#业务中心与管理模块)。错误响应包含 `statusCode`、`error`、`message`、`path`、`timestamp` 和可选的 `code`。种子数据包含 4 个业务中心、8 项服务、12 名师傅、40 笔订单、60 条线索、约 32 笔收款与 7 天快照。
## 登录和注册短信验证码

- 仅限本地调试时显式设置 `ALLOW_DEMO_OTP=true` 和 `NODE_ENV=development` 或 `test`，同时限制 `CORS_ORIGINS` 为本机回环域名。通过回环地址发送请求后，响应中的 `demoCode` 为随机六位数。
- 直连时默认忽略转发头。Compose 中 `TRUST_PROXY_HOPS=1` 对应内网 Nginx，其他部署请设置实际可信代理层数，并限制后端端口仅允许可信代理访问。
- 限流计数由 PostgreSQL 共享。验证码同 IP 每分钟 10 次、每天 100 次，同设备每天 20 次，同号码每天 10 次。登录连续失败 5 次后按账号和 IP 指数退避。AI 和语音识别按用户分别限制每分钟 10 次、每天 100 次。
- 线上后端使用 `NODE_ENV=production`。在运行中的后端服务配置 `ALI_ACCESS_KEY_ID`、`ALI_ACCESS_KEY_SECRET`、`ALI_SIGN_NAME` 和 `ALI_TEMPLATE_CODE`，重建后端容器后生效。阿里云短信模板的验证码变量应为 `${code}`。
- App 连接本地后端时，将 `.env.local` 中的 `EXPO_PUBLIC_API_URL` 指向本地 `/api`，重启 Expo。线上 App 指向线上 `/api`。
