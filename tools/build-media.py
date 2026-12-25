#!/usr/bin/env python3
"""Tạo media/ (audio MP3, ảnh trang sách, manifest.js) từ tài liệu gốc.
Chạy trong container: xem tools/build-media.sh"""
import json, os, re, shutil, subprocess, sys, tempfile, unicodedata
from concurrent.futures import ThreadPoolExecutor

SRC, OUT = sys.argv[1], sys.argv[2]
BOOKS = {
    'grammar': 'Bản dịch và giải thích ngữ pháp - Tập 1.pdf',
    'workbook': 'Sách Bài tập ngữ pháp - Tập 1.pdf',
    'kanji': 'Bài Tập Chữ Hán - Tập 1.pdf',
    'reading': '25 Bài đọc hiểu sơ cấp - Tập 1.pdf',
    'listening': '25 Bài nghe hiểu sơ cấp - Tập 1.pdf',
}
# thứ tự các phần trong một bài: (từ khoá trong tên file, nhãn)
PARTS = [('ことば', 'Từ vựng'), ('文型', 'Mẫu câu'), ('例文', 'Ví dụ'), ('会話', 'Hội thoại'),
         ('練習a', 'Luyện tập A'), ('練習b', 'Luyện tập B'), ('練習c', 'Luyện tập C'), ('問題', 'Bài nghe')]

def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def extract(name, dest):
    os.makedirs(dest)
    run('bsdtar', '-xf', os.path.join(SRC, name), '-C', dest)
    return sorted(os.path.join(r, f) for r, _, fs in os.walk(dest) for f in fs
                  if not os.path.islink(os.path.join(r, f)))

manifest = {'lessons': {}, 'choukai': [], 'books': {}}
with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(os.cpu_count()) as pool:
    jobs, items = [], {}
    for path in extract('File nghe Honsatsu Minna 1.rar', f'{tmp}/main'):
        if not path.lower().endswith('.wma'):
            continue
        base = os.path.basename(path)[:-4]
        norm = unicodedata.normalize('NFKC', base).lower()
        flat = re.sub(r'\s', '', norm)  # "練習 A1" và "練習A1"
        intro = 'Bài mở đầu' in unicodedata.normalize('NFC', path)
        if intro:
            lesson, order, label = 0, int(norm.split()[0]), re.sub(r'^\d+\s*', '', base)
        else:
            # lấy số bài theo tên file, không theo thư mục (có file đặt nhầm thư mục)
            lesson = int(re.search(r'第\s*(\d+)\s*課', norm).group(1))
            order, label = next((i, l) for i, (k, l) in enumerate(PARTS) if k in flat)
            n = re.search(r'(?:練習[abc]|問題)(\d+)', flat)
            num = int(n.group(1)) if n else 0
            label += f' {num}' if num else ''
            order = order * 100 + num
        items.setdefault(lesson, []).append((order, label, path))
    for lesson, lst in sorted(items.items()):
        os.makedirs(f'{OUT}/audio/l{lesson:02}', exist_ok=True)
        entries = manifest['lessons'][lesson] = []
        for i, (_, label, path) in enumerate(sorted(lst), 1):
            rel = f'audio/l{lesson:02}/{i:02}.mp3'
            entries.append([label, rel])
            jobs.append(pool.submit(run, 'ffmpeg', '-y', '-i', path, '-ac', '1', '-b:a', '64k', f'{OUT}/{rel}'))
    for cd in (1, 2):
        os.makedirs(f'{OUT}/audio/cd{cd}', exist_ok=True)
        for path in extract(f'N5_Minna1_1-25_Audio_CD{cd}.rar', f'{tmp}/cd{cd}'):
            n = int(re.search(r'(\d+)\.mp3$', path).group(1))
            rel = f'audio/cd{cd}/{n:02}.mp3'
            shutil.copyfile(path, f'{OUT}/{rel}')
            manifest['choukai'].append([cd, n, rel])
    for key, name in BOOKS.items():
        os.makedirs(f'{OUT}/pages/{key}', exist_ok=True)
        jobs.append(pool.submit(run, 'pdftoppm', '-jpeg', '-jpegopt', 'quality=80', '-r', '100',
                                os.path.join(SRC, name), f'{OUT}/pages/{key}/p'))
    for j in jobs:
        j.result()

for key in BOOKS:
    d = f'{OUT}/pages/{key}'
    for f in os.listdir(d):
        os.rename(f'{d}/{f}', f'{d}/{int(re.search(r"(\d+)\.jpg$", f).group(1)):03}.jpg')
    manifest['books'][key] = len(os.listdir(d))
manifest['choukai'].sort()
with open(f'{OUT}/manifest.js', 'w', encoding='utf-8') as f:
    f.write('const MEDIA = ' + json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + ';\n')
print({k: len(v) for k, v in manifest['lessons'].items()}, len(manifest['choukai']), manifest['books'])
