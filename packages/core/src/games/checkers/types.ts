import type { GameStateBase, Position } from '../../engine/types';

/**
 * 国际跳棋 — 10×10 棋盘
 * 只使用深色格（共50格可用）
 */
export const BOARD_SIZE = 10;

/**
 * 棋子类型
 */
export type PieceType = 'man' | 'king';

/**
 * 棋盘上的棋子
 */
export interface Piece {
  type: PieceType;
  player: 'black' | 'white';
}

/**
 * 棋盘格子 — null 表示空格
 */
export type Cell = Piece | null;

/**
 * 跳棋游戏状态
 */
export interface CheckersState extends GameStateBase {
  board: Cell[][];
  boardSize: number;
  /** 强制吃子起始位置（如存在必须吃子） */
  mandatoryCaptures: Position[] | null;
}

/**
 * 走法：一个或多个跳跃
 */
export interface JumpStep {
  from: Position;
  to: Position;
  captured: Position;
}
