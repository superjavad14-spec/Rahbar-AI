/* toast(kind, text) — kind: 'success' | 'error' | 'info'
   app.js این تابع را صدا می‌زند ولی در نسخه اصلی تعریف نشده است (ReferenceError).
   این فایل مستقل است و app.js را تغییر نمی‌دهد؛ برای حذف، فقط تگ <script> آن را بردارید. */
(function () {
  var stack = null;
  window.toast = function (kind, text) {
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    var node = document.createElement('div');
    node.className = 'toast is-' + (kind === 'success' || kind === 'error' ? kind : 'info');
    node.textContent = String(text || '');
    stack.appendChild(node);
    setTimeout(function () {
      node.style.transition = 'opacity .3s';
      node.style.opacity = '0';
      setTimeout(function () { node.remove(); }, 320);
    }, 3600);
  };
})();