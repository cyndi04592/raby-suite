'use strict';
const $=s=>document.querySelector(s),NS='http://www.w3.org/2000/svg';
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const sv=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const R=v=>Math.round(v*100)/100;
const rad=d=>d*Math.PI/180;
const rotP=(x,y,cx,cy,a)=>{const c=Math.cos(a),s=Math.sin(a);x-=cx;y-=cy;return[cx+x*c-y*s,cy+x*s+y*c];};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2200);}

/* ---------- 狀態 ---------- */
const S={doc:{w:1080,h:1080,bg:'#ffffff',bgOn:true},objs:[],sel:[],tool:'select',zoom:1,panX:0,panY:0,
  style:{fill:'#2fc98b',stroke:'#1b1c20',sw:2},sides:5,star:false,grid:false,snap:false,gs:20,edit:null,node:null,pen:null};
var aiLe={on:()=>false,P:o=>o,grp:()=>false,can:()=>false};/* v507 形狀效果，真的內容在後面 */
let uid=1,hist=[],hi=-1,clip=[],spaceDown=false,mouse={x:0,y:0},drag=null,marq=null,guides=[];
const SH0=()=>({on:false,dx:0,dy:6,blur:8,c:'#000000',a:.4});
const svg=$('#svg'),world=$('#world'),content=$('#content'),overlay=$('#overlay'),defs=$('#defs');
const els=new Map(),tboxes=new Map(),wraps=new Map();
const FONTS=[['黑體','"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'],['明體','"Noto Serif TC","PMingLiU","Songti TC",serif'],['標楷體','"DFKai-SB","BiauKai","Kaiti TC",serif'],['Arial','Arial,sans-serif'],['Arial Black','"Arial Black",sans-serif'],['Impact','Impact,sans-serif'],['Georgia','Georgia,serif'],['Courier New','"Courier New",monospace']];
const UNITS=[['px','像素 px'],['mm','公釐 mm'],['cm','公分 cm'],['in','英吋 in'],['pt','點 pt']];
const PRESETS=[['Logo 正方 1000×1000',1000,1000],['IG 貼文 1080×1080',1080,1080],['限動 1080×1920',1080,1920],['FB 廣告 1200×628',1200,628],['名片（9×5.4 公分）',1063,638,300],['名片（9×5.5 公分）',1063,650,300],['DM A5（14.8×21 公分）',1748,2480,300],['A4 直式（21×29.7 公分）',2480,3508,300],['A4 橫式',3508,2480,300],['A3 直式（29.7×42 公分）',3508,4961,300],['官網橫幅 1920×800',1920,800]];
const ICON={"text": "<path d=\"M5 5.5V4h10v1.5M10 4v12M7.5 16h5\"/>", "rect": "<rect x=\"3.5\" y=\"5\" width=\"13\" height=\"10\" rx=\"1\"/>", "ellipse": "<ellipse cx=\"10\" cy=\"10\" rx=\"6.5\" ry=\"5.5\"/>", "pick": "<path d=\"M11 6l3 3M12.8 4.2a1.9 1.9 0 013 3L13.5 9.5l-3-3zM10.5 7.5L4.5 13.5 4 16l2.5-.5 6-6\"/>", "hand": "<path d=\"M6.5 10.5V5.2a1.1 1.1 0 012.2 0V9.5 4.2a1.1 1.1 0 012.2 0V9.5 5a1.1 1.1 0 012.2 0v5-2.3a1.1 1.1 0 012.2 0V13a5 5 0 01-5 5h-.8c-1.8 0-2.9-.8-3.8-2.2L3.3 12.3a1.05 1.05 0 011.7-1.2l1.5 1.9\"/>", "select": "<path d=\"M4.5 3l11 7.2-4.7.9 2.7 5.2-1.9 1-2.7-5.2-3.4 3.2z\" fill=\"currentColor\" stroke=\"none\"/>", "direct": "<path d=\"M4.5 3l11 7.2-4.7.9 2.7 5.2-1.9 1-2.7-5.2-3.4 3.2z\"/>", "pen": "<path d=\"M10 2.5l4.5 8.5-1.8 4.5H7.3L5.5 11zM10 2.5V10M7 17.5h6\"/><circle cx=\"10\" cy=\"11.2\" r=\"1.2\"/>", "pencil": "<path d=\"M3.5 16.5l1-4.2L13.3 3.5a1.4 1.4 0 012 0l1.2 1.2a1.4 1.4 0 010 2L7.7 15.5zM12 4.8l3.2 3.2M4.5 12.3l3.2 3.2\"/>", "line": "<path d=\"M4 16L16 4\"/><circle cx=\"4\" cy=\"16\" r=\"1.3\" fill=\"currentColor\"/><circle cx=\"16\" cy=\"4\" r=\"1.3\" fill=\"currentColor\"/>", "poly": "<path d=\"M10 2.8l6.8 5-2.6 8H5.8l-2.6-8z\"/>"};
const LABEL={select:'選取',direct:'錨點',pen:'鋼筆',pencil:'鉛筆',rect:'矩形',ellipse:'橢圓',line:'線段',poly:'多邊形',text:'文字',pick:'吸色',hand:'平移'};
const TOOLS=[['select','選','選取 (V)'],['direct','點','直接選取，編輯錨點 (A)'],['pen','鋼','鋼筆 (P)'],['pencil','鉛','鉛筆 (N)'],['rect','矩','矩形 (M)'],['ellipse','圓','橢圓 (L)'],['line','線','線段 (\\)'],['poly','多','多邊形／星形'],['text','字','文字 (T)'],['pick','吸','滴管 (I)'],['hand','手','手形 (H)']];
const HINTS={select:'點選物件；拖曳空白處框選；Shift 加選',direct:'點路徑顯示錨點，拖曳錨點或把手；雙擊線段加錨點',pen:'點＝尖角，拖＝曲線（拖曳中 Alt 折角、空白鍵移位、Shift 對齊）；點回起點封閉，Enter 結束；按住 Ctrl 可拖錨點',pencil:'按住拖曳自由畫線，放開後自動平滑',rect:'拖曳畫矩形，Shift 正方形',ellipse:'拖曳畫橢圓，Shift 正圓',line:'拖曳畫線，Shift 鎖定 45°',poly:'從中心往外拖曳；上方可改邊數或切換星形',text:'點畫面新增文字，右側改內容',pick:'點物件吸取填色與外框，套到目前選取的物件',hand:'拖曳平移畫面'};

/* v57：用編號找物件改成查表（以前每次從頭找，5000 個物件全選拖曳時每格要找 2500 萬次）；表過期就重建 */
let idIx=new Map(),idArr=null;
const byId=id=>{let i=idIx.get(id);if(idArr===S.objs&&i!=null&&S.objs[i]&&S.objs[i].id===id)return S.objs[i];idIx=new Map();idArr=S.objs;S.objs.forEach((o,j)=>idIx.set(o.id,j));i=idIx.get(id);return i!=null?S.objs[i]:undefined;};
const layerOf=o=>(S.doc.layers||[]).find(l=>l.id===o.L)||{vis:true,lock:false};
const V=o=>o.visible&&(o.L==null||!S.doc.layers||lvis(layerOf(o))),Lk=o=>o.locked||(!!S.doc.layers&&llock(layerOf(o)));
const selObjs=()=>S.objs.filter(o=>S.sel.includes(o.id));
const cloneNode=n=>({...n});
const clone=o=>({...o,fill:{...o.fill,st:o.fill&&o.fill.st?o.fill.st.map(q=>[...q]):undefined},stroke:{...o.stroke},sh:o.sh?{...o.sh}:SH0(),fx:o.fx?{...o.fx}:undefined,blend:o.blend||'normal',subs:o.subs?o.subs.map(s=>({closed:s.closed,nodes:s.nodes.map(cloneNode)})):undefined});
const{simplify,simplifyClosed,polyArea,traceSoft,softSubs,fitNodes}=rabyTrace;/* shared/trace.js */
const N=(x,y)=>({x,y,ix:x,iy:y,ox:x,oy:y,t:'c'});
const mapNode=(n,f)=>{const[a,b]=f(n.x,n.y),[c,d]=f(n.ix,n.iy),[e,g]=f(n.ox,n.oy),q={x:a,y:b,ix:c,iy:d,ox:e,oy:g,t:n.t};if(n.r>0){/* 即時圓角：半徑跟著那個地方的縮放比例 */const u=f(n.x+1,n.y),v=f(n.x,n.y+1);q.r=n.r*Math.sqrt(Math.abs((u[0]-a)*(v[1]-b)-(u[1]-b)*(v[0]-a)));if(n.rt)q.rt=n.rt;}return q;};
function mapSubs(o,src,f){o.subs=src.subs.map(s=>({closed:s.closed,nodes:s.nodes.map(n=>mapNode(n,f))}));}
/* v589 自動取名：同一種從 1 開始往上數（以前用內部編號，新檔第一個圓會叫「橢圓 35」） */
let _anC=null;
function autoName(b){const L=S.objs,k=b+' ';if(L.length>400&&_anC&&_anC.b===b&&_anC.d===S.doc.w)return k+(++_anC.n);let n=0;for(const o of L){if(!o.name||!o.name.startsWith(k))continue;const v=+o.name.slice(k.length);if(v>n&&v%1===0)n=v;}_anC={b,n:n+1,d:S.doc.w};return k+(n+1);}
function newObj(type,o){const NAMES={rect:'矩形',ellipse:'橢圓',path:'路徑',text:'文字',image:'圖片'};const id=uid++;
  return Object.assign({id,name:autoName(NAMES[type]),type,L:S.curL,rot:0,opacity:1,visible:true,locked:false,
    fill:{t:S.hand&&S.style.noFill&&S.style.sw>0&&type!=='text'?'none':'solid',c:S.style.fill,c2:'#ffffff',a:0},stroke:{on:S.style.sw>0,c:S.style.stroke,w:S.style.sw||(docPpi()>=150?docPpi()/72:1),dash:'',cap:'round',join:'round'}},o);}

/* ---------- 歷史 ---------- */
const docCopy=()=>({...S.doc,layers:(S.doc.layers||[]).map(l=>({...l})),boards:(S.doc.boards||[]).map(b=>({...b}))});
/* 步驟記錄（v41）：自動猜步驟名稱；沒改到東西的 commit 不另外記一步 */
const OKEYS=[[o=>o.text,'改字'],[o=>o.abr?JSON.stringify(o.abr):'','筆刷'],[o=>o.le?JSON.stringify(o.le):'','形狀效果'],[o=>o.visible,'顯示／隱藏'],[o=>o.locked,'鎖定'],[o=>o.name,'改名'],[o=>[o.fill,o.stroke],'改顏色'],[o=>[o.opacity,o.blend,o.sh,o.fx&&Object.keys(o.fx).length?o.fx:null],'改效果'],[o=>o.L,'換圖層'],[o=>o.g,'群組'],[o=>[o.clipBy,o.isMask],'遮色片'],[o=>o.ap||null,'改外觀'],[o=>[o.bw||0,o.bh||0],'改文字框'],[o=>[!!o.vt,!!o.tcy],'直排'],[o=>o.ot?JSON.stringify(o.ot):'','字型特殊字形'],
  [o=>{const c={...o};['fill','stroke','fx','sh','name','text','visible','locked','L','g','ap','bw'].forEach(k=>delete c[k]);return JSON.stringify(c);},'移動／變形']];
function histLabel(a,b){const d=JSON.stringify(a.doc)!==JSON.stringify(b.doc);const t=window.rabyHist?rabyHist.diff(a.objs,b.objs,o=>o.id,o=>o.name,OKEYS):'編輯';return t||(d?'改畫板／圖層':null);}
function commit(){if(S.aiHold){render();return;}/* AI 做一整段只算一個復原步驟（v461） */normLayers();const snap={doc:docCopy(),sel:[...S.sel],objs:S.objs.map(clone)},prev=hist[hi];let lab=prev?histLabel(prev,snap):'開始';if(lab&&S._lbl)lab=S._lbl;S._lbl=null;
  if(prev&&!lab)prev.sel=[...S.sel];else{snap.label=lab;hist=hist.slice(0,hi+1);hist.push(snap);if(hist.length>80)hist.shift();hi=hist.length-1;}
  render();buildLayers();buildProps();if(window.rabyHist)rabyHist.refresh();}
window.RABY_HIST={list:()=>hist,cur:()=>hi,go:i=>restore(i),max:80};
function restore(i){const h=hist[i];if(!h)return;hi=i;S.doc={...h.doc,layers:(h.doc.layers||[]).map(l=>({...l})),boards:(h.doc.boards||[]).map(b=>({...b}))};S.objs=h.objs.map(clone);S.sel=[...h.sel];S.pen=null;S.node=null;if(S.edit&&!byId(S.edit))S.edit=null;render();buildLayers();buildProps();if(window.rabyHist)rabyHist.refresh();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};

/* ---------- 幾何 ---------- */
function subD(s){const n=s.nodes;if(!n.length)return'';let d=`M${R(n[0].x)} ${R(n[0].y)}`;
  const seg=(a,b)=>(a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y)?`L${R(b.x)} ${R(b.y)}`:`C${R(a.ox)} ${R(a.oy)} ${R(b.ix)} ${R(b.iy)} ${R(b.x)} ${R(b.y)}`;
  for(let i=1;i<n.length;i++)d+=seg(n[i-1],n[i]);if(s.closed&&n.length>1)d+=seg(n[n.length-1],n[0])+'Z';return d;}
const pathD=o=>o.subs.map(s=>subD(lcSub(s))).join('');
/* 即時圓角（v503）：錨點上的 r（半徑）、rt（沒有＝圓、i＝往內凹、c＝斜切）。資料留著原本的尖角，畫、量、運算時才用 lcSub() 換成有圓角的樣子；bakeLC()＝真的變成一般錨點。 */
const lcSharp=n=>Math.abs(n.ix-n.x)<1e-6&&Math.abs(n.iy-n.y)<1e-6&&Math.abs(n.ox-n.x)<1e-6&&Math.abs(n.oy-n.y)<1e-6;
function lcCorner(nodes,i,closed){const n=nodes.length,cur=nodes[i];if(!closed&&(i===0||i===n-1)||n<(closed?3:3)||!lcSharp(cur))return null;const pv=nodes[(i-1+n)%n],nx=nodes[(i+1)%n],far=(a,b,c,d)=>Math.abs(a-c)>1e-6||Math.abs(b-d)>1e-6,p=far(pv.ox,pv.oy,pv.x,pv.y)?[pv.ox,pv.oy]:[pv.x,pv.y],q=far(nx.ix,nx.iy,nx.x,nx.y)?[nx.ix,nx.iy]:[nx.x,nx.y];
  const l1=Math.hypot(cur.x-p[0],cur.y-p[1]),l2=Math.hypot(q[0]-cur.x,q[1]-cur.y);if(l1<1e-6||l2<1e-6)return null;const a=[(p[0]-cur.x)/l1,(p[1]-cur.y)/l1],b=[(q[0]-cur.x)/l2,(q[1]-cur.y)/l2],th=Math.acos(clamp(a[0]*b[0]+a[1]*b[1],-1,1));if(th<.02||th>Math.PI-.02)return null;
  return{a,b,th,max:Math.min(Math.hypot(cur.x-pv.x,cur.y-pv.y),Math.hypot(nx.x-cur.x,nx.y-cur.y))*.5};}
function lcSub(s){const N0=s.nodes;let has=false;for(const n of N0)if(n.r>0){has=true;break;}if(!has)return s;const out=[];N0.forEach((n,i)=>{const c=n.r>0?lcCorner(N0,i,s.closed):null;if(!c){out.push(n);return;}
    let t=n.r/Math.tan(c.th/2),r=n.r;if(t>c.max){t=c.max;r=t*Math.tan(c.th/2);}const P=N(n.x+c.a[0]*t,n.y+c.a[1]*t),Q=N(n.x+c.b[0]*t,n.y+c.b[1]*t);
    if(n.rt==='i'){/* 往內凹：以轉角為圓心、半徑 t 的弧 */const h=4/3*Math.tan(c.th/4)*t,m=[c.a[1],-c.a[0]],sg=m[0]*c.b[0]+m[1]*c.b[1]>0?1:-1,k=[c.b[1],-c.b[0]],s2=k[0]*c.a[0]+k[1]*c.a[1]>0?1:-1;P.ox=P.x+m[0]*sg*h;P.oy=P.y+m[1]*sg*h;Q.ix=Q.x+k[0]*s2*h;Q.iy=Q.y+k[1]*s2*h;}
    else if(n.rt!=='c'){const h=4/3*Math.tan((Math.PI-c.th)/4)*r;P.ox=P.x-c.a[0]*h;P.oy=P.y-c.a[1]*h;Q.ix=Q.x-c.b[0]*h;Q.iy=Q.y-c.b[1]*h;}
    out.push(P,Q);});return{closed:s.closed,nodes:out};}
const hasLC=o=>!!(o&&o.type==='path'&&o.subs&&o.subs.some(s=>s.nodes.some(n=>n.r>0)));
const bakeLC=o=>hasLC(o)?{...o,subs:o.subs.map(s=>{const q=lcSub(s);return{closed:q.closed,nodes:q.nodes.map(n=>{const{r,rt,...z}=n;return z;})};})}:o;
const bez=(a,b,t)=>{const m=1-t;return[m*m*m*a.x+3*m*m*t*a.ox+3*m*t*t*b.ix+t*t*t*b.x,m*m*m*a.y+3*m*m*t*a.oy+3*m*t*t*b.iy+t*t*t*b.y];};
function segs(s){const r=[],n=s.nodes;for(let i=0;i<n.length-1;i++)r.push([i,i+1]);if(s.closed&&n.length>1)r.push([n.length-1,0]);return r;}
function samplePath(o,k=16){const pts=[];o.subs.forEach((s,si)=>{s=lcSub(s);if(s.nodes.length===1)pts.push({x:s.nodes[0].x,y:s.nodes[0].y,si,a:0,t:0});segs(s).forEach(([a,b])=>{for(let i=0;i<=k;i++){const[x,y]=bez(s.nodes[a],s.nodes[b],i/k);pts.push({x,y,si,a,b,t:i/k});}});});return pts;}
function pathBox(o){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of samplePath(o)){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}if(x0>x1)return{x:0,y:0,width:0,height:0};return{x:x0,y:y0,width:x1-x0,height:y1-y0};}
/* v589 沿路徑的文字：瀏覽器的 getBBox 會多算出一大截空的（字有離線距離時），改成一個字一個字量 */
function txtBB(o,e){if(!tpOf(o))return e.getBBox();const t=e.localName==='text'?e:e.querySelector('text');try{const fs=parseFloat(getComputedStyle(t).fontSize)||o.size,n=t.getNumberOfChars();let x0=1/0,y0=1/0,x1=-1/0,y1=-1/0;
  for(let i=0;i<n;i++){const p=t.getStartPositionOfChar(i),q=t.getEndPositionOfChar(i),r=t.getRotationOfChar(i)*Math.PI/180,ux=Math.sin(r),uy=-Math.cos(r);if(p.x===0&&p.y===0&&q.x===0&&q.y===0)continue;
    for(const c of[p,q])for(const k of[.88,-.2]){const x=c.x+ux*fs*k,y=c.y+uy*fs*k;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}}
  if(x1>x0)return{x:x0,y:y0,width:x1-x0,height:y1-y0};}catch(er){}return e.getBBox();}
function boxOf(o){
  if(o.type==='rect'||o.type==='image')return{cx:o.x+o.w/2,cy:o.y+o.h/2,w:o.w,h:o.h,rot:o.rot};
  if(o.type==='ellipse')return{cx:o.cx,cy:o.cy,w:o.rx*2,h:o.ry*2,rot:o.rot};
  const b=o.type==='path'?pathBox(o):(tboxes.get(o.id)||{x:o.x,y:o.y-o.size,width:o.size*2,height:o.size*1.2});
  return{cx:b.x+b.width/2,cy:b.y+b.height/2,w:b.width,h:b.height,rot:o.type==='text'?o.rot:0};}
function corners(b){const a=rad(b.rot);return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([hx,hy])=>rotP(b.cx+hx*b.w/2,b.cy+hy*b.h/2,b.cx,b.cy,a));}
/* v38：物件縮圖（把畫面上那個物件複製一份縮小），一眼看出哪個是哪個 */
function objThumb(o){const e=els.get(o.id);if(!e||o.isMask||o.type==='text')return null;let b;try{if(o.type!=='text'&&!(o.type==='path'&&o.rot)){const a=aabb([o]);b={x:a.x,y:a.y,width:a.w,height:a.h};}else b=e.getBBox();}catch(er){return null;}if(!b||!(b.width>0||b.height>0))return null;
  const pad=Math.max(b.width,b.height)*.08+1,t=document.createElementNS('http://www.w3.org/2000/svg','svg');t.setAttribute('viewBox',`${b.x-pad} ${b.y-pad} ${b.width+pad*2} ${b.height+pad*2}`);t.setAttribute('class','lthumb');
  t.style.cssText='width:34px;height:26px;flex:none;border-radius:4px;background:repeating-conic-gradient(#3a3a40 0 25%,#2a2a2e 0 50%) 0 0/8px 8px';const c=e.cloneNode(true);c.removeAttribute('id');c.style.display='';c.setAttribute('pointer-events','none');t.append(c);return t;}
function aabb(list){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;/* 被剪裁的東西只算露出來的範圍（v573） */if(list.length>1&&list.some(o=>o.isMask)){const M=new Set(list.filter(o=>o.isMask).map(o=>o.id));list=list.filter(o=>!M.has(o.clipBy));}for(const o of list)for(const[x,y]of corners(boxOf(o))){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return{x:x0,y:y0,w:x1-x0,h:y1-y0};}
function translate(o,src,dx,dy){if(o.type==='ellipse'){o.cx=src.cx+dx;o.cy=src.cy+dy;}else if(o.type==='path')mapSubs(o,src,(x,y)=>[x+dx,y+dy]);else{o.x=src.x+dx;o.y=src.y+dy;}}
function scaleAbout(o,src,b0,px,py,s){const cx=px+(b0.cx-px)*s,cy=py+(b0.cy-py)*s;
  if(o.type==='rect'||o.type==='image'){o.w=src.w*s;o.h=src.h*s;o.x=cx-o.w/2;o.y=cy-o.h/2;if(o.type==='rect')o.r=src.r*s;}
  else if(o.type==='ellipse'){o.cx=cx;o.cy=cy;o.rx=src.rx*s;o.ry=src.ry*s;}
  else if(o.type==='path')mapSubs(o,src,(x,y)=>[px+(x-px)*s,py+(y-py)*s]);
  else{o.size=src.size*s;if(src.bw>0)o.bw=src.bw*s;if(src.bh>0)o.bh=src.bh*s;/* 段落框一起放大，不然會重新換行 */o.x=cx+(src.x-b0.cx)*s;o.y=cy+(src.y-b0.cy)*s;}}
function rotateAbout(o,src,b0,px,py,deg){const a=rad(deg);
  if(o.type==='path'){mapSubs(o,src,(x,y)=>rotP(x,y,px,py,a));return;}
  const[cx,cy]=rotP(b0.cx,b0.cy,px,py,a),dx=cx-b0.cx,dy=cy-b0.cy;
  if(o.type==='ellipse'){o.cx=src.cx+dx;o.cy=src.cy+dy;}else{o.x=src.x+dx;o.y=src.y+dy;}o.rot=src.rot+deg;}
/* 外框粗細、位移填色跟著一起放大縮小（檢視選單可以關），不然商標縮小後線條會變得很粗 */
function scaleLook(o,src,s){if(S.keepStroke||!(s>0)||Math.abs(s-1)<1e-6||!isFinite(s))return;if(src.stroke)o.stroke={...src.stroke,w:src.stroke.w*s};if(src.ap)o.ap=src.ap.map(q=>({...q,...(q.w!=null?{w:q.w*s}:{}),...(q.dx!=null?{dx:q.dx*s,dy:q.dy*s}:{})}));if(src.wp)o.wp=src.wp.map(q=>[q[0],q[1]*s,...q.slice(2)]);/* v614 陰影、光暈、模糊也跟著一起放大縮小 */if(src.sh&&src.sh.on)o.sh={...src.sh,blur:src.sh.blur*s,dx:src.sh.dx*s,dy:src.sh.dy*s};if(src.fx&&hasFx(src)){const f=o.fx={...src.fx};for(const k of['blur','gr','isb','isx','isy','igr','fe','gns'])if(typeof f[k]==='number')f[k]*=s;}}
/* 好幾個（或群組）一起拉：角落兩邊一起變，按住 Shift 鎖比例；四邊的點只拉寬或拉高；Alt 以中間為準 */
function mscale(d,p,e){const b=d.bb,{hx,hy}=d,c=e.altKey,ax=c||!hx?b.x+b.w/2:hx>0?b.x:b.x+b.w,ay=c||!hy?b.y+b.h/2:hy>0?b.y:b.y+b.h,W=(c?b.w/2:b.w)||1,H=(c?b.h/2:b.h)||1;let sx=hx?Math.max(.005,(p.x-ax)*hx/W):1,sy=hy?Math.max(.005,(p.y-ay)*hy/H):1;
  const only=d.orig.every(o=>o.type==='text'||o.type==='image');if(e.shiftKey||hx&&hy&&only){const m=hx&&hy?Math.max(sx,sy):hx?sx:sy;sx=sy=m;}
  const g=Math.sqrt(sx*sy);d.orig.forEach((src,i)=>{const o=byId(src.id);if(!o)return;const k=S.objs.indexOf(o),b0=d.boxes[i];if(Math.abs(sx-sy)<1e-9){const n=clone(src);n.id=src.id;scaleAbout(n,src,b0,ax,ay,sx);scaleLook(n,src,sx);S.objs[k]=n;return;}
    let q=src,qb=b0;if(src.rot&&(src.type==='rect'||src.type==='ellipse')){q=toPath(clone(src));q.id=src.id;qb=boxOf(q);}
    const n=clone(q);n.id=src.id;const cx=ax+(qb.cx-ax)*sx,cy=ay+(qb.cy-ay)*sy;
    if(q.type==='text'){n.x=q.x+cx-qb.cx;n.y=q.y+cy-qb.cy;if(hx&&hy){scaleAbout(n,q,qb,qb.cx,qb.cy,g);n.x+=cx-qb.cx;n.y+=cy-qb.cy;}}else if(q.type==='image'&&q.rot)setBox(n,q,qb,{cx,cy,w:qb.w*g,h:qb.h*g});else setBox(n,q,qb,{cx,cy,w:qb.w*sx,h:qb.h*sy});scaleLook(n,q,g);S.objs[k]=n;});
  d.tf={sx:sx*100,sy:sy*100,p:{x:ax,y:ay}};d.moved=true;render();refreshProps();}
function setBox(o,src,b0,nb){
  if(o.type==='rect'||o.type==='image'){o.w=nb.w;o.h=nb.h;o.x=nb.cx-nb.w/2;o.y=nb.cy-nb.h/2;}
  else if(o.type==='ellipse'){o.cx=nb.cx;o.cy=nb.cy;o.rx=nb.w/2;o.ry=nb.h/2;}
  else if(o.type==='path'){const sx=b0.w>1e-6?nb.w/b0.w:1,sy=b0.h>1e-6?nb.h/b0.h:1;mapSubs(o,src,(x,y)=>[nb.cx+(x-b0.cx)*sx,nb.cy+(y-b0.cy)*sy]);}
  else{const s=b0.h>1e-6?nb.h/b0.h:1;o.size=src.size*s;o.x=nb.cx+(src.x-b0.cx)*s;o.y=nb.cy+(src.y-b0.cy)*s;}}
function toPath(o){if(o.type!=='rect'&&o.type!=='ellipse')return bakeLC(o);const K=.5522847,a=rad(o.rot);let nodes;
  if(o.type==='ellipse'){const{cx,cy,rx,ry}=o;nodes=[{x:cx,y:cy-ry,ix:cx-rx*K,iy:cy-ry,ox:cx+rx*K,oy:cy-ry},{x:cx+rx,y:cy,ix:cx+rx,iy:cy-ry*K,ox:cx+rx,oy:cy+ry*K},{x:cx,y:cy+ry,ix:cx+rx*K,iy:cy+ry,ox:cx-rx*K,oy:cy+ry},{x:cx-rx,y:cy,ix:cx-rx,iy:cy+ry*K,ox:cx-rx,oy:cy-ry*K}].map(n=>({...n,t:'s'}));}
  else{const{x,y,w,h}=o,r=clamp(o.r||0,0,Math.min(w,h)/2);
    if(r<.01)nodes=[N(x,y),N(x+w,y),N(x+w,y+h),N(x,y+h)];
    else{const k=r*(1-K);nodes=[[x+r,y,x+k,y,0],[x+w-r,y,0,x+w-k,y],[x+w,y+r,x+w,y+k,0],[x+w,y+h-r,0,x+w,y+h-k],[x+w-r,y+h,x+w-k,y+h,0],[x+r,y+h,0,x+k,y+h],[x,y+h-r,x,y+h-k,0],[x,y+r,0,x,y+k]]
      .map(q=>{const n=N(q[0],q[1]);if(q[4]===0){n.ix=q[2];n.iy=q[3];}else{n.ox=q[3];n.oy=q[4];}return n;});}}
  const b=boxOf(o),p={...o,type:'path',rot:0,subs:[{closed:true,nodes}]};delete p.w;delete p.h;delete p.r;delete p.rx;delete p.ry;delete p.cx;delete p.cy;
  if(o.rot)mapSubs(p,p,(px,py)=>rotP(px,py,b.cx,b.cy,a));return p;}

/* ---------- 繪製 ---------- */
function paint(o){if(o.type==='image')return{opacity:o.opacity};
  const a={fill:o.fill.t==='none'?'none':o.fill.t==='solid'?o.fill.c:`url(#g${o.id})`,stroke:o.stroke.on?(o.stroke.t==='lin'||o.stroke.t==='rad'?`url(#gs${o.id})`:o.stroke.c):'none'};
  if(o.stroke.on){a['stroke-width']=R(o.stroke.w);a['stroke-linecap']=o.stroke.cap;a['stroke-linejoin']=o.stroke.join;if(o.stroke.dash){a['stroke-dasharray']=o.stroke.dash.split(',').map(v=>+(v*o.stroke.w).toFixed(3)).join(' ');if(o.stroke.doff)a['stroke-dashoffset']=R(o.stroke.doff*o.stroke.w);}if(o.stroke.ml)a['stroke-miterlimit']=o.stroke.ml;}
  if(o.opacity<1)a.opacity=o.opacity;return a;}
function spec(o){const a=paint(o),b=boxOf(o),tr=o.rot?`rotate(${R(o.rot)} ${R(b.cx)} ${R(b.cy)})`:null;
  if(o.type==='rect')Object.assign(a,{x:R(o.x),y:R(o.y),width:R(o.w),height:R(o.h),rx:R(clamp(o.r||0,0,Math.min(o.w,o.h)/2))});
  else if(o.type==='ellipse')Object.assign(a,{cx:R(o.cx),cy:R(o.cy),rx:R(o.rx),ry:R(o.ry)});
  else if(o.type==='path'){a.d=pathD(o);if(o.subs.length>1||o.rule)a['fill-rule']=o.rule||'evenodd';}
  else if(o.type==='image')Object.assign(a,{x:R(o.x),y:R(o.y),width:R(o.w),height:R(o.h),preserveAspectRatio:'none'});
  else{Object.assign(a,{x:R(o.x),y:R(o.y),'font-family':o.font,'font-size':R(o.size),'font-weight':o.weight,'text-anchor':o.anchor,'paint-order':o.stroke.top?'normal':'stroke','xml:space':'preserve'});
    if(o.ls)a['letter-spacing']=R(o.size*o.ls/1000);if(tpOf(o)){delete a.x;delete a.y;}if(o.italic)a['font-style']='italic';if(o.ul)a['text-decoration']='underline';}
  if(hasWp(o)){a.stroke='none';['stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray'].forEach(k=>delete a[k]);}
  if(o.blend&&o.blend!=='normal')a.style='mix-blend-mode:'+o.blend;if(hasFx(o))a.filter=`url(#s${o.id})`;
  if(tr)a.transform=tr;return{tag:o.type,a};}
function gradDefs(){const st=o=>o.fill.st&&o.fill.st.length>1?o.fill.st.map(q=>`<stop offset="${R(q[0])}" stop-color="${q[1]}"${q[2]!=null&&q[2]<1?` stop-opacity="${R(q[2])}"`:''}/>`).join(''):`<stop offset="0" stop-color="${o.fill.c}"/><stop offset="1" stop-color="${o.fill.c2}"/>`;
  return S.objs.filter(o=>V(o)).map(o=>(o.type!=='image'&&o.fill.t==='lin'?`<linearGradient id="g${o.id}" gradientTransform="rotate(${R(o.fill.a)} .5 .5)">${st(o)}</linearGradient>`:o.type!=='image'&&o.fill.t==='rad'?`<radialGradient id="g${o.id}">${st(o)}</radialGradient>`:'')+
    (o.type!=='image'&&o.stroke&&o.stroke.on&&(o.stroke.t==='lin'||o.stroke.t==='rad')?(sgOk(o)?sgDef(o):o.stroke.t==='lin'?`<linearGradient id="gs${o.id}" gradientTransform="rotate(${R(o.stroke.a||0)} .5 .5)"><stop offset="0" stop-color="${o.stroke.c}"/><stop offset="1" stop-color="${o.stroke.c2||'#ffffff'}"/></linearGradient>`:`<radialGradient id="gs${o.id}"><stop offset="0" stop-color="${o.stroke.c}"/><stop offset="1" stop-color="${o.stroke.c2||'#ffffff'}"/></radialGradient>`):'')+(hasFx(o)?fxFilter(o):'')+(o.isMask&&o.type!=='text'&&(o.type!=='image'||o.om)?clipDef(o):'')).join('')+tpDefs();}
/* v597 線條漸層的完整資料（匯入的檔案才有）：stroke.st 色標、stroke.gl 位置。介面改了顏色、角度、種類就對不上，自動改用介面上的 */
function sgOk(o){const k=o.stroke,g=k.gl,t=k.st;return !!(g&&t&&t.length>1&&g.k===k.t&&(k.t==='rad'||g.a===(k.a||0))&&t[0][1]===k.c&&t[t.length-1][1]===(k.c2||'#ffffff'));}
function glAttr(t,g,b){const x1=b.x+g.x1*b.w,y1=b.y+g.y1*b.h,x2=b.x+g.x2*b.w,y2=b.y+g.y2*b.h;if(t==='lin')return`gradientUnits="userSpaceOnUse" x1="${R(x1)}" y1="${R(y1)}" x2="${R(x2)}" y2="${R(y2)}"`;const an=Math.atan2(y2-y1,x2-x1)*180/Math.PI,f=g.fx!=null&&window.rabyVecIn?rabyVecIn.focal([x1,y1],[b.x+g.fx*b.w,b.y+g.fy*b.h],an,g.ra):null;return`gradientUnits="userSpaceOnUse" cx="${R(x1)}" cy="${R(y1)}" r="${R(Math.max(.05,Math.hypot(x2-x1,y2-y1)))}"`+(f?` fx="${R(f[0])}" fy="${R(f[1])}"`:'')+(g.ra?` gradientTransform="translate(${R(x1)} ${R(y1)}) rotate(${R(an)}) scale(1 ${g.ra}) rotate(${R(-an)}) translate(${R(-x1)} ${R(-y1)})"`:'');}
function sgDef(o){const b=boxOf(o),B={x:b.cx-b.w/2,y:b.cy-b.h/2,w:b.w||1,h:b.h||1},k=o.stroke.t==='lin'?'linear':'radial';return`<${k}Gradient id="gs${o.id}" ${glAttr(o.stroke.t,o.stroke.gl,B)}>${o.stroke.st.map(q=>`<stop offset="${R(q[0])}" stop-color="${q[1]}"${q[2]!=null&&q[2]<1?` stop-opacity="${R(q[2])}"`:''}/>`).join('')}</${k}Gradient>`;}
const fxOn=o=>o.fx&&(o.fx.blur>0||o.fx.gl||fxIn(o.fx));
/* v614：畫在物件裡面的效果：內陰影 is、內光暈 ig、羽化 fe、顆粒 gn（做法在 fxInner） */
function fxIn(f){return!!(f.is||f.ig||f.fe>0||f.gn>0);}
const hasFx=o=>(o.sh&&o.sh.on)||fxOn(o);
/* 效果（v31）：陰影、模糊、外光暈合成一個 filter */
/* 回傳 {p,g,a}：p＝濾鏡步驟、g＝做完的畫面、a＝它的形狀（給陰影、光暈用） */
function fxInner(f){let p='',g='SourceGraphic',a='SourceAlpha';const Q='color-interpolation-filters="sRGB"',cut='<feComponentTransfer in="SourceAlpha" result="iv"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>';
  if(f.gn>0){const k=R(f.gn/100*.8),z=clamp(+f.gns||1,.3,20);p+=`<feTurbulence type="fractalNoise" baseFrequency="${Math.round(7e4/z)/1e5}" numOctaves="2" seed="7" result="n0"/><feColorMatrix in="n0" ${Q} type="matrix" values="0 0 0 2.6 -.8 0 0 0 2.6 -.8 0 0 0 2.6 -.8 0 0 0 0 1" result="n1"/><feComposite ${Q} in="${g}" in2="n1" operator="arithmetic" k1="0" k2="1" k3="${k}" k4="${R(-k/2)}" result="n2"/><feComposite ${Q} in="n2" in2="SourceAlpha" operator="in" result="gn"/>`;g='gn';}
  if(f.is||f.ig)p+=cut;
  if(f.ig){const r=f.igr||12;p+=`<feMorphology in="iv" operator="dilate" radius="${R(r/4)}" result="i0"/><feGaussianBlur in="i0" stdDeviation="${R(r/2)}" result="i1"/><feFlood flood-color="${f.igc||'#ffffff'}" flood-opacity="${f.iga==null?.8:f.iga}"/><feComposite in2="i1" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="i2"/><feMerge ${Q} result="ig"><feMergeNode in="${g}"/><feMergeNode in="i2"/></feMerge>`;g='ig';}
  if(f.is){p+=`<feOffset in="iv" dx="${R(f.isx==null?3:f.isx)}" dy="${R(f.isy==null?3:f.isy)}" result="s0"/><feGaussianBlur in="s0" stdDeviation="${R((f.isb==null?8:f.isb)/2)}" result="s1"/><feFlood flood-color="${f.isc||'#000000'}" flood-opacity="${f.isa==null?.5:f.isa}"/><feComposite in2="s1" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="s2"/><feMerge ${Q} result="is"><feMergeNode in="${g}"/><feMergeNode in="s2"/></feMerge>`;g='is';}
  if(f.fe>0){p+=`<feGaussianBlur in="SourceAlpha" stdDeviation="${R(f.fe/2)}" result="f0"/><feComponentTransfer in="f0" result="f1"><feFuncA type="linear" slope="2" intercept="-1"/></feComponentTransfer><feComposite ${Q} in="${g}" in2="f1" operator="in" result="fe"/>`;g=a='fe';}
  return{p,g,a};}
function fxFilter(o){const f=o.fx||{},sh=o.sh&&o.sh.on;let p='',m='';const inn=fxIn(f)?fxInner(f):{p:'',g:'SourceGraphic',a:'SourceAlpha'},base=f.blur>0?'bl':inn.g;p=inn.p;
  if(f.blur>0)p+=`<feGaussianBlur in="${inn.g}" stdDeviation="${R(f.blur/2)}" result="bl"/>`;
  if(sh){p+=`<feGaussianBlur in="${f.blur>0?'bl':inn.a}" stdDeviation="${R(o.sh.blur/2)}" result="sb"/><feOffset in="sb" dx="${R(o.sh.dx)}" dy="${R(o.sh.dy)}" result="so"/><feFlood flood-color="${o.sh.c}" flood-opacity="${o.sh.a}"/><feComposite in2="so" operator="in" result="sh"/>`;m+='<feMergeNode in="sh"/>';}
  if(f.gl){p+=`<feMorphology in="${inn.a}" operator="dilate" radius="${R((f.gr||10)/4)}" result="gd"/><feGaussianBlur in="gd" stdDeviation="${R((f.gr||10)/2)}" result="gb"/><feFlood flood-color="${f.gc||'#ffd36b'}" flood-opacity="${f.ga==null?.8:f.ga}"/><feComposite in2="gb" operator="in" result="gl"/>`;m+='<feMergeNode in="gl"/>';}
  return`<filter id="s${o.id}" x="-60%" y="-60%" width="220%" height="220%">${p}<feMerge>${m}<feMergeNode in="${base}"/></feMerge></filter>`;}
/* 剪裁遮色片（v31）：isMask 的物件當形狀，clipBy 指向它的物件只顯示形狀裡面 */
function clipDef(o){const{tag,a}=spec(o);const keep={};['x','y','width','height','rx','cx','cy','ry','d','transform','fill-rule'].forEach(k=>{if(a[k]!=null)keep[k]=a[k];});return`<clipPath id="c${o.id}" clipPathUnits="userSpaceOnUse"><${tag} ${Object.keys(keep).map(k=>`${k}="${esc(keep[k])}"`).join(' ')}/></clipPath>`;}
const clipOf=o=>{if(!o.clipBy)return null;const m=byId(o.clipBy);return m&&m.isMask&&m.visible&&(m.type!=='image'||m.om)&&m.type!=='text'?m:null;};
var lastDefs=null,lastOrder=[],lastBoards=null;
/* v57：一次拖很多物件（150 個以上）時，拖曳中只在畫面上加位移，不重新產生每個形狀；放開時才真的重畫 */
function liteMove(d,dx,dy){if(d.lite===false)return false;
  if(!d.lite){const list=d.orig.map(q=>byId(q.id)).filter(Boolean);if(S.outline||list.some(o=>o.abr&&o.abr.live||aiLe.on(o)||clipOf(o)||o.isMask||hasWp(o)||(o.ap&&o.ap.length)||!els.get(o.id))){d.lite=false;return false;}
    d.lite=list.map(o=>{const e=els.get(o.id);return[e,e.getAttribute('transform')||''];});}
  const t=`translate(${dx} ${dy}) `;for(const[e,b]of d.lite)e.setAttribute('transform',t+b);return true;}
function render(only){
  /* v57：屬性一樣就不重設（重設會讓瀏覽器整張 SVG 重新繪製）；only＝只更新這些物件（拖曳中用） */
  const sa=(e,k,v)=>{v=String(v);if(e.getAttribute(k)!==v)e.setAttribute(k,v);};
  sa(world,'transform',`translate(${S.panX} ${S.panY}) scale(${S.zoom})`);
  const bd=$('#board');sa(bd,'width',S.doc.w);sa(bd,'height',S.doc.h);sa(bd,'fill',S.doc.bgOn?S.doc.bg:'#ffffff');sa(bd,'fill-opacity',S.doc.bgOn?1:.12);
  const be=$('#boardEdge');sa(be,'width',S.doc.w);sa(be,'height',S.doc.h);sa(be,'stroke-width',1/S.zoom);
  {const k=JSON.stringify([boardsAll().map(b=>[b.x,b.y,b.w,b.h,b.name,b.bg,b.bgOn]),S.zoom,S.curB,S.doc.w,S.doc.h]);if(k!==lastBoards){lastBoards=k;drawBoards();}}
  const gr=$('#gridRect');sa(gr,'width',S.doc.w);sa(gr,'height',S.doc.h);sa(gr,'display',S.grid?'':'none');
  const gp=$('#gridPat');sa(gp,'width',S.gs);sa(gp,'height',S.gs);sa(gp.firstElementChild,'d',`M${S.gs} 0H0V${S.gs}`);sa(gp.firstElementChild,'stroke-width',1/S.zoom);
  if(only&&!S.outline){for(const o of only){const e=els.get(o.id);if(!e||!o)continue;const{tag,a}=spec(o);if(e.tagName!==tag){return render();}
      for(const n of e.getAttributeNames())if(!(n in a)&&n!=='data-id'&&n!=='href'&&n!=='pointer-events'&&!(o.type==='text'&&n==='transform'))e.removeAttribute(n);for(const k in a)sa(e,k,a[k]);
      if(o.type==='text'||clipOf(o)||o.isMask||hasWp(o)||(o.ap&&o.ap.length)||aiLe.on(o)&&aiLe.grp(o))return render();if(o.abr&&o.abr.live||aiLe.on(o))syncAp(o,e);}
    drawOverlay();$('#sZoom').textContent=Math.round(S.zoom*100)+'%';return;}
  {const gd=gradDefs();if(gd!==lastDefs){defs.innerHTML=gd;lastDefs=gd;}}
  const live=new Set(),order=[],pendT=[];
  for(const o of S.objs){live.add(o.id);const{tag,a}=spec(o);let e=els.get(o.id);
    if(!e||e.tagName!==tag){if(e)e.remove();e=sv(tag,{'data-id':o.id});els.set(o.id,e);}
    for(const n of e.getAttributeNames())if(!(n in a)&&n!=='data-id'&&n!=='href'&&n!=='pointer-events')e.removeAttribute(n);
    for(const k in a)if(e.getAttribute(k)!==String(a[k]))e.setAttribute(k,a[k]);
    {const pe=Lk(o)?'none':o.type==='path'?'visiblePainted':'all';if(e.getAttribute('pointer-events')!==pe)e.setAttribute('pointer-events',pe);const dp=V(o)&&!o.isMask?'':'none';if(e.style.display!==dp)e.style.display=dp;}
    if(o.type==='image'&&e.getAttribute('href')!==o.href)e.setAttribute('href',o.href);
    if(o.type==='text'){const lines=tLines(o),tpp=tpOf(o),key=o.text+'|'+o.x+'|'+o.size+'|'+(o.lh||1.25)+'|'+(o.bw?[o.bw,o.font,o.weight,o.italic,o.ls].join(','):'')+'|'+(tpp?tpp.id+'@'+[o.po||0,o.tpf?1:0,o.tpb||0,o.anchor].join():'')+'|'+tParaKey(o);if(e._t!==key){e.textContent='';if(tpp){const q=tpAttr(o,tpp),t=sv('textPath',{href:'#tp'+o.id,startOffset:q.off+'%'}),n=sv('tspan',q.dy?{dy:R(q.dy)}:{});n.textContent=o.text.replace(/\n/g,' ');t.append(n);e.append(t);}else tSpanList(o).forEach(q=>{const t=sv('tspan',q.a);aiRich.fill(t,o,q);e.append(t);});e._t=key;}}
    /* v57：順序沒變就不重新排 DOM（以前每次每個元素都重新 append，5000 個物件拖一下就要整頁重排） */
    const cm=clipOf(o);if(cm){let w=wraps.get(o.id);if(!w){w=sv('g',{});wraps.set(o.id,w);}const cp_=`url(#c${cm.id})`,an_=cm.om?'mask':'clip-path';if(w.getAttribute(an_)!==cp_)w.setAttribute(an_,cp_);w.removeAttribute(cm.om?'clip-path':'mask');/* v482：混合模式要放在外層，不然被剪裁的東西跟下面混不到 */{const bm=o.blend&&o.blend!=='normal'?o.blend:'';if(w.style.mixBlendMode!==bm)w.style.mixBlendMode=bm;}if(e.parentNode!==w)w.append(e);order.push(w);}else{const w=wraps.get(o.id);if(w){w.remove();wraps.delete(o.id);}order.push(e);}
    if(!e.parentNode||e.parentNode===content||e.parentNode.parentNode===content)syncAp(o,e);
    const tk=o.type==='text'&&V(o)?[e._t,o.rot,a.x,a.y,a['font-size'],a['font-family'],a['font-weight'],a['letter-spacing'],a.style,tpOf(o)?tpGeom(o,tpOf(o)).d:''].join('|'):null;
    if(tk!=null&&!e.isConnected){e._bk=null;pendT.push([o,e,tk]);}
    else if(tk!=null&&(e._bk!==tk||!tboxes.has(o.id))){e._bk=tk;e.removeAttribute('transform');const b=txtBB(o,e);tboxes.set(o.id,{x:b.x,y:b.y,width:b.width,height:b.height});if(o.rot)e.setAttribute('transform',`rotate(${R(o.rot)} ${R(b.x+b.width/2)} ${R(b.y+b.height/2)})`);}
    else if(tk!=null&&o.rot){const b=tboxes.get(o.id),tf=`rotate(${R(o.rot)} ${R(b.x+b.width/2)} ${R(b.y+b.height/2)})`;if(e.getAttribute('transform')!==tf)e.setAttribute('transform',tf);}
  }
  {let same=order.length===lastOrder.length&&content.childElementCount>=order.length;if(same)for(let i=0;i<order.length;i++)if(order[i]!==lastOrder[i]||order[i].parentNode!==content){same=false;break;}
    if(!same){for(const n of order){content.append(n);}for(const o of S.objs){const e=els.get(o.id);if(e)syncAp(o,e);}}lastOrder=order;}
  /* v60：新加的文字（例如貼上）在放進畫面前量不到大小，放進去之後再量，不然選取框、對齊會跑到 (0,0) */
  for(const[o,e,tk]of pendT){if(!e.isConnected)continue;e._bk=tk;e.removeAttribute('transform');const b=txtBB(o,e);tboxes.set(o.id,{x:b.x,y:b.y,width:b.width,height:b.height});if(o.rot)e.setAttribute('transform',`rotate(${R(o.rot)} ${R(b.x+b.width/2)} ${R(b.y+b.height/2)})`);}
  for(const o of S.objs)if(o.type==='text'&&aiLe.on(o)){const e=els.get(o.id);if(e&&e.isConnected)syncAp(o,e);}/* v507：文字量好大小之後才算得準 */
  for(const[id,e]of els)if(!live.has(id)){e.remove();els.delete(id);(apEls.get(id)||[]).forEach(c=>c.remove());apEls.delete(id);tboxes.delete(id);const w=wraps.get(id);if(w){w.remove();wraps.delete(id);}}
  content.classList.toggle('outline',!!S.outline);
  drawOverlay();
  $('#sZoom').textContent=Math.round(S.zoom*100)+'%';{const cb=curBoard();$("#sDoc").textContent=`${unitNice(cb.w)} × ${unitNice(cb.h)} ${unitOf()}`;}
}
function drawOverlay(){overlay.textContent='';const u=1/S.zoom,C='#4da3ff';
  guides.forEach(g=>g.dist?aiDrawDist(g,u):overlay.append(sv('line',g.x!=null?{x1:g.x,y1:-1e5,x2:g.x,y2:1e5,stroke:'#ff3dc8','stroke-width':u,'pointer-events':'none'}:{x1:-1e5,y1:g.y,x2:1e5,y2:g.y,stroke:'#ff3dc8','stroke-width':u,'pointer-events':'none'})));
  const hsq=(x,y,h)=>overlay.append(sv('rect',{x:x-4*u,y:y-4*u,width:8*u,height:8*u,fill:'#fff',stroke:C,'stroke-width':1.5*u,'data-h':h}));
  const list=selObjs().filter(o=>V(o));
  if(S.tool==='select'&&list.length===1){const o=list[0],b=boxOf(o),a=rad(b.rot),c=corners(b);
    overlay.append(sv('polygon',{points:c.map(p=>p.join(',')).join(' '),fill:'none',stroke:C,'stroke-width':1.2*u,'pointer-events':'none'}));
    if(!o.locked){const[tx,ty]=rotP(b.cx,b.cy-b.h/2,b.cx,b.cy,a),[rx,ry]=rotP(b.cx,b.cy-b.h/2-26*u,b.cx,b.cy,a);
      overlay.append(sv('line',{x1:tx,y1:ty,x2:rx,y2:ry,stroke:C,'stroke-width':1.2*u,'pointer-events':'none'}));
      overlay.append(sv('circle',{cx:rx,cy:ry,r:5*u,fill:'#fff',stroke:C,'stroke-width':1.5*u,'data-h':'rot'}));
      [[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]].forEach(([hx,hy])=>{const[x,y]=rotP(b.cx+hx*b.w/2,b.cy+hy*b.h/2,b.cx,b.cy,a);hsq(x,y,hx+','+hy);});}}
  else if(S.tool==='select'&&list.length>1){const b=aabb(list);overlay.append(sv('rect',{x:b.x,y:b.y,width:b.w,height:b.h,fill:'none',stroke:C,'stroke-width':1.2*u,'stroke-dasharray':`${4*u} ${3*u}`,'pointer-events':'none'}));
    overlay.append(sv('line',{x1:b.x+b.w/2,y1:b.y,x2:b.x+b.w/2,y2:b.y-26*u,stroke:C,'stroke-width':1.2*u,'pointer-events':'none'}));
    overlay.append(sv('circle',{cx:b.x+b.w/2,cy:b.y-26*u,r:5*u,fill:'#fff',stroke:C,'stroke-width':1.5*u,'data-h':'mrot'}));
    [[0,0],[1,0],[1,1],[0,1],[.5,0],[1,.5],[.5,1],[0,.5]].forEach(([i,j],k)=>hsq(b.x+i*b.w,b.y+j*b.h,'m'+k));}
  else if(list.length&&S.tool!=='direct'&&S.tool!=='pen'){for(const o of list)overlay.append(sv('polygon',{points:corners(boxOf(o)).map(p=>p.join(',')).join(' '),fill:'none',stroke:C,'stroke-width':u,'stroke-dasharray':`${3*u} ${3*u}`,'pointer-events':'none'}));}
  const ep=(S.tool==='direct'&&byId(S.edit))||(S.pen&&byId(S.pen))||penTarget();
  if(ep&&ep.type==='path'){overlay.append(sv('path',{d:pathD(ep),fill:'none',stroke:C,'stroke-width':u,'pointer-events':'none'}));
    ep.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{const on=S.node&&S.node.si===si&&S.node.ni===ni;
      if(on||S.pen||S.tool==='pen'){[['i',n.ix,n.iy],['o',n.ox,n.oy]].forEach(([w,hx,hy])=>{if(hx===n.x&&hy===n.y)return;overlay.append(sv('line',{x1:n.x,y1:n.y,x2:hx,y2:hy,stroke:C,'stroke-width':u,'pointer-events':'none'}));overlay.append(sv('circle',{cx:hx,cy:hy,r:4*u,fill:C,stroke:'#fff','stroke-width':u,'data-hd':`${si},${ni},${w}`}));});}
      overlay.append(sv('rect',{x:n.x-4*u,y:n.y-4*u,width:8*u,height:8*u,fill:on?C:'#fff',stroke:C,'stroke-width':1.5*u,'data-n':`${si},${ni}`}));}));
    if(S.pen&&!drag){const s=ep.subs[0],l=s.nodes[s.nodes.length-1];if(l)overlay.append(sv('path',{d:`M${l.x} ${l.y}C${l.ox} ${l.oy} ${mouse.x} ${mouse.y} ${mouse.x} ${mouse.y}`,fill:'none',stroke:C,'stroke-width':u,'stroke-dasharray':`${4*u} ${3*u}`,'pointer-events':'none'}));}}
  if(marq)overlay.append(sv('rect',{x:marq.x,y:marq.y,width:marq.w,height:marq.h,fill:'#4da3ff22',stroke:C,'stroke-width':u,'pointer-events':'none'}));
}
function fit(){const m=innerWidth<=820?28:80;const r=$('#stage').getBoundingClientRect(),b=curBoard();S.zoom=clamp(Math.min((r.width-m)/b.w,(r.height-m)/b.h),.02,64);S.panX=(r.width-b.w*S.zoom)/2-b.x*S.zoom;S.panY=(r.height-b.h*S.zoom)/2-b.y*S.zoom;S._fit=[S.zoom,S.panX,S.panY];render();}
function toDoc(e){const r=svg.getBoundingClientRect();return{x:(e.clientX-r.left-S.panX)/S.zoom,y:(e.clientY-r.top-S.panY)/S.zoom};}
const snapP=p=>S.snap?{x:Math.round(p.x/S.gs)*S.gs,y:Math.round(p.y/S.gs)*S.gs}:p;

/* ---------- 物件清單 ---------- */
function setSel(ids){S.sel=ids;S.node=null;render();buildLayers();buildProps();}
function buildLayersOld(){const box=$('#layers');box.textContent='';$('#lcount').textContent=S.objs.length+' 個';
  for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i],r=el('div','layer'+(S.sel.includes(o.id)?' on':'')+(o.visible?'':' off'));r.draggable=true;
    const eye=el('span','eye',o.visible?'●':'○');eye.onclick=e=>{e.stopPropagation();o.visible=!o.visible;commit();};
    const tp=el('span','tp',o.isMask?'遮':({rect:'矩',ellipse:'圓',path:'徑',text:'字',image:'圖'})[o.type]);
    const nm=el('span','nm',o.type==='text'&&/^(段落)?文字 \d+( 複本)*$/.test(o.name)&&(o.text||'').trim()?o.text.trim().split('\n')[0].slice(0,24):o.name);nm.title='點兩下改名';nm.dataset.rid='o'+o.id;nm.ondblclick=e=>{e.stopPropagation();setTimeout(()=>rabyRename(nm,o.name,v=>{o.name=v.slice(0,60);commit();}),0);};
    const lk=el('span','lock',o.locked?'鎖':'·');lk.onclick=e=>{e.stopPropagation();o.locked=!o.locked;commit();};
    r.append(eye,lazyThumb(o,tp),nm,lk);r.onclick=e=>setSel(e.shiftKey?(S.sel.includes(o.id)?S.sel.filter(x=>x!==o.id):[...S.sel,o.id]):[o.id]);
    r.ondragstart=e=>e.dataTransfer.setData('text/plain',String(o.id));r.ondragover=e=>{e.preventDefault();r.classList.add('over');};r.ondragleave=()=>r.classList.remove('over');
    r.ondrop=e=>{e.preventDefault();const src=byId(+e.dataTransfer.getData('text/plain'));if(!src||src===o)return;S.objs.splice(S.objs.indexOf(src),1);S.objs.splice(S.objs.indexOf(o)+1,0,src);commit();};
    box.append(r);}}
function order(m){const list=selObjs();if(!list.length)return;
  if(m==='top'){S.objs=S.objs.filter(o=>!list.includes(o)).concat(list);}
  else if(m==='bot'){S.objs=list.concat(S.objs.filter(o=>!list.includes(o)));}
  else if(m==='up'){for(let i=S.objs.length-2;i>=0;i--)if(list.includes(S.objs[i])&&!list.includes(S.objs[i+1]))[S.objs[i],S.objs[i+1]]=[S.objs[i+1],S.objs[i]];}
  else{for(let i=1;i<S.objs.length;i++)if(list.includes(S.objs[i])&&!list.includes(S.objs[i-1]))[S.objs[i],S.objs[i-1]]=[S.objs[i-1],S.objs[i]];}
  commit();}
function expand(ids){const gs=new Set(S.objs.filter(o=>ids.includes(o.id)&&o.g).map(o=>o.g));return gs.size?[...new Set([...ids,...S.objs.filter(o=>gs.has(o.g)).map(o=>o.id)])]:ids;}
function regroup(list){const m={};list.forEach(o=>{if(o.g){m[o.g]=m[o.g]||uid++;o.g=m[o.g];}});}
function groupSel(){const list=selObjs();if(list.length<2)return toast('請選 2 個以上的物件');const g=uid++;list.forEach(o=>o.g=g);commit();toast('已群組');}
function ungroupSel(){selObjs().forEach(o=>delete o.g);commit();}
function fixClips(olds,news){const m={};olds.forEach((o,i)=>m[o.id]=news[i].id);news.forEach(n=>{if(n.clipBy&&m[n.clipBy])n.clipBy=m[n.clipBy];if(n.tp&&m[n.tp])n.tp=m[n.tp];if(n.ish!=null&&m[n.ish])n.ish=m[n.ish];});}
function duplicate(list,off=20,tf){const ns=[];for(const o of list){const n=clone(o);n.id=uid++;n.name=o.name.replace(/( 複本)+$/,'')+' 複本';translate(n,clone(n),off,off);S.objs.push(n);ns.push(n);}fixClips(list,ns);regroup(ns);S.sel=ns.map(n=>n.id);commit();}
/* 布林運算：把曲線攤成折線後做多邊形運算 */
function flat(o){const p=toPath(clone(o));if(p.type!=='path'||p.subs.length!==1)return null;const n=p.subs[0].nodes,pts=[];if(n.length<3&&(n.length<2||n.every(q=>q.ix===q.x&&q.iy===q.y&&q.ox===q.x&&q.oy===q.y)))return null;
  for(let i=0;i<n.length;i++){const a=n[i],b=n[(i+1)%n.length],straight=a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y;pts.push({x:a.x,y:a.y});if(!straight)for(let k=1;k<16;k++){const[x,y]=bez(a,b,k/16);pts.push({x,y});}}return pts;}
function inPoly(p,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)c=!c;}return c;}
function polyBool(A,B,op){B=B.map((p,i)=>({x:p.x+1e-4*(((i*7919)%13)-6)/6+3.1e-5,y:p.y+1e-4*(((i*104729)%11)-5)/5+1.7e-5}));
  const V=p=>({x:p.x,y:p.y,inter:false,entry:false,vis:false,al:0,nb:null,next:null,prev:null}),a=A.map(V),b=B.map(V),ia=a.map(()=>[]),ib=b.map(()=>[]);let cnt=0;
  for(let i=0;i<a.length;i++){const p1=a[i],p2=a[(i+1)%a.length];for(let j=0;j<b.length;j++){const q1=b[j],q2=b[(j+1)%b.length],d=(p2.x-p1.x)*(q2.y-q1.y)-(p2.y-p1.y)*(q2.x-q1.x);if(Math.abs(d)<1e-12)continue;
      const t=((q1.x-p1.x)*(q2.y-q1.y)-(q1.y-p1.y)*(q2.x-q1.x))/d,u=((q1.x-p1.x)*(p2.y-p1.y)-(q1.y-p1.y)*(p2.x-p1.x))/d;
      if(t>0&&t<1&&u>0&&u<1){const pt={x:p1.x+t*(p2.x-p1.x),y:p1.y+t*(p2.y-p1.y)},va=V(pt),vb=V(pt);va.inter=vb.inter=true;va.al=t;vb.al=u;va.nb=vb;vb.nb=va;ia[i].push(va);ib[j].push(vb);cnt++;}}}
  if(!cnt){const aInB=inPoly(A[0],B),bInA=inPoly(B[0],A);if(op==='or')return aInB?[B]:bInA?[A]:[A,B];if(op==='and')return aInB?[A]:bInA?[B]:[];return aInB?[]:bInA?[A,B]:[A];}
  const build=(vs,ints)=>{const l=[];vs.forEach((v,i)=>{l.push(v);ints[i].sort((p,q)=>p.al-q.al).forEach(x=>l.push(x));});l.forEach((v,i)=>{v.next=l[(i+1)%l.length];v.prev=l[(i-1+l.length)%l.length];});return l;};
  const la=build(a,ia),lb=build(b,ib),mark=(l,other,flip)=>{let st=!inPoly(l[0],other);if(flip)st=!st;for(const v of l)if(v.inter){v.entry=st;st=!st;}};
  mark(la,B,op!=='and');mark(lb,A,op==='or');
  const out=[];let guard=0;
  for(const s0 of la){if(!s0.inter||s0.vis)continue;let cur=s0;const poly=[];
    do{cur.vis=true;cur.nb.vis=true;if(cur.entry){do{cur=cur.next;poly.push({x:cur.x,y:cur.y});}while(!cur.inter&&++guard<2e6);}else{do{cur=cur.prev;poly.push({x:cur.x,y:cur.y});}while(!cur.inter&&++guard<2e6);}cur=cur.nb;}while(!cur.vis&&++guard<2e6);
    if(poly.length>2)out.push(poly);}
  return out;}
function boolOp(op){try{pathfinder(op);commit();}catch(e){toast(e.message);}}

function snapTargets(list){const GL=window.rabyRulers?rabyRulers.snapLines():{xs:[],ys:[]},xs=[0,S.doc.w/2,S.doc.w,...GL.xs],ys=[0,S.doc.h/2,S.doc.h,...GL.ys];const boxes=[];S.objs.filter(o=>V(o)&&!list.includes(o)).slice(-60).forEach(o=>{const b=aabb([o]);xs.push(b.x,b.x+b.w/2,b.x+b.w);ys.push(b.y,b.y+b.h/2,b.y+b.h);boxes.push({x0:b.x,x1:b.x+b.w,y0:b.y,y1:b.y+b.h});});return{xs,ys,boxes};}
function delSel(){if(!S.sel.length)return;S.objs=S.objs.filter(o=>!S.sel.includes(o.id));S.sel=[];S.edit=null;S.node=null;commit();}
// 對齊：同一個群組算一個單位（整組一起動，不會把群組裡面拆散）；只有一個單位或 to==='board' 時對齊目前畫板
function alignUnits(list){const m=new Map();for(const o of list){const k=o.g?'g'+o.g:'o'+o.id;if(!m.has(k))m.set(k,[]);m.get(k).push(o);}return[...m.values()];}
function alignSel(m,to){const list=selObjs();if(!list.length)return;const units=alignUnits(list);const toB=to==='board'||units.length<2;
  const bd=curBoard(),ref=toB?{x:bd.x||0,y:bd.y||0,w:bd.w,h:bd.h}:aabb(list);
  const groups=toB&&to==='board'&&units.length>1?[list]:units;
  for(const u of groups){const b=aabb(u);let dx=0,dy=0;if(m==='l')dx=ref.x-b.x;if(m==='c')dx=ref.x+ref.w/2-(b.x+b.w/2);if(m==='r')dx=ref.x+ref.w-(b.x+b.w);if(m==='t')dy=ref.y-b.y;if(m==='m')dy=ref.y+ref.h/2-(b.y+b.h/2);if(m==='b')dy=ref.y+ref.h-(b.y+b.h);
    for(const o of u)translate(o,clone(o),dx,dy);}commit();}
function distribute(ax){const list=alignUnits(selObjs());if(list.length<3)return toast('要選 3 個以上才能平均分布');const it=list.map(o=>({o,b:aabb(o)})).sort((p,q)=>ax==='h'?p.b.x-q.b.x:p.b.y-q.b.y);
  const k=ax==='h'?'x':'y',s=ax==='h'?'w':'h',first=it[0].b[k]+it[0].b[s]/2,last=it[it.length-1].b[k]+it[it.length-1].b[s]/2;
  it.forEach((t,i)=>{const want=first+(last-first)*i/(it.length-1),d=want-(t.b[k]+t.b[s]/2);for(const o of t.o)translate(o,clone(o),ax==='h'?d:0,ax==='h'?0:d);});commit();}
function convertSel(){let n=0;S.objs=S.objs.map(o=>{if(S.sel.includes(o.id)&&(o.type==='rect'||o.type==='ellipse')){n++;return toPath(o);}return o;});if(n)commit();return n;}
function compound(){const list=selObjs().map(o=>toPath(o)).filter(o=>o.type==='path');if(list.length<2)return toast('請選 2 個以上的形狀或路徑');const base=list[0];base.subs=list.flatMap(o=>o.subs);
  const ids=list.map(o=>o.id);S.objs=S.objs.filter(o=>!ids.includes(o.id)||o.id===base.id).map(o=>o.id===base.id?base:o);S.sel=[base.id];commit();toast('已合併成複合路徑，重疊處會鏤空');}
function release(){const o=selObjs()[0];if(!o||o.type!=='path'||o.subs.length<2)return toast('這不是複合路徑');const i=S.objs.indexOf(o),parts=o.subs.map(s=>{const n=clone(o);n.id=uid++;n.name=autoName('路徑');n.subs=[s];return n;});S.objs.splice(i,1,...parts);S.sel=parts.map(p=>p.id);commit();}

/* ---------- 屬性面板 ---------- */
let upd=[];
function refreshProps(){upd.forEach(f=>f());}
function uiRow(label,...e){const d=el('div','row');d.append(el('label','',label),...e);return d;}
/* 寬高鎖住比例：照片、好幾個一起選預設鎖住，其他形狀預設不鎖；使用者改過就記著 */
var WHL=null;function whAll(){if(!WHL)try{WHL={image:true,multi:true,one:false,...JSON.parse(localStorage.getItem('raby-ai-whlock')||'{}')};}catch(e){WHL={image:true,multi:true,one:false};}return WHL;}
function whLock(k){return !!whAll()[k];}
function whCheck(k){const b=el('button','whL');b.type='button';b.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6.5 4.5h-2a3 3 0 0 0 0 7h2M9.5 4.5h2a3 3 0 0 1 0 7h-2M6 8h4"/></svg>';const st=()=>{const on=whLock(k);b.style.cssText='width:22px;height:22px;min-width:0;padding:0;display:inline-grid;place-items:center;border:0;box-shadow:none;border-radius:6px;background:'+(on?'#ffffff1f':'none')+';color:'+(on?'var(--acc)':'var(--mut)');b.title=on?'寬和高照比例一起變（點一下分開調）':'寬和高分開調（點一下鎖住比例）';b.setAttribute('aria-pressed',on);};b.onclick=()=>{whAll()[k]=!whLock(k);try{localStorage.setItem('raby-ai-whlock',JSON.stringify(WHL));}catch(e){}st();};st();return b;}
function uiNum(get,set,o={}){if(o.u){const u=unitOf(o.u),i=el('input');i.type='number';i.step=u==='cm'||u==='in'?.1:o.u==='pt'?.5:1;i.title=({px:'像素',mm:'公釐',cm:'公分',in:'英吋',pt:'點'})[u]+'（可以直接打 5cm、12pt、90/2）';i.dataset.u=u;unitTyping(i);const go=()=>{const v=unitRead(i.value,o.u);if(!isNaN(v)){set(v);render();return true;}};
    i.oninput=()=>{if(i.type==='number')go();};i.onchange=()=>{if(i.type==='text'&&!go())toast('看不懂這個數字。例如 90、5cm、12pt、90/2');commit();};upd.push(()=>{if(document.activeElement!==i)i.value=o.nice?unitNice(get()):unitShow(get(),o.u);});return i;}
  const i=el('input');i.type='number';if(o.min!=null)i.min=o.min;i.step=o.step||1;i.oninput=()=>{const v=parseFloat(i.value);if(!isNaN(v)){set(v);render();}};i.onchange=()=>commit();upd.push(()=>{if(document.activeElement!==i)i.value=R(get());});return i;}
function uiRange(get,set,min,max,step){const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const i=el('input');i.type='range';i.min=min;i.max=max;i.step=step||1;const v=el('span','val');
  i.oninput=()=>{set(parseFloat(i.value));v.textContent=i.value;render();};i.onchange=()=>commit();upd.push(()=>{i.value=get();v.textContent=R(get());});w.append(i,v);return w;}
function uiColor(get,set){const i=el('input');i.type='color';i.oninput=()=>{set(i.value);render();};i.onchange=()=>commit();upd.push(()=>{i.value=get();});return i;}
/* 字型下拉：目前這個字型不在清單裡（別台電腦做的檔、自己選的）也要看得到名字（v574） */
function fontOpts(cur,L){const o=L.map(([n,v])=>[v,n]);if(cur&&!L.some(f=>f[1]===cur)){const f=String(cur).split(',')[0].trim().replace(/^["']|["']$/g,'').replace(/^psf /,'');o.push([cur,f]);}return o;}
function uiSelect(get,set,opts){const s=el('select');opts.forEach(([v,t])=>s.append(new Option(t,v)));s.onchange=()=>{set(s.value);commit();};upd.push(()=>{s.value=get();});return s;}
function uiCheck(get,set,txt){const w=el('label');w.style.cssText='width:auto;color:var(--tx);display:flex;gap:4px;align-items:center';const i=el('input');i.type='checkbox';i.onchange=()=>{set(i.checked);commit();};upd.push(()=>{i.checked=!!get();});w.append(i,txt||'');return w;}
function uiBtn(txt,fn,title){const b=el('button','',txt);b.onclick=fn;if(title)b.title=title;return b;}
function buildProps(){const P=$('#props');P.textContent='';upd=[];const list=selObjs(),o=list[0];
  if(!o){boardProps(P);refreshProps();return;}
  list.forEach(x=>{x.sh=x.sh||SH0();x.blend=x.blend||'normal';});
  const all=f=>list.forEach(f),paintable=list.filter(x=>x.type!=='image');
  if(list.length===1&&o.type==='text'){P.append(el('h4','','文字'));const ta=el('textarea');ta.id='pText';ta.value=o.text;ta.oninput=()=>{o.text=ta.value;render();};ta.onchange=()=>commit();P.append(ta);
    P.append(uiRow('',uiCheck(()=>!!o.bw,v=>setArea(o,v?1:0),'段落文字框（固定寬度、自動換行）')));if(o.bw)P.append(uiRow('框寬',uiNum(()=>o.bw,v=>{o.bw=Math.max(o.size,v);},{u:1})));
    const fs=uiSelect(()=>o.font,v=>o.font=v,fontOpts(o.font,FONTS));fs.style.flex='1';P.append(uiRow('字型',fs));
    if('queryLocalFonts'in window)P.append(uiRow('',uiBtn('載入這台電腦的字型',async()=>{try{const n=await rabyFont.scan();toast('讀到 '+n.length+' 種字型，點「字型」就能挑');}catch(e){toast('瀏覽器沒有允許讀取字型');}})));
    P.append(uiRow('大小',uiNum(()=>o.size,v=>o.size=clamp(v,2,5000),{u:'pt'}),uiSelect(()=>o.weight,v=>o.weight=v,[['400','一般'],['700','粗體'],['900','特粗']])));
    P.append(uiRow('對齊',uiSelect(()=>o.anchor,v=>o.anchor=v,[['start','靠左'],['middle','置中'],['end','靠右']])));
    P.append(uiRow('字距',uiRange(()=>o.ls||0,v=>o.ls=v,-200,1000,5)));P.append(uiRow('行距',uiRange(()=>o.lh||1.25,v=>o.lh=v,.6,3,.05)));
    P.append(uiRow('',uiCheck(()=>o.italic,v=>o.italic=v,'斜體'),uiCheck(()=>o.ul,v=>o.ul=v,'底線')));
    if(tpOf(o)){P.append(uiRow('沿線位置',uiRange(()=>o.po||0,v=>o.po=v,0,100,.5)));P.append(uiRow('離線遠近',uiRange(()=>o.tpb||0,v=>o.tpb=v,-150,150,5)));P.append(uiRow('',uiCheck(()=>!!o.tpf,v=>{if(v)o.tpf=true;else delete o.tpf;},'翻到另一側（圓的下半部要勾）')));P.append(uiRow('',uiBtn('脫離路徑',()=>{try{textOffPath(o);commit();}catch(e){toast(e.message);}})));}
    P.append(uiRow('',uiBtn('轉成外框',()=>outlineSelText(),'Ctrl+Shift+O：變成可以改形狀的路徑')));}
  if(paintable.length){const p=paintable[0],ap=f=>paintable.forEach(f);
    P.append(el('h4','','填色'));
    P.append(uiRow('類型',uiSelect(()=>p.fill.t,v=>{ap(x=>x.fill.t=v);setTimeout(buildProps);},[['solid','單色'],['lin','線性漸層'],['rad','放射漸層'],['none','無'],['free','自由漸層（拖圓點）'],['mesh','漸層網格（拖網格點）'],...(p.fill.t==='pat'?[['pat','花紋（在下面「花紋填色」調）']]:[])])));
    if(p.fill.t!=='none'&&!(p.fill.t!=='solid'&&p.fill.st&&p.fill.st.length>2))P.append(uiRow('顏色',uiColor(()=>p.fill.c,v=>{ap(x=>x.fill.c=v);S.style.fill=v;$('#oFill').value=v;}),...(p.fill.t!=='solid'?[uiColor(()=>p.fill.c2,v=>ap(x=>x.fill.c2=v))]:[])));
    if(p.fill.t==='lin')P.append(uiRow('角度',uiRange(()=>p.fill.a,v=>ap(x=>x.fill.a=v),0,360,1)));
    if(p.fill.t==='lin'||p.fill.t==='rad')stopsUI(P,paintable);
    P.append(el('h4','','外框'));
    P.append(uiRow('外框',uiCheck(()=>p.stroke.on,v=>{ap(x=>x.stroke.on=v);},'啟用'),uiColor(()=>p.stroke.c,v=>{ap(x=>x.stroke.c=v);S.style.stroke=v;$('#oStroke').value=v;})));
    P.append(uiRow('線條顏色',uiSelect(()=>p.stroke.t||'solid',v=>ap(x=>{x.stroke.t=v;if(v!=='solid'&&!x.stroke.c2)x.stroke.c2='#ffffff';}),[['solid','單色'],['lin','線性漸層'],['rad','放射漸層']])));
    if(p.stroke.t==='lin'||p.stroke.t==='rad')P.append(uiRow('漸層到',uiColor(()=>p.stroke.c2||'#ffffff',v=>ap(x=>x.stroke.c2=v))),p.stroke.t==='lin'?uiRow('角度',uiRange(()=>p.stroke.a||0,v=>ap(x=>x.stroke.a=v),0,360,1)):el('span'));
    P.append(uiRow('粗細',uiNum(()=>p.stroke.w,v=>ap(x=>x.stroke.w=Math.max(.1,v)),{u:'pt'}),uiSelect(()=>p.stroke.dash,v=>ap(x=>x.stroke.dash=v),[['','實線'],['3,2','虛線'],['0.1,2','點線'],['6,2,1,2','點虛線']])));
    if(p.type==='rect'||p.type==='ellipse'||p.type==='path')P.append(uiRow('對齊',uiSelect(()=>p.stroke.al||'c',v=>ap(x=>{if(v==='c')delete x.stroke.al;else x.stroke.al=v;}),[['c','線在邊上（中間）'],['in','線在裡面'],['out','線在外面']])));P.append(uiRow('端點',uiSelect(()=>p.stroke.cap,v=>ap(x=>x.stroke.cap=v),[['round','圓頭'],['butt','平頭'],['square','方頭']]),uiSelect(()=>p.stroke.join,v=>ap(x=>x.stroke.join=v),[['round','圓角'],['miter','尖角'],['bevel','斜角']])));if(p.type==='path'&&typeof arrowUI==='function')arrowUI(P,ap,p);if(p.stroke.on&&p.type!=='text'&&p.type!=='image')P.append(uiRow('',uiBtn('線條轉成形狀',()=>{try{outlineSelStroke();}catch(er){toast(er.message);}},'把線條變成可以填色、改錨點的形狀（像外框化筆畫）')));}
  if(list.length&&list.every(x=>x.type!=='image'))apSection(P,list);
  P.append(uiRow('不透明',uiRange(()=>Math.round(o.opacity*100),v=>all(x=>x.opacity=v/100),0,100,1)));
  P.append(uiRow('混合模式',uiSelect(()=>o.blend,v=>all(x=>x.blend=v),[['normal','正常'],['multiply','色彩增值'],['screen','濾色'],['overlay','覆蓋'],['darken','變暗'],['lighten','變亮'],['difference','差異化'],['soft-light','柔光'],['hard-light','實光']])));
  P.append(uiRow('陰影',uiCheck(()=>o.sh.on,v=>all(x=>x.sh.on=v),'啟用'),uiColor(()=>o.sh.c,v=>all(x=>x.sh.c=v))));
  if(o.sh.on){P.append(uiRow('陰影模糊',uiRange(()=>o.sh.blur,v=>all(x=>x.sh.blur=v),0,60,1)));P.append(uiRow('陰影位移',uiNum(()=>o.sh.dx,v=>all(x=>x.sh.dx=v)),uiNum(()=>o.sh.dy,v=>all(x=>x.sh.dy=v))));P.append(uiRow('陰影濃度',uiRange(()=>Math.round(o.sh.a*100),v=>all(x=>x.sh.a=v/100),0,100,1)));}
  list.forEach(x=>{x.fx=x.fx||{};});
  P.append(uiRow('模糊',uiRange(()=>o.fx.blur||0,v=>all(x=>x.fx.blur=v),0,60,1)));
  P.append(uiRow('外光暈',uiCheck(()=>o.fx.gl,v=>{all(x=>{x.fx.gl=v;x.fx.gc=x.fx.gc||'#ffd36b';x.fx.gr=x.fx.gr||14;});setTimeout(buildProps);},'啟用'),uiColor(()=>o.fx.gc||'#ffd36b',v=>all(x=>x.fx.gc=v))));
  if(o.fx.gl)P.append(uiRow('光暈大小',uiRange(()=>o.fx.gr||14,v=>all(x=>x.fx.gr=v),2,80,1)));
  if(window.aiMore)aiMore.fxRows(P,all,o);
  if(list.length>1){/* 好幾個一起：照合起來的框移動、縮放（v573） */P.append(el('h4','','位置與大小'));const bb=()=>aabb(selObjs()),mv=(k,v)=>{const l=selObjs(),b=aabb(l),dx=k==='x'?v-b.x:0,dy=k==='y'?v-b.y:0;l.forEach(q=>translate(q,clone(q),dx,dy));},sz=(k,v)=>{const l=selObjs(),b=aabb(l);v=Math.max(.5,v);let sx=k==='w'?v/(b.w||1):1,sy=k==='h'?v/(b.h||1):1;if(whLock('multi'))sx=sy=k==='w'?sx:sy;for(const q of l){const src=clone(q),b0=boxOf(src);scaleLook(q,src,Math.sqrt(sx*sy));if(Math.abs(sx-sy)<1e-6||q.type==='text')scaleAbout(q,src,b0,b.x,b.y,Math.abs(sx-sy)<1e-6?sx:Math.sqrt(sx*sy));else setBox(q,src,b0,{cx:b.x+(b0.cx-b.x)*sx,cy:b.y+(b0.cy-b.y)*sy,w:b0.w*sx,h:b0.h*sy});}};
    P.append(uiRow('X / Y',uiNum(()=>bb().x,v=>mv('x',v),{u:1}),uiNum(()=>bb().y,v=>mv('y',v),{u:1}),el('span','uLab',unitOf())));P.append(uiRow('寬 / 高',uiNum(()=>bb().w,v=>sz('w',v),{u:1}),uiNum(()=>bb().h,v=>sz('h',v),{u:1}),el('span','uLab',unitOf()),whCheck('multi')));}
  if(list.length===1){P.append(el('h4','','位置與大小'));
    const mv=(k,v)=>{const b=aabb([o]);translate(o,clone(o),k==='x'?v-b.x:0,k==='y'?v-b.y:0);};
    P.append(uiRow('X / Y',uiNum(()=>aabb([o]).x,v=>mv('x',v),{u:1}),uiNum(()=>aabb([o]).y,v=>mv('y',v),{u:1}),el('span','uLab',unitOf())));
    if(o.type!=='text'){const sz=(k,v)=>{const b=boxOf(o),nb={...b,[k]:Math.max(.5,v)},kk=o.type==='image'?'image':'one';if(whLock(kk)){const f=nb[k]/(b[k]||1);nb.w=b.w*f;nb.h=b.h*f;}setBox(o,clone(o),b,nb);};P.append(uiRow('寬 / 高',uiNum(()=>boxOf(o).w,v=>sz('w',v),{u:1}),uiNum(()=>boxOf(o).h,v=>sz('h',v),{u:1}),el('span','uLab',unitOf()),whCheck(o.type==='image'?'image':'one')));}
    if(o.type!=='path')P.append(uiRow('旋轉',uiNum(()=>o.rot,v=>o.rot=v)));
    if(o.type==='rect')P.append(uiRow('圓角',uiRange(()=>o.r||0,v=>o.r=v,0,Math.max(10,Math.round(Math.min(o.w,o.h)/2)),1)));
    if(o.type==='path'){const cnt=o.subs.reduce((a,s)=>a+s.nodes.length,0);P.append(uiRow('路徑',el('span','',`${cnt} 個錨點${o.subs.length>1?'，複合路徑':''}`)));
      if(o.subs.length===1)P.append(uiRow('',uiCheck(()=>o.subs[0].closed,v=>o.subs[0].closed=v,'封閉路徑')));}}
  P.append(el('h4','','排列'));
  const al=el('div','btns');[['l','靠左'],['c','水平置中'],['r','靠右'],['t','靠上'],['m','垂直置中'],['b','靠下']].forEach(([m,t])=>al.append(uiBtn(t,()=>alignSel(m))));
  const nU=alignUnits(list).length;P.append(uiRow(nU>1?'互相對齊':'對齊畫板',al));
  if(nU>1){const ab=el('div','btns');[['l','靠左'],['c','水平置中'],['r','靠右'],['t','靠上'],['m','垂直置中'],['b','靠下']].forEach(([m,t])=>ab.append(uiBtn(t,()=>alignSel(m,'board'))));P.append(uiRow('整組對齊畫板',ab));}
  if(nU>2){const d=el('div','btns');d.append(uiBtn('水平平均',()=>distribute('h')),uiBtn('垂直平均',()=>distribute('v')));P.append(uiRow('分布',d));}
  const ob=el('div','btns');
  if(list.some(x=>x.type==='rect'||x.type==='ellipse'))ob.append(uiBtn('轉成路徑',()=>{convertSel();},'轉成可以編輯錨點的路徑'));
  if(list.length>1)ob.append(uiBtn('合併成複合路徑',compound,'重疊的地方會鏤空'));
  if(list.length>1)ob.append(uiBtn('群組',groupSel,'Ctrl+G'));if(list.some(x=>x.g))ob.append(uiBtn('解散群組',ungroupSel,'Ctrl+Shift+G'));
  if(list.length===2){const bb=el('div','btns');bb.append(uiBtn('聯集',()=>boolOp('or'),'合成一個形狀'),uiBtn('減去上層',()=>boolOp('sub'),'用上面的形狀把下面的挖掉'),uiBtn('交集',()=>boolOp('and'),'只留重疊的部分'));P.append(uiRow('形狀運算',bb));}
  if(list.length===1&&o.type==='path'&&o.subs.length>1)ob.append(uiBtn('拆開複合路徑',release));
  ob.append(uiBtn('水平翻轉',()=>flip(true)),uiBtn('垂直翻轉',()=>flip(false)));
  P.append(uiRow('物件',ob));
  extraProps(P,list,o);
  refreshProps();}
function flip(h){S.objs=S.objs.map(o=>S.sel.includes(o.id)&&(o.type==='rect'||o.type==='ellipse')&&o.rot?toPath(o):o);const list=selObjs().filter(o=>o.type==='path'||o.type==='rect'||o.type==='ellipse');if(!list.length)return toast('文字和圖片不能翻轉');const b=aabb(list),cx=b.x+b.w/2,cy=b.y+b.h/2;
  for(const o of list){const src=clone(o);if(o.type==='path'){mapSubs(o,src,(x,y)=>h?[2*cx-x,y]:[x,2*cy-y]);}else if(o.type==='ellipse'){if(h)o.cx=2*cx-o.cx;else o.cy=2*cy-o.cy;}else{if(h)o.x=2*cx-o.x-o.w;else o.y=2*cy-o.y-o.h;}}commit();}

/* ---------- 工具 ---------- */
function finishPen(){if(!S.pen)return;const o=byId(S.pen);S.pen=null;if(o&&o.subs[0].nodes.length<2){S.objs=S.objs.filter(x=>x!==o);S.sel=[];}commit();}
function setTool(t){if(S.pen&&t!=='pen')finishPen();S.tool=t;if(t==='direct'){const o=selObjs()[0];S.edit=o&&o.type==='path'?o.id:null;}document.querySelectorAll('#tools button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));
  svg.style.cursor=({select:'default',direct:'default',hand:'grab',text:'text'})[t]||'crosshair';$('#sHint').textContent=HINTS[t];render();}
/* v589 在群組裡改遮色片裡的照片：照片被形狀遮住的地方也點得到（不然一拖就變成離開群組、整組搬走） */
function grpHid(p){if(!S.inGrp||S.sel.length!==1)return null;const o=byId(S.sel[0]);if(!o||o.g!==S.inGrp||!o.clipBy||!V(o)||Lk(o))return null;const b=aabb([o]);return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h?o:null;}
/* v589 框選：要真的框到圖形才算（以前看外框，斜線、弧形、沿圓排的字，框到旁邊空白也會被選到） */
function marqGeo(o){const P=(pts,cl,f)=>({pts,cl,f});if(o.type==='text'&&tpOf(o)){const e=els.get(o.id),t=e&&(e.localName==='text'?e:e.querySelector('text')),out=[];try{const fs=parseFloat(getComputedStyle(t).fontSize)||o.size;for(let i=0,n=t.getNumberOfChars();i<n;i++){const p=t.getStartPositionOfChar(i),q=t.getEndPositionOfChar(i),a=t.getRotationOfChar(i)*Math.PI/180,x=Math.sin(a)*fs*.8,y=-Math.cos(a)*fs*.8;out.push(P([[p.x,p.y],[q.x,q.y],[q.x+x,q.y+y],[p.x+x,p.y+y]],true,true));}}catch(_){}if(out.length)return out;}
  if(o.type!=='path'&&o.type!=='ellipse')return[P(corners(boxOf(o)).map(c=>Array.isArray(c)?c:[c.x,c.y]),true,true)];
  const p=toPath(clone(o)),f=!!(o.isMask||o.fill&&o.fill.t!=='none');return(p.subs||[]).map(s=>{const n=s.nodes,pts=[],L=n.length,m=s.closed?L:L-1;if(L)pts.push([n[0].x,n[0].y]);for(let i=0;i<m;i++){const a=n[i],b=n[(i+1)%L];if(a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y){pts.push([b.x,b.y]);continue;}for(let k=1;k<=12;k++){const t=k/12,u=1-t,A=u*u*u,B=3*u*u*t,C=3*u*t*t,D=t*t*t;pts.push([A*a.x+B*a.ox+C*b.ix+D*b.x,A*a.y+B*a.oy+C*b.iy+D*b.y]);}}return P(pts,s.closed,f);});}
function marqHit(o,m,b,G){const x0=m.x,y0=m.y,x1=m.x+m.w,y1=m.y+m.h;
  if(o.clipBy){const k=byId(o.clipBy);if(k){const kb=aabb([k]);if(kb.x>x1||kb.x+kb.w<x0||kb.y>y1||kb.y+kb.h<y0||!marqHit(k,m,kb,G))return false;}}
  if(b.x>=x0&&b.y>=y0&&b.x+b.w<=x1&&b.y+b.h<=y1)return true;
  let g=G.get(o.id);if(!g){try{g=marqGeo(o);}catch(_){g=[];}G.set(o.id,g);}if(!g.length)return true;
  const cut=(ax,ay,bx,by)=>{let t0=0,t1=1;const dx=bx-ax,dy=by-ay;for(const[p,q]of[[-dx,ax-x0],[dx,x1-ax],[-dy,ay-y0],[dy,y1-ay]]){if(p===0){if(q<0)return false;continue;}const r=q/p;if(p<0){if(r>t1)return false;if(r>t0)t0=r;}else{if(r<t0)return false;if(r<t1)t1=r;}}return true;};
  let odd=false;for(const s of g){const L=s.pts,n=L.length;for(let i=0;i+1<n||s.cl&&i<n;i++){const a=L[i],c=L[(i+1)%n];if(cut(a[0],a[1],c[0],c[1]))return true;}
    if(s.f)for(let i=0,j=n-1;i<n;j=i++){const a=L[i],c=L[j];if((a[1]>y0)!==(c[1]>y0)&&x0<(c[0]-a[0])*(y0-a[1])/(c[1]-a[1])+a[0])odd=!odd;}}
  return odd;}
function hitObj(e,p){const t=e.target.closest&&e.target.closest('[data-id]');if(t)return byId(+t.dataset.id);const th=6/S.zoom;
  for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i];if(o.type!=='path'||!V(o)||Lk(o))continue;for(const q of samplePath(o,12))if(Math.hypot(q.x-p.x,q.y-p.y)<th+o.stroke.w/2)return o;}return null;}
function nearestOnPath(o,p){let best=null;for(const q of samplePath(o,40)){if(q.b==null)continue;const d=Math.hypot(q.x-p.x,q.y-p.y);if(!best||d<best.d)best={...q,d};}return best;}
function insertNode(o,hit){const s=o.subs[hit.si],a=s.nodes[hit.a],b=s.nodes[hit.b],t=clamp(hit.t,.02,.98),L=(p,q)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const P0=[a.x,a.y],P1=[a.ox,a.oy],P2=[b.ix,b.iy],P3=[b.x,b.y],Q0=L(P0,P1),Q1=L(P1,P2),Q2=L(P2,P3),R0=L(Q0,Q1),R1=L(Q1,Q2),X=L(R0,R1);
  a.ox=Q0[0];a.oy=Q0[1];b.ix=Q2[0];b.iy=Q2[1];const n={x:X[0],y:X[1],ix:R0[0],iy:R0[1],ox:R1[0],oy:R1[1],t:'s'};const at=hit.b===0?s.nodes.length:hit.b;s.nodes.splice(at,0,n);S.node={si:hit.si,ni:at};}
function toggleSmooth(o,si,ni){const s=o.subs[si],n=s.nodes[ni],has=n.ix!==n.x||n.iy!==n.y||n.ox!==n.x||n.oy!==n.y;
  if(has){n.ix=n.ox=n.x;n.iy=n.oy=n.y;n.t='c';}else{const L=s.nodes.length,pv=s.nodes[(ni-1+L)%L],nx=s.nodes[(ni+1)%L];if(!s.closed&&(ni===0||ni===L-1)){const q=ni===0?nx:pv,dx=(q.x-n.x)/3,dy=(q.y-n.y)/3;if(ni===0){n.ox=n.x+dx;n.oy=n.y+dy;}else{n.ix=n.x+dx;n.iy=n.y+dy;}}
    else{const tx=(nx.x-pv.x)/6,ty=(nx.y-pv.y)/6;n.ix=n.x-tx;n.iy=n.y-ty;n.ox=n.x+tx;n.oy=n.y+ty;}n.t='s';}}
function polyNodes(cx,cy,r,ang){const n=S.sides,pts=[],cnt=S.star?n*2:n;for(let i=0;i<cnt;i++){const rr=S.star&&i%2?r*.45:r,a=ang+i*Math.PI*2/cnt;pts.push(N(cx+rr*Math.cos(a),cy+rr*Math.sin(a)));}return pts;}
function smoothNodes(pts){return pts.map((p,i)=>{const n=N(p.x,p.y);if(i>0&&i<pts.length-1){const tx=(pts[i+1].x-pts[i-1].x)/6,ty=(pts[i+1].y-pts[i-1].y)/6;n.ix=p.x-tx;n.iy=p.y-ty;n.ox=p.x+tx;n.oy=p.y+ty;n.t='s';}return n;});}

svg.addEventListener('pointerdown',e=>{
  svg.setPointerCapture(e.pointerId);const raw=toDoc(e),p=snapP(raw),t=S.tool,ds=e.target.dataset||{};
  if(e.button===1||spaceDown||t==='hand'){drag={mode:'pan',sx:e.clientX,sy:e.clientY,px:S.panX,py:S.panY};svg.style.cursor='grabbing';return;}
  if(e.button!==0)return;
  if(t==='select'){
    if(ds.h){const list=selObjs(),orig=list.map(clone),boxes=list.map(boxOf);
      if(ds.h==='rot'){const b=boxes[0];drag={mode:'rotate',orig,boxes,px:b.cx,py:b.cy,a0:Math.atan2(raw.y-b.cy,raw.x-b.cx)};}
      else if(ds.h==='mrot'){const b=aabb(list),px=b.x+b.w/2,py=b.y+b.h/2;drag={mode:'rotate',orig,boxes,px,py,a0:Math.atan2(raw.y-py,raw.x-px)};}
      else if(ds.h[0]==='m'){const[hx,hy]=[[-1,-1],[1,-1],[1,1],[-1,1],[0,-1],[1,0],[0,1],[-1,0]][+ds.h[1]];drag={mode:'mscale',orig,boxes,bb:aabb(list),hx,hy};}
      else{const[hx,hy]=ds.h.split(',').map(Number);drag={mode:'resize',orig,boxes,hx,hy};}
      return;}
    const o=hitObj(e,raw)||grpHid(raw);
    if(o){if(S.inGrp&&o.g!==S.inGrp)S.inGrp=null;const gi=(o.g&&S.inGrp===o.g)||e.ctrlKey&&o.g?[o.id]:expand([o.id]);/* v584 Shift 點已經選到的：放開還沒拖動才取消選取，所以按著 Shift 也能直接拖（鎖水平垂直） */const un=e.shiftKey&&S.sel.includes(o.id)?gi:null;if(e.shiftKey){if(!un)setSel([...new Set([...S.sel,...gi])]);}else if(!S.sel.includes(o.id))setSel(gi);
      const list=selObjs().filter(x=>!x.locked);drag={mode:'move',p0:p,un,orig:list.map(clone),moved:false,alt:e.altKey,bb:list.length?aabb(list):null,sn:snapTargets(list)};}
    else{if(!e.shiftKey)setSel([]);drag={mode:'marquee',p0:raw,base:[...S.sel]};}
    return;}
  if(t==='direct'){const ep=byId(S.edit);
    if(ds.hd&&ep){const[si,ni,w]=ds.hd.split(',');drag={mode:'handle',o:ep,si:+si,ni:+ni,w};return;}
    if(ds.n&&ep){const[si,ni]=ds.n.split(',').map(Number);S.node={si,ni};drag={mode:'node',o:ep,si,ni,src:cloneNode(ep.subs[si].nodes[ni]),p0:p};render();return;}
    const o=hitObj(e,raw);if(o){if(o.type==='rect'||o.type==='ellipse'){S.sel=[o.id];convertSel();toast('已轉成路徑，可以編輯錨點');}if(o.type==='path'||byId(o.id).type==='path'){S.edit=o.id;S.sel=[o.id];S.node=null;render();buildLayers();buildProps();}else setSel([o.id]);}
    else{S.edit=null;setSel([]);}
    return;}
  if(t==='pen'){let o=byId(S.pen);
    if(!o){o=newObj('path',{subs:[{closed:false,nodes:[N(p.x,p.y)]}]});S.objs.push(o);S.pen=o.id;S.sel=[o.id];drag={mode:'pen',n:o.subs[0].nodes[0]};render();buildLayers();return;}
    const s=o.subs[0],f=s.nodes[0];
    if(s.nodes.length>=2&&Math.hypot(raw.x-f.x,raw.y-f.y)<9/S.zoom){s.closed=true;S.pen=null;commit();return;}
    const n=N(p.x,p.y);s.nodes.push(n);drag={mode:'pen',n};render();return;}
  if(t==='pencil'){drag={mode:'pencil',pts:[raw]};return;}
  if(t==='rect'){const o=newObj('rect',{x:p.x,y:p.y,w:0,h:0,r:0});S.objs.push(o);drag={mode:'create',o,p0:p};return;}
  if(t==='ellipse'){const o=newObj('ellipse',{cx:p.x,cy:p.y,rx:0,ry:0});S.objs.push(o);drag={mode:'create',o,p0:p};return;}
  if(t==='line'){const o=newObj('path',{subs:[{closed:false,nodes:[N(p.x,p.y),N(p.x,p.y)]}]});o.fill.t='none';o.stroke.on=true;o.name=autoName('線段');S.objs.push(o);drag={mode:'create',o,p0:p};return;}
  if(t==='poly'){const o=newObj('path',{subs:[{closed:true,nodes:polyNodes(p.x,p.y,1,-Math.PI/2)}]});o.name=(S.star?'星形 ':'多邊形 ')+o.id;S.objs.push(o);drag={mode:'create',o,p0:p};return;}
  if(t==='text'){const o=newObj('text',{x:p.x,y:p.y,text:'輸入文字',font:FONTS[0][1],size:txtDef(),weight:'700',anchor:'start'});o.stroke.on=false;textInk(o);tdUse(o);S.objs.push(o);S.sel=[o.id];setTool('select');commit();setTimeout(()=>window.__ai.inlineEdit(o,true),0);return;}
  if(t==='pick'){const o=hitObj(e,raw);if(!o||o.type==='image')return;S.style.fill=o.fill.c;S.style.stroke=o.stroke.c;S.style.sw=o.stroke.on?o.stroke.w:0;$('#oFill').value=o.fill.c;$('#oStroke').value=o.stroke.c;$('#oSw').value=unitShow(S.style.sw,'pt');
    const list=selObjs().filter(x=>x!==o&&x.type!=='image');if(list.length){list.forEach(x=>{x.fill={...o.fill};x.stroke={...o.stroke};});commit();toast('已套用樣式');}else toast('已吸取樣式');return;}
});
svg.addEventListener('pointermove',e=>{
  const raw=toDoc(e),p=snapP(raw);mouse=p;$('#sPos').textContent=unitOf()==='px'?`${Math.round(raw.x)}, ${Math.round(raw.y)}`:`${unitShow(raw.x)}, ${unitShow(raw.y)}`;
  const d=drag;if(!d){if(S.pen)drawOverlay();return;}
  if(d.mode==='pan'){S.panX=d.px+e.clientX-d.sx;S.panY=d.py+e.clientY-d.sy;render([]);return;}
  if(d.mode==='move'){let dx=p.x-d.p0.x,dy=p.y-d.p0.y;if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    if(!d.moved&&Math.hypot(dx,dy)*S.zoom<3)return;
    if(!d.moved&&d.alt){const ids=[],nn=[];d.orig.forEach(src=>{const n=clone(src);n.id=uid++;n.name=src.name.replace(/( 複本)+$/,'')+' 複本';S.objs.push(n);ids.push(n.id);nn.push(n);});fixClips(d.orig,nn);d.copied=true;d.full=true;regroup(S.objs.filter(o=>ids.includes(o.id)));d.orig=d.orig.map((src,i)=>({...clone(src),id:ids[i]}));S.sel=ids;}
    guides=[];if(!S.snap&&!S.noSmart&&d.bb&&!e.ctrlKey){const th=6/S.zoom,b=d.bb;let bx=null,by=null;
      for(const m of[b.x,b.x+b.w/2,b.x+b.w])for(const t of d.sn.xs){const dd=t-(m+dx);if(Math.abs(dd)<th&&(!bx||Math.abs(dd)<Math.abs(bx.d)))bx={d:dd,t};}
      for(const m of[b.y,b.y+b.h/2,b.y+b.h])for(const t of d.sn.ys){const dd=t-(m+dy);if(Math.abs(dd)<th&&(!by||Math.abs(dd)<Math.abs(by.d)))by={d:dd,t};}
      if(bx){dx+=bx.d;guides.push({x:bx.t});}if(by){dy+=by.d;guides.push({y:by.t});}
      if(d.sn.boxes){const r=aiSpacing({x0:b.x+dx,x1:b.x+b.w+dx,y0:b.y+dy,y1:b.y+b.h+dy},d.sn.boxes,th,!bx,!by);dx+=r.dx;dy+=r.dy;guides.push(...r.marks);}}
    d.moved=true;d.orig.forEach(src=>{const o=byId(src.id);if(o)translate(o,src,dx,dy);});if(d.full){d.full=false;render();}else if(d.orig.length>150&&liteMove(d,dx,dy)){drawOverlay();}else render(d.orig.map(q=>byId(q.id)).filter(Boolean));refreshProps();return;}
  if(d.mode==='rotate'){let a=(Math.atan2(raw.y-d.py,raw.x-d.px)-d.a0)*180/Math.PI;if(e.shiftKey)a=Math.round(a/15)*15;d.orig.forEach((src,i)=>{const o=byId(src.id);if(o)rotateAbout(o,src,d.boxes[i],d.px,d.py,a);});d.rot=a;d.moved=true;render(d.orig.map(q=>byId(q.id)).filter(Boolean));refreshProps();return;}
  if(d.mode==='mscale'){mscale(d,p,e);return;}
  if(d.mode==='resize'){const src=d.orig[0],o=byId(src.id),b=d.boxes[0],a=rad(b.rot),{hx,hy}=d,[lx,ly]=rotP(p.x,p.y,b.cx,b.cy,-a),ax=b.cx-hx*b.w/2,ay=b.cy-hy*b.h/2;
    let nw=hx?Math.max(.5,(lx-ax)*hx):b.w,nh=hy?Math.max(.5,(ly-ay)*hy):b.h;
    if(o.type==='text'&&src.vt&&src.bh&&hy&&!hx){/* 直排段落：拉上下＝改框高 */o.bh=Math.max(o.size,src.bh+(nh-b.h));if(hy<0){const f={start:1,middle:.5,end:0}[o.anchor||'start'];o.y=src.y-(o.bh-src.bh)*f;}else{const f={start:0,middle:.5,end:1}[o.anchor||'start'];o.y=src.y+(o.bh-src.bh)*f;}d.moved=true;render();refreshProps();return;}
    if(o.type==='text'&&src.bw&&hx&&!hy){areaResize(o,src,b,nw,hx);d.moved=true;render();refreshProps();return;}
    const prop=o.type==='text'||(hx&&hy&&(o.type==='image'?!e.shiftKey:e.shiftKey));
    if(prop){const s=hx&&hy?Math.max(nw/(b.w||1),nh/(b.h||1)):hx?nw/(b.w||1):nh/(b.h||1);nw=b.w*s;nh=b.h*s;}
    const[ncx,ncy]=rotP(ax+hx*nw/2,ay+hy*nh/2,b.cx,b.cy,a);setBox(o,src,b,{cx:ncx,cy:ncy,w:nw,h:nh});if(o.type!=='text')scaleLook(o,src,Math.sqrt(Math.abs(nw/(b.w||1)*nh/(b.h||1))));d.tf=b.rot?null:{sx:nw/(b.w||1)*100,sy:nh/(b.h||1)*100,p:{x:ax,y:ay}};d.moved=true;render();refreshProps();return;}
  if(d.mode==='marquee'){marq={x:Math.min(d.p0.x,raw.x),y:Math.min(d.p0.y,raw.y),w:Math.abs(raw.x-d.p0.x),h:Math.abs(raw.y-d.p0.y)};
    const hit=S.objs.filter(o=>V(o)&&!Lk(o)).filter(o=>{const b=aabb([o]);return b.x<=marq.x+marq.w&&b.x+b.w>=marq.x&&b.y<=marq.y+marq.h&&b.y+b.h>=marq.y&&marqHit(o,marq,b,d.geo||(d.geo=new Map()));}).map(o=>o.id);S.sel=expand([...new Set([...d.base,...hit])]);render([]);return;}
  if(d.mode==='node'){const n=d.o.subs[d.si].nodes[d.ni],dx=p.x-d.p0.x,dy=p.y-d.p0.y,s=d.src;Object.assign(n,{x:s.x+dx,y:s.y+dy,ix:s.ix+dx,iy:s.iy+dy,ox:s.ox+dx,oy:s.oy+dy});d.moved=true;render();return;}
  if(d.mode==='handle'){const n=d.o.subs[d.si].nodes[d.ni],k=d.w==='i'?['ix','iy','ox','oy']:['ox','oy','ix','iy'];n[k[0]]=p.x;n[k[1]]=p.y;
    if(e.altKey)n.t='c';else if(n.t==='s'){const len=Math.hypot(n[k[2]]-n.x,n[k[3]]-n.y),dl=Math.hypot(p.x-n.x,p.y-n.y)||1;n[k[2]]=n.x-(p.x-n.x)/dl*len;n[k[3]]=n.y-(p.y-n.y)/dl*len;}
    d.moved=true;render();return;}
  if(d.mode==='pen'){const n=d.n;if(Math.hypot(raw.x-n.x,raw.y-n.y)*S.zoom>3){n.ox=p.x;n.oy=p.y;n.ix=2*n.x-p.x;n.iy=2*n.y-p.y;n.t='s';}render();return;}
  if(d.mode==='pencil'){d.pts.push(raw);overlay.textContent='';overlay.append(sv('polyline',{points:d.pts.map(q=>q.x+','+q.y).join(' '),fill:'none',stroke:S.style.stroke,'stroke-width':Math.max(1/S.zoom,S.style.sw)}));return;}
  if(d.mode==='create'){const o=d.o;let w=p.x-d.p0.x,h=p.y-d.p0.y;
    if(S.tool==='rect'||S.tool==='ellipse'){if(e.shiftKey){const m=Math.max(Math.abs(w),Math.abs(h));w=Math.sign(w||1)*m;h=Math.sign(h||1)*m;}
      if(o.type==='rect'){o.x=Math.min(d.p0.x,d.p0.x+w);o.y=Math.min(d.p0.y,d.p0.y+h);o.w=Math.abs(w);o.h=Math.abs(h);}else{o.cx=d.p0.x+w/2;o.cy=d.p0.y+h/2;o.rx=Math.abs(w)/2;o.ry=Math.abs(h)/2;}}
    else if(S.tool==='line'){let x=p.x,y=p.y;if(e.shiftKey){const a=Math.round(Math.atan2(h,w)/(Math.PI/4))*(Math.PI/4),l=Math.hypot(w,h);x=d.p0.x+l*Math.cos(a);y=d.p0.y+l*Math.sin(a);}o.subs[0].nodes[1]=N(x,y);}
    else{let a=Math.atan2(h,w);if(e.shiftKey)a=-Math.PI/2;o.subs[0].nodes=polyNodes(d.p0.x,d.p0.y,Math.hypot(w,h),a);}
    render();return;}
});
function endDrag(){const d=drag;drag=null;guides=[];if(!d)return;
  if(d.mode==='pan'){svg.style.cursor=({select:'default',direct:'default',hand:'grab',text:'text'})[S.tool]||'crosshair';return;}
  if(d.mode==='marquee'){marq=null;render();buildLayers();buildProps();return;}
  if(d.mode==='pen'){hist=hist.slice(0,hi+1);hist.push({doc:docCopy(),sel:[...S.sel],objs:S.objs.map(clone)});hi=hist.length-1;render();return;}
  if(d.mode==='pencil'){if(d.pts.length>2){const pts=simplify(d.pts,2/S.zoom),o=newObj('path',{subs:[{closed:false,nodes:smoothNodes(pts)}]});o.fill.t='none';o.stroke.on=true;if(!S.style.sw)o.stroke.w=2;S.objs.push(o);S.sel=[o.id];}commit();return;}
  if(d.mode==='create'){const o=d.o,b=boxOf(o);if(b.w<2&&b.h<2){const s=Math.round(S.doc.w/6);if(o.type==='rect'){o.w=o.h=s;}else if(o.type==='ellipse'){o.rx=o.ry=s/2;o.cx+=s/2;o.cy+=s/2;}else if(S.tool==='line'){o.subs[0].nodes[1]=N(d.p0.x+s,d.p0.y);}else o.subs[0].nodes=polyNodes(d.p0.x,d.p0.y,s/2,-Math.PI/2);}
    S.sel=[o.id];commit();return;}
  if(d.mode==='move'&&!d.moved&&d.un){setSel(S.sel.filter(x=>!d.un.includes(x)));return;}
  if(d.mode==='move'&&d.moved&&d.orig[0]){const o=byId(d.orig[0].id),q=d.orig[0];if(o){/* 文字的外框是照 id 記的，複本會查到同一個，所以直接看位置 */if(o.type==='text')S.lastTf={dx:o.x-q.x,dy:o.y-q.y};else{const a=aabb([o]),b=aabb([q]);S.lastTf={dx:a.x-b.x,dy:a.y-b.y};}if(!d.copied)S.lastTf.mv=1;}}
  if(d.moved&&d.mode==='rotate'&&d.rot)S.lastTf={k:'rotT',v:{deg:d.rot},p:{x:d.px,y:d.py}};if(d.moved&&d.tf)S.lastTf={k:'sclT',v:{sx:d.tf.sx,sy:d.tf.sy},p:d.tf.p};
  if(d.moved)commit();}
svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag);
svg.addEventListener('dblclick',e=>{const raw=toDoc(e),ds=e.target.dataset||{};
  if(S.pen){const o=byId(S.pen);if(o&&o.subs[0].nodes.length>2)o.subs[0].nodes.pop();finishPen();return;}
  if(S.tool==='direct'){const ep=byId(S.edit);if(!ep)return;if(ds.n){const[si,ni]=ds.n.split(',').map(Number);toggleSmooth(ep,si,ni);commit();return;}
    const hit=nearestOnPath(ep,raw);if(hit&&hit.d<8/S.zoom){insertNode(ep,hit);commit();}return;}
  if(S.tool==='select'){const o=hitObj(e,raw);if(!o)return;if(o.type==='text'){const ta=$('#pText');if(ta){ta.focus();ta.select();}}else if(o.type==='path'){setTool('direct');}}});
svg.addEventListener('wheel',e=>{e.preventDefault();const r=svg.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top,z=clamp(S.zoom*Math.exp(-e.deltaY*.0015),.02,64);S.panX=cx-(cx-S.panX)*z/S.zoom;S.panY=cy-(cy-S.panY)*z/S.zoom;S.zoom=z;render([]);},{passive:false});

/* ---------- SVG 路徑解析（匯入用） ---------- */
function arcToCubic(x1,y1,rx,ry,phi,fa,fs,x2,y2){const sp=Math.sin(phi),cp=Math.cos(phi),dx=(x1-x2)/2,dy=(y1-y2)/2,x1p=cp*dx+sp*dy,y1p=-sp*dx+cp*dy;rx=Math.abs(rx);ry=Math.abs(ry);if(!rx||!ry)return[[x1,y1,x2,y2,x2,y2]];
  const lam=x1p*x1p/(rx*rx)+y1p*y1p/(ry*ry);if(lam>1){const s=Math.sqrt(lam);rx*=s;ry*=s;}
  const num=rx*rx*ry*ry-rx*rx*y1p*y1p-ry*ry*x1p*x1p,den=rx*rx*y1p*y1p+ry*ry*x1p*x1p,co=(fa===fs?-1:1)*Math.sqrt(Math.max(0,num/(den||1))),cxp=co*rx*y1p/ry,cyp=-co*ry*x1p/rx,cx=cp*cxp-sp*cyp+(x1+x2)/2,cy=sp*cxp+cp*cyp+(y1+y2)/2;
  const ang=(ux,uy,vx,vy)=>{const d=Math.hypot(ux,uy)*Math.hypot(vx,vy)||1;let a=Math.acos(clamp((ux*vx+uy*vy)/d,-1,1));if(ux*vy-uy*vx<0)a=-a;return a;};
  const th1=ang(1,0,(x1p-cxp)/rx,(y1p-cyp)/ry);let dth=ang((x1p-cxp)/rx,(y1p-cyp)/ry,(-x1p-cxp)/rx,(-y1p-cyp)/ry);if(!fs&&dth>0)dth-=2*Math.PI;else if(fs&&dth<0)dth+=2*Math.PI;
  const n=Math.max(1,Math.ceil(Math.abs(dth)/(Math.PI/2)-1e-9)),dl=dth/n,t=4/3*Math.tan(dl/4),out=[];
  const P=a=>[cx+rx*Math.cos(a)*cp-ry*Math.sin(a)*sp,cy+rx*Math.cos(a)*sp+ry*Math.sin(a)*cp],D=a=>[-rx*Math.sin(a)*cp-ry*Math.cos(a)*sp,-rx*Math.sin(a)*sp+ry*Math.cos(a)*cp];
  for(let i=0;i<n;i++){const a1=th1+i*dl,a2=a1+dl,s=P(a1),e=P(a2),ds=D(a1),de=D(a2);out.push([s[0]+t*ds[0],s[1]+t*ds[1],e[0]-t*de[0],e[1]-t*de[1],e[0],e[1]]);}return out;}
/* 弧線的兩個開關（0／1）後面常常不留空白（很多軟體存的精簡寫法 a.5.5 0 01.5-.5），先拆開再讀 */
function arcSpace(d){if(!/[aA]/.test(d))return d;return d.replace(/([aA])([^a-df-zA-DF-Z]*)/g,(m,c,t)=>{const N=/[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/y,F=/[\s,]*([01])/y,o=[];let p=0;for(;;){const a=[];for(let k=0;k<7;k++){const r=k===3||k===4?F:N;r.lastIndex=p;const q=r.exec(t);if(!q)break;a.push(q[1]);p=r.lastIndex;}if(a.length<7)break;o.push(a.join(' '));}return c+' '+o.join(' ')+' ';});}
function parseD(d){/* 遇到看不懂的字就停在那裡（瀏覽器也是這樣） */const bad=d.search(/[^\sMLHVCSQTAZmlhvcsqtaz0-9eE+\-.,]/);if(bad>=0)d=d.slice(0,bad);d=arcSpace(d);const tk=d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g)||[],subs=[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,lcx=null,lcy=null,lqx=null,lqy=null,cur=null;
  const num=()=>parseFloat(tk[i++]),has=()=>i<tk.length&&!/^[a-zA-Z]$/.test(tk[i]);
  const cubic=(c1x,c1y,c2x,c2y,ex,ey)=>{const l=cur.nodes[cur.nodes.length-1];l.ox=c1x;l.oy=c1y;const n=N(ex,ey);n.ix=c2x;n.iy=c2y;cur.nodes.push(n);x=ex;y=ey;};
  const line=(ex,ey)=>{cur.nodes.push(N(ex,ey));x=ex;y=ey;};
  const need=()=>{if(!cur){cur={closed:false,nodes:[N(x,y)]};subs.push(cur);sx=x;sy=y;}};
  while(i<tk.length){if(/^[a-zA-Z]$/.test(tk[i]))cmd=tk[i++];else if(!cmd)break;const rel=cmd===cmd.toLowerCase(),c=cmd.toUpperCase(),ox=rel?x:0,oy=rel?y:0;let keepC=false,keepQ=false;
    if(c==='M'){x=ox+num();y=oy+num();cur={closed:false,nodes:[N(x,y)]};subs.push(cur);sx=x;sy=y;cmd=rel?'l':'L';}
    else if(c==='Z'){if(cur){cur.closed=true;const f=cur.nodes[0],l=cur.nodes[cur.nodes.length-1];if(cur.nodes.length>1&&Math.hypot(f.x-l.x,f.y-l.y)<1e-6){f.ix=l.ix;f.iy=l.iy;cur.nodes.pop();}}x=sx;y=sy;cur=null;}
    else if(c==='L'){need();line(ox+num(),oy+num());}
    else if(c==='H'){need();line(ox+num(),y);}
    else if(c==='V'){need();line(x,oy+num());}
    else if(c==='C'){need();const a=[num(),num(),num(),num(),num(),num()];cubic(ox+a[0],oy+a[1],ox+a[2],oy+a[3],ox+a[4],oy+a[5]);lcx=ox+a[2];lcy=oy+a[3];keepC=true;}
    else if(c==='S'){need();const a=[num(),num(),num(),num()],c1x=lcx!=null?2*x-lcx:x,c1y=lcy!=null?2*y-lcy:y;cubic(c1x,c1y,ox+a[0],oy+a[1],ox+a[2],oy+a[3]);lcx=ox+a[0];lcy=oy+a[1];keepC=true;}
    else if(c==='Q'||c==='T'){need();let qx,qy;if(c==='Q'){qx=ox+num();qy=oy+num();}else{qx=lqx!=null?2*x-lqx:x;qy=lqy!=null?2*y-lqy:y;}const ex=ox+num(),ey=oy+num(),px=x,py=y;cubic(px+2/3*(qx-px),py+2/3*(qy-py),ex+2/3*(qx-ex),ey+2/3*(qy-ey),ex,ey);lqx=qx;lqy=qy;keepQ=true;}
    else if(c==='A'){need();const rx=num(),ry=num(),ph=num()*Math.PI/180,fa=num(),fs=num(),ex=ox+num(),ey=oy+num();arcToCubic(x,y,rx,ry,ph,!!fa,!!fs,ex,ey).forEach(q=>cubic(...q));x=ex;y=ey;}
    else{i++;}
    if(!keepC){lcx=lcy=null;}if(!keepQ){lqx=lqy=null;}
    if(i<tk.length&&!has()&&!/^[a-zA-Z]$/.test(tk[i]))break;}
  return subs.filter(s=>s.nodes.length>0);}
function cssHex(v){if(!v||v==='none')return null;const m=v.match(/rgba?\(([^)]+)\)/);if(!m)return/^#[0-9a-f]{6}$/i.test(v)?v:null;const a=m[1].split(/[, /]+/).map(parseFloat);if(a.length>3&&a[3]===0)return null;return'#'+a.slice(0,3).map(n=>clamp(Math.round(n),0,255).toString(16).padStart(2,'0')).join('');}
function importSVG(txt,fitIn){const docu=new DOMParser().parseFromString(txt,'image/svg+xml'),root=docu.documentElement;if(root.nodeName!=='svg')return toast('這不是有效的 SVG');
  const host=el('div');/* 放在隔離的地方，不然會吃到我們網頁自己的樣式（沒寫顏色的形狀會變淡灰色） */host.style.cssText='all:initial;position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none';const s=document.importNode(root,true);host.attachShadow({mode:'open'}).append(s);document.body.append(host);
  const vb=s.viewBox&&s.viewBox.baseVal,px=k=>{/* 寬高可能寫公分、點、em；沒寫或寫 % 就照 viewBox */const a=(s.getAttribute(k)||'').trim();if(!a||/%$/.test(a)||/e[mx]$/i.test(a)&&vb&&vb.width)return 0;try{return s[k].baseVal.value||0;}catch(e){return parseFloat(a)||0;}};let W=px('width'),H=px('height');const as=vb&&vb.width>0&&vb.height>0?vb.width/vb.height:0;if(!W&&!H){W=as?vb.width:1000;H=as?vb.height:1000;if(!as)try{/* 什麼大小都沒寫：照裡面的東西 */const b=s.getBBox();if(b.width>0&&b.height>0){W=Math.ceil(Math.max(1,b.x+b.width));H=Math.ceil(Math.max(1,b.y+b.height));}}catch(e){}}else if(!W)W=as?H*as:H;else if(!H)H=as?W/as:W;s.setAttribute('width',W);s.setAttribute('height',H);s.style.width=W+'px';s.style.height=H+'px';
  /* v482：漸層、剪裁、群組透明度、虛線、文字的位置和角度都會帶進來，做法在 shared/vecin.js */
  let ids=[],notes=new Set();try{const g=rabyVecIn.svgPrims(s);notes=g.notes;ids=rabyVecIn.build(g.prims,{text:'edit'}).ids;}catch(e){console.warn(e);host.remove();return toast('SVG 讀取失敗：'+e.message);}
  host.remove();if(!ids.length)return toast('SVG 裡沒有可以匯入的圖形');
  if(fitIn){render();fitObjs(ids,.62);}else if(S.objs.length===ids.length){S.doc.w=Math.round(W);S.doc.h=Math.round(H);}
  S.sel=ids;setTool('select');commit();fit();toast(`已匯入 ${ids.length} 個物件${notes.size?'（'+[...notes].join('、')+'）':''}`);}
function importImage(f){const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{const s=Math.min(1,S.doc.w/im.naturalWidth,S.doc.h/im.naturalHeight),w=im.naturalWidth*s,h=im.naturalHeight*s;const o=newObj('image',{x:(S.doc.w-w)/2,y:(S.doc.h-h)/2,w,h,href:rd.result});o.name=f.name;S.objs.push(o);S.sel=[o.id];setTool('select');commit();};im.src=rd.result;};rd.readAsDataURL(f);}
async function importFiles(files){for(const f of files){if(/\.(ai|pdf|ait|eps|epsf|ps)$/i.test(f.name)||f.type==='application/pdf'){toast('正在打開 '+f.name+'…');try{const old=S.doc;await rabyVecIn.openPdf(f);if(S.doc!==old)setFname(f.name);}catch(e){console.warn(e);toast(e.message);}}
    else if(/\.svg$/i.test(f.name)||f.type==='image/svg+xml'){const was=S.objs.length;importSVG(await f.text());if(!was&&!S.doc.fname)setFname(f.name);}else if(f.type.startsWith('image/'))(files._im=files._im||[]).push(f);}
  if(files._im)await aiPhotos(files._im,files._at);}
function setFname(n){n=String(n||'').replace(/\.[^.]+$/,'').trim().slice(0,80);S.doc={...S.doc,fname:n||undefined};if(hist[hi])hist[hi].doc.fname=S.doc.fname;autosave();if(!S.sel.length)buildProps();}

/* ---------- 匯出與存檔 ---------- */
function toSVG(bd,bl){bd=bd||curBoard();bl=+bl||0;const body=S.objs.filter(o=>V(o)&&!o.isMask).map(aiLe.P).map(o=>{const{tag,a}=spec(o);delete a['xml:space'];const cm=clipOf(o),W=x=>cm?`<g ${cm.om?'mask':'clip-path'}="url(#c${cm.id})"${o.blend&&o.blend!=='normal'?` style="mix-blend-mode:${o.blend}"`:''}>${x}</g>`:x;
    if(o.type==='text'){const b=tboxes.get(o.id);if(o.rot&&b)a.transform=`rotate(${R(o.rot)} ${R(b.x+b.width/2)} ${R(b.y+b.height/2)})`;a.style=(a.style?a.style+';':'')+'white-space:pre';}
    if(o.type==='image')a.href=o.href;
    const mk1=(a,nc)=>{const at=Object.keys(a).map(k=>`${k}="${esc(a[k])}"`).join(' ');
    if(o.type==='text'&&tpOf(o)){const q=tpAttr(o,tpOf(o));return(`<text ${at}><textPath href="#tp${o.id}" startOffset="${q.off}%"><tspan${q.dy?` dy="${R(q.dy)}"`:''}>${esc(o.text.replace(/\n/g,' '))}</tspan></textPath></text>`);}
    if(o.type==='text')return(`<text ${at}>${tSpanList(o).map(q=>`<tspan ${Object.entries(q.a).map(([k,v])=>k+'="'+v+'"').join(' ')}${aiRich.str(o,q,nc)}</tspan>`).join('')}</text>`);
    return(`<${tag} ${at}/>`);};
    return W((o.ap||[]).map(q=>mk1(apAttrs(a,q),1)).join('')+mk1(a)+(window.aiBrushSVG?aiBrushSVG(o):'')+(hasWp(o)?`<path d="${wpD(o)}" fill="${esc(wpPaint(o))}" fill-rule="nonzero"${o.opacity<1?` opacity="${o.opacity}"`:''}${a.transform?` transform="${a.transform}"`:''}/>`:'')+(window.aiDashSVG?aiDashSVG(o,a):'')+(typeof hasArrow==='function'&&hasArrow(o)?`<path d="${arrowD(o)}" fill="${esc(wpPaint(o))}" fill-rule="nonzero"${o.opacity<1?` opacity="${o.opacity}"`:''}${a.transform?` transform="${a.transform}"`:''}/>`:''));}).join('\n  ');
  const g=gradDefs();return`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${bd.w+bl*2}" height="${bd.h+bl*2}" viewBox="${bd.x-bl} ${bd.y-bl} ${bd.w+bl*2} ${bd.h+bl*2}">\n${g?'  <defs>'+g+'</defs>\n':''}${S.doc.bgOn?`  <rect x="${bd.x-bl}" y="${bd.y-bl}" width="${bd.w+bl*2}" height="${bd.h+bl*2}" fill="${S.doc.bg}"/>\n`:''}  ${body}\n</svg>\n`;}
/* v541 文件名稱 S.doc.fname（打開檔案時自動帶檔名，畫板屬性可以改），下載時用它取代 raby-ai */
function download(blob,name){if(S.doc.fname)name=String(name).replace(/^raby-ai(-(?=all|\d{8}|[^-]))?/,(m,d)=>S.doc.fname.replace(/[\\/:*?"<>|]/g,'_')+(d||'')).replace(/^(.+)-\1-/,'$1-');const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
function exportSVG(bd){if(!bd||!bd.w)bd=curBoard();download(new Blob([toSVG(bd)],{type:'image/svg+xml'}),`raby-ai-${bd.name?bd.name.replace(/[\\/:*?"<>|]/g,'')+'-':''}${stamp()}.svg`);}
function askScale(bd){return rabyChoose('匯出 PNG',[[1,'原尺寸',`${bd.w} × ${bd.h} 像素`],[2,'兩倍（推薦）',`${bd.w*2} × ${bd.h*2} 像素，印刷、高解析螢幕用`],[4,'四倍',`${bd.w*4} × ${bd.h*4} 像素，大圖輸出`]],{def:1,check:['透明背景（Logo、去背圖用，畫板底色不會輸出）',!S.doc.bgOn]}).then(r=>{if(!r)return null;S.pngClear=r.checked;return r.value;});}
async function exportPNG(bd,k){if(!bd||!bd.w)bd=curBoard();if(k==null)k=await askScale(bd);if(!k)return;const bgKeep=S.doc.bgOn;if(S.pngClear)S.doc.bgOn=false;let svgTxt;try{svgTxt=toSVG(bd);}finally{S.doc.bgOn=bgKeep;}const u=URL.createObjectURL(new Blob([svgTxt],{type:'image/svg+xml'})),im=new Image();
  im.onload=()=>{const c=document.createElement('canvas');c.width=Math.round(bd.w*k);c.height=Math.round(bd.h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?download(b,`raby-ai-${bd.name?bd.name.replace(/[\\/:*?"<>|]/g,'')+'-':''}${stamp()}.png`):toast('匯出失敗，尺寸可能太大'),'image/png');};
  im.onerror=()=>{URL.revokeObjectURL(u);toast('匯出 PNG 失敗');};im.src=u;}
const serialize=()=>JSON.stringify({app:'raby-ai',v:1,doc:S.doc,objs:S.objs});
function deserialize(txt){const d=JSON.parse(txt);if(d.app!=='raby-ai')throw new Error('不是 RiDEA AI 的專案檔');S.doc=d.doc;S.objs=d.objs;S.sel=[];S.curL=null;S.curB=0;S.edit=S.node=S.pen=null;uid=Math.max(0,...S.objs.map(o=>o.id))+1;hist=[];hi=-1;commit();fit();}
let saveT=0;
/* v57：自動存檔改存 IndexedDB（raby-auto 的 kv，key 'ai'）。以前存 localStorage，上限約 5MB，放一張大照片就默默存不進去 */
const aiIdb=(mode,fn)=>new Promise((res,rej)=>{const r=indexedDB.open('raby-auto',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>rej(r.error);r.onsuccess=()=>{const d=r.result,t=d.transaction('kv',mode),st=t.objectStore('kv');let out;fn(st,v=>{out=v;});t.oncomplete=()=>{d.close();res(out);};t.onerror=t.onabort=()=>{d.close();rej(t.error);};};});
let aiLoading=true,aiSaveWarned=false;
function autosave(){if(aiLoading)return;clearTimeout(saveT);saveT=setTimeout(()=>{let data;try{data=serialize();}catch(e){return;}
  aiIdb('readwrite',st=>st.put({ts:Date.now(),data},'ai')).then(()=>{try{localStorage.removeItem('raby_ai_auto');}catch(e){}}).catch(()=>{try{localStorage.setItem('raby_ai_auto',data);}catch(e){if(!aiSaveWarned){aiSaveWarned=true;toast('自動存檔沒有成功（檔案太大或這台電腦空間不夠）。請記得自己按儲存或匯出');}}});},1500);}


/* AI 連線在 shared/ai-connect.js */

/* ---------- 圖形庫、AI 畫圖、起始畫面 ---------- */
const SHAPES=[['愛心','M50 88C20 65 5 45 5 28C5 14 16 5 28 5C38 5 46 11 50 19C54 11 62 5 72 5C84 5 95 14 95 28C95 45 80 65 50 88Z'],['星星','M50 3L61 38H98L68 60 79 95 50 73 21 95 32 60 2 38H39Z'],['箭頭','M5 38H60V15L95 50 60 85V62H5Z'],['對話框','M10 10H90A8 8 0 0 1 98 18V62A8 8 0 0 1 90 70H45L25 90V70H10A8 8 0 0 1 2 62V18A8 8 0 0 1 10 10Z'],['打勾','M8 52L22 38 40 56 78 14 92 28 40 86Z'],['加號','M38 5H62V38H95V62H62V95H38V62H5V38H38Z'],['閃電','M58 3L15 55H45L38 97 85 42H54Z'],['水滴','M50 5C50 5 15 45 15 65A35 30 0 0 0 85 65C85 45 50 5 50 5Z'],['月亮','M70 8A45 45 0 1 0 92 70A36 36 0 0 1 70 8Z'],['雲','M25 80A20 20 0 0 1 22 40A28 28 0 0 1 75 35A22 22 0 0 1 78 80Z'],['地標','M50 97C50 97 15 55 15 37A35 35 0 0 1 85 37C85 55 50 97 50 97ZM50 22A15 15 0 1 0 50 52A15 15 0 1 0 50 22Z'],['標籤','M5 20A8 8 0 0 1 13 12H60L95 50 60 88H13A8 8 0 0 1 5 80ZM22 42A8 8 0 1 0 22 58A8 8 0 1 0 22 42Z']];
function fitObjs(ids,frac){const list=S.objs.filter(o=>ids.includes(o.id));if(!list.length)return;const b=aabb(list);if(!(b.w>0)&&!(b.h>0))return;const k=Math.min(S.doc.w*frac/(b.w||1),S.doc.h*frac/(b.h||1)),px=b.x+b.w/2,py=b.y+b.h/2;
  list.forEach(o=>{scaleAbout(o,clone(o),boxOf(o),px,py,k);if(o.stroke)o.stroke.w=Math.max(.2,o.stroke.w*k);if(o.fill&&o.fill.t==='pat'&&o.fill.ox!=null)o.fill={...o.fill,sc:(o.fill.sc||1)*k,ox:o.fill.ox*k,oy:o.fill.oy*k};});render();list.forEach(o=>translate(o,clone(o),S.doc.w/2-px,S.doc.h/2-py));}
function addShape(d,name){const o=newObj('path',{subs:parseD(d)});o.name=autoName(name);S.objs.push(o);render();fitObjs([o.id],.28);S.sel=[o.id];S.noWelcome=true;setTool('select');commit();}
/* v461：AI 當面動手做（shared/ai-live.js）。draw 是只給 AI 用的指令：每一塊都用同一個 200×200 座標（畫板正中間最大的正方形），不會被長方形畫板拉扁 */
const AI_TOOL={get cmds(){return CMDS;},name:c=>c==='draw'?'畫一塊形狀':(CMDS[c]&&CMDS[c].label)||'',extraIds:['draw'],
  core:['shape.add','text.add','object.set','object.delete','object.duplicate','object.order','object.align','objects.boolean','artboard.set','text.style','object.effect','fill.gradient'],
  sys:'你是資深向量插畫與標誌設計師，坐在使用者旁邊，直接操作向量軟體畫給他看。一步畫一塊，由下層畫到上層：先大塊的底和輪廓，再畫細節和亮面。主體的輪廓用 draw 畫出真正的外型（用 C、Q 曲線），不要只拿圓形和方塊拼；把手、煙、鬍鬚、線條這類用 draw 加 stroke、fill 給 none；重複的東西要一樣大、間距一樣。物件清單裡 order 越大越上層。座標 x、y 是中心點，單位是畫板寬、高的百分比；大小是百分比；顏色用 #RRGGBB。只是要改東西時，只動他說的那幾個物件，其他不要碰。設計規則：造型簡潔、好辨識，曲線平滑，左右對稱的東西座標要真的對稱；配色 2 到 4 個顏色、要協調；構圖置中，四周留 10% 以上；有字的話字不要疊在一起，和底色對比要明顯；新的圖案用 5 到 20 步。',
  extra:['draw：畫一塊自由形狀。參數：d（SVG path 的 d，整個畫面是 0 到 200 的正方形，中心是 100,100，左上角 0,0，Y 向下；每一塊直接畫在它最後該在的位置）, fill（#RRGGBB 或 none）, stroke, strokeW（畫板寬的%）, opacity, name。例：一個杯子＝杯身 d:"M50 80 L56 140 Q58 152 70 152 L110 152 Q122 152 124 140 L130 80 Z"；把手 d:"M127 92 C158 88 158 132 124 130" 加 stroke、strokeW:3、fill:none；一縷煙 d:"M78 70 C70 60 86 54 78 42"'],
  exec(c,a){S.aiHold=true;S.noWelcome=true;let r;try{if(c==='draw'){const subs=parseD(String(a.d||''));if(!subs.length)throw new Error('d 讀不懂');const o=newObj('path',{subs}),W=S.doc.w,k=Math.min(W,S.doc.h)/200,cx=W/2,cy=S.doc.h/2;mapSubs(o,o,(x,y)=>[cx+(x-100)*k,cy+(y-100)*k]);S.objs.push(o);styleOf(o,{...a,fill:a.fill||(a.stroke?'none':'#111111'),stroke:a.stroke||'none'});if(a.name)o.name=String(a.name).slice(0,30);S.sel=[o.id];render();}
      else{if(c==='shape.add'){const k=a.kind||'rect';if(!['rect','ellipse','line','polygon','star'].includes(k)&&!SHAPES.some(x=>x[0]===k))throw new Error('沒有「'+k+'」這種形狀，改用 draw 自己畫');if(!a.stroke&&k!=='line')a.stroke='none';}r=runCmd(c,a);}}catch(e){S.aiHold=false;throw e;}
    if(r&&typeof r.then==='function')return r.finally(()=>{S.aiHold=false;});S.aiHold=false;return r;},
  ids:()=>S.objs.map(o=>o.id),summary:()=>docSummary(),
  box(id){const o=byId(id);if(!o)return null;const b=aabb([o]),r=svg.getBoundingClientRect();return{x:r.left+S.panX+b.x*S.zoom,y:r.top+S.panY+b.y*S.zoom,w:b.w*S.zoom,h:b.h*S.zoom};},
  op(id,v){const o=byId(id);if(!o)return 0;if(v!=null){o.opacity=v;render();}return o.opacity==null?1:o.opacity;},
  shot(){const bd=curBoard(),k=Math.min(4,1000/Math.max(bd.w,bd.h)),c=mkC(Math.max(1,Math.round(bd.w*k)),Math.max(1,Math.round(bd.h*k))),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    return new Promise(res=>{const u=URL.createObjectURL(new Blob([toSVG(bd)],{type:'image/svg+xml'})),im=new Image();im.onload=()=>{x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c);};im.onerror=()=>{URL.revokeObjectURL(u);res(null);};im.src=u;});},
  texts(){const bd=curBoard();return S.objs.filter(o=>o.type==='text'&&V(o)&&(o.opacity==null||o.opacity>.2)).map(o=>{const b=aabb([o]),f=o.fill&&o.fill.t==='solid'&&hexOk(o.fill.c,null),c=f&&parseInt(f.slice(1),16);return{id:o.id,name:o.name,text:o.text,x:(b.x-bd.x)/bd.w,y:(b.y-bd.y)/bd.h,w:b.w/bd.w,h:b.h/bd.h,size:o.size/bd.w,rgb:f?[c>>16,c>>8&255,c&255]:null,outline:o.stroke.on};});},
  refresh(){render();buildLayers();buildProps();showWelcome();},commit(n){S.aiHold=false;S.noWelcome=true;if(S.tool!=='select')setTool('select');S._lbl=n;commit();},doc:()=>{const c=CMDS['document.list'];return c?(c.run({}).result.find(x=>x.current)||{}).id:0;}};
const mkC=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
async function aiDraw(prompt){if(!aiReady())throw aiNeed();S.noWelcome=true;showWelcome();const back=()=>{if(!S.objs.length){S.noWelcome=false;showWelcome();}};let r;try{r=await rabyLive.run(AI_TOOL,prompt,{fresh:!S.objs.length});}catch(e){back();throw e;}if(!r.ok)back();return r;}
/* ---------- 範例作品（v29）：學 RA 給的參考的「手法」（半調網點、包浩斯幾何、刻度介面、放射扭曲線條），
   全部用程式自己算出來，匯入後每一塊都是可以改的向量。 ---------- */
const f1=v=>Math.round(v*10)/10;
const dot=(x,y,r)=>`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}"/>`;/* v53：每個網點是自己的圓（整組放在群組裡，點兩下進群組可以單獨改） */
const svgWrap=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
function seeded(n){let s=n;return()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};}
const EXAMPLES=[
 ['半調漫波',()=>{let d='';const C=[[300,330],[770,720]];for(let r=14;r<780;r+=17){const n=Math.max(6,Math.round(2*Math.PI*r/17));for(let i=0;i<n;i++){const a=i/n*Math.PI*2,x=540+r*Math.cos(a),y=540+r*Math.sin(a);if(x<-10||y<-10||x>1090||y>1090)continue;const g=C.reduce((s,[cx,cy])=>s+Math.exp(-((x-cx)**2+(y-cy)**2)/(250*250)),0);const rr=7.6*Math.pow(Math.min(1,g),.75);if(rr>.7)d+=dot(x,y,rr);}}
   return{w:1080,h:1080,bg:'#ffffff',body:`<g fill="#111111">${d}</g>`};}],
 ['半調星芒',()=>{const st=[[330,330,270],[180,600,120],[790,330,150],[900,215,95],[640,830,180]];let d='';const sp=17;
   for(let y=sp/2;y<1080;y+=sp)for(let x=sp/2;x<1080;x+=sp){let v=0;for(const[cx,cy,s]of st){const q=Math.pow(Math.abs(x-cx)/s,2/3)+Math.pow(Math.abs(y-cy)/s,2/3);v=Math.max(v,1-q);}const rr=8.2*Math.min(1,v*1.5);if(rr>.8)d+=dot(x,y,rr);}
   return{w:1080,h:1080,bg:'#f4f1ea',body:`<g fill="#161616">${d}</g>`};}],
 ['刻度介面',()=>{const cx=-300,cy=540,R=760;const A0=Math.acos((0-cx)/R)*0+Math.asin(540/R)*.98,ax=a=>f1(cx+R*Math.cos(a)),ay=a=>f1(cy+R*Math.sin(a));let b=`<path d="M${ax(-A0)} ${ay(-A0)}A${R} ${R} 0 0 1 ${ax(A0)} ${ay(A0)}" fill="none" stroke="#cfcfcf" stroke-width="2"/>`;
   [-2,-1,0,1,2].forEach(k=>{const a=k*0.36,x=cx+R*Math.cos(a),y=cy+R*Math.sin(a);b+=`<circle cx="${f1(x)}" cy="${f1(y)}" r="${k?6:8}" fill="${k?'#c4c4c4':'#222222'}"/>`;
     if(k)b+=`<text x="${f1(x+44)}" y="${f1(y+22)}" font-family="Georgia,serif" font-size="64" fill="#d2d2d2">0${k+3}</text>`;});
   b+=`<text x="${cx+R+70}" y="585" font-family="Arial Black,Arial,sans-serif" font-size="150" font-weight="700" fill="#2b2b2b">03</text>`;
   b+=`<text x="${cx+R+360}" y="512" font-family="Noto Sans TC,Microsoft JhengHei,sans-serif" font-size="34" font-weight="700" fill="#2b2b2b">品牌識別</text>`;
   b+=`<text x="${cx+R+360}" y="560" font-family="Noto Sans TC,Microsoft JhengHei,sans-serif" font-size="28" fill="#7a7a7a">一致的視覺</text><text x="${cx+R+360}" y="600" font-family="Noto Sans TC,Microsoft JhengHei,sans-serif" font-size="28" fill="#7a7a7a">讓人一眼認出你</text>`;
   b+=`<text x="70" y="110" font-family="Georgia,serif" font-size="44" fill="#2b2b2b" letter-spacing="8">RABY</text><path d="M960 70L1010 120M1010 70L960 120" stroke="#2b2b2b" stroke-width="3" fill="none"/>`;
   b+=`<path d="M720 1000H820" stroke="#bdbdbd" stroke-width="2" fill="none"/><text x="840" y="1010" font-family="Arial,sans-serif" font-size="26" fill="#444444">Design by RABY</text>`;
   return{w:1080,h:1080,bg:'#efefef',body:b};}],
 ['包浩斯半圓',()=>{const rnd=seeded(7),cols=5,rows=6,c=150,ox=(1080-cols*c)/2,oy=(1350-rows*c)/2,r=c/2-4;let b='',blk='';
   const half=(x,y,dir)=>{const cx=x+c/2,cy=y+c/2;if(dir==='l')return`M${cx} ${cy-r}A${r} ${r} 0 0 0 ${cx} ${cy+r}Z`;if(dir==='r')return`M${cx} ${cy-r}A${r} ${r} 0 0 1 ${cx} ${cy+r}Z`;if(dir==='u')return`M${cx-r} ${cy}A${r} ${r} 0 0 1 ${cx+r} ${cy}Z`;return`M${cx-r} ${cy}A${r} ${r} 0 0 0 ${cx+r} ${cy}Z`;};
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const x=ox+i*c,y=oy+j*c;
     if(i===0&&j===1){b+=`<path d="${half(x,y,'u')}" fill="#b5653a"/><path d="${half(x,y+6,'d')}" fill="#b5653a"/>`;continue;}
     if(i===2&&j===3){b+=`<circle cx="${x+c/2}" cy="${y+c/2}" r="${r}" fill="#ffffff"/><path d="M${x+c/2-r} ${y+c/2}H${x+c/2+r}" stroke="#e8e2d6" stroke-width="5" fill="none"/>`;continue;}
     const p=rnd(),P2=(a,b)=>`<path d="${a}"/><path d="${b}"/>`;if(p<.5){blk+=P2(half(x-6,y,'l'),half(x+6,y,'r'));}else{blk+=P2(half(x,y-6,'u'),half(x,y+6,'d'));}}
   return{w:1080,h:1350,bg:'#e8e2d6',body:`<g fill="#121212">${blk}</g>`+b};}],
 ['放射彎線',()=>{const cx=540,cy=470,N=34;let d='';
   for(let i=0;i<N;i++){const a1=i/N*Math.PI*2,a2=a1+Math.PI*2/N*(.42+.2*Math.sin(i*1.7));const P=(a,rx,ry)=>[cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
     const E=(a)=>{const dx=Math.cos(a),dy=Math.sin(a)*1.27;let t=1e9;if(dx>0)t=Math.min(t,(1080-cx)/dx);if(dx<0)t=Math.min(t,-cx/dx);if(dy>0)t=Math.min(t,(1350-cy)/dy);if(dy<0)t=Math.min(t,-cy/dy);return[cx+dx*t,cy+dy*t];};const [x1,y1]=P(a1,150,62),[x2,y2]=P(a2,150,62),[X1,Y1]=E(a1+.18),[X2,Y2]=E(a2+.22),[q1x,q1y]=P(a1-.32,520,560),[q2x,q2y]=P(a2-.28,520,560);
     const cor=(Math.abs(X1-X2)>1&&Math.abs(Y1-Y2)>1)?`L${(Math.abs(X1)<1||Math.abs(X2)<1)?0:1080} ${(Math.abs(Y1)<1||Math.abs(Y2)<1)?0:1350}`:'';d+=`<path d="M${f1(x1)} ${f1(y1)}Q${f1(q1x)} ${f1(q1y)} ${f1(X1)} ${f1(Y1)}${cor}L${f1(X2)} ${f1(Y2)}Q${f1(q2x)} ${f1(q2y)} ${f1(x2)} ${f1(y2)}Z"/>`;}
   return{w:1080,h:1350,bg:'#2853a3',body:`<g fill="#e8476b">${d}</g><ellipse cx="${cx}" cy="${cy+4}" rx="150" ry="62" fill="#2853a3"/>`};}],
 ['幾何色塊',()=>{const C=['#d8432c','#f2b632','#1f4e9c','#151515','#f1ece1'],rnd=seeded(21),n=3,s=300,o=90;let b='';
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=o+i*s,y=o+j*s,bg=C[Math.floor(rnd()*4)];let fg=C[Math.floor(rnd()*5)];if(fg===bg)fg='#f1ece1';b+=`<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${bg}"/>`;const t=Math.floor(rnd()*4);
     if(t===0)b+=`<circle cx="${x+s/2}" cy="${y+s/2}" r="${s*.36}" fill="${fg}"/>`;
     else if(t===1){const cx=[x,x+s][Math.floor(rnd()*2)],cy=[y,y+s][Math.floor(rnd()*2)];b+=`<path d="M${cx} ${cy}L${cx===x?x+s:x} ${cy}A${s} ${s} 0 0 ${(cx===x)===(cy===y)?1:0} ${cx} ${cy===y?y+s:y}Z" fill="${fg}"/>`;}
     else if(t===2)b+=`<path d="M${x} ${y+s}A${s/2} ${s/2} 0 0 1 ${x+s} ${y+s}Z" fill="${fg}"/>`;
     else b+=`<path d="M${x} ${y}L${x+s} ${y+s}L${x} ${y+s}Z" fill="${fg}"/>`;}
   return{w:1080,h:1080,bg:'#f1ece1',body:b};}],
 ['同心波紋',()=>{let b='';for(let k=0;k<22;k++){const r=24+k*22;b+=`<circle cx="${f1(470+k*3.2)}" cy="540" r="${r}" fill="none" stroke="#151515" stroke-width="4"/>`;}
   for(let k=0;k<17;k++){const r=24+k*22;b+=`<circle cx="${f1(640-k*2)}" cy="${f1(560+k*1.5)}" r="${r}" fill="none" stroke="#ff5a36" stroke-width="3"/>`;}
   return{w:1080,h:1080,bg:'#f6f3ee',body:b};}],
 ['網點漸層',()=>{let d='';const sp=20;for(let j=-60;j<60;j++)for(let i=-60;i<60;i++){const x=540+(i-j)*sp*.7071,y=540+(i+j)*sp*.7071;if(x<-10||y<-10||x>1090||y>1090)continue;const t=Math.min(1,Math.max(0,(x+y-200)/1700));const rr=sp*.62*Math.pow(t,1.3);if(rr>.7)d+=dot(x,y,rr);}
   return{w:1080,h:1080,bg:'#141414',body:`<g fill="#ff4d2e">${d}</g>`};}]
];
const exCache=new Map();function exSpec(i){if(!exCache.has(i))exCache.set(i,EXAMPLES[i][1]());return exCache.get(i);}
function applyExample(i){const e=exSpec(i);S.objs=[];S.sel=[];S.doc={w:e.w,h:e.h,bg:e.bg,bgOn:true};S.noWelcome=true;showWelcome();importSVG(svgWrap(e.w,e.h,e.body),false);S.doc.bg=e.bg;S.doc.bgOn=true;commit();fit();toast('已開啟範例「'+EXAMPLES[i][0]+'」。每一塊都可以點選改顏色、拉形狀');}
function showWelcome(force){const w=$('#welcome');if(!w)return;if(S.objs.length)S.noWelcome=true;/* v584 做過東西之後全部刪掉，不再跳出開新檔案 */w.style.display=(force||(!S.objs.length&&!S.noWelcome))?'grid':'none';}
(function initAIUI(){
  const ex=$('#wEx');if(ex)EXAMPLES.forEach(([n],i)=>{const b=el('button','exB');b.title='開啟範例「'+n+'」（會取代目前畫板，可復原）';const im=el('img');im.alt=n;b.append(im,el('span','tn',n));b.onclick=()=>{if(S.objs.length){rabyConfirm('會取代目前畫板上的東西（可以按復原找回來），要繼續嗎？',{ok:'開啟範例'}).then(y=>{if(y)applyExample(i);});return;}applyExample(i);};ex.append(b);
    setTimeout(()=>{const e=exSpec(i);im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgWrap(e.w,e.h,`<rect width="${e.w}" height="${e.h}" fill="${e.bg}"/>`+e.body));},20+i*20);});
  const g=$('#wTpl');SHAPES.forEach(([n,d])=>{const b=el('button');b.title=n;b.innerHTML='<svg viewBox="0 0 100 100" width="34" height="34"><path d="'+d+'" fill="currentColor" fill-rule="evenodd"/></svg>';b.onclick=()=>{addShape(d,n);};g.append(b);});
  const go=()=>{const p=$('#wPrompt').value.trim();if(!p)return toast('請先描述你要畫什麼');aiRun($('#wGo'),()=>aiDraw(p));};
  $('#wGo').onclick=go;$('#wPrompt').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  const hide=()=>{S.noWelcome=true;showWelcome();};$('#wOpen').onclick=()=>{hide();$('#fImp').click();};$('#wBlank').onclick=hide;$('#wClose').onclick=hide;
  /* 開新檔案：一排常用尺寸，照比例畫個小框，點了就開好 */
  {const G=$('#wNew'),tile=(w,h,n,sub,f)=>{const b=el('button'),k=44/Math.max(w,h),i=el('i');i.style.cssText='width:'+Math.max(12,w*k)+'px;height:'+Math.max(12,h*k)+'px';const x=el('span','bx');x.append(i);b.append(x,el('b','',n),el('span','',sub));b.onclick=f;G.append(b);return i;};
    [['商標',1000,1000,96,'1000×1000'],['名片',1063,638,300,'9×5.4 公分'],['貼文',1080,1080,96,'1080×1080'],['限動',1080,1920,96,'1080×1920'],['A5 傳單',1748,2480,300,'14.8×21 公分'],['A4',2480,3508,300,'21×29.7 公分']].forEach(([n,w,h,p,sub])=>tile(w,h,n,sub,()=>{hide();S.curB=0;S.objs=[];S.sel=[];S.doc={w,h,unit:p===300?'mm':'px',bg:'#ffffff',bgOn:true,ppi:p};S._lbl='開新檔案';commit();fit();}));
    tile(1,1,'自訂','寬高、單位',()=>$('#bNew').click()).textContent='＋';tile(1.5,1,'印刷廠','健豪、藍格…',()=>$('#nShop')&&$('#nShop').click()).textContent='出血';}
  $('#bTpl').onclick=()=>showWelcome(true);$('#bAI').onclick=()=>openAI();
})();

/* ---------- 指令系統：畫面按鈕、AI、外部程式共用 ---------- */
const CMDS={};function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
const numv=(v,lo,hi,d)=>{v=+v;return isFinite(v)?clamp(v,lo,hi):d;},hexOk=(v,d)=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:d;
function cmdObj(a){const v=a&&a.object;if(v==null||v==='selected'){const o=selObjs()[0];if(!o)throw new Error('沒有選取物件');return o;}const o=byId(+v)||S.objs.find(x=>x.name===v);if(!o)throw new Error('找不到物件 '+v);return o;}
function styleOf(o,a){if(o.type==='image')return;
  if(a.fill==='none')o.fill.t='none';else if(a.fill){o.fill.c=hexOk(a.fill,o.fill.c);if(o.fill.t==='none')o.fill.t='solid';}
  if(a.fill2){o.fill.c2=hexOk(a.fill2,o.fill.c2);o.fill.t=a.gradient==='rad'?'rad':'lin';}else if(a.gradient==='solid')o.fill.t='solid';if(a.angle!=null)o.fill.a=numv(a.angle,0,360,0);
  if(a.stroke==='none')o.stroke.on=false;else if(a.stroke){o.stroke.c=hexOk(a.stroke,o.stroke.c);o.stroke.on=true;}
  if(a.strokeW!=null){const w=numv(a.strokeW,0,20,0);if(w>0){o.stroke.w=w/100*S.doc.w;o.stroke.on=true;}else o.stroke.on=false;}
  if(a.opacity!=null)o.opacity=numv(a.opacity,0,1,1);}
function placeObj(o,a){render();const W=S.doc.w,H=S.doc.h;let b=aabb([o]);
  if(a.w!=null||a.h!=null){const k=a.w!=null?numv(a.w,.2,400,20)/100*W/(b.w||1):numv(a.h,.2,400,20)/100*H/(b.h||1);if(isFinite(k)&&k>0){scaleAbout(o,clone(o),boxOf(o),b.x+b.w/2,b.y+b.h/2,k);render();b=aabb([o]);}}
  if(a.x!=null||a.y!=null){const tx=a.x!=null?numv(a.x,-50,150,50)/100*W:b.x+b.w/2,ty=a.y!=null?numv(a.y,-50,150,50)/100*H:b.y+b.h/2;translate(o,clone(o),tx-(b.x+b.w/2),ty-(b.y+b.h/2));}
  if(a.rot!=null){render();const bb=boxOf(o);rotateAbout(o,clone(o),bb,bb.cx,bb.cy,numv(a.rot,-360,360,0)-(o.type==='path'?0:o.rot));}
  if(a.name)o.name=String(a.name).slice(0,30);}
reg('example.open','開啟範例作品（會取代目前畫板，可復原）','name（'+EXAMPLES.map(x=>x[0]).join('、')+'）',a=>{const i=EXAMPLES.findIndex(x=>x[0]===a.name);if(i<0)throw new Error('沒有這個範例：'+a.name);applyExample(i);});
reg('export.png','匯出 PNG 圖片','scale（倍數，預設 1）, clear（true＝透明背景）, all（true＝每個畫板各一張）',a=>{a=a||{};const k=+a.scale||1,keep=S.pngClear;S.pngClear=!!a.clear;const run=b=>Promise.resolve(exportPNG(b,k)).finally(()=>{S.pngClear=keep;});return a.all?Promise.all(boardsAll().map(b=>{S.pngClear=!!a.clear;return run(b);})):run(curBoard());});
reg('export.svg','匯出 SVG 向量檔','all（true＝每個畫板各一個檔）',a=>{if(a&&a.all)boardsAll().forEach(b=>exportSVG(b));else exportSVG(curBoard());});
reg('export.pdf','匯出 PDF（形狀是向量，文字圖片轉 300dpi）','all（true＝每個畫板一頁）, bleed（出血 mm，印刷用 3）, marks（true＝加裁切線）, cmyk（true＝顏色轉成印刷四色）',a=>exportPDF(a&&a.all?'all':undefined,{bleed:+(a&&a.bleed)||0,marks:!!(a&&a.marks),cmyk:!!(a&&a.cmyk)}));
reg('export.ai','存成 .ai（內容是 PDF 格式，Illustrator 可以開）','cmyk, bleed（mm）, board（true＝只存目前畫板）, noDownload',async a=>({nocommit:true,result:await exportAI({quiet:true,...a})}));
reg('export.eps','存成 .eps（目前畫板；文字變外框、半透明變圖片）','cmyk, bleed（mm）, noDownload',async a=>({nocommit:true,result:await exportEPS(null,{quiet:true,...a})}));
reg('shape.add','新增形狀','kind（rect、ellipse、line、polygon、star，或圖形庫：'+SHAPES.map(x=>x[0]).join('、')+'）, x, y（中心點，畫板百分比）, w（寬度佔畫板百分比）, h（只有 rect 和 ellipse 會用到，高度佔畫板百分比）, fill, stroke, strokeW（線寬佔畫板寬度百分比）, radius（矩形圓角 0-50）, sides（多邊形或星形的角數）, rot, opacity',a=>{let o;const k=a.kind||'rect',lib=SHAPES.find(x=>x[0]===k),hr=(a.h&&a.w)?(a.h*S.doc.h)/(a.w*S.doc.w):1;
  if(lib)o=newObj('path',{subs:parseD(lib[1])});else if(k==='ellipse')o=newObj('ellipse',{cx:50,cy:50,rx:50,ry:50*hr});else if(k==='line'){o=newObj('path',{subs:[{closed:false,nodes:[N(0,50),N(100,50)]}]});o.fill.t='none';o.stroke.on=true;}
  else if(k==='polygon'||k==='star'){const s0=S.sides,st=S.star;S.sides=clamp(Math.round(+a.sides||5),3,40);S.star=k==='star';o=newObj('path',{subs:[{closed:true,nodes:polyNodes(50,50,50,-Math.PI/2)}]});S.sides=s0;S.star=st;}
  else o=newObj('rect',{x:0,y:0,w:100,h:100*hr,r:clamp(+a.radius||0,0,50)*Math.min(1,hr)});
  o.name=autoName(lib?k:({rect:'矩形',ellipse:'橢圓',line:'線段',polygon:'多邊形',star:'星形'})[k]||'形狀');S.objs.push(o);styleOf(o,a);placeObj(o,Object.assign({w:20,x:50,y:50},a,{h:undefined}));S.sel=[o.id];});
reg('text.add','新增文字','text, x, y（中心點百分比）, size（字高佔畫板寬度百分比）, fill, weight（400、700、900）',a=>{const o=newObj('text',{x:0,y:0,text:String(a.text||'文字').slice(0,200),font:FONTS[0][1],size:numv(a.size,1,60,8)/100*S.doc.w,weight:+a.weight>=800?'900':+a.weight===400?'400':'700',anchor:'middle'});o.stroke.on=false;S.objs.push(o);styleOf(o,a);placeObj(o,{x:a.x==null?50:a.x,y:a.y==null?50:a.y,rot:a.rot});S.sel=[o.id];});
reg('path.add','用 SVG 路徑資料新增自訂形狀','d（SVG path 的 d 字串，座標範圍 0 到 100，代表畫板的百分比）, fill, stroke, strokeW, opacity',a=>{const subs=parseD(String(a.d||''));if(!subs.length)throw new Error('路徑資料讀不懂');const o=newObj('path',{subs});mapSubs(o,o,(x,y)=>[x/100*S.doc.w,y/100*S.doc.h]);S.objs.push(o);styleOf(o,a);if(a.name)o.name=String(a.name).slice(0,30);S.sel=[o.id];});
reg('object.set','修改物件的位置、大小、顏色、文字','object（物件 id）, x, y, w（寬度百分比，會等比例縮放）, rot, fill（#RRGGBB 或 none）, fill2（漸層第二色）, gradient（lin、rad、solid）, stroke（#RRGGBB 或 none）, strokeW, opacity, name；文字另有 text, size；矩形另有 radius',a=>{const o=cmdObj(a);styleOf(o,a);if(o.type==='text'){if(a.text!=null)o.text=String(a.text).slice(0,200);if(a.size!=null)o.size=numv(a.size,1,60,8)/100*S.doc.w;if(a.weight!=null)o.weight=+a.weight>=800?'900':+a.weight===400?'400':'700';}if(o.type==='rect'&&a.radius!=null)o.r=numv(a.radius,0,50,0)/100*Math.min(o.w,o.h)*2;placeObj(o,a);});
reg('object.delete','刪除物件','object',a=>{const o=cmdObj(a);S.objs=S.objs.filter(x=>x!==o);S.sel=S.sel.filter(i=>i!==o.id);if(S.edit===o.id)S.edit=null;});
reg('object.duplicate','複製物件','object',a=>{const o=cmdObj(a),n=clone(o);n.id=uid++;n.name=o.name.replace(/( 複本)+$/,'')+' 複本';delete n.g;translate(n,clone(n),S.doc.w*.03,S.doc.w*.03);S.objs.push(n);S.sel=[n.id];});
reg('object.order','調整物件上下順序','object, to（top、bottom、up、down）',a=>{const o=cmdObj(a),i=S.objs.indexOf(o);S.objs.splice(i,1);const j=a.to==='top'?S.objs.length:a.to==='bottom'?0:a.to==='up'?Math.min(S.objs.length,i+1):Math.max(0,i-1);S.objs.splice(j,0,o);});
reg('object.align','把物件對齊畫板','object, how（left、center、right、top、middle、bottom）',a=>{const o=cmdObj(a);render();const b=aabb([o]),W=S.doc.w,H=S.doc.h,h=a.how;let dx=0,dy=0;if(h==='left')dx=-b.x;else if(h==='center')dx=W/2-(b.x+b.w/2);else if(h==='right')dx=W-(b.x+b.w);else if(h==='top')dy=-b.y;else if(h==='middle')dy=H/2-(b.y+b.h/2);else if(h==='bottom')dy=H-(b.y+b.h);else throw new Error('how 不正確');translate(o,clone(o),dx,dy);});
reg('objects.boolean','兩個形狀做聯集、相減、交集','a（下層主體的 id）, b（上層的 id）, op（or＝聯集、sub＝a 減去 b、and＝交集）',a=>{const A=byId(+a.a),B=byId(+a.b);if(!A||!B)throw new Error('找不到物件');if(!['or','sub','and'].includes(a.op))throw new Error('op 不正確');const fa=boolShape(A),fb=boolShape(B);if(!fa||!fb)throw new Error('只有形狀可以運算（文字先轉成外框）');const res=rabyBool.make([fa,fb]).run(a.op==='or'?q=>q[0]||q[1]:a.op==='sub'?q=>q[0]&&!q[1]:q=>q[0]&&q[1]);if(!res.length)throw new Error('運算後沒有剩下形狀');const base=loopsToObj(A,res);base.id=A.id;base.name=A.name;S.objs=S.objs.filter(o=>o!==B).map(o=>o===A?base:o);S.sel=[base.id];});
reg('artboard.set','設定畫板','w, h（像素）, bg（背景色）, transparent（true、false）',a=>{if(a.w!=null)S.doc.w=Math.round(numv(a.w,16,20000,S.doc.w));if(a.h!=null)S.doc.h=Math.round(numv(a.h,16,20000,S.doc.h));if(a.bg)S.doc.bg=hexOk(a.bg,S.doc.bg);if(a.transparent!=null)S.doc.bgOn=!a.transparent;});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);const r=c.run(args&&typeof args==='object'?args:{});render();return r;}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,60)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){S.noWelcome=true;if(S.tool!=='select')setTool('select');commit();}return{ok,fail};}
function docSummary(){render();const W=S.doc.w,H=S.doc.h,r=v=>Math.round(v*10)/10;return{artboard:{w:W,h:H,bg:S.doc.bg},selected:S.sel,objects:S.objs.map((o,i)=>{const b=aabb([o]);return Object.assign({id:o.id,order:i,name:o.name,type:o.type,x:r((b.x+b.w/2)/W*100),y:r((b.y+b.h/2)/H*100),w:r(b.w/W*100),h:r(b.h/H*100)},o.type!=='image'?{fill:o.fill.t==='none'?'none':o.fill.c,stroke:o.stroke.on?o.stroke.c:'none'}:{},o.type==='text'?{text:o.text}:{});})};}
async function aiCommand(text){return rabyLive.run(AI_TOOL,text,{fresh:!S.objs.length});}
(function(){const go=()=>{const t=$('#aiCmd').value.trim();if(!t)return toast('先打你想怎麼改');aiRun($('#aiCmdGo'),async()=>{const r=await aiCommand(t);if(r.ok&&!r.error)$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});})();
window.raby={run:(id,args)=>{try{const r=runCmd(id,args),end=v=>{if(v&&v.nocommit)return v.result;S.noWelcome=true;commit();return v;};if(r&&typeof r.then==='function')return r.then(end);return end(r);}catch(e){toast(e.message);}},batch:runBatch,commands:CMDS,summary:docSummary};
window.RABY_EXPORT=()=>new Promise(res=>{if(!S.objs.length){toast('畫板上還沒有東西');return res(null);}const bd=curBoard(),u=URL.createObjectURL(new Blob([toSVG(bd)],{type:'image/svg+xml'})),im=new Image();im.onload=()=>{const k=Math.min(2,4096/Math.max(bd.w,bd.h)),c=document.createElement('canvas');c.width=Math.round(bd.w*k);c.height=Math.round(bd.h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>res(b?{blob:b,name:'raby-ai.png'}:null),'image/png');};im.onerror=()=>{URL.revokeObjectURL(u);res(null);};im.src=u;});
window.RABY_IMPORT=f=>{S.noWelcome=true;showWelcome();return importFiles([f]);};

/* ====== v31：向向量繪圖軟體學「做法」補齊常用功能（名字、圖示都是自己的） ====== */
const hexRgb=h=>{h=/^#[0-9a-f]{6}$/i.test(h||'')?h:'#888888';return[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));};
const rgbHex=a=>'#'+a.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');
const mixHex=(a,b,t)=>{const x=hexRgb(a),y=hexRgb(b);return rgbHex(x.map((v,i)=>v+(y[i]-v)*t));};

function selFrom(a){if(a&&Array.isArray(a.objects)){const ids=a.objects.map(Number).filter(id=>byId(id));if(!ids.length)throw new Error('找不到物件');S.sel=ids;}}
const shapesOf=list=>list.filter(o=>o.type!=='text'&&o.type!=='image');

/* --- 形狀運算（路徑管理）：聯集、減去上層、減去下層、交集、差集、分割 --- */
/* 形狀運算都走 shared/pathbool.js：直接用曲線算，原本的錨點和把手留著；有洞的（複合路徑）、兩個錨點的葉子、沒封閉的線（當成封閉）都可以 */
function boolShape(o){if(!o||o.type==='text'||o.type==='image')return null;const p=toPath(clone(o));if(p.type!=='path')return null;
  const subs=p.subs.map(s=>{let n=s.nodes;if(!s.closed&&n.length>1){n=n.map(q=>({...q}));const a=n[0],b=n[n.length-1];a.ix=a.x;a.iy=a.y;b.ox=b.x;b.oy=b.y;}return{nodes:n};}).filter(s=>s.nodes.length>2||(s.nodes.length===2&&s.nodes.some(q=>q.ix!==q.x||q.iy!==q.y||q.ox!==q.x||q.oy!==q.y)));
  return subs.length?{subs,rule:p.subs.length>1?(o.rule||'evenodd'):'nonzero'}:null;}
const ringShape=pts=>({subs:[{nodes:pts.map(p=>N(p.x,p.y))}],rule:'nonzero'});
const isSmooth=n=>{const a=n.x-n.ix,b=n.y-n.iy,c=n.ox-n.x,d=n.oy-n.y,l=Math.hypot(a,b),m=Math.hypot(c,d);return l>0&&m>0&&(a*c+b*d)/(l*m)>.99995;};
function loopsToObj(src,loops,label){const b=toPath(clone(src));b.id=uid++;b.rot=0;delete b.g;delete b.clipBy;delete b.isMask;delete b.rule;b.subs=loops.map(l=>({closed:true,nodes:l.nodes.map(n=>isSmooth(n)?{...n,t:'s'}:{...n})}));b.name=(label||(b.subs.length>1?'複合路徑':'路徑'))+' '+b.id;return b;}
const PF={or:'聯集',sub:'減去上層',back:'減去下層',and:'交集',xor:'差集',divide:'分割'};
const topIn=sg=>{for(let i=sg.length-1;i>=0;i--)if(sg[i])return i;return-1;};
function pathfinder(op){if(!PF[op])throw new Error('沒有這種運算：'+op);const list=shapesOf(selObjs()).sort((a,b)=>S.objs.indexOf(a)-S.objs.indexOf(b));
  if(list.length<2)throw new Error('請選 2 個以上的形狀（文字先轉成外框；圖片不能運算）');
  const P=list.map(boolShape);if(P.some(x=>!x))throw new Error('選到的東西裡有一條直線，沒有面積不能運算（先用「線條轉成形狀」）');
  const A=rabyBool.make(P),n=list.length;let made;
  if(op==='divide')made=A.regions().map(r=>{const m=loopsToObj(list[r.ins[r.ins.length-1]],r.loops,'區塊');return{m,k:r.ins[r.ins.length-1]};}).sort((a,b)=>a.k-b.k).map(q=>q.m);
  else{const f={or:s=>s.some(Boolean),and:s=>s.every(Boolean),xor:s=>s.filter(Boolean).length%2===1,sub:s=>s[0]&&!s.slice(1).some(Boolean),back:s=>s[n-1]&&!s.slice(0,n-1).some(Boolean)}[op],res=A.run(f);if(res.length)made=[loopsToObj(op==='sub'?list[0]:list[n-1],res)];}
  if(!made||!made.length)throw new Error('運算後沒有剩下任何形狀');
  const top=S.objs.indexOf(list[op==='sub'?0:n-1]),pos=S.objs.slice(0,top).filter(o=>!list.includes(o)).length;S.objs=S.objs.filter(o=>!list.includes(o));S.objs.splice(pos,0,...made);
  if(made.length>1){const g=uid++;made.forEach(m=>m.g=g);}S.sel=made.map(m=>m.id);S.edit=null;return made;}

/* --- 剪裁遮色片：最上面的形狀決定顯示範圍 --- */
function makeClip(){const list=selObjs();if(list.length<2)return toast('請選 2 個以上：最上面的形狀會變成「只顯示這個範圍」');const m=list[list.length-1];
  if(m.type==='image'||m.type==='text')return toast('最上面要是形狀或路徑（文字、圖片不能當範圍）');
  const g=uid++;m.isMask=true;delete m.clipBy;list.forEach(o=>{o.g=g;if(o!==m)o.clipBy=m.id;});commit();toast('已建立剪裁遮色片，只顯示形狀裡面（Ctrl+Alt+7 釋放）');}
function releaseClip(){const list=selObjs(),ms=new Set(list.filter(o=>o.isMask).map(o=>o.id));list.forEach(o=>{if(o.clipBy)ms.add(o.clipBy);});if(!ms.size)return toast('選取的東西沒有剪裁遮色片');
  S.objs.forEach(o=>{if(ms.has(o.id)){delete o.isMask;delete o.om;delete o.g;}if(o.clipBy&&ms.has(o.clipBy)){delete o.clipBy;delete o.g;}});commit();toast('已釋放剪裁遮色片');}

/* --- 再次變形（Ctrl+D）：重複上一次 Alt 拖曳複製的位移 --- */
function transformAgain(){const list=selObjs();if(!list.length)return toast('先選物件。移動、旋轉、縮放、鏡射之後按 Ctrl+D，會照同樣的動作再做一次；上次是複製就再複製一份');const t=S.lastTf||{dx:20,dy:20};
  if(t.k){/* 上次是旋轉、縮放、鏡射 */aiTf.apply(t.k,t.v,t.copy,t.p);return;}
  if(t.mv){/* 上一次只是移動（沒有複製）＝再移一次 */list.forEach(o=>translate(o,clone(o),t.dx,t.dy));S._lbl='再次變形';commit();return;}
  const ns=list.map(o=>{const n=clone(o);n.id=uid++;n.name=o.name.replace(/( 複本)+$/,'')+' 複本';translate(n,clone(n),t.dx,t.dy);return n;});fixClips(list,ns);regroup(ns);S.objs.push(...ns);S.sel=ns.map(n=>n.id);commit();}

/* --- 外框檢視（Ctrl+Y） --- */
function toggleOutline(on){S.outline=on==null?!S.outline:!!on;render();toast(S.outline?'外框檢視：只看線條，方便找到被蓋住的東西（Ctrl+Y 回到正常）':'回到正常檢視');}

/* --- 混合：兩個形狀之間補出中間的形狀和顏色 --- */
function resample(pts,M){const L=[0];for(let i=1;i<=pts.length;i++){const a=pts[i-1],b=pts[i%pts.length];L.push(L[i-1]+Math.hypot(b.x-a.x,b.y-a.y));}
  const T=L[pts.length]||1,out=[];let j=0;for(let k=0;k<M;k++){const d=T*k/M;while(j<pts.length-1&&L[j+1]<d)j++;const a=pts[j],b=pts[(j+1)%pts.length],t=(d-L[j])/((L[j+1]-L[j])||1);out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});}return out;}
const centroid=p=>({x:p.reduce((s,q)=>s+q.x,0)/p.length,y:p.reduce((s,q)=>s+q.y,0)/p.length});
function blendObjs(A,B,steps){steps=clamp(Math.round(+steps||6),1,200);let pa=flat(A),pb=flat(B);
  if(!pa||!pb)throw new Error('混合只支援單一封閉形狀（矩形、橢圓、星形、單一路徑）');
  const M=120;pa=resample(pa,M);pb=resample(pb,M);if(Math.sign(polyArea(pa))!==Math.sign(polyArea(pb)))pb.reverse();
  const ca=centroid(pa),cb=centroid(pb);let best=0,bd=1e18;for(let s=0;s<M;s++){let d=0;for(let i=0;i<M;i+=3){const p=pa[i],q=pb[(i+s)%M];d+=(p.x-ca.x-q.x+cb.x)**2+(p.y-ca.y-q.y+cb.y)**2;}if(d<bd){bd=d;best=s;}}
  pb=pb.map((_,i)=>pb[(i+best)%M]);const made=[];
  for(let k=1;k<=steps;k++){const t=k/(steps+1),n=toPath(clone(A));n.id=uid++;n.rot=0;delete n.g;delete n.clipBy;delete n.isMask;n.name=autoName('混合');
    n.subs=[{closed:true,nodes:simplifyClosed(pa.map((p,i)=>({x:p.x+(pb[i].x-p.x)*t,y:p.y+(pb[i].y-p.y)*t})),.05).map(p=>N(p.x,p.y))}];
    const ft=A.fill.t==='none'?B.fill.t:A.fill.t;n.fill={t:ft,c:mixHex(A.fill.c,B.fill.c,t),c2:mixHex(A.fill.c2||A.fill.c,B.fill.c2||B.fill.c,t),a:A.fill.a+((B.fill.a||0)-(A.fill.a||0))*t};
    n.stroke={...A.stroke,on:A.stroke.on||B.stroke.on,c:mixHex(A.stroke.c,B.stroke.c,t),w:A.stroke.w+(B.stroke.w-A.stroke.w)*t};n.opacity=A.opacity+(B.opacity-A.opacity)*t;made.push(n);}
  S.objs.splice(S.objs.indexOf(A)+1,0,...made);const g=uid++;[A,...made,B].forEach(o=>o.g=g);S.sel=[A,...made,B].map(o=>o.id);return made;}
function blendSel(){const l=selObjs();if(l.length!==2)return toast('請剛好選 2 個形狀，會在它們之間補出中間的形狀');try{blendObjs(l[0],l[1],S.blendN||6);commit();toast('已建立混合（整組已群組，可以一起移動）');}catch(e){toast(e.message);}}

/* --- 重複排列：環狀、格狀、鏡像（做出來是一般物件，可以各自再改） --- */
function repeatObjs(mode,o={}){const list=selObjs();if(!list.length)throw new Error('沒有選取物件');render();const b=aabb(list),made=[];
  const copy=f=>{const ns=list.map(x=>{const n=clone(x);n.id=uid++;n.name=x.name.replace(/( 複本)+$/,'')+' 複本';return n;});fixClips(list,ns);regroup(ns);ns.forEach((n,i)=>f(n,list[i]));made.push(...ns);};
  if(mode==='radial'){const n=clamp(Math.round(+o.count||8),2,72),r=o.radius!=null?+o.radius:Math.max(b.w,b.h)*1.6,cx=b.x+b.w/2,cy=b.y+b.h/2+r;
    for(let k=1;k<n;k++)copy((m,src)=>{if(m.type==='rect'||m.type==='ellipse'){}rotateAbout(m,clone(m),boxOf(src),cx,cy,360*k/n);});}
  else if(mode==='grid'){const cols=clamp(Math.round(+o.cols||3),1,40),rows=clamp(Math.round(+o.rows||3),1,40),gx=o.gap!=null?+o.gap:Math.round(b.w*.15),gy=o.gapY!=null?+o.gapY:gx;
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(!r&&!c)continue;copy(m=>translate(m,clone(m),(b.w+gx)*c,(b.h+gy)*r));}}
  else if(mode==='mirror'){const gap=o.gap!=null?+o.gap:0,ax=b.x+b.w+gap/2;
    copy((m,src)=>{if((m.type==='rect'||m.type==='ellipse')&&m.rot){const p=toPath(m);Object.keys(m).forEach(k=>delete m[k]);Object.assign(m,p);}
      if(m.type==='path')mapSubs(m,clone(m),(x,y)=>[2*ax-x,y]);else{const bb=aabb([m]);translate(m,clone(m),2*ax-(bb.x+bb.w)-bb.x,0);if(m.rot)m.rot=-m.rot;}});}
  else throw new Error('mode 要是 radial、grid 或 mirror');
  const top=Math.max(...list.map(x=>S.objs.indexOf(x)));S.objs.splice(top+1,0,...made);const g=uid++;[...list,...made].forEach(x=>x.g=g);S.sel=[...list,...made].map(x=>x.id);return made;}

/* --- 平均間距 --- */
function spaceEven(ax,gap){const list=selObjs();if(list.length<2)throw new Error('要選 2 個以上');const it=list.map(o=>({o,b:aabb([o])})).sort((p,q)=>ax==='h'?p.b.x-q.b.x:p.b.y-q.b.y);
  const k=ax==='h'?'x':'y',s=ax==='h'?'w':'h';let g=gap;if(g==null||g===''){if(list.length<3)throw new Error('沒有指定間距時要選 3 個以上');const L=it[it.length-1].b,tot=L[k]+L[s]-it[0].b[k],sum=it.reduce((a,t)=>a+t.b[s],0);g=(tot-sum)/(it.length-1);}
  let pos=it[0].b[k]+it[0].b[s];for(let i=1;i<it.length;i++){const t=it[i],d=pos+(+g)-t.b[k];translate(t.o,clone(t.o),ax==='h'?d:0,ax==='h'?0:d);pos+=(+g)+t.b[s];}}

/* --- 選取：相同顏色、反向 --- */
function selectSame(by){const o=selObjs()[0];if(!o||o.type==='image')throw new Error('先選一個有顏色的物件');const fk=x=>x.fill.t==='none'?'none':x.fill.t+x.fill.c+(x.fill.t!=='solid'?x.fill.c2:''),sk=x=>x.stroke.on?x.stroke.c+'|'+x.stroke.w:'none';
  const ids=S.objs.filter(x=>V(x)&&!Lk(x)&&x.type!=='image'&&(by==='type'?x.type===o.type:(by!=='stroke'||sk(x)===sk(o))&&(by!=='fill'||fk(x)===fk(o))&&(by!=='both'||(fk(x)===fk(o)&&sk(x)===sk(o))))).map(x=>x.id);S.sel=ids;return ids.length;}
function selectInverse(){S.sel=S.objs.filter(o=>V(o)&&!Lk(o)&&!S.sel.includes(o.id)).map(o=>o.id);}

/* --- 鎖定、隱藏 --- */
function lockSel(){const l=selObjs();if(!l.length)return;l.forEach(o=>o.locked=true);S.sel=[];commit();toast('已鎖定（Ctrl+Alt+2 全部解鎖）');}
function unlockAll(){let n=0;S.objs.forEach(o=>{if(o.locked){o.locked=false;n++;}});commit();toast(n?`已解鎖 ${n} 個`:'沒有鎖定的物件');}
function hideSel(){const l=selObjs();if(!l.length)return;l.forEach(o=>o.visible=false);S.sel=[];commit();toast('已隱藏（Ctrl+Alt+3 全部顯示）');}
function showAll(){let n=0;S.objs.forEach(o=>{if(!o.visible){o.visible=true;n++;}});commit();toast(n?`已顯示 ${n} 個`:'沒有隱藏的物件');}

/* --- 影像描圖：照片、手寫字、圖章 → 可以編輯的向量 --- */
/* 沿著像素邊找每一圈輪廓。格子表 TMP 重複使用（每次重開幾十 MB 很慢），用完只把碰過的格子清回 -1 */
let TMP=new Int32Array(0);
function traceMask(m,w,h,minA){const W1=w+1,L=W1*(h+1)*2;if(TMP.length<L)TMP=new Int32Array(L).fill(-1);const nxt=TMP,at=[];
  const add=(a,b)=>{a*=2;if(nxt[a]>=0)a++;nxt[a]=b;at.push(a);};
  let i=m.indexOf(1);/* 空白的地方直接跳過 */
  while(i>=0){const y=(i/w)|0,o=y*w,e=o+w,v0=y*W1,up=y>0,dn=y<h-1;for(;i<e&&m[i];i++){const x=i-o,v=v0+x;
        if(!(up&&m[i-w]))add(v+1,v);if(!(x>0&&m[i-1]))add(v,v+W1);if(!(dn&&m[i+w]))add(v+W1,v+W1+1);if(!(x<w-1&&m[i+1]))add(v+W1+1,v+1);}
    i=m.indexOf(1,i);}
  const S=Int32Array.from(at).sort(),loops=[];
  for(const s of S){if(nxt[s]<0)continue;const pts=[];let slot=s;
    while(slot>=0){const v=slot>>1,b=nxt[slot];nxt[slot]=-1;pts.push({x:v%W1,y:(v/W1)|0});slot=b*2;if(nxt[slot]<0){slot++;if(nxt[slot]<0)slot=-1;}}
    if(pts.length>=4&&Math.abs(polyArea(pts))>=minA)loops.push(pts.map((p,i)=>{const q=pts[(i+1)%pts.length];return{x:(p.x+q.x)/2,y:(p.y+q.y)/2};}));}
  if(TMP.length>4e7)TMP=new Int32Array(0);return loops;}
function curveNodes(p){const n=p.length;return p.map((q,i)=>{const a=p[(i-1+n)%n],b=p[(i+1)%n],v1x=q.x-a.x,v1y=q.y-a.y,v2x=b.x-q.x,v2y=b.y-q.y,l1=Math.hypot(v1x,v1y)||1,l2=Math.hypot(v2x,v2y)||1,nd=N(q.x,q.y);
  if((v1x*v2x+v1y*v2y)/(l1*l2)>.45){const tx=b.x-a.x,ty=b.y-a.y,tl=Math.hypot(tx,ty)||1;nd.ix=q.x-tx/tl*l1/3;nd.iy=q.y-ty/tl*l1/3;nd.ox=q.x+tx/tl*l2/3;nd.oy=q.y+ty/tl*l2/3;nd.t='s';}return nd;});}
/* v578：描的方法搬到 shared/trace.js 的 rabyTrace.image（調色盤只看平的地方、照兩色混合比例找邊、轉角還原、圓就是圓）。
   描出來是一個群組，每塊形狀有 trOf＝原圖 id；原圖藏起來並記住設定 o.tr={colors,detail,minArea,dropBg,threshold,max,mark}，選到群組時面板有「描圖設定」，拉了馬上重描（traceAgain）。
   mark＝第一塊形狀的三個錨點，重描時跟現在的位置比，群組移動、縮放、轉過都還在原位。 */
const TRC=new Map();/* 圖片 → 解碼好的像素（拉滑桿時不用重讀） */
async function tracePixels(o,mx){const key=mx+'|'+o.href.length+'|'+o.href.slice(-60);const hit=TRC.get(o.id);if(hit&&hit.key===key&&hit.href===o.href)return hit;const im=new Image();im.src=o.href;await im.decode();
  const k=Math.min(1,mx/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*k)),h=Math.max(1,Math.round(im.naturalHeight*k)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(im,0,0,w,h);const r={key,href:o.href,d:x.getImageData(0,0,w,h).data,w,h};TRC.clear();TRC.set(o.id,r);return r;}
const traceOpts=opt=>{const c=opt.colors==null||opt.colors==='auto'?0:clamp(Math.round(+opt.colors)||0,0,32);return{colors:c,threshold:clamp(opt.threshold==null?128:+opt.threshold,1,254),detail:clamp(opt.detail==null?1.2:+opt.detail||0,.3,6),minArea:opt.minArea==null||opt.minArea===''?null:clamp(+opt.minArea||0,0,1e6),dropBg:opt.dropBg==null?opt.ignoreWhite!==false:!!opt.dropBg,max:clamp(+opt.max||1600,100,3000),color:hexOk(opt.color,'#111111')};};
async function traceMake(o,T){const p=await tracePixels(o,T.max),r=rabyTrace.image(p.d,p.w,p.h,T),sx=o.w/p.w,sy=o.h/p.h,bo=boxOf(o);if(!r.items.length)throw new Error(T.colors===1?'沒有描到任何形狀，把「深淺門檻」調高一點再試':'沒有描到任何形狀，試試取消「不要背景色」');
  let I=r.items;if(I.length>400){const m=new Map();for(const q of I){if(!m.has(q.c))m.set(q.c,{c:q.c,subs:[]});m.get(q.c).subs.push(...q.subs);}I=[...m.values()];}/* 照片會碎成上千塊：同一個顏色合成一個 */
  const made=I.map(q=>{const n=newObj('path',{subs:q.subs});n.fill={t:'solid',c:q.c,c2:'#ffffff',a:0};n.stroke={...n.stroke,on:false};n.name='描圖 '+q.c;mapSubs(n,n,(x,y)=>[o.x+x*sx,o.y+y*sy]);if(o.rot)mapSubs(n,n,(x,y)=>rotP(x,y,bo.cx,bo.cy,rad(o.rot)));n.trOf=o.id;return n;});return{made,colors:r.colors,photo:r.photo};}
const trNodes=m=>{const L=[];for(const s of m.subs)for(const n of s.nodes)L.push(n);return L;};
function trMark(made){let b=null;for(let q=0;q<Math.min(made.length,12);q++){const N=trNodes(made[q]);if(N.length<3)continue;const a=N[0];let f=0,fd=0;N.forEach((n,i)=>{const d=Math.hypot(n.x-a.x,n.y-a.y);if(d>fd){fd=d;f=i;}});let t=0,td=0;N.forEach((n,i)=>{const d=Math.abs((N[f].x-a.x)*(n.y-a.y)-(N[f].y-a.y)*(n.x-a.x));if(d>td){td=d;t=i;}});if(td>1&&(!b||td>b.td))b={td,id:made[q].id,n:N.length,i:[0,f,t],p:[0,f,t].map(i=>[N[i].x,N[i].y])};}return b;}
/* 現在的位置跟剛描好時的位置差多少（移動、縮放、旋轉都算） */
function trMove(o){const m=o.tr&&o.tr.mark,a=m&&byId(m.id);if(!a||a.type!=='path')return null;const N=trNodes(a);if(N.length!==m.n)return null;const bx=boxOf(a),P=m.i.map(i=>{const n=N[i];if(!a.rot)return[n.x,n.y];return rotP(n.x,n.y,bx.cx,bx.cy,rad(a.rot));}),[p,q,r]=m.p,[u,v,w]=P,d=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);if(Math.abs(d)<1e-6)return null;
  const f=k=>{const e=v[k]-u[k],g=w[k]-u[k],A=(e*(r[1]-p[1])-g*(q[1]-p[1]))/d,B=(g*(q[0]-p[0])-e*(r[0]-p[0]))/d;return[A,B,u[k]-A*p[0]-B*p[1]];},X=f(0),Y=f(1);if(Math.abs(X[0]-1)+Math.abs(X[1])+Math.abs(Y[0])+Math.abs(Y[1]-1)<1e-6&&Math.hypot(X[2],Y[2])<1e-3)return null;return(x,y)=>[X[0]*x+X[1]*y+X[2],Y[0]*x+Y[1]*y+Y[2]];}
/* 這張圖描出來的那一組（複製出去的那份不算，它就是一般形狀） */
function trKids(o){const a=o.tr&&o.tr.mark&&byId(o.tr.mark.id),L=S.objs.filter(x=>x.trOf===o.id);return a?L.filter(x=>x.g===a.g&&(a.g||x===a)):L;}
function trPlace(o,made,mv){const old=trKids(o),g=(old[0]&&old[0].g)||(made.length>1?uid++:0);const mark=trMark(made);if(mv)for(const n of made)mapSubs(n,n,mv);let at=old.length?S.objs.indexOf(old[0]):S.objs.indexOf(o)+1;const L=old.length?old[0].L:o.L;if(old.length)S.objs=S.objs.filter(x=>!old.includes(x));for(const n of made){if(g)n.g=g;n.L=L;}S.objs.splice(at,0,...made);S.sel=made.map(m=>m.id);return mark;}
async function traceImage(o,opt={}){if(!o||o.type!=='image')throw new Error('請先選一張圖片');const T=traceOpts(opt),r=await traceMake(o,T);if(!byId(o.id))throw new Error('圖片已經不在畫面上了');
  for(const x of S.objs)if(x.trOf===o.id)delete x.trOf;/* 同一張再描一次＝多一份 */const mark=trPlace(o,r.made,null);if(opt.keepImage!==true)o.visible=false;o.tr={...T,mark};S.noWelcome=true;S._lbl='影像描圖';commit();
  toast(`描好了：${r.colors.length} 個顏色、${r.made.length} 塊形狀。右邊可以改顏色數和平滑，原本的圖片藏在下面`);return r.made;}
let trSeq=0;/* 拉滑桿：只留最後一次；save＝放開了，記成一步 */
async function traceAgain(o,opt,save){const n=++trSeq,T=traceOpts({...o.tr,...opt});const r=await traceMake(o,T);if(n!==trSeq||!byId(o.id))return null;const mv=trMove(o);const mark=trPlace(o,r.made,mv);o.tr={...T,mark};if(save){S._lbl='改描圖設定';commit();}else render();return r;}
/* 選到的是「描圖出來的整組」就回傳原圖 */
function traceSrc(list){if(!list.length||!list[0].trOf)return null;const id=list[0].trOf;if(!list.every(o=>o.trOf===id))return null;const s=byId(id);if(!s||s.type!=='image'||!s.tr||!s.href)return null;const K=trKids(s);return list.every(o=>K.includes(o))?s:null;}

/* --- 樣式庫：一鍵套用顏色＋外框＋效果 --- */
const GSTY=[['金色漸層',{fill:{t:'lin',c:'#f6e27a',c2:'#b8862b',a:90},stroke:{on:false}}],['夢幻漸層',{fill:{t:'lin',c:'#ff8fb1',c2:'#7c6cff',a:45},stroke:{on:false}}],['黑白描邊',{fill:{t:'solid',c:'#ffffff'},stroke:{on:true,c:'#111111',w:6,join:'round',cap:'round',dash:''}}],
  ['虛線框',{fill:{t:'none'},stroke:{on:true,c:'#111111',w:3,dash:'3,2',cap:'round',join:'round'}}],['柔和陰影',{sh:{on:true,dx:0,dy:12,blur:24,c:'#000000',a:.25}}],['霓虹光',{fx:{gl:true,gc:'#ff3dc8',gr:18,ga:.9,blur:0}}],['朦朧',{fx:{blur:6,gl:false},opacity:.85}],['清除效果',{sh:{on:false},fx:{blur:0,gl:false},opacity:1,blend:'normal'}]];
const userStyles=()=>{try{return JSON.parse(localStorage.getItem('raby-ai-styles')||'[]');}catch(e){return[];}};
const allStyles=()=>[...GSTY,...userStyles()];
function styleSnap(o){return o.type==='image'?{sh:{...o.sh},fx:{...(o.fx||{})},opacity:o.opacity,blend:o.blend}:{fill:{...o.fill},stroke:{...o.stroke},sh:{...o.sh},fx:{...(o.fx||{})},opacity:o.opacity,blend:o.blend};}
function applyStyle(st,list){list.forEach(o=>{if(o.type!=='image'){if(st.fill)o.fill={...o.fill,...st.fill};if(st.stroke)o.stroke={...o.stroke,...st.stroke};}if(st.sh)o.sh={...(o.sh||SH0()),...st.sh};if(st.fx)o.fx={...(o.fx||{}),...st.fx};if(st.opacity!=null)o.opacity=st.opacity;if(st.blend)o.blend=st.blend;});}
function saveStyle(name,o){o=o||selObjs()[0];if(!o)throw new Error('先選一個物件，會把它的顏色、外框、效果存起來');name=String(name||'').trim().slice(0,20)||('我的樣式 '+(userStyles().length+1));
  const l=userStyles().filter(x=>x[0]!==name);l.push([name,styleSnap(o)]);localStorage.setItem('raby-ai-styles',JSON.stringify(l));return name;}
function delStyle(name){localStorage.setItem('raby-ai-styles',JSON.stringify(userStyles().filter(x=>x[0]!==name)));}
function styleChip(st){const f=st.fill,s=st.stroke,b=el('span','gchip');let bg=f?(f.t==='none'?'transparent':f.t==='lin'?`linear-gradient(${(f.a||0)+90}deg,${f.c},${f.c2})`:f.t==='rad'?`radial-gradient(${f.c},${f.c2})`:f.c):'#9a9ca6';
  b.style.background=bg;if(s&&s.on)b.style.border=`${Math.min(4,Math.max(1,(s.w||2)/2))}px ${s.dash?'dashed':'solid'} ${s.c}`;const sh=[];if(st.sh&&st.sh.on)sh.push('0 3px 6px #000a');if(st.fx&&st.fx.gl)sh.push(`0 0 8px ${st.fx.gc||'#ffd36b'}`);if(sh.length)b.style.boxShadow=sh.join(',');if(st.fx&&st.fx.blur)b.style.filter='blur(1px)';return b;}

/* --- 屬性面板的新段落 --- */
function extraProps(P,list,o){const shp=shapesOf(list);
  if(o.type==='image'&&list.length===1){P.append(el('h4','','影像描圖（變成向量）'));
    const tb=uiBtn('描成向量',async()=>{tb.disabled=true;tb.textContent='描圖中…';try{await traceImage(o,{});}catch(e){toast(e.message);}finally{tb.disabled=false;tb.textContent='描成向量';}},'顏色數自動判斷，描完還可以改');tb.className='pri';
    const b1=uiBtn('只描黑白',async()=>{try{await traceImage(o,{colors:1});}catch(e){toast(e.message);}},'手寫字、簽名、印章');P.append(uiRow('',tb,b1));}
  const tS=traceSrc(list);if(tS){P.append(el('h4','','描圖設定'));const T=tS.tr,go=(k,v,save)=>traceAgain(tS,{[k]:v},save).catch(e=>toast(e.message)),
      sel=el('select');[['0','自動'],['1','黑白'],...[2,3,4,5,6,8,10,12,16,24].map(n=>[String(n),n+' 色'])].forEach(([v,t])=>sel.append(new Option(t,v)));if(![...sel.options].some(q=>q.value===String(T.colors)))sel.append(new Option(T.colors+' 色',T.colors));sel.value=String(T.colors);sel.onchange=()=>go('colors',+sel.value,true);P.append(uiRow('顏色數',sel));
    const rg=(k,lo,hi,st,val,tip)=>{const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const i=el('input'),v=el('span','val',String(val));i.type='range';i.min=lo;i.max=hi;i.step=st;i.value=val;i.title=tip;i.dataset.tr=k;let tm=0;i.oninput=()=>{v.textContent=i.value;clearTimeout(tm);tm=setTimeout(()=>go(k,+i.value,false),60);};i.onchange=()=>{clearTimeout(tm);go(k,+i.value,true);};w.append(i,v);return w;};
    if(T.colors===1)P.append(uiRow('深淺門檻',rg('threshold',10,245,1,T.threshold,'越大，描到的地方越多')));P.append(uiRow('平滑',rg('detail',.4,5,.1,T.detail,'越大線條越順、錨點越少')),uiRow('雜點',rg('minArea',0,100,1,T.minArea==null?4:Math.min(100,T.minArea),'比這個小的點不要')));
    if(T.colors!==1){const w=el('label'),i=el('input');w.style.cssText='width:auto;color:var(--tx);display:flex;gap:4px;align-items:center';i.type='checkbox';i.checked=T.dropBg!==false;i.onchange=()=>go('dropBg',i.checked,true);w.append(i,'不要背景色');P.append(uiRow('',w));}
    const pk=uiBtn('按住看原圖',()=>{},'按住比對，放開回到描好的樣子');pk.onpointerdown=e=>{pk.setPointerCapture(e.pointerId);const L=trKids(tS);tS.visible=true;L.forEach(x=>x.visible=false);render();const up=()=>{tS.visible=false;L.forEach(x=>x.visible=true);render();pk.onpointerup=pk.onpointercancel=null;};pk.onpointerup=pk.onpointercancel=up;};
    P.append(uiRow('',pk,uiBtn('完成',()=>{for(const x of S.objs)if(x.trOf===tS.id)delete x.trOf;delete tS.tr;S._lbl='描圖完成';commit();},'之後就是一般形狀；改過顏色或錨點再拉上面的設定會重描')));}
  if(list.length>=2&&shp.length>=2){P.append(el('h4','','形狀運算'));const bb=el('div','btns');
    [['or','合成一個形狀'],['sub','用上面的形狀把最下面的挖掉'],['back','用下面的形狀把最上面的挖掉'],['and','只留重疊的部分（2 個）'],['xor','重疊的地方挖空（2 個）'],['divide','切成重疊、不重疊的幾塊（2 個）']].forEach(([k,t])=>bb.append(uiBtn(PF[k],()=>{try{pathfinder(k);commit();}catch(e){toast(e.message);}},t)));P.append(bb);}
  if(list.length>=2||list.some(x=>x.isMask||x.clipBy)){P.append(el('h4','','剪裁遮色片'));const cb=el('div','btns');if(list.length>=2&&!list.some(x=>x.isMask))cb.append(uiBtn('只顯示最上面形狀的範圍',makeClip,'Ctrl+7：例如把照片裝進圓形'));if(list.some(x=>x.isMask||x.clipBy))cb.append(uiBtn('釋放',releaseClip,'Ctrl+Alt+7'));P.append(cb);}
  if(list.length===2&&shp.length===2){P.append(el('h4','','混合（在兩個形狀之間補出中間的形狀）'));const n=el('input');n.type='number';n.min=1;n.max=200;n.value=S.blendN||6;n.oninput=()=>S.blendN=clamp(+n.value||6,1,200);P.append(uiRow('中間幾個',n,uiBtn('建立混合',blendSel,'Ctrl+Alt+B')));}
  {P.append(el('h4','','重複排列'));const R0=S.rep=S.rep||{count:8,cols:3,rows:3,gap:20};const mk=(k,lo,hi)=>{const i=el('input');i.type='number';i.min=lo;i.max=hi;i.value=R0[k];i.oninput=()=>R0[k]=+i.value;return i;};
    const run=(m,a)=>()=>{try{repeatObjs(m,a());commit();}catch(e){toast(e.message);}};
    P.append(uiRow('環狀',mk('count',2,72),el('span','','個'),uiBtn('排一圈',run('radial',()=>({count:R0.count})),'繞著下方的中心排成一圈')));
    P.append(uiRow('格狀',mk('cols',1,40),el('span','','×'),mk('rows',1,40),uiBtn('排格子',run('grid',()=>({cols:R0.cols,rows:R0.rows,gap:R0.gap})))));
    P.append(uiRow('間距',mk('gap',-2000,2000),uiBtn('左右鏡像',run('mirror',()=>({gap:R0.gap})),'複製一份左右翻轉放在右邊')));}
  if(list.length>=2){const d=el('div','btns');d.append(uiBtn('水平間距一樣',()=>{try{spaceEven('h');commit();}catch(e){toast(e.message);}}),uiBtn('垂直間距一樣',()=>{try{spaceEven('v');commit();}catch(e){toast(e.message);}}));P.append(uiRow('間距',d));}
  {P.append(el('h4','','樣式庫'));const g=el('div','gsty');allStyles().forEach(([n,st],i)=>{const b=el('button','gbtn');b.title=n+(i>=GSTY.length?'（右鍵刪除）':'');b.append(styleChip(st),el('span','',n));b.onclick=()=>{applyStyle(st,selObjs());commit();};
      if(i>=GSTY.length)b.oncontextmenu=async e=>{e.preventDefault();if(await rabyConfirm('刪除樣式「'+n+'」？',{ok:'刪除',danger:true})){delStyle(n);buildProps();}};g.append(b);});
    const sb=uiBtn('＋把目前的樣子存成樣式',async()=>{const n=await rabyAsk('樣式名稱',`我的樣式 ${userStyles().length+1}`);if(n==null)return;try{saveStyle(n,o);buildProps();toast('已存成樣式，所有作品都能用');}catch(e){toast(e.message);}});P.append(g,uiRow('',sb));}
  if(o.type!=='image'){const sb=el('div','btns');sb.append(uiBtn('相同填色',()=>{try{toast('選了 '+selectSame('fill')+' 個');render();buildLayers();buildProps();}catch(e){toast(e.message);}}),uiBtn('相同外框',()=>{try{toast('選了 '+selectSame('stroke')+' 個');render();buildLayers();buildProps();}catch(e){toast(e.message);}}),uiBtn('同類物件',()=>{try{toast('選了 '+selectSame('type')+' 個');render();buildLayers();buildProps();}catch(e){toast(e.message);}}));P.append(uiRow('選取',sb));}}

/* --- 上方選單：所有功能都找得到 --- */
const runM=f=>()=>{try{const r=f();if(r&&r.catch)r.catch(e=>toast(e.message));}catch(e){toast(e.message);}};
const doC=f=>()=>{f();commit();};
const txtSel=()=>selObjs().filter(o=>o.type==='text');
function txtAdj(f){const l=txtSel();if(!l.length)throw new Error('先選文字');l.forEach(f);commit();}
const MENUS=[['物件',[['群組','Ctrl+G',groupSel],['解散群組','Ctrl+Shift+G',ungroupSel],['再次變形（照上次再移動或複製一次）','Ctrl+D',transformAgain],null,
    ['建立剪裁遮色片','Ctrl+7',makeClip],['釋放剪裁遮色片','Ctrl+Alt+7',releaseClip],['合併成複合路徑','Ctrl+8',compound],['拆開複合路徑','Ctrl+Alt+8',release],null,
    ['形狀：聯集','',doC(()=>pathfinder('or'))],['形狀：減去上層','',doC(()=>pathfinder('sub'))],['形狀：減去下層','',doC(()=>pathfinder('back'))],['形狀：交集','',doC(()=>pathfinder('and'))],['形狀：差集','',doC(()=>pathfinder('xor'))],['形狀：分割','',doC(()=>pathfinder('divide'))],null,
    ['混合（補中間形狀）','Ctrl+Alt+B',blendSel],['重複：排一圈','',doC(()=>repeatObjs('radial',{count:(S.rep&&S.rep.count)||8}))],['重複：排格子','',doC(()=>repeatObjs('grid',S.rep||{}))],['重複：左右鏡像','',doC(()=>repeatObjs('mirror',{gap:(S.rep&&S.rep.gap)||0}))],null,
    ['轉成路徑','',()=>{if(!convertSel())toast('只有矩形、橢圓要轉');}],['文字轉成外框（建立外框）','Ctrl+Shift+O',()=>outlineSelText()],['線條轉成形狀（外框化筆畫）','',()=>outlineSelStroke()],['影像描圖（選一張圖片）','',()=>{const o=selObjs()[0];if(!o||o.type!=='image')throw new Error('先選一張圖片');return traceImage(o);}],['水平翻轉','',()=>flip(true)],['垂直翻轉','',()=>flip(false)],null,
    ['鎖定','Ctrl+2',lockSel],['全部解鎖','Ctrl+Alt+2',unlockAll],['隱藏','Ctrl+3',hideSel],['全部顯示','Ctrl+Alt+3',showAll]]],
  ['文字',[['新增文字','T',()=>setTool('text')],['斜體','',()=>txtAdj(o=>o.italic=!o.italic)],['底線','',()=>txtAdj(o=>o.ul=!o.ul)],null,['字距加大','Alt+→',()=>txtAdj(o=>o.ls=(o.ls||0)+20)],['字距縮小','Alt+←',()=>txtAdj(o=>o.ls=(o.ls||0)-20)],['行距加大','Alt+↓',()=>txtAdj(o=>o.lh=Math.round(((o.lh||1.25)+.05)*100)/100)],['行距縮小','Alt+↑',()=>txtAdj(o=>o.lh=Math.max(.6,Math.round(((o.lh||1.25)-.05)*100)/100))]]],
  ['選取',[['全選','Ctrl+A',()=>setSel(S.objs.filter(o=>V(o)&&!Lk(o)).map(o=>o.id))],['取消選取','Ctrl+Shift+A',()=>setSel([])],['反向選取','',()=>{selectInverse();setSel(S.sel);}],null,['相同填色','',()=>{selectSame('fill');setSel(S.sel);}],['相同外框','',()=>{selectSame('stroke');setSel(S.sel);}],['相同填色和外框','',()=>{selectSame('both');setSel(S.sel);}],['同類物件','',()=>{selectSame('type');setSel(S.sel);}]]],
  ['效果',[['重新上色（換整組顏色）…','',()=>recolorUI()],['彎曲（圓弧、拱形、波浪…）…','',()=>warpUI()],null,['陰影','',()=>{const l=selObjs();if(!l.length)throw new Error('先選物件');l.forEach(o=>{o.sh=o.sh||SH0();o.sh.on=!o.sh.on;});commit();}],['模糊','',()=>{const l=selObjs();if(!l.length)throw new Error('先選物件');l.forEach(o=>{o.fx={...(o.fx||{})};o.fx.blur=o.fx.blur?0:6;});commit();}],['外光暈','',()=>{const l=selObjs();if(!l.length)throw new Error('先選物件');l.forEach(o=>{o.fx={...(o.fx||{})};o.fx.gl=!o.fx.gl;o.fx.gc=o.fx.gc||'#ffd36b';o.fx.gr=o.fx.gr||14;});commit();}],['內陰影','',()=>aiMore.toggle('is')],['內光暈','',()=>aiMore.toggle('ig')],['羽化邊緣','',()=>aiMore.toggle('fe')],['顆粒質感','',()=>aiMore.toggle('gn')],['點陣化…','',()=>aiMore.rasterUI()],['清除所有效果','',()=>{selObjs().forEach(o=>{o.sh=SH0();o.fx={};});commit();}]]],
  ['檢視',[['外框檢視（只看線條）','Ctrl+Y',()=>toggleOutline()],['格線','',()=>{$('#oGrid').click();}],['貼齊格線','',()=>{$('#oSnap').click();}],['符合視窗','Ctrl+0',fit],['實際大小 100%','Ctrl+1',()=>{S.zoom=1;render();}],null,['印刷顏色檢查（太鮮豔印不出來的顏色）','',()=>printCheckUI()]]]];
(function initMenus(){const host=$('#menus');if(!host)return;let open=null;const close=()=>{if(open){open.remove();open=null;}};
  MENUS.forEach(([name,items])=>{const b=el('button','mbtn',name+' ▾');b.onclick=e=>{e.stopPropagation();const was=open&&open.isConnected&&open._b===b;close();if(was)return;const m=el('div','mpop');m._b=b;
    items.forEach(it=>{if(!it){m.append(el('div','msep'));return;}const r=el('button','mit');r.append(el('span','',it[0]),el('kbd','',it[1]||''));r.onclick=()=>{close();runM(it[2])();};m.append(r);});
    const rc=b.getBoundingClientRect();m.style.left=rc.left+'px';m.style.top=(rc.bottom+2)+'px';document.body.append(m);open=m;};host.append(b);});
  addEventListener('pointerdown',e=>{if(open&&!open.contains(e.target)&&!e.target.classList.contains('mbtn'))close();},true);addEventListener('keydown',e=>{if(e.key==='Escape')close();});})();

/* --- 額外快捷鍵 --- */
addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&(k==='2'||k==='3')){e.preventDefault();e.stopImmediatePropagation();if(k==='2')e.altKey?unlockAll():lockSel();else e.altKey?showAll():hideSel();return;}
  if(mod&&e.shiftKey&&/^(Comma|Period)$/.test(e.code)&&txtSel().length){/* v589 字級大小：Ctrl+Shift+> <，加 Alt 一次 10 點 */e.preventDefault();e.stopImmediatePropagation();const d=(e.code==='Period'?1:-1)*(e.altKey?10:2)*unitK(unitOf('pt'));S._lbl='改字級';txtAdj(o=>{o.size=Math.max(2,o.size+d);});return;}
  if(!mod&&e.altKey&&e.key.startsWith('Arrow')&&txtSel().length){e.preventDefault();e.stopImmediatePropagation();const K=e.key;txtAdj(o=>{if(K==='ArrowRight')o.ls=(o.ls||0)+20;else if(K==='ArrowLeft')o.ls=(o.ls||0)-20;else{const v=(o.lh||1.25)+(K==='ArrowDown'?.05:-.05);o.lh=Math.max(.6,Math.round(v*100)/100);}});}},true);

/* --- 指令（打字、AI、外部程式共用） --- */
reg('pathfinder','形狀運算','op（or＝聯集、sub＝減去上層、back＝減去下層、and＝交集、xor＝差集、divide＝分割）, objects（物件 id 陣列，不給就用目前選取）',a=>{selFrom(a);pathfinder(a.op);});
reg('clip.make','剪裁遮色片：最上面的形狀決定顯示範圍','objects（id 陣列，最上面那個要是形狀）',a=>{selFrom(a);const n=hi;makeClip();if(hi===n)throw new Error('沒有建立');});
reg('clip.release','釋放剪裁遮色片','objects',a=>{selFrom(a);releaseClip();});
reg('image.trace','影像描圖：圖片變成可以編輯的向量','object（圖片 id）, colors（不給＝自動、1＝黑白、2-32 色）, threshold（黑白門檻 10-245）, detail（平滑 0.4-5）, minArea（雜點大小）, ignoreWhite（不要背景色）, keepImage',a=>traceImage(cmdObj(a),a));
reg('image.traceSet','改描圖設定（重描，位置不變）','object（原圖 id，不給就用目前選到的描圖群組）, colors, threshold, detail, minArea, dropBg',async a=>{const o=a.object!=null?byId(+a.object):traceSrc(selObjs());if(!o||!o.tr)throw new Error('先選描圖出來的那一組');const q={};for(const k of['colors','threshold','detail','minArea','dropBg'])if(a[k]!=null)q[k]=a[k];const r=await traceAgain(o,q,true);return r&&{colors:r.colors,shapes:r.made.length};});
reg('objects.blend','混合：兩個形狀之間補出中間的形狀和顏色','a（下層 id）, b（上層 id）, steps（中間幾個）',a=>{const A=byId(+a.a),B=byId(+a.b);if(!A||!B)throw new Error('找不到物件');const[x,y]=S.objs.indexOf(A)<S.objs.indexOf(B)?[A,B]:[B,A];blendObjs(x,y,a.steps);});
reg('object.repeat','重複排列','mode（radial＝排一圈、grid＝排格子、mirror＝左右鏡像）, count（一圈幾個）, cols, rows, gap（間距像素）, radius（一圈的半徑像素）, objects',a=>{selFrom(a);repeatObjs(a.mode,a);});
reg('transform.again','再次變形：照上次的移動、旋轉、縮放、鏡射再做一次（上次是複製就再複製一份）','objects',a=>{selFrom(a);const n=hi;transformAgain();});
reg('objects.space','讓物件之間的間距一樣','axis（h、v）, gap（像素，不給就平均分配）, objects',a=>{selFrom(a);spaceEven(a.axis==='v'?'v':'h',a.gap);});
reg('select.same','選取相同的','by（fill、stroke、both、type）, object（拿誰當標準）',a=>{if(a.object!=null)S.sel=[cmdObj(a).id];selectSame(a.by||'fill');});
reg('select.inverse','反向選取','',()=>selectInverse());
reg('style.apply','套用樣式庫裡的樣式','name（'+GSTY.map(x=>x[0]).join('、')+'，或自己存的）, objects',a=>{selFrom(a);const st=allStyles().find(x=>x[0]===a.name);if(!st)throw new Error('沒有這個樣式：'+a.name);const l=selObjs();if(!l.length)throw new Error('沒有選取物件');applyStyle(st[1],l);});
reg('style.save','把物件的樣子存成樣式（存在這台電腦）','name, object',a=>{saveStyle(a.name,a.object!=null?cmdObj(a):null);});
reg('object.lock','鎖定或解鎖、隱藏或顯示','object, locked（true/false）, visible（true/false）',a=>{const o=cmdObj(a);if(a.locked!=null)o.locked=!!a.locked;if(a.visible!=null)o.visible=!!a.visible;});
reg('view.outline','外框檢視','on（true/false，不給就切換）',a=>{S.outline=a.on==null?!S.outline:!!a.on;});
reg('object.effect','效果：模糊、外光暈、陰影、內陰影、內光暈、羽化、顆粒','object, blur（像素）, glow（true/false）, glowColor, glowSize, shadow（true/false）, innerShadow（true/false）, innerShadowColor, innerShadowBlur, innerShadowX, innerShadowY, innerShadowOpacity（0-100）, innerGlow（true/false）, innerGlowColor, innerGlowSize, innerGlowOpacity（0-100）, feather（像素，0＝拿掉）, grain（0-100）, grainSize',a=>{const o=cmdObj(a);o.fx={...(o.fx||{})};if(window.aiMore)aiMore.setFx(o,a);if(a.blur!=null)o.fx.blur=numv(a.blur,0,200,0);if(a.glow!=null)o.fx.gl=!!a.glow;if(a.glowColor)o.fx.gc=hexOk(a.glowColor,'#ffd36b');if(a.glowSize!=null)o.fx.gr=numv(a.glowSize,1,200,14);if(a.shadow!=null){o.sh=o.sh||SH0();o.sh.on=!!a.shadow;}});
reg('text.style','文字的字距、行距、斜體、底線','object, ls（字距，千分之一字高，可負）, lh（行距倍數，1.25 是預設）, italic, underline',a=>{const o=cmdObj(a);if(o.type!=='text')throw new Error('這不是文字');if(a.ls!=null)o.ls=numv(a.ls,-500,2000,0);if(a.lh!=null)o.lh=numv(a.lh,.5,5,1.25);if(a.italic!=null)o.italic=!!a.italic;if(a.underline!=null)o.ul=!!a.underline;});
Object.assign(window.__ai=window.__ai||{},{pathfinder,makeClip,releaseClip,blendObjs,repeatObjs,traceImage,applyStyle,saveStyle,selectSame,spaceEven,toggleOutline,transformAgain});


/* ====== v32：圖層、多個畫板、多色漸層、文字轉外框、文字沿路徑、筆刷、形狀建立、橡皮擦、剪刀 ====== */
/* --- 圖層：物件的 L 指向 S.doc.layers 的 id；commit 時依圖層排序（下面的圖層在前） ---
   v40 子圖層：圖層可有 parent（上一層圖層 id）。疊放順序＝圖層自己的物件在下、子圖層在上（layerOrder()）；
   顯示／鎖定會往上看所有上層（lvis／llock）。物件群組（o.g）在面板顯示成可收合的「群組」列。 */
function layerKids(pid){return S.doc.layers.filter(l=>(l.parent??null)===pid);}
function layerOrder(){const out=[],walk=pid=>layerKids(pid).forEach(l=>{out.push(l);walk(l.id);});walk(null);return out;}
function layerDepth(L){let d=0,p=L;while(p&&p.parent!=null&&d<8){p=layerById(p.parent);d++;}return d;}
function lvis(L){let p=L,n=0;while(p&&n++<10){if(p.vis===false)return false;p=p.parent!=null?layerById(p.parent):null;}return true;}
function llock(L){let p=L,n=0;while(p&&n++<10){if(p.lock)return true;p=p.parent!=null?layerById(p.parent):null;}return false;}
function layerDesc(id){const out=[],walk=pid=>layerKids(pid).forEach(l=>{out.push(l.id);walk(l.id);});walk(id);return out;}
function normLayers(){const d=S.doc;if(!Array.isArray(d.layers)||!d.layers.length)d.layers=[{id:uid++,name:'圖層 1',vis:true,lock:false}];if(!Array.isArray(d.boards))d.boards=[];
  const all=new Set(d.layers.map(l=>l.id));d.layers.forEach(l=>{if(l.parent!=null&&(!all.has(l.parent)||l.parent===l.id))l.parent=null;});
  const ord=layerOrder();if(ord.length!==d.layers.length){d.layers.forEach(l=>l.parent=null);}
  const ids=layerOrder().map(l=>l.id);if(!ids.includes(S.curL))S.curL=ids[ids.length-1];S.objs.forEach(o=>{if(!ids.includes(o.L))o.L=S.curL;});
  const ix=new Map(ids.map((id,i)=>[id,i])),os=S.objs.map((o,i)=>[o,i]);os.sort((a,b)=>ix.get(a[0].L)-ix.get(b[0].L)||a[1]-b[1]);S.objs=os.map(x=>x[0]);
  if(!boardsAll().some(b=>b.id===S.curB))S.curB=0;}
const layerById=id=>S.doc.layers.find(l=>l.id===id);
function addLayer(name,parent){normLayers();const pl=parent!=null?layerById(parent):null;if(parent!=null&&!pl)throw new Error('找不到上層圖層');
  if(pl&&layerDepth(pl)>=4)throw new Error('子圖層最多 5 層');
  const l={id:uid++,name:String(name||(pl?pl.name+' 子圖層 '+(layerKids(pl.id).length+1):'圖層 '+(layerKids(null).length+1))).slice(0,30),vis:true,lock:false,parent:pl?pl.id:null};
  S.doc.layers.push(l);S.curL=l.id;if(pl&&S.lcol)S.lcol.delete(pl.id);return l;}
function delLayer(id){normLayers();const l=layerById(id);if(!l)throw new Error('找不到圖層');if(l.parent==null&&layerKids(null).length<2)throw new Error('至少要留一個圖層');
  const gone=new Set([id,...layerDesc(id)]);S.objs=S.objs.filter(o=>!gone.has(o.L));S.doc.layers=S.doc.layers.filter(x=>!gone.has(x.id));S.sel=S.sel.filter(i=>byId(i));S.curL=l.parent??layerOrder().at(-1).id;}
/* 上下移：只跟同一層的兄弟交換 */
function moveLayer(id,dir){const a=S.doc.layers,L=layerById(id);if(!L)return;const sib=layerKids(L.parent??null),k=sib.indexOf(L),o=sib[k+dir];if(!o)return;const i=a.indexOf(L),j=a.indexOf(o);[a[i],a[j]]=[a[j],a[i]];}
/* 放進別的圖層變成子圖層（to＝null 變回最上層） */
function nestLayer(id,to){const L=layerById(id);if(!L)throw new Error('找不到圖層');if(to!=null){if(to===id||layerDesc(id).includes(to))throw new Error('不能放進自己裡面');const T=layerById(to);if(!T)throw new Error('找不到圖層');if(layerDepth(T)>=4)throw new Error('子圖層最多 5 層');}
  L.parent=to??null;const a=S.doc.layers;a.splice(a.indexOf(L),1);a.push(L);}
function toLayer(id,list){list=list||selObjs();if(!layerById(id))throw new Error('找不到圖層');list.forEach(o=>o.L=id);}
function rowPick(e,ids){if(e.ctrlKey||e.metaKey||e.shiftKey){const has=ids.every(i=>S.sel.includes(i));setSel(has?S.sel.filter(x=>!ids.includes(x)):[...new Set([...S.sel,...ids])]);}else setSel(ids);}
function buildLayers(){normLayers();const box=$('#layers');box.textContent='';$('#lcount').textContent=S.objs.length+' 個';
  let bar=$('#lyrbar');if(!bar){bar=el('div','');bar.id='lyrbar';box.before(bar);
    const B=(t,tip,f)=>{const b=uiBtn(t,()=>{try{f();commit();}catch(e){toast(e.message);}},tip);bar.append(b);};
    B('＋圖層','新增圖層，新畫的東西會放在這層',()=>addLayer());B('＋子圖層','在目前的圖層裡面再加一層',()=>addLayer(null,S.curL));
    bar.append(uiBtn('刪圖層',async()=>{const l=layerById(S.curL),gone=new Set([S.curL,...layerDesc(S.curL)]),n=S.objs.filter(o=>gone.has(o.L)).length;if(n&&!await rabyConfirm(`圖層「${l.name}」（含子圖層）裡有 ${n} 個物件，會一起刪掉（可以復原），要繼續嗎？`,{ok:'刪除',danger:true}))return;try{delLayer(S.curL);commit();}catch(e){toast(e.message);}},'刪掉目前的圖層、子圖層和裡面的東西'));
    B('↑','圖層往上',()=>moveLayer(S.curL,1));B('↓','圖層往下',()=>moveLayer(S.curL,-1));
    B('移出','子圖層移到外面一層',()=>{const L=layerById(S.curL);if(!L||L.parent==null)throw new Error('這已經是最上層的圖層');const P=layerById(L.parent);nestLayer(L.id,P.parent??null);});
    B('移到這層','把選取的物件移到目前的圖層',()=>{if(!S.sel.length)throw new Error('先選物件');toLayer(S.curL);});}
  S.lcol=S.lcol||new Set();S.gcol=S.gcol||new Set();S.gopen=S.gopen||new Set();const gShut=(k,n)=>n>40?!S.gopen.has(k):S.gcol.has(k);/* 成員很多的群組（例如網點）預設收合，面板才不會卡 */
  const objRow=(o,L,pad)=>{const r=el('div','layer sub'+(S.sel.includes(o.id)?' on':'')+(o.visible?'':' off'));r.dataset.oid=o.id;r.draggable=true;r.style.paddingLeft=pad+'px';
    const eye=el('span','eye',o.visible?'●':'○');eye.onclick=e=>{e.stopPropagation();o.visible=!o.visible;commit();};
    const tp=el('span','tp',o.isMask?'遮':o.tp?'沿':({rect:'矩',ellipse:'圓',path:'徑',text:'字',image:'圖'})[o.type]);
    const nm=el('span','nm',o.type==='text'&&/^(段落)?文字 \d+( 複本)*$/.test(o.name)&&(o.text||'').trim()?o.text.trim().split('\n')[0].slice(0,24):o.name);nm.title='點兩下改名';nm.dataset.rid='o'+o.id;nm.ondblclick=e=>{e.stopPropagation();setTimeout(()=>rabyRename(nm,o.name,v=>{o.name=v.slice(0,60);commit();}),0);};
    const lk=el('span','lock',o.locked?'鎖':'·');lk.onclick=e=>{e.stopPropagation();o.locked=!o.locked;commit();};
    r.append(eye,lazyThumb(o,tp),nm,lk);r.onclick=e=>{if(llock(L))return toast('這個圖層鎖住了');S.curL=L.id;rowPick(e,[o.id]);};
    r.ondragstart=e=>e.dataTransfer.setData('text/plain',String(o.id));r.ondragover=e=>{e.preventDefault();r.classList.add('over');};r.ondragleave=()=>r.classList.remove('over');
    r.ondrop=e=>{e.preventDefault();e.stopPropagation();const d=e.dataTransfer.getData('text/plain');if(d[0]==='L')return;const src=byId(+d);if(!src||src===o)return;const mv=(S.sel.includes(src.id)?selObjs():[src]).filter(x=>x!==o);mv.forEach(x=>{x.L=o.L;S.objs.splice(S.objs.indexOf(x),1);});S.objs.splice(S.objs.indexOf(o)+1,0,...mv);commit();};
    return r;};
  const groupRow=(g,mem,L,pad)=>{const k=L.id+':'+g,r=el('div','layer sub grp'+(mem.every(o=>S.sel.includes(o.id))?' on':'')+(mem.some(o=>o.visible)?'':' off'));r.style.paddingLeft=pad+'px';
    const tw=el('span','tw',gShut(k,mem.length)?'▸':'▾');tw.title='展開／收合群組';tw.onclick=e=>{e.stopPropagation();const set=mem.length>40?S.gopen:S.gcol;set.has(k)?set.delete(k):set.add(k);buildLayers();};
    const eye=el('span','eye',mem.some(o=>o.visible)?'●':'○');eye.onclick=e=>{e.stopPropagation();const v=!mem.some(o=>o.visible);mem.forEach(o=>o.visible=v);commit();};
    const nm=el('span','nm',(q=>q?q.tbl?'表格':q.name:'')(mem.find(o=>o.tbl||o.code))||'群組（'+mem.length+'）');const lk=el('span','lock',mem.every(o=>o.locked)?'鎖':'·');lk.onclick=e=>{e.stopPropagation();const v=!mem.every(o=>o.locked);mem.forEach(o=>o.locked=v);commit();};
    r.dataset.mem=mem.map(o=>o.id).join(',');r.append(tw,eye,nm,lk);r.onclick=e=>{if(llock(L))return toast('這個圖層鎖住了');S.curL=L.id;rowPick(e,mem.map(o=>o.id));};r.draggable=true;r.ondragstart=e=>{setSel(mem.map(o=>o.id));e.dataTransfer.setData('text/plain',String(mem[0].id));};return r;};
  const drawLayer=L=>{const dep=layerDepth(L),objs=S.objs.filter(o=>o.L===L.id),h=el('div','lhead'+(L.id===S.curL?' cur':'')+(lvis(L)?'':' off'));h.style.paddingLeft=(4+dep*14)+'px';h.draggable=true;
    const tw=el('span','tw',S.lcol.has(L.id)?'▸':'▾');tw.onclick=e=>{e.stopPropagation();S.lcol.has(L.id)?S.lcol.delete(L.id):S.lcol.add(L.id);buildLayers();};
    const eye=el('span','eye',L.vis===false?'○':'●');eye.title='顯示／隱藏整個圖層（Alt 點＝只顯示這一層）';eye.onclick=e=>{e.stopPropagation();if(e.altKey){const keep=new Set([L.id,...layerDesc(L.id)]);let p=L;while(p&&p.parent!=null){keep.add(p.parent);p=layerById(p.parent);}const others=S.doc.layers.filter(x=>!keep.has(x.id));const anyOn=others.some(x=>x.vis!==false);others.forEach(x=>x.vis=!anyOn);keep.forEach(id=>layerById(id).vis=true);commit();return;}L.vis=L.vis===false;commit();};
    const nm=el('span','nm',(dep?'└ ':'')+L.name);nm.title='點兩下改名；把圖層拖到別的圖層上＝變成它的子圖層';nm.dataset.rid='L'+L.id;nm.ondblclick=e=>{e.stopPropagation();setTimeout(()=>rabyRename(nm,L.name,v=>{L.name=v.slice(0,30);commit();}),0);};
    const lk=el('span','lock',L.lock?'鎖':'·');lk.title='鎖定整個圖層';lk.onclick=e=>{e.stopPropagation();L.lock=!L.lock;if(L.lock){const g=new Set([L.id,...layerDesc(L.id)]);S.sel=S.sel.filter(i=>!g.has(byId(i).L));}commit();};
    const sub=layerDesc(L.id),cnt=S.objs.filter(o=>o.L===L.id||sub.includes(o.L)).length;
    h.append(tw,eye,nm,el('span','cnt',String(cnt)),lk);h.onclick=e=>{S.curL=L.id;if(e.altKey||e.ctrlKey||e.metaKey){if(llock(L))return toast('這個圖層鎖住了');setSel(S.objs.filter(o=>(o.L===L.id||sub.includes(o.L))&&V(o)&&!o.locked).map(o=>o.id));return;}buildLayers();};
    h.title='點＝設成目前圖層；Ctrl 點＝選取這層所有物件';
    h.ondragstart=e=>e.dataTransfer.setData('text/plain','L'+L.id);
    h.ondragover=e=>{e.preventDefault();h.classList.add('over');};h.ondragleave=()=>h.classList.remove('over');
    h.ondrop=e=>{e.preventDefault();h.classList.remove('over');const d=e.dataTransfer.getData('text/plain');
      if(d[0]==='L'){try{nestLayer(+d.slice(1),L.id);commit();toast('已變成「'+L.name+'」的子圖層');}catch(er){toast(er.message);}return;}
      const src=byId(+d);if(!src)return;const ids=S.sel.includes(src.id)?S.sel:[src.id];ids.forEach(i=>{const o=byId(i);if(o){o.L=L.id;S.objs.splice(S.objs.indexOf(o),1);S.objs.push(o);}});commit();};
    box.append(h);if(S.lcol.has(L.id))return;
    layerKids(L.id).slice().reverse().forEach(drawLayer);
    const pad=10+dep*14,done=new Set();
    for(let i=objs.length-1;i>=0;i--){const o=objs[i];if(done.has(o.id))continue;
      if(o.g){const mem=objs.filter(x=>x.g===o.g).reverse();if(mem.length>1){mem.forEach(x=>done.add(x.id));box.append(groupRow(o.g,mem,L,pad));if(!gShut(L.id+':'+o.g,mem.length)){const sh=mem.length>300?[...mem.filter(x=>S.sel.includes(x.id)).slice(0,50),...mem.filter(x=>!S.sel.includes(x.id))].slice(0,300):mem;sh.forEach(x=>box.append(objRow(x,L,pad+16)));if(mem.length>sh.length)box.append(el('div','layer sub more',`…還有 ${mem.length-sh.length} 個（在畫面上點兩下進入群組選取）`));}continue;}}
      box.append(objRow(o,L,pad));}};
  layerKids(null).slice().reverse().forEach(drawLayer);
  const tail=el('div','ltail','把圖層拖到這裡＝移到最外層');tail.ondragover=e=>{e.preventDefault();tail.classList.add('over');};tail.ondragleave=()=>tail.classList.remove('over');
  tail.ondrop=e=>{e.preventDefault();tail.classList.remove('over');const d=e.dataTransfer.getData('text/plain');if(d[0]!=='L')return;try{nestLayer(+d.slice(1),null);commit();}catch(er){toast(er.message);}};
  if(S.doc.layers.some(l=>l.parent!=null))box.append(tail);}

/* --- 多個畫板：第 1 個是 S.doc（0,0），其他在 S.doc.boards --- */
function boardsAll(){return[{id:0,name:S.doc.name0||'畫板 1',x:0,y:0,w:S.doc.w,h:S.doc.h},...(S.doc.boards||[])];}
function curBoard(){const a=boardsAll();return a.find(b=>b.id===S.curB)||a[0];}
function drawBoards(){let g=$('#xb');if(!g){g=sv('g',{id:'xb'});$('#board').before(g);}g.textContent='';const u=1/S.zoom,all=boardsAll(),cb=curBoard();
  (S.doc.boards||[]).forEach(b=>{g.append(sv('rect',{x:b.x,y:b.y,width:b.w,height:b.h,fill:S.doc.bgOn?S.doc.bg:'#ffffff','fill-opacity':S.doc.bgOn?1:.12}));g.append(sv('rect',{x:b.x,y:b.y,width:b.w,height:b.h,fill:'none',stroke:'#000','stroke-width':u,'pointer-events':'none'}));});
  if(all.length>1)all.forEach(b=>{const t=sv('text',{x:b.x,y:b.y-7*u,'font-size':13*u,fill:b.id===cb.id?'#ff9a3d':'#9a9ca6','font-family':'sans-serif',style:'cursor:move;user-select:none'});t.textContent=b.name+(b.id===cb.id?'（目前）':'')+'  ⠿';g.append(t);
    const hit=sv('rect',{x:b.x,y:b.y-20*u,width:Math.max(b.w*.6,60*u),height:16*u,fill:'transparent',style:'cursor:move'});hit.dataset.board=b.id;g.append(hit);});}
function addBoard(o={}){const all=boardsAll(),c=curBoard(),right=Math.max(...all.map(b=>b.x+b.w));const b={id:uid++,name:String(o.name||'畫板 '+(all.length+1)).slice(0,30),x:o.x!=null?+o.x:right+120,y:o.y!=null?+o.y:0,w:Math.round(clamp(+o.w||c.w,16,20000)),h:Math.round(clamp(+o.h||c.h,16,20000))};S.doc.boards.push(b);S.curB=b.id;return b;}
function setBoard(id,o){if(id===0){if(o.w)S.doc.w=Math.round(clamp(+o.w,16,20000));if(o.h)S.doc.h=Math.round(clamp(+o.h,16,20000));if(o.name)S.doc.name0=String(o.name).slice(0,30);return;}
  const b=S.doc.boards.find(x=>x.id===id);if(!b)throw new Error('找不到畫板');['x','y','w','h'].forEach(k=>{if(o[k]!=null&&isFinite(+o[k]))b[k]=k==='w'||k==='h'?Math.round(clamp(+o[k],16,20000)):Math.round(+o[k]);});if(o.name)b.name=String(o.name).slice(0,30);}
function delBoard(id){if(id===0)throw new Error('第一個畫板不能刪');S.doc.boards=S.doc.boards.filter(b=>b.id!==id);if(S.curB===id)S.curB=0;}
/* 匯出 PDF（v44）：shared/svg2pdf.js。形狀是向量；文字、圖片、漸層、陰影模糊、剪裁的東西變 300dpi 圖片（照實告訴使用者） */
async function exportPDF(bd,po){const list=bd==='all'?boardsAll():[(bd&&bd.w)?bd:curBoard()];if(!window.rabySvgPdf)return toast('PDF 元件還在載入，請再按一次');
  if(!po){const v=await rabyChoose('匯出 PDF',[['screen','一般','看、傳給客戶、辦公室列印'],['print3','印刷用（出血 3mm＋裁切線）','背景、滿版圖要先拉到畫板外 3mm，印刷廠裁切才不會留白邊'],['print5','印刷用（出血 5mm＋裁切線）','大型輸出、海報、布條常用']],{def:0,check:['印刷用的顏色轉成印刷四色（CMYK）',true]});if(!v)return;po=v.value==='screen'?{}:{bleed:v.value==='print3'?3:5,marks:true,cmyk:v.checked};}
  const ppis=list.map(boardPpi),bls=ppis.map(p=>(+po.bleed||0)/25.4*p);toast('正在做 PDF…');
  await fontsFor(S.objs.filter(o=>o.type==='text'&&V(o)),!po.quiet);
  const bgKeep=S.doc.bgOn;let blob;try{blob=await rabySvgPdf.make(list.map((b,i)=>toSVG(b,bls[i])),{dpi:300,ppis,bleeds:bls,marks:!!po.marks,cmyk:!!po.cmyk});}catch(e){toast('匯出 PDF 失敗：'+e.message);return;}finally{S.doc.bgOn=bgKeep;}
  const b0=list[0];download(blob,`raby-ai-${list.length>1?'all':(b0.name?b0.name.replace(/[\\/:*?"<>|]/g,'')+'-':'')}${stamp()}.pdf`);
  const bl=bls[0],pw=(bl?`（含出血 ${po.bleed}mm${po.marks?'和裁切線':''}${po.cmyk?'，印刷四色 CMYK':''}）`:po.cmyk?'（印刷四色 CMYK）':'');const cn=po.cmyk?'。四色是照一般銅版紙換算的，正式印刷顏色以打樣為準':'';{const bad=printBad();if(bad.length&&bl)setTimeout(()=>toast(`提醒：有 ${bad.length} 個顏色太鮮豔，四色印刷印不出來（會偏暗偏灰）。檢視選單「印刷顏色檢查」可以一鍵換掉`),3500);}
  toast((blob.rasterCount?`PDF 已下載${pw}（${list.length} 頁）。形狀和漸層是向量${blob.outlined?`，${blob.outlined} 段文字變成清楚的線條`:''}；有 ${blob.rasterCount} 個物件（圖片、特效，或讀不到字型的文字）放成 300dpi 圖片，印刷沒問題${cn}`:`PDF 已下載${pw}（${list.length} 頁），全部是向量${blob.outlined?'（文字變成清楚的線條，不能再改字）':''}${cn}`)+aiSpot.info(blob));return blob;}
/* v544 存成 .ai、.eps：.ai 是 PDF 格式的內容（Illustrator CS 以後都這樣開），全部畫板都在裡面；.eps 一次一個畫板 */
async function exportAI(po){po=po||{};if(!S.objs.length)throw new Error('畫板上還沒有東西');const list=po.board?[curBoard()]:boardsAll(),ppis=list.map(boardPpi),bls=ppis.map(p=>(+po.bleed||0)/25.4*p);toast('正在做 .ai…');await fontsFor(S.objs.filter(o=>o.type==='text'&&V(o)),!po.quiet);
  const p=await rabySvgPdf.make(list.map((b,i)=>toSVG(b,bls[i])),{dpi:300,ppis,bleeds:bls,cmyk:!!po.cmyk}),blob=new Blob([p],{type:'application/illustrator'});if(!po.noDownload)download(blob,`raby-ai-${stamp()}.ai`);
  toast(`.ai 已下載（${list.length} 個畫板）。形狀可以直接改${p.outlined?'，文字已經轉成外框':''}${p.rasterCount?`；${p.rasterCount} 個物件（照片、特效或讀不到字型的文字）是圖片`:''}${aiSpot.info(p)}`);return{blob,boards:list.length,raster:p.rasterCount,outlined:p.outlined};}
async function exportEPS(bd,po){po=po||{};if(!S.objs.length)throw new Error('畫板上還沒有東西');if(!bd||!bd.w)bd=curBoard();const ppi=boardPpi(bd),bl=(+po.bleed||0)/25.4*ppi;toast('正在做 .eps…');await fontsFor(S.objs.filter(o=>o.type==='text'&&V(o)),!po.quiet);
  const blob=await rabySvgPdf.eps(toSVG(bd,bl),{dpi:300,ppi,bleed:bl,cmyk:!!po.cmyk,title:S.doc.fname});if(!po.noDownload)download(blob,`raby-ai-${stamp()}.eps`);
  toast(`.eps 已下載${po.cmyk?'（印刷四色）':''}。${blob.outlined?'文字已經轉成外框。':''}${blob.rasterCount?`有 ${blob.rasterCount} 個物件（半透明、特效，或讀不到字型的文字）合成 300dpi 圖片，因為 EPS 不能存半透明`:'全部是向量'}${aiSpot.info(blob)}`);return{blob,raster:blob.rasterCount,outlined:blob.outlined};}
async function printFileUI(kind){if(!S.objs.length)return toast('畫板上還沒有東西');const eps=kind==='eps',v=await rabyChoose(eps?'存成 .eps':'存成 .ai',[['rgb','一般顏色','給設計師接著改、螢幕上用'],['cmyk','印刷四色（CMYK）','給印刷廠；照一般銅版紙換算，正式顏色以打樣為準']],{def:eps?1:0,check:['多留 3mm 出血（滿版的圖要先拉到畫板外面）',false]});if(!v)return;const o={cmyk:v.value==='cmyk',bleed:v.checked?3:0};try{await(eps?exportEPS(null,o):exportAI(o));}catch(e){toast((eps?'.eps':'.ai')+' 沒有存成：'+e.message);}}
async function exportAllBoards(kind){const all=boardsAll();let k=1;if(kind==='png'){k=await askScale(all[0]);if(!k)return;}all.forEach((b,i)=>setTimeout(()=>kind==='png'?exportPNG(b,k):exportSVG(b),i*400));toast(`匯出 ${all.length} 個畫板`);}
function boardProps(P){P.append(el('h4','','畫板'));const all=boardsAll(),cb=curBoard();
  all.forEach(b=>{const r=el('div','brow'+(b.id===cb.id?' cur':''));const nm=el('input');nm.value=b.name;nm.onchange=()=>{setBoard(b.id,{name:nm.value});commit();};
    const go=uiBtn('看',()=>{S.curB=b.id;fit();buildProps();},'切到這個畫板（匯出、符合視窗都以它為準）');r.append(go,nm);
    if(b.id)r.append(uiBtn('✕',async()=>{if(S.objs.length&&!await rabyConfirm('刪掉畫板「'+b.name+'」？上面的物件會留著',{ok:'刪除',danger:true}))return;delBoard(b.id);commit();fit();},'刪除畫板'));P.append(r);});
  const num=k=>uiNum(()=>curBoard()[k],v=>{setBoard(cb.id,{[k]:k==='w'||k==='h'?Math.max(16,Math.round(v)):v});},{u:1,nice:k==='w'||k==='h'});
  {const i=el('input');i.type='text';i.id='docName';i.value=S.doc.fname||'';i.placeholder='匯出的檔名';i.style.flex='1';i.onchange=()=>setFname(i.value);i.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')i.blur();};P.append(uiRow('文件名稱',i));}
  P.append(uiRow('尺寸',num('w'),num('h'),el('span','uLab',unitOf())));{const us=el('select');UNITS.forEach(([v,n])=>us.append(new Option(n,v)));us.value=unitOf();us.onchange=()=>setUnit(us.value);us.title='這份文件的尺寸用什麼單位顯示';P.append(uiRow('單位',us));}if(cb.id)P.append(uiRow('位置 X/Y',num('x'),num('y')));
  P.append(uiRow('背景',uiColor(()=>S.doc.bg,v=>S.doc.bg=v),uiCheck(()=>!S.doc.bgOn,v=>S.doc.bgOn=!v,'透明')));
  {const sel=el('select');[[96,'螢幕用（96）'],[150,'150'],[300,'印刷用（300）'],[350,'350']].forEach(([v,n])=>sel.append(new Option(n,v)));const pp=boardPpi(cb);if(![96,150,300,350].includes(pp))sel.append(new Option(String(pp),pp));sel.value=pp;sel.title='每英寸幾個單位：決定匯出 PDF 印出來的實際大小';sel.onchange=()=>{setPpi(cb,+sel.value);commit();};
   const cm=v=>(v/boardPpi(cb)*2.54).toFixed(1);P.append(uiRow('印刷解析度',sel,el('span','',`印出 ${cm(cb.w)}×${cm(cb.h)} 公分`)));}
  const bb=el('div','btns');bb.append(uiBtn('＋新增畫板',addBoardUI,'在右邊加一個畫板，可選常用尺寸'),uiBtn('全部匯出 PNG',()=>exportAllBoards('png')),uiBtn('全部匯出 SVG',()=>exportAllBoards('svg')),uiBtn('全部匯出 PDF（多頁）',()=>exportPDF('all')));P.append(bb);
  const t=el('p','',all.length>1?'上方的「匯出」會匯出目前的畫板。':'沒有選取物件。用左邊的工具開始畫，或匯入 SVG。');t.style.color='var(--mut)';P.append(t);}

/* --- 多色漸層：fill.st = [[位置0-1, 顏色, 不透明 0-1], …] --- */
function ensureSt(f){if(!f.st||f.st.length<2)f.st=[[0,f.c,1],[1,f.c2||f.c,1]];return f.st;}
function syncSt(f){f.st.sort((a,b)=>a[0]-b[0]);f.c=f.st[0][1];f.c2=f.st[f.st.length-1][1];}
function stopsUI(P,list){const p=list[0],st=ensureSt(p.fill),all=f=>{list.forEach(o=>{o.fill.st=st.map(q=>[...q]);f&&f(o);});};
  const bar=el('div','gbar');const paintBar=()=>{const css=st.map(q=>{const[r,g,b]=hexRgb(q[1]);return`rgba(${r},${g},${b},${q[2]==null?1:q[2]}) ${Math.round(q[0]*100)}%`;}).join(',');bar.style.background=`linear-gradient(90deg,${css}),repeating-conic-gradient(#bbb 0 25%,#fff 0 50%) 0 0/10px 10px`;};paintBar();P.append(uiRow('漸層',bar));
  st.forEach((q,i)=>{const c=el('input');c.type='color';c.value=q[1];c.oninput=()=>{q[1]=c.value;all();paintBar();render();};c.onchange=()=>{syncSt(p.fill);all(o=>syncSt(o.fill));commit();};
    const pos=el('input');pos.type='range';pos.min=0;pos.max=100;pos.value=Math.round(q[0]*100);pos.style.width='80px';pos.oninput=()=>{q[0]=pos.value/100;all();paintBar();render();};pos.onchange=()=>{syncSt(p.fill);all(o=>syncSt(o.fill));commit();};
    const op=el('input');op.type='number';op.min=0;op.max=100;op.value=Math.round((q[2]==null?1:q[2])*100);op.title='不透明 %';op.style.width='50px';op.oninput=()=>{q[2]=clamp(+op.value||0,0,100)/100;all();paintBar();render();};op.onchange=()=>commit();
    const row=uiRow(i===0?'顏色點':'',c,pos,op);if(st.length>2)row.append(uiBtn('✕',()=>{st.splice(i,1);syncSt(p.fill);all(o=>syncSt(o.fill));commit();},'刪掉這個顏色點'));P.append(row);});
  P.append(uiRow('',uiBtn('＋加一個顏色',()=>{let gi=0,gd=-1;for(let i=0;i<st.length-1;i++){const d=st[i+1][0]-st[i][0];if(d>gd){gd=d;gi=i;}}const a=st[gi],b=st[gi+1];st.splice(gi+1,0,[(a[0]+b[0])/2,mixHex(a[1],b[1],.5),((a[2]??1)+(b[2]??1))/2]);all();commit();},'在最大的空隙中間加一個顏色點'),el('span','','位置｜不透明%')));}

/* --- 文字沿路徑：文字的 tp 指向一條路徑，po 是起點 % --- */
/* v589 路徑文字和它那條看不見的線是一組：選到整組時，字型、大小、顏色都只管文字 */
function tpLone(l){const u=new Set(l.filter(o=>o.type==='text'&&o.tp).map(o=>o.tp));return u.size?l.filter(o=>!(u.has(o.id)&&!(o.stroke&&o.stroke.on)&&(!o.fill||o.fill.t==='none'))):l;}
function tpOf(o){if(o.type!=='text'||!o.tp)return null;const p=byId(o.tp);return p&&p.type==='path'?p:null;}
function textOnPath(t,p){if(!t||t.type!=='text')throw new Error('要選一個文字和一條路徑');if(!p)throw new Error('要選一條路徑（或形狀）');
  if(p.type==='rect'||p.type==='ellipse'){const n=toPath(p);S.objs[S.objs.indexOf(p)]=n;p=n;}if(p.type!=='path')throw new Error('第二個要是路徑或形狀');
  t.tp=p.id;t.po=t.po||0;t.text=t.text.split('\n').join(' ');p.fill={...p.fill,t:'none'};p.stroke={...p.stroke,on:false};const g=uid++;t.g=g;p.g=g;S.sel=[t.id,p.id];}
function textOffPath(t){if(!t||!t.tp)throw new Error('這個文字沒有沿著路徑');const p=byId(t.tp);delete t.tp;delete t.po;delete t.tpf;delete t.tpb;if(p){delete p.g;p.stroke={...p.stroke,on:true};}delete t.g;const b=p?aabb([p]):null;if(b){t.x=b.x;t.y=b.y+b.h/2;}}
/* v569 每段文字自己一條看不見的路徑 #tp文字id：封閉的路徑把起點轉到文字開始的地方（圓形徽章的字置中在正上方也不會被切掉），
   tpf＝翻到另一側（路徑倒著走，字就變成在圓的下半部由左往右讀），tpb＝離線多遠（字級的 %，負的往線的另一邊），po＝對齊點在路徑的幾 %（照原本的方向）。 */
function tpGeom(o,p){let sub=lcSub(p.subs[0]),n=sub.nodes.map(q=>({...q})),po=((o.po||0)%100+100)%100/100;if(o.tpf){n=n.reverse().map(q=>({...q,ix:q.ox,iy:q.oy,ox:q.ix,oy:q.iy}));if(sub.closed)n=[n[n.length-1],...n.slice(0,-1)];po=1-po;}
  const al={start:0,middle:.5,end:1}[o.anchor]||0;if(!sub.closed)return{d:pathD({subs:[{closed:false,nodes:n}]}),off:po*100};
  const M=n.length,L=[],len=(a,b)=>{let l=0,x=a.x,y=a.y;for(let k=1;k<=24;k++){const q=bez(a,b,k/24);l+=Math.hypot(q[0]-x,q[1]-y);x=q[0];y=q[1];}return l;};let T=0;for(let k=0;k<M;k++){const l=len(n[k],n[(k+1)%M]);L.push(l);T+=l;}
  let want=(((po-al)%1)+1)%1*T,k=0;while(k<M-1&&want>=L[k])want-=L[k++];const a=n[k],b=n[(k+1)%M];let t=0;if(want>1e-6&&L[k]){let l=0,x=a.x,y=a.y;for(let q=1;q<=200;q++){const z=bez(a,b,q/200);l+=Math.hypot(z[0]-x,z[1]-y);x=z[0];y=z[1];if(l>=want){t=q/200;break;}}}
  let nodes;if(!t)nodes=[...n.slice(k),...n.slice(0,k)];else{const c=[a.x,a.y,a.ox,a.oy,b.ix,b.iy,b.x,b.y],A=rabyBool.cut(c,0,t),B=rabyBool.cut(c,t,1),st={x:B[0],y:B[1],ix:A[4],iy:A[5],ox:B[2],oy:B[3]},rest=[...n.slice(k+1),...n.slice(0,k+1)];rest[0]={...rest[0],ix:B[4],iy:B[5]};const e=rest.length-1;rest[e]={...rest[e],ox:A[2],oy:A[3]};if(rest.length===1)rest[0].ix=B[4],rest[0].iy=B[5];nodes=[st,...rest];}
  return{d:pathD({subs:[{closed:true,nodes}]}),off:al*100};}
const tpAttr=(o,p)=>({off:tpGeom(o,p).off,dy:-(o.tpb||0)/100*o.size});
function tpDefs(){return S.objs.filter(o=>V(o)&&tpOf(o)).map(o=>`<path id="tp${o.id}" d="${tpGeom(o,tpOf(o)).d}"/>`).join('');}

/* --- 文字轉外框：用同一個字型畫在大畫布上再描成路徑（形狀是描出來的，很接近但不是字型檔裡的原始曲線） --- */
/* 沿路徑的字：一個字一個字轉外框，再搬到畫面上那個字的位置和角度 */
function outlineOnPath(o){const e=els.get(o.id),n=e?e.getNumberOfChars():0,subs=[];if(!n)throw new Error('這段文字現在看不到，不能轉外框');const s=o.text.replace(/\n/g,' ');
  for(let i=0;i<Math.min(n,s.length);i++){const cp=s.codePointAt(i);if(cp>65535&&i&&s.codePointAt(i-1)>65535)continue;const ch=String.fromCodePoint(cp);if(!ch.trim())continue;let p,q;try{p=e.getStartPositionOfChar(i);q=e.getRotationOfChar(i);}catch(_){continue;}
    const c={...clone(o),id:uid++,text:ch,x:0,y:0,anchor:'start',rot:0};['tp','po','tpf','tpb','rich','ls','ul','g'].forEach(k=>delete c[k]);const m=outlineText(c),a=rad(q);if(m.type!=='path')continue;
    mapSubs(m,m,(x,y)=>[p.x+x*Math.cos(a)-y*Math.sin(a),p.y+x*Math.sin(a)+y*Math.cos(a)]);subs.push(...m.subs);}
  if(!subs.length)throw new Error('這段文字沒有可以轉的筆畫');const k={...clone(o),type:'path',subs,rot:0,name:'外框 '+o.text.slice(0,12)};['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','tp','po','tpf','tpb','rich','g'].forEach(z=>delete k[z]);
  const P=tpOf(o),i=S.objs.indexOf(o);k.id=o.id;if(i>=0)S.objs[i]=k;if(P&&P.g===o.g)delete P.g;return k;}
function outlineText(o){if(!o||o.type!=='text')throw new Error('先選文字');if(tpOf(o))return outlineOnPath(o);
  const lines=o.text.split('\n'),lh=o.lh||1.25,k=clamp(220/o.size,.05,40),fs=o.size*k,c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});
  const font=`${o.italic?'italic ':''}${o.weight||400} ${fs}px ${o.font}`;x.font=font;x.letterSpacing=(o.ls?fs*o.ls/1000:0)+'px';const ws=lines.map(s=>x.measureText(s||' ').width),mw=Math.max(...ws),pad=Math.ceil(fs*.6);
  const al={start:0,middle:.5,end:1}[o.anchor]||0;c.width=Math.ceil(mw+pad*2);c.height=Math.ceil(fs*1.5+(lines.length-1)*fs*lh+pad*2);if(c.width*c.height>36e6)throw new Error('文字太長，請分段轉外框');
  const OX=pad+mw*al,OY=pad+fs*1.1;x.font=font;x.letterSpacing=(o.ls?fs*o.ls/1000:0)+'px';x.textAlign={start:'left',middle:'center',end:'right'}[o.anchor]||'left';x.fillStyle='#000';
  lines.forEach((s,i)=>{const y=OY+i*fs*lh;x.fillText(s,OX,y);if(o.ul){const w=ws[i];x.fillRect(OX-w*al,y+fs*.1,w,Math.max(1,fs*.06));}});
  const subs=softSubs(new Uint32Array(x.getImageData(0,0,c.width,c.height).data.buffer),c.width,c.height,k);if(!subs.length)throw new Error('這段文字沒有可以轉的筆畫');const bo=tboxes.get(o.id);
  const n={...clone(o),type:'path',subs,name:'外框 '+o.text.slice(0,12)};['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','rot'].forEach(kk=>delete n[kk]);n.rot=0;
  mapSubs(n,n,(px,py)=>[o.x+(px-OX)/k,o.y+(py-OY)/k]);if(o.rot&&bo)mapSubs(n,n,(px,py)=>rotP(px,py,bo.x+bo.width/2,bo.y+bo.height/2,rad(o.rot)));
  const at=S.objs.indexOf(o);if(at>=0){S.objs[at]=n;S.sel=[n.id];}return n;}

/* --- 筆畫外形（筆刷、橡皮擦共用） --- */
function strokePts(pts,minD){const out=[pts[0]];for(const p of pts){const l=out[out.length-1];if(Math.hypot(p.x-l.x,p.y-l.y)>=minD)out.push(p);}if(out.length===1&&pts.length>1)out.push(pts[pts.length-1]);
  return out.map((p,i)=>{if(i===0||i===out.length-1)return p;const a=out[i-1],b=out[i+1];return{...p,x:(a.x+2*p.x+b.x)/4,y:(a.y+2*p.y+b.y)/4};});}
function brushOutline(pts,size,kind){const n=pts.length;if(n<2)return null;const L=[0];for(let i=1;i<n;i++)L.push(L[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));const T=L[n-1]||1,pen=pts.some(p=>p.p>0&&p.p!==.5);
  const W=pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],th=Math.atan2(b.y-a.y,b.x-a.x);let w=size;
    if(kind==='taper'){const t=L[i]/T;w=size*Math.max(.08,Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,t))),.55));}
    else if(kind==='callig')w=size*(.18+.82*Math.abs(Math.sin(th-Math.PI/4)));
    if(pen)w*=.3+1.4*(p.p||.5);return{th,w:Math.max(.2,w)};});
  const left=[],right=[];pts.forEach((p,i)=>{const{th,w}=W[i],nx=-Math.sin(th),ny=Math.cos(th);if(kind==='callig'){const k=(pen?.3+1.4*(p.p||.5):1)*size/2,cx=Math.cos(-Math.PI/4)*k,cy=Math.sin(-Math.PI/4)*k;left.push({x:p.x+cx,y:p.y+cy});right.push({x:p.x-cx,y:p.y-cy});}
    else{left.push({x:p.x+nx*w/2,y:p.y+ny*w/2});right.push({x:p.x-nx*w/2,y:p.y-ny*w/2});}});
  const cap=(p,th,w,dir)=>{const o=[];for(let k=1;k<8;k++){const a=th+dir*Math.PI/2-dir*Math.PI*k/8;o.push({x:p.x+Math.cos(a)*w/2,y:p.y+Math.sin(a)*w/2});}return o;};
  const e=W[n-1],s=W[0];return[...left,...(kind==='callig'?[]:cap(pts[n-1],e.th,e.w,1)),...right.reverse(),...(kind==='callig'?[]:cap(pts[0],s.th+Math.PI,s.w,1))];}
function makeBrush(pts){const size=S.bsize||12,kind=S.bkind||'taper',p=strokePts(pts,Math.max(1,1.5/S.zoom));if(p.length<2)return null;const ol=brushOutline(p,size,kind);if(!ol)return null;
  const o=newObj('path',{subs:[{closed:true,nodes:curveNodes(simplifyClosed(ol,Math.max(.25,.35/S.zoom)))}]});o.fill={t:'solid',c:S.style.stroke,c2:'#ffffff',a:0};o.stroke={...o.stroke,on:false};o.name=autoName('筆刷');S.objs.push(o);S.sel=[o.id];return o;}

/* --- 環形、多個洞也能減：rings 是 [[{x,y}]] --- */
function flatSub(s){s=lcSub(s);const n=s.nodes,pts=[];for(let i=0;i<n.length;i++){const a=n[i],b=n[(i+1)%n.length],straight=a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y;pts.push({x:a.x,y:a.y});if(!straight)for(let k=1;k<16;k++){const[x,y]=bez(a,b,k/16);pts.push({x,y});}}return pts;}
function groupRings(polys){const outs=[];polys.forEach((p,i)=>{const inside=polys.some((q,j)=>j!==i&&inPoly(p[0],q)&&Math.abs(polyArea(q))>Math.abs(polyArea(p)));if(!inside)outs.push({o:p,h:[]});});
  polys.forEach(p=>{if(outs.some(x=>x.o===p))return;const t=outs.find(x=>inPoly(p[0],x.o));if(t)t.h.push(p);});return outs;}
const bboxPts=p=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of p){x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);}return{x0,y0,x1,y1};};
const bbHit=(a,b)=>a.x0<=b.x1&&a.x1>=b.x0&&a.y0<=b.y1&&a.y1>=b.y0;
function capsules(pts,w){const r=w/2,out=[];if(pts.length===1){const P=[];for(let k=0;k<16;k++){const t=k/16*Math.PI*2;P.push({x:pts[0].x+Math.cos(t)*r,y:pts[0].y+Math.sin(t)*r});}return[P];}
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(Math.hypot(b.x-a.x,b.y-a.y)<1e-6)continue;const th=Math.atan2(b.y-a.y,b.x-a.x),P=[];for(let k=0;k<=8;k++){const t=th-Math.PI/2+Math.PI*k/8;P.push({x:b.x+Math.cos(t)*r,y:b.y+Math.sin(t)*r});}for(let k=0;k<=8;k++){const t=th+Math.PI/2+Math.PI*k/8;P.push({x:a.x+Math.cos(t)*r,y:a.y+Math.sin(t)*r});}out.push(P);}return out;}
/* 一筆的外形：一節一節的膠囊合起來，再描成順的曲線 */
function strokeShape(pts,w){const A=rabyBool.make([{subs:capsules(pts,w).map(P=>({nodes:P.map(q=>N(q.x,q.y))})),rule:'nonzero'}]);return{subs:A.run(s=>s[0]).map(l=>{const nd=fitNodes(rabyBool.poly(l.nodes,2),w*.012);return{nodes:nd.length>2?nd:l.nodes};}),rule:'nonzero'};}
function eraseWith(pts,targets){const w=S.esize||20,p=simplify(strokePts(pts,Math.max(1,2/S.zoom)),Math.max(.5,w/8)),cb=bboxPts(capsules(p,w).flat());let n=0,skip=0,C=null;
  targets=targets||S.objs.filter(o=>V(o)&&!Lk(o));
  for(const o0 of [...targets]){if(o0.type==='text'||o0.type==='image')continue;const b=aabb([o0]);if(!bbHit({x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h},cb))continue;
    const o=toPath(o0.type==='path'?o0:clone(o0));if(o.subs.some(s=>!s.closed)){skip++;continue;}const sh=boolShape(o0);if(!sh)continue;C=C||strokeShape(p,w);
    const A=rabyBool.make([sh,C]);if(!A.run(s=>s[0]&&s[1]).length)continue;const L=A.run(s=>s[0]&&!s[1]),i=S.objs.indexOf(o0);
    if(!L.length)S.objs.splice(i,1);else{o.subs=L.map(l=>({closed:true,nodes:l.nodes.map(q=>isSmooth(q)?{...q,t:'s'}:q)}));o.rot=0;delete o.rule;S.objs[i]=o;}n++;}
  S.sel=S.sel.filter(id=>byId(id));return{n,skip};}

/* --- 剪刀：在路徑上點一下剪開 --- */
function scissorsAt(raw){let o=null;for(let i=S.objs.length-1;i>=0;i--){const x=S.objs[i];if(!V(x)||Lk(x)||!['path','rect','ellipse'].includes(x.type))continue;const p=x.type==='path'?x:toPath(clone(x)),h=nearestOnPath(p,raw);if(h&&h.d<8/S.zoom){o=x;break;}}
  if(!o)return toast('要點在路徑的線上才能剪開');if(o.type!=='path'){const p=toPath(o);S.objs[S.objs.indexOf(o)]=p;o=p;}
  insertNode(o,nearestOnPath(o,raw));const{si,ni}=S.node,s=o.subs[si],n=s.nodes[ni];
  if(s.closed){const r=[...s.nodes.slice(ni),...s.nodes.slice(0,ni)];r[0]={...n,ix:n.x,iy:n.y};r.push({...n,ox:n.x,oy:n.y});s.nodes=r;s.closed=false;}
  else{const A=s.nodes.slice(0,ni+1),B=s.nodes.slice(ni);A[A.length-1]={...n,ox:n.x,oy:n.y};B[0]={...n,ix:n.x,iy:n.y};
    if(o.subs.length===1){s.nodes=A;const c=clone(o);c.id=uid++;c.name=o.name+' 剪開';c.subs=[{closed:false,nodes:B}];delete c.g;S.objs.splice(S.objs.indexOf(o)+1,0,c);}else o.subs.splice(si,1,{closed:false,nodes:A},{closed:false,nodes:B});}
  S.node=null;S.sel=[o.id];commit();toast('已剪開。用「錨點」工具可以把端點拖開');}

/* --- 形狀建立：選好幾個重疊的形狀，拖過去的區塊合成一個；按 Alt 點一下刪掉那塊 --- */
let BR=null;
function pushPieces(res,ins,out){groupRings(res).forEach(g=>out.push({rings:[g.o,...g.h],ins}));}
function buildRegions(){const list=shapesOf(selObjs()).filter(o=>!Lk(o)).sort((a,b)=>S.objs.indexOf(a)-S.objs.indexOf(b));if(list.length<2)return{err:'先用「選取」框選 2 個以上重疊的形狀，再換這個工具'};if(list.length>200)return{err:'一次最多 200 個形狀'};
  const P=list.map(boolShape);if(P.some(x=>!x))return{err:'選到的東西裡有一條直線，沒有面積不能組合（先用「線條轉成形狀」）'};
  const arr=rabyBool.make(P),R=arr.regions(),mx=Math.max(...R.map(r=>r.area),0),regs=R.map((r,i)=>({i,ins:r.ins,area:r.area,loops:r.loops,rings:r.loops.map(l=>rabyBool.poly(l.nodes,12))})).filter(r=>r.area>Math.max(.5,mx*1e-5));
  return{list,regs,arr};}
const inRegion=(r,p)=>r.rings.reduce((c,q)=>c^inPoly(p,q),false);
function regionAt(p){if(!BR||!BR.regs)return-1;for(let i=BR.regs.length-1;i>=0;i--)if(inRegion(BR.regs[i],p))return i;return-1;}
function builderRefresh(){BR=buildRegions();if(BR.err){$('#sHint').textContent=BR.err;}else $('#sHint').textContent=`找到 ${BR.regs.length} 塊。拖過要合併的區塊，按住 Alt 點一下刪掉那塊`;}
function builderOverlay(){if(!BR||!BR.regs)return;const u=1/S.zoom,hl=new Set([...(drag&&drag.mode==='builder'?drag.hit:[]),...(S.bHover>=0?[S.bHover]:[])]);
  BR.regs.forEach((r,i)=>overlay.append(sv('path',{d:pathD({subs:r.loops.map(l=>({closed:true,nodes:l.nodes}))}),'fill-rule':'evenodd',fill:hl.has(i)?(drag&&drag.alt?'#ff3d3d55':'#4da3ff55'):'none',stroke:'#4da3ff','stroke-width':u,'stroke-dasharray':`${3*u} ${3*u}`,'pointer-events':'none'})));}
/* 合起來的那幾塊變成一個新形狀（顏色跟著一開始按的那塊）；原本的形狀扣掉那幾塊，沒碰到的完全不動 */
function builderApply(hit,alt){if(!BR||!BR.regs||!hit.length)return;const{list,regs,arr}=BR,ids=hit.map(i=>regs[i].i),k0=regs[hit[0]].ins,made=[],touch=new Set(hit.flatMap(i=>regs[i].ins));let merged=null;
  if(!alt){merged=loopsToObj(list[k0[k0.length-1]],arr.merge(ids),'合併');}
  const top=Math.max(...[...touch].map(k=>S.objs.indexOf(list[k]))),objs=[];S.objs.forEach((o,i)=>{const k=list.indexOf(o);if(k>=0&&touch.has(k)){const L=arr.minus(k,ids);if(L.length)rabyBool.islands(L).forEach(I=>{const m=loopsToObj(o,I,'區塊');m.L=o.L;made.push(m);objs.push(m);});}else{objs.push(o);if(k>=0)made.push(o);}if(i===top&&merged){merged.L=o.L;objs.push(merged);made.push(merged);}});
  S.objs=objs;S.sel=made.map(m=>m.id);S._lbl=alt?'形狀組合：刪掉一塊':'形狀組合';commit();builderRefresh();render();
  toast(alt?'已刪掉那一塊':hit.length>1?'已合併成一個形狀':'已分出那一塊');}

/* --- 工具：筆刷、橡皮擦、剪刀、形狀建立 --- */
Object.assign(ICON,{brush:'<path d="M14.5 3.5l2 2-7 7-2-2zM7.5 10.5c-2 0-3.5 1.4-3.5 3.3 0 1.3-.6 2.2-1.5 2.7 3.6.6 7-1 7-3.8z"/>',eraser:'<path d="M11.5 3.8l4.7 4.7-7.3 7.3H5.2L3 13.6a1.4 1.4 0 010-2zM7.4 7.9l4.7 4.7M9 15.8h8"/>',scissors:'<circle cx="5.5" cy="14.5" r="2.3"/><circle cx="5.5" cy="5.5" r="2.3"/><path d="M7.4 6.8L17 14M7.4 13.2L17 6"/>',builder:'<circle cx="7.5" cy="10" r="4.8"/><circle cx="12.5" cy="10" r="4.8"/><path d="M10 6.2v7.6" stroke-dasharray="1.5 1.5"/>'});
Object.assign(LABEL,{brush:'筆刷',eraser:'橡皮擦',scissors:'剪刀',builder:'組合'});
Object.assign(HINTS,{brush:'按住拖曳畫出有粗細變化的筆畫（上方選樣式、大小；顏色用「預設外框」）',eraser:'拖過形狀把那裡擦掉；有選取時只擦選取的',scissors:'在路徑的線上點一下就剪開',builder:'先選 2 個以上重疊的形狀；拖過要合併的區塊，按住 Alt 點一下刪掉那塊'});
(function addTools(){const after={brush:'pencil',eraser:'line',scissors:'eraser',builder:'poly'};[['brush','筆刷 (B)'],['eraser','橡皮擦 (Shift+E)'],['scissors','剪刀 (C)'],['builder','形狀組合 (Shift+M)']].forEach(([t,tip])=>{const i=TOOLS.findIndex(x=>x[0]===after[t]);TOOLS.splice(i<0?TOOLS.length:i+1,0,[t,'',tip]);});
  const opt=$('#opt'),sp=el('span','sep');const lb=(t,i)=>{const l=el('label');l.append(t,i);return l;};
  const bk=el('select');[['taper','尖頭'],['uniform','均勻'],['callig','書法'],['blob','點滴（同色會合併成一塊）']].forEach(([v,t])=>bk.append(new Option(t,v)));bk.onchange=()=>{S.bkind=bk.value;bk.blur();};S.bkind='taper';
  const bs=el('input');bs.type='number';bs.min=1;bs.max=400;bs.value=12;bs.oninput=()=>S.bsize=clamp(+bs.value||12,1,400);S.bsize=12;
  const es=el('input');es.type='number';es.min=2;es.max=800;es.value=20;es.oninput=()=>S.esize=clamp(+es.value||20,2,800);S.esize=20;
  opt.append(sp,lb('筆刷',bk),lb('大小',bs),lb('橡皮擦',es));})();
const _setTool=setTool;setTool=function(t){_setTool(t);BR=null;S.bHover=-1;if(t==='builder')builderRefresh();if(t==='brush'||t==='eraser')svg.style.cursor='crosshair';drawOverlay();};
const _drawOverlay=drawOverlay;drawOverlay=function(){_drawOverlay();if(S.tool==='builder')builderOverlay();const d=drag;if(d&&(d.mode==='brush'||d.mode==='eraser')){const w=d.mode==='brush'?(S.bsize||12):(S.esize||20);overlay.append(sv('polyline',{points:d.pts.map(q=>q.x+','+q.y).join(' '),fill:'none',stroke:d.mode==='brush'?S.style.stroke:'#ff5a5a','stroke-opacity':d.mode==='brush'?.85:.45,'stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}));}};
svg.addEventListener('pointerdown',e=>{const t=S.tool;if(e.button!==0||spaceDown||e.ctrlKey||e.metaKey||!['brush','eraser','scissors','builder'].includes(t))return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const raw=toDoc(e);
  if(t==='scissors'){scissorsAt(raw);return;}if(t==='builder'){if(!BR||BR.err){builderRefresh();if(BR.err)return toast(BR.err);}const i=regionAt(raw);drag={mode:'builder',hit:i>=0?[i]:[],alt:e.altKey,last:raw};drawOverlay();return;}
  drag={mode:t,pts:[{x:raw.x,y:raw.y,p:e.pressure}]};},true);
svg.addEventListener('pointermove',e=>{const d=drag,raw=toDoc(e);if(S.tool==='builder'&&(!d||d.mode==='builder')){const i=regionAt(raw);if(d&&!d.alt){/* 拖得快的時候，兩次位置中間經過的也算 */const l=d.last||raw,m=Math.min(60,Math.ceil(Math.hypot(raw.x-l.x,raw.y-l.y)*S.zoom/4));for(let q=1;q<=m;q++){const z=regionAt({x:l.x+(raw.x-l.x)*q/m,y:l.y+(raw.y-l.y)*q/m});if(z>=0&&!d.hit.includes(z))d.hit.push(z);}d.last=raw;}if(i!==S.bHover||d){S.bHover=i;drawOverlay();}if(d)e.stopImmediatePropagation();return;}
  if(d&&(d.mode==='brush'||d.mode==='eraser')){e.stopImmediatePropagation();d.pts.push({x:raw.x,y:raw.y,p:e.pressure});drawOverlay();}},true);
function endMine(e){const d=drag;if(!d||!['brush','eraser','builder'].includes(d.mode))return;e.stopImmediatePropagation();drag=null;
  if(d.mode==='brush'){if(makeBrush(d.pts))commit();else render();}
  else if(d.mode==='eraser'){const tg=S.sel.length?selObjs():null,r=eraseWith(d.pts,tg);if(r.n)commit();else render();if(r.skip)toast(`${r.skip} 個開放路徑沒有擦（橡皮擦只擦封閉形狀）`);}
  else{builderApply(d.hit,d.alt);drawOverlay();}}
svg.addEventListener('pointerup',endMine,true);svg.addEventListener('pointercancel',endMine,true);
addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return;const k=rabyKey(e);
  const m={b:'brush',c:'scissors'};/* v639：跟 Illustrator 一樣 Shift+E＝橡皮擦、E＝任意變形（用選取工具的控制框） */if(k==='e'){e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)setTool('eraser');else{setTool('select');toast('任意變形：拖控制框縮放、旋轉（橡皮擦是 Shift+E）');}return;}if(k==='m'&&e.shiftKey){e.preventDefault();e.stopImmediatePropagation();setTool('builder');return;}if(m[k]&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();setTool(m[k]);}},true);

/* --- 選單補上新功能 --- */
(function(){const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));
  M['文字'].push(null,['文字沿路徑（選一個文字和一條路徑）','',()=>{const l=selObjs(),t=l.find(o=>o.type==='text'),p=l.find(o=>o.type!=='text'&&o.type!=='image');textOnPath(t,p);commit();}],['脫離路徑','',()=>{textOffPath(txtSel()[0]);commit();}],['轉成外框（變成可以改的形狀）','Ctrl+Shift+O',()=>{outlineSelText();}]);
  M['物件'].push(null,['新增圖層','',()=>{addLayer();commit();}],['移到目前圖層','',()=>{toLayer(S.curL);commit();}],['新增畫板…','',addBoardUI],['全部畫板匯出 PNG','',()=>exportAllBoards('png')],['全部畫板匯出 SVG','',()=>exportAllBoards('svg')],['匯出選取的物件（每個一個檔）…','',()=>window.assetUI&&assetUI()]);
  M['檢視'].push(null,['筆刷','B',()=>setTool('brush')],['橡皮擦','Shift+E',()=>setTool('eraser')],['剪刀','C',()=>setTool('scissors')],['形狀組合','Shift+M',()=>setTool('builder')]);})();
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&rabyKey(e)==='o'&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();e.stopImmediatePropagation();try{outlineSelText();}catch(er){toast(er.message);}}},true);

/* --- 指令 --- */
reg('layer.add','新增圖層（之後新畫的東西放這層）','name, parent（給圖層 id 或名稱＝做成它的子圖層）',a=>{let pid=null;if(a.parent!=null){const P=S.doc.layers.find(x=>x.id===+a.parent||x.name===a.parent);if(!P)throw new Error('找不到上層圖層');pid=P.id;}return addLayer(a.name,pid).id;});
reg('layer.nest','把圖層放進另一個圖層（變子圖層）','layer, into（圖層 id 或名稱；null＝移到最外層）',a=>{const f=v=>S.doc.layers.find(x=>x.id===+v||x.name===v);const l=f(a.layer);if(!l)throw new Error('找不到圖層');let to=null;if(a.into!=null){const T=f(a.into);if(!T)throw new Error('找不到目標圖層');to=T.id;}nestLayer(l.id,to);});
reg('layer.set','設定圖層','layer（id 或名稱）, name, visible, locked, current（true＝設成目前圖層）, move（up/down）',a=>{const l=S.doc.layers.find(x=>x.id===+a.layer||x.name===a.layer);if(!l)throw new Error('找不到圖層');if(a.name)l.name=String(a.name).slice(0,30);if(a.visible!=null)l.vis=!!a.visible;if(a.locked!=null)l.lock=!!a.locked;if(a.current)S.curL=l.id;if(a.move)moveLayer(l.id,a.move==='up'?1:-1);});
reg('layer.delete','刪除圖層和裡面的東西','layer',a=>{const l=S.doc.layers.find(x=>x.id===+a.layer||x.name===a.layer);if(!l)throw new Error('找不到圖層');delLayer(l.id);});
reg('layer.moveObjects','把物件移到某個圖層','layer, objects（id 陣列，不給用選取的）',a=>{selFrom(a);const l=S.doc.layers.find(x=>x.id===+a.layer||x.name===a.layer);if(!l)throw new Error('找不到圖層');toLayer(l.id);});
reg('artboard.add','新增畫板','name, w, h, x, y（不給就放在右邊、一樣大）',a=>{addBoard(a);});
reg('artboard.select','切換目前畫板','board（id 或名稱）',a=>{const b=boardsAll().find(x=>x.id===+a.board||x.name===a.board);if(!b)throw new Error('找不到畫板');S.curB=b.id;});
reg('artboard.edit','修改畫板','board, name, w, h, x, y',a=>{const b=boardsAll().find(x=>x.id===+a.board||x.name===a.board);if(!b)throw new Error('找不到畫板');setBoard(b.id,a);});
reg('artboard.delete','刪除畫板（物件留著）','board',a=>{const b=boardsAll().find(x=>x.id===+a.board||x.name===a.board);if(!b)throw new Error('找不到畫板');delBoard(b.id);});
reg('fill.gradient','多色漸層','object, type（lin、rad）, angle, stops（[[位置0-1,"#色碼",不透明0-1],…]）',a=>{const o=cmdObj(a);if(o.type==='image')throw new Error('圖片不能填漸層');if(!Array.isArray(a.stops)||a.stops.length<2)throw new Error('stops 至少 2 個');o.fill.t=a.type==='rad'?'rad':'lin';if(a.angle!=null)o.fill.a=numv(a.angle,0,360,0);o.fill.st=a.stops.map(q=>[numv(q[0],0,1,0),hexOk(q[1],'#000000'),q[2]==null?1:numv(q[2],0,1,1)]);syncSt(o.fill);});
reg('text.outline','文字轉外框','object',async a=>{const o=cmdObj(a);if(o.type!=='text')throw new Error('先選文字');await fontsFor([o],true);const n=outlineText(o),ex=!!n._ex;delete n._ex;const P=aiRich.split(n);S.sel=P.map(q=>q.id);return{object:n.id,exact:ex,...(P.length>1?{objects:S.sel.slice()}:{})};});
reg('text.onPath','文字沿路徑','object（文字 id）, path（路徑或形狀 id）, offset（位置 0-100）, align（start、middle、end）, flip（true＝翻到另一側）, distance（離線多遠，字級的 %，負的往另一邊）',a=>{const t=cmdObj(a);if(!(t.tp&&a.path==null))textOnPath(t,byId(+a.path));if(a.offset!=null)t.po=numv(a.offset,0,100,0);if(['start','middle','end'].includes(a.align))t.anchor=a.align;if(a.flip!=null){if(a.flip)t.tpf=true;else delete t.tpf;}if(a.distance!=null)t.tpb=numv(a.distance,-300,300,0);});
reg('text.offPath','文字脫離路徑','object',a=>{textOffPath(cmdObj(a));});
reg('brush.stroke','用筆刷畫一筆','points（[[x,y],…] 畫板像素）, size, kind（taper 尖頭、uniform 均勻、callig 書法、blob 點滴：碰到同色的形狀會合併成一塊）, color',a=>{if(!Array.isArray(a.points)||a.points.length<2)throw new Error('points 至少 2 點');const s0=[S.bsize,S.bkind,S.style.stroke,S.zoom];S.bsize=numv(a.size,1,400,12);S.bkind=['taper','uniform','callig','blob'].includes(a.kind)?a.kind:'taper';S.style.stroke=hexOk(a.color,S.style.stroke);S.zoom=1;try{makeBrush(a.points.map(p=>({x:+p[0],y:+p[1],p:0})));}finally{[S.bsize,S.bkind,S.style.stroke,S.zoom]=s0;}});
reg('eraser.stroke','用橡皮擦擦一筆','points（[[x,y],…]）, size, objects（只擦這些，不給就擦碰到的）',a=>{if(!Array.isArray(a.points)||!a.points.length)throw new Error('沒有 points');const s0=[S.esize,S.zoom];S.esize=numv(a.size,2,800,20);S.zoom=1;try{eraseWith(a.points.map(p=>({x:+p[0],y:+p[1]})),Array.isArray(a.objects)?a.objects.map(Number).map(byId).filter(Boolean):null);}finally{[S.esize,S.zoom]=s0;}});
reg('path.cut','剪刀：在路徑上某一點剪開','x, y（畫板像素，要在線上）',a=>{const n=hi;scissorsAt({x:+a.x,y:+a.y});if(hi===n)throw new Error('那個位置沒有路徑');});
reg('shape.build','形狀組合：把重疊形狀的某幾塊合起來或刪掉','objects（重疊的形狀 id）, points（[[x,y],…] 要合併的區塊裡的點）, remove（true＝刪掉這些區塊）',a=>{selFrom(a);BR=buildRegions();if(BR.err)throw new Error(BR.err);const hit=[...new Set((a.points||[]).map(p=>regionAt({x:+p[0],y:+p[1]})).filter(i=>i>=0))];if(!hit.length)throw new Error('這些點不在任何區塊裡');builderApply(hit,!!a.remove);});
Object.assign(window.__ai=window.__ai||{},{addLayer,delLayer,toLayer,addBoard,boardsAll,curBoard,outlineText,textOnPath,textOffPath,makeBrush,eraseWith,scissorsAt,buildRegions,builderApply,normLayers});

/* ---------- 介面 ---------- */
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
(function initUI(){
  const tb=$('#tools');TOOLS.forEach(([t,g,tip])=>{const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+(ICON[t]||'')+'</svg><span>'+(LABEL[t]||'')+'</span>';b.setAttribute('aria-label',tip);b.dataset.t=t;b.title=tip;{const mk=/\(([^)]+)\)\s*$/.exec(tip);if(mk){const i=el('i','kb',mk[1]);b.append(i);}}b.onclick=()=>setTool(t);tb.append(b);});
  /* 新增視窗：選了單位就照實際大小填，畫布像素＝大小×解析度 */
  const ps=$('#nPreset'),nu=$('#nUnit'),np=$('#nPpi'),nk=()=>({px:1,mm:+np.value/25.4,cm:+np.value/2.54,in:+np.value,pt:+np.value/72})[nu.value],nr=v=>{const k=nk();for(const q of[1,10]){const r=Math.round(v*q)/q;if(Math.abs(r-v)*k<=.51)return r;}return Math.round(v*100)/100;};let nPx=[1080,1080];const show=()=>{const k=nk();$('#nW').value=nr(nPx[0]/k);$('#nH').value=nr(nPx[1]/k);$('#nPpiRow').style.display=nu.value==='px'&&np.value==='96'?'none':'';},read=()=>{const k=nk();nPx=[(parseFloat($('#nW').value)||1)*k,(parseFloat($('#nH').value)||1)*k];};window.aiNewSize=()=>({w:clamp(Math.round(nPx[0]),1,20000),h:clamp(Math.round(nPx[1]),1,20000),ppi:+np.value,unit:nu.value});
  UNITS.forEach(([v,n])=>nu.append(new Option(n,v)));ps.append(new Option('自訂',''));PRESETS.forEach(([n],i)=>ps.append(new Option(n,i)));ps.onchange=()=>{const q=PRESETS[ps.value];if(!q)return;nPx=[q[1],q[2]];np.value=q[3]||96;nu.value=q[3]?'mm':'px';show();};
  nu.onchange=()=>{const was=nPx;if(nu.value!=='px'&&np.value==='96'){/* 換成實際大小＝要印的，解析度跟著變 300，看起來的大小不變 */nPx=was.map(v=>v/96*300);np.value='300';}else if(nu.value==='px'&&np.value!=='96'&&ps.value==='')np.value='96';ps.value='';show();};
  for(const q of['#nW','#nH'])$(q).oninput=()=>{ps.value='';read();};np.onchange=()=>{const k0=nPx.map((v,i)=>parseFloat($(i?'#nH':'#nW').value)||1),k=nk();if(nu.value!=='px')nPx=k0.map(v=>v*k);show();};
  $('#bNew').onclick=()=>{ps.value='';nPx=[S.doc.w,S.doc.h];{const p=docPpi();if(![...np.options].some(o=>+o.value===p))np.append(new Option(p,p));np.value=p;}nu.value=unitOf();show();$('#dNew').showModal();};
  $('#nOk').onclick=()=>{S.noWelcome=true;S.curB=0;const N=aiNewSize();S.doc={w:N.w,h:N.h,unit:N.unit,bg:$('#nBg').value,bgOn:!$('#nTrans').checked,ppi:N.ppi};S.objs=[];S.sel=[];S.edit=S.node=S.pen=null;$('#dNew').close();commit();fit();};
  $('#bImport').onclick=()=>$('#fImp').click();$('#fImp').onchange=e=>{importFiles([...e.target.files]);e.target.value='';};
  $('#bLoad').onclick=()=>$('#fPrj').click();$('#fPrj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{deserialize(await f.text());setFname(f.name);toast('專案已開啟');}catch(err){toast('開啟失敗：'+err.message);}};
  $('#bSave').onclick=()=>{download(new Blob([serialize()],{type:'application/json'}),`raby-ai-${stamp()}.json`);toast('專案已下載');};
  $('#bSvg').onclick=exportSVG;$('#bPng').onclick=exportPNG;if($('#bPdf'))$('#bPdf').onclick=()=>exportPDF();$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bFit').onclick=fit;$('#bHelp').onclick=()=>window.rabyShowKeys&&rabyShowKeys();
  $('#lTop').onclick=()=>order('top');$('#lUp').onclick=()=>order('up');$('#lDown').onclick=()=>order('down');$('#lBot').onclick=()=>order('bot');$('#lDup').onclick=()=>duplicate(selObjs());$('#lDel').onclick=delSel;
  $('#oFill').oninput=()=>{if(S.tool==='text'&&!S.sel.length)S.style.text=$('#oFill').value;else S.style.fill=$('#oFill').value;};$('#oStroke').oninput=()=>S.style.stroke=$('#oStroke').value;$('#oSw').oninput=()=>S.style.sw=Math.max(0,unitRead($('#oSw').value,'pt')||0);unitTyping($('#oSw'));
  $('#oSides').oninput=()=>S.sides=clamp(parseInt($('#oSides').value)||5,3,40);$('#oStar').onchange=()=>S.star=$('#oStar').checked;
  $('#oGrid').onchange=()=>{S.grid=$('#oGrid').checked;render();};$('#oSnap').onchange=()=>S.snap=$('#oSnap').checked;$('#oGs').oninput=()=>{S.gs=clamp(parseInt($('#oGs').value)||20,2,500);render();};
})();
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files.length){const L=[...e.dataTransfer.files];if(svg.contains(e.target)||e.target===svg)L._at={...toDoc(e),alt:e.altKey};importFiles(L);}});
addEventListener('paste',e=>{if(/INPUT|TEXTAREA/.test(document.activeElement.tagName))return;const fs=[...e.clipboardData.files];if(fs.length){e.preventDefault();importFiles(fs);return;}const t=e.clipboardData.getData('text/plain');if(t&&/^\s*<(\?xml|svg)/.test(t)){e.preventDefault();importSVG(t);return;}if(clip.length)pasteClip();});
addEventListener('keydown',e=>{
  const ae=document.activeElement,typing=/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox',k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&k==='s'){e.preventDefault();$('#bSave').click();return;}
  if(typing){if(e.key==='Escape')ae.blur();return;}
  if(document.querySelector('dialog[open]'))return;
  if(e.code==='Space'){spaceDown=true;e.preventDefault();return;}
  if(mod){if(k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(k==='y'){e.preventDefault();toggleOutline();}
    else if(k==='d'){e.preventDefault();transformAgain();}else if(k==='7'){e.preventDefault();e.altKey?releaseClip():makeClip();}
    else if(k==='8'){e.preventDefault();e.altKey?release():compound();}else if(k==='b'&&e.altKey){e.preventDefault();blendSel();}else if(k==='a'&&e.shiftKey){e.preventDefault();setSel([]);}else if(k==='g'){e.preventDefault();e.shiftKey?ungroupSel():groupSel();}else if(k==='a'){e.preventDefault();setSel(S.objs.filter(o=>V(o)&&!Lk(o)).map(o=>o.id));}
    else if(k==='c'){clip=selObjs().map(clone);if(clip.length)toast('已複製');}
    else if(k===']'){e.preventDefault();order(e.shiftKey?'top':'up');}else if(k==='['){e.preventDefault();order(e.shiftKey?'bot':'down');}
    else if(k==='}'){e.preventDefault();order('top');}else if(k==='{'){e.preventDefault();order('bot');}
    else if(k==='0'){e.preventDefault();fit();}else if(k==='1'){e.preventDefault();S.zoom=1;render();}else if(k==='='||k==='+'){e.preventDefault();S.zoom=Math.min(32,S.zoom*1.25);render();}else if(k==='-'){e.preventDefault();S.zoom=Math.max(.02,S.zoom/1.25);render();}
    return;}
  const map={v:'select',a:'direct',p:'pen',n:'pencil',m:'rect',l:'ellipse','\\':'line',t:'text',i:'pick',h:'hand'};
  if(k==='d'||k==='x'){const f=S.style.fill,st=S.style.stroke;if(k==='d'){S.style.fill='#ffffff';S.style.stroke='#000000';}else{S.style.fill=st;S.style.stroke=f;}$('#oFill').value=S.style.fill;$('#oStroke').value=S.style.stroke;
    /* v639：跟 Illustrator 一樣，D 也會把選到的物件改成白色填色＋1 點黑線；以前只改了之後新畫的預設色，選到的物件沒變卻說改好了 */
    const so=k==='d'?selObjs().filter(o=>o.type!=='image'&&!o.locked):[];if(so.length){so.forEach(o=>{o.fill={...(o.fill||{}),t:'solid',c:'#ffffff'};if(o.type!=='text')o.stroke={...(o.stroke||{}),on:true,c:'#000000',w:1};});S._lbl='預設顏色';commit();render();buildProps();toast('選到的 '+so.length+' 個物件改成白色填色、黑色線條');return;}
    toast(k==='d'?'之後新畫的：填色和外框回到預設（白色、黑色）':'之後新畫的：填色和外框對調（選到的物件要對調請按 Shift+X）');return;}
  if(map[k]){setTool(map[k]);return;}
  if(e.key==='Enter'||e.key==='Escape'){if(S.pen)finishPen();else if(e.key==='Escape'){S.edit=null;setSel([]);}return;}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();
    if(S.tool==='direct'&&S.node&&byId(S.edit)&&!(window.aiAnchors&&aiAnchors.tot()>1)){const o=byId(S.edit),s=o.subs[S.node.si];s.nodes.splice(S.node.ni,1);S.node=null;if(s.nodes.length<2){o.subs.splice(o.subs.indexOf(s),1);}if(!o.subs.length){S.objs=S.objs.filter(x=>x!==o);S.sel=[];S.edit=null;}commit();}
    else if(S.pen){const o=byId(S.pen);if(o){o.subs[0].nodes.pop();if(!o.subs[0].nodes.length){S.objs=S.objs.filter(x=>x!==o);S.pen=null;S.sel=[];}}commit();}
    else delSel();return;}
  if(e.key.startsWith('Arrow')){const list=selObjs().filter(o=>!o.locked);if(!list.length)return;e.preventDefault();const s=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,dy=e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0;list.forEach(o=>translate(o,clone(o),dx,dy));render();refreshProps();clearTimeout(addEventListener.t);addEventListener.t=setTimeout(commit,400);}
});
addEventListener('keyup',e=>{if(e.code==='Space')spaceDown=false;});
window.RABY_KEYHID=true;/* 按鈕收進選單以後快捷鍵還是要有用（v420～v576 沒反應） */
window.RABY_BTNKEYS=[['#bImport','Ctrl+O','ctrl+o'],['#bLoad','Ctrl+Alt+O','ctrl+alt+o'],['#bNew','Ctrl+Alt+N','ctrl+alt+n'],['#bSave','Ctrl+S'],['#bSvg','Ctrl+Shift+E','ctrl+shift+e'],['#bPng','Ctrl+Alt+E','ctrl+alt+e'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bFit','Ctrl+0'],['#bHelp','?'],['#aiCmdGo','/'],['#lTop','Ctrl+Shift+]'],['#lUp','Ctrl+]'],['#lDown','Ctrl+['],['#lBot','Ctrl+Shift+['],['#lDel','Delete']];
window.RABY_KEYS=[['Shift+`','曲線工具：一點一點點下去，線自己變順'],['Ctrl+R','尺標（從尺標往畫面拖＝拉出參考線，拖回尺標＝刪掉）'],['Ctrl+;','顯示／隱藏參考線'],['F9','步驟記錄（點一下回到之前任何一步）'],['V A','選取、直接選取'],['P N','鋼筆、鉛筆'],['M L','矩形、橢圓'],['\\','直線'],['T I H','文字、滴管、手形'],['D／X','預設填色外框（白／黑）／對調填色和外框'],['/','跳到「叫 AI 畫」輸入框（我們獨有）'],['Ctrl+O／Ctrl+Alt+O','匯入 SVG 或圖片／開啟專案'],['Ctrl+Shift+E／Ctrl+Alt+E','匯出 SVG／匯出 PNG（我們自己定的）'],['Ctrl+Alt+N','新增畫布（瀏覽器會佔用 Ctrl+N）'],['空白鍵＋拖曳','移動畫面'],['Delete','刪除選取的東西'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做（Ctrl+Y 改成外框檢視）'],['Ctrl+C／Ctrl+V','複製／貼上'],['Ctrl+G／Ctrl+Shift+G','群組／取消群組'],['Ctrl+A／Ctrl+Shift+A','全選／取消選取'],['Ctrl+] ／Ctrl+[','往上、往下一層（加 Shift 到最上、最下）'],['Ctrl+0／Ctrl+1','符合畫板／100%'],['Ctrl+＋／Ctrl+－','放大／縮小'],['方向鍵','微調位置（Shift 一次 10 格）'],['Ctrl+S','儲存專案'],['Ctrl+D','再次變形：照上次 Alt 拖曳的距離再複製一份'],['Ctrl+7／Ctrl+Alt+7','剪裁遮色片／釋放'],['Ctrl+8／Ctrl+Alt+8','合併成複合路徑／拆開'],['Ctrl+Alt+B','混合（兩個形狀之間補出中間的）'],['Ctrl+Y','外框檢視（只看線條）'],['Ctrl+2／Ctrl+Alt+2','鎖定／全部解鎖'],['Ctrl+3／Ctrl+Alt+3','隱藏／全部顯示'],['Alt+←→／Alt+↑↓','文字字距／行距'],['Alt＋拖曳','複製一份'],['B／Shift+E／C','筆刷、橡皮擦、剪刀（跟 Illustrator 一樣）'],['E','任意變形（選取工具的控制框）'],['R O S','旋轉、鏡射、縮放工具'],['G','漸層'],['K','即時上色油漆桶'],['Q／Y','套索／魔術棒'],['Shift+W／Shift+O／Shift+R','寬度工具／工作區域（畫板）／變形扭曲'],['D','預設顏色（選到的物件也會改成白色填色、黑色線條）'],['X／Shift+X','對調之後新畫的顏色／對調選到物件的填色和線條'],['Shift+M','形狀組合（拖過區塊合併，Alt 點一下刪掉）'],['Ctrl+Shift+O','文字轉外框'],['鋼筆＋Shift','錨點、把手對齊 45°'],['鋼筆拖曳中按 Alt','只拉出後面的把手（轉角）'],['鋼筆拖曳中按空白鍵','移動這個錨點的位置'],['鋼筆點剛畫的錨點','變尖角，再拖只拉出後面那支把手'],['鋼筆＋Alt 點／拖錨點','變尖角／拉出新的平滑把手'],['鋼筆點選取路徑的線段／錨點／端點','加錨點／刪錨點／接著畫'],['按住 Ctrl','畫圖工具暫時變選取（點錨點＝直接選取）'],['Alt（矩形、橢圓）','從中心往外畫'],['Alt＋拖控制點','從中心縮放'],['Ctrl+F／Ctrl+B／Ctrl+Shift+V','原地貼在前面／後面／原地貼上'],['Ctrl+X','剪下'],['方向鍵（直接選取）','移動選到的錨點'],['滾輪／Shift＋滾輪','上下／左右捲動畫面'],['Ctrl 或 Alt＋滾輪','縮放']];

/* ---------- v33：Adobe 習慣的按鍵組合（鋼筆＋Alt／Shift／空白鍵、按住 Ctrl 暫時選取、Alt 從中心畫…） ---------- */
function penTarget(){if(S.tool!=='pen'||S.pen)return null;const l=selObjs();return l.length===1&&l[0].type==='path'&&!Lk(l[0])?l[0]:null;}
let tmpTool=null;
const snap45=(o,q)=>{const dx=q.x-o.x,dy=q.y-o.y,a=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4),l=Math.hypot(dx,dy)*Math.cos(Math.atan2(dy,dx)-a);return{x:o.x+l*Math.cos(a),y:o.y+l*Math.sin(a)};};
const DRAWT=['pen','pencil','rect','ellipse','line','poly','text','pick','brush','eraser','scissors','builder'];
svg.addEventListener('pointerdown',e=>{if(e.button!==0||spaceDown)return;const ds=e.target.dataset||{},raw=toDoc(e),p=snapP(raw),mod=e.ctrlKey||e.metaKey;
  /* 按住 Ctrl：畫圖工具暫時變成選取（點到錨點、控制把手或正在畫的鋼筆路徑＝直接選取） */
  if(mod&&DRAWT.includes(S.tool)){const back=S.tool;
    if(ds.n||ds.hd){S.edit=S.pen||(penTarget()||{}).id||S.edit;S.tool='direct';}
    else{if(S.pen)finishPen();S.tool='select';}
    tmpTool={back};return;}
  if(S.tool!=='pen'||mod)return;
  const cur=byId(S.pen),tg=cur||penTarget();
  /* Alt 拖曳控制把手：只動這一邊（轉角） */
  if(ds.hd&&tg){const[si,ni,w]=ds.hd.split(',');e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const n=tg.subs[+si].nodes[+ni];if(e.altKey)n.t='c';drag={mode:'handle',o:tg,si:+si,ni:+ni,w};return;}
  if(ds.n&&tg){const[si,ni]=ds.n.split(',').map(Number),s=tg.subs[si],n=s.nodes[ni];
    /* Alt 點錨點＝變尖角；Alt 拖曳＝拉出新的對稱把手 */
    if(e.altKey){e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);S.node={si,ni};drag={mode:'convert',o:tg,n,moved:false};return;}
    if(cur){const L=s.nodes.length;
      /* 點剛畫的那個錨點：變尖角，接著拖曳只拉出後面那支把手 */
      if(ni===L-1&&L>=1&&!(L>=2&&ni===0)){e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);n.ox=n.x;n.oy=n.y;n.t='c';drag={mode:'penOut',n};render();return;}
      return;}
    e.stopImmediatePropagation();
    /* 選取的路徑：點端點＝接著畫，點中間的錨點＝刪掉這個錨點 */
    if(!s.closed&&tg.subs.length===1&&(ni===0||ni===s.nodes.length-1)){if(ni===0){s.nodes.reverse();s.nodes.forEach(q=>{[q.ix,q.ox]=[q.ox,q.ix];[q.iy,q.oy]=[q.oy,q.iy];});}S.pen=tg.id;S.sel=[tg.id];render();toast('接著畫這條路徑');return;}
    if(s.nodes.length>(s.closed?3:2)){s.nodes.splice(ni,1);S.node=null;commit();toast('已刪除錨點');}else toast('錨點太少，不能再刪');return;}
  if(!cur&&tg){const hit=nearestOnPath(tg,raw);if(hit&&hit.d<7/S.zoom){e.stopImmediatePropagation();insertNode(tg,hit);commit();toast('已新增錨點');return;}}
  /* Shift：新的錨點對齊 45° */
  if(cur&&e.shiftKey){const s=cur.subs[0],f=s.nodes[0],l=s.nodes[s.nodes.length-1];if(s.nodes.length>=2&&Math.hypot(raw.x-f.x,raw.y-f.y)<9/S.zoom)return;
    e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const q=snap45(l,raw),n=N(q.x,q.y);s.nodes.push(n);drag={mode:'pen',n};render();}
},true);
svg.addEventListener('pointermove',e=>{const d=drag;if(!d)return;const raw=toDoc(e),p=snapP(raw);
  if(d.mode==='pen'){e.stopImmediatePropagation();const n=d.n;mouse=p;
    const lm=d.lm||raw;d.lm=raw;if(spaceDown){if(!d.sp)d.sp={x:lm.x,y:lm.y,n:{...n}};const dx=raw.x-d.sp.x,dy=raw.y-d.sp.y,o=d.sp.n;Object.assign(n,{x:o.x+dx,y:o.y+dy,ix:o.ix+dx,iy:o.iy+dy,ox:o.ox+dx,oy:o.oy+dy});render();return;}
    d.sp=null;if(Math.hypot(raw.x-n.x,raw.y-n.y)*S.zoom<=3&&!d.pulled){render();return;}d.pulled=true;
    const q=e.shiftKey?snap45(n,p):p;n.ox=q.x;n.oy=q.y;
    if(e.altKey||d.brk){d.brk=true;n.t='c';}else{n.ix=2*n.x-q.x;n.iy=2*n.y-q.y;n.t='s';}render();return;}
  if(d.mode==='penOut'){e.stopImmediatePropagation();const n=d.n,q=e.shiftKey?snap45(n,p):p;n.ox=q.x;n.oy=q.y;n.t='c';render();return;}
  if(d.mode==='convert'){e.stopImmediatePropagation();const n=d.n;if(!d.moved&&Math.hypot(raw.x-n.x,raw.y-n.y)*S.zoom<3)return;d.moved=true;const q=e.shiftKey?snap45(n,p):p;n.ox=q.x;n.oy=q.y;n.ix=2*n.x-q.x;n.iy=2*n.y-q.y;n.t='s';render();return;}
  if(d.mode==='handle'&&e.shiftKey){e.stopImmediatePropagation();const n=d.o.subs[d.si].nodes[d.ni],q=snap45(n,p),k=d.w==='i'?['ix','iy','ox','oy']:['ox','oy','ix','iy'];n[k[0]]=q.x;n[k[1]]=q.y;
    if(e.altKey)n.t='c';else if(n.t==='s'){const len=Math.hypot(n[k[2]]-n.x,n[k[3]]-n.y),dl=Math.hypot(q.x-n.x,q.y-n.y)||1;n[k[2]]=n.x-(q.x-n.x)/dl*len;n[k[3]]=n.y-(q.y-n.y)/dl*len;}d.moved=true;render();return;}
  if(d.mode==='node'&&e.shiftKey){e.stopImmediatePropagation();const n=d.o.subs[d.si].nodes[d.ni],s=d.src;let dx=p.x-d.p0.x,dy=p.y-d.p0.y;if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;Object.assign(n,{x:s.x+dx,y:s.y+dy,ix:s.ix+dx,iy:s.iy+dy,ox:s.ox+dx,oy:s.oy+dy});d.moved=true;render();return;}
  /* Alt：矩形、橢圓從中心往外畫 */
  if(d.mode==='create'&&e.altKey&&(d.o.type==='rect'||d.o.type==='ellipse')){e.stopImmediatePropagation();let w=Math.abs(p.x-d.p0.x),h=Math.abs(p.y-d.p0.y);if(e.shiftKey)w=h=Math.max(w,h);const o=d.o;
    if(o.type==='rect'){o.x=d.p0.x-w;o.y=d.p0.y-h;o.w=2*w;o.h=2*h;}else{o.cx=d.p0.x;o.cy=d.p0.y;o.rx=w;o.ry=h;}render();return;}
  /* Alt：選取工具縮放時以中心為準 */
  if(d.mode==='resize'&&e.altKey){e.stopImmediatePropagation();const src=d.orig[0],o=byId(src.id),b=d.boxes[0],a=rad(b.rot),{hx,hy}=d,[lx,ly]=rotP(p.x,p.y,b.cx,b.cy,-a);
    let nw=hx?Math.max(.5,2*(lx-b.cx)*hx):b.w,nh=hy?Math.max(.5,2*(ly-b.cy)*hy):b.h;if(o.type==='text'&&src.vt&&src.bh&&hy&&!hx){/* 直排段落：拉上下＝改框高 */o.bh=Math.max(o.size,src.bh+(nh-b.h));if(hy<0){const f={start:1,middle:.5,end:0}[o.anchor||'start'];o.y=src.y-(o.bh-src.bh)*f;}else{const f={start:0,middle:.5,end:1}[o.anchor||'start'];o.y=src.y+(o.bh-src.bh)*f;}d.moved=true;render();refreshProps();return;}
    if(o.type==='text'&&src.bw&&hx&&!hy){areaResize(o,src,b,nw,hx);d.moved=true;render();refreshProps();return;}
    const prop=o.type==='text'||(hx&&hy&&(o.type==='image'?!e.shiftKey:e.shiftKey));
    if(prop){const s=hx&&hy?Math.max(nw/(b.w||1),nh/(b.h||1)):hx?nw/(b.w||1):nh/(b.h||1);nw=b.w*s;nh=b.h*s;}setBox(o,src,b,{cx:b.cx,cy:b.cy,w:nw,h:nh});if(o.type!=='text')scaleLook(o,src,Math.sqrt(Math.abs(nw/(b.w||1)*nh/(b.h||1))));d.tf=b.rot?null:{sx:nw/(b.w||1)*100,sy:nh/(b.h||1)*100,p:{x:b.cx,y:b.cy}};d.moved=true;render();refreshProps();return;}
},true);
svg.addEventListener('pointerup',()=>{const d=drag;if(!d)return;if(d.mode==='penOut')d.mode='pen';
  if(d.mode==='convert'){if(!d.moved){const n=d.n;n.ix=n.ox=n.x;n.iy=n.oy=n.y;n.t='c';}d.mode='convertDone';d.moved=true;}},true);
svg.addEventListener('pointerup',()=>{if(!tmpTool)return;const b=tmpTool.back;tmpTool=null;S.tool=b;svg.style.cursor=keyCtrl?'default':'crosshair';render();});
let keyCtrl=false;
addEventListener('keydown',e=>{if((e.key==='Control'||e.key==='Meta')&&DRAWT.includes(S.tool)&&!keyCtrl){keyCtrl=true;svg.style.cursor='default';}});
addEventListener('keyup',e=>{if((e.key==='Control'||e.key==='Meta')&&keyCtrl){keyCtrl=false;if(!tmpTool)svg.style.cursor=S.tool==='text'?'text':'crosshair';}});
addEventListener('blur',()=>{keyCtrl=false;});
/* 滾輪：上下捲動畫面、Shift 左右捲、Ctrl 或 Alt＋滾輪縮放（觸控板兩指縮放也是 Ctrl＋滾輪） */
svg.addEventListener('wheel',e=>{e.preventDefault();e.stopImmediatePropagation();const k=e.deltaMode===1?16:e.deltaMode===2?400:1,dy=e.deltaY*k,dx=e.deltaX*k;
  if(e.ctrlKey||e.metaKey||e.altKey){const r=svg.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top,z=clamp(S.zoom*Math.exp(-dy*.0015),.02,64);S.panX=cx-(cx-S.panX)*z/S.zoom;S.panY=cy-(cy-S.panY)*z/S.zoom;S.zoom=z;}
  else if(e.shiftKey){S.panX-=dy||dx;}else{S.panX-=dx;S.panY-=dy;}render([]);},{passive:false,capture:true});
/* 原地貼上：Ctrl+F 貼在前面、Ctrl+B 貼在後面、Ctrl+Shift+V 原地貼上；Ctrl+X 剪下 */
function pasteInPlace(where){if(!clip.length)return toast('先複製（Ctrl+C）東西');const nn=clip.map(src=>{const n=clone(src);n.id=uid++;return n;});fixClips(clip,nn);
  const idx=S.sel.map(id=>S.objs.findIndex(o=>o.id===id)).filter(i=>i>=0);let at=where==='back'?(idx.length?Math.min(...idx):0):(idx.length?Math.max(...idx)+1:S.objs.length);
  if(where!=='back'&&where!=='front')at=S.objs.length;S.objs.splice(at,0,...nn);regroup(nn);S.sel=nn.map(o=>o.id);commit();toast(where==='back'?'已貼在後面':where==='front'?'已貼在前面':'已原地貼上');}
addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&!e.altKey&&((k==='f'&&!e.shiftKey)||(k==='b'&&!e.shiftKey)||(k==='v'&&e.shiftKey))){e.preventDefault();e.stopImmediatePropagation();pasteInPlace(k==='f'?'front':k==='b'?'back':'place');return;}
  if(mod&&!e.altKey&&!e.shiftKey&&k==='x'){const l=selObjs();if(!l.length)return;e.preventDefault();e.stopImmediatePropagation();clip=l.map(clone);delSel();toast('已剪下');return;}
  /* 直接選取：方向鍵移動選到的錨點 */
  if(!mod&&!e.altKey&&e.key.startsWith('Arrow')&&S.tool==='direct'&&S.node&&byId(S.edit)&&!(window.aiAnchors&&aiAnchors.tot()>1)){e.preventDefault();e.stopImmediatePropagation();const o=byId(S.edit),n=o.subs[S.node.si]&&o.subs[S.node.si].nodes[S.node.ni];if(!n)return;const s=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,dy=e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0;
    for(const q of['x','ix','ox'])n[q]+=dx;for(const q of['y','iy','oy'])n[q]+=dy;render();clearTimeout(pasteInPlace.t);pasteInPlace.t=setTimeout(commit,400);}},true);
reg('edit.pasteInPlace','原地貼上（位置跟複製時一樣）','where（front＝貼在選取物件前面、back＝後面、place＝最上面）',a=>{pasteInPlace(a.where||'place');});
reg('pen.anchor','鋼筆：新增、刪除或轉換錨點','object, action（add、delete、corner＝變尖角、smooth＝變平滑）, sub, index（錨點編號）, t（add 用：0-1 在第 index 段的哪裡）',a=>{const o=cmdObj(a);if(o.type!=='path')throw new Error('這不是路徑');const si=+a.sub||0,s=o.subs[si];if(!s)throw new Error('沒有這個子路徑');const i=+a.index||0,n=s.nodes[i];if(!n)throw new Error('沒有這個錨點');
  if(a.action==='delete'){if(s.nodes.length<=(s.closed?3:2))throw new Error('錨點太少');s.nodes.splice(i,1);}
  else if(a.action==='corner'){n.ix=n.ox=n.x;n.iy=n.oy=n.y;n.t='c';}
  else if(a.action==='smooth'){n.ix=n.ox=n.x;n.iy=n.oy=n.y;toggleSmooth(o,si,i);}
  else if(a.action==='add'){const j=(i+1)%s.nodes.length;insertNode(o,{si,a:i,b:j,t:a.t==null?.5:+a.t});}else throw new Error('action 要是 add、delete、corner、smooth');S.node=null;});
/* v625 視窗或面板變大變小：本來整張剛好在畫面裡就照新的大小重新放好；自己放大過的就維持原來看的中心，不會跑到角落 */
let stW=0,stH=0;const keepView=()=>{const r=$('#stage').getBoundingClientRect(),w=r.width,h=r.height;if(!w||!h)return;if(stW&&(w!==stW||h!==stH)&&!drag){const q=S._fit;if(q&&q[0]===S.zoom&&q[1]===S.panX&&q[2]===S.panY)fit();else{S.panX+=(w-stW)/2;S.panY+=(h-stH)/2;}}stW=w;stH=h;};
new ResizeObserver(()=>{keepView();render();}).observe($('#stage'));
const _commit=commit;commit=function(){_commit();autosave();showWelcome();};const _restore=restore;restore=function(i){_restore(i);showWelcome();};
(function start(){setTool('select');commit();fit();
  const use=a=>{if(!a)return false;try{deserialize(a);if(S.objs.length)toast('已還原上次的工作（按「新增」可重新開始）');return true;}catch(e){return false;}};
  const done=()=>{aiLoading=false;};
  aiIdb('readonly',(st,set)=>{const r=st.get('ai');r.onsuccess=()=>set(r.result||null);}).then(v=>{if(!(v&&v.data&&use(v.data))){let a=null;try{a=localStorage.getItem('raby_ai_auto');}catch(e){}use(a);}done();}).catch(()=>{let a=null;try{a=localStorage.getItem('raby_ai_auto');}catch(e){}use(a);done();});})();
Object.assign(window.__ai=window.__ai||{},{addShape,aiDraw,SHAPES,boolOp,polyBool,flat,groupSel,setSel,S,commit,render,toSVG,parseD,importSVG,setTool,toPath,boxOf});

/* v38：在畫面上直接打字。文字還是 SVG 畫的，上面疊一個透明 textarea 管游標、選取、輸入法（字的顏色透明）。
   文字工具點空白處＝新文字並直接打；點到現有文字＝改那段字；選取工具點兩下文字＝改字。 */
(function(){let inl=null;const stage=document.getElementById('stage');
  function place(){if(!inl)return;const{o,ta}=inl;if(!S.objs.includes(o)){end();return;}const b=tboxes.get(o.id);if(!b)return;const z=S.zoom,r=svg.getBoundingClientRect(),st=stage.getBoundingClientRect();
    const L=o.size*(o.lh||1.25),n=Math.max(1,o.text.split('\n').length),ch=Math.max(1,b.height-(n-1)*L),top=b.y-(L-ch)/2,w=(b.width+o.size*.6),h=n*L;
    let left=o.anchor==='middle'?b.x+b.width/2-w/2:o.anchor==='end'?b.x+b.width-w:b.x,ox=r.left-st.left+S.panX,oy=r.top-st.top+S.panY;
    let W2=w,H2=h,T2=top;if(o.vt){const nc=aiVertical.vLayout(o).cols||n;W2=nc*L;H2=b.height+o.size*.6;left=o.x+L/2-W2;T2=b.y-o.size*.3;if(o.bh){H2=o.bh+o.size*.1;T2=o.y-({middle:.5,end:1}[o.anchor]||0)*o.bh;}ta.style.whiteSpace=o.bh?'pre-wrap':'pre';ta.style.wordBreak='normal';ta.style.textCombineUpright=o.tcy?'digits 2':'';}ta.style.writingMode=o.vt?'vertical-rl':'';
    Object.assign(ta.style,{left:(ox+left*z)+'px',top:(oy+T2*z)+'px',width:(W2*z)+'px',height:(H2*z)+'px',font:`${o.italic?'italic ':''}${o.weight||400} ${o.size*z}px ${o.font}`,lineHeight:(L*z)+'px',letterSpacing:((o.ls||0)/1000*o.size*z)+'px',textAlign:o.anchor==='middle'?'center':o.anchor==='end'?'right':'left',transform:o.rot?`rotate(${o.rot}deg)`:'',transformOrigin:`${(b.x+b.width/2-left)*z}px ${(b.y+b.height/2-top)*z}px`});aiRich.place(inl);}
  function end(){if(!inl)return;const{o,ta,orig}=inl;inl=null;ta.remove();aiRich.done();if(o.text!==orig){if(!o.text.trim()&&S.objs.includes(o)){S.objs.splice(S.objs.indexOf(o),1);S.sel=S.sel.filter(i=>i!==o.id);}commit();}render();}
  /* 打字的框比畫面寬時，瀏覽器會自己捲動畫面，整個畫板就跑掉了 */stage.addEventListener('scroll',()=>{stage.scrollLeft=0;stage.scrollTop=0;});
  function edit(o,all){if(!o||o.type!=='text')return false;if(tpOf(o))return aiPathType(o,all);end();const ta=document.createElement('textarea');ta.id='inlText';ta.spellcheck=false;ta.value=o.text;
    const c=(o.fill&&o.fill.c)||'#3b82f6';ta.style.cssText='position:absolute;z-index:5;margin:0;padding:0;border:0;outline:1px dashed rgba(80,160,255,.9);outline-offset:2px;background:transparent;color:transparent;resize:none;overflow:hidden;white-space:pre;user-select:text;caret-color:'+(c.toLowerCase()==='#ffffff'?'#3b82f6':c);
    stage.append(ta);inl={o,ta,orig:o.text};S.sel=[o.id];
    ta.oninput=()=>{o.text=ta.value;render();const p=document.getElementById('pText');if(p)p.value=ta.value;place();};
    ta.onkeydown=e=>{if(!/^(Control|Alt|Shift|Meta)$/.test(e.key))e.stopPropagation();if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){e.preventDefault();end();}};ta.onkeyup=e=>{if(!/^(Control|Alt|Shift|Meta)$/.test(e.key))e.stopPropagation();};
    const fo=()=>{ta.focus({preventScroll:true});if(all)ta.select();else ta.setSelectionRange(ta.value.length,ta.value.length);};render();place();fo();aiRich.bind(inl);setTimeout(()=>{if(inl&&inl.ta===ta&&document.activeElement!==ta)fo();},30);
    (function loop(){if(!inl||inl.ta!==ta)return;place();requestAnimationFrame(loop);})();return true;}
  addEventListener('pointerdown',e=>{if(inl&&e.target!==inl.ta&&!aiRich.keep(e))end();},true);
  const textAt=(e,p)=>{const h=hitObj(e,p);if(h&&h.type==='text')return h;for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i],b=tboxes.get(o.id);if(o.type==='text'&&V(o)&&b&&p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height)return o;}return h;};
  /* 文字工具點到現有文字＝改它（不再多一個新文字） */
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='text'||e.button!==0)return;const o=textAt(e,toDoc(e));if(o&&o.type==='text'&&!Lk(o)){e.preventDefault();e.stopImmediatePropagation();setTimeout(()=>edit(o,false),0);}},true);
  svg.addEventListener('dblclick',e=>{if(S.tool!=='select')return;const o=textAt(e,toDoc(e));if(o&&o.type==='text'&&!Lk(o)){e.stopImmediatePropagation();edit(o,true);}},true);
  window.__ai.inlineEdit=edit;window.__ai.inlineEnd=end;
})();

/* v38：滑鼠移到選取框角落外面一點點＝旋轉（游標變彎箭頭），跟專業軟體一樣，不用找旋轉把手 */
(function(){const CUR=`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M5 14a7 7 0 0 1 12-6" fill="none" stroke="white" stroke-width="4"/><path d="M5 14a7 7 0 0 1 12-6" fill="none" stroke="black" stroke-width="1.6"/><path d="M19 4v6h-6z" fill="black" stroke="white"/></svg>')}") 12 12, alias`;
  function zone(e){if(S.tool!=='select'||!S.sel.length||S.pen)return null;const list=selObjs();if(!list.length||list.some(Lk))return null;const raw=toDoc(e),r=28/S.zoom;
    let cx,cy,w,h,a;if(list.length===1){const b=boxOf(list[0]);cx=b.cx;cy=b.cy;w=b.w;h=b.h;a=(b.rot||0)*Math.PI/180;}else{const b=aabb(list);cx=b.x+b.w/2;cy=b.y+b.h/2;w=b.w;h=b.h;a=0;}
    const dx=raw.x-cx,dy=raw.y-cy,qx=dx*Math.cos(-a)-dy*Math.sin(-a),qy=dx*Math.sin(-a)+dy*Math.cos(-a);if(Math.abs(qx)<=w/2&&Math.abs(qy)<=h/2)return null;
    const near=[[-1,-1],[1,-1],[1,1],[-1,1]].some(([sx,sy])=>Math.hypot(qx-sx*w/2,qy-sy*h/2)<r);return near?{list,cx,cy,raw}:null;}
  svg.addEventListener('pointerdown',e=>{if(e.button!==0||spaceDown||e.altKey||e.ctrlKey||e.metaKey)return;const ds=e.target.dataset||{};if(ds.h)return;const z=zone(e);if(!z)return;
    e.preventDefault();e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const orig=z.list.map(clone),boxes=z.list.map(boxOf);
    drag={mode:'rotate',orig,boxes,px:z.cx,py:z.cy,a0:Math.atan2(z.raw.y-z.cy,z.raw.x-z.cx)};},true);
  svg.addEventListener('pointermove',e=>{if(drag||S.tool!=='select')return;const ds=e.target.dataset||{};const z=!ds.h&&zone(e);const c=z?CUR:'';if(svg.style.cursor!==c&&(z||svg.style.cursor===CUR))svg.style.cursor=c||'default';});
})();


/* v39：線條轉成形狀（像專業軟體的「外框化筆畫」）。瀏覽器拿不到描邊的精確幾何，做法同文字轉外框：
   用很高的解析度把描邊畫出來再描成形狀（近似，曲線很準但錨點較多），介面要照實講。有填色的物件會拆成「填色」＋「線條形狀」兩個。 */
function outlineStroke(o){if(!o||!['rect','ellipse','path'].includes(o.type))throw new Error('只有矩形、橢圓、路徑可以轉');if(!o.stroke||!o.stroke.on||!(o.stroke.w>0))throw new Error('這個物件沒有線條（外框）');
  const p0=o.type==='path'?o:toPath(clone(o)),d=pathD(p0),w=o.stroke.w,bb=aabb([o]),X0=bb.x-w*2,Y0=bb.y-w*2,BW=bb.w+w*4,BH=bb.h+w*4;
  let k=Math.max(2400/Math.max(BW,BH),10/w);if(BW*BH*k*k>36e6)k=Math.sqrt(36e6/(BW*BH));
  const c=document.createElement('canvas');c.width=Math.ceil(BW*k);c.height=Math.ceil(BH*k);const x=c.getContext('2d',{willReadFrequently:true});x.setTransform(k,0,0,k,-X0*k,-Y0*k);
  const b=boxOf(o);if(o.rot&&o.type!=='path'){x.translate(b.cx,b.cy);x.rotate(o.rot*Math.PI/180);x.translate(-b.cx,-b.cy);}
  x.lineWidth=w;x.lineJoin=o.stroke.join||'miter';x.lineCap=o.stroke.cap||'butt';if(o.stroke.dash)x.setLineDash(o.stroke.dash.split(',').map(v=>+v*w));x.strokeStyle='#000';x.stroke(new Path2D(d));
  const subs=softSubs(new Uint32Array(x.getImageData(0,0,c.width,c.height).data.buffer),c.width,c.height,k);if(!subs.length)throw new Error('線條太細，轉不出形狀');
  const n=newObj('path',{subs});
  mapSubs(n,n,(px,py)=>[X0+px/k,Y0+py/k]);n.fill={...n.fill,t:'solid',c:o.stroke.c};delete n.fill.st;n.stroke={...n.stroke,on:false};n.opacity=o.opacity;n.L=o.L;n.name=autoName('線條形狀');if(o.clipBy)n.clipBy=o.clipBy;
  const i=S.objs.indexOf(o),hasFill=o.fill&&o.fill.t&&o.fill.t!=='none';if(hasFill){o.stroke={...o.stroke,on:false};S.objs.splice(i+1,0,n);return[o.id,n.id];}S.objs.splice(i,1,n);return[n.id];}
function outlineSelStroke(){const l=selObjs().filter(o=>['rect','ellipse','path'].includes(o.type)&&o.stroke&&o.stroke.on);if(!l.length)throw new Error('先選有線條（外框）的形狀或路徑');const ids=[];l.forEach(o=>ids.push(...outlineStroke(o)));setSel(ids);commit();toast('已把線條轉成形狀（是高解析描出來的近似形狀）');}
function outlineSelText(){const l=txtSel();if(!l.length)throw new Error('先選文字');return fontsFor(l,true).then(()=>{const ids=[];let ex=0;try{for(const o of l){if(!S.objs.includes(o))continue;const n=outlineText(o);if(n._ex)ex++;delete n._ex;ids.push(...aiRich.split(n).map(q=>q.id));}}catch(e){toast(e.message);if(!ids.length)return;}S.sel=ids;S._lbl='文字轉外框';commit();toast(ex===ids.length?'已轉成外框，用的是字型原本的曲線':'已轉成外框（讀不到這套字型的檔案，用畫出來的字描成形狀，是近似外框）');});}
reg('stroke.outline','線條轉成形狀（外框化筆畫）：把選取物件的線條變成可以填色的形狀','無（作用在選取的物件）',()=>{outlineSelStroke();return 'nocommit';});

/* v39：畫面上按右鍵＝常用功能選單（跟專業軟體一樣，不用去上方選單找） */
(function(){let m=null;const close=()=>{if(m){m.remove();m=null;}};
  svg.addEventListener('contextmenu',e=>{e.preventDefault();close();const raw=toDoc(e),h=hitObj(e,raw);if(h&&!S.sel.includes(h.id)&&!Lk(h))setSel([h.id]);const l=selObjs(),has=l.length>0,txt=l.some(o=>o.type==='text'),strk=l.some(o=>['rect','ellipse','path'].includes(o.type)&&o.stroke&&o.stroke.on);
    const run=f=>()=>{close();try{const r=f();if(r&&r.catch)r.catch(er=>toast(er.message));}catch(er){toast(er.message);}};
    const items=[has&&['複製','Ctrl+C',()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'c',ctrlKey:true,bubbles:true}))],['貼上','Ctrl+V',()=>pasteClip()],null,
      txt&&['文字轉成外框（建立外框）','Ctrl+Shift+O',outlineSelText],strk&&['線條轉成形狀（外框化筆畫）','',outlineSelStroke],has&&l.some(o=>['rect','ellipse','path'].includes(o.type))&&['位移路徑…','',offsetUI],has&&l.some(o=>['rect','path'].includes(o.type))&&['轉角變圓…','',()=>window.roundUI&&roundUI()],has&&l.some(o=>o.type==='path')&&['簡化路徑（減少錨點）…','',()=>window.simplifyUI&&simplifyUI()],has&&l.some(o=>o.type==='rect'||o.type==='ellipse')&&['轉成路徑','',()=>{convertSel();commit();}],(txt||strk)&&null,
      l.length>1&&['群組','Ctrl+G',groupSel],has&&l.some(o=>o.g)&&['解散群組','Ctrl+Shift+G',ungroupSel],aiPhotoPair(l)&&['照片放進形狀','',()=>aiIntoShape()],l.length>1&&['建立剪裁遮色片','Ctrl+7',makeClip],
      has&&['移到最上面','Ctrl+Shift+]',()=>order('top')],has&&['上移一層','Ctrl+]',()=>order('up')],has&&['下移一層','Ctrl+[',()=>order('down')],has&&['移到最下面','Ctrl+Shift+[',()=>order('bot')],null,
      has&&['匯出選取的物件（每個一個檔）…','',()=>window.assetUI&&assetUI()],null,has&&['水平翻轉','',()=>flip(true)],has&&['垂直翻轉','',()=>flip(false)],has&&['鎖定','Ctrl+2',lockSel],has&&['隱藏','Ctrl+3',hideSel],has&&['刪除','Delete',()=>{S.objs=S.objs.filter(o=>!S.sel.includes(o.id));S.sel=[];commit();}],
      !has&&['全選','Ctrl+A',()=>setSel(S.objs.filter(o=>V(o)&&!Lk(o)).map(o=>o.id))]].filter(x=>x!==false&&x!==undefined);
    m=document.createElement('div');m.className='ctxMenu';m.style.cssText=`position:fixed;z-index:50;left:${e.clientX}px;top:${e.clientY}px;min-width:220px;padding:6px;background:var(--panel2,#26262a);border:1px solid var(--line,#ffffff14);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 10px 30px #0008);font-size:13px`;
    let lastSep=true;items.forEach(it=>{if(!it){if(!lastSep){const hr=document.createElement('div');hr.style.cssText='height:1px;background:var(--line,#ffffff14);margin:4px 2px';m.append(hr);lastSep=true;}return;}lastSep=false;
      const b=document.createElement('div');b.style.cssText='display:flex;justify-content:space-between;gap:18px;padding:6px 10px;border-radius:8px;cursor:pointer';b.onmouseenter=()=>b.style.background='var(--panel3,#303035)';b.onmouseleave=()=>b.style.background='';
      const a=document.createElement('span');a.textContent=it[0];const k=document.createElement('span');k.textContent=it[1];k.style.opacity='.5';b.append(a,k);b.onclick=run(it[2]);m.append(b);});
    document.body.append(m);const r=m.getBoundingClientRect();if(r.right>innerWidth)m.style.left=(innerWidth-r.width-6)+'px';if(r.bottom>innerHeight)m.style.top=Math.max(6,innerHeight-r.height-6)+'px';});
  addEventListener('pointerdown',e=>{if(m&&!m.contains(e.target))close();},true);addEventListener('keydown',e=>{if(e.key==='Escape')close();});addEventListener('blur',close);})();

/* v41：位移路徑（學專業軟體的「位移複製」）：把形狀往外擴（正數）或往內縮（負數），做出一個新的形狀放在原本的下面。
   用高解析畫出來再描（跟線條轉成形狀同一套），所以結果是近似曲線；轉角可選尖角／圓角／斜角。 */
function offsetPath(o,dist,join){if(!o||!['rect','ellipse','path'].includes(o.type))throw new Error('只有矩形、橢圓、路徑可以位移');dist=+dist;if(!isFinite(dist)||!dist)throw new Error('距離不能是 0');
  join=['miter','round','bevel'].includes(join)?join:'miter';
  /* 矩形、正圓直接算，不用描（還是 4 個錨點） */
  if(o.type==='rect'&&(join!=='bevel'||dist<0)||o.type==='ellipse'&&Math.abs(o.rx-o.ry)<1e-6){const q=clone(o);delete q.le;q.id=uid++;if(o.type==='rect'){q.x-=dist;q.y-=dist;q.w+=dist*2;q.h+=dist*2;if(q.w<=0||q.h<=0)throw new Error('往內縮太多，形狀不見了');q.r=Math.max(0,o.r>0||join==='round'&&dist>0?(o.r||0)+dist:0);}else{q.rx+=dist;q.ry+=dist;if(q.rx<=0)throw new Error('往內縮太多，形狀不見了');}
    q.name='位移 '+(dist>0?'+':'')+dist+' '+q.id;S.objs.splice(S.objs.indexOf(o),0,q);return q.id;}
  const p0=o.type==='path'?o:toPath(clone(o)),d=pathD(p0),ad=Math.abs(dist),bb=aabb([o]),m=dist>0?ad*2.2+2:2,X0=bb.x-m,Y0=bb.y-m,BW=bb.w+m*2,BH=bb.h+m*2;
  let k=Math.max(2400/Math.max(BW,BH),1);if(BW*BH*k*k>36e6)k=Math.sqrt(36e6/(BW*BH));
  const c=document.createElement('canvas');c.width=Math.ceil(BW*k);c.height=Math.ceil(BH*k);const x=c.getContext('2d',{willReadFrequently:true});x.setTransform(k,0,0,k,-X0*k,-Y0*k);
  const b=boxOf(o);if(o.rot&&o.type!=='path'){x.translate(b.cx,b.cy);x.rotate(o.rot*Math.PI/180);x.translate(-b.cx,-b.cy);}
  const P=new Path2D(d);x.fillStyle='#000';x.strokeStyle='#000';x.lineJoin=join;x.miterLimit=4;x.lineWidth=ad*2;x.fill(P,'evenodd');
  if(dist>0)x.stroke(P);else{x.globalCompositeOperation='destination-out';x.stroke(P);}
  const subs=softSubs(new Uint32Array(x.getImageData(0,0,c.width,c.height).data.buffer),c.width,c.height,k);if(!subs.length)throw new Error('往內縮太多，形狀不見了');
  const n=newObj('path',{subs});
  mapSubs(n,n,(px,py)=>[X0+px/k,Y0+py/k]);n.fill=JSON.parse(JSON.stringify(o.fill||n.fill));n.stroke={...o.stroke};n.opacity=o.opacity;n.L=o.L;n.name='位移 '+(dist>0?'+':'')+dist+' '+n.id;if(o.clipBy)n.clipBy=o.clipBy;
  S.objs.splice(S.objs.indexOf(o),0,n);return n.id;}
async function offsetSel(a){const l=selObjs().filter(o=>['rect','ellipse','path'].includes(o.type));if(!l.length)throw new Error('先選矩形、橢圓或路徑');
  let dist=a&&a.distance,join=a&&a.join;
  if(dist==null){const r=await rabyChoose('位移路徑：轉角要什麼樣子？（下一步輸入距離）',[['miter','尖角','跟原本一樣尖'],['round','圓角','轉角變圓，像加了一圈'],['bevel','斜角','轉角切掉一刀']]);if(r==null)return;join=r;
    const v=await rabyAsk('位移距離（像素；正數往外擴，負數往內縮）',S.lastOffset||'10');if(v==null)return;dist=parseFloat(v);S.lastOffset=v;}
  const ids=l.map(o=>offsetPath(o,dist,join));setSel(ids);S._lbl='位移路徑';commit();toast('已做出位移路徑（放在原本的下面，已選取）');return ids;}
function offsetUI(){offsetSel().catch(e=>toast(e.message));}
reg('path.offset','位移路徑：把選取的形狀往外擴或往內縮，做出新形狀','distance（像素，負數往內縮）, join（miter 尖角、round 圓角、bevel 斜角）',a=>{if(a.distance==null)throw new Error('要給 distance');const l=selObjs().filter(o=>['rect','ellipse','path'].includes(o.type));if(!l.length)throw new Error('先選矩形、橢圓或路徑');const ids=l.map(o=>offsetPath(o,a.distance,a.join));setSel(ids);S._lbl='位移路徑';});
(function(){const add=()=>{const m=MENUS.find(m=>m[0]==='物件');if(m&&!m[1].some(it=>it&&it[0].startsWith('位移路徑')))m[1].splice(m[1].findIndex(it=>it&&it[0].startsWith('線條轉成形狀'))+1,0,['位移路徑（往外擴／往內縮）…','',offsetUI]);};try{add();}catch(e){}})();

/* v41：尺標與參考線（shared/rulers.js） */
(function attachR(){if(!window.rabyRulers)return setTimeout(attachR,50);rabyRulers.attach({stage:$('#stage'),coordEl:()=>svg,view:()=>({zoom:S.zoom,panX:S.panX,panY:S.panY}),guides:()=>S.doc.guides||[],unit:()=>unitK(unitOf()),
  set:(arr,lab)=>{S.doc={...S.doc,guides:arr};S._lbl=lab;commit();},canGrab:()=>!S.doc.gLock&&(S.tool==='select'||S.tool==='direct')&&!spaceDown,toast});})();
reg('guide.add','新增參考線','x 或 y（畫布座標；x＝直線、y＝橫線）',a=>{const g=[...(S.doc.guides||[])];if(a.x!=null)g.push({o:'v',p:+a.x});if(a.y!=null)g.push({o:'h',p:+a.y});if(g.length===(S.doc.guides||[]).length)throw new Error('要給 x 或 y');S.doc={...S.doc,guides:g};if(window.rabyRulers)rabyRulers.toggleGuides(true);});
reg('guide.clear','清除所有參考線','',()=>{S.doc={...S.doc,guides:[],og:[]};});
reg('view.rulers','顯示／隱藏尺標','show（true／false，不給＝切換）',a=>window.rabyRulers&&rabyRulers.toggleRulers(a.show));
(function(){const m=MENUS.find(m=>m[0]==='檢視');if(m)m[1].push(null,['尺標（拖出參考線）','Ctrl+R',()=>rabyRulers.toggleRulers()],['顯示／隱藏參考線','Ctrl+;',()=>rabyRulers.toggleGuides()],['清除所有參考線','',()=>{S.doc={...S.doc,guides:[],og:[]};S._lbl='清除參考線';commit();}],['選取的形狀變成參考線','Ctrl+5',()=>aiGuide.act(aiGuide.make)],['放開形狀參考線','Ctrl+Alt+5',()=>aiGuide.act(aiGuide.release)],['鎖定參考線','Ctrl+Alt+;',()=>aiGuide.act(()=>aiGuide.lock())],['參考線版面…','',()=>aiGuide.ui()]);})();

/* v41：段落文字框（學專業軟體的「區域文字」）：文字工具「拖一個框」＝固定寬度、自動換行（中文一個字一個字換，英文整個字換，標點不放行首）；
   點一下還是一般的點文字。o.bw＝框寬（畫布單位），高度跟著字。拖左右控制點只改框寬不改字級；屬性面板可切換。 */
/* 有開字型功能（花體、標點擠壓…）時，字寬要問瀏覽器排出來的結果（v512，aiOt） */
var otW=(o,s)=>o.ot&&window.aiOt?aiOt.width(o,s):tMeasure.measureText(s).width;
var tMeasure=document.createElement('canvas').getContext('2d');
var NOHEAD='，。、；：！？）」』】》〉,.;:!?)]}%';
function tLines(o){const raw=String(o.text||'').split('\n');if(!(o.bw>0))return raw;
  tMeasure.font=`${o.italic?'italic ':''}${o.weight||400} ${o.size}px ${o.font||'sans-serif'}`;const sp=(o.ls||0)/1000*o.size,wd=s=>otW(o,s)+sp*s.length,out=[];
  for(const para of raw){if(!para){out.push('');continue;}const toks=para.match(/[A-Za-z0-9\u00C0-\u024F'’\-]+\s*|\s+|./gu)||[];let line='';
    for(const t of toks){const tryL=line+t;if(!line||wd(tryL.replace(/\s+$/,''))<=o.bw){line=tryL;continue;}
      if(NOHEAD.includes(t[0])){line=tryL;continue;}
      if(wd(t)>o.bw&&t.length>1){for(const ch of t){if(line&&wd((line+ch).replace(/\s+$/,''))>o.bw){out.push(line.replace(/\s+$/,''));line='';}line+=ch;}continue;}
      out.push(line.replace(/\s+$/,''));line=t.replace(/^\s+/,'');}
    out.push(line.replace(/\s+$/,''));}
  return out;}
function areaResize(o,src,b,nw,hx){const nb=Math.max(o.size,src.bw+(nw-b.w));const dw=nb-src.bw;o.bw=nb;
  const an=o.anchor||'start';o.x=src.x+(hx<0?(an==='start'?-dw:an==='middle'?-dw/2:0):(an==='end'?dw:an==='middle'?dw/2:0));}
function setArea(o,on){if(!o||o.type!=='text')throw new Error('先選文字');if(on){const b=tboxes.get(o.id);o.bw=Math.max(o.size*2,Math.round((on>1?on:(b?b.width:o.size*8))));}else delete o.bw;}
reg('text.area','段落文字框：固定寬度自動換行（width 給 0＝改回點文字）；直排＝固定高度自動換欄','object（文字 id，不給用選取的）, width（框寬）, height（直排的框高）',a=>{const o=a.object!=null?byId(+a.object):txtSel()[0];if(o&&o.vt){aiVerticalBox(o,+(a.height??a.width)||0);return;}setArea(o,+a.width>0?+a.width:0);});
/* 文字工具拖一個框＝段落文字 */
(function(){let st=null,pv=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='text'||e.button!==0||spaceDown)return;const p=toDoc(e);
    const hit=S.objs.some(o=>{const b=o.type==='text'&&V(o)&&tboxes.get(o.id);return b&&p.x>=b.x-4&&p.x<=b.x+b.width+4&&p.y>=b.y-4&&p.y<=b.y+b.height+4;});if(hit)return;
    e.preventDefault();e.stopImmediatePropagation();st={p,id:e.pointerId};try{svg.setPointerCapture(e.pointerId);}catch(er){}},true);
  svg.addEventListener('pointermove',e=>{if(!st)return;e.stopImmediatePropagation();const p=toDoc(e),x=Math.min(st.p.x,p.x),y=Math.min(st.p.y,p.y),w=Math.abs(p.x-st.p.x),h=Math.abs(p.y-st.p.y);
    if(!pv){pv=sv('rect',{fill:'none',stroke:'#4da3ff','stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke','pointer-events':'none'});overlay.append(pv);}Object.entries({x,y,width:w,height:h}).forEach(([k,v])=>pv.setAttribute(k,v));},true);
  svg.addEventListener('pointerup',e=>{if(!st)return;e.stopImmediatePropagation();const p=toDoc(e),p0=st.p;st=null;if(pv){pv.remove();pv=null;}
    const w=Math.abs(p.x-p0.x),size=txtDef(),big=w*S.zoom>14&&Math.abs(p.y-p0.y)*S.zoom>8;const fs=big?txtDef(true):size;
    const o=newObj('text',{x:big?Math.min(p0.x,p.x):p0.x,y:(big?Math.min(p0.y,p.y):p0.y)+(big?fs*.9:0),text:big?'':'輸入文字',font:FONTS[0][1],size:fs,weight:big?'400':'700',anchor:'start'});
    if(big){o.bw=Math.round(w);o.name=autoName('段落文字');}o.stroke.on=false;textInk(o);if(tdUse(o)&&big)o.y=Math.min(p0.y,p.y)+o.size*.9;S.objs.push(o);S.sel=[o.id];setTool('select');commit();setTimeout(()=>window.__ai.inlineEdit(o,true),0);},true);})();

/* v41：畫板直接拖曳：拖畫板上方的名字就能移動畫板，畫板上的東西一起跟著走（按住 Alt＝只移畫板）。
   第一個畫板固定在 (0,0)，拖它時改成把其他畫板和東西反方向移動，看起來一樣。 */
function moveBoard(id,dx,dy,withArt){const bd=boardsAll().find(b=>b.id===id);if(!bd)throw new Error('找不到畫板');
  const inside=o=>{const b=aabb([o]);return b.x>=bd.x-.5&&b.y>=bd.y-.5&&b.x+b.w<=bd.x+bd.w+.5&&b.y+b.h<=bd.y+bd.h+.5;};
  const art=withArt?S.objs.filter(inside):[];
  if(id===0){const others=S.objs.filter(o=>!art.includes(o));others.forEach(o=>translate(o,clone(o),-dx,-dy));S.doc.boards=S.doc.boards.map(b=>({...b,x:b.x-dx,y:b.y-dy}));S.panX+=dx*S.zoom;S.panY+=dy*S.zoom;
    if(S.doc.guides)S.doc={...S.doc,guides:S.doc.guides.map(q=>({o:q.o,p:q.p-(q.o==='v'?dx:dy)}))};if(S.doc.og)S.doc={...S.doc,og:S.doc.og.map(o=>{const c=clone(o);translate(c,clone(o),-dx,-dy);return c;})};}
  else{S.doc.boards=S.doc.boards.map(b=>b.id===id?{...b,x:b.x+dx,y:b.y+dy}:b);art.forEach(o=>translate(o,clone(o),dx,dy));}}
reg('artboard.move','移動畫板（上面的東西一起動）','board（畫板 id，第一個是 0）, dx, dy, onlyBoard（true＝東西不動）',a=>{moveBoard(+a.board||0,+a.dx||0,+a.dy||0,!a.onlyBoard);});
(function(){let d=null;
  svg.addEventListener('pointerdown',e=>{const t=e.target;if(!t||!t.dataset||t.dataset.board==null||e.button)return;e.preventDefault();e.stopImmediatePropagation();
    d={id:+t.dataset.board,cx:e.clientX,cy:e.clientY,done:{x:0,y:0},art:!e.altKey};S.curB=d.id;try{svg.setPointerCapture(e.pointerId);}catch(er){}},true);
  svg.addEventListener('pointermove',e=>{if(!d)return;e.stopImmediatePropagation();let dx=Math.round((e.clientX-d.cx)/S.zoom),dy=Math.round((e.clientY-d.cy)/S.zoom);if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    const mx=dx-d.done.x,my=dy-d.done.y;if(!mx&&!my)return;moveBoard(d.id,mx,my,d.art);d.done={x:dx,y:dy};render();drawBoards();},true);
  svg.addEventListener('pointerup',e=>{if(!d)return;e.stopImmediatePropagation();d=null;S._lbl='移動畫板';commit();drawBoards();buildProps();},true);})();

/* v41：外觀（學專業軟體的「外觀面板」）：一個物件可以多疊幾層外框／填色，畫在本體後面。
   o.ap=[{k:'stroke',c,w,op} 或 {k:'fill',c,dx,dy,op}]，前面的在最下面。畫面上是本體的複製（不能點），匯出 SVG 也一樣。 */
var apEls=new Map();
function apAttrs(a,q){const b={...a};delete b.filter;delete b['data-id'];delete b['stroke-dasharray'];
  if(q.k==='stroke'){b.fill='none';b.stroke=q.c;b['stroke-width']=R(q.w||4);b['stroke-linejoin']='round';b['stroke-linecap']='round';}else{b.fill=q.c;b.stroke='none';delete b['stroke-width'];if(q.dx||q.dy)b.transform=`translate(${R(q.dx||0)} ${R(q.dy||0)})`+(a.transform?' '+a.transform:'');}
  if(q.op!=null&&q.op<1)b.opacity=R((a.opacity||1)*q.op);return b;}
function syncAp(o,e){const old=apEls.get(o.id);if(old){old.forEach(c=>c.remove());apEls.delete(o.id);}if(!V(o)||o.isMask||o.type==='image'||!e.parentNode)return;if(!hasWp(o)&&!(o.ap&&o.ap.length))return;const{a}=spec(o),list=[];
  if(hasWp(o)){const c=sv('path',{d:wpD(o),fill:wpPaint(o),'data-id':o.id});if(o.opacity<1)c.setAttribute('opacity',o.opacity);if(a.style)c.setAttribute('style',a.style);if(a.filter)c.setAttribute('filter',a.filter);e.parentNode.insertBefore(c,e.nextSibling);list.push(c);}
  if(!o.ap||!o.ap.length){apEls.set(o.id,list);return;}
  for(const q of o.ap){const c=e.cloneNode(true),b=apAttrs(a,q);for(const at of[...c.attributes])if(!(at.name in b)&&at.name!=='href')c.removeAttribute(at.name);for(const k in b)c.setAttribute(k,b[k]);if(o.rich)c.querySelectorAll('tspan[fill]').forEach(t=>t.removeAttribute('fill'));c.setAttribute('pointer-events','none');c.style.display='';e.parentNode.insertBefore(c,e);list.push(c);}
  apEls.set(o.id,list);}
function apAdd(list,q){list.forEach(o=>{if(o.type==='image')return;o.ap=[...(o.ap||[]),{...q}];});}
reg('appearance.add','外觀：在選取物件後面多加一層外框或填色','kind（stroke 外框、fill 填色）, color, width（外框粗細）, dx, dy（填色位移）, opacity（0-1）',a=>{const l=selObjs();if(!l.length)throw new Error('先選物件');const k=a.kind==='fill'?'fill':'stroke';
  apAdd(l,k==='stroke'?{k,c:a.color||'#000000',w:+a.width||8,op:a.opacity!=null?+a.opacity:1}:{k,c:a.color||'#000000',dx:+a.dx||6,dy:+a.dy||6,op:a.opacity!=null?+a.opacity:1});});
reg('appearance.clear','外觀：清掉選取物件多加的外框／填色','',()=>{selObjs().forEach(o=>delete o.ap);});
function apSection(P,list){const o=list[0];if(!o||o.type==='image')return;if(hasWp(o))P.append(uiRow('寬度',uiBtn('清除粗細變化',()=>{list.forEach(x=>delete x.wp);S._lbl='清除寬度';commit();buildProps();},'回到一樣粗的線條')));if(o.sym)P.append(uiRow('符號',uiBtn('更新所有同樣的符號',()=>{try{symUpdate();}catch(e){toast(e.message);}},'把這一個改好的樣子套到畫面上所有同一個符號'),uiBtn('中斷連結',()=>{symBreak();},'變回一般物件，不再跟著符號更新')));P.append(el('h4','','外觀（多加幾層外框／填色）'));
  const tip=el('p','','畫在本體後面，像多一圈描邊、錯位色塊。改本體的形狀，這些會一起跟著變。');tip.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 6px';P.append(tip);
  (o.ap||[]).forEach((q,i)=>{const set=f=>{list.forEach(x=>{if(x.ap&&x.ap[i]){x.ap=x.ap.map((y,j)=>j===i?f({...y}):y);}});render();};
    const del=uiBtn('✕',()=>{list.forEach(x=>{if(x.ap)x.ap=x.ap.filter((_,j)=>j!==i);});commit();buildProps();},'刪掉這一層');
    if(q.k==='stroke')P.append(uiRow(`外框 ${i+1}`,uiColor(()=>q.c,v=>set(y=>(y.c=v,y))),uiNum(()=>q.w,v=>set(y=>(y.w=Math.max(.1,v),y)),{min:.1,step:1}),del));
    else P.append(uiRow(`填色 ${i+1}`,uiColor(()=>q.c,v=>set(y=>(y.c=v,y))),uiNum(()=>q.dx||0,v=>set(y=>(y.dx=v,y)),{step:1}),uiNum(()=>q.dy||0,v=>set(y=>(y.dy=v,y)),{step:1}),del));});
  const b=el('div','btns');b.append(uiBtn('＋外框',()=>{const w=(o.stroke&&o.stroke.on?o.stroke.w:0)+Math.max(6,Math.round(S.doc.w/120))*((o.ap||[]).filter(q=>q.k==='stroke').length+1);apAdd(list,{k:'stroke',c:'#1b1c20',w});commit();buildProps();},'在後面多加一圈外框'),
    uiBtn('＋位移填色',()=>{const d=Math.max(4,Math.round(S.doc.w/150));apAdd(list,{k:'fill',c:'#1b1c20',dx:d,dy:d});commit();buildProps();},'在後面多加一個錯開的色塊（像立體字）'));P.append(b);}

/* v41：寬度工具（Shift+W）：在有線條的路徑上按住往外拖＝那裡變粗、往內拖＝變細，可以做出兩頭尖、中間粗的線。
   o.wp=[[位置0-1,粗細]]（沿著路徑的長度比例），兩端沒設就用原本的粗細；畫的時候把線條換成一個填色的形狀（wpD()）。點兩下寬度點＝刪掉。 */
function hasWp(o){return o.type==='path'&&o.stroke&&o.stroke.on&&Array.isArray(o.wp)&&o.wp.length>0;}
function wpPaint(o){return o.stroke.t==='lin'||o.stroke.t==='rad'?`url(#gs${o.id})`:o.stroke.c;}
function subPoly(s){const pts=[];segs(s).forEach(([a,b],i)=>{for(let k=i?1:0;k<=16;k++){const[x,y]=bez(s.nodes[a],s.nodes[b],k/16);pts.push({x,y});}});
  let L=0;pts.forEach((p,i)=>{if(i)L+=Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y);p.l=L;});pts.forEach(p=>p.t=L?p.l/L:0);return{pts,L};}
function wpAt(o,t){const b=o.stroke.w,L=[...(o.wp||[])].sort((a,c)=>a[0]-c[0]);if(!L.length)return b;if(L[0][0]>.001)L.unshift([0,b]);if(L.at(-1)[0]<.999)L.push([1,b]);
  for(let i=1;i<L.length;i++)if(t<=L[i][0]){const[a0,w0]=L[i-1],[a1,w1]=L[i],u=a1>a0?(t-a0)/(a1-a0):0,s=u*u*(3-2*u);return w0+(w1-w0)*s;}return L.at(-1)[1];}
function wpD(o){let d='';for(const s of o.subs){if(s.nodes.length<2)continue;const{pts}=subPoly(s),n=pts.length,cl=!!s.closed,Lf=[],Rt=[];
    for(let i=0;i<n;i++){const p=pts[i],a=pts[i>0?i-1:(cl?n-2:0)],b=pts[i<n-1?i+1:(cl?1:n-1)];let dx=b.x-a.x,dy=b.y-a.y;const m=Math.hypot(dx,dy)||1;dx/=m;dy/=m;const h=Math.max(.05,wpAt(o,p.t))/2;
      Lf.push([p.x-dy*h,p.y+dx*h]);Rt.push([p.x+dy*h,p.y-dx*h]);}
    const P=a=>a.map((q,i)=>(i?'L':'M')+R(q[0])+' '+R(q[1])).join('');
    d+=cl?P(Lf)+'Z'+P(Rt.reverse())+'Z':P([...Lf,...Rt.reverse()])+'Z';}
  return d;}
function wpNearest(o,p){let best=null;o.subs.forEach((s,si)=>{if(s.nodes.length<2)return;const{pts}=subPoly(s);pts.forEach(q=>{const d=Math.hypot(q.x-p.x,q.y-p.y);if(!best||d<best.d)best={x:q.x,y:q.y,t:q.t,d,si};});});return best;}
reg('stroke.width','寬度工具：設定線條沿路徑的粗細變化','object（路徑 id，不給用選取的）, points（[[位置 0-1, 粗細], …]；不給或空＝清掉回到一樣粗）',a=>{const o=a.object!=null?byId(+a.object):selObjs().find(x=>x.type==='path');if(!o||o.type!=='path')throw new Error('要選一條路徑');
  if(!o.stroke.on)o.stroke={...o.stroke,on:true};if(!Array.isArray(a.points)||!a.points.length){delete o.wp;return;}o.wp=a.points.map(q=>[clamp(+q[0],0,1),Math.max(0,+q[1])]);});
(function(){TOOLS.splice(TOOLS.findIndex(x=>x[0]==='scissors')+1,0,['width','','寬度 (Shift+W)']);
  ICON.width='<path d="M3 13c3-6 5-8 7-8s4 2 7 8"/><path d="M3 13c3-2 5-3 7-3s4 1 7 3"/><circle cx="10" cy="7.5" r="1.2"/>';LABEL.width='寬度';
  HINTS.width='在有線條的路徑上按住往外拖＝那裡變粗，往內拖＝變細；點兩下菱形點＝刪掉那個寬度點';
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="scissors"]');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ICON.width+'</svg><span>寬度</span>';b.dataset.t='width';b.title='寬度 (Shift+W)';b.setAttribute('aria-label','寬度 (Shift+W)');b.append(el('i','kb','Shift+W'));b.onclick=()=>setTool('width');after?after.after(b):tb.append(b);}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='W'||e.key==='w')){e.preventDefault();e.stopImmediatePropagation();setTool('width');}},true);
  const target=p=>{const sel=selObjs().filter(o=>o.type==='path'&&o.stroke&&o.stroke.on&&V(o)&&!Lk(o));const cand=sel.length?sel:S.objs.filter(o=>o.type==='path'&&o.stroke&&o.stroke.on&&V(o)&&!Lk(o)).reverse();
    for(const o of cand){const n=wpNearest(o,p);if(n&&n.d<=Math.max(10/S.zoom,wpAt(o.wp?o:{...o,wp:[[0,o.stroke.w]]},n.t)/2+6/S.zoom))return{o,n};}return null;};
  let d=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='width'||e.button)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e),h=target(p);if(!h)return toast('在有線條（外框）的路徑上按住拖曳');
    const{o,n}=h;setSel([o.id]);o.wp=o.wp?o.wp.map(q=>[...q]):[];const{L}=subPoly(o.subs[n.si]);let i=o.wp.findIndex(q=>Math.abs(q[0]-n.t)*L*S.zoom<9);
    if(i<0){o.wp.push([n.t,wpAt(o.wp.length?o:{...o,wp:[[0,o.stroke.w]]},n.t)]);i=o.wp.length-1;}
    d={o,i,P:{x:n.x,y:n.y},d0:Math.hypot(p.x-n.x,p.y-n.y),w0:o.wp[i][1]};try{svg.setPointerCapture(e.pointerId);}catch(er){}render();},true);
  svg.addEventListener('pointermove',e=>{if(!d)return;e.stopImmediatePropagation();const p=toDoc(e),w=Math.max(0,d.w0+2*(Math.hypot(p.x-d.P.x,p.y-d.P.y)-d.d0));d.o.wp=d.o.wp.map((q,j)=>j===d.i?[q[0],Math.round(w*10)/10]:q);$('#sHint').textContent='粗細 '+Math.round(w*10)/10;render();},true);
  svg.addEventListener('pointerup',e=>{if(!d)return;e.stopImmediatePropagation();d=null;S._lbl='寬度工具';commit();$('#sHint').textContent=HINTS.width;},true);
  svg.addEventListener('dblclick',e=>{if(S.tool!=='width')return;const p=toDoc(e),h=target(p);if(!h||!h.o.wp)return;const{L}=subPoly(h.o.subs[h.n.si]);const i=h.o.wp.findIndex(q=>Math.abs(q[0]-h.n.t)*L*S.zoom<9);if(i<0)return;e.stopImmediatePropagation();h.o.wp=h.o.wp.filter((_,j)=>j!==i);if(!h.o.wp.length)delete h.o.wp;S._lbl='刪除寬度點';commit();},true);
  /* 寬度點標記 */
  const dov=drawOverlay;drawOverlay=function(){dov();if(S.tool!=='width')return;const u=1/S.zoom;for(const o of selObjs()){if(!hasWp(o))continue;const s0=o.subs[0];if(!s0||s0.nodes.length<2)continue;const{pts}=subPoly(s0);
    for(const[t]of o.wp){let q=pts.reduce((b,x)=>Math.abs(x.t-t)<Math.abs(b.t-t)?x:b,pts[0]);overlay.append(sv('rect',{x:q.x-4*u,y:q.y-4*u,width:8*u,height:8*u,fill:'#fff',stroke:'#4da3ff','stroke-width':1.5*u,transform:`rotate(45 ${q.x} ${q.y})`,'pointer-events':'none'}));}}};
})();

/* v41：符號（學專業軟體的「符號」）：把常用的圖（Logo、圖示）存起來，要用就放一個到畫面上。
   每個放出去的叫「分身」（物件群組，成員有 o.sym＝符號 id、o.symI＝分身編號）；改好其中一個按「更新所有同樣的符號」，其他分身會換成新樣子（保持各自的位置，但分身自己的縮放／旋轉會回到符號原本的大小）。
   符號定義存在 S.doc.symbols＝[{id,name,objs:[相對左上角的物件]}]，跟檔案一起存。 */
function symList(){return S.doc.symbols||[];}
function symMake(name){const l=selObjs();if(!l.length)throw new Error('先選要做成符號的東西');const b=aabb(l),id=uid++,objs=l.map(o=>{const c=clone(o);translate(c,clone(c),-b.x,-b.y);delete c.sym;delete c.symI;delete c.g;return c;});
  S.doc={...S.doc,symbols:[...symList(),{id,name:String(name||'符號 '+(symList().length+1)).slice(0,30),objs}]};const inst=uid++,g=uid++;l.forEach(o=>{o.sym=id;o.symI=inst;o.g=g;});return id;}
function symPlace(id,x,y){const d=symList().find(s=>s.id===+id||s.name===id);if(!d)throw new Error('找不到符號');const bb=aabb(d.objs.map(clone));const cb=curBoard();
  const X=x!=null?x:cb.x+cb.w/2-bb.w/2,Y=y!=null?y:cb.y+cb.h/2-bb.h/2,inst=uid++,g=uid++,ids=[];
  d.objs.forEach(o=>{const c=clone(o);c.id=uid++;translate(c,clone(c),X,Y);c.sym=d.id;c.symI=inst;c.g=g;c.L=S.curL;S.objs.push(c);ids.push(c.id);});setSel(ids);return ids;}
function symUpdate(){const o=selObjs().find(x=>x.sym);if(!o)throw new Error('先選一個符號分身');const mem=S.objs.filter(x=>x.symI===o.symI),b=aabb(mem),d=symList().find(s=>s.id===o.sym);if(!d)throw new Error('找不到這個符號');
  const objs=mem.map(m=>{const c=clone(m);translate(c,clone(c),-b.x,-b.y);delete c.sym;delete c.symI;delete c.g;return c;});S.doc={...S.doc,symbols:symList().map(s=>s.id===d.id?{...s,objs}:s)};
  const others=[...new Set(S.objs.filter(x=>x.sym===d.id&&x.symI!==o.symI).map(x=>x.symI))];let n=0;
  for(const ins of others){const old=S.objs.filter(x=>x.symI===ins),ob=aabb(old),at=S.objs.indexOf(old[0]),L=old[0].L,g=old[0].g;S.objs=S.objs.filter(x=>x.symI!==ins);
    const add=objs.map(c0=>{const c=clone(c0);c.id=uid++;translate(c,clone(c),ob.x,ob.y);c.sym=d.id;c.symI=ins;c.g=g;c.L=L;return c;});S.objs.splice(Math.max(0,at),0,...add);n++;}
  S._lbl='更新符號';commit();toast(n?`已更新另外 ${n} 個分身`:'符號已更新（畫面上沒有其他分身）');}
function symBreak(){const l=selObjs().filter(x=>x.sym);if(!l.length)return toast('選到的不是符號分身');l.forEach(x=>{delete x.sym;delete x.symI;});S._lbl='中斷符號連結';commit();buildProps();}
async function symUI(){const L=symList();const pick=await rabyChoose('符號庫'+(L.length?'：選一個放到畫面上':''),[['__new','＋把選取的東西做成符號','Logo、圖示這種會重複用的東西'],...L.map(s=>[s.id,s.name,s.objs.length+' 個物件']),...(L.length?[['__del','刪掉一個符號…','畫面上已放的分身會變成一般物件']]:[])]);
  if(pick==null)return;try{if(pick==='__new'){const n=await rabyAsk('符號名稱','符號 '+(L.length+1));if(n==null)return;symMake(n);S._lbl='建立符號';commit();toast('已做成符號，到「物件 → 符號庫」就能再放一個');return;}
    if(pick==='__del'){const d=await rabyChoose('要刪掉哪一個符號？',L.map(s=>[s.id,s.name]));if(d==null)return;S.doc={...S.doc,symbols:L.filter(s=>s.id!==d)};S.objs.forEach(x=>{if(x.sym===d){delete x.sym;delete x.symI;}});S._lbl='刪除符號';commit();return;}
    symPlace(pick);S._lbl='放符號';commit();}catch(e){toast(e.message);}}
reg('symbol.make','把選取的物件做成符號','name',a=>symMake(a.name));
reg('symbol.place','放一個符號分身到畫面','symbol（符號 id 或名稱）, x, y（左上角，不給就放在畫板中間）',a=>symPlace(a.symbol,a.x!=null?+a.x:null,a.y!=null?+a.y:null));
reg('symbol.update','用選取的分身更新所有同一個符號','',()=>{symUpdate();});
reg('symbol.break','中斷選取分身跟符號的連結','',()=>{symBreak();});
reg('symbol.list','列出符號','',()=>symList().map(s=>({id:s.id,name:s.name})));
(function(){const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['符號庫（建立／放置符號）…','',()=>{symUI();}],['更新所有同樣的符號','',()=>symUpdate()],['中斷符號連結','',()=>symBreak()]);})();

/* ---------- v48：印刷顏色檢查（約略，用 shared/color.js 的 printCheck） ---------- */
function printColors(){const out=[];const SPT=(S.doc.gsw||[]).filter(s=>s.spot).map(s=>s.c),push=(o,where,hex,set)=>{if(!hex||!/^#[0-9a-f]{6}$/i.test(hex)||SPT.includes(hex.toLowerCase()))return;const q=rabyColor.printCheck(hex);if(q&&!q.ok)out.push({o,where,hex,fix:q.fix,set});};
  for(const o of S.objs){if(!o||o.type==='image')continue;const f=o.fill;if(typeof f==='string')push(o,'填色',f,v=>o.fill=v);else if(f&&typeof f==='object'&&f.t!=='none'){const nm=f.t==='solid'?'填色':'漸層';if(f.c)push(o,nm,f.c,v=>f.c=v);if(f.t!=='solid'){if(f.c2)push(o,nm,f.c2,v=>f.c2=v);(f.st||[]).forEach(st=>push(o,nm,st[1],v=>st[1]=v));}}
    const st=o.stroke;if(typeof st==='string')push(o,'線條',st,v=>o.stroke=v);else if(st&&typeof st==='object'&&st.on!==false&&(st.w||0)>0){if(st.c)push(o,'線條',st.c,v=>st.c=v);if(st.c2&&st.t&&st.t!=='solid')push(o,'線條',st.c2,v=>st.c2=v);}
    if(o.type==='text'&&typeof o.color==='string')push(o,'文字',o.color,v=>o.color=v);}
  if(S.doc.bgOn)push(null,'畫板底色',S.doc.bg,v=>S.doc.bg=v);return out;}
function printBad(){try{return window.rabyColor&&rabyColor.printCheck?printColors():[];}catch(e){return[];}}
reg('color.printCheck','印刷顏色檢查：找出四色印刷印不出來的太鮮豔顏色（約略判斷），fix:true 一鍵換成最接近、印得出來的顏色','fix（true＝全部換掉）',a=>{const bad=printColors();raby.lastResult=bad.map(b=>({where:b.where,name:b.o?b.o.name||b.o.type:'',hex:b.hex,fix:b.fix}));
  if(a&&a.fix&&bad.length){bad.forEach(b=>b.set(b.fix));S._lbl='換成印得出來的顏色';}return bad.length;});
async function printCheckUI(){const bad=printColors();if(!bad.length)return toast('沒有太鮮豔的顏色，四色印刷應該都印得出來（約略判斷，正式以印刷廠打樣為準）');
  const uniq=[...new Map(bad.map(b=>[b.hex,b])).values()].slice(0,8);const v=await rabyChoose('印刷顏色檢查',[['fix',`全部換成印得出來的顏色（${bad.length} 處）`,uniq.map(b=>b.hex.toUpperCase()+'→'+b.fix.toUpperCase()).join('　')],['no','先不要','螢幕看沒差；要印刷建議換掉，不然會偏暗偏灰']],{def:0,hint:'這些顏色太鮮豔，一般四色印刷印不出來。這是約略判斷，不是印刷廠的色彩管理。'});
  if(v==='fix'){runCmd('color.printCheck',{fix:true});commit();toast(`已換掉 ${bad.length} 處顏色，Ctrl+Z 可以還原`);}}

/* v49：立體（3D 擠出）——把形狀或文字往後拉出厚度，轉個角度，側面照光線深淺上色。
   做法：正面＝原本的形狀經過 3D 旋轉（正投影，所以還是貝茲曲線、可以編輯），側面＝每一小段邊拉出的四邊形，
   背對我們的不畫、由遠到近排好，顏色一樣的連續幾塊併成一個路徑（nonzero 填色）。原稿藏起來留著，之後可以再調。 */
function x3Src(o){if(o.type==='text'){const t=clone(o);S.objs.push(t);const keep=S.sel;let n;try{n=outlineText(t);}finally{const i=S.objs.indexOf(n||t);if(i>=0)S.objs.splice(i,1);S.sel=keep;}return n;}return o.type==='path'?o:toPath(clone(o));}
function x3Rings(p){const rings=[];/* 每圈照長度平均取點：每段曲線先切 48 小段量長度，再照長度內插（瀏覽器的 getPointAtLength 一點一點問，字多時要好幾秒） */
  for(const s of p.subs){const nd=s.nodes,m=nd.length;if(m<2)continue;const X=[nd[0].x],Y=[nd[0].y],D=[0];let L=0;
    for(let k=0;k<m;k++){const a=nd[k],b=nd[(k+1)%m],st=a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y,n=st?1:48;for(let i=1;i<=n;i++){const t=i/n,u=1-t,q0=u*u*u,q1=3*u*u*t,q2=3*u*t*t,q3=t*t*t,x=st?b.x:q0*a.x+q1*a.ox+q2*b.ix+q3*b.x,y=st?b.y:q0*a.y+q1*a.oy+q2*b.iy+q3*b.y;L+=Math.hypot(x-X[X.length-1],y-Y[Y.length-1]);X.push(x);Y.push(y);D.push(L);}}
    if(!(L>0))continue;const n=Math.min(700,Math.max(16,Math.ceil(L/1.5))),pts=[];let j=0;for(let i=0;i<n;i++){const g=L*i/n;while(j<D.length-2&&D[j+1]<g)j++;const d=D[j+1]-D[j],f=d>0?(g-D[j])/d:0;pts.push({x:X[j]+(X[j+1]-X[j])*f,y:Y[j]+(Y[j+1]-Y[j])*f});}
    const r=simplifyClosed(pts,.2);if(r.length>2)rings.push(r);}
  return rings;}
function x3Inside(rings,x,y){let c=false;for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)c=!c;}return c;}
const LV=10,X3D={depth:60,rx:-20,ry:-30,light:315,side:'',bevel:0,persp:0};
function x3Build(src,P){const base=x3Src(src),rings=x3Rings(base);if(!rings.length)throw new Error('這個形狀沒辦法做立體');
  const bb=aabb([base]),cx=bb.x+bb.w/2,cy=bb.y+bb.h/2,ax=rad(clamp(+P.rx||0,-80,80)),ay=rad(clamp(+P.ry||0,-80,80)),D=Math.max(0,+P.depth||0);
  const ca=Math.cos(ax),sa=Math.sin(ax),cb=Math.cos(ay),sb=Math.sin(ay);
  const rot=(x,y,z)=>{const y1=y*ca-z*sa,z1=y*sa+z*ca;return[x*cb+z1*sb,y1,-x*sb+z1*cb];};
  const la=rad(+P.light||315),Lv=(()=>{const v=[Math.cos(la)*.8,Math.sin(la)*.8,1],l=Math.hypot(...v);return v.map(q=>q/l);})();
  const front=src.fill&&src.fill.c||'#888888',side=P.side||(()=>{const[r,g,b]=hexRgb(front);return'#'+[r,g,b].map(v=>Math.round(v*.62).toString(16).padStart(2,'0')).join('');})(),[sr,sg,sbl]=hexRgb(side);
  const bev=clamp(+P.bevel||0,0,40),SZ=Math.max(bb.w,bb.h)||100,pr=clamp(+P.persp||0,0,100),F=pr>0?SZ*(1.2+(100-pr)/100*8):0;
  /* 透視：越近越大（F＝眼睛距離）；沒有透視＝正投影 */const proj=(x,y,z)=>{const r=rot(x-cx,y-cy,z),k=F?F/(F-r[2]):1;return{x:cx+r[0]*k,y:cy+r[1]*k,z:r[2]};};
  const seen=(n,p)=>{const rn=rot(...n);if(!F)return rn[2]>1e-3?rn:null;const r=rot(p[0]-cx,p[1]-cy,p[2]);return rn[0]*(-r[0])+rn[1]*(-r[1])+rn[2]*(F-r[2])>1e-3?rn:null;};
  const [fr,fg,fbl]=hexRgb(front),quads=[];
  const push=(key,i,q0,rn,kind)=>{const sh=.38+.62*Math.max(0,rn[0]*Lv[0]+rn[1]*Lv[1]+rn[2]*Lv[2]);let q=q0;const ar=q.reduce((s,p,k)=>{const n2=q[(k+1)%4];return s+p.x*n2.y-n2.x*p.y;},0);if(ar<0)q=q.slice().reverse();const lv=Math.round(sh*LV),z=(q[0].z+q[1].z+q[2].z+q[3].z)/4;
    /* 同一圈上相連、亮度一樣的邊併成一條（相鄰的面不會互相擋住） */const last=quads[quads.length-1];if(last&&last.ring===key&&last.end===i-1&&last.lv===lv&&last.subs.length<300){last.subs.push(q);last.end=i;last.z=Math.max(last.z,z);}else quads.push({ring:key,end:i,lv,z,subs:[q],kind});};
  rings.forEach((r,ri)=>{const n=r.length,NR=[];for(let i=0;i<n;i++){const a=r[i],b=r[(i+1)%n],ex=b.x-a.x,ey=b.y-a.y,len=Math.hypot(ex,ey)||1e-9;let nx=ey/len,ny=-ex/len;const e=Math.min(.4,len*.3);if(x3Inside(rings,(a.x+b.x)/2+nx*e,(a.y+b.y)/2+ny*e)){nx=-nx;ny=-ny;}NR.push([nx,ny,len]);}
    /* 斜角：外圈往外擴 bev（尖角最多 2 倍），往後退 bev */const EX=r.map((p,i)=>{if(!bev)return p;const n1=NR[(i-1+n)%n],n2=NR[i];let mx=n1[0]+n2[0],my=n1[1]+n2[1];const ml=Math.hypot(mx,my);if(ml<1e-6){mx=n2[0];my=n2[1];}else{mx/=ml;my/=ml;}const d=Math.min(2,1/Math.max(.2,mx*n2[0]+my*n2[1]))*bev;return{x:p.x+mx*d,y:p.y+my*d};});
    for(let i=0;i<n;i++){const[nx,ny,len]=NR[i];if(len<1e-6)continue;const j=(i+1)%n,a=r[i],b=r[j],a2=EX[i],b2=EX[j];
      if(bev){/* 斜面的法線：邊的方向 × 往外往後的方向 */const e=[b.x-a.x,b.y-a.y,0],d=[a2.x-a.x,a2.y-a.y,-bev];let nn=[e[1]*d[2]-e[2]*d[1],e[2]*d[0]-e[0]*d[2],e[0]*d[1]-e[1]*d[0]];if(nn[0]*nx+nn[1]*ny<0)nn=nn.map(v=>-v);const l=Math.hypot(...nn)||1;nn=nn.map(v=>v/l);
        const rn=seen(nn,[(a.x+b2.x)/2,(a.y+b2.y)/2,-bev/2]);if(rn)push(ri*2+1,i,[proj(a.x,a.y,0),proj(b.x,b.y,0),proj(b2.x,b2.y,-bev),proj(a2.x,a2.y,-bev)],rn,'b');}
      if(D>bev){const rn=seen([nx,ny,0],[(a2.x+b2.x)/2,(a2.y+b2.y)/2,-(D+bev)/2]);if(rn)push(ri*2,i,[proj(a2.x,a2.y,-bev),proj(b2.x,b2.y,-bev),proj(b2.x,b2.y,-D),proj(a2.x,a2.y,-D)],rn,'s');}}});
  quads.sort((p,q)=>p.z-q.z);const out=[];let run=null;
  const col=(lv,kind)=>{const k=lv/LV*(kind==='b'?1.05:1.12),c=kind==='b'?[fr,fg,fbl]:[sr,sg,sbl];return'#'+c.map(v=>Math.round(clamp(v*k,0,255)).toString(16).padStart(2,'0')).join('');};
  for(const t of quads){if(!run||run.lv!==t.lv||run.kind!==t.kind||run.subs.length>=400){run={lv:t.lv,kind:t.kind,subs:[]};out.push(run);}for(const q of t.subs)run.subs.push({closed:true,nodes:q.map(p=>N(p.x,p.y))});}
  const objs=out.map(r=>{const o=newObj('path',{subs:r.subs,rule:'nonzero',name:r.kind==='b'?'立體 斜角':'立體 側面'});o.fill={t:'solid',c:col(r.lv,r.kind),c2:'#ffffff',a:0};o.stroke={...o.stroke,on:true,c:col(r.lv,r.kind),w:.35,join:'round'};o.opacity=src.opacity;o.L=src.L;return o;});
  const f=clone(base);f.id=uid++;f.type='path';['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','w','h','cx','cy','rx','ry'].forEach(k=>delete f[k]);f.rot=0;f.subs=base.subs;mapSubs(f,f,(x,y)=>{const q=proj(x,y,0);return[q.x,q.y];});f.name='立體 正面';delete f.x3;delete f.sym;delete f.symI;f.L=src.L;
  objs.push(f);return objs;}
function x3Of(o){if(!o)return null;if(o.x3)return o;if(o.x3of!=null)return byId(o.x3of)||null;return null;}
function x3Apply(src,P){/* 建立或重建；回傳群組成員 id */P={...X3D,...(src.x3||{}),...P};const old=S.objs.filter(o=>o.x3of===src.id);
  if(old.length&&src.x3&&src.x3.fb){/* 使用者移動過立體物件：原稿跟著移 */const f=old.find(o=>o.name==='立體 正面');if(f){const b=aabb([f]),dx=b.x-src.x3.fb.x,dy=b.y-src.x3.fb.y;if(Math.abs(dx)>.01||Math.abs(dy)>.01)translate(src,clone(src),dx,dy);}}
  const at=old.length?S.objs.indexOf(old[0]):S.objs.indexOf(src)+1;S.objs=S.objs.filter(o=>o.x3of!==src.id);
  const made=x3Build(src,P),g=old.length&&old[0].g?old[0].g:uid++;made.forEach(o=>{o.g=g;o.x3of=src.id;});S.objs.splice(Math.min(at,S.objs.length),0,...made);
  src.visible=false;src.x3={depth:+P.depth,rx:+P.rx,ry:+P.ry,light:+P.light,side:P.side||'',bevel:+P.bevel||0,persp:+P.persp||0,fb:(()=>{const b=aabb([made[made.length-1]]);return{x:b.x,y:b.y};})()};if(!/立體原稿/.test(src.name||''))src.name='立體原稿 '+(src.name||'');
  return made.map(o=>o.id);}
function x3Release(src){/* 拿掉立體：刪掉做出來的，原稿顯示回來 */S.objs=S.objs.filter(o=>o.x3of!==src.id);src.visible=true;delete src.x3;src.name=(src.name||'').replace(/^立體原稿 /,'');return src.id;}
function x3Expand(src){/* 展開：留下做出來的路徑，刪掉原稿（之後不能再調角度） */S.objs.filter(o=>o.x3of===src.id).forEach(o=>delete o.x3of);S.objs=S.objs.filter(o=>o!==src);}
function x3Targets(){const l=selObjs(),set=new Map();for(const o of l){const s=x3Of(o);if(s)set.set(s.id,s);else if(['rect','ellipse','path','text'].includes(o.type))set.set(o.id,o);}return[...set.values()];}
reg('object.extrude3d','立體（3D 擠出）：把選取的形狀或文字拉出厚度、轉角度，側面依光線上色；選到已經是立體的會照新數值重做','depth（厚度，像素）, rx（上下轉，-80～80 度）, ry（左右轉，-80～80 度）, light（光線方向 0-360 度，315＝左上）, bevel（斜角寬度 0-40 像素）, persp（透視 0-100，0＝沒有）, side（側面顏色，不給＝正面顏色加深）, release（true＝拿掉立體，變回原本）, expand（true＝變成一般路徑，不能再調）',a=>{
  const t=x3Targets();if(!t.length)throw new Error('先選形狀或文字');let ids=[];
  for(const s of t){if(a.release){ids.push(x3Release(s));continue;}if(a.expand){if(!s.x3)continue;const m=S.objs.filter(o=>o.x3of===s.id).map(o=>o.id);x3Expand(s);ids.push(...m);continue;}ids.push(...x3Apply(s,a));}
  setSel(ids);raby.lastResult=ids;S._lbl=a.release?'拿掉立體':a.expand?'展開立體':'立體（3D 擠出）';return ids;});
function x3UI(){const t=x3Targets();if(!t.length)return toast('先選形狀或文字');const before=S.objs.slice(),orig=new Map(t.map(s=>[s.id,clone(s)])),restore=s=>{const o=orig.get(s.id);for(const k of Object.keys(s))delete s[k];Object.assign(s,clone(o));};
  const P={...X3D,...(t[0].x3||{})};delete P.fb;document.querySelector('.x3Pan')?.remove();const pan=document.createElement('div');pan.className='x3Pan';
  pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:250px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
  pan.innerHTML='<b style="display:block;margin-bottom:8px">立體（3D 擠出）</b><div class="x3Pre" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px"></div>';
  const PRE=[['右下厚度',{rx:-20,ry:-30,persp:0}],['左下厚度',{rx:-20,ry:30,persp:0}],['往上看',{rx:25,ry:20,persp:0}],['平面厚字',{rx:-8,ry:10,persp:0}],['等角',{rx:-35,ry:45,persp:0}],['斜角浮雕',{rx:-15,ry:-20,bevel:6,depth:30}],['透視大標',{rx:-25,ry:0,persp:60,depth:80}]];
  let pend=0;const go=()=>{if(pend)return;pend=requestAnimationFrame(()=>{pend=0;go2();});},go2=()=>{try{S.objs=before.slice();t.forEach(restore);const ids=[];t.forEach(s=>ids.push(...x3Apply(s,P)));S.sel=ids;render();}catch(e){toast(e.message);}};
  PRE.forEach(([n,v])=>{const b=document.createElement('button');b.textContent=n;b.style.cssText='padding:3px 7px;font-size:12px';b.onclick=()=>{Object.assign(P,v);sync();go();};pan.querySelector('.x3Pre').append(b);});
  const rows=[['depth','厚度',0,400,1],['ry','左右轉',-80,80,1],['rx','上下轉',-80,80,1],['bevel','斜角',0,40,1],['persp','透視',0,100,1],['light','光線方向',0,359,1]],ins={};
  for(const[k,lab,mn,mx,st]of rows){const r=document.createElement('label');r.style.cssText='display:flex;align-items:center;gap:6px;margin:5px 0';r.innerHTML=`<span style="width:58px">${lab}</span>`;const i=document.createElement('input');i.type='range';i.min=mn;i.max=mx;i.step=st;i.value=P[k];i.style.flex='1';const v=document.createElement('span');v.style.cssText='width:34px;text-align:right';v.textContent=P[k];
    i.oninput=()=>{P[k]=+i.value;v.textContent=i.value;go();};i.onchange=()=>i.blur();ins[k]=[i,v];r.append(i,v);pan.append(r);}
  const sr=document.createElement('label');sr.style.cssText='display:flex;align-items:center;gap:6px;margin:6px 0';sr.innerHTML='<span style="width:58px">側面顏色</span>';const sc=document.createElement('input');sc.type='color';sc.value=P.side||'#555555';const au=document.createElement('button');au.textContent='自動';au.style.fontSize='12px';
  sc.oninput=()=>{P.side=sc.value;go();};au.onclick=()=>{P.side='';go();};sr.append(sc,au);pan.append(sr);
  const sync=()=>{for(const k in ins){ins[k][0].value=P[k];ins[k][1].textContent=P[k];}};
  const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:10px';const ok=document.createElement('button'),no=document.createElement('button');ok.textContent='確定';no.textContent='取消';ok.className='pri';bt.append(no,ok);pan.append(bt);
  const tip=document.createElement('div');tip.style.cssText='color:var(--mut,#999);font-size:11px;margin-top:8px;line-height:1.5';tip.textContent='正面還是可以編輯的路徑；之後選它再按一次「立體」可以重調。不是真的 3D 模型：沒有貼圖和反光；斜角是往外切一圈，很細的字斜角太大會亂。';pan.append(tip);
  const close=()=>{pan.remove();document.removeEventListener('keydown',kd,true);};const kd=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();no.click();}else if(e.key==='Enter'&&!(e.target&&e.target.tagName==='INPUT'&&e.target.type!=='range')){e.preventDefault();e.stopPropagation();ok.click();}};document.addEventListener('keydown',kd,true);
  ok.onclick=()=>{if(pend){cancelAnimationFrame(pend);pend=0;go2();}close();S._lbl='立體（3D 擠出）';commit();buildLayers();buildProps();toast('已做出立體（原稿藏起來了；選它再按「立體」可以重調）');};
  no.onclick=()=>{if(pend){cancelAnimationFrame(pend);pend=0;}close();S.objs=before;t.forEach(restore);S.sel=t.map(s=>s.id).filter(id=>byId(id)&&V(byId(id)));render();buildLayers();buildProps();};
  document.body.append(pan);go();}
(function(){try{const m=MENUS.find(m=>m[0]==='效果');if(m&&!m[1].some(it=>it&&/立體/.test(it[0])))m[1].push(null,['立體（3D 擠出）…','',x3UI],['拿掉立體（變回原本）','',()=>{runCmd('object.extrude3d',{release:true});commit();}],['展開立體（變成一般路徑）','',()=>{runCmd('object.extrude3d',{expand:true});commit();}]);}catch(e){}})();

/* v53：群組裡面單獨改（像專業軟體的「隔離群組」）：選取工具點兩下群組裡的東西＝進入群組，之後點裡面的東西只選那一個；
   按 Esc、點群組外面或點空白離開。按住 Ctrl 點也可以直接選群組裡的單一個。 */
(function(){const under=e=>{for(const n of document.elementsFromPoint(e.clientX,e.clientY)){const t=n.closest&&n.closest('[data-id]');if(t&&svg.contains(t)){const o=byId(+t.dataset.id);if(o&&V(o)&&!Lk(o))return o;}}return hitObj(e,toDoc(e));};
  svg.addEventListener('dblclick',e=>{if(S.tool!=='select')return;const o=under(e);if(!o&&S.inGrp&&!grpHid(toDoc(e))){S.inGrp=null;render();toast('已離開群組');return;}if(!o||!o.g||o.type==='text')return;e.stopImmediatePropagation();S.inGrp=o.g;setSel([o.id]);render();toast('已進入群組：現在點裡面的東西可以單獨選取、移動、改顏色。按 Esc 或點兩下空白處離開');},true);
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='select'||!S.inGrp||e.button||(e.target.dataset||{}).h)return;const o=under(e)||grpHid(toDoc(e));if(!o)return;if(o.g!==S.inGrp){S.inGrp=null;}else if(!S.sel.includes(o.id)&&!e.shiftKey){S.sel=[o.id];render();}},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&S.inGrp){S.inGrp=null;render();toast('已離開群組');}});
  reg('group.enter','進入群組，之後可以單獨選取裡面的物件','id（群組裡任一物件的 id），不給＝離開群組',a=>{if(a&&a.id!=null){const o=byId(+a.id);if(!o||!o.g)throw new Error('這個物件不在群組裡');S.inGrp=o.g;S.sel=[o.id];}else S.inGrp=null;});})();

/* v60 品牌素材實測：貼上放到看得到的地方、新增畫板選尺寸、印刷解析度（PDF 實際大小） */
/* v539 單位：S.doc.unit（px mm cm in pt；沒設＝螢幕用 96 是 px、其他是 mm）。物件存的永遠是畫布單位，只有顯示和輸入換算（照目前畫板的印刷解析度）。
   長度欄位用 uiNum(…,{u:1})；線粗、字級用 {u:'pt'}（單位不是 px 時一律 pt，跟印刷習慣一樣）。欄位裡可以直接打「5cm」「12pt」或「90/2」「10+5mm」。 */
function unitOf(k){const u=S.doc.unit||(docPpi()===96?'px':'mm');return k==='pt'&&u!=='px'?'pt':u;}
function unitK(u){const p=boardPpi(curBoard());return u==='mm'?p/25.4:u==='cm'?p/2.54:u==='in'?p:u==='pt'?p/72:1;}
function unitShow(v,k){const u=unitOf(k),q=u==='in'||u==='cm'?1000:100;return Math.round(v/unitK(u)*q)/q;}
/* 畫板大小是整數像素，54 公釐會變成 54.02：差不到半個像素就顯示整齊的數字 */
function unitNice(v){const k=unitK(unitOf());for(const q of[1,10]){const r=Math.round(v/k*q)/q;if(Math.abs(r*k-v)<=.51)return r;}return unitShow(v);}
/* 打的字 → 畫布單位；看不懂回傳 NaN */
function unitRead(t,k){const u=unitOf(k),A=String(t).toLowerCase().replace(/公釐|毫米/g,'mm').replace(/公分|厘米/g,'cm').replace(/英吋|吋|"/g,'in').replace(/[，,\s]/g,'').replace(/×/g,'*').replace(/÷/g,'/'),m=/^([+-]?\d*\.?\d+)(px|mm|cm|in|pt)?(?:([-+*\/])(\d*\.?\d+)(px|mm|cm|in|pt)?)?$/.exec(A);if(!m)return NaN;
  const a=+m[1]*unitK(m[2]||u);if(!m[3])return a;const n=+m[4];if(m[3]==='*')return a*n;if(m[3]==='/')return n?a/n:NaN;return a+(m[3]==='-'?-1:1)*n*unitK(m[5]||u);}
/* 數字欄打到字母或 + * / 時先變成文字欄，離開再變回來 */
function unitTyping(i){i.addEventListener('focus',()=>{i._dig=false;});i.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&rabyKey(e)==='a')i._dig=false;else if(/^\d$/.test(e.key))setTimeout(()=>i._dig=true);/* 剛選到整欄就打負號＝負數；打過數字之後的負號＝減 */if(i.type==='number'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(/^[a-z"*\/+]$/i.test(e.key)||e.key==='-'&&i._dig)&&e.key!=='e'){i.type='text';try{i.setSelectionRange(i.value.length,i.value.length);}catch(_){}}else if(e.key==='Enter'&&i.type==='text'){e.preventDefault();i.blur();}});
  i.addEventListener('blur',()=>{if(i.type==='text'){i.type='number';refreshProps();}});}
function setUnit(u){if(!UNITS.some(x=>x[0]===u))throw new Error('單位要是 px、mm、cm、in、pt');S.doc={...S.doc,unit:u};S._lbl='單位';commit();render();buildProps();return u;}
/* v540 文字工具打出來的字預設黑色（不跟著形狀的填色）；選文字工具、沒選東西時改填色＝改之後打的字的顏色 */
function textInk(o){o.fill={...o.fill,t:'solid',c:S.style.text||'#111111'};}
function docPpi(){return +S.doc.ppi||96;}
function boardPpi(b){if(!b||!b.id)return docPpi();const r=(S.doc.boards||[]).find(x=>x.id===b.id);return +(r&&r.ppi)||docPpi();}
function setPpi(b,v){if(!b||!b.id){S.doc.ppi=v;return;}const r=S.doc.boards.find(x=>x.id===b.id);if(r)r.ppi=v;}
function viewBoxDoc(){const r=$('#stage').getBoundingClientRect(),a=toDoc({clientX:r.left,clientY:r.top}),b=toDoc({clientX:r.right,clientY:r.bottom});return{x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y};}
function pasteClip(){if(!clip.length)return toast('先複製（Ctrl+C）東西');const bx=aabb(clip),cx=bx.x+bx.w/2,cy=bx.y+bx.h/2,v=viewBoxDoc(),cb=curBoard();
  const inView=cx>v.x&&cx<v.x+v.w&&cy>v.y&&cy<v.y+v.h,inBoard=cx>=cb.x&&cx<=cb.x+cb.w&&cy>=cb.y&&cy<=cb.y+cb.h;
  let dx=20,dy=20;if(!inView||!inBoard){const tx=inBoard||!(v.x+v.w/2>cb.x&&v.x+v.w/2<cb.x+cb.w)?v.x+v.w/2:cb.x+cb.w/2,ty=inBoard||!(v.y+v.h/2>cb.y&&v.y+v.h/2<cb.y+cb.h)?v.y+v.h/2:cb.y+cb.h/2;dx=Math.round(tx-cx);dy=Math.round(ty-cy);}
  const ids=[],nn=[];clip.forEach(src=>{const n=clone(src);n.id=uid++;translate(n,clone(src),dx,dy);S.objs.push(n);ids.push(n.id);nn.push(n);});fixClips(clip,nn);regroup(S.objs.filter(o=>ids.includes(o.id)));
  clip=nn.map(c=>{const n=clone(c);translate(n,c,20,20);return n;});S.sel=ids;S.noWelcome=true;showWelcome();commit();}
const BOARD_SIZES=[['IG 貼文',1080,1080],['IG／FB 限動',1080,1920],['IG 直式貼文',1080,1350],['FB 廣告',1200,628],['YouTube 縮圖',1280,720],['官網橫幅',1920,800],['名片（9×5.5 公分）',1063,650,300],['A4 直式',2480,3508,300]];
async function addBoardUI(){const c=curBoard();const v=await rabyChoose('新增畫板',[['same',`跟目前一樣大（${unitShow(c.w)}×${unitShow(c.h)} ${unitOf()}）`,'放在最右邊'],...BOARD_SIZES.map(([n,w,h],i)=>[String(i),`${n} ${w}×${h}`,''])],{def:0});if(v==null)return;
  const sz=v==='same'?null:BOARD_SIZES[+v];const b=addBoard(sz?{w:sz[1],h:sz[2],name:sz[0]}:{});b.ppi=sz?(sz[3]||96):boardPpi(c);commit();fit();toast(`已新增「${b.name}」${b.w}×${b.h}。複製東西後到這裡按 Ctrl+V，會貼在畫面中間`);}
reg('artboard.preset','用常用尺寸新增畫板','size（IG 貼文、IG／FB 限動、IG 直式貼文、FB 廣告、YouTube 縮圖、官網橫幅、名片、A4 直式）, name',a=>{const sz=BOARD_SIZES.find(q=>q[0].startsWith(String(a.size||'')));if(!sz)throw new Error('沒有這個尺寸，可用：'+BOARD_SIZES.map(q=>q[0]).join('、'));const b=addBoard({w:sz[1],h:sz[2],name:a.name||sz[0]});b.ppi=sz[3]||96;fit();return b.id;});
reg('edit.paste','貼上（看得到的地方；換了畫板會貼在畫面中間）','',()=>{pasteClip();});
reg('doc.unit','尺寸用什麼單位顯示','unit（px mm cm in pt）',a=>({nocommit:true,result:setUnit(a.unit)}));
reg('doc.ppi','設定畫板的印刷解析度（每英寸幾個單位，決定 PDF 印出來的實際大小）','ppi（96 螢幕、300 印刷）, board（畫板 id，不給＝目前畫板）',a=>{const v=+a.ppi;if(!(v>=10&&v<=2400))throw new Error('ppi 要在 10 到 2400 之間');const b=a.board!=null?boardsAll().find(x=>x.id===+a.board):curBoard();if(!b)throw new Error('找不到畫板');setPpi(b,v);});

// v62 對齊指令：how（l/c/r/t/m/b 或 left…）、to（'board'＝整組對齊目前畫板，不給＝跟 Illustrator 一樣：一個物件／一個群組對齊畫板，多個互相對齊）
reg('objects.align','對齊選取的物件（群組整組一起動）','how（left、center、right、top、middle、bottom）, to（board＝整組對齊畫板）, objects（id 陣列，不給＝目前選取）',a=>{if(a.objects)setSel(a.objects);const M={left:'l',center:'c',right:'r',top:'t',middle:'m',bottom:'b'};const m=M[a.how]||a.how;if(!'lcrtmb'.includes(m)||!m)throw new Error('how 要是 left、center、right、top、middle、bottom');alignSel(m,a.to);return{ok:true};});

/* v64：物件面板的縮圖等捲到看得到才做（4000 個物件時，每次選取都重做全部縮圖要 0.5 秒） */
var thumbIO=null;
function lazyThumb(o,tp){if(o.isMask||o.type==='text')return tp;if(!('IntersectionObserver' in window))return objThumb(o)||tp;
  if(!thumbIO)thumbIO=new IntersectionObserver(es=>{for(const en of es){if(!en.isIntersecting)continue;const ph=en.target;thumbIO.unobserve(ph);const ob=byId(+ph.dataset.oid);const t=ob&&objThumb(ob);if(t&&ph.isConnected)ph.replaceWith(t);}},{root:null,rootMargin:'200px'});
  const ph=tp;ph.dataset.oid=o.id;thumbIO.observe(ph);return ph;}

/* v64：只換選取時，物件面板不整個重建（4000 個物件重建一次要 0.3 秒），只改「選取中」的標示 */
{const _bl=buildLayers;const sigOf=()=>{const a=[S.curL,S.objs.length,[...(S.lcol||[])].join(),[...(S.gcol||[])].join(),[...(S.gopen||[])].join(),JSON.stringify(S.doc.layers)];for(const o of S.objs)a.push(o.id+'|'+o.L+'|'+(o.g||'')+'|'+o.name+'|'+(o.visible?1:0)+(o.locked?1:0)+(o.isMask?1:0)+(o.tp||'')+o.type+(o.type==='text'?String(o.text).slice(0,40):'')+(o.le?JSON.stringify(o.le):'')+'|'+(o.fill?o.fill.t+o.fill.c:'')+'|'+(o.stroke?(o.stroke.on?1:0)+o.stroke.c+o.stroke.w:'')+'|'+(o.type==='rect'?o.w+'x'+o.h:o.type==='ellipse'?o.rx+'x'+o.ry:o.subs?o.subs.reduce((n,q)=>n+q.nodes.length,0):''));return a.join(';');};/* v343：顏色、大小改了也要重做縮圖 */
  buildLayers=function(){const box=$('#layers');let sig='';try{sig=sigOf();}catch(e){}if(sig&&box&&box.__sig===sig&&box.childElementCount){const sel=new Set(S.sel);
      for(const r of box.querySelectorAll('.layer.sub')){let on;if(r.dataset.oid)on=sel.has(+r.dataset.oid);else if(r.dataset.mem!=null){const m=r.dataset.mem.split(',');on=m.length&&m.every(i=>sel.has(+i));}else continue;r.classList.toggle('on',!!on);}
      $('#lcount').textContent=S.objs.length+' 個';return;}
    _bl.apply(this,arguments);if(box)box.__sig=sig;};}
/* v73：Illustrator 日常快捷鍵補齊：Ctrl+J 連接路徑、Shift+X 物件填色線條互換、Ctrl+Shift+S 存檔、Ctrl+Alt+Shift+S 匯出 */
(function(){
  const rev=s=>({closed:s.closed,nodes:s.nodes.slice().reverse().map(n=>({...n,ix:n.ox,iy:n.oy,ox:n.ix,oy:n.iy}))});
  const d2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function joinSel(){const list=selObjs().filter(o=>o.type==='path'&&!Lk(o));const opens=[];list.forEach(o=>o.subs.forEach((s,i)=>{if(!s.closed&&s.nodes.length)opens.push({o,i});}));
    if(!opens.length)throw new Error('請選開放的路徑（兩端沒接起來的線）');
    if(opens.length===1){const {o,i}=opens[0],s=o.subs[i];const a=s.nodes[0],z=s.nodes[s.nodes.length-1];
      if(s.nodes.length>2&&d2(a,z)<1){a.ix=z.ix;a.iy=z.iy;s.nodes.pop();}s.closed=true;return '已把路徑封閉';}
    if(opens.length>2)throw new Error('一次連接兩條開放路徑（現在選了 '+opens.length+' 條）');
    const [A,B]=opens,sa=A.o.subs[A.i],sb=B.o.subs[B.i];
    /* 找最近的兩個端點：A 的尾接 B 的頭 */
    const cand=[[sa,sb],[sa,rev(sb)],[rev(sa),sb],[rev(sa),rev(sb)]].map(([p,q])=>({p,q,d:d2(p.nodes[p.nodes.length-1],q.nodes[0])})).sort((x,y)=>x.d-y.d)[0];
    let nodes=cand.p.nodes.map(n=>({...n}));const q=cand.q.nodes.map(n=>({...n}));
    if(cand.d<1){const last=nodes[nodes.length-1];last.ox=q[0].ox;last.oy=q[0].oy;nodes=nodes.concat(q.slice(1));}else nodes=nodes.concat(q);
    const merged={closed:false,nodes};
    if(A.o===B.o){A.o.subs=A.o.subs.filter((s,k)=>k!==A.i&&k!==B.i).concat([merged]);}
    else{A.o.subs=A.o.subs.map((s,k)=>k===A.i?merged:s);B.o.subs.splice(B.i,1);if(!B.o.subs.length)S.objs=S.objs.filter(o=>o!==B.o);}
    S.sel=[A.o.id];return '已把兩條路徑連接成一條'+(cand.d<1?'':'（中間補一段直線）');}
  function swapFS(){const l=selObjs().filter(o=>o.type!=='image'&&o.type!=='text');if(!l.length)throw new Error('請先選形狀或路徑');
    l.forEach(o=>{const hasF=o.fill&&o.fill.t!=='none',hasS=o.stroke&&o.stroke.on,fc=o.fill.c,sc=o.stroke.c;o.fill={...o.fill,t:hasS?'solid':'none',c:sc};o.stroke={...o.stroke,on:hasF,c:fc,w:o.stroke.w||2};});}
  reg('path.join','連接路徑：選一條開放路徑＝封閉；選兩條＝最近的兩端接起來','',()=>joinSel());
  reg('object.swapFillStroke','填色和線條顏色互換','',()=>swapFS());
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable)return;if(document.querySelector('dialog[open]'))return;
    const k=rabyKey(e),mod=e.ctrlKey||e.metaKey,stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(mod&&!e.shiftKey&&!e.altKey&&k==='j'){stop();try{const m=joinSel();commit();render();buildProps();toast(m);}catch(er){toast(er.message);}return;}
    if(!mod&&!e.altKey&&e.shiftKey&&k==='x'&&S.sel.length){stop();try{swapFS();commit();render();buildProps();toast('已互換填色和線條');}catch(er){toast(er.message);}return;}
    if(mod&&e.shiftKey&&e.altKey&&k==='s'){stop();const b=document.querySelector('#bExport,#bExp,#bPng');if(b)b.click();return;}
    if(mod&&e.shiftKey&&!e.altKey&&k==='s'){stop();const b=document.querySelector('#bSave');if(b)b.click();return;}},true);
  if(window.RABY_KEYS)RABY_KEYS.push(['Ctrl+J','連接路徑（一條＝封閉、兩條＝接起來）'],['Shift+X','選取的物件填色、線條顏色互換']);
})();
/* v77：重新上色（換整組顏色）：把選取物件（沒選＝全部）用到的顏色列出來，每個顏色可以換成別的，
   也可以整組轉色相、調濃淡明暗。品牌改色、做同一張圖的多種配色時用。 */
function colorRefs(objs){const out=[];const n6=h=>{if(typeof h!=='string')return null;h=h.trim().toLowerCase();if(/^#[0-9a-f]{3}$/.test(h))h='#'+h[1]+h[1]+h[2]+h[2]+h[3]+h[3];return /^#[0-9a-f]{6}$/.test(h)?h:null;};
  const push=(hex,set)=>{const h=n6(hex);if(h)out.push({hex:h,set});};
  for(const o of objs){if(o.rich)aiRich.colors(o).forEach(q=>push(q[0],q[1]));const f=o.fill;if(typeof f==='string')push(f,v=>o.fill=v);else if(f&&typeof f==='object'&&f.t!=='none'){if(f.c)push(f.c,o.rich?v=>{f.c=v;aiRich.rebase(o);}:v=>f.c=v);if(f.t!=='solid'){if(f.c2)push(f.c2,v=>f.c2=v);(f.st||[]).forEach(st=>push(st[1],v=>st[1]=v));}}
    const st=o.stroke;if(typeof st==='string')push(st,v=>o.stroke=v);else if(st&&typeof st==='object'&&st.on!==false&&(st.w||0)>0){if(st.c)push(st.c,v=>st.c=v);if(st.c2&&st.t&&st.t!=='solid')push(st.c2,v=>st.c2=v);}
    if(o.type==='text'&&typeof o.color==='string')push(o.color,v=>o.color=v);
    (o.ap||[]).forEach(a=>push(a.c,v=>a.c=v));if(o.sh&&o.sh.on)push(o.sh.color,v=>o.sh.color=v);}
  return out;}
function rcHsl(hex){const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;}return[h,s,l];}
function rcHex(h,s,l){h=((h%360)+360)%360;const f=n=>{const k=(n+h/30)%12,a=s*Math.min(l,1-l);return l-a*Math.max(-1,Math.min(k-3,9-k,1));};return'#'+[f(0),f(8),f(4)].map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join('');}
function rcAdjust(hex,p){if(!p.h&&!p.s&&!p.l)return hex;let[h,s,l]=rcHsl(hex);h+=p.h||0;if(p.s)s=p.s>0?s+(1-s)*p.s/100:s*(1+p.s/100);if(p.l)l=p.l>0?l+(1-l)*p.l/100:l*(1+p.l/100);return rcHex(h,Math.max(0,Math.min(1,s)),Math.max(0,Math.min(1,l)));}
function recolorApply(objs,p){const refs=colorRefs(objs),map=p.map||{};let n=0;refs.forEach(r=>{const to=rcAdjust((map[r.hex]||r.hex).toLowerCase(),p);if(to!==r.hex){r.set(to);n++;}});return n;}
function recolorTargets(){const s=selObjs();return(s.length?s:S.objs).filter(o=>o&&!o.isMask);}
reg('color.recolor','重新上色：把用到的顏色換掉，或整組轉色相、調濃淡明暗（沒選物件＝整張）','map（{舊色:新色}，例如 {"#ff0000":"#0066ff"}）, hue（色相轉幾度 -180~180）, sat（濃淡 -100~100）, light（明暗 -100~100）, list（true＝只列出用到的顏色）',a=>{const t=recolorTargets();
  if(a.list){const m=new Map();colorRefs(t).forEach(r=>m.set(r.hex,(m.get(r.hex)||0)+1));return[...m].sort((x,y)=>y[1]-x[1]).map(([hex,n])=>({hex,n}));}
  const map={};Object.entries(a.map||{}).forEach(([k,v])=>{map[String(k).toLowerCase()]=String(v).toLowerCase();});const n=recolorApply(t,{map,h:+a.hue||0,s:+a.sat||0,l:+a.light||0});S._lbl='重新上色';return n;});
function recolorUI(){const t=recolorTargets();const refs=colorRefs(t);if(!refs.length)return toast('選取的物件沒有可以換的顏色');
  const orig=new Map(t.map(o=>[o.id,clone(o)])),back=()=>{t.forEach(o=>{const c=orig.get(o.id);for(const k of Object.keys(o))delete o[k];Object.assign(o,clone(c));});};
  const cnt=new Map();refs.forEach(r=>cnt.set(r.hex,(cnt.get(r.hex)||0)+1));const cols=[...cnt].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);const map={},P={h:0,s:0,l:0};
  document.querySelector('.rcPan')?.remove();const pan=document.createElement('div');pan.className='rcPan';
  pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:280px;max-height:calc(100vh - 120px);overflow:auto;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
  pan.innerHTML=`<b style="display:block;margin-bottom:4px">重新上色（${S.sel.length?'選取的物件':'整張'}）</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:8px">用到 ${cols.length} 個顏色。點右邊的色塊換成新顏色，下面的滑桿整組一起調。</div><div class="rcList"></div>`;
  const list=pan.querySelector('.rcList');
  const chips=[];const preview=()=>{back();recolorApply(t,{map,...P});render();chips.forEach(([hx,c])=>{const f=rcAdjust((map[hx]||hx).toLowerCase(),P);c.style.background=f;c.title='結果 '+f.toUpperCase();});};
  cols.slice(0,40).forEach(hex=>{const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;margin:4px 0';
    const a=document.createElement('span');a.style.cssText=`width:28px;height:20px;border-radius:6px;background:${hex};border:1px solid #fff3;flex:none`;a.title=hex.toUpperCase()+'（用了 '+cnt.get(hex)+' 處）';
    const ar=document.createElement('span');ar.textContent='→';ar.style.color='var(--mut,#999)';
    const inp=document.createElement('input');inp.type='color';inp.value=hex;inp.style.cssText='width:40px;height:24px;border:none;background:none;padding:0';inp.oninput=()=>{map[hex]=inp.value.toLowerCase();preview();};
    const lab=document.createElement('span');lab.textContent=hex.toUpperCase()+' ×'+cnt.get(hex);lab.style.cssText='font-size:11px;color:var(--mut,#999);flex:1';
    const rs=document.createElement('button');rs.textContent='↺';rs.title='這個顏色還原';rs.style.cssText='padding:2px 6px';rs.onclick=()=>{delete map[hex];inp.value=hex;preview();};
    const res=document.createElement('span');res.style.cssText=`width:14px;height:14px;border-radius:50%;background:${hex};border:1px solid #fff4;flex:none`;res.title='結果';chips.push([hex,res]);row.append(a,ar,inp,res,lab,rs);list.append(row);});
  if(cols.length>40)list.append(Object.assign(document.createElement('div'),{textContent:'（還有 '+(cols.length-40)+' 個顏色只能用下面的滑桿一起調）',style:'font-size:11px;color:var(--mut,#999)'}));
  const sl=(name,k,mn,mx)=>{const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;margin:6px 0';const l=document.createElement('span');l.textContent=name;l.style.width='48px';const r=document.createElement('input');r.type='range';r.min=mn;r.max=mx;r.value=0;r.style.flex='1';const v=document.createElement('span');v.textContent='0';v.style.cssText='width:34px;text-align:right';let raf=0;r.oninput=()=>{P[k]=+r.value;v.textContent=r.value;if(!raf)raf=requestAnimationFrame(()=>{raf=0;preview();});};row.append(l,r,v);return row;};
  pan.append(document.createElement('hr'),sl('色相','h',-180,180),sl('濃淡','s',-100,100),sl('明暗','l',-100,100));
  const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:10px';const ok=document.createElement('button');ok.textContent='套用';ok.className='pri';const no=document.createElement('button');no.textContent='取消';
  no.onclick=()=>{back();render();pan.remove();};ok.onclick=()=>{S._lbl='重新上色';commit();pan.remove();toast('已重新上色，Ctrl+Z 可以還原');};bt.append(no,ok);pan.append(bt);document.body.append(pan);}
/* v82：彎曲（封套扭曲）：把選取的形狀、文字（先自動轉外框）整組彎成圓弧、拱形、膨脹、旗幟、波浪、上升。
   做法：每段曲線先切成 3 小段（錨點變多才彎得順），再把每個錨點和把手照彎曲公式搬過去，結果還是可以編輯的路徑。 */
var AWARP=[['arc','圓弧'],['arch','拱形'],['bulge','膨脹'],['flag','旗幟'],['wave','波浪'],['rise','上升']];
function warpSplit(sub,parts){const N=sub.nodes.map(n=>({...n})),n=N.length,segs=sub.closed?n:n-1,out=[];
  const L=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const pieces=(c)=>{const r=[];let cur=c;for(let k=0;k<parts;k++){const t=1/(parts-k);if(k===parts-1){r.push(cur);break;}const[p0,p1,p2,p3]=cur,q0=L(p0,p1,t),q1=L(p1,p2,t),q2=L(p2,p3,t),r0=L(q0,q1,t),r1=L(q1,q2,t),sp=L(r0,r1,t);r.push([p0,q0,r0,sp]);cur=[sp,r1,q2,p3];}return r;};
  const mids=[];for(let i=0;i<segs;i++){const a=N[i],b=N[(i+1)%n];if(a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y){a.ox=a.x+(b.x-a.x)/3;a.oy=a.y+(b.y-a.y)/3;b.ix=b.x+(a.x-b.x)/3;b.iy=b.y+(a.y-b.y)/3;}const pc=pieces([[a.x,a.y],[a.ox,a.oy],[b.ix,b.iy],[b.x,b.y]]);
    a.ox=pc[0][1][0];a.oy=pc[0][1][1];const m=[];for(let k=0;k<pc.length-1;k++){const e=pc[k][3];m.push({x:e[0],y:e[1],ix:pc[k][2][0],iy:pc[k][2][1],ox:pc[k+1][1][0],oy:pc[k+1][1][1]});}
    const last=pc[pc.length-1];b.ix=last[2][0];b.iy=last[2][1];mids.push(m);}
  for(let i=0;i<n;i++){out.push(N[i]);if(mids[i])out.push(...mids[i]);}return{closed:sub.closed,nodes:out};}
function warpFn(kind,B,bx){const{x:x0,y:y0,w,h}=bx,mid=y0+h/2;if(kind==='arc'){const T=Math.max(.02,Math.abs(B))*Math.PI*.95,R=w/T,sg=B<0?-1:1,cx=x0+w/2,cy=mid+sg*R;
    return(x,y)=>{const th=((x-x0)/w-.5)*T,r=R+sg*(mid-y);return[cx+r*Math.sin(th),cy-sg*r*Math.cos(th)];};}
  return(x,y)=>{const u=(x-x0)/w;let dy=0;if(kind==='arch')dy=-B*h*.45*Math.sin(Math.PI*u);else if(kind==='flag')dy=-B*h*.45*Math.sin(2*Math.PI*u);else if(kind==='wave')dy=-B*h*.45*Math.sin(2*Math.PI*u)*(.6+.4*Math.cos(Math.PI*u));else if(kind==='rise')dy=-B*h*.6*(u-.5)*2;
    else if(kind==='bulge'){const k=Math.max(.05,1+B*Math.sin(Math.PI*u));return[x,mid+(y-mid)*k];}return[x,y+dy];};}
function warpPrep(o){let p=o.type==='text'?null:toPath(clone(o));if(!p)return null;p.id=o.id;if(p.type!=='path'||!p.subs)return null;
  if(p.rot){const b=boxOf(o),a=rad(p.rot);mapSubs(p,p,(px,py)=>rotP(px,py,b.cx,b.cy,a));p.rot=0;}return p;}
function warpApply(objs,kind,bend){const B=Math.max(-100,Math.min(100,+bend||0))/100;const ps=objs.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length)throw new Error('選取的東西不能彎（圖片不行，文字會先轉外框）');
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>p.subs.forEach(s=>s.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x);y1=Math.max(y1,n.y);})));
  const bx={x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)},f=warpFn(kind,B,bx);
  return ps.map(p=>{const n={...p,subs:p.subs.map(s=>warpSplit(s,s.nodes.length>40?2:4))};mapSubs(n,n,f);return n;});}
function warpTargets(){const l=selObjs().filter(o=>!o.isMask&&['rect','ellipse','path','text'].includes(o.type));return l;}
function warpCommit(kind,bend){let t=warpTargets();if(!t.length)throw new Error('先選形狀或文字');
  t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);const res=warpApply(t,kind,bend);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});S._lbl='彎曲';commit();return res.length;}
reg('object.warp','彎曲（封套）：把選取的形狀、文字整組彎成圓弧、拱形…（文字會先轉外框）','style（'+AWARP.map(x=>x[0]).join('、')+'）, bend（-100～100）',a=>{const st=a.style||'arc';if(!AWARP.some(x=>x[0]===st))throw new Error('沒有這種彎曲');return warpCommit(st,a.bend!=null?+a.bend:50);});
function warpUI(){let t=warpTargets();if(!t.length)return toast('先選形狀或文字');
  const hasText=t.some(o=>o.type==='text');const before=S.objs.slice(),selB=[...S.sel];
  if(hasText){t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);}
  const orig=t.map(o=>clone(o));const P={k:'arc',b:50};
  const show=()=>{const res=warpApply(orig,P.k,P.b);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});render();};
  document.querySelector('.wpPan')?.remove();const pan=document.createElement('div');pan.className='wpPan';
  pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:260px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
  pan.innerHTML='<b style="display:block;margin-bottom:6px">彎曲（封套）</b>'+(hasText?'<div style="font-size:11px;color:var(--mut,#999);margin-bottom:6px">文字已先轉成外框（取消會還原成文字）</div>':'')+'<div class="wpK" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px"></div>';
  const kb=pan.querySelector('.wpK');AWARP.forEach(([k,n])=>{const b=document.createElement('button');b.textContent=n;b.dataset.k=k;b.onclick=()=>{P.k=k;kb.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));show();};if(k===P.k)b.classList.add('on');kb.append(b);});
  const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px';const lb=document.createElement('span');lb.textContent='彎曲';const r=document.createElement('input');r.type='range';r.min=-100;r.max=100;r.value=P.b;r.style.flex='1';const v=document.createElement('span');v.textContent=P.b;v.style.width='32px';
  let raf=0;r.oninput=()=>{P.b=+r.value;v.textContent=r.value;if(!raf)raf=requestAnimationFrame(()=>{raf=0;show();});};row.append(lb,r,v);pan.append(row);
  const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:10px';const ok=document.createElement('button');ok.textContent='套用';ok.className='pri';const no=document.createElement('button');no.textContent='取消';
  no.onclick=()=>{S.objs=before;S.sel=selB;render();pan.remove();};ok.onclick=()=>{S._lbl='彎曲';commit();pan.remove();toast('已彎曲，錨點可以再用直接選取工具調');};bt.append(no,ok);pan.append(bt);document.body.append(pan);show();}
/* v82：旋轉、鏡射、縮放工具（R／O／S，學 Illustrator 的做法）：
   點一下＝設定基準點（藍色十字），在別處拖曳＝繞基準點旋轉／鏡射／縮放；沒設基準點就用選取範圍中心。
   Alt 點＝在那一點設基準點並打開數字視窗（角度、百分比、軸向），可勾「複製」。Shift＝旋轉 45°、縮放鎖比例、鏡射鎖水平垂直。 */
(function(){
  const TT={rotT:['旋轉','R','<path d="M15.5 8.5A6 6 0 1 0 14 14"/><path d="M15.8 4.5v4h-4"/>'],refT:['鏡射','O','<path d="M10 3v14" stroke-dasharray="2 2"/><path d="M8 6 3.5 14H8zM12 6l4.5 8H12z"/>'],sclT:['縮放','S','<rect x="3.5" y="9" width="7.5" height="7.5"/><path d="M9 3.5h7.5V11"/><path d="M16.5 3.5 11 9"/>']};
  const tb=$('#tools');let after=tb&&(tb.querySelector('button[data-t="width"]')||tb.lastElementChild);
  if(tb)for(const[t,[n,k,ic]]of Object.entries(TT)){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>'+n+'</span>';b.dataset.t=t;b.title=n+' ('+k+')';b.setAttribute('aria-label',n+' ('+k+')');b.append(el('i','kb',k));b.onclick=()=>setTool(t);after?after.after(b):tb.append(b);after=b;}
  const KEY={r:'rotT',o:'refT',s:'sclT'};
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const k=(e.key||'').toLowerCase();if(k==='s'){const l=selObjs();if(l.length===1&&l[0].type==='image'||window.aiPhoto&&aiPhoto.on||/^ph/.test(S.tool))return;}/* v435：選到照片時 S＝仿製印章（跟 PS 一樣） */if(KEY[k]){e.preventDefault();e.stopImmediatePropagation();setTool(KEY[k]);}},true);
  let pivot=null;const mk=document.createElement('div');mk.style.cssText='position:fixed;width:17px;height:17px;margin:-8px 0 0 -8px;pointer-events:none;z-index:40;display:none';
  mk.innerHTML='<svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="#2f7bff" stroke-width="1.5"><circle cx="8.5" cy="8.5" r="3.5" fill="#fff"/><path d="M8.5 0v5M8.5 12v5M0 8.5h5M12 8.5h5"/></svg>';document.body.append(mk);
  const isT=()=>!!TT[S.tool];
  const tgt=()=>selObjs().filter(o=>!Lk(o)&&o.type!=='artboard');
  const center=()=>{const l=tgt();if(!l.length)return null;const b=aabb(l);return{x:b.x+b.w/2,y:b.y+b.h/2};};
  const piv=()=>pivot||center();
  function place(){const p=isT()&&tgt().length?piv():null;if(!p){mk.style.display='none';return;}const r=svg.getBoundingClientRect();mk.style.display='block';mk.style.left=(r.left+S.panX+p.x*S.zoom)+'px';mk.style.top=(r.top+S.panY+p.y*S.zoom)+'px';}
  const _r=render;render=function(...a){const v=_r.apply(this,a);try{place();}catch(_){}return v;};
  const _st=setTool;setTool=function(t){const was=S.tool;const v=_st.apply(this,arguments);if(t!==was)pivot=null;place();if(TT[t])toast(TT[t][0]+'工具：點一下設定基準點，拖曳'+TT[t][0]+'；Alt 點＝輸入數字');return v;};
  /* 鏡射：把物件依通過 p、角度 ang（度，0＝水平軸，90＝垂直軸）的直線鏡射 */
  function reflectObj(o,p,ang){const a=rad(ang),c=Math.cos(2*a),s=Math.sin(2*a),f=(x,y)=>{const dx=x-p.x,dy=y-p.y;return[p.x+dx*c+dy*s,p.y+dx*s-dy*c];};
    if(o.type==='text'||o.type==='image'){const b=boxOf(o),[nx,ny]=f(b.cx,b.cy),src=clone(o);if(o.type==='text'){o.x=src.x+nx-b.cx;o.y=src.y+ny-b.cy;}else{o.x=src.x+nx-b.cx;o.y=src.y+ny-b.cy;}return o;}
    const n=(o.type==='rect'||o.type==='ellipse')?toPath(clone(o)):o;if(n.type!=='path'||!n.subs)return o;n.id=o.id;
    if(n.rot){const b=boxOf(o);mapSubs(n,n,(x,y)=>rotP(x,y,b.cx,b.cy,rad(n.rot)));n.rot=0;}mapSubs(n,n,f);return n;}
  function apply(kind,v,copy,p,dry){let l=tgt();if(!l.length)throw new Error('先選要'+TT[kind][0]+'的東西');p=p||piv();
    if(copy){const cp=l.map(o=>{const c=clone(o);c.id=uid++;return c;});const top=Math.max(...l.map(o=>S.objs.indexOf(o)));S.objs.splice(top+1,0,...cp);if(typeof fixClips==='function')try{fixClips(l,cp);}catch(_){}regroup(cp);l=cp;}
    let skipped=0;
    for(const o of l){const src=clone(o),b0=boxOf(src);if(kind==='sclT')scaleLook(o,src,Math.sqrt(Math.abs(v.sx*(v.sy==null?v.sx:v.sy)))/100);
      if(kind==='rotT')rotateAbout(o,src,b0,p.x,p.y,v.deg);
      else if(kind==='sclT'){const sx=v.sx/100,sy=(v.sy==null?v.sx:v.sy)/100;if(Math.abs(sx-sy)<1e-9)scaleAbout(o,src,b0,p.x,p.y,sx);else{if(o.type==='text'||(o.rot&&o.type!=='path')){skipped++;scaleAbout(o,src,b0,p.x,p.y,Math.sqrt(Math.abs(sx*sy)));continue;}const nb={cx:p.x+(b0.cx-p.x)*sx,cy:p.y+(b0.cy-p.y)*sy,w:Math.abs(b0.w*sx),h:Math.abs(b0.h*sy)};setBox(o,src,b0,nb);}}
      else{const n=reflectObj(o,p,v.ang);if(n!==o){const i=S.objs.indexOf(o);if(i>=0)S.objs[i]=n;}if(o.type==='text'||o.type==='image')skipped++;}}
    S.sel=l.map(o=>o.id);if(dry)return l.length;S.lastTf={k:kind,v,copy:!!copy,p};S._lbl=(copy?'複製並':'')+TT[kind][0];commit();
    if(skipped&&!dry)toast(kind==='refT'?'文字和圖片只會移到鏡射後的位置，不會翻面':'文字只能等比例縮放');return l.length;}
  /* 數字視窗：自己做一個小視窗（數字＋確定／複製） */
  function numBox(kind,p){if(!tgt().length)return toast('先選要'+TT[kind][0]+'的東西');pivot=p;document.querySelector('.tfDlg .no')?.click();place();const d=document.createElement('div');d.className='tfDlg';
    const sr=$('#stage').getBoundingClientRect();d.style.cssText='position:fixed;left:'+Math.max(8,sr.right-296)+'px;top:'+(sr.top+16)+'px;z-index:70;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:14px;font-size:13px;width:280px';
    const row=(lb,val)=>`<label style="display:flex;align-items:center;gap:8px;margin:6px 0"><span style="width:90px">${lb}</span><input type="number" value="${val}" style="flex:1"></label>`;
    let html='<b>'+TT[kind][0]+'</b>';
    if(kind==='rotT')html+=row('角度（度）',45)+'<div style="font-size:11px;color:var(--mut,#999)">正數＝逆時針（跟 Illustrator 一樣）</div>';
    else if(kind==='sclT')html+=row('寬（%）',100)+row('高（%）',100)+'<label style="display:flex;gap:6px;margin:4px 0"><input type="checkbox" class="uni" checked>等比例</label>';
    else html+='<div class="ax" style="display:flex;gap:6px;margin:8px 0"><button data-a="90" class="on" style="flex:1">左右翻</button><button data-a="0" style="flex:1">上下翻</button></div>'+row('或角度（度）',90);
    html+='<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class="no">取消</button><button class="cp">複製一份</button><button class="ok pri">確定</button></div>';
    d.innerHTML=html;document.body.append(d);const ins=[...d.querySelectorAll('input[type=number]')];ins[0].focus();ins[0].select();
    if(kind==='sclT'){const u=d.querySelector('.uni');ins[0].oninput=()=>{if(u.checked)ins[1].value=ins[0].value;};}
    if(kind==='refT')d.querySelectorAll('.ax button').forEach(b=>b.onclick=()=>{ins[0].value=b.dataset.a;d.querySelectorAll('.ax button').forEach(x=>x.classList.toggle('on',x===b));});
    /* 改數字時畫面先變給你看，按取消就回去 */const S0=S.objs.slice(),C0=S.objs.map(clone),s0=[...S.sel],back=()=>{S.objs=S0.map((o,i)=>{Object.keys(o).forEach(k=>delete o[k]);return Object.assign(o,clone(C0[i]));});S.sel=[...s0];};
    const val=()=>kind==='rotT'?{deg:-(+ins[0].value||0)}:kind==='sclT'?{sx:+ins[0].value||100,sy:+ins[1].value||100}:{ang:+ins[0].value||0};
    const pre=()=>{back();try{apply(kind,val(),false,p,true);}catch(_){}render();},close=()=>{back();render();d.remove();};d.addEventListener('input',pre);d.addEventListener('click',e=>{if(e.target.dataset.a)pre();});pre();
    const go=copy=>{const v=val();close();try{apply(kind,v,copy,p);}catch(err){toast(err.message);}};
    d.querySelector('.ok').onclick=()=>go(false);d.querySelector('.cp').onclick=()=>go(true);d.querySelector('.no').onclick=close;
    d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();go(e.altKey);}else if(e.key==='Escape')close();});}
  svg.addEventListener('pointerdown',e=>{if(!isT()||e.button||spaceDown||e.ctrlKey||e.metaKey)return;e.preventDefault();e.stopImmediatePropagation();
    const kind=S.tool,p0=toDoc(e);if(!tgt().length){toast('先用選取工具（V）選東西，再用'+TT[kind][0]+'工具');return;}
    if(e.altKey){numBox(kind,p0);return;}
    const pv=piv(),sx0=e.clientX,sy0=e.clientY;let moved=false,last=null;const snap=tgt().map(clone),ids=snap.map(o=>o.id);
    const restore=()=>{S.objs=S.objs.map(o=>{const i=ids.indexOf(o.id);return i>=0?clone(snap[i]):o;});};
    const mv=ev=>{if(!moved&&Math.hypot(ev.clientX-sx0,ev.clientY-sy0)<4)return;moved=true;const q=toDoc(ev);restore();S.sel=ids.slice();const l=tgt();
      if(kind==='rotT'){let d=(Math.atan2(q.y-pv.y,q.x-pv.x)-Math.atan2(p0.y-pv.y,p0.x-pv.x))*180/Math.PI;if(ev.shiftKey)d=Math.round(d/45)*45;last={deg:d};for(const o of l){const src=clone(o);rotateAbout(o,src,boxOf(src),pv.x,pv.y,d);}}
      else if(kind==='sclT'){const dx0=p0.x-pv.x||1e-6,dy0=p0.y-pv.y||1e-6;let sx=(q.x-pv.x)/dx0,sy=(q.y-pv.y)/dy0;if(Math.abs(dx0)<3)sx=sy;if(Math.abs(dy0)<3)sy=sx;if(ev.shiftKey){const s=Math.abs(sx)>Math.abs(sy)?sx:sy;sx=sy=s;}
        for(const o of l){const src=clone(o),b0=boxOf(src);scaleLook(o,src,Math.sqrt(Math.abs(sx*sy)));last={sx:sx*100,sy:sy*100};if(Math.abs(sx-sy)<1e-6||o.type==='text')scaleAbout(o,src,b0,pv.x,pv.y,Math.abs(sx-sy)<1e-6?sx:Math.sqrt(Math.abs(sx*sy)));else setBox(o,src,b0,{cx:pv.x+(b0.cx-pv.x)*sx,cy:pv.y+(b0.cy-pv.y)*sy,w:Math.abs(b0.w*sx),h:Math.abs(b0.h*sy)});}}
      else{let a=Math.atan2(q.y-pv.y,q.x-pv.x)*180/Math.PI+90;if(ev.shiftKey)a=Math.round(a/45)*45;last={ang:a};for(const o of l){const n=reflectObj(o,pv,a);if(n!==o){const i=S.objs.indexOf(o);S.objs[i]=n;}}}
      render();};
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);
      if(!moved){pivot=p0;place();return;}
      if(ev.altKey){/* Alt 放開＝複製一份（原本的留著） */const done=tgt().map(clone);restore();const cp=done.map(o=>{o.id=uid++;return o;});const top=Math.max(...ids.map(id=>S.objs.findIndex(o=>o.id===id)));S.objs.splice(top+1,0,...cp);S.sel=cp.map(o=>o.id);}
      if(last)S.lastTf={k:kind,v:last,copy:!!ev.altKey,p:{x:pv.x,y:pv.y}};if(ev.altKey)regroup(selObjs());S._lbl=(ev.altKey?'複製並':'')+TT[kind][0];commit();};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  window.aiTf={apply};
  reg('object.rotate','旋轉選取的東西（可指定基準點、複製一份）','deg（度，正數＝逆時針）, x, y（基準點，不給＝選取中心）, copy',a=>apply('rotT',{deg:-(+a.deg||0)},!!a.copy,a.x!=null?{x:+a.x,y:+a.y}:center()));
  reg('object.scale','縮放選取的東西（可指定基準點）','percent 或 sx、sy（%）, x, y（基準點）, copy',a=>{const sx=+(a.sx??a.percent??100),sy=+(a.sy??a.percent??sx);return apply('sclT',{sx,sy},!!a.copy,a.x!=null?{x:+a.x,y:+a.y}:center());});
  reg('object.reflect','鏡射選取的東西','axis（v＝左右翻、h＝上下翻，或 angle 角度）, x, y（基準點）, copy',a=>apply('refT',{ang:a.angle!=null?+a.angle:(a.axis==='h'?0:90)},!!a.copy,a.x!=null?{x:+a.x,y:+a.y}:center()));
})();
/* v92：畫板工具（Shift+O，學 Illustrator 的做法）：每個畫板四角四邊有控制點，拖曳改大小（Shift 鎖比例）；在空白處拖一個框＝新增畫板；
   點畫板＝設成目前畫板；Delete＝刪掉目前畫板（第一個不能刪）；Esc 回選取工具。第一個畫板固定在 (0,0)，拉它的左邊／上邊時其他東西反方向移（moveBoard）。 */
(function(){
  const ic='<rect x="4" y="4" width="12" height="12" rx="1"/><path d="M4 1.5v2M16 1.5v2M4 16.5v2M16 16.5v2M1.5 4h2M1.5 16h2M16.5 4h2M16.5 16h2"/>';
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="sclT"]')||tb.lastElementChild);if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>畫板</span>';b.dataset.t='board';b.title='畫板 (Shift+O)';b.setAttribute('aria-label','畫板 (Shift+O)');b.append(el('i','kb','Shift+O'));b.onclick=()=>setTool('board');after?after.after(b):tb.append(b);}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='O'||e.key==='o')){e.preventDefault();e.stopImmediatePropagation();setTool('board');return;}
    if(S.tool!=='board')return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();setTool('select');return;}
    if((e.key==='Delete'||e.key==='Backspace')&&!e.ctrlKey){e.preventDefault();e.stopImmediatePropagation();const b=curBoard();if(!b.id)return toast('第一個畫板不能刪');try{runCmd('artboard.delete',{board:b.id});commit();drawBoards();toast('已刪掉「'+b.name+'」（上面的東西還在）');}catch(er){toast(er.message);}}},true);
  const POS=[['nw',0,0],['n',.5,0],['ne',1,0],['e',1,.5],['se',1,1],['s',.5,1],['sw',0,1],['w',0,.5]],CUR={nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize',n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize'};
  const _db=drawBoards;drawBoards=function(){_db.apply(this,arguments);let g=$('#xbh');if(!g){g=sv('g',{id:'xbh'});world.append(g);}else if(g.nextSibling)world.append(g);g.textContent='';if(S.tool!=='board')return;const u=1/S.zoom,cb=curBoard(),hs=8*u;
    for(const b of boardsAll()){g.append(sv('rect',{x:b.x,y:b.y,width:b.w,height:b.h,fill:'none',stroke:b.id===cb.id?'#ff9a3d':'#4da3ff','stroke-width':(b.id===cb.id?2:1)*u,'stroke-dasharray':b.id===cb.id?'':(4*u)+' '+(3*u),'pointer-events':'none'}));
      if(b.id!==cb.id)continue;for(const[p,fx,fy]of POS){const r=sv('rect',{x:b.x+b.w*fx-hs/2,y:b.y+b.h*fy-hs/2,width:hs,height:hs,fill:'#fff',stroke:'#ff9a3d','stroke-width':1.2*u,style:'cursor:'+CUR[p]});r.dataset.bh=b.id+':'+p;g.append(r);}
      const lab=sv('text',{x:b.x+b.w/2,y:b.y+b.h+16*u,'font-size':12*u,'text-anchor':'middle',fill:'#ff9a3d','font-family':'sans-serif','pointer-events':'none'});lab.textContent=unitShow(b.w)+' × '+unitShow(b.h)+' '+unitOf();g.append(lab);}};
  const _st=setTool;setTool=function(t){const was=S.tool;const v=_st.apply(this,arguments);if(t==='board'||was==='board'){drawBoards();}if(t==='board'&&was!=='board')toast('畫板工具：拖控制點改大小、在空白處拖一個框新增畫板、按住 Alt 拖畫板＝複製一份；Esc 回選取');return v;};
  function resizeBoard(id,p,dx,dy){const b=boardsAll().find(x=>x.id===id);if(!b)return;let x=b.x,y=b.y,w=b.w,h=b.h;
    if(p.includes('w')){const nd=Math.min(dx,w-16);x+=nd;w-=nd;}if(p.includes('e'))w=Math.max(16,w+dx);if(p.includes('n')){const nd=Math.min(dy,h-16);y+=nd;h-=nd;}if(p.includes('s'))h=Math.max(16,h+dy);
    if(id===0){const mx=x-b.x,my=y-b.y;if(mx||my)moveBoard(0,mx,my,false);S.doc.w=Math.round(w*100)/100;S.doc.h=Math.round(h*100)/100;return[mx,my];}
    else S.doc.boards=S.doc.boards.map(q=>q.id===id?{...q,x,y,w,h}:q);return[0,0];}
  let d=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='board'||e.button||spaceDown)return;const t=e.target,ds=t&&t.dataset||{};e.preventDefault();e.stopImmediatePropagation();try{svg.setPointerCapture(e.pointerId);}catch(er){}
    const p=toDoc(e);if(ds.bh){const[id,pos]=ds.bh.split(':');const b=boardsAll().find(x=>x.id===+id);d={k:'rs',id:+id,pos,last:p,start:p,b0:{...b},ratio:b.w/b.h};return;}
    if(ds.board!=null)return;/* 名字那條交給原本的拖曳（移動畫板） */
    const hitB=boardsAll().slice().reverse().find(b=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);
    if(hitB){S.curB=hitB.id;d={k:'mv',id:hitB.id,last:p,moved:false,art:true,dup:e.altKey};drawBoards();return;}
    d={k:'new',start:p,cur:p};},true);
  svg.addEventListener('pointermove',e=>{if(!d||S.tool!=='board')return;e.stopImmediatePropagation();const p=toDoc(e);
    if(d.k==='rs'){let dx=p.x-d.last.x,dy=p.y-d.last.y;if(e.shiftKey&&d.pos.length===2){/* 角落鎖比例：用總位移算 */const b=boardsAll().find(x=>x.id===d.id);const tw=d.b0.w+(d.pos.includes('e')?1:-1)*(p.x-d.start.x),th=tw/d.ratio;const want=d.b0.h-th;const cur=b.h;dy=(d.pos.includes('s')?1:-1)*(th-cur);}
      const sh=resizeBoard(d.id,d.pos,dx,dy);d.last={x:p.x-sh[0],y:p.y-sh[1]};d.start={x:d.start.x-sh[0],y:d.start.y-sh[1]};render();drawBoards();}
    else if(d.k==='mv'){const dx=p.x-d.last.x,dy=p.y-d.last.y;if(!d.moved&&Math.hypot(dx,dy)*S.zoom<3)return;d.moved=true;if(d.dup){/* Alt 拖＝連上面的東西複製一份 */d.dup=false;d.isDup=true;const b0=boardsAll().find(b=>b.id===d.id),r=aiBoardDup({board:d.id}),n=boardsAll().find(b=>b.id===r.board);d.id=r.board;d.ids=r.ids;d.mv=(x,y)=>{moveBoard(d.id,x,y,false);for(const i of d.ids){const o=byId(i);if(o)translate(o,clone(o),x,y);}};d.mv(b0.x-n.x,b0.y-n.y);}if(d.mv)d.mv(dx,dy);else moveBoard(d.id,dx,dy,d.art);d.last=d.id===0?{x:p.x-dx,y:p.y-dy}:p;render();drawBoards();}
    else{d.cur=p;let r=$('#bdNew');if(!r){r=sv('rect',{id:'bdNew',fill:'#4da3ff22',stroke:'#4da3ff','stroke-width':1/S.zoom,'pointer-events':'none'});($('#xbh')||$('#xb')).append(r);}const x=Math.min(d.start.x,p.x),y=Math.min(d.start.y,p.y);r.setAttribute('x',x);r.setAttribute('y',y);r.setAttribute('width',Math.abs(p.x-d.start.x));r.setAttribute('height',Math.abs(p.y-d.start.y));}},true);
  svg.addEventListener('pointerup',e=>{if(!d||S.tool!=='board')return;e.stopImmediatePropagation();const k=d;d=null;$('#bdNew')?.remove();
    if(k.k==='new'){const p=k.cur,w=Math.abs(p.x-k.start.x),h=Math.abs(p.y-k.start.y);if(w*S.zoom<8||h*S.zoom<8){drawBoards();return;}const b=addBoard({x:Math.round(Math.min(p.x,k.start.x)),y:Math.round(Math.min(p.y,k.start.y)),w:Math.round(w),h:Math.round(h)});S._lbl='新增畫板';commit();render();drawBoards();toast('已新增「'+b.name+'」'+Math.round(w)+' × '+Math.round(h));return;}
    if(k.k==='rs'){S._lbl='改畫板大小';commit();render();drawBoards();return;}if(k.k==='mv'&&k.moved){S._lbl=k.isDup?'複製畫板':'移動畫板';commit();}render();drawBoards();},true);
  reg('artboard.resize','改畫板大小（可以從任何一邊拉）','board（畫板 id，第一個是 0）, side（n、s、e、w、ne、nw、se、sw）, dx, dy',a=>{const id=+a.board||0;if(!boardsAll().some(b=>b.id===id))throw new Error('找不到畫板');const side=String(a.side||'se');if(!/^(n|s|e|w|ne|nw|se|sw)$/.test(side))throw new Error('side 不正確');resizeBoard(id,side,+a.dx||0,+a.dy||0);S._lbl='改畫板大小';commit();render();const b=boardsAll().find(x=>x.id===id);return{x:b.x,y:b.y,w:b.w,h:b.h};});
})();
/* v93：文字樣式（像 Illustrator 的字元樣式）：S.doc.tstyles=[{id,name,p:{font,size,weight,fill,ls,lh,italic,ul}}]（每次換新陣列，復原才不會壞），
   文字 o.ts＝連到哪個樣式。「更新樣式」會把所有連著這個樣式的文字一起改（品牌字體、標題規格統一用）。 */
(function(){
  const KEYS=['font','size','weight','ls','lh','italic','ul','anchor','pi','pl','pr','ps','pb','ot','jus','li'];/* v236：段落縮排、段後間距、左右對齊 *//* v97：加了 anchor（對齊），樣式同時管段落對齊 */
  const grab=o=>{const p={};KEYS.forEach(k=>{if(o[k]!=null)p[k]=o[k];});p.fill=o.fill&&o.fill.c;return p;};
  const put=(o,p)=>{KEYS.forEach(k=>{if(p[k]!=null)o[k]=p[k];else delete o[k];});if(p.fill)o.fill={...(o.fill||{t:'solid',a:0}),t:'solid',c:p.fill};};
  const list=()=>S.doc.tstyles||[];const find=n=>list().find(s=>s.id===n||s.name===n);
  const differs=(o,s)=>JSON.stringify(grab(o))!==JSON.stringify({...Object.fromEntries(KEYS.filter(k=>s.p[k]!=null).map(k=>[k,s.p[k]])),fill:s.p.fill});
  function save(o,name){if(!o||o.type!=='text')throw new Error('先選一段文字');name=String(name||'').trim().slice(0,30);if(!name)throw new Error('樣式要有名字');if(list().some(s=>s.name===name))throw new Error('已經有叫「'+name+'」的樣式');
    const s={id:uid++,name,p:grab(o)};S.doc={...S.doc,tstyles:[...list(),s]};o.ts=s.id;return s;}
  function apply(s,objs){let n=0;for(const o of objs)if(o.type==='text'){put(o,s.p);o.ts=s.id;n++;}if(typeof tMeasureReset==='function')tMeasureReset();return n;}
  function update(s,o){const p=grab(o);S.doc={...S.doc,tstyles:list().map(x=>x.id===s.id?{...x,p}:x)};let n=0;S.objs.forEach(t=>{if(t.type==='text'&&t.ts===s.id){put(t,p);n++;}});return n;}
  reg('textStyle.save','把選取文字的字型、大小、粗細、顏色、字距行距、對齊存成文字樣式','name, object',a=>{const o=a.object!=null?cmdObj(a):selObjs()[0];const s=save(o,a.name);S._lbl='新增文字樣式';commit();return s.name;});
  reg('textStyle.apply','套用文字樣式到選取的文字','name, objects（id 陣列，預設選取）',a=>{const s=find(a.name);if(!s)throw new Error('沒有這個文字樣式');const objs=Array.isArray(a.objects)?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):selObjs();const n=apply(s,objs);if(!n)throw new Error('沒有選到文字');S._lbl='套用文字樣式';commit();return n;});
  reg('textStyle.update','用選取文字的樣子更新樣式（連著這個樣式的文字全部一起改）','name（預設選取文字連著的樣式）, object',a=>{const o=a.object!=null?cmdObj(a):selObjs()[0];if(!o||o.type!=='text')throw new Error('先選一段文字');const s=find(a.name!=null?a.name:o.ts);if(!s)throw new Error('這段文字沒有連到樣式');const n=update(s,o);S._lbl='更新文字樣式';commit();return n;});
  reg('textStyle.delete','刪掉文字樣式（文字保持現在的樣子）','name',a=>{const s=find(a.name);if(!s)throw new Error('沒有這個文字樣式');S.doc={...S.doc,tstyles:list().filter(x=>x.id!==s.id)};S.objs.forEach(o=>{if(o.ts===s.id)delete o.ts;});S._lbl='刪除文字樣式';commit();return true;});
  reg('textStyle.list','列出文字樣式','',()=>list().map(s=>({name:s.name,...s.p,used:S.objs.filter(o=>o.ts===s.id).length})));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=selObjs();const texts=l.filter(o=>o.type==='text');if(!texts.length)return;const P=$('#props'),o=texts[0];
    const box=el('div');box.append(el('h4','','文字樣式'));const cur=o.ts!=null?find(o.ts):null;
    const s=el('select');s.append(new Option('（沒有樣式）',''));list().forEach(x=>s.append(new Option(x.name+'（'+S.objs.filter(t=>t.ts===x.id).length+'）',x.id)));s.value=cur?String(cur.id):'';s.style.flex='1';
    s.onchange=()=>{s.blur();if(!s.value){texts.forEach(t=>delete t.ts);commit();buildProps();return;}try{runCmd('textStyle.apply',{name:+s.value});render();buildProps();}catch(e){toast(e.message);}};
    box.append(uiRow('樣式',s));if(cur&&texts.some(t=>differs(t,cur))){const w=el('div','','這段文字跟樣式「'+cur.name+'」不一樣（有自己改過）');w.style.cssText='font-size:11px;color:#f5b301;margin:2px 0 4px';box.append(w);}
    const b=el('div','btns');b.append(uiBtn('存成新樣式',async()=>{const n=await rabyAsk('文字樣式名字（例如：大標、內文、價格）','樣式 '+(list().length+1));if(n==null)return;try{runCmd('textStyle.save',{name:n});buildProps();toast('已存成「'+String(n).trim()+'」，其他文字選起來套用就會一樣');}catch(e){toast(e.message);}},'把這段文字的字型、大小、粗細、顏色、字距行距存起來'));
    if(cur){b.append(uiBtn('更新樣式',()=>{try{const n=runCmd('textStyle.update',{});render();buildProps();toast('已更新「'+cur.name+'」，'+n+' 段文字一起改了');}catch(e){toast(e.message);}},'用這段文字現在的樣子更新樣式，所有用這個樣式的文字一起改'),
      uiBtn('回到樣式',()=>{try{runCmd('textStyle.apply',{name:cur.id});render();buildProps();}catch(e){toast(e.message);}},'把自己改過的地方還原成樣式的樣子'),
      uiBtn('刪除樣式',async()=>{if(await rabyConfirm('刪掉樣式「'+cur.name+'」？文字會保持現在的樣子')){try{runCmd('textStyle.delete',{name:cur.id});buildProps();}catch(e){toast(e.message);}}}));}
    box.append(b);const h=[...P.querySelectorAll('h4')].find(x=>/^文字/.test(x.textContent)&&x.textContent!=='文字樣式');const nxt=h&&[...P.children].slice([...P.children].indexOf(h)+1).find(x=>x.tagName==='H4');if(nxt)nxt.before(box);else P.append(box);refreshProps&&refreshProps();};
})();
/* v101：花紋（像 Illustrator 的「圖樣」色票）：選一些物件「做成花紋」→ S.doc.patterns=[{id,name,w,h,svg}]（svg＝那些物件畫成的 SVG 內容，位置移到 0,0，id 加前綴不撞號）。
   物件填色 fill={t:'pat',pid,sc,rot,gap,c,...}：gradDefs 包一層輸出 <pattern id="g物件id" userSpaceOnUse>，所以畫面、匯出 SVG／PNG 都是真的花紋；
   匯出 PDF 時有花紋的物件會變成圖片（跟漸層一樣）。原本的物件保留不動。 */
(function(){
  const pl=()=>S.doc.patterns||[];
  function makePattern(objs,name,gap){objs=(objs||selObjs()).filter(o=>V(o));if(!objs.length)throw new Error('先選要做成花紋的物件（例如一朵花、一個點點）');const b=aabb(objs);if(!(b.w>0&&b.h>0))throw new Error('選的物件沒有大小');
    const keep=S.objs,bg=S.doc.bgOn;let svg;try{S.objs=keep.filter(o=>objs.includes(o));S.doc.bgOn=false;svg=toSVG({x:b.x,y:b.y,w:b.w,h:b.h,name:''},0);}finally{S.objs=keep;S.doc.bgOn=bg;}
    const id=Math.max(uid++,Math.max(0,...pl().map(p=>p.id))+1),px='p'+id+'_';
    let inner=svg.replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');inner=inner.replace(/\bid="([^"]+)"/g,(m,a)=>`id="${px}${a}"`).replace(/url\(#([^)]+)\)/g,(m,a)=>`url(#${px}${a})`).replace(/href="#([^"]+)"/g,(m,a)=>`href="#${px}${a}"`);
    const g=Math.max(0,+gap||0),p={id,name:String(name||('花紋 '+(pl().length+1))).slice(0,30),w:b.w+g,h:b.h+g,svg:`<g transform="translate(${R(-b.x+g/2)} ${R(-b.y+g/2)})">${inner}</g>`};
    S.doc={...S.doc,patterns:[...pl(),p]};return p;}
  function applyPattern(objs,pid,o={}){const p=pl().find(x=>x.id===+pid||x.name===pid);if(!p)throw new Error('沒有這個花紋');let n=0;
    for(const x of objs){if(x.type==='image')continue;x.fill={...x.fill,t:'pat',pid:p.id,sc:o.scale!=null?clamp(+o.scale/100,.05,20):(x.fill.t==='pat'&&x.fill.sc)||1,rot:o.rotate!=null?+o.rotate:(x.fill.t==='pat'&&x.fill.rot)||0};n++;}return n;}
  /* 匯入的花紋：起點 ox,oy（照物件外框左上角）、被拉歪的 pm */const patTf=o=>{const f=o.fill,t=[];if(f.ox!=null){const b=boxOf(o);t.push(`translate(${R(b.cx-b.w/2+f.ox)} ${R(b.cy-b.h/2+f.oy)})`);}if(f.pm)t.push(`matrix(${f.pm.join(' ')} 0 0)`);if(f.rot)t.push(`rotate(${R(f.rot)})`);return t.length?` patternTransform="${t.join(' ')}"`:'';};
  const _gd=gradDefs;gradDefs=function(){let s=_gd.apply(this,arguments);for(const o of S.objs){if(!V(o)||o.type==='image'||!o.fill||o.fill.t!=='pat')continue;const p=pl().find(x=>x.id===o.fill.pid);if(!p)continue;const k=o.fill.sc||1;
      s+=`<pattern id="g${o.id}" patternUnits="userSpaceOnUse" width="${+(p.w*k).toFixed(4)}" height="${+(p.h*k).toFixed(4)}"${patTf(o)}><g transform="scale(${+k.toFixed(5)})">${p.svg}</g></pattern>`;}return s;};
  reg('pattern.make','把選取的物件做成花紋（之後可以拿來填色）','name, gap（花紋之間的空隙）, objects（id 陣列，預設選取）',a=>{const objs=Array.isArray(a.objects)?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):null;const p=makePattern(objs,a.name,a.gap);S._lbl='做成花紋';commit();return p.id;});
  reg('pattern.apply','用花紋填滿選取的物件','pattern（id 或名字）, scale（%，預設 100）, rotate（度）, objects',a=>{const objs=Array.isArray(a.objects)?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):selObjs();const n=applyPattern(objs,a.pattern,a);if(!n)throw new Error('沒有選到可以填色的物件');S._lbl='填花紋';commit();return n;});
  reg('pattern.delete','刪掉花紋（用到的物件改回單色）','pattern',a=>{const p=pl().find(x=>x.id===+a.pattern||x.name===a.pattern);if(!p)throw new Error('沒有這個花紋');S.doc={...S.doc,patterns:pl().filter(x=>x!==p)};S.objs.forEach(o=>{if(o.fill&&o.fill.t==='pat'&&o.fill.pid===p.id)o.fill={...o.fill,t:'solid'};});S._lbl='刪除花紋';commit();return true;});
  reg('pattern.list','列出花紋','',()=>pl().map(p=>({id:p.id,name:p.name,w:R(p.w),h:R(p.h),used:S.objs.filter(o=>o.fill&&o.fill.t==='pat'&&o.fill.pid===p.id).length})));
  async function makeUI(){if(!selObjs().length)return toast('先選要做成花紋的物件（例如一朵花、一個點點）');const n=await rabyAsk('花紋名字（之後選物件就能用這個花紋填滿）','花紋 '+(pl().length+1));if(n==null)return;const g=await rabyAsk('花紋之間要留多少空隙？（0＝緊貼）','10');if(g==null)return;
    try{runCmd('pattern.make',{name:n,gap:parseFloat(g)||0});buildProps();toast('已做成花紋「'+String(n).trim()+'」：選一個形狀，在右邊「花紋填色」選它');}catch(e){toast(e.message);}}
  window.patternMakeUI=makeUI;
  try{const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['把選取的物件做成花紋…','',makeUI]);}catch(e){}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=selObjs().filter(o=>o.type!=='image');if(!l.length)return;const P=$('#props'),o=l[0];
    const box=el('div');box.append(el('h4','','花紋填色'));const s=el('select');s.append(new Option(o.fill.t==='pat'?'（拿掉花紋，改回單色）':'（不用花紋）',''));pl().forEach(p=>s.append(new Option(p.name,p.id)));s.value=o.fill.t==='pat'?String(o.fill.pid):'';s.style.flex='1';
    s.onchange=()=>{s.blur();if(!s.value){l.forEach(x=>{if(x.fill.t==='pat')x.fill={...x.fill,t:'solid'};});S._lbl='拿掉花紋';commit();render();buildProps();return;}try{runCmd('pattern.apply',{pattern:+s.value});render();buildProps();}catch(e){toast(e.message);}};
    box.append(uiRow('花紋',s));
    if(o.fill.t==='pat'){const mk=(lab,get,set,mn,mx)=>{const r=el('input');r.type='range';r.min=mn;r.max=mx;r.value=get();r.oninput=()=>{l.forEach(x=>{if(x.fill.t==='pat')set(x,+r.value);});render(l);};r.onchange=()=>{S._lbl='調整花紋';commit();r.blur();};box.append(uiRow(lab,r));};
      mk('大小 %',()=>Math.round((o.fill.sc||1)*100),(x,v)=>x.fill={...x.fill,sc:v/100},10,400);mk('角度',()=>o.fill.rot||0,(x,v)=>x.fill={...x.fill,rot:v},-180,180);}
    const b=el('div','btns');b.append(uiBtn('把選取的做成花紋',makeUI,'選一些物件（花、點點、線條），變成可以重複的花紋'));if(o.fill.t==='pat')b.append(uiBtn('刪除這個花紋',async()=>{const p=pl().find(x=>x.id===o.fill.pid);if(p&&await rabyConfirm('刪掉花紋「'+p.name+'」？用到它的物件會改回單色')){runCmd('pattern.delete',{pattern:p.id});render();buildProps();}}));box.append(b);
    const h=[...P.querySelectorAll('h4')].find(x=>/^填色/.test(x.textContent));const nxt=h&&[...P.children].slice([...P.children].indexOf(h)+1).find(x=>x.tagName==='H4');if(nxt)nxt.before(box);else P.append(box);refreshProps&&refreshProps();};
})();

/* v103：拖曳時顯示到旁邊物件的距離、兩邊差不多就自動等距（跟 PS v102 一樣的規則） */
function aiSpacing(cb,boxes,th,okX,okY){let dx=0,dy=0;const marks=[];
  const near=H=>{let lo=null,hi=null;for(const b of boxes){const ov=H?Math.min(b.y1,cb.y1)-Math.max(b.y0,cb.y0):Math.min(b.x1,cb.x1)-Math.max(b.x0,cb.x0);if(ov<=0)continue;
      if(H){if(b.x1<=cb.x0+.01&&(!lo||b.x1>lo.x1))lo=b;if(b.x0>=cb.x1-.01&&(!hi||b.x0<hi.x0))hi=b;}else{if(b.y1<=cb.y0+.01&&(!lo||b.y1>lo.y1))lo=b;if(b.y0>=cb.y1-.01&&(!hi||b.y0<hi.y0))hi=b;}}return[lo,hi];};
  let[L,Rt]=near(true);if(okX&&L&&Rt){const diff=(Rt.x0-cb.x1)-(cb.x0-L.x1);if(Math.abs(diff)/2<th){dx=diff/2;cb={...cb,x0:cb.x0+dx,x1:cb.x1+dx};}}
  let[T,B]=near(false);if(okY&&T&&B){const diff=(B.y0-cb.y1)-(cb.y0-T.y1);if(Math.abs(diff)/2<th){dy=diff/2;cb={...cb,y0:cb.y0+dy,y1:cb.y1+dy};}}
  [L,Rt]=near(true);[T,B]=near(false);const gl=L&&cb.x0-L.x1,gr=Rt&&Rt.x0-cb.x1,gt=T&&cb.y0-T.y1,gb=B&&B.y0-cb.y1,eqX=!!(L&&Rt&&Math.abs(gl-gr)<.05),eqY=!!(T&&B&&Math.abs(gt-gb)<.05);
  const my=b=>(Math.max(b.y0,cb.y0)+Math.min(b.y1,cb.y1))/2,mx=b=>(Math.max(b.x0,cb.x0)+Math.min(b.x1,cb.x1))/2,f=v=>Math.round(v*10)/10;
  if(L&&gl>0)marks.push({dist:1,a:[L.x1,my(L)],b:[cb.x0,my(L)],t:f(gl),eq:eqX});if(Rt&&gr>0)marks.push({dist:1,a:[cb.x1,my(Rt)],b:[Rt.x0,my(Rt)],t:f(gr),eq:eqX});
  if(T&&gt>0)marks.push({dist:1,a:[mx(T),T.y1],b:[mx(T),cb.y0],t:f(gt),eq:eqY});if(B&&gb>0)marks.push({dist:1,a:[mx(B),cb.y1],b:[mx(B),B.y0],t:f(gb),eq:eqY});
  return{dx,dy,marks};}
function aiDrawDist(g,u){const col=g.eq?'#ff3dc8':'#31a8ff',[ax,ay]=g.a,[bx,by]=g.b,v=Math.abs(ax-bx)<1e-6,e=4*u,P={stroke:col,'stroke-width':u,'pointer-events':'none'};
  overlay.append(sv('line',{x1:ax,y1:ay,x2:bx,y2:by,...P}));if(v){overlay.append(sv('line',{x1:ax-e,y1:ay,x2:ax+e,y2:ay,...P}),sv('line',{x1:bx-e,y1:by,x2:bx+e,y2:by,...P}));}else{overlay.append(sv('line',{x1:ax,y1:ay-e,x2:ax,y2:ay+e,...P}),sv('line',{x1:bx,y1:by-e,x2:bx,y2:by+e,...P}));}
  const t=String(g.t),w=(t.length*6.5+8)*u,h=15*u,cx=(ax+bx)/2,cy=(ay+by)/2;overlay.append(sv('rect',{x:cx-w/2,y:cy-h/2,width:w,height:h,rx:4*u,fill:col,'pointer-events':'none'}));
  const tx=sv('text',{x:cx,y:cy+4*u,'font-size':11*u,'font-weight':600,'font-family':'sans-serif','text-anchor':'middle',fill:'#fff','pointer-events':'none'});tx.textContent=t;overlay.append(tx);}

/* v112：匯出選取的物件（像向量軟體的「資產匯出」）：選取的每個物件（群組算一個）各自存成一個檔，裁到物件大小（含線條粗細、陰影外光暈的範圍），
   PNG／JPG 可同時出 1x、2x、3x（檔名加 @2x），也可存 SVG；檔名用物件名稱，重複的加編號，多個檔打包成 ZIP。`exportAssets(objs,o)`、`assetUI()`、指令 export.assets。 */
(function(){
  const safe=n=>String(n||'').replace(/[\\/:*?"<>|]/g,'').trim().slice(0,40);
  function padOf(list){let p=0;for(const o of list){let q=0;if(aiLe.on(o)){const a=aabb([o]),b=aabb([aiLe.P(o)]);q=Math.max(0,a.x-b.x,a.y-b.y,b.x+b.w-a.x-a.w,b.y+b.h-a.y-a.h);}if(o.abr&&o.abr.live){const e=apEls.get(o.id),b=boxOf(o);try{const g=e[e.length-1].getBBox();q=Math.max(b.cx-b.w/2-g.x,b.cy-b.h/2-g.y,g.x+g.width-b.cx-b.w/2,g.y+g.height-b.cy-b.h/2,0)+1;}catch(x){}}if(o.stroke&&o.stroke.on)q=Math.max(q,(aiLe.on(o)?q:0)+(+o.stroke.w||0)/2+1);if(o.sh&&o.sh.on)q=Math.max(q,Math.max(Math.abs(+o.sh.dx||0),Math.abs(+o.sh.dy||0))+(+o.sh.blur||0)*1.5+2);if(o.type==='text')q=Math.max(q,(+o.size||20)*.25+(o.italic?(+o.size||20)*.2:0));
      if(o.fx){if(o.fx.blur)q=Math.max(q,o.fx.blur*2.5);if(o.fx.gl)q=Math.max(q,(o.fx.gr||10)*2.5);}if(o.ap)o.ap.forEach(a=>{q=Math.max(q,(a.w||0)/2+Math.abs(a.dx||0)+Math.abs(a.dy||0)+1);});p=Math.max(p,q);}return Math.ceil(p);}
  function unitName(u,i){const g=u.length>1||u[0].g;let n=g?(u.find(o=>o.name&&!/^(路徑|矩形|橢圓|形狀) \d+$/.test(o.name))||{}).name:u[0].name;if(!n&&u[0].type==='text')n=String(u[0].text||'').split('\n')[0];return safe(n)||('物件'+(i+1));}
  function svgOf(u,b,bg){const keep=S.objs,bgk=S.doc.bgOn,masks=keep.filter(o=>o.isMask&&u.some(x=>x.clipBy===o.id));let t;try{S.objs=keep.filter(o=>u.includes(o)||masks.includes(o));S.doc.bgOn=!!bg;t=toSVG({x:b.x,y:b.y,w:b.w,h:b.h,name:''},0);}finally{S.objs=keep;S.doc.bgOn=bgk;}return t;}
  async function raster(svgTxt,w,h,k,fmt){const u=URL.createObjectURL(new Blob([svgTxt],{type:'image/svg+xml'})),im=new Image();try{im.src=u;await im.decode();}finally{setTimeout(()=>URL.revokeObjectURL(u),2000);}
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const x=c.getContext('2d');if(fmt==='jpg'){x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);}x.drawImage(im,0,0,c.width,c.height);
    return await new Promise(r=>c.toBlob(r,fmt==='jpg'?'image/jpeg':'image/png',.92));}
  async function exportAssets(objs,o={}){const list=(objs||selObjs()).filter(x=>V(x)&&!x.isMask);if(!list.length)throw new Error('先選要匯出的物件');const units=alignUnits(list),fmt=o.format||'png',scales=(o.scales&&o.scales.length?o.scales:[1]).map(Number).filter(k=>k>0&&k<=8),extra=Math.max(0,+o.pad||0),files=[],used=new Map();
    for(let i=0;i<units.length;i++){const u=units[i],b0=aabb(u);if(!(b0.w>0||b0.h>0))continue;const p=padOf(u)+extra,b={x:b0.x-p,y:b0.y-p,w:Math.max(1,b0.w+2*p),h:Math.max(1,b0.h+2*p)};
      let nm=unitName(u,i);const c=used.get(nm)||0;used.set(nm,c+1);if(c)nm+='-'+(c+1);const svgTxt=svgOf(u,b,fmt==='jpg'?false:!!o.bg);
      if(fmt==='svg'){files.push({name:nm+'.svg',blob:new Blob([svgTxt],{type:'image/svg+xml'})});continue;}
      for(const k of scales){const bl=await raster(svgTxt,b.w,b.h,k,fmt);if(bl)files.push({name:nm+(k!==1?'@'+k+'x':'')+'.'+fmt,blob:bl,w:Math.round(b.w*k),h:Math.round(b.h*k)});}}
    if(!files.length)throw new Error('沒有東西可以匯出');if(!o.noDownload){if(files.length>1&&o.zip!==false&&window.rabyZip)download(await rabyZip(files),'物件匯出-'+stamp()+'.zip');else for(const f of files){download(f.blob,f.name);await new Promise(r=>setTimeout(r,250));}}
    return files;}
  window.exportAssets=exportAssets;exportAssets.svgOf=svgOf;exportAssets.padOf=padOf;
  reg('export.assets','匯出選取的物件，每個（群組算一個）各存一個檔','format（png、jpg、svg）, scales（倍數陣列，例如 [1,2,3]）, pad（四邊多留幾像素）, bg（true＝含畫板底色）, zip（預設 true）, noDownload',async a=>{const f=await exportAssets(null,a||{});return f.map(x=>({name:x.name,w:x.w,h:x.h,size:x.blob.size}));});
  window.assetUI=function(){const l=selObjs();if(!l.length)return toast('先選要匯出的物件（可以一次選很多個）');const n=alignUnits(l).length,P=JSON.parse(localStorage.getItem('raby_ai_asset')||'{}');
    const d=document.createElement('dialog');d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:16px;padding:16px;min-width:320px';
    d.innerHTML=`<b>匯出選取的 ${n} 個物件（每個一個檔）</b><div style="display:grid;grid-template-columns:auto 1fr;gap:8px 10px;margin:12px 0;align-items:center"><span>格式</span><select id="asF"><option value="png">PNG（透明背景）</option><option value="jpg">JPG（白底）</option><option value="svg">SVG（向量）</option></select><span>倍數</span><span id="asK"><label><input type="checkbox" value="1"> 1x</label> <label><input type="checkbox" value="2"> 2x</label> <label><input type="checkbox" value="3"> 3x</label></span><span>四邊留白</span><input type="number" id="asP" min="0" max="200" value="${P.p||0}"><span></span><label><input type="checkbox" id="asZ" ${P.z===false?'':'checked'}> 多個檔打包成一個 ZIP</label></div><div style="color:var(--mut,#aaa);font-size:12px">檔名用物件名稱（物件清單裡可以改名）。線條、陰影、外光暈會自動留夠空間。</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button id="asC">取消</button><button id="asG" class="pri">匯出</button></div>`;
    document.body.append(d);d.querySelector('#asF').value=P.f||'png';const ks=P.k||[1,2];d.querySelectorAll('#asK input').forEach(c=>c.checked=ks.includes(+c.value));d.showModal();d.querySelector('#asC').onclick=()=>{d.close();d.remove();};
    d.querySelector('#asG').onclick=async()=>{const f=d.querySelector('#asF').value,k=[...d.querySelectorAll('#asK input')].filter(c=>c.checked).map(c=>+c.value),p=+d.querySelector('#asP').value||0,z=d.querySelector('#asZ').checked;if(f!=='svg'&&!k.length)return toast('至少勾一個倍數');
      localStorage.setItem('raby_ai_asset',JSON.stringify({f,k,p,z}));d.close();d.remove();try{const r=await exportAssets(null,{format:f,scales:k,pad:p,zip:z});toast('已匯出 '+r.length+' 個檔');}catch(e){toast(e.message);}};};
})();
/* v120 轉角變圓（像專業向量軟體的「即時轉角」，但做完是一般路徑）：選取路徑的尖角（沒有把手的錨點）換成兩個錨點＋一段圓弧。
   直接選取工具選了一個錨點時只改那一個。矩形就直接改圓角（還是矩形，可以再改）。半徑太大時會縮到兩邊線段一半的長度。 */
(function(){
  const sharp=n=>Math.abs(n.ix-n.x)<1e-6&&Math.abs(n.iy-n.y)<1e-6&&Math.abs(n.ox-n.x)<1e-6&&Math.abs(n.oy-n.y)<1e-6;
  function roundNode(nodes,i,closed,r){const n=nodes.length,cur=nodes[i];if(!closed&&(i===0||i===n-1))return null;if(!sharp(cur))return null;
    const pv=nodes[(i-1+n)%n],nx=nodes[(i+1)%n],inP=(Math.abs(pv.ox-pv.x)>1e-6||Math.abs(pv.oy-pv.y)>1e-6)?[pv.ox,pv.oy]:[pv.x,pv.y],outP=(Math.abs(nx.ix-nx.x)>1e-6||Math.abs(nx.iy-nx.y)>1e-6)?[nx.ix,nx.iy]:[nx.x,nx.y];
    let d1=[cur.x-inP[0],cur.y-inP[1]],d2=[outP[0]-cur.x,outP[1]-cur.y];const l1=Math.hypot(...d1),l2=Math.hypot(...d2);if(l1<1e-6||l2<1e-6)return null;d1=[d1[0]/l1,d1[1]/l1];d2=[d2[0]/l2,d2[1]/l2];
    const cosT=-(d1[0]*d2[0]+d1[1]*d2[1]),th=Math.acos(clamp(cosT,-1,1));if(th<.02||th>Math.PI-.02)return null;
    const L1=Math.hypot(cur.x-pv.x,cur.y-pv.y),L2=Math.hypot(nx.x-cur.x,nx.y-cur.y);let t=r/Math.tan(th/2);const tm=Math.min(L1,L2)*.5;let rr=r;if(t>tm){t=tm;rr=t*Math.tan(th/2);}
    const h=4/3*Math.tan((Math.PI-th)/4)*rr,P1=N(cur.x-d1[0]*t,cur.y-d1[1]*t),P2=N(cur.x+d2[0]*t,cur.y+d2[1]*t);P1.ox=P1.x+d1[0]*h;P1.oy=P1.y+d1[1]*h;P2.ix=P2.x-d2[0]*h;P2.iy=P2.y-d2[1]*h;P1.t='c';P2.t='c';return[P1,P2];}
  function roundObj(o,r,only,bake){if(o.type==='path'&&!bake){let k=0;o.subs=o.subs.map((sb,si)=>({closed:sb.closed,nodes:sb.nodes.map((nd,ni)=>{if(only&&!(only.si===si&&only.ni===ni)||!lcCorner(sb.nodes,ni,sb.closed))return nd;k++;const q={...nd,r};if(!(r>0))delete q.r;return q;})}));return k;}if(o.type==='rect'){o.r=Math.min(r,Math.min(o.w,o.h)/2);return 4;}if(o.type!=='path')return 0;let k=0;
    o.subs=o.subs.map((sb,si)=>{const out=[];sb.nodes.forEach((nd,ni)=>{if(only&&!(only.si===si&&only.ni===ni)){out.push(nd);return;}const q=roundNode(sb.nodes,ni,sb.closed,r);if(q){out.push(...q);k++;}else out.push(nd);});return{closed:sb.closed,nodes:out};});return k;}
  function roundSel(r,ids,bake){r=+r;if(!(r>=0)||bake&&!r)throw new Error('半徑要大於 0');const only=S.tool==='direct'&&S.node&&S.edit?S.node:null;const l=ids?ids.map(byId).filter(Boolean):(only?[byId(S.edit)].filter(Boolean):selObjs());
    if(!l.length)throw new Error('先選路徑或矩形');let k=0;for(const o of l){if(Lk(o))continue;k+=roundObj(o,r,only&&o.id===S.edit?only:null,bake);}if(!k)throw new Error('沒有找到尖的轉角（已經是曲線的錨點不會改）');if(only&&bake)S.node=null;S._lbl='轉角變圓';commit();return k;}
  window.roundUI=async()=>{try{const v=await rabyAsk('轉角半徑（像素）'+(S.tool==='direct'&&S.node?'：只改選取的那個錨點':'：所有尖角'),'12');if(v==null)return;const k=roundSel(+v);toast('已把 '+k+' 個轉角變圓');}catch(e){toast(e.message);}};
  reg('path.roundCorners','轉角變圓：把路徑的尖角變成圓弧（矩形就改圓角）','radius（像素）, objects（id 陣列，不給＝選取的；直接選取工具選了錨點就只改那一個）, bake（true＝直接變成一般錨點，之後不能再改半徑）',a=>roundSel(a.radius,a.objects,a.bake));
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(['轉角變圓…','',()=>roundUI()],['圓角變成一般錨點','',()=>{try{toast('已變成一般錨點：'+runCmd('path.expandCorners',{})+' 個形狀');}catch(e){toast(e.message);}}]);
})();
/* v122 主要物件（像專業向量軟體的「關鍵物件」）：選了好幾個物件後，再點一下其中一個（不拖曳）＝把它設成主要物件（粗框），
   之後「互相對齊」都對齊它、它自己不動；「間距一樣」給了數字時也以它為準往兩邊排。再點一次或改選取就取消。 */
(function(){
  S.keyObj=null;let pd=null;
  const unitOf=o=>o?(o.g?'g'+o.g:'o'+o.id):null,keyList=()=>{if(!S.keyObj)return null;const l=selObjs().filter(o=>unitOf(o)===S.keyObj);return l.length?l:null;};
  svg.addEventListener('pointerdown',e=>{pd=null;if(S.tool!=='select'||e.button!==0||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;let o=null;try{o=hitObj(e,toDoc(e));}catch(er){}
    if(o&&S.sel.includes(o.id)&&alignUnits(selObjs()).length>1)pd={u:unitOf(o),x:e.clientX,y:e.clientY};},true);
  addEventListener('pointerup',e=>{const p=pd;pd=null;if(!p||Math.hypot(e.clientX-p.x,e.clientY-p.y)>3)return;setTimeout(()=>{if(alignUnits(selObjs()).length<2)return;S.keyObj=S.keyObj===p.u?null:p.u;render();buildProps();toast(S.keyObj?'已設成主要物件：對齊時其他物件會對齊它':'已取消主要物件');},0);});
  const _r=drawOverlay;drawOverlay=function(){const r=_r.apply(this,arguments);if(S.keyObj){const l=keyList();if(!l||alignUnits(selObjs()).length<2)S.keyObj=null;else{const b=aabb(l);overlay.append(sv('rect',{x:b.x,y:b.y,width:b.w,height:b.h,fill:'none',stroke:'#31a8ff','stroke-width':3,'vector-effect':'non-scaling-stroke','pointer-events':'none'}));}}return r;};
  const _al=alignSel;alignSel=function(m,to){const kl=keyList();if(!kl||to==='board')return _al.apply(this,arguments);const ref=aabb(kl),list=selObjs();
    for(const u of alignUnits(list)){if(unitOf(u[0])===S.keyObj)continue;const b=aabb(u);let dx=0,dy=0;if(m==='l')dx=ref.x-b.x;if(m==='c')dx=ref.x+ref.w/2-(b.x+b.w/2);if(m==='r')dx=ref.x+ref.w-(b.x+b.w);if(m==='t')dy=ref.y-b.y;if(m==='m')dy=ref.y+ref.h/2-(b.y+b.h/2);if(m==='b')dy=ref.y+ref.h-(b.y+b.h);for(const o of u)translate(o,clone(o),dx,dy);}commit();};
  const _sp=spaceEven;spaceEven=function(ax,gap){const kl=keyList();if(!kl||gap==null||gap==='')return _sp.apply(this,arguments);const k=ax==='h'?'x':'y',s=ax==='h'?'w':'h',g=+gap;
    const it=alignUnits(selObjs()).map(u=>({u,b:aabb(u)})).sort((p,q)=>p.b[k]-q.b[k]),ki=it.findIndex(t=>unitOf(t.u[0])===S.keyObj);if(ki<0)return _sp.apply(this,arguments);
    const mv=(t,d)=>{for(const o of t.u)translate(o,clone(o),ax==='h'?d:0,ax==='h'?0:d);};
    let pos=it[ki].b[k]+it[ki].b[s];for(let i=ki+1;i<it.length;i++){const t=it[i];mv(t,pos+g-t.b[k]);pos+=g+t.b[s];}
    pos=it[ki].b[k];for(let i=ki-1;i>=0;i--){const t=it[i];mv(t,pos-g-t.b[s]-t.b[k]);pos-=g+t.b[s];}};
  reg('objects.keyObject','設定主要物件（對齊、間距以它為準）','object（物件 id，要在目前選取裡；不給或 null＝取消）',a=>{if(a.object==null){S.keyObj=null;render();return null;}const o=byId(a.object);if(!o||!S.sel.includes(o.id))throw new Error('主要物件要在目前選取的物件裡');S.keyObj=unitOf(o);render();buildProps();return S.keyObj;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const P=$('#props');if(!P)return;const r=[...P.querySelectorAll('.row,.uiRow,div')].find(d=>d.firstChild&&d.firstChild.textContent==='互相對齊');if(!r)return;
    const t=el('div','',S.keyObj?'對齊主要物件（藍色粗框，它不會動）。再點一下它取消。':'提示：選好後再點其中一個＝設成主要物件，其他會對齊它。');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0 6px';r.after(t);};
})();

/* v134 文件色票（全域色）：學向量軟體「全域色票」的做法：品牌色存成這份文件的色票，改色票的顏色＝文件裡所有用到「這個顏色」的地方一起換
   （填色、漸層色標、線條、文字、外觀、陰影都算，走 colorRefs）。不另外記哪個物件連到哪個色票，所以剛好同色的東西也會一起換（介面有講）。
   S.doc.gsw=[{id,name,c}]（每次換新陣列）。 */
(function(){
  const n6=h=>{h=String(h||'').trim().toLowerCase();if(/^#?[0-9a-f]{3}$/.test(h)){h=h.replace('#','');h='#'+h[0]+h[0]+h[1]+h[1]+h[2]+h[2];}if(/^[0-9a-f]{6}$/.test(h))h='#'+h;return /^#[0-9a-f]{6}$/.test(h)?h:null;};
  const list=()=>S.doc.gsw||[];
  const find=a=>{const v=a.id!=null?a.id:a.name;const s=list().find(x=>x.id===+v||x.name===v);if(!s)throw new Error('沒有這個色票：'+v+'（有：'+list().map(x=>x.name).join('、')+'）');return s;};
  const colorOf=v=>{const h=n6(v)||(window.rabyColor&&rabyColor.parse&&n6(rabyColor.parse(v)));if(!h)throw new Error('看不懂的顏色：'+v);return h;};
  const selFill=()=>{for(const o of selObjs()){const f=o.fill;const c=typeof f==='string'?f:f&&f.t!=='none'?f.c:o.type==='text'?o.color:null;if(n6(c))return n6(c);}return null;};
  function add(a){const c=a.color?colorOf(a.color):selFill();if(!c)throw new Error('先選一個有填色的物件，或給 color');
    const L=list();const ex=L.find(x=>x.c===c);if(ex&&!a.name)return ex;const id=Math.max(0,...L.map(x=>x.id))+1;const s={id,name:a.name||'色票 '+id,c};S.doc.gsw=[...L.filter(x=>x.name!==s.name),s];S._lbl='加文件色票';return s;}
  function set(a){const s=find(a);const L=list().map(x=>({...x}));const t=L.find(x=>x.id===s.id);let n=0;
    if(a.color!=null){const to=colorOf(a.color);if(to!==s.c){colorRefs(S.objs).forEach(r=>{if(r.hex===s.c){r.set(to);n++;}});
      /* 畫板底色也算 */for(const b of [S.doc,...(S.doc.boards||[])])if(n6(b.bg)===s.c){b.bg=to;n++;}t.c=to;}}
    if(a.rename)t.name=String(a.rename);S.doc.gsw=L;S._lbl='改文件色票「'+t.name+'」';return{name:t.name,color:t.c,changed:n};}
  function apply(a){const s=find(a),objs=selObjs().filter(o=>o.type!=='image');if(!objs.length)throw new Error('先選要上色的物件');const stroke=/stroke|線/.test(a.target||'');
    for(const o of objs){if(stroke){const st=o.stroke;if(st&&typeof st==='object')o.stroke={...st,c:s.c,on:true,t:'solid',w:st.w||2};else o.stroke=s.c;}
      else{if(o.type==='text'&&typeof o.color==='string')o.color=s.c;const f=o.fill;if(f&&typeof f==='object')o.fill={...f,t:'solid',c:s.c};else o.fill=s.c;}}
    S._lbl=(stroke?'線條':'填色')+'用色票「'+s.name+'」';return objs.length;}
  function collect(){const m=new Map();colorRefs(S.objs).forEach(r=>m.set(r.hex,(m.get(r.hex)||0)+1));const L=list().slice();let k=0;
    for(const [hex] of [...m].sort((x,y)=>y[1]-x[1])){if(L.length>=24)break;if(L.some(x=>x.c===hex))continue;const id=Math.max(0,...L.map(x=>x.id))+1;L.push({id,name:'色票 '+id,c:hex});k++;}
    S.doc.gsw=L;S._lbl='收集文件色票';return k;}
  reg('swatch.add','把顏色存成這份文件的色票（全域色：之後改色票，用到這個顏色的地方一起換）','name, color（不給＝選取物件的填色）',a=>add(a));
  reg('swatch.set','改文件色票的顏色或名字；改顏色時，整份文件用到舊顏色的地方全部換成新顏色','name 或 id, color（新顏色）, rename',a=>set(a));
  reg('swatch.apply','把選取的物件填上（或線條換成）文件色票的顏色','name 或 id, target（fill 填色／stroke 線條）',a=>apply(a));
  reg('swatch.delete','刪掉文件色票（用到的物件顏色不變）','name 或 id, all（true＝全部）',a=>{if(a.all){S.doc.gsw=[];return;}const s=find(a);S.doc.gsw=list().filter(x=>x.id!==s.id);S._lbl='刪文件色票';});
  reg('swatch.collect','把文件裡用到的顏色（依用量，最多 24 個）都存成文件色票','無',()=>collect());
  reg('swatch.list','列出文件色票','無',()=>list().map(x=>({id:x.id,name:x.name,color:x.c,...(x.spot?{spot:true,plate:x.plate||x.name}:{})})));
  const run=(id,a)=>{try{const r=runCmd(id,a);commit();buildProps();return r;}catch(e){toast(e.message);}};
  function section(P){const box=el('div','gswBox');box.append(el('h4','','文件色票（全域色）'));const row=el('div','gswRow');
    list().forEach(s=>{const b=el('button','gsw'+(s.spot?' spot':''));b.style.background=s.c;b.title=s.name+' '+s.c+(s.spot?'（特別色，自己一版）':'')+'\n點＝填色　Shift 點＝線條　點兩下＝改顏色（整份文件一起換）　右鍵＝改名／刪除';
      b.onclick=e=>{if(!selObjs().length)return toast('先選要上色的物件；點兩下可以改這個色票的顏色');run('swatch.apply',{id:s.id,target:e.shiftKey?'stroke':'fill'});};
      b.ondblclick=e=>{e.preventDefault();const i=document.createElement('input');i.type='color';i.value=s.c;i.style.cssText='position:fixed;left:'+e.clientX+'px;top:'+e.clientY+'px;width:1px;height:1px;opacity:0';document.body.append(i);
        i.onchange=()=>{const r=run('swatch.set',{id:s.id,color:i.value});i.remove();if(r)toast('「'+r.name+'」改成 '+r.color+'，換了 '+r.changed+' 處');};i.click();setTimeout(()=>{if(document.body.contains(i))i.remove();},300000);};
      b.oncontextmenu=async e=>{e.preventDefault();const v=await rabyChoose('色票「'+s.name+'」',[['rename','改名字'],s.spot?['spot0','變回一般顏色','跟著四色一起印']:['spot1','改成特別色','匯出時自己一版，像指定的 PANTONE 色號'],['del','刪除（物件顏色不變）']]);const ch=v&&v.value!==undefined?v.value:v;
        if(ch==='rename'){const nm=await rabyAsk('色票名字',s.name);if(nm)run('swatch.set',{id:s.id,rename:nm});}else if(/^spot/.test(ch)){aiSpot.put(s,ch==='spot1'?{spot:true,plate:s.plate||s.name,ov:false}:{spot:false});S._lbl='特別色';commit();buildProps();}else if(ch==='del')run('swatch.delete',{id:s.id});};
      row.append(b);});
    const plus=el('button','gswAdd','＋');plus.title='把選取物件的填色存成色票';plus.onclick=async()=>{const c=selFill();if(!c)return toast('先選一個有填色的物件');const nm=await rabyAsk('色票名字（例如：品牌主色）','品牌色 '+(list().length+1));if(nm)run('swatch.add',{name:nm,color:c});};row.append(plus);
    box.append(row);const tools=el('div','gswTools');const cb=el('button','','收集文件用到的顏色');cb.onclick=()=>{const k=run('swatch.collect');if(k!=null)toast(k?'加了 '+k+' 個色票':'用到的顏色都已經在色票裡');};const sb=el('button','','特別色版…');sb.title='燙金、刀模線、上光、白墨、指定色號';sb.onclick=()=>aiSpot.ui();tools.append(cb,sb);box.append(tools);
    box.append(el('p','hint',list().length?'點兩下色票改顏色＝整份文件用到這個顏色的地方一起換（剛好同色的也會換）。':'把品牌色存成色票，之後客戶改色只要改色票，整份文件一起換。'));
    const hs=[...P.children],fi=hs.findIndex(n=>n.tagName==='H4'&&/^填色/.test(n.textContent.trim()));let at=null;
    if(fi>=0)at=hs.slice(fi+1).find(n=>n.tagName==='H4');if(at)P.insertBefore(box,at);else P.append(box);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{section($('#props'));}catch(e){}};
  const st=document.createElement('style');st.textContent='.gswRow{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.gsw{width:26px;height:26px;border-radius:7px;border:1px solid #fff3;padding:0;cursor:pointer}.gswAdd{width:26px;height:26px;padding:0;border-radius:7px}.gswTools{margin:4px 0}';document.head.append(st);
})();

/* v142 即時上色油漆桶（K，學 Illustrator「即時上色」的做法）：線稿畫好後，點線圍起來的區塊就填色。
   把看得到的路徑（矩形、橢圓、路徑，不管有沒有外框都算邊）用高解析畫成「線」，從點的地方往外填（碰到線停），有缺口時可設「縫隙」把線加粗補起來；
   填到的範圍再往線底下長一點（到線中間），描成路徑（fitNodes），放在那些線的最下面，名字「上色 N」。做出來是一般形狀（不是即時連動，改線條要重新上色）。 */
(function(){
  const isEdge=o=>o&&['rect','ellipse','path'].includes(o.type)&&V(o)&&!o.lp&&!o.isMask&&!o.x3of;
  function livePaint(px,py,o={}){const objs=S.objs.filter(isEdge);if(!objs.length)throw new Error('畫面上沒有線條可以圍出區塊');
    const gap=Math.max(0,+o.gap||0),bb=aabb(objs),m=4+gap,X0=bb.x-m,Y0=bb.y-m,BW=bb.w+2*m,BH=bb.h+2*m;
    if(px<X0||py<Y0||px>X0+BW||py>Y0+BH)throw new Error('這裡沒有被線圍起來');
    let k=Math.min(6,Math.max(1,2400/Math.max(BW,BH)));if(BW*BH*k*k>16e6)k=Math.sqrt(16e6/(BW*BH));
    const w=Math.ceil(BW*k),h=Math.ceil(BH*k),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.setTransform(k,0,0,k,-X0*k,-Y0*k);
    x.strokeStyle='#000';x.lineJoin='round';x.lineCap='round';let half=0;
    for(const ob of objs){const p0=ob.type==='path'?ob:toPath(clone(ob));let d;try{d=pathD(p0);}catch(e){continue;}if(!d)continue;x.save();
      if(ob.rot&&ob.type!=='path'){const b=boxOf(ob);x.translate(b.cx,b.cy);x.rotate(ob.rot*Math.PI/180);x.translate(-b.cx,-b.cy);}
      const sw=ob.stroke&&ob.stroke.on?+ob.stroke.w||0:0;x.lineWidth=Math.max(sw,1.3/k)+gap*2;half=Math.max(half,sw/2);x.stroke(new Path2D(d));x.restore();}
    const im=x.getImageData(0,0,w,h).data,ink=new Uint8Array(w*h);for(let i=0;i<w*h;i++)ink[i]=im[i*4+3]>60?1:0;
    const sx=Math.floor((px-X0)*k),sy=Math.floor((py-Y0)*k);if(sx<0||sy<0||sx>=w||sy>=h)throw new Error('這裡沒有被線圍起來');
    if(ink[sy*w+sx])throw new Error('點在線上了：請點線圍起來的空白地方');
    const reg=new Uint8Array(w*h),st=new Int32Array(w*h);let sp=0,n=0,open=false;st[sp++]=sy*w+sx;reg[sy*w+sx]=1;
    while(sp){const p=st[--sp];n++;const X=p%w,Y=(p-X)/w;if(X===0||Y===0||X===w-1||Y===h-1){open=true;break;}
      const nb=[p-1,p+1,p-w,p+w];for(const q of nb)if(!reg[q]&&!ink[q]){reg[q]=1;st[sp++]=q;}}
    if(open)throw new Error('這裡沒有被線完整圍起來（有缺口）。把線接好，或在上方把「縫隙」調大');
    /* 往線底下長：到線中間＋縫隙 */let fr=[];for(let p=0;p<w*h;p++)if(reg[p]){const X=p%w;if((X>0&&!reg[p-1])||(X<w-1&&!reg[p+1])||!reg[p-w]||!reg[p+w])fr.push(p);}
    const steps=Math.ceil((half+gap)*k+1.2*1);for(let s=0;s<steps&&fr.length;s++){const nx=[];for(const p of fr){const X=p%w;for(const q of[X>0?p-1:-1,X<w-1?p+1:-1,p-w,p+w])if(q>=0&&q<w*h&&!reg[q]&&ink[q]){reg[q]=1;nx.push(q);}}fr=nx;}
    const loops=traceMask(reg,w,h,4);if(!loops.length)throw new Error('區塊太小了');
    const nObj=newObj('path',{subs:loops.map(lp=>({closed:true,nodes:fitNodes(simplifyClosed(lp,.3),Math.max(.6,.2*k),50)})).filter(s=>s.nodes.length>2)});
    mapSubs(nObj,nObj,(a,b)=>[X0+a/k,Y0+b/k]);nObj.fill={t:'solid',c:o.color||S.style.fill||'#ff4d8d',c2:'#ffffff',a:0};nObj.stroke={...nObj.stroke,on:false};nObj.lp=1;
    /* 放在碰到這一塊的線（有外框的）最下面那一個的下面，填色才不會蓋到任何一條線 */const rb=aabb([nObj]),hitB=ob=>{const b=aabb([ob]),e=(ob.stroke&&ob.stroke.on?ob.stroke.w:0)+gap+2;return b.x-e<=rb.x+rb.w&&b.y-e<=rb.y+rb.h&&b.x+b.w+e>=rb.x&&b.y+b.h+e>=rb.y;};
    let cand=objs.filter(ob=>ob.stroke&&ob.stroke.on&&hitB(ob));if(!cand.length)cand=objs.filter(hitB);if(!cand.length)cand=objs;const lowest=cand.reduce((a,b)=>S.objs.indexOf(a)<S.objs.indexOf(b)?a:b);
    nObj.L=lowest.L;const cnt=S.objs.filter(q=>q.lp).length+1;nObj.name='上色 '+cnt;S.objs.splice(S.objs.indexOf(lowest),0,nObj);return nObj.id;}
  window.aiLivePaint=livePaint;
  reg('paint.region','即時上色：在線條圍起來的區塊填色（像油漆桶）','x, y（畫布座標，點在區塊裡面）, color（不給＝目前的填色）, gap（線有小缺口時補起來，像素，預設 0）',a=>{if(a.x==null||a.y==null)throw new Error('要給 x, y');const id=livePaint(+a.x,+a.y,{color:a.color,gap:a.gap!=null?+a.gap:(S.lpGap||0)});S.sel=[id];S._lbl='即時上色';return id;});
  /* 工具按鈕（K） */
  const tb=$('#tools');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5 9.5 4l6 6-5.5 5.5z"/><path d="M9.5 4 7 1.5"/><path d="M16.5 12.5c1 1.6 1.5 2.5 1.5 3.2a1.5 1.5 0 0 1-3 0c0-.7.5-1.6 1.5-3.2z" fill="currentColor"/></svg><span>上色</span>';
    b.dataset.t='lpaint';b.title='即時上色油漆桶 (K)：點線圍起來的區塊就填上目前的填色';b.setAttribute('aria-label','即時上色 (K)');b.append(el('i','kb','K'));b.onclick=()=>setTool('lpaint');
    const ref=tb.querySelector('button[data-t="pick"]');ref?ref.after(b):tb.append(b);}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;if((e.key||'').toLowerCase()==='k'){e.preventDefault();e.stopImmediatePropagation();setTool('lpaint');}},true);
  let bar=null;const _st=setTool;setTool=function(t){const v=_st.apply(this,arguments);if(t==='lpaint'){svg.style.cursor='crosshair';if(!bar){bar=document.createElement('div');bar.className='lpBar';bar.style.cssText='position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:45;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r2,10px);padding:6px 10px;font-size:12px;display:flex;gap:10px;align-items:center;box-shadow:var(--sh2,0 4px 14px #0006)';
        bar.innerHTML='<span>即時上色：點線圍起來的地方填上目前的填色（Alt 點＝吸那一塊的顏色）</span><label style="display:flex;gap:4px;align-items:center">縫隙 <input type="number" min="0" max="50" step="1" style="width:48px"> px</label>';
        const g=bar.querySelector('input');g.value=S.lpGap||0;g.onchange=()=>{S.lpGap=Math.max(0,Math.min(50,+g.value||0));g.blur();};document.body.append(bar);}bar.style.display='flex';toast('即時上色：點線圍起來的區塊就會填色（做出來的是一般形狀）');}
    else{if(bar)bar.style.display='none';if(svg.style.cursor==='crosshair')svg.style.cursor='';}return v;};
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='lpaint'||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);
    if(e.altKey){const hit=[...S.objs].reverse().find(o=>o.lp&&V(o)&&(()=>{const b=aabb([o]);return p.x>=b.x&&p.y>=b.y&&p.x<=b.x+b.w&&p.y<=b.y+b.h;})());if(hit&&hit.fill){S.style.fill=hit.fill.c;const f=$('#oFill');if(f)f.value=hit.fill.c;toast('已吸到 '+hit.fill.c);}return;}
    /* 點到已經上過色的區塊＝換顏色 */
    try{const id=livePaint(p.x,p.y,{gap:S.lpGap||0});const nObj=S.objs.find(o=>o.id===id);const b=aabb([nObj]);
      const old=S.objs.find(o=>o!==nObj&&o.lp&&V(o)&&(()=>{const c=aabb([o]);return Math.abs(c.x-b.x)<1.5&&Math.abs(c.y-b.y)<1.5&&Math.abs(c.w-b.w)<1.5&&Math.abs(c.h-b.h)<1.5;})());
      if(old){old.fill={...old.fill,c:nObj.fill.c,t:'solid'};S.objs.splice(S.objs.indexOf(nObj),1);S.sel=[old.id];S._lbl='即時上色（換顏色）';}else{S.sel=[id];S._lbl='即時上色';}commit();}
    catch(er){toast(er.message);}},true);
})();

/* v149 線條箭頭（像專業向量軟體的外框面板「箭頭」，做法自己寫）：開放路徑的起點／終點加箭頭。
   o.stroke.as／o.stroke.ae＝種類（arrow 實心三角、open 開口、circle 圓點、square 方塊、bar 短橫槓、diamond 菱形），o.stroke.asz＝大小 %（預設 100）。
   箭頭是真的填色路徑（顏色跟線條一樣），畫面在 syncAp 後面多一個 path（點得到＝選到這條線），匯出 SVG／PNG／PDF 都是向量。
   箭頭尖端在路徑端點往外（線的末端藏在箭頭底下），大小跟線粗成比例。封閉路徑沒有箭頭。 */
var ARROWS=[['','無'],['arrow','實心箭頭'],['open','開口箭頭'],['circle','圓點'],['square','方塊'],['diamond','菱形'],['bar','短橫槓']];
function hasArrow(o){return o&&o.type==='path'&&o.stroke&&o.stroke.on&&(o.stroke.as||o.stroke.ae)&&o.subs&&o.subs.some(s=>!s.closed&&s.nodes.length>1);}
function arrowD(o){const st=o.stroke,w=Math.max(.5,st.w||1),k=(st.asz||100)/100,F=v=>R(v);let d='';
  const head=(kind,P,dx,dy)=>{const L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,nx=-uy,ny=ux,pt=(a,b)=>[P[0]+ux*a+nx*b,P[1]+uy*a+ny*b],poly=ps=>'M'+ps.map(p=>F(p[0])+' '+F(p[1])).join('L')+'Z';
    const len=Math.max(w*5,3)*k,half=Math.max(w*2.3,2)*k;
    if(kind==='arrow')return poly([pt(len,0),pt(-w*.2,half),pt(len*.15,0),pt(-w*.2,-half)]);
    if(kind==='open'){const t=Math.max(w*.9,.8),sn=Math.sin(Math.atan2(half,len))||.5,sh=t/sn,T=pt(w*.8,0),A1=pt(w*.8-len,half),A2=pt(w*.8-len,-half),bk=q=>[q[0]-ux*sh,q[1]-uy*sh];return poly([T,A1,bk(A1),bk(T),bk(A2),A2]);}
    if(kind==='circle'){const r=Math.max(w*1.6,1.5)*k,[cx,cy]=pt(r*.4,0);return`M${F(cx-r)} ${F(cy)}a${F(r)} ${F(r)} 0 1 0 ${F(r*2)} 0a${F(r)} ${F(r)} 0 1 0 ${F(-r*2)} 0Z`;}
    if(kind==='square'){const h=Math.max(w*1.5,1.5)*k;return poly([pt(-h*.6,h),pt(h*1.4,h),pt(h*1.4,-h),pt(-h*.6,-h)]);}
    if(kind==='diamond'){const h=Math.max(w*2,2)*k;return poly([pt(h*1.6,0),pt(h*.3,h),pt(-h,0),pt(h*.3,-h)]);}
    if(kind==='bar'){const h=Math.max(w*2.4,2.5)*k,t=Math.max(w*.55,.6);return poly([pt(-t,h),pt(t,h),pt(t,-h),pt(-t,-h)]);}return'';};
  const dirEnd=(n,m)=>{let hx=n.ix,hy=n.iy;if(hx==null||Math.hypot(n.x-hx,n.y-hy)<1e-3){hx=m.ox;hy=m.oy;}if(hx==null||Math.hypot(n.x-hx,n.y-hy)<1e-3){hx=m.x;hy=m.y;}return[n.x-hx,n.y-hy];};
  const dirStart=(n,m)=>{let hx=n.ox,hy=n.oy;if(hx==null||Math.hypot(n.x-hx,n.y-hy)<1e-3){hx=m.ix;hy=m.iy;}if(hx==null||Math.hypot(n.x-hx,n.y-hy)<1e-3){hx=m.x;hy=m.y;}return[n.x-hx,n.y-hy];};
  for(const s of o.subs){if(s.closed||s.nodes.length<2)continue;const N=s.nodes;
    if(st.ae){const[dx,dy]=dirEnd(N[N.length-1],N[N.length-2]);d+=head(st.ae,[N[N.length-1].x,N[N.length-1].y],dx,dy);}
    if(st.as){const[dx,dy]=dirStart(N[0],N[1]);d+=head(st.as,[N[0].x,N[0].y],dx,dy);}}
  return d;}
(function(){
  const _sa=syncAp;syncAp=function(o,e){_sa.apply(this,arguments);try{if(!hasArrow(o)||!V(o)||o.isMask||!e.parentNode)return;const{a}=spec(o),c=sv('path',{d:arrowD(o),fill:wpPaint(o),'data-id':o.id});
    if(o.opacity<1)c.setAttribute('opacity',o.opacity);if(a.transform)c.setAttribute('transform',a.transform);if(a.style)c.setAttribute('style',a.style);if(a.filter)c.setAttribute('filter',a.filter);
    e.parentNode.insertBefore(c,e.nextSibling);const L=apEls.get(o.id)||[];L.push(c);apEls.set(o.id,L);}catch(er){}};
  window.arrowUI=function(P,ap,p){if(!p.subs||!p.subs.some(s=>!s.closed))return;
    P.append(uiRow('箭頭',uiSelect(()=>p.stroke.as||'',v=>ap(x=>{x.stroke.as=v||undefined;if(v&&!x.stroke.on)x.stroke.on=true;}),ARROWS.map(([v,t])=>[v,'起點：'+t])),uiSelect(()=>p.stroke.ae||'',v=>ap(x=>{x.stroke.ae=v||undefined;if(v&&!x.stroke.on)x.stroke.on=true;}),ARROWS.map(([v,t])=>[v,'終點：'+t]))));
    if(p.stroke.as||p.stroke.ae)P.append(uiRow('箭頭大小',uiRange(()=>p.stroke.asz||100,v=>ap(x=>x.stroke.asz=v),30,400,5),uiBtn('⇄',()=>ap(x=>{const t=x.stroke.as;x.stroke.as=x.stroke.ae;x.stroke.ae=t;}),'起點和終點的箭頭對調')));};
  reg('stroke.arrow','線條箭頭：開放路徑的起點／終點加箭頭','start, end（'+ARROWS.map(x=>x[0]||'空白＝無').join('、')+'）, size（大小 %，預設 100）, objects（物件 id 陣列，預設選取的）',a=>{
    const list=(a.objects?a.objects.map(id=>S.objs.find(o=>o.id===+id)):selObjs()).filter(o=>o&&o.type==='path');if(!list.length)throw new Error('先選一條線（路徑）');const ok=v=>v==null||ARROWS.some(x=>x[0]===v);if(!ok(a.start)||!ok(a.end))throw new Error('沒有這種箭頭');
    list.forEach(o=>{o.stroke={...o.stroke};if(a.start!==undefined)o.stroke.as=a.start||undefined;if(a.end!==undefined)o.stroke.ae=a.end||undefined;if(a.size!=null)o.stroke.asz=clamp(+a.size,30,400);if(o.stroke.as||o.stroke.ae)o.stroke.on=true;});S._lbl='箭頭';return list.length;});
})();
/* v155 簡化路徑（像專業向量軟體的「簡化」）：錨點太多（影像描圖、筆刷、鉛筆畫出來的）時，用比較少的錨點畫出幾乎一樣的形狀。
   做法：每段曲線照原本的貝茲取樣（錨點一定在取樣裡），用 fitNodes（Schneider 擬合）重畫；開放路徑＝去程＋回程接成一圈擬合、再取去程那半。
   精確度 0-100 換成誤差（外框對角線的 0.04%～3%），轉角度數以上當尖角；「只用直線」＝道格拉斯-普克。 */
(function(){
  const bez=(a,b,t)=>{const m=1-t;return{x:m*m*m*a.x+3*m*m*t*a.ox+3*m*t*t*b.ix+t*t*t*b.x,y:m*m*m*a.y+3*m*m*t*a.oy+3*m*t*t*b.iy+t*t*t*b.y};};
  function samples(s,step){const n=s.nodes,segs=s.closed?n.length:n.length-1,out=[];
    for(let i=0;i<segs;i++){const a=n[i],b=n[(i+1)%n.length];const L=Math.hypot(a.ox-a.x,a.oy-a.y)+Math.hypot(b.ix-a.ox,b.iy-a.oy)+Math.hypot(b.x-b.ix,b.y-b.iy);const k=Math.max(1,Math.min(400,Math.ceil(L/step)));
      for(let j=0;j<k;j++)out.push(bez(a,b,j/k));}
    if(!s.closed&&n.length)out.push({x:n[n.length-1].x,y:n[n.length-1].y});return out;}
  function simplifySub(s,tol,deg,straight){const n=s.nodes;if(n.length<3)return s;const pts=samples(s,Math.max(.3,tol/2));
    if(straight){let q;if(s.closed)q=simplifyClosed(pts,tol);else q=simplify(pts,tol);if(q.length<(s.closed?3:2))return s;return{...s,nodes:q.map(p=>N(p.x,p.y))};}
    if(s.closed){const nd=fitNodes(pts,tol,deg);return nd.length>=2?{...s,nodes:nd}:s;}
    // 開放路徑：去程＋回程
    const back=pts.slice(1,-1).reverse(),loop=pts.concat(back);const nd=fitNodes(loop,tol,deg);if(nd.length<2)return s;
    const st=pts[0],en=pts[pts.length-1];let i0=0,best=1e18;nd.forEach((q,i)=>{const d=Math.hypot(q.x-st.x,q.y-st.y);if(d<best){best=d;i0=i;}});const rot=nd.slice(i0).concat(nd.slice(0,i0));
    let i1=1,b1=1e18;rot.forEach((q,i)=>{if(!i)return;const d=Math.hypot(q.x-en.x,q.y-en.y);if(d<b1){b1=d;i1=i;}});
    const out=rot.slice(0,i1+1).map(q=>({...q}));out[0].x=st.x;out[0].y=st.y;out[0].ix=st.x;out[0].iy=st.y;const L=out[out.length-1];L.x=en.x;L.y=en.y;L.ox=en.x;L.oy=en.y;out[0].t=L.t='c';
    return out.length>=2?{...s,nodes:out}:s;}
  const count=o=>(o.subs||[]).reduce((a,s)=>a+s.nodes.length,0);
  function tolOf(o,prec){const b=aabb([o]),d=Math.hypot(b.w,b.h)||100;const p=Math.max(0,Math.min(100,prec))/100;return d*(.03*Math.pow(.0004/.03,p));}
  function simplifyObj(o,opt){if(o.type!=='path'||!o.subs)return false;const tol=tolOf(o,opt.precision==null?60:+opt.precision),deg=opt.angle==null?40:+opt.angle;
    o.subs=o.subs.map(s=>simplifySub(s,tol,deg,!!opt.straight));return true;}
  window.aiSimplify=simplifyObj;
  function targets(ids){const l=ids?ids.map(byId).filter(Boolean):selObjs();return l.filter(o=>o.type==='path'&&!o.isMask&&!(o.locked));}
  reg('path.simplify','簡化路徑：用比較少的錨點畫出差不多的形狀','precision（0-100，越大越像原本，預設 60）, angle（轉角門檻度數，預設 40）, straight（true＝只用直線）, objects（id 陣列，不給＝選取的）',a=>{const l=targets(a.objects);if(!l.length)throw new Error('先選路徑（矩形、圓形、文字不用簡化）');
    const before=l.reduce((s,o)=>s+count(o),0);l.forEach(o=>simplifyObj(o,a));S._lbl='簡化路徑';const after=l.reduce((s,o)=>s+count(o),0);return{before,after};});
  // 面板：即時預覽、顯示錨點數，取消還原
  window.simplifyUI=function(){const l=targets();if(!l.length)return toast('先選要簡化的路徑（影像描圖、筆刷畫的最有用）');const orig=l.map(o=>clone(o)),before=l.reduce((s,o)=>s+count(o),0);
    document.querySelector('.smpPan')?.remove();const d=document.createElement('div');d.className='smpPan';d.style.cssText='position:fixed;right:300px;top:110px;z-index:60;width:300px;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:14px;padding:12px;color:var(--tx,#eee);font-size:13px;box-shadow:0 12px 40px #0008';
    d.innerHTML=`<h4 style="margin:0 0 8px">簡化路徑</h4><div style="display:flex;gap:6px;align-items:center;margin:6px 0"><label style="width:84px">曲線精確度</label><input type="range" min="0" max="100" value="60" data-k="precision" style="flex:1"><span>60</span></div>
<div style="display:flex;gap:6px;align-items:center;margin:6px 0"><label style="width:84px">轉角門檻</label><input type="range" min="5" max="120" value="40" data-k="angle" style="flex:1"><span>40°</span></div>
<label style="display:flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" data-k="straight"> 只用直線（變成折線）</label>
<div class="smpCnt" style="color:var(--mut,#999);margin:8px 0"></div><div style="display:flex;gap:6px;justify-content:flex-end"><button class="no">取消</button><button class="pri ok">確定</button></div>`;
    document.body.append(d);const o2={precision:60,angle:40,straight:false};let raf=0;
    const apply=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{l.forEach((o,i)=>{o.subs=clone(orig[i]).subs;simplifyObj(o,o2);});render(l);const after=l.reduce((s,o)=>s+count(o),0);d.querySelector('.smpCnt').textContent=`錨點 ${before} → ${after}（少了 ${before?Math.round((1-after/before)*100):0}%）`;});};
    d.querySelectorAll('input').forEach(i=>i.oninput=()=>{const k=i.dataset.k;o2[k]=i.type==='checkbox'?i.checked:+i.value;if(i.nextElementSibling&&i.type==='range')i.nextElementSibling.textContent=i.value+(k==='angle'?'°':'');apply();});
    const close=()=>{d.remove();removeEventListener('keydown',kd,true);};
    const kd=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();d.querySelector('.ok').click();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();d.querySelector('.no').click();}};addEventListener('keydown',kd,true);
    d.querySelector('.ok').onclick=()=>{close();S._lbl='簡化路徑';commit();buildProps();};
    d.querySelector('.no').onclick=()=>{close();l.forEach((o,i)=>{o.subs=orig[i].subs;});render();};apply();};
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(['簡化路徑（減少錨點）…','',()=>simplifyUI()]);
})();
/* v168 扭曲與變形（學 Illustrator「扭曲與變形」的做法）：縮攏／膨脹、粗糙、鋸齒、扭轉。直接改錨點（做完是一般路徑，要改要復原重做），文字先轉外框。
   pucker：錨點往中心、把手往外（amt -100～100，正＝膨脹、負＝縮攏）；rough：每段切成 detail 段、錨點隨機位移 size%（固定亂數，同一個 seed 每次一樣），smooth＝把手跟著動、corner＝尖角；
   zigzag：每段切成 ridges 份、錨點沿法線一左一右 size%；twist：繞中心旋轉，越靠中心轉越多（deg）。 */
(function(){
  const KINDS=[['pucker','縮攏／膨脹'],['rough','粗糙'],['zigzag','鋸齒'],['twist','扭轉']];
  const DEF={pucker:{amt:40},rough:{size:4,detail:6,pt:'smooth',seed:7},zigzag:{size:5,ridges:4,pt:'corner'},twist:{deg:60}};
  function bboxOf(ps){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>p.subs.forEach(s=>s.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x);y1=Math.max(y1,n.y);})));return{x0,y0,x1,y1,cx:(x0+x1)/2,cy:(y0+y1)/2,d:Math.hypot(x1-x0,y1-y0)||1};}
  const thirds=s=>warpSplit(s,1);
  function sharp(n){n.ix=n.x;n.iy=n.y;n.ox=n.x;n.oy=n.y;}
  function distortOne(p,kind,P,B,ri){const c=kind==='twist'||kind==='pucker'?bboxOf([p]):B;
    if(kind==='pucker'){const a=Math.max(-100,Math.min(100,+P.amt||0))/100;p.subs=p.subs.map(s=>{const t=thirds(s);t.nodes=t.nodes.map(n=>({x:n.x-(n.x-c.cx)*a,y:n.y-(n.y-c.cy)*a,ix:n.ix+(n.ix-c.cx)*a,iy:n.iy+(n.iy-c.cy)*a,ox:n.ox+(n.ox-c.cx)*a,oy:n.oy+(n.oy-c.cy)*a}));return t;});return p;}
    if(kind==='twist'){const A=(+P.deg||0)*Math.PI/180,R=c.d/2;const f=(x,y)=>{const dx=x-c.cx,dy=y-c.cy,r=Math.hypot(dx,dy),th=A*Math.max(0,1-r/R),co=Math.cos(th),si=Math.sin(th);return[c.cx+dx*co-dy*si,c.cy+dx*si+dy*co];};
      p.subs=p.subs.map(s=>{const t=warpSplit(s,s.nodes.length>40?2:4);return{closed:t.closed,nodes:t.nodes.map(n=>mapNode(n,f))};});return p;}
    const sz=Math.max(0,+P.size||0)/100*c.d*.5,smooth=P.pt==='smooth';
    if(kind==='rough'){const rnd=seeded(((+P.seed||7)*7919+ri*104729)>>>0||1),parts=Math.max(1,Math.min(40,Math.round(+P.detail||1)));
      p.subs=p.subs.map(s=>{const t=warpSplit(s,parts);t.nodes=t.nodes.map(n=>{const dx=(rnd()*2-1)*sz,dy=(rnd()*2-1)*sz,m={x:n.x+dx,y:n.y+dy,ix:n.ix+dx,iy:n.iy+dy,ox:n.ox+dx,oy:n.oy+dy};if(!smooth)sharp(m);return m;});return t;});return p;}
    if(kind==='zigzag'){const parts=Math.max(1,Math.min(60,Math.round(+P.ridges||1)))*2;
      p.subs=p.subs.map(s=>{const t=warpSplit(s,parts),N=t.nodes,n=N.length;const out=N.map((q,i)=>{const a=N[(i-1+n)%n],b=N[(i+1)%n];let tx,ty;if(!t.closed&&i===0){tx=b.x-q.x;ty=b.y-q.y;}else if(!t.closed&&i===n-1){tx=q.x-a.x;ty=q.y-a.y;}else{tx=b.x-a.x;ty=b.y-a.y;}
          const L=Math.hypot(tx,ty)||1,nx=-ty/L,ny=tx/L,sg=i%2?1:-1,dx=nx*sz*sg,dy=ny*sz*sg,m={x:q.x+dx,y:q.y+dy,ix:q.ix+dx,iy:q.iy+dy,ox:q.ox+dx,oy:q.oy+dy};if(!smooth)sharp(m);else{const h=L/6;m.ix=m.x-tx/L*h;m.iy=m.y-ty/L*h;m.ox=m.x+tx/L*h;m.oy=m.y+ty/L*h;}return m;});
        return{closed:t.closed,nodes:out};});return p;}
    return p;}
  function distortApply(objs,kind,P){const ps=objs.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length)throw new Error('選取的東西不能扭曲（圖片不行，文字會先轉外框）');const B=bboxOf(ps);return ps.map((p,i)=>distortOne({...p,subs:p.subs.map(s=>({closed:s.closed,nodes:s.nodes.map(n=>({...n}))}))},kind,P,B,i));}
  function apply(t,kind,P){const res=distortApply(t,kind,P);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});return res;}
  window.aiDistort=distortApply;window.aiDistortOne=distortOne;
  reg('object.distort','扭曲與變形：縮攏／膨脹、粗糙、鋸齒、扭轉（直接改錨點，文字會先轉外框）','kind（pucker／rough／zigzag／twist）, amount（pucker -100～100）, size（rough／zigzag，外框對角線 %）, detail（rough 每段幾份）, ridges（zigzag 每段幾個）, points（smooth／corner）, seed, angle（twist 度）',a=>{
    const k=a.kind||'pucker';if(!DEF[k])throw new Error('沒有這種扭曲');let t=warpTargets();if(!t.length)throw new Error('先選形狀或文字');t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);
    const P={...DEF[k]};if(a.amount!=null)P.amt=+a.amount;if(a.size!=null)P.size=+a.size;if(a.detail!=null)P.detail=+a.detail;if(a.ridges!=null)P.ridges=+a.ridges;if(a.points)P.pt=a.points;if(a.seed!=null)P.seed=+a.seed;if(a.angle!=null)P.deg=+a.angle;
    const r=apply(t,k,P);S._lbl=KINDS.find(x=>x[0]===k)[1];commit();return{objects:r.length,anchors:r.reduce((s,o)=>s+o.subs.reduce((u,q)=>u+q.nodes.length,0),0)};});
  function ui(){let t=warpTargets();if(!t.length)return toast('先選形狀或文字');const hasText=t.some(o=>o.type==='text');const before=S.objs.slice(),selB=[...S.sel];
    if(hasText){t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);}const orig=t.map(o=>clone(o));let K='pucker';const P=JSON.parse(JSON.stringify(DEF));
    const show=()=>{apply(orig,K,P[K]);render();};
    document.querySelector('.dsPan')?.remove();const pan=document.createElement('div');pan.className='dsPan';
    pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:280px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML='<b style="display:block;margin-bottom:6px">扭曲與變形</b>'+(hasText?'<div style="font-size:11px;color:var(--mut,#999);margin-bottom:6px">文字已先轉成外框（取消會還原成文字）</div>':'')+'<div class="dsK" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px"></div><div class="dsB"></div>';
    const kb=pan.querySelector('.dsK'),body=pan.querySelector('.dsB');let raf=0;const later=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;show();});};
    const slider=(lb,key,mn,mx)=>{const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;margin:4px 0';const s=document.createElement('span');s.textContent=lb;s.style.width='64px';const r=document.createElement('input');r.type='range';r.min=mn;r.max=mx;r.value=P[K][key];r.style.flex='1';const v=document.createElement('span');v.textContent=r.value;v.style.width='34px';r.oninput=()=>{P[K][key]=+r.value;v.textContent=r.value;later();};row.append(s,r,v);body.append(row);};
    const pts=()=>{const row=document.createElement('div');row.style.cssText='display:flex;gap:6px;margin:4px 0';[['smooth','圓滑'],['corner','尖角']].forEach(([v,n])=>{const b=document.createElement('button');b.textContent=n;b.classList.toggle('on',P[K].pt===v);b.onclick=()=>{P[K].pt=v;row.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));show();};row.append(b);});body.append(row);};
    const draw=()=>{body.textContent='';if(K==='pucker')slider('縮攏↔膨脹','amt',-100,100);if(K==='twist')slider('角度','deg',-720,720);
      if(K==='rough'){slider('大小（%）','size',0,30);slider('細節','detail',1,30);pts();const b=document.createElement('button');b.textContent='換一組隨機';b.onclick=()=>{P.rough.seed=(P.rough.seed*31+17)%100000;show();};body.append(b);}
      if(K==='zigzag'){slider('大小（%）','size',0,30);slider('每段幾個','ridges',1,30);pts();}};
    KINDS.forEach(([k,n])=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{K=k;kb.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));draw();show();};if(k===K)b.classList.add('on');kb.append(b);});
    const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:10px';const ok=document.createElement('button');ok.textContent='套用';ok.className='pri';const no=document.createElement('button');no.textContent='取消';
    no.onclick=()=>{S.objs=before;S.sel=selB;render();pan.remove();};ok.onclick=()=>{S._lbl=KINDS.find(x=>x[0]===K)[1];commit();pan.remove();toast('已套用，錨點可以再用直接選取工具調');};bt.append(no,ok);pan.append(bt);
    pan.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')no.click();if(e.key==='Enter')ok.click();});document.body.append(pan);draw();show();}
  window.aiDistortUI=ui;
  const m=MENUS.find(m=>m[0]==='效果');if(m){const i=m[1].findIndex(it=>it&&it[0].startsWith('彎曲'));m[1].splice(i>=0?i+1:m[1].length,0,['扭曲與變形（縮攏膨脹、粗糙、鋸齒、扭轉）…','',()=>ui()]);}
})();
/* v179 自由扭曲（像 Illustrator 的「任意扭曲」）：選形狀或文字（文字先轉外框），畫面上出現四個角，拖角＝整組照四邊形扭曲（投影變換，所以直線還是直的）；
   勾「透視」時拖一角，同一邊的另一角反方向動（左右拖＝上下那條邊、上下拖＝左右那條邊），做出透視。每段曲線先切成 3 小段再搬錨點和把手（warpSplit），結果是可以再編輯的路徑（不是即時效果）。Enter 套用、Esc 取消。 */
(function(){
  function homog(q){const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;let a,b,c,d,e,f,g=0,h=0;
    if(Math.abs(dx3)<1e-9&&Math.abs(dy3)<1e-9){a=x1-x0;b=x2-x1;c=x0;d=y1-y0;e=y2-y1;f=y0;}else{const det=dx1*dy2-dx2*dy1||1e-9;g=(dx3*dy2-dx2*dy3)/det;h=(dx1*dy3-dx3*dy1)/det;a=x1-x0+g*x1;b=x3-x0+h*x3;c=x0;d=y1-y0+g*y1;e=y3-y0+h*y3;f=y0;}
    return(u,v)=>{const w=g*u+h*v+1||1e-9;return[(a*u+b*v+c)/w,(d*u+e*v+f)/w];};}
  function bboxOf(ps){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>p.subs.forEach(s=>s.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x);y1=Math.max(y1,n.y);})));return{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};}
  function fdApply(objs,quad){const ps=objs.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length)throw new Error('選取的東西不能扭曲（圖片不行，文字會先轉外框）');const bx=bboxOf(ps),H=homog(quad),f=(x,y)=>H((x-bx.x)/bx.w,(y-bx.y)/bx.h);
    return ps.map(p=>{const n={...p,subs:p.subs.map(s=>warpSplit(s,s.nodes.length>60?1:3))};mapSubs(n,n,f);return n;});}
  window.aiFreeDistort=fdApply;
  const cornersOf=bx=>[[bx.x,bx.y],[bx.x+bx.w,bx.y],[bx.x+bx.w,bx.y+bx.h],[bx.x,bx.y+bx.h]];
  function prepTargets(){let t=warpTargets();if(!t.length)throw new Error('先選形狀或文字');return t;}
  reg('object.freeDistort','自由扭曲：把選取的形狀、文字照四個角扭曲（文字會先轉外框）','corners（[[x,y]×4] 畫布座標，左上、右上、右下、左下）或 tl、tr、br、bl（[dx,dy] 位移）',a=>{let t=prepTargets();t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);
    const ps=t.map(o=>warpPrep(o)).filter(Boolean),bx=bboxOf(ps);let q=cornersOf(bx);if(Array.isArray(a.corners)&&a.corners.length===4)q=a.corners.map(c=>[+c[0],+c[1]]);else['tl','tr','br','bl'].forEach((k,i)=>{if(Array.isArray(a[k]))q[i]=[q[i][0]+(+a[k][0]||0),q[i][1]+(+a[k][1]||0)];});
    if(q.some(c=>!isFinite(c[0])||!isFinite(c[1])))throw new Error('角的座標不對');const res=fdApply(t,q);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});S._lbl='自由扭曲';commit();return res.length;});
  let A=null;
  function ui(){if(A)return;let t;try{t=prepTargets();}catch(e){return toast(e.message);}const before=S.objs.slice(),selB=[...S.sel],hasText=t.some(o=>o.type==='text');
    if(hasText){t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);}const orig=t.map(o=>clone(o)),ps=orig.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length){S.objs=before;S.sel=selB;render();return toast('選取的東西不能扭曲');}
    const bx=bboxOf(ps),q0=cornersOf(bx);A={q:q0.map(c=>c.slice()),persp:false};
    const lay=document.createElement('div');lay.className='fdLay';lay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40';const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.style.cssText='position:absolute;inset:0;width:100%;height:100%;overflow:visible';const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');poly.setAttribute('fill','none');poly.setAttribute('stroke','#4da3ff');poly.setAttribute('stroke-width','1.5');poly.setAttribute('stroke-dasharray','6 4');sv.append(poly);lay.append(sv);
    const hs=[0,1,2,3].map(i=>{const h=document.createElement('div');h.style.cssText='position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;background:#fff;border:2px solid #4da3ff;border-radius:3px;pointer-events:auto;cursor:move;box-sizing:border-box';h.title='拖這個角扭曲（勾「透視」＝同一邊的另一角反方向動）';lay.append(h);return h;});
    const scr=c=>{const r=svg.getBoundingClientRect();return[r.left+S.panX+c[0]*S.zoom,r.top+S.panY+c[1]*S.zoom];};
    const place=()=>{const P=A.q.map(scr);poly.setAttribute('points',P.map(p=>p.join(',')).join(' '));hs.forEach((h,i)=>{h.style.left=P[i][0]+'px';h.style.top=P[i][1]+'px';});};
    let raf=0;const show=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;try{const res=fdApply(orig,A.q);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});render();}catch(e){}place();});};
    hs.forEach((h,i)=>{h.onpointerdown=e=>{e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);const s=toDoc(e),q=A.q.map(c=>c.slice());
      h.onpointermove=ev=>{const p=toDoc(ev);let dx=p.x-s.x,dy=p.y-s.y;A.q=q.map(c=>c.slice());A.q[i]=[q[i][0]+dx,q[i][1]+dy];
        if(A.persp||ev.ctrlKey&&ev.shiftKey&&ev.altKey){const hor=Math.abs(dx)>=Math.abs(dy),j=hor?(i<2?1-i:5-i):3-i;if(hor){A.q[i]=[q[i][0]+dx,q[i][1]];A.q[j]=[q[j][0]-dx,q[j][1]];}else{A.q[i]=[q[i][0],q[i][1]+dy];A.q[j]=[q[j][0],q[j][1]-dy];}}show();};
      h.onpointerup=()=>{h.onpointermove=null;};};});
    const pan=document.createElement('div');pan.className='fdPan';pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:240px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML='<b style="display:block;margin-bottom:6px">自由扭曲</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:6px">拖四個角。'+(hasText?'文字已先轉成外框（取消會還原）。':'')+'Enter 套用、Esc 取消。</div><label style="display:flex;gap:6px;align-items:center"><input type=checkbox class=fdP>透視（同一邊的另一角反方向動）</label><div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class=fdR>重設</button><button class=fdN>取消</button><button class="fdO pri">套用</button></div>';
    document.body.append(lay,pan);pan.querySelector('.fdP').onchange=e=>{A.persp=e.target.checked;e.target.blur();};
    const end=ok=>{removeEventListener('keydown',kd,true);lay.remove();pan.remove();if(ok){S._lbl='自由扭曲';commit();toast('已扭曲，錨點可以再用直接選取工具調');}else{S.objs=before;S.sel=selB;render();}A=null;window.__fdPlace=null;overlay.style.visibility='';};
    pan.querySelector('.fdR').onclick=()=>{A.q=q0.map(c=>c.slice());show();};pan.querySelector('.fdN').onclick=()=>end(false);pan.querySelector('.fdO').onclick=()=>end(true);
    const kd=e=>{if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();end(true);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false);}};addEventListener('keydown',kd,true);
    window.__fdPlace=place;place();}
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(window.__fdPlace)__fdPlace();return x;};
  window.aiFreeDistortUI=ui;
  const m=MENUS.find(m=>m[0]==='效果');if(m){const i=m[1].findIndex(it=>it&&it[0].startsWith('彎曲'));m[1].splice(i>=0?i+1:m[1].length,0,['自由扭曲（拖四個角、透視）…','',()=>ui()]);}
})();
/* v182 不透明度遮色片（像向量軟體「透明度」面板的不透明度遮色片）：選 2 個以上，最上面的那個（形狀、路徑或圖片）變成遮色片，
   它的明暗決定下面東西的透明度：白＝完全看得到、黑＝看不到、灰＝半透明（所以放一個白到黑的漸層＝慢慢淡出、放一張照片＝照片明暗變透明度）。
   跟剪裁遮色片共用 isMask／clipBy（遮色片物件多一個 `om:{clip,inv}`），畫面和 SVG 用 <mask>（同一個 id c{遮色片 id}，所以只換屬性名字）。
   clip＝遮色片外面看不到（預設，跟剪裁一樣）；inv＝反轉（黑＝看得到）。匯出 PDF 時這些物件會變成圖片（跟剪裁、濾鏡一樣）。 */
(function(){
  const _cd=clipDef;clipDef=function(o){if(!o.om)return _cd.apply(this,arguments);const{tag,a}=spec(o);const b={...a};delete b['clip-path'];delete b.mask;delete b['pointer-events'];delete b['data-id'];if(o.type==='image')b.href=o.href;
    const at=Object.keys(b).map(k=>`${k}="${esc(b[k])}"`).join(' '),clip=o.om.clip!==false,inv=!!o.om.inv,big='x="-100000" y="-100000" width="200000" height="200000"';
    return`<mask id="c${o.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" ${big} style="mask-type:luminance">${clip===inv?`<rect ${big} fill="#fff"/>`:''}${inv?`<filter id="omi${o.id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0"/></filter><g filter="url(#omi${o.id})">`:'<g>'}<${tag} ${at}/></g></mask>`;};
  function make(opt){opt=opt||{};const list=selObjs();if(list.length<2)throw new Error('請選 2 個以上：最上面的會變成遮色片（白＝看得到、黑＝看不到）');const m=list[list.length-1];
    if(m.type==='text')throw new Error('最上面要是形狀、路徑或圖片（文字請先轉成外框）');if(list.some(o=>o.isMask&&o!==m)||list.some(o=>o.clipBy))throw new Error('選取的東西已經有遮色片，先釋放');
    const g=uid++;m.isMask=true;m.om={clip:opt.clip!==false,inv:!!opt.inv};delete m.clipBy;list.forEach(o=>{o.g=g;if(o!==m)o.clipBy=m.id;});S._lbl='不透明度遮色片';commit();return{mask:m.id,objects:list.length-1};}
  function maskOfSel(){const list=selObjs();let m=list.find(o=>o.isMask&&o.om);if(!m){const c=list.find(o=>o.clipBy);const k=c&&byId(c.clipBy);if(k&&k.om)m=k;}return m||null;}
  function set(opt){const m=maskOfSel();if(!m)throw new Error('選取的東西沒有不透明度遮色片');m.om={...m.om};if(opt.clip!=null)m.om.clip=!!opt.clip;if(opt.inv!=null)m.om.inv=!!opt.inv;S._lbl='不透明度遮色片設定';commit();return{...m.om};}
  window.aiOpacityMask={make,set,maskOfSel};
  reg('mask.opacity','不透明度遮色片：最上面物件的明暗決定下面東西的透明度（白看得到、黑看不到）','objects（id 陣列，不給＝目前選取）, clip（遮色片外面看不到，預設 true）, invert（反轉）',a=>{if(Array.isArray(a.objects))S.sel=a.objects.map(Number);return make({clip:a.clip,inv:a.invert});});
  reg('mask.opacitySet','改不透明度遮色片的設定','clip, invert',a=>set({clip:a.clip,inv:a.invert}));
  reg('mask.opacityRelease','釋放不透明度遮色片（遮色片變回一般物件）','',()=>{if(!maskOfSel())throw new Error('選取的東西沒有不透明度遮色片');releaseClip();});
  const run=f=>()=>{try{f();}catch(e){toast(e.message);}};
  const M=MENUS.find(m=>m[0]==='物件');if(M){const i=M[1].findIndex(it=>it&&/剪裁遮色片|只顯示/.test(it[0]));M[1].splice(i>=0?i+1:M[1].length,0,['不透明度遮色片（最上面的明暗＝透明度）','',run(()=>{make();toast('已建立：遮色片白的地方看得到、黑的地方看不到，灰的半透明');})]);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const list=selObjs();if(!list.length)return;const P=$('#props'),m=maskOfSel();const box=el('div');
    if(m){box.append(el('h4','','不透明度遮色片'));const chk=(t,v,f)=>{const c=el('input');c.type='checkbox';c.checked=v;c.onchange=()=>{try{f(c.checked);}catch(e){toast(e.message);}c.blur();};const lb=el('label');lb.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0';lb.append(c,document.createTextNode(t));return lb;};
      box.append(chk('遮色片外面看不到（剪裁）',m.om.clip!==false,v=>set({clip:v})),chk('反轉（黑的地方看得到）',!!m.om.inv,v=>set({inv:v})));const b=el('div','btns');b.append(uiBtn('釋放',run(()=>releaseClip())));box.append(b);
      const t=el('div');t.style.cssText='font-size:11px;color:var(--mut,#999)';t.textContent='遮色片白＝看得到、黑＝看不到、灰＝半透明。要改遮色片的形狀或漸層，在圖層面板點「遮」那一列。';box.append(t);}
    else if(list.length>=2&&!list.some(o=>o.isMask||o.clipBy)&&list[list.length-1].type!=='text'){box.append(el('h4','','不透明度遮色片'));const b=el('div','btns');b.append(uiBtn('最上面的明暗變成透明度',run(()=>{make();toast('已建立：遮色片白的地方看得到、黑的地方看不到');}),'例如上面放白到黑的漸層＝慢慢淡出'));box.append(b);}
    else return;const h=[...P.querySelectorAll('h4')].find(x=>x.textContent==='剪裁遮色片');if(h){let n=h.nextSibling;while(n&&n.tagName!=='H4')n=n.nextSibling;P.insertBefore(box,n||null);}else P.append(box);};
})();
/* v188 點滴筆刷（像向量軟體的 Blob Brush）：筆刷種類選「點滴」＝均勻粗細的一筆，畫完跟「碰到的、同一個圖層、同顏色、只有填色沒有外框」的形狀自動合併成一個形狀
   （所以塗好幾筆會變成一整塊，可以像畫圖一樣塗出 Logo、插畫的色塊），用 shared/pathbool.js 的聯集（圍出洞也可以繼續合併）。 */
(function(){
  const sameC=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();
  const near=(A,B)=>!(A.x+A.w<B.x||B.x+B.w<A.x||A.y+A.h<B.y||B.y+B.h<A.y);
  function merge(o){if(!o)return o;const c=o.fill&&o.fill.c,A0=aabb([o]),P=boolShape(o);if(!P)return o;
    const cands=S.objs.filter(q=>q!==o&&q.type==='path'&&V(q)&&!Lk(q)&&(q.L||null)===(o.L||null)&&q.fill&&q.fill.t==='solid'&&sameC(q.fill.c,c)&&!(q.stroke&&q.stroke.on)&&!q.isMask&&!q.clipBy&&!q.g&&near(A0,aabb([q])));
    const used=[],Q=[];for(const q of cands){const s=boolShape(q);if(s&&rabyBool.make([P,s]).run(z=>z[0]&&z[1]).length){used.push(q);Q.push(s);}}/* 有碰到的才合併 */
    if(!used.length)return o;const n=loopsToObj(o,rabyBool.make([P,...Q]).run(z=>z.some(Boolean)),'點滴');const ids=new Set([o.id,...used.map(q=>q.id)]);const at=Math.min(...S.objs.map((q,i)=>ids.has(q.id)?i:1e9));
    S.objs=S.objs.filter(q=>!ids.has(q.id));S.objs.splice(Math.min(at,S.objs.length),0,n);S.sel=[n.id];return n;}
  const _mb=makeBrush;makeBrush=function(pts){if(S.bkind!=='blob')return _mb.apply(this,arguments);S.bkind='uniform';let o;try{o=_mb.apply(this,arguments);}finally{S.bkind='blob';}if(o)o.name=autoName('點滴');return merge(o);};
  window.aiBlobMerge=merge;
})();
/* v194 線條工具組（像向量軟體的弧線、螺旋、矩形格線、放射網格工具，做法自己寫）：工具 `lineg`（Shift+\），上方小條選種類和數值，在畫面上拖一下就畫。
   弧線＝四分之一橢圓（凸／凹、可封閉成扇形）；螺旋＝阿基米德螺旋（每 45° 一段貝茲，用切線算把手，所以是平滑曲線）；矩形格線＝外框＋橫直線；放射網格＝同心橢圓＋放射線。格線兩種做出來是群組。Shift＝正方／正圓。 */
(function(){
  const P=Object.assign({k:'spiral',turns:4,cw:true,convex:true,closed:false,rows:5,cols:5,frame:true,rings:4,spokes:8},(()=>{try{return JSON.parse(localStorage.getItem('raby_ai_lineg')||'{}');}catch(e){return{};}})());
  const save=()=>{try{localStorage.setItem('raby_ai_lineg',JSON.stringify(P));}catch(e){}};
  const KN={arc:'弧線',spiral:'螺旋',grid:'矩形格線',polar:'放射網格'};
  const pathO=(subs,name,fill)=>{const o=newObj('path',{subs});if(!fill)o.fill.t='none';o.stroke.on=true;if(!(o.stroke.w>0))o.stroke.w=1;o.name=autoName(name);return o;};
  const seg=(a,b)=>({closed:false,nodes:[N(a[0],a[1]),N(b[0],b[1])]});
  function ellNodes(cx,cy,rx,ry){const k=.5523;return[{x:cx+rx,y:cy,ix:cx+rx,iy:cy-k*ry,ox:cx+rx,oy:cy+k*ry,t:'s'},{x:cx,y:cy+ry,ix:cx+k*rx,iy:cy+ry,ox:cx-k*rx,oy:cy+ry,t:'s'},{x:cx-rx,y:cy,ix:cx-rx,iy:cy+k*ry,ox:cx-rx,oy:cy-k*ry,t:'s'},{x:cx,y:cy-ry,ix:cx-k*rx,iy:cy-ry,ox:cx+k*rx,oy:cy-ry,t:'s'}];}
  function build(k,x0,y0,x1,y1,o){o=Object.assign({},P,o||{});const w=x1-x0,h=y1-y0;
    if(k==='arc'){const kk=.5523,A=[x0,y1],B=[x1,y0];const n1=N(A[0],A[1]),n2=N(B[0],B[1]);
      if(o.convex){n1.ox=A[0];n1.oy=A[1]-kk*h;n2.ix=B[0]-kk*w;n2.iy=B[1];}else{n1.ox=A[0]+kk*w;n1.oy=A[1];n2.ix=B[0];n2.iy=B[1]+kk*h;}
      const nodes=[n1,n2];if(o.closed)nodes.push(N(o.convex?x1:x0,o.convex?y1:y0));return[pathO([{closed:!!o.closed,nodes}],'弧線',!!o.closed)];}
    if(k==='spiral'){const cx=x0,cy=y0,R=Math.hypot(w,h)||1,a0=Math.atan2(h,w),T=Math.max(.25,Math.min(30,+o.turns||4))*Math.PI*2,dir=o.cw?1:-1,st=Math.PI/4,n=Math.ceil(T/st),b=R/T;
      const pt=th=>{const r=b*th,a=a0-dir*(T-th);return[cx+r*Math.cos(a),cy+r*Math.sin(a)];},der=th=>{const r=b*th,a=a0-dir*(T-th);return[b*Math.cos(a)-r*Math.sin(a)*dir,b*Math.sin(a)+r*Math.cos(a)*dir];};
      const nodes=[];for(let i=0;i<=n;i++){const th=Math.min(T,i*st),p=pt(th),d=der(th),dt=st/3;nodes.push({x:p[0],y:p[1],ix:p[0]-d[0]*dt,iy:p[1]-d[1]*dt,ox:p[0]+d[0]*dt,oy:p[1]+d[1]*dt,t:'s'});}
      nodes[0].ix=nodes[0].x;nodes[0].iy=nodes[0].y;return[pathO([{closed:false,nodes}],'螺旋')];}
    if(k==='grid'){const L=Math.min(x0,x1),T0=Math.min(y0,y1),W=Math.abs(w),H=Math.abs(h),rows=Math.max(0,Math.min(100,o.rows|0)),cols=Math.max(0,Math.min(100,o.cols|0)),out=[];
      if(o.frame){const f=newObj('rect',{x:L,y:T0,w:W,h:H});f.fill.t='none';f.stroke.on=true;if(!(f.stroke.w>0))f.stroke.w=1;f.name='格線外框 '+f.id;out.push(f);}
      const subs=[];for(let i=1;i<=rows;i++){const y=T0+H*i/(rows+1);subs.push(seg([L,y],[L+W,y]));}for(let i=1;i<=cols;i++){const x=L+W*i/(cols+1);subs.push(seg([x,T0],[x,T0+H]));}
      if(subs.length)out.push(pathO(subs,'格線'));const g=uid++;out.forEach(q=>q.g=g);return out;}
    if(k==='polar'){const cx=(x0+x1)/2,cy=(y0+y1)/2,rx=Math.abs(w)/2,ry=Math.abs(h)/2,rings=Math.max(1,Math.min(60,o.rings|0)),sp=Math.max(0,Math.min(120,o.spokes|0)),out=[];
      for(let i=1;i<=rings;i++){const e=newObj('ellipse',{cx,cy,rx:rx*i/rings,ry:ry*i/rings});e.fill.t='none';e.stroke.on=true;if(!(e.stroke.w>0))e.stroke.w=1;e.name='同心圓 '+e.id;out.push(e);}
      if(sp){const subs=[];for(let i=0;i<sp;i++){const a=-Math.PI/2+i*Math.PI*2/sp;subs.push(seg([cx,cy],[cx+rx*Math.cos(a),cy+ry*Math.sin(a)]));}out.push(pathO(subs,'放射線'));}
      const g=uid++;out.forEach(q=>q.g=g);return out;}
    throw new Error('沒有這種：'+k);}
  function place(objs){S.objs.push(...objs);S.sel=objs.map(o=>o.id);return objs;}
  /* 工具按鈕 */
  const ic='<path d="M10 10c1 0 1.6.8 1.6 1.7 0 1.6-1.5 2.6-3 2.6-2.2 0-3.8-1.9-3.8-4.1 0-3 2.5-5.3 5.4-5.3 3.8 0 6.3 3 6.3 6.6"/>';
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="line"]');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>線條組</span>';
    b.dataset.t='lineg';b.title='弧線、螺旋、矩形格線、放射網格 (Shift+\\)';b.setAttribute('aria-label',b.title);b.append(el('i','kb','Shift+\\'));b.onclick=()=>setTool('lineg');after?after.after(b):tb.append(b);}
  Object.assign(LABEL,{lineg:'線條組'});Object.assign(HINTS,{lineg:'拖一下畫出弧線／螺旋／格線（上方小條選種類和數量）；Shift＝正方、正圓'});
  let bar=null;function showBar(){if(bar)bar.remove();bar=el('div','lgBar');bar.style.cssText='position:fixed;top:96px;left:50%;transform:translateX(-50%);z-index:30;display:flex;gap:8px;align-items:center;padding:6px 10px;border-radius:12px;background:var(--panel,#222);border:1px solid var(--line,#444);font-size:12px';
    const ks=el('select');Object.entries(KN).forEach(([v,t])=>ks.append(new Option(t,v)));ks.value=P.k;ks.onchange=()=>{P.k=ks.value;save();ks.blur();showBar();};bar.append(ks);
    const num=(lab,key,lo,hi,stp)=>{const l=el('label');const i=el('input');i.type='number';i.min=lo;i.max=hi;i.step=stp||1;i.value=P[key];i.style.width='52px';i.oninput=()=>{P[key]=Math.max(lo,Math.min(hi,+i.value||lo));save();};i.onchange=()=>i.blur();l.append(lab,' ',i);return l;};
    const ck=(lab,key)=>{const l=el('label');const i=el('input');i.type='checkbox';i.checked=!!P[key];i.onchange=()=>{P[key]=i.checked;save();i.blur();};l.append(i,lab);return l;};
    if(P.k==='spiral')bar.append(num('圈數','turns',.25,30,.25),ck('順時針','cw'));
    if(P.k==='arc')bar.append(ck('往外凸','convex'),ck('封閉（扇形）','closed'));
    if(P.k==='grid')bar.append(num('橫線','rows',0,100),num('直線','cols',0,100),ck('外框','frame'));
    if(P.k==='polar')bar.append(num('同心圓','rings',1,60),num('放射線','spokes',0,120));
    document.body.append(bar);}
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);if(t==='lineg')showBar();else if(bar){bar.remove();bar=null;}};
  let D=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='lineg'||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const p=toDoc(e);D={p0:p,objs:[]};},true);
  const box=(p,e)=>{let w=p.x-D.p0.x,h=p.y-D.p0.y;if(e.shiftKey&&P.k!=='spiral'){const m=Math.max(Math.abs(w),Math.abs(h));w=Math.sign(w||1)*m;h=Math.sign(h||1)*m;}return[D.p0.x,D.p0.y,D.p0.x+w,D.p0.y+h];};
  svg.addEventListener('pointermove',e=>{if(!D)return;e.stopImmediatePropagation();const ids=new Set(D.objs.map(o=>o.id));S.objs=S.objs.filter(o=>!ids.has(o.id));const b=box(toDoc(e),e);if(Math.abs(b[2]-b[0])+Math.abs(b[3]-b[1])<2)return;D.objs=place(build(P.k,...b));render();},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;if(!d.objs.length){const s=Math.round(S.doc.w/6);place(P.k==='spiral'?build('spiral',d.p0.x,d.p0.y,d.p0.x+s/2,d.p0.y):build(P.k,d.p0.x,d.p0.y,d.p0.x+s,d.p0.y+s));}
    S._lbl=KN[P.k];commit();render();buildProps&&buildProps();},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='|'||e.key==='\\')){e.preventDefault();e.stopImmediatePropagation();setTool('lineg');}},true);
  reg('shape.lines','畫弧線、螺旋、矩形格線、放射網格','kind（arc、spiral、grid、polar）, x, y, w, h（畫布座標；螺旋＝中心 x,y、半徑 w）, turns, cw, convex, closed, rows, cols, frame, rings, spokes',a=>{a=a||{};const k=a.kind||'spiral',b=typeof curBoard==='function'?curBoard():{x:0,y:0,w:S.doc.w,h:S.doc.h};
    const x=a.x!=null?+a.x:b.x+b.w*.25,y=a.y!=null?+a.y:b.y+b.h*.25,w=a.w!=null?+a.w:b.w*.5,h=a.h!=null?+a.h:k==='spiral'?0:w;
    const objs=k==='spiral'?build(k,x,y,x+w,y,a):build(k,x,y,x+w,y+h,a);place(objs);S._lbl=KN[k];return objs.map(o=>o.id);});
  window.aiLineGroup={build};
})();
/* v200 自由漸層（像向量軟體的「任意形狀漸層」，做法自己寫）：fill={t:'free',fp:[[u,v,'#色碼']…],fs 擴散 0.15-1.2,c}（u,v＝物件外框裡 0-1 的位置）。
   畫法：每一點的顏色用高斯權重 exp(-(d/σ)²) 平均（σ＝fs，距離照外框長寬比修正），在 160 格的小畫布算好當 PNG，gradDefs 包一層輸出
   <pattern patternContentUnits="objectBoundingBox">＋<image>，所以畫面、SVG、PNG 都一樣；匯出 PDF 時跟其他漸層一樣變圖片。
   操作：選取工具選到自由漸層物件時，畫面上有圓點：拖＝移動、點＝選這點（右邊改顏色）、Alt 點形狀裡面＝加一點（取那裡目前的顏色）、選了點按 Delete＝刪點。 */
(function(){
  const CACHE=new Map();
  const hsl=(hex,dh,dl)=>{let[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,l=(mx+mn)/2,sa=0;if(mx!==mn){const d=mx-mn;sa=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;}
    h=(h+dh+360)%360;l=Math.max(.08,Math.min(.92,l+dl));sa=Math.max(sa,.45);const f=n=>{const k=(n+h/30)%12,a=sa*Math.min(l,1-l);return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))));};return'#'+[f(0),f(8),f(4)].map(v=>v.toString(16).padStart(2,'0')).join('');};
  function defPts(o){const c=/^#[0-9a-f]{6}$/i.test(o.fill.c)?o.fill.c:'#ff5a8a';return[[.18,.2,c],[.85,.18,hsl(c,40,.1)],[.2,.85,hsl(c,-50,-.05)],[.82,.82,hsl(c,110,.15)]];}
  const pts=o=>o.fill.fp&&o.fill.fp.length?o.fill.fp:(o.fill.fp=defPts(o));
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  function colorAt(P,sg,ar,u,v){let W=0,r=0,g=0,b=0;for(const p of P){const du=(u-p[0])*ar[0],dv=(v-p[1])*ar[1],w=Math.exp(-(du*du+dv*dv)/(sg*sg))+1e-9;const c=rgb(p[2]);r+=w*c[0];g+=w*c[1];b+=w*c[2];W+=w;}return[r/W,g/W,b/W];}
  function raster(o,bw,bh){const P=pts(o),sg=Math.max(.15,Math.min(1.2,o.fill.fs||.45)),M=Math.max(bw,bh)||1,ar=[(bw||1)/M,(bh||1)/M],k=JSON.stringify([P,sg,ar.map(v=>+v.toFixed(2))]);
    if(CACHE.has(k))return CACHE.get(k);const N=160,w=Math.max(8,Math.round(N*ar[0])),h=Math.max(8,Math.round(N*ar[1])),cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d'),id=x.createImageData(w,h),d=id.data;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){const c=colorAt(P,sg,ar,(i+.5)/w,(j+.5)/h),q=(j*w+i)*4;d[q]=c[0];d[q+1]=c[1];d[q+2]=c[2];d[q+3]=255;}x.putImageData(id,0,0);const u=cv.toDataURL('image/png');if(CACHE.size>200)CACHE.clear();CACHE.set(k,u);return u;}
  const _gd=gradDefs;gradDefs=function(){let s=_gd.apply(this,arguments);for(const o of S.objs){if(!V(o)||o.type==='image'||!o.fill||o.fill.t!=='free')continue;const b=boxOf(o);
      s+=`<pattern id="g${o.id}" patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1"><image href="${raster(o,b.w,b.h)}" x="0" y="0" width="1" height="1" preserveAspectRatio="none"/></pattern>`;}return s;};
  window.rabyMeshOf=id=>{const m=/^g(\d+)$/.exec(id),o=m&&S.objs.find(x=>x.id===+m[1]);if(!o||!o.fill||o.fill.t!=='free')return null;const b=boxOf(o),M=Math.max(b.w,b.h)||1,ar=[(b.w||1)/M,(b.h||1)/M],P=pts(o),sg=Math.max(.15,Math.min(1.2,o.fill.fs||.45)),n=48,p=[];for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)p.push(i/n,j/n,...colorAt(P,sg,ar,i/n,j/n));return{cols:n+1,p};};
  const elOf=o=>content.querySelector(`[data-id="${o.id}"]`);
  function toDoc(o,u,v){const e=elOf(o);if(!e)return null;const bb=e.getBBox(),p=svg.createSVGPoint();p.x=bb.x+u*bb.width;p.y=bb.y+v*bb.height;const m=overlay.getScreenCTM().inverse().multiply(e.getScreenCTM());return p.matrixTransform(m);}
  function toUV(o,cx,cy){const e=elOf(o);if(!e)return null;const bb=e.getBBox(),p=svg.createSVGPoint();p.x=cx;p.y=cy;const q=p.matrixTransform(e.getScreenCTM().inverse());return[(q.x-bb.x)/(bb.width||1),(q.y-bb.y)/(bb.height||1)];}
  const target=()=>{const l=selObjs();return l.length===1&&l[0].fill&&l[0].fill.t==='free'&&(S.tool==='select'||S.tool==='direct')?l[0]:null;};
  S.fpSel=-1;
  const _ov=drawOverlay;drawOverlay=function(){const r=_ov.apply(this,arguments);const o=target();if(!o)return r;const u=1/S.zoom;pts(o).forEach((p,i)=>{const q=toDoc(o,p[0],p[1]);if(!q)return;
      overlay.append(sv('circle',{cx:q.x,cy:q.y,r:7*u,fill:p[2],stroke:i===S.fpSel?'#4da3ff':'#ffffff','stroke-width':(i===S.fpSel?3:2)*u,'pointer-events':'none'}));overlay.append(sv('circle',{cx:q.x,cy:q.y,r:8.5*u,fill:'none',stroke:'#0006','stroke-width':u,'pointer-events':'none'}));});return r;};
  function hitPt(o,e){const P=pts(o);for(let i=P.length-1;i>=0;i--){const q=toDoc(o,P[i][0],P[i][1]);if(!q)continue;const p=svg.createSVGPoint();p.x=q.x;p.y=q.y;const s=p.matrixTransform(overlay.getScreenCTM());if(Math.hypot(s.x-e.clientX,s.y-e.clientY)<11)return i;}return -1;}
  svg.addEventListener('pointerdown',e=>{const o=target();if(!o||e.button!==0)return;const i=hitPt(o,e);
    if(i<0){if(e.altKey&&e.target.closest&&e.target.closest(`[data-id="${o.id}"]`)){const uv=toUV(o,e.clientX,e.clientY);if(!uv)return;const b=boxOf(o),M=Math.max(b.w,b.h)||1,c=colorAt(pts(o),o.fill.fs||.45,[b.w/M,b.h/M],uv[0],uv[1]);
        const hx='#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');o.fill={...o.fill,fp:[...pts(o),[uv[0],uv[1],hx]]};S.fpSel=o.fill.fp.length-1;S._lbl='自由漸層加一點';commit();render();buildProps();e.stopPropagation();e.preventDefault();}return;}
    e.stopPropagation();e.preventDefault();S.fpSel=i;let moved=false;const mv=ev=>{const uv=toUV(o,ev.clientX,ev.clientY);if(!uv)return;moved=true;const P=pts(o).map(p=>p.slice());P[i][0]=Math.max(0,Math.min(1,uv[0]));P[i][1]=Math.max(0,Math.min(1,uv[1]));o.fill={...o.fill,fp:P};render();};
    const up=()=>{window.removeEventListener('pointermove',mv,true);window.removeEventListener('pointerup',up,true);if(moved){S._lbl='移動自由漸層的點';commit();}render();buildProps();};
    window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);render();buildProps();},true);
  document.addEventListener('keydown',e=>{if((e.key==='Delete'||e.key==='Backspace')&&S.fpSel>=0){const o=target();if(!o||/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||''))return;const P=pts(o);if(P.length<=2){toast('自由漸層至少要 2 個點');e.stopPropagation();e.preventDefault();return;}
      o.fill={...o.fill,fp:P.filter((_,k)=>k!==S.fpSel)};S.fpSel=-1;S._lbl='刪除自由漸層的點';commit();render();buildProps();e.stopPropagation();e.preventDefault();}},true);
  function setFree(objs,a){let n=0;for(const o of objs){if(o.type==='image'||o.type==='text'&&false)continue;if(a.off){if(o.fill.t==='free'){o.fill={...o.fill,t:'solid',c:pts(o)[0][2]};n++;}continue;}
      const P=Array.isArray(a.points)?a.points.map(p=>[Math.max(0,Math.min(1,+p[0])),Math.max(0,Math.min(1,+p[1])),/^#[0-9a-f]{6}$/i.test(p[2])?p[2]:'#000000']):null;if(P&&P.length<2)throw new Error('至少要 2 個點');
      o.fill={...o.fill,t:'free',fp:P||(o.fill.t==='free'?pts(o):defPts(o)),fs:a.spread!=null?Math.max(.15,Math.min(1.2,+a.spread)):(o.fill.fs||.45)};n++;}return n;}
  reg('fill.freeform','自由漸層：用幾個顏色點在形狀裡自由混色','points（[[u,v,"#色碼"]…]，u v 是外框裡 0-1 的位置，不給＝自動配 4 個）, spread（擴散 0.15-1.2，預設 0.45）, off（true＝改回單色）, objects（id 陣列，預設選取）',a=>{const objs=Array.isArray(a.objects)?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):selObjs();
    const n=setFree(objs,a);if(!n)throw new Error('沒有選到可以填色的物件');S._lbl=a.off?'拿掉自由漸層':'自由漸層';commit();render();buildProps();return objs.map(o=>({id:o.id,points:o.fill.fp,spread:o.fill.fs}));});
  window.aiFree={raster,colorAt,pts};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=selObjs().filter(o=>o.type!=='image');if(!l.length)return;const o=l[0],P0=$('#props');if(o.fill.t!=='free'){S.fpSel=-1;return;}pts(o);
    const box=el('div');box.append(el('h4','','自由漸層'));const row=el('div');row.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:4px 0';
    pts(o).forEach((p,i)=>{const c=el('input');c.type='color';c.value=p[2];c.title='第 '+(i+1)+' 點（畫面上拖圓點移動）';c.style.cssText='width:30px;height:24px;border-radius:6px;'+(i===S.fpSel?'outline:2px solid #4da3ff':'');
      c.addEventListener('pointerdown',()=>{S.fpSel=i;drawOverlay();});c.oninput=()=>{const P=pts(o).map(q=>q.slice());P[i][2]=c.value;o.fill={...o.fill,fp:P};render();};c.onchange=()=>{S._lbl='改自由漸層顏色';commit();};row.append(c);});
    box.append(row);const r=el('input');r.type='range';r.min=15;r.max=120;r.value=Math.round((o.fill.fs||.45)*100);r.oninput=()=>{l.forEach(x=>{if(x.fill.t==='free')x.fill={...x.fill,fs:+r.value/100};});render();};r.onchange=()=>{S._lbl='自由漸層擴散';commit();r.blur();};box.append(uiRow('擴散',r));
    const t=el('div','',S.tool==='select'||S.tool==='direct'?'拖畫面上的圓點移動；Alt 點形狀裡面加一點；選了點按 Delete 刪掉':'切到選取工具（V）就能拖圓點');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0 6px';box.append(t);
    const bb=el('div','btns');bb.append(uiBtn('改回單色',()=>runCmd('fill.freeform',{off:true})));if(S.fpSel>=0&&pts(o).length>2)bb.append(uiBtn('刪掉選的點',()=>{o.fill={...o.fill,fp:pts(o).filter((_,k)=>k!==S.fpSel)};S.fpSel=-1;S._lbl='刪除自由漸層的點';commit();render();buildProps();}));box.append(bb);
    const h=[...P0.querySelectorAll('h4')].find(x=>/^填色/.test(x.textContent));const nxt=h&&[...P0.children].slice([...P0.children].indexOf(h)+1).find(x=>x.tagName==='H4');if(nxt)nxt.before(box);else P0.append(box);};
})();

/* v206 AI 分割下方物件、分割為網格（學 Illustrator 物件 > 路徑 裡的做法）
   divideBelow(刀)：最上面選的封閉形狀當刀，把它下面「外框有碰到、看得到、沒鎖」的形狀切成裡面／外面兩塊（顏色照原本），刀本身刪掉。
   splitGrid(物件,{rows,cols,gx,gy})：照物件外框切成 列×欄 個矩形（樣式照原本、整組群組），原本的刪掉。 */
(function(){
  function hit(a,b){return a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;}
  function divideBelow(cutterId){const sel=selObjs();let k=cutterId!=null?byId(+cutterId):null;
    if(!k){const ok=sel.filter(o=>o.type!=='text'&&o.type!=='image');k=ok.sort((a,b)=>S.objs.indexOf(b)-S.objs.indexOf(a))[0];}
    if(!k)throw new Error('先選一個封閉的形狀當刀子');const C=boolShape(k);if(!C)throw new Error('刀子要是有面積的形狀（矩形、橢圓、路徑），一條直線不行');
    const kb=aabb([k]),ki=S.objs.indexOf(k);let n=0,skip=0;const made=[];
    for(const o of S.objs.slice(0,ki)){if(!V(o)||Lk(o)||o.isMask||o.type==='text'||o.type==='image'||o.x3of)continue;if(!hit(aabb([o]),kb))continue;
      const P=boolShape(o);if(!P){skip++;continue;}const A=rabyBool.make([P,C]),inn=A.run(q=>q[0]&&q[1]),out=A.run(q=>q[0]&&!q[1]);if(!inn.length||!out.length)continue;
      const parts=[...rabyBool.islands(inn),...rabyBool.islands(out)].map(I=>{const m=loopsToObj(o,I,'分割');if(o.g!=null)m.g=o.g;m.L=o.L;return m;});
      if(o.g==null){const g=uid++;parts.forEach(m=>m.g=g);}
      const i=S.objs.indexOf(o);S.objs.splice(i,1,...parts);made.push(...parts);n++;}
    if(!n)throw new Error(skip?'下面的是直線，沒有面積不能切':'刀子下面沒有碰到可以切的形狀');
    S.objs=S.objs.filter(o=>o!==k);S.sel=made.map(m=>m.id);S.edit=null;S._lbl='分割下方物件';commit();
    if(skip)toast('切了 '+n+' 個，'+skip+' 條直線沒切');return{cut:n,pieces:made.length,skipped:skip};}
  function splitGrid(o,a){a=a||{};o=o||selObjs()[0];if(!o)throw new Error('先選一個物件');if(o.type==='text'||o.type==='image')throw new Error('文字、圖片不能分割為網格');
    const R=Math.max(1,Math.min(50,Math.round(+a.rows||2))),Cn=Math.max(1,Math.min(50,Math.round(+a.cols||2)));if(R*Cn<2)throw new Error('至少要 2 格');
    const b=aabb([o]),gx=Math.max(0,+(a.gx!=null?a.gx:a.gutter)||0),gy=Math.max(0,+(a.gy!=null?a.gy:(a.gutter!=null?a.gutter:gx))||0);
    const cw=(b.w-gx*(Cn-1))/Cn,ch=(b.h-gy*(R-1))/R;if(cw<1||ch<1)throw new Error('間距太大，格子放不下');
    const g=uid++,out=[];for(let r=0;r<R;r++)for(let c=0;c<Cn;c++){const m=newObj('rect',{x:b.x+c*(cw+gx),y:b.y+r*(ch+gy),w:cw,h:ch,r:0});m.fill=JSON.parse(JSON.stringify(o.fill));m.stroke=JSON.parse(JSON.stringify(o.stroke));m.opacity=o.opacity;m.L=o.L;if(o.sh)m.sh=JSON.parse(JSON.stringify(o.sh));m.g=g;m.name='格子 '+(r+1)+'-'+(c+1);out.push(m);}
    const i=S.objs.indexOf(o);S.objs.splice(i,1,...out);S.sel=out.map(m=>m.id);S.edit=null;S._lbl='分割為網格';commit();return{cells:out.length,w:+cw.toFixed(2),h:+ch.toFixed(2)};}
  async function gridUI(){const o=selObjs()[0];if(!o)return toast('先選一個物件（通常是矩形）');const last=S._grid||'2,3,10';
    const v=await rabyAsk('分割為網格：列數, 欄數, 間距（例如 2,3,10）',last);if(v==null)return;const n=v.split(/[,，\s]+/).map(Number);if(n.length<2||n.some(x=>!isFinite(x)))return toast('請照「列數, 欄數, 間距」輸入');
    S._grid=v;try{const r=splitGrid(o,{rows:n[0],cols:n[1],gutter:n[2]||0});toast('切成 '+r.cells+' 格，每格 '+r.w+'×'+r.h);}catch(e){toast(e.message);}}
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(null,['分割下方物件（最上面的形狀當刀子）','',()=>{const r=divideBelow();toast('切了 '+r.cut+' 個形狀，共 '+r.pieces+' 塊');}],['分割為網格…','',()=>gridUI()]);
  reg('path.divideBelow','分割下方物件：最上面的封閉形狀當刀子，把下面碰到的形狀切開','cutter（刀子 id，不給＝選取中最上面的）',a=>divideBelow(a&&a.cutter));
  reg('object.splitGrid','分割為網格：照物件外框切成列×欄個矩形','object（id）, rows, cols, gutter（間距）, gx, gy',a=>splitGrid(a&&a.object!=null?byId(+a.object):null,a||{}));
  window.aiDivide={divideBelow,splitGrid,gridUI};
})();

/* v212 AI 漸層工具（G，學 Illustrator 漸層工具的做法）：在物件上拖一下＝漸層從哪裡開始到哪裡結束（線性），放射＝中心到邊緣。
   資料 `o.fill.gl={x1,y1,x2,y2}`（物件外框 boxOf 的 0-1 位置，沒轉之前），gradDefs 包一層把那個物件的漸層換成 userSpaceOnUse 的實際座標（所以角度不會被長寬比拉歪）。
   選了漸層物件時畫面上有漸層線：拖兩端、拖色標（沿線改位置，往外拖 40px 刪掉，至少留 2 個），點線上空的地方＝加色標（顏色取那裡的混色），點兩下色標改顏色。
   Shift 拖＝鎖 45°。純色物件拖下去會變成「原本顏色→白」的線性漸層。 */
(function(){
  const gl=o=>o.fill&&o.fill.gl;
  const B=o=>{const b=boxOf(o);return{x:b.cx-b.w/2,y:b.cy-b.h/2,w:b.w||1,h:b.h||1,cx:b.cx,cy:b.cy,rot:b.rot||0};};
  const toU=(o,x,y)=>{const b=B(o),p=b.rot?rotP(x,y,b.cx,b.cy,-rad(b.rot)):[x,y];return[(p[0]-b.x)/b.w,(p[1]-b.y)/b.h];};
  const toW=(o,u,v)=>{const b=B(o),x=b.x+u*b.w,y=b.y+v*b.h;return b.rot?rotP(x,y,b.cx,b.cy,rad(b.rot)):[x,y];};
  const loc=(o,u,v)=>{const b=B(o);return[b.x+u*b.w,b.y+v*b.h];};
  /* v483：一次換完（漸層很多的檔案以前每個都從頭找）；gl.ra＝放射漸層壓扁的比例（短軸÷長軸），長軸是中心到邊緣那條線 */
  const _gd=gradDefs;gradDefs=function(){const s=_gd.apply(this,arguments),T=new Map();for(const o of S.objs){const g=gl(o);if(!g||!V(o)||o.type==='image'||(o.fill.t!=='lin'&&o.fill.t!=='rad'))continue;T.set('g'+o.id,glAttr(o.fill.t,g,B(o)));}
    return T.size?s.replace(/<(linear|radial)Gradient id="(g\d+)"[^>]*>/g,(m,k,id)=>T.has(id)?`<${k}Gradient id="${id}" ${T.get(id)}>`:m):s;};
  const stops=o=>o.fill.st&&o.fill.st.length>1?o.fill.st.map(q=>[q[0],q[1],q[2]==null?1:q[2]]):[[0,o.fill.c,1],[1,o.fill.c2||'#ffffff',1]];
  const setStops=(o,st)=>{st=st.slice().sort((a,b)=>a[0]-b[0]);o.fill={...o.fill,st,c:st[0][1],c2:st[st.length-1][1]};};
  const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),toHex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const colorAtPos=(st,t)=>{if(t<=st[0][0])return st[0][1];for(let i=1;i<st.length;i++)if(t<=st[i][0]){const a=st[i-1],b=st[i],k=(t-a[0])/((b[0]-a[0])||1),A=hx(a[1]),Bc=hx(b[1]);return toHex(A.map((v,j)=>v+(Bc[j]-v)*k));}return st[st.length-1][1];};
  const isG=o=>o&&o.type!=='image'&&o.fill&&(o.fill.t==='lin'||o.fill.t==='rad');
  const target=()=>{const l=selObjs();return S.tool==='grad'&&l.length===1&&isG(l[0])?l[0]:null;};
  const defGl=o=>{if(gl(o))return gl(o);if(o.fill.t==='rad')return{x1:.5,y1:.5,x2:1,y2:.5};const a=rad(o.fill.a||0),c=Math.cos(a)/2,s=Math.sin(a)/2;return{x1:.5-c,y1:.5-s,x2:.5+c,y2:.5+s};};
  function geo(o){const g=defGl(o),p1=toW(o,g.x1,g.y1),p2=toW(o,g.x2,g.y2);return{g,p1,p2};}
  const scr=(x,y)=>{const p=svg.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(overlay.getScreenCTM());};
  const _ov=drawOverlay;drawOverlay=function(){const r=_ov.apply(this,arguments);const o=target();if(!o)return r;const u=1/S.zoom,{p1,p2}=geo(o),st=stops(o);
    overlay.append(sv('line',{x1:p1[0],y1:p1[1],x2:p2[0],y2:p2[1],stroke:'#0008','stroke-width':4*u,'pointer-events':'none'}));overlay.append(sv('line',{x1:p1[0],y1:p1[1],x2:p2[0],y2:p2[1],stroke:'#fff','stroke-width':2*u,'pointer-events':'none'}));
    overlay.append(sv('circle',{cx:p1[0],cy:p1[1],r:5*u,fill:'#fff',stroke:'#000','stroke-width':u,'pointer-events':'none'}));overlay.append(sv('rect',{x:p2[0]-4.5*u,y:p2[1]-4.5*u,width:9*u,height:9*u,fill:'#fff',stroke:'#000','stroke-width':u,'pointer-events':'none'}));
    st.forEach((q,i)=>{const x=p1[0]+(p2[0]-p1[0])*q[0],y=p1[1]+(p2[1]-p1[1])*q[0],dx=p2[0]-p1[0],dy=p2[1]-p1[1],L=Math.hypot(dx,dy)||1,nx=-dy/L*13*u,ny=dx/L*13*u;
      overlay.append(sv('circle',{cx:x+nx,cy:y+ny,r:6*u,fill:q[1],stroke:i===S.gsSel?'#4da3ff':'#fff','stroke-width':(i===S.gsSel?3:2)*u,'pointer-events':'none'}));});return r;};
  S.gsSel=-1;
  function hit(o,e){const{p1,p2}=geo(o),st=stops(o),a=scr(...p1),b=scr(...p2),dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1,nx=-dy/L*13,ny=dx/L*13;
    for(let i=st.length-1;i>=0;i--){const x=a.x+dx*st[i][0]+nx,y=a.y+dy*st[i][0]+ny;if(Math.hypot(x-e.clientX,y-e.clientY)<9)return{k:'s',i};}
    if(Math.hypot(a.x-e.clientX,a.y-e.clientY)<9)return{k:'a'};if(Math.hypot(b.x-e.clientX,b.y-e.clientY)<9)return{k:'b'};
    const t=((e.clientX-a.x)*dx+(e.clientY-a.y)*dy)/(L*L),d=Math.abs((e.clientX-a.x)*dy-(e.clientY-a.y)*dx)/L;if(t>0&&t<1&&d<7)return{k:'line',t};return null;}
  const snap=(x0,y0,x,y)=>{const a=Math.atan2(y-y0,x-x0),s=Math.round(a/(Math.PI/4))*Math.PI/4,L=Math.hypot(x-x0,y-y0);return[x0+Math.cos(s)*L,y0+Math.sin(s)*L];};
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='grad'||e.button!==0)return;e.stopPropagation();e.preventDefault();const o0=target(),h=o0&&hit(o0,e);
    const done=(lbl,moved)=>{window.removeEventListener('pointermove',mv,true);window.removeEventListener('pointerup',up,true);if(moved){S._lbl=lbl;commit();}render();buildProps();};let mv,up;
    if(h&&h.k==='line'){const st=stops(o0);setStops(o0,[...st,[h.t,colorAtPos(st,h.t),1]]);S.gsSel=stops(o0).findIndex(q=>q[0]===h.t);S._lbl='漸層加色標';commit();render();buildProps();return;}
    if(h&&h.k==='s'){const now=performance.now();if(S._gsT&&now-S._gsT<400&&S._gsI===h.i){S._gsT=0;editColor(o0,h.i);return;}S._gsT=now;S._gsI=h.i;S.gsSel=h.i;const{p1,p2}=geo(o0),st0=stops(o0),a=scr(...p1),b=scr(...p2),dx=b.x-a.x,dy=b.y-a.y,L2=dx*dx+dy*dy||1;let moved=false,gone=false;
      mv=ev=>{moved=true;const t=Math.max(0,Math.min(1,((ev.clientX-a.x)*dx+(ev.clientY-a.y)*dy)/L2)),d=Math.abs((ev.clientX-a.x)*dy-(ev.clientY-a.y)*dx)/Math.sqrt(L2);const st=st0.map(q=>q.slice());gone=d>40&&st.length>2;
        if(gone)st.splice(h.i,1);else st[h.i][0]=t;o0.fill={...o0.fill,st:st.slice().sort((x,y)=>x[0]-y[0])};o0.fill.c=o0.fill.st[0][1];o0.fill.c2=o0.fill.st[o0.fill.st.length-1][1];render();};
      up=()=>{if(gone)S.gsSel=-1;done(gone?'刪除漸層色標':'移動漸層色標',moved);};window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);render();return;}
    if(h&&(h.k==='a'||h.k==='b')){const g0={...defGl(o0)};let moved=false;mv=ev=>{moved=true;let p=toDoc(ev);const oth=h.k==='a'?toW(o0,g0.x2,g0.y2):toW(o0,g0.x1,g0.y1);let q=[p.x,p.y];if(ev.shiftKey)q=snap(oth[0],oth[1],q[0],q[1]);const uv=toU(o0,q[0],q[1]);
        o0.fill={...o0.fill,gl:h.k==='a'?{...g0,x1:uv[0],y1:uv[1]}:{...g0,x2:uv[0],y2:uv[1]}};render();};up=()=>done('調整漸層方向',moved);window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);return;}
    // 新拉一條
    const id=e.target.closest&&e.target.closest('[data-id]')&&+e.target.closest('[data-id]').dataset.id;let o=o0;if(id!=null&&!isNaN(id)){const x=S.objs.find(q=>q.id===id);if(x&&x.type!=='image'&&!Lk(x))o=x;}
    if(!o){const l=selObjs();o=l.length===1&&l[0].type!=='image'?l[0]:null;}if(!o){toast('先點一個形狀（圖片不能填漸層）');return;}
    if(!selObjs().includes(o)){S.sel=[o.id];}const p0=toDoc(e),f0={...o.fill};let moved=false;
    mv=ev=>{const p=toDoc(ev);if(!moved&&Math.hypot(p.x-p0.x,p.y-p0.y)*S.zoom<4)return;moved=true;let q=[p.x,p.y];if(ev.shiftKey)q=snap(p0.x,p0.y,q[0],q[1]);const a=toU(o,p0.x,p0.y),b=toU(o,q[0],q[1]);
      const t=f0.t==='rad'?'rad':'lin';o.fill={...f0,t,c2:f0.t==='lin'||f0.t==='rad'?f0.c2:'#ffffff',gl:{x1:a[0],y1:a[1],x2:b[0],y2:b[1]}};if(f0.t!=='lin'&&f0.t!=='rad')delete o.fill.st;render();};
    up=()=>{if(!moved&&!isG(o)){o.fill={...f0,t:'lin',c2:'#ffffff'};delete o.fill.st;moved=true;}done('漸層',moved);};window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);render();buildProps();},true);
  function editColor(o,i){const inp=document.createElement('input');inp.type='color';inp.value=stops(o)[i][1];inp.style.cssText='position:fixed;left:-99px;top:0';document.body.append(inp);
    inp.addEventListener('input',()=>{const st=stops(o);st[i][1]=inp.value;setStops(o,st);render();});inp.addEventListener('change',()=>{S._lbl='改漸層色標顏色';commit();render();buildProps();inp.remove();});inp.click();}
  document.addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&(e.key==='g'||e.key==='G')){e.preventDefault();e.stopImmediatePropagation();setTool('grad');return;}
    if((e.key==='Delete'||e.key==='Backspace')&&S.tool==='grad'&&S.gsSel>=0){const o=target();if(!o)return;const st=stops(o);e.preventDefault();e.stopImmediatePropagation();if(st.length<=2){toast('漸層至少要 2 個色標');return;}st.splice(S.gsSel,1);setStops(o,st);S.gsSel=-1;S._lbl='刪除漸層色標';commit();render();buildProps();}},true);
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="pick"]'));if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5"><defs><linearGradient id="icoG" x1="0" x2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".1"/><stop offset="1" stop-color="currentColor"/></linearGradient></defs><rect x="3" y="4" width="14" height="12" rx="2" fill="url(#icoG)"/></svg><span>漸層</span>';
    b.dataset.t='grad';b.title='漸層 (G)：在形狀上拖一下設定方向';b.setAttribute('aria-label','漸層 (G)');b.append(el('i','kb','G'));b.onclick=()=>setTool('grad');after?after.before(b):tb.append(b);}
  const _st=setTool;setTool=function(t){const r=_st.apply(this,arguments);if(t==='grad'){svg.style.cursor='crosshair';document.querySelectorAll('#tools button').forEach(b=>b.classList.toggle('on',b.dataset.t==='grad'));toast('漸層：在形狀上拖一下設定方向；拖線上的圓點改位置、點兩下改顏色、點線加色標');}S.gsSel=-1;drawOverlay();return r;};
  reg('gradient.drag','漸層方向：從哪裡到哪裡（像漸層工具拖一下）','object, from [x,y], to [x,y]（畫布座標；放射＝中心到邊緣）, type（lin、rad，不給＝原本的或線性）, reset（true＝回到用角度）',a=>{const o=cmdObj(a);if(!o||o.type==='image')throw new Error('要選形狀或文字');
    if(a.reset){const f={...o.fill};delete f.gl;o.fill=f;S._lbl='漸層方向重設';commit();render();return null;}const f=a.from,t=a.to;if(!Array.isArray(f)||!Array.isArray(t))throw new Error('要給 from、to');const A=toU(o,+f[0],+f[1]),Bp=toU(o,+t[0],+t[1]);
    const ty=a.type==='rad'||a.type==='lin'?a.type:(o.fill.t==='rad'?'rad':'lin');o.fill={...o.fill,t:ty,c2:isG(o)?o.fill.c2:(o.fill.c2||'#ffffff'),gl:{x1:A[0],y1:A[1],x2:Bp[0],y2:Bp[1]}};S._lbl='漸層';commit();render();buildProps();return o.fill.gl;});
  reg('gradient.stop','漸層色標：加、改、刪','object, action（add、set、remove、list）, index, at（0-1）, color',a=>{const o=cmdObj(a);if(!isG(o))throw new Error('這個物件不是漸層');const st=stops(o),act=a.action||'list';if(act==='list')return st;
    if(act==='add'){const t=Math.max(0,Math.min(1,+a.at||0));st.push([t,/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:colorAtPos(st,t),1]);}else{const i=+a.index;if(!st[i])throw new Error('沒有第 '+i+' 個色標');if(act==='remove'){if(st.length<=2)throw new Error('漸層至少要 2 個色標');st.splice(i,1);}else{if(a.at!=null)st[i][0]=Math.max(0,Math.min(1,+a.at));if(/^#[0-9a-f]{6}$/i.test(a.color||''))st[i][1]=a.color;}}
    setStops(o,st);S._lbl='漸層色標';commit();render();buildProps();return stops(o);});
  window.aiGradTool={toU,toW,stops,geo};
})();

/* v218 AI 個別變形（像 Illustrator 的「個別變形」Ctrl+Alt+Shift+D）＋尋找與取代文字
   個別變形：每個單位（群組算一個）各自照自己的基準點（九宮格）縮放、旋轉、移動，可以「隨機」（每個單位拿 0～設定值之間的亂數，固定亂數＝每次一樣，可以換一組）、可以複製一份。
   順序跟 Illustrator 一樣：先縮放、再旋轉、最後移動。文字只能等比例縮放（寬高不一樣時用幾何平均，會提示）。
   尋找與取代：整份文件或只在選取的文字裡找（可分大小寫、整個字），換完一步復原。 */
(function(){
  const REF={tl:[0,0],t:[.5,0],tr:[1,0],l:[0,.5],c:[.5,.5],r:[1,.5],bl:[0,1],b:[.5,1],br:[1,1]};
  const rng=seed=>{let s=(seed>>>0)||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};};
  function eachTf(objs,P){P={sx:100,sy:100,dx:0,dy:0,deg:0,ref:'c',rand:false,seed:1,...P};const units=alignUnits(objs.filter(o=>!Lk(o)));if(!units.length)throw new Error('先選要變形的東西');
    const R=rng(P.seed);let textNU=0;
    for(const u of units){const r1=P.rand?R():1,r2=P.rand?R():1,r3=P.rand?R():1,r4=P.rand?R():1,r5=P.rand?R():1;
      const sx=(100+(P.sx-100)*r1)/100,sy=(100+(P.sy-100)*(P.rand&&P.sx===P.sy?r1:r2))/100,deg=P.deg*r3,dx=P.dx*(P.rand?(r4*2-1):1),dy=P.dy*(P.rand?(r5*2-1):1);
      const b=aabb(u),f=REF[P.ref]||REF.c,p={x:b.x+b.w*f[0],y:b.y+b.h*f[1]};
      for(const o of u){if(Math.abs(sx-1)>1e-9||Math.abs(sy-1)>1e-9){const src=clone(o),b0=boxOf(src);
          if(Math.abs(sx-sy)<1e-9)scaleAbout(o,src,b0,p.x,p.y,sx);
          else if(o.type==='text'||(o.rot&&o.type!=='path')){textNU++;scaleAbout(o,src,b0,p.x,p.y,Math.sqrt(Math.abs(sx*sy)));}
          else setBox(o,src,b0,{cx:p.x+(b0.cx-p.x)*sx,cy:p.y+(b0.cy-p.y)*sy,w:Math.abs(b0.w*sx),h:Math.abs(b0.h*sy)});}
        if(Math.abs(deg)>1e-9){const src=clone(o),b0=boxOf(src);rotateAbout(o,src,b0,p.x,p.y,-deg);}
        if(dx||dy){const src=clone(o),b0=boxOf(src);setBox(o,src,b0,{cx:b0.cx+dx,cy:b0.cy+dy,w:b0.w,h:b0.h});}}}
    return{units:units.length,textUniform:textNU};}
  function copySel(objs){const cp=objs.map(o=>{const c=clone(o);c.id=uid++;return c;}),gm=new Map();cp.forEach(c=>{if(c.g){if(!gm.has(c.g))gm.set(c.g,uid++);c.g=gm.get(c.g);}});
    const top=Math.max(...objs.map(o=>S.objs.indexOf(o)));S.objs.splice(top+1,0,...cp);if(typeof fixClips==='function')try{fixClips(objs,cp);}catch(_){}return cp;}
  reg('object.transformEach','個別變形：每個物件（群組算一個）各自照自己的基準點縮放、旋轉、移動，可隨機','sx, sy（%）, dx, dy（畫布單位）, deg（度，正＝逆時針）, ref（tl t tr l c r bl b br）, random, seed, copy, objects',a=>{
    let objs=Array.isArray(a.objects)?a.objects.map(id=>byId(+id)).filter(Boolean):selObjs();if(!objs.length)throw new Error('先選要變形的東西');if(a.copy){objs=copySel(objs);}
    const sx=+(a.sx??a.percent??100),r=eachTf(objs,{sx,sy:+(a.sy??a.percent??sx),dx:+a.dx||0,dy:+a.dy||0,deg:+a.deg||0,ref:a.ref||'c',rand:!!a.random,seed:a.seed!=null?+a.seed:1});
    S.sel=objs.map(o=>o.id);S._lbl='個別變形';commit();return r;});
  function eachUI(){const t=selObjs().filter(o=>!Lk(o));if(!t.length)return toast('先選要變形的東西（可以選很多個）');const before=S.objs.map(clone),selB=[...S.sel];
    const st=JSON.parse(localStorage.getItem('raby_ai_each')||'null')||{sx:100,sy:100,dx:0,dy:0,deg:0,ref:'c',rand:false,copy:false,lock:true};let seed=1;
    document.querySelector('.teDlg')?.remove();const pan=document.createElement('div');pan.className='teDlg';
    pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:300px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    const n=alignUnits(t).length;pan.innerHTML=`<b style="display:block;margin-bottom:4px">個別變形</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:8px">${n} 個物件各自照自己的基準點變（群組算一個）</div>`;
    const rows=document.createElement('div');pan.append(rows);
    const num=(lb,key,step,suf)=>{const r=document.createElement('div');r.style.cssText='display:flex;align-items:center;gap:8px;margin:4px 0';const s=document.createElement('span');s.textContent=lb;s.style.width='70px';const i=document.createElement('input');i.type='number';i.step=step;i.value=st[key];i.style.cssText='width:80px';i.dataset.k=key;
      const u=document.createElement('span');u.textContent=suf;u.style.color='var(--mut,#999)';i.oninput=()=>{st[key]=+i.value||0;if(st.lock&&(key==='sx'||key==='sy')){st[key==='sx'?'sy':'sx']=st[key];const o=rows.querySelector(`[data-k=${key==='sx'?'sy':'sx'}]`);if(o)o.value=st[key];}later();};r.append(s,i,u);rows.append(r);return i;};
    num('寬','sx',1,'%');num('高','sy',1,'%');
    const lk=document.createElement('label');lk.style.cssText='display:flex;gap:6px;align-items:center;margin:2px 0 6px 78px;font-size:12px';const lc=document.createElement('input');lc.type='checkbox';lc.checked=st.lock;lc.onchange=()=>{st.lock=lc.checked;};lk.append(lc,'寬高一起改');rows.append(lk);
    num('左右移','dx',1,'');num('上下移','dy',1,'');num('旋轉','deg',1,'°（正＝逆時針）');
    const g=document.createElement('div');g.style.cssText='display:flex;align-items:center;gap:8px;margin:8px 0';const gl=document.createElement('span');gl.textContent='基準點';gl.style.width='70px';const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,16px);gap:3px';
    Object.keys(REF).forEach(k=>{const b=document.createElement('button');b.title=k;b.style.cssText='width:16px;height:16px;padding:0;border-radius:3px;min-width:0';b.dataset.ref=k;const on=()=>grid.querySelectorAll('button').forEach(x=>x.style.background=x.dataset.ref===st.ref?'var(--acc,#2f7bff)':'');b.onclick=()=>{st.ref=k;on();later();};grid.append(b);});
    g.append(gl,grid);rows.append(g);grid.querySelectorAll('button').forEach(x=>x.style.background=x.dataset.ref===st.ref?'var(--acc,#2f7bff)':'');
    const chk=(lb,key,tip)=>{const l=document.createElement('label');l.style.cssText='display:flex;gap:6px;align-items:center;margin:3px 0';l.title=tip||'';const c=document.createElement('input');c.type='checkbox';c.checked=!!st[key];c.dataset.k=key;c.onchange=()=>{st[key]=c.checked;later();};l.append(c,lb);rows.append(l);return c;};
    chk('隨機（每個拿 0～設定值之間的亂數）','rand','縮放在 100% 到設定值之間、旋轉 0 到設定角度、移動在 ±設定值之間');chk('複製一份（原本的留著）','copy');
    const re=document.createElement('button');re.textContent='換一組亂數';re.onclick=()=>{seed=(seed*7919+13)%1000003||1;later();};rows.append(re);
    const info=document.createElement('div');info.style.cssText='font-size:11px;color:var(--mut,#999);margin-top:6px';rows.append(info);
    let raf=0;const later=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;show();});};
    const show=()=>{S.objs=before.map(clone);S.sel=[...selB];let objs=selObjs().filter(o=>!Lk(o));if(st.copy)objs=copySel(objs);try{const r=eachTf(objs,{...st,seed});S.sel=objs.map(o=>o.id);info.textContent=r.textUniform?'文字只能等比例縮放（寬高不一樣時用平均）':'';}catch(e){info.textContent=e.message;}render();};
    const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:10px';const ok=document.createElement('button');ok.textContent='套用';ok.className='pri';const no=document.createElement('button');no.textContent='取消';
    no.onclick=()=>{S.objs=before;S.sel=selB;render();pan.remove();};ok.onclick=()=>{localStorage.setItem('raby_ai_each',JSON.stringify(st));S._lbl='個別變形';commit();pan.remove();toast('已個別變形');};bt.append(no,ok);pan.append(bt);
    pan.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')no.click();if(e.key==='Enter'){e.preventDefault();ok.click();}});document.body.append(pan);show();}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if((e.ctrlKey||e.metaKey)&&e.altKey&&e.shiftKey&&(e.key||'').toLowerCase()==='d'||((e.ctrlKey||e.metaKey)&&e.altKey&&e.shiftKey&&e.code==='KeyD')){e.preventDefault();e.stopImmediatePropagation();eachUI();}},true);
  /* ---------- 尋找與取代 ---------- */
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function reOf(a){if(!a.find)throw new Error('要找什麼字？');const w=a.whole?(/^[\w]/.test(a.find)?'(?<![\\w])':'')+esc(a.find)+(/[\w]$/.test(a.find)?'(?![\\w])':''):esc(a.find);return new RegExp(w,a.matchCase?'g':'gi');}
  function scope(a){const all=S.objs.filter(o=>o.type==='text'&&typeof o.text==='string'&&!Lk(o));if(a.scope==='selection'){const ids=new Set(selObjs().map(o=>o.id));return all.filter(o=>ids.has(o.id));}return all;}
  function findText(a){const re=reOf(a),hits=[];for(const o of scope(a)){const m=o.text.match(re);if(m)hits.push({id:o.id,count:m.length,text:o.text.slice(0,40)});}return hits;}
  function replaceText(a){const re=reOf(a),rep=String(a.replace??'');let n=0,objs=0;for(const o of scope(a)){const m=o.text.match(re);if(!m)continue;o.text=o.text.replace(re,()=>rep);n+=m.length;objs++;}if(typeof tMeasureReset==='function')try{tMeasureReset();}catch(_){}return{replaced:n,objects:objs};}
  reg('text.find','在文件的文字裡找字（不改）','find, matchCase, whole, scope（all／selection）',a=>findText(a));
  reg('text.findReplace','尋找與取代文字（整份文件或只在選取的文字）','find, replace, matchCase, whole, scope（all／selection）',a=>{const r=replaceText(a);if(!r.replaced)throw new Error('找不到「'+a.find+'」');S._lbl='取代文字';commit();return r;});
  function frUI(){document.querySelector('.frDlg')?.remove();const pan=document.createElement('div');pan.className='frDlg';const st=JSON.parse(localStorage.getItem('raby_ai_fr')||'{}');
    pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:300px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML=`<b style="display:block;margin-bottom:8px">尋找與取代</b>
      <div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="width:44px">找</span><input class="frF" style="flex:1"></div>
      <div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="width:44px">換成</span><input class="frR" style="flex:1"></div>
      <label style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" class="frC">分大小寫</label>
      <label style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" class="frW">整個字（英文）</label>
      <label style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" class="frS">只在選取的文字裡</label>
      <div class="frI" style="font-size:12px;color:var(--mut,#999);min-height:16px;margin:6px 0"></div>
      <div style="display:flex;gap:6px;justify-content:flex-end"><button class="frX">關閉</button><button class="frN">找下一個</button><button class="frA pri">全部取代</button></div>`;
    const q=s=>pan.querySelector(s),args=()=>({find:q('.frF').value,replace:q('.frR').value,matchCase:q('.frC').checked,whole:q('.frW').checked,scope:q('.frS').checked?'selection':'all'});
    q('.frF').value=st.find||'';q('.frR').value=st.replace||'';q('.frC').checked=!!st.matchCase;q('.frW').checked=!!st.whole;q('.frS').checked=selObjs().some(o=>o.type==='text')&&selObjs().length>1;
    const save=()=>localStorage.setItem('raby_ai_fr',JSON.stringify(args()));let idx=-1;
    const count=()=>{try{const h=findText(args());q('.frI').textContent=h.length?`找到 ${h.reduce((s,x)=>s+x.count,0)} 處（${h.length} 個文字物件）`:'找不到';return h;}catch(e){q('.frI').textContent='';return[];}};
    q('.frF').oninput=()=>{idx=-1;count();};[q('.frC'),q('.frW'),q('.frS')].forEach(c=>c.onchange=()=>{idx=-1;count();});
    q('.frN').onclick=()=>{const h=count();if(!h.length)return;idx=(idx+1)%h.length;S.sel=[h[idx].id];render();if(typeof fitSel==='function')try{fitSel();}catch(_){}};
    q('.frA').onclick=()=>{save();try{const r=CMDS['text.findReplace'].run(args());toast(`已取代 ${r.replaced} 處（${r.objects} 個文字物件），可以 Ctrl+Z 復原`);count();}catch(e){toast(e.message);}};
    q('.frX').onclick=()=>{save();pan.remove();};pan.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')q('.frX').click();if(e.key==='Enter'){e.preventDefault();q('.frA').click();}});document.body.append(pan);count();q('.frF').focus();}
  try{const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['個別變形（每個各自縮放旋轉移動，可隨機）…','Ctrl+Alt+Shift+D',eachUI]);const tm=MENUS.find(m=>m[0]==='文字');if(tm)tm[1].push(null,['尋找與取代…','',frUI]);}catch(e){}
  window.aiEach={eachTf,eachUI,frUI,findText,replaceText};
})();

/* v224 AI 形狀運算：修剪、合併、裁切（學 Illustrator 路徑管理員下排的做法）
   修剪 trim：由上往下，每個形狀扣掉「在它上面的所有選取形狀」，看不到的部分丟掉，外框線拿掉（跟 Illustrator 一樣），每個保留原本的顏色。
   合併 merge：先修剪，再把同一個填色、互相碰到的塊併成一個。
   裁切 crop：最上面的形狀當範圍，下面的只留在範圍裡面的部分（顏色照原本、外框線拿掉），最上面那個刪掉。
   結果每個原形狀變成 0 到幾個物件（分開的塊各自一個，有洞的是複合路徑），整組群組。有洞的也可以。 */
(function(){
  const fkey=o=>JSON.stringify(o.fill||{});
  function noStroke(m,src){if(m.fill&&m.fill.t==='none'&&src.stroke&&src.stroke.c){m.fill={t:'solid',c:src.stroke.c};}m.stroke=Object.assign({},m.stroke||{},{w:0,c:'none'});return m;}
  function run(op,ids){let list=(ids?ids.map(i=>byId(+i)).filter(Boolean):selObjs());list=shapesOf(list).filter(o=>!o.isMask&&!o.x3of);
    if(list.length<2)throw new Error('請選 2 個以上的形狀（文字、圖片不能運算）');list.sort((a,b)=>S.objs.indexOf(a)-S.objs.indexOf(b));
    const P=list.map(boolShape);const bad=list.filter((o,i)=>!P[i]).length;if(bad)throw new Error(bad+' 個是直線，沒有面積（線條請先轉成形狀）');
    const A=rabyBool.make(P),n=list.length,pieces=[],put=(src,f)=>rabyBool.islands(A.run(f)).forEach(I=>pieces.push([src,I]));// [來源, 一塊（外圈＋洞）]
    if(op==='crop')list.slice(0,-1).forEach((o,i)=>put(o,q=>q[i]&&q[n-1]));
    else if(op==='trim')list.forEach((o,i)=>put(o,q=>topIn(q)===i));
    else{const K=list.map(fkey);[...new Set(K)].forEach(k=>{const src=list[K.lastIndexOf(k)];put(src,q=>{const t=topIn(q);return t>=0&&K[t]===k;});});}
    if(!pieces.length)throw new Error('運算後沒有剩下任何形狀');
    const NM={trim:'修剪',merge:'合併',crop:'裁切'}[op];const made=pieces.map(([s,isl])=>{const m=noStroke(loopsToObj(s,isl,NM),s);m.L=s.L;return m;}).filter(m=>m.subs&&m.subs.length);
    const g=uid++;made.forEach(m=>m.g=g);const idx=S.objs.indexOf(list[0]);const before=S.objs.slice(0,idx).filter(o=>!list.includes(o));S.objs=[...before,...made,...S.objs.slice(idx).filter(o=>!list.includes(o))];
    S.sel=made.map(m=>m.id);S.edit=null;S._lbl=NM;commit();return{op,from:list.length,pieces:made.length};}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const P=$('#props');const h=[...P.querySelectorAll('h4')].find(x=>x.textContent==='形狀運算');if(!h)return;
    const bb=el('div','btns pfx2');[['trim','修剪','看不到的地方剪掉、外框線拿掉（每個顏色保留）'],['merge','合併','修剪後，同一個顏色碰在一起的併成一塊'],['crop','裁切','最上面的形狀當範圍，只留下面在範圍裡的部分']].forEach(([k,t,tip])=>{const b=uiBtn(t,()=>{try{const r=run(k);toast(t+'：'+r.from+' 個形狀變成 '+r.pieces+' 塊');}catch(e){toast(e.message);}},tip);b.dataset.pf=k;bb.append(b);});
    const nx=h.nextElementSibling;(nx&&nx.classList.contains('btns')?nx:h).after(bb);};
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(null,...[['trim','形狀運算：修剪（看不到的剪掉）'],['merge','形狀運算：合併（同色併起來）'],['crop','形狀運算：裁切（最上面當範圍）']].map(([k,t])=>[t,'',()=>{try{const r=run(k);toast(r.from+' 個形狀變成 '+r.pieces+' 塊');}catch(e){toast(e.message);}}]));
  reg('pathfinder.trim','形狀運算 修剪：每個形狀扣掉蓋在它上面的，外框線拿掉','objects（id 陣列，不給＝目前選取）',a=>run('trim',a&&a.objects));
  reg('pathfinder.merge','形狀運算 合併：修剪後同一個填色碰在一起的併成一塊','objects',a=>run('merge',a&&a.objects));
  reg('pathfinder.crop','形狀運算 裁切：最上面的形狀當範圍，只留下面在範圍裡的部分','objects',a=>run('crop',a&&a.objects));
  window.aiPfx={run};
})();
/* v230 字符面板（特殊符號）＋標點整理：文字選單「字符（特殊符號）…」（Alt+Shift+F11）。
   在畫面上打字時點符號＝插在游標的地方（記住最後的游標位置，因為點面板會結束打字，插好再打開繼續打）；選了文字物件＝加在最後；都沒有＝新增一個文字。 */
(function(){
  const CAT=[['常用','© ® ™ ° ± × ÷ • · … — – ‰ § ¶ † ‡ № ℃ ℉ µ ∞ ≈ ≠ ≤ ≥ ※ 〃'],['中文標點','「 」 『 』 《 》 〈 〉 【 】 〔 〕 （ ） ， 。 、 ； ： ？ ！ ⋯ — ～ ‧ ・ ﹏ ＿'],['箭頭','← → ↑ ↓ ↔ ↕ ↖ ↗ ↘ ↙ ⇐ ⇒ ⇑ ⇓ ⇔ ➜ ➔ ➤ ▶ ◀ ▲ ▼ ↺ ↻ ⤴ ⤵'],['形狀','★ ☆ ♥ ♡ ◆ ◇ ● ○ ◎ ■ □ ▲ △ ▼ ▽ ◢ ◣ ◤ ◥ ✦ ✧ ✱ ✳ ❖ ✓ ✔ ✗ ✘ ☐ ☑ ☒'],['圈數字','① ② ③ ④ ⑤ ⑥ ⑦ ⑧ ⑨ ⑩ ⑪ ⑫ ⑬ ⑭ ⑮ ⑯ ⑰ ⑱ ⑲ ⑳ ❶ ❷ ❸ ❹ ❺ ❻ ❼ ❽ ❾ ❿ Ⓐ Ⓑ Ⓒ'],['上下標分數','¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁰ ⁺ ⁻ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₀ ½ ⅓ ⅔ ¼ ¾ ⅛ ⅜ ⅝ ⅞'],['貨幣數學','$ ¢ £ ¥ € ₩ ฿ ₫ ₹ ∑ √ ∫ π Δ Ω α β γ θ λ μ σ ∠ ⊥ ∥ ∴ ∵ ∈ ∩ ∪'],['羅馬數字','Ⅰ Ⅱ Ⅲ Ⅳ Ⅴ Ⅵ Ⅶ Ⅷ Ⅸ Ⅹ Ⅺ Ⅻ ⅰ ⅱ ⅲ ⅳ ⅴ ⅵ ⅶ ⅷ ⅸ ⅹ']];
  const RK='raby_ai_glyphs';const recent=()=>{try{return JSON.parse(localStorage.getItem(RK)||'[]');}catch(e){return[];}};
  function remember(ch){const r=[ch,...recent().filter(x=>x!==ch)].slice(0,24);try{localStorage.setItem(RK,JSON.stringify(r));}catch(e){}}
  let last=null;/* {id,s,e,t} 最後一次在畫面上打字的位置 */
  const track=()=>{const ta=document.getElementById('inlText');if(!ta)return;const o=S.objs.find(x=>x.type==='text'&&S.sel.includes(x.id));if(o)last={id:o.id,s:ta.selectionStart,e:ta.selectionEnd,t:Date.now()};};
  ['keyup','input','pointerup','select','focusin'].forEach(ev=>document.addEventListener(ev,e=>{if(e.target&&e.target.id==='inlText')setTimeout(track,0);},true));
  function insert(ch,objId){ch=String(ch||'');if(!ch)throw new Error('沒有符號');let o=null,s=null,e=null;
    if(objId!=null)o=S.objs.find(x=>x.id===+objId||x.name===objId);
    else if(last&&Date.now()-last.t<20000){o=S.objs.find(x=>x.id===last.id);if(o){s=last.s;e=last.e;}}
    if(!o){const so=selObjs().find(x=>x.type==='text');if(so)o=so;}
    if(o&&o.type!=='text')throw new Error('請選文字物件');
    if(!o){runCmd('text.add',{text:ch,x:50,y:50,size:10});remember(ch);return {new:true,id:S.sel[0]};}
    const t=String(o.text||''),fromCaret=s!=null;if(s==null||s>t.length){s=e=t.length;}o.text=t.slice(0,s)+ch+t.slice(e);S.sel=[o.id];remember(ch);const pos=s+ch.length;last=fromCaret?{id:o.id,s:pos,e:pos,t:Date.now()}:null;return {id:o.id,text:o.text,caret:pos,atCaret:fromCaret};}
  let pan=null;
  function ui(){if(pan){pan.remove();pan=null;return;}pan=document.createElement('div');pan.className='glPan';pan.style.cssText='position:fixed;right:320px;top:110px;width:330px;max-height:72vh;overflow:auto;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;box-shadow:var(--sh3,0 8px 30px #0008);padding:10px;z-index:80;font-size:13px';document.body.append(pan);draw(0);}
  let cat=0;
  function draw(c){if(!pan)return;if(c!=null)cat=c;pan.textContent='';const h=document.createElement('div');h.style.cssText='display:flex;justify-content:space-between;align-items:center;font-weight:700;margin-bottom:6px';h.append('字符（特殊符號）');const x=document.createElement('button');x.textContent='✕';x.onclick=ui;h.append(x);pan.append(h);
    const tip=document.createElement('div');tip.style.cssText='font-size:11px;opacity:.65;margin-bottom:6px';tip.textContent='正在打字時點一下＝插在游標的地方；選了文字＝加在最後；沒選＝新增一個文字。';pan.append(tip);
    const tabs=document.createElement('div');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px';const R=recent();const cats=R.length?[['最近用過',R.join(' ')],...CAT]:CAT;cats.forEach(([n],i)=>{const b=document.createElement('button');b.textContent=n;b.className='glTab';if(i===cat)b.style.cssText='background:var(--acc,#ff7a00);color:var(--onacc,#fff)';b.onclick=()=>draw(i);tabs.append(b);});pan.append(tabs);
    const g=document.createElement('div');g.style.cssText='display:grid;grid-template-columns:repeat(8,1fr);gap:3px';const list=(cats[cat]||cats[0])[1].split(' ').filter(Boolean);
    list.forEach(ch=>{const b=document.createElement('button');b.className='glyph';b.textContent=ch;b.title='U+'+ch.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');b.style.cssText='font-size:18px;height:34px;padding:0';
      b.onclick=()=>{try{const r=insert(ch);commit();if(!r.new){const o=S.objs.find(x=>x.id===r.id);if(o&&r.atCaret&&window.__ai&&__ai.inlineEdit){__ai.inlineEdit(o,false);const ta=document.getElementById('inlText');if(ta){ta.setSelectionRange(r.caret,r.caret);}}}if(cat===0&&recent().length)draw(0);}catch(er){toast(er.message);}};g.append(b);});pan.append(g);
    const own=document.createElement('div');own.style.cssText='display:flex;gap:4px;margin-top:8px';const inp=document.createElement('input');inp.placeholder='貼上或打其他符號';inp.style.flex='1';const ok=document.createElement('button');ok.textContent='插入';ok.onclick=()=>{if(!inp.value)return;try{insert(inp.value);commit();inp.value='';}catch(er){toast(er.message);}};own.append(inp,ok);pan.append(own);}
  /* 標點整理 */
  const CJK=/[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  function punct(t,mode){let s=String(t);const both=mode==='both';
    if(mode==='cjk'||both){s=s.replace(/\.\.\.|。。。|…{2,}/g,'…').replace(/--/g,'—');const FW={',':'，','.':'。','?':'？','!':'！',':':'：',';':'；','(':'（',')':'）'};
      s=s.replace(/[,.?!:;()]/g,(m,i)=>{const a=s[i-1]||'',b=s[i+1]||'';if(m==='.'&&/\d/.test(a)&&/\d/.test(b))return m;if(m===':'&&/\d/.test(a)&&/\d/.test(b))return m;return (CJK.test(a)||CJK.test(b))?FW[m]:m;});
      s=s.replace(/([\u3400-\u9fff])\s+([\u3400-\u9fff])/g,'$1$2');}
    if(mode==='smart'||both){let dq=0,sq=0;s=s.replace(/"|'/g,(m,i)=>{const a=s[i-1]||'',b=s[i+1]||'';const cj=CJK.test(a)||CJK.test(b);
      if(m==='"'){dq^=1;return cj?(dq?'「':'」'):(dq?'“':'”');}if(/[A-Za-z0-9]/.test(a)&&/[A-Za-z]/.test(b))return '’';sq^=1;return cj?(sq?'『':'』'):(sq?'‘':'’');});}
    return s;}
  function punctObjs(mode,ids){const list=(ids&&ids.length?S.objs.filter(o=>ids.includes(o.id)):selObjs().length?selObjs():S.objs).filter(o=>o.type==='text');let n=0;list.forEach(o=>{const t=punct(o.text,mode);if(t!==o.text){o.text=t;n++;}});return {changed:n,total:list.length};}
  try{const m=MENUS.find(m=>m[0]==='文字');if(m)m[1].push(null,['字符（特殊符號）…','Alt+Shift+F11',ui],['標點整理（全形標點、引號、刪節號）…','',async()=>{const v=await rabyChoose('標點整理',[['cjk','中文標點變全形','中文旁邊的 , . ? ! : ; ( ) 變成 ，。？！：；（），... 變 …，-- 變 —，中文字之間多的空白拿掉'],['smart','引號變正式引號','英文用 “ ” ‘ ’，中文用「」『』'],['both','兩個都做','']]);if(!v)return;const r=punctObjs(v,null);if(r.changed){S._lbl='標點整理';commit();}toast(r.total?('改了 '+r.changed+' 個文字（共 '+r.total+' 個）'):'沒有文字可以整理');}]);}catch(e){}
  addEventListener('keydown',e=>{if(e.key==='F11'&&e.altKey&&e.shiftKey){e.preventDefault();ui();}},true);
  reg('glyph.insert','插入特殊符號（字符）','char（符號）, object（文字物件 id，不給＝正在打字的地方或選取的文字，都沒有就新增）',a=>insert(a.char,a.object));
  reg('glyph.list','列出字符面板的分類和符號','',()=>CAT.map(([n,s])=>({name:n,chars:s.split(' ')})));
  reg('text.punctuation','標點整理：中文標點變全形、引號變正式引號','mode（cjk／smart／both）, objects（不給＝選取的，沒選＝全部文字）',a=>{const r=punctObjs(a.mode||'both',a.objects);if(r.changed)S._lbl='標點整理';return r;});
  window.aiGlyph={insert,punct,ui};
})();
/* v236 段落設定（像段落面板）：o.pi 首行縮排（負＝凸排，項目符號用）、o.pl 左縮排、o.pr 右縮排、o.ps 段後間距（都是畫布像素），o.jus 左右對齊（只對段落文字框、靠左時；每段最後一行照常靠左）。
   tLinesP() 照每行可用寬度換行（首行扣 pi），tSpanList() 給 render 和 toSVG 用：每行一個 tspan，x 照縮排、dy 加上段後間距，左右對齊用 textLength＋lengthAdjust="spacing"。
   tLines() 換成同一套，所以文字轉外框等用到行的地方一樣。文字樣式（v93）也記這些欄位。 */
function tParaKey(o){return [o.pi||0,o.pl||0,o.pr||0,o.ps||0,o.pb||0,o.jus?1:0,o.anchor||'',o.ot?JSON.stringify(o.ot):'',aiRich.key(o)].join(',');}
function tLinesP(o){const raw=String(o.text||'').split('\n'),out=[];const pi=+o.pi||0,pl=+o.pl||0,pr=+o.pr||0;
  if(!(o.bw>0)){let at=0;raw.forEach((s,i)=>{out.push({s,first:true,last:true,para:i,at});at+=s.length+1;});return out;}
  tMeasure.font=`${o.italic?'italic ':''}${o.weight||400} ${o.size}px ${o.font||'sans-serif'}`;const sp=(o.ls||0)/1000*o.size,wd=(s,at)=>o.rich?aiRich.width(o,at,at+s.length):otW(o,s)+sp*s.length;let pa=0;
  raw.forEach((para,pidx)=>{let tp=pa,la=pa;/* tp＝這個詞從第幾個字開始，la＝這一行從第幾個字開始 */pa+=para.length+1;if(!para){out.push({s:'',first:true,last:true,para:pidx,at:tp});return;}const toks=para.match(/[A-Za-z0-9\u00C0-\u024F'’\-]+\s*|\s+|./gu)||[];let line='',first=true;const W=()=>Math.max(o.size,o.bw-pl-pr-(first?pi:0));
    const push=()=>{out.push({s:line.replace(/\s+$/,''),first,last:false,para:pidx,at:la});first=false;line='';};
    for(const t of toks){const t0=tp;tp+=t.length;if(!line)la=t0;const tryL=line+t;if(!line||wd(tryL.replace(/\s+$/,''),la)<=W()){line=tryL;continue;}
      if(NOHEAD.includes(t[0])){line=tryL;continue;}
      if(wd(t,t0)>W()&&t.length>1){let k=t0;for(const ch of t){if(line&&wd((line+ch).replace(/\s+$/,''),la)>W())push();if(!line)la=k;line+=ch;k+=ch.length;}continue;}
      push();line=t.replace(/^\s+/,'');la=tp-line.length;}
    out.push({s:line.replace(/\s+$/,''),first,last:true,para:pidx,at:la});});
  return out;}
tLines=function(o){return tLinesP(o).map(q=>q.s);};
function tSpanList(o){const L=tLinesP(o),lh=o.size*(o.lh||1.25),pi=+o.pi||0,pl=+o.pl||0,pr=+o.pr||0,ps=+o.ps||0,an=o.anchor||'start',R2=v=>Math.round(v*100)/100;
  const sp=(o.ls||0)/1000*o.size;if(o.jus&&o.bw>0)tMeasure.font=`${o.italic?'italic ':''}${o.weight||400} ${o.size}px ${o.font||'sans-serif'}`;
  return L.map((q,i)=>{const ind=an==='start'?pl+(q.first?pi:0):an==='middle'?(pl-pr+(q.first?pi:0))/2:-pr;const a={x:R2(o.x+ind),dy:i?R2((o.rich?aiRich.maxZ(o,q.at,q.at+q.s.length)*(o.lh||1.25):lh)+(q.first?ps+(+o.pb||0):0)):0};
    if(o.jus&&o.bw>0&&an==='start'&&!q.last&&q.s.length>1){const w=o.bw-pl-pr-(q.first?pi:0),nat=o.rich?aiRich.width(o,q.at,q.at+q.s.length):otW(o,q.s)+sp*q.s.length;if(nat>w*.6&&nat<w){a.textLength=R2(w-sp);a.lengthAdjust='spacing';}}
    return{s:q.s,a,at:q.at};});}
(function(){
  if(typeof reg!=='function')return;
  function setPara(objs,v){const l=objs.filter(o=>o.type==='text');if(!l.length)throw new Error('先選文字');const n=(x,lo,hi)=>Math.max(lo,Math.min(hi,+x||0));
    l.forEach(o=>{if(v.first!=null)o.pi=n(v.first,-2000,2000);if(v.left!=null)o.pl=n(v.left,0,4000);if(v.right!=null)o.pr=n(v.right,0,4000);if(v.after!=null)o.ps=n(v.after,0,2000);if(v.before!=null)o.pb=n(v.before,0,2000);if(v.justify!=null)o.jus=!!v.justify;const al=v.align||(v.justify?'start':null);if(al){const na={left:'start',center:'middle',right:'end',start:'start',middle:'middle',end:'end'}[al]||o.anchor;if(na!==(o.anchor||'start')&&o.bw>0){const F={start:0,middle:.5,end:1};const left=o.x-F[o.anchor||'start']*o.bw;o.x=left+F[na]*o.bw;}o.anchor=na;}
      ['pi','pl','pr','ps','pb'].forEach(k=>{if(!o[k])delete o[k];});if(!o.jus)delete o.jus;});return l.length;}
  /* 屬性面板：文字段落「對齊」那列後面加「段落」設定 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const P=$('#props')||document.querySelector('#props');const l=selObjs().filter(o=>o.type==='text');if(!P||!l.length||P.querySelector('.paraBox'))return;const o=l[0];
    const box=document.createElement('div');box.className='paraBox';box.style.cssText='margin:6px 0;padding:6px 0;border-top:1px solid var(--line,#333)';
    const h=document.createElement('div');h.textContent='段落';h.style.cssText='font-weight:600;font-size:12px;margin-bottom:4px';box.append(h);
    const F=[['首行縮排','pi','first','負數＝凸排（項目符號、編號用）'],['左縮排','pl','left',''],['右縮排','pr','right',''],['段前間距','pb','before','每段上面多空多少（第一段不算）'],['段後間距','ps','after','每段（按 Enter 分段）下面多空多少']];
    const unit=o.size;F.forEach(([t,k,arg,tip])=>{const r=document.createElement('label');r.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin:2px 0';r.title=tip;const s=document.createElement('span');s.textContent=t;s.style.width='64px';const inp=document.createElement('input');inp.type='number';inp.step=1;inp.value=Math.round(o[k]||0);inp.style.width='70px';inp.dataset.para=arg;
      const em=document.createElement('button');em.textContent='＝1 字';em.title='設成一個字的寬度（'+Math.round(unit)+'）';em.style.cssText='font-size:11px;padding:1px 6px';em.onclick=()=>{inp.value=Math.round(arg==='first'?unit*2:unit);inp.dispatchEvent(new Event('change'));};
      inp.onchange=()=>{setPara(selObjs(),{[arg]:+inp.value});S._lbl='段落設定';commit();};r.append(s,inp,em);box.append(r);});
    const j=document.createElement('label');j.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin-top:4px';const cb=document.createElement('input');cb.type='checkbox';cb.id='paraJus';cb.checked=!!o.jus;cb.disabled=!(o.bw>0);j.append(cb,document.createTextNode(o.bw>0?'左右對齊（每行撐滿，最後一行靠左）':'左右對齊（要先改成段落文字框）'));
    cb.onchange=()=>{setPara(selObjs(),{justify:cb.checked,align:cb.checked?'left':undefined});S._lbl='段落設定';commit();buildProps();};box.append(j);
    const rows=[...P.querySelectorAll('*')].filter(e=>e.textContent==='對齊'&&e.children.length===0);const anchorRow=rows.length?rows[0].closest('div'):null;if(anchorRow&&anchorRow.parentNode)anchorRow.after(box);else P.append(box);}catch(e){console.warn(e);}};
  reg('text.paragraph','段落設定（縮排、段後間距、左右對齊）','first（首行縮排，負＝凸排）, left, right, before（段前間距）, after（段後間距，都是畫布像素）, justify（true／false，段落文字框才有用）, align（left/center/right）, objects',a=>{const objs=a.objects?S.objs.filter(o=>a.objects.includes(o.id)):selObjs();const n=setPara(objs,a);S._lbl='段落設定';return n;});
  window.aiPara={setPara,tSpanList,tLinesP};
})();
/* v242 圖表工具（像向量軟體的長條圖、圓形圖工具）：打資料（像試算表，第一列是數列名稱）就做出一組可以改顏色、字型的向量圖表：
   直條（column）、橫條（bar）、堆疊直條／橫條（stack）、折線（line）、區域（area）、圓餅（pie）、環圈（donut）。
   圖表是一個群組，每個成員都有 `o.chart`（原本的設定＋外框），所以「編輯圖表資料」可以在原本位置重新產生（自己改過的顏色會回到設定的顏色）。
   刻度是自動的「好看的數字」（1、2、2.5、5 倍），有負數時從 0 線往下長。 */
(function(){
  const PAL=['#2f6bff','#ff7a45','#22b07d','#f5b700','#8e5cf7','#ff4d8d','#14b8c4','#7a8699'];
  const KIND={column:'直條圖',bar:'橫條圖',line:'折線圖',area:'區域圖',pie:'圓餅圖',donut:'環圈圖'};
  function parse(txt){const tx=String(txt||'').trim(),sepR=/\t/.test(tx)?/\t/:/[,，]/;const rows=tx.split(/\r?\n/).map(r=>r.split(sepR).map(c=>c.trim())).filter(r=>r.some(c=>c!==''));if(!rows.length)throw new Error('沒有資料');
    const isNum=c=>c!==''&&Number.isFinite(+c.replace(/,/g,'').replace(/%$/,''));let head=null;if(rows[0].slice(1).some(c=>c&&!isNum(c))||(rows.length>1&&!rows[0].slice(1).some(isNum)))head=rows.shift();
    const n=Math.max(...rows.map(r=>r.length))-1;if(n<1)throw new Error('每一列要有「名稱, 數字」');const series=Array.from({length:n},(_,j)=>(head&&head[j+1])||(n>1?'數列 '+(j+1):'數值'));
    return{labels:rows.map(r=>r[0]),series,vals:rows.map(r=>series.map((_,j)=>{const c=(r[j+1]||'').replace(/,/g,'').replace(/%$/,'');return isNum(c)?+c:0;}))};}
  function nice(lo,hi,n=5){if(hi===lo)hi=lo+1;const raw=(hi-lo)/n,p=Math.pow(10,Math.floor(Math.log10(raw)));const st=[1,2,2.5,5,10].map(m=>m*p).find(s=>s>=raw-1e-12);return{step:st,lo:Math.floor(lo/st+1e-9)*st,hi:Math.ceil(hi/st-1e-9)*st};}
  const fmt=v=>{const a=Math.abs(v);const s=a>=1e6?(v/1e6).toFixed(a%1e6?1:0)+'M':a>=1e4&&a%1000===0?(v/1e3)+'K':(Math.round(v*100)/100).toLocaleString('en-US');return s;};
  const tw=(s,fs)=>[...String(s)].reduce((w,c)=>w+(/[\u2e80-\uffff]/.test(c)?fs:fs*.58),0);
  function arcPts(cx,cy,r,a0,a1){/* 回傳貝茲節點（從 a0 到 a1，每段 ≤90°） */const n=Math.max(1,Math.ceil(Math.abs(a1-a0)/(Math.PI/2))),da=(a1-a0)/n,k=4/3*Math.tan(da/4),out=[];
    for(let i=0;i<=n;i++){const a=a0+da*i,x=cx+r*Math.cos(a),y=cy+r*Math.sin(a),tx=-Math.sin(a)*r*k,ty=Math.cos(a)*r*k;out.push({x,y,ix:i?x-tx:x,iy:i?y-ty:y,ox:i<n?x+tx:x,oy:i<n?y+ty:y,t:'s'});}return out;}
  function build(sp){const D=parse(sp.data),k=KIND[sp.kind]?sp.kind:'column',{x,y,w,h}=sp.box,cols=(sp.colors&&sp.colors.length?sp.colors:PAL),C=i=>cols[i%cols.length];
    const fs=sp.fs||Math.max(9,Math.min(w,h)/26),font=FONTS[0][1],out=[],txtC=sp.textColor||'#3a4250',gridC='#d9dde3';
    const T=(s,X,Y,anc,opt={})=>{const o=newObj('text',{x:X,y:Y,text:String(s),font,size:opt.size||fs,weight:opt.bold?'700':'400',anchor:anc||'start'});o.stroke.on=false;o.fill={t:'solid',c:opt.c||txtC,c2:'#fff',a:0};o.name=autoName((opt.n||'圖表文字'));out.push(o);return o;};
    const RC=(X,Y,W,H,c,n)=>{const o=newObj('rect',{x:X,y:Y,w:Math.max(.5,W),h:Math.max(.5,H)});o.stroke.on=false;o.fill={t:'solid',c,c2:'#fff',a:0};o.name=autoName(n);out.push(o);return o;};
    const PATH=(subs,n,fill,stroke,sw)=>{const o=newObj('path',{subs});if(fill)o.fill={t:'solid',c:fill,c2:'#fff',a:0};else o.fill.t='none';o.stroke={...o.stroke,on:!!stroke,c:stroke||'#000',w:sw||1,cap:'round',join:'round',dash:''};o.name=autoName(n);out.push(o);return o;};
    let top=y;if(sp.title){T(sp.title,x,y+fs*1.4,'start',{size:fs*1.5,bold:true,n:'圖表標題'});top+=fs*2.4;}
    const multi=D.series.length>1&&k!=='pie'&&k!=='donut';
    if(k==='pie'||k==='donut'){const vs=D.vals.map(r=>Math.max(0,r[0])),sum=vs.reduce((a,b)=>a+b,0);if(!(sum>0))throw new Error('圓餅圖的數字要大於 0');
      const legW=Math.max(...D.labels.map(l=>tw(l,fs)))+fs*4.5,R0=Math.max(10,Math.min((w-legW)/2,(y+h-top)/2)-fs*.3),cx=x+R0+fs*.3,cy=top+(y+h-top)/2,ri=k==='donut'?R0*(sp.hole??.55):0;let a=-Math.PI/2;
      vs.forEach((v,i)=>{if(!v)return;const a1=a+v/sum*Math.PI*2,full=v>=sum-1e-9;let subs;
        if(full){subs=[{closed:true,nodes:arcPts(cx,cy,R0,0,Math.PI*2).slice(0,-1)}];if(ri)subs.push({closed:true,nodes:arcPts(cx,cy,ri,Math.PI*2,0).slice(0,-1)});}
        else{const o=arcPts(cx,cy,R0,a,a1);let nodes;if(ri){const inn=arcPts(cx,cy,ri,a1,a);nodes=[...o,...inn];}else nodes=[...o,{...N(cx,cy)}];subs=[{closed:true,nodes}];}
        const p=PATH(subs,'扇形 '+D.labels[i],C(i),sp.gap===false?null:'#ffffff',Math.max(1,R0/90));if(full&&ri)p.rule='evenodd';
        if(sp.values!==false&&v/sum>=.04){const m=(a+a1)/2,rr=ri?(R0+ri)/2:R0*.62;T(Math.round(v/sum*100)+'%',cx+rr*Math.cos(m),cy+rr*Math.sin(m)+fs*.35,'middle',{c:'#ffffff',bold:true,n:'百分比'});}a=a1;});
      if(k==='donut'&&sp.center!==false)T(fmt(sum),cx,cy+fs*.6,'middle',{size:fs*1.7,bold:true,n:'總數'});
      const lx=cx+R0+fs*2,ly0=cy-D.labels.length*fs*1.7/2;D.labels.forEach((l,i)=>{const yy=ly0+i*fs*1.7;RC(lx,yy,fs,fs,C(i),'圖例色塊');T(l,lx+fs*1.5,yy+fs*.85,'start',{n:'圖例'});});}
    else{const hor=k==='bar',stack=!!sp.stack&&(k==='column'||k==='bar'),vals=D.vals;
      let lo=0,hi=0;vals.forEach(r=>{if(stack){let p=0,q=0;r.forEach(v=>v>=0?p+=v:q+=v);hi=Math.max(hi,p);lo=Math.min(lo,q);}else r.forEach(v=>{hi=Math.max(hi,v);lo=Math.min(lo,v);});});
      if(k==='line'&&sp.zero===false){lo=Math.min(...vals.flat());hi=Math.max(...vals.flat());}const NS=nice(lo,hi,sp.ticks||5);
      if(multi){let lx=x;D.series.forEach((s,i)=>{RC(lx,top,fs,fs,C(i),'圖例色塊');T(s,lx+fs*1.4,top+fs*.85,'start',{n:'圖例'});lx+=fs*2.6+tw(s,fs);});top+=fs*2;}
      const tickLab=[];for(let v=NS.lo;v<=NS.hi+NS.step*1e-6;v+=NS.step)tickLab.push(+v.toPrecision(12));
      const valW=Math.max(...tickLab.map(v=>tw(fmt(v),fs)))+fs*.8,catW=Math.max(...D.labels.map(l=>tw(l,fs)))+fs*.8;
      const L=x+(hor?catW:valW),Bt=y+h-(hor?fs*1.8:fs*2),Wp=x+w-L-fs*.5,Hp=Bt-top-fs*.6,Tp=top+fs*.6;if(Wp<20||Hp<20)throw new Error('圖表太小了');
      const vPos=v=>hor?L+(v-NS.lo)/(NS.hi-NS.lo)*Wp:Bt-(v-NS.lo)/(NS.hi-NS.lo)*Hp;
      const grid=[];tickLab.forEach(v=>{const p=vPos(v);if(hor){grid.push({closed:false,nodes:[N(p,Tp),N(p,Bt)]});T(fmt(v),p,Bt+fs*1.3,'middle',{n:'刻度'});}else{grid.push({closed:false,nodes:[N(L,p),N(L+Wp,p)]});T(fmt(v),L-fs*.5,p+fs*.35,'end',{n:'刻度'});}});
      if(sp.grid!==false)PATH(grid,'格線',null,gridC,Math.max(.6,fs/14));
      const n=D.labels.length,gw=(hor?Hp:Wp)/n,z=vPos(Math.max(NS.lo,Math.min(NS.hi,0)));
      D.labels.forEach((l,i)=>{const c=(hor?Tp:L)+gw*(i+.5);if(hor)T(l,L-fs*.5,c+fs*.35,'end',{n:'類別'});else T(l,c,Bt+fs*1.4,'middle',{n:'類別'});});
      if(k==='column'||k==='bar'){const inner=gw*(sp.width??.7),m=stack?1:D.series.length,bw=inner/m;
        vals.forEach((r,i)=>{let pos=0,neg=0;r.forEach((v,j)=>{const s0=stack?(v>=0?pos:neg):0,s1=s0+v;if(stack){if(v>=0)pos=s1;else neg=s1;}const a=vPos(s0),b=vPos(s1),o0=(hor?Tp:L)+gw*i+(gw-inner)/2+(stack?0:j*bw);
          if(hor)RC(Math.min(a,b),o0,Math.abs(b-a),bw*.92,C(j),'長條 '+D.labels[i]);else RC(o0,Math.min(a,b),bw*.92,Math.abs(b-a),C(j),'長條 '+D.labels[i]);
          if(sp.values!==false&&!stack&&v){const tx=hor?b+(v>=0?fs*.4:-fs*.4):o0+bw*.46,ty=hor?o0+bw*.46+fs*.35:b+(v>=0?-fs*.4:fs*1.2);T(fmt(v),tx,ty,hor?(v>=0?'start':'end'):'middle',{size:fs*.9,n:'數值'});}});});}
      else{D.series.forEach((s,j)=>{const P=vals.map((r,i)=>[L+gw*(i+.5),vPos(r[j])]);if(k==='area'){PATH([{closed:true,nodes:[N(P[0][0],z),...P.map(p=>N(p[0],p[1])),N(P[P.length-1][0],z)]}],'區域 '+s,C(j),null).opacity=multi?.55:.85;}
          const ln=PATH([{closed:false,nodes:P.map(p=>N(p[0],p[1]))}],'折線 '+s,null,C(j),Math.max(1.5,fs/5));
          if(k==='line'&&sp.dots!==false)P.forEach(p=>{const e=newObj('ellipse',{cx:p[0],cy:p[1],rx:fs*.32,ry:fs*.32});e.fill={t:'solid',c:'#ffffff',c2:'#fff',a:0};e.stroke={...e.stroke,on:true,c:C(j),w:Math.max(1.2,fs/7)};e.name='資料點 '+e.id;out.push(e);});
          if(sp.values!==false&&!multi)P.forEach((p,i)=>T(fmt(vals[i][j]),p[0],p[1]-fs*.7,'middle',{size:fs*.9,n:'數值'}));});}
      PATH([{closed:false,nodes:hor?[N(z,Tp),N(z,Bt)]:[N(L,z),N(L+Wp,z)]}],'基準線',null,'#8a93a3',Math.max(1,fs/10));}
    const g=uid++,spec={...sp,box:{...sp.box}};out.forEach(o=>{o.g=g;o.chart=spec;});return out;}
  function make(sp){const objs=build(sp);S.objs.push(...objs);S.sel=objs.map(o=>o.id);S._lbl='圖表';commit();render();buildProps&&buildProps();return objs;}
  function chartOf(){const o=selObjs().find(o=>o.chart);return o?{g:o.g,spec:o.chart}:null;}
  function rebuild(g,spec){const old=S.objs.filter(o=>o.g===g&&o.chart),at=S.objs.indexOf(old[0]);const objs=build(spec);S.objs=S.objs.filter(o=>!old.includes(o));S.objs.splice(Math.max(0,Math.min(at,S.objs.length)),0,...objs);S.sel=objs.map(o=>o.id);S._lbl='編輯圖表';commit();render();buildProps&&buildProps();return objs;}
  const SAMPLE='月份,門市,網路\n1月,120,80\n2月,135,96\n3月,150,130\n4月,142,155\n5月,168,170';
  function ui(edit){const cur=edit?chartOf():null;if(edit&&!cur){toast('先選一個圖表');return;}const sp=cur?cur.spec:JSON.parse(localStorage.getItem('raby_ai_chart')||'null')||{kind:'column',data:SAMPLE,values:true,grid:true};
    const d=document.createElement('dialog');d.className='chDlg';d.style.cssText='border:none;border-radius:16px;padding:16px;background:var(--panel,#222);color:var(--tx,#eee);width:460px;max-width:94vw';
    d.innerHTML=`<h3 style="margin:0 0 10px">${edit?'編輯圖表資料':'做圖表'}</h3><label style="display:block;margin-bottom:6px">種類 <select id="chK">${Object.entries(KIND).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select> <label><input type="checkbox" id="chSt"> 堆疊</label></label>
      <div style="font-size:12px;color:var(--mut,#999)">每一列一個類別，用逗號或 Tab 隔開（可以直接從試算表貼上）。第一列可以寫數列名稱。圓餅圖只用第一欄數字。</div>
      <textarea id="chD" rows="8" style="width:100%;box-sizing:border-box;font-family:monospace;margin:6px 0"></textarea>
      <label style="display:block">標題 <input id="chT" style="width:70%"></label>
      <div style="margin:6px 0"><label><input type="checkbox" id="chV"> 顯示數值</label> <label><input type="checkbox" id="chG"> 格線</label></div>
      <div style="text-align:right;margin-top:8px"><button id="chC">取消</button> <button id="chOk" style="background:var(--acc,#2f6bff);color:var(--onacc,#fff)">${edit?'重新產生':'做出來'}</button></div>`;
    document.body.append(d);const $d=s=>d.querySelector(s);$d('#chK').value=sp.kind;$d('#chD').value=sp.data;$d('#chT').value=sp.title||'';$d('#chV').checked=sp.values!==false;$d('#chG').checked=sp.grid!==false;$d('#chSt').checked=!!sp.stack;
    $d('#chC').onclick=()=>d.remove();d.addEventListener('close',()=>d.remove());
    $d('#chOk').onclick=()=>{const nsp={...sp,kind:$d('#chK').value,data:$d('#chD').value,title:$d('#chT').value.trim(),values:$d('#chV').checked,grid:$d('#chG').checked,stack:$d('#chSt').checked};
      try{if(cur)rebuild(cur.g,nsp);else{const b=curBoard(),W=Math.round(b.w*.7),H=Math.round(Math.min(b.h*.6,W*.7));nsp.box={x:Math.round(b.x+(b.w-W)/2),y:Math.round(b.y+(b.h-H)/2),w:W,h:H};make(nsp);}
        const keep={...nsp};delete keep.box;try{localStorage.setItem('raby_ai_chart',JSON.stringify(keep));}catch(e){}d.remove();toast(cur?'圖表已重新產生':'圖表做好了，是一個群組：可以改顏色字型，選它再按「編輯圖表資料」改數字');}catch(e){toast(e.message);}};
    d.showModal();}
  reg('chart.make','做圖表（直條、橫條、折線、區域、圓餅、環圈），產生可編輯的向量群組','kind（column、bar、line、area、pie、donut）, data（"名稱,數列1,數列2\\n1月,10,20"；或 rows [[名稱,數字…]]＋series）, title, x, y, w, h（畫布座標，不給＝目前畫板中間）, stack, values（顯示數值）, grid, colors（色碼陣列）, hole（環圈內圈 0-0.9）',a=>{
    let data=a.data;if(!data&&Array.isArray(a.rows))data=[a.series?['',...a.series].join(','):null,...a.rows.map(r=>r.join(','))].filter(x=>x!=null).join('\n');if(!data)throw new Error('要給 data 或 rows');
    const b=curBoard(),W=+a.w||Math.round(b.w*.7),H=+a.h||Math.round(Math.min(b.h*.6,W*.7));const sp={kind:a.kind||'column',data,title:a.title||'',stack:!!a.stack,values:a.values!==false,grid:a.grid!==false,colors:Array.isArray(a.colors)?a.colors:null,hole:a.hole!=null?+a.hole:undefined,box:{x:a.x!=null?+a.x:Math.round(b.x+(b.w-W)/2),y:a.y!=null?+a.y:Math.round(b.y+(b.h-H)/2),w:W,h:H}};
    const objs=make(sp);return{group:objs[0].g,objects:objs.length};});
  reg('chart.edit','改選取圖表的資料或種類（在原本位置重新產生）','data, kind, title, stack, values, grid, colors',a=>{const cur=chartOf();if(!cur)throw new Error('先選一個圖表');const sp={...cur.spec};['data','kind','title','stack','values','grid','colors'].forEach(k=>{if(a[k]!=null)sp[k]=a[k];});const objs=rebuild(cur.g,sp);return{group:objs[0].g,objects:objs.length};});
  try{const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['圖表（直條、橫條、折線、圓餅）…','',()=>ui(false)],['編輯圖表資料…','',()=>ui(true)]);}catch(e){}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=chartOf();if(!c)return;const P=$('#props');if(!P)return;const box=el('div','chBox');const b=el('button','','編輯圖表資料…');b.id='bChartEdit';b.onclick=()=>ui(true);const t=el('div','','這是圖表（'+(KIND[c.spec.kind]||'')+'）。改資料會在原本位置重新產生。');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:4px 0';box.append(b,t);P.prepend(box);};
  window.aiChart={parse,nice,build,make,ui};
})();
/* v248 網格封套（像向量軟體「封套扭曲：用網格製作」）：選形狀或文字（文字先轉外框），畫面上出現 列×欄 的網格點，拖任何一點＝那附近跟著彎，
   網格線即時彎給你看。變形量用 Catmull-Rom 雙三次內插（每格之間是平滑的，不會在格線上折一下）。每段曲線先切成 4 小段再搬錨點和把手（warpSplit），
   結果是可以再編輯的路徑（不是即時封套）。可以改格數（改了會重設）、Shift 拖＝只水平或垂直、Enter 套用、Esc 取消。 */
(function(){
  function bboxOf(ps){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>p.subs.forEach(s=>s.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x);y1=Math.max(y1,n.y);})));return{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};}
  const cr=(p0,p1,p2,p3,t)=>.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t);
  /* D[r][c]=[dx,dy]，網格點 rows+1 × cols+1；回傳 (u,v)∈[0,1]² → 位移 */
  function interp(D,rows,cols){const g=(r,c,k)=>D[Math.max(0,Math.min(rows,r))][Math.max(0,Math.min(cols,c))][k];
    return(u,v)=>{const fu=Math.max(0,Math.min(1,u))*cols,fv=Math.max(0,Math.min(1,v))*rows;const c=Math.min(cols-1,Math.floor(fu)),r=Math.min(rows-1,Math.floor(fv)),tu=fu-c,tv=fv-r;
      const out=[0,0];for(let k=0;k<2;k++){const row=j=>cr(g(r+j,c-1,k),g(r+j,c,k),g(r+j,c+1,k),g(r+j,c+2,k),tu);out[k]=cr(row(-1),row(0),row(1),row(2),tv);}return out;};}
  const zeroD=(rows,cols)=>Array.from({length:rows+1},()=>Array.from({length:cols+1},()=>[0,0]));
  function meshApply(objs,bx,D,rows,cols){const ps=objs.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length)throw new Error('選取的東西不能彎（圖片不行，文字會先轉外框）');const I=interp(D,rows,cols);
    const f=(x,y)=>{const d=I((x-bx.x)/bx.w,(y-bx.y)/bx.h);return[x+d[0],y+d[1]];};
    return ps.map(p=>{const n={...p,subs:p.subs.map(s=>warpSplit(s,s.nodes.length>60?1:4))};mapSubs(n,n,f);return n;});}
  window.aiMeshWarp={apply:meshApply,interp};
  function targets(){let t=warpTargets();if(!t.length)throw new Error('先選形狀或文字');return t;}
  const clampN=(v,d)=>Math.max(1,Math.min(10,Math.round(+v||d)));
  reg('object.meshWarp','網格封套：把選取的形狀、文字照網格點彎曲（文字會先轉外框）','rows、cols（格數 1-10，預設 3）、moves（[[列,欄,dx,dy]…]，列欄從 0 算，0 到格數；dx dy 畫布像素）',a=>{const rows=clampN(a.rows,3),cols=clampN(a.cols,3);let t=targets();t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);
    const ps=t.map(o=>warpPrep(o)).filter(Boolean),bx=bboxOf(ps),D=zeroD(rows,cols);(a.moves||[]).forEach(m=>{const r=Math.round(+m[0]),c=Math.round(+m[1]);if(r<0||r>rows||c<0||c>cols)throw new Error('網格點 '+r+','+c+' 超出範圍（0-'+rows+'、0-'+cols+'）');D[r][c]=[+m[2]||0,+m[3]||0];});
    const res=meshApply(t,bx,D,rows,cols);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});S._lbl='網格封套';commit();return{objects:res.length,box:bx};});
  let A=null;
  function ui(){if(A)return;let t;try{t=targets();}catch(e){return toast(e.message);}const before=S.objs.slice(),selB=[...S.sel],hasText=t.some(o=>o.type==='text');
    if(hasText){t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);}const orig=t.map(o=>clone(o)),ps=orig.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length){S.objs=before;S.sel=selB;render();return toast('選取的東西不能彎');}
    const bx=bboxOf(ps),last=JSON.parse(localStorage.getItem('raby_ai_mesh')||'{}');A={rows:clampN(last.rows,3),cols:clampN(last.cols,3)};A.D=zeroD(A.rows,A.cols);
    const NS='http://www.w3.org/2000/svg',lay=document.createElement('div');lay.className='mwLay';lay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40';const sv=document.createElementNS(NS,'svg');sv.style.cssText='position:absolute;inset:0;width:100%;height:100%;overflow:visible';const pth=document.createElementNS(NS,'path');pth.setAttribute('fill','none');pth.setAttribute('stroke','#4da3ff');pth.setAttribute('stroke-width','1');sv.append(pth);lay.append(sv);
    let hs=[];const scr=c=>{const r=svg.getBoundingClientRect();return[r.left+S.panX+c[0]*S.zoom,r.top+S.panY+c[1]*S.zoom];};
    const ptOf=(u,v)=>{const d=interp(A.D,A.rows,A.cols)(u,v);return[bx.x+u*bx.w+d[0],bx.y+v*bx.h+d[1]];};
    const place=()=>{const I=interp(A.D,A.rows,A.cols),P=(u,v)=>{const d=I(u,v);return scr([bx.x+u*bx.w+d[0],bx.y+v*bx.h+d[1]]);};let d='';const N=24;
      for(let r=0;r<=A.rows;r++){for(let k=0;k<=N;k++){const p=P(k/N,r/A.rows);d+=(k?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1);}}
      for(let c=0;c<=A.cols;c++){for(let k=0;k<=N;k++){const p=P(c/A.cols,k/N);d+=(k?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1);}}pth.setAttribute('d',d);
      hs.forEach(h=>{const r=+h.dataset.r,c=+h.dataset.c,p=scr([bx.x+c/A.cols*bx.w+A.D[r][c][0],bx.y+r/A.rows*bx.h+A.D[r][c][1]]);h.style.left=p[0]+'px';h.style.top=p[1]+'px';});};
    let raf=0;const show=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;try{const res=meshApply(orig,bx,A.D,A.rows,A.cols);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});render();}catch(e){}place();});};
    const build=()=>{hs.forEach(h=>h.remove());hs=[];for(let r=0;r<=A.rows;r++)for(let c=0;c<=A.cols;c++){const h=document.createElement('div');h.dataset.r=r;h.dataset.c=c;h.className='mwH';h.style.cssText='position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;background:#fff;border:2px solid #4da3ff;border-radius:50%;pointer-events:auto;cursor:move;box-sizing:border-box';h.title='拖這個網格點（Shift＝只水平或垂直，點兩下＝回原位）';lay.append(h);hs.push(h);
      h.onpointerdown=e=>{e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);const s=toDoc(e),d0=A.D[r][c].slice();h.onpointermove=ev=>{const p=toDoc(ev);let dx=p.x-s.x,dy=p.y-s.y;if(ev.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}A.D[r][c]=[d0[0]+dx,d0[1]+dy];show();};h.onpointerup=()=>{h.onpointermove=null;};};
      h.ondblclick=e=>{e.stopPropagation();A.D[r][c]=[0,0];show();};}place();};
    const pan=document.createElement('div');pan.className='mwPan';pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:250px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML='<b style="display:block;margin-bottom:6px">網格封套</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:6px">拖網格點，附近會平滑地跟著彎。'+(hasText?'文字已先轉成外框（取消會還原）。':'')+'Enter 套用、Esc 取消。</div><div style="display:flex;gap:8px;align-items:center">列 <input type=number class=mwR min=1 max=10 style="width:48px"> 欄 <input type=number class=mwC min=1 max=10 style="width:48px"></div><div style="font-size:11px;color:var(--mut,#999);margin-top:4px">改格數會把網格重設</div><div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class=mwZ>重設</button><button class=mwN>取消</button><button class="mwO pri">套用</button></div>';
    document.body.append(lay,pan);const iR=pan.querySelector('.mwR'),iC=pan.querySelector('.mwC');iR.value=A.rows;iC.value=A.cols;
    const regrid=()=>{A.rows=clampN(iR.value,3);A.cols=clampN(iC.value,3);iR.value=A.rows;iC.value=A.cols;localStorage.setItem('raby_ai_mesh',JSON.stringify({rows:A.rows,cols:A.cols}));A.D=zeroD(A.rows,A.cols);build();show();};iR.onchange=regrid;iC.onchange=regrid;
    const end=ok=>{removeEventListener('keydown',kd,true);lay.remove();pan.remove();if(ok){S._lbl='網格封套';commit();toast('已彎好，錨點可以再用直接選取工具調');}else{S.objs=before;S.sel=selB;render();}A=null;window.__mwPlace=null;overlay.style.visibility='';};
    pan.querySelector('.mwZ').onclick=()=>{A.D=zeroD(A.rows,A.cols);show();};pan.querySelector('.mwN').onclick=()=>end(false);pan.querySelector('.mwO').onclick=()=>end(true);
    const kd=e=>{if(e.target.tagName==='INPUT'&&e.key!=='Escape'&&e.key!=='Enter')return;if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();if(e.target.tagName==='INPUT'){e.target.blur();regrid();return;}end(true);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false);}};addEventListener('keydown',kd,true);
    window.__mwPlace=place;window.__mwState=A;build();}
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(window.__mwPlace)__mwPlace();return x;};
  const _do=drawOverlay;drawOverlay=function(){const x=_do.apply(this,arguments);if(window.__mwPlace||window.__fdPlace)overlay.style.visibility='hidden';else overlay.style.visibility='';return x;};
  window.aiMeshWarpUI=ui;
  const m=MENUS.find(m=>m[0]==='效果');if(m){const i=m[1].findIndex(it=>it&&it[0].startsWith('自由扭曲'));m[1].splice(i>=0?i+1:m[1].length,0,['網格封套（拖網格點彎曲）…','',()=>ui()]);}
})();
/* v254 直排文字（像向量軟體的「直式文字工具」，做法自己寫）：文字物件 `o.vt=true`。每一行變一欄、由右往左，o.x＝第一欄的中線、o.y＝字的開頭；對齊（靠左／置中／靠右）＝靠上／置中／靠下。
   不靠瀏覽器的 SVG writing-mode（有的電腦字型沒有直排資料時字會疊在一起），自己排：`vLayout(o)` 算每個字的位置——中日韓字直立一格一字、英文數字和括號破折號轉 90°（tspan rotate="90"）、，。、放字格右上，
   每個字一個 tspan（x、y 都寫死），所以畫面、SVG、PNG、PDF 一樣；文字轉外框用同一份位置畫到 canvas 再描。畫面上打字的透明框改成直排（textarea writing-mode）。v521：`o.bh`＝框高，太長自動換欄（標點不放欄頭、開括號不放欄尾）；`o.tcy`＝兩位數字並排（縱中橫，改成直排時預設開，以前做的檔照舊不變）。 */
(function(){
  const ROT=/[（）「」『』【】〔〕《》〈〉〖〗｛｝［］—–…～ー\-\(\)\[\]{}<>~_]/,CORNER=/[，。、．]/,CJK=/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F\uAC00-\uD7AF]/;
  function vLayout(o){const fs=o.size,ls0=(o.ls||0)/1000*fs,al={start:0,middle:.5,end:1}[o.anchor]||0;tMeasure.font=`${o.italic?'italic ':''}${o.weight||400} ${fs}px ${o.font||'sans-serif'}`;tMeasure.letterSpacing='0px';
    const HD='，。、；：！？）」』】》〉〕］｝,.;:!?)]}%',OP='（(「『【《〈〔［｛[{',H=o.bh>0?o.bh:Infinity,cols=[];let T0=0;
    for(const line of String(o.text||'').split('\n')){const K=[],A=[...line];let ti=T0;T0+=line.length+1;for(let i=0;i<A.length;i++){const ch=A[i];let t,adv,s=ch;const st=o.rich?aiRich.style(o,ti):null,fs=st?st.size:o.size,ls=st?st.ls:ls0;if(st)tMeasure.font=aiRich.css(st);
        if(o.tcy&&/[0-9]/.test(ch)&&/[0-9]/.test(A[i+1]||'')&&!/[0-9A-Za-z.,%]/.test(A[i+2]||'')&&!/[0-9A-Za-z.,]/.test(A[i-1]||'')){t='tcy';s=ch+A[i+1];adv=fs;i++;}
        else if(ch===' '||ch==='\t'){t='sp';adv=fs*.35;}else if(CJK.test(ch)&&!ROT.test(ch)){t=CORNER.test(ch)?'corner':'up';adv=fs;}else{t='rot';adv=tMeasure.measureText(ch).width;}K.push({ch:s,t,adv,z:fs,ls,at:ti,w:t==='rot'&&/[A-Za-z0-9'’]/.test(ch)});ti+=s.length;}const L0=ti;
      let c=[],len=0,la=L0-line.length;const add=g=>{c.push(g);len+=g.adv+g.ls;},flush=(mv,nx)=>{cols.push({g:c,len,a:la,b:c.length?c[c.length-1].at+c[c.length-1].ch.length:la});c=[];len=0;la=nx;mv.forEach(add);};
      for(let i=0;i<K.length;i++){const g=K[i];/* 英文字整個一起換 */let n=g.adv;if(g.w&&!(i&&K[i-1].w))for(let k=i+1;k<K.length&&K[k].w;k++)n+=K[k].ls+K[k].adv;if(n>H)n=g.adv;
        if(c.length&&len+n>H+.01&&!HD.includes(g.ch)&&!(g.w&&i&&K[i-1].w&&len+g.adv<=H)){if(g.t==='sp')continue;const mv=[];while(c.length>1&&OP.includes(c[c.length-1].ch)){const q=c.pop();len-=q.adv+q.ls;mv.unshift(q);}flush(mv,mv.length?mv[0].at:g.at);}add(g);}
      flush([]);}
    /* 每欄寬照那一欄最大的字；C 給畫面上打字算游標、反白 */
    const out=[],C=[];let cx=o.x,pw=0;cols.forEach((q,i)=>{let z=0;for(const g of q.g)z=Math.max(z,g.z);if(!z)z=o.rich?aiRich.maxZ(o,q.a,q.a):o.size;const w=z*(o.lh||1.25);if(i)cx-=(pw+w)/2;pw=w;let y=o.y-q.len*al;C.push({a:q.a,b:q.b,cx,w,z,y,g:q.g});
      for(const g of q.g){const fs=g.z,at=g.at;g.y=y;if(g.t==='up')out.push({ch:g.ch,x:cx-fs/2,y:y+fs*.88,at,z:fs});else if(g.t==='tcy'){tMeasure.font=o.rich?aiRich.css(aiRich.style(o,at)):`${o.italic?'italic ':''}${o.weight||400} ${fs}px ${o.font||'sans-serif'}`;const a=tMeasure.measureText(g.ch[0]).width,w=a+tMeasure.measureText(g.ch[1]).width;out.push({ch:g.ch[0],x:cx-w/2,y:y+fs*.86,at,z:fs},{ch:g.ch[1],x:cx-w/2+a,y:y+fs*.86,at:at+1,z:fs});}else if(g.t==='corner')out.push({ch:g.ch,x:cx-fs/2+fs*.55,y:y+fs*.88-fs*.6,at,z:fs});else if(g.t==='rot')out.push({ch:g.ch,x:cx-fs*.36,y,rot:90,at,z:fs});y+=g.adv+g.ls;}});out.C=C;out.cols=cols.length;return out;}
  const _sp=spec;spec=function(o){const r=_sp.apply(this,arguments);if(o&&o.type==='text'&&o.vt&&!tpOf(o)){r.a['text-anchor']='start';delete r.a['letter-spacing'];if(o.ul)delete r.a['text-decoration'];}return r;};
  const _tk=tParaKey;tParaKey=function(o){return _tk(o)+(o.vt?',vt,'+[o.font,o.weight,o.italic,o.ls,o.anchor,o.y,o.bh||'',o.tcy?1:''].join(','):'');};
  const _ts=tSpanList;tSpanList=function(o){if(!o.vt)return _ts(o);const R2=v=>Math.round(v*100)/100;const L=vLayout(o);if(!L.length)return[{s:' ',a:{x:R2(o.x),y:R2(o.y)}}];return L.map(g=>{const a={x:R2(g.x),y:R2(g.y)};if(g.rot)a.rotate=g.rot;return{s:g.ch,a,at:g.at};});};
  const _ot=outlineText;outlineText=function(o){if(!o||o.type!=='text'||!o.vt)return _ot.apply(this,arguments);
    const L=vLayout(o);if(!L.length)throw new Error('這段文字沒有可以轉的筆畫');const k=clamp(220/o.size,.05,40),fs=o.size,pad=fs*.8;
    const x0=Math.min(...L.map(g=>g.x))-pad,y0=Math.min(...L.map(g=>g.y))-fs-pad,x1=Math.max(...L.map(g=>g.x))+fs+pad,y1=Math.max(...L.map(g=>g.y))+fs+pad;
    const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});c.width=Math.ceil((x1-x0)*k);c.height=Math.ceil((y1-y0)*k);if(c.width*c.height>36e6)throw new Error('文字太長，請分段轉外框');
    x.font=`${o.italic?'italic ':''}${o.weight||400} ${fs*k}px ${o.font}`;x.fillStyle='#000';x.textAlign='left';x.textBaseline='alphabetic';
    L.forEach(g=>{const X=(g.x-x0)*k,Y=(g.y-y0)*k;if(g.rot){x.save();x.translate(X,Y);x.rotate(Math.PI/2);x.fillText(g.ch,0,0);x.restore();}else x.fillText(g.ch,X,Y);});
    const subs=softSubs(new Uint32Array(x.getImageData(0,0,c.width,c.height).data.buffer),c.width,c.height,k);if(!subs.length)throw new Error('這段文字沒有可以轉的筆畫');const bo=tboxes.get(o.id);
    const n={...clone(o),type:'path',subs,name:'外框 '+o.text.slice(0,12)};['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','rot','vt','bw','bh','tcy'].forEach(kk=>delete n[kk]);n.rot=0;
    mapSubs(n,n,(px,py)=>[x0+px/k,y0+py/k]);if(o.rot&&bo)mapSubs(n,n,(px,py)=>rotP(px,py,bo.x+bo.width/2,bo.y+bo.height/2,rad(o.rot)));
    S.objs[S.objs.indexOf(o)]=n;S.sel=[n.id];return n;};
  function setV(objs,on){const l=objs.filter(o=>o.type==='text');if(!l.length)throw new Error('先選文字');let tp=0;l.forEach(o=>{if(tpOf(o)){tp++;return;}const b=tboxes.get(o.id);const nv=on==null?!o.vt:!!on;if(nv===!!o.vt)return;
      if(b){/* 換方向時讓文字留在原本的位置：直排＝右上角對齊原本的右上，橫排＝左上 */if(nv){o.x=b.x+b.width-o.size/2;o.y=b.y;}else{o.x=b.x;o.y=b.y+o.size*.88;}if(o.anchor&&o.anchor!=='start'){o.anchor='start';}}
      /* 有框的照樣有框，換成另一個方向自動換行 */if(nv){if(o.bw>0){o.bh=Math.max(o.size*2,Math.round(b&&b.height>o.size*3?b.height:o.bw));delete o.bw;}o.vt=true;o.tcy=true;}else{delete o.vt;delete o.tcy;if(o.bh>0){o.bw=Math.max(o.size*2,Math.round(b&&b.width>o.size*3?b.width:o.bh));delete o.bh;}}});if(tp)toast('沿路徑的文字不能改直排');return l.filter(o=>!tpOf(o)).length;}
  reg('text.vertical','文字改直排／橫排（中文直立、由右往左一欄一欄）','on（true＝直排、false＝橫排、不給＝切換）, objects（id 陣列，不給＝選取的）',a=>{a=a||{};const objs=a.objects?a.objects.map(id=>byId(+id)).filter(Boolean):selObjs();const n=setV(objs,a.on);return{changed:n,vertical:!!(objs[0]&&objs[0].vt)};});
  try{const m=MENUS.find(m=>m[0]==='文字');if(m)m[1].push(null,['直排／橫排切換','',()=>{try{runCmd('text.vertical',{});commit();}catch(e){toast(e.message);}}]);}catch(e){}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const l=selObjs();if(l.length!==1||l[0].type!=='text'||tpOf(l[0]))return;const o=l[0],ta=document.getElementById('pText');if(!ta)return;
    const r=el('div','row');r.className='row vtRow';const lb=el('label','','排列');const s=el('select');s.id='aiVt';s.append(new Option('橫排','h'),new Option('直排（由右往左）','v'));s.value=o.vt?'v':'h';
    s.onchange=()=>{try{runCmd('text.vertical',{on:s.value==='v'});commit();buildProps();if(s.value==='v')toast('直排：對齊的靠左／置中／靠右＝靠上／置中／靠下');}catch(e){toast(e.message);}};r.append(lb,s);ta.after(r);
    if(o.vt){[...P0().querySelectorAll('.row,label')].filter(k=>/^(段落文字框（固定寬度|框寬)/.test(k.textContent.trim())).forEach(k=>k.remove());
      const c=uiCheck(()=>!!o.bh,v=>{setBh(o,v?1:0);commit();buildProps();},'段落文字框（固定高度、自動換欄）'),c2=uiCheck(()=>!!o.tcy,v=>{if(v)o.tcy=true;else delete o.tcy;},'兩位數字並排（像 12 月）'),a=uiRow('',c),b2=uiRow('',c2);a.classList.add('vtRow');b2.classList.add('vtRow');r.after(a);let z=a;if(o.bh){const h=uiRow('框高',uiNum(()=>o.bh,v=>{o.bh=Math.max(o.size,v);},{u:1}));h.classList.add('vtRow');a.after(h);z=h;}z.after(b2);refreshProps();}
    }catch(e){console.warn(e);}};
  const P0=()=>$('#props');
  function setBh(o,v){if(!v){delete o.bh;return;}const b=tboxes.get(o.id);o.bh=v===1?Math.max(o.size*2,Math.round(b?b.height:o.size*8)):Math.max(o.size,v);}
  window.aiVerticalBox=setBh;
  window.aiVertical={setV,vLayout};
})();

/* ---------- v260 形狀畫筆（隨手畫 → 自動變成乾淨的圓、矩形、三角形、多邊形、直線；來回塗抹＝刪掉）＋清理 ---------- */
(function(){
  function dp(P,eps){if(P.length<3)return P.slice();let mx=0,ix=0;const a=P[0],b=P[P.length-1],L=Math.hypot(b.x-a.x,b.y-a.y)||1e-9;
    for(let i=1;i<P.length-1;i++){const d=Math.abs((b.x-a.x)*(a.y-P[i].y)-(a.x-P[i].x)*(b.y-a.y))/L;if(d>mx){mx=d;ix=i;}}if(mx<=eps)return[a,b];return dp(P.slice(0,ix+1),eps).slice(0,-1).concat(dp(P.slice(ix),eps));}
  function dpClosed(P,eps){/* 從離起點最遠的點切成兩半各自簡化 */let far=0,fi=0;for(let i=1;i<P.length;i++){const d=Math.hypot(P[i].x-P[0].x,P[i].y-P[0].y);if(d>far){far=d;fi=i;}}
    const A=dp(P.slice(0,fi+1),eps),B=dp(P.slice(fi).concat([P[0]]),eps);return A.slice(0,-1).concat(B.slice(0,-1));}
  /* 辨識：回傳 {k:'line'|'ellipse'|'rect'|'tri'|'poly'|'scribble'|null,...} */
  function classify(P){if(P.length<3)return null;let len=0,x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<P.length;i++){const p=P[i];x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);if(i)len+=Math.hypot(p.x-P[i-1].x,p.y-P[i-1].y);}
    const W=x1-x0,H=y1-y0,diag=Math.hypot(W,H)||1;if(len<4)return null;const a=P[0],b=P[P.length-1],gap=Math.hypot(b.x-a.x,b.y-a.y);
    /* 塗抹：方向來回很多次 */let rev=0,pd=null;for(let i=4;i<P.length;i+=2){const dx=P[i].x-P[i-4].x,dy=P[i].y-P[i-4].y;if(Math.hypot(dx,dy)<diag*.04)continue;const d=Math.atan2(dy,dx);if(pd!=null){let t=Math.abs(d-pd);if(t>Math.PI)t=2*Math.PI-t;if(t>2.3)rev++;}pd=d;}
    if(rev>=4&&len>diag*3.2)return{k:'scribble',box:[x0,y0,x1,y1]};
    /* 直線 */let mxd=0;for(const p of P){const d=Math.abs((b.x-a.x)*(a.y-p.y)-(a.x-p.x)*(b.y-a.y))/(gap||1);mxd=Math.max(mxd,d);}
    if(gap>len*.85&&mxd<Math.max(3,gap*.08)){let ang=Math.atan2(b.y-a.y,b.x-a.x);const sn=Math.round(ang/(Math.PI/4))*Math.PI/4;if(Math.abs(ang-sn)<.11)ang=sn;const m={x:(a.x+b.x)/2,y:(a.y+b.y)/2},h=gap/2;
      return{k:'line',a:{x:m.x-Math.cos(ang)*h,y:m.y-Math.sin(ang)*h},b:{x:m.x+Math.cos(ang)*h,y:m.y+Math.sin(ang)*h}};}
    if(gap>Math.max(len*.22,diag*.35))return null;/* 沒有圍起來：照原樣（不辨識） */
    /* 主軸方向（PCA） */let cx=0,cy=0;for(const p of P){cx+=p.x;cy+=p.y;}cx/=P.length;cy/=P.length;let sxx=0,syy=0,sxy=0;for(const p of P){const dx=p.x-cx,dy=p.y-cy;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
    let th=.5*Math.atan2(2*sxy,sxx-syy);const rot=(p,t)=>({x:(p.x-cx)*Math.cos(-t)-(p.y-cy)*Math.sin(-t),y:(p.x-cx)*Math.sin(-t)+(p.y-cy)*Math.cos(-t)});
    const snapT=t=>{const s=Math.round(t/(Math.PI/2))*(Math.PI/2);return Math.abs(t-s)<.14?s:t;};
    /* 多邊形角點（差不多一直線的點、太近的點拿掉） */const C=dpClosed(P,diag*.075);for(let ch=true;ch&&C.length>3;){ch=false;for(let i=0;i<C.length;i++){const p=C[(i+C.length-1)%C.length],q=C[i],r=C[(i+1)%C.length];
      const v1=Math.atan2(p.y-q.y,p.x-q.x),v2=Math.atan2(r.y-q.y,r.x-q.x);let d=Math.abs(v1-v2)*180/Math.PI;if(d>180)d=360-d;if(d>150||Math.hypot(r.x-q.x,r.y-q.y)<diag*.06){C.splice(i,1);ch=true;break;}}}
    const angOK=(Q,deg)=>{for(let i=0;i<Q.length;i++){const p=Q[(i+Q.length-1)%Q.length],q=Q[i],r=Q[(i+1)%Q.length];const v1=Math.atan2(p.y-q.y,p.x-q.x),v2=Math.atan2(r.y-q.y,r.x-q.x);let d=Math.abs(v1-v2)*180/Math.PI;if(d>180)d=360-d;if(Math.abs(d-deg)>22)return false;}return true;};
    /* 橢圓誤差 */const T=snapT(th),R=P.map(p=>rot(p,T));let rx=0,ry=0;for(const p of R){rx=Math.max(rx,Math.abs(p.x));ry=Math.max(ry,Math.abs(p.y));}
    let rxs=0,rys=0;{const ux=R.map(p=>Math.abs(p.x)).sort((a,b)=>a-b),uy=R.map(p=>Math.abs(p.y)).sort((a,b)=>a-b);rxs=ux[Math.floor(ux.length*.95)];rys=uy[Math.floor(uy.length*.95)];}
    let ee=0;for(const p of R)ee+=Math.abs(Math.hypot(p.x/(rxs||1),p.y/(rys||1))-1);ee/=R.length;
    /* 矩形誤差：點到外框邊的距離 */let re=0;for(const p of R){const dx=rxs-Math.abs(p.x),dy=rys-Math.abs(p.y);re+=Math.min(Math.abs(dx)/(rxs||1),Math.abs(dy)/(rys||1));}re/=R.length;
    const corners=C.length;
    const ell=()=>{let w=rxs,h=rys;if(Math.abs(w-h)<Math.max(w,h)*.12){const m=(w+h)/2;w=h=m;}return{k:'ellipse',cx,cy,rx:w,ry:h,t:T};};
    let pe=0;for(const p of P){let m=1e9;for(let i=0;i<corners;i++){const A=C[i],B=C[(i+1)%corners],vx=B.x-A.x,vy=B.y-A.y,L2=vx*vx+vy*vy||1,u=Math.max(0,Math.min(1,((p.x-A.x)*vx+(p.y-A.y)*vy)/L2));m=Math.min(m,Math.hypot(A.x+vx*u-p.x,A.y+vy*u-p.y));}pe+=m;}pe/=P.length;
    const de=ee*(rxs+rys)/2,polyBetter=corners>=3&&corners<=8&&pe<de*.6;
    if(!polyBetter&&ee<.09)return ell();
    if(corners===3)return{k:'tri',pts:C};
    if(corners===4){if(!angOK(C,90))return{k:'poly',pts:C};let sx=0,sy=0;for(let i=0;i<4;i++){const p=C[i],q=C[(i+1)%4],g=Math.atan2(q.y-p.y,q.x-p.x)*4;sx+=Math.cos(g);sy+=Math.sin(g);}
      const t2=snapT(Math.atan2(sy,sx)/4),R2=P.map(p=>rot(p,t2)),qx=R2.map(p=>Math.abs(p.x)).sort((a,b)=>a-b),qy=R2.map(p=>Math.abs(p.y)).sort((a,b)=>a-b);const w=qx[Math.floor(qx.length*.95)],h=qy[Math.floor(qy.length*.95)];
      let r2=0;for(const p of R2)r2+=Math.min(Math.abs(w-Math.abs(p.x))/(w||1),Math.abs(h-Math.abs(p.y))/(h||1));r2/=R2.length;return r2<.15?{k:'rect',cx,cy,w:w*2,h:h*2,t:t2}:{k:'poly',pts:C};}
    if(ee<.13&&!polyBetter)return ell();
    if(corners>=5&&corners<=10)return{k:'poly',pts:C};
    return ee<.2?ell():null;}
  const pathFrom=(pts,closed,name)=>{const o=newObj('path',{subs:[{closed,nodes:pts.map(p=>N(p.x,p.y))}]});o.name=autoName(name);if(!closed){o.fill.t='none';o.stroke.on=true;if(!(o.stroke.w>0))o.stroke.w=2;}return o;};
  function make(r){if(!r)return null;const tr=(x,y,t,cx,cy)=>({x:cx+x*Math.cos(t)-y*Math.sin(t),y:cy+x*Math.sin(t)+y*Math.cos(t)});
    if(r.k==='line')return pathFrom([r.a,r.b],false,'直線');
    if(r.k==='tri')return pathFrom(r.pts,true,'三角形');
    if(r.k==='poly')return pathFrom(r.pts,true,'多邊形');
    if(r.k==='rect'){if(Math.abs(r.t%(Math.PI/2))<1e-6){const sw=Math.abs(Math.round(r.t/(Math.PI/2)))%2===1;const w=sw?r.h:r.w,h=sw?r.w:r.h;const o=newObj('rect',{x:r.cx-w/2,y:r.cy-h/2,w,h});o.name=autoName('矩形');return o;}
      return pathFrom([[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>tr(a*r.w/2,b*r.h/2,r.t,r.cx,r.cy)),true,'矩形');}
    if(r.k==='ellipse'){if(Math.abs(r.t%(Math.PI/2))<1e-6||Math.abs(r.rx-r.ry)<1e-6){const sw=Math.abs(Math.round(r.t/(Math.PI/2)))%2===1;const o=newObj('ellipse',{cx:r.cx,cy:r.cy,rx:sw?r.ry:r.rx,ry:sw?r.rx:r.ry});o.name=(Math.abs(r.rx-r.ry)<1e-6?'圓形 ':'橢圓 ')+o.id;return o;}
      const k=.5523,pts=[[1,0],[0,1],[-1,0],[0,-1]],nodes=pts.map(([a,b])=>{const p=tr(a*r.rx,b*r.ry,r.t,r.cx,r.cy),i=tr(a*r.rx+b*k*r.rx,b*r.ry-a*k*r.ry,r.t,r.cx,r.cy),o=tr(a*r.rx-b*k*r.rx,b*r.ry+a*k*r.ry,r.t,r.cx,r.cy);return{x:p.x,y:p.y,ix:i.x,iy:i.y,ox:o.x,oy:o.y,t:'s'};});
      const o=newObj('path',{subs:[{closed:true,nodes}]});o.name=autoName('橢圓');return o;}
    return null;}
  function scribbleDel(P){const vis=S.objs.filter(o=>V(o)&&!Lk(o));const hit=[];for(const o of vis){const b=aabb([o]);if(!b)continue;let n=0;for(const p of P)if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)n++;if(n>=Math.max(3,P.length*.25))hit.push(o.id);}
    if(!hit.length)return 0;const ids=new Set(hit);S.objs=S.objs.filter(o=>!ids.has(o.id));S.sel=[];return hit.length;}
  /* 工具 */
  const ic='<path d="M4 15c2-6 5-9 9-9"/><rect x="11" y="3" width="6" height="6" rx="1"/><circle cx="5" cy="15" r="1.6"/>';
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="pencil"]');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>形狀畫筆</span>';
    b.dataset.t='shaper';b.title='隨手畫一個圓、方、三角形、直線，放開就變成工整的形狀；來回塗抹＝刪掉 (Shift+N)';b.setAttribute('aria-label',b.title);b.append(el('i','kb','Shift+N'));b.onclick=()=>setTool('shaper');after?after.after(b):tb.append(b);}
  Object.assign(LABEL,{shaper:'形狀畫筆'});Object.assign(HINTS,{shaper:'隨手畫：圓、橢圓、方、三角形、多邊形、直線會自動變工整；在東西上來回塗抹＝刪掉'});
  let D=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='shaper'||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const p=toDoc(e);
    const t=pathFrom([p,p],false,'形狀畫筆暫時');t.stroke.c='#3b82f6';t.stroke.w=Math.max(1,1.5/S.zoom);t._tmp=1;S.objs.push(t);D={pts:[p],tmp:t};render();},true);
  svg.addEventListener('pointermove',e=>{if(!D)return;e.stopImmediatePropagation();const p=toDoc(e),q=D.pts[D.pts.length-1];if(Math.hypot(p.x-q.x,p.y-q.y)*S.zoom<1.5)return;D.pts.push(p);D.tmp.subs[0].nodes.push(N(p.x,p.y));render([D.tmp]);},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;S.objs=S.objs.filter(o=>o!==d.tmp);const r=run(d.pts);render();if(r)toast(r);},true);
  function run(P){const r=classify(P);if(!r){S.sel=[];return P.length>3?'認不出形狀（請畫成圍起來的圓、方、三角形，或一條直線）':'';}
    if(r.k==='scribble'){const n=scribbleDel(P);if(!n)return'塗抹到的地方沒有東西可以刪';S._lbl='形狀畫筆：刪除';commit();return'刪掉 '+n+' 個物件';}
    const o=make(r);S.objs.push(o);S.sel=[o.id];S._lbl='形狀畫筆：'+o.name.replace(/ \d+$/,'');commit();buildProps&&buildProps();return'';}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='N'||e.key==='n')){e.preventDefault();e.stopImmediatePropagation();setTool('shaper');toast(HINTS.shaper);}},true);
  /* 清理 */
  function cleanup(o){o=Object.assign({stray:true,empty:true,unpainted:true},o||{});const del=new Set(),why={stray:0,empty:0,unpainted:0};const masks=new Set(S.objs.filter(x=>x.isMask).map(x=>x.id));
    for(const x of S.objs){if(Lk(x))continue;
      if(o.empty&&x.type==='text'&&!String(x.text||'').trim()){del.add(x.id);why.empty++;continue;}
      if(x.type==='path'&&o.stray){const subs=(x.subs||[]).filter(s=>{const n=s.nodes||[];if(n.length<2)return false;let mx=0;for(const q of n)mx=Math.max(mx,Math.hypot(q.x-n[0].x,q.y-n[0].y),Math.hypot(q.ox-n[0].x,q.oy-n[0].y));return mx>.5;});
        if(!subs.length){del.add(x.id);why.stray++;continue;}}
      if(o.unpainted&&(x.type==='path'||x.type==='rect'||x.type==='ellipse')&&!x.isMask&&!masks.has(x.id)){const f=x.fill||{},s=x.stroke||{};const noFill=f.t==='none'||(f.t==='solid'&&(f.c==='none'||f.op===0));const noStroke=!s.on||!(s.w>0);const ap=x.ap&&x.ap.length;
        if(noFill&&noStroke&&!ap&&!x.tp&&!(S.objs.some(y=>y.tp===x.id))){del.add(x.id);why.unpainted++;}}}
    if(!del.size)return{removed:0,...why};S.objs=S.objs.filter(x=>!del.has(x.id));S.sel=S.sel.filter(i=>!del.has(i));S._lbl='清理';return{removed:del.size,...why};}
  window.aiShaper={classify,make,run,cleanup};
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(null,['清理（孤立點、空白文字、看不到的形狀）','',()=>{const r=cleanup();if(r.removed){commit();render();toast(`清掉 ${r.removed} 個：孤立點 ${r.stray}、空白文字 ${r.empty}、沒填色也沒外框 ${r.unpainted}`);}else toast('沒有需要清理的東西');}]);
  if(M['檢視'])M['檢視'].push(['形狀畫筆','Shift+N',()=>setTool('shaper')]);
  reg('shaper.draw','形狀畫筆：給一串隨手畫的點，自動變成工整的形狀（或塗抹刪除）','points:[[x,y]…]（畫布座標）',a=>{const P=(a.points||[]).map(p=>Array.isArray(p)?{x:+p[0],y:+p[1]}:{x:+p.x,y:+p.y});if(P.length<3)throw new Error('要給 3 個以上的點');
    const r=classify(P);const n0=S.objs.length;const msg=run(P);const o=S.sel.length===1?S.objs.find(x=>x.id===S.sel[0]):null;return{nocommit:true,result:{kind:r?r.k:null,msg,object:o&&n0<S.objs.length?{id:o.id,type:o.type,name:o.name}:null}};});
  reg('doc.cleanup','清理：刪掉孤立點、空白文字、沒填色也沒外框的形狀','stray, empty, unpainted（各自 false＝不清）',a=>{const r=cleanup(a);if(r.removed){commit();render();}return{nocommit:true,result:r};});
})();
/* v266 裁切影像（像向量軟體的「裁切影像」）：選一張圖片，畫面上出現裁切框（8 個控制點，框裡拖＝移動），Enter／套用＝真的把圖片裁掉
   （圖片資料變小，不是遮色片），可以順便把解析度降到「印刷解析度」需要的大小（檔案更小）。旋轉過的圖片照圖片自己的方向裁。
   框是用「圖片沒轉之前」的座標（跟 o.x、o.y 同一套）記，套用後新的中心照角度換算回去，所以圖片不會跳。 */
(function(){
  const loadIm=src=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error('圖片讀不到'));im.src=src;});
  async function crop(o,r,opt){opt=opt||{};if(!o||o.type!=='image')throw new Error('請先選一張圖片');
    const x0=Math.max(o.x,r.x),y0=Math.max(o.y,r.y),x1=Math.min(o.x+o.w,r.x+r.w),y1=Math.min(o.y+o.h,r.y+r.h);if(x1-x0<1||y1-y0<1)throw new Error('裁切框要在圖片裡面');
    const im=await loadIm(o.href),kx=im.naturalWidth/o.w,ky=im.naturalHeight/o.h,sx=(x0-o.x)*kx,sy=(y0-o.y)*ky,sw=(x1-x0)*kx,sh=(y1-y0)*ky;
    let k=1;if(opt.ppi>0){const need=(x1-x0)*opt.ppi/96;if(sw>need)k=need/sw;}if(opt.maxLong>0){const L=Math.max(sw,sh)*k;if(L>opt.maxLong)k*=opt.maxLong/L;}
    const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(sw*k));cv.height=Math.max(1,Math.round(sh*k));const c=cv.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(im,sx,sy,sw,sh,0,0,cv.width,cv.height);
    let alpha=false;try{const d=c.getImageData(0,0,cv.width,cv.height).data;for(let i=3;i<d.length;i+=16)if(d[i]<255){alpha=true;break;}}catch(e){alpha=true;}
    const keepPng=alpha||/^data:image\/png/.test(o.href)&&opt.jpg!==true;const href=keepPng?cv.toDataURL('image/png'):cv.toDataURL('image/jpeg',opt.q||.92);
    const ocx=o.x+o.w/2,ocy=o.y+o.h/2,ncx=(x0+x1)/2,ncy=(y0+y1)/2,[cx,cy]=o.rot?rotP(ncx,ncy,ocx,ocy,rad(o.rot)):[ncx,ncy];
    const before=o.href.length;o.href=href;o.w=x1-x0;o.h=y1-y0;o.x=cx-o.w/2;o.y=cy-o.h/2;
    return{w:cv.width,h:cv.height,png:keepPng,bytesBefore:before,bytesAfter:href.length};}
  window.aiCropImage=crop;
  reg('image.crop','裁切影像：把圖片真的裁小（不是遮色片），可以順便降解析度','object, x, y, w, h（畫布座標，照圖片沒轉之前的方向；不給＝不裁只降解析度）, ppi（照印刷解析度降，例如 300）, maxLong（長邊最多幾像素）',async a=>{
    const o=a.object!=null?byId(+a.object):selObjs()[0];if(!o||o.type!=='image')throw new Error('請先選一張圖片');const r={x:a.x??o.x,y:a.y??o.y,w:a.w??o.w,h:a.h??o.h};
    const res=await crop(o,r,{ppi:+a.ppi||0,maxLong:+a.maxLong||0});S.sel=[o.id];S._lbl='裁切影像';commit();return res;});
  let U=null;
  function ui(){if(U)return;const o=selObjs()[0];if(!o||o.type!=='image'||selObjs().length!==1)return toast('先選一張圖片');if(Lk(o))return toast('這張圖片鎖住了');
    U={o,r:{x:o.x,y:o.y,w:o.w,h:o.h}};const lay=document.createElement('div');lay.className='ciLay';lay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40';
    const box=document.createElement('div');box.style.cssText='position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:auto;cursor:move;outline:1.5px solid #fff;box-shadow:0 0 0 1px #000,0 0 0 100000px rgba(0,0,0,.45);background-image:linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,.35));background-size:100% 1px,100% 1px,1px 100%,1px 100%;background-position:0 33.33%,0 66.66%,33.33% 0,66.66% 0;background-repeat:no-repeat';
    lay.append(box);const H=['nw','n','ne','e','se','s','sw','w'],hs=H.map(p=>{const h=document.createElement('div');h.dataset.p=p;h.style.cssText='position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;background:#fff;border:1.5px solid #222;box-sizing:border-box;pointer-events:auto;cursor:'+p+'-resize';box.append(h);return h;});
    const pan=document.createElement('div');pan.className='ciPan';pan.style.cssText='position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:41;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:12px;padding:8px 12px;display:flex;gap:8px;align-items:center;font-size:12px;box-shadow:0 6px 24px rgba(0,0,0,.4)';
    pan.innerHTML='<b>裁切影像</b><span class="ciInfo" style="color:var(--mut,#999)"></span><label>解析度 <select class="ciPpi"><option value="0">保留原本</option><option value="300">印刷 300ppi</option><option value="150">150ppi</option><option value="72">螢幕 72ppi</option></select></label><button class="ciN">取消</button><button class="ciO" style="background:var(--acc,#4da3ff);color:var(--onacc,#fff)">套用（Enter）</button>';document.body.append(lay,pan);
    const im=new Image();im.src=o.href;
    const place=()=>{const r=svg.getBoundingClientRect(),z=S.zoom,R0=U.r,a=o.rot||0,ocx=o.x+o.w/2,ocy=o.y+o.h/2;const[px,py]=a?rotP(R0.x,R0.y,ocx,ocy,rad(a)):[R0.x,R0.y];
      box.style.left=(r.left+S.panX+px*z)+'px';box.style.top=(r.top+S.panY+py*z)+'px';box.style.width=R0.w*z+'px';box.style.height=R0.h*z+'px';box.style.transform=a?`rotate(${a}deg)`:'';
      const pos={nw:[0,0],n:[.5,0],ne:[1,0],e:[1,.5],se:[1,1],s:[.5,1],sw:[0,1],w:[0,.5]};hs.forEach(h=>{const p=pos[h.dataset.p];h.style.left=p[0]*100+'%';h.style.top=p[1]*100+'%';});
      const kx=(im.naturalWidth||0)/o.w;pan.querySelector('.ciInfo').textContent=kx?`${Math.round(R0.w*kx)}×${Math.round(R0.h*kx)} 像素`:'';};
    im.onload=place;
    const toLocal=e=>{const r=svg.getBoundingClientRect(),z=S.zoom;let x=(e.clientX-r.left-S.panX)/z,y=(e.clientY-r.top-S.panY)/z;if(o.rot)[x,y]=rotP(x,y,o.x+o.w/2,o.y+o.h/2,-rad(o.rot));return[x,y];};
    let D=null;const down=e=>{e.preventDefault();e.stopPropagation();const p=e.target.dataset.p||'move';D={p,s:toLocal(e),r0:{...U.r},ratio:U.r.w/U.r.h};box.setPointerCapture(e.pointerId);};
    box.addEventListener('pointerdown',down);
    box.addEventListener('pointermove',e=>{if(!D)return;const[x,y]=toLocal(e),dx=x-D.s[0],dy=y-D.s[1],r0=D.r0,mn=4;let X0=r0.x,Y0=r0.y,X1=r0.x+r0.w,Y1=r0.y+r0.h;
      if(D.p==='move'){const w=r0.w,h=r0.h;X0=clamp(r0.x+dx,o.x,o.x+o.w-w);Y0=clamp(r0.y+dy,o.y,o.y+o.h-h);X1=X0+w;Y1=Y0+h;}
      else{if(D.p.includes('w'))X0=clamp(r0.x+dx,o.x,X1-mn);if(D.p.includes('e'))X1=clamp(X1+dx,X0+mn,o.x+o.w);if(D.p.includes('n'))Y0=clamp(r0.y+dy,o.y,Y1-mn);if(D.p.includes('s'))Y1=clamp(Y1+dy,Y0+mn,o.y+o.h);
        if(e.shiftKey&&D.p.length===2){const w=X1-X0,h=w/D.ratio;if(D.p.includes('n'))Y0=Y1-h;else Y1=Y0+h;}}
      U.r={x:X0,y:Y0,w:X1-X0,h:Y1-Y0};place();});
    box.addEventListener('pointerup',()=>{D=null;});
    const end=async ok=>{removeEventListener('keydown',kd,true);lay.remove();pan.remove();window.__ciPlace=null;const r=U.r;U=null;if(!ok)return;
      try{const res=await crop(o,r,{ppi:+pan.querySelector('.ciPpi').value||0});S.sel=[o.id];S._lbl='裁切影像';commit();toast(`已裁切：${res.w}×${res.h} 像素，檔案 ${Math.round(res.bytesBefore/1024)}KB → ${Math.round(res.bytesAfter/1024)}KB`);}catch(e){toast(e.message);}};
    pan.querySelector('.ciN').onclick=()=>end(false);pan.querySelector('.ciO').onclick=()=>end(true);
    const kd=e=>{if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();end(true);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false);}};addEventListener('keydown',kd,true);
    window.__ciPlace=place;place();}
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(window.__ciPlace)__ciPlace();return x;};
  window.aiCropImageUI=ui;
  const M=MENUS.find(m=>m[0]==='物件');if(M)M[1].push(['裁切影像（真的把圖片裁小）…','',()=>ui()]);
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=selObjs();if(l.length!==1||l[0].type!=='image')return;const P=$('#props');const h=[...P.querySelectorAll('h4')].find(x=>/影像描圖/.test(x.textContent));
    const b=el('div','btns');b.append(uiBtn('裁切影像…',()=>ui(),'拖框把圖片真的裁小（檔案也變小），可以順便降解析度'));const box=el('div');box.append(el('h4','','裁切影像'),b);if(h)P.insertBefore(box,h);else P.append(box);};
})();
/* v272 文字放進形狀（像「區域文字」放進圓形、任意形狀）：文字 o.ish＝形狀物件 id、o.isi＝內距（畫布像素）。
   每一行的可用範圍：形狀（flat() 取多邊形）在這一行的上緣、中間、下緣三條水平線各自求交點，取三條都在裡面的最寬一段，左右再扣內距；太窄（不到 1 個字）就跳過那一行往下。
   換行規則跟段落文字一樣（中文逐字、英文整字、標點不放行首），放不下的字不顯示（o._ovf＝沒顯示的字數，面板會講）。
   tLinesP／tSpanList 包一層：每行 tspan 用絕對 x、第一行絕對 y，所以形狀移動、改大小後文字自己重排（tParaKey 加上形狀的外框）。轉外框也照這個排法（一行一行轉再合併）。 */
var aiInShape=(function(){
  const LH=o=>o.size*(o.lh||1.25);
  function wrapPoly(x){let p=null;if(x.type!=='text'&&x.type!=='image'){try{p=flat(x);}catch(e){p=null;}}if(!p||p.length<3){const b=aabb([x]);p=[{x:b.x,y:b.y},{x:b.x+b.w,y:b.y},{x:b.x+b.w,y:b.y+b.h},{x:b.x,y:b.y+b.h}];}return p;}
  /* v277 繞圖排文：文字上面（疊放順序比較高）、看得到、有 o.wrap 的物件，字會繞開 */
  function wraps(o){const i=S.objs.indexOf(o);if(i<0)return[];const out=[];for(let j=i+1;j<S.objs.length;j++){const x=S.objs[j];if(!x.wrap||x.id===o.ish||x.isMask||!V(x))continue;const p=wrapPoly(x);let y0=1e9,y1=-1e9,x0=1e9,x1=-1e9;p.forEach(q=>{y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);});out.push({o:x,p,off:Math.max(0,+(x.wrap.off??10)),y0,y1,x0,x1});}return out;}
  function polyOf(o){if(o.ish==null&&o.bw>0&&!o.vt){const an=o.anchor||'start',l=o.x-(an==='middle'?o.bw/2:an==='end'?o.bw:0),y0=o.y-o.size*.92;const W=wraps(o).filter(w=>w.x1+w.off>l&&w.x0-w.off<l+o.bw&&w.y1+w.off>y0);if(!W.length)return null;return{sh:null,rect:true,W,p:[{x:l,y:y0},{x:l+o.bw,y:y0},{x:l+o.bw,y:y0+2e5},{x:l,y:y0+2e5}]};}
    const sh=o.ish!=null?byId(o.ish):null;if(!sh||!S.objs.includes(sh))return null;let p=null;try{p=flat(sh);}catch(e){}return p&&p.length>2?{sh,p,W:wraps(o)}:null;}
  function xs(p,y){const r=[];for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a.y>y)!==(b.y>y))r.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y));}r.sort((a,b)=>a-b);const out=[];for(let i=0;i+1<r.length;i+=2)out.push([r[i],r[i+1]]);return out;}
  function exSpan(w,y0,y1){const a=y0-w.off,b=y1+w.off;if(w.y1<a||w.y0>b)return null;let mn=1e9,mx=-1e9;for(let k=0;k<=6;k++){const y=a+(b-a)*k/6;for(const s of xs(w.p,y)){mn=Math.min(mn,s[0]);mx=Math.max(mx,s[1]);}}w.p.forEach(q=>{if(q.y>=a&&q.y<=b){mn=Math.min(mn,q.x);mx=Math.max(mx,q.x);}});return mx>mn?[mn-w.off,mx+w.off]:null;}
  function band(p,y0,y1,W){let cur=xs(p,y0);for(const y of[(y0+y1)/2,y1]){const nx=xs(p,y),res=[];for(const a of cur)for(const b of nx){const l=Math.max(a[0],b[0]),r=Math.min(a[1],b[1]);if(r>l)res.push([l,r]);}cur=res;}
    if(W)for(const w of W){const e=exSpan(w,y0,y1);if(!e)continue;const res=[];for(const c of cur){if(e[1]<=c[0]||e[0]>=c[1]){res.push(c);continue;}if(e[0]>c[0])res.push([c[0],e[0]]);if(e[1]<c[1])res.push([e[1],c[1]]);}cur=res;}
    let best=null;for(const s of cur)if(!best||s[1]-s[0]>best[1]-best[0])best=s;return best;}
  function chainOf(o){return(Array.isArray(o.ithr)?o.ithr:[]).map(id=>byId(id)).filter(sh=>sh&&S.objs.includes(sh)&&sh.id!==o.ish);}
  function bbox(p){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of p){x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);}return{x0,y0,x1,y1};}
  /* 排版：回傳 [{s,first,last,para,x0,w,y（基準線）}] */
  function layout(o){if(!o.rich)return layout1(o);let Z=[],L=null;/* 一行裡最大的字決定這行多高，多高又決定排得下幾個字：重算到不再變 */for(let k=0;k<8;k++){L=layout1(o,Z);if(!L)return null;const N=L.map(q=>aiRich.maxZ(o,q.at,q.at+q.s.length));if(N.length<=Z.length&&N.every((v,i)=>Math.abs(v-Z[i])<.01))break;Z=k<3?N:N.map((v,i)=>Math.max(v,Z[i]||0));}return L;}
  function layout1(o,Z){let G=polyOf(o);if(!G)return null;const out=[];let p=G.p,B=bbox(p);const ins=G.rect?0:Math.max(0,+o.isi||0),zz=()=>Z&&Z[out.length]||o.size;/* 這一行最大的字 */
    const chain=G.rect?[]:chainOf(o).map(sh=>{let q=null;try{q=flat(sh);}catch(e){}return q&&q.length>2?{sh,p:q,W:G.W}:null;}).filter(Boolean);let ci=0;o._thr=[];
    tMeasure.font=`${o.italic?'italic ':''}${o.weight||400} ${o.size}px ${o.font||'sans-serif'}`;const sp=(o.ls||0)/1000*o.size,wd=(s,at)=>o.rich?aiRich.width(o,at,at+s.length):otW(o,s)+sp*s.length;
    let top=B.y0+ins;const slots=()=>{for(;;){const r=slot1();if(r||!chain[ci])return r;G=chain[ci++];p=G.p;B=bbox(p);top=B.y0+ins;o._thr.push(out.length);}};
    const slot1=()=>{const z=zz(),asc=z*.92,des=z*.28,lh=z*(o.lh||1.25);let base=top+asc;while(base+des<=B.y1-ins+.01){const b=band(p,base-asc,base+des,G.W);if(G.rect&&base>B.y0+asc+(G.W.reduce((m,w)=>Math.max(m,w.y1+w.off),0)-B.y0)+z*4)break;if(b&&b[1]-b[0]-ins*2>=z*1.05){const li=o._li||0,r={x0:b[0]+ins+li,w:Math.max(z,b[1]-b[0]-ins*2-li),y:base};top=base-asc+lh;return r;}base+=Math.max(2,lh*.25);}top=base-asc;return null;};
    const raw=String(o.text||'').split('\n');let pa=0;let shown=0,total=0;raw.forEach(s=>total+=s.length);let done=false;
    for(let pi=0;pi<raw.length&&!done;pi++){const para=raw[pi];let tp=pa,la=pa;pa+=para.length+1;let slot=slots();if(!slot){done=true;break;}
      if(!para){out.push({s:'',first:true,last:true,para:pi,at:tp,...slot});continue;}const toks=para.match(/[A-Za-z0-9\u00C0-\u024F'’\-]+\s*|\s+|./gu)||[];let line='',first=true;
      const push=last=>{out.push({s:line.replace(/\s+$/,''),first,last,para:pi,at:la,...slot});shown+=line.length;first=false;line='';if(!last){slot=slots();if(!slot)done=true;}};
      for(const t of toks){if(done)break;const t0=tp;tp+=t.length;if(!line)la=t0;const tryL=line+t;if(!line||wd(tryL.replace(/\s+$/,''),la)<=slot.w){line=tryL;continue;}
        if(NOHEAD.includes(t[0])){line=tryL;continue;}
        if(wd(t,t0)>slot.w&&t.length>1){let k=t0;for(const ch of t){if(done)break;if(line&&wd((line+ch).replace(/\s+$/,''),la)>slot.w)push(false);if(!line)la=k;if(!done)line+=ch;k+=ch.length;}continue;}
        push(false);if(!done){line=t.replace(/^\s+/,'');la=tp-line.length;}}
      if(!done&&line!=='')push(true);else if(!done&&out.length&&out[out.length-1].para===pi)out[out.length-1].last=true;}
    o._ovf=Math.max(0,total-shown);return out;}
  const _lp=tLinesP;tLinesP=function(o){if(o&&(o.ish!=null||o.bw>0)&&!o.vt){const L=layout(o);if(L)return L;}return _lp.apply(this,arguments);};
  const _sl=tSpanList;tSpanList=function(o){if(!o||(o.ish==null&&!(o.bw>0))||o.vt)return _sl.apply(this,arguments);const L=layout(o);if(!L)return _sl.apply(this,arguments);const R2=v=>Math.round(v*100)/100,an=o.anchor||'start',sp=(o.ls||0)/1000*o.size;
    if(!L.length)return[{s:'',a:{x:0,y:-99999}}];let py=null;return L.map(q=>{const x=an==='middle'?q.x0+q.w/2:an==='end'?q.x0+q.w:q.x0;const a={x:R2(x)};if(py==null)a.y=R2(q.y);else a.dy=R2(q.y-py);py=q.y;
      if(o.jus&&an==='start'&&!q.last&&q.s.length>1){const nat=o.rich?aiRich.width(o,q.at,q.at+q.s.length):otW(o,q.s)+sp*q.s.length;if(nat>q.w*.6&&nat<q.w){a.textLength=R2(q.w-sp);a.lengthAdjust='spacing';}}return{s:q.s,a,at:q.at};});};
  const _pk=tParaKey;tParaKey=function(o){const k=_pk.apply(this,arguments);if(o.ish==null&&!(o.bw>0))return k;const G=polyOf(o);if(!G)return k+(o.ish!=null?'|nosh':'');const B=bbox(G.p);return k+'|ish'+[B.x0,B.y0,B.x1,B.y1,G.p.length,o.isi||0,o.font,o.weight,o.italic,o.ls,o.size,o.lh,o.bw].map(v=>typeof v==='number'?Math.round(v*10):v).join(',')+'|w'+(G.W||[]).map(w=>[w.x0,w.y0,w.x1,w.y1,w.p.length,w.off].map(v=>Math.round(v)).join(',')).join(';')+'|c'+chainOf(o).map(sh=>{try{const b=bbox(flat(sh));return[sh.id,b.x0,b.y0,b.x1,b.y1].map(Math.round).join(',');}catch(e){return'';}}).join(';');};
  /* 形狀被移動、改大小時：文字也要重畫（render 只更新被改的物件） */
  const _r=render;render=function(only){if(Array.isArray(only)&&only.length){const ids=new Set(only.map(o=>o&&o.id!=null?o.id:o));const wr=only.some(o=>o&&typeof o==='object'&&(o.wrap||o._wrapWas));const add=S.objs.filter(t=>t.type==='text'&&!ids.has(t.id)&&((t.ish!=null&&(ids.has(t.ish)||(t.ithr||[]).some(i=>ids.has(i))))||(wr&&(t.ish!=null||t.bw>0))));if(add.length)only=only.concat(add);}return _r.call(this,only);};
  /* 轉外框：一行一行轉再合併（段落文字框也一起修好，以前只照換行符號） */
  const _ot=outlineText;outlineText=function(o){if(!o||o.type!=='text'||o.vt||tpOf(o)||!(o.ish!=null||o.bw>0||window.aiTab&&aiTab.has(o)||o.li))return _ot.apply(this,arguments);
    const sp=tSpanList(o);let y=o.y;const parts=[];sp.forEach(q=>{if(q.a.y!=null)y=q.a.y;else y+=q.a.dy||0;if(q.s&&q.s.trim())parts.push({s:q.s,x:q.a.x-({middle:.5,end:1}[o.anchor]||0)*aiRich.width({...o,rich:null,text:q.s},0,q.s.length),y,c:q.a.fill||''});});if(!parts.length)throw new Error('這段文字沒有可以轉的筆畫');
    const idx=S.objs.indexOf(o),subs=[],rc=[];for(const pt of parts){const t={...clone(o),id:uid++,text:pt.s,x:pt.x,y:pt.y,bw:0,ish:null,pi:0,pl:0,pr:0,rot:0,anchor:'start'};delete t.ish;delete t.li;S.objs.push(t);try{const n=_ot(t);n.subs.forEach(z=>{subs.push(z);rc.push(pt.c);});S.objs.splice(S.objs.indexOf(n),1);}catch(e){const i=S.objs.indexOf(t);if(i>=0)S.objs.splice(i,1);}}
    if(!subs.length)throw new Error('這段文字沒有可以轉的筆畫');const n={...clone(o),type:'path',subs,name:'外框 '+String(o.text).slice(0,12)};['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','rot','ish','isi','bw','pi','pl','pr','ps','jus','tab','li','_li','_ovf'].forEach(k=>delete n[k]);n.rot=0;
    aiRich.tag(n,rc);S.objs[idx]=n;S.sel=[n.id];return n;};
  function closedShape(o){if(!o||o.type==='text'||o.type==='image'||o.isMask)return false;try{const p=flat(o);return!!(p&&p.length>2);}catch(e){return false;}}
  function put(a){a=a||{};let t=a.text!=null?byId(+a.text):null,sh=a.shape!=null?byId(+a.shape):null;const L=selObjs();if(!t)t=L.find(o=>o.type==='text');if(!sh)sh=L.find(o=>o!==t&&closedShape(o));
    if(!sh||!closedShape(sh))throw new Error('要選一個封閉的形狀（矩形、橢圓、多邊形或單一路徑；複合路徑不行）');
    if(!t){t=newObj('text',{x:0,y:0,text:a.content||'在這裡打字，字會自動排在形狀裡面，放不下的字會先藏起來。',font:FONTS[0][1],size:a.size||ptRound(Math.max(12,Math.min(boxOf(sh).w,boxOf(sh).h)/12)),weight:'400',anchor:'start'});t.stroke.on=false;t.fill={...t.fill,c:'#222222'};S.objs.push(t);}
    if(t.type!=='text')throw new Error('要選一段文字');if(t.vt)throw new Error('直排文字不能放進形狀');if(tpOf(t))throw new Error('沿路徑的文字請先脫離路徑');
    t.ish=sh.id;t.isi=a.inset!=null?Math.max(0,+a.inset):(t.isi??Math.round(t.size*.5));t.rot=0;delete t.bw;const B=bbox(flat(sh));t.x=B.x0;t.y=B.y0+t.size;
    const ti=S.objs.indexOf(t),si=S.objs.indexOf(sh);if(ti<si){S.objs.splice(ti,1);S.objs.splice(S.objs.indexOf(sh)+1,0,t);}/* 字放在形狀上面 */
    S.sel=[t.id];S._lbl='文字放進形狀';layout(t);return{text:t.id,shape:sh.id,hidden:t._ovf||0};}
  function release(a){const t=a&&a.text!=null?byId(+a.text):selObjs().find(o=>o.type==='text'&&o.ish!=null);if(!t||t.ish==null)throw new Error('先選放在形狀裡的文字');const L=layout(t)||[];
    if(L.length){t.x=L[0].x0;t.y=L[0].y;t.bw=Math.round(Math.max(...L.map(q=>q.w)));}delete t.ish;delete t.isi;delete t._ovf;delete t.ithr;t.anchor='start';S._lbl='文字離開形狀';return{text:t.id};}
  reg('text.inShape','文字放進形狀（區域文字）：照形狀自動換行','text（文字 id，不給＝選取的文字；沒有文字會新增一段）、shape（形狀 id，不給＝選取的封閉形狀）、inset（內距，畫布像素）、content、size',a=>put(a));
  reg('text.releaseShape','文字離開形狀，變回一般段落文字','text',a=>release(a));
  reg('text.inShapeInfo','放在形狀裡的文字：幾行、有幾個字放不下','text',a=>{const t=a&&a.text!=null?byId(+a.text):selObjs().find(o=>o.type==='text');if(!t||t.ish==null)throw new Error('這段文字沒有放在形狀裡');const L=layout(t)||[];return{nocommit:true,result:{lines:L.length,hidden:t._ovf||0,widths:L.map(q=>Math.round(q.w)),xs:L.map(q=>Math.round(q.x0)),ys:L.map(q=>Math.round(q.y))}};});
  (function(){const m=MENUS.find(m=>m[0]==='文字');if(m)m[1].push(null,['文字放進形狀（選一段文字＋一個形狀，只選形狀＝新增）','',()=>{try{put({});commit();}catch(e){toast(e.message);}}],['文字離開形狀','',()=>{try{release({});commit();}catch(e){toast(e.message);}}]);})();
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const P=$('#props');const L=selObjs();if(!P||L.length!==1||L[0].type!=='text'||P.querySelector('.ishBox'))return;const t=L[0];
    const box=document.createElement('div');box.className='ishBox';box.style.cssText='margin:6px 0;padding:6px 0;border-top:1px solid var(--line,#333)';const h=document.createElement('div');h.textContent='放進形狀';h.style.cssText='font-weight:600;font-size:12px;margin-bottom:4px';box.append(h);
    if(t.ish==null){const tip=document.createElement('div');tip.style.cssText='font-size:11px;opacity:.7';tip.textContent='按住 Shift 再點一個形狀一起選，選單「文字」→「文字放進形狀」，字就會照形狀排。';box.append(tip);}
    else{layout(t);const inp=document.createElement('input');inp.type='number';inp.min=0;inp.max=500;inp.value=t.isi||0;inp.id='ishInset';inp.style.width='64px';inp.onchange=()=>{t.isi=Math.max(0,+inp.value||0);commit();inp.blur();};
      box.append(uiRow('內距',inp));if(t._ovf){const w=document.createElement('div');w.style.cssText='color:#ff6b6b;font-size:12px;margin:4px 0';w.textContent=`還有 ${t._ovf} 個字放不下（沒顯示）：字小一點或形狀大一點。`;box.append(w);}
      const b=uiBtn('文字離開形狀',()=>{try{release({});commit();}catch(e){toast(e.message);}});b.id='ishRel';box.append(uiRow('',b));}
    const pb=P.querySelector('.paraBox');if(pb)pb.after(box);else P.append(box);}catch(e){}};
  return{layout,put,release,chainOf};
})();
/* v277 繞圖排文（文字繞開圖片、形狀）：物件 o.wrap={off}（字離它多遠，畫布像素）。排版在 v272 的 aiInShape 裡：
   段落文字框（bw）或放進形狀的文字，下面疊放順序比較低、範圍有碰到的時候，每一行扣掉繞圖物件在這行（上下各加 off）佔掉的左右範圍，取剩下最寬的一段排字；整行都被擋住就往下跳。
   繞圖物件：形狀、路徑用真的外形（flat），圖片、文字用外框。只有放在文字上面的物件才會讓字繞開（跟原本軟體一樣）。 */
(function(){
  function targets(a){if(a&&a.objects)return a.objects.map(i=>byId(+i)).filter(Boolean);return selObjs().filter(o=>o.type!=='text'||!(o.bw>0||o.ish!=null));}
  function setWrap(a){a=a||{};const L=targets(a);if(!L.length)throw new Error('先選要讓字繞開的圖片或形狀（它要放在段落文字上面）');const on=a.on!==false;
    L.forEach(o=>{if(on)o.wrap={off:Math.max(0,Math.min(500,a.offset!=null?+a.offset:(o.wrap?o.wrap.off:12)))};else delete o.wrap;});
    let ok=0;if(on)S.objs.forEach(t=>{if(t.type==='text'&&(t.bw>0||t.ish!=null)&&L.some(o=>S.objs.indexOf(o)>S.objs.indexOf(t)))ok++;});
    S._lbl=on?'繞圖排文':'釋放繞圖排文';return{objects:L.map(o=>o.id),texts:ok};}
  reg('object.textWrap','繞圖排文：段落文字會繞開選取的圖片或形狀','objects（id 陣列，不給＝選取的）, on（false＝釋放）, offset（字離物件多遠，畫布像素，預設 12）',a=>{const r=setWrap(a);if(a&&a.on!==false&&!r.texts)toast('要有段落文字框（拖曳建立的文字）或放進形狀的文字，而且在這個物件下面，字才會繞開');return r;});
  const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['繞圖排文：字繞開選取的物件','',()=>{try{const r=setWrap({});commit();if(!r.texts)toast('要有段落文字框（用文字工具拖曳建立）在這個物件下面，字才會繞開');}catch(e){toast(e.message);}}],['釋放繞圖排文','',()=>{try{setWrap({on:false});commit();}catch(e){toast(e.message);}}]);
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const P=$('#props');const L=selObjs();if(!P||L.length!==1||P.querySelector('.wrapBox'))return;const o=L[0];if(o.type==='text'&&(o.bw>0||o.ish!=null))return;
    const box=document.createElement('div');box.className='wrapBox';box.style.cssText='margin:6px 0;padding:6px 0;border-top:1px solid var(--line,#333)';
    const lb=document.createElement('label');lb.style.cssText='font-size:12px;display:flex;gap:6px;align-items:center';lb.innerHTML='<input type=checkbox id=aiWrap> 繞圖排文（下面的段落文字繞開它）';const cb=lb.querySelector('input');cb.checked=!!o.wrap;
    cb.onchange=()=>{try{setWrap({on:cb.checked});commit();buildProps();}catch(e){toast(e.message);}};box.append(lb);
    if(o.wrap){const n=document.createElement('input');n.type='number';n.id='aiWrapOff';n.min=0;n.max=500;n.value=o.wrap.off;n.style.width='64px';n.onchange=()=>{o.wrap={off:Math.max(0,+n.value||0)};commit();n.blur();};box.append(uiRow('間距',n));
      const tip=document.createElement('div');tip.style.cssText='font-size:11px;opacity:.7';tip.textContent='字會排在它左右比較寬的那一邊；物件要放在文字上面（疊放順序）。';box.append(tip);}
    P.append(box);}catch(e){}};
  window.aiWrap={setWrap};
})();
/* v283 操控彎曲（像向量軟體的「操控彎曲」工具）：選形狀或文字（文字先轉外框），在畫面上點＝釘一根釘子，拖釘子＝整組照釘子彎曲
   （最小平方剛性變形，所以沒被拉的地方保持原本的樣子，不會被壓扁）；Alt 點釘子＝拿掉。每段曲線先切成 3 小段再搬錨點和把手，結果是可以再編輯的路徑。Enter 套用、Esc 取消。 */
(function(){
  function mls(P,Q,x,y,al){const n=P.length;if(!n)return[x,y];let sw=0,px=0,py=0,qx=0,qy=0;const w=new Float64Array(n);
    for(let i=0;i<n;i++){const d2=(P[i][0]-x)**2+(P[i][1]-y)**2;if(d2<1e-9)return[Q[i][0],Q[i][1]];w[i]=1/Math.pow(d2,al);sw+=w[i];px+=w[i]*P[i][0];py+=w[i]*P[i][1];qx+=w[i]*Q[i][0];qy+=w[i]*Q[i][1];}
    px/=sw;py/=sw;qx/=sw;qy/=sw;if(n===1)return[x-px+qx,y-py+qy];let a=0,b=0;for(let i=0;i<n;i++){const ax=P[i][0]-px,ay=P[i][1]-py,bx=Q[i][0]-qx,by=Q[i][1]-qy;a+=w[i]*(ax*bx+ay*by);b+=w[i]*(ax*by-ay*bx);}
    const m=Math.hypot(a,b);if(m<1e-12)return[x-px+qx,y-py+qy];const c=a/m,s=b/m,vx=x-px,vy=y-py;return[c*vx-s*vy+qx,s*vx+c*vy+qy];}
  function pwApply(objs,P,Q,al){const ps=objs.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length)throw new Error('選取的東西不能彎曲（圖片不行，文字會先轉外框）');const f=(x,y)=>mls(P,Q,x,y,al||1);
    return ps.map(p=>{const n={...p,subs:p.subs.map(s=>warpSplit(s,s.nodes.length>60?1:s.nodes.length<=8?6:3))};mapSubs(n,n,f);return n;});}
  window.aiPuppet=pwApply;
  function targets(){let t=warpTargets();if(!t.length)throw new Error('先選形狀或文字');return t;}
  reg('object.puppet','操控彎曲：在選取的形狀、文字上釘釘子，把釘子拖到新位置，其他地方照著自然彎（文字會先轉外框）','pins（[[x,y]…] 畫布座標）, moves（[[第幾根,dx,dy]…]）或 to（[[x,y]…] 每根的新位置）, rigidity（0.75 柔軟／1／1.5 硬）',a=>{
    const P=(a.pins||[]).map(p=>[+p[0],+p[1]]);if(!P.length)throw new Error('至少要一根釘子');if(P.some(p=>!isFinite(p[0])||!isFinite(p[1])))throw new Error('釘子座標不對');
    let Q=P.map(p=>p.slice());if(Array.isArray(a.to))a.to.forEach((q,i)=>{if(Q[i])Q[i]=[+q[0],+q[1]];});if(Array.isArray(a.moves))a.moves.forEach(([i,dx,dy])=>{if(Q[i])Q[i]=[P[i][0]+(+dx||0),P[i][1]+(+dy||0)];});
    let t=targets();t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);const res=pwApply(t,P,Q,+a.rigidity||1);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});S._lbl='操控彎曲';commit();return res.length;});
  let A=null;
  function ui(){if(A)return;let t;try{t=targets();}catch(e){return toast(e.message);}const before=S.objs.slice(),selB=[...S.sel],hasText=t.some(o=>o.type==='text');
    if(hasText){t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);S.sel=t.map(o=>o.id);render();}const orig=t.map(o=>clone(o));if(!orig.map(o=>warpPrep(o)).filter(Boolean).length){S.objs=before;S.sel=selB;render();return toast('選取的東西不能彎曲');}
    const bb=aabb(orig);A={P:[],Q:[],al:1};
    const lay=document.createElement('div');lay.className='pwLay';lay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40';document.body.append(lay);
    const scr=c=>{const r=svg.getBoundingClientRect();return[r.left+S.panX+c[0]*S.zoom,r.top+S.panY+c[1]*S.zoom];};
    let hs=[];const place=()=>{hs.forEach(h=>h.remove());hs=A.Q.map((q,i)=>{const h=document.createElement('div'),p=scr(q);h.style.cssText=`position:absolute;left:${p[0]}px;top:${p[1]}px;width:12px;height:12px;margin:-6px 0 0 -6px;background:#ffd400;border:2px solid #000;border-radius:50%;box-sizing:border-box;pointer-events:none`;lay.append(h);return h;});
      const n=pan.querySelector('.pwN');if(n)n.textContent=A.P.length+' 根釘子';};
    let raf=0;const show=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;try{const res=pwApply(orig,A.P,A.Q,A.al);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});render();}catch(e){}place();});};
    const pan=document.createElement('div');pan.className='pwPan';pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:250px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML='<b style="display:block;margin-bottom:6px">操控彎曲</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:6px">在圖形上點＝釘釘子，拖釘子＝彎曲，Alt 點釘子＝拿掉。至少釘 2 根（一根固定、一根拉）才會彎。'+(hasText?'文字已先轉成外框（取消會還原）。':'')+'Enter 套用、Esc 取消。</div><div class=pwN style="font-size:12px;margin-bottom:6px"></div><label style="display:flex;gap:6px;align-items:center">硬度 <select class=pwS><option value=0.75>柔軟</option><option value=1 selected>一般</option><option value=1.5>硬</option></select></label><div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class=pwR>重設</button><button class=pwC>取消</button><button class="pwO pri">套用</button></div>';
    document.body.append(pan);pan.querySelector('.pwS').onchange=e=>{A.al=+e.target.value;e.target.blur();show();};
    const pd=e=>{if(e.button||pan.contains(e.target))return;const r=svg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;e.preventDefault();e.stopImmediatePropagation();
      const p=toDoc(e),q=[p.x,p.y],tol=9/S.zoom;let i=-1,bd=tol;A.Q.forEach((c,j)=>{const d=Math.hypot(c[0]-q[0],c[1]-q[1]);if(d<bd){bd=d;i=j;}});
      if(i>=0&&e.altKey){A.P.splice(i,1);A.Q.splice(i,1);show();return;}
      if(i<0){/* 在已經彎過的樣子上點：用反向變形換回原本的位置 */const o=A.P.length?mls(A.Q,A.P,q[0],q[1],A.al):q;A.P.push(o);A.Q.push(q.slice());i=A.Q.length-1;place();}
      const q0=A.Q[i].slice(),s=q;const mv=ev=>{const p2=toDoc(ev);A.Q[i]=[q0[0]+p2.x-s[0],q0[1]+p2.y-s[1]];show();};const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);};
    addEventListener('pointerdown',pd,true);
    const end=ok=>{removeEventListener('keydown',kd,true);removeEventListener('pointerdown',pd,true);lay.remove();pan.remove();if(ok&&A.P.length){S._lbl='操控彎曲';commit();toast('已彎曲，錨點可以再用直接選取工具調');}else{S.objs=before;S.sel=selB;render();}A=null;window.__pwPlace=null;overlay.style.visibility='';};
    pan.querySelector('.pwR').onclick=()=>{A.Q=A.P.map(p=>p.slice());show();};pan.querySelector('.pwC').onclick=()=>end(false);pan.querySelector('.pwO').onclick=()=>end(true);
    const kd=e=>{if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();end(true);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false);}};addEventListener('keydown',kd,true);
    overlay.style.visibility='hidden';window.__pwPlace=place;place();toast('點圖形釘釘子，拖釘子彎曲');}
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(window.__pwPlace)__pwPlace();return x;};
  window.aiPuppetUI=ui;
  const m=MENUS.find(m=>m[0]==='效果');if(m){const i=m[1].findIndex(it=>it&&it[0].startsWith('自由扭曲'));m[1].splice(i>=0?i+1:m[1].length,0,['操控彎曲（釘釘子拖彎）…','',()=>ui()]);}
})();

/* v289 路徑工具組（像專業向量軟體的「增加錨點／移除錨點／反轉路徑方向」和平滑工具）
   增加錨點＝每段曲線在中間（t=0.5）用 de Casteljau 切開，形狀完全不變。
   移除錨點（保留形狀）＝把前後兩段併成一段：兩端把手方向不變，長度用最小平方法讓新曲線最貼近原本那兩段。
   平滑工具＝在路徑上刷過的地方把取樣點做幾輪拉普拉斯平滑，再用 fitNodes 重畫（刷過的地方錨點會變少、抖動消失）。 */
(function(){
  const bez=(a,b,t)=>{const m=1-t;return{x:m*m*m*a.x+3*m*m*t*a.ox+3*m*t*t*b.ix+t*t*t*b.x,y:m*m*m*a.y+3*m*m*t*a.oy+3*m*t*t*b.iy+t*t*t*b.y};};
  const segs=s=>s.closed?s.nodes.length:s.nodes.length-1;
  function targets(ids){const l=ids&&ids.length?ids.map(byId).filter(Boolean):selObjs();return l.filter(o=>['path','rect','ellipse'].includes(o.type)&&!o.isMask&&!Lk(o));}
  function asPath(o){if(o.type==='path')return o;const p=toPath(o);const i=S.objs.indexOf(o);if(i>=0)S.objs[i]=p;return p;}
  // 增加錨點
  function addAnchors(o){o=asPath(o);let n=0;o.subs=o.subs.map(s=>{const N0=s.nodes,out=[],k=segs(s);
    for(let i=0;i<N0.length;i++){const a={...N0[i]};out.push(a);if(i>=k)continue;const b=N0[(i+1)%N0.length];
      const P0=[a.x,a.y],P1=[a.ox,a.oy],P2=[b.ix,b.iy],P3=[b.x,b.y],mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
      const Q0=mid(P0,P1),Q1=mid(P1,P2),Q2=mid(P2,P3),R0=mid(Q0,Q1),R1=mid(Q1,Q2),X=mid(R0,R1);
      a.ox=Q0[0];a.oy=Q0[1];out.push({x:X[0],y:X[1],ix:R0[0],iy:R0[1],ox:R1[0],oy:R1[1],t:'s',_nb:R2(Q2)});n++;}
    // 下一個錨點的 in 把手換成切開後的
    for(let i=0;i<out.length;i++)if(out[i]._nb){const nx=out[(i+1)%out.length];nx.ix=out[i]._nb[0];nx.iy=out[i]._nb[1];delete out[i]._nb;}
    return{...s,nodes:out};});return{o,n};}
  const R2=p=>[p[0],p[1]];
  // 移除錨點（保留形狀）
  function removeAnchor(o,si,ni){o=asPath(o);const s=o.subs[si];if(!s)throw new Error('找不到這條路徑');const nd=s.nodes,L=nd.length;if(ni<0||ni>=L)throw new Error('找不到這個錨點');
    if(L<=2||(s.closed&&L<=3)){throw new Error('錨點太少，不能再拿掉');}
    if(!s.closed&&(ni===0||ni===L-1)){nd.splice(ni,1);const e=ni===0?nd[0]:nd[nd.length-1];if(ni===0){e.ix=e.x;e.iy=e.y;}else{e.ox=e.x;e.oy=e.y;}return o;}
    const a=nd[(ni-1+L)%L],b=nd[ni],c=nd[(ni+1)%L];
    // 原本兩段的取樣（依弧長大概分配 t）
    const pts=[];for(let j=0;j<=24;j++)pts.push(bez(a,b,j/24));for(let j=1;j<=24;j++)pts.push(bez(b,c,j/24));
    let len=[0];for(let i=1;i<pts.length;i++)len.push(len[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));const T=len.map(v=>v/(len[len.length-1]||1));
    let t1=[a.ox-a.x,a.oy-a.y];if(Math.hypot(...t1)<1e-6)t1=[b.x-a.x,b.y-a.y];let t2=[c.ix-c.x,c.iy-c.y];if(Math.hypot(...t2)<1e-6)t2=[b.x-c.x,b.y-c.y];
    const nz=v=>{const l=Math.hypot(v[0],v[1])||1;return[v[0]/l,v[1]/l];};t1=nz(t1);t2=nz(t2);
    // Schneider generateBezier：解 α1、α2
    const solve=()=>{let C00=0,C01=0,C11=0,X0=0,X1=0;pts.forEach((p,i)=>{const t=T[i],m=1-t,B0=m*m*m,B1=3*m*m*t,B2=3*m*t*t,B3=t*t*t;const A1=[t1[0]*B1,t1[1]*B1],A2=[t2[0]*B2,t2[1]*B2];
      C00+=A1[0]*A1[0]+A1[1]*A1[1];C01+=A1[0]*A2[0]+A1[1]*A2[1];C11+=A2[0]*A2[0]+A2[1]*A2[1];const tx=p.x-(a.x*(B0+B1)+c.x*(B2+B3)),ty=p.y-(a.y*(B0+B1)+c.y*(B2+B3));X0+=A1[0]*tx+A1[1]*ty;X1+=A2[0]*tx+A2[1]*ty;});
    const det=C00*C11-C01*C01,d=Math.hypot(c.x-a.x,c.y-a.y);let al1=det?(X0*C11-X1*C01)/det:d/3,al2=det?(C00*X1-C01*X0)/det:d/3;if(!(al1>1e-3)||!(al2>1e-3)){al1=al2=d/3;}
      return[al1,al2];};
    let AL=solve();for(let r=0;r<6;r++){const A={x:a.x,y:a.y,ox:a.x+t1[0]*AL[0],oy:a.y+t1[1]*AL[0]},Cn={x:c.x,y:c.y,ix:c.x+t2[0]*AL[1],iy:c.y+t2[1]*AL[1]};
      // Newton：每個取樣點找新曲線上最近的 t
      pts.forEach((p,i)=>{let t=T[i];for(let k=0;k<3;k++){const m=1-t,q=bez(A,Cn,t),d1x=3*(m*m*(A.ox-A.x)+2*m*t*(Cn.ix-A.ox)+t*t*(Cn.x-Cn.ix)),d1y=3*(m*m*(A.oy-A.y)+2*m*t*(Cn.iy-A.oy)+t*t*(Cn.y-Cn.iy)),
        d2x=6*(m*(Cn.ix-2*A.ox+A.x)+t*(Cn.x-2*Cn.ix+A.ox)),d2y=6*(m*(Cn.iy-2*A.oy+A.y)+t*(Cn.y-2*Cn.iy+A.oy)),nu=(q.x-p.x)*d1x+(q.y-p.y)*d1y,de=d1x*d1x+d1y*d1y+(q.x-p.x)*d2x+(q.y-p.y)*d2y;if(Math.abs(de)<1e-9)break;t=Math.min(1,Math.max(0,t-nu/de));}T[i]=t;});
      AL=solve();}
    const al1=AL[0],al2=AL[1];
    a.ox=a.x+t1[0]*al1;a.oy=a.y+t1[1]*al1;c.ix=c.x+t2[0]*al2;c.iy=c.y+t2[1]*al2;nd.splice(ni,1);return o;}
  // 反轉方向
  function reverse(o){o=asPath(o);o.subs=o.subs.map(s=>{let n=s.nodes.map(q=>({...q,ix:q.ox,iy:q.oy,ox:q.ix,oy:q.iy})).reverse();if(s.closed&&n.length)n=[n[n.length-1],...n.slice(0,-1)];return{...s,nodes:n};});return o;}
  // 平滑
  function sampleSub(s){const n=s.nodes,out=[],k=segs(s);for(let i=0;i<k;i++){const a=n[i],b=n[(i+1)%n.length];const L=Math.hypot(a.ox-a.x,a.oy-a.y)+Math.hypot(b.ix-a.ox,b.iy-a.oy)+Math.hypot(b.x-b.ix,b.y-b.iy);const m=Math.max(2,Math.min(300,Math.ceil(L/1.5)));for(let j=0;j<m;j++)out.push(bez(a,b,j/m));}
    if(!s.closed&&n.length)out.push({x:n[n.length-1].x,y:n[n.length-1].y});return out;}
  function fitOpen(pts,tol,deg){const back=pts.slice(1,-1).reverse(),nd=fitNodes(pts.concat(back),tol,deg);if(nd.length<2)return null;const st=pts[0],en=pts[pts.length-1];
    let i0=0,b=1e18;nd.forEach((q,i)=>{const d=Math.hypot(q.x-st.x,q.y-st.y);if(d<b){b=d;i0=i;}});const r=nd.slice(i0).concat(nd.slice(0,i0));let i1=1,b1=1e18;r.forEach((q,i)=>{if(!i)return;const d=Math.hypot(q.x-en.x,q.y-en.y);if(d<b1){b1=d;i1=i;}});
    const out=r.slice(0,i1+1).map(q=>({...q}));out[0]={...out[0],x:st.x,y:st.y,ix:st.x,iy:st.y,t:'c'};const L=out[out.length-1];Object.assign(L,{x:en.x,y:en.y,ox:en.x,oy:en.y,t:'c'});return out.length>=2?out:null;}
  function smooth(o,brush,rad,str){o=asPath(o);let hit=0;
    o.subs=o.subs.map(s=>{const p=sampleSub(s);if(p.length<4)return s;const w=p.map(q=>{let m=0;for(const b of brush){const d=Math.hypot(q.x-b.x,q.y-b.y);if(d<rad)m=Math.max(m,1-d/rad);}return Math.min(1,m*1.6);});
      if(!w.some(v=>v>0))return s;hit++;const n=p.length,cl=s.closed;
      // 沿著路徑做高斯平均（σ＝筆刷半徑的一部分，照強度），刷到的點往平均值拉
      const sg=Math.max(1.5,rad*(.08+.32*str/100)),hw=Math.ceil(2.5*sg/1.5),c=p.map(q=>({...q}));
      for(let i=0;i<n;i++){if(!w[i])continue;if(!cl&&(i===0||i===n-1))continue;let sx=0,sy=0,sw=0;for(let j=-hw;j<=hw;j++){let k=i+j;if(cl)k=(k%n+n)%n;else if(k<0||k>=n)continue;const g=Math.exp(-(j*j*2.25)/(2*sg*sg));sx+=c[k].x*g;sy+=c[k].y*g;sw+=g;}
        const pin=cl?1:Math.min(1,i/hw,(n-1-i)/hw);p[i].x+=(sx/sw-p[i].x)*w[i]*pin;p[i].y+=(sy/sw-p[i].y)*w[i]*pin;}
      const tol=Math.max(.35,rad*.02*(.5+str/100)),nd=cl?fitNodes(p,tol,55):fitOpen(p,tol,55);return nd&&nd.length>=2?{...s,nodes:nd}:s;});
    return{o,hit};}
  const count=o=>(o.subs||[]).reduce((a,s)=>a+s.nodes.length,0);
  window.aiPathTools={addAnchors,removeAnchor,reverse,smooth};
  reg('path.addAnchors','增加錨點：每段中間加一個錨點（形狀不變）','objects（id 陣列，不給＝選取的）',a=>{const l=targets(a.objects);if(!l.length)throw new Error('先選路徑、矩形或圓形');let n=0;l.forEach(o=>n+=addAnchors(o).n);S._lbl='增加錨點';return{added:n};});
  reg('path.removeAnchor','移除錨點但保留形狀（前後兩段併成一段，曲線盡量貼近原本）','object（不給＝正在編輯的）, sub（第幾條子路徑，從 0）, index（第幾個錨點，從 0；不給＝直接選取工具選的那個）',a=>{
    const o=byId(a.object!=null?a.object:S.edit)||selObjs()[0];if(!o)throw new Error('先用直接選取工具（A）點一個錨點');let si=a.sub,ni=a.index;if(ni==null){if(!S.node||o.id!==S.edit)throw new Error('先用直接選取工具（A）點一個錨點');si=S.node.si;ni=S.node.ni;}
    removeAnchor(o,+si||0,+ni);S.node=null;S._lbl='移除錨點';return{anchors:count(byId(o.id))};});
  reg('path.reverse','反轉路徑方向（箭頭、沿路徑文字、寬度點會換到另一頭）','objects',a=>{const l=targets(a.objects);if(!l.length)throw new Error('先選路徑');l.forEach(reverse);S._lbl='反轉路徑方向';return{count:l.length};});
  reg('path.smooth','平滑：把刷過那段路徑的抖動抹平（錨點會變少）','object（不給＝選取的第一個路徑）, points（[[x,y]] 畫布座標，刷過的位置；不給＝整條）, radius（筆刷半徑畫布像素，預設 20）, strength（0-100，預設 50）',a=>{
    const o=a.object!=null?byId(a.object):targets()[0];if(!o||!['path','rect','ellipse'].includes(o.type))throw new Error('先選要平滑的路徑');const before=count(o.type==='path'?o:toPath(o));
    let br=a.points&&a.points.length?a.points.map(p=>({x:+p[0],y:+p[1]})):null,rad=+a.radius||20;if(!br){const b=aabb([o]);br=[{x:b.x+b.w/2,y:b.y+b.h/2}];rad=Math.hypot(b.w,b.h);}
    const r=smooth(o,br,rad,a.strength==null?50:+a.strength);if(!r.hit)throw new Error('刷過的地方沒有碰到這條路徑');S._lbl='平滑路徑';return{before,after:count(r.o)};});
  /* 平滑工具 */
  const SM={r:+localStorage.getItem('raby_ai_smr')||20,s:+localStorage.getItem('raby_ai_sms')||50};
  const ic='<path d="M3 14c3-1 4-6 7-6s4 4 7 3"/><path d="M12 3l3 3-5 5H7V8z" stroke-width="1.3"/>';
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="shaper"]')||tb.querySelector('button[data-t="pencil"]'));
  if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>平滑</span>';
    b.dataset.t='smooth';b.title='平滑：選好路徑後在上面刷，抖動的線會變順、錨點變少（[ ] 改大小）';b.setAttribute('aria-label',b.title);b.onclick=()=>setTool('smooth');after?after.after(b):tb.append(b);}
  Object.assign(LABEL,{smooth:'平滑'});Object.assign(HINTS,{smooth:'先選路徑，在上面來回刷：抖的地方會變順（[ ] 改筆刷大小，Alt＋[ ] 改強度）'});
  let D=null,ring=null;
  function showRing(e){if(S.tool!=='smooth'){ring&&ring.remove();ring=null;return;}if(!ring){ring=document.createElement('div');ring.className='smRing';ring.style.cssText='position:fixed;pointer-events:none;border:1.5px solid #4da3ff;border-radius:50%;z-index:40;box-shadow:0 0 0 1px #0006';document.body.append(ring);}
    const d=SM.r*S.zoom*2;Object.assign(ring.style,{width:d+'px',height:d+'px',left:(e.clientX-d/2)+'px',top:(e.clientY-d/2)+'px'});}
  svg.addEventListener('pointermove',e=>{showRing(e);if(!D)return;e.stopImmediatePropagation();const p=toDoc(e);const q=D.pts[D.pts.length-1];if(Math.hypot(p.x-q.x,p.y-q.y)<SM.r*.25)return;D.pts.push(p);},true);
  svg.addEventListener('pointerleave',()=>{ring&&ring.remove();ring=null;});
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='smooth'||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();const l=targets();if(!l.length){toast('先用選取工具選一條路徑，再換平滑工具刷');return;}
    svg.setPointerCapture(e.pointerId);D={pts:[toDoc(e)],ids:l.map(o=>o.id)};},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;let n=0,bf=0,af=0;
    for(const id of d.ids){const o=byId(id);if(!o)continue;bf+=count(o.type==='path'?o:toPath(o));const r=smooth(o,d.pts,SM.r,SM.s);if(r.hit){n++;af+=count(r.o);}else af+=count(r.o);}
    if(!n){toast('刷的地方沒有碰到選取的路徑');render();return;}S._lbl='平滑路徑';commit();buildProps&&buildProps();toast('錨點 '+bf+' → '+af);},true);
  addEventListener('keydown',e=>{if(S.tool!=='smooth')return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
    if(e.key==='['||e.key===']'){e.preventDefault();e.stopImmediatePropagation();const up=e.key===']';if(e.altKey){SM.s=clamp(SM.s+(up?10:-10),0,100);localStorage.setItem('raby_ai_sms',SM.s);toast('平滑強度 '+SM.s);}else{SM.r=clamp(Math.round(SM.r*(up?1.25:.8)),3,400);localStorage.setItem('raby_ai_smr',SM.r);toast('筆刷 '+SM.r);}}},true);
  /* 選單 */
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(null,['增加錨點（每段中間加一個）','',()=>{runCmd('path.addAnchors',{});commit();}],
    ['移除錨點（保留形狀）','-',()=>{runCmd('path.removeAnchor',{});commit();}],['反轉路徑方向','',()=>{runCmd('path.reverse',{});commit();}],['平滑工具（刷過的地方變順）','',()=>setTool('smooth')]);
  // 直接選取工具選了錨點時按 -（減號）＝移除錨點保留形狀
  addEventListener('keydown',e=>{if(e.key!=='-'||e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(S.tool!=='direct'||!S.node||!byId(S.edit))return;
    e.preventDefault();e.stopImmediatePropagation();try{runCmd('path.removeAnchor',{});commit();toast('已移除錨點（形狀盡量不變）');}catch(er){toast(er.message);}},true);
})();
/* v295 透視格點（兩點透視，像向量軟體的「透視格點」，Ctrl+Shift+I）：畫面上出現地平線、左右兩個消失點、原點（兩面牆相交的那條垂直線落地的地方），拖圓點調整。
   選了形狀或文字（文字先轉外框）按「貼到右牆／左牆／地面」，物件照它現在相對原點的位置貼到那個面上（越遠越小、直線還是直的），做法跟自由扭曲一樣：外框四角照透視算出四邊形，再用投影變換搬錨點和把手。
   S.doc.pg={hy 地平線,vl,vr 左右消失點 x,ox,oy 原點,on}（換新物件，跟著文件存）。做出來是一般路徑，不是即時黏在格點上（移動格點不會跟著動）。 */
(function(){
  const def=()=>{const b=curBoard();return{hy:Math.round(b.y+b.h*.42),vl:Math.round(b.x-b.w*.35),vr:Math.round(b.x+b.w*1.35),ox:Math.round(b.x+b.w*.5),oy:Math.round(b.y+b.h*.86),on:true};};
  const pg=()=>S.doc.pg||null;
  function wall(P,side,u,v){const vx=side==='L'?P.vl:P.vr,Fd=Math.max(1,Math.abs(vx-P.ox)),s=u/(u+Fd);return[P.ox+(vx-P.ox)*s,P.oy-v+(P.hy-P.oy+v)*s];}
  const inter=(a,b,c,d)=>{const x1=a[0],y1=a[1],x2=b[0],y2=b[1],x3=c[0],y3=c[1],x4=d[0],y4=d[1],den=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4)||1e-9,t=((x1-x3)*(y3-y4)-(y1-y3)*(x3-x4))/den;return[x1+t*(x2-x1),y1+t*(y2-y1)];};
  function floorQuad(P,D){const O=[P.ox,P.oy],R=wall(P,'R',D,0),L=wall(P,'L',D,0),F=inter(R,[P.vl,P.hy],L,[P.vr,P.hy]);return[O,R,F,L];}
  function H(q){const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;let a,b,c,d,e,f,g=0,h=0;
    if(Math.abs(dx3)<1e-9&&Math.abs(dy3)<1e-9){a=x1-x0;b=x2-x1;c=x0;d=y1-y0;e=y2-y1;f=y0;}else{const det=dx1*dy2-dx2*dy1||1e-9;g=(dx3*dy2-dx2*dy3)/det;h=(dx1*dy3-dx3*dy1)/det;a=x1-x0+g*x1;b=x3-x0+h*x3;c=x0;d=y1-y0+g*y1;e=y3-y0+h*y3;f=y0;}
    return(u,v)=>{const w=g*u+h*v+1||1e-9;return[(a*u+b*v+c)/w,(d*u+e*v+f)/w];};}
  /* 平面座標 → 畫布 */
  function mapper(P,plane){if(plane==='F'){const D=Math.max(50,Math.abs(P.vr-P.ox)*.5),h=H(floorQuad(P,D));return(x,y)=>h((x-P.ox)/D,(y-P.oy)/D);}
    return plane==='L'?(x,y)=>wall(P,'L',P.ox-x,P.oy-y):(x,y)=>wall(P,'R',x-P.ox,P.oy-y);}
  function bbox(ps){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>p.subs.forEach(s=>s.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x);y1=Math.max(y1,n.y);})));return{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};}
  function attach(plane,ids){plane=String(plane||'R').toUpperCase()[0];if(!'RLF'.includes(plane))throw new Error('面要是 R（右牆）、L（左牆）或 F（地面）');const P=pg()||(S.doc.pg=def());
    let t=ids?S.objs.filter(o=>ids.includes(o.id)&&['rect','ellipse','path','text'].includes(o.type)):warpTargets();if(!t.length)throw new Error('先選形狀或文字');
    t=t.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);const ps=t.map(o=>warpPrep(o)).filter(Boolean);if(!ps.length)throw new Error('選取的東西不能貼到透視上');
    const bx=bbox(ps),M=mapper(P,plane),cs=[[bx.x,bx.y],[bx.x+bx.w,bx.y],[bx.x+bx.w,bx.y+bx.h],[bx.x,bx.y+bx.h]];
    if(plane==='R'&&bx.x<P.ox-1)throw new Error('物件要放在原點右邊才能貼到右牆（先移過去，或改貼左牆）');if(plane==='L'&&bx.x+bx.w>P.ox+1)throw new Error('物件要放在原點左邊才能貼到左牆');
    if(plane==='F'&&(bx.x<P.ox-1||bx.y<P.oy-1))throw new Error('地面：物件要放在原點的右下方（往右＝往右邊消失點，往下＝往左邊消失點）');
    const q=cs.map(c=>M(c[0],c[1]));if(q.some(c=>!isFinite(c[0])||!isFinite(c[1])))throw new Error('算不出位置（太接近消失點）');
    const res=aiFreeDistort(t,q);res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});S.sel=res.map(n=>n.id);S._lbl='貼到透視（'+{R:'右牆',L:'左牆',F:'地面'}[plane]+'）';commit();return{count:res.length,quad:q.map(c=>c.map(v=>+v.toFixed(1)))};}
  /* 畫面上的格點 */
  let lay=null,sv=null,hs={},pan=null;
  const NS='http://www.w3.org/2000/svg',scr=c=>{const r=svg.getBoundingClientRect();return[r.left+S.panX+c[0]*S.zoom,r.top+S.panY+c[1]*S.zoom];};
  function line(a,b,col,w,dash){const l=document.createElementNS(NS,'line');const A=scr(a),B=scr(b);l.setAttribute('x1',A[0]);l.setAttribute('y1',A[1]);l.setAttribute('x2',B[0]);l.setAttribute('y2',B[1]);l.setAttribute('stroke',col);l.setAttribute('stroke-width',w||1);if(dash)l.setAttribute('stroke-dasharray',dash);sv.append(l);}
  function place(){const P=pg();if(!P||!P.on){if(lay)lay.style.display='none';return;}if(!lay)build();lay.style.display='';sv.textContent='';const b=curBoard(),wd=Math.max(b.w,b.h)*3;
    line([P.ox-wd,P.hy],[P.ox+wd,P.hy],'#ffb020',1.5);line([P.ox,P.oy],[P.ox,P.hy-(P.oy-P.hy)*1.2],'#7aa7ff',1.5);
    const VL=[P.vl,P.hy],VR=[P.vr,P.hy],O=[P.ox,P.oy],D=Math.max(50,Math.abs(P.vr-P.ox)*.5);
    const top=Math.max(40,(P.oy-P.hy)*2.2);for(let i=0;i<=8;i++){const v=top*i/8;line(wall(P,'R',0,v),[P.vr,P.hy],i%4?'#4da3ff55':'#4da3ffaa');line(wall(P,'L',0,v),[P.vl,P.hy],i%4?'#ff6b8a55':'#ff6b8aaa');}
    for(let i=1;i<=10;i++){const d=D*i*.5;line(wall(P,'R',d,0),wall(P,'R',d,top),'#4da3ff40');line(wall(P,'L',d,0),wall(P,'L',d,top),'#ff6b8a40');}
    const fl=mapper(P,'F');for(let i=0;i<=10;i++){const k=i*.5*D;line(fl(P.ox+k,P.oy),fl(P.ox+k,P.oy+D*5),'#3ddc9740');line(fl(P.ox,P.oy+k),fl(P.ox+D*5,P.oy+k),'#3ddc9740');}
    const put=(k,c)=>{const p=scr(c);hs[k].style.left=p[0]+'px';hs[k].style.top=p[1]+'px';};put('vl',VL);put('vr',VR);put('o',O);}
  function build(){lay=document.createElement('div');lay.className='pgLay';lay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:35';sv=document.createElementNS(NS,'svg');sv.style.cssText='position:absolute;inset:0;width:100%;height:100%;overflow:visible';lay.append(sv);
    [['vl','#ff6b8a','左消失點（左右拖＝改位置，上下拖＝地平線高度）'],['vr','#4da3ff','右消失點（左右拖＝改位置，上下拖＝地平線高度）'],['o','#fff','原點：兩面牆交界落地的地方（拖＝移動）']].forEach(([k,c,ti])=>{const h=document.createElement('div');h.className='pgH pgH_'+k;h.title=ti;h.style.cssText=`position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:${c};border:2px solid #000a;pointer-events:auto;cursor:move;box-sizing:border-box`;
      h.onpointerdown=e=>{e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);const s=toDoc(e),P0={...pg()};h.onpointermove=ev=>{const p=toDoc(ev),dx=p.x-s.x,dy=p.y-s.y;const P={...P0};
          if(k==='o'){P.ox=Math.round(P0.ox+dx);P.oy=Math.max(P0.hy+5,Math.round(P0.oy+dy));}else{P[k]=Math.round(P0[k]+dx);P.hy=Math.min(P.oy-5,Math.round(P0.hy+dy));if(k==='vl')P.vl=Math.min(P.vl,P.ox-10);else P.vr=Math.max(P.vr,P.ox+10);}S.doc.pg=P;place();};
        h.onpointerup=()=>{h.onpointermove=null;S._lbl='調整透視格點';commit();};};hs[k]=h;lay.append(h);});document.body.append(lay);}
  function show(on){const P=pg();if(on===undefined)on=!(P&&P.on);S.doc.pg={...(P||def()),on:!!on};place();panel(!!on);return!!on;}
  function panel(on){if(!on){if(pan){pan.remove();pan=null;}return;}if(pan)return;pan=document.createElement('div');pan.className='pgPan';pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:270px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML='<b style="display:block;margin-bottom:6px">透視格點</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:8px">拖三個圓點調整。把形狀或文字放在原點右邊（右牆）、左邊（左牆）或右下方（地面），選好按：</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button data-p="L">貼到左牆</button><button data-p="R">貼到右牆</button><button data-p="F">貼到地面</button></div><div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class=pgR>重設格點</button><button class=pgX title="Ctrl+Shift+I">關閉</button></div><div style="font-size:11px;color:var(--mut,#999);margin-top:6px">貼上去之後是一般路徑（文字會轉外框），移動格點不會跟著變。</div>';
    document.body.append(pan);pan.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{try{const r=attach(b.dataset.p);toast(`已貼到${b.textContent.slice(2)}：${r.count} 個`);}catch(e){toast(e.message);}});
    pan.querySelector('.pgR').onclick=()=>{S.doc.pg={...def(),on:true};commit();place();};pan.querySelector('.pgX').onclick=()=>show(false);}
  const _r=render;render=function(){const x=_r.apply(this,arguments);try{if(lay||(pg()&&pg().on))place();}catch(e){}return x;};
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='i'){e.preventDefault();e.stopImmediatePropagation();show();}},true);
  const m=MENUS.find(m=>m[0]==='檢視');if(m)m[1].push(['透視格點（兩點透視）','Ctrl+Shift+I',()=>show()]);const m2=MENUS.find(m=>m[0]==='效果');if(m2){const i=m2[1].findIndex(it=>it&&it[0].startsWith('自由扭曲'));m2[1].splice(i>=0?i+1:m2[1].length,0,['貼到透視格點（左牆、右牆、地面）…','',()=>show(true)]);}
  window.aiPersp={show,attach,mapper,get:pg};
  reg('perspective.grid','打開／關掉透視格點，或設定位置','on, horizon（地平線 y）, left（左消失點 x）, right（右消失點 x）, ox, oy（原點）, reset',a=>{if(a.reset)S.doc.pg={...def(),on:true};const P={...(pg()||def())};if(a.horizon!=null)P.hy=+a.horizon;if(a.left!=null)P.vl=+a.left;if(a.right!=null)P.vr=+a.right;if(a.ox!=null)P.ox=+a.ox;if(a.oy!=null)P.oy=+a.oy;S.doc.pg=P;const on=show(a.on===undefined?true:!!a.on);return{on,grid:{...S.doc.pg}};});
  reg('perspective.attach','把選取的形狀、文字貼到透視格點的一個面上（照它相對原點的位置）','plane（L 左牆／R 右牆／F 地面）, objects（id 陣列，不給＝選取的）',a=>({nocommit:true,result:attach(a.plane,a.objects)}));
})();

/* v301 沿路徑的筆刷（像向量軟體的「線條圖筆刷」「散佈筆刷」，做法自己寫）：
   線條圖筆刷＝把一組圖形照路徑長度拉長、跟著彎；散佈筆刷＝沿路徑撒很多份（大小、角度、偏移可以隨機，固定亂數）。
   筆刷存在 S.doc.brushes（跟著文件）；套上去後原本的路徑藏起來（o.abr＝設定），結果是一個群組（成員 o.abrOf＝原路徑 id），改設定會重新產生。 */
(function(){
  const R=v=>Math.round(v*100)/100;
  const BUILT={
    taper:['毛筆筆觸（線條圖）','art','M0 50 C30 38 70 34 100 36 C160 40 240 42 300 50 C240 58 160 60 100 64 C70 66 30 62 0 50Z'],
    ink:['乾筆墨線（線條圖）','art','M0 50 C20 40 60 36 120 40 L130 34 L140 41 C200 44 260 46 300 50 C250 56 200 58 150 60 L140 66 L128 60 C70 64 25 60 0 50Z'],
    arrow:['箭頭（線條圖）','art','M0 44 L250 44 L250 30 L300 50 L250 70 L250 56 L0 56Z'],
    ribbon:['波浪緞帶（線條圖）','art','M0 40 C50 20 100 60 150 40 C200 20 250 60 300 40 L300 60 C250 80 200 40 150 60 C100 80 50 40 0 60Z'],
    stars:['星星（散佈）','scatter','M50 0 L61 35 L98 35 L68 57 L79 92 L50 70 L21 92 L32 57 L2 35 L39 35Z'],
    dots:['圓點（散佈）','scatter','M50 10 C72 10 90 28 90 50 C90 72 72 90 50 90 C28 90 10 72 10 50 C10 28 28 10 50 10Z'],
    hearts:['愛心（散佈）','scatter','M50 88 C20 66 4 48 4 30 C4 16 15 6 28 6 C38 6 46 12 50 20 C54 12 62 6 72 6 C85 6 96 16 96 30 C96 48 80 66 50 88Z'],
    leaves:['葉子（散佈）','scatter','M10 50 C30 20 70 14 95 22 C86 50 60 80 22 78 C30 66 44 56 60 46 C44 52 26 58 10 50Z']};
  /* 圖樣筆刷（v503）：[名稱,'pattern',邊的圖形,邊那一格 [x,y,寬,高],轉角的圖形（同樣高的方塊，從左邊進、從下面出）] */
  Object.assign(BUILT,{
    greek:['回紋邊框（圖樣）','pattern','M0 0H60V8H0ZM0 52H60V60H0ZM6 14H54V46H22V26H40V34H30V40H48V20H14V46H6Z',[0,0,60,60],'M0 0H60V60H52V8H0ZM0 52H8V60H0ZM14 14H46V46H14ZM22 22V38H38V22Z'],
    lace:['蕾絲花邊（圖樣）','pattern','M0 20C0 -4 40 -4 40 20V26H0ZM0 30H40V34H0ZM13 14A7 7 0 1 0 27 14A7 7 0 1 0 13 14Z',[0,0,40,40],'M0 26V20C2 -6 46 -6 40 40H34V26ZM0 30H30V40H26V34H0Z'],
    rope:['繩子（圖樣）','pattern','M0 20C8 4 22 0 34 6C26 10 16 22 12 34C4 34 0 28 0 20ZM15 35C18 22 28 10 37 7C44 10 46 14 46 20C38 34 26 40 15 35Z',[0,0,46,40],'M0 6C24 -2 42 14 36 40H8C10 34 6 30 0 34Z'],
    chain:['連續圓點線（圖樣）','pattern','M0 17H40V23H0ZM10 20A10 10 0 1 0 30 20A10 10 0 1 0 10 20Z',[0,0,40,40],'M0 17H10A10 10 0 1 1 23 30V40H17V30A10 10 0 0 1 10 23H0Z'],
    zig:['鋸齒邊（圖樣）','pattern','M0 40L15 4L30 40Z',[0,0,30,40],'M0 40L4 4L20 20L36 36L0 40Z'],
    tape:['斜紋膠帶（圖樣）','pattern','M0 40L20 0H40L20 40ZM40 40L60 0H60V40Z',[0,0,60,40],'M0 0H40V40H0Z']});
  const DEF={size:100,spacing:120,rot:true,rj:0,sj:0,scat:0,seed:1,flip:false,overlap:0};
  const rng=seed=>{let a=seed>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
  function list(){return(S.doc.brushes||[]);}
  function builtinSrc(k){const b=BUILT[k];const o=newObj('path',{subs:parseD(b[2]),name:b[0]});o.fill={t:'solid',c:'#1d1d1f',c2:'#ffffff',a:0};o.stroke={on:false,c:'#000000',w:1,dash:'',cap:'round',join:'round'};return o;}
  function getBrush(v){if(v==null)throw new Error('要給筆刷名稱');const u=list().find(b=>b.id===v||b.name===v);if(u)return u;
    const k=BUILT[v]?v:Object.keys(BUILT).find(k=>BUILT[k][0]===v||BUILT[k][0].startsWith(v));if(!k)throw new Error('找不到筆刷「'+v+'」');const B=BUILT[k],o={id:k,name:B[0],kind:B[1],objs:[builtinSrc(k)],built:true,keepColor:false};if(B[3])o.tile=B[3];if(B[4]){const c=builtinSrc(k);c.subs=parseD(B[4]);o.corner=[c];o.ctile=[0,0,B[3][3],B[3][3]];}return o;}
  function srcPaths(b){const out=[];for(const o of b.objs){const p=warpPrep(o);if(p)out.push(p);}if(!out.length)throw new Error('筆刷裡沒有可以用的形狀');return out;}
  function bb(ps){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>samplePath(p,12).forEach(q=>{x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);}));return{x:x0,y:y0,w:Math.max(1e-6,x1-x0),h:Math.max(1e-6,y1-y0)};}
  /* 路徑的長度表 */
  function table(sub){const pts=[];const n=sub.nodes;const S2=segs(sub);if(!S2.length)return null;S2.forEach(([a,b2],si)=>{for(let i=si?1:0;i<=24;i++){const[x,y]=bez(n[a],n[b2],i/24);pts.push([x,y]);}});
    const L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const tot=L[L.length-1];if(tot<1e-3)return null;
    const at=s=>{s=Math.max(0,Math.min(tot,s));let lo=0,hi=L.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(L[m]<s)lo=m;else hi=m;}const k=(s-L[lo])/Math.max(1e-9,L[hi]-L[lo]),x=pts[lo][0]+(pts[hi][0]-pts[lo][0])*k,y=pts[lo][1]+(pts[hi][1]-pts[lo][1])*k;
      let i0=Math.max(0,lo-1),i1=Math.min(pts.length-1,hi+1);let tx=pts[i1][0]-pts[i0][0],ty=pts[i1][1]-pts[i0][1];const d=Math.hypot(tx,ty)||1;return{x,y,tx:tx/d,ty:ty/d};};
    return{tot,at,closed:sub.closed};}
  function style(dst,src,b,path){if(b.keepColor)return;const c=(path.stroke&&path.stroke.on)?path.stroke.c:(path.fill&&path.fill.c)||'#1d1d1f';dst.fill={t:'solid',c,c2:'#ffffff',a:0};dst.stroke={...dst.stroke,on:false};}
  /* 圖樣筆刷：把路徑在轉角切開，每一段放整數個「邊」（長度微調到剛好），轉角放「轉角」的方塊；沒有轉角圖形就用邊縮成方塊 */
  function patt(sub,T,b,B,src,o,sc,path,out){const n=sub.nodes,S2=segs(sub),H=B.h*sc,cs=b.corner?srcPaths({objs:b.corner}):src,C=b.corner?(b.ctile?{x:b.ctile[0],y:b.ctile[1],w:b.ctile[2],h:b.ctile[3]}:bb(cs)):B,len=S2.map(([a,c])=>{let L=0,p=null;for(let i=0;i<=24;i++){const q=bez(n[a],n[c],i/24);if(p)L+=Math.hypot(q[0]-p[0],q[1]-p[1]);p=q;}return L;});
    /* 轉角：前一段結尾、後一段開頭的方向差超過 25 度 */const at=[];let s0=0;S2.forEach((_,i)=>{if(i||T.closed){const d=(q)=>q,e=T.at(Math.max(0,(i?s0:T.tot)-T.tot*1e-3)),f=T.at(s0+T.tot*1e-3);const t=Math.atan2(e.tx*f.ty-e.ty*f.tx,e.tx*f.tx+e.ty*f.ty);if(Math.abs(t)>25*Math.PI/180)at.push({s:s0,t,e});}s0+=len[i];});
    const put=(list,f)=>list.forEach(q=>{const m=clone(q);mapSubs(m,q,f);style(m,q,b,path);out.push(m);}),half=H/2;
    const runs=[];if(!at.length)runs.push([0,T.tot]);else{for(let i=0;i<at.length;i++){const a=at[i],z=i+1<at.length?at[i+1].s:T.closed?at[0].s+T.tot:null;if(z!=null)runs.push([a.s+half,z-half]);}if(!T.closed){runs.unshift([0,at[0].s-half]);runs.push([at[at.length-1].s+half,T.tot]);}}
    const P=s=>T.at(T.closed?((s%T.tot)+T.tot)%T.tot:s);let made=0;
    for(const[a,z]of runs){const L=z-a;if(L<B.w*sc*.25)continue;const k=Math.max(1,Math.min(1500,Math.round(L/(B.w*sc)))),w=L/k;for(let i=0;i<k;i++){if(++made>3000)return;const parts=Math.max(1,Math.min(6,Math.round(w/12)));for(const q of src){const m=clone(q);m.subs=q.subs.map(s=>warpSplit(s,parts));mapSubs(m,m,(x,y)=>{const p=P(a+(i+(x-B.x)/B.w)*w),v=((y-B.y)/B.h-.5)*H*(o.flip?-1:1);return[p.x-p.ty*v,p.y+p.tx*v];});style(m,q,b,path);out.push(m);}}}
    for(const c of at){const q=P(c.s),r=c.t>0,ang=Math.atan2(c.e.ty,c.e.tx)+(c.t-(r?1:-1)*Math.PI/2)/2,ca=Math.cos(ang),sa=Math.sin(ang),fl=(r?1:-1);put(cs,(x,y)=>{const X=((x-C.x)/C.w-.5)*H,Y=((y-C.y)/C.h-.5)*H*fl;return[q.x+X*ca-Y*sa,q.y+X*sa+Y*ca];});}}
  /* ---------- 即時（v503）：筆刷不再變成一堆物件，路徑還是路徑，改錨點、移動、縮放都馬上重畫 ---------- */
  const simple=b=>b.objs.concat(b.corner||[]).every(q=>!b.keepColor||(!q.fill||['solid','none'].includes(q.fill.t))&&!(q.stroke&&q.stroke.on&&q.stroke.t&&q.stroke.t!=='solid')&&!q.isMask&&!(q.fx&&Object.keys(q.fx).length)&&!(q.sh&&q.sh.on));
  const isLive=o=>!!(o&&o.abr&&o.abr.live&&o.type!=='text'&&o.type!=='image');
  const LC=new Map();
  function pieces(o){let b;try{b=getBrush(o.abr.b);}catch(e){return[];}const k=JSON.stringify([o.type,o.x,o.y,o.w,o.h,o.r,o.cx,o.cy,o.rx,o.ry,o.rot,o.subs,o.stroke.on,o.stroke.c,o.stroke.w,o.stroke.on?0:o.fill.c,o.abr.o,b.id,b.built?0:b.v]),c=LC.get(o.id);if(c&&c.k===k)return c.L;
    const L=[];try{const m=build(o,b,o.abr.o),one=b.objs.length===1&&!b.corner&&!b.keepColor;let cur=null;for(const q of m){const multi=q.subs.length>1,f=q.fill&&q.fill.t!=='none'?q.fill.c:'none',s=q.stroke&&q.stroke.on?[q.stroke.c,R(q.stroke.w*(b.keepColor?o.abr.o.size/100:1)),q.stroke.cap,q.stroke.join]:null,d=pathD(q);
        if(cur&&!multi&&!cur.multi&&cur.f===f&&!s&&!cur.s&&(one||b.kind==='pattern')){cur.d+=d;continue;}cur={d,f,s,multi,op:q.opacity};L.push(cur);}}catch(e){}
    LC.set(o.id,{k,L});if(LC.size>400)LC.delete(LC.keys().next().value);return L;}
  const attrs=(o,q)=>{const a={d:q.d,fill:q.f,'fill-rule':q.multi?'evenodd':'nonzero'};if(q.s){a.stroke=q.s[0];a['stroke-width']=q.s[1];a['stroke-linecap']=q.s[2];a['stroke-linejoin']=q.s[3];}return a;};
  window.aiLiveBrush=isLive;window.aiBrushSVG=o=>isLive(o)?`<g${o.opacity<1?` opacity="${o.opacity}"`:''}${o.blend&&o.blend!=='normal'?` style="mix-blend-mode:${o.blend}"`:''}${hasFx(o)?` filter="url(#s${o.id})"`:''}>`+pieces(o).map(q=>'<path '+Object.entries(attrs(o,q)).map(([k,v])=>`${k}="${esc(v)}"`).join(' ')+(q.op<1?` opacity="${q.op}"`:'')+'/>').join('')+'</g>':'';
  {const _sp=spec;spec=function(o){const r=_sp.apply(this,arguments);if(isLive(o)){r.a.stroke='none';['stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','filter'].forEach(k=>delete r.a[k]);if(!o.stroke.on)r.a.fill='none';}return r;};
    const _sa=syncAp;syncAp=function(o,e){_sa.apply(this,arguments);if(!isLive(o)||!V(o)||o.isMask||!e.parentNode)return;const g=sv('g',{});if(o.opacity<1)g.setAttribute('opacity',o.opacity);if(o.blend&&o.blend!=='normal')g.style.mixBlendMode=o.blend;if(hasFx(o))g.setAttribute('filter',`url(#s${o.id})`);if(Lk(o))g.setAttribute('pointer-events','none');
      for(const q of pieces(o)){const c=sv('path',{...attrs(o,q),'data-id':o.id});if(q.op<1)c.setAttribute('opacity',q.op);g.append(c);}const last=apEls.get(o.id);(last&&last.length&&last[last.length-1].parentNode===e.parentNode?last[last.length-1]:e).after(g);apEls.set(o.id,[...(last||[]),g]);};
    const _ot=objThumb;objThumb=function(o){const t=_ot.apply(this,arguments);if(t&&isLive(o))for(const q of pieces(o))t.append(sv('path',attrs(o,q)));return t;};}
  function build(path,b,o){o={...DEF,...(o||{})};const p=warpPrep(path);if(!p)throw new Error('先選一條路徑（或形狀）');const src=srcPaths(b),B=b.tile?{x:b.tile[0],y:b.tile[1],w:b.tile[2],h:b.tile[3]}:bb(src),out=[];const sw=path.stroke&&path.stroke.on?path.stroke.w:2,nf=b.built?Math.max(14,sw*6)/Math.max(B.w*(b.kind==='scatter'?1:0),B.h):1;const rnd=rng(o.seed*7919+13);
    for(const sub of p.subs){const T=table(sub);if(!T)continue;
      if(b.kind==='pattern'){patt(sub,T,b,B,src,o,o.size/100*nf,path,out);continue;}
      if(b.kind==='art'){const cy=B.y+B.h/2,sc=o.size/100*nf;
        const f=(x,y)=>{const u=(x-B.x)/B.w*T.tot,q=T.at(u);let v=(y-cy)*sc;if(o.flip)v=-v;let X=q.x-q.ty*v,Y=q.y+q.tx*v;
          if(!T.closed){if(u<0){X+=q.tx*u;Y+=q.ty*u;}else if(u>T.tot){X+=q.tx*(u-T.tot);Y+=q.ty*(u-T.tot);}}return[X,Y];};
        for(const s0 of src){const n=clone(s0);const nseg=s0.subs.reduce((q,s)=>q+segs(s).length,0),parts=Math.max(2,Math.min(24,Math.ceil(T.tot/Math.max(1,nseg)/16)));n.subs=s0.subs.map(s=>warpSplit(s,parts));mapSubs(n,n,f);style(n,s0,b,path);out.push(n);}}
      else{const base=Math.max(B.w,B.h)*o.size/100*nf,gap=Math.max(2,base*o.spacing/100);const cnt=Math.min(2000,Math.max(1,Math.floor((T.tot+(T.closed?0:gap*.001))/gap)+(T.closed?0:1)));
        const cx=B.x+B.w/2,cy=B.y+B.h/2;for(let i=0;i<cnt;i++){const s=T.closed?i*T.tot/cnt:(cnt===1?T.tot/2:i*T.tot/(cnt-1)),q=T.at(s);
          const k=o.size/100*nf*(1-o.sj/100*rnd()),ang=(o.rot?Math.atan2(q.ty,q.tx):0)+(o.rj?(rnd()*2-1)*o.rj*Math.PI/180:0),off=o.scat?(rnd()*2-1)*o.scat/100*base:0;
          const X=q.x-q.ty*off,Y=q.y+q.tx*off,ca=Math.cos(ang),sa=Math.sin(ang);
          const f=(x,y)=>{const dx=(x-cx)*k,dy=(y-cy)*k;return[X+dx*ca-dy*sa,Y+dx*sa+dy*ca];};
          for(const s0 of src){const n=clone(s0);mapSubs(n,s0,f);style(n,s0,b,path);out.push(n);}}}}
    if(!out.length)throw new Error('路徑太短，畫不出筆刷');return out;}
  function apply(path,bname,opts){const b=getBrush(bname);const o={...DEF,...((path.abr&&path.abr.o)||{}),...(opts||{})};
    if(simple(b)){build(path,b,o);const n0=S.objs.length;S.objs=S.objs.filter(x=>x.abrOf!==path.id);if(path.visible===false&&/（筆刷路徑）/.test(path.name)){path.visible=true;path.name=path.name.replace('（筆刷路徑）','');}
      path.abr={b:b.built?b.id:b.id,name:b.name,kind:b.kind,o,live:1};S.sel=[path.id];return{brush:b.name,kind:b.kind,objects:pieces(path).length,path:path.id,live:true};}
    const made=build(path,b,o),g=uid++,L=path.L,old=S.objs.filter(x=>x.abrOf===path.id);let idx=old.length?S.objs.indexOf(old[0]):S.objs.indexOf(path)+1;
    S.objs=S.objs.filter(x=>x.abrOf!==path.id);if(idx>S.objs.length)idx=S.objs.length;
    made.forEach((n,i)=>{n.id=uid++;n.name=b.name.replace(/（.*/,'')+' '+(i+1);n.g=made.length>1?g:undefined;n.abrOf=path.id;n.L=L;n.visible=true;n.locked=false;delete n.isMask;delete n.clipBy;});
    S.objs.splice(Math.min(idx,S.objs.length),0,...made);path.abr={b:b.built?b.id:b.id,name:b.name,kind:b.kind,o};path.visible=false;if(!/筆刷路徑/.test(path.name))path.name+='（筆刷路徑）';
    S.sel=made.map(n=>n.id);return{brush:b.name,kind:b.kind,objects:made.length,path:path.id};}
  function release(path){if(path.abr&&path.abr.live){delete path.abr;S.sel=[path.id];return 1;}const n=S.objs.filter(x=>x.abrOf===path.id).length;S.objs=S.objs.filter(x=>x.abrOf!==path.id);delete path.abr;path.visible=true;path.name=path.name.replace('（筆刷路徑）','');S.sel=[path.id];return n;}
  function expand(path){if(path.abr&&path.abr.live){const b=getBrush(path.abr.b),m=build(path,b,path.abr.o),g=uid++;m.forEach((n,i)=>{n.id=uid++;n.name=b.name.replace(/（.*/,'')+' '+(i+1);n.g=m.length>1?g:path.g;n.L=path.L;n.visible=true;n.locked=false;n.opacity=(n.opacity==null?1:n.opacity)*path.opacity;delete n.isMask;delete n.abr;if(path.clipBy)n.clipBy=path.clipBy;else delete n.clipBy;});S.objs.splice(S.objs.indexOf(path),1,...m);S.sel=m.map(n=>n.id);return m.length;}const m=S.objs.filter(x=>x.abrOf===path.id);m.forEach(x=>delete x.abrOf);S.objs=S.objs.filter(x=>x!==path);S.sel=m.map(x=>x.id);return m.length;}
  function define(objs,name,kind,keepColor){if(!objs.length)throw new Error('先選要做成筆刷的圖形');const src=objs.filter(o=>o.type!=='image').flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]).map(o=>clone(o));
    if(!src.length)throw new Error('圖片不能做成筆刷（請先描圖）');name=String(name||('我的筆刷 '+(list().length+1))).slice(0,30);const b={id:'b'+uid++,v:Date.now(),name,kind:kind==='scatter'||kind==='pattern'?kind:'art',objs:src,keepColor:keepColor!==false};
    /* 圖樣筆刷：選兩個（組）時，左邊的當邊、右邊的當轉角 */if(kind==='pattern'){const U=[];objs.forEach((o,i)=>{if(o.type==='image')return;const k=o.g?'g'+o.g:'o'+o.id,u=U.find(z=>z.k===k);u?u.i.push(o):U.push({k,i:[o]});});if(U.length>1){U.sort((a,c)=>aabb(a.i).x-aabb(c.i).x);const f=u=>u.i.map(o=>clone(o.type==='text'?outlineText(o):o));b.objs=f(U[0]);b.corner=f(U[U.length-1]);}}
    S.doc.brushes=list().filter(x=>x.name!==name).concat([b]);return{id:b.id,name,kind:b.kind};}
  const pathFor=a=>{let o=a&&a.object!=null?S.objs.find(x=>x.id===+a.object||x.name===a.object):null;if(!o){const s=selObjs();o=s.find(x=>x.abr)||s.map(x=>x.abrOf&&S.objs.find(y=>y.id===x.abrOf)).find(Boolean)||s.find(x=>x.type!=='text'&&x.type!=='image');}
    if(!o)throw new Error('先選一條路徑（用鋼筆、鉛筆或形狀畫的線）');return o;};
  const opt=a=>{const o={};const m={size:['size',5,1000],spacing:['spacing',10,1000],rotateJitter:['rj',0,180],sizeJitter:['sj',0,95],scatter:['scat',0,300],seed:['seed',1,99999]};for(const k in m)if(a[k]!=null&&isFinite(+a[k]))o[m[k][0]]=Math.max(m[k][1],Math.min(m[k][2],+a[k]));
    if(a.rotate!=null)o.rot=!!a.rotate;if(a.flip!=null)o.flip=!!a.flip;return o;};
  window.aiBrushes={BUILT,list,apply,build,define,release,expand,getBrush};
  reg('brush.apply','把選取的路徑套上筆刷（線條圖＝照路徑拉長彎曲；散佈＝沿路徑撒很多份；圖樣＝一格一格排，轉角另外處理）','brush（名稱：'+Object.values(BUILT).map(b=>b[0].replace(/（.*/,'')).join('、')+' 或自己做的）, object, size（%）, spacing（散佈間距 %）, rotate（跟著方向轉）, rotateJitter（度）, sizeJitter（%）, scatter（偏移 %）, seed, flip',a=>{a=a||{};const p=pathFor(a);const r=apply(p,a.brush||(p.abr&&p.abr.b)||'taper',opt(a));S._lbl='套用筆刷';return r;});
  reg('brush.define','把選取的圖形做成筆刷（存在這份文件裡）','name, kind（art 線條圖／scatter 散佈／pattern 圖樣：選兩組時左邊＝邊、右邊＝轉角）, keepColor（保留原本顏色，預設 true）',a=>{a=a||{};const r=define(selObjs(),a.name,a.kind,a.keepColor);S._lbl='做成筆刷';return r;});
  reg('brush.release','拿掉路徑上的筆刷（變回原本的線）','object',a=>{const p=pathFor(a||{});if(!p.abr)throw new Error('這條路徑沒有套筆刷');S._lbl='拿掉筆刷';return release(p);});
  reg('brush.expand','筆刷變成一般圖形（刪掉原本的路徑，之後不能再改筆刷設定）','object',a=>{const p=pathFor(a||{});if(!p.abr)throw new Error('這條路徑沒有套筆刷');S._lbl='擴展筆刷';return expand(p);});
  reg('brush.libraryList','列出筆刷','',()=>({nocommit:true,result:Object.values(BUILT).map(b=>({name:b[0],kind:b[1],builtIn:true})).concat(list().map(b=>({name:b.name,kind:b.kind,builtIn:false})))}));
  reg('brush.deleteDefined','刪掉自己做的筆刷','name',a=>{const n=list().length;S.doc.brushes=list().filter(b=>b.name!==(a&&a.name)&&b.id!==(a&&a.name));if(S.doc.brushes.length===n)throw new Error('找不到這個筆刷');return true;});
  /* 介面：浮動面板 */
  function ui(){document.querySelector('.abrPan')?.remove();const pan=document.createElement('div');pan.className='abrPan';
    pan.style.cssText='position:fixed;right:300px;top:90px;z-index:60;width:300px;max-height:75vh;overflow:auto;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px;display:grid;gap:8px';
    const cur=()=>{try{return pathFor({});}catch(e){return null;}};
    const draw=()=>{const p=cur(),o={...DEF,...((p&&p.abr&&p.abr.o)||{})};pan.innerHTML='';const h=document.createElement('b');h.textContent='沿路徑的筆刷';pan.append(h);
      const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:6px';
      const items=Object.keys(BUILT).map(k=>[k,BUILT[k][0],BUILT[k][1]]).concat(list().map(b=>[b.id,b.name,b.kind,1]));
      for(const[k,name,kind,mine]of items){const bt=document.createElement('button');bt.dataset.b=k;bt.textContent=name;bt.title=kind==='art'?'線條圖：照路徑拉長彎曲':kind==='pattern'?'圖樣：一格一格排滿，轉角另外處理':'散佈：沿路徑撒很多份';bt.style.cssText='text-align:left;font-size:12px;padding:6px'+(p&&p.abr&&p.abr.b===k?';outline:2px solid var(--acc,#ff9a3c)':'');
        bt.onclick=()=>{try{runCmd('brush.apply',{brush:k});commit();draw();}catch(e){toast(e.message);}};if(mine)bt.oncontextmenu=e=>{e.preventDefault();rabyConfirm('刪掉筆刷「'+name+'」？').then(ok=>{if(!ok)return;runCmd('brush.deleteDefined',{name});commit();draw();});};grid.append(bt);}
      pan.append(grid);
      if(p&&p.abr){const row=(t,k,arg,lo,hi)=>{const d=document.createElement('label');d.style.cssText='display:flex;gap:8px;align-items:center';d.append(t);const i=document.createElement('input');i.type='range';i.min=lo;i.max=hi;i.value=o[k];i.style.flex='1';i.dataset.k=k;
          i.oninput=()=>{try{runCmd('brush.apply',{[arg]:+i.value});render();}catch(e){}};i.onchange=()=>{commit();i.blur();};d.append(i);pan.append(d);};
        row('大小','size','size',10,400);if(p.abr.kind==='scatter'){row('間距','spacing','spacing',20,400);row('大小隨機','sj','sizeJitter',0,90);row('角度隨機','rj','rotateJitter',0,180);row('偏移','scat','scatter',0,200);
          const ck=document.createElement('label');ck.innerHTML='<input type="checkbox" id="abrRot"> 跟著路徑方向轉';ck.querySelector('input').checked=o.rot;ck.querySelector('input').onchange=e=>{runCmd('brush.apply',{rotate:e.target.checked});commit();};pan.append(ck);
          const sd=document.createElement('button');sd.textContent='換一組隨機';sd.onclick=()=>{runCmd('brush.apply',{seed:Math.floor(Math.random()*9999)+1});commit();};pan.append(sd);}
        else{const ck=document.createElement('label');ck.innerHTML='<input type="checkbox" id="abrFlip"> 上下翻過來';ck.querySelector('input').checked=o.flip;ck.querySelector('input').onchange=e=>{runCmd('brush.apply',{flip:e.target.checked});commit();};pan.append(ck);}
        const r2=document.createElement('div');r2.style.cssText='display:flex;gap:6px;flex-wrap:wrap';const b1=document.createElement('button');b1.textContent='拿掉筆刷';b1.onclick=()=>{runCmd('brush.release',{});commit();draw();};
        const b2=document.createElement('button');b2.textContent='變成一般圖形';b2.title='刪掉原本的路徑，之後不能再改筆刷設定';b2.onclick=()=>{runCmd('brush.expand',{});commit();draw();};r2.append(b1,b2);pan.append(r2);}
      else{const p2=document.createElement('p');p2.className='hint';p2.textContent=p?'點上面的筆刷套到選取的路徑。':'先選一條路徑（鋼筆、鉛筆或形狀畫的線），再點筆刷。';pan.append(p2);}
      const mk=document.createElement('div');mk.style.cssText='display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid var(--line,#444);padding-top:8px';
      const m1=document.createElement('button');m1.id='abrDefArt';m1.textContent='選取的圖形→線條圖筆刷';const m2=document.createElement('button');m2.id='abrDefSc';m2.textContent='→散佈筆刷';const m3=document.createElement('button');m3.id='abrDefPt';m3.textContent='→圖樣筆刷';m3.title='選一個＝邊的花紋；選兩個（組）＝左邊的當邊、右邊的當轉角（方塊，花紋從左邊進、從下面出）';
      const def=kind=>async()=>{const nm=await rabyAsk('筆刷名稱','我的筆刷 '+(list().length+1));if(nm==null)return;try{runCmd('brush.define',{name:nm,kind});commit();draw();toast('已做成筆刷：選一條路徑再點它');}catch(e){toast(e.message);}};m1.onclick=def('art');m2.onclick=def('scatter');m3.onclick=def('pattern');mk.append(m1,m2,m3);pan.append(mk);
      const hint=document.createElement('p');hint.className='hint';hint.textContent='線條圖筆刷照路徑長度拉長，散佈筆刷沿路徑撒很多份，圖樣筆刷一格一格排成邊框。套好後路徑照樣能改，筆刷會跟著變；自己做的筆刷存在這份文件裡（右鍵刪除）。';pan.append(hint);
      const x=document.createElement('button');x.textContent='關閉';x.onclick=()=>pan.remove();pan.append(x);};
    draw();document.body.append(pan);pan._draw=draw;}
  window.aiBrushes.ui=ui;
  const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['沿路徑的筆刷（線條圖、散佈、圖樣）…','',()=>ui()]);
})();
/* v307 文字串接（像區域文字的「溢出接到下一個形狀」）：放在形狀裡的文字 o.ithr＝[形狀 id…]，第一個形狀排滿了接著排第二個、第三個（v272 的 layout 會照順序換形狀）。
   o._thr＝每個接下去的形狀從第幾行開始。選到文字時畫面畫藍色虛線，從上一個形狀右下角連到下一個形狀左上角（像串接線）。 */
var aiThread=(function(){
  const T=()=>selObjs().find(o=>o.type==='text');
  function closed(o){if(!o||o.type==='text'||o.type==='image'||o.isMask)return false;try{const p=flat(o);return!!(p&&p.length>2);}catch(e){return false;}}
  function link(a){a=a||{};const L=selObjs();let t=a.text!=null?byId(+a.text):L.find(o=>o.type==='text');let shs=Array.isArray(a.shapes)?a.shapes.map(i=>byId(+i)):null;
    if(!t)throw new Error('要選一段文字');
    if(t.ish==null){/* 還沒放進形狀：選的第一個形狀當主形狀，其他接下去 */const c=(shs||L.filter(o=>o!==t&&closed(o)).sort((x,y)=>S.objs.indexOf(x)-S.objs.indexOf(y)));if(c.length<2)throw new Error('文字還沒放進形狀：要選文字＋至少兩個形狀（第一個先排，排不下接到下一個）');
      aiInShape.put({text:t.id,shape:c[0].id});shs=c.slice(1);}
    if(!shs)shs=L.filter(o=>o!==t&&o.id!==t.ish&&closed(o));if(!shs.length)throw new Error('再選一個封閉形狀（Shift 點）當下一個形狀');
    for(const sh of shs){if(!sh||!closed(sh))throw new Error('接下去的要是封閉形狀（矩形、橢圓、多邊形、單一路徑）');if(sh.id===t.ish)throw new Error('這是文字本來的形狀');
      if(S.objs.some(x=>x!==t&&x.type==='text'&&(x.ish===sh.id||(x.ithr||[]).includes(sh.id))))throw new Error('這個形狀已經有別的文字在裡面');}
    const cur=aiInShape.chainOf(t).map(s=>s.id);t.ithr=cur.concat(shs.map(s=>s.id).filter(i=>!cur.includes(i)));
    /* 文字要在所有形狀上面才不會被蓋住 */const top=Math.max(S.objs.indexOf(byId(t.ish)),...t.ithr.map(i=>S.objs.indexOf(byId(i))));const ti=S.objs.indexOf(t);if(ti<top){S.objs.splice(ti,1);S.objs.splice(top,0,t);}
    S.sel=[t.id];S._lbl='文字串接';aiInShape.layout(t);return{text:t.id,chain:[t.ish,...t.ithr],hidden:t._ovf||0};}
  function unlink(a){a=a||{};const t=a.text!=null?byId(+a.text):T();if(!t||!(t.ithr||[]).length)throw new Error('這段文字沒有串接');
    if(a.shape!=null){const k=t.ithr.indexOf(+a.shape);if(k<0)throw new Error('這個形狀沒有串在這段文字上');t.ithr=t.ithr.slice(0,k);/* 後面的也一起斷開，跟原本軟體一樣 */}else t.ithr=[];if(!t.ithr.length)delete t.ithr;S._lbl='拿掉文字串接';return{text:t.id,chain:t.ithr||[]};}
  function info(t){const L=aiInShape.layout(t)||[],br=[0,...(t._thr||[]),L.length];const ids=[t.ish,...aiInShape.chainOf(t).map(s=>s.id)];return{chain:ids,lines:ids.map((id,i)=>Math.max(0,(br[i+1]??L.length)-(br[i]??L.length))),hidden:t._ovf||0};}
  reg('text.thread','文字串接：形狀裡的字排不下時接到下一個形狀','text、shapes（形狀 id 陣列，照順序；不給＝選取的形狀）',a=>link(a));
  reg('text.unthread','拿掉文字串接','text、shape（從這個形狀開始斷開，不給＝全部）',a=>unlink(a));
  reg('text.threadInfo','串接的文字：每個形狀排了幾行、還有幾個字放不下','text',a=>{const t=a&&a.text!=null?byId(+a.text):T();if(!t||t.ish==null)throw new Error('這段文字沒有放在形狀裡');return{nocommit:true,result:info(t)};});
  const m=MENUS.find(m=>m[0]==='文字');if(m)m[1].push(['文字串接（排不下接到下一個形狀）','',()=>{try{link({});commit();}catch(e){toast(e.message);}}],['拿掉文字串接','',()=>{try{unlink({});commit();}catch(e){toast(e.message);}}]);
  const _ov=drawOverlay;drawOverlay=function(){const r=_ov.apply(this,arguments);try{const L=selObjs();if(L.length!==1||L[0].type!=='text'||L[0].ish==null)return r;const t=L[0],ch=[byId(t.ish),...aiInShape.chainOf(t)].filter(Boolean);
      for(let i=0;i+1<ch.length;i++){const a=aabb([ch[i]]),b=aabb([ch[i+1]]);overlay.append(sv('line',{x1:a.x+a.w,y1:a.y+a.h,x2:b.x,y2:b.y,stroke:'#31a8ff','stroke-width':1.5,'stroke-dasharray':'5 4','vector-effect':'non-scaling-stroke','pointer-events':'none'}));
        [[a.x+a.w,a.y+a.h],[b.x,b.y]].forEach(([x,y])=>overlay.append(sv('rect',{x:x-5/S.zoom,y:y-5/S.zoom,width:10/S.zoom,height:10/S.zoom,fill:'#fff',stroke:'#31a8ff','stroke-width':1.5,'vector-effect':'non-scaling-stroke','pointer-events':'none'})));}
      if(t._ovf){const z=aabb([ch[ch.length-1]]),s=10/S.zoom;overlay.append(sv('rect',{x:z.x+z.w-s/2,y:z.y+z.h-s/2,width:s,height:s,fill:'#ff4d4d','pointer-events':'none'}));}}catch(e){}return r;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const P=$('#props');if(!P||P.querySelector('.thrBox'))return;const L=selObjs();const t=L.find(o=>o.type==='text');if(!t||t.ish==null)return;if(L.length>1&&!L.every(o=>o===t||closed(o)))return;let box=P.querySelector('.ishBox');
    if(!box){box=document.createElement('div');box.className='ishBox';box.style.cssText='margin:6px 0;padding:6px 0;border-top:1px solid var(--line,#333)';const h=document.createElement('div');h.textContent='文字串接';h.style.cssText='font-weight:600;font-size:12px';box.append(h);P.prepend(box);}
    const d=document.createElement('div');d.className='thrBox';d.style.cssText='margin-top:6px;font-size:12px';const n=info(t);
    const tx=document.createElement('div');tx.style.opacity='.8';tx.textContent=n.chain.length>1?`串接了 ${n.chain.length} 個形狀：`+n.lines.map((k,i)=>`第 ${i+1} 個 ${k} 行`).join('、'):'排不下的字可以接到另一個形狀：按住 Shift 再點一個形狀一起選，按下面的按鈕。';d.append(tx);
    const b=uiBtn('接到選取的形狀',()=>{try{link({});commit();}catch(e){toast(e.message);}});b.id='thrAdd';d.append(uiRow('',b));
    if(n.chain.length>1){const u=uiBtn('拿掉串接',()=>{try{unlink({});commit();}catch(e){toast(e.message);}});u.id='thrDel';d.append(uiRow('',u));}box.append(d);}catch(e){}};
  return{link,unlink,info};
})();

/* ===== v313 外框對齊（線在裡面／中間／外面） ===== */
(function(){
  const ok=o=>o&&o.stroke&&o.stroke.on&&(o.stroke.al==='in'||o.stroke.al==='out')&&(o.type==='rect'||o.type==='ellipse'||(o.type==='path'&&o.subs.length&&o.subs.every(q=>q.closed)))&&!hasWp(o)&&!o.isMask;
  const R2=v=>Math.round(v*100)/100;
  const _spec=spec;
  spec=function(o){const r=_spec(o);if(!ok(o))return r;const a=r.a,w=o.stroke.w,d=o.stroke.al==='in'?w/2:-w/2;
    if(o.type==='rect'){const W=Math.max(.01,o.w-2*d),H=Math.max(.01,o.h-2*d),r0=clamp(o.r||0,0,Math.min(o.w,o.h)/2);a.x=R2(o.x+d);a.y=R2(o.y+d);a.width=R2(W);a.height=R2(H);a.rx=R2(r0>0?clamp(r0-d,0,Math.min(W,H)/2):0);}
    else if(o.type==='ellipse'){a.rx=R2(Math.max(.01,o.rx-d));a.ry=R2(Math.max(.01,o.ry-d));}
    else{a['stroke-width']=R2(w*2);
      if(o.stroke.al==='in')a['clip-path']=`url(#sa${o.id})`;
      else if(a.fill==='none'||o.fill.t==='none')a.mask=`url(#sa${o.id})`;
      else a['paint-order']='stroke';}
    return r;};
  const _gd=gradDefs;
  gradDefs=function(){let g=_gd();for(const o of S.objs){if(!ok(o)||o.type!=='path')continue;const d=pathD(o),fr=o.subs.length>1?(o.rule||'evenodd'):'nonzero';
      if(o.stroke.al==='in')g+=`<clipPath id="sa${o.id}" clipPathUnits="userSpaceOnUse"><path d="${d}" clip-rule="${fr}"/></clipPath>`;
      else if(o.fill.t==='none')g+=`<mask id="sa${o.id}" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000"><rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff"/><path d="${d}" fill="#000" fill-rule="${fr}"/></mask>`;}
    return g;};
  function set(ids,al){const list=(ids&&ids.length?ids.map(byId):S.sel.map(byId)).filter(o=>o&&o.stroke&&o.type!=='text'&&o.type!=='image');if(!list.length)throw new Error('先選有外框線的形狀或路徑');
    const A={center:'c',c:'c',middle:'c',中間:'c',inside:'in',in:'in',裡面:'in',outside:'out',out:'out',外面:'out'}[al];if(!A)throw new Error('對齊要 inside／center／outside');
    let n=0;for(const o of list){if(A==='c')delete o.stroke.al;else o.stroke.al=A;n++;}S._lbl='外框對齊';commit();return{changed:n,align:A};}
  window.aiStrokeAlign={set,ok};
  reg('stroke.align','外框對齊（線在裡面／中間／外面）','align, objects',a=>set(a&&a.objects,(a&&a.align)||'center'));
})();
/* v319 穿插（上下交錯，像 Illustrator 的「交織」做法自己寫）：兩個物件重疊的地方點一下，把下面那個在「這一塊」換到上面（像鏈條、環環相扣的 Logo）。
   做法：在點的附近用高解析把每個物件「畫到的地方」（填色＋線）畫成遮罩，取上下兩個重疊、而且連到點的那一塊，稍微外擴，描成路徑當剪裁遮色片，
   把下面那個複製一份剪在這一塊裡、放在上面那個的正上方（群組，名字「穿插 N」，成員 o.wv＝原本下面那個的 id）。再點同一個地方＝拿掉（恢復）。
   不是即時連動：之後移動原本的物件，穿插那一塊不會跟著（要拿掉重做）。 */
(function(){
  const able=o=>o&&['rect','ellipse','path'].includes(o.type)&&V(o)&&!o.isMask&&!o.clipBy&&!o.lp&&!o.x3of;
  function paintMask(ob,x,X0,Y0,k,w,h){x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,w,h);x.setTransform(k,0,0,k,-X0*k,-Y0*k);
    const p0=ob.type==='path'?ob:toPath(clone(ob));let d;try{d=pathD(p0);}catch(e){return null;}if(!d)return null;x.save();
    if(ob.rot&&ob.type!=='path'){const b=boxOf(ob);x.translate(b.cx,b.cy);x.rotate(ob.rot*Math.PI/180);x.translate(-b.cx,-b.cy);}
    const P=new Path2D(d);x.fillStyle=x.strokeStyle='#000';if(ob.fill&&ob.fill.t!=='none'&&!(ob.fill.t==='solid'&&ob.fill.c==='none'))x.fill(P,ob.rule==='nonzero'?'nonzero':'evenodd');
    if(ob.stroke&&ob.stroke.on&&+ob.stroke.w>0){x.lineWidth=+ob.stroke.w*(ob.stroke.al?2:1);x.lineJoin=ob.stroke.join||'miter';x.lineCap=ob.stroke.cap||'butt';x.stroke(P);}x.restore();
    const im=x.getImageData(0,0,w,h).data,m=new Uint8Array(w*h);for(let i=0;i<w*h;i++)m[i]=im[i*4+3]>110?1:0;return m;}
  const inB=(o,p,e)=>{const b=aabb([o]);e=e||0;return p.x>=b.x-e&&p.y>=b.y-e&&p.x<=b.x+b.w+e&&p.y<=b.y+b.h+e;};
  function findWeave(px,py){const p={x:px,y:py};for(const o of [...S.objs].reverse()){if(!o.wv||!o.clipBy)continue;const m=S.objs.find(q=>q.id===o.clipBy);if(!m||!inB(m,p))continue;
      let d;try{d=pathD(m);}catch(e){continue;}const c=document.createElement('canvas').getContext('2d');if(c.isPointInPath(new Path2D(d),px,py))return{copy:o,mask:m};}return null;}
  function weave(px,py,o={}){o=o||{};const hit=findWeave(px,py);if(hit&&o.toggle!==false){S.objs=S.objs.filter(q=>q!==hit.copy&&q!==hit.mask);S.sel=[];return{removed:true};}
    const p={x:px,y:py},cand=S.objs.filter(q=>able(q)&&inB(q,p,(q.stroke&&q.stroke.on?q.stroke.w:0)+2));if(cand.length<2)throw new Error('這裡沒有兩個重疊的物件（要點在兩個形狀或線交叉的地方）');
    const bb=aabb(cand.slice(-6)),pad=8,X0=bb.x-pad-20,Y0=bb.y-pad-20,BW=bb.w+2*pad+40,BH=bb.h+2*pad+40;
    let k=Math.min(6,Math.max(1,1600/Math.max(BW,BH)));if(BW*BH*k*k>9e6)k=Math.sqrt(9e6/(BW*BH));const w=Math.ceil(BW*k),h=Math.ceil(BH*k);
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});
    const sx=Math.floor((px-X0)*k),sy=Math.floor((py-Y0)*k);const covers=[];
    for(const ob of [...cand].reverse()){const m=paintMask(ob,x,X0,Y0,k,w,h);if(!m)continue;let on=0;for(let dy=-2;dy<=2&&!on;dy++)for(let dx=-2;dx<=2;dx++){const X=sx+dx,Y=sy+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&m[Y*w+X]){on=1;break;}}if(on)covers.push({ob,m});if(covers.length===2)break;}
    if(covers.length<2)throw new Error('這裡只碰到一個物件：請點在兩個物件重疊的地方');
    const[top,bot]=covers,and=new Uint8Array(w*h);for(let i=0;i<w*h;i++)and[i]=top.m[i]&bot.m[i];
    // 從點的地方（附近找一個重疊點）往外長，只留連到點的那一塊
    let s0=-1;for(let r=0;r<=4&&s0<0;r++)for(let dy=-r;dy<=r&&s0<0;dy++)for(let dx=-r;dx<=r;dx++){const X=sx+dx,Y=sy+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&and[Y*w+X]){s0=Y*w+X;break;}}
    if(s0<0)throw new Error('這裡沒有兩個物件真的重疊的地方');
    const reg=new Uint8Array(w*h),st=new Int32Array(w*h);let sp=0;st[sp++]=s0;reg[s0]=1;while(sp){const q=st[--sp],X=q%w;for(const n of[X>0?q-1:-1,X<w-1?q+1:-1,q-w,q+w])if(n>=0&&n<w*h&&!reg[n]&&and[n]){reg[n]=1;st[sp++]=n;}}
    // 外擴（蓋住反鋸齒的接縫），但不超過下面那個物件畫到的地方以外太多
    const grow=Math.max(2,Math.round(1.2*k));let fr=[];for(let q=0;q<w*h;q++)if(reg[q])fr.push(q);
    for(let s=0;s<grow;s++){const nx=[];for(const q of fr){const X=q%w;for(const n of[X>0?q-1:-1,X<w-1?q+1:-1,q-w,q+w])if(n>=0&&n<w*h&&!reg[n]){reg[n]=1;nx.push(n);}}fr=nx;}
    const loops=traceMask(reg,w,h,4);if(!loops.length)throw new Error('重疊的地方太小了');
    const mask=newObj('path',{subs:loops.map(lp=>({closed:true,nodes:fitNodes(simplifyClosed(lp,.3),Math.max(.5,.15*k),50)})).filter(s=>s.nodes.length>2)});
    mapSubs(mask,mask,(a,b)=>[X0+a/k,Y0+b/k]);mask.fill={t:'solid',c:'#000000',c2:'#ffffff',a:0};mask.stroke={...mask.stroke,on:false};
    const cp=clone(bot.ob);cp.id=uid++;cp.name=(bot.ob.name||'物件')+'（穿插）';cp.wv=bot.ob.id;delete cp.g;delete cp.ts;delete cp.ish;
    const g=uid++,n=S.objs.filter(q=>q.wv).length+1;mask.isMask=true;mask.name='穿插 '+n;cp.clipBy=mask.id;cp.g=g;mask.g=g;cp.L=mask.L=top.ob.L;
    const at=S.objs.indexOf(top.ob)+1;S.objs.splice(at,0,cp,mask);if(typeof fixClips==='function'){}S.sel=[cp.id];return{added:true,over:bot.ob.id,under:top.ob.id,mask:mask.id,copy:cp.id};}
  window.aiWeave={weave,find:findWeave};
  reg('object.weave','穿插（上下交錯）：在兩個物件重疊的地方，把下面那個換到上面（再點一次同一個地方＝恢復）','x, y（畫布座標，點在重疊的地方）, toggle（預設 true：已經穿插過就拿掉）',a=>{a=a||{};if(a.x==null||a.y==null)throw new Error('要給 x, y');const r=weave(+a.x,+a.y,a);S._lbl=r.removed?'取消穿插':'穿插';return r;});
  reg('object.weaveClear','拿掉所有穿插','',()=>{const n=S.objs.filter(o=>o.wv).length;const ids=new Set(S.objs.filter(o=>o.wv).map(o=>o.clipBy));S.objs=S.objs.filter(o=>!o.wv&&!ids.has(o.id));S._lbl='拿掉穿插';return{removed:n};});
  // 模式：選單打開後在畫面上點（Esc 結束）
  let on=false,bar=null;function mode(v){on=v;if(v){if(!bar){bar=el('div','wvBar');bar.style.cssText='position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:45;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r2,10px);padding:6px 10px;font-size:12px;display:flex;gap:10px;align-items:center;box-shadow:var(--sh2,0 4px 14px #0006)';
        bar.innerHTML='<span>穿插：點兩個物件重疊的地方，下面那個就會換到上面；再點一次＝恢復</span><button>完成（Esc）</button>';bar.querySelector('button').onclick=()=>mode(false);document.body.append(bar);}bar.style.display='flex';svg.style.cursor='crosshair';}
    else{if(bar)bar.style.display='none';svg.style.cursor='';}}
  svg.addEventListener('pointerdown',e=>{if(!on||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);
    try{const r=weave(p.x,p.y);S._lbl=r.removed?'取消穿插':'穿插';commit();toast(r.removed?'已恢復原本的上下':'已穿插：這一塊換成下面那個在上面');}catch(er){toast(er.message);}},true);
  addEventListener('keydown',e=>{if(on&&e.key==='Escape'){mode(false);e.stopImmediatePropagation();}},true);
  const _st=setTool;setTool=function(){if(on)mode(false);return _st.apply(this,arguments);};
  window.aiWeave.mode=mode;
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(null,['穿插（點重疊的地方換上下，像鏈條）…','',()=>mode(true)],['拿掉所有穿插','',()=>{const r=CMDS['object.weaveClear'].run({});commit();toast('拿掉 '+r.removed+' 個穿插');}]);
})();
/* v325 畫板整理（像向量軟體的「重新排列所有畫板」「符合圖稿邊界」「轉換為畫板」「複製畫板」，做法自己寫）：
   rearrange：照目前順序（第一個畫板固定在原位），一列 cols 個由左往右排，間距 gap，下一列從上一列最高的下面開始；by:'col' 時改成由上往下排。上面的東西一起移。
   fit：畫板改成剛好包住「在它上面的東西」（或選取的物件）＋pad；第一個畫板要往左上變大時，其他東西反方向移（跟拖第一個畫板的左上角一樣）。
   fromRect：選取的矩形變成畫板（矩形刪掉，用它的位置大小，畫板名稱＝矩形名稱）。dup：複製目前畫板（連上面的東西）放到最右邊。 */
(function(){
  const inside=(bd,o)=>{const b=aabb([o]);return b.x>=bd.x-.5&&b.y>=bd.y-.5&&b.x+b.w<=bd.x+bd.w+.5&&b.y+b.h<=bd.y+bd.h+.5;};
  const center=(bd,o)=>{const b=aabb([o]),cx=b.x+b.w/2,cy=b.y+b.h/2;return cx>=bd.x&&cx<=bd.x+bd.w&&cy>=bd.y&&cy<=bd.y+bd.h;};
  /* 每個物件只屬於一個畫板：完全在裡面的優先，其次中心點在裡面的 */
  function owners(){const all=boardsAll(),m=new Map();for(const o of S.objs){let b=all.find(bd=>inside(bd,o))||all.find(bd=>center(bd,o));if(b)m.set(o.id,b.id);}return m;}
  function rearrange(o){o=o||{};const all=boardsAll();if(all.length<2)throw new Error('只有一個畫板，不用排');const cols=Math.max(1,Math.min(50,Math.round(+o.cols||Math.ceil(Math.sqrt(all.length))))),gap=Math.max(0,Math.min(5000,o.gap!=null?+o.gap:80)),byCol=o.by==='col',withArt=o.withArt!==false;
    const own=withArt?owners():new Map(),pos=new Map();let cx=0,cy=0,lineMax=0,n=0;
    for(const b of all){if(n&&n%cols===0){if(byCol){cy=0;cx+=lineMax+gap;}else{cx=0;cy+=lineMax+gap;}lineMax=0;}pos.set(b.id,{x:cx,y:cy});if(byCol){cy+=b.h+gap;lineMax=Math.max(lineMax,b.w);}else{cx+=b.w+gap;lineMax=Math.max(lineMax,b.h);}n++;}
    let moved=0;for(const b of all){if(b.id===0)continue;const p=pos.get(b.id),dx=Math.round(p.x-b.x),dy=Math.round(p.y-b.y);if(!dx&&!dy)continue;moved++;
      S.doc.boards=S.doc.boards.map(q=>q.id===b.id?{...q,x:q.x+dx,y:q.y+dy}:q);for(const ob of S.objs)if(own.get(ob.id)===b.id)translate(ob,clone(ob),dx,dy);}
    return{boards:all.length,moved,cols};}
  function fit(o){o=o||{};const id=o.board!=null?+o.board:curBoard().id,bd=boardsAll().find(b=>b.id===id);if(!bd)throw new Error('找不到畫板');const pad=Math.max(0,+o.pad||0);
    let list;if(o.selection){list=selObjs();if(!list.length)throw new Error('先選取物件');}else{const own=owners();list=S.objs.filter(ob=>own.get(ob.id)===id&&(typeof V!=='function'||V(ob)));if(!list.length)throw new Error('這個畫板上沒有東西');}
    const b=aabb(list),x=Math.floor(b.x-pad),y=Math.floor(b.y-pad),w=Math.max(16,Math.ceil(b.x+b.w+pad)-x),h=Math.max(16,Math.ceil(b.y+b.h+pad)-y);
    if(id===0){moveBoard(0,x,y,false);S.doc.w=w;S.doc.h=h;}else S.doc.boards=S.doc.boards.map(q=>q.id===id?{...q,x,y,w,h}:q);return{board:id,w,h};}
  function fromRect(o){o=o||{};const list=(o.objects?S.objs.filter(x=>o.objects.includes(x.id)):selObjs()).filter(x=>x.type==='rect');if(!list.length)throw new Error('先選取矩形（可以選好幾個）');const made=[];
    for(const r of list){const b=aabb([r]);const nb=addBoard({name:r.name||undefined,x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.w),h:Math.round(b.h)});made.push(nb.id);}
    const ids=new Set(list.map(x=>x.id));S.objs=S.objs.filter(x=>!ids.has(x.id));S.sel=S.sel.filter(i=>!ids.has(i));return{boards:made};}
  function dup(o){o=o||{};const id=o.board!=null?+o.board:curBoard().id,bd=boardsAll().find(b=>b.id===id);if(!bd)throw new Error('找不到畫板');const own=owners(),src=S.objs.filter(ob=>own.get(ob.id)===id);
    const nb=addBoard({name:(bd.name+' 複本').slice(0,30),w:bd.w,h:bd.h,y:bd.y});const dx=nb.x-bd.x,dy=nb.y-bd.y;if(bd.ppi||(id===0&&S.doc.ppi))S.doc.boards=S.doc.boards.map(q=>q.id===nb.id?{...q,ppi:id===0?S.doc.ppi:bd.ppi}:q);
    const ns=[];for(const ob of src){const n=clone(ob);n.id=uid++;translate(n,clone(n),dx,dy);S.objs.push(n);ns.push(n);}if(ns.length){if(typeof fixClips==='function')fixClips(src,ns);if(typeof regroup==='function')regroup(ns);}S.curB=nb.id;return{board:nb.id,objects:ns.length,ids:ns.map(o=>o.id)};}
  window.aiBoardDup=dup;
  const wrap=(f,lbl)=>a=>{const r=f(a||{});S._lbl=lbl;commit();render();drawBoards();if(typeof fit0==='function')fit0();return r;};
  reg('artboard.rearrange','重新排列所有畫板（排成格子，上面的東西一起移）','cols（一列幾個）, gap（間距）, by（row／col）, withArt（false＝東西不動）',wrap(rearrange,'重新排列畫板'));
  reg('artboard.fitArt','畫板改成剛好包住上面的東西（或選取的物件）','board, selection（true＝照選取的物件）, pad（留白）',wrap(fit,'畫板符合圖稿'));
  reg('artboard.fromRect','把選取的矩形變成畫板','objects（矩形 id 陣列，不給＝選取的）',wrap(fromRect,'矩形變成畫板'));
  reg('artboard.duplicate','複製畫板（連上面的東西），放在最右邊','board',wrap(dup,'複製畫板'));
  window.aiBoards={rearrange,fit,fromRect,dup,owners};
  async function ui(){const all=boardsAll(),def=Math.ceil(Math.sqrt(all.length));const v=await rabyAsk('重新排列畫板：一列幾個, 間距（例如 3, 80）',def+', 80');if(v==null)return;const[c,g]=String(v).split(/[,，\s]+/).map(Number);
    try{const r=wrap(rearrange,'重新排列畫板')({cols:c||def,gap:isFinite(g)?g:80});toast('已排好 '+r.boards+' 個畫板');}catch(e){toast(e.message);}}
  const run=(f,lbl)=>()=>{try{wrap(f,lbl)({});}catch(e){toast(e.message);}};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const P=$('#props');if(!P||selObjs().length)return;const btns=[...P.querySelectorAll('.btns')].find(d=>d.textContent.includes('新增畫板'));if(!btns)return;
    const row=el('div','btns abBtns');const b1=uiBtn('畫板符合圖稿',run(fit,'畫板符合圖稿'),'目前畫板改成剛好包住上面的東西');b1.id='bBdFit';const b2=uiBtn('複製畫板',run(dup,'複製畫板'),'連上面的東西一起複製一份');b2.id='bBdDup';
    const b3=uiBtn('重新排列所有畫板…',ui,'排成格子，上面的東西一起移');b3.id='bBdArr';row.append(b1,b2,b3);btns.after(row);};
  const m=MENUS.find(x=>x[0]==='物件');if(m)m[1].push(null,['畫板：符合圖稿邊界','',run(fit,'畫板符合圖稿')],['畫板：符合選取的物件','',()=>{try{wrap(fit,'畫板符合選取')({selection:true});}catch(e){toast(e.message);}}],['畫板：選取的矩形變成畫板','',run(fromRect,'矩形變成畫板')],['畫板：複製目前畫板','',run(dup,'複製畫板')],['畫板：重新排列所有畫板…','',ui]);
})();
/* v331 美工刀（像向量軟體的美工刀：隨手畫一刀，把碰到的封閉形狀切成好幾塊，按住 Alt＝畫直的）：
   做法跟橡皮擦一樣，把這一刀變成非常細的膠囊形狀 `capsules()`，用 rabyBool 從每個形狀減掉，再分成一塊一塊（洞照留），
   每塊照原本的填色、外框變成獨立的物件，放在原本的位置（群組照留）。沒有真的切成兩塊以上的形狀不動（刀沒切穿）。 */
(function(){
  function cut(pts,targets){const p=pts.length>2?simplify(strokePts(pts,Math.max(.5,1/S.zoom)),.4):pts.slice();if(p.length<2)return{n:0,pieces:0,skip:0};
    const cb=bboxPts(p);let n=0,pieces=0,skip=0;const made=[];
    targets=targets||S.objs.filter(o=>V(o)&&!Lk(o)&&!o.isMask&&!o._tmp);
    for(const o0 of [...targets]){if(!['path','rect','ellipse'].includes(o0.type))continue;const b=aabb([o0]);if(!b||!bbHit({x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h},cb))continue;
      const o=toPath(o0.type==='path'?o0:clone(o0));if(o.subs.some(s=>!s.closed)){skip++;continue;}const P=boolShape(o0);if(!P)continue;
      /* 刀子＝非常細的一條（看不出縫），切完分成一塊一塊 */const A=rabyBool.make([P,{subs:capsules(p,Math.max(b.w,b.h,cb.x1-cb.x0,cb.y1-cb.y0)*3e-5).map(q=>({nodes:q.map(z=>N(z.x,z.y))})),rule:'nonzero'}]),gs=rabyBool.islands(A.run(q=>q[0]&&!q[1]));if(gs.length<2)continue;
      const i=S.objs.indexOf(o0),objs=gs.map(I=>{const q=loopsToObj(o0,I);if(o0.g!=null)q.g=o0.g;if(o0.L!=null)q.L=o0.L;q.name=(o0.name||'形狀').replace(/( 切塊)? \d+$/,'')+' 切塊 '+q.id;return q;});
      S.objs.splice(i,1,...objs);made.push(...objs.map(q=>q.id));n++;pieces+=objs.length;}
    S.sel=made.length?made:S.sel.filter(id=>byId(id));return{n,pieces,skip,ids:made};}
  reg('path.knife','美工刀：沿著一刀把封閉形狀切成好幾塊','points（[[x,y],…] 畫布座標，至少 2 點，2 點＝直線）, objects（只切這些，不給＝碰到的都切）',a=>{
    if(!Array.isArray(a.points)||a.points.length<2)throw new Error('points 至少要 2 點');const pts=a.points.map(p=>({x:+p[0],y:+p[1]}));
    const tg=a.objects?a.objects.map(byId).filter(Boolean):null;const r=cut(pts,tg);if(!r.n)throw new Error('這一刀沒有把任何形狀切開（要整個切穿封閉形狀）');S._lbl='美工刀';return{cut:r.n,pieces:r.pieces,skipped:r.skip,ids:r.ids};});
  /* 工具按鈕 */
  const ic='<path d="M3 17L14 6l3 3L6 17z"/><path d="M14 6l2-3 3 3-2 3"/>';
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="scissors"]');
  if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>美工刀</span>';
    b.dataset.t='knife';b.title='美工刀：隨手劃過形狀，切成好幾塊（按住 Alt＝直的一刀）';b.setAttribute('aria-label',b.title);b.onclick=()=>setTool('knife');after?after.after(b):tb.append(b);}
  Object.assign(LABEL,{knife:'美工刀'});Object.assign(HINTS,{knife:'隨手劃過封閉形狀＝切開；按住 Alt＝直線；有選取時只切選取的'});
  let D=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='knife'||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const p=toDoc(e);
    const t=newObj('path',{subs:[{closed:false,nodes:[N(p.x,p.y),N(p.x,p.y)]}]});t.name='美工刀暫時';t.fill.t='none';t.stroke.on=true;t.stroke.c='#ff3b6b';t.stroke.w=Math.max(1,1.5/S.zoom);t._tmp=1;S.objs.push(t);D={pts:[p],tmp:t,alt:e.altKey};render();},true);
  svg.addEventListener('pointermove',e=>{if(!D)return;e.stopImmediatePropagation();const p=toDoc(e);D.alt=e.altKey;
    if(D.alt){D.pts=[D.pts[0],p];D.tmp.subs[0].nodes=[N(D.pts[0].x,D.pts[0].y),N(p.x,p.y)];}else{const q=D.pts[D.pts.length-1];if(Math.hypot(p.x-q.x,p.y-q.y)*S.zoom<1.5)return;D.pts.push(p);D.tmp.subs[0].nodes.push(N(p.x,p.y));}render([D.tmp]);},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;S.objs=S.objs.filter(o=>o!==d.tmp);
    const tg=S.sel.length?selObjs().filter(o=>!o._tmp):null;const r=cut(d.pts,tg&&tg.length?tg:null);
    if(r.n){S._lbl='美工刀';commit();toast('切成 '+r.pieces+' 塊');}else{render();if(d.pts.length>1)toast(r.skip?'開放路徑、複合路徑以外的形狀才切得開':'要整個劃過封閉形狀才切得開');}},true);
  window.aiKnife={cut};
})();
/* v337 尺寸標註工具（像向量軟體 2024 起的「尺寸工具」，給包裝、名片、印刷稿標尺寸，做法自己寫）：
   工具 `dim`（Shift+D，左邊工具列線段後面）：從一點拖到另一點＝畫一條尺寸線（兩端延伸線＋箭頭或短斜線＋中間的數字）；起點、終點靠近物件的錨點、四角、中心（8 螢幕像素）會吸過去，Shift＝水平／垂直／45°。
   數字照印刷解析度（`docPpi()`／目前畫板 ppi）換成 mm／cm／in／pt／px，跟著線的方向轉（不會倒過來）。做出來是群組（成員 `o.dim={p0,p1,off,u,dec,st,c,fs}`），改設定（指令 dim.set 或上方小條）會在同一個位置重畫。
   「幫選取的物件標寬高」＝外框上面一條寬、右邊一條高。 */
(function(){
  const UN={mm:'mm',cm:'cm',in:'in',pt:'pt',px:'px'};
  const P=Object.assign({u:'mm',dec:1,st:'arrow',c:'#e5007f',fs:0,off:0,ext:true},(()=>{try{return JSON.parse(localStorage.getItem('raby_ai_dim')||'{}');}catch(e){return{};}})());
  const save=()=>{try{localStorage.setItem('raby_ai_dim',JSON.stringify(P));}catch(e){}};
  const ppi=()=>{try{return boardPpi(curBoard());}catch(e){return docPpi();}};
  function fmt(px,u,dec){const k=ppi(),v=u==='px'?px:u==='pt'?px*72/k:u==='in'?px/k:u==='cm'?px/k*2.54:px/k*25.4;return(+v.toFixed(dec)).toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+' '+UN[u];}
  function build(p0,p1,o){o=Object.assign({},P,o||{});const dx=p1.x-p0.x,dy=p1.y-p0.y,L=Math.hypot(dx,dy);if(L<1)throw new Error('兩點太近了');
    const ux=dx/L,uy=dy/L;let nx=uy,ny=-ux;/* 法線朝上（或朝左） */if(ny>0||(Math.abs(ny)<1e-9&&nx>0)){nx=-nx;ny=-ny;}
    const base=Math.max(S.doc.w,S.doc.h),fs=o.fs>0?+o.fs:Math.max(10,Math.round(Math.min(base/50,L/5))),sw=Math.max(.6,fs/14),off=+o.off||0,ah=fs*.55,c=o.c;
    const A={x:p0.x+nx*off,y:p0.y+ny*off},B={x:p1.x+nx*off,y:p1.y+ny*off},g=uid++,out=[];
    const line=(subs,name,fill)=>{const q=newObj('path',{subs});q.fill={t:fill?'solid':'none',c,c2:'#ffffff',a:0};q.stroke={on:!fill,c,w:sw,dash:'',cap:'butt',join:'miter'};q.name=name+' '+q.id;q.g=g;return q;};
    const subs=[{closed:false,nodes:[N(A.x,A.y),N(B.x,B.y)]}];
    if(o.ext&&Math.abs(off)>.5){const e=Math.sign(off)*fs*.35;subs.push({closed:false,nodes:[N(p0.x+nx*fs*.15*Math.sign(off),p0.y+ny*fs*.15*Math.sign(off)),N(A.x+nx*e,A.y+ny*e)]},{closed:false,nodes:[N(p1.x+nx*fs*.15*Math.sign(off),p1.y+ny*fs*.15*Math.sign(off)),N(B.x+nx*e,B.y+ny*e)]});}
    if(o.st==='tick'){const t=fs*.4,tx=(ux+nx)*.7071,ty=(uy+ny)*.7071;for(const Q of[A,B])subs.push({closed:false,nodes:[N(Q.x-tx*t,Q.y-ty*t),N(Q.x+tx*t,Q.y+ty*t)]});}
    out.push(line(subs,'尺寸線',false));
    if(o.st==='arrow'){const hw=ah*.38,tri=(Q,s)=>({closed:true,nodes:[N(Q.x,Q.y),N(Q.x+s*ux*ah+nx*hw,Q.y+s*uy*ah+ny*hw),N(Q.x+s*ux*ah-nx*hw,Q.y+s*uy*ah-ny*hw)]});out.push(line([tri(A,1),tri(B,-1)],'尺寸箭頭',true));}
    let ang=Math.atan2(dy,dx)*180/Math.PI;if(ang>90)ang-=180;if(ang<=-90)ang+=180;
    const ts=off<0?-1:1,cx=(A.x+B.x)/2+nx*fs*.75*ts,cy=(A.y+B.y)/2+ny*fs*.75*ts,txt=o.label!=null&&o.label!==''?String(o.label):fmt(L,o.u,o.dec);
    const t=newObj('text',{x:cx,y:cy+fs*.35,text:txt,font:FONTS[0][1],size:fs,weight:'400',anchor:'middle'});t.fill={t:'solid',c,c2:'#ffffff',a:0};t.stroke.on=false;t.rot=Math.abs(ang)<.01?0:ang;t.name='尺寸 '+txt;t.g=g;out.push(t);
    const meta={p0:{...p0},p1:{...p1},off,u:o.u,dec:o.dec,st:o.st,c,fs:o.fs,ext:o.ext,label:o.label||'',len:L};out.forEach(q=>q.dim=meta);return{objs:out,text:txt,len:L};}
  function place(objs,at){if(at!=null&&at>=0)S.objs.splice(at,0,...objs);else S.objs.push(...objs);S.sel=objs.map(o=>o.id);return objs;}
  /* 吸附點：路徑錨點、外框四角＋中心、各邊中點 */
  function snapPts(){const out=[];for(const o of S.objs){if(!V(o)||o.dim||o.isMask)continue;if(o.type==='path')(o.subs||[]).forEach(s=>s.nodes.forEach(n=>out.push([n.x,n.y])));
      try{const b=boxOf(o),cs=corners(b);cs.forEach(p=>out.push(p));for(let i=0;i<4;i++){const a=cs[i],q=cs[(i+1)%4];out.push([(a[0]+q[0])/2,(a[1]+q[1])/2]);}out.push([b.cx,b.cy]);}catch(e){}}return out;}
  function snap(p,pts){const r=8/S.zoom;let best=null,bd=r;for(const q of pts){const d=Math.hypot(q[0]-p.x,q[1]-p.y);if(d<bd){bd=d;best=q;}}return best?{x:best[0],y:best[1],snapped:true}:p;}
  function measureSel(objs,o){objs=objs&&objs.length?objs:selObjs().filter(q=>!q.dim);if(!objs.length)throw new Error('先選要標尺寸的物件');const b=aabb(objs),gap=Math.max(S.doc.w,S.doc.h)/45,res=[];
    const w=build({x:b.x,y:b.y},{x:b.x+b.w,y:b.y},Object.assign({},o,{off:gap}));place(w.objs);res.push(w.text);
    const h=build({x:b.x+b.w,y:b.y+b.h},{x:b.x+b.w,y:b.y},Object.assign({},o,{off:-gap}));place(h.objs);res.push(h.text);S.sel=[...w.objs,...h.objs].map(q=>q.id);return{width:w.text,height:h.text};}
  function groupOf(o){return o.g?S.objs.filter(q=>q.g===o.g&&q.dim):[o];}
  function reset(objs,o){const done=new Set(),res=[];for(const q of objs){if(!q.dim||done.has(q.g||q.id))continue;done.add(q.g||q.id);const mem=groupOf(q),at=S.objs.indexOf(mem[0]),m=q.dim,nx=Object.assign({},m,o||{});
      S.objs=S.objs.filter(z=>!mem.includes(z));const r=build(m.p0,m.p1,nx);place(r.objs,Math.min(at,S.objs.length));res.push(r.text);}if(!res.length)throw new Error('選取的不是尺寸線');return res;}
  /* 工具按鈕 */
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="lineg"]')||tb.querySelector('button[data-t="line"]'));if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 6v6M17 6v6M3 9h14M3 9l2.2-1.5M3 9l2.2 1.5M17 9l-2.2-1.5M17 9l-2.2 1.5"/><path d="M7.5 15.5h5" stroke-width="1.2"/></svg>';
    b.dataset.t='dim';b.title='尺寸標註（Shift+D）';b.setAttribute('aria-label',b.title);b.append(el('i','kb','Shift+D'));b.onclick=()=>setTool('dim');after?after.after(b):tb.append(b);}
  Object.assign(LABEL,{dim:'尺寸標註'});Object.assign(HINTS,{dim:'從一點拖到另一點標尺寸（會吸到物件的角、錨點、中心）；Shift＝水平／垂直／45°；上方小條改單位、樣式、離物件多遠'});
  let bar=null;function showBar(){if(bar)bar.remove();bar=el('div','dimBar');bar.style.cssText='position:fixed;top:96px;left:50%;transform:translateX(-50%);z-index:30;display:flex;gap:8px;align-items:center;padding:6px 10px;border-radius:12px;background:var(--panel,#222);border:1px solid var(--line,#444);font-size:12px';
    const us=el('select');us.id='dimUnit';Object.keys(UN).forEach(k=>us.append(new Option(UN[k],k)));us.value=P.u;us.onchange=()=>{P.u=us.value;save();us.blur();applyBar();};
    const ds=el('select');ds.id='dimDec';[0,1,2].forEach(k=>ds.append(new Option('小數 '+k,k)));ds.value=P.dec;ds.onchange=()=>{P.dec=+ds.value;save();ds.blur();applyBar();};
    const ss=el('select');ss.id='dimStyle';[['arrow','箭頭'],['tick','斜線'],['none','只有線']].forEach(([v,t])=>ss.append(new Option(t,v)));ss.value=P.st;ss.onchange=()=>{P.st=ss.value;save();ss.blur();applyBar();};
    const cc=el('input');cc.type='color';cc.id='dimColor';cc.value=P.c;cc.onchange=()=>{P.c=cc.value;save();applyBar();};
    const mb=el('button');mb.id='dimMeasure';mb.textContent='幫選取的物件標寬高';mb.onclick=()=>{try{const r=measureSel(null,{});S._lbl='標寬高';commit();render();buildProps&&buildProps();toast('寬 '+r.width+'、高 '+r.height);}catch(e){toast(e.message);}};
    const of=el('input');of.type='number';of.id='dimOff';of.style.width='56px';of.value=P.off;of.title='尺寸線離量的那兩點多遠（像素，正＝往上／左）';of.onchange=()=>{P.off=+of.value||0;save();of.blur();applyBar0({off:P.off});};
    bar.append('單位',us,ds,ss,cc,'拉開',of,mb,el('span','hint','（'+ppi()+' ppi）'));document.body.append(bar);}
  function applyBar0(x){const d=selObjs().filter(q=>q.dim);if(!d.length)return;try{reset(d,x);S._lbl='改尺寸線';commit();render();}catch(e){}}
  function applyBar(){const d=selObjs().filter(q=>q.dim);if(!d.length)return;try{reset(d,{u:P.u,dec:P.dec,st:P.st,c:P.c});S._lbl='改尺寸線';commit();render();}catch(e){}}
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);if(t==='dim')showBar();else if(bar){bar.remove();bar=null;}};
  let D=null;
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='dim'||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);
    const pts=snapPts();D={pts,p0:snap(toDoc(e),pts),objs:[]};},true);
  const endPt=(e)=>{let p=snap(toDoc(e),D.pts);if(e.shiftKey){const dx=p.x-D.p0.x,dy=p.y-D.p0.y,a=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4,L=Math.hypot(dx,dy);p={x:D.p0.x+Math.cos(a)*L,y:D.p0.y+Math.sin(a)*L};}return p;};
  svg.addEventListener('pointermove',e=>{if(!D)return;e.stopImmediatePropagation();const ids=new Set(D.objs.map(o=>o.id));S.objs=S.objs.filter(o=>!ids.has(o.id));const p=endPt(e);if(Math.hypot(p.x-D.p0.x,p.y-D.p0.y)<2/S.zoom){D.objs=[];render();return;}
    D.p1=p;try{D.objs=place(build(D.p0,p,{}).objs);}catch(er){D.objs=[];}render();},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;if(!d.objs.length){render();return;}S._lbl='尺寸標註';commit();render();buildProps&&buildProps();},true);
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName))return;if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='D'||e.key==='d')&&!(ae&&ae.isContentEditable)){if(document.querySelector('#inlText')&&document.activeElement===document.querySelector('#inlText'))return;e.preventDefault();e.stopImmediatePropagation();setTool('dim');}},true);
  const om=MENUS.find(m=>m[0]==='物件');if(om)om[1].push(null,['尺寸標註工具（標尺寸給印刷、包裝）','Shift+D',()=>setTool('dim')],['幫選取的物件標寬高','',()=>{try{const r=measureSel(null,{});S._lbl='標寬高';commit();render();buildProps&&buildProps();toast('寬 '+r.width+'、高 '+r.height);}catch(er){toast(er.message);}}]);
  const ok=OKEYS;if(ok&&!ok.some(k=>k[1]==='尺寸線'))ok.unshift([o=>JSON.stringify(o.dim||null),'尺寸線']);
  reg('dim.add','畫一條尺寸線（兩點之間的距離）','from [x,y]、to [x,y]（畫布座標）, offset（往上／左拉開幾像素）, unit（mm cm in pt px）, decimals, style（arrow tick none）, color, size（字級）, label（自己打的字，空白＝自動）, snap（true＝吸到物件的點）',a=>{if(!a||!a.from||!a.to)throw new Error('要給 from 和 to');let p0={x:+a.from[0],y:+a.from[1]},p1={x:+a.to[0],y:+a.to[1]};
    if(a.snap){const pts=snapPts();p0=snap(p0,pts);p1=snap(p1,pts);}const o={};if(a.offset!=null)o.off=+a.offset;if(a.unit){if(!UN[a.unit])throw new Error('單位要是 mm、cm、in、pt、px');o.u=a.unit;}if(a.decimals!=null)o.dec=Math.max(0,Math.min(3,a.decimals|0));if(a.style)o.st=a.style;if(a.color)o.c=a.color;if(a.size)o.fs=+a.size;if(a.label!=null)o.label=a.label;
    const r=build(p0,p1,o);place(r.objs);S._lbl='尺寸標註';return{text:r.text,length:+r.len.toFixed(2),ids:r.objs.map(q=>q.id)};});
  reg('dim.measure','幫選取的物件標寬高（上面一條寬、右邊一條高）','objects（id 陣列，不給＝選取的）, unit, decimals, style, color',a=>{a=a||{};const objs=a.objects?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):null;const o={};if(a.unit)o.u=a.unit;if(a.decimals!=null)o.dec=a.decimals|0;if(a.style)o.st=a.style;if(a.color)o.c=a.color;const r=measureSel(objs,o);S._lbl='標寬高';return r;});
  reg('dim.set','改選取的尺寸線（單位、小數、樣式、顏色、拉開距離、字）','objects, unit, decimals, style, color, offset, size, label',a=>{a=a||{};const objs=a.objects?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):selObjs();const o={};if(a.unit){if(!UN[a.unit])throw new Error('單位要是 mm、cm、in、pt、px');o.u=a.unit;}if(a.decimals!=null)o.dec=a.decimals|0;if(a.style)o.st=a.style;if(a.color)o.c=a.color;if(a.offset!=null)o.off=+a.offset;if(a.size!=null)o.fs=+a.size;if(a.label!=null)o.label=a.label;
    const r=reset(objs,o);S._lbl='改尺寸線';return r;});
  reg('dim.list','列出所有尺寸線','',()=>{const seen=new Set(),out=[];S.objs.forEach(o=>{if(!o.dim||seen.has(o.g))return;seen.add(o.g);const t=S.objs.find(q=>q.g===o.g&&q.type==='text');out.push({text:t&&t.text,length:+o.dim.len.toFixed(2),unit:o.dim.u});});return{nocommit:true,result:out};});
  window.aiDim={build,measureSel,reset,fmt,snapPts};
})();
/* v343 全域編輯（像 Illustrator 的「全域編輯」）：選一個物件，找出畫面上形狀一樣的（同樣大小的矩形、橢圓、路徑、同樣的字），
   之後改這一個（顏色、外框、效果、改錨點、改大小）其他的一起改，各自的位置不動。
   S.ge={src,ids,snap:Map(id→上一步的樣子),app}；commit 包一層傳過去。 */
(function(){
  const r2=v=>Math.round(v*2)/2;
  const STY=['fill','stroke','opacity','blend','sh','fx','ap','font','weight','italic','ul','ls','lh','anchor','size','text','r'];
  function shapeKey(o){if(o.type==='rect')return'r|'+r2(o.w)+'|'+r2(o.h)+'|'+r2(o.r||0)+'|'+r2(o.rot||0);if(o.type==='ellipse')return'e|'+r2(o.rx)+'|'+r2(o.ry)+'|'+r2(o.rot||0);
    if(o.type==='text')return't|'+o.text+'|'+(o.font||'')+'|'+r2(o.size||0)+'|'+(o.vt?1:0);
    return null;}
  function pathKey(o){const f=o.subs[0].nodes[0];return'p|'+r2(o.rot||0)+'|'+o.subs.map(s=>(s.closed?'c':'o')+s.nodes.map(n=>[n.x-f.x,n.y-f.y,n.ix-f.x,n.iy-f.y,n.ox-f.x,n.oy-f.y].map(r2).join(',')).join(';')).join('/');}
  const key=o=>o.type==='path'?(o.subs&&o.subs[0]&&o.subs[0].nodes.length?pathKey(o):null):shapeKey(o);
  const appKey=o=>JSON.stringify([o.fill,o.stroke]);
  const ok=o=>o&&V(o)&&!Lk(o)&&!o.isMask&&!o.clipBy&&!o.sym&&!o.x3of&&!o.abrOf&&['rect','ellipse','path','text'].includes(o.type);
  function find(src,app){const k=key(src);if(!k)throw new Error('這種物件不能全域編輯（矩形、橢圓、路徑、文字才可以）');const ak=appKey(src);return S.objs.filter(o=>o.id===src.id||(ok(o)&&key(o)===k&&(!app||appKey(o)===ak))).map(o=>o.id);}
  function start(a){a=a||{};const src=a.object!=null?byId(+a.object):byId(S.sel[0]);if(!src)throw new Error('請先選一個物件');if(!ok(src))throw new Error('這個物件不能全域編輯（藏起來、鎖住、遮色片、符號、群組成員不行）');
    const ids=find(src,!!a.appearance);S.ge={src:src.id,ids,app:!!a.appearance,snap:new Map(ids.map(id=>[id,clone(byId(id))]))};S.sel=[src.id];render();buildProps();
    if(!a.quiet)toast(ids.length>1?'全域編輯：找到 '+ids.length+' 個一樣的（虛線框），改這一個其他會一起改。按 Esc 結束':'畫面上沒有跟它一樣的物件');return {count:ids.length,ids};}
  function stop(){if(!S.ge)return false;S.ge=null;render();buildProps();return true;}
  /* 把 a（改之前）→ b（改之後）的變化套到 o（舊的 o0） */
  function apply(a,b,o){let ch=false;for(const k of STY){if(JSON.stringify(a[k])!==JSON.stringify(b[k])){if(b[k]===undefined)delete o[k];else o[k]=JSON.parse(JSON.stringify(b[k]));ch=true;}}
    if(o.type==='rect'&&(a.w!==b.w||a.h!==b.h)){const cx=o.x+o.w/2,cy=o.y+o.h/2;o.w=b.w;o.h=b.h;o.x=cx-b.w/2;o.y=cy-b.h/2;ch=true;}
    if(o.type==='ellipse'&&(a.rx!==b.rx||a.ry!==b.ry)){o.rx=b.rx;o.ry=b.ry;ch=true;}
    if((o.type==='rect'||o.type==='ellipse'||o.type==='text')&&a.rot!==b.rot){o.rot=b.rot;ch=true;}
    if(o.type==='path'&&b.subs){const fa=a.subs[0].nodes[0],fb=b.subs[0]&&b.subs[0].nodes[0];if(fb){const ka=pathKey(a),kb=pathKey(b);
      if(ka!==kb){/* 形狀變了（不是只移動）：新形狀照「跟第一點的距離」放在 o 原本的位置 */const f=o.subs[0].nodes[0],dx=f.x-fa.x,dy=f.y-fa.y;o.subs=b.subs.map(s=>({...s,nodes:s.nodes.map(n=>({...n,x:n.x+dx,y:n.y+dy,ix:n.ix+dx,iy:n.iy+dy,ox:n.ox+dx,oy:n.oy+dy}))}));ch=true;}}
      if(a.rot!==b.rot){o.rot=b.rot;ch=true;}}
    return ch;}
  const _c=commit;commit=function(){const G=S.ge;if(G){const live=G.ids.filter(id=>byId(id));if(live.length<2||!byId(G.src)){S.ge=null;}else{
      /* 找出這一步誰被改了：先看主要那個，沒改就看第一個改了的 */
      const changed=live.filter(id=>JSON.stringify(G.snap.get(id))!==JSON.stringify(byId(id)));const s=changed.includes(G.src)?G.src:changed[0];
      if(s!=null){const a=G.snap.get(s),b=byId(s);let n=0;for(const id of live){if(id===s)continue;const o=byId(id);if(apply(a,b,o))n++;}if(n&&!S._lbl)S._lbl='全域編輯（'+(n+1)+' 個）';}
      G.ids=live;G.snap=new Map(live.map(id=>[id,clone(byId(id))]));}}
    return _c.apply(this,arguments);};
  const _r=restore;restore=function(){const r=_r.apply(this,arguments);const G=S.ge;if(G){G.ids=G.ids.filter(id=>byId(id));if(G.ids.length<2)S.ge=null;else G.snap=new Map(G.ids.map(id=>[id,clone(byId(id))]));}return r;};
  const dov=drawOverlay;drawOverlay=function(){dov();const G=S.ge;if(!G)return;const u=1/S.zoom;for(const id of G.ids){if(id===G.src)continue;const o=byId(id);if(!o)continue;const b=aabb([o]);
      overlay.append(sv('rect',{x:b.x-3*u,y:b.y-3*u,width:b.w+6*u,height:b.h+6*u,fill:'none',stroke:'#29a3ff','stroke-width':1.5*u,'stroke-dasharray':(4*u)+' '+(3*u),'pointer-events':'none'}));}};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.ge&&!/INPUT|TEXTAREA|SELECT/.test((e.target.tagName||''))){stop();}},true);
  /* 選了別的、不是這一組的東西＝結束 */
  const _bp=buildProps;buildProps=function(){const G=S.ge;if(G&&S.sel.length&&!S.sel.every(id=>G.ids.includes(id))){S.ge=null;}_bp.apply(this,arguments);const P=$('#props');if(!P)return;
    const g=S.ge;if(!g){const o=S.sel.length===1&&byId(S.sel[0]);if(!o||!ok(o))return;const k=key(o);if(!k)return;const n=S.objs.filter(x=>x.id!==o.id&&ok(x)&&key(x)===k).length;if(!n)return;
      const box=el('div','geBox');box.style.cssText='margin:6px 0;padding:6px 8px;border:1px dashed #29a3ff66;border-radius:10px';const b=el('button',null,'全域編輯（還有 '+n+' 個一樣的）');b.id='bGlobalEdit';b.title='改這一個，畫面上形狀一樣的會一起改（位置不動）';b.onclick=()=>{try{start({});}catch(er){toast(er.message);}};box.append(b);P.prepend(box);return;}
    const box=el('div','geBox');box.style.cssText='margin:6px 0;padding:6px 8px;border:1px solid #29a3ff;border-radius:10px;background:#29a3ff14';
    box.innerHTML='<b>全域編輯中：'+g.ids.length+' 個</b><div class="hint">改顏色、外框、效果、大小、錨點都會一起改；拖曳移動只動這一個。</div>';
    const lab=el('label');const cb=el('input');cb.type='checkbox';cb.id='geApp';cb.checked=g.app;cb.onchange=()=>{try{start({object:g.src,appearance:cb.checked});}catch(er){toast(er.message);}};lab.append(cb,document.createTextNode(' 只找顏色也一樣的'));
    const x=el('button',null,'結束全域編輯');x.id='bGlobalEnd';x.onclick=stop;box.append(lab,document.createElement('br'),x);P.prepend(box);};
  try{const m=MENUS.find(m=>m[0]==='選取');if(m)m[1].push(null,['全域編輯（形狀一樣的一起改）…','',()=>{try{start({});}catch(e){toast(e.message);}}]);}catch(e){}
  reg('object.globalEdit','全域編輯：改這一個，形狀一樣的物件一起改','object, appearance（true＝顏色也要一樣才算）, off（true＝結束）',a=>{if(a.off)return{nocommit:true,result:stop()};return{nocommit:true,result:start(a)};});
  reg('object.findSame','找出形狀一樣的物件（不改）','object, appearance',a=>{const o=a.object!=null?byId(+a.object):byId(S.sel[0]);if(!o)throw new Error('請先選一個物件');return{nocommit:true,result:find(o,!!a.appearance)};});
  window.aiGlobalEdit={start,stop,find,key};
})();
/* ---------- v349 一次選很多錨點：直接選取拖框、Shift 點、套索工具（Q）、一起移動／刪除、平均錨點 ----------
   以前直接選取一次只能選一個錨點（S.node）。現在 NS＝Map(物件 id → Set("子路徑,第幾點"))，可以跨好幾條路徑。
   直接選取：空白處拖框＝框住的錨點（所有看得到、沒鎖的路徑），Shift 點錨點＝加／減；拖任何一個選到的錨點＝全部一起移（Shift 鎖水平垂直）；
   方向鍵一起移（Shift 10）；Delete 一起刪；Ctrl+Alt+J＝平均（對齊到平均位置）。套索 Q：畫一圈，圈裡的錨點被選（Shift 加、Alt 減），之後切到直接選取。 */
(function(){
  const NS=new Map();let D=null;
  const tot=()=>{let n=0;NS.forEach(s=>n+=s.size);return n;};
  const paths=()=>S.objs.filter(o=>o.type==='path'&&V(o)&&!Lk(o)&&!o.isMask);
  const nodeOf=(o,k)=>{const[si,ni]=k.split(',').map(Number);return o.subs[si]&&o.subs[si].nodes[ni];};
  function clear(){NS.clear();}
  function each(f){NS.forEach((set,id)=>{const o=byId(id);if(!o){NS.delete(id);return;}set.forEach(k=>{const n=nodeOf(o,k);if(n)f(n,o,k);});});}
  function selectIn(test,mode){if(mode!=='add'&&mode!=='sub')clear();for(const o of paths())o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{if(!test(n.x,n.y))return;const k=si+','+ni;let set=NS.get(o.id);if(mode==='sub'){if(set){set.delete(k);if(!set.size)NS.delete(o.id);}return;}if(!set)NS.set(o.id,set=new Set());set.add(k);}));
    sync();return tot();}
  function sync(){const ids=[...NS.keys()];if(ids.length){S.sel=ids;S.edit=ids[0];const k=[...NS.get(ids[0])][0];const[si,ni]=k.split(',').map(Number);S.node={si,ni};}else{S.node=null;}render();try{buildProps();}catch(e){}}
  function moveAll(dx,dy){each(n=>{n.x+=dx;n.y+=dy;n.ix+=dx;n.iy+=dy;n.ox+=dx;n.oy+=dy;});}
  function delAll(){const by=new Map();NS.forEach((set,id)=>by.set(id,[...set].map(k=>k.split(',').map(Number))));let n=0;
    by.forEach((ks,id)=>{const o=byId(id);if(!o)return;ks.sort((a,b)=>b[0]-a[0]||b[1]-a[1]).forEach(([si,ni])=>{if(o.subs[si]){o.subs[si].nodes.splice(ni,1);n++;}});o.subs=o.subs.filter(s=>s.nodes.length>=2);if(!o.subs.length)S.objs=S.objs.filter(x=>x!==o);});
    clear();S.node=null;S.sel=S.sel.filter(id=>byId(id));if(!byId(S.edit))S.edit=null;S._lbl='刪除錨點（'+n+' 個）';commit();return n;}
  function average(axis){if(tot()<2)throw new Error('先選兩個以上的錨點');let sx=0,sy=0,c=0;each(n=>{sx+=n.x;sy+=n.y;c++;});const ax=sx/c,ay=sy/c;
    each(n=>{const dx=axis==='h'?0:ax-n.x,dy=axis==='v'?0:ay-n.y;n.x+=dx;n.y+=dy;n.ix+=dx;n.iy+=dy;n.ox+=dx;n.oy+=dy;});S._lbl='平均錨點';commit();return{x:+ax.toFixed(2),y:+ay.toFixed(2)};}
  /* 畫：選到的錨點實心、同一條路徑其他錨點空心 */
  const _ov=drawOverlay;drawOverlay=function(){const r=_ov.apply(this,arguments);try{if(!NS.size||(S.tool!=='direct'&&S.tool!=='lasso'))return r;const u=1/S.zoom,C='#4da3ff';
      NS.forEach((set,id)=>{const o=byId(id);if(!o)return;o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{const on=set.has(si+','+ni),at={x:n.x-4*u,y:n.y-4*u,width:8*u,height:8*u,fill:on?C:'#fff',stroke:C,'stroke-width':1.5*u,'data-mn':id+'|'+si+','+ni};if(id===S.edit)at['data-n']=si+','+ni;overlay.append(sv('rect',at));}));});
      if(D&&(D.mode==='box'||D.mode==='lasso')){const st={fill:'#4da3ff14',stroke:C,'stroke-width':u,'stroke-dasharray':(4*u)+' '+(3*u)};if(D.mode==='box'){const x=Math.min(D.p0.x,D.p1.x),y=Math.min(D.p0.y,D.p1.y);overlay.append(sv('rect',{x,y,width:Math.abs(D.p1.x-D.p0.x),height:Math.abs(D.p1.y-D.p0.y),...st}));}
        else overlay.append(sv('polygon',{points:D.pts.map(p=>p.x+','+p.y).join(' '),...st}));}}catch(e){}return r;};
  function hitNode(e){const t=e.target;if(t&&t.dataset){if(t.dataset.mn){const[id,k]=t.dataset.mn.split('|');return{id:+id,k};}if(t.dataset.n&&S.edit)return{id:S.edit,k:t.dataset.n};}return null;}
  svg.addEventListener('pointerdown',e=>{if(e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;const t=S.tool;if(t!=='direct'&&t!=='lasso')return;const raw=toDoc(e);
    if(t==='lasso'){e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);D={mode:'lasso',pts:[raw],add:e.shiftKey,sub:e.altKey};return;}
    if(e.target.dataset&&e.target.dataset.hd)return;const h=hitNode(e);
    if(h){const set=NS.get(h.id);const has=set&&set.has(h.k);
      if(e.shiftKey){e.stopImmediatePropagation();if(!NS.size&&S.node&&S.edit){NS.set(S.edit,new Set([S.node.si+','+S.node.ni]));}let s2=NS.get(h.id);if(!s2)NS.set(h.id,s2=new Set());if(s2.has(h.k))s2.delete(h.k);else s2.add(h.k);if(!s2.size)NS.delete(h.id);sync();return;}
      if(e.altKey&&h.id===S.edit)return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);
      if(!has){clear();NS.set(h.id,new Set([h.k]));S.edit=h.id;S.sel=[h.id];const[si,ni]=h.k.split(',').map(Number);S.node={si,ni};render();}
      const orig=[];each(n=>orig.push([n,{...n}]));D={mode:'move',p0:raw,orig,moved:false};return;}
    if(e.altKey)return;const o=hitObj(e,raw);if(o)return;
    e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);D={mode:'box',p0:raw,p1:raw,add:e.shiftKey};},true);
  svg.addEventListener('pointermove',e=>{if(!D)return;e.stopImmediatePropagation();const p=toDoc(e);
    if(D.mode==='box'){D.p1=p;drawOverlay();return;}
    if(D.mode==='lasso'){const q=D.pts[D.pts.length-1];if(Math.hypot(p.x-q.x,p.y-q.y)*S.zoom>=3){D.pts.push(p);drawOverlay();}return;}
    if(D.mode==='move'){let dx=p.x-D.p0.x,dy=p.y-D.p0.y;if(!D.moved&&Math.hypot(dx,dy)*S.zoom<3)return;D.moved=true;if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
      D.orig.forEach(([n,s])=>Object.assign(n,{x:s.x+dx,y:s.y+dy,ix:s.ix+dx,iy:s.iy+dy,ox:s.ox+dx,oy:s.oy+dy}));render();}},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;
    if(d.mode==='box'){const x0=Math.min(d.p0.x,d.p1.x),x1=Math.max(d.p0.x,d.p1.x),y0=Math.min(d.p0.y,d.p1.y),y1=Math.max(d.p0.y,d.p1.y);
      if((x1-x0)*S.zoom<3&&(y1-y0)*S.zoom<3){if(!d.add){clear();S.edit=null;S.node=null;setSel([]);}else drawOverlay();return;}selectIn((x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1,d.add?'add':'new');return;}
    if(d.mode==='lasso'){if(d.pts.length<3){if(!d.add&&!d.sub){clear();sync();}drawOverlay();return;}const P=d.pts;const inside=(x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){if((P[i].y>y)!==(P[j].y>y)&&x<(P[j].x-P[i].x)*(y-P[i].y)/(P[j].y-P[i].y)+P[i].x)c=!c;}return c;};
      const n=selectIn(inside,d.sub?'sub':d.add?'add':'new');if(n){setTool('direct');S.edit=[...NS.keys()][0];sync();}toast(n?'選了 '+n+' 個錨點（直接選取：拖其中一個＝全部一起移）':'圈裡沒有錨點');return;}
    if(d.mode==='move'){if(d.moved){S._lbl='移動錨點（'+tot()+' 個）';commit();}}},true);
  addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||''))return;const mod=e.ctrlKey||e.metaKey;
    if(mod&&e.altKey&&e.key.toLowerCase()==='j'&&tot()>1){e.preventDefault();e.stopImmediatePropagation();averageUI();return;}
    if(S.tool!=='direct'||tot()<2)return;
    if(!mod&&!e.altKey&&e.key.startsWith('Arrow')){e.preventDefault();e.stopImmediatePropagation();const s=e.shiftKey?10:1;moveAll(e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0);S._lbl='移動錨點（'+tot()+' 個）';commit();return;}
    if(!mod&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();e.stopImmediatePropagation();const n=delAll();toast('已刪除 '+n+' 個錨點');}},true);
  async function averageUI(){const v=await rabyChoose('平均錨點（對齊到它們的平均位置）',[['h','水平（上下對齊成一條橫線）'],['v','垂直（左右對齊成一條直線）'],['both','兩者（全部疊在一點）']]);if(!v)return;try{average(v);toast('已平均 '+tot()+' 個錨點');}catch(er){toast(er.message);}}
  /* 換工具、復原、一般選取時清掉 */
  const _st=setTool;setTool=function(t){if(t!=='direct'&&t!=='lasso')clear();return _st.apply(this,arguments);};
  const _rs=restore;restore=function(){clear();return _rs.apply(this,arguments);};
  const _ss=setSel;setSel=function(ids){if(!D){const keep=new Set((ids||[]).map(Number));[...NS.keys()].forEach(id=>{if(!keep.has(id))NS.delete(id);});}return _ss.apply(this,arguments);};
  /* 屬性面板：選了 2 個以上錨點時多一塊 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const n=tot();if(n<2||S.tool!=='direct')return r;const P=$('#props');const box=document.createElement('div');box.className='ancBox';
      box.innerHTML='<h4>選了 '+n+' 個錨點</h4><div style="display:flex;gap:4px;flex-wrap:wrap"><button data-a="h">水平對齊</button><button data-a="v">垂直對齊</button><button data-a="both">疊成一點</button><button data-a="del">刪掉這些錨點</button></div><p class="hint" style="font-size:11px;opacity:.6;margin:4px 0">拖其中一個＝全部一起移；方向鍵一起移；Ctrl+Alt+J 平均</p>';
      box.querySelectorAll('button').forEach(b=>b.onclick=()=>{try{if(b.dataset.a==='del')toast('已刪除 '+delAll()+' 個錨點');else{average(b.dataset.a);toast('已對齊');}}catch(er){toast(er.message);}});P.prepend(box);}catch(e){}return r;};
  /* 套索工具按鈕 */
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="direct"]');
  if(tb&&!tb.querySelector('button[data-t="lasso"]')){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4c4.5 0 7 1.8 7 4s-2.5 4-7 4-7-1.8-7-4 2.5-4 7-4z" stroke-dasharray="2.5 2"/><path d="M5 11c-1 2 0 4 2 4s2 2 1 3"/></svg><span>套索</span>';
    b.dataset.t='lasso';b.title='套索 (Q)：畫一圈選錨點（Shift 加、Alt 減）';b.setAttribute('aria-label',b.title);b.onclick=()=>setTool('lasso');after?after.after(b):tb.append(b);}
  {const ls=tb&&tb.querySelector('button[data-t="lasso"]');if(ls&&!tb.querySelector('button[data-t="wand"]')){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.500 16.500l8-8"/><path d="M14 2.500v3M14 9.500v2.500M9.500 6h2M16.500 6h2M11 3l1 1M17 3l-1 1M17 9l-1-1"/></svg><span>魔術棒</span>';b.dataset.t='wand';b.title='魔術棒 (Y)：點一下，選起所有同樣顏色的東西（Shift 加、Alt 減）';b.setAttribute('aria-label',b.title);b.onclick=()=>setTool('wand');ls.after(b);}
    const pn=tb&&tb.querySelector('button[data-t="pen"]');if(pn&&!tb.querySelector('button[data-t="curv"]')){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.500 14.500C4 4 9 4 10.500 9.500S16 14 16.500 5.500"/><circle cx="3.500" cy="14.500" r="1.600" fill="currentColor"/><circle cx="10.500" cy="9.500" r="1.600" fill="currentColor"/><circle cx="16.500" cy="5.500" r="1.600" fill="currentColor"/></svg><span>曲線</span>';b.dataset.t='curv';b.title='曲線 (Shift+`)：一點一點點下去，線自己變順，不用拉把手';b.setAttribute('aria-label',b.title);b.onclick=()=>setTool('curv');pn.after(b);}}
  Object.assign(LABEL,{wand:'魔術棒',curv:'曲線'});Object.assign(HINTS,{curv:'點一下加一個點，線自己變順；點兩下（或 Alt 點）＝尖角；點回起點＝圍起來；拖點或拖線可以調；Esc 畫完',wand:'點一個東西，同樣顏色的全部選起來；Shift 加選、Alt 減掉。上面可以調多接近才算一樣'});
  Object.assign(LABEL,{lasso:'套索'});Object.assign(HINTS,{lasso:'畫一圈：圈裡的錨點被選（Shift 加選、Alt 減選），然後用直接選取拖、方向鍵移、Delete 刪、Ctrl+Alt+J 平均'});
  addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||''))return;if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='q'&&!S.pen){const ta=document.querySelector('#inlText');if(ta&&document.activeElement===ta)return;e.preventDefault();e.stopImmediatePropagation();setTool('lasso');}},true);
  window.aiAnchors={NS,selectIn,moveAll,delAll,average,tot};
  const list=()=>{const out=[];NS.forEach((set,id)=>set.forEach(k=>{const o=byId(id),n=o&&nodeOf(o,k);if(n)out.push({object:id,sub:+k.split(',')[0],index:+k.split(',')[1],x:+n.x.toFixed(2),y:+n.y.toFixed(2)});}));return out;};
  reg('anchors.select','選錨點（框住或圈住的，可以跨好幾條路徑）','rect [x,y,w,h] 或 points [[x,y]…]（套索）, objects（只看這些）, mode new/add/sub',a=>{let test;
    if(a.rect){const[x,y,w,h]=a.rect;test=(px,py)=>px>=x&&px<=x+w&&py>=y&&py<=y+h;}else if(a.points&&a.points.length>2){const P=a.points.map(p=>({x:p[0],y:p[1]}));test=(x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){if((P[i].y>y)!==(P[j].y>y)&&x<(P[j].x-P[i].x)*(y-P[i].y)/(P[j].y-P[i].y)+P[i].x)c=!c;}return c;};}
    else if(a.objects)test=()=>true;else throw new Error('要給 rect 或 points（或 objects＝那些路徑全部的錨點）');
    if(S.tool!=='direct')setTool('direct');
    const ids=a.objects?[].concat(a.objects).map(Number):null;const n=ids?selectInObjs(ids,test,a.mode):selectIn(test,a.mode);return{nocommit:true,result:{count:n,anchors:list()}};});
  function selectInObjs(ids,test,mode){if(mode!=='add'&&mode!=='sub')clear();ids.forEach(id=>{const o=byId(id);if(!o||o.type!=='path')return;o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{if(!test(n.x,n.y))return;const k=si+','+ni;let set=NS.get(id);if(mode==='sub'){if(set)set.delete(k);return;}if(!set)NS.set(id,set=new Set());set.add(k);}));if(NS.get(id)&&!NS.get(id).size)NS.delete(id);});sync();return tot();}
  reg('anchors.move','把選到的錨點一起移','dx, dy',a=>{if(!tot())throw new Error('先選錨點');moveAll(+a.dx||0,+a.dy||0);S._lbl='移動錨點（'+tot()+' 個）';return list();});
  reg('anchors.delete','刪掉選到的錨點','',()=>{if(!tot())throw new Error('先選錨點');return{nocommit:true,result:delAll()};});
  reg('anchors.average','平均錨點：選到的錨點對齊到平均位置','axis h（水平線）／v（垂直線）／both',a=>({nocommit:true,result:average(a.axis||'both')}));
  reg('anchors.list','列出選到的錨點','',()=>({nocommit:true,result:list()}));
})();
/* v355 尋找字體＋電腦裡的字型（像排版軟體的「尋找／取代字體」，做法自己寫）：
   列出文件用到的每一種字型（文字、文字樣式、符號裡的文字）、幾個、這台電腦有沒有（量字寬判斷），可以選出來、整批換成別的字型。
   字型清單可以加電腦裡的字型（queryLocalFonts 或自己打名字），存在 localStorage raby-ai-fonts，加進 FONTS（屬性面板字型下拉就看得到）。 */
(function(){
  const GEN=new Set(['serif','sans-serif','monospace','cursive','fantasy','system-ui','ui-sans-serif','ui-serif']);
  const fams=st=>String(st||'').split(',').map(s=>s.trim().replace(/^["']|["']$/g,'')).filter(Boolean);
  const stackOf=name=>{const f=FONTS.find(x=>x[0]===name||x[1]===name);if(f)return f[1];const n=String(name||'').trim();if(!n)throw new Error('沒有字型名稱');return /,/.test(n)?n:'"'+n.replace(/"/g,'')+'",sans-serif';};
  const nameOf=st=>{const f=FONTS.find(x=>x[1]===st);return f?f[0]:(fams(st)[0]||st);};
  const MC=document.createElement('canvas').getContext('2d'),AV=new Map();
  function has(fam){if(GEN.has(fam.toLowerCase()))return true;if(AV.has(fam))return AV.get(fam);const T='芮比設計 Agbq 123',w=f=>{MC.font='72px '+f;return MC.measureText(T).width;};
    const r=['monospace','serif','sans-serif'].some(g=>Math.abs(w('"'+fam+'",'+g)-w(g))>.5);AV.set(fam,r);return r;}
  function avail(st){const f=fams(st);const hit=f.find(x=>!GEN.has(x.toLowerCase())&&has(x));return{installed:hit||null,fallback:hit?null:(f.find(x=>GEN.has(x.toLowerCase()))||'sans-serif')};}
  /* 文件裡所有用到字型的地方 */
  function refs(){const out=[];for(const o of S.objs)if(o.type==='text'){out.push({kind:'obj',o});if(o.rich){aiRich.sync(o);if(o.rich)o.rich.r.forEach((q,k)=>q.f&&out.push({kind:'run',o,k}));}}(S.doc.tstyles||[]).forEach((s,i)=>{if(s.p&&s.p.font)out.push({kind:'style',i,s});});
    (S.doc.symbols||[]).forEach((sy,i)=>(sy.objs||[]).forEach((o,j)=>{if(o.type==='text')out.push({kind:'sym',i,j,o});}));return out;}
  const fontOf=r=>r.kind==='style'?r.s.p.font:r.kind==='run'?r.o.rich.r[r.k].f:r.o.font;
  function list(){const m=new Map();for(const r of refs()){const f=fontOf(r)||FONTS[0][1];if(!m.has(f))m.set(f,{stack:f,name:nameOf(f),texts:0,styles:0,symbols:0,ids:[]});const e=m.get(f);if(r.kind==='obj'||r.kind==='run'){if(e.ids.includes(r.o.id))continue;e.texts++;e.ids.push(r.o.id);}else if(r.kind==='style')e.styles++;else e.symbols++;}
    return[...m.values()].map(e=>({...e,...avail(e.stack)})).sort((a,b)=>b.texts-a.texts);}
  function replace(from,to,o){o=o||{};const F=FONTS.find(x=>x[0]===from)?stackOf(from):from,T=stackOf(to);const only=o.objects?new Set(o.objects.map(Number)):null;let n=0;
    const match=f=>f===F||nameOf(f)===from||fams(f)[0]===from;
    for(const r of refs()){const f=fontOf(r)||FONTS[0][1];if(!match(f))continue;if(only&&!((r.kind==='obj'||r.kind==='run')&&only.has(r.o.id)))continue;
      if(r.kind==='style'){const ts=[...S.doc.tstyles];ts[r.i]={...r.s,p:{...r.s.p,font:T}};S.doc={...S.doc,tstyles:ts};}
      else if(r.kind==='sym'){const sy=[...S.doc.symbols];sy[r.i]={...sy[r.i],objs:sy[r.i].objs.map((x,j)=>j===r.j?{...x,font:T}:x)};S.doc={...S.doc,symbols:sy};}
      else if(r.kind==='run')r.o.rich={...r.o.rich,r:r.o.rich.r.map((q,k)=>k===r.k?{...q,f:T}:q)};else{r.o.font=T;aiRich.rebase(r.o);}n++;}
    if(!n)throw new Error('文件裡沒有用到「'+from+'」');return{replaced:n,to:nameOf(T)};}
  /* 字型清單 */
  const KEY='raby-ai-fonts';const mine=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]');}catch(e){return[];}};
  function pushFonts(){for(const n of mine())if(!FONTS.some(x=>x[0]===n))FONTS.push([n,'"'+n.replace(/"/g,'')+'",sans-serif']);}pushFonts();
  function addFont(names){const a=mine();let k=0;for(const n0 of [].concat(names)){const n=String(n0||'').trim().replace(/"/g,'');if(!n||a.includes(n)||FONTS.some(x=>x[0]===n))continue;a.push(n);k++;}localStorage.setItem(KEY,JSON.stringify(a.slice(-200)));pushFonts();return{added:k,fonts:FONTS.map(x=>x[0])};}
  function delFont(n){localStorage.setItem(KEY,JSON.stringify(mine().filter(x=>x!==n)));const i=FONTS.findIndex(x=>x[0]===n);if(i>=8)FONTS.splice(i,1);}
  async function local(){if(!window.queryLocalFonts)throw new Error('這個瀏覽器不能讀電腦裡的字型清單（請用電腦版 Chrome／Edge），可以直接打字型名稱');const l=await queryLocalFonts();return[...new Set(l.map(f=>f.family))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));}
  /* 介面 */
  let pan=null;
  function ui(){if(pan){pan.remove();pan=null;}pan=document.createElement('div');pan.className='ffPan';pan.style.cssText='position:fixed;right:24px;top:90px;width:430px;max-height:76vh;overflow:auto;z-index:60;background:var(--panel);border:1px solid var(--line);border-radius:var(--r4,16px);box-shadow:var(--sh3);padding:12px;font-size:13px';
    const draw=()=>{const L=list();pan.innerHTML='';const hd=document.createElement('div');hd.style.cssText='display:flex;align-items:center;gap:8px;margin-bottom:6px';hd.innerHTML='<b style="flex:1">尋找字體（文件用到 '+L.length+' 種）</b>';const x=document.createElement('button');x.textContent='✕';x.className='ffX';x.onclick=()=>{pan.remove();pan=null;};hd.append(x);pan.append(hd);
      if(!L.length)pan.append(Object.assign(document.createElement('div'),{textContent:'文件裡還沒有文字'}));
      const opts=()=>FONTS.map(([n])=>`<option>${esc(n)}</option>`).join('')+'<option value="__other">其他（打名字）…</option>';
      L.forEach(e=>{const r=document.createElement('div');r.className='ffRow';r.style.cssText='border:1px solid var(--line);border-radius:10px;padding:8px;margin:6px 0';
        const st=e.installed?'<span style="color:#46a758">這台電腦有'+(e.installed!==e.name?'（用 '+esc(e.installed)+'）':'')+'</span>':'<span style="color:#e5484d">這台電腦沒有，畫面用替代字（'+esc(e.fallback)+'）</span>';
        r.innerHTML=`<div style="display:flex;gap:8px;align-items:baseline"><b style="font-family:${esc(e.stack)};font-size:15px;flex:1">${esc(e.name)}</b><span>${e.texts} 段文字${e.styles?'、'+e.styles+' 個樣式':''}${e.symbols?'、符號裡 '+e.symbols:''}</span></div><div style="margin:4px 0">${st}</div>`;
        const row=document.createElement('div');row.style.cssText='display:flex;gap:6px;align-items:center';const bs=document.createElement('button');bs.textContent='選出來';bs.className='ffSel';bs.disabled=!e.texts;bs.onclick=()=>{setSel(e.ids);toast('選了 '+e.ids.length+' 段文字');};
        const sel=document.createElement('select');sel.className='ffTo';sel.innerHTML=opts();sel.style.flex='1';const bt=document.createElement('button');bt.textContent='全部換成';bt.className='ffGo';
        bt.onclick=async()=>{let to=sel.value;if(to==='__other'){to=await rabyAsk('換成哪個字型？（打電腦裡的字型名稱，例如 Noto Sans TC）','');if(!to)return;addFont(to);}try{const res=replace(e.stack,to);S._lbl='取代字體';commit();render();buildProps&&buildProps();toast('換了 '+res.replaced+' 處 → '+res.to);draw();}catch(er){toast(er.message);}};
        row.append(bs,sel,bt);r.append(row);pan.append(r);});
      const ft=document.createElement('div');ft.style.cssText='margin-top:10px;border-top:1px solid var(--line);padding-top:8px';ft.innerHTML='<b>字型清單</b><div style="color:var(--mut);margin:2px 0 6px">加進來的字型會出現在屬性面板的「字型」下拉。檔案給別人時，對方電腦也要有這個字型（不然請先轉外框）。</div>';
      const b1=document.createElement('button');b1.textContent='從電腦挑字型…';b1.className='ffLocal';b1.onclick=async()=>{try{const fs=await local();const pick=await rabyChoose('要加哪個字型？（電腦裡有 '+fs.length+' 種）',fs.slice(0,400).map(f=>[f,f]));if(pick){addFont(pick);toast('加了 '+pick);draw();}}catch(er){toast(er.message);}};
      const b2=document.createElement('button');b2.textContent='打名字加字型…';b2.className='ffAdd';b2.onclick=async()=>{const n=await rabyAsk('字型名稱（跟電腦裡的一樣，例如 Noto Sans TC、源泉圓體）','');if(!n)return;const r=addFont(n);const ok=has(n.trim());toast(r.added?('加了 '+n+(ok?'':'（這台電腦好像沒有這個字型）')):'已經有了');draw();};
      ft.append(b1,b2);const my=mine();if(my.length){const d=document.createElement('div');d.style.marginTop='6px';my.forEach(n=>{const c=document.createElement('span');c.className='ffMine';c.style.cssText='display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 8px;margin:2px;cursor:pointer';c.textContent=n+' ✕';c.title='從清單拿掉（已經用了的文字不會變）';c.onclick=()=>{delFont(n);draw();};d.append(c);});ft.append(d);}
      pan.append(ft);};
    draw();document.body.append(pan);}
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  try{const m=MENUS.find(m=>m[0]==='文字');if(m)m[1].push(null,['尋找字體（換掉文件裡的字型）…','',ui]);}catch(e){}
  reg('font.find','列出文件用到的字型（幾段文字、這台電腦有沒有）','',()=>({nocommit:true,result:list().map(e=>({name:e.name,stack:e.stack,texts:e.texts,styles:e.styles,symbols:e.symbols,installed:e.installed,missing:!e.installed}))}));
  reg('font.replace','把文件裡某個字型整批換掉（文字、文字樣式、符號裡的文字）','from（字型名稱或原本的字型字串）、to（字型清單的名稱或電腦裡的字型名稱）、objects（只換這些文字）',a=>{a=a||{};const r=replace(a.from,a.to,a);S._lbl='取代字體';return r;});
  reg('font.add','把電腦裡的字型加進字型清單','name（或 names 陣列）',a=>({nocommit:true,result:addFont(a.names||a.name)}));
  reg('font.remove','從字型清單拿掉自己加的字型','name',a=>{delFont(String(a.name||''));return{nocommit:true,result:FONTS.map(x=>x[0])};});
  reg('font.panel','打開尋找字體','',()=>{ui();return{nocommit:true,result:true};});
  window.aiFindFont={list,replace,addFont,has,ui};
})();
/* v366 符號噴灑器（像符號噴灑器工具）：選一個符號，在畫面上拖曳＝沿著拖的地方撒很多個分身（大小、角度隨機，固定亂數），
   Alt 拖＝把碰到的同一個符號分身吸掉（刪除）。每個分身還是一般的符號分身（o.sym／o.symI／o.g），所以「更新符號」會一起換、可以單獨移動。
   同一次噴的分身記 o.sset（同一個號碼），屬性面板可以「選取這一次噴的全部」。 */
(function(){
  const rng=seed=>{let a=seed>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
  const SP={sym:null,r:+localStorage.getItem('raby_ai_spr')||60,den:+localStorage.getItem('raby_ai_spd')||5,size:100,sj:40,rot:30,seed:1};
  try{Object.assign(SP,JSON.parse(localStorage.getItem('raby_ai_spray')||'{}'));}catch(e){}
  const saveSP=()=>{try{const{sym,...o}=SP;localStorage.setItem('raby_ai_spray',JSON.stringify(o));}catch(e){}};
  const symOf=v=>{const L=symList();if(v==null)return L.find(s=>s.id===SP.sym)||L[L.length-1]||null;return L.find(s=>s.id===+v||s.name===v)||null;};
  /* 沿點列每隔 spacing 取一個位置 */
  function stations(pts,spacing){const out=[];if(!pts.length)return out;out.push(pts[0]);let acc=0;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);let s=spacing-acc;while(s<=d){const t=s/d;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);s+=spacing;}acc=(acc+d)%spacing;}return out;}
  function spray(o){o=o||{};const d=symOf(o.symbol);if(!d)throw new Error('還沒有符號：先選東西，到「物件 → 符號庫」做成符號');const pts=(o.points||[]).map(p=>Array.isArray(p)?[+p[0],+p[1]]:[+p.x,+p.y]);if(!pts.length)throw new Error('要給 points（[[x,y]]）');
    const r=Math.max(1,+(o.radius??SP.r)),den=Math.max(.2,Math.min(60,+(o.density??SP.den))),size=Math.max(5,+(o.size??SP.size))/100,sj=Math.max(0,Math.min(95,+(o.sizeJitter??SP.sj)))/100,rot=Math.max(0,Math.min(180,+(o.rotate??SP.rot))),R=rng((o.seed??SP.seed)*7919+pts.length);
    const st=stations(pts,100/den),set=uid++,ids=[];if(st.length>2000)throw new Error('一次太多了（超過 2000 個），請把密度調低');
    for(const p of st){const a=R()*Math.PI*2,q=Math.sqrt(R())*r,cx=p[0]+Math.cos(a)*q,cy=p[1]+Math.sin(a)*q,s=size*(1-sj*R()),deg=(R()*2-1)*rot;
      const bb=aabb(d.objs.map(clone)),mem=symPlace(d.id,cx-bb.w/2,cy-bb.h/2).map(byId);
      for(const m of mem){if(Math.abs(s-1)>1e-6){const src=clone(m),b0=boxOf(src);scaleAbout(m,src,b0,cx,cy,s);}if(Math.abs(deg)>1e-6){const src=clone(m),b0=boxOf(src);rotateAbout(m,src,b0,cx,cy,deg);}m.sset=set;ids.push(m.id);}}
    setSel(ids);S._lbl='噴灑符號';return{placed:st.length,set,objects:ids.length};}
  function suck(o){o=o||{};const pts=(o.points||[]).map(p=>Array.isArray(p)?[+p[0],+p[1]]:[+p.x,+p.y]),r=Math.max(1,+(o.radius??SP.r)),d=o.symbol!=null?symOf(o.symbol):null;
    const groups=new Map();for(const x of S.objs){if(!x.sym||(d&&x.sym!==d.id)||Lk(x))continue;(groups.get(x.symI)||groups.set(x.symI,[]).get(x.symI)).push(x);}
    const kill=new Set();for(const [ins,mem] of groups){const b=aabb(mem),cx=b.x+b.w/2,cy=b.y+b.h/2;if(pts.some(p=>Math.hypot(p[0]-cx,p[1]-cy)<=r))kill.add(ins);}
    if(!kill.size)return{removed:0};S.objs=S.objs.filter(x=>!kill.has(x.symI));setSel([]);S._lbl='吸掉符號';return{removed:kill.size};}
  window.aiSpray={spray,suck,SP,stations};
  reg('symbol.spray','符號噴灑：沿著一串點撒很多個符號分身（大小、角度隨機）','symbol（id 或名稱，不給＝最近用的）, points（[[x,y]] 畫布座標）, radius（撒開的範圍半徑）, density（每 100 像素幾個）, size（大小 %）, sizeJitter（大小隨機變小 0-95 %）, rotate（隨機角度 ±度）, seed',a=>spray(a));
  reg('symbol.suck','吸掉碰到的符號分身（像噴灑器按住 Alt）','points, radius, symbol（不給＝任何符號）',a=>suck(a));
  reg('symbol.sprayOptions','設定符號噴灑器','symbol, radius, density, size, sizeJitter, rotate, seed',a=>{a=a||{};if(a.symbol!=null){const d=symOf(a.symbol);if(!d)throw new Error('找不到符號');SP.sym=d.id;}
    const M={radius:'r',density:'den',size:'size',sizeJitter:'sj',rotate:'rot',seed:'seed'};for(const k in M)if(a[k]!=null)SP[M[k]]=+a[k];saveSP();return{nocommit:true,result:{...SP}};});
  reg('symbol.selectSet','選取同一次噴出來的全部分身','object（不給＝選取的第一個）',a=>{const o=a&&a.object!=null?byId(+a.object):selObjs().find(x=>x.sset);if(!o||!o.sset)throw new Error('選到的不是噴出來的符號');const ids=S.objs.filter(x=>x.sset===o.sset).map(x=>x.id);setSel(ids);return{nocommit:true,result:{count:new Set(S.objs.filter(x=>x.sset===o.sset).map(x=>x.symI)).size}};});
  /* 工具 */
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="smooth"]')||tb.querySelector('button[data-t="shaper"]'));
  if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 16l4-4"/><rect x="6.5" y="8.5" width="4" height="4" rx="1" transform="rotate(45 8.5 10.5)"/><circle cx="13" cy="5" r="1.2"/><circle cx="16" cy="8" r="1"/><circle cx="12.5" cy="9.5" r=".9"/><circle cx="16.5" cy="3.5" r=".8"/></svg><span>噴灑</span>';
    b.dataset.t='spray';b.title='符號噴灑器（Shift+S）：拖曳撒很多個符號，Alt 拖＝吸掉';b.setAttribute('aria-label',b.title);b.onclick=()=>setTool('spray');after?after.after(b):tb.append(b);}
  Object.assign(LABEL,{spray:'符號噴灑'});Object.assign(HINTS,{spray:'在畫面上拖曳撒符號（Alt 拖＝吸掉，[ ] 改範圍）；上方小條選符號和密度'});
  let D=null,ring=null,bar=null;
  function showRing(e){if(S.tool!=='spray'){ring&&ring.remove();ring=null;return;}if(!ring){ring=document.createElement('div');ring.style.cssText='position:fixed;pointer-events:none;border:1.5px dashed #ffb02e;border-radius:50%;z-index:40;box-shadow:0 0 0 1px #0006';document.body.append(ring);}
    const d=SP.r*S.zoom*2;Object.assign(ring.style,{width:d+'px',height:d+'px',left:(e.clientX-d/2)+'px',top:(e.clientY-d/2)+'px',borderColor:e.altKey?'#ff5a5a':'#ffb02e'});}
  function showBar(){if(S.tool!=='spray'){bar&&bar.remove();bar=null;return;}if(bar){fillBar();return;}bar=document.createElement('div');bar.className='spBar';bar.style.cssText='position:fixed;top:58px;left:50%;transform:translateX(-50%);z-index:45;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:10px;padding:6px 10px;display:flex;gap:8px;align-items:center;font-size:12px;box-shadow:0 4px 14px #0006';document.body.append(bar);fillBar();}
  function fillBar(){const L=symList();bar.innerHTML='';const lab=t=>{const s=document.createElement('span');s.textContent=t;return s;};
    if(!L.length){bar.append(lab('還沒有符號：先選東西，到「物件 → 符號庫」做成符號'));return;}
    const s=document.createElement('select');s.id='spSym';L.forEach(x=>s.append(new Option(x.name,x.id)));s.value=(symOf()||L[0]).id;s.onchange=()=>{SP.sym=+s.value;s.blur();};SP.sym=+s.value;
    const R=(t,k,mn,mx,st)=>{const i=document.createElement('input');i.type='range';i.min=mn;i.max=mx;i.step=st;i.value=SP[k];i.id='sp_'+k;i.style.width='70px';i.oninput=()=>{SP[k]=+i.value;saveSP();};i.onchange=()=>i.blur();bar.append(lab(t),i);};
    bar.append(lab('符號'),s);R('範圍','r',5,400,1);R('密度','den',.5,30,.5);R('大小','size',10,300,1);R('大小隨機','sj',0,90,1);R('角度隨機','rot',0,180,1);}
  const _st=setTool;setTool=function(t){const r=_st.apply(this,arguments);try{showBar();}catch(e){}return r;};
  svg.addEventListener('pointermove',e=>{showRing(e);if(!D)return;e.stopImmediatePropagation();const p=toDoc(e);const q=D.pts[D.pts.length-1];if(Math.hypot(p.x-q[0],p.y-q[1])<2)return;D.pts.push([p.x,p.y]);
    if(D.dots){const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',p.x);c.setAttribute('cy',p.y);c.setAttribute('r',3/S.zoom);c.setAttribute('fill',D.alt?'#ff5a5a':'#ffb02e');D.dots.append(c);}},true);
  svg.addEventListener('pointerleave',()=>{ring&&ring.remove();ring=null;});
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='spray'||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();if(!e.altKey&&!symOf()){toast('還沒有符號：先選東西，到「物件 → 符號庫」做成符號');return;}
    svg.setPointerCapture(e.pointerId);const p=toDoc(e);D={pts:[[p.x,p.y]],alt:e.altKey,seed:Date.now()%100000};
    try{const w=document.getElementById('world')||svg;D.dots=document.createElementNS('http://www.w3.org/2000/svg','g');D.dots.setAttribute('pointer-events','none');w.append(D.dots);}catch(_){D.dots=null;}},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;try{d.dots&&d.dots.remove();}catch(_){}
    try{const r=d.alt?suck({points:d.pts}):spray({points:d.pts,seed:d.seed});if(d.alt&&!r.removed){toast('沒有碰到符號分身');render();return;}commit();buildProps&&buildProps();toast(d.alt?'吸掉 '+r.removed+' 個':'撒了 '+r.placed+' 個');}catch(err){toast(err.message);render();}},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(e.key==='S'&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();setTool('spray');return;}
    if(S.tool==='spray'&&(e.key==='['||e.key===']')){e.preventDefault();e.stopImmediatePropagation();SP.r=Math.max(5,Math.min(400,Math.round(SP.r*(e.key===']'?1.25:.8))));saveSP();toast('範圍 '+SP.r);if(bar)fillBar();}},true);
  /* 屬性面板：選到噴出來的分身時 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const o=selObjs().find(x=>x.sset);const P=$('#props');if(!o||!P)return r;const n=new Set(S.objs.filter(x=>x.sset===o.sset).map(x=>x.symI)).size;
    const box=document.createElement('div');box.className='spBox';box.innerHTML='<h4>噴出來的符號</h4>';const b=document.createElement('button');b.id='bSpSet';b.textContent='選取這一次噴的全部（'+n+' 個）';b.onclick=()=>{runCmd('symbol.selectSet',{});buildProps();render();};box.append(b);P.prepend(box);}catch(e){}return r;};
  const M=Object.fromEntries(MENUS.map(([n,it])=>[n,it]));if(M['物件'])M['物件'].push(['符號噴灑器（撒很多個符號）','Shift+S',()=>setTool('spray')]);
})();

/* v372 用最上面的形狀做封套（像向量軟體「封套扭曲：用上層物件建立」，做法自己寫）：選好幾個物件，最上面那個封閉形狀當「外框」，
   下面選的東西（文字先轉外框）整組塞進這個形狀裡。做法：外框形狀沿邊取樣，找最靠近外框四個角的四點，把邊分成上、右、下、左四段（照長度取位置），
   用 Coons 曲面（四條邊混合）把原本內容的外框 (u,v) 對到形狀裡；每段曲線先切小段（warpSplit）再搬錨點和把手，所以還是可以編輯的路徑。
   外框形狀做完會拿掉（keep＝留著）。不是即時封套：改外框形狀不會跟著變，要復原重做。 */
(function(){
  function bboxOf(ps){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ps.forEach(p=>p.subs.forEach(s=>s.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x);y1=Math.max(y1,n.y);})));return{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};}
  function chainFn(pts){const L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));const T=L[L.length-1]||1;
    return t=>{const s=Math.max(0,Math.min(1,t))*T;let i=1;while(i<L.length-1&&L[i]<s)i++;const a=pts[i-1],b=pts[i],d=(L[i]-L[i-1])||1,k=(s-L[i-1])/d;return[a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k];};}
  /* 外框形狀 → (u,v)∈[0,1]² 對到形狀裡的點 */
  function coons(env){let P=flat(env);if(!P)throw new Error('最上面的物件要是單一封閉形狀（矩形、橢圓、封閉路徑）');
    if(env.rot){const b=boxOf(env),a=rad(env.rot);P=P.map(p=>{const q=rotP(p.x,p.y,b.cx,b.cy,a);return{x:q[0],y:q[1]};});}
    let A=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];A+=a.x*b.y-b.x*a.y;}if(A<0)P=P.slice().reverse();
    const xs=P.map(p=>p.x),ys=P.map(p=>p.y),X0=Math.min(...xs),X1=Math.max(...xs),Y0=Math.min(...ys),Y1=Math.max(...ys);
    const near=(cx,cy)=>{let bi=0,bd=1e18;P.forEach((p,i)=>{const d=(p.x-cx)**2+(p.y-cy)**2;if(d<bd){bd=d;bi=i;}});return bi;};
    const c=[near(X0,Y0),near(X1,Y0),near(X1,Y1),near(X0,Y1)],n=P.length,fw=(a,b)=>(b-a+n)%n;
    if(new Set(c).size<4||fw(c[0],c[1])+fw(c[1],c[2])+fw(c[2],c[3])+fw(c[3],c[0])!==n)throw new Error('這個形狀找不到上下左右四個邊（太細或太怪），請換一個形狀');
    const seg=(a,b)=>{const r=[];for(let i=a;;i=(i+1)%n){r.push(P[i]);if(i===b)break;}return r;};
    const T=chainFn(seg(c[0],c[1])),R=chainFn(seg(c[1],c[2])),B=chainFn(seg(c[2],c[3]).reverse()),Lf=chainFn(seg(c[3],c[0]).reverse());
    const k=[P[c[0]],P[c[1]],P[c[2]],P[c[3]]];
    return(u,v)=>{const t=T(u),b=B(u),l=Lf(v),r=R(v),o=[0,0];for(let j=0;j<2;j++){const K=j?'y':'x';o[j]=(1-v)*t[j]+v*b[j]+(1-u)*l[j]+u*r[j]-((1-u)*(1-v)*k[0][K]+u*(1-v)*k[1][K]+u*v*k[2][K]+(1-u)*v*k[3][K]);}return o;};}
  function pick(a){a=a||{};const sel=Array.isArray(a.objects)?a.objects.map(i=>byId(+i)).filter(Boolean):selObjs();
    let env=a.envelope!=null?byId(+a.envelope):null;if(a.envelope!=null&&!env)throw new Error('找不到外框物件 '+a.envelope);
    if(!env){const c=sel.filter(o=>!o.isMask&&['rect','ellipse','path'].includes(o.type)).sort((x,y)=>S.objs.indexOf(y)-S.objs.indexOf(x));env=c[0];}
    if(!env)throw new Error('先選好幾個物件：最上面放一個封閉形狀當外框');const items=sel.filter(o=>o!==env&&!o.isMask&&['rect','ellipse','path','text'].includes(o.type));
    if(!items.length)throw new Error('除了外框形狀，還要選要塞進去的形狀或文字（圖片不行）');return{env,items};}
  function apply(a){a=a||{};const{env,items}=pick(a),F=coons(env),fid=Math.max(1,Math.min(12,Math.round(+a.fidelity||0)));
    const t=items.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]),ps=t.map(o=>warpPrep(o)).filter(Boolean),bx=bboxOf(ps);
    const f=(x,y)=>F((x-bx.x)/bx.w,(y-bx.y)/bx.h);
    const res=ps.map(p=>{const n={...p,subs:p.subs.map(s=>warpSplit(s,fid>1?fid:(s.nodes.length>60?1:s.nodes.length>20?3:6)))};mapSubs(n,n,f);return n;});
    res.forEach(n=>{const i=S.objs.findIndex(o=>o.id===n.id);if(i>=0)S.objs[i]=n;});
    if(!a.keep){const i=S.objs.indexOf(env);if(i>=0)S.objs.splice(i,1);}S.sel=res.map(n=>n.id);S._lbl='封套（用上面的形狀）';commit();render();buildProps();
    return{objects:res.length,envelope:env.id,kept:!!a.keep,box:bx};}
  reg('object.envelope','用最上面的形狀當外框，把下面選的形狀、文字塞進去彎成那個形狀（文字會先轉外框）','objects（id 陣列，預設選取）、envelope（外框物件 id，預設＝選取裡最上面的封閉形狀）、keep（true＝外框形狀留著）、fidelity（每段曲線切幾份 1-12，預設自動）',a=>apply(a));
  window.aiEnvelope={apply,coons};
  const m=MENUS.find(m=>m[0]==='效果');if(m){const i=m[1].findIndex(it=>it&&it[0].startsWith('網格封套'));m[1].splice(i>=0?i+1:m[1].length,0,['封套：用最上面的形狀（塞進圓形、拱形…）','',()=>{try{const r=apply({});toast('已塞進外框形狀（'+r.objects+' 個物件），錨點可以再用直接選取調');}catch(e){toast(e.message);}}]);}
})();
/* v378 虛線對齊轉角和路徑結尾＋自訂虛線（像 Illustrator 線條面板的虛線：虛線、間隔最多三組，「對齊轉角和路徑結尾」）
   o.stroke.dash 照舊是「線寬的倍數」逗號字串；o.stroke.dal＝對齊：把線照轉角（不平滑的錨點）和路徑兩端切成一段一段，
   每段把虛線圖樣等比例伸縮成整數個，頭尾都是完整的虛線（轉角兩邊的虛線接成 L 形），沒有轉角的封閉路徑（圓）照整圈平均。
   做法：spec 包一層把本體的線拿掉，另外畫一條「只有虛線那些小段」的線（toSVG 的 aiDashSVG、畫面 syncAp 包一層），所以 PDF 也是向量。 */
(function(){
  const pat=o=>{const st=o.stroke;if(!st||!st.dash)return null;const w=Math.max(.1,st.w||1),v=String(st.dash).split(',').map(Number).filter(x=>x>=0);if(v.length<2||!v.some(x=>x>0))return null;return(v.length%2?v.concat(v):v).map(x=>Math.max(x*w,.01));};
  const on=o=>o&&o.stroke&&o.stroke.on&&o.stroke.dal&&pat(o)&&!o.stroke.al&&(o.type==='path'||o.type==='rect'||o.type==='ellipse')&&!(typeof hasWp==='function'&&hasWp(o));
  const B=(a,b,t)=>{const m=1-t;return{x:m*m*m*a.x+3*m*m*t*a.ox+3*m*t*t*b.ix+t*t*t*b.x,y:m*m*m*a.y+3*m*m*t*a.oy+3*m*t*t*b.iy+t*t*t*b.y};};
  const smooth=n=>{const ax=n.ix-n.x,ay=n.iy-n.y,bx=n.ox-n.x,by=n.oy-n.y,la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);if(la<1e-6||lb<1e-6)return false;return (ax*bx+ay*by)/(la*lb)<-.996;};
  function runs(s){/* 回傳每一段（轉角之間）的取樣點；closedRing＝整圈都平滑 */const n=s.nodes,N=n.length;if(N<2)return[];const seg=[];for(let i=0;i<N-1;i++)seg.push([i,i+1]);if(s.closed)seg.push([N-1,0]);
    const samp=([a,b])=>{const A=n[a],C=n[b];const L=[];for(let k=0;k<=24;k++)L.push(B(A,C,k/24));return L;};
    const cut=i=>!smooth(n[i]);/* 錨點 i 是轉角 */let start=0;if(s.closed){const c=seg.findIndex(([a])=>cut(a));if(c<0){const pts=[];seg.forEach((g,j)=>{const q=samp(g);pts.push(...(j?q.slice(1):q));});return[{pts,ring:true}];}start=c;}
    const R=[];let cur=null;for(let j=0;j<seg.length;j++){const g=seg[(start+j)%seg.length];if(!cur||cut(g[0])&&(j>0||s.closed)){if(cur)R.push(cur);cur={pts:samp(g)};}else cur.pts.push(...samp(g).slice(1));}if(cur)R.push(cur);return R;}
  function dashRun(r,P){const pts=r.pts,cl=[0];for(let i=1;i<pts.length;i++)cl.push(cl[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));const L=cl[cl.length-1];if(L<1e-6)return'';
    const T=P.reduce((x,y)=>x+y,0);let k,off=0;if(r.ring){const n=Math.max(1,Math.round(L/T));k=L/(n*T);off=-P[0]*k/2;}else{const n=Math.max(0,Math.round((L-P[0])/T));k=L/(n*T+P[0]);}
    const at=d=>{d=Math.max(0,Math.min(L,d));let lo=0,hi=cl.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cl[m]<=d)lo=m;else hi=m;}const t=(d-cl[lo])/((cl[hi]-cl[lo])||1);return{x:pts[lo].x+(pts[hi].x-pts[lo].x)*t,y:pts[lo].y+(pts[hi].y-pts[lo].y)*t,i:lo};};
    const piece=(d0,d1)=>{if(d1-d0<1e-6)return'';const a=at(d0),b=at(d1);let s=`M${R1(a.x)} ${R1(a.y)}`;for(let i=a.i+1;i<=b.i;i++)if(cl[i]>d0&&cl[i]<d1)s+=`L${R1(pts[i].x)} ${R1(pts[i].y)}`;return s+`L${R1(b.x)} ${R1(b.y)}`;};
    let d='',pos=off,i=0,guard=0;while(pos<L-1e-6&&guard++<20000){const len=P[i%P.length]*k;if(i%2===0){const a=Math.max(0,pos),b=Math.min(L,pos+len);if(b>a)d+=piece(a,b);}
      pos+=len;i++;}
    if(r.ring&&off<0){/* 最後一段接回開頭那半段 */}
    return d;}
  const R1=v=>Math.round(v*100)/100;
  function dashD(o){const P=pat(o);if(!P)return'';const p=o.type==='path'?o:toPath(Object.assign({},o,{rot:0}));let d='';for(const s of p.subs||[])for(const r of runs(s))d+=dashRun(r,P);return d;}
  const _spec=spec;spec=function(o){const r=_spec.apply(this,arguments);try{if(on(o)&&r&&r.a){Object.defineProperty(r.a,'__ds',{value:{stroke:r.a.stroke,w:r.a['stroke-width'],cap:r.a['stroke-linecap'],join:r.a['stroke-linejoin']},enumerable:false,configurable:true});r.a.stroke='none';delete r.a['stroke-dasharray'];}}catch(e){}return r;};
  const esc2=v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  window.aiDashSVG=function(o,a){if(!a||!a.__ds||!on(o))return'';const q=a.__ds;return `<path d="${dashD(o)}" fill="none" stroke="${esc2(q.stroke)}" stroke-width="${q.w}" stroke-linecap="${q.cap||'butt'}" stroke-linejoin="${q.join||'miter'}"${o.opacity<1?` opacity="${o.opacity}"`:''}${a.transform?` transform="${a.transform}"`:''}/>`;};
  const _sa=syncAp;syncAp=function(o,e){_sa.apply(this,arguments);try{if(!on(o)||!V(o)||o.isMask||!e.parentNode)return;const{a}=spec(o),q=a.__ds;if(!q)return;
    const c=sv('path',{d:dashD(o),fill:'none',stroke:q.stroke,'stroke-width':q.w,'stroke-linecap':q.cap||'butt','stroke-linejoin':q.join||'miter','data-id':o.id});if(o.opacity<1)c.setAttribute('opacity',o.opacity);if(a.transform)c.setAttribute('transform',a.transform);if(a.style)c.setAttribute('style',a.style);if(a.filter)c.setAttribute('filter',a.filter);
    e.parentNode.insertBefore(c,e.nextSibling);const L=apEls.get(o.id)||[];L.push(c);apEls.set(o.id,L);}catch(er){}};
  function setDash(a){const ids=a.objects||S.sel;const list=ids.map(byId).filter(o=>o&&o.stroke);if(!list.length)throw new Error('先選有線條的物件');
    let dash=null;if(a.pattern!=null){const v=(Array.isArray(a.pattern)?a.pattern:String(a.pattern).split(/[,，\s]+/)).filter(x=>x!=='').map(Number);if(!v.length)dash='';else{if(v.some(x=>!(x>=0))||v.length>6)throw new Error('虛線用「虛線, 間隔」最多三組（6 個數字），單位是畫布像素');if(!v.some(x=>x>0))throw new Error('虛線長度不能全部是 0');dash=v;}}
    list.forEach(o=>{if(dash!=null){const w=Math.max(.1,o.stroke.w||1);o.stroke.dash=dash===''?'':dash.map(x=>Math.round(x/w*1000)/1000).join(',');if(dash!=='')o.stroke.on=true;}
      if(a.align!=null){if(a.align)o.stroke.dal=1;else delete o.stroke.dal;}
      if(a.cap!=null){if(!['butt','round','square'].includes(a.cap))throw new Error('端點用 butt／round／square');o.stroke.cap=a.cap;}});
    S._lbl='虛線';return list.map(o=>({id:o.id,dash:o.stroke.dash,align:!!o.stroke.dal,px:o.stroke.dash?o.stroke.dash.split(',').map(x=>Math.round(x*o.stroke.w*100)/100):[]}));}
  reg('stroke.dash','虛線：自訂虛線和間隔（畫布像素，最多三組），對齊轉角和路徑結尾','pattern（"12, 6" 或 [12,6,2,6]；空白＝實線）, align（true＝對齊轉角和路徑結尾）, cap（butt/round/square）, objects',a=>{const r=setDash(a);commit();return r;});
  /* 介面：外框段落「粗細」那列後面加一列 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const P=$('#props')||document.getElementById('props');const o=S.sel.length===1&&byId(S.sel[0]);if(!P||!o||!o.stroke||P.querySelector('.dashBox'))return r;
    const rows=[...P.querySelectorAll('.row,div')].filter(d=>d.firstChild&&d.firstChild.textContent==='粗細');const host=rows[0];if(!host)return r;
    const b=document.createElement('div');b.className='dashBox';b.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px;margin:4px 0';
    const w=Math.max(.1,o.stroke.w||1),cur=o.stroke.dash?o.stroke.dash.split(',').map(x=>Math.round(x*w*100)/100).join(', '):'';
    b.innerHTML=`<span>自訂虛線</span><input id="aiDashPat" placeholder="虛線, 間隔（像素）" style="width:118px" value="${cur}"><label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="aiDashAl"${o.stroke.dal?' checked':''}>對齊轉角和路徑結尾</label>`;
    host.after(b);const ip=b.querySelector('#aiDashPat');const go=()=>{try{setDash({pattern:ip.value});commit();buildProps();}catch(e){toast(e.message);}};ip.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go();}};ip.onchange=go;
    b.querySelector('#aiDashAl').onchange=e=>{try{if(e.target.checked&&!o.stroke.dash)setDash({pattern:[Math.round(w*4),Math.round(w*2)]});setDash({align:e.target.checked});commit();buildProps();}catch(er){toast(er.message);}};}catch(e){}return r;};
  window.aiDash={dashD,on,set:setDash};
})();

/* v384 資料合併（像向量軟體的「變數／資料組」：名片、員工證、價目卡一次做很多張）：
   CSV（逗號／Tab／分號自動判斷，可從 Excel、Google 試算表直接複製貼上）第一列＝物件名稱（物件面板點兩下改名），同名的物件全部一起換：
   文字＝換字（\n＝換行）；圖片＝換成同名的圖（選的圖片檔用檔名比對、可省副檔名，或格子寫網址／data:），照原本的框「整張放進」置中；
   形狀、路徑＝填 #色碼；任何物件填「顯示／隱藏」＝開關；「檔名」欄＝輸出檔名；空白格＝不改。
   匯出：每列先還原再套，照目前畫板 toSVG，PNG（倍數）／SVG 一列一個檔（rabyZip）、PDF＝一份多頁（一列一頁，名片拿去印），做完原本的物件換回來，不進步驟記錄。 */
(function(){
  const IMG={};/* 圖片檔名（去副檔名、小寫）→ dataURL */
  function parse(txt){txt=String(txt||'').replace(/^\uFEFF/,'');const first=txt.split(/\r?\n/)[0]||'';const cnt=c=>first.split(c).length-1;const sep=cnt('\t')>0?'\t':cnt(';')>cnt(',')?';':',';
    const rows=[];let row=[],cur='',q=false;for(let i=0;i<txt.length;i++){const ch=txt[i];if(q){if(ch==='"'){if(txt[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=ch;continue;}
      if(ch==='"'&&cur==='')q=true;else if(ch===sep){row.push(cur);cur='';}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&txt[i+1]==='\n')i++;row.push(cur);cur='';if(row.some(v=>v!==''))rows.push(row);row=[];}else cur+=ch;}
    row.push(cur);if(row.some(v=>v!==''))rows.push(row);if(!rows.length)throw new Error('沒有資料');const head=rows[0].map(s=>s.trim());return{head,rows:rows.slice(1)};}
  const isFile=h=>/^(檔名|filename|file)$/i.test(h);
  const kindOf=o=>o.type==='text'?'文字':o.type==='image'?'圖片':'顏色';
  function check(csv){const{head,rows}=parse(csv);const out=head.map(h=>{if(isFile(h))return{name:h,kind:'檔名',count:0};const os=S.objs.filter(o=>o.name===h);return{name:h,kind:os.length?[...new Set(os.map(kindOf))].join('／'):'找不到',count:os.length};});
    return{rows:rows.length,fields:out,missing:out.filter(f=>f.kind==='找不到').map(f=>f.name)};}
  const key=s=>String(s||'').trim().toLowerCase().replace(/\.(png|jpe?g|webp|gif|svg)$/,'');
  async function toData(v){if(/^data:/.test(v))return v;const k=key(v.split(/[\\/]/).pop());if(IMG[k])return IMG[k];if(/^(https?:|\/|\.)/.test(v)){const r=await fetch(v);if(!r.ok)throw new Error('讀不到圖片 '+v);const b=await r.blob();return await new Promise(res=>{const f=new FileReader();f.onload=()=>res(f.result);f.readAsDataURL(b);});}return null;}
  const dims=u=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res([i.naturalWidth,i.naturalHeight]);i.onerror=()=>rej(new Error('圖片打不開'));i.src=u;});
  async function applyRow(head,r,notes){for(let j=0;j<head.length;j++){const h=head[j];if(isFile(h))continue;let v=(r[j]??'').trim();if(v==='')continue;const os=S.objs.filter(o=>o.name===h);if(!os.length)continue;
      for(const o of os){if(/^(顯示|show)$/i.test(v)){o.visible=true;continue;}if(/^(隱藏|hide)$/i.test(v)){o.visible=false;continue;}
        if(o.type==='text'){o.text=v.replace(/\\n/g,'\n');continue;}
        if(o.type==='image'){const u=await toData(v);if(!u){notes.push('找不到圖片「'+v+'」');continue;}const[w,hh]=await dims(u);const bw=o._bw||o.w,bh=o._bh||o.h,cx=o.x+o.w/2,cy=o.y+o.h/2,k=Math.min(bw/w,bh/hh);o._bw=bw;o._bh=bh;o.w=w*k;o.h=hh*k;o.x=cx-o.w/2;o.y=cy-o.h/2;o.href=u;continue;}
        if(/^#?[0-9a-f]{6}$|^#?[0-9a-f]{3}$/i.test(v)){let c=v[0]==='#'?v:'#'+v;if(c.length===4)c='#'+c.slice(1).split('').map(x=>x+x).join('');o.fill={...o.fill,t:'solid',c};continue;}
        notes.push('「'+h+'」是形狀，要填 #色碼（收到「'+v+'」）');}}}
  const snap=()=>S.objs.map(o=>JSON.parse(JSON.stringify(o)));
  const restore=s=>{S.objs=s;if(typeof render==='function')render();};
  function pickRows(n,spec){if(!spec)return[...Array(n).keys()];const set=new Set();String(spec).split(/[,，、\s]+/).filter(Boolean).forEach(p=>{const m=p.match(/^(\d+)(?:-(\d+|end))?$/);if(!m)throw new Error('rows 寫法像 "1-3, 5"');const a=+m[1],b=m[2]==='end'?n:m[2]?+m[2]:a;for(let i=a;i<=b;i++)if(i>=1&&i<=n)set.add(i-1);});return[...set].sort((a,b)=>a-b);}
  const safe=s=>String(s).replace(/[\\/:*?"<>|\n\r]/g,'_').slice(0,80);
  async function svgPng(svg,bd,k){const u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));try{const im=new Image();await new Promise((res,rej)=>{im.onload=res;im.onerror=()=>rej(new Error('畫不出來'));im.src=u;});const c=document.createElement('canvas');c.width=Math.round(bd.w*k);c.height=Math.round(bd.h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(r,'image/png'));}finally{URL.revokeObjectURL(u);}}
  async function exportData(a){a=a||{};const{head,rows}=parse(a.csv);const idx=pickRows(rows.length,a.rows);if(!idx.length)throw new Error('沒有要做的列');if(idx.length>500)throw new Error('一次最多 500 張');
    const fmt=(a.format||'pdf').toLowerCase();if(!['png','svg','pdf'].includes(fmt))throw new Error('format 要是 png、svg、pdf');const bd=curBoard(),k=+a.scale||2,fi=head.findIndex(isFile),s0=snap(),notes=[],files=[],svgs=[],used={};
    try{for(let n=0;n<idx.length;n++){const r=rows[idx[n]];S.objs=s0.map(o=>JSON.parse(JSON.stringify(o)));await applyRow(head,r,notes);const svg=toSVG(bd);
        let nm=safe((fi>=0&&r[fi]&&r[fi].trim())||((a.name||bd.name||'資料')+'-'+String(idx[n]+1).padStart(2,'0')));if(used[nm])nm+='-'+(++used[nm]);else used[nm]=1;
        if(fmt==='pdf')svgs.push(svg);else if(fmt==='svg')files.push({name:nm+'.svg',blob:new Blob([svg],{type:'image/svg+xml'})});else files.push({name:nm+'.png',blob:await svgPng(svg,bd,k)});
        if(a.onProgress)a.onProgress(n+1,idx.length);}}
    finally{restore(s0);}
    let blob,name;if(fmt==='pdf'){if(!window.rabySvgPdf)throw new Error('PDF 元件還在載入');const p=boardPpi(bd);blob=await rabySvgPdf.make(svgs,{dpi:300,ppis:svgs.map(()=>p)});name=safe(a.name||bd.name||'資料合併')+'.pdf';}
    else if(files.length===1&&!a.zip){blob=files[0].blob;name=files[0].name;}else{blob=await rabyZip(files);name=safe(a.name||'資料合併')+'.zip';}
    if(!a.noDownload)download(blob,name);const uniqNotes=[...new Set(notes)];if(uniqNotes.length)toast(uniqNotes.slice(0,3).join('；'));
    return{count:idx.length,format:fmt,file:name,size:blob.size,pages:fmt==='pdf'?svgs.length:undefined,notes:uniqNotes,_blob:a.noDownload?blob:undefined};}
  async function preview(a){a=a||{};const{head,rows}=parse(a.csv);const i=(+a.row||1)-1;if(!rows[i])throw new Error('沒有第 '+(i+1)+' 列');const notes=[];await applyRow(head,rows[i],notes);S._lbl='套用資料第 '+(i+1)+' 列';commit();return{row:i+1,notes:[...new Set(notes)]};}
  function headerFromDoc(){const ns=[...new Set(S.objs.filter(o=>o.visible!==false&&(o.type==='text'||o.type==='image'||!/^(矩形|橢圓|路徑|文字|圖片) \d+$/.test(o.name))).map(o=>o.name))];return ns.concat('檔名').join(',')+'\n'+ns.map(n=>{const o=S.objs.find(x=>x.name===n);return o.type==='text'?'"'+String(o.text).replace(/\n/g,'\\n').replace(/"/g,'""')+'"':o.type==='image'?'':(o.fill&&o.fill.c)||'';}).join(',')+',';}
  async function addImages(list){let n=0;for(const f of list){if(typeof f==='string'){const r=await fetch(f);const b=await r.blob();IMG[key(f.split('/').pop())]=await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.readAsDataURL(b);});}else IMG[key(f.name)]=await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.readAsDataURL(f);});n++;}return{images:Object.keys(IMG).length,added:n};}
  reg('data.check','資料合併：檢查 CSV 每一欄對到哪些物件','csv',a=>({nocommit:true,result:check((a||{}).csv)}));
  reg('data.preview','資料合併：把第幾列套到畫面上看看（可以 Ctrl+Z）','csv, row（從 1 開始）',a=>preview(a).then(r=>({nocommit:true,result:r})));
  reg('data.export','資料合併：一列做一張（PDF 一列一頁，PNG／SVG 打包 ZIP）','csv, rows（"1-3, 5"）, format（pdf/png/svg）, scale（PNG 倍數，預設 2）, name, zip, noDownload',a=>exportData(a).then(r=>({nocommit:true,result:r})));
  reg('data.images','資料合併：先載入要換的圖片（用檔名對應）','urls',a=>addImages((a&&a.urls)||[]).then(r=>({nocommit:true,result:r})));
  window.aiData={parse,check,exportData,preview,addImages,headerFromDoc,IMG};
  function ui(){document.querySelector('dialog.dmDlg')?.remove();const d=el('dialog','dmDlg');d.style.cssText='width:560px;max-width:94vw;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px';
    d.innerHTML=`<h3 style="margin:0 0 6px">資料合併（一列做一張）</h3><div class="hint" style="font-size:12px;opacity:.8">第一列寫物件的名字（物件面板點兩下改名）。文字＝換字、圖片＝換圖（寫檔名）、形狀＝填 #色碼，填「隱藏」可以藏起來，「檔名」欄＝輸出的檔名。可以直接從 Excel 複製貼上。</div>
    <textarea class="dmCsv" style="width:100%;height:150px;margin-top:8px;font-family:monospace;font-size:12px"></textarea>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="dmHead">從畫面上的物件做標題列</button><button class="dmImg">選要換的圖片…</button><span class="dmImgN" style="font-size:12px;opacity:.8"></span></div>
    <div class="dmInfo" style="font-size:12px;min-height:40px;background:rgba(255,255,255,.05);border-radius:8px;padding:6px"></div>
    <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><label>看第 <input class="dmRow" type="number" min="1" value="1" style="width:56px"> 列</label><button class="dmPrev">套到畫面看看</button>
    <label>格式 <select class="dmFmt"><option value="pdf">PDF（一列一頁）</option><option value="png">PNG（ZIP）</option><option value="svg">SVG（ZIP）</option></select></label><label>倍數 <select class="dmSc"><option>1</option><option selected>2</option><option>3</option></select></label></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><span class="dmProg" style="flex:1;font-size:12px"></span><button class="dmClose">關閉</button><button class="dmGo" style="background:var(--acc,#f90);color:#000">全部做出來</button></div>`;
    document.body.append(d);const $$=s=>d.querySelector(s),ta=$$('.dmCsv');ta.value=localStorage.getItem('raby_ai_datacsv')||'';
    const info=()=>{localStorage.setItem('raby_ai_datacsv',ta.value);if(!ta.value.trim()){$$('.dmInfo').textContent='貼上資料後這裡會顯示每一欄對到哪個物件。';return;}try{const c=check(ta.value);$$('.dmInfo').textContent=`${c.rows} 列資料。`+c.fields.map(f=>`${f.name}→${f.kind}${f.count>1?'×'+f.count:''}`).join('，')+(c.missing.length?`。找不到：${c.missing.join('、')}（要先把物件改成這個名字）`:'');}catch(e){$$('.dmInfo').textContent=e.message;}};
    ta.oninput=info;info();$$('.dmImgN').textContent=Object.keys(IMG).length?`已載入 ${Object.keys(IMG).length} 張圖`:'';
    $$('.dmHead').onclick=()=>{ta.value=headerFromDoc();info();};
    $$('.dmImg').onclick=()=>{const f=el('input');f.type='file';f.accept='image/*';f.multiple=true;f.onchange=async()=>{const r=await addImages([...f.files]);$$('.dmImgN').textContent=`已載入 ${r.images} 張圖`;};f.click();};
    $$('.dmPrev').onclick=async()=>{try{const r=await preview({csv:ta.value,row:$$('.dmRow').value});if(r.notes.length)toast(r.notes.join('；'));}catch(e){toast(e.message);}};
    $$('.dmClose').onclick=()=>d.close();d.onclose=()=>d.remove();
    $$('.dmGo').onclick=async()=>{const b=$$('.dmGo');b.disabled=true;try{const r=await exportData({csv:ta.value,format:$$('.dmFmt').value,scale:+$$('.dmSc').value,onProgress:(i,n)=>$$('.dmProg').textContent=`做第 ${i}／${n} 張…`});$$('.dmProg').textContent=`做好 ${r.count} 張（${r.file}）`;}catch(e){toast(e.message);$$('.dmProg').textContent='';}finally{b.disabled=false;}};
    d.showModal();}
  window.aiData.ui=ui;
  try{const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['資料合併（名片、員工證一次做很多張）…','',ui]);}catch(e){}
})();

/* v390 AI 漸層網格（像向量軟體的「漸層網格」，做法自己寫）：fill={t:'mesh',mp:[[[u,v,'#色碼']…（欄+1 個）]…（列+1 列）],c}（u,v＝物件外框裡 0-1 的位置）。
   畫法：網格點的位置和顏色都用 Catmull-Rom 在兩個方向平滑內插（網格線是彎的、顏色是連續的），在長邊 256 的小畫布切成 96×96 個小四邊形畫好當 PNG，
   gradDefs 包一層輸出跟自由漸層一樣的 pattern（所以畫面、SVG、PNG 一樣，PDF 變圖片），最後剪在物件形狀裡。
   操作：選取／直接選取工具選到網格物件時畫網格線和點：拖點＝移動、點＝選這點（右邊改顏色）、Alt 點形狀裡面＝在那裡加一條橫線＋一條直線（顏色取那裡目前的混色）。 */
(function(){
  const CACHE=new Map();const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const toHex=c=>'#'+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
  const isHex=v=>/^#[0-9a-f]{6}$/i.test(String(v||''));
  function mix(h,t,k){const a=hx(h),b=hx(t);return toHex(a.map((v,i)=>v+(b[i]-v)*k));}
  function defGrid(o,R,Cn){const c=isHex(o.fill.c)?o.fill.c:(o.fill.st&&o.fill.st[0]&&isHex(o.fill.st[0][1])?o.fill.st[0][1]:'#4d7cff');const g=[];
    for(let j=0;j<=R;j++){const row=[];for(let i=0;i<=Cn;i++){const u=i/Cn,v=j/R,d=Math.hypot(u-.42,v-.38);row.push([u,v,d<.25?mix(c,'#ffffff',.55*(1-d/.25)):mix(c,'#000000',Math.min(.35,(d-.25)*.6))]);}g.push(row);}return g;}
  const grid=o=>o.fill.mp&&o.fill.mp.length>1?o.fill.mp:(o.fill.mp=defGrid(o,3,3));
  const nodeV=n=>{const c=hx(n[2]);return[n[0],n[1],c[0],c[1],c[2]];};
  const cr=(p0,p1,p2,p3,f)=>{const f2=f*f,f3=f2*f;return p0.map((_,k)=>.5*(2*p1[k]+(-p0[k]+p2[k])*f+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*f2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*f3));};
  /* 用參數 s（0..欄）t（0..列）求位置和顏色 */
  function evalG(V,s,t){const R=V.length-1,Cn=V[0].length-1,cl=(v,m)=>Math.max(0,Math.min(m,v));const i=Math.min(Cn-1,Math.floor(s)),j=Math.min(R-1,Math.floor(t)),fs=s-i,ft=t-j;
    const rowAt=jj=>{const r=V[cl(jj,R)],p=k=>{if(k<0)return r[0].map((v,q)=>2*v-r[1][q]);if(k>Cn)return r[Cn].map((v,q)=>2*v-r[Cn-1][q]);return r[k];};return cr(p(i-1),p(i),p(i+1),p(i+2),fs);};
    const rw=k=>{if(k<0){const a=rowAt(0),b=rowAt(1);return a.map((v,q)=>2*v-b[q]);}if(k>R){const a=rowAt(R),b=rowAt(R-1);return a.map((v,q)=>2*v-b[q]);}return rowAt(k);};
    const o=cr(rw(j-1),rw(j),rw(j+1),rw(j+2),ft);for(let k=2;k<5;k++)o[k]=Math.max(0,Math.min(255,o[k]));return o;}
  const vals=o=>grid(o).map(r=>r.map(nodeV));
  function raster(o,bw,bh){const G=grid(o),M=Math.max(bw,bh)||1,ar=[(bw||1)/M,(bh||1)/M],k=JSON.stringify([G,ar.map(v=>+v.toFixed(2))]);if(CACHE.has(k))return CACHE.get(k);
    const V=G.map(r=>r.map(nodeV)),R=V.length-1,Cn=V[0].length-1,N=256,w=Math.max(8,Math.round(N*ar[0])),h=Math.max(8,Math.round(N*ar[1])),cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');
    x.fillStyle=G[0][0][2];x.fillRect(0,0,w,h);const S1=96,P=[];for(let b=0;b<=S1;b++){const row=[];for(let a=0;a<=S1;a++)row.push(evalG(V,a/S1*Cn,b/S1*R));P.push(row);}
    x.lineJoin='round';x.lineWidth=1.2;for(let b=0;b<S1;b++)for(let a=0;a<S1;a++){const q=[P[b][a],P[b][a+1],P[b+1][a+1],P[b+1][a]],c=evalG(V,(a+.5)/S1*Cn,(b+.5)/S1*R),col=`rgb(${c[2]|0},${c[3]|0},${c[4]|0})`;
      x.beginPath();q.forEach((p,n)=>n?x.lineTo(p[0]*w,p[1]*h):x.moveTo(p[0]*w,p[1]*h));x.closePath();x.fillStyle=col;x.strokeStyle=col;x.fill();x.stroke();}
    const u=cv.toDataURL('image/png');if(CACHE.size>200)CACHE.clear();CACHE.set(k,u);return u;}
  const _gd=gradDefs;gradDefs=function(){let s=_gd.apply(this,arguments);for(const o of S.objs){if(!V(o)||o.type==='image'||!o.fill||o.fill.t!=='mesh')continue;const b=boxOf(o);
      s+=`<pattern id="g${o.id}" patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1"><image href="${raster(o,b.w,b.h)}" x="0" y="0" width="1" height="1" preserveAspectRatio="none"/></pattern>`;}return s;};
  const elOf=o=>content.querySelector(`[data-id="${o.id}"]`);
  function toDoc(o,u,v){const e=elOf(o);if(!e)return null;const bb=e.getBBox(),p=svg.createSVGPoint();p.x=bb.x+u*bb.width;p.y=bb.y+v*bb.height;return p.matrixTransform(overlay.getScreenCTM().inverse().multiply(e.getScreenCTM()));}
  function toUV(o,cx,cy){const e=elOf(o);if(!e)return null;const bb=e.getBBox(),p=svg.createSVGPoint();p.x=cx;p.y=cy;const q=p.matrixTransform(e.getScreenCTM().inverse());return[(q.x-bb.x)/(bb.width||1),(q.y-bb.y)/(bb.height||1)];}
  const target=()=>{const l=selObjs();return l.length===1&&l[0].fill&&l[0].fill.t==='mesh'&&(S.tool==='select'||S.tool==='direct')?l[0]:null;};
  S.mpSel=null;
  /* 找參數：在網格上取樣，找最靠近 (u,v) 的 (s,t) */
  function paramAt(o,u,v){const V=vals(o),R=V.length-1,Cn=V[0].length-1,n=24;let best=[0,0],bd=1e9;for(let b=0;b<=n*R;b++)for(let a=0;a<=n*Cn;a++){const p=evalG(V,a/n,b/n),d=(p[0]-u)**2+(p[1]-v)**2;if(d<bd){bd=d;best=[a/n,b/n];}}return best;}
  function addLine(o,u,v){const V=vals(o),G=grid(o),[s,t]=paramAt(o,u,v),R=V.length-1,Cn=V[0].length-1;const node=(ss,tt)=>{const p=evalG(V,ss,tt);return[+p[0].toFixed(4),+p[1].toFixed(4),toHex(p.slice(2))];};
    if(Cn>=12||R>=12)throw new Error('網格最多 12×12 格');
    const ci=Math.min(Cn-1,Math.floor(s)),fs=s-ci,ri=Math.min(R-1,Math.floor(t)),ft=t-ri;const nG=[];const cols=[];for(let i=0;i<=Cn;i++){cols.push(i);if(i===ci&&fs>.04&&fs<.96)cols.push(s);}
    const rows=[];for(let j=0;j<=R;j++){rows.push(j);if(j===ri&&ft>.04&&ft<.96)rows.push(t);}
    if(cols.length===Cn+1&&rows.length===R+1)throw new Error('太靠近現有的網格線了，點遠一點');
    for(const tt of rows){const r=[];for(const ss of cols){if(Number.isInteger(ss)&&Number.isInteger(tt))r.push(G[tt][ss].slice());else r.push(node(ss,tt));}nG.push(r);}
    o.fill={...o.fill,mp:nG};const ri2=rows.indexOf(t)>=0?rows.indexOf(t):rows.findIndex(x=>x>t)-1,ci2=cols.indexOf(s)>=0?cols.indexOf(s):cols.findIndex(x=>x>s)-1;return[Math.max(0,ri2),Math.max(0,ci2)];}
  const _ov=drawOverlay;drawOverlay=function(){const r=_ov.apply(this,arguments);const o=target();if(!o)return r;const u=1/S.zoom,V=vals(o),R=V.length-1,Cn=V[0].length-1,n=16;
    const line=pts=>{const q=pts.map(p=>toDoc(o,p[0],p[1])).filter(Boolean);if(q.length<2)return;overlay.append(sv('path',{d:'M'+q.map(p=>p.x.toFixed(2)+' '+p.y.toFixed(2)).join('L'),fill:'none',stroke:'#4da3ff','stroke-width':u,'pointer-events':'none',opacity:.85}));};
    for(let j=0;j<=R;j++){const a=[];for(let k=0;k<=n*Cn;k++)a.push(evalG(V,k/n,j));line(a);}for(let i=0;i<=Cn;i++){const a=[];for(let k=0;k<=n*R;k++)a.push(evalG(V,i,k/n));line(a);}
    grid(o).forEach((row,j)=>row.forEach((p,i)=>{const q=toDoc(o,p[0],p[1]);if(!q)return;const on=S.mpSel&&S.mpSel[0]===j&&S.mpSel[1]===i;overlay.append(sv('rect',{x:q.x-4.5*u,y:q.y-4.5*u,width:9*u,height:9*u,fill:p[2],stroke:on?'#4da3ff':'#ffffff','stroke-width':(on?2.5:1.5)*u,'pointer-events':'none'}));}));return r;};
  function hitPt(o,e){const G=grid(o);for(let j=G.length-1;j>=0;j--)for(let i=G[j].length-1;i>=0;i--){const q=toDoc(o,G[j][i][0],G[j][i][1]);if(!q)continue;const p=svg.createSVGPoint();p.x=q.x;p.y=q.y;const s=p.matrixTransform(overlay.getScreenCTM());if(Math.hypot(s.x-e.clientX,s.y-e.clientY)<9)return[j,i];}return null;}
  svg.addEventListener('pointerdown',e=>{const o=target();if(!o||e.button!==0)return;const h=hitPt(o,e);
    if(!h){if(e.altKey&&e.target.closest&&e.target.closest(`[data-id="${o.id}"]`)){const uv=toUV(o,e.clientX,e.clientY);if(!uv)return;try{S.mpSel=addLine(o,uv[0],uv[1]);S._lbl='漸層網格加線';commit();}catch(er){toast(er.message);}render();buildProps();e.stopPropagation();e.preventDefault();}return;}
    e.stopPropagation();e.preventDefault();S.mpSel=h;let moved=false;const[j,i]=h;const mv=ev=>{const uv=toUV(o,ev.clientX,ev.clientY);if(!uv)return;moved=true;const G=grid(o).map(r=>r.map(p=>p.slice()));G[j][i][0]=+Math.max(-.5,Math.min(1.5,uv[0])).toFixed(4);G[j][i][1]=+Math.max(-.5,Math.min(1.5,uv[1])).toFixed(4);o.fill={...o.fill,mp:G};render();};
    const up=()=>{window.removeEventListener('pointermove',mv,true);window.removeEventListener('pointerup',up,true);if(moved){S._lbl='移動漸層網格的點';commit();}render();buildProps();};
    window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);render();buildProps();},true);
  const objsOf=a=>Array.isArray(a.objects)?a.objects.map(i=>S.objs.find(o=>o.id===+i)).filter(Boolean):a.object!=null?[byId(+a.object)].filter(Boolean):selObjs();
  function setMesh(objs,a){let n=0;if(a.color!=null&&!isHex(a.color))throw new Error('color 要是 #色碼');for(const o of objs){if(o.type==='image')continue;
      if(a.off){if(o.fill.t==='mesh'){o.fill={...o.fill,t:'solid',c:grid(o)[0][0][2]};n++;}continue;}
      let G=null;if(Array.isArray(a.grid)){G=a.grid.map(r=>r.map(p=>[+(+p[0]).toFixed(4),+(+p[1]).toFixed(4),isHex(p[2])?p[2]:(()=>{throw new Error('網格點顏色要是 #色碼');})()]));if(G.length<2||G.some(r=>r.length!==G[0].length||r.length<2))throw new Error('grid 每一列點數要一樣，至少 2×2 個點');}
      else if(a.rows!=null||a.cols!=null||o.fill.t!=='mesh'){const R=Math.max(1,Math.min(12,+a.rows||3)),Cn=Math.max(1,Math.min(12,+a.cols||+a.rows||3));if(a.color&&!isHex(a.color))throw new Error('color 要是 #色碼');const tmp={fill:{...o.fill,c:a.color||o.fill.c}};G=defGrid(tmp,R,Cn);}
      o.fill={...o.fill,t:'mesh',mp:G||grid(o)};n++;}return n;}
  reg('fill.mesh','漸層網格：在形狀裡放一張可以拖點、每點各自顏色的網格，做出立體、光澤的陰影','rows, cols（格數 1-12，預設 3）, color（主色，預設原本填色；中間會自動亮一點、邊緣暗一點）, grid（[[[u,v,"#色碼"]…]…] 直接給每個點）, off（true＝改回單色）, objects 或 object',a=>{a=a||{};const objs=objsOf(a);const n=setMesh(objs,a);if(!n)throw new Error('沒有選到可以填色的物件');S.mpSel=null;S._lbl=a.off?'拿掉漸層網格':'漸層網格';commit();render();buildProps();return objs.map(o=>({id:o.id,rows:grid(o).length-1,cols:grid(o)[0].length-1}));});
  reg('mesh.point','改漸層網格的一個點：位置或顏色','object, row, col（從 0 算）, u, v（外框裡 0-1，可超出一點）, color',a=>{const o=objsOf(a)[0];if(!o||o.fill.t!=='mesh')throw new Error('先選一個有漸層網格的物件');const G=grid(o).map(r=>r.map(p=>p.slice())),j=+a.row,i=+a.col;
    if(!G[j]||!G[j][i])throw new Error('沒有第 '+j+' 列第 '+i+' 個點（共 '+G.length+' 列 '+G[0].length+' 個點）');if(a.color!=null){if(!isHex(a.color))throw new Error('color 要是 #色碼');G[j][i][2]=a.color;}
    if(a.u!=null)G[j][i][0]=+Math.max(-.5,Math.min(1.5,+a.u)).toFixed(4);if(a.v!=null)G[j][i][1]=+Math.max(-.5,Math.min(1.5,+a.v)).toFixed(4);o.fill={...o.fill,mp:G};S.mpSel=[j,i];S._lbl=a.color!=null&&a.u==null&&a.v==null?'改漸層網格顏色':'移動漸層網格的點';commit();render();buildProps();return G[j][i];});
  reg('mesh.addLine','在漸層網格上加一條橫線和一條直線（經過這個位置）','object, u, v（外框裡 0-1）',a=>{const o=objsOf(a)[0];if(!o||o.fill.t!=='mesh')throw new Error('先選一個有漸層網格的物件');const r=addLine(o,+a.u,+a.v);S.mpSel=r;S._lbl='漸層網格加線';commit();render();buildProps();return{rows:grid(o).length-1,cols:grid(o)[0].length-1,selected:r};});
  /* 匯出 PDF 用：網格切成 48×48 格的點和顏色（漸層網格、自由漸層） */
  const LAT=48;function lattice(o){const p=[],V=vals(o),R=V.length-1,Cn=V[0].length-1;for(let b=0;b<=LAT;b++)for(let a=0;a<=LAT;a++)p.push(...evalG(V,a/LAT*Cn,b/LAT*R));return{cols:LAT+1,p};}
  const _mo=window.rabyMeshOf;window.rabyMeshOf=id=>{const m=/^g(\d+)$/.exec(id),o=m&&S.objs.find(x=>x.id===+m[1]);return o&&o.fill&&o.fill.t==='mesh'?lattice(o):_mo?_mo(id):null;};
  window.aiMesh={raster,evalG,grid,addLine,colorAt:(o,u,v)=>{const[s,t]=paramAt(o,u,v);return toHex(evalG(vals(o),s,t).slice(2));}};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=selObjs().filter(o=>o.type!=='image');if(!l.length)return;const o=l[0],P0=$('#props');if(o.fill.t!=='mesh'){S.mpSel=null;return;}const G=grid(o);
    const box=el('div','meshBox');box.append(el('h4','','漸層網格'));const info=el('div','',`${G.length-1} 列 × ${G[0].length-1} 欄`);info.style.cssText='font-size:11px;color:var(--mut,#999)';box.append(info);
    if(S.mpSel&&G[S.mpSel[0]]&&G[S.mpSel[0]][S.mpSel[1]]){const[j,i]=S.mpSel,c=el('input');c.type='color';c.id='meshCol';c.value=G[j][i][2];c.oninput=()=>{const N=grid(o).map(r=>r.map(p=>p.slice()));N[j][i][2]=c.value;o.fill={...o.fill,mp:N};render();};c.onchange=()=>{S._lbl='改漸層網格顏色';commit();};box.append(uiRow('這個點的顏色',c));}
    const t=el('div','',S.tool==='select'||S.tool==='direct'?'點網格上的小方塊選點改顏色、拖曳移動；Alt 點形狀裡面＝在那裡加一條橫線和直線':'切到選取工具（V）就能拖網格點');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0 6px';box.append(t);
    const bb=el('div','btns');bb.append(uiBtn('重新做 3×3',()=>runCmd('fill.mesh',{rows:3,cols:3,color:G[0][0][2]})),uiBtn('改回單色',()=>runCmd('fill.mesh',{off:true})));box.append(bb);
    const h=[...P0.querySelectorAll('h4')].find(x=>/^填色/.test(x.textContent));const nxt=h&&[...P0.children].slice([...P0.children].indexOf(h)+1).find(x=>x.tagName==='H4');if(nxt)nxt.before(box);else P0.append(box);};
})();

/* v396 展開外觀＋對齊像素格點：
   展開外觀＝把「外觀」多加的外框／填色（o.ap）和寬度工具的線變成真的物件（可以各自選、改、轉外框），跟本體包成群組；
   對齊像素格點＝把選取物件的位置、大小、錨點對到整數像素（奇數粗細的線對到 .5，畫面和 PNG 不會糊邊）。 */
(function(){
  function expandOne(o){if(!o||!o.ap||!o.ap.length||o.isMask||o.type==='image')return null;
    const parts=[];
    for(const q of o.ap){const n=clone(o);n.id=uid++;delete n.ap;delete n.sh;delete n.fx;delete n.wp;delete n.ts;delete n.isMask;delete n.ish;delete n.ithr;
      const op=(o.opacity==null?1:o.opacity)*(q.op==null?1:q.op);n.opacity=op;
      if(q.k==='stroke'){n.fill={t:'solid',c:'none',c2:'#ffffff',a:0};n.stroke={...(o.stroke||{}),on:true,c:q.c,w:+q.w||4,join:'round',cap:'round',t:'solid'};delete n.stroke.dash;delete n.stroke.dal;delete n.stroke.al;delete n.stroke.as;delete n.stroke.ae;n.name=(o.name||'物件')+' 外觀外框';}
      else{n.fill={t:'solid',c:q.c,c2:'#ffffff',a:0};n.stroke={...(o.stroke||{}),on:false};n.name=(o.name||'物件')+' 外觀填色';
        if(q.dx||q.dy){const b0=boxOf(n),src=clone(n);setBox(n,src,b0,{...b0,cx:b0.cx+(+q.dx||0),cy:b0.cy+(+q.dy||0)});}}
      parts.push(n);}
    return parts;}
  function expand(ids){const list=(ids?ids.map(id=>S.objs.find(o=>o.id===id)).filter(Boolean):selObjs()).filter(o=>o.ap&&o.ap.length);
    if(!list.length)throw new Error('選取的物件沒有「外觀」多加的外框或填色（屬性面板「外觀」那段加的）');
    let made=0;const sel=[];
    for(const o of list){const parts=expandOne(o);if(!parts)continue;const g=o.g||uid++;
      parts.forEach(p=>{p.g=g;p.L=o.L;});delete o.ap;o.g=g;const i=S.objs.indexOf(o);S.objs.splice(i,0,...parts);made+=parts.length;sel.push(...parts.map(p=>p.id),o.id);}
    S.sel=sel;S.edit=null;S._lbl='展開外觀';return{objects:list.length,made};}
  const R2=v=>Math.round(v);
  function pixel(ids){const list=(ids?ids.map(id=>S.objs.find(o=>o.id===id)).filter(Boolean):selObjs()).filter(o=>!Lk(o));
    if(!list.length)throw new Error('先選要對齊像素的物件');let n=0;
    for(const o of list){const sw=o.stroke&&o.stroke.on&&!o.stroke.al?+o.stroke.w||0:0,h=(Math.round(sw)%2===1)?.5:0,P=v=>Math.round(v-h)+h;
      if(o.type==='rect'||o.type==='image'){if(o.rot)continue;const x0=P(o.x),y0=P(o.y),x1=P(o.x+o.w),y1=P(o.y+o.h);o.x=x0;o.y=y0;o.w=Math.max(1,x1-x0);o.h=Math.max(1,y1-y0);if(sw&&o.stroke)o.stroke={...o.stroke,w:Math.max(1,R2(sw))};n++;}
      else if(o.type==='ellipse'){const x0=P(o.cx-o.rx),x1=P(o.cx+o.rx),y0=P(o.cy-o.ry),y1=P(o.cy+o.ry);o.cx=(x0+x1)/2;o.cy=(y0+y1)/2;o.rx=Math.max(.5,(x1-x0)/2);o.ry=Math.max(.5,(y1-y0)/2);if(sw&&o.stroke)o.stroke={...o.stroke,w:Math.max(1,R2(sw))};n++;}
      else if(o.type==='path'){o.subs=o.subs.map(s=>({...s,nodes:s.nodes.map(d=>{const nx=P(d.x),ny=P(d.y),dx=nx-d.x,dy=ny-d.y;return{...d,x:nx,y:ny,ix:d.ix+dx,iy:d.iy+dy,ox:d.ox+dx,oy:d.oy+dy};})}));if(sw&&o.stroke)o.stroke={...o.stroke,w:Math.max(1,R2(sw))};n++;}
      else if(o.type==='text'){o.x=R2(o.x);o.y=R2(o.y);n++;}}
    if(!n)throw new Error('選取的物件都不能對齊（旋轉過的矩形、圖片請先轉回 0°）');S._lbl='對齊像素格點';return{aligned:n};}
  reg('appearance.expand','展開外觀：外觀多加的外框／填色變成真的物件（跟本體一組）','objects（物件 id 陣列，不給＝選取的）',a=>expand(a.objects));
  reg('object.pixelAlign','對齊像素格點：位置、大小、錨點對到整數像素（奇數粗細的線對到 .5）','objects',a=>pixel(a.objects));
  try{const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(null,['展開外觀（外觀的外框、填色變成真的物件）','',()=>{try{expand();commit();toast('已展開外觀');}catch(e){toast(e.message);}}],['對齊像素格點（網頁、介面用，邊不會糊）','',()=>{try{const r=pixel();commit();toast('已對齊 '+r.aligned+' 個物件');}catch(e){toast(e.message);}}]);}catch(e){}
  window.aiExpandAp={expand,pixel};
})();

/* v402 傾斜工具（像向量軟體的傾斜工具／變形的傾斜）：選取的東西沿水平或垂直方向斜過去（平行四邊形）。
   點一下＝設基準點（藍色十字，沒設＝選取中心），拖曳＝傾斜（左右拖＝水平傾斜、上下拖＝垂直傾斜，Shift＝鎖 15° 一格），放開按住 Alt＝複製一份；Alt 點＝輸入角度。
   矩形、橢圓會變路徑；文字先轉外框（近似外框，跟彎曲一樣）；圖片不能傾斜（只會照基準點移位置）。做完是一般路徑。 */
(function(){
  const NM='傾斜',ic='<path d="M7 4h10l-4 12H3z"/><path d="M3 18h14" stroke-dasharray="2 2"/>';
  const tb=$('#tools');const after=tb&&(tb.querySelector('button[data-t="sclT"]')||tb.lastElementChild);
  if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>'+NM+'</span>';b.dataset.t='shrT';b.title=NM+'（點＝基準點、拖曳＝傾斜、Alt 點＝輸入角度）';b.setAttribute('aria-label',NM);b.onclick=()=>setTool('shrT');after?after.after(b):tb.append(b);}
  let pivot=null;const mk=document.createElement('div');mk.style.cssText='position:fixed;width:17px;height:17px;margin:-8px 0 0 -8px;pointer-events:none;z-index:40;display:none';
  mk.innerHTML='<svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="#2f7bff" stroke-width="1.5"><circle cx="8.5" cy="8.5" r="3.5" fill="#fff"/><path d="M8.5 0v5M8.5 12v5M0 8.5h5M12 8.5h5"/></svg>';document.body.append(mk);
  const tgt=()=>selObjs().filter(o=>!Lk(o)&&o.type!=='artboard');
  const center=()=>{const l=tgt();if(!l.length)return null;const b=aabb(l);return{x:b.x+b.w/2,y:b.y+b.h/2};};
  const piv=()=>pivot||center();
  function place(){const p=S.tool==='shrT'&&tgt().length?piv():null;if(!p){mk.style.display='none';return;}const r=svg.getBoundingClientRect();mk.style.display='block';mk.style.left=(r.left+S.panX+p.x*S.zoom)+'px';mk.style.top=(r.top+S.panY+p.y*S.zoom)+'px';}
  const _r=render;render=function(...a){const v=_r.apply(this,a);try{place();}catch(_){}return v;};
  const _st=setTool;setTool=function(t){const was=S.tool;const v=_st.apply(this,arguments);if(t!==was)pivot=null;place();if(t==='shrT'&&t!==was)toast('傾斜工具：點一下設定基準點，左右拖＝水平傾斜、上下拖＝垂直傾斜；Alt 點＝輸入角度');return v;};
  /* 一個物件做傾斜：axis 'h'（水平，x 跟著 y 移）或 'v'；k＝tan(角度) */
  function shearObj(o,p,axis,k){const f=axis==='h'?(x,y)=>[x+k*(y-p.y),y]:(x,y)=>[x,y+k*(x-p.x)];
    if(o.type==='image'){const b=boxOf(o),[nx,ny]=f(b.cx,b.cy);o.x+=nx-b.cx;o.y+=ny-b.cy;return{o,moved:true};}
    const n=(o.type==='rect'||o.type==='ellipse')?toPath(clone(o)):o;if(n.type!=='path'||!n.subs)return{o,skip:true};n.id=o.id;
    if(n.rot){const b=boxOf(o);mapSubs(n,n,(x,y)=>rotP(x,y,b.cx,b.cy,rad(n.rot)));n.rot=0;}mapSubs(n,n,f);return{o:n};}
  /* 選取裡的文字先轉外框（照原本位置換掉），回傳新的物件清單 */
  function prep(l){return l.flatMap(o=>o.type==='text'?aiRich.split(outlineText(o)):[o]);}
  function apply(o){let l=tgt();if(!l.length)throw new Error('先選要傾斜的東西');const axis=o.axis==='v'?'v':'h',deg=+o.deg;if(!isFinite(deg))throw new Error('deg 要是數字');
    if(Math.abs(deg)>80)throw new Error('角度要在 -80 到 80 度之間');const p=o.p||piv(),k=Math.tan(deg*Math.PI/180);
    l=prep(l);if(o.copy){const cp=l.map(x=>{const c=clone(x);c.id=uid++;return c;});const top=Math.max(...l.map(x=>S.objs.indexOf(x)));S.objs.splice(top+1,0,...cp);if(typeof fixClips==='function')try{fixClips(l,cp);}catch(_){}regroup(cp);l=cp;}
    let img=0,skip=0;const out=[];for(const x of l){const r=shearObj(x,p,axis,k);if(r.moved)img++;if(r.skip)skip++;if(r.o!==x){const i=S.objs.indexOf(x);if(i>=0)S.objs[i]=r.o;}out.push(r.o);}
    S.sel=out.map(x=>x.id);S._lbl=(o.copy?'複製並':'')+'傾斜';commit();if(img)toast('圖片不能傾斜，只照基準點移了位置');return{count:out.length,images:img,skipped:skip,axis,deg};}
  function numBox(p){if(!tgt().length)return toast('先選要傾斜的東西');pivot=p;place();document.querySelector('.tfDlg')?.remove();const d=document.createElement('div');d.className='tfDlg shrDlg';
    d.style.cssText='position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:70;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:14px;font-size:13px;width:280px';
    d.innerHTML='<b>傾斜</b><label style="display:flex;align-items:center;gap:8px;margin:8px 0"><span style="width:90px">角度（度）</span><input type="number" class="dg" value="20" style="flex:1"></label><div class="ax" style="display:flex;gap:6px;margin:6px 0"><button data-a="h" class="on" style="flex:1">水平</button><button data-a="v" style="flex:1">垂直</button></div><div style="font-size:11px;color:var(--mut,#999)">正數＝上面往右（水平）／右邊往上（垂直）</div><div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class="no">取消</button><button class="cp">複製一份</button><button class="ok pri">確定</button></div>';
    document.body.append(d);const dg=d.querySelector('.dg');dg.focus();dg.select();let ax='h';d.querySelectorAll('.ax button').forEach(b=>b.onclick=()=>{ax=b.dataset.a;d.querySelectorAll('.ax button').forEach(x=>x.classList.toggle('on',x===b));});
    const go=copy=>{const deg=+dg.value||0;d.remove();try{/* 畫面 y 往下：正數＝上面往右，所以 k 取負 */apply({axis:ax,deg:ax==='h'?-deg:-deg,copy,p});}catch(er){toast(er.message);}};
    d.querySelector('.ok').onclick=()=>go(false);d.querySelector('.cp').onclick=()=>go(true);d.querySelector('.no').onclick=()=>d.remove();d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')go(false);else if(e.key==='Escape')d.remove();});}
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='shrT'||e.button||spaceDown||e.ctrlKey||e.metaKey)return;e.preventDefault();e.stopImmediatePropagation();const p0=toDoc(e);
    if(!tgt().length){toast('先用選取工具（V）選東西，再用傾斜工具');return;}if(e.altKey){numBox(p0);return;}
    const pv=piv(),sx0=e.clientX,sy0=e.clientY;let moved=false,prepped=false,snap=null,ids=null;
    const restore=()=>{S.objs=S.objs.map(o=>{const i=ids.indexOf(o.id);return i>=0?clone(snap[i]):o;});};
    const mv=ev=>{if(!moved&&Math.hypot(ev.clientX-sx0,ev.clientY-sy0)<4)return;
      if(!prepped){prepped=true;const t=prep(tgt());S.sel=t.map(o=>o.id);snap=t.map(clone);ids=snap.map(o=>o.id);}moved=true;const q=toDoc(ev);restore();S.sel=ids.slice();
      const dx=q.x-p0.x,dy=q.y-p0.y,axis=Math.abs(dx)>=Math.abs(dy)?'h':'v',arm=axis==='h'?(p0.y-pv.y):(p0.x-pv.x);
      let deg=Math.atan((axis==='h'?dx:dy)/(Math.abs(arm)<3?(arm<0?-3:3):arm))*180/Math.PI;deg=Math.max(-80,Math.min(80,deg));if(ev.shiftKey)deg=Math.round(deg/15)*15;
      const k=Math.tan(deg*Math.PI/180);for(const o of tgt()){const r=shearObj(o,pv,axis,k);if(r.o!==o){const i=S.objs.indexOf(o);S.objs[i]=r.o;}}S._shr={axis,deg};render();};
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(!moved){pivot=p0;place();return;}
      if(ev.altKey){const done=tgt().map(clone);restore();const cp=done.map(o=>{o.id=uid++;return o;});const top=Math.max(...ids.map(id=>S.objs.findIndex(o=>o.id===id)));S.objs.splice(top+1,0,...cp);S.sel=cp.map(o=>o.id);}
      S._lbl=(ev.altKey?'複製並':'')+'傾斜';commit();};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  reg('object.shear','傾斜選取的東西（變成平行四邊形；文字先轉外框，圖片只移位置）','deg（-80～80，正數＝上面往右／右邊往上）, axis（h 水平、v 垂直）, x, y（基準點，不給＝選取中心）, copy',
    a=>{a=a||{};return apply({axis:a.axis,deg:-(+a.deg),copy:!!a.copy,p:a.x!=null?{x:+a.x,y:+a.y}:null});});
  window.aiShear={apply,shearObj,numBox};
})();
(function(){const m=MENUS.find(m=>m[0]==='物件');if(m)m[1].push(['傾斜（輸入角度）…','',()=>{const b=selObjs().length?aabb(selObjs()):null;if(!b)return toast('先選要傾斜的東西');aiShear.numBox({x:b.x+b.w/2,y:b.y+b.h/2});}]);})();

/* v408 液化筆刷（像向量軟體的變形／扭轉／縮攏／膨脹工具，Shift+R）：在路徑上刷，筆刷範圍裡的錨點和把手照距離柔和地被推、轉、往中心縮或往外撐。
   有選取＝只改選取的形狀；沒選＝筆刷一開始碰到的形狀。開始刷時先把路徑加密（每段切小段），才彎得順；文字先轉外框、矩形橢圓變路徑。做完是一般路徑。
   上方小條選種類、大小（[ ]）、強度；按住不動時扭轉、縮攏、膨脹會一直作用。 */
(function(){
  const MODES={warp:'變形（推）',twirl:'扭轉',pucker:'縮攏',bloat:'膨脹'};const L={mode:'warp',r:60,s:50};try{Object.assign(L,JSON.parse(localStorage.getItem('raby_ai_liq')||'{}'));}catch(_){}
  const save=()=>{try{localStorage.setItem('raby_ai_liq',JSON.stringify(L));}catch(_){}};
  const ic='<path d="M3 13c3-6 5 2 8-3s4 3 6-1"/><circle cx="10" cy="10" r="7" stroke-dasharray="2 2"/>';
  const tb=$('#tools');const after=tb&&(tb.querySelector('button[data-t="shrT"]')||tb.querySelector('button[data-t="sclT"]')||tb.lastElementChild);
  if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>液化</span>';b.dataset.t='liqT';b.title='液化筆刷：變形、扭轉、縮攏、膨脹 (Shift+R)';b.setAttribute('aria-label','液化筆刷 (Shift+R)');b.append(el('i','kb','Shift+R'));b.onclick=()=>setTool('liqT');after?after.after(b):tb.append(b);}
  const bar=document.createElement('div');bar.className='liqBar';bar.style.cssText='position:fixed;left:50%;top:96px;transform:translateX(-50%);z-index:45;display:none;gap:8px;align-items:center;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:12px;padding:6px 10px;font-size:12px;box-shadow:var(--sh2,0 4px 16px #0006)';
  bar.innerHTML='<select class="lm">'+Object.entries(MODES).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><label>大小 <input class="lr" type="range" min="5" max="400"></label><label>強度 <input class="ls" type="range" min="5" max="100"></label><span style="opacity:.6">[ ] 改大小，Esc 結束</span>';
  document.body.append(bar);const lm=bar.querySelector('.lm'),lr=bar.querySelector('.lr'),ls=bar.querySelector('.ls');
  const sync=()=>{lm.value=L.mode;lr.value=L.r;ls.value=L.s;};sync();lm.onchange=()=>{L.mode=lm.value;save();lm.blur();};lr.oninput=()=>{L.r=+lr.value;save();};ls.oninput=()=>{L.s=+ls.value;save();};
  const ring=document.createElement('div');ring.style.cssText='position:fixed;pointer-events:none;z-index:44;border:1.5px dashed #ff9f43;border-radius:50%;display:none;box-shadow:0 0 0 1px #0006';document.body.append(ring);
  const _st=setTool;setTool=function(t){const v=_st.apply(this,arguments);bar.style.display=t==='liqT'?'flex':'none';if(t!=='liqT')ring.style.display='none';else sync();return v;};
  const docR=()=>L.r/S.zoom;
  /* 加密：每段切到比筆刷半徑的 1/4 還短（最多 8 份、一條最多 1200 點）*/
  function dense(p,R){const out={...p,subs:p.subs.map(s=>{let mx=0;const n=s.nodes,segs=s.closed?n.length:n.length-1;for(let i=0;i<segs;i++){const a=n[i],b=n[(i+1)%n.length];mx=Math.max(mx,Math.hypot(b.x-a.x,b.y-a.y));}
      let k=Math.max(1,Math.min(8,Math.ceil(mx/(R/4))));while(k>1&&segs*k>1200)k--;return k>1?warpSplit(s,k):s;})};return out;}
  function prep(list,R){const res=[];for(const o of list){let src=o;if(o.type==='text'){try{src=outlineText(o);}catch(_){continue;}}const p=warpPrep(src);if(!p)continue;const d=dense(p,R);d.id=src.id;const i=S.objs.indexOf(src);if(i>=0)S.objs[i]=d;res.push(d);}return res;}
  /* 一步：cx,cy＝筆刷中心，dx,dy＝這次移動（變形用），R 半徑，st 0-1 */
  function step(objs,mode,cx,cy,dx,dy,R,st){const w=(x,y)=>{const d=Math.hypot(x-cx,y-cy);if(d>=R)return 0;const t=1-d/R;return t*t*(3-2*t);};let moved=0;
    const f=(x,y)=>{const k=w(x,y);if(!k)return[x,y];moved++;if(mode==='warp')return[x+dx*k*st,y+dy*k*st];
      if(mode==='twirl'){const a=.12*k*st,c=Math.cos(a),s=Math.sin(a),ox=x-cx,oy=y-cy;return[cx+ox*c-oy*s,cy+ox*s+oy*c];}
      const g=(mode==='pucker'?-1:1)*.06*k*st;return[x+(x-cx)*g,y+(y-cy)*g];};
    for(const o of objs)mapSubs(o,o,f);return moved;}
  function targets(p){let l=selObjs().filter(o=>!Lk(o)&&!o.isMask&&['rect','ellipse','path','text'].includes(o.type));if(l.length)return l;
    const R=docR();return S.objs.filter(o=>V(o)&&!Lk(o)&&!o.isMask&&['rect','ellipse','path','text'].includes(o.type)&&(()=>{const b=aabb([o]);return p.x>b.x-R&&p.x<b.x+b.w+R&&p.y>b.y-R&&p.y<b.y+b.h+R;})());}
  function placeRing(e){if(S.tool!=='liqT'){ring.style.display='none';return;}ring.style.display='block';const d=L.r*2;Object.assign(ring.style,{width:d+'px',height:d+'px',left:(e.clientX-L.r)+'px',top:(e.clientY-L.r)+'px'});}
  svg.addEventListener('pointermove',placeRing);svg.addEventListener('pointerleave',()=>{ring.style.display='none';});
  svg.addEventListener('pointerdown',e=>{if(S.tool!=='liqT'||e.button||spaceDown||e.ctrlKey||e.metaKey)return;e.preventDefault();e.stopImmediatePropagation();
    let p=toDoc(e);const R=docR(),st=L.s/100,list=targets(p);if(!list.length){toast('筆刷附近沒有可以液化的形狀（圖片不行）');return;}
    const objs=prep(list,R);if(!objs.length)return;S.sel=objs.map(o=>o.id);const mode=L.mode;let last=p,tick=null;
    const go=(q,dx,dy)=>{step(objs,mode,q.x,q.y,dx,dy,R,st);render(objs);};
    if(mode!=='warp')tick=setInterval(()=>go(last,0,0),30);
    const mv=ev=>{placeRing(ev);const q=toDoc(ev);if(mode==='warp')go(last,q.x-last.x,q.y-last.y);last=q;};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(tick)clearInterval(tick);S._lbl='液化：'+MODES[mode];commit();};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);if(mode!=='warp')go(p,0,0);},true);
  addEventListener('keydown',e=>{if(S.tool!=='liqT')return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
    if(e.key==='['||e.key===']'){e.preventDefault();e.stopImmediatePropagation();L.r=Math.max(5,Math.min(400,L.r*(e.key===']'?1.2:1/1.2)));save();sync();}
    else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();setTool('select');}},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(document.querySelector('dialog[open]'))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='R'||e.key==='r')){e.preventDefault();e.stopImmediatePropagation();setTool('liqT');}},true);
  window.aiLiquify={step,prep,dense,L};
  reg('path.liquify','液化：沿著幾個點刷過（變形＝跟著推；扭轉、縮攏、膨脹＝在每個點上作用幾次）','mode（warp／twirl／pucker／bloat）, points [[x,y]…]（畫布座標）, radius（畫布像素）, strength（0-100）, repeat（每點作用幾次，預設 5）, objects',a=>{a=a||{};
    const mode=a.mode||'warp';if(!MODES[mode])throw new Error('mode 要是 '+Object.keys(MODES).join('、'));const pts=a.points;if(!Array.isArray(pts)||!pts.length||pts.some(q=>!Array.isArray(q)||!isFinite(+q[0])||!isFinite(+q[1])))throw new Error('points 要是 [[x,y],…]');
    if(mode==='warp'&&pts.length<2)throw new Error('變形要至少兩個點（從哪裡推到哪裡）');const R=Math.max(2,+a.radius||60),st=Math.max(0,Math.min(100,a.strength==null?50:+a.strength))/100;
    let list;if(a.objects){const ids=(Array.isArray(a.objects)?a.objects:[a.objects]).map(Number);list=S.objs.filter(o=>ids.includes(o.id));}else{const keep=S.sel;list=targets({x:+pts[0][0],y:+pts[0][1]});S.sel=keep;}
    if(!list.length)throw new Error('沒有可以液化的形狀');const objs=prep(list,R);if(!objs.length)throw new Error('選取的東西不能液化（圖片不行）');let moved=0;
    if(mode==='warp'){for(let i=1;i<pts.length;i++){const a0=pts[i-1],b0=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b0[0]-a0[0],b0[1]-a0[1])/(R/6)));for(let k=0;k<n;k++){const x=a0[0]+(b0[0]-a0[0])*k/n,y=a0[1]+(b0[1]-a0[1])*k/n;moved+=step(objs,mode,x,y,(b0[0]-a0[0])/n,(b0[1]-a0[1])/n,R,st);}}}
    else{const rep=Math.max(1,Math.min(100,+a.repeat||5));for(const q of pts)for(let k=0;k<rep;k++)moved+=step(objs,mode,+q[0],+q[1],0,0,R,st);}
    S.sel=objs.map(o=>o.id);S._lbl='液化：'+MODES[mode];return{objects:objs.length,moved};});
})();

/* v411 跟 PS 互通保持向量：「送到 PS」改送 SVG（PS 收到變成向量物件，放大不糊）；PS 的向量物件「在 AI 中編輯」＝這個分頁打開那份 SVG（不自動存檔，免得蓋掉你原本的 AI 作品），
   改好按上方「完成，送回 PS」用 BroadcastChannel 傳回去更新那一層，PS 收到後這個分頁自己關掉。 */
(function(){
  const _ex=window.RABY_EXPORT;window.RABY_EXPORT=function(href){if(href==='ps.html'){if(!S.objs.length){toast('畫板上還沒有東西');return Promise.resolve(null);}const bd=curBoard();
      return Promise.resolve({blob:new Blob([toSVG(bd)],{type:'image/svg+xml'}),name:(bd.name||'raby-ai')+'.svg'});}return _ex.apply(this,arguments);};
  const _as=autosave;autosave=function(){if(window.__aiRT)return;return _as.apply(this,arguments);};
  let ch=null;try{ch=new BroadcastChannel('raby-rt');}catch(_){}
  const bar=document.createElement('div');bar.id='rtBar';bar.style.cssText='position:fixed;left:50%;top:92px;transform:translateX(-50%);z-index:60;display:none;align-items:center;gap:10px;background:#3a2400;color:#ffc078;border:1px solid #8a5a00;border-radius:12px;padding:6px 12px;font-size:13px;box-shadow:0 4px 18px #0008';
  bar.innerHTML='<span class="t"></span><button class="ok pri">完成，送回 PS</button><button class="no">不送了</button>';document.body.append(bar);
  async function openRT(svg,rt){for(let i=0;i<60&&aiLoading;i++)await new Promise(r=>setTimeout(r,50));window.__aiRT=rt;
    S.objs=[];S.sel=[];S.noWelcome=true;showWelcome();const d=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement,vb=(d.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number);
    const W=parseFloat(d.getAttribute('width'))||vb[2]||1000,H=parseFloat(d.getAttribute('height'))||vb[3]||1000;S.doc={w:Math.round(W),h:Math.round(H),bg:'#ffffff',bgOn:false};S.curB=0;
    importSVG(svg,false);commit();fit();bar.querySelector('.t').textContent='正在編輯 PS 的向量物件「'+(rt.name||'')+'」（這個分頁不會自動存檔）';bar.style.display='flex';return{objects:S.objs.length};}
  function sendBack(){const rt=window.__aiRT;if(!rt)throw new Error('這個分頁不是從 PS 打開的');if(!ch)throw new Error('瀏覽器不支援分頁之間傳送');const svg=toSVG(curBoard()),id=Date.now()+'_'+Math.random();
    return new Promise((res,rej)=>{const t=setTimeout(()=>{ch.removeEventListener('message',on);rej(new Error('PS 的分頁沒有回應（是不是關掉了？）'));},2500);
      const on=e=>{if(e.data&&e.data.t==='ack'&&e.data.id===id){clearTimeout(t);ch.removeEventListener('message',on);res(true);}};ch.addEventListener('message',on);ch.postMessage({t:'svg',to:rt.from||'ps',layer:rt.layer,tab:rt.tab,svg,id});});}
  bar.querySelector('.ok').onclick=async()=>{try{await sendBack();toast('已送回 PS');window.__aiRT=null;bar.style.display='none';setTimeout(()=>{try{window.close();}catch(_){}},600);}catch(e){toast(e.message);}};
  bar.querySelector('.no').onclick=async()=>{if(!(await rabyConfirm('不送回 PS？這裡改的不會保留')))return;window.__aiRT=null;bar.style.display='none';try{window.close();}catch(_){}};
  const _im=window.RABY_IMPORT;window.RABY_IMPORT=function(f,meta){if(meta&&meta.rt)return f.text().then(t=>openRT(t,meta.rt));return _im.apply(this,arguments);};
  window.aiRoundTrip={openRT,sendBack};
  reg('roundtrip.send','把目前的畫板送回 PS 更新那個向量物件（只有從 PS「在 AI 中編輯」打開時能用）','',async()=>{await sendBack();return{nocommit:true,result:true};});
})();

/* v412 AI 裡的照片送到 PS 修圖（仿製、去背…），修完送回 AI 換掉那張圖（位置、大小照舊） */
(function(){
  let ch=null;try{ch=new BroadcastChannel('raby-rt');}catch(_){}
  const toBlob=href=>fetch(href).then(r=>r.blob());
  async function editInPS(o){if(!o||o.type!=='image')throw new Error('請先選一張圖片');if(Lk(o))throw new Error('這張圖片鎖住了');
    const m=/^data:image\/(\w+)/.exec(o.href),ty=m?'image/'+m[1]:'image/jpeg',ext=/png/.test(ty)?'png':/webp/.test(ty)?'webp':'jpg';
    return rabyHandoff.send('ps.html',toBlob(o.href),(o.name||'圖片')+'.'+ext,{rt:{obj:o.id,name:o.name||'圖片',from:'ai',type:ty}});}
  function dims(u){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res([i.naturalWidth,i.naturalHeight]);i.onerror=()=>rej(new Error('讀不到圖片'));i.src=u;});}
  async function replace(id,href){const o=byId(+id);if(!o||o.type!=='image')throw new Error('找不到原本那張圖片（被刪掉了？）');const[w,h]=await dims(href);
    const ow=o.w,oh=o.h,cx=o.x+o.w/2,cy=o.y+o.h/2,a0=ow/oh,a1=w/h;
    if(Math.abs(a0-a1)/a0>0.01){o.h=o.w/a1;o.y=cy-o.h/2;}o.href=href;S._lbl='從 PS 更新圖片';commit();render();buildProps();return{w:Math.round(o.w),h:Math.round(o.h),px:[w,h]};}
  if(ch)ch.addEventListener('message',async e=>{const d=e.data||{};if(d.t!=='img'||d.to!=='ai')return;if(!byId(+d.obj))return;
    try{await replace(d.obj,d.href);ch.postMessage({t:'ack',id:d.id});toast('PS 修好的圖片已經換上');}catch(er){ch.postMessage({t:'nack',id:d.id,msg:er.message});toast(er.message);}});
  svg.addEventListener('dblclick',e=>{if(S.tool!=='select')return;const t=(document.elementFromPoint(e.clientX,e.clientY)||e.target).closest('[data-id]');const o=t&&byId(+t.dataset.id);if(!o||o.type!=='image'||Lk(o)||(o.g&&!S.inGrp))return;
    e.stopImmediatePropagation();editInPS(o).catch(er=>toast(er.message));},true);
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=selObjs();if(l.length!==1||l[0].type!=='image')return;const P=$('#props');
    const b=el('div','btns');const bt=uiBtn('送到 PS 修圖…',()=>editInPS(l[0]).catch(er=>toast(er.message)),'在 PS 打開這張照片（仿製、修補、去背、調色），修完按「完成，送回 AI」就會換上');bt.id='bEditPS';b.append(bt);
    const box=el('div');box.append(el('h4','','用 PS 修這張照片'),b);const h=[...P.querySelectorAll('h4')].find(x=>/裁切影像/.test(x.textContent));if(h)P.insertBefore(box,h.parentNode);else P.append(box);};
  const M=MENUS.find(m=>m[0]==='物件');if(M)M[1].push(['送到 PS 修圖（照片）…','',()=>{const l=selObjs();editInPS(l.length===1?l[0]:null).catch(er=>toast(er.message));}]);
  window.aiPhotoRT={editInPS,replace};
  reg('image.editInPS','把選取的照片送到 PS 修圖，修完自動換回來','object（圖片 id，不給＝選取的）',async a=>{const o=a&&a.object!=null?byId(+a.object):selObjs()[0];await editInPS(o);return{nocommit:true,result:true};});
  reg('image.replaceFromPS','用另一張圖換掉這張圖片（位置、寬度照舊）','object、href（dataURL 或網址）',async a=>({nocommit:true,result:await replace(a.object,a.href)}));
})();

/* v435 AI 和 PS 融合：直接在畫板的照片上修圖（仿製印章、修復筆刷、污點修復），不用換分頁。
   手感照 PS：Alt 點＝設來源，第一筆之後位移固定；照片原尺寸修，上面的字和形狀不受影響（修好的那塊插在照片正上方，不會蓋到別的東西）。
   修的過程有自己的步驟（Ctrl+Z 一筆一筆退）；換工具、點別的東西、按 Esc／Enter、匯出或存檔時才算進照片（一步「修照片（N 筆）」）。
   `aiPhoto`：open(o) 開始修、stroke(kind,pts,…) 一筆、flush() 算進照片。會讀照片內容的新功能（匯出、存檔…）都經過 commit／toSVG／serialize，所以不用另外處理。 */
var aiPhoto=(function(){
  const K={phClone:'仿製印章',phHeal:'修復筆刷',phSpot:'污點修復'},TIP={phClone:'按住 Alt 點照片乾淨的地方當來源，再到要蓋掉的地方刷',phHeal:'按住 Alt 點乾淨的皮膚或背景當來源，刷過去會自動配合周圍明暗',phSpot:'直接刷過污點、雜物，放開就從附近找相像的紋理補上（不是 AI）'};
  const B={r:28,h:.6};try{Object.assign(B,JSON.parse(localStorage.getItem('raby_ai_photo')||'{}'));}catch(_){}
  const save=()=>{try{localStorage.setItem('raby_ai_photo',JSON.stringify(B));}catch(_){}};
  const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;},C2=(c,r)=>c.getContext('2d',r?{willReadFrequently:true}:undefined);
  let X=null,src=null,live=null,job=null,wk=null,bad=false,no=0;/* X＝正在修的照片，src＝來源點（照片像素），live＝正在刷的一筆，job＝背景在算的污點 */
  const isT=t=>t in K,on=()=>isT(S.tool);
  /* 工具按鈕、上方小條、筆刷圓圈 */
  const IC={phClone:'<path d="M8 3.500h4v4.500h-4zM6.500 8h7l1 3.500h-9zM5 13h10v3H5z"/>',phHeal:'<path d="M4 12.500l8.500-8.500 3.500 3.500-8.500 8.500z"/><path d="M8 8.500l3.500 3.500M9.500 7l.01 0M11 8.500l.01 0"/>',phSpot:'<path d="M4 12.500l8.500-8.500 3.500 3.500-8.500 8.500z"/><circle cx="15.500" cy="15.500" r="1.600"/>'},KY={phClone:'選照片時按 S',phHeal:'Shift+J',phSpot:'J'};
  {const tb=$('#tools');let prev=tb&&(tb.querySelector('button[data-t="spray"]')||tb.lastElementChild);if(tb)for(const t in K){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+IC[t]+'</svg><span>'+K[t].slice(0,2)+'</span>';b.dataset.t=t;b.title=K[t]+'（修照片）('+KY[t]+')';b.setAttribute('aria-label',K[t]);b.append(el('i','kb',KY[t]));b.onclick=()=>setTool(t);prev?prev.after(b):tb.append(b);prev=b;}}
  const bar=document.createElement('div');bar.className='phBar';bar.style.cssText='position:fixed;left:50%;top:96px;transform:translateX(-50%);z-index:45;display:none;gap:10px;align-items:center;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:12px;padding:6px 10px;font-size:12px;box-shadow:var(--sh2,0 4px 16px #0006);white-space:nowrap';
  bar.innerHTML='<b class="pn"></b><label>大小 <input class="pr" type="range" min="3" max="300"></label><label>柔邊 <input class="ph" type="range" min="0" max="100"></label><span class="pt" style="opacity:.7"></span><button class="pp" title="在 PS 打開這張照片：去背、調色、液化…">更多工具（PS）</button><button class="pk pri">完成</button>';document.body.append(bar);bar.querySelectorAll('label').forEach(l=>l.style.cssText='display:inline-flex;align-items:center;gap:6px');bar.querySelectorAll('input').forEach(i=>i.style.width='90px');
  const q=s=>bar.querySelector(s),sync=()=>{q('.pr').value=B.r;q('.ph').value=100-B.h*100;if(on()){q('.pn').textContent=K[S.tool];q('.pt').textContent=X&&X.n?'修了 '+X.n+' 筆':S.tool==='phSpot'?'直接刷過污點':src&&X&&src.id===X.id?'來源設好了，開始刷':document.body.classList.contains('ph')?'先點一下乾淨的地方當來源':'先按住 Alt 點來源';}};
  q('.pr').oninput=()=>{B.r=+q('.pr').value;save();};q('.ph').oninput=()=>{B.h=1-q('.ph').value/100;save();};
  q('.pk').onclick=()=>{flush();setTool('select');};q('.pp').onclick=()=>{const o=X?byId(X.id):selObjs().find(o=>o.type==='image');flush();if(!o)return toast('先點一張照片');aiPhotoRT.editInPS(o).catch(e=>toast(e.message));};
  const ring=document.createElement('div');ring.style.cssText='position:fixed;pointer-events:none;z-index:44;border:1.5px solid #fff;border-radius:50%;display:none;box-shadow:0 0 0 1px #000a,inset 0 0 0 1px #0006';
  const cross=document.createElement('div');cross.style.cssText='position:fixed;pointer-events:none;z-index:44;display:none;width:18px;height:18px;margin:-9px 0 0 -9px;background:linear-gradient(#fff,#fff) center/18px 1.5px no-repeat,linear-gradient(#fff,#fff) center/1.5px 18px no-repeat;filter:drop-shadow(0 0 1px #000)';
  const ov=document.createElement('canvas');ov.style.cssText='position:fixed;pointer-events:none;z-index:40;display:none';document.body.append(ov,ring,cross);
  /* 座標：畫布 ↔ 照片像素（照片可以是轉過的） */
  function toPx(o,p){const cx=o.x+o.w/2,cy=o.y+o.h/2,a=-(o.rot||0)*Math.PI/180,dx=p.x-cx,dy=p.y-cy;return{x:(dx*Math.cos(a)-dy*Math.sin(a)+o.w/2)*X.w/o.w,y:(dx*Math.sin(a)+dy*Math.cos(a)+o.h/2)*X.h/o.h};}
  function toD(o,p){const cx=o.x+o.w/2,cy=o.y+o.h/2,a=(o.rot||0)*Math.PI/180,dx=p.x*o.w/X.w-o.w/2,dy=p.y*o.h/X.h-o.h/2;return{x:cx+dx*Math.cos(a)-dy*Math.sin(a),y:cy+dx*Math.sin(a)+dy*Math.cos(a)};}
  const hitImg=p=>{for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i];if(o.type!=='image'||!V(o)||o.isMask)continue;const a=-(o.rot||0)*Math.PI/180,dx=p.x-o.x-o.w/2,dy=p.y-o.y-o.h/2;if(Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=o.w/2&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=o.h/2)return o;}return null;};
  let opening=null;
  function open(o){if(X&&X.id===o.id&&X.href===o.href)return Promise.resolve(X);if(opening&&opening.id===o.id)return opening.p;if(X)flush();
    const p=new Promise((res,rej)=>{const im=new Image();if(!/^data:|^blob:/.test(o.href))im.crossOrigin='anonymous';im.onload=()=>{opening=null;const w=im.naturalWidth,h=im.naturalHeight,cv=mk(w,h),base=mk(w,h);C2(cv).drawImage(im,0,0,w,h);C2(base).drawImage(im,0,0,w,h);
        const g=sv('g',{'pointer-events':'none'});X={id:o.id,href:o.href,w,h,cv,base,g,st:[],n:0,ver:0,enc:null};try{C2(mkS(cv)).getImageData(0,0,1,1);}catch(e){X=null;return rej(new Error('這張圖片在別的網站上，不能改像素。請先下載再放進來'));}place();res(X);};im.onerror=()=>{opening=null;rej(new Error('讀不到這張照片'));};im.src=o.href;});
    opening={id:o.id,p};return p;}
  const mkS=cv=>{const c=mk(1,1);C2(c).drawImage(cv,0,0);return c;};
  /* 修好的一塊一塊用小圖插在照片正上方（跟照片同一個位置、旋轉、剪裁），照片本身先不動 */
  function place(){if(!X)return;const o=byId(X.id),e=els.get(X.id);if(!o||!e){X.g.remove();return;}if(X.g.previousSibling!==e||X.g.parentNode!==e.parentNode)e.after(X.g);
    const a=`translate(${o.x} ${o.y}) scale(${o.w/X.w} ${o.h/X.h})`,t=(o.rot?`rotate(${o.rot} ${o.x+o.w/2} ${o.y+o.h/2}) `:'')+a;if(X.g.getAttribute('transform')!==t)X.g.setAttribute('transform',t);X.g.setAttribute('opacity',o.opacity==null?1:o.opacity);}
  const _rd=render;render=function(){const r=_rd.apply(this,arguments);if(X)place();return r;};
  function patch(b){const c=mk(b.w,b.h);C2(c).drawImage(X.cv,b.x,b.y,b.w,b.h,0,0,b.w,b.h);const x=X;hasA(x);/* 不透明的用 JPG：Safari 壓 PNG 會停住 */return new Promise(res=>c.toBlob(bl=>{const u=URL.createObjectURL(bl),n=sv('image',{x:b.x,y:b.y,width:b.w,height:b.h,preserveAspectRatio:'none',href:u});n.onload=()=>res(n);n.onerror=()=>res(n);n._u=u;if(X===x)x.g.append(n);setTimeout(()=>res(n),1500);},x.alpha?'image/png':'image/jpeg',.97));}
  /* 筆刷範圍：柔邊用一圈一圈疊（不用 filter，Safari 也一樣快）；只畫框裡那一塊 */
  function maskIn(pts,R,h,b){const c=mk(b.w,b.h),x=C2(c);x.lineCap=x.lineJoin='round';x.strokeStyle='#fff';x.translate(-b.x,-b.y);const n=h>=.98?1:Math.max(10,Math.min(40,Math.round(R*(1-h)/3)));let acc=0;
    for(let i=0;i<n;i++){const u=n===1?1:(i+.5)/n,want=n===1?1:u*u*(3-2*u),al=n===1?1:Math.min(1,(want-acc)/(1-acc));acc=i===n-1?1:want;x.globalAlpha=i===n-1?1:al;const lw=2*R*(n===1?1:1-(1-h)*(i+.5)/n);x.lineWidth=Math.max(1,lw);x.beginPath();x.moveTo(pts[0].x,pts[0].y);if(pts.length===1)x.lineTo(pts[0].x+.01,pts[0].y);for(let k=1;k<pts.length;k++)x.lineTo(pts[k].x,pts[k].y);x.stroke();}return c;}
  const boxOf=(pts,R)=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of pts){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}x0=Math.max(0,Math.floor(x0-R-2));y0=Math.max(0,Math.floor(y0-R-2));x1=Math.min(X.w,Math.ceil(x1+R+2));y1=Math.min(X.h,Math.ceil(y1+R+2));return x1>x0&&y1>y0?{x:x0,y:y0,w:x1-x0,h:y1-y0}:null;};
  function near(pts,b,R){const r=[];let cur=null;for(let i=0;i<pts.length;i++){const p=pts[i],a=pts[i-1]||p,hit=Math.max(a.x,p.x)+R>=b.x&&Math.min(a.x,p.x)-R<=b.x+b.w&&Math.max(a.y,p.y)+R>=b.y&&Math.min(a.y,p.y)-R<=b.y+b.h;if(hit){if(!cur){cur=[a];r.push(cur);}cur.push(p);}else cur=null;}return r;}
  /* 仿製一塊：框裡先還原，再把「來源移過來的樣子」照筆刷範圍蓋上 */
  function cloneBox(st,b){if(!b)return;const x=C2(X.cv);x.clearRect(b.x,b.y,b.w,b.h);x.drawImage(X.base,b.x,b.y,b.w,b.h,b.x,b.y,b.w,b.h);
    const t=mk(b.w,b.h),c=C2(t);c.drawImage(maskIn(st.pts,st.R,st.h,b),0,0);c.globalCompositeOperation='source-in';c.drawImage(X.base,-b.x-st.off.x,-b.y-st.off.y);x.drawImage(t,b.x,b.y);}
  /* 修復：來源的紋理＋把周圍的明暗差平滑補進來 */
  function healBox(st,b0){const pad=Math.ceil(Math.max(6,st.R*.25)),b={x:Math.max(0,b0.x-pad),y:Math.max(0,b0.y-pad)};b.w=Math.min(X.w,b0.x+b0.w+pad)-b.x;b.h=Math.min(X.h,b0.y+b0.h+pad)-b.y;const N=b.w*b.h;
    const s=mk(b.w,b.h),sc=C2(s,1);sc.drawImage(X.base,-b.x-st.off.x,-b.y-st.off.y);const S1=sc.getImageData(0,0,b.w,b.h).data,t=mk(b.w,b.h),tc=C2(t,1);tc.drawImage(X.base,-b.x,-b.y);const id=tc.getImageData(0,0,b.w,b.h),T=id.data,M=C2(maskIn(st.pts,st.R,Math.max(.5,st.h),b),1).getImageData(0,0,b.w,b.h).data;
    const k=Math.min(1,320/Math.max(b.w,b.h)),lw=Math.max(2,Math.ceil(b.w*k)),lh=Math.max(2,Math.ceil(b.h*k)),D=new Float32Array(lw*lh*4),W=new Float32Array(lw*lh);
    for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){const i=(y*b.w+x)*4;if(M[i+3]>5||S1[i+3]<250)continue;const j=Math.min(lh-1,y*k|0)*lw+Math.min(lw-1,x*k|0);W[j]++;for(let q=0;q<3;q++)D[j*4+q]+=T[i+q]-S1[i+q];}
    for(let j=0;j<lw*lh;j++)if(W[j]){for(let q=0;q<3;q++)D[j*4+q]/=W[j];W[j]=1;}const F=pullPush(D,W,lw,lh);
    for(let y=0;y<b.h;y++){const fy=Math.max(0,Math.min(lh-1,(y+.5)*k-.5)),y0=fy|0,y1=Math.min(lh-1,y0+1),ay=fy-y0;for(let x=0;x<b.w;x++){const i=(y*b.w+x)*4,a=M[i+3]/255;if(!a||S1[i+3]<250)continue;const fx=Math.max(0,Math.min(lw-1,(x+.5)*k-.5)),x0=fx|0,x1=Math.min(lw-1,x0+1),ax=fx-x0,p=(y0*lw+x0)*4,p1=(y0*lw+x1)*4,p2=(y1*lw+x0)*4,p3=(y1*lw+x1)*4;
        for(let q=0;q<3;q++){const d=(F[p+q]*(1-ax)+F[p1+q]*ax)*(1-ay)+(F[p2+q]*(1-ax)+F[p3+q]*ax)*ay;T[i+q]=T[i+q]*(1-a)+(S1[i+q]+d)*a;}}}
    tc.putImageData(id,0,0);const x=C2(X.cv);x.clearRect(b.x,b.y,b.w,b.h);x.drawImage(t,b.x,b.y);return b;}
  /* 污點：從附近找相像的紋理拼上（跟 PS 同一套 shared/inpaint.js） */
  function spotPrep(st,b0){const mg=Math.round(Math.max(24,Math.min(b0.w,b0.h)*.9+Math.max(b0.w,b0.h)*.2+16)),b={x:Math.max(0,b0.x-mg),y:Math.max(0,b0.y-mg)};b.w=Math.min(X.w,b0.x+b0.w+mg)-b.x;b.h=Math.min(X.h,b0.y+b0.h+mg)-b.y;const k=Math.min(1,640/Math.max(b.w,b.h)),sw=Math.max(8,Math.round(b.w*k)),sh=Math.max(8,Math.round(b.h*k));
    const s=mk(sw,sh),sc=C2(s,1);sc.imageSmoothingQuality='high';sc.drawImage(X.base,b.x,b.y,b.w,b.h,0,0,sw,sh);const id=sc.getImageData(0,0,sw,sh),m=mk(sw,sh),mc=C2(m,1);mc.drawImage(maskIn(st.pts,st.R*1.05,1,b),0,0,sw,sh);const md=mc.getImageData(0,0,sw,sh).data,hole=new Uint8Array(sw*sh);let n=0;for(let i=0;i<sw*sh;i++)if(md[i*4+3]>8){hole[i]=1;n++;}
    if(n>=sw*sh*.95)throw new Error('刷的範圍把整張照片都包住了，旁邊要留一點才能補');
    return{id,sw,sh,hole,n,fin(d){if(!d)throw new Error('附近找不到可以用的紋理');if(d!==id.data)id.data.set(d);sc.putImageData(id,0,0);const t=mk(b0.w,b0.h),c=C2(t);c.drawImage(maskIn(st.pts,st.R*1.05,.82,b0),0,0);c.globalCompositeOperation='source-in';c.imageSmoothingQuality='high';c.drawImage(s,b.x-b0.x,b.y-b0.y,b.w,b.h);C2(X.cv).drawImage(t,b0.x,b0.y);}};}
  const worker=()=>{if(wk||bad)return wk;try{const t=[...document.scripts].find(x=>/shared\/inpaint\.js/.test(x.src));wk=new Worker(t.src);wk.onmessage=e=>{const j=job;if(j&&j.no===e.data.no){job=null;j.end(e.data.out);}};wk.onerror=()=>{bad=true;wk=null;settle();};}catch(e){bad=true;}return wk;};
  function settle(){const j=job;if(!j)return;job=null;if(wk){wk.terminate();wk=null;}j.end(pmInpaint(j.q.id.data,j.q.sw,j.q.sh,j.q.hole,{}));}
  /* 一筆做完：記步驟、插上小圖、收掉即時預覽 */
  function endStroke(b,kind,before){const x=X;C2(X.base).clearRect(b.x,b.y,b.w,b.h);C2(X.base).drawImage(X.cv,b.x,b.y,b.w,b.h,b.x,b.y,b.w,b.h);X.n++;X.ver++;X.enc=null;const s={b,before,node:null};X.st.push(s);X.st.length>60&&(X.st[X.st.length-61].before=null);
    const p=patch(b).then(n=>{s.node=n;if(s.gone)n.remove();if(!live)ov.style.display='none';});sync();clearTimeout(X.t);X.t=setTimeout(()=>encodeBg(x),1500);return p;}
  const snap=b=>{const c=mk(b.w,b.h);C2(c).drawImage(X.base,b.x,b.y,b.w,b.h,0,0,b.w,b.h);return c;};
  function finish(st){const b=boxOf(st.pts,st.R);if(!b)return null;const kind=st.kind;
    if(kind==='phClone'){const be=snap(b);cloneBox(st,b);return endStroke(b,kind,be);}
    if(kind==='phHeal'){const pad=Math.ceil(Math.max(6,st.R*.25)),bb={x:Math.max(0,b.x-pad),y:Math.max(0,b.y-pad)};bb.w=Math.min(X.w,b.x+b.w+pad)-bb.x;bb.h=Math.min(X.h,b.y+b.h+pad)-bb.y;const be=snap(bb);healBox(st,b);draw(st,true);return endStroke(bb,kind,be);}
    const be=snap(b),x=C2(X.cv);x.clearRect(b.x,b.y,b.w,b.h);x.drawImage(X.base,b.x,b.y,b.w,b.h,b.x,b.y,b.w,b.h);const Q=spotPrep(st,b);
    return new Promise((res,rej)=>{const end=d=>{try{Q.fin(d);draw(st,true);res(endStroke(b,kind,be));}catch(e){ov.style.display='none';rej(e);}};
      if(Q.n<1500||st.now||!worker())return end(pmInpaint(Q.id.data,Q.sw,Q.sh,Q.hole,{}));const d=Q.id.data.slice(),h=Q.hole.slice();job={no:++no,q:Q,end};wk.postMessage({no,d,W:Q.sw,H:Q.sh,hole:h},[d.buffer,h.buffer]);});}
  /* 刷的時候的即時畫面 */
  function draw(st,done){const o=byId(X.id),r=svg.getBoundingClientRect(),k=window.devicePixelRatio||1;if(!o)return;const W=Math.round(r.width*k),H=Math.round(r.height*k);if(ov.width!==W||ov.height!==H){ov.width=W;ov.height=H;ov.style.width=r.width+'px';ov.style.height=r.height+'px';}ov.style.left=r.left+'px';ov.style.top=r.top+'px';ov.style.display='block';
    const c=C2(ov);c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);c.setTransform(k*S.zoom,0,0,k*S.zoom,k*S.panX,k*S.panY);if(o.rot){c.translate(o.x+o.w/2,o.y+o.h/2);c.rotate(o.rot*Math.PI/180);c.translate(-o.x-o.w/2,-o.y-o.h/2);}c.translate(o.x,o.y);c.scale(o.w/X.w,o.h/X.h);c.globalAlpha=o.opacity==null?1:o.opacity;
    if(st.kind==='phSpot'&&!done){c.globalAlpha=.45;c.strokeStyle='#ff4d8d';c.lineCap=c.lineJoin='round';c.lineWidth=2*st.R;c.beginPath();c.moveTo(st.pts[0].x,st.pts[0].y);if(st.pts.length===1)c.lineTo(st.pts[0].x+.01,st.pts[0].y);st.pts.forEach(p=>c.lineTo(p.x,p.y));c.stroke();return;}
    const b=boxOf(st.pts,st.R);if(b)c.drawImage(X.cv,b.x,b.y,b.w,b.h,b.x,b.y,b.w,b.h);}
  /* 存回照片：背景先壓好 JPG，真的要用時通常已經好了；來不及就當場壓 */
  const png=x=>/^data:image\/(png|webp|gif)/.test(x.href)||x.alpha;
  function hasA(x){if(x.alpha!=null)return;x.alpha=false;if(!/^data:image\/jpe?g/.test(x.href)){const t=mk(200,200*x.h/x.w),c=C2(t,1);c.drawImage(x.base,0,0,t.width,t.height);const d=c.getImageData(0,0,t.width,t.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<250){x.alpha=true;break;}}}
  function encodeBg(x){if(x!==X||live||job)return;const v=x.ver;hasA(x);x.cv.toBlob(b=>{const f=new FileReader();f.onload=()=>{if(x===X&&x.ver===v)x.enc={v,href:f.result};};f.readAsDataURL(b);},png(x)?'image/png':'image/jpeg',.95);}
  let busy=false;
  function flush(){if(busy)return false;if(live){const st=live;live=null;st.now=true;try{finish(st);}catch(e){}}settle();const x=X;if(!x)return false;X=null;src=src&&src.id===x.id?src:null;clearTimeout(x.t);ov.style.display='none';x.g.remove();x.g.querySelectorAll('image').forEach(n=>n._u&&URL.revokeObjectURL(n._u));sync();
    const o=byId(x.id);if(!o||!x.n)return false;busy=true;try{hasA(x);o.href=x.enc&&x.enc.v===x.ver?x.enc.href:x.cv.toDataURL(png(x)?'image/png':'image/jpeg',.95);S._lbl='修照片（'+x.n+' 筆）';commit();}finally{busy=false;}return true;}
  function back(){settle();if(!X||!X.st.length)return false;const s=X.st[X.st.length-1];if(!s.before)return false;X.st.pop();s.gone=true;if(s.node)s.node.remove();for(const c of[X.base,X.cv]){const x=C2(c);x.clearRect(s.b.x,s.b.y,s.b.w,s.b.h);x.drawImage(s.before,s.b.x,s.b.y);}ov.style.display='none';X.n--;X.ver++;X.enc=null;sync();return true;}
  /* 別的動作會用到照片內容時，先把修的算進去 */
  const _cm=commit;commit=function(){if(X&&!busy)flush();return _cm.apply(this,arguments);};const _ts=toSVG;toSVG=function(){if(X&&!busy)flush();return _ts.apply(this,arguments);};
  const _rs=restore;restore=function(){if(X&&!busy)flush();return _rs.apply(this,arguments);};
  const _st=setTool;setTool=function(t){if(!isT(t)&&X)flush();const v=_st.apply(this,arguments);bar.style.display=isT(t)?'flex':'none';if(!isT(t)){ring.style.display=cross.style.display='none';}else{sync();const o=selObjs().find(o=>o.type==='image');if(o&&!Lk(o))open(o).then(sync).catch(e=>toast(e.message));else if(!S.objs.some(o=>o.type==='image'))toast('畫板上還沒有照片，先放一張進來');}svg.style.cursor=isT(t)?'none':'';return v;};
  addEventListener('pointerdown',e=>{if(X&&!svg.contains(e.target)&&!bar.contains(e.target)&&!(e.target.closest&&e.target.closest('#bUndo,#tools,.cmenu,#stage')))flush();},true);
  {const u=$('#bUndo');if(u)u.addEventListener('click',e=>{if(back()){e.preventDefault();e.stopImmediatePropagation();}},true);}
  function cur(e){if(!on()){ring.style.display=cross.style.display='none';return;}const d=B.r*2,a=e.altKey&&S.tool!=='phSpot';ring.style.display=a?'none':'block';Object.assign(ring.style,{width:d+'px',height:d+'px',left:(e.clientX-B.r)+'px',top:(e.clientY-B.r)+'px'});
    let c=null;if(a)c=[e.clientX,e.clientY];else if(X&&src&&src.id===X.id&&S.tool!=='phSpot'){const o=byId(X.id);if(o){const r=svg.getBoundingClientRect(),p=toPx(o,toDoc(e)),q=src.off?{x:p.x-src.off.x,y:p.y-src.off.y}:src.p,s=toD(o,q);c=[r.left+S.panX+s.x*S.zoom,r.top+S.panY+s.y*S.zoom];}}
    cross.style.display=c?'block':'none';if(c){cross.style.left=c[0]+'px';cross.style.top=c[1]+'px';}}
  svg.addEventListener('pointermove',cur);svg.addEventListener('pointerleave',()=>{ring.style.display=cross.style.display='none';});
  svg.addEventListener('pointerdown',async e=>{if(!on()||e.button||spaceDown||e.ctrlKey||e.metaKey)return;e.preventDefault();e.stopImmediatePropagation();const kind=S.tool,p=toDoc(e),alt=e.altKey;let o=X&&byId(X.id);{const h=hitImg(p);if(h&&(!o||h.id!==o.id)&&!(live))o=h;}if(!o){toast('在照片上刷');return;}if(Lk(o)){toast('這張照片鎖住了');return;}
    const evs=[p];let upd=false,go=null;const mv=ev=>{cur(ev);const l=ev.getCoalescedEvents?ev.getCoalescedEvents():[];for(const v of(l.length?l:[ev]))evs.push(toDoc(v));if(go)go();},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);upd=true;if(go)go();};addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
    settle();try{await open(o);}catch(er){up();toast(er.message);return;}if(!S.sel.includes(o.id)||S.sel.length!==1){S.sel=[o.id];buildProps();render([]);}
    const q0=toPx(o,p);if(alt&&kind!=='phSpot'){src={id:o.id,p:q0,off:null};toast('來源設好了，放開 Alt 到要修的地方刷');sync();return;}
    if(kind!=='phSpot'){if(!src||src.id!==o.id){toast('先按住 Alt 點照片上乾淨的地方當來源');return;}if(!src.off)src.off={x:q0.x-src.p.x,y:q0.y-src.p.y};}
    const st={kind,R:B.r/S.zoom*X.w/o.w,h:B.h,pts:[],off:src&&src.off};live=st;let done=0;
    go=()=>{if(live!==st)return;const from=st.pts.length;for(;done<evs.length;done++){const v=toPx(o,evs[done]),l=st.pts[st.pts.length-1];if(!l||Math.hypot(v.x-l.x,v.y-l.y)>=Math.max(1,st.R*.06))st.pts.push(v);}
      if(st.pts.length>from&&kind!=='phSpot')cloneBox(st,boxOf(st.pts.slice(Math.max(0,from-1)),st.R));if(st.pts.length>from)draw(st);
      if(upd){live=null;const r=finish(st);if(r)r.catch(er=>toast(er.message));else ov.style.display='none';}};go();},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='range'))return;if(document.querySelector('dialog[open]'))return;const m=e.ctrlKey||e.metaKey,k=window.rabyKey?rabyKey(e):e.key.toLowerCase(),stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(!m&&!e.altKey){if(k==='j'){stop();setTool(e.shiftKey?'phHeal':'phSpot');return;}if(k==='s'&&!e.shiftKey){const l=selObjs();if(l.length===1&&l[0].type==='image'||on()){stop();setTool('phClone');return;}}}
    if(!on())return;if(m&&!e.shiftKey&&!e.altKey&&k==='z'){if(back())stop();return;}
    if(!m&&(e.key==='['||e.key===']'||k==='['||k===']')){stop();if(e.shiftKey)B.h=Math.max(0,Math.min(1,B.h+(k===']'||e.key===']'?.1:-.1)));else B.r=Math.max(3,Math.min(300,B.r*(k===']'?1.18:1/1.18)));save();sync();if(ring.style.display==='block'){const x=parseFloat(ring.style.left)+parseFloat(ring.style.width)/2,y=parseFloat(ring.style.top)+parseFloat(ring.style.height)/2;Object.assign(ring.style,{width:B.r*2+'px',height:B.r*2+'px',left:x-B.r+'px',top:y-B.r+'px'});}}
    else if(e.key==='Escape'||e.key==='Enter'){stop();flush();setTool('select');}},true);
  async function stroke(kind,a){const o=a.object!=null?byId(+a.object):selObjs().find(o=>o.type==='image')||S.objs.find(o=>o.type==='image');if(!o||o.type!=='image')throw new Error('找不到照片');if(Lk(o))throw new Error('這張照片鎖住了');const pts=a.points;if(!Array.isArray(pts)||!pts.length||pts.some(p=>!Array.isArray(p)||!isFinite(+p[0])||!isFinite(+p[1])))throw new Error('points 要是 [[x,y],…]（畫布座標）');
    await open(o);const P=pts.map(p=>toPx(o,{x:+p[0],y:+p[1]})),st={kind,R:Math.max(1,(+a.size||40)/2*X.w/o.w),h:a.hardness==null?.6:Math.max(0,Math.min(1,+a.hardness)),pts:P,now:true};
    if(kind!=='phSpot'){if(!Array.isArray(a.from))throw new Error('from 要是來源點 [x,y]');const s=toPx(o,{x:+a.from[0],y:+a.from[1]});st.off={x:P[0].x-s.x,y:P[0].y-s.y};}const r=finish(st);if(!r)throw new Error('刷的地方不在照片上');await r;flush();return{nocommit:true,result:{object:o.id}};}
  const A='object（照片 id，不給＝選取的）, points [[x,y]…]（畫布座標）, size（畫布像素）, hardness（0-1）';
  reg('photo.clone','直接在照片上仿製：把 from 那裡的樣子蓋到 points 上',A+', from [x,y]',a=>stroke('phClone',a||{}));
  reg('photo.heal','直接在照片上修復：用 from 的紋理，明暗自動配合周圍',A+', from [x,y]',a=>stroke('phHeal',a||{}));
  reg('photo.spotHeal','直接在照片上去污點：從附近找相像的紋理補上（不是 AI）',A,a=>stroke('phSpot',a||{}));
  const M=MENUS.find(m=>m[0]==='物件');if(M)for(const t in K)M[1].push([K[t]+'（修照片）',KY[t],()=>setTool(t)]);
  return{open,flush,back,get on(){return X;},B,TIP};})();

/* v435 整份送到 PS：照片一張一張變成 PS 的圖片圖層（原本的像素，可以直接仿製、修補），字和形狀還是向量物件，上下順序、位置照舊。
   被剪裁、加了陰影模糊、當遮色片的照片跟別的東西連在一起，留在向量物件裡。東西很多（超過 24 個）時相鄰的向量併成一層。 */
(function(){
  const free=o=>o.type==='image'&&!o.isMask&&!clipOf(o)&&!hasFx(o)&&!(o.ap&&o.ap.length)&&/^data:|^blob:/.test(o.href);
  function split(bd){const all=S.objs,vis=all.filter(o=>V(o)&&!o.isMask),B={x:bd.x||0,y:bd.y||0,w:bd.w,h:bd.h},hit=b=>b.x<B.x+B.w&&b.x+b.w>B.x&&b.y<B.y+B.h&&b.y+b.h>B.y,ph=vis.filter(o=>free(o)&&hit(aabb([o])));if(!ph.length)return null;
    const units=[];for(const o of vis){const p=ph.includes(o),l=units[units.length-1];if(p){units.push({p:o});continue;}if(l&&l.v&&o.g&&l.v[0].g===o.g)l.v.push(o);else units.push({v:[o]});}
    let U=units.filter(u=>u.p||hit(aabb(u.v)));if(U.length>24){const m=[];for(const u of U){const l=m[m.length-1];if(u.v&&l&&l.v)l.v.push(...u.v);else m.push(u.p?u:{v:[...u.v]});}U=m;}
    const out=[],keepBg=S.doc.bgOn,masks=all.filter(o=>o.isMask),need=o=>all.filter(q=>q.id===o.tp||q.id===o.ish||(o.ithr||[]).includes(q.id)||q.wrap);S.doc.bgOn=false;
    try{for(const u of U){if(u.p){const o=u.p;out.push({t:'img',href:o.href,name:o.name||'照片',x:o.x-B.x,y:o.y-B.y,w:o.w,h:o.h,rot:o.rot||0,op:o.opacity==null?1:o.opacity,bl:o.blend});continue;}
        const b=aabb(u.v);let pad=4;for(const o of u.v){if(o.stroke&&o.stroke.on)pad=Math.max(pad,o.stroke.w*(o.stroke.as||o.stroke.ae?5:2)+4);if(o.sh&&o.sh.on)pad=Math.max(pad,Math.abs(o.sh.dx||0)+Math.abs(o.sh.dy||0)+(o.sh.blur||0)*2+8);if(o.fx)pad=Math.max(pad,(o.fx.blur||0)*2+(o.fx.gl?(o.fx.gr||10)*3:0)+8);if(o.ap)o.ap.forEach(q=>pad=Math.max(pad,(q.w||0)+Math.abs(q.dx||0)+Math.abs(q.dy||0)+4));if(o.type==='text')pad=Math.max(pad,(o.size||20)*.3);}
        /* 只留這一層的東西；沿路徑、放進形狀的字要用到的形狀放進來但先藏起來 */
        const dep=new Set();u.v.forEach(o=>need(o).forEach(q=>{if(!u.v.includes(q))dep.add(q);}));const hid=[...dep].filter(q=>!q.isMask).map(q=>[q,q.opacity]);const bl=u.v.length===1?u.v[0].blend:null;hid.forEach(([q])=>{q.opacity=0;});if(bl)delete u.v[0].blend;
        S.objs=all.filter(o=>u.v.includes(o)||masks.includes(o)||dep.has(o));const r={x:Math.floor(b.x-pad),y:Math.floor(b.y-pad),w:Math.ceil(b.w+pad*2),h:Math.ceil(b.h+pad*2)};let svgT;try{svgT=toSVG(r);}finally{hid.forEach(([q,v])=>{if(v==null)delete q.opacity;else q.opacity=v;});if(bl)u.v[0].blend=bl;S.objs=all;}
        const f=u.v.find(o=>o.type==='text')||u.v[0];out.push({t:'vec',svg:svgT,name:(u.v.length>1&&U.length>=24?'字和形狀':f.type==='text'?String(f.text).split('\n')[0].slice(0,24):f.name)||'形狀',x:r.x-B.x,y:r.y-B.y,w:r.w,h:r.h,op:1,bl});}}
    finally{S.objs=all;S.doc.bgOn=keepBg;}
    return{w:bd.w,h:bd.h,bg:bd.bg||S.doc.bg,bgOn:bd.bgOn!=null?!!bd.bgOn:!!S.doc.bgOn,ppi:boardPpi(bd),name:bd.name||'',layers:out};}
  const _ex=window.RABY_EXPORT;window.RABY_EXPORT=function(href){aiPhoto.flush();if(href!=='ps.html'||!S.objs.length)return _ex.apply(this,arguments);let L=null;try{L=split(curBoard());}catch(e){console.warn(e);}
    if(!L)return _ex.apply(this,arguments);return Promise.resolve(_ex.apply(this,arguments)).then(r=>r&&Object.assign(r,{meta:Object.assign(r.meta||{},{layers:L})}));};
  window.aiSplitForPS=split;
})();

/* v435 匯出圖片：PNG 或 JPG，可以選印刷解析度（寫進檔案，印刷店看得到），大圖直接在輸出時放大，畫面不用開很大。 */
(function(){
  const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})(),crc=b=>{let c=~0;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return~c>>>0;};
  async function dpi(blob,ppi){const b=new Uint8Array(await blob.arrayBuffer());if(b[0]===0xFF){if(b[2]===0xFF&&b[3]===0xE0&&b[6]===0x4A){b[13]=1;b[14]=ppi>>8;b[15]=ppi&255;b[16]=ppi>>8;b[17]=ppi&255;}return new Blob([b],{type:'image/jpeg'});}
    const c=new Uint8Array(21),d=new DataView(c.buffer),m=Math.round(ppi/.0254);d.setUint32(0,9);c.set([112,72,89,115],4);d.setUint32(8,m);d.setUint32(12,m);c[16]=1;d.setUint32(17,crc(c.subarray(4,17)));return new Blob([b.subarray(0,33),c,b.subarray(33)],{type:'image/png'});}
  async function make(bd,a){a=a||{};bd=bd&&bd.w?bd:curBoard();const base=boardPpi(bd),k=a.ppi?a.ppi/base:+a.scale||1,W=Math.round(bd.w*k),H=Math.round(bd.h*k),jpg=a.format==='jpg'||a.format==='jpeg';if(!(W>0&&H>0))throw new Error('尺寸不對');
    if(W>16000||H>16000||W*H>(window.rabyMob?rabyMob.out:2.2e8))throw new Error('這個大小（'+W+' × '+H+'）太大，瀏覽器做不出一張圖。大圖輸出請用 PDF（字和形狀是向量，多大都清楚），或選小一點的解析度');
    const kb=S.doc.bgOn;if(a.clear&&!jpg)S.doc.bgOn=false;let t;try{t=toSVG(bd);}finally{S.doc.bgOn=kb;}const u=URL.createObjectURL(new Blob([t],{type:'image/svg+xml'}));
    try{const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('有東西畫不出來'));i.src=u;});const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');if(jpg){x.fillStyle='#fff';x.fillRect(0,0,W,H);}x.imageSmoothingQuality='high';x.drawImage(im,0,0,W,H);
      if(/^tif/.test(a.format||'')){const p=Math.round(a.ppi||base*k),out=await rabyTiff.save(c,{ppi:p,cmyk:/cmyk/.test(a.format),alpha:!!a.clear});c.width=c.height=1;out.px=[W,H];out.ppi=p;return out;}const b=await new Promise(r=>c.toBlob(r,jpg?'image/jpeg':'image/png',a.quality||.92));c.width=c.height=1;if(!b)throw new Error('匯出失敗，尺寸可能太大');const p=Math.round(a.ppi||base*k);const out=await dpi(b,p);out.px=[W,H];out.ppi=p;return out;}finally{URL.revokeObjectURL(u);}}
  const xt=f=>/^tif/.test(f||'')?'tif':/^jp/.test(f||'')?'jpg':'png';
  const nm=(bd,x)=>`raby-ai-${bd.name?bd.name.replace(/[\\/:*?"<>|]/g,'')+'-':''}${stamp()}.${x}`;
  function ask(bd,all){const base=boardPpi(bd),cm=v=>Math.round(v/base*254)/100,L=Object.assign({fmt:'jpg',size:base>=150?'p300':'x2',clear:false},JSON.parse(localStorage.getItem('raby_ai_eximg')||'{}'));document.querySelector('dialog.exImg')?.remove();
    const d=document.createElement('dialog');d.className='exImg';const opt=[['x1','原尺寸',1],['x2','兩倍',2],['x4','四倍',4],['p150','印刷 150 ppi（海報、展板遠看）',150/base],['p300','印刷 300 ppi（名片、DM、雜誌）',300/base]];
    d.innerHTML='<h3 style="margin:0 0 12px">匯出圖片</h3><div class="row"><label>格式</label><select class="f"><option value="jpg">JPG（照片、檔案小）</option><option value="png">PNG（Logo、可透明）</option><option value="tif">TIFF（印刷、無損）</option><option value="tif-cmyk">TIFF（印刷四色 CMYK）</option></select></div><div class="row"><label>大小</label><select class="s">'+opt.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join('')+'</select></div><label class="chk cl" style="display:flex;gap:6px;margin:8px 0"><input type="checkbox">透明背景</label><div class="i" style="font-size:12px;color:var(--mut);margin:8px 0 14px;line-height:1.6;min-height:38px"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="no">取消</button><button class="ok pri">匯出</button></div>';
    d.style.cssText='min-width:320px;border:1px solid var(--line);border-radius:16px;background:var(--panel2);color:var(--tx);padding:18px 20px';document.body.append(d);const f=d.querySelector('.f'),s=d.querySelector('.s'),cl=d.querySelector('.cl input');f.value=L.fmt;s.value=L.size;cl.checked=L.clear;
    const up=()=>{const k=opt.find(o=>o[0]===s.value)[2],W=Math.round(bd.w*k),H=Math.round(bd.h*k),big=W>16000||H>16000||W*H>(window.rabyMob?rabyMob.out:2.2e8);d.querySelector('.cl').style.display=f.value==='png'||f.value==='tif'?'flex':'none';d.querySelector('.i').textContent=`${W} × ${H} 像素，印出來 ${cm(bd.w)} × ${cm(bd.h)} 公分`+(big?'。這個大小瀏覽器做不出一張圖，請改用 PDF 或選小一點。':'');d.querySelector('.ok').disabled=big;};f.onchange=s.onchange=up;up();
    return new Promise(res=>{const end=v=>{d.close();d.remove();res(v);};d.querySelector('.no').onclick=()=>end(null);d.oncancel=e=>{e.preventDefault();end(null);};d.querySelector('.ok').onclick=()=>{const o={fmt:f.value,size:s.value,clear:cl.checked};localStorage.setItem('raby_ai_eximg',JSON.stringify(o));end({format:o.fmt,clear:o.clear,...(o.size[0]==='p'?{ppi:+o.size.slice(1)}:{scale:+o.size.slice(1)})});};d.showModal();});}
  exportPNG=async function(bd,k,o){if(!bd||!bd.w)bd=curBoard();let a=o||(k!=null?{scale:k,clear:!!S.pngClear,format:'png'}:null);if(!a){a=await ask(bd);if(!a)return;}try{const b=await make(bd,a);download(b,nm(bd,xt(a.format)));return b.px;}catch(e){toast(e.message);if(o&&o.strict)throw e;}};
  exportAllBoards=async function(kind){const all=boardsAll();if(kind!=='png'){all.forEach((b,i)=>setTimeout(()=>exportSVG(b),i*400));toast(`匯出 ${all.length} 個畫板`);return;}const a=await ask(all[0]);if(!a)return;const L=[];try{for(const b of all){toast(`正在做第 ${L.length+1}／${all.length} 個畫板`);const x=xt(a.format);L.push({name:(b.name||'畫板 '+(L.length+1)).replace(/[\\/:*?"<>|]/g,'')+'-'+(L.length+1)+'.'+x,blob:await make(b,a)});}
    if(L.length===1)download(L[0].blob,L[0].name);else download(await rabyZip(L),'raby-ai-'+stamp()+'.zip');toast(`匯出 ${L.length} 個畫板`);}catch(e){toast(e.message);}};
  {const b=$('#bPng');if(b){b.onclick=()=>exportPNG();}}
  window.aiExportImage=make;
  reg('export.image','匯出圖片檔（JPG、PNG、TIFF），解析度會寫進檔案','format（jpg／png／tif／tif-cmyk 印刷四色）, ppi（印刷解析度，例如 300）或 scale（倍數）, clear（PNG 透明背景）, quality（JPG 0-1）, noDownload',async a=>{a=a||{};const bd=curBoard(),b=await make(bd,a);if(!a.noDownload)download(b,nm(bd,a.format?xt(a.format):'jpg'));return{nocommit:true,result:{w:b.px[0],h:b.px[1],ppi:b.ppi,bytes:b.size,...(a.noDownload?{url:URL.createObjectURL(b)}:{})}};});
})();

/* ===== v507 形狀效果（像向量軟體的「即時效果」）：彎曲、縮攏膨脹、粗糙、鋸齒、扭轉、轉角變圓、位移、重複變形。
   o.le=[{id,k,on:false＝關掉,grp:1＝跟同一個 id 的物件一起算外框,…參數}]（一律換新陣列）。物件本身不變（文字還能改字、路徑還能改錨點），畫的時候才算：
   P(o)＝把效果做完的「替身」（type path，其他設定照舊），畫面在 syncAp、匯出在 toSVG、遮色片在 clipDef 用它；原本的元素留在畫面上但不上色（文字要靠它量大小、轉外框）。
   在物件自己沒轉之前的方向算（矩形、文字看 rot，路徑看 leR），所以轉了以後效果跟著轉。結果照「離基準點多遠」快取，移動不用重算。 */
aiLe=(function(){
  const PT=[['smooth','圓滑'],['corner','尖角']],WK=[['arc','圓弧'],['arch','拱形'],['bulge','膨脹'],['flag','旗幟'],['wave','波浪'],['rise','上升']],
  K={warp:{n:'彎曲',p:[['style','樣式',WK,'arc'],['bend','彎多少',-100,100,40]]},pucker:{n:'縮攏／膨脹',p:[['amt','程度',-100,100,40]]},rough:{n:'粗糙',p:[['size','大小',0,40,4],['detail','細節',1,20,6],['pt','點',PT,'smooth'],['seed','換一種',1,50,7]]},
    zigzag:{n:'鋸齒',p:[['size','大小',0,40,5],['ridges','每段幾個',1,30,4],['pt','點',PT,'corner']]},twist:{n:'扭轉',p:[['deg','角度',-360,360,60]]},round:{n:'轉角變圓',p:[['r','半徑',0,200,20]]},
    offset:{n:'位移',p:[['d','距離',-100,100,10],['join','轉角',[['miter','尖角'],['round','圓角'],['bevel','斜角']],'miter']]},copies:{n:'重複變形',p:[['n','幾份',1,60,6],['dx','往右',-300,300,40],['dy','往下',-300,300,0],['rot','轉',-180,180,0],['sc','大小 %',50,150,100]]}},
  AL={style:'style',bend:'bend',amount:'amt',angle:'deg',radius:'r',distance:'d',points:'pt',copies:'n',scale:'sc',rotate:'rot'};
  const can=o=>!!(o&&['rect','ellipse','path','text'].includes(o.type)&&!(o.type==='text'&&tpOf(o))),on=o=>!!(o&&o.le&&o.le.length&&can(o)&&o.le.some(e=>e.on!==false));
  const BC=new Map(),RC=new Map(),r3=v=>Math.round(v*1e3)/1e3;let fv=0;
  const ref=o=>o.type==='ellipse'?[o.cx,o.cy]:o.type==='path'?[o.subs[0].nodes[0].x,o.subs[0].nodes[0].y]:[o.x,o.y],ang=o=>o.type==='path'?o.leR||0:o.rot||0;
  const map=(subs,f)=>{const o={};mapSubs(o,{subs},f);return o.subs;},shift=(subs,x,y)=>x||y?map(subs,(a,b)=>[a+x,b+y]):subs,turn=(subs,d)=>{if(!d)return subs;const a=rad(d),c=Math.cos(a),s=Math.sin(a);return map(subs,(x,y)=>[x*c-y*s,x*s+y*c]);};
  const bb=L=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const subs of L)for(const q of samplePath({subs},6)){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;}return{x0,y0,x1,y1,cx:(x0+x1)/2,cy:(y0+y1)/2,d:Math.hypot(x1-x0,y1-y0)||1,x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};};
  const gKey=o=>{const[a,b]=ref(o);if(o.type==='path')return o.subs.map(s=>(s.closed?'z':'-')+s.nodes.map(n=>[r3(n.x-a),r3(n.y-b),r3(n.ix-a),r3(n.iy-b),r3(n.ox-a),r3(n.oy-b),n.r||0,n.rt||''].join()).join(';')).join('|');
    if(o.type==='rect')return[o.w,o.h,o.r||0,o.rot||0].join();if(o.type==='ellipse')return[o.rx,o.ry,o.rot||0].join();const t=tboxes.get(o.id);
    return JSON.stringify([o.text,o.size,o.font,o.weight,o.anchor,o.ls,o.lh,o.italic,o.ul,o.bw,o.rot,o.vt||0,tParaKey(o).replace(/[\d.-]+(?=,?$)/,m=>o.vt?'':m),o.rot&&t?[r3(t.x+t.width/2-a),r3(t.y+t.height/2-b)]:0,fv,o.stroke.on]);};
  /* 物件本來的外形（文字先換成外框），畫面座標 */
  function base(o){const k=gKey(o),c=BC.get(o.id),[x,y]=ref(o);if(c&&c.k===k)return{subs:shift(c.subs,x-c.x,y-c.y),rule:c.rule};let p;
    if(o.type==='text'){const O=S.objs,s=S.sel;S.objs=O.slice();try{if(!String(o.text).trim())return null;const n=outlineText(o);p={subs:n.subs,rule:n.rule||'evenodd'};}finally{S.objs=O;S.sel=s;}}
    else{const q=warpPrep({...o,le:undefined});p={subs:q.subs,rule:o.rule};}
    if(BC.size>800)BC.clear();BC.set(o.id,{k,x,y,...p});return p;}
  function one(e,subs,B,box,o){const cp=()=>({subs:subs.map(s=>({closed:s.closed,nodes:s.nodes.map(n=>({...n}))}))});
    if(e.k==='warp'){const b=(+e.bend||0)/100;return b?map(subs.map(s=>warpSplit(s,s.nodes.length>40?2:4)),warpFn(e.style||'arc',b,B)):subs;}
    if(e.k==='round')return e.r>0?subs.map(s=>{const q=lcSub({closed:s.closed,nodes:s.nodes.map(n=>({...n,r:+e.r}))});return{closed:q.closed,nodes:q.nodes.map(({r,rt,...n})=>n)};}):subs;
    if(e.k==='offset'){if(!+e.d)return subs;const O=S.objs,u=uid,t=newObj('path',{subs});t.stroke={...t.stroke,on:false};S.objs=[t];try{const id=offsetPath(t,+e.d,e.join);return S.objs.find(q=>q.id===id).subs;}catch(x){return[];}finally{S.objs=O;uid=u;}}
    if(e.k==='copies'){const out=[],n=Math.max(1,Math.min(200,Math.round(+e.n||1))),a=rad(+e.rot||0),k=(+e.sc||100)/100;for(let i=0;i<n;i++){const c=Math.cos(a*i),s=Math.sin(a*i),m=Math.pow(k,i);out.push(...map(subs,(x,y)=>{const X=(x-B.cx)*m,Y=(y-B.cy)*m;return[B.cx+X*c-Y*s+(+e.dx||0)*i,B.cy+X*s+Y*c+(+e.dy||0)*i];}));}return out;}
    return aiDistortOne(cp(),e.k,{...e},box?B:bb([subs]),o.id%97).subs;}
  /* 做到第 n 個效果為止（方向轉正、以原點為軸） */
  function stage(o,n,a){const b=base(o);if(!b)return null;let subs=turn(b.subs,-a);for(let i=0;i<n;i++){const e=o.le[i];if(e.on===false)continue;let B=null;if(e.grp){const L=S.objs.filter(x=>x.id!==o.id&&x.le&&can(x)&&V(x)&&x.le.some(q=>q.id===e.id));if(L.length)B=bb([subs,...L.map(x=>stage(x,x.le.findIndex(q=>q.id===e.id),a)).filter(Boolean)]);}
      subs=one(e,subs,B||bb([subs]),!!B,o);if(!subs.length)break;}return subs;}
  function P(o){if(!on(o))return o;try{const[x,y]=ref(o),a=ang(o),gr=o.le.filter(e=>e.grp&&e.on!==false).map(e=>S.objs.filter(q=>q.id!==o.id&&q.le&&V(q)&&q.le.some(z=>z.id===e.id)).map(q=>{const[u,v]=ref(q);return[q.id,r3(u-x),r3(v-y),gKey(q),JSON.stringify(q.le)];}));
      const k=gKey(o)+'#'+a+JSON.stringify(o.le)+(gr.length?JSON.stringify(gr):'');let c=RC.get(o.id);if(!c||c.k!==k){const s=stage(o,o.le.length,a);if(!s)return o;if(RC.size>800)RC.clear();RC.set(o.id,c={k,x,y,subs:turn(s,a),rule:base(o).rule});}
      const p={...o,type:'path',subs:shift(c.subs,x-c.x,y-c.y),rot:0,le:undefined,rule:c.rule||(o.le.some(e=>e.k==='copies'&&e.on!==false)&&(o.type!=='path'||o.subs.length<2)?'nonzero':'evenodd')};
      if(o.type==='text'){for(const q of['x','y','size','text','anchor','bw','ish','ithr','tp','vt'])delete p[q];if(o.stroke.on&&o.fill.t!=='none')p.stroke={...o.stroke,al:'out',w:o.stroke.w/2};}
      return p;}catch(e){console.warn('形狀效果',e);return o;}}
  const all=f=>function(){if(!S.objs.some(on))return f.apply(this,arguments);const O=S.objs;S.objs=O.map(P);try{return f.apply(this,arguments);}finally{S.objs=O;}};
  /* ---- 畫面 ---- */
  const _sp=spec;spec=function(o){const r=_sp.apply(this,arguments);if(on(o)&&!o.isMask){r.a.fill='none';r.a.stroke='none';for(const k of['stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','filter','style','opacity'])delete r.a[k];}return r;};
  const _sa=syncAp;syncAp=function(o,e){if(!on(o)||o.isMask)return _sa.apply(this,arguments);const old=apEls.get(o.id);if(old){old.forEach(c=>c.remove());apEls.delete(o.id);}if(!V(o)||!e.parentNode)return;const p=P(o);if(p===o)return;
    const c=sv('path',{..._sp(p).a,'data-id':o.id});if(Lk(o))c.setAttribute('pointer-events','none');e.after(c);_sa.call(this,p,c);apEls.set(o.id,[...(apEls.get(o.id)||[]),c]);};
  const _cd=clipDef;clipDef=function(o){return _cd.call(this,P(o));};gradDefs=all(gradDefs);
  const _ot=objThumb;objThumb=function(o){if(!on(o)||o.type==='text')return _ot.apply(this,arguments);const p=P(o),t=_ot.call(this,o);if(t){t.append(sv('path',_sp(p).a));const a=aabb([p]),d=Math.max(a.w,a.h)*.08+1;t.setAttribute('viewBox',`${a.x-d} ${a.y-d} ${a.w+d*2} ${a.h+d*2}`);}return t;};
  const _ra=rotateAbout;rotateAbout=function(o,src,b0,px,py,deg){const r0=src&&src.leR||0,r=_ra.apply(this,arguments);if(o.type==='path'&&(o.le||r0))o.leR=(r0+deg)%360;return r;};
  const _ff=fontsFor;fontsFor=async function(l){const r=await _ff.apply(this,arguments);if(r&&l.some(on)){fv++;render();}return r;};
  /* ---- 指令 ---- */
  const DEF=k=>Object.fromEntries(K[k].p.map(p=>[p[0],p[p.length-1]]));
  function clean(k,a,cur){const o={...(cur||DEF(k))};for(const q in a){const n=K[k].p.find(p=>p[0]===q)?q:K[k].p.find(p=>p[0]===AL[q])?AL[q]:null;if(!n)continue;const p=K[k].p.find(p=>p[0]===n);
      if(Array.isArray(p[2])){const m=p[2].find(x=>x[0]===a[q]||x[1]===a[q]);if(!m)throw new Error(p[1]+' 可用：'+p[2].map(x=>x[0]+' '+x[1]).join('、'));o[n]=m[0];}else{const v=+a[q];if(!isFinite(v))throw new Error(p[1]+' 要是數字');o[n]=v;}}return o;}
  const targets=a=>{const l=(a&&a.objects?[].concat(a.objects).map(x=>byId(+x)||S.objs.find(o=>o.name===x)):selObjs()).filter(o=>o&&can(o)&&!o.isMask);if(!l.length)throw new Error('先選形狀或文字（圖片和沿路徑的文字不行）');return l;};
  const kind=k=>K[k]?k:Object.keys(K).find(q=>K[q].n===k)||WK.some(w=>w[0]===k||w[1]===k)&&'warp';
  function add(l,k0,a){const k=kind(k0);if(!k)throw new Error('kind 可用：'+Object.keys(K).map(q=>q+' '+K[q].n).join('、'));const p=clean(k,k==='warp'&&k0!=='warp'&&k0!=='彎曲'?{style:k0,...a}:a||{}),id=uid++,g=l.length>1&&!(a&&a.together===false)&&k!=='round'&&k!=='offset';
    for(const o of l)o.le=[...(o.le||[]),{id,k,...p,...(g?{grp:1}:{})}];return id;}
  /* 改一個效果：一起算的那一組全部一起改 */
  function edit(l,id,f){const ids=new Set(l.map(o=>o.id));for(const o of S.objs){if(!o.le)continue;const e=o.le.find(q=>q.id===id);if(!e||!(ids.has(o.id)||e.grp))continue;const n=f(e);o.le=n?o.le.map(q=>q.id===id?n:q):o.le.filter(q=>q.id!==id);if(!o.le.length){delete o.le;delete o.leR;}}}
  const find=(o,a)=>{const L=o.le||[];const e=a.id!=null?L.find(q=>q.id===+a.id):a.index!=null?L[+a.index-1]:a.kind?L.find(q=>q.k===kind(a.kind)):L[L.length-1];if(!e)throw new Error('這個物件沒有這個形狀效果');return e;};
  function expand(l){let n=0;for(const o of l){if(!on(o)){delete o.le;continue;}const p=P(o);if(p===o)continue;const q=clone(p);delete q.le;delete q.leR;for(const k of['font','weight','ls','lh','italic','ul','pi','pl','pr','ps','jus','li','_li','ts'])if(o.type==='text')delete q[k];if(o.type==='text')q.name='外框 '+String(o.text).replace(/\n/g,' ').slice(0,12);S.objs[S.objs.indexOf(o)]=q;n++;}return n;}
  reg('effect.add','加形狀效果（之後隨時能改，文字還是文字、路徑還是路徑）','kind（warp 彎曲、pucker 縮攏膨脹、rough 粗糙、zigzag 鋸齒、twist 扭轉、round 轉角變圓、offset 位移、copies 重複變形；也可以直接給 arc／arch／bulge／flag／wave／rise）, bend, amount, size, detail, ridges, points, seed, angle, radius, distance, join, copies, dx, dy, rotate, scale, together（好幾個一起算，預設 true）, objects',a=>{a=a||{};const l=targets(a),id=add(l,a.kind||'warp',a);S._lbl='形狀效果：'+K[kind(a.kind||'warp')].n;return{id,objects:l.length};});
  reg('effect.set','改形狀效果','index（第幾個，從 1）或 id 或 kind, on（true／false）, 其他跟 effect.add 一樣, objects',a=>{const l=targets(a),e=find(l[0],a||{}),n=clean(e.k,a,e);if(a.on!=null){if(a.on)delete n.on;else n.on=false;}edit(l,e.id,q=>({...n}));S._lbl='改形狀效果';return{id:e.id};});
  reg('effect.remove','拿掉形狀效果','index／id／kind（不給＝最後一個，all:true＝全部）, objects',a=>{const l=targets(a);if(a&&a.all)l.forEach(o=>{delete o.le;delete o.leR;});else edit(l,find(l[0],a||{}).id,()=>null);S._lbl='拿掉形狀效果';});
  reg('effect.list','列出這個物件的形狀效果','objects',a=>({nocommit:true,result:(targets(a)[0].le||[]).map((e,i)=>({index:i+1,name:K[e.k].n,...e}))}));
  reg('effect.expand','把形狀效果變成一般路徑（之後不能再改效果）','objects',a=>{const l=targets(a).filter(o=>o.le);if(!l.length)throw new Error('選取的物件沒有形狀效果');const n=expand(l);S._lbl='形狀效果變成路徑';return{objects:n};});
  /* ---- 介面 ---- */
  function ui(k,a){let l;try{l=targets();add(l,k,a);}catch(e){return toast(e.message);}S._lbl='形狀效果：'+K[kind(k)].n;commit();buildProps();const h=document.querySelector('.leBox');if(h)h.scrollIntoView({block:'nearest'});const t=l.filter(o=>o.type==='text');if(t.length)fontsFor(t,true);}
  const draw1=o=>render(S.objs.filter(q=>q.le&&(q.id===o.id||selObjs().includes(q)||o.le&&o.le.some(e=>e.grp&&q.le.some(z=>z.id===e.id)))));
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const l=selObjs().filter(o=>o.le&&can(o)),PP=document.getElementById('props');if(!PP||!l.length)return r;const o=l[0],h=el('h4','','形狀效果'),box=el('div','leBox');
      o.le.forEach((e,i)=>{const it=el('div','leIt'+(e.on===false?' off':'')),hd=el('div','leH'),b=(t,tip,f)=>{const x=el('button','',t);x.type='button';x.title=tip;x.onclick=f;return x;};it.dataset.le=e.id;
        const go=(f,lb)=>{edit(l,e.id,f);S._lbl=lb;commit();buildProps();};
        const eye=b(e.on===false?'○':'●',e.on===false?'打開':'先關掉',()=>go(q=>{const n={...q};if(n.on===false)delete n.on;else n.on=false;return n;},'形狀效果開關'));hd.append(eye,el('b','',K[e.k].n));if(e.grp){const s=el('span','','一起');s.title='選取的物件當成一整塊一起變';hd.append(s);}
        if(i)hd.append(b('↑','先做這個',()=>{for(const q of l){const j=(q.le||[]).findIndex(z=>z.id===e.id);if(j>0){const L=[...q.le];[L[j-1],L[j]]=[L[j],L[j-1]];q.le=L;}}S._lbl='形狀效果順序';commit();buildProps();}));hd.append(b('✕','拿掉',()=>go(()=>null,'拿掉形狀效果')));it.append(hd);
        if(e.on!==false)for(const p of K[e.k].p){const rw=el('div','row');rw.append(el('label','',p[1]));if(Array.isArray(p[2])){const s=el('select');p[2].forEach(([v,t])=>s.append(new Option(t,v)));s.value=e[p[0]];s.onchange=()=>go(q=>({...q,[p[0]]:s.value}),'改形狀效果');rw.append(s);}
          else{const s=el('input'),n=el('input');s.type='range';s.min=p[2];s.max=p[3];s.value=e[p[0]];n.type='number';n.value=e[p[0]];n.style.width='62px';const set=v=>{edit(l,e.id,q=>({...q,[p[0]]:v}));draw1(o);};s.oninput=()=>{n.value=s.value;set(+s.value);};n.oninput=()=>{if(n.value!==''&&isFinite(+n.value)){s.value=n.value;set(+n.value);}};s.onchange=n.onchange=()=>{S._lbl='改形狀效果';commit();};s.dataset.lek=p[0];rw.append(s,n);}it.append(rw);}
        box.append(it);});
      const w=el('div','btns');w.append(uiBtn('＋ 再加一個',async()=>{const k=await rabyChoose('要加什麼形狀效果？',Object.keys(K).map(q=>[q,K[q].n]));if(k)ui(k);}),uiBtn('變成一般路徑',()=>raby.run('effect.expand'),'做完就不能再改效果'));box.append(w);PP.append(h,box);}catch(e){console.warn(e);}return r;};
  {const m=MENUS.find(m=>m[0]==='效果');m[1]=m[1].filter(it=>!(it&&/^(彎曲（|扭曲與變形)/.test(it[0])));const c=m[1].find(it=>it&&it[0]==='清除所有效果'),f=c[2];c[2]=()=>{selObjs().forEach(o=>{delete o.le;delete o.leR;});return f();};}
  return{on,P,K,WK,all,ui,add,can,grp:o=>o.le.some(e=>e.grp)||(o.stroke&&/^(in|out)$/.test(o.stroke.al||''))||o.type==='text'};
})();

/* ===== v512 字型特殊字形（OpenType）=====
   o.ot={標籤:值}（換新物件；沒寫的照瀏覽器預設：連字 liga、前後文 calt 開著）。畫面、SVG 用 style 的 font-feature-settings，
   轉外框和匯出 PDF 由 shared/fonts.js 的 gsub() 照同一套規則換字形。換行量字寬走 otW()→width()（放一個看不見的 <text> 問瀏覽器）。 */
window.aiOt=(function(){
  const F=[['liga','連字','fi、fl 這種黏在一起的字',1],['calt','看前後文換字','手寫字型會自動換接法',1],['dlig','裝飾連字','ct、st 這類比較花的連字'],['swsh','花體字','大寫字母拉出長尾巴'],['salt','替代字形','同一個字的另一種寫法'],['titl','標題用大寫','放大用、比較細緻的大寫'],['smcp','小型大寫','小寫字母變成矮一點的大寫'],['c2sc','大寫也變小型大寫',''],['onum','舊式數字','數字高高低低，放在內文比較好看'],['lnum','齊高數字',''],['tnum','等寬數字','表格、價格對得齊'],['pnum','不等寬數字',''],['frac','分數','1/2 變成真的分數'],['ordn','序數','1st、2nd 的字母變小上標'],['sups','上標',''],['subs','下標',''],['zero','0 加斜線','跟英文字母 O 分得開'],['case','標點對齊大寫','全部大寫時，括號、破折號往上移'],['palt','中文標點擠壓','標點和假名不佔滿一格，標題比較緊'],['ruby','注音用小字','']];
  const NM=Object.fromEntries(F.map(f=>[f[0],f[1]])),DEF={liga:1,calt:1};
  const css=o=>Object.entries(o.ot||{}).map(([k,v])=>`'${k}' ${v}`).join(',');
  const _sp=spec;spec=function(o){const r=_sp.apply(this,arguments);if(o&&o.type==='text'&&o.ot&&r&&r.a){const c=css(o);if(c)r.a.style=(r.a.style?r.a.style+';':'')+'font-feature-settings:'+c;}return r;};
  let sv=null,tx=null;const W=new Map();
  function width(o,s){if(!s)return 0;const k=[o.font,o.weight||400,!!o.italic,css(o),s].join('|');let w=W.get(k);if(w==null){if(!sv){sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.setAttribute('style','position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden');tx=document.createElementNS('http://www.w3.org/2000/svg','text');tx.setAttribute('font-size','100');tx.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');sv.append(tx);document.body.append(sv);}
      tx.setAttribute('style','font-feature-settings:'+css(o));tx.setAttribute('font-family',o.font||'sans-serif');tx.setAttribute('font-weight',o.weight||400);tx.setAttribute('font-style',o.italic?'italic':'normal');tx.textContent=s;w=tx.getComputedTextLength()/100;if(W.size>8000)W.clear();W.set(k,w);}return w*o.size;}
  /* 換一個功能：v＝0 關、1 開（替代字形、花體可以 2、3…換下一種）、null＝回到字型預設 */
  function set(l,p){l=l.filter(o=>o.type==='text');if(!l.length)throw new Error('先選文字');for(const o of l){const n={...(o.ot||{})};for(const[k,v]of Object.entries(p)){if(!/^[a-z0-9]{4}$/i.test(k))throw new Error('字型功能的代號是 4 個字母，例如 '+F.slice(0,6).map(f=>f[0]).join('、'));const x=v==null?null:v===true?1:v===false?0:Math.max(0,Math.min(99,Math.round(+v)||0));if(x==null||x===(DEF[k]||0))delete n[k];else n[k]=x;}if(p.onum)delete n.lnum;if(p.lnum)delete n.onum;if(p.tnum)delete n.pnum;if(p.pnum)delete n.tnum;if(Object.keys(n).length)o.ot=n;else delete o.ot;}return l.length;}
  const val=(o,k)=>(o.ot&&o.ot[k]!=null)?o.ot[k]:DEF[k]||0;
  async function tags(o){if(!window.rabyFonts||!rabyFonts.can())return null;await fontsFor([o],false);return rabyFonts.on?rabyFonts.tags(o.font,+o.weight||400,!!o.italic):null;}
  let tk=0;
  function box(P,o){const b=document.createElement('div');b.className='otBox';b.innerHTML='<div class="otH">特殊字形</div><div class="otG"></div><div class="otN"></div>';const g=b.querySelector('.otG'),nt=b.querySelector('.otN');
    const draw=T=>{g.textContent='';const ss=T?T.filter(t=>/^ss\d\d$/.test(t)).sort():[],has=k=>!T||T.includes(k);let L=F.filter(f=>has(f[0]));if(!T)L=L.filter(f=>!/^(titl|ruby|c2sc|pnum|lnum|subs)$/.test(f[0]));
      const add=(k,n,tip)=>{const c=document.createElement('button');c.type='button';c.dataset.ot=k;const v=val(o,k);c.className=v?'on':'';c.textContent=n+(v>1?' '+v:'');c.title=(tip?tip+'。':'')+(/^(salt|swsh)$/.test(k)?'再點一次換下一種，Alt 點＝關掉':'');c.onclick=e=>{const many=/^(salt|swsh)$/.test(k),cur=val(o,k);set(selObjs(),{[k]:e.altKey?0:many?(cur>=6?0:cur+1):cur?0:1});S._lbl='特殊字形：'+n;commit();buildProps();};g.append(c);};
      L.forEach(f=>add(...f));ss.forEach(t=>add(t,'樣式 '+(+t.slice(2)),'這套字型自己設計的另一種樣子'));
      nt.textContent=T?(L.length+ss.length?'':'這套字型沒有特殊字形'):'亮起來但沒變化，代表這套字型沒有這種字形';
      if(!T&&window.rabyFonts&&rabyFonts.can()){const a=document.createElement('button');a.type='button';a.className='otA';a.textContent='只顯示這套字型有的';a.title='瀏覽器會問能不能看電腦裡的字型，按「允許」';a.onclick=async()=>{await fontsFor([o],true);buildProps();};nt.append(a);}};
    draw(null);const n=++tk;tags(o).then(T=>{if(n===tk&&T)draw(T);}).catch(()=>{});return b;}
  const st=document.createElement('style');st.textContent='.otBox{margin:6px 0;padding:6px 0;border-top:1px solid var(--line)}.otH{font-weight:600;font-size:12px;margin-bottom:6px}.otG{display:flex;flex-wrap:wrap;gap:5px}.otG button,.otA{width:auto!important;font-size:12px;padding:4px 9px;border-radius:8px;background:var(--panel3);border:1px solid var(--line);color:var(--tx)}.otG button.on{background:var(--acc);border-color:var(--acc);color:var(--onacc)}.otN{font-size:11.5px;color:var(--mut);margin-top:6px;display:flex;flex-direction:column;gap:6px;align-items:flex-start}';document.head.append(st);
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const P=$('#props'),l=selObjs();if(!P||l.length!==1||l[0].type!=='text'||l[0].vt||P.querySelector('.otBox'))return;const a=P.querySelector('.paraBox');const b=box(P,l[0]);if(a)a.after(b);else P.append(b);}catch(e){console.warn(e);}};
  function panel(){const l=selObjs().filter(o=>o.type==='text');if(!l.length)return toast('先選文字');const P=$('#props');buildProps();P.classList.add('advT');setTimeout(()=>{const b=P.querySelector('.otBox');if(b){b.scrollIntoView({block:'center'});b.animate([{background:'var(--acc)'},{background:'transparent'}],{duration:700});}},0);}
  const M=MENUS.find(m=>m[0]==='文字');if(M)M[1].push(['特殊字形（花體、連字）…','',panel]);
  reg('text.features','字型特殊字形（OpenType）：連字、花體、小型大寫、分數、中文標點擠壓…','objects, set {標籤:0／1／2…，null＝回預設}（'+F.map(f=>f[0]+' '+f[1]).join('、')+'、ss01～ss20 樣式組）, reset, list（true＝看這套字型有哪些，要先允許讀字型）',async a=>{const l=a.objects?S.objs.filter(o=>a.objects.includes(o.id)):selObjs(),t=l.filter(o=>o.type==='text');if(!t.length)throw new Error('先選文字');
    if(a.list)return{nocommit:true,result:{now:t[0].ot||{},has:await tags(t[0])}};if(a.reset)t.forEach(o=>delete o.ot);if(a.set)set(t,a.set);if(!a.set&&!a.reset)throw new Error('要給 set，例如 {"swsh":1}');S._lbl='特殊字形';return t.map(o=>o.ot||{});});
  return{width,set,css,NM,panel};
})();

/* v422 精簡介面（跟 PS v419–v421 同一套，共用做法在 shared/compact.js；對照 RA 桌面上的 Illustrator）：
   - 上方選單 aiMenus()：檔案、編輯、物件、文字、選取、效果、檢視、視窗、AI。功能只有一份：mi('開頭文字') 去舊的 MENUS 清單拿原本那一項（各版本照舊把新功能 push 進 MENUS 就好），id() 按原本有 id 的按鈕，press() 送快捷鍵。
     MENUS 裡有、但選單沒安排位置的項目會自動出現在「物件 → 其他」，不會不見。
   - 左邊 32 個工具疊成 18 格，填色／外框色在最下面（選到物件時顯示並直接改它的顏色）。
   - 選項列只放目前工具或選到的東西用得到的。
   - 屬性面板 tidy()：重排原本的列（不是另一份）：位置與大小、填色、外框、透明度、對齊、快速動作，其他收合或放「更多」。
   - 圖層面板下面一排圖示，圖層的上下搬移在 ⋯。 */
function aiMenus(C,before,A){
  const used=new Set(),err=e=>toast((e&&e.message)||String(e)),all=()=>MENUS.flatMap(m=>m[1].filter(Boolean).map(it=>[m[0],it]));
  const has=()=>selObjs().length,T=t=>selObjs().some(o=>o.type===t);
  const N1=()=>has()?{}:{on:false,why:'先點一個物件'},N2=()=>has()>1?{}:{on:false,why:'先選兩個以上的物件（按住 Shift 點）'},NT=()=>T('text')?{}:{on:false,why:'先點一段文字'},NP=()=>selObjs().some(o=>o.type!=='text'&&o.type!=='image')?{}:{on:false,why:'先點一個形狀或路徑'},NL=()=>selObjs().some(aiLe.can)?{}:{on:false,why:'先點一個形狀或文字'},NI=()=>T('image')?{}:{on:false,why:'先點一張圖片'};
  const mi=(t,n,o,k)=>{const h=all().find(([m,it])=>it[0].startsWith(t));if(!h)return null;used.add(h[1]);return Object.assign({n:n||h[1][0],k:k!=null?k:h[1][1],f:runM(h[1][2])},o||{});};
  const id=(n,i,k,o)=>Object.assign({n,k,on:!!document.getElementById(i),f:()=>document.getElementById(i).click()},o||{});
  const press=(k,m,code)=>{m=m||'';document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:code||(/^[a-z]$/i.test(k)?'Key'+k.toUpperCase():/^\d$/.test(k)?'Digit'+k:k),ctrlKey:m.includes('c'),shiftKey:m.includes('s'),altKey:m.includes('a'),bubbles:true,cancelable:true}));};
  const key=(n,k,m,s,o,code)=>Object.assign({n,k:s,f:()=>press(k,m,code)},o||{});
  const cmd=(n,c,a,k,o)=>Object.assign({n,k,f:()=>{try{const r=raby.run(c,a||{});if(r&&r.catch)r.catch(err);}catch(e){err(e);}}},o||{});
  const ask=(n,q,d,c,f,o)=>Object.assign({n,f:async()=>{const v=await rabyAsk(q,d);if(v==null)return;const x=parseFloat(v);if(!isFinite(x))return toast('請打數字');try{raby.run(c,f(x));}catch(e){err(e);}}},o||{});
  const act=(n,f,o,k)=>Object.assign({n,k,f:runM(f)},o||{}),al=(m,n)=>act(n,()=>alignSel(m),N1());
  const sec=(n,t,k)=>({n,k,on:true,f:()=>A.show(t)}),shown=q=>{const e=document.querySelector(q);return!!e&&getComputedStyle(e).display!=='none';};
  const R=()=>S.rep||{};
  const defs={
    檔案:()=>[id('新增…','bNew','Ctrl+Alt+N'),{n:'印刷廠格式（名片、傳單、海報）…',f:()=>rabyPrint.pick()},{n:'摺頁、包裝盒刀模…',f:()=>aiFold.ui()},{n:'立體樣機（瓶子、杯子、紙盒）…',f:()=>aiMock.ui()},id('開啟專案…','bLoad','Ctrl+Alt+O'),id('打開或放進檔案（.ai、.eps、PDF、SVG、圖片）…','bImport','Ctrl+O'),id('圖形庫、範例作品…','bTpl'),'-',id('儲存專案','bSave','Ctrl+S'),{n:'匯出',sub:A.exports()},{n:'印刷檢查、輸出印刷檔…',f:()=>rabyPrint.review()},{n:'特別色版（燙金、刀模線）…',f:()=>aiSpot.ui()},{n:'封裝（圖片、字型、檔案收成一包）…',f:()=>aiPack.ui()},'-',{n:'批次處理很多個檔…',f:()=>aiAction.batchUI()},mi('資料合併')],
    編輯:()=>[id('復原','bUndo','Ctrl+Z'),id('重做','bRedo','Ctrl+Shift+Z'),id('步驟記錄','bHist','F9'),'-',key('剪下','x','c','Ctrl+X',N1()),key('拷貝','c','c','Ctrl+C',N1()),act('貼上',pasteClip,clip.length?{}:{on:false,why:'還沒有拷貝東西'},'Ctrl+V'),key('貼到上層','f','c','Ctrl+F',clip.length?{}:{on:false,why:'還沒有拷貝東西'}),key('貼到下層','b','c','Ctrl+B',clip.length?{}:{on:false,why:'還沒有拷貝東西'}),key('原地貼上','v','cs','Ctrl+Shift+V',clip.length?{}:{on:false,why:'還沒有拷貝東西'}),act('清除',delSel,N1(),'Delete'),'-',{n:'編輯顏色',sub:[mi('重新上色','重新上色…',N1()),key('填色和外框互換','x','s','Shift+X',N1()),mi('印刷顏色檢查','印刷顏色檢查…')]},mi('把選取的物件做成花紋','定義花紋…',N1())],
    物件:()=>{const L=[{n:'變形',sub:[mi('再次變形','再次變形'),'-',ask('旋轉…','轉幾度？（正數＝逆時針）','45','object.rotate',x=>({deg:x}),N1()),ask('縮放…','縮放幾 %？','50','object.scale',x=>({percent:x}),N1()),mi('傾斜','傾斜…',N1()),mi('水平翻轉','水平翻轉',N1()),mi('垂直翻轉','垂直翻轉',N1()),'-',mi('個別變形','個別變形…',N1()),mi('對齊像素格點','對齊像素格點',N1())]},{n:'對稱畫（左右、四邊、放射）',ck:!!S.doc.sym,f:()=>aiSym.open()},
      {n:'排列順序',sub:[id('移到最前','lTop','Ctrl+Shift+]',N1()),id('往前一層','lUp','Ctrl+]',N1()),id('往後一層','lDown','Ctrl+[',N1()),id('移到最後','lBot','Ctrl+Shift+[',N1()),'-',mi('移到目前圖層','移到目前圖層',N1())]},
      {n:'對齊',sub:[al('l','靠左'),al('c','水平置中'),al('r','靠右'),'-',al('t','靠上'),al('m','垂直置中'),al('b','靠下')]},{n:'加入',sub:[{n:'表格…',f:()=>aiKit.tableUI()},{n:'編輯表格資料…',...(aiKit.tableOf()?{}:{on:false,why:'先選一個表格'}),f:()=>aiKit.tableUI(true)},'-',mi('圖表','圖表…'),mi('編輯圖表資料','編輯圖表資料…',N1()),'-',{n:'QR Code、條碼…',f:()=>aiKit.codeUI()},'-',mi('尺寸標註工具','尺寸標註'),mi('幫選取的物件標寬高','標出寬和高',N1())]},'-',
      mi('群組','群組',N2()),mi('解散群組','解散群組',selObjs().some(o=>o.g)?{}:{on:false,why:'選到的東西沒有群組'}),mi('鎖定','鎖定',N1()),mi('全部解鎖'),mi('隱藏','隱藏',N1()),mi('全部顯示'),'-',
      {n:'路徑',sub:[key('連接','j','c','Ctrl+J',NP()),mi('線條轉成形狀','線條轉成形狀',NP()),mi('位移路徑','位移路徑…',NP()),mi('反轉路徑方向','反轉路徑方向',NP()),'-',mi('簡化路徑','簡化…',NP()),mi('平滑工具','平滑工具'),mi('增加錨點','增加錨點',NP()),mi('移除錨點','移除錨點（保留形狀）',NP()),mi('轉角變圓','轉角變圓…',NP()),'-',mi('分割下方物件','分割下方物件',NP()),mi('分割為網格','分割為網格…',NP()),mi('清理','清理…')]},
      {n:'形狀運算',sub:[['形狀：聯集','聯集'],['形狀：減去上層','減去上層'],['形狀：減去下層','減去下層'],['形狀：交集','交集'],['形狀：差集','差集'],0,['形狀：分割','分割'],['形狀運算：修剪','修剪'],['形狀運算：合併','合併同色'],['形狀運算：裁切','裁切']].map(x=>x?mi(x[0],x[1],N2()):'-')},
      mi('轉成路徑','形狀轉成路徑',NP()),mi('展開外觀','展開外觀',N1()),'-',
      {n:'重複',sub:[mi('重複：排一圈','排一圈',N1()),mi('重複：排格子','排格子',N1()),mi('重複：左右鏡像','左右鏡像',N1()),'-',sec('設定個數和間距…','重複排列')]},mi('混合','混合',N2()),
      {n:'封套扭曲',sub:[mi('封套：用最上面的形狀','用最上面的形狀',N2()),mi('網格封套','用網格…',N1()),mi('自由扭曲','自由扭曲…',N1()),mi('操控彎曲','操控彎曲…',N1())]},{n:'透視',sub:[mi('透視格點','顯示透視格點'),mi('貼到透視格點','貼到透視格點…',N1())]},{n:'穿插',sub:[mi('穿插','重疊處換上下…'),mi('拿掉所有穿插','全部拿掉')]},'-',
      {n:'剪裁遮色片',sub:[mi('照片放進形狀','照片放進形狀',N2()),mi('建立剪裁遮色片','製作',N2()),mi('釋放剪裁遮色片','釋放',N1()),'-',mi('不透明度遮色片','不透明度遮色片',N2())]},{n:'複合路徑',sub:[mi('合併成複合路徑','製作',N2()),mi('拆開複合路徑','釋放',N1())]},
      {n:'圖片',sub:[mi('影像描圖','影像描圖',NI()),mi('裁切影像','裁切影像…',NI()),mi('送到 PS 修圖','送到 PS 修圖…',NI())]},{n:'繞圖排文',sub:[mi('繞圖排文','製作',N1()),mi('釋放繞圖排文','釋放',N1())]},
      {n:'符號',sub:[mi('符號庫','符號庫…'),mi('符號噴灑器','符號噴灑器'),mi('更新所有同樣的符號','更新同樣的符號',N1()),mi('中斷符號連結','中斷連結',N1())]},'-',
      {n:'畫板',sub:[mi('新增畫板'),mi('畫板：複製目前畫板','複製目前畫板'),mi('畫板：選取的矩形變成畫板','選取的矩形變成畫板',N1()),'-',mi('畫板：符合圖稿邊界','符合圖稿'),mi('畫板：符合選取的物件','符合選取的物件',N1()),mi('畫板：重新排列所有畫板','重新排列…')]}];
      defs.其他.forEach(f=>f());const left=all().map(x=>x[1]).filter(it=>!used.has(it)&&!A.skip.test(it[0]));if(left.length)L.push({n:'其他',sub:left.map(it=>({n:it[0],k:it[1],f:runM(it[2])}))});return L;},
    文字:()=>[act('文字工具',()=>setTool('text'),{},'T'),mi('尋找字體','尋找字體…'),mi('字符','字符…'),'-',mi('文字轉成外框','建立外框',NT()),{n:'路徑文字',sub:[mi('文字沿路徑','沿著路徑排',N2()),mi('脫離路徑','脫離路徑',NT())]},{n:'區域文字',sub:[mi('文字放進形狀','放進形狀',N1()),mi('文字離開形狀','離開形狀',NT()),'-',mi('文字串接','接到下一個形狀',NT()),mi('拿掉文字串接','拿掉串接',NT())]},mi('直排','直排／橫排',NT()),{n:'項目符號和編號',...NT(),sub:aiKit.listMenu()},'-',mi('尋找與取代','尋找與取代…'),mi('標點整理','標點整理…',NT()),mi('特殊字形','特殊字形（花體、連字）…',NT()),'-',mi('斜體','斜體',NT()),mi('底線','底線',NT()),{n:'字距、行距',sub:[mi('字距加大','字距加大',NT()),mi('字距縮小','字距縮小',NT()),mi('行距加大','行距加大',NT()),mi('行距縮小','行距縮小',NT())]}],
    選取:()=>[mi('全選'),mi('取消選取','取消選取',N1()),mi('反向選取','反轉選取'),'-',{n:'相同',sub:[mi('相同填色和外框','填色和外框',N1()),mi('相同填色','填色',N1()),mi('相同外框','外框',N1()),mi('同類物件','同類物件',N1())]},{n:'魔術棒（點一下選同樣顏色的）',k:'Y',f:()=>setTool('wand')},mi('全域編輯','全域編輯（一樣的一起改）…',N1())],
    效果:()=>[mi('陰影','陰影',Object.assign({ck:selObjs().some(o=>o.sh&&o.sh.on)},N1())),mi('外光暈','外光暈',Object.assign({ck:selObjs().some(o=>o.fx&&o.fx.gl)},N1())),mi('模糊','模糊',Object.assign({ck:selObjs().some(o=>o.fx&&o.fx.blur)},N1())),...[['is','內陰影'],['ig','內光暈'],['fe','羽化邊緣'],['gn','顆粒質感']].map(([k,n])=>mi(n,n,Object.assign({ck:selObjs().some(o=>o.fx&&o.fx[k])},N1()))),mi('清除所有效果','清除所有效果',N1()),'-',mi('點陣化','點陣化（變成圖片）…',N1()),'-',{n:'立體',sub:[mi('立體','擠出…',N1()),mi('拿掉立體','拿掉立體',N1()),mi('展開立體','展開立體',N1())]},{n:'彎曲',...NL(),sub:aiLe.WK.map(([k,n])=>({n,f:()=>aiLe.ui(k)}))},...[['pucker','縮攏／膨脹'],['rough','粗糙'],['zigzag','鋸齒'],['twist','扭轉'],['round','轉角變圓'],['offset','位移'],['copies','重複變形']].map(([k,n])=>({n,...NL(),f:()=>aiLe.ui(k)})),{n:'把上面的效果變成路徑',...(selObjs().some(o=>o.le)?{}:{on:false,why:'選取的物件沒有形狀效果'}),f:()=>{raby.run('effect.expand');}},'-',mi('沿路徑的筆刷','沿路徑的筆刷…',NP())],
    檢視:()=>[{n:'單位',sub:UNITS.map(([v,n])=>({n,ck:unitOf()===v,f:()=>setUnit(v)}))},'-',mi('外框檢視','外框檢視',{ck:$('#content').classList.contains('outline')}),'-',key('放大','=','c','Ctrl++'),key('縮小','-','c','Ctrl+-'),mi('符合視窗'),mi('實際大小','100%'),'-',{n:'縮放時外框一起變粗細',ck:!S.keepStroke,f:()=>{S.keepStroke=!S.keepStroke;try{localStorage.setItem('raby_ai_keepstroke',S.keepStroke?'1':'0');}catch(e){}toast(S.keepStroke?'放大縮小時，外框粗細不變':'放大縮小時，外框跟著一起變粗、變細');}},'-',mi('尺標','尺標'),{n:'參考線',sub:[mi('顯示／隱藏參考線','顯示／隱藏參考線'),mi('鎖定參考線','鎖定參考線',{ck:!!S.doc.gLock}),mi('參考線版面','參考線版面（分欄、留白）…'),'-',mi('選取的形狀變成參考線','選取的形狀變成參考線',N1()),mi('放開形狀參考線','放開形狀參考線',(S.doc.og||[]).length?{}:{on:false,why:'沒有用形狀做的參考線'}),'-',mi('清除所有參考線','清除參考線')]},'-',mi('格線','顯示格線',{ck:$('#oGrid').checked},"Ctrl+'"),mi('貼齊格線','靠齊格線',{ck:$('#oSnap').checked},"Ctrl+Shift+'"),{n:'格線大小…',f:async()=>{const v=await rabyAsk('一格幾像素？（2 到 500）',$('#oGs').value);if(v==null)return;const x=parseFloat(v);if(!(x>=2&&x<=500))return toast('請打 2 到 500');const i=$('#oGs');i.value=x;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));if(!$('#oGrid').checked)$('#oGrid').click();}},'-',{n:'顯示文字說明',ck:C.text.get(),f:()=>{C.text.set(!C.text.get());if(window.rabyTopFit)rabyTopFit();}},'-',id('快捷鍵','bHelp')],
    視窗:()=>[...rabyDock.items(),'-',sec('文字','文字'),sec('填色','填色','F6'),sec('外框','外框','Ctrl+F10'),sec('透明度','透明度','Ctrl+Shift+F10'),sec('外觀','外觀','Shift+F6'),sec('樣式庫','樣式庫','Shift+F5'),sec('色票','文件色票'),sec('對齊','對齊','Shift+F7'),sec('形狀運算','形狀運算','Ctrl+Shift+F9'),'-',act('圖層',()=>A.panel('layers'),{ck:shown('#layersWrap')},'F7'),act('屬性',()=>A.panel('props'),{ck:shown('#props')}),{n:'動作（錄下來重播）',k:'Alt+F9',ck:(document.getElementById('aiAct')||{style:{}}).style.display==='flex',f:()=>aiAction.toggle()},id('步驟記錄','bHist','F9',{ck:!!$('#bHist')&&$('#bHist').classList.contains('on')}),'-',act('藏起左右面板',()=>A.panel('all'),{ck:document.body.classList.contains('noPanels')},'Tab')],
    AI:()=>[{n:'打字叫 AI 畫',k:'/',ck:$('#top').classList.contains('aiOn'),f:A.ai},id('連接 AI…','bAI')]};
  /* 先跑過其他選單，才知道哪些還沒安排位置 */
  defs.其他=['檔案','編輯','文字','選取','效果','檢視'].map(k=>defs[k]);
  return C.bar(['檔案','編輯','物件','文字','選取','效果','檢視','視窗','AI'].map(k=>[k,defs[k]]),{before});
}
(function(){const C=window.rabyCompact;if(!C)return;
  Object.assign(C.icons,{dH:'M4 4v12M16 4v12M8.5 6.5h3v7h-3z',dV:'M4 4h12M4 16h12M6.5 8.5h7v3h-7z',sub:'M10 4.5v7M6.5 8h7M4 15.5h12',layer:'M10 3.5l7 3.8-7 3.8-7-3.8zM3 11l7 3.8 7-3.8',grp:'M4 4h2M4 4v2M16 4h-2M16 4v2M4 16h2M4 16v-2M16 16h-2M16 16v-2M6.5 6.5h5v4h-5zM9 10.5v3h4.5v-5h-2',
    pOr:'<path fill="currentColor" fill-opacity=".45" d="M4 4h8v4h4v8H8v-4H4z"/>',pSub:'<path fill="currentColor" fill-opacity=".45" d="M4 4h8v4H8v4H4z"/><path stroke-dasharray="1.5 2" d="M12 8h4v8H8v-4"/>',pBack:'<path fill="currentColor" fill-opacity=".45" d="M16 16H8v-4h4V8h4z"/><path stroke-dasharray="1.5 2" d="M8 12H4V4h8v4"/>',pAnd:'<path stroke-dasharray="1.5 2" d="M4 4h8v4M8 12H4V4M12 8h4v8H8v-4"/><path fill="currentColor" fill-opacity=".45" d="M8 8h4v4H8z"/>',pXor:'<path fill="currentColor" fill-opacity=".45" d="M4 4h8v4H8v4H4zM16 16H8v-4h4V8h4z"/>',pDiv:'M4 4h8v8H4zM8 8h8v8H8z',pTrim:'<path d="M4 4h8v3M4 4v8h3"/><path fill="currentColor" fill-opacity=".45" d="M8.5 8.5H16V16H8.5z"/>',pMer:'<path fill="currentColor" fill-opacity=".45" d="M3.5 7h13v6h-13z"/><path d="M7 4.5L10 7l3-2.5M7 15.500l3-2.5 3 2.5"/>',pCrop:'M6 2.500v11.500h11.500M2.500 6H14v11.500'});
  const css=document.createElement('style');css.textContent='@media (min-width:821px){#app,body #app{grid-template-columns:50px 1fr 300px!important}body.showTxt #app{grid-template-columns:66px 1fr 300px!important}body.noPanels #app{grid-template-columns:0 1fr 0!important}body.noPanels #tools,body.noPanels #side{visibility:hidden}}#menus{display:none!important}.cHide{display:none!important}#aiCmd,#aiCmdGo{display:none}#top.aiOn #aiCmd,#top.aiOn #aiCmdGo{display:inline-block}#lyrbar{display:none!important}#lbtns{flex-wrap:nowrap;justify-content:flex-end;gap:2px;padding:5px 8px}#lbtns button.icB{flex:none;width:32px;height:30px}#layers .eye svg,#layers .lock svg{display:block;margin:auto}#layers .eye.no{opacity:.18}#layers .lock{opacity:0}#layers .layer:hover .lock,#layers .lhead:hover .lock,#layers .lock.y{opacity:1}#side.noL #layersWrap{display:none}#side.noP #props{display:none}#side.noP #layersWrap{flex:1 1 100%}'
    +'#swatch{position:sticky;bottom:0;z-index:2;display:block!important;flex:none;width:38px;height:38px;margin:8px 0 0;background:var(--panel);box-shadow:0 0 0 7px var(--panel)}#swatch input{position:absolute;width:25px;height:25px;padding:0;border-radius:6px;cursor:pointer}#swatch #oFill{left:0;top:0;z-index:1;border:1.500px solid #fff9}#swatch #oStroke{right:0;bottom:0;border:1.500px solid #fff9}#swatch.sNo #oStroke{opacity:.35}#swatch.fNo #oFill{opacity:.35}'
    +'.optN{color:var(--tx)!important;font-weight:600;min-width:52px}.optG{display:inline-flex;align-items:center;gap:6px}.optG.icons{gap:0}.optG.off{opacity:.35;pointer-events:none}.optG select{height:28px;max-width:150px}#opt label{white-space:nowrap}'
    +'#props .row>label:first-child:not(.chk){width:64px;white-space:nowrap}#props .icons{display:flex;flex-wrap:wrap;gap:0}#props .cmpA{display:none!important}#props.advT .cmpA.aT:not(.cmpZ),#props.advS .cmpA.aS:not(.cmpZ){display:flex!important}#props.advT div.cmpA.aT:not(.row):not(.cmpZ){display:block!important}.cmpAdvB{border:0!important;background:none!important;box-shadow:none!important;color:var(--mut)!important;font-size:12px;padding:4px 0!important;text-align:left}.cmpAdvB:hover{color:var(--tx)!important}#props .icB.on,#opt .icB.on{color:var(--acc)!important;background:#ffffff12!important}#props select{min-width:0}';document.head.append(css);
  const E=(t,c,x)=>{const b=el(t,c,x);if(t==='button')b.type='button';return b;};
  /* 左邊工具 */
  const tl=C.tools({box:$('#tools'),current:()=>S.tool,set:t=>setTool(t),groups:[['select'],['direct','lasso','wand'],['pen','curv'],['text'],['line','lineg'],['rect','ellipse','poly'],['brush'],['pencil','shaper','smooth'],['eraser','scissors','knife'],['rotT','refT'],['sclT','shrT'],['width','liqT'],['builder','lpaint'],['grad'],['pick','dim'],['spray'],['phClone','phHeal','phSpot'],['board'],['hand']]});
  {const d=document.querySelector('#tools button[data-t="dim"]');if(d&&!d.querySelector('span')){const s=E('span','','標註');d.append(s);}}
  {const w=E('span','');w.id='swatch';const l1=$('#oFill').closest('label'),l2=$('#oStroke').closest('label');$('#oFill').title='填色：選到物件時直接改它的顏色（X 跟外框對調）';$('#oStroke').title='外框顏色';w.append($('#oFill'),$('#oStroke'));l1.remove();l2.remove();$('#tools').append(w);}
  const paint=()=>tpLone(selObjs()).filter(o=>o.type!=='image'&&!Lk(o)),each=(f,l)=>{const L=paint();if(!L.length)return false;L.forEach(f);render();if(l){S._lbl=l;commit();}return true;};
  const setC=(w,v,l)=>each(o=>{if(w==='f')o.fill={...o.fill,t:o.fill.t==='none'?'solid':o.fill.t,c:v,...(o.fill.st?{st:o.fill.st.map((q,i)=>i?q:[q[0],v,q[2]])}:{})};else o.stroke={...o.stroke,on:true,c:v};},l);
  $('#oFill').addEventListener('input',()=>setC('f',$('#oFill').value));$('#oFill').addEventListener('change',()=>setC('f',$('#oFill').value,'改填色'));$('#oStroke').addEventListener('input',()=>setC('s',$('#oStroke').value));$('#oStroke').addEventListener('change',()=>setC('s',$('#oStroke').value,'改外框顏色'));
  $('#oSw').addEventListener('change',()=>{const v=Math.max(0,unitRead($('#oSw').value,'pt')||0);S.style.sw=v;each(o=>{o.stroke={...o.stroke,on:v>0,w:v>0?v:o.stroke.w};},'改外框粗細');});
  /* 選項列 */
  const O=$('#opt'),labs=[...O.querySelectorAll('label')],by=t=>labs.find(l=>l.textContent.trim().startsWith(t)),name=E('span','optN','');O.prepend(name);O.querySelectorAll('.sep').forEach(s=>s.classList.add('cHide'));
  const USE=[['外框粗細',t=>/^(select|direct|pen|curv|pencil|shaper|line|lineg|rect|ellipse|poly)$/.test(t)&&!txt()],['多邊形',t=>t==='poly'],['星形',t=>t==='poly'],['格線',()=>false],['貼齊格線',()=>false],['格距',()=>false],['筆刷',t=>t==='brush'],['大小',t=>t==='brush'],['橡皮擦',t=>t==='eraser']].map(([n,f])=>[by(n),f]);
  {const l=by('外框粗細');[...l.childNodes].forEach(n=>{if(n.nodeType===3&&n.textContent.trim())n.textContent='外框 ';});const e=by('橡皮擦');if(e)[...e.childNodes].forEach(n=>{if(n.nodeType===3)n.textContent='大小';});}
  const txt=()=>{const l=tpLone(selObjs());return l.length&&l.every(o=>o.type==='text')?l[0]:null;},allT=(f,l)=>{selObjs().filter(o=>o.type==='text').forEach(f);render();S._lbl=l;commit();buildProps();};
  const op=E('span','optG'),opr=E('input');opr.type='range';opr.min=0;opr.max=100;const opv=E('span','val');op.append(E('span','','不透明'),opr,opv);opr.oninput=()=>{selObjs().forEach(o=>o.opacity=opr.value/100);opv.textContent=opr.value;render();};opr.onchange=()=>{S._lbl='改不透明';commit();buildProps();};op.style.color='var(--mut)';
  const tx=E('span','optG'),ff=E('select'),fs=E('input'),fw=E('select');ff.title='字型';fw.title='粗細';fs.type='text';fs.inputMode='decimal';fs.title='大小';fs.style.width='48px';const fsw=E('span','cmpNum');fsw.append(fs);[['400','一般'],['700','粗體'],['900','特粗']].forEach(([v,n])=>fw.append(new Option(n,v)));
  ff.onchange=()=>allT(o=>o.font=ff.value,'改字型');fw.onchange=()=>allT(o=>o.weight=fw.value,'改粗細');fs.onchange=()=>{const v=unitRead(fs.value,'pt');if(v>0)allT(o=>o.size=clamp(v,2,5000),'改字級');else syncOpt();};fs.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')fs.blur();};
  tx.append(ff,fw,fsw);const ta=[['start','taL','文字靠左'],['middle','taC','文字置中'],['end','taR','文字靠右']].map(([v,i,t])=>{const b=E('button','',t);C.icon(b,i);b.dataset.v=v;b.onclick=()=>allT(o=>o.anchor=v,'改對齊');tx.append(b);return b;});
  const AL=[['l','aL','靠左'],['c','aC','水平置中'],['r','aR','靠右'],['t','aT','靠上'],['m','aM','垂直置中'],['b','aB','靠下']],av=E('span','optG icons');AL.forEach(([m,i,t])=>{const b=E('button','',t);C.icon(b,i);b.onclick=()=>alignSel(m);av.append(b);});
  const zm=E('span','optG');[['100%',()=>{S.zoom=1;render();}],['符合視窗',fit]].forEach(([t,f])=>{const b=E('button','',t);b.onclick=f;zm.append(b);});O.append(tx,op,av,zm);C.num(opr,opv,{unit:'%'});
  function syncOpt(){const t=S.tool,l=selObjs(),b=document.querySelector('#tools button[data-t="'+t+'"] span'),T=txt(),S1=/^(select|direct)$/.test(t);name.textContent=b?b.textContent:'';USE.forEach(([e,f])=>{if(e)e.classList.toggle('cHide',!f(t));});
    tx.classList.toggle('cHide',!(t==='text'||S1&&T));tx.classList.toggle('off',!T);op.classList.toggle('cHide',!(S1&&l.length));av.classList.toggle('cHide',!(t==='select'&&l.length));zm.classList.toggle('cHide',t!=='hand');tl.sync();
    {const o=fontOpts(T&&T.font,FONTS);if(ff.options.length!==o.length||T&&![...ff.options].some(q=>q.value===T.font)){ff.textContent='';o.forEach(([v,n])=>ff.append(new Option(n,v)));}}if(T){ff.value=T.font;fw.value=String(T.weight);if(document.activeElement!==fs)fs.value=unitShow(T.size,'pt');ta.forEach(x=>x.classList.toggle('on',x.dataset.v===T.anchor));}
    if(l.length){const v=Math.round(l[0].opacity*100);if(+opr.value!==v||opv.textContent!==String(v)){opr.value=v;opv.textContent=v;}}
    const p=tpLone(l).find(o=>o.type!=='image'),sw=$('#swatch'),set=(i,v)=>{if(document.activeElement!==i&&/^#[0-9a-f]{6}$/i.test(v||''))i.value=v;};set($('#oFill'),p?p.fill.c:t==='text'?S.style.text||'#111111':S.style.fill);set($('#oStroke'),p?p.stroke.c:S.style.stroke);if(document.activeElement!==$('#oSw'))$('#oSw').value=unitShow(p?(p.stroke.on?p.stroke.w:0):S.style.sw,'pt');sw.classList.toggle('fNo',!!p&&p.fill.t==='none');sw.classList.toggle('sNo',!!p&&!p.stroke.on);}
  const _st=setTool;setTool=function(){const r=_st.apply(this,arguments);syncOpt();return r;};
  /* 上方：選單、復原重做、匯出 */
  const top=$('#top');
  const A={skip:/^(筆刷|橡皮擦|剪刀|形狀組合|形狀畫筆|新增文字|新增圖層|全部畫板匯出|匯出選取的物件|文字轉成外框|轉成外框)/,
    exports:()=>{const f=t=>{const h=MENUS.flatMap(m=>m[1]).find(i=>i&&i[0].startsWith(t));return h?runM(h[2]):()=>{};};return[{n:'圖片（JPG、PNG）…',k:'Ctrl+Alt+E',f:()=>$('#bPng').click()},{n:'SVG',k:'Ctrl+Shift+E',f:()=>$('#bSvg').click()},{n:'PDF…',f:()=>$('#bPdf').click()},{n:'.ai（Illustrator 可以開）…',f:()=>printFileUI('ai')},{n:'.eps（印刷廠、舊軟體）…',f:()=>printFileUI('eps')},'-',{n:'選取的物件（每個一個檔）…',on:selObjs().length>0,why:'先點一個物件',f:f('匯出選取的物件')},'-',{n:'全部畫板 PNG',f:f('全部畫板匯出 PNG')},{n:'全部畫板 SVG',f:f('全部畫板匯出 SVG')},{n:'全部畫板 PDF（多頁）',f:()=>exportPDF('all')}];},
    ai:()=>{const on=top.classList.toggle('aiOn');if(on)$('#aiCmd').focus();if(window.rabyTopFit)rabyTopFit();},
    show:t=>{A.panel('props',true);const P=$('#props'),h=C.open(P,t);if(h)h.scrollIntoView({block:'start'});else toast(selObjs().length?'選到的東西沒有「'+t+'」可以調':'先點一個物件');},
    panel:(k,v)=>{const s=$('#side'),b=document.body;if(k==='all')b.classList.toggle('noPanels',v);else{if(b.classList.contains('noPanels')){b.classList.remove('noPanels');v=true;}s.classList.toggle(k==='layers'?'noL':'noP',v==null?undefined:!v);}dispatchEvent(new Event('resize'));}};
  const ex=E('button','pri','匯出 ▾');ex.id='bExport';ex.dataset.keep='1';ex.title='匯出 PNG、SVG、PDF、.ai、.eps（Ctrl+Alt+Shift+S）';
  const mb=aiMenus(C,$('#bTpl'),A);C.icon($('#bUndo'),'undo');C.icon($('#bRedo'),'redo');const g=E('span','grow');g.style.alignSelf='stretch';mb.buttons[mb.buttons.length-1].after(g);g.after($('#bUndo'),$('#bRedo'));
  const tpl=$('#bTpl');tpl.classList.remove('pri');tpl.childNodes[0].textContent='圖形庫';top.append(tpl,ex);top.querySelectorAll('.sep').forEach(s=>s.remove());
  {const p=C.mkPop();C.opener(ex,p);ex.addEventListener('click',()=>{p.textContent='';A.exports().forEach(it=>{if(it==='-'){p.append(document.createElement('hr'));return;}const b=E('button','',it.n);if(it.k)b.append(E('span','kk',it.k));if(it.on===false){b.disabled=true;b.title=it.why;}b.onclick=()=>it.f();p.append(b);});},true);}
  const box=E('div','');box.id='menuBox';box.hidden=true;document.body.append(box);const MB=['menus','bNew','bImport','bLoad','bSave','bSvg','bPng','bPdf','bFit','bHist','bAI','bHelp'],stow=()=>MB.forEach(i=>{const e=document.getElementById(i);if(e&&e.parentNode!==box)box.append(e);});stow();let tk=0;new MutationObserver(()=>{if(!tk&&MB.some(i=>{const e=document.getElementById(i);return e&&e.parentNode===top;}))tk=setTimeout(()=>{tk=0;stow();},0);}).observe(top,{childList:true});
  /* 快捷鍵：開面板 */
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)&&!/^(range|checkbox|color)$/.test(ae.type))||document.querySelector('dialog[open]'))return;const c=(e.ctrlKey||e.metaKey?'c':'')+(e.shiftKey?'s':'')+(e.altKey?'a':'')+':'+(e.code==='Quote'?"'":/^Key/.test(e.code)?e.code.slice(3).toLowerCase():e.key);
    const M={':Tab':()=>A.panel('all'),':F7':()=>A.panel('layers'),':F6':()=>A.show('填色'),'c:F10':()=>A.show('外框'),'cs:F10':()=>A.show('透明度'),'s:F6':()=>A.show('外觀'),'s:F5':()=>A.show('樣式庫'),'s:F7':()=>A.show('對齊'),'cs:F9':()=>A.show('形狀運算'),"c:'":()=>$('#oGrid').click(),"cs:'":()=>$('#oSnap').click(),'csa:s':()=>ex.click(),':/':()=>{if(!top.classList.contains('aiOn'))A.ai();else $('#aiCmd').focus();}}[c];if(M){e.preventDefault();e.stopImmediatePropagation();M();}},true);
  $('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();top.classList.remove('aiOn');$('#aiCmd').blur();}});
  /* 圖層面板 */
  {const t=document.querySelector('#layersWrap .ptitle span');if(t)t.textContent='圖層';}
  buildLayers();{const lb=$('#lbtns'),bar=$('#lyrbar'),B=t=>[...bar.children].find(b=>b.textContent===t),mp=C.mkPop(),ren=(b,t)=>{if(b){b.childNodes[0].textContent=t;mp.append(b);}};
    const add=B('＋圖層'),subL=B('＋子圖層'),dl=B('刪圖層'),up=B('↑'),dn=B('↓'),out=B('移出'),to=B('移到這層');ren($('#lDup'),'複製物件');ren($('#lUp'),'往前一層');ren($('#lDown'),'往後一層');ren($('#lTop'),'移到最前');ren($('#lBot'),'移到最後');mp.append(E('hr',''));ren(to,'選取的物件移到這個圖層');ren(up,'圖層往上');ren(dn,'圖層往下');ren(out,'子圖層移到外面');ren(dl,'刪除圖層');
    const mask=E('button','','剪裁遮色片');mask.title='剪裁遮色片：用最上面的形狀裁切（Ctrl+7）';mask.onclick=runM(()=>selObjs().some(o=>o.isMask||o.clipBy)?releaseClip():makeClip());C.icon(mask,'mask');C.icon(subL,'sub');C.icon(add,'add');add.title='新增圖層';C.icon($('#lDel'),'trash');const dots=E('button','','更多圖層功能');dots.id='lMore';C.icon(dots,'dots');C.opener(dots,mp,'up');lb.append(dots,mask,subL,add,$('#lDel'));dots.style.marginRight='auto';}
  /* v626：圖示做一次、之後用複製的（以前每一列都重新解析一次 SVG 文字，物件多時每改一下都要等） */
  const IC={},put=(e,k,n)=>{let t=IC[k];if(!t){t=IC[k]=document.createElement('template');t.innerHTML=C.svg(k,n);}e.replaceChildren(t.content.cloneNode(true));};
  const _bl=buildLayers;buildLayers=function(){const r=_bl.apply(this,arguments),B=$('#layers');if(!B)return r;for(const e of B.querySelectorAll('.eye,.lock,.tp')){const k=e.classList;if(k.contains('tp')){if(e.textContent==='字')put(e,'type',16);continue;}if(e.firstElementChild)continue;if(k.contains('eye')){if(e.textContent==='○')k.add('no');put(e,'eye',16);}else{if(e.textContent!=='·')k.add('y');put(e,'lock',14);}}return r;};
  /* 屬性面板 */
  function tidy(P){const l=selObjs(),lab=r=>r&&r.classList&&r.classList.contains('row')&&r.firstElementChild?r.firstElementChild.textContent.trim():'',rows=()=>[...P.children].filter(k=>k.classList.contains('row')),row=t=>rows().find(r=>lab(r)===t),hd=t=>[...P.children].find(k=>k.tagName==='H4'&&k.textContent.startsWith(t)),H=t=>E('h4','',t),find=t=>[...P.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t));
    const until=h=>{const a=[h];for(let n=h.nextSibling;n&&!(n.tagName==='H4'||n.tagName==='DIV'&&n.firstElementChild&&n.firstElementChild.tagName==='H4');n=n.nextSibling)a.push(n);return a;};
    if(!l.length){P.querySelectorAll('.abBtns').forEach(b=>b.classList.add('cmpX'));P.querySelectorAll('.btns button').forEach(b=>{if(/^全部匯出/.test(b.textContent))b.classList.add('cmpX');});[...P.children].forEach(k=>{if(k.textContent.startsWith('沒有選取物件'))k.classList.add('cmpX');});return;}
    P.querySelectorAll('label').forEach(x=>{const t=x.lastChild;if(t&&t.nodeType===3&&t.textContent==='啟用')t.textContent='';});
    const take=(a,b)=>{if(a&&b){[...b.children].slice(1).forEach(x=>a.append(x));b.remove();}};
    const wrap=P.querySelector('.wrapBox');if(wrap){const h=H('繞圖排文');wrap.before(h);wrap.style.borderBottom='0';}
    /* 位置與大小搬到最前面（文字例外：字放最前面） */
    const pos=hd('位置與大小');if(pos){const a=until(pos),t=hd('文字'),F=document.createDocumentFragment();a.forEach(x=>F.append(x));if(t){const e=until(t);let at=e[e.length-1].nextSibling;P.insertBefore(F,at);}else{const f=[...P.children].find(k=>k.tagName==='H4')||null;/* 前面沒有標題的列（圖片的不透明…）等一下會搬走 */P.insertBefore(F,f);}}
    const r1=row('類型'),r2=row('顏色');if(r1&&r2){r1.firstElementChild.after(...[...r2.children].slice(1));r1.firstElementChild.textContent='顏色';r2.remove();}else if(r1)r1.firstElementChild.textContent='顏色';
    const s1=row('外框'),s2=row('粗細');if(s1&&s2){const n=s2.querySelector('input[type=number]');if(n){n.title='粗細';s1.append(n);}s1.firstElementChild.textContent='線條';s2.firstElementChild.textContent='虛線';
      const more=[row('線條顏色'),s2,P.querySelector('.dashBox'),...rows().filter(r=>/^(漸層到|端點|箭頭)$/.test(lab(r))),rows().find(r=>lab(r)==='對齊'&&/線在/.test(r.textContent))].filter(Boolean);more.forEach(m=>m.classList.add('cmpA','aS'));const os=find('線條轉成形狀');if(os)(os.closest('.row')||os).classList.add('cmpX');adv(P,s1,'advS','更多外框設定','收起外框設定');}
    /* 不透明＋混合模式＝透明度；陰影、模糊、光暈＝效果 */
    const oRow=row('不透明'),bRow=row('混合模式');if(oRow){const h=H('透明度'),h2=H('效果'),fxs=rows().filter(r=>/^(陰影|陰影模糊|陰影位移|陰影濃度|模糊|外光暈|光暈大小|內陰影|內影.+|內光暈|內光.+|羽化|顆粒|顆粒大小)$/.test(lab(r))),rg=oRow.querySelector('input[type=range]'),v=oRow.querySelector('.val');
      const ap=hd('外觀')||hd('文件色票'),stroke=hd('外框'),after=stroke?until(stroke):null,at=after?after[after.length-1].nextSibling:(()=>{const p=hd('位置與大小');if(!p)return null;const a=until(p);return a[a.length-1].nextSibling;})();
      const F=document.createDocumentFragment();F.append(h,oRow);if(bRow){const s=bRow.querySelector('select');s.title='混合模式';oRow.append(s);bRow.remove();}F.append(h2,...fxs);P.insertBefore(F,at);if(rg)C.num(rg,v,{unit:'%'});}
    /* 對齊：圖示；翻轉搬到位置與大小 */
    const ar=hd('排列');if(ar){ar.textContent='對齊';const ic={靠左:'aL',水平置中:'aC',靠右:'aR',靠上:'aT',垂直置中:'aM',靠下:'aB',水平平均:'dH',垂直平均:'dV',水平翻轉:'fH',垂直翻轉:'fV'};until(ar).forEach(k=>{if(!k.querySelectorAll)return;k.querySelectorAll('button').forEach(b=>{const n=ic[b.textContent.trim()];if(n)C.icon(b,n);});const g=k.querySelector('.btns');if(g&&g.querySelector('.icB'))g.className='icons';if(lab(k)==='整組對齊畫板')k.firstElementChild.textContent='對齊畫板';if(/^提示/.test(k.textContent))k.classList.add('hint');});
      const sp=rows().find(r=>lab(r)==='間距'&&/間距一樣/.test(r.textContent));if(sp){const c=until(ar);c[c.length-1].after(sp);sp.querySelectorAll('button').forEach(b=>C.icon(b,b.textContent.startsWith('水平')?'dH':'dV'));}
      const dup=rows().find(r=>lab(r)==='形狀運算');if(dup)dup.classList.add('cmpX');
      const ob=row('物件');if(ob){const fl=[...ob.querySelectorAll('button')].filter(b=>/翻轉/.test(b.title));const p=hd('位置與大小');if(p&&fl.length){const w=E('div','icons');w.append(...fl);let rr=row('旋轉');if(!rr){rr=uiRow('翻轉');const a=until(p);a[a.length-1].after(rr);}rr.append(w);}
        ob.remove();const q=E('div','btns'),bs=[...ob.querySelectorAll('button')];bs.forEach(b=>q.append(b));const go=(t,k,tip)=>{const b0=find(k);if(b0)q.append(uiBtn(t,()=>b0.click(),tip));},one=l.length===1?l[0].type:'';if(one==='image'){go('送到 PS 修圖','送到 PS 修圖');go('裁切影像','裁切影像');{const b=uiBtn('影像描圖',()=>{const t=find('描成向量');if(t)t.click();b.textContent='描圖中…';},'把圖片變成可以編輯的向量（顏色數自動判斷，描完還可以改）');q.append(b);}}if(l.every(o=>o.type==='text'))go('建立外框','轉成外框','Ctrl+Shift+O');if(aiPhotoPair(l))q.append(uiBtn('照片放進形狀',()=>aiIntoShape(),'照片自動放大到填滿，只露出形狀裡面'));if(l.length>1&&!l.some(o=>o.isMask||o.clipBy))q.append(uiBtn('剪裁遮色片',makeClip,'Ctrl+7：用最上面的形狀裁切'));else if(l.some(o=>o.isMask||o.clipBy))q.append(uiBtn('釋放遮色片',releaseClip,'Ctrl+Alt+7'));if(one&&one!=='image')q.append(uiBtn('重新上色',()=>recolorUI(),'換掉用到的顏色'));
        if(q.children.length){const c=until(ar),F=document.createDocumentFragment();F.append(H('快速動作'),q);P.insertBefore(F,c[c.length-1].nextSibling);}}}
    /* 剛描好圖：設定放最上面 */{const h=hd('描圖設定');if(h)P.prepend(...until(h));}
    /* 形狀運算：圖示 */
    const pf=hd('形狀運算');if(pf){const M={聯集:'pOr',減去上層:'pSub',減去下層:'pBack',交集:'pAnd',差集:'pXor',分割:'pDiv',修剪:'pTrim',合併:'pMer',裁切:'pCrop'};until(pf).forEach(k=>{if(k===pf||!k.querySelectorAll)return;k.querySelectorAll('button').forEach(b=>{const n=M[b.textContent.trim()];if(n)C.icon(b,n);});if(k.classList.contains('btns')){k.classList.remove('btns');k.classList.add('icons');}});const a=hd('對齊');if(a)a.before(...until(pf));}
    const same=rows().find(r=>lab(r)==='選取'&&/相同填色/.test(r.textContent));if(same)same.classList.add('cmpX');
    {const ts=[...P.querySelectorAll('h4')].find(k=>k.textContent==='文字樣式');if(ts)ts.textContent='字元和段落樣式';}
    /* 文字：常用的放外面，其他進階 */
    const t=hd('文字');if(t&&l.length===1&&l[0].type==='text'){const a=until(t);let last=a[a.length-1];a.forEach(k=>{if(k===t)return;const s=(k.classList.contains('row')?k.textContent:'').trim();if(/^(載入這台|段落文字框|框寬|排列|路徑起點|脫離路徑)/.test(s)||/paraBox|ishBox|otBox/.test(k.className)||(k.classList.contains('vtRow')))k.classList.add('cmpA','aT');if(/^轉成外框/.test(s))k.classList.add('cmpX');});
      const al=a.find(k=>lab(k)==='對齊');if(al){const s=al.querySelector('select'),w=E('div','icons');[['start','taL','文字靠左'],['middle','taC','文字置中'],['end','taR','文字靠右']].forEach(([v,i,n])=>{const b=E('button','',n);C.icon(b,i);if(l[0].anchor===v)b.classList.add('on');b.onclick=()=>{s.value=v;s.dispatchEvent(new Event('change'));};w.append(b);});s.style.display='none';al.append(w);const it=a.find(k=>/^斜體/.test(k.textContent.trim()));if(it){[...it.children].slice(1).forEach((x,i)=>{x.title=i?'底線':'斜體';x.lastChild.textContent=i?'U':'I';x.style.cssText+=i?';text-decoration:underline':';font-style:italic';al.append(x);});it.remove();if(last===it)last=al;}}
      a.forEach(k=>{if(/^(字距|行距)$/.test(lab(k))){const r=k.querySelector('input[type=range]');if(r)C.num(r,k.querySelector('.val'));}});const ls=a.find(k=>lab(k)==='字距'),lh=a.find(k=>lab(k)==='行距');if(ls&&lh){ls.append(E('span','',' 行距'),lh.children[1]);lh.remove();if(al&&al.isConnected){if(last===lh||last===ls)last=a.filter(k=>k.isConnected&&k!==ls).pop();al.after(ls);if(last===al)last=ls;}else if(last===lh)last=ls;}
      adv(P,last.isConnected?last:a.filter(k=>k.isConnected).pop(),'advT','進階（段落、直排、放進形狀、字型）','收起進階');}
  }
  function adv(P,after,cls,a,b){const x=E('button','cmpAdvB'),t=()=>x.textContent=P.classList.contains(cls)?'▾ '+b:'▸ '+a;x.onclick=()=>{P.classList.toggle(cls);t();};t();after.after(x);}
  const _bp=buildProps;let n=0;buildProps=function(){n++;let r;try{r=_bp.apply(this,arguments);}finally{n--;}if(n)return r;const P=$('#props');P.classList.add('cmpSecs');tidy(P);const l=selObjs(),ty=l.length>1?'multi':l.length?l[0].type:'doc';
    C.sections(P,{key:'raby_ai_secs',moreName:'更多（花紋、重複、混合、遮色片）',kind:()=>ty,main:k=>k==='doc'?['畫板','文件色票']:k==='text'?['文字','填色','形狀效果','快速動作']:k==='multi'?['描圖設定','位置與大小','填色','形狀效果','形狀運算','對齊','快速動作']:k==='image'?['位置與大小','透明度','快速動作']:['描圖設定','位置與大小','填色','外框','透明度','形狀效果'],hide:s=>/^(用 PS 修|裁切影像)/.test(s),more:['花紋填色','重複排列','混合','剪裁遮色片','不透明度遮色片','繞圖排文']});syncOpt();return r;};
  C.hint($('#sHint'));$('#layers').__sig='';buildLayers();buildProps();syncOpt();if(window.rabyTopFit)rabyTopFit();window.aiCompact=A;
})();

/* v448 面板浮動、拉大小、存工作區（shared/dock.js） */
if(window.rabyDock)rabyDock.init({tool:'ai',flex:1,col:2,panels:[['props','#props','屬性',{h:520}],['layers','#layersWrap','物件',{own:'#layersWrap .ptitle',h:460}]],split:['#props','#layersWrap'],cls:[['body','noPanels'],['#side','noL'],['#side','noP']],toast,reg});

/* ===== v482 打開 .ai、PDF（shared/vecin.js） ===== */
reg('file.open','打開 .ai、.eps、PDF、SVG，變成可以改的形狀','url 或 file, pages（"1-3" 或 "all"）, text（edit 可以改字／shape 保持原樣）, into（new 新畫板／here 放進目前畫板）',async a=>{let f=a.file;if(!f){if(!a.url)throw new Error('要給 url 或 file');const r=await fetch(a.url);if(!r.ok)throw new Error('下載不到這個檔案');const b=await r.blob();f=new File([b],decodeURIComponent(String(a.name||a.url).split('/').pop().split('?')[0])||'檔案.pdf',{type:b.type});}
  if(/\.svg$/i.test(f.name)){const n=S.objs.length;importSVG(await f.text(),a.into==='here');return{nocommit:true,result:{objects:S.objs.length-n}};}
  return{nocommit:true,result:await rabyVecIn.openPdf(f,{pages:a.pages,text:a.text,into:a.into,quiet:true})};});

/* ===== v483 文字轉外框用字型原本的曲線（shared/fonts.js） =====
   fontsFor(文字物件,要不要問使用者)：先把字型讀進來；讀不到就照舊用描的。outlineText 是同步的（彎曲、封套、立體…十幾個地方在用），
   所以選到文字時先在背景讀好（只有使用者允許過才讀）。沿路徑、直排、放進形狀的文字都用畫面上那個元素的字的位置。 */
const fontItems=l=>l.flatMap(o=>aiRich.fonts(o));
async function fontsFor(l,ask){if(!l.length||!window.rabyFonts)return false;try{return await rabyFonts.ready(fontItems(l),{ask});}catch(e){return false;}}
{const _ot=outlineText;outlineText=function(o){const n=exact(o);return n||_ot.apply(this,arguments);};
  function exact(o){if(!o||o.type!=='text'||!window.rabyFonts||!rabyFonts.on||!S.objs.includes(o))return null;let e=els.get(o.id);if(!e){render();e=els.get(o.id);}if(!e||!V(o))return null;const G=rabyFonts.glyphs(e);if(!G||!G.length)return null;
    const t=e.transform.baseVal.consolidate(),m=t?t.matrix:null,subs=[],rc=[];for(const q of G){const p=parseD(q.segs.map(q=>q[0]+q.slice(1).join(' ')).join('')).filter(s=>s.nodes.length>1),c=aiRich.colorOf(q.el);p.forEach(x=>{subs.push(x);rc.push(c);});}if(!subs.length)return null;
    const n={...clone(o),type:'path',subs,rule:'nonzero',name:'外框 '+String(o.text).replace(/\n/g,' ').slice(0,12)};['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','vt','bw','ish','isi','ithr','_thr','_ovf','pi','pl','pr','ps','jus','li','_li','tp','po','ts'].forEach(k=>delete n[k]);n.rot=0;if(m)mapSubs(n,n,(x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f]);
    if(o.stroke.on&&o.fill.t!=='none')n.stroke={...o.stroke,al:'out',w:o.stroke.w/2};/* 文字的線畫在字後面，只看得到外面一半 */
    S.objs[S.objs.indexOf(o)]=n;S.sel=[n.id];Object.defineProperty(n,'_ex',{value:true,configurable:true,enumerable:false});aiRich.tag(n,rc);return n;}
  let pt=0;const _c=commit;commit=function(){const r=_c.apply(this,arguments);clearTimeout(pt);pt=setTimeout(async()=>{const l=selObjs().filter(o=>o.type==='text');if(l.length&&window.rabyFonts&&await rabyFonts.state()==='granted')fontsFor(l,false);},400);return r;};}

/* ===== v503 即時圓角的控制點（像向量軟體的「即時轉角」）=====
   直接選取工具點了路徑：每個尖角裡面有一個小圓圈，往裡面拖＝變圓；選了某幾個錨點就只改那幾個，沒選就全部一起。Alt 點圓圈＝換樣式（圓／內凹／斜切），點兩下＝打半徑。
   矩形（選取、直接選取工具）也有，改的是矩形的圓角。資料在錨點的 r、rt（lcSub 換算），隨時可以再拖回來。 */
(function(){
  const u=()=>1/S.zoom,G=16;let dr=null;
  const selN=o=>{const Q=window.aiAnchors&&aiAnchors.NS.get(o.id),L=Q?[...Q].map(k=>k.split(',').map(Number)):null;if(L&&L.length>1)return L;if(S.node&&S.edit===o.id){const s=o.subs[S.node.si];if(s&&lcCorner(s.nodes,S.node.ni,s.closed))return[[S.node.si,S.node.ni]];}return null;};
  function spots(){const o=S.tool==='direct'&&byId(S.edit)||(S.tool==='select'||S.tool==='direct')&&S.sel.length===1&&byId(S.sel[0]);if(!o||!V(o)||Lk(o))return[];const U=u();
    if(o.type==='rect'){if(Math.min(o.w,o.h)<70*U)return[];const b=boxOf(o),a=rad(o.rot),r=clamp(o.r||0,0,Math.min(o.w,o.h)/2),k=G*U+r*.9;return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y],i)=>{const p=rotP(b.cx+x*(o.w/2-k),b.cy+y*(o.h/2-k),b.cx,b.cy,a),c=rotP(b.cx+x*o.w/2,b.cy+y*o.h/2,b.cx,b.cy,a),q=rotP(b.cx+x*(o.w/2-10),b.cy+y*(o.h/2-10),b.cx,b.cy,a),l=Math.hypot(q[0]-c[0],q[1]-c[1]);return{o,rect:1,i,x:p[0],y:p[1],c,d:[(q[0]-c[0])/l,(q[1]-c[1])/l]};});}
    if(o.type!=='path'||S.tool!=='direct')return[];const only=selN(o),out=[];o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{if(only&&!only.some(q=>q[0]===si&&q[1]===ni))return;const c=lcCorner(s.nodes,ni,s.closed);if(!c||c.max*2<34*U)return;let d=[c.a[0]+c.b[0],c.a[1]+c.b[1]];const l=Math.hypot(...d);if(l<1e-6)return;d=[d[0]/l,d[1]/l];const m=c.max*Math.tan(c.th/2),r=Math.min(n.r||0,m),k=G*U+r/Math.sin(c.th/2);out.push({o,si,ni,x:n.x+d[0]*k,y:n.y+d[1]*k,c:[n.x,n.y],d,sin:Math.sin(c.th/2),m});}));return out.length>60?[]:out;}
  const _do=drawOverlay;drawOverlay=function(){const r=_do.apply(this,arguments);try{if(!S.pen&&(!drag||dr)){const U=u();spots().forEach((q,i)=>{overlay.append(sv('circle',{cx:q.x,cy:q.y,r:4.2*U,fill:'#fff',stroke:'#4da3ff','stroke-width':1.6*U,'data-lc':i,style:'cursor:pointer'}),sv('circle',{cx:q.x,cy:q.y,r:1.5*U,fill:'#4da3ff','pointer-events':'none'}));});}}catch(e){}return r;};
  const corners2=(o,q)=>{if(q.rect)return null;const only=selN(o);const L=[];o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{if((!only||only.some(z=>z[0]===si&&z[1]===ni))&&lcCorner(s.nodes,ni,s.closed))L.push(n);}));return L;};
  const setR=(o,q,r)=>{if(q.rect){o.r=clamp(r,0,Math.min(o.w,o.h)/2);return;}for(const n of corners2(o,q)){if(r>.05)n.r=r;else{delete n.r;delete n.rt;}}};
  let last=0,li=-1;
  svg.addEventListener('pointerdown',e=>{const t=e.target;if(!t.dataset||t.dataset.lc==null||e.button)return;e.preventDefault();e.stopImmediatePropagation();const q=spots()[+t.dataset.lc];if(!q)return;const o=q.o,now=performance.now();
    if(e.altKey&&!q.rect){const n0=o.subs[q.si].nodes[q.ni],nx={undefined:'i',i:'c',c:undefined}[n0.rt];for(const n of corners2(o,q)){if(!(n.r>0))n.r=Math.min(q.m,Math.max(8,q.m*.4));if(nx)n.rt=nx;else delete n.rt;}S._lbl='轉角樣式';commit();toast('轉角：'+({i:'往內凹',c:'斜切'}[nx]||'圓角'));return;}
    if(now-last<400&&li===+t.dataset.lc){last=0;rabyAsk('圓角半徑（像素）',String(Math.round((q.rect?o.r||0:o.subs[q.si].nodes[q.ni].r||0)*10)/10)).then(v=>{if(v==null||!(+v>=0))return;setR(o,q,+v);S._lbl='改圓角';commit();});return;}last=now;li=+t.dataset.lc;
    dr={q,o,x0:toDoc(e),moved:false};svg.setPointerCapture(e.pointerId);},true);
  svg.addEventListener('pointermove',e=>{if(!dr)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);if(!dr.moved&&Math.hypot(p.x-dr.x0.x,p.y-dr.x0.y)*S.zoom<2)return;dr.moved=true;const q=dr.q,k=(p.x-q.c[0])*q.d[0]+(p.y-q.c[1])*q.d[1]-G*u()*(q.rect?Math.SQRT2:1);const r=q.rect?k/.9/Math.SQRT2:k*q.sin;setR(dr.o,q,Math.max(0,q.rect?r:Math.min(q.m,r)));render([dr.o]);const v=q.rect?dr.o.r:(dr.o.subs[q.si].nodes[q.ni].r||0);$('#sHint')&&($('#sHint').textContent='圓角 '+Math.round(v*10)/10);},true);
  const up=e=>{if(!dr)return;e.stopImmediatePropagation();const m=dr.moved;dr=null;if(m){S._lbl='改圓角';commit();}else render([]);};svg.addEventListener('pointerup',up,true);svg.addEventListener('pointercancel',up,true);
  reg('path.expandCorners','把即時圓角變成一般錨點（之後不能再改半徑）','objects',a=>{const l=(a&&a.objects?a.objects.map(byId):selObjs()).filter(o=>o&&hasLC(o));if(!l.length)throw new Error('選取的形狀沒有即時圓角');for(const o of l){const b=bakeLC(o);o.subs=b.subs;}S.node=null;S._lbl='圓角變成一般錨點';commit();return l.length;});
  reg('path.cornerStyle','即時圓角的樣式','style（round 圓／inverted 往內凹／chamfer 斜切）, radius, objects',a=>{const l=(a.objects?a.objects.map(byId):selObjs()).filter(o=>o&&o.type==='path');let k=0;for(const o of l)o.subs.forEach(s=>s.nodes.forEach((n,i)=>{if(!lcCorner(s.nodes,i,s.closed))return;if(a.radius!=null)n.r=+a.radius;if(!(n.r>0))return;const t={inverted:'i',chamfer:'c'}[a.style];if(t)n.rt=t;else delete n.rt;k++;}));if(!k)throw new Error('沒有有圓角的轉角（先給 radius）');S._lbl='轉角樣式';commit();return k;});
  window.aiLiveCorner={spots,lcSub,bakeLC};
})();

/* ===== v522 一段文字裡單獨改幾個字的樣式（做法跟修圖的 psRich 一樣） =====
   o.rich={t 設定當下的字, b 當下整段的樣式, r:[{n 幾個字, c 顏色, s 字級倍數, f 字型, w 粗細, i 斜體, k 字距}]}，沒寫的就是跟整段一樣。每次換新物件，不要直接改。
   改字：sync() 比對前後，留下來的字保持自己的樣式；整段改顏色、字型…時，幾個字自己的同一種設定會拿掉（字級是倍數，會一起放大縮小）。
   換行、行高在 tLinesP／tSpanList／aiInShape／vLayout，量寬一律用 width(o,起,迄)；畫面和匯出都是 tspan 裡再包 tspan（fill()、str()）。
   新的「一段一種樣式」設定要能套在幾個字上：加進 KEYS、styl()、view1()、apply()。
   選到的字 R：畫面上打字時或右邊文字框裡選起來的；這時面板、選項列、工具列的顏色一動，swap() 先把整段換成選到的字的樣子，settle() 再把差別只套到那幾個字。
   換行的、直排的、樣式不同的文字，打字時的游標和反白自己畫（透明輸入框的排法跟畫面不一樣）。 */
var aiRich=(function(){
  const KEYS=['fill','size','font','weight','italic','ls'];let R=null,SW=null;
  const base=o=>({c:(o.fill&&o.fill.t||'')+'|'+(o.fill&&o.fill.c||''),f:o.font,w:String(o.weight||400),i:!!o.italic,k:o.ls||0});
  function put(o,r){const T=String(o.text||''),m=[];for(const q of r){if(!(q.n>0))continue;const l=m[m.length-1],{n,...a}=q;if(l){const{n:_,...b}=l;if(JSON.stringify(a,Object.keys(a).sort())===JSON.stringify(b,Object.keys(b).sort())){l.n+=n;continue;}}m.push({...q});}
    if(!m.some(q=>Object.keys(q).length>1))delete o.rich;else o.rich={t:T,b:base(o),r:m};}
  function runsOf(o){sync(o);return o.rich?o.rich.r:[{n:String(o.text||'').length}];}
  function at0(r,i){let p=0;for(const q of r){p+=q.n;if(i<p)return q;}return r[r.length-1]||{n:0};}
  function sync(o){const h=o.rich;if(!h||SW&&SW.o===o)return;const b=base(o),d=h.b||b,T=String(o.text||'');if(h.t===T&&JSON.stringify(b)===JSON.stringify(d))return;
    let r=h.r.map(q=>{const z={...q};for(const k of['c','f','w','i','k'])if(b[k]!==d[k])delete z[k];return z;});
    if(h.t!==T){const A=h.t,B=T;let i=0,j=0;const m=Math.min(A.length,B.length);while(i<m&&A[i]===B[i])i++;while(j<m-i&&A[A.length-1-j]===B[B.length-1-j])j++;
      const x=A.slice(i,A.length-j),y=B.slice(i,B.length-j),st=[];for(const q of r)for(let k=0;k<q.n;k++)st.push(q);const out=st.slice(0,i),def=st[x?i:Math.max(0,i-1)]||{n:0};
      if(x&&y&&x.length*y.length<4e5){/* 一次換好幾個地方：逐字比對，留下來的字保持原樣 */const w=y.length+1,D=new Uint16Array((x.length+1)*w);for(let a=x.length-1;a>=0;a--)for(let c=y.length-1;c>=0;c--)D[a*w+c]=x[a]===y[c]?D[(a+1)*w+c+1]+1:Math.max(D[(a+1)*w+c],D[a*w+c+1]);
        let a=0;for(let c=0;c<y.length;c++){let del=false;while(a<x.length&&x[a]!==y[c]&&D[(a+1)*w+c]>=D[a*w+c+1]){a++;del=true;}if(a<x.length&&x[a]===y[c]&&D[a*w+c]===D[(a+1)*w+c+1]+1){out.push(st[i+a]);a++;}else out.push(del&&st[i+a-1]||out[out.length-1]||def);}}
      else for(let c=0;c<y.length;c++)out.push(def);
      out.push(...st.slice(A.length-j));r=out.map(q=>({...q,n:1}));}
    put(o,r);}
  const styl=(o,q)=>{const size=o.size*(q.s||1);return{color:q.c||null,size,font:q.f||o.font,weight:String(q.w||o.weight||400),italic:q.i==null?!!o.italic:q.i,lsk:q.k==null?o.ls||0:q.k,ls:(q.k==null?o.ls||0:q.k)/1000*size};};
  const style=(o,i)=>styl(o,at0(runsOf(o),i)),css=st=>`${st.italic?'italic ':''}${st.weight} ${st.size}px ${st.font||'sans-serif'}`;
  function segs(o,a,b){const out=[];let p=0;for(const q of runsOf(o)){const e=p+q.n,x=Math.max(p,a),y=Math.min(e,b);if(y>x)out.push([x,y,q]);p=e;}return out;}
  function width(o,a,b){let w=0;const T=String(o.text||'');for(const[x,y,q]of segs(o,a,b)){const st=styl(o,q),s=T.slice(x,y);tMeasure.font=css(st);w+=(o.ot&&window.aiOt?aiOt.width({...o,size:st.size,font:st.font,weight:st.weight,italic:st.italic},s):tMeasure.measureText(s).width)+st.ls*s.length;}
    tMeasure.font=`${o.italic?'italic ':''}${o.weight||400} ${o.size}px ${o.font||'sans-serif'}`;return w;}
  function maxZ(o,a,b){let z=0;for(const q of segs(o,a,b))z=Math.max(z,o.size*(q[2].s||1));return z||style(o,Math.max(0,Math.min(a,String(o.text||'').length-1))).size;}
  /* ---- 畫出來 ---- */
  function attrs(o,q,nc){const st=styl(o,q),a={};if(q.c&&!nc)a.fill=q.c;if(q.s)a['font-size']=Math.round(st.size*100)/100;if(q.f)a['font-family']=q.f;if(q.w)a['font-weight']=q.w;if(q.i!=null)a['font-style']=q.i?'italic':'normal';if((q.s||q.k!=null)&&(o.ls||q.k)&&!o.vt)a['letter-spacing']=Math.round(st.ls*100)/100;return a;}
  function parts(o,q,nc){if(!o.rich||q.at==null||!q.s)return null;const T=String(o.text),P=segs(o,q.at,q.at+q.s.length).map(([x,y,r])=>[T.slice(x,y),attrs(o,r,nc)]);return P.length&&P.some(p=>Object.keys(p[1]).length)?P:null;}
  function fill(t,o,q){const P=parts(o,q,aiLe.on(o));if(!P){t.textContent=q.s||' ';return;}for(const[s,a]of P){const c=sv('tspan',a);c.textContent=s;t.append(c);}}
  function str(o,q,nc){const P=parts(o,q,nc);return'>'+(P?P.map(([s,a])=>`<tspan ${Object.entries(a).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')}>${esc(s)}</tspan>`).join(''):esc(q.s||' '));}
  const key=o=>o.rich?(sync(o),o.rich?JSON.stringify(o.rich.r)+[o.font,o.weight,o.italic,o.ls,aiLe.on(o)].join():''):'';
  /* ---- 別的功能要用的 ---- */
  const rebase=o=>{if(o.rich)o.rich={...o.rich,b:base(o)};};
  function colors(o){sync(o);return o.rich?o.rich.r.map((q,i)=>q.c?[q.c,v=>{o.rich={...o.rich,r:o.rich.r.map((z,j)=>j===i?{...z,c:v}:z)};}]:null).filter(Boolean):[];}
  const fonts=o=>{const T=String(o.text||'');return o.rich?segs(o,0,T.length).map(([x,y,q])=>{const s=styl(o,q);return{font:s.font,weight:s.weight,italic:s.italic,text:T.slice(x,y)};}):[{font:o.font,weight:o.weight,italic:!!o.italic,text:T}];};
  const colorOf=e=>e.tagName==='tspan'&&e.getAttribute('fill')||'';
  const tag=(n,rc)=>{if(rc.some(c=>c!==rc[0])||rc[0])Object.defineProperty(n,'_rc',{value:rc,configurable:true,enumerable:false});delete n.rich;};
  /* 轉外框後，好幾種顏色＝一色一個物件，包成一組 */
  function split(n){const rc=n._rc;if(!rc||rc.length!==n.subs.length)return[n];delete n._rc;const C=[...new Set(rc)],g=n.g||(C.length>1?uid++:0),i=S.objs.indexOf(n),paint=(p,c)=>{if(c)p.fill={...p.fill,t:'solid',c,st:undefined,gl:undefined};},out=C.map((c,k)=>{const p=k?{...clone(n),id:uid++}:n;p._s=n.subs.filter((_,j)=>rc[j]===c);if(g)p.g=g;return p;});
    out.forEach((p,k)=>{p.subs=p._s;delete p._s;paint(p,C[k]);});if(i>=0)S.objs.splice(i,1,...out);S.sel=[...S.sel.filter(x=>x!==n.id),...out.map(p=>p.id)];return out;}
  /* 讀不到字型檔時：一小段一小段照自己的樣式描 */
  const _ot=outlineText;outlineText=function(o){if(!o||o.type!=='text'||!o.rich)return _ot.apply(this,arguments);sync(o);if(!o.rich||!S.objs.includes(o))return _ot.apply(this,arguments);
    if(window.rabyFonts&&rabyFonts.on){const n=_ot.apply(this,arguments);if(n._ex)return n;S.objs[S.objs.indexOf(n)]=o;}
    render();const e=els.get(o.id),subs=[],rc=[],L=tSpanList(o),objs=S.objs,sel=S.sel,bo=tboxes.get(o.id),todo=[];let d=0;/* 位置先全部問好，描的時候畫面會重畫 */
    for(const q of L){const T=q.s||' ',P=q.lead?[[0,q.s.length,q.a.fill?{c:q.a.fill}:{}]]:segs(o,q.at||0,(q.at||0)+q.s.length),one=q.a.textLength!=null||q.a.rotate;
      for(const[x,y,r]of P){const st=styl(o,r),s=(q.lead?q.s:o.text).slice(x,y);for(const[k,u]of one?[...s].reduce((a,c)=>(a.push([a.n||0,c]),a.n=(a.n||0)+c.length,a),[]):[[0,s]]){if(!u.trim())continue;const c=d+x-(q.lead?0:q.at)+k,p=e.getStartPositionOfChar(c),t={...clone(o),id:uid++,text:u,x:p.x,y:p.y,size:st.size,font:st.font,weight:st.weight,italic:st.italic,ls:st.lsk,anchor:'start',rot:0};['rich','vt','bw','bh','tcy','ish','isi','ithr','pi','pl','pr','ps','pb','jus','le','li','_li'].forEach(k=>delete t[k]);
          todo.push([t,p.x,p.y,+q.a.rotate||0,r.c||'']);}}
      d+=T.length;}
    for(const[t,px,py,ro,c]of todo){S.objs=[...objs,t];try{const n=_ot(t);if(ro)mapSubs(n,n,(a,b)=>rotP(a,b,px,py,rad(ro)));n.subs.forEach(z=>{subs.push(z);rc.push(c);});}catch(_){}finally{S.objs=objs;S.sel=sel;}}
    if(!subs.length)throw new Error('這段文字沒有可以轉的筆畫');const n={...clone(o),type:'path',subs,name:'外框 '+String(o.text).replace(/\n/g,' ').slice(0,12)};['x','y','size','font','weight','anchor','text','ls','lh','italic','ul','rot','vt','bw','bh','tcy','ish','isi','ithr','_thr','_ovf','pi','pl','pr','ps','pb','jus','tab','li','_li','ts'].forEach(k=>delete n[k]);n.rot=0;if(o.rot&&bo)mapSubs(n,n,(a,b)=>rotP(a,b,bo.x+bo.width/2,bo.y+bo.height/2,rad(o.rot)));
    tag(n,rc);S.objs[S.objs.indexOf(o)]=n;S.sel=[n.id];return n;};
  /* ---- 只改幾個字 ---- */
  function apply(o,a,b,ch){const n=String(o.text||'').length;a=clamp(a,0,n);b=clamp(b,0,n);if(b<=a)return;const r=runsOf(o);
    if(a===0&&b===n){/* 整段都選了＝改整段 */const M={color:'c',size:'s',font:'f',weight:'w',italic:'i',ls:'k'},h=r.map(q=>{const z={...q};for(const k in ch)delete z[M[k]];return z;});for(const k in ch){if(k==='color')o.fill={...o.fill,t:'solid',c:ch.color,st:undefined};else o[k]=ch[k];}put(o,h);return;}
    const out=[];let p=0;for(const q of r){const e=p+q.n,x=Math.max(p,a),y=Math.min(e,b);if(y<=x){out.push({...q});p=e;continue;}if(x>p)out.push({...q,n:x-p});const t={...q,n:y-x},is=(k,v,w)=>{if(v===w)delete t[k];else t[k]=v;};
        if('color'in ch)is('c',ch.color.toLowerCase(),o.fill.t==='solid'?String(o.fill.c).toLowerCase():null);if('font'in ch)is('f',ch.font,o.font);if('weight'in ch)is('w',String(ch.weight),String(o.weight||400));if('italic'in ch)is('i',!!ch.italic,!!o.italic);if('ls'in ch)is('k',+ch.ls||0,o.ls||0);
        if('size'in ch){const v=Math.round(ch.size/o.size*1e4)/1e4;if(Math.abs(v-1)<.001)delete t.s;else t.s=v;}
        out.push(t);if(y<e)out.push({...q,n:e-y});p=e;}put(o,out);}
  const one=()=>S.sel.length===1?byId(S.sel[0]):null,act=()=>{const o=one();return o&&R&&R.id===o.id&&R.b>R.a&&o.type==='text'&&!tpOf(o)&&!Lk(o)?o:null;};
  const zone=t=>t&&t.closest&&t.closest('#props,#opt,#swatch,.cmpPop,.cmpNumP,#rabyColorPop,#rabyFontPop')&&!t.closest('#pText');
  const keep=e=>!!(e.target.closest&&(e.target.closest('#aiInlHit')||act()&&zone(e.target)));
  const view1=o=>{const q=at0(runsOf(o),R.a),s=styl(o,q);return{fill:q.c?{...o.fill,t:'solid',c:q.c,st:undefined}:{...o.fill},size:Math.round(s.size*100)/100,font:s.font,weight:s.weight,italic:s.italic,ls:s.lsk};};
  function swap(){const o=act();if(!o||SW)return;sync(o);const B={};KEYS.forEach(k=>B[k]=k==='fill'?{...o.fill}:o[k]);const V=view1(o);for(const k in V)o[k]=k==='fill'?{...V.fill}:V[k];SW={o,B,V,a:R.a,b:R.b};}
  function settle(drop){if(!SW)return;const{o,B,V,a,b}=SW;SW=null;const ch={};if(!drop){for(const k of KEYS)if(k!=='fill'&&o[k]!==V[k]&&!(!o[k]&&!V[k]))ch[k]=o[k];if(o.fill.t!==V.fill.t&&o.fill.t!=='solid')toast('選到的字只能用單色；要漸層或花紋請套在整段');else if(o.fill.c!==V.fill.c||o.fill.t!==V.fill.t)ch.color=o.fill.c;}
    for(const k of KEYS){if(B[k]===undefined)delete o[k];else o[k]=B[k];}if(!drop&&Object.keys(ch).length)apply(o,a,b,ch);if(!drop)render([o]);}
  for(const ev of['input','change']){addEventListener(ev,e=>{const t=e.target;if(!act()||!zone(t)||!/^(INPUT|SELECT)$/.test(t.tagName))return;swap();setTimeout(settle,0);},true);addEventListener(ev,()=>settle());}
  const _cm=commit;commit=function(){if(SW){settle();if(!S._lbl||/^改(字型|粗細|字級|填色)$/.test(S._lbl))S._lbl='改幾個字的樣式';}return _cm.apply(this,arguments);};
  const around=f=>function(){if(SW)return f.apply(this,arguments);swap();try{return f.apply(this,arguments);}finally{settle(true);}};
  refreshProps=around(refreshProps);
  const _bp=around(buildProps);buildProps=function(){const r=_bp.apply(this,arguments),o=one(),ta=$('#pText');if(o&&ta&&o.type==='text'&&!tpOf(o)){ta.title='選幾個字，就能只改那幾個字的顏色、大小、字型';const row=el('div','btns');row.id='richRow';row.style.order=ta.style.order;/* 面板用 order 排段落，不跟著給就會跑到最上面 */
      if(act()){const s=el('span','','正在改選到的 '+(R.b-R.a)+' 個字');s.style.cssText='font-size:12px;color:var(--acc);align-self:center';s.dataset.n=R.b-R.a;row.append(s);}
      if(o.rich){const b=uiBtn('整段變成同一種樣式',()=>{delete o.rich;S._lbl='整段同一種樣式';commit();buildProps();},'拿掉個別文字的顏色、大小、字型');row.append(b);}if(row.childNodes.length)ta.after(row);}return r;};
  let bt=0;const note=()=>{const s=document.querySelector('#richRow span'),o=act();if(!!o===!!s&&(!o||+s.dataset.n===R.b-R.a))return;clearTimeout(bt);bt=setTimeout(()=>{const a=document.activeElement;if(a&&a.id==='pText'){const x=[a.selectionStart,a.selectionEnd];buildProps();const n=$('#pText');if(n){n.focus();n.setSelectionRange(x[0],x[1]);}}else if(!a||!a.closest||!a.closest('#props'))buildProps();},180);};
  /* 右邊文字框裡選字 */
  const fromP=()=>{const t=document.activeElement;if(!t||t.id!=='pText')return;const o=one();if(!o||o.type!=='text'||tpOf(o))return;const a=t.selectionStart,b=t.selectionEnd,had=!!act();R=b>a?{id:o.id,a,b}:null;if(had||R){draw();note();}};
  document.addEventListener('pointerup',()=>setTimeout(fromP,0));document.addEventListener('keyup',fromP);
  addEventListener('pointerdown',e=>{if(!R)return;const t=e.target;if(t.id==='inlText'||t.id==='pText'||zone(t)||t.closest&&t.closest('#aiInlHit'))return;R=null;setTimeout(()=>{draw();note();},0);},true);
  const _r=render;render=function(){const r=_r.apply(this,arguments);if(R||I)draw();return r;};
  /* ---- 每一行（直排＝每一欄）從第幾個字到第幾個字、每個字的邊在哪裡（文字自己的座標） ---- */
  const own=o=>!!(o&&!tpOf(o)&&(o.rich||o.vt||o.bw>0||o.ish!=null||String(o.text||'').includes('\t')||o.pi||o.pl||o.pr||o.ps||o.pb||o.li));
  function lines(o){if(o.vt){return aiVertical.vLayout(o).C.map(c=>({v:1,a:c.a,b:c.b,x:c.cx-c.w/2,w:c.w,z:c.z,pos:i=>{for(const g of c.g)if(i<g.at+g.ch.length)return g.y+(i>g.at?(g.adv)*(i-g.at)/g.ch.length:0);const l=c.g[c.g.length-1];return l?l.y+l.adv:c.y;}}));}
    const e=els.get(o.id),out=[];if(!e)return out;let d=0;let row=-1,ly=null;for(const q of tSpanList(o)){const n=q.s.length,k=d;d+=n||1;if(q.lead)continue;if(q.at==null)break;const p0=e.getStartPositionOfChar(k),z=o.rich?maxZ(o,q.at,q.at+n):o.size;if(ly==null||Math.abs(p0.y-ly)>.5){row++;ly=p0.y;}out.push({a:q.at,b:q.at+n,row,x0:p0.x,y:p0.y-z*.95,h:z*1.22,z,pos:i=>i<=q.at||!n?p0.x:(i>=q.at+n?e.getEndPositionOfChar(k+n-1):e.getStartPositionOfChar(k+i-q.at)).x});}return out;}
  const find=(L,i)=>{let q=L[0];for(const z of L)if(i>=z.a)q=z;return q;},lim=(q,i)=>Math.min(i,q.b);
  function near(o,q,v){let best=q.a,bd=1e9;const T=o.text;for(let i=q.a;i<=q.b;i++){if(i>q.a&&i<q.b&&/[\uDC00-\uDFFF]/.test(T[i]))continue;const d=Math.abs(q.pos(i)-v);if(d<bd){bd=d;best=i;}}return best;}
  function hit(o,x,y){const L=lines(o);let q=L[0];if(!q)return 0;if(q.v){let bd=1e9;for(const z of L){const d=Math.abs(z.x+z.w/2-x);if(d<bd){bd=d;q=z;}}return near(o,q,y);}for(const z of L)if(y>=z.y)q=z;const row=L.filter(z=>z.row===q.row);if(row.length>1){let bd=1e9;for(const z of row){const a=z.pos(z.a),b=z.pos(z.b),d=x<a?a-x:x>b?x-b:0;if(d<bd){bd=d;q=z;}}}return near(o,q,x);}
  /* ---- 自己畫的游標和反白 ---- */
  let I=null,O=null,H=null,ok='',gx=null;const stage=$('#stage');
  {const c=el('style');c.textContent='#aiInlOv,#aiInlHit{position:absolute;left:0;top:0;transform-origin:0 0}#aiInlOv{z-index:6;pointer-events:none}#aiInlOv i{position:absolute;background:#3b82f670}#aiInlOv b{position:absolute;background:#3b82f6;animation:aiInlB 1.06s steps(1) infinite}@keyframes aiInlB{50%{opacity:0}}#aiInlHit{z-index:7;cursor:text;touch-action:none}#aiInlHit u{position:absolute;outline:1px dashed rgba(80,160,255,.9)}';document.head.append(c);}
  const clear=()=>{if(O){O.remove();O=null;}if(H){H.remove();H=null;}ok='';};
  function draw(){const o=I?I.o:act(),e=o&&els.get(o.id),mine=I&&own(o);if(!o||!e||!e.isConnected||!mine&&!act()||I&&!mine){clear();return;}const m=e.getScreenCTM();if(!m)return clear();const s=stage.getBoundingClientRect(),ta=I&&I.ta,foc=ta&&document.activeElement===ta,a=foc||ta&&!act()?ta.selectionStart:R.a,b=foc||ta&&!act()?ta.selectionEnd:R.b;
    const M=[m.a,m.b,m.c,m.d,m.e-s.left,m.f-s.top],k=[e._t,M.map(v=>v.toFixed(3)),a,b,!!mine].join();if(k===ok&&O)return;ok=k;const z=Math.hypot(m.a,m.b)||1,L=lines(o);if(!L.length)return clear();if(!O){O=el('div');O.id='aiInlOv';stage.append(O);}O.textContent='';O.style.transform='matrix('+M.join()+')';
    const box=(p,t,x,y,w,h)=>{const d=el(t);Object.assign(d.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});p.append(d);return d;};
    if(b>a)L.forEach((q,i)=>{const nx=L[i+1]?L[i+1].a:1e9,x=Math.max(a,q.a),y=Math.min(b,q.b);if(y<x||x===y&&!(a<=q.b&&b>q.b))return;const u=q.pos(x),v=q.pos(y),g=Math.max(v-u,b>q.b&&y===q.b&&a<nx?q.z*.2:0);q.v?box(O,'i',q.x,u,q.w,g):box(O,'i',u,q.y,g,q.h);});
    else if(mine){const q=find(L,a),v=q.pos(lim(q,a));q.v?box(O,'b',q.x+q.w*.08,v-1/z,q.w*.84,2/z):box(O,'b',v-1/z,q.y,2/z,q.h);}
    if(mine){if(!H){H=el('div');H.id='aiInlHit';stage.append(H);mouse(H);}H.style.transform=O.style.transform;H.textContent='';const bb=tboxes.get(o.id)||{x:o.x,y:o.y-o.size,width:o.size,height:o.size};let x0=bb.x,y0=bb.y,x1=bb.x+bb.width,y1=bb.y+bb.height;if(o.bw>0&&!o.vt){const l=o.x-({middle:.5,end:1}[o.anchor]||0)*o.bw;x0=Math.min(x0,l);x1=Math.max(x1,l+o.bw);}L.forEach(q=>{if(q.v){x0=Math.min(x0,q.x);x1=Math.max(x1,q.x+q.w);}else{y0=Math.min(y0,q.y);y1=Math.max(y1,q.y+q.h);}});const p=4/z;box(H,'u',x0-p,y0-p,x1-x0+p*2,y1-y0+p*2).style.outlineWidth=1/z+'px';
      /* 看不見的輸入框跟著游標，輸入法的選字窗才會在旁邊 */const q=find(L,b),v=q.pos(lim(q,b)),X=q.v?q.x+q.w:v,Y=q.v?v:q.y;I.at=[M[0]*X+M[2]*Y+M[4],M[1]*X+M[3]*Y+M[5],(q.v?q.z:q.h)*z];}}
  function place(i){I=i;const{ta,o}=i;if(document.activeElement===ta){const a=ta.selectionStart,b=ta.selectionEnd,had=!!act(),n=R?R.b-R.a:0;R=b>a?{id:o.id,a,b}:null;if(had!==!!act()||act()&&n!==b-a)note();}
    if(own(o)){draw();if(i.at)Object.assign(ta.style,{left:i.at[0]+'px',top:i.at[1]+'px',width:'2px',height:i.at[2]+'px',opacity:0,transform:'none',pointerEvents:'none',outline:'0',whiteSpace:'pre',writingMode:''});}
    else{clear();Object.assign(ta.style,{opacity:'',pointerEvents:'',outline:''});}}
  function done(){I=null;R=null;gx=null;clear();}
  function mouse(h){let a=null;const at=e=>{const m=els.get(I.o.id).getScreenCTM().inverse();return hit(I.o,m.a*e.clientX+m.c*e.clientY+m.e,m.b*e.clientX+m.d*e.clientY+m.f);},go=(x,y)=>{I.ta.focus();I.ta.setSelectionRange(Math.min(x,y),Math.max(x,y),y<x?'backward':'forward');gx=null;draw();};
    h.addEventListener('pointerdown',e=>{if(!I||e.button)return;e.preventDefault();e.stopPropagation();const i=at(e),ta=I.ta;if(e.shiftKey){a=ta.selectionDirection==='backward'?ta.selectionEnd:ta.selectionStart;go(a,i);}else{a=i;go(i,i);}h.setPointerCapture(e.pointerId);});
    h.addEventListener('pointermove',e=>{if(a!=null&&I&&e.buttons)go(a,at(e));});h.addEventListener('pointerup',()=>a=null);
    h.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();const T=I.ta.value,i=at(e),w=c=>/[A-Za-z0-9\u00C0-\u024F]/.test(c||''),cj=c=>/[\u3400-\u9fff]/.test(c||''),f=w(T[i])||w(T[i-1])?w:cj;let x=i,y=i;while(x>0&&f(T[x-1]))x--;while(y<T.length&&f(T[y]))y++;go(x,y);});
    h.addEventListener('wheel',e=>{e.preventDefault();svg.dispatchEvent(new WheelEvent('wheel',e));},{passive:false});}
  /* 打字框的按鍵：Ctrl+B、Ctrl+I、Ctrl+Shift+，．＝選到的字；上下左右照畫面上的排法走 */
  function bind(i){const{o,ta}=i;R=null;gx=null;ta.addEventListener('keydown',e=>{const c=e.ctrlKey||e.metaKey,a=ta.selectionStart,b=ta.selectionEnd,k=e.key.toLowerCase();
      if(c&&!e.altKey&&(/^[bi]$/.test(k)||e.shiftKey&&/^(Comma|Period)$/.test(e.code))&&b>a&&!tpOf(o)){e.preventDefault();e.stopImmediatePropagation();R={id:o.id,a,b};const v=view1(o);apply(o,a,b,k==='b'?{weight:+v.weight>=700?'400':'700'}:k==='i'?{italic:!v.italic}:{size:Math.max(2,v.size+(e.code==='Period'?2:-2)*unitK(unitOf('pt')))});S._lbl='改幾個字的樣式';commit();buildProps();ta.focus();ta.setSelectionRange(a,b);return;}
      if(!own(o)||c&&!/^(Home|End)$/.test(e.key)||!/^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key))return;const v=!!o.vt;if(!v&&/^Arrow(Left|Right)$/.test(e.key)){gx=null;return;}
      const L=lines(o),bk=ta.selectionDirection==='backward',f=bk?a:b,an=bk?b:a,q=find(L,f),j=L.indexOf(q),N=o.text.length;let t;if(!q)return;
      const same=v?[q]:L.filter(z=>z.row===q.row);if(e.key==='Home'){t=c?0:same[0].a;gx=null;}else if(e.key==='End'){t=c?N:same[same.length-1].b;gx=null;}
      else if(v&&/^Arrow(Up|Down)$/.test(e.key)){const d=e.key==='ArrowDown'?1:-1;t=clamp(f+d,0,N);if(/[\uDC00-\uDFFF]/.test(o.text[t]||''))t+=d;if(!e.shiftKey&&a!==b)t=d>0?b:a;gx=null;}
      else{const d=/^Arrow(Down|Left)$/.test(e.key)?1:-1;let n=L[j+d];if(gx==null)gx=q.pos(lim(q,f));if(!v){const rw=L.filter(z=>z.row===q.row+d);n=rw[0];let bd=1e9;for(const z of rw){const a=z.pos(z.a),b=z.pos(z.b),k=gx<a?a-gx:gx>b?gx-b:0;if(k<bd){bd=k;n=z;}}}t=n?near(o,n,gx):d>0?N:0;}
      e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)ta.setSelectionRange(Math.min(an,t),Math.max(an,t),t<an?'backward':'forward');else ta.setSelectionRange(t,t);draw();},true);}
  /* 改完樣式把焦點還給畫面上的字，可以接著打 */
  addEventListener('change',e=>{if(!I||!zone(e.target))return;setTimeout(()=>{const d=document.activeElement;if(I&&act()&&(!d||d===document.body||d.tagName==='SELECT')){const a=R.a,b=R.b;I.ta.focus();I.ta.setSelectionRange(a,b);}},30);});
  OKEYS.push([o=>o.rich?JSON.stringify(o.rich.r):'','改幾個字的樣式']);
  reg('text.range','只改一段文字裡某幾個字的樣式','object, match（要改的字，all:true＝每個都改）或 start、end（第幾個字，從 0 算）, color, size 或 scale（整段字級的倍數）, font, weight, italic, ls（字距，千分之一字高）, clear（true＝整段回到同一種）, list（true＝列出目前每一段的樣式）',a=>{a=a||{};const o=a.object!=null?byId(+a.object)||S.objs.find(q=>q.name===a.object):selObjs().find(q=>q.type==='text');if(!o||o.type!=='text')throw new Error('先選文字');if(tpOf(o))throw new Error('沿路徑的文字還不能分開改樣式');
    const list=()=>{let p=0;return runsOf(o).map(q=>{const s=styl(o,q),t=o.text.slice(p,p+=q.n);return{text:t,color:s.color||o.fill.c,size:Math.round(s.size*100)/100,font:s.font,weight:s.weight,italic:s.italic,ls:s.lsk};});};
    if(a.list)return{nocommit:true,result:list()};if(a.clear){delete o.rich;S._lbl='整段同一種樣式';return{ranges:0};}
    const ch={};if(a.color!=null){if(!/^#[0-9a-f]{6}$/i.test(a.color))throw new Error('color 要 #色碼');ch.color=a.color.toLowerCase();}if(a.size!=null){if(!(+a.size>0))throw new Error('size 要大於 0');ch.size=clamp(+a.size,1,5000);}if(a.scale!=null){if(!(+a.scale>0))throw new Error('scale 要大於 0');ch.size=o.size*clamp(+a.scale,.05,20);}if(a.font!=null){const f=FONTS.find(f=>f[0]===a.font||f[1]===a.font);if(!f)throw new Error('沒有這個字型，可用：'+FONTS.map(f=>f[0]).join('、'));ch.font=f[1];}if(a.weight!=null)ch.weight=String(a.weight);if(a.italic!=null)ch.italic=!!a.italic;if(a.ls!=null)ch.ls=+a.ls||0;if(!Object.keys(ch).length)throw new Error('沒有寫要改成什麼');
    const rg=[];if(a.match!=null){const m=String(a.match);if(!m)throw new Error('match 是空的');for(let i=o.text.indexOf(m);i>=0;i=o.text.indexOf(m,i+m.length)){rg.push([i,i+m.length]);if(!a.all)break;}if(!rg.length)throw new Error('文字裡找不到「'+m+'」');}else{const s=+a.start,e=+a.end;if(!(s>=0&&e>s))throw new Error('要給 match，或 start、end');rg.push([s,e]);}
    rg.forEach(q=>apply(o,q[0],q[1],ch));S._lbl='改幾個字的樣式';return{ranges:rg.length,runs:runsOf(o).length};});
  return{fill,str,key,width,maxZ,style,css,sync,apply,runsOf,rebase,colors,fonts,colorOf,tag,split,keep,place,bind,done,lines,hit,put,get sel(){return act()?{...R}:null;}};
})();

/* ===== v540 文字的 Tab（菜單、價目表、名片的電話欄） =====
   文字裡直接打 Tab。o.tab={m,p,ld}（換新物件，沒有＝自動）：m 'r' 自動（段落文字框：最後一欄靠右邊、其他欄一起對齊；一般文字：每欄照最寬的那行對齊）、
   m 'p' 固定位置 p=[{x 離文字框左邊多遠,r 1＝靠右}]（畫布單位）；ld＝中間填什麼（''、'. ' 點點、'·'、'_'）。
   做法：tSpanList 把一行拆成好幾個 tspan，各自有絕對 x（at＝從第幾個字開始）；填滿用的那段 lead:1、沒有 at。讀 tSpanList 的地方要跳過 lead（字數照樣要算）。
   只有靠左的橫排文字作用；置中、靠右、直排、沿路徑的 Tab 當空白。 */
var aiTab=(function(){
  const has=o=>!!(o&&o.type==='text'&&!o.vt&&!tpOf(o)&&(o.anchor||'start')==='start'&&String(o.text||'').includes('\t'));
  const R2=v=>Math.round(v*100)/100,css=o=>`${o.italic?'italic ':''}${o.weight||400} ${o.size}px ${o.font||'sans-serif'}`;
  const _ts=tSpanList;tSpanList=function(o){const L=_ts.apply(this,arguments);if(!has(o))return L;const T=String(o.text),lay=o.bw>0||o.ish!=null?tLinesP(o):null,cfg=o.tab||{},area=!!lay,gap=o.size*1.2,rows=[];
    L.forEach((q,i)=>{let s=q.s,e=q.at+s.length;/* 行尾的 Tab 會被當空白拿掉，要補回來 */const m=/^[ \t]*\t/.exec(T.slice(e));if(m)s+=m[0];const cells=[];let p=q.at;for(const c of s.split('\t')){cells.push({s:c,at:p,w:c?aiRich.width(o,p,p+c.length):0});p+=c.length+1;}
      const l=lay&&lay[i],x0=q.a.x,w=!l?0:l.w!=null?l.w:o.bw-(+o.pl||0)-(+o.pr||0)-(l.first?+o.pi||0:0);rows.push({q,cells,x0,x1:x0+w});});
    /* 每一欄從哪裡開始（離 o.x）：前一欄最寬的那行再空一點 */const n=Math.max(...rows.map(r=>r.cells.length)),col=[0];for(let k=1;k<n;k++){let x=0;for(const r of rows)if(r.cells.length>k)x=Math.max(x,(k===1?r.x0-o.x:col[k-1])+r.cells[k-1].w);col[k]=x+gap;}
    const out=[];tMeasure.font=css(o);const ld=cfg.ld||'',sp=(o.ls||0)/1000*o.size,lw=ld?tMeasure.measureText(ld.repeat(10)).width/10+sp*ld.length:0;
    for(const r of rows){const{q,cells}=r,a0={...q.a};if(cells.length>1){delete a0.textLength;delete a0.lengthAdjust;}let end=r.x0;
      cells.forEach((c,k)=>{let x=r.x0;if(k){const P=cfg.m==='p'&&(cfg.p||[])[k-1];if(P)x=o.x+P.x-(P.r?c.w:0);else if(area&&cfg.m!=='p'&&k===cells.length-1)x=r.x1-c.w;else x=o.x+col[k];x=Math.max(x,end+o.size*.25);
          if(ld&&(k===cells.length-1||cfg.m==='p')){/* 點點對齊同一組格子，每一行的點才會上下對齊 */const a=end+o.size*.3,b=x-o.size*.3,g=Math.ceil((a-o.x)/lw)*lw+o.x,m=Math.floor((b-g)/lw+.001);if(m>0)out.push({s:ld.repeat(m).replace(/ $/,''),a:{x:R2(g),dy:0},lead:1});}}
        out.push({s:c.s,a:k?{x:R2(x),dy:0}:a0,at:c.at});end=x+c.w;});}
    return out;};
  const _pk=tParaKey;tParaKey=function(o){const k=_pk.apply(this,arguments);return String(o.text||'').includes('\t')?k+'|tab'+JSON.stringify([o.tab||0,o.font,o.weight,o.italic?1:0,o.ls||0,o.bw||0]):k;};
  /* 打字時按 Tab＝打出 Tab，不是跳到下一個欄位 */
  document.addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Tab'||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||!t||t.id!=='inlText'&&t.id!=='pText')return;e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)return;if(!document.execCommand('insertText',false,'\t')){t.setRangeText('\t',t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input',{bubbles:true}));}},true);
  const LD=[['','不填'],['. ','點點 . . .'],['·','中點 ···'],['_','底線 ___']],show=o=>((o.tab&&o.tab.p)||[]).map(p=>unitShow(p.x)+(p.r?'右':'')).join(', ');
  function readP(t){return String(t).split(/[,，、\s]+/).filter(Boolean).map(s=>{const m=/^(.+?)(右|r)?$/i.exec(s),x=unitRead(m[1]);if(!(x>=0))throw new Error('看不懂「'+s+'」。例如：30, 80右');return{x,...(m[2]?{r:1}:{})};}).sort((a,b)=>a.x-b.x);}
  function set(l,ch){for(const o of l){const t={...(o.tab||{}),...ch};if(!t.ld)delete t.ld;if(t.m!=='p'){delete t.m;delete t.p;}if(Object.keys(t).length)o.tab=t;else delete o.tab;}S._lbl='Tab 對齊';}
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments),P=$('#props'),l=selObjs().filter(o=>o.type==='text'&&String(o.text||'').includes('\t')),o=l[0];if(!o||!P)return r;const ta=$('#pText'),host=P.querySelector('.paraBox')||P.lastElementChild,box=el('div','tabBox');
    if(!has(o))box.append(uiRow('Tab',el('span','uLab','靠左的橫排文字才能用')));else{const t=o.tab||{},m=el('select');m.append(new Option(o.bw>0||o.ish!=null?'自動（最後一欄靠右）':'自動對齊',''),new Option('固定位置','p'));m.value=t.m==='p'?'p':'';m.id='tabM';m.onchange=()=>{set(l,m.value==='p'?{m:'p',p:t.p||[{x:Math.round((o.bw||o.size*12)*.6)}]}:{m:''});commit();buildProps();};
      const d=el('select');LD.forEach(([v,n])=>d.append(new Option(n,v)));d.value=t.ld||'';d.id='tabL';d.title='Tab 空出來的地方填什麼';d.onchange=()=>{set(l,{ld:d.value});commit();};box.append(uiRow('Tab',m,d));
      if(t.m==='p'){const i=el('input');i.type='text';i.id='tabP';i.value=show(o);i.style.flex='1';i.title='每一欄離左邊多遠，用逗號隔開；後面加「右」＝靠右對齊。例如 30, 80右';i.onchange=()=>{try{set(l,{p:readP(i.value)});commit();}catch(e){toast(e.message);}i.value=show(o);};i.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')i.blur();};box.append(uiRow('位置 '+unitOf(),i));}}
    if(ta){const a=ta.nextElementSibling&&ta.nextElementSibling.id==='richRow'?ta.nextElementSibling:ta;a.after(box);}else if(host)host.after(box);return r;};
  OKEYS.push([o=>o.tab?JSON.stringify(o.tab):'','Tab 對齊']);
  reg('text.tabs','文字裡 Tab 怎麼對齊（菜單、價目表）','mode（auto 自動／fixed 固定位置）, positions（[{x 離左邊多遠（畫布單位）,right}]）, leader（none、dots、middots、line）, objects',a=>{const l=(a.objects?S.objs.filter(o=>a.objects.includes(o.id)):selObjs()).filter(o=>o.type==='text');if(!l.length)throw new Error('先選文字');const ch={};if(a.leader!=null){const M={none:'',dots:'. ',middots:'·',line:'_'};if(!(a.leader in M))throw new Error('leader 要是 none、dots、middots、line');ch.ld=M[a.leader];}
    if(a.positions){ch.m='p';ch.p=a.positions.map(p=>typeof p==='number'?{x:p}:{x:+p.x||0,...(p.right?{r:1}:{})}).sort((x,y)=>x.x-y.x);}else if(a.mode==='fixed')throw new Error('固定位置要給 positions');else if(a.mode==='auto')ch.m='';set(l,ch);return{objects:l.length};});
  return{has,set};
})();

/* v550 印刷廠格式、智能出血（畫面和規則在 shared/printshop.js，這裡只負責「怎麼量、怎麼改向量的東西」）：
   - 格式存在 S.doc.pf；跟它一樣大的畫板都算（名片正反面就是兩個畫板），畫面上畫紅線（出血）和綠虛線（安全範圍），匯出不會有。
   - 座標一律換成公釐、成品左上角是 0,0；只看目前這個畫板。
   - 補出血 ext()：矩形、橢圓直接拉大；路徑把貼在邊上的錨點往外推；照片等比例放大一點點（不能拉長變形）。 */
(function(){
  if(!window.rabyPrint)return;const P=rabyPrint,NAT=new Map();
  const mm=b=>boardPpi(b)/25.4,sizeOf=b=>({w:b.w/mm(b),h:b.h/mm(b)});
  const fits=(b,f)=>{const s=sizeOf(b);return Math.abs(s.w-f.w)<.3&&Math.abs(s.h-f.h)<.3;};
  const now=()=>{const f=S.doc.pf;if(!f)return null;const s=sizeOf(curBoard());return Math.abs(s.w-f.h)<.3&&Math.abs(s.h-f.w)<.3&&f.w!==f.h?{...f,w:f.h,h:f.w}:f;};
  const boards=f=>boardsAll().filter(b=>fits(b,f)||fits(b,{w:f.h,h:f.w}));
  async function create(f,o){o=o||{};if(S.objs.length&&!o.quiet&&!await rabyConfirm('開新的會換掉現在畫面上的東西（Ctrl+Z 可以回來）',{ok:'開新的'}))return false;
    const k=300/25.4,w=Math.round(f.w*k),h=Math.round(f.h*k);S.noWelcome=true;S.curB=0;S.doc={w,h,unit:'mm',bg:'#ffffff',bgOn:true,ppi:300,pf:f,name0:o.both?'正面':f.item.slice(0,30),boards:[],fname:f.item.replace(/[（(].*$/,'').trim()};
    if(o.both)S.doc.boards=[{id:uid++,name:'反面',x:w+Math.round((f.b*2+12)*k),y:0,w,h,ppi:300}];S.objs=[];S.sel=[];S.edit=S.node=S.pen=null;S._lbl='印刷廠格式';commit();fit();return true;}
  function apply(f){const c=curBoard(),s=sizeOf(c);if((s.w>=s.h)!==(f.w>=f.h)&&f.w!==f.h)f={...f,w:f.h,h:f.w};let msg='';const same=boardsAll().filter(b=>b.w===c.w&&b.h===c.h&&boardPpi(b)===boardPpi(c)).map(b=>b.id);
    if(!fits(c,f)){const inc=f.b>0&&Math.abs(s.w-f.w-2*f.b)<.3&&Math.abs(s.h-f.h-2*f.b)<.3,q=f.w/f.h;
      if(inc){/* 本來就畫成含出血的大小：畫板往內縮一圈，外面那圈變成出血 */const e=f.b*mm(c);same.forEach(id=>{moveBoard(id,e,e,false);setBoard(id,{w:f.w*mm(c),h:f.h*mm(c)});});msg='原本就含出血，畫板已經改成裁切後的大小';}
      else{/* 比例差一點就把畫板補成一樣的比例，東西不縮放，只換算印出來多大 */const W=Math.max(c.w,c.h*q),H=W/q,d=Math.max(W/c.w,H/c.h);same.forEach(id=>{const b=boardsAll().find(x=>x.id===id);moveBoard(id,-(W-b.w)/2,-(H-b.h)/2,false);setBoard(id,{w:W,h:H});setPpi(b,W/(f.w/25.4));});if(d>1.02)msg='比例跟原本不一樣，畫板多出來的地方請自己補';}}
    S.doc={...S.doc,pf:f,unit:'mm'};S._lbl='印刷廠格式';commit();fit();return msg;}
  const cx=document.createElement('canvas').getContext('2d');
  function boxMM(o,b){let q=aabb([o]);if(o.type==='text'&&!o.rot&&!o.vt){/* 文字框上下有空白，照字真正的高度量 */cx.font=`${o.weight||400} 100px ${o.font}`;const t=cx.measureText('國'),u=Math.max(0,(t.fontBoundingBoxAscent||88)/100-.88)*o.size,d=Math.max(0,(t.fontBoundingBoxDescent||12)/100-.12)*o.size;if(u+d<q.h*.8)q={...q,y:q.y+u,h:q.h-u-d};}
    const k=mm(b);return{x:(q.x-b.x)/k,y:(q.y-b.y)/k,w:q.w/k,h:q.h/k};}
  function items(){const b=curBoard(),f=now(),k=mm(b),out=[];for(const o of S.objs){if(!V(o)||aiSpot.only(o))continue;const bx=boxMM(o,b);if(bx.x>f.w+f.b||bx.y>f.h+f.b||bx.x+bx.w<-f.b||bx.y+bx.h<-f.b)continue;
      const sw=o.stroke&&o.stroke.on?o.stroke.w:0,none=o.fill&&o.fill.t==='none',n=o.type==='image'?NAT.get(o.href):null;
      const kind=o.type==='text'?'text':o.type==='image'?'image':o.isMask||clipOf(o)?'mask':(o.type==='rect'||o.type==='path'||o.type==='ellipse')&&none&&sw&&bx.w>f.w*.7&&bx.h>f.h*.7&&bx.x>=0&&bx.y>=0?'frame':'shape';
      out.push({id:o.id,name:o.type==='text'?String(o.text).replace(/\s+/g,' ').slice(0,14):o.name||'物件',k:kind,box:bx,g:o.g,line:sw&&o.type!=='text'?sw/k:0,pt:o.type==='text'?o.size/boardPpi(b)*72:0,ppi:n?Math.min(n[0]/(o.w/boardPpi(b)),n[1]/(o.h/boardPpi(b))):0});}return out;}
  async function ready(){await Promise.all([...new Set(S.objs.filter(o=>o.type==='image').map(o=>o.href))].filter(h=>h&&!NAT.has(h)).map(h=>new Promise(r=>{const i=new Image();i.onload=()=>{NAT.set(h,[i.naturalWidth,i.naturalHeight]);r();};i.onerror=()=>r();i.src=h;})));}
  function ext(id,sides,e){const o=byId(id),b=curBoard(),f=now(),k=mm(b);if(!o)return;const L=b.x-e*k,Tp=b.y-e*k,Rr=b.x+b.w+e*k,Bt=b.y+b.h+e*k,h=q=>sides.includes(q);
    if(o.type==='path'){const tol=1.05*k,sh=(v,edge,to,dir)=>dir<0?(v<=edge+tol&&v>to?to-v:0):(v>=edge-tol&&v<to?to-v:0);
      o.subs=o.subs.map(s=>({...s,nodes:s.nodes.map(n=>{const dx=(h('l')&&sh(n.x,b.x,L,-1))||(h('r')&&sh(n.x,b.x+b.w,Rr,1))||0,dy=(h('t')&&sh(n.y,b.y,Tp,-1))||(h('b')&&sh(n.y,b.y+b.h,Bt,1))||0;return{...n,x:n.x+dx,ix:n.ix+dx,ox:n.ox+dx,y:n.y+dy,iy:n.iy+dy,oy:n.oy+dy};})}));
      const q=gapLeft(o,sides,e);if(!q)return;}
    if((o.type==='rect'||o.type==='ellipse')&&!(o.rot%360)){const q=boxOf(o),x0=h('l')?Math.min(L,q.cx-q.w/2):q.cx-q.w/2,x1=h('r')?Math.max(Rr,q.cx+q.w/2):q.cx+q.w/2,y0=h('t')?Math.min(Tp,q.cy-q.h/2):q.cy-q.h/2,y1=h('b')?Math.max(Bt,q.cy+q.h/2):q.cy+q.h/2;setBox(o,clone(o),q,{cx:(x0+x1)/2,cy:(y0+y1)/2,w:x1-x0,h:y1-y0});return;}
    const c=P.cover(boxMM(o,b),sides,f,e);scaleAbout(o,clone(o),boxOf(o),b.x+c.x*k,b.y+c.y*k,c.k);}
  /* 路徑推完錨點還不夠（曲線最外面那點不是錨點）→ 再整個放大一點 */
  function gapLeft(o,sides,e){const f=now(),q=boxMM(o,curBoard());return(sides.includes('l')&&q.x>-e+.05)||(sides.includes('t')&&q.y>-e+.05)||(sides.includes('r')&&q.x+q.w<f.w+e-.05)||(sides.includes('b')&&q.y+q.h<f.h+e-.05);}
  function scaleAll(ids,s,x,y){const b=curBoard(),k=mm(b),px=b.x+x*k,py=b.y+y*k;ids.forEach(id=>{const o=byId(id);if(!o)return;const src=clone(o);scaleAbout(o,src,boxOf(o),px,py,s);if(o.stroke&&o.stroke.on)o.stroke={...o.stroke,w:src.stroke.w*s};});}
  async function out(f,kind,a){a=a||{};const L=boards(S.doc.pf||f);if(!L.length)throw new Error('沒有跟格式一樣大的畫板');if(!S.objs.length)throw new Error('畫板上還沒有東西');if(window.aiPhoto)aiPhoto.flush();
    await fontsFor(S.objs.filter(o=>o.type==='text'&&V(o)),!a.noDownload);const ppis=L.map(boardPpi),bls=ppis.map(p=>f.b/25.4*p),nm=P.fname(f,S.doc.fname||S.doc.name0);api.last=null;
    const save=(blob,n,x)=>{if(a.noDownload)(api.last=api.last||[]).push(blob);else{const u=el('a');u.href=URL.createObjectURL(blob);u.download=n+x;document.body.append(u);u.click();u.remove();setTimeout(()=>URL.revokeObjectURL(u.href),4000);}};let ras=0,note='';
    await P.withInk(f.ink,async()=>{
      if(kind==='jpg'){for(let i=0;i<L.length;i++){const b=L[i],e=bls[i],r=await aiExportImage({...b,x:b.x-e,y:b.y-e,w:b.w+e*2,h:b.h+e*2},{format:'jpg',ppi:300,quality:.95,noDownload:true,clear:false});save(r.blob||r,nm+(L.length>1?'-'+(b.name||i+1):''),'.jpg');}note='JPG 是 RGB，顏色由印刷廠轉，要準請用 PDF'+(aiSpot.list().length?'。JPG 不能分版，特別色（'+aiSpot.list().map(s=>s.name).join('、')+'）會跟著印出來':'');}
      else if(kind==='eps'){for(let i=0;i<L.length;i++){const r=await rabySvgPdf.eps(toSVG(L[i],bls[i]),{dpi:300,ppi:ppis[i],bleed:bls[i],cmyk:true,title:nm});ras+=r.rasterCount||0;save(r,nm+(L.length>1?'-'+(L[i].name||i+1):''),'.eps');}}
      else{const r=await rabySvgPdf.make(L.map((b,i)=>toSVG(b,bls[i])),{dpi:300,ppis,bleeds:bls,cmyk:true});ras=r.rasterCount||0;save(kind==='ai'?new Blob([r],{type:'application/illustrator'}):r,nm,kind==='ai'?'.ai':'.pdf');}});
    return`印刷檔做好了，${L.length>1?L.length+' 面，':''}${Math.round((f.w+f.b*2)*10)/10}×${Math.round((f.h+f.b*2)*10)/10} 公釐（含出血）${note?'。'+note:''}${ras?`。有 ${ras} 個物件變成 300dpi 圖片，不影響印刷`:''}`;}
  const api=window.RABY_PRINT={both:true,kinds:[['pdf','PDF（印刷四色）'],['ai','AI（印刷四色）'],['eps','EPS（印刷四色）'],['jpg','JPG 300ppi']],now,size:()=>sizeOf(curBoard()),has:()=>S.objs.length>0,create,apply,items,ready,bleed:ext,out,
    move:l=>{const k=mm(curBoard());l.forEach(m=>{const o=byId(m.id);if(o)translate(o,clone(o),m.dx*k,m.dy*k);});},scale:scaleAll,line:(id,v)=>{const o=byId(id);if(o&&o.stroke)o.stroke={...o.stroke,w:v*mm(curBoard())};},
    done:n=>{S._lbl=n;commit();},faces:()=>boards(S.doc.pf).map(b=>({id:b.id,name:b.name})),face:id=>{if(id==null)return S.curB;S.curB=id;},show:(ids,q)=>{if(q!=null&&S.curB!==q){S.curB=q;fit();}S.sel=ids.filter(byId);setTool('select');render();buildProps();}};
  P.regs(reg);
  /* 畫面上的線：紅＝出血、綠虛線＝字放在裡面 */
  const _do=drawOverlay;drawOverlay=function(){_do.apply(this,arguments);const f=S.doc.pf;if(!f)return;const u=1/S.zoom;for(const b of boards(f)){const k=mm(b),e=f.b*k,s=f.s*k,R1=(x,y,w,h,c,d)=>overlay.append(sv('rect',{x,y,width:w,height:h,fill:'none',stroke:c,'stroke-width':1.2*u,...(d?{'stroke-dasharray':`${5*u} ${4*u}`}:{}),'pointer-events':'none','data-pf':d?'safe':'bleed'}));
      if(e)R1(b.x-e,b.y-e,b.w+2*e,b.h+2*e,'#ff4d4d');if(s)R1(b.x+s,b.y+s,b.w-2*s,b.h-2*s,'#22a565',1);}};
  const nf=$('#dNew')&&$('#dNew').querySelector('.foot');if(nf){const b=el('button','','印刷廠格式…');b.id='nShop';b.title='健豪、藍格、白紗這些印刷廠的名片、傳單、海報，尺寸和出血自動設好';b.style.marginRight='auto';b.onclick=()=>{$('#dNew').close();P.pick();};nf.prepend(b);}
  render();
})();

/* ===== v569 =====
   1. 文字工具點在形狀的邊上：封閉的＝字放進形狀裡、按住 Alt＝沿著邊排（圓形徽章）；沒封閉的線＝沿著線排。游標靠近邊會變、提示列會寫。
      原本的形狀留著不動，沿邊的字用一條看不見的複本路徑（跟文字同一個群組）。
   2. 沿路徑的字也能直接在畫面上打：透明 textarea 收字，游標自己畫在字的位置。
   3. 選到東西時，左邊的填色、外框就變成那個東西的，接著畫的新形狀用同樣的顏色。
   4. 形狀工具點一下＝輸入寬高。 */
(function(){
  const near=p=>{if(S.objs.some(o=>{const b=o.type==='text'&&V(o)&&!tpOf(o)&&tboxes.get(o.id);return b&&p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;}))return null;
    for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i];if(!V(o)||Lk(o)||o.isMask||!['rect','ellipse','path'].includes(o.type))continue;const b=aabb([o]),m=7/S.zoom;if(p.x<b.x-m||p.x>b.x+b.w+m||p.y<b.y-m||p.y>b.y+b.h+m)continue;if(S.objs.some(t=>t.tp===o.id))continue;const q=o.type==='path'?o:toPath(clone(o)),h=nearestOnPath(q,p);if(h&&h.d<m)return{o,q,h,closed:q.subs[h.si].closed};}return null;};
  /* 點的位置在路徑的幾 % */
  function pct(q,h){const n=lcSub(q.subs[h.si]),N1=n.nodes,M=N1.length,E=n.closed?M:M-1;let T=0,at=0;for(let k=0;k<E;k++){const a=N1[k],b=N1[(k+1)%M];let x=a.x,y=a.y;for(let i=1;i<=40;i++){const z=bez(a,b,i/40);T+=Math.hypot(z[0]-x,z[1]-y);x=z[0];y=z[1];if(k===h.a&&i/40<=h.t+1e-9)at=T;}if(k===h.a&&!h.t)at=T-T;}
    if(!h.t){at=0;for(let k=0;k<h.a;k++){const a=N1[k],b=N1[(k+1)%M];let x=a.x,y=a.y;for(let i=1;i<=40;i++){const z=bez(a,b,i/40);at+=Math.hypot(z[0]-x,z[1]-y);x=z[0];y=z[1];}}}return T?at/T*100:0;}
  function along(H){const g=uid++,p=clone(H.q);p.id=uid++;p.name='文字路徑 '+p.id;p.type='path';p.subs=[clone({subs:p.subs}).subs[H.h.si]];p.fill={...p.fill,t:'none'};p.stroke={...p.stroke,on:false};['g','isMask','clipBy','sh','fx','ap','wp','le','abr'].forEach(k=>delete p[k]);p.g=g;
    const b=aabb([p]),t=newObj('text',{x:b.x,y:b.y,text:'輸入文字',font:FONTS[0][1],size:ptRound(Math.max(8,Math.min(b.w,b.h||b.w)/8)),weight:'700',anchor:H.closed?'middle':'start'});t.stroke.on=false;textInk(t);tdUse(t);t.tp=p.id;t.po=pct(H.q,H.h);t.tpb=H.closed?25:15;t.g=g;t.L=H.o.L;p.L=H.o.L;
    /* 圓的下半部：翻到另一側，字才會是由左往右讀 */if(H.closed){const n=tpGeom({...t,anchor:'start'},p);if(H.h.y>b.y+b.h*.6&&Math.abs(H.h.x-(b.x+b.w/2))<b.w*.45){t.tpf=true;t.tpb=-Math.round(25+72);}}
    const i=S.objs.indexOf(H.o);S.objs.splice(i+1,0,p,t);S.sel=[t.id];setTool('select');S._lbl='沿著邊排文字';commit();setTimeout(()=>aiPathType(t,true),0);return t;}
  const tip=H=>H?(H.closed?'點一下＝字放進形狀裡，按住 Alt 點＝字沿著邊排':'點一下＝字沿著線排'):'';
  svg.addEventListener('pointermove',e=>{if(S.tool!=='text'||e.buttons)return;const H=near(toDoc(e));svg.style.cursor=H?'cell':'text';const h=$('#sHint');if(H)h.textContent=tip(H);else if(/沿著|放進形狀/.test(h.textContent))h.textContent=HINTS.text||'';},true);
  window.addEventListener('pointerdown',e=>{if(S.tool!=='text'||e.button!==0||spaceDown||!svg.contains(e.target)||document.getElementById('inlText'))return;const H=near(toDoc(e));if(!H)return;e.preventDefault();e.stopImmediatePropagation();
    if(H.closed&&!e.altKey){try{S.sel=[H.o.id];const r=runCmd('text.inShape',{shape:H.o.id,content:'輸入文字'});const t=byId(r.text);if(t)textInk(t);setTool('select');commit();setTimeout(()=>window.__ai.inlineEdit(t,true),0);return;}catch(er){toast(er.message);return;}}along(H);},true);
  /* 沿路徑的字直接打 */
  let ed=null;
  function stop(){if(!ed)return;const{o,ta,orig}=ed;ed=null;ta.remove();if(o.text!==orig){if(!o.text.trim()){const p=tpOf(o);S.objs=S.objs.filter(x=>x!==o&&!(p&&x===p&&!p.stroke.on&&p.fill.t==='none'));S.sel=[];}S._lbl='改文字';commit();}render();}
  function caret(){if(!ed)return;document.getElementById('tpCaret')?.remove();const{o,ta}=ed,e=els.get(o.id);if(!e)return;const n=e.getNumberOfChars(),i=Math.min(ta.selectionStart,n);let p=null,a=0;try{if(!n)return;if(i<n){p=e.getStartPositionOfChar(i);a=e.getRotationOfChar(i);}else{p=e.getEndPositionOfChar(n-1);a=e.getRotationOfChar(n-1);}}catch(_){return;}
    const r=rad(a),u=[Math.sin(r),-Math.cos(r)],s=o.size;overlay.append(sv('line',{id:'tpCaret',x1:p.x-u[0]*s*.2,y1:p.y-u[1]*s*.2,x2:p.x+u[0]*s*.85,y2:p.y+u[1]*s*.85,stroke:'#3b82f6','stroke-width':1.6/S.zoom,'pointer-events':'none'}));}
  window.aiPathType=function(o,all){stop();window.__ai.inlineEnd();const st=$('#stage'),ta=document.createElement('textarea');ta.id='inlText';ta.value=o.text;ta.spellcheck=false;const b=aabb([o]);
    ta.style.cssText='position:absolute;z-index:5;width:2px;height:20px;padding:0;border:0;opacity:.01;resize:none;overflow:hidden;white-space:pre;left:'+clamp(S.panX+(b.x+b.w/2)*S.zoom,0,st.clientWidth-10)+'px;top:'+clamp(S.panY+b.y*S.zoom,0,st.clientHeight-30)+'px';
    st.append(ta);ed={o,ta,orig:o.text};S.sel=[o.id];render();const go=()=>{ta.focus({preventScroll:true});all?ta.select():ta.setSelectionRange(ta.value.length,ta.value.length);caret();};go();setTimeout(()=>{if(ed&&ed.ta===ta&&document.activeElement!==ta)go();},30);
    ta.oninput=()=>{o.text=ta.value.replace(/\n/g,' ');render([o]);const p=$('#pText');if(p)p.value=o.text;caret();};
    ta.addEventListener('keydown',e=>{if(!/^(Control|Alt|Shift|Meta)$/.test(e.key))e.stopPropagation();if(e.key==='Escape'||e.key==='Enter'&&!e.isComposing){e.preventDefault();stop();return;}setTimeout(caret,0);});ta.addEventListener('keyup',e=>e.stopPropagation());ta.addEventListener('blur',()=>setTimeout(()=>{if(ed&&ed.ta===ta&&document.activeElement!==ta&&!aiRich.keep({target:document.activeElement}))stop();},120));return true;};
  addEventListener('pointerdown',e=>{if(ed&&svg.contains(e.target))stop();},true);
  /* 填色、外框跟著選到的東西 */
  let sig='';const follow=()=>{const k=S.sel.join();const l=tpLone(selObjs()),o=l.find(x=>x.type!=='image'&&x.type!=='text'&&!x.isMask);if(!o||S.pen||drag)return;const c=JSON.stringify([k,o.fill&&o.fill.c,o.fill&&o.fill.t,o.stroke]);if(c===sig)return;sig=c;if(o.fill.t!=='none')S.style.fill=o.fill.c;S.style.noFill=o.fill.t==='none';S.style.sw=o.stroke.on?o.stroke.w:0;if(o.stroke.on)S.style.stroke=o.stroke.c;};
  const _bp=buildProps;buildProps=function(){follow();return _bp.apply(this,arguments);};
  /* 用手畫的才沿用「沒有填色」；指令和範例不受影響 */addEventListener('pointerdown',e=>{S.hand=svg.contains(e.target);},true);addEventListener('pointerup',()=>setTimeout(()=>{S.hand=false;},0));
  /* 形狀工具點一下＝輸入寬高 */
  let t0=null;svg.addEventListener('pointerdown',e=>{t0=/^(rect|ellipse)$/.test(S.tool)&&e.button===0&&!spaceDown?{x:e.clientX,y:e.clientY,p:toDoc(e),k:S.tool,n:uid,alt:e.altKey}:null;},true);
  svg.addEventListener('pointerup',e=>{const q=t0;t0=null;if(!q||Math.hypot(e.clientX-q.x,e.clientY-q.y)>3||!drag||drag.mode!=='create'||!/rect|ellipse/.test(drag.o.type))return;e.stopImmediatePropagation();const o=drag.o;drag=null;S.objs=S.objs.filter(x=>x!==o);render();sizeBox(q);},true);
  function sizeBox(q){document.querySelector('.szDlg')?.remove();const U=unitOf(),L=S.lastSize||[Math.round(S.doc.w/6),Math.round(S.doc.w/6)],d=el('div','szDlg tfDlg');const sr=$('#stage').getBoundingClientRect();
    d.style.cssText='position:fixed;left:'+clamp(q.x+14,sr.left+8,sr.right-240)+'px;top:'+clamp(q.y+14,sr.top+8,sr.bottom-170)+'px;z-index:70;background:var(--panel2);color:var(--tx);border:1px solid var(--line);border-radius:var(--r3,12px);box-shadow:var(--sh3);padding:14px;font-size:13px;width:220px';
    d.innerHTML='<b>'+(q.k==='rect'?'矩形':'橢圓')+'</b>'+['寬','高'].map((t,i)=>'<label style="display:flex;align-items:center;gap:8px;margin:8px 0"><span style="width:24px">'+t+'</span><input type="text" inputmode="decimal" style="flex:1;width:60px"><span style="color:var(--mut);width:30px">'+U+'</span></label>').join('')+'<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class="no">取消</button><button class="ok pri">確定</button></div>';
    document.body.append(d);const I=[...d.querySelectorAll('input')];I.forEach((x,i)=>x.value=unitShow(L[i]));I[0].focus();I[0].select();
    const go=()=>{const w=unitRead(I[0].value),h=unitRead(I[1].value);if(!(w>0&&h>0))return toast('寬和高要大於 0');d.remove();S.lastSize=[w,h];const x=q.p.x-(q.alt?w/2:0),y=q.p.y-(q.alt?h/2:0);S.hand=true;const o=q.k==='rect'?newObj('rect',{x,y,w,h,r:0}):newObj('ellipse',{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2});S.hand=false;S.objs.push(o);S.sel=[o.id];commit();};
    d.querySelector('.ok').onclick=go;d.querySelector('.no').onclick=()=>d.remove();d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go();}else if(e.key==='Escape')d.remove();});}
  try{S.keepStroke=localStorage.getItem('raby_ai_keepstroke')==='1';}catch(e){}
  buildProps();
})();

/* v573 新文字接著用上一段文字的樣式（字型、大小、粗細、字距、行距、斜體、顏色），跟專業軟體一樣。
   tdKeep()：選到一段文字（或改它）時記下來；還是預設樣式的不記，所以標題之後拖段落框仍然是內文大小。換了不同尺寸的檔案就不沿用大小。 */
var TDEF=null;
/* v584 新文字的預設大小：印刷用的檔案取整數點（18 點，不是 18.24 點） */
function txtDef(big){const v=big?Math.max(12,Math.round(S.doc.w/40)):Math.round(S.doc.w/14),p=docPpi();return p>=150?ptRound(v):v;}
function ptRound(v){const p=docPpi();return p>=150?Math.max(6,Math.round(v*72/p))*p/72:Math.round(v);}
/* TDL＝最後選到的文字：在面板直接改大小、顏色不會重畫面板，打新字的時候再看一次它現在的樣子 */
var TDL=null;
function tdKeep(o){if(!o||o.type!=='text')return;TDL=o.id;const d=o.font===FONTS[0][1]&&(o.size===txtDef()&&o.weight==='700'||o.size===txtDef(true)&&o.weight==='400')&&!o.italic&&!o.ls&&!o.lh;if(d&&o.fill&&o.fill.t==='solid'&&o.fill.c===(S.style.text||'#111111'))return;
  TDEF={k:S.doc.w+'x'+S.doc.h+'@'+(S.doc.ppi||96),font:o.font,size:o.size,weight:o.weight,italic:o.italic,ls:o.ls,lh:o.lh,c:o.fill&&o.fill.t==='solid'?o.fill.c:null};}
function tdUse(o){if(TDL&&TDL!==o.id)tdKeep(byId(TDL));const t=TDEF;if(!t)return false;o.font=t.font;o.weight=t.weight;if(t.k===S.doc.w+'x'+S.doc.h+'@'+(S.doc.ppi||96))o.size=t.size;for(const k of['italic','ls','lh'])if(t[k])o[k]=t[k];if(t.c)o.fill={...o.fill,t:'solid',c:t.c};return true;}
(function(){const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const L=selObjs();if(L.length===1)tdKeep(L[0]);}catch(e){}return r;};})();
/* v584 預設外框：印刷用的檔案 1 點（以前是 2 像素＝0.48 點，印出來幾乎看不到）。自己改過粗細就不動 */
(function(){let d0=2;const _f=fit;fit=function(){const r=_f.apply(this,arguments),p=docPpi(),w=p>=150?p/72:2;if(S.style.sw===d0&&w!==d0){S.style.sw=d0=w;const i=$('#oSw');if(i&&document.activeElement!==i)i.value=unitShow(w,'pt');}return r;};})();

/* v573 放照片：放在滑鼠放開的地方（沒有就放目前畫板中間），一次好幾張排成一列、不疊在一起；Alt 拖到形狀上放開＝直接裝進去 */
async function aiPhotos(files,at){const L=[];for(const f of files){try{const href=await new Promise((a,b)=>{const r=new FileReader();r.onload=()=>a(r.result);r.onerror=b;r.readAsDataURL(f);}),im=new Image();await new Promise((a,b)=>{im.onload=a;im.onerror=b;im.src=href;});L.push({f,href,w:im.naturalWidth||300,h:im.naturalHeight||300});}catch(e){toast('打不開 '+f.name);}}
  if(!L.length)return;const B=curBoard()||{},bx=B.x||0,by=B.y||0,bw=B.w||S.doc.w,bh=B.h||S.doc.h,n=L.length,cols=Math.ceil(Math.sqrt(n)),gap=n>1?bw*.02:0,cw=(bw-gap*(cols-1))/cols,rows=Math.ceil(n/cols),ch=(bh-gap*(rows-1))/rows;
  const hit=n===1&&at&&at.alt?[...S.objs].reverse().find(o=>V(o)&&!Lk(o)&&aiShapeOk(o)&&(b=>at.x>=b.x&&at.x<=b.x+b.w&&at.y>=b.y&&at.y<=b.y+b.h)(aabb([o]))):null;const out=[];
  L.forEach((q,i)=>{const k=Math.min(1,cw/q.w,ch/q.h),w=q.w*k,h=q.h*k;let x=bx+(i%cols)*(cw+gap)+(cw-w)/2,y=by+Math.floor(i/cols)*(ch+gap)+(ch-h)/2;if(at&&n===1){x=at.x-w/2;y=at.y-h/2;if(k<1&&w>bw*.98)x=bx+(bw-w)/2;if(k<1&&h>bh*.98)y=by+(bh-h)/2;}const o=newObj('image',{x,y,w,h,href:q.href});o.name=q.f.name;S.objs.push(o);out.push(o);});
  S.sel=out.map(o=>o.id);setTool('select');if(hit){try{aiIntoShape(out[0],hit);return;}catch(e){toast(e.message);}}S._lbl=n>1?'放進 '+n+' 張照片':'放進照片';commit();}
function aiShapeOk(o){return !!o&&!o.om&&(o.type==='rect'||o.type==='ellipse'||o.type==='path'&&(o.subs||[]).length>0&&o.subs.every(q=>q.closed));}
function aiPhotoPair(l){if(!l||l.length!==2)return null;const i=l.find(o=>o.type==='image'&&!o.clipBy),h=l.find(o=>o!==i&&aiShapeOk(o)&&!o.clipBy);return i&&h?[i,h]:null;}
/* 照片裝進形狀：放大到剛好填滿、置中，形狀變成剪裁範圍；形狀裡已經有照片就換掉 */
function aiIntoShape(img,sh){if(!img){const p=aiPhotoPair(selObjs());if(!p)throw new Error('請選一張照片和一個封閉的形狀');[img,sh]=p;}
  const b=aabb([sh]),r=img.w/img.h,w=Math.max(b.w,b.h*r),h=w/r;img.w=w;img.h=h;img.x=b.x+(b.w-w)/2;img.y=b.y+(b.h-h)/2;img.rot=0;
  if(sh.isMask)S.objs=S.objs.filter(o=>o===img||!(o.clipBy===sh.id&&o.type==='image'));
  const g=sh.isMask&&sh.g||uid++;sh.isMask=true;sh.g=g;img.g=g;img.clipBy=sh.id;img.L=sh.L;
  S.objs=S.objs.filter(o=>o!==img);S.objs.splice(S.objs.indexOf(sh),0,img);S.sel=[img.id,sh.id];S._lbl='照片放進形狀';commit();toast('照片裝進形狀了。點兩下可以單獨移動照片');return{image:img.id,shape:sh.id};}
reg('image.intoShape','把照片裝進形狀（自動填滿、只露出形狀裡面；形狀裡原本有照片就換掉）','image（圖片 id）、shape（封閉形狀 id），不給＝選取的一張照片＋一個形狀',a=>{a=a||{};let i=null,h=null;if(a.image!=null||a.shape!=null){i=byId(+a.image);h=byId(+a.shape);if(!i||i.type!=='image')throw new Error('找不到這張照片');if(!aiShapeOk(h))throw new Error('要封閉的形狀');}return{nocommit:true,result:aiIntoShape(i,h)};});
(function(){const m=MENUS.find(m=>m[0]==='物件');if(m){const i=m[1].findIndex(x=>x&&x[0]==='建立剪裁遮色片');m[1].splice(i<0?m[1].length:i,0,['照片放進形狀','',()=>{try{aiIntoShape();}catch(e){toast(e.message);}}]);}})();

/* v574 選字型時先在畫面上看效果（shared/fontpick.js 滑過清單時呼叫） */
(function(){let L=null;const back=()=>L.forEach(q=>{for(const k in q.o)if(!(k in q.c))delete q.o[k];Object.assign(q.o,q.c);});
  window.RABY_FONT_LIVE={text:()=>{const o=selObjs().find(o=>o.type==='text');if(!o)return'';const r=aiRich.sel;return r?String(o.text).slice(r.a,r.b):o.text;},
    begin(){const t=selObjs().filter(o=>o.type==='text'&&!Lk(o));if(!t.length||document.querySelector('.ffPan'))return false;L=t.map(o=>({o,c:{...o}}));L.r=t.length===1?aiRich.sel:null;},
    set(v){if(!L)return;back();if(L.r)aiRich.apply(L[0].o,L.r.a,L.r.b,{font:v});else L.forEach(q=>{q.o.font=v;});render();},end(){if(!L)return;back();L=null;render();}};})();

/* v589 進入群組時，群組外面的東西變淡（知道現在在改哪一組） */
(function(){const st=document.createElement('style');st.textContent='#content.iso [data-id]:not(.gin){opacity:.28!important}';document.head.append(st);const C=document.getElementById('content');let was=null;
  const _r=render;render=function(){const r=_r.apply(this,arguments);if(S.inGrp&&!S.objs.some(o=>o.g===S.inGrp))S.inGrp=null;if(!S.inGrp&&!was)return r;
    if(!S.inGrp){was=null;C.classList.remove('iso');C.querySelectorAll('.gin').forEach(n=>n.classList.remove('gin'));return r;}
    if(was!==S.inGrp){C.querySelectorAll('.gin').forEach(n=>n.classList.remove('gin'));was=S.inGrp;C.classList.add('iso');}
    for(const o of S.objs)if(o.g===was)C.querySelectorAll('[data-id="'+o.id+'"]:not(.gin)').forEach(n=>n.classList.add('gin'));return r;};})();

/* v589 選到路徑文字（整組）時，屬性面板直接給文字的字型、大小、顏色；位置和對齊還是整組一起動 */
(function(){const cut=(P,re)=>{const h=[...P.children].find(n=>n.tagName==='H4'&&re.test(n.textContent));if(!h)return null;const L=[h];let n=h.nextElementSibling;while(n&&n.tagName!=='H4'){L.push(n);n=n.nextElementSibling;}return L;};
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments),all=S.sel;if(all.length!==2)return r;const l=selObjs(),t=tpLone(l);if(l.length!==2||t.length!==1||t[0].type!=='text')return r;
    const P=$('#props'),R=[/^位置與大小/,/^對齊/],keep=R.map(q=>cut(P,q));keep.forEach(L=>L&&L.forEach(n=>n.remove()));
    try{S.sel=[t[0].id];_bp.apply(this,arguments);}finally{S.sel=all;}
    R.forEach((q,i)=>{const L=cut(P,q);if(!L||!keep[i])return;L[0].before(...keep[i]);L.forEach(n=>n.remove());});return r;};})();
/* v627 手機：圖層面板收著的時候不重建清單，打開才建（每做一個動作都重建，東西多時會頓） */
(function(){const B=$('#layers');if(!B||!B.checkVisibility||!window.IntersectionObserver)return;const _b=buildLayers;let wait=false;const see=()=>B.parentElement.checkVisibility();
  buildLayers=function(){if(document.body.classList.contains('ph')&&!see()){wait=true;$('#lcount').textContent=S.objs.length+' 個';normLayers();return;}wait=false;return _b.apply(this,arguments);};
  new IntersectionObserver(()=>{if(wait&&see())buildLayers();}).observe(B.parentElement);})();

/* v639：左邊工具列每顆按鈕都要有按鍵小標（打開「在按鈕上顯示快捷鍵」時看得到）。後來才加的工具（套索、魔術棒、曲線、符號噴灑…）只寫在提示文字裡，這裡從提示文字補上 */
addEventListener('load',()=>setTimeout(()=>{document.querySelectorAll('#tools button').forEach(b=>{if(b.querySelector('.kb'))return;const m=/[（(]((?:Shift\+|Ctrl\+|Alt\+)*[A-Za-z0-9`\\\[\]\-+=\/])[)）]/.exec(b.title||b.getAttribute('aria-label')||'');if(!m)return;const i=document.createElement('i');i.className='kb';i.textContent=m[1];b.append(i);});},300));

/* v641：Ctrl+U 智慧參考線開關（跟 Illustrator 一樣）：關掉後拖物件不會自動靠齊其他物件的邊和中心 */
addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey)return;if((window.rabyKey?rabyKey(e):e.key)!=='u')return;const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||ae.isContentEditable)||document.querySelector('dialog[open]'))return;
  e.preventDefault();e.stopImmediatePropagation();S.noSmart=!S.noSmart;try{localStorage.setItem('raby-ai-nosmart',S.noSmart?'1':'0');}catch(x){}toast(S.noSmart?'智慧參考線關（拖曳不自動靠齊，Ctrl+U 打開）':'智慧參考線開（拖曳會靠齊其他物件）');},true);
try{S.noSmart=localStorage.getItem('raby-ai-nosmart')==='1';}catch(x){}
if(window.RABY_KEYS)RABY_KEYS.push(['Ctrl+U','智慧參考線開關（拖曳時靠齊其他物件）']);
