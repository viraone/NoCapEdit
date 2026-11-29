"use client";
import { Upload } from "lucide-react";
import type { InputHTMLAttributes } from "react";

export function FileButton({ label, ...input }: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  return (
    <label className="flex h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-sys-blue bg-sys-gray4 text-[15px] font-semibold text-white focus-within:ring-2 focus-within:ring-sys-blue">
      <Upload size={16} className="shrink-0" /> {label}
      <input type="file" className="sr-only" {...input} />
    </label>
  );
}
