# Lecture 01 Practical Lab: Architecting Latency Hiding
**Chủ đề:** *The Illusion of One — Offloading Input Validation in a Client-Server Split Architecture*  
**Stack:** Pure Node.js (`http`) + Vanilla Web (`HTML / CSS / JavaScript + Fetch HTTP`) — không dùng thư viện ngoài, thuật toán đơn giản, trực quan.

---

## 1. Hướng dẫn Chạy Bài Lab

Yêu cầu duy nhất: Máy đã cài **Node.js**.

```powershell
node server.js
```

Mở trình duyệt truy cập: `http://localhost:3000`

### Cấu trúc thư mục
- `server.js`: HTTP Server giả lập độ trễ mạng WAN, thực hiện **Authoritative Re-validation** (kiểm tra lại định dạng chống giả mạo) và **State Check** (kiểm tra trùng `username` / `email` trong CSDL tập trung).
- `public/index.html`: Giao diện chuyển đổi trực tiếp giữa **Task 1 (Traditional Server-Only)** và **Task 2 (Latency Hiding)**, bảng đo **Task 3 (Performance Delta)** và nút kiểm thử bảo mật **Bypass Client JS**.
- `public/client.js`: Mã JavaScript được ship xuống trình duyệt để kiểm tra định dạng cục bộ (`validateLocally`) và đo thời gian phản hồi bằng `performance.now()`.
- `public/style.css`: Giao diện trực quan phân biệt rõ phản hồi cục bộ (`0 RTT`) và phản hồi qua mạng WAN (`1 RTT`).

---

## 2. Giải trình Thiết kế theo Tiêu chí Chấm điểm (Grading Rubric)

### A. Architecture & Latency-Hiding Rationale (40%)
1. **Giới hạn vật lý của tính trong suốt (Physical Limits of Transparency - Slide 6):**
   - Tín hiệu truyền qua mạng diện rộng (WAN) bị giới hạn bởi tốc độ ánh sáng và độ trễ định tuyến qua nhiều hop (ví dụ San Francisco ↔ Amsterdam mất tối thiểu ~35ms vật lý và hàng trăm ms ở tầng ứng dụng HTTP/TCP).
   - Trong kiến trúc **Traditional Thin-Client (Task 1)**, mỗi lần người dùng nhập sai định dạng (quên `@` trong email, mật khẩu quá ngắn) đều phát sinh một lời gọi HTTP đồng bộ (synchronous Round-Trip Time - RTT) lên Server rồi mới nhận thông báo lỗi:
     $$T_{\text{Task 1}} \approx \text{RTT}_{\text{WAN}} + T_{\text{server}} \quad (\approx 600\text{ ms})$$
   - Độ trễ này phá vỡ **"Ảo ảnh về một hệ thống duy nhất" (*The Illusion of One*)**.

2. **Kỹ thuật Che giấu Độ trễ (Technique 1: Latency Hiding - Slide 10 & Slide 21):**
   - Bằng cách chuyển mã kiểm tra định dạng (JavaScript) từ Server xuống chạy trực tiếp tại trình duyệt của Client (**Task 2**), các lỗi cú pháp được phát hiện ngay trong bộ nhớ cục bộ:
     $$T_{\text{Task 2 (invalid)}} = T_{\text{local JS}} < 1\text{ ms} \quad (0\text{ WAN RTT})$$
   - **Performance Delta (Task 3):** Tiết kiệm $\Delta T \approx \text{RTT}_{\text{WAN}}$ (nhanh hơn hàng trăm đến hàng nghìn lần cho mọi thao tác nhập sai), đồng thời giải phóng tải cho **Bottleneck Server** tập trung (Slide 8).

3. **Đối chiếu 8 Giả định sai lầm của Peter Deutsch (Slide 9 - Task 3):**
   - **Giả định #5 (*Latency is zero*):** Giả định chính được giảm thiểu — thừa nhận độ trễ WAN khác 0 nên tránh gọi mạng đồng bộ cho các kiểm tra cú pháp thuần túy.
   - **Giả định #6 (*Bandwidth is infinite*) & #7 (*Transport cost is zero*):** Loại bỏ các gói tin HTTP rác ngay tại biên Client, tiết kiệm băng thông và tài nguyên xử lý trên Server.
   - **Giả định #1 (*The network is reliable*):** Khi bắt buộc gọi qua WAN, Client cài đặt `AbortController` (timeout 5s) và bắt lỗi mạng rõ ràng.
   - **Giả định #2 (*The network is secure*):** Giải thích tại sao không bao giờ được bỏ kiểm tra phía Server (xem mục C).

---

### B. Client-Server Split & Interface Design (35%)

Ranh giới phân tách trách nhiệm (Separation of Concerns) giữa Client và Server được định nghĩa rõ ràng:

| Thành phần | Loại kiểm tra | Quy tắc cụ thể | Cần dữ liệu toàn cục? | Mục đích chính |
| :--- | :--- | :--- | :---: | :--- |
| **Client (`client.js`)** | Kiểm tra cú pháp / định dạng (*Syntactic Validation*) | Độ dài `username` (4–20), ký tự `[a-zA-Z0-9_]`, regex `email`, độ dài `password >= 6`, `16 <= age <= 100`. | **Không** | **UX & Latency Hiding:** Phản hồi tức thì `< 1ms`, giảm số RTT thừa. |
| **Server (`server.js`)** | Kiểm tra lại định dạng + Kiểm tra thẩm quyền (*Authoritative Check*) | 1. Chạy lại toàn bộ quy tắc định dạng.<br>2. Kiểm tra trùng `username` & `email` trong `registeredUsers`. | **Có** | **Security & Data Integrity:** Chống giả mạo và đảm bảo tính nhất quán dữ liệu. |

#### Giao diện API (HTTP JSON Interface Contract)
- **Endpoint:** `POST /api/register`
- **Request Body:**
  ```json
  {
    "username": "student_101",
    "email": "student_101@ict.edu.vn",
    "password": "DistSys2027",
    "age": 21,
    "simulatedWanMs": 600
  }
  ```
- **Response Codes rõ nghĩa:**
  - `201 Created` (`stage: "SERVER_COMMITTED"`): Hợp lệ hoàn toàn, đã lưu tài khoản.
  - `400 Bad Request` (`stage: "SERVER_FORMAT_VALIDATION"`): Sai định dạng đầu vào hoặc JSON lỗi.
  - `409 Conflict` (`stage: "SERVER_STATE_CONFLICT"`): Đúng định dạng nhưng trùng `username` hoặc `email` trên Server.
  - `413 Payload Too Large` (`stage: "SERVER_SECURITY"`): Gói tin vượt quá `10KB`.

---

### C. Edge-Case & Security Considerations (25%)

1. **Chống Client Tampering / Bypass JavaScript (Server Re-validation):**
   - Client nằm ngoài vùng tin cậy của quản trị viên hệ thống (Slide 8 & 9: *Administrative scale* & *The network is not secure*). Người dùng có thể mở DevTools sửa hàm `validateLocally()`, tắt JS, hoặc gửi thẳng gói tin bằng `curl`:
     ```powershell
     curl.exe -X POST http://localhost:3000/api/register -H "Content-Type: application/json" -d "{\"username\":\"x!\",\"email\":\"bad\",\"password\":\"1\",\"age\":-5}"
     ```
   - `server.js` thực hiện hàm `validateInputOnServer()` độc lập trên mọi request, trả về `HTTP 400` ngay cả khi Client đã bị can thiệp.

2. **Các trường hợp biên (Edge Cases) đã xử lý:**
   - **Chuẩn hóa khoảng trắng & chữ hoa/thường:** `trim()` khoảng trắng thừa; so sánh trùng lặp `username`/`email` không phân biệt hoa thường (`ADMIN` và `admin` bị chặn trùng).
   - **Kiểu dữ liệu bất thường / Malformed JSON:** Kiểm tra `typeof`, `Number.isInteger()`, bọc `JSON.parse` trong `try/catch` để Server không bao giờ bị crash.
   - **Giới hạn kích thước Payload (`10KB`):** Ngắt kết nối sớm nếu kẻ tấn công bơm body quá lớn.
   - **Chống XSS & Path Traversal:** Escape ký tự HTML trước khi hiển thị lỗi trên Client; chuẩn hóa đường dẫn tĩnh trên Server.
