'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  TrendingUp, TrendingDown, ChevronDown, Bell, LogOut, Wallet, Settings,
  RefreshCw, Plus, Minus, Clock, Activity, BarChart3, Shield, X, Check,
  Search, Globe, Zap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuLabel, DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import QuotexLogo from '@/components/QuotexLogo';
import OTCChart from '@/components/OTCChart';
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
  const [candles, setCandles] = useState([]);
  const [support, setSupport] = useState(null);
  const [resistance, setResistance] = useState(null);

  const [duration, setDuration] = useState(60);
  const [amount, setAmount] = useState(10);
  const [assetTab, setAssetTab] = useState('otc'); // 'otc' | 'live'
  const [search, setSearch] = useState('');

  const [activeTrades, setActiveTrades] = useState([]);
  const [history, setHistory] = useState([]);
  const [outcomePopup, setOutcomePopup] = useState(null);
  const seenClosedIds = useRef(new Set());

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

  // ---------- Asset list ----------
  useEffect(() => {
    const tick = async () => {
      try { const r = await api.assets(); setAssets(r.assets || []); } catch {}
    };
    tick();
    const id = setInterval(tick, 4000);
    return () => clearInterval(id);
  }, []);

  // ---------- Candles polling ----------
  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await api.candles(asset, interval);
        if (!stop) {
          setCandles(r.candles || []);
          setDecimals(r.decimals);
          setPayoutPct(r.payout);
          if (r.support) setSupport(r.support);
          if (r.resistance) setResistance(r.resistance);
        }
      } catch {}
      timer = setTimeout(tick, 350);
    };
    tick();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [asset, interval]);

  // ---------- SSE for sub-second price flicker ----------
  useEffect(() => {
    const es = new EventSource(`/api/stream/${asset}`);
    es.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.type === 'tick' || m.type === 'snapshot') {
          if (m.price && m.price > 0) setLivePrice(m.price);
        }
      } catch {}
    };
    es.onerror = () => { /* browser auto-reconnects */ };
    return () => es.close();
  }, [asset]);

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
        for (const t of closed) {
          if (!seenClosedIds.current.has(t.id)) {
            seenClosedIds.current.add(t.id);
            const ra = t.resolvedAt ? new Date(t.resolvedAt).getTime() : 0;
            if (Date.now() - ra < 12_000) {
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

  const filteredOTC = useMemo(() => assets.filter(a => a.kind === 'otc').filter(a =>
    !search || a.display.toLowerCase().includes(search.toLowerCase()) || a.symbol.toLowerCase().includes(search.toLowerCase())
  ), [assets, search]);
  const filteredLive = useMemo(() => assets.filter(a => a.kind === 'live').filter(a =>
    !search || a.display.toLowerCase().includes(search.toLowerCase()) || a.name.toLowerCase().includes(search.toLowerCase())
  ), [assets, search]);

  const visibleTrades = activeTrades.filter(t => t.asset === asset);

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
            <Bell className="w-5 h-5" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#ff5555] text-[10px] font-bold flex items-center justify-center">3</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 bg-[#11161e] hover:bg-[#161c26] border border-white/5 rounded-lg px-3 py-1.5">
                <div className="w-7 h-7 rounded-full bg-[#00b97a]/20 flex items-center justify-center">
                  <Wallet className="w-3.5 h-3.5 text-[#00b97a]" />
                </div>
                <div className="text-left">
                  <div className="text-[10px] text-white/40 uppercase">{user?.activeAccount || 'demo'} account</div>
                  <div className="text-sm font-bold">${balance?.toFixed(2)}</div>
                </div>
                <ChevronDown className="w-4 h-4 text-white/40" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="bg-[#11161e] border-white/10 w-56" align="end">
              <DropdownMenuLabel>Switch account</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => switchAccount('demo')}>
                <div className="flex justify-between w-full"><span>Demo</span><span className="font-mono">${user?.demoBalance?.toFixed(2)}</span></div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => switchAccount('live')}>
                <div className="flex justify-between w-full"><span>Live</span><span className="font-mono">${user?.liveBalance?.toFixed(2)}</span></div>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/5" />
              <DropdownMenuItem onClick={resetDemo} className="text-[#00b97a]">
                <RefreshCw className="w-4 h-4 mr-2" /> Reset demo to $10,000
              </DropdownMenuItem>
              {user?.role === 'admin' && (
                <DropdownMenuItem onClick={() => router.push('/admin')} className="text-[#00b97a]">
                  <Shield className="w-4 h-4 mr-2" /> Admin panel
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={logout} className="text-[#ff5555]">
                <LogOut className="w-4 h-4 mr-2" /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button className="bg-[#00b97a] hover:bg-[#00a86d] font-semibold h-9">
            <Plus className="w-4 h-4 mr-1" /> Deposit
          </Button>
          <Button variant="ghost" className="bg-white/5 hover:bg-white/10 h-9">Withdrawal</Button>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        <aside className="w-16 border-r border-white/5 bg-[#0a0d12] flex flex-col items-center py-3 gap-2">
          {[
            { icon: BarChart3, label: 'Trade', active: true },
            { icon: Activity, label: 'Indicators' },
            { icon: Clock, label: 'History' },
            { icon: Settings, label: 'Settings' },
          ].map((it, i) => (
            <button key={i} className={`w-10 h-10 rounded-lg flex items-center justify-center ${it.active ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'text-white/40 hover:text-white hover:bg-white/5'}`} title={it.label}>
              <it.icon className="w-5 h-5" />
            </button>
          ))}
        </aside>

        {/* Chart area */}
        <main className="flex-1 flex flex-col relative bg-[#0c1015]">
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="bg-[#11161e] border border-white/10 rounded-lg px-3 py-2 flex items-center gap-3 hover:bg-[#161c26] min-w-[170px]">
                  <div className="text-left flex-1">
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-bold">{currentAsset?.display || asset}</div>
                      {currentAsset?.kind === 'live' ? (
                        <span className="px-1 py-0.5 bg-[#ff5555]/20 text-[#ff5555] text-[9px] font-bold rounded uppercase animate-pulse">LIVE</span>
                      ) : (
                        <span className="px-1 py-0.5 bg-[#00b97a]/15 text-[#00b97a] text-[9px] font-bold rounded uppercase">OTC</span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#f0b90b] font-bold">{Math.round(payoutPct * 100)}% payout</div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-white/40" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-[#11161e] border-white/10 w-[360px] p-0" align="start">
                {/* Tabs */}
                <div className="flex border-b border-white/5">
                  <button
                    onClick={() => setAssetTab('otc')}
                    className={`flex-1 px-4 py-2.5 text-xs font-bold uppercase tracking-wider ${assetTab === 'otc' ? 'text-[#00b97a] border-b-2 border-[#00b97a]' : 'text-white/40'}`}
                  >
                    <Zap className="w-3 h-3 inline mr-1" /> OTC
                  </button>
                  <button
                    onClick={() => setAssetTab('live')}
                    className={`flex-1 px-4 py-2.5 text-xs font-bold uppercase tracking-wider ${assetTab === 'live' ? 'text-[#ff5555] border-b-2 border-[#ff5555]' : 'text-white/40'}`}
                  >
                    <Globe className="w-3 h-3 inline mr-1" /> LIVE MARKET
                  </button>
                </div>
                {/* Search */}
                <div className="p-2 border-b border-white/5">
                  <div className="flex items-center gap-2 bg-[#0c1015] border border-white/5 rounded px-2 py-1.5">
                    <Search className="w-3.5 h-3.5 text-white/30" />
                    <input
                      autoFocus
                      placeholder="Search asset..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="bg-transparent flex-1 text-xs outline-none text-white/80"
                    />
                  </div>
                </div>
                <div className="max-h-[360px] overflow-y-auto scrollbar-thin">
                  {(assetTab === 'otc' ? filteredOTC : filteredLive).map(a => (
                    <DropdownMenuItem
                      key={a.symbol}
                      onClick={() => { setAsset(a.symbol); setSearch(''); }}
                      className="flex justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <div>
                          <div className="text-sm font-semibold">{a.display}</div>
                          <div className="text-[10px] text-white/40">{a.name}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-mono">{a.price ? Number(a.price).toFixed(a.decimals) : '...'}</div>
                        <div className="text-[10px] text-[#f0b90b] font-bold">{Math.round(a.payout * 100)}%</div>
                      </div>
                    </DropdownMenuItem>
                  ))}
                  {(assetTab === 'otc' ? filteredOTC : filteredLive).length === 0 && (
                    <div className="text-white/30 text-xs text-center py-6">No assets found.</div>
                  )}
                </div>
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
              {currentAsset?.kind === 'live' ? 'Live ' : ''}price: <span className="font-mono text-white font-bold">{fmtPrice(livePrice, decimals)}</span>
            </div>
          </div>

          <div className="flex-1 relative">
            <OTCChart
              candles={candles}
              livePrice={livePrice}
              support={currentAsset?.kind === 'otc' ? support : null}
              resistance={currentAsset?.kind === 'otc' ? resistance : null}
              activeTrades={visibleTrades}
              decimals={decimals}
              intervalSec={interval}
              payoutPct={payoutPct}
            />
          </div>
        </main>

        {/* Right panel */}
        <aside className="w-80 border-l border-white/5 bg-[#0a0d12] flex flex-col">
          <div className="p-4 border-b border-white/5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-xs text-white/40 flex items-center gap-1">
                  Asset
                  {currentAsset?.kind === 'live' ? (
                    <span className="px-1 py-0.5 bg-[#ff5555]/20 text-[#ff5555] text-[8px] font-bold rounded animate-pulse">LIVE</span>
                  ) : (
                    <span className="px-1 py-0.5 bg-[#00b97a]/15 text-[#00b97a] text-[8px] font-bold rounded">OTC</span>
                  )}
                </div>
                <div className="text-lg font-bold">{currentAsset?.display || asset}</div>
              </div>
              <div className="text-[#f0b90b] font-bold text-lg">{Math.round(payoutPct * 100)}%</div>
            </div>

            <div className="bg-[#11161e] rounded-lg p-3 border border-white/5 mb-3">
              <div className="text-[10px] uppercase text-white/40 mb-1.5">Time</div>
              <div className="flex items-center justify-between">
                <button onClick={() => { const i = DURATIONS.findIndex(d => d.v === duration); if (i > 0) setDuration(DURATIONS[i - 1].v); }} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Minus className="w-4 h-4" />
                </button>
                <div className="font-mono text-lg font-bold">
                  {Math.floor(duration / 60).toString().padStart(2, '0')}:{(duration % 60).toString().padStart(2, '0')}
                </div>
                <button onClick={() => { const i = DURATIONS.findIndex(d => d.v === duration); if (i < DURATIONS.length - 1) setDuration(DURATIONS[i + 1].v); }} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Plus className="w-4 h-4" />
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

            <div className="bg-[#11161e] rounded-lg p-3 border border-white/5 mb-3">
              <div className="text-[10px] uppercase text-white/40 mb-1.5">Investment</div>
              <div className="flex items-center gap-2">
                <button onClick={() => setAmount(a => Math.max(1, a - 1))} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Minus className="w-4 h-4" />
                </button>
                <Input type="number" value={amount} onChange={e => setAmount(Math.max(1, Number(e.target.value)))} className="bg-transparent border-none text-center font-bold text-lg flex-1" />
                <button onClick={() => setAmount(a => a + 1)} className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/10 flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex gap-1 mt-2">
                {[1, 10, 50, 100, 500].map(v => (
                  <button key={v} onClick={() => setAmount(v)} className="flex-1 text-[10px] py-1 rounded bg-white/5 hover:bg-white/10 text-white/60">${v}</button>
                ))}
              </div>
            </div>

            <div className="flex justify-between text-sm mb-3 px-1">
              <span className="text-white/50">Payout</span>
              <span className="font-bold text-[#00b97a]">${payoutAmount.toFixed(2)}</span>
            </div>

            <div className="space-y-2">
              <Button onClick={() => placeTrade('up')} className="w-full h-12 bg-[#00b97a] hover:bg-[#00a86d] font-bold text-base">
                Up <TrendingUp className="w-4 h-4 ml-2" />
              </Button>
              <Button onClick={() => placeTrade('down')} className="w-full h-12 bg-[#ff5555] hover:bg-[#ee4444] font-bold text-base">
                Down <TrendingDown className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            <div className="px-4 pt-3 pb-2 flex justify-between text-xs">
              <span className="text-white/50">Trades <span className="text-white font-bold">{activeTrades.length}</span></span>
              <span className="text-white/50">History <span className="text-white font-bold">{history.length}</span></span>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin px-3 pb-3 space-y-2">
              {activeTrades.length === 0 && history.length === 0 ? (
                <div className="text-center text-white/30 text-xs py-12 border border-dashed border-white/5 rounded-lg">
                  You don&apos;t have a trade history yet.
                  <br />Open a trade using the form above.
                </div>
              ) : (
                <>
                  {activeTrades.map(t => <TradeRow key={t.id} t={t} live={t.asset === asset ? livePrice : null} pct={payoutPct} active />)}
                  {history.map(t => <TradeRow key={t.id} t={t} pct={payoutPct} />)}
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      <Dialog open={!!outcomePopup} onOpenChange={(o) => !o && setOutcomePopup(null)}>
        <DialogContent className="bg-[#11161e] border-white/10 max-w-sm">
          <DialogTitle className="sr-only">Trade Result</DialogTitle>
          {outcomePopup && (
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-6">
              <div className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-4 ${outcomePopup.outcome === 'win' ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'bg-[#ff5555]/20 text-[#ff5555]'}`}>
                {outcomePopup.outcome === 'win' ? <Check className="w-10 h-10" /> : <X className="w-10 h-10" />}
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
