import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { authService, type Session } from '../services/auth.service';
import { restaurantService } from '../services/restaurant.service';
import type { Workspace } from './workspace';
import { authStage } from './auth-trace';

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
    let active = true;
    authService.restore().then(async (saved) => {
      const restored = saved ? await restaurantService.workspace(saved.userId)
        .then((data): WorkspaceState => ({ userId: saved.userId, data }))
        .catch((): WorkspaceState => ({ userId: saved.userId, error: 'Could not load the local restaurant workspace.' }))
        : null;
      if (!active) return;
      setWorkspace(restored);
      setSession(saved);
      setReady(true);
    }).catch(() => {
      if (active) setStartupError(true);
    });
    return () => { active = false; };
  }, [startupAttempt]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    restaurantService.workspace(userId).then((data) => {
      if (active) setWorkspace({ userId, data });
    }).catch(() => {
      if (active) setWorkspace((previous) => previous?.userId === userId && previous.data
        ? previous : { userId, error: 'Could not load the local restaurant workspace.' });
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
    setWorkspace(null);
    setRevision((previous) => previous + 1);
  }

  async function register(input: Parameters<typeof authService.register>[0]) {
    setSession(await authService.register(input));
  }

  async function login(input: Parameters<typeof authService.login>[0]) {
    const authenticated = await authService.loginWithWorkspace(input);
    setWorkspace({ userId: authenticated.session.userId, data: authenticated.workspace });
    setSession(authenticated.session);
    authStage('AuthProvider state', 'queued');
  }

  async function signOut() {
    await authService.signOut();
    setSession(null);
    setWorkspace(null);
  }

  async function resetLocalData() {
    await authService.resetLocalData();
    setSession(null);
    setWorkspace(null);
  }

  return {
    ready, startupError, retryStartup, session, register, login, signOut, resetLocalData, reloadWorkspace, refreshWorkspace,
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




