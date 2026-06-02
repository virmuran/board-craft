/**
 * 斗地主 — 卡牌与牌型定义
 */

/** 花色 */
export type Suit = 'spades' | 'hearts' | 'clubs' | 'diamonds' | 'joker';

/** 卡牌 */
export interface Card {
  suit: Suit;
  /** 3=3, ..., 13=K, 14=A, 15=2, 16=小王, 17=大王 */
  rank: number;
  id: string; // e.g. "H10", "S2", "JK1"
}

/** 牌型 */
export type CardPattern =
  | { type: 'single'; rank: number }
  | { type: 'pair'; rank: number }
  | { type: 'triple'; rank: number }
  | { type: 'triple_one'; rank: number; kicker: number }
  | { type: 'triple_pair'; rank: number; kicker: number }
  | { type: 'straight'; fromRank: number; length: number }
  | { type: 'straight_pairs'; fromRank: number; length: number }
  | { type: 'plane'; fromRank: number; count: number }
  | { type: 'plane_singles'; fromRank: number; count: number; kickers: number[] }
  | { type: 'plane_pairs'; fromRank: number; count: number; kickers: number[] }
  | { type: 'four_two'; rank: number; kickers: number[] }
  | { type: 'four_two_pairs'; rank: number; kickers: number[] }
  | { type: 'bomb'; rank: number }
  | { type: 'rocket' };

export type PatternType = CardPattern['type'];

/** 牌型等级（用于比较大小） */
export const PATTERN_RANK: Record<PatternType, number> = {
  single: 1, pair: 2, triple: 3, triple_one: 4, triple_pair: 5,
  straight: 6, straight_pairs: 7,
  plane: 8, plane_singles: 9, plane_pairs: 10,
  four_two: 11, four_two_pairs: 12,
  bomb: 13, rocket: 14,
};

/** 游戏阶段 */
export enum DdzPhase {
  Bidding = 'bidding',
  Playing = 'playing',
  Finished = 'finished',
}

/** 玩家 */
export interface DdzPlayer {
  hand: Card[];
  name: string;
  isHuman: boolean;
  isLandlord: boolean;
}

/** 斗地主游戏状态 */
export interface DouDiZhuState {
  phase: DdzPhase;
  players: DdzPlayer[];
  /** 当前叫地主轮到谁 */
  bidPlayerIndex: number;
  /** 当前出牌轮到谁 */
  currentPlayerIndex: number;
  /** 地主索引 */
  landlordIndex: number;
  /** 底牌（叫地主前隐藏） */
  bottomCards: Card[];
  /** 最后一手出牌 */
  lastPlay: { playerIndex: number; cards: Card[]; pattern: CardPattern } | null;
  /** 连续过牌次数 */
  passCount: number;
  /** 玩家叫分记录 */
  bidScores: number[];
  /** 当前倍数 */
  multiplier: number;
  /** 结果 */
  winner: 'landlord' | 'farmers' | null;
  /** 回合数 */
  round: number;
}
