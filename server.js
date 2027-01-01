/**
 * LECTURE 01 LAB: ARCHITECTING LATENCY HIDING ("The Illusion of One")
 * File: server.js
 *
 * Mục tiêu kiến trúc (Client-Server Split):
 * 1. Giả lập độ trễ mạng diện rộng (WAN Latency) để quan sát hình phạt RTT (Task 1).
 * 2. Đóng vai trò nguồn chân lý cuối cùng (Authoritative Server):
 *    - Kiểm tra lại toàn bộ định dạng dữ liệu (Re-validation) để chống giả mạo từ Client (Security - 25%).
 *    - Kiểm tra trạng thái nghiệp vụ tập trung (trùng Username/Email trong CSDL) mà Client không thể tự biết (Split Boundary - 35%).
 */

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

// Cơ sở dữ liệu giả lập trong bộ nhớ (Trạng thái chỉ Server mới nắm giữ)
const registeredUsers = [
  { username: "admin", email: "admin@ict.edu.vn", age: 30 },
  { username: "student01", email: "student01@ict.edu.vn", age: 20 },
];

// Hàm giả lập độ trễ truyền dẫn qua mạng WAN (Round-Trip Time)
function simulateWanDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Hàm kiểm tra định dạng phía Server (Server-side Re-validation)
 * QUAN TRỌNG: Không bao giờ tin tưởng dữ liệu từ Client gửi lên (Deutsch's Fallacy #2: "The network is secure").
 * Kẻ tấn công có thể dùng curl, Postman hoặc tắt JavaScript trên trình duyệt để bỏ qua kiểm tra ở Client.
 */
function validateInputOnServer(data) {
  const errors = [];

  if (!data || typeof data !== "object") {
    return ["Dữ liệu gửi lên không đúng định dạng đối tượng JSON."];
  }

  const username = typeof data.username === "string" ? data.username.trim() : "";
  const email = typeof data.email === "string" ? data.email.trim() : "";
  const password = typeof data.password === "string" ? data.password : "";
  const age = Number(data.age);

  // 1. Kiểm tra định dạng (Syntactic / Format checks - giống Client nhưng bắt buộc chạy lại ở Server)
  if (username.length < 4 || username.length > 20) {
    errors.push("Username phải có độ dài từ 4 đến 20 ký tự.");
  } else if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    errors.push("Username chỉ được chứa chữ cái, chữ số và dấu gạch dưới (_).");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push("Email không đúng định dạng (ví dụ: ten@mien.com).");
  }

  if (password.length < 6) {
    errors.push("Mật khẩu phải có ít nhất 6 ký tự.");
  }

  if (!Number.isInteger(age) || age < 16 || age > 100) {
    errors.push("Tuổi phải là số nguyên từ 16 đến 100.");
  }

  return errors;
}

/**
 * Hàm kiểm tra trạng thái nghiệp vụ độc quyền trên Server (Authoritative State Checks)
 * Client KHÔNG THỂ tự kiểm tra bước này ở máy cục bộ vì dữ liệu người dùng nằm tập trung trên Server.
 */
function checkAuthoritativeState(data) {
  const errors = [];
  const usernameLower = data.username.trim().toLowerCase();
  const emailLower = data.email.trim().toLowerCase();

  const usernameExists = registeredUsers.some(
    (u) => u.username.toLowerCase() === usernameLower
  );
  if (usernameExists) {
    errors.push(`Username "${data.username.trim()}" đã tồn tại trên hệ thống.`);
  }

  const emailExists = registeredUsers.some(
    (u) => u.email.toLowerCase() === emailLower
  );
  if (emailExists) {
    errors.push(`Email "${data.email.trim()}" đã được đăng ký.`);
  }

  return errors;
}

// Hàm tiện ích gửi phản hồi JSON
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(payload));
}

// Khởi tạo HTTP Server thuần (không dùng thư viện ngoài để sinh viên dễ đọc hiểu luồng HTTP)
const server = http.createServer(async (req, res) => {
  // 1. API xem danh sách user hiện có (ẩn mật khẩu)
  if (req.method === "GET" && req.url === "/api/users") {
    return sendJson(res, 200, { ok: true, users: registeredUsers });
  }

  // 2. API Đăng ký tài khoản: POST /api/register
  if (req.method === "POST" && req.url === "/api/register") {
    const serverStart = Date.now();

    // Giới hạn kích thước gói tin (chống tấn công làm tràn bộ nhớ - Edge Case)
    let rawBody = "";
    let bodyTooLarge = false;

    req.on("data", (chunk) => {
      rawBody += chunk.toString();
      if (rawBody.length > 10 * 1024) {
        bodyTooLarge = true;
        req.destroy();
      }
    });

    req.on("end", async () => {
      if (bodyTooLarge) {
        return sendJson(res, 413, {
          ok: false,
          stage: "SERVER_SECURITY",
          errors: ["Kích thước dữ liệu vượt quá giới hạn cho phép (10KB)."],
        });
      }

      let payload;
      try {
        payload = JSON.parse(rawBody);
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          stage: "SERVER_PARSE",
          errors: ["JSON không hợp lệ."],
        });
      }

      // Đọc cấu hình độ trễ WAN giả lập (mặc định 600ms nếu không truyền, giới hạn 0..3000ms)
      const simulatedWanMs = Math.min(
        3000,
        Math.max(0, Number(payload.simulatedWanMs) || 0)
      );

      // Giả lập thời gian gói tin đi qua mạng WAN (chiều lên + chiều về = 1 RTT)
      if (simulatedWanMs > 0) {
        await simulateWanDelay(simulatedWanMs);
      }

      // BƯỚC A: Server Re-validation (Chống giả mạo / Bypass JS ở Client & phục vụ Task 1)
      const formatErrors = validateInputOnServer(payload);
      if (formatErrors.length > 0) {
        return sendJson(res, 400, {
          ok: false,
          stage: "SERVER_FORMAT_VALIDATION",
          message: "Server từ chối dữ liệu do sai định dạng.",
          errors: formatErrors,
          simulatedWanMs,
          serverTotalMs: Date.now() - serverStart,
        });
      }

      // BƯỚC B: Server Authoritative Check (Kiểm tra trùng lặp trong CSDL)
      const stateErrors = checkAuthoritativeState(payload);
      if (stateErrors.length > 0) {
        return sendJson(res, 409, {
          ok: false,
          stage: "SERVER_STATE_CONFLICT",
          message: "Dữ liệu đúng định dạng nhưng xung đột trạng thái trên Server.",
          errors: stateErrors,
          simulatedWanMs,
          serverTotalMs: Date.now() - serverStart,
        });
      }

      // BƯỚC C: Lưu người dùng mới
      const newUser = {
        username: payload.username.trim(),
        email: payload.email.trim(),
        age: Number(payload.age),
      };
      registeredUsers.push(newUser);

      return sendJson(res, 201, {
        ok: true,
        stage: "SERVER_COMMITTED",
        message: `Đăng ký thành công tài khoản "${newUser.username}"!`,
        user: newUser,
        simulatedWanMs,
        serverTotalMs: Date.now() - serverStart,
      });
    });

    return;
  }

  // 3. Phục vụ các file giao diện tĩnh (index.html, style.css, client.js)
  if (req.method === "GET") {
    const cleanUrl = req.url === "/" ? "/index.html" : req.url.split("?")[0];
    const safePath = path.normalize(cleanUrl).replace(/^(\.\.[/\\])+/, "");
    const filePath = path.join(PUBLIC_DIR, safePath);

    // Chặn truy cập ra ngoài thư mục public (Path Traversal protection)
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }

    const mimeTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
    };

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("404 Not Found");
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": mimeTypes[ext] || "text/plain" });
      res.end(content);
    });
    return;
  }

  sendJson(res, 405, { ok: false, errors: ["Method Not Allowed"] });
});

server.listen(PORT, () => {
  console.log(`=============================================================`);
  console.log(`Lab 01 - Latency Hiding Server đang chạy tại: http://localhost:${PORT}`);
  console.log(`Tài khoản có sẵn để test trùng: "admin", "student01"`);
  console.log(`=============================================================`);
});
