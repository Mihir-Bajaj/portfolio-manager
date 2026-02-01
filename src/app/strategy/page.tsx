"use client";

import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

const PIPELINE_STEPS = [
  { id: "fetch_candles", label: "Fetch Data", icon: "📥" },
  { id: "validate_candles", label: "Validate", icon: "✅" },
  { id: "build_features", label: "Features", icon: "🔧" },
  { id: "train_model", label: "Train", icon: "🧠" },
  { id: "backtest", label: "Backtest", icon: "📊" },
  { id: "publish", label: "Publish", icon: "🚀" },
];

interface BacktestResult {
  totalReturn: number;
  sharpeRatio: number;
  maxDrawdown: number;
  winRate: number;
  trades: number;
}

export default function StrategyPage() {
  const [symbol, setSymbol] = useState("BTC");
  const [timeframe, setTimeframe] = useState("1h");
  const [modelType, setModelType] = useState("logistic");
  const [isTraining, setIsTraining] = useState(false);
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTrain = async () => {
    setIsTraining(true);
    setError(null);
    setBacktestResult(null);
    setProgress(0);

    // Simulate pipeline progress
    for (let i = 0; i < PIPELINE_STEPS.length; i++) {
      setCurrentStep(PIPELINE_STEPS[i].id);
      setProgress((i / PIPELINE_STEPS.length) * 100);
      await new Promise((r) => setTimeout(r, 1000));
    }

    // Simulate backtest result
    setBacktestResult({
      totalReturn: 12.5,
      sharpeRatio: 1.45,
      maxDrawdown: 8.2,
      winRate: 52.3,
      trades: 47,
    });

    setProgress(100);
    setCurrentStep("publish");
    setIsTraining(false);
  };

  return (
    <div>
      <Header
        title="Strategy Builder"
        description="Train ML models and backtest strategies"
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Configuration Panel */}
        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
            <CardDescription>Select parameters for training</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              label="Symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            >
              <option value="BTC">BTC/USDT</option>
              <option value="ETH">ETH/USDT</option>
            </Select>

            <Select
              label="Timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
            >
              <option value="1h">1 Hour</option>
              <option value="4h">4 Hours</option>
              <option value="1d">1 Day</option>
            </Select>

            <Select
              label="Model Type"
              value={modelType}
              onChange={(e) => setModelType(e.target.value)}
            >
              <option value="logistic">Logistic Regression</option>
              <option value="ensemble">Ensemble (Coming Soon)</option>
            </Select>

            <div className="pt-4">
              <Button
                onClick={handleTrain}
                loading={isTraining}
                className="w-full"
              >
                {isTraining ? "Training..." : "Train Model"}
              </Button>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-900/20">
                {error}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pipeline Progress */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Pipeline Progress</CardTitle>
            <CardDescription>Training and backtesting steps</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-6">
              <Progress value={progress} />
              <p className="mt-2 text-sm text-zinc-500">
                {progress === 0 ? "Ready to start" : progress === 100 ? "Complete!" : `${Math.round(progress)}% complete`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 md:grid-cols-6">
              {PIPELINE_STEPS.map((step, index) => {
                const stepIndex = PIPELINE_STEPS.findIndex((s) => s.id === currentStep);
                const isComplete = currentStep ? index < stepIndex || (index === stepIndex && progress === 100) : false;
                const isActive = step.id === currentStep && progress < 100;

                return (
                  <div
                    key={step.id}
                    className={`flex flex-col items-center rounded-lg p-3 text-center transition-colors ${
                      isActive
                        ? "bg-blue-50 dark:bg-blue-900/20"
                        : isComplete
                          ? "bg-green-50 dark:bg-green-900/20"
                          : "bg-zinc-50 dark:bg-zinc-800/50"
                    }`}
                  >
                    <span className="text-2xl">{step.icon}</span>
                    <span className="mt-1 text-xs font-medium">{step.label}</span>
                    {isComplete && <Badge variant="success" className="mt-2">Done</Badge>}
                    {isActive && <Badge variant="info" className="mt-2">Running</Badge>}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Backtest Results */}
      {backtestResult && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Backtest Results</CardTitle>
              <CardDescription>{symbol} • {timeframe} • {modelType}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                  <p className="text-sm text-zinc-500">Total Return</p>
                  <p className={`text-2xl font-bold ${backtestResult.totalReturn >= 0 ? "text-green-600" : "text-red-600"}`}>
                    {backtestResult.totalReturn >= 0 ? "+" : ""}{backtestResult.totalReturn}%
                  </p>
                </div>
                <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                  <p className="text-sm text-zinc-500">Sharpe Ratio</p>
                  <p className="text-2xl font-bold">{backtestResult.sharpeRatio}</p>
                </div>
                <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                  <p className="text-sm text-zinc-500">Max Drawdown</p>
                  <p className="text-2xl font-bold text-red-600">-{backtestResult.maxDrawdown}%</p>
                </div>
                <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/50">
                  <p className="text-sm text-zinc-500">Win Rate</p>
                  <p className="text-2xl font-bold">{backtestResult.winRate}%</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-zinc-500">
                Based on {backtestResult.trades} trades over walk-forward validation
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Equity Curve</CardTitle>
              <CardDescription>Simulated portfolio growth</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-48 items-center justify-center rounded-lg bg-zinc-50 dark:bg-zinc-800/50">
                <div className="text-center text-zinc-400">
                  <span className="text-4xl">📈</span>
                  <p className="mt-2 text-sm">Chart visualization</p>
                  <p className="text-xs">(Recharts integration pending)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Features Panel */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Features Used</CardTitle>
          <CardDescription>Technical indicators and signals</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {["Returns", "Volatility (20)", "RSI (14)", "SMA (20)", "SMA (50)", "ATR (14)", "Volume Z-Score"].map((feature) => (
              <Badge key={feature} variant="default">{feature}</Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
