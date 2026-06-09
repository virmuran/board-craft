/**
 * 斗地主 AI — 牌力评估 + 出牌策略
 *
 * 策略要点：
 * - 叫地主：综合评分（炸弹+王+2+A+顺子潜力+牌型数量）
 * - 主动出牌：顺子 > 飞机 > 连对 > 三带 > 对子 > 单张
 * - 压牌：最小代价压，考虑拆牌，角色感知
 * - 记牌：跟踪已出高牌（A/2/王/炸弹）
 */

import type { Card, CardPattern, DouDiZhuState } from './types';
import { detectPattern, findAllPatterns, comparePatterns } from './engine';

// ═══════════ 记牌系统 ═══════════

/** 剩余高牌信息 */
export interface CardMemory {
  /** 每个 rank 剩余张数（3-17） */
  remaining: Map<number, number>;
  /** 总牌数 */
  totalDealt: number;
}

/** 创建记牌器 */
export function createCardMemory(state: DouDiZhuState): CardMemory {
  const remaining = new Map<number, number>();
  // 初始化所有 rank 为 4 张（大小王各1）
  for (let r = 3; r <= 15; r++) remaining.set(r, 4);
  remaining.set(16, 1); // 小王
  remaining.set(17, 1); // 大王

  // 排除所有玩家手牌中的牌
  for (const player of state.players) {
    for (const card of player.hand) {
      const cnt = remaining.get(card.rank) ?? 0;
      remaining.set(card.rank, Math.max(0, cnt - 1));
    }
  }

  return { remaining, totalDealt: 54 };
}

/** 获取某 rank 牌的剩余张数（包括自己的手牌） */
export function getRemaining(memory: CardMemory, rank: number): number {
  return memory.remaining.get(rank) ?? 0;
}

/** 记牌文本描述 */
export function memoryToString(memory: CardMemory): string {
  const parts: string[] = [];
  const keyRanks = [17, 16, 15, 14]; // 大王, 小王, 2, A
  const labels: Record<number, string> = { 17: '大王', 16: '小王', 15: '2', 14: 'A' };
  for (const r of keyRanks) {
    const rem = getRemaining(memory, r);
    if (rem > 0) parts.push(`${labels[r]}×${rem}`);
  }
  return parts.join(' ') || '无高牌';
}

// ═══════════ 牌力评估 ═══════════

/** 评估手牌强度（改进版） */
export function evaluateHand(hand: Card[], memory?: CardMemory): number {
  const counts = new Map<number, number>();
  for (const c of hand) {
    counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  }

  let score = 0;

  // 1. 王
  const hasSJoker = counts.has(16);
  const hasBJoker = counts.has(17);
  if (hasSJoker && hasBJoker) score += 8;    // 王炸
  else if (hasBJoker) score += 5;
  else if (hasSJoker) score += 3;

  // 2. 2
  const twos = counts.get(15) || 0;
  score += twos * 2.5;

  // 3. A
  const aces = counts.get(14) || 0;
  score += aces * 1.5;

  // 4. 炸弹
  let bombCount = 0;
  for (const [r, c] of counts) {
    if (c === 4) {
      bombCount++;
      // 炸弹额外加分：越大越值钱
      score += 5 + Math.max(0, (r - 10) * 0.5);
    }
  }

  // 5. 顺子潜力：数手牌里连续的点数段
  const sortedRanks = [...counts.keys()].filter(r => r <= 14).sort((a, b) => a - b);
  let consecutive = 1;
  for (let i = 1; i < sortedRanks.length; i++) {
    if (sortedRanks[i] - sortedRanks[i - 1] === 1) {
      consecutive++;
    } else if (consecutive >= 3) {
      score += consecutive * 0.8; // 顺子越长，加分越多
      consecutive = 1;
    } else {
      consecutive = 1;
    }
  }
  if (consecutive >= 3) score += consecutive * 0.8;

  // 6. 总手牌数惩罚（手牌多说明牌不整，分数降低）
  const handSize = hand.length;
  if (handSize > 10) score -= (handSize - 10) * 0.3;

  // 7. 高牌剩余记牌加权
  if (memory) {
    // 外面2/A不多了说明自己的2/A更有价值
    const remainingA = getRemaining(memory, 14);
    const remaining2 = getRemaining(memory, 15);
    if (remainingA <= 2) score += aces * 1;
    if (remaining2 <= 2) score += twos * 1;
  }

  return Math.round(score * 10) / 10;
}

/** AI 叫地主 */
export function aiBid(state: DouDiZhuState, playerIndex: number): number {
  const hand = state.players[playerIndex].hand;
  const memory = createCardMemory(state);
  const strength = evaluateHand(hand, memory);

  // 最后一家没人叫，兜底
  if (playerIndex === 2 && state.bidScores.every(s => s === 0)) {
    // 看看牌实在太差才不叫
    if (strength < 2) return 0;
    return 1;
  }

  const currentMax = Math.max(...state.bidScores, 0);

  // 评分阈值
  if (strength >= 10 && currentMax < 3) return 3; // 明牌
  if (strength >= 7 && currentMax < 2) return 2;
  if (strength >= 4 && currentMax < 1) return 1;
  return 0;
}

// ═══════════ 出牌策略 ═══════════

/** 牌 rank 的权重（越小越容易出） */
function rankValue(rank: number): number {
  // 3=1, ..., 13=11, A=12, 2=13, 小王=14, 大王=15
  if (rank <= 15) return rank - 2;
  if (rank === 16) return 14;
  return 15;
}

/** AI 出牌 */
export function aiPlay(state: DouDiZhuState, playerIndex: number): Card[] | null {
  const hand = state.players[playerIndex].hand;
  const allPatterns = findAllPatterns(hand);
  const isLandlord = state.players[playerIndex].isLandlord;

  // 手牌很少时，尽量一次出完
  if (hand.length <= 6) {
    for (const { cards, pattern } of allPatterns) {
      if (cards.length === hand.length) return cards;
    }
  }

  // 自由出牌
  if (!state.lastPlay || state.passCount >= 2) {
    return aiFreePlay(hand, allPatterns, playerIndex, state, isLandlord);
  }

  // 必须压过上家
  return aiFollowPlay(hand, allPatterns, state, playerIndex, isLandlord);
}

// ═══════════ 自由出牌 ═══════════

/** 自由出牌：按优先级策略组织 */
function aiFreePlay(
  hand: Card[],
  allPatterns: { cards: Card[]; pattern: CardPattern }[],
  playerIndex: number,
  state: DouDiZhuState,
  isLandlord: boolean
): Card[] | null {
  // 如果是农民且手牌较多，先试探性出小牌（地主应对消耗）
  const handSize = hand.length;

  // 优先级1：顺子（清理小牌）
  const straights = allPatterns.filter(p => p.pattern.type === 'straight');
  if (straights.length > 0) {
    // 优先出最短的顺子
    const sorted = straights.sort((a, b) => {
      const lenA = (a.pattern as any).length || 0;
      const lenB = (b.pattern as any).length || 0;
      return lenA - lenB || (a.pattern as any).fromRank - (b.pattern as any).fromRank;
    });
    return sorted[0].cards;
  }

  // 优先级2：飞机（带或不带翅膀）
  const planes = allPatterns.filter(p =>
    ['plane', 'plane_singles', 'plane_pairs'].includes(p.pattern.type)
  );
  if (planes.length > 0) return planes[0].cards;

  // 优先级3：连对
  const straightPairs = allPatterns.filter(p => p.pattern.type === 'straight_pairs');
  if (straightPairs.length > 0) {
    const sorted = straightPairs.sort((a, b) => {
      const lenA = (a.pattern as any).length || 0;
      const lenB = (b.pattern as any).length || 0;
      return lenA - lenB;
    });
    return sorted[0].cards;
  }

  // 优先级4：三带（带一张或一对）
  const triples = allPatterns.filter(p =>
    p.pattern.type === 'triple_one' || p.pattern.type === 'triple_pair'
  );
  if (triples.length > 0) {
    // 优先出带单的（保留对子）
    const singles = triples.filter(p => p.pattern.type === 'triple_one');
    if (singles.length > 0) return singles[0].cards;
    return triples[0].cards;
  }

  // 优先级5：对子
  const pairs = allPatterns.filter(p => p.pattern.type === 'pair');
  if (pairs.length > 0) {
    // 出最小的对子
    const sorted = pairs.sort((a, b) => (a.pattern as any).rank - (b.pattern as any).rank);
    return sorted[0].cards;
  }

  // 优先级6：三条（不带）
  const triplePlain = allPatterns.filter(p => p.pattern.type === 'triple');
  if (triplePlain.length > 0) return triplePlain[0].cards;

  // 优先级7：四带二/四带两对
  const fours = allPatterns.filter(p => p.pattern.type === 'four_two' || p.pattern.type === 'four_two_pairs');
  if (fours.length > 0) return fours[0].cards;

  // 优先级8：单张（最小单张或关键单张）
  const singles = allPatterns.filter(p => p.pattern.type === 'single');
  if (singles.length > 0) {
    // 如果是农民且队友快出完，出大单传给队友
    const teammate = isLandlord ? -1 : getOtherFarmer(state, playerIndex);
    const teammateHandSize = teammate >= 0 ? state.players[teammate].hand.length : 99;

    // 队友手牌少时（快要走完），送大牌让队友接
    if (!isLandlord && teammateHandSize <= 4 && teammateHandSize > 0) {
      // 从中等牌中选出合适的让队友过
      const midSingles = singles.filter(p => {
        const r = (p.pattern as any).rank;
        return r >= 10 && r <= 14;
      });
      if (midSingles.length > 0) return midSingles[0].cards;
    }

    // 普通情况出最小单张
    const sorted = singles.sort((a, b) => (a.pattern as any).rank - (b.pattern as any).rank);
    return sorted[0].cards;
  }

  // 最后：随便出最小的
  if (allPatterns.length > 0) {
    const sorted = allPatterns.sort((a, b) => {
      const rankA = 'rank' in a.pattern ? (a.pattern as any).rank : 99;
      const rankB = 'rank' in b.pattern ? (b.pattern as any).rank : 99;
      return rankA - rankB;
    });
    return sorted[0].cards;
  }

  return null;
}

// ═══════════ 跟牌策略 ═══════════

function aiFollowPlay(
  hand: Card[],
  allPatterns: { cards: Card[]; pattern: CardPattern }[],
  state: DouDiZhuState,
  playerIndex: number,
  isLandlord: boolean
): Card[] | null {
  const lastPattern = state.lastPlay!.pattern;

  // 如果是农民，上家是队友出的牌 → 过
  if (!isLandlord && state.lastPlay && !state.players[state.lastPlay.playerIndex].isLandlord) {
    return null;
  }

  // 如果是地主，队友（另一个农民）出的牌不要压队友
  if (isLandlord && !state.players[state.lastPlay!.playerIndex].isLandlord) {
    return null;
  }

  // 收集能压的合法出牌
  const candidates = allPatterns.filter(({ pattern }) =>
    comparePatterns(pattern, lastPattern) > 0
  );

  if (candidates.length === 0) return null;

  // 炸弹评估：非必要不炸
  const nonBombCandidates = candidates.filter(({ pattern }) =>
    pattern.type !== 'bomb' && pattern.type !== 'rocket'
  );

  // 如果能不用炸弹压住，优先用普通牌
  const viableCandidates = nonBombCandidates.length > 0 ? nonBombCandidates : candidates;

  // 手牌数量少时（快要赢了），不计代价压住
  const handSize = hand.length;
  const shouldFight = handSize <= 4;

  // 选择方案
  let bestChoice: { cards: Card[]; pattern: CardPattern } | null = null;
  let bestScore = Infinity;

  for (const cand of viableCandidates) {
    // 计算代价分数（越低越好）
    let score = 0;

    if (cand.pattern.type === 'single') {
      const r = (cand.pattern as any).rank;
      score = rankValue(r);
    } else if (cand.pattern.type === 'pair') {
      const r = (cand.pattern as any).rank;
      score = rankValue(r) * 1.2;
    } else if (cand.pattern.type === 'triple' || cand.pattern.type === 'triple_one' || cand.pattern.type === 'triple_pair') {
      const r = (cand.pattern as any).rank;
      score = rankValue(r) * 1.5 + 3;
    } else if (['straight', 'straight_pairs', 'plane', 'plane_singles', 'plane_pairs'].includes(cand.pattern.type)) {
      const from = (cand.pattern as any).fromRank || 0;
      const len = (cand.pattern as any).count || (cand.pattern as any).length || 3;
      score = rankValue(from) * 2 + len * 1.5;
    } else if (cand.pattern.type === 'four_two' || cand.pattern.type === 'four_two_pairs') {
      const r = (cand.pattern as any).rank;
      score = rankValue(r) * 2.5 + 5;
    } else if (cand.pattern.type === 'bomb') {
      const r = (cand.pattern as any).rank;
      // 炸弹代价较高，但手牌少时可接受
      score = shouldFight ? rankValue(r) * 2 + 3 : rankValue(r) * 2 + 20;
    } else if (cand.pattern.type === 'rocket') {
      score = shouldFight ? 15 : 50;
    }

    // 地主/农民策略微调
    if (isLandlord) {
      // 地主适当放小牌，节省实力
    } else {
      // 农民适当激进，不让地主轻松过牌
      if (handSize <= 8 && lastPattern !== null) {
        score *= 0.8;
      }
    }

    if (score < bestScore) {
      bestScore = score;
      bestChoice = cand;
    }
  }

  return bestChoice?.cards ?? null;
}

/** 获取另一个农民 */
function getOtherFarmer(state: DouDiZhuState, playerIndex: number): number {
  for (let i = 0; i < 3; i++) {
    if (i !== playerIndex && !state.players[i].isLandlord) return i;
  }
  return -1;
}
