/**
 * @board-craft/core
 *
 * 弈坊 — 游戏逻辑核心层
 * 框架无关，可复用于 Electron、Flutter、React Native 等任何 UI 层
 */

// Engine
export * from './engine/types';
export { GameEngine } from './engine/game-engine';
export type { AIMoveProvider, EngineConfig } from './engine/game-engine';

// Games — Gomoku
export { gomokuRules } from './games/gomoku/gomoku';
export { createGomokuAI, evaluateBoard } from './games/gomoku/ai';
export { BOARD_SIZE as GOMOKU_BOARD_SIZE } from './games/gomoku/types';
export type { GomokuState, BoardCell } from './games/gomoku/types';

// Games — Checkers
export { checkersRules } from './games/checkers/checkers';
export { createCheckersAI } from './games/checkers/ai';
export { BOARD_SIZE as CHECKERS_BOARD_SIZE } from './games/checkers/types';
export type { CheckersState, Cell as CheckersCell, Piece as CheckersPiece } from './games/checkers/types';

// Games — DouDiZhu
export { DouDiZhuGame } from './games/doudizhu/game';
export { createDeck, deal, detectPattern, findAllPatterns, comparePatterns, cardName } from './games/doudizhu/engine';
export { evaluateHand, aiBid, aiPlay } from './games/doudizhu/ai';
export { DdzPhase } from './games/doudizhu/types';
export type {
  Card, CardPattern, DouDiZhuState, DdzPlayer, Suit, PatternType,
} from './games/doudizhu/types';

// Games — Xiangqi
export { xiangqiRules } from './games/xiangqi/xiangqi';
export { createXiangqiAI } from './games/xiangqi/ai';
export { ROWS as XIANGQI_ROWS, COLS as XIANGQI_COLS, PIECE_NAMES, PIECE_VALUES as XIANGQI_PIECE_VALUES } from './games/xiangqi/types';
export type { XiangqiState, XiangqiPiece, BoardCell as XiangqiCell, PieceType as XiangqiPieceType } from './games/xiangqi/types';

// Games — Chess
export { chessRules } from './games/chess/chess';
export { createChessAI } from './games/chess/ai';
export { PIECE_SYMBOLS, PIECE_VALUES as CHESS_PIECE_VALUES } from './games/chess/types';
export type { ChessState, ChessPiece, BoardCell as ChessCell } from './games/chess/types';

// Games — Go
export { goRules, passMove } from './games/go/go';
export { createGoAI } from './games/go/ai';
export { BOARD_SIZE as GO_BOARD_SIZE } from './games/go/types';
export type { GoState, Stone as GoStone } from './games/go/types';

// Games — Othello
export { othelloRules, getAllFlips as othelloGetAllFlips } from './games/othello/othello';
export { createOthelloAI } from './games/othello/ai';
export { BOARD_SIZE as OTHELLO_BOARD_SIZE } from './games/othello/types';
export type { OthelloState, OthelloCell } from './games/othello/types';

// Games — Mahjong
export { MahjongGame } from './games/mahjong/game';
export { createInitialState as createMahjongState, tileName, canSelfDrawWin, isWinningHand, sortHand } from './games/mahjong/engine';
export { MahjongPhase } from './games/mahjong/types';
export type { Tile, TileType, Meld, MeldType, ActionType, ActionRequest, ActionOption, MahjongState, MahjongPlayer, DiscardRecord } from './games/mahjong/types';

// AI Bridge
export { GTPBridge } from './ai/bridge';
export type { EngineProcessConfig } from './ai/bridge';
