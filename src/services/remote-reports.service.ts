import { elapsedMinutes, restaurantDay } from '../lib/operations';
import { readHistory } from './remote-history.service';
export type ReportPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'previous-month' | 'thirty';
export type CustomReportRange = { start: string; end: string };

export function customReportRange(start: string, end: string): CustomReportRange {
  const valid = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  start = start.trim();
  end = end.trim();
  if (!valid(start) || !valid(end)) throw new Error('Enter valid dates in YYYY-MM-DD format.');
  if (start > end) throw new Error('The end date must be on or after the start date.');
  return { start, end };
}

function reportRange(day: string, period: ReportPeriod) {
  const date = new Date(day + 'T00:00:00Z');
  const end = new Date(date);
  if (period === 'yesterday') {
    date.setUTCDate(date.getUTCDate() - 1);
    end.setUTCDate(end.getUTCDate() - 1);
  }
  if (period === 'thirty') date.setUTCDate(date.getUTCDate() - 29);
  if (period === 'week') date.setUTCDate(date.getUTCDate() - 6);
  if (period === 'month' || period === 'previous-month') date.setUTCDate(1);
  if (period === 'previous-month') {
    end.setUTCDate(0);
    date.setUTCMonth(date.getUTCMonth() - 1);
  }
  return [date.toISOString().slice(0, 10), end.toISOString().slice(0, 10)];
}

export async function ownerReport(period: ReportPeriod | CustomReportRange, timezone: string) {
  const [start, end] = typeof period === 'string' ? reportRange(restaurantDay(Date.now(), timezone), period) : [period.start, period.end];
  const { sessions } = await readHistory({ first_day: start, last_day: end });
  const orders = sessions.flatMap((visit) => visit.orders);
  const quantities = { ordered: 0, served: 0, cancelled: 0 };
  const foods = new Map<string, { id: string; name: string; valid: number }>();
  const employees = new Map<string, { id: string; name: string; completed: number; guests: number; totalMinutes: number }>();
  const hours = Array.from({ length: 24 }, () => 0);
  const contributors = new Map<string, { id: string; name: string; orders: number; valid: number }>();
  let minutes = 0;
  const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' });
  for (const visit of sessions) {
    const duration = elapsedMinutes(visit.started, visit.ended);
    minutes += duration;
    if (!visit.waiterId) continue;
    const entry = employees.get(visit.waiterId) ?? {
      id: visit.waiterId, name: visit.waiter ?? 'Unnamed waiter', completed: 0, guests: 0, totalMinutes: 0,
    };
    entry.completed++;
    entry.guests += visit.guests;
    entry.totalMinutes += duration;
    employees.set(entry.id, entry);
  }
  for (const order of orders) {
    if (order.actorId) {
      const contribution = contributors.get(order.actorId) ?? {
        id: order.actorId, name: order.actorName ?? 'Unnamed employee', orders: 0, valid: 0,
      };
      contribution.orders++;
      contribution.valid += order.items.reduce((sum, item) => sum + item.ordered - item.cancelled, 0);
      contributors.set(contribution.id, contribution);
    }
    hours[Number(hourFormat.format(new Date(order.created)))]++;
    for (const item of order.items) {
      quantities.ordered += item.ordered - item.cancelled;
      quantities.served += item.served;
      quantities.cancelled += item.cancelled;
      const entry = foods.get(item.name) ?? { id: item.name, name: item.name, valid: 0 };
      entry.valid += item.ordered - item.cancelled;
      foods.set(item.name, entry);
    }
  }
  return {
    start, end, timezone, hours, orderCount: orders.length, completed: sessions.length, quantities,
    contributors: [...contributors.values()].sort((a, b) => b.orders - a.orders || a.name.localeCompare(b.name)),
    guests: sessions.reduce((sum, visit) => sum + visit.guests, 0),
    averageMinutes: sessions.length ? Math.round(minutes / sessions.length) : null,
    foods: [...foods.values()].filter((item) => item.valid > 0).sort((a, b) => b.valid - a.valid),
    employees: [...employees.values()].map((employee) => ({
      ...employee, averageMinutes: Math.round(employee.totalMinutes / employee.completed),
    })).sort((a, b) => b.completed - a.completed),
  };
}
