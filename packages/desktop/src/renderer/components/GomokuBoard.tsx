import React, { useRef, useEffect, useCallback } from 'react';
import type { BoardCell, Position } from '@board-craft/core';

interface GomokuBoardProps {
  board: BoardCell[][];
  lastMove: Position | null;
  onCellClick: (row: number, col: number) => void;
  disabled: boolean;
  size: number;
}

/** 棋盘配色 */
const COLORS = {
  board: '#DEB887',
  line: '#8B7355',
  star: '#5C3D2E',
  blackStone: '#1a1a1a',
  whiteStone: '#f0f0f0',
  blackStoneBorder: '#333',
  whiteStoneBorder: '#ccc',
  lastMark: '#e74c3c',
  hover: 'rgba(0,0,0,0.15)',
};

/** 棋盘边距、格距 */
const PADDING = 40;
const BOARD_SIZE_PX = 680;
const CELL_SIZE = (BOARD_SIZE_PX - PADDING * 2) / (15 - 1);
const STONE_RADIUS = CELL_SIZE * 0.42;

export const GomokuBoard: React.FC<GomokuBoardProps> = ({
  board,
  lastMove,
  onCellClick,
  disabled,
  size,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef<Position | null>(null);

  // 绘制棋盘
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

    // 背景
    ctx.fillStyle = COLORS.board;
    ctx.fillRect(0, 0, BOARD_SIZE_PX, BOARD_SIZE_PX);

    // 网格线
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;

    for (let i = 0; i < size; i++) {
      const pos = PADDING + i * CELL_SIZE;
      // 水平线
      ctx.beginPath();
      ctx.moveTo(PADDING, pos);
      ctx.lineTo(PADDING + (size - 1) * CELL_SIZE, pos);
      ctx.stroke();
      // 垂直线
      ctx.beginPath();
      ctx.moveTo(pos, PADDING);
      ctx.lineTo(pos, PADDING + (size - 1) * CELL_SIZE);
      ctx.stroke();
    }

    // 星位（天元和四个角星）
    const starPoints = size === 15 ? [
      [3, 3], [3, 7], [3, 11],
      [7, 3], [7, 7], [7, 11],
      [11, 3], [11, 7], [11, 11],
    ] : [[Math.floor(size / 2), Math.floor(size / 2)]];

    ctx.fillStyle = COLORS.star;
    for (const [r, c] of starPoints) {
      const x = PADDING + c * CELL_SIZE;
      const y = PADDING + r * CELL_SIZE;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 棋子
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c]) {
          drawStone(ctx, r, c, board[r][c]!);
        }
      }
    }

    // 最后一手标记
    if (lastMove) {
      const x = PADDING + lastMove.col * CELL_SIZE;
      const y = PADDING + lastMove.row * CELL_SIZE;
      ctx.strokeStyle = COLORS.lastMark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 悬停提示
    if (!disabled && hoverRef.current) {
      const { row, col } = hoverRef.current;
      if (board[row][col] === null) {
        const x = PADDING + col * CELL_SIZE;
        const y = PADDING + row * CELL_SIZE;
        ctx.fillStyle = COLORS.hover;
        ctx.beginPath();
        ctx.arc(x, y, STONE_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [board, lastMove, disabled, size]);

  function drawStone(ctx: CanvasRenderingContext2D, row: number, col: number, cell: NonNullable<BoardCell>) {
    const x = PADDING + col * CELL_SIZE;
    const y = PADDING + row * CELL_SIZE;
    const r = STONE_RADIUS;

    // 阴影
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    // 主体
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
      ? 'rgba(255,255,255,0.15)'
      : 'rgba(255,255,255,0.6)';
    ctx.fill();
  }

  // 重绘
  useEffect(() => {
    draw();
  }, [draw]);

  // 鼠标交互
  const getCellFromMouse = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Position | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const col = Math.round((x - PADDING) / CELL_SIZE);
    const row = Math.round((y - PADDING) / CELL_SIZE);

    if (row < 0 || row >= size || col < 0 || col >= size) return null;

    // 检查是否在交叉点附近（允许一点误差）
    const cx = PADDING + col * CELL_SIZE;
    const cy = PADDING + row * CELL_SIZE;
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);

    if (dist > CELL_SIZE * 0.45) return null;

    return { row, col };
  }, [size]);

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
