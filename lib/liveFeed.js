// Finnhub live data feed.
//   - WebSocket for real-time crypto + stock trades
//   - REST polling for forex + metals (free tier limitation)
// Pushes ticks into priceEngine via onLiveTick.

import WebSocket from 'ws';
import { LIVE_ASSETS } from './liveAssetsConfig';
import { onLiveTick } from './priceEngine';

const TOKEN = process.env.FINNHUB_API_KEY || '';

async function fetchQuote(key) {
  const a = LIVE_ASSETS[key];
  if (!a) return;
  try {
    const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(a.fhSymbol)}&token=${TOKEN}`;
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json();
    if (data && typeof data.c === 'number' && data.c > 0) {
      onLiveTick(key, data.c, Date.now());
      return true;
    }
  } catch (e) { /* ignore */ }
  return false;
}

async function fetchForexFallback(key) {
  // Try forex/rates as fallback for OANDA forex/metal symbols
  const a = LIVE_ASSETS[key];
  if (!a) return false;
  const m = a.fhSymbol.match(/^OANDA:([A-Z]{3})_([A-Z]{3})$/);
  if (!m) return false;
  const base = m[1], target = m[2];
  try {
    const url = `https://finnhub.io/api/v1/forex/rates?base=${base}&token=${TOKEN}`;
    const res = await fetch(url, { cache: 'no-store' });
    const d = await res.json();
    if (d && d.quote && typeof d.quote[target] === 'number' && d.quote[target] > 0) {
      onLiveTick(key, d.quote[target], Date.now());
      return true;
    }
  } catch (e) { /* ignore */ }
  return false;
}

// Yahoo Finance unofficial chart endpoint - no auth needed.
// Used as fallback for forex/metals (Finnhub free tier doesn't cover them).
const YAHOO_SYMBOL_MAP = {
  EURUSD_LIVE: 'EURUSD=X',
  GBPUSD_LIVE: 'GBPUSD=X',
  USDJPY_LIVE: 'USDJPY=X',
  AUDUSD_LIVE: 'AUDUSD=X',
  XAUUSD_LIVE: 'XAUUSD=X',  // gold spot
};

async function fetchYahoo(key) {
  const ysym = YAHOO_SYMBOL_MAP[key];
  if (!ysym) return false;
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ysym}?interval=1m&range=1d`;
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; quotex-clone/1.0)' }
    });
    if (!res.ok) return false;
    const d = await res.json();
    const price = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (typeof price === 'number' && price > 0) {
      onLiveTick(key, price, Date.now());
      return true;
    }
  } catch (e) { /* ignore */ }
  return false;
}

async function seedAllPrices() {
  for (const key of Object.keys(LIVE_ASSETS)) {
    const ok = await fetchQuote(key);
    if (!ok) {
      const a = LIVE_ASSETS[key];
      if (a.kind === 'forex' || a.kind === 'metal') {
        // Yahoo Finance fallback (Finnhub free tier doesn't cover these)
        await fetchYahoo(key);
      }
    }
  }
}

async function pollLowFreqSymbols() {
  // Forex + metals via Yahoo (Finnhub free doesn't have them)
  for (const [key, a] of Object.entries(LIVE_ASSETS)) {
    if (a.kind === 'forex' || a.kind === 'metal') {
      await fetchYahoo(key);
    } else if (a.kind === 'stock') {
      // Less frequent for stocks
      if (Math.random() < 0.35) await fetchQuote(key);
    }
  }
}

function connectWS() {
  if (!TOKEN) {
    console.error('[liveFeed] FINNHUB_API_KEY missing, skipping WS');
    return;
  }
  let reconnectDelay = 1500;

  function open() {
    const ws = new WebSocket(`wss://ws.finnhub.io?token=${TOKEN}`);
    ws.on('open', () => {
      reconnectDelay = 1500;
      let count = 0;
      for (const a of Object.values(LIVE_ASSETS)) {
        try { ws.send(JSON.stringify({ type: 'subscribe', symbol: a.fhSymbol })); count++; } catch {}
      }
      console.log('[liveFeed] Finnhub WS open; subscribed to', count, 'symbols');
    });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'trade' && Array.isArray(msg.data)) {
          for (const tr of msg.data) {
            const entry = Object.entries(LIVE_ASSETS).find(([_, v]) => v.fhSymbol === tr.s);
            if (entry) onLiveTick(entry[0], tr.p, tr.t);
          }
        }
      } catch {}
    });
    ws.on('close', () => {
      console.log('[liveFeed] WS closed; reconnecting in', reconnectDelay, 'ms');
      setTimeout(open, reconnectDelay);
      reconnectDelay = Math.min(30000, reconnectDelay * 2);
    });
    ws.on('error', (e) => {
      console.error('[liveFeed] WS error', e?.message || e);
    });
    global.__finnhubWs = ws;
  }
  open();
}

export function startLiveFeed() {
  if (global.__liveFeedStarted) return;
  global.__liveFeedStarted = true;
  // 1) Seed initial prices
  seedAllPrices();
  // 2) WS for crypto/stocks
  connectWS();
  // 3) Polling fallback every 2s
  setInterval(pollLowFreqSymbols, 2000);
  // 4) Re-seed quotes every 30s in case any didn't get a value
  setInterval(seedAllPrices, 30000);
}
