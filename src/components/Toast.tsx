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
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#c6a87c]" />
          ) : toast.tone === "error" ? (
            <XCircle className="h-3.5 w-3.5 shrink-0 text-[#e06363]" />
          ) : (
            <Info className="h-3.5 w-3.5 shrink-0 text-[#a6a299]" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="flex items-center gap-2 rounded-[2px] border border-[#2c2c32] bg-[#161619]/95 px-2.5 py-1.5 text-[10.5px] text-[#efece6] shadow-xl backdrop-blur-sm"
          >
            {icon}
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
