# 中国大陆 Android 推送

在极光创建两个 Android 应用，包名分别为 `com.homfix.user` 和 `com.homfix.service`。
在华为、小米、荣耀、OPPO、vivo 或魅族开发者平台登记相同包名和正式 APK 签名，
开通订单类通知通道，再把厂商服务端凭据填到对应的极光应用。实际支持的机型以开通的厂商通道为准。

- 用户端和技师端的 EAS Android 构建环境各配置自己的 `JPUSH_APP_KEY`。
  `JPUSH_ANDROID_VENDORS` 是官方 Expo 插件的厂商选项 JSON，可包含
  `huawei`、`xiaomi`、`honor`、`oppo`、`vivo`、`meizu`。
  华为的 `agconnectServicesFile` 必须指向构建时可读的配置文件。
- 后端容器配置 `JPUSH_USER_APP_KEY`、`JPUSH_USER_MASTER_SECRET`、
  `JPUSH_WORKER_APP_KEY` 和 `JPUSH_WORKER_MASTER_SECRET`。
  MasterSecret 只放在后端环境，构建环境和客户端都不需要。
- 后端默认使用 `orders` 通知渠道。厂商要求不同的审核渠道 ID 或分类时，
  用 `JPUSH_USER_VENDOR_OPTIONS` 与 `JPUSH_WORKER_VENDOR_OPTIONS` 填写极光
  `options.third_party_channel` 对象；若要覆盖全局渠道，可分别配置
  `JPUSH_USER_CHANNEL_ID` 和 `JPUSH_WORKER_CHANNEL_ID`。

部署后端并重打两端 APK。在对应品牌真机登录并允许通知，确认极光侧登记了厂商
Token。用测试订单触发一条用户端订单动态和一条技师端派单，在后台、锁屏和冷启动
分别验收显示及点击跳转。极光返回发送成功只代表服务端受理，送达以真机和厂商路由为准。

[极光 Expo 接入](https://github.com/jpush/jpush-react-native/blob/master/documents/Expo-integration.md)
· [厂商通道配置](https://docs.jiguang.cn/jpush/client/Android/android_3rd_param)
· [服务端推送参数](https://docs.jiguang.cn/jpush/server/push/rest_api_v3_push)
