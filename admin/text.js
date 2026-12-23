/* 그림꽃집 글·내용 관리자 — 페이지 문구를 고쳐서 한 번에 커밋한다.
   사진 관리자(admin.js)와 같은 비밀번호·토큰을 쓴다.
   두 홈페이지(미술공방·퍼스널컬러)를 사이트 전환에 맞춰 맡아서 고친다. */
(function () {
  'use strict';

  var C = window.GGTextCore;
  var G = window.GGGit;
  var API = window.GG_API_BASE || 'https://api.github.com';
  var TOKEN_KEY = 'gg.admin.token';

  var state = {
    site: null,
    meta: null,
    manifest: null,
    files: {},
    values: {},
    original: {},
    hashOk: {},
    faq: {},
    faqOriginal: {},
    fieldById: {},
    groupsByPage: {},
    page: 'home',
    busy: false,
    loaded: false,
    loading: false
  };

  var $ = function (id) { return document.getElementById(id); };

  window.GGText = { open: open, hasUnsaved: hasUnsaved };

  function hasUnsaved() {
    if (!state.loaded || !state.manifest) return false;
    return changedFields().length > 0 || changedFaq().length > 0;
  }

  /* ---------- 준비 ---------- */

  async function loadMeta() {
    if (state.meta) return state.meta;
    var res = await fetch('/admin/sites.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('관리자 설정을 불러오지 못했습니다 (' + res.status + ').');
    var cfg = await res.json();
    state.meta = { repo: cfg.metaRepo, branch: cfg.metaBranch || 'main' };
    return state.meta;
  }

  async function loadManifest(site) {
    if (state.manifest && state.site && state.site.id === site.id) return state.manifest;
    var res = await fetch(site.textManifest, { cache: 'no-store' });
    if (!res.ok) throw new Error('글 목록을 불러오지 못했습니다 (' + res.status + '). 잠시 뒤 새로고침해 주세요.');
    state.manifest = await res.json();
    state.fieldById = {};
    state.groupsByPage = {};
    state.manifest.groups.forEach(function (g) {
      (state.groupsByPage[g.page] = state.groupsByPage[g.page] || []).push(g);
      g.fields.forEach(function (f) { state.fieldById[f.id] = f; });
    });
    return state.manifest;
  }

  function open(site) {
    if (!site) return;
    if (state.loading) { state.pendingSite = site; return; }
    if (state.loaded && state.site && state.site.id === site.id) { render(); return; }
    state.loading = true;
    if (!state.site || state.site.id !== site.id) {
      state.loaded = false;
      state.manifest = null;
      state.files = {};
      state.values = {};
      state.original = {};
      state.hashOk = {};
      state.faq = {};
      state.faqOriginal = {};
      state.fieldById = {};
      state.groupsByPage = {};
      state.page = 'home';
    }
    state.site = site;
    msg('페이지 글자를 불러오는 중…');
    boot().then(function () {
      state.loading = false;
      if (state.pendingSite && state.pendingSite.id !== site.id) {
        var nxt = state.pendingSite;
        state.pendingSite = null;
        open(nxt);
        return;
      }
      state.pendingSite = null;
      state.loaded = true;
      msg('');
      render();
    }).catch(function (err) {
      state.loading = false;
      state.pendingSite = null;
      msg(err && err.message ? err.message : '불러오지 못했습니다.');
    });
  }

  async function boot() {
    await loadMeta();
    await loadManifest(state.site);
    var files = collectFiles();
    var texts = await Promise.all(files.map(function (f) { return fetchHtml(state.site, f); }));
    files.forEach(function (f, i) { state.files[f] = texts[i]; });
    readAll();
  }

  /* 파일 읽기 — 토큰이 있으면 GitHub에서 최신 파일을 바로 읽고,
     없으면(목록만 보기) 공개 홈페이지에서 읽는다. */
  async function fetchHtml(site, file) {
    var token = localStorage.getItem(TOKEN_KEY) || '';
    if (token) {
      try {
        var res = await fetch(API + '/repos/' + site.repo + '/contents/' + file + '?ref=' + site.branch, {
          headers: {
            'Authorization': 'Bearer ' + token,
            'Accept': 'application/vnd.github.raw',
            'X-GitHub-Api-Version': '2022-11-28'
          },
          cache: 'no-store'
        });
        if (res.ok) return await res.text();
      } catch (err) { /* 공개 주소로 다시 시도 */ }
    }
    var r = await fetch(site.url + file + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(site.name + ' 페이지를 불러오지 못했습니다 (' + r.status + ').');
    return await r.text();
  }

  function collectFiles() {
    var set = {};
    state.manifest.pages.forEach(function (p) { if (p.file) set[p.file] = 1; });
    state.manifest.groups.forEach(function (g) {
      g.fields.forEach(function (f) {
        (f.occ || []).forEach(function (o) { if (o.file) set[o.file] = 1; });
        (f.files || []).forEach(function (x) { set[x] = 1; });
      });
    });
    (state.manifest.faq || []).forEach(function (f) { set[f.file] = 1; });
    return Object.keys(set);
  }

  function readAll() {
    Object.keys(state.fieldById).forEach(function (id) {
      var f = state.fieldById[id];
      var v = readField(f);
      state.values[id] = v;
      state.original[id] = clone(v);
      state.hashOk[id] = (f.hash == null) ? true : (C.valueHash(v) === f.hash);
    });
    (state.manifest.faq || []).forEach(function (fc) {
      var items = C.faqItems(state.files[fc.file], fc.list) || [];
      state.faq[fc.list] = clone(items);
      state.faqOriginal[fc.list] = clone(items);
    });
  }

  function readField(f) {
    var occ = (f.occ || [])[0];
    if (!occ) return emptyValue(f.kind);
    var html = state.files[occ.file];
    var v = null;
    if (occ.path) v = C.readAt(html, occ);
    else if (occ.link) v = C.readLink(html, occ.link);
    else if (occ.tags) v = C.readTags(html, occ.tags);
    else if (occ.json) v = C.readJson(html, occ.json);
    else if (occ.edit) v = C.readText(html, occ.edit);
    return normalize(f.kind, v);
  }

  function emptyValue(kind) {
    if (kind === 'tags' || kind === 'json-array') return [];
    return '';
  }

  function normalize(kind, v) {
    if (kind === 'tags') return Array.isArray(v) ? v.slice() : (v ? String(v).split(',').map(function (s) { return s.trim(); }) : []);
    if (kind === 'json-array') return Array.isArray(v) ? v.slice() : (v ? [String(v)] : []);
    return v == null ? '' : String(v);
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function msg(text, kind) {
    var el = $('textMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'msg' + (kind ? ' ' + kind : '');
  }

  /* ---------- 화면 ---------- */

  function render() {
    var pages = state.manifest.pages.filter(function (p) {
      return (state.groupsByPage[p.id] && state.groupsByPage[p.id].length) || (state.manifest.faq || []).some(function (f) { return f.page === p.id; });
    });
    if (!pages.some(function (p) { return p.id === state.page; })) state.page = pages.length ? pages[0].id : 'home';

    var nav = $('textNav');
    nav.textContent = '';
    pages.forEach(function (p) {
      var a = document.createElement('a');
      a.href = '#' + p.id;
      a.textContent = p.title;
      a.dataset.page = p.id;
      if (p.id === state.page) a.className = 'on';
      nav.appendChild(a);
    });
    nav.hidden = pages.length < 2;

    var wrap = $('textGroups');
    wrap.textContent = '';

    var groups = state.groupsByPage[state.page] || [];
    groups.forEach(function (g) {
      var sec = document.createElement('section');
      sec.className = 'tgroup';
      sec.id = g.id;
      var head = document.createElement('div');
      head.className = 'tgroup-head';
      var h = document.createElement('h2');
      h.textContent = g.title;
      head.appendChild(h);
      var page = state.manifest.pages.find(function (p) { return p.id === g.page; });
      if (page && page.path) {
        var pl = document.createElement('a');
        pl.href = page.path + (g.anchor || '');
        pl.target = '_blank';
        pl.rel = 'noopener noreferrer';
        pl.textContent = '페이지에서 보기 ↗';
        head.appendChild(pl);
      }
      sec.appendChild(head);
      if (g.note) {
        var gn = document.createElement('p');
        gn.className = 'tgroup-note';
        gn.textContent = g.note;
        sec.appendChild(gn);
      }
      var body = document.createElement('div');
      body.className = 'tfields';
      g.fields.forEach(function (f) { body.appendChild(fieldRow(f)); });
      sec.appendChild(body);
      wrap.appendChild(sec);
    });

    (state.manifest.faq || []).forEach(function (fc) {
      if (fc.page !== state.page) return;
      wrap.appendChild(faqBlock(fc));
    });

    updateBar();
  }

  var seq = 0;

  function fieldRow(f) {
    var id = 'tf' + (++seq);
    var box = document.createElement('div');
    box.className = 'tfield';
    box.dataset.fieldBox = f.id;

    var label = document.createElement('label');
    label.setAttribute('for', id);
    label.textContent = f.label;
    box.appendChild(label);

    var v = state.values[f.id];
    var input;
    if (f.kind === 'line' || f.kind === 'link') {
      input = document.createElement('input');
      input.type = f.kind === 'link' ? 'url' : 'text';
      input.inputMode = f.kind === 'link' ? 'url' : 'text';
      input.value = v;
      input.dataset.field = f.id;
    } else if (f.kind === 'tags') {
      input = document.createElement('input');
      input.type = 'text';
      input.value = (v || []).join(', ');
      input.placeholder = '쉼표로 구분';
      input.dataset.field = f.id;
    } else if (f.kind === 'json-array') {
      input = document.createElement('textarea');
      input.rows = Math.min(10, Math.max(3, (v || []).length + 1));
      input.value = (v || []).join('\n');
      input.dataset.field = f.id;
      autoGrow(input);
    } else {
      input = document.createElement('textarea');
      input.rows = 3;
      input.value = v;
      input.dataset.field = f.id;
      autoGrow(input);
    }
    input.id = id;
    box.appendChild(input);

    var help = document.createElement('p');
    help.className = 'tfield-note';
    var bits = [];
    if (f.kind === 'tags') bits.push('태그는 쉼표(,)로 나눠 적습니다.');
    if (f.kind === 'json-array') bits.push('한 줄에 하나씩 적습니다.');
    if (f.kind === 'text' || f.kind === 'json-array') bits.push('줄바꿈한 곳은 그대로 줄이 바뀝니다.');
    if (f.kind === 'link') bits.push('주소를 바꾸면 이 주소를 쓰는 모든 페이지 버튼이 함께 바뀝니다.');
    if (f.note) bits.push(f.note);
    var stale = state.hashOk[f.id] === false;
    if (stale) bits.push('※ 저장된 내용과 달라졌습니다. 홈페이지 구조가 바뀌었을 수 있으니 이 자리의 글을 먼저 확인해 주세요.');
    help.textContent = bits.join(' ');
    if (help.textContent) box.appendChild(help);
    if (stale) box.classList.add('stale');

    var stateTag = document.createElement('span');
    stateTag.className = 'tdirty';
    var changedNow = !sameValue(state.values[f.id], state.original[f.id]);
    stateTag.hidden = !changedNow;
    stateTag.textContent = '바뀜';
    box.appendChild(stateTag);
    if (changedNow) box.classList.add('changed');
    return box;
  }

  function autoGrow(el) {
    var fit = function () {
      el.style.height = 'auto';
      el.style.height = Math.min(320, el.scrollHeight + 2) + 'px';
    };
    el.addEventListener('input', fit);
    setTimeout(fit, 0);
  }

  function faqBlock(fc) {
    var sec = document.createElement('section');
    sec.className = 'tgroup';
    sec.dataset.faqBlock = fc.list;

    var head = document.createElement('div');
    head.className = 'tgroup-head';
    var h = document.createElement('h2');
    h.textContent = fc.title;
    head.appendChild(h);
    var page = state.manifest.pages.find(function (p) { return p.id === fc.page; });
    if (page) {
      var pl = document.createElement('a');
      pl.href = page.path + '#faq';
      pl.target = '_blank';
      pl.rel = 'noopener noreferrer';
      pl.textContent = 'FAQ 보기 ↗';
      head.appendChild(pl);
    }
    sec.appendChild(head);

    var items = state.faq[fc.list] || [];
    var list = document.createElement('div');
    list.className = 'faq-list';
    items.forEach(function (it, i) { list.appendChild(faqItem(fc, it, i)); });
    if (!items.length) {
      var empty = document.createElement('p');
      empty.className = 'tfield-note';
      empty.textContent = '등록된 질문이 없습니다. 아래에서 추가할 수 있습니다.';
      list.appendChild(empty);
    }
    sec.appendChild(list);

    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'btn ghost';
    add.dataset.faqAdd = fc.list;
    add.textContent = '+ 질문 추가';
    sec.appendChild(add);

    var note = document.createElement('p');
    note.className = 'tfield-note';
    note.textContent = '답변 끝에 붙은 카카오톡 링크는 그대로 유지됩니다. 질문을 비우면 저장되지 않습니다.';
    sec.appendChild(note);
    return sec;
  }

  function faqItem(fc, it, index) {
    var box = document.createElement('div');
    box.className = 'faq-item';
    box.dataset.item = it.id;

    var head = document.createElement('div');
    head.className = 'faq-item-head';
    var num = document.createElement('span');
    num.className = 'faq-num';
    num.textContent = 'Q' + (index + 1);
    head.appendChild(num);
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'link';
    del.dataset.faqDel = it.id;
    del.dataset.faqList = fc.list;
    del.textContent = '삭제';
    head.appendChild(del);
    box.appendChild(head);

    var q = document.createElement('input');
    q.type = 'text';
    q.value = it.q || '';
    q.placeholder = '질문';
    q.dataset.faqQ = it.id;
    q.setAttribute('aria-label', '질문');
    box.appendChild(q);

    var a = document.createElement('textarea');
    a.rows = 3;
    a.value = it.a || '';
    a.placeholder = '답변';
    a.dataset.faqA = it.id;
    a.setAttribute('aria-label', '답변');
    box.appendChild(a);
    autoGrow(a);

    if (it.tail) {
      var n = document.createElement('p');
      n.className = 'tfield-note';
      n.textContent = '이 답변 뒤에 링크가 그대로 붙습니다.';
      box.appendChild(n);
    }
    return box;
  }

  /* ---------- 입력 ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    var wrap = $('textGroups');
    if (!wrap) return;

    wrap.addEventListener('input', function (e) {
      var el = e.target;
      if (el.dataset.field) {
        var f = state.fieldById[el.dataset.field];
        if (!f) return;
        state.values[f.id] = parseInput(f.kind, el.value);
        syncInputs(f.id, el);
        markDirty(f.id);
        updateBar();
        return;
      }
      if (el.dataset.faqQ || el.dataset.faqA) {
        var id = el.dataset.faqQ || el.dataset.faqA;
        var item = findFaq(id);
        if (!item) return;
        if (el.dataset.faqQ) item.q = el.value;
        else item.a = el.value;
        updateBar();
      }
    });

    wrap.addEventListener('click', function (e) {
      var add = e.target.closest('button[data-faq-add]');
      if (add) {
        var listId = add.dataset.faqAdd;
        var items = state.faq[listId] || [];
        items.push({ id: C.nextFaqId(listId, items), q: '', a: '', tail: '' });
        state.faq[listId] = items;
        render();
        return;
      }
      var del = e.target.closest('button[data-faq-del]');
      if (del) {
        var lid = del.dataset.faqList;
        state.faq[lid] = (state.faq[lid] || []).filter(function (it) { return it.id !== del.dataset.faqDel; });
        render();
        return;
      }
    });

    $('textNav').addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      state.page = a.dataset.page;
      render();
    });

    $('textSave').addEventListener('click', save);
  });

  function parseInput(kind, raw) {
    if (kind === 'tags') {
      return String(raw).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
    }
    if (kind === 'json-array') {
      return String(raw).replace(/\r\n?/g, '\n').split('\n').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
    }
    return String(raw);
  }

  function syncInputs(id, from) {
    document.querySelectorAll('[data-field]').forEach(function (el) {
      if (el === from || el.dataset.field !== id) return;
      var v = state.values[id];
      el.value = Array.isArray(v) ? v.join(', ') : v;
    });
  }

  function findFaq(id) {
    var found = null;
    Object.keys(state.faq).forEach(function (k) {
      (state.faq[k] || []).forEach(function (it) { if (it.id === id) found = it; });
    });
    return found;
  }

  function markDirty(id) {
    var box = document.querySelector('[data-field-box="' + cssEsc(id) + '"]');
    if (!box) return;
    var tag = box.querySelector('.tdirty');
    if (!tag) return;
    var changed = !sameValue(state.values[id], state.original[id]);
    tag.hidden = !changed;
    box.classList.toggle('changed', changed);
  }

  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  function sameValue(a, b) {
    if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a || []) === JSON.stringify(b || []);
    return String(a == null ? '' : a) === String(b == null ? '' : b);
  }

  function changedFields() {
    var out = [];
    Object.keys(state.fieldById).forEach(function (id) {
      if (!sameValue(state.values[id], state.original[id])) out.push(state.fieldById[id]);
    });
    return out;
  }

  function changedFaq() {
    var out = [];
    (state.manifest.faq || []).forEach(function (fc) {
      if (!C.sameFaq(state.faq[fc.list] || [], state.faqOriginal[fc.list] || [])) out.push(fc);
    });
    return out;
  }

  function updateBar() {
    var fields = changedFields();
    var faqs = changedFaq();
    var n = fields.length + faqs.length;
    var bar = $('textChanged');
    if (!bar) return;
    bar.textContent = n ? '바뀐 곳 ' + n + '개' : '바뀐 내용 없음';
    bar.classList.toggle('on', n > 0);
    $('textSave').disabled = state.busy || n === 0;
  }

  /* ---------- 저장 ---------- */

  function seoulStamp(d) {
    var t = new Date(d.getTime() + 9 * 3600 * 1000);
    return t.toISOString().slice(0, 19) + '+09:00';
  }

  function encText(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function setBusy(on, text) {
    state.busy = on;
    $('textSave').disabled = on;
    if (text) msg(text);
    if (!on) updateBar();
  }

  async function save() {
    if (state.busy) return;
    var site = state.site;
    if (!site) return;
    var token = localStorage.getItem(TOKEN_KEY) || '';
    if (!token) {
      msg('저장하려면 GitHub 토큰이 필요합니다. 위의 「사진」 탭에서 토큰을 연결해 주세요.', 'err');
      return;
    }
    var fields = changedFields();
    var faqs = changedFaq();
    if (!fields.length && !faqs.length) {
      msg('바뀐 내용이 없습니다.');
      return;
    }
    for (var i = 0; i < faqs.length; i++) {
      var items = state.faq[faqs[i].list] || [];
      var blank = items.filter(function (it) { return !String(it.q || '').trim(); });
      if (blank.length) {
        msg('질문이 비어 있는 항목이 있습니다. 질문을 채우거나 삭제해 주세요.', 'err');
        return;
      }
    }
    var badLink = fields.filter(function (f) {
      return f.kind === 'link' && !/^https?:\/\//i.test(String(state.values[f.id] || '').trim());
    });
    if (badLink.length) {
      msg('주소는 http:// 또는 https:// 로 시작해야 합니다: ' + badLink[0].label, 'err');
      return;
    }

    setBusy(true, '바뀐 내용을 정리하는 중…');
    try {
      await loadMeta();
      var files = {};
      fields.forEach(function (f) {
        if (f.kind === 'link') (f.files || []).forEach(function (x) { files[x] = 1; });
        else (f.occ || []).forEach(function (o) { files[o.file] = 1; });
      });
      faqs.forEach(function (fc) { files[fc.file] = 1; });

      var fresh = {};
      var names = Object.keys(files);
      for (var k = 0; k < names.length; k++) {
        msg('홈페이지 파일을 읽는 중… (' + (k + 1) + '/' + names.length + ')');
        fresh[names[k]] = await G.getText(site.repo, site.branch, names[k], token);
      }

      var touched = {};
      state.manifest.groups.forEach(function (g) {
        g.fields.forEach(function (field) {
          if (!fields.some(function (f) { return f.id === field.id; })) return;
          if (field.kind === 'link') {
            var oldV = String(state.original[field.id] || '');
            var newV = String(state.values[field.id] || '').trim();
            if (!oldV || !newV || oldV === newV) return;
            (field.files || []).forEach(function (f) {
              if (fresh[f] == null) return;
              var t = fresh[f].split(oldV).join(newV);
              if (t !== fresh[f]) { fresh[f] = t; touched[f] = 1; }
            });
          } else {
            (field.occ || []).forEach(function (occ) {
              if (fresh[occ.file] == null) return;
              var before = fresh[occ.file];
              fresh[occ.file] = C.applyField(fresh[occ.file], occ, state.values[field.id]);
              if (fresh[occ.file] !== before) touched[occ.file] = 1;
            });
          }
        });
      });

      faqs.forEach(function (fc) {
        var before = fresh[fc.file];
        fresh[fc.file] = C.writeFaq(fresh[fc.file], fc.list, state.faq[fc.list]);
        if (fresh[fc.file] !== before) touched[fc.file] = 1;
      });

      var touchedNames = Object.keys(touched);
      if (!touchedNames.length) throw new Error('바뀐 내용을 페이지에서 찾지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');

      var manifestNext = JSON.parse(JSON.stringify(state.manifest));
      manifestNext.updated = seoulStamp(new Date());
      manifestNext.groups.forEach(function (g) {
        g.fields.forEach(function (f) { f.hash = C.valueHash(state.values[f.id]); });
      });

      var payload = touchedNames.map(function (p) {
        return { repo: site.repo, branch: site.branch, path: p, b64: encText(fresh[p]) };
      });
      payload.push({
        repo: state.meta.repo,
        branch: state.meta.branch,
        path: site.textManifest.replace(/^\//, ''),
        b64: encText(JSON.stringify(manifestNext, null, 1) + '\n')
      });

      var labels = fields.map(function (f) { return f.label; }).slice(0, 3);
      if (faqs.length) labels.push('FAQ');
      var message = '글·내용 수정 [' + site.name + ']: ' + (labels.join(' · ') || '페이지 문구');

      msg('변경 내용을 보내는 중…');
      var results = await G.commitAll(payload, message, token, function (kind, idx, n) {
        if (kind === 'blob') msg('파일을 보내는 중… (' + (idx + 1) + '/' + n + ')');
        else msg('커밋하는 중…');
      });

      touchedNames.forEach(function (p) { state.files[p] = fresh[p]; });
      state.manifest = manifestNext;
      state.groupById = null;
      state.fieldById = {};
      state.groupsByPage = {};
      state.manifest.groups.forEach(function (g) {
        (state.groupsByPage[g.page] = state.groupsByPage[g.page] || []).push(g);
        g.fields.forEach(function (f) {
          state.fieldById[f.id] = f;
          state.hashOk[f.id] = true;
        });
      });
      Object.keys(state.fieldById).forEach(function (id) {
        state.original[id] = clone(state.values[id]);
      });
      faqs.forEach(function (fc) {
        state.faqOriginal[fc.list] = clone(state.faq[fc.list]);
      });
      render();
      var links = results.map(function (r) { return r.html_url; }).filter(Boolean).join(' ');
      msg('저장했습니다. 홈페이지에 1분 안에 반영됩니다.' + (links ? ' ' + links : ''), 'ok');
    } catch (err) {
      var extra = '';
      if (err && err.partial && err.partial.length) extra = ' (일부만 저장되었습니다. 잠시 뒤 새로고침해 확인해 주세요.)';
      msg((err && err.message ? err.message : String(err)) + extra, 'err');
    }
    setBusy(false);
  }
})();
