import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, autoCategorize, generateSpendingInsights } from '../src/app';

describe('SpendWise AI Expense Tracker', () => {
  it('health responds ok', async () => {
    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(200);
    expect(r.body.service).toBe('spendwise-backend');
  });
  it('auto-categorizes transactions accurately', () => {
    expect(autoCategorize('Uber ride downtown', 'EXPENSE')).toBe('Transport');
    expect(autoCategorize('Cafe coffee', 'EXPENSE')).toBe('Food & Dining');
    expect(autoCategorize('Monthly Salary', 'INCOME')).toBe('Salary');
  });
  it('triggers budget alert when spending exceeds monthly limit', () => {
    const res = generateSpendingInsights(
      [{ type: 'INCOME', categoryName: 'Salary', amount: 3000 }, { type: 'EXPENSE', categoryName: 'Food & Dining', amount: 600 }],
      [{ categoryName: 'Food & Dining', monthlyLimit: 400 }],
    );
    expect(res.savings).toBe(2400);
    expect(res.alerts[0]).toContain('Budget exceeded');
  });
});
