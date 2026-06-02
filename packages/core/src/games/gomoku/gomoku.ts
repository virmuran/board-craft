/**
 * 五子棋 — 核心规则实现
 *
 * 规则：
 * - 15×15 棋盘
 * - 黑先白后
 * - 五子连珠（横/竖/斜）即胜
 * - 棋盘下满为平局
 */

import type { GameRules, GameResult, Position } from '../../engine/types';
import { GamePhase, Player } from '../../engine/types';
import { BOARD_SIZE, type GomokuState, type BoardCell } from './types';

/** 四个检测方向：水平、垂直、主对角线、副对角线 */
const DIRECTIONS: [number, number][] = [
  [0, 1],   // 水平 →
  [1, 0],   // 垂直 ↓
  [1, 1],   // 主对角线 ↘
  [1, -1],  // 副对角线 ↙
];

function createEmptyBoard(size: number): BoardCell[][] {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function cloneBoard(board: BoardCell[][]): BoardCell[][] {
  return board.map(row => [...row]);
}

/**
 * 检查某个方向上从指定位置出发的连子数
 */
function countConsecutive(
  board: BoardCell[][],
  row: number,
  col: number,
  dr: number,
  dc: number,
  player: Player
): number {
  let count = 0;
  let r = row + dr;
  let c = col + dc;

  while (
    r >= 0 && r < board.length &&
    c >= 0 && c < board[0].length &&
    board[r][c] === player
  ) {
    count++;
    r += dr;
    c += dc;
  }

  return count;
}

/**
 * 检测是否五子连珠
 */
function checkWin(board: BoardCell[][], lastMove: Position, player: Player): boolean {
  for (const [dr, dc] of DIRECTIONS) {
    // 正方向 + 反方向连子数
    const count =
      1 + // 当前棋子
      countConsecutive(board, lastMove.row, lastMove.col, dr, dc, player) +
      countConsecutive(board, lastMove.row, lastMove.col, -dr, -dc, player);

    if (count >= 5) return true;
  }
  return false;
}

function checkDraw(board: BoardCell[][]): boolean {
  return board.every(row => row.every(cell => cell !== null));
}

export const gomokuRules: GameRules<GomokuState> = {
  name: 'gomoku',
  displayName: '五子棋',

  createInitialState(): GomokuState {
    return {
      phase: GamePhase.Playing,
      currentPlayer: Player.Black,
      moves: [],
      result: null,
      board: createEmptyBoard(BOARD_SIZE),
      boardSize: BOARD_SIZE,
    };
  },

  isValidMove(state: GomokuState, pos: Position): boolean {
    return (
      pos.row >= 0 && pos.row < state.boardSize &&
      pos.col >= 0 && pos.col < state.boardSize &&
      state.board[pos.row][pos.col] === null
    );
  },

  makeMove(state: GomokuState, pos: Position): GomokuState {
    const newBoard = cloneBoard(state.board);
    newBoard[pos.row][pos.col] = state.currentPlayer;

    const move = {
      position: pos,
      player: state.currentPlayer,
      moveNumber: state.moves.length + 1,
    };

    return {
      ...state,
      board: newBoard,
      currentPlayer:
        state.currentPlayer === Player.Black ? Player.White : Player.Black,
      moves: [...state.moves, move],
    };
  },

  getLegalMoves(state: GomokuState): Position[] {
    const moves: Position[] = [];
    for (let r = 0; r < state.boardSize; r++) {
      for (let c = 0; c < state.boardSize; c++) {
        if (state.board[r][c] === null) {
          moves.push({ row: r, col: c });
        }
      }
    }
    return moves;
  },

  checkResult(state: GomokuState): GameResult | null {
    const lastMove = state.moves[state.moves.length - 1];
    if (!lastMove) return null;

    if (checkWin(state.board, lastMove.position, lastMove.player)) {
      return {
        winner: lastMove.player,
        reason: '五子连珠',
      };
    }

    if (checkDraw(state.board)) {
      return {
        winner: 'draw',
        reason: '棋盘下满，平局',
      };
    }

    return null;
  },

  undoMove(state: GomokuState): GomokuState | null {
    if (state.moves.length === 0) return null;

    const prevMoves = state.moves.slice(0, -1);
    const lastMove = state.moves[state.moves.length - 1];

    // 重建棋盘（简单但清晰的实现）
    const board = createEmptyBoard(state.boardSize);
    for (const move of prevMoves) {
      board[move.position.row][move.position.col] = move.player;
    }

    return {
      ...state,
      phase: GamePhase.Playing,
      result: null,
      board,
      moves: prevMoves,
      currentPlayer: lastMove.player,
    };
  },
};
