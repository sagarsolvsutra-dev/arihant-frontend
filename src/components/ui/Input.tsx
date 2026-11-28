"use client";

import React, { InputHTMLAttributes, forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useErrorUntilTyped } from "@/lib/useErrorUntilTyped";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  isRequired?: boolean;
  helperText?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", label, error, isRequired, helperText, type = "text", id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    /**
     * A password box you cannot read back is how a typo becomes "wrong password" three times in
     * a row. It lives in the shared Input so every password field in the app gets it at once.
     */
    const [revealed, setRevealed] = useState(false);

    /**
     * The error goes away as soon as the field is being corrected, and comes back on the next
     * submit. See the hook for why re-arming needs the form's submit rather than a prop change.
     */
    const { anchorRef, shown, markTyped } = useErrorUntilTyped(error);
    const isPassword = type === "password";

    return (
      <div ref={anchorRef} className="w-full flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-xs font-semibold text-gray-700 flex items-center gap-0.5">
            {label}
            {isRequired && <span className="text-red-500 font-bold">*</span>}
          </label>
        )}
        
        {/* Relative so the toggle can sit inside the box; harmless for every other type. */}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            // One unlayered rule in globals.css paints this; a utility class kept losing the cascade.
            aria-invalid={shown ? true : undefined}
            type={isPassword && revealed ? "text" : type}
            className={`w-full px-3 py-2 text-sm border rounded-lg bg-white transition-all duration-200 placeholder-gray-400 focus:outline-none focus:ring-2
              ${isPassword ? "pr-10" : ""}
              ${
                shown
                  ? "border-red-500 focus:border-red-500 focus:ring-red-200"
                  : "border-gray-300 focus:border-blue-500 focus:ring-blue-100 hover:border-gray-400"
              }
              ${className}`}
            {...props}
            onChange={(event) => {
              // Typing clears the error; so does focusing the field — see the onFocus below.
              if (shown) markTyped();
              props.onChange?.(event);
            }}
            onFocus={(event) => {
              // Focus clears it too - that is the moment the user turns to fix the field.
              if (shown) markTyped();
              props.onFocus?.(event);
            }}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              disabled={props.disabled}
              // The label says what pressing it DOES, which is what a screen reader announces.
              aria-label={revealed ? "Hide password" : "Show password"}
              aria-pressed={revealed}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 transition-colors hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed"
            >
              {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>

        {shown ? (
          <span className="text-xs font-medium text-red-500 animate-fadeIn">{shown}</span>
        ) : helperText ? (
          <span className="text-xs text-gray-500">{helperText}</span>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
