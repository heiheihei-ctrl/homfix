# Homfix 全端 API 接口文档

本版依据 2026-12-16 工作区的 NestJS 路由、业务校验和客户端调用整理。共 **174 个 HTTP 操作**，按请求方法和路径去重。共用接口只计一次，动态模块和订单动作分别展开说明。

## 目录

[地址与鉴权](#地址与鉴权) · [快速联调](#快速联调) · [跨端联调顺序](#跨端联调顺序) · [响应、分页与错误](#响应分页与错误)

**[下载或导入 OpenAPI 3.0.3](openapi.json)** · [字段字典](#字段字典) · [订单与工单动作](#订单与工单动作) · [业务中心及模块权限](#业务中心与管理模块)

| 调用方 | 数量 | 查阅入口 |
| --- | ---: | --- |
| [两个 App 共用](#移动端共用接口) | 14 | [验证码与找回](#验证码与找回) · [换绑邮箱](#换绑邮箱) · [换绑手机](#换绑手机) · [版本与设备](#版本与设备) |
| [用户端](#用户端接口) | 41 | [登录与资料](#登录与资料) · [服务与报价](#服务与报价) · [订单与评价](#订单与评价) · [消息](#消息) |
| [技师端（含设计师）](#技师端接口) | 39 | [工作台](#会话与工作台) · [抢单](#派单与抢单) · [工单](#工单与材料) · [收入与提现](#信用与资金) · [考试](#学习与考试) |
| [管理后台与业务中心](#管理后台与业务中心接口) | 77 | [后台接口清单](#管理后台与业务中心接口) · [业务中心可用接口](#业务中心) · [23 个运营模块](#动态模块) |
| [公共服务及支付渠道](#公共与支付接口) | 3 | 健康检查、收银台返回页、支付和退款通知 |

参数名后的 `?` 表示可省略，`[]` 表示数组，— 表示无需额外参数。点击模型名可跳转到本文末尾的字段字典。

## 地址与鉴权

表中使用完整路径。本地服务根地址为 `http://localhost:3000`。将 [openapi.json](openapi.json) 导入 Apifox、Postman 或 Swagger Editor 时，服务器地址只填协议、主机和端口。调用真实环境时替换为部署域名。

| 客户端 | 项目配置 | 登录接口 | 登录结果 |
| --- | --- | --- | --- |
| 用户 App | `EXPO_PUBLIC_API_URL` 以 `/api` 结尾 | `POST /api/mobile/auth/login` | `accessToken`、`user` |
| 服务人员 App | 同上 | `POST /api/mobile/auth/worker-login` | `accessToken`、`worker` |
| 管理后台和业务中心 | `VITE_API_BASE_URL` 默认 `/api` | `POST /api/auth/login` | `accessToken`、`tokenType`、`expiresIn`、`user` |

- 受保护接口发送 `Authorization: Bearer <accessToken>`。三个登录入口签发的令牌按身份使用。移动端令牌有效期 1 天，后台由 `JWT_EXPIRES_IN` 控制，默认 1 天。会话失效后重新登录。
- 两个 App 的请求封装会追加 `/mobile`。版本检查直接访问 `/api/app-releases/{app}/{platform}/latest`。联调时关闭 `EXPO_PUBLIC_USE_MOCK`，真机使用可访问的主机地址。
- 一般请求体使用 `Content-Type: application/json`，服务端 JSON 上限 20 MiB，各上传接口另有限制。图片 Data URL 形如 `data:image/jpeg;base64,...`，诊断接口单独传纯 Base64 和 MIME。相对资源路径 `/uploads/...` 直接拼接服务根地址。
- 后台使用 DTO 校验的接口会拒绝未声明字段。时间建议使用带时区的 ISO 8601 字符串，营业日按马来西亚时间计算。业务金额通常为 RM 主单位，提现至多两位小数。

## 快速联调

以下使用 PowerShell。示例不包含真实凭证，手机号、验证码、账号和业务 ID 均需使用对应测试环境的值。

### 用户 App

```powershell
$origin = 'http://localhost:3000'
$mobile = "$origin/api/mobile"
Invoke-RestMethod "$origin/api/health"
$phone = Read-Host '测试手机号（含国家码）'
$device = @{ 'X-Device-Id' = 'homfix-local-test' }
Invoke-RestMethod "$mobile/auth/otp/send" -Method Post -Headers $device -ContentType 'application/json' -Body (@{ phone = $phone } | ConvertTo-Json)
$otp = Read-Host '六位验证码'
$login = @{ mode = 'phone'; phone = $phone; code = $otp } | ConvertTo-Json
$customer = Invoke-RestMethod "$mobile/auth/login" -Method Post -ContentType 'application/json' -Body $login
$customerHeaders = @{ Authorization = "Bearer $($customer.accessToken)" }
Invoke-RestMethod "$mobile/services" -Headers $customerHeaders
Invoke-RestMethod "$mobile/houses" -Headers $customerHeaders
```

从服务和地址列表分别取 `items[].id`，提交 `POST /api/mobile/orders`。预约时间需在未来，服务必须覆盖所选地址。

```json
{
  "serviceId": "12",
  "houseId": "house-example",
  "scheduledAt": "2030-05-01T09:00:00+08:00",
  "contactName": "示例用户",
  "contactPhone": "+60120000000",
  "urgent": false
}
```

成功返回 [CustomerOrder](#customerorder)。支付时向 `POST /api/mobile/orders/{id}/actions` 提交 `{"action":"pay","payload":{"returnToApp":true}}`，打开返回的 `checkoutUrl`。从收银台返回后重新读取订单，以服务端支付记录为准。渠道通知单独走 `POST /order/api/v1/payment/callback`。

### 服务人员 App

用服务人员手机号重新申请验证码。不要复用用户端已消费的验证码。登录后查询工单，取列表返回的 `id` 调用工单动作。

```powershell
$mobile = 'http://localhost:3000/api/mobile'
$phone = Read-Host '服务人员手机号'
Invoke-RestMethod "$mobile/auth/otp/send" -Method Post -Headers @{ 'X-Device-Id' = 'homfix-worker-test' } -ContentType 'application/json' -Body (@{ phone = $phone } | ConvertTo-Json)
$login = @{ phone = $phone; code = (Read-Host '六位验证码') } | ConvertTo-Json
$worker = Invoke-RestMethod "$mobile/auth/worker-login" -Method Post -ContentType 'application/json' -Body $login
$workerHeaders = @{ Authorization = "Bearer $($worker.accessToken)" }
Invoke-RestMethod "$mobile/worker/tasks?role=tech&status=todo" -Headers $workerHeaders
```

### 管理后台和业务中心

```powershell
$api = 'http://localhost:3000/api'
$credential = Get-Credential
$login = @{ username = $credential.UserName; password = $credential.GetNetworkCredential().Password } | ConvertTo-Json
$session = Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -Body $login
$headers = @{ Authorization = "Bearer $($session.accessToken)" }
Invoke-RestMethod "$api/auth/profile" -Headers $headers
Invoke-RestMethod "$api/orders?page=1&pageSize=10&status=PENDING" -Headers $headers
```

业务中心账号重置密码后若收到 `password_change_required`，用原登录体增加 `newPassword` 再次登录。新密码须不同于旧密码，8–64 字符且不超过 72 字节。

## 跨端联调顺序

同一笔业务在三个端的标识不同。普通订单可通过后台的 `orderNo` 与用户端 `id`、服务人员端 `orderId` 关联。后台操作用数字主键 `id`，工单操作用服务人员端返回的字符串 `id`。历史勘测、售后和返工记录可能使用带前缀的 ID，不要自行转换。

| 阶段 | 调用顺序和关键字段 |
| --- | --- |
| 预约与派单 | 用户下单 → 后台查待派订单 → GET `/api/technicians/available` → PATCH `/api/orders/{id}/assign`。普通派单传 `{"technicianId":12}`，局改施工可传 `technicianIds` |
| 维修勘测 | 服务人员按[工单动作](#工单动作)提交 accept → checkin → verify → detect → quote。需要材料时提交 select-materials，再用最新草稿版本提交 submit-survey-quote |
| 报价与履约 | 用户通过[订单动作](#订单动作)确认报价或拒绝维修。根据最新订单的付款节点、签约及材料状态继续。施工人员提交日志、增项和完工照片，用户逐项验收或驳回 |
| 售后 | 用户提交 request_after_sale → 后台或中心处理 after-sales → 返工时用户提交 schedule_after_sale → 服务人员打卡、完工 → 用户确认解决 |
| 结算 | 服务人员查询 earnings 和 payout-account，提交 withdrawals。财务或管理员通过专用审核接口处理。后台结算和提现审核各有独立接口 |

## 响应、分页与错误

成功时直接读取响应体。移动端由通配路由处理，正常成功为 200。后台新建一般为 201，具体以各表标注为准。撤下版本成功为 204，响应体为空。部分可空查询也可能返回空响应体。

| 类型 | 请求参数 | 空列表响应示例 |
| --- | --- | --- |
| 后台分页 | `page` 从 1 开始，`pageSize` 默认 10、最大 100，`keyword` 最长 64 字符 | `{"list":[],"total":0,"page":1,"pageSize":10}` |
| 移动端集合、运营模块 | 仅使用各接口列明的筛选条件 | `{"items":[],"total":0}` |
| 数组型结果 | 例如用户端分类、服务中心、服务评价 | `[]` |

业务异常由 [ApiExceptionFilter](../../backend/src/common/filters/api-exception.filter.ts) 返回。优先按 HTTP 状态和可选 `code` 处理，`message` 可能为字符串或字符串数组。

```json
{
  "statusCode": 400,
  "error": "BAD_REQUEST",
  "message": "Add a service address first.",
  "code": "booking_address_required",
  "path": "/api/mobile/orders",
  "timestamp": "2026-12-16T02:00:00.000Z"
}
```

| HTTP | 常见原因与处理 |
| --- | --- |
| 400 | 校验失败。下单检查 `booking_address_required`、`booking_address_outside_coverage`、`booking_future_appointment_required`、`booking_contact_required`。换绑检查 `otp_invalid`、`otp_expired`、`phone_proof_expired` |
| 401 | 登录凭证、验证码、会话或渠道签名无效。按调用方重新验证 |
| 403 | 账号类型、角色、菜单或数据范围不匹配 |
| 404 | 路径或资源不存在，或当前账号无法查看 |
| 409 | 业务状态或版本已变化，重新读取详情。重复打卡也会返回此状态 |
| 429 | 请求过于频繁，如 `rate_limited`。延迟重试 |
| 500、502、503 | 后端异常、上游响应异常或依赖服务不可用。涉及下单、支付、提现时先核对已有记录 |

短信验证码有效期 5 分钟，发送间隔 60 秒。发送接口按 IP 每分钟 10 次、每天 100 次，设备每天 20 次，目标每天 10 次。建议发送稳定的 `X-Device-Id`。诊断与语音按账号分别限制每分钟 10 次、每天 100 次。单门课程考试间隔至少 10 分钟，每天最多 3 次。

## 移动端共用接口

[返回目录](#目录) · [字段字典](#字段字典)

用户 App 和服务人员 App 均可使用。换绑流程按 current/send → current/verify → new/send → new/verify 调用，最后两步携带同一份 proof。邮箱验证前通过 status 检查 canUseEmail。新手机号须为 +60 开头的马来西亚手机号。

[版本与设备](#版本与设备) · [验证码与找回](#验证码与找回) · [换绑邮箱](#换绑邮箱) · [换绑手机](#换绑手机)

### 版本与设备

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/app-releases/{app}/{platform}/latest` | **检查更新**<br>公开<br>version 为当前版本，如 1.2.3。没有可用更新时 release 为 null。 | **path** `app` `user` / `worker`，`platform` `android` / `ios`<br>**query** `version` string | 200 { `release` { `app` `user` / `worker`，`platform` `android` / `ios`，`version` string，`url` string，`notes` string，`sha256?` string，`publishedAt` string } 或 null } |
| `PUT /api/mobile/notification-device` | **绑定 Android 推送设备**<br>双端<br>registrationId 放在 JSON 请求体。 | **body** { `registrationId` string } | 200 { `success` bool } |
| `DELETE /api/mobile/notification-device` | **解除 Android 推送绑定**<br>双端<br>registrationId 放在 JSON 请求体。 | **body** { `registrationId` string } | 200 { `success` bool } |

### 验证码与找回

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `POST /api/mobile/auth/otp/send` | **发送登录或注册验证码**<br>公开<br>验证码有效期 300 秒，重发间隔 60 秒。demoCode 仅限本地演示。 | **header** `X-Device-Id?` string<br>**body** { `phone` string } | 200 { `success` bool，`expiresIn` int，`demoCode?` string } |
| `POST /api/mobile/auth/account-recovery` | **提交账号找回工单**<br>公开<br>返回联系邮箱，等待客服处理。 | **body** { `accountId` string，`phone` string，`email` string，`issue` string ≤1000 字符 } | 200 { `email` string } |

### 换绑邮箱

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/auth/email-change/status` | **检查能否用邮箱验证**<br>双端 | — | 200 { `canUseEmail` bool } |
| `POST /api/mobile/auth/email-change/current/send` | **换绑邮箱，发送原账号验证码**<br>双端 | **header** `X-Device-Id?` string<br>**body** { `method` `phone` / `email` } | 200 { `success` bool，`expiresIn` int，`demoCode?` string } |
| `POST /api/mobile/auth/email-change/current/verify` | **换绑邮箱，验证原账号**<br>双端<br>proof 有效期 15 分钟。 | **body** { `method` `phone` / `email`，`code` string } | 200 { `proof` string } |
| `POST /api/mobile/auth/email-change/new/send` | **发送新邮箱验证码**<br>双端 | **header** `X-Device-Id?` string<br>**body** { `email` string，`proof` string } | 200 { `success` bool，`expiresIn` int，`demoCode?` string } |
| `POST /api/mobile/auth/email-change/new/verify` | **确认新邮箱**<br>双端 | **body** { `email` string，`proof` string，`code` string } | 200 { `email` string } |

### 换绑手机

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `POST /api/mobile/auth/phone-change/current/send` | **换绑手机，发送原账号验证码**<br>双端 | **header** `X-Device-Id?` string<br>**body** { `method` `phone` / `email` } | 200 { `success` bool，`expiresIn` int，`demoCode?` string } |
| `POST /api/mobile/auth/phone-change/current/verify` | **换绑手机，验证原账号**<br>双端<br>proof 有效期 15 分钟。 | **body** { `method` `phone` / `email`，`code` string } | 200 { `proof` string } |
| `POST /api/mobile/auth/phone-change/new/send` | **发送新手机验证码**<br>双端 | **header** `X-Device-Id?` string<br>**body** { `phone` string，`proof` string } | 200 { `success` bool，`expiresIn` int，`demoCode?` string } |
| `POST /api/mobile/auth/phone-change/new/verify` | **确认新手机**<br>双端 | **body** { `phone` string，`proof` string，`code` string } | 200 { `phone` string } |

## 用户端接口

[返回目录](#目录) · [字段字典](#字段字典)

登录、注册前先调用[验证码接口](#移动端共用接口)。订单操作见[订单动作表](#订单动作)。订单路径中的 id 一般为 orderNo，售后列表可能使用 ticket- 前缀的独立 ID，请原样传回。

[登录与资料](#登录与资料) · [服务与报价](#服务与报价) · [诊断与语音](#诊断与语音) · [服务地址](#服务地址) · [订单与评价](#订单与评价) · [收藏与权益](#收藏与权益) · [消息](#消息)

### 登录与资料

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `POST /api/mobile/auth/login` | **用户登录**<br>公开<br>手机号验证码首次登录可自动创建用户。邮箱登录需 mode=email。 | **body** { `mode?` `phone`，`phone` string，`code` string } 或 { `mode` `email`，`email` string，`password` string } | 200 { `accessToken` string，`user` [CustomerUser](#customeruser) } |
| `POST /api/mobile/auth/register` | **注册用户**<br>公开<br>密码至少 8 个字符且不超过 72 字节。 | **body** { `name?` string，`phone` string，`code` string，`password` string ≥8 字符 } | 200 { `accessToken` string，`user` [CustomerUser](#customeruser) } |
| `GET /api/mobile/auth/profile` | **当前登录用户**<br>用户 | — | 200 [CustomerUser](#customeruser) |
| `GET /api/mobile/profile` | **个人资料**<br>用户 | — | 200 [CustomerUser](#customeruser) |
| `PATCH /api/mobile/profile` | **修改个人资料**<br>用户<br>头像用图片 Data URL。手机号和邮箱通过换绑接口更新。 | **body** { `name?` string，`centerId?` string，`gender?` `male` / `female`，`avatar?` string } | 200 [CustomerUser](#customeruser) |

### 服务与报价

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/home` | **首页内容**<br>用户 | — | 200 [CustomerHomeData](#customerhomedata) |
| `GET /api/mobile/categories` | **服务分类**<br>用户 | — | 200 [CustomerCategory](#customercategory)[] |
| `GET /api/mobile/centers` | **服务中心列表**<br>用户 | — | 200 [CustomerServiceCenter](#customerservicecenter)[] |
| `GET /api/mobile/centers/{id}` | **服务中心详情**<br>用户 | **path** `id` string | 200 [CustomerServiceCenter](#customerservicecenter) |
| `GET /api/mobile/cases` | **案例列表**<br>用户 | — | 200 [CustomerCaseStudy](#customercasestudy)[] |
| `GET /api/mobile/cases/{id}` | **案例详情**<br>用户 | **path** `id` string | 200 [CustomerCaseStudy](#customercasestudy) |
| `GET /api/mobile/services` | **搜索服务**<br>用户 | **query** `categoryId?` string，`q?` string | 200 { `items` [CustomerService](#customerservice)[]，`total` int } |
| `GET /api/mobile/services/{id}` | **服务详情**<br>用户<br>读取后会记录浏览足迹。 | **path** `id` string | 200 [CustomerService](#customerservice) |
| `GET /api/mobile/services/{id}/reviews` | **服务评价**<br>用户 | **path** `id` string | 200 [CustomerServiceReview](#customerservicereview)[] |
| `POST /api/mobile/quotes` | **参考报价**<br>用户<br>最终以现场报价为准。 | **body** { `serviceId` string，`urgent?` bool，`city?` string，`spec?` string，`brand?` string，`timeSlot?` string } | 200 { `serviceId` string，`serviceName` [CustomerLocalizedText](#customerlocalizedtext)，`basePrice` number，`items` { `label` [CustomerLocalizedText](#customerlocalizedtext)，`amount` number }[]，`min` number，`max` number，`total` number，`currency` `RM`，`note` [CustomerLocalizedText](#customerlocalizedtext) } |

### 诊断与语音

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `POST /api/mobile/diagnosis` | **图文故障诊断**<br>用户<br>文字和图片至少一项。最多 1 张 JPEG 或 PNG，原图不超过 8 MiB，传纯 Base64。 | **body** { `locale?` `zh` / `zh-TW` / `ms` / `en`，`text?` string ≤2000 字符，`images?` [CustomerPhoto](#customerphoto)[] ≤1 项 } | 200 { `diagnosisId?` string，`diagnosis` [CustomerDiagnosis](#customerdiagnosis) } |
| `POST /api/mobile/diagnosis/transcribe` | **录音转文字**<br>用户<br>解码后最多 3,000,000 字节。 | **body** { `locale?` `zh` / `zh-TW` / `ms` / `en`，`format` `m4a` / `mp3` / `wav` / `aac` / `amr`，`audioBase64` string } | 200 { `text` string } |
| `POST /api/mobile/diagnosis/transcribe/live` | **申请实时语音连接**<br>用户<br>返回带签名的临时 WebSocket URL。 | **body** { `locale?` `zh` / `zh-TW` / `ms` / `en` } | 200 { `url` string } |

### 服务地址

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/houses` | **地址列表**<br>用户 | — | 200 { `items` [CustomerHouse](#customerhouse)[]，`total` int } |
| `GET /api/mobile/houses/suggestions` | **中国地址联想**<br>用户 | **query** `city` string ≤40 字符，`keywords` string ≥2 字符 ≤80 字符 | 200 [CustomerHouseAddressSuggestion](#customerhouseaddresssuggestion)[] |
| `POST /api/mobile/houses` | **新增地址**<br>用户<br>MY 填城市、州和 5 位邮编，CN 填市、省，邮编可空或 6 位。SG 只需补充 6 位邮编。省略国家时城市、州和邮编均必填。 | **body** { `label?` string，`contactName` string，`phone` string，`addressLine` string，`countryCode?` `MY` / `CN` / `SG`，`streetAddress?` string，`unit?` string，`city?` string，`state?` string，`postcode?` string，`isDefault?` bool } | 200 [CustomerHouse](#customerhouse) |
| `PATCH /api/mobile/houses/{id}` | **修改地址**<br>用户<br>校验合并后的地址，坐标由服务端解析。 | **path** `id` string<br>**body** { `label?` string，`contactName?` string，`phone?` string，`addressLine?` string，`countryCode?` `MY` / `CN` / `SG`，`streetAddress?` string，`unit?` string，`city?` string，`state?` string，`postcode?` string，`isDefault?` bool } | 200 [CustomerHouse](#customerhouse) |
| `PATCH /api/mobile/houses/{id}/default` | **设为默认地址**<br>用户 | **path** `id` string | 200 [CustomerHouse](#customerhouse)[] |
| `DELETE /api/mobile/houses/{id}` | **删除地址**<br>用户 | **path** `id` string | 200 { `success` bool } |

### 订单与评价

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/orders` | **订单列表**<br>用户<br>默认 all。售后列表可能返回以 ticket- 开头的 ID。 | **query** `filter?` `completed` / `cancelled` / `after_sale` / `service` / `all` / `todo` / `confirmation` / `pay` | 200 { `items` [CustomerOrder](#customerorder)[]，`total` int } |
| `GET /api/mobile/orders/{id}` | **订单详情**<br>用户 | **path** `id` string | 200 [CustomerOrder](#customerorder) |
| `GET /api/mobile/orders/{id}/arrival` | **查看师傅到达位置**<br>用户<br>未共享或位置过期时 position 可为空。 | **path** `id` string | 200 { `active` bool，`position` { `latitude` number，`longitude` number } 或 null，`destination` { `latitude` number，`longitude` number } 或 null，`updatedAt?` date-time，`remainingMs?` number } |
| `POST /api/mobile/orders` | **预约下单**<br>用户<br>用户端按马来西亚时间提供 00:00–08:00、08:00–16:00、16:00–24:00 三个时段，以 `scheduledAt` 传递时段开始时间。当前时段结束前仍可预约，已结束时段不可选。urgent=true 仅限马来西亚当天，跨日加急返回 400 booking_urgent_today_only。地址须在服务覆盖范围内。优惠券在确认报价时选择。 | **body** { `serviceId` string，`houseId` string，`scheduledAt` date-time，`contactName` string ≤64 字符，`contactPhone` string ≤24 字符，`urgent?` bool，`notes?` string，`photos?` string[] } | 200 [CustomerOrder](#customerorder) |
| `POST /api/mobile/orders/{id}/review` | **提交服务及人员评价**<br>用户<br>完结后仅可评价一次，people 应覆盖 reviewTargets 中的全部人员，评分 1–5 分。 | **path** `id` string<br>**body** [CustomerOrderReviewInput](#customerorderreviewinput) | 200 [CustomerOrder](#customerorder) |
| `POST /api/mobile/orders/{id}/actions` | **执行订单动作**<br>用户<br>按 action 选择 payload。pay 返回收银台链接，其他动作返回订单。 | **path** `id` string<br>**body** [action 和 payload](#订单动作) | 200 [CustomerOrder](#customerorder) 或 { `checkoutUrl` string，`returnUrl?` string } |

### 收藏与权益

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/favorites` | **收藏服务**<br>用户 | — | 200 { `items` [CustomerService](#customerservice)[]，`total` int } |
| `POST /api/mobile/favorites/{serviceId}/toggle` | **切换收藏状态**<br>用户<br>重复请求会再次切换状态。 | **path** `serviceId` string | 200 { `favorited` bool } |
| `GET /api/mobile/footprints` | **按日期分组的浏览足迹**<br>用户 | — | 200 [CustomerFootprintGroup](#customerfootprintgroup)[] |
| `GET /api/mobile/coupons` | **我的优惠券**<br>用户 | **query** `status?` `unused` / `used` / `expired` | 200 { `items` [CustomerCoupon](#customercoupon)[]，`total` int } |
| `POST /api/mobile/coupons/{couponId}/claim` | **领取优惠券**<br>用户<br>每人每种限领一次。 | **path** `couponId` string | 200 [CustomerCoupon](#customercoupon) |
| `GET /api/mobile/contracts` | **合同列表**<br>用户 | — | 200 { `items` [CustomerContract](#customercontract)[]，`total` int } |
| `GET /api/mobile/contracts/{id}` | **合同详情**<br>用户 | **path** `id` string | 200 [CustomerContract](#customercontract) |

### 消息

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/notifications` | **站内消息**<br>用户 | — | 200 { `items` [CustomerAppNotification](#customerappnotification)[]，`total` int } |
| `GET /api/mobile/notifications/unread-count` | **未读数量**<br>用户 | — | 200 { `count` int } |
| `POST /api/mobile/notifications/read-all` | **全部标为已读**<br>用户 | — | 200 { `success` bool } |
| `POST /api/mobile/notifications/{id}/read` | **单条标为已读**<br>用户 | **path** `id` string | 200 { `success` bool } |

## 技师端接口

[返回目录](#目录) · [字段字典](#字段字典)

登录前先调用[验证码接口](#移动端共用接口)。tech 表示技师，designer 表示设计师。角色筛选主要用于工作台、列表和抢单池。资料和收益等接口按登录账号取数。工单动作见[工单动作表](#工单动作)。

[会话与工作台](#会话与工作台) · [派单与抢单](#派单与抢单) · [工单与材料](#工单与材料) · [信用与资金](#信用与资金) · [实名与资质](#实名与资质) · [学习与考试](#学习与考试)

### 会话与工作台

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `POST /api/mobile/auth/worker-login` | **服务人员登录**<br>公开<br>App 使用手机号验证码，服务端也支持邮箱模式。需已有人员账号或匹配可开通的人员资料。 | **body** { `mode?` `phone`，`phone` string，`code` string } 或 { `mode` `email`，`email` string，`password` string } | 200 { `accessToken` string，`worker` [WorkerProfile](#workerprofile) } |
| `GET /api/mobile/auth/worker-session` | **获取服务人员会话**<br>人员<br>返回新 accessToken 和人员资料。 | — | 200 { `accessToken` string，`worker` [WorkerProfile](#workerprofile) } |
| `GET /api/mobile/worker/profile` | **人员资料**<br>人员 | **query** `role?` `tech` / `designer` | 200 [WorkerProfile](#workerprofile) |
| `PATCH /api/mobile/worker/profile` | **修改人员资料**<br>人员<br>响应还包含当前账号资料。 | **query** `role?` `tech` / `designer`<br>**body** { `nickname?` string，`gender?` `male` / `female`，`avatar?` string } | 200 { `nickname?` string，`gender?` string，`avatar?` string } |
| `GET /api/mobile/worker/workboard` | **工作台**<br>人员 | **query** `role?` `tech` / `designer` | 200 [WorkerWorkboardData](#workerworkboarddata) |

### 派单与抢单

手动抢单按技师登记城市和服务技能匹配，不限制实时位置和距离。无法计算距离时 `distanceKm` 返回 `null`，仍可抢单。

自动派单需后台启用并达到等待时间。系统筛选同城、技能匹配且符合接单条件的技师，优先使用最近 2 分钟内上报的位置，按与服务地址的直线距离从近到远派单。距离相同时评分高者优先。无法计算距离的技师排在可计算距离的技师之后，按评分从高到低排列。订单没有坐标时，所有候选人按评分排序。

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `POST /api/mobile/worker/dispatch-location` | **更新派单定位**<br>人员<br>enabled=false 清除已保存的位置。 | **body** { `latitude` number，`longitude` number } 或 { `enabled` `false` } | 200 { `saved` bool } |
| `GET /api/mobile/worker/dispatch-notifications` | **有效自动派单通知**<br>人员 | — | 200 { `code` string，`orderId` string，`body?` JSON }[] |
| `GET /api/mobile/worker/grab` | **抢单池**<br>人员<br>designer 返回空列表。 | **query** `role?` `tech` / `designer` | 200 [WorkerGrabJob](#workergrabjob)[] |
| `GET /api/mobile/worker/grab/{id}` | **抢单详情**<br>人员<br>designer 返回空值。 | **path** `id` string<br>**query** `role?` `tech` / `designer` | 200 [WorkerGrabJobDetail](#workergrabjobdetail) 或 null |
| `POST /api/mobile/worker/grab/{id}/accept` | **抢单**<br>人员 | **path** `id` string | 200 { `task` [WorkerTask](#workertask)，`grabCount` int } |
| `POST /api/mobile/worker/grab/{id}/decline` | **拒绝抢单机会**<br>人员 | **path** `id` string | 200 { `creditScore` number } |

### 工单与材料

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/worker/tasks` | **工单列表**<br>人员 | **query** `role?` `tech` / `designer`，`status?` `todo` / `doing` / `waiting_confirm` / `waiting_payment` / `done` / `rejected` / `unable` / `cancelled` / `after_sale` | 200 { `items` [WorkerTask](#workertask)[]，`total` int } |
| `GET /api/mobile/worker/tasks/{id}` | **工单详情**<br>人员 | **path** `id` string | 200 [WorkerTask](#workertask) |
| `GET /api/mobile/worker/tasks/{id}/addition-catalog` | **增项目录**<br>人员 | **path** `id` string<br>**query** `kind` `service` / `material` | 200 [WorkerAdditionCatalogItem](#workeradditioncatalogitem)[] |
| `GET /api/mobile/worker/tasks/{id}/materials` | **可选材料**<br>人员 | **path** `id` string | 200 [WorkerCatalogMaterial](#workercatalogmaterial)[] |
| `POST /api/mobile/worker/tasks/{id}/arrival` | **共享或停止到达位置**<br>人员<br>停止时传 sharing=false。定位超 15 秒或精度值大于 120 米时可返回 accepted=false。 | **path** `id` string<br>**body** { `sharing` `false` } 或 { `latitude` number，`longitude` number，`accuracy?` number 或 null，`fixAgeMs?` number } | 200 { `sharing` bool，`accepted?` bool } |
| `GET /api/mobile/worker/aux-materials` | **辅材列表**<br>人员<br>当前实现返回空数组。 | — | 200 [WorkerAuxMaterial](#workerauxmaterial)[] |
| `POST /api/mobile/worker/tasks/{id}/actions` | **执行工单动作**<br>人员<br>工单 ID 放在路径中。main-material 已停用。保修返工仅支持 checkin 和 complete。 | **path** `id` string<br>**body** [action 和 payload](#工单动作) | 200 [WorkerTask](#workertask) 或 { `id` string，`status` `rejected` } |

### 信用与资金

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/worker/credit` | **信用分及变动**<br>人员 | — | 200 [WorkerTechnicianCredit](#workertechniciancredit) |
| `GET /api/mobile/worker/earnings` | **收入与提现明细**<br>人员 | **query** `role?` `tech` / `designer` | 200 [WorkerEarningsResult](#workerearningsresult) |
| `GET /api/mobile/worker/payout-account` | **收款账户摘要**<br>人员<br>未绑定时为空。 | — | 200 { `bank` string，`last4` string } 或 null |
| `PUT /api/mobile/worker/payout-account` | **保存收款账户**<br>人员<br>账号去掉空格和短横线后为 8–34 位数字。响应仅显示末四位。 | **body** { `bank` string ≤100 字符，`number` string } | 200 { `bank` string，`last4` string } |
| `GET /api/mobile/worker/withdrawals` | **提现记录**<br>人员 | — | 200 [WorkerWithdrawal](#workerwithdrawal)[] |
| `POST /api/mobile/worker/withdrawals` | **申请提现**<br>人员<br>需绑定收款账户，金额不能超过可提现余额。 | **body** { `amount` number ≥0.01 } | 200 { `id` string，`amount` number，`status` string，`withdrawable` number } |
| `GET /api/mobile/worker/ratings` | **收到的评价**<br>人员 | **query** `role?` `tech` / `designer` | 200 { `items` [WorkerRating](#workerrating)[]，`total` int } |

### 实名与资质

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/worker/real-name` | **读取实名资料**<br>人员 | **query** `role?` `tech` / `designer` | 200 [WorkerRealNameAuth](#workerrealnameauth) |
| `POST /api/mobile/worker/real-name` | **提交实名资料**<br>人员<br>photos 传图片 Data URL 数组。 | **body** [WorkerRealNameSubmission](#workerrealnamesubmission) | 200 [WorkerRealNameAuth](#workerrealnameauth) |
| `GET /api/mobile/worker/insurance` | **读取保险资料**<br>人员 | **query** `role?` `tech` / `designer` | 200 [WorkerInsurance](#workerinsurance) |
| `POST /api/mobile/worker/insurance` | **提交保险资料**<br>人员<br>photos 传图片 Data URL 数组。 | **body** [WorkerInsuranceSubmission](#workerinsurancesubmission) | 200 [WorkerInsurance](#workerinsurance) |
| `GET /api/mobile/worker/certs` | **读取资质证书**<br>人员 | **query** `role?` `tech` / `designer` | 200 { `items` [WorkerCertRecord](#workercertrecord)[]，`total` int } |
| `POST /api/mobile/worker/certs` | **提交资质证书**<br>人员<br>photos 传图片 Data URL 数组。 | **body** [WorkerCertUploadInput](#workercertuploadinput) | 200 [WorkerCertRecord](#workercertrecord) |

### 学习与考试

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/mobile/worker/courses` | **可学课程**<br>人员 | — | 200 { `items` [WorkerCourse](#workercourse)[]，`total` int } |
| `POST /api/mobile/worker/courses/{courseId}/progress` | **记录已看章节**<br>人员<br>章节下标从 0 开始，返回课程进度。 | **path** `courseId` string<br>**body** { `chapterIndex` int ≥0 } | 200 { `id` string，`progress` number，`completed` bool，`watchedChapters` int[] } |
| `GET /api/mobile/worker/learning-exams` | **学习与认证进度**<br>人员 | — | 200 [WorkerLearningExam](#workerlearningexam)[] |
| `GET /api/mobile/worker/exams/{courseId}` | **获取考试题目**<br>人员<br>课程需已完成且配置试题。 | **path** `courseId` string | 200 [WorkerExamQuestion](#workerexamquestion)[] |
| `POST /api/mobile/worker/exams/{courseId}/submit` | **提交理论考试**<br>人员<br>按题目顺序传选项下标，从 0 开始。 | **path** `courseId` string<br>**body** { `answers` int[] } | 200 [WorkerExamResult](#workerexamresult) |
| `GET /api/mobile/worker/cert-centers` | **实操考点及场次**<br>人员 | — | 200 { `centers` [WorkerCertificationCenter](#workercertificationcenter)[]，`sessions` string[]，`sessionOptions` { `id` string，`name` string，`examAt` string，`centerId` string }[] } |
| `GET /api/mobile/worker/cert-applications` | **实操报名记录**<br>人员 | — | 200 { `items` { `courseId` string，`centerId?` string，`status` string，`examAt?` string }[]，`total` int } |
| `POST /api/mobile/worker/cert-applications` | **报名实操考试**<br>人员<br>通过理论考试后，传 sessionId 或 session，优先使用 sessionOptions 中的 id。 | **body** { `courseId` string，`centerId` string，`session?` string，`sessionId?` string，`name?` string，`phone?` string } | 200 { `success` bool，`application` { `courseId` string，`centerId?` string，`status` string，`examAt?` string } } |

## 管理后台与业务中心接口

[返回目录](#目录) · [字段字典](#字段字典)

后台登录包含管理后台和业务中心。权限列显示控制器角色限制，另需满足菜单权限。业务中心可用范围和 23 个动态模块详见[模块与权限](#业务中心与管理模块)。后台订单 id 为数字主键。

[登录与权限](#登录与权限) · [业务中心与工作台](#业务中心与工作台) · [订单与派单](#订单与派单) · [服务与内容](#服务与内容) · [人员与信用](#人员与信用) · [财务与报表](#财务与报表) · [运营与审核](#运营与审核)

### 登录与权限

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/app-users` | **移动账号列表**<br>admin | **query** `kind?` `customer` / `worker`，`page?` int ≥1 默认 1，`pageSize?` int ≥1 ≤100 默认 10，`keyword?` string ≤64 字符 | 200 [PageResultAppUserView](#pageresultappuserview) |
| `PATCH /api/app-users/{id}` | **设置移动账号状态**<br>admin | **path** `id` string<br>**body** [UpdateAppUserDto](#updateappuserdto) | 200 [AppUserView](#appuserview) |
| `DELETE /api/app-users/{id}` | **删除移动账号**<br>admin | **path** `id` string | 200 { `id` string } |
| `POST /api/auth/login` | **后台登录**<br>公开<br>中心账号重置后首登按提示携带 newPassword。 | **body** [LoginDto](#logindto) | 200 [LoginResult](#loginresult) |
| `GET /api/auth/profile` | **当前后台账号**<br>后台登录 | — | 200 [AuthUser](#authuser) |
| `GET /api/role-permissions` | **角色菜单权限**<br>admin / manager / finance / staff / branch | — | 200 [RoleMenus](#rolemenus)[] |
| `PUT /api/role-permissions/{role}` | **保存角色菜单**<br>admin | **path** `role` `admin` / `manager` / `staff` / `finance` / `branch`<br>**body** [UpdateRoleMenusDto](#updaterolemenusdto) | 200 [RoleMenus](#rolemenus) |
| `GET /api/users` | **后台用户列表**<br>admin | **query** `role?` `admin` / `manager` / `finance` / `staff` / `branch`，`page?` int ≥1 默认 1，`pageSize?` int ≥1 ≤100 默认 10，`keyword?` string ≤64 字符 | 200 [PageResultUserView](#pageresultuserview) |
| `GET /api/users/roles` | **角色列表**<br>admin | — | 200 { `role` `admin` / `manager` / `finance` / `staff` / `branch`，`name` string，`description` string，`permissions` string[]，`userCount` number }[] |
| `POST /api/users` | **新建后台用户**<br>admin | **body** [CreateUserDto](#createuserdto) | 201 [UserView](#userview) |
| `PATCH /api/users/{id}` | **修改后台用户**<br>admin | **path** `id` int<br>**body** [UpdateUserDto](#updateuserdto) | 200 [UserView](#userview) |
| `DELETE /api/users/{id}` | **删除后台用户**<br>admin | **path** `id` int | 200 { `id` number } |

### 业务中心与工作台

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/business-centers/overview` | **业务中心概览**<br>admin / manager / branch<br>中心账号按绑定中心取数。 | — | 200 [BusinessCenterOverview](#businesscenteroverview) |
| `GET /api/business-centers` | **业务中心列表**<br>admin / manager | — | 200 [BusinessCenterView](#businesscenterview)[] |
| `POST /api/business-centers` | **新建业务中心**<br>admin | **body** [CreateBusinessCenterDto](#createbusinesscenterdto) | 201 [BusinessCenterView](#businesscenterview) |
| `POST /api/business-centers/{id}/reset-password` | **重置中心密码**<br>admin<br>返回一次性密码，请勿记入客户端日志。 | **path** `id` int | 201 { `username` string，`password` string } |
| `PATCH /api/business-centers/{id}` | **更新业务中心**<br>admin | **path** `id` int<br>**body** [UpdateBusinessCenterDto](#updatebusinesscenterdto) | 200 [BusinessCenterView](#businesscenterview) |
| `GET /api/dashboard/stats` | **经营指标**<br>admin / manager / finance / staff | — | 200 [DashboardStatsDto](#dashboardstatsdto) |
| `GET /api/dashboard/regions` | **地区分布**<br>admin / manager / finance | — | 200 [RegionDistributionDto](#regiondistributiondto)[] |
| `GET /api/dashboard/trend` | **经营趋势**<br>admin / manager / finance / staff | — | 200 [DashboardTrendDto](#dashboardtrenddto)[] |
| `GET /api/dashboard/todo` | **待办统计**<br>admin / manager / finance / staff | — | 200 [DashboardTodoDto](#dashboardtododto) |
| `GET /api/dashboard/history` | **历史快照**<br>admin / manager / finance<br>days 默认 7。 | **query** `days?` string | 200 { `date` string，`totalLeads` number，`newLeads` number，`totalContractAmount` number，`todayReceived` number }[] |

### 订单与派单

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/auto-dispatch` | **读取自动派单配置**<br>admin | — | 200 { `enabled` bool，`waitMinutes` number } |
| `PUT /api/auto-dispatch` | **保存自动派单配置**<br>admin<br>waitMinutes 取 1–1440 的整数。 | **body** { `enabled` bool，`waitMinutes` int ≥1 ≤1440 } | 200 { `enabled` bool，`waitMinutes` number } |
| `GET /api/orders` | **订单列表**<br>后台登录 | **query** `status?` `PENDING` / `PROCESSING` / `COMPLETED` / `CANCELLED`，`city?` string ≤32 字符，`review?` `pending`，`page?` int ≥1 默认 1，`pageSize?` int ≥1 ≤100 默认 10，`keyword?` string ≤64 字符 | 200 [PageResultOrderView](#pageresultorderview) |
| `GET /api/orders/summary` | **订单状态汇总**<br>后台登录 | — | 200 [OrderSummary](#ordersummary) |
| `GET /api/orders/{id}` | **订单详情**<br>后台登录 | **path** `id` int | 200 [OrderView](#orderview) |
| `PATCH /api/orders/{id}/assign` | **派单**<br>admin / manager / staff / branch<br>普通派单传 technicianId 或唯一的 technicianName，仅局改施工支持 technicianIds。 | **path** `id` int<br>**body** [AssignOrderDto](#assignorderdto) | 200 [OrderView](#orderview) |
| `PATCH /api/orders/{id}/reassign` | **改派**<br>admin / manager / branch | **path** `id` int<br>**body** [ReassignOrderDto](#reassignorderdto) | 200 [OrderView](#orderview) |
| `PATCH /api/orders/{id}/checkin-approval` | **旧版打卡报备**<br>admin / manager / staff / branch<br>仅兼容旧版，打卡已无需报备。 | **path** `id` int<br>**body** [WorkerExceptionDto](#workerexceptiondto) | 200 { `expiresAt` string } |
| `PATCH /api/orders/{id}/design` | **上传设计图**<br>admin / manager / staff / branch<br>每次一张 PNG、JPEG 或 WebP 的 Data URL，单张最多 3 MiB，累计最多 8 张。 | **path** `id` int<br>**body** { `dataUrl` string } | 200 [OrderView](#orderview) |
| `PATCH /api/orders/{id}/refund-review` | **审核退款**<br>admin / manager / branch | **path** `id` int<br>**body** [ReviewOrderRefundDto](#revieworderrefunddto) | 200 [OrderView](#orderview) |
| `PATCH /api/orders/{id}/unable-review` | **审核无法施工**<br>admin / manager / branch | **path** `id` int<br>**body** [ReviewOrderRefundDto](#revieworderrefunddto) | 200 [OrderView](#orderview) |
| `PATCH /api/orders/{id}/status` | **取消订单**<br>admin / manager / branch<br>仅支持 CANCELLED。已支付或有待处理款项时请走相应业务流程。 | **path** `id` int<br>**body** [UpdateOrderStatusDto](#updateorderstatusdto) | 200 [OrderView](#orderview) |

### 服务与内容

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/app-categories` | **读取分类**<br>后台登录 | — | 200 { `items` [AppCategory](#appcategory)[] } |
| `POST /api/app-categories/icon` | **上传分类图标**<br>admin / manager<br>PNG、JPEG、WebP 的 Data URL，最多 2 MiB。 | **body** { `dataUrl` string } | 201 { `url` string } |
| `PUT /api/app-categories` | **全量保存分类**<br>admin / manager<br>保留 1–20 个分类。先读回 items 再修改，最多 5 个首页主分类。 | **body** { `items` [AppCategoryInput](#appcategoryinput)[] ≥1 项 ≤20 项 } | 200 { `items` [AppCategory](#appcategory)[] } |
| `GET /api/app-content/{key}` | **读取首页配置**<br>admin / manager<br>仅支持 home_banner。 | **path** `key` `home_banner` | 200 { `key` string，`value` object 或 null } |
| `PUT /api/app-content/{key}` | **保存首页配置**<br>admin / manager<br>仅支持 home_banner，value 为对象。 | **path** `key` `home_banner`<br>**body** { `value` object } | 200 { `key` string，`value` object } |
| `GET /api/app-releases` | **已发布版本**<br>admin | — | 200 { `app` `user` / `worker`，`platform` `android` / `ios`，`version` string，`url` string，`notes` string，`sha256?` string，`publishedAt` string }[] |
| `POST /api/app-releases/{app}/{platform}` | **发布版本**<br>admin<br>版本号须递增，格式为三段数字。Android 只需提供 HTTPS 安装包直链、版本号和更新说明。服务端可自动生成旧客户端所需的 sha256。iOS 使用 App Store 链接。 | **path** `app` `user` / `worker`，`platform` `android` / `ios`<br>**body** { `version` string，`url` uri，`notes` string ≥1 字符 ≤1000 字符，`sha256?` string } | 201 { `app` `user` / `worker`，`platform` `android` / `ios`，`version` string，`url` string，`notes` string，`sha256?` string，`publishedAt` string } |
| `DELETE /api/app-releases/{app}/{platform}/{version}` | **撤下版本**<br>admin | **path** `app` `user` / `worker`，`platform` `android` / `ios`，`version` string | 204 无内容 |
| `GET /api/services` | **服务列表**<br>后台登录 | **query** `businessType?` `REPAIR` / `RENOVATION`，`categoryId?` string ≤32 字符，`category?` `AIRCON` / `PLUMBING` / `ELECTRICAL` / `CLEANING` / `FURNITURE` / `APPLIANCE`，`page?` int ≥1 默认 1，`pageSize?` int ≥1 ≤100 默认 10，`keyword?` string ≤64 字符 | 200 [PageResultServiceView](#pageresultserviceview) |
| `GET /api/services/categories` | **分类统计**<br>admin / manager | — | 200 [ServiceCategoryView](#servicecategoryview)[] |
| `GET /api/services/areas` | **服务区域**<br>admin / manager | — | 200 [ServiceAreaView](#serviceareaview)[] |
| `POST /api/services` | **新建服务**<br>admin / manager | **body** [CreateServiceDto](#createservicedto) | 201 [ServiceView](#serviceview) |
| `POST /api/services/image` | **上传服务图片**<br>admin / manager<br>PNG、JPEG、WebP 的 Data URL，最多 3 MiB。 | **body** { `dataUrl` string } | 201 { `url` string } |
| `PATCH /api/services/{id}` | **修改服务**<br>admin / manager | **path** `id` int<br>**body** [UpdateServiceDto](#updateservicedto) | 200 [ServiceView](#serviceview) |
| `DELETE /api/services/{id}` | **删除服务**<br>admin | **path** `id` int | 200 { `id` number } |

### 人员与信用

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/technicians` | **人员列表**<br>admin / manager / finance / staff | **query** `status?` `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED`，`role?` `TECHNICIAN` / `DESIGNER` / `BOTH`，`city?` string ≤32 字符，`page?` int ≥1 默认 1，`pageSize?` int ≥1 ≤100 默认 10，`keyword?` string ≤64 字符 | 200 [PageResultTechnicianView](#pageresulttechnicianview) |
| `POST /api/technicians` | **新建人员**<br>admin / manager | **body** [CreateTechnicianDto](#createtechniciandto) | 201 [TechnicianView](#technicianview) |
| `GET /api/technicians/available` | **可派单人员**<br>后台登录<br>按城市与技能筛选，业务中心自动限定城市。 | **query** `city?` string，`skills?` string 或 string[] | 200 { `name` string，`id` number，`city` string，`skills` string[]，`role` `TECHNICIAN` / `DESIGNER` / `BOTH`，`rating` number }[] |
| `GET /api/technicians/credit-rules` | **信用规则**<br>admin / manager | — | 200 { `events` { `TECH_REJECT_TASK` `技师拒单`，`TECH_CANCEL_AFTER_ACCEPT` `接单后无理由取消`，`USER_5_STAR_REVIEW` `获得用户五星好评`，`TECH_REQUIRED_COURSE_COMPLETED` `完成必修课学习` }，`initial` number，`maximum` number，`threshold` number，`rules` [CreditRule](#creditrule)[] } |
| `PATCH /api/technicians/credit-rules` | **保存信用规则**<br>admin / manager | **body** { `initial` number，`maximum` number，`threshold` number，`rules` { `event` string，`name` string，`points` number，`dailyLimit` number，`enabled` bool，`note` string }[] } | 200 { `events` { `TECH_REJECT_TASK` `技师拒单`，`TECH_CANCEL_AFTER_ACCEPT` `接单后无理由取消`，`USER_5_STAR_REVIEW` `获得用户五星好评`，`TECH_REQUIRED_COURSE_COMPLETED` `完成必修课学习` }，`initial` number，`maximum` number，`threshold` number，`rules` [CreditRule](#creditrule)[] } |
| `GET /api/technicians/{id}/credit` | **信用明细**<br>admin / manager | **path** `id` int | 200 { `score` number，`initial` number，`maximum` number，`threshold` number，`added` number，`deducted` number，`entries` { `id` string，`at` string }[] } |
| `POST /api/technicians/{id}/credit` | **调整信用分**<br>admin / manager | **path** `id` int<br>**body** { `points` int，`reason` string，`orderNo?` string } | 201 { `score` number，`initial` number，`maximum` number，`threshold` number，`added` number，`deducted` number，`entries` { `id` string，`at` string }[] } |
| `GET /api/technicians/{id}` | **人员详情**<br>admin / manager | **path** `id` int | 200 [TechnicianDetail](#techniciandetail) |
| `GET /api/technicians/{id}/credential-photo/{source}/{key}/{index}` | **读取证件图片**<br>admin / manager<br>沿用人员详情提供的图片路径，index 从 0 开始，响应为图片流。 | **path** `id` int，`source` string，`key` string，`index` int | 200 图片流 |
| `PATCH /api/technicians/{id}/audit` | **审核入驻**<br>admin / manager | **path** `id` int<br>**body** [AuditTechnicianDto](#audittechniciandto) | 200 [TechnicianView](#technicianview) |
| `PATCH /api/technicians/{id}/status` | **修改人员状态**<br>admin / manager | **path** `id` int<br>**body** [UpdateTechnicianStatusDto](#updatetechnicianstatusdto) | 200 [TechnicianView](#technicianview) |
| `PATCH /api/technicians/{id}` | **修改人员资料**<br>admin / manager | **path** `id` int<br>**body** [UpdateTechnicianDto](#updatetechniciandto) | 200 [TechnicianView](#technicianview) |
| `DELETE /api/technicians/{id}` | **删除人员**<br>admin / manager | **path** `id` int | 200 { `id` number } |

### 财务与报表

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/finance/overview` | **财务概览**<br>admin / manager / finance | — | 200 [FinanceOverview](#financeoverview) |
| `GET /api/finance/payments` | **收付款记录**<br>admin / manager / finance<br>startDate、endDate 使用 YYYY-MM-DD，结束日期含当天。 | **query** `method?` `CASH` / `BANK_TRANSFER` / `FPX` / `CARD` / `EWALLET`，`status?` `SUCCESS` / `PENDING` / `REFUNDED`，`startDate?` string，`endDate?` string，`page?` int ≥1 默认 1，`pageSize?` int ≥1 ≤100 默认 10，`keyword?` string ≤64 字符 | 200 [PageResultPaymentView](#pageresultpaymentview) |
| `GET /api/finance/settlements` | **师傅结算列表**<br>admin / manager / finance | — | 200 [SettlementView](#settlementview)[] |
| `POST /api/finance/settlements/settle` | **执行结算**<br>admin / manager / finance | **body** [SettleTechnicianDto](#settletechniciandto) | 201 [SettlementView](#settlementview)[] |
| `GET /api/finance/statements` | **对账单**<br>admin / manager / finance | — | 200 [StatementView](#statementview)[] |
| `GET /api/reports/leads` | **线索报表**<br>admin / manager / finance | — | 200 [LeadsReport](#leadsreport) |
| `GET /api/reports/revenue` | **营收报表**<br>admin / manager / finance | — | 200 [RevenueReport](#revenuereport) |

### 运营与审核

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `PATCH /api/management/withdrawals/{id}/review` | **审核提现**<br>admin / finance<br>使用专用审核接口，状态为 PAID 或 REJECTED。 | **path** `id` string<br>**body** [ReviewWithdrawalDto](#reviewwithdrawaldto) | 200 { `status` `PAID` / `REJECTED`，`reviewer` string，`reviewerId` number，`reviewedAt` string，`reviewNote` string，`id` string } |
| `POST /api/management/after-sales/{id}/handle` | **处理售后**<br>按模块授权<br>staff 无赔付权限。DECLINE 填 reason，COMPENSATE 填 amount，REWORK 进入返工预约。 | **path** `id` string<br>**body** [HandleAfterSaleDto](#handleaftersaledto) | 201 [Ticket](#ticket) |
| `GET /api/management/{module}` | **模块列表**<br>按模块授权<br>summary=1 可传，当前实现未区分摘要与完整列表。 | **path** [module 取值](#业务中心与管理模块)<br>**query** `summary?` string | 200 { `items` object[]，`total` int } |
| `GET /api/management/{module}/{id}/photos` | **审核照片**<br>按模块授权<br>限 worker-credentials、worker-certs。 | **path** [module 取值](#业务中心与管理模块)，`id` string | 200 { `photos` string[] } |
| `POST /api/management/{module}/upload` | **上传课程素材**<br>admin / manager / staff<br>仅 courses，Data URL 解码后不超过 12 MiB。 | **path** [module 取值](#业务中心与管理模块)<br>**body** { `dataUrl` string，`fileName?` string } | 201 { `url` string，`name` string } |
| `POST /api/management/{module}` | **新建模块记录**<br>按模块授权<br>data 为对应模块的业务字段。 | **path** [module 取值](#业务中心与管理模块)<br>**body** [ManagementRecordDto](#managementrecorddto) | 201 { `id` string } |
| `PATCH /api/management/{module}/{id}` | **修改模块记录**<br>按模块授权<br>证件审核仅传 data.status（APPROVED 或 REJECTED）、rejectReason，worker-certs 可附 name。 | **path** [module 取值](#业务中心与管理模块)，`id` string<br>**body** [ManagementRecordDto](#managementrecorddto) | 200 { `id` string } |
| `DELETE /api/management/{module}/{id}` | **删除模块记录**<br>按模块授权 | **path** [module 取值](#业务中心与管理模块)，`id` string | 200 { `success` bool } |

## 公共与支付接口

[返回目录](#目录) · [字段字典](#字段字典)

健康检查供探活使用。浏览器返回页负责唤起 App。渠道异步通知由服务器验签，再处理支付或退款。

[公共入口](#公共入口)

### 公共入口

| 方法与完整路径 | 用途与权限 | 请求参数 | 成功响应 |
| --- | --- | --- | --- |
| `GET /api/health` | **健康检查**<br>公开 | — | 200 { `status` string，`timestamp` string } |
| `GET /api/payment/return` | **收银台返回页**<br>公开<br>返回 HTML 并尝试跳转 homfixuser://order/{order}，支付结果需重查。 | **query** `order` string | 200 HTML |
| `POST /order/api/v1/payment/callback` | **支付或退款通知**<br>渠道签名<br>渠道签名回调，不带 /api 前缀。paid 传 payAmount，refund.succeeded 传 refundNo 和 refundAmount。成功返回 code=0、message=ok。 | **body** { `invoiceNo` string，`payMethod` string，`payUnique` string，`payCurrency` string，`ts` int，`nonce` string，`ak` string，`sign` string，`eventType` `paid`，`payAmount` number } 或 { `invoiceNo` string，`payMethod` string，`payUnique` string，`payCurrency` string，`ts` int，`nonce` string，`ak` string，`sign` string，`eventType` `refund.succeeded`，`refundNo` string，`refundAmount` number } | 200 { `code` number，`message` string } |

通知请求中的 invoiceNo 为 HF- 加 29 位小写十六进制字符，payCurrency 为三位大写货币代码。ts 为正整数，nonce 为 8–128 位非空白字符，sign 为 64 位十六进制签名。渠道对接以 [AssurePay 客户端](../../backend/src/mobile/assure-pay-client.ts)中的 verifyNotification、verifyPaid 和 verifyRefund 为准。App 仅发起支付并查询订单。

## 订单与工单动作

[返回目录](#目录) · [订单动作](#订单动作) · [工单动作](#工单动作)

请求体包含 action 和对应的 payload。表中 ? 表示可选，— 表示可以省略整个 payload。提交前以详情中的最新状态与版本为准。遇到 409 时先重新读取详情。

### 订单动作

`POST /api/mobile/orders/{id}/actions`

成功通常返回更新后的订单。pay 返回支付链接。

```json
{
  "action": "reschedule",
  "payload": {
    "scheduledAt": "2030-05-02T09:00:00+08:00"
  }
}
```

| action | payload | 业务条件 |
| --- | --- | --- |
| `reschedule` | { `scheduledAt` date-time } | 可改约至当前未结束的时段或未来时间，加急订单仅限马来西亚当天 |
| `cancel` | { `reason?` string，`note?` string } | 申请取消，可能产生取消费或退款审核 |
| `approve_quote` | { `revision?` string，`couponSelection?` string 或 null } | 确认当前报价。有版本号时回传 revision，couponSelection 为券 ID 或 null。维修单无需签约，确认后支付首款，首款为零时直接施工。局改单进入签约流程。 |
| `decline_repair` | — | 报价阶段拒绝维修。若产生上门费，仍需支付该笔费用 |
| `sign_contract` | { `signature?` string } | 仅限局改订单签约，未传签名时使用客户姓名 |
| `confirm_design` | — | 确认设计方案 |
| `confirm_material` | — | 确认装修主材，需已签约并确认设计 |
| `confirm_selected_materials` | { `selectionId` string } | 确认独立材料清单，随报价提交的清单改用 approve_quote |
| `approve_addition` | { `additionId` string } | 同意待确认增项 |
| `reject_addition` | { `additionId` string } | 拒绝待确认增项 |
| `pay` | { `returnToApp?` bool } | 打开收银台，返回 checkoutUrl 和可选 returnUrl |
| `accept_work` | { `checkedItems` string[] } | 验收通过，勾选全部 acceptanceItems |
| `reject_work` | { `type` string，`reason` string ≤2000 字符，`photos?` string[] } | 驳回验收。type 取当前问题选项，最多保留 6 张照片 |
| `request_after_sale` | { `type?` string，`reason` string，`photos?` string[] } | 发起售后，需填写原因 |
| `schedule_after_sale` | { `ticketId` string，`appointmentAt` date-time } | 在保修期内预约返工，传售后单 ID 和未来时间 |
| `cancel_after_sale` | { `ticketId?` string } | 撤销售后。返工单须匹配当前 ticketId |
| `resolve_after_sale` | { `ticketId?` string } | 确认售后解决。返工单须已完工且 ticketId 匹配 |

### 工单动作

`POST /api/mobile/worker/tasks/{id}/actions`

成功返回工单。重复拒单等特定情况可能只返回 id 和 status。旧动作 main-material 会被拒绝，使用 select-materials。保修返工工单只处理 checkin 和 complete。

```json
{
  "action": "addition",
  "payload": {
    "kind": "service",
    "catalogId": "12",
    "quantity": 1,
    "reason": "用户要求增加同类服务"
  }
}
```

| action | payload | 业务条件 |
| --- | --- | --- |
| `accept` | — | 接受待办工单 |
| `reject` | — | 拒绝待办工单 |
| `cancel_after_accept` | — | 撤销已接、尚未打卡的勘测任务 |
| `checkin` | { `photos` string[]，`location?` { `latitude` number，`longitude` number，`accuracy` number } } | 普通工单和保修返工均需至少 1 张现场照片。无需定位或审批，不限制打卡距离。旧客户端传入的有效坐标仅在精度值为 (0,100] 米时保存，其他定位数据忽略。 |
| `verify` | { `checks` { `identity` bool，`order` bool，`address` bool }，`recordingConsent` bool，`photos?` string[] } | 身份、订单、地址三项核验及录音同意均须为 true |
| `detect` | { `items` string[]，`result` string，`note?` string，`photos?` string[] } | 提交检测结果，items 取配置的检测项 |
| `quote` | { `laborFee` number，`solution?` string，`repairDays?` int ≥1 } | 保存报价。维修任务须传 solution，repairDays 默认为 1。材料另从目录选择 |
| `select-materials` | { `items` { `id` string，`quantity` int ≥1 ≤999 }[] } | 选择材料，最多 30 种。维修草稿允许空数组 |
| `submit-survey-quote` | { `revision` string，`materialDraftId?` string 或 null } | 提交勘测报告和报价，回传 quoteDraft.revision 及对应的 materialDraft.id |
| `survey` | { `diagnosis` string，`materials` string，`estimatedPrice` number } | 记录装修勘测结果 |
| `design` | { `files` string[] } | 签约后由负责设计师上传图纸，累计最多 8 张 |
| `log` | { `description` string，`photos` string[]，`afterPhotos` string[] } | 记录当天施工，前后照片都要传。同日再次提交会更新记录 |
| `addition` | { `kind` `service` / `material`，`catalogId` string，`quantity?` int，`reason` string } | 提出增项，按目录计价，数量 1–100，默认 1 |
| `unable` | { `reason` string，`photos` string[] } | 勘测打卡后、付款前报告无法施工，附照片 |
| `complete` | { `photos` string[]，`oldPartPhotos?` string[]，`signedBy?` string，`note?` string } | 提交完工照片。完成待确认材料和增项，补齐所需施工记录 |

## 业务中心与管理模块

[返回目录](#目录) · [业务中心](#业务中心) · [管理后台权限](#管理后台权限) · [动态模块](#动态模块) · [模块写入字段](#模块写入字段)

### 业务中心

业务中心使用后台登录接口，账号角色为 `branch`。先读 `GET /api/auth/profile` 确认绑定的 `businessCenterId` 与 `city`。可通过 `GET /api/role-permissions` 找到当前角色实际启用的 `menus`。下表中路径已省略 `/api`。

| 所需菜单 | 可调用接口 | 范围 |
| --- | --- | --- |
| 已登录 | GET `/auth/profile`、GET `/role-permissions` | 账号与角色菜单 |
| `/branch/home` 或 `/branch/business-info` | GET `/business-centers/overview` | 绑定中心概览 |
| `/branch/orders` | GET `/orders`、`/orders/summary`、`/orders/{id}` | 同时匹配城市和中心 ID |
| `/branch/orders` | PATCH `/orders/{id}/` 后接 `assign`、`reassign`、`checkin-approval`、`design`、`refund-review`、`unable-review` 或 `status` | 本中心的订单操作 |
| `/branch/orders` | GET `/technicians/available` | 按中心城市筛选候选人员 |
| `/branch/services` | GET `/services`、GET `/app-categories` | 本城市可用服务与分类配置 |
| `/branch/after-sales` | GET `/management/after-sales`、POST `/management/after-sales/{id}/handle` | 售后列表和处理 |
| `/branch/materials`、`/branch/material-categories`、`/branch/skills` | 分别 GET `/management/materials`、`/management/material-categories`、`/management/skill-dictionary` | 只读，材料不返回 purchasePrice |

### 管理后台权限

`admin` 为管理员，`manager` 为经理，`finance` 为财务，`staff` 为员工。先校验接口允许的角色，再校验菜单。管理员跳过菜单校验，其他角色受角色可分配范围和已保存菜单共同限制。无角色注解的接口仍检查菜单。

| 接口组 | 所需菜单 |
| --- | --- |
| dashboard | `/admin/home` |
| orders、technicians/available | `/admin/orders` |
| services、app-categories | `/admin/service-config` |
| app-content、app-releases、auto-dispatch | 分别为 `/admin/home-banner`、`/admin/system/releases`、`/admin/system/auto-dispatch` |
| technicians/credit-rules | `/admin/credit-rules` |
| technicians 其余接口 | `/admin/personnel` |
| finance、reports | `/admin/finance` |
| users、app-users、business-centers | 分别为 `/admin/users`、`/admin/app-users`、`/admin/business-centers` |
| auth、role-permissions | 按控制器的登录和角色要求 |

### 动态模块

`GET /api/management/{module}` 返回 `{items,total}`，可带 `?summary=1`，当前列表逻辑未据此裁剪字段。支持写入的模块用 `POST /api/management/{module}` 新建，`PATCH /api/management/{module}/{id}` 修改，两者统一提交 `{"data":{...}}` 并返回保存后的记录。删除使用 `DELETE /api/management/{module}/{id}`，成功返回 `{"success":true}`。下表的菜单名默认拼接 `/admin/`，以斜杠开头的路径直接使用。

| module | 菜单 | 允许的角色与操作 |
| --- | --- | --- |
| withdrawals | withdrawals | admin、finance 查列表和专用审核 |
| after-sales | after-sales | admin、manager、staff、branch 查列表和专用处理。staff 需获授售后菜单且不能选择 COMPENSATE |
| worker-credentials、worker-certs | 同模块名 | admin、manager 查列表、查照片及审核，禁止新增和删除 |
| skill-dictionary | skills | admin、manager 读写统一字典，branch、staff 可读。staff 也可凭 personnel、service-config 或 training-courses 菜单读取 |
| materials、material-categories | 同模块名 | admin、manager 增删改查，branch 可读 |
| coupons | /marketing/coupons | admin、manager 增删改查 |
| settings、pricing-rules、warranty-rules、blacklist、risk-control | 同模块名 | admin、manager 增删改查 |
| courses、certificates、tickets | training-courses、training-certificates、customer-service | admin、manager、staff 增删改查，课程还可上传素材 |
| cert-applications | cert-applications | admin、manager 增删改查 |
| cert-sessions、cert-centers | cert-sessions | admin、manager 增删改查 |
| stores、partners | business-centers、personnel | admin、manager 增删改查 |
| projects、inspections | risk-control | admin、manager 增删改查 |

#### 专用操作

- 提现审核用 `PATCH /api/management/withdrawals/{id}/review`，直接提交 `{"status":"PAID","note":"已核对"}` 或使用 `REJECTED`。
- 售后处理用 `POST /api/management/after-sales/{id}/handle`。拒绝传 `{"decision":"DECLINE","reason":"原因"}`，返工传 `{"decision":"REWORK"}`，赔付传 `{"decision":"COMPENSATE","amount":25.50}`。赔付金额不能超过原付款单可退余额。同步待处理退款传 syncRefundId 和原金额，失败后重试需传 previousRefundId。字段见 [HandleAfterSaleDto](#handleaftersaledto)。
- 证件照片用 `GET /api/management/{module}/{id}/photos`，返回 `photos` 数组。审核用通用 PATCH，示例为 `{"data":{"status":"REJECTED","rejectReason":"图片模糊"}}`。通过时填 `APPROVED`。仅 worker-certs 可同时修改 name。
- 课程上传用 `POST /api/management/courses/upload`，直接传 `dataUrl` 和可选 `fileName`，支持 PNG、JPEG、WebP、MP4、WebM、MOV、PDF、PPT 和 PPTX。将返回的 `url` 写入课程或章节。




### 模块写入字段

以下为 data 对象的可写字段。? 表示通用校验未强制要求，具体操作还需满足下文条件。列表中的 id 和 createdAt 由服务端生成。

| module | data 字段 |
| --- | --- |
| `materials` | { `name` string，`kind` `main` / `aux`，`categoryId` string，`brand?` string，`model?` string，`supplier?` string，`unit` string，`skills` string[]，`status` `enabled` / `disabled`，`images?` string[]，`purchasePrice` number ≥0，`salePrice` number ≥0，`nameZhTw?` string，`nameEn?` string，`nameMs?` string，`modelZhTw?` string，`modelEn?` string，`modelMs?` string } |
| `material-categories` | { `code` string，`name` string，`nameEn` string，`nameMs` string，`nameZhTw?` string } |
| `coupons` | { `name` string，`nameZhTw?` string，`nameEn?` string，`nameMs?` string，`validity?` string，`value?` number ≥0，`minSpend?` number ≥0，`status?` string } |
| `stores` | { `name` string，`center?` string，`manager?` string，`phone?` string，`status?` string，`openedAt?` string } |
| `partners` | { `name` string，`regNo?` string，`city?` string，`phone?` string，`categories?` string[]，`technicians?` number ≥0，`monthlyOrders?` number ≥0，`monthlyGmv?` number ≥0，`slaRate?` number ≥0，`level?` string，`status?` string } |
| `projects` | { `name` string，`code?` string，`orderNo?` string，`serviceName?` string，`supervisor?` string，`progress?` number ≥0，`status?` string } |
| `inspections` | { `name` string，`code?` string，`orderNo?` string，`project?` string，`inspector?` string，`date?` string，`result?` string } |
| `courses` | { `code?` string，`name` string，`type?` string，`intro?` string，`category?` string，`lecturer?` string，`nameZhTw?` string，`nameEn?` string，`nameMs?` string，`introZhTw?` string，`introEn?` string，`introMs?` string，`enrolled?` number ≥0，`completed?` number ≥0，`status?` string，`cover?` string，`chapters` JSON[]，`exam?` object，`skills?` string[] } |
| `certificates` | { `name` string，`technician?` string，`issuedAt?` string，`expireAt?` string，`status?` string } |
| `tickets` | { `name` string，`orderNo?` string，`owner?` string，`priority?` string，`status?` string，`note?` string } |
| `warranty-rules` | { `serviceIds?` string[]，`category?` string，`days?` number ≥0，`terms?` string，`status?` string } |
| `pricing-rules` | { `name` string，`kind?` string，`key?` string，`amount?` number ≥0，`status?` string } |
| `risk-control` | { `name` string，`orderNo?` string，`kind?` string，`score?` number ≥0，`result?` string，`owner?` string，`status?` string，`note?` string } |
| `blacklist` | { `name?` string，`phone?` string，`technicianId?` number ≥0，`type?` string，`reason?` string，`status?` string } |
| `settings` | { `defaultWarrantyDays?` number ≥0，`urgentFee?` number ≥0，`cancellationFeeHours?` number ≥0，`cancellationFeeRate?` number ≥0，`quoteNote?` string } |
| `cert-applications` | { `name` string，`candidate?` string，`phone?` string，`courseId?` string，`courseName?` JSON，`centerId?` string，`sessionId?` string，`examType?` string，`status?` string，`certNumber?` string，`examAt?` JSON，`examPhoto?` JSON，`note?` string，`technicianId?` JSON，`createdAt?` JSON } |
| `cert-sessions` | { `name` string，`centerName?` string，`date?` string，`time?` string，`capacity?` number ≥0，`enrolled?` number ≥0，`status?` string } |
| `cert-centers` | { `name?` string，`city?` string，`nextSession?` string，`status?` string } |
| `skill-dictionary` | { `skills` string[]，`labels?` object } |

#### 写入条件

- 普通文本字段会去除首尾空白，最长 500 字符。数字不得为负数。传 orderNo 时须能匹配真实订单。名称必填的模块在 PATCH 时也要传 name。
- material-categories 必填编号和中、英、马来文名称，编号最长 40 字符，名称最长 80 字符。materials 必须选有效分类并至少关联一项技能。图片最多三张，使用服务图片接口返回的相对路径。skill-dictionary 的 skills 最多 100 项，每项不超过 40 字符，不能重复或含逗号。
- warranty-rules 新建时至少选择一个有效服务，serviceIds 使用数字字符串数组。days 为非负整数。blacklist 的 TECHNICIAN 类型需提供 technicianId 或 phone。
- courses 新建和修改均须传至少一章。chapters 数组项可为章节名称或包含 name、content、videoUrl、attachmentUrl、attachmentName 的对象。exam 包含 passScore 和 questions，题目含 prompt、options、answerIndex。cert-applications 新建时须关联有考试时间的 sessionId。

权限依据见 [RolesGuard](../../backend/src/common/guards/roles.guard.ts)、[角色菜单](../../backend/src/users/role-permissions.service.ts)、[模块策略](../../backend/src/management/management-access.ts)和[模块字段校验](../../backend/src/management/management.service.ts)。

## 字段字典

[返回目录](#目录) · [用户端模型](#用户端模型) · [技师端模型](#技师端模型) · [后台与通用模型](#后台与通用模型)

字段名后的 ? 表示可省略，[] 表示数组。JSON 表示值由具体业务数据决定。Customer 和 Worker 开头的响应模型按两个 App 的读取结构整理，部分字段只在特定状态下出现，历史记录可缺省。带 Dto 后缀的请求模型列出服务端声明的字段及常用校验条件。

### 用户端模型

[返回字段字典](#字段字典) · [返回目录](#目录)

#### CustomerAfterSaleRequest

| 字段 | 类型与约束 |
| --- | --- |
| `status` | `OPEN` / `PROCESSING` / `RESOLVED` / `CLOSED` / `CANCELLED` |
| `decision?` | `DECLINE` / `REWORK` / `COMPENSATE` |
| `decisionReason?` | string |
| `amount?` | number |
| `refundStatus?` | `PENDING` / `REFUNDED` / `FAILED` |
| `technicianName?` | string |
| `appointmentAt?` | string |
| `reworkStatus?` | `AWAITING_APPOINTMENT` / `SCHEDULED` / `IN_PROGRESS` / `COMPLETED` |
| `reworkCheckin?` | { `at` string，`photos` string[] } |
| `reworkCompletion?` | { `at` string，`note` string，`photos` string[]，`oldPartPhotos?` string[] } |
| `type?` | string |
| `reason` | string |
| `photos?` | string[] |
| `requestedAt` | string |
| `cancelledAt?` | string |
| `ticketId?` | string |
| `resolvedAt?` | string |

#### CustomerAppNotification

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `code?` | string |
| `params?` | { 任意键 → string 或 number } |
| `title` | [CustomerLocalizedText](#customerlocalizedtext) |
| `body` | [CustomerLocalizedText](#customerlocalizedtext) |
| `createdAt` | string |
| `read` | bool |
| `type` | `order` / `promo` / `system` |
| `orderId?` | string |

#### CustomerCaseStudy

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `title` | [CustomerLocalizedText](#customerlocalizedtext) |
| `description` | [CustomerLocalizedText](#customerlocalizedtext) |
| `cost` | number |
| `icon` | string |
| `duration` | [CustomerLocalizedText](#customerlocalizedtext) |
| `serviceId?` | string |

#### CustomerCategory

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | [CustomerLocalizedText](#customerlocalizedtext) |
| `emoji?` | string |
| `imageUrl?` | string |
| `bannerUrl?` | string |
| `icon?` | string |
| `color?` | string |
| `primary?` | bool |
| `parentId?` | string |

#### CustomerContract

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `orderId` | string |
| `title` | [CustomerLocalizedText](#customerlocalizedtext) |
| `partyA` | string |
| `partyB` | [CustomerLocalizedText](#customerlocalizedtext) |
| `amount` | number |
| `signDate` | string |
| `pages` | number |
| `status` | `pending` / `signed` / `archived` |
| `summary` | [CustomerLocalizedText](#customerlocalizedtext)[] |
| `summaryTitles?` | [CustomerLocalizedText](#customerlocalizedtext)[] |

#### CustomerCoupon

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `code` | string |
| `title` | [CustomerLocalizedText](#customerlocalizedtext) |
| `value` | number |
| `minSpend` | number |
| `validFrom?` | string |
| `expiresAt` | string |
| `status` | `unused` / `used` / `expired` |

#### CustomerDiagnosis

| 字段 | 类型与约束 |
| --- | --- |
| `summary` | string |
| `possibleCauses?` | { `name` string }[] |
| `checks?` | string[] |
| `safetyWarnings?` | string[] |
| `needMoreInfo?` | string[] |

#### CustomerFootprintGroup

| 字段 | 类型与约束 |
| --- | --- |
| `key` | `today` / `yesterday` / `earlier` |
| `title` | [CustomerLocalizedText](#customerlocalizedtext) |
| `items` | { `serviceId` string，`name` [CustomerLocalizedText](#customerlocalizedtext)，`price` number，`icon` string，`visitedAt` string }[] |

#### CustomerHomeData

| 字段 | 类型与约束 |
| --- | --- |
| `hero` | { `title` [CustomerLocalizedText](#customerlocalizedtext)，`subtitle` [CustomerLocalizedText](#customerlocalizedtext)，`cta` [CustomerLocalizedText](#customerlocalizedtext)，`serviceId` string，`badge?` [CustomerLocalizedText](#customerlocalizedtext)，`imageUrl?` string } |
| `categories` | [CustomerCategory](#customercategory)[] |
| `primaryCategories?` | [CustomerCategory](#customercategory)[] |
| `shortcuts?` | [CustomerService](#customerservice)[] |
| `sections?` | [CustomerHomeSection](#customerhomesection)[] |
| `products?` | [CustomerService](#customerservice)[] |
| `coupons` | [CustomerCoupon](#customercoupon)[] |
| `floors` | [CustomerHomeFloor](#customerhomefloor)[] |
| `cases` | [CustomerCaseStudy](#customercasestudy)[] |
| `center` | [CustomerServiceCenter](#customerservicecenter) |
| `activeOrder?` | [CustomerOrderSummary](#customerordersummary) 或 null |

#### CustomerHomeFloor

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `title` | [CustomerLocalizedText](#customerlocalizedtext) |
| `serviceIds` | string[] |

#### CustomerHomeSection

| 字段 | 类型与约束 |
| --- | --- |
| `key` | string |
| `style` | `feature` / `product` |
| `services` | [CustomerService](#customerservice)[] |

#### CustomerHouse

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `label` | string |
| `contactName` | string |
| `phone` | string |
| `addressLine` | string |
| `countryCode?` | `MY` / `CN` / `SG` |
| `streetAddress?` | string |
| `unit?` | string |
| `city` | string |
| `state` | string |
| `postcode` | string |
| `latitude?` | number |
| `longitude?` | number |
| `isDefault` | bool |

#### CustomerHouseAddressSuggestion

| 字段 | 类型与约束 |
| --- | --- |
| `name` | string |
| `address` | string |
| `district` | string |
| `latitude` | number |
| `longitude` | number |

#### CustomerLocalizedText

| 字段 | 类型与约束 |
| --- | --- |
| `en` | string |
| `ms` | string |
| `zh` | string |
| `zh-TW?` | string |

#### CustomerOrder

| 字段 | 类型与约束 |
| --- | --- |
| `discount?` | number |
| `serviceIcon?` | [CustomerOrderServiceIcon](#customerorderserviceicon) |
| `designFiles?` | string[] |
| `acceptanceLabels?` | { `acceptanceItems?` { 任意键 → [CustomerLocalizedText](#customerlocalizedtext) }，`acceptanceIssueOptions?` { 任意键 → [CustomerLocalizedText](#customerlocalizedtext) } } |
| `acceptanceItems?` | string[] |
| `acceptanceIssueOptions?` | string[] |
| `acceptedAt?` | string |
| `acceptanceRejections?` | { `type` string，`reason` string，`submittedAt` string }[] |
| `materialSelection?` | { `id` string，`bundledWithQuote?` bool，`status` `pending` / `confirmed`，`items` { `id` string，`kind` `main` / `aux`，`name` string，`nameText?` [CustomerLocalizedText](#customerlocalizedtext)，`brand?` string，`model?` string，`modelText?` [CustomerLocalizedText](#customerlocalizedtext)，`supplier?` string，`unitPrice?` number，`quantity` number，`unit` string }[] } |
| `id` | string |
| `status?` | `PROCESSING` / `CANCELLED` / `PENDING` / `COMPLETED` |
| `type` | `repair` / `renovation` |
| `serviceId` | string |
| `serviceName` | [CustomerLocalizedText](#customerlocalizedtext) |
| `state` | `plan_confirm` / `pay_first` / `design_confirm` / `material_confirm` / `construction` / `acceptance` / `completed` / `repair_pending` / `repair_dispatched` / `repair_quote` / `repairing` / `repair_acceptance` / `rectification` / `cancelled` / `refund_pending` / `after_sale` |
| `centerId` | string |
| `centerName` | [CustomerLocalizedText](#customerlocalizedtext) |
| `amount` | number |
| `cover` | string |
| `createdAt` | string |
| `scheduledAt` | string |
| `address` | string |
| `contactName` | string |
| `contactPhone` | string |
| `notes?` | string |
| `photos` | string[] |
| `payments` | [CustomerPayment](#customerpayment)[] |
| `repairQuote?` | [CustomerRepairQuote](#customerrepairquote) |
| `additions` | [CustomerOrderAddition](#customerorderaddition)[] |
| `designConfirmed` | bool |
| `materialConfirmed` | bool |
| `contractNo?` | string |
| `contractSigned?` | bool |
| `contractSignedAt?` | string |
| `technician?` | [CustomerTechnician](#customertechnician) |
| `technicians?` | [CustomerTechnician](#customertechnician)[] |
| `checkInTime?` | string |
| `surveyCheckinAt?` | string |
| `cancellationSettlement?` | { `paid` number，`visitFee` number，`visitFeeWaived?` bool } |
| `cancellationFeePending?` | bool |
| `quoteConfirmBy?` | string |
| `unableReview?` | { `status` `pending` / `approved` / `rejected`，`dueAt` string } |
| `refundRequest?` | { `status` `pending` / `approved` / `rejected`，`amount` number } |
| `logs` | [CustomerOrderLog](#customerorderlog)[] |
| `photoWall` | [CustomerPhotoWall](#customerphotowall) |
| `rating?` | number |
| `review?` | string |
| `reviewPhotos?` | string[] |
| `reviewTargets?` | { `id` number，`name` string，`role` `technician` / `designer` }[] |
| `reviewBundle?` | [CustomerOrderReviewInput](#customerorderreviewinput) |
| `warrantyUntil?` | string |
| `afterSale?` | [CustomerAfterSaleRequest](#customeraftersalerequest) |
| `originalOrderId?` | string |

#### CustomerOrderAddition

| 字段 | 类型与约束 |
| --- | --- |
| `quantity?` | number |
| `unitPrice?` | number |
| `kind?` | `service` / `material` |
| `id` | string |
| `name` | [CustomerLocalizedText](#customerlocalizedtext) |
| `amount` | number |
| `description` | [CustomerLocalizedText](#customerlocalizedtext) |
| `photos` | string[] |
| `skillMatched` | bool |
| `status` | `pending` / `approved` / `rejected` |

#### CustomerOrderLog

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `actor?` | string |
| `time` | string |
| `text` | [CustomerLocalizedText](#customerlocalizedtext) |
| `type` | `info` / `success` / `warning` |
| `code?` | string |
| `receiptNo?` | string |
| `name?` | string 或 [CustomerLocalizedText](#customerlocalizedtext) |
| `amount?` | number |

#### CustomerOrderReviewInput

| 字段 | 类型与约束 |
| --- | --- |
| `service` | [CustomerReviewRating](#customerreviewrating) |
| `people` | { 任意键 → [CustomerReviewRating](#customerreviewrating) } |
| `anonymous?` | bool |
| `photos?` | string[] |

#### CustomerOrderServiceIcon

| 字段 | 类型与约束 |
| --- | --- |
| `code` | string |
| `categoryId?` | string |
| `imageUrl?` | string |

#### CustomerOrderSummary

| 字段 | 类型与约束 |
| --- | --- |
| `designFiles?` | string[] |
| `serviceIcon?` | [CustomerOrderServiceIcon](#customerorderserviceicon) |
| `id` | string |
| `serviceName` | [CustomerLocalizedText](#customerlocalizedtext) |
| `state` | `plan_confirm` / `pay_first` / `design_confirm` / `material_confirm` / `construction` / `acceptance` / `completed` / `repair_pending` / `repair_dispatched` / `repair_quote` / `repairing` / `repair_acceptance` / `rectification` / `cancelled` / `refund_pending` / `after_sale` |
| `amount` | number |
| `icon` | string |
| `scheduledAt?` | string |

#### CustomerPayment

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | [CustomerLocalizedText](#customerlocalizedtext) |
| `amount` | number |
| `status` | `paid` / `pending` / `frozen` / `released` / `refunded` |
| `stageStatus?` | `scheduled` / `skipped` |
| `dueAt?` | string |

#### CustomerPhoto

| 字段 | 类型与约束 |
| --- | --- |
| `mimeType` | `image/jpeg` / `image/png` |
| `base64` | string |

#### CustomerPhotoWall

| 字段 | 类型与约束 |
| --- | --- |
| `user` | string[] |
| `before` | string[] |
| `during` | string[] |
| `after` | string[] |

#### CustomerQuoteCoupon

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `title` | string 或 [CustomerLocalizedText](#customerlocalizedtext) |
| `discount` | number |
| `payable` | number |
| `value` | number |
| `minSpend` | number |
| `unavailable?` | `used` / `expired` / `upcoming` / `threshold` / `unavailable` |

#### CustomerRepairQuote

| 字段 | 类型与约束 |
| --- | --- |
| `revision?` | string |
| `payable?` | number |
| `discount?` | number |
| `couponId?` | string |
| `beforeCoupon?` | number |
| `couponLocked?` | bool |
| `couponOptions?` | [CustomerQuoteCoupon](#customerquotecoupon)[] |
| `report?` | { `diagnosis` string，`solution` string } |
| `visitFee` | number |
| `laborFee` | number |
| `auxFee` | number |
| `urgentFee` | number |
| `total` | number |

#### CustomerReviewRating

| 字段 | 类型与约束 |
| --- | --- |
| `rating` | int ≥1 ≤5 |
| `comment?` | string ≤1000 字符 |
| `tags?` | string[] |

#### CustomerService

| 字段 | 类型与约束 |
| --- | --- |
| `urgentCalloutFee?` | number |
| `possibleProblems?` | string[] |
| `id` | string |
| `code?` | string |
| `categoryId` | string |
| `name` | [CustomerLocalizedText](#customerlocalizedtext) |
| `summary` | [CustomerLocalizedText](#customerlocalizedtext) |
| `description` | [CustomerLocalizedText](#customerlocalizedtext) |
| `price` | number |
| `originalPrice?` | number |
| `defaultVisitFee?` | number |
| `unit` | [CustomerLocalizedText](#customerlocalizedtext) |
| `durationMinutes` | number |
| `icon` | string |
| `color` | string |
| `features` | [CustomerLocalizedText](#customerlocalizedtext)[] |
| `rating` | number |
| `reviewsCount` | number |
| `warrantyDays?` | number |
| `centerId` | string |
| `popular?` | bool |
| `freeInspection?` | bool |
| `businessType?` | string |
| `fulfillmentMode?` | string |
| `skills?` | string[] |
| `coverImage?` | string |
| `images?` | string[] |
| `detailImages?` | string[] |
| `warranty?` | string |
| `homeSection?` | string |
| `homeShortcut?` | bool |
| `homeShortcutBadge?` | string |
| `homeShortcutIcon?` | string |
| `homeSort?` | number |
| `homeBadge?` | string |
| `homeBadgeText?` | [CustomerLocalizedText](#customerlocalizedtext) |
| `homeShortcutBadgeText?` | [CustomerLocalizedText](#customerlocalizedtext) |
| `bookingSteps?` | string[] |
| `bookingStepTexts?` | [CustomerLocalizedText](#customerlocalizedtext)[] |
| `warrantyText?` | [CustomerLocalizedText](#customerlocalizedtext) |

#### CustomerServiceCenter

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `city?` | string |
| `name` | [CustomerLocalizedText](#customerlocalizedtext) |
| `address` | [CustomerLocalizedText](#customerlocalizedtext) |
| `phone` | string |
| `distanceKm` | number |
| `latitude` | number |
| `longitude` | number |

#### CustomerServiceReview

| 字段 | 类型与约束 |
| --- | --- |
| `tags?` | string[] |
| `id` | string |
| `author` | string |
| `rating` | number |
| `date` | string |
| `comment` | [CustomerLocalizedText](#customerlocalizedtext) |
| `serviceId` | string |
| `photos?` | string[] |

#### CustomerTechnician

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | string |
| `phone` | string |
| `rating` | number |
| `jobs` | number |
| `skills` | [CustomerLocalizedText](#customerlocalizedtext)[] |

#### CustomerUser

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | string |
| `phone` | string |
| `email` | string |
| `avatar?` | string |
| `gender?` | `male` / `female` |
| `verified` | bool |
| `memberLevel` | [CustomerLocalizedText](#customerlocalizedtext) |
| `centerId` | string |
| `referralCode` | string |
| `addressesCount` | number |
| `couponsCount` | number |
| `favoritesCount` | number |

### 技师端模型

[返回字段字典](#字段字典) · [返回目录](#目录)

#### WorkerAdditionCatalogItem

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | string |
| `detail` | string |
| `amount` | number |

#### WorkerAuxMaterial

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | [WorkerLocalizedText](#workerlocalizedtext) |
| `qty` | string |
| `unitPrice` | number |

#### WorkerCatalogMaterial

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `kind` | `main` / `aux` |
| `category` | string |
| `categoryText?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `name` | string |
| `nameText?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `brand?` | string |
| `model?` | string |
| `modelText?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `supplier?` | string |
| `unit` | string |
| `images?` | string[] |
| `unitPrice` | number |

#### WorkerCertificationCenter

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | [WorkerLocalizedText](#workerlocalizedtext) |
| `city` | [WorkerLocalizedText](#workerlocalizedtext) |
| `nextSession` | string |

#### WorkerCertRecord

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `kind` | `cidb` / `other` |
| `name` | [WorkerLocalizedText](#workerlocalizedtext) |
| `number` | string |
| `validUntil` | string |
| `status` | `rejected` / `pending` / `approved` / `expiring` |
| `photoCount` | number |

#### WorkerCertUploadInput

| 字段 | 类型与约束 |
| --- | --- |
| `kind?` | `cidb` / `other` |
| `name` | string |
| `number` | string |
| `validUntil?` | string |
| `photos` | string[] |

#### WorkerCheckinRecord

| 字段 | 类型与约束 |
| --- | --- |
| `at` | string |
| `location?` | { `latitude` number，`longitude` number，`accuracy` number }，技师打卡定位，精度单位为米 |
| `latitude?` | number |
| `longitude?` | number |
| `address?` | string |
| `photoCount` | number |

#### WorkerCourse

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `category?` | string |
| `name` | [WorkerLocalizedText](#workerlocalizedtext) |
| `type` | `required` / `elective` |
| `intro` | [WorkerLocalizedText](#workerlocalizedtext) |
| `progress` | number |
| `watchedChapters` | number[] |
| `completed` | bool |
| `hasExam` | bool |
| `examPassed` | bool |
| `chapters` | [WorkerCourseChapter](#workercoursechapter)[] |

#### WorkerCourseChapter

| 字段 | 类型与约束 |
| --- | --- |
| `title` | [WorkerLocalizedText](#workerlocalizedtext) |
| `videoTitle` | [WorkerLocalizedText](#workerlocalizedtext) |
| `content` | [WorkerLocalizedText](#workerlocalizedtext) |
| `videoUrl?` | string |
| `attachmentUrl?` | string |
| `attachmentName?` | string |

#### WorkerEarningRow

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `orderNo` | string |
| `taskTitle` | [WorkerLocalizedText](#workerlocalizedtext) |
| `laborFee` | number |
| `settled` | bool |
| `date` | string |
| `income?` | number |
| `orderAmount?` | number |
| `incomeRatio?` | number |

#### WorkerEarningsResult

| 字段 | 类型与约束 |
| --- | --- |
| `items` | [WorkerEarningRow](#workerearningrow)[] |
| `total` | number |
| `settled` | number |
| `withdrawable` | number |
| `requested` | number |
| `withdrawals` | [WorkerWithdrawal](#workerwithdrawal)[] |
| `pending?` | number |
| `monthEarnings?` | number |
| `todayEarnings?` | number |

#### WorkerExamQuestion

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `prompt` | [WorkerLocalizedText](#workerlocalizedtext) |
| `options` | [WorkerLocalizedText](#workerlocalizedtext)[] |

#### WorkerExamResult

| 字段 | 类型与约束 |
| --- | --- |
| `correct` | number |
| `total` | number |
| `ratio` | number |
| `passed` | bool |

#### WorkerGrabJob

| 字段 | 类型与约束 |
| --- | --- |
| `city?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `id` | string |
| `title` | [WorkerLocalizedText](#workerlocalizedtext) |
| `orderType` | `repair` / `renovation` |
| `customerName` | string |
| `address` | string |
| `distanceKm` | number 或 null |
| `amount` | number |
| `requiredSkills` | [WorkerLocalizedText](#workerlocalizedtext)[] |
| `createdAt` | string |
| `scheduledAt?` | string |

#### WorkerGrabJobDetail

| 字段 | 类型与约束 |
| --- | --- |
| `urgent?` | bool |
| `phone?` | string |
| `notes?` | string |
| `photos?` | string[] |
| `city?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `id` | string |
| `title` | [WorkerLocalizedText](#workerlocalizedtext) |
| `orderType` | `repair` / `renovation` |
| `customerName` | string |
| `address` | string |
| `distanceKm` | number 或 null |
| `amount` | number |
| `requiredSkills` | [WorkerLocalizedText](#workerlocalizedtext)[] |
| `createdAt` | string |
| `scheduledAt?` | string |

#### WorkerInsurance

| 字段 | 类型与约束 |
| --- | --- |
| `status` | `pending` / `uploaded` / `none` |
| `provider` | string |
| `policyNo` | string |
| `coverage` | [WorkerLocalizedText](#workerlocalizedtext) |
| `validUntil` | string |
| `photoCount?` | number |

#### WorkerInsuranceSubmission

| 字段 | 类型与约束 |
| --- | --- |
| `provider` | string |
| `policyNo` | string |
| `coverage?` | string |
| `validUntil?` | string |
| `photos` | string[] |

#### WorkerLearningExam

| 字段 | 类型与约束 |
| --- | --- |
| `courseId` | string |
| `courseName` | [WorkerLocalizedText](#workerlocalizedtext) |
| `learnProgress` | number |
| `learnCompleted?` | bool |
| `onlineExam` | `pending` / `not_taken` / `passed` / `failed` |
| `offlineExam` | `pending` / `not_taken` / `passed` / `failed` |
| `offlineExamDate?` | string |
| `practicalStage?` | string |
| `certNumber?` | string |
| `certStatus` | [WorkerLocalizedText](#workerlocalizedtext) |

#### WorkerLocalizedText

| 字段 | 类型与约束 |
| --- | --- |
| `en` | string |
| `ms?` | string |
| `zh-CN?` | string |
| `zh-TW?` | string |
| `zh?` | string |

#### WorkerMaterialLine

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `kind` | `main` / `aux` |
| `category` | string |
| `categoryText?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `name` | string |
| `nameText?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `brand?` | string |
| `model?` | string |
| `modelText?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `supplier?` | string |
| `unit` | string |
| `images?` | string[] |
| `quantity` | number |
| `unitPrice?` | number |

#### WorkerProfile

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | [WorkerLocalizedText](#workerlocalizedtext) |
| `avatarInitial` | string |
| `nickname?` | string |
| `avatar?` | string |
| `email?` | string |
| `gender?` | `male` / `female` |
| `phone` | string |
| `role` | `tech` / `designer` |
| `roles` | `tech` / `designer`[] |
| `creditScore` | number |
| `todayEarnings` | number |
| `verificationLabel` | [WorkerLocalizedText](#workerlocalizedtext) |
| `skills` | [WorkerLocalizedText](#workerlocalizedtext)[] |
| `centerId` | string |
| `stats` | [WorkerStats](#workerstats) |

#### WorkerRating

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `taskId` | string |
| `orderNo` | string |
| `stars` | number |
| `tags` | [WorkerLocalizedText](#workerlocalizedtext)[] |
| `comment` | [WorkerLocalizedText](#workerlocalizedtext) |
| `customer` | string |
| `date` | string |

#### WorkerRealNameAuth

| 字段 | 类型与约束 |
| --- | --- |
| `status` | `pending` / `verified` / `unverified` |
| `name` | string |
| `idNumber` | string |
| `verifiedAt?` | string |
| `idType` | `mykad` / `passport` |
| `rejectReason?` | string |

#### WorkerRealNameSubmission

| 字段 | 类型与约束 |
| --- | --- |
| `name` | string |
| `idType?` | `mykad` / `passport` |
| `idNumber` | string |
| `photos` | string[] |

#### WorkerRepairLog

| 字段 | 类型与约束 |
| --- | --- |
| `date` | string |
| `description` | string |
| `beforePhotos` | string[] |
| `afterPhotos` | string[] |

#### WorkerStats

| 字段 | 类型与约束 |
| --- | --- |
| `todayTasks` | number |
| `monthCompleted` | number |
| `monthEarnings` | number |
| `grabCount` | number |
| `rejectCount` | number |
| `avgRating` | number |

#### WorkerSurveyResult

| 字段 | 类型与约束 |
| --- | --- |
| `orderType` | `repair` / `renovation` |
| `diagnosis` | [WorkerLocalizedText](#workerlocalizedtext) |
| `estimatedPrice` | number |
| `materials` | [WorkerLocalizedText](#workerlocalizedtext) |
| `solution` | [WorkerLocalizedText](#workerlocalizedtext) |
| `submittedAt` | string |

#### WorkerTask

| 字段 | 类型与约束 |
| --- | --- |
| `city?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `amount?` | number |
| `payments?` | { `id` string，`name` [WorkerLocalizedText](#workerlocalizedtext)，`amount` number，`paidAt?` string }[] |
| `unableReview?` | { `status` `rejected` / `pending` / `approved`，`dueAt` string } |
| `cancellationFeePending?` | bool |
| `archivedSurvey?` | bool |
| `warrantyRework?` | bool |
| `ticketId?` | string |
| `urgentCalloutFee?` | number |
| `configuredVisitFee?` | number |
| `serviceBasePrice?` | number |
| `inspectionItems?` | string[] |
| `quoteRecommendations?` | string[] |
| `acceptedAt?` | string |
| `acceptanceIssue?` | { `reason` string，`photos` string[]，`submittedAt?` string } |
| `acceptanceRejectedAt?` | string[] |
| `acceptanceRejections?` | { `submittedAt` string，`reason?` string }[] |
| `orderState?` | string |
| `constructionWork?` | bool |
| `repairDays?` | number |
| `repairLogs?` | [WorkerRepairLog](#workerrepairlog)[] |
| `materialSelection?` | { `status` `confirmed` / `pending`，`items` [WorkerMaterialLine](#workermaterialline)[] } |
| `id` | string |
| `orderId` | string |
| `kind` | `repair` / `construction` / `survey` / `design` / `delivery` |
| `orderType` | `repair` / `renovation` |
| `title` | [WorkerLocalizedText](#workerlocalizedtext) |
| `customerName` | string |
| `customerAvatar?` | string |
| `address` | string |
| `phone` | string |
| `scheduledAt` | string |
| `status` | `todo` / `doing` / `waiting_confirm` / `waiting_payment` / `done` / `rejected` / `unable` / `cancelled` |
| `requiredSkills` | [WorkerLocalizedText](#workerlocalizedtext)[] |
| `taskCategory?` | `construction` / `survey` / `delivery` |
| `checkin?` | [WorkerCheckinRecord](#workercheckinrecord) |
| `photos` | [WorkerWorkPhotos](#workerworkphotos) |
| `mainMaterial?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `auxMaterials` | [WorkerAuxMaterial](#workerauxmaterial)[] |
| `quote?` | [WorkerTaskQuote](#workertaskquote) |
| `quoteConfirmedAutomatically?` | bool |
| `quoteDraft?` | { `visitFee` number，`laborFee` number，`urgentFee` number，`revision` string，`repairDays?` number，`solution` string，`discount?` number } |
| `materialDraft?` | { `id` string，`items` [WorkerMaterialLine](#workermaterialline)[] } |
| `additions` | [WorkerTaskAddition](#workertaskaddition)[] |
| `surveyResult?` | [WorkerSurveyResult](#workersurveyresult) |
| `surveyReportSubmitted` | bool |
| `designFiles` | string[] |
| `logs` | [WorkerTaskLog](#workertasklog)[] |
| `unableReport?` | [WorkerUnableReport](#workerunablereport) |
| `completedAt?` | string |
| `workNote?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `worksheet?` | [WorkerTaskWorksheet](#workertaskworksheet) |
| `verification?` | [WorkerTaskVerification](#workertaskverification) |
| `detection?` | [WorkerTaskDetection](#workertaskdetection) |

#### WorkerTaskAddition

| 字段 | 类型与约束 |
| --- | --- |
| `quantity?` | number |
| `unitPrice?` | number |
| `id` | string |
| `name` | [WorkerLocalizedText](#workerlocalizedtext) |
| `amount` | number |
| `reason` | [WorkerLocalizedText](#workerlocalizedtext) |
| `skillMatched` | bool |
| `requiredSkill?` | [WorkerLocalizedText](#workerlocalizedtext) |
| `status` | `rejected` / `pending` / `approved` |
| `createdAt` | string |

#### WorkerTaskDetection

| 字段 | 类型与约束 |
| --- | --- |
| `items` | string[] |
| `result` | string |
| `note` | string |
| `photos` | string[] |
| `detectedAt` | string |

#### WorkerTaskLog

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `at` | string |
| `text` | [WorkerLocalizedText](#workerlocalizedtext) |
| `type` | `info` / `success` / `warning` |
| `source?` | `management` |
| `assigned?` | bool |
| `claimed?` | bool |
| `additionId?` | string |
| `awaitingAcceptance?` | bool |

#### WorkerTaskQuote

| 字段 | 类型与约束 |
| --- | --- |
| `visitFee` | number |
| `laborFee` | number |
| `auxFee` | number |
| `urgentFee` | number |
| `laborMin` | number |
| `laborMax` | number |
| `status` | `waiting_confirm` / `rejected` / `confirmed` |
| `submittedAt` | string |
| `confirmedAt?` | string |
| `materials` | [WorkerAuxMaterial](#workerauxmaterial)[] |

#### WorkerTaskVerification

| 字段 | 类型与约束 |
| --- | --- |
| `checks` | { `identity` bool，`order` bool，`address` bool } |
| `product` | { `photos` string[] } |
| `recording` | { `consent` bool，`startedAt` string } |
| `verifiedAt` | string |

#### WorkerTaskWorksheet

| 字段 | 类型与约束 |
| --- | --- |
| `no` | string |
| `orderNo?` | string |
| `generatedAt` | string |
| `signedBy?` | string |
| `signedAt?` | string |
| `status` | `open` / `completed` |

#### WorkerTechnicianCredit

| 字段 | 类型与约束 |
| --- | --- |
| `score` | number |
| `initial` | number |
| `maximum` | number |
| `threshold` | number |
| `added` | number |
| `deducted` | number |
| `entries` | { `id` string，`at` string，`event` string，`name` string，`delta` number，`after` number，`reason?` string，`orderNo?` string }[] |

#### WorkerUnableReport

| 字段 | 类型与约束 |
| --- | --- |
| `reason` | [WorkerLocalizedText](#workerlocalizedtext) |
| `photoCount` | number |
| `reportedAt` | string |

#### WorkerWithdrawal

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `amount` | number |
| `status` | `PENDING` / `PAID` / `REJECTED` |
| `requestedAt` | string |

#### WorkerWorkboardData

| 字段 | 类型与约束 |
| --- | --- |
| `worker` | [WorkerProfile](#workerprofile) |
| `stats` | [WorkerStats](#workerstats) |
| `trainingComplete` | bool |
| `requiredCourses` | [WorkerCourse](#workercourse)[] |
| `grabJobs` | [WorkerGrabJob](#workergrabjob)[] |
| `todoTasks` | [WorkerTask](#workertask)[] |
| `unreadNotifications` | number |

#### WorkerWorkPhotos

| 字段 | 类型与约束 |
| --- | --- |
| `before` | string[] |
| `during` | string[] |
| `after` | string[] |
| `oldPart` | string[] |

### 后台与通用模型

[返回字段字典](#字段字典) · [返回目录](#目录)

#### ApiError

| 字段 | 类型与约束 |
| --- | --- |
| `statusCode` | int |
| `error` | string |
| `message` | string 或 string[] |
| `code?` | string |
| `path` | string |
| `timestamp` | date-time |

#### AppCategory

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `name` | { `zh-TW` string，`en` string，`ms` string，`zh` string } |
| `code` | string |
| `emoji` | string |
| `sort` | number |
| `visible` | bool |
| `primary` | bool |
| `parentId` | string |
| `enabled` | bool |
| `imageUrl` | string |
| `bannerUrl` | string |
| `icon` | string |
| `color` | string |

#### AppCategoryInput

| 字段 | 类型与约束 |
| --- | --- |
| `id?` | string |
| `name` | { `zh` string，`zh-TW?` string，`en?` string，`ms?` string } |
| `code?` | string |
| `emoji?` | string |
| `sort?` | number |
| `visible?` | bool |
| `primary?` | bool |
| `parentId?` | string |
| `enabled?` | bool |
| `imageUrl?` | string |
| `bannerUrl?` | string |
| `icon?` | string |
| `color?` | string |

#### AppUserView

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| `kind` | string |
| `name` | string |
| `phone` | string |
| `email` | string 或 null |
| `verified` | bool |
| `memberLevel` | string |
| `technicianId` | number 或 null |
| `blocked` | bool |
| `orderCount` | number |
| `createdAt` | date-time |

#### AssignOrderDto

| 字段 | 类型与约束 |
| --- | --- |
| `technicianIds?` | int ≥1[] ≥1 项 ≤20 项，去重 |
| `technicianId?` | int ≥1 |
| `technicianName?` | string ≥1 字符 ≤64 字符 |

#### AuditTechnicianDto

| 字段 | 类型与约束 |
| --- | --- |
| `action` | `approve` / `reject` |

#### AuthUser

| 字段 | 类型与约束 |
| --- | --- |
| `id` | number |
| `username` | string |
| `role` | `admin` / `manager` / `finance` / `staff` / `branch` |
| `businessCenterId` | number 或 null |
| `businessCenterName` | string 或 null |
| `city` | string 或 null |

#### BusinessCenterAccount

| 字段 | 类型与约束 |
| --- | --- |
| `username` | string |

#### BusinessCenterOverview

| 字段 | 类型与约束 |
| --- | --- |
| `center` | { `id` number，`code` string，`name` string，`manager` string，`status` `OPEN` / `CLOSED`，`feeRate` number，`serviceArea` string，`city` string，`latitude` number，`longitude` number } |
| `stats` | { `todayOrders` number，`pendingOrders` number，`processingOrders` number，`completedOrders` number，`totalOrders` number，`contractAmount` number，`todayReceived` number，`leads` number，`technicians` number } |
| `recentOrders` | { `id` number，`orderNo` string，`customerName` string，`serviceName` string，`amount` number，`status` `PENDING` / `PROCESSING` / `COMPLETED` / `CANCELLED`，`createdAt` date-time }[] |

#### BusinessCenterView

| 字段 | 类型与约束 |
| --- | --- |
| `id` | number |
| `code` | string |
| `name` | string |
| `manager` | string |
| `status` | `OPEN` / `CLOSED` |
| `feeRate` | number |
| `serviceArea` | string |
| `city` | string |
| `latitude` | number |
| `longitude` | number |
| `createdAt` | date-time |
| `orderCount` | number |
| `contractAmount` | number |
| `technicianCount` | number |
| `account` | [BusinessCenterAccount](#businesscenteraccount) 或 null |
| `initialPassword?` | string |

#### CreateBusinessCenterDto

| 字段 | 类型与约束 |
| --- | --- |
| `name` | string ≥1 字符 ≤64 字符 |
| `manager` | string ≥1 字符 ≤64 字符 |
| `city` | string ≥1 字符 ≤32 字符 |
| `serviceArea` | string ≥1 字符 ≤120 字符 |
| `latitude` | number ≥-90 ≤90 |
| `longitude` | number ≥-180 ≤180 |
| `status?` | `OPEN` / `CLOSED` |

#### CreateServiceDto

| 字段 | 类型与约束 |
| --- | --- |
| `localizedContent?` | { 任意键 → JSON } |
| `name` | string ≥1 字符 ≤64 字符 |
| `categoryId` | string ≥1 字符 ≤32 字符 |
| `category?` | `AIRCON` / `PLUMBING` / `ELECTRICAL` / `CLEANING` / `FURNITURE` / `APPLIANCE` |
| `basePrice` | number ≥0 ≤999999 |
| `durationMin` | int ≥10 ≤10000 |
| `cities` | string[] ≤20 项 |
| `nameEn?` | string ≤64 字符 |
| `businessType?` | string ≤32 字符 |
| `fulfillmentMode?` | string ≤32 字符 |
| `skills?` | string ≤32 字符[] ≤20 项 |
| `summary?` | string ≤200 字符 |
| `description?` | string ≤4000 字符 |
| `coverImage?` | string ≤500 字符 |
| `images?` | string ≤500 字符[] ≤9 项 |
| `detailImages?` | string ≤500 字符[] ≤30 项 |
| `originalPrice?` | number ≥0 ≤999999 |
| `defaultVisitFee?` | number ≥0 ≤999999 |
| `warranty?` | string ≤64 字符 |
| `popular?` | bool |
| `homeSection?` | string ≤32 字符 |
| `homeShortcut?` | bool |
| `homeShortcutBadge?` | string ≤8 字符 |
| `homeShortcutIcon?` | string ≤500 字符 |
| `homeSort?` | int ≥0 ≤999 |
| `homeBadge?` | string ≤16 字符 |
| `features?` | string ≤32 字符[] ≤12 项 |
| `bookingSteps?` | string ≤120 字符[] ≤20 项 |
| `storeIds?` | int[] ≤50 项 |
| `paymentNodes?` | { `name` string，`percent` number }[] ≤10 项 |
| `acceptanceItems?` | string[] |
| `acceptanceIssueOptions?` | string[] |
| `laborFee?` | number ≥0 ≤999999 |
| `designerMode?` | `FIXED` / `RATIO` |
| `designerFixedAmount?` | number ≥0 ≤999999 |
| `designerRate?` | number ≥0 ≤100 |
| `designerBase?` | `ORDER_TOTAL` / `LABOR_FEE` / `LABOR_AND_VISIT` |
| `technicianMode?` | `FIXED` / `RATIO` |
| `technicianFixedAmount?` | number ≥0 ≤999999 |
| `technicianRate?` | number ≥0 ≤100 |
| `technicianBase?` | `ORDER_TOTAL` / `LABOR_FEE` / `LABOR_AND_VISIT` |
| `platformRate?` | number ≥0 ≤100 |
| `enabled?` | bool |
| `urgentCalloutFee?` | number ≥0 ≤999999 |
| `inspectionItems?` | string[] |
| `possibleProblems?` | string[] |
| `quoteRecommendations?` | string[] |

#### CreateTechnicianDto

| 字段 | 类型与约束 |
| --- | --- |
| `name` | string ≤64 字符 |
| `phone` | string ≤24 字符 |
| `city` | string ≤32 字符 |
| `skills` | string[] ≤20 项 |
| `role?` | `TECHNICIAN` / `DESIGNER` / `BOTH` |
| `status?` | `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED` |

#### CreateUserDto

| 字段 | 类型与约束 |
| --- | --- |
| `username` | string |
| `password` | string ≥8 字符 ≤64 字符 |
| `role` | `admin` / `manager` / `finance` / `staff` / `branch` |
| `businessCenterId?` | int ≥1 |

#### CreditRule

| 字段 | 类型与约束 |
| --- | --- |
| `event` | `TECH_REJECT_TASK` / `TECH_CANCEL_AFTER_ACCEPT` / `USER_5_STAR_REVIEW` / `TECH_REQUIRED_COURSE_COMPLETED` |
| `name` | string |
| `points` | number |
| `dailyLimit` | number |
| `enabled` | bool |
| `note` | string |

#### DashboardStatsDto

| 字段 | 类型与约束 |
| --- | --- |
| `totalLeads` | number |
| `newLeads` | number |
| `totalContractAmount` | number |
| `todayReceived` | number |
| `leadsGrowth` | number |
| `contractGrowth` | number |
| `receivedGrowth` | number |
| `statDate` | string |
| `updatedAt` | string |

#### DashboardTodoDto

| 字段 | 类型与约束 |
| --- | --- |
| `pendingOrders` | number |
| `processingOrders` | number |
| `pendingAudits` | number |
| `pendingPayments` | number |
| `recentOrders` | { `id` number，`orderNo` string，`customerName` string，`serviceName` string，`city` string，`amount` number，`status` string，`createdAt` date-time }[] |

#### DashboardTrendDto

| 字段 | 类型与约束 |
| --- | --- |
| `date` | string |
| `leads` | number |
| `received` | number |

#### FinanceOverview

| 字段 | 类型与约束 |
| --- | --- |
| `todayReceived` | number |
| `monthReceived` | number |
| `receivable` | number |
| `refunded` | number |
| `platformIncome` | number |

#### HandleAfterSaleDto

| 字段 | 类型与约束 |
| --- | --- |
| `decision` | `DECLINE` / `REWORK` / `COMPENSATE` |
| `reason?` | string ≤1000 字符 |
| `amount?` | number ≥0.01 |
| `syncRefundId?` | string |
| `previousRefundId?` | string |

#### LeadsReport

| 字段 | 类型与约束 |
| --- | --- |
| `trend` | { `date` string，`count` number }[] |
| `bySource` | { `source` `GOOGLE` / `FACEBOOK` / `REFERRAL` / `WHATSAPP` / `WALK_IN`，`count` number }[] |
| `funnel` | { `stage` `NEW` / `CONTACTED` / `QUOTED` / `WON` / `LOST`，`count` number }[] |
| `byCity` | { `city` string，`count` number }[] |
| `total` | number |
| `conversionRate` | number |

#### LoginDto

| 字段 | 类型与约束 |
| --- | --- |
| `username` | string ≥1 字符 ≤64 字符 |
| `password` | string ≥6 字符 ≤64 字符 |
| `newPassword?` | string ≥8 字符 ≤64 字符 |

#### LoginResult

| 字段 | 类型与约束 |
| --- | --- |
| `accessToken` | string |
| `tokenType` | `Bearer` |
| `expiresIn` | string |
| `user` | [AuthUser](#authuser) |

#### ManagementRecordDto

| 字段 | 类型与约束 |
| --- | --- |
| `data` | { 任意键 → JSON } |

#### OrderSummary

| 字段 | 类型与约束 |
| --- | --- |
| `PENDING` | number |
| `PROCESSING` | number |
| `COMPLETED` | number |
| `CANCELLED` | number |
| `ALL` | number |
| `PENDING_REVIEW` | number |

#### OrderView

| 字段 | 类型与约束 |
| --- | --- |
| `id` | number |
| `orderNo` | string |
| `customerName` | string |
| `status` | `PENDING` / `PROCESSING` / `COMPLETED` / `CANCELLED` |
| `createdAt` | date-time |
| `updatedAt` | date-time |
| `phone` | string |
| `serviceName` | string |
| `category` | `AIRCON` / `PLUMBING` / `ELECTRICAL` / `CLEANING` / `FURNITURE` / `APPLIANCE` |
| `city` | string |
| `address` | string |
| `technicianName` | string 或 null |
| `customerId` | string 或 null |
| `technicianId` | number 或 null |
| `mobileData` | JSON |
| `taskData` | JSON |
| `scheduledAt` | date-time 或 null |
| `amount` | number |
| `requiredSkills` | string[] |
| `canDispatchConstruction` | bool |
| `quotePreview?` | { `discount` number，`payable` number，`payments` { `id` `material` / `first` / `final`，`name` { `zh` `首付款` / `二期材料付款` / `尾款`，`en` `First payment` / `Material payment` / `Final payment`，`ms` `Bayaran pertama` / `Bayaran bahan` / `Bayaran akhir` }，`percent` number，`amount` number，`status` string }[] 或 { `id` string，`name` { `en` string，`ms` string，`zh` string，`zh-CN` string }，`amount` number，`status` string }[] } |

#### PageResultAppUserView

| 字段 | 类型与约束 |
| --- | --- |
| `list` | [AppUserView](#appuserview)[] |
| `total` | number |
| `page` | number |
| `pageSize` | number |

#### PageResultOrderView

| 字段 | 类型与约束 |
| --- | --- |
| `list` | [OrderView](#orderview)[] |
| `total` | number |
| `page` | number |
| `pageSize` | number |

#### PageResultPaymentView

| 字段 | 类型与约束 |
| --- | --- |
| `list` | [PaymentView](#paymentview)[] |
| `total` | number |
| `page` | number |
| `pageSize` | number |

#### PageResultServiceView

| 字段 | 类型与约束 |
| --- | --- |
| `list` | [ServiceView](#serviceview)[] |
| `total` | number |
| `page` | number |
| `pageSize` | number |

#### PageResultTechnicianView

| 字段 | 类型与约束 |
| --- | --- |
| `list` | [TechnicianView](#technicianview)[] |
| `total` | number |
| `page` | number |
| `pageSize` | number |

#### PageResultUserView

| 字段 | 类型与约束 |
| --- | --- |
| `list` | [UserView](#userview)[] |
| `total` | number |
| `page` | number |
| `pageSize` | number |

#### PaymentView

| 字段 | 类型与约束 |
| --- | --- |
| `id` | number |
| `receiptNo` | string |
| `orderNo` | string |
| `customerName` | string |
| `method` | `CASH` / `BANK_TRANSFER` / `FPX` / `CARD` / `EWALLET` |
| `status` | `SUCCESS` / `PENDING` / `REFUNDED` |
| `paidAt` | date-time |
| `amount` | number |

#### QueryAppUserDto

| 字段 | 类型与约束 |
| --- | --- |
| `kind?` | `customer` / `worker` |
| `page?` | int ≥1 默认 1 |
| `pageSize?` | int ≥1 ≤100 默认 10 |
| `keyword?` | string ≤64 字符 |

#### QueryOrderDto

| 字段 | 类型与约束 |
| --- | --- |
| `status?` | `PENDING` / `PROCESSING` / `COMPLETED` / `CANCELLED` |
| `city?` | string ≤32 字符 |
| `review?` | `pending` |
| `page?` | int ≥1 默认 1 |
| `pageSize?` | int ≥1 ≤100 默认 10 |
| `keyword?` | string ≤64 字符 |

#### QueryPaymentDto

| 字段 | 类型与约束 |
| --- | --- |
| `method?` | `CASH` / `BANK_TRANSFER` / `FPX` / `CARD` / `EWALLET` |
| `status?` | `SUCCESS` / `PENDING` / `REFUNDED` |
| `startDate?` | string |
| `endDate?` | string |
| `page?` | int ≥1 默认 1 |
| `pageSize?` | int ≥1 ≤100 默认 10 |
| `keyword?` | string ≤64 字符 |

#### QueryServiceDto

| 字段 | 类型与约束 |
| --- | --- |
| `businessType?` | `REPAIR` / `RENOVATION` |
| `categoryId?` | string ≤32 字符 |
| `category?` | `AIRCON` / `PLUMBING` / `ELECTRICAL` / `CLEANING` / `FURNITURE` / `APPLIANCE` |
| `page?` | int ≥1 默认 1 |
| `pageSize?` | int ≥1 ≤100 默认 10 |
| `keyword?` | string ≤64 字符 |

#### QueryTechnicianDto

| 字段 | 类型与约束 |
| --- | --- |
| `status?` | `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED` |
| `role?` | `TECHNICIAN` / `DESIGNER` / `BOTH` |
| `city?` | string ≤32 字符 |
| `page?` | int ≥1 默认 1 |
| `pageSize?` | int ≥1 ≤100 默认 10 |
| `keyword?` | string ≤64 字符 |

#### QueryUserDto

| 字段 | 类型与约束 |
| --- | --- |
| `role?` | `admin` / `manager` / `finance` / `staff` / `branch` |
| `page?` | int ≥1 默认 1 |
| `pageSize?` | int ≥1 ≤100 默认 10 |
| `keyword?` | string ≤64 字符 |

#### ReassignOrderDto

| 字段 | 类型与约束 |
| --- | --- |
| `replacementId` | int ≥1 |
| `technicianId` | int ≥1 |
| `reason` | string ≥1 字符 ≤200 字符 |

#### RegionDistributionDto

| 字段 | 类型与约束 |
| --- | --- |
| `city` | string |
| `cityName` | string |
| `cityCn` | string |
| `state` | string |
| `coord` | number[] ≥2 项 ≤2 项 |
| `leads` | number |
| `orders` | number |
| `amount` | number |
| `ratio` | number |

#### RevenueReport

| 字段 | 类型与约束 |
| --- | --- |
| `monthly` | { `month` string，`contract` number，`received` number }[] |
| `byCategory` | { `category` string，`amount` number，`orders` number }[] |
| `byCity` | { `city` string，`amount` number }[] |

#### ReviewOrderRefundDto

| 字段 | 类型与约束 |
| --- | --- |
| `decision` | `approved` / `rejected` |

#### ReviewWithdrawalDto

| 字段 | 类型与约束 |
| --- | --- |
| `status` | `PAID` / `REJECTED` |
| `note?` | string ≤500 字符 |

#### RoleMenus

| 字段 | 类型与约束 |
| --- | --- |
| `role` | `admin` / `manager` / `finance` / `staff` / `branch` |
| `menus` | string[] |
| `assignableMenus` | string[] |

#### ServiceAreaView

| 字段 | 类型与约束 |
| --- | --- |
| `city` | string |
| `serviceCount` | number |
| `technicianCount` | number |
| `orderCount` | number |

#### ServiceCategoryView

| 字段 | 类型与约束 |
| --- | --- |
| `categoryId` | string |
| `name` | { 任意键 → string } |
| `color` | string |
| `itemCount` | number |
| `enabledCount` | number |
| `minPrice` | number |
| `maxPrice` | number |
| `orderCount` | number |

#### ServiceView

| 字段 | 类型与约束 |
| --- | --- |
| `name` | string |
| `id` | number |
| `createdAt` | date-time |
| `category` | `AIRCON` / `PLUMBING` / `ELECTRICAL` / `CLEANING` / `FURNITURE` / `APPLIANCE` |
| `mobileData` | JSON |
| `enabled` | bool |
| `code` | string |
| `categoryId` | string 或 null |
| `durationMin` | number |
| `cities` | string[] |
| `urgentCalloutFee` | number |
| `inspectionItems` | string[] |
| `possibleProblems` | string[] |
| `quoteRecommendations` | string[] |
| `basePrice` | number |
| `nameEn` | string |
| `localizedContent` | JSON |
| `summary` | string |
| `description` | string |
| `businessType` | string |
| `fulfillmentMode` | string |
| `skills` | string[] |
| `coverImage` | string |
| `images` | string[] |
| `detailImages` | string[] |
| `originalPrice` | number 或 null |
| `defaultVisitFee` | number |
| `warranty` | string |
| `popular` | bool |
| `homeSection` | string |
| `homeShortcut` | bool |
| `homeShortcutBadge` | string |
| `homeShortcutIcon` | string |
| `homeSort` | number 或 null |
| `homeBadge` | string |
| `features` | string[] |
| `bookingSteps` | string[] |
| `storeIds` | number[] |
| `acceptanceItems` | string[] |
| `acceptanceIssueOptions` | string[] |
| `paymentNodes` | { `name` string，`percent` number }[] |
| `laborFee` | number |
| `designerMode` | `FIXED` / `RATIO` |
| `designerFixedAmount` | number |
| `designerRate` | number |
| `designerBase` | `ORDER_TOTAL` / `LABOR_FEE` / `LABOR_AND_VISIT` |
| `technicianMode` | `FIXED` / `RATIO` |
| `technicianFixedAmount` | number |
| `technicianRate` | number |
| `technicianBase` | `ORDER_TOTAL` / `LABOR_FEE` / `LABOR_AND_VISIT` |

#### SettlementView

| 字段 | 类型与约束 |
| --- | --- |
| `technicianId` | number |
| `technicianName` | string |
| `orderCount` | number |
| `grossAmount` | number |
| `commission` | number |
| `payable` | number |
| `status` | `PENDING` / `SETTLED` / `WITHDRAWING` |

#### SettleTechnicianDto

| 字段 | 类型与约束 |
| --- | --- |
| `technicianId` | int >0 |
| `expectedPayable` | number >0 |

#### StatementView

| 字段 | 类型与约束 |
| --- | --- |
| `month` | string |
| `orderCount` | number |
| `contractAmount` | number |
| `receivedAmount` | number |
| `refundedAmount` | number |
| `collectionRate` | number |

#### TechnicianDetail

| 字段 | 类型与约束 |
| --- | --- |
| `overview` | { `centerName` string，`registeredAt` date-time，`emergencyContact` string，`completionRate` number 或 null，`creditGrade` string，`creditScore` number 或 null } |
| `insurance` | { `status` `PENDING` / `REJECTED` / `APPROVED`，`provider` string，`validUntil` string，`photos` string[] } 或 null |
| `exams` | { `courseId` string，`name` JSON，`score` number，`passed` bool，`takenAt` string }[] |
| `accountLinked` | bool |
| `orders` | { `id` number，`orderNo` string，`serviceName` string，`customerName` string，`serviceType` string，`centerName` string，`progressNote` string，`status` `PENDING` / `PROCESSING` / `COMPLETED` / `CANCELLED`，`taskStatus` string，`scheduledAt` date-time 或 null，`createdAt` date-time }[] |
| `reviews` | { `orderNo` string，`serviceName` string，`rating` number，`comment` string，`reviewedAt` string }[] |
| `identity` | { `name` string，`idType` string，`maskedId` string，`status` `PENDING` / `REJECTED` / `APPROVED`，`submittedAt` string，`verifiedAt` string，`rejectReason` string，`photos` string[] } 或 null |
| `certificates` | { `id` string，`name` JSON，`kind` string，`number` string，`status` `PENDING` / `REJECTED` / `APPROVED`，`validUntil` string，`submittedAt` string，`rejectReason` string，`photos` string[] }[] |
| `courses` | { `id` string，`name` JSON，`type` string，`progress` number，`chapterCount` number，`watchedCount` number，`completed` bool，`examPassed` bool，`practicalStatus` string，`practicalAt` string，`certificateNumber` string }[] |
| `profile` | { `name` string，`id` number，`status` `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED`，`phone` string，`city` string，`skills` string[]，`role` `TECHNICIAN` / `DESIGNER` / `BOTH`，`orderCount` number，`joinedAt` date-time，`rating` number } |

#### TechnicianView

| 字段 | 类型与约束 |
| --- | --- |
| `name` | string |
| `id` | number |
| `status` | `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED` |
| `phone` | string |
| `city` | string |
| `skills` | string[] |
| `role` | `TECHNICIAN` / `DESIGNER` / `BOTH` |
| `orderCount` | number |
| `joinedAt` | date-time |
| `rating` | number |

#### Ticket

| 字段 | 类型与约束 |
| --- | --- |
| `id` | string |
| 其他字段 | JSON |

#### UpdateAppUserDto

| 字段 | 类型与约束 |
| --- | --- |
| `blocked?` | bool |

#### UpdateBusinessCenterDto

| 字段 | 类型与约束 |
| --- | --- |
| `name?` | string ≥1 字符 ≤64 字符 |
| `manager?` | string ≥1 字符 ≤64 字符 |
| `city?` | string ≥1 字符 ≤32 字符 |
| `serviceArea?` | string ≥1 字符 ≤120 字符 |
| `latitude?` | number ≥-90 ≤90 |
| `longitude?` | number ≥-180 ≤180 |
| `status?` | `OPEN` / `CLOSED` |

#### UpdateOrderStatusDto

| 字段 | 类型与约束 |
| --- | --- |
| `status` | `CANCELLED` |

#### UpdateRoleMenusDto

| 字段 | 类型与约束 |
| --- | --- |
| `menus` | string[] |

#### UpdateServiceDto

| 字段 | 类型与约束 |
| --- | --- |
| `localizedContent?` | { 任意键 → JSON } |
| `name?` | string ≤64 字符 |
| `nameEn?` | string ≤64 字符 |
| `categoryId?` | string ≤32 字符 |
| `category?` | `AIRCON` / `PLUMBING` / `ELECTRICAL` / `CLEANING` / `FURNITURE` / `APPLIANCE` |
| `basePrice?` | number ≥0 ≤999999 |
| `durationMin?` | int ≥10 ≤10000 |
| `cities?` | string[] ≤20 项 |
| `summary?` | string ≤200 字符 |
| `description?` | string ≤4000 字符 |
| `businessType?` | string ≤32 字符 |
| `fulfillmentMode?` | string ≤32 字符 |
| `skills?` | string ≤32 字符[] ≤20 项 |
| `coverImage?` | string ≤500 字符 |
| `images?` | string ≤500 字符[] ≤9 项 |
| `detailImages?` | string ≤500 字符[] ≤30 项 |
| `originalPrice?` | number ≥0 ≤999999 |
| `defaultVisitFee?` | number ≥0 ≤999999 |
| `warranty?` | string ≤64 字符 |
| `popular?` | bool |
| `homeSection?` | string ≤32 字符 |
| `homeShortcut?` | bool |
| `homeShortcutBadge?` | string ≤8 字符 |
| `homeShortcutIcon?` | string ≤500 字符 |
| `homeSort?` | int ≥0 ≤999 |
| `homeBadge?` | string ≤16 字符 |
| `features?` | string ≤32 字符[] ≤12 项 |
| `bookingSteps?` | string ≤120 字符[] ≤20 项 |
| `storeIds?` | int[] ≤50 项 |
| `paymentNodes?` | { `name` string，`percent` number }[] ≤10 项 |
| `acceptanceItems?` | string[] |
| `acceptanceIssueOptions?` | string[] |
| `laborFee?` | number ≥0 ≤999999 |
| `designerMode?` | `FIXED` / `RATIO` |
| `designerFixedAmount?` | number ≥0 ≤999999 |
| `designerRate?` | number ≥0 ≤100 |
| `designerBase?` | `ORDER_TOTAL` / `LABOR_FEE` / `LABOR_AND_VISIT` |
| `technicianMode?` | `FIXED` / `RATIO` |
| `technicianFixedAmount?` | number ≥0 ≤999999 |
| `technicianRate?` | number ≥0 ≤100 |
| `technicianBase?` | `ORDER_TOTAL` / `LABOR_FEE` / `LABOR_AND_VISIT` |
| `platformRate?` | number ≥0 ≤100 |
| `enabled?` | bool |
| `urgentCalloutFee?` | number ≥0 ≤999999 |
| `inspectionItems?` | string[] |
| `possibleProblems?` | string[] |
| `quoteRecommendations?` | string[] |

#### UpdateTechnicianDto

| 字段 | 类型与约束 |
| --- | --- |
| `name?` | string ≤64 字符 |
| `phone?` | string ≤24 字符 |
| `city?` | string ≤32 字符 |
| `skills?` | string[] |
| `role?` | `TECHNICIAN` / `DESIGNER` / `BOTH` |
| `status?` | `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED` |

#### UpdateTechnicianStatusDto

| 字段 | 类型与约束 |
| --- | --- |
| `status` | `AVAILABLE` / `BUSY` / `PENDING_AUDIT` / `DISABLED` |

#### UpdateUserDto

| 字段 | 类型与约束 |
| --- | --- |
| `role?` | `admin` / `manager` / `finance` / `staff` / `branch` |
| `businessCenterId?` | int ≥1 |
| `password?` | string ≥8 字符 ≤64 字符 |

#### UserView

| 字段 | 类型与约束 |
| --- | --- |
| `id` | number |
| `username` | string |
| `role` | `admin` / `manager` / `finance` / `staff` / `branch` |
| `businessCenterId` | number 或 null |
| `createdAt` | date-time |

#### WorkerExceptionDto

| 字段 | 类型与约束 |
| --- | --- |
| `technicianId` | int ≥1 |
| `reason` | string ≥1 字符 ≤200 字符 |

## 维护与覆盖范围

[返回目录](#目录)

文档覆盖当前 Homfix 服务向各端提供的 HTTP 接口及支付回调。Mock、静态文件、独立工具和第三方供应商自己的 API 不计入数量。动态响应以服务端业务逻辑和 App 读取的字段为依据，实际字段随状态、权限和历史数据变化。

- 固定路由参考 [NestJS 启动配置](../../backend/src/main.ts) 和 [后台请求封装](../../frontend/src/api/)。移动端路由需同时核对 [MobileController](../../backend/src/mobile/mobile.controller.ts)、[个人中心分发](../../backend/src/mobile/mobile-personal.service.ts)和[培训分发](../../backend/src/mobile/mobile-learning.service.ts)。
- 两端调用可从[用户 App](../../../user/src/lib/api/)和[服务人员 App](../../../service-app/src/lib/api/)追踪。推送、位置、版本检查、账号找回和收款账户另有组件直接调用。
- 接口发生变化时，同步更新本文中的接口、字段字典及 OpenAPI 导入文件。本文档为源码快照，示例使用虚构数据，未对生产环境发起请求。
