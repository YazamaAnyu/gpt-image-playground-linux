#!/usr/bin/env node
// Linux AppImage 构建与更新包打包：
// 生成带本仓库更新源和公钥的 Tauri 配置，调用 tauri build 产出 AppImage 与更新包，
// 再生成 latest.json。CI 中可用 --config-only / --package-only 分步执行。
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = new Set(process.argv.slice(2))
const configOnly = args.has('--config-only')
const packageOnly = args.has('--package-only')
const baseIndex = process.argv.indexOf('--base')
const basePath = baseIndex === -1 ? '' : resolve(process.argv[baseIndex + 1] ?? '')

const CONFIG_PATH = join(root, 'src-tauri', 'tauri.linux.generated.json')
const OUT_DIR = join(root, 'dist-release')
const RELEASE_REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

const fail = (message) => {
  console.error(`\n${message}\n`)
  process.exit(1)
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

/** 接受 owner/repo、完整 URL 和 git@github.com:owner/repo.git */
function normalizeRepo(value) {
  const match = value.trim().match(/(?:^|github\.com[/:])([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/)
  return match ? `${match[1]}/${match[2]}` : ''
}

function repoFromOrigin() {
  try {
    return normalizeRepo(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }))
  } catch {
    return ''
  }
}

const repo = normalizeRepo(process.env.GIP_RELEASE_REPO ?? '') || repoFromOrigin()
if (!RELEASE_REPO_PATTERN.test(repo)) {
  fail('无法确定更新仓库。请设置 GIP_RELEASE_REPO=owner/repo，或把 origin 指向你的 GitHub 仓库。')
}
if (repo === 'CookSleep/gpt_image_playground') {
  fail('origin 仍指向原作者仓库，它没有 Linux 更新包。请先 fork 并设置 GIP_RELEASE_REPO=你的用户名/gpt_image_playground。')
}

const endpoint = process.env.GIP_UPDATER_ENDPOINT?.trim()
  || `https://github.com/${repo}/releases/latest/download/latest.json`

function readPubkey() {
  const fromEnv = process.env.GIP_UPDATER_PUBKEY?.trim()
  if (fromEnv) return fromEnv
  const path = join(root, 'src-tauri', 'updater.pubkey')
  if (existsSync(path)) return readFileSync(path, 'utf8').trim()
  fail('缺少更新公钥。请运行 `npx tauri signer generate -w ~/.tauri/gpt-image-playground.key`，把生成的 .pub 文件内容写入 src-tauri/updater.pubkey 或设置 GIP_UPDATER_PUBKEY。')
}

function writeConfig() {
  const config = {
    bundle: {
      targets: ['appimage'],
      icon: ['icons/32x32.png', 'icons/128x128.png', 'icons/128x128@2x.png', 'icons/icon.png'],
    },
    plugins: {
      updater: {
        pubkey: readPubkey(),
        endpoints: [endpoint],
        requireSignedVersion: true,
      },
    },
  }
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`)
  console.log(`已生成 ${relative(root, CONFIG_PATH)}（更新源 ${endpoint}）`)
}

function releaseNotes(version) {
  const path = join(root, 'RELEASE.md')
  if (!existsSync(path)) return ''
  const lines = readFileSync(path, 'utf8').split(/\r?\n/)
  const start = lines.findIndex((line) => line.startsWith(`## v${version}（`))
  if (start === -1) return ''
  const body = [lines[start]]
  for (let i = start + 1; i < lines.length; i += 1) {
    if (lines[i].startsWith('## v')) break
    body.push(lines[i])
  }
  return body.join('\n').trim()
}

function findArtifacts() {
  const dir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'appimage')
  if (!existsSync(dir)) fail(`找不到 AppImage 输出目录 ${relative(root, dir)}，请先执行构建。`)
  const files = readdirSync(dir)
  const appimage = files.find((name) => name.endsWith('.AppImage'))
  if (!appimage) fail(`找不到 AppImage 文件（*.AppImage）。`)
  // 新版 Tauri 直接签名 AppImage；旧版输出 .AppImage.tar.gz，两种都兼容
  const gz = files.find((name) => name.endsWith('.AppImage.tar.gz') && files.includes(`${name}.sig`))
  const artifact = gz ?? appimage
  const sig = `${artifact}.sig`
  if (!files.includes(sig)) fail(`找不到签名文件 ${sig}，请确认构建时使用了与 src-tauri/updater.pubkey 配对的私钥。`)
  return { dir, appimage, artifact, sig }
}

function packageLatest() {
  const version = readJson(join(root, 'package.json')).version
  const { dir, appimage, artifact, sig } = findArtifacts()
  const signature = readFileSync(join(dir, sig), 'utf8').trim()
  // GitHub 会把上传文件名中的空格替换为点，更新地址必须使用替换后的名字
  const assetName = artifact.replace(/\s+/g, '.')
  const url = `https://github.com/${repo}/releases/download/v${version}/${encodeURIComponent(assetName)}`

  let platforms = {
    'linux-x86_64': { signature, url },
  }
  if (basePath && existsSync(basePath)) {
    try {
      const base = readJson(basePath)
      platforms = { ...(base.platforms ?? {}), ...platforms }
    } catch (err) {
      console.warn(`忽略无效的 base latest.json：${err instanceof Error ? err.message : err}`)
    }
  }

  const latest = {
    version,
    notes: releaseNotes(version),
    pub_date: new Date().toISOString(),
    platforms,
  }
  mkdirSync(OUT_DIR, { recursive: true })
  const out = join(OUT_DIR, 'latest.json')
  writeFileSync(out, `${JSON.stringify(latest, null, 2)}\n`)

  console.log('\n构建完成：')
  console.log(`  ${relative(root, join(dir, appimage))}  ${(statSync(join(dir, appimage)).size / 1024 / 1024).toFixed(1)} MB`)
  if (artifact !== appimage) console.log(`  ${relative(root, join(dir, artifact))}`)
  console.log(`  ${relative(root, join(dir, sig))}`)
  console.log(`  ${relative(root, out)}`)
  console.log(`\n发布到 GitHub Release：标签 v${version}，上传上述文件，latest.json 作为更新源。`)
}

if (packageOnly) {
  packageLatest()
  process.exit(0)
}

writeConfig()
if (configOnly) process.exit(0)

if (!process.env.TAURI_SIGNING_PRIVATE_KEY && !process.env.TAURI_SIGNING_PRIVATE_KEY_PATH) {
  fail('构建更新包需要签名私钥。请设置 TAURI_SIGNING_PRIVATE_KEY（私钥内容或文件路径）和 TAURI_SIGNING_PRIVATE_KEY_PASSWORD。')
}

const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['tauri', 'build', '--config', relative(root, CONFIG_PATH), '--bundles', 'appimage'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VITE_RELEASE_REPO: repo },
  },
)
if (result.status !== 0) process.exit(result.status ?? 1)

packageLatest()
