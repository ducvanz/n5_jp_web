#!/usr/bin/env python3
"""Gộp course/NN.json thành public/course-data.js. Dùng: merge-course.py <thư mục json> <file ra>"""
import glob, json, sys
src, out = sys.argv[1], sys.argv[2]
data = sorted((json.load(open(f, encoding='utf-8')) for f in glob.glob(f'{src}/*.json')), key=lambda l: l['lesson'])
with open(out, 'w', encoding='utf-8') as f:
    f.write('// Dữ liệu 25 bài: vocab [kana, kanji, nghĩa], grammar [mẫu, nghĩa, giải thích, ví dụ], fill [câu, đáp án, nhiễu, lý do].\n')
    f.write('const COURSE = [\n' + ',\n'.join(json.dumps(l, ensure_ascii=False, separators=(',', ':')) for l in data) + '\n];\n')
print(len(data), 'bài')
