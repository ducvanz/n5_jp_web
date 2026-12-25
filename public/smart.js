// Ôn luyện cá nhân hoá: trắc nghiệm, nghe, phát âm, điền từ còn thiếu, ngữ pháp.
// Câu hay sai được hỏi trước, sau đó đến câu đến hạn ôn và câu chưa gặp.
(() => {
  const { state, esc, shuffle, $, $$, render, quiz, options, chips, bindChips, jaVoice, routes } = Kana;
  const { ruby, reading } = N5;
  const { lessons, meaning, fill, allWords } = Kana.course;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const shown = w => w.kanji || w.kana;

  const TYPES = [
    ['meaning', 'Trắc nghiệm từ vựng'], ['reverse', 'Việt → Nhật'], ['missing', 'Điền từ còn thiếu'],
    ['grammar', 'Trắc nghiệm ngữ pháp'], ['pattern', 'Nghĩa mẫu câu'], ['listen', 'Nghe phát âm'], ['speak', 'Phát âm (micro)'],
  ];
  const KINDS = Object.fromEntries(TYPES);
  const available = () => TYPES.filter(([t]) => (t !== 'listen' || jaVoice()) && (t !== 'speak' || Recognition));

  // ----- điền từ còn thiếu: che một từ vựng trong câu ví dụ của bài -----
  function blanks(l) {
    const out = [];
    l.grammar.forEach(([, , , examples], g) => examples.forEach(([s, vi], e) => {
      const sentence = reading(s), written = s.replace(/\[[^\]]*\]/g, '');
      const hits = l.words.filter(w => w.kana.length >= 2 && sentence.includes(w.kana) && (!w.kanji || written.includes(w.kanji)));
      if (!hits.length) return;
      const w = hits.sort((a, b) => b.kana.length - a.kana.length)[0];
      out.push({ key: `b:${l.lesson}:${g}:${e}`, word: w, sentence, vi });
    }));
    return out;
  }
  const blankQuestion = ({ word, sentence, vi }) => ({
    type: 'type', lang: 'ja', prompt: sentence.replace(word.kana, '＿＿'), sub: `${vi} — từ còn thiếu: “${word.mean}”`,
    hint: 'Điền từ còn thiếu (romaji hoặc kana)', say: sentence, label: `${word.kana} → ${sentence}`,
    check: v => v.replace(/\s/g, '') === word.kana || Romaji.matches(word.kana, v),
  });

  // ----- nhận dạng giọng nói -----
  const plain = s => Romaji.toHira(String(s).replace(/[\s。、．，.,!?！？]/g, ''));
  const speakQuestion = w => ({
    type: 'speak', prompt: shown(w), sub: `${w.kanji ? `${w.kana} · ` : ''}${w.mean}`, hint: 'Bấm micro rồi đọc to từ này', say: w.kana,
    label: `${shown(w)} (${w.kana}) = ${w.mean}`,
    check: heard => heard.some(h => [w.kana, w.kanji].filter(Boolean).some(x => plain(x) === plain(h))),
  });

  // ----- danh sách câu ứng viên theo loại -----
  function candidates(type, l) {
    const word = (w, q) => ({ key: w.id, make: () => q(w) });
    if (type === 'meaning') return l.words.map(w => word(w, x => meaning(x, l)));
    if (type === 'reverse') return l.words.map(w => word(w, x => ({
      type: 'choice', textOptions: true, lang: 'ja', prompt: x.mean, hint: 'Chọn từ tiếng Nhật', say: x.kana, answer: shown(x),
      options: options(shown(x), l.words.filter(y => y.mean !== x.mean).map(shown), allWords.filter(y => y.mean !== x.mean).map(shown)),
      label: `${shown(x)} (${x.kana}) = ${x.mean}`,
    })));
    if (type === 'listen') return l.words.map(w => word(w, x => ({ ...meaning(x, l), audio: true, hint: 'Nghe và chọn nghĩa' })));
    if (type === 'speak') return l.words.filter(w => w.kana.length >= 2).map(w => word(w, speakQuestion));
    if (type === 'missing') return blanks(l).map(b => ({ key: b.key, make: () => blankQuestion(b) }));
    if (type === 'grammar') return l.fill.map((f, i) => ({ key: `f:${l.lesson}:${i}`, make: () => fill(f) }));
    return l.grammar.map(([pattern, mean, note], i) => {
      const others = Object.values(lessons).flatMap(x => x.grammar.map(g => reading(g[0]))).filter(p => p !== reading(pattern));
      return { key: `g:${l.lesson}:${i}`, make: () => ({
        type: 'choice', textOptions: true, lang: 'ja', prompt: mean, hint: 'Mẫu câu nào có nghĩa này?', answer: reading(pattern),
        options: options(reading(pattern), l.grammar.map(g => reading(g[0])).filter(p => p !== reading(pattern)), others),
        label: `${reading(pattern)} — ${mean}`,
      }) };
    });
  }

  // Điểm ưu tiên: đang yếu > đến hạn ôn > chưa gặp > đã vững. Có chút ngẫu nhiên để đề không lặp y hệt.
  function priority(key) {
    const s = state.items[key], due = Kana.isDue(key);
    if (s && s.no > 0 && s.streak < 2) return 100 + s.no / (s.ok + s.no) * 50 + Math.random() * 10;
    if (due) return 60 + Math.random() * 20;
    if (!s) return 40 + Math.random() * 20;
    return Math.max(0, 30 - s.streak * 5) + Math.random() * 20;
  }

  // bài đã học: đã hoàn thành hoặc đã từng trả lời câu của bài đó
  function studied() {
    const set = new Set();
    for (const k of [...Object.keys(state.items), ...Object.keys(state.srs)]) { const m = /^[mfgb]:(\d+):/.exec(k); if (m && lessons[m[1]]) set.add(+m[1]); }
    for (const n of Object.keys(lessons)) if (state.done[`course:${n}`]) set.add(+n);
    return [...set].sort((a, b) => a - b);
  }

  function build(nums, types, count) {
    // mỗi từ/câu chỉ xuất hiện một lần; chia đều giữa các loại đã chọn
    const used = new Set();
    const pools = types.map(t => ({ t, list: nums.flatMap(n => candidates(t, lessons[n])).map(c => ({ ...c, p: priority(c.key) })).sort((a, b) => b.p - a.p) }));
    const out = [];
    for (let i = 0; out.length < count && pools.some(p => p.list.length); i++) {
      const pool = pools[i % pools.length];
      const c = pool.list.find(x => !used.has(x.key));
      if (!c) { pool.list = []; continue; }
      used.add(c.key);
      pool.list.splice(pool.list.indexOf(c), 1);
      out.push({ ...c.make(), item: c.key, kind: pool.t });
    }
    return shuffle(out);
  }

  // tên dễ đọc cho một mục đã lưu
  function describe(key) {
    const [kind, n, a, b] = key.split(':');
    const l = lessons[n];
    if (!l) return null;
    if (kind === 'm') { const w = l.words.find(x => x.id === key); return w && { text: `${shown(w)} — ${w.mean}`, lesson: +n }; }
    if (kind === 'f' && l.fill[a]) return { text: reading(l.fill[a][0]), lesson: +n };
    if (kind === 'g' && l.grammar[a]) return { text: `${reading(l.grammar[a][0])} — ${l.grammar[a][1]}`, lesson: +n };
    if (kind === 'b') { const e = l.grammar[a]?.[3][b]; return e && { text: reading(e[0]), lesson: +n }; }
    return null;
  }
  const weakItems = () => Object.entries(state.items).filter(([, s]) => s.no > 0 && s.streak < 2)
    .map(([key, s]) => ({ key, s, d: describe(key) })).filter(x => x.d)
    .sort((a, b) => b.s.no / (b.s.ok + b.s.no) - a.s.no / (a.s.ok + a.s.no) || b.s.no - a.s.no);

  const opts = { scope: 'mine', count: '15', types: null };

  function smart() {
    const mine = studied(), types = available();
    if (!opts.types) opts.types = new Set(types.filter(([t]) => t !== 'speak').map(([t]) => t));
    const nums = opts.scope === 'mine' ? (mine.length ? mine : [1]) : [+opts.scope];
    const weak = weakItems();
    const byKind = {};
    for (const s of Object.values(state.items)) if (KINDS[s.kind]) { const k = byKind[s.kind] ||= { ok: 0, n: 0 }; k.ok += s.ok; k.n += s.ok + s.no; }
    render(`<h1>Ôn luyện cá nhân</h1>
      <p class="muted">Đề được tạo từ bài bạn đã học. Câu hay sai được hỏi trước, sau đó đến câu đến hạn ôn và câu chưa gặp.</p>
      <p>Đã học: <b>${mine.length}</b> bài${mine.length ? ` (${mine.join(', ')})` : ' — tạm lấy Bài 1'} · Đang yếu: <b>${weak.length}</b> mục</p>
      <h2>Phạm vi</h2><select id="scope"><option value="mine">Các bài đã học</option>${Object.values(lessons).map(l => `<option value="${l.lesson}">Bài ${l.lesson}: ${esc(l.title)}</option>`).join('')}</select>
      <h2>Loại câu hỏi</h2><div class="chips">${types.map(([t, label]) => `<button type="button" data-type="${t}" class="${opts.types.has(t) ? 'on' : ''}" aria-pressed="${opts.types.has(t)}">${label}</button>`).join('')}</div>
      ${jaVoice() ? '' : '<p class="muted">Trình duyệt chưa có giọng tiếng Nhật nên không có câu nghe.</p>'}
      ${Recognition ? '<p class="muted">Phát âm dùng tính năng nhận dạng giọng nói của trình duyệt: với Chrome, âm thanh được gửi đến Google để xử lý.</p>' : '<p class="muted">Trình duyệt này không hỗ trợ nhận dạng giọng nói (hãy dùng Chrome hoặc Edge).</p>'}
      <h2>Số câu</h2>${chips('count', [['10', '10'], ['15', '15'], ['30', '30']], opts.count)}
      <div class="row"><button class="primary" id="start" ${opts.types.size ? '' : 'disabled'}>Bắt đầu</button>
        <button id="weak" ${weak.length ? '' : 'disabled'}>Chỉ ôn chỗ yếu (${weak.length})</button></div>
      ${Object.keys(byKind).length ? `<h2>Tỷ lệ đúng theo loại</h2><table><tr><th>Loại</th><th>Đúng</th><th>Số lượt</th></tr>${Object.entries(byKind).map(([t, k]) => `<tr><td>${KINDS[t]}</td><td>${Math.round(k.ok / k.n * 100)}%</td><td>${k.n}</td></tr>`).join('')}</table>` : ''}
      ${weak.length ? `<h2>Hay sai nhất</h2><table><tr><th>Mục</th><th>Bài</th><th>Sai</th><th>Đúng</th></tr>${weak.slice(0, 15).map(w => `<tr><td lang="ja">${esc(w.d.text)}</td><td><a href="#lesson-${w.d.lesson}">${w.d.lesson}</a></td><td>${w.s.no}</td><td>${w.s.ok}</td></tr>`).join('')}</table>` : ''}
      ${state.history.length ? `<h2>Lịch sử gần đây</h2><table><tr><th>Lúc</th><th>Bài làm</th><th>Kết quả</th></tr>${state.history.slice(-10).reverse().map(h => `<tr><td>${esc(new Date(h.t).toLocaleString('vi-VN'))}</td><td>${esc(h.title)}</td><td>${esc(h.ok)}/${esc(h.n)}</td></tr>`).join('')}</table>` : ''}`);
    const redraw = () => { const y = window.scrollY; smart(); window.scrollTo(0, y); };
    bindChips(opts, redraw);
    $('#scope').value = opts.scope;
    $('#scope').onchange = e => { opts.scope = e.target.value; };
    $$('[data-type]').forEach(b => { b.onclick = () => { const t = b.dataset.type; opts.types.has(t) ? opts.types.delete(t) : opts.types.add(t); redraw(); }; });
    $('#start').onclick = () => {
      const list = opts.scope === 'mine' ? nums : [+opts.scope];
      const qs = build(list, types.map(([t]) => t).filter(t => opts.types.has(t)), +opts.count);
      if (qs.length) quiz('Ôn luyện cá nhân', qs, smart);
    };
    $('#weak').onclick = () => {
      const qs = shuffle(weak.slice(0, +opts.count).map(({ key, s }) => {
        const n = +key.split(':')[1], type = candidates(s.kind in KINDS && types.some(([t]) => t === s.kind) ? s.kind : { m: 'meaning', f: 'grammar', g: 'pattern', b: 'missing' }[key[0]], lessons[n]);
        const c = type.find(x => x.key === key);
        return c && { ...c.make(), item: key, kind: s.kind };
      }).filter(Boolean));
      if (qs.length) quiz('Ôn chỗ yếu', qs, smart);
    };
  }

  routes.smart = smart;
})();
