import { consolidateOrders, elapsedMinutes, restaurantDay, totals } from '../lib/operations';
import { operationsRepository } from '../repositories/operations.repository';
import { profileRepository } from '../repositories/profile.repository';
import { readScope } from '../repositories/scope.repository';

export type ReportPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'previous-month';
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
  if (period === 'week') date.setUTCDate(date.getUTCDate() - 6);
  if (period === 'month' || period === 'previous-month') date.setUTCDate(1);
  if (period === 'previous-month') {
    end.setUTCDate(0);
    date.setUTCMonth(date.getUTCMonth() - 1);
  }
  return [date.toISOString().slice(0, 10), end.toISOString().slice(0, 10)];
}

export function ownerReport(period: ReportPeriod | CustomReportRange) {
  return readScope((context) => {
    const timezone = profileRepository.get(context).timezone;
    const { start, end } = typeof period === 'string'
      ? (() => {
        const [start, end] = reportRange(restaurantDay(Date.now(), timezone), period);
        return { start, end };
      })()
      : customReportRange(period.start, period.end);
    const within = (timestamp: string) => {
      const day = restaurantDay(timestamp, timezone);
      return day >= start && day <= end;
    };
    const sessions = operationsRepository.sessions(context);
    const completed = sessions.filter((visit) => visit.status === 'completed' && visit.ended_at && within(visit.ended_at));
    const orders = operationsRepository.ordersForSessions(context, sessions).filter((order) => within(order.created_at));
    const hour = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' });
    const hours = Array.from({ length: 24 }, () => 0);
    for (const order of orders) hours[Number(hour.format(new Date(order.created_at)))]++;
    const employees = new Map<string, { id: string; name: string; completed: number; guests: number; totalMinutes: number }>();
    for (const visit of completed) {
      if (!visit.server_id) continue;
      const entry = employees.get(visit.server_id) ?? {
        id: visit.server_id, name: visit.server_name ?? 'Unnamed waiter', completed: 0, guests: 0, totalMinutes: 0,
      };
      entry.completed++;
      entry.guests += visit.guests;
      entry.totalMinutes += elapsedMinutes(visit.started_at, visit.ended_at!);
      employees.set(entry.id, entry);
    }
    return {
      start, end, timezone, hours, orderCount: orders.length, completed: completed.length,
      guests: completed.reduce((sum, visit) => sum + visit.guests, 0),
      averageMinutes: completed.length ? Math.round(completed.reduce((sum, visit) =>
        sum + elapsedMinutes(visit.started_at, visit.ended_at!), 0) / completed.length) : null,
      quantities: totals(orders.flatMap((order) => order.items)),
      foods: consolidateOrders(orders).sort((a, b) => b.valid - a.valid),
      employees: [...employees.values()]
        .map(({ totalMinutes, ...employee }) => ({ ...employee, averageMinutes: Math.round(totalMinutes / employee.completed) }))
        .sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name)),
    };
  });
}

export const todayReport = () => ownerReport('today');
