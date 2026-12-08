import { describe, expect, it } from 'vitest';
import {
  BASE_AIRDROP_INTERVAL,
  BASE_PACK_POINTS,
  BASE_TENT_HP,
  TENT_POS,
  TENT_RADIUS,
} from '../../src/core/constants';
import { spawnEnemyFromEdge } from '../../src/core/combat';
import { GameEngine } from '../../src/core/engine';
import {
  getAllBranchProgress,
  getAllMissionStatus,
  getCollectionBonuses,
  getRunModifiers,
  getUnlockedCardIds,
  getUnlockedSkillIds,
  hasUpgrade,
  isCardUnlocked,
  isPackUnlocked,
  isUpgradeUnlocked,
  pickSmartBranchNodeId,
  purchaseUpgradeNode,
  settleRunIntoSave,
} from '../../src/core/meta';
import {
  clearSave,
  createDefaultSave,
  loadSave,
  MemoryStorageAdapter,
  persistSave,
  SAVE_KEY,
} from '../../src/core/storage';
import { COLLECTIBLE_CARDS, SECRET_CARDS } from '../../src/data/cards';
import {
  getBranchNodes,
  getUpgradeNodeDef,
  UPGRADE_BRANCHES,
  UPGRADE_NODES,
} from '../../src/data/tech';
import {
  getBranchNodeRect,
  getCollectionCardRect,
  getRelicSlotRect,
  TREE_BRANCH_TABS,
  TREE_GROUP_LABELS,
} from '../../src/render/layout';
import { RELICS } from '../../src/data/relics';
import { VfxManager } from '../../src/render/vfx';

describe('40-node 8-page skill tree, progressive pack unlocks, and collection album bonuses', () => {
  it('handles missing or broken storage and migrates legacy node IDs with gold refund', () => {
    const storage = new MemoryStorageAdapter();
    expect(loadSave(storage)).toEqual(createDefaultSave());
    storage.setItem(SAVE_KEY, '{broken');
    expect(loadSave(storage)).toEqual(createDefaultSave());

    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: 4,
        gold: 50,
        unlockedUpgradeIds: ['n_root', 'pack_quality', 'base_hp'],
        discoveredCardIds: ['militia', 'farmland', 'militia'],
        foilCardIds: ['farmland', 'lu_bu'],
      })
    );
    const migrated = loadSave(storage);
    expect(migrated.version).toBe(8);
    expect(migrated.unlockedUpgradeIds).toEqual(['base_hp']);
    expect(migrated.discoveredCardIds).toEqual(['militia']);
    expect(migrated.foilCardIds).toEqual(['lu_bu']);
    expect(migrated.gold).toBe(50 + 2 * 60);

    // clearSave 可在每次重新打开测试时彻底清空旧进度回到初始状态
    persistSave(storage, migrated);
    clearSave(storage);
    expect(loadSave(storage)).toEqual(createDefaultSave());
  });

  it('has 8 clear pages (4 system + 4 unit), 10 collectible unit cards (no farmland/spell, 3 hidden), and non-overlapping UI', () => {
    expect(UPGRADE_BRANCHES).toHaveLength(8);
    expect(UPGRADE_NODES).toHaveLength(40);
    expect(COLLECTIBLE_CARDS).toHaveLength(10);
    expect(SECRET_CARDS).toHaveLength(3);
    expect(COLLECTIBLE_CARDS.some((c) => c.id === 'farmland')).toBe(false);

    // 顶部 2×4 切换栏与行标签互不重叠
    const headerRects = [
      { id: 'group_system', rect: TREE_GROUP_LABELS.system },
      { id: 'group_unit', rect: TREE_GROUP_LABELS.unit },
      ...UPGRADE_BRANCHES.map((b) => ({ id: `tab_${b.id}`, rect: TREE_BRANCH_TABS[b.id] })),
    ];
    for (let i = 0; i < headerRects.length; i += 1) {
      for (let j = i + 1; j < headerRects.length; j += 1) {
        const a = headerRects[i].rect;
        const b = headerRects[j].rect;
        const overlaps = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlaps, `${headerRects[i].id} overlaps ${headerRects[j].id}`).toBe(false);
      }
    }

    // 图鉴 11 张卡槽严格互不重叠
    for (let i = 0; i < COLLECTIBLE_CARDS.length; i += 1) {
      for (let j = i + 1; j < COLLECTIBLE_CARDS.length; j += 1) {
        const a = getCollectionCardRect(i);
        const b = getCollectionCardRect(j);
        const overlaps = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlaps, `collection slot ${i} overlaps ${j}`).toBe(false);
      }
    }

    for (const branch of UPGRADE_BRANCHES) {
      const nodes = getBranchNodes(branch.id);
      expect(nodes).toHaveLength(5);
      const rects = nodes.map((n) => ({ id: n.id, rect: getBranchNodeRect(n) }));
      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i].rect;
          const b = rects[j].rect;
          const overlaps =
            a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlaps, `${rects[i].id} overlaps ${rects[j].id}`).toBe(false);
        }
      }
    }
  });

  it('locks non-militia troops, heroes, and advanced packs until unlocked, with V2 chapter-gated economy', () => {
    let save = { ...createDefaultSave(), gold: 60000, clearedChapters: [1, 2, 3] };

    // 初始仅解锁「乡勇」1 种兵种与「落雷」1 种掉落技能，盾兵/远程/武将大类与其余技能均锁定
    expect(getUnlockedCardIds(save)).toEqual(['militia']);
    expect(getUnlockedSkillIds(save)).toEqual(['thunder_chain']);
    save = purchaseUpgradeNode(save, 'fire_burst').save;
    expect(getUnlockedSkillIds(save)).toEqual(['fire_storm', 'thunder_chain']);
    save = purchaseUpgradeNode(save, 'fire_power').save;
    expect(getUnlockedSkillIds(save)).toEqual(['fire_storm', 'frost_nova', 'thunder_chain']);
    save = purchaseUpgradeNode(save, 'fire_ignite').save;
    expect(getUnlockedSkillIds(save)).toEqual(['fire_storm', 'frost_nova', 'thunder_chain', 'war_drum']);
    expect(isCardUnlocked(save, 'militia')).toBe(true);
    expect(isCardUnlocked(save, 'shield_guard')).toBe(false);
    expect(isCardUnlocked(save, 'crossbowman')).toBe(false);
    expect(isCardUnlocked(save, 'guan_yu')).toBe(false);
    expect(isCardUnlocked(save, 'zhuge_liang')).toBe(false);
    expect(isCardUnlocked(save, 'lu_bu')).toBe(false);
    expect(isCardUnlocked(save, 'diao_chan')).toBe(false);

    // 逐步解锁盾兵 -> 远程 -> 武将大类(隐藏神将) -> 关羽/诸葛
    save = purchaseUpgradeNode(save, 'shield_hp').save;
    expect(isCardUnlocked(save, 'shield_guard')).toBe(true);
    expect(isCardUnlocked(save, 'xianzhen')).toBe(false);
    save = purchaseUpgradeNode(save, 'shield_thorns').save;
    expect(isCardUnlocked(save, 'xianzhen')).toBe(true);

    save = purchaseUpgradeNode(save, 'ranged_speed').save;
    expect(isCardUnlocked(save, 'crossbowman')).toBe(true);
    expect(isCardUnlocked(save, 'white_horse')).toBe(false);

    save = purchaseUpgradeNode(save, 'hero_rate').save;
    expect(isCardUnlocked(save, 'lu_bu')).toBe(true);
    expect(isCardUnlocked(save, 'zhao_yun')).toBe(true);
    expect(isCardUnlocked(save, 'diao_chan')).toBe(true);
    expect(isCardUnlocked(save, 'guan_yu')).toBe(false);
    expect(isCardUnlocked(save, 'zhuge_liang')).toBe(false);
    save = purchaseUpgradeNode(save, 'hero_guanyu').save;
    expect(isCardUnlocked(save, 'guan_yu')).toBe(true);

    // 全技能树总费用应具备充足的长线游玩跨度（>= 60,000 金）
    const totalTreeCost = UPGRADE_NODES.reduce((sum, n) => sum + n.cost, 0);
    expect(totalTreeCost).toBeGreaterThanOrEqual(60000);

    // 初始仅基础乡勇包开放，精锐包与无双包锁定
    expect(isPackUnlocked(save, 'pack_militia')).toBe(true);
    expect(isPackUnlocked(save, 'pack_elite')).toBe(false);
    expect(isPackUnlocked(save, 'pack_legend')).toBe(false);
    expect(getRunModifiers(save).unlockedPackIds).toEqual(['pack_militia']);

    // 逐步升级【卡包】技能树解锁高级卡包
    save = purchaseUpgradeNode(save, 'pack_speed').save;
    expect(isPackUnlocked(save, 'pack_elite')).toBe(false);
    save = purchaseUpgradeNode(save, 'pack_unlock_elite').save;
    expect(isPackUnlocked(save, 'pack_elite')).toBe(true);
    expect(isPackUnlocked(save, 'pack_legend')).toBe(false);
    save = purchaseUpgradeNode(save, 'pack_unlock_legend').save;
    expect(isPackUnlocked(save, 'pack_legend')).toBe(true);
    expect(getRunModifiers(save).unlockedPackIds).toEqual(['pack_militia', 'pack_elite', 'pack_legend']);

    // 收集图鉴永久加成生效（普通卡 +3% 全军攻血，隐藏角色 +50 主城血，掉金与暴击受防通胀封顶约束）
    save = {
      ...save,
      discoveredCardIds: ['militia', 'shield_guard', 'lu_bu'],
      foilCardIds: ['militia', 'lu_bu'],
    };
    const col = getCollectionBonuses(save);
    expect(col.discoveredCount).toBe(3);
    expect(col.foilCount).toBe(2);
    expect(col.secretCount).toBe(1);
    expect(col.allUnitStatBonus).toBeCloseTo(0.09, 4);
    expect(col.tentHpBonus).toBe(50);

    const mods = getRunModifiers(save);
    expect(mods.tentMaxHp).toBe(BASE_TENT_HP + 50);
    expect(mods.collectionStatMult).toBeCloseTo(1.09, 2);
    expect(mods.supplyTowerUnlocked).toBe(true);
    expect(mods.airdropInterval).toBe(11);
    expect(mods.arrowTowerCount).toBe(0);
    expect(pickSmartBranchNodeId(save, 'pack')).toBe('pack_instant');
    const packProg = getAllBranchProgress(save).find((b) => b.branch === 'pack')!;
    expect(packProg.ownedCount).toBe(3);

    // V2 默认存档下军需驿台已自带，箭塔未解锁，人口上限 5 人起步；未通关第 1 章时 T2 节点被虎符锁定
    const freshSave = createDefaultSave();
    const freshMods = getRunModifiers(freshSave);
    expect(freshMods.supplyTowerUnlocked).toBe(true);
    expect(freshMods.arrowTowerCount).toBe(0);
    expect(freshMods.maxFriendlyUnits).toBe(5);
    expect(isUpgradeUnlocked(freshSave, getUpgradeNodeDef('pack_unlock_elite'))).toBe(false);

    save = purchaseUpgradeNode(save, 'base_hp').save;
    expect(getRunModifiers(save).arrowTowerCount).toBe(0);
    expect(getRunModifiers(save).maxFriendlyUnits).toBe(7);
    save = purchaseUpgradeNode(save, 'base_armor').save;
    expect(getRunModifiers(save).arrowTowerCount).toBe(1);
    expect(getRunModifiers(save).maxFriendlyUnits).toBe(9);
    save = purchaseUpgradeNode(save, 'base_fortress').save;
    expect(getRunModifiers(save).arrowTowerCount).toBe(2);
    expect(getRunModifiers(save).arrowTowerShots).toBe(2);
    expect(getRunModifiers(save).maxFriendlyUnits).toBe(12);
  });

  it('keeps Pack Points cap tight and tracks newly discovered collection cards on run settle', () => {
    const save = createDefaultSave();
    expect(BASE_PACK_POINTS).toBe(3);
    expect(getRunModifiers(save).airdropInterval).toBe(BASE_AIRDROP_INTERVAL);

    const milestoneRun = settleRunIntoSave(save, {
      reachedWave: 4,
      survivalSec: 310,
      kills: 85,
      bossesKilled: 1,
      packsOpened: 32,
      packCrits: 4,
      foilsPulled: 3,
      earnedGold: 220,
      discoveredCardIds: ['militia', 'lu_bu'],
      foilCardIds: ['lu_bu'],
    });
    expect(milestoneRun.newlyDiscoveredCardIds).toEqual(['militia', 'lu_bu']);
    expect(milestoneRun.save.totalPackCrits).toBe(4);
    expect(milestoneRun.gainedPackPoints).toBe(5); // kills_80 + packs_30 + survive_300 + wave_4 + boss_1
    expect(getAllMissionStatus(milestoneRun.save)).toHaveLength(12);
    expect(hasUpgrade(milestoneRun.save, 'base_hp')).toBe(false);
    expect(isUpgradeUnlocked(milestoneRun.save, getUpgradeNodeDef('base_hp'))).toBe(true);
  });

  it('plays upgrade pop-scale juice on purchase and snaps cleanly back to 1.0', () => {
    const vfx = new VfxManager();
    vfx.ingestEvent({ type: 'upgrade_bought', upgradeId: 'ranged_frost', branch: 'ranged', isSynergy: true });
    expect(vfx.uiParticles.length).toBeGreaterThanOrEqual(20);
    vfx.update(0.05);
    expect(vfx.getNodePopScale('ranged_frost')).toBeGreaterThan(1);
    for (let i = 0; i < 30; i += 1) vfx.update(0.05);
    expect(vfx.getNodePopScale('ranged_frost')).toBe(1);
    expect(vfx.shakeTime).toBe(0);
  });

  it('grants mission reward Pack Points into settled prep screen on run end', () => {
    const storage = new MemoryStorageAdapter();
    persistSave(storage, { ...createDefaultSave(), totalKills: 76 });
    const engine = new GameEngine({ storage, rng: () => 0.5, starterPacks: 0 });
    const state = engine.getState();
    state.kills = 6;
    state.tentHp = 1;
    spawnEnemyFromEdge(state, 'yt_brute', 1, 1, () => 0.5, {
      x: TENT_POS.x,
      y: TENT_POS.y - TENT_RADIUS - 8,
    });
    for (let i = 0; i < 40 && engine.getState().phase === 'playing'; i += 1) {
      engine.step(0.1);
    }
    expect(engine.getState().phase).toBe('settled');
    expect(engine.getState().summary?.gainedPackPoints).toBe(1);
    expect(engine.getState().maxPackPoints).toBe(4);
  });

  it('unlocks chapter relics on first clear, enforces 2-relic equip cap, and keeps relic slots non-overlapping', () => {
    const save = createDefaultSave();
    const res1 = settleRunIntoSave(save, {
      chapterId: 1,
      victory: true,
      reachedWave: 5,
      survivalSec: 180,
      kills: 60,
      bossesKilled: 1,
      packsOpened: 10,
      packCrits: 1,
      foilsPulled: 0,
      earnedGold: 120,
      discoveredCardIds: ['militia'],
      foilCardIds: [],
    });
    expect(res1.save.unlockedRelicIds).toContain('relic_taiping');
    expect(res1.save.equippedRelicIds).toContain('relic_taiping');

    // 解锁 3 件宝物时最多佩戴 2 件：再点第 3 件自动顶替最早佩戴项，且未解锁宝物不可佩戴
    const storage = new MemoryStorageAdapter();
    persistSave(storage, {
      ...res1.save,
      unlockedRelicIds: ['relic_taiping', 'relic_fangtian', 'relic_baima'],
      equippedRelicIds: ['relic_taiping', 'relic_fangtian'],
    });
    const engine = new GameEngine({ storage, rng: () => 0.5, starterPacks: 0 });
    expect(engine.toggleEquipRelic('relic_yuxi')).toBe(false);
    expect(engine.toggleEquipRelic('relic_baima')).toBe(true);
    expect(engine.getState().save.equippedRelicIds).toEqual(['relic_fangtian', 'relic_baima']);
    expect(engine.toggleEquipRelic('relic_fangtian')).toBe(true);
    expect(engine.getState().save.equippedRelicIds).toEqual(['relic_baima']);

    // 6 个宝物槽位互不重叠
    for (let i = 0; i < RELICS.length; i += 1) {
      for (let j = i + 1; j < RELICS.length; j += 1) {
        const a = getRelicSlotRect(i);
        const b = getRelicSlotRect(j);
        const overlaps = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlaps, `relic slot ${i} overlaps ${j}`).toBe(false);
      }
    }
  });

  it('refines unlocked relics with gold (Lv.1 -> Lv.5) and unlocks Tianjie ascension tiers progressively', () => {
    const storage = new MemoryStorageAdapter();
    persistSave(storage, {
      ...createDefaultSave(),
      gold: 15000,
      clearedChapters: [1, 2, 3, 4, 5, 6],
      unlockedRelicIds: ['relic_taiping', 'relic_yuxi'],
      equippedRelicIds: ['relic_taiping', 'relic_yuxi'],
      maxClearedAscension: 0,
      selectedAscension: 0,
    });
    const engine = new GameEngine({ storage, rng: () => 0.5, starterPacks: 0 });
    const basePackPts = engine.getState().maxPackPoints;

    // 精炼「传国玉玺」Lv.1 -> Lv.2（花费 3000 金），军令上限立即 +1
    expect(engine.refineRelic('relic_yuxi')).toBe(true);
    expect(engine.getState().save.gold).toBe(12000);
    expect(engine.getState().save.relicLevels.relic_yuxi).toBe(2);
    expect(engine.getState().maxPackPoints).toBe(basePackPts + 1);

    // 继续精炼 Lv.2 -> Lv.3（花费 8000 金）成功，剩余 4000 金不足以升 Lv.4（需 20000 金）
    expect(engine.refineRelic('relic_yuxi')).toBe(true);
    expect(engine.getState().save.relicLevels.relic_yuxi).toBe(3);
    expect(engine.refineRelic('relic_yuxi')).toBe(false);

    // 首通第 6 章普通难度后可切换至天劫 1 阶，未通天劫 1 阶前不可切到 2 阶
    expect(engine.selectAscension(1)).toBe(true);
    expect(engine.getState().ascensionTier).toBe(1);
    expect(engine.selectAscension(5)).toBe(false);
    expect(engine.getState().ascensionTier).toBe(1);
  });
});
