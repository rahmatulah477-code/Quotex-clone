'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChevronRight, X, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// Quotex-style deposit method catalogue. Group icons rendered as colored letter chips.
const METHODS = [
  // Crypto
  { id: 'usdt_trc20', label: 'USDT (TRC-20)', min: 15, color: '#26a17b', initial: 'T', cat: ['popular', 'crypto'], fields: [{ k: 'wallet', label: 'Your TRC-20 wallet (for refund)', placeholder: 'TXyz...' }] },
  { id: 'usdt_bep20', label: 'USDT (BEP-20)', min: 20, color: '#f0b90b', initial: 'T', cat: ['popular', 'crypto'], fields: [{ k: 'wallet', label: 'Your BEP-20 wallet', placeholder: '0x...' }] },
  { id: 'usdt_erc20', label: 'USDT (ERC-20)', min: 50, color: '#627eea', initial: 'T', cat: ['crypto'], fields: [{ k: 'wallet', label: 'Your ERC-20 wallet', placeholder: '0x...' }] },
  { id: 'btc', label: 'Bitcoin (BTC)', min: 30, color: '#f7931a', initial: 'B', cat: ['crypto'], fields: [{ k: 'wallet', label: 'Your BTC wallet', placeholder: 'bc1...' }] },
  { id: 'eth', label: 'Ethereum (ETH)', min: 30, color: '#627eea', initial: 'E', cat: ['crypto'], fields: [{ k: 'wallet', label: 'Your ETH wallet', placeholder: '0x...' }] },
  { id: 'binance_pay', label: 'Binance Pay', min: 10, color: '#f0b90b', initial: 'B', cat: ['popular', 'crypto'], fields: [{ k: 'pay_id', label: 'Binance Pay ID', placeholder: '123456789' }] },
  // E-Pay (Pakistan-style)
  { id: 'jazzcash', label: 'JazzCash', min: 10, color: '#f57c00', initial: 'J', cat: ['popular', 'epay'], fields: [{ k: 'phone', label: 'JazzCash phone number', placeholder: '03XXXXXXXXX' }, { k: 'name', label: 'Account name', placeholder: 'Full name' }] },
  { id: 'jazzcash_p2c', label: 'Jazzcash (P2C)', min: 10, color: '#f57c00', initial: 'J', cat: ['popular', 'epay'], fields: [{ k: 'phone', label: 'JazzCash phone number', placeholder: '03XXXXXXXXX' }] },
  { id: 'easypaisa', label: 'EasyPaisa', min: 10, color: '#199750', initial: 'E', cat: ['popular', 'epay'], fields: [{ k: 'phone', label: 'EasyPaisa phone number', placeholder: '03XXXXXXXXX' }, { k: 'name', label: 'Account name', placeholder: 'Full name' }] },
  { id: 'easypaisa_p2c', label: 'EasyPaisa (P2C)', min: 10, color: '#199750', initial: 'E', cat: ['popular', 'epay'], fields: [{ k: 'phone', label: 'EasyPaisa phone number', placeholder: '03XXXXXXXXX' }] },
  { id: 'cashmaal', label: 'CashMaal', min: 10, color: '#7e57c2', initial: 'C', cat: ['epay'], fields: [{ k: 'phone', label: 'Phone number', placeholder: '03XXXXXXXXX' }] },
  // Banks
  { id: 'bank_transfer', label: 'Bank Transfer', min: 50, color: '#1565c0', initial: 'B', cat: ['banks'], fields: [{ k: 'iban', label: 'IBAN', placeholder: 'PK00 ABCD ...' }, { k: 'name', label: 'Account holder', placeholder: 'Full name' }] },
];

const CATEGORIES = [
  { id: 'popular', label: 'POPULAR', color: '#00b97a' },
  { id: 'epay', label: 'E-PAY', color: '#1a8eff' },
  { id: 'banks', label: 'BANKS', color: '#a855f7' },
  { id: 'crypto', label: 'CRYPTO', color: '#f0b90b' },
];

export default function DepositModal({ open, onClose, onSuccess }) {
  const [cat, setCat] = useState('popular');
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState('');
  const [methodData, setMethodData] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const reset = () => { setSelected(null); setAmount(''); setMethodData({}); setDone(false); };

  const submit = async () => {
    if (!selected) return;
    const amt = Number(amount);
    if (!(amt >= selected.min)) {
      toast.error(`Minimum amount is $${selected.min}`);
      return;
    }
    setSubmitting(true);
    try {
      await api.createDeposit({ amount: amt, method: selected.id, methodData });
      toast.success('Deposit request submitted');
      setDone(true);
      onSuccess?.();
    } catch (e) { toast.error(e.message); }
    finally { setSubmitting(false); }
  };

  const visible = METHODS.filter(m => m.cat.includes(cat));

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); reset(); } }}>
      <DialogContent className="max-w-3xl w-[96vw] sm:w-full bg-[#0a0d12] border-white/10 p-0 overflow-hidden max-h-[92vh] flex flex-col">
        <DialogTitle className="sr-only">Deposit</DialogTitle>

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-white/5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {selected && !done && (
              <button onClick={() => { setSelected(null); setMethodData({}); setAmount(''); }} className="w-8 h-8 rounded-md hover:bg-white/5 flex items-center justify-center shrink-0">
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-lg sm:text-xl font-bold text-white">Deposit</h2>
            {selected && !done && <span className="text-white/40 text-xs sm:text-sm truncate">· {selected.label}</span>}
          </div>
          <button onClick={() => { onClose(); reset(); }} className="w-8 h-8 rounded-md hover:bg-white/5 flex items-center justify-center shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="py-12 text-center px-6">
            <div className="mx-auto w-16 h-16 rounded-full bg-[#00b97a]/20 text-[#00b97a] flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="text-xl font-bold mb-2">Request submitted</div>
            <p className="text-white/50 text-sm mb-6 max-w-md mx-auto">
              Your deposit request of <b className="text-white">${amount}</b> via <b className="text-white">{selected.label}</b> is pending admin review. You will be notified once approved.
            </p>
            <Button onClick={() => { onClose(); reset(); }} className="bg-[#00b97a] hover:bg-[#00a86d]">Close</Button>
          </div>
        ) : selected ? (
          // ----- Method form -----
          <div className="p-4 sm:p-6 overflow-y-auto">
            <div className="bg-[#11161e] rounded-lg p-4 mb-4 flex items-center gap-3 border border-white/5">
              <MethodIcon m={selected} large />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold truncate">{selected.label}</div>
                <div className="text-xs text-white/50">Min. ${selected.min}.00 · Pending admin approval</div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <Label className="text-white/70 text-xs uppercase">Amount (USD)</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder={`Min ${selected.min}`}
                  className="bg-[#11161e] border-white/5 mt-1.5 h-11 text-lg font-bold"
                />
                <div className="flex gap-1 mt-1.5">
                  {[selected.min, 50, 100, 500, 1000].map(v => (
                    <button key={v} type="button" onClick={() => setAmount(String(v))} className="flex-1 text-xs py-1.5 rounded bg-white/5 hover:bg-white/10 text-white/70">${v}</button>
                  ))}
                </div>
              </div>

              {selected.fields.map(f => (
                <div key={f.k}>
                  <Label className="text-white/70 text-xs uppercase">{f.label}</Label>
                  <Input
                    value={methodData[f.k] || ''}
                    onChange={e => setMethodData(d => ({ ...d, [f.k]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="bg-[#11161e] border-white/5 mt-1.5 h-11"
                  />
                </div>
              ))}
            </div>

            <Button onClick={submit} disabled={submitting} className="w-full mt-5 bg-[#00b97a] hover:bg-[#00a86d] h-11 font-semibold">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : `Submit deposit request · $${amount || 0}`}
            </Button>
          </div>
        ) : (
          // ----- Methods picker -----
          <div className="flex flex-col md:flex-row md:h-[480px] flex-1 min-h-0">
            {/* Categories — horizontal chips on mobile, vertical sidebar on desktop */}
            <div className="md:w-48 md:border-r border-b md:border-b-0 border-white/5 p-2 md:p-3 flex md:block gap-2 md:space-y-2 overflow-x-auto md:overflow-y-auto scrollbar-thin shrink-0">
              {CATEGORIES.map(c => {
                const count = METHODS.filter(m => m.cat.includes(c.id)).length;
                const active = cat === c.id;
                const sample = METHODS.filter(m => m.cat.includes(c.id)).slice(0, 5);
                return (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`shrink-0 md:w-full text-left p-2 md:p-3 rounded-lg border transition ${active ? 'border-transparent text-white' : 'border-white/5 hover:bg-white/5 text-white/70'}`}
                    style={active ? { background: c.color } : {}}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-[10px] font-bold shrink-0">●</div>
                      <div>
                        <div className="text-[11px] md:text-xs font-bold uppercase">{c.label}</div>
                        <div className="text-[10px] opacity-80 hidden md:block">{count} methods</div>
                      </div>
                    </div>
                    <div className="hidden md:flex gap-1 mt-2">
                      {sample.map((m, i) => <MethodIcon key={i} m={m} mini />)}
                      {count > sample.length && (
                        <div className="w-5 h-5 rounded bg-black/30 text-white text-[9px] font-bold flex items-center justify-center">+{count - sample.length}</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            {/* Method cards — single column on mobile, 2 cols on desktop */}
            <div className="flex-1 p-2 md:p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto scrollbar-thin auto-rows-min min-h-0">
              {visible.map(m => (
                <button
                  key={m.id}
                  onClick={() => { setSelected(m); setAmount(String(m.min)); }}
                  className="flex items-center gap-3 bg-white text-black rounded-lg p-2.5 md:p-3 hover:scale-[1.01] transition shadow"
                >
                  <MethodIcon m={m} />
                  <div className="flex-1 text-left min-w-0">
                    <div className="text-sm font-bold truncate">{m.label}</div>
                    <div className="text-[10px] text-black/50">Min. ${m.min}.00</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-black/40 shrink-0" />
                </button>
              ))}
              {!visible.length && <div className="text-white/40 text-sm py-8 col-span-full text-center">No methods in this category.</div>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MethodIcon({ m, mini, large }) {
  const size = mini ? 'w-5 h-5 text-[10px]' : large ? 'w-12 h-12 text-base' : 'w-9 h-9 text-sm';
  return (
    <div className={`${size} rounded-md flex items-center justify-center font-bold text-white shrink-0`} style={{ background: m.color }}>
      {m.initial}
    </div>
  );
}
