import { describe, expect, it } from 'vitest';
import {
  BASE_CARDS_PER_PACK,
  FOIL_HARD_PITY_CARDS,
  LEGEND_PACK_PITY,
  MAX_CARDS_PER_PACK,
  PACK_CRIT_HARD_PITY,
  SECRET_HERO_CRIT_PITY,
} from '../../src/core/constants';
import { buildPowerWeightedPool, getBaseCardPower, openPack } from '../../src/core/pack';
import type { PityState, Rng } from '../../src/core/types';
import { getCardDef, SECRET_CARDS } from '../../src/data/cards';
import { getPackDef, PACKS } from '../../src/data/packs';

function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyPity(): PityState {
  return {
    legendPacksSinceLegendary: 0,
    cardsSinceFoil: 0,
    packsSinceCrit: 0,
    critsSinceSecret: 0,
  };
}

describe('Pack 1-card baseline, inverse base-power odds, pack crits (2-3 cards), and hidden heroes', () => {
  it('assigns strictly smaller drop weights to higher base-power units (independent of upgrades)', () => {
    expect(BASE_CARDS_PER_PACK).toBe(1);
    expect(MAX_CARDS_PER_PACK).toBe(3);

    for (const pack of PACKS) {
      const weighted = buildPowerWeightedPool(pack, 0);
      const sortedByPower = [...weighted].sort(
        (a, b) => getBaseCardPower(getCardDef(a.cardId)) - getBaseCardPower(getCardDef(b.cardId))
      );
      for (let i = 1; i < sortedByPower.length; i += 1) {
        const weaker = sortedByPower[i - 1];
        const stronger = sortedByPower[i];
        const pWeak = getBaseCardPower(getCardDef(weaker.cardId));
        const pStrong = getBaseCardPower(getCardDef(stronger.cardId));
        if (pStrong > pWeak) {
          expect(
            weaker.weight,
            `${pack.id}: ${weaker.cardId}(power=${pWeak}) should outweigh ${stronger.cardId}(power=${pStrong})`
          ).toBeGreaterThan(stronger.weight);
        }
      }
    }
  });

  it('opens exactly 1 card on non-crit, and 2-3 cards with foil guarantee & hidden hero rolls on crit', () => {
    const militiaPack = getPackDef('pack_militia');
    const rng = createSeededRng(2026);
    let pity = emptyPity();

    let nonCritCount = 0;
    let critCount = 0;
    let tripleCritCount = 0;
    let secretCount = 0;

    for (let i = 0; i < 400; i += 1) {
      const res = openPack(militiaPack, 1, pity, 0, 0, rng);
      pity = res.nextPity;
      if (!res.isCrit) {
        nonCritCount += 1;
        expect(res.cards).toHaveLength(1);
        expect(res.hasSecret).toBe(false);
      } else {
        critCount += 1;
        expect(res.cards.length).toBeGreaterThanOrEqual(2);
        expect(res.cards.length).toBeLessThanOrEqual(3);
        expect(res.cards.some((c) => c.isFoil)).toBe(true);
        if (res.cards.length === 3) tripleCritCount += 1;
        if (res.hasSecret) {
          secretCount += 1;
          const secretIds = SECRET_CARDS.map((c) => c.id);
          expect(res.cards.some((c) => c.isSecret && secretIds.includes(c.cardId))).toBe(true);
        }
      }
    }

    expect(nonCritCount).toBeGreaterThan(200);
    expect(critCount).toBeGreaterThanOrEqual(Math.floor(400 / PACK_CRIT_HARD_PITY));
    expect(tripleCritCount).toBeGreaterThan(0);
    expect(secretCount).toBeGreaterThanOrEqual(Math.floor(critCount / SECRET_HERO_CRIT_PITY));
  });

  it('enforces legend 2-pack legendary pity and foil hard pity', () => {
    const worstRng: Rng = () => 0.9999;
    const legendPack = getPackDef('pack_legend');
    let pity = emptyPity();

    for (let i = 0; i < LEGEND_PACK_PITY - 1; i += 1) {
      const res = openPack(legendPack, 1, pity, 0, 0, worstRng);
      pity = res.nextPity;
      expect(res.cards).toHaveLength(1);
    }

    const pityPack = openPack(legendPack, 1, pity, 0, 0, worstRng);
    expect(pityPack.cards.some((c) => getCardDef(c.cardId).rarity === 'legendary')).toBe(true);
    expect(pityPack.nextPity.legendPacksSinceLegendary).toBe(0);

    // 闪卡硬保底测试
    const militiaPack = getPackDef('pack_militia');
    let foilPity = emptyPity();
    let drawn = 0;
    let foils = 0;
    while (drawn < FOIL_HARD_PITY_CARDS) {
      const res = openPack(militiaPack, 1, foilPity, 0, 0, worstRng);
      foilPity = res.nextPity;
      drawn += res.cards.length;
      foils += res.cards.filter((c) => c.isFoil).length;
    }
    expect(foils).toBeGreaterThanOrEqual(1);
  });

  it('strictly draws only militia at start and blocks locked troops & heroes until unlocked', () => {
    const rng = createSeededRng(777);
    const militiaPack = getPackDef('pack_militia');
    const elitePack = getPackDef('pack_elite');
    const legendPack = getPackDef('pack_legend');

    // 1. 开局仅解锁乡勇（含高暴击率测试）：拆 150 包（含多次暴击）只能开出乡勇，绝不漏出其他兵种或任何武将/隐藏神将
    let pity = emptyPity();
    let crits = 0;
    for (let i = 0; i < 150; i += 1) {
      const res = openPack(militiaPack, 1, pity, 0, 0, rng, undefined, 0.25, ['militia']);
      pity = res.nextPity;
      if (res.isCrit) crits += 1;
      expect(res.hasSecret).toBe(false);
      for (const c of res.cards) {
        expect(c.cardId).toBe('militia');
      }
    }
    expect(crits).toBeGreaterThan(20);

    // 2. 即使强行拆高级包，未解锁该档位卡时也安全回退到已解锁卡池（仅乡勇），绝不报错或泄出锁卡
    const fallbackElite = openPack(elitePack, 1, emptyPity(), 0, 0, rng, undefined, 0, ['militia']);
    expect(fallbackElite.cards.every((c) => c.cardId === 'militia')).toBe(true);
    const fallbackLegend = openPack(legendPack, 1, emptyPity(), 0, 0, rng, undefined, 0, ['militia']);
    expect(fallbackLegend.cards.every((c) => c.cardId === 'militia')).toBe(true);

    // 3. 解锁「盾兵 + 远程」后可开出刀盾与连弩，但未解锁「武将池」时依然 0 武将
    const midUnlocked = ['militia', 'shield_guard', 'crossbowman'];
    const seenMid = new Set<string>();
    let pityMid = emptyPity();
    for (let i = 0; i < 120; i += 1) {
      const res = openPack(militiaPack, 1, pityMid, 0, 0, rng, undefined, 0.2, midUnlocked);
      pityMid = res.nextPity;
      expect(res.hasSecret).toBe(false);
      for (const c of res.cards) {
        expect(midUnlocked).toContain(c.cardId);
        seenMid.add(c.cardId);
      }
    }
    expect(seenMid.has('militia')).toBe(true);
    expect(seenMid.has('shield_guard')).toBe(true);
    expect(seenMid.has('crossbowman')).toBe(true);

    // 4. 开启「武将池」解锁隐藏神将后，暴击方可降临吕布/赵云/貂蝉；关羽/诸葛亮仍需各自解锁后才出现
    const heroPoolUnlocked = ['militia', 'lu_bu', 'zhao_yun', 'diao_chan'];
    let pityHero = emptyPity();
    let secretHits = 0;
    for (let i = 0; i < 120; i += 1) {
      const res = openPack(militiaPack, 1, pityHero, 0, 0, rng, undefined, 0.3, heroPoolUnlocked);
      pityHero = res.nextPity;
      if (res.hasSecret) secretHits += 1;
      for (const c of res.cards) {
        expect(heroPoolUnlocked).toContain(c.cardId);
      }
    }
    expect(secretHits).toBeGreaterThan(0);
  });
});
