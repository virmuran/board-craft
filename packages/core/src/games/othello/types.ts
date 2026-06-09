import type { GameStateBase, Position } from '../../engine/types';

/**
 * 黑白棋棋盘大小（标准 8×8）
 */
export const BOARD_SIZE = 8;

/**
 * 棋盘格子：黑子 / 白子 / 空
 */
export type OthelloCell = 'black' | 'white' | null;

/**
 * 黑白棋游戏状态
 */
export interface OthelloState extends GameStateBase {
  /** 8×8 棋盘 */
  board: OthelloCell[][];
  /** 棋盘大小 */
  boardSize: number;
  /** 上一步落子位置 */
  lastMove: Position | null;
  /** 被翻的棋子位置（用于 UI 高亮） */
  flippedPositions: Position[];
  /** 黑子数量 */
  blackCount: number;
  /** 白子数量 */
  whiteCount: number;
}
