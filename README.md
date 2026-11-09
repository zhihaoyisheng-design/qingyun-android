# 青云 QINGYUN Android（开发版 0.1.0）

青云 Android 第一阶段工程：将青云界面封装为 Android WebView App，提供首页、书架、阅读总结、思想伙伴和个人知识库五个入口。

## 当前版本
- Android 原生启动入口与应用名称「青云 QINGYUN」
- 本地 HTML 页面资源，不依赖网页托管
- JavaScript Bridge 提供 DSH 连接引导和状态提示
- 未连接 DSH 时明确提示消息未发送，不伪造 AI 回复
- GitHub Actions 自动构建 Debug APK

## 尚未完成
- DSH Mobile 扫码配对与设备凭据安全存储
- DSH 会话列表、消息流/WebSocket、会话续接 API
- 书籍导入、文件上传、知识库持久化

DSH Desktop 与 dsh-mobile 插件版本尚未确认。必须按实际版本协议实现配对和会话层，不能猜测接口。请勿分享配对二维码、密钥或设备令牌。

## 自动编译 APK
推送到 main 或 master 后，GitHub Actions 会自动执行构建。也可在仓库 Actions 页面手动运行 Build Qingyun APK。成功后打开对应运行记录，在 Artifacts 下载 qingyun-debug-apk，解压得到 app-debug.apk。

当前生成的是未签名 Debug 测试包，不是正式发布包。DSH 真实配对和 AI 会话尚未接通。
