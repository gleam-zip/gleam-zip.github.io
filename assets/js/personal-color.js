(function () {
  'use strict';
  var data = window.ggData();
  var $ = function (id) { return document.getElementById(id); };
  window.ggMenu($('menuTrigger'), $('mobileMenu'), 'show', true);

  var seasons = {
    spring: { name: 'WARM & BRIGHT · SPRING', desc: '맑고 생기 있는 웜톤 컬러 예시', c: ['#f5ae94', '#f5d6a1', '#b6d99c', '#9cc9c1', '#f29cb0'], num: '01' },
    summer: { name: 'SOFT & LIGHT · SUMMER', desc: '맑고 부드러운 쿨톤 컬러 예시', c: ['#eebfd6', '#c7b7e5', '#a8c5d9', '#c5d9d4', '#e3c6dc'], num: '02' },
    autumn: { name: 'WARM & DEEP · AUTUMN', desc: '차분하고 깊이 있는 웜톤 컬러 예시', c: ['#a96b5b', '#c59b63', '#868755', '#8f7069', '#c37c6b'], num: '03' },
    winter: { name: 'COOL & CLEAR · WINTER', desc: '선명하고 대비가 있는 쿨톤 컬러 예시', c: ['#e65d92', '#493a83', '#4065af', '#b6c4cc', '#552c57'], num: '04' }
  };
  document.querySelectorAll('[data-season]').forEach(function (b) {
    if (!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      var v = seasons[b.dataset.season];
      document.querySelectorAll('[data-season]').forEach(function (x) { var on = x === b; x.classList.toggle('selected', on); x.setAttribute('aria-pressed', String(on)); });
      $('paletteSwatches').querySelectorAll('div').forEach(function (x, i) { x.style.background = v.c[i]; });
      $('paletteName').textContent = v.name; $('paletteDesc').textContent = v.desc;
      document.querySelector('.palette-title span:last-child').textContent = v.num + ' / 04';
    });
  });

  var KEY = { '죽전점': 'jukjeon', '야탑점': 'yatap' };
  var KO = { jukjeon: '죽전점', yatap: '야탑점' };
  var COLOR_PHOTO = { jukjeon: { src: '/assets/photos/branch-color-jukjeon.webp', alt: '그림꽃집 죽전점 퍼스널컬러 드레이핑 공간' }, yatap: { src: '/assets/photos/branch-color-yatap.webp', alt: '그림꽃집 야탑점 퍼스널컬러 드레이핑 공간' } };
  function colorBookingUrl(b) { var r = (data.routes.color || {})[b] || {}; return r.status === 'link' ? r.url : ''; }
  function setPlace(place) {
    var b = KEY[place], info = data.branches[b]; if (!info) return;
    $('branchVisual').dataset.place = place;
    $('branchLabel').textContent = info.eyebrow;
    $('branchName').textContent = info.title;
    $('branchDescription').textContent = info.desc;
    $('branchPills').replaceChildren.apply($('branchPills'), info.points.map(function (label) { var s = document.createElement('span'); s.textContent = label; return s; }));
    var cta = $('branchCta');
    var bookUrl = colorBookingUrl(b);
    if (bookUrl) { cta.href = bookUrl; cta.target = '_blank'; cta.rel = 'noopener noreferrer'; cta.textContent = KO[b] + ' 네이버 예약하기 ↗'; }
    else { cta.href = '/reservation/?service=color&branch=' + b + '#gg7-booking-form'; cta.removeAttribute('target'); cta.removeAttribute('rel'); cta.textContent = '선택한 지점 예약 안내 ↗'; }
    var photo = COLOR_PHOTO[b];
    if (photo) { $('branchPhoto').src = photo.src; $('branchPhoto').alt = photo.alt; }
    $('branchSmall').textContent = info.address || '※ 주소·주차 안내는 지점 상세 페이지에서 확인해 주세요.';
    document.querySelectorAll('[data-place]:not(#branchVisual)').forEach(function (x) { var on = x.dataset.place === place; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)); });
  }
  document.querySelectorAll('button[data-place]').forEach(function (b) { b.addEventListener('click', function () { setPlace(b.dataset.place); }); });
  setPlace('죽전점');

  var modal = window.ggModal($('modal'), $('closeDialog'), 'show');
  var tiers = {}; (data.tiers || []).forEach(function (t) { tiers[t.id] = t; });
  document.querySelectorAll('[data-program-detail]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = tiers[b.dataset.programDetail]; if (!t) return;
      $('modalEyebrow').textContent = 'PROGRAM DETAILS';
      $('modalTitle').textContent = t.label;
      $('modalIntro').textContent = '그림꽃집 퍼스널컬러 프로그램 소개';
      var holder = $('detailBody'); holder.replaceChildren();
      var ul = document.createElement('ul'); ul.className = 'detail-list';
      (t.details || []).forEach(function (s) { var li = document.createElement('li'); li.textContent = s; ul.appendChild(li); });
      holder.appendChild(ul);
      if (t.options && t.options.length) {
        var sub = document.createElement('p'); sub.className = 'modal-sub'; sub.textContent = '인원 · 소요 시간';
        holder.appendChild(sub);
        var ol = document.createElement('ul'); ol.className = 'detail-list';
        t.options.forEach(function (o) {
          var li2 = document.createElement('li');
          li2.textContent = o.label + ' · ' + o.time;
          ol.appendChild(li2);
        });
        holder.appendChild(ol);
      }
      var note = document.createElement('p'); note.className = 'modal-note';
      note.textContent = '가격과 할인 혜택은 아래 네이버 예약에서 바로 확인하실 수 있어요.';
      holder.appendChild(note);
      var bookWrap = document.createElement('div'); bookWrap.className = 'modal-cta';
      ['jukjeon', 'yatap'].forEach(function (b) {
        var url = colorBookingUrl(b);
        var a = document.createElement('a'); a.className = 'btn primary';
        if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = KO[b] + ' 네이버 예약 ↗'; }
        else { a.href = '/reservation/?service=color&branch=' + b + '#gg7-booking-form'; a.textContent = KO[b] + ' 예약 문의 ↗'; }
        bookWrap.appendChild(a);
      });
      holder.appendChild(bookWrap);
      modal.open();
    });
  });

  document.querySelectorAll('[data-review-branch]').forEach(function (b) {
    b.addEventListener('click', function () {
      var place = b.dataset.reviewBranch;
      document.querySelectorAll('[data-review-branch]').forEach(function (x) { var on = x === b; x.classList.toggle('selected', on); x.setAttribute('aria-pressed', String(on)); });
      document.querySelectorAll('[data-review-place]').forEach(function (item) { item.hidden = place !== '전체' && item.dataset.reviewPlace !== place; });
    });
  });
})();
