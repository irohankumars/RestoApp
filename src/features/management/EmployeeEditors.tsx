import { useState } from 'react';
import { Keyboard } from 'react-native';

import { Button, Copy } from '../../components/ui';
import type { Employee } from '../../lib/management';
import type { Role } from '../../lib/workspace';
import { employeeService } from '../../services/employee.service';
import { useAction } from '../forms';
import { commit } from './data';
import { Chips, confirmAction, Editor, Input, Sheet, useSheetTransition } from './ui';

export function EmployeeEditor({ employee, close, saved }: { employee: Employee | null; close: () => void; saved: (message: string) => void }) {
  const [name, setName] = useState(employee?.full_name ?? '');
  const [email, setEmail] = useState(employee?.email ?? '');
  const [role, setRole] = useState<Role>(employee?.role ?? 'server');
  const [password, setPassword] = useState('');
  return <Editor title={employee ? 'Edit employee' : 'Add employee'} close={close} sticky
    submitLabel={employee ? 'Save changes' : 'Add employee'}
    save={() => {
      Keyboard.dismiss();
      return commit(() => employeeService.save(employee?.user_id ?? null, { name, email, role, password }), () => {
        saved(employee ? 'Employee updated.' : 'Employee added. They can sign in on this device.');
        close();
      });
    }}>
    <Input label="Full name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
    <Input label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
    <Chips label="Role" choices={[{ value: 'server', label: 'Server' }, { value: 'owner', label: 'Owner' }]}
      value={role} onChange={(value) => setRole(value === 'owner' ? 'owner' : 'server')} />
    {role === 'owner' && <Copy kind="attention">Owners can manage the restaurant, team, and menu.</Copy>}
    {!employee && <>
      <Input label="Development password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" maxLength={72} />
      <Copy kind="muted">Share these test credentials directly. No invitation email is sent.</Copy>
    </>}
  </Editor>;
}

export function PasswordEditor({ employee, close }: { employee: Employee; close: () => void }) {
  const [password, setPassword] = useState('');
  return <Editor title="Reset local password" close={close}
    save={() => commit(() => employeeService.resetPassword(employee.user_id, password), close)}>
    <Copy kind="muted">{employee.full_name + ' will use the new password to sign in on this device.'}</Copy>
    <Input label="New development password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" maxLength={72} />
  </Editor>;
}

export function EmployeeDetails({ employee, own, close, edit, reset }: {
  employee: Employee; own: boolean;
  close: () => void; edit: () => void; reset: () => void;
}) {
  const action = useAction();
  const transition = useSheetTransition();
  return <Sheet visible={transition.visible} onDismiss={transition.onDismiss} title={employee.full_name} close={close} busy={action.busy}>
    <Copy>{employee.email}</Copy>
    <Copy kind="muted">{(employee.role === 'owner' ? 'Owner' : 'Server') + (employee.is_active ? ' · Active' : ' · Inactive')}</Copy>
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {!own && <>
      <Button title="Edit employee" variant="secondary" disabled={action.busy} onPress={() => transition.afterDismiss(edit)} />
      <Button title="Reset local password" variant="secondary" disabled={action.busy} onPress={() => transition.afterDismiss(reset)} />
      <Button title={employee.is_active ? 'Deactivate employee' : 'Reactivate employee'} variant={employee.is_active ? 'danger' : 'secondary'}
        disabled={action.busy} onPress={() => {
          const update = () => void action.run(() => commit(() => employeeService.setActive(employee.user_id, !employee.is_active), close));
          if (employee.is_active) confirmAction('Deactivate this employee?', 'They will lose workspace access. Transfer their active visits first.', 'Deactivate', update);
          else update();
        }} />
    </>}
  </Sheet>;
}
