// The last stop of a sign-in that began in an installed app: it hands the one-time code to the app and steps aside.
import { ERRORS } from './signin-words.js';
const $ = (id) => document.getElementById(id); const p = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, '', location.pathname);
const grant = /^[\w-]{20,8192}$/.test(p.get('grant') || '') ? p.get('grant') : ''; const error = Object.hasOwn(ERRORS, p.get('error')) ? p.get('error') : '';
if (grant || error) {
  $('head').textContent = grant ? 'You are signed in' : 'Not signed in yet'; $('text').textContent = grant ? 'Going back to KIKI OS. If it does not open by itself, press the button.' : ERRORS[error];
  if (/Android/.test(navigator.userAgent)) { // Names our own app, so no other app can pick the code up.
    const to = `intent://auth?${grant ? `grant=${grant}` : `error=${error}`}#Intent;scheme=kikios;package=dev.kikios.app;end`; $('open').href = to; $('open').hidden = false; location.href = to;
  } else if (!grant) $('text').textContent += ' Go back to KIKI OS to try again.';
}
