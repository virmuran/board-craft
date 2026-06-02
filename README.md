# 弈坊 Board Craft

> 学得会，有人陪

一款开源棋牌游戏合集桌面应用，内置 AI 对手，从简单到困难逐步上手。

## 游戏

| 游戏 | AI 策略 | 难度 |
|------|---------|------|
| 五子棋 | Minimax Alpha-Beta 深度4 | ⭐⭐ |
| 国际跳棋 | Minimax Alpha-Beta 深度3 | ⭐⭐ |
| 斗地主 | 贪心启发式 | ⭐⭐⭐ |
| 中国象棋 | Minimax Alpha-Beta 深度3 | ⭐⭐⭐ |
| 国际象棋 | Minimax Alpha-Beta 深度3 | ⭐⭐⭐ |
| 围棋 | 贪心启发式 | ⭐⭐ |

## 功能

- 🎮 六款经典棋牌，AI 对战即开即玩
- 🎓 每个游戏自带新手教学
- 🔄 自选先手 / 后手 / 随机
- 🔃 棋盘自动翻转，你的棋子始终在下方
- 🇨🇳 全中文界面

## 截图

（后续补充）

## 技术栈

- **框架**：Electron + React + Vite + TypeScript
- **架构**：Monorepo（packages/core 游戏逻辑 + packages/desktop 桌面端）
- **核心逻辑框架无关**，便于后续迁移至 Flutter 等跨平台框架

## 开发

```bash
# 安装依赖
npm install

# 构建 Electron 主进程
cd packages/desktop
node build-main.cjs

# 启动开发模式
start.bat
```

## 路线图

- [ ] 五子棋 → 跳棋 → 斗地主 → 中国象棋 → 国际象棋 → 围棋（已完成）
- [ ] 集成开源引擎：KataGo（围棋）、Stockfish（国际象棋）、ElephantEye（中国象棋）
- [ ] Flutter 跨平台迁移（安卓端）
- [ ] 在线对战

## 致谢

详见 [ACKNOWLEDGMENTS.md](./ACKNOWLEDGMENTS.md)

## 开源协议

[AGPL-3.0](./LICENSE)
