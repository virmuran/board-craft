import type { GameStateBase, Position } from '../../engine/types';

export const ROWS = 10;
export const COLS = 9;

/** 棋子类型 */
export type PieceType = 'king' | 'advisor' | 'elephant' | 'horse' | 'rook' | 'cannon' | 'pawn';

/** 棋子颜色 */
export type PieceColor = 'red' | 'black';

/** 棋子 */
export interface XiangqiPiece {
  type: PieceType;
  color: PieceColor;
}

/** 展示名 */
export const PIECE_NAMES: Record<PieceType, Record<PieceColor, string>> = {
  king:     { red: '帅', black: '将' },
  advisor:  { red: '仕', black: '士' },
  elephant: { red: '相', black: '象' },
  horse:    { red: '馬', black: '馬' },
  rook:     { red: '車', black: '車' },
  cannon:   { red: '炮', black: '砲' },
  pawn:     { red: '兵', black: '卒' },
};

/** 棋子权重 */
export const PIECE_VALUES: Record<PieceType, number> = {
  king: 10000, advisor: 20, elephant: 20, horse: 40, rook: 90, cannon: 45, pawn: 10,
};

export type BoardCell = XiangqiPiece | null;

export interface XiangqiState extends GameStateBase {
  board: BoardCell[][];
  rows: number;
  cols: number;
  /** 上一步信息（悔棋用） */
  lastMoveInfo: { from: Position; to: Position; captured: XiangqiPiece | null } | null;
}
