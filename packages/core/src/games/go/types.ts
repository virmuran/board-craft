import type { GameStateBase } from '../../engine/types';

export const BOARD_SIZE = 13; // 13路棋盘，AI响应更快

export type Stone = 'black' | 'white' | null;

export interface GoState extends GameStateBase {
  board: Stone[][];
  size: number;
  /** 提子数 */
  captures: { black: number; white: number };
  /** 上一步位置（打劫检测） */
  lastMove: { row: number; col: number } | null;
  /** 上一步前棋盘哈希（用于打劫检测） */
  prevBoardHash: string;
  /** 连续 pass 次数 */
  passCount: number;
  /** 贴目（黑贴6.5目） */
  komi: number;
}
