const fs = require('fs'), vm = require('vm'), assert = require('assert');
const dir = __dirname + '/../public/';
const src = fs.readFileSync(dir + 'data.js', 'utf8') + fs.readFileSync(dir + 'romaji.js', 'utf8') + ';({ROWS, WORDS, SIMILAR, Romaji})';
const { ROWS, WORDS, SIMILAR, Romaji } = vm.runInNewContext(src);
let n = 0;
const ok = (kana, input, extra) => { n++; assert(Romaji.matches(kana, input, extra), `phải đúng: ${kana} = ${input}`); };
const no = (kana, input) => { n++; assert(!Romaji.matches(kana, input), `phải sai: ${kana} != ${input}`); };

for (const r of ROWS) for (const [k, v] of r.chars) { ok(k, v); ok(Romaji.toKata(k), v); }
for (const [script, levels] of Object.entries(WORDS))
  for (const list of Object.values(levels))
    for (const [kana, romaji, , extra] of list) {
      ok(kana, romaji, extra);
      const re = script === 'hira' ? /^[ぁ-ゖ]+$/ : /^[ァ-ヶー]+$/;
      assert(re.test(kana), `sai bảng chữ: ${kana}`);
    }

ok('し', 'si'); ok('つ', 'TU'); ok('しゃしん', 'syasin'); ok('がっこう', 'gakkō'); ok('まっちゃ', 'maccha');
ok('コーヒー', 'kōhī'); ok('コーヒー', 'ko-hi-'); ok('こんにちは', 'konnichiha'); ok('ほん', 'honn');
no('し', 'su'); no('きって', 'kite'); no('コーヒー', 'kohi'); no('おばさん', 'obaasan'); no('あ', '');

const all = new Set(ROWS.flatMap(r => r.chars.map(c => c[0])));
for (const [script, groups] of Object.entries(SIMILAR))
  for (const g of groups) for (const c of g) assert(all.has(Romaji.toHira(c)), `thiếu chữ: ${c}`);
console.log(`OK: ${n} phép kiểm tra romaji đều đạt`);
