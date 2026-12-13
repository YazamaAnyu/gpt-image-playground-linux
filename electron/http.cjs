// HTTP 流式请求：渲染进程的 apiFetch 通过它绕过 CORS，并跟随 Electron 的代理设置。
// 请求头与请求体由前端给出，返回响应头后才开始按需读取响应体。
const { net, session } = require('electron')

const requests = new Map()

function errorText(err) {
  const code = String(err?.code || '')
  const message = String(err?.message || err || '')
  if (code === 'ERR_CONNECTION_REFUSED') return '连接被拒绝，请检查 API 地址和端口是否正确、服务是否已启动'
  if (code === 'ERR_NAME_NOT_RESOLVED') return '无法解析域名，请检查 API 地址是否正确'
  if (code === 'ERR_TIMED_OUT') return '连接超时，服务器长时间没有响应'
  if (code === 'ERR_CONNECTION_RESET' || code === 'ERR_CONNECTION_CLOSED') return '连接被服务器重置'
  if (code === 'ERR_PROXY_CONNECTION_FAILED') return '无法连接代理服务器，请检查代理地址和端口是否正确、代理软件是否已启动'
  if (code === 'ERR_PROXY_AUTH_UNSUPPORTED' || /proxy.*auth/i.test(message)) return '代理服务器要求身份验证，请检查代理地址中的用户名和密码'
  if (/CERT_|certificate|handshake/i.test(`${code} ${message}`)) return 'TLS 握手失败，请检查服务器证书'
  if (/ERR_TOO_MANY_REDIRECTS/i.test(code)) return '重定向次数过多'
  if (message === 'canceled' || code === 'ERR_ABORTED') return '请求已停止'
  return `无法连接到服务器。${message}`
}

function headerPairs(headers) {
  const out = []
  for (const [name, value] of Object.entries(headers || {})) {
    if (Array.isArray(value)) for (const item of value) out.push([name, String(item)])
    else if (value !== undefined) out.push([name, String(value)])
  }
  return out
}

function send(meta, body) {
  return new Promise((resolve, reject) => {
    let url
    try {
      url = new URL(meta.url)
    } catch {
      reject(`请求地址不合法：${meta.url}`)
      return
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      reject(`不支持的请求地址：${url}`)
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
        state.error = errorText(err)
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
      reject(errorText(err))
    })
    request.on('abort', () => {
      state.error = '请求已停止'
      settleWaiter('error', state.error)
    })

    try {
      if (body && body.length) request.write(Buffer.from(body))
      request.end()
    } catch (err) {
      requests.delete(meta.id)
      reject(errorText(err))
    }
  })
}

async function read(id) {
  const state = requests.get(id)
  if (!state) return new Uint8Array(0)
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

function cancel(id) {
  const state = requests.get(id)
  if (!state) return
  state.canceled = true
  requests.delete(id)
  if (state.waiter) {
    const waiter = state.waiter
    state.waiter = null
    waiter.reject('请求已停止')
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