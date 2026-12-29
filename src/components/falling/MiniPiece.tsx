import React from 'react';
import { getBounds, type PieceDef } from '../../game/engine';

interface MiniPieceProps {
  def: PieceDef | null | undefined;
  cellSize?: number;
}

export const MiniPiece: React.FC<MiniPieceProps> = ({ def, cellSize = 12 }) => {
  if (!def) return <div style={{ width: cellSize * 4, height: cellSize * 2.5 }} />;
  const { minR, maxR, minC, maxC } = getBounds(def.shape);
  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
        gap: '1.5px',
      }}
    >
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((_, c) => {
          const filled = def.shape[minR + r][minC + c];
          return (
            <div
              key={`${r}-${c}`}
              className={filled ? 'block-cell block-filled' : ''}
              style={{
                width: cellSize,
                height: cellSize,
                background: filled ? def.grad : 'transparent',
              }}
            />
          );
        }),
      )}
    </div>
  );
};
