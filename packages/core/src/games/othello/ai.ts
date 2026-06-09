/**
 * 黑白棋 AI — Minimax + Alpha-Beta 剪枝 + 位置权重
 *
 * 评估策略：
 * - 位置权重表（角 > 边 > 内部，角旁 X/C 位为负权重）
 * - 棋子数量差（终局时权重最大）
 * - 行动力差（合法走法数量差，中局重要）
 * - 稳定子（不可被翻转的棋子，终局关键）
 *
 * 8×8 棋盘 + 深度5 的 Minimax 对普通玩家已有一定挑战
 */

import type { AIMoveProvider } from '../../engine/game-engine';
import type { MoveHint, Position } from '../../engine/types';
import { Player } from '../../engine/types';
import { BOARD_SIZE, type OthelloState, type OthelloCell } from './types';
import { getAllFlips } from './othello';

const DEFAULT_DEPTH = 5;

/**
 * 位置权重表（经典 Othello 权重）
 * 角最大（±100），角旁 X/C 位为负，边为正，内部近0
 */
const POSITION_WEIGHTS: number[][] = [
  [100, -25,  10,   5,   5,  10, -25, 100],
  [-25, -45,  -1,  -1,  -1,  -1, -45, -25],
  [ 10,  -1,   3,   2,   2,   3,  -1,  10],
  [  5,  -1,   2,   1,   1,   2,  -1,   5],
  [  5,  -1,   2,   1,   1,   2,  -1,   5],
  [ 10,  -1,   3,   2,   2,   3,  -1,  10],
  [-25, -45,  -1,  -1,  -1,  -1, -45, -25],
  [100, -25,  10,   5,   5,  10, -25, 100],
];

/**
 * 评估棋盘局势
 */
function evaluate(state: OthelloState, aiPlayer: Player): number {
  const board = state.board;
  const opponent = aiPlayer === Player.Black ? Player.White : Player.Black;
  const totalPieces = state.blackCount + state.whiteCount;

  let score = 0;

  // 1. 位置权重
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === aiPlayer) {
        score += POSITION_WEIGHTS[r][c];
      } else if (board[r][c] === opponent) {
        score -= POSITION_WEIGHTS[r][c];
      }
    }
  }

  // 2. 行动力（合法走法数量差）— 中局权重高
  const aiMoves = getLegalMovesFor(board, aiPlayer);
  const oppMoves = getLegalMovesFor(board, opponent);
  const mobilityWeight = totalPieces < 50 ? 10 : 2;
  score += mobilityWeight * (aiMoves.length - oppMoves.length);

  // 3. 终局棋子数差 — 棋子多时权重高
  if (totalPieces > 50) {
    const pieceDiff = aiPlayer === Player.Black
      ? state.blackCount - state.whiteCount
      : state.whiteCount - state.blackCount;
    score += pieceDiff * (totalPieces - 50);
  }

  // 4. 角落占领奖励（额外加分，因为角不可翻转）
  const corners: [number, number][] = [[0, 0], [0, 7], [7, 0], [7, 7]];
  for (const [r, c] of corners) {
    if (board[r][c] === aiPlayer) score += 50;
    else if (board[r][c] === opponent) score -= 50;
  }

  return score;
}

/**
 * 获取某玩家所有合法走法
 */
function getLegalMovesFor(board: OthelloCell[][], player: Player): Position[] {
  const moves: Position[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === null && getAllFlips(board, r, c, player).length > 0) {
        moves.push({ row: r, col: c });
      }
    }
  }
  return moves;
}

/**
 * 在棋盘上模拟一步（不创建完整 state，更轻量）
 */
function simulateMove(board: OthelloCell[][], pos: Position, player: Player): OthelloCell[][] {
  const newBoard = board.map(r => [...r]);
  newBoard[pos.row][pos.col] = player;
  const flips = getAllFlips(board, pos.row, pos.col, player);
  for (const f of flips) {
    newBoard[f.row][f.col] = player;
  }
  return newBoard;
}

/**
 * 简单终局判定（用于 AI 搜索）
 */
function isTerminal(board: OthelloCell[][]): boolean {
  return getLegalMovesFor(board, Player.Black).length === 0 &&
         getLegalMovesFor(board, Player.White).length === 0;
}

/**
 * 计算终局得分
 */
function terminalScore(board: OthelloCell[][], aiPlayer: Player): number {
  let black = 0, white = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === Player.Black) black++;
      else if (cell === Player.White) white++;
    }
  }
  const diff = aiPlayer === Player.Black ? black - white : white - black;
  if (diff > 0) return 10000 + diff;
  if (diff < 0) return -10000 + diff;
  return 0;
}

/**
 * Minimax + Alpha-Beta 剪枝
 */
function minimax(
  board: OthelloCell[][],
  depth: number,
  alpha: number,
  beta: number,
  currentPlayer: Player,
  aiPlayer: Player
): number {
  if (isTerminal(board)) return terminalScore(board, aiPlayer);
  if (depth === 0) return evaluateLight(board, aiPlayer);

  const moves = getLegalMovesFor(board, currentPlayer);
  const opponent = currentPlayer === Player.Black ? Player.White : Player.Black;

  // 如果当前玩家无合法走法，跳过
  if (moves.length === 0) {
    return minimax(board, depth - 1, alpha, beta, opponent, aiPlayer);
  }

  // 走法排序：角落优先，边次之，提升剪枝效率
  moves.sort((a, b) => POSITION_WEIGHTS[b.row][b.col] - POSITION_WEIGHTS[a.row][a.col]);

  if (currentPlayer === aiPlayer) {
    let maxEval = -Infinity;
    for (const pos of moves) {
      const newBoard = simulateMove(board, pos, currentPlayer);
      const eval_ = minimax(newBoard, depth - 1, alpha, beta, opponent, aiPlayer);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const pos of moves) {
      const newBoard = simulateMove(board, pos, currentPlayer);
      const eval_ = minimax(newBoard, depth - 1, alpha, beta, opponent, aiPlayer);
      minEval = Math.min(minEval, eval_);
      beta = Math.min(beta, eval_);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

/**
 * 轻量评估（用于搜索内部节点）
 */
function evaluateLight(board: OthelloCell[][], aiPlayer: Player): number {
  const opponent = aiPlayer === Player.Black ? Player.White : Player.Black;
  let score = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === aiPlayer) score += POSITION_WEIGHTS[r][c];
      else if (board[r][c] === opponent) score -= POSITION_WEIGHTS[r][c];
    }
  }
  // 行动力
  const aiMoves = getLegalMovesFor(board, aiPlayer).length;
  const oppMoves = getLegalMovesFor(board, opponent).length;
  score += 8 * (aiMoves - oppMoves);
  return score;
}

/**
 * 创建黑白棋 AI 提供者
 */
export function createOthelloAI(depth: number = DEFAULT_DEPTH): AIMoveProvider<OthelloState> {
  return {
    async getBestMove(state: OthelloState): Promise<Position> {
      const moves = getLegalMovesFor(state.board, state.currentPlayer);
      if (moves.length === 0) throw new Error('No legal moves');

      // 终局搜索：剩余空格少时加深
      let searchDepth = depth;
      let emptyCount = 0;
      for (const row of state.board) {
        for (const cell of row) {
          if (cell === null) emptyCount++;
        }
      }
      if (emptyCount <= 12) searchDepth = Math.max(depth, emptyCount);

      // 走法排序
      moves.sort((a, b) => POSITION_WEIGHTS[b.row][b.col] - POSITION_WEIGHTS[a.row][a.col]);

      const aiPlayer = state.currentPlayer;
      const opponent = aiPlayer === Player.Black ? Player.White : Player.Black;
      let bestScore = -Infinity;
      let bestMove = moves[0];

      for (const pos of moves) {
        const newBoard = simulateMove(state.board, pos, aiPlayer);
        const score = minimax(newBoard, searchDepth - 1, -Infinity, Infinity, opponent, aiPlayer);
        if (score > bestScore) {
          bestScore = score;
          bestMove = pos;
        }
      }

      return bestMove;
    },

    async getHintMoves(state: OthelloState, count: number): Promise<MoveHint[]> {
      const moves = getLegalMovesFor(state.board, state.currentPlayer);
      const aiPlayer = state.currentPlayer;
      const opponent = aiPlayer === Player.Black ? Player.White : Player.Black;

      return moves
        .map(pos => {
          const newBoard = simulateMove(state.board, pos, aiPlayer);
          return {
            position: pos,
            score: minimax(newBoard, Math.min(3, DEFAULT_DEPTH - 1), -Infinity, Infinity, opponent, aiPlayer),
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, count);
    },
  };
}
