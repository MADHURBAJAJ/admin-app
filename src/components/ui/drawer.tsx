"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function Drawer({ open, onOpenChange, children, direction = "right" }: any) {
  return (
    <div
      className={cn(
        "fixed inset-0 z-50 transition",
        open ? "pointer-events-auto" : "pointer-events-none"
      )}
      onClick={() => onOpenChange(false)}
    >
      <div
        className={cn(
          "fixed top-0 h-full bg-white shadow-xl transition-transform",
          direction === "right" ? "right-0 w-[360px]" : "left-0 w-[360px]",
          open
            ? "translate-x-0"
            : direction === "right"
            ? "translate-x-full"
            : "-translate-x-full"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function DrawerContent({ children, className }: any) {
  return <div className={cn("p-4", className)}>{children}</div>;
}

export function DrawerHeader({ children }: any) {
  return <div className="mb-2">{children}</div>;
}

export function DrawerTitle({ children }: any) {
  return <h2 className="font-semibold">{children}</h2>;
}
