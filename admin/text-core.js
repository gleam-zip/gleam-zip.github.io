/* 글·내용 관리자 공통 로직 — 브라우저와 테스트에서 같이 쓴다.
   HTML 안의 표식(data-edit·data-edit-tags·data-edit-link·data-faq-list)을 찾아
   그 안의 글자만 바꾼다. 태그·클래스·주변 마크업은 건드리지 않는다. */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.GGTextCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 글자 ↔ HTML ---------- */

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/"/g, '&quot;');
  }

  function decodeEntities(s) {
    return String(s == null ? '' : s)
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#0*39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
      .replace(/&#x([0-9a-fA-F]+);/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/&amp;/g, '&');
  }

  /* 태그 안쪽 → 관리자에 보여 줄 글자. <br>은 줄바꿈, 나머지 태그는 글자만 남긴다. */
  function innerToText(inner) {
    var t = String(inner).replace(/<br\s*\/?>/gi, '\n');
    t = t.replace(/<\/?[a-zA-Z][^>]*>/g, '');
    return decodeEntities(t);
  }

  /* 관리자가 쓴 글자 → 태그 안쪽. 특수문자는 이스케이프하고 줄바꿈은 <br>로. */
  function textToInner(text) {
    return escapeHtml(text).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
  }

  function reEsc(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ---------- 표식 찾기 ---------- */

  function markerTag(html, attr, id) {
    var re = new RegExp('<([a-zA-Z][a-zA-Z0-9-]*)\\b([^>]*?\\s' + attr + '="' + reEsc(id) + '"[^>]*)>');
    var m = re.exec(html);
    return m ? m : null;
  }

  /* 닫는 태그까지의 위치. 안쪽에 같은 태그가 또 들어가는 자리에는 표식을 두지 않는다. */
  function locate(html, attr, id) {
    var m = markerTag(html, attr, id);
    if (!m) return null;
    var tag = m[1].toLowerCase();
    var openEnd = m.index + m[0].length;
    var close = html.toLowerCase().indexOf('</' + tag + '>', openEnd);
    if (close < 0) {
      return { tag: tag, start: m.index, openEnd: openEnd, innerStart: openEnd, innerEnd: openEnd, innerEndNoClose: true, openTag: m[0] };
    }
    return { tag: tag, start: m.index, openEnd: openEnd, innerStart: openEnd, innerEnd: close, openTag: m[0] };
  }

  function hasMarker(html, attr, id) {
    return !!markerTag(html, attr, id);
  }

  /* ---------- 글자 자리 ---------- */

  function readText(html, id) {
    var loc = locate(html, 'data-edit', id);
    if (!loc) return null;
    return innerToText(html.slice(loc.innerStart, loc.innerEnd));
  }

  /* 같은 표식이 한 파일에 여러 번 있으면(지점 표·지도 카드 등) 모두 같은 글로 바꿔 준다. */
  function writeText(html, id, value) {
    var out = html;
    var guard = 0;
    while (hasMarker(out, 'data-edit', id)) {
      var loc = locate(out, 'data-edit', id);
      out = out.slice(0, loc.innerStart) + textToInner(value) + out.slice(loc.innerEnd);
      if (++guard > 60) break;
    }
    if (guard === 0) throw new Error('글 자리를 찾지 못했습니다: ' + id);
    return out;
  }

  /* ---------- 태그 묶음 (프로그램 태그·특징) ---------- */

  function childList(inner) {
    var re = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>([\s\S]*?)<\/\1>/g;
    var out = [];
    var m;
    while ((m = re.exec(inner))) out.push({ tag: m[1], attrs: m[2], inner: m[3] });
    return out;
  }

  function readTags(html, id) {
    var loc = locate(html, 'data-edit-tags', id);
    if (!loc) return null;
    return childList(html.slice(loc.innerStart, loc.innerEnd)).map(function (c) {
      return innerToText(c.inner);
    });
  }

  function writeTags(html, id, values) {
    var out = html;
    var guard = 0;
    while (hasMarker(out, 'data-edit-tags', id)) {
      var loc = locate(out, 'data-edit-tags', id);
      var inner = out.slice(loc.innerStart, loc.innerEnd);
      var kids = childList(inner);
      var tag = kids.length ? kids[0].tag : 'span';
      var attrs = kids.length ? kids[0].attrs.replace(/\s+$/, '') : '';
      var body = (values || []).filter(function (v) { return String(v).trim() !== ''; }).map(function (v) {
        return '<' + tag + attrs + '>' + escapeHtml(String(v).trim()) + '</' + tag + '>';
      }).join('');
      out = out.slice(0, loc.innerStart) + body + out.slice(loc.innerEnd);
      if (++guard > 60) break;
    }
    if (guard === 0) throw new Error('태그 자리를 찾지 못했습니다: ' + id);
    return out;
  }

  /* ---------- 링크 주소 ---------- */

  function readAttr(openTag, name) {
    var m = new RegExp('\\s' + name + '="([^"]*)"').exec(openTag);
    return m ? decodeEntities(m[1]) : null;
  }

  function readLink(html, id) {
    var m = markerTag(html, 'data-edit-link', id);
    return m ? readAttr(m[0], 'href') : null;
  }

  /* 표식이 붙은 <a> 하나의 href를 바꾼다 (다른 속성·글자는 그대로). */
  function writeLink(html, id, url) {
    var m = markerTag(html, 'data-edit-link', id);
    if (!m) throw new Error('링크 자리를 찾지 못했습니다: ' + id);
    var tag = m[0];
    var next;
    if (/\shref="[^"]*"/.test(tag)) next = tag.replace(/\shref="[^"]*"/, ' href="' + escapeAttr(url) + '"');
    else next = tag.replace(/\s*>$/, ' href="' + escapeAttr(url) + '">');
    return html.slice(0, m.index) + next + html.slice(m.index + m[0].length);
  }

  /* ---------- gg-data(JSON) 안의 글자 ---------- */

  function jsonBlock(html) {
    var m = /<script\b[^>]*\bid="gg-data"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    if (!m) return null;
    var innerStart = m.index + m[0].indexOf('>') + 1;
    return { start: m.index, innerStart: innerStart, innerEnd: innerStart + m[1].length, text: m[1] };
  }

  function pathTokens(path) {
    return String(path).replace(/\[(\d+)\]/g, '.$1').split('.').filter(function (t) { return t !== ''; });
  }

  function getPath(obj, path) {
    var t = pathTokens(path);
    var cur = obj;
    for (var i = 0; i < t.length; i++) {
      if (cur == null) return undefined;
      cur = cur[t[i]];
    }
    return cur;
  }

  function setPath(obj, path, value) {
    var t = pathTokens(path);
    var cur = obj;
    for (var i = 0; i < t.length - 1; i++) {
      var k = t[i];
      if (cur[k] == null) cur[k] = /^\d+$/.test(t[i + 1]) ? [] : {};
      cur = cur[k];
    }
    cur[t[t.length - 1]] = value;
  }

  function readJson(html, path) {
    var b = jsonBlock(html);
    if (!b) return null;
    try {
      var data = JSON.parse(b.text);
      var v = getPath(data, path);
      return v === undefined ? null : v;
    } catch (e) {
      return null;
    }
  }

  function writeJson(html, path, value) {
    var b = jsonBlock(html);
    if (!b) throw new Error('페이지 데이터(JSON)를 찾지 못했습니다.');
    var data = JSON.parse(b.text);
    setPath(data, path, value);
    /* 이 페이지들은 &를 \u0026로 적어 둔다. 같은 표기로 다시 써서 바뀐 글자만 남긴다. */
    var next = JSON.stringify(data).replace(/&/g, '\\u0026');
    return html.slice(0, b.innerStart) + next + html.slice(b.innerEnd);
  }

  /* ---------- FAQ ---------- */

  function faqItems(html, listId) {
    var box = locate(html, 'data-faq-list', listId);
    if (!box) return null;
    var inner = html.slice(box.innerStart, box.innerEnd);
    var re = /<details\b([^>]*)>([\s\S]*?)<\/details>/g;
    var out = [];
    var m;
    while ((m = re.exec(inner))) {
      var idm = /data-faq="([^"]*)"/.exec(m[1]);
      var body = m[2];
      var item = { id: idm ? idm[1] : '', q: '', a: '', tail: '' };
      var sm = /<summary\b[^>]*>([\s\S]*?)<\/summary>/.exec(body);
      if (sm) item.q = innerToText(sm[1]).replace(/^\s+|\s+$/g, '');
      var pm = /<p\b[^>]*>([\s\S]*?)<\/p>/.exec(body);
      if (pm) {
        var pi = pm[1];
        var ai = pi.search(/<a\b/);
        if (ai >= 0) {
          item.a = innerToText(pi.slice(0, ai)).replace(/\s+$/, '');
          item.tail = pi.slice(ai);
        } else {
          item.a = innerToText(pi).replace(/^\s+|\s+$/g, '');
        }
      }
      out.push(item);
    }
    return out;
  }

  function faqInner(items) {
    return (items || []).map(function (it) {
      var a = escapeHtml(it.a == null ? '' : it.a).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
      var tail = it.tail ? ' ' + it.tail : '';
      return '<details data-faq="' + escapeAttr(it.id) + '"><summary>' + escapeHtml(it.q == null ? '' : it.q) + '</summary><p>' + a + tail + '</p></details>';
    }).join('\n');
  }

  /* FAQ 전체를 다시 그린다. 기존 답변 끝의 링크(tail)는 그대로 살린다. */
  function writeFaq(html, listId, items) {
    var box = locate(html, 'data-faq-list', listId);
    if (!box) throw new Error('FAQ 자리를 찾지 못했습니다: ' + listId);
    var inner = html.slice(box.innerStart, box.innerEnd);
    var lead = /^\s*/.exec(inner)[0];
    var trail = /\s*$/.exec(inner)[0];
    return html.slice(0, box.innerStart) + lead + faqInner(items) + trail + html.slice(box.innerEnd);
  }

  function sameFaq(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i].id !== b[i].id || a[i].q !== b[i].q || a[i].a !== b[i].a || a[i].tail !== b[i].tail) return false;
    }
    return true;
  }

  /* 새 FAQ id — 지금 쓰는 번호 다음 */
  function nextFaqId(listId, items) {
    var max = 0;
    (items || []).forEach(function (it) {
      var m = /\.(\d+)$/.exec(it.id || '');
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return listId + '.' + (max + 1);
  }

  /* ---------- 한 필드 적용 ---------- */

  /* occ: [{ file, edit }] | [{ file, tags }] | [{ file, json }] */
  function applyField(html, occ, value) {
    var next = html;
    if (occ.edit) next = writeText(next, occ.edit, value);
    else if (occ.tags) next = writeTags(next, occ.tags, value);
    else if (occ.json) next = writeJson(next, occ.json, value);
    return next;
  }

  return {
    escapeHtml: escapeHtml,
    escapeAttr: escapeAttr,
    decodeEntities: decodeEntities,
    innerToText: innerToText,
    textToInner: textToInner,
    hasMarker: hasMarker,
    readText: readText,
    writeText: writeText,
    readTags: readTags,
    writeTags: writeTags,
    readLink: readLink,
    writeLink: writeLink,
    readJson: readJson,
    writeJson: writeJson,
    jsonBlock: jsonBlock,
    faqItems: faqItems,
    writeFaq: writeFaq,
    sameFaq: sameFaq,
    nextFaqId: nextFaqId,
    applyField: applyField
  };
});
