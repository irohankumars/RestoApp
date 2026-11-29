import { useCallback, useState } from 'react';
import { Copy, Heading, Panel, Screen } from '../../src/components/ui';
import { useLocalData } from '../../src/features/management/data';
import { Chips, LoadState } from '../../src/features/management/ui';
import { ownerReport, type ReportPeriod } from '../../src/services/reports.service';

const periods = [
  { value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'Last seven days' }, { value: 'month', label: 'Current month' },
  { value: 'previous-month', label: 'Previous month' },
] as const;

export default function Reports() {
  const [period, setPeriod] = useState<ReportPeriod>('today');
  const load = useCallback(() => ownerReport(period), [period]);
  const { data, error, reload } = useLocalData(load);
  return <Screen tabbed>
    <Heading title="Reports" />
    <Chips label="Date range" value={period} choices={periods} onChange={(value) => {
      const match = periods.find((choice) => choice.value === value);
      if (match) setPeriod(match.value);
    }} />
    {!data ? <LoadState error={error} retry={reload} /> : <>
      {!!error && <Copy kind="error">{error}</Copy>}
      <Copy kind="muted">{data.start + ' to ' + data.end + ' · ' + data.timezone}</Copy>
      <Panel>
        <Copy kind="heading">Service performance</Copy>
        <Copy>{data.completed + ' completed visits · ' + data.guests + ' guests served'}</Copy>
        <Copy>{data.orderCount + ' orders · ' + data.quantities.ordered + ' portions ordered · ' + data.quantities.cancelled + ' cancelled'}</Copy>
        <Copy kind="muted">{data.averageMinutes === null ? 'No completed visits in this period.' : data.averageMinutes + ' min average visit'}</Copy>
      </Panel>
      <Panel>
        <Copy kind="heading">Orders by local hour</Copy>
        {data.hours.every((count) => count === 0) && <Copy kind="muted">No submitted orders in this period.</Copy>}
        {data.hours.map((count, hour) => count > 0 && <Copy key={hour}>{String(hour).padStart(2, '0') + ':00 · ' + count + ' orders'}</Copy>)}
      </Panel>
      <Panel>
        <Copy kind="heading">Most ordered dishes</Copy>
        {data.foods.slice(0, 10).map((food) => <Copy key={food.id}>{food.name + ' · ' + food.valid + ' valid portions'}</Copy>)}
        {!data.foods.length && <Copy kind="muted">No dishes ordered in this period.</Copy>}
      </Panel>
    </>}
  </Screen>;
}
