"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react";
import { ToastItem } from "@/types/editor";

interface ToastStackProps {
  toasts: ToastItem[];
}

export function ToastStack({ toasts }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-28 right-5 z-50 flex flex-col items-end gap-2">
      {toasts.map((toast) => {
        const icon =
          toast.tone === "success" ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3fa174]" />
          ) : toast.tone === "warning" ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#fc5f2b]" />
          ) : toast.tone === "error" ? (
            <XCircle className="h-3.5 w-3.5 shrink-0 text-[#ef4444]" />
          ) : (
            <Info className="h-3.5 w-3.5 shrink-0 text-[#a1a1aa]" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="flex items-center gap-2 rounded-[15px] border border-white/[0.06] bg-[#1a1a1a]/95 px-3.5 py-2 text-[12px] tracking-[-0.005em] text-[#f4f4f5] shadow-[0_2px_2px_rgba(0,0,0,0.05)] backdrop-blur-md"
          >
            {icon}
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
