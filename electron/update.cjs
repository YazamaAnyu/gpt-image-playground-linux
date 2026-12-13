// 应用内更新：沿用 Tauri 版的 latest.json 与 minisign 签名格式，
// 已安装的 AppImage 客户端可以继续通过同一个更新源升级。
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { net } = require('electron')

const RELEASE_REPO = process.env.GIP_RELEASE_REPO || 'YazamaAnyu/gpt-image-playground-linux'
const LATEST_URL = `https://github.com/${RELEASE_REPO}/releases/latest/download/latest.json`
const META_FILE = 'update.json'
const PACKAGE_FILE = 'update.bin'

function compareVersions(a, b) {
  const parts = (v) => String(v).trim().replace(/^v/i, '').split(/[-+]/)[0].split('.').map((p) => Number.parseInt(p, 10) || 0)
  const left = parts(a)
  const right = parts(b)
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function updatesDir(dataDir) {
  return path.join(dataDir, 'updates')
}

function readMeta(dataDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(updatesDir(dataDir), META_FILE), 'utf8'))
  } catch {
    return null
  }
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    fs.createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject)
  })
}

function updateReady(dataDir, currentVersion) {
  const meta = readMeta(dataDir)
  if (!meta || !Number.isFinite(compareVersions(meta.version, currentVersion)) || compareVersions(meta.version, currentVersion) <= 0) return null
  const file = path.join(updatesDir(dataDir), PACKAGE_FILE)
  if (!fs.existsSync(file)) return null
  // 校验文件完整性；失败时清理，避免反复提示一个损坏的包
  return sha256File(file).then((hash) => {
    if (hash === meta.sha256) return meta.version
    fs.rmSync(updatesDir(dataDir), { recursive: true, force: true })
    return null
  })
}

async function fetchLatest(t = (key) => key) {
  const res = await net.fetch(LATEST_URL, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw t('updateFetchFailed', { status: res.status })
  return res.json()
}

function readPubkey(appRoot) {
  const candidates = [
    path.join(appRoot, 'src-tauri', 'updater.pubkey'),
    path.join(process.resourcesPath || '', 'updater.pubkey'),
  ]
  for (const file of candidates) {
    try {
      return fs.readFileSync(file, 'utf8').trim().split('\n').pop()
    } catch {}
  }
  return ''
}

async function downloadUpdate(dataDir, appRoot, version, onProgress, currentVersion, t = (key) => key) {
  if (compareVersions(version, currentVersion) <= 0) throw t('updateNotNewer')
  const latest = await fetchLatest(t)
  if (latest?.version !== version) throw t('updateNotPublished', { version })
  const platform = latest.platforms?.['linux-x86_64']
  if (!platform?.url || !platform?.signature) throw t('updateNoPackage')
  const url = String(platform.url)
  if (!/^https:\/\//i.test(url)) throw t('updateHttps')

  const dir = updatesDir(dataDir)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = path.join(dir, 'download.tmp')
  const res = await net.fetch(url)
  if (!res.ok) throw t('updateDownloadFailed', { status: res.status })
  const total = Number(res.headers.get('content-length')) || null
  let downloaded = 0
  const handle = fs.createWriteStream(tmp)
  try {
    for await (const chunk of res.body) {
      const bytes = Buffer.from(chunk)
      downloaded += bytes.length
      if (!handle.write(bytes)) await new Promise((resolve) => handle.once('drain', resolve))
      onProgress?.({ downloaded, total })
    }
  } finally {
    await new Promise((resolve) => handle.end(resolve))
  }

  try {
    const { MinisignVerifier } = await import('@kaito-tokyo/minisign-verify/verify-js/index.mjs')
    const pubkey = readPubkey(appRoot)
    if (!pubkey) throw t('updateMissingKey')
    const sigText = Buffer.from(String(platform.signature), 'base64').toString('utf8')
    const verifier = await MinisignVerifier.create(pubkey)
    const result = await verifier.verify(fs.createReadStream(tmp), sigText)
    if (!result.ok) throw t('updateBadSignature')
  } catch (err) {
    fs.rmSync(tmp, { force: true })
    throw err instanceof Error ? err.message : String(err)
  }

  const sha256 = await sha256File(tmp)
  fs.rmSync(path.join(dir, PACKAGE_FILE), { force: true })
  fs.renameSync(tmp, path.join(dir, PACKAGE_FILE))
  fs.writeFileSync(path.join(dir, META_FILE), JSON.stringify({ version, sha256 }))
  return null
}

function installUpdate(dataDir, appImage, t = (key) => key) {
  const meta = readMeta(dataDir)
  const file = path.join(updatesDir(dataDir), PACKAGE_FILE)
  if (!meta || !fs.existsSync(file)) throw t('noDownloadedUpdate')
  if (!appImage) throw t('notAppImage')
  const target = path.resolve(appImage)
  const temp = `${target}.new`
  fs.copyFileSync(file, temp)
  fs.chmodSync(temp, 0o755)
  try {
    fs.renameSync(temp, target)
  } catch (err) {
    try { fs.rmSync(temp, { force: true }) } catch {}
    throw t('replaceAppImageFailed', { detail: err.message })
  }
  fs.rmSync(updatesDir(dataDir), { recursive: true, force: true })
  return target
}

module.exports = { compareVersions, updateReady, downloadUpdate, installUpdate, readMeta }