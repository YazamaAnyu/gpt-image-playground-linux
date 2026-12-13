// 本地存储：与 Tauri 版共用 <数据目录>/data.db 和图片文件目录。
// 表结构、文件名规则和二进制响应格式与 src-tauri/src/storage 保持一致，
// 这样已安装客户端的任务、对话和图片可以直接继续使用。
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const MIGRATIONS = [
  `
CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE tasks (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE agent_conversations (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE images (
  id TEXT PRIMARY KEY, mime TEXT NOT NULL, file TEXT NOT NULL, bytes INTEGER NOT NULL,
  width INTEGER, height INTEGER, source TEXT, created_at INTEGER
);
CREATE TABLE thumbnails (
  id TEXT PRIMARY KEY, mime TEXT NOT NULL, file TEXT NOT NULL,
  width INTEGER, height INTEGER, version INTEGER
);
`,
  `
CREATE INDEX images_file ON images (file);
CREATE INDEX thumbnails_file ON thumbnails (file);
`,
]

const RAW_DATA_URL_MIME = 'text/x-data-url'

function nowMs() {
  return Date.now()
}

function storageError(code, message) {
  return { code, message }
}

function isPlainHex(s) {
  return /^[0-9a-f]+$/.test(s)
}

function fileStem(id) {
  const safe = (id.length === 64 && isPlainHex(id))
    || (id.startsWith('fallback-') && id.length === 25 && isPlainHex(id.slice(9)))
  if (safe) return id
  return `h-${crypto.createHash('sha256').update(id).digest('hex')}`
}

function extForMime(mime) {
  const base = String(mime).split(';')[0].trim().toLowerCase()
  return {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
    [RAW_DATA_URL_MIME]: 'txt',
  }[base] || 'bin'
}

function encodeFile(found) {
  if (!found) return Buffer.alloc(0)
  const json = Buffer.from(JSON.stringify(found.meta))
  const out = Buffer.alloc(4 + json.length + found.bytes.length)
  out.writeUInt32LE(json.length, 0)
  json.copy(out, 4)
  found.bytes.copy(out, 4 + json.length)
  return out
}

class Storage {
  /** badVersion / newerVersion 由主进程按界面语言提供 */
  constructor(root, { badVersion, newerVersion, badJson } = {}) {
    this.badVersion = badVersion
    this.newerVersion = newerVersion
    this.badJson = badJson
    this.root = root
    for (const dir of ['images', 'thumbnails', 'tmp']) fs.mkdirSync(path.join(root, dir), { recursive: true })
    fs.writeFileSync(path.join(root, 'tmp', '.write-test'), 'ok')
    for (const entry of fs.readdirSync(path.join(root, 'tmp'))) {
      try {
        fs.rmSync(path.join(root, 'tmp', entry), { recursive: true, force: true })
      } catch {}
    }
    this.db = new DatabaseSync(path.join(root, 'data.db'))
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;')
    this.migrate()
    // 启动后清理没有记录的图片文件，不阻塞窗口创建
    setImmediate(() => {
      try {
        this.cleanupOrphans()
      } catch (err) {
        console.warn('清理孤儿文件失败：', err)
      }
    })
  }

  migrate() {
    this.db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    const row = this.db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()
    const version = row ? Number(row.value) : 0
    if (!Number.isInteger(version) || version < 0) throw storageError('unavailable', this.badVersion?.(row?.value ?? '') ?? `Invalid schema version (${row?.value})`)
    if (version > MIGRATIONS.length) throw storageError('unavailable', this.newerVersion?.(version, MIGRATIONS.length) ?? `Database version (${version}) is newer than this app supports (${MIGRATIONS.length})`)
    for (let i = version; i < MIGRATIONS.length; i++) {
      this.db.exec(MIGRATIONS[i])
      this.setMeta('schema_version', String(i + 1))
    }
  }

  metaGet(key) {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key)
    return row ? row.value : null
  }

  setMeta(key, value) {
    this.db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, value)
  }

  docsGetAll(table) {
    return this.db.prepare(`SELECT data FROM ${table} ORDER BY id`).all().map((row) => JSON.parse(row.data))
  }

  docsClear(table) {
    this.db.prepare(`DELETE FROM ${table}`).run()
  }

  putDoc(table, id, data) {
    try {
      JSON.parse(data)
    } catch (err) {
      throw storageError('invalid_argument', `数据不是合法 JSON：${err.message}`)
    }
    this.db.prepare(`INSERT OR REPLACE INTO ${table} (id, data, updated_at) VALUES (?, ?, ?)`).run(id, data, nowMs())
  }

  putDocs(table, docs, now = nowMs()) {
    const stmt = this.db.prepare(`INSERT OR REPLACE INTO ${table} (id, data, updated_at) VALUES (?, ?, ?)`)
    for (const doc of docs) {
      try {
        JSON.parse(doc.data)
      } catch (err) {
        throw storageError('invalid_argument', `数据不是合法 JSON：${err.message}`)
      }
      stmt.run(doc.id, doc.data, now)
    }
  }

  transaction(fn) {
    this.db.exec('BEGIN')
    try {
      fn()
      this.db.exec('COMMIT')
    } catch (err) {
      try {
        this.db.exec('ROLLBACK')
      } catch {}
      throw err
    }
  }

  commitTaskDeletion(deletedIds, tasks, conversations) {
    const now = nowMs()
    this.transaction(() => {
      const del = this.db.prepare('DELETE FROM tasks WHERE id = ?')
      for (const id of deletedIds) del.run(id)
      this.putDocs('tasks', tasks, now)
      this.putDocs('agent_conversations', conversations, now)
    })
  }

  writeConversations(conversations, deletedIds) {
    const now = nowMs()
    this.transaction(() => {
      if (deletedIds) {
        const del = this.db.prepare('DELETE FROM agent_conversations WHERE id = ?')
        for (const id of deletedIds) del.run(id)
      } else {
        this.db.prepare('DELETE FROM agent_conversations').run()
      }
      this.putDocs('agent_conversations', conversations, now)
    })
  }

  kvGetAll() {
    const out = {}
    for (const row of this.db.prepare('SELECT key, value FROM kv').all()) out[row.key] = row.value
    return out
  }

  kvSet(key, value) {
    this.db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(key, value, nowMs())
  }

  kvRemove(key) {
    this.db.prepare('DELETE FROM kv WHERE key = ?').run(key)
  }

  filePath(kind, rel) {
    return path.join(this.root, ...rel.split('/'))
  }

  getFile(kind, id) {
    const row = kind === 'image'
      ? this.db.prepare('SELECT mime, width, height, source, created_at, NULL AS version, file FROM images WHERE id = ?').get(id)
      : this.db.prepare('SELECT mime, width, height, NULL AS source, NULL AS created_at, version, file FROM thumbnails WHERE id = ?').get(id)
    if (!row) return null
    const file = this.filePath(kind, row.file)
    let bytes
    try {
      bytes = fs.readFileSync(file)
    } catch (err) {
      if (err.code === 'ENOENT') return null
      throw err
    }
    return {
      meta: {
        mime: row.mime,
        width: row.width ?? null,
        height: row.height ?? null,
        source: row.source ?? null,
        createdAt: row.created_at ?? null,
        thumbnailVersion: row.version ?? null,
      },
      bytes,
    }
  }

  imageMeta(id) {
    const row = this.db.prepare('SELECT mime, width, height, source, created_at FROM images WHERE id = ?').get(id)
    if (!row) return null
    return {
      mime: row.mime,
      width: row.width ?? null,
      height: row.height ?? null,
      source: row.source ?? null,
      createdAt: row.created_at ?? null,
      thumbnailVersion: null,
    }
  }

  putFile(kind, meta, bytes) {
    const table = kind === 'image' ? 'images' : 'thumbnails'
    const dir = kind === 'image' ? 'images' : 'thumbnails'
    const stem = fileStem(meta.id)
    const bucket = stem.replace(/^h-/, '').replace(/^fallback-/, '').slice(0, 2)
    const rel = `${dir}/${bucket}/${stem}.${extForMime(meta.mime)}`
    const finalPath = this.filePath(kind, rel)

    if (kind === 'image') {
      const existing = this.db.prepare('SELECT file, bytes FROM images WHERE id = ?').get(meta.id)
      const same = existing && existing.file === rel && Number(existing.bytes) === bytes.length && fs.existsSync(finalPath)
      if (same) {
        this.db.prepare(
          'UPDATE images SET mime = ?, width = ?, height = ?, source = ?, created_at = COALESCE(?, created_at) WHERE id = ?',
        ).run(meta.mime, meta.width ?? null, meta.height ?? null, meta.source ?? null, meta.createdAt ?? null, meta.id)
        return
      }
    }

    const tmp = path.join(this.root, 'tmp', `${stem}.${crypto.randomBytes(6).toString('hex')}.tmp`)
    try {
      fs.writeFileSync(tmp, bytes)
      const fh = fs.openSync(tmp, 'r+')
      try {
        fs.fsyncSync(fh)
      } finally {
        fs.closeSync(fh)
      }
      fs.mkdirSync(path.dirname(finalPath), { recursive: true })
      fs.renameSync(tmp, finalPath)
    } catch (err) {
      try {
        fs.rmSync(tmp, { force: true })
      } catch {}
      throw err
    }

    try {
      if (kind === 'image') {
        this.db.prepare(
          'INSERT OR REPLACE INTO images (id, mime, file, bytes, width, height, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(meta.id, meta.mime, rel, bytes.length, meta.width ?? null, meta.height ?? null, meta.source ?? null, meta.createdAt ?? nowMs())
      } else {
        this.db.prepare(
          'INSERT OR REPLACE INTO thumbnails (id, mime, file, width, height, version) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(meta.id, meta.mime, rel, meta.width ?? null, meta.height ?? null, meta.thumbnailVersion ?? null)
      }
    } catch (err) {
      try {
        fs.rmSync(finalPath, { force: true })
      } catch {}
      throw err
    }
  }

  updateImageDimensions(id, width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw storageError('invalid_argument', 'Invalid image size')
    }
    let updated = false
    this.transaction(() => {
      updated = Number(this.db.prepare('UPDATE images SET width = ?, height = ? WHERE id = ?').run(width, height, id).changes) > 0
      if (updated) this.db.prepare('UPDATE thumbnails SET width = ?, height = ? WHERE id = ?').run(width, height, id)
    })
    return updated
  }

  imageIds(includeThumbnails) {
    const sql = includeThumbnails
      ? 'SELECT id FROM images UNION SELECT id FROM thumbnails ORDER BY id'
      : 'SELECT id FROM images ORDER BY id'
    return this.db.prepare(sql).all().map((row) => row.id)
  }

  imagePaths(ids) {
    const stmt = this.db.prepare('SELECT file FROM images WHERE id = ?')
    return ids.map((id) => {
      const row = stmt.get(id)
      if (!row) return null
      const file = this.filePath('image', row.file)
      return fs.existsSync(file) ? file : null
    })
  }

  imageStats() {
    const rows = this.db.prepare(
      `SELECT i.id, i.bytes, i.width, i.height, t.file, t.version
       FROM images i LEFT JOIN thumbnails t ON t.id = i.id ORDER BY i.id`,
    ).all()
    return rows.map((row) => {
      let thumbnailBytes = null
      if (row.file) {
        try {
          thumbnailBytes = fs.statSync(this.filePath('thumbnail', row.file)).size
        } catch {}
      }
      return {
        id: row.id,
        bytes: row.bytes,
        width: row.width ?? null,
        height: row.height ?? null,
        thumbnailBytes,
        thumbnailVersion: thumbnailBytes === null ? null : (row.version ?? null),
      }
    })
  }

  deleteImages(ids) {
    const files = []
    this.transaction(() => {
      for (const [table, dir] of [['images', 'image'], ['thumbnails', 'thumbnail']]) {
        const rows = ids
          ? ids.flatMap((id) => this.db.prepare(`SELECT file FROM ${table} WHERE id = ?`).all(id))
          : this.db.prepare(`SELECT file FROM ${table}`).all()
        for (const row of rows) files.push(this.filePath(dir, row.file))
        if (ids) {
          const del = this.db.prepare(`DELETE FROM ${table} WHERE id = ?`)
          for (const id of ids) del.run(id)
        } else {
          this.db.prepare(`DELETE FROM ${table}`).run()
        }
      }
    })
    for (const file of files) {
      try {
        fs.rmSync(file, { force: true })
      } catch {}
    }
  }

  cleanupOrphans() {
    let removed = 0
    for (const [dirName, table] of [['images', 'images'], ['thumbnails', 'thumbnails']]) {
      const dir = path.join(this.root, dirName)
      if (!fs.existsSync(dir)) continue
      for (const bucket of fs.readdirSync(dir)) {
        const bucketDir = path.join(dir, bucket)
        if (!fs.statSync(bucketDir).isDirectory()) continue
        for (const name of fs.readdirSync(bucketDir)) {
          const rel = `${dirName}/${bucket}/${name}`
          const referenced = this.db.prepare(`SELECT EXISTS(SELECT 1 FROM ${table} WHERE file = ?)`).get(rel)
          if (referenced && Object.values(referenced)[0]) continue
          try {
            fs.rmSync(path.join(bucketDir, name), { recursive: true, force: true })
            removed++
          } catch {}
        }
        try {
          fs.rmdirSync(bucketDir)
        } catch {}
      }
    }
    return removed
  }

  info() {
    const fileLen = (file) => {
      try {
        return fs.statSync(file).size
      } catch {
        return 0
      }
    }
    const images = this.db.prepare('SELECT COALESCE(SUM(bytes), 0) AS bytes, COUNT(*) AS count FROM images').get()
    let thumbnailBytes = 0
    const thumbDir = path.join(this.root, 'thumbnails')
    if (fs.existsSync(thumbDir)) {
      for (const bucket of fs.readdirSync(thumbDir)) {
        const bucketDir = path.join(thumbDir, bucket)
        if (!fs.statSync(bucketDir).isDirectory()) continue
        for (const name of fs.readdirSync(bucketDir)) thumbnailBytes += fileLen(path.join(bucketDir, name))
      }
    }
    return {
      dataDir: this.root,
      dbBytes: fileLen(path.join(this.root, 'data.db')) + fileLen(path.join(this.root, 'data.db-wal')),
      imageBytes: Number(images.bytes),
      imageCount: Number(images.count),
      thumbnailBytes,
    }
  }
}

module.exports = { Storage, encodeFile, storageError, fileStem, extForMime, RAW_DATA_URL_MIME }