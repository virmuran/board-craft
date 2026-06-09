import React, { useCallback, useState, useEffect, useRef } from 'react';
import type { MahjongState, Tile, ActionType, Meld, TileType } from '@board-craft/core';
import { MahjongPhase, canSelfDrawWin } from '@board-craft/core';

interface MahjongBoardProps {
  state: MahjongState;
  onDiscard: (tile: Tile) => void;
  onClaimResponse: (action: ActionType, chowTiles?: Tile[]) => void;
  onSelfDrawWin: () => void;
  onHint: () => void;
  hintTileIds?: number[];
}

// ═══════════ 牌面渲染 ═══════════

const TILE_NAMES: Record<string, string> = {
  W1:'一',W2:'二',W3:'三',W4:'四',W5:'五',W6:'六',W7:'七',W8:'八',W9:'九',
  T1:'一',T2:'二',T3:'三',T4:'四',T5:'五',T6:'六',T7:'七',T8:'八',T9:'九',
  B1:'一',B2:'二',B3:'三',B4:'四',B5:'五',B6:'六',B7:'七',B8:'八',B9:'九',
  EW:'東',SW:'南',WW:'西',NW:'北',
  DZ:'中',FC:'發',BB:'□',
};

const SUIT_LABELS: Record<string, string> = {
  W:'万', T:'条', B:'饼',
  EW:'', SW:'', WW:'', NW:'',
  DZ:'', FC:'', BB:'',
};

const TILE_GRADIENT: Record<string, [string, string]> = {
  // 万 - 深蓝
  W: ['#1a2744', '#0d1528'],
  // 条 - 深绿
  T: ['#1a3a1a', '#0d1a0d'],
  // 饼 - 深红
  B: ['#3a1a1a', '#1a0d0d'],
  // 风 - 灰
  EW: ['#2a2a2a', '#151515'],
  SW: ['#2a2a2a', '#151515'],
  WW: ['#2a2a2a', '#151515'],
  NW: ['#2a2a2a', '#151515'],
  // 箭 - 暗红
  DZ: ['#5c1010', '#2a0808'],
  FC: ['#0d3d0d', '#041a04'],
  BB: ['#2a2a2a', '#151515'],
};

const AI_NAMES = ['你', 'AI 南', 'AI 西', 'AI 北'];
const WIND_NAMES = ['東', '南', '西', '北'];

// ═══════════ 组件 ═══════════

export const MahjongBoard: React.FC<MahjongBoardProps> = ({
  state,
  onDiscard,
  onClaimResponse,
  onSelfDrawWin,
  onHint,
  hintTileIds,
}) => {
  const { players, phase, currentPlayer, drawnTile, actionRequest, winner, wall, discardPool } = state;

  const isHumanTurn = phase === MahjongPhase.Discarding && currentPlayer === 0;
  const isWaitingClaim = phase === MahjongPhase.WaitingClaim;
  const isFinished = phase === MahjongPhase.Finished;
  const canWin = isHumanTurn && canSelfDrawWin(players[0].hand);

  const humanCanClaim = isWaitingClaim && actionRequest?.currentPending === 0;
  const humanOptions = humanCanClaim
    ? actionRequest?.options.find(o => o.player === 0)
    : null;

  const [announcements, setAnnouncements] = useState<{ id: number; text: string; player: number }[]>([]);
  const announceId = useRef(0);
  const prevDiscardLen = useRef(discardPool.length);

  // 弃牌动画：新弃牌飞入动画
  useEffect(() => {
    if (discardPool.length > prevDiscardLen.current) {
      const latest = discardPool[discardPool.length - 1];
      // 如果非人类弃牌，添加浮出通知
      if (latest.player !== 0) {
        const id = ++announceId.current;
        setAnnouncements(prev => [...prev, { id, text: '出牌', player: latest.player }]);
        setTimeout(() => {
          setAnnouncements(prev => prev.filter(a => a.id !== id));
        }, 1200);
      }
    }
    prevDiscardLen.current = discardPool.length;
  }, [discardPool]);

  const handleClaimBtn = useCallback((action: ActionType) => {
    if (action !== 'pass') {
      const texts: Record<string, string> = { win: '胡！', kong: '杠！', pung: '碰！', chow: '吃！' };
      const id = ++announceId.current;
      setAnnouncements(prev => [...prev, { id, text: texts[action], player: 0 }]);
      setTimeout(() => {
        setAnnouncements(prev => prev.filter(a => a.id !== id));
      }, 1200);
    }
    onClaimResponse(action);
  }, [onClaimResponse]);

  return (
    <div style={styles.container}>
      {/* 顶部信息栏 */}
      <div style={styles.topBar}>
        <span style={styles.roundInfo}>
          第{state.round}局 · 风{WIND_NAMES[state.round % 4]} · 剩{wall.length}张
        </span>
        {isFinished && (
          <span style={styles.winnerBadge}>
            {winner >= 0 ? `${AI_NAMES[winner]} 胡了！` : '流局'}
          </span>
        )}
        {!isFinished && (
          <span style={styles.turnInfo}>
            {isWaitingClaim
              ? '等待声明...'
              : isHumanTurn
              ? '轮到你出牌'
              : `${AI_NAMES[currentPlayer]} 思考中`}
          </span>
        )}
      </div>

      {/* 主区域：三排布局 */}
      <div style={styles.mainArea}>
        {/* AI 北（上方） */}
        <div style={styles.aiRowTop}>
          {players[3].melds.map((m, i) => <MeldRow key={`mn-${i}`} meld={m} />)}
          {players[3].hand.map((_, i) => (
            <TileBack key={i} size="sm" />
          ))}
          <PlayerBadge name={AI_NAMES[3]} wind={3} seatWind={players[3].seatWind} active={currentPlayer === 3} />
        </div>

        {/* 中间行：AI西 + 弃牌池 + AI南 */}
        <div style={styles.midRow}>
          <div style={styles.aiColSide}>
            <PlayerBadge name={AI_NAMES[2]} wind={2} seatWind={players[2].seatWind} active={currentPlayer === 2} />
            <div style={styles.aiSideTiles}>
              {players[2].melds.map((m, i) => <MeldRow key={`m2-${i}`} meld={m} />)}
              {players[2].hand.map((_, i) => <TileBack key={`b2-${i}`} size="xs" />)}
            </div>
          </div>

          {/* 弃牌池 */}
          <div style={styles.pool}>
            {announcements.map(a => (
              <div key={a.id} style={styles.announcement}>
                {a.text}
              </div>
            ))}
            {discardPool.map((rec, i) => (
              <div
                key={`${i}-${rec.tile.id}`}
                style={discardEntryStyle(rec.player, i === discardPool.length - 1)}
              >
                <TileFace type={rec.tile.type} size="discard" />
              </div>
            ))}
          </div>

          <div style={styles.aiColSide}>
            <PlayerBadge name={AI_NAMES[1]} wind={1} seatWind={players[1].seatWind} active={currentPlayer === 1} />
            <div style={styles.aiSideTiles}>
              {players[1].melds.map((m, i) => <MeldRow key={`m1-${i}`} meld={m} />)}
              {players[1].hand.map((_, i) => <TileBack key={`b1-${i}`} size="xs" />)}
            </div>
          </div>
        </div>
      </div>

      {/* 人类区域 */}
      <div style={styles.humanArea}>
        {/* 声明操作 */}
        {humanCanClaim && humanOptions && (
          <div style={styles.claimBar}>
            {humanOptions.actions.includes('win') && (
              <button style={styles.claimBtnWin} onClick={() => handleClaimBtn('win')}>🎉 胡！</button>
            )}
            {humanOptions.actions.includes('kong') && (
              <button style={styles.claimBtn} onClick={() => handleClaimBtn('kong')}>杠</button>
            )}
            {humanOptions.actions.includes('pung') && (
              <button style={styles.claimBtn} onClick={() => handleClaimBtn('pung')}>碰</button>
            )}
            {humanOptions.actions.includes('chow') && (
              <button style={styles.claimBtn} onClick={() => handleClaimBtn('chow')}>吃</button>
            )}
            <button style={styles.claimBtnPass} onClick={() => handleClaimBtn('pass')}>过</button>
          </div>
        )}

        {/* 操作栏 */}
        {isHumanTurn && (
          <div style={styles.actionBar}>
            {canWin && (
              <button style={styles.winBtn} onClick={onSelfDrawWin}>🎉 自摸！</button>
            )}
            <button style={styles.hintBtn} onClick={onHint}>💡</button>
            {drawnTile && (
              <div style={styles.drawnIndicator}>
                摸到 <TileFace type={drawnTile.type} size="xs" />
              </div>
            )}
          </div>
        )}

        {/* 手牌 */}
        <div style={styles.handRow}>
          {players[0].melds.map((m, i) => <MeldRow key={`pm-${i}`} meld={m} />)}
          {players[0].hand.map((tile) => {
            const isDrawn = drawnTile && tile.id === drawnTile.id;
            const isHinted = hintTileIds && hintTileIds.includes(tile.id);
            return (
              <div
                key={tile.id}
                style={{
                  ...handTileStyle,
                  transform: isDrawn ? 'translateY(-14px) scale(1.05)' : 'none',
                  cursor: isHumanTurn ? 'pointer' : 'default',
                  filter: isDrawn ? 'brightness(1.15) drop-shadow(0 4px 8px rgba(0,0,0,0.4))'
                    : isHinted ? 'brightness(1.1) drop-shadow(0 0 6px rgba(46,204,113,0.6))' : 'none',
                  opacity: isFinished ? 0.7 : 1,
                  border: isHinted ? '3px solid #2ecc71' : 'none',
                  borderRadius: isHinted ? 8 : 0,
                }}
                onClick={() => isHumanTurn && onDiscard(tile)}
              >
                <TileFace type={tile.type} size="hand" />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ═══════════ 子组件 ═══════════

/** 牌面 */
const TileFace: React.FC<{ type: TileType; size: 'hand' | 'discard' | 'sm' | 'xs' }> = ({ type, size }) => {
  const suit = type[0] as string;
  const num = type.slice(1);
  const [bgTop, bgBot] = TILE_GRADIENT[type] || TILE_GRADIENT['W'];
  const dims = size === 'hand' ? { w: 44, h: 62, f: 18, s: 10, r: 6 }
    : size === 'discard' ? { w: 38, h: 52, f: 16, s: 9, r: 5 }
    : size === 'sm' ? { w: 30, h: 42, f: 14, s: 8, r: 4 }
    : { w: 22, h: 30, f: 11, s: 7, r: 3 };

  const isWind = ['EW','SW','WW','NW'].includes(type);
  const isDragon = ['DZ','FC','BB'].includes(type);
  const textColor = isDragon && type === 'FC' ? '#fff' : '#f5f0e8';

  return (
    <div style={{
      width: dims.w, height: dims.h, borderRadius: dims.r,
      background: `linear-gradient(135deg, ${bgTop}, ${bgBot})`,
      border: '2px solid #e8d5b5',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      boxShadow: '0 3px 6px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.1)',
      position: 'relative', overflow: 'hidden',
      flexShrink: 0, userSelect: 'none',
    }}>
      {/* 纹理 overlay */}
      <div style={{
        position: 'absolute', inset: 0, opacity: 0.06,
        background: 'repeating-linear-gradient(0deg, #fff 0px, transparent 1px, transparent 3px, #fff 4px)',
      }} />
      {(isWind || isDragon) ? (
        <span style={{ fontSize: dims.f, fontWeight: 700, color: textColor, lineHeight: 1 }}>
          {TILE_NAMES[type]}
        </span>
      ) : (
        <>
          <span style={{ fontSize: dims.f, fontWeight: 700, color: textColor, lineHeight: 1 }}>
            {TILE_NAMES[type]}
          </span>
          <span style={{ fontSize: dims.s, color: textColor, opacity: 0.8, lineHeight: 1, marginTop: -2 }}>
            {SUIT_LABELS[type[0]]}
          </span>
        </>
      )}
    </div>
  );
};

/** 牌背 */
const TileBack: React.FC<{ size: 'sm' | 'xs' }> = ({ size }) => {
  const w = size === 'sm' ? 30 : 22;
  const h = size === 'sm' ? 42 : 30;
  const r = size === 'sm' ? 4 : 3;
  return (
    <div style={{
      width: w, height: h, borderRadius: r,
      background: 'linear-gradient(135deg, #0d2647, #061224)',
      border: '1.5px solid #1a4477',
      boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      flexShrink: 0,
      position: 'relative',
    }}>
      {/* 背面纹理十字 */}
      <div style={{
        position: 'absolute', inset: 4,
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 2,
      }} />
    </div>
  );
};

/** 玩家标识 */
const PlayerBadge: React.FC<{ name: string; wind: number; seatWind: number; active: boolean }> = ({ name, wind, seatWind, active }) => (
  <div style={{
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '4px 10px', borderRadius: 6,
    background: active ? 'rgba(240,217,181,0.2)' : 'rgba(0,0,0,0.2)',
    border: active ? '1px solid #f0d9b5' : '1px solid transparent',
    transition: 'all 0.3s',
  }}>
    <span style={{
      width: 22, height: 22, borderRadius: '50%',
      background: active ? '#f0d9b5' : '#555',
      color: active ? '#3c2415' : '#999',
      fontSize: 12, fontWeight: 700,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      {WIND_NAMES[seatWind]}
    </span>
    <span style={{ color: active ? '#f0d9b5' : '#888', fontSize: 12, fontWeight: 600 }}>
      {name}
    </span>
  </div>
);

/** 面子展示 */
const MeldRow: React.FC<{ meld: Meld }> = ({ meld }) => {
  const label = meld.type === 'chow' ? '吃' : meld.type === 'pung' ? '碰'
    : meld.type === 'kong' ? '杠' : meld.type === 'concealed_kong' ? '暗' : '加';
  const isConcealed = meld.type === 'concealed_kong';
  return (
    <div style={{ display: 'flex', gap: 1, marginRight: 6, flexShrink: 0 }}>
      {!isConcealed && meld.tiles.map((t, i) => (
        <TileFace key={i} type={t.type} size="sm" />
      ))}
      {isConcealed && meld.tiles.map((_, i) => (
        <TileBack key={i} size="sm" />
      ))}
      <span style={{
        fontSize: 10, color: '#c4a97d', fontWeight: 600,
        alignSelf: 'center', marginLeft: 2,
      }}>{label}</span>
    </div>
  );
};

// ═══════════ 样式 ═══════════

const handTileStyle: React.CSSProperties = {
  transition: 'transform 0.2s ease, filter 0.2s ease',
  flexShrink: 0,
};

function discardEntryStyle(player: number, isLatest: boolean): React.CSSProperties {
  const borderColor = player === 0 ? '#f39c12' : player === 1 ? '#5dade2' : player === 2 ? '#e74c3c' : '#9b59b6';
  return {
    animation: isLatest ? `discardFlyIn ${0.35}s ease-out` : 'none',
    borderRadius: 5,
    border: `1.5px solid ${borderColor}`,
    opacity: 0.95,
    flexShrink: 0,
  };
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex', flexDirection: 'column',
    width: '100%', maxWidth: '900px', height: '100%',
    background: 'radial-gradient(ellipse at center, #2d5a1e 0%, #1a3a0a 60%, #0d1a05 100%)',
    borderRadius: 14, padding: 12, userSelect: 'none',
    boxShadow: '0 0 40px rgba(0,0,0,0.4)',
    overflow: 'hidden',
  },
  topBar: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '6px 16px', background: 'rgba(0,0,0,0.35)',
    borderRadius: 8, marginBottom: 8, color: '#e0d5b0', fontSize: 13,
  },
  roundInfo: { fontWeight: 600, fontSize: 13 },
  turnInfo: { color: '#f0d9b5', fontSize: 13 },
  winnerBadge: {
    background: 'linear-gradient(135deg, #c0392b, #e74c3c)',
    color: '#fff', padding: '4px 16px', borderRadius: 6, fontWeight: 600,
    fontSize: 13, boxShadow: '0 2px 8px rgba(192,57,43,0.4)',
  },
  mainArea: { flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 },
  aiRowTop: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    gap: 2, padding: '4px 8px',
  },
  midRow: { flex: 1, display: 'flex', gap: 8, minHeight: 0 },
  aiColSide: {
    display: 'flex', flexDirection: 'column', gap: 4,
    width: 100, alignItems: 'center', justifyContent: 'center',
  },
  aiSideTiles: {
    display: 'flex', flexDirection: 'column', gap: 2,
    alignItems: 'center', padding: '4px 0',
  },
  pool: {
    flex: 1, display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start',
    gap: 3, padding: 10,
    background: 'rgba(0,0,0,0.25)',
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    border: '1px solid rgba(255,255,255,0.06)',
  },
  announcement: {
    position: 'absolute', top: '50%', left: '50%',
    transform: 'translate(-50%, -50%)',
    background: 'rgba(255,255,255,0.92)', color: '#c0392b',
    padding: '8px 20px', borderRadius: 8,
    fontSize: 18, fontWeight: 800,
    zIndex: 10, animation: 'announceFade 1.2s ease-out forwards',
    pointerEvents: 'none', whiteSpace: 'nowrap',
  },
  humanArea: { display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 },
  claimBar: {
    display: 'flex', gap: 8, justifyContent: 'center',
    padding: '4px 0',
    animation: 'claimSlideIn 0.25s ease-out',
  },
  claimBtn: {
    padding: '8px 18px', borderRadius: 8,
    border: 'none', background: 'linear-gradient(135deg, #2c5f2d, #1a3a1a)',
    color: '#fff', fontSize: 14, fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit',
    boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
  },
  claimBtnWin: {
    padding: '8px 18px', borderRadius: 8,
    border: 'none', background: 'linear-gradient(135deg, #c0392b, #e74c3c)',
    color: '#fff', fontSize: 14, fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit',
    boxShadow: '0 2px 8px rgba(192,57,43,0.4)',
  },
  claimBtnPass: {
    padding: '8px 18px', borderRadius: 8,
    border: '1px solid #555', background: 'transparent',
    color: '#aaa', fontSize: 14, cursor: 'pointer',
    fontFamily: 'inherit',
  },
  actionBar: {
    display: 'flex', alignItems: 'center', gap: 8,
    justifyContent: 'center', padding: '2px 0',
  },
  winBtn: {
    padding: '8px 20px', borderRadius: 8,
    border: 'none', background: 'linear-gradient(135deg, #c0392b, #e74c3c)',
    color: '#fff', fontSize: 14, fontWeight: 700,
    cursor: 'pointer', fontFamily: 'inherit',
    boxShadow: '0 2px 8px rgba(192,57,43,0.4)',
  },
  hintBtn: {
    padding: '6px 12px', borderRadius: 6,
    border: '1px solid rgba(240,217,181,0.3)',
    background: 'rgba(255,255,255,0.08)', color: '#e0d5b0',
    fontSize: 16, cursor: 'pointer', fontFamily: 'inherit',
  },
  drawnIndicator: {
    display: 'flex', alignItems: 'center', gap: 6,
    color: '#f0d9b5', fontSize: 13,
  },
  handRow: {
    display: 'flex', gap: 2, justifyContent: 'center',
    alignItems: 'flex-end', padding: '2px 0', flexWrap: 'wrap',
  },
};

// ═══════════ 全局 CSS 动画注入 ═══════════

const ANIM_STYLE_ID = 'mahjong-anim';
if (typeof document !== 'undefined' && !document.getElementById(ANIM_STYLE_ID)) {
  const style = document.createElement('style');
  style.id = ANIM_STYLE_ID;
  style.textContent = `
    @keyframes discardFlyIn {
      0% { opacity: 0; transform: translateY(30px) scale(0.7); }
      60% { opacity: 1; transform: translateY(-4px) scale(1.05); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes announceFade {
      0% { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
      20% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
      25% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
      80% { opacity: 0.8; transform: translate(-50%, -50%) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -70%) scale(0.9); }
    }
    @keyframes claimSlideIn {
      0% { opacity: 0; transform: translateY(10px); }
      100% { opacity: 1; transform: translateY(0); }
    }
  `;
  document.head.appendChild(style);
}
