# 青云 QINGYUN Android（开发版 0.2.0）

青云 Android 工程：保留原有青绿色 WebView 界面，逐步接入 DSH Mobile 配对、加密隧道和 AI 会话。

## 当前已实现（待最新 CI 与真机验收）
- 原有首页、书架、总结、思想伙伴、知识库页面保留
- Android 原生 QR 扫码与 `dsh-mobile://pair#offer=...` 深链接收
- 接入上游 `@dsh-mobile/e2e-tunnel@0.1.6` 的 NaCl 认证 Tunnel / WebRTC Direct 客户端
- 首次配对签发的 Device Token 使用 Android Keystore AES-GCM 加密存储
- 配对 offer 只在运行内存中暂存并一次性消费，不写入日志或本地存储
- 按 DSH Connection RPC 信封实现 `session/create` 与 `session/prompt`，聊天输入可提交真实 Prompt
- 通过 `/api/remote.mux` 订阅 `session/follow`，恢复最近历史中的用户/助手文本，并显示后续持久化 Assistant 回复
- GitHub Actions 自动构建 Debug APK，并在构建前打包上游 Tunnel JS 客户端

## 尚未完成
- 会话列表的完整 UI、历史分页、可靠断线恢复与 cursor repair
- 逐 token 实时呈现（当前以 Assistant 持久化消息事件显示完整回复）
- 多 Host 设备档案、撤销状态同步和完整重连恢复
- EPUB/PDF 导入、阅读进度持久化、总结与知识库数据层

最新 RPC / Session follow 代码仍需最新 CI 构建和真机往返测试；当前不能保证已在用户设备上成功连接或收到真实回复。未通过验收前，青云不会把“已提交”伪装成“AI 已回复”。

## 上游兼容基线
当前读取到的 `@dsh-mobile/pairing` 为 0.1.22，要求 `@dsh-mobile/e2e-tunnel >=0.1.6`。青云使用 Tunnel 0.1.6 的公开客户端 API。上游 README 仍有旧版 Harness 兼容范围说明，因此未知 DSH Runtime 版本必须以实际扫码握手和 Host API 验证为准，不能宣称所有最新版均已验证。

## 安全说明
请勿把配对二维码、Device Token、密钥或 DSH 模型凭据发到聊天中。Device Token 只通过 Android Keystore 加密存储；模型 API Key 不写入 APK。

## 自动编译 APK
推送到 `main`、`master` 或 `feature/dsh-mobile-integration` 会触发 GitHub Actions。成功后在仓库 Actions 对应运行记录的 Artifacts 下载 `qingyun-debug-apk`，解压得到 `app-debug.apk`。

当前产物是未签名 Debug 测试包，不是正式发布包。
