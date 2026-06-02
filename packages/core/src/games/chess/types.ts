import type { GameStateBase, Position } from '../../engine/types';

export const ROWS = 8;
export const COLS = 8;

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
export type PieceColor = 'white' | 'black';

export interface ChessPiece {
  type: PieceType;
  color: PieceColor;
}

/** Unicode 棋子符号 */
export const PIECE_SYMBOLS: Record<PieceType, Record<PieceColor, string>> = {
  king:   { white: '♔', black: '♚' },
  queen:  { white: '♕', black: '♛' },
  rook:   { white: '♖', black: '♜' },
  bishop: { white: '♗', black: '♝' },
  knight: { white: '♘', black: '♞' },
  pawn:   { white: '♙', black: '♟' },
};

export const PIECE_VALUES: Record<PieceType, number> = {
  king: 20000, queen: 900, rook: 500, bishop: 330, knight: 320, pawn: 100,
};

export type BoardCell = ChessPiece | null;

export interface ChessState extends GameStateBase {
  board: BoardCell[][];
  /** 王车易位权限 [白王翼, 白后翼, 黑王翼, 黑后翼] */
  castlingRights: [boolean, boolean, boolean, boolean];
  /** 吃过路兵目标（上一步兵跳两格的位置） */
  enPassant: Position | null;
  /** 上一步信息 */
  lastMoveInfo: { from: Position; to: Position; captured: ChessPiece | null; promoted: PieceType | null } | null;
}
