// Phần logic thuần (không đụng DOM) để test được bằng node.
const N5 = (() => {
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ruby = s => s.replace(/([一-龯々]+)\[([^\]]+)\]/g, '<ruby>$1<rt>$2</rt></ruby>');
  const reading = s => s.replace(/([一-龯々]+)\[([^\]]+)\]/g, '$2');

  // ----- chia động từ / tính từ -----
  const U = 'うくぐすつぬぶむる', I = 'いきぎしちにびみり', A = 'わかがさたなばまら';
  const TE = { う:'って', つ:'って', る:'って', む:'んで', ぶ:'んで', ぬ:'んで', く:'いて', ぐ:'いで', す:'して' };
  const FORMS = { masu:'Thể ます (lịch sự)', te:'Thể て', ta:'Thể た (quá khứ)', nai:'Thể ない (phủ định)' };
  function conjugate(verb, group, form) {
    const ta = te => te.replace(/て$/, 'た').replace(/で$/, 'だ');
    if (form === 'ta') return ta(conjugate(verb, group, 'te'));
    if (group === 3) {
      const kuru = verb === 'くる';
      const stem = kuru ? '' : verb.slice(0, -2);
      return stem + (kuru ? { masu:'きます', te:'きて', nai:'こない' } : { masu:'します', te:'して', nai:'しない' })[form];
    }
    const stem = verb.slice(0, -1), end = verb.slice(-1);
    if (group === 2) return stem + { masu:'ます', te:'て', nai:'ない' }[form];
    const n = U.indexOf(end);
    if (form === 'masu') return stem + I[n] + 'ます';
    if (form === 'nai') return verb === 'ある' ? 'ない' : stem + A[n] + 'ない';
    return verb === 'いく' ? 'いって' : stem + TE[end];
  }
  const ADJ_FORMS = { neg:'Phủ định', past:'Quá khứ', pastneg:'Quá khứ phủ định', te:'Thể nối (て／で)' };
  function adjective(word, type, form) {
    if (type === 'na') return word + { neg:'じゃない', past:'だった', pastneg:'じゃなかった', te:'で' }[form];
    const stem = word === 'いい' ? 'よ' : word.slice(0, -1);
    return stem + { neg:'くない', past:'かった', pastneg:'くなかった', te:'くて' }[form];
  }

  // ----- số, giờ, tiền -----
  const D = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  const HUNDRED = { 1:'ひゃく', 3:'さんびゃく', 6:'ろっぴゃく', 8:'はっぴゃく' };
  const THOUSAND = { 1:'せん', 3:'さんぜん', 8:'はっせん' };
  function number(n) {
    if (n === 0) return 'ゼロ';
    let out = '';
    const man = Math.floor(n / 10000), sen = Math.floor(n / 1000) % 10, hyaku = Math.floor(n / 100) % 10, ju = Math.floor(n / 10) % 10, one = n % 10;
    if (man) out += number(man) + 'まん';
    if (sen) out += THOUSAND[sen] || D[sen] + 'せん';
    if (hyaku) out += HUNDRED[hyaku] || D[hyaku] + 'ひゃく';
    if (ju) out += (ju > 1 ? D[ju] : '') + 'じゅう';
    return out + D[one];
  }
  const yen = n => (n % 10 === 4 ? number(n).slice(0, -2) + 'よ' : number(n)) + 'えん';
  const HOUR = ['', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ'];
  const MIN = ['', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん'];
  function time(h, m) {
    let out = HOUR[h];
    const t = Math.floor(m / 10), o = m % 10;
    if (o) out += (t ? (t > 1 ? D[t] : '') + 'じゅう' : '') + MIN[o];
    else if (t) out += (t > 1 ? D[t] : '') + 'じゅっぷん';
    return out;
  }

  // ----- đề thi thử -----
  const kanjiWords = () => Object.values(KANJI).flat().filter(k => /[一-龯]/.test(k.word));
  const similarity = (a, b) => [...new Set(a)].filter(c => b.includes(c)).length * 2 - Math.abs(a.length - b.length) + Math.random();
  const near = (answer, pool) => [...new Set(pool)].filter(x => x !== answer)
    .map(x => [similarity(answer, x), x]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
  const q = (kind, prompt, answer, wrong, extra = {}) => ({ kind, prompt, answer, options: shuffle([answer, ...wrong]), ...extra });

  // Đáp án nhiễu cho câu đọc kanji: biến âm gần giống (đục âm, trường âm), giữ nguyên phần kana đuôi
  const PAIRS = ['かが','きぎ','くぐ','けげ','こご','さざ','しじ','すず','せぜ','そぞ','ただ','ちぢ','つづ','てで','とど','はば','ひび','ふぶ','へべ','ほぼ'];
  function misreadings({ word, read }) {
    const tail = word.match(/[ぁ-ゖ]*$/)[0], stem = read.slice(0, read.length - tail.length), out = new Set();
    [...stem].forEach((c, i) => {
      const put = (x, len = 1) => out.add(stem.slice(0, i) + x + stem.slice(i + len) + tail);
      const pair = PAIRS.find(p => p.includes(c));
      if (pair) put(pair.replace(c, ''));
      if ('こそとのほもよろごぞどぼょ'.includes(c)) stem[i + 1] === 'う' ? put(c, 2) : put(c + 'う');
      if ('ゅ'.includes(c)) stem[i + 1] === 'う' ? put(c, 2) : put(c + 'う');
      if (c === 'え') put('い');
      if (c === 'い' && i) put('え');
    });
    out.delete(read);
    return [...out];
  }
  function readingDistractors(w, pool) {
    const own = shuffle(misreadings(w)).slice(0, 3);
    return [...own, ...near(w.read, pool).filter(x => !own.includes(x))].slice(0, 3);
  }

  const PLANS = {
    full:  { name:'Đề đầy đủ', reading:7, write:5, context:8, para:4, fill:12, order:4, passages:3, listen:12, minutes:[20, 40, 20] },
    quick: { name:'Đề rút gọn', reading:3, write:2, context:4, para:1, fill:5, order:2, passages:1, listen:6, minutes:[8, 15, 10] },
  };

  function buildExam(planId, withListening) {
    const p = PLANS[planId], words = kanjiWords();
    const unique = [...new Map(words.map(w => [w.word, w])).values()].filter(w => w.word !== w.read);
    const picked = shuffle(unique);
    const vocab = [
      ...picked.slice(0, p.reading).map(w => q('Cách đọc kanji', `【${w.word}】 đọc là gì?`, w.read, readingDistractors(w, unique.map(x => x.read)), { why:`${w.word} (${w.read}): ${w.wmean}` })),
      ...picked.slice(p.reading, p.reading + p.write).map(w => q('Cách viết kanji', `【${w.read}】 (${w.wmean}) viết thế nào?`, w.word, near(w.word, unique.map(x => x.word)), { why:`${w.word} đọc là ${w.read}` })),
      ...shuffle(CONTEXT).slice(0, p.context).map(([s, a, wrong, vi]) => q('Chọn từ theo ngữ cảnh', s, a, wrong, { why:vi })),
      ...shuffle(PARAPHRASE).slice(0, p.para).map(([s, a, wrong]) => q('Câu đồng nghĩa', s, a, wrong, { why:'' })),
    ];
    const grammar = [
      ...shuffle(FILL).slice(0, p.fill).map(([s, a, wrong, why]) => q('Ngữ pháp', s, a, wrong, { why })),
      ...shuffle(ORDER).slice(0, p.order).map(([head, parts, tail, vi]) => {
        const star = 2;
        const blanks = parts.map((_, i) => i === star ? '＿★＿' : '＿＿').join('　');
        return q('Chọn cụm đứng ở vị trí ★', `${head}　${blanks}　${tail}`, parts[star], parts.filter((_, i) => i !== star), { why:`${head}${parts.join('')}${tail} — ${vi}` });
      }),
      ...shuffle(READING).slice(0, p.passages).flatMap(r => r.qs.map(([ask, a, wrong]) => q('Đọc hiểu', ask, a, wrong, { passage:r.text, why:'' }))),
    ];
    const sections = [
      { name:'文字・語彙 (Chữ & từ vựng)', minutes:p.minutes[0], qs:vocab },
      { name:'文法・読解 (Ngữ pháp & đọc hiểu)', minutes:p.minutes[1], qs:grammar },
    ];
    if (withListening) sections.push({ name:'聴解 (Nghe hiểu)', minutes:p.minutes[2], listening:true,
      qs: shuffle(LISTENING).slice(0, p.listen).map(([script, ask, a, wrong]) => q('Nghe hiểu', ask, a, wrong, { audio:script, why:script })) });
    return { plan:planId, sections };
  }

  // Quy đổi tuyến tính sang thang JLPT (kỳ thi thật dùng phương pháp khác nên chỉ để tham khảo)
  function score(exam, answers) {
    let lang = 0, langMax = 0, listen = 0, listenMax = 0;
    exam.sections.forEach((s, i) => s.qs.forEach((x, j) => {
      const good = x.options[answers[i]?.[j]] === x.answer;
      if (s.listening) { listenMax++; if (good) listen++; } else { langMax++; if (good) lang++; }
    }));
    const langScore = Math.round(lang / langMax * 120);
    if (!listenMax) return { lang, langMax, listen, listenMax, langScore, listenScore:null, total:null, pass:null };
    const listenScore = Math.round(listen / listenMax * 60), total = langScore + listenScore;
    return { lang, langMax, listen, listenMax, langScore, listenScore, total, pass: total >= 80 && langScore >= 38 && listenScore >= 19 };
  }

  return { misreadings, shuffle, ruby, reading, FORMS, ADJ_FORMS, conjugate, adjective, number, yen, time, PLANS, buildExam, score };
})();
