// In-memory OTC price engine using Geometric Brownian Motion.
// Generates sub-second ticks for multiple synthetic assets, aggregates candles,
// and applies hidden support/resistance bias for more realistic chart patterns.

const ASSET_DEFS = {
  XAUUSD: { name: 'Gold (OTC)', price: 2350.0, vol: 0.18, drift: 0.0, decimals: 3, payout: 0.85 },
  EURUSD: { name: 'EUR/USD (OTC)', price: 1.0850, vol: 0.08, drift: 0.0, decimals: 5, payout: 0.80 },
  GBPUSD: { name: 'GBP/USD (OTC)', price: 1.2650, vol: 0.09, drift: 0.0, decimals: 5, payout: 0.80 },
  USDJPY: { name: 'USD/JPY (OTC)', price: 156.50, vol: 0.10, drift: 0.0, decimals: 3, payout: 0.80 },
  AUDJPY: { name: 'AUD/JPY (OTC)', price: 103.50, vol: 0.10, drift: 0.0, decimals: 3, payout: 0.77 },
  BTCUSD: { name: 'Bitcoin (OTC)', price: 67500, vol: 0.55, drift: 0.0, decimals: 2, payout: 0.85 },
  ETHUSD: { name: 'Ethereum (OTC)', price: 3450, vol: 0.65, drift: 0.0, decimals: 2, payout: 0.85 },
  AAPL:   { name: 'Apple (OTC)', price: 195.5, vol: 0.25, drift: 0.0, decimals: 2, payout: 0.78 }
};

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function initState() {
  const state = {};
  for (const [k, def] of Object.entries(ASSET_DEFS)) {
    state[k] = {
      symbol: k,
      name: def.name,
      price: def.price,
      basePrice: def.price,
      vol: def.vol,
      drift: def.drift,
      decimals: def.decimals,
      payout: def.payout,
      // hidden support/resistance bands (~+-0.6%)
      support: def.price * 0.994,
      resistance: def.price * 1.006,
      candles: { 5: [], 15: [], 60: [] }, // seconds
      currentCandle: { 5: null, 15: null, 60: null },
      pendingNudge: 0, // applied as relative spike on next ticks
      nudgeTicksLeft: 0,
      tickHistory: [] // rolling list of recent {t, price}
    };
    // pre-warm with 80 candles per interval so chart isn't empty
    const now = Date.now();
    for (const interval of [5, 15, 60]) {
      let p = def.price;
      const arr = state[k].candles[interval];
      for (let i = 80; i > 0; i--) {
        const tStart = Math.floor((now - i * interval * 1000) / (interval * 1000)) * (interval * 1000);
        const o = p;
        let h = o, l = o, c = o;
        const ticks = Math.max(2, interval * 4);
        for (let j = 0; j < ticks; j++) {
          const dt = (interval / ticks) / 86400;
          const z = randn();
          c = c * Math.exp((-0.5 * def.vol * def.vol) * dt + def.vol * Math.sqrt(dt) * z);
          if (c > h) h = c; if (c < l) l = c;
        }
        arr.push({ time: Math.floor(tStart / 1000), open: o, high: h, low: l, close: c });
        p = c;
      }
      state[k].price = p;
      state[k].support = p * 0.994;
      state[k].resistance = p * 1.006;
    }
  }
  return state;
}

if (!global.__priceEngine) {
  const state = initState();
  global.__priceEngine = { state, listeners: new Set(), tickIntervalMs: 250, started: false };
}

export function getEngine() { return global.__priceEngine; }
export function getState() { return global.__priceEngine.state; }
export function getAssets() {
  return Object.values(global.__priceEngine.state).map(s => ({
    symbol: s.symbol, name: s.name, price: s.price, decimals: s.decimals, payout: s.payout
  }));
}
export function getAsset(sym) { return global.__priceEngine.state[sym]; }
export function getCurrentPrice(sym) { return global.__priceEngine.state[sym]?.price; }

export function getCandles(sym, interval = 5) {
  const s = global.__priceEngine.state[sym];
  if (!s) return [];
  const arr = [...(s.candles[interval] || [])];
  if (s.currentCandle[interval]) arr.push(s.currentCandle[interval]);
  return arr;
}

// Force a price nudge over the next few ticks (used for last-second wedge)
export function injectNudge(sym, relativeMagnitude, direction = 'up', ticks = 4) {
  const s = global.__priceEngine.state[sym];
  if (!s) return;
  s.pendingNudge = (direction === 'up' ? 1 : -1) * Math.abs(relativeMagnitude) / ticks;
  s.nudgeTicksLeft = ticks;
}

function tickAsset(s, now) {
  const dt = 0.25 / 86400; // 250ms in days for annualized vol
  const z = randn();
  let mu = s.drift;

  // hidden support/resistance bias: 70% probability of reversal when crossing
  const bandFromCenter = (s.price - s.basePrice) / s.basePrice;
  if (s.price >= s.resistance && Math.random() < 0.7) {
    mu = -Math.abs(s.vol) * 0.5;
  } else if (s.price <= s.support && Math.random() < 0.7) {
    mu = Math.abs(s.vol) * 0.5;
  }
  // mean-reversion gentle pull toward base
  mu += -bandFromCenter * 0.5;

  let newPrice = s.price * Math.exp((mu - 0.5 * s.vol * s.vol) * dt + s.vol * Math.sqrt(dt) * z);

  if (s.nudgeTicksLeft > 0) {
    newPrice = newPrice * (1 + s.pendingNudge);
    s.nudgeTicksLeft -= 1;
    if (s.nudgeTicksLeft === 0) s.pendingNudge = 0;
  }

  s.price = newPrice;
  s.tickHistory.push({ t: now, price: newPrice });
  if (s.tickHistory.length > 200) s.tickHistory.shift();

  // update candles
  for (const interval of [5, 15, 60]) {
    const bucketTime = Math.floor(now / 1000 / interval) * interval; // seconds
    let cc = s.currentCandle[interval];
    if (!cc || cc.time !== bucketTime) {
      if (cc) {
        s.candles[interval].push(cc);
        if (s.candles[interval].length > 300) s.candles[interval].shift();
      }
      cc = { time: bucketTime, open: newPrice, high: newPrice, low: newPrice, close: newPrice };
      s.currentCandle[interval] = cc;
    } else {
      if (newPrice > cc.high) cc.high = newPrice;
      if (newPrice < cc.low) cc.low = newPrice;
      cc.close = newPrice;
    }
  }
}

export function startEngine() {
  const eng = global.__priceEngine;
  if (eng.started) return;
  eng.started = true;
  eng.timer = setInterval(() => {
    const now = Date.now();
    for (const s of Object.values(eng.state)) tickAsset(s, now);
    // Periodically refresh support/resistance levels
    if (now % 30000 < eng.tickIntervalMs) {
      for (const s of Object.values(eng.state)) {
        s.basePrice = s.price;
        s.support = s.price * (1 - (0.004 + Math.random() * 0.004));
        s.resistance = s.price * (1 + (0.004 + Math.random() * 0.004));
      }
    }
  }, eng.tickIntervalMs);
}
