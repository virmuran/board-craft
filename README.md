# 弈坊 Board Craft 🀄

> 学得会，有人陪

一款开源棋牌游戏合集桌面应用，内置 AI 对手，从简单到困难逐步上手。

## 🎮 游戏

| 游戏 | AI 策略 | 难度 |
|------|---------|------|
| 五子棋 | Minimax Alpha-Beta 深度 2~6 | ⭐~⭐⭐⭐ |
| 黑白棋 | Minimax + 位置权重 深度 3~6 | ⭐~⭐⭐⭐ |
| 国际跳棋 | Minimax Alpha-Beta 深度 2~6 | ⭐~⭐⭐⭐ |
| 中国象棋 | Minimax Alpha-Beta 深度 2~5 | ⭐~⭐⭐⭐⭐ |
| 国际象棋 | Minimax Alpha-Beta 深度 2~5 | ⭐~⭐⭐⭐⭐ |
| 围棋 | Minimax + 地盘估算 + 棋块分析 深度 2~4 | ⭐~⭐⭐⭐ |
| 麻将 | 向听数 + 权重评估 + 关联牌分析 | ⭐⭐~⭐⭐⭐ |
| 斗地主 | 牌力评估 + 角色感知 + 记牌系统 | ⭐⭐~⭐⭐⭐ |

> 每款游戏支持 **简单 / 中等 / 困难** 三档难度切换

## ✨ 功能

- 🎮 **八款经典棋牌**：五子棋、黑白棋、国际跳棋、中国象棋、国际象棋、围棋、麻将、斗地主
- 🤖 **AI 对战即开即玩**：每款游戏自带 AI，三档难度自由选择
- 🎓 **新手教学**：每个游戏内置图文教学，快速上手
- 🔄 **自选先后手**：先手 / 后手 / 随机
- 🔃 **棋盘自动翻转**：你的棋子始终在下方
- 🔊 **游戏音效**：落子声、选牌声、胜负音阶
- 🃏 **记牌器**：斗地主实时显示剩余高牌
- 🇨🇳 **全中文界面**

## 🖥️ 技术栈

- **框架**：Electron + React + Vite + TypeScript
- **架构**：Monorepo（`packages/core` 游戏逻辑 + `packages/desktop` 桌面端）
- **核心逻辑框架无关**，便于后续迁移

## 📦 目录结构

```
board-craft/
├── packages/
│   ├── core/              # 游戏逻辑核心（纯 TypeScript）
│   │   └── src/games/
│   │       ├── gomoku/    # 五子棋
│   │       ├── othello/   # 黑白棋
│   │       ├── checkers/  # 国际跳棋
│   │       ├── xiangqi/   # 中国象棋
│   │       ├── chess/     # 国际象棋
│   │       ├── go/        # 围棋
│   │       ├── mahjong/   # 麻将
│   │       └── doudizhu/  # 斗地主
│   └── desktop/           # Electron 桌面端
│       └── src/renderer/
│           ├── App.tsx     # 主界面 + 路由
│           ├── components/ # 棋盘组件
│           └── data/       # 教学数据
├── README.md
├── LICENSE
└── ACKNOWLEDGMENTS.md
```

## 🖼️ 截图

（应用启动后可通过首页浏览八款游戏，每款游戏都配有图文教学和 AI 对战。）

## 🚀 开发

```bash
# 安装依赖
npm install

# 构建 Electron 主进程
cd packages/desktop
node build-main.cjs

# 启动开发模式
start.bat
```

## 🗺️ 路线图

- [x] 八款游戏核心逻辑
- [x] AI 难度选择系统
- [x] 新手教学
- [x] 游戏音效
- [x] 记牌器
- [ ] 集成开源引擎（KataGo / Stockfish / ElephantEye）
- [ ] Flutter 跨平台（安卓端）
- [ ] 在线对战

## 🙏 致谢

详见 [ACKNOWLEDGMENTS.md](./ACKNOWLEDGMENTS.md)

本项目在开发过程中参考了以下开源项目：
- [fwhappy/mahjong](https://github.com/fwhappy/mahjong) — 麻将算法参考
- [pomax/mahjong](https://github.com/pomax/mahjong) — 麻将 UI 参考
- [linzhipeng/doudizhu](https://github.com/linzhipeng/doudizhu) — 斗地主算法参考
- [DouZero](https://github.com/kwai/DouZero) — 斗地主深度强化学习

## 📄 开源协议

[AGPL-3.0](./LICENSE)
