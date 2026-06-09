import React, { useRef, useEffect, useCallback } from 'react';
import type { Position } from '@board-craft/core';
import { PIECE_SYMBOLS, type ChessCell, type ChessPiece } from '@board-craft/core';

interface ChessBoardProps {
  board: ChessCell[][];
  selectedPos: Position | null;
  validMoves: Position[];
  lastMove: { from: Position; to: Position } | null;
  disabled: boolean;
  onCellClick: (row: number, col: number) => void;
  flipped?: boolean;
}

const PADDING = 40;
const BOARD_PX = 600;
const CELL_SIZE = (BOARD_PX - PADDING * 2) / 8;

export const ChessBoard: React.FC<ChessBoardProps> = ({
  board, selectedPos, validMoves, lastMove, disabled, onCellClick, flipped = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = BOARD_PX * dpr;
    canvas.height = BOARD_PX * dpr;
    canvas.style.width = `${BOARD_PX}px`;
    canvas.style.height = `${BOARD_PX}px`;
    ctx.scale(dpr, dpr);

    // 外框阴影
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 4;

    // 外边框
    ctx.fillStyle = '#4a3728';
    ctx.fillRect(PADDING - 10, PADDING - 10, 8 * CELL_SIZE + 20, 8 * CELL_SIZE + 20);
    ctx.restore();

    const toVisual = (row: number, col: number) => ({
      vr: flipped ? 7 - row : row,
      vc: flipped ? 7 - col : col,
    });

    // 格子底色（带渐变）
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const x = PADDING + vc * CELL_SIZE;
        const y = PADDING + vr * CELL_SIZE;
        const isLight = (vr + vc) % 2 === 0;
        ctx.fillStyle = isLight ? '#F0D9B5' : '#B58863';
        ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);

        // 浅色格加微渐变
        if (isLight) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, CELL_SIZE);
          g.addColorStop(0, 'rgba(255,255,255,0.12)');
          g.addColorStop(1, 'rgba(0,0,0,0.05)');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
        }
      }
    }

    // 上一步高亮
    if (lastMove) {
      for (const pos of [lastMove.from, lastMove.to]) {
        const { vr, vc } = toVisual(pos.row, pos.col);
        const x = PADDING + vc * CELL_SIZE;
        const y = PADDING + vr * CELL_SIZE;
        ctx.fillStyle = 'rgba(255,200,0,0.35)';
        ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
      }
    }

    // 选中高亮
    if (selectedPos) {
      const { vr, vc } = toVisual(selectedPos.row, selectedPos.col);
      const x = PADDING + vc * CELL_SIZE;
      const y = PADDING + vr * CELL_SIZE;
      ctx.fillStyle = 'rgba(0,220,0,0.3)';
      ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
    }

    // 合法目标
    for (const vm of validMoves) {
      const { vr, vc } = toVisual(vm.row, vm.col);
      const cx = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
      const cy = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
      if (board[vm.row][vm.col]) {
        ctx.strokeStyle = 'rgba(220,50,50,0.65)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(cx, cy, CELL_SIZE * 0.35, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(0,150,0,0.4)';
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 坐标标签
    ctx.fillStyle = '#5C3D2E';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const files = 'abcdefgh';
    for (let vc = 0; vc < 8; vc++) {
      const fileIdx = flipped ? 7 - vc : vc;
      ctx.fillText(files[fileIdx], PADDING + vc * CELL_SIZE + CELL_SIZE/2, PADDING - 8);
      ctx.fillText(files[fileIdx], PADDING + vc * CELL_SIZE + CELL_SIZE/2, BOARD_PX - PADDING + 12);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let vr = 0; vr < 8; vr++) {
      const rank = flipped ? vr + 1 : 8 - vr;
      ctx.fillText(`${rank}`, PADDING - 7, PADDING + vr * CELL_SIZE + CELL_SIZE/2);
    }

    // 棋子
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const row = flipped ? 7 - vr : vr;
        const col = flipped ? 7 - vc : vc;
        const piece = board[row][col];
        if (!piece) continue;
        const px = PADDING + vc * CELL_SIZE + CELL_SIZE / 2;
        const py = PADDING + vr * CELL_SIZE + CELL_SIZE / 2;
        drawChessPiece(ctx, px, py, CELL_SIZE, piece);
      }
    }
  }, [board, selectedPos, validMoves, lastMove, flipped]);

  useEffect(() => { draw(); }, [draw]);

  const getCell = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Position | null => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const vc = Math.floor((x - PADDING) / CELL_SIZE);
    const vr = Math.floor((y - PADDING) / CELL_SIZE);
    if (vr < 0 || vr >= 8 || vc < 0 || vc >= 8) return null;
    return { row: flipped ? 7 - vr : vr, col: flipped ? 7 - vc : vc };
  }, [flipped]);

  return (
    <canvas ref={canvasRef} style={{
      cursor: disabled ? 'default' : 'pointer',
      borderRadius: '12px',
      boxShadow: '0 6px 24px rgba(0,0,0,0.2)',
    }} onClick={e => { if (!disabled) { const p = getCell(e); if (p) onCellClick(p.row, p.col); }}} />
  );
};

function drawChessPiece(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  cellSize: number,
  piece: ChessPiece
) {
  const isWhite = piece.color === 'white';
  const size = cellSize * 0.75;

  // 阴影
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 2;

  // 背景圆（白色棋子透明白底，黑色棋子灰黑底）
  const grad = ctx.createRadialGradient(x - size * 0.2, y - size * 0.2, size * 0.05, x, y, size * 0.55);
  if (isWhite) {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.7, '#F0F0F0');
    grad.addColorStop(1, '#D8D8D8');
  } else {
    grad.addColorStop(0, '#555');
    grad.addColorStop(0.6, '#2a2a2a');
    grad.addColorStop(1, '#111');
  }
  ctx.beginPath();
  ctx.arc(x, y, size * 0.52, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // 外圈
  ctx.beginPath();
  ctx.arc(x, y, size * 0.52, 0, Math.PI * 2);
  ctx.strokeStyle = isWhite ? '#aaa' : '#000';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 符号
  const sym = PIECE_SYMBOLS[piece.type][piece.color];
  ctx.font = `${size * 0.7}px "Segoe UI", "Arial Unicode MS", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isWhite ? '#222' : '#fff';
  ctx.strokeStyle = isWhite ? '#999' : 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 0.5;
  ctx.strokeText(sym, x, y + 1);
  ctx.fillText(sym, x, y + 1);
}
