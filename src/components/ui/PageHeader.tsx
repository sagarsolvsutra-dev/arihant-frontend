"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface Crumb {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  /** e.g. [{label:"Masters"},{label:"Inventory"}] — rendered above the title */
  breadcrumbs?: Crumb[];
  title: string;
  subtitle?: string;
  /** Buttons / toggles pinned to the right of the title row */
  actions?: React.ReactNode;
}

/**
 * Standard page header: breadcrumb trail, title, subtitle, right-aligned
 * actions. Every list page should use this instead of hand-rolling its own
 * `<h1>` + button row, so the vertical rhythm and type scale stay identical
 * across the app.
 */
export function PageHeader({ breadcrumbs, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[11px] text-ink-muted">
          {breadcrumbs.map((c, i) => (
            <React.Fragment key={`${c.label}-${i}`}>
              {i > 0 && <ChevronRight className="h-3 w-3 text-ink-faint" />}
              {c.href ? (
                <Link href={c.href} className="hover:text-brand-600 transition-colors">
                  {c.label}
                </Link>
              ) : (
                <span>{c.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-ink tracking-tight truncate">{title}</h1>
          {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2.5 shrink-0 flex-wrap">{actions}</div>}
      </div>
    </div>
  );
}
