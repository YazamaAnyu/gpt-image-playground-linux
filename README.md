<div align="center">

<img src="public/pwa-icon.svg" alt="GPT Image Playground" width="128" height="128">

# GPT Image Playground

[![GitHub Repo stars](https://img.shields.io/github/stars/YazamaAnyu/gpt-image-playground-linux?style=flat-square&color=eab308)](https://github.com/YazamaAnyu/gpt-image-playground-linux/stargazers)
[![Linux AppImage](https://img.shields.io/badge/Linux-AppImage-4A90D9?style=flat-square&logo=linux&logoColor=white)](https://github.com/YazamaAnyu/gpt-image-playground-linux/releases/latest)
[![License](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](https://github.com/YazamaAnyu/gpt-image-playground-linux/blob/main/LICENSE)
[![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

简体中文 | [English](README.en.md)

**支持 GPT Image、Gemini（Nano Banana）、Grok 和 Seedream 的图片生成与编辑工具**

上游项目提供 Web UI 和 Windows 客户端；本仓库提供 Linux AppImage。`main` 分支的 Linux 客户端外壳已从 Tauri（WebKitGTK）迁移到 **Electron（Chromium）**，以解决 NVIDIA + Wayland 下 WebKitGTK 的滚动和输入卡顿；功能、界面、双语和本地数据格式与上游一致。<br>
支持 OpenAI 兼容、Google、xAI、字节跳动、New API、sub2api 和 fal.ai 接口，也可通过自定义供应商配置接入非标准 API。<br>
支持文本生图、参考图编辑、画板标注、遮罩编辑与 Agent 多轮对话，图片和历史记录保存在本地。

<br>

[![Vercel 在线体验](https://img.shields.io/badge/Vercel-%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-black?style=for-the-badge&logo=vercel&logoColor=white)](https://gpt-image-playground.cooksleep.dev)
&nbsp;&nbsp;&nbsp;
[![GitHub Pages 在线体验](https://img.shields.io/badge/GitHub%20Pages-%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-222222?style=for-the-badge&logo=github&logoColor=white)](https://cooksleep.github.io/gpt_image_playground)

</div>

<br>

<br>
<sub>以上为上游项目提供的在线演示；本仓库主要发布 Linux AppImage。</sub>

> 💡 **提示**：Vercel 体验版使用 `.dev` 域名，受安全策略限制通常只能调用 HTTPS 接口。需要调用内网或本地 HTTP API 时，请使用 GitHub Pages 版本或自行部署。

> **个人使用分支**：本仓库是 [YazamaAnyu](https://github.com/YazamaAnyu) 的个人使用版本，在 DeepSeek 协助下编译维护，主要面向 Linux 桌面，提供 AppImage 安装包与应用内更新。
>
> **关于上游**：本分支基于 [CookSleep/gpt_image_playground](https://github.com/CookSleep/gpt_image_playground)（MIT License）修改，原始版权归 CookSleep 所有，不是官方发布渠道。功能说明、接口文档、Windows 客户端和其他部署方式以上游仓库为准；如果这个项目对你有帮助，欢迎给上游仓库点 Star。
>
> **为什么换 Electron**：Linux AppImage 最初使用 Tauri + WebKitGTK。在 NVIDIA 专有驱动 + Wayland 的环境下，WebKitGTK 的滚动、输入和弹窗明显卡顿；尝试不透明窗口、显式同步、系统 WebKitGTK、Skia 和 XWayland 后收益有限。同一页面和同一份数据改由 Electron（Chromium）渲染后恢复流畅，因此 Linux 客户端以 Electron 为主，Tauri 构建保留作为旧版和回退方案。
>
> Linux 安装包见 [Releases](https://github.com/YazamaAnyu/gpt-image-playground-linux/releases/latest)，编译、安装和更新说明见下方 [Linux AppImage](#linux-appimage)。Electron 的架构、上游同步和移植说明见 [docs/electron-port.md](docs/electron-port.md)。

---


## 📸 界面预览

<details>
<summary><b>点击展开截图展示</b></summary>
<br>

<div align="center">
  <b>桌面端主界面</b><br>
  <img src="docs/images/example_pc_1.jpg" alt="桌面端主界面" />
</div>

<br>

<div align="center">
  <b>任务详情与实际参数</b><br>
  <img src="docs/images/example_pc_2.jpg" alt="任务详情与实际参数" />
</div>

<br>

<div align="center">
  <b>桌面端批量选择</b><br>
  <img src="docs/images/example_pc_3.jpg" alt="桌面端批量选择" />
</div>

<br>

<div align="center">
  <b>桌面端 Agent 模式</b><br>
  <img src="docs/images/example_pc_4.jpg" alt="桌面端 Agent 模式" />
</div>

<br>

<div align="center">
  <b>移动端主界面</b><br>
  <img src="docs/images/example_mb_1.jpg" alt="移动端主界面" width="420" />
</div>

<br>

<div align="center">
  <b>移动端侧滑多选</b><br>
  <img src="docs/images/example_mb_2.jpg" alt="移动端侧滑多选" width="420" />
</div>

</details>

---

## ✨ 核心特性

- **多模型、多供应商**：支持 GPT Image、Gemini（Nano Banana）、Grok 和 Seedream 等主流图像模型，可保存多套配置并快速搜索、切换模型；自动识别并提示不再支持的旧代模型。
- **非标准 API 也能接入**：通过[自定义供应商](#custom-provider-config)配置请求参数和结果读取方式，无需修改代码；可借助外部 AI 根据接口文档生成配置。
- **从生成到精修**：支持多张参考图、局部遮罩、画板与评论标注，生成结果可直接用于下一轮修改；可按模型能力生成透明背景图片、SVG 和 GIF。
- **批量生成与实时预览**：一次生成多张图片，也可批量提交多条提示词，排队或并发执行；支持流式预览、进度查看和失败重试。
- **Agent 多轮创作**：通过对话连续生成和修改图片，引用历史结果、切换对话分支，按需开启网络搜索；支持原生模式与混合模式（文本模型与图像模型分开配置），生成图片同步到画廊。
- **参数与结果清晰可见**：灵活选择比例、分辨率档位或自定义宽高，查看真实图片尺寸、耗时和改写后的提示词，高亮对比请求与结果的差异。
- **本地画廊与收藏**：记录和图片保存在本地，支持搜索筛选、多收藏夹、批量下载与备份，也可单独删除任务中的图片或失败记录。
- **多设备增量云同步**：通过[云同步](#cloud-sync)接入 S3 兼容存储或 WebDAV，按内容去重增量同步历史图片、任务、收藏夹、Agent 对话及可选配置。
- **桌面与移动端都顺手**：支持粘贴、拖拽、框选和移动端侧滑多选，提供中英文界面（跟随浏览器或系统语言自动切换，可在「设置 → 外观配置」中手动切换）、主题、字体与操作习惯设置；Windows 客户端还支持应用内更新和本机 AI 工具调用。

---

## 🔀 与上游的差异

本分支不是上游的完整替代，只针对 Linux 和个人使用场景做增量修改。主要差异如下：

| 位置 | 改动 | 原因 |
|---|---|---|
| `electron/` | 新增 Electron 客户端外壳：窗口、IPC、存储、HTTP、更新、桌面集成、语言同步 | WebKitGTK 在 NVIDIA + Wayland 下渲染卡顿，换 Chromium |
| `electron/preload.cjs` | 注入 `window.isTauri` 和 `__TAURI_INTERNALS__`，把 Tauri API 适配到 Electron IPC | 前端业务代码保持与上游一致 |
| `electron/storage.cjs` | 用 `node:sqlite` 直接打开原 `data.db`，沿用相同表结构、迁移和图片文件布局 | 已安装客户端的数据可以直接继续使用 |
| `electron/http.cjs` | 用 Electron 网络栈实现流式请求、取消和代理 | 保留客户端的 CORS 绕过和代理能力 |
| `electron/update.cjs` | 读取本仓库 `latest.json`，校验 minisign 签名，替换 AppImage 并重启 | 不依赖 Tauri updater，同时兼容旧版 Tauri 客户端升级 |
| `electron/main.cjs` | 桌面文件、应用图标、深链接、单实例、窗口状态、关闭兜底、`set_language`、中英文 Skill | 直接运行 AppImage 时也显示正确图标，并跟随界面语言 |
| `scripts/build-electron-appimage.mjs`、`electron-builder.yml` | Electron AppImage 构建、签名和 `latest.json` | 本仓库的 Linux 发布流程 |
| `src/main.tsx`、`src/vite-env.d.ts`、`src/index.css` | 不透明窗口标记和样式 | Electron 默认使用不透明窗口，避免整窗透明合成开销 |
| `src-tauri/` | 保留 Tauri 版代码，并保留 Linux 数据目录、窗口圆角、更新回退等原有改动 | 旧版和回退方案；合并上游时仍可构建 |
| `README.md`、`README.en.md`、`RELEASE.md`、`HANDOFF.md`、`docs/` | 个人分支说明、Linux 安装/更新、上游同步和 Electron 移植文档 | 让维护者和其他 Agent 能快速接手 |

上游的 Windows 客户端、网页版部署、Docker 和大部分业务功能仍以上游为准。详细架构和上游合并流程见 [docs/electron-port.md](docs/electron-port.md)。

## 🔁 同步上游更新

本仓库有两个远端：

```text
origin    git@github.com:YazamaAnyu/gpt-image-playground-linux.git   # 本仓库
upstream  https://github.com/CookSleep/gpt_image_playground.git      # 原作者仓库
```

上游发布新版本后，在 `main` 上合并：

```bash
git switch main
git pull --ff-only origin main
git fetch upstream main
git log --oneline HEAD..upstream/main     # 确认上游有哪些新提交
git merge upstream/main
```

`git fetch` **只取 upstream 的 main，不要加 `--tags`**。fork 和上游使用相同的 `vX.Y.Z` 标签名，但指向不同提交；拉取上游标签会和本仓库已发布的标签冲突。也不要执行 `git push --tags`。

合并时通常在这些位置冲突，保留本分支的 Linux/Electron 改动：

| 文件 | 要保留的内容 |
|---|---|
| `package.json` | Electron 脚本、`main`、`desktopName`、Electron 依赖；上游新增脚本和依赖要合并 |
| `package-lock.json` | 不手改，冲突后重新 `npm install` |
| `src/main.tsx`、`src/vite-env.d.ts`、`src/index.css` | 不透明窗口标记和样式 |
| `src-tauri/` | Linux 数据目录、窗口圆角/不透明窗口、更新回退等原有改动 |
| `electron/` | Electron 外壳；上游新增 Tauri 命令/迁移时要手动补 |
| `src/locales/` | 保留本分支新增的文案键；中英文条目要保持对齐 |
| `.github/workflows/` | 保留本仓库的 Electron 发布工作流；不要带回上游的 Windows 工作流 |
| `README.md`、`README.en.md`、`RELEASE.md`、`HANDOFF.md`、`docs/` | 保留个人分支、Linux 和 Electron 说明 |

解决冲突后至少运行：

```bash
npm ci
npm run build
npm test
npm run electron:dev
```

Electron 冒烟检查：原有任务和图片能加载、HTTPS 请求正常、保存对话框可用、窗口能正常关闭、深链接事件能收到、任务栏图标正常、切换界面语言后主进程提示和 Skill 跟随变化。

更完整的合并和移植清单见 [docs/electron-port.md](docs/electron-port.md)。

---

## 🚀 部署与使用

本仓库主要发布 **Linux AppImage**；Windows 客户端、网页版（Vercel / GitHub Pages / Cloudflare Workers）、Docker 以及本地开发等其它方式，请直接参考上游项目。

部署时可以通过环境变量 `VITE_DEFAULT_API_URL` 提供**预置配置**：部署端预先加入用户配置列表的 API 配置，格式与用户自建的配置相同，用户打开页面通常只需补充 API Key。

预置配置也可包含自定义供应商，让用户直接使用部署者配置好的非标准 API。

完整写法见 [预置配置](#preset-config)，其余变量见 [环境变量](#env-vars)。

仓库中的 GitHub Actions 工作流分别负责客户端、Vercel、GitHub Pages 和 Docker 镜像，不需要的可在 **Actions** 中选中对应工作流后停用（**Disable workflow**）。

<a id="linux-appimage"></a>
<details open>
<summary><strong>🐧 本仓库：Linux AppImage</strong></summary>

Windows 桌面客户端请使用[上游 Releases](https://github.com/CookSleep/gpt_image_playground/releases/latest)。本仓库发布 Linux AppImage，客户端使用 Electron + Chromium 构建，内置应用内更新。

**安装**

- 在 [Releases](https://github.com/YazamaAnyu/gpt-image-playground-linux/releases/latest) 下载 `GPT.Image.Playground_<版本>_amd64.AppImage`，放在可写目录（例如 `~/Applications`）后运行。
- 运行 AppImage 需要 FUSE：Arch 系安装 `fuse2`，Debian/Ubuntu 安装 `libfuse2`。
- 数据默认保存在 `$XDG_DATA_HOME/gpt-image-playground`（通常是 `~/.local/share/gpt-image-playground`），与上游客户端的数据格式一致，替换 AppImage 不会影响数据。

**应用内更新**

- 在应用内打开「版本更新」检查、下载并安装；安装会原地替换 AppImage 并重启。
- 更新源为本仓库的 `latest.json`，AppImage 必须位于可写目录。

**从源码编译**

```bash
npm ci
npm run electron:dev      # 开发模式
npm run electron:build    # 构建 AppImage
```

生成带签名的更新包：

```bash
export GIP_RELEASE_REPO=YazamaAnyu/gpt-image-playground-linux
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(cat "$HOME/.tauri/gpt-image-playground.password")"
npm run electron:release
```

完整说明见 [docs/electron-port.md](docs/electron-port.md)。

</details>

<details>
<summary><strong>▲ 方式二：Vercel 一键部署（网页版推荐）</strong></summary>

**初始部署**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FCookSleep%2Fgpt_image_playground&project-name=gpt-image-playground&repository-name=gpt-image-playground)

点击按钮导入仓库，Vercel 会自动构建并部署。

**环境变量（可选）**

在 Vercel 项目的 **「Settings → Environment Variables」** 中添加（变量见 [环境变量](#env-vars)），添加或修改后需要重新部署。

**绑定自定义域名（国内直连）**

Vercel 分配的 `.vercel.app` 域名在国内通常无法直接访问，可在 **「Settings → Domains」** 中绑定自己的域名。

**更新方式**

`vercel.json` 关闭了默认的自动部署。Fork 本仓库后，建议配置 Deploy Hook：

1. 在 Vercel 项目的 **「Settings → Git → Deploy Hooks」** 中创建名为 `Release` 的 Hook（Branch 填 `main`），复制生成的 URL。
2. 在 Fork 仓库的 **「Settings → Secrets and variables → Actions」** 中新建 Secret `VERCEL_DEPLOY_HOOK`，填入该 URL。

配置完成后：

- **自动更新**：本仓库发布正式版本（版本号变动）后，在 Fork 页面点击 **Sync fork** 会触发 Vercel 部署；普通提交不会触发。
- **手动触发**：在 **Actions** 中选择 **Deploy to Vercel**，对 `main` 分支执行 **Run workflow**，可立即部署最新代码（包括未发布的提交）。

</details>

<details>
<summary><strong>🌐 方式三：GitHub Pages 部署</strong></summary>

通过 GitHub Actions 工作流构建并发布到 GitHub Pages。

**环境变量（可选）**

在仓库 **「Settings → Secrets and variables → Actions」** 中添加：`VITE_DEFAULT_API_URL` 放进 **Secrets**，其他变量放进 **Variables**，变量名与 [环境变量](#env-vars) 表一致。

**初始部署**

1. 在仓库 **「Settings → Pages」** 中，将 **「Build and deployment → Source」** 设为 **GitHub Actions**。
2. 在 **Actions** 中选择 **Deploy to GitHub Pages**，对 `main` 分支执行 **Run workflow**，完成首次部署。

**更新方式**

- **自动更新**：本仓库发布正式版本（版本号变动）后，在 Fork 页面点击 **Sync fork** 会自动构建并部署；普通提交不会触发。
- **手动触发**：同样执行 **Deploy to GitHub Pages** 工作流，可立即部署最新代码（包括未发布的提交）。

</details>

<details>
<summary><strong>☁️ 方式四：Cloudflare Workers 部署</strong></summary>

通过内置的 Wrangler 配置，将构建产物作为静态资源部署到 Cloudflare Workers。

**环境变量（可选）**

Cloudflare Workers 不会在部署后改写静态文件，变量必须在构建前设置，例如写入项目根目录的 `.env.local`，变量见 [环境变量](#env-vars)。

**部署**

```bash
npx wrangler login
npm run deploy:cf
```

`deploy:cf` 会先执行 `npm run build`，再通过 `wrangler deploy` 上传 `dist/` 目录。

</details>

<a id="docker-deployment"></a>
<details>
<summary><strong>🐳 方式五：Docker 部署</strong></summary>

使用官方镜像在服务器或本地容器环境中运行。

**Docker CLI**

```bash
docker run -d -p 8080:80 \
  -e DEFAULT_API_URL=https://api.openai.com/v1 \
  ghcr.io/cooksleep/gpt_image_playground:latest
```

使用 host 网络时加 `--network host`，修改监听端口用 `-e PORT=28080`。

**Docker Compose**

```yaml
services:
  gpt-image-playground:
    image: ghcr.io/cooksleep/gpt_image_playground:latest
    environment:
      - DEFAULT_API_URL=https://api.openai.com/v1
    ports:
      - "8080:80"
    restart: unless-stopped
```

**挂载配置文件**

`DEFAULT_API_URL` 指向容器内路径时，宿主机上的 JSON 配置文件需通过 volume 挂载：

```bash
docker run -d -p 8080:80 \
  -v ./gpt-image-config.json:/config/gpt-image-config.json:ro \
  -e DEFAULT_API_URL=/config/gpt-image-config.json \
  ghcr.io/cooksleep/gpt_image_playground:latest
```

**Docker 专属变量**

| 变量 | 说明 |
|------|------|
| `ENABLE_API_PROXY=true` | 开启 Nginx 同源代理，请求发往 `/api-proxy/{路径}` 再转发到 `API_PROXY_URL` |
| `API_PROXY_URL` | 代理转发的完整 API 基础地址（不自动补 `/v1`） |
| `LOCK_API_PROXY=true` | 强制开启代理，用户无法关闭；需同时设置 `ENABLE_API_PROXY=true` |
| `HOST` / `PORT` | Nginx 监听地址和端口，默认 `0.0.0.0:80` |

> 旧版 `API_URL` 已拆分为 `DEFAULT_API_URL` 和 `API_PROXY_URL`，容器启动时自动兼容，无需立即修改。

**Docker 部署跨域代理（可选）**

Docker 部署的网页版遇到浏览器 CORS 限制时，可开启 Nginx 代理。

- 设置 `ENABLE_API_PROXY=true`，将 `API_PROXY_URL` 设为完整的 API 基础地址。OpenAI 兼容接口通常要写到版本前缀，如 `https://api.example.com/v1`；New API 填站点地址即可。
- 使用新配置重建容器，在 **「设置 → API 配置」** 中开启“API 代理”，请求会按 `http://localhost:8080/api-proxy/... -> API_PROXY_URL/...` 转发。

同步自定义服务商的 GET 和 POST 请求按映射路径转发，包括自定义模型列表路径。异步自定义服务商仍需直连上游。

> 开启 API 代理后，任何人都能将你的服务器作为代理来请求目标 API。建议仅在有访问控制（如 IP 白名单）或本地网络中开启。

**隐藏上游 API 地址（可选）**

同时开启 `ENABLE_API_PROXY` 和 `LOCK_API_PROXY`，真实地址只写在 `API_PROXY_URL` 中：

- OpenAI 兼容接口：`DEFAULT_API_URL` 留空或填占位地址（如 `https://proxy`）。
- 自定义供应商：预置 JSON 中的 `baseUrl` 留空并设置 `apiProxy: true`（仅支持同步配置）。

```bash
docker run -d -p 8080:80 \
  -e DEFAULT_API_URL= \
  -e API_PROXY_URL=https://real-api.example.com/v1 \
  -e ENABLE_API_PROXY=true \
  -e LOCK_API_PROXY=true \
  ghcr.io/cooksleep/gpt_image_playground:latest
```

**更新方式**

使用 `latest` 标签时，重新拉取镜像并重启即可（如 `docker compose pull && docker compose up -d`）。需要固定版本时使用版本号标签（如 `0.2.x`）。

</details>

<details>
<summary><strong>💻 方式六：本地开发与静态构建</strong></summary>

**1. 环境变量（可选）**

在项目根目录新建 `.env.local`：

```dotenv
VITE_DEFAULT_API_URL=https://api.openai.com/v1
```

**2. 安装依赖并启动**

```bash
npm install
npm run dev
```

**3. 本地开发跨域代理（可选）**

本地开发遇到浏览器 CORS 限制时，可开启开发服务器代理：

```bash
cp dev-proxy.config.example.json dev-proxy.config.json
```

- 将 `dev-proxy.config.json` 中的 `target` 设为完整的 API 基础地址。代理不会自动补 `/v1`，OpenAI 兼容接口通常要写到版本前缀，如 `https://api.example.com/v1`；New API 填站点地址即可。
- 重启开发服务器，在 **「设置 → API 配置」** 中开启“API 代理”，请求会按 `http://localhost:5173/api-proxy/... -> target/...` 转发。
- 仅在 `npm run dev` 时生效，不影响构建产物。

**4. 本地故障模拟 API（可选）**

复现图片 URL 跨域、接口返回结构异常、原始响应查看等问题时，可启动内置模拟服务：

```powershell
npm run mock:api
```

用法见 [本地故障模拟 API](docs/mock-image-api.md)。

**5. 构建静态产物**

```bash
npm run build
```

产物位于 `dist/`，可部署到任意静态文件服务器（如 Nginx、Netlify）。

</details>

---

<a id="env-vars"></a>
## ⚙️ 环境变量

以下变量适用于所有部署方式。使用时注意：

- 构建时变量需在构建前设置。
- Docker 使用去掉 `VITE_` 前缀的同名变量，在容器启动时读取。
- Docker 和客户端的专用变量见各自的部署方式。

| 构建时变量 | Docker 变量 | 说明 |
|------|------|------|
| `VITE_DEFAULT_API_URL` | `DEFAULT_API_URL` | 预置配置，见下文 |
| `VITE_LOCK_PRESET_CONFIG_PARAMS=true` | `LOCK_PRESET_CONFIG_PARAMS=true` | 锁定预置配置中除 API Key 外的参数，禁止编辑随预置引入的自定义供应商；当前锁定配置引用的供应商解除引用后才能删除 |
| `VITE_PREVENT_PRESET_CONFIG_DELETION=true` | `PREVENT_PRESET_CONFIG_DELETION=true` | 禁止删除预置配置及随预置引入的自定义供应商，不锁定参数，普通配置不受影响 |
| `VITE_SHOW_PRESET_CONFIG_ONLY=true` | `SHOW_PRESET_CONFIG_ONLY=true` | 只允许使用当前预置配置，禁止创建、复制、删除、拖动配置，禁止切换供应商和管理自定义供应商；未开启锁定时参数仍可编辑，API Key 始终可编辑 |
| `VITE_SHOW_CONFIG_CHANGE_DIALOG=false` | `SHOW_CONFIG_CHANGE_DIALOG=false` | 关闭链接导入配置时的变更确认弹窗，直接导入；默认开启，已有相同配置始终不弹窗 |
| `VITE_DEFAULT_UI_FONT` | `DEFAULT_UI_FONT` | 默认界面字体：`builtin`（内置，默认）、`system`（系统字体）或本机已安装的字体名称 |
| `VITE_DEFAULT_MONO_FONT` | `DEFAULT_MONO_FONT` | 默认代码字体，取值规则同 `VITE_DEFAULT_UI_FONT` |
| `VITE_BUILTIN_FONT_SOURCE` | `BUILTIN_FONT_SOURCE` | 内置字体来源：`cdn`（默认，公共 CDN）或 `local`（[`fonts/`](fonts) 目录中的文件） |

> 旧变量 `VITE_SHOW_DEFAULT_CONFIG_ONLY`／`SHOW_DEFAULT_CONFIG_ONLY` 仍可使用，等同于对应的 `SHOW_PRESET_CONFIG_ONLY`。

---

<a id="preset-config"></a>
## 📋 预置配置

`VITE_DEFAULT_API_URL` 支持三种写法。

**1. API 地址**

```dotenv
VITE_DEFAULT_API_URL=https://api.openai.com/v1
```

适合只提供一个配置的部署：

- 自动创建 ID 为 `default-openai` 的 OpenAI 兼容预置配置，模型、超时等使用应用默认值。
- 地址末尾带 `/` 时直接拼接接口，不补 `/v1`。
- 之后改用 JSON 或导入链接时，把 `id` 设为 `default-openai` 即可继续更新这个配置。

**2. API 地址 + 查询参数**

```dotenv
VITE_DEFAULT_API_URL=https://api.openai.com/v1?model=gpt-image-2.6-sunburst&apiMode=images
```

在地址后追加参数，预填 Key、模型等字段。可用参数与下文 [URL 传参快速填充](#url-quick-fill) 相同（`profileId` 除外）。

**3. 完整 JSON**

需要预置多个配置、自定义供应商或 Agent 时，按下文 JSON 格式编写，再用以下任一方式提供：

- **仓库内或本地文件（推荐）**：填写相对项目根目录的路径，如 `./gpt-image-config.example.json`。Docker 中填写容器内路径，宿主机文件需挂载到容器内。
- **远程文件**：填写以 `.json` 结尾的 HTTP／HTTPS 地址，只需部署服务器能访问（可位于内网），用户浏览器不必能访问。
- **导入链接**：在 [Vercel 在线体验](https://gpt-image-playground.cooksleep.dev) 或 [GitHub Pages 在线体验](https://cooksleep.github.io/gpt_image_playground) 中配置好后，复制配置的导入链接（不勾选“New API 变量配置”）。链接只包含当前选中的配置及其关联的自定义供应商。

```dotenv
VITE_DEFAULT_API_URL=./gpt-image-config.example.json
VITE_DEFAULT_API_URL=https://example.com/gpt-image-config.json
VITE_DEFAULT_API_URL=https://你的域名?settings=%7B%22profiles%22%3A%5B...%5D%7D
```

本地文件、远程 JSON 和 `?settings=` 链接在构建、开发服务器启动或容器启动时校验并内嵌。自定义供应商 ID 必须唯一，且不能使用内置供应商 ID。配置或 Agent 引用无效时，部署会停止并提示原因。

**重新部署时**

- **参数更新**：API 地址、模型、超时等与上次部署快照比较。部署值变化时覆盖一次本地值，之后保留用户修改，直到部署值再次变化。
- **API Key**：始终由用户在本地管理，重新部署不覆盖。
- **排序与删除**：预置配置可拖动；预置配置和预置供应商均可删除，删除后重新部署不会恢复。需要锁定参数或禁止删除时，使用上文的限制变量。
- **下线预置清理**：部署端移除某个预置后，若用户未修改过且无历史任务引用，自动从本地删除；否则转为普通配置保留。
- **失效供应商清理**：随预置引入的自定义供应商不再被任何配置使用、且从未被用户修改时，自动清理。

<a id="preset-config-json"></a>
### JSON 格式

顶层字段：

- **`profiles`**（数组）：预置的 API 配置列表，每项对应用户配置列表中的一个配置。
- **`customProviders`**（可选数组）：配置非标准 API 的请求参数、任务查询和结果读取方式，见 [自定义供应商](#custom-provider-config)。只使用内置供应商时可省略。
- **`agent`**（可选对象）：Agent 的独立 API 模式及文本、图像配置选择，见下方示例。

`profiles` 中每项的字段：

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | 定向更新时填写 | 配置标识，见表下说明。 |
| `isDefault` | 否 | 有多个配置时为默认项设置 `true`（只能有一个），新用户首次使用时自动选中；只有一个配置时不填。 |
| `description` | 否 | 配置说明，支持 Markdown，显示在“当前配置”下方的说明卡片中。 |
| `showInModelList` | 否 | 在输入框模型列表中展示此配置及其模型，默认 `false`。当前配置的模型始终可见。 |
| `name` | 是 | 配置名称。 |
| `provider` | 是 | `"openai"`（OpenAI 兼容）、`"google"`（Google）、`"xai"`（xAI）、`"bytedance"`（字节跳动）、`"new-api"`（New API，New API 渠道优先使用）、`"sb2api-async"`（sub2api 异步）、`"fal"`（fal.ai），或 `customProviders` 中的供应商 ID。 |
| `baseUrl` | 是 | API 基础地址，末尾 `/` 的规则见表下说明；fal.ai 可留空。 |
| `apiProxy` | 否 | 网页版是否使用部署端 API 代理，默认 `false`。桌面端和 CLI 忽略此开关。 |
| `apiKey` | 否 | API Key。建议省略，由用户自行填写。 |
| `apiMode` | 否 | `"images"` 或 `"responses"`，默认 `"images"`。 |
| `model` | 是 | 模型 ID。多个模型以逗号分隔，默认使用第一个，用户可在首页切换。 |
| `reasoningEffort` | 否 | 文本模型推理强度：`none`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max`。省略时使用模型默认值。 |
| `imageGenerationModel` | 否 | Responses API 的 `image_generation` 工具模型，可填任意该接口支持的图像模型，如 `gpt-image-2.6-sunburst`、`gpt-image-2.6-flare`；留空时不发送，使用 API 默认值。 |
| `svgModel` | 否 | SVG 编写模型。OpenAI 兼容和 New API 的 Images API 留空使用 `gpt-6.2-sol`；Responses API 留空不指定，由接口使用外层 Responses 模型或默认编写模型；fal.ai 留空使用接口默认模型；原生支持 SVG 的模型无需填写。 |
| `svgReasoningEffort` | 否 | SVG 编写模型的推理强度：`none`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max`。省略时使用编写模型自身默认值，fal.ai 不适用。 |
| `streamImages` | 否 | 流式传输开关，适用于 OpenAI 兼容、New API 与 Google；Google 及 OpenAI 兼容／New API 的 Responses 模式默认开启，其余默认关闭。 |
| `transparentBackgroundMethod` | 否 | 透明背景实现方式：`"api"`（API 原生）或 `"local"`（本地后处理），默认值见表下说明。 |
| `responseFormatB64Json` | 否 | 是否要求返回 Base64 图片数据。省略时，仅网页版对 `x.ai`、`volces.com`、`bytepluses.com` 及其子域名默认开启；客户端及网页其他域名默认关闭。显式设置 `true` 或 `false` 后不随地址变化。 |
| `timeout` | 否 | 请求超时秒数，默认 600。 |

补充说明：

- **`id`**：之后的链接（查询参数 `profileId`、`settings` 链接）或预置 JSON 携带相同 ID 时，直接更新该配置而非新建。应用内普通分享链接会省略此字段。
- **`baseUrl`**：未以 `/` 结尾时按 OpenAI 规则补齐 `/v1`（Google 补齐 `/v1beta`，字节跳动补齐 `/v3`）；以 `/` 结尾时直接基于该地址请求。New API 填站点地址（末尾 `/v1`、`/v1beta` 等后缀会自动去除）。
- **`transparentBackgroundMethod` 默认值**：OpenAI 兼容、字节跳动和 fal.ai 为 `"api"`，xAI 为 `"local"`，Google 和 New API 按模型自动选择；自定义供应商的生成和编辑请求都映射了 `$params.background` 时为 `"api"`，否则为 `"local"`。

### 示例：仅 OpenAI 兼容

```json
{
  "profiles": [
    {
      "id": "my-openai",
      "description": "使用前请阅读 [接口说明](https://example.com/docs)。",
      "name": "我的 OpenAI 配置",
      "provider": "openai",
      "baseUrl": "https://api.openai.com/v1",
      "model": "gpt-image-2.6-sunburst"
    }
  ]
}
```

### 示例：New API（单配置多模型）

New API 渠道优先使用内置的 `"new-api"` 服务商，单个配置即可按各模型原生接口调用多种模型：

```json
{
  "profiles": [
    {
      "id": "example-new-api",
      "name": "New API",
      "provider": "new-api",
      "baseUrl": "https://newapi.example.com",
      "model": "gpt-image-2.6-sunburst, gemini-nano-banana-3, grok-imagine-image-2.0, doubao-seedream-5-5-261028"
    }
  ]
}
```

- 在 New API 中通过 xAI 渠道调用 Grok 图像模型时，需在该渠道开启「请求体透传」，否则参考图、比例、分辨率和质量字段会被渠道转换过滤。

### 示例：OpenAI 兼容、Google 和 xAI 多配置

```json
{
  "profiles": [
    {
      "id": "example-openai",
      "isDefault": true,
      "showInModelList": false,
      "name": "OpenAI 兼容",
      "provider": "openai",
      "baseUrl": "https://api.openai.com/v1",
      "model": "gpt-image-2.6-sunburst"
    },
    {
      "id": "example-google",
      "showInModelList": false,
      "name": "Google",
      "provider": "google",
      "baseUrl": "https://generativelanguage.googleapis.com/v1beta",
      "model": "gemini-nano-banana-3"
    },
    {
      "id": "example-xai",
      "showInModelList": false,
      "name": "xAI",
      "provider": "xai",
      "baseUrl": "https://api.x.ai/v1",
      "model": "grok-imagine-image-2.0"
    }
  ]
}
```

### 示例：预置 Agent 配置

`agent.apiConfigMode` 决定 Agent 是否使用独立的 API 配置：

- **`off`**：沿用当前 API 配置。
- **`native`**：文本模型通过 Responses API 调用 `image_generation` 工具生成图片。
- **`hybrid`**：文本模型调用自定义工具，再由图像模型生成图片，适用于非原生图像接口或希望拆分文本与图像配置的情况。

```json
{
  "profiles": [
    {
      "id": "default-openai",
      "isDefault": true,
      "name": "图像配置",
      "provider": "openai",
      "baseUrl": "https://api.example.com/v1",
      "apiMode": "images",
      "model": "image-model"
    },
    {
      "id": "default-openai-agent",
      "name": "文本配置",
      "provider": "openai",
      "baseUrl": "https://api.example.com/v1",
      "apiMode": "responses",
      "model": "text-model"
    }
  ],
  "agent": {
    "apiConfigMode": "hybrid",
    "textProfileId": "default-openai-agent",
    "imageProfileId": "default-openai"
  }
}
```

- `textProfileId` 和 `imageProfileId` 引用 `profiles` 中的 ID。
- 文本配置在 `native` 模式下须使用 Responses API 配置；在 `hybrid` 模式下可使用 Responses API、Google 或 New API 的文本模型配置。图像配置可使用任意支持的供应商。
- `agent` 及其三个字段都可省略，随部署更新和锁定的规则与预置配置相同。

---

<a id="custom-provider-config"></a>
## 🔌 自定义供应商

支持接入非标准的图像生成接口，包括同步请求和异步任务。每个模型都可按输出格式、参考图数量或其他已选参数，设置哪些参数可用、哪些必填，以及允许的取值和范围。可以通过以下两种方式让 AI 根据提示词和第三方 API 文档生成配置：

- **作为用户在网页/应用中添加**：进入 **「设置 → API 配置 → 供应商类型 → 创建自定义供应商」**，点击“复制生成提示词”，将提示词和 API 文档发给 AI；复制返回的 JSON，再回到网页或应用点击“从剪贴板粘贴并导入”。
- **作为部署者配置预置供应商**：将 [文档中的提示词](docs/custom-provider-llm-prompt.md) 和 API 文档发给 AI，获取完整配置 JSON，再按 [预置配置](#preset-config) 的说明用于部署。

完整配置方法、字段说明、参数示例及可复制给 AI 的提示词，见 [自定义供应商配置文档](docs/custom-provider-llm-prompt.md)。

---

<a id="cloud-sync"></a>
## ☁️ 云同步（S3 / WebDAV）

在 **「设置 → 云同步」** 中配置自己的 S3 兼容存储或 WebDAV 服务，即可在电脑、手机等多台设备之间增量同步数据，无需部署额外后端。

- **支持协议**：
  - **S3 兼容存储**：支持 Cloudflare R2、AWS S3、Backblaze B2、MinIO、阿里云 OSS、腾讯云 COS 等，可配置服务端点、存储桶、区域、目录前缀以及路径风格（Path-Style）。
  - **WebDAV**：支持自建 WebDAV 容器、Alist、Nextcloud、坚果云等标准 WebDAV 服务。
- **增量同步与合并**：图片按内容哈希去重增量上传下载，任务、收藏夹与 Agent 对话按记录自动合并并同步删除；同步删除记录时会自动清理不再被引用的云端原图，在「设置 → 数据管理」中清空本机数据不会影响云端，如需手动扫描残留图片或重置远端，可在「设置 → 云同步」中清理云端未引用图片或清空云端数据。
- **可控触发与同步范围**：支持分别勾选「包含配置」（含 API 密钥与偏好设置，默认关闭）与「包含任务和图片」（覆盖范围与「数据管理」一致），并可调整传输并发数（1–16，默认 4）；默认手动点击同步，也可按需开启「启动时自动同步」。同步期间会显示高优先级进度弹窗并支持取消。
- **网页版跨域（CORS）说明**：
  - 网页版直连 S3 兼容存储时，需在存储桶中为当前站点配置 CORS 规则，允许 `GET`、`PUT`、`HEAD`、`DELETE` 方法以及 `Authorization`、`Content-Type`、`x-amz-date`、`x-amz-content-sha256` 请求头（或 `*`）。
  - 坚果云等公有 WebDAV 通常不支持浏览器跨域，网页版直连会被浏览器拦截；建议在 Windows 桌面客户端中直连，或通过同域反向代理访问自建 WebDAV，也可改用 S3 兼容存储。

---

<a id="url-quick-fill"></a>
## 🛠️ URL 传参快速填充

单个内置服务商配置可通过 URL 查询参数分享。自定义服务商、多个配置或含配置说明等复杂字段时，使用 `?settings=<JSON>`。

| 参数 | 说明 | 示例 |
|------|------|------|
| `profileId` | 目标配置 ID；匹配到同 ID 配置时直接更新 | `?profileId=my-service` |
| `provider` | 内置服务商 ID，可选 `openai`、`google`、`xai`、`bytedance`、`new-api`、`sb2api-async`、`fal`，省略时默认 `openai` | `?provider=new-api` |
| `showInModelList` | 在输入框模型列表中展示此配置及其模型，默认关闭 | `?showInModelList=true` |
| `profileName` | 配置名称，默认“URL 参数配置” | `?profileName=我的配置` |
| `apiUrl` | API Base URL | `?apiUrl=https://api.example.com/v1` |
| `apiKey` | API Key | `?apiKey=sk-xxxx` |
| `apiMode` | `images` 或 `responses`，默认 `images` | `?apiMode=responses` |
| `model` | 模型 ID，多个模型以逗号分隔，可在首页切换 | `?model=gpt-image-2.6-sunburst,gpt-image-2` |
| `reasoningEffort` | 文本模型推理强度 | `?reasoningEffort=high` |
| `imageGenerationModel` | Responses API 的图像生成工具模型，留空使用 API 默认值 | `?imageGenerationModel=gpt-image-2.6-sunburst` |
| `svgModel` | SVG 编写模型；留空行为见上方配置字段说明 | `?svgModel=gpt-6.2-sol` |
| `svgReasoningEffort` | SVG 编写模型的独立推理强度，fal.ai 不适用 | `?svgReasoningEffort=high` |
| `streamImages` | 流式传输，`true` 开启、`false` 关闭 | `?streamImages=true` |
| `streamPartialImages` | 中间步骤图像数（需配合 streamImages） | `?streamPartialImages=2` |
| `transparentBackgroundMethod` | 透明背景实现方式：`api`（原生）或 `local`（本地后处理） | `?transparentBackgroundMethod=local` |
| `responseFormatB64Json` | 是否要求返回 Base64 图片数据，留空按默认值 | `?responseFormatB64Json=false` |
| `codexCli` | Codex CLI 兼容模式 | `?codexCli=true` |
| `timeout` | 请求超时秒数 | `?timeout=600` |

手写链接省略参数时，更新已有配置会保留原值（切换服务商时，未指定的连接参数改用目标服务商的设置），新建配置使用部署或程序默认值。应用复制的链接只携带该服务商适用的参数。`reasoningEffort=`、`svgModel=`、`svgReasoningEffort=`、`responseFormatB64Json=` 均表示恢复默认。

在客户端中，复制导入链接后切回客户端，即会提示导入。

集成示例（New API 聊天系统）：

```text
https://gpt-image-playground.cooksleep.dev?provider=new-api&apiUrl={address}&apiKey={key}&model=gpt-image-2.6-sunburst
```

```text
https://cooksleep.github.io/gpt_image_playground?provider=new-api&apiUrl={address}&apiKey={key}&model=gpt-image-2.6-sunburst
```

---

<a id="announcements"></a>
## 📢 公告卡片

[`public/announcements.json`](public/announcements.json) 定义启动时显示的公告卡片，随应用一起打包。

- **添加公告**：在数组中追加一个对象，媒体文件放在 `public/announcements/` 中。
- **关闭公告**：自行部署时把该文件改为 `[]`。

| 字段 | 说明 |
|------|------|
| `id` | 必填，唯一标识；已读记录按 id 保存，换 id 才会再次提示 |
| `title` | 必填，标题 |
| `content` | 必填，Markdown 正文 |
| `note` | 可选，正文下方的次要说明（纯文本） |
| `when` | 可选，显示条件，缺省时总是显示 |
| `action` | 可选，主按钮 `{ "label": "下载客户端", "url": "https://..." }` |
| `media` | 可选，卡片顶部的媒体 `{ "type": "html" \| "image", "src": "announcements/xxx.html", "aspectRatio": "16/9" }` |
| `locales` | 可选，按语言代码（如 `"en"`、`"zh-CN"`）覆盖展示文案与媒体地址，支持 `title`、`content`、`note`、`actionLabel`、`mediaSrc`，同一 `id` 共享已读状态 |

`media.src` 为不以 `/` 开头的相对路径；`html` 页面需引用同目录下的外部 `.css`、`.js` 文件。

`when` 是一个对象，每个键都要满足：

- 值可以是字面量（等于）、数组（等于其中之一）或运算对象 `{ "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "in": 值 }`。
- 可用 `all`、`any`、`not` 组合条件。
- 条件写错时该条公告不显示，并在控制台提示。

| 变量 | 取值 |
|------|------|
| `platform` | `"web"` 或 `"client"` |
| `os` | `"windows"`、`"macos"`、`"linux"`、`"android"`、`"ios"` 或 `"other"` |
| `language` | 应用当前界面语言，`"zh-CN"` 或 `"en"` |
| `version` | 当前应用版本，如 `{ "gte": "0.8.0" }` |
| `imageCount` | 画廊中成功生成的图片数 |
| `taskCount` | 画廊任务数 |
| `standalone` | 网页版是否以 PWA 方式运行 |
| `now` | 当前时间，写带时区的 ISO 时间，如 `{ "lt": "2026-12-01T00:00:00+08:00" }` |

示例：

```json
[
  { "id": "web-windows", "title": "网页版 Windows 用户", "content": "……", "when": { "platform": "web", "os": "windows" } },
  { "id": "power-user", "title": "已生成超过 100 张图片", "content": "……", "when": { "imageCount": { "gt": 100 } } }
]
```

---

## 💻 技术栈

<div align="center">
  <br>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://vite.dev/"><img src="https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS_3-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS 3" /></a>
  <a href="https://zustand.docs.pmnd.rs/"><img src="https://img.shields.io/badge/Zustand-764ABC?style=for-the-badge&logo=react&logoColor=white" alt="Zustand" /></a>
  <a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Electron" /></a>
  <br>
  <br>
</div>

Linux 客户端使用 Electron（Chromium）渲染，打包为 AppImage；Tauri + WebKitGTK 版本保留在 `src-tauri/`，作为旧版和回退方案。

## 📚 相关文档

| 文档 | 用途 |
|---|---|
| [HANDOFF.md](HANDOFF.md) | 当前版本、环境、密钥位置、发布流程和禁止事项 |
| [docs/electron-port.md](docs/electron-port.md) | Electron 架构、上游同步、命令/迁移移植和排错 |
| [docs/linux-appimage.md](docs/linux-appimage.md) | Tauri 旧版的构建、签名、发布和排错 |
| [docs/custom-provider-llm-prompt.md](docs/custom-provider-llm-prompt.md) | 让 AI 生成自定义供应商配置的提示词 |
| [AGENTS.md](AGENTS.md) | 代码风格、架构约束、国际化维护和发布检查清单 |

## 🔤 字体许可

本项目内置以下两款字体，由 `VITE_BUILTIN_FONT_SOURCE` 决定从公共 CDN 加载还是使用 [`fonts/`](fonts) 目录中的字体文件。完整许可文本位于 [`third-party-licenses/`](third-party-licenses)，也可在应用的 **「设置 → 关于 → 第三方许可」** 中查看。

| 字体 | 版权方 | 许可 | 项目地址 | 许可文件 |
|------|------|------|------|------|
| HarmonyOS Sans SC | Huawei Device Co., Ltd. | HarmonyOS Sans Fonts License Agreement | [HarmonyOS 设计资源](https://developer.huawei.com/consumer/cn/design/resource/)，[许可证（License）](https://github.com/openharmony/resources/blob/master/LICENSE_Fonts) | [`third-party-licenses/HarmonyOS-Sans-LICENSE.txt`](third-party-licenses/HarmonyOS-Sans-LICENSE.txt) |
| Maple Mono NF CN | The Maple Mono Project Authors | SIL Open Font License 1.1 | [subframe7536/maple-font](https://github.com/subframe7536/maple-font) | [`third-party-licenses/MapleMono-LICENSE.txt`](third-party-licenses/MapleMono-LICENSE.txt) |

- HarmonyOS Sans SC 为官方未经修改的 TTF 文件（Regular、Medium、Bold）。
- Maple Mono NF CN 取自官方 v7.9 Release 的 Regular 字重，按 OFL 转换为 woff2 格式，未改动字形和名称。

## 📄 许可证 & 致谢

本分支基于上游项目修改，遵循 [MIT License](LICENSE) 开源；原始版权归 [CookSleep](https://github.com/CookSleep) 所有。

特别致谢：[LINUX DO](https://linux.do)

## ⭐ Star History

<div align="center">
  <a href="https://www.star-history.com/?repos=CookSleep%2Fgpt_image_playground&type=date&legend=top-left">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=CookSleep/gpt_image_playground&type=date&theme=dark&legend=top-left&sealed_token=YDhR-bhWDaCuWPSxXgtqShoQoM84wroDOtJOM_4TtQsdxIYcQoVPIykb3dHxXo__YPI7b2HlcrMitDbXkJw0dQi68bJOx5xCCqyz8qVdokdcPKMOSbNWOhsDYv6FKKQW40xKkkOqjme8AnR-T9z3i6bq83j47rR6WiNC1n6uVaVf3Ksm8JOf0y9lpXpj" />
      <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=CookSleep/gpt_image_playground&type=date&legend=top-left&sealed_token=YDhR-bhWDaCuWPSxXgtqShoQoM84wroDOtJOM_4TtQsdxIYcQoVPIykb3dHxXo__YPI7b2HlcrMitDbXkJw0dQi68bJOx5xCCqyz8qVdokdcPKMOSbNWOhsDYv6FKKQW40xKkkOqjme8AnR-T9z3i6bq83j47rR6WiNC1n6uVaVf3Ksm8JOf0y9lpXpj" />
      <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=CookSleep/gpt_image_playground&type=date&legend=top-left&sealed_token=YDhR-bhWDaCuWPSxXgtqShoQoM84wroDOtJOM_4TtQsdxIYcQoVPIykb3dHxXo__YPI7b2HlcrMitDbXkJw0dQi68bJOx5xCCqyz8qVdokdcPKMOSbNWOhsDYv6FKKQW40xKkkOqjme8AnR-T9z3i6bq83j47rR6WiNC1n6uVaVf3Ksm8JOf0y9lpXpj" />
    </picture>
  </a>
</div>
