/**
 * 麻将 — 游戏控制器
 *
 * 管理游戏流程：发牌、摸牌、出牌、声明处理、AI决策
 */

import type { Tile, ActionType, MahjongState, ActionRequest, ActionOption } from './types';
import { MahjongPhase } from './types';
import {
  createInitialState, drawTile, discardTile, applyClaim,
  getClaimOptions, sortHand, canSelfDrawWin,
  canConcealedKong, canAddedKong,
} from './engine';
import {
  aiChooseDiscard, aiChooseClaim, aiSelfDrawDecision,
  aiConcealedKongDecision, aiAddedKongDecision,
  getSuggestions,
} from './ai';

export class MahjongGame {
  private _state: MahjongState;
  private _onChange: (() => void) | null = null;
  /** 是否正在执行 AI 回合（防止重复触发） */
  private _runningAI = false;

  constructor() {
    this._state = createInitialState();
  }

  get state(): MahjongState {
    return this._state;
  }

  onChangeCallback(cb: (() => void) | null): void {
    this._onChange = cb;
  }

  private notify(): void {
    this._onChange?.();
  }

  /** 开始新一局 */
  newGame(): void {
    this._state = createInitialState();
    this._runningAI = false;
    this.notify();
    // 如果人类是庄家（默认）——人类先出牌
    if (this._state.currentPlayer === 0) {
      // 人类已有14张牌，等待出牌
    } else {
      // AI 是庄家，执行 AI 出牌
      setTimeout(() => this.processAITurn(), 500);
    }
  }

  // ═══════════ 人类操作 ═══════════

  /** 人类出牌 */
  async discardTileAction(tile: Tile): Promise<void> {
    if (this._state.phase !== MahjongPhase.Discarding) return;
    if (this._state.currentPlayer !== 0) return;

    const s = this._state;
    // 人类的手牌排序后拿出
    const hand = s.players[0].hand;
    if (!hand.some(t => t.id === tile.id)) return;

    const result = discardTile(s, tile);
    this._state = result.newState;

    if (result.claimOptions.length === 0) {
      // 没人能声明，下一个玩家摸牌
      this._state = {
        ...this._state,
        phase: MahjongPhase.Drawing,
        currentPlayer: (s.currentPlayer + 1) % 4,
        actionRequest: null,
      };
      this.notify();

      // 如果轮到AI，自动执行
      setTimeout(() => this.processAITurn(), 600);
    } else {
      // 有待处理的声明
      this._state = {
        ...this._state,
        actionRequest: this.buildActionRequest(result.claimOptions, s.currentPlayer, tile),
      };
      this.notify();

      // 如果人类不需要响应（所有声明都是AI的），自动处理
      if (!this._state.actionRequest!.pendingPlayers.includes(0)) {
        setTimeout(() => this.resolveAllClaims(), 400);
      }
    }
  }

  /** 人类响应声明 */
  respondToClaim(action: ActionType, chowTiles?: Tile[]): void {
    if (this._state.phase !== MahjongPhase.WaitingClaim) return;
    const req = this._state.actionRequest;
    if (!req) return;
    if (req.currentPending !== 0) return;

    const myOption = req.options.find(o => o.player === 0);
    if (!myOption) return;
    if (!myOption.actions.includes(action)) return;

    if (action === 'pass') {
      this.advanceClaim();
    } else if (action === 'win') {
      this._state = applyClaim(this._state, 0, 'win', req.discardedTile);
      this.notify();
    } else {
      this._state = applyClaim(this._state, 0, action, req.discardedTile, chowTiles);
      this.notify();
      // 声明后轮到该玩家出牌
      if (this._state.currentPlayer === 0) return; // 等人类出牌
      setTimeout(() => this.processAITurn(), 500);
    }
  }

  /** 人类自摸胡 */
  selfDrawWin(): void {
    if (this._state.phase !== MahjongPhase.Discarding) return;
    if (this._state.currentPlayer !== 0) return;
    if (!canSelfDrawWin(this._state.players[0].hand)) return;

    this._state = {
      ...this._state,
      phase: MahjongPhase.Finished,
      winner: 0,
      winningHand: [...this._state.players[0].hand],
      winningTile: this._state.drawnTile,
    };
    this.notify();
  }

  /** 获取推荐的出牌候选（最多3张） */
  getHintTiles(): Tile[] {
    if (this._state.phase !== MahjongPhase.Discarding) return [];
    if (this._state.currentPlayer !== 0) return [];
    return getSuggestions(this._state.players[0].hand).slice(0, 3);
  }

  /** AI 手动出牌（当 AI 回合未自动触发时） */
  manualAITurn(): void {
    if (this._runningAI) return;
    this.processAITurn();
  }

  // ═══════════ 内部流程 ═══════════

  private buildActionRequest(options: ActionOption[], discardingPlayer: number, tile: Tile): ActionRequest {
    // 按优先级排序：胡 > 杠 > 碰 > 吃
    const priority: Record<string, number> = { win: 0, kong: 1, pung: 2, chow: 3 };

    const pendingPlayers = [...options]
      .sort((a, b) => {
        const maxA = Math.min(...a.actions.map(act => priority[act]));
        const maxB = Math.min(...b.actions.map(act => priority[act]));
        return maxA - maxB;
      })
      .map(o => o.player);

    return {
      discardingPlayer,
      discardedTile: tile,
      options,
      pendingPlayers,
      currentPending: pendingPlayers[0],
    };
  }

  private advanceClaim(): void {
    const req = this._state.actionRequest;
    if (!req) return;

    const idx = req.pendingPlayers.indexOf(req.currentPending);
    if (idx < 0 || idx >= req.pendingPlayers.length - 1) {
      // 所有人都过了，下一个玩家摸牌
      this._state = {
        ...this._state,
        phase: MahjongPhase.Drawing,
        currentPlayer: (req.discardingPlayer + 1) % 4,
        actionRequest: null,
      };
      this.notify();
      setTimeout(() => this.processAITurn(), 400);
      return;
    }

    const nextPending = req.pendingPlayers[idx + 1];
    this._state = {
      ...this._state,
      actionRequest: { ...req, currentPending: nextPending },
    };
    this.notify();

    // 如果新的待响应玩家是AI，自动处理
    if (nextPending !== 0) {
      setTimeout(() => this.resolveAllClaims(), 300);
    }
  }

  private resolveAllClaims(): void {
    const req = this._state.actionRequest;
    if (!req) return;

    while (req.pendingPlayers.length > 0) {
      const player = req.currentPending;
      if (player === 0) return; // 轮到人类

      const myOption = req.options.find(o => o.player === player);
      if (!myOption || myOption.actions.length === 0) {
        this.advanceClaimFromReq(req);
        if (!this._state.actionRequest) return;
        continue;
      }

      const decision = aiChooseClaim(
        this._state.players[player],
        player,
        req.options,
        req.discardedTile,
        req.discardingPlayer
      );

      if (decision.action === 'pass') {
        this.advanceClaimFromReq(req);
        if (!this._state.actionRequest) return;
        continue;
      }

      // AI 声明了
      this._state = applyClaim(this._state, player, decision.action, req.discardedTile, decision.chowTiles);
      this.notify();

      if (this._state.phase === MahjongPhase.Finished) return;

      // AI 声明后轮到 AI 出牌
      setTimeout(() => this.processAITurn(), 500);
      return;
    }
  }

  private advanceClaimFromReq(req: ActionRequest): void {
    const idx = req.pendingPlayers.indexOf(req.currentPending);
    if (idx < 0 || idx >= req.pendingPlayers.length - 1) {
      this._state = {
        ...this._state,
        phase: MahjongPhase.Drawing,
        currentPlayer: (req.discardingPlayer + 1) % 4,
        actionRequest: null,
      };
    } else {
      this._state = {
        ...this._state,
        actionRequest: { ...req, currentPending: req.pendingPlayers[idx + 1] },
      };
    }
  }

  /** 处理 AI 回合（摸牌 + 出牌） */
  private processAITurn(): void {
    if (this._runningAI) return;
    if (this._state.phase === MahjongPhase.Finished) return;
    if (this._state.phase === MahjongPhase.WaitingClaim) return;
    if (this._state.currentPlayer === 0) return;

    this._runningAI = true;

    try {
      const player = this._state.currentPlayer;

      // 摸牌
      if (this._state.wall.length === 0) {
        // 流局
        this._state = { ...this._state, phase: MahjongPhase.Finished, winner: -1 };
        this.notify();
        return;
      }

      const newWall = [...this._state.wall];
      const drawnTile = newWall.shift()!;

      const newPlayers = this._state.players.map((p, i) => ({
        ...p,
        hand: i === player ? [...p.hand, drawnTile] : [...p.hand],
      }));
      sortHand(newPlayers[player].hand);

      this._state = {
        ...this._state,
        players: newPlayers,
        wall: newWall,
        drawnTile,
      };
      this.notify();

      // 检查自摸
      if (aiSelfDrawDecision(this._state.players[player].hand)) {
        this._state = {
          ...this._state,
          phase: MahjongPhase.Finished,
          winner: player,
          winningHand: [...this._state.players[player].hand],
          winningTile: drawnTile,
        };
        this.notify();
        return;
      }

      // AI 出牌
      const tileToDiscard = aiChooseDiscard(this._state.players[player]);
      const result = discardTile(this._state, tileToDiscard);

      if (result.claimOptions.length === 0) {
        this._state = {
          ...result.newState,
          phase: MahjongPhase.Drawing,
          currentPlayer: (player + 1) % 4,
          actionRequest: null,
        };
        this.notify();

        // 检查是否轮到人类
        if (this._state.currentPlayer === 0) {
          // 人类摸牌
          this.processHumanDraw();
        } else {
          setTimeout(() => this.processAITurn(), 400);
        }
      } else {
        this._state = {
          ...result.newState,
          actionRequest: this.buildActionRequest(result.claimOptions, player, tileToDiscard),
        };
        this.notify();

        // 如果人类不需要响应
        if (!this._state.actionRequest!.pendingPlayers.includes(0)) {
          setTimeout(() => this.resolveAllClaims(), 300);
        }
      }
    } finally {
      this._runningAI = false;
    }
  }

  /** 人类自动摸牌 */
  private processHumanDraw(): void {
    if (this._state.wall.length === 0) {
      this._state = { ...this._state, phase: MahjongPhase.Finished, winner: -1 };
      this.notify();
      return;
    }

    const newWall = [...this._state.wall];
    const drawnTile = newWall.shift()!;

    const newPlayers = this._state.players.map((p, i) => ({
      ...p,
      hand: i === 0 ? [...p.hand, drawnTile] : [...p.hand],
    }));
    sortHand(newPlayers[0].hand);

    this._state = {
      ...this._state,
      players: newPlayers,
      wall: newWall,
      drawnTile,
      phase: MahjongPhase.Discarding,
      currentPlayer: 0,
      actionRequest: null,
    };
    this.notify();
  }
}
