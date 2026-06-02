/**
 * 棋盘坐标
 */
export interface Position {
  row: number;
  col: number;
}

/**
 * 棋手
 */
export enum Player {
  Black = 'black',
  White = 'white',
}

/**
 * 棋子
 */
export type Stone = Player | null;

/**
 * 游戏阶段
 */
export enum GamePhase {
  NotStarted = 'not_started',
  Playing = 'playing',
  Finished = 'finished',
}

/**
 * 游戏结果
 */
export interface GameResult {
  winner: Player | 'draw';
  reason: string;
}

/**
 * 一步棋
 */
export interface Move {
  position: Position;
  player: Player;
  moveNumber: number;
}

/**
 * 走法提示（AI推荐/教学）
 */
export interface MoveHint {
  position: Position;
  score: number;    // AI 评分
  comment?: string;  // 教学评语
}

/**
 * 游戏状态快照（通用接口 - 各游戏自行扩展）
 */
export interface GameStateBase {
  phase: GamePhase;
  currentPlayer: Player;
  moves: Move[];
  result: GameResult | null;
}

/**
 * 游戏规则接口 - 每种游戏实现此接口
 */
export interface GameRules<TState extends GameStateBase> {
  /** 游戏名称 */
  readonly name: string;
  /** 游戏中文名 */
  readonly displayName: string;
  /** 创建初始状态 */
  createInitialState(): TState;
  /** 判断落子是否合法 */
  isValidMove(state: TState, pos: Position): boolean;
  /** 执行落子，返回新状态 */
  makeMove(state: TState, pos: Position): TState;
  /** 获取所有合法落子位置 */
  getLegalMoves(state: TState): Position[];
  /** 检查游戏是否结束 */
  checkResult(state: TState): GameResult | null;
  /** 撤回一步 */
  undoMove(state: TState): TState | null;
  /** 获取从某位置出发的所有合法目标（跳棋/象棋等需要选子的游戏） */
  getValidMovesFrom?(state: TState, pos: Position): Position[];
  /** 执行从 from 到 to 的走法（需要选子的游戏） */
  makeMoveFromTo?(state: TState, from: Position, to: Position): TState;
}
