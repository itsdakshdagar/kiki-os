// Decides who should do a job, and so which AI model runs. It is a set of plain rules on this device: no AI call, no cost, no waiting.
// The website's "How it works" section shows these same rules, so what people read is what happens.
export const RULES = [
  { mode: 'ultron', when: 'The hardest thinking and blunt advice', like: 'Is this business plan any good? Be brutally honest.', test: /\b(brutal(ly)?|be honest|no sugar|worst case|think (hard|deeply)|hardest|strategy|should (i|we) (quit|sell|invest|hire|fire|buy)|pros and cons|critique|tear (this|it) apart|prove|root cause|architecture)\b/i },
  { mode: 'vision', when: 'Big jobs with several separate parts', like: 'Research three venues, compare them and draft the emails.', test: /\b(research .{4,}(and|then|,).{4,}|compare .{3,} (and|then) |in parallel|each of (these|them)|for all (of )?(these|my)|step by step and)\b/i, long: 420 },
  { mode: 'jarvis', when: 'Exact work where mistakes cost you', like: 'Check this contract for risky clauses.', test: /\b(contract|legal|invoice|budget|tax|calculate|spreadsheet|formula|code|debug|script|function|sql|audit|review|proofread|analy[sz]e|analysis|report|proposal|plan (my|the|a|our)|exact|carefully|verify)\b/i, long: 260 },
  { mode: 'kiki', when: 'Talking, about anything at all', like: 'I had a rough day. Can we just talk?', test: /^(hi|hello|hey|yo|namaste|good (morning|evening|night|afternoon))\b.{0,24}$|\b(rough|hard|bad|long|terrible) (day|week|night)\b|\b(just|can we|let'?s|want to|wanna) (talk|chat|vent)\b|\bchit ?chat\b|\btalk to me\b|\bhow are you\b|\b(tell me a|know any) jokes?\b|\bi('m| am|'ve been| have been)? (so |very |really |just |a bit |kind of )*(feel(ing)?|sad|tired|stressed|worried|scared|lonely|upset|bored|overwhelmed|happy|excited|angry|heartbroken|anxious)\b|\b(my (boyfriend|girlfriend|wife|husband|mom|mum|dad|parents|best friend))\b|\bwhat (should|would) (i|you) do\b/i },
  { mode: 'friday', when: 'Getting everyday things done', like: 'Reply to Meera and book a call for Tuesday.', test: /\b(summari[sz]e|summary|e?mails?|inbox|reply|send|draft|write|message|book|schedule|calendar|meeting|remind|open|click|type|fill|post|upload|download|find|organi[sz]e my (day|week)|to-?do|task|plan|help me|make|list)\b/i },
  { mode: 'veronica', when: 'Looking after your brain', like: 'What do you know about Aarav?', test: /\b(remember|forget|my (brain|notes|memory)|what do you know|did i (say|tell|promise)|who is my|connect .* notes?)\b/i },
  { mode: 'karen', when: 'Practice and encouragement', like: 'I am nervous about my talk tomorrow.', test: /\b(nervous|practi[cs]e|rehearse|motivate|cheer me|coach me|confiden(t|ce)|advice for me)\b/i },
  { mode: 'edith', when: 'Explaining things simply', like: 'What is inflation?', test: /^(what|who|why|how|when|where|explain|define|teach|tell me about)\b/i },
  { mode: 'dummy', when: 'Quick one-line answers', like: 'Ten names for a cat.', test: /^.{0,40}$/s },
];
// Asking about yourself is a question for the brain, even when it starts with an everyday word.
const FIRST = RULES.find((r) => r.mode === 'veronica');
export function route(text) { const t = String(text).trim(); if (FIRST.test.test(t) && t.length < 200) return 'veronica'; for (const r of RULES) if (r.test.test(t) || (r.long && t.length > r.long)) return r.mode; return 'friday'; }
/** Kiki hands work to the team. Small talk that turned into work goes to Vision, who can lead anything. */
export const routeWork = (text) => { const m = route(text); return ['kiki', 'dummy', 'karen'].includes(m) ? 'vision' : m; };
export const WORKERS = ['vision', 'jarvis', 'friday', 'ultron'];
