import React, { useState, useCallback, useEffect } from 'react';
import { GomokuBoard } from './components/GomokuBoard';
import { CheckersBoard } from './components/CheckersBoard';
import { DouDiZhuBoard } from './components/DouDiZhuBoard';
import { XiangqiBoard } from './components/XiangqiBoard';
import { ChessBoard } from './components/ChessBoard';
import { GoBoard } from './components/GoBoard';
import { TutorialModal } from './components/TutorialModal';
import { getTutorial } from './data/tutorials';
import {
  GameEngine,
  gomokuRules, createGomokuAI,
  checkersRules, createCheckersAI,
  xiangqiRules, createXiangqiAI,
  chessRules, createChessAI,
  goRules, createGoAI, passMove,
  DouDiZhuGame, aiBid, aiPlay,
  GamePhase, Player, DdzPhase,
  findAllPatterns, comparePatterns,
  type GomokuState, type CheckersState,
  type XiangqiState, type ChessState, type GoState,
  type AIMoveProvider, type Position,
  type Card, type DouDiZhuState, type CardPattern,
} from '@board-craft/core';

type GameId = 'gomoku' | 'checkers' | 'xiangqi' | 'chess' | 'go' | 'doudizhu';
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
  doudizhu: null, // 叫地主决定，不需要先手选择
};

const GAMES: { id: GameId; label: string; desc: string }[] = [
  { id: 'gomoku', label: '五子棋', desc: '五子连珠即胜' },
  { id: 'checkers', label: '国际跳棋', desc: '斜走跳吃升王' },
  { id: 'xiangqi', label: '中国象棋', desc: '楚河汉界对弈' },
  { id: 'chess', label: '国际象棋', desc: '经典西洋对弈' },
  { id: 'go', label: '围棋', desc: '黑白围地博弈' },
  { id: 'doudizhu', label: '斗地主', desc: '经典三人扑克' },
];

const gomokuAI = createGomokuAI(4);
const checkersAI = createCheckersAI(4);
const xiangqiAI = createXiangqiAI(3);
const chessAI = createChessAI(3);
const goAI = createGoAI(1);

const App: React.FC = () => {
  const [gameId, setGameId] = useState<GameId>('gomoku');
  const [roleChoice, setRoleChoice] = useState<RoleChoice>(null);
  const [humanIsFirst, setHumanIsFirst] = useState(true);

  const [gomokuEngine] = useState(() => new GameEngine<GomokuState>({
    rules: gomokuRules, aiProvider: gomokuAI as AIMoveProvider<GomokuState>,
  }));
  const [checkersEngine] = useState(() => new GameEngine<CheckersState>({
    rules: checkersRules, aiProvider: checkersAI as AIMoveProvider<CheckersState>,
  }));
  const [xiangqiEngine] = useState(() => new GameEngine<XiangqiState>({
    rules: xiangqiRules, aiProvider: xiangqiAI as AIMoveProvider<XiangqiState>,
  }));
  const [chessEngine] = useState(() => new GameEngine<ChessState>({
    rules: chessRules, aiProvider: chessAI as AIMoveProvider<ChessState>,
  }));
  const [goEngine] = useState(() => new GameEngine<GoState>({
    rules: goRules, aiProvider: goAI as AIMoveProvider<GoState>,
  }));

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

  const [_tick, setTick] = useState(0);
  const forceUpdate = useCallback(() => setTick(t => t + 1), []);
  const [selectedPiece, setSelectedPiece] = useState<Position | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);

  const engine = gameId === 'doudizhu' ? null
    : gameId === 'gomoku' ? gomokuEngine
    : gameId === 'checkers' ? checkersEngine
    : gameId === 'xiangqi' ? xiangqiEngine
    : gameId === 'chess' ? chessEngine
    : goEngine;
  const state = engine?.state ?? null;

  // ═══ 先手选择 ═══
  const config = ROLE_CONFIG[gameId];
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
    for (const e of [gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine]) {
      e.restart();
    }
    ddzGame.newGame();
    forceUpdate();
  }, [gameId, gomokuEngine, checkersEngine, xiangqiEngine, chessEngine, goEngine, ddzGame, forceUpdate]);

  // ═════════ 点击处理 ═════════

  // 五子棋
  const handleGomokuClick = useCallback(async (row: number, col: number) => {
    if (gomokuEngine.state.phase !== GamePhase.Playing) return;
    const result = gomokuEngine.placeStone({ row, col });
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
    forceUpdate();
    if (result.success && goEngine.state.phase === GamePhase.Playing) {
      await new Promise(r => setTimeout(r, 200));
      await goEngine.aiMove();
      forceUpdate();
    }
  }, [goEngine, forceUpdate]);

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
    if (valid.length === 0) { setHintCards([]); return; }
    const best = valid.reduce((a, b) => {
      const ar = 'rank' in a.pattern ? (a.pattern as any).rank : (a.pattern as any).fromRank;
      const br = 'rank' in b.pattern ? (b.pattern as any).rank : (b.pattern as any).fromRank;
      return ar < br ? a : b;
    });
    setHintCards(best.cards);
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
    } else if (engine) {
      engine.restart();
      setSelectedPiece(null);
    }
    setRoleChoice(null);
    forceUpdate();
  };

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
    : (state?.phase === GamePhase.Finished);

  // 当前轮到谁（根据先手选择换算标签）
  const cfg = ROLE_CONFIG[gameId];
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

  const resultStr = gameId === 'doudizhu'
    ? (ddzState.winner === 'landlord' ? '地主胜！' : ddzState.winner === 'farmers' ? '农民胜！' : '')
    : state?.result
      ? state.result.winner === 'draw' ? '平局！'
        : state.result.winner === humanPlayer ? `你（${humanColorLabel}）胜！`
        : `AI（${aiColorLabel}）胜！`
      : '';

  const playerStr = gameId === 'doudizhu'
    ? (ddzState.currentPlayerIndex === 0 ? '你' : ddzState.players[ddzState.currentPlayerIndex].name)
    : cfg
      ? (state?.currentPlayer === humanPlayer ? `你（${humanColorLabel}）` : `AI（${aiColorLabel}）`)
      : '';

  const validMoves = (gameId === 'checkers' || gameId === 'xiangqi' || gameId === 'chess') && selectedPiece && engine
    ? engine.getValidMovesFrom(selectedPiece)
    : [];

  const boardDisabled = gameId === 'doudizhu'
    ? false
    : isGameOver || state?.currentPlayer !== humanPlayer;

  return (
    <div style={styles.root}>
      <div style={styles.sidebar}>
        <div style={styles.logo}>弈 坊</div>
        <div style={styles.logoSub}>Board Craft</div>
        <div style={styles.navSection}>
          {GAMES.map(g => (
            <button key={g.id} style={{
              ...styles.navItem,
              ...(g.id === gameId ? styles.navItemActive : {}),
            }} onClick={() => handleGameSwitch(g.id)}>
              <span style={styles.navLabel}>{g.label}</span>
              <span style={styles.navDesc}>{g.desc}</span>
            </button>
          ))}
        </div>
        <div style={styles.sidebarFooter}>
          <button style={styles.restartBtn} onClick={handleRestart}>重新开始</button>
        </div>
      </div>

      <div style={styles.mainArea}>
        <div style={styles.statusBar}>
          <div style={styles.statusLeft}>
            <span style={styles.gameTitle}>{GAMES.find(g => g.id === gameId)?.label}</span>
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
                gameLabel={GAMES.find(g => g.id === gameId)?.label ?? ''}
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
  sidebarFooter: { padding: '16px', borderTop: '1px solid rgba(255,255,255,0.1)' },
  restartBtn: { width: '100%', padding: '10px', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', background: 'transparent', color: '#c4a97d', fontSize: '14px', cursor: 'pointer', fontFamily: 'inherit' },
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

export default App;
