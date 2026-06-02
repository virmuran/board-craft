/**
 * 国际跳棋 — 核心规则实现
 *
 * 规则要点：
 * - 10×10 棋盘，仅深色格使用
 * - 普通棋子只能向前斜走，王可前后斜走
 * - 强制吃子：能吃必须吃，能多吃必须多吃
 * - 升王：到达对方底线
 * - 胜负：对方无子可动
 */

import type { GameRules, GameResult, Position } from '../../engine/types';
import { GamePhase, Player } from '../../engine/types';
import { BOARD_SIZE, type CheckersState, type Cell, type Piece, type JumpStep } from './types';

// 四个斜向方向
const DIRECTIONS: [number, number][] = [
  [-1, -1], [-1, 1],  // 向上（白棋方向）
  [1, -1], [1, 1],    // 向下（黑棋方向）
];

function createBoard(): Cell[][] {
  const board: Cell[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array(BOARD_SIZE).fill(null)
  );

  // 黑棋（上方 4 行）
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if ((r + c) % 2 === 1) {
        board[r][c] = { type: 'man', player: 'black' };
      }
    }
  }

  // 白棋（下方 4 行）
  for (let r = 6; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if ((r + c) % 2 === 1) {
        board[r][c] = { type: 'man', player: 'white' };
      }
    }
  }

  return board;
}

function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map(row => row.map(cell => cell ? { ...cell } : null));
}

function isDark(row: number, col: number): boolean {
  return (row + col) % 2 === 1;
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

/**
 * 获取某个位置棋子的所有合法走法
 */
function getMovesForPiece(
  board: Cell[][],
  row: number,
  col: number,
  piece: Piece
): { to: Position; captures: Position[] }[] {
  const moves: { to: Position; captures: Position[] }[] = [];
  const isKing = piece.type === 'king';
  const forward = piece.player === 'black' ? 1 : -1;

  // 检查方向：普通棋子只能向前，王可以双向
  const dirs = isKing
    ? DIRECTIONS
    : [[forward, -1] as [number, number], [forward, 1] as [number, number]];

  // 1. 普通移动（斜走一格到空格）
  for (const [dr, dc] of dirs) {
    const nr = row + dr;
    const nc = col + dc;
    if (inBounds(nr, nc) && isDark(nr, nc) && board[nr][nc] === null) {
      moves.push({ to: { row: nr, col: nc }, captures: [] });
    }
  }

  // 2. 跳吃
  const jumps = findJumps(board, row, col, piece);
  for (const jump of jumps) {
    moves.push({ to: jump.to, captures: jump.captures });
  }

  return moves;
}

/**
 * 递归查找所有可能的跳吃路径
 */
function findJumps(
  board: Cell[][],
  row: number,
  col: number,
  piece: Piece,
  visited: Set<string> = new Set()
): { to: Position; captures: Position[] }[] {
  const results: { to: Position; captures: Position[] }[] = [];
  const isKing = piece.type === 'king';

  for (const [dr, dc] of DIRECTIONS) {
    const mr = row + dr;
    const mc = col + dc;
    const tr = row + 2 * dr;
    const tc = col + 2 * dc;

    if (!inBounds(tr, tc) || !isDark(tr, tc)) continue;
    if (board[tr][tc] !== null) continue;

    const middle = board[mr][mc];
    if (!middle || middle.player === piece.player) continue;

    // 非王不能后退吃子
    if (!isKing) {
      const forward = piece.player === 'black' ? 1 : -1;
      if (dr !== forward) continue;
    }

    const key = `${tr},${tc}`;
    if (visited.has(key)) continue;

    const captured: Position = { row: mr, col: mc };

    // 模拟跳吃后继续跳
    const newBoard = cloneBoard(board);
    newBoard[row][col] = null;
    newBoard[mr][mc] = null;
    newBoard[tr][tc] = piece;

    const newVisited = new Set(visited);
    newVisited.add(`${row},${col}`);

    const furtherJumps = findJumps(newBoard, tr, tc, piece, newVisited);

    if (furtherJumps.length === 0) {
      results.push({ to: { row: tr, col: tc }, captures: [captured] });
    } else {
      for (const fj of furtherJumps) {
        results.push({
          to: fj.to,
          captures: [captured, ...fj.captures],
        });
      }
    }
  }

  return results;
}

/**
 * 获取所有强制吃子的起点位置
 */
function findMandatoryCaptures(board: Cell[][], player: Player): Position[] | null {
  const captures: Position[] = [];
  let maxCaptures = 0;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (!cell || cell.player !== player) continue;

      const jumps = findJumps(board, r, c, cell);
      for (const jump of jumps) {
        const count = jump.captures.length;
        if (count > maxCaptures) {
          captures.length = 0;
          maxCaptures = count;
        }
        if (count === maxCaptures && count > 0) {
          if (!captures.some(p => p.row === r && p.col === c)) {
            captures.push({ row: r, col: c });
          }
        }
      }
    }
  }

  return captures.length > 0 ? captures : null;
}

export const checkersRules: GameRules<CheckersState> = {
  name: 'checkers',
  displayName: '国际跳棋',

  createInitialState(): CheckersState {
    const board = createBoard();
    const mandatoryCaptures = findMandatoryCaptures(board, Player.Black);
    return {
      phase: GamePhase.Playing,
      currentPlayer: Player.Black,
      moves: [],
      result: null,
      board,
      boardSize: BOARD_SIZE,
      mandatoryCaptures,
    };
  },

  isValidMove(state: CheckersState, pos: Position): boolean {
    const piece = state.board[pos.row][pos.col];
    // 检查该位置是否有自己的棋子
    if (!piece || piece.player !== state.currentPlayer) return false;

    // 如果有强制吃子，必须从这些位置走
    if (state.mandatoryCaptures && state.mandatoryCaptures.length > 0) {
      return state.mandatoryCaptures.some(p => p.row === pos.row && p.col === pos.col);
    }

    // 检查是否有合法走法
    const moves = getMovesForPiece(state.board, pos.row, pos.col, piece);
    return moves.length > 0;
  },

  getValidMovesFrom(state: CheckersState, pos: Position): Position[] {
    const piece = state.board[pos.row][pos.col];
    if (!piece) return [];

    const destinations = new Set<string>();

    // 如果有强制吃子，只返回跳吃路径的终点
    if (state.mandatoryCaptures && state.mandatoryCaptures.length > 0) {
      if (!state.mandatoryCaptures.some(p => p.row === pos.row && p.col === pos.col)) {
        return [];
      }
      const jumps = findJumps(state.board, pos.row, pos.col, piece);
      for (const j of jumps) {
        destinations.add(`${j.to.row},${j.to.col}`);
      }
    } else {
      const moves = getMovesForPiece(state.board, pos.row, pos.col, piece);
      for (const m of moves) {
        destinations.add(`${m.to.row},${m.to.col}`);
      }
    }

    return Array.from(destinations).map(s => {
      const [r, c] = s.split(',').map(Number);
      return { row: r, col: c };
    });
  },

  makeMove(state: CheckersState, pos: Position): CheckersState {
    // 自动选择最佳走法（用于 AI）
    const piece = state.board[pos.row][pos.col]!;
    const moves = getMovesForPiece(state.board, pos.row, pos.col, piece);
    if (moves.length === 0) return state;

    const chosen = moves[0]; // AI 会使用 makeMoveFromTo
    return this.makeMoveFromTo!(state, pos, chosen.to);
  },

  makeMoveFromTo(state: CheckersState, from: Position, to: Position): CheckersState {
    const piece = state.board[from.row][from.col]!;
    const newBoard = cloneBoard(state.board);

    // 查找匹配的跳吃路径
    const jumps = findJumps(newBoard, from.row, from.col, piece);
    const matchingJump = jumps.find(j => j.to.row === to.row && j.to.col === to.col);

    if (matchingJump) {
      newBoard[from.row][from.col] = null;
      for (const cap of matchingJump.captures) {
        newBoard[cap.row][cap.col] = null;
      }
      newBoard[to.row][to.col] = piece;

      if (piece.type === 'man') {
        if (
          (piece.player === 'black' && to.row === BOARD_SIZE - 1) ||
          (piece.player === 'white' && to.row === 0)
        ) {
          newBoard[to.row][to.col] = { type: 'king', player: piece.player };
        }
      }
    } else {
      // 普通移动
      newBoard[from.row][from.col] = null;
      newBoard[to.row][to.col] = piece;

      if (piece.type === 'man') {
        if (
          (piece.player === 'black' && to.row === BOARD_SIZE - 1) ||
          (piece.player === 'white' && to.row === 0)
        ) {
          newBoard[to.row][to.col] = { type: 'king', player: piece.player };
        }
      }
    }

    const move = {
      position: to,
      player: state.currentPlayer,
      moveNumber: state.moves.length + 1,
    };

    const nextPlayer = state.currentPlayer === Player.Black ? Player.White : Player.Black;
    const mandatory = findMandatoryCaptures(newBoard, nextPlayer);

    return {
      ...state,
      board: newBoard,
      currentPlayer: nextPlayer,
      moves: [...state.moves, move],
      mandatoryCaptures: mandatory,
    };
  },

  getLegalMoves(state: CheckersState): Position[] {
    const positions: Position[] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.isValidMove(state, { row: r, col: c })) {
          positions.push({ row: r, col: c });
        }
      }
    }
    return positions;
  },

  checkResult(state: CheckersState): GameResult | null {
    const legalMoves = this.getLegalMoves(state);
    if (legalMoves.length === 0) {
      const winner = state.currentPlayer === Player.Black ? Player.White : Player.Black;
      return { winner, reason: '对方无子可动' };
    }

    // 检查是否无子
    let blackCount = 0;
    let whiteCount = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = state.board[r][c];
        if (cell) {
          if (cell.player === 'black') blackCount++;
          else whiteCount++;
        }
      }
    }

    if (blackCount === 0) return { winner: Player.White, reason: '黑棋被吃光' };
    if (whiteCount === 0) return { winner: Player.Black, reason: '白棋被吃光' };

    return null;
  },

  undoMove(state: CheckersState): CheckersState | null {
    if (state.moves.length === 0) return null;
    // 跳棋悔棋较复杂，简化处理：重建初始棋盘回放到上一手
    const prevMoves = state.moves.slice(0, -1);
    let tmpState = this.createInitialState();
    for (const m of prevMoves) {
      tmpState = this.makeMove(tmpState, m.position);
    }
    return tmpState;
  },
};
