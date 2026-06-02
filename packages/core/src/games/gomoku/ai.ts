/**
 * 五子棋 AI — Minimax + Alpha-Beta 剪枝
 *
 * 评估策略：
 * - 扫描所有可能的五连窗口，按棋子分布打分
 * - 对黑棋和白棋分别评估后求差值
 * - Alpha-Beta 剪枝加速搜索
 *
 * 为后续升级到 GTP 引擎预留了 AIMoveProvider 接口
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player } from '../../engine/types';
import { BOARD_SIZE, type GomokuState, type BoardCell } from './types';

/** AI 搜索深度（可根据难度调整） */
const DEFAULT_DEPTH = 4;

/** 分数权重 */
const SCORE = {
  FIVE: 100000,       // 五连
  LIVE_FOUR: 10000,   // 活四
  DEAD_FOUR: 1000,    // 冲四
  LIVE_THREE: 1000,   // 活三
  DEAD_THREE: 100,    // 眠三
  LIVE_TWO: 100,      // 活二
  DEAD_TWO: 10,       // 眠二
};

/**
 * 所有方向增量
 */
const ALL_DIRS: [number, number][] = [
  [0, 1], [1, 0], [1, 1], [1, -1],
];

/**
 * 棋盘位置评分：对某个位置按一个方向评估
 * 返回该方向上的分数
 */
function evaluateDirection(
  board: BoardCell[][],
  row: number,
  col: number,
  dr: number,
  dc: number,
  player: Player
): number {
  const opponent = player === Player.Black ? Player.White : Player.Black;

  let myCount = 1;
  let openEnds = 0;

  // 正方向
  let r = row + dr;
  let c = col + dc;
  while (r >= 0 && r < board.length && c >= 0 && c < board[0].length) {
    if (board[r][c] === player) {
      myCount++;
    } else {
      if (board[r][c] === null) openEnds++;
      break;
    }
    r += dr;
    c += dc;
  }

  // 反方向
  r = row - dr;
  c = col - dc;
  while (r >= 0 && r < board.length && c >= 0 && c < board[0].length) {
    if (board[r][c] === player) {
      myCount++;
    } else {
      if (board[r][c] === null) openEnds++;
      break;
    }
    r -= dr;
    c -= dc;
  }

  // 检查对手是否阻挡（有对手棋子挡在两端）
  // 这里简化处理，只看相邻位置
  if (openEnds === 0) return 0; // 两端都被堵死

  if (myCount >= 5) return SCORE.FIVE;
  if (myCount === 4) {
    if (openEnds === 2) return SCORE.LIVE_FOUR;
    if (openEnds === 1) return SCORE.DEAD_FOUR;
  }
  if (myCount === 3) {
    if (openEnds === 2) return SCORE.LIVE_THREE;
    if (openEnds === 1) return SCORE.DEAD_THREE;
  }
  if (myCount === 2) {
    if (openEnds === 2) return SCORE.LIVE_TWO;
    if (openEnds === 1) return SCORE.DEAD_TWO;
  }

  return myCount * openEnds;
}

/**
 * 评估棋盘局势
 */
export function evaluateBoard(board: BoardCell[][], player: Player): number {
  let score = 0;
  const size = board.length;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] === player) {
        for (const [dr, dc] of ALL_DIRS) {
          score += evaluateDirection(board, r, c, dr, dc, player);
        }
      }
    }
  }

  return score;
}

/**
 * 获取候选项（周围 2 格内有棋子的空位 + 中心区域）
 */
function getCandidates(board: BoardCell[][], size: number): Position[] {
  const candidateSet = new Set<string>();

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== null) {
        // 周围 2 格范围
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (
              nr >= 0 && nr < size &&
              nc >= 0 && nc < size &&
              board[nr][nc] === null
            ) {
              candidateSet.add(`${nr},${nc}`);
            }
          }
        }
      }
    }
  }

  // 如果棋盘为空，走天元
  if (candidateSet.size === 0) {
    const mid = Math.floor(size / 2);
    return [{ row: mid, col: mid }];
  }

  return Array.from(candidateSet).map(key => {
    const [row, col] = key.split(',').map(Number);
    return { row, col };
  });
}

/**
 * 排序候选走法（粗略评估，提升剪枝效率）
 */
function sortMoves(
  board: BoardCell[][],
  moves: Position[],
  player: Player
): Position[] {
  return moves
    .map(pos => {
      // 临时落子评估
      const tmpBoard = board.map(r => [...r]);
      tmpBoard[pos.row][pos.col] = player;
      const score = evaluateBoard(tmpBoard, player);
      return { pos, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ pos }) => pos);
}

function cloneBoardCells(board: BoardCell[][]): BoardCell[][] {
  return board.map(r => [...r]);
}

/**
 * Minimax + Alpha-Beta 剪枝
 */
function minimax(
  board: BoardCell[][],
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean,
  player: Player
): number {
  const size = board.length;
  const opponent = player === Player.Black ? Player.White : Player.Black;

  // 浅层终局检测（只检测最后一手棋的结果）
  if (depth === 0) {
    return evaluateBoard(board, player) - evaluateBoard(board, opponent);
  }

  const moves = getCandidates(board, size);

  if (moves.length === 0) {
    return 0; // 平局
  }

  const sortedMoves = sortMoves(board, moves, isMaximizing ? player : opponent);

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const pos of sortedMoves) {
      const newBoard = cloneBoardCells(board);
      newBoard[pos.row][pos.col] = player;

      // 快速检查是否直接赢了
      if (checkQuickWin(newBoard, pos, player)) {
        return SCORE.FIVE + depth; // 越早赢越好
      }

      const eval_ = minimax(newBoard, depth - 1, alpha, beta, false, player);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const pos of sortedMoves) {
      const newBoard = cloneBoardCells(board);
      newBoard[pos.row][pos.col] = opponent;

      if (checkQuickWin(newBoard, pos, opponent)) {
        return -(SCORE.FIVE + depth);
      }

      const eval_ = minimax(newBoard, depth - 1, alpha, beta, true, player);
      minEval = Math.min(minEval, eval_);
      beta = Math.min(beta, eval_);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

/**
 * 快速胜负检测（AI 内部用，比完整 checkWin 轻量）
 */
function checkQuickWin(board: BoardCell[][], lastMove: Position, player: Player): boolean {
  const size = board.length;
  for (const [dr, dc] of ALL_DIRS) {
    let count = 1;

    // 正方向
    let r = lastMove.row + dr;
    let c = lastMove.col + dc;
    while (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === player) {
      count++;
      r += dr;
      c += dc;
    }

    // 反方向
    r = lastMove.row - dr;
    c = lastMove.col - dc;
    while (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === player) {
      count++;
      r -= dr;
      c -= dc;
    }

    if (count >= 5) return true;
  }
  return false;
}

/**
 * 创建五子棋 AI 提供者（本地 Minimax 版）
 */
export function createGomokuAI(depth: number = DEFAULT_DEPTH): AIMoveProvider<GomokuState> {
  return {
    async getBestMove(state: GomokuState): Promise<Position> {
      const board = state.board.map(r => [...r]);
      const player = state.currentPlayer;
      const candidates = getCandidates(board, state.boardSize);
      const sorted = sortMoves(board, candidates, player);

      let bestScore = -Infinity;
      let bestMove = sorted[0];

      for (const pos of sorted) {
        const newBoard = cloneBoardCells(board);
        newBoard[pos.row][pos.col] = player;

        if (checkQuickWin(newBoard, pos, player)) {
          return pos; // 直接赢了，立即返回
        }

        const score = minimax(newBoard, depth - 1, -Infinity, Infinity, false, player);
        if (score > bestScore) {
          bestScore = score;
          bestMove = pos;
        }
      }

      return bestMove;
    },

    async getHintMoves(state: GomokuState, count: number): Promise<MoveHint[]> {
      const board = state.board.map(r => [...r]);
      const player = state.currentPlayer;
      const candidates = getCandidates(board, state.boardSize);

      return candidates
        .map(pos => {
          const newBoard = cloneBoardCells(board);
          newBoard[pos.row][pos.col] = player;
          return {
            position: pos,
            score: evaluateBoard(newBoard, player),
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, count);
    },
  };
}
