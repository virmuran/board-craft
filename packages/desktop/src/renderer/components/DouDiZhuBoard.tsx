import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import type { Card, DouDiZhuState } from '@board-craft/core';
import { DdzPhase, cardName, findAllPatterns, detectPattern, comparePatterns } from '@board-craft/core';

interface DouDiZhuBoardProps {
  state: DouDiZhuState;
  humanIndex: number;
  selectedCards: Card[];
  hintCards: Card[];
  onCardClick: (card: Card) => void;
  onPlay: () => void;
  onPass: () => void;
  onBid: (score: number) => void;
  onHint: () => void;
}

const SUIT_SYMBOLS: Record<string, string> = {
  spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦', joker: '',
};
const SUIT_COLORS: Record<string, string> = {
  spades: '#222', hearts: '#c0392b', clubs: '#222', diamonds: '#c0392b', joker: '#222',
};

const CARD_W = 70;
const CARD_H = 100;
const CARD_R = 6;
const FAN_GAP = 36;

export const DouDiZhuBoard: React.FC<DouDiZhuBoardProps> = ({
  state, humanIndex, selectedCards, hintCards,
  onCardClick, onPlay, onPass, onBid, onHint,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 记牌器：计算剩余高牌
  const memoryStr = useMemo(() => {
    const remain = new Map<number, number>();
    for (let r = 3; r <= 15; r++) remain.set(r, 4);
    remain.set(16, 1); remain.set(17, 1);
    for (const p of state.players) {
      for (const c of p.hand) remain.set(c.rank, Math.max(0, (remain.get(c.rank) || 1) - 1));
    }
    // 底牌已揭示
    if (state.phase !== DdzPhase.Bidding) {
      for (const c of state.bottomCards) remain.set(c.rank, Math.max(0, (remain.get(c.rank) || 1) - 1));
    }
    const labels: Record<number, string> = { 14: 'A', 15: '2', 16: '小王', 17: '大王' };
    const parts: string[] = [];
    for (const r of [17, 16, 15, 14]) {
      const rem = remain.get(r) ?? 0;
      if (rem > 0) parts.push(`${labels[r]}×${rem}`);
    }
    return parts.join('　') || '无';
  }, [state]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);

    // 桌面背景
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1a4a1a');
    grad.addColorStop(0.5, '#2d6a27');
    grad.addColorStop(1, '#1a4a1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (state.phase === DdzPhase.Bidding) {
      drawBidding(ctx, w, h, state);
      return;
    }

    // ═══ 三个玩家区域 ═══
    const opp1Idx = (humanIndex + 1) % 3;
    const opp2Idx = (humanIndex + 2) % 3;

    // 上家（左上）
    drawPlayerSeat(ctx, state, opp1Idx, 30, 20, 'opponent-left', w);
    // 下家（右上）
    drawPlayerSeat(ctx, state, opp2Idx, w - 270, 20, 'opponent-right', w);
    // 你（底部）
    drawPlayerSeat(ctx, state, humanIndex, 30, h - 170, 'human', w);

    // 中间打出牌区域
    drawPlayedArea(ctx, state, w, h);

    // 底牌
    if (state.landlordIndex >= 0) {
      drawBottomCards(ctx, state, w / 2 - 60, 90);
    }

    // 手牌（人类玩家）
    drawHand(ctx, state, humanIndex, selectedCards, hintCards, w, h);

  }, [state, humanIndex, selectedCards, hintCards]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(container);
    draw();
    return () => ro.disconnect();
  }, [draw]);

  // ═══ 点击检测：从右向左（叠牌修复） ═══
  const getCardFromClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Card | null => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return null;
    const w = container.clientWidth, h = container.clientHeight;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;

    const hand = state.players[humanIndex].hand;
    const handY = h - 140;
    const totalW = (hand.length - 1) * FAN_GAP + CARD_W;
    const startX = (w - totalW) / 2;

    // 从右向左遍历，确保最上面的牌优先
    for (let i = hand.length - 1; i >= 0; i--) {
      const cx = startX + i * FAN_GAP;
      // 每张牌的可点击区域：自己的宽度，但不包括被下一张遮挡的部分
      const clickRight = cx + CARD_W;
      const clickLeft = i > 0 ? cx + FAN_GAP : cx; // 只暴露未被遮挡的部分
      if (mx >= clickLeft && mx <= clickRight && my >= handY && my <= handY + CARD_H) {
        return hand[i];
      }
    }
    return null;
  }, [state, humanIndex]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (state.phase !== DdzPhase.Playing || state.currentPlayerIndex !== humanIndex) return;
    const card = getCardFromClick(e);
    if (card) onCardClick(card);
  }, [state, humanIndex, getCardFromClick, onCardClick]);

  const isMyTurn = state.phase === DdzPhase.Playing && state.currentPlayerIndex === humanIndex;

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <canvas ref={canvasRef} style={{ display: 'block', cursor: isMyTurn ? 'pointer' : 'default' }}
        onClick={handleClick} />

      {/* 记牌器 */}
      <div style={{
        position: 'absolute', top: '8px', left: '8px',
        background: 'rgba(0,0,0,0.65)', color: '#f0d9b5',
        padding: '6px 12px', borderRadius: '6px',
        fontSize: '13px', fontWeight: 600,
        letterSpacing: '1px',
      }}>
        {memoryStr}
      </div>

      {/* 出牌按钮 */}
      {isMyTurn && (
        <div style={{ position: 'absolute', bottom: '16px', right: '20px', display: 'flex', gap: '8px' }}>
          <button style={btn('#5c3d2e')} onClick={onHint}>提示</button>
          <button style={btn('#2d6a27')} onClick={onPlay} disabled={selectedCards.length === 0}
            onMouseEnter={e => (e.target as HTMLElement).style.opacity = selectedCards.length === 0 ? '0.5' : '1'}
          >出牌</button>
          {state.lastPlay && <button style={btn('#8b7355')} onClick={onPass}>过牌</button>}
        </div>
      )}

      {/* 叫地主 */}
      {state.phase === DdzPhase.Bidding && state.bidPlayerIndex === humanIndex && (
        <div style={{ position: 'absolute', bottom: '60px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '12px' }}>
          {[1, 2, 3].map(s => (
            <button key={s} style={btn('#c0392b')} onClick={() => onBid(s)}>{s} 分</button>
          ))}
          <button style={btn('#666')} onClick={() => onBid(0)}>不叫</button>
        </div>
      )}

      {/* 结束 */}
      {state.phase === DdzPhase.Finished && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.4)' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '36px', fontWeight: 700, color: '#ffd700', marginBottom: '16px' }}>
              {state.winner === 'landlord' ? '地主 胜！' : '农民 胜！'}
            </div>
            <button style={{ ...btn('#c0392b'), fontSize: '18px', padding: '14px 40px' }}
              onClick={() => window.location.reload()}>再来一局</button>
          </div>
        </div>
      )}
    </div>
  );
};

function btn(bg: string): React.CSSProperties {
  return { padding: '9px 22px', fontSize: '14px', borderRadius: '6px', border: 'none', background: bg, color: '#fff', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 };
}

// ═══════════ Drawing ═══════════

function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, card: Card, selected: boolean, hint: boolean) {
  ctx.save();
  if (selected) { ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 10; ctx.translate(0, -10); }
  else if (hint) { ctx.shadowColor = '#00ff88'; ctx.shadowBlur = 6; ctx.translate(0, -4); }

  ctx.fillStyle = '#fff';
  ctx.strokeStyle = hint ? '#00aa55' : '#999';
  ctx.lineWidth = hint ? 2 : 1;
  roundRect(ctx, x, y, CARD_W, CARD_H, CARD_R);
  ctx.fill();
  ctx.stroke();

  const name = cardName(card);
  const suit = card.suit;
  const color = SUIT_COLORS[suit];

  ctx.fillStyle = color;
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(name, x + 6, y + 20);
  ctx.font = '14px sans-serif';
  ctx.fillText(SUIT_SYMBOLS[suit] || '', x + 6, y + 38);

  if (suit !== 'joker') {
    ctx.font = '28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(SUIT_SYMBOLS[suit], x + CARD_W / 2, y + CARD_H / 2 + 10);
  } else {
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = card.rank === 17 ? '#c0392b' : '#333';
    ctx.fillText(card.rank === 17 ? '大' : '小', x + CARD_W / 2, y + CARD_H / 2 + 4);
    ctx.fillText('王', x + CARD_W / 2, y + CARD_H / 2 + 30);
  }
  ctx.restore();
}

function drawCardBack(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = '#1a5276';
  ctx.strokeStyle = '#154360';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2980b9';
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 3);
  ctx.fill();
  // 花纹
  ctx.fillStyle = '#1a5276';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2980b9';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 7, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawPlayerSeat(
  ctx: CanvasRenderingContext2D, state: DouDiZhuState,
  playerIndex: number, x: number, y: number,
  position: 'opponent-left' | 'opponent-right' | 'human',
  canvasW: number
) {
  const p = state.players[playerIndex];
  const isCurrent = state.phase === DdzPhase.Playing && state.currentPlayerIndex === playerIndex;
  const boxW = position === 'human' ? canvasW - 60 : 240;
  const boxH = position === 'human' ? 140 : 110;

  // 座位背景
  ctx.fillStyle = isCurrent ? 'rgba(255,215,0,0.15)' : 'rgba(0,0,0,0.2)';
  roundRect(ctx, x, y, boxW, boxH, 12);
  ctx.fill();
  if (isCurrent) {
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, boxW, boxH, 12);
    ctx.stroke();
  }

  // 头像区
  const avatarX = position === 'opponent-right' ? x + boxW - 70 : x + 12;
  ctx.fillStyle = isCurrent ? '#ffd700' : '#666';
  ctx.beginPath();
  ctx.arc(avatarX + 20, y + 25, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(position === 'human' ? '你' : p.name.slice(-1), avatarX + 20, y + 30);

  // 名字
  const nameX = position === 'opponent-right' ? avatarX - 20 : avatarX + 50;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = position === 'opponent-right' ? 'right' : 'left';
  const roleLabel = position === 'opponent-left' ? '上家' : position === 'opponent-right' ? '下家' : '你';
  ctx.fillText(roleLabel, nameX, y + 22);

  // 地主标记
  if (p.isLandlord) {
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('👑 地主', nameX, y + 44);
  }

  // 剩余牌数
  ctx.fillStyle = '#aaa';
  ctx.font = '12px sans-serif';
  ctx.fillText(`${p.hand.length} 张`, nameX, p.isLandlord ? y + 62 : y + 44);

  // 对手的牌背
  if (position !== 'human') {
    const backsX = x + 20;
    const backsY = y + 55;
    const miniW = 28, miniH = 40;
    const count = Math.min(p.hand.length, 12);
    for (let i = 0; i < count; i++) {
      drawCardBack(ctx, backsX + i * 8, backsY, miniW, miniH);
    }
  }

  // 打出牌
  if (state.lastPlay && state.lastPlay.playerIndex === playerIndex) {
    const playX = position === 'opponent-right' ? x + 20 : x + boxW / 2 - 60;
    for (let i = 0; i < Math.min(state.lastPlay.cards.length, 5); i++) {
      drawCard(ctx, playX + i * 26, y + boxH - 110, state.lastPlay.cards[i], false, false);
    }
  }
}

function drawHand(
  ctx: CanvasRenderingContext2D, state: DouDiZhuState,
  humanIndex: number, selectedCards: Card[], hintCards: Card[],
  w: number, h: number
) {
  const hand = state.players[humanIndex].hand;
  const totalW = (hand.length - 1) * FAN_GAP + CARD_W;
  const startX = (w - totalW) / 2;
  const handY = h - 140;

  for (let i = 0; i < hand.length; i++) {
    const cx = startX + i * FAN_GAP;
    const selected = selectedCards.some(c => c.id === hand[i].id);
    const hinted = hintCards.some(c => c.id === hand[i].id) && !selected;
    drawCard(ctx, cx, handY, hand[i], selected, hinted);
  }
}

function drawPlayedArea(ctx: CanvasRenderingContext2D, state: DouDiZhuState, w: number, h: number) {
  if (!state.lastPlay) return;
  const cards = state.lastPlay.cards;
  const startX = w / 2 - Math.min(cards.length, 8) * 15;
  const cy = h / 2 - 30;

  const player = state.players[state.lastPlay.playerIndex];
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundRect(ctx, startX - 10, cy - 30, Math.min(cards.length, 8) * 30 + 20, CARD_H + 36, 8);
  ctx.fill();

  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${player.name} 出牌`, w / 2, cy - 8);

  for (let i = 0; i < Math.min(cards.length, 8); i++) {
    drawCard(ctx, startX + i * 30, cy, cards[i], false, false);
  }
}

function drawBottomCards(ctx: CanvasRenderingContext2D, state: DouDiZhuState, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundRect(ctx, x - 10, y - 5, 140, 115, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('底牌', x + 60, y + 12);
  for (let i = 0; i < state.bottomCards.length; i++) {
    drawCard(ctx, x + i * 40, y + 20, state.bottomCards[i], false, false);
  }
}

function drawBidding(ctx: CanvasRenderingContext2D, w: number, h: number, state: DouDiZhuState) {
  const player = state.players[state.bidPlayerIndex];
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd700';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('叫 地 主', w / 2, h / 2 - 40);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText(`${player.name} 正在叫分`, w / 2, h / 2 + 10);
}
