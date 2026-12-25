const fs = require('fs'), vm = require('vm'), assert = require('assert');
const dir = __dirname + '/../public/';
const src = ['course-data.js', 'course-map.js', 'n5-logic.js'].map(f => fs.readFileSync(dir + f, 'utf8')).join('\n') + ';({COURSE, COURSE_MAP, N5})';
const { COURSE, COURSE_MAP, N5 } = vm.runInNewContext(src);
const mediaFile = __dirname + '/../media/manifest.js';
const media = fs.existsSync(mediaFile) ? vm.runInNewContext(fs.readFileSync(mediaFile, 'utf8') + ';MEDIA') : null;

assert.strictEqual(COURSE.map(l => l.lesson).join(), Array.from({ length: 25 }, (_, i) => i + 1).join());
const ja = (s, ctx) => assert(!/[一-龯]/.test(s.replace(/[一-龯々]+\[[ぁ-ゖァ-ヶー]+\]/g, '')), `thiếu furigana (${ctx}): ${s}`);
for (const l of COURSE) {
  const at = `bài ${l.lesson}`, seen = new Set();
  assert(l.title && l.vocab.length >= 15 && l.grammar.length >= 2 && l.fill.length >= 6, `${at} thiếu dữ liệu`);
  for (const [kana, , mean] of l.vocab) {
    assert(/^[ぁ-ゖァ-ヶー]+$/.test(kana) && mean, `${at}: ${kana} ${mean}`);
    assert(!seen.has(kana + mean), `${at} trùng từ: ${kana}`);
    seen.add(kana + mean);
  }
  for (const [pattern, mean, note, examples] of l.grammar) {
    assert(pattern && mean && note && examples.length, `${at}: ${pattern}`);
    examples.forEach(([s]) => ja(s, at));
  }
  for (const [s, a, wrong, why] of l.fill) {
    assert.strictEqual(s.split('＿').length, 2, `${at}: ${s}`);
    assert(why && new Set([a, ...wrong].map(N5.reading)).size === 4, `${at}: ${s}`);
    ja(s, at); [a, ...wrong].forEach(x => ja(x, at));
  }
}
const lessons = COURSE_MAP.LEVELS.flatMap(l => l.lessons);
assert.strictEqual(new Set(lessons).size, 26);
const tracks = COURSE.flatMap(l => COURSE_MAP.choukai(l.lesson).map(t => `${t.cd}-${t.track}`));
assert.strictEqual(new Set(tracks).size, 100);
if (media) {
  for (const n of lessons) {
    assert(media.lessons[n]?.length, `bài ${n} không có audio`);
    for (const [, , pages] of COURSE_MAP.pages(n).map(([k, label, p]) => [k, label, p.map(x => [k, x])]))
      for (const [k, x] of pages) assert(fs.existsSync(`${__dirname}/../media/pages/${k}/${String(x).padStart(3, '0')}.jpg`), `thiếu trang ${k} ${x}`);
    if (n) for (const { cd, track } of COURSE_MAP.choukai(n)) assert(media.choukai.some(c => c[0] === cd && c[1] === track), `thiếu CD${cd}-${track}`);
  }
  for (const [, rel] of [...Object.values(media.lessons).flat(), ...media.choukai.map(c => [c[1], c[2]])])
    assert(fs.statSync(`${__dirname}/../media/${rel}`).size > 1000, `file rỗng: ${rel}`);
}
console.log(`OK: ${COURSE.length} bài, ${COURSE.reduce((n, l) => n + l.vocab.length, 0)} từ, ${COURSE.reduce((n, l) => n + l.grammar.length, 0)} điểm ngữ pháp${media ? ', media đầy đủ' : ' (không có media, bỏ qua kiểm tra file)'}`);
