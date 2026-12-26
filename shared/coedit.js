'use strict';
/* v634 多人同時編輯的核心（文件、試算表、簡報共用）。畫面和分享視窗在 shared/coui.js，中繼在 relay/。
   做法：每個人的電腦都有完整一份，只傳「改了哪裡」。中繼替每個改動排號碼，大家照同一個順序、用同一套規則換算（xf），最後一定一樣。
   一次只有一個改動在路上，等它回來才送下一個，所以每個改動的「出發點」都是大家都有的某一號。
   改動有三種：
   ['s',鑰匙,值]           整個換掉（值 null＝刪掉），後到的贏
   ['t',鑰匙,位置,刪幾個字,插入的字,有沒有動到標籤]   改字串的一小段：兩個人改同一段的不同地方都會留著
   ['x',工作表,'r'|'c',第幾,幾個]   插入（正）、刪除（負）列欄：別人格子的位置跟著移
   內容先在瀏覽器加密（AES-GCM，鑰匙只在連結 # 後面），中繼看不到。 */
window.rabyCo=(function(){
  const TE=new TextEncoder(),TD=new TextDecoder(),TAIL=100,CH=700*1024;
  const b64=u=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join(''),unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),rnd=n=>crypto.getRandomValues(new Uint8Array(n)),rid=()=>b64(rnd(6));

  /* ---- 字串差在哪裡：切在標籤、&…; 的邊界，兩邊各改各的時候合起來才不會壞 ---- */
  function cut1(a,b,off,out){let i=0,n=Math.min(a.length,b.length);while(i<n&&a.charCodeAt(i)===b.charCodeAt(i))i++;if(i===a.length&&i===b.length)return;
    const inside=(s,k)=>{const l=s.lastIndexOf('<',k-1);if(l>=0&&l>s.lastIndexOf('>',k-1))return l;const e=s.lastIndexOf('&',k-1);if(e>=0&&k-e<10&&s.lastIndexOf(';',k-1)<e&&/^&[#\w]*;/.test(s.slice(e,e+12)))return e;const c=s.charCodeAt(k-1);return c>=0xd800&&c<0xdc00?k-1:-1;};
    for(;;){const p=i?Math.max(inside(a,i),inside(b,i)):-1;if(p<0)break;const q=Math.min(...[inside(a,i),inside(b,i)].filter(x=>x>=0));i=q;}
    let j=0;n-=i;while(j<n&&a.charCodeAt(a.length-1-j)===b.charCodeAt(b.length-1-j))j++;
    /* 尾巴從標籤中間開始的話，退到那個標籤後面 */const fix=(s,k)=>{if(k>=s.length)return 0;const p=k?inside(s,k):-1;if(p<0)return 0;const c=s[p];if(c==='<'){const e=s.indexOf('>',k-0);return e<0?s.length-k:e+1-k;}if(c==='&')return s.indexOf(';',k)+1-k;return 1;};
    for(;;){const d=Math.max(fix(a,a.length-j),fix(b,b.length-j));if(!d||!j)break;j=Math.max(0,j-d);}
    const del=a.slice(i,a.length-j),ins=b.slice(i,b.length-j);if(del||ins)out.push([off+i,del,ins]);}
  /* 標籤一個一個比（最長共同），才不會因為框高跟著變，就把整段字也算成有改。每一小塊的開關標籤要前後一樣，不然退回算成一大塊 */
  const TK=/<[^>]*>|[^<]+/g,shape=s=>{const st=[],up=[];for(const m of s.matchAll(/<(\/?)([^\s\/>]+)[^>]*?(\/?)>/g)){if(m[3]||m[2][0]==='!'||m[2][0]==='?'||/^(br|img|hr|input|wbr|col)$/.test(m[2]))continue;if(m[1]){if(st.length&&st[st.length-1]===m[2])st.pop();else up.push(m[2]);}else st.push(m[2]);}return up.join()+'/'+st.join();};
  function cuts(a,b){const out=[];if(a===b)return out;cut1(a,b,0,out);if(!out.length||!(out[0][1]+out[0][2]).includes('<'))return out;
    const A=a.match(TK),B=b.match(TK);let i=0,j=0,off=0;while(i<A.length&&i<B.length&&A[i]===B[i])off+=A[i++].length;while(j<A.length-i&&j<B.length-i&&A[A.length-1-j]===B[B.length-1-j])j++;const n=A.length-i-j,m=B.length-i-j;if(!n||!m||n*m>1.5e6)return out;
    const W=m+1,L=new Uint16Array((n+1)*W);for(let x=n-1;x>=0;x--)for(let y=m-1;y>=0;y--)L[x*W+y]=A[i+x]===B[i+y]?L[(x+1)*W+y+1]+1:Math.max(L[(x+1)*W+y],L[x*W+y+1]);
    const H=[];let x=0,y=0,p=off,d='',s='',at=off;const end=()=>{if(d||s)H.push([at,d,s]);d=s='';};while(x<n||y<m){if(x<n&&y<m&&A[i+x]===B[i+y]){end();p+=A[i+x].length;x++;y++;at=p;}else if(y>=m||x<n&&L[(x+1)*W+y]>=L[x*W+y+1]){d+=A[i+x];p+=A[i+x].length;x++;}else s+=B[i+y++];}end();
    if(H.length>60)return out;const R=[];for(const[o,q,r]of H){if(shape(q)!==shape(r))return out;if(q.includes('<')||r.includes('<'))R.push([o,q,r]);else cut1(q,r,o,R);}
    /* 位置照「前面的都換好以後」算 */let sh=0;for(const h of R){const z=h[2].length-h[1].length;h[0]+=sh;sh+=z;}return R;}
  const tagged=s=>s.includes('<')?1:0;
  /* 舊值→新值 變成改動，順便給反方向的（復原用） */
  const ATOM=/^(pg$|emp$|[COTLNIR]\/|o\/)/;/* 這些整個換，不能一半一半合（JSON、位置） */function diff(k,a,b){if(a==null||b==null||a.length+b.length<40||ATOM.test(k))return a===b||a==null&&b==null?[[],[]]:[[['s',k,b??null]],[['s',k,a??null]]];const f=[],r=[];for(const[i,d,s]of cuts(a,b)){const g=tagged(d)|tagged(s);f.push(['t',k,i,d.length,s,g]);r.unshift(['t',k,i,s.length,d,g]);}return[f,r];}
  const splice=(v,o)=>v.slice(0,o[2])+o[4]+v.slice(o[2]+o[3]);

  /* ---- 換算 ---- p 排在 r 後面，兩個是同時改的。回傳 [r 之後的 p, p 之後的 r]，各是一串 */
  const mvAt=(p,o)=>{/* 位置 p 經過列欄插刪 o */const at=o[3],n=o[4];if(n>0)return p>=at?p+n:p;return p<at?p:p>=at-n?p+n:-1;};
  function xx(p,r){/* 兩個都是插刪列欄。回傳 r 之後的 p；same：同一個地方插入時 p 要不要讓到後面 */
    const f=(p,r,late)=>{if(p[1]!==r[1]||p[2]!==r[2])return[p];const a=p[3],n=p[4],b=r[3],m=r[4],q=(x,y)=>['x',p[1],p[2],x,y,p[5]];
      if(n>0){if(m>0)return[q(a>b||a===b&&late?a+m:a,n)];return[q(a<=b?a:a>=b-m?a+m:b,n)];}
      const e=a-n;if(m>0){if(b<=a)return[q(a+m,n)];if(b>=e)return[p];/* 別人插在我要刪的中間：刪兩段，插進來的留著 */return[q(b+m,-(e-b)),q(a,-(b-a))];}
      const f=b-m;/* 兩邊都刪：已經被刪的不用再刪 */const left=Math.max(0,Math.min(e,b)-a),right=Math.max(0,e-Math.max(a,f)),t=left+right;return t?[q(a<b?a:Math.max(a+m,b),-t)]:[];};
    return[f(p,r,true),f(r,p,false)];}
  let mapSet=null;/* 試算表：設定值的改動經過列欄插刪要怎麼變（coedit 的試算表接頭給） */
  function xf1(p,r,y){/* y＝p 是復原：別人後來改過同一個地方就不復原它 */const a=p[0],b=r[0];
    if(a==='x'&&b==='x')return xx(p,r);if(a==='x')return[[p],mapSet(r,p)];if(b==='x')return[mapSet(p,r),[r]];
    if(p[1]!==r[1])return[[p],[r]];
    if(a==='s')return y?[[],[r]]:[[p],[]];if(b==='s')return[[],[r]];
    const pi=p[2],pn=p[3],ps=p[4],ri=r[2],rn=r[3],rs=r[4],k=p[1],P=ps.length,Q=rs.length;
    if(ri+rn<=pi)return[[['t',k,pi+Q-rn,pn,ps,p[5]]],[r]];if(pi+pn<=ri)return[[p],[['t',k,ri+P-pn,rn,rs,r[5]]]];
    if(p[5]||r[5]){/* 改到同一塊而且有標籤：大塊的包住小塊的，一樣大就後到的贏；互相咬住一半的才整個放棄 */if(pi<=ri&&pi+pn>=ri+rn)return[[['t',k,pi,pn+Q-rn,ps,p[5]]],[]];if(ri<=pi&&ri+rn>=pi+pn)return[[],[['t',k,ri,rn+P-pn,rs,r[5]]]];return[null,[r]];}
    const pe=pi+pn,re=ri+rn,L=[],R=[];
    if(pi<ri){L.push(['t',k,pi,ri-pi,ps,0]);if(pe>re)L.push(['t',k,pi+P+Q,pe-re,'',0]);R.push(['t',k,pi+P,Math.max(0,re-pe),rs,0]);}
    else{L.push(['t',k,ri+Q,Math.max(0,pe-re),ps,0]);R.push(['t',k,ri,pi-ri,rs,0]);if(re>pe)R.push(['t',k,ri+Q+P,re-pe,'',0]);}
    return[L,R];}
  /* 一串對一串。dead＝撞在一起、這邊整個放棄的鑰匙。先照「插刪列欄」和「其他」分段：兩段都是其他的話，只有同一把鑰匙才要換算（一次貼一萬格也快） */
  function xf(P,R,y,dead){const kill=new Set();if(!P.length||!R.length)return[P,R,kill];
    const one=(p,rs)=>{let cur=[p];const nr=[];for(const r of rs){let q=[r];const nc=[];for(const c of cur){let a,b;if(q.length===1)[a,b]=xf1(c,q[0],y);else if(!q.length)[a,b]=[[c],[]];else[a,b]=one(c,q);if(a===null)return[null,rs];nc.push(...a);q=b;}cur=nc;for(const z of q)nr.push(z);}return[cur,nr];};
    const slow=(ps,rs)=>{const out=[];let r=rs;for(const p of ps){if(p[0]!=='x'&&kill.has(p[1]))continue;const[a,b]=one(p,r);if(a===null){kill.add(p[1]);for(let i=out.length;i--;)if(out[i][0]!=='x'&&out[i][1]===p[1])out.splice(i,1);continue;}for(const q of a)out.push(q);r=b;}return[out,r];};
    const pair=(ps,rs)=>{if(!ps.length||!rs.length)return[ps,rs];if(ps[0][0]==='x'||rs[0][0]==='x')return slow(ps,rs);const G=new Map();for(const p of ps)G.set(p[1],null);let hit=false;for(const r of rs)if(G.has(r[1])){hit=true;const g=G.get(r[1]);if(g)g.r.push(r);else G.set(r[1],{p:[],r:[r]});}if(!hit)return[ps,rs];const out=[],nr=[];for(const p of ps){const g=G.get(p[1]);if(g)g.p.push(p);else out.push(p);}for(const g of G.values())if(g){const k0=kill.size,[a,b]=slow(g.p,g.r);if(kill.size===k0)for(const q of a)out.push(q);for(const q of kill.size===k0?b:g.r)nr.push(q);}for(const r of rs)if(!G.get(r[1]))nr.push(r);return[out,nr];};
    const segs=L=>{const S=[];let t=null;for(const o of L){const x=o[0]==='x';if(x!==t||!S.length)S.push([]);t=x;S[S.length-1].push(o);}return S;};
    let rs=segs(R);const out=[];for(let p of segs(P)){const nr=[];for(const r of rs){const[a,b]=pair(p,r);p=a;if(b.length)nr.push(b);}for(const o of p)out.push(o);rs=nr;}
    if(dead)for(const k of kill)dead.add(k);return[kill.size?out.filter(o=>o[0]==='x'||!kill.has(o[1])):out,[].concat(...rs),kill];}

  /* ---- 加密 ---- */
  async function crypt(key){const raw=un64(key),k=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
    const pipe=async(u,S)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
    return{async enc(u,iv){let z=0;if(u.length>600){const c=await pipe(u,new CompressionStream('deflate-raw'));if(c.length<u.length*.95){u=c;z=1;}}iv=iv||rnd(12);const p=new Uint8Array(u.length+1);p[0]=z;p.set(u,1);const c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,p)),o=new Uint8Array(12+c.length);o.set(iv);o.set(c,12);return o;},
      async dec(o){const p=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:o.slice(0,12)},k,o.slice(12)));return p[0]?pipe(p.slice(1),new DecompressionStream('deflate-raw')):p.slice(1);},
      async id(u){const a=new Uint8Array(raw.length+u.length);a.set(raw);a.set(u,raw.length);return new Uint8Array(await crypto.subtle.digest('SHA-256',a)).slice(0,16);}};}

  /* ---- 連線 ---- O：{url,room,key,on:{state,peers,full,gone}} */
  class Room{
    constructor(O){this.O=O;this.c=rid();this.n=0;this.seq=-1;this.H=[];this.last=new Map();this.infl=null;this.q=[];this.und=[];this.red=[];this.C=new Map();this.M=new Map();this.touched=new Set();this.peers=new Map();this.files=new Map();this.up=new Set();this.ids=new WeakMap();this.wait=new Map();this.work=Promise.resolve();this.A=null;this.live=false;this.log=[];this.snapSeq=0;this.every=300;this.keep=new Set();}
    async start(){this.x=await crypt(this.O.key);this.open();}
    open(){if(this.shut)return;const u=this.O.url.replace(/^http/,'ws').replace(/\/$/,'')+'/r/'+this.O.room+(this.seq>=0?'?since='+this.seq:'');let w;try{w=new WebSocket(u);}catch(e){return this.again();}this.w=w;w.binaryType='arraybuffer';this.ready=false;
      w.onmessage=e=>{const d=e.data;if(d==='pong'){this.pong=0;return;}/* 檔案不排隊：前面的人可能正在等它 */if(typeof d!=='string'){const u=new Uint8Array(d);if(u[0]===3||u[0]===5)return void this.recv(u);}else if(d.startsWith('{"have"'))return void this.recv(JSON.parse(d));this.work=this.work.then(()=>w===this.w?this.recv(typeof d==='string'?JSON.parse(d):new Uint8Array(d)):0).catch(x=>{console.error('多人編輯',x);this.fail(x);});};
      w.onclose=e=>{if(w!==this.w)return;this.ready=false;clearInterval(this.pt);this.peers.clear();this.emit('peers');if(e.code===4001){this.shut=true;return this.emit('full','peers');}this.again();};w.onerror=()=>{};
      clearInterval(this.pt);this.pong=0;this.pt=setInterval(()=>{if(w.readyState!==1)return;if(this.pong++>1){try{w.close();}catch(e){}w.onclose&&w.onclose({});return;}w.send('ping');},20000);}
    again(){if(this.shut)return;this.emit('state','off');this.w=null;clearTimeout(this.rt);this.try=Math.min((this.try||0)+1,6);this.rt=setTimeout(()=>this.open(),500*2**this.try*(.7+Math.random()*.6));}
    close(){this.shut=true;clearTimeout(this.rt);clearInterval(this.pt);clearTimeout(this.st);if(this.w)try{this.w.close();}catch(e){}this.w=null;}
    emit(k,...a){const f=this.O.on&&this.O.on[k];if(f)f(...a);}
    fail(e){this.close();this.emit('gone',e);}
    send(t,...L){if(!this.w||this.w.readyState!==1)return false;let n=1;for(const u of L)n+=u.length;const o=new Uint8Array(n);o[0]=t;n=1;for(const u of L){o.set(u,n);n+=u.length;}this.w.send(o);return true;}
    async recv(d){
      if(!(d instanceof Uint8Array)){
        if(d.hi){this.me=d.you;if(this.slot==null)this.slot=d.you;this.top=d.seq;this.snap=d.snap;this.try=0;this.snapSeq=d.snap?d.snap.seq:0;if(!d.cont){if(this.seq>=0)this.emit('reset',!this.idle);this.seq=-1;}for(const p of d.peers)this.peers.set(p,{});
          if(d.snap&&this.seq<0)await this.boot(d.snap);return;}
        if(d.snap){this.snapSeq=d.snap.seq;if(this.seq<0&&this.O.join&&!this.booted){await this.boot(d.snap);await this.settle();}return;}
        if(d.ready){this.ready=true;await this.settle();return;}
        if(d.join){this.peers.set(d.join,{});this.emit('peers');this.pres(true);return;}if(d.leave){this.peers.delete(d.leave);this.emit('peers');return;}
        if(d.full)return this.emit('full',d.full);if(d.have){const f=this.wait.get('u'+d.have);if(f){this.wait.delete('u'+d.have);f.ok();}}return;}
      const v=new DataView(d.buffer);
      if(d[0]===0){const seq=v.getUint32(1);if(this.seq<0)return;/* 整份還沒到 */if(seq<=this.seq)return;await this.op(seq,JSON.parse(TD.decode(await this.x.dec(d.slice(9)))));}
      else if(d[0]===1){const p=this.peers.get(v.getUint32(1));try{const m=JSON.parse(TD.decode(await this.x.dec(d.slice(5))));this.peers.set(v.getUint32(1),{...p,...m});this.emit('peers');}catch(e){}}
      else if(d[0]===3){const h=hex(d.slice(1,17)),i=v.getUint16(17),n=v.getUint16(19),f=this.wait.get(h);if(!f)return;f.p[i]=d.slice(21);if(++f.n>=n){this.wait.delete(h);this.x.dec(cat(f.p)).then(f.ok,f.no);}}
      else if(d[0]===5){const h=hex(d.slice(1,17)),f=this.wait.get(h);if(f){this.wait.delete(h);f.no(new Error('檔案不見了'));}}}
    /* 檔案（整份、圖片）：內容一樣的只傳一次 */
    async put(u,h0){const id=h0?unhex(h0):await this.x.id(u),h=hex(id);if(this.up.has(h))return h;const c=await this.x.enc(u,h0?null:id.slice(0,12)),n=Math.ceil(c.length/CH);const p=new Promise((ok,no)=>this.wait.set('u'+h,{ok,no}));const go=()=>{for(let i=0;i<n;i++){const t=new Uint8Array(4),v=new DataView(t.buffer);v.setUint16(0,i);v.setUint16(2,n);if(!this.send(3,id,t,c.subarray(i*CH,(i+1)*CH)))return false;}return true;};for(let k=0;!go();k++){if(this.shut||k>60)throw new Error('連不上');await new Promise(r=>setTimeout(r,1000));}
      let w;await Promise.race([p,new Promise((_,no)=>w=setTimeout(()=>no(new Error('傳檔案太久')),120000))]).finally(()=>clearTimeout(w));this.files.set(h,u);this.up.add(h);return h;}
    async get(h){if(this.files.has(h))return this.files.get(h);const p=new Promise((ok,no)=>this.wait.set(h,{ok,no,p:[],n:0}));if(!this.send(4,unhex(h)))throw new Error('連線斷了');const u=await p;this.files.set(h,u);this.up.add(h);this.ids.set(u,h);return u;}
    /* 一段位元組（圖片）→代號，真的傳是在送出改動的時候 */ref(u){let h=this.ids.get(u);if(!h){h=hex(rnd(16));this.ids.set(u,h);this.files.set(h,u);}return'#cof:'+h;}
    deref(s){return this.files.get(s.slice(5));}

    /* ---- 整份 ---- */
    async boot(s){const S=JSON.parse(TD.decode(await this.get(s.h)));/* 照片、整份的內容：畫面需要時再拿 */const base=await this.get(S.base);this.base=S.base;this.kind=S.kind;this.name=S.name;this.seq=s.seq;this.H=S.tail||[];this.last=new Map(S.last||[]);this.log=S.ops;this.keep=new Set(S.keep||[]);this.S0=S;this.booted=true;
      this.infl=null;this.q=[];this.und=[];this.red=[];this.A=await this.O.join({base,kind:S.kind,name:S.name,room:this});this.C=this.A.str?this.A.model():new Map();this.M=new Map(this.C);await this.need(S.ops);if(this.A.str){for(const o of S.ops)one(this.C,o);this.M=new Map(this.C);await this.A.render(new Set(S.ops.map(o=>o[1])),this.M);}else await this.A.apply(S.ops);this.live=true;this.emit('state','on');}
    /* 開始分享：base＝檔案內容，A＝接頭（照 base 開好的那一份） */
    async host(base,kind,name,A){this.kind=kind;this.name=name;this.A=A;this.C=A.str?A.model():new Map();this.M=new Map(this.C);while(!this.ready){if(this.shut)throw new Error('連不上');await new Promise(r=>setTimeout(r,50));}this.seq=0;this.base=await this.put(base);await this.shot();this.live=true;this.booted=true;this.emit('state','on');}
    async shot(){const at=this.seq,S={base:this.base,kind:this.kind,name:this.name,ops:this.A.str?squash(this.log,this.C):this.log.slice(),tail:this.H.filter(h=>h[0]>at-TAIL),last:[...this.last],keep:[...this.keep]};const h=await this.put(TE.encode(JSON.stringify(S))),t=new Uint8Array(4);new DataView(t.buffer).setUint32(0,at);if(this.A.str)this.log=S.ops;this.snapSeq=at;/* 大的內容送出後就不用留 */const K=refs(S.ops);for(const k of S.tail)for(const f of refs(k[2]))K.add(f);K.add(this.base);this.send(2,t,unhex(h),...[...K].map(unhex));this.files.delete(h);}
    /* 收齊改動裡提到的檔案 */
    async need(ops){for(const h of refs(ops))if(!this.files.has(h))try{await this.get(h);}catch(e){console.warn('多人編輯：有一個檔案拿不到',e);}}

    /* ---- 別人的（或自己的回來了） ---- */
    async op(seq,m){this.seq=seq;if(m.big)m.o=JSON.parse(TD.decode(await this.get(m.big)));
      if((this.last.get(m.c)||0)>=m.n)return;/* 斷線重送的 */const mine=this.infl&&m.c===this.c&&m.n===this.infl.n;
      if(seq-m.b>TAIL){/* 太舊，大家都不算；自己的重新送 */if(mine){this.infl.sent=false;this.infl.n=++this.n;this.pump();}return;}
      this.last.set(m.c,m.n);let O=m.o;for(const h of this.H)if(h[0]>m.b)O=xf(O,h[2])[0];
      this.H.push([seq,m.c,O]);while(this.H.length>TAIL*2)this.H.shift();for(const o of O)this.log.push(o);if(this.log.length>4000&&this.A.str)this.log=squash(this.log,this.C,true);
      if(this.A.str)for(const o of O)one(this.C,o);
      if(mine){this.infl=null;if(this.A.str)this.fold(new Set(O.map(o=>o[1])));clearTimeout(this.pw);this.pump();}
      else{await this.need(O);await calm();this.A.before();/* 別人的檔案拿好了，把這邊還沒記的先記起來，再換算 */const keys=new Set(O.map(o=>o[1]));let R=O,HX=null;const D=new Set();
        if(this.infl){const[a,b,k]=xf(this.infl.o,R,false,D);this.infl.o=a;R=b;if(k.size)this.q=this.q.filter(o=>!k.has(o[1]));}
        const[q2,r2]=xf(this.q,R,false,D);this.q=q2;R=r2;
        if(this.A.heal){/* 圖表、篩選這種整包的設定碰上別人插刪列欄：換算只是大概，最後由這邊把現在的樣子再送一次，大家才會一樣 */const has=L=>L.some(o=>o[0]==='x');const L=[...(this.infl?this.infl.o:[]),...this.q];if(has(O)&&L.length||has(L))this.H2=[...L,...O].filter(o=>o[0]==='s'&&this.A.heal(o[1])).map(o=>o[1]);/* 兩邊同時插刪同一張的列（或欄）：範圍的邊界可能差一格，整張的範圍都對一次 */if(this.A.healX&&has(O)&&has(L))HX=new Set(O.filter(o=>o[0]==='x'&&L.some(q=>q[0]==='x'&&q[1]===o[1]&&q[2]===o[2])).map(o=>o[1]));}
        let u=R;for(let i=this.und.length;i--;){const[a,b]=xf(this.und[i].o,u,true);this.und[i].o=a;u=b;}u=R;for(let i=this.red.length;i--;){const[a,b]=xf(this.red[i].o,u,true);this.red[i].o=a;u=b;}
        if(this.A.str)await this.fold(keys);else if(R.length)await this.A.apply(R);if(HX)for(const id of HX)(this.H2=this.H2||[]).push(...this.A.healX(id));if(this.H2&&this.H2.length){for(const k of new Set(this.H2))this.q.push(['s',k,this.A.value(k)]);this.H2=null;this.pump();}}
      this.maybe();}
    /* 字串型：這些鑰匙現在的值＝大家的＋我還沒送到的 */
    fold(keys){const ch=new Set();for(const k of keys){const T=new Map([[k,this.C.get(k)]]);for(const L of[this.infl?this.infl.o:[],this.q])for(const o of L)if(o[1]===k)one(T,o);const v=T.get(k);if(v!==this.M.get(k)){if(v==null)this.M.delete(k);else this.M.set(k,v);ch.add(k);}}if(ch.size)return this.A.render(ch,this.M);}
    maybe(){if(!this.live||!this.ready||this.shotting||this.seq-this.snapSeq<this.every)return;if([...this.peers.keys()].some(p=>p<this.me)&&this.seq-this.snapSeq<this.every*2)return;this.shotting=true;/* 這時候不能有別的訊息插隊：先把內容拍下來 */this.shot().catch(e=>console.warn('多人編輯：存整份',e)).finally(()=>{this.shotting=false;});}

    /* ---- 自己的 ---- */
    /* 字串型：keys→新值（null＝刪掉）；label 空白＝不進復原 */
    edit(ch,label,typing){const f=[],r=[];for(const[k,v]of ch){const o=this.M.get(k)??null;if(o===(v??null))continue;const[a,b]=diff(k,o,v??null);f.push(...a);r.unshift(...b);if(v==null)this.M.delete(k);else this.M.set(k,v);}if(!f.length)return false;this.step(f,r,label,typing);return true;}
    /* f＝改動、r＝反方向 */
    step(f,r,label,typing,sel){if(label){const t=this.und[this.und.length-1];if(typing&&t&&t.t&&Date.now()-t.t<1200&&t.k<40&&t.o.length<200){t.o=[...r,...t.o];t.t=Date.now();t.k++;}else{this.und.push({l:label,o:r,t:typing?Date.now():0,k:1,sel});if(this.und.length>100)this.und.shift();}this.red=[];}this.q.push(...f);this.pump();}
    pump(){clearTimeout(this.st);if(!this.live||this.infl&&this.infl.sent&&this.infl.w===this.w)return;/* 打字時湊一下再送，省次數 */this.st=setTimeout(()=>this.flush().catch(e=>this.fail(e)),120);}
    async flush(){if(!this.ready||this.flushing)return;if(!this.infl){if(!this.q.length)return;this.infl={o:this.A.str?thin(this.q,this.M,this.C):this.q,n:++this.n};this.q=[];}const I=this.infl;if(I.sent&&I.w===this.w)return;if(!I.o.length){/* 改了又改回去 */this.infl=null;if(this.q.length)this.pump();return;}
      this.flushing=true;try{for(const h of refs(I.o)){const u=this.files.get(h);if(u)await this.put(u,h);}
        /* 傳檔案的時候別人可能又改了：出發點用現在的 */if(this.infl!==I)return;const mk=()=>TE.encode(JSON.stringify({c:this.c,n:I.n,b:this.seq,o:I.o}));let u=mk();if(u.length>500000){const big=await this.put(TE.encode(JSON.stringify(I.o)));/* 大的先當檔案傳 */u=null;I.big=big;}
        for(;;){const s=this.seq,o=I.o,t=I.big?TE.encode(JSON.stringify({c:this.c,n:I.n,b:s,big:I.big})):mk(),e=await this.x.enc(t);if(this.infl!==I)return;if(this.seq!==s||I.o!==o){if(I.big){I.big=await this.put(TE.encode(JSON.stringify(I.o)));}continue;}if(!this.send(0,e))return;I.sent=true;I.w=this.w;break;}
      }finally{this.flushing=false;if(this.infl!==I||!I.sent)this.pump();}}
    /* 連上（或重新連上）、該補的都補完了 */
    async settle(){if(!this.live)return;this.emit('state','on');this.emit('peers');if(this.infl){this.infl.sent=false;}this.pump();this.pres(true);}
    undo(){return this.back(this.und,this.red);}
    redo(){return this.back(this.red,this.und);}
    back(A,B){const u=A.pop();if(!u)return null;let f=[],r=[];if(this.A.str){const ks=new Set();for(const o of u.o){const v=this.M.get(o[1])??null;if(o[0]==='t'){if(v==null||o[2]+o[3]>v.length)continue;f.push(o);r.unshift(['t',o[1],o[2],o[4].length,v.slice(o[2],o[2]+o[3]),o[5]]);}else{if(v===o[2])continue;f.push(o);r.unshift(['s',o[1],v]);}one(this.M,o);ks.add(o[1]);}this.A.render(ks,this.M,true);}else{f=u.o;r=this.A.apply(f,true);}
      B.push({l:u.l,o:r,t:0,k:1,sel:u.sel});if(f.length){this.q.push(...f);this.pump();}return u;}
    /* 我在哪裡 */
    pres(now){clearTimeout(this.ps);if(!this.live)return;this.ps=setTimeout(async()=>{if(!this.ready||!this.peers.size)return;const m={name:this.O.name,col:this.O.col,at:this.A.where?this.A.where():null},t=JSON.stringify(m);if(!now&&t===this.pl)return;this.pl=t;this.send(1,await this.x.enc(TE.encode(t)));},now?30:250);}
    /* 都送到了沒 */
    get idle(){return!this.infl&&!this.q.length;}
  }
  /* 手還按著、注音還沒選字：先等一下，不要在人家手上換東西 */
  let down=0,comp=0;if(typeof document!=='undefined'){addEventListener('pointerdown',()=>{down=Date.now();},true);for(const t of['pointerup','pointercancel','blur'])addEventListener(t,()=>{down=0;},true);addEventListener('compositionstart',()=>{comp=1;},true);addEventListener('compositionend',()=>{comp=0;},true);addEventListener('blur',()=>{comp=0;});}
  const calm=async()=>{while(down&&Date.now()-down<30000||comp)await new Promise(r=>setTimeout(r,30));};
  const cat=L=>{let n=0;for(const u of L)n+=u.length;const o=new Uint8Array(n);n=0;for(const u of L){o.set(u,n);n+=u.length;}return o;};
  function one(M,o){if(o[0]==='s'){if(o[2]==null)M.delete(o[1]);else M.set(o[1],o[2]);}else if(o[0]==='t'){const v=M.get(o[1]);if(v!=null)M.set(o[1],splice(v,o));}}
  /* 值裡面用 \u0001f:代號 指到檔案 */
  function refs(L){const S=new Set();for(const o of L){const v=o[0]==='s'?o[2]:o[0]==='t'?o[4]:null;if(v==null)continue;const s=typeof v==='string'?v:JSON.stringify(v);if(s.includes('#cof:'))for(const m of s.matchAll(/#cof:([0-9a-f]{32})/g))S.add(m[1]);}return S;}
  /* 同一把鑰匙只留最後的值 */
  function squash(L,C){const K=new Set(L.map(o=>o[1]));return[...K].map(k=>['s',k,C.get(k)??null]);}
  /* 要送的：同一個字串改了很多次，合成一次 */
  function thin(q,M,C){const n=new Map();for(const o of q)n.set(o[1],(n.get(o[1])||0)+1);const out=[];const done=new Set();for(const o of q){const k=o[1];if(n.get(k)===1){out.push(o);continue;}if(done.has(k))continue;done.add(k);out.push(...diff(k,C.get(k)??null,M.get(k)??null)[0]);}return out;}

  /* ---- 排順序用的字串：永遠可以在兩個之間再塞一個 ---- */
  const AB='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  function mid(a,b){a=a||'';let s='',i=0;for(;;){const x=i<a.length?AB.indexOf(a[i]):0,y=b!=null&&i<b.length?AB.indexOf(b[i]):62;if(y-x>1){const m=x+1+Math.floor(Math.random()*(y-x-1)*.5+(y-x-1)*.25);return s+AB[Math.min(y-1,Math.max(x+1,m))]+AB[1+Math.floor(Math.random()*61)];}s+=AB[x];if(y>x)b=null;i++;}}
  /* n 個一開始就排好的 */const pos0=i=>{let s='';for(let k=0;k<4;k++){s=AB[i%62]+s;i=Math.floor(i/62);}return s+'V';};

  const parse=h=>{const m=/[#&]co=([\w-]{20,40})\.([\w-]{22})/.exec(h||'');return m?{room:m[1],key:m[2]}:null;};
  return{Room,calm,xf,diff,cuts,mid,pos0,rid,parse,make:()=>({room:b64(rnd(18)),key:b64(rnd(16))}),setMap:f=>{mapSet=f;},mvAt,_one:one,
    /* 中繼的網址：上線前是空的，空的就完全看不到這個功能 */get url(){return window.RABY_RELAY||'';}};
})();
