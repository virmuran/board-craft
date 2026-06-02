/**
 * 跳棋 AI — 贪心 + 浅层 Minimax
 *
 * 策略：
 * - 优先吃子（强制吃子规则下别无选择）
 * - 评估：棋子数 + 位置价值（越靠近升王线越值钱） + 王权值
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player } from '../../engine/types';
import { BOARD_SIZE, type CheckersState, type Cell } from './types';
import { checkersRules } from './checkers';

function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map(row => row.map(cell => cell ? { ...cell } : null));
}

/**
 * 评估函数：分数越高对黑棋越有利
 */
function evaluate(state: CheckersState): number {
  let score = 0;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (!cell) continue;

      const baseValue = cell.type === 'king' ? 3 : 1;
      // 位置价值：越靠近对方底线越值钱
      const posValue = cell.player === 'black'
        ? r * 0.1  // 黑棋越往下越值钱
        : (BOARD_SIZE - 1 - r) * 0.1;  // 白棋越往上越值钱

      const pieceScore = baseValue + posValue;

      if (cell.player === 'black') {
        score += pieceScore;
      } else {
        score -= pieceScore;
      }
    }
  }

  return score;
}

/**
 * 获取所有合法走法（从→到列表）
 */
function getAllMoves(
  state: CheckersState
): { from: Position; to: Position }[] {
  const moves: { from: Position; to: Position }[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!checkersRules.isValidMove(state, { row: r, col: c })) continue;

      const targets = checkersRules.getValidMovesFrom!(state, { row: r, col: c });
      for (const t of targets) {
        moves.push({ from: { row: r, col: c }, to: t });
      }
    }
  }

  // 优先吃子多的
  moves.sort((a, b) => {
    const aEat = Math.abs(a.to.row - a.from.row) > 1 ? 1 : 0;
    const bEat = Math.abs(b.to.row - b.from.row) > 1 ? 1 : 0;
    return bEat - aEat;
  });

  return moves;
}

function minimax(
  state: CheckersState,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean
): number {
  if (depth === 0 || state.phase !== 'playing') {
    return evaluate(state);
  }

  const moves = getAllMoves(state);
  if (moves.length === 0) {
    return isMaximizing ? -1000 : 1000; // 无子可动，输了
  }

  // 限制分支因子提升性能
  const limitedMoves = moves.slice(0, 15);

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const { from, to } of limitedMoves) {
      const newState = checkersRules.makeMoveFromTo!(state, from, to);
      const eval_ = minimax(newState, depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const { from, to } of limitedMoves) {
      const newState = checkersRules.makeMoveFromTo!(state, from, to);
      const eval_ = minimax(newState, depth - 1, alpha, beta, true);
      minEval = Math.min(minEval, eval_);
      beta = Math.min(beta, eval_);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function createCheckersAI(depth: number = 4): AIMoveProvider<CheckersState> {
  return {
    async getBestMove(state: CheckersState): Promise<Position> {
      // 回退到单选模式
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (checkersRules.isValidMove(state, { row: r, col: c })) {
            return { row: r, col: c };
          }
        }
      }
      return { row: 0, col: 1 };
    },

    async getBestMoveFromTo(state: CheckersState): Promise<{ from: Position; to: Position }> {
      const moves = getAllMoves(state);
      if (moves.length === 0) {
        return { from: { row: 0, col: 1 }, to: { row: 2, col: 0 } };
      }

      let bestScore = -Infinity;
      let bestMove = moves[0];
      const isBlack = state.currentPlayer === Player.Black;

      for (const move of moves.slice(0, 20)) {
        const newState = checkersRules.makeMoveFromTo!(state, move.from, move.to);
        const score = minimax(newState, depth, -Infinity, Infinity, !isBlack);
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
      }

      return bestMove;
    },

    async getHintMoves(state: CheckersState, count: number): Promise<MoveHint[]> {
      const moves = getAllMoves(state);
      return moves.slice(0, count).map(m => ({
        position: m.to,
        score: 0,
        comment: `从 (${m.from.row},${m.from.col}) 到 (${m.to.row},${m.to.col})`,
      }));
    },
  };
}
