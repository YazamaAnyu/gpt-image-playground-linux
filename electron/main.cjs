// Electron 主进程：窗口、协议和原 Tauri 命令。
// 前端通过 preload 注入的 __TAURI_INTERNALS__ 调用，页面代码继续走 isTauri 分支。
const {
  app, BrowserWindow, ipcMain, protocol, net, dialog, shell, clipboard, nativeTheme, Menu, nativeImage,
} = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const crypto = require('node:crypto')
const { spawn, execFileSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const { Storage, encodeFile, storageError } = require('./storage.cjs')
const http = require('./http.cjs')
const update = require('./update.cjs')

const APP_ROOT = path.join(__dirname, '..')
const RESOURCES_DIR = fs.existsSync(path.join(process.resourcesPath || '', 'skills'))
  ? (process.resourcesPath || '')
  : path.join(APP_ROOT, 'src-tauri', 'resources')

/** 随包附带的 Skill：中文在 skills/gpt-image-playground，英文在 skills/en/gpt-image-playground */
function skillsDir(language) {
  const subpath = language === 'en' ? ['skills', 'en', 'gpt-image-playground'] : ['skills', 'gpt-image-playground']
  return path.join(RESOURCES_DIR, ...subpath)
}
const ICON_PATH = (() => {
  const packaged = path.join(process.resourcesPath || '', 'icon.png')
  return fs.existsSync(packaged) ? packaged : path.join(APP_ROOT, 'src-tauri', 'icons', 'icon.png')
})()
const DESKTOP_ID = 'gpt-image-playground'
const DIST_DIR = path.join(APP_ROOT, 'dist')
const SCHEME = 'app'
const RENDERER_ORIGIN = `${SCHEME}://gpt-image-playground`
const DEV_SERVER = process.env.GIP_ELECTRON_DEV_SERVER?.trim()
const CURRENT_VERSION = require(path.join(APP_ROOT, 'package.json')).version
const DEEP_LINK_SCHEME = 'gpt-image-playground'

// 与上游 Rust 侧 i18n 一致：数据目录可用前先读 <配置目录>/gpt-image-playground/language 缓存，
// 之后以前端同步的 kv 值（playground-language）为准
let language = 'zh-CN'

function configDir() {
  const xdg = process.env.XDG_CONFIG_HOME
  const base = xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), '.config')
  return path.join(base, 'gpt-image-playground')
}

function savedLanguageFile() {
  return path.join(configDir(), 'language')
}

function systemLanguage() {
  for (const key of ['LC_ALL', 'LC_MESSAGES', 'LANG']) {
    const value = String(process.env[key] ?? '').trim().toLowerCase()
    if (!value) continue
    return value.startsWith('zh') ? 'zh-CN' : 'en'
  }
  return 'en'
}

function resolveLanguageMode(mode, system) {
  if (mode === 'auto') return system
  if (mode === 'zh-CN' || mode === 'en') return mode
  return null
}

function resolveLanguageTag(tag) {
  return String(tag || '').trim().toLowerCase().startsWith('en') ? 'en' : 'zh-CN'
}

/** 主进程展示给用户的简短提示；参数用 {name} 占位 */
const MAIN_MESSAGES = {
  'zh-CN': {
    invalidJson: '数据不是合法 JSON：{detail}',
    failedToWriteDesktopIntegration: '写入桌面图标或 deep link 配置失败：',
    failedToApplyProxy: '应用代理设置失败：',
    storageInitFailed: '存储初始化失败：',
    databaseVersionDamaged: '数据库版本信息已损坏（{value}），无法打开数据库',
    databaseVersionNewer: '数据库版本（{value}）高于当前客户端支持的版本（{max}），请升级客户端',
    dataDirUnavailable: '数据目录不可写（{dir}）：{detail}',
    empty: '（空）',
    chooseDirectory: '选择文件夹',
    saveFile: '保存文件',
    renameLimit: '同名文件过多',
    fileNameInvalid: '文件名不合法',
    saveTaskExpired: '保存任务已失效',
    saveDirExpired: '保存目录已失效',
    dataDirNotSelected: '尚未选择新的数据目录',
    absolutePathRequired: '请选择绝对路径',
    cannotUseRoot: '不能选择根目录',
    cannotUseHome: '不能直接使用用户主目录',
    sameDataDir: '这已经是当前数据目录',
    childOfDataDir: '不能选择当前数据目录的子目录',
    parentOfDataDir: '不能选择当前数据目录的上级目录',
    dataDirNotEmpty: '所选目录不是空目录',
    dataDirUnreadable: '无法读取所选目录',
    cannotUseRootOrHome: '不能选择根目录或用户主目录',
    cannotUseDataDir: '不能选择应用数据目录',
    samePath: '新地址与原地址相同',
    insideDataDir: '原地址位于应用数据目录内，无法确认迁移范围',
    newInsideOld: '新地址位于原地址内，无法迁移',
    oldInsideNew: '原地址位于新地址内，无法迁移',
    dataDirMigrated: '数据目录已迁移',
    dataDirMigratedMessage: '数据已复制到新的目录，旧目录保留作为备份。',
    confirmNewDataDir: '确认新目录中的任务和图片正常后，可以手动删除旧目录。',
    dataDirMigrateFailed: '更改数据目录失败',
    dataDirKept: '数据仍在原目录。',
    reason: '原因：{detail}',
    dataDirMovedFrom: '原目录',
    dataDirMovedTo: '新目录',
    updateNotNewer: '该版本不高于当前版本',
    updateNotPublished: '更新源尚未发布 v{version}，请稍后再试',
    updateNoPackage: '更新包信息中没有适用于当前系统的安装包',
    updateHttps: '更新地址必须是 HTTPS',
    updateFetchFailed: '获取更新信息失败：HTTP {status}',
    updateDownloadFailed: '下载更新包失败：HTTP {status}',
    updateMissingKey: '缺少更新公钥',
    updateBadSignature: '更新包签名校验失败',
    noDownloadedUpdate: '没有已下载的更新包',
    notAppImage: '当前不是以 AppImage 方式运行，无法应用内更新',
    replaceAppImageFailed: '替换 AppImage 失败：{detail}',
    updateLinuxOnly: '应用内更新目前只支持 Linux AppImage',
    unimplementedCommand: '未实现的命令：{cmd}',
    missingId: '缺少 x-id',
    missingMime: '缺少 x-mime',
    badRequestParams: '请求参数不合法',
    unsupportedRequestUrl: '不支持的请求地址：{url}',
    invalidRequestUrl: '请求地址不合法：{url}',
    requestCanceled: '请求已停止',
    responseReadFailed: '连接中断，无法读取响应：{detail}',
    connectFailed: '无法连接到服务器',
    connectionRefused: '连接被拒绝，请检查 API 地址和端口是否正确、服务是否已启动',
    dnsFailed: '无法解析域名，请检查 API 地址是否正确',
    timedOut: '连接超时，服务器长时间没有响应',
    connectionReset: '连接被服务器重置',
    proxyFailed: '无法连接代理服务器，请检查代理地址和端口是否正确、代理软件是否已启动',
    proxyAuth: '代理服务器要求身份验证，请检查代理地址中的用户名和密码',
    tlsFailed: 'TLS 握手失败，请检查服务器证书',
    tooManyRedirects: '重定向次数过多',
    proxyUrlRequired: '代理地址必须包含 http(s)://、主机和端口',
    skillNameMismatch: '同名文件夹不是本应用的 Skill，未删除',
    ipcFailed: 'IPC 调用失败',
  },
  en: {
    invalidJson: 'Invalid JSON: {detail}',
    failedToWriteDesktopIntegration: 'Could not write the desktop entry or deep-link configuration: ',
    failedToApplyProxy: 'Could not apply the proxy setting: ',
    storageInitFailed: 'Could not initialize storage: ',
    databaseVersionDamaged: 'Database version metadata is corrupted ({value}); cannot open database',
    databaseVersionNewer: 'Database version ({value}) is newer than this app supports ({max}). Please update the app.',
    dataDirUnavailable: 'The data folder is not writable ({dir}): {detail}',
    empty: '(empty)',
    chooseDirectory: 'Choose a folder',
    saveFile: 'Save file',
    renameLimit: 'Too many files with the same name',
    fileNameInvalid: 'Invalid file name',
    saveTaskExpired: 'This save task has expired',
    saveDirExpired: 'This save folder has expired',
    dataDirNotSelected: 'Choose a new data folder first',
    absolutePathRequired: 'Choose an absolute path',
    cannotUseRoot: 'The filesystem root cannot be used',
    cannotUseHome: 'Your home folder cannot be used directly',
    sameDataDir: 'This is already the current data folder',
    childOfDataDir: 'A subfolder of the current data folder cannot be used',
    parentOfDataDir: 'A parent folder of the current data folder cannot be used',
    dataDirNotEmpty: 'The selected folder is not empty',
    dataDirUnreadable: 'The selected folder cannot be read',
    cannotUseRootOrHome: 'The filesystem root or your home folder cannot be used',
    cannotUseDataDir: 'The app data folder cannot be used',
    samePath: 'The new folder is the same as the current one',
    insideDataDir: 'The current folder is inside the app data folder, so it cannot be moved safely',
    newInsideOld: 'The new folder is inside the current folder',
    oldInsideNew: 'The current folder is inside the new folder',
    dataDirMigrated: 'Data folder moved',
    dataDirMigratedMessage: 'Your data was copied to the new folder. The old folder was kept as a backup.',
    confirmNewDataDir: 'Once the tasks and images look right in the new folder, you can delete the old one.',
    dataDirMigrateFailed: 'Could not change the data folder',
    dataDirKept: 'Your data is still in the original folder.',
    reason: 'Reason: {detail}',
    dataDirMovedFrom: 'Old folder',
    dataDirMovedTo: 'New folder',
    updateNotNewer: 'That version is not newer than the current one',
    updateNotPublished: 'v{version} has not been published yet. Please try again later.',
    updateNoPackage: 'The update manifest has no package for this system',
    updateHttps: 'The update URL must use HTTPS',
    updateFetchFailed: 'Could not fetch update information: HTTP {status}',
    updateDownloadFailed: 'Could not download the update: HTTP {status}',
    updateMissingKey: 'The update public key is missing',
    updateBadSignature: 'The update signature could not be verified',
    noDownloadedUpdate: 'No downloaded update is available',
    notAppImage: 'In-app updates require running as an AppImage',
    replaceAppImageFailed: 'Could not replace the AppImage: {detail}',
    updateLinuxOnly: 'In-app updates currently only support the Linux AppImage',
    unimplementedCommand: 'Unimplemented command: {cmd}',
    missingId: 'Missing x-id',
    missingMime: 'Missing x-mime',
    badRequestParams: 'Invalid request parameters',
    unsupportedRequestUrl: 'Unsupported URL: {url}',
    invalidRequestUrl: 'Invalid URL: {url}',
    requestCanceled: 'Request canceled',
    responseReadFailed: 'Connection interrupted while reading the response: {detail}',
    connectFailed: 'Could not connect to the server',
    connectionRefused: 'Connection refused. Check the API address, port, and whether the service is running.',
    dnsFailed: 'Could not resolve the domain. Check the API address.',
    timedOut: 'Connection timed out. The server is not responding.',
    connectionReset: 'The connection was reset by the server',
    proxyFailed: 'Could not connect to the proxy server. Check the proxy address, port, and whether the proxy is running.',
    proxyAuth: 'The proxy server requires authentication. Check the user name and password in the proxy URL.',
    tlsFailed: 'TLS handshake failed. Check the server certificate.',
    tooManyRedirects: 'Too many redirects',
    proxyUrlRequired: 'The proxy URL must include the scheme, host, and port',
    skillNameMismatch: 'A folder with the same name is not this app’s Skill, so it was not removed',
    ipcFailed: 'IPC call failed',
  },
}

function m(key, params) {
  const text = MAIN_MESSAGES[language === 'en' ? 'en' : 'zh-CN'][key] ?? key
  return String(text).replace(/\{(\w+)\}/g, (_, name) => String(params?.[name] ?? ''))
}

language = (() => {
  const system = systemLanguage()
  try {
    const saved = fs.readFileSync(savedLanguageFile(), 'utf8').trim()
    return resolveLanguageMode(saved, system) ?? system
  } catch {
    return system
  }
})()

function setLanguage(mode, tag, persist = true) {
  language = resolveLanguageTag(tag)
  if (!persist) return
  const trimmed = String(mode ?? '').trim()
  if (trimmed !== 'auto' && trimmed !== 'zh-CN' && trimmed !== 'en') return
  try {
    fs.mkdirSync(configDir(), { recursive: true })
    fs.writeFileSync(savedLanguageFile(), `${trimmed}\n`)
  } catch {}
}

function defaultDataDir() {
  if (process.env.GIP_DATA_DIR) return process.env.GIP_DATA_DIR
  const xdg = process.env.XDG_DATA_HOME
  const base = xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), '.local', 'share')
  return path.join(base, 'gpt-image-playground')
}

function configDir() {
  const xdg = process.env.XDG_CONFIG_HOME
  const base = xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), '.config')
  return path.join(base, 'gpt-image-playground')
}

function dataDirPointer() {
  return path.join(configDir(), 'data-dir')
}

function readDataDirPointer() {
  try {
    const value = fs.readFileSync(dataDirPointer(), 'utf8').trim()
    return path.isAbsolute(value) ? value : ''
  } catch {
    return ''
  }
}

const DEFAULT_DATA_DIR = defaultDataDir()
const CUSTOM_DATA_DIR = readDataDirPointer()
let dataDirNotice = null

// 下次启动时把默认目录完整复制到设置页选中的目录；旧目录保留作为备份
function resolveDataDir() {
  if (!CUSTOM_DATA_DIR || path.resolve(CUSTOM_DATA_DIR) === path.resolve(DEFAULT_DATA_DIR)) return DEFAULT_DATA_DIR
  try {
    if (!fs.existsSync(CUSTOM_DATA_DIR) && fs.existsSync(DEFAULT_DATA_DIR)) {
      fs.mkdirSync(CUSTOM_DATA_DIR, { recursive: true })
      fs.cpSync(DEFAULT_DATA_DIR, CUSTOM_DATA_DIR, { recursive: true })
      dataDirNotice = {
        kind: 'success',
        title: m('dataDirMigrated'),
        message: m('dataDirMigratedMessage'),
        paths: [[m('dataDirMovedTo'), CUSTOM_DATA_DIR], [m('dataDirMovedFrom'), DEFAULT_DATA_DIR]],
        details: [m('confirmNewDataDir')],
      }
    }
    return CUSTOM_DATA_DIR
  } catch (err) {
    dataDirNotice = {
      kind: 'warning',
      title: m('dataDirMigrateFailed'),
      message: m('dataDirKept'),
      paths: [[m('dataDirMovedTo'), CUSTOM_DATA_DIR], [m('dataDirMovedFrom'), DEFAULT_DATA_DIR]],
      details: [m('reason', { detail: err.message })],
    }
    return DEFAULT_DATA_DIR
  }
}

const DATA_DIR = resolveDataDir()
fs.mkdirSync(DATA_DIR, { recursive: true })

let pickedDataDir = null

/** 找到正在运行的 AppImage 文件；Electron 的 AppRun 不导出 APPIMAGE，需要从父进程或挂载信息推断 */
function findAppImagePath() {
  if (process.env.APPIMAGE) return path.resolve(process.env.APPIMAGE)
  let pid = process.pid
  for (let i = 0; i < 8; i++) {
    let stat
    try {
      stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
    } catch {
      break
    }
    const rest = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/)
    const ppid = Number(rest[1])
    if (!ppid || ppid <= 1 || ppid === pid) break
    try {
      const args = fs.readFileSync(`/proc/${ppid}/cmdline`, 'utf8').split('\0').filter(Boolean)
      const hit = args.find((arg) => /\.AppImage$/i.test(arg))
      if (hit) return path.resolve(fs.readlinkSync(`/proc/${ppid}/cwd`), hit)
    } catch {}
    pid = ppid
  }
  try {
    const mountinfo = fs.readFileSync('/proc/self/mountinfo', 'utf8')
    for (const line of mountinfo.split('\n')) {
      const match = /- fuse\.([^\s]+\.AppImage)\s/.exec(line)
      if (!match) continue
      const name = match[1]
      for (const dir of [
        os.homedir(),
        path.join(os.homedir(), 'Applications'),
        path.join(os.homedir(), 'Downloads'),
        path.join(os.homedir(), '下载'),
        app.getPath('downloads'),
        process.cwd(),
        '/opt',
      ]) {
        const candidate = path.join(dir, name)
        if (fs.existsSync(candidate)) return candidate
      }
    }
  } catch {}
  return null
}

// Chromium 的 localStorage、缓存等放在数据目录内，和 Tauri 的 webview 目录一样随数据目录走
app.setPath('userData', path.join(DATA_DIR, 'electron'))

app.setName('GPT Image Playground')
app.setAppUserModelId('com.cooksleep.gpt-image-playground')
app.commandLine.appendSwitch('ozone-platform-hint', 'auto')
// Wayland 的窗口 app_id 和 X11 的 WM_CLASS 都指向桌面文件名，任务栏才能匹配图标
app.commandLine.appendSwitch('class', DESKTOP_ID)
try {
  app.setDesktopName(`${DESKTOP_ID}.desktop`)
} catch {}

protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])

let storage = null
let storageErrorState = null
try {
  storage = new Storage(DATA_DIR, {
    badVersion: (value) => m('databaseVersionDamaged', { value }),
    newerVersion: (value, max) => m('databaseVersionNewer', { value, max }),
    badJson: (detail) => m('invalidJson', { detail }),
  })
} catch (err) {
  storageErrorState = err && err.code ? err : storageError('unavailable', String(err))
  console.error(m('storageInitFailed'), err)
}

let mainWindow = null
let allowClose = false
let closeTimer = null
const eventListeners = new Map()
let nextEventId = 1
const startupUrls = process.argv.filter((arg) => arg.startsWith(`${DEEP_LINK_SCHEME}://`))
let logEnabled = false

function logFile() {
  return path.join(DATA_DIR, 'logs', 'app.log')
}

function writeLog(level, message) {
  if (!logEnabled) return
  try {
    fs.mkdirSync(path.join(DATA_DIR, 'logs'), { recursive: true })
    const file = logFile()
    if (fs.existsSync(file) && fs.statSync(file).size > 5 * 1024 * 1024) {
      fs.rmSync(`${file}.1`, { force: true })
      fs.renameSync(file, `${file}.1`)
    }
    fs.appendFileSync(file, `${new Date().toISOString()} ${level} ${message}\n`)
  } catch {}
}

function windowByLabel(label) {
  return BrowserWindow.getAllWindows().find((win) => win.__label === label) || mainWindow
}

function sendEvent(event, payload) {
  const listeners = eventListeners.get(event)
  if (!listeners) return
  for (const id of listeners) {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send('gip:callback', id, { event, id, payload })
    }
  }
}

function registerEvent(event, handlerId) {
  if (!eventListeners.has(event)) eventListeners.set(event, new Set())
  eventListeners.get(event).add(handlerId)
  return handlerId
}

function unregisterEvent(event, eventId) {
  eventListeners.get(event)?.delete(eventId)
}

function channelSend(token, message) {
  const match = /^__CHANNEL__:(\d+)$/.exec(String(token || ''))
  if (!match) return
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('gip:callback', Number(match[1]), { index: 0, message })
  }
}

function channelEnd(token) {
  const match = /^__CHANNEL__:(\d+)$/.exec(String(token || ''))
  if (!match) return
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('gip:callback', Number(match[1]), { index: 0, end: true })
  }
}

function mimeFor(file) {
  const ext = path.extname(file).toLowerCase()
  return {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.wasm': 'application/wasm',
    '.txt': 'text/plain; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
  }[ext] || 'application/octet-stream'
}

function resolveDist(pathname) {
  const rel = pathname === '/' || pathname === '' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '')
  const file = path.resolve(DIST_DIR, rel)
  if (file !== DIST_DIR && !file.startsWith(DIST_DIR + path.sep)) return null
  return file
}

function xdgDataHome() {
  const xdg = process.env.XDG_DATA_HOME
  return xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), '.local', 'share')
}

/** 安装桌面文件、图标和 deep link 处理器；运行 AppImage 时任务栏和协议都由这份桌面文件匹配 */
function installDesktopIntegration() {
  const appImage = findAppImagePath()
  if (!appImage) return
  try {
    const dataHome = xdgDataHome()
    const apps = path.join(dataHome, 'applications')
    const iconRoot = path.join(dataHome, 'icons', 'hicolor')
    fs.mkdirSync(apps, { recursive: true })
    // 同时写入多种尺寸；KDE 启动器和任务栏会按当前缩放选择合适的一档
    const source = nativeImage.createFromPath(ICON_PATH)
    for (const size of [512, 256, 128, 64, 48, 32]) {
      const dir = path.join(iconRoot, `${size}x${size}`, 'apps')
      fs.mkdirSync(dir, { recursive: true })
      const image = size === 512 ? source : source.resize({ width: size, height: size, quality: 'best' })
      fs.writeFileSync(path.join(dir, `${DESKTOP_ID}.png`), image.toPNG())
    }
    const iconFile = path.join(iconRoot, '512x512', 'apps', `${DESKTOP_ID}.png`)
    const quote = (value) => `"${value.replace(/(["`$\\])/g, '\\$1')}"`
    const desktop = [
      '[Desktop Entry]',
      'Type=Application',
      'Name=GPT Image Playground',
      'Comment=图片生成与编辑工具，支持多供应商、Agent 和本地画廊。',
      `Exec=${quote(appImage)} %u`,
      // 绝对路径不依赖图标主题缓存，重新登录或 kbuildsycoca 后都能立即显示
      `Icon=${iconFile}`,
      'Terminal=false',
      'Categories=Graphics;',
      'MimeType=x-scheme-handler/gpt-image-playground;',
      `StartupWMClass=${DESKTOP_ID}`,
      `X-AppImage-Version=${CURRENT_VERSION}`,
      '',
    ].join('\n')
    const file = path.join(apps, `${DESKTOP_ID}.desktop`)
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== desktop) fs.writeFileSync(file, desktop)
    try {
      execFileSync('xdg-mime', ['default', `${DESKTOP_ID}.desktop`, 'x-scheme-handler/gpt-image-playground'], { stdio: 'ignore' })
    } catch {}
    try {
      execFileSync('gtk-update-icon-cache', ['-f', '-t', iconRoot], { stdio: 'ignore' })
    } catch {}
    try {
      execFileSync('kbuildsycoca6', ['--noincremental'], { stdio: 'ignore' })
    } catch {}
    try {
      execFileSync('update-desktop-database', [apps], { stdio: 'ignore' })
    } catch {}
  } catch (err) {
    console.warn(m('failedToWriteDesktopIntegration'), err)
  }
}

function windowStateFile() {
  return path.join(DATA_DIR, 'electron-window.json')
}

function readWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'))
    if (state && Number.isFinite(state.width) && Number.isFinite(state.height)) return state
  } catch {}
  return null
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return
  try {
    const bounds = win.getNormalBounds()
    fs.writeFileSync(windowStateFile(), JSON.stringify({ ...bounds, maximized: win.isMaximized() }))
  } catch {}
}

function requestClose(win) {
  if (!win || win.isDestroyed()) return
  saveWindowState(win)
  sendEvent('tauri://close-requested', null)
  clearTimeout(closeTimer)
  // 页面卡死或未回执时 8 秒后强制关闭，与 Tauri 的 close_watch 一致
  closeTimer = setTimeout(() => {
    if (win.isDestroyed()) return
    allowClose = true
    win.destroy()
  }, 8000)
}

function createWindow() {
  const saved = readWindowState()
  const win = new BrowserWindow({
    width: saved?.width ?? 1280,
    height: saved?.height ?? 820,
    x: saved?.x,
    y: saved?.y,
    minWidth: 800,
    minHeight: 600,
    center: !saved,
    frame: false,
    transparent: false,
    icon: ICON_PATH,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#09090b' : '#fafafa',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  win.__label = 'main'
  if (saved?.maximized) win.maximize()
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('console-message', (event) => {
    // Electron 新版以事件对象传参，旧版用位置参数；两种都兼容，避免调试信息被吞掉
    const message = event?.message ?? arguments[2]
    const line = event?.lineNumber ?? 0
    const source = event?.sourceId ?? ''
    console.log(`[renderer:${event?.level ?? ''}] ${message} (${source}:${line})`)
  })
  win.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`页面加载失败：${code} ${description} ${url}`)
  })
  win.webContents.on('did-finish-load', () => {
    console.log(`页面已加载：${win.webContents.getURL()}`)
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(RENDERER_ORIGIN) && !(DEV_SERVER && url.startsWith(DEV_SERVER))) event.preventDefault()
  })
  win.on('resize', () => sendEvent('tauri://resize', win.getContentSize ? { width: win.getContentSize()[0], height: win.getContentSize()[1] } : {}))
  win.on('focus', () => sendEvent('tauri://focus', null))
  win.on('blur', () => sendEvent('tauri://blur', null))
  win.on('close', (event) => {
    if (allowClose) {
      saveWindowState(win)
      return
    }
    event.preventDefault()
    requestClose(win)
  })
  win.on('closed', () => {
    clearTimeout(closeTimer)
    mainWindow = null
  })
  mainWindow = win
  if (DEV_SERVER) void win.loadURL(DEV_SERVER)
  else void win.loadURL(`${RENDERER_ORIGIN}/index.html`)
  return win
}

function ensureStorage() {
  if (!storage) throw storageErrorState || storageError('unavailable', '存储不可用')
  return storage
}

function numberHeader(headers, name) {
  const value = headers?.[name]
  if (value === undefined) return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.round(n)
}

function fileMetaFromHeaders(headers, kind) {
  const meta = {
    id: decodeURIComponent(headers?.['x-id'] ?? ''),
    mime: headers?.['x-mime'] ?? '',
    width: numberHeader(headers, 'x-width'),
    height: numberHeader(headers, 'x-height'),
    source: ['upload', 'generated', 'mask'].includes(headers?.['x-source']) ? headers['x-source'] : null,
    createdAt: numberHeader(headers, 'x-created-at'),
    thumbnailVersion: numberHeader(headers, 'x-thumbnail-version'),
  }
  if (!meta.id) throw storageError('invalid_argument', m('missingId'))
  if (!meta.mime) throw storageError('invalid_argument', m('missingMime'))
  return meta
}

const saveDirs = new Map()
const writes = new Map()
let nextWriteId = 1
let nextSaveDir = 1
let previousDownloadDir = null

function uniqueTarget(dir, name) {
  let target = path.join(dir, name)
  if (!fs.existsSync(target)) return target
  const ext = path.extname(name)
  const stem = name.slice(0, name.length - ext.length)
  for (let i = 2; i < 1000; i++) {
    target = path.join(dir, `${stem} (${i})${ext}`)
    if (!fs.existsSync(target)) return target
  }
  throw new Error(m('renameLimit'))
}

function assertPlainName(name) {
  if (typeof name !== 'string' || !name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
    throw m('fileNameInvalid')
  }
}

function downloadDir() {
  const stored = storage?.metaGet('download_dir')
  if (stored) return stored
  return path.join(app.getPath('downloads'), 'GPT Image Playground')
}

function isInside(child, parent) {
  const c = path.resolve(child)
  const p = path.resolve(parent)
  return c === p || c.startsWith(`${p}${path.sep}`)
}

function isKnownDownloadSource(dir) {
  return ['downloads', 'documents', 'pictures', 'desktop', 'videos', 'music'].some((name) => {
    try {
      return path.resolve(app.getPath(name)) === path.resolve(dir)
    } catch {
      return false
    }
  })
}

function defaultProxy() {
  try {
    const raw = storage?.metaGet('proxy')
    return raw ? JSON.parse(raw) : { mode: 'system', url: '' }
  } catch {
    return { mode: 'system', url: '' }
  }
}

async function applyProxy(setting) {
  const proxy = setting?.mode === 'none'
    ? { mode: 'direct' }
    : setting?.mode === 'custom'
      ? { mode: 'fixed_servers', proxyRules: setting.url, proxyBypassRules: 'localhost,127.0.0.1,::1' }
      : { mode: 'system' }
  try {
    await require('electron').session.defaultSession.setProxy(proxy)
  } catch (err) {
    console.warn(m('failedToApplyProxy'), err)
  }
}

function pluginWindow(cmd, args) {
  const win = windowByLabel(args?.label) || mainWindow
  if (!win) return null
  switch (cmd) {
    case 'is_maximized': return win.isMaximized()
    case 'is_focused': return win.isFocused()
    case 'is_minimized': return win.isMinimized()
    case 'is_visible': return win.isVisible()
    case 'toggle_maximize': win.isMaximized() ? win.unmaximize() : win.maximize(); return null
    case 'maximize': win.maximize(); return null
    case 'unmaximize': win.unmaximize(); return null
    case 'minimize': win.minimize(); return null
    case 'unminimize': win.restore(); return null
    case 'show': win.show(); return null
    case 'hide': win.hide(); return null
    case 'close': requestClose(win); return null
    case 'destroy': allowClose = true; saveWindowState(win); win.destroy(); return null
    case 'set_title': win.setTitle(args.value); return null
    case 'set_focus': win.focus(); return null
    case 'center': win.center(); return null
    case 'scale_factor': return require('electron').screen.getDisplayMatching(win.getBounds()).scaleFactor
    case 'inner_size': { const [width, height] = win.getContentSize(); return { width, height } }
    case 'outer_size': { const [width, height] = win.getSize(); return { width, height } }
    case 'inner_position': { const [x, y] = win.getContentPosition(); return { x, y } }
    case 'outer_position': { const [x, y] = win.getPosition(); return { x, y } }
    default: return null
  }
}

function dirStats(dir) {
  let files = 0
  let bytes = 0
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name)
      if (entry.isDirectory()) walk(file)
      else if (entry.isFile()) {
        files += 1
        try {
          bytes += fs.statSync(file).size
        } catch {}
      }
    }
  }
  try {
    walk(dir)
  } catch {}
  return { files, bytes }
}

function checkDataDirTarget(to) {
  if (!path.isAbsolute(to)) return m('absolutePathRequired')
  if (to === path.parse(to).root) return m('cannotUseRoot')
  if (to === os.homedir()) return m('cannotUseHome')
  const current = path.resolve(DATA_DIR)
  if (path.resolve(to) === current) return m('sameDataDir')
  if (to.startsWith(`${current}${path.sep}`)) return m('childOfDataDir')
  if (current.startsWith(`${to}${path.sep}`)) return m('parentOfDataDir')
  if (fs.existsSync(to)) {
    try {
      if (fs.readdirSync(to).length) return m('dataDirNotEmpty')
    } catch {
      return m('dataDirUnreadable')
    }
  }
  return null
}

function restartApp() {
  const appImage = findAppImagePath()
  if (appImage) {
    spawn('/bin/sh', ['-c', 'sleep 2; exec "$2"', 'sh', String(process.pid), appImage], {
      detached: true,
      stdio: 'ignore',
    }).unref()
  } else {
    app.relaunch()
  }
  app.exit(0)
}

async function handleInvoke(cmd, args, options) {
  if (storage) {
    switch (cmd) {
      case 'kv_get_all': return storage.kvGetAll()
      case 'kv_set': storage.kvSet(args.key, args.value); return null
      case 'kv_remove': storage.kvRemove(args.key); return null
      case 'tasks_get_all': return storage.docsGetAll('tasks')
      case 'task_put': storage.putDoc('tasks', args.id, args.data); return null
      case 'task_delete': storage.db.prepare('DELETE FROM tasks WHERE id = ?').run(args.id); return null
      case 'tasks_clear': storage.docsClear('tasks'); return null
      case 'tasks_commit_deletion': storage.commitTaskDeletion(args.deletedIds, args.tasks, args.conversations); return null
      case 'conversations_get_all': return storage.docsGetAll('agent_conversations')
      case 'conversation_put': storage.putDoc('agent_conversations', args.id, args.data); return null
      case 'conversations_clear': storage.docsClear('agent_conversations'); return null
      case 'conversations_replace': storage.writeConversations(args.conversations, null); return null
      case 'conversations_update': storage.writeConversations(args.conversations, args.deletedIds); return null
      case 'image_get': return encodeFile(storage.getFile('image', args.id))
      case 'thumbnail_get': return encodeFile(storage.getFile('thumbnail', args.id))
      case 'image_meta': return storage.imageMeta(args.id)
      case 'image_dimensions_update': return storage.updateImageDimensions(args.id, args.width, args.height)
      case 'image_put': storage.putFile('image', fileMetaFromHeaders(options?.headers, 'image'), Buffer.from(args)); return null
      case 'thumbnail_put': storage.putFile('thumbnail', fileMetaFromHeaders(options?.headers, 'thumbnail'), Buffer.from(args)); return null
      case 'image_delete': storage.deleteImages([args.id]); return null
      case 'images_clear': storage.deleteImages(null); return null
      case 'image_ids': return storage.imageIds(args?.includeThumbnails === true)
      case 'image_paths': return storage.imagePaths(args.ids)
      case 'image_stats': return storage.imageStats()
      case 'storage_info': return storage.info()
      case 'storage_open_dir': await shell.openPath(storage.root); return null
      case 'data_dir_notice': return { notices: dataDirNotice ? [dataDirNotice] : [], custom: path.resolve(DATA_DIR) !== path.resolve(DEFAULT_DATA_DIR) }
      case 'data_dir_pick': {
        const result = await dialog.showOpenDialog(mainWindow, { title: m('chooseDirectory'), properties: ['openDirectory', 'createDirectory'] })
        if (result.canceled || !result.filePaths[0]) return null
        const to = path.resolve(result.filePaths[0])
        const blocked = checkDataDirTarget(to)
        pickedDataDir = blocked ? null : to
        const stats = dirStats(DATA_DIR)
        return { from: DATA_DIR, to, files: stats.files, bytes: stats.bytes, blocked }
      }
      case 'data_dir_change':
        if (!pickedDataDir) throw m('dataDirNotSelected')
        fs.mkdirSync(configDir(), { recursive: true })
        fs.writeFileSync(dataDirPointer(), `${pickedDataDir}\n`)
        restartApp()
        return null
      case 'proxy_get': return defaultProxy()
      case 'proxy_set': {
        const mode = ['system', 'none', 'custom'].includes(args.mode) ? args.mode : 'system'
        const url = String(args.url ?? '')
        if (mode === 'custom' && !/^https?:\/\/[^\s/]+:\d+/.test(url)) throw m('proxyUrlRequired')
        const setting = { mode, url }
        storage.setMeta('proxy', JSON.stringify(setting))
        await applyProxy(setting)
        return setting
      }
      case 'save_file': {
        const name = args?.name
        assertPlainName(name)
        const result = await dialog.showSaveDialog(mainWindow, { title: m('saveFile'), defaultPath: name })
        if (result.canceled || !result.filePath) return null
        const dir = path.dirname(result.filePath)
        const id = nextWriteId++
        writes.set(id, { dir, name: path.basename(result.filePath), tmp: path.join(dir, `.gip-${id}.tmp`) })
        fs.writeFileSync(writes.get(id).tmp, '')
        return id
      }
      case 'save_write': {
        const id = Number(options?.headers?.['x-id'])
        const write = writes.get(id)
        if (!write) throw m('saveTaskExpired')
        fs.appendFileSync(write.tmp, Buffer.from(args))
        return null
      }
      case 'save_commit': {
        const write = writes.get(Number(args?.id))
        if (!write) throw m('saveTaskExpired')
        const target = uniqueTarget(write.dir, write.name)
        fs.renameSync(write.tmp, target)
        writes.delete(Number(args.id))
        return target
      }
      case 'save_abort': {
        const write = writes.get(Number(args?.id))
        if (write) {
          try { fs.rmSync(write.tmp, { force: true }) } catch {}
          writes.delete(Number(args.id))
        }
        return null
      }
      case 'save_dir_pick': {
        const result = await dialog.showOpenDialog(mainWindow, { title: m('chooseDirectory'), properties: ['openDirectory', 'createDirectory'] })
        if (result.canceled || !result.filePaths[0]) return null
        const token = nextSaveDir++
        saveDirs.set(token, result.filePaths[0])
        return { token, path: result.filePaths[0] }
      }
      case 'save_dir_begin': {
        const dir = saveDirs.get(Number(args?.token))
        if (!dir) throw m('saveDirExpired')
        assertPlainName(args.name)
        const id = nextWriteId++
        writes.set(id, { dir, name: args.name, tmp: path.join(dir, `.gip-${id}.tmp`) })
        fs.writeFileSync(writes.get(id).tmp, '')
        return id
      }
      case 'download_dir_get': return downloadDir()
      case 'download_dir_pick': {
        const result = await dialog.showOpenDialog(mainWindow, { title: m('chooseDirectory'), properties: ['openDirectory', 'createDirectory'] })
        if (result.canceled || !result.filePaths[0]) return null
        const to = path.resolve(result.filePaths[0])
        if (to === path.parse(to).root || to === os.homedir()) throw m('cannotUseRootOrHome')
        if (isInside(to, DATA_DIR)) throw m('cannotUseDataDir')
        const from = downloadDir()
        const keepSource = isKnownDownloadSource(from)
        const blocked = path.resolve(from) === to
          ? m('samePath')
          : isInside(from, DATA_DIR) ? m('insideDataDir')
            : isInside(to, from) ? m('newInsideOld')
              : isInside(from, to) ? m('oldInsideNew') : null
        const stats = blocked ? { files: 0, bytes: 0 } : dirStats(from)
        storage.setMeta('download_dir', to)
        previousDownloadDir = { path: from, keepSource, blocked }
        const previous = blocked || stats.files
          ? { path: from, files: stats.files, bytes: stats.bytes, blocked, keepSource }
          : null
        return { path: to, previous }
      }
      case 'download_dir_use': {
        const dir = downloadDir()
        fs.mkdirSync(dir, { recursive: true })
        const token = nextSaveDir++
        saveDirs.set(token, dir)
        return { token, path: dir }
      }
      case 'download_dir_open': await shell.openPath(downloadDir()); return null
      case 'download_dir_migrate': {
        const previous = previousDownloadDir
        previousDownloadDir = null
        if (!previous || previous.blocked) return { moved: 0, renamed: 0, failed: [], notRemoved: [], sourceRemoved: false }
        const from = previous.path
        const to = downloadDir()
        if (!fs.existsSync(from) || path.resolve(from) === path.resolve(to)) {
          return { moved: 0, renamed: 0, failed: [], notRemoved: [], sourceRemoved: false }
        }
        fs.mkdirSync(to, { recursive: true })
        let moved = 0
        const failed = []
        const notRemoved = []
        for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
          const source = path.join(from, entry.name)
          const target = uniqueTarget(to, entry.name)
          try {
            try {
              fs.renameSync(source, target)
            } catch (err) {
              // 跨分区时先复制再删除，删不掉的文件记入 notRemoved，原文件仍保留
              if (err.code !== 'EXDEV') throw err
              fs.cpSync(source, target, { recursive: true })
              try {
                fs.rmSync(source, { recursive: true, force: true })
              } catch (removeErr) {
                notRemoved.push({ path: source, error: String(removeErr.message || removeErr) })
              }
            }
            moved += 1
          } catch (err) {
            failed.push({ path: source, error: String(err.message || err) })
          }
        }
        let sourceRemoved = false
        if (!previous.keepSource && !failed.length && !notRemoved.length) {
          try {
            fs.rmdirSync(from)
            sourceRemoved = true
          } catch {}
        }
        return { moved, renamed: 0, failed, notRemoved, sourceRemoved }
      }
      case 'log_set_enabled': logEnabled = args?.enabled === true; return null
      case 'log_open_dir': await shell.openPath(path.join(DATA_DIR, 'logs')); return null
      case 'close_ack': clearTimeout(closeTimer); return null
      case 'update_ready': return update.updateReady(DATA_DIR, CURRENT_VERSION)
      case 'update_download': {
        try {
          await update.downloadUpdate(DATA_DIR, APP_ROOT, args.version, (progress) => channelSend(args.onProgress, progress), CURRENT_VERSION, m)
        } finally {
          channelEnd(args?.onProgress)
        }
        return null
      }
      case 'update_install': {
        const appImage = findAppImagePath()
        update.installUpdate(DATA_DIR, appImage, m)
        if (process.platform !== 'linux') throw m('updateLinuxOnly')
        // 单实例锁要等旧进程退出后才能获取，延迟到当前进程结束后再启动新 AppImage
        const pid = process.pid
        spawn(
          '/bin/sh',
          ['-c', 'sleep 2; exec "$2"', 'sh', String(pid), appImage],
          { detached: true, stdio: 'ignore' },
        ).unref()
        app.exit(0)
        return null
      }
      case 'cli_ready': return null
      case 'cli_progress': return null
      case 'cli_respond': return null
      case 'skill_info': {
        const skillDir = skillsDir(args.language)
        const home = os.homedir()
        const check = (id, dir) => {
          const target = path.join(dir, 'gpt-image-playground')
          if (!fs.existsSync(target)) return { id, path: target, state: fs.existsSync(dir) ? 'absent' : 'notFound' }
          try {
            const text = fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8')
            return { id, path: target, state: /name:\s*gpt-image-playground/.test(text) ? 'added' : 'invalid' }
          } catch {
            return { id, path: target, state: 'invalid' }
          }
        }
        return {
          skillDir,
          skills: [check('claude', path.join(home, '.claude', 'skills')), check('agents', path.join(home, '.agents', 'skills'))],
        }
      }
      case 'skill_install': {
        const home = os.homedir()
        const dir = args.target === 'agents' ? path.join(home, '.agents', 'skills') : path.join(home, '.claude', 'skills')
        const source = skillsDir(args.language)
        const target = path.join(dir, 'gpt-image-playground')
        fs.mkdirSync(dir, { recursive: true })
        fs.rmSync(target, { recursive: true, force: true })
        fs.cpSync(source, target, { recursive: true })
        return { skillDir: source, skills: [ { id: args.target, path: target, state: 'added' } ] }
      }
      case 'skill_remove': {
        const home = os.homedir()
        const dir = args.target === 'agents' ? path.join(home, '.agents', 'skills') : path.join(home, '.claude', 'skills')
        const target = path.join(dir, 'gpt-image-playground')
        if (fs.existsSync(target)) {
          const text = fs.existsSync(path.join(target, 'SKILL.md')) ? fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8') : ''
          if (!/name:\s*gpt-image-playground/.test(text)) throw m('skillNameMismatch')
          fs.rmSync(target, { recursive: true, force: true })
        }
        return { skillDir: skillsDir(args.language), skills: [{ id: args.target, path: target, state: 'absent' }] }
      }
      case 'skill_open_dir': await shell.openPath(skillsDir(args.language)); return null
      default: break
    }
  }

  if (cmd.startsWith('plugin:window|')) return pluginWindow(cmd.slice('plugin:window|'.length), args)

  switch (cmd) {
    case 'plugin:event|listen': return registerEvent(args.event, args.handler)
    case 'plugin:event|unlisten': unregisterEvent(args.event, args.eventId); return null
    case 'plugin:event|emit': sendEvent(args.event, args.payload); return null
    case 'plugin:event|emit_to': sendEvent(args.event, args.payload); return null
    case 'plugin:clipboard-manager|read_text': return clipboard.readText()
    case 'plugin:clipboard-manager|write_text': clipboard.writeText(args.text ?? ''); return null
    case 'plugin:clipboard-manager|clear': clipboard.clear(); return null
    case 'plugin:opener|open_url': await shell.openExternal(args.url); return null
    case 'plugin:opener|open_path': await shell.openPath(args.path); return null
    case 'plugin:deep-link|get_current': return startupUrls.length ? startupUrls : null
    case 'plugin:deep-link|register': return null
    case 'plugin:deep-link|unregister': return null
    case 'plugin:deep-link|is_registered': return true
    case 'plugin:log|log': writeLog(args.level ?? 'info', args.message ?? ''); return null
    case 'set_language':
      setLanguage(args.mode, args.language, args.persist !== false)
      return null
    case 'http_send': {
      const meta = JSON.parse(decodeURIComponent(options?.headers?.['x-meta'] ?? 'null'))
      if (!meta || !meta.id) throw m('badRequestParams')
      return http.send(meta, args, m)
    }
    case 'http_read': return http.read(args.id)
    case 'http_cancel': http.cancel(args.id, m); return null
    default: throw m('unimplementedCommand', { cmd })
  }
}

ipcMain.handle('gip:invoke', async (_event, cmd, args, options) => {
  try {
    return { ok: true, value: await handleInvoke(cmd, args, options) }
  } catch (err) {
    return { ok: false, error: err && typeof err === 'object' && !(err instanceof Error) ? err : (err instanceof Error ? err.message : String(err)) }
  }
})

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
    const urls = argv.filter((arg) => arg.startsWith(`${DEEP_LINK_SCHEME}://`))
    if (urls.length) sendEvent('deep-link://new-url', urls)
  })

  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (url.startsWith(`${DEEP_LINK_SCHEME}://`)) sendEvent('deep-link://new-url', [url])
  })

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    if (process.platform !== 'linux') app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME)
    installDesktopIntegration()
    await applyProxy(defaultProxy())
    if (storage) writeLog('info', `启动 ${CURRENT_VERSION}，数据目录 ${DATA_DIR}`)
    if (!DEV_SERVER) {
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fontsapi.zeoseven.com https://cdn.jsdelivr.net",
        "style-src-attr 'unsafe-inline'",
        "img-src 'self' data: blob: http: https:",
        "font-src 'self' data: https://fontsapi.zeoseven.com https://cdn.jsdelivr.net",
        "connect-src 'self' data: http: https: ws: wss:",
        "media-src 'self' blob: data: https:",
        "worker-src 'self' blob:",
        "frame-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ')
      protocol.handle(SCHEME, (request) => {
        const { pathname } = new URL(request.url)
        const file = resolveDist(pathname)
        if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } })
        }
        return new Response(fs.readFileSync(file), {
          headers: {
            'content-type': mimeFor(file),
            'content-security-policy': csp,
            'x-content-type-options': 'nosniff',
          },
        })
      })
    }
    createWindow()
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', () => {
  http.clearAll()
  for (const write of writes.values()) {
    try { fs.rmSync(write.tmp, { force: true }) } catch {}
  }
})

module.exports = { defaultDataDir, mimeFor }