/**
 * 围棋 — 核心规则
 *
 * 13路棋盘，支持：
 * - 气/提子/打劫
 * - 禁入（无气且不能提子）
 * - 双pass终局
 * - 贴目计分（黑贴6.5目）
 */

import type { GameRules, GameResult, Position } from '../../engine/types';
import { GamePhase, Player } from '../../engine/types';
import { BOARD_SIZE, type GoState, type Stone } from './types';

const DIRS: [number, number][] = [[0,1],[0,-1],[1,0],[-1,0]];

function createBoard(size: number): Stone[][] {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function cloneBoard(b: Stone[][]): Stone[][] {
  return b.map(row => [...row]);
}

function inBounds(r: number, c: number, size: number): boolean {
  return r >= 0 && r < size && c >= 0 && c < size;
}

function boardHash(board: Stone[][]): string {
  return board.map(r => r.map(c => c ?? '.').join('')).join('|');
}

/** 找一块棋（BFS） */
function findGroup(board: Stone[][], r: number, c: number, size: number): Position[] {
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
      if (inBounds(nr, nc, size) && board[nr][nc] === color && !visited.has(`${nr},${nc}`)) {
        queue.push({ row: nr, col: nc });
      }
    }
  }
  return group;
}

/** 计算一块棋的气 */
function countLiberties(board: Stone[][], group: Position[], size: number): number {
  const liberties = new Set<string>();
  for (const { row, col } of group) {
    for (const [dr, dc] of DIRS) {
      const nr = row + dr, nc = col + dc;
      if (inBounds(nr, nc, size) && !board[nr][nc]) {
        liberties.add(`${nr},${nc}`);
      }
    }
  }
  return liberties.size;
}

/** 落子后提走对方无气棋子，返回提走的位置 */
function captureDead(board: Stone[][], lastR: number, lastC: number, color: Stone, size: number): Position[] {
  const captured: Position[] = [];
  const opponent = color === 'black' ? 'white' : 'black';

  for (const [dr, dc] of DIRS) {
    const nr = lastR + dr, nc = lastC + dc;
    if (!inBounds(nr, nc, size) || board[nr][nc] !== opponent) continue;

    const group = findGroup(board, nr, nc, size);
    if (countLiberties(board, group, size) === 0) {
      for (const p of group) {
        captured.push(p);
        board[p.row][p.col] = null;
      }
    }
  }
  return captured;
}

export const goRules: GameRules<GoState> = {
  name: 'go',
  displayName: '围棋',

  createInitialState(): GoState {
    return {
      phase: GamePhase.Playing,
      currentPlayer: Player.Black,
      moves: [],
      result: null,
      board: createBoard(BOARD_SIZE),
      size: BOARD_SIZE,
      captures: { black: 0, white: 0 },
      lastMove: null,
      prevBoardHash: '',
      passCount: 0,
      komi: 6.5,
    };
  },

  isValidMove(state: GoState, pos: Position): boolean {
    if (pos.row < 0 || pos.row >= state.size || pos.col < 0 || pos.col >= state.size) return false;
    if (state.board[pos.row][pos.col] !== null) return false;

    const color = state.currentPlayer === Player.Black ? 'black' : 'white';
    const testBoard = cloneBoard(state.board);
    testBoard[pos.row][pos.col] = color;

    // 检查是否能提子
    const opponent = color === 'black' ? 'white' : 'black';
    let canCapture = false;
    for (const [dr, dc] of DIRS) {
      const nr = pos.row + dr, nc = pos.col + dc;
      if (inBounds(nr, nc, state.size) && testBoard[nr][nc] === opponent) {
        const g = findGroup(testBoard, nr, nc, state.size);
        if (countLiberties(testBoard, g, state.size) === 0) { canCapture = true; break; }
      }
    }

    // 检查自己的气
    const myGroup = findGroup(testBoard, pos.row, pos.col, state.size);
    if (countLiberties(testBoard, myGroup, state.size) === 0 && !canCapture) return false;

    // 打劫检测
    if (canCapture) {
      const captured = captureDead(testBoard, pos.row, pos.col, color, state.size);
      if (captured.length === 1 && state.lastMove) {
        const newHash = boardHash(testBoard);
        if (newHash === state.prevBoardHash) return false; // 打劫！
      }
    }

    return true;
  },

  makeMove(state: GoState, pos: Position): GoState {
    const newBoard = cloneBoard(state.board);
    const color = state.currentPlayer === Player.Black ? 'black' : 'white';
    const prevHash = boardHash(newBoard);

    newBoard[pos.row][pos.col] = color;
    const captured = captureDead(newBoard, pos.row, pos.col, color, state.size);

    const captures = { ...state.captures };
    if (captured.length > 0) {
      if (color === 'black') captures.black += captured.length;
      else captures.white += captured.length;
    }

    const move = { position: pos, player: state.currentPlayer, moveNumber: state.moves.length + 1 };
    const nextPlayer = state.currentPlayer === Player.Black ? Player.White : Player.Black;

    return {
      ...state,
      board: newBoard,
      currentPlayer: nextPlayer,
      moves: [...state.moves, move],
      captures,
      lastMove: pos,
      prevBoardHash: prevHash,
      passCount: 0,
    };
  },

  getLegalMoves(state: GoState): Position[] {
    const moves: Position[] = [];
    for (let r = 0; r < state.size; r++)
      for (let c = 0; c < state.size; c++)
        if (this.isValidMove(state, { row: r, col: c }))
          moves.push({ row: r, col: c });
    return moves;
  },

  checkResult(state: GoState): GameResult | null {
    if (state.passCount >= 2) {
      // 简化计分：只算地盘+提子
      let blackScore = state.captures.black;
      let whiteScore = state.captures.white + state.komi;

      // 简化：数格子（每个空格根据周围棋子粗略判断归属）
      // 实际围棋计分需要更精确的领地判定，这里简化
      for (let r = 0; r < state.size; r++)
        for (let c = 0; c < state.size; c++)
          if (state.board[r][c] === 'black') blackScore++;
          else if (state.board[r][c] === 'white') whiteScore++;

      if (blackScore > whiteScore) return { winner: Player.Black, reason: `黑胜 ${(blackScore - whiteScore).toFixed(1)} 目` };
      return { winner: Player.White, reason: `白胜 ${(whiteScore - blackScore).toFixed(1)} 目` };
    }
    return null;
  },

  undoMove(state: GoState): GoState | null {
    if (state.moves.length === 0) return null;
    const prevMoves = state.moves.slice(0, -1);
    const board = createBoard(state.size);
    const caps = { black: 0, white: 0 };
    let curPlayer = Player.Black;
    let last: Position | null = null;
    let prevHash = '';

    for (const m of prevMoves) {
      const color = curPlayer === Player.Black ? 'black' : 'white';
      prevHash = boardHash(board);
      board[m.position.row][m.position.col] = color;
      const cap = captureDead(board, m.position.row, m.position.col, color, state.size);
      if (color === 'black') caps.black += cap.length;
      else caps.white += cap.length;
      last = m.position;
      curPlayer = curPlayer === Player.Black ? Player.White : Player.Black;
    }

    return {
      ...state, phase: GamePhase.Playing, result: null,
      board, captures: caps, lastMove: last, prevBoardHash: prevHash,
      moves: prevMoves, currentPlayer: curPlayer, passCount: 0,
    };
  },
};

/** 执行 pass */
export function passMove(state: GoState): GoState {
  if (state.phase !== GamePhase.Playing) return state;
  const nextPlayer = state.currentPlayer === Player.Black ? Player.White : Player.Black;

  let newState: GoState = {
    ...state,
    currentPlayer: nextPlayer,
    passCount: state.passCount + 1,
  };

  if (newState.passCount >= 2) {
    const checkR = goRules.checkResult(newState);
    if (checkR) return { ...newState, result: checkR, phase: GamePhase.Finished };
  }

  return newState;
}
