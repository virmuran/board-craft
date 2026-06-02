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

const PADDING = 36;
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

    // 坐标映射辅助：棋盘坐标 → 视觉坐标
    const toVisual = (row: number, col: number) => ({
      vr: flipped ? 7 - row : row,
      vc: flipped ? 7 - col : col,
    });

    // 格子底色
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const x = PADDING + vc * CELL_SIZE;
        const y = PADDING + vr * CELL_SIZE;
        ctx.fillStyle = (vr + vc) % 2 === 0 ? '#F0D9B5' : '#B58863';
        ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
      }
    }

    // 上一步高亮
    if (lastMove) {
      for (const pos of [lastMove.from, lastMove.to]) {
        const { vr, vc } = toVisual(pos.row, pos.col);
        const x = PADDING + vc * CELL_SIZE;
        const y = PADDING + vr * CELL_SIZE;
        ctx.fillStyle = 'rgba(255,200,0,0.4)';
        ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
      }
    }

    // 选中高亮
    if (selectedPos) {
      const { vr, vc } = toVisual(selectedPos.row, selectedPos.col);
      const x = PADDING + vc * CELL_SIZE;
      const y = PADDING + vr * CELL_SIZE;
      ctx.fillStyle = 'rgba(0,180,0,0.35)';
      ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
    }

    // 合法目标
    for (const vm of validMoves) {
      const { vr, vc } = toVisual(vm.row, vm.col);
      const x = PADDING + vc * CELL_SIZE;
      const y = PADDING + vr * CELL_SIZE;
      if (board[vm.row][vm.col]) {
        ctx.strokeStyle = 'rgba(220,50,50,0.7)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x + CELL_SIZE / 2, y + CELL_SIZE / 2, CELL_SIZE * 0.35, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(0,150,0,0.4)';
        ctx.beginPath();
        ctx.arc(x + CELL_SIZE / 2, y + CELL_SIZE / 2, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 坐标标签
    ctx.fillStyle = '#5C3D2E';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    const files = 'abcdefgh';
    for (let vc = 0; vc < 8; vc++) {
      const fileIdx = flipped ? 7 - vc : vc;
      ctx.fillText(files[fileIdx], PADDING + vc * CELL_SIZE + CELL_SIZE/2, PADDING - 7);
      ctx.fillText(files[fileIdx], PADDING + vc * CELL_SIZE + CELL_SIZE/2, BOARD_PX - PADDING + 18);
    }
    ctx.textAlign = 'right';
    for (let vr = 0; vr < 8; vr++) {
      const rank = flipped ? vr + 1 : 8 - vr;
      ctx.fillText(`${rank}`, PADDING - 6, PADDING + vr * CELL_SIZE + CELL_SIZE/2 + 4);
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

        ctx.font = `${CELL_SIZE * 0.7}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = piece.color === 'white' ? '#fff' : '#222';
        ctx.strokeStyle = piece.color === 'white' ? '#999' : '#000';
        ctx.lineWidth = 2;
        const sym = PIECE_SYMBOLS[piece.type][piece.color];
        ctx.strokeText(sym, px, py);
        ctx.fillText(sym, px, py);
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
    return {
      row: flipped ? 7 - vr : vr,
      col: flipped ? 7 - vc : vc,
    };
  }, [flipped]);

  return (
    <canvas ref={canvasRef} style={{ cursor: disabled ? 'default' : 'pointer', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }}
      onClick={e => { if (!disabled) { const p = getCell(e); if (p) onCellClick(p.row, p.col); }}} />
  );
};
