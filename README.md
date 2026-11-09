# 青云 QINGYUN Android（开发版 0.2.0）

青云 Android 工程：保留现有青绿色 WebView 界面，逐步接入 DSH Mobile 的配对与加密会话能力。

## 当前已实现
- 原有首页、书架、总结、思想伙伴、知识库页面保留
- Android 原生 QR 扫码入口（ZXing）
- 支持接收 `dsh-mobile://pair#offer=...` 配对深链
- 只接受 DSH Mobile 配对格式；配对内容只暂存在运行内存中，消费后清空，不写入日志或本地存储
- 未完成握手前明确显示“尚未连接”，不会伪造 AI 回复
- GitHub Actions 自动构建 Debug APK（开发分支也会触发）

## 尚未完成
- `@dsh-mobile/e2e-tunnel` 浏览器端加密握手与 Host 认证
- 设备 Token 的 Android Keystore 加密存储与撤销/续接
- DSH Host API 会话、消息流与真实 AI 回复
- 书籍导入、阅读进度持久化、总结与知识库数据层

上游配对插件当前读取到的版本为 0.1.22，声明 Tunnel peer `@dsh-mobile/e2e-tunnel >=0.1.6`。上游 README 与较新包清单存在版本说明滞后，故青云不照搬旧安装指令，也不把扫码成功当作连接成功。未知 Harness 版本需要实际握手验证。

## 安全说明
请勿把配对二维码、设备 Token、密钥或 DSH 模型凭据发到聊天中。青云不会要求把模型 API Key 写进 APK。

## 自动编译 APK
推送到 `main`、`master` 或 `feature/dsh-mobile-integration` 会触发 GitHub Actions。成功后在仓库 Actions 对应运行记录的 Artifacts 下载 `qingyun-debug-apk`，解压得到 `app-debug.apk`。

当前产物是未签名 Debug 测试包，不是正式发布包。扫码入口已实现，但 DSH 加密握手和 AI 会话仍在开发。
