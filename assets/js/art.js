(function () {
  'use strict';
  var data = window.ggData();
  var $ = function (id) { return document.getElementById(id); };
  window.ggMenu($('menuTrigger'), $('mobileNav'), 'show', true);

  var KEY = { '죽전점': 'jukjeon', '야탑점': 'yatap' };
  var KO = { jukjeon: '죽전점', yatap: '야탑점' };
  function bookingUrl(program, b) { var r = (data.routes[program] || {})[b] || {}; return r.status === 'link' ? r.url : ''; }
  function programText(b) {
    var names = [];
    if (data.routes.adult[b].status !== 'unavailable') names.push('성인 정규반');
    if (data.routes.oneday[b].status !== 'unavailable') names.push('원데이 클래스');
    return names.join(' · ') || '운영 프로그램 문의';
  }
  function setBranch(b) {
    var x = data.branches[b]; if (!x) return;
    $('branchLabel').textContent = x.label;
    $('branchName').textContent = x.name;
    $('branchDescription').textContent = x.desc;
    var prog = $('branchProgram'); prog.textContent = programText(b); prog.appendChild(document.createElement('br')); prog.appendChild(document.createTextNode('지점별 운영 여부·일정은 예약 전 확인'));
    $('branchVisit').textContent = x.address ? x.address : '예약 후 방문 · 위치·주차는 지점 상세 페이지에서 안내';
    var cta = $('branchCta');
    var bookUrl = bookingUrl('adult', b) || bookingUrl('oneday', b);
    if (bookUrl) { cta.href = bookUrl; cta.target = '_blank'; cta.rel = 'noopener noreferrer'; cta.textContent = KO[b] + ' 네이버 예약하기 ↗'; }
    else { cta.href = '/reservation/?service=art&branch=' + b + '#gg7-booking-form'; cta.removeAttribute('target'); cta.removeAttribute('rel'); cta.textContent = '이 지점 수업 문의하기 ↗'; }
    var ph = $('branchPhoto');
    if (ph && x.photo) { ph.src = x.photo; if (x.photoAlt) ph.alt = x.photoAlt; }
    document.querySelectorAll('[data-branch-tab]').forEach(function (btn) {
      var on = KEY[btn.dataset.branchTab] === b;
      btn.classList.toggle('active', on); btn.setAttribute('aria-pressed', String(on));
    });
  }
  document.querySelectorAll('[data-branch-tab]').forEach(function (btn) { btn.addEventListener('click', function () { setBranch(KEY[btn.dataset.branchTab]); }); });
  setBranch('jukjeon');

  var modal = window.ggModal($('overlay'), $('closeModal'), 'show');
  function showInfo(key) {
    var p = data.programs[key]; if (!p) return;
    $('dialogEyebrow').textContent = 'PROGRAM DETAILS';
    $('dialogTitle').textContent = p.displayName;
    $('dialogIntro').textContent = '그림꽃집 미술 클래스 안내';
    var holder = $('infoBody'); holder.replaceChildren();
    var ul = document.createElement('ul');
    (p.details || []).forEach(function (s) { var li = document.createElement('li'); li.textContent = s; ul.appendChild(li); });
    var li = document.createElement('li'); li.textContent = '정확한 일정·비용은 예약 채널 또는 카카오톡 상담으로 확인해 주세요.'; ul.appendChild(li);
    holder.appendChild(ul);
    var bookWrap = document.createElement('div'); bookWrap.className = 'modal-cta';
    ['jukjeon', 'yatap'].forEach(function (b) {
      var url = bookingUrl(key, b);
      var a = document.createElement('a'); a.className = 'btn primary';
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = KO[b] + ' 네이버 예약 ↗'; }
      else { a.href = '/reservation/?service=art&branch=' + b + '#gg7-booking-form'; a.textContent = KO[b] + ' 예약 문의 ↗'; }
      bookWrap.appendChild(a);
    });
    holder.appendChild(bookWrap);
    modal.open();
  }
  document.querySelectorAll('[data-program]').forEach(function (b) { b.addEventListener('click', function () { showInfo(b.dataset.program); }); });
})();
