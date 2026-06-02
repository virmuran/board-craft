/**
 * 围棋 AI — 启发式估值 + 浅层 Minimax
 *
 * 13路棋盘，候选走法剪枝：仅考虑已有棋子周围 2 格
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player } from '../../engine/types';
import { BOARD_SIZE, type GoState, type Stone } from './types';
import { goRules } from './go';

function cloneBoard(b: Stone[][]): Stone[][] {
  return b.map(row => [...row]);
}

const DIRS: [number, number][] = [[0,1],[0,-1],[1,0],[-1,0]];

/** 数气（递归找一块棋） */
function findGroup(board: Stone[][], r: number, c: number): Position[] {
  const color = board[r][c];
  if (!color) return [];
  const group: Position[] = [];
  const visited = new Set<string>();
  const queue: Position[] = [{ row: r, col: c }];
  while (queue.length > 0) {
    const { row, col } = queue.shift()!;
    const key = `${row},${col}`;
    if (visited.has(key)) continue;
    visited.add(key);
    group.push({ row, col });
    for (const [dr, dc] of DIRS) {
      const nr = row + dr, nc = col + dc;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE &&
          board[nr][nc] === color && !visited.has(`${nr},${nc}`)) {
        queue.push({ row: nr, col: nc });
      }
    }
  }
  return group;
}

function countLibertiesOf(board: Stone[][], group: Position[]): number {
  const libs = new Set<string>();
  for (const { row, col } of group) {
    for (const [dr, dc] of DIRS) {
      const nr = row + dr, nc = col + dc;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && !board[nr][nc]) {
        libs.add(`${nr},${nc}`);
      }
    }
  }
  return libs.size;
}

/** 候选走法：已有棋子周围 2 格 */
function getCandidateMoves(state: GoState): Position[] {
  const candidates = new Set<string>();
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      if (state.board[r][c]) {
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < state.size && nc >= 0 && nc < state.size && !state.board[nr][nc]) {
              candidates.add(`${nr},${nc}`);
            }
          }
        }
      }
    }
  }
  // 如果棋盘为空，走天元
  if (candidates.size === 0) {
    const mid = Math.floor(state.size / 2);
    return [{ row: mid, col: mid }];
  }
  return Array.from(candidates).map(s => {
    const [r, c] = s.split(',').map(Number);
    return { row: r, col: c };
  });
}

function evaluate(state: GoState): number {
  let score = 0;
  // 地盘 + 提子
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      if (state.board[r][c] === 'black') score += 1;
      else if (state.board[r][c] === 'white') score -= 1;
    }
  }
  score += state.captures.black - state.captures.white;
  // 贴目
  if (state.currentPlayer === Player.White) score -= state.komi;
  return score;
}

export function createGoAI(depth: number = 1): AIMoveProvider<GoState> {
  return {
    async getBestMove(state: GoState): Promise<Position> {
      const candidates = getCandidateMoves(state);
      const valid = candidates.filter(p => goRules.isValidMove(state, p));
      if (valid.length === 0) return { row: 0, col: 0 };

      const isBlack = state.currentPlayer === Player.Black;
      let bestScore = isBlack ? -Infinity : Infinity;
      let bestMove = valid[0];

      // 1-ply 贪心
      for (const pos of valid.slice(0, 50)) {
        const ns = goRules.makeMove(state, pos);
        const sc = evaluate(ns);
        if (isBlack ? sc > bestScore : sc < bestScore) {
          bestScore = sc; bestMove = pos;
        }
      }

      return bestMove;
    },

    async getHintMoves(state: GoState, count: number): Promise<MoveHint[]> {
      const candidates = getCandidateMoves(state);
      return candidates.filter(p => goRules.isValidMove(state, p)).slice(0, count).map(p => ({
        position: p, score: 0,
      }));
    },
  };
}
