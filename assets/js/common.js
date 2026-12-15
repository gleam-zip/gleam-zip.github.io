(function () {
  'use strict';
  var floating = document.getElementById('gg7-floating');
  var footer = document.querySelector('footer');
  if (floating && footer && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      floating.classList.toggle('gg-tucked', entries[0].isIntersecting);
    }).observe(footer);
  }
  window.ggSeoulDate = function (now) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now || new Date()); }
    catch (e) { var d = new Date((now || new Date()).getTime() + 9 * 3600 * 1000); return d.toISOString().slice(0, 10); }
  };
  document.querySelectorAll('[data-gg-notice]').forEach(function (n) {
    var today = window.ggSeoulDate(), s = n.getAttribute('data-start'), e = n.getAttribute('data-end');
    n.hidden = !((!s || s <= today) && (!e || e >= today));
  });
  window.ggData = function () {
    var el = document.getElementById('gg-data');
    try { return el ? JSON.parse(el.textContent) : {}; } catch (e) { return {}; }
  };
})();
window.ggModal = function (overlay, closeBtn, openClass) {
  'use strict';
  var last = null;
  function focusables() { return Array.prototype.slice.call(overlay.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter(function (x) { return x.offsetParent !== null; }); }
  function open() { last = document.activeElement; overlay.classList.add(openClass); overlay.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; closeBtn.focus(); }
  function close() { if (!overlay.classList.contains(openClass)) return; overlay.classList.remove(openClass); overlay.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; if (last && last.focus) last.focus(); }
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function (e) {
    if (!overlay.classList.contains(openClass)) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') {
      var f = focusables(); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  return { open: open, close: close };
};
window.ggMenu = function (button, nav, openClass, iconSwap) {
  'use strict';
  if (!button || !nav) return;
  function set(open) {
    nav.classList.toggle(openClass, open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    if (iconSwap) button.textContent = open ? '×' : '☰';
  }
  button.addEventListener('click', function () { set(!nav.classList.contains(openClass)); });
  nav.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { set(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains(openClass)) { set(false); button.focus(); } });
};
(function () {
  'use strict';
  if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var videos = document.querySelectorAll('video[autoplay]');
  Array.prototype.forEach.call(videos, function (v) {
    v.removeAttribute('autoplay');
    if (v.pause) { try { v.pause(); } catch (e) {} }
    v.controls = true;
  });
})();
