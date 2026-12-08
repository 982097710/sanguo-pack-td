import { getCardDef, SECRET_CARDS } from '../data/cards';
import {
  BASE_CARDS_PER_PACK,
  FOIL_HARD_PITY_CARDS,
  LEGEND_PACK_PITY,
  MAX_CARDS_PER_PACK,
  PACK_CRIT_HARD_PITY,
  SECRET_HERO_CRIT_PITY,
} from './constants';
import type { CardDef, CardRarity, DrawnCard, PackDef, PackPoolEntry, PityState, Rng } from './types';

const RARITY_RANK: Record<CardRarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
  mythic: 4,
};

/**
 * 计算卡牌的「纯初始基础强度」（与局外技能树升级完全无关）：
 * 初始强度越高，基础抽取权重越低，保证单包出货严格符合「越强越稀有」。
 */
export function getBaseCardPower(card: CardDef): number {
  if (card.category === 'spell' && card.spell) {
    const totalBurn = (card.spell.burnDps ?? 0) * (card.spell.burnDuration ?? 0);
    return Number((card.spell.damage * 0.65 + totalBurn * 0.45).toFixed(2));
  }
  if (!card.stats) return 50;

  const s = card.stats;
  const ehp = s.maxHp / (1 - Math.min(0.6, s.blockRatio ?? 0));
  const dps = s.attack / Math.max(0.2, s.attackInterval);
  let kitMult = 1;
  if (s.range >= 120) kitMult *= 1.35;
  if (s.thornsRatio) kitMult *= 1 + s.thornsRatio * 0.65;
  if (s.critEveryHits && s.critMultiplier) {
    kitMult *= 1 + (s.critMultiplier - 1) / s.critEveryHits;
  }
  if (s.miniSkillEveryHits && s.miniSkillDamageMult) {
    kitMult *= 1 + (s.miniSkillDamageMult - 1) / s.miniSkillEveryHits;
  }
  if (s.miniSkillEveryHits && s.miniSkillExtraArrows) {
    kitMult *= 1 + (s.miniSkillExtraArrows * 0.85) / s.miniSkillEveryHits;
  }
  if (s.miniSkillInterval && s.miniSkillDamageMult) {
    kitMult *= 1 + (s.miniSkillDamageMult * 0.35) / Math.max(2, s.miniSkillInterval);
  }
  if (s.miniSkillInterval && s.miniSkillSelfHealRatio) {
    kitMult *= 1 + (s.miniSkillSelfHealRatio * 0.8) / Math.max(2, s.miniSkillInterval);
  }
  if (s.miniSkillSplashRatio) {
    kitMult *= 1 + s.miniSkillSplashRatio * 0.25;
  }
  if (s.cleaveRadius) kitMult *= 1.38;
  if (s.skillDamage) kitMult *= 1.45;
  if (s.skillDamageMult) kitMult *= 1 + Math.min(0.45, s.skillDamageMult * 0.1);
  if (s.skillHealRatio || s.skillFocusHealRatio) {
    kitMult *= 1 + ((s.skillHealRatio ?? 0) + (s.skillFocusHealRatio ?? 0)) * 1.4;
  }
  if (s.isHero) kitMult *= 1.28;

  return Number((Math.sqrt(ehp * dps) * kitMult).toFixed(2));
}

/**
 * 基于初始强度反比生成卡池权重（不读取任何升级修饰器，纯初始强度越强权重越小）；
 * 若传入 unlockedCardIds，则严格只保留已解锁进入卡池的卡牌（绝不漏出未解锁兵种或武将）。
 */
export function buildPowerWeightedPool(
  pack: PackDef,
  rarityLuckBonus = 0,
  unlockedCardIds?: readonly string[]
): PackPoolEntry[] {
  const unlockedSet = unlockedCardIds ? new Set(unlockedCardIds) : null;
  let candidateIds = pack.pool
    .map((entry) => entry.cardId)
    .filter((id) => !unlockedSet || unlockedSet.has(id));

  if (candidateIds.length === 0 && unlockedSet) {
    // 若玩家先解锁了高级卡包但尚未解锁该档位内的卡，则回退到当前所有已解锁的常规卡（绝不泄出未解锁卡）
    candidateIds = Array.from(unlockedSet).filter((id) => !getCardDef(id).isSecret);
  }
  if (candidateIds.length === 0) {
    candidateIds = ['militia'];
  }

  // 高阶幸运略微平滑指数，但始终严格维持 power(A) < power(B) => weight(A) > weight(B)
  const exp = Math.max(0.85, pack.powerWeightExponent - rarityLuckBonus * 0.06);
  return candidateIds.map((cardId) => {
    const card = getCardDef(cardId);
    const power = Math.max(10, getBaseCardPower(card));
    const weight = Number((100000 / Math.pow(power, exp)).toFixed(4));
    return { cardId, weight };
  });
}

export function rollWeightedCardId(pool: readonly PackPoolEntry[], rng: Rng): string {
  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  if (totalWeight <= 0) {
    throw new Error('Pack pool has no positive weights');
  }
  let roll = rng() * totalWeight;
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll <= 0) {
      return entry.cardId;
    }
  }
  return pool[pool.length - 1].cardId;
}

export interface OpenPackResult {
  cards: DrawnCard[];
  nextPity: PityState;
  isCrit: boolean;
  hasSecret: boolean;
  secretCardIds: string[];
}

/**
 * 初始强度反比权重抽卡 + 卡包暴击（默认严格 1 张；暴击出 2 张，超级暴击最多 3 张，并可出隐藏角色）
 */
export function openPack(
  pack: PackDef,
  _requestedCount: number,
  pity: PityState,
  bonusFoilChance: number,
  rarityLuckBonus = 0,
  rng: Rng = Math.random,
  createUid: () => string = () => `${Math.floor(rng() * 1e9)}`,
  packCritBonus = 0,
  unlockedCardIds?: readonly string[]
): OpenPackResult {
  const effectiveCritChance = Math.min(0.65, Math.max(0, pack.critChance + packCritBonus));
  const hitCritPity = pity.packsSinceCrit + 1 >= PACK_CRIT_HARD_PITY;
  const isCrit = hitCritPity || rng() < effectiveCritChance;
  const nextPacksSinceCrit = isCrit ? 0 : pity.packsSinceCrit + 1;

  // 规则：默认严格开出 1 张；仅暴击时开出 2 张，暴击且触发超级暴击（25% 概率）最多开出 3 张
  let count = BASE_CARDS_PER_PACK;
  if (isCrit) {
    const tripleRoll = rng() < 0.25 + Math.min(0.2, packCritBonus * 0.5);
    count = Math.min(MAX_CARDS_PER_PACK, tripleRoll ? 3 : 2);
  }

  const adjustedPool = buildPowerWeightedPool(pack, rarityLuckBonus + (isCrit ? 1 : 0), unlockedCardIds);
  const cardIds: string[] = [];

  for (let i = 0; i < count; i += 1) {
    cardIds.push(rollWeightedCardId(adjustedPool, rng));
  }

  let nextLegendPity = pity.legendPacksSinceLegendary;

  if (pack.hasLegendPity) {
    const hasLegendary = cardIds.some((id) => RARITY_RANK[getCardDef(id).rarity] >= RARITY_RANK.legendary);
    if (!hasLegendary && nextLegendPity + 1 >= LEGEND_PACK_PITY) {
      const legendaryPool = adjustedPool.filter((e) => getCardDef(e.cardId).rarity === 'legendary');
      if (legendaryPool.length > 0) {
        cardIds[cardIds.length - 1] = rollWeightedCardId(legendaryPool, rng);
      }
      nextLegendPity = 0;
    } else if (hasLegendary) {
      nextLegendPity = 0;
    } else {
      nextLegendPity += 1;
    }
  }

  if (pack.guaranteedMinRarity) {
    const minRank = RARITY_RANK[pack.guaranteedMinRarity];
    const meetsMin = cardIds.some((id) => RARITY_RANK[getCardDef(id).rarity] >= minRank);
    if (!meetsMin) {
      const qualified = adjustedPool.filter(
        (e) => RARITY_RANK[getCardDef(e.cardId).rarity] >= minRank
      );
      if (qualified.length > 0) {
        cardIds[cardIds.length - 1] = rollWeightedCardId(qualified, rng);
        if (pack.hasLegendPity && getCardDef(cardIds[cardIds.length - 1]).rarity === 'legendary') {
          nextLegendPity = 0;
        }
      }
    }
  } else {
    // 基础包在多张时避免全法术
    const allSpells = cardIds.length > 1 && cardIds.every((id) => getCardDef(id).category === 'spell');
    if (allSpells) {
      const nonSpell = adjustedPool.filter((e) => getCardDef(e.cardId).category !== 'spell');
      if (nonSpell.length > 0) {
        cardIds[cardIds.length - 1] = rollWeightedCardId(nonSpell, rng);
      }
    }
  }

  // 卡包暴击专属槽：仅当已解锁武将大类（存在已解锁隐藏神将）时，按初始强度反比抽取隐藏神将（吕布 / 赵云 / 貂蝉）
  const unlockedSet = unlockedCardIds ? new Set(unlockedCardIds) : null;
  const eligibleSecrets = unlockedSet
    ? SECRET_CARDS.filter((sc) => unlockedSet.has(sc.id))
    : SECRET_CARDS;
  let nextCritsSinceSecret = pity.critsSinceSecret;
  const secretCardIds: string[] = [];
  if (isCrit && eligibleSecrets.length > 0) {
    const hitSecretPity = pity.critsSinceSecret + 1 >= SECRET_HERO_CRIT_PITY;
    const rolledSecret = hitSecretPity || rng() < pack.secretOnCritChance;
    if (rolledSecret) {
      const secretPool: PackPoolEntry[] = eligibleSecrets.map((sc) => ({
        cardId: sc.id,
        weight: 100000 / Math.pow(Math.max(10, getBaseCardPower(sc)), 1.2),
      }));
      const pickedSecretId = rollWeightedCardId(secretPool, rng);
      cardIds[cardIds.length - 1] = pickedSecretId;
      secretCardIds.push(pickedSecretId);
      nextCritsSinceSecret = 0;
    } else {
      nextCritsSinceSecret = pity.critsSinceSecret + 1;
    }
  }

  const effectiveFoilChance = Math.min(0.92, Math.max(0, pack.foilChance + bonusFoilChance));
  let cardsSinceFoil = pity.cardsSinceFoil;

  const cards: DrawnCard[] = cardIds.map((cardId) => {
    const def = getCardDef(cardId);
    const hitHardPity = cardsSinceFoil + 1 >= FOIL_HARD_PITY_CARDS;
    const isFoil = hitHardPity || rng() < effectiveFoilChance;
    cardsSinceFoil = isFoil ? 0 : cardsSinceFoil + 1;
    const startStar = def.stats?.isHero
      ? pack.tier === 'legend'
        ? 2
        : 1
      : pack.startingStar ?? 1;
    return {
      uid: createUid(),
      cardId,
      isFoil,
      isSecret: def.isSecret ? true : undefined,
      star: startStar,
    };
  });

  // 卡包暴击保底至少 1 张无双闪卡
  if (isCrit && !cards.some((c) => c.isFoil) && cards.length > 0) {
    cards[cards.length - 1].isFoil = true;
    cardsSinceFoil = 0;
  }

  return {
    cards,
    nextPity: {
      legendPacksSinceLegendary: nextLegendPity,
      cardsSinceFoil,
      packsSinceCrit: nextPacksSinceCrit,
      critsSinceSecret: nextCritsSinceSecret,
    },
    isCrit,
    hasSecret: secretCardIds.length > 0,
    secretCardIds,
  };
}
