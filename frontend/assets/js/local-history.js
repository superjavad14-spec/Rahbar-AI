/* Local, browser-only conversation history for Danesh-Pajouh. */
(() => {
  'use strict';
  const DB_NAME = 'danesh-pajouh-local';
  const DB_VERSION = 1;
  const STORE = 'conversations';
  let dbPromise = null;

  function openDb() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('مرورگر از ذخیره‌سازی محلی پشتیبانی نمی‌کند.'));
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
          store.createIndex('type', 'type', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('بازکردن حافظه محلی ناموفق بود.'));
      request.onblocked = () => reject(new Error('حافظه محلی در برگه دیگری در حال به‌روزرسانی است.'));
    });
    return dbPromise;
  }

  function id() {
    return window.crypto && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'dp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  async function save(record) {
    const db = await openDb();
    const now = Date.now();
    const value = Object.assign({}, record, {
      id: record.id || id(),
      createdAt: Number(record.createdAt) || now,
      updatedAt: now
    });
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value);
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error || new Error('ذخیره گفت‌وگو ناموفق بود.'));
      tx.onabort = () => reject(tx.error || new Error('ذخیره گفت‌وگو لغو شد.'));
    });
  }

  async function list(type, assistantId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).getAll();
      request.onsuccess = () => {
        const rows = (request.result || []).filter(item =>
          (!type || item.type === type) && (!assistantId || item.assistantId === assistantId)
        );
        rows.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(rows.slice(0, 100));
      };
      request.onerror = () => reject(request.error || new Error('خواندن سابقه گفت‌وگو ناموفق بود.'));
    });
  }

  async function get(recordId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(recordId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('خواندن گفت‌وگو ناموفق بود.'));
    });
  }

  async function remove(recordId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(recordId);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('حذف گفت‌وگو ناموفق بود.'));
    });
  }

  let dialog;
  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'dp-history-dialog';
    dialog.setAttribute('aria-labelledby', 'dp-history-title');
    document.body.appendChild(dialog);
    return dialog;
  }

  function closeDialog() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  async function open(options) {
    const opts = options || {};
    const target = ensureDialog();
    target.replaceChildren();
    const header = document.createElement('header');
    header.className = 'dp-history-head';
    const title = document.createElement('h2');
    title.id = 'dp-history-title';
    title.textContent = opts.type === 'debate' ? 'سابقه مناظره و مباحثه' : 'سابقه گفت‌وگوها';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'dp-history-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'بستن سابقه');
    close.addEventListener('click', closeDialog);
    header.append(title, close);

    const listNode = document.createElement('div');
    listNode.className = 'dp-history-list';
    target.append(header, listNode);
    try {
      const records = await list(opts.type, opts.assistantId);
      if (!records.length) {
        const empty = document.createElement('p');
        empty.className = 'dp-history-empty';
        empty.textContent = 'هنوز گفت‌وگویی در این بخش ذخیره نشده است.';
        listNode.appendChild(empty);
      }
      records.forEach(record => {
        const item = document.createElement('article');
        item.className = 'dp-history-item';
        const copy = document.createElement('div');
        copy.className = 'dp-history-copy';
        const name = document.createElement('strong');
        name.textContent = record.title || 'گفت‌وگوی بدون عنوان';
        const meta = document.createElement('small');
        const date = new Date(record.updatedAt || record.createdAt || Date.now());
        meta.textContent = date.toLocaleString('fa-IR') + ' · ' +
          (record.type === 'debate' ? (record.mode === 'auto' ? 'مباحثه ربات‌ها' : 'مناظره') : 'دستیار پژوهشی');
        copy.append(name, meta);
        const actions = document.createElement('div');
        actions.className = 'dp-history-actions';
        const restore = document.createElement('button');
        restore.type = 'button';
        restore.className = 'dp-history-open';
        restore.textContent = 'بازکردن';
        restore.addEventListener('click', () => {
          closeDialog();
          if (typeof opts.onSelect === 'function') opts.onSelect(record);
        });
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'dp-history-delete';
        del.textContent = 'حذف';
        del.addEventListener('click', async () => {
          if (!window.confirm('این گفت‌وگو از حافظه همین مرورگر حذف شود؟')) return;
          try {
            await remove(record.id);
            item.remove();
            if (!listNode.children.length) {
              const empty = document.createElement('p');
              empty.className = 'dp-history-empty';
              empty.textContent = 'سابقه‌ای باقی نمانده است.';
              listNode.appendChild(empty);
            }
          } catch (error) {
            if (typeof window.toast === 'function') window.toast('error', error.message);
          }
        });
        actions.append(restore, del);
        item.append(copy, actions);
        listNode.appendChild(item);
      });
    } catch (error) {
      const failure = document.createElement('p');
      failure.className = 'dp-history-empty';
      failure.textContent = error.message || 'خواندن سابقه ممکن نشد.';
      listNode.appendChild(failure);
    }
    if (typeof target.showModal === 'function') {
      if (!target.open) target.showModal();
    } else target.setAttribute('open', '');
  }

  window.DaneshLocalHistory = { id, save, list, get, remove, open };
})();
