# hitcronet npm 发布指南

## 用户安装

```sh
npm install hitcronet
```

正常安装会执行 `npm run build:native`，使用当前 Node.js 的头文件和本机 C++17 编译器生成 `build/Release/hitcronet.node`。Cronet 动态库已经随包提供，不需要用户另外下载。

## 发布前检查

在仓库根目录执行：

```sh
npm install
npm run lint
npm test
HITCRONET_TEST_LIBRARY="$PWD/vendor/macos-arm64/libcronet.145.0.7632.218.dylib" npm test
npm pack --dry-run
```

原生回归命令中的库路径要改成目标平台的实际文件。当前仓库的 macOS arm64 回归结果是 13 passed、0 failed、0 skipped。Linux x64 和 Windows x64 动态库已提交，但发布前应在对应主机或 CI runner 上编译 addon 并运行完整回归。

检查包内容时应确认：

- `package.json` 的 `name` 是 `hitcronet`；
- `README.md`、`README_EN.md`、`CHANGELOG.md` 和 `docs/` 已包含；
- `vendor/macos-arm64`、`vendor/linux-x64`、`vendor/windows-x64` 各有对应 Cronet 动态库；
- `THIRD_PARTY_NOTICES.txt` 和 profile 许可证随包保留；
- 包内不包含本机临时的 `build/` 文件以外的调试产物。

## 版本与标签

修改 JavaScript API、native binding、Cronet 二进制或 profile 数据时增加版本号，并同步更新 `CHANGELOG.md` 和两个 README。GitHub 仓库和 npm 包都使用 `hitcronet` 作为产品名；`hitcronet-node` 只用于 GitHub 仓库地址，不能写入 npm `name`。

```sh
npm version patch
 git push --follow-tags origin main
```

## npm 发布

先确认当前账号：

```sh
npm whoami
```

未登录时：

```sh
npm login
```

登录成功后构建并发布公开包：

```sh
npm publish --access public
```

同一个版本号不能覆盖已发布的 npm 文件。发现包内容或原生库错误时，应增加版本号并重新打包。不要把 npm token 写入仓库；可以使用本机 npm 凭据、CI secret 或 Trusted Publishing。

## 安装验证

发布后在干净目录验证：

```sh
mkdir /tmp/hitcronet-npm-check
cd /tmp/hitcronet-npm-check
npm init -y
npm install hitcronet
node --input-type=module - <<'NODE'
import { Client, availableProfiles } from 'hitcronet';
const client = new Client({ proxy: 'DIRECT' });
console.log({ profiles: availableProfiles().length, loaded: !client.isClosed });
await client.close();
NODE
```

验证安装脚本成功执行、原生 addon 可以加载、profile 数据存在，并使用一个受控 HTTPS 目标完成最小请求。HTTP/3 是否协商成功由服务端 Alt-Svc、UDP、代理和证书验证决定，不能用单个 `npm install` 结果代替协议回归。

## 第三方声明

Cronet 动态库和 profile 数据保留上游许可证。每次发布都要检查 [`../THIRD_PARTY_NOTICES.txt`](../THIRD_PARTY_NOTICES.txt) 与 [`../profiles/THIRD_PARTY_NOTICES.txt`](../profiles/THIRD_PARTY_NOTICES.txt) 仍在包内。
