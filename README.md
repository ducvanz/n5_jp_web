# Học tiếng Nhật N5

## Chạy

```bash
cp .env.example .env                        # lần đầu: điền email và mật khẩu admin
tools/build-media.sh [thư mục tài liệu]     # lần đầu: tạo media/ (mặc định ~/Downloads)
docker compose up -d --build     # mở http://localhost:8080
docker compose down              # dừng (dữ liệu giữ nguyên; thêm -v sẽ XOÁ tài khoản và tiến độ)
```

## Tài khoản
- Không có trang đăng ký; chỉ admin tạo được tài khoản (mục **Quản trị**). Mọi nội dung đều yêu cầu đăng nhập.
- Admin mặc định được tạo ở lần chạy đầu từ `ADMIN_EMAIL` / `ADMIN_PASSWORD` trong file `.env` (không đưa lên git). Đổi mật khẩu trong app sau khi đăng nhập; đổi biến môi trường sau đó không có tác dụng.
- Chạy sau HTTPS thì đặt `COOKIE_SECURE=1` cho dịch vụ `api`.
- Sao lưu: `docker compose stop api && docker cp kana-api:/data ./backup && docker compose start api`.

## Chức năng
- **Ôn luyện**: trắc nghiệm từ vựng và ngữ pháp, điền từ còn thiếu, nghe, phát âm bằng micro; ưu tiên câu hay sai.
- **Lộ trình**: Nhập môn → Cấp 1–4 theo 25 bài Minna no Nihongo I; mỗi bài có từ vựng, ngữ pháp, nghe, trang sách, kiểm tra (≥80% là hoàn thành).
- **Từ vựng**: theo chủ đề, ôn ngắt quãng (1/3/7/14/30 ngày), trắc nghiệm, gõ cách đọc, nghe, tra từ.
- **Mẫu câu**: giải thích và ví dụ có furigana, điền trợ từ, sắp xếp câu.
- **Kanji**: âm Hán Việt, On/Kun, từ ví dụ, ôn ngắt quãng.
- **Kỹ năng**: chia động từ/tính từ, đọc số, giá tiền, giờ, đọc hiểu.
- **Thi thử N5**: đề rút gọn/đầy đủ, tính giờ, chấm điểm, giải thích, lịch sử.
- **Tiến độ**: xuất/nhập file sao lưu.

Đề thi thử và các mục ngoài Lộ trình là nội dung tự soạn, không phải tài liệu chính thức của JLPT.

`media/` (audio, ảnh trang sách) và từ vựng trong `public/course-data.js` lấy từ sách có bản quyền: chỉ dùng cá nhân, không chia sẻ hay đưa lên máy chủ công khai. Dữ liệu nằm ở `public/n5-data.js`, `public/n5-grammar.js`.

## Kana
- Chọn bảng Hiragana hoặc Katakana (góc trên).
- **Học từ đầu**: theo từng hàng: lật thẻ → chọn đáp án → điền đáp án. Đạt ≥80% thì hoàn thành bài.
- **Luyện tập**: chọn hàng, số câu; chọn đáp án, điền đáp án, nghe, hoặc trộn. Có ôn chữ yếu và chữ dễ nhầm.
- **Đọc từ ghép**: từ và câu ngắn; lật thẻ, điền cách đọc, chọn nghĩa.
- **Bảng chữ** (bấm để nghe) và **Tiến độ**.

Tiến độ lưu ở máy chủ theo từng tài khoản. Phát âm dùng giọng `ja-JP` của trình duyệt/hệ điều hành.

## Test

```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine sh -c "node tests/test.js && node tests/test-n5.js && node tests/test-course.js && node tests/test-api.js"
```
