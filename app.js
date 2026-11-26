/* 谈单助手 v2 · 木兰羽毛球
   本地优先：所有话术离线可用；AI 与语音是增强，没有也能用。 */
(function () {
  'use strict';

  var D = window.SALES_DATA;
  var LS = 'badminton_sales_v2';

  var state = {
    settings: Object.assign({}, D.settings),
    ai: { base: 'https://api.deepseek.com', key: '', model: 'deepseek-chat' },
    favs: [],
    customs: [],
    theme: 'light',
    cat: 'all',
    tab: 'rescue',
    voiceBusy: false
  };

  /* ---------------- 基础 ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escA(s) { return esc(s).replace(/"/g, '&quot;').replace(/\n/g, '&#10;'); }

  function fill(text) {
    if (!text) return '';
    return String(text).replace(/\{\{(\w+)\}\}/g, function (m, k) {
      var v = state.settings[k];
      return (v === undefined || v === '') ? m : v;
    });
  }

  function catOf(id) {
    for (var i = 0; i < D.categories.length; i++) if (D.categories[i].id === id) return D.categories[i];
    return { id: 'custom', name: '我的', color: '#0f766e' };
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1700);
  }

  function copyText(text, view) {
    view = view || window;
    var vdoc = view.document || document;
    var done = function () { toast('已复制，去微信粘贴吧'); };
    var fallback = function () {
      try {
        var ta = vdoc.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
        vdoc.body.appendChild(ta); ta.focus(); ta.select();
        vdoc.execCommand('copy'); vdoc.body.removeChild(ta); done();
      } catch (e) { toast('复制失败，请长按文字手动选'); }
    };
    var nav = view.navigator || navigator;
    if (nav.clipboard && nav.clipboard.writeText) {
      nav.clipboard.writeText(text).then(done, fallback);
    } else { fallback(); }
  }

  /* ---------------- 存储 ---------------- */
  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s.settings) state.settings = Object.assign({}, D.settings, s.settings);
      if (s.ai) state.ai = Object.assign({}, state.ai, s.ai);
      if (Array.isArray(s.favs)) state.favs = s.favs;
      if (Array.isArray(s.customs)) state.customs = s.customs;
      if (s.theme) state.theme = s.theme;
    } catch (e) {}
  }
  function save() {
    try {
      localStorage.setItem(LS, JSON.stringify({
        settings: state.settings, ai: state.ai, favs: state.favs,
        customs: state.customs, theme: state.theme
      }));
    } catch (e) {}
  }

  /* ---------------- 场景 ---------------- */
  function allScenarios() {
    var list = D.scenarios.slice();
    state.customs.forEach(function (c) {
      list.push({
        id: c.id, cat: 'custom', title: c.title, quotes: c.quotes || [], kw: c.kw || [],
        wrong: [], head: '', custom: true, close: c.close || '', tip: '',
        replies: [{ tier: '给价值', text: c.text, why: '这是你自己记录的话术' }]
      });
    });
    return list;
  }

  function score(s, q) {
    if (!q) return 0;
    var n = 0, i, t = s.title || '';
    if (t.indexOf(q) > -1) n += 6;
    if (s.quotes) for (i = 0; i < s.quotes.length; i++) {
      if (s.quotes[i] && (q.indexOf(s.quotes[i]) > -1 || s.quotes[i].indexOf(q) > -1)) n += 10;
    }
    if (s.kw) for (i = 0; i < s.kw.length; i++) {
      if (s.kw[i] && q.indexOf(s.kw[i]) > -1) n += 4;
    }
    if (s.head && q.length > 1 && s.head.indexOf(q) > -1) n += 2;
    return n;
  }

  function search(q) {
    q = (q || '').trim();
    var MIN = 5;
    var list = allScenarios().map(function (s) { return { s: s, n: score(s, q) }; });
    if (q) {
      list = list.filter(function (x) { return x.n >= MIN; });
      list.sort(function (a, b) { return b.n - a.n; });
    } else {
      var hot = ['expensive', 'cardchoose', 'think', 'trial'];
      list = list.filter(function (x) { return hot.indexOf(x.s.id) > -1; });
      list.sort(function (a, b) { return hot.indexOf(a.s.id) - hot.indexOf(b.s.id); });
    }
    return list.map(function (x) { return x.s; });
  }

  /* ---------------- 卡片 ---------------- */
  function cardHTML(s, q) {
    var cat = catOf(s.cat);
    var fav = state.favs.indexOf(s.id) > -1;
    var h = '<div class="card" data-card="' + escA(s.id) + '">';
    h += '<div class="ch-top"><h3>' + esc(s.title) + '</h3>';
    h += '<span class="badge" style="background:' + cat.color + '1a;color:' + cat.color + '">' + esc(cat.name) + '</span>';
    if (!s.custom) h += '<button class="star ' + (fav ? 'on' : '') + '" data-star="' + escA(s.id) + '" title="收藏">' + (fav ? '★' : '☆') + '</button>';
    h += '</div>';
    if (s.head) h += '<div class="head">' + fill(s.head) + '</div>';

    if (s.quotes && s.quotes.length) {
      h += '<div class="qlist">';
      s.quotes.forEach(function (qt) {
        var m = q && (q.indexOf(qt) > -1 || qt.indexOf(q) > -1);
        h += '<span class="qtag' + (m ? ' match' : '') + '">' + esc(qt) + '</span>';
      });
      h += '</div>';
    }
    if (s.wrong && s.wrong.length) {
      h += '<div class="wrong"><span class="t">❌ 这些话别出口</span><ul>';
      s.wrong.forEach(function (w) { h += '<li>' + esc(w) + '</li>'; });
      h += '</ul></div>';
    }
    (s.replies || []).forEach(function (r) {
      var txt = fill(r.text);
      h += '<div class="reply" data-tier="' + escA(r.tier) + '"><div class="meta"><span class="tier-b">' + esc(r.tier) + '</span></div>';
      h += '<p class="txt">' + esc(txt) + '</p>';
      if (r.why) h += '<div class="why">💡 ' + esc(fill(r.why)) + '</div>';
      h += '<div class="row"><button class="copy" data-copy="' + escA(txt) + '">复制这句</button></div></div>';
    });
    if (s.close) {
      var c = fill(s.close);
      h += '<div class="close-line"><span class="t">🎯 说完接这句（推进下一步）</span><br><span class="c">' + esc(c) + '</span><br>';
      h += '<button class="copy" style="margin-top:6px" data-copy="' + escA(c) + '">复制这句</button></div>';
    }
    if (s.tip) h += '<div class="tip">⚠️ ' + esc(fill(s.tip)) + '</div>';
    if (s.custom) h += '<div class="row-btns" style="margin-top:10px"><button class="btn danger" style="font-size:12.5px;padding:6px 12px" data-del="' + escA(s.id) + '">删除这条</button></div>';
    h += '</div>';
    return h;
  }

  /* ---------------- 急救页 ---------------- */
  function renderChips() {
    var ids = ['expensive', 'cardchoose', 'discount', 'think', 'busy', 'kidno', 'guarantee', 'trial'];
    var box = $('#chips');
    box.innerHTML = '';
    ids.forEach(function (id) {
      var s = null;
      D.scenarios.forEach(function (x) { if (x.id === id) s = x; });
      if (!s) return;
      var b = document.createElement('button');
      b.className = 'chip';
      b.textContent = s.quotes[0] || s.title;
      b.onclick = function () {
        $('#q').value = b.textContent;
        $('#searchbox').classList.add('has-q');
        switchTab('rescue'); renderResult();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      box.appendChild(b);
    });
  }

  function renderFormula() {
    var h = '';
    D.formula.steps.forEach(function (st, i) {
      h += '<div class="fstep"><div class="n">' + (i + 1) + '</div><div class="b">';
      h += '<div class="nm">' + esc(st.name) + '</div><div class="ds">' + esc(st.desc) + '</div>';
      h += '<div class="eg">' + esc(st.eg) + '</div></div></div>';
    });
    $('#formula').innerHTML = h;
  }

  function renderResult() {
    var q = $('#q').value;
    var list = search(q);
    var box = $('#result'), title = $('#resultTitle');
    if (!q.trim()) {
      title.textContent = '最常见的 4 个场景';
      box.innerHTML = list.map(function (s) { return cardHTML(s, ''); }).join('');
      return;
    }
    if (!list.length) {
      title.textContent = '没找到，用这个应急';
      box.innerHTML = notFoundHTML(q);
      return;
    }
    title.textContent = '匹配到 ' + list.length + ' 个场景';
    box.innerHTML = list.slice(0, 4).map(function (s) { return cardHTML(s, q); }).join('');
  }

  function notFoundHTML(q) {
    var p = '我是少儿羽毛球教练（木兰羽毛球，莆田城厢区）。\n'
      + '家长刚跟我说：「' + q + '」\n'
      + '我的课程：2026秋季训练营20周（9月4日-1月17日），每节90分钟，每班3-6人。\n'
      + '学期卡：周1节1600元（80/节）、周2节3000元（75/节）；次卡：10节999（3个月）、20节1799（6个月）、30节2599（12个月）。\n'
      + '政策：学期卡请假最多补2次、停课顺延、老生续费9.2折、朋友圈分享满2天送1节体验课。\n'
      + '请给我 3 个可以直接说出口的回复（每个不超过3句，要口语化、能直接念）：'
      + '①先共情 ②问清真因 ③推进成交。每条后面注明用了什么销售技巧，最后给我一句接下来该问的话。';
    var prompt = fill(p);
    return '<div class="card"><h3>这句话库里没有，现编</h3>'
      + '<div class="head">记住公式：<b>接住情绪 → 问清真因 → 给具体价值 → 推一个下一步</b>。先别解释，先问。</div>'
      + '<div class="close-line"><span class="t">🎯 万能应答（任何异议都能套）</span><br>'
      + '<span class="c">「您说的这个我特别理解。不过我想问一下，您主要是担心这件事本身，还是担心孩子坚持不下来？」</span><br>'
      + '<button class="copy" style="margin-top:6px" data-copy="' + escA('您说的这个我特别理解。不过我想问一下，您主要是担心' + q + '这件事本身，还是担心孩子坚持不下来？您跟我说实话，我好帮您想办法。') + '">复制这句</button></div>'
      + '<div style="margin-top:12px"><button class="copy" data-copy="' + escA(prompt) + '" style="padding:8px 12px;font-size:13px">复制「给 AI 的提示词」</button></div>'
      + '<div class="tip">粘到 DeepSeek / 豆包 / 微信 AI 的对话框里，它就知道你的课程和价格，能给你更贴合的回答。</div></div>'
      + search('').map(function (s) { return cardHTML(s, ''); }).join('');
  }

  /* ---------------- 价格页 ---------------- */
  function renderPrice() {
    var P = D.pricing;
    var h = '';
    h += '<div class="sec-title">' + esc(fill(P.title)) + '</div>';
    h += '<div class="card" style="margin-bottom:12px"><div class="note" style="font-size:13.5px;color:var(--ink2)">' + esc(fill(P.sub)) + '</div></div>';

    h += '<div class="pkg">';
    P.items.forEach(function (it) {
      h += '<div class="pkg-card' + (it.hot ? ' hot' : '') + '">';
      if (it.tag) h += '<div class="pkg-tag">' + esc(it.tag) + '</div>';
      h += '<div class="pkg-name">' + esc(it.name) + '</div>';
      h += '<div class="pkg-price">' + esc(fill(it.price)) + '<small>' + esc(it.unit) + '</small></div>';
      h += '<div class="pkg-per">' + esc(fill(it.per)) + '</div>';
      h += '<div class="pkg-note">' + esc(fill(it.note)) + '</div>';
      h += '</div>';
    });
    h += '</div>';

    h += '<div class="sec-title">政策和保障（家长最关心）</div>';
    h += '<div class="card"><div class="facts">';
    P.facts.forEach(function (f) { h += '<div>' + esc(fill(f)) + '</div>'; });
    h += '</div></div>';

    h += '<div class="sec-title">价格差怎么解释</div>';
    h += '<div class="compare">' + fill(P.compare) + '</div>';

    h += '<div class="sec-title">报价四步</div>';
    h += '<div class="card">';
    P.pitch.forEach(function (p, i) {
      h += '<div class="prin"><div class="t">' + (i + 1) + '. ' + esc(p.t) + '</div><div class="d">' + esc(fill(p.d)) + '</div></div>';
    });
    h += '</div>';

    h += '<div class="sec-title">这五类家长，推什么</div>';
    h += '<div class="rec">';
    P.recommend.forEach(function (r) {
      h += '<div class="rec-item"><div class="w">' + esc(r.who) + '</div>';
      h += '<div class="p">' + esc(fill(r.push)) + '</div>';
      h += '<div class="y">' + esc(fill(r.why)) + '</div></div>';
    });
    h += '</div>';
    $('#priceWrap').innerHTML = h;
  }

  /* ---------------- 话术库 ---------------- */
  function renderCatbar() {
    var h = '<button class="chip small" data-cat="all">全部</button>';
    D.categories.forEach(function (c) {
      var on = state.cat === c.id;
      h += '<button class="chip small" data-cat="' + c.id + '" style="' +
        (on ? 'border-color:' + c.color + ';color:' + c.color + ';font-weight:700' : '') + '">' + esc(c.name) + '</button>';
    });
    if (state.customs.length) {
      h += '<button class="chip small" data-cat="custom" style="' +
        (state.cat === 'custom' ? 'border-color:var(--brand);color:var(--brand);font-weight:700' : '') + '">我的话术</button>';
    }
    $('#catbar').innerHTML = h;
    $$('#catbar .chip').forEach(function (b) {
      b.onclick = function () { state.cat = b.getAttribute('data-cat'); renderCatbar(); renderLib(); };
    });
  }

  function renderLib() {
    var q = $('#q').value.trim(), list;
    if (q) {
      list = allScenarios().filter(function (s) { return score(s, q) >= 5; });
      list.sort(function (a, b) { return score(b, q) - score(a, q); });
    } else { list = allScenarios(); }
    if (state.cat !== 'all') list = list.filter(function (s) { return s.cat === state.cat; });
    $('#libTitle').textContent = q ? ('「' + q + '」相关 ' + list.length + ' 条') : ('共 ' + list.length + ' 个场景');
    $('#liblist').innerHTML = list.length
      ? list.map(function (s) { return cardHTML(s, q); }).join('')
      : '<div class="empty">这个分类下还没有内容。<br>可以去「我的」里自己加一条。</div>';
  }

  /* ---------------- 流程页 ---------------- */
  function renderSop() {
    var h = '';
    D.sop.forEach(function (s) {
      h += '<div class="step"><div class="sh"><div class="num">' + s.n + '</div><div class="st">' + esc(s.title) + '</div><div class="arrow">▶</div></div>';
      h += '<div class="sb"><div class="goal">🎯 ' + esc(fill(s.goal)) + '</div>';
      s.lines.forEach(function (l) { h += '<div class="line">' + esc(fill(l)) + '</div>'; });
      if (s.warn) h += '<div class="warn">⚠️ ' + esc(fill(s.warn)) + '</div>';
      h += '</div></div>';
    });
    $('#sop').innerHTML = h;
    $$('#sop .step .sh').forEach(function (el) {
      el.onclick = function () { el.parentNode.classList.toggle('open'); };
    });
  }

  function renderClosing() {
    var h = '';
    D.closing.forEach(function (c) {
      var t = fill(c.line);
      h += '<div class="tool"><div class="th"><span class="tn">' + esc(c.name) + '</span><span class="tw">' + esc(c.when) + '</span></div>';
      h += '<div class="tl" data-copy="' + escA(t) + '">' + esc(t) + '</div></div>';
    });
    $('#closing').innerHTML = h;
  }

  function renderFollowup() {
    var h = '';
    D.followup.forEach(function (f, i) {
      var t = fill(f.tpl);
      h += '<div class="fu"><div class="rail"><div class="dot"></div>' + (i < D.followup.length - 1 ? '<div class="ln"></div>' : '') + '</div>';
      h += '<div class="body"><div class="day">' + esc(f.day) + '</div><div class="act">' + esc(f.action) + '</div>';
      h += '<div class="tpl" data-copy="' + escA(t) + '">' + esc(t) + '</div></div></div>';
    });
    $('#followup').innerHTML = h;
  }

  function renderPrinciples() {
    var h = '';
    D.principles.forEach(function (p, i) {
      h += '<div class="prin"><div class="t">' + (i + 1) + '. ' + esc(p.t) + '</div><div class="d">' + esc(p.d) + '</div></div>';
    });
    $('#principles').innerHTML = h;
  }

  /* ---------------- 我的 ---------------- */
  function renderSettings() {
    var h = '<div class="grid2">';
    D.settingsSchema.forEach(function (f) {
      h += '<div class="field"><label>' + esc(f.label) + '</label>'
        + '<input data-set="' + escA(f.key) + '" value="' + escA(state.settings[f.key] || '') + '" placeholder="' + escA(f.hint) + '"></div>';
    });
    h += '</div>';
    $('#settingsForm').innerHTML = h;
  }

  function renderMine() {
    renderSettings();
    renderInstall();
    $('#aiBase').value = state.ai.base || '';
    $('#aiKey').value = state.ai.key || '';
    $('#aiModel').value = state.ai.model || '';
    renderFavs(); renderCustoms();
  }

  function renderInstall() {
    var box = $('#installBox');
    if (!box) return;
    var ua = navigator.userAgent;
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var https = location.protocol === 'https:';
    var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    var h = '';
    if (installed) {
      h = '<div class="prin"><div class="t">已经在 App 模式里了 ✓</div>'
        + '<div class="d">现在这个窗口就是独立应用，没有地址栏，关掉浏览器也不会影响数据。</div></div>';
    } else {
      h += '<div class="prin"><div class="t">' + (ios ? 'iPhone / iPad' : '安卓手机') + '</div>'
        + '<div class="d">' + (ios
          ? '用 Safari 打开这个网址 → 点底部「分享」→ 下滑找「添加到主屏幕」→ 添加。桌面会多一个图标，点开全屏，没有地址栏。'
          : '用 Chrome 打开这个网址 → 右上角「⋮」→「添加到主屏幕」或「安装应用」。装了以后点图标就进，像 App 一样。')
        + '</div></div>';
      if (!https) {
        h += '<div class="warn" style="margin-top:8px">现在用的是 http 局域网地址：iPhone 能全屏，安卓只能做成快捷方式（打开带地址栏）。'
          + '要变成真正独立的 App，需要一个 https 地址。</div>';
      }
    }
    box.innerHTML = h;
  }

  function renderFavs() {
    if (!state.favs.length) {
      $('#favs').innerHTML = '<div class="empty">还没收藏。在任何话术卡片右上角点 ☆ 就能存到这里。</div>';
      return;
    }
    var list = allScenarios().filter(function (s) { return state.favs.indexOf(s.id) > -1; });
    $('#favs').innerHTML = list.map(function (s) { return cardHTML(s, ''); }).join('');
  }

  function renderCustoms() {
    if (!state.customs.length) {
      $('#customs').innerHTML = '<div class="empty">还没有自定义话术。下面加一条，以后遇到同样的话直接调用。</div>';
      return;
    }
    var list = allScenarios().filter(function (s) { return s.custom; });
    $('#customs').innerHTML = list.map(function (s) { return cardHTML(s, ''); }).join('');
  }

  /* ---------------- AI ---------------- */
  function aiContext() {
    var p = D.pricing;
    return [
      '机构：木兰羽毛球（李宁）球馆，莆田市城厢区少体校共建训练基地，也是第二实验小学、逸夫实验小学的训练基地。',
      '课程：2026秋季训练营，20周（9月4日-1月17日），每节90分钟，每班3-6人，满3人开班。',
      '价格：学期卡周1节1600元（80/节）、周2节3000元（75/节）；次卡10节999元（3个月有效）、20节1799元（6个月）、30节2599元（12个月）。',
      '政策：学期卡请假最多补2次课，球馆停课顺延；老生续费9.2折；朋友圈分享满2天赠1节体验课；推荐好友报名双方各赠1节。',
      '时段：周五19:30-21:00；周六日09:00-10:30、10:30-12:00、15:00-16:30、16:30-18:00、19:00-20:30。',
      '教练：小卢教练。'
    ].join('\n');
  }

  var SYS_PROMPT = '你是中国少儿体育培训行业做了十年的销售顾问，专门教教练怎么跟家长说话。'
    + '风格要求：口语化、短句、能直接念出来，不要书面语和形容词堆砌；每句不超过3句；'
    + '必须遵循"先接住情绪→问清真因→给具体价值→推一个下一步"的结构；不要虚假承诺，不要贬低同行。'
    + '只输出 JSON 数组，不要任何解释和 markdown 代码块，格式：'
    + '[{"title":"版本一·先共情","text":"可以直接念的回复","skill":"用了什么销售技巧"}] 共3条。';

  function parseAI(txt) {
    var t = String(txt).trim().replace(/^```(json)?/i, '').replace(/```\s*$/, '').trim();
    try {
      var arr = JSON.parse(t);
      if (Array.isArray(arr) && arr.length) return arr;
    } catch (e) {}
    return [{ title: 'AI 回复', text: String(txt).trim(), skill: '' }];
  }

  function aiItemHTML(it) {
    var text = it.text || it.content || '';
    return '<div class="ai-item"><div class="t">' + esc(it.title || 'AI 回复') + '</div>'
      + '<div class="x">' + esc(text) + '</div>'
      + (it.skill ? '<div class="s">技巧：' + esc(it.skill) + '</div>' : '')
      + '<div class="row"><button class="copy" data-copy="' + escA(text) + '">复制这句</button></div></div>';
  }

  function promptText(q) {
    return '我是少儿羽毛球教练（木兰羽毛球，莆田城厢区）。\n'
      + '家长刚跟我说：「' + q + '」\n' + aiContext() + '\n'
      + '请给我3个可以直接说出口的回复（每个不超过3句，口语化、能直接念）：①先共情 ②问清真因 ③推进成交。'
      + '每条注明用了什么销售技巧，最后给一句我接下来该问的话。';
  }

  function runAI(q, outEl) {
    if (!q.trim()) { toast('先在搜索框输入家长说的话'); return; }
    var key = (state.ai.key || '').trim();
    if (!key) {
      outEl.innerHTML = '<div class="ai-err">还没填 API Key（在「我的」里填，填一次就行）。<br>'
        + '现在也可以：复制下面的提示词，粘到 DeepSeek / 豆包 / 微信 AI 里，一样出结果。<br><br>'
        + '<button class="copy" data-copy="' + escA(promptText(q)) + '" style="background:#fff;color:#0f766e;border:0;padding:7px 12px;border-radius:8px;font-weight:800;font-size:13px">复制给 AI 的提示词</button></div>';
      return;
    }
    outEl.innerHTML = '<div class="ai-loading">AI 正在想…（3~8 秒）</div>';
    var base = (state.ai.base || 'https://api.deepseek.com').replace(/\/+$/, '');
    var url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
    var body = {
      model: state.ai.model || 'deepseek-chat',
      temperature: 0.7,
      messages: [
        { role: 'system', content: SYS_PROMPT },
        { role: 'user', content: '我的情况：\n' + aiContext() + '\n\n家长刚说：「' + q + '」\n\n请给我3个版本。' }
      ]
    };
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 120)); });
      return r.json();
    }).then(function (j) {
      var txt = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (!txt) throw new Error('返回格式不对');
      var arr = parseAI(txt);
      outEl.innerHTML = arr.map(aiItemHTML).join('');
    }).catch(function (e) {
      outEl.innerHTML = '<div class="ai-err">调用失败：' + esc(e.message) + '<br>'
        + '检查一下 Key、地址、模型名，或者网络。也可以先用提示词模式。<br><br>'
        + '<button class="copy" data-copy="' + escA(promptText(q)) + '" style="background:#fff;color:#0f766e;border:0;padding:7px 12px;border-radius:8px;font-weight:800;font-size:13px">复制给 AI 的提示词</button></div>';
    });
  }

  /* ---------------- 语音 ---------------- */
  var recognizer = null;
  function initVoice() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      $('#micBtn').style.display = 'none';
      if ($('#pipMic')) $('#pipMic').style.display = 'none';
      return;
    }
    recognizer = new SR();
    recognizer.lang = 'zh-CN';
    recognizer.interimResults = true;
    recognizer.continuous = false;
    recognizer.maxAlternatives = 1;
  }

  function startVoice(inputEl, btnEl) {
    if (!recognizer) { toast('这个浏览器不支持语音，用键盘输入吧'); return; }
    if (state.voiceBusy) { try { recognizer.stop(); } catch (e) {} return; }
    var baseVal = inputEl.value;
    recognizer.onresult = function (ev) {
      var s = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) s += ev.results[i][0].transcript;
      inputEl.value = (baseVal + s).trim();
      if (inputEl.id === 'q') { onQuery(inputEl.value); }
      else { renderPip(); }
    };
    recognizer.onerror = function (e) {
      state.voiceBusy = false; btnEl.classList.remove('rec');
      if (e.error === 'not-allowed') toast('没有麦克风权限，去浏览器设置里开一下');
      else if (e.error !== 'aborted') toast('没听清，再说一次');
    };
    recognizer.onend = function () {
      state.voiceBusy = false; btnEl.classList.remove('rec');
      if (inputEl.id === 'q') renderResult();
    };
    try {
      state.voiceBusy = true; btnEl.classList.add('rec');
      recognizer.start();
      toast('正在听，直接说家长说了什么');
    } catch (e) { state.voiceBusy = false; btnEl.classList.remove('rec'); }
  }

  /* ---------------- 悬浮小窗 ---------------- */
  var pipWin = null;
  var pipPanelEl = null;
  function renderPip() {
    var panelEl = pipPanelEl || document.getElementById('pipPanel');
    if (!panelEl) return;
    var doc = panelEl.ownerDocument;            // 面板可能被挪进画中画窗口
    var inp = doc.getElementById('pipInput');
    if (!inp) return;
    var q = inp.value.trim();
    var body = doc.getElementById('pipBody');
    if (!body) return;
    if (!q) {
      body.innerHTML = '<div class="empty" style="padding:16px 8px;font-size:12.5px">输入或说一句家长的话，这里直接出回复。</div>';
      return;
    }
    var list = search(q);
    var head = '<button class="pip-ai" id="pipAi">✨ AI 帮我回</button>';
    if (!list.length) {
      body.innerHTML = head + '<div class="card"><h3>套万能四步</h3>'
        + '<div class="reply" data-tier="接住"><div class="meta"><span class="tier-b">接住</span></div>'
        + '<p class="txt">「您说的这个我特别理解。」</p></div>'
        + '<div class="reply" data-tier="问清"><div class="meta"><span class="tier-b">问清</span></div>'
        + '<p class="txt">「您是担心' + esc(q) + '这件事本身，还是担心孩子坚持不下来？」</p>'
        + '<div class="row"><button class="copy" data-copy="' + escA('您说的这个我特别理解。不过我想问一下，您是担心' + q + '这件事本身，还是担心孩子坚持不下来？') + '">复制这句</button></div></div>'
        + '<div id="pipAiOut"></div></div>';
      return;
    }
    body.innerHTML = head + cardHTML(list[0], q) + '<div id="pipAiOut"></div>';
  }

  function openPip() {
    if (!('documentPictureInPicture' in window)) {
      window.open(location.pathname + '?mini=1', 'tan', 'width=430,height=760');
      return;
    }
    if (pipWin && !pipWin.closed) { pipWin.close(); return; }
    documentPictureInPicture.requestWindow({ width: 430, height: 700 })
      .then(function (w) {
        pipWin = w;
        $$('link[rel="stylesheet"]').forEach(function (l) {
          var c = l.cloneNode();
          w.document.head.appendChild(c);
        });
        w.document.title = '谈单助手';
        w.document.body.style.margin = '0';
        w.document.body.style.height = '100vh';
        var panel = $('#pipPanel');
        pipPanelEl = panel;
        panel.style.display = 'flex';
        w.document.body.appendChild(panel);

        // 节点被移进另一个窗口后，原来的监听会失效，所以在浮窗自己的 document 上重新挂
        w.document.addEventListener('click', function (e) {
          if (e.target && e.target.id === 'pipAi') {
            var out = w.document.getElementById('pipAiOut');
            if (out) runAI(w.document.getElementById('pipInput').value, out);
            return;
          }
          handleActionClick(e, w.document);
        });
        w.document.addEventListener('input', function (e) {
          if (e.target && e.target.id === 'pipInput') renderPip();
        });
        w.document.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' && e.target && e.target.id === 'pipInput') {
            e.preventDefault(); renderPip();
          }
        });

        renderPip();
        w.addEventListener('pagehide', function () {
          document.body.appendChild(panel);
          panel.style.display = 'none';
        });
        toast('浮窗已打开，可以拖到微信旁边');
      }).catch(function (e) { toast('浏览器不支持浮窗，用普通窗口吧'); });
  }

  /* ---------------- 事件 ---------------- */
  function switchTab(name) {
    state.tab = name;
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === name); });
    $$('.tab').forEach(function (t) { t.classList.toggle('on', t.id === 'tab-' + name); });
    if (name === 'lib') { renderCatbar(); renderLib(); }
    if (name === 'price') renderPrice();
    if (name === 'mine') renderMine();
  }

  var qTimer = null;
  function onQuery(v) {
    $('#searchbox').classList.toggle('has-q', !!v);
    clearTimeout(qTimer);
    qTimer = setTimeout(function () {
      if (state.tab === 'lib') renderLib();
      else { switchTab('rescue'); renderResult(); }
    }, 120);
  }

  function handleActionClick(e, root) {
    var el = e.target;
    var view = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    var cp = el.closest ? el.closest('[data-copy]') : null;
    if (cp) {
      copyText(cp.getAttribute('data-copy'), view);
      if (cp.classList.contains('copy')) {
        var old = cp.textContent;
        cp.textContent = '已复制 ✓'; cp.classList.add('done');
        setTimeout(function () { cp.textContent = old; cp.classList.remove('done'); }, 1400);
      }
      return true;
    }
    var st = el.closest ? el.closest('[data-star]') : null;
    if (st) {
      var id = st.getAttribute('data-star'), i = state.favs.indexOf(id);
      if (i > -1) { state.favs.splice(i, 1); st.classList.remove('on'); st.textContent = '☆'; toast('已取消收藏'); }
      else { state.favs.push(id); st.classList.add('on'); st.textContent = '★'; toast('已收藏'); }
      save();
      if (state.tab === 'mine') renderFavs();
      return true;
    }
    var dl = el.closest ? el.closest('[data-del]') : null;
    if (dl) {
      var cid = dl.getAttribute('data-del');
      if (confirm('确定删除这条自定义话术？')) {
        state.customs = state.customs.filter(function (c) { return c.id !== cid; });
        save(); renderCustoms(); renderCatbar(); toast('已删除');
      }
      return true;
    }
    return false;
  }

  function bind() {
    $$('#tabs button').forEach(function (b) {
      b.onclick = function () { switchTab(b.getAttribute('data-tab')); };
    });

    var q = $('#q');
    q.addEventListener('input', function () { onQuery(q.value); });
    $('#clr').onclick = function () { q.value = ''; onQuery(''); };
    $('#micBtn').onclick = function () { startVoice(q, this); };

    document.addEventListener('click', function (e) { handleActionClick(e, document); });

    // AI
    $('#aiAsk').onclick = function () { runAI($('#q').value, $('#aiOut')); };

    // AI 设置
    $('#aiTest').onclick = function () {
      state.ai.base = $('#aiBase').value.trim() || 'https://api.deepseek.com';
      state.ai.key = $('#aiKey').value.trim();
      state.ai.model = $('#aiModel').value.trim() || 'deepseek-chat';
      save();
      var out = $('#aiOut');
      runAI('测试一下：家长说“太贵了”', out);
      switchTab('rescue');
      toast('已保存，正在测试…');
    };
    $('#aiClear').onclick = function () {
      state.ai.key = ''; $('#aiKey').value = ''; save(); toast('Key 已清空');
    };

    // 课程信息
    $('#saveSet').onclick = function () {
      $$('#settingsForm [data-set]').forEach(function (inp) {
        state.settings[inp.getAttribute('data-set')] = inp.value.trim();
      });
      save(); toast('已保存，所有话术已更新');
      renderResult(); renderSop(); renderClosing(); renderFollowup(); renderPrice();
    };
    $('#resetSet').onclick = function () {
      if (!confirm('恢复成默认数字？')) return;
      state.settings = Object.assign({}, D.settings);
      save(); renderSettings(); toast('已恢复默认');
    };

    // 自定义话术
    $('#addCustom').onclick = function () {
      var t = $('#cTitle').value.trim(), tx = $('#cText').value.trim();
      if (!t || !tx) { toast('标题和回答都要填'); return; }
      var qs = $('#cQuotes').value.split(/[,，、\s]+/).filter(Boolean);
      state.customs.push({ id: 'c_' + Date.now(), title: t, quotes: qs, kw: qs, text: tx, close: '' });
      save();
      $('#cTitle').value = ''; $('#cQuotes').value = ''; $('#cText').value = '';
      renderCustoms(); renderCatbar(); toast('已添加');
    };

    // 导出 / 导入
    $('#exportBtn').onclick = function () {
      var data = JSON.stringify({ settings: state.settings, ai: state.ai, favs: state.favs, customs: state.customs, theme: state.theme }, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '谈单助手备份.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      toast('已导出');
    };
    $('#importBtn').onclick = function () { $('#importFile').click(); };
    $('#importFile').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = JSON.parse(r.result);
          if (d.settings) state.settings = Object.assign({}, D.settings, d.settings);
          if (d.ai) state.ai = Object.assign({}, state.ai, d.ai);
          if (Array.isArray(d.favs)) state.favs = d.favs;
          if (Array.isArray(d.customs)) state.customs = d.customs;
          save(); renderMine(); renderCatbar(); renderResult(); toast('导入成功');
        } catch (err) { toast('文件读不出来，可能不是备份文件'); }
      };
      r.readAsText(f); e.target.value = '';
    };

    $('#printBtn').onclick = function () {
      $$('.step').forEach(function (s) { s.classList.add('open'); });
      setTimeout(function () { window.print(); }, 120);
    };

    $('#themeBtn').onclick = function () {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(); save();
    };
    $('#pipBtn').onclick = openPip;

    // 浮窗内部事件
    var panel = $('#pipPanel');
    if (panel) {
      panel.addEventListener('click', function (e) {
        if (e.target.id === 'pipAi') {
          var out = e.target.ownerDocument.getElementById('pipAiOut');
          if (out) runAI(e.target.ownerDocument.getElementById('pipInput').value, out);
          return;
        }
        handleActionClick(e, panel);
      });
      $('#pipInput').addEventListener('input', renderPip);
      $('#pipMic').addEventListener('click', function () { startVoice($('#pipInput'), this); });
    }
  }

  function applyTheme() {
    document.body.classList.toggle('dark', state.theme === 'dark');
    $('#themeBtn').textContent = state.theme === 'dark' ? '☀️' : '🌙';
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    load();
    applyTheme();
    initVoice();
    renderChips(); renderFormula(); renderSop(); renderClosing();
    renderFollowup(); renderPrinciples();
    bind();
    renderResult();

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
