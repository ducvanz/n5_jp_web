// Lộ trình theo cấp độ: 25 bài, mỗi bài gồm từ vựng, ngữ pháp, nghe, sách và kiểm tra.
(() => {
  const { state, save, esc, shuffle, $, $$, render, quiz, options, chips, bindChips, speak, jaVoice, routes, flashcards, review, onLeave } = Kana;
  const { ruby, reading } = N5;
  const media = typeof MEDIA === 'undefined' ? null : MEDIA;
  const ja = s => `<span lang="ja">${ruby(esc(s))}</span>`;
  const PASS = 80;

  const lessons = Object.fromEntries(COURSE.map(l => [l.lesson, {
    ...l,
    words: l.vocab.map(([kana, kanji, mean]) => ({ kana, kanji, mean, id: `m:${l.lesson}:${kana}:${mean}` })),
  }]));
  const allWords = Object.values(lessons).flatMap(l => l.words);
  const done = n => !!state.done[`course:${n}`];
  const nextLesson = () => COURSE_MAP.LEVELS.flatMap(l => l.lessons).find(n => !done(n));
  const titleOf = n => n === 0 ? 'Phát âm & bảng chữ' : lessons[n].title;
  const nameOf = n => n === 0 ? 'Bài mở đầu' : `Bài ${n}`;
  const shown = w => w.kanji || w.kana;
  const card = w => ({ front: shown(w), back: w.mean, sub: w.kanji ? w.kana : '', say: w.kana });

  // ---------- danh sách cấp độ ----------
  function course() {
    const next = nextLesson(), due = allWords.filter(w => Kana.isDue(w.id));
    const total = COURSE.length + 1, count = [0, ...COURSE.map(l => l.lesson)].filter(done).length;
    render(`<h1>Lộ trình cho người mới</h1>
      <p class="muted">Học lần lượt từ Nhập môn đến Cấp 4. Mỗi bài: từ vựng → ngữ pháp → nghe → đọc sách → kiểm tra (đạt ${PASS}% là hoàn thành). Bạn vẫn mở được bài bất kỳ.</p>
      <div class="bar"><i style="width:${count / total * 100}%"></i></div><p class="muted">Đã hoàn thành ${count}/${total} bài</p>
      <div class="row">${next === undefined ? '<span class="ok">Bạn đã hoàn thành cả lộ trình 🎉</span>' : `<a class="btn primary" href="#lesson-${next}">Học tiếp: ${nameOf(next)}</a>`}
        <button id="due" ${due.length ? '' : 'disabled'}>🔁 Ôn từ hôm nay (${due.length})</button></div>
      ${COURSE_MAP.LEVELS.map(lv => `<h2>${esc(lv.name)} <small class="muted">${lv.lessons.filter(done).length}/${lv.lessons.length}</small></h2>
        <p class="muted">${esc(lv.desc)}</p>
        <div class="grid">${lv.lessons.map(n => `<a class="tile ${done(n) ? 'done' : ''} ${n === next ? 'next' : ''}" href="#lesson-${n}"><b>${done(n) ? '✅ ' : ''}${nameOf(n)}</b><span>${esc(titleOf(n))}</span></a>`).join('')}</div>`).join('')}`);
    $('#due').onclick = () => review('Ôn từ hôm nay', shuffle(due).slice(0, 30), course);
  }

  // ---------- một bài học ----------
  const opts = { tab: 'vocab', book: '0', rate: '1' };
  let current = null;

  function lesson(n) {
    if (current !== n) { current = n; opts.tab = n === 0 ? 'intro' : 'vocab'; opts.book = '0'; }
    const l = lessons[n];
    const tabs = n === 0 ? [['intro', 'Bắt đầu'], ['listen', 'Nghe'], ['book', 'Sách']]
      : [['vocab', 'Từ vựng'], ['grammar', 'Ngữ pháp'], ['listen', 'Nghe'], ['book', 'Sách'], ['test', 'Kiểm tra']];
    const body = { intro, vocab, grammar, listen, book, test }[opts.tab];
    const nums = COURSE_MAP.LEVELS.flatMap(lv => lv.lessons), at = nums.indexOf(n);
    render(`<p><a href="#course">← Lộ trình</a></p>
      <h1>${done(n) ? '✅ ' : ''}${nameOf(n)}: ${esc(titleOf(n))}</h1>
      <div class="tabs">${chips('tab', tabs, opts.tab)}</div>
      <div id="body"></div>
      <div class="row">${at > 0 ? `<a class="btn" href="#lesson-${nums[at - 1]}">← ${nameOf(nums[at - 1])}</a>` : ''}${at < nums.length - 1 ? `<a class="btn" href="#lesson-${nums[at + 1]}">${nameOf(nums[at + 1])} →</a>` : ''}</div>`);
    bindChips(opts, () => lesson(n));
    body(n, l, $('#body'));
  }

  function intro(n, l, box) {
    box.innerHTML = `<ol>
      <li>Nghe phần phát âm ở tab <b>Nghe</b>, vừa nghe vừa xem tab <b>Sách</b>.</li>
      <li>Học <a href="#learn">bảng Hiragana</a>, rồi đổi sang Katakana ở góc trên.</li>
      <li>Luyện <a href="#words">đọc từ ghép</a> cho quen mặt chữ.</li>
      <li>Đọc trôi chảy rồi thì đánh dấu hoàn thành và sang Bài 1.</li></ol>
      <div class="row"><button class="primary" id="mark">${done(0) ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}</button></div>`;
    $('#mark').onclick = () => { state.done['course:0'] = !done(0); save(); lesson(0); };
  }

  function vocab(n, l, box) {
    box.innerHTML = `<div class="row"><button class="primary" id="cards">Lật thẻ</button><button id="self">Tự chấm (ôn ngắt quãng)</button>
        <button id="mean">Nhật → Việt</button><button id="type">Gõ cách đọc</button></div>
      <table><tr><th>Từ</th><th>Cách đọc</th><th>Nghĩa</th><th></th></tr>${l.words.map(w => `<tr><td lang="ja">${esc(shown(w))}</td><td lang="ja">${esc(w.kana)}</td><td>${esc(w.mean)}</td>
        <td>${jaVoice() ? `<button class="mini" data-say="${esc(w.kana)}" aria-label="Nghe">🔊</button>` : ''}</td></tr>`).join('')}</table>`;
    const back = () => lesson(n);
    $('#cards').onclick = () => flashcards(`Từ vựng bài ${n}`, l.words.map(card), back, 'Xong ✓');
    $('#self').onclick = () => review(`Từ vựng bài ${n}`, shuffle(l.words), back);
    $('#mean').onclick = () => quiz(`Bài ${n}: nghĩa`, shuffle(l.words).slice(0, 20).map(w => meaning(w, l)), back);
    $('#type').onclick = () => quiz(`Bài ${n}: cách đọc`, shuffle(l.words).slice(0, 20).map(w => ({ type: 'type', prompt: shown(w), sub: w.mean, hint: 'Gõ cách đọc bằng romaji hoặc kana', say: w.kana, srs: w.id, label: `${shown(w)} (${w.kana}) = ${w.mean}`, check: v => v.replace(/\s/g, '') === w.kana || Romaji.matches(w.kana, v) })), back);
    $$('[data-say]').forEach(b => { b.onclick = () => speak(b.dataset.say); });
  }

  const meaning = (w, l) => ({
    kind: 'meaning', type: 'choice', textOptions: true, prompt: shown(w), hint: 'Chọn nghĩa đúng', say: w.kana, srs: w.id, answer: w.mean,
    options: options(w.mean, l.words.map(x => x.mean), allWords.map(x => x.mean)),
    label: `${shown(w)}${w.kanji ? ` (${w.kana})` : ''} = ${w.mean}`,
  });
  const fill = ([s, a, wrong, why], l) => ({
    item: l && `f:${l.lesson}:${l.fill.findIndex(f => f[0] === s)}`, kind: 'grammar', type: 'choice', textOptions: true, lang: 'ja', prompt: reading(s), promptHtml: ja(s), hint: 'Điền vào chỗ trống', answer: reading(a),
    options: shuffle([a, ...wrong].map(reading)), say: reading(s.replace('＿', a)), label: `${reading(s.replace('＿', a))} — ${why}`,
  });

  function grammar(n, l, box) {
    box.innerHTML = `<p><label><input type="checkbox" id="furi" ${state.furigana ? 'checked' : ''}> Hiện furigana</label></p>
      ${l.grammar.map(([pattern, mean, note, examples], i) => `<details ${i ? '' : 'open'}><summary><b lang="ja">${ja(pattern)}</b> — ${esc(mean)}</summary><p class="muted">${ja(note)}</p>
        ${examples.map(([s, vi]) => `<p>${ja(s)} ${jaVoice() ? `<button class="mini" data-say="${esc(reading(s))}">🔊</button>` : ''}<br><span class="muted">${esc(vi)}</span></p>`).join('')}</details>`).join('')}
      <div class="row"><button class="primary" id="fill">Luyện điền chỗ trống</button></div>`;
    $('#furi').onchange = e => { state.furigana = e.target.checked; save(); Kana.applySettings(); };
    $('#fill').onclick = () => quiz(`Bài ${n}: ngữ pháp`, shuffle(l.fill).map(f => fill(f, l)), () => lesson(n));
    $$('[data-say]').forEach(b => { b.onclick = () => speak(b.dataset.say); });
  }

  const player = (label, src) => `<div class="track"><span>${esc(label)}</span><audio controls preload="none" src="media/${esc(src)}"></audio></div>`;

  function listen(n, l, box) {
    if (!media) { box.innerHTML = missing(); return; }
    const main = media.lessons[n] || [];
    const tasks = n === 0 ? [] : COURSE_MAP.choukai(n).map(({ cd, track }) => [cd, track, media.choukai.find(c => c[0] === cd && c[1] === track)?.[2]]).filter(t => t[2]);
    box.innerHTML = `<h2>Tốc độ</h2>${chips('rate', [['0.75', 'Chậm 0.75×'], ['1', 'Bình thường']], opts.rate)}
      ${tasks.length ? `<h2>Nghe hiểu</h2><p class="muted">Làm bài theo mục “Đề nghe hiểu” ở tab Sách, sau đó đối chiếu “Lời thoại nghe”.</p>${tasks.map(([cd, track, src], i) => player(`Câu ${i + 1} (CD${cd}-${track})`, src)).join('')}` : ''}
      <h2>${n === 0 ? 'Phát âm' : 'Theo sách chính'}</h2>${main.map(([label, src]) => player(label, src)).join('')}`;
    const players = [...box.querySelectorAll('audio')];
    const applyRate = () => players.forEach(a => { a.defaultPlaybackRate = a.playbackRate = +opts.rate; });
    applyRate();
    box.querySelectorAll('.chips button').forEach(b => { b.onclick = () => {
      opts.rate = b.dataset.v;
      box.querySelectorAll('.chips button').forEach(x => x.classList.toggle('on', x === b));
      applyRate();
    }; });
    // chỉ phát một file mỗi lúc, và dừng khi rời màn hình
    players.forEach(a => { a.onplay = () => players.forEach(o => { if (o !== a) o.pause(); }); });
    onLeave(() => players.forEach(a => a.pause()));
  }

  const missing = () => '<p class="bad">Chưa có file nghe và trang sách. Chạy <code>tools/build-media.sh</code> rồi tải lại trang.</p>';

  function book(n, l, box) {
    if (!media) { box.innerHTML = missing(); return; }
    const parts = COURSE_MAP.pages(n);
    const [key, label, list] = parts[+opts.book] || parts[0];
    box.innerHTML = `${chips('book', parts.map(([, name], i) => [String(i), name]), opts.book)}
      <p class="muted">Bấm vào trang để mở ảnh cỡ lớn.</p>
      ${list.filter(p => p <= media.books[key]).map(p => { const src = `media/pages/${key}/${String(p).padStart(3, '0')}.jpg`; return `<a class="page" href="${src}" target="_blank" rel="noopener"><img loading="lazy" src="${src}" alt="${esc(label)} – trang ${p}"></a>`; }).join('')}`;
    box.querySelectorAll('.chips button').forEach(b => { b.onclick = () => { opts.book = b.dataset.v; lesson(n); }; });
  }

  function test(n, l, box) {
    box.innerHTML = `<div class="center"><p>15 câu: từ vựng và ngữ pháp của bài ${n}. Đúng từ ${PASS}% là hoàn thành.</p>
      <button class="primary" id="go">Bắt đầu kiểm tra</button></div>`;
    $('#go').onclick = () => quiz(`Kiểm tra bài ${n}`, shuffle([
      ...shuffle(l.words).slice(0, 9).map(w => meaning(w, l)),
      ...shuffle(l.fill).slice(0, 6).map(f => fill(f, l)),
    ]), pct => {
      if (pct >= PASS) { state.done[`course:${n}`] = true; save(); }
      const next = n < 25 ? n + 1 : null;
      render(`<div class="center"><h1>${pct >= PASS ? 'Hoàn thành bài 🎉' : `Chưa đạt ${PASS}%`}</h1><p>Bài ${n}: ${pct}%</p>
        <div class="row"><button id="again">Về bài ${n}</button>${pct >= PASS && next ? `<a class="btn primary" href="#lesson-${next}">Sang bài ${next}</a>` : '<a class="btn" href="#course">Lộ trình</a>'}</div></div>`);
      $('#again').onclick = () => lesson(n);
    });
  }

  routes.course = course;
  for (const n of [0, ...COURSE.map(l => l.lesson)]) routes[`lesson-${n}`] = () => lesson(n);
  Kana.course = { words: allWords, allWords, lessons, meaning, fill, next: nextLesson, nameOf };
})();
