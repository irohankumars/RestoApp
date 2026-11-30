import { getRandomBytesAsync, randomUUID } from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

import { isDemoAccount } from '../lib/demo';
import { authStage, traceAuth } from '../lib/auth-trace';
import type { Workspace } from '../lib/workspace';
import { authRepository } from '../repositories/auth.repository';

type Credentials = { email: string; password: string };
export type Session = { userId: string };

export interface AuthService {
  restore(): Promise<Session | null>;
  register(input: Credentials & { fullName: string }): Promise<Session>;
  login(input: Credentials): Promise<Session>;
  loginWithWorkspace(input: Credentials): Promise<{ session: Session; workspace: Workspace }>;
  signOut(): Promise<void>;
  resetLocalData(): Promise<void>;
}

const iterations = 600_000;

async function hashPassword(password: string, salt: Uint8Array) {
  return pbkdf2Async(sha256, password, salt, { c: iterations, dkLen: 32, asyncTick: 8 });
}

export async function prepareCredentials(password: string) {
  const salt = await getRandomBytesAsync(16);
  const hash = await hashPassword(password, salt);
  return { salt: bytesToHex(salt), password_hash: bytesToHex(hash) };
}

function matches(actual: Uint8Array, expected: Uint8Array) {
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index];
  return difference === 0;
}

async function loginWithWorkspace({ email, password }: Credentials) {
  const account = await traceAuth('account lookup', () => authRepository.accountByEmail(email.trim().toLowerCase()));
  if (!account || (isDemoAccount(account.id) && !(typeof __DEV__ !== 'undefined' && __DEV__))) {
    authStage('credential verification', 'failed');
    throw new Error('The email or password is incorrect.');
  }
  const hash = await traceAuth('password derivation', () => hashPassword(password, hexToBytes(account.salt)));
  const started = Date.now();
  const verified = matches(hash, hexToBytes(account.password_hash));
  authStage('credential verification', verified ? 'ok' : 'failed', started);
  if (!verified) throw new Error('The email or password is incorrect.');
  const workspace = await traceAuth('database transaction', () => authRepository.openSession(account.id));
  return { session: { userId: account.id }, workspace };
}

export const authService: AuthService = {
  async restore() {
    const session = await authRepository.currentSession();
    if (session && isDemoAccount(session.userId) && !(typeof __DEV__ !== 'undefined' && __DEV__)) {
      await authRepository.clearSession();
      return null;
    }
    return session;
  },

  async register({ fullName, email, password }) {
    const id = randomUUID();
    await authRepository.createAccount({
      id, full_name: fullName.trim(), email: email.trim().toLowerCase(),
      ...await prepareCredentials(password),
    });
    return { userId: id };
  },

  async login(input) {
    return (await loginWithWorkspace(input)).session;
  },

  loginWithWorkspace,

  signOut: authRepository.clearSession,
  resetLocalData: authRepository.reset,
};



