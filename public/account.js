// Tài khoản của tôi và trang quản trị. Quyền được kiểm tra ở máy chủ; ở đây chỉ là giao diện.
(() => {
  const { esc, $, $$, render, routes } = Kana;

  async function api(method, url, body) {
    const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    if (res.status === 401) { location.replace('/login.html'); throw new Error('Hết phiên đăng nhập'); }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error || `Lỗi ${res.status}`);
    return data;
  }
  const say = (text, good) => { const m = $('#msg'); if (m) { m.textContent = text; m.className = good ? 'ok' : 'bad'; } };
  const date = t => t ? new Date(t).toLocaleString('vi-VN') : '–';

  function account() {
    render(`<h1>Tài khoản</h1><p>${esc(BOOT.user.email)} · ${BOOT.user.role === 'admin' ? 'Quản trị viên' : 'Người học'}</p>
      <h2>Đổi mật khẩu</h2><form class="form" id="pw">
        <label>Mật khẩu hiện tại<input type="password" name="current" autocomplete="current-password" required></label>
        <label>Mật khẩu mới (ít nhất 8 ký tự)<input type="password" name="password" autocomplete="new-password" minlength="8" required></label>
        <button class="primary">Đổi mật khẩu</button></form><p id="msg" role="status"></p>`);
    $('#pw').onsubmit = async e => {
      e.preventDefault();
      const f = e.target;
      try {
        await api('POST', '/api/password', { current: f.current.value, password: f.password.value });
        f.reset(); say('Đã đổi mật khẩu.', true);
      } catch (err) { say(err.message); }
    };
  }

  async function admin(message) {
    if (BOOT.user.role !== 'admin') { routes.home(); return; }
    let users;
    try { users = await api('GET', '/api/admin/users'); } catch (err) { render(`<p class="bad">${esc(err.message)}</p>`); return; }
    if (location.hash !== '#admin') return;
    render(`<h1>Quản lý tài khoản</h1>
      <h2>Tạo tài khoản mới</h2><form class="form" id="new" autocomplete="off">
        <label>Email<input type="email" name="email" required></label>
        <label>Mật khẩu ban đầu (ít nhất 8 ký tự)<input type="text" name="password" minlength="8" required autocomplete="off"></label>
        <button class="primary">Tạo tài khoản</button></form><p id="msg" role="status"></p>
      <h2>Danh sách (${users.length})</h2><div class="scroll"><table><tr><th>Email</th><th>Vai trò</th><th>Bài xong</th><th>Đúng</th><th>Đăng nhập gần nhất</th><th></th></tr>
      ${users.map(u => `<tr><td>${esc(u.email)}${u.active ? '' : ' <span class="bad">(đã khoá)</span>'}</td><td>${u.role === 'admin' ? 'Admin' : 'Người học'}</td><td>${u.lessons}</td>
        <td>${u.answered ? `${Math.round(u.correct / u.answered * 100)}% / ${u.answered} câu` : '–'}</td><td>${date(u.last_login)}</td>
        <td>${u.role === 'admin' ? '' : `<button class="mini" data-act="reset" data-id="${u.id}">Đặt lại mật khẩu</button>
          <button class="mini" data-act="toggle" data-id="${u.id}">${u.active ? 'Khoá' : 'Mở khoá'}</button>
          <button class="mini" data-act="delete" data-id="${u.id}">Xoá</button>`}</td></tr>`).join('')}</table></div>`);
    if (message) say(message, true);
    $('#new').onsubmit = async e => {
      e.preventDefault();
      const f = e.target;
      try {
        const u = await api('POST', '/api/admin/users', { email: f.email.value, password: f.password.value });
        admin(`Đã tạo tài khoản ${u.email}.`);
      } catch (err) { say(err.message); }
    };
    $$('[data-act]').forEach(b => { b.onclick = async () => {
      const u = users.find(x => x.id === +b.dataset.id), url = `/api/admin/users/${u.id}`;
      try {
        if (b.dataset.act === 'reset') {
          const password = prompt(`Mật khẩu mới cho ${u.email} (ít nhất 8 ký tự):`);
          if (!password) return;
          await api('PATCH', url, { password });
          admin('Đã đặt lại mật khẩu.');
        } else if (b.dataset.act === 'toggle') {
          await api('PATCH', url, { active: !u.active });
          admin(u.active ? 'Đã khoá tài khoản.' : 'Đã mở khoá tài khoản.');
        } else if (confirm(`Xoá tài khoản ${u.email} cùng toàn bộ tiến độ?`)) {
          await api('DELETE', url);
          admin('Đã xoá tài khoản.');
        }
      } catch (err) { say(err.message); }
    }; });
  }

  routes.account = account;
  routes.admin = () => { render('<p class="muted">Đang tải…</p>'); admin(); };

  document.getElementById('admin-link').hidden = BOOT.user.role !== 'admin';
  document.getElementById('who').textContent = BOOT.user.email;
  document.getElementById('logout').onclick = async () => {
    await Kana.flush();
    await api('POST', '/api/logout').catch(() => {});
    location.replace('/login.html');
  };
})();
