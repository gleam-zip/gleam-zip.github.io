(function () {
  'use strict';
  var data = window.ggData();
  var root = document.querySelector('.site-reviews');
  if (!root) return;
  var grid = root.querySelector('[data-rg-grid]');
  var counter = root.querySelector('.rg-resulttext');
  var moreWrap = root.querySelector('[data-rg-more-wrap]');
  var more = root.querySelector('[data-rg-more]');
  var empty = root.querySelector('[data-rg-empty]');
  var platform = root.querySelector('[data-rg-platform]');
  var viewer = root.querySelector('[data-rg-lightbox]');
  var expanded = root.querySelector('[data-rg-expanded]');
  var viewLabel = root.querySelector('[data-rg-lightbox-label]');
  var state = { branch: 'all', source: 'all', page: 0, pages: 1, total: 0, items: [], token: 0 };
  var lightboxIndex = -1, lastTrigger = null, everHadAny = null;

  function el(tag, cls, txt) { var x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; }
  function feedUrl(page) { return '/data/reviews/' + data.service + '/' + state.branch + '-' + state.source + '/' + page + '.json'; }

  function makeCard(item, index) {
    var card = el('article', 'rg-card');
    var head = el('div', 'rg-card-head');
    head.append(el('span', 'rg-card-source', data.sources[item.source] || '기타'), el('span', 'rg-card-branch', data.branches[item.branch] || ''));
    card.append(head);
    var button = el('button', 'rg-card-preview'); button.type = 'button';
    button.setAttribute('aria-label', (data.branches[item.branch] || '') + ' ' + (data.sources[item.source] || '') + ' 후기 이미지 크게 보기');
    var img = el('img'); img.src = item.thumb; img.loading = 'lazy'; img.decoding = 'async'; img.alt = item.alt;
    if (item.w && item.h) { img.width = item.w; img.height = item.h; }
    button.append(img);
    button.addEventListener('click', function () { openLightbox(index, button); });
    card.append(button);
    var foot = el('div', 'rg-card-footer'); foot.append(el('span', '', item.date || '캡처 원본'), el('span', '', '확대 보기 ↗'));
    card.append(foot);
    return card;
  }
  function renderCounter() {
    counter.replaceChildren(el('strong', '', state.items.length + ' / ' + state.total), document.createTextNode(' 개의 후기'));
  }
  function load(reset) {
    if (reset) { state.page = 0; state.items = []; grid.replaceChildren(); }
    var token = ++state.token, next = state.page + 1;
    more.disabled = true;
    return fetch(feedUrl(next), { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (feed) {
      if (token !== state.token) return;
      state.page = feed.page; state.pages = feed.pages; state.total = feed.total;
      var start = state.items.length;
      feed.items.forEach(function (it, i) { state.items.push(it); grid.append(makeCard(it, start + i)); });
      if (everHadAny === null && state.branch === 'all' && state.source === 'all') everHadAny = feed.total > 0;
      empty.textContent = everHadAny === false ? '등록된 후기를 준비하고 있어요. 그동안 카카오톡이나 예약 채널에서 편하게 문의해 주세요.' : '선택한 조건에 해당하는 후기가 없어요. 다른 조건을 선택해 보세요.';
      empty.hidden = state.total > 0;
      moreWrap.hidden = state.page >= state.pages;
      renderCounter();
    }).catch(function () {
      if (token !== state.token) return;
      empty.textContent = '후기를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'; empty.hidden = false; moreWrap.hidden = true;
      counter.textContent = '';
    }).then(function () { more.disabled = false; });
  }

  root.querySelectorAll('[data-rg-branch]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.branch = b.dataset.rgBranch;
      root.querySelectorAll('[data-rg-branch]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      load(true);
    });
  });
  platform.addEventListener('change', function () { state.source = platform.value; load(true); });
  more.addEventListener('click', function () { load(false); });

  function show(n) {
    var it = state.items[n]; if (!it) return;
    lightboxIndex = n;
    expanded.src = it.src;
    expanded.alt = it.alt + ' (크게 보기)';
    viewLabel.textContent = (n + 1) + ' / ' + state.items.length + ' · ' + (data.sources[it.source] || '') + ' · ' + (data.branches[it.branch] || '');
  }
  function openLightbox(n, trigger) {
    lastTrigger = trigger; viewer.hidden = false; show(n);
    try { history.pushState({ ggLightbox: true }, ''); } catch (e) { /* 무시 */ }
    document.body.style.overflow = 'hidden';
    root.querySelector('[data-rg-close]').focus();
  }
  function closeLightbox(fromHistory) {
    if (viewer.hidden) return;
    if (fromHistory !== true && history.state && history.state.ggLightbox) { history.back(); return; }
    viewer.hidden = true; document.body.style.overflow = ''; expanded.removeAttribute('src');
    if (lastTrigger && lastTrigger.isConnected) lastTrigger.focus();
  }
  function step(dir) { if (!state.items.length) return; show((lightboxIndex + dir + state.items.length) % state.items.length); }
  root.querySelector('[data-rg-close]').addEventListener('click', function () { closeLightbox(); });
  root.querySelector('[data-rg-prev]').addEventListener('click', function () { step(-1); });
  root.querySelector('[data-rg-next]').addEventListener('click', function () { step(1); });
  viewer.addEventListener('click', function (e) { if (e.target === viewer) closeLightbox(); });
  document.addEventListener('keydown', function (e) {
    if (viewer.hidden) return;
    if (e.key === 'Escape') { closeLightbox(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
    else if (e.key === 'Tab') {
      var f = Array.prototype.slice.call(viewer.querySelectorAll('button'));
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  window.addEventListener('popstate', function () { closeLightbox(true); });

  load(true);
})();
