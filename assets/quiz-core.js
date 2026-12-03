/**
 * 纯逻辑层：组卷、判分、统计（不依赖 DOM，可在 Node 中单测）
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.SurveyCore = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var TYPE_NAME = { single: '单项选择', multi: '多项选择', judge: '判断题' };

  function normalize(q) {
    return {
      id: q.id,
      src: q.src,
      grp: q.grp,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      analysis: q.analysis || '',
      type: q.type,
      typeName: TYPE_NAME[q.type] || '选择题',
      full: q.type === 'multi' ? 2 : 1
    };
  }

  /** 按来源组卷；srcId 为 'all' 时返回全部题目 */
  function buildList(data, srcId) {
    var items = data.items.filter(function (it) {
      return srcId === 'all' || it.src === srcId;
    });
    return items.map(normalize);
  }

  function totalScore(list) {
    return list.reduce(function (sum, q) { return sum + q.full; }, 0);
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var sa = a.slice().sort(function (x, y) { return x - y; });
    var sb = b.slice().sort(function (x, y) { return x - y; });
    for (var i = 0; i < sa.length; i++) {
      if (sa[i] !== sb[i]) return false;
    }
    return true;
  }

  /**
   * 判分：全对得满分（单选/判断 1 分、多选 2 分）；
   * 多选少选且所选均正确，每项 1 分；多选/错选 0 分。
   */
  function grade(q, picked) {
    var right = sameSet(picked, q.answer);
    if (right) return { got: q.full, right: true };
    var allIn = picked.length > 0 && picked.every(function (k) {
      return q.answer.indexOf(k) >= 0;
    });
    return { got: allIn ? picked.length : 0, right: false };
  }

  function totals(list, answers) {
    var score = 0, right = 0, part = 0, wrong = 0, none = 0;
    answers.forEach(function (a) {
      score += a.got || 0;
      if (!a.done) none += 1;
      else if (a.right) right += 1;
      else if (a.got > 0) part += 1;
      else wrong += 1;
    });
    var max = totalScore(list);
    return {
      score: score, total: max, right: right, part: part,
      wrong: wrong, none: none,
      accuracy: max > 0 ? Math.round((score / max) * 100) : 0
    };
  }

  function lettersOf(indexes) {
    var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    return indexes
      .slice()
      .sort(function (a, b) { return a - b; })
      .map(function (k) { return letters[k]; })
      .join('');
  }

  /** 判断题用“正确/错误”表示，其余用字母 */
  function answerText(q, indexes) {
    if (q && q.type === 'judge') {
      return indexes.map(function (k) { return k === 0 ? '正确' : '错误'; }).join('、');
    }
    return lettersOf(indexes);
  }

  function formatTime(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
  }

  function gradeLabel(accuracy) {
    if (accuracy >= 90) return '优秀';
    if (accuracy >= 80) return '良好';
    if (accuracy >= 70) return '中等';
    if (accuracy >= 60) return '及格';
    return '继续加油';
  }

  return {
    buildList: buildList,
    totalScore: totalScore,
    grade: grade,
    totals: totals,
    lettersOf: lettersOf,
    answerText: answerText,
    formatTime: formatTime,
    gradeLabel: gradeLabel,
    sameSet: sameSet
  };
});
