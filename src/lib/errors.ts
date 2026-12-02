const catalog = {
  offline: ["You're offline. Check your internet connection and try again.", 'retry'],
  connection: ['Unable to connect. Please check your internet connection and try again.', 'retry'],
  unavailable: ['RestoApp is temporarily unavailable. Please try again shortly.', 'retry'],
  timeout: ['This is taking longer than expected. Please try again.', 'retry'],
  credentials: ['Incorrect email or password.', 'correct'],
  unverified: ['Please verify your email address before signing in.', 'verify'],
  expired: ['Your session has expired. Please sign in again.', 'sign-in'],
  forbidden: ["You don't have permission to perform this action.", 'none'],
  save: ['Unable to save your changes. Please try again.', 'none'],
  load: ['Unable to load information. Please try again.', 'retry'],
  occupied: ['This table is already occupied. Please select another table.', 'choose-table'],
  duplicate: ['This request has already been processed.', 'none'],
  uncertain: ["We're checking whether your request was completed.", 'reconcile'],
  unexpected: ['Something went wrong. Please try again.', 'none'],
  cooldown: ['Please wait before trying again.', 'none'],
} as const;

const allowedValidation = new Set([
  'Enter a valid email address.', 'Use at least 8 characters.', 'Use at most 72 characters.',
  'Please complete the required offer details.', 'This offer has been updated. Please refresh and try again.',
  'Passwords must match.', 'Enter your password.', 'Enter your full name.',
  'Enter your restaurant name.', 'Enter a restaurant type.', 'Enter a valid contact number.',
  'Enter matching passwords between 8 and 72 characters.',
  'Enter a valid quantity for this status.',
  'Enter a quantity between 1 and 999.',
  'Enter a guest count within table capacity.',
  'Enter valid dates in YYYY-MM-DD format.',
  'The end date must be on or after the start date.',
  'Choose a dietary classification.', 'Enter an item name.',
  'Enter both times in 24-hour HH:MM format.', 'Opening and closing times must differ.',
  'Wait a minute before requesting another recovery link.',
  'Please wait before requesting another confirmation email.',
  'Select an available table.', 'Select at least one food item.',
  'Add an active restaurant section before publishing dining tables.',
  'Allow notifications in device settings to enable push.',
  'Sharing is unavailable on this device.',
  'Close active sessions before removing their tables',
  'Resolve all outstanding items before closing',
  'The draft changed. Reopen the editor.',
  'An item is no longer available',
  'Quantity changed. Refresh and try again',
  'A category with this name already exists',
]);

type Context = 'unexpected' | 'load' | 'save' | 'mutation';
type Kind = keyof typeof catalog;

export function classifyError(error: unknown, context: Context = 'unexpected', online = globalThis.navigator?.onLine) {
  const details = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const message = typeof details.message === 'string' ? details.message : '';
  const code = details.code;
  const status = typeof details.status === 'number' ? details.status : 0;
  let kind: Kind = context === 'mutation' ? 'save' : context;
  if (code === 'invalid_credentials') kind = 'credentials';
  else if (code === 'email_not_confirmed') kind = 'unverified';
  else if (code === '42501' || status === 403) kind = 'forbidden';
  else if (status === 401 || code === 'PGRST301' || message === 'Please sign in again.') kind = 'expired';
  else if (message === 'Table already occupied' && code === '23505') kind = 'occupied';
  else if (message === 'Request already used' || message === 'Claim request already used') kind = 'duplicate';
  else if (status === 429) kind = 'cooldown';
  else if (status === 408 || details.name === 'AbortError' || details.name === 'TimeoutError') kind = 'timeout';
  else if (status >= 500) kind = 'unavailable';
  else if (online === false) kind = 'offline';
  else if (/unable to resolve host|ENOTFOUND|EAI_AGAIN|unknownhostexception|network request failed|failed to fetch/i.test(message)) kind = 'connection';
  else if (allowedValidation.has(message)) return { kind: 'validation' as const, message, recovery: 'correct' as const, retryable: false };
  if (context === 'mutation' && ['timeout', 'unavailable', 'connection', 'offline'].includes(kind)) kind = 'uncertain';
  const [safeMessage, recovery] = catalog[kind];
  return { kind, message: safeMessage, recovery, retryable: recovery === 'retry' && context !== 'save' };
}

declare const __DEV__: boolean;

export function safeFieldError(message: string) {
  return allowedValidation.has(message) ? message : 'Check this field and try again.';
}

export function errorPresentation(message: string) {
  const connection = message === catalog.connection[0];
  return {
    heading: connection ? 'Unable to connect' : 'Something needs attention',
    description: connection ? 'Please check your internet connection and try again.' : message,
    retryable: (Object.values(catalog).find(([text]) => text === message)?.[1]) === 'retry',
  };
}

export function safeErrorMessage(error: unknown, context?: Context) {
  const result = classifyError(error, context);
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[restoapp-error]', result.kind, context ?? 'unexpected');
  }
  return result.message;
}
