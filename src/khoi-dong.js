// Chèn thẳng vào <head> của hai trang khi build (vite.config.ts), chạy trước mọi thứ.
// File của bản cũ đã bị xoá trên máy chủ (HTML còn nằm trong bộ nhớ đệm): tải lại một lần để lấy bản mới, khỏi trang trắng.
addEventListener('error', function (e) {
  var t = e.target;
  if (!t || !(t.src && t.tagName === 'SCRIPT' || t.rel === 'stylesheet') || document.readyState === 'complete' || !navigator.onLine) return;
  try {
    if (Date.now() - (+sessionStorage.getItem('tlct.taiLai') || 0) < 60000) return;
    sessionStorage.setItem('tlct.taiLai', Date.now());
  } catch (_) { return; }
  fetch(location.pathname, { cache: 'reload' }).then(function () { location.reload(); });
}, true);
// Đăng ký phần chạy khi mất mạng; vài giây sau, lúc máy rảnh, lưu nốt các trang chưa mở tới.
if ('serviceWorker' in navigator) addEventListener('load', function () { setTimeout(function () {
  navigator.serviceWorker.register(__SW__).then(function () { return navigator.serviceWorker.ready; }).then(function (r) {
    var c = navigator.connection || {};
    if (!c.saveData && !/2g/.test(c.effectiveType || '')) setTimeout(function () { r.active.postMessage('luu-truoc'); }, 6000);
  }).catch(function () {});
}, 3000); });
