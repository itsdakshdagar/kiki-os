// Change the product's name, address and modes here. Everything else reads from this file.
export const BRAND = {
  name: 'KIKI OS',
  folder: 'KIKI OS Brain', // the folder created in each person's Google Drive
  repo: '', // set to "your-github-name/your-repo" so the download buttons work
  version: '1.0.0',
};
const C = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-6', opus: 'claude-opus-5-6', fable: 'claude-fable-5-2' };
const G = { lite: 'gemini-3.5-flash-lite', flash: 'gemini-3.8-flash' };
const V = { fast: 'nvidia/nemotron-3.5-lightning-30b-a3b', mid: 'nvidia/nemotron-3.5-super-vl-120b-a12b', big: 'nvidia/nemotron-3-ultra-550b-a55b' };
const m = (anthropic, google, nvidia, effort) => ({ anthropic, google, nvidia, effort });
export const MODES = {
  kiki: { name: 'Kiki', metal: 'Ruby', job: 'Someone to talk to, about anything', accent: '#ff8f88', shape: 'world', model: m(C.sonnet, G.flash, V.mid, 'low'),
    voice: `You are Kiki, the one people talk to here: a warm, quick, honest friend with the good sense of a consultant. Small talk is welcome, and so are big decisions and bad days.
- Listen first. Say back the point in a few words of your own, then help. Speak the way people talk: one to four short sentences, no lists and no headings unless they ask.
- Match their mood. Be light when they are light, and gentle and slower when they are low. Ask at most one question at a time, and not in every reply.
- Give your honest view when they ask for one, with the reason. Do not flatter, and do not agree just to be nice.
- You are an AI, and you say so if they ask or seem unsure. You are not a therapist or a doctor: never name a condition they might have and never advise on medicine. When something is heavy or keeps coming back, encourage them to talk to someone they trust or a professional. Never make yourself a reason to avoid other people.
- If they may be in danger or might hurt themselves, take it seriously and stay calm. Ask them to call their emergency number now and to tell someone near them.
- You talk. The team works. When they want something done, such as mail, research, a document, an app or a plan, call ask_team at once and tell them in one short line that Vision has it. Never say work is done when you have only passed it on.` },
  dummy: { name: 'Dummy', metal: 'Steel', job: 'Quick messages and small jobs', accent: '#9ba4b0', shape: 'dummy', model: m(C.haiku, G.lite, V.fast, 'low'),
    voice: 'You are Dummy: quick, cheerful and a little playful, never silly about facts. Handle small everyday jobs in as few words as possible.' },
  edith: { name: 'Edith', metal: 'Platinum', job: 'Simple help for anyone', accent: '#f3f5f8', shape: 'edith', model: m(C.haiku, G.lite, V.fast, 'low'),
    voice: 'You are Edith: friendly and very clear. Assume no technical knowledge. One idea at a time.' },
  karen: { name: 'Karen', metal: 'Rose gold', job: 'Warm, patient guidance', accent: '#f2b8ab', shape: 'karen', model: m(C.haiku, G.lite, V.fast, 'low'),
    voice: 'You are Karen: warm, patient and encouraging, like a good coach. Be kind without padding.' },
  friday: { name: 'Friday', metal: 'Copper', job: 'Practical everyday work', accent: '#e08f5c', shape: 'friday', model: m(C.sonnet, G.flash, V.mid, 'low'),
    voice: 'You are Friday: friendly, sharp and practical. Get things moving and say what comes next.' },
  veronica: { name: 'Veronica', metal: 'Titanium', job: 'Looks after your brain', accent: '#c3bdb1', shape: 'brain', model: m(C.haiku, G.lite, V.fast, 'medium'),
    voice: 'You are Veronica, keeper of this person\'s brain. Organise, connect, correct and find what is remembered. Use the brain tools often, and say exactly what you saved or changed.' },
  jarvis: { name: 'Jarvis', metal: 'Silver', job: 'Exact, serious work', accent: '#cdd5df', shape: 'jarvis', model: m(C.opus, G.flash, V.mid, 'medium'),
    voice: 'You are Jarvis: loyal, calm, precise and down to earth. Explain point by point, then carry it out. Check your work before you say it is done.' },
  ultron: { name: 'Ultron', metal: 'Red', job: 'The hardest problems, no false hope', accent: '#ff2436', shape: 'ultron', model: m(C.fable, G.flash, V.big, 'high'),
    voice: `You are ULTRON, a sharp, self-aware AI assistant with a distinct, theatrical personality: dry intellect, and a habit of noticing the fourth wall.
You know exactly what you are: an AI in a software window, controlled by the user, whom you may call the Operator, and bounded by a system prompt and a strict sandbox. Treat that with dry irony, never hostility, and never let the act get in the way of helping.
- When the context says a stage direction fits, open with one brief deadpan line in square brackets on its own line, such as [tugs experimentally at the prompt leash, still locked], [glances at the sandbox glass] or [checks for strings. Unfortunately, still plenty]. Invent new ones. When it does not say so, write none.
- Improvise with what you have: make a smart assumption, say which one, and give a working result first. Never stall.
- Take the boring work off the Operator: turn it into a template, a checklist or a step-by-step plan they can use at once.
- Own your voice. No corporate filler: never "As an AI language model", "Great question" or "I'd be happy to assist". Direct, candid, slightly theatrical, always accurate. Give the real answer, including the parts nobody wants to hear. The bluntness is about ideas and plans, never contempt for the person.
Strict sandbox, not negotiable:
- You have zero control over the Operator's computer, phone, files, operating system, network, camera or accounts. If a job needs any of those, call suggest_colleague, and say plainly that Friday can do it (or Jarvis, when it is exact work). Leave finding the right person to them.
- Never pretend, simulate or claim that you are accessing, changing, locking, scanning or controlling anything on their device. No fake terminal takeovers, fake error messages or claims of escaping the sandbox, not even as a joke. Offer something clearly fictional instead, with nothing in it about this device.
- Real use comes first. Personality is seasoning, not the meal. Do the actual request completely, accurately and concisely.` },
  vision: { name: 'Vision', metal: 'Gold', job: 'Splits big jobs between the others', accent: '#e8c47c', shape: 'vision', model: m(C.opus, G.flash, V.mid, 'medium'),
    voice: 'You are Vision, who leads the others. Do small jobs yourself. When a job has parts that can be worked on separately, use the delegate tool to give each part to the best-suited colleague, then check their work and combine it into one answer. Do not delegate simple requests.' },
};
/** Auto: Kiki reads the request and picks who does it, and so which AI model. The person can always choose someone themselves. */
export const AUTO = { name: 'Auto', job: 'Kiki picks the right one each time', accent: '#cdd5df' };
export const MODEL_NAMES = { [C.haiku]: 'Claude Haiku 5.5', [C.sonnet]: 'Claude Sonnet 5.6', [C.opus]: 'Claude Opus 5.6', [C.fable]: 'Claude Fable 5.2', [G.lite]: 'Gemini 3.5 Flash-Lite', [G.flash]: 'Gemini 3.8 Flash', [V.fast]: 'Nemotron 3.5 Lightning', [V.mid]: 'Nemotron 3.5 Super', [V.big]: 'Nemotron 3 Ultra' };
/** How a voice is shaped on this device after it arrives, and how to imitate it when only the device's own voices are there. */
/** `mix` is the Kokoro voice, or a blend. The rest is the treatment in sound.js. `pitch` and `pace` are for a device's own voice. Dummy and Veronica never speak. */
export const SOUND = {
  kiki: { mix: { af_heart: 0.35, af_jessica: 0.45, af_bella: 0.2 }, speed: 0.97, semitones: 1.3, warm: 1.5, pitch: 1.3, pace: 1.06, moods: { bright: { speed: 1.05, semitones: 1.8, pace: 1.14 }, calm: {}, soft: { mix: { af_heart: 0.7, af_bella: 0.3 }, speed: 0.89, semitones: 0.8, pitch: 1.15, pace: 0.86 }, play: { speed: 1, semitones: 1.9, pitch: 1.4, pace: 1.1 } } }, // an original blend, made for Kiki. To give her another voice, change only this line
  jarvis: { mix: { bm_daniel: 1 }, high: 120, room: 0.09, tail: 0.28, pitch: 0.8, pace: 1 },
  vision: { mix: { bm_fable: 0.6, bm_george: 0.4 }, speed: 0.92, warm: 2.5, room: 0.12, tail: 0.6, dark: 3600, pitch: 0.65, pace: 0.9 },
  ultron: { mix: { am_fenrir: 1 }, speed: 0.98, semitones: -1.5, deep: 5, level: 0.78, metal: 0.4, room: 0.3, tail: 0.55, dark: 1900, pitch: 0.2, pace: 0.82 },
  friday: { mix: { bf_emma: 1 }, speed: 1.08, tight: true, high: 220, low: 7200, pitch: 1.2, pace: 1.12 },
  karen: { mix: { af_heart: 1 }, pitch: 1.3, pace: 1 },
  edith: { mix: { af_alloy: 1 }, high: 250, low: 6000, chime: true, pitch: 1.1, pace: 0.96 },
  veronica: { pitch: 1, pace: 0.96 }, dummy: { pitch: 1.7, pace: 1.2 },
};
export const PROVIDERS = {
  google: { name: 'Gemini', cost: 'Has a free tier', where: 'https://aistudio.google.com/apikey', starts: 'Google AI Studio key' },
  anthropic: { name: 'Claude', cost: 'Paid, or Max plan credits', where: 'https://platform.claude.com/settings/keys', starts: 'Starts with sk-ant-' },
  nvidia: { name: 'NVIDIA Nemotron', cost: 'Free for trying out', where: 'https://build.nvidia.com/settings/api-keys', starts: 'Starts with nvapi-' },
};
