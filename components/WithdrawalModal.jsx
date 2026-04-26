'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { X, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';

const METHODS = [
  { id: 'usdt_trc20', label: 'USDT (TRC-20)', min: 10, fields: [{ k: 'wallet', label: 'TRC-20 wallet address', placeholder: 'TXyz...' }] },
  { id: 'usdt_bep20', label: 'USDT (BEP-20)', min: 10, fields: [{ k: 'wallet', label: 'BEP-20 wallet address', placeholder: '0x...' }] },
  { id: 'binance_pay', label: 'Binance Pay', min: 10, fields: [{ k: 'pay_id', label: 'Binance Pay ID', placeholder: '123456789' }] },
  { id: 'jazzcash', label: 'JazzCash', min: 10, fields: [{ k: 'phone', label: 'Phone', placeholder: '03XXXXXXXXX' }, { k: 'name', label: 'Account name', placeholder: 'Full name' }] },
  { id: 'easypaisa', label: 'EasyPaisa', min: 10, fields: [{ k: 'phone', label: 'Phone', placeholder: '03XXXXXXXXX' }, { k: 'name', label: 'Account name', placeholder: 'Full name' }] },
  { id: 'bank_transfer', label: 'Bank Transfer', min: 50, fields: [{ k: 'iban', label: 'IBAN', placeholder: 'PK00 ABCD ...' }, { k: 'name', label: 'Account holder', placeholder: 'Full name' }] },
];

export default function WithdrawalModal({ open, onClose, user, onUserUpdate, onSuccess }) {
  const [methodId, setMethodId] = useState('usdt_trc20');
  const [amount, setAmount] = useState('');
  const [methodData, setMethodData] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const method = METHODS.find(m => m.id === methodId) || METHODS[0];
  const liveBal = user?.liveBalance || 0;

  const reset = () => { setAmount(''); setMethodData({}); setDone(false); };

  const submit = async () => {
    const amt = Number(amount);
    if (!(amt >= method.min)) { toast.error(`Minimum amount is $${method.min}`); return; }
    if (amt > liveBal) { toast.error('Insufficient live balance'); return; }
    setSubmitting(true);
    try {
      const r = await api.createWithdrawal({ amount: amt, method: methodId, methodData });
      onUserUpdate?.(r.user);
      toast.success('Withdrawal request submitted');
      setDone(true);
      onSuccess?.();
    } catch (e) { toast.error(e.message); }
    finally { setSubmitting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); reset(); } }}>
      <DialogContent className="max-w-md bg-[#0a0d12] border-white/10 p-0">
        <DialogTitle className="sr-only">Withdrawal</DialogTitle>
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <h2 className="text-xl font-bold">Withdrawal</h2>
          <button onClick={() => { onClose(); reset(); }} className="w-8 h-8 rounded-md hover:bg-white/5 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="py-10 text-center px-6">
            <div className="mx-auto w-16 h-16 rounded-full bg-[#00b97a]/20 text-[#00b97a] flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="text-xl font-bold mb-2">Request submitted</div>
            <p className="text-white/50 text-sm mb-6">
              Your withdrawal of <b className="text-white">${amount}</b> via <b className="text-white">{method.label}</b> is pending admin review. Funds have been escrowed from your Live balance.
            </p>
            <Button onClick={() => { onClose(); reset(); }} className="bg-[#00b97a] hover:bg-[#00a86d]">Close</Button>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            <div className="bg-[#11161e] border border-white/5 rounded-lg p-3">
              <div className="text-[10px] uppercase text-white/40">Available for withdrawal</div>
              <div className="text-2xl font-bold">${liveBal.toFixed(2)}</div>
              <div className="text-xs text-white/40">Live account · USD</div>
            </div>

            {liveBal === 0 && (
              <div className="bg-[#ff5555]/10 border border-[#ff5555]/30 rounded-lg p-3 text-xs text-[#ff5555] flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  You can withdraw money from your balance to your bank card or electronic purse you used for depositing. Your withdrawal requests are processed in 3 business days.
                </div>
              </div>
            )}

            <div>
              <Label className="text-white/70 text-xs uppercase">Method</Label>
              <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                {METHODS.map(m => (
                  <button
                    key={m.id}
                    onClick={() => { setMethodId(m.id); setMethodData({}); }}
                    className={`px-2 py-2 rounded-md text-xs font-medium border ${methodId === m.id ? 'bg-[#00b97a] text-white border-[#00b97a]' : 'bg-white/5 border-white/5 text-white/70 hover:text-white'}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-white/70 text-xs uppercase">Amount</Label>
              <Input
                type="number"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder={`Min $${method.min}`}
                className="bg-[#11161e] border-white/5 mt-1.5 h-11 text-lg font-bold"
              />
              <div className="flex gap-1 mt-1.5">
                {[method.min, 50, 100, Math.max(method.min, Math.floor(liveBal))].map((v, i) => v > 0 && (
                  <button key={i} type="button" onClick={() => setAmount(String(v))} className="flex-1 text-xs py-1.5 rounded bg-white/5 hover:bg-white/10 text-white/70">${v}</button>
                ))}
              </div>
            </div>

            {method.fields.map(f => (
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

            <Button onClick={submit} disabled={submitting || liveBal === 0} className="w-full bg-[#00b97a] hover:bg-[#00a86d] h-11 font-semibold">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : `Submit withdrawal · $${amount || 0}`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
