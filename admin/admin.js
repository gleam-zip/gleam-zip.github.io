/* 그림꽃집 사진 관리자 — 화면과 저장 흐름
   두 홈페이지(미술공방 gleamzip.com · 퍼스널컬러 color.gleamzip.com)를
   같은 비밀번호·같은 GitHub 토큰으로 고친다. */
(function () {
  'use strict';

  var C = window.GGAdminCore;
  var G = window.GGGit;

  /* 관리자 비밀번호 확인용 값 (비밀번호 자체는 들어 있지 않다) */
  var AUTH = {
    salt: 'bcd6684066edf47baed5fe63a2bf1c5e',
    hash: 'd2eb95472105e1b278e4d982c05c20c980d2a8c8cc9105f5f2ea21f195d2a454',
    iter: 210000
  };

  var API = window.GG_API_BASE || 'https://api.github.com';
  var TOKEN_KEY = 'gg.admin.token';
  var UNLOCK_KEY = 'gg.admin.unlock';
  var SITE_KEY = 'gg.admin.site';

  var RATIO_LABEL = {
    'original': '원본 그대로',
    '1:1': '1:1 정사각',
    '3:4': '3:4 세로',
    '4:3': '4:3 가로',
    '16:9': '16:9 와이드'
  };

  var state = {
    sites: [],
    meta: null,
    site: null,
    manifest: null,
    token: null,
    readOnly: false,
    screen: 'gate',
    slot: null,
    img: null,
    iw: 0,
    ih: 0,
    ratio: 'original',
    zoom: 1,
    cx: 0.5,
    cy: 0.5,
    busy: false
  };

  var $ = function (id) { return document.getElementById(id); };
  var canvas, ctx;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    canvas = $('edCanvas');
    ctx = canvas.getContext('2d');
    bind();
    loadConfig();
  }

  async function loadConfig() {
    try {
      var res = await fetch('/admin/sites.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('sites ' + res.status);
      var cfg = await res.json();
      state.sites = cfg.sites || [];
      state.meta = { repo: cfg.metaRepo, branch: cfg.metaBranch || 'main' };
      if (!state.sites.length) throw new Error('no sites');
    } catch (e) {
      show('gate');
      $('gateMsg').textContent = '사이트 목록을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';
      return;
    }
    var saved = localStorage.getItem(SITE_KEY);
    state.site = state.sites.find(function (s) { return s.id === saved; }) || state.sites[0];
    renderSiteNav();
    try {
      await fetchManifest();
    } catch (e) {
      show('gate');
      $('gateMsg').textContent = '사진 목록을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';
      return;
    }
    if (sessionStorage.getItem(UNLOCK_KEY) === '1') afterUnlock();
    else show('gate');
  }

  async function fetchManifest() {
    var res = await fetch(state.site.manifest, { cache: 'no-store' });
    if (!res.ok) throw new Error('manifest ' + res.status);
    state.manifest = await res.json();
  }

  function renderSiteNav() {
    var nav = $('siteNav');
    if (!nav) return;
    nav.textContent = '';
    state.sites.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.site = s.id;
      b.setAttribute('aria-pressed', String(state.site && state.site.id === s.id));
      var name = document.createElement('span');
      name.className = 'site-name';
      name.textContent = s.name;
      var dom = document.createElement('span');
      dom.className = 'site-domain';
      dom.textContent = s.domain;
      b.appendChild(name);
      b.appendChild(dom);
      nav.appendChild(b);
    });
  }

  function updateSiteNav() {
    var nav = $('siteNav');
    if (!nav) return;
    nav.querySelectorAll('button[data-site]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(state.site && b.dataset.site === state.site.id));
    });
    var sub = $('barSub');
    if (sub) sub.textContent = '홈페이지 관리 · ' + (state.site ? state.site.name : '');
  }

  async function setSite(id) {
    if (!state.site || state.site.id === id) return;
    if (state.screen === 'text' && window.GGText && window.GGText.hasUnsaved && window.GGText.hasUnsaved()) {
      if (!window.confirm('저장하지 않은 글 변경이 있습니다. 사이트를 바꾸면 지워집니다. 계속할까요?')) return;
    }
    var next = state.sites.find(function (s) { return s.id === id; });
    if (!next) return;
    state.site = next;
    localStorage.setItem(SITE_KEY, next.id);
    updateSiteNav();
    try {
      await fetchManifest();
    } catch (e) {
      if (state.site.id !== next.id) return;
      $('listLead').textContent = '사진 목록을 불러오지 못했습니다. 잠시 뒤 다시 골라 주세요.';
      return;
    }
    if (state.site.id !== next.id) return;
    if (state.screen === 'text') {
      if (window.GGText) window.GGText.open(state.site);
    } else if (state.screen === 'editor') {
      renderList();
      show('list');
    } else if (state.screen === 'list') {
      renderList();
    }
  }

  function show(name) {
    state.screen = name;
    ['gate', 'setup', 'list', 'editor', 'text'].forEach(function (n) {
      $(n).hidden = n !== name;
    });
    var tabs = $('tabs');
    if (tabs) {
      tabs.hidden = name === 'gate';
      $('tabPhotos').setAttribute('aria-pressed', String(name !== 'text'));
      $('tabText').setAttribute('aria-pressed', String(name === 'text'));
    }
    var nav = $('siteNav');
    if (nav) nav.hidden = name === 'gate';
    var sub = $('barSub');
    if (sub) sub.textContent = '홈페이지 관리' + (name !== 'gate' && state.site ? ' · ' + state.site.name : '');
    window.scrollTo(0, 0);
  }

  function toPhotos() {
    if (state.token) {
      state.readOnly = false;
      renderList();
      show('list');
    } else if (state.readOnly) {
      renderList();
      show('list');
    } else {
      $('setupMsg').textContent = '';
      show('setup');
    }
  }

  function bind() {
    $('gateForm').addEventListener('submit', onGate);
    $('tokenForm').addEventListener('submit', onToken);
    $('skipToken').addEventListener('click', function () {
      state.readOnly = true;
      renderList();
      show('list');
    });
    $('lockBtn').addEventListener('click', function () {
      sessionStorage.removeItem(UNLOCK_KEY);
      state.token = null;
      show('gate');
      $('pw').value = '';
      $('lockBtn').hidden = true;
    });
    $('changeTokenBtn').addEventListener('click', function () {
      localStorage.removeItem(TOKEN_KEY);
      state.token = '';
      state.readOnly = false;
      $('setupMsg').textContent = '';
      show('setup');
    });

    $('siteNav').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-site]');
      if (!b) return;
      setSite(b.dataset.site);
    });

    $('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (!b) return;
      if (b.dataset.tab === 'text') {
        show('text');
        if (window.GGText) window.GGText.open(state.site);
      } else {
        toPhotos();
      }
    });

    $('edBack').addEventListener('click', backToList);
    $('edPick').addEventListener('click', function () { $('edFile').click(); });
    $('edFile').addEventListener('change', onPickFile);
    $('edSave').addEventListener('click', onSave);
    $('edZoom').addEventListener('input', function (e) {
      state.zoom = parseFloat(e.target.value) || 1;
      draw();
    });

    $('edRatios').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-ratio]');
      if (!b) return;
      setRatio(b.dataset.ratio);
    });

    canvas.addEventListener('pointerdown', onDragStart);
    canvas.addEventListener('pointermove', onDragMove);
    canvas.addEventListener('pointerup', onDragEnd);
    canvas.addEventListener('pointercancel', onDragEnd);

    $('groups').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-open]');
      if (!b) return;
      var slot = state.manifest.slots.find(function (s) { return s.id === b.dataset.open; });
      if (slot) openEditor(slot);
    });

    $('pageNav').addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      $('pageNav').querySelectorAll('a').forEach(function (x) { x.classList.toggle('on', x === a); });
    });
  }

  /* ---------- 비밀번호 ---------- */

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  async function derive(pw) {
    var enc = new TextEncoder();
    var key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: hexToBytes(AUTH.salt), iterations: AUTH.iter, hash: 'SHA-256' },
      key, 256
    );
    return Array.prototype.map.call(new Uint8Array(bits), function (b) {
      return ('00' + b.toString(16)).slice(-2);
    }).join('');
  }

  async function onGate(e) {
    e.preventDefault();
    var pw = $('pw').value;
    if (!pw) return;
    var btn = $('gateBtn');
    btn.disabled = true;
    $('gateMsg').textContent = '';
    try {
      var got = await derive(pw);
      if (sameHash(got, AUTH.hash)) {
        sessionStorage.setItem(UNLOCK_KEY, '1');
        $('pw').value = '';
        afterUnlock();
      } else {
        $('gateMsg').textContent = '비밀번호가 맞지 않습니다.';
      }
    } catch (err) {
      $('gateMsg').textContent = '확인하지 못했습니다. 이 브라우저에서 다시 시도해 주세요.';
    }
    btn.disabled = false;
  }

  function sameHash(a, b) {
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function afterUnlock() {
    $('lockBtn').hidden = false;
    state.token = localStorage.getItem(TOKEN_KEY) || '';
    if (!state.token) {
      show('setup');
      return;
    }
    renderList();
    show('list');
  }

  /* ---------- 토큰 ---------- */

  async function onToken(e) {
    e.preventDefault();
    var token = $('token').value.trim();
    if (!token) return;
    var btn = $('tokenBtn');
    btn.disabled = true;
    $('setupMsg').textContent = '확인하는 중…';
    try {
      var repos = [];
      state.sites.forEach(function (s) { if (repos.indexOf(s.repo) < 0) repos.push(s.repo); });
      for (var i = 0; i < repos.length; i++) {
        var res = await fetch(API + '/repos/' + repos[i], {
          headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
          cache: 'no-store'
        });
        if (res.status === 401) throw new Error('토큰이 올바르지 않습니다. 복사한 값이 맞는지 확인해 주세요.');
        if (res.status === 404) throw new Error('이 토큰으로는 ' + repos[i] + ' 저장소를 볼 수 없습니다. Repository access를 Only select repositories로 하고 gleam-zip/gleam-zip.github.io 와 gleam-zip/color 두 저장소를 모두 선택해 주세요.');
        if (!res.ok) throw new Error('확인하지 못했습니다 (' + res.status + ').');
        var repo = await res.json();
        var canWrite = repo.permissions && repo.permissions.push;
        if (!canWrite) throw new Error(repos[i] + ' 저장소에 쓰기 권한이 없습니다. Repository permissions → Contents 를 Read and write 로 바꿔 다시 만들어 주세요.');
      }
      state.token = token;
      localStorage.setItem(TOKEN_KEY, token);
      state.readOnly = false;
      $('token').value = '';
      $('setupMsg').textContent = '';
      renderList();
      show('list');
    } catch (err) {
      $('setupMsg').textContent = err.message;
    }
    btn.disabled = false;
  }

  /* ---------- 목록 ---------- */

  function pageOf(id) {
    return state.manifest.pages.find(function (p) { return p.id === id; }) || state.manifest.pages[0];
  }

  function slotsOf(pageId) {
    return state.manifest.slots.filter(function (s) { return s.page === pageId; });
  }

  function ratioText(slot) {
    if (!slot.fit) return '지정 안 함';
    return RATIO_LABEL[slot.fit] || slot.fit;
  }

  /* 미리보기 주소 — 관리자 페이지는 gleamzip.com/admin 이라 다른 사이트 사진은 전체 주소가 필요하다 */
  function imageUrl(slot) {
    return state.site.url + slot.file + '?v=' + encodeURIComponent(state.manifest.updated);
  }

  function renderList() {
    if (!state.manifest) return;
    $('listLead').textContent = state.readOnly
      ? state.site.name + ' 홈페이지 사진입니다. 토큰 없이 보는 중이라 사진을 바꾸려면 토큰을 연결해 주세요.'
      : state.site.name + ' 홈페이지 사진입니다. 바꾸고 싶은 사진을 고르세요. 사진을 누르면 그 자리가 있는 페이지가 열립니다.';

    var nav = $('pageNav');
    nav.textContent = '';
    state.manifest.pages.forEach(function (p) {
      if (!slotsOf(p.id).length) return;
      var a = document.createElement('a');
      a.href = '#' + p.id;
      a.textContent = p.title;
      a.dataset.page = p.id;
      nav.appendChild(a);
    });
    nav.hidden = nav.children.length < 2;

    var wrap = $('groups');
    wrap.textContent = '';
    state.manifest.pages.forEach(function (p) {
      var slots = slotsOf(p.id);
      if (!slots.length) return;

      var group = document.createElement('section');
      group.className = 'group';
      group.id = p.id;

      var head = document.createElement('div');
      head.className = 'group-head';
      var h = document.createElement('h2');
      h.textContent = state.site.name + ' 홈페이지';
      head.appendChild(h);
      if (p.path) {
        var pl = document.createElement('a');
        pl.href = p.path;
        pl.target = '_blank';
        pl.rel = 'noopener noreferrer';
        pl.textContent = '페이지 열기 ↗';
        head.appendChild(pl);
      }
      group.appendChild(head);

      var desc = document.createElement('p');
      desc.className = 'group-desc';
      desc.textContent = '사진 ' + slots.length + '곳 · ' + state.site.domain;
      group.appendChild(desc);

      var grid = document.createElement('div');
      grid.className = 'grid';
      slots.forEach(function (slot) { grid.appendChild(slotCard(slot)); });
      group.appendChild(grid);
      wrap.appendChild(group);
    });

    var foot = document.createElement('p');
    foot.className = 'foot-note';
    foot.textContent = state.readOnly ? '토큰 없이 보고 있습니다. 사진을 저장하려면 ' : '토큰을 바꾸려면 ';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'link';
    b.textContent = state.readOnly ? '토큰 연결하기' : '토큰 다시 넣기';
    b.addEventListener('click', function () {
      $('setupMsg').textContent = '';
      show('setup');
    });
    foot.appendChild(b);
    foot.appendChild(document.createTextNode(' 를 눌러 주세요.'));
    wrap.appendChild(foot);
  }

  function slotCard(slot) {
    var page = pageOf(slot.page);
    var url = page.path + (slot.anchor || '');

    var art = document.createElement('article');
    art.className = 'slot';
    art.dataset.slot = slot.id;

    var thumb = document.createElement('a');
    thumb.className = 'slot-thumb';
    thumb.href = url;
    thumb.target = '_blank';
    thumb.rel = 'noopener noreferrer';
    var img = document.createElement('img');
    img.src = imageUrl(slot);
    img.alt = slot.label;
    img.loading = 'lazy';
    img.style.objectFit = 'contain';
    thumb.appendChild(img);
    art.appendChild(thumb);

    var body = document.createElement('div');
    body.className = 'slot-body';

    var label = document.createElement('p');
    label.className = 'slot-label';
    label.textContent = slot.label;
    body.appendChild(label);

    var meta = document.createElement('p');
    meta.className = 'slot-meta';
    meta.textContent = ratioText(slot) + ' · ' + slot.w + '×' + slot.h;
    body.appendChild(meta);

    var actions = document.createElement('div');
    actions.className = 'slot-actions';
    var open = document.createElement('button');
    open.type = 'button';
    open.className = 'btn';
    open.dataset.open = slot.id;
    open.textContent = '사진 바꾸기';
    actions.appendChild(open);

    var link = document.createElement('a');
    link.className = 'link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '페이지 보기 ↗';
    actions.appendChild(link);

    body.appendChild(actions);
    art.appendChild(body);
    return art;
  }

  /* ---------- 편집 ---------- */

  function openEditor(slot) {
    state.slot = slot;
    state.ratio = slot.fit || 'original';
    state.zoom = 1;
    state.cx = 0.5;
    state.cy = 0.5;
    state.img = null;

    $('edTitle').textContent = slot.label;
    var page = pageOf(slot.page);
    $('edPageLink').href = page.path + (slot.anchor || '');
    $('edNote').textContent = slot.note || '';
    status('사진을 불러오는 중…', '');
    renderChips();
    show('editor');

    var img = new Image();
    img.onload = function () {
      state.img = img;
      state.iw = img.naturalWidth;
      state.ih = img.naturalHeight;
      status('', '');
      draw();
    };
    img.onerror = function () {
      status('현재 사진을 불러오지 못했습니다. 다른 사진을 고를 수는 있습니다.', 'err');
    };
    img.src = imageUrl(slot);
  }

  function backToList() {
    if (state.busy) return;
    show('list');
    renderList();
  }

  function renderChips() {
    var box = $('edRatios');
    box.textContent = '';
    box.hidden = false;
    C.RATIO_ORDER.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.ratio = r;
      b.textContent = RATIO_LABEL[r];
      b.setAttribute('aria-pressed', String(state.ratio === r));
      box.appendChild(b);
    });
    updateRatioNote();
  }

  function updateRatioNote() {
    var r = state.ratio;
    var note = $('ratioNote');
    if (r === 'original') {
      note.textContent = '홈페이지에서도 사진이 잘리지 않고 원래 비율대로 보입니다. 사진을 바꿀 때는 원본 그대로를 권합니다.';
    } else if (r === '1:1') {
      note.textContent = '정사각형으로 잘라 보여 줍니다. 사진을 끌어서 가운데를 맞추세요.';
    } else {
      note.textContent = '고른 비율로 잘라 보여 줍니다. 사진을 끌어서 위치를 맞추세요.';
    }
  }

  function setRatio(r) {
    if (state.busy) return;
    state.ratio = r;
    $('edRatios').querySelectorAll('button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.ratio === r));
    });
    updateRatioNote();
    draw();
  }

  function targetRatio() {
    return C.RATIOS[state.ratio];
  }

  function draw() {
    if (!state.img) return;
    var ratio = targetRatio();
    var r = C.cropRect(state.iw, state.ih, ratio, state.zoom, state.cx, state.cy);
    var out = C.outputSize(r.w, r.h);
    canvas.width = out.w;
    canvas.height = out.h;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.w, out.h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(state.img, r.x, r.y, r.w, r.h, 0, 0, out.w, out.h);
  }

  var drag = null;

  function onDragStart(e) {
    if (!state.img || state.ratio === 'original') return;
    drag = { x: e.clientX, y: e.clientY };
    canvas.classList.add('dragging');
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  }

  function onDragMove(e) {
    if (!drag || !state.img) return;
    var rect = canvas.getBoundingClientRect();
    var ratio = targetRatio();
    var r = C.cropRect(state.iw, state.ih, ratio, state.zoom, state.cx, state.cy);
    var scale = r.w / rect.width;
    var dx = (e.clientX - drag.x) * scale;
    var dy = (e.clientY - drag.y) * scale;
    drag = { x: e.clientX, y: e.clientY };
    var roomX = state.iw - r.w;
    var roomY = state.ih - r.h;
    if (roomX > 0) state.cx = clamp(state.cx - dx / roomX, 0, 1);
    if (roomY > 0) state.cy = clamp(state.cy - dy / roomY, 0, 1);
    draw();
  }

  function onDragEnd(e) {
    if (!drag) return;
    drag = null;
    canvas.classList.remove('dragging');
    if (canvas.releasePointerCapture && e.pointerId !== undefined) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    }
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function onPickFile(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    status('사진을 여는 중…', '');
    loadImageFile(file).then(function (img) {
      state.img = img;
      state.iw = img.width || img.naturalWidth;
      state.ih = img.height || img.naturalHeight;
      state.zoom = 1;
      state.cx = 0.5;
      state.cy = 0.5;
      $('edZoom').value = '1';
      status('새 사진을 골랐습니다. 비율과 위치를 확인하고 저장을 눌러 주세요.', '');
      draw();
    }).catch(function () {
      status('이 사진은 브라우저에서 열 수 없습니다. 아이폰 HEIC 사진이라면 사진 앱에서 JPEG로 저장한 뒤 다시 골라 주세요.', 'err');
    });
    e.target.value = '';
  }

  async function loadImageFile(file) {
    if (window.createImageBitmap) {
      try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (err) { /* 아래 방식으로 다시 시도 */ }
    }
    return await new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function status(text, kind) {
    var el = $('edStatus');
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  function setBusy(on) {
    state.busy = on;
    $('edSave').disabled = on;
    $('edPick').disabled = on;
    $('edBack').disabled = on;
  }

  /* ---------- 저장 ---------- */

  function canvasBlob(mime) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) {
        if (b) resolve(b); else reject(new Error('사진을 만들지 못했습니다.'));
      }, mime, mime === 'image/jpeg' ? 0.92 : 0.88);
    });
  }

  async function onSave() {
    var slot = state.slot;
    var site = state.site;
    if (!slot || !site || state.busy) return;
    if (!state.img) {
      status('사진을 먼저 골라 주세요.', 'err');
      return;
    }
    if (!state.token) {
      status('저장하려면 GitHub 토큰을 연결해 주세요.', 'err');
      return;
    }

    setBusy(true);
    try {
      var blob = await canvasBlob('image/webp');
      if (!blob) throw new Error('사진을 만들지 못했습니다.');
      var now = new Date();
      var newPath = C.newImagePath(site.imgDir, slot.id, now);
      var out = { w: canvas.width, h: canvas.height };

      status('홈페이지 파일을 읽는 중…', '');
      var text = await G.getText(site.repo, site.branch, site.page, state.token);
      var oldPath = slot.file;
      var next = C.patchImg(text, { oldSrc: oldPath, newSrc: newPath, width: out.w, height: out.h });
      if (next === text) throw new Error('사진 주소가 바뀌지 않았습니다. 잠시 뒤 다시 시도해 주세요.');

      status('사진을 보내는 중…', '');
      var imgB64 = await readBlobB64(blob);
      var changes = [
        { repo: site.repo, branch: site.branch, path: newPath, b64: imgB64 },
        { repo: site.repo, branch: site.branch, path: site.page, b64: C.encText(next) }
      ];

      var manifestNext = JSON.parse(JSON.stringify(state.manifest));
      var ms = manifestNext.slots.find(function (s) { return s.id === slot.id; });
      ms.file = newPath;
      ms.w = out.w;
      ms.h = out.h;
      ms.fit = state.ratio;
      manifestNext.updated = seoulStamp(now);
      changes.push({
        repo: state.meta.repo,
        branch: state.meta.branch,
        path: C.repoPath(site.manifest),
        b64: C.encText(JSON.stringify(manifestNext, null, 1) + '\n')
      });

      var message = (state.ratio === 'original'
        ? '사진 교체(원본 그대로): '
        : '사진 교체(' + RATIO_LABEL[state.ratio] + '): ') + '[' + site.name + '] ' + slot.label;

      var results = await G.commitAll(changes, message, state.token, function (kind, i, n) {
        if (kind === 'blob') status('파일을 보내는 중… (' + (i + 1) + '/' + n + ')', '');
        else status('커밋하는 중…', '');
      });

      state.manifest = manifestNext;
      slot.file = newPath;
      slot.w = out.w;
      slot.h = out.h;
      slot.fit = state.ratio;
      var links = results.map(function (r) { return r.html_url; }).filter(Boolean).join('\n');
      status('저장했습니다. 홈페이지에 1분 안에 반영됩니다.\n' + links, 'ok');
    } catch (err) {
      var extra = '';
      if (err && err.partial && err.partial.length) extra = '\n일부만 저장되었습니다. 잠시 뒤 목록에서 확인하고, 필요하면 다시 저장해 주세요.';
      status((err && err.message ? err.message : String(err)) + extra, 'err');
    }
    setBusy(false);
  }

  function seoulStamp(d) {
    var t = new Date(d.getTime() + 9 * 3600 * 1000);
    return t.toISOString().slice(0, 19) + '+09:00';
  }

  function readBlobB64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result);
        resolve(s.slice(s.indexOf(',') + 1));
      };
      fr.onerror = function () { reject(new Error('사진을 읽지 못했습니다.')); };
      fr.readAsDataURL(blob);
    });
  }
})();
