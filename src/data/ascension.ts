/**
 * V2-D 终局难度阶梯：「乱世天劫 1 ~ 10 阶」
 * 首通第 6 章后解锁，每通关当前最高阶解锁下一阶；不仅叠加高倍率数值，更逐阶加入实质性机制压迫，并回报更高金币与闪卡爆率。
 */
export const MAX_ASCENSION_TIER = 10;

export interface AscensionProfile {
  tier: number;
  name: string;
  shortName: string;
  summary: string;
  enemyHpMult: number;
  enemyAtkMult: number;
  enemySpeedMult: number;
  tentRegenMult: number;
  bossCdMult: number;
  airdropDelayMult: number;
  extraEliteCount: number;
  dualBossFinal: boolean;
  goldBonusMult: number;
  foilBonusChance: number;
}

const HP_MULTS = [1.0, 1.45, 1.95, 2.6, 3.4, 4.4, 5.7, 7.3, 9.4, 12.0, 15.5] as const;
const ATK_MULTS = [1.0, 1.22, 1.46, 1.74, 2.05, 2.4, 2.8, 3.25, 3.75, 4.35, 5.0] as const;
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'] as const;

export function getAscensionProfile(rawTier: number): AscensionProfile {
  const tier = Math.max(0, Math.min(MAX_ASCENSION_TIER, Math.floor(rawTier || 0)));
  if (tier === 0) {
    return {
      tier: 0,
      name: '普通难度',
      shortName: '普通',
      summary: '标准战役难度',
      enemyHpMult: 1,
      enemyAtkMult: 1,
      enemySpeedMult: 1,
      tentRegenMult: 1,
      bossCdMult: 1,
      airdropDelayMult: 1,
      extraEliteCount: 0,
      dualBossFinal: false,
      goldBonusMult: 1,
      foilBonusChance: 0,
    };
  }

  const enemySpeedMult = tier >= 2 ? Number((1 + Math.min(0.32, (tier - 1) * 0.04)).toFixed(2)) : 1;
  const tentRegenMult = tier >= 4 ? 0.5 : 1;
  const bossCdMult = tier >= 5 ? 0.72 : 1;
  const airdropDelayMult = tier >= 7 ? 1.25 : 1;
  const extraEliteCount = tier >= 6 ? 2 : tier >= 3 ? 1 : 0;
  const dualBossFinal = tier >= 10;

  const traits: string[] = [];
  traits.push(`敌血×${HP_MULTS[tier]} 攻×${ATK_MULTS[tier]}`);
  if (tier >= 2) traits.push(`移速+${Math.round((enemySpeedMult - 1) * 100)}%`);
  if (extraEliteCount > 0) traits.push(`每波+${extraEliteCount}精英`);
  if (tier >= 4) traits.push('修城减半');
  if (tier >= 5) traits.push('Boss急攻');
  if (tier >= 7) traits.push('空投变慢');
  if (dualBossFinal) traits.push('终章双Boss');

  return {
    tier,
    name: `天劫·${CN_NUM[tier]}阶`,
    shortName: `劫${tier}`,
    summary: traits.join(' · '),
    enemyHpMult: HP_MULTS[tier],
    enemyAtkMult: ATK_MULTS[tier],
    enemySpeedMult,
    tentRegenMult,
    bossCdMult,
    airdropDelayMult,
    extraEliteCount,
    dualBossFinal,
    goldBonusMult: Number((1 + tier * 0.2).toFixed(2)),
    foilBonusChance: Number((tier * 0.015).toFixed(4)),
  };
}
