const Kana = (() => {
  const app = document.getElementById('app');
  const STORE = 'kana-app-v1';
  let rev = BOOT.rev, dirty = false, saving = null, timer = null, stale = false;
  const state = load();
  let keys = null; // phím tắt của màn hình hiện tại

  // Chỉ nhận các khoá đã biết và đúng kiểu (dữ liệu có thể đến từ file nhập vào)
  function clean(data) {
    const base = { script: 'hira', stats: {}, done: {}, srs: {}, days: [], exams: [], exam: null, furigana: true, items: {}, history: [] };
    for (const k of Object.keys(base)) {
      const v = data?.[k];
      if (v != null && (base[k] === null ? typeof v === 'object' : typeof v === typeof base[k] && Array.isArray(v) === Array.isArray(base[k]))) base[k] = v;
    }
    if (base.script !== 'kata') base.script = 'hira';
    const num = v => Math.max(0, Math.floor(Number(v)) || 0);
    for (const s of Object.values(base.stats)) Object.assign(s, { ok: num(s.ok), no: num(s.no), streak: num(s.streak) });
    for (const s of Object.values(base.srs)) Object.assign(s, { box: Math.min(num(s.box), 5), due: num(s.due) });
    for (const s of Object.values(base.items)) Object.assign(s, { ok: num(s?.ok), no: num(s?.no), streak: num(s?.streak), last: num(s?.last) });
    base.history = base.history.slice(-100);
    return base;
  }
  // Tiến độ lưu ở máy chủ theo tài khoản. Lần đầu, admin được nhận lại tiến độ cũ còn trong trình duyệt.
  function load() {
    let data = BOOT.state;
    if (!data && BOOT.user.role === 'admin') {
      try { data = JSON.parse(localStorage.getItem(STORE)); } catch { /* không có dữ liệu cũ */ }
      if (data) dirty = true;
    }
    return clean(data);
  }
  function warn(text) {
    let box = document.getElementById('sync-warning');
    if (!box) { box = document.createElement('p'); box.id = 'sync-warning'; box.setAttribute('role', 'alert'); document.body.prepend(box); }
    box.textContent = text;
    box.hidden = !text;
  }
  // gửi lần lượt từng bản, không chồng lên nhau
  async function push() {
    while (dirty && !stale) {
      dirty = false;
      try {
        const res = await fetch('/api/progress', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state, rev, userId: BOOT.user.id }) });
        if (res.ok) { rev = (await res.json()).rev; localStorage.removeItem(STORE); warn(''); continue; }
        if (res.status === 409) { stale = true; warn('Tiến độ đã thay đổi ở tab hoặc máy khác. Hãy tải lại trang; kết quả vừa làm ở tab này chưa được lưu.'); return; }
        if (res.status === 401) { warn('Phiên đăng nhập đã hết. Hãy tải lại trang để đăng nhập.'); }
        else warn('Chưa lưu được tiến độ, sẽ thử lại.');
      } catch { warn('Mất kết nối, chưa lưu được tiến độ.'); }
      dirty = true;
      timer = setTimeout(flush, 5000);
      return;
    }
  }
  function flush() {
    clearTimeout(timer);
    return saving || (saving = push().finally(() => { saving = null; }));
  }
  const save = () => { dirty = true; clearTimeout(timer); timer = setTimeout(flush, 500); };
  window.addEventListener('pagehide', () => { flush(); });
  window.addEventListener('beforeunload', e => { if ((dirty || saving) && !stale) { flush(); e.preventDefault(); } });
  if (dirty) timer = setTimeout(flush, 500);

  // ghi lại kết quả từng câu để cá nhân hoá đề
  function note(key, kind, good) {
    const s = state.items[key] || (state.items[key] = { ok: 0, no: 0, streak: 0 });
    if (good) { s.ok++; s.streak++; } else { s.no++; s.streak = 0; }
    s.last = Date.now();
    if (kind) s.kind = kind;
    save();
  }

  // ---------- tiện ích ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const scriptName = () => state.script === 'hira' ? 'Hiragana' : 'Katakana';
  const conv = k => state.script === 'hira' ? k : Romaji.toKata(k);
  const rowChars = row => row.chars.map(([k, r]) => ({ k: conv(k), r, row: row.id }));
  const allChars = () => ROWS.flatMap(rowChars);
  const $ = s => app.querySelector(s);
  const $$ = s => [...app.querySelectorAll(s)];
  let cleanups = [];
  const leave = () => { cleanups.forEach(f => f()); cleanups = []; };
  const render = html => { leave(); app.innerHTML = html; keys = null; window.scrollTo(0, 0); };

  function record(k, good) {
    const s = state.stats[k] || (state.stats[k] = { ok: 0, no: 0, streak: 0 });
    if (good) { s.ok++; s.streak++; } else { s.no++; s.streak = 0; }
    save();
  }
  const isWeak = c => { const s = state.stats[c.k]; return !!s && s.no > 0 && s.streak < 3; };

  // ---------- phát âm ----------
  const synth = window.speechSynthesis;
  const jaVoice = () => synth && synth.getVoices().find(v => v.lang.toLowerCase().startsWith('ja'));
  if (synth) synth.getVoices();
  function speak(text) {
    const v = jaVoice();
    if (!v) return false;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.rate = 0.8;
    synth.speak(u);
    return true;
  }
  const speakBtn = () => jaVoice() ? '<button type="button" id="say">🔊 Nghe</button>' : '';
  const bindSay = text => { const b = $('#say'); if (b && text) b.onclick = () => speak(text); };

  // ---------- lật thẻ ----------
  // cards: [{front, back, sub, say}]
  function flashcards(title, cards, onDone, doneLabel) {
    let i = 0;
    const draw = () => {
      const c = cards[i];
      render(`<h1>${esc(title)}</h1>
        <div class="bar"><i style="width:${(i + 1) / cards.length * 100}%"></i></div>
        <p class="center muted">Thẻ ${i + 1}/${cards.length} — bấm thẻ (hoặc phím Space) để lật</p>
        <button class="flip" aria-label="Lật thẻ"><div class="inner">
          <div class="face"><div lang="ja" class="big ${c.front.length > 2 ? 'word' : ''}">${esc(c.front)}</div></div>
          <div class="face back"><div class="big latin ${c.back.length > 4 ? 'word' : ''}">${esc(c.back)}</div>${c.sub ? `<p>${esc(c.sub)}</p>` : ''}</div>
        </div></button>
        <div class="row"><button id="prev" ${i ? '' : 'disabled'}>← Trước</button>${speakBtn()}
          <button id="next" class="primary">${i < cards.length - 1 ? 'Tiếp →' : esc(doneLabel)}</button></div>`);
      const card = $('.flip');
      const flip = () => card.classList.toggle('flipped');
      const prev = () => { if (i) { i--; draw(); } };
      const next = () => { if (i < cards.length - 1) { i++; draw(); } else onDone(); };
      card.onclick = flip; $('#prev').onclick = prev; $('#next').onclick = next; bindSay(c.say);
      keys = e => {
        if (e.key === 'ArrowLeft') prev();
        else if (e.key === 'ArrowRight') next();
        else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); flip(); }
      };
    };
    draw();
  }

  // ---------- làm bài ----------
  // q: {type:'choice'|'type'|'listen', prompt, say, hint, options, answer, check(input), stat, label}
  function quiz(title, questions, onFinish) {
    let i = 0, score = 0, total = questions.length, logged = false;
    const wrong = [];
    const draw = () => {
      const q = questions[i];
      const listen = q.type === 'listen' || q.audio;
      const body = q.type === 'order'
        ? `<p class="question center" lang="ja">${esc(q.head)} <span id="built"></span> ${esc(q.tail)}</p><div class="row" id="pool" lang="ja"></div>
           <div class="row"><button id="clear">Xếp lại</button><button class="primary" id="check" disabled>Kiểm tra</button></div>`
        : q.type === 'speak'
        ? `<div class="row"><button class="primary" id="mic">🎤 Bấm và đọc</button><button id="pass">Bỏ qua</button></div><p class="center muted" id="heard" aria-live="polite"></p>`
        : q.type === 'type'
        ? `<form class="center" autocomplete="off"><input type="text" id="ans" placeholder="${q.placeholder || 'Nhập romaji'}" autocapitalize="off" autocorrect="off" spellcheck="false">
             <div class="row"><button class="primary" id="check">Kiểm tra</button><button type="button" id="skip">Không biết</button></div></form>`
        : `<div class="choices ${q.textOptions ? 'text' : ''}" ${q.lang ? `lang="${q.lang}"` : ''}>${q.options.map((o, n) => `<button data-n="${n}">${esc(o)}</button>`).join('')}</div>`;
      render(`<h1>${esc(title)}</h1>
        <div class="bar"><i style="width:${i / questions.length * 100}%"></i></div>
        <p class="center muted">Câu ${i + 1}/${questions.length} · Đúng ${score} — ${esc(q.hint)}</p>
        ${q.passage ? `<div class="passage">${q.passage}</div>` : ''}
        <div class="center"><div class="${q.prompt.length > 12 || q.type === 'order' ? 'question' : q.prompt.length > 2 ? 'big word' : 'big'}">${listen ? '👂' : q.promptHtml || esc(q.prompt)}</div>${q.sub ? `<p class="muted">${esc(q.sub)}</p>` : ''}${listen ? speakBtn() : ''}</div>
        ${body}<p class="feedback" aria-live="polite"></p><div class="row" id="after"></div>`);
      bindSay(q.say);
      if (listen) speak(q.say);
      let answered = false;

      const finishOne = (good, shown) => {
        answered = true;
        if (good) score++; else wrong.push(q);
        if (q.stat) record(q.stat, good);
        if (q.srs) Kana.grade(q.srs, good);
        const item = q.item || q.srs;
        if (item) note(item, q.kind, good);
        Kana.touch();
        const fb = $('.feedback');
        fb.className = `feedback ${good ? 'ok' : 'bad'}`;
        fb.textContent = good ? `✓ Chính xác! ${q.label}` : `✗ Đáp án: ${q.label}${shown ? ` (bạn nhập: ${shown})` : ''}`;
        $('#after').innerHTML = `${$('#say') || !q.say ? '' : speakBtn()}<button class="primary" id="next">${i < questions.length - 1 ? 'Câu tiếp (Enter)' : 'Xem kết quả'}</button>`;
        const next = $('#next');
        next.onclick = () => { if (++i < questions.length) draw(); else result(); };
        next.focus();
        bindSay(q.say);
      };

      if (q.type === 'speak') {
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        let rec = null;
        cleanups.push(() => rec?.abort());
        // bỏ qua không tính là sai (mic có thể không dùng được)
        $('#pass').onclick = () => { rec?.abort(); total--; if (++i < questions.length) draw(); else result(); };
        $('#mic').onclick = () => {
          rec?.abort();
          const current = rec = new Recognition();
          rec.lang = 'ja-JP'; rec.maxAlternatives = 5; rec.interimResults = false;
          const info = $('#heard');
          info.textContent = 'Đang nghe…';
          rec.onresult = e => {
            if (answered || current !== rec) return;
            const heard = [...e.results[0]].map(a => a.transcript);
            $('#mic').disabled = $('#pass').disabled = true;
            info.textContent = `Máy nghe được: ${heard[0]}`;
            finishOne(q.check(heard), heard[0]);
          };
          rec.onerror = e => { info.textContent = e.error === 'not-allowed' ? 'Bạn chưa cho phép dùng micro.' : e.error === 'network' ? 'Không kết nối được dịch vụ nhận dạng giọng nói.' : 'Chưa nghe được, hãy thử lại.'; };
          rec.onend = () => { if (!answered && info.textContent === 'Đang nghe…') info.textContent = 'Chưa nghe được, hãy thử lại.'; };
          rec.start();
        };
      } else if (q.type === 'order') {
        const pool = shuffle(q.parts.map((_, n) => n));
        let chosen = [];
        const paint = () => {
          $('#built').innerHTML = q.parts.map((_, n) => chosen[n] === undefined ? '＿＿' : `<b>${esc(q.parts[chosen[n]])}</b>`).join(' ');
          $('#pool').innerHTML = pool.filter(n => !chosen.includes(n)).map(n => `<button data-part="${n}">${esc(q.parts[n])}</button>`).join('');
          $$('[data-part]').forEach(b => { b.onclick = () => { if (!answered) { chosen.push(+b.dataset.part); paint(); } }; });
          $('#check').disabled = answered || chosen.length < q.parts.length;
        };
        $('#clear').onclick = () => { if (!answered) { chosen = []; paint(); } };
        $('#check').onclick = () => {
          const built = chosen.map(n => q.parts[n]).join('');
          $('#check').disabled = $('#clear').disabled = true;
          finishOne(built === q.parts.join(''));
        };
        paint();
      } else if (q.type === 'type') {
        const input = $('#ans');
        input.focus();
        $('form').onsubmit = e => {
          e.preventDefault();
          const v = input.value.trim();
          if (answered || !v) return;
          input.disabled = true; $('#check').disabled = $('#skip').disabled = true;
          finishOne(q.check(v), v);
        };
        $('#skip').onclick = () => { input.disabled = true; $('#check').disabled = $('#skip').disabled = true; finishOne(false); };
      } else {
        const btns = $$('.choices button');
        const pick = n => {
          if (answered || !btns[n]) return;
          btns.forEach((b, m) => { b.disabled = true; if (q.options[m] === q.answer) b.classList.add('right'); });
          const good = q.options[n] === q.answer;
          if (!good) btns[n].classList.add('wrong');
          finishOne(good);
        };
        btns.forEach((b, n) => { b.onclick = () => pick(n); });
        keys = e => { if (/^[1-4]$/.test(e.key)) pick(e.key - 1); };
      }
    };

    const result = () => {
      const pct = total ? Math.round(score / total * 100) : 0;
      if (total && !logged) { logged = true; state.history = [...state.history.slice(-99), { t: Date.now(), title, ok: score, n: total }]; save(); }
      render(`<div class="center"><h1>Kết quả</h1><div class="big latin">${pct}%</div><p>Đúng ${score}/${total}</p>
        ${wrong.length ? `<h2>Cần ôn lại</h2><p>${wrong.map(q => esc(q.label)).join('<br>')}</p>` : '<p class="ok">Tuyệt vời, không sai câu nào! 🎉</p>'}
        <div class="row">${wrong.length ? '<button id="retry" class="primary">Làm lại câu sai</button>' : ''}<button id="done">Tiếp tục</button></div></div>`);
      if (wrong.length) $('#retry').onclick = () => quiz(title, shuffle(wrong), onFinish);
      $('#done').onclick = () => onFinish(pct);
    };
    draw();
  }

  // Lấy 3 đáp án nhiễu, ưu tiên danh sách "preferred" (chữ dễ nhầm / cùng bài)
  function options(answer, preferred, pool) {
    const set = new Set([answer]);
    for (const list of [shuffle(preferred), shuffle(pool)])
      for (const x of list) { if (set.size >= 4) break; set.add(x); }
    return shuffle([...set]);
  }

  function charQuestion(c, type) {
    const pool = allChars().filter(x => x.r !== c.r);
    const similar = SIMILAR[state.script].filter(g => g.includes(c.k)).join('');
    const near = pool.filter(x => similar.includes(x.k) || x.row === c.row);
    const base = { stat: c.k, say: c.k, label: `${c.k} = ${c.r}` };
    if (type === 'type') return { ...base, type, prompt: c.k, hint: 'Chữ này đọc là gì?', check: v => Romaji.matches(c.k, v) };
    if (type === 'listen') return { ...base, type, prompt: c.k, hint: 'Nghe và chọn chữ đúng', answer: c.k, options: options(c.k, near.map(x => x.k), pool.map(x => x.k)) };
    if (type === 'reverse') return { ...base, type: 'choice', say: c.k, prompt: c.r, hint: `Chọn chữ ${scriptName()} đúng`, answer: c.k, options: options(c.k, near.map(x => x.k), pool.map(x => x.k)) };
    return { ...base, type: 'choice', prompt: c.k, hint: 'Chọn cách đọc đúng', answer: c.r, options: options(c.r, near.map(x => x.r), pool.map(x => x.r)) };
  }

  // ---------- màn hình ----------
  function kanaHome() {
    const total = ROWS.length, done = ROWS.filter(r => state.done[`${state.script}:${r.id}`]).length;
    render(`<h1>Đang học: ${scriptName()}</h1>
      <p class="muted">${state.script === 'hira' ? 'Hiragana dùng cho từ thuần Nhật và ngữ pháp — nên học trước.' : 'Katakana dùng cho từ mượn, tên riêng nước ngoài.'} Đổi bảng chữ ở phía trên.</p>
      <div class="bar"><i style="width:${done / total * 100}%"></i></div><p class="muted">Đã hoàn thành ${done}/${total} bài</p>
      <div class="grid">
        <a class="tile" href="#learn"><b>📘 Học từ đầu</b>Từng hàng chữ: lật thẻ rồi kiểm tra</a>
        <a class="tile" href="#practice"><b>✏️ Luyện tập</b>Chọn đáp án, điền đáp án, nghe</a>
        <a class="tile" href="#words"><b>📖 Đọc từ ghép</b>Từ vựng và câu chào hỏi</a>
        <a class="tile" href="#chart"><b>🗂 Bảng chữ</b>Tra cứu và nghe phát âm</a>
      </div>`);
  }

  function learn() {
    const next = ROWS.find(r => !state.done[`${state.script}:${r.id}`]);
    render(`<h1>Học từ đầu – ${scriptName()}</h1>
      <p class="muted">Mỗi bài: lật thẻ → chọn đáp án → điền đáp án. Đạt từ 80% để hoàn thành.</p>
      ${next ? `<p><button class="primary" data-row="${next.id}">Học tiếp: ${esc(next.name)}</button></p>` : '<p class="ok">Bạn đã hoàn thành tất cả bài 🎉</p>'}
      ${Object.entries(GROUPS).map(([g, label]) => `<h2>${label}</h2><div class="grid">${ROWS.filter(r => r.group === g).map(r => {
        const done = state.done[`${state.script}:${r.id}`];
        return `<button class="tile ${done ? 'done' : ''}" data-row="${r.id}"><b>${done ? '✅ ' : ''}${esc(r.name)}</b><div class="kana">${rowChars(r).map(c => c.k).join(' ')}</div></button>`;
      }).join('')}</div>`).join('')}`);
    $$('[data-row]').forEach(b => { b.onclick = () => lesson(ROWS.find(r => r.id === b.dataset.row)); });
  }

  function lesson(row) {
    const chars = rowChars(row);
    const title = `${row.name} (${scriptName()})`;
    const key = `${state.script}:${row.id}`;
    const test = () => quiz(title, [
      ...shuffle(chars).map(c => charQuestion(c, 'choice')),
      ...shuffle(chars).map(c => charQuestion(c, 'type')),
    ], pct => {
      if (pct >= 80) { state.done[key] = true; save(); }
      render(`<div class="center"><h1>${pct >= 80 ? 'Hoàn thành bài 🎉' : 'Chưa đạt 80%'}</h1><p>${esc(title)}: ${pct}%</p>
        <div class="row"><button id="again">Học lại bài này</button><button class="primary" id="list">Danh sách bài</button></div></div>`);
      $('#again').onclick = () => lesson(row);
      $('#list').onclick = learn;
    });
    flashcards(title, chars.map(c => ({ front: c.k, back: c.r, say: c.k })), test, 'Kiểm tra →');
  }

  // Nhóm nút chọn một giá trị
  const chips = (name, items, current) => `<div class="chips" data-name="${name}">${items.map(([v, l]) =>
    `<button type="button" data-v="${esc(v)}" class="${v === current ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  const bindChips = (opts, redraw) => $$('.chips[data-name] button').forEach(b => {
    b.onclick = () => { opts[b.parentNode.dataset.name] = b.dataset.v; redraw(); };
  });

  const practiceOpts = { mode: 'choice', count: '20', rows: new Set(['a', 'ka']) };

  function practice() {
    const o = practiceOpts;
    const weak = allChars().filter(isWeak);
    const modes = [['choice', 'Chọn đáp án (kana → romaji)'], ['reverse', 'Chọn đáp án (romaji → kana)'], ['type', 'Điền đáp án'], ['mix', 'Trộn']];
    if (jaVoice()) modes.splice(3, 0, ['listen', 'Nghe chọn chữ']);
    render(`<h1>Luyện tập – ${scriptName()}</h1>
      <h2>Kiểu bài</h2>${chips('mode', modes, o.mode)}
      <h2>Số câu</h2>${chips('count', [['10', '10'], ['20', '20'], ['40', '40'], ['all', 'Tất cả']], o.count)}
      <h2>Chọn hàng chữ</h2>
      ${Object.entries(GROUPS).map(([g, label]) => `<p><button type="button" data-group="${g}">${label} ⇄</button></p>
        <div class="chips">${ROWS.filter(r => r.group === g).map(r =>
          `<button type="button" data-pick="${r.id}" class="${o.rows.has(r.id) ? 'on' : ''}">${rowChars(r)[0].k} ${esc(r.name)}</button>`).join('')}</div>`).join('')}
      <div class="row">
        <button class="primary" id="start" ${o.rows.size ? '' : 'disabled'}>Bắt đầu</button>
        <button id="weak" ${weak.length ? '' : 'disabled'}>Ôn chữ yếu (${weak.length})</button>
        <button id="similar">Chữ dễ nhầm</button>
      </div>`);
    bindChips(o, practice);
    const redraw = () => { const y = window.scrollY; practice(); window.scrollTo(0, y); };
    $$('[data-pick]').forEach(b => { b.onclick = () => { const id = b.dataset.pick; o.rows.has(id) ? o.rows.delete(id) : o.rows.add(id); redraw(); }; });
    $$('[data-group]').forEach(b => { b.onclick = () => {
      const ids = ROWS.filter(r => r.group === b.dataset.group).map(r => r.id);
      const all = ids.every(id => o.rows.has(id));
      ids.forEach(id => all ? o.rows.delete(id) : o.rows.add(id));
      redraw();
    }; });

    const start = pool => {
      // chữ yếu được đưa vào trước, sau đó trộn thứ tự
      const ordered = [...shuffle(pool.filter(isWeak)), ...shuffle(pool.filter(c => !isWeak(c)))];
      const n = o.count === 'all' ? ordered.length : Math.min(+o.count, ordered.length);
      const types = ['choice', 'reverse', 'type', ...(jaVoice() ? ['listen'] : [])];
      const mode = o.mode === 'listen' && !jaVoice() ? 'choice' : o.mode;
      quiz(`Luyện tập (${scriptName()})`, shuffle(ordered.slice(0, n)).map((c, i) =>
        charQuestion(c, mode === 'mix' ? types[i % types.length] : mode)), () => practice());
    };
    $('#start').onclick = () => start(allChars().filter(c => o.rows.has(c.row)));
    $('#weak').onclick = () => start(weak);
    $('#similar').onclick = () => {
      const set = SIMILAR[state.script].join('');
      start(allChars().filter(c => c.k.length === 1 && set.includes(c.k)));
    };
  }

  const wordOpts = { level: '0', mode: 'card', count: '10' };

  function words() {
    const o = wordOpts;
    const levels = Object.entries(WORDS[state.script]);
    const [levelName, list] = levels[+o.level] || levels[0];
    render(`<h1>Đọc từ ghép – ${scriptName()}</h1>
      <h2>Nhóm từ</h2>${chips('level', levels.map(([n], i) => [String(i), n]), o.level)}
      <h2>Kiểu học</h2>${chips('mode', [['card', 'Lật thẻ'], ['type', 'Điền cách đọc'], ['read', 'Chọn cách đọc'], ['mean', 'Chọn nghĩa']], o.mode)}
      <h2>Số từ</h2>${chips('count', [['10', '10'], ['20', '20'], ['all', `Tất cả (${list.length})`]], o.count)}
      <div class="row"><button class="primary" id="start">Bắt đầu</button></div>
      <p class="muted">Mẹo: chữ っ nhỏ → gấp đôi phụ âm sau (きって = kitte). Dấu ー → kéo dài nguyên âm trước (コーヒー = koohii). Trợ từ は đọc là "wa".</p>`);
    bindChips(o, words);
    $('#start').onclick = () => {
      const picked = shuffle(list).slice(0, o.count === 'all' ? list.length : +o.count);
      const title = `${levelName} (${scriptName()})`;
      if (o.mode === 'card') {
        flashcards(title, picked.map(([k, r, m]) => ({ front: k, back: r, sub: m, say: k })), words, 'Xong ✓');
        return;
      }
      quiz(title, picked.map(([k, r, m, extra]) => {
        const base = { say: k, prompt: k, label: `${k} = ${r} (${m})` };
        if (o.mode === 'type') return { ...base, type: 'type', hint: 'Gõ cách đọc bằng romaji', check: v => Romaji.matches(k, v, extra) };
        const col = o.mode === 'read' ? 1 : 2;
        const answer = col === 1 ? r : m;
        return { ...base, type: 'choice', textOptions: true, hint: col === 1 ? 'Chọn cách đọc đúng' : 'Từ này nghĩa là gì?', answer, options: options(answer, [], list.map(w => w[col])) };
      }), words);
    };
  }

  function chart() {
    render(`<h1>Bảng chữ ${scriptName()}</h1>
      <p class="muted">${jaVoice() ? 'Bấm vào chữ để nghe.' : 'Trình duyệt chưa có giọng tiếng Nhật nên không phát âm được.'}</p>
      ${Object.entries(GROUPS).map(([g, label]) => `<h2>${label}</h2><div class="chart ${g === 'yoon' ? 'yoon' : ''}">${
        ROWS.filter(r => r.group === g).map(r => {
          const cells = rowChars(r).map(c => `<button data-say="${c.k}"><span>${c.k}</span><small>${c.r}</small></button>`);
          // giữ đúng cột nguyên âm cho hàng Y, W
          if (r.id === 'ya') { cells.splice(1, 0, '<i></i>'); cells.splice(3, 0, '<i></i>'); }
          if (r.id === 'wa') cells.splice(1, 0, '<i></i>', '<i></i>', '<i></i>');
          return cells.join('');
        }).join('')}</div>`).join('')}
      <h2>Chữ dễ nhầm</h2><p class="kana">${SIMILAR[state.script].map(g => esc([...g].join(' / '))).join(' &nbsp;·&nbsp; ')}</p>`);
    $$('[data-say]').forEach(b => { b.onclick = () => speak(b.dataset.say); });
  }

  function progress() {
    const rows = allChars().map(c => ({ ...c, s: state.stats[c.k] })).filter(c => c.s)
      .map(c => ({ ...c, pct: Math.round(c.s.ok / (c.s.ok + c.s.no) * 100) }))
      .sort((a, b) => a.pct - b.pct || b.s.no - a.s.no);
    render(`<h1>Tiến độ – ${scriptName()}</h1>
      <p>Đã luyện ${rows.length}/${allChars().length} chữ · Còn yếu: ${allChars().filter(isWeak).length}</p>
      ${rows.length ? `<table><tr><th>Chữ</th><th>Romaji</th><th>Đúng</th><th>Sai</th><th>Tỷ lệ</th></tr>${rows.map(c =>
        `<tr><td>${c.k}</td><td>${c.r}</td><td>${c.s.ok}</td><td>${c.s.no}</td><td class="${c.pct >= 80 ? 'ok' : 'bad'}">${c.pct}%</td></tr>`).join('')}</table>`
        : '<p class="muted">Chưa có dữ liệu. Hãy làm vài bài luyện tập.</p>'}
      <p><button id="reset">Xoá toàn bộ tiến độ</button></p>`);
    $('#reset').onclick = () => { if (confirm('Xoá toàn bộ tiến độ: kana, từ vựng, kanji và lịch sử thi?')) { state.stats = {}; state.done = {}; state.srs = {}; state.days = []; state.exams = []; state.exam = null; state.items = {}; state.history = []; save(); route(); } };
  }

  // ---------- điều hướng ----------
  const routes = { learn, practice, words, chart, progress };
  const KANA_PAGES = ['kana', 'learn', 'practice', 'words', 'chart', 'progress'];
  const applySettings = () => document.body.classList.toggle('no-furigana', !state.furigana);
  function route() {
    const name = location.hash.slice(1) || 'home';
    leave();
    window.speechSynthesis?.cancel();
    (routes[name] || routes.home)();
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === `#${KANA_PAGES.includes(name) && name !== 'progress' ? 'kana' : name.startsWith('lesson-') ? 'course' : name}`));
    document.querySelector('.switch').hidden = !KANA_PAGES.includes(name);
    document.querySelector('.subnav').hidden = !KANA_PAGES.includes(name) || name === 'progress';
    document.querySelectorAll('.subnav a').forEach(a => a.classList.toggle('on', a.hash === `#${name}`));
    document.querySelectorAll('[data-script]').forEach(b => b.classList.toggle('on', b.dataset.script === state.script));
  }
  document.querySelectorAll('[data-script]').forEach(b => { b.onclick = () => { state.script = b.dataset.script; save(); route(); }; });
  // bấm lại mục đang mở trên menu vẫn quay về đầu mục
  document.querySelectorAll('header a, .subnav a').forEach(a => { a.onclick = () => { if (a.hash === location.hash) route(); }; });
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', e => { if (keys && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches('input[type=text]')) keys(e); });
  // giọng đọc tải bất đồng bộ: vẽ lại các màn hình phụ thuộc vào nó
  if (synth) synth.addEventListener('voiceschanged', () => { if (['#chart', '#practice', '#vocab', '#grammar', '#skills', '#smart'].includes(location.hash) && !$('.bar')) route(); });
  document.addEventListener('DOMContentLoaded', () => { applySettings(); route(); });

  return { app, state, save, clean, esc, shuffle, $, $$, render, flashcards, quiz, options, chips, bindChips, speak, jaVoice, routes, route, leave, kanaHome, applySettings,
    setKeys: f => { keys = f; }, onLeave: f => cleanups.push(f), note, flush };
})();
