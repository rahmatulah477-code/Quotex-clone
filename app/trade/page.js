'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createChart, CandlestickSeries } from 'lightweight-charts';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, TrendingDown, ChevronDown, Bell, LogOut, Wallet, Settings,
  RefreshCw, ChevronUp, Plus, Minus, Clock, Activity, BarChart3, Shield, X, Check
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuLabel, DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import QuotexLogo from '@/components/QuotexLogo';
import { api, getStoredUser, setStoredUser, setToken } from '@/lib/api';
import { toast } from 'sonner';

const DURATIONS = [
  { v: 5, l: '5s' }, { v: 15, l: '15s' }, { v: 30, l: '30s' },
  { v: 60, l: '1m' }, { v: 180, l: '3m' }, { v: 300, l: '5m' }
];

const INTERVALS = [
  { v: 5, l: '5s' }, { v: 15, l: '15s' }, { v: 60, l: '1m' }
];

function fmtPrice(p, d = 5) {
  if (p === undefined || p === null || isNaN(p)) return '--';
  return Number(p).toFixed(d);
}

export default function TradeTerminal() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [assets, setAssets] = useState([]);
  const [asset, setAsset] = useState('XAUUSD');
  const [interval, setInterval_] = useState(5);
  const [decimals, setDecimals] = useState(3);
  const [payoutPct, setPayoutPct] = useState(0.85);
  const [livePrice, setLivePrice] = useState(null);

  const [duration, setDuration] = useState(60);
  const [amount, setAmount] = useState(10);

  const [activeTrades, setActiveTrades] = useState([]);
  const [history, setHistory] = useState([]);
  const [outcomePopup, setOutcomePopup] = useState(null);
  const seenClosedIds = useRef(new Set());

  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const lastBarRef = useRef(null);

  // ---------- Auth ----------
  useEffect(() => {
    const u = getStoredUser();
    if (!u) { router.push('/login'); return; }
    setUser(u);
    api.me().then(r => { setUser(r.user); setStoredUser(r.user); }).catch(() => {
      setToken(null); router.push('/login');
    });
  }, [router]);

  const refreshMe = async () => {
    try { const r = await api.me(); setUser(r.user); setStoredUser(r.user); } catch {}
  };

  // ---------- Assets ----------
  useEffect(() => {
    api.assets().then(r => setAssets(r.assets || [])).catch(() => {});
  }, []);

  // ---------- Chart setup ----------
  useEffect(() => {
    if (!chartContainerRef.current) return;
    const el = chartContainerRef.current;
    const rect = el.getBoundingClientRect();
    const chart = createChart(el, {
      width: Math.max(300, rect.width),
      height: Math.max(300, rect.height),
      layout: {
        background: { color: '#0c1015' },
        textColor: '#9aa6b8',
        fontSize: 11,
      },
      localization: { locale: 'en-US' },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: true,
        borderColor: 'rgba(255,255,255,0.06)',
        rightOffset: 12,
        barSpacing: 8,
      },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.06)' },
      crosshair: { mode: 1 },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#00b97a',
      downColor: '#ff5555',
      borderUpColor: '#00b97a',
      borderDownColor: '#ff5555',
      wickUpColor: '#00b97a',
      wickDownColor: '#ff5555',
    });
    chartRef.current = chart;
    seriesRef.current = series;

    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (cr && cr.width > 0 && cr.height > 0) {
        try { chart.resize(cr.width, cr.height); } catch {}
      }
    });
    ro.observe(el);
    // initial fit after mount
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      try { chart.resize(r.width, r.height); } catch {}
    }, 50);
    return () => { ro.disconnect(); chart.remove(); chartRef.current = null; seriesRef.current = null; };
  }, []);

  // ---------- Load candles when asset/interval changes ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await api.candles(asset, interval);
        if (cancelled) return;
        setDecimals(r.decimals);
        setPayoutPct(r.payout);
        if (seriesRef.current) {
          seriesRef.current.setData(r.candles);
          if (chartRef.current) chartRef.current.timeScale().fitContent();
        }
        lastBarRef.current = r.candles[r.candles.length - 1] || null;
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [asset, interval]);

  // ---------- Live polling: candles + price ----------
  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await api.candles(asset, interval);
        if (!stop && seriesRef.current) {
          // update the last candle, append new ones
          const last = lastBarRef.current;
          const incoming = r.candles;
          const lastIncoming = incoming[incoming.length - 1];
          if (last && lastIncoming && lastIncoming.time === last.time) {
            seriesRef.current.update(lastIncoming);
          } else {
            // there were one or more new candles; replace data set
            seriesRef.current.setData(incoming);
          }
          lastBarRef.current = lastIncoming;
          if (lastIncoming) setLivePrice(lastIncoming.close);
        }
      } catch {}
      timer = setTimeout(tick, 350);
    };
    tick();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [asset, interval]);

  // ---------- Trades polling ----------
  useEffect(() => {
    let stop = false;
    const poll = async () => {
      if (stop) return;
      try {
        const r = await api.myTrades('all');
        const open = r.trades.filter(t => t.status === 'open');
        const closed = r.trades.filter(t => t.status === 'closed');
        setActiveTrades(open);
        setHistory(closed.slice(0, 30));

        // detect newly resolved trades for popup
        for (const t of closed) {
          if (!seenClosedIds.current.has(t.id)) {
            seenClosedIds.current.add(t.id);
            // only show popup for trades that closed recently and were seen during this session
            const resolvedAt = t.resolvedAt ? new Date(t.resolvedAt).getTime() : 0;
            if (Date.now() - resolvedAt < 10_000) {
              setOutcomePopup(t);
              refreshMe();
            }
          }
        }
      } catch {}
      setTimeout(poll, 700);
    };
    poll();
    return () => { stop = true; };
  }, []);

  // ---------- Place trade ----------
  const placeTrade = async (direction) => {
    if (!user) return;
    try {
      const r = await api.placeTrade({ asset, direction, amount: Number(amount), durationSec: duration });
      setUser(r.user); setStoredUser(r.user);
      toast.success(`Trade Opened: ${direction.toUpperCase()} ${asset} for $${amount}`);
    } catch (e) { toast.error(e.message); }
  };

  const switchAccount = async (account) => {
    try {
      const r = await api.switchAccount(account);
      setUser(r.user); setStoredUser(r.user);
      toast.success(`Switched to ${account.toUpperCase()}`);
    } catch (e) { toast.error(e.message); }
  };

  const resetDemo = async () => {
    try { const r = await api.resetDemo(); setUser(r.user); setStoredUser(r.user); toast.success('Demo balance reset to $10,000'); }
    catch (e) { toast.error(e.message); }
  };

  const logout = () => { setToken(null); setStoredUser(null); router.push('/login'); };

  const balance = user ? (user.activeAccount === 'demo' ? user.demoBalance : user.liveBalance) : 0;
  const currentAsset = useMemo(() => assets.find(a => a.symbol === asset), [assets, asset]);
  const payoutAmount = useMemo(() => +(amount * (1 + payoutPct)).toFixed(2), [amount, payoutPct]);

  // ---------- Active trade overlays ----------
  const ChartOverlays = () => {
    const [tick, setTick] = useState(0);
    useEffect(() => { const id = setInterval(() => setTick(x => x + 1), 200); return () => clearInterval(id); }, []);
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return null;

    return (
      <div className="absolute inset-0 pointer-events-none">
        {activeTrades.filter(t => t.asset === asset).map(t => {
          const expSec = Math.floor(new Date(t.expiresAt).getTime() / 1000);
          const openSec = Math.floor(new Date(t.openedAt).getTime() / 1000);
          let entryY = null, expX = null, openX = null;
          try {
            entryY = series.priceToCoordinate(t.entryPrice);
            expX = chart.timeScale().timeToCoordinate(expSec);
            openX = chart.timeScale().timeToCoordinate(openSec);
          } catch {}
          const remaining = Math.max(0, Math.ceil((new Date(t.expiresAt).getTime() - Date.now()) / 1000));
          const live = livePrice || t.entryPrice;
          const winning = (t.direction === 'up' && live > t.entryPrice) || (t.direction === 'down' && live < t.entryPrice);
          const pnl = winning ? +(t.amount * payoutPct).toFixed(2) : -t.amount;
          return (
            <div key={t.id} className="absolute inset-0">
              {/* Entry horizontal line */}
              {entryY !== null && (
                <div className="absolute left-0 right-0 border-t border-dashed border-white/40" style={{ top: entryY }}>
                  <div className="absolute right-2 -translate-y-1/2 bg-white text-black text-[11px] font-bold px-1.5 py-0.5 rounded">
                    {fmtPrice(t.entryPrice, decimals)}
                  </div>
                </div>
              )}
              {/* Open vertical line */}
              {openX !== null && (
                <div className="absolute top-0 bottom-0 border-l border-dashed border-white/30" style={{ left: openX }} />
              )}
              {/* Expiration vertical line */}
              {expX !== null && (
                <>
                  <div className="absolute top-0 bottom-0 border-l border-dashed border-white/50" style={{ left: expX }} />
                  <div className="absolute -translate-x-1/2 -translate-y-full bg-[#11161e] border border-white/10 text-[11px] text-white px-2 py-1 rounded shadow-lg" style={{ left: expX, top: 18 }}>
                    {remaining}s
                  </div>
                </>
              )}
              {/* Floating P/L bubble */}
              {entryY !== null && expX !== null && (
                <div
                  className={`absolute -translate-y-1/2 px-2 py-1 rounded-md text-[11px] font-bold shadow-xl ${winning ? 'bg-[#00b97a] text-white glow-green' : 'bg-[#ff5555] text-white glow-red'}`}
                  style={{ left: Math.max(60, expX - 80), top: entryY }}
                >
                  {t.direction === 'up' ? '▲' : '▼'} {winning ? '+' : ''}{pnl.toFixed(2)}$
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // ---------- Render ----------
  return (
    <div className="h-screen w-screen bg-[#0c1015] text-white flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-4 h-14 border-b border-white/5 bg-[#0a0d12]">
        <div className="flex items-center gap-6">
          <QuotexLogo />
          <div className="hidden md:flex items-center gap-1 bg-gradient-to-r from-[#00b97a]/20 to-transparent border border-[#00b97a]/20 rounded-full px-3 py-1.5 text-xs">
            <span className="text-[#00b97a] font-bold">🚀 Get a 50% bonus on your deposit!</span>
            <span className="ml-2 px-1.5 py-0.5 bg-[#00b97a] text-white rounded text-[10px] font-bold">50%</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button size="icon" variant="ghost" className="text-white/60 hover:text-white relative">
            <Bell className="w-5 h-5"/>
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#ff5555] text-[10px] font-bold flex items-center justify-center">3</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 bg-[#11161e] hover:bg-[#161c26] border border-white/5 rounded-lg px-3 py-1.5">
                <div className="w-7 h-7 rounded-full bg-[#00b97a]/20 flex items-center justify-center">
                  <Wallet className="w-3.5 h-3.5 text-[#00b97a]"/>
                </div>
                <div className="text-left">
                  <div className="text-[10px] text-white/40 uppercase">{user?.activeAccount || 'demo'} account</div>
                  <div className="text-sm font-bold">${balance?.toFixed(2)}</div>
                </div>
                <ChevronDown className="w-4 h-4 text-white/40"/>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="bg-[#11161e] border-white/10 w-56" align="end">
              <DropdownMenuLabel>Switch account</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => switchAccount('demo')} className="cursor-pointer">
                <div className="flex justify-between w-full">
                  <span>Demo</span>
                  <span className="font-mono">${user?.demoBalance?.toFixed(2)}</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => switchAccount('live')} className="cursor-pointer">
                <div className="flex justify-between w-full">
                  <span>Live</span>
                  <span className="font-mono">${user?.liveBalance?.toFixed(2)}</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/5"/>
              <DropdownMenuItem onClick={resetDemo} className="cursor-pointer text-[#00b97a]">
                <RefreshCw className="w-4 h-4 mr-2"/> Reset demo to $10,000
              </DropdownMenuItem>
              {user?.role === 'admin' && (
                <DropdownMenuItem onClick={() => router.push('/admin')} className="cursor-pointer text-[#00b97a]">
                  <Shield className="w-4 h-4 mr-2"/> Admin panel
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={logout} className="cursor-pointer text-[#ff5555]">
                <LogOut className="w-4 h-4 mr-2"/> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button className="bg-[#00b97a] hover:bg-[#00a86d] font-semibold h-9">
            <Plus className="w-4 h-4 mr-1"/> Deposit
          </Button>
          <Button variant="ghost" className="bg-white/5 hover:bg-white/10 h-9">Withdrawal</Button>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left rail */}
        <aside className="w-16 border-r border-white/5 bg-[#0a0d12] flex flex-col items-center py-3 gap-2">
          {[
            { icon: BarChart3, label: 'Trade', active: true },
            { icon: Activity, label: 'Indicators' },
            { icon: Clock, label: 'History' },
            { icon: Settings, label: 'Settings' },
          ].map((it, i) => (
            <button key={i} className={`w-10 h-10 rounded-lg flex items-center justify-center ${it.active ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'text-white/40 hover:text-white hover:bg-white/5'}`} title={it.label}>
              <it.icon className="w-5 h-5"/>
            </button>
          ))}
        </aside>

        {/* Chart area */}
        <main className="flex-1 flex flex-col relative bg-[#0c1015]">
          {/* Asset header bar */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="bg-[#11161e] border border-white/10 rounded-lg px-3 py-2 flex items-center gap-3 hover:bg-[#161c26]">
                  <div className="text-left">
                    <div className="text-sm font-bold">{currentAsset?.symbol || asset}</div>
                    <div className="text-[10px] text-[#f0b90b] font-bold">{Math.round(payoutPct * 100)}%</div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-white/40"/>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-[#11161e] border-white/10 w-72" align="start">
                <DropdownMenuLabel>OTC Assets</DropdownMenuLabel>
                {assets.map(a => (
                  <DropdownMenuItem key={a.symbol} onClick={() => setAsset(a.symbol)} className="cursor-pointer flex justify-between">
                    <div>
                      <div className="text-sm font-semibold">{a.symbol}</div>
                      <div className="text-[10px] text-white/40">{a.name}</div>
                    </div>
                    <span className="text-xs text-[#f0b90b] font-bold">{Math.round(a.payout*100)}%</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="flex items-center gap-1 bg-[#11161e] border border-white/10 rounded-lg p-1">
              {INTERVALS.map(it => (
                <button
                  key={it.v}
                  onClick={() => setInterval_(it.v)}
                  className={`px-3 py-1 text-xs rounded font-semibold ${interval === it.v ? 'bg-[#00b97a] text-white' : 'text-white/50 hover:text-white'}`}
                >
                  {it.l}
                </button>
              ))}
            </div>

            <div className="bg-[#11161e] border border-white/10 rounded-lg px-3 py-2 text-xs text-white/60">
              Live: <span className="font-mono text-white font-bold">{fmtPrice(livePrice, decimals)}</span>
            </div>
          </div>

          <div ref={chartContainerRef} className="flex-1 relative" />
          <ChartOverlays />
        </main>

        {/* Right panel */}
        <aside className="w-80 border-l border-white/5 bg-[#0a0d12] flex flex-col">
          <div className="p-4 border-b border-white/5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-xs text-white/40">Asset</div>
                <div className="text-lg font-bold">{asset} <span className="text-xs text-white/40">(OTC)</span></div>
              </div>
              <div className="text-[#f0b90b] font-bold text-lg">{Math.round(payoutPct*100)}%</div>
            </div>

            {/* Time picker */}
            <div className="bg-[#11161e] rounded-lg p-3 border border-white/5 mb-3">
              <div className="text-[10px] uppercase text-white/40 mb-1.5">Time</div>
              <div className="flex items-center justify-between">
                <button onClick={() => { const i = DURATIONS.findIndex(d => d.v === duration); if (i > 0) setDuration(DURATIONS[i-1].v); }} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Minus className="w-4 h-4"/>
                </button>
                <div className="font-mono text-lg font-bold">
                  {Math.floor(duration/60).toString().padStart(2,'0')}:{(duration%60).toString().padStart(2,'0')}
                </div>
                <button onClick={() => { const i = DURATIONS.findIndex(d => d.v === duration); if (i < DURATIONS.length-1) setDuration(DURATIONS[i+1].v); }} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Plus className="w-4 h-4"/>
                </button>
              </div>
              <div className="flex gap-1 mt-2">
                {DURATIONS.map(d => (
                  <button key={d.v} onClick={() => setDuration(d.v)} className={`flex-1 text-[10px] py-1 rounded ${duration === d.v ? 'bg-[#00b97a] text-white' : 'bg-white/5 text-white/50 hover:text-white'}`}>
                    {d.l}
                  </button>
                ))}
              </div>
            </div>

            {/* Investment */}
            <div className="bg-[#11161e] rounded-lg p-3 border border-white/5 mb-3">
              <div className="text-[10px] uppercase text-white/40 mb-1.5">Investment</div>
              <div className="flex items-center gap-2">
                <button onClick={() => setAmount(a => Math.max(1, a - 1))} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Minus className="w-4 h-4"/>
                </button>
                <Input type="number" value={amount} onChange={e => setAmount(Math.max(1, Number(e.target.value)))} className="bg-transparent border-none text-center font-bold text-lg flex-1" />
                <button onClick={() => setAmount(a => a + 1)} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Plus className="w-4 h-4"/>
                </button>
              </div>
              <div className="flex gap-1 mt-2">
                {[1, 10, 50, 100, 500].map(v => (
                  <button key={v} onClick={() => setAmount(v)} className="flex-1 text-[10px] py-1 rounded bg-white/5 hover:bg-white/10 text-white/60">${v}</button>
                ))}
              </div>
            </div>

            {/* Payout */}
            <div className="flex justify-between text-sm mb-3 px-1">
              <span className="text-white/50">Payout</span>
              <span className="font-bold text-[#00b97a]">${payoutAmount.toFixed(2)}</span>
            </div>

            <div className="space-y-2">
              <Button onClick={() => placeTrade('up')} className="w-full h-12 bg-[#00b97a] hover:bg-[#00a86d] font-bold text-base">
                Up <TrendingUp className="w-4 h-4 ml-2"/>
              </Button>
              <Button onClick={() => placeTrade('down')} className="w-full h-12 bg-[#ff5555] hover:bg-[#ee4444] font-bold text-base">
                Down <TrendingDown className="w-4 h-4 ml-2"/>
              </Button>
            </div>
          </div>

          {/* Active trades & history */}
          <div className="flex-1 overflow-hidden flex flex-col">
            <div className="px-4 pt-3 pb-2 flex justify-between text-xs">
              <span className="text-white/50">Trades <span className="text-white font-bold">{activeTrades.length}</span></span>
              <span className="text-white/50">History <span className="text-white font-bold">{history.length}</span></span>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin px-3 pb-3 space-y-2">
              {activeTrades.length === 0 && history.length === 0 ? (
                <div className="text-center text-white/30 text-xs py-12 border border-dashed border-white/5 rounded-lg">
                  You don't have a trade history yet.
                  <br/>Open a trade using the form above.
                </div>
              ) : (
                <>
                  {activeTrades.map(t => <TradeRow key={t.id} t={t} live={livePrice} pct={payoutPct} active />)}
                  {history.map(t => <TradeRow key={t.id} t={t} pct={payoutPct} />)}
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Outcome popup */}
      <Dialog open={!!outcomePopup} onOpenChange={(o) => !o && setOutcomePopup(null)}>
        <DialogContent className="bg-[#11161e] border-white/10 max-w-sm">
          <DialogTitle className="sr-only">Trade Result</DialogTitle>
          {outcomePopup && (
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-6">
              <div className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-4 ${outcomePopup.outcome === 'win' ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'bg-[#ff5555]/20 text-[#ff5555]'}`}>
                {outcomePopup.outcome === 'win' ? <Check className="w-10 h-10"/> : <X className="w-10 h-10"/>}
              </div>
              <div className="text-xs uppercase tracking-widest text-white/40 mb-2">Result</div>
              <div className={`text-4xl font-extrabold mb-3 ${outcomePopup.outcome === 'win' ? 'text-[#00b97a]' : 'text-[#ff5555]'}`}>
                {outcomePopup.outcome === 'win' ? '+' : ''}${outcomePopup.pnl?.toFixed(2)}
              </div>
              <div className="text-sm text-white/60 mb-4">
                {outcomePopup.asset} · {outcomePopup.direction.toUpperCase()} · ${outcomePopup.amount}
              </div>
              <div className="bg-[#0c1015] rounded-lg p-3 text-xs text-white/50 grid grid-cols-2 gap-2">
                <div>Entry <div className="text-white font-mono">{fmtPrice(outcomePopup.entryPrice, decimals)}</div></div>
                <div>Close <div className="text-white font-mono">{fmtPrice(outcomePopup.closePrice, decimals)}</div></div>
              </div>
              <Button onClick={() => setOutcomePopup(null)} className="w-full mt-5 bg-[#00b97a] hover:bg-[#00a86d]">Continue Trading</Button>
            </motion.div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TradeRow({ t, live, pct = 0.85, active }) {
  const winning = active
    ? (t.direction === 'up' && (live || 0) > t.entryPrice) || (t.direction === 'down' && (live || 0) < t.entryPrice)
    : t.outcome === 'win';
  const pnlNow = active ? (winning ? +(t.amount * pct).toFixed(2) : -t.amount) : t.pnl;
  const remaining = active ? Math.max(0, Math.ceil((new Date(t.expiresAt).getTime() - Date.now()) / 1000)) : 0;
  return (
    <div className="bg-[#11161e] border border-white/5 rounded-lg p-3 text-xs">
      <div className="flex justify-between items-start mb-1">
        <div className="font-bold">{t.asset}</div>
        <div className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${t.direction === 'up' ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'bg-[#ff5555]/20 text-[#ff5555]'}`}>
          {t.direction === 'up' ? '▲' : '▼'} {t.direction.toUpperCase()}
        </div>
      </div>
      <div className="flex justify-between text-white/50 mb-1">
        <span>${t.amount}</span>
        {active ? <span className="text-[#f0b90b] font-mono">{remaining}s</span> : <span>{t.outcome?.toUpperCase()}</span>}
      </div>
      <div className={`flex justify-between text-sm font-bold ${winning ? 'text-[#00b97a]' : 'text-[#ff5555]'}`}>
        <span>P/L</span>
        <span>{winning ? '+' : ''}${pnlNow?.toFixed?.(2) ?? '0.00'}</span>
      </div>
    </div>
  );
}
