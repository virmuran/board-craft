/**
 * 通用游戏引擎 — 管理一局游戏的完整生命周期
 *
 * 设计原则：
 * 1. 完全无 UI 依赖 — 可复用于任何渲染层（React / Flutter / CLI）
 * 2. 不可变状态 — makeMove/undoMove 返回新对象，方便历史回溯
 * 3. 引擎协议桥接预留 — AI 通过统一的 AIMoveProvider 接口接入
 */

import type { GameRules, GameStateBase, MoveHint, Position } from './types';
import { GamePhase, Player } from './types';

/**
 * AI 走法提供者接口 — GTP/UCI 协议桥接层将来实现此接口
 */
export interface AIMoveProvider<TState extends GameStateBase> {
  /** 获取 AI 的最佳走法 */
  getBestMove(state: TState): Promise<Position>;
  /** 获取从哪走到哪（跳棋/象棋等） */
  getBestMoveFromTo?(state: TState): Promise<{ from: Position; to: Position }>;
  /** 获取多个候选走法（教学用） */
  getHintMoves(state: TState, count: number): Promise<MoveHint[]>;
}

export interface EngineConfig<TState extends GameStateBase> {
  rules: GameRules<TState>;
  aiProvider?: AIMoveProvider<TState>;
}

export class GameEngine<TState extends GameStateBase> {
  readonly rules: GameRules<TState>;
  readonly aiProvider?: AIMoveProvider<TState>;

  private _state: TState;
  private _history: TState[] = [];

  constructor(config: EngineConfig<TState>) {
    this.rules = config.rules;
    this.aiProvider = config.aiProvider;
    this._state = config.rules.createInitialState();
  }

  /** 当前状态（只读） */
  get state(): Readonly<TState> {
    return this._state;
  }

  /** 当前是否轮到 AI 走棋 */
  get isAITurn(): boolean {
    return (
      this._state.phase === GamePhase.Playing &&
      !!this.aiProvider
    );
  }

  /** 获取所有可走位置 */
  getLegalMoves(): Position[] {
    return this.rules.getLegalMoves(this._state);
  }

  /** 获取某个位置的所有合法目标（用于需要选子的游戏） */
  getValidMovesFrom(pos: Position): Position[] {
    if (this.rules.getValidMovesFrom) {
      return this.rules.getValidMovesFrom(this._state, pos);
    }
    return [];
  }

  /** 选子后移动到目标位置（跳棋/象棋等） */
  moveFromTo(from: Position, to: Position): { success: boolean; message?: string } {
    if (this._state.phase !== GamePhase.Playing) {
      return { success: false, message: '游戏已结束' };
    }
    if (!this.rules.makeMoveFromTo) {
      return { success: false, message: '此游戏不支持选子走法' };
    }
    if (!this.rules.isValidMove(this._state, from)) {
      return { success: false, message: '此处不能选子' };
    }

    this._history.push(this._state);
    this._state = this.rules.makeMoveFromTo(this._state, from, to);

    const result = this.rules.checkResult(this._state);
    if (result) {
      this._state = { ...this._state, result, phase: GamePhase.Finished };
    }

    return { success: true };
  }

  /** 玩家落子（单击即走，如五子棋） */
  placeStone(pos: Position): { success: boolean; message?: string } {
    if (this._state.phase !== GamePhase.Playing) {
      return { success: false, message: '游戏已结束' };
    }
    if (!this.rules.isValidMove(this._state, pos)) {
      return { success: false, message: '此处不能落子' };
    }

    this._history.push(this._state);
    this._state = this.rules.makeMove(this._state, pos);

    // 检查游戏是否结束
    const result = this.rules.checkResult(this._state);
    if (result) {
      this._state = { ...this._state, result, phase: GamePhase.Finished };
    }

    return { success: true };
  }

  /** AI 走一步（异步） */
  async aiMove(): Promise<{ success: boolean; pos?: Position; message?: string }> {
    if (!this.aiProvider) {
      return { success: false, message: '未配置 AI' };
    }
    if (this._state.phase !== GamePhase.Playing) {
      return { success: false, message: '游戏已结束' };
    }

    // 支持两步走法（跳棋等）
    if (this.aiProvider.getBestMoveFromTo) {
      const { from, to } = await this.aiProvider.getBestMoveFromTo(this._state);
      const result = this.moveFromTo(from, to);
      return { ...result, pos: to };
    }

    const pos = await this.aiProvider.getBestMove(this._state);
    const result = this.placeStone(pos);

    return { ...result, pos };
  }

  /** 获取 AI 建议走法 */
  async getHints(count: number = 3): Promise<MoveHint[]> {
    if (!this.aiProvider) return [];
    return this.aiProvider.getHintMoves(this._state, count);
  }

  /** 悔棋 */
  undo(): boolean {
    const prev = this.rules.undoMove(this._state);
    if (!prev) return false;

    this._state = prev;
    // 如果对 AI 下棋，悔棋需要撤回两步（玩家的和 AI 的）
    if (this.aiProvider && this._history.length > 0) {
      const prevStep = this.rules.undoMove(this._state);
      if (prevStep) {
        this._state = prevStep;
      }
    }
    return true;
  }

  /** 重新开始 */
  restart(): void {
    this._state = this.rules.createInitialState();
    this._history = [];
  }
}
