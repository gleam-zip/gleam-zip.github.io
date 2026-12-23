/* 사진 관리자 공통 로직 — 브라우저와 테스트(node)에서 같이 쓴다.
   여기서는 '파일 글자를 어떻게 고칠지'와 '사진을 어떻게 자를지'만 정한다. */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.GGAdminCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RATIOS = { 'original': null, '1:1': 1, '3:4': 3 / 4, '4:3': 4 / 3, '16:9': 16 / 9 };
  var RATIO_ORDER = ['original', '1:1', '3:4', '4:3', '16:9'];
  var MAX_SIDE = 1600;

  function esc(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function attrValue(tag, name) {
    var m = tag.match(new RegExp('\\s' + name + '="([^"]*)"'));
    return m ? m[1] : null;
  }

  function removeAttr(tag, name) {
    return tag.replace(new RegExp('\\s' + name + '(?:="[^"]*")?', 'g'), '');
  }

  function setAttr(tag, name, value) {
    var cleaned = removeAttr(tag, name);
    var close = cleaned.lastIndexOf('>');
    var head = cleaned.slice(0, close).replace(/\s+$/, '');
    var tail = cleaned.slice(close);
    return head + ' ' + name + '="' + value + '"' + tail;
  }

  /* 새 사진 파일 이름: {imgDir}{slotId}-{YYYYMMDDHHmmss}.webp
     예) home-assets/img/art-hero-20261224021908.webp, assets/img/color-hero-... */
  function newImagePath(imgDir, slotId, now) {
    var d = now || new Date();
    function p(n) { return String(n).padStart(2, '0'); }
    var stamp = '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    return String(imgDir || '').replace(/^\/+/, '') + slotId + '-' + stamp + '.webp';
  }

  /* 표식 없는 새 홈페이지에서 src로 <img> 하나를 찾아 src·width·height를 바꾼다.
     같은 사진이 정확히 한 곳에만 있을 때만 바꾼다. */
  function patchImg(text, opts) {
    var re = new RegExp('<img\\b[^>]*\\bsrc="' + esc(opts.oldSrc) + '"[^>]*>', 'g');
    var hits = 0;
    var out = text.replace(re, function (tag) {
      hits++;
      var t = tag;
      if (opts.newSrc) t = setAttr(t, 'src', opts.newSrc);
      if (opts.width) t = setAttr(t, 'width', String(opts.width));
      if (opts.height) t = setAttr(t, 'height', String(opts.height));
      return t;
    });
    if (!hits) throw new Error('페이지에서 사진을 찾지 못했습니다: ' + opts.oldSrc);
    if (hits > 1) throw new Error('같은 사진이 여러 곳에 있어 바꿀 수 없습니다: ' + opts.oldSrc);
    return out;
  }

  /* 파일 글자 하나를 고친다.
     opts: { occId, boxId, newPath, width, height, fit, requireImg } */
  function patchFile(text, opts) {
    var out = text;
    var hits = 0;

    if (opts.occId) {
      var imgRe = new RegExp('<img\\b[^>]*\\bdata-photo="' + esc(opts.occId) + '"[^>]*>');
      out = out.replace(imgRe, function (tag) {
        hits++;
        var t = tag;
        if (opts.newPath) t = setAttr(t, 'src', opts.newPath);
        if (opts.width) t = setAttr(t, 'width', String(opts.width));
        if (opts.height) t = setAttr(t, 'height', String(opts.height));
        return t;
      });
      if (!hits && opts.requireImg) throw new Error('이미지 자리를 찾지 못했습니다: ' + opts.occId);
    }

    if (opts.boxId) {
      var boxRe = new RegExp('<[a-zA-Z][a-zA-Z0-9-]*\\b[^>]*\\bdata-photo-box="' + esc(opts.boxId) + '"[^>]*>');
      var boxHits = 0;
      out = out.replace(boxRe, function (tag) {
        boxHits++;
        if (opts.fit) return setAttr(tag, 'data-fit', opts.fit);
        return removeAttr(tag, 'data-fit');
      });
      // 틀이 없는 파일(스크립트·JSON만 고치는 경우)은 그냥 지나간다
      if (!boxHits && opts.requireBox) throw new Error('사진 틀을 찾지 못했습니다: ' + opts.boxId);
    }

    return out;
  }

  /* 사진 경로 바꾸기 — 페이지 안의 img·JSON·스크립트에 같은 경로가 여러 번 나온다 */
  function replacePath(text, oldPath, newPath) {
    if (!oldPath || !newPath || oldPath === newPath) return text;
    return text.split(oldPath).join(newPath);
  }

  /* 관리자가 고른 비율 이름 → 홈페이지 CSS가 쓰는 값 */
  function fitValue(ratio) {
    return RATIO_ORDER.indexOf(ratio) >= 0 ? ratio : 'original';
  }

  /* 자를 영역 계산. ratio=null이면 원본 그대로.
     zoom 1~3, cx·cy는 자를 영역 중심의 상대 위치(0~1). */
  function cropRect(iw, ih, ratio, zoom, cx, cy) {
    zoom = Math.max(1, Math.min(3, zoom || 1));
    cx = typeof cx === 'number' ? cx : 0.5;
    cy = typeof cy === 'number' ? cy : 0.5;

    var cw, ch;
    if (!ratio) {
      cw = iw; ch = ih;
    } else {
      if (iw / ih > ratio) { ch = ih; cw = ih * ratio; }
      else { cw = iw; ch = iw / ratio; }
      cw = cw / zoom; ch = ch / zoom;
    }
    var x = (iw - cw) * Math.max(0, Math.min(1, cx));
    var y = (ih - ch) * Math.max(0, Math.min(1, cy));
    return { x: Math.round(x), y: Math.round(y), w: Math.round(cw), h: Math.round(ch) };
  }

  /* 결과 사진 크기 — 긴 변 1600px을 넘지 않게 */
  function outputSize(w, h) {
    var longest = Math.max(w, h);
    if (longest <= MAX_SIDE) return { w: Math.round(w), h: Math.round(h) };
    var k = MAX_SIDE / longest;
    return { w: Math.round(w * k), h: Math.round(h * k) };
  }

  /* 새 사진 파일 이름: assets/photos/{id}-{YYYYMMDDHHmm}.webp */
  function newFilePath(slot, now) {
    if (slot.id === 'og-image') return slot.file;
    var d = now || new Date();
    function p(n) { return String(n).padStart(2, '0'); }
    var stamp = '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    return '/assets/photos/' + slot.id + '-' + stamp + '.webp';
  }

  function repoPath(webPath) {
    return String(webPath).replace(/^\//, '');
  }

  function b64encode(bytes) {
    if (typeof Buffer !== 'undefined' && Buffer.from) return Buffer.from(bytes).toString('base64');
    var bin = '';
    var arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var chunk = 0x8000;
    for (var i = 0; i < arr.length; i += chunk) {
      bin += String.fromCharCode.apply(null, arr.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function encText(str) {
    return b64encode(new TextEncoder().encode(str));
  }

  return {
    RATIOS: RATIOS,
    RATIO_ORDER: RATIO_ORDER,
    MAX_SIDE: MAX_SIDE,
    setAttr: setAttr,
    removeAttr: removeAttr,
    attrValue: attrValue,
    patchFile: patchFile,
    fitValue: fitValue,
    replacePath: replacePath,
    cropRect: cropRect,
    outputSize: outputSize,
    newFilePath: newFilePath,
    newImagePath: newImagePath,
    patchImg: patchImg,
    repoPath: repoPath,
    b64encode: b64encode,
    encText: encText
  };
});
