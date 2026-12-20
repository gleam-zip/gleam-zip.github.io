/* 그림꽃집 서브페이지 공통 — 모바일 메뉴 토글 + 조용한 스크롤 리빌 (홈과 동일) */
window.ggMenu(document.getElementById('menuToggle'), document.getElementById('mobileMenu'), 'show', true);

(function () {
  var root = document.documentElement;
  var items = document.querySelectorAll('.gg-sub .reveal');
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
