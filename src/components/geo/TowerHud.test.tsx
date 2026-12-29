// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { defaultBindings } from '../../game/bindings';
import type { TowerSnapshot } from '../../geo/host';
import { TowerIntroModal, TowerObjectiveBanner } from './TowerHud';

const makeSnap = (overrides: Partial<TowerSnapshot> = {}): TowerSnapshot => ({
  height: 0,
  best: 0,
  target: 5.0,
  fallen: 0,
  maxFallen: 5,
  holdProgress: 0,
  won: false,
  over: false,
  selected: 0,
  tray: [],
  ...overrides,
});

describe('TowerHud', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows starter, building, nearly-there, and holding messages', () => {
    const bindings = defaultBindings();
    const onDismiss = vi.fn();

    const { rerender } = render(
      <TowerObjectiveBanner towerSnap={makeSnap()} bindings={bindings} onDismiss={onDismiss} />,
    );
    expect(screen.getByText(/Pick a tray piece and drop it/)).toBeInTheDocument();

    rerender(
      <TowerObjectiveBanner
        towerSnap={makeSnap({ height: 2.0 })}
        bindings={bindings}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/heavy pieces low, light pieces high/)).toBeInTheDocument();

    rerender(
      <TowerObjectiveBanner
        towerSnap={makeSnap({ height: 4.5 })}
        bindings={bindings}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/Nearly there/)).toBeInTheDocument();

    rerender(
      <TowerObjectiveBanner
        towerSnap={makeSnap({ height: 5.2, holdProgress: 0.5 })}
        bindings={bindings}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/Holding steady… 1.0 \/ 2.0s/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss objective banner' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders TowerIntroModal with target height and dismiss action', () => {
    const onDismiss = vi.fn();
    render(<TowerIntroModal targetMeters={6.4} onDismiss={onDismiss} />);

    expect(screen.getByRole('dialog', { name: 'How Tower works' })).toBeInTheDocument();
    expect(screen.getByText(/6.4 m beacon line/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start building' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
