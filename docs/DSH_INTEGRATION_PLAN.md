# 青云 × DSH Mobile 集成实施基线

> 状态：基础配对、加密隧道与 Session 聊天代码已提交；自动构建通过。真机端到端验收尚未完成。

## 目标

保留青云现有 HTML 页面和 Android WebView 外壳，将 DSH 作为 AI Runtime。青云不复制 DSH Mobile 的整套 UI，而复用其配对、设备认证与加密传输协议，并由青云自己的界面承载阅读、讨论和知识沉淀。

## 当前核对到的上游基线

- Host 插件仓库：`NOirBRight/dsh-mobile-pairing`
- 当前读取到的 Host 插件版本：`@dsh-mobile/pairing 0.1.22`
- 当前插件声明的必需 Tunnel peer：`@dsh-mobile/e2e-tunnel >=0.1.6`
- 插件声明的 DSH Host peer 范围从 `0.1.7-alpha.2` 起，不设固定上限；明确列入兼容性验证清单的版本为 `0.1.7-alpha.2` 与 `0.1.7-rc.1`。未知运行时走 best-effort mount 路径，不能据此保证兼容。
- 配对流程使用五分钟、一次性的 v4 offer；Android QR 深链为 `dsh-mobile://pair`。
- Host Gateway 只监听 loopback；手机通过 QR 中的 Public Endpoint 建立连接。Automatic 模式优先加密 Tunnel，同网 Direct 仅为短时间优化。
- 首配签发的设备凭据持续有效，直至 Host 端撤销。

上游来源：
- https://github.com/NOirBRight/dsh-mobile-pairing
- https://github.com/NOirBRight/dsh-mobile
- https://github.com/NOirBRight/dsh-e2e-tunnel

## 兼容策略

1. 不把某个桌面壳版本号等同于 Harness 内核版本。
2. 不把旧 README 的版本区间硬编码进 APK。
3. 以 Host 插件声明的 peer 范围和实际上游 Client/Tunnel API 为准；对未知内核版本采用能力探测和明确错误提示，不伪造“已连接”。
4. 不要求用户把二维码、设备 Token、密钥或模型 API Key 发给开发者。
5. 不在 APK 内保存模型供应商密钥；优先通过已配对的 DSH Host 处理模型请求。

## 会话 API 接入边界

DSH 的 Host API 不应靠猜测路径或自行拼接内部 RPC。当前 Connection 文档定义了 HTTP POST unary RPC、`/api/remote.mux` 多路复用 WebSocket，以及 `/api/events.mux`、`/api/events.host` 两条下行事件流。青云下一阶段应在已建立的 TunnelClient 之上实现受限的 Fetch/WebSocket carrier adapter，再使用 DSH 官方 Client Connection / API Remote 契约；不要直接假定旧版 `host.describe` 或 `session.create` 路由仍适用。

参考：
- https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/client/connection
- https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/api-gateway.md

## 当前开发进度（2026-11-10）

- [x] Android 原生扫码入口：使用 ZXing 扫描 DSH 配对 QR。
- [x] 接收 `dsh-mobile://pair#offer=...` 深链。
- [x] 校验 scheme、host 和 offer 字段；二维码内容只在内存中暂存，并通过一次性 Bridge 取出。
- [x] 扫码成功与连接成功分开提示；尚未完成握手时不会显示已连接。
- [x] 增加 Android Debug APK 的 GitHub Actions 构建流程。
- [x] 接入 `@dsh-mobile/e2e-tunnel@0.1.6` 客户端代码，调用其 NaCl 握手、Tunnel/Direct 连接与连接状态回调（待 CI 与真机验证）。
- [x] 实现 Android Keystore AES-GCM 加密存储 Host 签发的 Device Token（待真机验证）。
- [x] 按官方 Connection RPC 信封实现 `session/create` 与 `session/prompt` 一元调用，并在青云聊天输入中提交真实 Prompt（待 CI/真机验证）。
- [x] 按官方 Remote mux 帧协议订阅 `session/follow`，读取 opening snapshot 与后续用户/Assistant 消息事件，并在青云界面显示（待真机验证）。
- [x] 复用单一 Session follow 订阅，避免每次发送消息都重新追加整段历史；按事件序号去重，并处理实时用户消息。
- [ ] 最新会话事件去重修复需重新通过 CI，并在真机验证消息往返。
- [ ] 完成会话列表、历史分页、断线后的 cursor repair/重连续接，以及逐 token 流式呈现。

## 实施顺序

1. 复核上游 Android Client、配对深链、Tunnel Client 的公开导出 API 与许可证。
2. 在 Android 侧建立扫码入口、配对状态机和安全凭据存储；复用协议实现，不自创握手。
3. 建立青云 JavaScript Bridge 与原生连接层，提供连接状态、断线重连、会话读写接口。
4. 接入真实 DSH 会话消息流；未连通时明确显示发送失败，不插入假回复。
5. 为书籍导入、阅读讨论、总结、观点确认和知识库持久化建立数据层。
6. 运行自动化测试与 GitHub Actions APK 构建；通过实际设备配对验证后才标记可用。

## 当前限制

青云保留原有 WebView 页面。现有书架、统计、总结和知识图谱数据仍是演示数据；聊天通信代码已接入 DSH Session API，但尚未在真实 Android 设备上完成扫码、握手与消息往返验收，因此暂不发布“端到端已验证”的结论。
