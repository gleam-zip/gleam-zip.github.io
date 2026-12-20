window.ggMenu(document.getElementById('menuToggle'), document.getElementById('mobileMenu'), 'show', true);

/* 스크롤 리빌 — 아래쪽 섹션을 한 번만 조용히 페이드업 (히어로는 대상 아님) */
(function () {
  var root = document.documentElement;
  var items = document.querySelectorAll('#site-home .reveal');
  if (!items.length || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      io.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  root.classList.add('reveal-ready');
  items.forEach(function (el) { io.observe(el); });
})();
