import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { create } from 'zustand';

export type RulesTab = 'daily' | 'boss';

/** Kept on this device once the player has gone past the dailies (the drawer on the right): see `fullSide` below. */
const FULL_SIDE_KEY = 'omnidle:full-side';
function readFullSide(): boolean {
  try {
    return localStorage.getItem(FULL_SIDE_KEY) === '1';
  } catch {
    return false;
  }
}

/** The side the player is on, kept for the tab (a reload of a Specialist page stays where it was). */
const SIDE_KEY = 'omnidle:side';
export type Side = 'daily' | 'full';
function readSide(): Side | null {
  try {
    const v = sessionStorage.getItem(SIDE_KEY);
    return v === 'daily' || v === 'full' ? v : null;
  } catch {
    return null;
  }
}

/** Transient UI state shared across pages (not persisted, but for `fullSide`). */
interface UiState {
  rules: RulesTab | null;
  openRules: (tab?: RulesTab) => void;
  closeRules: () => void;
  /**
   * Whether this player has ever been on the full side (games, boss, album, casino…). The daily side stays bare either
   * way; this only decides whether it may still mention the rest (the DleCoins a daily pays, the news over the pages),
   * which a player who only plays the dailies never sees.
   */
  fullSide: boolean;
  markFullSide: () => void;
  /** The side of the last page that belongs to one (see routeSide): the one the Specialist's pages take. */
  side: Side;
  setSide: (side: Side) => void;
}

export const useUi = create<UiState>()((set, get) => ({
  rules: null,
  openRules: (tab = 'daily') => set({ rules: tab }),
  closeRules: () => set({ rules: null }),
  fullSide: readFullSide(),
  markFullSide: () => {
    if (get().fullSide) return;
    try {
      localStorage.setItem(FULL_SIDE_KEY, '1');
    } catch {
      /* private mode: kept for this visit only */
    }
    set({ fullSide: true });
  },
  // Opened straight on a Specialist page: the full side for a player who knows it, the daily side for the others.
  side: readSide() ?? (readFullSide() ? 'full' : 'daily'),
  setSide: (side) => {
    if (get().side === side) return;
    try {
      sessionStorage.setItem(SIDE_KEY, side);
    } catch {
      /* private mode: kept for this visit only */
    }
    set({ side });
  },
}));

/**
 * Which side a page belongs to. The daily side: the home page, the dailies and their archive. Both: the Specialist (its
 * page and its universes, reached from the home page's golden cards as from the games), which stays on the side the
 * player came from. Everything else: the full side.
 */
export function routeSide(pathname: string): Side | 'either' {
  if (pathname === '/' || pathname === '/daily' || pathname.startsWith('/daily/') || pathname === '/archive') return 'daily';
  if (pathname === '/specialist' || pathname.startsWith('/specialist/')) return 'either';
  return 'full';
}

/** Whether this page shows the daily side (and, in Layout, keeps the side in step with the pages that have one). */
export function useDailySide(sync = false): boolean {
  const { pathname } = useLocation();
  const kind = routeSide(pathname);
  const side = useUi((s) => s.side);
  const setSide = useUi((s) => s.setSide);
  useEffect(() => {
    if (sync && kind !== 'either') setSide(kind);
  }, [sync, kind, setSide]);
  return kind === 'either' ? side === 'daily' : kind === 'daily';
}
