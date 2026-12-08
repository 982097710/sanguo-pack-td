import type { SoundEngine } from '../audio/sfx';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, PACK_SWIPE_DISTANCE } from '../core/constants';
import type { GameEngine } from '../core/engine';
import { isPackUnlocked, pickSmartBranchNodeId } from '../core/meta';
import { COLLECTIBLE_CARDS } from '../data/cards';
import { getPackDef } from '../data/packs';
import { RELICS } from '../data/relics';
import { getBranchNodes, UPGRADE_BRANCHES } from '../data/tech';
import {
  getBranchNodeRect,
  getCollectionCardRect,
  getQueuedMiniPackRect,
  getRelicRefineBtnRect,
  getRelicSlotRect,
  pointInRect,
  TREE_BRANCH_TABS,
  UI_RECTS,
  type UiViewState,
} from './layout';
import { applyThemeToDocument, loadSavedThemeId, saveThemeId, THEME_MAP, THEMES } from './themes';
import type { VfxManager } from './vfx';

type GestureMode = 'idle' | 'pack_interact' | 'slashing';

/**
 * 统一 Pointer Events 控制器：
 * - 全局风格切换浮层
 * - 备战页：4 脉零拖拽大卡片技能树（点脉络切换 / 点节点选中 / 再点或点右侧大按钮直接点亮）
 * - 战斗态：92% 全屏战场专注拆包与划砍清怪
 */
export class InputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly engine: GameEngine;
  private readonly sound: SoundEngine;
  private readonly vfx: VfxManager;

  public readonly ui: UiViewState;

  private activePointerId: number | null = null;
  private mode: GestureMode = 'idle';
  private activePackId: number | null = null;
  private startX = 0;
  private startY = 0;
  private maxDragDist = 0;
  private lastX = 0;
  private lastY = 0;
  private slicedPackIds = new Set<number>();

  constructor(
    canvas: HTMLCanvasElement,
    engine: GameEngine,
    sound: SoundEngine,
    vfx: VfxManager
  ) {
    this.canvas = canvas;
    this.engine = engine;
    this.sound = sound;
    this.vfx = vfx;

    const savedTheme = loadSavedThemeId();
    this.ui = {
      activeTab: 'tree',
      activeBranch: 'base',
      selectedUpgradeId: pickSmartBranchNodeId(engine.getState().save, 'base'),
      selectedCardId: COLLECTIBLE_CARDS[0]?.id ?? 'militia',
      themeId: savedTheme,
      themePickerOpen: false,
    };
    applyThemeToDocument(THEME_MAP[savedTheme]);
    this.bindEvents();
  }

  private toLogical(ev: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / Math.max(1, rect.width);
    const scaleY = LOGICAL_HEIGHT / Math.max(1, rect.height);
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    };
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
  }

  public dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
  }

  private onPointerDown = (ev: PointerEvent): void => {
    ev.preventDefault();
    this.sound.unlock();

    const pt = this.toLogical(ev);
    const state = this.engine.getState();

    // 1. 风格弹窗优先处理
    if (this.ui.themePickerOpen) {
      for (let i = 0; i < THEMES.length; i += 1) {
        if (pointInRect(pt.x, pt.y, UI_RECTS.themeSwatchRects[i])) {
          const chosen = THEMES[i];
          this.ui.themeId = chosen.id;
          this.ui.themePickerOpen = false;
          saveThemeId(chosen.id);
          applyThemeToDocument(chosen);
          this.sound.playUiClick();
          return;
        }
      }
      this.ui.themePickerOpen = false;
      this.sound.playUiClick();
      return;
    }

    // 2. 战后升级与战前购包阶段
    if (state.phase === 'settled') {
      if (pointInRect(pt.x, pt.y, UI_RECTS.prepThemeBtn)) {
        this.ui.themePickerOpen = true;
        this.sound.playUiClick();
        return;
      }

      if (pointInRect(pt.x, pt.y, UI_RECTS.tabs.tree)) {
        this.ui.activeTab = 'tree';
        this.sound.playUiClick();
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.tabs.shop)) {
        this.ui.activeTab = 'shop';
        this.sound.playUiClick();
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.tabs.collection)) {
        this.ui.activeTab = 'collection';
        this.sound.playUiClick();
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.tabs.missions)) {
        this.ui.activeTab = 'missions';
        this.sound.playUiClick();
        return;
      }

      if (pointInRect(pt.x, pt.y, UI_RECTS.chapterPrevBtn)) {
        if (this.engine.selectChapter(state.chapterId - 1)) this.sound.playUiClick();
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.chapterNextBtn)) {
        if (this.engine.selectChapter(state.chapterId + 1)) this.sound.playUiClick();
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.ascPrevBtn)) {
        if (this.engine.selectAscension(state.ascensionTier - 1)) this.sound.playUiClick();
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.ascNextBtn)) {
        if (this.engine.selectAscension(state.ascensionTier + 1)) this.sound.playUiClick();
        return;
      }

      const showNextStep =
        this.ui.activeTab !== 'shop' &&
        state.queuedPacks.length === 0 &&
        state.packPoints > 0;

      if (showNextStep) {
        if (pointInRect(pt.x, pt.y, UI_RECTS.nextToShopBtn)) {
          this.ui.activeTab = 'shop';
          this.sound.playUiClick();
          return;
        }
        if (pointInRect(pt.x, pt.y, UI_RECTS.quickLaunchBtn)) {
          this.vfx.clear();
          this.sound.playUiClick();
          this.ui.activeTab = 'tree';
          this.engine.startNewRun();
          return;
        }
      } else if (pointInRect(pt.x, pt.y, UI_RECTS.fullLaunchBtn)) {
        this.vfx.clear();
        this.sound.playUiClick();
        this.ui.activeTab = 'tree';
        this.engine.startNewRun();
        return;
      }

      // 页签 1：4 脉零拖拽大卡片技能树
      if (this.ui.activeTab === 'tree') {
        if (pointInRect(pt.x, pt.y, UI_RECTS.nodeUpgradeBtn)) {
          const upgraded = this.engine.purchaseUpgrade(this.ui.selectedUpgradeId);
          if (!upgraded) this.sound.playUiClick();
          return;
        }

        for (const branch of UPGRADE_BRANCHES) {
          if (pointInRect(pt.x, pt.y, TREE_BRANCH_TABS[branch.id])) {
            this.ui.activeBranch = branch.id;
            this.ui.selectedUpgradeId = pickSmartBranchNodeId(state.save, branch.id);
            this.sound.playUiClick();
            return;
          }
        }

        for (const node of getBranchNodes(this.ui.activeBranch)) {
          if (pointInRect(pt.x, pt.y, getBranchNodeRect(node))) {
            if (this.ui.selectedUpgradeId === node.id) {
              const upgraded = this.engine.purchaseUpgrade(node.id);
              if (!upgraded) this.sound.playUiClick();
            } else {
              this.ui.selectedUpgradeId = node.id;
              this.sound.playUiClick();
            }
            return;
          }
        }
        return;
      }

      // 页签 2：战前购包（未解锁高级卡包点击后一键跳转至技能树对应解锁节点）
      if (this.ui.activeTab === 'shop') {
        const shopPackEntries: Array<{ id: string; rect: typeof UI_RECTS.shopPackCards.pack_militia }> = [
          { id: 'pack_militia', rect: UI_RECTS.shopPackCards.pack_militia },
          { id: 'pack_elite', rect: UI_RECTS.shopPackCards.pack_elite },
          { id: 'pack_legend', rect: UI_RECTS.shopPackCards.pack_legend },
        ];
        for (const entry of shopPackEntries) {
          if (pointInRect(pt.x, pt.y, entry.rect)) {
            if (!isPackUnlocked(state.save, entry.id)) {
              const def = getPackDef(entry.id);
              if (def.unlockUpgradeId) {
                this.ui.activeTab = 'tree';
                this.ui.activeBranch = 'pack';
                this.ui.selectedUpgradeId = def.unlockUpgradeId;
              }
              this.sound.playUiClick();
              return;
            }
            if (this.engine.buyPrepPack(entry.id)) this.sound.playUiClick();
            return;
          }
        }
        if (pointInRect(pt.x, pt.y, UI_RECTS.shopClearBtn)) {
          this.engine.clearPrepPacks();
          this.sound.playUiClick();
          return;
        }
        if (pointInRect(pt.x, pt.y, UI_RECTS.shopAutoFillBtn)) {
          this.engine.autoFillPrepPacks();
          this.sound.playUiClick();
          return;
        }
        const maxDisplay = Math.min(state.queuedPacks.length, 12);
        for (let i = 0; i < maxDisplay; i += 1) {
          if (pointInRect(pt.x, pt.y, getQueuedMiniPackRect(i))) {
            this.removeQueuedPackAt(i);
            this.sound.playUiClick();
            return;
          }
        }
        // V2-C/D 传世宝物精炼（右侧按钮）与佩戴/卸下（左侧主区域）
        for (let i = 0; i < RELICS.length; i += 1) {
          const relicId = RELICS[i].id;
          if (
            state.save.unlockedRelicIds.includes(relicId) &&
            pointInRect(pt.x, pt.y, getRelicRefineBtnRect(i))
          ) {
            if (this.engine.refineRelic(relicId)) {
              this.sound.playUiClick();
            }
            return;
          }
          if (pointInRect(pt.x, pt.y, getRelicSlotRect(i))) {
            if (this.engine.toggleEquipRelic(relicId)) {
              this.sound.playUiClick();
            }
            return;
          }
        }
        return;
      }

      // 页签 3：收集图鉴（点选卡槽查看属性与隐藏角色提示）
      if (this.ui.activeTab === 'collection') {
        for (let i = 0; i < COLLECTIBLE_CARDS.length; i += 1) {
          if (pointInRect(pt.x, pt.y, getCollectionCardRect(i))) {
            this.ui.selectedCardId = COLLECTIBLE_CARDS[i].id;
            this.sound.playUiClick();
            return;
          }
        }
        return;
      }

      return;
    }

    // 2.4 V2-D 通关第 6 章后「凯旋结算 / 踏入无尽轮回」抉择弹窗
    if (state.phase === 'playing' && state.pendingEndlessPrompt) {
      if (pointInRect(pt.x, pt.y, UI_RECTS.endlessSettleBtn)) {
        this.sound.playUiClick();
        this.engine.resolveEndlessPrompt(false);
        return;
      }
      if (pointInRect(pt.x, pt.y, UI_RECTS.endlessContinueBtn)) {
        this.sound.playUiClick();
        this.engine.resolveEndlessPrompt(true);
        return;
      }
      return;
    }

    // 2.5 V2-C/D 局内清波「战地军策 3 选 1」弹窗（含金币刷新重随）
    if (state.phase === 'playing' && state.pendingDecreeChoices) {
      if (pointInRect(pt.x, pt.y, UI_RECTS.decreeRerollBtn)) {
        if (this.engine.rerollDecreeChoices()) {
          this.sound.playUiClick();
        }
        return;
      }
      for (let i = 0; i < state.pendingDecreeChoices.length; i += 1) {
        const rect = UI_RECTS.decreeChoiceRects[i];
        if (rect && pointInRect(pt.x, pt.y, rect)) {
          const picked = this.engine.pickDecree(state.pendingDecreeChoices[i]);
          if (picked) {
            this.sound.playUiClick();
          }
          return;
        }
      }
      return;
    }

    // 3. 战斗顶部控制按钮
    if (pointInRect(pt.x, pt.y, UI_RECTS.retreatBtn)) {
      this.sound.playUiClick();
      this.engine.retreatAndSettle();
      return;
    }
    if (pointInRect(pt.x, pt.y, UI_RECTS.themeBtn)) {
      this.ui.themePickerOpen = true;
      this.sound.playUiClick();
      return;
    }
    if (pointInRect(pt.x, pt.y, UI_RECTS.muteBtn)) {
      this.sound.toggleMute();
      return;
    }
    if (pointInRect(pt.x, pt.y, UI_RECTS.speedBtn)) {
      this.engine.toggleSpeed();
      this.sound.playUiClick();
      return;
    }

    // 4. 360° 全屏战场
    if (pointInRect(pt.x, pt.y, UI_RECTS.arenaArea)) {
      this.activePointerId = ev.pointerId;
      this.canvas.setPointerCapture(ev.pointerId);
      this.startX = pt.x;
      this.startY = pt.y;
      this.lastX = pt.x;
      this.lastY = pt.y;
      this.maxDragDist = 0;
      this.slicedPackIds.clear();

      const hitSkill = this.engine.findSkillDropAt(pt.x, pt.y, 12);
      if (hitSkill) {
        this.engine.triggerSkillDrop(hitSkill.id);
        this.resetGesture(ev.pointerId);
        return;
      }

      const hitPack = this.engine.findMapPackAt(pt.x, pt.y, 14);
      if (hitPack) {
        this.mode = 'pack_interact';
        this.activePackId = hitPack.id;
        return;
      }

      this.mode = 'slashing';
      this.engine.slashSegment(pt.x - 12, pt.y + 8, pt.x + 12, pt.y - 8);
    }
  };

  private removeQueuedPackAt(index: number): void {
    const state = this.engine.getState();
    if (index < 0 || index >= state.queuedPacks.length) return;
    const remaining = state.queuedPacks.filter((_, idx) => idx !== index);
    this.engine.clearPrepPacks();
    for (const id of remaining) {
      this.engine.buyPrepPack(id);
    }
  }

  private onPointerMove = (ev: PointerEvent): void => {
    if (this.activePointerId !== ev.pointerId) return;
    ev.preventDefault();
    const pt = this.toLogical(ev);

    const distFromStart = Math.hypot(pt.x - this.startX, pt.y - this.startY);
    this.maxDragDist = Math.max(this.maxDragDist, distFromStart);

    if (this.mode === 'pack_interact' && this.activePackId !== null) {
      const swipeStepDist = Math.max(32, PACK_SWIPE_DISTANCE * 0.68);
      if (distFromStart >= swipeStepDist) {
        this.vfx.addSlashTrail(this.lastX, this.lastY, pt.x, pt.y, true);
        const opened = this.engine.tapMapPack(this.activePackId);
        // 重置本次滑动起点，允许用户来回多滑连续拆开需要多次滑动的卡包
        this.startX = pt.x;
        this.startY = pt.y;
        if (opened) {
          this.activePackId = null;
          this.mode = 'slashing';
        }
      }
      this.lastX = pt.x;
      this.lastY = pt.y;
      return;
    }

    if (this.mode === 'slashing') {
      const stepDist = Math.hypot(pt.x - this.lastX, pt.y - this.lastY);
      if (stepDist >= 12) {
        // 离开已划过卡包的范围后允许再次反手划过，支持单指来回多滑拆高级包
        for (const packId of [...this.slicedPackIds]) {
          const p = this.engine.getState().mapPacks.find((item) => item.id === packId);
          if (!p || Math.hypot(pt.x - p.x, pt.y - p.y) > p.radius + 22) {
            this.slicedPackIds.delete(packId);
          }
        }
        const crossedPack = this.engine.findMapPackAt(pt.x, pt.y, 10);
        if (crossedPack && !this.slicedPackIds.has(crossedPack.id)) {
          this.slicedPackIds.add(crossedPack.id);
          this.engine.tapMapPack(crossedPack.id);
        }
        if (pointInRect(pt.x, pt.y, UI_RECTS.arenaArea)) {
          const hits = this.engine.slashSegment(this.lastX, this.lastY, pt.x, pt.y);
          if (hits === 0) {
            this.vfx.addSlashTrail(this.lastX, this.lastY, pt.x, pt.y, false);
          }
        }
        this.lastX = pt.x;
        this.lastY = pt.y;
      }
    }
  };

  private onPointerUp = (ev: PointerEvent): void => {
    if (this.activePointerId !== ev.pointerId) return;
    ev.preventDefault();

    if (this.mode === 'pack_interact' && this.activePackId !== null) {
      if (this.maxDragDist < 16) {
        this.engine.tapMapPack(this.activePackId);
      }
    }

    this.resetGesture(ev.pointerId);
  };

  private onPointerCancel = (ev: PointerEvent): void => {
    if (this.activePointerId !== ev.pointerId) return;
    this.resetGesture(ev.pointerId);
  };

  private resetGesture(pointerId: number): void {
    try {
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // ignore
    }
    this.activePointerId = null;
    this.mode = 'idle';
    this.activePackId = null;
    this.slicedPackIds.clear();
  }
}
