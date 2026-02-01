"use client";

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface DataHealthProps {
  coverage: number;
  gaps: number;
  invalidCount: number;
  lastUpdate: string;
  lastError?: string;
}

export function DataHealth({ coverage, gaps, invalidCount, lastUpdate, lastError }: DataHealthProps) {
  const healthStatus = coverage >= 98 ? "healthy" : coverage >= 95 ? "warning" : "critical";
  
  const statusConfig = {
    healthy: { variant: "success" as const, label: "Healthy", icon: "✅" },
    warning: { variant: "warning" as const, label: "Warning", icon: "⚠️" },
    critical: { variant: "danger" as const, label: "Critical", icon: "🚨" },
  };

  const config = statusConfig[healthStatus];

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Data Health</CardTitle>
            <CardDescription>Last 30 days</CardDescription>
          </div>
          <Badge variant={config.variant}>
            {config.icon} {config.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Coverage */}
          <div>
            <div className="flex justify-between text-sm">
              <span className="text-zinc-500">Coverage</span>
              <span className="font-medium">{coverage.toFixed(1)}%</span>
            </div>
            <Progress
              value={coverage}
              variant={healthStatus === "healthy" ? "success" : healthStatus === "warning" ? "warning" : "danger"}
              className="mt-1"
            />
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="rounded-lg bg-zinc-50 p-2 dark:bg-zinc-800/50">
              <p className="text-zinc-500">Gaps</p>
              <p className="font-medium">{gaps}</p>
            </div>
            <div className="rounded-lg bg-zinc-50 p-2 dark:bg-zinc-800/50">
              <p className="text-zinc-500">Invalid</p>
              <p className="font-medium">{invalidCount}</p>
            </div>
          </div>

          {/* Last Update */}
          <p className="text-xs text-zinc-400">
            Updated: {lastUpdate}
          </p>

          {/* Error if any */}
          {lastError && (
            <div className="rounded-lg bg-red-50 p-2 dark:bg-red-900/20">
              <p className="text-xs text-red-600 dark:text-red-400">
                Last error: {lastError}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
