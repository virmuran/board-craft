import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { GomokuBoard } from './components/GomokuBoard';
import { CheckersBoard } from './components/CheckersBoard';
import { DouDiZhuBoard } from './components/DouDiZhuBoard';
import { XiangqiBoard } from './components/XiangqiBoard';
import { ChessBoard } from './components/ChessBoard';
import { GoBoard } from './components/GoBoard';
import { OthelloBoard } from './components/OthelloBoard';
import { MahjongBoard } from './components/MahjongBoard';
import { TutorialModal } from './components/TutorialModal';
import { getTutorial } from './data/tutorials';
import {
  playStoneSound, playSelectSound, playDiscardSound,
  playWinSound, playLoseSound, playClaimSound
} from './components/sounds';
import {
  GameEngine,
  gomokuRules, createGomokuAI,
  checkersRules, createCheckersAI,
  xiangqiRules, createXiangqiAI,
  chessRules, createChessAI,
  goRules, createGoAI, passMove,
  othelloRules, createOthelloAI,
  MahjongGame, MahjongPhase,
  DouDiZhuGame, aiBid, aiPlay,
  GamePhase, Player, DdzPhase,
  findAllPatterns, comparePatterns, tileName,
  type GomokuState, type CheckersState,
  type XiangqiState, type ChessState, type GoState, type OthelloState,
  type MahjongState, type Tile, type ActionType,
  type AIMoveProvider, type Position,
  type Card, type DouDiZhuState, type CardPattern,
} from '@board-craft/core';

type GameId = 'gomoku' | 'checkers' | 'xiangqi' | 'chess' | 'go' | 'doudizhu' | 'othello' | 'mahjong';
type RoleChoice = 'first' | 'second' | null;

/** 每个游戏的先手颜色配置 */
interface GameRoleConfig {
  /** 先手对应的 Player 值 */
  firstMovePlayer: Player;
  /** 先手颜色中文名 */
  firstColorLabel: string;
  /** 后手颜色中文名 */
  secondColorLabel: string;
}

const ROLE_CONFIG: Record<GameId, GameRoleConfig | null> = {
  gomoku:   { firstMovePlayer: Player.Black, firstColorLabel: '黑棋', secondColorLabel: '白棋' },
  checkers: { firstMovePlayer: Player.Black, firstColorLabel: '黑棋', secondColorLabel: '白棋' },
  xiangqi:  { firstMovePlayer: Player.White, firstColorLabel: '红棋', secondColorLabel: '黑棋' },
  chess:    { firstMovePlayer: Player.White, firstColorLabel: '白棋', secondColorLabel: '黑棋' },
  go:       { firstMovePlayer: Player.Black, firstColorLabel: '黑棋', secondColorLabel: '白棋' },
  othello:  { firstMovePlayer: Player.Black, firstColorLabel: '黑棋', secondColorLabel: '白棋' },
  mahjong:  null,  // 麻将不发牌决定先手，和斗地主一样
  doudizhu: null, // 叫地主决定，不需要先手选择
};

const GAMES: { id: GameId; label: string; desc: string }[] = [
  { id: 'gomoku', label: '五子棋', desc: '五子连珠即胜' },
  { id: 'othello', label: '黑白棋', desc: '翻转夹击争地' },
  { id: 'checkers', label: '国际跳棋', desc: '斜走跳吃升王' },
  { id: 'xiangqi', label: '中国象棋', desc: '楚河汉界对弈' },
  { id: 'chess', label: '国际象棋', desc: '经典西洋对弈' },
  { id: 'go', label: '围棋', desc: '黑白围地博弈' },
  { id: 'mahjong', label: '麻将', desc: '四人吃碰杠胡' },
  { id: 'doudizhu', label: '斗地主', desc: '经典三人扑克' },
];

type Difficulty = 'easy' | 'medium' | 'hard';

const DEPTHS: Record<Difficulty, { gomoku: number; checkers: number; xiangqi: number; chess: number; go: number; othello: number }> = {
  easy:   { gomoku: 2, checkers: 2, xiangqi: 2, chess: 2, go: 2, othello: 3 },
  medium: { gomoku: 4, checkers: 4, xiangqi: 4, chess: 4, go: 3, othello: 5 },
  hard:   { gomoku: 6, checkers: 6, xiangqi: 5, chess: 5, go: 4, othello: 6 },
};

const App: React.FC = () => {
  const [gameId, setGameId] = useState<GameId | null>(null); // null = 首页
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [roleChoice, setRoleChoice] = useState<RoleChoice>(null);
  const [humanIsFirst, setHumanIsFirst] = useState(true);
  const [showAbout, setShowAbout] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hoveredGame, setHoveredGame] = useState<string | null>(null);

  // AI 实例（随难度变化重建）
  const { gomokuAI, checkersAI, xiangqiAI, chessAI, goAI, othelloAI } = useMemo(() => {
    const d = DEPTHS[difficulty];
    return {
      gomokuAI: createGomokuAI(d.gomoku),
      checkersAI: createCheckersAI(d.checkers),
      xiangqiAI: createXiangqiAI(d.xiangqi),
      chessAI: createChessAI(d.chess),
      goAI: createGoAI(d.go),
      othelloAI: createOthelloAI(d.othello),
    };
  }, [difficulty]);

  const gomokuEngine = useMemo(() => new GameEngine<GomokuState>({
    rules: gomokuRules, aiProvider: gomokuAI as AIMoveProvider<GomokuState>,
  }), [gomokuAI]);
  const checkersEngine = useMemo(() => new GameEngine<CheckersState>({
    rules: checkersRules, aiProvider: checkersAI as AIMoveProvider<CheckersState>,
  }), [checkersAI]);
  const xiangqiEngine = useMemo(() => new GameEngine<XiangqiState>({
    rules: xiangqiRules, aiProvider: xiangqiAI as AIMoveProvider<XiangqiState>,
  }), [xiangqiAI]);
  const chessEngine = useMemo(() => new GameEngine<ChessState>({
    rules: chessRules, aiProvider: chessAI as AIMoveProvider<ChessState>,
  }), [chessAI]);
  const goEngine = useMemo(() => new GameEngine<GoState>({
    rules: goRules, aiProvider: goAI as AIMoveProvider<GoState>,
  }), [goAI]);
  const othelloEngine = useMemo(() => new GameEngine<OthelloState>({
    rules: othelloRules, aiProvider: othelloAI as AIMoveProvider<OthelloState>,
  }), [othelloAI]);

  const [mahjongGame] = useState(() => new MahjongGame());
  const [mahjongState, setMahjongState] = useState<MahjongState>(mahjongGame.state);

  const [ddzGame] = useState(() => new DouDiZhuGame({
    humanIndex: 0,
    aiBid: async (s, i) => aiBid(s, i),
    aiPlay: async (s, i) => aiPlay(s, i),
  }));
  const [ddzState, setDdzState] = useState<DouDiZhuState>(ddzGame.state);
  const [selectedCards, setSelectedCards] = useState<Card[]>([]);
  const [hintCards, setHintCards] = useState<Card[]>([]);

  useEffect(() => {
    ddzGame.onChangeCallback(() => setDdzState({ ...ddzGame.state }));
    return () => ddzGame.onChangeCallback(() => {});
  }, [ddzGame]);

  useEffect(() => {
    mahjongGame.onChangeCallback(() => setMahjongState({ ...mahjongGame.state }));
    return () => mahjongGame.onChangeCallback(() => {});
  }, [mahjongGame]);

  const [_tick, setTick] = useState(0);
  const forceUpdate = useCallback(() => setTick(t => t + 1), []);
  const [selectedPiece, setSelectedPiece] = useState<Position | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);

  const engine = !gameId ? null
    : gameId === 'doudizhu' ? null
    : gameId === 'mahjong' ? null
    : gameId === 'gomoku' ? gomokuEngine
    : gameId === 'checkers' ? checkersEngine
    : gameId === 'xiangqi' ? xiangqiEngine
    : gameId === 'chess' ? chessEngine
    : gameId === 'othello' ? othelloEngine
    : goEngine;
  const state = engine?.state ?? null;

  // ═══ 先手选择 ═══
  const config = gameId ? ROLE_CONFIG[gameId] : null;
  const needRoleSelect = config && roleChoice === null;

  const pickRole = useCallback((choice: 'first' | 'second' | 'random') => {
    const final: boolean = choice === 'random'
      ? Math.random() > 0.5
      : choice === 'first';
    setHumanIsFirst(final);
    setRoleChoice(final ? 'first' : 'second');

    // 如果选后手，AI 先走一步
    if (!final && engine) {
      setTimeout(async () => {
        if (gameId === 'doudizhu') return;
        if (gameId === 'go') {
          await goEngine.aiMove();
        } else {
          await engine.aiMove();
        }
        forceUpdate();
      }, 400);
    }
  }, [engine, gameId, goEngine, forceUpdate]);

  // 切换游戏时重置先手选择
  const handleGameSwitch = useCallback((id: GameId) => {
    if (id === gameId) return;
    setGameId(id);
    setSelectedPiece(null);
    setSelectedCards([]);
    setHintCards([]);
    setRoleChoice(null);
    // 重置所有引擎
    for (const e of [gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine, othelloEngine]) {
      e.restart();
    }
    ddzGame.newGame();
    mahjongGame.newGame();
    forceUpdate();
  }, [gameId, gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine, ddzGame, forceUpdate, mahjongGame]);

  // 返回首页
  const handleBackHome = useCallback(() => {
    setGameId(null);
    setSelectedPiece(null);
    setSelectedCards([]);
    setHintCards([]);
    setRoleChoice(null);
    for (const e of [gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine, othelloEngine]) {
      e.restart();
    }
    ddzGame.newGame();
    mahjongGame.newGame();
    forceUpdate();
  }, [gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine, othelloEngine, ddzGame, mahjongGame, forceUpdate]);

  // ═════════ 点击处理 ═════════

  // 五子棋
  const handleGomokuClick = useCallback(async (row: number, col: number) => {
    if (gomokuEngine.state.phase !== GamePhase.Playing) return;
    const result = gomokuEngine.placeStone({ row, col });
    if (result.success) playStoneSound();
    forceUpdate();
    if (result.success && gomokuEngine.state.phase === GamePhase.Playing) {
      await new Promise(r => setTimeout(r, 200));
      await gomokuEngine.aiMove();
      forceUpdate();
    }
  }, [gomokuEngine, forceUpdate]);

  // 跳棋
  const handleCheckersClick = useCallback(async (row: number, col: number) => {
    if (checkersEngine.state.phase !== GamePhase.Playing) return;
    if (selectedPiece) {
      const validMoves = checkersEngine.getValidMovesFrom(selectedPiece);
      if (validMoves.some(p => p.row === row && p.col === col)) {
        const result = checkersEngine.moveFromTo(selectedPiece, { row, col });
        setSelectedPiece(null); forceUpdate();
        if (result.success && checkersEngine.state.phase === GamePhase.Playing) {
          await new Promise(r => setTimeout(r, 200));
          await checkersEngine.aiMove();
          forceUpdate();
        }
        return;
      }
      if (checkersEngine.rules.isValidMove(checkersEngine.state as CheckersState, { row, col })) {
        setSelectedPiece({ row, col }); forceUpdate(); return;
      }
      setSelectedPiece(null); forceUpdate(); return;
    }
    if (checkersEngine.rules.isValidMove(checkersEngine.state as CheckersState, { row, col })) {
      setSelectedPiece({ row, col }); forceUpdate();
    }
  }, [checkersEngine, selectedPiece, forceUpdate]);

  // 象棋
  const handleXiangqiClick = useCallback(async (row: number, col: number) => {
    if (xiangqiEngine.state.phase !== GamePhase.Playing) return;
    if (selectedPiece) {
      const validMoves = xiangqiEngine.getValidMovesFrom(selectedPiece);
      if (validMoves.some(p => p.row === row && p.col === col)) {
        const result = xiangqiEngine.moveFromTo(selectedPiece, { row, col });
        setSelectedPiece(null); forceUpdate();
        if (result.success && xiangqiEngine.state.phase === GamePhase.Playing) {
          await new Promise(r => setTimeout(r, 300));
          await xiangqiEngine.aiMove();
          forceUpdate();
        }
        return;
      }
      if (xiangqiEngine.rules.isValidMove(xiangqiEngine.state as XiangqiState, { row, col })) {
        setSelectedPiece({ row, col }); forceUpdate(); return;
      }
      setSelectedPiece(null); forceUpdate(); return;
    }
    if (xiangqiEngine.rules.isValidMove(xiangqiEngine.state as XiangqiState, { row, col })) {
      setSelectedPiece({ row, col }); forceUpdate();
    }
  }, [xiangqiEngine, selectedPiece, forceUpdate]);

  // 国象
  const handleChessClick = useCallback(async (row: number, col: number) => {
    if (chessEngine.state.phase !== GamePhase.Playing) return;
    if (selectedPiece) {
      const validMoves = chessEngine.getValidMovesFrom(selectedPiece);
      if (validMoves.some(p => p.row === row && p.col === col)) {
        const result = chessEngine.moveFromTo(selectedPiece, { row, col });
        setSelectedPiece(null); forceUpdate();
        if (result.success && chessEngine.state.phase === GamePhase.Playing) {
          await new Promise(r => setTimeout(r, 300));
          await chessEngine.aiMove();
          forceUpdate();
        }
        return;
      }
      if (chessEngine.rules.isValidMove(chessEngine.state as ChessState, { row, col })) {
        setSelectedPiece({ row, col }); forceUpdate(); return;
      }
      setSelectedPiece(null); forceUpdate(); return;
    }
    if (chessEngine.rules.isValidMove(chessEngine.state as ChessState, { row, col })) {
      setSelectedPiece({ row, col }); forceUpdate();
    }
  }, [chessEngine, selectedPiece, forceUpdate]);

  // 围棋
  const handleGoClick = useCallback(async (row: number, col: number) => {
    if (goEngine.state.phase !== GamePhase.Playing) return;
    const result = goEngine.placeStone({ row, col });
    if (result.success) playStoneSound();
    forceUpdate();
    if (result.success && goEngine.state.phase === GamePhase.Playing) {
      await new Promise(r => setTimeout(r, 200));
      await goEngine.aiMove();
      forceUpdate();
    }
  }, [goEngine, forceUpdate]);

  // 黑白棋
  const handleOthelloClick = useCallback(async (row: number, col: number) => {
    if (othelloEngine.state.phase !== GamePhase.Playing) return;
    if (!othelloRules.isValidMove(othelloEngine.state, { row, col })) return;
    const result = othelloEngine.placeStone({ row, col });
    if (result.success) playStoneSound();
    forceUpdate();
    if (result.success && othelloEngine.state.phase === GamePhase.Playing) {
      await new Promise(r => setTimeout(r, 200));
      await othelloEngine.aiMove();
      forceUpdate();
    }
  }, [othelloEngine, forceUpdate]);

  // 麻将
  const handleMahjongDiscard = useCallback((tile: Tile) => {
    mahjongGame.discardTileAction(tile);
  }, [mahjongGame]);

  const handleMahjongClaim = useCallback((action: ActionType, chowTiles?: Tile[]) => {
    mahjongGame.respondToClaim(action, chowTiles);
  }, [mahjongGame]);

  const handleMahjongSelfDrawWin = useCallback(() => {
    mahjongGame.selfDrawWin();
  }, [mahjongGame]);

  const handleMahjongHint = useCallback(() => {
    const tiles = mahjongGame.getHintTiles();
    setHintTiles(tiles);
  }, [mahjongGame]);

  const [hintTiles, setHintTiles] = useState<Tile[]>([]);

  const handleGoPass = useCallback(async () => {
    const s = goEngine.state as GoState;
    (goEngine as any)._state = passMove(s);
    const ns = goEngine.state as GoState;
    forceUpdate();
    if (ns.phase === GamePhase.Playing) {
      await new Promise(r => setTimeout(r, 300));
      await goEngine.aiMove();
      forceUpdate();
    }
  }, [goEngine, forceUpdate]);

  // 斗地主
  const handleDdzCardClick = useCallback((card: Card) => {
    if (ddzState.phase !== DdzPhase.Playing) return;
    if (ddzState.currentPlayerIndex !== 0) return;
    playSelectSound();
    setSelectedCards(prev => {
      const exists = prev.find(c => c.id === card.id);
      if (exists) return prev.filter(c => c.id !== card.id);
      return [...prev, card];
    });
  }, [ddzState]);

  const handleDdzPlay = useCallback(async () => {
    if (selectedCards.length === 0) return;
    await ddzGame.playCards(selectedCards);
    setSelectedCards([]);
    setHintCards([]);
  }, [ddzGame, selectedCards]);

  const handleDdzPass = useCallback(async () => {
    await ddzGame.pass();
    setSelectedCards([]);
    setHintCards([]);
  }, [ddzGame]);

  const handleDdzHint = useCallback(() => {
    const hand = ddzGame.state.players[0].hand;
    const all = findAllPatterns(hand);
    const lastPattern = ddzGame.state.lastPlay?.pattern ?? null;
    const valid = lastPattern ? all.filter(p => comparePatterns(p.pattern, lastPattern) > 0) : all;
    if (valid.length === 0) {
      setHintCards([]);
      setSelectedCards([]); // 无牌可出时清空选择
      return;
    }
    const best = valid.reduce((a, b) => {
      const ar = 'rank' in a.pattern ? (a.pattern as any).rank : (a.pattern as any).fromRank;
      const br = 'rank' in b.pattern ? (b.pattern as any).rank : (b.pattern as any).fromRank;
      return ar < br ? a : b;
    });
    setHintCards(best.cards);
    setSelectedCards(best.cards); // 提示后直接选中，点「出牌」即可
  }, [ddzGame]);

  useEffect(() => {
    if (ddzState.phase !== DdzPhase.Playing) return;
    if (ddzState.currentPlayerIndex !== 0) return;
    if (!ddzState.lastPlay) return;
    const hand = ddzState.players[0].hand;
    const all = findAllPatterns(hand);
    if (!all.some(p => comparePatterns(p.pattern, ddzState.lastPlay!.pattern) > 0)) {
      const timer = setTimeout(() => ddzGame.pass(), 1000);
      return () => clearTimeout(timer);
    }
  }, [ddzState, ddzGame]);

  const handleDdzBid = useCallback(async (score: number) => {
    await ddzGame.bid(score);
  }, [ddzGame]);

  const handleRestart = () => {
    if (gameId === 'doudizhu') {
      ddzGame.newGame();
      setSelectedCards([]);
      setHintCards([]);
    } else if (gameId === 'mahjong') {
      mahjongGame.newGame();
    } else if (engine) {
      engine.restart();
      setSelectedPiece(null);
    }
    setRoleChoice(null);
    forceUpdate();
  };

  // 从首页进入游戏
  const handleStartGame = useCallback((id: GameId) => {
    handleGameSwitch(id);
  }, [handleGameSwitch]);

  // IPC
  useEffect(() => {
    window.electronAPI?.onMenuAction((action, data) => {
      if (action === 'new-game') handleRestart();
      if (action === 'switch-game' && data) handleGameSwitch(data as GameId);
    });
  }, []);

  // ═════════ 显示逻辑 ═════════
  const isGameOver = gameId === 'doudizhu'
    ? ddzState.phase === DdzPhase.Finished
    : gameId === 'mahjong'
    ? mahjongState.phase === MahjongPhase.Finished
    : (state?.phase === GamePhase.Finished);

  // 当前轮到谁（根据先手选择换算标签）
  const cfg = gameId ? ROLE_CONFIG[gameId] : null;
  const humanColorLabel = cfg
    ? (humanIsFirst ? cfg.firstColorLabel : cfg.secondColorLabel)
    : '';
  const aiColorLabel = cfg
    ? (humanIsFirst ? cfg.secondColorLabel : cfg.firstColorLabel)
    : '';
  const humanPlayer = cfg ? (humanIsFirst ? cfg.firstMovePlayer : (cfg.firstMovePlayer === Player.Black ? Player.White : Player.Black)) : Player.Black;
  const aiPlayer = humanPlayer === Player.Black ? Player.White : Player.Black;

  // 玩家棋子始终在下方
  // 所有游戏统一：先手棋子应在下方
  // 象棋/国象：数据里先手已在下方，后手时翻转即可
  // 跳棋：数据里先手黑棋在上方，需要多翻一次让先手到下方
  const firstPlayerDefaultAtBottom = gameId !== 'checkers';
  const boardFlipped = firstPlayerDefaultAtBottom ? !humanIsFirst : humanIsFirst;

  // ═══ 音效：游戏结束时播放 ═══
  const prevGameOverRef = useRef(false);
  useEffect(() => {
    if (isGameOver && !prevGameOverRef.current) {
      const playerWon = gameId === 'doudizhu'
        ? ddzState.winner === 'landlord' ? (ddzState.players[0].isLandlord) : ddzState.winner === 'farmers' ? (!ddzState.players[0].isLandlord) : null
        : gameId === 'mahjong' ? mahjongState.winner === 0
        : state?.result?.winner === humanPlayer;
      if (playerWon) { playWinSound(); } else if (playerWon !== null) { playLoseSound(); }
    }
    prevGameOverRef.current = isGameOver;
  }, [isGameOver]);

  const resultStr = gameId === 'doudizhu'
    ? (ddzState.winner === 'landlord' ? '地主胜！' : ddzState.winner === 'farmers' ? '农民胜！' : '')
    : gameId === 'mahjong'
    ? (mahjongState.winner >= 0 ? `${['你','AI 南','AI 西','AI 北'][mahjongState.winner]} 胡了！` : mahjongState.winner === -1 && isGameOver ? '流局' : '')
    : state?.result
      ? state.result.winner === 'draw' ? '平局！'
        : state.result.winner === humanPlayer ? `你（${humanColorLabel}）胜！`
        : `AI（${aiColorLabel}）胜！`
      : '';

  const playerStr = gameId === 'doudizhu'
    ? (ddzState.currentPlayerIndex === 0 ? '你' : ddzState.players[ddzState.currentPlayerIndex].name)
    : gameId === 'mahjong'
    ? ['你','AI 南','AI 西','AI 北'][mahjongState.currentPlayer]
    : cfg
      ? (state?.currentPlayer === humanPlayer ? `你（${humanColorLabel}）` : `AI（${aiColorLabel}）`)
      : '';

  const validMoves = (gameId === 'checkers' || gameId === 'xiangqi' || gameId === 'chess') && selectedPiece && engine
    ? engine.getValidMovesFrom(selectedPiece)
    : [];

  // 黑白棋合法走法（不需要选中棋子）
  const othelloValidMoves = gameId === 'othello' && engine && state?.phase === GamePhase.Playing
    ? othelloRules.getLegalMoves(state as OthelloState)
    : [];

  const boardDisabled = gameId === 'doudizhu'
    ? false
    : isGameOver || state?.currentPlayer !== humanPlayer;

  // ═════════ 首页 ═════════
  if (gameId === null) {
    return (
      <div style={homeStyles.root}>
        {/* 关于弹窗 */}
        {showAbout && (
          <div style={homeStyles.aboutOverlay} onClick={() => setShowAbout(false)}>
            <div style={homeStyles.aboutCard} onClick={e => e.stopPropagation()}>
              <div style={homeStyles.aboutTitle}>关于弈坊</div>
              <div style={homeStyles.aboutVersion}>Board Craft v1.0</div>
              <div style={homeStyles.aboutLine}>学得会，有人陪</div>
              <div style={homeStyles.aboutDesc}>
                弈坊是一款开源棋牌游戏合集，内置 AI 对手，从简单到困难逐步上手。
              </div>
              <div style={homeStyles.aboutDesc}>
                技术栈：Electron + React + Vite + TypeScript
              </div>
              <div style={homeStyles.aboutFooter}>
                开源协议：AGPL-3.0
              </div>
              <button style={homeStyles.aboutCloseBtn} onClick={() => setShowAbout(false)}>关闭</button>
            </div>
          </div>
        )}
        <div style={homeStyles.header}>
          <div style={homeStyles.headerLeft}>
            <span style={homeStyles.headerLogo}>弈 坊</span>
            <span style={homeStyles.headerSub}>Board Craft</span>
          </div>
          <div style={homeStyles.headerRight}>
            {/* 难度选择 */}
            <div style={homeStyles.diffGroup}>
              {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
                <button key={d} style={{
                  ...homeStyles.diffBtn,
                  background: difficulty === d
                    ? d === 'easy' ? '#2c5f2d' : d === 'medium' ? '#c0392b' : '#8b0000'
                    : 'transparent',
                  color: difficulty === d ? '#fff' : '#c4a97d',
                }} onClick={() => {
                  setDifficulty(d);
                  // 切换难度时强制重置游戏
                  if (!gameId) {
                    for (const e of [gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine, othelloEngine]) {
                      e.restart();
                    }
                    ddzGame.newGame();
                    mahjongGame.newGame();
                  }
                }}>
                  {d === 'easy' ? '简单' : d === 'medium' ? '中等' : '困难'}
                </button>
              ))}
            </div>
            <button style={homeStyles.aboutBtn} onClick={() => setShowAbout(true)}>关于</button>
          </div>
        </div>
        <div style={homeStyles.hero}>
          <div style={homeStyles.heroTitle}>学得会，有人陪</div>
          <div style={homeStyles.heroDesc}>选择一款游戏，和 AI 一起享受棋局之乐</div>
        </div>
        <div style={homeStyles.gameGrid}>
          {GAMES.map(g => {
            const icons: Record<string, string> = {
              gomoku: '⚫', othello: '⬤', checkers: '⬛', xiangqi: '🏯',
              chess: '♔', go: '◯', mahjong: '🀄', doudizhu: '🃏',
            };
            return (
              <button key={g.id}
                style={{ ...homeStyles.gameCard, ...(hoveredGame === g.id ? homeStyles.gameCardHover : {}) }}
                onClick={() => handleStartGame(g.id)}
                onMouseEnter={() => setHoveredGame(g.id)}
                onMouseLeave={() => setHoveredGame(null)}
              >
                <div style={homeStyles.cardIcon}>{icons[g.id]}</div>
                <div style={homeStyles.cardLabel}>{g.label}</div>
                <div style={homeStyles.cardDesc}>{g.desc}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ═════════ 游戏页 ═════════
  const currentGameId = gameId; // 非 null
  return (
    <div style={styles.root}>
      <div style={styles.sidebar}>
        <div style={styles.logo}>弈 坊</div>
        <div style={styles.logoSub}>Board Craft</div>
        <div style={styles.navSection}>
          {GAMES.map(g => (
            <button key={g.id} style={{
              ...styles.navItem,
              ...(g.id === currentGameId ? styles.navItemActive : {}),
            }} onClick={() => handleGameSwitch(g.id)}>
              <span style={styles.navLabel}>{g.label}</span>
              <span style={styles.navDesc}>{g.desc}</span>
            </button>
          ))}
        </div>
        <div style={styles.sidebarFooter}>
          {/* 难度选择 */}
          <div style={styles.sidebarDiff}>
            <span style={{ fontSize: 11, color: '#8b7355', marginBottom: 4 }}>AI 难度</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
                <button key={d} style={{
                  ...styles.diffBtn,
                  flex: 1, fontSize: 11, padding: '4px 0',
                  background: difficulty === d
                    ? d === 'easy' ? '#2c5f2d' : d === 'medium' ? '#c0392b' : '#8b0000'
                    : 'transparent',
                  color: difficulty === d ? '#fff' : '#8b7355',
                  border: difficulty === d ? 'none' : '1px solid rgba(255,255,255,0.15)',
                }} onClick={() => setDifficulty(d)}>
                  {d === 'easy' ? '简单' : d === 'medium' ? '中等' : '困难'}
                </button>
              ))}
            </div>
          </div>
          <button style={styles.homeBtn} onClick={handleBackHome}>🏠 返回首页</button>
          <button style={styles.restartBtn} onClick={handleRestart}>🔄 重新开始</button>
        </div>
      </div>

      <div style={styles.mainArea}>
        <div style={styles.statusBar}>
          <div style={styles.statusLeft}>
            <span style={styles.gameTitle}>{GAMES.find(g => g.id === currentGameId)?.label}</span>
            {isGameOver ? (
              <span style={styles.resultBadge}>{resultStr}</span>
            ) : needRoleSelect ? (
              <span style={styles.turnText}>选择先后手</span>
            ) : (
              <span style={styles.turnText}>轮到 {playerStr}</span>
            )}
          </div>
          <div style={styles.statusRight}>
            <button style={styles.tutorialBtn} onClick={() => setShowTutorial(true)}>📖 玩法</button>
            {gameId === 'doudizhu' && (
              <span style={styles.moveText}>倍数 x{ddzState.multiplier}</span>
            )}
            {gameId === 'go' && (
              <span style={styles.moveText}>
                提子: 黑{(state as GoState).captures.black} 白{(state as GoState).captures.white}
              </span>
            )}
            {gameId === 'othello' && (
              <span style={styles.moveText}>
                ⚫ {(state as OthelloState).blackCount} : ⚪ {(state as OthelloState).whiteCount}
              </span>
            )}
          </div>
        </div>

        <div style={styles.boardWrapper}>
          {/* 玩法教学弹窗 */}
          {showTutorial && (() => {
            const tutorial = getTutorial(gameId);
            if (!tutorial) return null;
            return (
              <TutorialModal
                tutorial={tutorial}
                gameLabel={GAMES.find(g => g.id === currentGameId)?.label ?? ''}
                onClose={() => setShowTutorial(false)}
              />
            );
          })()}

          {/* 先手选择界面 */}
          {needRoleSelect && !isGameOver && (
            <div style={styles.roleOverlay}>
              <div style={styles.roleCard}>
                <div style={styles.roleTitle}>选择先后手</div>
                <div style={styles.roleDesc}>
                  先手：你走{cfg!.firstColorLabel}，AI 走{cfg!.secondColorLabel}
                  <br/>后手：AI 走{cfg!.firstColorLabel}，你走{cfg!.secondColorLabel}
                </div>
                <div style={styles.roleButtons}>
                  <button style={styles.roleBtn} onClick={() => pickRole('first')}>先手</button>
                  <button style={{ ...styles.roleBtn, background: '#5c3d2e' }} onClick={() => pickRole('second')}>后手</button>
                  <button style={{ ...styles.roleBtn, background: '#8b7355' }} onClick={() => pickRole('random')}>随机</button>
                </div>
              </div>
            </div>
          )}

          {gameId === 'gomoku' && (
            <GomokuBoard
              board={(state as GomokuState).board}
              lastMove={state!.moves[state!.moves.length - 1]?.position ?? null}
              onCellClick={handleGomokuClick}
              disabled={boardDisabled}
              size={15}
            />
          )}
          {gameId === 'checkers' && (
            <CheckersBoard
              board={(state as CheckersState).board}
              validMovesFrom={validMoves}
              selectedPos={selectedPiece}
              disabled={boardDisabled}
              onCellClick={handleCheckersClick}
              flipped={boardFlipped}
            />
          )}
          {gameId === 'xiangqi' && engine && (
            <XiangqiBoard
              board={(state as XiangqiState).board}
              selectedPos={selectedPiece} validMoves={validMoves}
              lastMove={(state as XiangqiState).lastMoveInfo
                ? { from: (state as XiangqiState).lastMoveInfo!.from, to: (state as XiangqiState).lastMoveInfo!.to }
                : null}
              disabled={boardDisabled}
              onCellClick={handleXiangqiClick}
              flipped={boardFlipped}
            />
          )}
          {gameId === 'chess' && engine && (
            <ChessBoard
              board={(state as ChessState).board}
              selectedPos={selectedPiece} validMoves={validMoves}
              lastMove={(state as ChessState).lastMoveInfo
                ? { from: (state as ChessState).lastMoveInfo!.from, to: (state as ChessState).lastMoveInfo!.to }
                : null}
              disabled={boardDisabled}
              onCellClick={handleChessClick}
              flipped={boardFlipped}
            />
          )}
          {gameId === 'go' && engine && (
            <GoBoard
              board={(state as GoState).board}
              size={(state as GoState).size}
              lastMove={(state as GoState).lastMove}
              disabled={boardDisabled}
              onCellClick={handleGoClick}
            />
          )}
          {gameId === 'othello' && engine && (
            <OthelloBoard
              board={(state as OthelloState).board}
              lastMove={(state as OthelloState).lastMove}
              flippedPositions={(state as OthelloState).flippedPositions}
              validMoves={othelloValidMoves}
              onCellClick={handleOthelloClick}
              disabled={boardDisabled}
              flipped={boardFlipped}
            />
          )}
          {gameId === 'mahjong' && (
            <MahjongBoard
              state={mahjongState}
              onDiscard={handleMahjongDiscard}
              onClaimResponse={handleMahjongClaim}
              onSelfDrawWin={handleMahjongSelfDrawWin}
              onHint={handleMahjongHint}
              hintTileIds={hintTiles.map(t => t.id)}
            />
          )}
          {gameId === 'doudizhu' && (
            <DouDiZhuBoard
              state={ddzState} humanIndex={0}
              selectedCards={selectedCards} hintCards={hintCards}
              onCardClick={handleDdzCardClick}
              onPlay={handleDdzPlay} onPass={handleDdzPass}
              onBid={handleDdzBid} onHint={handleDdzHint}
            />
          )}
        </div>

        <div style={styles.bottomHint}>
          {(gameId === 'checkers' || gameId === 'xiangqi' || gameId === 'chess') && selectedPiece && (
            <span>已选 ({selectedPiece.row},{selectedPiece.col}) — 点击目标位置移动</span>
          )}
          {gameId === 'go' && !isGameOver && !needRoleSelect && (
            <button style={{ padding: '8px 20px', borderRadius: '6px', border: '1px solid #c4a97d', background: '#f5f0e8', color: '#5c3d2e', cursor: 'pointer', fontSize: '14px', fontFamily: 'inherit' }} onClick={handleGoPass}>停一手 (Pass)</button>
          )}
          {gameId === 'doudizhu' && selectedCards.length > 0 && (
            <span>已选 {selectedCards.length} 张 — 点击「出牌」</span>
          )}
        </div>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  root: { display: 'flex', height: '100vh', background: '#f5f0e8' },
  sidebar: { width: '200px', minWidth: '180px', background: '#3c2415', color: '#e8d5b7', display: 'flex', flexDirection: 'column', userSelect: 'none' },
  logo: { fontSize: '28px', fontWeight: 700, letterSpacing: '8px', textAlign: 'center', padding: '24px 0 4px', color: '#f0d9b5' },
  logoSub: { fontSize: '11px', textAlign: 'center', color: '#8b7355', paddingBottom: '20px', letterSpacing: '2px' },
  navSection: { flex: 1, padding: '8px' },
  navItem: { display: 'flex', flexDirection: 'column', width: '100%', padding: '12px 16px', marginBottom: '4px', border: 'none', borderRadius: '8px', background: 'transparent', color: '#c4a97d', cursor: 'pointer', textAlign: 'left' as const, fontFamily: 'inherit', transition: 'all 0.15s' },
  navItemActive: { background: '#5c3d2e', color: '#f0d9b5' },
  navLabel: { fontSize: '15px', fontWeight: 600 },
  navDesc: { fontSize: '11px', opacity: 0.7, marginTop: '2px' },
  sidebarFooter: { padding: '16px', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column' as const, gap: '6px' },
  sidebarDiff: { display: 'flex', flexDirection: 'column' as const, gap: 2, marginBottom: 4 },
  diffBtn: { border: '1px solid rgba(255,255,255,0.15)', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center' as const },
  homeBtn: { width: '100%', padding: '8px', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', background: 'transparent', color: '#c4a97d', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' },
  restartBtn: { width: '100%', padding: '8px', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', background: 'transparent', color: '#c4a97d', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' },
  mainArea: { flex: 1, display: 'flex', flexDirection: 'column', padding: '0 0', minWidth: '600px' },
  statusBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e0d5c0' },
  statusLeft: { display: 'flex', alignItems: 'center', gap: '16px' },
  gameTitle: { fontSize: '20px', fontWeight: 700, color: '#2c1810' },
  turnText: { fontSize: '14px', color: '#5c3d2e' },
  resultBadge: { fontSize: '14px', fontWeight: 600, color: '#c0392b', background: '#fce4e4', padding: '4px 12px', borderRadius: '4px' },
  statusRight: { display: 'flex', alignItems: 'center', gap: '12px' },
  tutorialBtn: { padding: '6px 14px', borderRadius: '8px', border: '1px solid #c4a97d', background: '#f5f0e8', color: '#5c3d2e', cursor: 'pointer', fontSize: '13px', fontFamily: 'inherit' },
  moveText: { fontSize: '13px', color: '#999' },
  boardWrapper: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' as const },
  bottomHint: { padding: '12px 0', textAlign: 'center' as const, fontSize: '13px', color: '#8b7355', minHeight: '40px' },
  roleOverlay: { position: 'absolute' as const, inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.3)', zIndex: 10 },
  roleCard: { background: '#fff', borderRadius: '16px', padding: '36px 48px', textAlign: 'center' as const, boxShadow: '0 8px 32px rgba(0,0,0,0.2)', minWidth: '300px' },
  roleTitle: { fontSize: '22px', fontWeight: 700, color: '#2c1810', marginBottom: '8px' },
  roleDesc: { fontSize: '14px', color: '#8b7355', marginBottom: '24px' },
  roleButtons: { display: 'flex', gap: '12px', justifyContent: 'center' },
  roleBtn: { padding: '12px 32px', fontSize: '15px', fontWeight: 600, borderRadius: '8px', border: 'none', background: '#c0392b', color: '#fff', cursor: 'pointer', fontFamily: 'inherit' },
};

const homeStyles: Record<string, React.CSSProperties> = {
  root: { height: '100vh', background: 'linear-gradient(160deg, #3c2415 0%, #5c3d2e 40%, #8b6914 100%)', display: 'flex', flexDirection: 'column', color: '#f0d9b5', fontFamily: 'inherit', userSelect: 'none' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 40px' },
  headerLeft: { display: 'flex', alignItems: 'baseline', gap: '12px' },
  headerRight: { display: 'flex', alignItems: 'center', gap: '12px' },
  headerLogo: { fontSize: '24px', fontWeight: 700, letterSpacing: '6px', color: '#f0d9b5' },
  headerSub: { fontSize: '11px', color: '#c4a97d', letterSpacing: '2px' },
  diffGroup: { display: 'flex', gap: '4px' },
  diffBtn: { padding: '6px 12px', borderRadius: '6px', border: '1px solid rgba(240,217,181,0.3)', cursor: 'pointer', fontSize: '12px', fontFamily: 'inherit', transition: 'all 0.2s' },
  aboutBtn: { padding: '8px 20px', borderRadius: '8px', border: '1px solid rgba(240,217,181,0.3)', background: 'transparent', color: '#c4a97d', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' },
  hero: { textAlign: 'center' as const, padding: '60px 40px 50px' },
  heroTitle: { fontSize: '42px', fontWeight: 700, color: '#f0d9b5', letterSpacing: '8px', marginBottom: '12px' },
  heroDesc: { fontSize: '16px', color: '#c4a97d' },
  gameGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px', padding: '0 60px 40px', maxWidth: '1000px', margin: '0 auto' },
  gameCard: { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(240,217,181,0.15)', borderRadius: '16px', padding: '28px 20px', cursor: 'pointer', textAlign: 'center' as const, transition: 'all 0.2s', fontFamily: 'inherit', color: '#f0d9b5', backdropFilter: 'blur(4px)' },
  gameCardHover: { background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(240,217,181,0.35)', transform: 'translateY(-4px)', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' },
  cardIcon: { fontSize: '36px', marginBottom: '10px' },
  cardLabel: { fontSize: '20px', fontWeight: 600, marginBottom: '6px' },
  cardDesc: { fontSize: '13px', color: '#c4a97d' },
  aboutOverlay: { position: 'fixed' as const, inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', zIndex: 30 },
  aboutCard: { background: '#fff', borderRadius: '16px', padding: '32px 40px', textAlign: 'center' as const, boxShadow: '0 12px 48px rgba(0,0,0,0.3)', minWidth: '360px' },
  aboutTitle: { fontSize: '22px', fontWeight: 700, color: '#2c1810', marginBottom: '4px' },
  aboutVersion: { fontSize: '14px', color: '#8b7355', marginBottom: '16px' },
  aboutLine: { fontSize: '15px', color: '#5c3d2e', fontWeight: 600, marginBottom: '16px' },
  aboutDesc: { fontSize: '13px', color: '#666', lineHeight: '1.8', marginBottom: '8px' },
  aboutFooter: { fontSize: '12px', color: '#999', marginTop: '12px', marginBottom: '20px' },
  aboutCloseBtn: { padding: '10px 32px', borderRadius: '8px', border: 'none', background: '#3c2415', color: '#f0d9b5', fontSize: '14px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
};

export default App;
