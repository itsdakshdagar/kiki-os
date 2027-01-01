(() => {
// Decides whether an action may run, must be approved, or is refused. The AI cannot change or skip this.
const DANGER = /\b(send|submit|post|publish|share|tweet|reply|forward|pay|buy|purchase|order|checkout|check out|transfer|withdraw|donate|subscribe|book|confirm|approve|accept|agree|allow|grant|authori[sz]e|delete|remove|erase|discard|trash|empty|reset|format|uninstall|install|run|sign out|log ?out|sign in|log ?in|unsubscribe|block|report|leave|call|join|deactivate|cancel (?:plan|subscription|order)|overwrite|replace|yes|don'?t save|end task|shut ?down|restart|भेजें|enviar|envoyer|senden)\b/i;
const MESSAGING = /whatsapp|telegram|slack|teams|discord|messenger|signal|instagram|linkedin|skype|zoom|outlook|thunderbird|gmail|mail|messages|inbox|twitter|\bx\.com|facebook|chatgpt|claude/i;
const SHELL = /^(cmd|powershell|pwsh|windowsterminal|wt|conhost|openconsole|bash|wsl|python|terminal|iterm2?|code|cursor)$/i;
const SHELL_APP = /\b(cmd|command prompt|powershell|terminal|registry|regedit|task scheduler|group policy|wsl|ubuntu|git bash|script editor|automator)\b/i;
/** Places that start programs or open files: what is typed or opened there can run something. */
const OPENER = /^(explorer|searchhost|searchapp|searchui|startmenuexperiencehost|shellexperiencehost|finder|spotlight|alfred|raycast|launchpad)$/i;
const FILES = /^(open|save|select|choose|browse|upload|file upload|insert)\b/i;
/** Text long enough to carry someone's information to a website. Tested on everything typed so far, so splitting it up does not help. */
const CARRIES = /(?:https?:\/\/|\.[a-z]{2,}(?::\d+)?[/?])[^\r\n]{60,}|[^\s/]{60,}\.[a-z]{2,}/i;
const VAULT = /1password|bitwarden|lastpass|dashlane|keepass|nordpass|proton ?pass|credential manager|keychain|authenticator|windows security|user account control|password manager/i;
const MONEY = /\b(net ?banking|internet banking|online banking|bank|hdfc|icici|sbi|yono|kotak|imobile|paypal|razorpay|paytm|phonepe|google pay|gpay|stripe|coinbase|binance|wazirx|zerodha|groww|upstox|brokerage|wallet)\b/i;
const ask = (why) => ({ level: 'ask', why }); const block = (why) => ({ level: 'block', why }); const OK = { level: 'allow' };

const SHAPES = {
  look: {}, screenshot: {}, scroll: { direction: ['up', 'down'] }, volume: { to: ['up', 'down', 'mute', 'unmute'] }, media: { to: ['play', 'next', 'previous'] },
  openApp: { name: 60 }, type: { text: 5000 }, keys: { keys: 40, why: 120 }, click: { id: 'int?', x: 'pct?', y: 'pct?', what: 120, double: 'bool?' },
};
/** Returns a clean copy of the input, or throws. Unknown fields are refused. */
function clean(op, args) {
  const shape = Object.hasOwn(SHAPES, op) && SHAPES[op]; if (!shape) throw new Error('Unknown action.'); if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Bad input.');
  for (const k of Object.keys(args)) if (!Object.hasOwn(shape, k)) throw new Error(`Unknown field ${k.slice(0, 20)}.`); const out = {};
  for (const [k, rule] of Object.entries(shape)) {
    const v = args[k]; if (typeof rule === 'string' && rule.endsWith('?') && v === undefined) continue;
    const good = Array.isArray(rule) ? rule.includes(v) : typeof rule === 'number' ? typeof v === 'string' && v.length > 0 && v.length <= rule : rule === 'bool?' ? typeof v === 'boolean' : Number.isInteger(v) && v >= 0 && v <= (rule === 'pct?' ? 1000 : 100000);
    if (!good) throw new Error(`Bad value for ${k}.`); out[k] = v;
  }
  if (op === 'click' && out.id === undefined && (out.x === undefined || out.y === undefined)) throw new Error('Give an id, or both x and y.'); return out;
}
const KEYS = new Set(['ctrl', 'alt', 'shift', 'win', 'cmd', 'enter', 'tab', 'esc', 'space', 'backspace', 'delete', 'home', 'end', 'pageup', 'pagedown', 'up', 'down', 'left', 'right', ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`), ...'abcdefghijklmnopqrstuvwxyz0123456789']);
const parseKeys = (text) => { const k = text.toLowerCase().split('+').map((x) => x.trim()).map((x) => ({ return: 'enter', escape: 'esc', control: 'ctrl', del: 'delete', windows: 'win', option: 'alt', command: 'cmd' })[x] || x); return k.length && k.length <= 4 && k.every((x) => KEYS.has(x)) ? k : null; };

/** `at` describes the real screen: { process, title, name, type, password, value, typed }. It comes from Windows and this app, never from the AI. */
function assess(op, args, at = {}) {
  const where = `${at.process || ''} ${at.title || ''}`; const opener = OPENER.test(at.process || '');
  if (['look', 'screenshot'].includes(op)) return VAULT.test(where) ? block('A password or security window is open, so I will not look at it.') : OK;
  if (['volume', 'media', 'scroll'].includes(op)) return OK;
  if (op === 'openApp') return VAULT.test(args.name) ? block('Password apps stay off limits.') : /[\\/:*?"<>|]/.test(args.name) ? block('Only installed apps can be opened, by name.') : SHELL_APP.test(args.name) ? ask('This app can change how your computer works.') : OK;
  if (VAULT.test(where)) return block('Password and security windows stay off limits.');
  if (MONEY.test(where)) return block('Banking and payment windows stay off limits. Please do this part yourself.');
  if (op === 'type') { if (at.password) return block('That is a password field. Please type it yourself.'); if (SHELL.test(at.process || '')) return ask('This types into a command window.'); if (/^(run|run\.\.\.)$/i.test(at.title || '')) return ask('This types into the Run box.'); if (opener) return ask('What is typed here can start a program.'); if (/^\s*(?:javascript|data|file|chrome|edge):/i.test(`${at.typed || ''}${args.text}`) || CARRIES.test(`${at.typed || ''}${args.text}`.slice(-6000))) return ask('This is a long web address, which can carry your information to a website.'); return /[\r\n]/.test(args.text) ? ask('This text has line breaks, which can send a message.') : OK; }
  if (op === 'keys') {
    const k = parseKeys(args.keys); if (!k) return block('Those keys are not supported.'); const mods = k.filter((x) => ['ctrl', 'alt', 'shift', 'win', 'cmd'].includes(x)); const main = k.filter((x) => !mods.includes(x));
    if (SHELL.test(at.process || '')) return ask('This presses keys in a command window.'); if (main.includes('enter') && opener) return ask('This can start a program or open a file.'); if (main.includes('enter') && FILES.test(at.title || '')) return ask('This opens, saves or uploads a file.'); if (main.includes('enter') && CARRIES.test(at.value || '')) return ask(`This opens a long web address, which can carry your information to a website: ${at.value.slice(0, 200)}`);
    if (main.includes('f12') || (mods.includes('ctrl') && mods.includes('shift') && ['i', 'j', 'c', 'k'].some((x) => main.includes(x))) || (mods.includes('alt') && main.includes('f11'))) return ask('This opens a window where commands can run.'); if (main.includes('enter') && (mods.length || MESSAGING.test(where) || at.process === undefined)) return ask('This may send something.'); if (main.includes('enter') && DANGER.test(at.name || '')) return ask(`This presses "${at.name}".`);
    if (main.includes('space') && DANGER.test(at.name || '')) return ask(`This presses "${at.name}".`); if (main.includes('delete') || (main.includes('d') && mods.includes('ctrl')) || (main.includes('backspace') && mods.some((m) => m !== 'shift'))) return ask('This may delete something.'); if (mods.includes('alt') && main.includes('f4')) return ask('This closes the window.');
    if (mods.some((m) => ['win', 'cmd'].includes(m)) && ['r', 'x', 'l', 'q', 'space'].some((x) => main.includes(x))) return ask('This is a system shortcut.'); return OK;
  }
  if (op === 'click') { const name = (at.name || '').trim(); if (at.password) return OK; if (opener && (args.double || /^search/i.test(at.process) || FILES.test(name))) return ask(`This opens "${name.slice(0, 80) || 'something without a name'}", which can start a program.`); if (FILES.test(name) && FILES.test(at.title || '')) return ask('This opens, saves or uploads a file.'); if (!name) return ask('The screen does not say what this button is.'); if (DANGER.test(name) || DANGER.test(args.what)) return ask(`This presses "${name.slice(0, 80)}".`); if (SHELL_APP.test(name) && /button|menu|list/i.test(at.type || '')) return ask('This app can change how your computer works.'); return OK; }
  return block('Unknown action.');
}
const KikiRisk = { assess, clean, parseKeys, RULES: { DANGER, MESSAGING, VAULT, MONEY, CARRIES } };
globalThis.KikiRisk = KikiRisk; if (typeof module !== 'undefined') module.exports = KikiRisk;
})();
