/* ورود و مدیریت نشست حساب کاربری ایتا برای Rahbar-AI */
(function () {
  'use strict';

  var API_BASE = 'https://rahbar-ai-api.superjavad14.workers.dev';
  var SESSION_KEY = 'rahbar-eitaa-session-v1';
  var SESSION_TTL_FALLBACK = 14 * 24 * 60 * 60 * 1000;
  var $ = function (id) { return document.getElementById(id); };

  var dialog = $('account-dialog');
  var trigger = $('account-trigger');
  var loginView = $('account-login-view');
  var profileView = $('account-profile-view');
  var primaryButton = $('account-login-primary');
  var contactButton = $('account-login-contact');
  var fallback = $('account-fallback');
  var statusLine = $('account-status');
  var profileStatus = $('account-profile-status');
  var currentUser = null;
  var busy = false;

  if (!dialog || !trigger || !primaryButton) return;

  function setStatus(node, text, kind) {
    if (!node) return;
    node.textContent = text || '';
    node.className = 'account-status' + (kind ? ' is-' + kind : '');
  }

  function setBusy(value) {
    busy = !!value;
    loginView.classList.toggle('is-loading', busy);
    primaryButton.disabled = busy;
    contactButton.disabled = busy;
    primaryButton.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  function eitaaWebApp() {
    return window.Eitaa && window.Eitaa.WebApp ? window.Eitaa.WebApp : null;
  }

  function readSession() {
    try {
      var stored = localStorage.getItem(SESSION_KEY);
      if (!stored) return null;
      var parsed = JSON.parse(stored);
      if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null;
      if (parsed.expiresAt && Date.now() >= parsed.expiresAt) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveSession(data) {
    if (!data || typeof data.token !== 'string' || !data.user) {
      throw new Error('پاسخ ورود از سرور کامل نیست.');
    }
    var expiresAt = Number(data.expires_at || 0) * 1000;
    if (!expiresAt || !Number.isFinite(expiresAt)) expiresAt = Date.now() + SESSION_TTL_FALLBACK;
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      token: data.token,
      expiresAt: expiresAt
    }));
    renderProfile(data.user);
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    currentUser = null;
    profileView.hidden = true;
    loginView.hidden = false;
    trigger.removeAttribute('data-authenticated');
    trigger.setAttribute('aria-label', 'حساب کاربری');
    trigger.title = 'حساب کاربری';
  }

  function renderProfile(user) {
    currentUser = user;
    loginView.hidden = true;
    profileView.hidden = false;
    trigger.dataset.authenticated = 'true';
    trigger.setAttribute('aria-label', 'حساب کاربری متصل');
    trigger.title = 'حساب کاربری متصل';
    var displayName = user.display_name || user.username || 'کاربر ایتا';
    $('account-profile-name').textContent = displayName;
    $('account-avatar').textContent = Array.from(displayName.trim())[0] || 'ر';
    $('account-profile-id').textContent = user.eitaa_user_id || '—';
    $('account-profile-method').textContent = user.auth_method === 'contact' ? 'اشتراک شماره ایتا' : 'داده امن ایتا';
    var phoneRow = $('account-phone-row');
    phoneRow.hidden = !user.phone_number;
    $('account-profile-phone').textContent = user.phone_number || '—';
    setStatus(profileStatus, '', 'info');
  }

  function openDialog() {
    if (window.DaneshPajouhNavigation) window.DaneshPajouhNavigation.navigate('/Setting/Account');
    if (currentUser) setStatus(profileStatus, 'حساب شما فعال است.', 'success');
  }

  function closeDialog() {
    if (window.DaneshPajouhNavigation) window.DaneshPajouhNavigation.navigate('/Setting');
  }

  async function apiRequest(path, body, token) {
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    var response = await fetch(API_BASE + path, {
      method: body === null ? 'GET' : 'POST',
      headers: headers,
      body: body === null ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit'
    });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var error = new Error(data.error || 'درخواست ورود انجام نشد.');
      error.status = response.status;
      error.fallbackAvailable = data.fallback_available === true;
      throw error;
    }
    return data;
  }

  async function loginPrimary() {
    if (busy) return;
    var webApp = eitaaWebApp();
    var initData = webApp && typeof webApp.initData === 'string' ? webApp.initData.trim() : '';
    if (!initData) {
      setStatus(statusLine, 'داده ورود اصلی در دسترس نیست. اگر داخل برنامک ایتا هستید، روش جایگزین را امتحان کنید.', 'error');
      fallback.hidden = !(webApp && typeof webApp.requestContact === 'function');
      return;
    }
    setBusy(true);
    fallback.hidden = true;
    setStatus(statusLine, 'در حال بررسی امن هویت شما از طریق ایتا…', 'info');
    try {
      var result = await apiRequest('/api/auth/eitaa', { initData: initData });
      saveSession(result);
      setStatus(profileStatus, 'ورود با موفقیت انجام شد.', 'success');
    } catch (error) {
      setStatus(statusLine, error.message || 'اعتبارسنجی اصلی ناموفق بود.', 'error');
      fallback.hidden = !(webApp && typeof webApp.requestContact === 'function');
    } finally {
      setBusy(false);
    }
  }

  async function completeContactLogin(rawResponse) {
    if (busy) return;
    if (typeof rawResponse !== 'string' || !rawResponse.trim()) {
      setStatus(statusLine, 'داده امضاشده شماره از ایتا دریافت نشد. دوباره تلاش کنید.', 'error');
      return;
    }
    setBusy(true);
    setStatus(statusLine, 'در حال اعتبارسنجی امضای داده تماس در سرور…', 'info');
    try {
      var result = await apiRequest('/api/auth/contact', { contactData: rawResponse });
      saveSession(result);
      setStatus(profileStatus, 'شماره تأییدشده و حساب شما متصل شد.', 'success');
    } catch (error) {
      setStatus(statusLine, error.message || 'ورود با روش جایگزین ناموفق بود.', 'error');
      fallback.hidden = false;
    } finally {
      setBusy(false);
    }
  }

  function loginWithContact() {
    if (busy) return;
    var webApp = eitaaWebApp();
    if (!webApp || typeof webApp.requestContact !== 'function') {
      setStatus(statusLine, 'اشتراک شماره فقط در نسخه‌ای از ایتا که از requestContact پشتیبانی کند در دسترس است.', 'error');
      return;
    }
    setStatus(statusLine, 'درخواست اشتراک شماره در ایتا باز می‌شود…', 'info');
    try {
      webApp.requestContact(function (shared, data) {
        if (!shared) {
          setStatus(statusLine, 'اشتراک شماره لغو شد؛ هیچ شماره‌ای ذخیره نشد.', 'info');
          return;
        }
        var response = data && typeof data.response === 'string' ? data.response :
          (typeof data === 'string' ? data : '');
        completeContactLogin(response);
      });
    } catch (error) {
      setStatus(statusLine, 'باز کردن درخواست شماره در ایتا ناموفق بود. دوباره تلاش کنید.', 'error');
    }
  }

  async function restoreSession() {
    var session = readSession();
    if (session) {
      try {
        var result = await apiRequest('/api/auth/me', null, session.token);
        if (result && result.user) {
          renderProfile(result.user);
          return;
        }
        clearSession();
      } catch (error) {
        clearSession();
      }
    }

    /* When launched inside Eitaa, authenticate immediately from signed initData.
       Contact sharing remains an explicit, user-approved fallback only. */
    var webApp = eitaaWebApp();
    var initData = webApp && typeof webApp.initData === 'string' ? webApp.initData.trim() : '';
    if (initData) {
      await loginPrimary();
      if (!currentUser) {
        dialog.hidden = false;
        fallback.hidden = !(webApp && typeof webApp.requestContact === 'function');
      }
    } else {
      setStatus(statusLine, 'برای ورود خودکار، دانش‌پژوه را از داخل برنامک ایتا باز کنید.', 'info');
      fallback.hidden = !(webApp && typeof webApp.requestContact === 'function');
    }
  }

  trigger.addEventListener('click', openDialog);
  $('account-close').addEventListener('click', closeDialog);
  primaryButton.addEventListener('click', loginPrimary);
  contactButton.addEventListener('click', loginWithContact);
  $('account-logout').addEventListener('click', async function () {
    if (busy) return;
    var button = this;
    var session = readSession();
    button.disabled = true;
    try {
      if (session && session.token) {
        await apiRequest('/api/auth/logout', {}, session.token);
      }
      clearSession();
      setStatus(statusLine, 'از حساب خارج شدید. نشست در سرور نیز بسته شد.', 'success');
    } catch (error) {
      clearSession();
      setStatus(statusLine, 'توکن از این مرورگر پاک شد، اما لغو نشست در سرور تأیید نشد. در این حالت نشست ممکن است تا پایان اعتبار باقی بماند.', 'error');
    } finally {
      button.disabled = false;
    }
  });

  var webApp = eitaaWebApp();
  if (webApp && typeof webApp.ready === 'function') {
    try { webApp.ready(); } catch (e) {}
  }
  restoreSession();
})();