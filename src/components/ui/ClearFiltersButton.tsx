"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function ClearFiltersButton({ onClear }: { onClear: () => void }) {
  return (
    <Button variant="outline" onClick={onClear} leftIcon={<RotateCcw size={14} />}>
      Clear Filters
    </Button>
  );
}
