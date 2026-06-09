/**
 * 围棋 AI — Minimax + Alpha-Beta 剪枝
 *
 * 13路棋盘，评估要素：
 * - 地盘估算（Flood-fill 判断控制区）
 * - 棋块健康度（气数、死活的快速判断）
 * - 位置价值（金角银边草肚皮）
 * - 提子 + 贴目
 *
 * 深度3-4，候选走法剪枝到约30个
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player, GamePhase } from '../../engine/types';
import { BOARD_SIZE, type GoState, type Stone } from './types';
import { goRules } from './go';

const DIRS: [number, number][] = [[0,1],[0,-1],[1,0],[-1,0]];
const DEFAULT_DEPTH = 3;

/** 位置价值（金角银边草肚皮） */
const POSITION_WEIGHTS: number[][] = (() => {
  const size = 13;
  const w: number[][] = Array.from({ length: size }, () => Array(size).fill(1));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const distEdge = Math.min(r, c, size - 1 - r, size - 1 - c);
      if (distEdge === 0) w[r][c] = 3.0;    // 边线
      else if (distEdge === 1) w[r][c] = 2.0; // 三线
      else if (distEdge === 2) w[r][c] = 1.5; // 四线
      else if (distEdge === 3) w[r][c] = 1.2; // 五线
      else w[r][c] = 1.0;                     // 中腹
    }
  }
  // 星位额外加成
  const stars = [[3,3],[3,9],[9,3],[9,9],[6,6]];
  for (const [r, c] of stars) w[r][c] += 1.0;
  return w;
})();

function cloneBoard(b: Stone[][]): Stone[][] {
  return b.map(row => [...row]);
}

// ═══════════ 棋块分析 ═══════════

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

/** 所有棋块（按颜色分组）+ 每块的气数 */
function analyzeGroups(board: Stone[][]): {
  blackGroups: { stones: Position[]; liberties: number }[];
  whiteGroups: { stones: Position[]; liberties: number }[];
} {
  const blackGroups: { stones: Position[]; liberties: number }[] = [];
  const whiteGroups: { stones: Position[]; liberties: number }[] = [];
  const visited = new Set<string>();

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!board[r][c] || visited.has(`${r},${c}`)) continue;
      const group = findGroup(board, r, c);
      for (const p of group) visited.add(`${p.row},${p.col}`);
      const libs = countLibertiesOf(board, group);
      if (board[r][c] === Player.Black) {
        blackGroups.push({ stones: group, liberties: libs });
      } else {
        whiteGroups.push({ stones: group, liberties: libs });
      }
    }
  }
  return { blackGroups, whiteGroups };
}

// ═══════════ 地盘估算 ═══════════

/** 用洪水填充估算双方控制的区域 */
function estimateTerritory(board: Stone[][]): { black: number; white: number } {
  const size = BOARD_SIZE;
  const visited = new Set<string>();
  let black = 0, white = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] || visited.has(`${r},${c}`)) continue;

      // Flood-fill 找空域
      const area: Position[] = [];
      const borders = new Set<string>();
      const queue: Position[] = [{ row: r, col: c }];
      visited.add(`${r},${c}`);

      while (queue.length > 0) {
        const { row, col } = queue.shift()!;
        area.push({ row, col });

        for (const [dr, dc] of DIRS) {
          const nr = row + dr, nc = col + dc;
          if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
          const nk = `${nr},${nc}`;
          if (!board[nr][nc] && !visited.has(nk)) {
            visited.add(nk);
            queue.push({ row: nr, col: nc });
          } else if (board[nr][nc]) {
            borders.add(board[nr][nc]!);
          }
        }
      }

      // 如果空域只被一方包围，算作该方地盘
      if (borders.size === 1) {
        const owner = borders.values().next().value!;
        if (owner === Player.Black) black += area.length;
        else white += area.length;
      } else if (borders.size === 2) {
        // 双方边界都有，按距离估算
        let blackDist = 0, whiteDist = 0;
        for (const p of area) {
          let minBlack = 99, minWhite = 99;
          for (let br = 0; br < size; br++) {
            for (let bc = 0; bc < size; bc++) {
              if (board[br][bc] === Player.Black) {
                minBlack = Math.min(minBlack, Math.abs(p.row - br) + Math.abs(p.col - bc));
              } else if (board[br][bc] === Player.White) {
                minWhite = Math.min(minWhite, Math.abs(p.row - br) + Math.abs(p.col - bc));
              }
            }
          }
          if (minBlack < minWhite) blackDist += 3;
          else if (minWhite < minBlack) whiteDist += 3;
          else { blackDist++; whiteDist++; }
        }
        if (blackDist > 0) black += Math.max(1, blackDist / 3);
        if (whiteDist > 0) white += Math.max(1, whiteDist / 3);
      }
    }
  }
  return { black, white };
}

// ═══════════ 评估函数 ═══════════

function evaluate(state: GoState, aiPlayer: Player): number {
  const board = state.board;
  const opponent = aiPlayer === Player.Black ? Player.White : Player.Black;

  let score = 0;

  // 1. 位置价值 + 子数
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === aiPlayer) score += POSITION_WEIGHTS[r][c];
      else if (board[r][c] === opponent) score -= POSITION_WEIGHTS[r][c];
    }
  }

  // 2. 棋块健康度
  const { blackGroups, whiteGroups } = analyzeGroups(board);
  const aiGroups = aiPlayer === Player.Black ? blackGroups : whiteGroups;
  const oppGroups = aiPlayer === Player.Black ? whiteGroups : blackGroups;

  for (const g of aiGroups) {
    if (g.liberties === 0) score -= 5;  // 已死的棋
    else if (g.liberties === 1) score -= 2; // 只有一口气（打吃）
    else if (g.liberties === 2) score -= 0.5; // 两口气（薄弱）
    else score += g.liberties * 0.2; // 安全棋块加点
  }
  for (const g of oppGroups) {
    if (g.liberties === 0) score += 5;
    else if (g.liberties === 1) score += 2.5;
    else if (g.liberties === 2) score += 0.5;
  }

  // 3. 提子
  const aiCaptures = aiPlayer === Player.Black ? state.captures.black : state.captures.white;
  const oppCaptures = aiPlayer === Player.Black ? state.captures.white : state.captures.black;
  score += (aiCaptures - oppCaptures) * 2;

  // 4. 地盘估算（每 3 步执行一次，节省开销）
  if (state.moves.length > 4 && state.moves.length % 3 === 0) {
    const territory = estimateTerritory(board);
    const aiTerritory = aiPlayer === Player.Black ? territory.black : territory.white;
    const oppTerritory = aiPlayer === Player.Black ? territory.white : territory.black;
    score += (aiTerritory - oppTerritory) * 0.7;
  }

  // 5. 贴目调整
  if (aiPlayer === Player.White) score -= state.komi;

  return score;
}

// ═══════════ 走法选择 ═══════════

/** 候选走法（剪枝） */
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
  if (candidates.size === 0) {
    const mid = Math.floor(state.size / 2);
    return [{ row: mid, col: mid }];
  }
  return Array.from(candidates).map(s => {
    const [r, c] = s.split(',').map(Number);
    return { row: r, col: c };
  });
}

/** 走法快速排序（提高剪枝效率） */
function sortMoves(state: GoState, moves: Position[], aiPlayer: Player): Position[] {
  return moves
    .map(pos => {
      try {
        const ns = goRules.makeMove(state, pos);
        const sc = evaluate(ns, aiPlayer);
        return { pos, score: sc };
      } catch {
        return { pos, score: aiPlayer === Player.Black ? -99999 : 99999 };
      }
    })
    .sort((a, b) => aiPlayer === Player.Black ? b.score - a.score : a.score - b.score)
    .map(({ pos }) => pos);
}

// ═══════════ Minimax ═══════════

function minimax(
  state: GoState,
  depth: number,
  alpha: number,
  beta: number,
  aiPlayer: Player
): number {
  // 终局检测
  if (state.phase !== GamePhase.Playing || depth === 0) {
    return evaluate(state, aiPlayer);
  }

  // 检测是否连续停手（接近终局）
  const lastTwoPass = state.passCount >= 2;

  const isBlack = state.currentPlayer === Player.Black;
  const candidates = getCandidateMoves(state);
  const valid = candidates.filter(p => goRules.isValidMove(state, p));

  // 如果双方都没合法走法 = 终局
  if (valid.length === 0) {
    return evaluate(state, aiPlayer);
  }

  // 走法数量剪枝：最多考察 30 个候选
  const sortedMoves = sortMoves(state, valid.slice(0, 30), state.currentPlayer);
  const movesToCheck = sortedMoves.slice(0, Math.min(25, sortedMoves.length));

  if (isBlack ? state.currentPlayer === aiPlayer : state.currentPlayer === aiPlayer) {
    // 我方走（Max）
    let maxEval = -Infinity;
    for (const pos of movesToCheck) {
      const ns = goRules.makeMove(state, pos);
      const eval_ = minimax(ns, depth - 1, alpha, beta, aiPlayer);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval === -Infinity ? evaluate(state, aiPlayer) : maxEval;
  } else {
    // 对方走（Min）
    let minEval = Infinity;
    for (const pos of movesToCheck) {
      const ns = goRules.makeMove(state, pos);
      const eval_ = minimax(ns, depth - 1, alpha, beta, aiPlayer);
      minEval = Math.min(minEval, eval_);
      beta = Math.min(beta, eval_);
      if (beta <= alpha) break;
    }
    return minEval === Infinity ? evaluate(state, aiPlayer) : minEval;
  }
}

// ═══════════ AI 创建 ═══════════

export function createGoAI(depth: number = DEFAULT_DEPTH): AIMoveProvider<GoState> {
  return {
    async getBestMove(state: GoState): Promise<Position> {
      const candidates = getCandidateMoves(state);
      const valid = candidates.filter(p => goRules.isValidMove(state, p));
      if (valid.length === 0) return { row: 0, col: 0 };

      // 走法排序：己方评估降序（我方评估）
      const sorted = sortMoves(state, valid, state.currentPlayer);
      const topMoves = sorted.slice(0, Math.min(20, sorted.length));

      const aiPlayer = state.currentPlayer;
      const isBlack = aiPlayer === Player.Black;
      let bestScore = isBlack ? -Infinity : Infinity;
      let bestMove = topMoves[0];

      for (const pos of topMoves) {
        const ns = goRules.makeMove(state, pos);
        const score = minimax(ns, depth - 1, -Infinity, Infinity, aiPlayer);
        if (isBlack ? score > bestScore : score < bestScore) {
          bestScore = score;
          bestMove = pos;
        }
      }

      return bestMove;
    },

    async getHintMoves(state: GoState, count: number): Promise<MoveHint[]> {
      const candidates = getCandidateMoves(state);
      const valid = candidates.filter(p => goRules.isValidMove(state, p));
      const sorted = sortMoves(state, valid.slice(0, 15), state.currentPlayer);

      return sorted.slice(0, count).map(pos => ({
        position: pos,
        score: evaluate(state, state.currentPlayer),
      }));
    },
  };
}
