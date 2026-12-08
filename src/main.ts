import './style.css';
import { SoundEngine } from './audio/sfx';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './core/constants';
import { GameEngine } from './core/engine';
import { getAllBranchProgress, pickSmartBranchNodeId } from './core/meta';
import { clearSave, SAVE_KEY } from './core/storage';
import type { GameEvent } from './core/types';
import { InputController } from './render/input';
import { connectMappHost } from './render/mappHost';
import { GameRenderer } from './render/renderer';
import { setThemeStorageAdapter, THEME_STORAGE_KEY } from './render/themes';
import { VfxManager } from './render/vfx';

function dispatchAudioForEvent(sound: SoundEngine, event: GameEvent): void {
  switch (event.type) {
    case 'pack_dropped':
      sound.playPackDrop();
      break;
    case 'pack_tap':
      sound.playPackTap(event.taps);
      break;
    case 'pack_opened':
      sound.playPackRip(event.hasFoil, event.isCrit, event.hasSecret);
      break;
    case 'slash':
      sound.playSlash(event.hits);
      break;
    case 'damage':
      if (!event.isFriendlyTarget && !event.isBurn) {
        sound.playHit(event.isCrit);
      }
      break;
    case 'spell_fire':
      sound.playFireCast();
      break;
    case 'skill_triggered':
      if (event.skillId === 'fire_storm') sound.playFireCast();
      else if (event.skillId === 'war_drum' || event.skillId === 'tent_repair') sound.playPromote();
      else sound.playLightning();
      break;
    case 'bagua_strike':
    case 'boss_lightning':
      sound.playLightning();
      break;
    case 'unit_promoted':
    case 'unit_star_up':
      sound.playPromote();
      break;
    case 'gold_gain':
      sound.playCoin();
      break;
    case 'tent_hit':
      sound.playTentHit();
      break;
    case 'wave_started':
      if (event.isBossWave) sound.playBossWarn();
      break;
    case 'upgrade_bought':
      sound.playUpgrade(event.isSynergy);
      break;
    case 'battle_settled':
      sound.playSettled();
      break;
    default:
      break;
  }
}

async function bootstrap(): Promise<void> {
  const mappHost = await connectMappHost([SAVE_KEY, THEME_STORAGE_KEY]);
  setThemeStorageAdapter(mappHost.storage);

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    await mappHost.notifyReady();
    return;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    await mappHost.notifyReady();
    return;
  }

  // V2：默认保留玩家跨局持久化进度；仅当 URL 携带 ?reset=1 时才清空存档从零重开
  const storage = mappHost.storage;
  if (!mappHost.isMapp && window.location.search.includes('reset=1')) {
    clearSave(storage);
  }
  const engine = new GameEngine({ storage });
  const sound = new SoundEngine();
  const vfx = new VfxManager();
  const renderer = new GameRenderer();
  const input = new InputController(canvas, engine, sound, vfx);

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  window.addEventListener('resize', resize);
  resize();

  let lastTimestamp = performance.now();
  let frameId = 0;

  const onVisibilityChange = () => {
    if (!document.hidden) {
      lastTimestamp = performance.now();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const cleanup = () => {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    sound.close();
  };
  window.addEventListener('pagehide', cleanup);

  // 先完成首次渲染并通知宿主就绪，不等待音频激活
  renderer.render(ctx, engine.getState(), vfx, input.ui, sound.isMuted(), 0);
  await mappHost.notifyReady();

  const frame = (now: number) => {
    if (document.hidden) {
      lastTimestamp = now;
      frameId = requestAnimationFrame(frame);
      return;
    }
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTimestamp) / 1000));
    lastTimestamp = now;

    engine.step(rawDt);

    const events = engine.drainEvents();
    for (const event of events) {
      if (event.type === 'battle_settled') {
        const save = engine.getState().save;
        const progress = getAllBranchProgress(save);
        const cur = progress.find((b) => b.branch === input.ui.activeBranch);
        if (!cur || cur.affordableCount === 0) {
          const ready = progress.find((b) => b.affordableCount > 0);
          if (ready) input.ui.activeBranch = ready.branch;
        }
        input.ui.selectedUpgradeId = pickSmartBranchNodeId(save, input.ui.activeBranch);
      }
      vfx.ingestEvent(event);
      dispatchAudioForEvent(sound, event);
    }

    vfx.update(rawDt);
    renderer.render(ctx, engine.getState(), vfx, input.ui, sound.isMuted(), rawDt);
    frameId = requestAnimationFrame(frame);
  };

  frameId = requestAnimationFrame(frame);
}

void bootstrap();
