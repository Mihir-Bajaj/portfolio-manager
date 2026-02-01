"use client";

import { Badge } from "@/components/ui/badge";

interface HeaderProps {
  title: string;
  description?: string;
  badge?: {
    label: string;
    variant: "default" | "success" | "warning" | "danger" | "info";
  };
  actions?: React.ReactNode;
}

export function Header({ title, description, badge, actions }: HeaderProps) {
  return (
    <header className="mb-8 flex items-start justify-between">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {title}
          </h1>
          {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
        </div>
        {description && (
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
