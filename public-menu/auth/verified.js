const fragments = new URLSearchParams(location.hash.slice(1));
let token = fragments.get('token_hash');
history.replaceState(null, '', '/auth/verified');

const heading = document.querySelector('#heading');
const status = document.querySelector('#status');
const confirm = document.querySelector('#confirm');

function invalid() {
  token = null;
  confirm.hidden = true;
  heading.textContent = 'Confirmation link unavailable';
  status.textContent = 'This link is invalid, expired, or already used. Return to RestoApp and request a new confirmation email.';
}

if (!token || fragments.get('type') !== 'signup') {
  invalid();
} else {
  status.textContent = 'Confirm your email address to finish setting up your RestoApp account.';
  confirm.hidden = false;
  confirm.addEventListener('click', async () => {
    confirm.disabled = true;
    status.textContent = 'Verifying your email…';
    try {
      const response = await fetch('/api/verify-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token_hash: token }),
      });
      if (response.status === 400) return invalid();
      if (!response.ok) throw new Error();
      token = null;
      confirm.hidden = true;
      document.querySelector('#check').hidden = false;
      heading.textContent = 'Email successfully verified';
      status.textContent = 'Thank you! Your email has been confirmed. You may now return to the RestoApp application and sign in.';
    } catch {
      status.textContent = 'Verification could not finish. Check your connection and try again.';
      confirm.disabled = false;
    }
  });
}
