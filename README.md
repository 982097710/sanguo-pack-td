# 虎符守城（SanGuo Pack TD）

三国题材「撕卡包 + 实时塔防自走 + 增量养成」竖屏小游戏项目。

项目采用**逻辑与渲染完全解耦**的架构：先以 **TypeScript + HTML5 Canvas（9:16 竖屏）** 快速验证核心撕包手感与守城数值循环，后续可直接将 `src/core/` 与 `src/data/` 复用至 **Cocos Creator 3.x**，一键导出微信 / 抖音小游戏。

## 快速运行

```bash
pnpm install
pnpm dev
```

浏览器打开 `http://localhost:5173`（或同一局域网手机访问终端提示的局域网 IP）即可预览竖屏画布。

## 远程部署（Google Cloud Run）

- **托管环境**：Google Cloud Run（区域 `asia-east1`，服务名 `sanguo-pack-td`）

部署命令（需先设置你的 GCP 项目 ID）：

```bash
GCP_PROJECT_ID=<YOUR_GCP_PROJECT_ID> pnpm run deploy:remote
```

等价于：

```bash
gcloud run deploy sanguo-pack-td \
  --source=. \
  --region=asia-east1 \
  --project=<YOUR_GCP_PROJECT_ID> \
  --no-invoker-iam-check \
  --quiet
```

## 目录规划

```text
sanguo-pack-td/
├── docs/
│   └── PLAN.md           # 详细策划案、数值初稿、开发里程碑与国内小游戏上线清单
├── src/
│   ├── core/             # 引擎无关纯 TS 游戏逻辑（战斗、抽卡、波次、局外成长、存档接口）
│   ├── data/             # 数据驱动配置表（卡牌、卡包、宝物、波次、霸业科技树）
│   ├── render/           # Web Canvas 竖屏渲染与手势交互（未来迁 Cocos 仅替换此层）
│   ├── audio/            # 轻量程序化音效 / 音频管理
│   └── main.ts           # 启动入口
├── index.html            # 9:16 移动端竖屏容器
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 开发计划

完整分阶段里程碑、核心机制规格与微信/抖音小游戏合规上线清单见 [docs/PLAN.md](./docs/PLAN.md)。
