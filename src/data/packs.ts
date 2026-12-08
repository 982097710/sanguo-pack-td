import type { PackDef } from '../core/types';

/**
 * 三档卡包（模仿《卡包英雄》渐进解锁机制）：
 * - 开局仅开放基础「乡勇补给包」；
 * - 需在技能树【卡包】页逐步点亮「解锁精锐包」「解锁无双包」后，才开放高级卡包购买与驿台高阶空投；
 * - 每个卡包默认严格只开出 1 张卡，并按纯初始强度严格反比决定掉率（越强几率越小）；
 * - 仅触发「卡包暴击」时开出 2 张（超级暴击最多 3 张）、保底闪卡，并有概率降临隐藏角色。
 */
export const PACKS: readonly PackDef[] = [
  {
    id: 'pack_militia',
    tier: 'militia',
    name: '乡勇补给包',
    shortName: '乡勇包',
    subtitle: '出 1★ 基础兵 · 铺场凑 3 合 1',
    pointCost: 1,
    foilChance: 0.03,
    critChance: 0.02,
    secretOnCritChance: 0.25,
    powerWeightExponent: 2.35,
    baseTapsRequired: 2,
    startingStar: 1,
    pool: [
      { cardId: 'militia', weight: 38 },
      { cardId: 'shield_guard', weight: 30 },
      { cardId: 'crossbowman', weight: 19 },
      { cardId: 'xianzhen', weight: 1.3 },
      { cardId: 'white_horse', weight: 0.7 },
      { cardId: 'guan_yu', weight: 0.2 },
      { cardId: 'zhuge_liang', weight: 0.2 },
    ],
  },
  {
    id: 'pack_elite',
    tier: 'elite',
    name: '精锐虎符包',
    shortName: '精锐包',
    subtitle: '直出 2★ 精锐兵 · 含橙将',
    pointCost: 2,
    foilChance: 0.08,
    critChance: 0.04,
    secretOnCritChance: 0.35,
    powerWeightExponent: 1.15,
    baseTapsRequired: 3,
    startingStar: 2,
    unlockUpgradeId: 'pack_unlock_elite',
    unlockHint: '在技能树【卡包】点亮「解锁精锐包」',
    guaranteedMinRarity: 'rare',
    pool: [
      { cardId: 'crossbowman', weight: 24 },
      { cardId: 'xianzhen', weight: 20 },
      { cardId: 'white_horse', weight: 16 },
      { cardId: 'guan_yu', weight: 5 },
      { cardId: 'zhuge_liang', weight: 5 },
    ],
  },
  {
    id: 'pack_legend',
    tier: 'legend',
    name: '无双点将包',
    shortName: '无双包',
    subtitle: '直出 3★ 紫锐 / 2★ 橙将 · 2包保底',
    pointCost: 4,
    foilChance: 0.16,
    critChance: 0.08,
    secretOnCritChance: 0.5,
    powerWeightExponent: 1.15,
    baseTapsRequired: 4,
    startingStar: 3,
    unlockUpgradeId: 'pack_unlock_legend',
    unlockHint: '在技能树【卡包】点亮「解锁无双包」',
    guaranteedMinRarity: 'epic',
    hasLegendPity: true,
    pool: [
      { cardId: 'xianzhen', weight: 28 },
      { cardId: 'white_horse', weight: 24 },
      { cardId: 'guan_yu', weight: 18 },
      { cardId: 'zhuge_liang', weight: 18 },
    ],
  },
];

export const PACK_MAP: Readonly<Record<string, PackDef>> = Object.fromEntries(
  PACKS.map((pack) => [pack.id, pack])
);

export function getPackDef(packId: string): PackDef {
  const pack = PACK_MAP[packId];
  if (!pack) {
    throw new Error(`Unknown packId: ${packId}`);
  }
  return pack;
}
