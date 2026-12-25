// API tài khoản và tiến độ học. Không dùng thư viện ngoài. Đứng sau nginx (xem nginx.conf).
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const { promisify } = require('util');
const { DatabaseSync } = require('node:sqlite');

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 7;
const MAX_BODY = 2 * 1024 * 1024;
const MIN_PASSWORD = 8;

async function hash(password, salt = crypto.randomBytes(16)) {
  const key = await scrypt(password, salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
async function verify(password, stored) {
  const [salt, key] = stored.split(':');
  const actual = await scrypt(password, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(actual, Buffer.from(key, 'hex'));
}
const digest = token => crypto.createHash('sha256').update(token).digest('hex');

async function createApp({ dbFile, adminEmail, adminPassword, secureCookie = false }) {
  const db = new DatabaseSync(dbFile);
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','user')), active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, last_login INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS progress (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL);`);
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  // tài khoản admin mặc định chỉ được tạo khi chưa có admin nào
  if (!get("SELECT 1 FROM users WHERE role = 'admin'")) {
    if (!adminEmail || !adminPassword) throw new Error('Thiếu ADMIN_EMAIL / ADMIN_PASSWORD cho lần chạy đầu');
    run("INSERT INTO users (email, password, role, created) VALUES (?, ?, 'admin', ?)", adminEmail.toLowerCase(), await hash(adminPassword), Date.now());
  }
  const dummy = await hash(crypto.randomBytes(16).toString('hex'));
  const failures = new Map(); // email -> {n, until}: chặn dò mật khẩu

  const send = (res, code, body, headers = {}) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const fail = (code, error) => Object.assign(new Error(error), { code, expose: true });

  async function readJson(req) {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) throw fail(415, 'Cần Content-Type application/json');
    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY) throw fail(413, 'Dữ liệu quá lớn');
      chunks.push(c);
    }
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (v && typeof v === 'object') return v;
    } catch { /* rơi xuống dưới */ }
    throw fail(400, 'JSON không hợp lệ');
  }

  const cookie = (value, maxAge) => `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureCookie ? '; Secure' : ''}`;
  const tokenOf = req => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
  function userOf(req) {
    const t = tokenOf(req);
    return t && get('SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ? AND u.active = 1', digest(t), Date.now());
  }
  const checkPassword = p => {
    if (typeof p !== 'string' || p.length < MIN_PASSWORD || p.length > 200) throw fail(400, `Mật khẩu cần từ ${MIN_PASSWORD} đến 200 ký tự`);
    return p;
  };
  const listUsers = () => all('SELECT u.id, u.email, u.role, u.active, u.created, u.last_login, p.data FROM users u LEFT JOIN progress p ON p.user_id = u.id ORDER BY u.id').map(({ data, ...u }) => {
    let lessons = 0, answered = 0, correct = 0;
    try {
      const s = JSON.parse(data);
      lessons = Object.keys(s.done || {}).filter(k => k.startsWith('course:') && s.done[k]).length;
      for (const i of Object.values(s.items || {})) { correct += i.ok || 0; answered += (i.ok || 0) + (i.no || 0); }
    } catch { /* chưa có tiến độ */ }
    return { ...u, lessons, answered, correct };
  });

  async function handle(req, res) {
    const { pathname } = new URL(req.url, 'http://x');
    const route = `${req.method} ${pathname}`;
    // chặn request ghi đến từ trang khác
    if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw fail(403, 'Sai nguồn gửi');

    if (route === 'GET /api/health') return send(res, 200, { ok: true });

    if (route === 'POST /api/login') {
      const { email, password } = await readJson(req);
      if (typeof email !== 'string' || typeof password !== 'string' || password.length > 200) throw fail(400, 'Thiếu email hoặc mật khẩu');
      const key = email.trim().toLowerCase().slice(0, 200);
      const f = failures.get(key);
      if (f && f.n >= 5 && f.until > Date.now()) throw fail(429, 'Sai quá nhiều lần, thử lại sau 15 phút');
      // giữ chỗ trước khi băm để các request song song không lọt qua giới hạn
      if (failures.size > 10000) failures.clear();
      failures.set(key, { n: f && f.until > Date.now() ? f.n + 1 : 1, until: Date.now() + 15 * 60000 });
      const u = get('SELECT * FROM users WHERE email = ?', key);
      const good = await verify(password, u?.password || dummy);
      if (!u || !good || !u.active) throw fail(401, 'Email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khoá');
      failures.delete(key);
      const token = crypto.randomBytes(32).toString('hex');
      run('DELETE FROM sessions WHERE expires <= ?', Date.now());
      run('INSERT INTO sessions VALUES (?, ?, ?)', digest(token), u.id, Date.now() + SESSION_DAYS * 864e5);
      run('UPDATE users SET last_login = ? WHERE id = ?', Date.now(), u.id);
      return send(res, 200, { email: u.email, role: u.role }, { 'Set-Cookie': cookie(token, SESSION_DAYS * 86400) });
    }

    const me = userOf(req);
    if (!me) throw fail(401, 'Chưa đăng nhập');

    if (route === 'GET /api/check') return send(res, 204);
    if (route === 'GET /api/boot.js') {
      const p = get('SELECT data, rev FROM progress WHERE user_id = ?', me.id);
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(`const BOOT = ${JSON.stringify({ user: me, state: p ? JSON.parse(p.data) : null, rev: p?.rev || 0 })};\n`);
    }
    if (route === 'POST /api/logout') {
      run('DELETE FROM sessions WHERE token = ?', digest(tokenOf(req)));
      return send(res, 204, undefined, { 'Set-Cookie': cookie('', 0) });
    }
    if (route === 'PUT /api/progress') {
      const { state, rev, userId } = await readJson(req);
      if (!state || typeof state !== 'object' || Array.isArray(state)) throw fail(400, 'Thiếu dữ liệu tiến độ');
      // tab cũ của người dùng khác không được ghi đè lên tài khoản đang đăng nhập
      if (userId !== me.id) throw fail(409, 'Phiên đăng nhập đã đổi');
      const current = get('SELECT rev FROM progress WHERE user_id = ?', me.id)?.rev || 0;
      if (rev !== current) throw fail(409, 'Tiến độ đã được cập nhật ở nơi khác');
      run('INSERT INTO progress VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated = excluded.updated',
        me.id, JSON.stringify(state), current + 1, Date.now());
      return send(res, 200, { rev: current + 1 });
    }
    if (route === 'POST /api/password') {
      const { current, password } = await readJson(req);
      const u = get('SELECT password FROM users WHERE id = ?', me.id);
      if (typeof current !== 'string' || !(await verify(current, u.password))) throw fail(400, 'Mật khẩu hiện tại không đúng');
      run('UPDATE users SET password = ? WHERE id = ?', await hash(checkPassword(password)), me.id);
      run('DELETE FROM sessions WHERE user_id = ? AND token <> ?', me.id, digest(tokenOf(req)));
      return send(res, 204);
    }

    // ---------- quản trị ----------
    if (pathname.startsWith('/api/admin/')) {
      if (me.role !== 'admin') throw fail(403, 'Chỉ quản trị viên được dùng chức năng này');
      if (route === 'GET /api/admin/users') return send(res, 200, listUsers());
      if (route === 'POST /api/admin/users') {
        const { email, password } = await readJson(req);
        const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
        if (e.length > 200 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e)) throw fail(400, 'Email không hợp lệ');
        const h = await hash(checkPassword(password));
        if (get('SELECT 1 FROM users WHERE email = ?', e)) throw fail(409, 'Email đã tồn tại');
        const { lastInsertRowid } = run("INSERT INTO users (email, password, role, created) VALUES (?, ?, 'user', ?)", e, h, Date.now());
        return send(res, 201, { id: Number(lastInsertRowid), email: e, role: 'user' });
      }
      const m = /^\/api\/admin\/users\/(\d+)$/.exec(pathname);
      if (m && (req.method === 'PATCH' || req.method === 'DELETE')) {
        const u = get('SELECT id, role FROM users WHERE id = ?', +m[1]);
        if (!u) throw fail(404, 'Không tìm thấy tài khoản');
        if (u.role === 'admin') throw fail(400, 'Không sửa tài khoản quản trị ở đây');
        if (req.method === 'DELETE') run('DELETE FROM users WHERE id = ?', u.id);
        else {
          const { password, active } = await readJson(req);
          if (password !== undefined) run('UPDATE users SET password = ? WHERE id = ?', await hash(checkPassword(password)), u.id);
          if (active !== undefined) run('UPDATE users SET active = ? WHERE id = ?', active ? 1 : 0, u.id);
          run('DELETE FROM sessions WHERE user_id = ?', u.id);
        }
        return send(res, 204);
      }
    }
    throw fail(404, 'Không có API này');
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(e => {
      if (!e.expose) console.error(e);
      if (!res.headersSent) send(res, e.expose ? e.code : 500, { error: e.expose ? e.message : 'Lỗi máy chủ' });
      else res.end();
    });
  });
  return { server, db };
}

if (require.main === module) {
  const dir = process.env.DATA_DIR || '/data';
  fs.mkdirSync(dir, { recursive: true });
  createApp({ dbFile: `${dir}/app.db`, adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD, secureCookie: process.env.COOKIE_SECURE === '1' })
    .then(({ server }) => {
      server.listen(+process.env.PORT || 3000);
      process.on('SIGTERM', () => server.close(() => process.exit(0)) && server.closeAllConnections());
    });
}
module.exports = { createApp };
