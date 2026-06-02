/**
 * 国际象棋 AI — 估值 + Minimax Alpha-Beta
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player } from '../../engine/types';
import { ROWS, COLS, PIECE_VALUES, type ChessState, type BoardCell } from './types';
import { chessRules } from './chess';

function evaluate(state: ChessState): number {
  let score = 0;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      score += p.color === 'white' ? PIECE_VALUES[p.type] : -PIECE_VALUES[p.type];
    }
  return score;
}

interface MoveOption { from: Position; to: Position }

function getAllMoves(state: ChessState): MoveOption[] {
  const moves: MoveOption[] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (!chessRules.isValidMove(state, { row: r, col: c })) continue;
      for (const t of chessRules.getValidMovesFrom!(state, { row: r, col: c }))
        moves.push({ from: { row: r, col: c }, to: t });
    }

  // 吃子优先（MVV-LVA 简化）
  moves.sort((a, b) => {
    const aEat = state.board[a.to.row][a.to.col] ? PIECE_VALUES[state.board[a.to.row][a.to.col]!.type] : 0;
    const bEat = state.board[b.to.row][b.to.col] ? PIECE_VALUES[state.board[b.to.row][b.to.col]!.type] : 0;
    return bEat - aEat;
  });
  return moves;
}

function minimax(state: ChessState, depth: number, alpha: number, beta: number, isMaximizing: boolean): number {
  if (depth === 0 || state.phase !== 'playing') return evaluate(state);

  const moves = getAllMoves(state);
  if (moves.length === 0) return isMaximizing ? -100000 : 100000;

  const limited = moves.slice(0, 25);

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const { from, to } of limited) {
      const ns = chessRules.makeMoveFromTo!(state, from, to);
      maxEval = Math.max(maxEval, minimax(ns, depth - 1, alpha, beta, false));
      alpha = Math.max(alpha, maxEval);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const { from, to } of limited) {
      const ns = chessRules.makeMoveFromTo!(state, from, to);
      minEval = Math.min(minEval, minimax(ns, depth - 1, alpha, beta, true));
      beta = Math.min(beta, minEval);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function createChessAI(depth: number = 3): AIMoveProvider<ChessState> {
  return {
    async getBestMove(state: ChessState): Promise<Position> {
      const m = getAllMoves(state);
      return m.length > 0 ? m[0].from : { row: 0, col: 0 };
    },
    async getBestMoveFromTo(state: ChessState) {
      const moves = getAllMoves(state);
      if (moves.length === 0) return { from: { row: 0, col: 0 }, to: { row: 0, col: 0 } };
      const isWhite = state.currentPlayer === Player.White;
      let bestScore = isWhite ? -Infinity : Infinity;
      let best = moves[0];
      for (const m of moves.slice(0, 30)) {
        const ns = chessRules.makeMoveFromTo!(state, m.from, m.to);
        const score = minimax(ns, depth, -Infinity, Infinity, !isWhite);
        if (isWhite ? score > bestScore : score < bestScore) { bestScore = score; best = m; }
      }
      return best;
    },
    async getHintMoves(state: ChessState, count: number): Promise<MoveHint[]> {
      return getAllMoves(state).slice(0, count).map(m => ({ position: m.to, score: 0 }));
    },
  };
}
