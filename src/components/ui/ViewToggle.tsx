"use client";

import React, { useState, useCallback } from "react";
import { LayoutGrid, List } from "lucide-react";

export type ViewMode = "grid" | "list";

/**
 * Table/card switch for a list page.
 *
 * TABLE IS ALWAYS THE DEFAULT — this app is used as a dense data tool day to
 * day; the card grid is an opt-in for visual browsing. `useViewMode` only
 * returns "grid" when that choice was explicitly stored before.
 */
export function useViewMode(storageKey: string): [ViewMode, (m: ViewMode) => void] {
  // Lazy initialiser (not an effect) so the very first paint is already the
  // user's stored view instead of flashing the default one first.
  const [mode, setMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "list";
    return localStorage.getItem(storageKey) === "grid" ? "grid" : "list";
  });

  const change = useCallback(
    (m: ViewMode) => {
      setMode(m);
      if (typeof window !== "undefined") localStorage.setItem(storageKey, m);
    },
    [storageKey]
  );

  return [mode, change];
}

export function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange: (m: ViewMode) => void }) {
  return (
    <div className="view-toggle" role="group" aria-label="View mode">
      <button
        type="button"
        onClick={() => onChange("list")}
        aria-pressed={mode === "list"}
        title="Table view"
        className={`view-toggle-btn ${mode === "list" ? "view-toggle-btn-active" : ""}`}
      >
        <List className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onChange("grid")}
        aria-pressed={mode === "grid"}
        title="Card view"
        className={`view-toggle-btn ${mode === "grid" ? "view-toggle-btn-active" : ""}`}
      >
        <LayoutGrid className="h-4 w-4" />
      </button>
    </div>
  );
}
