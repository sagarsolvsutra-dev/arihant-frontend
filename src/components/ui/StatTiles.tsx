"use client";

import React from "react";

export type StatRole = "brand" | "accent" | "success" | "warning" | "danger" | "info";

export interface StatTile {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  /** Drives the icon chip + the card's top rail colour. */
  role?: StatRole;
  hint?: string;
}

/**
 * The summary strip that sits between a page header and its data — "Total
 * Items 6 · Active 5 · Avg. MRP ₹141.50 · Missing cost 1".
 *
 * `role` is meant to carry MEANING, not decoration: use `danger`/`warning`
 * for the tile a user should act on (missing cost, overdue, low stock) so
 * the colour is doing real work rather than just brightening the row.
 */
export function StatTiles({ tiles, isLoading }: { tiles: StatTile[]; isLoading?: boolean }) {
  if (!tiles.length) return null;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {tiles.map((t, i) => (
        <div key={`${t.label}-${i}`} className={`stat-card stat-card-${t.role || "brand"} !p-4`}>
          <div className="flex items-center gap-3">
            {t.icon && (
              <span className={`icon-chip icon-chip-${t.role || "brand"} !h-9 !w-9`}>{t.icon}</span>
            )}
            <div className="min-w-0">
              <p className="text-[11px] text-ink-muted font-medium truncate">{t.label}</p>
              <p className="text-lg font-extrabold text-ink tabular-nums leading-tight">
                {isLoading ? "—" : t.value}
              </p>
              {t.hint && <p className="text-[10px] text-ink-faint mt-0.5 truncate">{t.hint}</p>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
