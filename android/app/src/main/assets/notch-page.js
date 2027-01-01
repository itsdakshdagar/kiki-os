// The notch over other apps. Its window is only as tall as the notch, so the rest of the screen stays usable.
let last = 'work'; const notch = new globalThis.KikiNotch({ hover: false, onstop: () => window.Shell.stop(), onsize: (_w, h) => window.Shell.size(h + 12) }); notch.el.style.setProperty('--n-top', `${window.Shell.top()}px`); notch.set({ state: 'work', text: 'Working' });
notch.line.addEventListener('click', () => { if (last === 'idle') window.Shell.back(); }); window.tell = (o) => { if (o.state) last = o.state; notch.set(o); };
