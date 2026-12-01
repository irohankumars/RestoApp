import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { removePush, pushIsRegistered } from '../features/operations/push-registration';

import { currentRemoteSession, remoteAuth, requireRemoteSession, saveRemoteSession, signOutRemote } from './remote-session';
import type { Workspace } from './workspace';
type Session = { userId: string };

type WorkspaceState = { userId: string; data?: Workspace; error?: string };

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function useAuthState() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [startupError, setStartupError] = useState(false);
  const [startupAttempt, setStartupAttempt] = useState(0);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [revision, setRevision] = useState(0);
  const userId = session?.userId;

  useEffect(() => {
    if (!userId) return;
    const refresh = () => setRevision((previous) => previous + 1);
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 60_000);
    return () => { foreground.remove(); clearInterval(timer); };
  }, [userId]);

  useEffect(() => {
    let active = true;
    currentRemoteSession().then(async (saved) => {
      const restored = saved ? await remoteAuth().workspace(saved)
        .then((data): WorkspaceState => ({ userId: saved.user.id, data }))
        .catch((): WorkspaceState => ({ userId: saved.user.id, error: 'Could not load the restaurant workspace.' }))
        : null;
      if (!active) return;
      setWorkspace(restored);
      setSession(saved ? { userId: saved.user.id } : null);
      setReady(true);
    }).catch(() => {
      if (active) setStartupError(true);
    });
    return () => { active = false; };
  }, [startupAttempt]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    currentRemoteSession().then(async (activeSession) => {
      if (!activeSession || activeSession.user.id !== userId) {
        if (active) {
          setSession(null);
          setWorkspace(null);
        }
        return;
      }
      const data = await remoteAuth().workspace(activeSession);
      if (active) setWorkspace({ userId, data });
    }).catch(() => {
      if (active) setWorkspace((previous) => previous?.userId === userId && previous.data
        ? previous : { userId, error: 'Could not load the restaurant workspace.' });
    });
    return () => { active = false; };
  }, [revision, userId]);

  function retryStartup() {
    setStartupError(false);
    setStartupAttempt((previous) => previous + 1);
  }

  function refreshWorkspace() {
    setRevision((previous) => previous + 1);
  }

  function reloadWorkspace() {
    setRevision((previous) => previous + 1);
  }

  async function register(input: { email: string; password: string; fullName: string }) {
    const client = remoteAuth();
    if (__DEV__) console.info('[restoapp-auth] signup configuration validated');
    const result = await client.register(input.email, input.password, input.fullName);
    if (__DEV__) console.info('[restoapp-auth] signup accepted', { confirmationRequired: result.confirmationRequired });
    if (result.session) {
      const saved = await saveRemoteSession(result.session);
      setSession({ userId: saved.user.id });
    }
    return result.confirmationRequired;
  }

  async function login(input: { email: string; password: string }) {
    const saved = await saveRemoteSession(await remoteAuth().signIn(input.email, input.password));
    setSession({ userId: saved.user.id });
  }

  async function signOut() {
    try {
      const restaurant = workspace?.data?.membership?.restaurant.id;
      if (restaurant && await pushIsRegistered()) {
        await removePush(restaurant);
      }
      await signOutRemote();
    } finally {
      if (!await currentRemoteSession().catch(() => null)) {
        setSession(null);
        setWorkspace(null);
      }
    }
  }

  async function createRestaurant(input: Parameters<ReturnType<typeof remoteAuth>['createRestaurant']>[1]) {
    await remoteAuth().createRestaurant(await requireRemoteSession(), input);
    reloadWorkspace();
  }
  return {
    ready, startupError, retryStartup, session, register, login, signOut, createRestaurant, reloadWorkspace, refreshWorkspace,
    workspace: workspace && workspace.userId === userId ? workspace : null,
  };
}

const AuthContext = createContext<ReturnType<typeof useAuthState> | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  return <AuthContext.Provider value={useAuthState()}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider is required.');
  return auth;
}




