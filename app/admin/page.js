'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Shield, Users, Activity, Target, AlertTriangle, Check, X, RefreshCw,
  TrendingUp, TrendingDown, LogOut, Wallet, Zap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import QuotexLogo from '@/components/QuotexLogo';
import { api, getStoredUser, setStoredUser, setToken } from '@/lib/api';
import { toast } from 'sonner';

export default function AdminPanel() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [openTrades, setOpenTrades] = useState([]);
  const [closedTrades, setClosedTrades] = useState([]);
  const [pendingDeposits, setPendingDeposits] = useState([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState([]);
  const [stats, setStats] = useState({});
  const [settings, setSettings] = useState({ winRatio: 0.2, payoutRate: 1.8 });
  const [tab, setTab] = useState('trades');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const u = getStoredUser();
    if (!u) { router.push('/login'); return; }
    if (u.role !== 'admin') { router.push('/trade'); return; }
    setUser(u);
  }, [router]);

  const refresh = async () => {
    try {
      const [a, b, c, s, st, dep, wd] = await Promise.all([
        api.adminUsers(),
        api.adminTrades('open'),
        api.adminTrades('closed'),
        api.getSettings(),
        api.adminStats(),
        api.adminDeposits('pending'),
        api.adminWithdrawals('pending'),
      ]);
      setUsers(a.users || []);
      setOpenTrades(b.trades || []);
      setClosedTrades((c.trades || []).slice(0, 50));
      setSettings(s.settings || { winRatio: 0.2, payoutRate: 1.8 });
      setStats(st || {});
      setPendingDeposits(dep.deposits || []);
      setPendingWithdrawals(wd.withdrawals || []);
    } catch (e) { toast.error(e.message); }
  };

  useEffect(() => {
    if (!user) return;
    refresh();
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, [user]);

  const force = async (id, outcome) => {
    try {
      await api.forceTrade(id, outcome);
      toast.success(outcome ? `Trade marked as FORCE ${outcome.toUpperCase()}` : 'Override removed');
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const saveSettings = async (next) => {
    setLoading(true);
    try {
      const r = await api.setSettings(next);
      setSettings(r.settings);
      toast.success('Settings updated');
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  };

  const adjustBalance = async (uid, account, delta) => {
    try {
      const r = await api.adminBalance(uid, account, delta);
      toast.success('Balance adjusted');
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const handleDeposit = async (id, action) => {
    try {
      if (action === 'approve') await api.approveDeposit(id);
      else await api.rejectDeposit(id);
      toast.success(`Deposit ${action}d`);
      refresh();
    } catch (e) { toast.error(e.message); }
  };
  const handleWithdrawal = async (id, action) => {
    try {
      if (action === 'approve') await api.approveWithdrawal(id);
      else await api.rejectWithdrawal(id);
      toast.success(`Withdrawal ${action}d`);
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const logout = () => { setToken(null); setStoredUser(null); router.push('/login'); };

  const houseEdge = Math.round((1 - (settings.winRatio ?? 0.2)) * 100);

  return (
    <div className="min-h-screen bg-[#0c1015] text-white">
      <header className="border-b border-white/5 bg-[#0a0d12] px-4 h-14 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <QuotexLogo />
          <Badge className="bg-[#ff5555]/20 text-[#ff5555] border-[#ff5555]/30">
            <Shield className="w-3 h-3 mr-1"/> ADMIN CONTROL PANEL
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => router.push('/trade')} className="text-white/70 hover:text-white">
            <Activity className="w-4 h-4 mr-2"/> Go to terminal
          </Button>
          <Button variant="ghost" onClick={refresh} className="text-white/70 hover:text-white">
            <RefreshCw className="w-4 h-4 mr-2"/> Refresh
          </Button>
          <Button variant="ghost" onClick={logout} className="text-[#ff5555]">
            <LogOut className="w-4 h-4 mr-2"/> Logout
          </Button>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6 max-w-[1400px]">
        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          <StatCard icon={Users} label="Users" value={stats.totalUsers || 0} color="#00b97a"/>
          <StatCard icon={Activity} label="Open trades" value={stats.openTrades || 0} color="#f0b90b"/>
          <StatCard icon={Check} label="Wins" value={stats.wins || 0} color="#00b97a"/>
          <StatCard icon={X} label="Losses" value={stats.losses || 0} color="#ff5555"/>
          <StatCard icon={Target} label="House Edge" value={`${houseEdge}%`} color="#a855f7"/>
        </div>

        {/* Settings panel */}
        <Card className="bg-[#11161e] border-white/5 mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-[#00b97a]"/> Market Maker Controls
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-sm text-white/70">User Win Ratio (probability of allowing natural wins)</label>
                  <span className="font-mono font-bold text-[#00b97a]">{Math.round((settings.winRatio ?? 0.2) * 100)}%</span>
                </div>
                <Slider
                  value={[(settings.winRatio ?? 0.2) * 100]}
                  onValueChange={(v) => setSettings(s => ({ ...s, winRatio: v[0] / 100 }))}
                  onValueCommit={(v) => saveSettings({ winRatio: v[0] / 100 })}
                  min={0} max={100} step={1}
                />
                <div className="flex justify-between text-[10px] text-white/40 mt-1">
                  <span>House edge 100%</span>
                  <span>Fair 50%</span>
                  <span>User edge 100%</span>
                </div>
                <p className="text-xs text-white/50 mt-3 leading-relaxed">
                  Lower = more losses for users. Last-second wedge automatically triggers when the engine forces a flip.
                </p>
              </div>

              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-sm text-white/70">Payout Multiplier</label>
                  <span className="font-mono font-bold text-[#00b97a]">{Number(settings.payoutRate ?? 1.8).toFixed(2)}x</span>
                </div>
                <Slider
                  value={[Number(settings.payoutRate ?? 1.8) * 100]}
                  onValueChange={(v) => setSettings(s => ({ ...s, payoutRate: v[0] / 100 }))}
                  onValueCommit={(v) => saveSettings({ payoutRate: v[0] / 100 })}
                  min={100} max={300} step={5}
                />
                <p className="text-xs text-white/50 mt-3 leading-relaxed">
                  Effective payout on a winning trade. 1.80x means $10 stake returns $18 (profit $8).
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="bg-[#11161e] border border-white/5">
            <TabsTrigger value="trades">Open Trades ({openTrades.length})</TabsTrigger>
            <TabsTrigger value="history">Recent History ({closedTrades.length})</TabsTrigger>
            <TabsTrigger value="users">Users ({users.length})</TabsTrigger>
            <TabsTrigger value="deposits">
              Deposits {pendingDeposits.length > 0 && <span className="ml-1 px-1.5 rounded-full bg-[#f0b90b] text-black text-[10px] font-bold">{pendingDeposits.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="withdrawals">
              Withdrawals {pendingWithdrawals.length > 0 && <span className="ml-1 px-1.5 rounded-full bg-[#ff5555] text-white text-[10px] font-bold">{pendingWithdrawals.length}</span>}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="trades" className="mt-4">
            <Card className="bg-[#11161e] border-white/5">
              <CardContent className="p-0">
                <TradesTable trades={openTrades} onForce={force} live />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            <Card className="bg-[#11161e] border-white/5">
              <CardContent className="p-0">
                <TradesTable trades={closedTrades} closed />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="users" className="mt-4">
            <Card className="bg-[#11161e] border-white/5">
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#0a0d12] text-white/50 text-xs uppercase">
                    <tr>
                      <th className="text-left p-3">Email</th>
                      <th className="text-left p-3">Role</th>
                      <th className="text-right p-3">Demo</th>
                      <th className="text-right p-3">Live</th>
                      <th className="text-right p-3">Active</th>
                      <th className="text-right p-3">Adjust</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <tr key={u.id} className="border-t border-white/5">
                        <td className="p-3 font-medium">{u.email}</td>
                        <td className="p-3">
                          <Badge className={u.role === 'admin' ? 'bg-[#ff5555]/20 text-[#ff5555]' : 'bg-white/5 text-white/70'}>{u.role}</Badge>
                        </td>
                        <td className="p-3 text-right font-mono">${u.demoBalance?.toFixed(2)}</td>
                        <td className="p-3 text-right font-mono">${u.liveBalance?.toFixed(2)}</td>
                        <td className="p-3 text-right text-xs text-white/50">{u.activeAccount}</td>
                        <td className="p-3 text-right">
                          <div className="flex gap-1 justify-end">
                            <Button size="sm" variant="outline" className="h-7 text-xs border-white/10" onClick={() => adjustBalance(u.id, 'live', 100)}>+$100 Live</Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs border-white/10" onClick={() => adjustBalance(u.id, 'live', -100)}>-$100 Live</Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="deposits" className="mt-4">
            <Card className="bg-[#11161e] border-white/5">
              <CardContent className="p-0">
                <PaymentTable items={pendingDeposits} type="deposit" onAction={handleDeposit} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="withdrawals" className="mt-4">
            <Card className="bg-[#11161e] border-white/5">
              <CardContent className="p-0">
                <PaymentTable items={pendingWithdrawals} type="withdrawal" onAction={handleWithdrawal} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-[#11161e] border border-white/5 rounded-xl p-4">
      <div className="flex items-center gap-2 text-white/50 text-xs mb-1">
        <Icon className="w-3.5 h-3.5" style={{ color }}/> {label}
      </div>
      <div className="text-2xl font-extrabold" style={{ color }}>{value}</div>
    </div>
  );
}

function PaymentTable({ items, type, onAction }) {
  if (!items?.length) {
    return <div className="text-white/40 text-sm text-center py-12">No pending {type} requests.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-[#0a0d12] text-white/50 text-xs uppercase">
          <tr>
            <th className="text-left p-3">Created</th>
            <th className="text-left p-3">User</th>
            <th className="text-left p-3">Method</th>
            <th className="text-left p-3">Details</th>
            <th className="text-right p-3">Amount</th>
            <th className="text-right p-3">Action</th>
          </tr>
        </thead>
        <tbody>
          {items.map(it => (
            <tr key={it.id} className="border-t border-white/5">
              <td className="p-3 text-xs text-white/60">{new Date(it.createdAt).toLocaleString()}</td>
              <td className="p-3 text-xs">{it.userEmail}</td>
              <td className="p-3 font-bold">{it.method}</td>
              <td className="p-3 text-xs text-white/60 font-mono max-w-[300px] truncate">
                {Object.entries(it.methodData || {}).map(([k, v]) => `${k}=${v}`).join(' · ') || '—'}
              </td>
              <td className="p-3 text-right font-mono font-bold">${Number(it.amount).toFixed(2)}</td>
              <td className="p-3 text-right">
                <div className="flex gap-1 justify-end">
                  <Button size="sm" className="h-7 px-2 text-xs bg-[#00b97a] hover:bg-[#00a86d]" onClick={() => onAction(it.id, 'approve')}>Approve</Button>
                  <Button size="sm" className="h-7 px-2 text-xs bg-[#ff5555] hover:bg-[#ee4444]" onClick={() => onAction(it.id, 'reject')}>Reject</Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TradesTable({ trades, onForce, live, closed }) {
  if (!trades?.length) {
    return <div className="text-white/40 text-sm text-center py-12">No trades to show.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-[#0a0d12] text-white/50 text-xs uppercase">
          <tr>
            <th className="text-left p-3">User</th>
            <th className="text-left p-3">Asset</th>
            <th className="text-left p-3">Direction</th>
            <th className="text-right p-3">Stake</th>
            <th className="text-right p-3">Entry</th>
            {closed && <th className="text-right p-3">Close</th>}
            {live && <th className="text-right p-3">Expires</th>}
            {closed && <th className="text-right p-3">Result</th>}
            {closed && <th className="text-right p-3">P/L</th>}
            {live && <th className="text-right p-3">Override</th>}
            {live && <th className="text-right p-3">Force</th>}
          </tr>
        </thead>
        <tbody>
          {trades.map(t => {
            const remaining = Math.max(0, Math.ceil((new Date(t.expiresAt).getTime() - Date.now()) / 1000));
            return (
              <tr key={t.id} className="border-t border-white/5 hover:bg-white/2">
                <td className="p-3 text-xs">{t.userEmail}</td>
                <td className="p-3 font-bold">{t.asset}</td>
                <td className="p-3">
                  {t.direction === 'up'
                    ? <span className="text-[#00b97a] font-bold flex items-center gap-1"><TrendingUp className="w-3 h-3"/> UP</span>
                    : <span className="text-[#ff5555] font-bold flex items-center gap-1"><TrendingDown className="w-3 h-3"/> DOWN</span>}
                </td>
                <td className="p-3 text-right font-mono">${t.amount}</td>
                <td className="p-3 text-right font-mono">{t.entryPrice?.toFixed?.(5)}</td>
                {closed && <td className="p-3 text-right font-mono">{t.closePrice?.toFixed?.(5)}</td>}
                {live && <td className="p-3 text-right text-[#f0b90b] font-mono">{remaining}s</td>}
                {closed && (
                  <td className="p-3 text-right">
                    <Badge className={t.outcome === 'win' ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'bg-[#ff5555]/20 text-[#ff5555]'}>
                      {t.outcome?.toUpperCase()}
                      {t.wedgeApplied && <Zap className="w-3 h-3 ml-1"/>}
                    </Badge>
                  </td>
                )}
                {closed && (
                  <td className={`p-3 text-right font-mono font-bold ${t.pnl >= 0 ? 'text-[#00b97a]' : 'text-[#ff5555]'}`}>
                    {t.pnl >= 0 ? '+' : ''}${t.pnl?.toFixed?.(2)}
                  </td>
                )}
                {live && (
                  <td className="p-3 text-right">
                    {t.forceOutcome ? (
                      <Badge className={t.forceOutcome === 'win' ? 'bg-[#00b97a]/20 text-[#00b97a]' : 'bg-[#ff5555]/20 text-[#ff5555]'}>
                        FORCE {t.forceOutcome.toUpperCase()}
                      </Badge>
                    ) : <span className="text-white/30 text-xs">none</span>}
                  </td>
                )}
                {live && (
                  <td className="p-3">
                    <div className="flex gap-1 justify-end">
                      <Button size="sm" className="h-7 px-2 text-xs bg-[#00b97a] hover:bg-[#00a86d]" onClick={() => onForce(t.id, 'win')}>WIN</Button>
                      <Button size="sm" className="h-7 px-2 text-xs bg-[#ff5555] hover:bg-[#ee4444]" onClick={() => onForce(t.id, 'loss')}>LOSS</Button>
                      {t.forceOutcome && (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs border-white/10" onClick={() => onForce(t.id, '')}>
                          <X className="w-3 h-3"/>
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
