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

  /* Back-to-top button — created in JS so index.html keeps its text nodes untouched */
  (function () {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'to-top';
    btn.setAttribute('aria-label', '맨 위로 이동');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5"></path><path d="M6 11l6-6 6 6"></path></svg>';
    document.body.appendChild(btn);

    var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var update = function () {
      btn.classList.toggle('is-visible', window.scrollY > 420);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    btn.addEventListener('click', function () {
      var reduced = reduceMq && reduceMq.matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    });
  })();

  /* Scroll reveal — below-the-fold blocks fade up once as they enter the view.
     Content stays visible unless JS adds html.js-reveal; hero is never hidden. */
  (function () {
    var targets = Array.prototype.slice.call(document.querySelectorAll(
      '.statement-in, .sec-head, .program, .mode, .director-figure, .director-copy, ' +
      '.reviews-summary, .review-card, .tuition, .branch'
    ));
    if (!targets.length) return;

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) return;

    targets.forEach(function (el) { el.setAttribute('data-reveal', ''); });
    document.documentElement.classList.add('js-reveal');

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

    targets.forEach(function (el) { io.observe(el); });

    /* Safety net: anything sitting inside or above the viewport (e.g. after a
       jump to #booking) is shown even if the observer never fires for it. */
    window.setTimeout(function () {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      targets.forEach(function (el) {
        if (el.classList.contains('is-in')) return;
        if (el.getBoundingClientRect().top < vh) {
          el.classList.add('is-in');
          io.unobserve(el);
        }
      });
    }, 1500);
  })();
})();
