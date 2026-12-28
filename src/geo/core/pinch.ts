export interface TouchPoint {
  x: number;
  y: number;
}

/**
 * Tracks active pointers for reliable two-finger pinch-to-zoom and
 * gentle two-finger orbit on touch screens across all 3D scenes.
 */
export class PinchTracker {
  private pointers = new Map<number, TouchPoint>();
  private prevDist = 0;
  private prevMidX = 0;
  private prevMidY = 0;

  get count(): number {
    return this.pointers.size;
  }

  down(id: number, x: number, y: number): void {
    this.pointers.set(id, { x, y });
    if (this.pointers.size === 2) {
      const m = this.measure();
      this.prevDist = m.dist;
      this.prevMidX = m.midX;
      this.prevMidY = m.midY;
    }
  }

  /**
   * Updates pointer position. Returns pinch zoom factor and midpoint delta
   * when exactly 2 pointers are active, or null otherwise.
   */
  move(
    id: number,
    x: number,
    y: number,
  ): { zoomFactor: number; dx: number; dy: number } | null {
    if (!this.pointers.has(id)) return null;
    this.pointers.set(id, { x, y });
    if (this.pointers.size !== 2) return null;

    const m = this.measure();
    const zoomFactor =
      this.prevDist > 8 && m.dist > 8 ? this.prevDist / m.dist : 1;
    const dx = m.midX - this.prevMidX;
    const dy = m.midY - this.prevMidY;

    this.prevDist = m.dist;
    this.prevMidX = m.midX;
    this.prevMidY = m.midY;

    return { zoomFactor, dx, dy };
  }

  up(id: number): void {
    this.pointers.delete(id);
    if (this.pointers.size === 2) {
      const m = this.measure();
      this.prevDist = m.dist;
      this.prevMidX = m.midX;
      this.prevMidY = m.midY;
    } else {
      this.prevDist = 0;
    }
  }

  clear(): void {
    this.pointers.clear();
    this.prevDist = 0;
  }

  private measure(): { dist: number; midX: number; midY: number } {
    const vals = Array.from(this.pointers.values());
    const a = vals[0];
    const b = vals[1];
    return {
      dist: Math.hypot(b.x - a.x, b.y - a.y),
      midX: (a.x + b.x) * 0.5,
      midY: (a.y + b.y) * 0.5,
    };
  }
}
