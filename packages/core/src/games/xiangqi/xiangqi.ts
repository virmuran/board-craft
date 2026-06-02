/**
 * 中国象棋 — 核心规则
 *
 * 7 种棋子走法：
 * - 将/帅：九宫格内横竖1步
 * - 士/仕：九宫格内斜走1步
 * - 象/相：田字走法，不可过河，注意塞眼
 * - 馬/马：日字走法，注意蹩脚
 * - 車/车：横竖任意步（直线）
 * - 砲/炮：横竖吃子需翻山，移动同车
 * - 卒/兵：未过河只能向前，过河可左右前
 *
 * 胜负：将/帅被吃
 * 特殊：将帅不能对面
 */

import type { GameRules, GameResult, Position } from '../../engine/types';
import { GamePhase, Player } from '../../engine/types';
import { ROWS, COLS, type XiangqiState, type BoardCell, type XiangqiPiece, type PieceType } from './types';

function createBoard(): BoardCell[][] {
  const B: BoardCell[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

  const setup = (row: number, color: 'black' | 'red') => {
    const back: PieceType[] = ['rook', 'horse', 'elephant', 'advisor', 'king', 'advisor', 'elephant', 'horse', 'rook'];
    for (let c = 0; c < 9; c++) {
      B[row][c] = { type: back[c], color };
    }
    B[row === 0 ? 2 : 7][1] = { type: 'cannon', color };
    B[row === 0 ? 2 : 7][7] = { type: 'cannon', color };
    B[row === 0 ? 3 : 6][0] = { type: 'pawn', color };
    B[row === 0 ? 3 : 6][2] = { type: 'pawn', color };
    B[row === 0 ? 3 : 6][4] = { type: 'pawn', color };
    B[row === 0 ? 3 : 6][6] = { type: 'pawn', color };
    B[row === 0 ? 3 : 6][8] = { type: 'pawn', color };
  };

  setup(0, 'black');
  setup(9, 'red');
  return B;
}

function cloneBoard(b: BoardCell[][]): BoardCell[][] {
  return b.map(row => row.map(cell => cell ? { ...cell } : null));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

/** 对方颜色 */
function opponent(c: 'red' | 'black'): 'red' | 'black' {
  return c === 'red' ? 'black' : 'red';
}

/** 生成棋子所有合法走法 */
function generateMoves(
  board: BoardCell[][],
  row: number, col: number,
  piece: XiangqiPiece
): Position[] {
  const moves: Position[] = [];
  const { type, color } = piece;

  const canMoveTo = (r: number, c: number): boolean => {
    if (!inBounds(r, c)) return false;
    const target = board[r][c];
    return !target || target.color !== color;
  };

  switch (type) {
    case 'king': {
      // 九宫内横竖1步
      const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
      const [minR, maxR] = color === 'red' ? [7, 9] : [0, 2];
      const [minC, maxC] = [3, 5];
      for (const [dr, dc] of dirs) {
        const nr = row + dr, nc = col + dc;
        if (nr >= minR && nr <= maxR && nc >= minC && nc <= maxC && canMoveTo(nr, nc)) {
          moves.push({ row: nr, col: nc });
        }
      }
      break;
    }
    case 'advisor': {
      const dirs = [[1,1],[1,-1],[-1,1],[-1,-1]];
      const [minR, maxR] = color === 'red' ? [7, 9] : [0, 2];
      const [minC, maxC] = [3, 5];
      for (const [dr, dc] of dirs) {
        const nr = row + dr, nc = col + dc;
        if (nr >= minR && nr <= maxR && nc >= minC && nc <= maxC && canMoveTo(nr, nc)) {
          moves.push({ row: nr, col: nc });
        }
      }
      break;
    }
    case 'elephant': {
      const jumps = [[2,2],[2,-2],[-2,2],[-2,-2]];
      const eyes  = [[1,1],[1,-1],[-1,1],[-1,-1]];
      const maxR = color === 'red' ? 5 : 9; // 不能过河
      const minR = color === 'red' ? 0 : 4;
      for (let i = 0; i < 4; i++) {
        const [dr, dc] = jumps[i];
        const [er, ec] = eyes[i];
        const nr = row + dr, nc = col + dc;
        if (nr >= minR && nr <= maxR && canMoveTo(nr, nc)) {
          // 塞眼检查
          if (!board[row + er][col + ec]) {
            moves.push({ row: nr, col: nc });
          }
        }
      }
      break;
    }
    case 'horse': {
      const jumps: [number, number, number, number][] = [
        [-2, -1, -1, 0], [-2, 1, -1, 0],
        [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [-1, 2, 0, 1],
        [1, -2, 0, -1], [1, 2, 0, 1],
      ];
      for (const [dr, dc, lr, lc] of jumps) {
        const nr = row + dr, nc = col + dc;
        if (canMoveTo(nr, nc) && !board[row + lr][col + lc]) {
          moves.push({ row: nr, col: nc });
        }
      }
      break;
    }
    case 'rook': {
      for (const [dr, dc] of [[0,1],[0,-1],[1,0],[-1,0]]) {
        let nr = row + dr, nc = col + dc;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!target) {
            moves.push({ row: nr, col: nc });
          } else {
            if (target.color !== color) moves.push({ row: nr, col: nc });
            break;
          }
          nr += dr; nc += dc;
        }
      }
      break;
    }
    case 'cannon': {
      for (const [dr, dc] of [[0,1],[0,-1],[1,0],[-1,0]]) {
        let nr = row + dr, nc = col + dc;
        // 移动（不吃子）
        while (inBounds(nr, nc) && !board[nr][nc]) {
          moves.push({ row: nr, col: nc });
          nr += dr; nc += dc;
        }
        // 跳过第一个棋子（炮架），找目标
        if (inBounds(nr, nc)) { nr += dr; nc += dc; }
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (target) {
            if (target.color !== color) moves.push({ row: nr, col: nc });
            break;
          }
          nr += dr; nc += dc;
        }
      }
      break;
    }
    case 'pawn': {
      const forward = color === 'red' ? -1 : 1;
      const hasRiver = color === 'red' ? row <= 4 : row >= 5;
      // 前进
      const fr = row + forward;
      if (canMoveTo(fr, col)) moves.push({ row: fr, col });
      // 过河后可以左右
      if (hasRiver) {
        if (canMoveTo(row, col - 1)) moves.push({ row, col: col - 1 });
        if (canMoveTo(row, col + 1)) moves.push({ row, col: col + 1 });
      }
      break;
    }
  }

  // 将帅对面检测：走子后不能导致将帅对面
  return moves.filter(m => !wouldKingsFace(board, row, col, m.row, m.col, piece));
}

/** 模拟走子后，将帅是否对面 */
function wouldKingsFace(
  board: BoardCell[][], fromR: number, fromC: number,
  toR: number, toC: number, piece: XiangqiPiece
): boolean {
  const newBoard = cloneBoard(board);
  newBoard[fromR][fromC] = null;
  newBoard[toR][toC] = piece;

  // 找两个将/帅
  let redKing: Position | null = null;
  let blackKing: Position | null = null;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = newBoard[r][c];
      if (cell?.type === 'king') {
        if (cell.color === 'red') redKing = { row: r, col: c };
        else blackKing = { row: r, col: c };
      }
    }
  }

  if (!redKing || !blackKing) return false;
  if (redKing.col !== blackKing.col) return false;

  // 同列，检查中间是否有棋子
  const minR = Math.min(redKing.row, blackKing.row);
  const maxR = Math.max(redKing.row, blackKing.row);
  for (let r = minR + 1; r < maxR; r++) {
    if (newBoard[r][redKing.col]) return false;
  }

  return true; // 将帅对面！
}

export const xiangqiRules: GameRules<XiangqiState> = {
  name: 'xiangqi',
  displayName: '中国象棋',

  createInitialState(): XiangqiState {
    const board = createBoard();
    return {
      phase: GamePhase.Playing,
      currentPlayer: Player.White, // 红先
      moves: [],
      result: null,
      board,
      rows: ROWS,
      cols: COLS,
      lastMoveInfo: null,
    };
  },

  isValidMove(state: XiangqiState, pos: Position): boolean {
    const piece = state.board[pos.row][pos.col];
    if (!piece) return false;
    const playerColor = state.currentPlayer === Player.White ? 'red' : 'black';
    return piece.color === playerColor;
  },

  getValidMovesFrom(state: XiangqiState, pos: Position): Position[] {
    const piece = state.board[pos.row][pos.col];
    if (!piece) return [];
    return generateMoves(state.board, pos.row, pos.col, piece);
  },

  makeMove(state: XiangqiState, pos: Position): XiangqiState {
    // 不支持自动走，用 makeMoveFromTo
    return state;
  },

  makeMoveFromTo(state: XiangqiState, from: Position, to: Position): XiangqiState {
    const piece = state.board[from.row][from.col]!;
    const captured = state.board[to.row][to.col];
    const newBoard = cloneBoard(state.board);
    newBoard[from.row][from.col] = null;
    newBoard[to.row][to.col] = piece;

    const move = {
      position: to,
      player: state.currentPlayer,
      moveNumber: state.moves.length + 1,
    };

    const nextPlayer = state.currentPlayer === Player.Black ? Player.White : Player.Black;

    return {
      ...state,
      board: newBoard,
      currentPlayer: nextPlayer,
      moves: [...state.moves, move],
      lastMoveInfo: { from, to, captured },
    };
  },

  getLegalMoves(state: XiangqiState): Position[] {
    const moves: Position[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.isValidMove(state, { row: r, col: c })) {
          moves.push({ row: r, col: c });
        }
      }
    }
    return moves;
  },

  checkResult(state: XiangqiState): GameResult | null {
    // 检测将/帅是否还在
    let hasRed = false, hasBlack = false;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = state.board[r][c];
        if (cell?.type === 'king') {
          if (cell.color === 'red') hasRed = true;
          else hasBlack = true;
        }
      }
    }

    if (!hasRed) return { winner: Player.Black, reason: '红方被将死' };
    if (!hasBlack) return { winner: Player.White, reason: '黑方被将死' };

    return null;
  },

  undoMove(state: XiangqiState): XiangqiState | null {
    if (!state.lastMoveInfo || state.moves.length === 0) return null;
    const { from, to, captured } = state.lastMoveInfo;
    const newBoard = cloneBoard(state.board);
    // 恢复棋子
    newBoard[from.row][from.col] = newBoard[to.row][to.col];
    newBoard[to.row][to.col] = captured;
    // 恢复上一步的玩家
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
