# Electron 客户端：架构、上游同步与移植

> 本文给维护者和新会话 Agent 使用。开始工作前先读根目录 `HANDOFF.md`、`AGENTS.md` 和 `README.md` 的「同步上游更新」一节，再读本文。
>
> 一句话：**前端业务代码保持与上游一致，Electron 只是换了一层壳；上游更新通常只需合并 `src/`，然后按本文的清单把新增的 Tauri 命令、数据库迁移和原生能力补到 `electron/`。**

---

## 1. 为什么把 Linux 客户端换成 Electron

Tauri 在 Linux 上使用 WebKitGTK，而不是 Chromium。项目最初发布的 Linux AppImage 也是 Tauri 版，但在维护者的机器上出现了明显的滚动、输入和弹窗卡顿：

| 项目 | 配置 |
|---|---|
| 系统 | CachyOS Linux（Arch 系） |
| 桌面 | KDE Plasma 6.8.4，Wayland |
| 显卡 | NVIDIA GeForce RTX 3060 Laptop GPU，专有驱动 620.85.02 |
| 显示 | 2560×1600，165Hz，125% 缩放，旋转 90° |

实际对比过以下 Tauri/WebKitGTK 方案，收益都有限：

- 关闭窗口透明、改用不透明窗口；
- 设置 `__NV_DISABLE_EXPLICIT_SYNC=1`；
- 使用系统 WebKitGTK 2.54（AppImage 自带的是 2.50.4）；
- 强制 Skia 合成、尝试关闭 DMA-BUF、尝试 XWayland。

其中不透明窗口、系统 WebKit 和 Skia 只是「好一些」，XWayland 会白屏，关闭 DMA-BUF 反而更卡。同一个页面、同一份数据换到 Electron（Chromium）后滚动和输入恢复流畅，因此决定把客户端外壳迁移到 Electron。

Tauri 代码仍然保留，作为旧版和回退方案；当前 `main` 分支的 Linux 客户端以 Electron 为主。

---

## 2. 当前架构

### 2.1 前端零改动

页面仍然通过 `window.isTauri` 和 `window.__TAURI_INTERNALS__` 判断/调用客户端能力。Electron 在 `electron/preload.cjs` 里注入这两个对象：

- `window.isTauri = true`
- `window.__TAURI_INTERNALS__.invoke(cmd, args, options)`
- `transformCallback` / `unregisterCallback`
- `metadata.currentWindow` / `metadata.currentWebview`
- `convertFileSrc`

因此 `src/lib/platform.ts`、`src/lib/db.ts`、`src/lib/tauriStorage.ts` 等现有代码不需要改平台判断。对 `src/` 的 Electron 相关改动只有：

- `src/main.tsx`：读取 `__GIP_OPAQUE_WINDOW` 并写入 `data-opaque-window`；
- `src/vite-env.d.ts`：声明该全局变量；
- `src/index.css`：不透明窗口下取消整窗透明合成和圆角裁切。

### 2.2 进程与文件

| 文件 | 职责 |
|---|---|
| `electron/main.cjs` | 数据目录、单实例、`app://` 静态协议、窗口、IPC 路由、桌面集成、关闭兜底 |
| `electron/preload.cjs` | 注入 Tauri 兼容层，转发 IPC 和回调 |
| `electron/storage.cjs` | `node:sqlite` 打开原 `data.db`，任务/对话/图片/缩略图/`kv` |
| `electron/http.cjs` | 使用 Electron `net` 的流式 HTTP，支持取消和代理 |
| `electron/update.cjs` | `latest.json`、minisign 校验、下载、替换 AppImage、延迟重启 |
| `electron-builder.yml` | Linux AppImage 打包配置 |
| `scripts/build-electron-appimage.mjs` | 构建、签名、生成 `latest.json` |

### 2.3 数据目录与数据库

Electron 与 Tauri 版共用同一个数据目录：

```text
$XDG_DATA_HOME/gpt-image-playground       # 通常是 ~/.local/share/gpt-image-playground
  data.db                                  # SQLite，WAL
  images/                                  # 原图，按文件名前两位分桶
  thumbnails/                              # 缩略图
  tmp/
  logs/
  updates/                                 # 已下载的更新包
  electron/                                # Electron 的 userData、缓存、localStorage
```

- `data.db` 的表结构、`meta.schema_version` 和文件命名规则与 `src-tauri/src/storage` 保持一致。
- 迁移定义在 `electron/storage.cjs` 的 `MIGRATIONS`，必须与 `src-tauri/src/storage/mod.rs` 的 `MIGRATIONS` 同步追加，不能修改已发布的项。
- 图片文件路径、`fileStem`、`extForMime`、`encodeFile` 的二进制格式（4 字节小端 JSON 长度 + 元数据 JSON + 文件内容）也必须与 Rust 版一致。

### 2.4 IPC 契约

页面调用 `invoke(cmd, args, options)` 后：

1. preload 把参数转成可结构化克隆的值，经 `ipcRenderer.invoke('gip:invoke', ...)` 发给主进程；
2. 主进程 `handleInvoke` 返回 `{ ok: true, value }` 或 `{ ok: false, error }`；
3. preload 成功时 resolve `value`，失败时抛出 `error`。

需要保持的两种错误形态：

- 存储命令抛 `{ code, message }`，`src/lib/dbTauri.ts` 的 `call()` 会把 `code` 带到 `Error` 上；
- 文件、HTTP、更新等命令抛字符串，前端按原文显示或匹配前缀。

二进制请求体（`image_put`、`thumbnail_put`、`http_send`、`save_write`）通过 `invoke(cmd, Uint8Array, { headers })` 传递；`image_get` / `thumbnail_get` / `http_read` 返回 `Uint8Array`/`ArrayBuffer`。`Channel` 参数（更新进度）在 preload 里被转成 `__CHANNEL__:<id>`，主进程用 `gip:callback` 回传 `{ index, message }`。

事件使用 `plugin:event|listen` / `unlisten`；窗口关闭、resize、focus/blur 和 `deep-link://new-url` 都走同一套事件表。

### 2.5 更新、桌面集成与深链接

- **更新**：`latest.json` 的 `platforms.linux-x86_64.signature` 是 minisign 签名。`update.cjs` 用 `@kaito-tokyo/minisign-verify` 校验，通过后保存到 `<数据目录>/updates/`，安装时替换当前 AppImage。
- **延迟重启**：替换 AppImage 后不能立即 `app.relaunch()`，否则新实例会和旧实例的单实例锁冲突。当前用 `/bin/sh -c 'sleep 2; exec "$APPIMAGE"'` 等待旧进程退出。
- **图标**：启动时把应用图标写入 `~/.local/share/icons/hicolor/{512,256,128,64,48,32}/apps/gpt-image-playground.png`，执行 `gtk-update-icon-cache` 和 `kbuildsycoca6`，并在桌面文件里使用绝对 `Icon=` 路径；否则 KDE 可能一直显示 Wayland 默认图标。
- **深链接**：桌面文件包含 `MimeType=x-scheme-handler/gpt-image-playground;` 和 `Exec="<AppImage 路径>" %u`；启动时执行 `xdg-mime default`。运行中的实例通过 `second-instance` 收到 URL，转成 `deep-link://new-url` 事件。

---

## 3. Tauri → Electron 对照

### 3.1 命令

已在 `electron/main.cjs` 中实现：

| 分组 | 命令 |
|---|---|
| 存储 | `kv_get_all`、`kv_set`、`kv_remove`、`tasks_get_all`、`task_put`、`task_delete`、`tasks_clear`、`tasks_commit_deletion`、`conversations_get_all`、`conversation_put`、`conversations_clear`、`conversations_replace`、`conversations_update`、`image_get`、`image_meta`、`image_put`、`image_delete`、`images_clear`、`image_ids`、`image_paths`、`image_stats`、`image_dimensions_update`、`thumbnail_get`、`thumbnail_put`、`storage_info`、`storage_open_dir` |
| 文件 | `save_file`、`save_write`、`save_commit`、`save_abort`、`save_dir_pick`、`save_dir_begin`、`download_dir_get`、`download_dir_pick`、`download_dir_use`、`download_dir_open`、`download_dir_migrate` |
| 网络 | `http_send`、`http_read`、`http_cancel` |
| 数据目录 | `data_dir_notice`、`data_dir_pick`、`data_dir_change` |
| 代理 | `proxy_get`、`proxy_set` |
| 更新 | `update_ready`、`update_download`、`update_install` |
| 其他 | `close_ack`、`log_set_enabled`、`log_open_dir`、`skill_info`、`skill_install`、`skill_remove`、`skill_open_dir` |
| 语言 | `set_language` |
| CLI | `cli_ready`、`cli_progress`、`cli_respond`（Linux 上为空实现；Windows 命名管道 CLI 尚未移植） |

Tauri 插件对应关系：

| Tauri | Electron |
|---|---|
| `plugin:window|*` | `pluginWindow()`，已实现本项目用到的最小集合 |
| `plugin:event|*` | `registerEvent` / `sendEvent` |
| `plugin:clipboard-manager|*` | Electron `clipboard` |
| `plugin:opener|*` | `shell.openExternal` / `shell.openPath` |
| `plugin:deep-link|*` | 启动参数 + `second-instance` + 桌面文件 |
| `plugin:log|*` | 写入 `<数据目录>/logs/app.log` |
| `plugin:notification` | 渲染进程原生 `Notification`，未做额外替换 |
| `plugin:updater` | `electron/update.cjs` 的 `latest.json` + minisign |
| `plugin:dialog` | 仅 Rust 侧使用；前端保存命令直接调用 `dialog` |

没有实现的插件（目前前端未使用）：`plugin:app`、`plugin:path`、`plugin:fs`、Windows 命名管道 CLI。

---

## 4. 同步上游更新

### 4.1 先确认上游有没有更新

```bash
cd ~/Projects/gpt-image-playground-linux
git switch main
git pull --ff-only origin main

git fetch upstream main
git log --oneline HEAD..upstream/main
git show upstream/main:package.json | grep '"version"'
```

如果 `HEAD..upstream/main` 为空，说明上游没有新提交，停止操作。

### 4.2 只取分支，不要取标签

```bash
git fetch upstream main
git merge upstream/main
```

**不要执行 `git fetch upstream --tags`，也不要 `git push --tags`。**

原因：fork 和上游使用相同的 `vX.Y.Z` 标签名，但指向不同提交。拉取上游标签会和本仓库已发布的标签冲突；推送全部标签又会把上游标签带到 fork。

### 4.3 冲突处理

合并冲突时优先保留本分支的 Linux/Electron 改动：

| 文件 | 要保留的内容 |
|---|---|
| `package.json` | `main`、`electron:dev`、`electron:build`、`electron:release`、`desktopName`、Electron 依赖；上游新增的脚本/依赖要合并 |
| `package-lock.json` | 不要手改，冲突后重新 `npm install` |
| `src/main.tsx` | `__GIP_OPAQUE_WINDOW` 写入 `data-opaque-window` |
| `src/vite-env.d.ts` | `Window.__GIP_OPAQUE_WINDOW` 声明 |
| `src/index.css` | `html.tauri[data-opaque-window]` 相关样式 |
| `src-tauri/src/lib.rs`、`main.rs` | Linux 数据目录、圆角/不透明窗口、`linux_graphics.rs` 调用 |
| `src-tauri/src/data_dir/mod.rs` | Linux 使用 `$XDG_DATA_HOME/gpt-image-playground` |
| `electron/` | Electron 外壳；上游通常不会改这里，但新增功能时要在 `main.cjs` 补命令 |
| `electron-builder.yml`、`scripts/build-electron-appimage.mjs` | 本分支的打包和签名流程 |
| `.github/workflows/` | 当前保留 Tauri 工作流；切换 Electron 发布时保留新的 Electron 工作流，不要带回上游的 Windows 工作流 |
| `README.md`、`RELEASE.md`、`HANDOFF.md`、`docs/` | 保留个人分支说明、Linux 安装/更新/合并说明；上游功能说明可以合并进来 |

上游新增的功能和修复可以合并进来；只有「本分支特有」的平台、更新源、发布相关改动必须保留。

### 4.4 移植检查清单

合并完成后，按下面顺序检查。**上游改了 `src/` 不代表 Electron 一定没事，关键是看 Tauri 侧的命令、迁移和语义有没有变化。**

#### 1. 新增或删除的 Tauri 命令

```bash
git diff upstream/main -- src-tauri/src/lib.rs
```

对照 `generate_handler!` 列表和 `electron/main.cjs` 的 `handleInvoke`。新增命令必须在 Electron 里实现；删除的命令可以从 Electron 删除。

快速查看两边的命令名：

```bash
grep -oE '[a-z_]+::[a-z_]+,' src-tauri/src/lib.rs | sort -u
grep -oE "case '[a-z_]+'" electron/main.cjs | sort -u
```

#### 2. 数据库迁移

```bash
git diff upstream/main -- src-tauri/src/storage/mod.rs
```

把新追加的 `MIGRATIONS` 原样追加到 `electron/storage.cjs` 的 `MIGRATIONS`。不要修改已发布的迁移；Electron 打开数据库时如果 `schema_version` 高于自己的迁移数量，会拒绝打开。

#### 3. 文件、HTTP、更新等语义

重点看这些文件的 diff：

```bash
git diff upstream/main -- \
  src-tauri/src/http.rs \
  src-tauri/src/files \
  src-tauri/src/storage/images.rs \
  src-tauri/src/update.rs
```

对应修改：

| Rust | Electron |
|---|---|
| `http.rs` | `electron/http.cjs` |
| `files/mod.rs`、`files/download_dir.rs` | `electron/main.cjs` 的保存/下载目录分支 |
| `storage/images.rs` | `electron/storage.cjs` |
| `update.rs` | `electron/update.cjs` |

#### 4. 前端新增的 invoke / 插件

```bash
grep -rhoE "invoke(<?[^>]*>)?\('[a-z_]+'" src --include='*.ts' --include='*.tsx' | sort -u
grep -rhoE "@tauri-apps/plugin-[a-z-]+" src | sort -u
```

出现新命令或新插件导入时，在 `electron/main.cjs` / `preload.cjs` 里补对应实现；如果只是网页版功能，确认 `isTauri` 分支不会走到即可。

#### 5. 启动顺序、窗口和桌面集成

```bash
git diff upstream/main -- src/main.tsx src/index.css src/lib/platform.ts src-tauri/tauri.conf.json
```

注意：

- `main.tsx` 必须在动态 import `App` 之前 `await loadTauriStorage()`，Electron 的 `kv_get_all` 依赖这个顺序；
- `src/lib/platform.ts` 的 `apiFetch` 在 `isTauri` 时走 `http_send/http_read`，Electron 必须保留流式语义和取消；
- 窗口图标/深链接依赖桌面文件和 `app_id`，不要删除 `installDesktopIntegration()`；
- 关闭流程依赖 `tauri://close-requested` + `close_ack` + 8 秒兜底，不要改成直接 `win.close()`。

### 4.5 合并后的验证

```bash
npm ci
npm run build
npm test
npm run electron:dev
```

Electron 冒烟检查：

- 画廊能读出原有任务和图片；
- 发一个 HTTPS 请求，确认流式 `http_read` 正常；
- 打开一次保存对话框，确认 `save_file` / `save_write` / `save_commit`；
- 关闭窗口，确认能正常退出；
- 深链接：`xdg-open 'gpt-image-playground://test'`，运行中的客户端应收到事件；
- 任务栏图标不是 Wayland 默认图标。

打包检查：

```bash
npm run electron:build
```

运行 `dist-electron/GPT.Image.Playground_<版本>_amd64.AppImage`，确认 `app://` 页面、数据库、桌面文件和更新检查正常。

### 4.6 发布新版本

按 `AGENTS.md` 同步版本号（至少 `package.json`、`package-lock.json`、`public/sw.js`、`RELEASE.md`；保留 Tauri 时还要 `src-tauri/Cargo.toml`、`Cargo.lock`）。

Electron 构建和签名：

```bash
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(cat "$HOME/.tauri/gpt-image-playground.password")"
export GIP_RELEASE_REPO=YazamaAnyu/gpt-image-playground-linux
npm run electron:release
```

产物：

```text
dist-electron/GPT.Image.Playground_<版本>_amd64.AppImage
dist-electron/GPT.Image.Playground_<版本>_amd64.AppImage.sig
dist-release-electron/latest.json
```

用现有 Tauri 私钥签名 Electron AppImage 是刻意保留的：已安装的 v0.9.12 Tauri 客户端读取同一个 `latest.json`，校验通过后会下载并替换成 Electron AppImage，实现从 Tauri 到 Electron 的迁移。发布时确保 `latest.json` 的 `url` 指向 Electron 资产，并把 `.AppImage`、`.sig`、`latest.json` 上传到同一个 Release。

---

## 5. 上游加功能时怎么判断要不要移植

| 上游变化 | Electron 需要做什么 |
|---|---|
| 只改 `src/` 的 UI、提示词、供应商、Agent、云同步逻辑 | 通常不用改；跑测试和冒烟 |
| 新增 `invoke` 命令 | 在 `electron/main.cjs` 实现，必要时改 `preload.cjs` |
| 新增 Tauri 插件 | 找 Electron 等价物或自己实现；前端 `isTauri` 分支会直接调用 |
| 新增 SQLite 迁移 | 追加到 `electron/storage.cjs` |
| 改图片二进制格式/文件名规则 | 同步 `storage.cjs` |
| 改 HTTP 错误文案/取消语义 | 同步 `http.cjs` |
| 改更新清单/签名 | 同步 `update.cjs` 和构建脚本 |
| 改窗口/深链接/桌面集成 | 同步 `main.cjs` 和 `preload.cjs` |
| 新增界面文案或语言 | 同步 `src/locales/*`；新增 Rust 侧提示时在 `electron/main.cjs` 的 `MAIN_MESSAGES` 补中英文 |
| 调整随附 Skill 路径或语言版本 | 同步 `skillsDir()` 和 `electron-builder.yml` 的 `extraResources` |
| 新增 Windows 专用能力 | Linux Electron 可以不实现，但要确认前端不会误调用 |

---

## 6. 已知限制

- 只构建 **Linux x64 AppImage**，没有 deb/rpm、arm64 或 Flatpak。
- Windows 命名管道 CLI 和 Skill 的 Windows 占用重试未移植；Linux 上 `cli_*` 是空实现。
- `data_dir` 迁移采用「下次启动复制到新目录并保留旧目录作为备份」，比 Tauri 的迁移流程简单；旧目录需要用户手动确认后删除。
- `download_dir_migrate` 已支持同分区 rename、跨分区复制+删除和同名加序号，但没有 Tauri 版那么完整的系统目录保护。
- 更新签名依赖 Tauri 私钥；私钥或密码丢失后，已安装客户端无法验证后续更新。
- Electron AppImage 体积明显大于 Tauri 版（当前约 150 MB）。
- 没有自动发布工作流之前，Electron 版本需要本地 `npm run electron:release` 后手动上传。

---

## 7. 已合并的上游版本

- v0.10.0：新增 i18n（`set_language`、中英文 Skill）和画廊跨任务切换。Electron 侧补了语言状态、`set_language`、`skillsDir(language)`、主进程中英文提示和语言缓存 `<配置目录>/gpt-image-playground/language`。

## 8. 排错

### 窗口白屏

```bash
ELECTRON_ENABLE_LOGGING=1 npm run electron:dev
```

再带 `--remote-debugging-port=9222` 打开 `http://127.0.0.1:9222/json` 检查页面。重点看：

- `app://` 协议是否返回 404；
- CSP 是否阻止了脚本；
- `preload.cjs` 是否加载失败；
- 控制台是否有「未实现的命令」。

### 任务栏或启动器还是默认图标

检查：

```bash
cat ~/.local/share/applications/gpt-image-playground.desktop
for s in 512 256 128 64 48 32; do
  ls -l "$HOME/.local/share/icons/hicolor/${s}x${s}/apps/gpt-image-playground.png"
done
```

确认 `Icon=` 指向实际存在的文件，并刷新缓存：

```bash
gtk-update-icon-cache -f -t ~/.local/share/icons/hicolor
kbuildsycoca6 --noincremental
```

然后重新打开启动器或重启客户端。只写 512px 图标、不刷新缓存时，KDE 可能继续显示通用图标。

### 深链接没有反应

```bash
xdg-mime query default x-scheme-handler/gpt-image-playground
xdg-open 'gpt-image-playground://test'
```

确认桌面文件存在且 `Exec` 指向当前 AppImage；运行中的实例应通过 `second-instance` 收到链接。

### 应用内更新失败

- `latest.json` 的 `version` 必须高于当前版本；
- 签名必须与 `src-tauri/updater.pubkey` 配对；
- AppImage 必须在可写目录；
- 替换后延迟重启，不要立刻 `app.relaunch()`；
- 检查 `~/.local/share/gpt-image-playground/updates/` 是否有残留包。

### 数据库版本过高

Electron 报「数据库版本高于当前客户端支持的版本」时，说明上游新增了迁移但没有同步到 `electron/storage.cjs`。先补迁移，不要删除或重建 `data.db`。

---

## 8. 给新 Agent 的开场提示

```text
请先阅读项目根目录的 HANDOFF.md、AGENTS.md、README.md 和 docs/electron-port.md，然后执行：
- git status -sb
- git log -1 --oneline
- git remote -v
- git tag --points-at HEAD
确认当前分支、远端、最新提交和标签后再开始改动。

Electron 相关代码在 electron/，前端业务代码在 src/。不要为了适配 Electron 修改 src/ 的业务逻辑；
优先在 electron/ 里补命令和平台能力。合并上游后按 docs/electron-port.md 的检查清单验证。
不要删除 ~/.tauri、~/.config/opencode/secrets、~/.local/share/gpt-image-playground 或已安装的 AppImage。
不要打印或提交任何 API Key、私钥、密码。
```
