import type { ChapterDef, WaveDef } from '../core/types';

export const WAVES_PER_CHAPTER = 5;
export const WAVES_PER_ROUND = WAVES_PER_CHAPTER;
export const TOTAL_CHAPTERS = 6;

const WAVE_GOLD_RATIOS = [0.1, 0.15, 0.22, 0.25, 0.28] as const;

interface ChapterBlueprint {
  id: number;
  name: string;
  bossName: string;
  bossId: string;
  subtitle: string;
  targetClearGold: number;
  hpScale: number;
  atkScale: number;
  vanguardId: string;
  rangedId: string;
  eliteId: string;
  fastId: string;
  counterId?: string;
}

const CHAPTER_BLUEPRINTS: readonly ChapterBlueprint[] = [
  {
    id: 1,
    name: '颍川讨黄巾',
    bossName: '天公将军·张角',
    bossId: 'boss_zhang_jiao',
    subtitle: '初出茅庐 · 5人小队破护法斩张角',
    targetClearGold: 160,
    hpScale: 1.0,
    atkScale: 1.0,
    vanguardId: 'yt_peasant',
    rangedId: 'yt_archer',
    eliteId: 'yt_brute',
    fastId: 'yt_peasant',
  },
  {
    id: 2,
    name: '虎牢战温侯',
    bossName: '无双温侯·魔吕布',
    bossId: 'boss_mo_lubu',
    subtitle: '西凉铁骑 + 火药死士 · 拼刀破招吕布',
    targetClearGold: 650,
    hpScale: 2.35,
    atkScale: 1.75,
    vanguardId: 'yt_raider',
    rangedId: 'yt_archer',
    eliteId: 'xl_cavalry',
    fastId: 'hs_bomber',
    counterId: 'xl_cavalry',
  },
  {
    id: 3,
    name: '官渡焚粮草',
    bossName: '西凉魔君·董卓',
    bossId: 'boss_dong_zhuo',
    subtitle: '霹雳投石车轰炸 · 破重甲禁吞兵',
    targetClearGold: 2600,
    hpScale: 5.2,
    atkScale: 2.85,
    vanguardId: 'yt_raider',
    rangedId: 'yt_mystic',
    eliteId: 'yj_catapult',
    fastId: 'hs_bomber',
    counterId: 'yj_catapult',
  },
  {
    id: 4,
    name: '长坂七进出',
    bossName: '鬼神战魔·魔吕布',
    bossId: 'boss_mo_lubu',
    subtitle: '毒雾禁疗 + 铁骑夹击 · 名将破阵',
    targetClearGold: 10500,
    hpScale: 11.5,
    atkScale: 4.5,
    vanguardId: 'xl_cavalry',
    rangedId: 'tp_poisoner',
    eliteId: 'yj_catapult',
    fastId: 'hs_bomber',
    counterId: 'tp_poisoner',
  },
  {
    id: 5,
    name: '赤壁借东风',
    bossName: '天公妖皇·张角',
    bossId: 'boss_zhang_jiao',
    subtitle: '南蛮藤甲抗物理 · 烈火雷暴焚营',
    targetClearGold: 42000,
    hpScale: 25.0,
    atkScale: 7.0,
    vanguardId: 'nm_rattan',
    rangedId: 'tp_poisoner',
    eliteId: 'yj_catapult',
    fastId: 'hs_bomber',
    counterId: 'nm_rattan',
  },
  {
    id: 6,
    name: '五丈原决战',
    bossName: '终局霸王·魔吕布',
    bossId: 'boss_mo_lubu',
    subtitle: '全反制精锐压境 · 决战定鼎天下',
    targetClearGold: 170000,
    hpScale: 55.0,
    atkScale: 10.8,
    vanguardId: 'nm_rattan',
    rangedId: 'tp_poisoner',
    eliteId: 'xl_cavalry',
    fastId: 'hs_bomber',
    counterId: 'yj_catapult',
  },
];

function buildChapterWaves(bp: ChapterBlueprint): readonly WaveDef[] {
  const isCh1 = bp.id === 1;
  const g = (idx: number) => Math.max(10, Math.round(bp.targetClearGold * WAVE_GOLD_RATIOS[idx]));

  return [
    {
      waveNumber: 1,
      title: `第${bp.id}章 · 先锋试探`,
      hpScale: Number((bp.hpScale * 0.85).toFixed(2)),
      atkScale: Number((bp.atkScale * 0.9).toFixed(2)),
      // 第 1 章第 1 波仅上下纵向长边来袭，避免左右侧翼弓手 1.4 秒偷城
      spawnEdges: isCh1 ? ['top', 'bottom'] : undefined,
      goldBudget: g(0),
      rewardGold: 0,
      groups: [
        { enemyId: bp.vanguardId, count: isCh1 ? 12 : 16, spawnInterval: isCh1 ? 0.82 : 0.65, delay: 0.2 },
        { enemyId: bp.rangedId, count: isCh1 ? 2 : 5, spawnInterval: 2.2, delay: 2.8 },
      ],
    },
    {
      waveNumber: 2,
      title: `第${bp.id}章 · 侧翼奇袭`,
      hpScale: Number((bp.hpScale * 0.96).toFixed(2)),
      atkScale: Number((bp.atkScale * 0.96).toFixed(2)),
      spawnEdges: isCh1 ? ['top', 'bottom', 'left'] : undefined,
      goldBudget: g(1),
      rewardGold: 0,
      groups: [
        { enemyId: bp.vanguardId, count: isCh1 ? 16 : 20, spawnInterval: 0.64, delay: 0 },
        { enemyId: bp.rangedId, count: isCh1 ? 5 : 8, spawnInterval: 1.65, delay: 1.4 },
        { enemyId: bp.eliteId, count: isCh1 ? 1 : 3, spawnInterval: 4.0, delay: 3.0 },
      ],
    },
    {
      waveNumber: 3,
      title: `第${bp.id}章 · 精英破阵`,
      hpScale: Number((bp.hpScale * 1.08).toFixed(2)),
      atkScale: Number((bp.atkScale * 1.04).toFixed(2)),
      goldBudget: g(2),
      rewardGold: 0,
      groups: [
        { enemyId: bp.fastId, count: isCh1 ? 18 : 24, spawnInterval: 0.56, delay: 0 },
        { enemyId: bp.eliteId, count: isCh1 ? 3 : 5, spawnInterval: 2.8, delay: 1.5 },
        { enemyId: bp.rangedId, count: isCh1 ? 6 : 9, spawnInterval: 1.45, delay: 1.8 },
      ],
    },
    {
      waveNumber: 4,
      title: `第${bp.id}章 · 大军压境`,
      hpScale: Number((bp.hpScale * 1.18).toFixed(2)),
      atkScale: Number((bp.atkScale * 1.12).toFixed(2)),
      goldBudget: g(3),
      rewardGold: 0,
      groups: [
        { enemyId: bp.fastId, count: isCh1 ? 22 : 28, spawnInterval: 0.48, delay: 0 },
        { enemyId: bp.rangedId, count: isCh1 ? 8 : 11, spawnInterval: 1.25, delay: 1.0 },
        { enemyId: bp.eliteId, count: isCh1 ? 4 : 6, spawnInterval: 2.4, delay: 1.8 },
      ],
    },
    {
      waveNumber: 5,
      title: `第${bp.id}章大BOSS · ${bp.bossName}`,
      isBossWave: true,
      hpScale: Number((bp.hpScale * 1.25).toFixed(2)),
      atkScale: Number((bp.atkScale * 1.2).toFixed(2)),
      goldBudget: g(4),
      rewardGold: 0,
      groups: [
        { enemyId: bp.vanguardId, count: isCh1 ? 14 : 20, spawnInterval: 0.65, delay: 0.2 },
        { enemyId: bp.bossId, count: 1, spawnInterval: 1.0, delay: 1.8 },
        { enemyId: bp.rangedId, count: isCh1 ? 6 : 9, spawnInterval: 1.5, delay: 2.2 },
        { enemyId: bp.eliteId, count: isCh1 ? 2 : 4, spawnInterval: 3.6, delay: 3.5 },
      ],
    },
  ];
}

export const CHAPTERS: readonly ChapterDef[] = CHAPTER_BLUEPRINTS.map((bp) => ({
  id: bp.id,
  name: bp.name,
  bossName: bp.bossName,
  subtitle: bp.subtitle,
  targetClearGold: bp.targetClearGold,
  hpScale: bp.hpScale,
  atkScale: bp.atkScale,
  waves: buildChapterWaves(bp),
}));

export function getChapterDef(chapterId: number): ChapterDef {
  const clamped = Math.max(1, Math.min(CHAPTERS.length, Math.floor(chapterId)));
  return CHAPTERS[clamped - 1];
}

export function getChapterWaveDef(chapterId: number, waveNumber: number): WaveDef {
  const chapter = getChapterDef(chapterId);
  const idx = Math.max(0, Math.min(chapter.waves.length - 1, waveNumber - 1));
  return chapter.waves[idx];
}

/** 兼容入口：按第 1~6 章依次映射波次 */
export function getEndlessWaveDef(waveNumber: number): WaveDef {
  const chapterId = Math.min(
    CHAPTERS.length,
    Math.floor((Math.max(1, waveNumber) - 1) / WAVES_PER_CHAPTER) + 1
  );
  const waveInChapter = ((Math.max(1, waveNumber) - 1) % WAVES_PER_CHAPTER) + 1;
  return getChapterWaveDef(chapterId, waveInChapter);
}
