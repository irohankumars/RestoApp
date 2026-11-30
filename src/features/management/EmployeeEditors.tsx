import { useState } from 'react';
import { Keyboard } from 'react-native';

import { Button, Copy } from '../../components/ui';
import type { Employee } from '../../lib/management';
import { useAuth } from '../../lib/auth';
import { remoteAuth, requireRemoteSession } from '../../lib/remote-session';
import { useAction } from '../forms';
import { commit } from './data';
import { confirmAction, Editor, Input, Sheet, useSheetTransition } from './ui';

export function EmployeeEditor({ employee, close, saved }: { employee: Employee | null; close: () => void; saved: (message: string) => void }) {
  const [name, setName] = useState(employee?.full_name ?? '');
  const [email, setEmail] = useState(employee?.email ?? '');
  const restaurantId = useAuth().workspace?.data?.membership?.restaurant.id;
  const [password, setPassword] = useState('');
  return <Editor title={employee ? 'Edit employee' : 'Add employee'} close={close} sticky
    submitLabel={employee ? 'Save changes' : 'Add employee'}
    save={() => {
      Keyboard.dismiss();
      return commit(async () => {
        if (!restaurantId) throw new Error('No active restaurant workspace.');
        const session = await requireRemoteSession();
        await remoteAuth().manageEmployee(session, employee
          ? { action: 'edit', restaurantId, employeeId: employee.user_id, name, email }
          : { action: 'create', restaurantId, name, email, password });
      }, () => {
        saved(employee ? 'Employee updated.' : 'Waiter added. They can sign in with their new account.');
        close();
      });
    }}>
    <Input label="Full name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
    <Input label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
    {!employee && <>
      <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" maxLength={72} />
      <Copy kind="muted">Share the sign-in details privately with this waiter.</Copy>
    </>}
  </Editor>;
}

export function PasswordEditor({ employee, close }: { employee: Employee; close: () => void }) {
  const [password, setPassword] = useState('');
  const restaurantId = useAuth().workspace?.data?.membership?.restaurant.id;
  return <Editor title="Reset password" close={close}
    save={() => commit(async () => {
      if (!restaurantId) throw new Error('No active restaurant workspace.');
      await remoteAuth().manageEmployee(await requireRemoteSession(), {
        action: 'password', restaurantId, employeeId: employee.user_id, password,
      });
    }, close)}>
    <Copy kind="muted">Share the new password privately with {employee.full_name}.</Copy>
    <Input label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" maxLength={72} />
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
    <Copy kind="muted">{(employee.role === 'owner' ? 'Owner' : 'Waiter') + (employee.is_active ? ' · Active' : ' · Inactive')}</Copy>
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {!own && employee.role === 'server' && <>
      <Button title="Edit employee" variant="secondary" disabled={action.busy} onPress={() => transition.afterDismiss(edit)} />
      <Button title="Reset password" variant="secondary" disabled={action.busy} onPress={() => transition.afterDismiss(reset)} />
      <Button title={employee.is_active ? 'Deactivate employee' : 'Reactivate employee'} variant={employee.is_active ? 'danger' : 'secondary'}
        disabled={action.busy} onPress={() => {
          const update = () => void action.run(() => commit(async () => {
            const session = await requireRemoteSession();
            const client = remoteAuth();
            const membership = (await client.workspace(session)).membership;
            if (membership?.role !== 'owner') throw new Error('Active owner membership required.');
            await client.setEmployeeActive(session, membership.restaurant.id, employee.user_id, !employee.is_active);
          }, close));
          if (employee.is_active) confirmAction('Deactivate this employee?', 'They will lose workspace access. Transfer their active visits first.', 'Deactivate', update);
          else update();
        }} />
    </>}
  </Sheet>;
}
