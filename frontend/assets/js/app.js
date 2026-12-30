/* ════════════════════════════════════════════════════════════════
   رهبر AI · دستیار پژوهشی فارسی — منطق رابط کاربری
   معماری به‌گونه‌ای طراحی شده که در آینده برای پشتیبانی از
   پاسخ‌گویی جریانی (Streaming) آماده باشد؛ کافی است تابع
   renderAnswerInto برای به‌روزرسانی تدریجی متن فراخوانی شود.
   ════════════════════════════════════════════════════════════════ */
'use strict';

/* ── پیکربندی ─────────────────────────────────────────────────── */
const CONFIG = {
  /* آدرس API تولید؛ برای آزمون محلی فقط window.RAHBAR_API قابل تنظیم است. */
  API_BASE: (function () {
    const pageOverride = window.RAHBAR_API;
    if (typeof pageOverride === 'string' && pageOverride.trim()) return pageOverride.trim().replace(/\/+$/, '');
    // از localStorage استفاده نمی‌کنیم؛ آدرس آزمایشی قدیمی می‌تواند اتصال نسخه منتشرشده را خراب کند.
    return 'https://rahbar-ai-api.superjavad14.workers.dev';
  })(),
  ENDPOINT_CHAT: '/api/chat',
  ENDPOINT_HEALTH: '/health',
  HISTORY_LIMIT: 12,          // حداکثر پیام‌های پیشین ارسالی برای زمینه
  REQUEST_TIMEOUT_MS: 90000, // هم‌تراز با مهلت‌های مستقل Worker و جلوگیری از انتظار بی‌پایان
  HEALTH_TIMEOUT_MS: 9000,
  WAITING_INTERVAL_MS: 3000,  // چرخش جمله‌های انتظار
  MAX_INPUT_HEIGHT: 168,
  THEME_KEY: 'rahbar-theme',
  PALETTE_KEY: 'dp-color-palette',
};

const MSG = {
  network: 'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی و دوباره تلاش کنید.',
  server: 'سرویس پاسخ‌گویی موقتاً در دسترس نیست. لطفاً کمی بعد دوباره تلاش کنید.',
  badRequest: 'پرسش به‌درستی به سرور نرسید. لطفاً دوباره تلاش کنید.',
  tooMany: 'شمار درخواست‌ها زیاد است. کمی صبر کنید و دوباره تلاش کنید.',
  emptyAnswer: 'پاسخ معتبری از سرور دریافت نشد.',
  timeout: 'زمان انتظار برای پاسخ به پایان رسید. سرویس ممکن است شلوغ باشد؛ دوباره تلاش کنید.',
};

/* جمله‌های تفننی وضعیت انتظار (صرفاً برای سرگرمی؛ گزارش واقعی مراحل مدل نیست) */
const WAITING_LINES = [
  'دارم سرنخ‌ها رو کنار هم می‌چینم...',
  'ببینیم اسناد چه می‌گویند!',
  'کمی فرصت بده، دارم فکر می‌کنم...',
  'دارم بین نوشته‌ها دنبال جواب می‌گردم...',
  'یک لحظه، هنوز به نتیجه نرسیدم!',
  'دارم موضوع رو از چند زاویه بررسی می‌کنم...',
  'پاسخ خوب عجله‌بردار نیست!',
  'انگار این سؤال ارزش کمی جست‌وجو داره!',
];

/* ── ابزارهای عمومی ───────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);

function toPersianDigits(value) {
  return String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* ── آیکون‌ها (SVG درون‌خطی یکپارچه) ───────────────────────────── */
const ICONS = {
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.6l1.7 6.4 6.4 1.7-6.4 1.7L12 21.4l-1.7-6.4-6.4-1.7 6.4-1.7z" fill="currentColor" stroke="none"/><path d="M7.2 16.6h9.6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4.5A2.5 2.5 0 0 1 2 12.5v-8A2.5 2.5 0 0 1 4.5 2h8A2.5 2.5 0 0 1 15 4.5V5"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5 10-10.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
  thumbUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v10"/><path d="M7 10l4.5-7c1.6 0 2.6 1.2 2.4 2.7L13 10h5.6c1.3 0 2.2 1.2 1.9 2.4l-1.6 6.5c-.2 1-1.1 1.6-2.1 1.6H7"/><rect x="3" y="10" width="4" height="10" rx="1"/></svg>',
  thumbDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 14V4"/><path d="M17 14l-4.5 7c-1.6 0-2.6-1.2-2.4-2.7L11 14H5.4c-1.3 0-2.2-1.2-1.9-2.4l1.6-6.5C5.3 4.1 6.2 3.5 7.2 3.5H17"/><rect x="17" y="14" width="4" height="10" rx="1" transform="rotate(180 19 19)"/></svg>',
  stopSquare: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2.5 20h19z"/><path d="M12 9.5v5"/><circle cx="12" cy="17.5" r=".4" fill="currentColor"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2.5H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5z"/><path d="M14 2.5V7.5h5"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  arrowNext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5l-7 7 7 7"/><path d="M4 12h16"/></svg>',
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9a5 5 0 0 1 0 6"/><path d="M19.5 6.5a9 9 0 0 1 0 11"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.6l1.7 6.4 6.4 1.7-6.4 1.7L12 21.4l-1.7-6.4-6.4-1.7 6.4-1.7z"/></svg>',
};

/* ════════════════════════════════════════════════════════════════
   وضعیت برنامه (فقط در حافظه؛ ذخیره گفتگو در مرورگر ممنوع است)
   ════════════════════════════════════════════════════════════════ */
const state = {
  activeAssistant: 'leader-current',
  messages: [],        // {role, content, status, refs, qtype, followups, feedback, error}
  conversationId: null,
  conversationCreatedAt: 0,
  busy: false,
  editingIndex: null,  // اندیس پیام کاربری که در حال ویرایش است
  abortCtrl: null,
  abortReason: null,
  healthCheckSeq: 0,
  healthCheckInFlight: false,
  waitTimer: null,
  lastWaitLine: -1,
  autoStick: true,     // چسبیدن به پایین هنگام پیمایش خودکار
};

/* ── ارجاع‌های DOM ─────────────────────────────────────────────── */
const dom = {
  shell: $('app-shell'),
  homeView: $('home-view'),
  brandHome: $('brand-home'),
  enterLeaderAssistant: $('enter-leader-assistant'),
  enterMartyrAssistant: $('enter-martyr-assistant'),
  startTitle: $('start-title'),
  martyrTag: $('martyr-experimental-tag'),
  heroMission: $('hero-mission'),
  readyGrid: $('ready-grid'),
  body: document.body,
  appBody: $('app-body'),
  startView: $('start-view'),
  chatView: $('chat-view'),
  messages: $('messages'),
  composer: $('composer'),
  input: $('question-input'),
  sendBtn: $('send-btn'),
  dock: $('composer-dock'),
  dockInner: document.querySelector('.composer-dock-inner'),
  startSlot: $('composer-slot-start'),
  editBanner: $('edit-banner'),
  editCancel: $('edit-cancel'),
  readyGrid: $('ready-grid'),
  themeToggle: $('theme-toggle'),
  metaThemeColor: $('meta-theme-color'),
  heroStats: $('hero-stats'),
  healthBtn: $('health-status'),
  healthLabel: $('health-label'),
  newChatBtn: $('new-chat-btn'),
  historyBtn: $('assistant-history-btn'),
};

/* ════════════════════════════════════════════════════════════════
   مدیریت تم: چهار رنگ‌بندی + حالت روشن / تاریک
   ════════════════════════════════════════════════════════════════ */
const PALETTE_META_COLORS = {
  green: { light: '#f6f7f5', dark: '#0f1513' },
  gray: { light: '#f3f3f1', dark: '#101010' },
  cream: { light: '#faf6ed', dark: '#211d17' },
  turquoise: { light: '#f0f8f7', dark: '#0b1a1b' },
};
const TREE_PALETTE_ASSETS = {
  green: { animated: './assets/knowledge-tree-green.svg', static: './assets/knowledge-tree-green-static.svg' },
  gray: { animated: './assets/knowledge-tree-charcoal.svg', static: './assets/knowledge-tree-charcoal-static.svg' },
  cream: { animated: './assets/knowledge-tree-cream.svg', static: './assets/knowledge-tree-cream-static.svg' },
  turquoise: { animated: './assets/knowledge-tree-turquoise.svg', static: './assets/knowledge-tree-turquoise-static.svg' },
};

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function currentPalette() {
  const stored = document.documentElement.getAttribute('data-palette') || '';
  if (Object.prototype.hasOwnProperty.call(PALETTE_META_COLORS, stored)) return stored;
  try {
    const saved = localStorage.getItem(CONFIG.PALETTE_KEY);
    if (Object.prototype.hasOwnProperty.call(PALETTE_META_COLORS, saved)) return saved;
  } catch (e) { /* storage may be unavailable */ }
  return 'green';
}

function syncMetaThemeColor() {
  const color = PALETTE_META_COLORS[currentPalette()][currentTheme()];
  if (dom.metaThemeColor) dom.metaThemeColor.setAttribute('content', color);
}

function showHeroTreeFallback() {
  const tree = $('dp-hero-art');
  const fallback = $('dp-hero-art-fallback');
  if (tree) { tree.hidden = true; tree.removeAttribute('src'); tree.dataset.pendingPaletteSrc = ''; }
  if (fallback) fallback.hidden = false;
}
function hideHeroTreeFallback() {
  const tree = $('dp-hero-art');
  const fallback = $('dp-hero-art-fallback');
  if (fallback) fallback.hidden = true;
  if (tree) tree.hidden = false;
}
function loadHeroTreeSource(src, palette, attempt = 1) {
  const tree = $('dp-hero-art');
  if (!tree) return;
  const requestId = String(Date.now()) + '-' + palette + '-' + src;
  tree.dataset.pendingPaletteSrc = requestId;
  tree.dataset.retryCount = String(attempt);
  const preload = new Image();
  preload.decoding = 'async';
  preload.onload = () => {
    if (tree.dataset.pendingPaletteSrc !== requestId) return;
    const commit = () => {
      if (tree.dataset.pendingPaletteSrc !== requestId) return;
      hideHeroTreeFallback();
      tree.src = src;
      tree.dataset.loadedPaletteSrc = src;
      tree.dataset.pendingPaletteSrc = '';
    };
    if (typeof preload.decode === 'function') preload.decode().then(commit).catch(commit);
    else commit();
  };
  preload.onerror = () => {
    if (tree.dataset.pendingPaletteSrc !== requestId) return;
    if (attempt < 5) {
      window.setTimeout(() => {
        if (tree.dataset.pendingPaletteSrc === requestId) loadHeroTreeSource(src, palette, attempt + 1);
      }, 250 * attempt);
    } else {
      tree.dataset.pendingPaletteSrc = '';
      showHeroTreeFallback();
    }
  };
  const separator = src.includes('?') ? '&' : '?';
  preload.src = src + separator + 'dp-retry=' + attempt + '-' + Date.now();
}
function updateHeroTreePalette(palette) {
  const tree = $('dp-hero-art');
  const assets = TREE_PALETTE_ASSETS[palette] || TREE_PALETTE_ASSETS.green;
  if (!tree || !assets) return;
  const nextSrc = tree.getAttribute('aria-pressed') === 'true' ? assets.static : assets.animated;
  tree.dataset.palette = palette;
  tree.dataset.animatedSrc = assets.animated;
  tree.dataset.staticSrc = assets.static;
  tree.dataset.fallbackTried = '';
  if (tree.dataset.loadedPaletteSrc === nextSrc && !tree.hidden) return;
  loadHeroTreeSource(nextSrc, palette, 1);
}
function installHeroTreeFallback() {
  const tree = $('dp-hero-art');
  if (!tree || tree.dataset.fallbackInstalled === 'true') return;
  tree.dataset.fallbackInstalled = 'true';
  tree.addEventListener('error', () => {
    if (tree.dataset.pendingPaletteSrc) return;
    const palette = tree.dataset.palette || currentPalette();
    const assets = TREE_PALETTE_ASSETS[palette] || TREE_PALETTE_ASSETS.green;
    const src = tree.getAttribute('src') || (tree.getAttribute('aria-pressed') === 'true' ? assets.static : assets.animated);
    loadHeroTreeSource(src, palette, 1);
  });
}

function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', normalized);
  try { localStorage.setItem(CONFIG.THEME_KEY, normalized); } catch (e) { /* storage may be unavailable */ }
  syncMetaThemeColor();
  if (dom.themeToggle) {
    const label = normalized === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک';
    dom.themeToggle.setAttribute('aria-label', label);
    dom.themeToggle.title = label;
  }
}

function applyPalette(palette) {
  const normalized = Object.prototype.hasOwnProperty.call(PALETTE_META_COLORS, palette) ? palette : 'green';
  document.documentElement.setAttribute('data-palette', normalized);
  try { localStorage.setItem(CONFIG.PALETTE_KEY, normalized); } catch (e) { /* storage may be unavailable */ }
  syncMetaThemeColor();
  updateHeroTreePalette(normalized);
  installHeroTreeFallback();
  return normalized;
}

dom.themeToggle.addEventListener('click', () => {
  applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
});

window.DaneshPajouhTheme = Object.freeze({ currentTheme, currentPalette, applyTheme, applyPalette });

applyTheme(currentTheme());
installHeroTreeFallback();
applyPalette(currentPalette());

/* ════════════════════════════════════════════════════════════════
   رندر Markdown (با پالایش امنیتی)
   ════════════════════════════════════════════════════════════════ */
function renderAnswerInto(container, rawMarkdown) {
  if (!rawMarkdown) { container.innerHTML = ''; return; }
  let html;
  try {
    html = window.marked.parse(rawMarkdown, { gfm: true, breaks: true });
  } catch (e) {
    html = '<p>' + escapeHtml(rawMarkdown).replace(/\n/g, '<br>') + '</p>';
  }
  const clean = window.DOMPurify.sanitize(html, {
    ADD_ATTR: ['target', 'rel', 'aria-hidden', 'dir', 'role', 'tabindex'],
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
  container.innerHTML = clean;
  postProcessMarkdown(container);
}

/* پس‌پردازش رندر: جدول، لینک، کد — برای RTL و موبایل */
function postProcessMarkdown(container) {
  /* جدول‌ها: در غلاف اسکرول‌شونده افقی مستقل قرار می‌گیرند */
  container.querySelectorAll('table').forEach((table) => {
    if (table.parentElement && table.parentElement.classList.contains('table-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  /* لینک‌ها: باز شدن در برگه جدید، ایمن */
  container.querySelectorAll('a[href]').forEach((a) => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer nofollow');
  });

  /* بلوک‌های کد: دکمه کپی */
  container.querySelectorAll('pre').forEach((pre) => {
    if (pre.querySelector('.code-copy')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy';
    btn.setAttribute('aria-label', 'کپی کد');
    btn.innerHTML = ICONS.copy;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const code = pre.querySelector('code');
      copyText(code ? code.innerText : pre.innerText, btn);
    });
    pre.appendChild(btn);
  });
}

/* ════════════════════════════════════════════════════════════════
   کپی در کلیپ‌بورد (با بازخورد بصری)
   ════════════════════════════════════════════════════════════════ */
async function copyText(text, button) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (e) {
    /* جایگزین برای مرورگرهای بدون Clipboard API */
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;direction:ltr';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e2) { ok = false; }
  }
  if (button) {
    const orig = button.innerHTML;
    const iconOnly = button.classList.contains('act-icon-only');
    const originalTitle = button.title;
    button.innerHTML = iconOnly
      ? (ok ? ICONS.check : ICONS.alert)
      : (ok ? ICONS.check + '<span>کپی شد</span>' : '<span>کپی نشد</span>');
    if (iconOnly) button.title = ok ? 'کپی شد' : 'کپی نشد';
    button.classList.add(ok ? 'is-done' : 'is-active');
    setTimeout(() => {
      button.innerHTML = orig;
      if (iconOnly) button.title = originalTitle;
      button.classList.remove('is-done', 'is-active');
    }, 1800);
  }
  return ok;
}

/* ════════════════════════════════════════════════════════════════
   ساخت پیام‌ها (DOM)
   ════════════════════════════════════════════════════════════════ */

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

/* ── پیام کاربر ── */
function buildUserMessage(msg) {
  const article = el('article', 'msg msg-user');
  const bubble = el('div', 'msg-bubble');
  bubble.dir = 'auto'; // تشخیص خودکار جهت متن فارسی/انگلیسی
  bubble.textContent = msg.content;
  article.appendChild(bubble);

  const actions = el('div', 'msg-actions');
  const copyBtn = el('button', 'act act-copy', ICONS.copy + '<span>کپی</span>');
  copyBtn.type = 'button';
  copyBtn.setAttribute('aria-label', 'کپی این پیام');
  copyBtn.addEventListener('click', () => copyText(msg.content, copyBtn));

  const editBtn = el('button', 'act act-edit', ICONS.edit + '<span>ویرایش</span>');
  editBtn.type = 'button';
  editBtn.setAttribute('aria-label', 'ویرایش این پیام');
  editBtn.addEventListener('click', () => startEdit(msg));

  actions.append(copyBtn, editBtn);
  article.appendChild(actions);
  msg.el = article;
  return article;
}

/* ── پیام دستیار (پوسته؛ محتوای آن بر اساس وضعیت پر می‌شود) ── */
function buildAssistantMessage(msg) {
  const article = el('article', 'msg msg-assistant');

  const head = el('div', 'msg-head');
  const assistantName = state.activeAssistant === 'leader-martyr' ? 'دستیار خط فکری رهبر شهید' :
    state.activeAssistant === 'emam' ? 'دستیار خط فکری امام خمینی' :
    state.activeAssistant === 'nahj' ? 'دستیار نهج‌البلاغه' : 'دستیار پژوهشی';
  head.innerHTML =
    '<span class="msg-avatar" aria-hidden="true">' + ICONS.star.replace('stroke-width="1.7"', 'stroke-width="1.9"') + '</span>' +
    '<span class="msg-name">' + assistantName + '</span>';

  if (msg.qtype) {
    const chip = el('span', 'chip-qtype');
    chip.textContent = msg.qtype;
    head.appendChild(chip);
  }
  if (msg.status === 'stopped') {
    head.appendChild(el('span', 'chip-status is-stopped', 'متوقف‌شده'));
  } else if (msg.status === 'incomplete') {
    head.appendChild(el('span', 'chip-status is-incomplete', 'ناقص'));
  }
  article.appendChild(head);

  const body = el('div', 'msg-body');
  article.appendChild(body);
  msg.el = article;
  msg.bodyEl = body;
  renderAssistantBody(msg);
  return article;
}

/* بدنه پیام دستیار بر اساس وضعیت */
function renderAssistantBody(msg) {
  const body = msg.bodyEl;
  body.innerHTML = '';

  if (msg.status === 'pending') {
    body.appendChild(buildPendingBody(msg));
    return;
  }

  if (msg.status === 'complete') {
    const md = el('div', 'md');
    renderAnswerInto(md, msg.content);
    body.appendChild(md);

    if (msg.versions && msg.versions.length > 1) body.appendChild(buildAnswerVersionNav(msg));
    if (msg.refs && msg.refs.length) body.appendChild(buildRefsSection(msg));
    if (msg.followups && msg.followups.length) body.appendChild(buildFollowupsSection(msg));
    body.appendChild(buildAssistantActions(msg));
    return;
  }

  if (msg.status === 'error') {
    body.appendChild(buildErrorBody(msg));
    return;
  }

  if (msg.status === 'stopped') {
    const box = el('div', 'stopped-body', ICONS.stopSquare + '<span>تولید پاسخ متوقف شد و پاسخی دریافت نشد.</span>');
    body.appendChild(box);
    body.appendChild(buildAssistantActions(msg));
    return;
  }
}

/* ── وضعیت انتظار ── */
function buildPendingBody(msg) {
  const wrap = el('div', 'pending-body');
  const dots = el('div', 'waiting-dots', '<i></i><i></i><i></i>');
  const line = el('p', 'waiting-line');
  line.textContent = nextWaitingLine();
  wrap.append(dots, line);
  msg.waitLineEl = line;
  return wrap;
}

function nextWaitingLine() {
  let i;
  do { i = Math.floor(Math.random() * WAITING_LINES.length); }
  while (i === state.lastWaitLine && WAITING_LINES.length > 1);
  state.lastWaitLine = i;
  return WAITING_LINES[i];
}

function startWaitingRotation(msg) {
  stopWaitingRotation();
  state.waitTimer = setInterval(() => {
    if (!msg.waitLineEl) return;
    msg.waitLineEl.classList.add('swap-out');
    setTimeout(() => {
      if (!msg.waitLineEl) return;
      msg.waitLineEl.textContent = nextWaitingLine();
      msg.waitLineEl.classList.remove('swap-out');
      msg.waitLineEl.classList.add('swap-in');
      setTimeout(() => msg.waitLineEl && msg.waitLineEl.classList.remove('swap-in'), 450);
    }, 320);
  }, CONFIG.WAITING_INTERVAL_MS);
}

function stopWaitingRotation() {
  if (state.waitTimer) { clearInterval(state.waitTimer); state.waitTimer = null; }
}

/* ── پیمایش میان نسخه‌های پاسخ ── */
function answerSnapshot(msg) {
  return {
    content: msg.content || '',
    refs: Array.isArray(msg.refs) ? msg.refs.slice() : [],
    qtype: msg.qtype || null,
    followups: Array.isArray(msg.followups) ? msg.followups.slice() : [],
    model: msg.model || null,
  };
}

function buildAnswerVersionNav(msg) {
  const versions = msg.versions || [];
  const total = versions.length;
  const current = Math.max(0, Math.min(msg.currentVersion || 0, total - 1));
  const nav = el('div', 'answer-version-nav');
  const label = el('span', 'answer-version-label',
    'پاسخ ' + toPersianDigits(current + 1) + ' از ' + toPersianDigits(total));
  const controls = el('div', 'answer-version-controls');
  const prev = el('button', 'answer-version-btn', '‹');
  prev.type = 'button';
  prev.title = 'پاسخ قبلی';
  prev.setAttribute('aria-label', 'نمایش پاسخ قبلی');
  prev.disabled = current <= 0;
  prev.addEventListener('click', () => showAnswerVersion(msg, current - 1));
  const count = el('span', 'answer-version-count', toPersianDigits(current + 1) + '/' + toPersianDigits(total));
  const next = el('button', 'answer-version-btn', '›');
  next.type = 'button';
  next.title = 'پاسخ بعدی';
  next.setAttribute('aria-label', 'نمایش پاسخ بعدی');
  next.disabled = current >= total - 1;
  next.addEventListener('click', () => showAnswerVersion(msg, current + 1));
  controls.append(prev, count, next);
  nav.append(label, controls);
  return nav;
}

function showAnswerVersion(msg, index) {
  if (state.busy || !msg.versions || index < 0 || index >= msg.versions.length) return;
  const version = msg.versions[index];
  msg.currentVersion = index;
  msg.content = version.content;
  msg.refs = version.refs.slice();
  msg.qtype = version.qtype;
  msg.followups = version.followups.slice();
  msg.model = version.model;
  msg.feedback = null;
  rebuildAssistantNode(msg);
}

/* ── بخش منابع (جمع‌شونده) ── */
function buildRefsSection(msg) {
  const section = el('div', 'msg-refs');

  const toggle = el('button', 'refs-toggle', ICONS.doc +
    '<span>منابع پاسخ</span>' + ICONS.chevron +
    '<span class="refs-count">' + toPersianDigits(msg.refs.length) + ' مورد</span>');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');

  const list = el('ul', 'refs-list');
  list.hidden = true;
  msg.refs.forEach((ref) => {
    const li = el('li', null, ICONS.doc);
    const content = el('div', 'ref-content');
    if (ref.url) {
      const link = document.createElement('a');
      link.href = ref.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer nofollow';
      link.textContent = ref.title;
      content.appendChild(link);
    } else {
      const title = document.createElement('span');
      title.textContent = ref.title;
      content.appendChild(title);
    }
    if (ref.type) {
      const kind = document.createElement('small');
      kind.textContent = ref.type;
      content.appendChild(kind);
    }
    li.appendChild(content);
    list.appendChild(li);
  });

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    list.hidden = open;
  });

  section.append(toggle, list);
  return section;
}

/* ── پرسش‌های پیشنهادی (فیلد مستقل؛ یک کلیک = ارسال مستقیم) ── */
function buildFollowupsSection(msg) {
  const wrap = el('div', 'msg-followups');
  msg.followups.forEach((q) => {
    const btn = el('button', 'followup-btn', ICONS.arrowNext);
    const span = el('span');
    span.textContent = q;
    btn.prepend(span);
    btn.type = 'button';
    btn.title = 'ارسال این پرسش';
    btn.addEventListener('click', () => {
      if (state.busy) return;
      sendMessage(q);
    });
    wrap.appendChild(btn);
  });
  return wrap;
}

/* ── عملیات پیام دستیار: کپی، بازتولید، پسندیدن، نپسندیدن ── */
function buildAssistantActions(msg) {
  const actions = el('div', 'msg-actions');

  if (msg.status === 'complete') {
    /* ترتیب آیکون‌ها: کپی، پسندیدن، نپسندیدن، خواندن صوتی، اشتراک */
    const copyBtn = el('button', 'act act-copy act-icon-only', ICONS.copy);
    copyBtn.type = 'button';
    copyBtn.setAttribute('aria-label', 'کپی متن پاسخ');
    copyBtn.title = 'کپی پاسخ';
    copyBtn.addEventListener('click', () => {
      /* متن خام Markdown کپی می‌شود تا قالب‌بندی حفظ شود */
      copyText(msg.content || '', copyBtn);
    });

    const upBtn = el('button', 'act act-up act-icon-only' + (msg.feedback === 'up' ? ' is-active' : ''), ICONS.thumbUp);
    upBtn.type = 'button';
    upBtn.setAttribute('aria-label', 'پسندیدن پاسخ');
    upBtn.setAttribute('aria-pressed', String(msg.feedback === 'up'));
    upBtn.title = 'پسندیدن';
    upBtn.addEventListener('click', () => setFeedback(msg, 'up'));

    const downBtn = el('button', 'act act-down is-down act-icon-only' + (msg.feedback === 'down' ? ' is-active' : ''), ICONS.thumbDown);
    downBtn.type = 'button';
    downBtn.setAttribute('aria-label', 'نپسندیدن پاسخ');
    downBtn.setAttribute('aria-pressed', String(msg.feedback === 'down'));
    downBtn.title = 'نپسندیدن';
    downBtn.addEventListener('click', () => openFeedbackDialog(msg));

    const readBtn = el('button', 'act act-read act-icon-only', ICONS.volume);
    readBtn.type = 'button';
    readBtn.setAttribute('aria-label', 'خواندن صوتی پاسخ با Gemini');
    readBtn.title = 'خواندن صوتی';
    readBtn.addEventListener('click', () => {
      if (window.DaneshPajouhVoice) window.DaneshPajouhVoice.speak(msg.content || '', readBtn);
      else toast('error', 'سرویس خواندن صوتی بارگذاری نشده است.');
    });

    const shareBtn = el('button', 'act act-share act-icon-only', ICONS.share);
    shareBtn.type = 'button';
    shareBtn.setAttribute('aria-label', 'ساخت کارت اشتراک‌گذاری پاسخ');
    shareBtn.title = 'اشتراک‌گذاری';
    shareBtn.addEventListener('click', () => {
      if (window.DaneshShareCard) window.DaneshShareCard.open({ text: msg.content || '', title: state.assistantName || 'دستیار پژوهشی' });
      else toast('error', 'قابلیت اشتراک‌گذاری بارگذاری نشده است.');
    });

    const regenBtn = el('button', 'act act-regen act-icon-only', ICONS.refresh);
    regenBtn.type = 'button';
    regenBtn.setAttribute('aria-label', 'تولید مجدد پاسخ');
    regenBtn.title = 'تولید مجدد پاسخ';
    regenBtn.addEventListener('click', () => {
      if (!state.busy) regenerateMessage(msg);
    });

    actions.append(copyBtn, upBtn, downBtn, readBtn, shareBtn, regenBtn);
  } else {
    /* در پیام‌های ناموفق، امکان تلاش دوباره حفظ می‌شود. */
    const regenBtn = el('button', 'act act-regen act-icon-only', ICONS.refresh);
    regenBtn.type = 'button';
    regenBtn.setAttribute('aria-label', msg.status === 'complete' ? 'تولید دوباره پاسخ' : 'ارسال دوباره پرسش');
    regenBtn.title = 'تلاش دوباره';
    regenBtn.addEventListener('click', () => {
      if (state.busy || state.messages.length < 2) return;
      regenerateMessage(msg);
    });
    actions.appendChild(regenBtn);
  }

  return actions;
}

function setFeedback(msg, kind, reason, details) {
  msg.feedback = kind;
  if (kind === 'up' || (kind === 'down' && reason)) {
    msg.feedbackReason = kind === 'down' ? reason : null;
    msg.feedbackDetails = kind === 'down' ? (details || '') : '';
    void sendFeedback(msg, kind, msg.feedbackReason, msg.feedbackDetails);
  }
  const root = msg.el;
  if (!root) return;
  const up = root.querySelector('.act-up');
  const down = root.querySelector('.act-down');
  if (up) { up.classList.toggle('is-active', msg.feedback === 'up'); up.setAttribute('aria-pressed', String(msg.feedback === 'up')); }
  if (down) { down.classList.toggle('is-active', msg.feedback === 'down'); down.setAttribute('aria-pressed', String(msg.feedback === 'down')); }
}

function createFeedbackId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 3 | 8)).toString(16);
  });
}

function getQuestionForAssistant(message) {
  const idx = state.messages.indexOf(message);
  for (let i = idx - 1; i >= 0; i--) {
    if (state.messages[i] && state.messages[i].role === 'user') return state.messages[i].content || '';
  }
  return '';
}

async function sendFeedback(message, rating, reason, details) {
  const question = getQuestionForAssistant(message);
  if (!question || !message.content) {
    toast('error', 'متن پرسش یا پاسخ برای ثبت بازخورد پیدا نشد.');
    return false;
  }
  message.feedbackId = message.feedbackId || createFeedbackId();
  try {
    const response = await fetch(CONFIG.API_BASE + '/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({
        feedback_id: message.feedbackId,
        rating: rating,
        reason: rating === 'down' ? reason : null,
        details: rating === 'down' ? String(details || '').slice(0, 800) : '',
        question: String(question).slice(0, 2000),
        answer_excerpt: String(message.content).slice(0, 2500),
        model: message.model || 'gemini-3.1-flash-lite'
      })
    });
    let result = null;
    try { result = await response.json(); } catch (e) { /* پاسخ غیر JSON */ }
    if (!response.ok || !result || result.stored !== true) {
      throw new Error((result && result.error) || 'سرور بازخورد را ذخیره نکرد.');
    }
    if (result.feedback_id) message.feedbackId = result.feedback_id;
    toast('success', rating === 'up' ? 'رأی مثبت شما ثبت شد.' : 'بازخورد شما برای بهبود کیفیت پاسخ‌ها ذخیره شد.');
    return true;
  } catch (error) {
    toast('error', (error && error.message) || 'ارسال بازخورد ناموفق بود. دوباره تلاش کنید.');
    return false;
  }
}

let pendingFeedbackMessage = null;
const feedbackDialog = document.getElementById('feedback-dialog');
const feedbackForm = document.getElementById('feedback-form');
const feedbackCancel = document.getElementById('feedback-cancel');

function openFeedbackDialog(msg) {
  if (!feedbackDialog || !feedbackForm) return;
  pendingFeedbackMessage = msg;
  feedbackForm.reset();
  const priorReason = msg.feedbackReason;
  if (priorReason) {
    const prior = feedbackForm.querySelector('input[name="feedback-reason"][value="' + CSS.escape(priorReason) + '"]');
    if (prior) prior.checked = true;
  }
  const details = feedbackForm.querySelector('#feedback-details');
  if (details) details.value = msg.feedbackDetails || '';
  if (typeof feedbackDialog.showModal === 'function') feedbackDialog.showModal();
  else {
    const reason = window.prompt('دلیل نپسندیدن پاسخ را بنویسید:');
    if (reason && reason.trim()) setFeedback(msg, 'down', 'other', reason.trim());
    pendingFeedbackMessage = null;
  }
}

if (feedbackForm) {
  feedbackForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!pendingFeedbackMessage) return;
    const selected = feedbackForm.querySelector('input[name="feedback-reason"]:checked');
    if (!selected) return;
    const details = feedbackForm.querySelector('#feedback-details');
    pendingFeedbackMessage.feedbackDetails = details ? details.value.trim() : '';
    setFeedback(pendingFeedbackMessage, 'down', selected.value, pendingFeedbackMessage.feedbackDetails);
    pendingFeedbackMessage = null;
    feedbackDialog.close();

  });
}

if (feedbackCancel && feedbackDialog) {
  feedbackCancel.addEventListener('click', () => feedbackDialog.close());
}
if (feedbackDialog) {
  feedbackDialog.addEventListener('click', (event) => {
    if (event.target === feedbackDialog) feedbackDialog.close();
  });
  feedbackDialog.addEventListener('close', () => { pendingFeedbackMessage = null; });
}

/* ── کارت خطا ── */
function buildErrorBody(msg) {
  const info = msg.error || {};
  const card = el('div', 'msg-error');
  const body = el('div', 'msg-error-body');

  const title = el('p', 'msg-error-title', info.message || MSG.server);
  body.appendChild(title);

  if (info.status) {
    const detail = el('p', 'msg-error-detail');
    detail.textContent = 'کد وضعیت سرور: HTTP ' + info.status;
    body.appendChild(detail);
  }

  const tech = [];
  if (info.providerStatus) tech.push('provider_status: ' + info.providerStatus);
  if (info.providerDetail) tech.push('provider_detail: ' + info.providerDetail);
  if (tech.length) {
    const det = el('details', 'tech-detail');
    const summary = el('summary');
    summary.textContent = 'جزئیات فنی';
    const pre = el('pre');
    pre.textContent = tech.join('\n');
    det.append(summary, pre);
    body.appendChild(det);
  }

  const retry = el('button', 'retry-btn', ICONS.refresh + '<span>تلاش مجدد</span>');
  retry.type = 'button';
  retry.addEventListener('click', () => {
    if (state.busy) return;
    retryMessage(msg);
  });
  body.appendChild(retry);

  card.append(el('span', null, ICONS.alert), body);
  return card;
}

/* ════════════════════════════════════════════════════════════════
   مشتری API
   ════════════════════════════════════════════════════════════════ */
function apiErrorForStatus(status) {
  if (status === 429) return MSG.tooMany;
  if (status === 400) return MSG.badRequest;
  return MSG.server;
}

async function requestChat(message, history, signal) {
  let res;
  try {
    res = await fetch(CONFIG.API_BASE + CONFIG.ENDPOINT_CHAT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: message, history: history, assistant: state.activeAssistant }),
      signal: signal,
    });
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.code === 20)) throw err;
    throw { message: MSG.network, cause: 'network' };
  }

  const raw = await res.text().catch(() => '');
  if (signal && signal.aborted) {
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }
  let data = null;
  try { data = JSON.parse(raw); } catch (e) { /* پاسخ غیر JSON */ }

  if (!res.ok || !data || (data.error && !('answer' in data) && !('response' in data))) {
    const persian = (data && data.error) || apiErrorForStatus(res.status);
    throw {
      message: persian,
      status: res.status,
      providerStatus: data ? data.provider_status : undefined,
      providerDetail: data ? data.provider_detail : undefined,
    };
  }

  const answer = typeof data.answer === 'string' ? data.answer : data.response;
  if (typeof answer !== 'string' || !answer.trim()) {
    throw { message: MSG.emptyAnswer, status: res.status };
  }
  data.answer = answer;
  return data;
}

/* ════════════════════════════════════════════════════════════════
   ساخت تاریخچه گفتگو برای API
   ════════════════════════════════════════════════════════════════ */
function buildHistory(uptoIndex) {
  const history = [];
  for (let i = 0; i < uptoIndex && i < state.messages.length; i++) {
    const m = state.messages[i];
    if (m.role === 'user' && m.content) {
      history.push({ role: 'user', content: m.content });
    } else if (m.role === 'assistant' && m.status === 'complete' && m.content) {
      history.push({ role: 'assistant', content: m.content });
    }
  }
  return history.slice(-CONFIG.HISTORY_LIMIT);
}

/* ════════════════════════════════════════════════════════════════
   جریان ارسال / دریافت
   ════════════════════════════════════════════════════════════════ */
function setBusy(busy) {
  state.busy = busy;
  dom.body.classList.toggle('is-busy', busy);
  dom.composer.classList.toggle('is-busy', busy);
  if (busy) {
    dom.sendBtn.setAttribute('aria-label', 'توقف پاسخ');
    dom.sendBtn.setAttribute('title', 'توقف تولید پاسخ');
    dom.sendBtn.setAttribute('type', 'button'); // جلوگیری از submit هنگام توقف
  } else {
    dom.sendBtn.setAttribute('aria-label', 'ارسال پرسش');
    dom.sendBtn.setAttribute('title', 'ارسال (Enter)');
    dom.sendBtn.setAttribute('type', 'submit');
  }
}

async function runAssistantTurn(assistantMsg, question, historyBase) {
  const ctrl = new AbortController();
  state.abortCtrl = ctrl;
  state.abortReason = null;
  const timeoutId = setTimeout(() => {
    if (state.abortCtrl === ctrl) {
      state.abortReason = 'timeout';
      ctrl.abort();
    }
  }, CONFIG.REQUEST_TIMEOUT_MS);
  startWaitingRotation(assistantMsg);
  scrollToBottom();

  try {
    const data = await requestChat(question, historyBase, ctrl.signal);

    assistantMsg.status = 'complete';
    assistantMsg.content = data.answer;
    assistantMsg.model = data.model || "gemini-3.1-flash-lite";
    assistantMsg.refs = normalizeRefs(data.references);
    assistantMsg.qtype = mapQuestionType(data.question_type);
    assistantMsg.followups = normalizeFollowups(data.follow_up_questions);
    if (assistantMsg._generatingVariant) {
      assistantMsg.versions = assistantMsg.versions || [];
      assistantMsg.versions.push(answerSnapshot(assistantMsg));
      assistantMsg.currentVersion = assistantMsg.versions.length - 1;
      assistantMsg._generatingVariant = false;
    }

    rebuildAssistantNode(assistantMsg);
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.code === 20 || err === 'aborted')) {
      if (state.abortReason === 'timeout') {
        assistantMsg.status = 'error';
        assistantMsg.error = { message: MSG.timeout };
        if (!dom.input.value.trim()) dom.input.value = question;
      } else {
        assistantMsg.status = 'stopped';
        assistantMsg.content = null;
      }
      rebuildAssistantNode(assistantMsg);
    } else {
      assistantMsg.status = 'error';
      assistantMsg.error = err && err.message ? err : { message: MSG.server };
      if (err && (err.status || err.providerStatus || err.providerDetail)) {
        assistantMsg.error = {
          message: err.message || MSG.server,
          status: err.status,
          providerStatus: err.providerStatus,
          providerDetail: err.providerDetail,
        };
      }
      rebuildAssistantNode(assistantMsg);

      /* حفظ متن پرسش کاربر هنگام خطا */
      if (!dom.input.value.trim()) dom.input.value = question;
    }
  } finally {
    clearTimeout(timeoutId);
    stopWaitingRotation();
    if (state.abortCtrl === ctrl) {
      state.abortCtrl = null;
      state.abortReason = null;
    }
    setBusy(false);
    autoGrowInput();
    scrollToBottom();
    dom.input.focus({ preventScroll: true });
    void persistAssistantConversation();
  }
}

/* تبدیل references به فهرست عنوان‌های یکتا (بدون عنوان ساختگی) */
function safeReferenceUrl(value, officialOnly) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim(), window.location.href);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    if (officialOnly) {
      const allowed = state.activeAssistant === 'emam'
        ? (url.hostname === 'emam.com' || url.hostname.endsWith('.emam.com'))
        : (url.hostname === 'khamenei.ir' || url.hostname.endsWith('.khamenei.ir'));
      if (!allowed) return '';
    }
    return url.href;
  } catch (e) {
    return '';
  }
}

function normalizeRefs(refs) {
  if (!Array.isArray(refs)) return [];
  const seen = new Set();
  const out = [];
  refs.forEach((item) => {
    let title = '';
    let type = '';
    let url = '';
    if (typeof item === 'string') {
      title = item;
    } else if (item && typeof item === 'object') {
      title = item.title || item.document_title || item.doc_title || item.name || item.document || item.source || '';
      type = item.type || item.kind || '';
      url = safeReferenceUrl(item.url || item.link || '', state.activeAssistant === 'leader-martyr' || state.activeAssistant === 'emam');
    }
    title = String(title || '').replace(/\s+/g, ' ').trim();
    if (!title) return;
    const key = title.replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLocaleLowerCase('fa');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ title, type: String(type || '').trim(), url });
  });
  return out;
}

function normalizeFollowups(followups) {
  if (!Array.isArray(followups)) return [];
  const seen = new Set();
  const out = [];
  followups.forEach((item) => {
    const raw = typeof item === 'string' ? item : (item && typeof item === 'object' ? (item.question || item.text || '') : '');
    const text = String(raw || '').replace(/\s+/g, ' ').trim();
    if (text.length < 4) return;
    const key = text.toLocaleLowerCase('fa');
    if (!seen.has(key) && out.length < 3) { seen.add(key); out.push(text); }
  });
  return out;
}

const QUESTION_TYPE_LABELS = {
  conceptual: 'مفهومی', concept: 'مفهومی', semantic: 'مفهومی',
  explicit: 'عبارت صریح', direct: 'مستقیم', exact: 'عبارت صریح',
  latest: 'آخرین موضع', latest_position: 'آخرین موضع', recent: 'آخرین موضع',
  analytical: 'تحلیلی', analysis: 'تحلیلی', comparison: 'تطبیقی', comparative: 'تطبیقی',
  factual: 'واقع‌محور', general: 'عمومی', timeline: 'زمان‌محور', summary: 'خلاصه',
};

function mapQuestionType(value) {
  const raw = String(value || '').trim();
  return raw ? (QUESTION_TYPE_LABELS[raw.toLowerCase()] || raw) : null;
}

function rebuildAssistantNode(msg) {
  const oldNode = msg.el; /* گره پیشین پیش از ساخته‌شدن گره جدید ذخیره می‌شود */
  const article = buildAssistantMessage(msg);
  if (oldNode && oldNode.parentNode) {
    oldNode.parentNode.replaceChild(article, oldNode);
  } else {
    dom.messages.appendChild(article);
  }
  scrollToBottom();
}

/* ════════════════════════════════════════════════════════════════
   ارسال پیام (تازه، آماده، پیشنهادی یا ویرایش‌شده)
   ════════════════════════════════════════════════════════════════ */
function ensureChatView() {
  if (dom.chatView.hidden) {
    dom.chatView.hidden = false;
    dom.startView.hidden = true;
    attachComposer('dock');
    dom.dock.classList.remove('is-empty');
  }
}

function sendMessage(question) {
  if (state.busy) return;
  const text = String(question || '').replace(/\s+$/g, '').replace(/^\s+/, '');
  if (!text) { shakeComposer(); return; }

  ensureChatView();
  cancelEdit(true);

  const userMsg = { role: 'user', content: text, status: 'complete' };
  state.messages.push(userMsg);
  dom.messages.appendChild(buildUserMessage(userMsg));

  const assistantMsg = {
    role: 'assistant', content: null, status: 'pending',
    refs: [], qtype: null, followups: [], feedback: null,
  };
  state.messages.push(assistantMsg);
  dom.messages.appendChild(buildAssistantMessage(assistantMsg));
  void persistAssistantConversation();

  dom.input.value = '';
  autoGrowInput();
  setBusy(true);

  const historyBase = buildHistory(state.messages.length - 2);
  runAssistantTurn(assistantMsg, text, historyBase);
}

/* ── بازتولید: همان پرسش پیشین، جایگزینی پاسخ در همان جایگاه ── */
function regenerateMessage(targetMsg) {
  if (state.busy) return;
  const idx = state.messages.indexOf(targetMsg);
  if (idx < 1) return;

  /* یافتن پرسش کاربر پیش از این پاسخ */
  let qIdx = idx - 1;
  while (qIdx >= 0 && state.messages[qIdx].role !== 'user') qIdx--;
  if (qIdx < 0) return;
  const question = state.messages[qIdx].content;

  if (!Array.isArray(targetMsg.versions)) {
    targetMsg.versions = [answerSnapshot(targetMsg)];
    targetMsg.currentVersion = 0;
  } else if (targetMsg.status === 'complete' && targetMsg.content) {
    const current = targetMsg.currentVersion || 0;
    if (!targetMsg.versions[current] || targetMsg.versions[current].content !== targetMsg.content) {
      targetMsg.versions.splice(current + 1, 0, answerSnapshot(targetMsg));
      targetMsg.currentVersion = current + 1;
    }
  }
  targetMsg._generatingVariant = true;
  targetMsg.status = 'pending';
  targetMsg.content = null;
  targetMsg.refs = [];
  targetMsg.qtype = null;
  targetMsg.followups = [];
  targetMsg.error = null;
  targetMsg.feedback = null;
  rebuildAssistantNode(targetMsg);

  setBusy(true);
  const historyBase = buildHistory(qIdx);
  runAssistantTurn(targetMsg, question, historyBase);
}

/* ── تلاش مجدد پس از خطا ── */
function retryMessage(targetMsg) {
  const idx = state.messages.indexOf(targetMsg);
  if (idx < 1) return;
  let qIdx = idx - 1;
  while (qIdx >= 0 && state.messages[qIdx].role !== 'user') qIdx--;
  if (qIdx < 0) return;
  const question = state.messages[qIdx].content;

  targetMsg.status = 'pending';
  targetMsg.error = null;
  rebuildAssistantNode(targetMsg);
  setBusy(true);
  const historyBase = buildHistory(qIdx);
  runAssistantTurn(targetMsg, question, historyBase);
}

/* ════════════════════════════════════════════════════════════════
   ویرایش پیام کاربر
   ════════════════════════════════════════════════════════════════ */
function startEdit(userMsg) {
  if (state.busy) return;
  const idx = state.messages.indexOf(userMsg);
  if (idx < 0) return;

  state.editingIndex = idx;
  dom.input.value = userMsg.content;
  autoGrowInput();
  dom.editBanner.hidden = false;
  dom.input.focus();
  scrollToBottom();
}

function cancelEdit(silent) {
  state.editingIndex = null;
  dom.editBanner.hidden = true;
  if (!silent) { dom.input.value = ''; autoGrowInput(); }
}

/* ارسال پس از ویرایش: پرسش ویرایش‌شده + جایگزینی همان جفت پرسش/پاسخ؛
   سایر پیام‌های گفتگو دست‌نخورده می‌مانند */
function submitEdit(newText) {
  const idx = state.editingIndex;
  if (idx === null || idx === undefined) return false;
  const userMsg = state.messages[idx];
  if (!userMsg || userMsg.role !== 'user') return false;

  /* ویرایش یک پرسش، پاسخ آن و همه پیام‌های بعدی را از تاریخچه حذف می‌کند؛
     پاسخ‌های بعدی به متن پرسش قبلی وابسته‌اند و نباید در زمینه جدید باقی بمانند. */
  const removedMessages = state.messages.splice(idx + 1);
  removedMessages.forEach((message) => {
    if (message.el && message.el.parentNode) message.el.parentNode.removeChild(message.el);
  });
  userMsg.content = newText;
  const oldUserNode = userMsg.el;
  const rebuiltUser = buildUserMessage(userMsg);
  if (oldUserNode && oldUserNode.parentNode) oldUserNode.parentNode.replaceChild(rebuiltUser, oldUserNode);
  else dom.messages.appendChild(rebuiltUser);

  const nextIdx = idx + 1;
  state.editingIndex = null;
  dom.editBanner.hidden = true;

  const assistantMsg = {
    role: 'assistant', content: null, status: 'pending',
    refs: [], qtype: null, followups: [], feedback: null,
  };

  /* درج پاسخ جدید بلافاصله پس از پیام کاربر */
  state.messages.splice(nextIdx, 0, assistantMsg);
  if (userMsg.el && userMsg.el.nextSibling) {
    dom.messages.insertBefore(buildAssistantMessage(assistantMsg), userMsg.el.nextSibling);
  } else {
    dom.messages.appendChild(buildAssistantMessage(assistantMsg));
  }

  dom.input.value = '';
  autoGrowInput();
  setBusy(true);
  const historyBase = buildHistory(idx);
  runAssistantTurn(assistantMsg, newText, historyBase);
  return true;
}

dom.editCancel.addEventListener('click', () => cancelEdit(false));

/* ════════════════════════════════════════════════════════════════
   کادر ورودی
   ════════════════════════════════════════════════════════════════ */
function autoGrowInput() {
  const ta = dom.input;
  ta.style.height = 'auto';
  const h = Math.min(ta.scrollHeight, CONFIG.MAX_INPUT_HEIGHT);
  ta.style.height = h + 'px';
  ta.style.overflowY = ta.scrollHeight > CONFIG.MAX_INPUT_HEIGHT ? 'auto' : 'hidden';
}

function shakeComposer() {
  dom.composer.classList.remove('is-shake');
  void dom.composer.offsetWidth; /* راه‌اندازی مجدد انیمیشن */
  dom.composer.classList.add('is-shake');
  dom.input.focus({ preventScroll: true });
}

dom.input.addEventListener('input', autoGrowInput);

dom.input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (state.busy) return; /* جلوگیری از ارسال هم‌زمان */
    dom.composer.requestSubmit();
  }
  if (event.key === 'Escape' && state.editingIndex !== null) {
    cancelEdit(false);
  }
});

dom.composer.addEventListener('submit', (event) => {
  event.preventDefault();
  if (state.busy) return;

  const text = dom.input.value.trim();
  if (!text) { shakeComposer(); return; }

  if (state.editingIndex !== null) {
    if (!submitEdit(text)) { shakeComposer(); }
    return;
  }
  sendMessage(text);
});

/* دکمه ارسال / توقف */
dom.sendBtn.addEventListener('click', (event) => {
  if (state.busy) {
    event.preventDefault();
    event.stopPropagation();
    stopGeneration();
  }
});

/* توقف واقعی تولید پاسخ: لغو درخواست تا حد ممکن به سرور منتقل می‌شود */
function stopGeneration() {
  if (!state.busy) return;
  if (state.abortCtrl) { state.abortReason = 'user'; state.abortCtrl.abort(); }
  stopWaitingRotation();
}

/* ════════════════════════════════════════════════════════════════
   پرسش‌های آماده
   ════════════════════════════════════════════════════════════════ */
dom.readyGrid.addEventListener('click', (event) => {
  const chip = event.target.closest('.ready-chip');
  if (!chip || state.busy) return;
  const question = chip.textContent.trim();
  if (question) sendMessage(question);
});

/* ════════════════════════════════════════════════════════════════
   جابه‌جایی کادر ورودی (صفحه آغازین ↔ پایین گفتگو)
   ════════════════════════════════════════════════════════════════ */
function attachComposer(where) {
  if (where === 'start') {
    dom.startSlot.appendChild(dom.composer);
    dom.dock.classList.add('is-empty');
  } else {
    dom.dockInner.insertBefore(dom.composer, dom.editBanner);
    dom.dock.classList.remove('is-empty');
  }
}

/* ════════════════════════════════════════════════════════════════
   پیمایش و چسبیدن به پایین
   ════════════════════════════════════════════════════════════════ */
function scrollToBottom(force) {
  if (!force && !state.autoStick) return;
  requestAnimationFrame(() => {
    dom.appBody.scrollTo({ top: dom.appBody.scrollHeight, behavior: force ? 'auto' : 'smooth' });
  });
}

dom.appBody.addEventListener('scroll', () => {
  const nearBottom = dom.appBody.scrollHeight - dom.appBody.scrollTop - dom.appBody.clientHeight < 160;
  state.autoStick = nearBottom;
}, { passive: true });

/* ════════════════════════════════════════════════════════════════
   صفحه‌کلید موبایل: کادر ورودی همیشه دیده شود
   ════════════════════════════════════════════════════════════════ */
if (window.visualViewport) {
  let keyboardOpen = false;
  const onVpChange = () => {
    const kb = Math.max(0, window.innerHeight - window.visualViewport.height);
    if (kb > 60 && !keyboardOpen) {
      keyboardOpen = true;
      dom.shell.style.height = window.visualViewport.height + 'px';
      scrollToBottom(true);
    } else if (kb <= 60 && keyboardOpen) {
      keyboardOpen = false;
      dom.shell.style.height = '';
    }
  };
  window.visualViewport.addEventListener('resize', onVpChange);
}

/* ════════════════════════════════════════════════════════════════
   وضعیت سرویس از /health — فقط دسترسی به API را نشان می‌دهد، نه سلامت مدل
   ════════════════════════════════════════════════════════════════ */
function setHealthState(value) {
  if (!dom.healthBtn || !dom.healthLabel) return;
  const labels = { checking: 'در حال بررسی…', online: 'سرویس در دسترس', offline: 'عدم اتصال' };
  dom.healthBtn.dataset.state = value;
  dom.healthLabel.textContent = labels[value] || labels.offline;
  dom.healthBtn.setAttribute(
    'aria-label',
    'وضعیت اتصال API: ' + (labels[value] || labels.offline) + '؛ بررسی خودکار هر ۵ ثانیه؛ برای بررسی دوباره لمس کنید'
  );
  dom.healthBtn.title = 'وضعیت اتصال: ' + (labels[value] || labels.offline);
}

async function checkHealth(manual) {
  if (!dom.healthBtn || (state.healthCheckInFlight && !manual)) return;
  const sequence = ++state.healthCheckSeq;
  state.healthCheckInFlight = true;
  setHealthState('checking');
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), CONFIG.HEALTH_TIMEOUT_MS);
  try {
    const response = await fetch(CONFIG.API_BASE + CONFIG.ENDPOINT_HEALTH, { cache: 'no-store', signal: ctrl.signal });
    let payload = null;
    try { payload = await response.json(); } catch (e) { /* پاسخ غیر JSON */ }
    if (sequence !== state.healthCheckSeq) return;
    const online = response.ok && !!payload && payload.ok !== false;
    setHealthState(online ? 'online' : 'offline');
    if (manual) toast(online ? 'success' : 'error', online ? 'مسیر سلامت API پاسخ مثبت داد.' : 'سرویس سلامت پاسخ موفقی نداد.');
  } catch (e) {
    if (sequence === state.healthCheckSeq) setHealthState('offline');
    if (manual && sequence === state.healthCheckSeq) toast('error', 'اتصال به سرویس برقرار نشد.');
  } finally {
    clearTimeout(timeout);
    if (sequence === state.healthCheckSeq) state.healthCheckInFlight = false;
  }
}

/* ════════════════════════════════════════════════════════════════
   جابه‌جایی میان صفحه اصلی دانش‌پژوه و دستیار فعال
   گفتگو و وضعیت جاری در حافظه حفظ می‌شود؛ هیچ مسیر API تغییر نمی‌کند.
   ════════════════════════════════════════════════════════════════ */
function showHomeView() {
  dom.shell.dataset.view = 'home';
  if (dom.historyBtn) dom.historyBtn.hidden = true;
  dom.homeView.hidden = false;
  dom.startView.hidden = true;
  dom.chatView.hidden = true;
  if (window.location.search) window.history.replaceState({}, '', window.location.pathname);
  dom.appBody.scrollTo({ top: 0, behavior: 'auto' });
}

function showAssistantView(assistantId) {
  const nextAssistant = ['leader-martyr','emam','nahj'].includes(assistantId) ? assistantId : 'leader-current';
  if (dom.historyBtn) dom.historyBtn.hidden = false;
  if (state.activeAssistant !== nextAssistant) {
    state.activeAssistant = nextAssistant;
    state.conversationId = null;
    state.conversationCreatedAt = 0;
    state.messages = [];
    dom.messages.innerHTML = '';
    state.editingIndex = null;
    dom.editBanner.hidden = true;
    dom.input.value = '';
  }
  const isMartyr = state.activeAssistant === 'leader-martyr';
  const isEmam = state.activeAssistant === 'emam';
  const isNahj = state.activeAssistant === 'nahj';
  if (dom.startTitle) dom.startTitle.textContent = isMartyr ? 'خط فکری رهبر شهید' : isEmam ? 'خط فکری امام خمینی' : isNahj ? 'نهج‌البلاغه' : 'خط فکری رهبر انقلاب';
  if (dom.martyrTag) dom.martyrTag.hidden = !isMartyr;
  if (dom.heroMission) dom.heroMission.textContent = isMartyr
    ? 'دستیار پژوهشی مستقل با جست‌وجوی زنده در آرشیو رسمی khamenei.ir؛ پاسخ‌ها فقط بر پایه صفحات رسمی و قابل بررسی ارائه می‌شوند.'
    : isEmam ? 'دستیار پژوهشی با جست‌وجوی زنده در آرشیو رسمی emam.com؛ پاسخ‌ها بر پایه صفحات بازیابی‌شده و قابل بررسی ارائه می‌شوند.'
    : isNahj ? 'پژوهش در متن عربی و ترجمه فارسی نهج‌البلاغه با استفاده از شرح‌ها برای فهم بهتر؛ ارجاع پاسخ‌ها فقط به خطبه، نامه یا حکمت متن اصلی است.'
    : 'دستیار پژوهشی فارسی برای گفت‌وگو بر پایه منابع گردآوری‌شده؛ پاسخ‌ها مستند به همان اسناد ارائه می‌شوند.';
  if (dom.readyGrid) {
    const prompts = isMartyr
      ? ['مبانی فکری ایشان درباره عدالت چیست؟','دیدگاه ایشان درباره استقلال کشور چه بود؟','مهم‌ترین محورهای بیانیه گام دوم چیست؟','دیدگاه ایشان درباره علم و پیشرفت چه بود؟','رابطه مردم‌سالاری و اسلام در اندیشه ایشان چیست؟']
      : isEmam ? ['دیدگاه امام خمینی درباره عدالت اجتماعی چیست؟','نظر ایشان درباره استقلال و آزادی چه بود؟','دیدگاه امام درباره حکومت اسلامی چیست؟','امام درباره مستضعفان چه می‌گفتند؟','نقش مردم در اندیشه سیاسی امام چیست؟']
      : isNahj ? ['امام علی(ع) عدالت را چگونه توصیف می‌کند؟','مهم‌ترین ویژگی‌های کارگزار شایسته در نهج‌البلاغه چیست؟','در نهج‌البلاغه درباره حقوق مردم چه آمده است؟','حکمت‌های نهج‌البلاغه درباره صبر و خشم چه می‌گویند؟','مفهوم حکومت و مسئولیت در نامه ۵۳ چیست؟']
      : ['دیدگاه رهبر درباره وفاق ملی چیست؟','نظر رهبر درباره اقتصاد و تولید چیست؟','آخرین پیام درباره دانش‌آموزان چیست؟','مفهوم عدالت در اندیشه رهبر چیست؟','مهم‌ترین توصیه‌ها به مسئولان چیست؟'];
    Array.from(dom.readyGrid.querySelectorAll('button')).forEach((button, i) => { if (prompts[i]) button.textContent = prompts[i]; });
  }
  dom.shell.dataset.view = 'assistant';
  dom.homeView.hidden = true;
  if (state.messages.length) {
    dom.startView.hidden = true;
    dom.chatView.hidden = false;
    attachComposer('dock');
    dom.dock.classList.remove('is-empty');
  } else {
    dom.startView.hidden = false;
    dom.chatView.hidden = true;
    attachComposer('start');
    dom.dock.classList.add('is-empty');
  }
  if (window.location.search) window.history.replaceState({}, '', window.location.pathname);
  dom.appBody.scrollTo({ top: 0, behavior: 'auto' });
}


async function refreshNahjStatus() {
  const button = $('enter-nahj-assistant');
  const status = button && button.closest('.assistant-card')?.querySelector('.assistant-status');
  if (!status) return;
  try {
    const response = await fetch(CONFIG.API_BASE + '/health/nahj', {
      cache: 'no-store',
      signal: AbortSignal.timeout(CONFIG.HEALTH_TIMEOUT_MS),
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.ok) {
      status.className = 'assistant-status is-ready';
      status.innerHTML = '<i aria-hidden="true"></i>فعال';
    } else {
      status.className = 'assistant-status is-soon';
      status.textContent = 'در انتظار بارگذاری منابع';
    }
  } catch (_) {
    status.className = 'assistant-status is-soon';
    status.textContent = 'وضعیت منابع نامشخص';
  }
}

async function openNahjAssistant() {
  const button = $('enter-nahj-assistant');
  if (button) button.disabled = true;
  try {
    const response = await fetch(CONFIG.API_BASE + '/health/nahj', {
      cache: 'no-store',
      signal: AbortSignal.timeout(CONFIG.HEALTH_TIMEOUT_MS),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      toast('info', 'منابع نهج‌البلاغه هنوز به پایگاه داده منتقل نشده‌اند؛ پس از تکمیل بارگذاری دوباره تلاش کنید.');
      return;
    }
    showAssistantView('nahj');
  } catch (_) {
    toast('error', 'بررسی آمادگی دستیار نهج‌البلاغه ممکن نشد. اتصال اینترنت را بررسی کنید.');
  } finally {
    if (button) button.disabled = false;
  }
}


async function persistAssistantConversation() {
  if (!window.DaneshLocalHistory || !state.messages.length) return;
  const messages = state.messages
    .filter(message => message && (message.role === 'user' || (message.role === 'assistant' && message.status === 'complete')))
    .map(message => ({
      role: message.role,
      content: String(message.content || ''),
      status: message.status || 'complete',
      refs: Array.isArray(message.refs) ? message.refs : [],
      qtype: message.qtype || null,
      followups: Array.isArray(message.followups) ? message.followups : [],
      model: message.model || null
    }));
  if (!messages.some(message => message.role === 'user')) return;
  if (!state.conversationId) state.conversationId = window.DaneshLocalHistory.id();
  if (!state.conversationCreatedAt) state.conversationCreatedAt = Date.now();
  const firstQuestion = messages.find(message => message.role === 'user');
  try {
    await window.DaneshLocalHistory.save({
      id: state.conversationId,
      type: 'assistant',
      assistantId: state.activeAssistant,
      title: (firstQuestion.content || 'گفت‌وگو').slice(0, 100),
      createdAt: state.conversationCreatedAt,
      messages
    });
  } catch (error) {
    console.warn('local_assistant_history_save_failed', String(error).slice(0, 120));
  }
}

function openAssistantHistory() {
  if (!window.DaneshLocalHistory) {
    toast('error', 'ذخیره‌ساز سابقه بارگذاری نشده است.');
    return;
  }
  window.DaneshLocalHistory.open({
    type: 'assistant',
    assistantId: state.activeAssistant,
    onSelect: record => {
      if (state.busy) return;
      state.conversationId = record.id;
      state.conversationCreatedAt = record.createdAt || Date.now();
      state.messages = (record.messages || []).filter(message =>
        message && (message.role === 'user' || (message.role === 'assistant' && message.status === 'complete'))
      ).map(message => ({
        role: message.role,
        content: String(message.content || ''),
        status: message.role === 'user' ? 'complete' : 'complete',
        refs: Array.isArray(message.refs) ? message.refs : [],
        qtype: message.qtype || null,
        followups: Array.isArray(message.followups) ? message.followups : [],
        model: message.model || null,
        feedback: null
      }));
      dom.messages.innerHTML = '';
      state.messages.forEach(message => {
        dom.messages.appendChild(message.role === 'user' ? buildUserMessage(message) : buildAssistantMessage(message));
      });
      dom.startView.hidden = true;
      dom.chatView.hidden = false;
      attachComposer('dock');
      dom.dock.classList.remove('is-empty');
      dom.appBody.scrollTo({ top: dom.appBody.scrollHeight, behavior: 'auto' });
      state.autoStick = true;
    }
  });
}

/* ════════════════════════════════════════════════════════════════
   آغاز گفت‌وگوی تازه — سابقهٔ قبلی در IndexedDB باقی می‌ماند
   ════════════════════════════════════════════════════════════════ */
function startNewChat() {
  if (state.busy) {
    toast('info', 'ابتدا پاسخ جاری را متوقف کنید.');
    return;
  }
  if (!state.messages.length) {
    dom.input.focus({ preventScroll: true });
    return;
  }
  const confirmed = window.confirm('گفت‌وگوی فعلی پاک شود و گفت‌وگوی تازه‌ای آغاز شود؟');
  if (!confirmed) return;
  state.messages = [];
  state.conversationId = null;
  state.conversationCreatedAt = 0;
  state.editingIndex = null;
  dom.messages.innerHTML = '';
  dom.chatView.hidden = true;
  dom.startView.hidden = false;
  attachComposer('start');
  dom.dock.classList.add('is-empty');
  dom.editBanner.hidden = true;
  dom.input.value = '';
  autoGrowInput();
  state.autoStick = true;
  dom.appBody.scrollTo({ top: 0, behavior: 'auto' });
  dom.input.focus({ preventScroll: true });
}

dom.brandHome && dom.brandHome.addEventListener('click', (event) => {
  event.preventDefault();
  showHomeView();
});
dom.enterLeaderAssistant && dom.enterLeaderAssistant.addEventListener('click', () => showAssistantView('leader-current'));
dom.enterMartyrAssistant && dom.enterMartyrAssistant.addEventListener('click', () => showAssistantView('leader-martyr'));
$('enter-emam-assistant') && $('enter-emam-assistant').addEventListener('click', () => showAssistantView('emam'));
$('enter-nahj-assistant') && $('enter-nahj-assistant').addEventListener('click', openNahjAssistant);

dom.healthBtn && dom.healthBtn.addEventListener('click', () => checkHealth(true));
dom.newChatBtn && dom.newChatBtn.addEventListener('click', startNewChat);
dom.historyBtn && dom.historyBtn.addEventListener('click', openAssistantHistory);

/* ════════════════════════════════════════════════════════════════
   راه‌اندازی
   ════════════════════════════════════════════════════════════════ */
attachComposer('start');
autoGrowInput();
checkHealth(false);
window.setInterval(() => checkHealth(false), 5000);
refreshNahjStatus();
const initialAssistant = new URLSearchParams(window.location.search).get('assistant');
if (['leader-martyr','nahj'].includes(initialAssistant)) showAssistantView(initialAssistant);
