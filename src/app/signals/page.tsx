"use client";

import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

interface Signal {
  symbol: string;
  direction: "long" | "short" | "flat";
  confidence: number;
  suggestedSize: number;
  explanation: string[];
  timestamp: Date;
}

interface Trade {
  symbol: string;
  direction: "long" | "short";
  size: number;
  entryPrice: number;
  currentPrice: number;
  pnl: number;
  pnlPercent: number;
  timestamp: Date;
}

const MOCK_SIGNALS: Signal[] = [
  {
    symbol: "BTC",
    direction: "long",
    confidence: 0.68,
    suggestedSize: 0.258,
    explanation: [
      "Asset Volatility: 51.1% → smaller position (vs 15% target)",
      "Market Regime: RISK_ON → full position size",
      "Drawdown: 2.4% → 88% multiplier applied",
      "Model Confidence: 68% → standard sizing",
    ],
    timestamp: new Date(),
  },
  {
    symbol: "ETH",
    direction: "flat",
    confidence: 0.45,
    suggestedSize: 0,
    explanation: [
      "Asset Volatility: 75.4% → reduced base size",
      "Market Regime: CHOP → 50% size reduction",
      "Model Confidence: 45% → below threshold, no trade",
    ],
    timestamp: new Date(),
  },
];

const MOCK_TRADES: Trade[] = [
  {
    symbol: "BTC",
    direction: "long",
    size: 0.258,
    entryPrice: 102500,
    currentPrice: 103200,
    pnl: 180.6,
    pnlPercent: 0.68,
    timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000),
  },
];

const SIGNAL_HISTORY: { symbol: string; direction: "long" | "short" | "flat"; confidence: number; time: string }[] = [
  { symbol: "BTC", direction: "long", confidence: 0.68, time: "Now" },
  { symbol: "BTC", direction: "long", confidence: 0.62, time: "1h ago" },
  { symbol: "ETH", direction: "short", confidence: 0.55, time: "2h ago" },
  { symbol: "BTC", direction: "flat", confidence: 0.48, time: "3h ago" },
  { symbol: "ETH", direction: "flat", confidence: 0.42, time: "4h ago" },
];

export default function SignalsPage() {
  const [signals] = useState<Signal[]>(MOCK_SIGNALS);
  const [trades] = useState<Trade[]>(MOCK_TRADES);
  const [expandedSignal, setExpandedSignal] = useState<string | null>(null);

  const getDirectionBadge = (direction: "long" | "short" | "flat") => {
    const variants = {
      long: { variant: "success" as const, label: "LONG ↑" },
      short: { variant: "danger" as const, label: "SHORT ↓" },
      flat: { variant: "default" as const, label: "FLAT →" },
    };
    return variants[direction];
  };

  return (
    <div>
      <Header
        title="Trading Signals"
        description="Current signals and paper trading positions"
        badge={{ label: "Paper Trading", variant: "warning" }}
      />

      {/* Current Signals */}
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        {signals.map((signal) => {
          const badge = getDirectionBadge(signal.direction);
          const isExpanded = expandedSignal === signal.symbol;

          return (
            <Card key={signal.symbol}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">
                      {signal.symbol === "BTC" ? "₿" : "Ξ"}
                    </span>
                    <div>
                      <CardTitle>{signal.symbol}/USDT</CardTitle>
                      <CardDescription>Updated just now</CardDescription>
                    </div>
                  </div>
                  <Badge variant={badge.variant} className="text-lg px-4 py-1">
                    {badge.label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {/* Confidence */}
                  <div>
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-500">Model Confidence</span>
                      <span className="font-medium">{(signal.confidence * 100).toFixed(0)}%</span>
                    </div>
                    <Progress
                      value={signal.confidence * 100}
                      variant={signal.confidence >= 0.6 ? "success" : signal.confidence >= 0.5 ? "warning" : "danger"}
                      className="mt-1"
                    />
                  </div>

                  {/* Suggested Size */}
                  <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-zinc-500">Suggested Position</span>
                      <span className="text-2xl font-bold">
                        {signal.suggestedSize > 0 ? `${(signal.suggestedSize * 100).toFixed(1)}%` : "—"}
                      </span>
                    </div>
                    {signal.suggestedSize > 0 && (
                      <p className="mt-1 text-xs text-zinc-400">
                        ${(signal.suggestedSize * 10000).toFixed(0)} on $10,000 portfolio
                      </p>
                    )}
                  </div>

                  {/* Why This Size */}
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setExpandedSignal(isExpanded ? null : signal.symbol)}
                      className="w-full justify-between"
                    >
                      <span>Why this size?</span>
                      <span>{isExpanded ? "▲" : "▼"}</span>
                    </Button>

                    {isExpanded && (
                      <div className="mt-2 space-y-2 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
                        {signal.explanation.map((line, i) => (
                          <p key={i} className="flex items-start gap-2 text-sm">
                            <span>
                              {line.includes("smaller") || line.includes("reduced") || line.includes("below")
                                ? "↓"
                                : line.includes("full") || line.includes("standard")
                                  ? "→"
                                  : "↑"}
                            </span>
                            {line}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Active Positions */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Active Positions</CardTitle>
            <CardDescription>Paper trading positions</CardDescription>
          </CardHeader>
          <CardContent>
            {trades.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-zinc-400">
                No active positions
              </div>
            ) : (
              <div className="space-y-4">
                {trades.map((trade, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-lg border border-zinc-100 p-4 dark:border-zinc-800"
                  >
                    <div className="flex items-center gap-4">
                      <span className="text-2xl">{trade.symbol === "BTC" ? "₿" : "Ξ"}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{trade.symbol}</span>
                          <Badge variant={trade.direction === "long" ? "success" : "danger"}>
                            {trade.direction.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="text-sm text-zinc-500">
                          {(trade.size * 100).toFixed(1)}% @ ${trade.entryPrice.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-lg font-bold ${trade.pnl >= 0 ? "text-green-600" : "text-red-600"}`}>
                        {trade.pnl >= 0 ? "+" : ""}${trade.pnl.toFixed(2)}
                      </p>
                      <p className={`text-sm ${trade.pnlPercent >= 0 ? "text-green-600" : "text-red-600"}`}>
                        {trade.pnlPercent >= 0 ? "+" : ""}{trade.pnlPercent.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Signal History */}
        <Card>
          <CardHeader>
            <CardTitle>Signal History</CardTitle>
            <CardDescription>Recent signals</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {SIGNAL_HISTORY.map((signal, i) => {
                const badge = getDirectionBadge(signal.direction);
                return (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-lg border border-zinc-100 p-3 dark:border-zinc-800"
                  >
                    <div className="flex items-center gap-3">
                      <span>{signal.symbol === "BTC" ? "₿" : "Ξ"}</span>
                      <Badge variant={badge.variant} className="text-xs">
                        {badge.label}
                      </Badge>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{(signal.confidence * 100).toFixed(0)}%</p>
                      <p className="text-xs text-zinc-400">{signal.time}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
