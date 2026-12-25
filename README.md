<div align="center">

# 🌐 hitcronet

### 基于 Chromium Cronet 网络栈的 Node.js HTTP 客户端

**Promise 请求 · Session 会话 · 流式传输 · 文件上传 · WebSocket**<br>
**TLS / JA3 / JA4 指纹配置 · HTTP/2 配置 · 原生 Node-API addon**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Cronet](https://img.shields.io/badge/Cronet-145.0.7632.218-4285F4?logo=googlechrome&logoColor=white)](https://chromium.googlesource.com/chromium/src/+/main/components/cronet/)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)
[![已打包平台](https://img.shields.io/badge/已打包-macOS%20arm64%20%7C%20Linux%20x64%20%7C%20Windows%20x64-2ea44f)](#-平台与安装)

[安装](#-安装) · [English](README_EN.md) · [快速开始](#-快速开始) · [API](#-api-速查) · [指纹配置](#-tls-ja3ja4-与浏览器样本) · [测试](#-开发与回归)

</div>

## 🌟 项目介绍

`hitcronet` 是 [Python 版 hitcronet](https://github.com/mr-keras/hitcronet) 的 Node.js 实现。它通过 Node-API addon 调用 Chromium Cronet 动态库，提供普通 Promise 请求、长期会话、按需流式响应、上传、重试和 WebSocket。

包内包含 macOS arm64、Linux x64 和 Windows x64 的 Cronet 动态库。安装时只编译一个很小的 Node-API addon，运行时自动选择当前系统和 CPU 对应的 Cronet 库。

```text
JavaScript / TypeScript
        │
        ├─ get() / post() / requests → 单次请求与兼容入口
        └─ Client / AsyncClient / Session → 可复用客户端
                         ↓
                  Node-API addon
                         ↓
              Chromium Cronet + BoringSSL
```

它是 HTTP 客户端，不执行页面 JavaScript，也不提供 DOM、浏览器渲染或 Cookie 自动持久化到磁盘。浏览器 profile 是握手和请求参数样本，不等于完整浏览器仿真，也不保证任何站点的检测结果。

## ✨ 功能支持一览

| 分类 | 支持内容 | Node.js 用法 |
| :-- | :-- | :-- |
| 请求接口 | GET、HEAD、POST、PUT、PATCH、DELETE、OPTIONS、通用 `request()` | `client.get()`、`request()`、`get()` |
| 会话复用 | Cookie、默认 headers、base URL、连接和 Engine 复用 | `Client`、`Session`、`session()` |
| HTTP 协议 | HTTP/1.1、HTTP/2；Cronet 可按服务端和网络协商 QUIC/HTTP/3 | `response.protocol`、`enableHttp2`、`enableQuic` |
| 请求体 | 原始 `Buffer`、字符串、表单对象、JSON | `body`、`data`、`json` |
| 上传 | multipart 字段和文件 | `files` |
| 响应 | 状态、原因、Headers、Buffer、文本、JSON、ArrayBuffer | `Response` |
| 流式响应 | 真正按需读取、提前关闭、逐行读取、保存到文件 | `stream: true`、`aiterContent()`、`save()` |
| 重定向 | 跟随开关和最大跳转次数 | `followRedirects`、`maxRedirects` |
| 重试 | 退避、Retry-After、状态码和方法限制 | `RetryConfig`、`retry` |
| 超时与取消 | 请求总超时、AbortSignal 取消、WebSocket 接收超时 | `timeout`、`signal` |
| 代理 | Cronet 代理规则和显式直连 | `proxy`，例如 `DIRECT` |
| TLS | TLS 选项、JA3、JA4、ClientHello 解析 | `TLSConfig`、`JA3Fingerprint`、`JA4Fingerprint` |
| HTTP/2 指纹 | SETTINGS、窗口更新、伪头顺序、HEADERS 优先级 | `HTTP2Config` |
| 浏览器样本 | 内置 profile、读取、注册、随机选择 | `availableProfiles()`、`getProfile()` |
| WebSocket | `ws://` / `wss://`、文本、二进制、Origin、子协议 | `client.websocket()` |
| 原生生命周期 | 重复关闭、请求清理、WebSocket 清理 | `close()`、`aclose()` |

实际协议由 Cronet、服务端、代理和网络条件决定。`enableQuic` 默认开启，但是否得到 `h3` 取决于服务端 Alt-Svc、UDP 可达性和证书验证；`HTTP2Config` 只影响 h2，不会改写 QUIC transport parameters 或 HTTP/3 SETTINGS。

## 📦 安装

需要 Node.js 20 或更高版本，以及可用的 C++17 编译器。npm 安装阶段会执行 `scripts/build-native.js` 编译 Node-API addon：

```sh
npm install hitcronet
```

包内已经带有 Cronet 动态库，不需要单独下载 Cronet 或设置库路径。正常使用时只需要 `npm install hitcronet`。如果 npm 使用 `--ignore-scripts`，addon 不会生成，运行时会报加载错误。

### 平台与架构

| 平台 | 包内动态库 | 说明 |
| :-- | :-- | :-- |
| macOS arm64 | `vendor/macos-arm64/*.dylib` | 当前仓库已完成真实 Cronet 回归 |
| Linux x64 | `vendor/linux-x64/*.so` | 包内提供，需在目标 Linux 机器编译 addon |
| Windows x64 | `vendor/windows-x64/*.dll` | 包内提供，需使用 MSVC `cl.exe` 或兼容工具链编译 addon |

当前发布包不包含 macOS x64、Linux arm64 或 Windows arm64 动态库。Node 进程架构必须与平台目录匹配。

### 自定义 Cronet 库

可以在创建客户端时传入自定义动态库路径：

```js
import { Client } from 'hitcronet';

const client = new Client({
  libraryPath: '/opt/cronet/libcronet.custom.dylib',
});
await client.close();
```

自定义库必须导出本项目原生绑定使用的 Cronet C API；第三方动态库和 profile 数据的许可证见 [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt)。

## 🚀 快速开始

### 单次请求

```js
import { get } from 'hitcronet';

const response = await get('https://example.com', { timeout: 30_000 });
response.raiseForStatus();
console.log(response.status, response.protocol, response.text);
```

单次入口会自动创建并关闭临时客户端。非流式响应可以直接读取；流式响应读完或调用 `response.close()` 后才会释放底层请求。

### 复用 Client

```js
import { Client } from 'hitcronet';

const client = new Client({
  baseUrl: 'https://example.com/api',
  timeout: 30_000,
  headers: { accept: 'application/json' },
  cookies: { language: 'zh-CN' },
  proxy: 'DIRECT',
});

try {
  const response = await client.get('/status', { params: { detail: 1 } });
  response.raiseForStatus();
  console.log(response.json());
} finally {
  await client.close();
}
```

`AsyncClient` 与 `Client` 共享相同的 Promise API，并提供 `aclose()`；`Session` 是 `Client` 的兼容别名。

### `requests` 兼容入口

```js
import { requests } from 'hitcronet';

const response = await requests.get('https://example.com', {
  headers: { accept: 'application/json' },
});
console.log(response.status, response.text);

const session = requests.session({ profile: 'chrome158' });
try {
  const result = await session.post('https://example.com/api', {
    json: { message: '你好' },
  });
  console.log(result.status);
} finally {
  await session.close();
}
```

`requests` 导出的是 JavaScript 兼容入口，不是 Python `requests` 的完整移植。它提供 `request`、`get`、`head`、`post`、`put`、`patch`、`delete`、`options` 和 `session`。

## 📚 API 速查

### 顶层导出

```js
import {
  request, get, head, post, put, patch, del, options,
  Client, AsyncClient, Session, Response,
  RetryConfig, TLSConfig, HTTP2Config,
  JA3Fingerprint, JA4Fingerprint, ClientHello,
  WebSocket, AsyncWebSocket, requests,
  availableProfiles, getProfile, registerProfile,
} from 'hitcronet';
```

| 名称 | 作用 |
| :-- | :-- |
| `get()` / `post()` / `request()` | 自动管理临时客户端的单次 Promise 请求 |
| `Client` | 可复用的 Cronet 客户端，支持流式响应、下载和 WebSocket |
| `AsyncClient` | `Client` 的异步语义别名，提供 `aclose()` |
| `Session` / `session()` | 复用 headers、Cookie、代理和 Cronet Engine |
| `Response` | 状态、Headers、Buffer、JSON、流式读取和文件保存 |
| `RetryConfig` | 请求重试预算、退避和 Retry-After |
| `TLSConfig` | TLS、JA3、JA4 和扩展握手配置 |
| `HTTP2Config` | HTTP/2 SETTINGS 和伪头配置 |
| `availableProfiles()` / `getProfile()` / `registerProfile()` | 管理浏览器样本 |
| `HitCronetError`、`RequestError`、`RequestTimeout`、`RequestCancelled`、`HTTPError` | 错误类型 |

### 请求参数

`Client` 构造参数：

- `timeout`：请求总超时，默认 `30000` 毫秒。
- `headers`、`cookies`、`baseUrl`：默认请求头、Cookie 和相对 URL 基础地址。
- `proxy`：Cronet 代理规则；传 `DIRECT` 可显式直连。
- `verify`：是否校验证书，默认由 Cronet 校验。
- `profile`、`random`、`userAgent`：选择样本或设置 User-Agent。
- `tls`、`http2`：`TLSConfig` / `HTTP2Config` 或对应原始配置。
- `enableQuic`、`enableHttp2`、`enableBrotli`：协议和压缩开关。
- `followRedirects`、`maxRedirects`：重定向策略，默认跟随、最多 10 次。
- `retry`：`RetryConfig`、非负整数，或 `null` 禁用请求重试。
- `libraryPath`：自定义 Cronet 动态库路径。

请求级参数：

- `params`：查询参数。
- `headers`：覆盖本次请求的 headers。
- `body`：原始字符串或 `Buffer`。
- `data`：对象编码为 `application/x-www-form-urlencoded`，字符串和 Buffer 按原样发送。
- `json`：JSON 序列化并设置 `application/json`。
- `files`：multipart 文件对象；每个值可以是 Buffer、字符串或 `{ content, filename, contentType }`。
- `stream`：设为 `true` 后按需读取响应体。
- `timeout`、`followRedirects`、`maxRedirects`、`retry`：覆盖客户端默认值。
- `signal`：标准 `AbortSignal`。

### 请求体与上传

```js
import { Client } from 'hitcronet';

const client = new Client({ proxy: 'DIRECT' });
try {
  await client.post('https://example.com/json', { json: { id: 1 } });
  await client.post('https://example.com/form', { data: { a: '1', tag: 'node' } });
  await client.put('https://example.com/raw', { body: Buffer.from('raw bytes') });
  await client.post('https://example.com/upload', {
    data: { title: 'photo' },
    files: {
      file: {
        content: Buffer.from('file bytes'),
        filename: 'photo.txt',
        contentType: 'text/plain',
      },
    },
  });
} finally {
  await client.close();
}
```

### Response 与状态处理

```js
const response = await client.get('https://example.com/data');
console.log(response.status, response.statusCode, response.reason);
console.log(response.url, response.protocol);
console.log(response.headers.get('content-type'));
console.log(response.text);              // 已缓冲响应
console.log(response.json());
console.log((await response.bytes()).length);
response.raiseForStatus();               // 4xx/5xx 抛出 HTTPError
```

常用属性和方法：`ok`、`status`、`statusCode`、`reason`、`url`、`protocol`、`headers`、`body`、`content`、`text`、`json()`、`bytes()`、`textAsync()`、`arrayBuffer()`、`getHeader()`、`iterContent()`、`iterLines()`、`aiterContent()`、`save()`、`close()`、`raiseForStatus()`。

### 真正按块流式读取与下载

```js
const response = await client.get('https://example.com/large.bin', {
  stream: true,
});
try {
  for await (const chunk of response.aiterContent(64 * 1024)) {
    // chunk 是 Buffer；下一块只会在调用方继续读取后请求
    process.stdout.write(`received ${chunk.length} bytes\n`);
  }
} finally {
  await response.close();
}

await client.download(
  'https://example.com/archive.zip',
  './archive.zip',
  { timeout: 60_000 },
);
```

网络流只能由一个 reader 消费。提前退出时调用 `response.close()`；`aiterContent()` 在正常结束或异常退出时也会关闭流。缓冲响应可以使用同步迭代器 `iterContent()` 和 `iterLines()`。

### Cookie、重定向与 base URL

```js
const client = new Client({
  baseUrl: 'https://example.com/api/',
  cookies: { language: 'zh-CN' },
  followRedirects: true,
  maxRedirects: 10,
});
const response = await client.get('/login');
```

客户端会把初始 Cookie 放入请求，并保存响应中的 `Set-Cookie`。Cookie 只在当前 Client/Session 内存中存在。重定向默认跟随，可以在客户端或单次请求中设置 `followRedirects: false` 和 `maxRedirects`。

## 🔁 请求重试

重试默认关闭。传入 `RetryConfig` 后才会启用：

```js
import { Client, RetryConfig } from 'hitcronet';

const retry = new RetryConfig({
  maxRetries: 3,
  backoffFactor: 0.5,
  maxDelay: 10,
  allowedMethods: ['GET', 'HEAD', 'OPTIONS'],
  statusCodes: [429, 502, 503, 504],
  respectRetryAfter: true,
});

const client = new Client({ retry, timeout: 30_000 });
try {
  const response = await client.get('https://example.com/api');
  console.log(response.retryCount);
  await client.post('https://example.com/api', { retry: null });
} finally {
  await client.close();
}
```

默认安全方法是 `GET`、`HEAD`、`OPTIONS`、`PUT`、`DELETE`。`POST` 和 `PATCH` 需要显式加入 `allowedMethods`，并确认业务允许重复提交。状态码重试支持 `429`、`502`、`503`、`504`；退避为指数退避并受 `maxDelay` 限制，`Retry-After` 可以覆盖等待时间。证书错误、主动取消和参数错误不会被重试。最终状态码会返回最后一次响应，网络错误则抛出最后一次错误。

## ⏱️ 超时与取消

```js
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 100);
try {
  await client.get('https://example.com/slow', {
    timeout: 5_000,
    signal: controller.signal,
  });
} catch (error) {
  if (error.name === 'RequestCancelled') console.log('request cancelled');
} finally {
  clearTimeout(timer);
}
```

`timeout` 的单位是毫秒。取消后底层 Cronet 请求会被终止，并抛出 `RequestCancelled`；超时抛出 `RequestTimeout`。

## 🔐 TLS、JA3/JA4 与浏览器样本

### TLS 配置

```js
import { Client, TLSConfig } from 'hitcronet';

const tls = new TLSConfig({
  cipherSuites: ['TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256'],
  curves: ['X25519', 'P-256'],
  alpn: ['h2', 'http/1.1'],
  permuteExtensions: false,
});

const client = new Client({ tls, proxy: 'DIRECT' });
try {
  console.log((await client.get('https://example.com')).protocol);
} finally {
  await client.close();
}
```

### JA3 / JA4 原始字段

哈希只能用于比较，不能恢复原始套件和扩展顺序。传入原始 JA3 或 JA4 字符串：

```js
import { Client, JA3Fingerprint, TLSConfig } from 'hitcronet';

const rawJA3 = '771,4865-4866-4867,0-5-10-11-13-16-43-51,29-23,0';
const parsed = JA3Fingerprint.parse(rawJA3);
console.log(parsed.hash, parsed.normalizedHash);

const client = new Client({ tls: TLSConfig.fromJA3(rawJA3) });
```

也可以使用 `JA4Fingerprint.parse()`、`TLSConfig.fromJA4()` 或 `TLSConfig.fromFingerprint()`。`ClientHello.fromBytes()` 用于从 TLS handshake record 解析 JA3/JA4 所需字段。配置会校验套件、扩展、曲线、签名算法、ALPN 和版本关系，非法组合会立即抛错。

### HTTP/2 配置

```js
import { Client, HTTP2Config } from 'hitcronet';

const http2 = HTTP2Config.fromAkamai(
  '1:65536;2:0;4:6291456;6:262144|15663105|0|m,a,s,p',
);
const client = new Client({ http2 });
```

`HTTP2Config` 控制 SETTINGS、连接窗口更新、伪头顺序和 HEADERS 优先级。独立 PRIORITY 帧不支持；配置只在协商 h2 时生效。

### 内置 profile

```js
import { availableProfiles, getProfile, registerProfile, Client } from 'hitcronet';

console.log(availableProfiles());
const chrome = getProfile('chrome158');
registerProfile('my-browser', chrome);

const client = new Client({
  profile: 'chrome158',
  userAgent: chrome.user_agent,
});
```

`profile` 用于加载和选择内置样本，并应用样本中的 User-Agent。需要把样本的原始 JA3/JA4 和 HTTP/2 字段送入 Cronet 时，可以显式组合：

```js
const profile = getProfile('chrome158');
const client = new Client({
  userAgent: profile.user_agent,
  tls: TLSConfig.fromFingerprint(profile),
  http2: HTTP2Config.fromAkamai(profile.akamai_text),
});
```

`getProfile()` 返回独立对象，修改不会改变内置数据。`registerProfile()` 只在当前进程注册，不写磁盘。`random: true` 会从可用样本中选择一个 profile；随机选择在客户端初始化时完成。

## 🔌 WebSocket

```js
const ws = client.websocket('wss://example.com/socket', {
  subprotocols: ['chat'],
  origin: 'https://example.com',
  headers: { 'x-client': 'hitcronet' },
  timeout: 5_000,
});

await ws.ready();
await ws.send('hello');
console.log(await ws.recv(5_000));
await ws.send(Buffer.from([0, 1, 2]));
console.log(await ws.recv(5_000));
await ws.close(1000, 'done');
```

支持文本和 `Uint8Array`/Buffer 二进制消息。`recv(timeout)` 返回字符串或 Buffer；超时抛 `RequestTimeout`，远端关闭抛 `WebSocketClosed`。WebSocket 复用客户端的 Cronet Engine、代理、证书和 headers。

## 🧹 生命周期与错误

推荐使用 `try/finally`，确保客户端、响应流和 WebSocket 被关闭：

```js
const client = new Client();
try {
  // requests
} finally {
  await client.close();
}
```

`close()` 可以重复调用，会等待未完成的请求、流和 WebSocket 清理完成。错误类型包括：

- `HitCronetError`：addon、Engine 或客户端状态错误。
- `RequestError`：网络请求失败。
- `RequestTimeout`：请求或 WebSocket 超时。
- `RequestCancelled`：AbortSignal 或客户端关闭导致取消。
- `HTTPError`：`raiseForStatus()` 发现 4xx/5xx。
- `WebSocketError`、`WebSocketClosed`：WebSocket 错误和关闭。

## 🧪 开发与回归

```sh
npm install
npm run lint
npm test
```

默认测试运行不依赖真实网络库的静态套件；需要执行原生 Cronet 回归时指定当前平台动态库：

```sh
HITCRONET_TEST_LIBRARY="$PWD/vendor/macos-arm64/libcronet.145.0.7632.218.dylib" npm test
```

当前仓库的 macOS arm64 原生回归结果为 **13 passed、0 failed、0 skipped**，覆盖重试、方法安全、AbortSignal 取消、真正按块流式读取、提前关闭、WebSocket 文本/二进制、接收超时和客户端关闭。未在本机宣称 Linux x64 或 Windows x64 的真实运行回归；这两个平台的 Cronet 二进制已随包提供。

检查 npm 包内容：

```sh
npm pack --dry-run
```

发布前确认 `package.json` 中的包名仍为 `hitcronet`，并在已登录 npm 账号后执行：

```sh
npm login
npm publish --access public
```

## ⚠️ 已知边界

- 当前包是 Node.js HTTP 客户端，不提供 DOM、页面渲染、浏览器扩展或 JavaScript 执行环境。
- profile 是可校验的 TLS/HTTP2 样本，不能声称完整复制某个真实浏览器。
- 动态库按 OS/CPU 分发；未列出的架构需要自行构建 Cronet 和 addon。
- 需要自定义 CA 或客户端证书时，建议先验证目标 Cronet 版本和原生扩展支持情况。
- HTTP/3 是否协商成功取决于服务端、UDP、代理、Alt-Svc 和证书验证，不能只由 `enableQuic: true` 保证。

## 🙏 第三方声明

Cronet 二进制和 profile 数据保留各自上游许可证。完整声明见 [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt) 和 [`profiles/THIRD_PARTY_NOTICES.txt`](profiles/THIRD_PARTY_NOTICES.txt)。项目代码使用 MIT License。
