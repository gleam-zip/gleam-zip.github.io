/* 그림꽃집 미술공방 preview — lightweight interactions (no dependencies) */
(function () {
  'use strict';

  var topbar = document.getElementById('topbar');
  if (topbar) {
    var onScroll = function () {
      topbar.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* Scroll-spy for header nav + mobile tab bar */
  var ids = ['classes', 'regular', 'director', 'reviews', 'booking'];
  var links = Array.prototype.slice.call(document.querySelectorAll('[data-nav]'));
  var sections = ids
    .map(function (id) { return document.getElementById(id); })
    .filter(Boolean);

  function setCurrent(id) {
    links.forEach(function (a) {
      a.classList.toggle('is-current', a.getAttribute('data-nav') === id);
    });
  }

  function updateSpy() {
    var probe = (topbar ? topbar.offsetHeight : 0) + window.innerHeight * 0.32;
    var current = null;
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= probe) current = sections[i].id;
    }
    var doc = document.documentElement;
    if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) {
      current = sections[sections.length - 1].id;
    }
    if (current) setCurrent(current);
    else setCurrent(null);
  }

  var ticking = false;
  function requestSpy() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      ticking = false;
      updateSpy();
    });
  }
  window.addEventListener('scroll', requestSpy, { passive: true });
  window.addEventListener('resize', requestSpy);
  updateSpy();

  /* Tap a nav link: switch active state right away */
  links.forEach(function (a) {
    a.addEventListener('click', function () {
      setCurrent(a.getAttribute('data-nav'));
    });
  });
})();
