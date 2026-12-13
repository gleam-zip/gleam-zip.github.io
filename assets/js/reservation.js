(function () {
  'use strict';
  var data = window.ggData();
  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var tiers = data.tiers || [];
  var plans = { art: [['adult', '성인 정규반'], ['oneday', '원데이 클래스']], color: tiers.map(function (t) { return [t.id, t.label]; }) };
  var service = 'art', branch = 'jukjeon';
  var labelService = function (s) { return s === 'art' ? '미술공방' : '퍼스널컬러'; };
  var labelBranch = function (b) { return b === 'jukjeon' ? '죽전점' : '야탑점'; };
  var channelInfo = {
    adult: { name: '정규반 전용 예약 앱', link: '성인 정규반은 그림꽃집 정규반 전용 예약 앱에서 신청해요. 수강 일정과 이용 가능 여부는 앱에서 확인합니다.', cta: '성인 정규반 예약 앱 열기 ↗' },
    oneday: { name: '원데이 클래스 공식 예약 채널', link: '원데이 클래스는 지점별 공식 예약 채널에서 예약해요. 정확한 날짜·시간·결제는 이동한 페이지에서 확인합니다.', cta: '원데이 클래스 예약 페이지 열기 ↗' },
    color: { name: '퍼스널컬러 공식 예약 채널', link: '퍼스널컬러 진단은 지점별 공식 예약 채널에서 예약해요. 인원 선택과 실제 예약 가능 여부는 이동한 페이지에서 확인합니다.', cta: '퍼스널컬러 예약 페이지 열기 ↗' }
  };
  function kind() { return service === 'color' ? 'color' : ($('gg7-program').value === 'oneday' ? 'oneday' : 'adult'); }
  function route() { return (data.routes[kind()] || {})[branch] || { status: 'inquiry', url: '' }; }

  function updatePlan() {
    var program = $('gg7-program');
    var dict = { service: labelService(service), program: (program.selectedOptions[0] || {}).textContent || '미정', branch: labelBranch(branch), day: $('gg7-day').value || '미정', time: $('gg7-time').value, count: ($('gg7-count').value || '1') + '명' };
    Object.keys(dict).forEach(function (k) { var el = document.querySelector('[data-gg7-sum="' + k + '"]'); if (el) el.textContent = dict[k]; });
    var k = kind(), info = channelInfo[k], r = route();
    $('gg9-channel-name').textContent = info.name;
    var desc = r.status === 'link' ? info.link
      : r.status === 'unavailable' ? labelBranch(branch) + '에서는 현재 이 프로그램을 운영하지 않아요. 다른 지점을 선택하거나 카카오톡으로 문의해 주세요.'
        : '이 프로그램의 온라인 예약 링크는 준비 중이에요. 카카오톡 상담으로 일정과 예약 방법을 안내해 드려요.';
    $('gg9-channel-description').textContent = desc;
    $('gg9-route-branch').textContent = labelBranch(branch) + ' · ' + (k === 'adult' ? '성인 정규반' : k === 'oneday' ? '원데이 클래스' : '퍼스널컬러 진단');
    var a = $('gg7-official-link');
    a.textContent = info.cta;
    if (r.status === 'link' && r.url) { a.href = r.url; a.hidden = false; a.style.display = 'inline-flex'; a.setAttribute('aria-label', labelBranch(branch) + ' ' + info.cta.replace(' ↗', '') + ' (새 창)'); }
    else { a.removeAttribute('href'); a.hidden = true; a.style.display = 'none'; }
    $('gg9-official-pending').hidden = r.status === 'link';
    $('gg7-jump-branch').href = '/locations/' + branch + '/';
  }
  function setCountFromTier() {
    var t = tiers.filter(function (x) { return x.id === $('gg7-program').value; })[0];
    $('gg7-count').value = String(t ? t.people : 1);
  }
  function setService(s) {
    service = s;
    $$('[data-gg7-service]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.gg7Service === s)); });
    var sel = $('gg7-program');
    sel.replaceChildren.apply(sel, plans[s].map(function (p) { var o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; return o; }));
    $('gg7-count').readOnly = s === 'color';
    if (s === 'color') setCountFromTier();
    updatePlan();
  }
  function setProgram(v) {
    var sel = $('gg7-program');
    if (Array.prototype.some.call(sel.options, function (o) { return o.value === v; })) sel.value = v;
    if (service === 'color') setCountFromTier();
    updatePlan();
  }
  function setBranch(b) {
    if (b !== 'jukjeon' && b !== 'yatap') return;
    branch = b;
    $$('[data-gg7-branch]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.gg7Branch === b)); });
    updatePlan();
  }
  function planMessage() {
    var extra = $('gg7-detail').value.trim();
    return ['안녕하세요. 그림꽃집 예약 문의드립니다.', '',
      '- 서비스: ' + labelService(service),
      '- 프로그램: ' + $('gg7-program').selectedOptions[0].textContent,
      '- 희망 지점: ' + labelBranch(branch),
      '- 희망 날짜: ' + ($('gg7-day').value || '미정'),
      '- 희망 시간: ' + $('gg7-time').value,
      '- 인원: ' + ($('gg7-count').value || '1') + '명',
      '- 문의 목적: ' + $('gg7-way').value
    ].concat(extra ? ['- 추가 요청: ' + extra] : []).join('\n');
  }
  function copyText(value, status) {
    function done(ok) {
      if (ok) { status.textContent = '복사했어요! 카카오톡 등 문의 채널에 직접 붙여넣어 보내 주세요. (자동으로 전송되지 않아요)'; return; }
      var d = document.createElement('textarea'); d.className = 'gg7-textarea'; d.value = value; d.readOnly = true; d.setAttribute('aria-label', '직접 복사할 문의 문구');
      status.replaceChildren(document.createTextNode('자동 복사가 지원되지 않아 아래 문구를 길게 눌러 직접 복사해 주세요.'), d);
    }
    function fallback() {
      var t = document.createElement('textarea'); t.value = value; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0;left:-10000px;';
      document.body.append(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.parentNode.removeChild(t); done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(value).then(function () { done(true); }, fallback);
    else fallback();
  }

  $$('[data-gg7-service]').forEach(function (x) { x.type = 'button'; x.addEventListener('click', function () { setService(x.dataset.gg7Service); }); });
  $$('[data-gg7-branch]').forEach(function (x) { x.type = 'button'; x.addEventListener('click', function () { setBranch(x.dataset.gg7Branch); }); });
  $('gg7-program').addEventListener('change', function () { setProgram($('gg7-program').value); });
  $$('[data-gg9-quick]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.dataset.gg9Quick;
      if (k === 'color') { setService('color'); setProgram((tiers[0] || {}).id); } else { setService('art'); setProgram(k === 'oneday' ? 'oneday' : 'adult'); }
      $('gg7-booking-form').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  });
  ['gg7-day', 'gg7-time', 'gg7-count', 'gg7-way', 'gg7-detail'].forEach(function (id) {
    $(id).addEventListener('input', function () { var n = $('gg7-count'); if (n.value && Number(n.value) < 1) n.value = 1; if (Number(n.value) > 20) n.value = 20; updatePlan(); });
  });
  $('gg7-copy-plan').type = 'button';
  $('gg7-copy-plan').addEventListener('click', function () { copyText(planMessage(), $('gg7-plan-status')); });
  $('gg7-copy-inquiry').type = 'button';
  $('gg7-copy-inquiry').addEventListener('click', function () {
    var detail = $('gg7-inquiry-detail').value.trim();
    if (!detail) { $('gg7-inquiry-status').textContent = '문의 내용을 먼저 입력해 주세요.'; $('gg7-inquiry-detail').focus(); return; }
    copyText('안녕하세요, 그림꽃집에 문의드립니다.\n문의 유형: ' + $('gg7-inquiry-subject').value + '\n' + detail, $('gg7-inquiry-status'));
  });

  var q = new URLSearchParams(location.search);
  setService(q.get('service') === 'color' ? 'color' : 'art');
  if (q.get('program')) setProgram(q.get('program'));
  setBranch(q.get('branch') === 'yatap' ? 'yatap' : 'jukjeon');
})();
