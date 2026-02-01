-- CreateTable
CREATE TABLE "Candle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL,
    "open" REAL NOT NULL,
    "high" REAL NOT NULL,
    "low" REAL NOT NULL,
    "close" REAL NOT NULL,
    "volume" REAL NOT NULL,
    "isValid" BOOLEAN NOT NULL DEFAULT true,
    "isSynthetic" BOOLEAN NOT NULL DEFAULT false,
    "validationErrors" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "FeatureRow" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL,
    "features" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ModelRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "modelType" TEXT NOT NULL,
    "params" TEXT NOT NULL,
    "metrics" TEXT,
    "artifact" TEXT,
    "trainedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Prediction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelRunId" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL,
    "yHat" REAL NOT NULL,
    "confidence" REAL,
    "yActual" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Prediction_modelRunId_fkey" FOREIGN KEY ("modelRunId") REFERENCES "ModelRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BacktestRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelRunId" TEXT,
    "strategy" TEXT NOT NULL,
    "config" TEXT NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "metrics" TEXT NOT NULL,
    "equityCurve" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BacktestRun_modelRunId_fkey" FOREIGN KEY ("modelRunId") REFERENCES "ModelRun" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TradeLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "backtestId" TEXT,
    "timestamp" DATETIME NOT NULL,
    "side" TEXT NOT NULL,
    "quantity" REAL NOT NULL,
    "price" REAL NOT NULL,
    "fee" REAL NOT NULL DEFAULT 0,
    "slippage" REAL NOT NULL DEFAULT 0,
    "reason" TEXT,
    "signalValue" REAL,
    "equity" REAL,
    "position" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TradeLog_backtestId_fkey" FOREIGN KEY ("backtestId") REFERENCES "BacktestRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PipelineRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "currentStep" TEXT NOT NULL DEFAULT 'fetch_candles',
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "error" TEXT,
    "config" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DataHealthSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "coveragePct" REAL NOT NULL,
    "gapCount" INTEGER NOT NULL,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "syntheticCount" INTEGER NOT NULL DEFAULT 0,
    "periodStart" DATETIME NOT NULL,
    "periodEnd" DATETIME NOT NULL,
    "lastError" TEXT,
    "lastErrorAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "RegimeState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL,
    "regime" TEXT NOT NULL,
    "confidence" REAL,
    "features" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "VolatilityForecast" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "timeframe" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL,
    "forecastVol" REAL NOT NULL,
    "forecastHorizon" INTEGER NOT NULL,
    "lowerBand" REAL,
    "upperBand" REAL,
    "method" TEXT NOT NULL,
    "realizedVol" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "Candle_symbol_timeframe_idx" ON "Candle"("symbol", "timeframe");

-- CreateIndex
CREATE INDEX "Candle_timestamp_idx" ON "Candle"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "Candle_symbol_timeframe_timestamp_key" ON "Candle"("symbol", "timeframe", "timestamp");

-- CreateIndex
CREATE INDEX "FeatureRow_symbol_timeframe_idx" ON "FeatureRow"("symbol", "timeframe");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureRow_symbol_timeframe_timestamp_key" ON "FeatureRow"("symbol", "timeframe", "timestamp");

-- CreateIndex
CREATE INDEX "ModelRun_symbol_timeframe_idx" ON "ModelRun"("symbol", "timeframe");

-- CreateIndex
CREATE INDEX "Prediction_modelRunId_idx" ON "Prediction"("modelRunId");

-- CreateIndex
CREATE INDEX "Prediction_timestamp_idx" ON "Prediction"("timestamp");

-- CreateIndex
CREATE INDEX "BacktestRun_modelRunId_idx" ON "BacktestRun"("modelRunId");

-- CreateIndex
CREATE INDEX "TradeLog_backtestId_idx" ON "TradeLog"("backtestId");

-- CreateIndex
CREATE INDEX "TradeLog_timestamp_idx" ON "TradeLog"("timestamp");

-- CreateIndex
CREATE INDEX "PipelineRun_symbol_timeframe_idx" ON "PipelineRun"("symbol", "timeframe");

-- CreateIndex
CREATE INDEX "PipelineRun_status_idx" ON "PipelineRun"("status");

-- CreateIndex
CREATE INDEX "DataHealthSnapshot_symbol_timeframe_idx" ON "DataHealthSnapshot"("symbol", "timeframe");

-- CreateIndex
CREATE INDEX "DataHealthSnapshot_createdAt_idx" ON "DataHealthSnapshot"("createdAt");

-- CreateIndex
CREATE INDEX "RegimeState_symbol_timeframe_idx" ON "RegimeState"("symbol", "timeframe");

-- CreateIndex
CREATE UNIQUE INDEX "RegimeState_symbol_timeframe_timestamp_key" ON "RegimeState"("symbol", "timeframe", "timestamp");

-- CreateIndex
CREATE INDEX "VolatilityForecast_symbol_timeframe_idx" ON "VolatilityForecast"("symbol", "timeframe");

-- CreateIndex
CREATE INDEX "VolatilityForecast_timestamp_idx" ON "VolatilityForecast"("timestamp");
