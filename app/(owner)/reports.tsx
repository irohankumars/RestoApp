import { safeErrorMessage } from '../../src/lib/errors';
import { useAuth } from '../../src/lib/auth';
import { useCallback, useState } from 'react';
import { Button, Copy, Heading, Panel, Screen } from '../../src/components/ui';
import { useLocalData } from '../../src/features/management/data';
import { Chips, Input, LoadState } from '../../src/features/management/ui';
import { customReportRange, ownerReport, type CustomReportRange, type ReportPeriod } from '../../src/services/remote-reports.service';

const periods = [
  { value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'Last seven days' }, { value: 'month', label: 'Current month' },
  { value: 'previous-month', label: 'Previous month' },
  { value: 'thirty', label: 'Last thirty days' }, { value: 'custom', label: 'Custom' },
] as const;

export default function Reports() {
  const [period, setPeriod] = useState<ReportPeriod | 'custom'>('today');
  const [range, setRange] = useState<ReportPeriod | CustomReportRange>('today');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [rangeError, setRangeError] = useState('');
  const timezone = useAuth().workspace?.data?.membership?.restaurant.timezone ?? 'UTC';
  const load = useCallback(() => ownerReport(range, timezone), [range, timezone]);
  const { data, error, reload } = useLocalData(load);
  return <Screen tabbed>
    <Heading title="Reports" />
    <Chips label="Date range" value={period} choices={periods} onChange={(value) => {
      const match = periods.find((choice) => choice.value === value);
      if (!match) return;
      setRangeError('');
      setPeriod(match.value);
      if (match.value !== 'custom') setRange(match.value);
    }} />
    {period === 'custom' && <Panel>
      <Input label="Start date" placeholder="YYYY-MM-DD" value={start} onChangeText={setStart} maxLength={10} />
      <Input label="End date" placeholder="YYYY-MM-DD" value={end} onChangeText={setEnd} maxLength={10} />
      {!!rangeError && <Copy kind="error">{rangeError}</Copy>}
      <Button title="Apply date range" onPress={() => {
        try { setRange(customReportRange(start, end)); setRangeError(''); }
        catch (cause) { setRangeError(safeErrorMessage(cause)); }
      }} />
    </Panel>}
    {!data ? <LoadState error={error} retry={reload} /> : <>
      {!!error && <Copy kind="error">{error}</Copy>}
      <Copy kind="muted">{data.start + ' to ' + data.end + ' · ' + data.timezone}</Copy>
      <Panel>
        <Copy kind="heading">Service performance</Copy>
        <Copy>{data.completed + ' completed visits · ' + data.guests + ' guests served'}</Copy>
        <Copy>{data.orderCount + ' orders · ' + data.quantities.ordered + ' valid portions · ' + data.quantities.cancelled + ' cancelled'}</Copy>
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
      <Panel>
        <Copy kind="heading">Completed visits by waiter</Copy>
        {data.employees.map((employee) => <Copy key={employee.id}>
          {employee.name + ' · ' + employee.completed + ' visits · ' + employee.guests + ' guests · ' + employee.averageMinutes + ' min average'}
        </Copy>)}
        {!data.employees.length && <Copy kind="muted">No completed visits with an assigned waiter in this period.</Copy>}
      </Panel>
      <Panel>
        <Copy kind="heading">Orders by employee</Copy>
        {data.contributors.map((employee) => <Copy key={employee.id}>
          {employee.name + ' · ' + employee.orders + ' orders · ' + employee.valid + ' valid portions'}
        </Copy>)}
        {!data.contributors.length && <Copy kind="muted">No employee order contributions in this period.</Copy>}
      </Panel>
    </>}
  </Screen>;
}
