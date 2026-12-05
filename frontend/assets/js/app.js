// نسخه چتِ بدون حساب کاربری و بدون ذخیره تاریخچه
document.documentElement.lang = "fa";
document.documentElement.dir = "rtl";

// این مسیر پس از آماده‌شدن API پاسخ‌گویی در Worker فعال خواهد شد.
const CHAT_API_URL = "https://rahbar-ai-api.superjavad14.workers.dev/api/chat";

const form = document.getElementById("question-form");
const input = document.getElementById("question");
const sendButton = document.getElementById("send-button");
const messages = document.getElementById("messages");

function addMessage(role, text, source) {
  const article = document.createElement("article");
  article.className = "message " + role;
  const label = document.createElement("div");
  label.className = "message-label";
  label.textContent = role === "user" ? "شما" : "دستیار پژوهشی";
  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = text;
  article.append(label, body);
  if (source) {
    const cite = document.createElement("div");
    cite.className = "message-source";
    cite.textContent = source;
    article.append(cite);
  }
  messages.appendChild(article);
  article.scrollIntoView({ behavior: "smooth", block: "end" });
  return article;
}

function setBusy(busy) {
  sendButton.disabled = busy;
  input.disabled = busy;
  sendButton.textContent = busy ? "..." : "ارسال";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = input.value.trim();
  if (!question || sendButton.disabled) return;

  addMessage("user", question);
  input.value = "";
  setBusy(true);
  const pending = addMessage("assistant", "در حال بررسی منبع و آماده‌سازی پاسخ…");

  try {
    const response = await fetch(CHAT_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: question })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.provider_detail ? "\nجزئیات سرویس: " + data.provider_detail : "";
      const status = data.provider_status ? " (کد " + data.provider_status + ")" : " (HTTP " + response.status + ")";
      throw new Error((data.error || "سرویس پاسخ‌گویی هنوز آماده نیست.") + status + detail);
    }

    const answer = data.answer || data.response;
    if (!answer) throw new Error("پاسخ معتبری از سرور دریافت نشد.");
    pending.querySelector(".message-body").textContent = answer;

    const source = data.source || data.citation ||
      (data.page ? "منبع: فایل آزمایشی، صفحه " + data.page : "");
    if (source) {
      const cite = document.createElement("div");
      cite.className = "message-source";
      cite.textContent = source;
      pending.appendChild(cite);
    }
  } catch (error) {
    pending.querySelector(".message-body").textContent =
      error.message || "ارتباط با سرویس برقرار نشد. پس از اتصال backend دوباره تلاش کنید.";
  } finally {
    setBusy(false);
    input.focus();
  }
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
