/**
 * 中国象棋 AI — 估值 + Minimax Alpha-Beta
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player } from '../../engine/types';
import { ROWS, COLS, PIECE_VALUES, type XiangqiState, type BoardCell } from './types';
import { xiangqiRules } from './xiangqi';

function cloneBoard(b: BoardCell[][]): BoardCell[][] {
  return b.map(row => row.map(cell => cell ? { ...cell } : null));
}

function evaluate(state: XiangqiState): number {
  let score = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const piece = state.board[r][c];
      if (!piece) continue;
      const val = PIECE_VALUES[piece.type];
      score += piece.color === 'red' ? val : -val;
    }
  }
  return score;
}

interface MoveOption { from: Position; to: Position }

function getAllMoves(state: XiangqiState): MoveOption[] {
  const moves: MoveOption[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!xiangqiRules.isValidMove(state, { row: r, col: c })) continue;
      const targets = xiangqiRules.getValidMovesFrom!(state, { row: r, col: c });
      for (const t of targets) {
        moves.push({ from: { row: r, col: c }, to: t });
      }
    }
  }

  // 吃子优先
  moves.sort((a, b) => {
    const aEat = state.board[a.to.row][a.to.col] ? PIECE_VALUES[state.board[a.to.row][a.to.col]!.type] : 0;
    const bEat = state.board[b.to.row][b.to.col] ? PIECE_VALUES[state.board[b.to.row][b.to.col]!.type] : 0;
    return bEat - aEat;
  });

  return moves;
}

function minimax(
  state: XiangqiState,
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
    return isMaximizing ? -100000 : 100000;
  }

  const limited = moves.slice(0, 20); // 限制分支

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const { from, to } of limited) {
      const newState = xiangqiRules.makeMoveFromTo!(state, from, to);
      const eval_ = minimax(newState, depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const { from, to } of limited) {
      const newState = xiangqiRules.makeMoveFromTo!(state, from, to);
      const eval_ = minimax(newState, depth - 1, alpha, beta, true);
      minEval = Math.min(minEval, eval_);
      beta = Math.min(beta, eval_);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function createXiangqiAI(depth: number = 3): AIMoveProvider<XiangqiState> {
  return {
    async getBestMove(state: XiangqiState): Promise<Position> {
      const moves = getAllMoves(state);
      return moves.length > 0 ? moves[0].from : { row: 0, col: 0 };
    },

    async getBestMoveFromTo(state: XiangqiState): Promise<{ from: Position; to: Position }> {
      const moves = getAllMoves(state);
      if (moves.length === 0) {
        return { from: { row: 0, col: 0 }, to: { row: 0, col: 0 } };
      }

      const isRed = state.currentPlayer === Player.White;
      let bestScore = isRed ? -Infinity : Infinity;
      let bestMove = moves[0];

      for (const move of moves.slice(0, 25)) {
        const newState = xiangqiRules.makeMoveFromTo!(state, move.from, move.to);
        const score = minimax(newState, depth, -Infinity, Infinity, !isRed);

        if (isRed) {
          if (score > bestScore) { bestScore = score; bestMove = move; }
        } else {
          if (score < bestScore) { bestScore = score; bestMove = move; }
        }
      }

      return bestMove;
    },

    async getHintMoves(state: XiangqiState, count: number): Promise<MoveHint[]> {
      return getAllMoves(state).slice(0, count).map(m => ({
        position: m.to,
        score: evaluate(state),
      }));
    },
  };
}
