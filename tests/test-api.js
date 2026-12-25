const assert = require('assert');
const { createApp } = require('../server/server.js');

(async () => {
  const { server } = await createApp({ dbFile: ':memory:', adminEmail: 'Admin@Example.com', adminPassword: 'admin-pass-1' });
  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { body, cookie, headers } = {}) => {
    const res = await fetch(base + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body && JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, text, json: () => JSON.parse(text), cookie: res.headers.get('set-cookie') };
  };
  const login = async (email, password) => {
    const r = await call('POST', '/api/login', { body: { email, password } });
    return { ...r, sid: r.cookie?.split(';')[0] };
  };

  for (const url of ['/api/check', '/api/boot.js', '/api/admin/users']) assert.strictEqual((await call('GET', url)).status, 401, url);
  for (const url of ['/api/register', '/api/signup', '/api/users']) assert.strictEqual((await call('POST', url, { body: { email: 'a@b.co', password: '12345678' } })).status, 401, url);
  assert.strictEqual((await login('admin@example.com', 'sai-mat-khau')).status, 401);

  const admin = await login('ADMIN@example.com', 'admin-pass-1');
  assert.strictEqual(admin.status, 200);
  assert(/HttpOnly/.test(admin.cookie) && /SameSite=Strict/.test(admin.cookie));
  const A = { cookie: admin.sid };
  assert.strictEqual((await call('POST', '/api/admin/users', { ...A, body: { email: 'khong-phai-email', password: '12345678' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/admin/users', { ...A, body: { email: 'hv@example.com', password: 'ngan' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/admin/users', { ...A, headers: { Origin: 'http://evil.example' }, body: { email: 'x@example.com', password: '12345678' } })).status, 403);
  const made = await call('POST', '/api/admin/users', { ...A, body: { email: 'hv@example.com', password: 'hoc-vien-1', role: 'admin' } });
  assert.strictEqual(made.status, 201);
  assert.strictEqual(made.json().role, 'user', 'không tạo được admin qua API');
  assert.strictEqual((await call('POST', '/api/admin/users', { ...A, body: { email: 'HV@example.com', password: 'hoc-vien-1' } })).status, 409);
  const id = made.json().id;

  const user = await login('hv@example.com', 'hoc-vien-1');
  const U = { cookie: user.sid };
  assert.strictEqual((await call('GET', '/api/admin/users', U)).status, 403);
  assert.strictEqual((await call('DELETE', `/api/admin/users/1`, U)).status, 403);
  assert.strictEqual((await call('DELETE', `/api/admin/users/1`, A)).status, 400, 'không xoá được admin');

  // tiến độ riêng theo từng người, chống ghi đè bản cũ
  const state = { done: { 'course:1': true }, items: { 'm:1:x': { ok: 3, no: 1 } } };
  assert.strictEqual((await call('PUT', '/api/progress', { ...U, body: { state, rev: 0, userId: id } })).json().rev, 1);
  assert.strictEqual((await call('PUT', '/api/progress', { ...U, body: { state, rev: 0, userId: id } })).status, 409);
  assert.strictEqual((await call('PUT', '/api/progress', { ...A, body: { state, rev: 0, userId: id } })).status, 409);
  assert((await call('GET', '/api/boot.js', U)).text.includes('course:1'));
  assert(!(await call('GET', '/api/boot.js', A)).text.includes('course:1'));
  const row = (await call('GET', '/api/admin/users', A)).json().find(u => u.id === id);
  assert.deepStrictEqual([row.lessons, row.correct, row.answered, 'password' in row], [1, 3, 4, false]);

  // khoá, đặt lại mật khẩu, đăng xuất đều làm phiên cũ mất hiệu lực
  assert.strictEqual((await call('PATCH', `/api/admin/users/${id}`, { ...A, body: { active: false } })).status, 204);
  assert.strictEqual((await call('GET', '/api/check', U)).status, 401);
  assert.strictEqual((await login('hv@example.com', 'hoc-vien-1')).status, 401);
  await call('PATCH', `/api/admin/users/${id}`, { ...A, body: { active: true, password: 'mat-khau-moi' } });
  const again = await login('hv@example.com', 'mat-khau-moi');
  assert.strictEqual(again.status, 200);
  assert.strictEqual((await call('POST', '/api/password', { cookie: again.sid, body: { current: 'sai', password: 'mat-khau-khac' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/logout', { cookie: again.sid, body: {} })).status, 204);
  assert.strictEqual((await call('GET', '/api/check', { cookie: again.sid })).status, 401);

  for (let i = 0; i < 5; i++) await login('do@example.com', 'sai-sai-sai');
  assert.strictEqual((await login('do@example.com', 'sai-sai-sai')).status, 429);
  assert.strictEqual((await call('DELETE', `/api/admin/users/${id}`, A)).status, 204);
  console.log('OK: đăng nhập, phân quyền, tiến độ theo tài khoản');
  server.close(); server.closeAllConnections();
})().catch(e => { console.error(e); process.exit(1); });
