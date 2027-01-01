/** Builds page elements. Text always goes in as text, never as HTML, so nothing an AI or an email says can run as code. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v; else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return el;
}
function inline(text) {
  const out = []; let last = 0;
  for (const m of text.matchAll(/\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|(?<![\w*])\*([^*\s][^*\n]*)\*(?!\w)/g)) { if (m.index > last) out.push(text.slice(last, m.index)); out.push(m[1] ? h('strong', {}, m[1]) : m[2] ? h('code', {}, m[2]) : m[5] ? h('em', {}, m[5]) : h('a', { href: m[4], target: '_blank', rel: 'noopener noreferrer', title: m[4] }, m[3])); last = m.index + m[0].length; }
  out.push(text.slice(last)); return out;
}
export function markdown(text) {
  const out = []; let list = null; const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let m;
    if (/^```/.test(l)) { const code = []; while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]); out.push(h('pre', {}, h('code', {}, code.join('\n')))); list = null; continue; }
    if ((m = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/.exec(l))) { const tag = m[1] ? 'OL' : 'UL'; if (list?.tagName !== tag) out.push(list = h(tag.toLowerCase(), m[1] ? { start: m[1] } : {})); list.append(h('li', {}, inline(m[2]))); continue; }
    if (!l.trim()) { if (!/^\s*(?:[-*•]|\d+[.)])\s/.test(lines[i + 1] || '')) list = null; continue; }
    list = null; out.push((m = /^#{1,4}\s+(.*)/.exec(l)) ? h('h3', {}, inline(m[1])) : h('p', {}, inline(l)));
  }
  return out;
}
