import { Header } from "@/components/layout/header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import Link from "next/link";

// Server component - can fetch data directly
async function getStats() {
  // In a real app, this would fetch from the database
  return {
    portfolio: {
      value: 10000,
      change: 2.5,
      allocation: [
        { symbol: "BTC", percentage: 45, value: 4500 },
        { symbol: "ETH", percentage: 35, value: 3500 },
        { symbol: "Cash", percentage: 20, value: 2000 },
      ],
    },
    health: {
      coverage: 98.5,
      gaps: 3,
      lastUpdate: new Date().toISOString(),
    },
    regime: "risk_on",
    alerts: [
      { type: "info", message: "Model retrained successfully", time: "2h ago" },
      { type: "warning", message: "ETH volatility elevated", time: "4h ago" },
    ],
  };
}

export default async function DashboardPage() {
  const stats = await getStats();

  return (
    <div>
      <Header
        title="Dashboard"
        description="Portfolio overview and key metrics"
        badge={{ label: stats.regime.replace("_", " ").toUpperCase(), variant: "success" }}
      />

      {/* Quick Stats */}
      <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Portfolio Value</CardDescription>
            <CardTitle className="text-3xl">${stats.portfolio.value.toLocaleString()}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className={`text-sm ${stats.portfolio.change >= 0 ? "text-green-600" : "text-red-600"}`}>
              {stats.portfolio.change >= 0 ? "+" : ""}{stats.portfolio.change}% today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Data Health</CardDescription>
            <CardTitle className="text-3xl">{stats.health.coverage}%</CardTitle>
          </CardHeader>
          <CardContent>
            <Progress value={stats.health.coverage} variant="success" />
            <p className="mt-2 text-xs text-zinc-500">{stats.health.gaps} gaps detected</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Current Regime</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <span className="text-2xl">📈</span>
              <span>Risk On</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-zinc-500">Favorable conditions for positioning</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Signals</CardDescription>
            <CardTitle className="text-3xl">2</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Badge variant="success">BTC: Long</Badge>
              <Badge variant="default">ETH: Flat</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Portfolio Allocation */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Portfolio Allocation</CardTitle>
            <CardDescription>Current asset distribution</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.portfolio.allocation.map((asset) => (
                <div key={asset.symbol} className="flex items-center gap-4">
                  <div className="w-12 font-medium">{asset.symbol}</div>
                  <div className="flex-1">
                    <Progress value={asset.percentage} />
                  </div>
                  <div className="w-12 text-right text-sm text-zinc-500">
                    {asset.percentage}%
                  </div>
                  <div className="w-20 text-right font-medium">
                    ${asset.value.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Alerts */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Alerts</CardTitle>
            <CardDescription>System notifications</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.alerts.map((alert, i) => (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-zinc-100 p-3 dark:border-zinc-800">
                  <span className="text-lg">
                    {alert.type === "warning" ? "⚠️" : alert.type === "danger" ? "🚨" : "ℹ️"}
                  </span>
                  <div className="flex-1">
                    <p className="text-sm font-medium">{alert.message}</p>
                    <p className="text-xs text-zinc-400">{alert.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Link href="/strategy">
          <Card className="cursor-pointer transition-shadow hover:shadow-md">
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="text-2xl">🎯</span>
                <div>
                  <CardTitle>Train Model</CardTitle>
                  <CardDescription>Configure and train ML strategies</CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        </Link>

        <Link href="/signals">
          <Card className="cursor-pointer transition-shadow hover:shadow-md">
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="text-2xl">📡</span>
                <div>
                  <CardTitle>View Signals</CardTitle>
                  <CardDescription>Check current trading signals</CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        </Link>

        <Link href="/risk">
          <Card className="cursor-pointer transition-shadow hover:shadow-md">
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="text-2xl">⚠️</span>
                <div>
                  <CardTitle>Risk Dashboard</CardTitle>
                  <CardDescription>Monitor portfolio risk metrics</CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </div>
  );
}
