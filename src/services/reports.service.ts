import { consolidateOrders, elapsedMinutes, restaurantDay, totals } from '../lib/operations';
import { operationsRepository } from '../repositories/operations.repository';
import { profileRepository } from '../repositories/profile.repository';
import { readScope } from '../repositories/scope.repository';

export type ReportPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'previous-month';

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

export function ownerReport(period: ReportPeriod) {
  return readScope((context) => {
    const timezone = profileRepository.get(context).timezone;
    const [start, end] = reportRange(restaurantDay(Date.now(), timezone), period);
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
    return {
      start, end, timezone, hours, orderCount: orders.length, completed: completed.length,
      guests: completed.reduce((sum, visit) => sum + visit.guests, 0),
      averageMinutes: completed.length ? Math.round(completed.reduce((sum, visit) =>
        sum + elapsedMinutes(visit.started_at, visit.ended_at!), 0) / completed.length) : null,
      quantities: totals(orders.flatMap((order) => order.items)),
      foods: consolidateOrders(orders).sort((a, b) => b.valid - a.valid),
    };
  });
}

export const todayReport = () => ownerReport('today');
