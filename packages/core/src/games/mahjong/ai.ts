/**
 * 麻将 — AI 决策
 *
 * 借鉴 fwhappy/mahjong 的权重评估 + 关联牌分析 + 孤张检测策略
 */

import type { Tile, TileType, Meld, ActionType, MahjongPlayer, ActionOption } from './types';
import { TILE_TYPES } from './types';
import {
  isWinningHand, canSelfDrawWin, canWin, canPung, canKong, canChow,
  canConcealedKong, canAddedKong, isTenpai, isNumberTile,
} from './engine';

type TileCount = Record<string, number>;

function countTiles(hand: Tile[]): TileCount {
  const cnt: TileCount = {};
  for (const t of hand) cnt[t.type] = (cnt[t.type] || 0) + 1;
  return cnt;
}

// ═══════════ 权重系统 ═══════════

/** 判断牌面是否为字牌（风牌+箭牌） */
function isHonor(type: TileType): boolean {
  return ['EW','SW','WW','NW','DZ','FC','BB'].includes(type);
}

/** 获取某张牌的「关联牌」（能和它组成搭子的所有牌型） */
function getRelationTiles(type: TileType): TileType[] {
  const result: TileType[] = [type]; // 自己和自己是关联
  if (isHonor(type)) return result;

  const n = parseInt(type.slice(1));
  const s = type[0];
  // 同花色相邻数字
  for (const d of [-2, -1, 1, 2]) {
    const nn = n + d;
    if (nn >= 1 && nn <= 9) result.push(`${s}${nn}` as TileType);
  }
  return result;
}

/**
 * 计算每张手牌的权重（越低越没用，应该优先打出）
 * 
 * 权重考量：
 * - 孤立牌（无关联牌在手牌中）权重极低
 * - 对子中的一张权重较高
 * - 能组成顺子的牌权重更高
 * - 接近成组的牌权重高
 */
export function getCardWeights(hand: Tile[], melds: Meld[]): Map<string, number> {
  const weights = new Map<string, number>();
  const cnt = countTiles(hand);
  const handTypes = new Set(hand.map(t => t.type));

  for (const tile of hand) {
    const key = `${tile.id}`;
    let weight = 0;

    // 1. 基础权重：同牌数量
    const c = cnt[tile.type] || 0;
    if (c >= 3) weight += 30;       // 已成刻子，很重要
    else if (c === 2) weight += 15; // 对子
    else weight += 2;               // 单张

    // 2. 关联牌在手牌中的数量
    if (isNumberTile(tile.type)) {
      const relations = getRelationTiles(tile.type);
      for (const r of relations) {
        if (r === tile.type) continue;
        if (handTypes.has(r)) weight += 5; // 有关联牌，说明有搭子潜力
      }
    }

    // 3. 孤张惩罚
    const hasRelated = isNumberTile(tile.type) && getRelationTiles(tile.type)
      .filter(r => r !== tile.type)
      .some(r => handTypes.has(r));
    if (!hasRelated && cnt[tile.type] === 1 && isNumberTile(tile.type)) {
      weight -= 20; // 数字孤张，很没用
    }
    if (isHonor(tile.type) && cnt[tile.type] === 1) {
      weight -= 15; // 字牌孤张
    }

    // 4. 对子中的牌稍微降低（避免拆对）
    if (c === 2) weight += 8;

    weights.set(key, weight);
  }

  return weights;
}

/**
 * 计算向听数（改进版，准确度更高）
 */
function calcShanten(hand: Tile[]): number {
  if (hand.length === 0) return 8;
  const types = hand.map(t => t.type);
  return calcShantenFromTypes(types);
}

function calcShantenFromTypes(types: TileType[]): number {
  if (types.length % 3 !== 1 && types.length % 3 !== 2) return 8;
  const needPair = types.length % 3 === 2;

  let minShanten = 8;
  const cnt: TileCount = {};
  for (const t of types) cnt[t] = (cnt[t] || 0) + 1;

  // 尝试用每种牌做雀头
  if (needPair) {
    for (const [type, c] of Object.entries(cnt)) {
      if (c >= 2) {
        const remaining = [...types];
        // 移除2张做雀头
        let removed = 0;
        const filtered = remaining.filter(t => {
          if (t === type as TileType && removed < 2) { removed++; return false; }
          return true;
        });
        const s = calcMeldShanten(filtered, 0);
        minShanten = Math.min(minShanten, s);
      }
    }
    // 没有对子的情况（差一个对子）
    if (minShanten === 8) {
      const s = calcMeldShanten(types, 1); // 需要额外一个对子
      minShanten = Math.min(minShanten, s);
    }
  } else {
    minShanten = calcMeldShanten(types, 0);
  }

  return minShanten;
}

function calcMeldShanten(tiles: TileType[], pairPenalty: number): number {
  if (tiles.length === 0) return pairPenalty;
  if (tiles.length % 3 !== 0) return 8;

  // 尝试做刻子
  const cnt: TileCount = {};
  for (const t of tiles) cnt[t] = (cnt[t] || 0) + 1;

  let minSteps = 8;

  // 尝试用最多的牌做刻子
  for (const [type, c] of Object.entries(cnt)) {
    if (c >= 3) {
      const remaining = tiles.filter(t => t !== type as TileType);
      const s = calcMeldShanten(remaining, pairPenalty);
      minSteps = Math.min(minSteps, s);
      if (minSteps === 0) return 0;
    }
  }

  // 尝试做顺子
  const sorted = [...tiles].sort((a, b) => TILE_TYPES.indexOf(a) - TILE_TYPES.indexOf(b));
  for (let i = 0; i < sorted.length - 2; i++) {
    const a = sorted[i];
    if (!isNumberTile(a)) continue;
    const n = parseInt(a.slice(1));
    const s = a[0];
    if (n > 7) continue;
    const b = `${s}${n + 1}` as TileType;
    const c = `${s}${n + 2}` as TileType;

    const bi = sorted.indexOf(b);
    const ci = sorted.indexOf(c);
    if (bi > i && ci > bi) {
      const remaining = sorted.filter((_, idx) => idx !== i && idx !== bi && idx !== ci);
      const st = calcMeldShanten(remaining, pairPenalty);
      minSteps = Math.min(minSteps, st);
      if (minSteps === 0) return 0;
    }
  }

  // 无法形成面子，需要更多步骤
  return pairPenalty + Math.ceil(tiles.length / 3) * 2;
}

/**
 * 评估手牌质量（越高越好）
 */
function evaluateHand(hand: Tile[], melds: Meld[]): number {
  const shanten = calcShanten(hand);
  // 向听数越低越好
  let score = (8 - shanten) * 25;

  // 已亮面子加分
  score += melds.length * 20;

  // 对子和关联加分
  const cnt = countTiles(hand);
  const handTypes = new Set(hand.map(t => t.type));
  for (const tile of hand) {
    if ((cnt[tile.type] || 0) >= 2) score += 5;
    if (isNumberTile(tile.type)) {
      const rels = getRelationTiles(tile.type).filter(r => r !== tile.type);
      for (const r of rels) {
        if (handTypes.has(r)) score += 3;
      }
    }
  }

  return score;
}

// ═══════════ AI 决策 ═══════════

/**
 * AI 选择出牌
 * 听牌时出摸到的牌，不听牌时出权重最低的牌
 */
export function aiChooseDiscard(player: MahjongPlayer): Tile {
  if (player.hand.length === 0) throw new Error('No tiles in hand');

  // 听牌：出非关键牌
  if (isTenpai(player.hand)) {
    for (const tile of [...player.hand].reverse()) {
      const remaining = player.hand.filter(t => t.id !== tile.id);
      if (remaining.length % 3 === 1 && isTenpai(remaining)) {
        return tile;
      }
    }
  }

  // 权重策略：选权重最低的牌
  const weights = getCardWeights(player.hand, player.melds);
  let bestTile = player.hand[player.hand.length - 1];
  let lowestWeight = Infinity;

  for (const tile of player.hand) {
    const w = weights.get(`${tile.id}`) ?? 0;
    if (w < lowestWeight) {
      lowestWeight = w;
      bestTile = tile;
    }
  }

  return bestTile;
}

/**
 * AI 选择声明
 */
export function aiChooseClaim(
  player: MahjongPlayer,
  playerIdx: number,
  options: ActionOption[],
  discardedTile: Tile,
  _discardingPlayer: number
): { action: ActionType; chowTiles?: Tile[] } {
  const myOption = options.find(o => o.player === playerIdx);
  if (!myOption) return { action: 'pass' };

  const actions = myOption.actions;

  // 能胡就胡
  if (actions.includes('win')) return { action: 'win' };

  // 杠
  if (actions.includes('kong')) {
    const after = player.hand.filter(t => t.type !== discardedTile.type).slice(0, player.hand.length - 3);
    if (evaluateHand(after, player.melds) >= evaluateHand(player.hand, player.melds) - 5) {
      return { action: 'kong' };
    }
  }

  // 碰
  if (actions.includes('pung')) {
    const after = player.hand.filter(t => t.type !== discardedTile.type).slice(0, player.hand.length - 2);
    if (evaluateHand(after, player.melds) + 8 >= evaluateHand(player.hand, player.melds)) {
      return { action: 'pung' };
    }
  }

  // 吃
  if (actions.includes('chow')) {
    const chows = canChow(player.hand, discardedTile);
    if (chows.length > 0) {
      return { action: 'chow', chowTiles: chows[0] };
    }
  }

  return { action: 'pass' };
}

/** AI 自摸 */
export function aiSelfDrawDecision(hand: Tile[]): boolean {
  return canSelfDrawWin(hand);
}

/** AI 暗杠 */
export function aiConcealedKongDecision(hand: Tile[]): boolean {
  if (isTenpai(hand)) return false;
  return canConcealedKong(hand).length > 0;
}

/** AI 加杠 */
export function aiAddedKongDecision(hand: Tile[], melds: Meld[]): boolean {
  if (isTenpai(hand)) return false;
  return canAddedKong(hand, melds).length > 0;
}

// ═══════════ 提示系统 ═══════════

/**
 * 获取推荐出牌列表（用于 UI 提示按钮）
 * 返回按推荐度排序的牌列表（最推荐在最前面）
 */
export function getSuggestions(hand: Tile[]): Tile[] {
  if (hand.length <= 1) return [];

  const weights = getCardWeights(hand, []);
  // 按权重升序（权重最低的最该出）
  return [...hand].sort((a, b) => {
    return (weights.get(`${a.id}`) ?? 0) - (weights.get(`${b.id}`) ?? 0);
  });
}
