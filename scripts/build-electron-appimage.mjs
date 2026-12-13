#!/usr/bin/env node
// 构建 Electron AppImage，并用 Tauri 的 minisign 私钥签名，生成与现有客户端兼容的 latest.json。
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(root, 'dist-release-electron')
const APPIMAGE_DIR = join(root, 'dist-electron')
const RELEASE_REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

const fail = (message) => {
  console.error(`\n${message}\n`)
  process.exit(1)
}

function normalizeRepo(value) {
  const match = String(value).trim().match(/(?:^|github\.com[/:])([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/)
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
if (!RELEASE_REPO_PATTERN.test(repo)) fail('无法确定更新仓库。请设置 GIP_RELEASE_REPO=owner/repo，或把 origin 指向你的 GitHub 仓库。')
if (repo === 'CookSleep/gpt_image_playground') fail('origin 仍指向原作者仓库，它没有 Linux 更新包。')

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
const artifactName = `GPT.Image.Playground_${version}_amd64.AppImage`
const artifact = join(APPIMAGE_DIR, artifactName)

function releaseNotes() {
  const path = join(root, 'RELEASE.md')
  if (!existsSync(path)) return ''
  const lines = readFileSync(path, 'utf8').split(/\r?\n/)
  const start = lines.findIndex((line) => line.startsWith(`## v${version}（`))
  if (start === -1) return ''
  const body = [lines[start]]
  for (let i = start + 1; i < lines.length; i += 1) {
    // 只截到下一个版本的中文标题，保留紧跟其后的英文段落
    if (/^## v[\d.]+（/.test(lines[i])) break
    body.push(lines[i])
  }
  return body.join('\n').trim()
}

function resolveKeyPath() {
  const candidates = [
    process.env.TAURI_SIGNING_PRIVATE_KEY_PATH,
    process.env.TAURI_SIGNING_PRIVATE_KEY,
    join(os.homedir(), '.tauri', 'gpt-image-playground.key'),
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  fail('需要 Tauri 签名私钥。请设置 TAURI_SIGNING_PRIVATE_KEY_PATH 或把私钥放在 ~/.tauri/gpt-image-playground.key。')
}

if (!process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD) fail('需要 TAURI_SIGNING_PRIVATE_KEY_PASSWORD。')

console.log('构建前端…')
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' })

console.log('构建 Electron AppImage…')
const build = spawnSync('npx', ['electron-builder', '--linux', 'AppImage', '--publish', 'never'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, GIP_RELEASE_REPO: repo },
})
if (build.status !== 0) process.exit(build.status ?? 1)
if (!existsSync(artifact)) fail(`找不到 AppImage：${relative(root, artifact)}`)

console.log('签名…')
const keyPath = resolveKeyPath()
const sign = spawnSync(
  'npx',
  [
    'tauri', 'signer', 'sign',
    '-f', keyPath,
    '--app-version', version,
    artifact,
  ],
  {
    cwd: root,
    stdio: 'inherit',
    // 密码通过环境变量传入，避免出现在进程参数和构建日志里
    env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD },
  },
)
if (sign.status !== 0) process.exit(sign.status ?? 1)

const sigPath = `${artifact}.sig`
if (!existsSync(sigPath)) fail(`找不到签名文件：${relative(root, sigPath)}`)
const signature = readFileSync(sigPath, 'utf8').trim()
const assetName = artifactName.replace(/\s+/g, '.')
const latest = {
  version,
  notes: releaseNotes(),
  pub_date: new Date().toISOString(),
  platforms: {
    'linux-x86_64': {
      signature,
      url: `https://github.com/${repo}/releases/download/v${version}/${encodeURIComponent(assetName)}`,
    },
  },
}
mkdirSync(OUT_DIR, { recursive: true })
writeFileSync(join(OUT_DIR, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`)
writeFileSync(join(OUT_DIR, artifactName), readFileSync(artifact))
writeFileSync(join(OUT_DIR, `${artifactName}.sig`), `${signature}\n`)

console.log('\n构建完成：')
console.log(`  ${relative(root, join(OUT_DIR, artifactName))}`)
console.log(`  ${relative(root, join(OUT_DIR, `${artifactName}.sig`))}`)
console.log(`  ${relative(root, join(OUT_DIR, 'latest.json'))}`)
console.log(`\n发布到 GitHub Release：标签 v${version}，上传上述文件。`)