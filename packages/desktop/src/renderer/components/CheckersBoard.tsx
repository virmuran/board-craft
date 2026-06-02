import React, { useRef, useEffect, useCallback } from 'react';
import type { Position } from '@board-craft/core';
import type { CheckersCell } from '@board-craft/core';
import { CHECKERS_BOARD_SIZE } from '@board-craft/core';

interface CheckersBoardProps {
  board: CheckersCell[][];
  validMovesFrom: Position[];
  selectedPos: Position | null;
  disabled: boolean;
  onCellClick: (row: number, col: number) => void;
  flipped?: boolean;
}

const PADDING = 36;
const BOARD_PX = 680;
const CELL_SIZE = (BOARD_PX - PADDING * 2) / CHECKERS_BOARD_SIZE;
const PIECE_R = CELL_SIZE * 0.38;

const COLORS = {
  light: '#F0D9B5',
  dark: '#B58863',
  select: '#7FC97F',
  validDest: 'rgba(0, 200, 0, 0.3)',
  highlight: 'rgba(255, 255, 0, 0.4)',
  whitePiece: '#F8F8F8',
  blackPiece: '#2C2C2C',
  kingCrown: '#FFD700',
};

export const CheckersBoard: React.FC<CheckersBoardProps> = ({
  board,
  validMovesFrom,
  selectedPos,
  disabled,
  onCellClick,
  flipped = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isDarkCell = (r: number, c: number) => (r + c) % 2 === 1;

  // 棋盘坐标 → 视觉坐标
  const toVisual = (row: number, col: number) => {
    const maxIdx = CHECKERS_BOARD_SIZE - 1;
    return {
      vr: flipped ? maxIdx - row : row,
      vc: flipped ? maxIdx - col : col,
    };
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = BOARD_PX * dpr;
    canvas.height = BOARD_PX * dpr;
    canvas.style.width = `${BOARD_PX}px`;
    canvas.style.height = `${BOARD_PX}px`;
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = COLORS.light;
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

    // 格子
    for (let vr = 0; vr < CHECKERS_BOARD_SIZE; vr++) {
      for (let vc = 0; vc < CHECKERS_BOARD_SIZE; vc++) {
        const x = PADDING + vc * CELL_SIZE;
        const y = PADDING + vr * CELL_SIZE;

        ctx.fillStyle = isDarkCell(vr, vc) ? COLORS.dark : COLORS.light;
        ctx.fillRect(x - CELL_SIZE / 2, y - CELL_SIZE / 2, CELL_SIZE, CELL_SIZE);

        // 选中高亮
        if (selectedPos) {
          const sv = toVisual(selectedPos.row, selectedPos.col);
          if (sv.vr === vr && sv.vc === vc) {
            ctx.fillStyle = COLORS.select;
            ctx.fillRect(x - CELL_SIZE / 2, y - CELL_SIZE / 2, CELL_SIZE, CELL_SIZE);
          }
        }
      }
    }

    // 合法目标高亮
    for (const pos of validMovesFrom) {
      const { vr, vc } = toVisual(pos.row, pos.col);
      const x = PADDING + vc * CELL_SIZE;
      const y = PADDING + vr * CELL_SIZE;
      ctx.fillStyle = COLORS.validDest;
      ctx.beginPath();
      ctx.arc(x, y, PIECE_R * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 棋子
    for (let vr = 0; vr < CHECKERS_BOARD_SIZE; vr++) {
      for (let vc = 0; vc < CHECKERS_BOARD_SIZE; vc++) {
        const row = flipped ? CHECKERS_BOARD_SIZE - 1 - vr : vr;
        const col = flipped ? CHECKERS_BOARD_SIZE - 1 - vc : vc;
        const cell = board[row][col];
        if (!cell) continue;

        const x = PADDING + vc * CELL_SIZE;
        const y = PADDING + vr * CELL_SIZE;

        // 阴影
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 1;

        // 主体
        const gradient = ctx.createRadialGradient(
          x - PIECE_R * 0.25, y - PIECE_R * 0.25, PIECE_R * 0.05,
          x, y, PIECE_R
        );
        if (cell.player === 'black') {
          gradient.addColorStop(0, '#555');
          gradient.addColorStop(1, '#111');
        } else {
          gradient.addColorStop(0, '#FFF');
          gradient.addColorStop(1, '#CCC');
        }

        ctx.beginPath();
        ctx.arc(x, y, PIECE_R, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();

        // 边框
        ctx.restore();
        ctx.beginPath();
        ctx.arc(x, y, PIECE_R, 0, Math.PI * 2);
        ctx.strokeStyle = cell.player === 'black' ? '#000' : '#999';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 王冠标记
        if (cell.type === 'king') {
          ctx.fillStyle = COLORS.kingCrown;
          ctx.font = `${PIECE_R * 1.2}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('♛', x, y - 1);
        }
      }
    }
  }, [board, validMovesFrom, selectedPos, flipped]);

  useEffect(() => { draw(); }, [draw]);

  const getCellFromMouse = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Position | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const vc = Math.round((x - PADDING) / CELL_SIZE);
    const vr = Math.round((y - PADDING) / CELL_SIZE);

    if (vr < 0 || vr >= CHECKERS_BOARD_SIZE || vc < 0 || vc >= CHECKERS_BOARD_SIZE) return null;

    const cx = PADDING + vc * CELL_SIZE;
    const cy = PADDING + vr * CELL_SIZE;
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
    if (dist > CELL_SIZE * 0.45) return null;

    return {
      row: flipped ? CHECKERS_BOARD_SIZE - 1 - vr : vr,
      col: flipped ? CHECKERS_BOARD_SIZE - 1 - vc : vc,
    };
  }, [flipped]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const pos = getCellFromMouse(e);
    if (pos) onCellClick(pos.row, pos.col);
  }, [disabled, getCellFromMouse, onCellClick]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        cursor: disabled ? 'default' : 'pointer',
        borderRadius: '8px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
      }}
      onClick={handleClick}
    />
  );
};
