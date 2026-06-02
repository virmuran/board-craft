/**
 * 斗地主 — 牌型识别引擎
 *
 * 负责：
 * 1. 创建/洗牌/发牌
 * 2. 从选中的牌中识别牌型
 * 3. 比较两副牌的牌型大小
 */

import type { Card, CardPattern } from './types';

const SUITS: Card['suit'][] = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANK_NAMES: Record<number, string> = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: 'S', 17: 'B',
};

/** 创建一副 54 张牌 */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 3; rank <= 15; rank++) {
      deck.push({ suit, rank, id: `${suit[0].toUpperCase()}${rank}` });
    }
  }
  deck.push({ suit: 'joker', rank: 16, id: 'JK1' }); // 小王
  deck.push({ suit: 'joker', rank: 17, id: 'JK2' }); // 大王
  return deck;
}

/** Fisher-Yates 洗牌 */
export function shuffleDeck(deck: Card[]): Card[] {
  const d = [...deck];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

/** 发牌：每人 17 张，留 3 张底牌 */
export function deal(deck: Card[]): { hands: Card[][]; bottom: Card[] } {
  const hands: Card[][] = [[], [], []];
  for (let i = 0; i < 51; i++) {
    hands[i % 3].push(deck[i]);
  }
  // 每手牌排序
  for (const h of hands) {
    h.sort((a, b) => b.rank - a.rank);
  }
  return { hands, bottom: deck.slice(51) };
}

/** 获取卡牌展示名 */
export function cardName(c: Card): string {
  return RANK_NAMES[c.rank] ?? '?';
}

/** 卡牌比较（排序用） */
export function compareCards(a: Card, b: Card): number {
  return b.rank - a.rank;
}

// ══════════════════════════════════════
// 牌型识别
// ══════════════════════════════════════

/** 统计每 rank 的张数 */
function rankCounts(cards: Card[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const c of cards) {
    map.set(c.rank, (map.get(c.rank) || 0) + 1);
  }
  return map;
}

/** 获取数量相同的 rank 列表 */
function ranksByCount(counts: Map<number, number>, n: number): number[] {
  return Array.from(counts.entries())
    .filter(([_, c]) => c === n)
    .map(([r]) => r)
    .sort((a, b) => a - b);
}

/** 检测是否连续（忽略 2 和王） */
function isConsecutive(ranks: number[], minLen: number, maxRank: number = 14): boolean {
  if (ranks.length < minLen) return false;
  for (const r of ranks) {
    if (r > maxRank) return false;
  }
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] - ranks[i - 1] !== 1) return false;
  }
  return true;
}

/**
 * 从一组牌中识别牌型
 * 返回 null 表示非法牌型
 */
export function detectPattern(cards: Card[]): CardPattern | null {
  const n = cards.length;
  if (n === 0) return null;

  const counts = rankCounts(cards);
  const ranks = Array.from(counts.keys()).sort((a, b) => a - b);

  // 火箭（王炸）
  if (n === 2 && counts.get(16) === 1 && counts.get(17) === 1) {
    return { type: 'rocket' };
  }

  const ones = ranksByCount(counts, 1);
  const twos = ranksByCount(counts, 2);
  const threes = ranksByCount(counts, 3);
  const fours = ranksByCount(counts, 4);

  // 炸弹
  if (n === 4 && fours.length === 1) {
    return { type: 'bomb', rank: fours[0] };
  }

  // 单张
  if (n === 1) {
    return { type: 'single', rank: ranks[0] };
  }

  // 对子
  if (n === 2 && twos.length === 1) {
    return { type: 'pair', rank: twos[0] };
  }

  // 三不带
  if (n === 3 && threes.length === 1 && ones.length === 0) {
    return { type: 'triple', rank: threes[0] };
  }

  // 三带一
  if (n === 4 && threes.length === 1 && ones.length === 1) {
    return { type: 'triple_one', rank: threes[0], kicker: ones[0] };
  }

  // 三带二
  if (n === 5 && threes.length === 1 && twos.length === 1) {
    return { type: 'triple_pair', rank: threes[0], kicker: twos[0] };
  }

  // 四带二（单）
  if (n === 6 && fours.length === 1 && ones.length === 2) {
    return { type: 'four_two', rank: fours[0], kickers: ones };
  }

  // 四带二（对）
  if (n === 8 && fours.length === 1 && twos.length === 2) {
    return { type: 'four_two_pairs', rank: fours[0], kickers: twos };
  }

  // 顺子（5+ 连续单张，最大到 A）
  if (n >= 5 && ones.length === n && twos.length === 0 && threes.length === 0 && fours.length === 0) {
    if (isConsecutive(ones, 5, 14)) {
      return { type: 'straight', fromRank: ones[0], length: n };
    }
  }

  // 连对（3+ 连续对子，最大到 A）
  if (n >= 6 && n % 2 === 0 && twos.length === n / 2 && ones.length === 0 && threes.length === 0) {
    if (isConsecutive(twos, 3, 14)) {
      return { type: 'straight_pairs', fromRank: twos[0], length: n / 2 };
    }
  }

  // 飞机（不带）— 2+ 连续三张
  if (n >= 6 && n % 3 === 0 && threes.length === n / 3 && ones.length === 0) {
    if (isConsecutive(threes, 2, 14)) {
      return { type: 'plane', fromRank: threes[0], count: n / 3 };
    }
  }

  // 飞机带单
  if (threes.length >= 2 && isConsecutive(threes, 2, 14)) {
    const planeCards = threes.length * 3;
    const kickerCards = n - planeCards;
    if (kickerCards === threes.length && ones.length + twos.length * 2 >= kickerCards) {
      // 简化：只要数量对就算
      return { type: 'plane_singles', fromRank: threes[0], count: threes.length, kickers: ones };
    }
  }

  // 飞机带对
  if (threes.length >= 2 && isConsecutive(threes, 2, 14)) {
    const planeCards = threes.length * 3;
    const kickerCards = n - planeCards;
    if (kickerCards === threes.length * 2 && twos.length >= threes.length) {
      return { type: 'plane_pairs', fromRank: threes[0], count: threes.length, kickers: twos };
    }
  }

  return null;
}

/**
 * 比较两个牌型大小
 * 返回 >0 表示 a > b, 0 表示相等, <0 表示 a < b
 */
export function comparePatterns(a: CardPattern, b: CardPattern): number {
  // 火箭最大
  if (a.type === 'rocket') return 1;
  if (b.type === 'rocket') return -1;

  // 炸弹大于非炸弹
  if (a.type === 'bomb' && b.type !== 'bomb') return 1;
  if (b.type === 'bomb' && a.type !== 'bomb') return -1;

  // 同类型比较
  if (a.type !== b.type) return 0; // 不同类型不能比较

  // 同类型比 rank
  const ar = 'rank' in a ? (a as any).rank : (a as any).fromRank;
  const br = 'rank' in b ? (b as any).rank : (b as any).fromRank;

  if (ar !== br) return ar - br;

  // rank 相同比长度
  if ('length' in a && 'length' in b) {
    return (a as any).length - (b as any).length;
  }

  return 0;
}

/**
 * 判断 a 能否压过 b
 */
export function canBeat(a: CardPattern | null, b: CardPattern): boolean {
  if (!a) return true; // 自由出牌
  return comparePatterns(a, b) > 0;
}

/**
 * 从手牌中找出所有可以出的牌型
 */
export function findAllPatterns(hand: Card[]): { cards: Card[]; pattern: CardPattern }[] {
  const results: { cards: Card[]; pattern: CardPattern }[] = [];
  const seen = new Set<string>();

  // 遍历所有子集太慢，用启发式方法：
  // 单张、对子、三张、炸弹
  const counts = rankCounts(hand);

  for (const [rank, count] of counts) {
    const cards = hand.filter(c => c.rank === rank);

    if (count >= 1) add(cards.slice(0, 1));
    if (count >= 2) add(cards.slice(0, 2));
    if (count >= 3) add(cards.slice(0, 3));
    if (count === 4) add(cards.slice(0, 4));
  }

  // 火箭
  if (counts.get(16) === 1 && counts.get(17) === 1) {
    const jokers = hand.filter(c => c.rank >= 16);
    add(jokers);
  }

  // 三带一、三带二
  for (const [rank, count] of counts) {
    if (count >= 3) {
      const triple = hand.filter(c => c.rank === rank).slice(0, 3);
      for (const [r2, c2] of counts) {
        if (r2 === rank) continue;
        if (c2 >= 1) {
          const kickers = hand.filter(c => c.rank === r2).slice(0, 1);
          add([...triple, ...kickers]);
        }
        if (c2 >= 2) {
          const kickers = hand.filter(c => c.rank === r2).slice(0, 2);
          add([...triple, ...kickers]);
        }
      }
    }
  }

  // 顺子
  const ones = ranksByCount(counts, 1);
  for (let i = 0; i < ones.length; i++) {
    if (ones[i] > 14) continue;
    for (let len = 5; len <= ones.length - i; len++) {
      if (ones[i + len - 1] > 14) break;
      if (isConsecutive(ones.slice(i, i + len), len, 14)) {
        const cards = ones.slice(i, i + len).flatMap(r => hand.filter(c => c.rank === r).slice(0, 1));
        add(cards);
      } else break;
    }
  }

  function add(cards: Card[]) {
    const pattern = detectPattern(cards);
    if (!pattern) return;
    const key = cards.map(c => c.id).sort().join(',');
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ cards, pattern });
  }

  return results;
}
