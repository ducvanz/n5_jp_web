// So khớp romaji người dùng nhập với chuỗi kana, chấp nhận Hepburn và Kunrei.
const Romaji = (() => {
  const toKata = s => [...s].map(c => (c >= 'ぁ' && c <= 'ゖ') ? String.fromCharCode(c.charCodeAt(0) + 0x60) : c).join('');
  const toHira = s => [...s].map(c => (c >= 'ァ' && c <= 'ヶ') ? String.fromCharCode(c.charCodeAt(0) - 0x60) : c).join('');

  const ALT = {
    'し':['si'], 'ち':['ti'], 'つ':['tu'], 'ふ':['hu'], 'じ':['zi'], 'ぢ':['di'], 'づ':['du','dzu'], 'を':['o'], 'ん':['nn',"n'"],
    'しゃ':['sya'], 'しゅ':['syu'], 'しょ':['syo'], 'ちゃ':['tya'], 'ちゅ':['tyu'], 'ちょ':['tyo'],
    'じゃ':['zya','jya'], 'じゅ':['zyu','jyu'], 'じょ':['zyo','jyo'],
  };
  const EXTRA = { 'ふぁ':'fa', 'ふぃ':'fi', 'ふぇ':'fe', 'ふぉ':'fo', 'てぃ':'ti', 'でぃ':'di', 'しぇ':'she', 'ちぇ':'che', 'じぇ':'je' };

  const table = {};
  ROWS.forEach(r => r.chars.forEach(([k, v]) => { table[k] = [v, ...(ALT[k] || [])]; }));
  Object.entries(EXTRA).forEach(([k, v]) => { table[k] = [v]; });

  function pattern(kana) {
    const s = toHira(kana);
    let out = '', double = false, vowel = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === 'っ') { double = true; continue; }
      if (s[i] === 'ー') { out += `(?:${vowel}|-)`; continue; }
      let unit = s.slice(i, i + 2);
      if (unit.length === 2 && table[unit]) i++; else unit = s[i];
      let alts = table[unit] || [unit];
      vowel = alts[0].slice(-1);
      if (double) {
        alts = alts.flatMap(a => a.startsWith('ch') ? ['t' + a, 'c' + a] : [a[0] + a]);
        double = false;
      }
      out += `(?:${alts.join('|')})`;
    }
    return new RegExp(`^${out}$`);
  }

  function normalize(input) {
    const s = input.toLowerCase().replace(/[\s.,!?。、]/g, '')
      .replace(/ā/g, 'aa').replace(/ī/g, 'ii').replace(/ū/g, 'uu').replace(/ē/g, 'ee');
    return [...new Set([s.replace(/ō/g, 'oo'), s.replace(/ō/g, 'ou')])];
  }

  function matches(kana, input, extra = []) {
    const re = pattern(kana);
    return normalize(input).some(v => re.test(v) || extra.includes(v));
  }

  return { matches, toKata, toHira };
})();
