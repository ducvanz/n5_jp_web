(() => {
  const { state, save, esc, shuffle, $, $$, render, flashcards, quiz, options, chips, bindChips, speak, jaVoice, routes, setKeys, onLeave } = Kana;
  const { ruby, reading } = N5;
  const ja = s => `<span lang="ja">${ruby(esc(s))}</span>`;
  const DAY = 864e5;
  const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / DAY); };

  // ---------- ôn ngắt quãng (Leitner) ----------
  const GAP = [0, 1, 3, 7, 14, 30]; // số ngày chờ theo từng hộp
  function grade(id, good) {
    const s = state.srs[id] || { box: 0 };
    s.box = good ? Math.min(s.box + 1, GAP.length - 1) : 0;
    s.due = today() + GAP[s.box];
    state.srs[id] = s;
    save();
  }
  const isDue = id => state.srs[id] && state.srs[id].due <= today();

  const words = Object.entries(VOCAB).flatMap(([topic, list]) => list.map(w => ({ ...w, topic, id: `v:${w.kana}:${w.mean}` })));
  const kanjis = Object.entries(KANJI).flatMap(([group, list]) => list.map(k => ({ ...k, group, id: `k:${k.c}` })));
  const shown = w => w.kanji || w.kana;

  const wordCard = w => ({ front: shown(w), back: w.mean, sub: w.kanji ? w.kana : '', say: w.kana });
  const kanjiCard = k => ({ front: k.c, back: k.hv, sub: `${k.mean} · On: ${k.on}${k.kun ? ' · Kun: ' + k.kun : ''} · ${k.word}（${k.read}）${k.wmean}`, say: k.say });

  // Lật thẻ tự chấm: Nhớ / Chưa nhớ
  function review(title, items, done) {
    let i = 0, good = 0;
    const draw = () => {
      if (i >= items.length) {
        render(`<div class="center"><h1>Xong phiên ôn</h1><p>Nhớ ${good}/${items.length}. Từ chưa nhớ sẽ xuất hiện lại.</p><button class="primary" id="ok">Tiếp tục</button></div>`);
        $('#ok').onclick = done;
        return;
      }
      const it = items[i], c = it.c ? kanjiCard(it) : wordCard(it);
      render(`<h1>${esc(title)}</h1><div class="bar"><i style="width:${i / items.length * 100}%"></i></div>
        <p class="center muted">${i + 1}/${items.length} — lật thẻ rồi tự đánh giá (Space, 1, 2)</p>
        <button class="flip"><div class="inner"><div class="face"><div class="big word" lang="ja">${esc(c.front)}</div></div>
          <div class="face back"><div class="big latin word">${esc(c.back)}</div><p lang="ja">${esc(c.sub)}</p></div></div></button>
        <div class="row">${jaVoice() ? '<button id="say">🔊 Nghe</button>' : ''}<button id="no">1 · Chưa nhớ</button><button id="yes" class="primary">2 · Nhớ</button></div>`);
      const card = $('.flip');
      const answer = ok => { grade(it.id, ok); Kana.note(it.id, '', ok); if (ok) good++; i++; draw(); };
      card.onclick = () => card.classList.toggle('flipped');
      $('#no').onclick = () => answer(false); $('#yes').onclick = () => answer(true);
      if ($('#say')) $('#say').onclick = () => speak(c.say);
      setKeys(e => {
        if (e.key === '1') answer(false); else if (e.key === '2') answer(true);
        else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); card.classList.toggle('flipped'); }
      });
    };
    draw();
  }

  // ---------- từ vựng ----------
  const vocabOpts = { topic: Object.keys(VOCAB)[0], mode: 'card', count: '10' };

  function vocabQuestion(w, mode) {
    const same = words.filter(x => x.topic === w.topic), label = `${shown(w)}${w.kanji ? ` (${w.kana})` : ''} = ${w.mean}`;
    const base = { label, say: w.kana, srs: w.id, textOptions: true, lang: 'ja' };
    if (mode === 'type') return { ...base, type: 'type', prompt: shown(w), sub: w.mean, hint: 'Gõ cách đọc bằng romaji', check: v => Romaji.matches(w.kana, v) };
    if (mode === 'reverse') return { ...base, type: 'choice', prompt: w.mean, hint: 'Chọn từ tiếng Nhật', answer: shown(w), options: options(shown(w), same.filter(x => x.mean !== w.mean).map(shown), words.filter(x => x.mean !== w.mean).map(shown)) };
    const meanings = [same.filter(x => x.kana !== w.kana).map(x => x.mean), words.filter(x => x.kana !== w.kana).map(x => x.mean)];
    return { ...base, type: 'choice', audio: mode === 'listen', prompt: shown(w), hint: mode === 'listen' ? 'Nghe và chọn nghĩa' : 'Chọn nghĩa đúng', answer: w.mean, options: options(w.mean, ...meanings) };
  }

  function session(title, items, mode, question, card, back) {
    if (mode === 'card') flashcards(title, items.map(card), back, 'Xong ✓');
    else quiz(title, items.map(x => question(x, mode)), back);
  }

  function vocab() {
    const o = vocabOpts, list = words.filter(w => w.topic === o.topic);
    const due = words.filter(w => isDue(w.id));
    const fresh = list.filter(w => !state.srs[w.id]);
    const modes = [['card', 'Lật thẻ'], ['mean', 'Nhật → Việt'], ['reverse', 'Việt → Nhật'], ['type', 'Gõ cách đọc'], ...(jaVoice() ? [['listen', 'Nghe hiểu']] : [])];
    render(`<h1>Từ vựng N5</h1>
      <div class="tile"><b>🔁 Ôn ngắt quãng</b><p class="muted">Từ nhớ được sẽ giãn ra sau 1, 3, 7, 14, 30 ngày. Từ quên quay lại ngay.</p>
        <button class="primary" id="due" ${due.length ? '' : 'disabled'}>Ôn hôm nay (${due.length})</button>
        <button id="new" ${fresh.length ? '' : 'disabled'}>Học 10 từ mới của chủ đề (còn ${fresh.length})</button></div>
      <h2>Chủ đề</h2>${chips('topic', Object.entries(VOCAB).map(([t, l]) => [t, `${t} (${l.length})`]), o.topic)}
      <h2>Kiểu học</h2>${chips('mode', modes, o.mode)}
      <h2>Số từ</h2>${chips('count', [['10', '10'], ['20', '20'], ['all', 'Tất cả']], o.count)}
      <div class="row"><button class="primary" id="start">Bắt đầu</button></div>
      <h2>Tra từ (${words.length} từ)</h2><input type="text" id="search" class="wide" placeholder="Gõ tiếng Việt, kana, kanji hoặc romaji">
      <div id="table"></div>`);
    bindChips(o, () => { const y = window.scrollY; vocab(); window.scrollTo(0, y); });
    $('#due').onclick = () => review('Ôn hôm nay', shuffle(due).slice(0, 30), vocab);
    $('#new').onclick = () => review(`Từ mới: ${o.topic}`, fresh.slice(0, 10), vocab);
    $('#start').onclick = () => {
      const picked = shuffle(list).slice(0, o.count === 'all' ? list.length : +o.count);
      session(o.topic, picked, o.mode, vocabQuestion, wordCard, vocab);
    };
    const table = () => {
      const t = $('#search').value.trim().toLowerCase();
      const found = t ? words.filter(w => w.mean.toLowerCase().includes(t) || w.kana.includes(t) || w.kanji.includes(t) || Romaji.matches(w.kana, t)).slice(0, 40) : list;
      $('#table').innerHTML = `<table><tr><th>Từ</th><th>Cách đọc</th><th>Nghĩa</th><th>Mức nhớ</th></tr>${found.map(w =>
        `<tr><td lang="ja">${esc(shown(w))}</td><td lang="ja">${esc(w.kana)}</td><td>${esc(w.mean)}</td><td>${state.srs[w.id] ? '●'.repeat(state.srs[w.id].box) || '○' : ''}</td></tr>`).join('')}</table>`;
    };
    $('#search').oninput = table;
    table();
  }

  // ---------- kanji ----------
  const kanjiOpts = { group: Object.keys(KANJI)[0], mode: 'card' };
  function kanjiQuestion(k, mode) {
    const others = kanjis.filter(x => x.c !== k.c);
    const base = { srs: k.id, say: k.say, textOptions: true, lang: 'ja', label: `${k.c} ${k.hv} (${k.mean}) · ${k.word}（${k.read}）` };
    if (mode === 'read') return { ...base, say: k.read, type: 'choice', prompt: k.word, hint: 'Từ này đọc thế nào?', answer: k.read, options: options(k.read, [], others.map(x => x.read).filter(r => r !== k.read)) };
    if (mode === 'write') return { ...base, type: 'choice', prompt: `${k.hv} – ${k.mean}`, hint: 'Chọn chữ Hán', answer: k.c, options: options(k.c, others.filter(x => x.group === k.group).map(x => x.c), others.map(x => x.c)) };
    const tag = x => `${x.hv} – ${x.mean}`;
    return { ...base, type: 'choice', prompt: k.c, hint: 'Chọn âm Hán Việt và nghĩa', answer: tag(k), options: options(tag(k), others.filter(x => x.group === k.group).map(tag), others.map(tag)) };
  }
  function kanji() {
    const o = kanjiOpts, list = kanjis.filter(k => k.group === o.group), due = kanjis.filter(k => isDue(k.id));
    render(`<h1>Kanji N5 (${kanjis.length} chữ)</h1>
      <p><button id="due" ${due.length ? '' : 'disabled'}>🔁 Ôn hôm nay (${due.length})</button></p>
      <h2>Nhóm</h2>${chips('group', Object.keys(KANJI).map(g => [g, g]), o.group)}
      <h2>Kiểu học</h2>${chips('mode', [['card', 'Lật thẻ & tự chấm'], ['mean', 'Chữ → nghĩa'], ['write', 'Nghĩa → chữ'], ['read', 'Cách đọc từ']], o.mode)}
      <div class="row"><button class="primary" id="start">Bắt đầu</button></div>
      <div class="chart">${list.map(k => `<button data-say="${esc(k.say)}" title="${esc(`${k.word}（${k.read}）${k.wmean}`)}"><span lang="ja">${k.c}</span><small>${k.hv}<br>${esc(k.mean)}</small></button>`).join('')}</div>`);
    bindChips(o, kanji);
    $('#due').onclick = () => review('Ôn kanji', shuffle(due).slice(0, 30), kanji);
    $('#start').onclick = () => o.mode === 'card' ? review(o.group, shuffle(list), kanji) : quiz(o.group, shuffle(list).map(k => kanjiQuestion(k, o.mode)), kanji);
    $$('[data-say]').forEach(b => { b.onclick = () => speak(b.dataset.say); });
  }

  // ---------- mẫu câu ----------
  const fillQuestion = ([s, a, wrong, why]) => ({ type: 'choice', textOptions: true, lang: 'ja', prompt: reading(s), promptHtml: ja(s), hint: 'Điền vào chỗ trống', answer: reading(a), options: shuffle([a, ...wrong].map(reading)), say: reading(s.replace('＿', a)), label: `${reading(s.replace('＿', a))} — ${why}` });
  const orderQuestion = ([head, parts, tail, vi]) => ({ type: 'order', prompt: vi, hint: 'Bấm các cụm theo đúng thứ tự', head: reading(head), tail: reading(tail), parts: parts.map(reading), say: reading(head + parts.join('') + tail), label: `${reading(head + parts.join('') + tail)} — ${vi}` });

  function grammar() {
    render(`<h1>Mẫu câu N5</h1>
      <div class="row"><button class="primary" id="fill">Luyện điền trợ từ / ngữ pháp</button><button id="order">Luyện sắp xếp câu</button>
        <label><input type="checkbox" id="furi" ${state.furigana ? 'checked' : ''}> Hiện furigana</label></div>
      ${GRAMMAR.map(([group, list]) => `<h2>${esc(group)}</h2>${list.map(([pattern, mean, note, examples]) => `
        <details><summary><b lang="ja">${esc(pattern)}</b> — ${esc(mean)}</summary><p class="muted">${esc(note)}</p>
          ${examples.map(([s, vi]) => `<p>${ja(s)} ${jaVoice() ? `<button class="mini" data-say="${esc(reading(s))}">🔊</button>` : ''}<br><span class="muted">${esc(vi)}</span></p>`).join('')}</details>`).join('')}`).join('')}`);
    $('#fill').onclick = () => quiz('Điền trợ từ / ngữ pháp', shuffle(FILL).slice(0, 15).map(fillQuestion), grammar);
    $('#order').onclick = () => quiz('Sắp xếp câu', shuffle(ORDER).slice(0, 8).map(orderQuestion), grammar);
    $('#furi').onchange = e => { state.furigana = e.target.checked; save(); Kana.applySettings(); };
    $$('[data-say]').forEach(b => { b.onclick = () => speak(b.dataset.say); });
  }

  // ---------- kỹ năng: chia từ, số & giờ, đọc hiểu ----------
  const pick = list => list[Math.random() * list.length | 0];
  const typed = (answer, extra = {}) => ({ type: 'type', lang: 'ja', check: v => v.replace(/\s/g, '') === answer || Romaji.matches(answer, v), ...extra });

  function verbQuiz(form) {
    quiz('Chia động từ', shuffle(VERBS.filter(v => v.kana !== 'しぬ')).slice(0, 10).map(v => {
      const f = form === 'mix' ? pick(Object.keys(N5.FORMS)) : form, a = N5.conjugate(v.kana, v.group, f);
      return typed(a, { prompt: v.kana, sub: `${v.kanji} · ${v.mean} · nhóm ${v.group}`, hint: `Chia sang ${N5.FORMS[f]} (gõ romaji hoặc kana)`, say: a, label: `${v.kana} → ${a}` });
    }), skills);
  }
  function adjQuiz() {
    const pool = [...VOCAB['Tính từ い'].map(w => [w, 'i']), ...VOCAB['Tính từ な'].map(w => [w, 'na'])];
    quiz('Chia tính từ', shuffle(pool).slice(0, 10).map(([w, t]) => {
      const f = pick(Object.keys(N5.ADJ_FORMS)), a = N5.adjective(w.kana, t, f);
      return typed(a, { prompt: w.kana, sub: `${w.mean} · tính từ ${t === 'i' ? 'い' : 'な'}`, hint: `${N5.ADJ_FORMS[f]} (thể thường)`, say: a, label: `${w.kana} → ${a}` });
    }), skills);
  }
  function numberQuiz(kind, listen) {
    const rand = (a, b) => a + (Math.random() * (b - a + 1) | 0);
    const make = () => {
      if (kind === 'time') {
        const h = rand(1, 12), m = rand(0, 1) ? rand(0, 5) * 10 : rand(1, 59);
        return { show: `${h}:${String(m).padStart(2, '0')}`, kana: N5.time(h, m), digits: `${h}${String(m).padStart(2, '0')}` };
      }
      const n = [rand(1, 99), rand(100, 999), rand(1, 99) * 100, rand(1000, 9999), rand(1, 9) * 10000 + rand(0, 9) * 1000][rand(0, 4)];
      return { show: kind === 'yen' ? `¥${n}` : String(n), kana: kind === 'yen' ? N5.yen(n) : N5.number(n), digits: String(n) };
    };
    quiz(listen ? 'Nghe số' : 'Đọc số', Array.from({ length: 10 }, make).map(x => listen
      ? { type: 'type', audio: true, prompt: x.show, say: x.kana, hint: kind === 'time' ? 'Nghe rồi gõ giờ (vd 4:30)' : 'Nghe rồi gõ con số', placeholder: 'Nhập số', check: v => v.replace(/\D/g, '') === x.digits, label: `${x.show} = ${x.kana}` }
      : typed(x.kana, { prompt: x.show, say: x.kana, hint: 'Đọc bằng tiếng Nhật (romaji hoặc kana)', label: `${x.show} = ${x.kana}` })), skills);
  }

  function skills() {
    const numbers = [['num', 'Số đếm'], ['yen', 'Giá tiền'], ['time', 'Giờ phút']];
    render(`<h1>Kỹ năng N5</h1>
      <h2>Chia động từ (${VERBS.length} động từ)</h2>
      <div class="row">${Object.entries(N5.FORMS).map(([k, l]) => `<button data-verb="${k}">${l}</button>`).join('')}<button data-verb="mix" class="primary">Trộn</button></div>
      <details><summary>Quy tắc chia</summary><p>Nhóm 1: ます đổi đuôi sang hàng い; ない sang hàng あ (う→わ). Thể て: う・つ・る→って, む・ぶ・ぬ→んで, く→いて, ぐ→いで, す→して (ngoại lệ 行く→行って).<br>Nhóm 2: bỏ る rồi thêm ます／て／ない／た.<br>Nhóm 3: する→します・して・しない; くる→きます・きて・こない.</p></details>
      <h2>Chia tính từ</h2><div class="row"><button id="adj">Luyện tính từ い／な</button></div>
      <h2>Số, tiền, giờ</h2><div class="row">${numbers.map(([k, l]) => `<button data-num="${k}">Đọc: ${l}</button>`).join('')}</div>
      ${jaVoice() ? `<div class="row">${numbers.map(([k, l]) => `<button data-listen="${k}">Nghe: ${l}</button>`).join('')}</div>` : ''}
      <h2>Đọc hiểu</h2><div class="grid">${READING.map((r, i) => `<button class="tile" data-read="${i}"><b>${esc(r.title)}</b><span class="muted">${r.qs.length} câu hỏi</span></button>`).join('')}</div>`);
    $$('[data-verb]').forEach(b => { b.onclick = () => verbQuiz(b.dataset.verb); });
    $('#adj').onclick = adjQuiz;
    $$('[data-num]').forEach(b => { b.onclick = () => numberQuiz(b.dataset.num, false); });
    $$('[data-listen]').forEach(b => { b.onclick = () => numberQuiz(b.dataset.listen, true); });
    $$('[data-read]').forEach(b => { b.onclick = () => {
      const r = READING[b.dataset.read];
      quiz(r.title, r.qs.map(([ask, a, wrong]) => ({ type: 'choice', textOptions: true, prompt: ask, passage: ja(r.text), hint: 'Đọc đoạn văn rồi trả lời', answer: a, options: shuffle([a, ...wrong]), label: `${ask} → ${a}` })), skills);
    }; });
  }

  // ---------- thi thử ----------
  function exam() {
    if (state.exam) return runExam();
    const history = [...state.exams].reverse().slice(0, 10);
    render(`<h1>Thi thử JLPT N5</h1>
      <p class="muted">Đề tự soạn theo cấu trúc N5, không phải đề chính thức và ngắn hơn đề thật. Mỗi phần có đồng hồ riêng, nộp phần nào thì không quay lại được. Đáp án và giải thích hiện sau khi nộp toàn bài.</p>
      <p class="muted">Đỗ khi tổng ≥ 80/180, chữ–từ–ngữ pháp–đọc ≥ 38/120, nghe ≥ 19/60. Điểm ở đây quy đổi theo tỷ lệ câu đúng nên chỉ để tham khảo.</p>
      ${jaVoice() ? '' : '<p class="bad">Trình duyệt chưa có giọng tiếng Nhật: đề sẽ không có phần nghe và không xét đỗ/trượt.</p>'}
      <div class="grid">${Object.entries(N5.PLANS).map(([id, p]) => `<button class="tile" data-plan="${id}"><b>${p.name}</b><span class="muted">${p.minutes.slice(0, jaVoice() ? 3 : 2).reduce((a, b) => a + b)} phút</span></button>`).join('')}</div>
      ${history.length ? `<h2>Lịch sử thi</h2><table><tr><th>Ngày</th><th>Đề</th><th>Từ–ngữ pháp–đọc</th><th>Nghe</th><th>Kết quả</th></tr>${history.map(h =>
        `<tr><td>${esc(h.date)}</td><td>${esc(N5.PLANS[h.plan]?.name || h.plan)}</td><td>${esc(h.langScore)}/120</td><td>${h.listenScore == null ? '–' : `${esc(h.listenScore)}/60`}</td><td>${h.pass == null ? 'Không xét' : h.pass ? '<span class="ok">Đỗ</span>' : '<span class="bad">Trượt</span>'}</td></tr>`).join('')}</table>` : ''}`);
    $$('[data-plan]').forEach(b => { b.onclick = () => {
      const e = N5.buildExam(b.dataset.plan, !!jaVoice());
      state.exam = { ...e, part: 0, index: 0, answers: e.sections.map(() => ({})), plays: {}, deadline: null };
      save();
      runExam();
    }; });
  }

  // Bài thi được lưu nên tải lại trang hay chuyển mục vẫn làm tiếp được (đồng hồ vẫn chạy)
  function runExam() {
    const e = state.exam, sec = e.sections[e.part];
    if (!e.deadline) {
      render(`<div class="center"><h1>Phần ${e.part + 1}/${e.sections.length}</h1><h2 lang="ja">${esc(sec.name)}</h2><p>${sec.qs.length} câu · ${sec.minutes} phút</p>
        ${sec.listening ? '<p class="muted">Mỗi đoạn được nghe tối đa 2 lần.</p>' : ''}
        <div class="row"><button class="primary" id="go">Bắt đầu phần này</button><button id="quit">Huỷ bài thi</button></div></div>`);
      $('#go').onclick = () => { e.deadline = Date.now() + sec.minutes * 60000; save(); runExam(); };
      $('#quit').onclick = quit;
      return;
    }
    const j = e.index, x = sec.qs[j], given = e.answers[e.part];
    const count = Object.keys(given).length;
    render(`<div class="examhead"><b lang="ja">${esc(sec.name)}</b><span id="timer"></span></div>
      <div class="qnav">${sec.qs.map((_, n) => `<button data-go="${n}" class="${n === j ? 'cur' : ''} ${n in given ? 'filled' : ''}">${n + 1}</button>`).join('')}</div>
      <p class="muted">Câu ${j + 1} — ${esc(x.kind)}</p>
      ${x.passage ? `<div class="passage">${ja(x.passage)}</div>` : ''}
      ${x.audio ? `<p><button id="play" ${(e.plays[j] || 0) >= 2 ? 'disabled' : ''}>🔊 Nghe (còn ${2 - (e.plays[j] || 0)} lần)</button></p>` : ''}
      <p class="question">${ja(x.prompt)}</p>
      <div class="choices text one">${x.options.map((o, n) => `<button data-n="${n}" class="${given[j] === n ? 'sel' : ''}">${n + 1}. ${ja(o)}</button>`).join('')}</div>
      <div class="row"><button id="prev" ${j ? '' : 'disabled'}>← Câu trước</button><button id="next" ${j < sec.qs.length - 1 ? '' : 'disabled'}>Câu sau →</button>
        <button class="primary" id="submit">${e.part < e.sections.length - 1 ? 'Nộp phần này' : 'Nộp bài'} (${count}/${sec.qs.length})</button></div>
      <p class="center"><button class="mini" id="quit">Huỷ bài thi</button></p>`);
    const go = n => { if (n >= 0 && n < sec.qs.length) { window.speechSynthesis?.cancel(); e.index = n; save(); runExam(); } };
    const choose = n => { if (x.options[n] !== undefined) { given[j] = n; save(); const y = window.scrollY; runExam(); window.scrollTo(0, y); } };
    const submit = () => {
      e.part++; e.index = 0; e.plays = {}; e.deadline = null; save();
      if (e.part < e.sections.length) runExam(); else finishExam();
    };
    $$('[data-go]').forEach(b => { b.onclick = () => go(+b.dataset.go); });
    $$('.choices button').forEach(b => { b.onclick = () => choose(+b.dataset.n); });
    $('#prev').onclick = () => go(j - 1); $('#next').onclick = () => go(j + 1);
    $('#submit').onclick = () => { const left = sec.qs.length - Object.keys(given).length; if (!left || confirm(`Còn ${left} câu chưa trả lời. Vẫn nộp?`)) submit(); };
    $('#quit').onclick = quit;
    if ($('#play')) $('#play').onclick = () => { if (speak(x.audio)) { e.plays[j] = (e.plays[j] || 0) + 1; save(); const n = 2 - e.plays[j]; $('#play').textContent = `🔊 Nghe (còn ${n} lần)`; $('#play').disabled = !n; } };
    setKeys(ev => { if (/^[1-4]$/.test(ev.key)) choose(ev.key - 1); else if (ev.key === 'ArrowLeft') go(j - 1); else if (ev.key === 'ArrowRight') go(j + 1); });

    const tick = () => {
      const left = Math.max(0, Math.ceil((e.deadline - Date.now()) / 1000));
      if (!left) { clearInterval(timer); submit(); return; }
      const t = $('#timer');
      t.textContent = `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      t.classList.toggle('bad', left < 60);
    };
    const timer = setInterval(tick, 500);
    onLeave(() => clearInterval(timer));
    tick();
  }

  function quit() {
    if (!confirm('Huỷ bài thi đang làm?')) return;
    state.exam = null; save(); Kana.route();
  }

  function finishExam() {
    const e = state.exam, r = N5.score(e, e.answers);
    state.exams.push({ date: new Date().toLocaleDateString('vi-VN'), plan: e.plan, ...r });
    state.exams = state.exams.slice(-50);
    state.exam = null; save();
    Kana.leave();
    render(`<div class="center"><h1>Kết quả thi thử</h1>
        <div class="big latin ${r.pass === false ? 'bad' : 'ok'}">${r.pass == null ? `${r.langScore}/120` : `${r.total}/180`}</div>
        <p>${r.pass == null ? 'Không có phần nghe nên không xét đỗ/trượt' : r.pass ? '🎉 ĐỖ' : 'Chưa đỗ'}</p></div>
      <table><tr><th>Phần</th><th>Đúng</th><th>Điểm</th><th>Tối thiểu</th></tr>
        <tr><td>Chữ, từ, ngữ pháp, đọc</td><td>${r.lang}/${r.langMax}</td><td>${r.langScore}/120</td><td>38</td></tr>
        ${r.listenMax ? `<tr><td>Nghe</td><td>${r.listen}/${r.listenMax}</td><td>${r.listenScore}/60</td><td>19</td></tr>` : ''}</table>
      <h2>Xem lại</h2>${e.sections.map((s, i) => `<details><summary><span lang="ja">${esc(s.name)}</span></summary>${s.qs.map((x, j) => {
        const chosen = e.answers[i][j], good = x.options[chosen] === x.answer;
        return `<div class="review"><p class="${good ? 'ok' : 'bad'}">${good ? '✓' : '✗'} Câu ${j + 1} · ${esc(x.kind)}</p>
          ${x.passage ? `<div class="passage">${ja(x.passage)}</div>` : ''}<p>${ja(x.prompt)}</p>
          <p>Đáp án: <b>${ja(x.answer)}</b>${good ? '' : ` · Bạn chọn: ${chosen === undefined ? '(bỏ trống)' : ja(x.options[chosen])}`}</p>
          ${x.why ? `<p class="muted">${ja(x.why)}</p>` : ''}</div>`;
      }).join('')}</details>`).join('')}
      <div class="row"><button class="primary" id="done">Về trang thi thử</button></div>`);
    $('#done').onclick = exam;
  }

  // ---------- trang chủ, kana, tiến độ ----------
  function kana() { Kana.kanaHome(); }
  function home() {
    const due = [...words, ...kanjis, ...Kana.course.words].filter(x => isDue(x.id)).length;
    let streak = 0;
    const days = new Set(state.days);
    for (let d = days.has(today()) ? today() : today() - 1; days.has(d); d--) streak++;
    const learned = list => list.filter(x => state.srs[x.id]?.box >= 2).length;
    const next = Kana.course.next();
    const tiles = [
      ['course', '🧭 Lộ trình theo cấp độ', next === undefined ? 'Đã hoàn thành cả lộ trình' : `Học tiếp: ${Kana.course.nameOf(next)}`],
      ['kana', 'かな Bảng chữ cái', 'Hiragana, Katakana: học và luyện'],
      ['vocab', '📗 Từ vựng', `${words.length} từ theo chủ đề, ôn ngắt quãng`],
      ['grammar', '💬 Mẫu câu', 'Giải thích, ví dụ, điền trợ từ, xếp câu'],
      ['kanji', '漢 Kanji', `${kanjis.length} chữ kèm âm Hán Việt`],
      ['skills', '🎯 Kỹ năng', 'Chia từ, số & giờ, đọc hiểu'],
      ['exam', '📝 Thi thử N5', state.exam ? 'Có bài đang làm dở' : 'Tính giờ, chấm điểm, giải thích'],
    ];
    render(`<h1>Học tiếng Nhật N5</h1>
      <p>🔥 Chuỗi ngày học: <b>${streak}</b> · 🔁 Cần ôn hôm nay: <b>${due}</b> · Đã nhớ: <b>${learned(words)}</b>/${words.length} từ, <b>${learned(kanjis)}</b>/${kanjis.length} kanji</p>
      <p class="muted">Người mới: vào <a href="#course"><u>Lộ trình</u></a> và học từ Nhập môn. Các mục còn lại dùng để ôn thêm.</p>
      <div class="grid">${tiles.map(([h, t, d]) => `<a class="tile" href="#${h}"><b>${t}</b>${d}</a>`).join('')}</div>`);
  }

  const kanaProgress = routes.progress;
  function progress() {
    kanaProgress();
    const box = document.createElement('div');
    box.innerHTML = `<h2>Sao lưu tiến độ</h2><p class="muted">Tiến độ được lưu theo tài khoản của bạn. Xuất file nếu muốn giữ một bản sao.</p>
      <div class="row"><button id="export">Xuất file</button><label class="btn">Nhập file<input type="file" id="import" accept="application/json" hidden></label></div>`;
    Kana.app.append(box);
    $('#export').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
      a.download = 'kana-tien-do.json';
      a.click();
      URL.revokeObjectURL(a.href);
    };
    $('#import').onchange = async ev => {
      try {
        const data = JSON.parse(await ev.target.files[0].text());
        if (!data || typeof data.stats !== 'object' || typeof data.done !== 'object') throw new Error('sai định dạng');
        if (!confirm('Ghi đè tiến độ hiện tại bằng file này?')) return;
        Object.assign(state, Kana.clean(data), { exam: null }); save(); Kana.applySettings(); Kana.route();
      } catch { alert('File không đúng định dạng.'); }
    };
  }

  Object.assign(routes, { home, kana, vocab, grammar, kanji, skills, exam, progress });
  Kana.grade = grade;
  Kana.review = review;
  Kana.isDue = isDue;
  Kana.touch = () => { const d = today(); if (!state.days.includes(d)) { state.days = [...state.days.slice(-365), d]; save(); } };
})();
