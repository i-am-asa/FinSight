"use client";

import * as React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getFinanceTerm } from "@/lib/utils/finance-terms";
import { Info } from "lucide-react";

interface FinanceTermTooltipProps {
  termKey: string;
  children: React.ReactNode;
  variant?: "underline" | "icon" | "text";
  className?: string;
}

export function FinanceTermTooltip({
  termKey,
  children,
  variant = "underline",
  className,
}: FinanceTermTooltipProps) {
  const term = getFinanceTerm(termKey);

  if (!term) {
    // If term not found, just render children without tooltip
    return <>{children}</>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {variant === "icon" ? (
          <span className="inline-flex items-center gap-1 group">
            {children}
            <Info className="h-3 w-3 text-muted-foreground opacity-60 group-hover:opacity-100 transition-opacity" />
          </span>
        ) : variant === "underline" ? (
          <span className={`underline decoration-dotted underline-offset-2 cursor-help ${className || ""}`}>
            {children}
          </span>
        ) : (
          <span className={`cursor-help ${className || ""}`}>
            {children}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <div className="space-y-1">
          <p className="font-semibold text-sm">{term.term}</p>
          <p className="text-xs text-muted-foreground">{term.definition}</p>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

