# Homfix · 用户端 App（React Native + Expo）

[全端 API 接入指南](../web-server/docs/api/README.md) · [用户端接口](../web-server/docs/api/README.md#用户端接口) · [移动端共用接口](../web-server/docs/api/README.md#移动端共用接口)

Homfix 用户端移动应用的前端工程。后端为已有的 NestJS 服务（`../web-server/backend`），本仓库只包含 App 端代码，默认运行在 **Mock 模式**，无需后端即可完整体验全部界面。

- 框架：Expo SDK 58 · React Native 0.88 · TypeScript strict
- 路由：Expo Router（文件路由 + `Stack.Protected` 路由守卫）
- 状态：React Query（服务端状态）+ Zustand（登录态、偏好、Toast）
- 样式：NativeWind 4（Tailwind 语法）+ React Native Paper 5（交互组件）
- 存储：SecureStore（JWT）+ AsyncStorage（偏好设置）
- 原生能力：expo-notifications、expo-location、expo-image-picker、expo-linear-gradient

---

## 一、快速开始

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
npx expo start
```

启动后终端会给出二维码和快捷键：

| 目标 | 操作 |
| --- | --- |
| Android 真机 | Expo Go 扫码，或终端按 `a` |
| iOS 真机 | 相机扫码（需与电脑同一 Wi-Fi） |
| Android 模拟器 | 先启动 AVD，再按 `a` |
| iOS 模拟器（仅 macOS） | 按 `i` |
| Web（快速看样式） | 按 `w` |

### 同时预览 iOS + Android

同一个 dev server 可以同时服务两台设备：终端按 `a` 装到 Android，再让 iOS 设备扫码（或按 `i`）。Fast Refresh 会同时作用到两端。

没有 iOS 真机 / 不在 macOS 上时，用 **Expo Go 扫码** 或 **远程模拟器** 验证 iOS：

```bash
# 云端构建可安装的 dev 客户端（Expo Go 无法覆盖推送等原生模块）
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile development --platform ios --simulator
```

### Expo Go vs Development Build

| 能力 | Expo Go | Development Build |
| --- | --- | --- |
| 全部页面、Mock 数据、定位、相册、外链导航 | ✅ | ✅ |
| 远程推送（`getExpoPushTokenAsync`） | Android 不支持 / iOS 有限 | ✅ |
| 自定义通知图标、启动图、权限文案 | 使用 Expo Go 自身 | ✅ |

因此：**日常调 UI 用 Expo Go 足够；验证推送与权限文案请用 dev build。**

---

## 二、环境变量

`.env`（由 `.env.example` 复制）：

```bash
EXPO_PUBLIC_API_URL=http://localhost:3000/api   # NestJS 的全局前缀是 /api
EXPO_PUBLIC_USE_MOCK=true                        # false 时走真实后端
EXPO_PUBLIC_SUPPORT_PHONE=+60388889999
EXPO_PUBLIC_SUPPORT_WHATSAPP=60388889999
EXPO_PUBLIC_SUPPORT_EMAIL=care@homfix.my
```

BaseURL 选择规则（`src/lib/api/client.ts`）：

- 未配置 `EXPO_PUBLIC_API_URL` 时：Android 模拟器 `http://10.0.2.2:3000/api`，其余 `http://localhost:3000/api`
- 真机调试请改成电脑的局域网 IP，例如 `http://192.168.1.20:3000/api`
- 修改 `.env` 后需要重启 dev server（`npm run start:clear`）

---

## 三、Mock 方案

`src/mocks/` 下是完整的本地数据 + 接口桩，基于 `axios-mock-adapter` 挂在同一个 axios 实例上，所以**页面代码完全不知道数据来自 mock 还是后端**。

```
src/mocks/
├─ setup.ts              # 路由注册、延迟 320ms、订单状态机
└─ data/
   ├─ services.json      # 28 个服务（维修 / 局改 / 保洁 / 搬家 / 免费检测 / 中心专属）
   ├─ categories.json    # 6 个分类
   ├─ home.json          # 首页 hero + 楼层配置
   ├─ orders.json        # 7 个订单，覆盖报价/图纸/材料/施工/验收/售后
   ├─ coupons.json       # 可用 / 已用 / 过期
   ├─ contracts.json     # 电子合同
   ├─ houses.json        # 房屋地址
   ├─ footprints.json    # 浏览足迹
   ├─ notifications.json # 消息中心
   ├─ centers.json       # 业务中心（带经纬度，可导航）
   └─ cases.json / reviews.json / favorites.json / user.json
```

已实现的 Mock 接口：

```
POST /auth/otp/send         POST /auth/login           POST /auth/register
GET  /auth/profile          PATCH /profile
GET  /home  /categories  /centers  /centers/:id  /services  /services/:id
GET  /services/:id/reviews  /cases  /cases/:id
GET  /orders?filter=        GET /orders/:id           POST /orders
POST /orders/:id/actions    （confirm_design / pay / approve_quote / decline_repair /
                              confirm_material / approve_addition / reject_addition /
                              accept_work / request_after_sale / reschedule）
POST /orders/:id/review
GET  /contracts  /contracts/:id  /houses  /favorites  /footprints  /coupons  /notifications
POST /favorites/:id/toggle   /houses  /houses/:id/default  /notifications/read-all
```

演示账号：

- 手机号：任意有效号码（如 `+60 12 345 6789`）
- 验证码：`123456`
- 邮箱模式：任意邮箱 + 任意 ≥6 位密码

数据一致性可用 `npm run audit:mocks` 自检（图标名、跨表引用、i18n key 是否齐全）。

切换真实后端：`.env` 里把 `EXPO_PUBLIC_USE_MOCK=false`，并保证后端已启动。真实接口的返回结构需要与 `src/types/index.ts` 对齐；如果 NestJS 现有字段不同（例如用户端订单接口尚未实现），在此 layer 做一次适配即可，页面不需要改。

---

## 四、登录与鉴权

```
src/stores/auth.ts        # Zustand：status / user / signIn / signOut / hydrate
src/lib/storage/secure-store.ts  # SecureStore 读写（web 降级 AsyncStorage）
src/lib/api/client.ts     # 请求拦截注入 Bearer Token，401 自动登出
src/app/_layout.tsx       # Stack.Protected 路由守卫
```

流程：

1. 启动 → `hydrate()` 读取 SecureStore 中的 token → `GET /auth/profile`
2. 无 token 或 401 → `unauthenticated` → 守卫把 `(app)` 组整体拦截，落到 `/login`
3. 登录成功 → token 写入 SecureStore → `authenticated` → 进入 `(app)`
4. 任意请求返回 401（非 `/auth/*`）→ 清 token + 清 React Query 缓存 + 回到登录页
5. 退出登录 → 同上，并清空查询缓存

Token 只存在于 SecureStore；`status` 与 `user` 只放在内存（不持久化用户资料，避免过期数据）。

---

## 五、页面与原型对应

`HomfixUserApp.html` 的页面 → 本工程路由：

| 原型 | 路由 |
| --- | --- |
| 登录 / 注册 | `/(auth)/login`、`/(auth)/register` |
| 首页（分类、早鸟券、楼层、案例） | `/(app)/(tabs)` |
| 分类（原型左栏 → 改为顶部横向筛选 + 双列网格） | `/(app)/(tabs)/category` |
| 订单列表（全部/待办/待付/服务中/售后） | `/(app)/(tabs)/orders` |
| 订单详情（报价、图纸、材料、增项、付款、合同、照片墙、动态、评价） | `/(app)/order/[id]` |
| 服务详情 | `/(app)/service/[id]` |
| 预约（地址、日期、时段、联系人、照片、加急、优惠券、费用） | `/(app)/booking/[serviceId]` |
| 我的 | `/(app)/(tabs)/profile` |
| 房屋 / 收藏 / 足迹 / 优惠券 / 合同 | `/(app)/houses`、`favorites`、`footprints`、`coupons`、`contracts` |
| 设置 / 消息 / 客服 / 业务中心 / 案例 | `/(app)/settings`、`notifications`、`support`、`center`、`case/[id]` |
| 搜索 | `/(app)/search` |

`HomfixServiceApp.html` 是**服务者端**（技师/设计师角色），业务角色与用户端差异很大（抢单、打卡、报价单、勘测、学习/考试、证件）。建议单独建一个 `service-app` 工程复用本仓库的 `lib/`、`components/ui/`、`i18n`、`api` 封装，而不是在同一 App 内做角色切换。需要我接着搭服务者端骨架时可以沿用同一套基座。

---

## 六、设计规范落地

- 品牌色：`#007F8E`（主）/ `#1E90FF`（信息）/ `#F5A623`（提醒），页面底色 `#F3F8F9`
- 圆角：卡片 24、输入 14、按钮全圆角；阴影极轻（iOS shadow / Android elevation）
- 字体：系统字体，正文 14/20，标题 17–22，金额 16–24 加粗
- 触控目标 ≥ 44pt；底部安全区统一用 `useSafeAreaInsets`
- 原生感取舍：原型里的左侧竖向分类栏在移动端改为顶部横向 chips（更符合 iOS/Android 习惯），订单详情用横向进度条 + 数字步骤，不用十段文字横排

设计 token 在 `src/constants/theme.ts`，Tailwind 扩展在 `tailwind.config.js`。

---

## 七、i18n

`src/locales/{en,ms,zh}.json`，默认取系统语言，`en → ms → zh` 归一到支持的语言。

- 切换语言：我的 → 设置 → App language（写入 AsyncStorage，重启保留）
- 文案只放 key，不在组件里拼字符串；服务/合同/通知等业务内容本身是 `{en, ms, zh}` 三语结构
- 新增语言：加 `src/locales/xx.json` → 在 `src/lib/i18n/index.ts` 的 `SUPPORTED_LOCALES` 与 `resources` 注册
- 三条语言包 key 数量必须一致，可用 `npm run audit:mocks` 校验

---

## 八、原生能力

### 地图 / 导航

`src/lib/navigation/maps.ts`

```ts
import { openInMaps, openGoogleMaps, openWaze, mapAppsForPlatform } from '@/lib/navigation/maps';

await openInMaps({ latitude: 3.1466, longitude: 101.71, label: 'KL Central' }); // 默认 Google
await openWaze(target);
```

- iOS：先 `canOpenURL` 探测 scheme（`LSApplicationQueriesSchemes` 已在 `app.json` 声明：`comgooglemaps`、`waze`、`whatsapp`），失败回落网页版
- Android：直接打开 `google.navigation:` / `waze://` intent，失败回落网页版
- 已在「业务中心」「房屋地址」接入；后续技师联系、上门导航可直接复用

### 推送

`src/lib/device/notifications.ts`

- `configureNotificationHandler()` 已在根布局注册（前台也展示横幅）
- `requestNotificationPermission()` + `registerForPushToken()`：Android 会先建 `orders` channel（Android 13+ 权限弹窗的前提）
- 通知点击跳转：约定 `data.url`（如 `/order/HMF-2026-1001`），根布局监听后 `router.push`
- 需要 EAS projectId 与真机构建才会返回 token

### 定位

`src/lib/device/location.ts`

- `requestForegroundPermission()` / `getCurrentCoordinates()`（先取 last known，再取当前）
- `findNearestCenter()`：Haversine 计算最近业务中心
- 权限被拒时统一引导 `openSystemSettings()`

### 权限声明

`app.json` 已分别配置：

- iOS `infoPlist`：定位、相册、相机、跟踪说明
- Android `permissions`：`ACCESS_COARSE/FINE_LOCATION`、`POST_NOTIFICATIONS`、`CAMERA`、`READ_MEDIA_IMAGES`、`VIBRATE`、`RECEIVE_BOOT_COMPLETED`
- 插件：`expo-notifications`（图标/颜色）、`expo-location`、`expo-image-picker`、`expo-secure-store`、`expo-localization`

---

## 九、目录结构

```
src/
├─ app/                     # 路由（只放页面）
│  ├─ _layout.tsx           # Provider、启动屏、鉴权守卫、通知监听
│  ├─ (auth)/               # 登录、注册
│  └─ (app)/
│     ├─ (tabs)/            # 首页 / 分类 / 订单 / 我的
│     ├─ order/[id].tsx     # 订单详情
│     ├─ service/[id].tsx   # 服务详情
│     ├─ booking/[serviceId].tsx
│     └─ houses|favorites|footprints|coupons|contracts|settings|...
├─ components/
│  ├─ ui/                   # AppText/AppButton/Card/Badge/BottomSheet/Stepper...
│  ├─ home/ order/ booking/ # 页面级复合组件
│  └─ service-card|order-card|coupon-card
├─ hooks/queries/           # React Query 封装（catalog / orders / user）
├─ lib/
│  ├─ api/                  # axios 实例 + 各领域接口
│  ├─ device/               # 定位、推送
│  ├─ navigation/maps.ts    # Google Maps / Waze / Apple Maps
│  ├─ storage/              # SecureStore
│  ├─ i18n/                 # i18next
│  ├─ format.ts             # 金额、日期、时段
│  ├─ orders.ts             # 订单状态机（标签/色彩/阶段）
│  └─ routes.ts             # 类型安全的路由构造器
├─ mocks/                   # 本地数据与接口桩
├─ stores/                  # auth / preferences / toast
├─ types/                   # 领域模型
└─ constants/theme.ts       # 设计 token + Paper 主题
```

---

## 十、校验命令

```bash
npm run typecheck      # tsc --noEmit
npm run lint           # expo lint（0 error）
npm run audit:mocks    # mock 引用 / 图标 / i18n key 自检
npm run export:check   # 打 iOS + Android bundle，验证可编译
```

本次交付时四项均已通过（`export:check` 产出 iOS/Android Hermes 字节码）。

---

## 十一、已知限制 / 下一步

1. 真实后端的**用户端接口**尚未在 NestJS 中定义（现有 `/auth/login` 为 `username/password`）。切换 `EXPO_PUBLIC_USE_MOCK=false` 前需新增：用户端订单、优惠券、合同、消息等接口，或在 `src/lib/api/*` 做字段适配。
2. 主材品牌库选型、支付渠道（FPX / GrabPay / 卡）目前只留了交互入口，未接 SDK。
3. 合同 PDF、照片墙真实图片、案例图片为占位图标，接入 OSS/CDN 后替换即可。
4. 服务者端 App 建议另建工程（见第五节）。
