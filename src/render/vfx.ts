import type { GameEvent, MeleeAttackKind } from '../core/types';
import { getUpgradeNodeDef, UPGRADE_BRANCH_MAP } from '../data/tech';
import { getBranchNodeRect } from './layout';

export interface MeleeAttackAnim {
  attackerId: number;
  kind: MeleeAttackKind;
  dirX: number;
  dirY: number;
  age: number;
  duration: number;
}

export interface MeleeAnimPose {
  useAttackFrame: boolean;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  facing: 1 | -1;
}

export interface MeleeSwingVfx {
  kind: MeleeAttackKind;
  fromFriendly: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  angle: number;
  radius: number;
  age: number;
  duration: number;
  isCrit: boolean;
  isFoil: boolean;
}

export interface NodePopAnim {
  age: number;
  duration: number;
  isSynergy: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  age: number;
  duration: number;
  isCrit?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  duration: number;
  gravity: number;
  rotation: number;
  vRot: number;
  shape: 'circle' | 'rect';
}

export type ShockRingStyle = 'ring' | 'explosion' | 'bagua' | 'heal' | 'thorns' | 'shield' | 'blood';

export interface ShockRing {
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  color: string;
  lineWidth: number;
  age: number;
  duration: number;
  style?: ShockRingStyle;
}

export interface SlashSegmentVfx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  age: number;
  duration: number;
  bright: boolean;
}

export interface LightningBoltVfx {
  x: number;
  y: number;
  color: string;
  age: number;
  duration: number;
  points: Array<{ x: number; y: number }>;
}

export interface BannerVfx {
  title: string;
  subtitle: string;
  isBoss: boolean;
  age: number;
  duration: number;
}

/**
 * 纯表现层 VFX 特效池：消费 core 发出的 GameEvent 驱动拆包爆裂、像素火花、暴击弹字、刀光与平滑震屏
 */
export class VfxManager {
  public texts: FloatingText[] = [];
  public particles: Particle[] = [];
  public rings: ShockRing[] = [];
  public slashes: SlashSegmentVfx[] = [];
  public meleeSwings: MeleeSwingVfx[] = [];
  public meleeAnims = new Map<number, MeleeAttackAnim>();
  public bolts: LightningBoltVfx[] = [];
  public uiParticles: Particle[] = [];
  public uiRings: ShockRing[] = [];
  public nodePopAnims = new Map<string, NodePopAnim>();
  public banner: BannerVfx | null = null;
  public shakeTime = 0;
  public shakeMagnitude = 0;
  private shakeClock = 0;
  private shakeDuration = 0.001;

  public clear(): void {
    this.texts = [];
    this.particles = [];
    this.rings = [];
    this.slashes = [];
    this.meleeSwings = [];
    this.meleeAnims.clear();
    this.bolts = [];
    this.uiParticles = [];
    this.uiRings = [];
    this.nodePopAnims.clear();
    this.banner = null;
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.shakeClock = 0;
    this.shakeDuration = 0.001;
  }

  /**
   * 基于 trauma^2 与双频正弦的平滑镜头震动（告别逐帧随机抖动噪点）
   */
  public getShakeOffset(): { x: number; y: number } {
    if (this.shakeTime <= 0 || this.shakeMagnitude <= 0) {
      return { x: 0, y: 0 };
    }
    const t = Math.min(1, this.shakeTime / Math.max(0.05, this.shakeDuration));
    const amp = this.shakeMagnitude * t * t;
    return {
      x: Math.sin(this.shakeClock * 42) * amp,
      y: Math.sin(this.shakeClock * 57 + 1.3) * amp * 0.8,
    };
  }

  /**
   * 查询近战单位当前攻击动作姿态（三段式前冲/定格出招帧/回弹）
   */
  public getMeleeAnimPose(attackerId: number): MeleeAnimPose | null {
    const anim = this.meleeAnims.get(attackerId);
    if (!anim || anim.age >= anim.duration) return null;

    const t = anim.age / anim.duration;
    let lunge: number;
    if (t < 0.22) {
      lunge = Math.sin((t / 0.22) * (Math.PI / 2));
    } else if (t < 0.48) {
      lunge = 1 - ((t - 0.22) / 0.26) * 0.14;
    } else {
      const r = (t - 0.48) / 0.52;
      lunge = 0.86 * (1 - r) * (1 - r);
    }

    const maxDist =
      anim.kind === 'cleave'
        ? 12
        : anim.kind === 'smash' || anim.kind === 'thrust'
          ? 11
          : anim.kind === 'heavy' || anim.kind === 'twin'
            ? 10
            : 9;
    const facing: 1 | -1 = anim.dirX >= 0 ? 1 : -1;
    const tiltFactor =
      anim.kind === 'cleave' || anim.kind === 'smash' || anim.kind === 'heavy' ? 0.24 : 0.15;

    return {
      useAttackFrame: t < 0.68,
      offsetX: anim.dirX * maxDist * lunge,
      offsetY: anim.dirY * maxDist * lunge,
      rotation: facing * tiltFactor * lunge,
      scaleX: 1 + lunge * 0.2,
      scaleY: 1 - lunge * 0.11,
      facing,
    };
  }

  public getNodePopScale(upgradeId: string): number {
    const anim = this.nodePopAnims.get(upgradeId);
    if (!anim || anim.age >= anim.duration) return 1;
    const t = anim.age / anim.duration;
    const peak = anim.isSynergy ? 0.13 : 0.085;
    if (t < 0.3) {
      return 1 + peak * Math.sin((t / 0.3) * (Math.PI / 2));
    }
    const settle = (t - 0.3) / 0.7;
    return 1 + peak * Math.cos(settle * Math.PI * 1.5) * (1 - settle);
  }

  public spawnUiParticles(
    x: number,
    y: number,
    count: number,
    colors: string[],
    opts: { speedMin?: number; speedMax?: number; gravity?: number; size?: number; shape?: 'circle' | 'rect' } = {}
  ): void {
    const speedMin = opts.speedMin ?? 55;
    const speedMax = opts.speedMax ?? 180;
    const gravity = opts.gravity ?? 70;
    const baseSize = opts.size ?? 4.5;
    const shape = opts.shape ?? 'rect';

    for (let i = 0; i < count; i += 1) {
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.uiParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        size: baseSize * (0.75 + Math.random() * 0.65),
        color: colors[i % colors.length],
        age: 0,
        duration: 0.36 + Math.random() * 0.28,
        gravity,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 11,
        shape,
      });
    }
  }

  public triggerShake(magnitude: number, duration = 0.18): void {
    if (magnitude >= this.shakeMagnitude || this.shakeTime <= 0) {
      this.shakeMagnitude = magnitude;
      this.shakeTime = Math.max(this.shakeTime, duration);
      this.shakeDuration = Math.max(this.shakeTime, duration);
    }
  }

  public addSlashTrail(x1: number, y1: number, x2: number, y2: number, bright = false): void {
    this.slashes.push({ x1, y1, x2, y2, age: 0, duration: 0.22, bright });
  }

  public spawnParticles(
    x: number,
    y: number,
    count: number,
    colors: string[],
    opts: { speedMin?: number; speedMax?: number; gravity?: number; size?: number; shape?: 'circle' | 'rect' } = {}
  ): void {
    const speedMin = opts.speedMin ?? 55;
    const speedMax = opts.speedMax ?? 180;
    const gravity = opts.gravity ?? 120;
    const baseSize = opts.size ?? 4;
    const shape = opts.shape ?? 'rect';

    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (gravity > 0 ? 35 : 0),
        size: baseSize * (0.7 + Math.random() * 0.7),
        color: colors[i % colors.length],
        age: 0,
        duration: 0.3 + Math.random() * 0.32,
        gravity,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        shape,
      });
    }
  }

  private spawnLightningBolt(x: number, y: number, color: string): void {
    const pts: Array<{ x: number; y: number }> = [];
    const segments = 6;
    const topY = Math.max(70, y - 200);
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const jitter = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * 30;
      pts.push({ x: x + jitter, y: topY + (y - topY) * t });
    }
    this.bolts.push({ x, y, color, age: 0, duration: 0.28, points: pts });
  }

  public ingestEvent(event: GameEvent): void {
    switch (event.type) {
      case 'damage': {
        if (this.texts.length > 65) this.texts.shift();
        const color = event.isFriendlyTarget
          ? '#ff6b78'
          : event.isCrit
            ? '#ffe04d'
            : event.isBurn
              ? '#ff9436'
              : '#ffffff';
        this.texts.push({
          x: event.x + (Math.random() - 0.5) * 16,
          y: event.y - 6,
          vy: event.isCrit ? -58 : -38,
          text: event.isCrit ? `${event.amount}!` : `${event.amount}`,
          color,
          size: event.isCrit ? 17 : 12,
          age: 0,
          duration: event.isCrit ? 0.78 : 0.52,
          isCrit: event.isCrit,
        });
        if (!event.isFriendlyTarget && !event.isBurn && this.particles.length < 140) {
          this.spawnParticles(
            event.x,
            event.y,
            event.isCrit ? 5 : 2,
            event.isCrit ? ['#ffe04d', '#ffffff', '#ff9436'] : ['#ffd8a8', '#e64949'],
            { speedMin: 35, speedMax: 105, gravity: 150, size: event.isCrit ? 4 : 3, shape: 'rect' }
          );
        }
        break;
      }
      case 'pack_dropped': {
        const ringColor =
          event.tier === 'legend' ? '#ffd44d' : event.tier === 'elite' ? '#70c4ff' : '#e0b468';
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 46,
          endRadius: 16,
          color: ringColor,
          lineWidth: 2.8,
          age: 0,
          duration: 0.34,
        });
        break;
      }
      case 'pack_tap': {
        this.spawnParticles(event.x, event.y - 6, 8, ['#f5d487', '#e6c178', '#fff5d6'], {
          speedMin: 55,
          speedMax: 145,
          gravity: 165,
          size: 4.5,
          shape: 'rect',
        });
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 12,
          endRadius: 36,
          color: '#ffe08a',
          lineWidth: 2.4,
          age: 0,
          duration: 0.2,
        });
        break;
      }
      case 'pack_opened': {
        const palette = event.hasSecret
          ? ['#ff6be6', '#ffe066', '#6ceeff', '#ffffff', '#c84bff']
          : event.isCrit || event.hasFoil
            ? ['#ffe066', '#ff8fe0', '#6ceeff', '#ffffff', '#f2b84b']
            : event.tier === 'legend'
              ? ['#ffd166', '#ff7b3b', '#fff5cc']
              : event.tier === 'elite'
                ? ['#70c4ff', '#8ef5d0', '#ffe066']
                : ['#f3d285', '#c88c42', '#efe1c4'];
        const count = event.hasSecret ? 48 : event.isCrit ? 40 : event.hasFoil ? 34 : 20;
        this.spawnParticles(event.x, event.y, count, palette, {
          speedMin: event.isCrit ? 105 : 85,
          speedMax: event.isCrit ? 290 : 250,
          gravity: 175,
          size: event.isCrit ? 6.2 : 5.5,
          shape: 'rect',
        });
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 10,
          endRadius: event.hasSecret ? 132 : event.isCrit ? 114 : event.hasFoil ? 96 : 66,
          color: event.hasSecret ? '#ff6be6' : event.isCrit || event.hasFoil ? '#ffe066' : palette[0],
          lineWidth: event.isCrit ? 5.2 : event.hasFoil ? 4.5 : 3.2,
          age: 0,
          duration: event.isCrit ? 0.48 : 0.38,
        });
        if (event.isCrit) {
          this.rings.push({
            x: event.x,
            y: event.y,
            startRadius: 20,
            endRadius: 82,
            color: '#6ceeff',
            lineWidth: 3.4,
            age: 0,
            duration: 0.36,
          });
          this.texts.push({
            x: event.x,
            y: event.y - 34,
            vy: -48,
            text: `⚡ 卡包暴击 ×${event.cards.length}!`,
            color: '#ffe055',
            size: 17,
            age: 0,
            duration: 1.35,
            isCrit: true,
          });
        }
        if (event.hasSecret && event.secretNames.length > 0) {
          this.banner = {
            title: `★ 隐藏降临 · ${event.secretNames.join(' / ')} ★`,
            subtitle: 'SECRET',
            isBoss: true,
            age: 0,
            duration: 2.2,
          };
        }
        this.triggerShake(event.hasSecret ? 9 : event.isCrit ? 7.5 : event.hasFoil ? 6.2 : 3.4, 0.26);
        break;
      }
      case 'card_spawned': {
        const label =
          event.kind === 'star_up'
            ? `★${event.star} ${event.name}!`
            : event.kind === 'spell'
              ? `${event.isFoil ? '✦' : ''}${event.name}!`
              : event.kind === 'refund'
                ? '满编全军回血'
                : event.isSecret
                  ? `★隐藏 ${event.name}!`
                  : `${event.isFoil ? '✦闪 ' : '+'}${event.name}`;
        this.texts.push({
          x: event.x + (Math.random() - 0.5) * 18,
          y: event.y - 20,
          vy: -40,
          text: label,
          color: event.isSecret
            ? '#ff88f5'
            : event.isFoil
              ? '#ffe055'
              : event.kind === 'spell'
                ? '#ff8547'
                : '#a8ffbc',
          size: event.isSecret ? 16 : event.isFoil ? 15 : 13,
          age: 0,
          duration: event.isSecret ? 1.35 : 1.05,
          isCrit: Boolean(event.isSecret || event.isFoil || event.kind === 'star_up'),
        });
        break;
      }
      case 'unit_promoted': {
        this.texts.push({
          x: event.x,
          y: event.y - 24,
          vy: -44,
          text: `晋升·${event.toName}!`,
          color: '#ffe055',
          size: 16,
          age: 0,
          duration: 1.15,
          isCrit: true,
        });
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 8,
          endRadius: 50,
          color: '#ffe066',
          lineWidth: 3.5,
          age: 0,
          duration: 0.45,
        });
        break;
      }
      case 'unit_star_up': {
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 10,
          endRadius: 58,
          color: '#ffb84d',
          lineWidth: 4,
          age: 0,
          duration: 0.48,
        });
        this.spawnParticles(event.x, event.y, 18, ['#ffe066', '#ffb84d', '#ffffff'], {
          speedMin: 55,
          speedMax: 160,
          gravity: 25,
          shape: 'rect',
        });
        break;
      }
      case 'melee_attack': {
        const dx = event.targetX - event.x;
        const dy = event.targetY - event.y;
        const dist = Math.hypot(dx, dy) || 1;
        const dirX = dx / dist;
        const dirY = dy / dist;
        const angle = Math.atan2(dy, dx);

        const animDuration =
          event.kind === 'cleave' || event.kind === 'smash'
            ? 0.28
            : event.kind === 'heavy' || event.kind === 'slash'
              ? 0.24
              : 0.21;
        this.meleeAnims.set(event.attackerId, {
          attackerId: event.attackerId,
          kind: event.kind,
          dirX,
          dirY,
          age: 0,
          duration: animDuration,
        });

        if (this.meleeSwings.length > 48) this.meleeSwings.shift();
        const swingDuration =
          event.kind === 'cleave' ? 0.24 : event.kind === 'smash' || event.kind === 'heavy' ? 0.22 : 0.18;
        this.meleeSwings.push({
          kind: event.kind,
          fromFriendly: event.fromFriendly,
          x: event.x,
          y: event.y,
          targetX: event.targetX,
          targetY: event.targetY,
          angle,
          radius: event.radius ?? (event.kind === 'smash' ? 32 : event.kind === 'heavy' ? 30 : 26),
          age: 0,
          duration: swingDuration,
          isCrit: Boolean(event.isCrit),
          isFoil: Boolean(event.isFoil),
        });

        if (event.kind === 'smash' && this.particles.length < 150) {
          this.spawnParticles(event.targetX, event.targetY, 6, ['#ff8f42', '#ffd166', '#8c6d54'], {
            speedMin: 40,
            speedMax: 120,
            gravity: 160,
            size: 3.5,
            shape: 'rect',
          });
        } else if (event.kind === 'cleave' && this.particles.length < 150) {
          this.spawnParticles(
            event.targetX,
            event.targetY,
            8,
            event.isFoil ? ['#ffe066', '#98ffda', '#ffffff'] : ['#68f5a8', '#d9ffeb', '#ffe066'],
            { speedMin: 55, speedMax: 155, gravity: 40, size: 4, shape: 'rect' }
          );
        }
        break;
      }
      case 'cleave': {
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 14,
          endRadius: event.radius,
          color: event.isFoil ? '#ffe066' : '#64f5a8',
          lineWidth: 4,
          age: 0,
          duration: 0.24,
        });
        break;
      }
      case 'thorns': {
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 12,
          endRadius: event.radius,
          color: '#ff6e38',
          lineWidth: 2.8,
          age: 0,
          duration: 0.28,
          style: 'thorns',
        });
        break;
      }
      case 'spell_fire': {
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 16,
          endRadius: event.radius,
          color: event.isFoil ? '#ffe066' : '#ff6330',
          lineWidth: 5,
          age: 0,
          duration: 0.42,
          style: 'explosion',
        });
        this.spawnParticles(
          event.x,
          event.y,
          26,
          event.isFoil ? ['#ffe066', '#ff9233', '#ffffff'] : ['#ff5326', '#ff9f1c', '#ffe066'],
          { speedMin: 50, speedMax: 210, gravity: -30, size: 5, shape: 'rect' }
        );
        this.triggerShake(5.5, 0.22);
        break;
      }
      case 'bagua_strike': {
        // Thunder Loop 双重回响锯齿像素落雷
        this.spawnLightningBolt(event.x, event.y, '#64ebff');
        this.spawnLightningBolt(event.x - 10, event.y + 4, '#9ef5ff');
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 16,
          endRadius: event.radius,
          color: '#64ebff',
          lineWidth: 3.6,
          age: 0,
          duration: 0.44,
          style: 'bagua',
        });
        break;
      }
      case 'skill_dropped': {
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 8,
          endRadius: 34,
          color: '#ffe066',
          lineWidth: 2.6,
          age: 0,
          duration: 0.34,
        });
        this.spawnParticles(event.x, event.y, 10, ['#ffe066', '#8cf5ff', '#ffffff'], {
          speedMin: 30,
          speedMax: 110,
          gravity: 30,
          size: 3.5,
          shape: 'rect',
        });
        break;
      }
      case 'skill_triggered': {
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 14,
          endRadius: event.radius,
          color: event.color,
          lineWidth: 4.5,
          age: 0,
          duration: 0.42,
        });
        this.spawnParticles(event.x, event.y, 20, [event.color, '#ffffff', '#ffe066'], {
          speedMin: 55,
          speedMax: 190,
          gravity: -15,
          size: 4.5,
          shape: 'rect',
        });
        this.texts.push({
          x: event.x,
          y: event.y - 28,
          vy: -38,
          text: event.label,
          color: event.color,
          size: 15,
          age: 0,
          duration: 1.05,
          isCrit: true,
        });
        this.triggerShake(4.8, 0.2);
        break;
      }
      case 'boss_lightning': {
        this.spawnLightningBolt(event.x, event.y, '#e37aff');
        this.spawnLightningBolt(event.x + 10, event.y - 3, '#f0a6ff');
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 12,
          endRadius: event.radius,
          color: '#e37aff',
          lineWidth: 4.2,
          age: 0,
          duration: 0.4,
          style: 'bagua',
        });
        this.triggerShake(5.2, 0.2);
        break;
      }
      case 'boss_summon': {
        this.texts.push({
          x: event.x,
          y: event.y - 30,
          vy: -32,
          text: '黄巾聚众!',
          color: '#ffd44d',
          size: 14,
          age: 0,
          duration: 0.95,
          isCrit: true,
        });
        break;
      }
      case 'slash': {
        this.addSlashTrail(event.x1, event.y1, event.x2, event.y2, event.hits > 0);
        if (event.hits > 0) {
          this.spawnParticles(
            (event.x1 + event.x2) / 2,
            (event.y1 + event.y2) / 2,
            7,
            ['#fff5cc', '#ffd166', '#ff9f1c'],
            { speedMin: 45, speedMax: 135, gravity: 55, size: 3.5, shape: 'rect' }
          );
        }
        break;
      }
      case 'gold_gain': {
        if (event.source === 'wave' || event.source === 'refund') {
          this.texts.push({
            x: event.x,
            y: event.y,
            vy: -32,
            text: `+${event.amount} 金`,
            color: '#ffd954',
            size: 13,
            age: 0,
            duration: 0.85,
          });
        }
        break;
      }
      case 'tent_hit': {
        this.triggerShake(4.8, 0.18);
        break;
      }
      case 'wave_started': {
        this.banner = {
          title: event.isBossWave ? `★ ${event.title} 来袭 ★` : `第 ${event.waveNumber} 波 · ${event.title}`,
          subtitle: event.isBossWave ? 'BOSS' : '',
          isBoss: event.isBossWave,
          age: 0,
          duration: event.isBossWave ? 2.3 : 1.4,
        };
        if (event.isBossWave) this.triggerShake(6.5, 0.34);
        break;
      }
      case 'mini_skill': {
        const ringStyle: ShockRingStyle = event.label.includes('回春')
          ? 'heal'
          : event.label.includes('无双') || event.label.includes('血怒')
            ? 'blood'
            : event.label.includes('盾')
              ? 'shield'
              : event.label.includes('八卦') || event.label.includes('雷')
                ? 'bagua'
                : 'ring';
        this.rings.push({
          x: event.x,
          y: event.y,
          startRadius: 10,
          endRadius: event.radius,
          color: event.color,
          lineWidth: 3.2,
          age: 0,
          duration: ringStyle === 'ring' ? 0.32 : 0.44,
          style: ringStyle,
        });
        if (this.texts.length < 55) {
          this.texts.push({
            x: event.x,
            y: event.y - 18,
            vy: -34,
            text: event.label,
            color: event.color,
            size: 12,
            age: 0,
            duration: 0.72,
          });
        }
        break;
      }
      case 'wave_cleared': {
        this.banner = {
          title: `第 ${event.waveNumber} 波告捷！`,
          subtitle: '',
          isBoss: false,
          age: 0,
          duration: 1.25,
        };
        break;
      }
      case 'upgrade_bought': {
        const node = getUpgradeNodeDef(event.upgradeId);
        const rect = getBranchNodeRect(node);
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;
        const branchColor = UPGRADE_BRANCH_MAP[event.branch].color;
        this.nodePopAnims.set(event.upgradeId, {
          age: 0,
          duration: event.isSynergy ? 0.36 : 0.26,
          isSynergy: event.isSynergy,
        });
        this.uiRings.push({
          x: cx,
          y: cy,
          startRadius: 24,
          endRadius: event.isSynergy ? 124 : 88,
          color: event.isSynergy ? '#ffe066' : branchColor,
          lineWidth: event.isSynergy ? 4.2 : 3,
          age: 0,
          duration: event.isSynergy ? 0.42 : 0.32,
        });
        if (event.isSynergy) {
          this.uiRings.push({
            x: cx,
            y: cy,
            startRadius: 12,
            endRadius: 84,
            color: branchColor,
            lineWidth: 2.8,
            age: 0,
            duration: 0.34,
          });
          this.triggerShake(2.8, 0.15);
        }
        this.spawnUiParticles(
          cx,
          cy,
          event.isSynergy ? 28 : 14,
          event.isSynergy
            ? ['#ffe066', '#ffb84d', branchColor, '#ffffff']
            : [branchColor, '#ffe066', '#ffffff'],
          {
            speedMin: event.isSynergy ? 70 : 50,
            speedMax: event.isSynergy ? 220 : 155,
            gravity: 65,
            size: event.isSynergy ? 5.5 : 4.2,
            shape: 'rect',
          }
        );
        break;
      }
      default:
        break;
    }
  }

  public update(dt: number): void {
    if (this.shakeTime > 0) {
      this.shakeClock += dt;
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMagnitude = 0;
    }

    for (const t of this.texts) {
      t.age += dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }
    this.texts = this.texts.filter((t) => t.age < t.duration);

    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.rotation += p.vRot * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.duration);

    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.duration);

    for (const s of this.slashes) s.age += dt;
    this.slashes = this.slashes.filter((s) => s.age < s.duration);

    for (const sw of this.meleeSwings) sw.age += dt;
    this.meleeSwings = this.meleeSwings.filter((sw) => sw.age < sw.duration);

    for (const [id, anim] of this.meleeAnims.entries()) {
      anim.age += dt;
      if (anim.age >= anim.duration) {
        this.meleeAnims.delete(id);
      }
    }

    for (const b of this.bolts) b.age += dt;
    this.bolts = this.bolts.filter((b) => b.age < b.duration);

    for (const p of this.uiParticles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.rotation += p.vRot * dt;
    }
    this.uiParticles = this.uiParticles.filter((p) => p.age < p.duration);

    for (const r of this.uiRings) r.age += dt;
    this.uiRings = this.uiRings.filter((r) => r.age < r.duration);

    for (const [id, anim] of this.nodePopAnims.entries()) {
      anim.age += dt;
      if (anim.age >= anim.duration) {
        this.nodePopAnims.delete(id);
      }
    }

    if (this.banner) {
      this.banner.age += dt;
      if (this.banner.age >= this.banner.duration) this.banner = null;
    }
  }
}
