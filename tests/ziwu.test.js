/**
 * 子午流注單元測試。執行：node tests/ziwu.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const GanZhi = new Function(fs.readFileSync(path.join(root, 'js/ganzhi.js'), 'utf8') + '\nreturn GanZhi;')();
const ZiWu = new Function('GanZhi', fs.readFileSync(path.join(root, 'js/ziwu.js'), 'utf8') + '\nreturn ZiWu;')(GanZhi);

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL:', msg);
  }
}
function eq(actual, expected, msg) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failed += 1;
    console.error('FAIL:', msg);
    console.error('  expected', expected);
    console.error('  actual  ', actual);
  }
}

const points = JSON.parse(fs.readFileSync(path.join(root, 'assets/points-data.json'), 'utf8'));
for (const name of ZiWu.collectPointNames()) {
  assert(points[name], `穴位資料缺少 ${name}`);
}
assert(ZiWu.START_ZHI.癸 === '亥', '癸日起井必須硬編碼為亥');

/* 靈龜八法既有結果不被改動 */
{
  const a = GanZhi.calculate(new Date('2026-12-02T08:00:00'));
  eq([a.dayGan + a.dayZhi, a.hourGan + a.hourZhi, a.total, a.remainder, a.main, a.paired],
    ['庚戌', '庚辰', 32, 5, '照海', '列缺'], '案例一靈龜');
  const b = GanZhi.calculate(new Date('2026-11-30T20:00:00'));
  eq([b.dayGan + b.dayZhi, b.hourGan + b.hourZhi, b.total, b.remainder, b.main, b.paired],
    ['戊申', '壬戌', 27, 9, '列缺', '照海'], '案例二靈龜');
}

/* 案例一 庚辰：納甲井穴商陽；納子胃經 */
{
  const d = new Date('2026-12-02T08:00:00');
  const n = ZiWu.najia(d);
  eq([n.isOpen, n.ownerStem, n.fromYesterday, n.sequenceLabel, n.primary, n.primaryMeridian, n.primaryShu, n.yuan],
    [true, '庚', false, '井金', '商陽', '大腸經', '井', null], '案例一納甲');
  const z = ZiWu.nazi(d);
  eq([z.channel, z.cards.map(c => c.name).join(','), z.cards.map(c => c.yi).join(',')],
    ['足陽明胃經', '足三里,解溪,厲兌', 'false,false,false'], '案例一納子');
}

/* 案例二 壬戌：束骨 + 衝陽 */
{
  const n = ZiWu.najia(new Date('2026-11-30T20:00:00'));
  eq([n.isOpen, n.ownerStem, n.sequence, n.primary, n.primaryShu, n.primaryMeridian, n.yuan, n.yuanShu, n.yuanMeridian],
    [true, '戊', '輸', '束骨', '輸', '膀胱經', '衝陽', '原', '胃經'], '案例二納甲');
  const z = ZiWu.nazi(new Date('2026-11-30T20:00:00'));
  eq(z.cards.map(c => `${c.role}:${c.name}:${c.meridian}:${c.shu}`),
    ['本:勞宮:心包經:滎', '母:中衝:心包經:井', '子:大陵:心包經:輸'], '案例二納子');
}

/* 案例三 辛亥日六時辰 */
{
  const expectChain = [
    ['2026-12-03T06:00:00', '辛', false, '井木', '少商', null],
    ['2026-12-03T10:00:00', '辛', false, '滎火', '然谷', null],
    ['2026-12-03T14:00:00', '辛', false, '輸土', '太衝', '太淵'],
    ['2026-12-03T18:00:00', '辛', false, '經金', '靈道', null],
    ['2026-12-03T22:00:00', '辛', false, '合水', '陰陵泉', null],
    ['2026-12-04T02:00:00', '辛', true,  '血歸包絡', '曲澤', null, '心包經', '合'],
  ];
  for (const [iso, owner, yday, label, primary, yuan, meridian, shu] of expectChain) {
    const n = ZiWu.najia(new Date(iso));
    eq([n.isOpen, n.ownerStem, n.fromYesterday, n.sequenceLabel, n.primary, n.yuan],
      [true, owner, yday, label, primary, yuan], `辛亥鏈 ${iso}`);
    if (meridian) eq([n.primaryMeridian, n.primaryShu], [meridian, shu], `辛亥鏈屬性 ${iso}`);
  }
}

/* 庚日動線溢到辛亥子時，開足三里 */
{
  const n = ZiWu.najia(new Date('2026-12-02T23:30:00'));
  eq([n.dayGan + n.hourZhi, n.isOpen, n.ownerStem, n.fromYesterday, n.sequenceLabel, n.primary, n.yuan],
    ['辛子', true, '庚', true, '合土', '足三里', null], '過日合穴');
}

/* 納子：肝本穴大敦，井穴走異經；大腸本穴商陽，井穴走異經 */
{
  const liver = ZiWu.nazi(new Date('2026-12-03T02:00:00'));
  eq(liver.cards.map(c => [c.name, c.role, c.yi, c.via, c.meridian, c.shu]), [
    ['大敦', '本', false, '', '肝經', '井'],
    ['陰谷', '母', true, '腎經', '腎經', '合'],
    ['少府', '子', true, '心經', '心經', '滎'],
  ], '丑時肝異經');
  const li = ZiWu.nazi(new Date('2026-12-03T06:00:00'));
  eq(li.cards.map(c => [c.name, c.role, c.yi, c.via]), [
    ['商陽', '本', false, ''],
    ['足三里', '母', true, '胃經'],
    ['足通谷', '子', true, '膀胱經'],
  ], '卯時大腸異經');
}

/* 甲日亥時閉穴，合日己開中封 */
{
  const calc = GanZhi.calculate(new Date('2026-12-06T22:00:00'));
  assert(calc.dayGan === '甲' && calc.hourZhi === '亥', `預期甲日亥時，實際 ${calc.dayGan}${calc.hourZhi}`);
  const n = ZiWu.najia(new Date('2026-12-06T22:00:00'));
  eq([n.isOpen, n.heStem, n.he && n.he.primary, n.he && n.he.yuan, n.he && n.he.sequenceLabel],
    [false, '己', '中封', null, '經金'], '甲日亥時合日互用');
}

/* 辛日丑時閉穴，合日丙承接乙日輸穴：太白 + 太衝 */
{
  const n = ZiWu.najia(new Date('2026-12-03T02:00:00'));
  eq([n.isOpen, n.heStem, n.he && n.he.ownerStem, n.he && n.he.primary, n.he && n.he.yuan],
    [false, '丙', '乙', '太白', '太衝'], '辛日丑時合日互用');
}

/* 六十日 × 十二時辰：不拋錯、開穴名稱都在資料庫、同一時辰不會被兩條動線同時認領 */
{
  const start = new Date(2026, 0, 1, 8, 0, 0);
  const hours = [23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21];
  for (let day = 0; day < 60; day++) {
    for (const hour of hours) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + day, hour, 30, 0);
      const n = ZiWu.najia(d);
      const z = ZiWu.nazi(d);
      const names = [];
      if (n.isOpen) {
        names.push(n.primary);
        if (n.yuan) names.push(n.yuan);
      } else if (n.he) {
        names.push(n.he.primary);
        if (n.he.yuan) names.push(n.he.yuan);
      }
      z.cards.forEach(c => names.push(c.name));
      for (const name of names) assert(points[name], `${d.toISOString()} 缺穴 ${name}`);
      const calc = GanZhi.calculate(d);
      const today = ZiWu.chainSlots(calc.dayGan).filter(s => s.dayOffset === 0 && s.zhiName === calc.hourZhi);
      const yStem = GanZhi.TIAN_GAN[(GanZhi.TIAN_GAN.indexOf(calc.dayGan) + 9) % 10];
      const spill = ZiWu.chainSlots(yStem).filter(s => s.dayOffset === 1 && s.zhiName === calc.hourZhi);
      assert(today.length + spill.length <= 1, `${calc.dayGan}${calc.hourZhi} 動線重疊`);
    }
  }
}

/* 納子十二時辰母子角色固定，只有丑、卯標異經 */
{
  const flags = {};
  [23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].forEach(hour => {
    const z = ZiWu.nazi(new Date(2026, 5, 15, hour, 0, 0));
    flags[z.zhi] = z.cards.filter(c => c.yi).map(c => c.role).join('');
    assert(z.cards[0].role === '本' && z.cards[0].yi === false, `${z.zhi} 本穴不標異`);
    assert(z.cards[1].role === '母' && z.cards[2].role === '子', `${z.zhi} 母子順序`);
  });
  eq(flags, {
    子:'', 丑:'母子', 寅:'', 卯:'母子', 辰:'', 巳:'',
    午:'', 未:'', 申:'', 酉:'', 戌:'', 亥:'',
  }, '異經只在丑、卯');
}

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('ziwu tests passed');
