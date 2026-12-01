const status = document.getElementById('status');
const verify = document.getElementById('verify');
const form = document.getElementById('reset');
const password = document.getElementById('password');
const confirmation = document.getElementById('confirmation');
let token = new URLSearchParams(location.search).get('token_hash');
let accessToken;
history.replaceState(null, '', location.pathname);

async function request(body, authorization) {
  const headers = { 'Content-Type': 'application/json' };
  if (authorization) headers.Authorization = 'Bearer ' + authorization;
  return fetch('/api/recover-password', { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
}

status.textContent = token ? 'Continue to verify your recovery link.' : 'This recovery link is missing. Request a new link from RestoApp.';
verify.hidden = !token;
verify.addEventListener('click', async () => {
  verify.disabled = true;
  try {
    const response = await request({ token_hash: token });
    if ([400, 401, 403, 410, 422].includes(response.status)) {
      status.textContent = 'This link is invalid, expired or already used. Request a new link from RestoApp.';
      verify.hidden = true;
      token = undefined;
      return;
    }
    if (!response.ok) throw new Error();
    ({ accessToken } = await response.json());
    token = undefined;
    verify.hidden = true;
    form.hidden = false;
    status.textContent = 'Enter and confirm a new password.';
  } catch {
    status.textContent = 'Recovery is temporarily unavailable. Please try again.';
  } finally {
    verify.disabled = false;
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (password.value !== confirmation.value || new TextEncoder().encode(password.value).length > 72) {
    status.textContent = 'Enter matching passwords of at least 8 characters and at most 72 bytes.';
    return;
  }
  const submit = form.querySelector('button');
  submit.disabled = true;
  try {
    const response = await request({ password: password.value }, accessToken);
    if (response.status === 401 || response.status === 403) {
      accessToken = undefined;
      form.reset();
      form.hidden = true;
      status.textContent = 'Your recovery session expired. Request a new link from RestoApp.';
      return;
    }
    if (response.status === 400 || response.status === 422) {
      status.textContent = 'Supabase rejected this password. Choose a different password.';
      return;
    }
    if (!response.ok) throw new Error();
    accessToken = undefined;
    form.reset();
    form.hidden = true;
    status.textContent = 'Password updated. Return to RestoApp and sign in with your new password.';
  } catch {
    status.textContent = 'Could not confirm the update. Try signing in with the new password before retrying.';
  } finally {
    submit.disabled = false;
  }
});
