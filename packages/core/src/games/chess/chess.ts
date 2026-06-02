/**
 * 国际象棋 — 核心规则
 *
 * 包含：基本走法、王车易位、吃过路兵、兵升变、将军检测
 */

import type { GameRules, GameResult, Position } from '../../engine/types';
import { GamePhase, Player } from '../../engine/types';
import { ROWS, COLS, type ChessState, type BoardCell, type ChessPiece, type PieceType } from './types';

function createBoard(): BoardCell[][] {
  const B: BoardCell[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const back: PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  for (let c = 0; c < 8; c++) {
    B[0][c] = { type: back[c], color: 'black' };
    B[1][c] = { type: 'pawn', color: 'black' };
    B[6][c] = { type: 'pawn', color: 'white' };
    B[7][c] = { type: back[c], color: 'white' };
  }
  return B;
}

function cloneBoard(b: BoardCell[][]): BoardCell[][] {
  return b.map(row => row.map(cell => cell ? { ...cell } : null));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function opponent(c: 'white' | 'black'): 'white' | 'black' {
  return c === 'white' ? 'black' : 'white';
}

/** 找王的位置 */
function findKing(board: BoardCell[][], color: 'white' | 'black'): Position | null {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (board[r][c]?.type === 'king' && board[r][c]?.color === color)
        return { row: r, col: c };
  return null;
}

/** 某个颜色是否被将军 */
function isInCheck(board: BoardCell[][], color: 'white' | 'black'): boolean {
  const king = findKing(board, color);
  if (!king) return true;
  const enemy = opponent(color);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.color === enemy) {
        const moves = getRawMoves(board, r, c, p, null);
        if (moves.some(m => m.row === king.row && m.col === king.col)) return true;
      }
    }
  }
  return false;
}

/** 走子后是否会导致自己被将军 */
function moveLeadsToCheck(
  board: BoardCell[][], fromR: number, fromC: number, toR: number, toC: number,
  piece: ChessPiece, color: 'white' | 'black'
): boolean {
  const newBoard = cloneBoard(board);
  newBoard[fromR][fromC] = null;
  newBoard[toR][toC] = piece;
  return isInCheck(newBoard, color);
}

/** 生成裸走法（不含将军检测） */
function getRawMoves(
  board: BoardCell[][], row: number, col: number,
  piece: ChessPiece, enPassant: Position | null
): Position[] {
  const moves: Position[] = [];
  const { type, color } = piece;
  const opp = opponent(color);

  const canEmpty = (r: number, c: number) => inBounds(r, c) && !board[r][c];
  const canCapture = (r: number, c: number) => inBounds(r, c) && board[r][c]?.color === opp;

  switch (type) {
    case 'king': {
      for (const [dr, dc] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]) {
        const nr = row + dr, nc = col + dc;
        if (canEmpty(nr, nc) || canCapture(nr, nc)) moves.push({ row: nr, col: nc });
      }
      break;
    }
    case 'queen':
    case 'rook': {
      const dirs = type === 'queen' ? [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]
        : [[0,1],[0,-1],[1,0],[-1,0]];
      for (const [dr, dc] of dirs) {
        let nr = row + dr, nc = col + dc;
        while (inBounds(nr, nc)) {
          if (!board[nr][nc]) { moves.push({ row: nr, col: nc }); }
          else { if (board[nr][nc]!.color === opp) moves.push({ row: nr, col: nc }); break; }
          nr += dr; nc += dc;
        }
      }
      break;
    }
    case 'bishop': {
      for (const [dr, dc] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
        let nr = row + dr, nc = col + dc;
        while (inBounds(nr, nc)) {
          if (!board[nr][nc]) { moves.push({ row: nr, col: nc }); }
          else { if (board[nr][nc]!.color === opp) moves.push({ row: nr, col: nc }); break; }
          nr += dr; nc += dc;
        }
      }
      break;
    }
    case 'knight': {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        const nr = row + dr, nc = col + dc;
        if (canEmpty(nr, nc) || canCapture(nr, nc)) moves.push({ row: nr, col: nc });
      }
      break;
    }
    case 'pawn': {
      const dir = color === 'white' ? -1 : 1;
      const startRow = color === 'white' ? 6 : 1;
      // 前进
      if (canEmpty(row + dir, col)) moves.push({ row: row + dir, col });
      if (row === startRow && canEmpty(row + dir, col) && canEmpty(row + 2 * dir, col))
        moves.push({ row: row + 2 * dir, col });
      // 吃子
      for (const dc of [-1, 1]) {
        if (canCapture(row + dir, col + dc)) moves.push({ row: row + dir, col: col + dc });
        // 吃过路兵
        if (enPassant && enPassant.row === row + dir && enPassant.col === col + dc)
          moves.push({ row: row + dir, col: col + dc });
      }
      break;
    }
  }
  return moves;
}

/** 合法走法（过滤将军） */
function getLegalMovesForPiece(
  state: ChessState, row: number, col: number
): Position[] {
  const piece = state.board[row][col];
  if (!piece) return [];
  const color = piece.color;
  let moves = getRawMoves(state.board, row, col, piece, state.enPassant);

  // 王车易位
  if (piece.type === 'king') {
    const backRow = color === 'white' ? 7 : 0;
    if (row === backRow && col === 4) {
      // 王翼
      const kIdx = color === 'white' ? 0 : 2;
      if (state.castlingRights[kIdx] &&
          !state.board[backRow][5] && !state.board[backRow][6] &&
          !isInCheck(state.board, color) &&
          !moveLeadsToCheck(state.board, backRow, 4, backRow, 5, piece, color) &&
          !moveLeadsToCheck(state.board, backRow, 4, backRow, 6, piece, color)) {
        moves.push({ row: backRow, col: 6 });
      }
      // 后翼
      const qIdx = color === 'white' ? 1 : 3;
      if (state.castlingRights[qIdx] &&
          !state.board[backRow][1] && !state.board[backRow][2] && !state.board[backRow][3] &&
          !isInCheck(state.board, color) &&
          !moveLeadsToCheck(state.board, backRow, 4, backRow, 3, piece, color) &&
          !moveLeadsToCheck(state.board, backRow, 4, backRow, 2, piece, color)) {
        moves.push({ row: backRow, col: 2 });
      }
    }
  }

  // 过滤将军走法
  return moves.filter(m => !moveLeadsToCheck(state.board, row, col, m.row, m.col, piece, color));
}

export const chessRules: GameRules<ChessState> = {
  name: 'chess',
  displayName: '国际象棋',

  createInitialState(): ChessState {
    return {
      phase: GamePhase.Playing,
      currentPlayer: Player.White,
      moves: [],
      result: null,
      board: createBoard(),
      castlingRights: [true, true, true, true],
      enPassant: null,
      lastMoveInfo: null,
    };
  },

  isValidMove(state: ChessState, pos: Position): boolean {
    const piece = state.board[pos.row][pos.col];
    if (!piece) return false;
    const pColor = state.currentPlayer === Player.White ? 'white' : 'black';
    return piece.color === pColor;
  },

  getValidMovesFrom(state: ChessState, pos: Position): Position[] {
    return getLegalMovesForPiece(state, pos.row, pos.col);
  },

  makeMove(state: ChessState, pos: Position): ChessState {
    return state;
  },

  makeMoveFromTo(state: ChessState, from: Position, to: Position): ChessState {
    const piece = state.board[from.row][from.col]!;
    const captured = state.board[to.row][to.col];
    const newBoard = cloneBoard(state.board);
    const color = piece.color;
    let promoted: PieceType | null = null;

    newBoard[from.row][from.col] = null;

    // 吃过路兵
    if (piece.type === 'pawn' && state.enPassant &&
        to.row === state.enPassant.row && to.col === state.enPassant.col) {
      const captureRow = color === 'white' ? to.row + 1 : to.row - 1;
      newBoard[captureRow][to.col] = null;
    }

    newBoard[to.row][to.col] = piece;

    // 兵升变（自动升后）
    if (piece.type === 'pawn' && (to.row === 0 || to.row === 7)) {
      newBoard[to.row][to.col] = { type: 'queen', color };
      promoted = 'queen';
    }

    // 王车易位 — 移动车
    if (piece.type === 'king' && Math.abs(to.col - from.col) === 2) {
      const rookCol = to.col === 6 ? 7 : 0;
      const newRookCol = to.col === 6 ? 5 : 3;
      newBoard[from.row][rookCol] = null;
      newBoard[from.row][newRookCol] = { type: 'rook', color };
    }

    // 更新易位权限
    const cr = [...state.castlingRights] as [boolean, boolean, boolean, boolean];
    if (piece.type === 'king') {
      if (color === 'white') { cr[0] = false; cr[1] = false; }
      else { cr[2] = false; cr[3] = false; }
    }
    if (piece.type === 'rook') {
      if (color === 'white' && from.row === 7) {
        if (from.col === 0) cr[1] = false;
        if (from.col === 7) cr[0] = false;
      }
      if (color === 'black' && from.row === 0) {
        if (from.col === 0) cr[3] = false;
        if (from.col === 7) cr[2] = false;
      }
    }

    // 吃过路兵目标
    let ep: Position | null = null;
    if (piece.type === 'pawn' && Math.abs(to.row - from.row) === 2) {
      ep = { row: (from.row + to.row) / 2, col: from.col };
    }

    const move = { position: to, player: state.currentPlayer, moveNumber: state.moves.length + 1 };
    const nextPlayer = state.currentPlayer === Player.Black ? Player.White : Player.Black;

    return {
      ...state,
      board: newBoard,
      currentPlayer: nextPlayer,
      moves: [...state.moves, move],
      castlingRights: cr,
      enPassant: ep,
      lastMoveInfo: { from, to, captured, promoted },
    };
  },

  getLegalMoves(state: ChessState): Position[] {
    const moves: Position[] = [];
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (this.isValidMove(state, { row: r, col: c }))
          moves.push({ row: r, col: c });
    return moves;
  },

  checkResult(state: ChessState): GameResult | null {
    const color = state.currentPlayer === Player.White ? 'white' : 'black';
    // 检查是否有合法走法
    let hasMove = false;
    for (let r = 0; r < ROWS && !hasMove; r++)
      for (let c = 0; c < COLS && !hasMove; c++)
        if (this.isValidMove(state, { row: r, col: c }))
          if (getLegalMovesForPiece(state, r, c).length > 0)
            hasMove = true;

    if (!hasMove) {
      if (isInCheck(state.board, color)) {
        const winner = color === 'white' ? Player.Black : Player.White;
        return { winner, reason: '将死' };
      }
      return { winner: 'draw', reason: '逼和' };
    }

    return null;
  },

  undoMove(state: ChessState): ChessState | null {
    if (!state.lastMoveInfo || state.moves.length === 0) return null;
    const { from, to, captured, promoted } = state.lastMoveInfo;
    const newBoard = cloneBoard(state.board);
    const piece = newBoard[to.row][to.col]!;

    if (promoted) {
      newBoard[from.row][from.col] = { type: 'pawn', color: piece.color };
    } else {
      newBoard[from.row][from.col] = piece;
    }
    newBoard[to.row][to.col] = captured;

    const prevPlayer = state.currentPlayer === Player.White ? Player.Black : Player.White;
    return {
      ...state,
      phase: GamePhase.Playing,
      result: null,
      board: newBoard,
      moves: state.moves.slice(0, -1),
      currentPlayer: prevPlayer,
      lastMoveInfo: null,
    };
  },
};
