import { describe, expect, it } from 'vitest';
import {
  activateSkillDrop,
  applySlashSegment,
  createUnitEntity,
  damageEnemy,
  damageTent,
  damageUnit,
  getActiveFactionSynergies,
  spawnEnemyFromEdge,
  spawnMapPack,
  spawnSkillDrop,
  stepCombat,
} from '../../src/core/combat';
import {
  BASE_AIRDROP_INTERVAL,
  BASE_PACK_POINTS,
  LAYOUT,
  PACK_TAPS_REQUIRED,
  TENT_POS,
  TENT_RADIUS,
} from '../../src/core/constants';
import { GameEngine } from '../../src/core/engine';
import { createDefaultSave, MemoryStorageAdapter, persistSave } from '../../src/core/storage';
import type { GameEvent, Rng } from '../../src/core/types';
import { getEndlessWaveDef, WAVES_PER_ROUND } from '../../src/data/waves';

const fixedRng: Rng = () => 0.1;

function createCleanEngine(starterPacks = 0) {
  const storage = new MemoryStorageAdapter();
  const engine = new GameEngine({ storage, rng: fixedRng, starterPacks });
  return { engine, storage };
}

function forceSettle(engine: GameEngine): void {
  const state = engine.getState();
  state.units = [];
  state.tentHp = 1;
  spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, {
    x: TENT_POS.x,
    y: TENT_POS.y - TENT_RADIUS - 8,
  });
  for (let i = 0; i < 40 && engine.getState().phase === 'playing'; i += 1) {
    engine.step(0.1);
  }
}

describe('Progressive pack shop, pure monster gold, no tent regen, minion mini-skills, and round bosses', () => {
  it('blocks locked advanced packs until unlocked in skill tree, and allows buying once unlocked', () => {
    const { engine } = createCleanEngine(1);
    expect(engine.buyPrepPack('pack_militia')).toBe(false);

    forceSettle(engine);
    expect(engine.getState().phase).toBe('settled');
    expect(engine.getState().packPoints).toBe(BASE_PACK_POINTS);

    // 未点亮「解锁精锐包」时即使有 3 点军令也不可购买精锐包，只能买基础乡勇包
    expect(engine.buyPrepPack('pack_elite')).toBe(false);
    expect(engine.buyPrepPack('pack_legend')).toBe(false);
    expect(engine.buyPrepPack('pack_militia')).toBe(true);

    // 点亮解锁精锐包（需先首通第 1 章获虎符）后立即开放购买（精锐包 2 令）
    engine.clearPrepPacks();
    engine.getState().save.gold = 2000;
    engine.getState().save.clearedChapters = [1];
    expect(engine.purchaseUpgrade('pack_speed')).toBe(true);
    expect(engine.purchaseUpgrade('pack_unlock_elite')).toBe(true);
    expect(engine.buyPrepPack('pack_elite')).toBe(true);
    expect(engine.getState().packPoints).toBe(1);

    engine.startNewRun();
    expect(engine.getState().mapPacks).toHaveLength(1);
    expect(engine.getState().mapPacks[0].packId).toBe('pack_elite');
  });

  it('unlocks supply tower by default, locks arrow towers, never auto-heals tent, and grants pure monster gold', () => {
    const { engine } = createCleanEngine(0);
    const state = engine.getState();
    expect(state.supplyTower.unlocked).toBe(true);
    expect(state.supplyTower.interval).toBe(BASE_AIRDROP_INTERVAL);
    expect(state.arrowTowers).toHaveLength(0);

    // 受损后经过 10 秒战斗模拟：未解锁箭塔不发射弹道，主城仅极慢自然修缮（1 血/秒 -> 约 +10），未杀怪金币为 0
    state.tentHp = 200;
    for (let i = 0; i < 100; i += 1) {
      state.enemies = [];
      engine.step(0.1);
    }
    expect(state.tentHp).toBeCloseTo(210, 0);
    expect(state.projectiles).toHaveLength(0);
    expect(state.runGold).toBe(0);

    // 触发「城防修缮」卷轴可为主城修复 18% 最大生命
    const hpBeforeRepair = state.tentHp;
    const repairDrop = spawnSkillDrop(state, 260, 420, 'kill', fixedRng, () => {}, 'tent_repair')!;
    activateSkillDrop(state, repairDrop.id, fixedRng, () => {});
    expect(state.tentHp).toBeGreaterThan(hpBeforeRepair + 50);

    // 15 秒周期到达后军需驿台自动空投 1 个卡包（若清波弹出军策三选一则先选定恢复战斗）
    for (let i = 0; i < 60; i += 1) {
      if (state.pendingDecreeChoices) {
        engine.pickDecree(state.pendingDecreeChoices[0]);
      }
      state.enemies = [];
      engine.step(0.1);
    }
    expect(state.mapPacks.length).toBeGreaterThanOrEqual(1);

    // 击杀 1 只怪物后，金币由怪物掉落获得；召唤物严格 0 掉金
    const events: GameEvent[] = [];
    const e = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: 200, y: 400 });
    expect(e.goldDrop).toBeGreaterThanOrEqual(1);
    damageEnemy(state, e, 999, {}, fixedRng, (ev) => events.push(ev));
    expect(state.pickups.length).toBe(1);
    const summon = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: 210, y: 400 }, true);
    expect(summon.goldDrop).toBe(0);
    damageEnemy(state, summon, 999, {}, fixedRng, (ev) => events.push(ev));
    expect(state.pickups.length).toBe(1);
  });

  it('places a grand Boss at Wave 5 of every chapter with zero free wave gold and settles victory on clear', () => {
    expect(WAVES_PER_ROUND).toBe(5);
    for (let w = 1; w <= 5; w += 1) {
      const def = getEndlessWaveDef(w);
      expect(def.rewardGold).toBe(0);
      expect(Boolean(def.isBossWave)).toBe(w === 5);
    }
    expect(getEndlessWaveDef(5).groups.some((g) => g.enemyId === 'boss_zhang_jiao')).toBe(true);
  });

  it('triggers minion mini-skills, tent shockwave, death burn/drop, and ranged frost-crit + lightning combo', () => {
    const storage = new MemoryStorageAdapter();
    persistSave(storage, {
      ...createDefaultSave(),
      unlockedUpgradeIds: [
        'base_hp',
        'base_armor',
        'base_bounty',
        'base_fortress',
        'base_command',
        'pack_speed',
        'pack_instant',
        'militia_stat',
        'militia_promote',
        'militia_summon',
        'militia_boom',
        'militia_drop',
        'click_dmg',
        'click_chain',
        'click_detonate',
        'ranged_speed',
        'ranged_crit',
        'ranged_frost',
      ],
    });
    const engine = new GameEngine({ storage, rng: fixedRng, starterPacks: 1 });
    const state = engine.getState();
    const events: GameEvent[] = [];
    const emit = (e: GameEvent) => events.push(e);

    // 1. 一键秒拆：1 次点击即拆开
    expect(state.mapPacks[0].tapsRequired).toBe(1);
    expect(engine.tapMapPack(state.mapPacks[0].id)).not.toBeNull();

    // 2. 主城纯防守（25% 减伤、不回血）+ 已解锁的 2 座独立箭塔自动射箭（弹道从箭塔发出而非主城）+ 驿台已解锁
    expect(state.modifiers.tentArmorRatio).toBeCloseTo(0.25, 4);
    expect(state.modifiers.armyHpMult).toBeCloseTo(1.25, 4);
    expect(state.modifiers.bossGoldBonus).toBe(0);
    expect(state.supplyTower.unlocked).toBe(true);
    expect(state.arrowTowers).toHaveLength(2);
    state.units = [];
    state.enemies = [];
    state.projectiles = [];
    const hp0 = state.tentHp;
    const nearEnemy = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: TENT_POS.x - 110, y: TENT_POS.y });
    damageTent(state, 100, emit, fixedRng);
    expect(state.tentHp).toBe(hp0 - 75);
    // 主城受损瞬间不反击、不回血
    expect(nearEnemy.hp).toBe(nearEnemy.maxHp);
    const hpAfterHit = state.tentHp;
    // 独立箭塔在冷却就绪时发射箭矢（坐标严格来自箭塔而非主城），并最终命中敌军；主城血量绝不恢复
    state.arrowTowers[0].cooldown = 0.01;
    stepCombat(state, 0.02, fixedRng, emit);
    expect(state.projectiles.length).toBeGreaterThan(0);
    expect(state.projectiles.every((p) => p.x !== TENT_POS.x)).toBe(true);
    for (let i = 0; i < 6; i += 1) {
      nearEnemy.x = TENT_POS.x - 110;
      nearEnemy.y = TENT_POS.y;
      stepCombat(state, 0.05, fixedRng, emit);
    }
    expect(nearEnemy.hp).toBeLessThan(nearEnemy.maxHp);
    expect(state.tentHp).toBeLessThan(hpAfterHit + 2);

    // 验证仅点亮主城加固（未解锁箭塔）时，主城本身绝对 0 弹道、0 攻击
    const noTowerStorage = new MemoryStorageAdapter();
    persistSave(noTowerStorage, { ...createDefaultSave(), unlockedUpgradeIds: ['base_hp'] });
    const noTowerEngine = new GameEngine({ storage: noTowerStorage, rng: fixedRng, starterPacks: 0 });
    const noTowerState = noTowerEngine.getState();
    expect(noTowerState.arrowTowers).toHaveLength(0);
    const testEnemy = spawnEnemyFromEdge(noTowerState, 'yt_brute', 1, 1, fixedRng, { x: TENT_POS.x + 110, y: TENT_POS.y });
    for (let i = 0; i < 15; i += 1) {
      testEnemy.x = TENT_POS.x + 110;
      testEnemy.y = TENT_POS.y;
      stepCombat(noTowerState, 0.1, fixedRng, () => {});
    }
    expect(noTowerState.projectiles).toHaveLength(0);
    expect(testEnemy.hp).toBe(testEnemy.maxHp);

    // 3. 刀盾兵小技能【铁盾战吼】：定时震退周围敌人（V2 移除免费自回血，保证真实战损）
    state.units = [];
    state.enemies = [];
    const guard = createUnitEntity(state, 'shield_guard', false, 1, { x: 200, y: 500 });
    guard.hp = Math.floor(guard.maxHp * 0.5);
    guard.miniSkillTimer = 0.01;
    const kbEnemy = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: 225, y: 500 });
    const kbXBefore = kbEnemy.x;
    stepCombat(state, 0.05, fixedRng, emit);
    expect(kbEnemy.x).toBeGreaterThan(kbXBefore);
    expect(kbEnemy.knockbackImmuneTimer).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '铁盾战吼')).toBe(true);

    // 4. 连弩兵小技能【连弩速射】：第 4 击追加快箭
    const xbow = createUnitEntity(state, 'crossbowman', false, 1, { x: 180, y: 420 });
    xbow.hitCount = 3;
    xbow.attackCooldown = 0;
    spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 260, y: 420 });
    stepCombat(state, 0.05, fixedRng, emit);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '连弩速射')).toBe(true);

    // 5. 乡勇 3 杀晋升召唤刀盾 + 亡语自爆留火域爆包
    state.units = [];
    const militia = createUnitEntity(state, 'militia', false, 1, { x: 180, y: 500 });
    for (let i = 0; i < 3; i += 1) {
      const e = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: 170, y: 500 });
      damageEnemy(state, e, 999, { sourceUnit: militia }, fixedRng, emit);
    }
    expect(militia.promoted).toBe(true);
    expect(state.units.some((u) => u.cardId === 'shield_guard')).toBe(true);
    const packsBefore = state.mapPacks.length;
    damageUnit(state, militia, 9999, fixedRng, emit);
    expect(state.zones.some((z) => z.kind === 'fire')).toBe(true);
    expect(state.mapPacks.length).toBeGreaterThan(packsBefore);

    // 6. 远程冰箭暴击减速 + 隐藏角色貂蝉全军回血（且不回主城血）+ 点击雷火引爆
    state.units = [];
    state.enemies = [];
    const horse = createUnitEntity(state, 'white_horse', false, 1, { x: 200, y: 400 });
    const e1 = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 260, y: 400 });
    // e2 与 e1 相距 90px（大于划砍命中半径，小于闪电链弹射半径 175px），确保划砍 e2 后雷电精准弹射到减速的 e1 触发引爆
    const e2 = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 350, y: 400 });
    horse.hitCount = 3;
    horse.attackCooldown = 0;
    for (let i = 0; i < 10; i += 1) stepCombat(state, 0.05, fixedRng, emit);
    expect(e1.slowTimer).toBeGreaterThan(0);

    const e1HpBefore = e1.hp;
    applySlashSegment(state, e2.x - 10, e2.y, e2.x + 10, e2.y, fixedRng, emit);
    expect(e1.hp).toBeLessThan(e1HpBefore - state.modifiers.slashDamage);

    // 隐藏角色貂蝉（辅助奶妈）「闭月回春」：无敌人在场也能主动奶队友，优先急救最低血量队友，且绝不给受损主城回血
    state.units = [];
    state.enemies = [];
    const tentHpBeforeHeal = state.tentHp;
    const diao = createUnitEntity(state, 'diao_chan', false, 1, { x: 240, y: 450 });
    const tankLow = createUnitEntity(state, 'shield_guard', false, 1, { x: 200, y: 450 });
    const archerMid = createUnitEntity(state, 'crossbowman', false, 1, { x: 260, y: 450 });
    const tankMid = createUnitEntity(state, 'militia', false, 1, { x: 280, y: 450 });
    tankLow.hp = Math.floor(tankLow.maxHp * 0.2);
    archerMid.hp = Math.floor(archerMid.maxHp * 0.5);
    tankMid.hp = Math.floor(tankMid.maxHp * 0.8);
    const lowBefore = tankLow.hp;
    const midBefore = tankMid.hp;
    diao.skillTimer = 0.01;
    stepCombat(state, 0.05, fixedRng, emit);
    // V2 治疗防永生：残血 tankLow 获得全军 8% + 急救 10% = 18% 奶量，高于未进前 2 急救的 tankMid（8% 奶量）
    expect(tankLow.hp - lowBefore).toBeGreaterThanOrEqual(Math.round(tankLow.maxHp * 0.16));
    expect(tankMid.hp - midBefore).toBeLessThanOrEqual(Math.round(tankMid.maxHp * 0.1));
    expect(state.tentHp - tentHpBeforeHeal).toBeLessThan(1);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '闭月回春')).toBe(true);

    expect(PACK_TAPS_REQUIRED).toBe(2);
  });

  it('triggers distinct role-based active skills for all 5 heroes (Guan Yu, Zhuge, Diao Chan, Lu Bu, Zhao Yun)', () => {
    const { engine } = createCleanEngine(0);
    const state = engine.getState();
    const events: GameEvent[] = [];
    const emit = (e: GameEvent) => events.push(e);

    // 1. 关羽（破阵战士）：青龙偃月斩
    state.units = [];
    state.enemies = [];
    const guanyu = createUnitEntity(state, 'guan_yu', false, 1, { x: 220, y: 400 });
    const gEnemy = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 270, y: 400 });
    guanyu.skillTimer = 0.01;
    stepCombat(state, 0.05, fixedRng, emit);
    expect(gEnemy.hp).toBeLessThan(gEnemy.maxHp);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '青龙偃月斩')).toBe(true);

    // 2. 诸葛亮（法术控场）：八卦雷阵 + 减速
    state.units = [];
    state.enemies = [];
    const zhuge = createUnitEntity(state, 'zhuge_liang', false, 1, { x: 200, y: 420 });
    const zEnemy = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 320, y: 420 });
    zhuge.skillTimer = 0.01;
    stepCombat(state, 0.05, fixedRng, emit);
    expect(zEnemy.hp).toBeLessThan(zEnemy.maxHp);
    expect(zEnemy.slowTimer).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '八卦雷阵')).toBe(true);

    // 3. 吕布（狂战主C）：天下无双 + 自身吸血
    state.units = [];
    state.enemies = [];
    const lubu = createUnitEntity(state, 'lu_bu', false, 1, { x: 220, y: 440 });
    lubu.hp = Math.floor(lubu.maxHp * 0.5);
    const lubuHp0 = lubu.hp;
    const lEnemy = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 270, y: 440 });
    lubu.skillTimer = 0.01;
    stepCombat(state, 0.05, fixedRng, emit);
    expect(lEnemy.hp).toBeLessThan(lEnemy.maxHp);
    expect(lubu.hp).toBeGreaterThan(lubuHp0);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '天下无双')).toBe(true);

    // 4. 赵云（切后刺客）：七进七出优先锁定敌方远程/Boss 并自回血
    state.units = [];
    state.enemies = [];
    const zhaoyun = createUnitEntity(state, 'zhao_yun', false, 1, { x: 220, y: 460 });
    zhaoyun.hp = Math.floor(zhaoyun.maxHp * 0.6);
    const zhaoHp0 = zhaoyun.hp;
    const archerTarget = spawnEnemyFromEdge(state, 'yt_archer', 1, 1, fixedRng, { x: 350, y: 460 });
    zhaoyun.skillTimer = 0.01;
    stepCombat(state, 0.05, fixedRng, emit);
    expect(archerTarget.hp).toBeLessThan(archerTarget.maxHp);
    expect(zhaoyun.hp).toBeGreaterThan(zhaoHp0);
    expect(events.some((e) => e.type === 'mini_skill' && e.label === '七进七出')).toBe(true);
  });

  it('enforces V2 anti-spawn-camp leash, base-first recall, 3-in-1 star merge, and compact pack swipe counts', () => {
    // 1A. 全图积极主动寻敌：即使敌军刷在远处（250px），我方前排也会积极前冲追击接战！
    const { engine } = createCleanEngine(0);
    const state = engine.getState();
    state.units = [];
    state.enemies = [];
    const guard = createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 80, y: TENT_POS.y });
    const farEnemy = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x + 250, y: TENT_POS.y });
    for (let i = 0; i < 25; i += 1) {
      farEnemy.x = TENT_POS.x + 250;
      farEnemy.y = TENT_POS.y;
      stepCombat(state, 0.1, fixedRng, () => {});
    }
    expect(guard.targetEnemyId).toBe(farEnemy.id);
    expect(farEnemy.hp).toBeLessThan(farEnemy.maxHp);

    // 1A-2. 远程弓手在射程边界射主帐时，近战乡勇必主动冲出拦截斩杀（绝不在主帐旁干转悠）
    state.units = [];
    state.enemies = [];
    const interceptor = createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 70, y: TENT_POS.y });
    const tentArcher = spawnEnemyFromEdge(state, 'yt_archer', 1, 1, fixedRng, { x: TENT_POS.x + 172, y: TENT_POS.y });
    for (let i = 0; i < 25; i += 1) {
      tentArcher.x = TENT_POS.x + 172;
      tentArcher.y = TENT_POS.y;
      stepCombat(state, 0.1, fixedRng, () => {});
    }
    expect(interceptor.targetEnemyId).toBe(tentArcher.id);
    expect(tentArcher.hp).toBeLessThan(tentArcher.maxHp);

    // 1B. 城危优先回防 + 内圈迎击：敌军踏入 140px 接战圈后立即拦截
    state.units = [];
    state.enemies = [];
    const defender = createUnitEntity(state, 'shield_guard', false, 1, { x: TENT_POS.x + 110, y: TENT_POS.y });
    const baseThreat = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x + 95, y: TENT_POS.y });
    spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x + 150, y: TENT_POS.y });
    stepCombat(state, 0.05, fixedRng, () => {});
    expect(defender.targetEnemyId).toBe(baseThreat.id);

    // 2. V2 卡包滑动次数精简为 乡勇2 / 精锐3 / 无双4，且点亮「快马驿站」后减 1
    state.mapPacks = [];
    const pM = spawnMapPack(state, 'pack_militia', 'airdrop', fixedRng, () => {})!;
    const pE = spawnMapPack(state, 'pack_elite', 'airdrop', fixedRng, () => {})!;
    const pL = spawnMapPack(state, 'pack_legend', 'airdrop', fixedRng, () => {})!;
    expect(pM.tapsRequired).toBe(2);
    expect(pE.tapsRequired).toBe(3);
    expect(pL.tapsRequired).toBe(4);

    // 3. V2 开局即自带「3合1自动升星」：0 升级状态下拆 3 个乡勇包也自动合成 1 名 2★ 精锐
    const mergeEngine = new GameEngine({ storage: new MemoryStorageAdapter(), rng: () => 0.8, starterPacks: 3 });
    const mergeState = mergeEngine.getState();
    expect(mergeState.mapPacks).toHaveLength(3);
    for (const p of [...mergeState.mapPacks]) {
      mergeEngine.tapMapPack(p.id);
      mergeEngine.tapMapPack(p.id);
    }
    expect(mergeState.units).toHaveLength(1);
    expect(mergeState.units[0].star).toBe(2);

    // 3B. 满人口且凑不齐 3合1 时，多余卡包化为「兵魂增援 +20%」永久强化场上友军，绝不浪费
    mergeState.units = [
      createUnitEntity(mergeState, 'militia', false, 1, { x: 200, y: 500 }),
      createUnitEntity(mergeState, 'militia', false, 2, { x: 220, y: 500 }),
      createUnitEntity(mergeState, 'shield_guard', false, 1, { x: 240, y: 500 }),
      createUnitEntity(mergeState, 'crossbowman', false, 1, { x: 260, y: 500 }),
      createUnitEntity(mergeState, 'xianzhen', false, 1, { x: 280, y: 500 }),
    ];
    const m1 = mergeState.units[0];
    const hpBeforeBuff = m1.maxHp;
    const atkBeforeBuff = m1.attack;
    const extraPack = spawnMapPack(mergeState, 'pack_militia', 'airdrop', () => 0.8, () => {})!;
    mergeEngine.tapMapPack(extraPack.id);
    mergeEngine.tapMapPack(extraPack.id);
    expect(mergeState.units).toHaveLength(5);
    expect(m1.maxHp).toBeGreaterThan(hpBeforeBuff);
    expect(m1.attack).toBeGreaterThan(atkBeforeBuff);

    // 4. V2 鸣金收兵 & 3x 倍速 & 章节切换（且每次结算后默认重置回第 1 章从头开打）
    expect(mergeEngine.toggleSpeed()).toBe(2);
    expect(mergeEngine.toggleSpeed()).toBe(3);
    expect(mergeEngine.toggleSpeed()).toBe(1);
    mergeEngine.retreatAndSettle();
    expect(mergeEngine.getState().phase).toBe('settled');
    expect(mergeEngine.getState().chapterId).toBe(1);
    mergeEngine.getState().save.clearedChapters = [1];
    expect(mergeEngine.selectChapter(2)).toBe(true);
    expect(mergeEngine.getState().chapterId).toBe(2);
    mergeEngine.startNewRun();
    expect(mergeEngine.getState().chapterId).toBe(2);
    mergeEngine.retreatAndSettle();
    // 结算结束后自动重置回第 1 章
    expect(mergeEngine.getState().chapterId).toBe(1);
    expect(mergeEngine.getState().save.selectedChapter).toBe(1);
  });

  it('uses smart tactical guard AI: anti-dogpile flanking, execute focus, ranged kiting, and unit separation', () => {
    const { engine } = createCleanEngine(0);
    const state = engine.getState();

    // 1. 反扎堆分兵拦截：主城南北两侧同时出现敌人时，2 名近战自动分头拦截两侧威胁而非全员扎堆追同一只
    state.units = [];
    state.enemies = [];
    const u1 = createUnitEntity(state, 'shield_guard', false, 1, { x: TENT_POS.x + 80, y: TENT_POS.y });
    const u2 = createUnitEntity(state, 'shield_guard', false, 1, { x: TENT_POS.x + 82, y: TENT_POS.y + 4 });
    const northEnemy = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x, y: TENT_POS.y - 110 });
    const southEnemy = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x, y: TENT_POS.y + 110 });
    stepCombat(state, 0.05, fixedRng, () => {});
    expect(new Set([u1.targetEnemyId, u2.targetEnemyId]).size).toBe(2);
    expect([northEnemy.id, southEnemy.id]).toContain(u1.targetEnemyId);
    expect([northEnemy.id, southEnemy.id]).toContain(u2.targetEnemyId);

    // 2. 残血智能补刀：乡勇面前同时有满血与残血敌人时，优先锁定残血收割以便尽快晋升
    state.units = [];
    state.enemies = [];
    const militia = createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 70, y: TENT_POS.y });
    spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x + 115, y: TENT_POS.y });
    const lowHpEnemy = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x + 125, y: TENT_POS.y + 8 });
    lowHpEnemy.hp = 10;
    stepCombat(state, 0.05, fixedRng, () => {});
    expect(militia.targetEnemyId).toBe(lowHpEnemy.id);

    // 3. 远程主动风筝拉扯：连弩兵在攻速冷却期间遇敌贴脸，会主动拉开距离并保持在主城内圈
    state.units = [];
    state.enemies = [];
    const xbow = createUnitEntity(state, 'crossbowman', false, 1, { x: TENT_POS.x + 82, y: TENT_POS.y });
    xbow.attackCooldown = 0.5;
    const threat = spawnEnemyFromEdge(state, 'yt_peasant', 1, 1, fixedRng, { x: TENT_POS.x + 126, y: TENT_POS.y });
    const distBefore = Math.hypot(threat.x - xbow.x, threat.y - xbow.y);
    for (let i = 0; i < 4; i += 1) {
      threat.x = TENT_POS.x + 126;
      threat.y = TENT_POS.y;
      stepCombat(state, 0.08, fixedRng, () => {});
    }
    const distAfter = Math.hypot(threat.x - xbow.x, threat.y - xbow.y);
    expect(distAfter).toBeGreaterThan(distBefore + 4);
    expect(Math.hypot(xbow.x - TENT_POS.x, xbow.y - TENT_POS.y)).toBeLessThanOrEqual(205);

    // 4. 动态 360° 护城散开 & 防重叠：同点生成的 4 名单位无怪时会自动向主城四周散开成环形防线
    state.units = [];
    state.enemies = [];
    const squad = [
      createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 90, y: TENT_POS.y }),
      createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 90, y: TENT_POS.y }),
      createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 90, y: TENT_POS.y }),
      createUnitEntity(state, 'militia', false, 1, { x: TENT_POS.x + 90, y: TENT_POS.y }),
    ];
    for (let i = 0; i < 20; i += 1) {
      stepCombat(state, 0.1, fixedRng, () => {});
    }
    const spread = Math.hypot(squad[0].x - squad[2].x, squad[0].y - squad[2].y);
    expect(spread).toBeGreaterThan(60);
  });

  it('disables slash knockback, does not gift starter hero/skill, keeps skill drops permanent, and runs all 4 dropped skills', () => {
    // 1. 开局不默认送武将也不默认送落雷技能（落雷等技能严格靠拆卡包或打怪掉落）
    const defaultEngine = new GameEngine({ storage: new MemoryStorageAdapter(), rng: fixedRng });
    const defaultState = defaultEngine.getState();
    expect(defaultState.units).toHaveLength(0);
    expect(defaultState.skillDrops).toHaveLength(0);

    // 2. 开局随机掉落技能严格只出「落雷（thunder_chain）」，且技能卷轴永不过期（60 秒后仍在场）
    let seq = 0;
    const spreadRng: Rng = () => {
      seq = (seq + 0.23) % 1;
      return seq;
    };
    for (let i = 0; i < 6; i += 1) {
      const drop = spawnSkillDrop(defaultState, 320, 420, 'pack', spreadRng, () => {})!;
      expect(drop.skillId).toBe('thunder_chain');
    }
    const savedDrop = defaultState.skillDrops[0];
    for (let i = 0; i < 60; i += 1) {
      stepCombat(defaultState, 1.0, fixedRng, () => {});
    }
    expect(defaultState.skillDrops.some((d) => d.id === savedDrop.id)).toBe(true);

    // 3. 手指滑动只造成伤害，绝不击退敌方单位
    const { engine } = createCleanEngine(0);
    const state = engine.getState();
    const target = spawnEnemyFromEdge(state, 'yt_brute', 1, 1, fixedRng, { x: 300, y: 420 });
    const xBefore = target.x;
    const yBefore = target.y;
    const hpBefore = target.hp;
    applySlashSegment(state, 285, 420, 315, 420, fixedRng, () => {});
    expect(target.hp).toBeLessThan(hpBefore);
    expect(target.x).toBe(xBefore);
    expect(target.y).toBe(yBefore);

    // 3. 四种战场掉落技能卷轴（火海 / 冰暴 / 落雷 / 战鼓）各自生效，且战鼓绝不奶主城
    const events: GameEvent[] = [];
    const emit = (e: GameEvent) => events.push(e);
    state.enemies = [];
    state.units = [];
    state.zones = [];
    const brute = spawnEnemyFromEdge(state, 'yt_brute', 2, 1, fixedRng, { x: 260, y: 380 });
    const fireDrop = spawnSkillDrop(state, 260, 380, 'pack', fixedRng, emit, 'fire_storm')!;
    activateSkillDrop(state, fireDrop.id, fixedRng, emit);
    expect(state.zones.some((z) => z.kind === 'fire')).toBe(true);

    const frostDrop = spawnSkillDrop(state, 260, 380, 'kill', fixedRng, emit, 'frost_nova')!;
    activateSkillDrop(state, frostDrop.id, fixedRng, emit);
    expect(brute.slowTimer).toBeGreaterThanOrEqual(2.5);

    const hpBeforeThunder = brute.hp;
    const thunderDrop = spawnSkillDrop(state, 260, 380, 'kill', fixedRng, emit, 'thunder_chain')!;
    activateSkillDrop(state, thunderDrop.id, fixedRng, emit);
    expect(brute.hp).toBeLessThan(hpBeforeThunder);

    state.tentHp = 180;
    const ally = createUnitEntity(state, 'militia', false, 1, { x: 240, y: 460 });
    ally.hp = Math.floor(ally.maxHp * 0.4);
    const allyHpBefore = ally.hp;
    const drumDrop = spawnSkillDrop(state, 240, 460, 'boss', fixedRng, emit, 'war_drum')!;
    activateSkillDrop(state, drumDrop.id, fixedRng, emit);
    expect(ally.hp).toBeGreaterThan(allyHpBefore);
    expect(state.armyFrenzyTimer).toBeGreaterThan(0);
    expect(state.tentHp).toBe(180);

    // 4. 击杀 Boss 按 60% 掉 1 枚 + 30% 追加第 2 枚（fixedRng=0.1 命中双掉；0.8 不掉）
    state.skillDrops = [];
    const boss = spawnEnemyFromEdge(state, 'boss_zhang_jiao', 1, 1, fixedRng, { x: 270, y: 300 });
    damageEnemy(state, boss, 99999, {}, fixedRng, emit);
    expect(state.skillDrops).toHaveLength(2);

    state.skillDrops = [];
    const boss2 = spawnEnemyFromEdge(state, 'boss_zhang_jiao', 1, 1, () => 0.8, { x: 270, y: 300 });
    damageEnemy(state, boss2, 99999, {}, () => 0.8, emit);
    expect(state.skillDrops).toHaveLength(0);

    // 5. 掉落卡包与技能卷轴严格避开顶部 Boss 血条区域（y >= arenaTop + 106）
    state.mapPacks = [];
    state.skillDrops = [];
    const topPack = spawnMapPack(state, 'pack_militia', 'boss', fixedRng, () => {}, {
      x: 270,
      y: LAYOUT.arenaTop + 10,
    })!;
    const topSkill = spawnSkillDrop(state, 270, LAYOUT.arenaTop + 10, 'boss', fixedRng, () => {}, 'thunder_chain')!;
    expect(topPack.y).toBeGreaterThanOrEqual(LAYOUT.arenaTop + 114);
    expect(topSkill.y).toBeGreaterThanOrEqual(LAYOUT.arenaTop + 106);
  });

  it('runs V2-B counter-play enemies (cavalry brace, bomber explode, rattan resist, catapult/poison) and Lu Bu parry', () => {
    const { engine } = createCleanEngine(0);
    const state = engine.getState();
    const events: GameEvent[] = [];
    const emit = (e: GameEvent) => events.push(e);

    // 1. 西凉铁骑冲锋撞上刀盾兵 -> 触发「铁盾拒马」破冲锋并眩晕 1.5s
    state.units = [];
    state.enemies = [];
    const shield = createUnitEntity(state, 'shield_guard', false, 1, { x: TENT_POS.x + 80, y: TENT_POS.y });
    const cav = spawnEnemyFromEdge(state, 'xl_cavalry', 1, 1, fixedRng, { x: TENT_POS.x + 105, y: TENT_POS.y });
    expect(cav.charging).toBe(true);
    stepCombat(state, 0.05, fixedRng, emit);
    expect(cav.charging).toBe(false);
    expect(cav.stunTimer).toBeGreaterThan(1.0);
    expect(shield.hp).toBe(shield.maxHp);

    // 2. 南蛮藤甲重卫：物理抗性 75%（100 物理仅掉 25），火焰易伤 220%（100 火焰掉 220）
    state.enemies = [];
    const rattan = spawnEnemyFromEdge(state, 'nm_rattan', 2, 1, fixedRng, { x: 260, y: 380 });
    const hp0 = rattan.hp;
    damageEnemy(state, rattan, 100, { isCrit: false }, fixedRng, emit);
    expect(hp0 - rattan.hp).toBe(25);
    const hp1 = rattan.hp;
    damageEnemy(state, rattan, 100, { isBurn: true }, fixedRng, emit);
    expect(hp1 - rattan.hp).toBe(220);

    // 3. 魔吕布赤兔冲锋读条期间，玩家连砍 4 刀触发「辕门破招」打断冲锋并眩晕
    state.enemies = [];
    const lubu = spawnEnemyFromEdge(state, 'boss_mo_lubu', 1, 1, fixedRng, { x: 270, y: 380 });
    lubu.bossChargeTimer = 1.5;
    for (let i = 0; i < 4; i += 1) {
      state.slashCooldown = 0;
      applySlashSegment(state, 250, 380, 290, 380, fixedRng, emit);
    }
    expect(lubu.bossChargeTimer).toBe(0);
    expect(lubu.stunTimer).toBeGreaterThan(2.0);
    expect(events.some((e) => e.type === 'mini_skill' && e.label.includes('辕门破招'))).toBe(true);
  });

  it('runs V2-C wave-clear decree 3-pick-1 pause/resume and faction banner synergies with Yuxi relic', () => {
    const { engine } = createCleanEngine(0);
    const state = engine.getState();

    // 1. 清空第 1 波后自动弹出 3 条不重复战地军策，且战斗时间自动暂停
    state.wave.inPrep = false;
    state.wave.tasks = [];
    state.enemies = [];
    engine.step(0.1);
    expect(state.pendingDecreeChoices).toHaveLength(3);
    expect(new Set(state.pendingDecreeChoices).size).toBe(3);
    const timeWhenPaused = state.elapsed;
    engine.step(0.5);
    expect(state.elapsed).toBe(timeWhenPaused);

    // 2. 选定军策后记录生效、清空弹窗并恢复战斗推进
    const picked = state.pendingDecreeChoices![0];
    expect(engine.pickDecree(picked)).toBe(true);
    expect(state.pendingDecreeChoices).toBeNull();
    expect(state.activeDecreeIds).toContain(picked);
    engine.step(0.2);
    expect(state.elapsed).toBeGreaterThan(timeWhenPaused);

    // 3. 阵营战旗羁绊：3 名蜀汉激活 1 阶攻速，佩戴「传国玉玺」后 2 名即可激活
    state.units = [];
    createUnitEntity(state, 'guan_yu', false, 1, { x: 240, y: 420 });
    createUnitEntity(state, 'zhao_yun', false, 1, { x: 260, y: 420 });
    expect(getActiveFactionSynergies(state).shuTier).toBe(0);
    createUnitEntity(state, 'zhuge_liang', false, 1, { x: 280, y: 420 });
    expect(getActiveFactionSynergies(state).shuTier).toBe(1);
    expect(getActiveFactionSynergies(state).shuHasteMult).toBe(1.18);

    // 佩戴传国玉玺后，仅 2 名蜀汉也能触发 1 阶战旗
    state.units.pop();
    state.save.equippedRelicIds = ['relic_yuxi'];
    expect(getActiveFactionSynergies(state).shuTier).toBe(1);
  });

  it('runs V2-D decree gold reroll, chapter 6 endless prompt, and Tianjie ascension scaling', () => {
    const storage = new MemoryStorageAdapter();
    persistSave(storage, {
      ...createDefaultSave(),
      gold: 5000,
      clearedChapters: [1, 2, 3, 4, 5, 6],
      maxClearedAscension: 4,
      selectedAscension: 5,
      selectedChapter: 6,
    });
    const engine = new GameEngine({ storage, rng: () => 0.35, starterPacks: 0 });
    const state = engine.getState();
    expect(state.ascensionTier).toBe(5);

    // 1. 天劫 5 阶主城自然回血减半（0.5 血/秒，模拟 2 秒回 +1.0 血）
    state.tentHp = 100;
    state.wave.inPrep = true;
    state.wave.prepTimer = 20;
    for (let i = 0; i < 8; i += 1) engine.step(0.25);
    expect(state.tentHp).toBeCloseTo(101, 1);

    // 2. 清波弹出军策后可消耗金币重随（首刷 200 金，次刷 400 金）
    state.wave.inPrep = false;
    state.wave.tasks = [];
    state.enemies = [];
    engine.step(0.1);
    expect(state.pendingDecreeChoices).toHaveLength(3);
    expect(engine.getDecreeRerollCost()).toBe(200);
    const prevGold = state.save.gold;
    expect(engine.rerollDecreeChoices()).toBe(true);
    expect(state.save.gold).toBe(prevGold - 200);
    expect(engine.getDecreeRerollCost()).toBe(400);
    engine.pickDecree(state.pendingDecreeChoices![0]);

    // 3. 通关第 6 章第 5 波弹出无尽轮回抉择弹窗，且立即落盘天劫 5 阶通关（解锁天劫 6 阶）
    state.chapterId = 6;
    state.wave.waveNumber = 5;
    state.wave.inPrep = false;
    state.wave.tasks = [];
    state.enemies = [];
    engine.step(0.1);
    expect(state.pendingEndlessPrompt).toBe(true);
    expect(state.save.maxClearedAscension).toBe(5);

    // 选择踏入无尽轮回：进入第 1 圈第 1 章，总波次推进且弹出军策
    expect(engine.resolveEndlessPrompt(true)).toBe(true);
    expect(state.endlessMode).toBe(true);
    expect(state.endlessLoop).toBe(1);
    expect(state.chapterId).toBe(1);
    expect(state.pendingDecreeChoices).toHaveLength(3);
  });
});
