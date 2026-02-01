"use client";

import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";

interface RegimeData {
  current: "risk_on" | "risk_off" | "chop";
  confidence: number;
  history: { regime: string; timestamp: Date }[];
  stats: { regime: string; percentage: number }[];
}

interface VolatilityData {
  symbol: string;
  current: number;
  forecast: number;
  lowerBand: number;
  upperBand: number;
}

interface CorrelationData {
  symbols: string[];
  matrix: number[][];
  avgCorrelation: number;
  diversificationScore: number;
}

interface VaRData {
  var95: number;
  var99: number;
  cvar95: number;
  cvar99: number;
  dollarVar95: number;
}

const MOCK_REGIME: RegimeData = {
  current: "risk_on",
  confidence: 0.72,
  history: [
    { regime: "risk_on", timestamp: new Date() },
    { regime: "risk_off", timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) },
    { regime: "chop", timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) },
  ],
  stats: [
    { regime: "risk_on", percentage: 71 },
    { regime: "risk_off", percentage: 16 },
    { regime: "chop", percentage: 13 },
  ],
};

const MOCK_VOLATILITY: VolatilityData[] = [
  { symbol: "BTC", current: 0.511, forecast: 0.52, lowerBand: 0.41, upperBand: 0.61 },
  { symbol: "ETH", current: 0.754, forecast: 0.78, lowerBand: 0.61, upperBand: 0.90 },
];

const MOCK_CORRELATION: CorrelationData = {
  symbols: ["BTC", "ETH"],
  matrix: [[1.0, 0.886], [0.886, 1.0]],
  avgCorrelation: 0.886,
  diversificationScore: 0.114,
};

const MOCK_VAR: VaRData = {
  var95: 0.0074,
  var99: 0.0164,
  cvar95: 0.0126,
  cvar99: 0.0218,
  dollarVar95: 74,
};

export default function RiskPage() {
  const [regime] = useState<RegimeData>(MOCK_REGIME);
  const [volatility] = useState<VolatilityData[]>(MOCK_VOLATILITY);
  const [correlation] = useState<CorrelationData>(MOCK_CORRELATION);
  const [varData] = useState<VaRData>(MOCK_VAR);

  const getRegimeBadge = (r: string) => {
    const badges: Record<string, { variant: "success" | "danger" | "warning"; icon: string }> = {
      risk_on: { variant: "success", icon: "📈" },
      risk_off: { variant: "danger", icon: "📉" },
      chop: { variant: "warning", icon: "↔️" },
    };
    return badges[r] || badges.chop;
  };

  return (
    <div>
      <Header
        title="Risk Dashboard"
        description="Portfolio risk metrics and analysis"
        badge={{ 
          label: regime.current.replace("_", " ").toUpperCase(), 
          variant: getRegimeBadge(regime.current).variant 
        }}
      />

      {/* Top Row: Regime + VaR */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {/* Current Regime */}
        <Card>
          <CardHeader>
            <CardTitle>Market Regime</CardTitle>
            <CardDescription>KMeans clustering analysis</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 mb-6">
              <span className="text-5xl">{getRegimeBadge(regime.current).icon}</span>
              <div>
                <h3 className="text-2xl font-bold">{regime.current.replace("_", " ").toUpperCase()}</h3>
                <p className="text-sm text-zinc-500">
                  Confidence: {(regime.confidence * 100).toFixed(0)}%
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium text-zinc-500">Regime Distribution</p>
              {regime.stats.map((stat) => (
                <div key={stat.regime} className="flex items-center gap-3">
                  <span className="w-20 text-sm">{stat.regime.replace("_", " ")}</span>
                  <Progress value={stat.percentage} className="flex-1" />
                  <span className="w-12 text-right text-sm">{stat.percentage}%</span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <p className="text-sm font-medium text-zinc-500 mb-2">Recent Regime Changes</p>
              <div className="flex gap-2">
                {regime.history.map((h, i) => (
                  <Badge key={i} variant={getRegimeBadge(h.regime).variant}>
                    {h.regime.replace("_", " ")}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Value at Risk */}
        <Card>
          <CardHeader>
            <CardTitle>Value at Risk</CardTitle>
            <CardDescription>Historical VaR on $10,000 portfolio</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                <p className="text-sm text-zinc-500">VaR (95%)</p>
                <p className="text-2xl font-bold text-amber-600">
                  {(varData.var95 * 100).toFixed(2)}%
                </p>
                <p className="text-sm text-zinc-400">${varData.dollarVar95}/hr</p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                <p className="text-sm text-zinc-500">VaR (99%)</p>
                <p className="text-2xl font-bold text-red-600">
                  {(varData.var99 * 100).toFixed(2)}%
                </p>
                <p className="text-sm text-zinc-400">${Math.round(varData.var99 * 10000)}/hr</p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                <p className="text-sm text-zinc-500">CVaR (95%)</p>
                <p className="text-2xl font-bold">
                  {(varData.cvar95 * 100).toFixed(2)}%
                </p>
                <p className="text-xs text-zinc-400">Expected shortfall</p>
              </div>
              <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                <p className="text-sm text-zinc-500">CVaR (99%)</p>
                <p className="text-2xl font-bold">
                  {(varData.cvar99 * 100).toFixed(2)}%
                </p>
                <p className="text-xs text-zinc-400">Tail risk</p>
              </div>
            </div>

            <div className="mt-4 rounded-lg bg-amber-50 p-3 dark:bg-amber-900/20">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                📊 95% of the time, hourly loss will not exceed ${varData.dollarVar95}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Volatility Forecasts */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {volatility.map((vol) => (
          <Card key={vol.symbol}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>{vol.symbol} Volatility</CardTitle>
                  <CardDescription>EWMA forecast with 95% bands</CardDescription>
                </div>
                <span className="text-3xl">{vol.symbol === "BTC" ? "₿" : "Ξ"}</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-end gap-4">
                <div>
                  <p className="text-sm text-zinc-500">Current</p>
                  <p className="text-3xl font-bold">{(vol.current * 100).toFixed(1)}%</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-zinc-500">Forecast</p>
                  <p className="text-xl font-medium">{(vol.forecast * 100).toFixed(1)}%</p>
                </div>
              </div>

              <div className="mt-4">
                <p className="text-sm text-zinc-500 mb-2">95% Confidence Interval</p>
                <div className="relative h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className="absolute top-0 h-full bg-blue-100 dark:bg-blue-900/30"
                    style={{
                      left: `${(vol.lowerBand / vol.upperBand) * 80}%`,
                      right: "10%",
                    }}
                  />
                  <div
                    className="absolute top-1/2 h-4 w-1 -translate-y-1/2 bg-blue-500"
                    style={{ left: `${(vol.current / vol.upperBand) * 90}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-xs text-zinc-400">
                  <span>{(vol.lowerBand * 100).toFixed(0)}%</span>
                  <span>{(vol.upperBand * 100).toFixed(0)}%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Correlation Matrix */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Correlation Matrix</CardTitle>
            <CardDescription>30-day rolling correlations</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-sm font-medium text-zinc-500"></th>
                    {correlation.symbols.map((s) => (
                      <th key={s} className="p-2 text-center text-sm font-medium text-zinc-500">{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {correlation.symbols.map((row, i) => (
                    <tr key={row}>
                      <td className="p-2 text-sm font-medium">{row}</td>
                      {correlation.matrix[i].map((val, j) => {
                        const intensity = Math.abs(val);
                        const isHigh = intensity > 0.7 && i !== j;
                        return (
                          <td
                            key={j}
                            className={`p-2 text-center text-sm ${
                              i === j
                                ? "text-zinc-400"
                                : isHigh
                                  ? "font-bold text-red-600"
                                  : ""
                            }`}
                          >
                            {val.toFixed(3)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {correlation.avgCorrelation > 0.7 && (
              <div className="mt-4 rounded-lg bg-red-50 p-3 dark:bg-red-900/20">
                <p className="text-sm text-red-800 dark:text-red-200">
                  ⚠️ High correlation ({(correlation.avgCorrelation * 100).toFixed(0)}%) - limited diversification benefit
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Diversification Score</CardTitle>
            <CardDescription>Portfolio diversification analysis</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-6">
              <div className="relative h-32 w-32">
                <svg className="h-32 w-32 -rotate-90" viewBox="0 0 36 36">
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="#e5e7eb"
                    strokeWidth="3"
                    className="dark:stroke-zinc-700"
                  />
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke={correlation.diversificationScore > 0.3 ? "#22c55e" : correlation.diversificationScore > 0.15 ? "#eab308" : "#ef4444"}
                    strokeWidth="3"
                    strokeDasharray={`${correlation.diversificationScore * 100}, 100`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold">{(correlation.diversificationScore * 100).toFixed(0)}%</span>
                </div>
              </div>
              <div>
                <p className="text-lg font-medium">
                  {correlation.diversificationScore > 0.3
                    ? "Good Diversification"
                    : correlation.diversificationScore > 0.15
                      ? "Moderate Diversification"
                      : "Limited Diversification"}
                </p>
                <p className="text-sm text-zinc-500">
                  Avg correlation: {(correlation.avgCorrelation * 100).toFixed(0)}%
                </p>
                <p className="mt-2 text-xs text-zinc-400">
                  Higher score = better diversification
                </p>
              </div>
            </div>

            <div className="mt-6">
              <Button variant="secondary" className="w-full">
                Run Stress Test
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alerts Section */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Risk Alerts</CardTitle>
          <CardDescription>Active warnings and notifications</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-900/20">
              <span className="text-lg">⚠️</span>
              <div>
                <p className="font-medium text-amber-800 dark:text-amber-200">
                  High BTC-ETH Correlation
                </p>
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  Correlation is 88.6% - consider reducing concentration or adding uncorrelated assets
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
              <span className="text-lg">ℹ️</span>
              <div>
                <p className="font-medium">ETH Volatility Elevated</p>
                <p className="text-sm text-zinc-500">
                  Current 75% vs 60% average - position size auto-adjusted
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
