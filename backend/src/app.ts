import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

dotenv.config();
const PORT = Number(process.env.PORT || 5008);
const SECRET = process.env.JWT_ACCESS_SECRET || 'dev-spendwise-secret';
const prisma = new PrismaClient();
export const app = express();
app.use(helmet());
app.use(cors({ origin: (process.env.CORS_ORIGIN || 'http://localhost:5180').split(','), credentials: true }));
app.use(express.json());

export function autoCategorize(description: string, type: 'INCOME' | 'EXPENSE'): string {
  if (type === 'INCOME') return /salary|payroll|stipend/i.test(description) ? 'Salary' : 'Other Income';
  const d = description.toLowerCase();
  if (/uber|lyft|metro|bus|fuel|petrol|flight|train/.test(d)) return 'Transport';
  if (/swiggy|zomato|coffee|cafe|restaurant|grocery|food|pizza/.test(d)) return 'Food & Dining';
  if (/netflix|spotify|movie|game|concert/.test(d)) return 'Entertainment';
  if (/rent|electric|water|wifi|internet|bill/.test(d)) return 'Utilities & Rent';
  if (/amazon|mall|clothes|shoes|flipkart/.test(d)) return 'Shopping';
  if (/gym|pharmacy|doctor|hospital|medicine/.test(d)) return 'Health';
  return 'General';
}

export function generateSpendingInsights(transactions: Array<{ type: string; categoryName: string; amount: number }>, budgets: Array<{ categoryName: string; monthlyLimit: number }>) {
  let income = 0; let expense = 0;
  const byCat = new Map<string, number>();
  for (const t of transactions) {
    if (t.type === 'INCOME') income += t.amount;
    else { expense += t.amount; byCat.set(t.categoryName, (byCat.get(t.categoryName) ?? 0) + t.amount); }
  }
  const alerts: string[] = [];
  for (const b of budgets) {
    const spent = byCat.get(b.categoryName) ?? 0;
    if (spent > b.monthlyLimit) alerts.push(`Budget exceeded for ${b.categoryName}: $${spent.toFixed(2)} / $${b.monthlyLimit.toFixed(2)}.`);
    else if (spent > b.monthlyLimit * 0.8) alerts.push(`Approaching ${b.categoryName} budget (${Math.round((spent / b.monthlyLimit) * 100)}% used).`);
  }
  const topCat = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0];
  const insights: string[] = [];
  if (topCat) insights.push(`Top spending category is ${topCat[0]} ($${topCat[1].toFixed(2)}, ${expense ? Math.round((topCat[1] / expense) * 100) : 0}% of expenses).`);
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : 0;
  insights.push(savingsRate >= 20 ? `Healthy savings rate of ${savingsRate}%!` : `Savings rate is ${savingsRate}%. Target 20%+ by trimming top discretionary spend.`);
  return { income: Number(income.toFixed(2)), expense: Number(expense.toFixed(2)), savings: Number((income - expense).toFixed(2)), alerts, insights, byCategory: Array.from(byCat.entries()).map(([category, amount]) => ({ category, amount: Number(amount.toFixed(2)) })) };
}

const auth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) { res.status(401).json({ success: false, message: 'Unauthorized' }); return; }
  try { (req as any).user = jwt.verify(h.slice(7), SECRET); next(); }
  catch { res.status(401).json({ success: false, message: 'Invalid token' }); }
};

app.get('/api/v1/health', async (_req, res) => {
  let db = 'disconnected';
  try { await prisma.$queryRaw`SELECT 1`; db = 'connected'; } catch {}
  res.json({ success: true, service: 'spendwise-backend', status: 'ok', database: db });
});

app.post('/api/v1/auth/register', async (req, res) => {
  const d = z.object({ email: z.string().email(), password: z.string().min(8), fullName: z.string().min(2) }).parse(req.body);
  const exists = await prisma.user.findUnique({ where: { email: d.email } });
  if (exists) { res.status(409).json({ success: false, message: 'Email exists' }); return; }
  const u = await prisma.user.create({ data: { email: d.email, passwordHash: await bcrypt.hash(d.password, 10), fullName: d.fullName } });
  res.status(201).json({ success: true, data: { token: jwt.sign({ sub: u.id, email: u.email }, SECRET, { expiresIn: '24h' }), user: { id: u.id, email: u.email, fullName: u.fullName } } });
});

app.post('/api/v1/auth/login', async (req, res) => {
  const d = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const u = await prisma.user.findUnique({ where: { email: d.email } });
  if (!u || !(await bcrypt.compare(d.password, u.passwordHash))) { res.status(401).json({ success: false, message: 'Invalid credentials' }); return; }
  res.json({ success: true, data: { token: jwt.sign({ sub: u.id, email: u.email }, SECRET, { expiresIn: '24h' }), user: { id: u.id, email: u.email, fullName: u.fullName } } });
});

app.get('/api/v1/transactions', auth, async (req, res) => {
  res.json({ success: true, data: await prisma.transaction.findMany({ where: { userId: (req as any).user.sub }, orderBy: { occurredAt: 'desc' } }) });
});

app.post('/api/v1/transactions', auth, async (req, res) => {
  const d = z.object({ type: z.enum(['INCOME', 'EXPENSE']), amount: z.number().positive(), description: z.string().min(2), categoryName: z.string().optional() }).parse(req.body);
  const cat = d.categoryName?.trim() || autoCategorize(d.description, d.type);
  res.status(201).json({ success: true, data: await prisma.transaction.create({ data: { userId: (req as any).user.sub, type: d.type, amount: d.amount, description: d.description, categoryName: cat } }) });
});

app.delete('/api/v1/transactions/:id', auth, async (req, res) => {
  await prisma.transaction.deleteMany({ where: { id: String(req.params.id), userId: (req as any).user.sub } });
  res.json({ success: true });
});

app.get('/api/v1/transactions/export/csv', auth, async (req, res) => {
  const rows = await prisma.transaction.findMany({ where: { userId: (req as any).user.sub }, orderBy: { occurredAt: 'desc' } });
  const header = 'date,type,category,amount,description\n';
  const body = rows.map((r) => `${r.occurredAt.toISOString()},${r.type},"${r.categoryName}",${r.amount},"${r.description.replace(/"/g, '""')}"`).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="expenses.csv"');
  res.send(header + body);
});

app.get('/api/v1/insights', auth, async (req, res) => {
  const userId = (req as any).user.sub as string;
  const [txs, budgets] = await Promise.all([
    prisma.transaction.findMany({ where: { userId } }),
    prisma.budget.findMany({ where: { userId } }),
  ]);
  res.json({ success: true, data: generateSpendingInsights(txs.map((t) => ({ type: t.type, categoryName: t.categoryName, amount: Number(t.amount) })), budgets.map((b) => ({ categoryName: b.categoryName, monthlyLimit: Number(b.monthlyLimit) }))) });
});

app.post('/api/v1/budgets', auth, async (req, res) => {
  const d = z.object({ categoryName: z.string().min(2), monthlyLimit: z.number().positive(), monthKey: z.string().regex(/^\d{4}-\d{2}$/) }).parse(req.body);
  const userId = (req as any).user.sub as string;
  const b = await prisma.budget.upsert({
    where: { userId_categoryName_monthKey: { userId, categoryName: d.categoryName, monthKey: d.monthKey } },
    update: { monthlyLimit: d.monthlyLimit },
    create: { userId, ...d },
  });
  res.status(201).json({ success: true, data: b });
});

if (process.env.NODE_ENV !== 'test') app.listen(PORT, () => console.log(`SpendWise API on :${PORT}`));
