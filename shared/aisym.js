'use strict';
/* v650 向量「對稱畫」（window.aiSym，ai.html 載入）：畫一邊，另一邊自己跟著出現。
   設定在 `S.doc.sym={k:'v' 左右|'h' 上下|'q' 四邊|'r' 放射,n 幾瓣,m 放射時左右也對稱,x,y 中心,from 從哪個編號開始算「新畫的」}`，換新物件存，會進復原記錄和專案檔。
   每一份都是真的物件：`o.sy={g 同一組的編號,i 第幾份}`，沒有誰是本尊，改哪一份其他份都跟著改（`regen()`：用改的那一份乘上「第 j 份 × 第 i 份的反矩陣」重新算）。
   `o.sy=0`＝不要再對稱。關掉對稱畫＝把 sy 全部拿掉，變成一般物件。
   `live()` 拖曳、畫形狀、鋼筆時即時跟著動；`sync()` 在 commit 前把新畫的、刪掉的、改過的都補齊。
   文字和圖片沒辦法左右反過來，所以只有放射（轉一圈）會複製。 */
window.aiSym=(function(){
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
  const KN={v:'左右',h:'上下',q:'四邊',r:'放射'},cur=()=>S.doc.sym||null;
  const mul=(A,B)=>[A[0]*B[0]+A[2]*B[1],A[1]*B[0]+A[3]*B[1],A[0]*B[2]+A[2]*B[3],A[1]*B[2]+A[3]*B[3],A[0]*B[4]+A[2]*B[5]+A[4],A[1]*B[4]+A[3]*B[5]+A[5]],
    inv=M=>{const d=M[0]*M[3]-M[1]*M[2];return[M[3]/d,-M[1]/d,-M[2]/d,M[0]/d,(M[2]*M[5]-M[3]*M[4])/d,(M[1]*M[4]-M[0]*M[5])/d];},at=(M,x,y)=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]],det=M=>M[0]*M[3]-M[1]*M[2];
  let mk='',ml=null;
  function mats(s){const k=[s.k,s.n,s.m,s.x,s.y].join();if(k===mk)return ml;const c=(a,b,cc,d)=>[a,b,cc,d,s.x-a*s.x-cc*s.y,s.y-b*s.x-d*s.y],I=c(1,0,0,1),V=c(-1,0,0,1),H=c(1,0,0,-1);let L;
    if(s.k==='v')L=[I,V];else if(s.k==='h')L=[I,H];else if(s.k==='q')L=[I,V,H,c(-1,0,0,-1)];
    else{L=[];for(let j=0;j<s.n;j++){const a=2*Math.PI*j/s.n;L.push(j?c(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a)):I);}if(s.m)L=L.concat(L.map(M=>mul(M,V)));}
    mk=k;return ml=L;}
  const still=o=>o.type==='text'||o.type==='image';
  /* 漸層跟著轉、跟著反過來 */
  function grad(f,al,flip,half,P){if(!f||f.t!=='lin'&&f.t!=='rad')return f;const q={...f};let a=f.a||0;if(P)a=flip?al-a:a+al;else{if(flip)a=-a;if(half)a+=180;}q.a=((Math.round(a*1e3)/1e3)%360+360)%360;
    if(f.gl){const g={...f.gl};for(const[x,y]of[['x1','y1'],['x2','y2'],['fx','fy']]){if(g[x]==null)continue;if(P){const[u,v]=at(P.T,P.a.x+g[x]*P.a.w,P.a.y+g[y]*P.a.h);g[x]=(u-P.b.x)/(P.b.w||1);g[y]=(v-P.b.y)/(P.b.h||1);}else{if(flip)g[y]=1-g[y];if(half){g[x]=1-g[x];g[y]=1-g[y];}}}q.gl=g;}return q;}
  function xf(o,T){const n=clone(o),flip=det(T)<0,al=Math.atan2(T[1],T[0])*180/Math.PI;
    if(o.type==='path'){if(o.rot){const b=boxOf(o);mapSubs(n,n,(x,y)=>rotP(x,y,b.cx,b.cy,rad(o.rot)));n.rot=0;}mapSubs(n,n,(x,y)=>at(T,x,y));
      const g=[o.fill,o.stroke].some(f=>f&&(f.t==='lin'||f.t==='rad'));if(g){const P={T,a:aabb([o]),b:aabb([n])};n.fill=grad(o.fill,al,flip,0,P);n.stroke=grad(o.stroke,al,flip,0,P);}return n;}
    const b=boxOf(o),[cx,cy]=at(T,b.cx,b.cy);if(o.type==='ellipse'){n.cx=cx;n.cy=cy;}else{n.x=o.x+cx-b.cx;n.y=o.y+cy-b.cy;}
    let r=flip?al-(o.rot||0):(o.rot||0)+al;r=Math.round(r*1e6)/1e6;while(r>180)r-=360;while(r<=-180)r+=360;let half=false;if(!still(o)){if(r>90){r-=180;half=true;}else if(r<=-90){r+=180;half=true;}}n.rot=r;
    if(!still(o)){n.fill=grad(o.fill,al,flip,half);n.stroke=grad(o.stroke,al,flip,half);}return n;}
  /* 剛好在中線上、翻過去跟自己一樣的，不要疊兩個 */
  const near=(a,b,e)=>Math.abs(a-b)<e;
  function same(a,b){if(a.type!==b.type)return false;const e=.05;
    if(a.type==='path'){if(a.subs.length!==b.subs.length)return false;const A=a.subs.flatMap(s=>s.nodes),B=b.subs.flatMap(s=>s.nodes);if(A.length!==B.length)return false;
      const eq=(p,q)=>near(p.x,q.x,e)&&near(p.y,q.y,e)&&(near(p.ix,q.ix,e)&&near(p.iy,q.iy,e)&&near(p.ox,q.ox,e)&&near(p.oy,q.oy,e)||near(p.ix,q.ox,e)&&near(p.iy,q.oy,e)&&near(p.ox,q.ix,e)&&near(p.oy,q.iy,e));return A.every(p=>B.some(q=>eq(p,q)));}
    if(still(a))return near(a.x,b.x,e)&&near(a.y,b.y,e)&&near((a.rot||0)%360,(b.rot||0)%360,.01);
    const p=boxOf(a),q=boxOf(b);if(!near(p.cx,q.cx,e)||!near(p.cy,q.cy,e))return false;const m=near(p.w,p.h,e)?(a.type==='ellipse'?0:90):180;if(!m)return true;const d=(((a.rot||0)-(b.rot||0))%m+m)%m;return d<.01||m-d<.01;}
  const STRIP=['sym','symI','x3of','x3','mock'];
  function newG(s,g,j){if(!g)return g;s.gm=s.gm||{};const k=g+'|'+j;return s.gm[k]=s.gm[k]||uid++;}
  const fam=(g,src)=>(src||S.objs).filter(o=>o.sy&&o.sy.g===g);
  /* 用 o 這一份重新算出其他份。回傳 {add 有多或少（要整張重畫）, l 改到的} */
  function regen(s,o,pv){const M=mats(s);let add=false;const l=[];if(!o.sy){o.sy={g:uid++,i:0};}
    const g=o.sy.g,iv=inv(M[o.sy.i]||M[0]),sib=new Map(fam(g).filter(x=>x!==o).map(x=>[x.sy.i,x])),ok=[o],drop=new Set();
    for(let j=0;j<M.length;j++){if(j===o.sy.i)continue;const old=sib.get(j);sib.delete(j);let n=null;if(!(still(o)&&(s.k!=='r'||det(M[j])<0))){n=xf(o,mul(M[j],iv));if(ok.some(x=>same(x,n)))n=null;}
      if(!n){if(old)drop.add(old);continue;}ok.push(n);n.sy={g,i:j};STRIP.forEach(k=>delete n[k]);
      if(old){n.id=old.id;n.name=old.name;const p=pv&&pv.get(o.id),q=pv&&pv.get(old.id);n.g=p&&q&&p.g!==o.g&&q.g===old.g?newG(s,o.g,j):old.g;if(n.g==null)delete n.g;if(old.clipBy&&o.clipBy)n.clipBy=old.clipBy;if(old.tp&&o.tp)n.tp=old.tp;S.objs[S.objs.indexOf(old)]=n;}
      else{n.id=uid++;if(o.g)n.g=newG(s,o.g,j);S.objs.splice(S.objs.indexOf(o),0,n);add=true;}l.push(n);}
    sib.forEach(x=>drop.add(x));if(drop.size){drop.forEach(x=>lost.add(x.id));S.objs=S.objs.filter(x=>!drop.has(x));S.sel=S.sel.filter(i=>byId(i));add=true;}return{add,l};}
  /* 遮色片、沿路徑的字：指到同一份裡的那一個 */
  function refs(l){for(const n of l)for(const k of['clipBy','tp','ish']){const t=n[k]!=null&&byId(n[k]);if(t&&t.sy&&n.sy&&t.sy.i!==n.sy.i){const m=S.objs.find(x=>x.sy&&x.sy.g===t.sy.g&&x.sy.i===n.sy.i);if(m)n[k]=m.id;}}}
  const fresh=(s,o)=>o.sy===undefined&&o.id>=s.from&&V(o)&&!o.x3of;
  function other(s,o){const B=boardsAll();if(B.length<2)return false;const b=aabb([o]),x=b.x+b.w/2,y=b.y+b.h/2,h=B.find(q=>x>=q.x&&x<=q.x+q.w&&y>=q.y&&y<=q.y+q.h);return!!h&&!(s.x>=h.x&&s.x<=h.x+h.w&&s.y>=h.y&&s.y<=h.y+h.h);}
  /* 因為疊在一起而自動拿掉的，不算使用者刪的 */const lost=new Set();
  const SKIP=new Set(['id','sy','g','name']),key=o=>JSON.stringify(o,(k,v)=>SKIP.has(k)?undefined:v),seen=new WeakMap();
  /* 拖曳中：選到的、正在畫的，另外幾份即時跟上 */
  function live(){const s=cur();if(!s)return null;const ids=new Set(S.sel);if(S.pen)ids.add(S.pen);const mk=drag&&drag.mode==='create'&&drag.o;if(mk)ids.add(mk.id);if(ids.size>80)return null;
    const l=[];let add=false;const cnt={};ids.forEach(i=>{const o=byId(i);if(o&&o.sy)cnt[o.sy.g]=(cnt[o.sy.g]||0)+1;});
    for(const i of ids){const o=byId(i);if(!o)continue;if(o.sy){if(cnt[o.sy.g]>1)continue;}else if(!(fresh(s,o)&&!other(s,o)&&(o===mk||o.id===S.pen&&o.subs[0].nodes.length>1)))continue;
      const k=key(o)+mk_(s);if(seen.get(o)===k)continue;seen.set(o,k);const r=regen(s,o);add=add||r.add;l.push(...r.l);}
    refs(l);return l.length||add?{add,l}:null;}
  const mk_=s=>[s.k,s.n,s.m,s.x,s.y].join();
  function sync(){const s=cur();if(!s)return;const pv=new Map(hi>=0&&hist[hi]?hist[hi].objs.map(o=>[o.id,o]):[]),l=[];let note='';
    /* 複製貼上的：單獨一份＝當成新畫的；整組一起複製＝不再連動 */
    const G=new Map();for(const o of S.objs)if(o.sy){let a=G.get(o.sy.g);if(!a)G.set(o.sy.g,a=[]);a.push(o);}
    for(const[g,a]of G){const by={},dup=[];a.sort((p,q)=>p.id-q.id).forEach(o=>{if(by[o.sy.i])dup.push(o);else by[o.sy.i]=o;});if(dup.length){if(dup.length>1)dup.forEach(o=>o.sy=0);else{delete dup[0].sy;dup[0]._new=1;}G.set(g,Object.values(by));}}
    /* 刪掉一份＝整組都刪 */
    const was=new Map();pv.forEach(o=>{if(o.sy)was.set(o.sy.g,(was.get(o.sy.g)||[]).concat(o.id));});const now=new Set(S.objs.map(o=>o.id)),gone=new Set();
    for(const[g,a]of G){const w=was.get(g);if(w&&w.some(i=>!now.has(i)&&!lost.has(i))&&!w.every(i=>!now.has(i))){a.forEach(o=>gone.add(o));G.delete(g);}}
    if(gone.size){S.objs=S.objs.filter(o=>!gone.has(o));S.sel=S.sel.filter(i=>byId(i));}
    const txt=S.objs.some(o=>o.type==='text'&&(o.sy||fresh(s,o)));if(txt)_render();
    for(const[,a]of G){const ch=a.filter(o=>{const p=pv.get(o.id);return!p||p!==o&&(p.g!==o.g||key(p)!==key(o));});if(!ch.length)continue;const inS=ch.filter(o=>S.sel.includes(o.id)),d=inS[0]||ch[0];
      if(inS.length>1&&inS.length===a.length){const M=mats(s),iv=inv(M[d.sy.i]||M[0]);if(a.some(o=>o!==d&&!same(o,xf(d,mul(M[o.sy.i],iv))))){a.forEach(o=>o.sy=0);note='整組一起搬走了，這一組不再連動，可以各自改';continue;}}
      const r=regen(s,d,pv);l.push(...r.l);}
    order();
    for(const o of S.objs.slice()){const nw=o._new;delete o._new;if((nw||fresh(s,o))&&o.sy===undefined&&o.id!==S.pen&&!other(s,o)){if(still(o)&&s.k!=='r')o.sy=0;else l.push(...regen(s,o).l);}}
    refs(l);lost.clear();if(note)toast(note);}
  /* 只換了上下順序（沒有改樣子）：選到的那一份移到哪，其他份也移到它旁邊 */
  function order(){const h=hist[hi];if(!h)return;const was=new Map(h.objs.map((o,i)=>[o.id,i])),now=S.objs.filter(o=>was.has(o.id)),same_=now.length===h.objs.length&&now.every((o,i)=>was.get(o.id)===i);if(same_||now.length!==h.objs.length)return;
    for(const i of S.sel){const d=byId(i);if(!d||!d.sy)continue;const sb=fam(d.sy.g).filter(x=>x!==d&&!S.sel.includes(x.id));if(!sb.length)continue;const t=new Set(sb);S.objs=S.objs.filter(x=>!t.has(x));S.objs.splice(S.objs.indexOf(d),0,...sb);}}
  /* 換對稱方式、瓣數、中心：每組留一份重新算 */
  function relink(s){const g=new Map();S.objs.forEach(o=>{if(!o.sy)return;const k=g.get(o.sy.g);if(!k||S.sel.includes(o.id)&&!S.sel.includes(k.id)||!S.sel.includes(k.id)&&o.sy.i<k.sy.i)g.set(o.sy.g,o);});const keep=new Set(g.values());S.objs=S.objs.filter(o=>!o.sy||keep.has(o));S.sel=S.sel.filter(i=>byId(i));const l=[];keep.forEach(o=>{o.sy={g:uid++,i:0};if(still(o)&&s.k!=='r'){delete o.sy;o.sy=0;return;}l.push(...regen(s,o).l);});refs(l);}
  const fix=s=>{s.k=KN[s.k]?s.k:'v';s.n=Math.max(2,Math.min(36,Math.round(+s.n)||6));s.m=!!s.m;return s;};
  /* 改設定。save＝記一步 */
  function set(o,save=true){const old=cur();let s;if(old){s=fix({...old,...o});s.gm={};}else{const b=curBoard();s=fix({k:'v',n:6,m:false,x:b.x+b.w/2,y:b.y+b.h/2,from:uid,...o});}
    S.doc={...S.doc,sym:s};if(old)relink(s);S._lbl=old?'改對稱畫設定':'打開對稱畫';if(save)commit();else _render();bar();return s;}
  function off(){if(!cur())return;if(S.pen)finishPen();const d={...S.doc};delete d.sym;S.doc=d;S.objs.forEach(o=>{delete o.sy;});S._lbl='關掉對稱畫';commit();bar();}
  function addSel(){const s=cur(),l=selObjs().filter(o=>!o.sy&&!Lk(o));if(!s||!l.length){toast('先點一下要對稱的形狀');return 0;}const m=l.filter(o=>still(o)&&s.k!=='r'),g=l.filter(o=>!m.includes(o));g.forEach(o=>{delete o.sy;regen(s,o);});refs(S.objs.filter(o=>o.sy));if(g.length){S._lbl='選到的也對稱';commit();}if(m.length)toast('文字和圖片不能左右反過來，只有「放射」可以');return g.length;}

  const _commit=commit;commit=function(){if(cur()&&!S.aiHold){if(!S._lbl&&hist[hi])try{S._lbl=histLabel(hist[hi],{doc:docCopy(),sel:S.sel,objs:S.objs})||null;}catch(e){}sync();}const r=_commit.apply(this,arguments);bar();return r;};
  const _render=render;render=function(only){if(cur()&&!(only&&!only.length)){const r=live();if(r){if(r.add)return _render.call(this);if(only)only=only.concat(r.l);}}return _render.call(this,only);};
  const _restore=restore;restore=function(){lost.clear();const r=_restore.apply(this,arguments);bar();return r;};

  /* --- 中線、畫筆預覽 --- */
  const C='#12b886';
  function lines(s){const b=boardsAll().find(q=>s.x>=q.x&&s.x<=q.x+q.w&&s.y>=q.y&&s.y<=q.y+q.h)||boardsAll()[0],R0=Math.hypot(b.w,b.h),o=[];if(s.k==='v'||s.k==='q')o.push([s.x,b.y-R0*.03,s.x,b.y+b.h+R0*.03]);if(s.k==='h'||s.k==='q')o.push([b.x-R0*.03,s.y,b.x+b.w+R0*.03,s.y]);
    if(s.k==='r'){const n=s.m?s.n*2:s.n,R1=Math.min(b.w,b.h)*.52;for(let i=0;i<n;i++){const a=-Math.PI/2+2*Math.PI*i/n;o.push([s.x,s.y,s.x+Math.cos(a)*R1,s.y+Math.sin(a)*R1]);}}return o;}
  function ghost(){const s=cur(),d=drag;if(!s||!d||!Array.isArray(d.pts)||d.mode==='eraser')return;const src=[...overlay.querySelectorAll('polyline')].filter(e=>!e.dataset.gh);if(!src.length)return;const M=mats(s).slice(1),f=document.createDocumentFragment();for(const e of src){e.dataset.gh='0';for(const m of M){const c=e.cloneNode();c.setAttribute('transform','matrix('+m.map(v=>+v.toFixed(5)).join(' ')+')');c.setAttribute('pointer-events','none');c.dataset.gh='1';f.append(c);}}overlay.append(f);}
  const _ov=drawOverlay;drawOverlay=function(){const r=_ov.apply(this,arguments),s=cur();if(s){const u=1/S.zoom,f=document.createDocumentFragment();for(const[x1,y1,x2,y2]of lines(s))f.append(sv('line',{x1,y1,x2,y2,stroke:C,'stroke-width':1.2*u,'stroke-dasharray':`${6*u} ${4*u}`,'pointer-events':'none',opacity:.8}));
      const h=S.tool==='select';f.append(sv('circle',{cx:s.x,cy:s.y,r:(h?6:3)*u,fill:h?'#fff':C,stroke:C,'stroke-width':2*u,'pointer-events':'none'}));overlay.prepend(f);ghost();}return r;};
  svg.addEventListener('pointermove',()=>{if(drag&&drag.mode==='pencil')ghost();});

  /* --- 拖中心點 --- */
  let cd=null;
  addEventListener('pointerdown',e=>{const s=cur();if(!s||S.tool!=='select'||e.button||!svg.contains(e.target)||spaceDown)return;const p=toDoc(e),t=(e.pointerType==='touch'?18:9)/S.zoom;if(Math.hypot(p.x-s.x,p.y-s.y)>t||e.target.closest('[data-h]'))return;e.preventDefault();e.stopImmediatePropagation();cd={id:e.pointerId,s,mv:false,dx:s.x-p.x,dy:s.y-p.y,b:curBoard()};try{svg.setPointerCapture(e.pointerId);}catch(_){}},true);
  addEventListener('pointermove',e=>{if(!cd||e.pointerId!==cd.id)return;e.stopImmediatePropagation();const p=toDoc(e),b=cd.b;let x=p.x+cd.dx,y=p.y+cd.dy;const t=6/S.zoom;if(Math.abs(x-b.x-b.w/2)<t)x=b.x+b.w/2;if(Math.abs(y-b.y-b.h/2)<t)y=b.y+b.h/2;cd.mv=true;S.doc={...S.doc,sym:{...cur(),x,y}};drawOverlay();},true);
  const up=e=>{if(!cd||e.pointerId!==cd.id)return;e.stopImmediatePropagation();const c=cd,s=cur();cd=null;if(c.mv&&s){const x=s.x,y=s.y;S.doc={...S.doc,sym:c.s};set({x,y});}};addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);

  /* --- 畫面上的小列 --- */
  const IC={v:'<path d="M12 3v18" stroke-dasharray="2.5 2.5"/><path d="M9 7v10H3zM15 7v10h6z"/>',h:'<path d="M3 12h18" stroke-dasharray="2.5 2.5"/><path d="M7 9h10V3zM7 15h10v6z"/>',q:'<path d="M12 3v18M3 12h18" stroke-dasharray="2.5 2.5"/><path d="M9 4v5H4zM15 4v5h5zM9 20v-5H4zM15 20v-5h5z"/>',r:'<circle cx="12" cy="12" r="1.6"/><path d="M12 9.5c-2-2-2-4.5 0-6.5 2 2 2 4.5 0 6.5zM12 14.5c-2 2-2 4.5 0 6.5 2-2 2-4.5 0-6.5zM9.5 12c-2-2-4.5-2-6.5 0 2 2 4.5 2 6.5 0zM14.5 12c2-2 4.5-2 6.5 0-2 2-4.5 2-6.5 0z"/>'};
  const ico=k=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">'+IC[k]+'</svg>';
  const st=document.createElement('style');st.textContent=`#symBar{position:absolute;left:50%;top:6px;transform:translateX(-50%);z-index:30;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;align-items:center;padding:6px 8px;border-radius:14px;background:var(--panel2);border:1px solid var(--line);box-shadow:var(--sh2);color:var(--tx);font-size:13px;max-width:calc(100% - 20px);width:max-content}#symBar button{display:inline-flex;align-items:center;gap:5px;min-height:32px;white-space:nowrap}#symBar button.on{outline:2px solid ${C};outline-offset:-2px}#symBar .n{display:inline-flex;align-items:center;gap:2px}#symBar .n b{min-width:46px;text-align:center;font-weight:600}#symBar label{display:inline-flex;align-items:center;gap:5px;margin:0 4px;white-space:nowrap}#symBar[hidden]{display:none}#symTg{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}#symTg.on{outline:2px solid ${C};outline-offset:-2px}@media (max-width:820px){#symBar{left:8px;right:8px;transform:none;max-width:none;width:auto;flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;scrollbar-width:none;padding:4px 6px}#symBar>*{flex:none}#symOff{order:-1}#symBar button{min-height:38px}}`;document.head.append(st);
  const B=E('div');B.id='symBar';B.hidden=true;$('#stage').append(B);let bk='';
  function bar(){const s=cur(),k=s?[s.k,s.n,s.m].join():'';const tg=$('#symTg');if(tg)tg.classList.toggle('on',!!s);if(k===bk)return;bk=k;B.hidden=!s;B.textContent='';if(!s)return;
    for(const t in KN){const b=E('button',t===s.k?'on':'');b.dataset.k=t;b.innerHTML=ico(t);b.append(KN[t]);b.title={v:'左右一樣',h:'上下一樣',q:'上下左右都一樣',r:'繞著中心轉一圈，像花、雪花'}[t];b.onclick=()=>set({k:t});B.append(b);}
    if(s.k==='r'){const n=E('span','n'),a=E('button','','−'),p=E('button','','＋'),v=E('b','',s.n+' 瓣');a.setAttribute('aria-label','少一瓣');p.setAttribute('aria-label','多一瓣');a.onclick=()=>set({n:cur().n-1});p.onclick=()=>set({n:cur().n+1});a.disabled=s.n<=2;p.disabled=s.n>=36;n.append(a,v,p);const l=E('label'),c=E('input');c.type='checkbox';c.checked=s.m;c.onchange=()=>set({m:c.checked});l.append(c,'每瓣左右也對稱');l.title='像萬花筒';B.append(n,l);}
    const ad=E('button','','選到的也對稱');ad.title='把已經畫好的形狀加進來';ad.onclick=addSel;const x=E('button','pri','關掉');x.id='symOff';x.title='關掉對稱畫，每一塊變成一般物件';x.onclick=()=>{off();toast('對稱畫關了，每一塊都可以單獨改');};B.append(ad,x);/* 手機：瓣數在右邊，選了放射就捲過去 */if(s.k==='r')B.scrollLeft=B.querySelector('[data-k=r]').offsetLeft-8;}
  function open(){if(cur()){off();return;}const l=S.sel.length;set({});toast(l?'畫一邊，另一邊自己出現。想讓選到的形狀也對稱，按「選到的也對稱」':'畫一邊，另一邊自己出現');if(S.tool==='select'&&!l)setTool('pencil');}
  addEventListener('load',()=>setTimeout(()=>{const O=$('#opt');if(!O||$('#symTg'))return;const b=E('button');b.id='symTg';b.innerHTML=ico('v');b.append('對稱');b.title='對稱畫：畫一邊，另一邊自己出現';b.onclick=open;const n=O.querySelector('.optN');if(n)n.after(b);else O.prepend(b);bar();},50));

  {const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['對稱畫（左右、四邊、放射）','',open]);}
  reg('draw.symmetry','對稱畫：畫一邊，另一邊自己跟著出現','type（v＝左右、h＝上下、q＝四邊、r＝放射、off＝關掉）, n（放射幾瓣 2-36）, mirror（放射時每瓣左右也對稱）, x, y（中心在畫板的百分比，預設 50）, selected（true＝選到的也加進來）',a=>{a=a||{};if(a.type==='off'){off();return{nocommit:true};}if(a.type!=null&&!KN[a.type])throw new Error('type 要是 v、h、q、r 或 off');const b=curBoard(),o={};if(a.type)o.k=a.type;if(a.n!=null)o.n=+a.n;if(a.mirror!=null)o.m=!!a.mirror;if(a.x!=null)o.x=b.x+b.w*(+a.x)/100;if(a.y!=null)o.y=b.y+b.h*(+a.y)/100;if(!cur()||Object.keys(o).length)set(o);if(a.selected)addSel();return{nocommit:true,...o};});
  return{set,off,open,addSel,cur,mats,xf,same,bar};
})();
