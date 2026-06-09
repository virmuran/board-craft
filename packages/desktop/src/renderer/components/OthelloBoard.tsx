import React, { useRef, useEffect, useCallback } from 'react';
import type { Position } from '@board-craft/core';
import type { OthelloCell } from '@board-craft/core';

interface OthelloBoardProps {
  board: OthelloCell[][];
  lastMove: Position | null;
  flippedPositions: Position[];
  validMoves: Position[];
  onCellClick: (row: number, col: number) => void;
  disabled: boolean;
  flipped?: boolean;
}

/** 黑白棋配色 */
const COLORS = {
  board: '#2d7d46',
  boardBorder: '#1a5c30',
  cellLine: '#246e3a',
  blackStone: '#1a1a1a',
  whiteStone: '#f0f0f0',
  blackStoneBorder: '#333',
  whiteStoneBorder: '#ccc',
  lastMark: '#e74c3c',
  flippedMark: '#f39c12',
  validMove: 'rgba(255,255,255,0.35)',
  hover: 'rgba(255,255,255,0.25)',
};

const BOARD_SIZE = 8;
const BOARD_SIZE_PX = 520;
const PADDING = 20;
const CELL_SIZE = (BOARD_SIZE_PX - PADDING * 2) / BOARD_SIZE;
const STONE_RADIUS = CELL_SIZE * 0.40;

function toVisual(row: number, col: number, flipped: boolean): { vr: number; vc: number } {
  if (flipped) return { vr: BOARD_SIZE - 1 - row, vc: BOARD_SIZE - 1 - col };
  return { vr: row, vc: col };
}

export const OthelloBoard: React.FC<OthelloBoardProps> = ({
  board,
  lastMove,
  flippedPositions,
  validMoves,
  onCellClick,
  disabled,
  flipped = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef<Position | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = BOARD_SIZE_PX * dpr;
    canvas.height = BOARD_SIZE_PX * dpr;
    canvas.style.width = `${BOARD_SIZE_PX}px`;
    canvas.style.height = `${BOARD_SIZE_PX}px`;
    ctx.scale(dpr, dpr);

    // 棋盘背景
    ctx.fillStyle = COLORS.board;
    ctx.fillRect(0, 0, BOARD_SIZE_PX, BOARD_SIZE_PX);

    // 外边框
    ctx.strokeStyle = COLORS.boardBorder;
    ctx.lineWidth = 3;
    ctx.strokeRect(PADDING - 1, PADDING - 1, CELL_SIZE * BOARD_SIZE + 2, CELL_SIZE * BOARD_SIZE + 2);

    // 网格线
    ctx.strokeStyle = COLORS.cellLine;
    ctx.lineWidth = 1;
    for (let i = 0; i <= BOARD_SIZE; i++) {
      const pos = PADDING + i * CELL_SIZE;
      ctx.beginPath();
      ctx.moveTo(PADDING, pos);
      ctx.lineTo(PADDING + BOARD_SIZE * CELL_SIZE, pos);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pos, PADDING);
      ctx.lineTo(pos, PADDING + BOARD_SIZE * CELL_SIZE);
      ctx.stroke();
    }

    // 星位（四个角内侧点）
    ctx.fillStyle = COLORS.boardBorder;
    const starPoints = [[2, 2], [2, 6], [6, 2], [6, 6]];
    for (const [r, c] of starPoints) {
      const { vr, vc } = toVisual(r, c, flipped);
      const x = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
      const y = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 合法走法提示
    if (!disabled) {
      for (const pos of validMoves) {
        const { vr, vc } = toVisual(pos.row, pos.col, flipped);
        const x = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
        const y = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
        ctx.fillStyle = COLORS.validMove;
        ctx.beginPath();
        ctx.arc(x, y, STONE_RADIUS * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 棋子
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c]) {
          drawStone(ctx, r, c, board[r][c]!, flipped);
        }
      }
    }

    // 被翻棋子标记
    for (const pos of flippedPositions) {
      const { vr, vc } = toVisual(pos.row, pos.col, flipped);
      const x = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
      const y = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
      ctx.strokeStyle = COLORS.flippedMark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, STONE_RADIUS * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 最后一手标记
    if (lastMove) {
      const { vr, vc } = toVisual(lastMove.row, lastMove.col, flipped);
      const x = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
      const y = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
      ctx.strokeStyle = COLORS.lastMark;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, STONE_RADIUS * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 悬停提示
    if (!disabled && hoverRef.current) {
      const { row, col } = hoverRef.current;
      if (board[row][col] === null && validMoves.some(p => p.row === row && p.col === col)) {
        const { vr, vc } = toVisual(row, col, flipped);
        const x = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
        const y = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
        ctx.fillStyle = COLORS.hover;
        ctx.beginPath();
        ctx.arc(x, y, STONE_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [board, lastMove, flippedPositions, validMoves, disabled, flipped]);

  function drawStone(ctx: CanvasRenderingContext2D, row: number, col: number, cell: NonNullable<OthelloCell>, isFlipped: boolean) {
    const { vr, vc } = toVisual(row, col, isFlipped);
    const x = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
    const y = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
    const r = STONE_RADIUS;

    // 阴影
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    // 渐变
    const gradient = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.05, x, y, r);
    if (cell === 'black') {
      gradient.addColorStop(0, '#555');
      gradient.addColorStop(1, '#000');
    } else {
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(1, '#ccc');
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    // 高光
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = cell === 'black'
      ? 'rgba(255,255,255,0.12)'
      : 'rgba(255,255,255,0.5)';
    ctx.fill();
  }

  useEffect(() => {
    draw();
  }, [draw]);

  const getCellFromMouse = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Position | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const vc = Math.floor((x - PADDING) / CELL_SIZE);
    const vr = Math.floor((y - PADDING) / CELL_SIZE);

    if (vr < 0 || vr >= BOARD_SIZE || vc < 0 || vc >= BOARD_SIZE) return null;

    // 从视觉坐标映射回棋盘坐标
    const row = flipped ? BOARD_SIZE - 1 - vr : vr;
    const col = flipped ? BOARD_SIZE - 1 - vc : vc;

    // 检查是否在格子内
    const cellX = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
    const cellY = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
    const dist = Math.sqrt((x - cellX) ** 2 + (y - cellY) ** 2);
    if (dist > CELL_SIZE * 0.48) return null;

    return { row, col };
  }, [flipped]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getCellFromMouse(e);
    hoverRef.current = pos;
    draw();
  }, [getCellFromMouse, draw]);

  const handleMouseLeave = useCallback(() => {
    hoverRef.current = null;
    draw();
  }, [draw]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const pos = getCellFromMouse(e);
    if (pos) {
      onCellClick(pos.row, pos.col);
    }
  }, [disabled, getCellFromMouse, onCellClick]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        cursor: disabled ? 'default' : 'pointer',
        borderRadius: '8px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
    />
  );
};
