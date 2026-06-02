/**
 * AI 引擎桥接层 — 预留 GTP/UCI 协议支持
 *
 * 将来对接 KataGo/Stockfish 等原生引擎时：
 * 1. 引擎以子进程运行
 * 2. 通过标准输入输出通信（GTP 文本协议）
 * 3. 实现 AIMoveProvider 接口供 GameEngine 调用
 *
 * 示例用法（未来）:
 *   const bridge = new GTPBridge('./engines/katago');
 *   await bridge.start();
 *   const ai = bridge.createProvider();
 *   const engine = new GameEngine({ rules: goRules, aiProvider: ai });
 */

export interface EngineProcessConfig {
  /** 引擎可执行文件路径 */
  executable: string;
  /** 启动参数 */
  args?: string[];
  /** 协议类型 */
  protocol: 'gtp' | 'uci' | 'ucci';
}

export class GTPBridge {
  private config: EngineProcessConfig;

  constructor(config: EngineProcessConfig) {
    this.config = config;
  }

  // TODO: 实现子进程管理、GTP 命令发送/响应解析
  async start(): Promise<void> {
    throw new Error('GTP bridge not implemented yet — placeholder for future KataGo integration');
  }

  async stop(): Promise<void> {
    throw new Error('GTP bridge not implemented');
  }
}
