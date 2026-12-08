import type { StorageAdapter } from '../core/storage';
import { WebLocalStorageAdapter } from './webStorage';

interface MiniAppRuntimeSDK {
  ready: Promise<void>;
  permissions?: {
    has(permission: string): boolean;
  };
  localStorage?: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  lifecycle?: {
    ready(): Promise<void>;
  };
}

export interface MappHostContext {
  isMapp: boolean;
  storage: StorageAdapter;
  notifyReady(): Promise<void>;
}

/**
 * Discourse 微应用异步 localStorage 到同步 StorageAdapter 的内存缓存桥接。
 * 启动时预加载所需键，运行期同步更新内存并按序异步落盘。
 */
class MappStorageAdapter implements StorageAdapter {
  private readonly cache = new Map<string, string>();
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly sdk: MiniAppRuntimeSDK,
    private readonly canWrite: boolean
  ) {}

  public seed(key: string, value: string | null): void {
    if (value === null) {
      this.cache.delete(key);
    } else {
      this.cache.set(key, value);
    }
  }

  public getItem(key: string): string | null {
    return this.cache.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.cache.set(key, value);
    if (!this.canWrite || !this.sdk.localStorage) return;
    this.writeQueue = this.writeQueue
      .then(() => this.sdk.localStorage!.setItem(key, value))
      .catch(() => {
        // 忽略权限拒绝或宿主卸载时的写入异常
      });
  }

  public removeItem(key: string): void {
    this.cache.delete(key);
    if (!this.canWrite || !this.sdk.localStorage) return;
    this.writeQueue = this.writeQueue
      .then(() => this.sdk.localStorage!.removeItem(key))
      .catch(() => {
        // 忽略权限拒绝或宿主卸载时的删除异常
      });
  }
}

function getRuntimeMiniAppSDK(): MiniAppRuntimeSDK | null {
  const candidate = (globalThis as { miniApp?: MiniAppRuntimeSDK }).miniApp;
  return candidate && typeof candidate === 'object' ? candidate : null;
}

/**
 * 连接 Discourse 微应用宿主（若在普通浏览器/Cloud Run 环境下则透明回退到 Web 模式）。
 */
export async function connectMappHost(preloadKeys: readonly string[]): Promise<MappHostContext> {
  const sdk = getRuntimeMiniAppSDK();
  if (!sdk) {
    return {
      isMapp: false,
      storage: new WebLocalStorageAdapter(),
      async notifyReady() {},
    };
  }

  let connected = false;
  try {
    await sdk.ready;
    connected = true;
  } catch {
    connected = false;
  }

  const canRead = connected && Boolean(sdk.permissions?.has('storage.read')) && Boolean(sdk.localStorage);
  const canWrite = connected && Boolean(sdk.permissions?.has('storage.write')) && Boolean(sdk.localStorage);
  const storage = new MappStorageAdapter(sdk, canWrite);

  if (canRead) {
    await Promise.all(
      preloadKeys.map(async (key) => {
        try {
          const val = await sdk.localStorage!.getItem(key);
          storage.seed(key, val);
        } catch {
          // 游客模式或读取失败时回退默认状态
        }
      })
    );
  }

  return {
    isMapp: true,
    storage,
    async notifyReady() {
      try {
        await sdk.lifecycle?.ready();
      } catch {
        // 忽略宿主卸载等生命周期异常
      }
    },
  };
}
