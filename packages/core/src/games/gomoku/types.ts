import type { GameStateBase } from '../../engine/types';

/**
 * 棋盘大小（标准五子棋 15x15）
 */
export const BOARD_SIZE = 15;

/**
 * 五子棋游戏状态
 */
export interface GomokuState extends GameStateBase {
  /** 棋盘，null 表示空位，'black'/'white' 表示棋子 */
  board: BoardCell[][];
  /** 棋盘大小 */
  boardSize: number;
}

export type BoardCell = 'black' | 'white' | null;
