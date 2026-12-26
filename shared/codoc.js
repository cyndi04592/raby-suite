'use strict';
/* v634 多人同時編輯：文件的接頭（核心在 coedit.js）。
   每個大段落（一段、一張表格）是一串 HTML，兩個人改同一段的不同地方會合起來；排順序另外記，插入、搬動不會動到別人的。
   算得出來的東西（行高、編號、註腳號碼、定位點寬度）不傳，每台電腦自己算，字型不一樣也不會互相蓋來蓋去。
   鑰匙：p/編號 內容　o/編號 在哪裡（0 內文 1 頁首 2 頁尾｜順序）　fn/編號 註腳　C/ 註解　S/ 樣式　pg 版面　emp 頁首頁尾有沒有
   只會加、不會改的（復原也不收回）：T/表/第幾個 原始 XML　I/ 畫出來的圖　P/ 檔案　N/ 清單編號　L/ 關聯　R/ 檔案清單 */
window.rabyCoDoc=(function(){
  const TB=['p','x','r','cx'],CTP='[Content_Types].xml',js=JSON.stringify;
  /* 樣式的寫法統一（剛放進來的、被程式碰過的，瀏覽器寫法不一樣） */
  const CS=new Map();let cE=null;const canon=s=>{let v=CS.get(s);if(v==null){cE=cE||document.createElement('p');cE.style.cssText=s.replace(/&quot;/g,'"').replace(/&amp;/g,'&');v=cE.style.cssText.replace(/&/g,'&amp;').replace(/"/g,'&quot;');if(CS.size>5000)CS.clear();CS.set(s,v);}return v;};
  /* 送出去之前：拿掉每台電腦自己算的 */
  const norm=(h,out)=>h.replace(/<([a-z]\w*)\b[^>]*>/g,(t,n)=>{
    if(n==='p'){if(t.includes(' data-n='))t=t.replace(/ data-n="[^"]*"/,'');if(t.includes('class='))t=t.replace(/ class="([^"]*)"/,(m,c)=>{const L=c.split(' ').filter(x=>x&&x!=='cb');return L.length?' class="'+L.join(' ')+'"':'';});if(t.includes(' data-lh=')&&!t.includes(' data-lh="exact'))t=t.replace(/(style="[^"]*?) ?line-height: ?[^;"]*;/,'$1').replace('style=" ','style="');}
    else if(n==='span'){if(t.includes('--tw'))t=t.replace(/ ?--tw: ?[^;"]*;/,'');if(t.includes(' data-vp='))t=t.replace(/([" ;])top: ?[^;"]*;/,'$1');if(t.includes(' data-fnr='))t=t.replace(/ data-no="[^"]*"/,'');}
    else if(n==='div'){if(t.includes('dcFn'))t=t.replace(/ data-(no|hd)="[^"]*"/g,'');}
    else if(n==='img')t=t.replace(/ data-g="[^"]*"/,' data-g="@"').replace(/ src="([^"]*)"/,(m,u)=>' src="'+out(u)+'"');
    return t.includes(' style=')?t.replace(/ style="([^"]*)"/,(m,s)=>(s=canon(s))?' style="'+s+'"':''):t;}).replace(/ data-k="(\d+)"/g,(m,k)=>+k<norm.k?m:'');
  /* 最長遞增：搬動的時候只有真的被搬的那幾個要換位置 */
  function lis(A,lt){const T=[],P=new Array(A.length);for(let i=0;i<A.length;i++){let a=0,b=T.length;while(a<b){const m=a+b>>1;lt(A[T[m]],A[i])?a=m+1:b=m;}P[i]=a?T[a-1]:-1;T[a]=i;}const K=new Set();let k=T.length?T[T.length-1]:-1;while(k>=0){K.add(k);k=P[k];}return K;}
  const ptLt=(a,b)=>a[0]<b[0]||a[0]===b[0]&&a[1]<b[1];

  function make(o){const T=o.ctl,I=T.coIn,D=T.D,NX=T.note,roots=I.roots,fn=roots[3],{xml}=I,ser=x=>new XMLSerializer().serializeToString(x);let R=null,busy=false,M0=null;
    const ID=new WeakMap(),B=new Map()/* 編號→{e,h 畫面的 HTML,n 整理過的} */,O=new Map()/* 編號→[哪一塊,順序] */,FN=new Map();let L0=[[],[],[]];
    const base={};for(const t of TB)base[t]=(D[t]=D[t]||[]).length;norm.k=D.o.length;const kBase=D.o.length;
    /* 每個人加的東西放在自己的號碼區段。長度只看自己的，別人的放進來不影響 */const my={},sent={};
    for(const t of TB){const A=D[t].slice?D[t].slice():[...D[t]];my[t]=sent[t]=A.length;const push=(...L)=>{for(const x of L)A[my[t]++]=x;return my[t];};D[t]=new Proxy(A,{get:(a,k)=>k==='length'?my[t]:k==='push'?push:a[k]});}
    D.xr=D.xr||{};
    /* 圖：檔案裡的用路徑，畫出來的（圖形、圖表）給一個代號 */
    const tok=new Map(),url=new Map(),rm=new Map();let rmN=-1;const need=[];const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;'),un=s=>s.replace(/&quot;/g,'"').replace(/&amp;/g,'&');
    const outU=u=>{if(D.media.size!==rmN){rmN=D.media.size;for(const[p,v]of D.media)rm.set(v,p);}if(u.startsWith('blob:')&&rm.has(u))return'@m:'+esc(rm.get(u));if(!u.startsWith('data:')&&!u.startsWith('blob:'))return u;let k=tok.get(u);if(!k){k=rabyCo.rid();tok.set(u,k);url.set(k,u);need.push(k);}return'@i:'+k;};
    const inU=u=>u.startsWith('@m:')?T.media(un(u.slice(3)))||'':u.startsWith('@i:')?url.get(u.slice(3))||'':u;
    const N=h=>{norm.k=kBase;return norm(h,outU);};
    const build=v=>{const t=document.createElement('template');t.innerHTML=v.replace(/(<img\b[^>]*? src=")(@[^"]*)"/g,(m,a,u)=>a+esc(inU(u))+'"');const e=t.content.firstElementChild;if(!e)return null;/* 群組圖形：用自己這邊畫的那張 */for(const i of e.querySelectorAll('img[data-g="@"]')){const a=i.closest('.at'),x=a&&a.dataset.x;i.dataset.g=GX.get(x)||(GX.set(x,I.grp(x)||'0'),GX.get(x));}return e;};
    const GX=new Map();for(const r of roots)for(const i of r.querySelectorAll('img[data-g]'))GX.set(i.closest('.at').dataset.x,i.dataset.g);

    /* 樣式表拆成一個一個 */
    let sxS='';const sxCut=()=>{const m=new Map(),x=D.sx;if(!x)return m;const c=x.cloneNode(true);for(const s of[...I.kids(c.documentElement,'style')]){m.set('S/'+I.wa(s,'styleId'),ser(s));s.remove();}m.set('S/*',ser(c));return m;};
    let sxM=new Map();const cmR=s=>new Map(s?JSON.parse(s).map(r=>['C/'+r[0],js(r)]):[]);const cmS=()=>NX&&NX.cm?NX.cm.json:'';let cmJ='',cmM=new Map();
    const pgS=()=>js(D.pg),emS=()=>[1,2].map(i=>roots[i].classList.contains('emp')?1:0).join();
    /* 只會加的那些：現在有哪些 */
    const P0=new Map(),NK=new Set(),LK=new Set(),RK=new Set(),rp=I.relsOf(D.path);const rows=p=>{const t=I.txt(p),x=t&&xml(t);return x?[...x.documentElement.children]:[];};
    const rk=(p,e)=>p===CTP?e.getAttribute('PartName')||'.'+(e.getAttribute('Extension')||'').toLowerCase():e.getAttribute('Id');
    for(const[p,v]of D.parts)P0.set(p,v);for(const k of D.abs.keys())NK.add('a/'+k);for(const k of D.num.keys())NK.add('n/'+k);for(const k of D.rl.keys())LK.add(k);for(const p of[CTP,rp])for(const e of rows(p))RK.add(p+'|'+rk(p,e));
    function adds(){const L=[];
      for(const t of TB){for(let i=sent[t];i<my[t];i++){const e=D[t][i];let v;if(e==null)continue;if(t==='cx')v=js(e);else if(t==='r')v=js({x:ser(e.e),s:e.sig});else{const g=t==='x'&&D.xr[i];v=js({x:ser(e),...(g?{g:g.p,w:g.rl===D.rl?0:D.hf.header&&g.rl===D.hf.header.rl?1:D.hf.footer&&g.rl===D.hf.footer.rl?2:0}:{})});}L.push(['T/'+t+'/'+i,v]);}sent[t]=my[t];}
      if(D.nx){const f=(k,M,tag,at)=>{for(const[i,v]of M)if(!NK.has(k+'/'+i)){NK.add(k+'/'+i);const e=I.kids(D.nx.documentElement,tag).find(e=>I.wa(e,at)===i);if(e)L.push(['N/'+k+'/'+i,js({x:ser(e),j:k==='n'?v:0})]);}};if(D.abs.size+D.num.size!==NK.size){f('a',D.abs,'abstractNum','abstractNumId');f('n',D.num,'num','numId');}}
      if(D.rl.size!==LK.size)for(const[i,v]of D.rl)if(!LK.has(i)){LK.add(i);L.push(['L/'+i,js(v)]);}
      for(const[p,v]of D.parts)if(P0.get(p)!==v){P0.set(p,v);if(p===CTP||p===rp){for(const e of rows(p)){const k=p+'|'+rk(p,e);if(!RK.has(k)){RK.add(k);L.push(['R/'+k,ser(e)]);}}}else L.push(['P/'+p,R.ref(typeof v==='string'?new TextEncoder().encode(v):v)]);}
      while(need.length){const k=need.pop();L.push(['I/'+k,url.get(k)]);}
      return L;}
    function put(k,v){const q=k.split('/');if(q[0]==='T'){const t=q[1],i=+q[2];if(D[t][i]!==undefined&&t!=='cx')return;if(t==='cx'){D.cx[i]=JSON.parse(v);return;}const j=JSON.parse(v),e=xml(j.x).documentElement;D[t][i]=t==='r'?{e,sig:j.s}:e;if(j.g)D.xr[i]={rl:j.w===1?D.hf.header.rl:j.w===2?D.hf.footer.rl:D.rl,p:j.g};}
      else if(q[0]==='N'){const j=JSON.parse(v);NK.add(q[1]+'/'+q[2]);I.num(q[1],q[2],xml(j.x).documentElement,j.j);}
      else if(q[0]==='L'){const i=k.slice(2);LK.add(i);D.rl.set(i,JSON.parse(v));}
      else if(q[0]==='I'){const i=k.slice(2);url.set(i,v);tok.set(v,i);}
      else if(q[0]==='P'){const p=k.slice(2),u=R.deref(v);if(!u)return;D.parts.set(p,u);P0.set(p,u);if(/\/diagrams\//.test(p))D.smN=true;}
      else if(q[0]==='R'){const s=k.slice(2),i=s.indexOf('|'),p=s.slice(0,i),id=s.slice(i+1);if(RK.has(s))return;RK.add(s);const x=xml(I.txt(p)||'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');if([...x.documentElement.children].some(e=>rk(p,e)===id))return;const n=x.importNode(xml(v).documentElement,true);n.localName==='Default'?x.documentElement.prepend(n):x.documentElement.append(n);const t=I.ser(x);D.parts.set(p,t);P0.set(p,t);}}
    const ONCE=/^[TNLIPR]\//;

    /* ---- 畫面 → 有哪些大段落 ---- */
    const kidsOf=ri=>[...roots[ri].children];
    const look=(id,e)=>{const h=I.ho(e),b=B.get(id);if(b&&b.e===e&&b.h===h)return b;const q={e,h,n:N(h),t:e.textContent};B.set(id,q);return q;};
    function first(){for(let r=0;r<3;r++){L0[r]=[];kidsOf(r).forEach((e,i)=>{const id=r+'-'+i.toString(36);ID.set(e,id);O.set(id,[r,rabyCo.pos0(i)]);L0[r].push(id);look(id,e);});}for(const d of fn.children)FN.set(d.dataset.k,{h:I.ho(d),n:N(I.ho(d))});sxS=I.sx();sxM=sxCut();cmJ=cmS();cmM=cmR(cmJ);}
    function model(){const M=new Map();for(const[id,b]of B){M.set('p/'+id,b.n);const o=O.get(id);M.set('o/'+id,o[0]+'|'+o[1]);}for(const[k,f]of FN)M.set('fn/'+k,f.n);for(const[k,v]of sxM)M.set(k,v);for(const[k,v]of cmM)M.set(k,v);M.set('pg',pgS());M.set('emp',emS());while(need.length){const k=need.pop();M.set('I/'+k,url.get(k));}return M;}
    /* 新的大段落給編號：同一個位置少了一個、多了一個，當成同一個（整段換掉重畫的） */
    function name(){const now=[],used=new Set();for(let r=0;r<3;r++){const K=kidsOf(r),ids=K.map(e=>{const i=ID.get(e);if(i==null||used.has(i))return null;used.add(i);return i;});now.push([K,ids]);}
      for(let r=0;r<3;r++){const[K,ids]=now[r],old=L0[r];if(!ids.includes(null))continue;const at=new Map(old.map((x,i)=>[x,i]));let p=-1;for(let i=0;i<K.length;i++){if(ids[i]!=null){if(at.has(ids[i]))p=at.get(ids[i]);continue;}const q=old[p+1];if(q!=null&&!used.has(q)&&B.get(q)&&B.get(q).e.tagName===K[i].tagName){ids[i]=q;p++;}else{ids[i]=rabyCo.rid();/* 在段落前半按 Enter：字多的那一半留原來的編號，別人正在那裡打的字才不會跑掉 */const w=ids[i-1],v=i&&B.get(w);if(v&&v.e===K[i-1]&&K[i].tagName==='P'){const x=K[i].textContent,y=K[i-1].textContent;if(x.length>y.length&&v.t!=null&&v.t.length>=x.length&&v.t.endsWith(x)){ids[i-1]=ids[i];ids[i]=w;used.add(ids[i-1]);ID.set(K[i-1],ids[i-1]);}}}used.add(ids[i]);ID.set(K[i],ids[i]);}}
      return now.map(x=>x[1]);}
    function local(label,typing){if(busy||!R)return false;I.flush();const ch=[],set=(k,v)=>{if((R.M.get(k)??null)!==(v??null))ch.push([k,v]);};const ids=name(),live=new Set(ids.flat());
      for(const id of B.keys())if(!live.has(id)){B.delete(id);O.delete(id);set('o/'+id,null);set('p/'+id,null);}
      for(let r=0;r<3;r++){const L=ids[r],K=kidsOf(r);L.forEach((id,i)=>{const b=B.get(id),h=I.ho(K[i]);if(b&&b.e===K[i]&&b.h===h)return;const n=N(h);if(!b||b.n!==n)set('p/'+id,n);B.set(id,{e:K[i],h,n,t:K[i].textContent});});
        if(L.length===L0[r].length&&L.every((x,i)=>x===L0[r][i]))continue;const P=L.map((id,i)=>{const o=O.get(id);return o&&o[0]===r?[o[1],id,i]:null;}),A=P.filter(Boolean),K0=lis(A,ptLt),keep=new Set([...K0].map(j=>A[j][2]));let a='';for(let i=0;i<L.length;i++){if(keep.has(i)){a=P[i][0];continue;}let j=i;while(j<L.length&&!keep.has(j))j++;/* 一次貼很多段：從中間往兩邊分，字串才不會越來越長 */let b=j<L.length?P[j][0]:null;while(b!=null&&b<=a){keep.delete(j);while(j<L.length&&!keep.has(j))j++;b=j<L.length?P[j][0]:null;}const f=(x,y,p,q)=>{if(x>=y)return;const m=x+y>>1,z=rabyCo.mid(p,q);O.set(L[m],[r,z]);P[m]=[z,L[m],m];set('o/'+L[m],r+'|'+z);f(x,m,p,z);f(m+1,y,z,q);};f(i,j,a,b);i=j-1;a=P[i][0];}
        L0[r]=L;}
      const F=new Set();for(const d of fn.children){const k=d.dataset.k,h=I.ho(d),f=FN.get(k);F.add(k);if(f&&f.h===h)continue;const n=N(h);if(!f||f.n!==n)set('fn/'+k,n);FN.set(k,{h,n});}for(const k of FN.keys())if(!F.has(k)){FN.delete(k);set('fn/'+k,null);}
      const s=I.sx();if(s!==sxS){sxS=s;const m=sxCut();for(const[k,v]of m)if(sxM.get(k)!==v)set(k,v);for(const k of sxM.keys())if(!m.has(k))set(k,null);sxM=m;}
      const c=cmS();if(c!==cmJ){cmJ=c;const m=cmR(c);for(const[k,v]of m)if(cmM.get(k)!==v)set(k,v);cmM=m;}
      set('pg',pgS());set('emp',emS());
      /* 先送會用到的東西 */const a=adds();if(a.length)R.edit(a,'');const did=ch.length?R.edit(ch,label||'編輯',typing):false;R.pres();return did;}

    /* ---- 別人改的放進畫面 ---- 盡量只換有變的字，游標、選取才會留在原來的地方 */
    function morph(a,b){if(a.nodeType===3){const x=a.data,y=b.data;if(x===y)return;let i=0,n=Math.min(x.length,y.length);while(i<n&&x[i]===y[i])i++;let j=0;while(j<n-i&&x[x.length-1-j]===y[y.length-1-j])j++;a.replaceData(i,x.length-i-j,y.slice(i,y.length-j));return;}
      if(a.nodeType===1){for(const t of[...a.attributes])if(!b.hasAttribute(t.name))a.removeAttribute(t.name);for(const t of b.attributes)if(a.getAttribute(t.name)!==t.value)a.setAttribute(t.name,t.value);/* 先後也要一樣，不然下次會以為是自己改的 */const y=[...b.attributes];if([...a.attributes].some((t,i)=>t.name!==y[i].name)){for(const t of[...a.attributes])a.removeAttribute(t.name);for(const t of y)a.setAttribute(t.name,t.value);}}
      const A=[...a.childNodes],C=[...b.childNodes],like=(x,y)=>x.nodeType===y.nodeType&&x.nodeName===y.nodeName;let i=0;while(i<A.length&&i<C.length&&A[i].isEqualNode(C[i]))i++;let j=0;while(j<A.length-i&&j<C.length-i&&A[A.length-1-j].isEqualNode(C[C.length-1-j]))j++;
      while(i<A.length-j&&i<C.length-j&&like(A[i],C[i])){morph(A[i],C[i]);i++;}while(j<A.length-i&&j<C.length-i&&like(A[A.length-1-j],C[C.length-1-j])){morph(A[A.length-1-j],C[C.length-1-j]);j++;}
      for(let k=i;k<A.length-j;k++)A[k].remove();const at=A[A.length-j]||null;for(let k=i;k<C.length-j;k++)a.insertBefore(C[k],at);}
    /* 游標：第幾個大段落的第幾個字 */
    const topOf=n=>{while(n&&n.parentNode&&!roots.includes(n.parentNode))n=n.parentNode;return n&&n.parentNode?n:null;},offOf=(e,n,o)=>{const r=document.createRange();r.setStart(e,0);r.setEnd(n,o);return r.toString().length;};
    const ptOf=(e,o)=>{const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let t,l=null;while(t=w.nextNode()){if(o<=t.data.length)return[t,o];o-=t.data.length;l=t;}return l?[l,l.data.length]:[e,0];};
    const where1=(n,o)=>{const e=topOf(n);if(!e)return null;const id=e.parentNode===fn?'f:'+e.dataset.k:ID.get(e);return id==null?null:{id,o:offOf(e,n,o)};},elOf=id=>{if(id.startsWith('f:'))return NX&&NX.co.get(id.slice(2));const b=B.get(id);return b&&b.e;};
    const mapO=(a,b,o)=>{let i=0,n=Math.min(a.length,b.length);while(i<n&&a[i]===b[i])i++;let j=0;while(j<n-i&&a[a.length-1-j]===b[b.length-1-j])j++;return o<=i?o:o>=a.length-j?o+b.length-a.length:i;};
    function keepSel(){const s=getSelection();if(!s.rangeCount||!s.anchorNode||!roots.some(r=>r.contains(s.anchorNode)))return()=>{};const a=[s.anchorNode,s.anchorOffset],b=[s.focusNode,s.focusOffset],f=([n,o])=>{const w=where1(n,o),e=w&&topOf(n);return w&&{...w,n,k:o,t:e.textContent,e,i:kidsOf0(e)};},A=f(a),C=f(b);if(!A||!C)return()=>{};
      return()=>{const s=getSelection(),same=(n,o)=>s.rangeCount&&n.isConnected&&(s.anchorNode===n||s.focusNode===n);if(same(A.n)&&same(C.n))return;const g=q=>{if(q.n.isConnected&&q.n.nodeType===3)return[q.n,Math.min(q.k,q.n.data.length)];const e=elOf(q.id)||q.e;if(!e||!e.isConnected){const r=roots[q.i[0]].children,x=r[Math.min(q.i[1],r.length-1)];return x?[x,0]:null;}return ptOf(e,mapO(q.t,e.textContent,q.o));};const x=g(A),y=g(C);if(x&&y)try{s.setBaseAndExtent(...x,...y);}catch(e){}};}
    const kidsOf0=e=>[roots.indexOf(e.parentNode),[...e.parentNode.children].indexOf(e)];
    function render(keys,M,mine){busy=true;try{const K=[...keys],P=[],back=keepSel();let ord=false,sx=false,cm=false;
        for(const k of K)if(ONCE.test(k)&&M.get(k)!=null)put(k,M.get(k));
        for(const k of K){if(ONCE.test(k))continue;if(k[0]==='S'){sx=true;M.has(k)?sxM.set(k,M.get(k)):sxM.delete(k);}else if(k[0]==='C'){cm=true;M.has(k)?cmM.set(k,M.get(k)):cmM.delete(k);}else if(k==='pg'){D.pg=JSON.parse(M.get('pg'));D.pgCh=true;}else if(k==='emp')M.get('emp').split(',').forEach((v,i)=>roots[i+1].classList.toggle('emp',v==='1'));
          else if(k.startsWith('fn/')){const i=k.slice(3),v=M.get(k),d=NX&&NX.co.get(i);if(v==null){FN.delete(i);continue;}const e=build(v);if(!e||!NX)continue;if(d)morph(d,e);else NX.co.put(i,e);}
          else if(k[0]==='o'){ord=true;}else if(k[0]==='p')P.push(k.slice(2));}
        if(sx&&D.sx){const h=sxM.get('S/*');if(h){const i=h.lastIndexOf('</');I.styles(i<0?h:h.slice(0,i)+[...sxM].filter(q=>q[0]!=='S/*').map(q=>q[1]).join('')+h.slice(i));sxS=I.sx();}}
        if(cm&&NX&&NX.cm){NX.cm.load('['+[...cmM.values()].sort((a,b)=>JSON.parse(a)[0]-JSON.parse(b)[0]).join()+']');cmJ=cmS();}
        for(const id of P){const v=M.get('p/'+id),b=B.get(id);if(v==null){if(b){b.e.remove();B.delete(id);}O.delete(id);ord=true;continue;}if(b&&b.n===v&&b.e.isConnected)continue;const e=build(v);if(!e)continue;if(b&&b.e.tagName===e.tagName)morph(b.e,e);else{if(b)b.e.replaceWith(e);ID.set(e,id);B.set(id,{e,h:null,n:null});ord=true;}}
        if(ord){for(const k of K)if(k[0]==='o'){const v=M.get(k),i=k.slice(2);if(v==null)O.delete(i);else{const j=v.indexOf('|');O.set(i,[+v.slice(0,j),v.slice(j+1)]);}}arrange();}
        I.derive();if(K.some(k=>k==='pg'||k==='emp'||k[0]==='S'||k[0]==='P'))I.lay();back();I.flush();/* 記下現在的樣子，下次才知道哪些是自己改的 */
        for(const[id,b]of B){const h=I.ho(b.e);if(b.h!==h){b.h=h;b.n=N(h);b.t=b.e.textContent;}}for(const d of fn.children){const h=I.ho(d),f=FN.get(d.dataset.k);if(!f||f.h!==h)FN.set(d.dataset.k,{h,n:N(h)});}
        I.moved();I.after();soon();}finally{busy=false;}}
    function arrange(){for(let r=0;r<3;r++){const L=[];for(const id of B.keys()){const o=O.get(id)||[0,'~'];if(o[0]===r)L.push([o[1],id]);}L.sort((a,b)=>ptLt(a,b)?-1:1);const R0=roots[r],w=L.map(x=>x[1]),S=new Set(w.map(i=>B.get(i).e));for(const e of[...R0.children])if(!S.has(e)&&ID.has(e)&&!B.has(ID.get(e)))e.remove();let c=R0.firstElementChild;for(const i of w){const e=B.get(i).e;if(e===c){c=c.nextElementSibling;continue;}
          /* 後面那個才是要搬走的：先看下一個對不對 */if(c&&c.nextElementSibling===e){const t=c;R0.append(t);c=e.nextElementSibling;continue;}R0.insertBefore(e,c);}
        if(r===0&&!R0.querySelector('p')){const p=document.createElement('p');p.append(document.createElement('br'));T.rep(p);R0.append(p);}L0[r]=kidsOf(r).map(e=>ID.get(e)).filter(x=>x!=null);}}

    /* ---- 別人在哪裡 ---- */
    let lay=null,dT=0;const soon=()=>{clearTimeout(dT);dT=setTimeout(draw,60);};
    function draw(){if(!lay||!lay.isConnected){lay=document.createElement('div');lay.className='coLay coDoc';I.pg.append(lay);}lay.textContent='';if(!R)return;const Q=I.pg.getBoundingClientRect(),z=I.z||1;if(!Q.width)return;
      for(const p of R.peers.values()){if(!p.at||!p.name||!p.at.f)continue;const x=elOf(p.at.f.id),y=elOf(p.at.a.id);if(!x||!x.isConnected)continue;const f=ptOf(x,p.at.f.o);if(y&&y.isConnected){const a=ptOf(y,p.at.a.o);if(a[0]!==f[0]||a[1]!==f[1]){const r=document.createRange();try{r.setStart(...a);r.setEnd(...f);if(r.collapsed){r.setStart(...f);r.setEnd(...a);}for(const b of[...r.getClientRects()].slice(0,80)){if(b.width<1)continue;const d=document.createElement('div');d.className='coSel';d.style.cssText=`left:${(b.left-Q.left)/z}px;top:${(b.top-Q.top)/z}px;width:${b.width/z}px;height:${b.height/z}px;--c:${p.col}`;lay.append(d);}}catch(e){}}}
        const r=document.createRange();r.setStart(...f);r.collapse(true);let b=r.getClientRects()[0];if(!b){const e=f[0].nodeType===1?f[0]:f[0].parentElement,q=(e.closest('p')||e).getBoundingClientRect();if(!q.width)continue;b={left:q.left,top:q.top,height:Math.min(q.height,28)};}
        const d=document.createElement('div'),n=document.createElement('b');d.className='coCar';d.style.cssText=`left:${(b.left-Q.left)/z}px;top:${(b.top-Q.top)/z}px;height:${b.height/z}px;--c:${p.col}`;n.textContent=p.name;d.append(n);lay.append(d);}}
    const ro=new ResizeObserver(()=>soon());ro.observe(I.pg);const onSel=()=>{if(R&&!busy)R.pres();};

    const step=(k,t)=>{const u=R[k]();if(!u)return window.toast('沒有可以'+t+'的了');window.toast(t+'：'+u.l);R.pres();};
    const ctl={local,undo:()=>step('undo','復原'),redo:()=>step('redo','重做'),can:i=>!!R&&(i?R.red:R.und).length>0};
    first();
    return{str:true,model:()=>M0||(M0=model()),
      /* 檔案後面附上開始的人的內容：兩台電腦的瀏覽器、字型不一樣時，一開始也會一模一樣 */
      pack(buf){const m=new TextEncoder().encode(js({n:[...TB.map(t=>base[t]),kBase],m:[...this.model()]})),o=new Uint8Array(4+buf.byteLength+m.length);new DataView(o.buffer).setUint32(0,buf.byteLength);o.set(new Uint8Array(buf),4);o.set(m,4+buf.byteLength);return o;},
      adopt(j){if(js(j.n)!==js([...TB.map(t=>base[t]),kBase]))throw new Error('開始的人用的版本不一樣，請大家都重新整理網頁，再重新分享一次');const m=new Map(j.m),a=model(),ch=new Set();need.length=0;for(const[k,v]of m)if(a.get(k)!==v)ch.add(k);for(const k of a.keys())if(!m.has(k)&&!ONCE.test(k))ch.add(k);M0=m;if(ch.size)render(ch,m);},
      room(r){R=r;D.co=(r.slot+1)*1e5;for(const t of TB)my[t]=sent[t]=base[t]+(r.slot+1)*1e6;},
      before(){I.typed();local('編輯');},local,render,peers:draw,
      where(){const s=getSelection();if(!s.rangeCount||!s.focusNode)return null;const f=where1(s.focusNode,s.focusOffset),a=s.isCollapsed?f:where1(s.anchorNode,s.anchorOffset);return f&&a?{f,a}:null;},
      /* 測試用：畫面上現在的內容 */digest(){I.flush();const m=new Map();for(let r=0;r<3;r++)kidsOf(r).forEach((e,i)=>m.set('b/'+r+'/'+i,ID.get(e)+' '+N(I.ho(e))));for(const d of fn.children)m.set('fn/'+d.dataset.k,N(I.ho(d)));for(const[k,v]of R.M)m.set('M/'+k,v);m.set('pg',pgS());m.set('cm',js([...cmR(cmS())].sort()));return[...m];},
      on(){I.set(ctl);document.addEventListener('selectionchange',onSel);draw();},off(){ro.disconnect();clearTimeout(dT);document.removeEventListener('selectionchange',onSel);R=null;if(lay)lay.remove();I.set(null);}};}
  const unpack=b=>{const n=new DataView(b).getUint32(0);return{buf:b.slice(4,4+n),j:JSON.parse(new TextDecoder().decode(new Uint8Array(b,4+n)))};};
  return{make,unpack};
})();
