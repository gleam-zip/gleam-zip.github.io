/* GitHub API 공통 — 토큰 확인·파일 읽기·저장소별 커밋.
   사진 관리자(admin.js)와 글 관리자(text.js)가 같이 쓴다.
   저장소가 여러 개(미술공방 repo · 퍼스널컬러 repo · 관리자 목록이 있는 repo)면
   저장소별로 묶어 각각 커밋한다. */
(function () {
  'use strict';

  var API = window.GG_API_BASE || 'https://api.github.com';
  var HEADERS_BASE = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

  function fileError(code, path) {
    if (code === 401) return '토큰이 만료되었거나 올바르지 않습니다. 토큰을 다시 넣어 주세요.';
    if (code === 403) return '이 토큰에 쓰기 권한이 없습니다. Contents 권한이 Read and write 인지 확인해 주세요.';
    if (code === 404) return '저장소에서 ' + path + ' 파일을 찾지 못했습니다. 토큰에 이 저장소(Repository access)가 들어 있는지 확인해 주세요.';
    if (code === 409 || code === 422) return '방금 다른 곳에서 홈페이지가 수정되었습니다. 잠시 뒤 다시 저장해 주세요.';
    return 'GitHub에서 오류가 났습니다 (' + code + ').';
  }

  async function gh(path, opts, token) {
    opts = opts || {};
    var headers = {};
    Object.keys(HEADERS_BASE).forEach(function (k) { headers[k] = HEADERS_BASE[k]; });
    if (token) headers['Authorization'] = 'Bearer ' + token;
    if (opts.body) headers['Content-Type'] = 'application/json';
    var res = await fetch(API + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    });
    if (!res.ok) {
      var err = new Error(fileError(res.status, path));
      err.status = res.status;
      throw err;
    }
    return await res.json();
  }

  /* 파일 내용 읽기 (최신 커밋 기준, 캐시 없음) */
  async function getText(repo, branch, path, token) {
    var res = await fetch(API + '/repos/' + repo + '/contents/' + path + '?ref=' + branch, {
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.raw',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      cache: 'no-store'
    });
    if (!res.ok) {
      var err = new Error(fileError(res.status, path));
      err.status = res.status;
      throw err;
    }
    return await res.text();
  }

  async function commitRepo(repo, branch, items, message, token, onStep) {
    var ref = await gh('/repos/' + repo + '/git/ref/heads/' + branch, {}, token);
    var baseSha = ref.object.sha;
    var baseCommit = await gh('/repos/' + repo + '/git/commits/' + baseSha, {}, token);

    var tree = [];
    for (var i = 0; i < items.length; i++) {
      if (onStep) onStep('blob', i, items.length, repo);
      var blob = await gh('/repos/' + repo + '/git/blobs', {
        method: 'POST',
        body: { content: items[i].b64, encoding: 'base64' }
      }, token);
      tree.push({ path: items[i].path, mode: '100644', type: 'blob', sha: blob.sha });
    }

    if (onStep) onStep('commit', 0, 1, repo);
    var newTree = await gh('/repos/' + repo + '/git/trees', {
      method: 'POST',
      body: { base_tree: baseCommit.tree.sha, tree: tree }
    }, token);
    var commit = await gh('/repos/' + repo + '/git/commits', {
      method: 'POST',
      body: { message: message, tree: newTree.sha, parents: [baseSha] }
    }, token);
    await gh('/repos/' + repo + '/git/refs/heads/' + branch, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false }
    }, token);
    return commit;
  }

  /* changes: [{ repo, branch, path, b64 }] — 저장소·브랜치가 다르면 묶어서 따로 커밋한다.
     반환: [{ repo, sha, html_url }] */
  async function commitAll(changes, message, token, onStep) {
    var groups = [];
    var index = {};
    changes.forEach(function (c) {
      var key = c.repo + '#' + c.branch;
      if (index[key] == null) {
        index[key] = groups.length;
        groups.push({ repo: c.repo, branch: c.branch, items: [] });
      }
      groups[index[key]].items.push({ path: c.path, b64: c.b64 });
    });

    var results = [];
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      try {
        var commit = await commitRepo(grp.repo, grp.branch, grp.items, message, token, onStep);
        results.push({ repo: grp.repo, sha: commit.sha, html_url: commit.html_url });
      } catch (err) {
        err.partial = results.slice();
        err.repo = grp.repo;
        throw err;
      }
    }
    return results;
  }

  window.GGGit = {
    API: API,
    fileError: fileError,
    gh: gh,
    getText: getText,
    commitAll: commitAll
  };
})();
