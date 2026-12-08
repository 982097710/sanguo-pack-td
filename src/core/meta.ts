import { getAscensionProfile, MAX_ASCENSION_TIER } from '../data/ascension';
import { COLLECTIBLE_CARDS, getCardDef, SECRET_CARDS } from '../data/cards';
import { MISSIONS } from '../data/missions';
import { getPackDef, PACKS } from '../data/packs';
import {
  getRelicForChapter,
  getRelicRefineCost,
  getRelicScaledStats,
  MAX_RELIC_LEVEL,
} from '../data/relics';
import { getSkillDropDef, SKILL_DROPS } from '../data/skills';
import { getBranchNodes, getUpgradeNodeDef, UPGRADE_BRANCHES, UPGRADE_NODES } from '../data/tech';
import { getChapterDef, TOTAL_CHAPTERS } from '../data/waves';
import {
  BASE_AIRDROP_INTERVAL,
  BASE_CARDS_PER_PACK,
  BASE_FRIENDLY_UNIT_CAP,
  BASE_PACK_POINTS,
  BASE_SLASH_DAMAGE,
  BASE_TENT_HP,
  FOIL_STAT_MULTIPLIER,
  MAX_GOLD_MULTIPLIER,
  MAX_NORMAL_UNIT_STAR,
  PACK_TAPS_REQUIRED,
} from './constants';
import type {
  CollectionBonuses,
  MissionDef,
  RelicId,
  RunModifiers,
  RunSummary,
  SaveData,
  SkillDropId,
  UpgradeBranch,
  UpgradeNodeDef,
} from './types';

export function getRelicLevel(save: SaveData, relicId: RelicId): number {
  const raw = save.relicLevels?.[relicId] ?? 1;
  return Math.max(1, Math.min(MAX_RELIC_LEVEL, Math.floor(raw)));
}

export function getMaxUnlockedAscension(save: SaveData): number {
  if (!(save.clearedChapters ?? []).includes(6)) return 0;
  const maxCleared = typeof save.maxClearedAscension === 'number' ? save.maxClearedAscension : 0;
  return Math.min(MAX_ASCENSION_TIER, Math.max(1, maxCleared + 1));
}

export interface RefineRelicResult {
  refined: boolean;
  save: SaveData;
  cost: number;
  level: number;
}

export function refineRelicInSave(save: SaveData, relicId: RelicId): RefineRelicResult {
  if (!(save.unlockedRelicIds ?? []).includes(relicId)) {
    return { refined: false, save, cost: 0, level: 1 };
  }
  const curLevel = getRelicLevel(save, relicId);
  const cost = getRelicRefineCost(curLevel);
  if (cost === null || save.gold < cost) {
    return { refined: false, save, cost: cost ?? 0, level: curLevel };
  }
  const nextLevel = curLevel + 1;
  const nextSave: SaveData = {
    ...save,
    gold: save.gold - cost,
    relicLevels: {
      ...(save.relicLevels ?? {}),
      [relicId]: nextLevel,
    },
  };
  return { refined: true, save: nextSave, cost, level: nextLevel };
}

export function hasUpgrade(save: SaveData, upgradeId: string): boolean {
  return save.unlockedUpgradeIds.includes(upgradeId);
}

export function getMaxUnlockedChapter(save: SaveData): number {
  const cleared = save.clearedChapters ?? [];
  const highestCleared = cleared.length > 0 ? Math.max(...cleared) : 0;
  return Math.min(TOTAL_CHAPTERS, highestCleared + 1);
}

export function isChapterCleared(save: SaveData, chapterId: number): boolean {
  return (save.clearedChapters ?? []).includes(chapterId);
}

export function isUpgradeUnlocked(save: SaveData, node: UpgradeNodeDef): boolean {
  if (node.requiredChapterCleared && !isChapterCleared(save, node.requiredChapterCleared)) {
    return false;
  }
  if (node.requiresAll && node.requiresAll.length > 0) {
    for (const reqId of node.requiresAll) {
      if (!hasUpgrade(save, reqId)) return false;
    }
  }
  if (node.requiresAny && node.requiresAny.length > 0) {
    const anyMet = node.requiresAny.some((reqId) => hasUpgrade(save, reqId));
    if (!anyMet) return false;
  }
  return true;
}

export function getUpgradeLockReason(save: SaveData, node: UpgradeNodeDef): string | null {
  if (hasUpgrade(save, node.id) || isUpgradeUnlocked(save, node)) return null;
  if (node.requiredChapterCleared && !isChapterCleared(save, node.requiredChapterCleared)) {
    const ch = getChapterDef(node.requiredChapterCleared);
    return `需先首通第${ch.id}章「${ch.name}」获虎符`;
  }
  if (node.requiresAll && node.requiresAll.length > 0) {
    const missing = node.requiresAll
      .filter((id) => !hasUpgrade(save, id))
      .map((id) => getUpgradeNodeDef(id).name);
    if (missing.length > 0) return `先点亮【${missing.join('+')}】`;
  }
  if (node.requiresAny && node.requiresAny.length > 0) {
    const names = node.requiresAny.map((id) => getUpgradeNodeDef(id).name);
    return `先点亮【${names.join('/')}】`;
  }
  return '前置未解锁';
}

export function canPurchaseUpgrade(save: SaveData, upgradeId: string): boolean {
  const node = getUpgradeNodeDef(upgradeId);
  if (hasUpgrade(save, node.id)) return false;
  if (!isUpgradeUnlocked(save, node)) return false;
  return save.gold >= node.cost;
}

export interface PurchaseUpgradeResult {
  upgraded: boolean;
  save: SaveData;
  cost: number;
}

export function purchaseUpgradeNode(save: SaveData, upgradeId: string): PurchaseUpgradeResult {
  const node = getUpgradeNodeDef(upgradeId);
  if (hasUpgrade(save, node.id) || !isUpgradeUnlocked(save, node)) {
    return { upgraded: false, save, cost: 0 };
  }
  if (save.gold < node.cost) {
    return { upgraded: false, save, cost: node.cost };
  }
  const nextSave: SaveData = {
    ...save,
    gold: save.gold - node.cost,
    unlockedUpgradeIds: [...save.unlockedUpgradeIds, node.id],
  };
  return {
    upgraded: true,
    save: nextSave,
    cost: node.cost,
  };
}

export function getMissionMetricValue(save: SaveData, mission: MissionDef): number {
  switch (mission.metric) {
    case 'totalKills':
      return save.totalKills;
    case 'totalSurvivalSec':
      return Math.floor(save.totalSurvivalSec);
    case 'totalPacksOpened':
      return save.totalPacksOpened;
    case 'highestWave':
      return save.highestWave;
    case 'totalBossesKilled':
      return save.totalBossesKilled;
    case 'totalFoilsPulled':
      return save.totalFoilsPulled;
  }
}

export function getMissionBonusPackPoints(save: SaveData): number {
  const doneSet = new Set(save.completedMissionIds);
  let bonus = 0;
  for (const m of MISSIONS) {
    if (doneSet.has(m.id)) bonus += m.rewardPackPoints;
  }
  return bonus;
}

export interface MissionStatus {
  mission: MissionDef;
  current: number;
  target: number;
  progress: number;
  completed: boolean;
}

export function getAllMissionStatus(save: SaveData): MissionStatus[] {
  const doneSet = new Set(save.completedMissionIds);
  return MISSIONS.map((mission) => {
    const current = getMissionMetricValue(save, mission);
    const completed = doneSet.has(mission.id) || current >= mission.target;
    return {
      mission,
      current: Math.min(current, mission.target),
      target: mission.target,
      progress: Math.min(1, current / Math.max(1, mission.target)),
      completed,
    };
  });
}

export function isPackUnlocked(save: SaveData, packId: string): boolean {
  const pack = getPackDef(packId);
  if (!pack.unlockUpgradeId) return true;
  return hasUpgrade(save, pack.unlockUpgradeId);
}

export function getUnlockedPackIds(save: SaveData): string[] {
  return PACKS.filter((p) => isPackUnlocked(save, p.id)).map((p) => p.id);
}

/**
 * 判断卡牌（兵种 / 法术 / 武将）是否已在技能树中解锁进入卡池：
 * 开局仅默认解锁「乡勇」，其余兵种与「武将」大类必须逐步升级解锁后方可开出。
 */
export function isCardUnlocked(save: SaveData, cardId: string): boolean {
  const card = getCardDef(cardId);
  if (!card.unlockUpgradeId) return true;
  return hasUpgrade(save, card.unlockUpgradeId);
}

export function getUnlockedCardIds(save: SaveData): string[] {
  return COLLECTIBLE_CARDS.filter((c) => isCardUnlocked(save, c.id)).map((c) => c.id);
}

/**
 * 判断战场技能卷轴是否已解锁进入掉落池：
 * 开局仅默认掉落「落雷（thunder_chain）」，火海 / 冰暴 / 战鼓需在技能树【计策】逐步解锁。
 */
export function isSkillDropUnlocked(save: SaveData, skillId: SkillDropId): boolean {
  const def = getSkillDropDef(skillId);
  if (!def.unlockUpgradeId) return true;
  return hasUpgrade(save, def.unlockUpgradeId);
}

export function getUnlockedSkillIds(save: SaveData): SkillDropId[] {
  return SKILL_DROPS.filter((s) => s.id !== 'tent_repair' && isSkillDropUnlocked(save, s.id)).map(
    (s) => s.id
  );
}

/**
 * 收集图鉴永久全局加成（模仿《卡包英雄》图鉴收集反哺战斗）：
 * - 每收录 1 张图鉴卡：全军攻击 & 生命 +3%
 * - 每收录 1 张无双闪卡：卡包暴击率 +1.5%、金币收益 +2%
 * - 每发现 1 位隐藏角色：主城生命 +60、卡包暴击率 +3%
 */
export function getCollectionBonuses(save: SaveData): CollectionBonuses {
  const discoveredSet = new Set(save.discoveredCardIds);
  const foilSet = new Set(save.foilCardIds);
  const discoveredCount = COLLECTIBLE_CARDS.filter((c) => discoveredSet.has(c.id)).length;
  const foilCount = COLLECTIBLE_CARDS.filter((c) => foilSet.has(c.id)).length;
  const secretCount = SECRET_CARDS.filter((c) => discoveredSet.has(c.id)).length;

  return {
    discoveredCount,
    totalCollectible: COLLECTIBLE_CARDS.length,
    foilCount,
    secretCount,
    totalSecrets: SECRET_CARDS.length,
    allUnitStatBonus: Number((discoveredCount * 0.03).toFixed(4)),
    packCritBonus: Number(Math.min(0.08, foilCount * 0.005 + secretCount * 0.01).toFixed(4)),
    goldBonus: Number(Math.min(0.1, foilCount * 0.01).toFixed(4)),
    tentHpBonus: secretCount * 50,
  };
}

export function getRunModifiers(save: SaveData): RunModifiers {
  const has = (id: string) => hasUpgrade(save, id);
  const hasRelic = (id: RelicId) => (save.equippedRelicIds ?? []).includes(id);
  const relicStats = (id: RelicId) => getRelicScaledStats(getRelicLevel(save, id));
  const maxAsc = getMaxUnlockedAscension(save);
  const asc = getAscensionProfile(Math.min(maxAsc, save.selectedAscension ?? 0));
  const col = getCollectionBonuses(save);

  const tentMaxHp =
    BASE_TENT_HP +
    (has('base_hp') ? 150 : 0) +
    (has('base_armor') ? 180 : 0) +
    (has('base_fortress') ? 240 : 0) +
    col.tentHpBonus;
  // V2：军需驿台开局默认自带，彻底解决首局拆完开场包后无包可拆的断层
  const supplyTowerUnlocked = true;
  const baseAirdrop = has('pack_double')
    ? 8
    : has('pack_instant')
      ? 9
      : has('pack_speed')
        ? 11
        : BASE_AIRDROP_INTERVAL;
  const airdropInterval = Number((baseAirdrop * asc.airdropDelayMult).toFixed(2));
  const arrowTowerCount = has('base_fortress') ? 2 : has('base_armor') ? 1 : 0;
  const cardsPerPack = BASE_CARDS_PER_PACK;
  // V2 官职统率上限：伍长 5 -> 什长 7 -> 都伯 9 -> 校尉 12 -> 大将军 18
  const maxFriendlyUnits =
    BASE_FRIENDLY_UNIT_CAP +
    (has('base_hp') ? 2 : 0) +
    (has('base_armor') ? 2 : 0) +
    (has('base_fortress') ? 3 : 0) +
    (has('base_command') ? 6 : 0);

  const baseSlash = has('click_heavy')
    ? 52
    : has('click_dmg')
      ? 24
      : BASE_SLASH_DAMAGE;
  const slashDamage = hasRelic('relic_qinggang')
    ? Math.round(baseSlash * (1 + relicStats('relic_qinggang').qinggangSlashBonus))
    : baseSlash;

  const slashRadiusBonus =
    (has('click_dmg') ? 10 : 0) + (has('click_heavy') ? 12 : 0);

  // V2 经济止血：总金币倍率严格封顶 1.5x（+50%）
  const goldMultiplier = Number(
    Math.min(
      MAX_GOLD_MULTIPLIER,
      1 + (has('base_bounty') ? 0.2 : 0) + (has('base_command') ? 0.2 : 0) + col.goldBonus
    ).toFixed(2)
  );
  // V2 暴击去通胀：卡包暴击从稀缺 2% 逐步成长至最高 ~22%
  const packCritChanceBonus = Number(
    (
      (has('pack_speed') ? 0.02 : 0) +
      (has('pack_unlock_elite') ? 0.03 : 0) +
      (has('pack_double') ? 0.05 : 0) +
      (has('pack_unlock_legend') ? 0.06 : 0) +
      col.packCritBonus
    ).toFixed(4)
  );
  const collectionStatMult = Number((1 + col.allUnitStatBonus).toFixed(2));

  return {
    // 1. 主城防御 & 额外解锁建筑（主城本身绝不主动回血、绝不主动攻击）
    tentMaxHp,
    tentArmorRatio: has('base_armor') ? 0.25 : has('base_hp') ? 0.15 : 0,
    armyHpMult: has('base_fortress') ? 1.25 : 1,
    bossGoldBonus: 0,
    supplyTowerUnlocked,
    arrowTowerCount,
    arrowTowerDamage: has('base_fortress') ? 44 : has('base_armor') ? 32 : 0,
    arrowTowerInterval: has('base_fortress') ? 0.85 : 1.0,
    arrowTowerRange: has('base_fortress') ? 190 : 170,
    arrowTowerShots: has('base_fortress') ? 2 : 1,

    // 2. 点击与划砍
    slashDamage,
    slashRadiusBonus,
    slashCritGoldSynergy: has('click_crit'),
    slashChainCount: has('click_detonate') ? 6 : has('click_chain') ? 3 : 0,
    slashDetonateSynergy: has('click_detonate'),

    // 3. 卡包与闪卡（高级卡包按技能树渐进解锁；取消双投裂包通胀）
    airdropInterval,
    airdropEliteChance: has('pack_unlock_elite') ? 0.3 : 0,
    airdropLegendChance: has('pack_unlock_legend') ? 0.15 : 0,
    airdropDoubleChance: 0,
    packTapsReduction: has('pack_speed') ? 1 : 0,
    packTapsRequired: Math.max(1, PACK_TAPS_REQUIRED - (has('pack_speed') ? 1 : 0)),
    packMagnetSynergy: has('pack_instant'),
    cardsPerPack,
    maxFriendlyUnits,
    packDoubleChance: 0,
    bonusFoilChance: Number(
      ((has('pack_double') ? 0.05 : 0) + (has('hero_rate') ? 0.04 : 0) + asc.foilBonusChance).toFixed(4)
    ),
    rarityLuckBonus: (has('pack_unlock_elite') ? 1 : 0) + (has('hero_rate') ? 2 : 0),
    foilKillDoubleGoldSynergy: false,
    starMergeUnlocked: true,
    maxUnitStar: has('pack_instant') ? 4 : MAX_NORMAL_UNIT_STAR,
    foilStatMultiplier: has('pack_unlock_legend') ? 1.75 : FOIL_STAT_MULTIPLIER,
    bonusLegendStarterPacks: 0,

    // 4. 计策与技能（拆包/打怪掉落 4 种多样化战场技能）
    skillDropBonusChance: Number(
      (
        (has('fire_burst') ? 0.06 : 0) +
        (has('fire_bomb') ? 0.08 : 0) +
        (hasRelic('relic_taiping') ? relicStats('relic_taiping').taipingScrollChance : 0)
      ).toFixed(4)
    ),
    skillPowerMult: has('fire_burst') ? 1.25 : 1,
    spellDamageMult: Number(
      (
        (has('fire_burst') ? 1.25 : 1) *
        (has('fire_power') ? 1.5 : 1) *
        (hasRelic('relic_jiaowei') ? 1 + relicStats('relic_jiaowei').jiaoweiFireBonus : 1)
      ).toFixed(2)
    ),
    spellRadiusBonus: has('fire_power') ? 24 : 0,
    spellAfterburnSynergy: has('fire_afterburn'),
    thunderExtraStrikes: has('fire_ignite') ? 3 : 0,
    warDrumBoostSynergy: has('fire_ignite'),
    skillChainDropChance: has('fire_bomb') ? 0.25 : 0,

    // 5. 乡勇专精
    militiaStatMult: Number(
      (1 + (has('militia_stat') ? 0.4 : 0) + (has('militia_promote') ? 0.3 : 0)).toFixed(2)
    ),
    militiaPromoteKills: has('militia_promote') ? 3 : 6,
    militiaPromoteSummonSynergy: has('militia_summon'),
    deathExplodeRatio: has('militia_drop') ? 1.0 : has('militia_boom') ? 0.7 : 0,
    deathExplodeBurnSynergy: has('militia_drop'),
    deathDropPackSynergy: has('militia_drop'),

    // 6. 盾兵专精
    tankHpMult: Number(
      (1 + (has('shield_hp') ? 0.4 : 0) + (has('shield_block') ? 0.3 : 0)).toFixed(2)
    ),
    tankBlockBonus: has('shield_block') ? 0.15 : 0,
    tankThornsBonus: has('shield_thorns') ? 0.15 : 0,
    tankThornsRadiusBonus: has('shield_thorns') ? 20 : 0,
    tankThornsHealSynergy: has('shield_heal'),
    deathHealAllyRatio: has('shield_aid') ? 0.12 : 0,

    // 7. 远程专精
    rangedHasteMult: Number(
      (1 + (has('ranged_speed') ? 0.25 : 0) + (has('ranged_range') ? 0.2 : 0)).toFixed(2)
    ),
    rangedRangeBonus: has('ranged_range') ? 15 : 0,
    rangedCritChance: has('ranged_crit') ? 0.18 : 0,
    rangedCritMultBonus: has('ranged_crit') ? 0.4 : 0,
    rangedSplitArrowSynergy: has('ranged_split'),
    rangedCritSlowSynergy: has('ranged_frost'),

    // 8. 橙将专精
    guanYuStatMult: Number(
      (1 + (has('hero_guanyu') ? 0.5 : 0) + (has('hero_guanyu_max') ? 0.35 : 0)).toFixed(2)
    ),
    guanYuCleaveBonus: has('hero_guanyu') ? 24 : 0,
    guanYuKillFrenzySynergy: has('hero_guanyu_max'),
    zhugeStatMult: has('hero_zhuge') ? 1.5 : 1,
    zhugeCooldownMult: has('hero_zhuge') ? 1.35 : 1,
    zhugeFireBaguaSynergy: has('hero_zhuge_max'),

    // 经济、军令、图鉴与解锁
    maxPackPoints:
      BASE_PACK_POINTS +
      getMissionBonusPackPoints(save) +
      (hasRelic('relic_yuxi') ? relicStats('relic_yuxi').yuxiPackPoints : 0),
    goldMultiplier,
    unlockedPackIds: getUnlockedPackIds(save),
    unlockedCardIds: getUnlockedCardIds(save),
    unlockedSkillIds: getUnlockedSkillIds(save),
    packCritChanceBonus,
    collectionStatMult,
  };
}

export interface UpgradeNodeStatus {
  node: UpgradeNodeDef;
  owned: boolean;
  cost: number;
  unlocked: boolean;
  lockReason: string | null;
  affordable: boolean;
}

export function getAllUpgradeStatus(save: SaveData): UpgradeNodeStatus[] {
  return UPGRADE_NODES.map((node) => {
    const owned = hasUpgrade(save, node.id);
    const unlocked = isUpgradeUnlocked(save, node);
    return {
      node,
      owned,
      cost: node.cost,
      unlocked,
      lockReason: getUpgradeLockReason(save, node),
      affordable: !owned && unlocked && save.gold >= node.cost,
    };
  });
}

export interface BranchProgressSummary {
  branch: UpgradeBranch;
  ownedCount: number;
  totalCount: number;
  affordableCount: number;
}

export function getAllBranchProgress(save: SaveData): BranchProgressSummary[] {
  const statusMap = new Map(getAllUpgradeStatus(save).map((s) => [s.node.id, s]));
  return UPGRADE_BRANCHES.map((b) => {
    const nodes = getBranchNodes(b.id);
    let ownedCount = 0;
    let affordableCount = 0;
    for (const n of nodes) {
      const st = statusMap.get(n.id);
      if (st?.owned) ownedCount += 1;
      if (st?.affordable) affordableCount += 1;
    }
    return {
      branch: b.id,
      ownedCount,
      totalCount: nodes.length,
      affordableCount,
    };
  });
}

/** 切换脉络时自动聚焦最具操作价值的节点：可购买 > 已解锁未点亮 > T1 根基 */
export function pickSmartBranchNodeId(save: SaveData, branch: UpgradeBranch): string {
  const statuses = getAllUpgradeStatus(save).filter((s) => s.node.branch === branch);
  const affordable = statuses.find((s) => s.affordable);
  if (affordable) return affordable.node.id;
  const unlockedUnowned = statuses.find((s) => s.unlocked && !s.owned);
  if (unlockedUnowned) return unlockedUnowned.node.id;
  return statuses[0]?.node.id ?? UPGRADE_NODES[0].id;
}

export interface SettleResult {
  save: SaveData;
  newlyCompletedMissionIds: string[];
  gainedPackPoints: number;
  newlyDiscoveredCardIds: string[];
  firstClearChapter: boolean;
}

export function settleRunIntoSave(
  save: SaveData,
  run: {
    chapterId?: number;
    chapterName?: string;
    victory?: boolean;
    clearedChaptersInRun?: number[];
    reachedWave: number;
    survivalSec: number;
    kills: number;
    bossesKilled: number;
    packsOpened: number;
    packCrits?: number;
    foilsPulled: number;
    earnedGold: number;
    discoveredCardIds: string[];
    foilCardIds: string[];
    ascensionTier?: number;
    endlessMode?: boolean;
    totalWaveNumber?: number;
  }
): SettleResult {
  const prevDiscovered = new Set(save.discoveredCardIds);
  const newlyDiscoveredCardIds = run.discoveredCardIds.filter((id) => !prevDiscovered.has(id));
  const discovered = new Set([...save.discoveredCardIds, ...run.discoveredCardIds]);
  const foils = new Set([...save.foilCardIds, ...run.foilCardIds]);
  const chapterId = run.chapterId ?? save.selectedChapter ?? 1;
  const clearedChapters = [...(save.clearedChapters ?? [])];
  const unlockedRelicIds = [...(save.unlockedRelicIds ?? [])];
  const equippedRelicIds = [...(save.equippedRelicIds ?? [])];
  let firstClearChapter = false;
  const toRecord = [...(run.clearedChaptersInRun ?? [])];
  if (run.victory) toRecord.push(chapterId);
  for (const ch of toRecord) {
    if (!clearedChapters.includes(ch)) {
      clearedChapters.push(ch);
      firstClearChapter = true;
      const relic = getRelicForChapter(ch);
      if (relic && !unlockedRelicIds.includes(relic.id)) {
        unlockedRelicIds.push(relic.id);
        if (equippedRelicIds.length < 2 && !equippedRelicIds.includes(relic.id)) {
          equippedRelicIds.push(relic.id);
        }
      }
    }
  }
  clearedChapters.sort((a, b) => a - b);
  // V2-D：首通或通关第 6 章时推进天劫最高已通关阶级（解锁下一阶），并记录无尽轮回最高总波次
  let nextMaxClearedAscension =
    typeof save.maxClearedAscension === 'number' ? save.maxClearedAscension : -1;
  if (clearedChapters.includes(6) && nextMaxClearedAscension < 0) {
    nextMaxClearedAscension = 0;
  }
  if ((run.victory || run.endlessMode) && (toRecord.includes(6) || clearedChapters.includes(6))) {
    const runAsc = Math.max(0, Math.min(MAX_ASCENSION_TIER, run.ascensionTier ?? 0));
    if (toRecord.includes(6) || run.endlessMode) {
      nextMaxClearedAscension = Math.max(nextMaxClearedAscension, runAsc);
    }
  }
  const nextBestEndlessWave = Math.max(
    save.bestEndlessWave ?? 0,
    run.endlessMode ? (run.totalWaveNumber ?? 0) : 0
  );
  // 每次结算结束默认回到第 1 章，让玩家每一局都从第一章从头推进（想手动跳关仍可在底部切换）
  const nextSelectedChapter = 1;

  const updated: SaveData = {
    ...save,
    gold: save.gold + run.earnedGold,
    highestWave: Math.max(save.highestWave, run.reachedWave),
    bestKills: Math.max(save.bestKills, run.kills),
    totalRuns: save.totalRuns + 1,
    totalKills: save.totalKills + run.kills,
    totalSurvivalSec: Number((save.totalSurvivalSec + run.survivalSec).toFixed(1)),
    totalPacksOpened: save.totalPacksOpened + run.packsOpened,
    totalPackCrits: (save.totalPackCrits ?? 0) + (run.packCrits ?? 0),
    totalBossesKilled: save.totalBossesKilled + run.bossesKilled,
    totalFoilsPulled: save.totalFoilsPulled + run.foilsPulled,
    completedMissionIds: [...save.completedMissionIds],
    unlockedUpgradeIds: [...save.unlockedUpgradeIds],
    discoveredCardIds: Array.from(discovered),
    foilCardIds: Array.from(foils),
    clearedChapters,
    selectedChapter: nextSelectedChapter,
    unlockedRelicIds,
    equippedRelicIds,
    relicLevels: { ...(save.relicLevels ?? {}) },
    maxClearedAscension: nextMaxClearedAscension,
    bestEndlessWave: nextBestEndlessWave,
  };

  const completedSet = new Set(updated.completedMissionIds);
  const newlyCompletedMissionIds: string[] = [];
  let gainedPackPoints = 0;

  for (const mission of MISSIONS) {
    if (completedSet.has(mission.id)) continue;
    if (getMissionMetricValue(updated, mission) >= mission.target) {
      completedSet.add(mission.id);
      updated.completedMissionIds.push(mission.id);
      newlyCompletedMissionIds.push(mission.id);
      gainedPackPoints += mission.rewardPackPoints;
    }
  }

  return {
    save: updated,
    newlyCompletedMissionIds,
    gainedPackPoints,
    newlyDiscoveredCardIds,
    firstClearChapter,
  };
}

export function buildRunSummary(
  run: {
    chapterId: number;
    chapterName: string;
    victory: boolean;
    reachedWave: number;
    survivalSec: number;
    kills: number;
    bossesKilled: number;
    packsOpened: number;
    packCrits: number;
    foilsPulled: number;
    earnedGold: number;
    discoveredCardIds: string[];
    foilCardIds: string[];
  },
  settle: SettleResult
): RunSummary {
  return {
    ...run,
    firstClearChapter: settle.firstClearChapter,
    newlyCompletedMissionIds: settle.newlyCompletedMissionIds,
    gainedPackPoints: settle.gainedPackPoints,
    newlyDiscoveredCardIds: settle.newlyDiscoveredCardIds,
  };
}
