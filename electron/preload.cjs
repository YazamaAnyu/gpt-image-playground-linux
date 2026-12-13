// 把 Tauri 的 IPC 表面适配到 Electron：页面代码继续使用 @tauri-apps/api。
const { contextBridge, ipcRenderer } = require('electron')

let nextCallbackId = 1
const callbacks = new Map()

function transformCallback(callback, once = false) {
  const id = nextCallbackId++
  callbacks.set(id, { callback, once })
  return id
}

function unregisterCallback(id) {
  callbacks.delete(id)
}

ipcRenderer.on('gip:callback', (_event, id, payload) => {
  const entry = callbacks.get(id)
  if (!entry) return
  if (entry.once) callbacks.delete(id)
  try {
    entry.callback(payload)
  } catch (err) {
    queueMicrotask(() => {
      throw err
    })
  }
})

// 按 Tauri 的 IPC 序列化规则处理 Channel 和原始字节；Electron 的 structured clone 不会调用 toJSON
function toIpc(value, key = '') {
  if (value === null || typeof value !== 'object') return value
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value
  if (Array.isArray(value)) return value.map((item) => toIpc(item))
  // Channel 在页面侧只有 id 是自有属性，方法在原型上，跨 contextBridge 后只剩 id
  if (typeof value.id === 'number' && /^on[A-Z]/.test(key || '')) return `__CHANNEL__:${value.id}`
  if (typeof value.toJSON === 'function') return toIpc(value.toJSON())
  const out = {}
  for (const name of Object.keys(value)) out[name] = toIpc(value[name], name)
  return out
}

async function invoke(cmd, args = {}, options) {
  const result = await ipcRenderer.invoke('gip:invoke', cmd, toIpc(args), options ? toIpc(options) : undefined)
  if (result && result.ok) return result.value
  throw result ? result.error : 'IPC 调用失败'
}

// 调试用：记录图片请求和失败原因，输出到页面控制台

function convertFileSrc(filePath, protocolName = 'asset') {
  return `${protocolName}://localhost/${encodeURIComponent(String(filePath))}`
}

contextBridge.exposeInMainWorld('isTauri', true)
contextBridge.exposeInMainWorld('__GIP_OPAQUE_WINDOW', true)

// 事件插件在页面侧缓存的监听表；缺了它时取消监听会抛错，也不影响事件本身
contextBridge.exposeInMainWorld('__TAURI_EVENT_PLUGIN_INTERNALS__', {
  unregisterListener() {},
})

// 无边框窗口的拖动区；标题栏按钮在拖动区之外，不受影响
window.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style')
  style.textContent = '[data-tauri-drag-region]{-webkit-app-region:drag}'
  document.head.appendChild(style)
})
contextBridge.exposeInMainWorld('__TAURI_INTERNALS__', {
  invoke,
  transformCallback,
  unregisterCallback,
  convertFileSrc,
  metadata: {
    currentWindow: { label: 'main' },
    currentWebview: { windowLabel: 'main', label: 'main' },
  },
})
