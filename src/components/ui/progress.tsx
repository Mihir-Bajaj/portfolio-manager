import * as React from "react";

interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
  variant?: "default" | "success" | "warning" | "danger";
}

const variantStyles = {
  default: "bg-zinc-900 dark:bg-zinc-100",
  success: "bg-green-500",
  warning: "bg-yellow-500",
  danger: "bg-red-500",
};

export function Progress({ value, max = 100, className = "", variant = "default" }: ProgressProps) {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700 ${className}`}>
      <div
        className={`h-full transition-all duration-300 ${variantStyles[variant]}`}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}
