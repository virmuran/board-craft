/**
 * 斗地主 AI — 贪心 + 启发式策略
 */

import type { Card, CardPattern, DouDiZhuState } from './types';
import { detectPattern, findAllPatterns, comparePatterns } from './engine';

/** 评估手牌强度（用于叫地主） */
export function evaluateHand(hand: Card[]): number {
  let score = 0;
  const counts = new Map<number, number>();
  for (const c of hand) {
    counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  }

  // 王
  if (counts.get(16) && counts.get(17)) score += 6;
  else if (counts.get(17)) score += 4;
  else if (counts.get(16)) score += 3;

  // 2
  const twos = counts.get(15) || 0;
  score += twos * 2;

  // A
  score += (counts.get(14) || 0) * 1;

  // 炸弹
  for (const [_, c] of counts) {
    if (c === 4) score += 5;
  }

  return score;
}

/** AI 叫地主 */
export function aiBid(state: DouDiZhuState, playerIndex: number): number {
  const hand = state.players[playerIndex].hand;
  const strength = evaluateHand(hand);

  // 如果是最后一个叫的且没人叫，至少叫 1
  if (playerIndex === 2 && state.bidScores.every(s => s === 0)) {
    return 1;
  }

  const currentMax = Math.max(...state.bidScores, 0);
  if (strength >= 8 && currentMax < 3) return 3;
  if (strength >= 5 && currentMax < 2) return 2;
  if (strength >= 3 && currentMax < 1) return 1;
  return 0;
}

/** AI 出牌：返回要出的牌，null 表示过牌 */
export function aiPlay(state: DouDiZhuState, playerIndex: number): Card[] | null {
  const hand = state.players[playerIndex].hand;
  const allPatterns = findAllPatterns(hand);

  // 自由出牌
  if (!state.lastPlay || state.passCount >= 2) {
    return aiFreePlay(hand, allPatterns, playerIndex, state);
  }

  // 必须压过上家
  const lastPattern = state.lastPlay.pattern;

  // 如果上家是队友（同为农民），可以选择不过
  if (!state.players[playerIndex].isLandlord &&
      !state.players[state.lastPlay.playerIndex].isLandlord) {
    // 队友出的，优先过
    return null;
  }

  // 找最小能压过的牌
  let bestCards: Card[] | null = null;
  let bestRank = Infinity;

  for (const { cards, pattern } of allPatterns) {
    if (comparePatterns(pattern, lastPattern) > 0) {
      const rank = 'rank' in pattern ? (pattern as any).rank : (pattern as any).fromRank;
      // 炸弹保留到最后
      const isBomb = pattern.type === 'bomb' || pattern.type === 'rocket';
      const adjustedRank = isBomb ? rank + 100 : rank;

      if (adjustedRank < bestRank) {
        bestRank = adjustedRank;
        bestCards = cards;
      }
    }
  }

  return bestCards;
}

/** 自由出牌：选择最优策略 */
function aiFreePlay(
  hand: Card[],
  allPatterns: { cards: Card[]; pattern: CardPattern }[],
  playerIndex: number,
  state: DouDiZhuState
): Card[] | null {
  const handSize = hand.length;

  // 只剩少量牌时，尽量一次出完
  if (handSize <= 4) {
    // 尝试找能一次出完的
    for (const { cards, pattern } of allPatterns) {
      if (cards.length === handSize) return cards;
    }
  }

  // 优先出单张（最小的）
  const singles = allPatterns.filter(p => p.pattern.type === 'single' && (p.pattern as any).rank <= 14);
  if (singles.length > 0) {
    return singles[0].cards;
  }

  // 出对子
  const pairs = allPatterns.filter(p => p.pattern.type === 'pair');
  if (pairs.length > 0) return pairs[0].cards;

  // 出三带
  const triples = allPatterns.filter(p =>
    p.pattern.type === 'triple_one' || p.pattern.type === 'triple_pair'
  );
  if (triples.length > 0) return triples[0].cards;

  // 出顺子
  const straights = allPatterns.filter(p => p.pattern.type === 'straight');
  if (straights.length > 0) return straights[0].cards;

  // 最后随便出
  if (allPatterns.length > 0) return allPatterns[0].cards;

  return null;
}
