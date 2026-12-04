# Homfix 后台

马来西亚家居维修服务平台脚手架。时间按 `Asia/Kuala_Lumpur`，金额按 RM 展示。

| 层 | 技术栈 |
| --- | --- |
| 前端 | React 18、TypeScript、Vite 5、Ant Design 5、React Router v6、Zustand、React Query、Axios、ECharts |
| 后端 | NestJS 11、TypeScript、Prisma 6、PostgreSQL 16、JWT + RBAC |
| 部署 | Docker Compose、Nginx |

## 页面与角色

管理后台一级菜单：工作台、订单管理、分类管理、服务管理、营销中心、审核中心、加盟店管理、人员资源池、财务中心、监理中心、培训与认证、系统管理。业务中心账号登录后仅看到首页、订单管理、服务管理。

管理后台的分类、订单、服务、财务、报表和业务中心管理使用后端接口；营销活动、优惠券、加盟店列表、监理与培训记录是少量演示数据。工作台地图用 ECharts 和马来西亚州级 GeoJSON，地图独占一行，支持滚轮缩放、拖拽平移、缩放按钮和指标切换。

| 用户名 | 密码 | 角色 |
| --- | --- | --- |
| `admin` | `admin123` | 超级管理员 |
| `manager` | `manager123` | 运营经理 |
| `finance` | `finance123` | 财务 |
| `staff` | `staff123` | 客服 |
| `penang` | `penang123` | 槟城业务中心 |
| `kl` | `kl123456` | 吉隆坡业务中心 |

业务中心账号必须绑定中心，订单、服务和可派单师傅按中心城市从后端限制。管理后台与业务中心端路由也按角色隔离，越权访问显示 403。仅管理员可在“用户管理”创建或调整业务中心账号的归属。

## 本地运行

前置条件：Node.js 20+、PostgreSQL 16。复制示例环境变量并设置自己的数据库连接和 JWT 密钥。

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
# 修改 JWT_SECRET 和 POSTGRES_PASSWORD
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
| PATCH | `/api/orders/:id/assign`、`/:id/status` | 派单和状态流转 |
| GET | `/api/services`、`/categories`、`/areas` | 服务项目、分类统计、服务区域 |
| GET | `/api/business-centers` | 业务中心列表（管理员 / 经理） |
| GET | `/api/business-centers/overview` | 当前业务中心经营概览 |
| PATCH | `/api/business-centers/:id` | 管理员调整营业状态和管理费比例（百分数） |
| GET | `/api/technicians`、`/available` | 师傅列表 / 可派单师傅 |
| GET | `/api/finance/*`、`/reports/*`、`/users/*` | 财务、报表、用户管理 |

除健康检查和登录外，所有接口要求 Bearer JWT。`@Roles()` 声明接口可访问的角色，错误统一返回 `{ statusCode, error, message, path, timestamp }`。种子数据包含 4 个业务中心、8 项服务、12 名师傅、40 笔订单、60 条线索、约 32 笔收款与 7 天快照。
## 登录和注册短信验证码

- 本地后端运行 `npm run start:dev` 时，获取验证码后使用 `123456`。本地 Docker Compose 测试可设置 `HOMFIX_NODE_ENV=development`，并连接测试库。
- 线上后端使用 `NODE_ENV=production`。在运行中的后端服务配置 `ALI_ACCESS_KEY_ID`、`ALI_ACCESS_KEY_SECRET`、`ALI_SIGN_NAME` 和 `ALI_TEMPLATE_CODE`，重建后端容器后生效。阿里云短信模板的验证码变量应为 `${code}`。
- App 连接本地后端时，将 `.env.local` 中的 `EXPO_PUBLIC_API_URL` 指向本地 `/api`，重启 Expo。线上 App 指向线上 `/api`。
