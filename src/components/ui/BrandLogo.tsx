import React from "react";
import markData from "@/assets/logo-mark.path.json";

/**
 * The real Arihant mark (the "A" with the swoosh), traced from the supplied
 * artwork by `scripts/trace-logo.js` and verified at 99.1% pixel agreement by
 * `scripts/verify-logo-trace.js`. It is a path rather than a raster so it
 * stays crisp from a 16px favicon up to a print header, and so it can be
 * recoloured for the app's indigo surfaces as well as for white/print.
 *
 * Only the MARK is vector here. The full lock-up (mark + "ARIHANT AGENCY /
 * SUPER STOCKIST" wordmark) stays a raster at `/logo-full.png`, because
 * letterforms trace poorly and that lock-up is only ever shown large.
 *
 * NOTE: this app is multi-tenant (Arihant Enterprise and Arihant Agency are
 * separate companies). The mark — a stylised "A" — is used as the APP logo and
 * reads correctly for either tenant; the company-specific wordmark is
 * deliberately NOT baked into the app chrome, which keeps showing the active
 * company's own name.
 */

interface BrandLogoProps {
  size?: number | "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  withText?: boolean;
  /** Headline next to the mark when `withText`. Defaults to the app name. */
  title?: string;
  subtitle?: string;
  showSubtitle?: boolean;
  /**
   * "badge" — white mark on the indigo brand squircle (default; what the
   * sidebar, login and favicon use).
   * "plain" — bare mark in `currentColor`, for light surfaces, print headers
   * or anywhere the squircle would be visual noise.
   */
  variant?: "badge" | "plain";
}

const SIZE_MAP = { xs: 24, sm: 32, md: 40, lg: 64, xl: 80 } as const;

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = "md",
  className = "",
  withText = false,
  title = "Arihant Enterprise",
  subtitle = "Inventory • Billing • Accounting • GST",
  showSubtitle = true,
  variant = "badge",
}) => {
  const px = typeof size === "number" ? size : SIZE_MAP[size] ?? 40;

  // Fit the mark by width and centre it — it is much wider than it is tall.
  const BOX = 512;
  const pad = variant === "badge" ? 0.19 : 0;
  const inner = BOX * (1 - pad * 2);
  const scale = inner / markData.width;
  const w = markData.width * scale;
  const h = markData.height * scale;
  const tx = (BOX - w) / 2;
  const ty = (BOX - h) / 2;

  const icon = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${BOX} ${BOX}`}
      width={px}
      height={px}
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="Arihant"
    >
      {variant === "badge" && (
        <>
          <defs>
            <linearGradient id="arihantMarkBg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4f46e5" />
              <stop offset="50%" stopColor="#4338ca" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
          <rect width={BOX} height={BOX} rx={BOX * 0.225} fill="url(#arihantMarkBg)" />
        </>
      )}
      <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
        <path
          d={markData.d}
          fillRule="evenodd"
          fill={variant === "badge" ? "#ffffff" : "currentColor"}
        />
      </g>
    </svg>
  );

  if (!withText) return icon;

  return (
    <div className="flex items-center gap-3">
      {icon}
      <div className="flex flex-col min-w-0">
        <span className="font-bold text-ink tracking-tight leading-tight truncate text-base">
          {title}
        </span>
        {showSubtitle && (
          <span className="text-xs text-ink-muted font-medium truncate">{subtitle}</span>
        )}
      </div>
    </div>
  );
};

export default BrandLogo;
