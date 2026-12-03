/**
 * 页面交互层（题库版）
 * 依赖：window.SURVEY_BANK（题库）、window.SurveyCore（判分逻辑）
 */
(function () {
  'use strict';

  var DATA = window.SURVEY_BANK;
  var Core = window.SurveyCore;
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  var BEST_KEY = 'survey-bank-best-v1';
  var PICK_KEY = 'survey-bank-pick-v1';
  var ICONS = { 'all': '全', 'ex': '习', 'p18': '18', 'p19': '19', 'p2324': '23', 'pb': 'B' };
  var ICON_CLASS = { 'all': 'icon-c', 'ex': 'icon-a', 'p18': 'icon-b', 'p19': 'icon-b', 'p2324': 'icon-b', 'pb': 'icon-b' };

  var S = {
    src: 'all',
    list: [],
    answers: [],
    idx: 0,
    elapsed: 0,
    timer: null,
    view: 'home',
    retry: [],
    isRetry: false,
    pick: 20
  };

  var el = {};

  function $(id) { return document.getElementById(id); }

  function esc(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function sourceById(id) {
    for (var i = 0; i < DATA.sources.length; i++) {
      if (DATA.sources[i].id === id) return DATA.sources[i];
    }
    return { id: id, name: '题库', desc: '' };
  }

  /* ---------------- 最佳成绩 ---------------- */
  function loadBest() {
    try {
      return JSON.parse(window.localStorage.getItem(BEST_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function saveBest(src, score, total) {
    var best = loadBest();
    if (!best[src] || score > best[src].score) {
      best[src] = { score: score, total: total };
      try {
        window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
      } catch (e) { /* 忽略 */ }
    }
    renderBest();
  }

  function renderBest() {
    var best = loadBest();
    DATA.sources.forEach(function (s) {
      var node = $('best-' + s.id);
      if (!node) return;
      var item = best[s.id];
      node.textContent = item ? '最佳 ' + item.score + '/' + item.total : '最佳 —';
    });
  }

  /* ---------------- 视图 ---------------- */
  function showView(name) {
    S.view = name;
    document.body.setAttribute('data-view', name);
    ['home', 'quiz', 'result'].forEach(function (v) {
      var node = $('view-' + v);
      if (node) node.hidden = v !== name;
    });
    window.scrollTo(0, 0);
  }

  /* ---------------- 首页 ---------------- */
  function initHome() {
    var counts = {};
    DATA.items.forEach(function (it) { counts[it.src] = (counts[it.src] || 0) + 1; });

    var html = DATA.sources.map(function (s) {
      var count = s.id === 'all' ? DATA.items.length : (counts[s.id] || 0);
      var cls = s.id === 'all' ? 'mode-card mode-card--all' : 'mode-card';
      var desc = s.desc + ' · ' + count + ' 题';
      return '<button class="' + cls + '" type="button" data-src="' + s.id + '">' +
        '<span class="mode-icon ' + (ICON_CLASS[s.id] || 'icon-b') + '" aria-hidden="true">' + (ICONS[s.id] || '题') + '</span>' +
        '<span class="mode-body"><strong>' + esc(s.name) + '</strong><em>' + esc(desc) + '</em></span>' +
        '<span class="mode-best" id="best-' + s.id + '">最佳 —</span>' +
        '</button>';
    }).join('');

    $('source-list').innerHTML = html;

    var analyses = DATA.items.filter(function (it) { return it.analysis; }).length;
    $('stat-count').textContent = DATA.items.length;
    $('stat-src').textContent = DATA.sources.length - 1;
    $('stat-analysis').textContent = analyses;
    $('hero-sub').textContent = '客观题 ' + DATA.items.length + ' 道 · 单项选择 / 多项选择 / 判断';

    renderBest();
  }

  /* ---------------- 随机抽题 ---------------- */
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pickList(src) {
    var list = shuffle(Core.buildList(DATA, src));
    if (S.pick > 0 && S.pick < list.length) list = list.slice(0, S.pick);
    return list;
  }

  function loadPick() {
    var v = window.localStorage.getItem(PICK_KEY);
    var n = v === null ? 20 : Number(v);
    return isNaN(n) || n < 0 ? 20 : n;
  }

  function renderPick() {
    var btns = document.querySelectorAll('.pick-btn');
    Array.prototype.forEach.call(btns, function (b) {
      var n = Number(b.getAttribute('data-count'));
      if (n === S.pick) b.classList.add('active');
      else b.classList.remove('active');
    });
  }

  /* ---------------- 答题 ---------------- */
  function start(src) {
    S.src = src;
    S.list = pickList(src);
    if (!S.list.length) return;

    S.answers = S.list.map(function () {
      return { picked: [], done: false, got: 0, right: false };
    });
    S.idx = 0;
    S.elapsed = 0;
    S.isRetry = false;

    $('pill-mode').textContent = sourceById(src).name +
      (S.pick > 0 && S.pick < Core.buildList(DATA, src).length ? ' · 随机 ' + S.list.length + ' 题' : ' · 随机顺序');
    $('meta-time').textContent = '00:00';
    showView('quiz');
    startTimer();
    renderQuestion();
  }

  function startTimer() {
    stopTimer();
    S.timer = window.setInterval(function () {
      if (document.hidden) return;
      S.elapsed += 1;
      $('meta-time').textContent = Core.formatTime(S.elapsed);
    }, 1000);
  }

  function stopTimer() {
    if (S.timer) {
      window.clearInterval(S.timer);
      S.timer = null;
    }
  }

  function renderQuestion() {
    var q = S.list[S.idx];
    var rec = S.answers[S.idx];
    if (!q) return;

    $('q-no').textContent = S.idx + 1;
    $('q-type').textContent = (q.grp ? q.grp + ' · ' : '') + q.typeName + ' · ' + q.full + ' 分';
    $('q-stem').textContent = q.stem;
    $('pill-type').textContent = q.typeName;

    renderOptions();
    renderFeedback();

    $('q-hint').hidden = !(q.type === 'multi' && !rec.done);

    var done = S.answers.filter(function (a) { return a.done; }).length;
    var percent = Math.round((done / S.list.length) * 100);
    $('progress-bar').style.width = percent + '%';
    $('progress').setAttribute('aria-valuenow', percent);
    $('meta-pos').textContent = (S.idx + 1) + ' / ' + S.list.length;
    $('meta-score').textContent = '得分 ' + scoreSum();

    $('btn-prev').disabled = S.idx === 0;
    var needConfirm = q.type === 'multi' && !rec.done;
    $('btn-confirm').hidden = !needConfirm;
    $('btn-next').hidden = needConfirm;
    $('btn-next').textContent = S.idx === S.list.length - 1 ? '查看成绩' : '下一题';
  }

  function renderOptions() {
    var q = S.list[S.idx];
    var rec = S.answers[S.idx];

    var html = q.options.map(function (text, i) {
      var cls = 'option';
      var mark = '';
      if (!rec.done) {
        if (rec.picked.indexOf(i) >= 0) cls += ' picked';
      } else if (q.answer.indexOf(i) >= 0) {
        cls += ' right';
        mark = '√';
      } else if (rec.picked.indexOf(i) >= 0) {
        cls += ' wrong';
        mark = '×';
      }

      return '<button type="button" class="' + cls + '" data-i="' + i + '"' +
        (rec.done ? ' disabled' : '') + ' aria-pressed="' + (rec.picked.indexOf(i) >= 0) + '">' +
        '<span class="opt-key">' + LETTERS[i] + '</span>' +
        '<span class="opt-text">' + esc(text) + '</span>' +
        (mark ? '<span class="opt-mark">' + mark + '</span>' : '') +
        '</button>';
    }).join('');

    $('options').innerHTML = html;
  }

  function renderFeedback() {
    var q = S.list[S.idx];
    var rec = S.answers[S.idx];
    var box = $('feedback');

    if (!rec.done) {
      box.hidden = true;
      return;
    }

    var title;
    var cls = 'feedback';
    if (rec.right) {
      title = '完全正确 +' + rec.got + ' 分';
    } else if (rec.got > 0) {
      title = '少选，得 ' + rec.got + ' 分（全部选对可得 ' + q.full + ' 分）';
      cls += ' is-part';
    } else {
      title = '回答错误 +0 分';
      cls += ' is-bad';
    }

    box.className = cls;
    box.hidden = false;
    $('fb-title').textContent = title;
    $('fb-answer').textContent = '正确答案 ' + Core.answerText(q, q.answer);
    $('fb-text').textContent = q.analysis || '';
    $('fb-text').hidden = !q.analysis;
  }

  function scoreSum() {
    return S.answers.reduce(function (sum, a) { return sum + a.got; }, 0);
  }

  function selectOption(i) {
    var q = S.list[S.idx];
    var rec = S.answers[S.idx];
    if (!q || rec.done || i < 0 || i >= q.options.length) return;

    if (q.type !== 'multi') {
      rec.picked = [i];
      check();
      return;
    }

    var pos = rec.picked.indexOf(i);
    if (pos >= 0) rec.picked.splice(pos, 1);
    else rec.picked.push(i);
    renderOptions();
    $('q-hint').hidden = false;
  }

  function check() {
    var q = S.list[S.idx];
    var rec = S.answers[S.idx];
    var result = Core.grade(q, rec.picked);
    rec.done = true;
    rec.got = result.got;
    rec.right = result.right;
    renderQuestion();
  }

  function confirmAnswer() {
    var rec = S.answers[S.idx];
    if (!rec.picked.length) {
      var hint = $('q-hint');
      hint.hidden = false;
      hint.textContent = '请先勾选至少一个选项';
      window.setTimeout(function () {
        hint.textContent = '多选题：可选多项，选好后点「确认答案」';
      }, 1400);
      return;
    }
    check();
  }

  function goNext() {
    if (S.idx < S.list.length - 1) {
      S.idx += 1;
      renderQuestion();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      finish();
    }
  }

  function goPrev() {
    if (S.idx === 0) return;
    S.idx -= 1;
    renderQuestion();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function finish() {
    var undone = S.answers.filter(function (a) { return !a.done; }).length;
    if (undone > 0) {
      var ok = window.confirm('还有 ' + undone + ' 题未作答，未作答按 0 分计算。确定交卷吗？');
      if (!ok) return;
    }
    stopTimer();
    var t = Core.totals(S.list, S.answers);
    if (!S.isRetry) saveBest(S.src, t.score, t.total);
    renderResult(t);
    showView('result');
  }

  /* ---------------- 结果 ---------------- */
  function renderResult(t) {
    $('result-mode').textContent = sourceById(S.src).name;
    $('result-score').textContent = t.score;
    $('result-total').textContent = '/ ' + t.total + ' 分';
    $('result-sub').textContent = '正确率 ' + t.accuracy + '% · 用时 ' + Core.formatTime(S.elapsed) +
      ' · ' + Core.gradeLabel(t.accuracy);

    $('r-right').textContent = t.right;
    $('r-part').textContent = t.part;
    $('r-wrong').textContent = t.wrong;
    $('r-none').textContent = t.none;
    $('review-count').textContent = S.list.length;

    var cards = S.list.map(function (q, i) {
      var rec = S.answers[i];
      var status = 'none';
      var label = '未答';
      if (rec.done) {
        if (rec.right) { status = 'right'; label = '正确'; }
        else if (rec.got > 0) { status = 'part'; label = '少选'; }
        else { status = 'wrong'; label = '错误'; }
      }

      var opts = q.options.map(function (text, k) {
        var cls = 'rv-opt';
        if (q.answer.indexOf(k) >= 0) cls += ' key';
        if (rec.picked.indexOf(k) >= 0 && q.answer.indexOf(k) < 0) cls += ' bad';
        return '<div class="' + cls + '"><span class="rv-key">' + LETTERS[k] + '</span>' +
          '<span class="rv-text">' + esc(text) + '</span></div>';
      }).join('');

      var mine = rec.picked.length ? Core.answerText(q, rec.picked) : '未作答';

      return '<article class="rv-card">' +
        '<div class="rv-head">' +
          '<span class="rv-no">' + (i + 1) + '</span>' +
          '<span class="rv-type">' + esc(q.grp || '') + ' · ' + q.typeName + '</span>' +
          '<span class="badge badge-' + status + '">' + label + '</span>' +
          '<span class="rv-score">+' + rec.got + '/' + q.full + '</span>' +
        '</div>' +
        '<p class="rv-stem">' + esc(q.stem) + '</p>' +
        '<div class="rv-opts">' + opts + '</div>' +
        '<div class="rv-ans">' +
          '<span class="tag tag-mine">你的答案 ' + mine + '</span>' +
          '<span class="tag tag-key">正确答案 ' + Core.answerText(q, q.answer) + '</span>' +
        '</div>' +
        (q.analysis ? '<p class="rv-analysis">' + esc(q.analysis) + '</p>' : '') +
        '</article>';
    }).join('');

    $('review').innerHTML = cards;

    S.retry = S.list.filter(function (q, i) { return S.answers[i].got < q.full; });
    $('btn-retry-wrong').hidden = S.retry.length === 0;
  }

  /* ---------------- 事件 ---------------- */
  function bind() {
    document.addEventListener('click', function (e) {
      var pickBtn = e.target.closest ? e.target.closest('.pick-btn') : null;
      if (pickBtn) {
        S.pick = Number(pickBtn.getAttribute('data-count')) || 0;
        try { window.localStorage.setItem(PICK_KEY, String(S.pick)); } catch (err) { /* 忽略 */ }
        renderPick();
        return;
      }
      var card = e.target.closest ? e.target.closest('.mode-card') : null;
      if (card) {
        start(card.getAttribute('data-src'));
      }
    });

    $('options').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.option') : null;
      if (!btn || btn.disabled) return;
      selectOption(Number(btn.getAttribute('data-i')));
    });

    $('btn-confirm').addEventListener('click', confirmAnswer);
    $('btn-next').addEventListener('click', goNext);
    $('btn-prev').addEventListener('click', goPrev);
    $('btn-finish').addEventListener('click', finish);

    $('btn-retry-wrong').addEventListener('click', function () {
      if (!S.retry.length) return;
      var list = S.retry.slice();
      S.retry = [];
      /* 用“错题重做”临时替换列表 */
      S.list = list;
      S.answers = list.map(function () { return { picked: [], done: false, got: 0, right: false }; });
      S.idx = 0;
      S.elapsed = 0;
      S.isRetry = true;
      $('pill-mode').textContent = '错题重做';
      $('meta-time').textContent = '00:00';
      showView('quiz');
      startTimer();
      renderQuestion();
    });

    $('btn-again').addEventListener('click', function () { start(S.src); });
    $('btn-home').addEventListener('click', function () {
      showView('home');
      renderBest();
    });

    document.addEventListener('keydown', function (e) {
      if (S.view !== 'quiz') return;
      var q = S.list[S.idx];
      var rec = S.answers[S.idx];
      if (!q || !rec) return;

      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (q.type === 'multi' && !rec.done) confirmAnswer();
        else goNext();
        return;
      }
      if (/^[1-6]$/.test(e.key)) { selectOption(Number(e.key) - 1); return; }
      var idx = LETTERS.indexOf(e.key.toUpperCase());
      if (idx >= 0) selectOption(idx);
    });
  }

  function init() {
    if (!DATA || !Core) {
      document.body.innerHTML = '<p style="padding:40px;text-align:center">题库加载失败，请检查 assets/questions.js</p>';
      return;
    }
    initHome();
    S.pick = loadPick();
    renderPick();
    bind();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

