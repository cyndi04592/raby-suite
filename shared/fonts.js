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
/* 字型裡的替換規則（GSUB，v512）：連字、花體、替代字形、小型大寫…。on＝{標籤:值}；回傳 (字的編號陣列)→[{g 字形編號, at 原本第幾個字}]
   支援 1 單換、2 一變多、3 選一個、4 連字、5／6 看前後文、7 擴充、8 倒著看；忽略基底／連字／記號的旗標照 GDEF。 */
function gsub(b,T){if(!T.GSUB)return null;const dv=new DataView(b.buffer,b.byteOffset),u=o=>dv.getUint16(o),B=T.GSUB.o,SL=B+u(B+4),FL=B+u(B+6),LL=B+u(B+8),tag=o=>String.fromCharCode(...b.subarray(o,o+4));
  const feats=[];for(let i=0,n=u(FL);i<n;i++){const o=FL+2+6*i;feats.push([tag(o),FL+u(o+4)]);}
  /* 每一種文字的功能清單合在一起用：拉丁、漢字、預設 */
  const use=s=>{const out=new Set();for(let i=0,n=u(SL);i<n;i++){const o=SL+2+6*i,t=tag(o);if(!s.includes(t))continue;const S=SL+u(o+4),d=u(S);if(d){const l=S+d,r=u(l+2);if(r!==0xffff)out.add(r);for(let k=0,m=u(l+4);k<m;k++)out.add(u(l+6+2*k));}}return[...out];};
  const LAT=use(['latn']),HAN=use(['hani','kana']),DF=use(['DFLT']),setOf=han=>{const a=han?(HAN.length?HAN:DF):(LAT.length?LAT:DF);return a.length?a:feats.map((_,i)=>i);};
  const cov=o=>{const f=u(o),n=u(o+2),m=new Map();if(f===1)for(let i=0;i<n;i++)m.set(u(o+4+2*i),i);else for(let i=0;i<n;i++){const r=o+4+6*i,a=u(r),e=u(r+2),s=u(r+4);for(let g=a;g<=e;g++)m.set(g,s+g-a);}return m;};
  const cls=o=>{const m=new Map(),f=u(o);if(f===1){const s=u(o+2);for(let i=0,n=u(o+4);i<n;i++)m.set(s+i,u(o+6+2*i));}else for(let i=0,n=u(o+2);i<n;i++){const r=o+4+6*i;for(let g=u(r),e=u(r+2);g<=e;g++)m.set(g,u(r+4));}return m;};
  const mm=new Map(),memo=(o,f,k)=>{const q=k+o;let v=mm.get(q);if(!v)mm.set(q,v=f(o));return v;},C=o=>memo(o,cov,'c'),K=o=>memo(o,cls,'k');
  const gd=T.GDEF&&u(T.GDEF.o+4)?K(T.GDEF.o+u(T.GDEF.o+4)):null;
  const list=(o,n)=>{const a=[];for(let i=0;i<n;i++)a.push(u(o+2*i));return a;};
  const lk=new Map(),look=i=>{let L=lk.get(i);if(L)return L;const o=LL+u(LL+2+2*i);let t=u(o);const fl=u(o+2),S=list(o+6,u(o+4)).map(x=>o+x).map(s=>{if(t!==7)return[t,s];return[u(s+2),s+dv.getUint32(s+4)];});lk.set(i,L={S,fl});return L;};
  const skip=(g,fl)=>{if(!gd||!(fl&14))return false;const c=gd.get(g);return c===1&&fl&2||c===2&&fl&4||c===3&&fl&8;};
  const nx=(a,i,d,fl)=>{for(i+=d;i>=0&&i<a.length;i+=d)if(!skip(a[i].g,fl))return i;return-1;};
  /* 從 i 開始往後對 n-1 個（tests＝每個的判斷），回傳位置陣列或 null */
  const seq=(a,i,ts,d,fl)=>{const p=[];let j=i;for(const f of ts){j=nx(a,j,d,fl);if(j<0||!f(a[j].g))return null;p.push(j);}return p;};
  function nest(a,pos,rec,depth){let grow=0;for(const[si,li]of rec){if(si>=pos.length)continue;const p=pos[si],n0=a.length;if(p<a.length)one(a,p,look(li),1,depth+1);const d=a.length-n0;if(d){grow+=d;for(let k=0;k<pos.length;k++)if(pos[k]>p)pos[k]+=d;}}return pos[pos.length-1]+1;}
  /* 在第 i 個套一條規則；有套到就回傳下一個要看的位置，沒有回 -1 */
  function one(a,i,L,val,depth){if(depth>6||skip(a[i].g,L.fl))return-1;const g=a[i].g,fl=L.fl,recs=(o,n)=>{const r=[];for(let k=0;k<n;k++)r.push([u(o+4*k),u(o+4*k+2)]);return r;};
    for(const[t,s]of L.S){const f=u(s);
      if(t<=4){const ci=C(s+u(s+2)).get(g);if(ci==null)continue;
        if(t===1){a[i]={...a[i],g:f===1?(g+dv.getInt16(s+4))&0xffff:u(s+6+2*ci)};return i+1;}
        const q=s+u(s+6+2*ci),n=u(q);
        if(t===2){const r=list(q+2,n).map((x,k)=>({...a[i],g:x,sub:k}));a.splice(i,1,...r);return i+r.length;}
        if(t===3){if(!n)continue;a[i]={...a[i],g:u(q+2+2*Math.min(n-1,Math.max(0,val-1)))};return i+1;}
        for(let k=0;k<n;k++){const l=q+u(q+2+2*k),m=u(l+2),p=seq(a,i,list(l+4,m-1).map(x=>y=>y===x),1,fl);if(!p)continue;a[i]={...a[i],g:u(l)};for(const j of p.reverse())a.splice(j,1);return i+1;}continue;}
      if(t===5||t===6){const ch=t===6;
        if(f===3){let o=s+2;const rd=()=>{const n=u(o),r=list(o+2,n).map(x=>C(s+x));o+=2+2*n;return r;};let bk=[],inp,la=[],nr;if(ch){bk=rd();inp=rd();la=rd();nr=u(o);o+=2;}else{const n=u(o);nr=u(o+2);inp=list(o+4,n).map(x=>C(s+x));o+=4+2*n;}
          if(!inp[0].has(g))continue;const T=m=>y=>m.has(y),p=seq(a,i,inp.slice(1).map(T),1,fl);if(!p||!seq(a,i,bk.map(T),-1,fl)||!seq(a,p.length?p[p.length-1]:i,la.map(T),1,fl))continue;return nest(a,[i,...p],recs(o,nr),depth);}
        const ci=C(s+u(s+2)).get(g);if(ci==null)continue;let k1,k2,k3,bs;if(f===1){bs=u(s+6+2*ci);k1=k2=k3=x=>y=>y===x;if(!bs)continue;}
        else{const z=(o)=>{const m=K(s+o);return x=>y=>(m.get(y)||0)===x;};let kk;if(ch){k1=z(u(s+4));k2=z(u(s+6));k3=z(u(s+8));kk=K(s+u(s+6));bs=(kk.get(g)||0)<u(s+10)?u(s+12+2*(kk.get(g)||0)):0;}else{k2=z(u(s+4));kk=K(s+u(s+4));bs=(kk.get(g)||0)<u(s+6)?u(s+8+2*(kk.get(g)||0)):0;}if(!bs)continue;}
        const R=s+bs;for(const x of list(R+2,u(R))){let o=R+x,bk=[],inp,la=[],nr;if(ch){let n=u(o);bk=list(o+2,n);o+=2+2*n;n=u(o);inp=list(o+2,n-1);o+=2*n;n=u(o);la=list(o+2,n);o+=2+2*n;nr=u(o);o+=2;}else{const n=u(o);nr=u(o+2);inp=list(o+4,n-1);o+=4+2*(n-1);}
          const p=seq(a,i,inp.map(x=>k2(x)),1,fl);if(!p||ch&&(!seq(a,i,bk.map(x=>k1(x)),-1,fl)||!seq(a,p.length?p[p.length-1]:i,la.map(x=>k3(x)),1,fl)))continue;return nest(a,[i,...p],recs(o,nr),depth);}
        continue;}
      if(t===8){const ci=C(s+u(s+2)).get(g);if(ci==null)continue;let o=s+4;const rd=()=>{const n=u(o),r=list(o+2,n).map(x=>C(s+x));o+=2+2*n;return r;},bk=rd(),la=rd(),T=m=>y=>m.has(y);if(!seq(a,i,bk.map(T),-1,fl)||!seq(a,i,la.map(T),1,fl))continue;a[i]={...a[i],g:u(o+2+2*ci)};return i+1;}}
    return-1;}
  const run=(ids,on,han)=>{const a=ids.map((g,at)=>({g,at})),L=new Map();for(const i of setOf(han)){const[t,o]=feats[i]||[];if(!t||!on[t])continue;for(const l of list(o+4,u(o+2)))L.set(l,Math.max(L.get(l)||0,+on[t]));}
    for(const l of[...L.keys()].sort((x,y)=>x-y)){const q=look(l);if(q.S.length&&q.S[0][0]===8){for(let i=a.length-1;i>=0;i--)one(a,i,q,1,0);continue;}for(let i=0;i<a.length;){const n=one(a,i,q,L.get(l),0);i=n<0?i+1:Math.max(n,i+(n===i?1:0));}}return a;};
  /* 只改位置的功能（中文標點擠壓 palt、大寫標點 case 有的放在這）瀏覽器會排好，這裡只列名字 */const gp=[];if(T.GPOS){const G=T.GPOS.o,L=G+u(G+6);for(let i=0,n=u(L);i<n;i++)gp.push(tag(L+2+6*i));}
  return{run,tags:[...new Set([...feats.map(f=>f[0]),...gp])]};}
/* 讀一個字型檔（.ttc 裡有好幾套，照名字找） */
function load(f){if(FC.has(f))return FC.get(f);const p=(async()=>{try{const b=new Uint8Array(await(await f.blob()).arrayBuffer()),dv=new DataView(b.buffer),tag=String.fromCharCode(...b.subarray(0,4));let base=0;
    if(tag==='ttcf'){const n=dv.getUint32(8);for(let i=0;i<n;i++){const o=dv.getUint32(12+4*i);if(names(E.sfnt(b,o)).includes(f.postscriptName)){base=o;break;}}if(!base)return null;}
    const s=E.sfnt(b,base),T=s&&s.T;if(!T||!T.head||!T.hmtx||!T.hhea)return null;const g=E.parseTT(b,base);if(!g||!g.cmaps)return null;const cm=g.cmaps[310]||g.cmaps[31]||g.cmaps[4]||g.cmaps[3]||g.cmaps[6]||g.cmaps[30];if(!cm)return null;
    let wght=null;if(T.fvar){const o=T.fvar.o,ax=o+dv.getUint16(o+4),n=dv.getUint16(o+8),sz=dv.getUint16(o+10);for(let i=0;i<n;i++){const q=ax+i*sz;if(String.fromCharCode(...b.subarray(q,q+4))==='wght')wght=dv.getInt32(q+8)/65536;}}
    const up=dv.getUint16(T.head.o+18)||1000,nh=dv.getUint16(T.hhea.o+34),sym=!g.cmaps[31]&&!g.cmaps[310]&&g.cmaps[30];
    const F={up,g,wght,gid:c=>cm.get(c)||(sym?cm.get(0xF000+c):0)||0,adv:i=>dv.getUint16(T.hmtx.o+4*Math.min(i,nh-1))/up,sub:(()=>{try{return gsub(b,T);}catch(e){return null;}})(),ul:T.post?[dv.getInt16(T.post.o+8)/up,dv.getInt16(T.post.o+10)/up]:[-.1,.05],pc:new Map()};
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
/* 這段字開著哪些字型功能：瀏覽器平常就開的，加上使用者自己開關的（有字距時連字會自動關掉，跟瀏覽器一樣） */
function featsOf(cs){const on={ccmp:1,locl:1,rlig:1,calt:1,liga:1,clig:1};if(parseFloat(cs.letterSpacing))on.liga=on.clig=0;const re=/["']([ -~]{4})["']\s*(\d+|on|off)?/g;let m;while(m=re.exec(cs.fontFeatureSettings||''))on[m[1]]=m[2]==='off'?0:m[2]==null||m[2]==='on'?1:+m[2];if(on.frac)on.numr=on.dnom=0;return on;}
function shape(N,i,S,n,st){const from=i,ids=[];let F=null;for(;i<N.length&&N[i][1]===n;i++){const ch=N[i][0],r=ch.trim()?face(ch,st):null;if(ch.trim()&&!r)return null;if(r&&F&&r[0]!==F)break;if(r)F=r[0];ids.push(r?r[1]:F?F.gid(32):0);}
  const at=ids.map(()=>[]);if(!F||!F.sub){ids.forEach((g,k)=>at[k].push(g));return{from,end:i,at};}const han=/[\u2E80-\u9FFF]/.test(N.slice(from,i).map(q=>q[0]).join(''));for(const q of F.sub.run(ids,st.on,han))at[q.at].push(q.g);return{from,end:i,at};}
/* 字型有哪些功能（給介面用）：要先 ready() */
function tags(font,w,it){for(const f of fams(font)){const F=FACE.get(f.toLowerCase()+'|'+w+'|'+!!it);if(F)return F.sub?F.sub.tags:[];}return null;}
/* 文字元素 → [{el,segs}]（同一種樣式一組，座標是元素自己的座標）；有一個字做不到就整段 null */
function glyphs(t){if(!list)return null;const keep=t.getAttribute('style'),out=[];try{/* 位置用字型真正的寬度（有些電腦小字會把每個字的寬度湊成整數點） */t.style.textRendering='geometricPrecision';
    const N=[];const w=n=>{for(const c of n.childNodes)if(c.nodeType===3){for(const ch of c.nodeValue)N.push([ch,n]);}else if(c.nodeType===1&&!/^(title|desc)$/i.test(c.nodeName))w(c);};w(t);const total=N.reduce((a,q)=>a+q[0].length,0);if(t.getNumberOfChars()!==total)return null;
    const S=new Map();let i=0,cur=null,ni=-1,RL=null;for(const[ch,n]of N){ni++;let st=S.get(n);if(!st){const cs=getComputedStyle(n);st={el:n,fams:fams(cs.fontFamily),w:+cs.fontWeight||400,it:/italic|oblique/.test(cs.fontStyle),sz:parseFloat(cs.fontSize)||16,on:featsOf(cs),ul:/underline/.test(getComputedStyle(n).textDecorationLine)||/underline/.test(getComputedStyle(t).textDecorationLine)};st.css=(st.it?'italic ':'')+st.w+' 100px '+cs.fontFamily;S.set(n,st);}
      const at=i;i+=ch.length;const sp=!ch.trim();if(sp&&!st.ul)continue;const r=sp?null:face(ch,st);if(!sp&&!r)return null;/* 連字、花體：同一種字型連著的一串一起換 */if(!RL||ni>=RL.end){RL=shape(N,ni,S,n,st);if(!RL)return null;}const gl=RL.at[ni-RL.from]||[];if(!cur||cur.el!==n&&cur.st!==st){cur={el:n,st,segs:[]};out.push(cur);}
      const p=t.getStartPositionOfChar(at),a=t.getRotationOfChar(at)*Math.PI/180,c=Math.cos(a)*st.sz,s=Math.sin(a)*st.sz,P=(x,y)=>[p.x+c*x+s*y,p.y+s*x-c*y],G=cur.segs;
      let ox=0;if(r)for(const id of gl){const P0=P,Q=(x,y)=>P0(x+ox,y);{const P=Q;for(const q of r[0].path(id)){if(q[0]==='Z')G.push(['Z']);else if(q[0]==='Q'){const l=G[G.length-1],x0=l[l.length-2],y0=l[l.length-1],[qx,qy]=P(q[1],q[2]),[x,y]=P(q[3],q[4]);G.push(['C',x0+2/3*(qx-x0),y0+2/3*(qy-y0),x+2/3*(qx-x),y+2/3*(qy-y),x,y]);}else{const o=[q[0]];for(let j=1;j<q.length;j+=2)o.push(...P(q[j],q[j+1]));G.push(o);}}}ox+=r[0].adv(id);}
      if(st.ul){const e=t.getEndPositionOfChar(at),L=Math.hypot(e.x-p.x,e.y-p.y)/st.sz,F=r&&r[0],y0=F?F.ul[0]:-.1,h=F?Math.max(F.ul[1],.03):.05,q=[P(0,y0+h/2),P(L,y0+h/2),P(L,y0-h/2),P(0,y0-h/2)];G.push(['M',...q[0]],['L',...q[1]],['L',...q[2]],['L',...q[3]],['Z']);}}
    return out.filter(q=>q.segs.length);}catch(e){return null;}finally{if(keep==null)t.removeAttribute('style');else t.setAttribute('style',keep);}}
window.rabyFonts={state,open,ready,glyphs,can,tags,get on(){return!!list;}};
})();
