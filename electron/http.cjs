// HTTP 流式请求：渲染进程的 apiFetch 通过它绕过 CORS，并跟随 Electron 的代理设置。
// 请求头与请求体由前端给出，返回响应头后才开始按需读取响应体。
const { net, session } = require('electron')

const requests = new Map()

function errorText(err, t) {
  const code = String(err?.code || '')
  const message = String(err?.message || err || '')
  if (code === 'ERR_CONNECTION_REFUSED') return t('connectionRefused')
  if (code === 'ERR_NAME_NOT_RESOLVED') return t('dnsFailed')
  if (code === 'ERR_TIMED_OUT') return t('timedOut')
  if (code === 'ERR_CONNECTION_RESET' || code === 'ERR_CONNECTION_CLOSED') return t('connectionReset')
  if (code === 'ERR_PROXY_CONNECTION_FAILED') return t('proxyFailed')
  if (code === 'ERR_PROXY_AUTH_UNSUPPORTED' || /proxy.*auth/i.test(message)) return t('proxyAuth')
  if (/CERT_|certificate|handshake/i.test(`${code} ${message}`)) return t('tlsFailed')
  if (/ERR_TOO_MANY_REDIRECTS/i.test(code)) return t('tooManyRedirects')
  if (message === 'canceled' || code === 'ERR_ABORTED') return t('requestCanceled')
  return t('connectFailed', { detail: message })
}

function headerPairs(headers) {
  const out = []
  for (const [name, value] of Object.entries(headers || {})) {
    if (Array.isArray(value)) for (const item of value) out.push([name, String(item)])
    else if (value !== undefined) out.push([name, String(value)])
  }
  return out
}

function send(meta, body, t = (key) => key) {
  return new Promise((resolve, reject) => {
    let url
    try {
      url = new URL(meta.url)
    } catch {
      reject(t('invalidRequestUrl', { url: meta.url }))
      return
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      reject(t('unsupportedRequestUrl', { url }))
      return
    }
    const request = net.request({
      method: meta.method,
      url: meta.url,
      session: session.defaultSession,
      redirect: 'follow',
    })
    for (const [name, value] of meta.headers || []) request.setHeader(name, value)

    const state = {
      request,
      response: null,
      chunks: [],
      ended: false,
      error: null,
      waiter: null,
      canceled: false,
    }
    requests.set(meta.id, state)

    const settleWaiter = (kind, value) => {
      if (!state.waiter) return
      const waiter = state.waiter
      state.waiter = null
      if (kind === 'data') waiter.resolve(value)
      else if (kind === 'end') waiter.resolve(new Uint8Array(0))
      else waiter.reject(value)
    }

    request.on('response', (response) => {
      state.response = response
      response.on('data', (chunk) => {
        if (state.waiter) settleWaiter('data', new Uint8Array(chunk))
        else state.chunks.push(new Uint8Array(chunk))
      })
      response.on('end', () => {
        state.ended = true
        settleWaiter('end')
      })
      response.on('error', (err) => {
        state.error = t('responseReadFailed', { detail: errorText(err, t) })
        settleWaiter('error', state.error)
      })
      const headers = headerPairs(response.headers)
      resolve({
        status: response.statusCode,
        statusText: response.statusMessage || '',
        headers,
        url: meta.url,
      })
    })
    request.on('error', (err) => {
      requests.delete(meta.id)
      reject(errorText(err, t))
    })
    request.on('abort', () => {
      state.error = t('requestCanceled')
      settleWaiter('error', state.error)
    })

    try {
      if (body && body.length) request.write(Buffer.from(body))
      request.end()
    } catch (err) {
      requests.delete(meta.id)
      reject(errorText(err, t))
    }
  })
}

async function read(id) {
  const state = requests.get(id)
  if (!state) return new Uint8Array(0)
  // 已收到的字节先交给前端，断流时末尾的 SSE 数据也不会被丢掉
  if (state.chunks.length) return state.chunks.shift()
  if (state.error) {
    requests.delete(id)
    throw state.error
  }
  if (state.ended) {
    requests.delete(id)
    return new Uint8Array(0)
  }
  return new Promise((resolve, reject) => {
    state.waiter = { resolve, reject }
  })
}

function cancel(id, t = (key) => key) {
  const state = requests.get(id)
  if (!state) return
  state.canceled = true
  requests.delete(id)
  // 取消后唤醒挂起的读取；读取方会以 AbortError 结束流，不再等待后续数据
  if (state.waiter) {
    const waiter = state.waiter
    state.waiter = null
    waiter.reject(t('requestCanceled'))
  }
  try {
    state.request.abort()
  } catch {}
  try {
    state.response?.destroy?.()
  } catch {}
}

function clearAll() {
  for (const id of [...requests.keys()]) cancel(id)
}

module.exports = { send, read, cancel, clearAll }