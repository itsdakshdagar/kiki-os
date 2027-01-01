// Tools run in a sealed page: no cookies, no network, no access to Kiki itself. This small script is their only way to talk to it.
// It runs before the tool does. A browser's page rules do not cover video-call connections or early look-ups from <link>, so the first part
// takes those away, and stops a tool making a <link> or a second frame where they would come back.
const LOCK = `(()=>{const ap=Reflect.apply,ex=RegExp.prototype.exec,W=window,no=()=>{throw new TypeError('Tools cannot make frames or links to other files.')};
for(const k of ['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','RTCIceTransport','XSLTProcessor'])Object.defineProperty(W,k,{value:undefined,writable:false,configurable:false});
const nm=Object.getOwnPropertyDescriptor(Element.prototype,'localName').get,root=Object.getOwnPropertyDescriptor(Document.prototype,'documentElement').get;
const ok=e=>{if(e){const n=ap(nm,e,[]);if(n==='iframe'||n==='link')no()}return e};
const fix=(o,k,v)=>Object.defineProperty(o,k,{value:v,writable:false,configurable:false});
for(const k of ['createElement','createElementNS']){const f=Document.prototype[k];fix(Document.prototype,k,function(...a){return ok(ap(f,this,a))})}
const cd=DOMImplementation.prototype.createDocument;fix(DOMImplementation.prototype,'createDocument',function(...a){const d=ap(cd,this,a);ok(ap(root,d,[]));return d});
if(W.CustomElementRegistry){const f=CustomElementRegistry.prototype.define;fix(CustomElementRegistry.prototype,'define',function(n,c){return ap(f,this,[n,c])})}
for(const k of ['write','writeln'])fix(Document.prototype,k,no);
const bad=/<(?:[^\\s<>\\/]*:)?(?:iframe|link)[\\s\\/>]|<!entity/i;const T=W.trustedTypes;
if(T)T.createPolicy('default',{createHTML:s=>{if(ap(ex,bad,[s]))no();return s},createScript:s=>s});
})();`;
const BRIDGE = LOCK + `(()=>{let n=0;const w=new Map();addEventListener('message',e=>{if(e.source!==parent)return;const m=e.data;if(!m||m.kiki!==1||!w.has(m.i))return;const [y,x]=w.get(m.i);w.delete(m.i);m.error?x(new Error(m.error)):y(m.result)});
const call=(op,a={})=>new Promise((y,x)=>{const i=++n;w.set(i,[y,x]);parent.postMessage({kiki:1,i,op,a},'*')});
window.kiki=Object.freeze({me:()=>call('me'),people:()=>call('people'),departments:()=>call('departments'),list:c=>call('list',{coll:c}),add:(c,value,o={})=>call('add',{coll:c,value,to:o.to,shared:o.shared}),update:(id,value)=>call('update',{id,value}),remove:id=>call('remove',{id}),
watch(c,fn){let last='',off=false;const go=async()=>{if(off)return;try{const l=await call('list',{coll:c});const s=JSON.stringify(l);if(s!==last){last=s;fn(l)}}catch(e){console.warn(e)}setTimeout(go,document.hidden?15000:3000)};go();return()=>{off=true}}})})();`;
export const TOOL_CSP = "sandbox allow-scripts allow-forms allow-modals allow-downloads; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; require-trusted-types-for 'script'; trusted-types default";
/** The lock always comes first, whatever the file starts with. */
export function toolPage(html) {
  const rest = html.replace(/^\s*<!doctype[^>]*>/i, '').replace(/<(\/?)(iframe|link)(?=[\s\/>])/gi, '<$1x-$2');
  return `<!doctype html><script>${BRIDGE}</script><meta charset="utf-8"><meta name="viewport" content="width=device-width">${rest}`;
}
