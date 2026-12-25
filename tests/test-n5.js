const fs = require('fs'), vm = require('vm'), assert = require('assert');
const dir = __dirname + '/../public/';
const src = ['data.js', 'romaji.js', 'n5-data.js', 'n5-grammar.js', 'n5-logic.js'].map(f => fs.readFileSync(dir + f, 'utf8')).join('\n')
  + ';({VOCAB, VERBS, KANJI, GRAMMAR, FILL, ORDER, CONTEXT, PARAPHRASE, READING, LISTENING, N5, Romaji})';
const d = vm.runInNewContext(src);
const { N5 } = d;
const eq = (a, b) => assert.strictEqual(a, b);

const conj = (v, g) => ['masu', 'te', 'ta', 'nai'].map(f => N5.conjugate(v, g, f)).join(' ');
eq(conj('かう', 1), 'かいます かって かった かわない');
eq(conj('かく', 1), 'かきます かいて かいた かかない');
eq(conj('いく', 1), 'いきます いって いった いかない');
eq(conj('およぐ', 1), 'およぎます およいで およいだ およがない');
eq(conj('よむ', 1), 'よみます よんで よんだ よまない');
eq(conj('はなす', 1), 'はなします はなして はなした はなさない');
eq(conj('かえる', 1), 'かえります かえって かえった かえらない');
eq(conj('ある', 1), 'あります あって あった ない');
eq(conj('たべる', 2), 'たべます たべて たべた たべない');
eq(conj('べんきょうする', 3), 'べんきょうします べんきょうして べんきょうした べんきょうしない');
eq(conj('くる', 3), 'きます きて きた こない');
eq(N5.adjective('いい', 'i', 'past'), 'よかった');
eq(N5.adjective('たかい', 'i', 'pastneg'), 'たかくなかった');
eq(N5.adjective('しずか', 'na', 'neg'), 'しずかじゃない');

eq(N5.number(300), 'さんびゃく'); eq(N5.number(8600), 'はっせんろっぴゃく'); eq(N5.number(10000), 'いちまん');
eq(N5.number(47), 'よんじゅうなな'); eq(N5.number(1000), 'せん'); eq(N5.yen(1004), 'せんよえん');
eq(N5.time(4, 30), 'よじさんじゅっぷん'); eq(N5.time(9, 1), 'くじいっぷん'); eq(N5.time(7, 0), 'しちじ'); eq(N5.time(1, 24), 'いちじにじゅうよんぷん');

for (const list of Object.values(d.VOCAB)) for (const w of list) assert(w.kana && w.mean && /^[ぁ-ゖァ-ヶー]+$/.test(w.kana), JSON.stringify(w));
for (const list of Object.values(d.KANJI)) for (const k of list) assert(k.c.length === 1 && k.hv && k.word && k.read && k.wmean, JSON.stringify(k));
const four = (a, wrong, ctx) => assert.strictEqual(new Set([a, ...wrong].map(N5.reading)).size, 4, ctx);
d.FILL.forEach(([s, a, w]) => { assert(s.includes('＿'), s); four(a, w, s); });
d.CONTEXT.forEach(([s, a, w]) => { assert(s.includes('＿'), s); four(a, w, s); });
d.PARAPHRASE.forEach(([s, a, w]) => four(a, w, s));
d.ORDER.forEach(([, parts]) => eq(new Set(parts).size, 4));
d.READING.forEach(r => r.qs.forEach(([ask, a, w]) => four(a, w, ask)));
d.LISTENING.forEach(([s, , a, w]) => four(a, w, s));

for (let i = 0; i < 200; i++) for (const plan of ['full', 'quick']) {
  const e = N5.buildExam(plan, true);
  eq(e.sections.length, 3);
  for (const s of e.sections) for (const q of s.qs) {
    assert.strictEqual(new Set(q.options.map(N5.reading)).size, 4, q.prompt + ' ' + q.options);
    assert(q.options.includes(q.answer), q.prompt);
  }
  const right = e.sections.map(s => Object.fromEntries(s.qs.map((q, j) => [j, q.options.indexOf(q.answer)])));
  const top = N5.score(e, right);
  eq(top.total, 180); eq(top.pass, true);
  eq(N5.score(e, e.sections.map(() => ({}))).pass, false);
}
eq(N5.score(N5.buildExam('quick', false), [{}, {}]).pass, null);
const count = o => Object.values(o).flat().length;
console.log(`OK: ${count(d.VOCAB)} từ, ${count(d.KANJI)} kanji, ${d.GRAMMAR.reduce((n, g) => n + g[1].length, 0)} mẫu câu; đề đầy đủ ${N5.buildExam('full', true).sections.map(s => s.qs.length).join('+')} câu`);
for (const w of ['帰る:かえる', '学校:がっこう', '先生:せんせい']) { const [word, read] = w.split(':'); console.log(word, N5.misreadings({ word, read }).join(' ')); }
