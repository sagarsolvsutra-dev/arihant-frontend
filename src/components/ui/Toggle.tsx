"use client";

import React from "react";

/**
 * Status switch used in list rows (Active / Inactive).
 *
 * A switch rather than a text pill because the value is directly editable in
 * place — a pill reads as a label, a switch reads as a control, and this one
 * genuinely toggles the record on click.
 */
export function Toggle({
  checked,
  onChange,
  disabled,
  title,
  size = "md",
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  title?: string;
  size?: "sm" | "md";
}) {
  const dims =
    size === "sm"
      ? { track: "h-4 w-8", knob: "h-3 w-3", on: "translate-x-4", off: "translate-x-0.5" }
      : { track: "h-5 w-9", knob: "h-3.5 w-3.5", on: "translate-x-[18px]", off: "translate-x-0.5" };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title || (checked ? "Active — click to deactivate" : "Inactive — click to activate")}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={`relative inline-flex items-center ${dims.track} rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? "bg-brand-600" : "bg-line"
      }`}
    >
      <span
        className={`inline-block ${dims.knob} rounded-full bg-white shadow transition-transform ${
          checked ? dims.on : dims.off
        }`}
      />
    </button>
  );
}

/**
 * Round letter badge for a record's leading cell — gives a dense table a
 * visual anchor per row without needing real images.
 */
export function AvatarLetter({ name, size = "md" }: { name?: string; size?: "sm" | "md" }) {
  const letter = (name || "?").trim().charAt(0).toUpperCase() || "?";
  const cls = size === "sm" ? "h-7 w-7 text-[11px]" : "h-8 w-8 text-xs";
  return (
    <span
      className={`${cls} shrink-0 inline-flex items-center justify-center rounded-lg bg-brand-50 text-brand-700 font-bold`}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}
