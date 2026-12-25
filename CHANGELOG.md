# Changelog / 更新日志

## v0.1.0 — 2026-12-25

- 首个 Node.js npm 包版本，包名为 `hitcronet`。
- 提供 Cronet 原生 Node-API addon、Promise 请求、Session、请求体、JSON、表单和 multipart 上传。
- 支持重定向、超时、AbortSignal 取消、响应按块流式读取、文件下载和 WebSocket 文本/二进制通信。
- 提供 `RetryConfig`、退避、`Retry-After`、方法限制和状态码限制。
- 提供 TLS、JA3、JA4、ClientHello 和 HTTP/2 配置校验。
- 包含 macOS arm64、Linux x64、Windows x64 的 Cronet 145.0.7632.218 动态库。
- 提供浏览器 profile 查询、注册和随机选择，以及 `requests` 兼容导出。
- macOS arm64 原生回归：13 passed、0 failed、0 skipped。

Initial Node.js npm release. It includes the Cronet Node-API addon, Promise
requests, reusable sessions, uploads, redirects, retries, cancellation,
on-demand streaming, downloads, WebSocket text/binary messaging, TLS/JA3/JA4
validation, HTTP/2 configuration, browser profiles, and bundled Cronet
libraries for macOS arm64, Linux x64, and Windows x64.
