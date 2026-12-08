import { getAscensionProfile } from '../data/ascension';
import { getCardDef } from '../data/cards';
import { getEnemyDef } from '../data/enemies';
import { getPackDef } from '../data/packs';
import { getRelicScaledStats } from '../data/relics';
import { getSkillDropDef } from '../data/skills';
import { getRelicLevel } from './meta';
import {
  FOIL_GOLD_BONUS,
  FOIL_SPELL_RADIUS_MULTIPLIER,
  FOIL_STAT_MULTIPLIER,
  GOLD_HUD_TARGET,
  KNOCKBACK_IMMUNE_DURATION,
  LAYOUT,
  MAX_BUILDINGS_ON_MAP,
  MAX_MAP_PACKS,
  MAX_NORMAL_SLOW_RATIO,
  MAX_RANGED_ATTACK_RANGE,
  MAX_SKILL_DROPS,
  MAX_SKILL_SLOW_RATIO,
  MAX_STAR_LEVEL,
  PACK_DROP_DURATION,
  PACK_HIT_RADIUS,
  PACK_TAPS_REQUIRED,
  SKILL_DROP_LIFETIME,
  SKILL_DROP_RADIUS,
  SLASH_COOLDOWN,
  SLASH_RADIUS,
  STAR_STAT_STEP,
  SUPPLY_TOWER_POS,
  TENT_PASSIVE_REGEN_PER_SEC,
  TENT_POS,
  TENT_RADIUS,
  TENT_REPAIR_SCROLL_RATIO,
} from './constants';
import type {
  DrawnCard,
  EnemyEntity,
  FactionSynergyState,
  GameEvent,
  GameState,
  MapPackEntity,
  MeleeAttackKind,
  Rng,
  SkillDropEntity,
  SkillDropId,
  UnitEntity,
} from './types';

/**
 * V2-C 实时阵营战旗羁绊计算：
 * - 蜀汉（3/6人）：全军攻速 +18% / +32%
 * - 群雄（3/6人）：全军暴击率 +12% / +22%，暴击伤害 +35% / +60%
 * - 魏/铁军（3/6人）：全军格挡减伤 +12% / +20%
 * - 佩戴传世宝物「传国玉玺」时，所有门槛 -1（最低 1/2 人）
 */
export function getActiveFactionSynergies(state: GameState): FactionSynergyState {
  let shuCount = 0;
  let qunCount = 0;
  let weiCount = 0;
  for (const u of state.units) {
    if (u.hp <= 0 || u.category !== 'unit') continue;
    const faction = getCardDef(u.cardId).faction;
    if (faction === 'shu') shuCount += 1;
    else if (faction === 'qun') qunCount += 1;
    else weiCount += 1;
  }
  const offset = state.save.equippedRelicIds.includes('relic_yuxi') ? 1 : 0;
  const t1 = Math.max(1, 3 - offset);
  const t2 = Math.max(2, 6 - offset);

  const shuTier: 0 | 1 | 2 = shuCount >= t2 ? 2 : shuCount >= t1 ? 1 : 0;
  const qunTier: 0 | 1 | 2 = qunCount >= t2 ? 2 : qunCount >= t1 ? 1 : 0;
  const weiTier: 0 | 1 | 2 = weiCount >= t2 ? 2 : weiCount >= t1 ? 1 : 0;

  return {
    shuCount,
    qunCount,
    weiCount,
    shuTier,
    qunTier,
    weiTier,
    shuHasteMult: shuTier === 2 ? 1.32 : shuTier === 1 ? 1.18 : 1,
    qunCritChance: qunTier === 2 ? 0.22 : qunTier === 1 ? 0.12 : 0,
    qunCritMultBonus: qunTier === 2 ? 0.6 : qunTier === 1 ? 0.35 : 0,
    weiBlockBonus: weiTier === 2 ? 0.2 : weiTier === 1 ? 0.12 : 0,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return distSq(px, py, x1, y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  return distSq(px, py, x1 + vx * t, y1 + vy * t);
}

export function allocId(state: GameState): number {
  const id = state.nextEntityId;
  state.nextEntityId += 1;
  return id;
}

function getCardSpecificMultipliers(
  state: GameState,
  cardId: string
): { hpMult: number; atkMult: number; hasteMult: number; rangeBonus: number } {
  const m = state.modifiers;
  const col = m.collectionStatMult ?? 1;
  const armyHp = m.armyHpMult ?? 1;
  switch (cardId) {
    case 'militia':
    case 'elite_shield':
      return { hpMult: m.militiaStatMult * col * armyHp, atkMult: m.militiaStatMult * col, hasteMult: 1, rangeBonus: 0 };
    case 'shield_guard':
    case 'xianzhen':
      return { hpMult: m.tankHpMult * col * armyHp, atkMult: (1 + (m.tankHpMult - 1) * 0.5) * col, hasteMult: 1, rangeBonus: 0 };
    case 'crossbowman':
    case 'white_horse':
      return {
        hpMult: col * armyHp,
        atkMult: (1 + (m.rangedHasteMult - 1) * 0.6) * col,
        hasteMult: m.rangedHasteMult,
        rangeBonus: m.rangedRangeBonus,
      };
    case 'guan_yu':
      return { hpMult: m.guanYuStatMult * col * armyHp, atkMult: m.guanYuStatMult * col, hasteMult: 1, rangeBonus: 0 };
    case 'zhuge_liang':
      return { hpMult: m.zhugeStatMult * col * armyHp, atkMult: m.zhugeStatMult * col, hasteMult: 1, rangeBonus: 0 };
    default:
      return { hpMult: col * armyHp, atkMult: col, hasteMult: 1, rangeBonus: 0 };
  }
}

export function getUnitStatMultiplier(
  star: number,
  isFoil: boolean,
  cardMult = 1,
  foilMultiplier = FOIL_STAT_MULTIPLIER
): number {
  const starMult = 1 + Math.max(0, star - 1) * STAR_STAT_STEP;
  const foilMult = isFoil ? foilMultiplier : 1;
  return starMult * foilMult * cardMult;
}

function pushAwayFromTent(x: number, y: number, minRadius: number): { x: number; y: number } {
  const dx = x - TENT_POS.x;
  const dy = y - TENT_POS.y;
  const d = Math.hypot(dx, dy);
  if (d >= minRadius) {
    return {
      x: clamp(x, LAYOUT.arenaLeft + 26, LAYOUT.arenaRight - 26),
      y: clamp(y, LAYOUT.arenaTop + 26, LAYOUT.arenaBottom - 26),
    };
  }
  const angle = d < 0.01 ? Math.PI / 4 : Math.atan2(dy, dx);
  return {
    x: clamp(TENT_POS.x + Math.cos(angle) * minRadius, LAYOUT.arenaLeft + 26, LAYOUT.arenaRight - 26),
    y: clamp(TENT_POS.y + Math.sin(angle) * minRadius, LAYOUT.arenaTop + 26, LAYOUT.arenaBottom - 26),
  };
}

function computeGuardHome(x: number, y: number, isRanged: boolean): { homeX: number; homeY: number } {
  const dx = x - TENT_POS.x;
  const dy = y - TENT_POS.y;
  const d = Math.hypot(dx, dy) || 1;
  const minR = isRanged ? 58 : 68;
  const maxR = isRanged ? 108 : 132;
  const clampedR = clamp(d, minR, maxR);
  return {
    homeX: clamp(TENT_POS.x + (dx / d) * clampedR, LAYOUT.arenaLeft + 34, LAYOUT.arenaRight - 34),
    homeY: clamp(TENT_POS.y + (dy / d) * clampedR, LAYOUT.arenaTop + 34, LAYOUT.arenaBottom - 34),
  };
}

const PACK_SAFE_TOP = LAYOUT.arenaTop + 114;
const SKILL_SAFE_TOP = LAYOUT.arenaTop + 106;

export function pickRandomPackPosition(
  state: GameState,
  rng: Rng,
  near?: { x: number; y: number; minDist: number; maxDist: number }
): { x: number; y: number } {
  const minX = LAYOUT.arenaLeft + 48;
  const maxX = LAYOUT.arenaRight - 48;
  const minY = PACK_SAFE_TOP;
  const maxY = LAYOUT.arenaBottom - 52;
  const minTentDist = TENT_RADIUS + 50;

  let bestPos: { x: number; y: number } = { x: TENT_POS.x + 110, y: TENT_POS.y };
  let bestClearance = -1;

  for (let attempt = 0; attempt < 26; attempt += 1) {
    let cx: number;
    let cy: number;
    if (near) {
      const angle = rng() * Math.PI * 2;
      const dist = near.minDist + rng() * (near.maxDist - near.minDist);
      cx = clamp(near.x + Math.cos(angle) * dist, minX, maxX);
      cy = clamp(near.y + Math.sin(angle) * dist, minY, maxY);
    } else {
      cx = minX + rng() * (maxX - minX);
      cy = minY + rng() * (maxY - minY);
    }

    if (Math.hypot(cx - TENT_POS.x, cy - TENT_POS.y) < minTentDist) continue;
    if (state.supplyTower.unlocked && Math.hypot(cx - SUPPLY_TOWER_POS.x, cy - SUPPLY_TOWER_POS.y) < 52) continue;
    if (state.arrowTowers.some((tower) => Math.hypot(cx - tower.x, cy - tower.y) < 50)) continue;

    let minPackDist = Infinity;
    for (const pack of state.mapPacks) {
      minPackDist = Math.min(minPackDist, Math.hypot(cx - pack.x, cy - pack.y));
    }
    let minBuildingDist = Infinity;
    for (const u of state.units) {
      if (u.category === 'building') {
        minBuildingDist = Math.min(minBuildingDist, Math.hypot(cx - u.x, cy - u.y));
      }
    }

    const clearance = Math.min(minPackDist, minBuildingDist + 16);
    if (clearance > bestClearance) {
      bestClearance = clearance;
      bestPos = { x: cx, y: cy };
    }
    if (minPackDist >= 62 && minBuildingDist >= 42) return { x: cx, y: cy };
  }

  return pushAwayFromTent(bestPos.x, bestPos.y, minTentDist);
}

export function spawnMapPack(
  state: GameState,
  packId: string,
  source: MapPackEntity['source'],
  rng: Rng,
  emit: (event: GameEvent) => void,
  overridePos?: { x: number; y: number },
  near?: { x: number; y: number; minDist: number; maxDist: number }
): MapPackEntity | null {
  if (state.mapPacks.length >= MAX_MAP_PACKS) return null;
  const def = getPackDef(packId);
  const rawPos = overridePos
    ? pushAwayFromTent(
        clamp(overridePos.x, LAYOUT.arenaLeft + 48, LAYOUT.arenaRight - 48),
        clamp(overridePos.y, PACK_SAFE_TOP, LAYOUT.arenaBottom - 52),
        TENT_RADIUS + 46
      )
    : pickRandomPackPosition(state, rng, near);
  const pos = {
    x: clamp(rawPos.x, LAYOUT.arenaLeft + 48, LAYOUT.arenaRight - 48),
    y: clamp(rawPos.y, PACK_SAFE_TOP, LAYOUT.arenaBottom - 52),
  };

  const baseTaps = def.baseTapsRequired ?? PACK_TAPS_REQUIRED;
  const tapsRequired = Math.max(1, baseTaps - (state.modifiers.packTapsReduction ?? 0));
  const entity: MapPackEntity = {
    id: allocId(state),
    packId: def.id,
    tier: def.tier,
    x: pos.x,
    y: pos.y,
    radius: PACK_HIT_RADIUS,
    dropProgress: source === 'starter' ? 0.5 : 0,
    taps: 0,
    tapsRequired,
    tearProgress: 0,
    shakeTimer: 0,
    age: 0,
    source,
  };
  state.mapPacks.push(entity);
  emit({
    type: 'pack_dropped',
    packId: def.id,
    tier: def.tier,
    x: entity.x,
    y: entity.y,
    source,
  });
  return entity;
}

function applyEnemyKnockback(enemy: EnemyEntity, dirX: number, dirY: number, distance: number): void {
  if (enemy.hp <= 0 || distance <= 0) return;
  if (enemy.isBoss || enemy.charging || enemy.knockbackImmuneTimer > 0) return;
  const d = Math.hypot(dirX, dirY) || 1;
  const kb = enemy.isElite ? distance * 0.5 : distance;
  enemy.x = clamp(enemy.x + (dirX / d) * kb, LAYOUT.arenaLeft + 14, LAYOUT.arenaRight - 14);
  enemy.y = clamp(enemy.y + (dirY / d) * kb, LAYOUT.arenaTop + 14, LAYOUT.arenaBottom - 14);
  enemy.knockbackImmuneTimer = KNOCKBACK_IMMUNE_DURATION;
}

function isUnitInPoison(state: GameState, unit: UnitEntity): boolean {
  for (const z of state.zones) {
    if (z.kind === 'poison' && distSq(unit.x, unit.y, z.x, z.y) <= (z.radius + unit.radius) ** 2) {
      return true;
    }
  }
  return false;
}

function healUnit(state: GameState, unit: UnitEntity, amount: number): void {
  if (unit.hp <= 0 || amount <= 0) return;
  const effective = isUnitInPoison(state, unit) ? Math.max(1, Math.round(amount * 0.2)) : Math.round(amount);
  unit.hp = Math.min(unit.maxHp, unit.hp + effective);
}

function findDensestFriendlyPoint(state: GameState, radius: number): { x: number; y: number } {
  const living = state.units.filter((u) => u.hp > 0 && u.category === 'unit');
  if (living.length === 0) return { x: TENT_POS.x, y: TENT_POS.y };
  const rSq = radius * radius;
  let best = living[0];
  let bestCount = -1;
  for (const cand of living) {
    let count = 0;
    for (const other of living) {
      if (distSq(cand.x, cand.y, other.x, other.y) <= rSq) count += 1;
    }
    if (count > bestCount) {
      bestCount = count;
      best = cand;
    }
  }
  return { x: best.x, y: best.y };
}

export function spawnEnemyFromEdge(
  state: GameState,
  enemyId: string,
  hpScale: number,
  atkScale: number,
  rng: Rng,
  overridePos?: { x: number; y: number },
  isSummon = false,
  goldOverride?: number,
  spawnEdges?: readonly ('top' | 'bottom' | 'left' | 'right')[]
): EnemyEntity {
  const def = getEnemyDef(enemyId);
  let x: number;
  let y: number;

  if (overridePos) {
    x = clamp(overridePos.x, LAYOUT.arenaLeft + 14, LAYOUT.arenaRight - 14);
    y = clamp(overridePos.y, LAYOUT.arenaTop + 14, LAYOUT.arenaBottom - 14);
  } else {
    const w = LAYOUT.arenaRight - LAYOUT.arenaLeft;
    const h = LAYOUT.arenaBottom - LAYOUT.arenaTop;
    const edges =
      spawnEdges && spawnEdges.length > 0
        ? spawnEdges
        : (['top', 'bottom', 'left', 'right'] as const);
    const edge = edges[Math.floor(rng() * edges.length)];
    if (edge === 'top') {
      x = LAYOUT.arenaLeft + 24 + rng() * (w - 48);
      y = LAYOUT.arenaTop + 12;
    } else if (edge === 'bottom') {
      x = LAYOUT.arenaLeft + 24 + rng() * (w - 48);
      y = LAYOUT.arenaBottom - 12;
    } else if (edge === 'left') {
      x = LAYOUT.arenaLeft + 12;
      y = LAYOUT.arenaTop + 24 + rng() * (h - 48);
    } else {
      x = LAYOUT.arenaRight - 12;
      y = LAYOUT.arenaTop + 24 + rng() * (h - 48);
    }
  }

  const maxHp = Math.round(def.maxHp * hpScale);
  const attack = Math.round(def.attack * atkScale);
  const asc = getAscensionProfile(state.ascensionTier);
  // V2：召唤小兵严格 0 金币；常规怪优先使用本波严格金币池分摊，杜绝单局滚雪球通胀
  const goldDrop = isSummon ? 0 : Math.max(1, Math.round(goldOverride ?? def.goldDrop));

  const entity: EnemyEntity = {
    id: allocId(state),
    enemyId: def.id,
    name: def.name,
    x,
    y,
    radius: def.radius,
    hp: maxHp,
    maxHp,
    attack,
    attackInterval: def.attackInterval,
    attackCooldown: 0.25,
    range: def.range,
    moveSpeed: Math.round(def.moveSpeed * asc.enemySpeedMult),
    goldDrop,
    isElite: Boolean(def.isElite),
    isBoss: Boolean(def.isBoss),
    slowRatio: 0,
    slowTimer: 0,
    burnDps: 0,
    burnTimer: 0,
    hitFlashTimer: 0,
    knockbackImmuneTimer: 0,
    isSummon,
    atkScale,
    stunTimer: 0,
    charging: Boolean(def.isCharger),
    chargeBreakHits: 0,
    bossChargeTimer: 0,
    bossParryHits: 0,
    bossShielded: false,
    bossSkillCycleTimer: def.isBoss ? Number((6.5 * asc.bossCdMult).toFixed(2)) : 0,
    bossLightningTimer: def.bossSkills ? Number((def.bossSkills.lightningInterval * 0.65 * asc.bossCdMult).toFixed(2)) : 0,
    bossSummonTimer: def.bossSkills ? Number((def.bossSkills.summonInterval * 0.75 * asc.bossCdMult).toFixed(2)) : 0,
  };
  state.enemies.push(entity);
  return entity;
}

export function createUnitEntity(
  state: GameState,
  cardId: string,
  isFoil: boolean,
  star: number,
  pos: { x: number; y: number }
): UnitEntity {
  const def = getCardDef(cardId);
  if (!def.stats || (def.category !== 'unit' && def.category !== 'building')) {
    throw new Error(`Card ${cardId} cannot spawn a board unit`);
  }

  const spec = getCardSpecificMultipliers(state, cardId);
  const hpMult = getUnitStatMultiplier(star, isFoil, spec.hpMult, state.modifiers.foilStatMultiplier);
  const atkMult = getUnitStatMultiplier(star, isFoil, spec.atkMult, state.modifiers.foilStatMultiplier);
  const maxHp = Math.round(def.stats.maxHp * hpMult);
  const attack = Math.round(def.stats.attack * atkMult);
  const safePos = pushAwayFromTent(pos.x, pos.y, TENT_RADIUS + (def.category === 'building' ? 28 : 22));
  const isRanged = def.role === 'ranged' || def.role === 'mage' || def.role === 'support';
  const guardHome =
    def.category === 'building'
      ? { homeX: safePos.x, homeY: safePos.y }
      : computeGuardHome(safePos.x, safePos.y, isRanged);

  const entity: UnitEntity = {
    id: allocId(state),
    cardId: def.id,
    name: def.name,
    faction: def.faction,
    rarity: def.rarity,
    category: def.category,
    role: def.role,
    isHero: Boolean(def.stats.isHero),
    isFoil,
    star,
    x: safePos.x,
    y: safePos.y,
    homeX: guardHome.homeX,
    homeY: guardHome.homeY,
    radius: def.stats.radius ?? 14,
    hp: maxHp,
    maxHp,
    attack,
    attackInterval: def.stats.attackInterval / spec.hasteMult,
    attackCooldown: 0.15,
    range: isRanged
      ? Math.min(MAX_RANGED_ATTACK_RANGE, def.stats.range + spec.rangeBonus)
      : def.stats.range + spec.rangeBonus,
    moveSpeed: def.stats.moveSpeed,
    kills: 0,
    hitCount: 0,
    skillTimer: def.stats.skillInterval ? def.stats.skillInterval * 0.45 : 0,
    miniSkillTimer: def.stats.miniSkillInterval ? def.stats.miniSkillInterval * 0.5 : 0,
    goldTimer: 0,
    airdropTimer: 0,
    hitFlashTimer: 0,
    promoted: false,
  };
  state.units.push(entity);
  return entity;
}

export function starUpUnit(
  state: GameState,
  unit: UnitEntity,
  incomingFoil: boolean,
  emit: (event: GameEvent) => void
): boolean {
  if (unit.star >= MAX_STAR_LEVEL) {
    unit.hp = unit.maxHp;
    if (incomingFoil) unit.isFoil = true;
    return false;
  }
  unit.star += 1;
  unit.isFoil = unit.isFoil || incomingFoil;
  const def = getCardDef(unit.cardId);
  const spec = getCardSpecificMultipliers(state, unit.cardId);
  const hpMult = getUnitStatMultiplier(unit.star, unit.isFoil, spec.hpMult, state.modifiers.foilStatMultiplier);
  const atkMult = getUnitStatMultiplier(unit.star, unit.isFoil, spec.atkMult, state.modifiers.foilStatMultiplier);
  unit.maxHp = Math.round((def.stats?.maxHp ?? unit.maxHp) * hpMult);
  unit.attack = Math.round((def.stats?.attack ?? unit.attack) * atkMult);
  unit.radius = Math.min(22, (def.stats?.radius ?? unit.radius) + (unit.star - 1) * 2);
  unit.hp = unit.maxHp;
  emit({
    type: 'unit_star_up',
    unitId: unit.id,
    x: unit.x,
    y: unit.y,
    name: unit.name,
    star: unit.star,
  });
  return true;
}

/**
 * V2 三军合练：场上满 3 名同名同星普通兵自动浓缩合成为高一星精锐，腾出 2 个人口槽位
 */
export function tryAutoMergeUnits(
  state: GameState,
  cardId: string,
  emit: (event: GameEvent) => void,
  rng: Rng = Math.random
): boolean {
  if (!state.modifiers.starMergeUnlocked) return false;
  const def = getCardDef(cardId);
  if (def.category !== 'unit' || def.stats?.isHero) return false;

  let mergedAny = false;
  for (let star = 1; star < state.modifiers.maxUnitStar; star += 1) {
    while (true) {
      const candidates = state.units.filter(
        (u) => u.hp > 0 && u.category === 'unit' && u.cardId === cardId && u.star === star
      );
      if (candidates.length < 3) break;
      const [keeper, sac1, sac2] = candidates;
      const inheritFoil = keeper.isFoil || sac1.isFoil || sac2.isFoil;
      state.units = state.units.filter((u) => u.id !== sac1.id && u.id !== sac2.id);
      starUpUnit(state, keeper, inheritFoil, emit);
      mergedAny = true;

      // V2-C 军策「先登夺旗」：每次触发 3合1 升星，对最多 5 名敌人降下天雷轰击
      if (state.activeDecreeIds.includes('dec_star_thunder') && state.enemies.length > 0) {
        const thunderDmg = Math.round(90 * state.modifiers.skillPowerMult);
        const targets = state.enemies
          .filter((e) => e.hp > 0)
          .sort((a, b) => distSq(a.x, a.y, TENT_POS.x, TENT_POS.y) - distSq(b.x, b.y, TENT_POS.x, TENT_POS.y))
          .slice(0, 5);
        for (const t of targets) {
          damageEnemy(state, t, thunderDmg, { isBurn: true, sourceUnit: keeper, sourceIsFoil: keeper.isFoil }, rng, emit);
          emit({ type: 'bagua_strike', x: t.x, y: t.y, radius: 42 });
        }
        emit({
          type: 'mini_skill',
          x: keeper.x,
          y: keeper.y,
          radius: 72,
          label: '⚡ 先登天雷!',
          color: '#7ef5ff',
        });
      }
    }
  }
  return mergedAny;
}

export function spawnGoldPickup(
  state: GameState,
  x: number,
  y: number,
  amount: number,
  isFoilBonus: boolean,
  rng: Rng
): void {
  if (amount <= 0) return;
  const angle = rng() * Math.PI * 2;
  const speed = 50 + rng() * 48;
  state.pickups.push({
    id: allocId(state),
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    amount,
    age: 0,
    isFoilBonus,
  });
}

export function findDensestEnemyPoint(state: GameState, radius: number): { x: number; y: number } | null {
  if (state.enemies.length === 0) return null;
  const rSq = radius * radius;
  let bestEnemy = state.enemies[0];
  let bestScore = -1;

  for (const candidate of state.enemies) {
    let score = 0;
    for (const other of state.enemies) {
      if (distSq(candidate.x, candidate.y, other.x, other.y) <= rSq) {
        score += other.isBoss ? 3 : other.isElite ? 2 : 1;
      }
    }
    const distToTent = Math.hypot(candidate.x - TENT_POS.x, candidate.y - TENT_POS.y);
    score += Math.max(0, (400 - distToTent) / 400);
    if (score > bestScore) {
      bestScore = score;
      bestEnemy = candidate;
    }
  }
  return { x: bestEnemy.x, y: bestEnemy.y };
}

export function castFireChain(
  state: GameState,
  targetX: number,
  targetY: number,
  isFoil: boolean,
  rng: Rng,
  emit: (event: GameEvent) => void
): void {
  const x = clamp(targetX, LAYOUT.arenaLeft + 20, LAYOUT.arenaRight - 20);
  const y = clamp(targetY, LAYOUT.arenaTop + 20, LAYOUT.arenaBottom - 20);
  const mult =
    (isFoil ? state.modifiers.foilStatMultiplier : 1) * state.modifiers.spellDamageMult;
  const radius = Math.round(
    (96 + state.modifiers.spellRadiusBonus) *
      (isFoil ? FOIL_SPELL_RADIUS_MULTIPLIER : 1)
  );
  const burstDamage = Math.round(85 * mult);
  const burnDps = Math.round(24 * mult);
  const burnDuration =
    4.5 +
    (state.save.equippedRelicIds.includes('relic_jiaowei')
      ? getRelicScaledStats(getRelicLevel(state.save, 'relic_jiaowei')).jiaoweiDurationBonus
      : 0);
  const knockback = 14;

  emit({ type: 'spell_fire', x, y, radius, isFoil });

  for (const enemy of [...state.enemies]) {
    if (enemy.hp <= 0) continue;
    const hitR = radius + enemy.radius;
    if (distSq(enemy.x, enemy.y, x, y) <= hitR * hitR) {
      damageEnemy(state, enemy, burstDamage, { isCrit: isFoil, isBurn: true, sourceIsFoil: isFoil }, rng, emit);
      if (enemy.hp > 0) {
        applyEnemyKnockback(enemy, enemy.x - TENT_POS.x, enemy.y - TENT_POS.y, knockback);
        enemy.burnDps = Math.max(enemy.burnDps, burnDps);
        enemy.burnTimer = Math.max(enemy.burnTimer, 1.8);
      }
    }
  }

  state.zones.push({
    id: allocId(state),
    kind: 'fire',
    x,
    y,
    radius,
    remaining: burnDuration,
    duration: burnDuration,
    tickTimer: 0.5,
    dps: burnDps,
    isFoil,
  });
}

export function spawnSkillDrop(
  state: GameState,
  x: number,
  y: number,
  source: SkillDropEntity['source'],
  rng: Rng,
  emit: (event: GameEvent) => void,
  forcedSkillId?: SkillDropId
): SkillDropEntity | null {
  if (state.skillDrops.length >= MAX_SKILL_DROPS) return null;
  let skillId: SkillDropId;
  if (forcedSkillId) {
    skillId = forcedSkillId;
  } else {
    const basePool: SkillDropId[] =
      state.modifiers.unlockedSkillIds && state.modifiers.unlockedSkillIds.length > 0
        ? [...state.modifiers.unlockedSkillIds]
        : ['thunder_chain'];
    // 仅当主城血量低于 92% 时，将「城防修缮」卷轴加入战场掉落池，满血绝不浪费掉落
    if (state.tentHp > 0 && state.tentHp < state.tentMaxHp * 0.92) {
      basePool.push('tent_repair');
    }
    const idx = Math.min(basePool.length - 1, Math.floor(rng() * basePool.length));
    skillId = basePool[idx];
  }
  const pos = pushAwayFromTent(
    clamp(x, LAYOUT.arenaLeft + 34, LAYOUT.arenaRight - 34),
    clamp(y, SKILL_SAFE_TOP, LAYOUT.arenaBottom - 44),
    TENT_RADIUS + 34
  );
  pos.y = clamp(pos.y, SKILL_SAFE_TOP, LAYOUT.arenaBottom - 44);
  const drop: SkillDropEntity = {
    id: allocId(state),
    skillId,
    x: pos.x,
    y: pos.y,
    radius: SKILL_DROP_RADIUS,
    remaining: SKILL_DROP_LIFETIME,
    duration: SKILL_DROP_LIFETIME,
    age: 0,
    source,
  };
  state.skillDrops.push(drop);
  emit({ type: 'skill_dropped', skillId, x: drop.x, y: drop.y, source });
  return drop;
}

export function activateSkillDrop(
  state: GameState,
  dropId: number,
  rng: Rng,
  emit: (event: GameEvent) => void
): SkillDropEntity | null {
  const idx = state.skillDrops.findIndex((d) => d.id === dropId);
  if (idx < 0) return null;
  const [drop] = state.skillDrops.splice(idx, 1);
  const def = getSkillDropDef(drop.skillId);

  if (drop.skillId === 'fire_storm') {
    const fireRadius = 96 + state.modifiers.spellRadiusBonus;
    const center = findDensestEnemyPoint(state, fireRadius) ?? { x: drop.x, y: drop.y };
    castFireChain(state, center.x, center.y, false, rng, emit);
    emit({
      type: 'skill_triggered',
      skillId: drop.skillId,
      x: center.x,
      y: center.y,
      radius: fireRadius,
      label: `🔥 ${def.name}!`,
      color: def.color,
    });
  } else if (drop.skillId === 'frost_nova') {
    const radius = 124 + state.modifiers.spellRadiusBonus;
    const center = findDensestEnemyPoint(state, radius) ?? { x: drop.x, y: drop.y };
    const dmg = Math.round(58 * state.modifiers.spellDamageMult);
    const slowDur = state.modifiers.spellRadiusBonus > 0 ? 3.5 : 2.5;
    for (const enemy of [...state.enemies]) {
      if (enemy.hp <= 0) continue;
      if (distSq(enemy.x, enemy.y, center.x, center.y) <= (radius + enemy.radius) ** 2) {
        enemy.slowRatio = Math.max(enemy.slowRatio, MAX_SKILL_SLOW_RATIO);
        enemy.slowTimer = Math.max(enemy.slowTimer, slowDur);
        if (state.modifiers.spellAfterburnSynergy) {
          enemy.burnDps = Math.max(enemy.burnDps, Math.round(22 * state.modifiers.spellDamageMult));
          enemy.burnTimer = Math.max(enemy.burnTimer, 3.0);
        }
        damageEnemy(state, enemy, dmg, { isCrit: false }, rng, emit);
      }
    }
    emit({ type: 'bagua_strike', x: center.x, y: center.y, radius });
    emit({
      type: 'skill_triggered',
      skillId: drop.skillId,
      x: center.x,
      y: center.y,
      radius,
      label: `❄️ ${def.name}!`,
      color: def.color,
    });
  } else if (drop.skillId === 'thunder_chain') {
    const strikes = 5 + state.modifiers.thunderExtraStrikes;
    const dmg = Math.round(95 * state.modifiers.skillPowerMult);
    const targets = state.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => {
        const scoreA = Math.hypot(a.x - TENT_POS.x, a.y - TENT_POS.y) - (a.isBoss ? 140 : a.isElite ? 65 : 0);
        const scoreB = Math.hypot(b.x - TENT_POS.x, b.y - TENT_POS.y) - (b.isBoss ? 140 : b.isElite ? 65 : 0);
        return scoreA - scoreB;
      })
      .slice(0, strikes);
    for (const target of targets) {
      damageEnemy(state, target, dmg, { isCrit: false }, rng, emit);
      emit({ type: 'bagua_strike', x: target.x, y: target.y, radius: 44 });
    }
    if (targets.length === 0) {
      emit({ type: 'bagua_strike', x: drop.x, y: drop.y, radius: 64 });
    }
    emit({
      type: 'skill_triggered',
      skillId: drop.skillId,
      x: drop.x,
      y: drop.y,
      radius: 90,
      label: `⚡ ${def.name}!`,
      color: def.color,
    });
  } else if (drop.skillId === 'war_drum') {
    const healRatio = state.modifiers.warDrumBoostSynergy ? 0.45 : 0.3;
    for (const ally of state.units) {
      if (ally.hp > 0) {
        ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * healRatio));
      }
    }
    state.armyFrenzyTimer = Math.max(state.armyFrenzyTimer, 6.0);
    emit({
      type: 'skill_triggered',
      skillId: drop.skillId,
      x: drop.x,
      y: drop.y,
      radius: 110,
      label: `🥁 ${def.name}!`,
      color: def.color,
    });
  } else if (drop.skillId === 'tent_repair') {
    const repairAmt = Math.max(10, Math.round(state.tentMaxHp * TENT_REPAIR_SCROLL_RATIO));
    state.tentHp = Math.min(state.tentMaxHp, state.tentHp + repairAmt);
    emit({
      type: 'skill_triggered',
      skillId: drop.skillId,
      x: TENT_POS.x,
      y: TENT_POS.y,
      radius: 96,
      label: `🛠️ 修城 +${repairAmt}!`,
      color: def.color,
    });
  }

  // V2-C/D 宝物「太平要术」：每次释放技能卷轴额外为主城修复生命（随精炼等级成长）
  if (state.save.equippedRelicIds.includes('relic_taiping') && state.tentHp < state.tentMaxHp) {
    const heal = getRelicScaledStats(getRelicLevel(state.save, 'relic_taiping')).taipingTentHeal;
    state.tentHp = Math.min(state.tentMaxHp, state.tentHp + heal);
  }

  // 「计策连携」：触发任意掉落技能后有 25% 概率原地再爆 1 枚随机技能卷轴
  if (
    drop.source !== 'chain' &&
    state.modifiers.skillChainDropChance > 0 &&
    rng() < state.modifiers.skillChainDropChance
  ) {
    spawnSkillDrop(state, drop.x + (rng() - 0.5) * 44, drop.y + (rng() - 0.5) * 44, 'chain', rng, emit);
  }

  return drop;
}

export function triggerPackBurst(
  state: GameState,
  x: number,
  y: number,
  _rng: Rng,
  emit: (event: GameEvent) => void
): void {
  // 拆包提速磁吸：瞬间磁吸全场打怪掉落金币（不凭空印金币）
  if (state.modifiers.packMagnetSynergy) {
    let sucked = 0;
    for (const coin of state.pickups) sucked += coin.amount;
    state.pickups = [];
    if (sucked > 0) {
      state.runGold += sucked;
      emit({ type: 'gold_gain', x, y: y - 16, amount: sucked, source: 'kill' });
    }
  }
}

export function spawnDrawnCardAt(
  state: GameState,
  card: DrawnCard,
  originX: number,
  originY: number,
  indexInPack: number,
  totalInPack: number,
  rng: Rng,
  emit: (event: GameEvent) => void
): void {
  const def = getCardDef(card.cardId);

  if (def.category === 'spell') {
    castFireChain(state, originX, originY, card.isFoil, rng, emit);
    emit({
      type: 'card_spawned',
      cardId: def.id,
      name: def.name,
      isFoil: card.isFoil,
      x: originX,
      y: originY,
      kind: 'spell',
    });
    return;
  }

  if (def.category === 'building') {
    const existingBuildings = state.units.filter((u) => u.category === 'building');
    const sameType = existingBuildings.filter((u) => u.cardId === def.id);
    const nearbySame = sameType.find((b) => Math.hypot(b.x - originX, b.y - originY) < 44);

    if (nearbySame || existingBuildings.length >= MAX_BUILDINGS_ON_MAP) {
      const target = nearbySame ?? [...sameType].sort((a, b) => a.star - b.star)[0];
      if (target && target.star < MAX_STAR_LEVEL) {
        starUpUnit(state, target, card.isFoil, emit);
        emit({
          type: 'card_spawned',
          cardId: def.id,
          name: def.name,
          isFoil: card.isFoil,
          x: target.x,
          y: target.y,
          kind: 'star_up',
          star: target.star,
        });
        return;
      }
      if (existingBuildings.length >= MAX_BUILDINGS_ON_MAP) {
        emit({
          type: 'card_spawned',
          cardId: def.id,
          name: def.name,
          isFoil: card.isFoil,
          isSecret: card.isSecret,
          x: originX,
          y: originY,
          kind: 'refund',
        });
        return;
      }
    }

    const offsetAngle = (indexInPack / Math.max(1, totalInPack)) * Math.PI * 2;
    const offsetDist = totalInPack > 1 ? 16 : 0;
    const building = createUnitEntity(state, def.id, card.isFoil, 1, {
      x: originX + Math.cos(offsetAngle) * offsetDist,
      y: originY + Math.sin(offsetAngle) * offsetDist,
    });
    emit({
      type: 'card_spawned',
      cardId: def.id,
      name: def.name,
      isFoil: card.isFoil,
      isSecret: card.isSecret,
      x: building.x,
      y: building.y,
      kind: 'building',
    });
    return;
  }

  if (def.stats?.isHero) {
    const existingHero = state.units.find((u) => u.cardId === def.id);
    if (existingHero) {
      const upgraded = starUpUnit(state, existingHero, card.isFoil, emit);
      if (!upgraded) {
        for (const ally of state.units) {
          if (ally.hp > 0) ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.2));
        }
      }
      emit({
        type: 'card_spawned',
        cardId: def.id,
        name: def.name,
        isFoil: card.isFoil,
        isSecret: card.isSecret,
        x: existingHero.x,
        y: existingHero.y,
        kind: 'star_up',
        star: existingHero.star,
      });
      return;
    }

    const heroInitStar = card.star ?? 1;
    const hero = createUnitEntity(state, def.id, card.isFoil, heroInitStar, { x: originX, y: originY });
    emit({
      type: 'card_spawned',
      cardId: def.id,
      name: def.name,
      isFoil: card.isFoil,
      isSecret: card.isSecret,
      x: hero.x,
      y: hero.y,
      kind: 'unit',
      star: hero.star,
    });
    return;
  }

  const initStar = card.star ?? 1;
  const activeUnitCount = state.units.filter((u) => u.category === 'unit').length;
  const canImmediateMerge =
    state.modifiers.starMergeUnlocked &&
    state.units.filter((u) => u.hp > 0 && u.category === 'unit' && u.cardId === def.id && u.star === initStar).length >= 2;
  if (activeUnitCount >= state.modifiers.maxFriendlyUnits && !canImmediateMerge) {
    // V2 满编兵魂增援：按星级提供 +20%/+35%/+50% 永久强化并回满血
    const livingUnits = state.units.filter((u) => u.hp > 0 && u.category === 'unit');
    const sameType = livingUnits.filter((u) => u.cardId === def.id);
    const pool = sameType.length > 0 ? sameType : livingUnits;
    const recipient = [...pool].sort((a, b) => a.star - b.star || a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (recipient) {
      const boostPct = initStar >= 3 ? 50 : initStar === 2 ? 35 : 20;
      const mult = 1 + boostPct / 100;
      recipient.maxHp = Math.round(recipient.maxHp * mult);
      recipient.attack = Math.round(recipient.attack * mult);
      recipient.hp = recipient.maxHp;
      if (card.isFoil) recipient.isFoil = true;
      emit({
        type: 'mini_skill',
        x: recipient.x,
        y: recipient.y,
        radius: 42,
        label: `兵魂增援 +${boostPct}%!`,
        color: '#ffe066',
      });
      emit({
        type: 'card_spawned',
        cardId: def.id,
        name: recipient.name,
        isFoil: card.isFoil,
        isSecret: card.isSecret,
        x: recipient.x,
        y: recipient.y,
        kind: 'star_up',
        star: recipient.star,
      });
    } else {
      emit({
        type: 'card_spawned',
        cardId: def.id,
        name: def.name,
        isFoil: card.isFoil,
        isSecret: card.isSecret,
        x: originX,
        y: originY,
        kind: 'refund',
      });
    }
    return;
  }

  const angle = (indexInPack / Math.max(1, totalInPack)) * Math.PI * 2 + rng() * 0.4;
  const scatter = totalInPack > 1 ? 14 + rng() * 8 : 0;
  const unit = createUnitEntity(state, def.id, card.isFoil, initStar, {
    x: originX + Math.cos(angle) * scatter,
    y: originY + Math.sin(angle) * scatter,
  });
  emit({
    type: 'card_spawned',
    cardId: def.id,
    name: def.name,
    isFoil: card.isFoil,
    x: unit.x,
    y: unit.y,
    kind: 'unit',
    star: unit.star,
  });
  tryAutoMergeUnits(state, def.id, emit);
}

export function applySlashSegment(
  state: GameState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: Rng,
  emit: (event: GameEvent) => void
): number {
  if (state.phase !== 'playing' || state.slashCooldown > 0) return 0;

  const hasBladeMaster = state.activeDecreeIds.includes('dec_blade_master');
  const hasQinggang = state.save.equippedRelicIds.includes('relic_qinggang');
  state.slashCooldown = SLASH_COOLDOWN * (hasBladeMaster ? 0.7 : 1);
  let hits = 0;
  const slashR = SLASH_RADIUS + state.modifiers.slashRadiusBonus;
  const hitEnemies: EnemyEntity[] = [];
  const baseSlashDmg = Math.round(state.modifiers.slashDamage * (hasBladeMaster ? 2.0 : 1));

    for (const enemy of [...state.enemies]) {
      if (enemy.hp <= 0) continue;
      if (pointToSegmentDistSq(enemy.x, enemy.y, x1, y1, x2, y2) <= (slashR + enemy.radius) ** 2) {
        hits += 1;
        hitEnemies.push(enemy);
        const isCrit = state.modifiers.slashCritGoldSynergy && rng() < 0.25;
        const dmg = isCrit ? baseSlashDmg * 2 : baseSlashDmg;
        damageEnemy(state, enemy, dmg, { isCrit, ignorePhysResist: hasQinggang }, rng, emit);

        // V2-B：吕布赤兔冲锋读条期间，玩家快速连砍 4 刀触发「辕门破招！」打断并眩晕 2.8s
        if (enemy.hp > 0 && enemy.bossChargeTimer > 0) {
          enemy.bossParryHits += 1;
          if (enemy.bossParryHits >= 4) {
            enemy.bossChargeTimer = 0;
            enemy.bossParryHits = 0;
            enemy.stunTimer = Math.max(enemy.stunTimer, 2.8);
            damageEnemy(state, enemy, Math.round(enemy.maxHp * 0.08), { isCrit: true, isBurn: true }, rng, emit);
            emit({
              type: 'mini_skill',
              x: enemy.x,
              y: enemy.y,
              radius: 95,
              label: '⚔️ 辕门破招!',
              color: '#ffe066',
            });
          }
        }
        // V2-B：连砍 3 刀可强行破除西凉铁骑冲锋霸体
        if (enemy.hp > 0 && enemy.charging) {
          enemy.chargeBreakHits += 1;
          if (enemy.chargeBreakHits >= 3) {
            enemy.charging = false;
            enemy.stunTimer = Math.max(enemy.stunTimer, 1.2);
            emit({
              type: 'mini_skill',
              x: enemy.x,
              y: enemy.y,
              radius: 48,
              label: '破马!',
              color: '#7ef5ff',
            });
          }
        }
      }
    }

  // 雷霆剑气 + 满级联动引爆灼烧/减速双倍雷爆
  if (hitEnemies.length > 0 && state.modifiers.slashChainCount > 0) {
    const anchor = hitEnemies[0];
    const baseChainDmg = Math.max(5, Math.round(state.modifiers.slashDamage * 0.72));
    const nearby = state.enemies
      .filter((e) => e.hp > 0 && e.id !== anchor.id && distSq(e.x, e.y, anchor.x, anchor.y) <= 175 * 175)
      .sort((a, b) => distSq(a.x, a.y, anchor.x, anchor.y) - distSq(b.x, b.y, anchor.x, anchor.y))
      .slice(0, state.modifiers.slashChainCount);
    for (const target of nearby) {
      const detonate = state.modifiers.slashDetonateSynergy && (target.burnTimer > 0 || target.slowTimer > 0);
      const finalChainDmg = detonate ? Math.round(baseChainDmg * 2.2) : baseChainDmg;
      damageEnemy(state, target, finalChainDmg, { isCrit: detonate }, rng, emit);
      emit({ type: 'bagua_strike', x: target.x, y: target.y, radius: detonate ? 48 : 30 });
    }
  }

  emit({ type: 'slash', x1, y1, x2, y2, hits });
  return hits;
}

function tryPromoteUnit(
  state: GameState,
  unit: UnitEntity,
  rng: Rng,
  emit: (event: GameEvent) => void
): void {
  const def = getCardDef(unit.cardId);
  const basePromoteKills = def.stats?.promoteKills;
  const promoteTo = def.stats?.promoteToCardId;
  if (!basePromoteKills || !promoteTo || unit.promoted) return;
  const requiredKills = Math.min(basePromoteKills, state.modifiers.militiaPromoteKills);
  if (unit.kills < requiredKills) return;

  const targetDef = getCardDef(promoteTo);
  if (!targetDef.stats) return;

  const spec = getCardSpecificMultipliers(state, promoteTo);
  const mult = getUnitStatMultiplier(unit.star, unit.isFoil, spec.hpMult, state.modifiers.foilStatMultiplier);
  unit.cardId = targetDef.id;
  unit.name = targetDef.name;
  unit.rarity = targetDef.rarity;
  unit.radius = targetDef.stats.radius ?? unit.radius;
  unit.maxHp = Math.round(targetDef.stats.maxHp * mult);
  unit.hp = unit.maxHp;
  unit.attack = Math.round(targetDef.stats.attack * mult);
  unit.attackInterval = targetDef.stats.attackInterval;
  unit.range = targetDef.stats.range;
  unit.moveSpeed = targetDef.stats.moveSpeed;
  unit.promoted = true;

  emit({ type: 'unit_promoted', unitId: unit.id, x: unit.x, y: unit.y, toName: targetDef.name });

  // 乡勇精练满级联动：晋升时原地额外召唤 1 名刀盾兵！
  if (
    state.modifiers.militiaPromoteSummonSynergy &&
    state.units.filter((u) => u.category === 'unit').length < state.modifiers.maxFriendlyUnits
  ) {
    const a = rng() * Math.PI * 2;
    createUnitEntity(state, 'shield_guard', unit.isFoil, 1, {
      x: unit.x + Math.cos(a) * 24,
      y: unit.y + Math.sin(a) * 24,
    });
  }
}

export function damageEnemy(
  state: GameState,
  enemy: EnemyEntity,
  amount: number,
  opts: {
    isCrit?: boolean;
    isBurn?: boolean;
    ignorePhysResist?: boolean;
    sourceUnit?: UnitEntity;
    sourceUnitId?: number;
    sourceIsFoil?: boolean;
  },
  rng: Rng,
  emit: (event: GameEvent) => void
): boolean {
  if (enemy.hp <= 0) return false;
  const def = getEnemyDef(enemy.enemyId);
  let scaled = amount;
  // V2-B：张角护法金钟罩（减伤 55%）
  if (enemy.bossShielded) {
    scaled *= 0.45;
  }
  // V2-B：南蛮藤甲重卫 & 董卓重甲（物理高减伤，火焰/雷电法伤易伤 220%；青釭宝剑无视物抗）
  if (opts.isBurn) {
    if (def.elemWeakMult) scaled *= def.elemWeakMult;
  } else if (def.physResistRatio && !opts.isCrit && !opts.ignorePhysResist) {
    scaled *= 1 - def.physResistRatio;
  }
  const finalDmg = Math.max(1, Math.round(scaled));
  enemy.hp -= finalDmg;
  enemy.hitFlashTimer = 0.09;

  // V2-C 军策「火借风势」：全体友军普攻/技能附带持续灼烧（18伤/秒）
  if (
    enemy.hp > 0 &&
    !opts.isBurn &&
    (opts.sourceUnit || opts.sourceUnitId !== undefined) &&
    state.activeDecreeIds.includes('dec_fire_arrows')
  ) {
    enemy.burnDps = Math.max(enemy.burnDps, 18);
    enemy.burnTimer = Math.max(enemy.burnTimer, 2.5);
  }

  emit({
    type: 'damage',
    x: enemy.x,
    y: enemy.y - enemy.radius,
    amount: finalDmg,
    isCrit: Boolean(opts.isCrit),
    isBurn: Boolean(opts.isBurn),
  });

  if (enemy.hp <= 0) {
    enemy.hp = 0;
    state.kills += 1;
    state.wave.killedInWave += 1;

    // V2-B：黑山火药死士死亡原地自爆（惩罚近战扎堆）
    if (def.explodeRadius && def.explodeDamage) {
      const boomDmg = Math.round(def.explodeDamage * enemy.atkScale);
      emit({ type: 'spell_fire', x: enemy.x, y: enemy.y, radius: def.explodeRadius, isFoil: false });
      for (const ally of [...state.units]) {
        if (ally.hp <= 0) continue;
        if (distSq(ally.x, ally.y, enemy.x, enemy.y) <= (def.explodeRadius + ally.radius) ** 2) {
          damageUnit(state, ally, boomDmg, rng, emit);
        }
      }
      if (distSq(TENT_POS.x, TENT_POS.y, enemy.x, enemy.y) <= (def.explodeRadius + TENT_RADIUS) ** 2) {
        damageTent(state, Math.round(boomDmg * 0.7), emit, rng);
      }
    }

    const killer =
      opts.sourceUnit ??
      (opts.sourceUnitId !== undefined
        ? state.units.find((u) => u.id === opts.sourceUnitId)
        : undefined);
    const killerFoil = Boolean(opts.sourceIsFoil ?? killer?.isFoil);
    if (!enemy.isSummon && enemy.goldDrop > 0) {
      const rawGold = enemy.goldDrop + (killerFoil ? FOIL_GOLD_BONUS : 0);
      const plunderMult = state.activeDecreeIds.includes('dec_gold_plunder') ? 1.2 : 1;
      const ascGoldMult = getAscensionProfile(state.ascensionTier).goldBonusMult;
      const goldAmount = Math.max(
        1,
        Math.round(rawGold * state.modifiers.goldMultiplier * plunderMult * ascGoldMult)
      );
      spawnGoldPickup(state, enemy.x, enemy.y, goldAmount, killerFoil || enemy.isBoss, rng);
    }

    if (enemy.isBoss) {
      state.bossesKilled += 1;
      const unlocked = state.modifiers.unlockedPackIds;
      if (unlocked.includes('pack_legend')) {
        spawnMapPack(state, 'pack_legend', 'boss', rng, emit, { x: enemy.x, y: enemy.y });
      } else if (unlocked.includes('pack_elite')) {
        spawnMapPack(state, 'pack_elite', 'boss', rng, emit, { x: enemy.x, y: enemy.y });
      } else {
        spawnMapPack(state, 'pack_militia', 'boss', rng, emit, { x: enemy.x - 16, y: enemy.y });
        spawnMapPack(state, 'pack_militia', 'boss', rng, emit, { x: enemy.x + 16, y: enemy.y });
      }
      // 击杀大 Boss：60% 掉落第 1 枚技能卷轴，命中后再有 30% 追加第 2 枚
      if (rng() < 0.6) {
        spawnSkillDrop(state, enemy.x - 18, enemy.y + 18, 'boss', rng, emit);
        if (rng() < 0.3) {
          spawnSkillDrop(state, enemy.x + 22, enemy.y - 14, 'boss', rng, emit);
        }
      }
    } else {
      // 打怪小概率掉落技能卷轴（普通小怪 2%，精英 10% + 技能树/宝物/军策加成）
      const decreeScrollBonus = state.activeDecreeIds.includes('dec_scroll_master') ? 0.15 : 0;
      const totalScrollBonus = state.modifiers.skillDropBonusChance + decreeScrollBonus;
      const baseDropChance = enemy.isElite
        ? 0.1 + totalScrollBonus * 0.6
        : 0.02 + totalScrollBonus * 0.35;
      if (rng() < baseDropChance) {
        spawnSkillDrop(state, enemy.x, enemy.y, 'kill', rng, emit);
      }
    }

    if (killer && killer.hp > 0) {
      killer.kills += 1;
      // 武圣振军：关羽斩杀触发周围友军小幅回血 5%
      if (killer.cardId === 'guan_yu' && state.modifiers.guanYuKillFrenzySynergy) {
        for (const ally of state.units) {
          if (ally.hp > 0 && ally.category === 'unit' && distSq(ally.x, ally.y, killer.x, killer.y) <= 130 * 130) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.05));
          }
        }
      }
      tryPromoteUnit(state, killer, rng, emit);
    }
    return true;
  }

  return false;
}

function handleUnitDeath(
  state: GameState,
  unit: UnitEntity,
  rng: Rng,
  emit: (event: GameEvent) => void
): void {
  // V2-C 军策「死士悲歌」：每阵亡 1 名友军，全军永久叠加 +6% 攻击力（上限 15 层 = +90%）
  if (unit.category === 'unit' && state.activeDecreeIds.includes('dec_martyr_wrath')) {
    state.martyrStacks = Math.min(15, state.martyrStacks + 1);
  }

  // 1. 忠魂自爆 + 满级联动留灼烧火域
  if (state.modifiers.deathExplodeRatio > 0) {
    const boomDmg = Math.max(12, Math.round(unit.maxHp * state.modifiers.deathExplodeRatio));
    const boomR = 86;
    emit({ type: 'spell_fire', x: unit.x, y: unit.y, radius: boomR, isFoil: unit.isFoil });
    for (const enemy of [...state.enemies]) {
      if (enemy.hp <= 0) continue;
      if (distSq(enemy.x, enemy.y, unit.x, unit.y) <= (boomR + enemy.radius) ** 2) {
        damageEnemy(state, enemy, boomDmg, { isBurn: true, sourceIsFoil: unit.isFoil }, rng, emit);
      }
    }
    if (state.modifiers.deathExplodeBurnSynergy) {
      state.zones.push({
        id: allocId(state),
        kind: 'fire',
        x: unit.x,
        y: unit.y,
        radius: 72,
        remaining: 2.5,
        duration: 2.5,
        tickTimer: 0.5,
        dps: Math.round(24 * state.modifiers.spellDamageMult),
        isFoil: unit.isFoil,
      });
    }
  }

  // 2. 战死援护：治疗周围友军 + 自爆掉包（不凭空印金币）
  if (state.modifiers.deathHealAllyRatio > 0) {
    for (const ally of state.units) {
      if (ally.hp > 0 && ally.id !== unit.id && distSq(ally.x, ally.y, unit.x, unit.y) <= 115 * 115) {
        ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * state.modifiers.deathHealAllyRatio));
      }
    }
  }

  if (state.modifiers.deathDropPackSynergy && unit.category === 'unit' && rng() < 0.12) {
    spawnMapPack(state, 'pack_militia', 'airdrop', rng, emit, { x: unit.x, y: unit.y });
  }
}

export function damageUnit(
  state: GameState,
  unit: UnitEntity,
  rawDamage: number,
  rng: Rng,
  emit: (event: GameEvent) => void
): void {
  if (unit.hp <= 0) return;
  const def = getCardDef(unit.cardId);
  const isTank =
    unit.cardId === 'shield_guard' ||
    unit.cardId === 'xianzhen' ||
    unit.cardId === 'elite_shield';
  const synergies = getActiveFactionSynergies(state);
  const phalanxBonus = state.activeDecreeIds.includes('dec_iron_phalanx') ? 0.2 : 0;
  const blockRatio = Math.min(
    0.75,
    (def.stats?.blockRatio ?? 0) +
      (isTank ? state.modifiers.tankBlockBonus : 0) +
      synergies.weiBlockBonus +
      phalanxBonus
  );
  const finalDmg = Math.max(1, Math.round(rawDamage * (1 - blockRatio)));

  unit.hp -= finalDmg;
  unit.hitFlashTimer = 0.09;

  emit({
    type: 'damage',
    x: unit.x,
    y: unit.y - unit.radius,
    amount: finalDmg,
    isCrit: false,
    isFriendlyTarget: true,
  });

  // 陷阵营反伤 + 反伤范围与反伤回血
  const baseThorns = def.stats?.thornsRatio ?? 0;
  const thornsRatio = baseThorns > 0 ? baseThorns + state.modifiers.tankThornsBonus : 0;
  const baseThornsRadius = def.stats?.thornsRadius ?? 0;
  const thornsRadius =
    baseThornsRadius > 0 ? baseThornsRadius + state.modifiers.tankThornsRadiusBonus : 0;
  if (thornsRatio > 0 && thornsRadius > 0) {
    const thornsDmg = Math.max(3, Math.round(rawDamage * thornsRatio));
    let reflected = false;
    for (const enemy of [...state.enemies]) {
      if (enemy.hp <= 0) continue;
      if (distSq(unit.x, unit.y, enemy.x, enemy.y) <= (thornsRadius + enemy.radius) ** 2) {
        reflected = true;
        damageEnemy(state, enemy, thornsDmg, { sourceUnit: unit, sourceIsFoil: unit.isFoil }, rng, emit);
      }
    }
    if (reflected) {
      emit({ type: 'thorns', x: unit.x, y: unit.y, radius: thornsRadius });
      if (state.modifiers.tankThornsHealSynergy) {
        for (const ally of state.units) {
          if (ally.hp > 0 && distSq(ally.x, ally.y, unit.x, unit.y) <= 95 * 95) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.04));
          }
        }
      }
    }
  }

  if (unit.hp <= 0) {
    unit.hp = 0;
    handleUnitDeath(state, unit, rng, emit);
  }
}

export function damageTent(
  state: GameState,
  amount: number,
  emit: (event: GameEvent) => void,
  _rng: Rng = Math.random
): void {
  if (state.tentHp <= 0) return;
  const reduced = amount * (1 - state.modifiers.tentArmorRatio);
  const dmg = Math.max(1, Math.round(reduced));
  state.tentHp = Math.max(0, state.tentHp - dmg);
  state.tentHitFlash = 0.16;
  emit({ type: 'tent_hit', damage: dmg, hp: state.tentHp, maxHp: state.tentMaxHp });
}

/** 全图主动寻敌出击（不再用窄拴绳卡死，同时保留主帐遇险紧急回援权重） */
const BASE_ALERT_RADIUS = 165;
const ASSASSIN_SORTIE_RADIUS = 640;

/**
 * 动态 360° 主动前压布阵：
 * - 发现来袭波次时，面对敌军方向的前排主动前压至中场迎敌线（~155px），不再死守城墙边发呆；
 * - 侧后翼仍留人警戒防偷袭；远程/法师前压至 ~108px 尽早倾泻火力；
 * - 辅助奶妈（貂蝉）主动跟进至激战/受伤前排身后护航。
 */
function updateDynamicFormationHomes(state: GameState): void {
  const living = state.units.filter((u) => u.hp > 0 && u.category === 'unit');
  if (living.length === 0) return;

  const frontline = living
    .filter((u) => u.role !== 'ranged' && u.role !== 'mage' && u.role !== 'support')
    .sort((a, b) => a.id - b.id);
  const backline = living
    .filter((u) => u.role === 'ranged' || u.role === 'mage')
    .sort((a, b) => a.id - b.id);
  const supports = living.filter((u) => u.role === 'support').sort((a, b) => a.id - b.id);

  // 扫描全场敌军来袭主方向（覆盖至 440px，敌人刚露头就主动推阵迎敌）
  let threatX = 0;
  let threatY = 0;
  let threatWeight = 0;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - TENT_POS.x;
    const dy = enemy.y - TENT_POS.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d <= 450) {
      const w = (470 - d) * (enemy.isBoss ? 2.4 : enemy.isElite ? 1.5 : 1);
      threatX += (dx / d) * w;
      threatY += (dy / d) * w;
      threatWeight += w;
    }
  }
  const hasThreatDir = threatWeight > 0 && Math.hypot(threatX, threatY) > 1;
  const threatAngle = hasThreatDir ? Math.atan2(threatY, threatX) : -Math.PI / 2;

  frontline.forEach((unit, idx) => {
    const baseAngle = threatAngle + (idx / Math.max(1, frontline.length)) * Math.PI * 2;
    const facingThreat = hasThreatDir ? Math.max(0, Math.cos(baseAngle - threatAngle)) : 0;
    const baseR = unit.cardId === 'shield_guard' || unit.cardId === 'xianzhen' ? 92 : 102;
    const ringR = baseR + facingThreat * 20;
    unit.homeX = clamp(
      TENT_POS.x + Math.cos(baseAngle) * ringR,
      LAYOUT.arenaLeft + 34,
      LAYOUT.arenaRight - 34
    );
    unit.homeY = clamp(
      TENT_POS.y + Math.sin(baseAngle) * ringR,
      LAYOUT.arenaTop + 34,
      LAYOUT.arenaBottom - 34
    );
  });

  backline.forEach((unit, idx) => {
    const baseAngle =
      threatAngle + Math.PI / Math.max(2, backline.length) + (idx / Math.max(1, backline.length)) * Math.PI * 2;
    const facingThreat = hasThreatDir ? Math.max(0, Math.cos(baseAngle - threatAngle)) : 0;
    const ringR = 64 + facingThreat * 16;
    unit.homeX = clamp(
      TENT_POS.x + Math.cos(baseAngle) * ringR,
      LAYOUT.arenaLeft + 34,
      LAYOUT.arenaRight - 34
    );
    unit.homeY = clamp(
      TENT_POS.y + Math.sin(baseAngle) * ringR,
      LAYOUT.arenaTop + 34,
      LAYOUT.arenaBottom - 34
    );
  });

  if (supports.length > 0) {
    // 辅助（貂蝉）主动跟随受伤或激战中的前排方位，保持安全距离但积极支援中场
    const injured = living.filter((u) => u.role !== 'support' && u.hp < u.maxHp);
    const anchors = injured.length > 0 ? injured : frontline;
    let cx = TENT_POS.x;
    let cy = TENT_POS.y - 84;
    if (anchors.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const a of anchors) {
        sx += a.x;
        sy += a.y;
      }
      const dx = sx / anchors.length - TENT_POS.x;
      const dy = sy / anchors.length - TENT_POS.y;
      const d = Math.hypot(dx, dy) || 1;
      const followR = clamp(d * 0.72, 74, 122);
      cx = TENT_POS.x + (dx / d) * followR;
      cy = TENT_POS.y + (dy / d) * followR;
    }
    supports.forEach((unit, idx) => {
      const offsetA = (idx * Math.PI) / 3;
      unit.homeX = clamp(cx + Math.cos(offsetA) * 14, LAYOUT.arenaLeft + 34, LAYOUT.arenaRight - 34);
      unit.homeY = clamp(cy + Math.sin(offsetA) * 14, LAYOUT.arenaTop + 34, LAYOUT.arenaBottom - 34);
    });
  }
}

/**
 * 智能主动迎敌 + 城危回援协同寻敌：
 * 1) 城安主动出击：主城内圈安全时，前排主动前出至 315px、刺客至 355px、远程前压至 200px 提前接战清怪，不缩城墙边发呆；
 * 2) 城危优先回防：任意敌军突入主城 155px 警戒圈或攻城时获得最高紧急拦截权重（-160 / -230），立即回援截杀；
 * 3) 近战反扎堆负载均衡 + 残血补刀 + 职业差异化集火 + 锁定滞回防抖。
 */
function findUnitTarget(
  state: GameState,
  unit: UnitEntity,
  engagedCounts: Map<number, number>
): EnemyEntity | null {
  const isRanged = unit.role === 'ranged' || unit.role === 'mage' || unit.role === 'support';
  const isAssassin = unit.role === 'cavalry';
  const isTank =
    unit.cardId === 'shield_guard' || unit.cardId === 'xianzhen' || unit.cardId === 'elite_shield';
  const wantsExecute =
    unit.cardId === 'militia' || unit.cardId === 'guan_yu' || unit.cardId === 'lu_bu';

  let best: EnemyEntity | null = null;
  let bestScore = Infinity;

  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    const d = Math.hypot(enemy.x - unit.x, enemy.y - unit.y);
    const distToTent = Math.hypot(enemy.x - TENT_POS.x, enemy.y - TENT_POS.y);

    const attackingTent = distToTent <= TENT_RADIUS + enemy.range + enemy.radius + 24;
    const engaged = engagedCounts.get(enemy.id) ?? 0;
    const urgentBaseBonus = attackingTent ? -230 : distToTent <= BASE_ALERT_RADIUS ? -155 : 0;
    const stickyBonus = unit.targetEnemyId === enemy.id ? -18 : 0;
    const executeBonus =
      enemy.hp <= unit.attack * (wantsExecute ? 2.2 : 1.35)
        ? wantsExecute
          ? -78
          : -34
        : 0;

    let score: number;
    if (isRanged) {
      const inShootRangeBonus = d <= unit.range + enemy.radius ? -42 : 24;
      let roleBonus = 0;
      if (unit.role === 'ranged') {
        if (enemy.range > 70) roleBonus -= 46; // 远程优先点杀敌方弓手/术士
      } else if (unit.role === 'mage') {
        let neighbors = 0;
        for (const other of state.enemies) {
          if (other.hp > 0 && other.id !== enemy.id && distSq(other.x, other.y, enemy.x, enemy.y) <= 72 * 72) {
            neighbors += 1;
          }
        }
        roleBonus -= Math.min(4, neighbors) * 18 + (enemy.isBoss ? 35 : 0);
      } else if (unit.role === 'support') {
        if (enemy.slowTimer <= 0) roleBonus -= 32;
      }
      score = distToTent * 1.05 + d * 0.38 + urgentBaseBonus + inShootRangeBonus + executeBonus + roleBonus + stickyBonus;
    } else if (isAssassin) {
      const priorityBonus = enemy.isBoss ? -95 : enemy.range > 70 ? -80 : 0;
      const crowdPenalty = engaged * (enemy.isBoss ? 14 : 38);
      score = distToTent * 0.85 + d * 0.45 + urgentBaseBonus + priorityBonus + crowdPenalty + executeBonus + stickyBonus;
    } else {
      // 近战与坦克：主城危急优先回援，城安时主动前出分兵迎敌
      const crowdUnitPenalty = enemy.isBoss ? 16 : enemy.isElite ? 28 : 68;
      const crowdPenalty = engaged * crowdUnitPenalty;
      const unengagedTankBonus = isTank && engaged === 0 ? -65 : 0;
      score =
        distToTent * 1.05 +
        d * 0.62 +
        urgentBaseBonus +
        crowdPenalty +
        unengagedTankBonus +
        executeBonus +
        stickyBonus;
    }

    if (score < bestScore) {
      bestScore = score;
      best = enemy;
    }
  }
  return best;
}

/**
 * 计算友军软分离向量，消除单位扎堆叠成一团的呆板感，形成自然包围弧线
 */
function computeUnitSeparation(state: GameState, unit: UnitEntity): { sx: number; sy: number } {
  let sx = 0;
  let sy = 0;
  for (const other of state.units) {
    if (other.id === unit.id || other.hp <= 0) continue;
    const dx = unit.x - other.x;
    const dy = unit.y - other.y;
    const minDist = unit.radius + other.radius + 6;
    const dSq = dx * dx + dy * dy;
    if (dSq < minDist * minDist) {
      if (dSq < 0.01) {
        const a = (unit.id * 1.618 + other.id) % 6.283;
        sx += Math.cos(a) * 1.2;
        sy += Math.sin(a) * 1.2;
      } else {
        const d = Math.sqrt(dSq);
        const push = (minDist - d) / minDist;
        sx += (dx / d) * push;
        sy += (dy / d) * push;
      }
    }
  }
  return { sx, sy };
}

function clampUnitToBaseLeash(unit: UnitEntity, x: number, y: number): { x: number; y: number } {
  // 全图积极出击，仅约束在战场边界内并避开主帐碰撞核心
  const safe = pushAwayFromTent(x, y, TENT_RADIUS + unit.radius + 4);
  return {
    x: clamp(safe.x, LAYOUT.arenaLeft + 18, LAYOUT.arenaRight - 18),
    y: clamp(safe.y, LAYOUT.arenaTop + 18, LAYOUT.arenaBottom - 18),
  };
}

function findEnemyTarget(state: GameState, enemy: EnemyEntity): UnitEntity | null {
  const isRanged = enemy.range > 70;
  let best: UnitEntity | null = null;
  let bestScore = Infinity;

  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const d = Math.hypot(unit.x - enemy.x, unit.y - enemy.y);
    const isTank =
      unit.cardId === 'shield_guard' || unit.cardId === 'xianzhen' || unit.cardId === 'elite_shield';
    // V2-B：冲锋态西凉铁骑绕过非重盾小兵直扑主帐；唯有盾兵/陷阵可正面拦停！
    if (enemy.charging && !isTank) continue;
    const maxAggro = isRanged ? enemy.range + unit.radius : isTank ? 104 : 88;
    if (d <= maxAggro) {
      const score = d - (isTank ? 26 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = unit;
      }
    }
  }
  return best;
}

export function stepCombat(
  state: GameState,
  dt: number,
  rng: Rng,
  emit: (event: GameEvent) => void
): void {
  if (state.slashCooldown > 0) state.slashCooldown = Math.max(0, state.slashCooldown - dt);
  if (state.tentHitFlash > 0) state.tentHitFlash = Math.max(0, state.tentHitFlash - dt);
  if (state.armyFrenzyTimer > 0) state.armyFrenzyTimer = Math.max(0, state.armyFrenzyTimer - dt);

  // 0. 地图卡包落地动画 & 战场技能卷轴动画（技能卷轴无使用时间限制，永久保留待玩家择机点击释放）
  for (const pack of state.mapPacks) {
    pack.age += dt;
    if (pack.dropProgress < 1) {
      pack.dropProgress = Math.min(1, pack.dropProgress + dt / PACK_DROP_DURATION);
    }
    if (pack.shakeTimer > 0) pack.shakeTimer = Math.max(0, pack.shakeTimer - dt);
  }
  for (const drop of state.skillDrops) {
    drop.age += dt;
  }

  // 0.2 主城极慢自然修缮（每秒 +1 点；天劫 4 阶起减半）
  if (state.tentHp > 0 && state.tentHp < state.tentMaxHp) {
    const regenMult = getAscensionProfile(state.ascensionTier).tentRegenMult;
    state.tentHp = Math.min(state.tentMaxHp, state.tentHp + TENT_PASSIVE_REGEN_PER_SEC * regenMult * dt);
  }

  // 0.5 额外解锁建筑：独立防御箭塔（仅在技能树解锁「建造箭塔 / 双塔连弩」后建造并自动射箭）
  if (state.tentHp > 0 && state.arrowTowers.length > 0) {
    for (const tower of state.arrowTowers) {
      if (tower.recoilTimer > 0) tower.recoilTimer = Math.max(0, tower.recoilTimer - dt);
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      if (tower.cooldown <= 0 && state.enemies.length > 0) {
        const targets = state.enemies
          .filter((e) => e.hp > 0 && Math.hypot(e.x - tower.x, e.y - tower.y) <= tower.range + e.radius)
          .sort((a, b) => {
            const scoreA =
              Math.hypot(a.x - TENT_POS.x, a.y - TENT_POS.y) - (a.hp <= tower.damage ? 45 : 0);
            const scoreB =
              Math.hypot(b.x - TENT_POS.x, b.y - TENT_POS.y) - (b.hp <= tower.damage ? 45 : 0);
            return scoreA - scoreB;
          })
          .slice(0, tower.shots);
        if (targets.length > 0) {
          tower.cooldown = tower.interval;
          tower.recoilTimer = 0.14;
          for (const target of targets) {
            state.projectiles.push({
              id: allocId(state),
              fromFriendly: true,
              x: tower.x,
              y: tower.y - 16,
              targetId: target.id,
              targetX: target.x,
              targetY: target.y,
              speed: 520,
              damage: tower.damage,
              isCrit: false,
              color: tower.shots >= 2 ? '#ffe066' : '#f7d58b',
              radius: tower.shots >= 2 ? 4.5 : 3.8,
            });
          }
        }
      }
    }
  }

  // 1. 地面火域 / 八卦阵 / 毒雾禁疗区
  const nextZones = [];
  for (const zone of state.zones) {
    zone.remaining -= dt;
    if (zone.kind === 'poison') {
      zone.tickTimer -= dt;
      if (zone.tickTimer <= 0 && zone.remaining > -0.05) {
        zone.tickTimer += 0.5;
        const tickDmg = Math.max(1, Math.round(zone.dps * 0.5));
        for (const ally of [...state.units]) {
          if (ally.hp <= 0 || ally.category !== 'unit') continue;
          if (distSq(ally.x, ally.y, zone.x, zone.y) <= (zone.radius + ally.radius) ** 2) {
            damageUnit(state, ally, tickDmg, rng, emit);
          }
        }
      }
    } else if (zone.kind === 'fire') {
      zone.tickTimer -= dt;
      if (zone.tickTimer <= 0 && zone.remaining > -0.05) {
        zone.tickTimer += 0.5;
        const tickDmg = Math.max(1, Math.round(zone.dps * 0.5));
        for (const enemy of [...state.enemies]) {
          if (enemy.hp <= 0) continue;
          if (distSq(enemy.x, enemy.y, zone.x, zone.y) <= (zone.radius + enemy.radius) ** 2) {
            enemy.burnTimer = Math.max(enemy.burnTimer, 0.7);
            damageEnemy(state, enemy, tickDmg, { isBurn: true, sourceIsFoil: zone.isFoil }, rng, emit);
          }
        }
      }
      if (zone.remaining <= 0 && state.modifiers.spellAfterburnSynergy) {
        const afterDmg = Math.round(zone.dps * 2.4);
        emit({ type: 'spell_fire', x: zone.x, y: zone.y, radius: zone.radius, isFoil: true });
        for (const enemy of [...state.enemies]) {
          if (enemy.hp <= 0) continue;
          if (distSq(enemy.x, enemy.y, zone.x, zone.y) <= (zone.radius + enemy.radius) ** 2) {
            damageEnemy(state, enemy, afterDmg, { isCrit: true, isBurn: true, sourceIsFoil: zone.isFoil }, rng, emit);
          }
        }
      }
    }
    if (zone.remaining > 0) nextZones.push(zone);
  }
  state.zones = nextZones;

  // 2. Boss 落雷预警
  for (const warn of state.warnings) {
    warn.remaining -= dt;
    if (warn.remaining <= 0) {
      emit({ type: 'boss_lightning', x: warn.x, y: warn.y, radius: warn.radius });
      let hitAny = false;
      for (const unit of state.units) {
        if (unit.hp <= 0) continue;
        if (distSq(unit.x, unit.y, warn.x, warn.y) <= (warn.radius + unit.radius) ** 2) {
          hitAny = true;
          damageUnit(state, unit, warn.damage, rng, emit);
        }
      }
      if (!hitAny && distSq(warn.x, warn.y, TENT_POS.x, TENT_POS.y) <= (warn.radius + TENT_RADIUS) ** 2) {
        damageTent(state, Math.round(warn.damage * 0.75), emit, rng);
      }
    }
  }
  state.warnings = state.warnings.filter((w) => w.remaining > 0);

  // 3. 友军单位（动态 360° 分层布阵 + 协同反扎堆寻敌 + 远程风筝走位 + 软分离防重叠）
  updateDynamicFormationHomes(state);
  const engagedCounts = new Map<number, number>();
  const synergies = getActiveFactionSynergies(state);
  const frenzyActive = state.armyFrenzyTimer > 0;
  const frenzyHaste = frenzyActive ? (state.modifiers.warDrumBoostSynergy ? 1.5 : 1.35) : 1;
  const frenzyDmgMult = frenzyActive ? 1.25 : 1;
  const hasDesperate = state.activeDecreeIds.includes('dec_desperate_stand');
  const hasVanguard = state.activeDecreeIds.includes('dec_vanguard_rush');
  const hasCritFrenzy = state.activeDecreeIds.includes('dec_crit_frenzy');
  const livingUnitCount = state.units.filter((u) => u.hp > 0 && u.category === 'unit').length;
  const hasFangtian =
    state.save.equippedRelicIds.includes('relic_fangtian') && livingUnitCount <= 6;
  const fangtianStats = hasFangtian
    ? getRelicScaledStats(getRelicLevel(state.save, 'relic_fangtian'))
    : null;
  const hasBaima = state.save.equippedRelicIds.includes('relic_baima');
  const baimaStats = hasBaima
    ? getRelicScaledStats(getRelicLevel(state.save, 'relic_baima'))
    : null;
  const hasYuxi = state.save.equippedRelicIds.includes('relic_yuxi');
  const yuxiSynergyMult =
    hasYuxi && (synergies.shuTier > 0 || synergies.qunTier > 0 || synergies.weiTier > 0)
      ? 1 + getRelicScaledStats(getRelicLevel(state.save, 'relic_yuxi')).yuxiSynergyAtkBonus
      : 1;
  const martyrMult = 1 + state.martyrStacks * 0.06;
  const globalAtkMult =
    frenzyDmgMult *
    (hasDesperate ? 1.45 : 1) *
    (fangtianStats ? 1 + fangtianStats.fangtianAtkBonus : 1) *
    yuxiSynergyMult *
    martyrMult;
  const globalHaste =
    frenzyHaste * synergies.shuHasteMult * (hasDesperate ? 1.2 : 1) * (hasVanguard ? 1.25 : 1);
  const globalMoveMult =
    (hasVanguard ? 1.25 : 1) * (baimaStats ? 1 + baimaStats.baimaMoveBonus : 1);
  const globalCritChance =
    synergies.qunCritChance +
    (hasCritFrenzy ? 0.18 : 0) +
    (fangtianStats ? fangtianStats.fangtianCritBonus : 0);
  const globalCritMultBonus = synergies.qunCritMultBonus + (hasCritFrenzy ? 0.45 : 0);

  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const isRangedRole = unit.role === 'ranged' || unit.role === 'mage' || unit.role === 'support';
    const unitHaste =
      globalHaste * (baimaStats && isRangedRole ? 1 + baimaStats.baimaRangedHaste : 1);
    if (unit.hitFlashTimer > 0) unit.hitFlashTimer = Math.max(0, unit.hitFlashTimer - dt);
    if (unit.attackCooldown > 0) unit.attackCooldown = Math.max(0, unit.attackCooldown - dt * unitHaste);

    const def = getCardDef(unit.cardId);

    if (unit.category === 'building') {
      continue;
    }

    // 小兵定时小技能（如刀盾兵「铁盾战吼」、陷阵营「血怒重劈」）
    if (def.stats?.miniSkillInterval && def.stats.miniSkillName) {
      unit.miniSkillTimer -= dt;
      if (unit.miniSkillTimer <= 0 && state.enemies.length > 0) {
        const radius = def.stats.miniSkillRadius ?? 60;
        const nearbyEnemies = state.enemies.filter(
          (e) => e.hp > 0 && distSq(e.x, e.y, unit.x, unit.y) <= (radius + e.radius + 16) ** 2
        );
        const shouldFire =
          nearbyEnemies.length > 0 ||
          Boolean(def.stats.miniSkillSelfHealRatio && unit.hp < unit.maxHp * 0.85);
        if (shouldFire) {
          unit.miniSkillTimer = def.stats.miniSkillInterval;
          if (def.stats.miniSkillSelfHealRatio) {
            unit.hp = Math.min(
              unit.maxHp,
              unit.hp + Math.round(unit.maxHp * def.stats.miniSkillSelfHealRatio)
            );
          }
          for (const enemy of nearbyEnemies) {
            if (enemy.hp <= 0) continue;
            if (def.stats.miniSkillDamageMult) {
              damageEnemy(
                state,
                enemy,
                Math.round(unit.attack * def.stats.miniSkillDamageMult),
                { isCrit: false, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                rng,
                emit
              );
            }
            if (enemy.hp > 0 && def.stats.miniSkillKnockback) {
              applyEnemyKnockback(enemy, enemy.x - unit.x, enemy.y - unit.y, def.stats.miniSkillKnockback);
            }
          }
          emit({
            type: 'mini_skill',
            x: unit.x,
            y: unit.y,
            radius,
            label: def.stats.miniSkillName,
            color: def.stats.miniSkillSelfHealRatio ? '#66e0ff' : '#ff8c42',
          });
        }
      }
    }

    // 5 位武将专属定位主动技：诸葛亮(法控) / 貂蝉(辅助奶妈) / 关羽(破阵战士) / 吕布(狂战主C) / 赵云(切后刺客)
    if (def.stats?.skillInterval && def.stats.skillKind) {
      unit.skillTimer -= dt;
      if (unit.skillTimer <= 0) {
        const kind = def.stats.skillKind;
        if (kind === 'support_heal') {
          const injured = state.units.filter((ally) => ally.hp > 0 && ally.hp < ally.maxHp);
          if (injured.length > 0 || state.enemies.length > 0) {
            unit.skillTimer = def.stats.skillInterval;
            // 1) 先挑出血量比例最低的 2 名残血队友准备急救奶血（绝不给主城回血）
            const focusTargets = [...injured]
              .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))
              .slice(0, 2);
            const focusRatio = def.stats.skillFocusHealRatio ?? 0.2;
            const teamRatio = def.stats.skillHealRatio ?? 0.2;
            for (const ally of state.units) {
              if (ally.hp > 0) {
                healUnit(state, ally, Math.round(ally.maxHp * teamRatio));
              }
            }
            for (const ally of focusTargets) {
              if (ally.hp > 0) {
                healUnit(state, ally, Math.round(ally.maxHp * focusRatio));
              }
            }
            emit({
              type: 'mini_skill',
              x: unit.x,
              y: unit.y,
              radius: 92,
              label: def.stats.skillName ?? '闭月回春',
              color: '#ff9be2',
            });

            // 2) 若场上有敌人，同步在敌群落花阵施加 60% 强减速与少量辅助法伤
            const radius = def.stats.skillRadius ?? 108;
            const center = state.enemies.length > 0 ? findDensestEnemyPoint(state, radius) : null;
            if (center) {
              const spec = getCardSpecificMultipliers(state, unit.cardId);
              const mult = getUnitStatMultiplier(
                unit.star,
                unit.isFoil,
                spec.atkMult,
                state.modifiers.foilStatMultiplier
              );
              const skillDmg = Math.round((def.stats.skillDamage ?? 38) * mult);
              emit({ type: 'bagua_strike', x: center.x, y: center.y, radius });
              state.zones.push({
                id: allocId(state),
                kind: 'bagua',
                x: center.x,
                y: center.y,
                radius,
                remaining: 1.15,
                duration: 1.15,
                tickTimer: 99,
                dps: 0,
                isFoil: unit.isFoil,
              });
              for (const enemy of [...state.enemies]) {
                if (enemy.hp <= 0) continue;
                if (distSq(enemy.x, enemy.y, center.x, center.y) <= (radius + enemy.radius) ** 2) {
                  enemy.slowRatio = Math.max(
                    enemy.slowRatio,
                    Math.min(MAX_NORMAL_SLOW_RATIO, def.stats.slowRatio ?? 0.35)
                  );
                  enemy.slowTimer = Math.max(enemy.slowTimer, def.stats.slowDuration ?? 2.2);
                  damageEnemy(
                    state,
                    enemy,
                    skillDmg,
                    { isCrit: false, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                    rng,
                    emit
                  );
                }
              }
            }
          }
        } else if (kind === 'bagua_aoe' && state.enemies.length > 0) {
          const radius = def.stats.skillRadius ?? 88;
          const center = findDensestEnemyPoint(state, radius);
          if (center) {
            const isZhuge = unit.cardId === 'zhuge_liang';
            unit.skillTimer = isZhuge
              ? def.stats.skillInterval / state.modifiers.zhugeCooldownMult
              : def.stats.skillInterval;
            const spec = getCardSpecificMultipliers(state, unit.cardId);
            const mult = getUnitStatMultiplier(
              unit.star,
              unit.isFoil,
              spec.atkMult,
              state.modifiers.foilStatMultiplier
            );
            const skillDmg = Math.round((def.stats.skillDamage ?? 62) * mult);

            emit({ type: 'bagua_strike', x: center.x, y: center.y, radius });
            emit({
              type: 'mini_skill',
              x: center.x,
              y: center.y,
              radius,
              label: def.stats.skillName ?? '八卦雷阵',
              color: '#8cecff',
            });
            state.zones.push({
              id: allocId(state),
              kind: 'bagua',
              x: center.x,
              y: center.y,
              radius,
              remaining: 1.15,
              duration: 1.15,
              tickTimer: 99,
              dps: 0,
              isFoil: unit.isFoil,
            });
            for (const enemy of [...state.enemies]) {
              if (enemy.hp <= 0) continue;
              if (distSq(enemy.x, enemy.y, center.x, center.y) <= (radius + enemy.radius) ** 2) {
                enemy.slowRatio = Math.max(
                  enemy.slowRatio,
                  Math.min(MAX_NORMAL_SLOW_RATIO, def.stats.slowRatio ?? 0.35)
                );
                enemy.slowTimer = Math.max(enemy.slowTimer, def.stats.slowDuration ?? 2.2);
                damageEnemy(
                  state,
                  enemy,
                  skillDmg,
                  { isCrit: false, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                  rng,
                  emit
                );
              }
            }
            if (isZhuge && state.modifiers.zhugeFireBaguaSynergy) {
              castFireChain(state, center.x, center.y, unit.isFoil, rng, emit);
            }
          }
        } else if ((kind === 'cleave_burst' || kind === 'warlord_slam') && state.enemies.length > 0) {
          const radius = def.stats.skillRadius ?? 112;
          const inRange = state.enemies.filter(
            (e) => e.hp > 0 && distSq(e.x, e.y, unit.x, unit.y) <= (radius + e.radius) ** 2
          );
          if (inRange.length > 0) {
            unit.skillTimer = def.stats.skillInterval;
            const dmg = Math.round(unit.attack * (def.stats.skillDamageMult ?? 2.2));
            const kbDist = kind === 'warlord_slam' ? 42 : 34;
            for (const enemy of inRange) {
              damageEnemy(state, enemy, dmg, { isCrit: false, sourceUnit: unit, sourceIsFoil: unit.isFoil }, rng, emit);
              if (enemy.hp > 0) {
                applyEnemyKnockback(enemy, enemy.x - unit.x, enemy.y - unit.y, kbDist);
              }
            }
            if (def.stats.skillSelfHealRatio && def.stats.skillSelfHealRatio > 0) {
              unit.hp = Math.min(unit.maxHp, unit.hp + Math.round(unit.maxHp * def.stats.skillSelfHealRatio));
            }
            emit({ type: 'cleave', x: unit.x, y: unit.y, radius, isFoil: unit.isFoil });
            emit({
              type: 'mini_skill',
              x: unit.x,
              y: unit.y,
              radius,
              label: def.stats.skillName ?? (kind === 'warlord_slam' ? '天下无双' : '青龙偃月斩'),
              color: kind === 'warlord_slam' ? '#ff4d6d' : '#5ce68a',
            });
          }
        } else if (kind === 'assassin_dash' && state.enemies.length > 0) {
          const radius = def.stats.skillRadius ?? 210;
          const maxTargets = def.stats.skillTargets ?? 4;
          const targets = state.enemies
            .filter(
              (e) =>
                e.hp > 0 &&
                Math.hypot(e.x - TENT_POS.x, e.y - TENT_POS.y) <= ASSASSIN_SORTIE_RADIUS &&
                distSq(e.x, e.y, unit.x, unit.y) <= (radius + e.radius) ** 2
            )
            .sort((a, b) => {
              const pa = a.isBoss ? 0 : a.range > 70 ? 1 : 2;
              const pb = b.isBoss ? 0 : b.range > 70 ? 1 : 2;
              if (pa !== pb) return pa - pb;
              return distSq(a.x, a.y, unit.x, unit.y) - distSq(b.x, b.y, unit.x, unit.y);
            })
            .slice(0, maxTargets);
          if (targets.length > 0) {
            unit.skillTimer = def.stats.skillInterval;
            const dashDmg = Math.round(unit.attack * (def.stats.skillDamageMult ?? 1.8));
            const firstTarget = targets[0];
            for (const target of targets) {
              damageEnemy(
                state,
                target,
                dashDmg,
                { isCrit: true, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                rng,
                emit
              );
              emit({ type: 'bagua_strike', x: target.x, y: target.y, radius: 30 });
            }
            const nextPos = pushAwayFromTent(firstTarget.x, firstTarget.y, TENT_RADIUS + 24);
            unit.x = nextPos.x;
            unit.y = nextPos.y;
            if (def.stats.skillSelfHealRatio && def.stats.skillSelfHealRatio > 0) {
              unit.hp = Math.min(unit.maxHp, unit.hp + Math.round(unit.maxHp * def.stats.skillSelfHealRatio));
            }
            emit({
              type: 'mini_skill',
              x: unit.x,
              y: unit.y,
              radius: 78,
              label: def.stats.skillName ?? '七进七出',
              color: '#7ce8ff',
            });
          }
        }
      }
    }

    const target = findUnitTarget(state, unit, engagedCounts);
    unit.targetEnemyId = target?.id;
    const isRangedUnit = unit.role === 'ranged' || unit.role === 'mage' || unit.role === 'support';
    if (target && !isRangedUnit) {
      engagedCounts.set(target.id, (engagedCounts.get(target.id) ?? 0) + 1);
    }

    if (target) {
      const dx = target.x - unit.x;
      const dy = target.y - unit.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= unit.range + target.radius) {
        if (unit.attackCooldown <= 0) {
          unit.hitCount += 1;
          const baseCritEvery = def.stats?.critEveryHits ?? 0;
          const critEvery =
            unit.cardId === 'white_horse' && state.modifiers.rangedCritSlowSynergy
              ? 4
              : baseCritEvery;
          const isRangedRandomCrit =
            unit.role === 'ranged' &&
            state.modifiers.rangedCritChance > 0 &&
            rng() < state.modifiers.rangedCritChance;
          const isGlobalRandomCrit = globalCritChance > 0 && rng() < globalCritChance;
          const isCrit =
            (critEvery > 0 && unit.hitCount % critEvery === 0) ||
            isRangedRandomCrit ||
            isGlobalRandomCrit;
          const critMult =
            (def.stats?.critMultiplier ?? 2.0) +
            (unit.role === 'ranged' ? state.modifiers.rangedCritMultBonus : 0) +
            globalCritMultBonus;
          const dmg = Math.round((isCrit ? unit.attack * critMult : unit.attack) * globalAtkMult);

          const hitMiniEvery = def.stats?.miniSkillEveryHits ?? 0;
          const triggerHitMini = hitMiniEvery > 0 && unit.hitCount % hitMiniEvery === 0;

          if (def.stats?.cleaveRadius) {
            const cleaveRadius =
              def.stats.cleaveRadius + (unit.cardId === 'guan_yu' ? state.modifiers.guanYuCleaveBonus : 0);
            let anyKilled = false;
            for (const enemy of [...state.enemies]) {
              if (enemy.hp <= 0) continue;
              if (
                enemy.id === target.id ||
                distSq(enemy.x, enemy.y, target.x, target.y) <= (cleaveRadius + enemy.radius) ** 2
              ) {
                const killed = damageEnemy(
                  state,
                  enemy,
                  dmg,
                  { isCrit, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                  rng,
                  emit
                );
                if (killed) anyKilled = true;
              }
            }
            emit({
              type: 'melee_attack',
              attackerId: unit.id,
              fromFriendly: true,
              kind: 'cleave',
              x: unit.x,
              y: unit.y,
              targetX: target.x,
              targetY: target.y,
              radius: cleaveRadius,
              isCrit,
              isFoil: unit.isFoil,
            });
            emit({ type: 'cleave', x: target.x, y: target.y, radius: cleaveRadius, isFoil: unit.isFoil });
            unit.attackCooldown = anyKilled && def.stats.resetCooldownOnKill ? 0.08 : unit.attackInterval;
          } else if (unit.range <= 65) {
            const meleeKind: MeleeAttackKind =
              unit.cardId === 'militia' || unit.cardId === 'zhao_yun'
                ? 'thrust'
                : unit.cardId === 'xianzhen'
                  ? 'heavy'
                  : 'slash';
            emit({
              type: 'melee_attack',
              attackerId: unit.id,
              fromFriendly: true,
              kind: meleeKind,
              x: unit.x,
              y: unit.y,
              targetX: target.x,
              targetY: target.y,
              isCrit: isCrit || triggerHitMini,
              isFoil: unit.isFoil,
            });
            if (triggerHitMini && def.stats?.miniSkillName) {
              const skillDmg = Math.round(dmg * (def.stats.miniSkillDamageMult ?? 1.6));
              if (def.stats.miniSkillRadius) {
                const r = def.stats.miniSkillRadius;
                for (const enemy of [...state.enemies]) {
                  if (enemy.hp <= 0) continue;
                  if (
                    enemy.id === target.id ||
                    distSq(enemy.x, enemy.y, target.x, target.y) <= (r + enemy.radius) ** 2
                  ) {
                    if (def.stats.miniSkillSlowRatio) {
                      enemy.slowRatio = Math.max(
                        enemy.slowRatio,
                        Math.min(MAX_NORMAL_SLOW_RATIO, def.stats.miniSkillSlowRatio)
                      );
                      enemy.slowTimer = Math.max(enemy.slowTimer, 1.5);
                    }
                    damageEnemy(
                      state,
                      enemy,
                      skillDmg,
                      { isCrit: false, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                      rng,
                      emit
                    );
                  }
                }
                emit({
                  type: 'mini_skill',
                  x: target.x,
                  y: target.y,
                  radius: r,
                  label: def.stats.miniSkillName,
                  color: '#80e5ff',
                });
              } else {
                damageEnemy(
                  state,
                  target,
                  skillDmg,
                  { isCrit: false, sourceUnit: unit, sourceIsFoil: unit.isFoil },
                  rng,
                  emit
                );
                if (target.hp > 0 && def.stats.miniSkillKnockback) {
                  applyEnemyKnockback(target, target.x - unit.x, target.y - unit.y, def.stats.miniSkillKnockback);
                }
                emit({
                  type: 'mini_skill',
                  x: target.x,
                  y: target.y,
                  radius: 26,
                  label: def.stats.miniSkillName,
                  color: '#ffd166',
                });
              }
            } else {
              damageEnemy(state, target, dmg, { isCrit, sourceUnit: unit, sourceIsFoil: unit.isFoil }, rng, emit);
            }
            unit.attackCooldown = unit.attackInterval;
          } else {
            const spawnArrow = (t: EnemyEntity, arrowDmg: number, crit: boolean) => {
              const frostCrit =
                crit && unit.role === 'ranged' && state.modifiers.rangedCritSlowSynergy;
              const splashCrit = crit && Boolean(def.stats?.miniSkillSplashRatio);
              state.projectiles.push({
                id: allocId(state),
                fromFriendly: true,
                sourceUnitId: unit.id,
                sourceIsFoil: unit.isFoil,
                x: unit.x,
                y: unit.y,
                targetId: t.id,
                targetX: t.x,
                targetY: t.y,
                speed: unit.role === 'mage' || unit.role === 'support' ? 410 : 480,
                damage: arrowDmg,
                isCrit: crit,
                color:
                  unit.role === 'support'
                    ? '#ff9be2'
                    : frostCrit || unit.role === 'mage'
                      ? '#7be3ff'
                      : crit
                        ? '#ffe066'
                        : unit.isFoil
                          ? '#ffd166'
                          : '#f4f0dc',
                radius: crit ? 5 : 3.5,
                slowOnHit: frostCrit ? 0.35 : undefined,
                splashRadius: splashCrit ? def.stats?.miniSkillRadius : undefined,
                splashRatio: splashCrit ? def.stats?.miniSkillSplashRatio : undefined,
              });
            };
            spawnArrow(target, dmg, isCrit);

            if (triggerHitMini && def.stats?.miniSkillExtraArrows) {
              const extraTarget =
                state.enemies.find(
                  (e) =>
                    e.hp > 0 &&
                    e.id !== target.id &&
                    distSq(e.x, e.y, unit.x, unit.y) <= (unit.range + 40) ** 2
                ) ?? target;
              for (let k = 0; k < def.stats.miniSkillExtraArrows; k += 1) {
                spawnArrow(extraTarget, Math.round(dmg * 0.85), false);
              }
              emit({
                type: 'mini_skill',
                x: unit.x,
                y: unit.y,
                radius: 24,
                label: def.stats.miniSkillName ?? '速射',
                color: '#7ef5a8',
              });
            }

            // 神箭连营满级联动：远程暴击或第 3 箭触发分裂双箭！
            if (
              state.modifiers.rangedSplitArrowSynergy &&
              unit.role === 'ranged' &&
              (isCrit || unit.hitCount % 3 === 0)
            ) {
              const second = state.enemies.find(
                (e) => e.hp > 0 && e.id !== target.id && distSq(e.x, e.y, unit.x, unit.y) <= (unit.range + 60) ** 2
              );
              if (second) spawnArrow(second, Math.round(dmg * 0.85), isCrit);
            }

            unit.attackCooldown = unit.attackInterval;
          }
        } else if (unit.moveSpeed > 0) {
          // 攻击冷却期间的智能微操走位：
          // 1) 远程/法师/辅助在敌军贴脸（<84px）时主动后撤风筝拉扯，避免原地站桩挨打；
          // 2) 近战在攻击间隙施加轻微防重叠分离，自然散开成半圆包围敌军。
          const { sx, sy } = computeUnitSeparation(state, unit);
          if (isRangedUnit) {
            let nearestThreat: EnemyEntity | null = null;
            let nearestThreatDist = 84;
            for (const enemy of state.enemies) {
              if (enemy.hp <= 0) continue;
              const ed = Math.hypot(enemy.x - unit.x, enemy.y - unit.y);
              if (ed < nearestThreatDist) {
                nearestThreatDist = ed;
                nearestThreat = enemy;
              }
            }
            if (nearestThreat) {
              const ax = unit.x - nearestThreat.x;
              const ay = unit.y - nearestThreat.y;
              const ad = Math.hypot(ax, ay) || 1;
              // 侧向切线风筝 + 背离敌军，绕着主城内圈灵活拉开身位
              const tx = -ay / ad;
              const ty = ax / ad;
              const side = unit.id % 2 === 0 ? 1 : -1;
              const mvX = (ax / ad) * 0.85 + tx * side * 0.35 + sx * 0.5;
              const mvY = (ay / ad) * 0.85 + ty * side * 0.35 + sy * 0.5;
              const mvD = Math.hypot(mvX, mvY) || 1;
              const step = unit.moveSpeed * 0.82 * dt;
              const next = clampUnitToBaseLeash(
                unit,
                unit.x + (mvX / mvD) * step,
                unit.y + (mvY / mvD) * step
              );
              unit.x = next.x;
              unit.y = next.y;
            } else if (Math.hypot(sx, sy) > 0.15) {
              const sepStep = unit.moveSpeed * 0.45 * dt;
              const next = clampUnitToBaseLeash(unit, unit.x + sx * sepStep, unit.y + sy * sepStep);
              unit.x = next.x;
              unit.y = next.y;
            }
          } else if (Math.hypot(sx, sy) > 0.15) {
            const sepStep = unit.moveSpeed * 0.5 * dt;
            const next = clampUnitToBaseLeash(unit, unit.x + sx * sepStep, unit.y + sy * sepStep);
            unit.x = next.x;
            unit.y = next.y;
          }
        }
      } else if (unit.moveSpeed > 0) {
        // 近战趋向「敌军与主城之间的拦截点」并叠加防重叠分离，主动卡位挡住冲城敌军
        const { sx, sy } = computeUnitSeparation(state, unit);
        let goalX = target.x;
        let goalY = target.y;
        if (!isRangedUnit) {
          const toTentX = TENT_POS.x - target.x;
          const toTentY = TENT_POS.y - target.y;
          const toTentD = Math.hypot(toTentX, toTentY) || 1;
          const interceptOffset = Math.min(unit.range * 0.72, 22);
          goalX = target.x + (toTentX / toTentD) * interceptOffset;
          goalY = target.y + (toTentY / toTentD) * interceptOffset;
        }
        const gx = goalX - unit.x;
        const gy = goalY - unit.y;
        const gd = Math.hypot(gx, gy) || 1;
        const dirX = gx / gd + sx * 0.55;
        const dirY = gy / gd + sy * 0.55;
        const dirLen = Math.hypot(dirX, dirY) || 1;
        // 主动迎敌冲锋（1.22x）；若目标正在逼近主城警戒圈则紧急回防冲刺（1.32x）
        const targetTentDist = Math.hypot(target.x - TENT_POS.x, target.y - TENT_POS.y);
        const speedMult = targetTentDist <= BASE_ALERT_RADIUS ? 1.32 : 1.22;
        const step = unit.moveSpeed * speedMult * globalMoveMult * dt;
        const next = clampUnitToBaseLeash(
          unit,
          unit.x + (dirX / dirLen) * step,
          unit.y + (dirY / dirLen) * step
        );
        unit.x = next.x;
        unit.y = next.y;
      }
    } else if (unit.moveSpeed > 0) {
      const { sx, sy } = computeUnitSeparation(state, unit);
      const dx = unit.homeX - unit.x;
      const dy = unit.homeY - unit.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6 || Math.hypot(sx, sy) > 0.15) {
        const homeScale = dist > 6 ? 1 : 0;
        const vx = (homeScale ? dx / (dist || 1) : 0) + sx * 0.6;
        const vy = (homeScale ? dy / (dist || 1) : 0) + sy * 0.6;
        const vd = Math.hypot(vx, vy) || 1;
        const step = Math.min(dist > 6 ? dist : unit.moveSpeed * 0.45 * dt, unit.moveSpeed * 0.78 * dt);
        const next = clampUnitToBaseLeash(unit, unit.x + (vx / vd) * step, unit.y + (vy / vd) * step);
        unit.x = next.x;
        unit.y = next.y;
      }
    }
  }

  // 4. 敌军 360° 围攻
  for (const enemy of [...state.enemies]) {
    if (enemy.hp <= 0) continue;
    if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
    if (enemy.attackCooldown > 0) enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    if (enemy.knockbackImmuneTimer > 0) {
      enemy.knockbackImmuneTimer = Math.max(0, enemy.knockbackImmuneTimer - dt);
    }
    if (enemy.stunTimer > 0) {
      enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
      continue;
    }

    const eDef = getEnemyDef(enemy.enemyId);

    // V2-B：张角护法金钟罩（只要场上有存活术士护法，张角获 55% 免伤金钟罩）
    if (enemy.enemyId === 'boss_zhang_jiao') {
      enemy.bossShielded = state.enemies.some((e) => e.hp > 0 && e.enemyId === 'yt_mystic');
    }

    // V2-B：董卓暴政吞兵（每 7.5s 吞吃身边 1 名小兵回血 8%）
    if (enemy.enemyId === 'boss_dong_zhuo') {
      enemy.bossSkillCycleTimer -= dt;
      if (enemy.bossSkillCycleTimer <= 0) {
        enemy.bossSkillCycleTimer = 7.5;
        const food = state.enemies.find(
          (e) =>
            e.hp > 0 &&
            !e.isBoss &&
            e.id !== enemy.id &&
            distSq(e.x, e.y, enemy.x, enemy.y) <= 145 * 145
        );
        if (food) {
          food.isSummon = true;
          food.hp = 0;
          enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.round(enemy.maxHp * 0.08));
          emit({
            type: 'mini_skill',
            x: enemy.x,
            y: enemy.y,
            radius: 72,
            label: '🍖 暴政吞兵!',
            color: '#ff6b6b',
          });
        }
      }
    }

    // V2-B：魔吕布赤兔冲锋（每 8.5s 进入 1.5s 红色破招蓄力，连砍 4 刀触发辕门破招！）
    if (enemy.enemyId === 'boss_mo_lubu') {
      if (enemy.bossChargeTimer > 0) {
        enemy.bossChargeTimer -= dt;
        if (enemy.bossChargeTimer <= 0) {
          enemy.bossChargeTimer = 0;
          enemy.bossParryHits = 0;
          const dx = TENT_POS.x - enemy.x;
          const dy = TENT_POS.y - enemy.y;
          const d = Math.hypot(dx, dy) || 1;
          const dashDist = Math.min(110, Math.max(0, d - TENT_RADIUS - enemy.radius));
          enemy.x = clamp(enemy.x + (dx / d) * dashDist, LAYOUT.arenaLeft + 14, LAYOUT.arenaRight - 14);
          enemy.y = clamp(enemy.y + (dy / d) * dashDist, LAYOUT.arenaTop + 14, LAYOUT.arenaBottom - 14);
          const slamDmg = Math.round(enemy.attack * 1.9);
          for (const ally of [...state.units]) {
            if (ally.hp > 0 && distSq(ally.x, ally.y, enemy.x, enemy.y) <= 84 * 84) {
              damageUnit(state, ally, slamDmg, rng, emit);
            }
          }
          if (distSq(TENT_POS.x, TENT_POS.y, enemy.x, enemy.y) <= (84 + TENT_RADIUS) ** 2) {
            damageTent(state, Math.round(slamDmg * 0.75), emit, rng);
          }
          emit({ type: 'cleave', x: enemy.x, y: enemy.y, radius: 84, isFoil: false });
        }
        continue;
      }
      enemy.bossSkillCycleTimer -= dt;
      if (enemy.bossSkillCycleTimer <= 0) {
        enemy.bossSkillCycleTimer = 8.5;
        enemy.bossChargeTimer = 1.5;
        enemy.bossParryHits = 0;
        emit({
          type: 'mini_skill',
          x: enemy.x,
          y: enemy.y,
          radius: 86,
          label: '⚠️ 蓄力冲锋·快划砍破招!',
          color: '#ff4d6d',
        });
        continue;
      }
    }
    if (enemy.slowTimer > 0) {
      enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
      if (enemy.slowTimer === 0) enemy.slowRatio = 0;
    }
    if (enemy.burnTimer > 0) {
      enemy.burnTimer = Math.max(0, enemy.burnTimer - dt);
      if (enemy.burnDps > 0 && enemy.burnTimer > 0) {
        // 独立点燃（如拆包火浪）每秒持续灼烧
        enemy.hp -= enemy.burnDps * dt;
        if (enemy.hp <= 0) {
          enemy.hp = 1;
          damageEnemy(state, enemy, 2, { isBurn: true }, rng, emit);
          continue;
        }
      }
    }

    if (enemy.isBoss) {
      const def = getEnemyDef(enemy.enemyId);
      const skills = def.bossSkills;
      if (skills) {
        enemy.bossLightningTimer -= dt;
        if (enemy.bossLightningTimer <= 0) {
          enemy.bossLightningTimer = skills.lightningInterval;
          const livingUnits = state.units.filter((u) => u.hp > 0);
          const strikeTarget =
            livingUnits.length > 0 ? livingUnits[Math.floor(rng() * livingUnits.length)] : TENT_POS;
          state.warnings.push({
            id: allocId(state),
            x: strikeTarget.x,
            y: strikeTarget.y,
            radius: skills.lightningRadius,
            remaining: skills.lightningWarning,
            duration: skills.lightningWarning,
            damage: Math.round(skills.lightningDamage * enemy.atkScale),
          });
        }

        enemy.bossSummonTimer -= dt;
        if (enemy.bossSummonTimer <= 0) {
          enemy.bossSummonTimer = skills.summonInterval;
          for (let i = 0; i < skills.summonCount; i += 1) {
            const a = (i / skills.summonCount) * Math.PI * 2 + rng();
            spawnEnemyFromEdge(
              state,
              skills.summonEnemyId,
              enemy.atkScale,
              enemy.atkScale,
              rng,
              {
                x: enemy.x + Math.cos(a) * 34,
                y: enemy.y + Math.sin(a) * 34,
              },
              true
            );
          }
          emit({ type: 'boss_summon', x: enemy.x, y: enemy.y, count: skills.summonCount });
        }
      }
    }

    const effectiveSpeed =
      enemy.moveSpeed * (enemy.slowTimer > 0 && !enemy.charging ? 1 - enemy.slowRatio : 1);
    const targetUnit = findEnemyTarget(state, enemy);
    const distToTent = Math.hypot(TENT_POS.x - enemy.x, TENT_POS.y - enemy.y);
    const canAttackTent = distToTent <= enemy.range + enemy.radius + TENT_RADIUS;

    // V2-B：投石车（抛投红圈巨石轰炸友军密集点）& 毒雾妖师（释放禁疗毒雾区）
    if (eDef.isCatapult && distToTent <= enemy.range + TENT_RADIUS + 40) {
      if (enemy.attackCooldown <= 0) {
        enemy.attackCooldown = enemy.attackInterval;
        const targetPt = findDensestFriendlyPoint(state, 56);
        state.warnings.push({
          id: allocId(state),
          x: targetPt.x,
          y: targetPt.y,
          radius: 56,
          remaining: 1.1,
          duration: 1.1,
          damage: enemy.attack,
          kind: 'boulder',
        });
      }
      continue;
    }
    if (eDef.isPoisoner && distToTent <= enemy.range + TENT_RADIUS + 30) {
      if (enemy.attackCooldown <= 0) {
        enemy.attackCooldown = enemy.attackInterval;
        const targetPt = findDensestFriendlyPoint(state, 66);
        state.zones.push({
          id: allocId(state),
          kind: 'poison',
          x: targetPt.x,
          y: targetPt.y,
          radius: 66,
          remaining: 4.5,
          duration: 4.5,
          tickTimer: 0.4,
          dps: Math.round(14 * enemy.atkScale),
          isFoil: false,
        });
        emit({
          type: 'mini_skill',
          x: targetPt.x,
          y: targetPt.y,
          radius: 66,
          label: '☠️ 禁疗毒雾',
          color: '#7ef56b',
        });
      }
      continue;
    }

    if (targetUnit) {
      const dx = targetUnit.x - enemy.x;
      const dy = targetUnit.y - enemy.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= enemy.range + targetUnit.radius) {
        // V2-B：冲锋铁骑撞到重盾兵 -> 触发「铁盾拒马」强制停马并反震眩晕 1.5s！
        if (enemy.charging) {
          enemy.charging = false;
          enemy.stunTimer = 1.5;
          emit({
            type: 'mini_skill',
            x: targetUnit.x,
            y: targetUnit.y,
            radius: 50,
            label: '🛡️ 铁盾拒马!',
            color: '#66d9ff',
          });
          continue;
        }
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = enemy.attackInterval;
          if (enemy.range <= 65) {
            const enemyMeleeKind: MeleeAttackKind =
              enemy.enemyId === 'yt_brute' || enemy.enemyId === 'boss_dong_zhuo'
                ? 'smash'
                : enemy.enemyId === 'yt_raider'
                  ? 'twin'
                  : 'thrust';
            emit({
              type: 'melee_attack',
              attackerId: enemy.id,
              fromFriendly: false,
              kind: enemyMeleeKind,
              x: enemy.x,
              y: enemy.y,
              targetX: targetUnit.x,
              targetY: targetUnit.y,
            });
            if (eDef.cleaveRadius) {
              for (const ally of [...state.units]) {
                if (
                  ally.hp > 0 &&
                  (ally.id === targetUnit.id ||
                    distSq(ally.x, ally.y, targetUnit.x, targetUnit.y) <= (eDef.cleaveRadius + ally.radius) ** 2)
                ) {
                  damageUnit(state, ally, enemy.attack, rng, emit);
                }
              }
            } else {
              damageUnit(state, targetUnit, enemy.attack, rng, emit);
            }
          } else {
            state.projectiles.push({
              id: allocId(state),
              fromFriendly: false,
              x: enemy.x,
              y: enemy.y,
              targetId: targetUnit.id,
              targetX: targetUnit.x,
              targetY: targetUnit.y,
              speed: 320,
              damage: enemy.attack,
              isCrit: false,
              color: enemy.isBoss ? '#ff6bff' : '#ff9966',
              radius: enemy.isBoss ? 5.5 : 3.5,
            });
          }
        }
      } else {
        const step = effectiveSpeed * dt;
        enemy.x = clamp(enemy.x + (dx / dist) * step, LAYOUT.arenaLeft + 14, LAYOUT.arenaRight - 14);
        enemy.y = clamp(enemy.y + (dy / dist) * step, LAYOUT.arenaTop + 14, LAYOUT.arenaBottom - 14);
      }
    } else if (canAttackTent) {
      if (enemy.attackCooldown <= 0) {
        enemy.attackCooldown = enemy.attackInterval;
        if (enemy.range <= 65) {
          const enemyMeleeKind: MeleeAttackKind =
            enemy.enemyId === 'yt_brute'
              ? 'smash'
              : enemy.enemyId === 'yt_raider'
                ? 'twin'
                : 'thrust';
          emit({
            type: 'melee_attack',
            attackerId: enemy.id,
            fromFriendly: false,
            kind: enemyMeleeKind,
            x: enemy.x,
            y: enemy.y,
            targetX: TENT_POS.x,
            targetY: TENT_POS.y,
          });
          damageTent(state, enemy.attack, emit, rng);
        } else {
          state.projectiles.push({
            id: allocId(state),
            fromFriendly: false,
            x: enemy.x,
            y: enemy.y,
            targetId: 'tent',
            targetX: TENT_POS.x,
            targetY: TENT_POS.y,
            speed: 320,
            damage: enemy.attack,
            isCrit: false,
            color: enemy.isBoss ? '#ff6bff' : '#ff9966',
            radius: enemy.isBoss ? 5.5 : 3.5,
          });
        }
      }
    } else {
      const dx = TENT_POS.x - enemy.x;
      const dy = TENT_POS.y - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;
      const step = effectiveSpeed * dt;
      enemy.x = clamp(enemy.x + (dx / dist) * step, LAYOUT.arenaLeft + 14, LAYOUT.arenaRight - 14);
      enemy.y = clamp(enemy.y + (dy / dist) * step, LAYOUT.arenaTop + 14, LAYOUT.arenaBottom - 14);
    }
  }

  // 5. 投射物结算
  const survivingProjectiles = [];
  for (const proj of state.projectiles) {
    if (proj.targetId !== 'tent') {
      if (proj.fromFriendly) {
        const target = state.enemies.find((e) => e.id === proj.targetId && e.hp > 0);
        if (target) {
          proj.targetX = target.x;
          proj.targetY = target.y;
        }
      } else {
        const target = state.units.find((u) => u.id === proj.targetId && u.hp > 0);
        if (target) {
          proj.targetX = target.x;
          proj.targetY = target.y;
        }
      }
    }

    const dx = proj.targetX - proj.x;
    const dy = proj.targetY - proj.y;
    const dist = Math.hypot(dx, dy);
    const step = proj.speed * dt;

    if (dist <= step + 8) {
      if (proj.fromFriendly) {
        const target = state.enemies.find((e) => e.id === proj.targetId && e.hp > 0);
        if (target) {
          if (proj.slowOnHit && proj.slowOnHit > 0) {
            target.slowRatio = Math.max(target.slowRatio, proj.slowOnHit);
            target.slowTimer = Math.max(target.slowTimer, 1.8);
          }
          damageEnemy(
            state,
            target,
            proj.damage,
            { isCrit: proj.isCrit, sourceUnitId: proj.sourceUnitId, sourceIsFoil: proj.sourceIsFoil },
            rng,
            emit
          );
          if (proj.splashRadius && proj.splashRatio) {
            const splashDmg = Math.max(4, Math.round(proj.damage * proj.splashRatio));
            for (const extra of [...state.enemies]) {
              if (extra.hp <= 0 || extra.id === target.id) continue;
              if (distSq(extra.x, extra.y, target.x, target.y) <= (proj.splashRadius + extra.radius) ** 2) {
                damageEnemy(
                  state,
                  extra,
                  splashDmg,
                  { isCrit: false, sourceUnitId: proj.sourceUnitId, sourceIsFoil: proj.sourceIsFoil },
                  rng,
                  emit
                );
              }
            }
            emit({
              type: 'mini_skill',
              x: target.x,
              y: target.y,
              radius: proj.splashRadius,
              label: '疾风散射',
              color: '#ffe066',
            });
          }
        }
      } else if (proj.targetId === 'tent') {
        damageTent(state, proj.damage, emit, rng);
      } else {
        const target = state.units.find((u) => u.id === proj.targetId && u.hp > 0);
        if (target) damageUnit(state, target, proj.damage, rng, emit);
      }
    } else {
      proj.x += (dx / dist) * step;
      proj.y += (dy / dist) * step;
      survivingProjectiles.push(proj);
    }
  }
  state.projectiles = survivingProjectiles;

  state.units = state.units.filter((u) => u.hp > 0);
  state.enemies = state.enemies.filter((e) => e.hp > 0);

  // 6. 磁吸自动收集金币
  const remainingPickups = [];
  for (const coin of state.pickups) {
    coin.age += dt;
    if (coin.age < 0.3) {
      coin.x += coin.vx * dt;
      coin.y += coin.vy * dt;
      coin.vx *= 0.9;
      coin.vy *= 0.9;
      remainingPickups.push(coin);
    } else {
      const dx = GOLD_HUD_TARGET.x - coin.x;
      const dy = GOLD_HUD_TARGET.y - coin.y;
      const dist = Math.hypot(dx, dy);
      const speed = 540 + coin.age * 460;
      if (dist <= speed * dt + 14 || coin.age > 1.7) {
        state.runGold += coin.amount;
        emit({ type: 'gold_gain', x: GOLD_HUD_TARGET.x, y: GOLD_HUD_TARGET.y + 12, amount: coin.amount, source: 'kill' });
      } else {
        coin.x += (dx / dist) * speed * dt;
        coin.y += (dy / dist) * speed * dt;
        remainingPickups.push(coin);
      }
    }
  }
  state.pickups = remainingPickups;
}
