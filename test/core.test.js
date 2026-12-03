/**
 * 题库与判分逻辑测试：node test/core.test.js
 */
const assert = require('assert');
const path = require('path');

const DATA = require(path.join(__dirname, '..', 'assets', 'questions.js'));
const Core = require(path.join(__dirname, '..', 'assets', 'quiz-core.js'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('  ✓ ' + name);
}

console.log('题库');

test('共 213 题，五个来源', () => {
  assert.strictEqual(DATA.items.length, 213);
  const counts = {};
  DATA.items.forEach((i) => { counts[i.src] = (counts[i.src] || 0) + 1; });
  assert.deepStrictEqual(counts, { ex: 105, p18: 45, p19: 40, p2324: 13, pb: 10 });
});

test('每题都有题干、选项和合法答案', () => {
  DATA.items.forEach((q) => {
    assert.ok(q.stem && q.stem.length > 4, q.id + ' 题干');
    assert.ok(q.options.length >= 2, q.id + ' 选项数');
    assert.ok(q.answer.length >= 1, q.id + ' 答案');
    q.answer.forEach((k) => {
      assert.ok(k >= 0 && k < q.options.length, q.id + ' 答案越界');
    });
    if (q.type === 'single' || q.type === 'judge') {
      assert.strictEqual(q.answer.length, 1, q.id + ' 单选/判断答案数');
    }
  });
});

test('判断题选项固定为 正确 / 错误', () => {
  DATA.items.filter((q) => q.type === 'judge').forEach((q) => {
    assert.deepStrictEqual(q.options, ['正确', '错误'], q.id);
  });
});

console.log('组卷');

test('全部与各来源题量正确', () => {
  assert.strictEqual(Core.buildList(DATA, 'all').length, 213);
  assert.strictEqual(Core.buildList(DATA, 'ex').length, 105);
  assert.strictEqual(Core.buildList(DATA, 'p18').length, 45);
  assert.strictEqual(Core.buildList(DATA, 'p19').length, 40);
  assert.strictEqual(Core.buildList(DATA, 'p2324').length, 13);
  assert.strictEqual(Core.buildList(DATA, 'pb').length, 10);
});

test('满分 223（多选 2 分、其余 1 分）', () => {
  assert.strictEqual(Core.totalScore(Core.buildList(DATA, 'all')), 223);
});

console.log('判分');

test('单选/判断：对 1 分、错 0 分', () => {
  const q = Core.buildList(DATA, 'ex')[0];
  assert.deepStrictEqual(Core.grade(q, q.answer.slice()), { got: 1, right: true });
  assert.deepStrictEqual(Core.grade(q, [q.answer[0] === 0 ? 1 : 0]), { got: 0, right: false });
  const j = Core.buildList(DATA, 'ex').find((x) => x.type === 'judge');
  assert.strictEqual(Core.grade(j, j.answer).got, 1);
});

test('多选：全对 2 分、少选每项 1 分、错选 0 分', () => {
  const m = Core.buildList(DATA, 'p18').find((x) => x.type === 'multi');
  assert.deepStrictEqual(Core.grade(m, m.answer.slice()), { got: 2, right: true });
  assert.deepStrictEqual(Core.grade(m, [m.answer[0]]), { got: 1, right: false });
  const wrong = m.options.map((_, k) => k).find((k) => m.answer.indexOf(k) < 0);
  assert.deepStrictEqual(Core.grade(m, [m.answer[0], wrong]), { got: 0, right: false });
});

console.log('统计与工具');

test('全对得满分、正确率 100%', () => {
  const list = Core.buildList(DATA, 'all');
  const answers = list.map((q) => {
    const g = Core.grade(q, q.answer.slice());
    return { picked: q.answer.slice(), done: true, got: g.got, right: g.right };
  });
  const t = Core.totals(list, answers);
  assert.strictEqual(t.score, 223);
  assert.strictEqual(t.accuracy, 100);
  assert.strictEqual(t.right, 213);
});

test('答案文本与时间格式', () => {
  const j = DATA.items.find((q) => q.type === 'judge');
  assert.strictEqual(Core.answerText(Core.buildList(DATA, 'ex').find((x) => x.type === 'judge'), j.answer), j.answer[0] === 0 ? '正确' : '错误');
  assert.strictEqual(Core.lettersOf([0, 1, 3]), 'ABD');
  assert.strictEqual(Core.formatTime(65), '01:05');
  assert.strictEqual(Core.gradeLabel(95), '优秀');
});

console.log('\n全部通过：' + passed + ' 项');

