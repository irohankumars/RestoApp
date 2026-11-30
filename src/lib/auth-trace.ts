export function authStage(stage: string, status: string, started = Date.now()) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[local-auth]', stage, status, Date.now() - started, 'ms');
  }
}

export async function traceAuth<T>(stage: string, operation: () => T | Promise<T>): Promise<T> {
  const started = Date.now();
  authStage(stage, 'started', started);
  try {
    const result = await operation();
    authStage(stage, 'ok', started);
    return result;
  } catch (error) {
    authStage(stage, 'failed', started);
    throw error;
  }
}
