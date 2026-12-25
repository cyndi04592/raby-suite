'use strict';
/* v483 字的真正外框（ai.html 載入）：rabyFonts
   Chrome、Edge 電腦版可以請使用者允許後讀電腦裡的字型檔（queryLocalFonts），所以「文字轉外框」和匯出 PDF 的字
   可以用字型原本的曲線，不用把字畫成圖再描。讀字型檔的程式借 pdf.js 那一套（rabyVecIn.engine()）。
   拿不到就回傳 null，呼叫的地方照舊用原本的做法：不允許、Safari／Firefox、手機、可變字型的其他粗細、電腦自己加粗或弄斜的字、字型裡沒有的字。
   用法：await rabyFonts.ready([文字的 SVG 元素或 {font,weight,italic,text}],{ask:true}) → 之後 glyphs(元素) 是同步的。
   每個字的位置都問瀏覽器（getStartPositionOfChar），所以字距、對齊、沿路徑、直排都跟畫面一樣。 */
(()=>{
let list=null,E=null,asked=false;const FC=new Map(),FACE=new Map();
const can=()=>typeof window.queryLocalFonts==='function';
async function state(){if(!can())return'none';try{return(await navigator.permissions.query({name:'local-fonts'})).state;}catch(e){return'prompt';}}
/* 字型清單：第一次會跳出瀏覽器的詢問（要在使用者點了之後才能叫） */
async function open(ask){if(list)return true;const st=await state();if(st==='none'||st==='denied')return false;if(st==='prompt'){if(!ask||asked)return false;asked=true;if(typeof toast==='function')toast('瀏覽器會問能不能看電腦裡的字型：按「允許」，字才會用原本的線條');}
  try{const q=await queryLocalFonts();if(!q.length)return false;E=E||await rabyVecIn.engine();list=new Map();for(const f of q)for(const k of[f.family,f.fullName,f.postscriptName]){const n=String(k||'').toLowerCase();if(!n)continue;if(!list.has(n))list.set(n,[]);const a=list.get(n);if(!a.includes(f))a.push(f);}return true;}catch(e){return false;}}
const GEN=/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-.*|math|emoji|fangsong)$/i;
const fams=css=>{return(String(css||'').match(/"[^"]*"|'[^']*'|[^,"']+/g)||[]).map(v=>v.trim().replace(/^["']|["']$/g,'').trim()).filter(Boolean);};
const WN=[[/thin|hairline/i,100],[/extra ?light|ultra ?light/i,200],[/semi ?light|demi ?light/i,350],[/light/i,300],[/medium/i,500],[/semi ?bold|demi/i,600],[/extra ?bold|ultra ?bold/i,800],[/black|heavy/i,900],[/bold|粗體/i,700]];
const wOf=f=>{const s=f.style+' '+f.fullName;for(const[r,w]of WN)if(r.test(f.style||''))return w;for(const[r,w]of WN)if(r.test(s))return w;return 400;},iOf=f=>/italic|oblique|斜體/i.test(f.style+' '+f.fullName);
/* 同一家字型裡挑粗細，規則跟瀏覽器一樣；要粗體但沒有粗體檔（瀏覽器自己加粗的）就不行 */
function pick(name,w,it){const a=list&&list.get(name.toLowerCase());if(!a)return null;const c=a.filter(f=>iOf(f)===!!it);if(!c.length)return null;const s=[...new Set(c.map(wOf))].sort((x,y)=>x-y);let v;
  if(s.includes(w))v=w;else if(w>=400&&w<=500)v=s.find(x=>x>w&&x<=500)??[...s].reverse().find(x=>x<w)??s.find(x=>x>500);else if(w<400)v=[...s].reverse().find(x=>x<w)??s.find(x=>x>w);else v=s.find(x=>x>w)??[...s].reverse().find(x=>x<w);
  if(w>=600&&v<600)return null;return c.find(f=>wOf(f)===v);}
/* 讀一個字型檔（.ttc 裡有好幾套，照名字找） */
function load(f){if(FC.has(f))return FC.get(f);const p=(async()=>{try{const b=new Uint8Array(await(await f.blob()).arrayBuffer()),dv=new DataView(b.buffer),tag=String.fromCharCode(...b.subarray(0,4));let base=0;
    if(tag==='ttcf'){const n=dv.getUint32(8);for(let i=0;i<n;i++){const o=dv.getUint32(12+4*i);if(names(E.sfnt(b,o)).includes(f.postscriptName)){base=o;break;}}if(!base)return null;}
    const s=E.sfnt(b,base),T=s&&s.T;if(!T||!T.head||!T.hmtx||!T.hhea)return null;const g=E.parseTT(b,base);if(!g||!g.cmaps)return null;const cm=g.cmaps[310]||g.cmaps[31]||g.cmaps[4]||g.cmaps[3]||g.cmaps[6]||g.cmaps[30];if(!cm)return null;
    let wght=null;if(T.fvar){const o=T.fvar.o,ax=o+dv.getUint16(o+4),n=dv.getUint16(o+8),sz=dv.getUint16(o+10);for(let i=0;i<n;i++){const q=ax+i*sz;if(String.fromCharCode(...b.subarray(q,q+4))==='wght')wght=dv.getInt32(q+8)/65536;}}
    const up=dv.getUint16(T.head.o+18)||1000,nh=dv.getUint16(T.hhea.o+34),sym=!g.cmaps[31]&&!g.cmaps[310]&&g.cmaps[30];
    const F={up,g,wght,gid:c=>cm.get(c)||(sym?cm.get(0xF000+c):0)||0,adv:i=>dv.getUint16(T.hmtx.o+4*Math.min(i,nh-1))/up,ul:T.post?[dv.getInt16(T.post.o+8)/up,dv.getInt16(T.post.o+10)/up]:[-.1,.05],pc:new Map()};
    const k=g.kind==='tt'?null:i=>g.fmOf?g.fmOf(i):(g.fm||[.001,0,0,.001,0,0]);
    F.path=i=>{let p=F.pc.get(i);if(p)return p;const c=g.kind==='tt'?E.ttCmds(g,i,0):E.t2Cmds(g,i),m=k?k(i):[1/up,0,0,1/up,0,0];p=c.map(q=>{const o=[q[0]];for(let j=1;j<q.length;j+=2)o.push(m[0]*q[j]+m[2]*q[j+1]+m[4],m[1]*q[j]+m[3]*q[j+1]+m[5]);return o;});F.pc.set(i,p);return p;};
    return F;}catch(e){console.warn('字型讀不出來',f.fullName,e);return null;}})();FC.set(f,p);p.then(v=>{p.v=v;});return p;}
function names(s){const o=[],t=s&&s.T.name;if(!t)return o;const dv=s.dv,n=dv.getUint16(t.o+2),st=t.o+dv.getUint16(t.o+4);for(let i=0;i<n;i++){const q=t.o+6+12*i;if(dv.getUint16(q+6)!==6)continue;const l=dv.getUint16(q+8),a=st+dv.getUint16(q+10),u=s.b.subarray(a,a+l);o.push(dv.getUint16(q)===1?new TextDecoder('latin1').decode(u):new TextDecoder('utf-16be').decode(u));}return o;}
const spec=q=>{if(q&&q.nodeType===1){const o=[];const w=n=>{for(const c of n.childNodes)if(c.nodeType===3){if(c.nodeValue.trim()){const cs=getComputedStyle(n);o.push({font:cs.fontFamily,weight:+cs.fontWeight||400,italic:/italic|oblique/.test(cs.fontStyle),text:c.nodeValue});}}else if(c.nodeType===1)w(c);};w(q);return o;}return[{...q,weight:q.weight==='bold'?700:+q.weight||400}];};
/* 先把會用到的字型讀進來：照字型清單的順序，直到這段字的每個字都找得到 */
async function ready(items,o={}){if(!items.length||!await open(!!o.ask))return false;for(const s of items.flatMap(spec)){let left=[...new Set([...s.text].filter(c=>c.trim()))];for(const f of fams(s.font)){if(!left.length||GEN.test(f))break;const d=pick(f,s.weight,s.italic);if(!d){if(list.has(f.toLowerCase()))break;continue;}const F=await load(d);FACE.set(f.toLowerCase()+'|'+s.weight+'|'+!!s.italic,F);if(!F)break;left=left.filter(c=>!F.gid(c.codePointAt(0)));}}return true;}
const mx=document.createElement('canvas').getContext('2d'),AD=new Map();
/* 這個字瀏覽器用的是不是我們找到的那套字型：比字寬 */
function same(F,g,ch,cs){const k=cs+'|'+ch;let w=AD.get(k);if(w==null){mx.font=cs;w=mx.measureText(ch).width/100;AD.set(k,w);if(AD.size>20000)AD.clear();}return Math.abs(w-F.adv(g))<.012;}
function face(ch,st){const c=ch.codePointAt(0);for(const f of st.fams){if(GEN.test(f))return null;const k=f.toLowerCase()+'|'+st.w+'|'+st.it;if(!FACE.has(k)){if(list&&list.has(f.toLowerCase()))return null;continue;}const F=FACE.get(k);if(!F)return null;const g=F.gid(c);if(!g)continue;if(F.wght!=null&&Math.abs(F.wght-st.w)>1)return null;return same(F,g,ch,st.css)?[F,g]:null;}return null;}
/* 文字元素 → [{el,segs}]（同一種樣式一組，座標是元素自己的座標）；有一個字做不到就整段 null */
function glyphs(t){if(!list)return null;const keep=t.getAttribute('style'),out=[];try{t.style.fontVariantLigatures='none';t.style.fontFeatureSettings='"calt" 0,"liga" 0,"clig" 0';
    const N=[];const w=n=>{for(const c of n.childNodes)if(c.nodeType===3){for(const ch of c.nodeValue)N.push([ch,n]);}else if(c.nodeType===1&&!/^(title|desc)$/i.test(c.nodeName))w(c);};w(t);const total=N.reduce((a,q)=>a+q[0].length,0);if(t.getNumberOfChars()!==total)return null;
    const S=new Map();let i=0,cur=null;for(const[ch,n]of N){let st=S.get(n);if(!st){const cs=getComputedStyle(n);st={el:n,fams:fams(cs.fontFamily),w:+cs.fontWeight||400,it:/italic|oblique/.test(cs.fontStyle),sz:parseFloat(cs.fontSize)||16,ul:/underline/.test(getComputedStyle(n).textDecorationLine)||/underline/.test(getComputedStyle(t).textDecorationLine)};st.css=(st.it?'italic ':'')+st.w+' 100px '+cs.fontFamily;S.set(n,st);}
      const at=i;i+=ch.length;const sp=!ch.trim();if(sp&&!st.ul)continue;const r=sp?null:face(ch,st);if(!sp&&!r)return null;if(!cur||cur.el!==n&&cur.st!==st){cur={el:n,st,segs:[]};out.push(cur);}
      const p=t.getStartPositionOfChar(at),a=t.getRotationOfChar(at)*Math.PI/180,c=Math.cos(a)*st.sz,s=Math.sin(a)*st.sz,P=(x,y)=>[p.x+c*x+s*y,p.y+s*x-c*y],G=cur.segs;
      if(r)for(const q of r[0].path(r[1])){if(q[0]==='Z')G.push(['Z']);else if(q[0]==='Q'){const l=G[G.length-1],x0=l[l.length-2],y0=l[l.length-1],[qx,qy]=P(q[1],q[2]),[x,y]=P(q[3],q[4]);G.push(['C',x0+2/3*(qx-x0),y0+2/3*(qy-y0),x+2/3*(qx-x),y+2/3*(qy-y),x,y]);}else{const o=[q[0]];for(let j=1;j<q.length;j+=2)o.push(...P(q[j],q[j+1]));G.push(o);}}
      if(st.ul){const e=t.getEndPositionOfChar(at),L=Math.hypot(e.x-p.x,e.y-p.y)/st.sz,F=r&&r[0],y0=F?F.ul[0]:-.1,h=F?Math.max(F.ul[1],.03):.05,q=[P(0,y0+h/2),P(L,y0+h/2),P(L,y0-h/2),P(0,y0-h/2)];G.push(['M',...q[0]],['L',...q[1]],['L',...q[2]],['L',...q[3]],['Z']);}}
    return out.filter(q=>q.segs.length);}catch(e){return null;}finally{if(keep==null)t.removeAttribute('style');else t.setAttribute('style',keep);}}
window.rabyFonts={state,open,ready,glyphs,can,get on(){return!!list;}};
})();
