/**
 * ziwu.js — 子午流注
 *
 * 納甲法：穴隨天干，自起井時辰沿同陰陽時辰接力六步
 * （井滎輸經合，第六步納穴）。動線可過午夜，落到次日。
 * 癸日起井時辰硬編碼為亥，不依公式順推。
 *
 * 納子法：穴按地支。本穴為與經脈五行相同的五輸穴。
 * 母穴、子穴以陰經木火土金水、陽經金水木火土推演。
 * 本穴若是井穴（肝、大腸），母穴與子穴改取異經本穴。
 *
 * 日干支、時干支一律取自 GanZhi.calculate（含 23:00 換日）。
 */

const ZiWu = (() => {

  const TIAN_GAN = GanZhi.TIAN_GAN;
  const DI_ZHI   = GanZhi.DI_ZHI;

  /* ── 十日值日 ── */
  const STEM = {
    甲: { channel:'足少陽膽經', short:'膽經', yin:false, element:'木' },
    乙: { channel:'足厥陰肝經', short:'肝經', yin:true,  element:'木' },
    丙: { channel:'手太陽小腸經', short:'小腸經', yin:false, element:'火' },
    丁: { channel:'手少陰心經', short:'心經', yin:true,  element:'火' },
    戊: { channel:'足陽明胃經', short:'胃經', yin:false, element:'土' },
    己: { channel:'足太陰脾經', short:'脾經', yin:true,  element:'土' },
    庚: { channel:'手陽明大腸經', short:'大腸經', yin:false, element:'金' },
    辛: { channel:'手太陰肺經', short:'肺經', yin:true,  element:'金' },
    壬: { channel:'足太陽膀胱經', short:'膀胱經', yin:false, element:'水' },
    癸: { channel:'足少陰腎經', short:'腎經', yin:true,  element:'水' },
  };

  /* 起井時支。癸日固定亥時。 */
  const START_ZHI = {
    甲:'戌', 乙:'酉', 丙:'申', 丁:'未', 戊:'午',
    己:'巳', 庚:'辰', 辛:'卯', 壬:'寅', 癸:'亥',
  };

  const YANG_SEQ = [
    { pos:'井', element:'金' },
    { pos:'滎', element:'水' },
    { pos:'輸', element:'木' },
    { pos:'經', element:'火' },
    { pos:'合', element:'土' },
  ];
  const YIN_SEQ = [
    { pos:'井', element:'木' },
    { pos:'滎', element:'火' },
    { pos:'輸', element:'土' },
    { pos:'經', element:'金' },
    { pos:'合', element:'水' },
  ];

  /* 陽經：井金、滎水、輸木、原、經火、合土 */
  const YANG_POINTS = {
    甲: { 井:'足竅陰', 滎:'俠溪', 輸:'足臨泣', 原:'丘墟', 經:'陽輔', 合:'陽陵泉' },
    丙: { 井:'少澤', 滎:'前谷', 輸:'後溪', 原:'腕骨', 經:'陽谷', 合:'小海' },
    戊: { 井:'厲兌', 滎:'內庭', 輸:'陷谷', 原:'衝陽', 經:'解溪', 合:'足三里' },
    庚: { 井:'商陽', 滎:'二間', 輸:'三間', 原:'合谷', 經:'陽溪', 合:'曲池' },
    壬: { 井:'至陰', 滎:'足通谷', 輸:'束骨', 原:'京骨', 經:'崑崙', 合:'委中' },
  };

  /* 陰經：井木、滎火、輸土＝原、經金、合水。腎原穴用資料庫穴名「太溪」。 */
  const YIN_POINTS = {
    乙: { 井:'大敦', 滎:'行間', 輸:'太衝', 原:'太衝', 經:'中封', 合:'曲泉' },
    丁: { 井:'少衝', 滎:'少府', 輸:'神門', 原:'神門', 經:'靈道', 合:'少海' },
    己: { 井:'隱白', 滎:'大都', 輸:'太白', 原:'太白', 經:'商丘', 合:'陰陵泉' },
    辛: { 井:'少商', 滎:'魚際', 輸:'太淵', 原:'太淵', 經:'經渠', 合:'尺澤' },
    癸: { 井:'湧泉', 滎:'然谷', 輸:'太溪', 原:'太溪', 經:'復溜', 合:'陰谷' },
  };

  /* 三焦、心包不值日，只在納穴與五輸對照時使用。 */
  const SJ_POINTS = { 井:'關衝', 滎:'液門', 輸:'中渚', 原:'陽池', 經:'支溝', 合:'天井' };
  const PC_POINTS = { 井:'中衝', 滎:'勞宮', 輸:'大陵', 原:'大陵', 經:'間使', 合:'曲澤' };

  /* 表一納穴 */
  const NA_POINT = {
    甲:'液門', 乙:'勞宮', 丙:'中渚', 丁:'大陵', 戊:'支溝',
    己:'間使', 庚:'天井', 辛:'曲澤', 壬:'關衝', 癸:'中衝',
  };

  const HE_STEM = {
    甲:'己', 己:'甲', 乙:'庚', 庚:'乙', 丙:'辛', 辛:'丙',
    丁:'壬', 壬:'丁', 戊:'癸', 癸:'戊',
  };

  /* ── 納子法。本穴為同五行五輸；井穴本穴改異經母子。 ── */
  const NAZI = {
    子: row('足少陽膽經', '木', '足臨泣', '俠溪', false, '', '陽輔', false, ''),
    丑: row('足厥陰肝經', '木', '大敦', '陰谷', true, '腎經', '少府', true, '心經'),
    寅: row('手太陰肺經', '金', '經渠', '太淵', false, '', '尺澤', false, ''),
    卯: row('手陽明大腸經', '金', '商陽', '足三里', true, '胃經', '足通谷', true, '膀胱經'),
    辰: row('足陽明胃經', '土', '足三里', '解溪', false, '', '厲兌', false, ''),
    巳: row('足太陰脾經', '土', '太白', '大都', false, '', '商丘', false, ''),
    午: row('手少陰心經', '火', '少府', '少衝', false, '', '神門', false, ''),
    未: row('手太陽小腸經', '火', '陽谷', '後溪', false, '', '小海', false, ''),
    申: row('足太陽膀胱經', '水', '足通谷', '至陰', false, '', '束骨', false, ''),
    酉: row('足少陰腎經', '水', '陰谷', '復溜', false, '', '湧泉', false, ''),
    戌: row('手厥陰心包經', '相火', '勞宮', '中衝', false, '', '大陵', false, ''),
    亥: row('手少陽三焦經', '相火', '支溝', '中渚', false, '', '天井', false, ''),
  };

  function row(channel, element, ben, mother, motherYi, motherVia, son, sonYi, sonVia) {
    return {
      channel, element,
      cards: [
        { name: ben, role: '本', label: '本穴', yi: false, via: '' },
        { name: mother, role: '母', label: '虛則補其母', yi: motherYi, via: motherVia },
        { name: son, role: '子', label: '實則瀉其子', yi: sonYi, via: sonVia },
      ],
    };
  }

  function prevStem(stem) {
    return TIAN_GAN[(TIAN_GAN.indexOf(stem) + 9) % 10];
  }

  /* 某值日干的六步動線。dayOffset 0 在值日本身，1 溢出到次日。 */
  function chainSlots(ownerStem) {
    let zhi = DI_ZHI.indexOf(START_ZHI[ownerStem]);
    let dayStemIdx = TIAN_GAN.indexOf(ownerStem);
    const slots = [];
    for (let step = 0; step < 6; step++) {
      let dayOffset = 0;
      if (step > 0) {
        const next = (zhi + 2) % 12;
        if (next < zhi) dayStemIdx = (dayStemIdx + 1) % 10;
        zhi = next;
      }
      const dayStem = TIAN_GAN[dayStemIdx];
      dayOffset = (dayStemIdx - TIAN_GAN.indexOf(ownerStem) + 10) % 10;
      slots.push({
        step,
        zhi,
        zhiName: DI_ZHI[zhi],
        dayOffset,
        dayStem,
        hourGan: GanZhi.getHourGan(dayStem, zhi),
        yin: STEM[ownerStem].yin,
      });
    }
    return slots;
  }

  function pointsOf(stem) {
    return STEM[stem].yin ? YIN_POINTS[stem] : YANG_POINTS[stem];
  }

  /* 穴名 → 經脈簡稱與五輸位。陰經輸穴同時登錄為原，這裡取井滎輸經合。 */
  function pointMeta(name) {
    const hits = [];
    const scan = (table, meridian) => {
      Object.entries(table).forEach(([pos, point]) => {
        if (point === name) hits.push({ meridian, pos });
      });
    };
    Object.keys(YANG_POINTS).forEach(stem => scan(YANG_POINTS[stem], STEM[stem].short));
    Object.keys(YIN_POINTS).forEach(stem => scan(YIN_POINTS[stem], STEM[stem].short));
    scan(SJ_POINTS, '三焦經');
    scan(PC_POINTS, '心包經');
    return hits.find(hit => hit.pos !== '原') || hits[0] || { meridian: '', pos: '' };
  }

  function describe(ownerStem, slot, fromYesterday) {
    const owner = STEM[ownerStem];
    const base = {
      isOpen: true,
      ownerStem,
      fromYesterday: !!fromYesterday,
      dutyChannel: owner.channel,
      dutyShort: owner.short,
      hourGan: slot.hourGan,
      hourZhi: slot.zhiName,
    };

    if (slot.step === 5) {
      return {
        ...base,
        sequence: '納',
        sequenceLabel: owner.yin ? '血歸包絡' : '氣納三焦',
        relayChannel: owner.yin ? '手厥陰心包經' : '手少陽三焦經',
        relayShort: owner.yin ? '心包經' : '三焦經',
        primary: NA_POINT[ownerStem],
        primaryLabel: '納穴',
        primaryMeridian: owner.yin ? '心包經' : '三焦經',
        primaryShu: pointMeta(NA_POINT[ownerStem]).pos,
        yuan: null,
        yuanMeridian: null,
        yuanShu: null,
      };
    }

    const seq = (owner.yin ? YIN_SEQ : YANG_SEQ)[slot.step];
    const relay = STEM[slot.hourGan];
    const primary = pointsOf(slot.hourGan)[seq.pos];
    let yuan = null;
    if (seq.pos === '輸') {
      const back = pointsOf(ownerStem).原;
      if (back !== primary) yuan = back;
    }
    return {
      ...base,
      sequence: seq.pos,
      sequenceLabel: seq.pos + seq.element,
      relayChannel: relay.channel,
      relayShort: relay.short,
      primary,
      primaryLabel: '主穴',
      primaryMeridian: relay.short,
      primaryShu: seq.pos,
      yuan,
      yuanMeridian: yuan ? owner.short : null,
      yuanShu: yuan ? '原' : null,
    };
  }

  /* 在「今日日干為 dayStem」的前提下，找這個時支落在哪一條動線。 */
  function matchOpen(dayStem, hourZhi) {
    const today = chainSlots(dayStem).find(s => s.dayOffset === 0 && s.zhiName === hourZhi);
    if (today) return describe(dayStem, today, false);
    const yStem = prevStem(dayStem);
    const spill = chainSlots(yStem).find(s => s.dayOffset === 1 && s.zhiName === hourZhi);
    if (spill) return describe(yStem, spill, true);
    return null;
  }

  function najia(date) {
    const calc = GanZhi.calculate(date);
    const open = matchOpen(calc.dayGan, calc.hourZhi);
    if (open) {
      return { ...open, dayGan: calc.dayGan, dayZhi: calc.dayZhi, heStem: null, he: null };
    }
    const heStem = HE_STEM[calc.dayGan];
    const he = matchOpen(heStem, calc.hourZhi);
    return {
      isOpen: false,
      dayGan: calc.dayGan,
      dayZhi: calc.dayZhi,
      hourGan: calc.hourGan,
      hourZhi: calc.hourZhi,
      heStem,
      he,
    };
  }

  function nazi(date) {
    const calc = GanZhi.calculate(date);
    const rowData = NAZI[calc.hourZhi];
    return {
      zhi: calc.hourZhi,
      channel: rowData.channel,
      element: rowData.element,
      cards: rowData.cards.map(card => {
        const meta = pointMeta(card.name);
        return { ...card, meridian: meta.meridian, shu: meta.pos };
      }),
    };
  }

  function collectPointNames() {
    const names = new Set(Object.values(NA_POINT));
    Object.values(YANG_POINTS).forEach(p => Object.values(p).forEach(n => names.add(n)));
    Object.values(YIN_POINTS).forEach(p => Object.values(p).forEach(n => names.add(n)));
    Object.values(NAZI).forEach(r => r.cards.forEach(c => names.add(c.name)));
    return [...names];
  }

  return { najia, nazi, chainSlots, collectPointNames, START_ZHI, NAZI };
})();
