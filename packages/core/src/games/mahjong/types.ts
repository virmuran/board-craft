/**
 * 麻将 — 类型定义
 *
 * 中国标准麻将，136张（万/条/饼 × 各9种 + 风牌4种 + 箭牌3种，各×4）
 */

/** 34种牌面 */
export const TILE_TYPES = [
  // 万 (1-9)
  'W1','W2','W3','W4','W5','W6','W7','W8','W9',
  // 条 (1-9)
  'T1','T2','T3','T4','T5','T6','T7','T8','T9',
  // 饼 (1-9)
  'B1','B2','B3','B4','B5','B6','B7','B8','B9',
  // 风
  'EW','SW','WW','NW',
  // 箭
  'DZ','FC','BB',
] as const;

export type TileType = typeof TILE_TYPES[number];

/** 一张牌 */
export interface Tile {
  id: number;
  type: TileType;
}

/** 面子（吃/碰/杠） */
export type MeldType = 'chow' | 'pung' | 'kong' | 'concealed_kong' | 'added_kong';

export interface Meld {
  type: MeldType;
  tiles: Tile[];
  /** 从谁那里拿的（-1 表示自己摸的） */
  fromPlayer: number;
}

/** 操作类型 */
export type ActionType = 'win' | 'kong' | 'pung' | 'chow' | 'pass';

/** 等待玩家响应的动作请求 */
export interface ActionRequest {
  /** 弃牌的玩家 */
  discardingPlayer: number;
  /** 弃的牌 */
  discardedTile: Tile;
  /** 哪些玩家可以执行什么操作 */
  options: ActionOption[];
  /** 等待响应的玩家（按优先级排好序了）*/
  pendingPlayers: number[];
  /** 当前在等哪个玩家响应 */
  currentPending: number;
}

export interface ActionOption {
  player: number;
  actions: ActionType[];
}

/** 游戏阶段 */
export enum MahjongPhase {
  Dealing = 'dealing',
  Drawing = 'drawing',        // 等待摸牌
  Discarding = 'discarding',  // 等待出牌
  WaitingClaim = 'waiting_claim', // 等待其他玩家声明
  WaitingConcealedKong = 'waiting_concealed_kong', // 等待暗杠/加杠决定
  Finished = 'finished',
}

/** 玩家 */
export interface MahjongPlayer {
  name: string;
  /** 手牌 */
  hand: Tile[];
  /** 已亮的面子 */
  melds: Meld[];
  /** 弃牌 */
  discards: Tile[];
  /** 是否听牌 */
  isTenpai: boolean;
  /** 风位（0=东/庄, 1=南, 2=西, 3=北） */
  seatWind: number;
}

/** 弃牌记录 */
export interface DiscardRecord {
  player: number;
  tile: Tile;
}

/** 游戏状态 */
export interface MahjongState {
  phase: MahjongPhase;
  /** 4位玩家（索引0=人类） */
  players: MahjongPlayer[];
  /** 牌墙 */
  wall: Tile[];
  /** 当前回合玩家 */
  currentPlayer: number;
  /** 庄家 */
  dealer: number;
  /** 最近一次摸的牌（当前玩家还没放到手牌里的） */
  drawnTile: Tile | null;
  /** 弃牌池（按时间顺序） */
  discardPool: DiscardRecord[];
  /** 当前的声明请求 */
  actionRequest: ActionRequest | null;
  /** 赢家（-1=无） */
  winner: number;
  /** 赢家手牌（用于展示） */
  winningHand: Tile[] | null;
  /** 胡的牌 */
  winningTile: Tile | null;
  /** 局数 */
  round: number;
}
