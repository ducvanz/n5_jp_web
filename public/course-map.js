// Bản đồ trang sách và track nghe theo bài (đối chiếu từ mục lục từng quyển).
const COURSE_MAP = (() => {
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  const LEVELS = [
    { id: 0, name: 'Nhập môn', desc: 'Phát âm, bảng chữ Hiragana và Katakana', lessons: [0] },
    { id: 1, name: 'Cấp 1 · Làm quen', desc: 'Giới thiệu, đồ vật, địa điểm, giờ giấc, động từ thể ます', lessons: range(1, 6) },
    { id: 2, name: 'Cấp 2 · Sinh hoạt', desc: 'Cho nhận, tính từ, sở thích, tồn tại, số đếm, so sánh, mong muốn', lessons: range(7, 13) },
    { id: 3, name: 'Cấp 3 · Thể て, ない, た', desc: 'Nhờ vả, xin phép, cấm đoán, khả năng, kinh nghiệm', lessons: range(14, 19) },
    { id: 4, name: 'Cấp 4 · Câu phức', desc: 'Thể thông thường, mệnh đề định ngữ, とき, と, たら, ても', lessons: range(20, 25) },
  ];

  // Sách đọc hiểu: [trang đầu, trang cuối] của từng bài 1..25
  const READING_PAGES = [[21], [22], [23], [24], [25], [26, 27], [28, 29], [30, 31], [32, 33], [34, 35], [36, 39], [40, 43], [44, 45],
    [46, 49], [50, 53], [54, 55], [56, 57], [58, 61], [62, 63], [64, 67], [68, 71], [72, 75], [76, 77], [78, 81], [82, 85]];
  // Sách bài tập: trang đầu của từng bài 1..25 (bài 1 và 2 học chung 2 trang), mỗi bài 2 trang
  const WORKBOOK_START = [2, 2, 4, 6, 8, 10, 12, 14, 20, 22, 24, 26, 28, 30, 32, 34, 36, 42, 44, 46, 48, 50, 52, 54, 56];
  // Sách chữ Hán: cặp bài (1·2, 3·4, ... 23·24), bài 25 riêng
  const KANJI_START = [13, 19, 25, 35, 41, 47, 57, 63, 69, 79, 85, 91, 97];
  // Lời thoại phần nghe: trang bắt đầu trong tập lời thoại (trang PDF = 64 + số này), 57 là phần đáp án
  const SCRIPT_START = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 33, 35, 37, 40, 42, 44, 47, 49, 51, 54, 57];
  // Số track nghe hiểu của từng bài: bài 1–13 nằm trên CD1, bài 14–25 trên CD2
  const TRACKS = [4, 4, 4, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 4, 4, 4, 4, 4, 3];

  function choukai(n) {
    const cd = n <= 13 ? 1 : 2, first = 1 + TRACKS.slice(cd === 1 ? 0 : 13, n - 1).reduce((a, b) => a + b, 0);
    return range(first, first + TRACKS[n - 1] - 1).map(track => ({ cd, track }));
  }

  // Các phần sách của một bài: [khoá sách, nhãn, danh sách trang]
  function pages(n) {
    if (n === 0) return [['grammar', 'Phát âm & chữ viết', range(21, 26)]];
    const scriptFrom = 64 + SCRIPT_START[n - 1], scriptTo = Math.max(scriptFrom, 64 + SCRIPT_START[n] - 1);
    return [
      ['grammar', 'Từ vựng & ngữ pháp', range(29 + 6 * (n - 1), 34 + 6 * (n - 1))],
      ['workbook', 'Bài tập ngữ pháp', range(WORKBOOK_START[n - 1], WORKBOOK_START[n - 1] + 1)],
      ['kanji', 'Chữ Hán', range(KANJI_START[Math.ceil(n / 2) - 1], KANJI_START[Math.ceil(n / 2) - 1] + 5)],
      ['reading', 'Đọc hiểu', range(READING_PAGES[n - 1][0], READING_PAGES[n - 1].at(-1))],
      ['listening', 'Đề nghe hiểu', [10 + 2 * (n - 1), 11 + 2 * (n - 1)]],
      ['listening', 'Lời thoại nghe', range(scriptFrom, scriptTo)],
    ];
  }

  return { LEVELS, pages, choukai };
})();
