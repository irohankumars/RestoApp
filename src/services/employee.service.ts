import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import type { Employee, EmployeeInput } from '../lib/management';
import { roles } from '../lib/workspace';
import { employeeRepository } from '../repositories/employee.repository';
import { floorRepository } from '../repositories/floor.repository';
import { operationsRepository } from '../repositories/operations.repository';
import { ownerTransaction, readScope, type Scope } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';
import { prepareCredentials } from './auth.service';
import { name, validate } from './validation';

export interface EmployeeService {
  list(): Promise<{ employees: Employee[]; actor: string }>;
  save(userId: string | null, input: EmployeeInput): Promise<void>;
  setActive(userId: string, active: boolean): Promise<void>;
  resetPassword(userId: string, password: string): Promise<void>;
}

const credentials = z.string().min(8, 'Use at least eight characters.').max(72, 'Use up to 72 characters.');
const employeeInput = z.object({ name, email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.')), role: z.enum(roles) });

function editable(context: Scope, id: string) {
  if (id === context.actor) throw new Error('Manage your own account from account settings.');
  return floorRepository.employee(context, id);
}

function ensureNoActiveVisits(context: Scope, id: string) {
  if (operationsRepository.hasActiveResponsibility(context, id)) throw new Error('Transfer this waiter’s active visits first.');
}

export const employeeService: EmployeeService = {
  list: () => readScope((context) => ({ employees: floorRepository.employees(context), actor: context.actor })),
  async save(id, values) {
    const input = validate(employeeInput, values);
    if (!id) await readScope(() => undefined);
    const secret = id ? null : await prepareCredentials(validate(credentials, values.password));
    await ownerTransaction((context) => {
      const now = new Date().toISOString();
      if (id) {
        const previous = editable(context, id);
        if (input.role !== previous.role) ensureNoActiveVisits(context, id);
        employeeRepository.update(context, id, input.name, input.email, input.role, now);

        recordActivity(context, 'updated', 'employee', previous.id, { name: input.name, role: input.role });
      } else if (secret) {
        if (employeeRepository.emailExists(context, input.email)) throw new Error('An account with this email already exists on this device.');
        const key = randomUUID();
        employeeRepository.create(context, key, {
          id: randomUUID(), full_name: input.name, email: input.email, ...secret,
        }, input.role, now);
        recordActivity(context, 'created', 'employee', key, { name: input.name, role: input.role });
      }
    });
  },
  setActive: (id, active) => ownerTransaction((context) => {
    const employee = editable(context, id);
    if (!!employee.is_active === active) return;
    const now = new Date().toISOString();
    if (!active) ensureNoActiveVisits(context, id);
    employeeRepository.active(context, id, active, now);
    recordActivity(context, active ? 'activated' : 'deactivated', 'employee', employee.id);
  }),
  async resetPassword(id, password) {
    await readScope((context) => editable(context, id));
    const secret = await prepareCredentials(validate(credentials, password));
    await ownerTransaction((context) => {
      const employee = editable(context, id);
      employeeRepository.credentials(context, id, secret);
      recordActivity(context, 'credentials_reset', 'employee', employee.id);
    });
  },
};
