"use client";

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export type AlertType = "info" | "warning" | "danger" | "success";

export interface Alert {
  id: string;
  type: AlertType;
  title: string;
  message: string;
  timestamp: string;
  read?: boolean;
}

interface AlertsPanelProps {
  alerts: Alert[];
  maxAlerts?: number;
  onDismiss?: (id: string) => void;
}

const alertIcons: Record<AlertType, string> = {
  info: "ℹ️",
  warning: "⚠️",
  danger: "🚨",
  success: "✅",
};

const alertStyles: Record<AlertType, string> = {
  info: "border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20",
  warning: "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20",
  danger: "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20",
  success: "border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20",
};

export function AlertsPanel({ alerts, maxAlerts = 5, onDismiss }: AlertsPanelProps) {
  const displayAlerts = alerts.slice(0, maxAlerts);
  const hasMore = alerts.length > maxAlerts;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Alerts</CardTitle>
            <CardDescription>System notifications</CardDescription>
          </div>
          {alerts.length > 0 && (
            <Badge variant={alerts.some((a) => a.type === "danger") ? "danger" : "warning"}>
              {alerts.filter((a) => !a.read).length} new
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {alerts.length === 0 ? (
          <div className="flex h-20 items-center justify-center text-sm text-zinc-400">
            No alerts
          </div>
        ) : (
          <div className="space-y-2">
            {displayAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`flex items-start gap-3 rounded-lg border p-3 ${alertStyles[alert.type]}`}
              >
                <span className="text-lg shrink-0">{alertIcons[alert.type]}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{alert.title}</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">
                    {alert.message}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">{alert.timestamp}</p>
                </div>
                {onDismiss && (
                  <button
                    onClick={() => onDismiss(alert.id)}
                    className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {hasMore && (
              <p className="text-center text-xs text-zinc-400">
                +{alerts.length - maxAlerts} more alerts
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Common alert generators for consistency
export const createAlert = {
  regimeFlip: (from: string, to: string): Alert => ({
    id: `regime-${Date.now()}`,
    type: to === "risk_off" ? "warning" : "info",
    title: "Regime Flipped",
    message: `Market regime changed from ${from.replace("_", " ")} to ${to.replace("_", " ")}`,
    timestamp: "Just now",
  }),

  correlationSpike: (correlation: number): Alert => ({
    id: `corr-${Date.now()}`,
    type: "warning",
    title: "Correlation Elevated",
    message: `Portfolio correlation spiked to ${(correlation * 100).toFixed(0)}% - diversification benefit reduced`,
    timestamp: "Just now",
  }),

  modelUnderperforming: (regime: string): Alert => ({
    id: `model-${Date.now()}`,
    type: "warning",
    title: "Model Performance",
    message: `Model underperforming in current ${regime.replace("_", " ")} regime`,
    timestamp: "Just now",
  }),

  dataQuality: (issue: string): Alert => ({
    id: `data-${Date.now()}`,
    type: "danger",
    title: "Data Quality Issue",
    message: issue,
    timestamp: "Just now",
  }),

  tradeExecuted: (symbol: string, direction: string): Alert => ({
    id: `trade-${Date.now()}`,
    type: "success",
    title: "Trade Executed",
    message: `${direction.toUpperCase()} ${symbol} signal executed`,
    timestamp: "Just now",
  }),
};
