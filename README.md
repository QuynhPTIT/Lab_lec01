# BÀI TẬP THỰC HÀNH CHƯƠNG 1: ARCHITECTING LATENCY HIDING

## 1. Thông tin Chung

- **Trường / Khoa:** Khoa Công nghệ Thông tin 2, Học viện Công nghệ Bưu chính Viễn thông - Phân viện Thành phố Hồ Chí Minh
- **Học phần:** INT1405 Hệ thống Phân tán
- **Sinh viên thực hiện:** NGUYỄN NHỰT QUỲNH
- **Mã sinh viên:** N23DCCN050
- **Gmail:** n23dccn050@student.ptithcm.edu.vn

---

## 2. Mô tả Bài tập (Chương 1 — Lecture 01: *The Illusion of One*)

Bài tập thực hành thuộc **Chương 1** (*An Overview of Distributed Systems: Principles, Architectures, and Paradigms* — dựa trên giáo trình Tanenbaum & van Steen, Chương 1 & 2).

### Đề bài & Yêu cầu Kỹ thuật
- **Chủ đề bài Lab:** *Practical Lab: Architecting Latency Hiding*
- **Sứ mệnh (The Mission):** Thiết kế và cài đặt kiến trúc phân tách Client-Server (*Client-Server Split Layout*) nhằm chủ động che giấu độ trễ mạng diện rộng (WAN latency), duy trì trải nghiệm hệ thống thống nhất (*The Illusion of One*).
- **Ngôn ngữ / Công nghệ (Language / Stack):** Architecture / Web (`JavaScript + HTTP` — sử dụng Node.js `http` thuần và HTML/CSS/JS thuần, không phụ thuộc thư viện ngoài).
- **Nhiệm vụ kỹ thuật cốt lõi (Architecture & Core Technical Task):** Thiết kế kiến trúc phân tách Client-Server, đẩy khâu kiểm tra định dạng dữ liệu đầu vào (*Input Validation*) về phía Client để che giấu độ trễ mạng WAN, đồng thời giữ lớp kiểm tra thẩm quyền (*Authoritative Checks & Re-validation*) tại Server.

### Các nhiệm vụ thành phần (Lab Tasks)
1. **Task 1 — Traditional Network (High Latency):** Xây dựng biểu mẫu đăng ký kiểm tra hoàn toàn phía Server. Quan sát hình phạt độ trễ vòng lặp mạng (*Round-Trip Latency Penalty*) khi gửi dữ liệu sai định dạng qua mạng WAN.
2. **Task 2 — Latency Hiding (Local Validation):** Chuyển mã kiểm tra định dạng (JavaScript) xuống chạy cục bộ tại trình duyệt Client trước khi truyền qua mạng để phản hồi tức thì (*Instant Local Feedback* — `0 RTT`).
3. **Task 3 — Performance Delta & Deutsch's 8 False Assumptions:** Đo đạc và so sánh độ chênh lệch thời gian phản hồi (*Performance Delta*) giữa hai chế độ; chỉ rõ các giả định sai lầm trong *8 False Assumptions* của Peter Deutsch được giảm thiểu nhờ kiến trúc này.

### Tiêu chí Đánh giá (Grading Rubric)
- **Architecture & Latency-Hiding Rationale (40%):** Giải trình rõ lý do kiểm tra phía Client nhằm giảm thiểu các vòng truyền đồng bộ (synchronous RTTs) qua mạng WAN.
- **Client-Server Split & Interface Design (35%):** Phân định rõ ranh giới giữa kiểm tra cú pháp tại Client và kiểm tra thẩm quyền tại Server thông qua giao diện HTTP JSON API rõ ràng.
- **Edge-Case & Security Considerations (25%):** Thực hiện kiểm tra lại dữ liệu tại Server (*Server-side Re-validation*) để ngăn chặn hành vi can thiệp/giả mạo từ phía Client (*Client Tampering*) và xử lý các trường hợp biên.

---

## 3. Các bước Cài đặt và Thực thi Chương trình

### Yêu cầu môi trường
- Máy tính đã cài đặt **Node.js** (phiên bản 14 trở lên). Kiểm tra bằng lệnh:
  ```powershell
  node -v
  ```
- Chương trình sử dụng hoàn toàn thư viện chuẩn `http`, `fs`, `path` của Node.js nên **không cần** chạy `npm install`.

### Bước 1: Tải mã nguồn về máy
```powershell
git clone https://github.com/QuynhPTIT/Lab_lec01.git
cd Lab_lec01
```

### Bước 2: Khởi chạy HTTP Server
Tại thư mục gốc của dự án (`Lab_lec01`), chạy lệnh:
```powershell
node server.js
```
Terminal sẽ hiển thị thông báo máy chủ đang lắng nghe tại cổng `3000`:
```text
Lab 01 - Latency Hiding Server đang chạy tại: http://localhost:3000
```

### Bước 3: Truy cập và Thực nghiệm trên Trình duyệt
1. Mở trình duyệt Web và truy cập địa chỉ: `http://localhost:3000`
2. **Thử nghiệm chế độ "Kiểm tra tại Client" (Latency Hiding):**
   - Nhập dữ liệu sai định dạng (ví dụ để trống hoặc nhập username dưới 4 ký tự, email thiếu `@`, mật khẩu dưới 6 ký tự, tuổi ngoài khoảng `16 - 100`) và bấm **Đăng ký**.
   - Quan sát thông báo lỗi trả về tức thì (`< 1 ms`, tốn `0 RTT` mạng).
3. **Thử nghiệm chế độ "Kiểm tra tại Server" (Traditional Network):**
   - Chọn **Kiểm tra tại Server**, điều chỉnh thanh trượt **Độ trễ mạng** (ví dụ `550 ms` – `600 ms`), nhập dữ liệu sai định dạng và bấm **Đăng ký**.
   - Quan sát thời gian chờ phản hồi mất trọn 1 vòng mạng WAN (`~550 - 610 ms`, tốn `1 RTT`) và đối chiếu độ chênh lệch trong bảng **Lịch sử phản hồi**.
4. **Thử nghiệm kiểm tra trạng thái trên Server & Đăng ký thành công:**
   - Nhập thông tin đúng định dạng nhưng dùng tên đăng nhập đã tồn tại (`admin` hoặc `student01`) -> Server trả về lỗi trùng tài khoản (`HTTP 409 Conflict`).
   - Nhập thông tin hợp lệ mới hoàn toàn -> Đăng ký thành công (`HTTP 201 Created`).
5. **Thử nghiệm Bảo mật chống Bypass Client JS (bằng `curl`):**
   - Mở một cửa sổ terminal khác và gửi trực tiếp gói tin sai định dạng thẳng lên API Server (bỏ qua trình duyệt):
     ```powershell
     curl.exe -X POST http://localhost:3000/api/register -H "Content-Type: application/json" -d "{\"username\":\"x!\",\"email\":\"bad\",\"password\":\"12\",\"age\":-5}"
     ```
   - Server tự động kiểm tra lại (*Re-validation*) và từ chối với mã `HTTP 400 Bad Request`.

---

## 4. Ảnh chụp Màn hình Chương trình Đã chạy

![Ảnh chụp màn hình chương trình](./screenshots/demo.png)

---

## 5. Cấu trúc Thư mục & Phân tích Kiến trúc

```text
Lab_lec01/
├── server.js            # HTTP Server: Giả lập độ trễ WAN, Re-validation & kiểm tra trùng DB
├── public/
│   ├── index.html       # Giao diện biểu mẫu đăng ký & bảng đo thời gian phản hồi
│   ├── client.js        # Logic kiểm tra định dạng cục bộ tại Client & đo hiệu năng
│   └── style.css        # Định dạng giao diện người dùng
├── screenshots/
│   └── demo.png         # Ảnh chụp màn hình kết quả chạy thực tế
└── README.md            # Tài liệu mô tả bài tập và hướng dẫn cài đặt/thực thi
```

### Tóm tắt Giải pháp Kỹ thuật
1. **Ranh giới phân tách Client - Server:**
   - **Client (`public/client.js`):** Thực hiện kiểm tra cú pháp không trạng thái (*Stateless Syntactic Validation*: độ dài và ký tự `username`, định dạng `email`, độ dài `password`, miền giá trị số nguyên của `age`). Giúp chặn lỗi tức thì dưới `1 ms` mà không phát sinh lưu lượng mạng WAN.
   - **Server (`server.js`):** Đóng vai trò nguồn chân lý duy nhất (*Single Source of Truth*), thực hiện (1) kiểm tra lại toàn bộ định dạng để chống giả mạo gói tin HTTP và (2) kiểm tra xung đột trạng thái toàn cục (`username` / `email` đã tồn tại trong danh sách người dùng).
2. **Đối chiếu 8 Giả định sai lầm của Peter Deutsch:**
   - Giảm thiểu trực tiếp giả định **#5 (*Latency is zero*)**, **#6 (*Bandwidth is infinite*)**, và **#7 (*Transport cost is zero*)** nhờ loại bỏ các RTT đồng bộ dư thừa khi người dùng nhập sai.
   - Tuân thủ thực tế rằng **#2 (*The network is secure*)** và **#1 (*The network is reliable*)** là sai lầm bằng cách kiểm tra lại 100% dữ liệu trên Server, giới hạn kích thước gói tin (`10KB`) và cài đặt cơ chế `AbortController` timeout khi gọi mạng.
