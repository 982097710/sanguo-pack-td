import { getEnemyDef } from '../data/enemies';
import { getChapterDef, WAVES_PER_CHAPTER } from '../data/waves';
import { FIRST_WAVE_DELAY, WAVE_PREP_DURATION } from './constants';
import type { GameEvent, GameState, WaveDef, WaveRuntimeState } from './types';

export type WaveProvider = (waveNumber: number, chapterId?: number) => WaveDef;

export type WaveStepResult = 'none' | 'wave_cleared' | 'chapter_cleared';

export function buildWaveRuntime(
  waveNumber: number,
  getWave: WaveProvider,
  prepDuration: number,
  chapterId = 1
): WaveRuntimeState {
  const chapter = getChapterDef(chapterId);
  const waveDef = getWave(waveNumber, chapter.id);
  const hpScale = waveDef.hpScale ?? 1;
  const atkScale = waveDef.atkScale ?? 1;

  // 若配置了本波严格金币池，按各兵种基础权重比例平摊，彻底锁死单局经济天花板
  let rawWeightSum = 0;
  for (const group of waveDef.groups) {
    const def = getEnemyDef(group.enemyId);
    const weight = def.isBoss ? 12 : def.isElite ? 3.5 : 1;
    rawWeightSum += weight * group.count;
  }

  const tasks = waveDef.groups.map((group) => {
    const def = getEnemyDef(group.enemyId);
    const weight = def.isBoss ? 12 : def.isElite ? 3.5 : 1;
    const goldOverride =
      waveDef.goldBudget && rawWeightSum > 0
        ? Math.max(1, Math.round((waveDef.goldBudget * weight) / rawWeightSum))
        : undefined;
    return {
      enemyId: group.enemyId,
      remaining: group.count,
      spawnInterval: group.spawnInterval,
      timer: group.delay,
      hpScale,
      atkScale,
      goldOverride,
      spawnEdges: waveDef.spawnEdges,
    };
  });

  const totalToSpawn = waveDef.groups.reduce((sum, g) => sum + g.count, 0);

  return {
    chapterId: chapter.id,
    chapterName: chapter.name,
    totalWavesInChapter: WAVES_PER_CHAPTER,
    waveNumber: waveDef.waveNumber,
    roundNumber: chapter.id,
    waveInRound: waveNumber,
    wavesPerRound: WAVES_PER_CHAPTER,
    waveTitle: waveDef.title,
    isBossWave: Boolean(waveDef.isBossWave),
    inPrep: prepDuration > 0,
    prepTimer: Math.max(0, prepDuration),
    tasks,
    totalToSpawn,
    spawnedCount: 0,
    killedInWave: 0,
    rewardGold: 0,
  };
}

export function createInitialWaveState(
  getWave: WaveProvider,
  chapterId = 1
): WaveRuntimeState {
  return buildWaveRuntime(1, getWave, FIRST_WAVE_DELAY, chapterId);
}

/**
 * V2 章节 5 波调度器：
 * - 第 1~4 波清场无缝进入下一波；
 * - 第 5 波（守关大 Boss）清场后返回 'chapter_cleared'，触发凯旋结算与首通虎符解锁！
 */
export function stepWaveScheduler(
  state: GameState,
  dt: number,
  getWave: WaveProvider,
  spawnEnemyFromEdge: (
    enemyId: string,
    hpScale: number,
    atkScale: number,
    goldOverride?: number,
    spawnEdges?: readonly ('top' | 'bottom' | 'left' | 'right')[]
  ) => void,
  emit: (event: GameEvent) => void
): WaveStepResult {
  const wave = state.wave;

  if (wave.inPrep) {
    wave.prepTimer -= dt;
    if (wave.prepTimer <= 0) {
      wave.inPrep = false;
      wave.prepTimer = 0;
      emit({
        type: 'wave_started',
        waveNumber: wave.waveNumber,
        title: wave.waveTitle,
        isBossWave: wave.isBossWave,
      });
    }
    return 'none';
  }

  for (const task of wave.tasks) {
    if (task.remaining <= 0) continue;
    task.timer -= dt;
    while (task.remaining > 0 && task.timer <= 0) {
      spawnEnemyFromEdge(
        task.enemyId,
        task.hpScale,
        task.atkScale,
        task.goldOverride,
        task.spawnEdges
      );
      task.remaining -= 1;
      wave.spawnedCount += 1;
      task.timer += task.spawnInterval;
    }
  }

  const allSpawned = wave.tasks.every((task) => task.remaining <= 0);
  if (allSpawned && state.enemies.length === 0) {
    emit({
      type: 'wave_cleared',
      waveNumber: wave.waveNumber,
      rewardGold: 0,
    });

    if (wave.waveNumber >= wave.totalWavesInChapter) {
      return 'chapter_cleared';
    }

    state.wave = buildWaveRuntime(
      wave.waveNumber + 1,
      getWave,
      WAVE_PREP_DURATION,
      wave.chapterId
    );
    return 'wave_cleared';
  }

  return 'none';
}
