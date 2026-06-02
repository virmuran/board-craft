/**
 * 斗地主 — 游戏控制器
 *
 * 独立于 GameEngine，因为牌类游戏的交互模型与棋盘游戏不同：
 * - 回合制 3 人对战
 * - 叫地主阶段
 * - 选牌出牌（而非点击落子）
 */

import {
  type Card,
  type CardPattern,
  type DouDiZhuState,
  type DdzPlayer,
  DdzPhase,
} from './types';
import {
  createDeck,
  shuffleDeck,
  deal,
  detectPattern,
  comparePatterns,
  findAllPatterns,
} from './engine';

export interface DouDiZhuConfig {
  /** 本地玩家索引（0/1/2） */
  humanIndex: number;
  /** AI 出牌函数 */
  aiPlay: (state: DouDiZhuState, playerIndex: number) => Promise<Card[] | null>;
  /** AI 叫地主函数 */
  aiBid: (state: DouDiZhuState, playerIndex: number) => Promise<number>;
}

export class DouDiZhuGame {
  readonly config: DouDiZhuConfig;
  state!: DouDiZhuState;
  private onChange: (() => void) | null = null;

  constructor(config: DouDiZhuConfig) {
    this.config = config;
    this.newGame();
  }

  /** 注册状态变更回调 */
  onChangeCallback(cb: () => void): void {
    this.onChange = cb;
  }

  private notify(): void {
    this.onChange?.();
  }

  /** 开始新一局 */
  newGame(): void {
    const deck = shuffleDeck(createDeck());
    const { hands, bottom } = deal(deck);

    const players: DdzPlayer[] = [0, 1, 2].map(i => ({
      hand: hands[i],
      name: i === this.config.humanIndex ? '你' : `AI-${i + 1}`,
      isHuman: i === this.config.humanIndex,
      isLandlord: false,
    }));

    this.state = {
      phase: DdzPhase.Bidding,
      players,
      bidPlayerIndex: 0,
      currentPlayerIndex: 0,
      landlordIndex: -1,
      bottomCards: bottom,
      lastPlay: null,
      passCount: 0,
      bidScores: [],
      multiplier: 1,
      winner: null,
      round: 0,
    };
  }

  /** 玩家叫分（0=不叫，1/2/3=叫分） */
  async bid(score: number): Promise<void> {
    if (this.state.phase !== DdzPhase.Bidding) return;

    this.state.bidScores.push(score);

    if (score === 3 || this.state.bidPlayerIndex === 2) {
      // 叫分结束
      this.finishBidding();
      return;
    }

    this.state.bidPlayerIndex++;
    this.notify();

    // 如果轮到 AI 叫分
    if (!this.state.players[this.state.bidPlayerIndex].isHuman) {
      await this.aiBid();
    }
  }

  private async aiBid(): Promise<void> {
    const score = await this.config.aiBid(this.state, this.state.bidPlayerIndex);
    await this.bid(score);
  }

  private finishBidding(): void {
    // 找出最高叫分
    let maxScore = 0;
    let maxIdx = -1;
    for (let i = 0; i < this.state.bidScores.length; i++) {
      if (this.state.bidScores[i] > maxScore) {
        maxScore = this.state.bidScores[i];
        maxIdx = i;
      }
    }

    if (maxIdx === -1) {
      // 没人叫，重新发牌
      this.newGame();
      this.notify();
      return;
    }

    this.state.landlordIndex = maxIdx;
    this.state.players[maxIdx].isLandlord = true;
    this.state.multiplier = maxScore;

    // 底牌给地主
    this.state.players[maxIdx].hand.push(...this.state.bottomCards);
    this.state.players[maxIdx].hand.sort((a, b) => b.rank - a.rank);

    this.state.phase = DdzPhase.Playing;
    this.state.currentPlayerIndex = maxIdx; // 地主先出
    this.state.lastPlay = null;
    this.state.passCount = 0;
    this.state.round = 1;

    this.notify();

    // 如果地主是 AI，自动出牌
    if (!this.state.players[this.state.currentPlayerIndex].isHuman) {
      setTimeout(() => this.aiPlayTurn(), 500);
    }
  }

  /** 玩家出牌 */
  async playCards(cards: Card[]): Promise<{ success: boolean; message?: string }> {
    if (this.state.phase !== DdzPhase.Playing) {
      return { success: false, message: '游戏未开始' };
    }
    if (this.state.currentPlayerIndex !== this.config.humanIndex) {
      return { success: false, message: '还没轮到你' };
    }

    if (cards.length === 0) {
      // 过牌
      if (!this.state.lastPlay) {
        return { success: false, message: '首轮不能过牌' };
      }
      this.state.passCount++;
      this.advanceTurn();
      return { success: true };
    }

    // 牌型检测
    const pattern = detectPattern(cards);
    if (!pattern) {
      return { success: false, message: '无效牌型' };
    }

    // 必须能压过上家
    if (this.state.lastPlay) {
      if (comparePatterns(pattern, this.state.lastPlay.pattern) <= 0) {
        return { success: false, message: '牌不够大' };
      }
    }

    // 从手牌移除
    const player = this.state.players[this.config.humanIndex];
    for (const c of cards) {
      const idx = player.hand.findIndex(h => h.id === c.id);
      if (idx === -1) return { success: false, message: '你没有这张牌' };
      player.hand.splice(idx, 1);
    }

    this.state.lastPlay = { playerIndex: this.config.humanIndex, cards, pattern };
    this.state.passCount = 0;
    this.state.round++;

    // 检查是否出完
    if (player.hand.length === 0) {
      this.endGame();
      return { success: true };
    }

    this.advanceTurn();
    return { success: true };
  }

  /** 玩家叫过牌 */
  async pass(): Promise<{ success: boolean; message?: string }> {
    return this.playCards([]);
  }

  private advanceTurn(): void {
    this.state.currentPlayerIndex = (this.state.currentPlayerIndex + 1) % 3;

    // 如果连续两个人都过了，清空 lastPlay
    if (this.state.passCount >= 2) {
      this.state.lastPlay = null;
      this.state.passCount = 0;
    }

    this.notify();

    // AI 自动出牌
    if (!this.state.players[this.state.currentPlayerIndex].isHuman) {
      setTimeout(() => this.aiPlayTurn(), 600);
    }
  }

  private async aiPlayTurn(): Promise<void> {
    const aiIdx = this.state.currentPlayerIndex;
    const cards = await this.config.aiPlay(this.state, aiIdx);

    if (!cards || cards.length === 0) {
      // AI 过牌
      if (this.state.lastPlay) {
        this.state.passCount++;
      }
      this.advanceTurn();
      return;
    }

    const pattern = detectPattern(cards)!;
    const player = this.state.players[aiIdx];
    for (const c of cards) {
      const idx = player.hand.findIndex(h => h.id === c.id);
      if (idx !== -1) player.hand.splice(idx, 1);
    }

    this.state.lastPlay = { playerIndex: aiIdx, cards, pattern };
    this.state.passCount = 0;
    this.state.round++;

    if (player.hand.length === 0) {
      this.endGame();
      return;
    }

    this.advanceTurn();
  }

  private endGame(): void {
    this.state.phase = DdzPhase.Finished;
    const winner = this.state.players[this.state.currentPlayerIndex].isLandlord
      ? 'landlord'
      : 'farmers';
    this.state.winner = winner;
    this.notify();
  }

  /** 获取当前玩家手牌中所有合法出牌 */
  getValidPlays(): { cards: Card[]; pattern: CardPattern }[] {
    const hand = this.state.players[this.config.humanIndex].hand;
    const all = findAllPatterns(hand);

    if (!this.state.lastPlay) return all;

    return all.filter((p: { pattern: CardPattern }) =>
      comparePatterns(p.pattern, this.state.lastPlay!.pattern) > 0
    );
  }
}
