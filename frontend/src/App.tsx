import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Wallet, Plus, Download, Trash2, AlertTriangle, LogOut, Sparkles } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5008/api/v1';
const api = axios.create({ baseURL: API });
api.interceptors.request.use((c) => { const t = localStorage.getItem('sw_token'); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
const COLORS = ['#059669', '#0284c7', '#f59e0b', '#e11d48', '#7c3aed', '#64748b'];

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('sw_token') || '');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [fullName, setFullName] = useState('');
  const [txs, setTxs] = useState<any[]>([]);
  const [insights, setInsights] = useState<any>(null);
  const [form, setForm] = useState({ type: 'EXPENSE', amount: '', description: '' });

  const load = async () => {
    try {
      const [t, i] = await Promise.all([api.get('/transactions'), api.get('/insights')]);
      setTxs(t.data.data || []); setInsights(i.data.data);
    } catch {}
  };
  useEffect(() => { if (token) load(); }, [token]);

  const exportCsv = async () => {
    const r = await api.get('/transactions/export/csv', { responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a'); a.href = url; a.download = 'expenses.csv'; a.click(); URL.revokeObjectURL(url);
  };

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white"><Wallet className="h-5 w-5" /></div><h1 className="text-xl font-extrabold">SpendWise AI</h1></div>
          <form onSubmit={async (e) => { e.preventDefault(); const r = await api.post(mode === 'login' ? '/auth/login' : '/auth/register', mode === 'login' ? { email, password } : { email, password, fullName }); localStorage.setItem('sw_token', r.data.data.token); setToken(r.data.data.token); }} className="space-y-3">
            {mode === 'register' && <input required placeholder="Full Name" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={fullName} onChange={(e) => setFullName(e.target.value)} />}
            <input required type="email" placeholder="Email" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input required type="password" placeholder="Password" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white">{mode === 'login' ? 'Sign In' : 'Create Account'}</button>
          </form>
          <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-4 w-full text-xs text-emerald-600 hover:underline">{mode === 'login' ? 'Create account' : 'Sign in instead'}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-emerald-600" /><span className="font-extrabold">SpendWise AI</span></div>
        <div className="flex gap-2">
          <button onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"><Download className="h-4 w-4" />CSV</button>
          <button onClick={() => { localStorage.removeItem('sw_token'); setToken(''); }} className="rounded-xl border border-slate-200 p-2"><LogOut className="h-4 w-4" /></button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs uppercase text-slate-500">Income</p><p className="mt-1 text-2xl font-bold text-emerald-600">${insights?.income?.toFixed(2) || '0.00'}</p></div>
          <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs uppercase text-slate-500">Expenses</p><p className="mt-1 text-2xl font-bold text-rose-600">${insights?.expense?.toFixed(2) || '0.00'}</p></div>
          <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs uppercase text-slate-500">Net Savings</p><p className="mt-1 text-2xl font-bold">${insights?.savings?.toFixed(2) || '0.00'}</p></div>
        </div>

        <form onSubmit={async (e) => { e.preventDefault(); await api.post('/transactions', { ...form, amount: Number(form.amount) }); setForm({ ...form, amount: '', description: '' }); load(); }} className="grid gap-3 rounded-2xl border bg-white p-5 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-900">
          <select className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="EXPENSE">Expense</option><option value="INCOME">Income</option>
          </select>
          <input required type="number" step="0.01" placeholder="Amount" className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input required placeholder="Description (auto-categorized)" className="rounded-xl border px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <button className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" />Add</button>
        </form>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 font-bold">Spending by Category</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={insights?.byCategory || []} dataKey="amount" nameKey="category" innerRadius={50} outerRadius={85}>{(insights?.byCategory || []).map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 flex items-center gap-1.5 font-bold"><Sparkles className="h-4 w-4 text-emerald-500" />AI Insights & Budget Alerts</h2>
            {(insights?.alerts || []).map((a: string, i: number) => <div key={i} className="mb-2 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" />{a}</div>)}
            {(insights?.insights || []).map((s: string, i: number) => <p key={i} className="mb-2 text-xs text-slate-600 dark:text-slate-300">• {s}</p>)}
          </div>
        </div>

        <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 font-bold">Transactions</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {txs.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                <div><b>{t.description}</b> <span className="text-xs text-slate-500">· {t.categoryName}</span></div>
                <div className="flex items-center gap-3"><span className={t.type === 'INCOME' ? 'font-bold text-emerald-600' : 'font-bold text-rose-600'}>{t.type === 'INCOME' ? '+' : '-'}${Number(t.amount).toFixed(2)}</span><button onClick={async () => { await api.delete(`/transactions/${t.id}`); load(); }} className="text-slate-400 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button></div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
