/**
 * Kiểm tra dữ liệu phía Client và đo thời gian phản hồi
 */

const form = document.getElementById("registerForm");
const wanSlider = document.getElementById("wanSlider");
const wanValueDisplay = document.getElementById("wanValueDisplay");
const feedbackBox = document.getElementById("feedbackBox");
const metricsBody = document.getElementById("metricsBody");
const submitBtn = document.getElementById("submitBtn");

let attemptCount = 0;
const serverFormatTimes = [];
const clientFormatTimes = [];

wanSlider.addEventListener("input", () => {
  wanValueDisplay.textContent = `${wanSlider.value} ms`;
});

// Kiểm tra định dạng cục bộ trên trình duyệt trước khi gửi mạng
function validateLocally(data) {
  const errors = [];

  const username = data.username.trim();
  const email = data.email.trim();
  const password = data.password;
  const age = Number(data.age);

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

  if (data.age === "" || !Number.isInteger(age) || age < 16 || age > 100) {
    errors.push("Tuổi phải là số nguyên từ 16 đến 100.");
  }

  return errors;
}

function getFormData() {
  return {
    username: document.getElementById("username").value,
    email: document.getElementById("email").value,
    password: document.getElementById("password").value,
    age: document.getElementById("age").value,
    simulatedWanMs: Number(wanSlider.value),
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderFeedback(type, title, errors = []) {
  feedbackBox.className = `feedback ${type}`;
  let errorListHtml = "";

  if (errors.length > 0) {
    const items = errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("");
    errorListHtml = `<ul class="error-list">${items}</ul>`;
  }

  feedbackBox.innerHTML = `
    <div class="feedback-title">${escapeHtml(title)}</div>
    ${errorListHtml}
  `;
}

function recordMetric({ handledBy, rttCount, elapsedMs, statusText, metricBucket }) {
  attemptCount += 1;

  const emptyRow = document.getElementById("emptyRow");
  if (emptyRow) {
    emptyRow.remove();
  }

  if (metricBucket === "server_format") {
    serverFormatTimes.push(elapsedMs);
  } else if (metricBucket === "client_format") {
    clientFormatTimes.push(elapsedMs);
  }

  updateSummaryStats();

  const row = document.createElement("tr");
  row.innerHTML = `
    <td>${attemptCount}</td>
    <td>${escapeHtml(handledBy)}</td>
    <td>${rttCount}</td>
    <td><strong>${elapsedMs.toFixed(2)} ms</strong></td>
    <td>${escapeHtml(statusText)}</td>
  `;
  metricsBody.prepend(row);
}

function updateSummaryStats() {
  const avg = (arr) =>
    arr.length === 0 ? null : arr.reduce((sum, x) => sum + x, 0) / arr.length;

  const sAvg = avg(serverFormatTimes);
  const cAvg = avg(clientFormatTimes);

  document.getElementById("avgServer").textContent =
    sAvg !== null ? `${sAvg.toFixed(2)} ms` : "-- ms";
  document.getElementById("avgClient").textContent =
    cAvg !== null ? `${cAvg.toFixed(2)} ms` : "-- ms";

  if (sAvg !== null && cAvg !== null) {
    const delta = sAvg - cAvg;
    document.getElementById("deltaSaved").textContent = `${delta.toFixed(2)} ms`;
  } else {
    document.getElementById("deltaSaved").textContent = "-- ms";
  }
}

async function sendToServer(payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const result = await response.json();
    return { httpStatus: response.status, result };
  } finally {
    clearTimeout(timeoutId);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const selectedMode = document.querySelector('input[name="archMode"]:checked').value;
  const data = getFormData();
  const startTime = performance.now();

  // Kiểm tra trước tại Client
  if (selectedMode === "latency-hiding") {
    const localErrors = validateLocally(data);

    if (localErrors.length > 0) {
      const elapsedMs = performance.now() - startTime;

      renderFeedback(
        "warning",
        `Dữ liệu chưa hợp lệ (${elapsedMs.toFixed(2)} ms)`,
        localErrors
      );

      recordMetric({
        handledBy: "Client",
        rttCount: 0,
        elapsedMs,
        statusText: "Lỗi định dạng",
        metricBucket: "client_format",
      });
      return;
    }
  }

  // Gửi yêu cầu lên Server
  submitBtn.disabled = true;
  renderFeedback("loading", "Đang xử lý...");

  try {
    const { result } = await sendToServer(data);
    const elapsedMs = performance.now() - startTime;

    if (!result.ok) {
      const isFormatError = result.stage === "SERVER_FORMAT_VALIDATION";

      renderFeedback(
        "error",
        `Đăng ký không thành công (${elapsedMs.toFixed(2)} ms)`,
        result.errors
      );

      recordMetric({
        handledBy: "Server",
        rttCount: 1,
        elapsedMs,
        statusText: isFormatError ? "Lỗi định dạng" : "Tài khoản đã tồn tại",
        metricBucket:
          selectedMode === "traditional" && isFormatError ? "server_format" : null,
      });
      return;
    }

    renderFeedback(
      "success",
      `${result.message} (${elapsedMs.toFixed(2)} ms)`
    );
    form.reset();

    recordMetric({
      handledBy: "Server",
      rttCount: 1,
      elapsedMs,
      statusText: "Thành công",
      metricBucket: null,
    });
  } catch (err) {
    const elapsedMs = performance.now() - startTime;
    renderFeedback("error", "Không thể kết nối đến máy chủ. Vui lòng thử lại.");
    recordMetric({
      handledBy: "Mạng",
      rttCount: 1,
      elapsedMs,
      statusText: "Lỗi kết nối",
      metricBucket: null,
    });
  } finally {
    submitBtn.disabled = false;
  }
});

document.getElementById("clearMetricsBtn").addEventListener("click", () => {
  attemptCount = 0;
  serverFormatTimes.length = 0;
  clientFormatTimes.length = 0;
  updateSummaryStats();
  metricsBody.innerHTML = `
    <tr id="emptyRow">
      <td colspan="5" class="empty-cell">Chưa có dữ liệu</td>
    </tr>
  `;
});
