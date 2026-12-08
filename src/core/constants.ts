/**
 * 逻辑坐标与 360° 中心主帐战场核心常量（纯数值，零 DOM 依赖）
 */

export const LOGICAL_WIDTH = 540;
export const LOGICAL_HEIGHT = 960;

export const LAYOUT = {
  hudBottom: 64,
  arenaLeft: 10,
  arenaRight: 530,
  arenaTop: 70,
  arenaBottom: 948,
} as const;

export const TENT_POS = {
  x: 270,
  y: 508,
} as const;

/** 与中心主帐关联的军需驿台坐标（需在技能树解锁「建造驿台」后建起） */
export const SUPPLY_TOWER_POS = {
  x: 334,
  y: 466,
} as const;

/** 额外防御建筑「箭塔」坐标槽位（需在技能树解锁「建造箭塔 / 双塔连弩」后依次建起） */
export const ARROW_TOWER_SLOTS = [
  { x: 206, y: 466 },
  { x: 206, y: 550 },
] as const;

export const TENT_RADIUS = 38;
export const SUPPLY_TOWER_RADIUS = 20;
export const ARROW_TOWER_RADIUS = 19;
export const GOLD_HUD_TARGET = { x: 280, y: 32 } as const;

export const BASE_TENT_HP = 360;
/** 初始 3 点军令，完成军功任务逐步提升上限 */
export const BASE_PACK_POINTS = 3;
/** V2：军需驿台开局默认自带，基础 15s 空投 1 包，升级可提速至 8.5s */
export const BASE_AIRDROP_INTERVAL = 15.0;
export const BASE_CARDS_PER_PACK = 1;
export const MAX_CARDS_PER_PACK = 3;
/** V2：少兵精锐化——初始伍长仅 5 人上限，随官职升级扩至 18 人终局上限 */
export const BASE_FRIENDLY_UNIT_CAP = 5;
export const BASE_SLASH_DAMAGE = 10;

export const MAX_BUILDINGS_ON_MAP = 8;
export const MAX_MAP_PACKS = 16;
export const MAX_SKILL_DROPS = 6;
export const SKILL_DROP_RADIUS = 24;
export const SKILL_DROP_LIFETIME = 16.0;
export const MAX_STAR_LEVEL = 5;
export const MAX_NORMAL_UNIT_STAR = 3;

export const PACK_TAPS_REQUIRED = 2;
export const PACK_HIT_RADIUS = 30;
export const PACK_DROP_DURATION = 0.34;
export const PACK_SWIPE_DISTANCE = 54;

export const SLASH_RADIUS = 38;
export const SLASH_COOLDOWN = 0.18;

export const FOIL_STAT_MULTIPLIER = 1.35;
/** V2 经济止血：闪卡不再额外印金币，专注战斗数值与收藏价值 */
export const FOIL_GOLD_BONUS = 0;
export const FOIL_SPELL_RADIUS_MULTIPLIER = 1.15;
/** V2 3合1升星阶跃：1★=1.0x, 2★=2.1x, 3★=3.2x（肉眼可见质变） */
export const STAR_STAT_STEP = 1.1;

export const OVERFLOW_UNIT_GOLD_REFUND = 0;
export const WAVE_PREP_DURATION = 2.0;
export const FIRST_WAVE_DELAY = 1.0;

/** V2 反堵门与控制抗性常量 */
export const KNOCKBACK_IMMUNE_DURATION = 3.5;
export const MAX_NORMAL_SLOW_RATIO = 0.35;
export const MAX_SKILL_SLOW_RATIO = 0.5;
export const MAX_RANGED_ATTACK_RANGE = 160;
export const MAX_GOLD_MULTIPLIER = 1.5;
/** V2：主城极慢自然修缮速度（1 血/秒，1 分钟仅回 60 点，不破坏攻防压迫感） */
export const TENT_PASSIVE_REGEN_PER_SEC = 1.0;
/** V2：战场掉落「城防修缮」卷轴单次为主城回复的最大生命比例 */
export const TENT_REPAIR_SCROLL_RATIO = 0.18;

export const LEGEND_PACK_PITY = 2;
export const FOIL_HARD_PITY_CARDS = 20;
export const PACK_CRIT_HARD_PITY = 30;
export const SECRET_HERO_CRIT_PITY = 3;
export const MAX_SIM_STEP = 0.05;
