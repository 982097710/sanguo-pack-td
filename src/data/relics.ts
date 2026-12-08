import type { RelicDef, RelicId } from '../core/types';

/**
 * V2-C 传世宝物（击败第 1~6 章守关大 Boss 首通解锁，战前最多佩戴 2 件定制流派底色）
 */
export const RELICS: readonly RelicDef[] = [
  {
    id: 'relic_taiping',
    name: '太平要术',
    chapterUnlock: 1,
    color: '#57eb87',
    shortText: '卷轴掉率+12% · 放卷轴修城+25血',
    description: '首通第1章解锁：战场卷轴掉率 +12%，每次释放卷轴为主城修复 25 点生命。',
  },
  {
    id: 'relic_fangtian',
    name: '方天画戟',
    chapterUnlock: 2,
    color: '#ff5964',
    shortText: '少兵精锐(<=6人)全军伤+35% 暴+10%',
    description: '首通第2章解锁：场上友军不多于 6 人时，全军攻击 +35%、暴击率 +10%。',
  },
  {
    id: 'relic_baima',
    name: '白马银鞍',
    chapterUnlock: 3,
    color: '#5ce1ff',
    shortText: '全军移速+20% · 远程攻速+15%',
    description: '首通第3章解锁：全军移动速度 +20%，所有远程兵种攻速 +15%。',
  },
  {
    id: 'relic_qinggang',
    name: '青釭宝剑',
    chapterUnlock: 4,
    color: '#ffe066',
    shortText: '划砍无视物抗/藤甲 · 伤害+40%',
    description: '首通第4章解锁：手指划砍无视藤甲/重甲减伤，且划砍伤害 +40%。',
  },
  {
    id: 'relic_jiaowei',
    name: '焦尾古琴',
    chapterUnlock: 5,
    color: '#ff8a3d',
    shortText: '火焰与灼烧伤害+45% · 持续+2.5s',
    description: '首通第5章解锁：所有火海与灼烧伤害 +45%，火域持续时间延长 2.5 秒。',
  },
  {
    id: 'relic_yuxi',
    name: '传国玉玺',
    chapterUnlock: 6,
    color: '#ffd44d',
    shortText: '开局军令+2⚡ · 阵营军旗门槛-1',
    description: '首通第6章解锁：战前军令上限 +2⚡，所有阵营战旗激活人数需求 -1。',
  },
];

export const RELIC_MAP: Readonly<Record<RelicId, RelicDef>> = Object.fromEntries(
  RELICS.map((r) => [r.id, r])
) as Readonly<Record<RelicId, RelicDef>>;

export function getRelicDef(id: RelicId): RelicDef {
  return RELIC_MAP[id];
}

export const MAX_RELIC_LEVEL = 5;
export const RELIC_REFINE_COSTS = [0, 3000, 8000, 20000, 50000] as const;

export function getRelicRefineCost(currentLevel: number): number | null {
  const lv = Math.max(1, Math.floor(currentLevel || 1));
  if (lv >= MAX_RELIC_LEVEL) return null;
  return RELIC_REFINE_COSTS[lv] ?? null;
}

export interface RelicScaledStats {
  /** 太平要术：卷轴掉率 & 释放修城回血 */
  taipingScrollChance: number;
  taipingTentHeal: number;
  /** 方天画戟：少兵精锐增伤 & 暴击率 */
  fangtianAtkBonus: number;
  fangtianCritBonus: number;
  /** 白马银鞍：移速加成 & 远程攻速加成 */
  baimaMoveBonus: number;
  baimaRangedHaste: number;
  /** 青釭宝剑：划砍增伤 */
  qinggangSlashBonus: number;
  /** 焦尾古琴：火焰伤害加成 & 火域延长时间 */
  jiaoweiFireBonus: number;
  jiaoweiDurationBonus: number;
  /** 传国玉玺：开局军令 & 高精炼全军攻伤 */
  yuxiPackPoints: number;
  yuxiSynergyAtkBonus: number;
}

export function getRelicScaledStats(level: number): RelicScaledStats {
  const idx = Math.max(0, Math.min(MAX_RELIC_LEVEL - 1, Math.floor(level || 1) - 1));
  return {
    taipingScrollChance: [0.12, 0.16, 0.2, 0.25, 0.3][idx],
    taipingTentHeal: [25, 40, 55, 75, 100][idx],
    fangtianAtkBonus: [0.35, 0.5, 0.65, 0.85, 1.1][idx],
    fangtianCritBonus: [0.1, 0.14, 0.18, 0.22, 0.28][idx],
    baimaMoveBonus: [0.2, 0.25, 0.3, 0.36, 0.42][idx],
    baimaRangedHaste: [0.15, 0.22, 0.3, 0.38, 0.48][idx],
    qinggangSlashBonus: [0.4, 0.6, 0.85, 1.15, 1.5][idx],
    jiaoweiFireBonus: [0.45, 0.65, 0.9, 1.2, 1.55][idx],
    jiaoweiDurationBonus: [2.5, 3.2, 4.0, 4.8, 5.8][idx],
    yuxiPackPoints: [2, 3, 4, 5, 6][idx],
    yuxiSynergyAtkBonus: [0, 0, 0, 0.1, 0.2][idx],
  };
}

export function getRelicForChapter(chapterId: number): RelicDef | undefined {
  return RELICS.find((r) => r.chapterUnlock === chapterId);
}
