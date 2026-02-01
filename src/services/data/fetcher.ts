/**
 * Candle Data Fetcher Service
 * 
 * Fetches OHLCV data from external APIs (Binance, CoinGecko)
 * and stores it in the database.
 */

import { API, TIMEFRAME_MS, type Timeframe } from "@/lib/constants";
import type { OHLCVCandle } from "@/types";

interface BinanceKline {
  0: number;  // Open time
  1: string;  // Open
  2: string;  // High
  3: string;  // Low
  4: string;  // Close
  5: string;  // Volume
  6: number;  // Close time
  7: string;  // Quote asset volume
  8: number;  // Number of trades
  9: string;  // Taker buy base asset volume
  10: string; // Taker buy quote asset volume
  11: string; // Ignore
}

/**
 * Maps our symbol names to Binance trading pairs
 */
const SYMBOL_MAP: Record<string, string> = {
  BTC: "BTCUSDT",
  ETH: "ETHUSDT",
};

/**
 * Maps our timeframe format to Binance interval format
 */
const INTERVAL_MAP: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1h": "1h",
  "4h": "4h",
  "1d": "1d",
};

/**
 * Fetch candles from Binance API
 */
export async function fetchCandlesFromBinance(
  symbol: string,
  timeframe: Timeframe,
  startTime?: Date,
  endTime?: Date,
  limit: number = 1000
): Promise<OHLCVCandle[]> {
  const binanceSymbol = SYMBOL_MAP[symbol];
  if (!binanceSymbol) {
    throw new Error(`Unknown symbol: ${symbol}`);
  }

  const params = new URLSearchParams({
    symbol: binanceSymbol,
    interval: INTERVAL_MAP[timeframe],
    limit: String(Math.min(limit, 1000)), // Binance max is 1000
  });

  if (startTime) {
    params.set("startTime", String(startTime.getTime()));
  }
  if (endTime) {
    params.set("endTime", String(endTime.getTime()));
  }

  const url = `${API.BINANCE.BASE_URL}${API.BINANCE.KLINES}?${params}`;
  
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Binance API error: ${response.status} ${response.statusText}`);
  }

  const data: BinanceKline[] = await response.json();

  return data.map((kline) => ({
    timestamp: new Date(kline[0]),
    open: parseFloat(kline[1]),
    high: parseFloat(kline[2]),
    low: parseFloat(kline[3]),
    close: parseFloat(kline[4]),
    volume: parseFloat(kline[5]),
  }));
}

/**
 * Fetch all historical candles in chunks
 * Handles pagination for large date ranges
 */
export async function fetchAllCandles(
  symbol: string,
  timeframe: Timeframe,
  startTime: Date,
  endTime: Date = new Date()
): Promise<OHLCVCandle[]> {
  const allCandles: OHLCVCandle[] = [];
  const intervalMs = TIMEFRAME_MS[timeframe];
  let currentStart = startTime;

  while (currentStart < endTime) {
    const candles = await fetchCandlesFromBinance(
      symbol,
      timeframe,
      currentStart,
      endTime,
      1000
    );

    if (candles.length === 0) break;

    allCandles.push(...candles);

    // Move start to after the last candle
    const lastCandle = candles[candles.length - 1];
    currentStart = new Date(lastCandle.timestamp.getTime() + intervalMs);

    // Rate limiting - be nice to the API
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return allCandles;
}
