import type { Account } from './auth.repository';
import type { Scope } from './scope.repository';
import type { Role } from '../lib/workspace';

export const employeeRepository = {
  emailExists({ db }: Scope, email: string) {
    return !!db.getFirstSync('SELECT 1 FROM accounts WHERE email=?', email);
  },
  create({ db, restaurant }: Scope, id: string, account: Account, role: Role, now: string) {
    db.runSync('INSERT INTO accounts(id,full_name,email,salt,password_hash) VALUES (?,?,?,?,?)',
      account.id, account.full_name, account.email, account.salt, account.password_hash);
    db.runSync('INSERT INTO restaurant_members(id,restaurant_id,user_id,role,created_at,updated_at) VALUES (?,?,?,?,?,?)',
      id, restaurant, account.id, role, now, now);
  },
  update({ db, restaurant }: Scope, id: string, name: string, email: string, role: Role, now: string) {
    db.runSync('UPDATE accounts SET full_name=?,email=? WHERE id=?', name, email, id);
    db.runSync('UPDATE restaurant_members SET role=?,updated_at=? WHERE restaurant_id=? AND user_id=?', role, now, restaurant, id);
  },
  active({ db, restaurant }: Scope, id: string, active: boolean, now: string) {
    db.runSync('UPDATE restaurant_members SET is_active=?,updated_at=? WHERE restaurant_id=? AND user_id=?', +active, now, restaurant, id);
  },
  credentials({ db }: Scope, id: string, value: Pick<Account, 'salt' | 'password_hash'>) {
    db.runSync('UPDATE accounts SET salt=?,password_hash=? WHERE id=?', value.salt, value.password_hash, id);
  },
};
