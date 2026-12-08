import type { StorageAdapter } from '../core/storage';

/**
 * Web 浏览器 localStorage 适配实现。
 * 位于渲染/平台层，确保 src/core 严格零 DOM 依赖，便于迁移至微信/抖音小游戏。
 */
export class WebLocalStorageAdapter implements StorageAdapter {
  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // 忽略隐私模式或配额异常
    }
  }

  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // 忽略隐私模式异常
    }
  }
}
