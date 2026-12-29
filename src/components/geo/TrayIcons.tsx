import React from 'react';
import { Box, Cylinder, Pyramid } from 'lucide-react';
import type { BlastArenaShape, BlastSnapshot, BlockKind } from '../../geo/host';

export const SANDBOX_SHAPES: Array<{ kind: BlockKind; label: string }> = [
  { kind: 'box', label: 'Box' },
  { kind: 'cylinder', label: 'Pillar' },
  { kind: 'sphere', label: 'Sphere' },
  { kind: 'plank', label: 'Plank' },
  { kind: 'wedge', label: 'Wedge' },
  { kind: 'lpiece', label: 'L-Piece' },
  { kind: 'beam', label: 'Beam' },
  { kind: 'riverrock', label: 'Rock' },
];

export const ARENA_OPTIONS: Array<{
  key: BlastArenaShape;
  label: string;
  blurb: string;
  icon: React.ReactNode;
}> = [
  { key: 'cube', label: 'Cube', blurb: 'Flat planes — fill a whole layer', icon: <Box className="w-3.5 h-3.5" /> },
  { key: 'cylinder', label: 'Cylinder', blurb: 'Curved wedge pieces — fill a full ring', icon: <Cylinder className="w-3.5 h-3.5" /> },
  { key: 'pyramid', label: 'Pyramid', blurb: 'Multi-faceted pieces — fill a stepped tier', icon: <Pyramid className="w-3.5 h-3.5" /> },
];

export const MiniFootprint: React.FC<{
  footprint: Array<[number, number]>;
  accentHex: string;
  isTall: boolean;
  size?: 'sm' | 'md';
}> = ({ footprint, accentHex, isTall, size = 'sm' }) => {
  const maxX = Math.max(0, ...footprint.map(([x]) => x));
  const maxZ = Math.max(0, ...footprint.map(([, z]) => z));
  const cols = maxX + 1;
  const rows = maxZ + 1;
  const filled = new Set(footprint.map(([x, z]) => `${x},${z}`));
  const cellSize =
    size === 'md'
      ? Math.max(cols, rows) >= 4
        ? 7
        : Math.max(cols, rows) === 3
          ? 9
          : 11
      : Math.max(cols, rows) >= 4
        ? 5
        : Math.max(cols, rows) === 3
          ? 6
          : 8;

  return (
    <div
      className="shrink-0 grid gap-[1px] items-center justify-center"
      style={{
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
      }}
      aria-hidden="true"
    >
      {Array.from({ length: rows * cols }, (_, i) => {
        const x = i % cols;
        const z = Math.floor(i / cols);
        const on = filled.has(`${x},${z}`);
        return (
          <span
            key={i}
            className={on ? 'rounded-[1.5px] border border-white/25' : ''}
            style={
              on
                ? {
                    width: cellSize,
                    height: cellSize,
                    backgroundColor: accentHex,
                    boxShadow: isTall ? 'inset 0 1.5px 0 rgba(255,255,255,0.55)' : undefined,
                  }
                : { width: cellSize, height: cellSize }
            }
          />
        );
      })}
    </div>
  );
};

/** Curved SVG ring-segment preview for Cylinder 3D wedge/arc pieces */
export const MiniPolarArc: React.FC<{
  polarCells: Array<[number, number]>;
  accentHex: string;
  size?: 'sm' | 'md';
}> = ({ polarCells, accentHex, size = 'sm' }) => {
  const maxS = Math.max(0, ...polarCells.map(([, s]) => s));
  const stepDeg = 22;
  const totalDeg = (maxS + 1) * stepDeg;
  const startDeg = -90 - totalDeg / 2;
  const box = size === 'md' ? 36 : 26;

  const arcPath = (rIn: number, rOut: number, a0Deg: number, a1Deg: number) => {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const a0 = toRad(a0Deg);
    const a1 = toRad(a1Deg);
    const cx = 24;
    const cy = 34;
    const p1 = [cx + rOut * Math.cos(a0), cy + rOut * Math.sin(a0)];
    const p2 = [cx + rOut * Math.cos(a1), cy + rOut * Math.sin(a1)];
    const p3 = [cx + rIn * Math.cos(a1), cy + rIn * Math.sin(a1)];
    const p4 = [cx + rIn * Math.cos(a0), cy + rIn * Math.sin(a0)];
    return `M ${p1[0]} ${p1[1]} A ${rOut} ${rOut} 0 0 1 ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} A ${rIn} ${rIn} 0 0 0 ${p4[0]} ${p4[1]} Z`;
  };

  return (
    <svg width={box} height={box} viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
      {polarCells.map(([dr, ds], i) => {
        const rIn = 12 + dr * 7;
        const rOut = rIn + 5.8;
        const a0 = startDeg + ds * stepDeg + 1.5;
        const a1 = a0 + stepDeg - 3;
        return (
          <path
            key={i}
            d={arcPath(rIn, rOut, a0, a1)}
            fill={accentHex}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
};

export const BlastTrayIcon: React.FC<{
  item: BlastSnapshot['tray'][number];
  size: 'sm' | 'md';
}> = ({ item, size }) =>
  item.polarCells ? (
    <MiniPolarArc polarCells={item.polarCells} accentHex={item.accentHex} size={size} />
  ) : (
    <MiniFootprint
      footprint={item.footprint2d}
      accentHex={item.accentHex}
      isTall={item.isTall}
      size={size}
    />
  );
