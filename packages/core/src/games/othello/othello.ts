/**
 * 黑白棋（Othello / Reversi）— 核心规则实现
 *
 * 规则：
 * - 8×8 棋盘，初始中央四子交叉放置
 * - 黑先白后，落子必须至少翻转一颗对方棋子
 * - 翻转规则：沿8个方向，夹在己方棋子之间的对方棋子全部翻转为己方
 * - 无合法走法时自动跳过
 * - 双方都无合法走法时终局，子多者胜
 */

import type { GameRules, GameResult, Position } from '../../engine/types';
import { GamePhase, Player } from '../../engine/types';
import { BOARD_SIZE, type OthelloState, type OthelloCell } from './types';

/** 8 个方向增量 */
const DIRECTIONS: [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

function createInitialBoard(): OthelloCell[][] {
  const board: OthelloCell[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array(BOARD_SIZE).fill(null)
  );
  // 标准初始布局：中央四子交叉
  const mid = BOARD_SIZE / 2;
  board[mid - 1][mid - 1] = Player.White;
  board[mid - 1][mid] = Player.Black;
  board[mid][mid - 1] = Player.Black;
  board[mid][mid] = Player.White;
  return board;
}

function cloneBoard(board: OthelloCell[][]): OthelloCell[][] {
  return board.map(row => [...row]);
}

/**
 * 在指定方向上查找会被翻转的棋子
 */
function getFlipsInDirection(
  board: OthelloCell[][],
  row: number,
  col: number,
  dr: number,
  dc: number,
  player: Player
): Position[] {
  const opponent = player === Player.Black ? Player.White : Player.Black;
  const flips: Position[] = [];
  let r = row + dr;
  let c = col + dc;

  // 沿方向寻找对方棋子
  while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === opponent) {
    flips.push({ row: r, col: c });
    r += dr;
    c += dc;
  }

  // 末尾必须是己方棋子才算有效翻转
  if (flips.length > 0 && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) {
    return flips;
  }

  return [];
}

/**
 * 获取一步棋所有被翻转的棋子位置
 */
export function getAllFlips(
  board: OthelloCell[][],
  row: number,
  col: number,
  player: Player
): Position[] {
  if (board[row][col] !== null) return [];

  const allFlips: Position[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    allFlips.push(...getFlipsInDirection(board, row, col, dr, dc, player));
  }
  return allFlips;
}

/**
 * 计算棋子数量
 */
function countPieces(board: OthelloCell[][]): { black: number; white: number } {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === Player.Black) black++;
      else if (cell === Player.White) white++;
    }
  }
  return { black, white };
}

export const othelloRules: GameRules<OthelloState> = {
  name: 'othello',
  displayName: '黑白棋',

  createInitialState(): OthelloState {
    const board = createInitialBoard();
    const counts = countPieces(board);
    return {
      phase: GamePhase.Playing,
      currentPlayer: Player.Black,
      moves: [],
      result: null,
      board,
      boardSize: BOARD_SIZE,
      lastMove: null,
      flippedPositions: [],
      blackCount: counts.black,
      whiteCount: counts.white,
    };
  },

  isValidMove(state: OthelloState, pos: Position): boolean {
    if (pos.row < 0 || pos.row >= BOARD_SIZE || pos.col < 0 || pos.col >= BOARD_SIZE) return false;
    if (state.board[pos.row][pos.col] !== null) return false;
    return getAllFlips(state.board, pos.row, pos.col, state.currentPlayer).length > 0;
  },

  makeMove(state: OthelloState, pos: Position): OthelloState {
    const flips = getAllFlips(state.board, pos.row, pos.col, state.currentPlayer);
    if (flips.length === 0) return state; // 非法走法，不变

    const newBoard = cloneBoard(state.board);
    newBoard[pos.row][pos.col] = state.currentPlayer;

    // 翻转所有被夹住的棋子
    for (const f of flips) {
      newBoard[f.row][f.col] = state.currentPlayer;
    }

    const move = {
      position: pos,
      player: state.currentPlayer,
      moveNumber: state.moves.length + 1,
    };

    const nextPlayer = state.currentPlayer === Player.Black ? Player.White : Player.Black;
    const counts = countPieces(newBoard);

    // 检查下一个玩家是否有合法走法
    const nextHasMoves = this.getLegalMoves({ ...state, board: newBoard, currentPlayer: nextPlayer }).length > 0;

    // 如果下一个玩家无合法走法，再检查当前玩家
    let actualNextPlayer = nextPlayer;
    if (!nextHasMoves) {
      const currentHasMoves = this.getLegalMoves({ ...state, board: newBoard, currentPlayer: state.currentPlayer }).length > 0;
      if (currentHasMoves) {
        actualNextPlayer = state.currentPlayer; // 跳过对手
      }
      // 双方都无合法走法 → 终局
    }

    // 终局判定
    let result: GameResult | null = null;
    let phase = GamePhase.Playing;
    if (!nextHasMoves) {
      const currentHasMoves2 = this.getLegalMoves({ ...state, board: newBoard, currentPlayer: state.currentPlayer }).length > 0;
      if (!currentHasMoves2) {
        phase = GamePhase.Finished;
        if (counts.black > counts.white) {
          result = { winner: Player.Black, reason: `黑 ${counts.black} : 白 ${counts.white}` };
        } else if (counts.white > counts.black) {
          result = { winner: Player.White, reason: `黑 ${counts.black} : 白 ${counts.white}` };
        } else {
          result = { winner: 'draw', reason: `黑 ${counts.black} : 白 ${counts.white}，平局` };
        }
      }
    }

    return {
      phase,
      currentPlayer: actualNextPlayer,
      moves: [...state.moves, move],
      result,
      board: newBoard,
      boardSize: BOARD_SIZE,
      lastMove: pos,
      flippedPositions: flips,
      blackCount: counts.black,
      whiteCount: counts.white,
    };
  },

  getLegalMoves(state: OthelloState): Position[] {
    const moves: Position[] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (state.board[r][c] === null && getAllFlips(state.board, r, c, state.currentPlayer).length > 0) {
          moves.push({ row: r, col: c });
        }
      }
    }
    return moves;
  },

  checkResult(state: OthelloState): GameResult | null {
    return state.result;
  },

  undoMove(state: OthelloState): OthelloState | null {
    if (state.moves.length === 0) return null;

    // 从初始状态重放
    const prevMoves = state.moves.slice(0, -1);
    let s = this.createInitialState();
    for (const move of prevMoves) {
      s = this.makeMove(s, move.position);
    }
    return s;
  },
};
