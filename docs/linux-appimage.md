# Linux AppImage 构建与应用内更新

> 当前 `main` 分支的 Linux 客户端默认使用 Electron 构建，Electron 的构建、签名、上游同步和移植说明见 [electron-port.md](./electron-port.md)。本文保留 Tauri（WebKitGTK）构建方式，作为旧版和回退方案。

本文说明如何从本仓库构建带应用内更新的 Tauri Linux AppImage。更新沿用客户端已有的实现（`src-tauri/src/update.rs` + `tauri-plugin-updater`），不同之处只在发布渠道：官方的 `latest.json` 只有 Windows 包，且签名私钥属于原作者，因此自行构建的 AppImage 必须使用自己的仓库、密钥和更新源。

## 原理

- 构建时 `tauri-plugin-updater` 的公钥（`src-tauri/updater.pubkey`）和更新源（`plugins.updater.endpoints`）写入应用。
- 发布时生成 `latest.json`，其中 `platforms.linux-x86_64` 指向 `.AppImage.tar.gz` 及其签名；客户端下载后校验签名，再原地替换当前 AppImage 并重启。
- 版本号来自 `package.json`，标签必须是 `v<version>`；只有 `latest.json` 的版本高于当前运行版本时才会提示更新。

## 一次性准备

1. Fork 本仓库，并把 `origin` 指向你的 fork。
2. 签名密钥。本次已经生成一对，放在本机：

   | 文件 | 用途 |
   |---|---|
   | `~/.tauri/gpt-image-playground.key` | 私钥，只在本机和 GitHub Secrets 中使用，**不要提交** |
   | `~/.tauri/gpt-image-playground.key.pub` | 公钥，已复制到 `src-tauri/updater.pubkey` |
   | `~/.tauri/gpt-image-playground.password` | 私钥密码 |

   请立即备份这三个文件。私钥或密码丢失后，已经安装的客户端将无法验证新版本，只能让用户重新安装。
   需要换密钥时重新生成，并用新的 `.pub` 内容替换 `src-tauri/updater.pubkey`：

   ```bash
   npx tauri signer generate -w ~/.tauri/gpt-image-playground.key
   ```

3. 在仓库 **Settings → Secrets and variables → Actions** 添加：

   | Secret | 值 |
   |---|---|
   | `TAURI_SIGNING_PRIVATE_KEY` | 私钥文件 `~/.tauri/gpt-image-playground.key` 的内容 |
   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 密码文件 `~/.tauri/gpt-image-playground.password` 的内容 |

## 本地构建

```bash
export GIP_RELEASE_REPO=你的用户名/gpt-image-playground-linux
export TAURI_SIGNING_PRIVATE_KEY="$HOME/.tauri/gpt-image-playground.key"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(cat "$HOME/.tauri/gpt-image-playground.password")"

npm ci
npm run tauri:build:linux
```

产物：

```
src-tauri/target/release/bundle/appimage/
  GPT Image Playground_<version>_amd64.AppImage
  GPT Image Playground_<version>_amd64.AppImage.sig
dist-release/latest.json
```

新版 Tauri 直接对 AppImage 签名；旧版会输出 `.AppImage.tar.gz` 与对应 `.sig`，脚本两种都支持。

GitHub 会把资产名中的空格替换为点，`latest.json` 中的更新地址按替换后的名字生成。

`latest.json` 已经包含 `linux-x86_64` 条目，更新地址按 `GIP_RELEASE_REPO` 生成。仓库名也可以从 `origin` 推导；如果 `origin` 仍指向原作者仓库，脚本会拒绝构建，避免产出一个无法更新的包。

可用环境变量：

| 变量 | 说明 |
|---|---|
| `GIP_RELEASE_REPO` | 更新仓库，`owner/repo` |
| `GIP_UPDATER_ENDPOINT` | 覆盖更新源地址，默认 `https://github.com/<repo>/releases/latest/download/latest.json` |
| `GIP_UPDATER_PUBKEY` | 覆盖公钥，优先于 `src-tauri/updater.pubkey` |
| `TAURI_SIGNING_PRIVATE_KEY` | 私钥内容或文件路径 |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 私钥密码 |

## 发布

推送 `v*` 标签会触发 `.github/workflows/tauri-release-linux.yml`：校验版本、构建 AppImage、生成并合并 `latest.json`、上传到对应 Release，并设为正式版。

```bash
git tag v0.9.12
git push origin v0.9.12
```

发布前需要按 `AGENTS.md` 同步升级 `package.json`、`package-lock.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`public/sw.js` 和 `RELEASE.md`。

只发布 Linux 时，请在 Actions 中停用原有的 **Build Desktop Client** 工作流（它只构建 Windows）。如果两个工作流同时写 `latest.json`，后完成的一方会覆盖另一平台的条目；Linux 工作流会合并已有的 `latest.json`，但无法保证执行顺序。

手动发布时，把 AppImage、`.sig`、`latest.json` 上传到同一 Release（旧版 Tauri 还需上传 `.AppImage.tar.gz` 及其 `.sig`），并把该 Release 设为 latest。

## Linux 更新行为与限制

- AppImage 必须放在**可写目录**（如 `~/Applications`）中运行，更新需要覆盖自身文件；放在 `/opt` 等只读位置会安装失败。
- 数据默认保存在 `$XDG_DATA_HOME/gpt-image-playground`（通常是 `~/.local/share/gpt-image-playground`），不跟随 AppImage 所在目录，替换 AppImage 不会影响数据。
- 更新时插件会在与 AppImage 相同的文件系统上创建临时目录；`/tmp` 不同分区时会退回 `~/.cache`。
- 运行 AppImage 需要 FUSE；Arch 系通常需要 `fuse2`。无法挂载时可用 `--appimage-extract-and-run` 临时运行，但应用内更新仍应以正常 AppImage 方式启动。
- 应用内更新不经过系统包管理器；`.deb` / `.rpm` 安装方式不会使用这条更新链路。
- 更新源必须是 HTTPS；`latest.json` 中的地址也必须是可公开访问的 HTTPS 地址。
- 首次验证更新需要两个版本：先安装旧版本 AppImage，再发布一个更高的版本，客户端才会提示。

## 故障排查

| 现象 | 原因 |
|---|---|
| 提示“更新包信息中没有适用于当前系统的安装包” | `latest.json` 缺少 `linux-x86_64`，或仍指向原作者的更新源 |
| 提示“更新包签名校验失败” | 构建私钥与 `src-tauri/updater.pubkey` 不配对，或替换了 `latest.json` 的签名 |
| 提示“网络连接失败” | 更新源不可访问、证书错误或代理设置拦截 |
| 下载完成但安装失败 | AppImage 所在目录不可写，或临时目录与 AppImage 不在同一分区 |
| 检查不到新版本 | `package.json` 版本未提升，或 Release 仍是草稿／预发布 |
