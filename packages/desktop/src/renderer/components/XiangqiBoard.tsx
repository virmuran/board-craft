import React, { useRef, useEffect, useCallback } from 'react';
import type { Position } from '@board-craft/core';
import { XIANGQI_ROWS, XIANGQI_COLS, PIECE_NAMES, type XiangqiCell, type XiangqiPiece } from '@board-craft/core';

interface XiangqiBoardProps {
  board: XiangqiCell[][];
  selectedPos: Position | null;
  validMoves: Position[];
  lastMove: { from: Position; to: Position } | null;
  disabled: boolean;
  onCellClick: (row: number, col: number) => void;
  flipped?: boolean;
}

const PADDING = 44;
const BOARD_W = 640;
const BOARD_H = 720;
const CELL_W = (BOARD_W - PADDING * 2) / (XIANGQI_COLS - 1);
const CELL_H = (BOARD_H - PADDING * 2) / (XIANGQI_ROWS - 1);
const PIECE_R = Math.min(CELL_W, CELL_H) * 0.42;

export const XiangqiBoard: React.FC<XiangqiBoardProps> = ({
  board, selectedPos, validMoves, lastMove, disabled, onCellClick, flipped = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = BOARD_W * dpr;
    canvas.height = BOARD_H * dpr;
    canvas.style.width = `${BOARD_W}px`;
    canvas.style.height = `${BOARD_H}px`;
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = '#F0D9B5';
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // 网格线
    ctx.strokeStyle = '#5C3D2E';
    ctx.lineWidth = 1;

    // 横线
    for (let r = 0; r < XIANGQI_ROWS; r++) {
      const y = PADDING + r * CELL_H;
      ctx.beginPath();
      ctx.moveTo(PADDING, y);
      ctx.lineTo(PADDING + (XIANGQI_COLS - 1) * CELL_W, y);
      ctx.stroke();
    }

    // 竖线（河界断开）
    for (let c = 0; c < XIANGQI_COLS; c++) {
      const x = PADDING + c * CELL_W;
      // 上半
      ctx.beginPath();
      ctx.moveTo(x, PADDING);
      ctx.lineTo(x, PADDING + 4 * CELL_H);
      ctx.stroke();
      // 下半
      ctx.beginPath();
      ctx.moveTo(x, PADDING + 5 * CELL_H);
      ctx.lineTo(x, PADDING + 9 * CELL_H);
      ctx.stroke();
      // 边线连起来
      if (c === 0 || c === XIANGQI_COLS - 1) {
        ctx.beginPath();
        ctx.moveTo(x, PADDING + 4 * CELL_H);
        ctx.lineTo(x, PADDING + 5 * CELL_H);
        ctx.stroke();
      }
    }

    // 九宫格斜线
    const drawPalace = (topR: number) => {
      const x1 = PADDING + 3 * CELL_W, y1 = PADDING + topR * CELL_H;
      const x2 = PADDING + 5 * CELL_W, y2 = PADDING + (topR + 2) * CELL_H;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.moveTo(x2, y1); ctx.lineTo(x1, y2);
      ctx.stroke();
    };
    drawPalace(0); // 上方九宫
    drawPalace(7); // 下方九宫

    // 河界文字（翻转时交换楚河汉界位置）
    ctx.fillStyle = '#5C3D2E';
    ctx.font = 'bold 20px "KaiTi", "楷体", serif';
    ctx.textAlign = 'center';
    const riverY = PADDING + 4.5 * CELL_H;
    const leftLabel = flipped ? '汉  界' : '楚  河';
    const rightLabel = flipped ? '楚  河' : '汉  界';
    ctx.fillText(leftLabel, PADDING + 2 * CELL_W, riverY);
    ctx.fillText(rightLabel, PADDING + 6 * CELL_W, riverY);

    // 坐标映射辅助：视觉坐标 → 棋盘坐标
    const toBoard = (vr: number, vc: number) => ({
      row: flipped ? 9 - vr : vr,
      col: flipped ? 8 - vc : vc,
    });

    // 高亮选中位置
    if (selectedPos) {
      const sr = flipped ? 9 - selectedPos.row : selectedPos.row;
      const sc = flipped ? 8 - selectedPos.col : selectedPos.col;
      const sx = PADDING + sc * CELL_W;
      const sy = PADDING + sr * CELL_H;
      ctx.fillStyle = 'rgba(0, 180, 0, 0.3)';
      ctx.beginPath();
      ctx.arc(sx, sy, PIECE_R + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 合法走法高亮
    for (const pos of validMoves) {
      const mr = flipped ? 9 - pos.row : pos.row;
      const mc = flipped ? 8 - pos.col : pos.col;
      const mx = PADDING + mc * CELL_W;
      const my = PADDING + mr * CELL_H;
      const target = board[pos.row][pos.col];
      if (target) {
        // 吃子：红色圈
        ctx.strokeStyle = 'rgba(220, 50, 50, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, PIECE_R + 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // 走子：绿色点
        ctx.fillStyle = 'rgba(0, 150, 0, 0.5)';
        ctx.beginPath();
        ctx.arc(mx, my, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 上一步高亮
    if (lastMove) {
      for (const pos of [lastMove.from, lastMove.to]) {
        const mr = flipped ? 9 - pos.row : pos.row;
        const mc = flipped ? 8 - pos.col : pos.col;
        const mx = PADDING + mc * CELL_W;
        const my = PADDING + mr * CELL_H;
        ctx.fillStyle = 'rgba(255, 200, 0, 0.25)';
        ctx.fillRect(mx - CELL_W / 2, my - CELL_H / 2, CELL_W, CELL_H);
      }
    }

    // 棋子
    for (let vr = 0; vr < XIANGQI_ROWS; vr++) {
      for (let vc = 0; vc < XIANGQI_COLS; vc++) {
        const { row, col } = toBoard(vr, vc);
        const piece = board[row][col];
        if (!piece) continue;
        drawPiece(ctx, PADDING + vc * CELL_W, PADDING + vr * CELL_H, piece);
      }
    }
  }, [board, selectedPos, validMoves, lastMove, flipped]);

  useEffect(() => { draw(); }, [draw]);

  const getCellFromClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Position | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const vc = Math.round((x - PADDING) / CELL_W);
    const vr = Math.round((y - PADDING) / CELL_H);
    if (vr < 0 || vr >= XIANGQI_ROWS || vc < 0 || vc >= XIANGQI_COLS) return null;
    const cx = PADDING + vc * CELL_W, cy = PADDING + vr * CELL_H;
    if (Math.hypot(x - cx, y - cy) > CELL_W * 0.45) return null;
    // 翻转时视觉坐标映射回棋盘坐标
    return {
      row: flipped ? 9 - vr : vr,
      col: flipped ? 8 - vc : vc,
    };
  }, [flipped]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const pos = getCellFromClick(e);
    if (pos) onCellClick(pos.row, pos.col);
  }, [disabled, getCellFromClick, onCellClick]);

  return (
    <canvas ref={canvasRef} style={{ cursor: disabled ? 'default' : 'pointer', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }}
      onClick={handleClick} />
  );
};

function drawPiece(ctx: CanvasRenderingContext2D, x: number, y: number, piece: XiangqiPiece) {
  const r = PIECE_R;
  const isRed = piece.color === 'red';

  // 阴影
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;

  // 底色
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FAEBD7';
  ctx.fill();
  ctx.restore();

  // 外圈
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = isRed ? '#c0392b' : '#2c3e50';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 内圈
  ctx.beginPath();
  ctx.arc(x, y, r - 4, 0, Math.PI * 2);
  ctx.strokeStyle = isRed ? '#c0392b' : '#2c3e50';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 文字
  ctx.fillStyle = isRed ? '#c0392b' : '#2c3e50';
  const name = PIECE_NAMES[piece.type][piece.color];
  ctx.font = `bold ${r * 1.1}px "KaiTi", "楷体", "Microsoft YaHei", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, x, y + 1);
}
