/* 그림꽃집 사진 관리자 — 화면과 저장 흐름 */
(function () {
  'use strict';

  var C = window.GGAdminCore;

  /* 관리자 비밀번호 확인용 값 (비밀번호 자체는 들어 있지 않다) */
  var AUTH = {
    salt: 'bcd6684066edf47baed5fe63a2bf1c5e',
    hash: 'd2eb95472105e1b278e4d982c05c20c980d2a8c8cc9105f5f2ea21f195d2a454',
    iter: 210000
  };

  var API = window.GG_API_BASE || 'https://api.github.com';
  var TOKEN_KEY = 'gg.admin.token';
  var UNLOCK_KEY = 'gg.admin.unlock';

  var RATIO_LABEL = {
    'original': '원본 그대로',
    '1:1': '1:1 정사각',
    '3:4': '3:4 세로',
    '4:3': '4:3 가로',
    '16:9': '16:9 와이드'
  };

  var state = {
    manifest: null,
    token: null,
    readOnly: false,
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
    loadManifest();
  }

  async function loadManifest() {
    try {
      var res = await fetch('/admin/manifest.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('manifest ' + res.status);
      state.manifest = await res.json();
    } catch (e) {
      show('gate');
      $('gateMsg').textContent = '사진 목록을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';
      return;
    }
    if (sessionStorage.getItem(UNLOCK_KEY) === '1') afterUnlock();
    else show('gate');
  }

  function show(name) {
    ['gate', 'setup', 'list', 'editor', 'text'].forEach(function (n) {
      $(n).hidden = n !== name;
    });
    var tabs = $('tabs');
    if (tabs) {
      tabs.hidden = name === 'gate';
      $('tabPhotos').setAttribute('aria-pressed', String(name !== 'text'));
      $('tabText').setAttribute('aria-pressed', String(name === 'text'));
    }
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

    $('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (!b) return;
      if (b.dataset.tab === 'text') {
        show('text');
        if (window.GGText) window.GGText.open();
      } else {
        toPhotos();
      }
    });

    $('edBack').addEventListener('click', backToList);    $('edPick').addEventListener('click', function () { $('edFile').click(); });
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
      var res = await fetch(API + '/repos/' + state.manifest.repo, {
        headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        cache: 'no-store'
      });
      if (res.status === 401) throw new Error('토큰이 올바르지 않습니다. 복사한 값이 맞는지 확인해 주세요.');
      if (res.status === 404) throw new Error('이 토큰으로는 gleam-zip/gleam-zip.github.io 저장소를 볼 수 없습니다. Repository access를 Only select repositories → gleam-zip/gleam-zip.github.io 로 맞춰 주세요.');
      if (!res.ok) throw new Error('확인하지 못했습니다 (' + res.status + ').');
      var repo = await res.json();
      var canWrite = repo.permissions && repo.permissions.push;
      if (!canWrite) throw new Error('읽기만 가능한 토큰입니다. Repository permissions → Contents 를 Read and write 로 바꿔 다시 만들어 주세요.');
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

  function renderList() {
    $('listLead').textContent = state.readOnly
      ? '토큰 없이 보는 중입니다. 사진을 바꾸려면 토큰을 연결해 주세요.'
      : '바꾸고 싶은 사진을 고르세요. 사진을 누르면 그 자리가 있는 페이지가 열립니다.';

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
      h.textContent = p.title;
      head.appendChild(h);
      if (p.file) {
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
      desc.textContent = '사진 ' + slots.length + '곳';
      group.appendChild(desc);

      var grid = document.createElement('div');
      grid.className = 'grid';
      slots.forEach(function (slot) { grid.appendChild(slotCard(slot)); });
      group.appendChild(grid);
      wrap.appendChild(group);
    });

    var foot = document.createElement('p');
    foot.className = 'foot-note';
    if (state.readOnly) {
      foot.textContent = '토큰 없이 보고 있습니다. 사진을 저장하려면 ';
    } else {
      foot.textContent = '토큰을 바꾸려면 ';
    }
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'link';
    b.textContent = state.readOnly ? '토큰 연결하기' : '토큰 다시 넣기';
    b.addEventListener('click', function () {
      $('setupMsg').textContent = '';
      show('setup');
    });
    foot.appendChild(b);
    foot.appendChild(document.createTextNode(state.readOnly ? ' 를 눌러 주세요.' : ' 를 눌러 주세요.'));
    wrap.appendChild(foot);
  }

  function slotCard(slot) {
    var page = pageOf(slot.page);
    var url = page.path + (slot.anchor || '');
    var v = encodeURIComponent(state.manifest.updated);

    var art = document.createElement('article');
    art.className = 'slot';

    var thumb = document.createElement('a');
    thumb.className = 'slot-thumb';
    thumb.href = url;
    thumb.target = '_blank';
    thumb.rel = 'noopener noreferrer';
    var img = document.createElement('img');
    img.src = slot.file + '?v=' + v;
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
    img.src = slot.file + '?v=' + encodeURIComponent(state.manifest.updated);
  }

  function backToList() {
    if (state.busy) return;
    show('list');
    renderList();
  }

  function renderChips() {
    var box = $('edRatios');
    box.textContent = '';
    if (state.slot && state.slot.id === 'og-image') {
      box.hidden = true;
      $('ratioNote').textContent = '공유 카드는 1200×630 비율로만 저장됩니다. 사진을 골라 가운데를 맞춰 주세요.';
      return;
    }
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
    if (state.slot && state.slot.id === 'og-image') return;
    var r = state.ratio;
    var note = $('ratioNote');
    var base = state.slot && state.slot.fit === ''
      ? '지금은 디자인에 맞춰 잘려 있습니다. 비율을 고르면 그 비율로 바뀝니다. '
      : '';
    if (r === 'original') {
      note.textContent = base + '홈페이지에서도 사진이 잘리지 않고 원래 비율대로 보입니다.';
    } else if (r === '1:1') {
      note.textContent = base + '정사각형으로 잘라 보여 줍니다. 사진을 끌어서 가운데를 맞추세요.';
    } else {
      note.textContent = base + '고른 비율로 잘라 보여 줍니다. 사진을 끌어서 위치를 맞추세요.';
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
    if (state.slot && state.slot.id === 'og-image') return 1200 / 630;
    return C.RATIOS[state.ratio];
  }

  function draw() {
    if (!state.img) return;
    var ratio = targetRatio();
    var r = C.cropRect(state.iw, state.ih, ratio, state.zoom, state.cx, state.cy);
    var out = C.outputSize(r.w, r.h);
    if (state.slot && state.slot.id === 'og-image') out = { w: 1200, h: 630 };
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
    if (!slot || state.busy) return;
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
      var isOg = slot.id === 'og-image';
      var mime = isOg ? 'image/jpeg' : 'image/webp';
      var blob = await canvasBlob(mime);
      if (!blob) throw new Error('사진을 만들지 못했습니다.');
      var now = new Date();
      var newPath = C.newFilePath(slot, now);
      var out = { w: canvas.width, h: canvas.height };

      status('홈페이지 파일을 읽는 중…', '');
      var targets = new Set();
      slot.occ.forEach(function (o) { targets.add(o.file); });
      (slot.extraFiles || []).forEach(function (f) { targets.add(f); });

      var edits = [];
      for (var file of targets) {
        var text = await getText(file);
        var next = text;
        if (newPath !== slot.file) next = C.replacePath(next, slot.file, newPath);
        var occ = slot.occ.find(function (o) { return o.file === file; });
        next = C.patchFile(next, {
          occId: occ ? occ.id : null,
          boxId: slot.box || null,
          newPath: newPath,
          width: out.w,
          height: out.h,
          fit: C.fitValue(state.ratio),
          requireImg: !!occ
        });
        if (next !== text) edits.push({ path: file, text: next });
      }

      status('사진을 보내는 중…', '');
      var changes = [];

      var imgB64 = await readBlobB64(blob);
      changes.push({ path: C.repoPath(newPath), b64: imgB64 });

      for (var i = 0; i < edits.length; i++) {
        changes.push({ path: edits[i].path, b64: C.encText(edits[i].text) });
      }

      var manifestNext = JSON.parse(JSON.stringify(state.manifest));
      var ms = manifestNext.slots.find(function (s) { return s.id === slot.id; });
      ms.file = newPath;
      ms.w = out.w;
      ms.h = out.h;
      ms.fit = state.ratio;
      manifestNext.updated = seoulStamp(now);
      changes.push({ path: 'admin/manifest.json', b64: C.encText(JSON.stringify(manifestNext, null, 1) + '\n') });

      var message = state.ratio === 'original'
        ? '사진 교체(원본 그대로): ' + slot.label
        : '사진 교체(' + RATIO_LABEL[state.ratio] + '): ' + slot.label;
      var commit = await commitAll(changes, message);

      state.manifest = manifestNext;
      var saved = state.manifest.slots.find(function (s) { return s.id === slot.id; });
      if (saved) saved.fit = state.ratio;
      slot.fit = state.ratio;
      status('저장했습니다. 홈페이지에 1분 안에 반영됩니다.\n' + (commit && commit.html_url ? commit.html_url : ''), 'ok');
    } catch (err) {
      status(err.message || String(err), 'err');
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

  async function getText(path) {
    var res = await fetch(API + '/repos/' + state.manifest.repo + '/contents/' + path + '?ref=' + state.manifest.branch, {
      headers: {
        'Authorization': 'Bearer ' + state.token,
        'Accept': 'application/vnd.github.raw',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      cache: 'no-store'
    });
    if (!res.ok) throw new Error(fileError(res.status, path));
    return await res.text();
  }

  async function gh(path, opts) {
    opts = opts || {};
    var headers = {
      'Authorization': 'Bearer ' + state.token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    var res = await fetch(API + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    });
    if (!res.ok) throw new Error(fileError(res.status, path));
    return await res.json();
  }

  function fileError(code, path) {
    if (code === 401) return '토큰이 만료되었거나 올바르지 않습니다. 토큰을 다시 넣어 주세요.';
    if (code === 403) return '이 토큰에 쓰기 권한이 없습니다. Contents 권한이 Read and write 인지 확인해 주세요.';
    if (code === 404) return '저장소에서 ' + path + ' 파일을 찾지 못했습니다.';
    if (code === 409 || code === 422) return '방금 다른 곳에서 홈페이지가 수정되었습니다. 잠시 뒤 다시 저장해 주세요.';
    return 'GitHub에서 오류가 났습니다 (' + code + ').';
  }

  async function commitAll(changes, message) {
    var repo = state.manifest.repo;
    var branch = state.manifest.branch;

    status('변경 내용을 만드는 중…', '');
    var ref = await gh('/repos/' + repo + '/git/ref/heads/' + branch);
    var baseSha = ref.object.sha;
    var baseCommit = await gh('/repos/' + repo + '/git/commits/' + baseSha);

    var tree = [];
    for (var i = 0; i < changes.length; i++) {
      var blob = await gh('/repos/' + repo + '/git/blobs', {
        method: 'POST',
        body: { content: changes[i].b64, encoding: 'base64' }
      });
      tree.push({ path: changes[i].path, mode: '100644', type: 'blob', sha: blob.sha });
    }

    status('커밋하는 중…', '');
    var newTree = await gh('/repos/' + repo + '/git/trees', {
      method: 'POST',
      body: { base_tree: baseCommit.tree.sha, tree: tree }
    });
    var commit = await gh('/repos/' + repo + '/git/commits', {
      method: 'POST',
      body: { message: message, tree: newTree.sha, parents: [baseSha] }
    });
    await gh('/repos/' + repo + '/git/refs/heads/' + branch, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false }
    });
    return commit;
  }
})();
