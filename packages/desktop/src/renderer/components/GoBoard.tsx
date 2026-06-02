import React, { useRef, useEffect, useCallback } from 'react';
import type { Position } from '@board-craft/core';
import type { GoStone } from '@board-craft/core';

interface GoBoardProps {
  board: GoStone[][];
  size: number;
  lastMove: Position | null;
  disabled: boolean;
  onCellClick: (row: number, col: number) => void;
}

const PADDING = 36;
const BOARD_PX = 640;
const CELL_SIZE = (BOARD_PX - PADDING * 2) / (13 - 1);

export const GoBoard: React.FC<GoBoardProps> = ({ board, size, lastMove, disabled, onCellClick }) => {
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

    // 木板背景
    ctx.fillStyle = '#DEB887';
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

    // 网格线
    ctx.strokeStyle = '#5C3D2E';
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i++) {
      const p = PADDING + i * CELL_SIZE;
      ctx.beginPath(); ctx.moveTo(PADDING, p); ctx.lineTo(PADDING + (size-1)*CELL_SIZE, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, PADDING); ctx.lineTo(p, PADDING + (size-1)*CELL_SIZE); ctx.stroke();
    }

    // 星位（13路：天元 + 四角星）
    const stars = size === 13 ? [[3,3],[3,6],[3,9],[6,3],[6,6],[6,9],[9,3],[9,6],[9,9]] : [[Math.floor(size/2),Math.floor(size/2)]];
    ctx.fillStyle = '#3C2415';
    for (const [r, c] of stars) {
      ctx.beginPath(); ctx.arc(PADDING+c*CELL_SIZE, PADDING+r*CELL_SIZE, 4, 0, Math.PI*2); ctx.fill();
    }

    // 坐标标签
    ctx.fillStyle = '#5C3D2E';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < size; i++) {
      ctx.fillText(String.fromCharCode(65+i), PADDING+i*CELL_SIZE, PADDING-8);
      ctx.fillText(`${size-i}`, PADDING-14, PADDING+i*CELL_SIZE+4);
    }

    // 棋子
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!board[r][c]) continue;
        const x = PADDING + c * CELL_SIZE;
        const y = PADDING + r * CELL_SIZE;
        const radius = CELL_SIZE * 0.44;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 1;

        const grad = ctx.createRadialGradient(x-radius*0.3, y-radius*0.3, radius*0.05, x, y, radius);
        if (board[r][c] === 'black') {
          grad.addColorStop(0, '#555'); grad.addColorStop(1, '#111');
        } else {
          grad.addColorStop(0, '#FFF'); grad.addColorStop(1, '#CCC');
        }
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI*2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        // 最后一手标记
        if (lastMove && lastMove.row === r && lastMove.col === c) {
          ctx.fillStyle = board[r][c] === 'black' ? '#fff' : '#000';
          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI*2);
          ctx.fill();
        }
      }
    }
  }, [board, size, lastMove]);

  useEffect(() => { draw(); }, [draw]);

  const getCell = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Position | null => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const col = Math.round((mx - PADDING) / CELL_SIZE);
    const row = Math.round((my - PADDING) / CELL_SIZE);
    if (row < 0 || row >= size || col < 0 || col >= size) return null;
    const cx = PADDING+col*CELL_SIZE, cy = PADDING+row*CELL_SIZE;
    if (Math.hypot(mx-cx, my-cy) > CELL_SIZE*0.45) return null;
    return { row, col };
  }, [size]);

  return (
    <canvas ref={canvasRef} style={{ cursor: disabled ? 'default' : 'pointer', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }}
      onClick={e => { if (!disabled) { const p = getCell(e); if (p) onCellClick(p.row, p.col); }}} />
  );
};
