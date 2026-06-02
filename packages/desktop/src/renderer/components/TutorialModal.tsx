import React, { useState } from 'react';
import type { GameTutorial, TutorialPage } from '../data/tutorials';

interface TutorialModalProps {
  tutorial: GameTutorial;
  gameLabel: string;
  onClose: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({ tutorial, gameLabel, onClose }) => {
  const [page, setPage] = useState(0);
  const totalPages = tutorial.pages.length;
  const currentPage: TutorialPage = tutorial.pages[page];

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.card} onClick={e => e.stopPropagation()}>
        {/* 标题栏 */}
        <div style={styles.header}>
          <span style={styles.headerTitle}>📖 {gameLabel} · 玩法教学</span>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* 游戏目标 */}
        <div style={styles.goalBar}>
          <span style={styles.goalIcon}>🎯</span>
          <span style={styles.goalText}>{tutorial.goal}</span>
        </div>

        {/* 当前页标题 */}
        <div style={styles.pageTitle}>{currentPage.title}</div>

        {/* 内容 */}
        <div style={styles.contentArea}>
          {currentPage.content.split('\n').map((line, i) => (
            <div key={i} style={styles.line}>{line}</div>
          ))}
        </div>

        {/* 底部翻页 */}
        <div style={styles.footer}>
          <button
            style={{ ...styles.pageBtn, ...(page === 0 ? styles.pageBtnDisabled : {}) }}
            disabled={page === 0}
            onClick={() => setPage(p => p - 1)}
          >
            ← 上一页
          </button>
          <span style={styles.pageIndicator}>{page + 1} / {totalPages}</span>
          {page < totalPages - 1 ? (
            <button style={styles.pageBtn} onClick={() => setPage(p => p + 1)}>
              下一页 →
            </button>
          ) : (
            <button style={styles.startBtn} onClick={onClose}>
              我知道了
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'absolute' as const,
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(0,0,0,0.4)',
    zIndex: 20,
  },
  card: {
    background: '#fff',
    borderRadius: '16px',
    width: '520px',
    height: '520px',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 12px 48px rgba(0,0,0,0.25)',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px 12px',
  },
  headerTitle: {
    fontSize: '18px',
    fontWeight: 700,
    color: '#2c1810',
  },
  closeBtn: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    border: 'none',
    background: '#f0ece4',
    color: '#8b7355',
    fontSize: '16px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalBar: {
    margin: '0 24px 16px',
    padding: '12px 16px',
    background: '#fef9f0',
    borderRadius: '10px',
    borderLeft: '4px solid #c0392b',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  goalIcon: { fontSize: '18px' },
  goalText: { fontSize: '15px', fontWeight: 600, color: '#5c3d2e' },
  pageTitle: {
    padding: '0 24px',
    fontSize: '16px',
    fontWeight: 700,
    color: '#3c2415',
    marginBottom: '8px',
  },
  contentArea: {
    flex: 1,
    padding: '8px 24px 16px',
    overflowY: 'auto' as const,
    lineHeight: 1.9,
    fontSize: '14px',
    color: '#4a3728',
  },
  line: {
    minHeight: '1.9em',
    whiteSpace: 'pre-wrap' as const,
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px',
    padding: '16px 24px 20px',
    borderTop: '1px solid #f0ece4',
    flexWrap: 'wrap' as const,
  },
  pageBtn: {
    padding: '8px 20px',
    borderRadius: '8px',
    border: '1px solid #c4a97d',
    background: '#f5f0e8',
    color: '#5c3d2e',
    fontSize: '13px',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  pageBtnDisabled: {
    opacity: 0.4,
    cursor: 'default',
  },
  pageIndicator: {
    fontSize: '13px',
    color: '#8b7355',
    minWidth: '50px',
    textAlign: 'center' as const,
  },
  startBtn: {
    padding: '10px 28px',
    borderRadius: '8px',
    border: 'none',
    background: '#c0392b',
    color: '#fff',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
};
