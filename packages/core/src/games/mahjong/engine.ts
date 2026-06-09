/**
 * 麻将 — 核心引擎
 *
 * 洗牌、发牌、摸牌、出牌、吃碰杠胡判定
 */

import type { Tile, TileType, Meld, MeldType, ActionOption, ActionType, MahjongPlayer, DiscardRecord } from './types';
import { TILE_TYPES, MahjongPhase } from './types';
import type { MahjongState, ActionRequest } from './types';

let _tileId = 0;
function nextId(): number { return ++_tileId; }

/** 创建一副麻将（136张） */
export function createDeck(): Tile[] {
  const tiles: Tile[] = [];
  for (const type of TILE_TYPES) {
    for (let i = 0; i < 4; i++) {
      tiles.push({ id: nextId(), type });
    }
  }
  return tiles;
}

/** Fisher-Yates 洗牌 */
export function shuffleDeck(deck: Tile[]): Tile[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 创建初始状态 */
export function createInitialState(): MahjongState {
  const deck = shuffleDeck(createDeck());
  const dealer = 0; // 人类默认庄家

  const players: MahjongPlayer[] = [
    { name: '你', hand: [], melds: [], discards: [], isTenpai: false, seatWind: 0 },
    { name: 'AI 南', hand: [], melds: [], discards: [], isTenpai: false, seatWind: 1 },
    { name: 'AI 西', hand: [], melds: [], discards: [], isTenpai: false, seatWind: 2 },
    { name: 'AI 北', hand: [], melds: [], discards: [], isTenpai: false, seatWind: 3 },
  ];

  // 发牌：每人13张，庄家14张
  for (let i = 0; i < 13; i++) {
    for (let p = 0; p < 4; p++) {
      players[p].hand.push(deck.shift()!);
    }
  }
  players[dealer].hand.push(deck.shift()!);

  // 庄家手牌排序
  sortHand(players[dealer].hand);

  return {
    phase: MahjongPhase.Discarding,
    players,
    wall: deck,
    currentPlayer: dealer,
    dealer,
    drawnTile: null,
    discardPool: [],
    actionRequest: null,
    winner: -1,
    winningHand: null,
    winningTile: null,
    round: 1,
  };
}

/** 按牌型排序手牌 */
export function sortHand(hand: Tile[]): void {
  const order: Record<string, number> = {};
  TILE_TYPES.forEach((t, i) => { order[t] = i; });
  hand.sort((a, b) => order[a.type] - order[b.type]);
}

// ═══════════ 吃碰杠胡判定 ═══════════

/** 牌面是否为数字牌（万/条/饼） */
export function isNumberTile(type: TileType): boolean {
  return /^[WTB]\d$/.test(type);
}

/** 获取牌的数值 */
function tileNum(type: TileType): number {
  return parseInt(type.slice(1));
}

/** 获取牌的花色 */
function tileSuit(type: TileType): string {
  return type[0];
}

/** 检查手牌是否形成 4面子+1雀头（标准胡牌形） */
export function isWinningHand(hand: Tile[]): boolean {
  if (hand.length % 3 !== 2) return false;
  return canFormMelds(hand.map(t => t.type));
}

function canFormMelds(tiles: TileType[]): boolean {
  if (tiles.length === 0) return true;
  if (tiles.length % 3 !== 0) return false;

  const sorted = [...tiles].sort((a, b) => {
    const oa = TILE_TYPES.indexOf(a);
    const ob = TILE_TYPES.indexOf(b);
    return oa - ob;
  });

  // 尝试用第一张牌组成刻子
  const first = sorted[0];
  const count = sorted.filter(t => t === first).length;

  if (count >= 3) {
    const remaining = [...sorted];
    // 去掉三张
    for (let i = 0; i < 3; i++) {
      const idx = remaining.indexOf(first);
      remaining.splice(idx, 1);
    }
    if (canFormMelds(remaining)) return true;
  }

  // 尝试用第一张牌组成顺子（仅限万/条/饼）
  if (isNumberTile(first)) {
    const n = tileNum(first);
    const s = tileSuit(first);
    if (n <= 7) {
      const n2 = `${s}${n + 1}` as TileType;
      const n3 = `${s}${n + 2}` as TileType;
      const i1 = sorted.indexOf(first);
      const i2 = sorted.indexOf(n2);
      const i3 = sorted.indexOf(n3);
      if (i1 >= 0 && i2 >= 0 && i3 >= 0) {
        const remaining = [...sorted];
        // 从大到小删避免索引错乱
        const indices = [i1, i2, i3].sort((a, b) => b - a);
        for (const idx of indices) remaining.splice(idx, 1);
        if (canFormMelds(remaining)) return true;
      }
    }
  }

  return false;
}

/** 给定手牌+一张牌，是否能胡 */
export function canWin(hand: Tile[], tile: Tile): boolean {
  const all = hand.map(t => t.type);
  all.push(tile.type);
  // 总牌数应为 3n+2
  if (all.length % 3 !== 2) return false;
  return isWinningHandByTypes(all);
}

function isWinningHandByTypes(types: TileType[]): boolean {
  if (types.length % 3 !== 2) return false;
  // 尝试每种牌做雀头
  const sorted = [...types].sort((a, b) => TILE_TYPES.indexOf(a) - TILE_TYPES.indexOf(b));

  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i] === sorted[i + 1]) {
      const remaining = [...sorted];
      remaining.splice(i, 2);
      if (canFormMelds(remaining)) return true;
      // 跳过重复的相同牌
      while (i < sorted.length - 2 && sorted[i + 1] === sorted[i]) i++;
    }
  }
  return false;
}

/** 判断手牌是否听牌（差一张就胡） */
export function isTenpai(hand: Tile[]): boolean {
  // 手牌13张，尝试加每种牌看是否能胡
  for (const type of TILE_TYPES) {
    const testTypes = hand.map(t => t.type);
    testTypes.push(type);
    if (isWinningHandByTypes(testTypes)) return true;
  }
  return false;
}

/** 碰：手牌中是否有 2+ 张同牌 */
export function canPung(hand: Tile[], claimed: Tile): boolean {
  return hand.filter(t => t.type === claimed.type).length >= 2;
}

/** 杠：手牌中是否有 3+ 张同牌 */
export function canKong(hand: Tile[], claimed: Tile): boolean {
  return hand.filter(t => t.type === claimed.type).length >= 3;
}

/** 吃：手牌+claimed 能否组成顺子 */
export function canChow(hand: Tile[], claimed: Tile): Tile[][] {
  if (!isNumberTile(claimed.type)) return [];
  const n = tileNum(claimed.type);
  const s = tileSuit(claimed.type);
  const options: Tile[][] = [];

  // 三种可能：A,A+1,A+2 中 claimed 在位置 0/1/2
  const patterns = [
    [n - 2, n - 1], // claimed 是最大的
    [n - 1, n + 1], // claimed 在中间
    [n + 1, n + 2], // claimed 是最小的
  ];

  for (const [a, b] of patterns) {
    if (a < 1 || b > 9) continue;
    const ta = `${s}${a}` as TileType;
    const tb = `${s}${b}` as TileType;
    if (hand.some(t => t.type === ta) && hand.some(t => t.type === tb)) {
      options.push([
        hand.find(t => t.type === ta)!,
        claimed,
        hand.find(t => t.type === tb)!,
      ]);
    }
  }
  return options;
}

/** 暗杠：手牌中是否有4张相同 */
export function canConcealedKong(hand: Tile[]): Tile[] {
  const result: Tile[] = [];
  for (const type of TILE_TYPES) {
    const tiles = hand.filter(t => t.type === type);
    if (tiles.length === 4) result.push(tiles[0]);
  }
  return result;
}

/** 加杠：已有碰的牌，手牌里还有一张 */
export function canAddedKong(hand: Tile[], melds: Meld[]): { meldIdx: number; tile: Tile }[] {
  const result: { meldIdx: number; tile: Tile }[] = [];
  for (let i = 0; i < melds.length; i++) {
    const m = melds[i];
    if (m.type === 'pung') {
      const match = hand.find(t => t.type === m.tiles[0].type);
      if (match) result.push({ meldIdx: i, tile: match });
    }
  }
  return result;
}

// ═══════════ 操作收集 ═══════════

/** 有人出牌后，收集所有玩家的可声明操作 */
export function getClaimOptions(state: MahjongState, discardingPlayer: number, tile: Tile): ActionOption[] {
  const options: ActionOption[] = [];

  for (let p = 0; p < 4; p++) {
    if (p === discardingPlayer) continue;
    const player = state.players[p];
    const actions: ActionType[] = [];

    if (canWin(player.hand, tile)) actions.push('win');
    if (canKong(player.hand, tile)) actions.push('kong');
    if (canPung(player.hand, tile)) actions.push('pung');

    // 吃只能从下家（左手边）
    if ((p - discardingPlayer + 4) % 4 === 1) {
      const chows = canChow(player.hand, tile);
      if (chows.length > 0) actions.push('chow');
    }

    if (actions.length > 0) {
      options.push({ player: p, actions });
    }
  }

  return options;
}

/** 判断自摸：当前玩家摸牌后是否能胡 */
export function canSelfDrawWin(hand: Tile[]): boolean {
  return isWinningHandByTypes(hand.map(t => t.type));
}

// ═══════════ 游戏操作 ═══════════

/** 从牌墙摸一张牌 */
export function drawTile(state: MahjongState): { tile: Tile; newWall: Tile[] } | null {
  if (state.wall.length === 0) return null;
  const tile = state.wall[0];
  return { tile, newWall: state.wall.slice(1) };
}

/** 应用声明（吃/碰/杠） */
export function applyClaim(
  state: MahjongState,
  player: number,
  action: ActionType,
  discardedTile: Tile,
  chowOption?: Tile[] // 吃的时候，指定组成顺子的三张牌（含弃牌）
): MahjongState {
  const newPlayers = state.players.map(p => ({
    ...p,
    hand: [...p.hand],
    melds: [...p.melds],
    discards: [...p.discards],
  }));
  const playerState = newPlayers[player];

  // 从手牌中移除参与面子的牌
  const removeFromHand = (types: TileType[]) => {
    const remaining = [...playerState.hand];
    for (const t of types) {
      const idx = remaining.findIndex(h => h.type === t);
      if (idx >= 0) remaining.splice(idx, 1);
    }
    playerState.hand = remaining;
  };

  let meld: Meld;

  if (action === 'chow' && chowOption) {
    // 移除手里的两张（弃牌那张不在手里）
    const inHand = chowOption.filter(t => t.id !== discardedTile.id);
    removeFromHand(inHand.map(t => t.type));
    meld = { type: 'chow', tiles: [inHand[0], discardedTile, inHand[1]], fromPlayer: state.currentPlayer };
    sortMeldTiles(meld);
    playerState.melds.push(meld);
  } else if (action === 'pung') {
    removeFromHand([discardedTile.type, discardedTile.type]);
    meld = {
      type: 'pung',
      tiles: [discardedTile, ...playerState.hand.filter(t => t.type === discardedTile.type).slice(0, 2)],
      fromPlayer: state.currentPlayer,
    };
    playerState.melds.push(meld);
  } else if (action === 'kong') {
    removeFromHand([discardedTile.type, discardedTile.type, discardedTile.type]);
    meld = {
      type: 'kong',
      tiles: [discardedTile, discardedTile, discardedTile, discardedTile],
      fromPlayer: state.currentPlayer,
    };
    playerState.melds.push(meld);
    // 杠后补摸一张
    const draw = drawFromWall(state);
    if (draw) {
      playerState.hand.push(draw);
      sortHand(playerState.hand);
    }
  } else if (action === 'win') {
    // 胡牌
    playerState.hand.push(discardedTile);
    sortHand(playerState.hand);
    return {
      ...state,
      phase: MahjongPhase.Finished,
      players: newPlayers,
      winner: player,
      winningHand: [...playerState.hand],
      winningTile: discardedTile,
      actionRequest: null,
    };
  }

  sortHand(playerState.hand);

  return {
    ...state,
    players: newPlayers,
    currentPlayer: player,
    phase: MahjongPhase.Discarding,
    actionRequest: null,
    drawnTile: null,
  };
}

/** 执行出牌 */
export function discardTile(state: MahjongState, tile: Tile): {
  newState: MahjongState;
  claimOptions: ActionOption[];
} {
  const newPlayers = state.players.map((p, i) => ({
    ...p,
    hand: i === state.currentPlayer
      ? p.hand.filter(t => t.id !== tile.id)
      : [...p.hand],
    discards: i === state.currentPlayer
      ? [...p.discards, tile]
      : [...p.discards],
  }));

  const newDiscardPool = [...state.discardPool, { player: state.currentPlayer, tile }];
  const claimOptions = getClaimOptions(
    { ...state, players: newPlayers, discardPool: newDiscardPool },
    state.currentPlayer,
    tile
  );

  return {
    newState: {
      ...state,
      players: newPlayers,
      discardPool: newDiscardPool,
      phase: MahjongPhase.WaitingClaim,
      drawnTile: null,
    },
    claimOptions,
  };
}

/** 执行摸牌 */
export function drawTileAndProceed(state: MahjongState): MahjongState | null {
  if (state.wall.length === 0) return null;

  const newWall = [...state.wall];
  const tile = newWall.shift()!;
  const newPlayers = state.players.map((p, i) => ({
    ...p,
    hand: i === state.currentPlayer ? [...p.hand, tile] : [...p.hand],
  }));

  sortHand(newPlayers[state.currentPlayer].hand);

  return {
    ...state,
    players: newPlayers,
    wall: newWall,
    phase: MahjongPhase.Discarding,
    drawnTile: tile,
    actionRequest: null,
  };
}

function drawFromWall(state: MahjongState): Tile | null {
  if (state.wall.length === 0) return null;
  return state.wall[0];
}

function sortMeldTiles(meld: Meld): void {
  const order: Record<string, number> = {};
  TILE_TYPES.forEach((t, i) => { order[t] = i; });
  meld.tiles.sort((a, b) => order[a.type] - order[b.type]);
}

// ═══════════ 辅助 ═══════════

/** 牌面中文名 */
export function tileName(type: TileType): string {
  if (type[0] === 'W') return type[1] + '万';
  if (type[0] === 'T') return type[1] + '条';
  if (type[0] === 'B') return type[1] + '饼';
  const winds: Record<string, string> = { EW: '东', SW: '南', WW: '西', NW: '北' };
  const dragons: Record<string, string> = { DZ: '中', FC: '发', BB: '白' };
  return winds[type] || dragons[type] || type;
}
