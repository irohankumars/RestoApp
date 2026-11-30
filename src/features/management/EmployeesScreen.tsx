import { useLocalSearchParams, useRouter } from 'expo-router';
import { Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { NavigationRow } from '../../components/NavigationRow';
import type { Employee } from '../../lib/management';
import { useAuth } from '../../lib/auth';
import { remoteAuth, requireRemoteSession } from '../../lib/remote-session';
import { useLocalData } from './data';
import { EmployeeDetails, EmployeeEditor, PasswordEditor } from './EmployeeEditors';
import { Input, LoadState } from './ui';

export function EmployeesScreen() {
  const { add } = useLocalSearchParams<{ add?: string }>();
  const router = useRouter();
  const restaurantId = useAuth().workspace?.data?.membership?.restaurant.id;
  const load = useCallback(async () => {
    if (!restaurantId) throw new Error('No active restaurant workspace.');
    return remoteAuth().employeeRoster(await requireRemoteSession(), restaurantId);
  }, [restaurantId]);
  const { data, error, reload } = useLocalData(load);
  const [selected, setSelected] = useState('');
  const [editor, setEditor] = useState<Employee | null>();
  const [reset, setReset] = useState<Employee>();
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  if (!data) return <LoadState error={error} retry={reload} />;

  const employee = data.employees.find((item) => item.user_id === selected);
  const search = query.trim().toLowerCase();
  const people = data.employees.filter((item) => item.full_name.toLowerCase().includes(search) || item.email.toLowerCase().includes(search));

  return <Screen tabbed>
    <Heading title="Restaurant team" description="Manage employee accounts and roles." />
    {!!error && <Copy kind="error">{error}</Copy>}
    <Button title="Add employee" onPress={() => { setNotice(''); setEditor(null); }} />
    {!!notice && <Copy>{notice}</Copy>}
    <Input label="Find an employee" value={query} onChangeText={setQuery} placeholder="Name or email" />
    {!people.length && <Copy kind="muted">No employees match your search.</Copy>}
    {!!people.length && <Panel>
      {people.map((item, index) => <NavigationRow key={item.id} icon={Users}
        title={item.full_name + (item.user_id === data.actor ? ' (you)' : '')}
        detail={(item.role === 'owner' ? 'Owner' : 'Waiter') + (item.is_active ? ' · Active' : ' · Inactive')}
        last={index === people.length - 1} onPress={() => setSelected(item.user_id)} />)}
    </Panel>}
    {employee && <EmployeeDetails employee={employee} own={employee.user_id === data.actor}
      close={() => setSelected('')}
      edit={() => { setSelected(''); setEditor(employee); }}
      reset={() => { setSelected(''); setReset(employee); }} />}
    {(editor !== undefined || add === 'employee') && <EmployeeEditor employee={editor ?? null} saved={setNotice} close={() => {
      setEditor(undefined);
      if (add) router.setParams({ add: '' });
    }} />}
    {reset && <PasswordEditor employee={reset} close={() => setReset(undefined)} />}
  </Screen>;
}
