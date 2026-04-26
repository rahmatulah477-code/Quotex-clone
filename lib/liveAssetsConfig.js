// Live asset configuration (separate file to avoid circular imports).
// Maps internal symbol keys to Finnhub symbol formats.

export const LIVE_ASSETS = {
  // Crypto via Binance (real-time WS on Finnhub free tier)
  BTCUSDT_LIVE: { fhSymbol: 'BINANCE:BTCUSDT', name: 'Bitcoin', display: 'BTC/USDT', decimals: 2, payout: 0.85, kind: 'crypto' },
  ETHUSDT_LIVE: { fhSymbol: 'BINANCE:ETHUSDT', name: 'Ethereum', display: 'ETH/USDT', decimals: 2, payout: 0.85, kind: 'crypto' },
  SOLUSDT_LIVE: { fhSymbol: 'BINANCE:SOLUSDT', name: 'Solana', display: 'SOL/USDT', decimals: 3, payout: 0.80, kind: 'crypto' },
  BNBUSDT_LIVE: { fhSymbol: 'BINANCE:BNBUSDT', name: 'BNB', display: 'BNB/USDT', decimals: 2, payout: 0.80, kind: 'crypto' },

  // US stocks
  AAPL_LIVE: { fhSymbol: 'AAPL', name: 'Apple Inc.', display: 'AAPL', decimals: 2, payout: 0.78, kind: 'stock' },
  TSLA_LIVE: { fhSymbol: 'TSLA', name: 'Tesla Inc.', display: 'TSLA', decimals: 2, payout: 0.78, kind: 'stock' },
  MSFT_LIVE: { fhSymbol: 'MSFT', name: 'Microsoft Corp.', display: 'MSFT', decimals: 2, payout: 0.78, kind: 'stock' },
  NVDA_LIVE: { fhSymbol: 'NVDA', name: 'NVIDIA Corp.', display: 'NVDA', decimals: 2, payout: 0.78, kind: 'stock' },

  // Forex (via REST polling on free tier)
  EURUSD_LIVE: { fhSymbol: 'OANDA:EUR_USD', name: 'EUR/USD', display: 'EUR/USD', decimals: 5, payout: 0.80, kind: 'forex' },
  GBPUSD_LIVE: { fhSymbol: 'OANDA:GBP_USD', name: 'GBP/USD', display: 'GBP/USD', decimals: 5, payout: 0.80, kind: 'forex' },
  USDJPY_LIVE: { fhSymbol: 'OANDA:USD_JPY', name: 'USD/JPY', display: 'USD/JPY', decimals: 3, payout: 0.80, kind: 'forex' },
  AUDUSD_LIVE: { fhSymbol: 'OANDA:AUD_USD', name: 'AUD/USD', display: 'AUD/USD', decimals: 5, payout: 0.80, kind: 'forex' },

  // Metals
  XAUUSD_LIVE: { fhSymbol: 'OANDA:XAU_USD', name: 'Gold Spot', display: 'XAU/USD', decimals: 3, payout: 0.85, kind: 'metal' },
};
