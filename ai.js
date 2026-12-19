'use strict';
const $=s=>document.querySelector(s),NS='http://www.w3.org/2000/svg';
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const sv=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const R=v=>Math.round(v*100)/100;
const rad=d=>d*Math.PI/180;
const rotP=(x,y,cx,cy,a)=>{const c=Math.cos(a),s=Math.sin(a);x-=cx;y-=cy;return[cx+x*c-y*s,cy+x*s+y*c];};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2200);}

/* ---------- 狀態 ---------- */
const S={doc:{w:1080,h:1080,bg:'#ffffff',bgOn:true},objs:[],sel:[],tool:'select',zoom:1,panX:0,panY:0,
  style:{fill:'#ff9a3d',stroke:'#1b1c20',sw:2},sides:5,star:false,grid:false,snap:false,gs:20,edit:null,node:null,pen:null};
let uid=1,hist=[],hi=-1,clip=[],spaceDown=false,mouse={x:0,y:0},drag=null,marq=null,guides=[];
const SH0=()=>({on:false,dx:0,dy:6,blur:8,c:'#000000',a:.4});
const svg=$('#svg'),world=$('#world'),content=$('#content'),overlay=$('#overlay'),defs=$('#defs');
const els=new Map(),tboxes=new Map();
const FONTS=[['黑體','"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'],['明體','"Noto Serif TC","PMingLiU","Songti TC",serif'],['標楷體','"DFKai-SB","BiauKai","Kaiti TC",serif'],['Arial','Arial,sans-serif'],['Arial Black','"Arial Black",sans-serif'],['Impact','Impact,sans-serif'],['Georgia','Georgia,serif'],['Courier New','"Courier New",monospace']];
const PRESETS=[['Logo 正方 1000×1000',1000,1000],['IG 貼文 1080×1080',1080,1080],['限動 1080×1920',1080,1920],['FB 廣告 1200×628',1200,628],['名片 1063×650',1063,650],['A4 直式 2480×3508',2480,3508],['官網橫幅 1920×800',1920,800]];
const ICON={"text": "<path d=\"M5 5.5V4h10v1.5M10 4v12M7.5 16h5\"/>", "rect": "<rect x=\"3.5\" y=\"5\" width=\"13\" height=\"10\" rx=\"1\"/>", "ellipse": "<ellipse cx=\"10\" cy=\"10\" rx=\"6.5\" ry=\"5.5\"/>", "pick": "<path d=\"M11 6l3 3M12.8 4.2a1.9 1.9 0 013 3L13.5 9.5l-3-3zM10.5 7.5L4.5 13.5 4 16l2.5-.5 6-6\"/>", "hand": "<path d=\"M6.5 10.5V5.2a1.1 1.1 0 012.2 0V9.5 4.2a1.1 1.1 0 012.2 0V9.5 5a1.1 1.1 0 012.2 0v5-2.3a1.1 1.1 0 012.2 0V13a5 5 0 01-5 5h-.8c-1.8 0-2.9-.8-3.8-2.2L3.3 12.3a1.05 1.05 0 011.7-1.2l1.5 1.9\"/>", "select": "<path d=\"M4.5 3l11 7.2-4.7.9 2.7 5.2-1.9 1-2.7-5.2-3.4 3.2z\" fill=\"currentColor\" stroke=\"none\"/>", "direct": "<path d=\"M4.5 3l11 7.2-4.7.9 2.7 5.2-1.9 1-2.7-5.2-3.4 3.2z\"/>", "pen": "<path d=\"M10 2.5l4.5 8.5-1.8 4.5H7.3L5.5 11zM10 2.5V10M7 17.5h6\"/><circle cx=\"10\" cy=\"11.2\" r=\"1.2\"/>", "pencil": "<path d=\"M3.5 16.5l1-4.2L13.3 3.5a1.4 1.4 0 012 0l1.2 1.2a1.4 1.4 0 010 2L7.7 15.5zM12 4.8l3.2 3.2M4.5 12.3l3.2 3.2\"/>", "line": "<path d=\"M4 16L16 4\"/><circle cx=\"4\" cy=\"16\" r=\"1.3\" fill=\"currentColor\"/><circle cx=\"16\" cy=\"4\" r=\"1.3\" fill=\"currentColor\"/>", "poly": "<path d=\"M10 2.8l6.8 5-2.6 8H5.8l-2.6-8z\"/>"};
const LABEL={select:'選取',direct:'錨點',pen:'鋼筆',pencil:'鉛筆',rect:'矩形',ellipse:'橢圓',line:'線段',poly:'多邊形',text:'文字',pick:'吸色',hand:'平移'};
const TOOLS=[['select','選','選取 (V)'],['direct','點','直接選取，編輯錨點 (A)'],['pen','鋼','鋼筆 (P)'],['pencil','鉛','鉛筆 (N)'],['rect','矩','矩形 (M)'],['ellipse','圓','橢圓 (L)'],['line','線','線段 (\\)'],['poly','多','多邊形／星形'],['text','字','文字 (T)'],['pick','吸','滴管 (I)'],['hand','手','手形 (H)']];
const HINTS={select:'點選物件；拖曳空白處框選；Shift 加選',direct:'點路徑顯示錨點，拖曳錨點或把手；雙擊線段加錨點',pen:'點一下＝尖角，按住拖曳＝曲線；點回起點封閉，Enter 結束',pencil:'按住拖曳自由畫線，放開後自動平滑',rect:'拖曳畫矩形，Shift 正方形',ellipse:'拖曳畫橢圓，Shift 正圓',line:'拖曳畫線，Shift 鎖定 45°',poly:'從中心往外拖曳；上方可改邊數或切換星形',text:'點畫面新增文字，右側改內容',pick:'點物件吸取填色與外框，套到目前選取的物件',hand:'拖曳平移畫面'};

const byId=id=>S.objs.find(o=>o.id===id);
const selObjs=()=>S.objs.filter(o=>S.sel.includes(o.id));
const cloneNode=n=>({...n});
const clone=o=>({...o,fill:{...o.fill},stroke:{...o.stroke},sh:o.sh?{...o.sh}:SH0(),blend:o.blend||'normal',subs:o.subs?o.subs.map(s=>({closed:s.closed,nodes:s.nodes.map(cloneNode)})):undefined});
const N=(x,y)=>({x,y,ix:x,iy:y,ox:x,oy:y,t:'c'});
const mapNode=(n,f)=>{const[a,b]=f(n.x,n.y),[c,d]=f(n.ix,n.iy),[e,g]=f(n.ox,n.oy);return{x:a,y:b,ix:c,iy:d,ox:e,oy:g,t:n.t};};
function mapSubs(o,src,f){o.subs=src.subs.map(s=>({closed:s.closed,nodes:s.nodes.map(n=>mapNode(n,f))}));}
function newObj(type,o){const NAMES={rect:'矩形',ellipse:'橢圓',path:'路徑',text:'文字',image:'圖片'};const id=uid++;
  return Object.assign({id,name:NAMES[type]+' '+id,type,rot:0,opacity:1,visible:true,locked:false,
    fill:{t:'solid',c:S.style.fill,c2:'#ffffff',a:0},stroke:{on:S.style.sw>0,c:S.style.stroke,w:S.style.sw||1,dash:'',cap:'round',join:'round'}},o);}

/* ---------- 歷史 ---------- */
function commit(){hist=hist.slice(0,hi+1);hist.push({doc:{...S.doc},sel:[...S.sel],objs:S.objs.map(clone)});if(hist.length>80)hist.shift();hi=hist.length-1;render();buildLayers();buildProps();}
function restore(i){const h=hist[i];if(!h)return;hi=i;S.doc={...h.doc};S.objs=h.objs.map(clone);S.sel=[...h.sel];S.pen=null;S.node=null;if(S.edit&&!byId(S.edit))S.edit=null;render();buildLayers();buildProps();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};

/* ---------- 幾何 ---------- */
function subD(s){const n=s.nodes;if(!n.length)return'';let d=`M${R(n[0].x)} ${R(n[0].y)}`;
  const seg=(a,b)=>(a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y)?`L${R(b.x)} ${R(b.y)}`:`C${R(a.ox)} ${R(a.oy)} ${R(b.ix)} ${R(b.iy)} ${R(b.x)} ${R(b.y)}`;
  for(let i=1;i<n.length;i++)d+=seg(n[i-1],n[i]);if(s.closed&&n.length>1)d+=seg(n[n.length-1],n[0])+'Z';return d;}
const pathD=o=>o.subs.map(subD).join('');
const bez=(a,b,t)=>{const m=1-t;return[m*m*m*a.x+3*m*m*t*a.ox+3*m*t*t*b.ix+t*t*t*b.x,m*m*m*a.y+3*m*m*t*a.oy+3*m*t*t*b.iy+t*t*t*b.y];};
function segs(s){const r=[],n=s.nodes;for(let i=0;i<n.length-1;i++)r.push([i,i+1]);if(s.closed&&n.length>1)r.push([n.length-1,0]);return r;}
function samplePath(o,k=16){const pts=[];o.subs.forEach((s,si)=>{if(s.nodes.length===1)pts.push({x:s.nodes[0].x,y:s.nodes[0].y,si,a:0,t:0});segs(s).forEach(([a,b])=>{for(let i=0;i<=k;i++){const[x,y]=bez(s.nodes[a],s.nodes[b],i/k);pts.push({x,y,si,a,b,t:i/k});}});});return pts;}
function pathBox(o){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of samplePath(o)){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}if(x0>x1)return{x:0,y:0,width:0,height:0};return{x:x0,y:y0,width:x1-x0,height:y1-y0};}
function boxOf(o){
  if(o.type==='rect'||o.type==='image')return{cx:o.x+o.w/2,cy:o.y+o.h/2,w:o.w,h:o.h,rot:o.rot};
  if(o.type==='ellipse')return{cx:o.cx,cy:o.cy,w:o.rx*2,h:o.ry*2,rot:o.rot};
  const b=o.type==='path'?pathBox(o):(tboxes.get(o.id)||{x:o.x,y:o.y-o.size,width:o.size*2,height:o.size*1.2});
  return{cx:b.x+b.width/2,cy:b.y+b.height/2,w:b.width,h:b.height,rot:o.type==='text'?o.rot:0};}
function corners(b){const a=rad(b.rot);return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([hx,hy])=>rotP(b.cx+hx*b.w/2,b.cy+hy*b.h/2,b.cx,b.cy,a));}
function aabb(list){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const o of list)for(const[x,y]of corners(boxOf(o))){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return{x:x0,y:y0,w:x1-x0,h:y1-y0};}
function translate(o,src,dx,dy){if(o.type==='ellipse'){o.cx=src.cx+dx;o.cy=src.cy+dy;}else if(o.type==='path')mapSubs(o,src,(x,y)=>[x+dx,y+dy]);else{o.x=src.x+dx;o.y=src.y+dy;}}
function scaleAbout(o,src,b0,px,py,s){const cx=px+(b0.cx-px)*s,cy=py+(b0.cy-py)*s;
  if(o.type==='rect'||o.type==='image'){o.w=src.w*s;o.h=src.h*s;o.x=cx-o.w/2;o.y=cy-o.h/2;if(o.type==='rect')o.r=src.r*s;}
  else if(o.type==='ellipse'){o.cx=cx;o.cy=cy;o.rx=src.rx*s;o.ry=src.ry*s;}
  else if(o.type==='path')mapSubs(o,src,(x,y)=>[px+(x-px)*s,py+(y-py)*s]);
  else{o.size=src.size*s;o.x=cx+(src.x-b0.cx)*s;o.y=cy+(src.y-b0.cy)*s;}}
function rotateAbout(o,src,b0,px,py,deg){const a=rad(deg);
  if(o.type==='path'){mapSubs(o,src,(x,y)=>rotP(x,y,px,py,a));return;}
  const[cx,cy]=rotP(b0.cx,b0.cy,px,py,a),dx=cx-b0.cx,dy=cy-b0.cy;
  if(o.type==='ellipse'){o.cx=src.cx+dx;o.cy=src.cy+dy;}else{o.x=src.x+dx;o.y=src.y+dy;}o.rot=src.rot+deg;}
function setBox(o,src,b0,nb){
  if(o.type==='rect'||o.type==='image'){o.w=nb.w;o.h=nb.h;o.x=nb.cx-nb.w/2;o.y=nb.cy-nb.h/2;}
  else if(o.type==='ellipse'){o.cx=nb.cx;o.cy=nb.cy;o.rx=nb.w/2;o.ry=nb.h/2;}
  else if(o.type==='path'){const sx=b0.w>1e-6?nb.w/b0.w:1,sy=b0.h>1e-6?nb.h/b0.h:1;mapSubs(o,src,(x,y)=>[nb.cx+(x-b0.cx)*sx,nb.cy+(y-b0.cy)*sy]);}
  else{const s=b0.h>1e-6?nb.h/b0.h:1;o.size=src.size*s;o.x=nb.cx+(src.x-b0.cx)*s;o.y=nb.cy+(src.y-b0.cy)*s;}}
function toPath(o){if(o.type!=='rect'&&o.type!=='ellipse')return o;const K=.5522847,a=rad(o.rot);let nodes;
  if(o.type==='ellipse'){const{cx,cy,rx,ry}=o;nodes=[{x:cx,y:cy-ry,ix:cx-rx*K,iy:cy-ry,ox:cx+rx*K,oy:cy-ry},{x:cx+rx,y:cy,ix:cx+rx,iy:cy-ry*K,ox:cx+rx,oy:cy+ry*K},{x:cx,y:cy+ry,ix:cx+rx*K,iy:cy+ry,ox:cx-rx*K,oy:cy+ry},{x:cx-rx,y:cy,ix:cx-rx,iy:cy+ry*K,ox:cx-rx,oy:cy-ry*K}].map(n=>({...n,t:'s'}));}
  else{const{x,y,w,h}=o,r=clamp(o.r||0,0,Math.min(w,h)/2);
    if(r<.01)nodes=[N(x,y),N(x+w,y),N(x+w,y+h),N(x,y+h)];
    else{const k=r*(1-K);nodes=[[x+r,y,x+k,y,0],[x+w-r,y,0,x+w-k,y],[x+w,y+r,x+w,y+k,0],[x+w,y+h-r,0,x+w,y+h-k],[x+w-r,y+h,x+w-k,y+h,0],[x+r,y+h,0,x+k,y+h],[x,y+h-r,x,y+h-k,0],[x,y+r,0,x,y+k]]
      .map(q=>{const n=N(q[0],q[1]);if(q[4]===0){n.ix=q[2];n.iy=q[3];}else{n.ox=q[3];n.oy=q[4];}return n;});}}
  const b=boxOf(o),p={...o,type:'path',rot:0,subs:[{closed:true,nodes}]};delete p.w;delete p.h;delete p.r;delete p.rx;delete p.ry;delete p.cx;delete p.cy;
  if(o.rot)mapSubs(p,p,(px,py)=>rotP(px,py,b.cx,b.cy,a));return p;}

/* ---------- 繪製 ---------- */
function paint(o){if(o.type==='image')return{opacity:o.opacity};
  const a={fill:o.fill.t==='none'?'none':o.fill.t==='solid'?o.fill.c:`url(#g${o.id})`,stroke:o.stroke.on?o.stroke.c:'none'};
  if(o.stroke.on){a['stroke-width']=R(o.stroke.w);a['stroke-linecap']=o.stroke.cap;a['stroke-linejoin']=o.stroke.join;if(o.stroke.dash)a['stroke-dasharray']=o.stroke.dash.split(',').map(v=>R(v*o.stroke.w)).join(' ');}
  if(o.opacity<1)a.opacity=o.opacity;return a;}
function spec(o){const a=paint(o),b=boxOf(o),tr=o.rot?`rotate(${R(o.rot)} ${R(b.cx)} ${R(b.cy)})`:null;
  if(o.type==='rect')Object.assign(a,{x:R(o.x),y:R(o.y),width:R(o.w),height:R(o.h),rx:R(clamp(o.r||0,0,Math.min(o.w,o.h)/2))});
  else if(o.type==='ellipse')Object.assign(a,{cx:R(o.cx),cy:R(o.cy),rx:R(o.rx),ry:R(o.ry)});
  else if(o.type==='path'){a.d=pathD(o);if(o.subs.length>1)a['fill-rule']='evenodd';}
  else if(o.type==='image')Object.assign(a,{x:R(o.x),y:R(o.y),width:R(o.w),height:R(o.h),preserveAspectRatio:'none'});
  else Object.assign(a,{x:R(o.x),y:R(o.y),'font-family':o.font,'font-size':R(o.size),'font-weight':o.weight,'text-anchor':o.anchor,'paint-order':'stroke','xml:space':'preserve'});
  if(o.blend&&o.blend!=='normal')a.style='mix-blend-mode:'+o.blend;if(o.sh&&o.sh.on)a.filter=`url(#s${o.id})`;
  if(tr)a.transform=tr;return{tag:o.type,a};}
function gradDefs(){const st=o=>`<stop offset="0" stop-color="${o.fill.c}"/><stop offset="1" stop-color="${o.fill.c2}"/>`;
  return S.objs.filter(o=>o.visible).map(o=>(o.type!=='image'&&o.fill.t==='lin'?`<linearGradient id="g${o.id}" gradientTransform="rotate(${R(o.fill.a)} .5 .5)">${st(o)}</linearGradient>`:o.type!=='image'&&o.fill.t==='rad'?`<radialGradient id="g${o.id}">${st(o)}</radialGradient>`:'')+
    (o.sh&&o.sh.on?`<filter id="s${o.id}" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="${R(o.sh.dx)}" dy="${R(o.sh.dy)}" stdDeviation="${R(o.sh.blur/2)}" flood-color="${o.sh.c}" flood-opacity="${o.sh.a}"/></filter>`:'')).join('');}
function render(){
  world.setAttribute('transform',`translate(${S.panX} ${S.panY}) scale(${S.zoom})`);
  const bd=$('#board');bd.setAttribute('width',S.doc.w);bd.setAttribute('height',S.doc.h);bd.setAttribute('fill',S.doc.bgOn?S.doc.bg:'#ffffff');bd.setAttribute('fill-opacity',S.doc.bgOn?1:.12);
  const be=$('#boardEdge');be.setAttribute('width',S.doc.w);be.setAttribute('height',S.doc.h);be.setAttribute('stroke-width',1/S.zoom);
  const gr=$('#gridRect');gr.setAttribute('width',S.doc.w);gr.setAttribute('height',S.doc.h);gr.setAttribute('display',S.grid?'':'none');
  const gp=$('#gridPat');gp.setAttribute('width',S.gs);gp.setAttribute('height',S.gs);gp.firstElementChild.setAttribute('d',`M${S.gs} 0H0V${S.gs}`);gp.firstElementChild.setAttribute('stroke-width',1/S.zoom);
  defs.innerHTML=gradDefs();
  const live=new Set();
  for(const o of S.objs){live.add(o.id);const{tag,a}=spec(o);let e=els.get(o.id);
    if(!e||e.tagName!==tag){if(e)e.remove();e=sv(tag,{'data-id':o.id});els.set(o.id,e);}
    for(const at of[...e.attributes])if(!(at.name in a)&&at.name!=='data-id'&&at.name!=='href'&&at.name!=='pointer-events')e.removeAttribute(at.name);
    for(const k in a)if(e.getAttribute(k)!==String(a[k]))e.setAttribute(k,a[k]);
    e.setAttribute('pointer-events',o.locked?'none':o.type==='path'?'visiblePainted':'all');e.style.display=o.visible?'':'none';
    if(o.type==='image'&&e.getAttribute('href')!==o.href)e.setAttribute('href',o.href);
    if(o.type==='text'){const lines=o.text.split('\n');if(e._t!==o.text+'|'+o.x+'|'+o.size){e.textContent='';lines.forEach((s,i)=>{const t=sv('tspan',{x:R(o.x),dy:i?R(o.size*1.25):0});t.textContent=s||' ';e.append(t);});e._t=o.text+'|'+o.x+'|'+o.size;}}
    content.append(e);
    if(o.type==='text'&&o.visible){e.removeAttribute('transform');const b=e.getBBox();tboxes.set(o.id,{x:b.x,y:b.y,width:b.width,height:b.height});if(o.rot)e.setAttribute('transform',`rotate(${R(o.rot)} ${R(b.x+b.width/2)} ${R(b.y+b.height/2)})`);}
  }
  for(const[id,e]of els)if(!live.has(id)){e.remove();els.delete(id);tboxes.delete(id);}
  drawOverlay();
  $('#sZoom').textContent=Math.round(S.zoom*100)+'%';$('#sDoc').textContent=`${S.doc.w} × ${S.doc.h} px`;
}
function drawOverlay(){overlay.textContent='';const u=1/S.zoom,C='#4da3ff';
  guides.forEach(g=>overlay.append(sv('line',g.x!=null?{x1:g.x,y1:-1e5,x2:g.x,y2:1e5,stroke:'#ff3dc8','stroke-width':u,'pointer-events':'none'}:{x1:-1e5,y1:g.y,x2:1e5,y2:g.y,stroke:'#ff3dc8','stroke-width':u,'pointer-events':'none'})));
  const hsq=(x,y,h)=>overlay.append(sv('rect',{x:x-4*u,y:y-4*u,width:8*u,height:8*u,fill:'#fff',stroke:C,'stroke-width':1.5*u,'data-h':h}));
  const list=selObjs().filter(o=>o.visible);
  if(S.tool==='select'&&list.length===1){const o=list[0],b=boxOf(o),a=rad(b.rot),c=corners(b);
    overlay.append(sv('polygon',{points:c.map(p=>p.join(',')).join(' '),fill:'none',stroke:C,'stroke-width':1.2*u,'pointer-events':'none'}));
    if(!o.locked){const[tx,ty]=rotP(b.cx,b.cy-b.h/2,b.cx,b.cy,a),[rx,ry]=rotP(b.cx,b.cy-b.h/2-26*u,b.cx,b.cy,a);
      overlay.append(sv('line',{x1:tx,y1:ty,x2:rx,y2:ry,stroke:C,'stroke-width':1.2*u,'pointer-events':'none'}));
      overlay.append(sv('circle',{cx:rx,cy:ry,r:5*u,fill:'#fff',stroke:C,'stroke-width':1.5*u,'data-h':'rot'}));
      [[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]].forEach(([hx,hy])=>{const[x,y]=rotP(b.cx+hx*b.w/2,b.cy+hy*b.h/2,b.cx,b.cy,a);hsq(x,y,hx+','+hy);});}}
  else if(S.tool==='select'&&list.length>1){const b=aabb(list);overlay.append(sv('rect',{x:b.x,y:b.y,width:b.w,height:b.h,fill:'none',stroke:C,'stroke-width':1.2*u,'stroke-dasharray':`${4*u} ${3*u}`,'pointer-events':'none'}));
    overlay.append(sv('line',{x1:b.x+b.w/2,y1:b.y,x2:b.x+b.w/2,y2:b.y-26*u,stroke:C,'stroke-width':1.2*u,'pointer-events':'none'}));
    overlay.append(sv('circle',{cx:b.x+b.w/2,cy:b.y-26*u,r:5*u,fill:'#fff',stroke:C,'stroke-width':1.5*u,'data-h':'mrot'}));
    [[0,0],[1,0],[1,1],[0,1]].forEach(([i,j],k)=>hsq(b.x+i*b.w,b.y+j*b.h,'m'+k));}
  else if(list.length&&S.tool!=='direct'&&S.tool!=='pen'){for(const o of list)overlay.append(sv('polygon',{points:corners(boxOf(o)).map(p=>p.join(',')).join(' '),fill:'none',stroke:C,'stroke-width':u,'stroke-dasharray':`${3*u} ${3*u}`,'pointer-events':'none'}));}
  const ep=(S.tool==='direct'&&byId(S.edit))||(S.pen&&byId(S.pen));
  if(ep&&ep.type==='path'){overlay.append(sv('path',{d:pathD(ep),fill:'none',stroke:C,'stroke-width':u,'pointer-events':'none'}));
    ep.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{const on=S.node&&S.node.si===si&&S.node.ni===ni;
      if(on||S.pen){[['i',n.ix,n.iy],['o',n.ox,n.oy]].forEach(([w,hx,hy])=>{if(hx===n.x&&hy===n.y)return;overlay.append(sv('line',{x1:n.x,y1:n.y,x2:hx,y2:hy,stroke:C,'stroke-width':u,'pointer-events':'none'}));overlay.append(sv('circle',{cx:hx,cy:hy,r:4*u,fill:C,stroke:'#fff','stroke-width':u,'data-hd':`${si},${ni},${w}`}));});}
      overlay.append(sv('rect',{x:n.x-4*u,y:n.y-4*u,width:8*u,height:8*u,fill:on?C:'#fff',stroke:C,'stroke-width':1.5*u,'data-n':`${si},${ni}`}));}));
    if(S.pen&&!drag){const s=ep.subs[0],l=s.nodes[s.nodes.length-1];if(l)overlay.append(sv('path',{d:`M${l.x} ${l.y}C${l.ox} ${l.oy} ${mouse.x} ${mouse.y} ${mouse.x} ${mouse.y}`,fill:'none',stroke:C,'stroke-width':u,'stroke-dasharray':`${4*u} ${3*u}`,'pointer-events':'none'}));}}
  if(marq)overlay.append(sv('rect',{x:marq.x,y:marq.y,width:marq.w,height:marq.h,fill:'#4da3ff22',stroke:C,'stroke-width':u,'pointer-events':'none'}));
}
function fit(){const r=$('#stage').getBoundingClientRect();S.zoom=clamp(Math.min((r.width-80)/S.doc.w,(r.height-80)/S.doc.h),.02,64);S.panX=(r.width-S.doc.w*S.zoom)/2;S.panY=(r.height-S.doc.h*S.zoom)/2;render();}
function toDoc(e){const r=svg.getBoundingClientRect();return{x:(e.clientX-r.left-S.panX)/S.zoom,y:(e.clientY-r.top-S.panY)/S.zoom};}
const snapP=p=>S.snap?{x:Math.round(p.x/S.gs)*S.gs,y:Math.round(p.y/S.gs)*S.gs}:p;

/* ---------- 物件清單 ---------- */
function setSel(ids){S.sel=ids;S.node=null;render();buildLayers();buildProps();}
function buildLayers(){const box=$('#layers');box.textContent='';$('#lcount').textContent=S.objs.length+' 個';
  for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i],r=el('div','layer'+(S.sel.includes(o.id)?' on':'')+(o.visible?'':' off'));r.draggable=true;
    const eye=el('span','eye',o.visible?'●':'○');eye.onclick=e=>{e.stopPropagation();o.visible=!o.visible;commit();};
    const tp=el('span','tp',({rect:'矩',ellipse:'圓',path:'徑',text:'字',image:'圖'})[o.type]);
    const nm=el('span','nm',o.name);nm.ondblclick=()=>{const v=prompt('物件名稱',o.name);if(v){o.name=v;commit();}};
    const lk=el('span','lock',o.locked?'鎖':'·');lk.onclick=e=>{e.stopPropagation();o.locked=!o.locked;commit();};
    r.append(eye,tp,nm,lk);r.onclick=e=>setSel(e.shiftKey?(S.sel.includes(o.id)?S.sel.filter(x=>x!==o.id):[...S.sel,o.id]):[o.id]);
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
function duplicate(list,off=20){const ns=[];for(const o of list){const n=clone(o);n.id=uid++;n.name=o.name+' 複本';translate(n,clone(n),off,off);S.objs.push(n);ns.push(n);}regroup(ns);S.sel=ns.map(n=>n.id);commit();}
/* 布林運算：把曲線攤成折線後做多邊形運算 */
function flat(o){const p=toPath(clone(o));if(p.type!=='path'||p.subs.length!==1||p.subs[0].nodes.length<3)return null;const n=p.subs[0].nodes,pts=[];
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
function boolOp(op){const list=selObjs();if(list.length!==2)return toast('請剛好選 2 個形狀（下層是主體，上層是用來運算的）');const A=flat(list[0]),B=flat(list[1]);if(!A||!B)return toast('只支援單一封閉形狀，文字、圖片、複合路徑不能運算');
  const res=polyBool(A,B,op);if(!res.length)return toast('運算後沒有剩下任何形狀');const base=toPath(clone(list[0]));base.rot=0;delete base.g;
  base.subs=res.map(pts=>({closed:true,nodes:simplifyClosed(pts,.02).map(p=>N(p.x,p.y))})).filter(x=>x.nodes.length>2);
  S.objs=S.objs.filter(o=>o!==list[1]).map(o=>o===list[0]?base:o);S.sel=[base.id];S.edit=null;commit();}
function simplifyClosed(pts,tol){if(pts.length<4)return pts;let m=1,md=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i].x-pts[0].x,pts[i].y-pts[0].y);if(d>md){md=d;m=i;}}return simplify(pts.slice(0,m+1),tol).slice(0,-1).concat(simplify(pts.slice(m).concat([pts[0]]),tol).slice(0,-1));}
function snapTargets(list){const xs=[0,S.doc.w/2,S.doc.w],ys=[0,S.doc.h/2,S.doc.h];S.objs.filter(o=>o.visible&&!list.includes(o)).slice(-60).forEach(o=>{const b=aabb([o]);xs.push(b.x,b.x+b.w/2,b.x+b.w);ys.push(b.y,b.y+b.h/2,b.y+b.h);});return{xs,ys};}
function delSel(){if(!S.sel.length)return;S.objs=S.objs.filter(o=>!S.sel.includes(o.id));S.sel=[];S.edit=null;S.node=null;commit();}
function alignSel(m){const list=selObjs();if(!list.length)return;const ref=list.length>1?aabb(list):{x:0,y:0,w:S.doc.w,h:S.doc.h};
  for(const o of list){const b=aabb([o]),src=clone(o);let dx=0,dy=0;if(m==='l')dx=ref.x-b.x;if(m==='c')dx=ref.x+ref.w/2-(b.x+b.w/2);if(m==='r')dx=ref.x+ref.w-(b.x+b.w);if(m==='t')dy=ref.y-b.y;if(m==='m')dy=ref.y+ref.h/2-(b.y+b.h/2);if(m==='b')dy=ref.y+ref.h-(b.y+b.h);translate(o,src,dx,dy);}commit();}
function distribute(ax){const list=selObjs();if(list.length<3)return toast('要選 3 個以上才能平均分布');const it=list.map(o=>({o,b:aabb([o])})).sort((p,q)=>ax==='h'?p.b.x-q.b.x:p.b.y-q.b.y);
  const k=ax==='h'?'x':'y',s=ax==='h'?'w':'h',first=it[0].b[k]+it[0].b[s]/2,last=it[it.length-1].b[k]+it[it.length-1].b[s]/2;
  it.forEach((t,i)=>{const want=first+(last-first)*i/(it.length-1),d=want-(t.b[k]+t.b[s]/2);translate(t.o,clone(t.o),ax==='h'?d:0,ax==='h'?0:d);});commit();}
function convertSel(){let n=0;S.objs=S.objs.map(o=>{if(S.sel.includes(o.id)&&(o.type==='rect'||o.type==='ellipse')){n++;return toPath(o);}return o;});if(n)commit();return n;}
function compound(){const list=selObjs().map(o=>toPath(o)).filter(o=>o.type==='path');if(list.length<2)return toast('請選 2 個以上的形狀或路徑');const base=list[0];base.subs=list.flatMap(o=>o.subs);
  const ids=list.map(o=>o.id);S.objs=S.objs.filter(o=>!ids.includes(o.id)||o.id===base.id).map(o=>o.id===base.id?base:o);S.sel=[base.id];commit();toast('已合併成複合路徑，重疊處會鏤空');}
function release(){const o=selObjs()[0];if(!o||o.type!=='path'||o.subs.length<2)return toast('這不是複合路徑');const i=S.objs.indexOf(o),parts=o.subs.map(s=>{const n=clone(o);n.id=uid++;n.name='路徑 '+n.id;n.subs=[s];return n;});S.objs.splice(i,1,...parts);S.sel=parts.map(p=>p.id);commit();}

/* ---------- 屬性面板 ---------- */
let upd=[];
function refreshProps(){upd.forEach(f=>f());}
function uiRow(label,...e){const d=el('div','row');d.append(el('label','',label),...e);return d;}
function uiNum(get,set,o={}){const i=el('input');i.type='number';if(o.min!=null)i.min=o.min;i.step=o.step||1;i.oninput=()=>{const v=parseFloat(i.value);if(!isNaN(v)){set(v);render();}};i.onchange=()=>commit();upd.push(()=>{if(document.activeElement!==i)i.value=R(get());});return i;}
function uiRange(get,set,min,max,step){const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const i=el('input');i.type='range';i.min=min;i.max=max;i.step=step||1;const v=el('span','val');
  i.oninput=()=>{set(parseFloat(i.value));v.textContent=i.value;render();};i.onchange=()=>commit();upd.push(()=>{i.value=get();v.textContent=R(get());});w.append(i,v);return w;}
function uiColor(get,set){const i=el('input');i.type='color';i.oninput=()=>{set(i.value);render();};i.onchange=()=>commit();upd.push(()=>{i.value=get();});return i;}
function uiSelect(get,set,opts){const s=el('select');opts.forEach(([v,t])=>s.append(new Option(t,v)));s.onchange=()=>{set(s.value);commit();};upd.push(()=>{s.value=get();});return s;}
function uiCheck(get,set,txt){const w=el('label');w.style.cssText='width:auto;color:var(--tx);display:flex;gap:4px;align-items:center';const i=el('input');i.type='checkbox';i.onchange=()=>{set(i.checked);commit();};upd.push(()=>{i.checked=!!get();});w.append(i,txt||'');return w;}
function uiBtn(txt,fn,title){const b=el('button','',txt);b.onclick=fn;if(title)b.title=title;return b;}
function buildProps(){const P=$('#props');P.textContent='';upd=[];const list=selObjs(),o=list[0];
  if(!o){P.append(el('h4','','畫板'));P.append(uiRow('尺寸',uiNum(()=>S.doc.w,v=>S.doc.w=Math.max(1,Math.round(v)),{min:1}),uiNum(()=>S.doc.h,v=>S.doc.h=Math.max(1,Math.round(v)),{min:1})));
    P.append(uiRow('背景',uiColor(()=>S.doc.bg,v=>S.doc.bg=v),uiCheck(()=>!S.doc.bgOn,v=>S.doc.bgOn=!v,'透明')));
    const t=el('p','','沒有選取物件。用左邊的工具開始畫，或匯入 SVG。');t.style.color='var(--mut)';P.append(t);refreshProps();return;}
  list.forEach(x=>{x.sh=x.sh||SH0();x.blend=x.blend||'normal';});
  const all=f=>list.forEach(f),paintable=list.filter(x=>x.type!=='image');
  if(list.length===1&&o.type==='text'){P.append(el('h4','','文字'));const ta=el('textarea');ta.id='pText';ta.value=o.text;ta.oninput=()=>{o.text=ta.value;render();};ta.onchange=()=>commit();P.append(ta);
    const fs=uiSelect(()=>o.font,v=>o.font=v,FONTS.map(([n,v])=>[v,n]));fs.style.flex='1';P.append(uiRow('字型',fs));
    if('queryLocalFonts'in window)P.append(uiRow('',uiBtn('載入這台電腦的字型',async()=>{try{const fl=await queryLocalFonts();[...new Set(fl.map(f=>f.family))].forEach(n=>{if(!FONTS.some(f=>f[0]===n))FONTS.push([n,`"${n}"`]);});buildProps();toast('已載入本機字型');}catch(e){toast('瀏覽器沒有允許讀取字型');}})));
    P.append(uiRow('大小',uiNum(()=>o.size,v=>o.size=clamp(v,2,5000),{min:2}),uiSelect(()=>o.weight,v=>o.weight=v,[['400','一般'],['700','粗體'],['900','特粗']])));
    P.append(uiRow('對齊',uiSelect(()=>o.anchor,v=>o.anchor=v,[['start','靠左'],['middle','置中'],['end','靠右']])));}
  if(paintable.length){const p=paintable[0],ap=f=>paintable.forEach(f);
    P.append(el('h4','','填色'));
    P.append(uiRow('類型',uiSelect(()=>p.fill.t,v=>{ap(x=>x.fill.t=v);setTimeout(buildProps);},[['solid','單色'],['lin','線性漸層'],['rad','放射漸層'],['none','無']])));
    if(p.fill.t!=='none')P.append(uiRow('顏色',uiColor(()=>p.fill.c,v=>{ap(x=>x.fill.c=v);S.style.fill=v;$('#oFill').value=v;}),...(p.fill.t!=='solid'?[uiColor(()=>p.fill.c2,v=>ap(x=>x.fill.c2=v))]:[])));
    if(p.fill.t==='lin')P.append(uiRow('角度',uiRange(()=>p.fill.a,v=>ap(x=>x.fill.a=v),0,360,1)));
    P.append(el('h4','','外框'));
    P.append(uiRow('外框',uiCheck(()=>p.stroke.on,v=>{ap(x=>x.stroke.on=v);},'啟用'),uiColor(()=>p.stroke.c,v=>{ap(x=>x.stroke.c=v);S.style.stroke=v;$('#oStroke').value=v;})));
    P.append(uiRow('粗細',uiNum(()=>p.stroke.w,v=>ap(x=>x.stroke.w=Math.max(.1,v)),{min:.1,step:.5}),uiSelect(()=>p.stroke.dash,v=>ap(x=>x.stroke.dash=v),[['','實線'],['3,2','虛線'],['0.1,2','點線'],['6,2,1,2','點虛線']])));
    P.append(uiRow('端點',uiSelect(()=>p.stroke.cap,v=>ap(x=>x.stroke.cap=v),[['round','圓頭'],['butt','平頭'],['square','方頭']]),uiSelect(()=>p.stroke.join,v=>ap(x=>x.stroke.join=v),[['round','圓角'],['miter','尖角'],['bevel','斜角']])));}
  P.append(uiRow('不透明',uiRange(()=>Math.round(o.opacity*100),v=>all(x=>x.opacity=v/100),0,100,1)));
  P.append(uiRow('混合模式',uiSelect(()=>o.blend,v=>all(x=>x.blend=v),[['normal','正常'],['multiply','色彩增值'],['screen','濾色'],['overlay','覆蓋'],['darken','變暗'],['lighten','變亮'],['difference','差異化'],['soft-light','柔光'],['hard-light','實光']])));
  P.append(uiRow('陰影',uiCheck(()=>o.sh.on,v=>all(x=>x.sh.on=v),'啟用'),uiColor(()=>o.sh.c,v=>all(x=>x.sh.c=v))));
  if(o.sh.on){P.append(uiRow('陰影模糊',uiRange(()=>o.sh.blur,v=>all(x=>x.sh.blur=v),0,60,1)));P.append(uiRow('陰影位移',uiNum(()=>o.sh.dx,v=>all(x=>x.sh.dx=v)),uiNum(()=>o.sh.dy,v=>all(x=>x.sh.dy=v))));P.append(uiRow('陰影濃度',uiRange(()=>Math.round(o.sh.a*100),v=>all(x=>x.sh.a=v/100),0,100,1)));}
  if(list.length===1){P.append(el('h4','','位置與大小'));
    const mv=(k,v)=>{const b=aabb([o]);translate(o,clone(o),k==='x'?v-b.x:0,k==='y'?v-b.y:0);};
    P.append(uiRow('X / Y',uiNum(()=>aabb([o]).x,v=>mv('x',v)),uiNum(()=>aabb([o]).y,v=>mv('y',v))));
    if(o.type!=='text'){const sz=(k,v)=>{const b=boxOf(o),nb={...b,[k]:Math.max(.5,v)};setBox(o,clone(o),b,nb);};P.append(uiRow('寬 / 高',uiNum(()=>boxOf(o).w,v=>sz('w',v),{min:.5}),uiNum(()=>boxOf(o).h,v=>sz('h',v),{min:.5})));}
    if(o.type!=='path')P.append(uiRow('旋轉',uiNum(()=>o.rot,v=>o.rot=v)));
    if(o.type==='rect')P.append(uiRow('圓角',uiRange(()=>o.r||0,v=>o.r=v,0,Math.max(10,Math.round(Math.min(o.w,o.h)/2)),1)));
    if(o.type==='path'){const cnt=o.subs.reduce((a,s)=>a+s.nodes.length,0);P.append(uiRow('路徑',el('span','',`${cnt} 個錨點${o.subs.length>1?'，複合路徑':''}`)));
      if(o.subs.length===1)P.append(uiRow('',uiCheck(()=>o.subs[0].closed,v=>o.subs[0].closed=v,'封閉路徑')));}}
  P.append(el('h4','','排列'));
  const al=el('div','btns');[['l','靠左'],['c','水平置中'],['r','靠右'],['t','靠上'],['m','垂直置中'],['b','靠下']].forEach(([m,t])=>al.append(uiBtn(t,()=>alignSel(m))));
  P.append(uiRow(list.length>1?'互相對齊':'對齊畫板',al));
  if(list.length>2){const d=el('div','btns');d.append(uiBtn('水平平均',()=>distribute('h')),uiBtn('垂直平均',()=>distribute('v')));P.append(uiRow('分布',d));}
  const ob=el('div','btns');
  if(list.some(x=>x.type==='rect'||x.type==='ellipse'))ob.append(uiBtn('轉成路徑',()=>{convertSel();},'轉成可以編輯錨點的路徑'));
  if(list.length>1)ob.append(uiBtn('合併成複合路徑',compound,'重疊的地方會鏤空'));
  if(list.length>1)ob.append(uiBtn('群組',groupSel,'Ctrl+G'));if(list.some(x=>x.g))ob.append(uiBtn('解散群組',ungroupSel,'Ctrl+Shift+G'));
  if(list.length===2){const bb=el('div','btns');bb.append(uiBtn('聯集',()=>boolOp('or'),'合成一個形狀'),uiBtn('減去上層',()=>boolOp('sub'),'用上面的形狀把下面的挖掉'),uiBtn('交集',()=>boolOp('and'),'只留重疊的部分'));P.append(uiRow('形狀運算',bb));}
  if(list.length===1&&o.type==='path'&&o.subs.length>1)ob.append(uiBtn('拆開複合路徑',release));
  ob.append(uiBtn('水平翻轉',()=>flip(true)),uiBtn('垂直翻轉',()=>flip(false)));
  P.append(uiRow('物件',ob));
  refreshProps();}
function flip(h){S.objs=S.objs.map(o=>S.sel.includes(o.id)&&(o.type==='rect'||o.type==='ellipse')&&o.rot?toPath(o):o);const list=selObjs().filter(o=>o.type==='path'||o.type==='rect'||o.type==='ellipse');if(!list.length)return toast('文字和圖片不能翻轉');const b=aabb(list),cx=b.x+b.w/2,cy=b.y+b.h/2;
  for(const o of list){const src=clone(o);if(o.type==='path'){mapSubs(o,src,(x,y)=>h?[2*cx-x,y]:[x,2*cy-y]);}else if(o.type==='ellipse'){if(h)o.cx=2*cx-o.cx;else o.cy=2*cy-o.cy;}else{if(h)o.x=2*cx-o.x-o.w;else o.y=2*cy-o.y-o.h;}}commit();}

/* ---------- 工具 ---------- */
function finishPen(){if(!S.pen)return;const o=byId(S.pen);S.pen=null;if(o&&o.subs[0].nodes.length<2){S.objs=S.objs.filter(x=>x!==o);S.sel=[];}commit();}
function setTool(t){if(S.pen&&t!=='pen')finishPen();S.tool=t;if(t==='direct'){const o=selObjs()[0];S.edit=o&&o.type==='path'?o.id:null;}document.querySelectorAll('#tools button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));
  svg.style.cursor=({select:'default',direct:'default',hand:'grab',text:'text'})[t]||'crosshair';$('#sHint').textContent=HINTS[t];render();}
function hitObj(e,p){const t=e.target.closest&&e.target.closest('[data-id]');if(t)return byId(+t.dataset.id);const th=6/S.zoom;
  for(let i=S.objs.length-1;i>=0;i--){const o=S.objs[i];if(o.type!=='path'||!o.visible||o.locked)continue;for(const q of samplePath(o,12))if(Math.hypot(q.x-p.x,q.y-p.y)<th+o.stroke.w/2)return o;}return null;}
function nearestOnPath(o,p){let best=null;for(const q of samplePath(o,40)){if(q.b==null)continue;const d=Math.hypot(q.x-p.x,q.y-p.y);if(!best||d<best.d)best={...q,d};}return best;}
function insertNode(o,hit){const s=o.subs[hit.si],a=s.nodes[hit.a],b=s.nodes[hit.b],t=clamp(hit.t,.02,.98),L=(p,q)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const P0=[a.x,a.y],P1=[a.ox,a.oy],P2=[b.ix,b.iy],P3=[b.x,b.y],Q0=L(P0,P1),Q1=L(P1,P2),Q2=L(P2,P3),R0=L(Q0,Q1),R1=L(Q1,Q2),X=L(R0,R1);
  a.ox=Q0[0];a.oy=Q0[1];b.ix=Q2[0];b.iy=Q2[1];const n={x:X[0],y:X[1],ix:R0[0],iy:R0[1],ox:R1[0],oy:R1[1],t:'s'};const at=hit.b===0?s.nodes.length:hit.b;s.nodes.splice(at,0,n);S.node={si:hit.si,ni:at};}
function toggleSmooth(o,si,ni){const s=o.subs[si],n=s.nodes[ni],has=n.ix!==n.x||n.iy!==n.y||n.ox!==n.x||n.oy!==n.y;
  if(has){n.ix=n.ox=n.x;n.iy=n.oy=n.y;n.t='c';}else{const L=s.nodes.length,pv=s.nodes[(ni-1+L)%L],nx=s.nodes[(ni+1)%L];if(!s.closed&&(ni===0||ni===L-1)){const q=ni===0?nx:pv,dx=(q.x-n.x)/3,dy=(q.y-n.y)/3;if(ni===0){n.ox=n.x+dx;n.oy=n.y+dy;}else{n.ix=n.x+dx;n.iy=n.y+dy;}}
    else{const tx=(nx.x-pv.x)/6,ty=(nx.y-pv.y)/6;n.ix=n.x-tx;n.iy=n.y-ty;n.ox=n.x+tx;n.oy=n.y+ty;}n.t='s';}}
function polyNodes(cx,cy,r,ang){const n=S.sides,pts=[],cnt=S.star?n*2:n;for(let i=0;i<cnt;i++){const rr=S.star&&i%2?r*.45:r,a=ang+i*Math.PI*2/cnt;pts.push(N(cx+rr*Math.cos(a),cy+rr*Math.sin(a)));}return pts;}
function simplify(pts,tol){if(pts.length<3)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
  while(st.length){const[a,b]=st.pop();let md=0,mi=-1;const ax=pts[a].x,ay=pts[a].y,dx=pts[b].x-ax,dy=pts[b].y-ay,len=Math.hypot(dx,dy)||1;
    for(let i=a+1;i<b;i++){const d=Math.abs((pts[i].x-ax)*dy-(pts[i].y-ay)*dx)/len;if(d>md){md=d;mi=i;}}if(md>tol){keep[mi]=1;st.push([a,mi],[mi,b]);}}
  return pts.filter((_,i)=>keep[i]);}
function smoothNodes(pts){return pts.map((p,i)=>{const n=N(p.x,p.y);if(i>0&&i<pts.length-1){const tx=(pts[i+1].x-pts[i-1].x)/6,ty=(pts[i+1].y-pts[i-1].y)/6;n.ix=p.x-tx;n.iy=p.y-ty;n.ox=p.x+tx;n.oy=p.y+ty;n.t='s';}return n;});}

svg.addEventListener('pointerdown',e=>{
  svg.setPointerCapture(e.pointerId);const raw=toDoc(e),p=snapP(raw),t=S.tool,ds=e.target.dataset||{};
  if(e.button===1||spaceDown||t==='hand'){drag={mode:'pan',sx:e.clientX,sy:e.clientY,px:S.panX,py:S.panY};svg.style.cursor='grabbing';return;}
  if(e.button!==0)return;
  if(t==='select'){
    if(ds.h){const list=selObjs(),orig=list.map(clone),boxes=list.map(boxOf);
      if(ds.h==='rot'){const b=boxes[0];drag={mode:'rotate',orig,boxes,px:b.cx,py:b.cy,a0:Math.atan2(raw.y-b.cy,raw.x-b.cx)};}
      else if(ds.h==='mrot'){const b=aabb(list),px=b.x+b.w/2,py=b.y+b.h/2;drag={mode:'rotate',orig,boxes,px,py,a0:Math.atan2(raw.y-py,raw.x-px)};}
      else if(ds.h[0]==='m'){const b=aabb(list),k=+ds.h[1],cs=[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]],pv=cs[(k+2)%4];drag={mode:'mscale',orig,boxes,px:pv[0],py:pv[1],d0:Math.hypot(cs[k][0]-pv[0],cs[k][1]-pv[1])||1};}
      else{const[hx,hy]=ds.h.split(',').map(Number);drag={mode:'resize',orig,boxes,hx,hy};}
      return;}
    const o=hitObj(e,raw);
    if(o){const gi=expand([o.id]);if(e.shiftKey){setSel(S.sel.includes(o.id)?S.sel.filter(x=>!gi.includes(x)):[...new Set([...S.sel,...gi])]);}else if(!S.sel.includes(o.id))setSel(gi);
      const list=selObjs().filter(x=>!x.locked);drag={mode:'move',p0:p,orig:list.map(clone),moved:false,alt:e.altKey,bb:list.length?aabb(list):null,sn:snapTargets(list)};}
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
  if(t==='line'){const o=newObj('path',{subs:[{closed:false,nodes:[N(p.x,p.y),N(p.x,p.y)]}]});o.fill.t='none';o.stroke.on=true;o.name='線段 '+o.id;S.objs.push(o);drag={mode:'create',o,p0:p};return;}
  if(t==='poly'){const o=newObj('path',{subs:[{closed:true,nodes:polyNodes(p.x,p.y,1,-Math.PI/2)}]});o.name=(S.star?'星形 ':'多邊形 ')+o.id;S.objs.push(o);drag={mode:'create',o,p0:p};return;}
  if(t==='text'){const o=newObj('text',{x:p.x,y:p.y,text:'輸入文字',font:FONTS[0][1],size:Math.round(S.doc.w/14),weight:'700',anchor:'start'});o.stroke.on=false;S.objs.push(o);S.sel=[o.id];setTool('select');commit();const ta=$('#pText');if(ta){ta.focus();ta.select();}return;}
  if(t==='pick'){const o=hitObj(e,raw);if(!o||o.type==='image')return;S.style.fill=o.fill.c;S.style.stroke=o.stroke.c;S.style.sw=o.stroke.on?o.stroke.w:0;$('#oFill').value=o.fill.c;$('#oStroke').value=o.stroke.c;$('#oSw').value=S.style.sw;
    const list=selObjs().filter(x=>x!==o&&x.type!=='image');if(list.length){list.forEach(x=>{x.fill={...o.fill};x.stroke={...o.stroke};});commit();toast('已套用樣式');}else toast('已吸取樣式');return;}
});
svg.addEventListener('pointermove',e=>{
  const raw=toDoc(e),p=snapP(raw);mouse=p;$('#sPos').textContent=`${Math.round(raw.x)}, ${Math.round(raw.y)}`;
  const d=drag;if(!d){if(S.pen)drawOverlay();return;}
  if(d.mode==='pan'){S.panX=d.px+e.clientX-d.sx;S.panY=d.py+e.clientY-d.sy;render();return;}
  if(d.mode==='move'){let dx=p.x-d.p0.x,dy=p.y-d.p0.y;if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    if(!d.moved&&Math.hypot(dx,dy)*S.zoom<3)return;
    if(!d.moved&&d.alt){const ids=[];d.orig.forEach(src=>{const n=clone(src);n.id=uid++;n.name=src.name+' 複本';S.objs.push(n);ids.push(n.id);});regroup(S.objs.filter(o=>ids.includes(o.id)));d.orig=d.orig.map((src,i)=>({...clone(src),id:ids[i]}));S.sel=ids;}
    guides=[];if(!S.snap&&d.bb&&!e.ctrlKey){const th=6/S.zoom,b=d.bb;let bx=null,by=null;
      for(const m of[b.x,b.x+b.w/2,b.x+b.w])for(const t of d.sn.xs){const dd=t-(m+dx);if(Math.abs(dd)<th&&(!bx||Math.abs(dd)<Math.abs(bx.d)))bx={d:dd,t};}
      for(const m of[b.y,b.y+b.h/2,b.y+b.h])for(const t of d.sn.ys){const dd=t-(m+dy);if(Math.abs(dd)<th&&(!by||Math.abs(dd)<Math.abs(by.d)))by={d:dd,t};}
      if(bx){dx+=bx.d;guides.push({x:bx.t});}if(by){dy+=by.d;guides.push({y:by.t});}}
    d.moved=true;d.orig.forEach(src=>{const o=byId(src.id);if(o)translate(o,src,dx,dy);});render();refreshProps();return;}
  if(d.mode==='rotate'){let a=(Math.atan2(raw.y-d.py,raw.x-d.px)-d.a0)*180/Math.PI;if(e.shiftKey)a=Math.round(a/15)*15;d.orig.forEach((src,i)=>{const o=byId(src.id);if(o)rotateAbout(o,src,d.boxes[i],d.px,d.py,a);});d.moved=true;render();refreshProps();return;}
  if(d.mode==='mscale'){const s=Math.max(.01,Math.hypot(raw.x-d.px,raw.y-d.py)/d.d0);d.orig.forEach((src,i)=>{const o=byId(src.id);if(o)scaleAbout(o,src,d.boxes[i],d.px,d.py,s);});d.moved=true;render();refreshProps();return;}
  if(d.mode==='resize'){const src=d.orig[0],o=byId(src.id),b=d.boxes[0],a=rad(b.rot),{hx,hy}=d,[lx,ly]=rotP(p.x,p.y,b.cx,b.cy,-a),ax=b.cx-hx*b.w/2,ay=b.cy-hy*b.h/2;
    let nw=hx?Math.max(.5,(lx-ax)*hx):b.w,nh=hy?Math.max(.5,(ly-ay)*hy):b.h;
    const prop=o.type==='text'||(hx&&hy&&(o.type==='image'?!e.shiftKey:e.shiftKey));
    if(prop){const s=hx&&hy?Math.max(nw/(b.w||1),nh/(b.h||1)):hx?nw/(b.w||1):nh/(b.h||1);nw=b.w*s;nh=b.h*s;}
    const[ncx,ncy]=rotP(ax+hx*nw/2,ay+hy*nh/2,b.cx,b.cy,a);setBox(o,src,b,{cx:ncx,cy:ncy,w:nw,h:nh});d.moved=true;render();refreshProps();return;}
  if(d.mode==='marquee'){marq={x:Math.min(d.p0.x,raw.x),y:Math.min(d.p0.y,raw.y),w:Math.abs(raw.x-d.p0.x),h:Math.abs(raw.y-d.p0.y)};
    const hit=S.objs.filter(o=>o.visible&&!o.locked).filter(o=>{const b=aabb([o]);return b.x<marq.x+marq.w&&b.x+b.w>marq.x&&b.y<marq.y+marq.h&&b.y+b.h>marq.y;}).map(o=>o.id);S.sel=expand([...new Set([...d.base,...hit])]);render();return;}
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
  if(d.mode==='pen'){hist=hist.slice(0,hi+1);hist.push({doc:{...S.doc},sel:[...S.sel],objs:S.objs.map(clone)});hi=hist.length-1;render();return;}
  if(d.mode==='pencil'){if(d.pts.length>2){const pts=simplify(d.pts,2/S.zoom),o=newObj('path',{subs:[{closed:false,nodes:smoothNodes(pts)}]});o.fill.t='none';o.stroke.on=true;if(!S.style.sw)o.stroke.w=2;S.objs.push(o);S.sel=[o.id];}commit();return;}
  if(d.mode==='create'){const o=d.o,b=boxOf(o);if(b.w<2&&b.h<2){const s=Math.round(S.doc.w/6);if(o.type==='rect'){o.w=o.h=s;}else if(o.type==='ellipse'){o.rx=o.ry=s/2;o.cx+=s/2;o.cy+=s/2;}else if(S.tool==='line'){o.subs[0].nodes[1]=N(d.p0.x+s,d.p0.y);}else o.subs[0].nodes=polyNodes(d.p0.x,d.p0.y,s/2,-Math.PI/2);}
    S.sel=[o.id];setTool('select');commit();return;}
  if(d.moved)commit();}
svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag);
svg.addEventListener('dblclick',e=>{const raw=toDoc(e),ds=e.target.dataset||{};
  if(S.pen){const o=byId(S.pen);if(o&&o.subs[0].nodes.length>2)o.subs[0].nodes.pop();finishPen();return;}
  if(S.tool==='direct'){const ep=byId(S.edit);if(!ep)return;if(ds.n){const[si,ni]=ds.n.split(',').map(Number);toggleSmooth(ep,si,ni);commit();return;}
    const hit=nearestOnPath(ep,raw);if(hit&&hit.d<8/S.zoom){insertNode(ep,hit);commit();}return;}
  if(S.tool==='select'){const o=hitObj(e,raw);if(!o)return;if(o.type==='text'){const ta=$('#pText');if(ta){ta.focus();ta.select();}}else if(o.type==='path'){setTool('direct');}}});
svg.addEventListener('wheel',e=>{e.preventDefault();const r=svg.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top,z=clamp(S.zoom*Math.exp(-e.deltaY*.0015),.02,64);S.panX=cx-(cx-S.panX)*z/S.zoom;S.panY=cy-(cy-S.panY)*z/S.zoom;S.zoom=z;render();},{passive:false});

/* ---------- SVG 路徑解析（匯入用） ---------- */
function arcToCubic(x1,y1,rx,ry,phi,fa,fs,x2,y2){const sp=Math.sin(phi),cp=Math.cos(phi),dx=(x1-x2)/2,dy=(y1-y2)/2,x1p=cp*dx+sp*dy,y1p=-sp*dx+cp*dy;rx=Math.abs(rx);ry=Math.abs(ry);if(!rx||!ry)return[[x1,y1,x2,y2,x2,y2]];
  const lam=x1p*x1p/(rx*rx)+y1p*y1p/(ry*ry);if(lam>1){const s=Math.sqrt(lam);rx*=s;ry*=s;}
  const num=rx*rx*ry*ry-rx*rx*y1p*y1p-ry*ry*x1p*x1p,den=rx*rx*y1p*y1p+ry*ry*x1p*x1p,co=(fa===fs?-1:1)*Math.sqrt(Math.max(0,num/(den||1))),cxp=co*rx*y1p/ry,cyp=-co*ry*x1p/rx,cx=cp*cxp-sp*cyp+(x1+x2)/2,cy=sp*cxp+cp*cyp+(y1+y2)/2;
  const ang=(ux,uy,vx,vy)=>{const d=Math.hypot(ux,uy)*Math.hypot(vx,vy)||1;let a=Math.acos(clamp((ux*vx+uy*vy)/d,-1,1));if(ux*vy-uy*vx<0)a=-a;return a;};
  const th1=ang(1,0,(x1p-cxp)/rx,(y1p-cyp)/ry);let dth=ang((x1p-cxp)/rx,(y1p-cyp)/ry,(-x1p-cxp)/rx,(-y1p-cyp)/ry);if(!fs&&dth>0)dth-=2*Math.PI;else if(fs&&dth<0)dth+=2*Math.PI;
  const n=Math.max(1,Math.ceil(Math.abs(dth)/(Math.PI/2)-1e-9)),dl=dth/n,t=4/3*Math.tan(dl/4),out=[];
  const P=a=>[cx+rx*Math.cos(a)*cp-ry*Math.sin(a)*sp,cy+rx*Math.cos(a)*sp+ry*Math.sin(a)*cp],D=a=>[-rx*Math.sin(a)*cp-ry*Math.cos(a)*sp,-rx*Math.sin(a)*sp+ry*Math.cos(a)*cp];
  for(let i=0;i<n;i++){const a1=th1+i*dl,a2=a1+dl,s=P(a1),e=P(a2),ds=D(a1),de=D(a2);out.push([s[0]+t*ds[0],s[1]+t*ds[1],e[0]-t*de[0],e[1]-t*de[1],e[0],e[1]]);}return out;}
function parseD(d){const tk=d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g)||[],subs=[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,lcx=null,lcy=null,lqx=null,lqy=null,cur=null;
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
  const host=el('div');host.style.cssText='position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none';const s=document.importNode(root,true);host.append(s);document.body.append(host);
  const vb=s.viewBox&&s.viewBox.baseVal,W=parseFloat(s.getAttribute('width'))||(vb&&vb.width)||1000,H=parseFloat(s.getAttribute('height'))||(vb&&vb.height)||1000;s.setAttribute('width',W);s.setAttribute('height',H);
  const ids=[];
  s.querySelectorAll('rect,circle,ellipse,line,polyline,polygon,path,text,image').forEach(e=>{if(e.closest('defs,clipPath,mask,pattern,symbol,marker'))return;const m=e.getCTM();if(!m)return;const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')return;
    const g=n=>parseFloat(e.getAttribute(n))||0,T=(x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f],sc=Math.sqrt(Math.abs(m.a*m.d-m.b*m.c))||1,tag=e.tagName.toLowerCase();let o;
    if(tag==='text'){const[x,y]=T(g('x'),g('y'));o=newObj('text',{x,y,text:e.textContent.trim()||' ',font:cs.fontFamily||FONTS[0][1],size:(parseFloat(cs.fontSize)||16)*sc,weight:String(parseInt(cs.fontWeight)>=600?700:400),anchor:cs.textAnchor||'start'});}
    else if(tag==='image'){const[x,y]=T(g('x'),g('y'));o=newObj('image',{x,y,w:g('width')*Math.hypot(m.a,m.b),h:g('height')*Math.hypot(m.c,m.d),href:e.getAttribute('href')||e.getAttributeNS('http://www.w3.org/1999/xlink','href')||''});}
    else{let d='';
      if(tag==='path')d=e.getAttribute('d')||'';
      else if(tag==='rect'){const x=g('x'),y=g('y'),w=g('width'),h=g('height');let rx=g('rx')||g('ry'),ry=g('ry')||g('rx');rx=Math.min(rx,w/2);ry=Math.min(ry,h/2);d=rx?`M${x+rx} ${y}H${x+w-rx}A${rx} ${ry} 0 0 1 ${x+w} ${y+ry}V${y+h-ry}A${rx} ${ry} 0 0 1 ${x+w-rx} ${y+h}H${x+rx}A${rx} ${ry} 0 0 1 ${x} ${y+h-ry}V${y+ry}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z`:`M${x} ${y}H${x+w}V${y+h}H${x}Z`;}
      else if(tag==='circle'||tag==='ellipse'){const cx=g('cx'),cy=g('cy'),rx=tag==='circle'?g('r'):g('rx'),ry=tag==='circle'?g('r'):g('ry');d=`M${cx-rx} ${cy}A${rx} ${ry} 0 1 0 ${cx+rx} ${cy}A${rx} ${ry} 0 1 0 ${cx-rx} ${cy}Z`;}
      else if(tag==='line')d=`M${g('x1')} ${g('y1')}L${g('x2')} ${g('y2')}`;
      else{const pts=(e.getAttribute('points')||'').trim().split(/[\s,]+/).map(parseFloat);if(pts.length<4)return;d='M'+pts.join(' ')+(tag==='polygon'?'Z':'');}
      const subs=parseD(d);if(!subs.length)return;o=newObj('path',{subs});mapSubs(o,o,T);}
    if(o.type!=='image'){const f=cssHex(cs.fill),st=cssHex(cs.stroke);o.fill={t:f?'solid':(/url/.test(cs.fill)?'solid':'none'),c:f||'#888888',c2:'#ffffff',a:0};o.stroke={on:!!st,c:st||'#000000',w:(parseFloat(cs.strokeWidth)||1)*sc,dash:'',cap:cs.strokeLinecap||'butt',join:cs.strokeLinejoin||'miter'};}
    o.opacity=clamp(parseFloat(cs.opacity)||1,0,1);S.objs.push(o);ids.push(o.id);});
  host.remove();if(!ids.length)return toast('SVG 裡沒有可以匯入的圖形');
  if(fitIn){render();fitObjs(ids,.62);}else if(S.objs.length===ids.length){S.doc.w=Math.round(W);S.doc.h=Math.round(H);}
  S.sel=ids;setTool('select');commit();fit();toast(`已匯入 ${ids.length} 個物件`);}
function importImage(f){const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{const s=Math.min(1,S.doc.w/im.naturalWidth,S.doc.h/im.naturalHeight),w=im.naturalWidth*s,h=im.naturalHeight*s;const o=newObj('image',{x:(S.doc.w-w)/2,y:(S.doc.h-h)/2,w,h,href:rd.result});o.name=f.name;S.objs.push(o);S.sel=[o.id];setTool('select');commit();};im.src=rd.result;};rd.readAsDataURL(f);}
async function importFiles(files){for(const f of files){if(/\.svg$/i.test(f.name)||f.type==='image/svg+xml')importSVG(await f.text());else if(f.type.startsWith('image/'))importImage(f);}}

/* ---------- 匯出與存檔 ---------- */
function toSVG(){const body=S.objs.filter(o=>o.visible).map(o=>{const{tag,a}=spec(o);delete a['xml:space'];
    if(o.type==='text'){const b=tboxes.get(o.id);if(o.rot&&b)a.transform=`rotate(${R(o.rot)} ${R(b.x+b.width/2)} ${R(b.y+b.height/2)})`;a.style=(a.style?a.style+';':'')+'white-space:pre';}
    if(o.type==='image')a.href=o.href;
    const at=Object.keys(a).map(k=>`${k}="${esc(a[k])}"`).join(' ');
    if(o.type==='text')return`<text ${at}>${o.text.split('\n').map((s,i)=>`<tspan x="${R(o.x)}" dy="${i?R(o.size*1.25):0}">${esc(s||' ')}</tspan>`).join('')}</text>`;
    return`<${tag} ${at}/>`;}).join('\n  ');
  const g=gradDefs();return`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${S.doc.w}" height="${S.doc.h}" viewBox="0 0 ${S.doc.w} ${S.doc.h}">\n${g?'  <defs>'+g+'</defs>\n':''}${S.doc.bgOn?`  <rect width="${S.doc.w}" height="${S.doc.h}" fill="${S.doc.bg}"/>\n`:''}  ${body}\n</svg>\n`;}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
function exportSVG(){download(new Blob([toSVG()],{type:'image/svg+xml'}),`raby-ai-${stamp()}.svg`);}
function exportPNG(){const k=parseFloat(prompt('輸出倍率（1＝原尺寸，2＝兩倍）','2'))||0;if(!k)return;const u=URL.createObjectURL(new Blob([toSVG()],{type:'image/svg+xml'})),im=new Image();
  im.onload=()=>{const c=document.createElement('canvas');c.width=Math.round(S.doc.w*k);c.height=Math.round(S.doc.h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?download(b,`raby-ai-${stamp()}.png`):toast('匯出失敗，尺寸可能太大'),'image/png');};
  im.onerror=()=>{URL.revokeObjectURL(u);toast('匯出 PNG 失敗');};im.src=u;}
const serialize=()=>JSON.stringify({app:'raby-ai',v:1,doc:S.doc,objs:S.objs});
function deserialize(txt){const d=JSON.parse(txt);if(d.app!=='raby-ai')throw new Error('不是芮比 AI 的專案檔');S.doc=d.doc;S.objs=d.objs;S.sel=[];S.edit=S.node=S.pen=null;uid=Math.max(0,...S.objs.map(o=>o.id))+1;hist=[];hi=-1;commit();fit();}
let saveT=0;
function autosave(){clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem('raby_ai_auto',serialize());}catch(e){}},1500);}


/* AI 連線在 shared/ai-connect.js */

/* ---------- 圖形庫、AI 畫圖、起始畫面 ---------- */
const SHAPES=[['愛心','M50 88C20 65 5 45 5 28C5 14 16 5 28 5C38 5 46 11 50 19C54 11 62 5 72 5C84 5 95 14 95 28C95 45 80 65 50 88Z'],['星星','M50 3L61 38H98L68 60 79 95 50 73 21 95 32 60 2 38H39Z'],['箭頭','M5 38H60V15L95 50 60 85V62H5Z'],['對話框','M10 10H90A8 8 0 0 1 98 18V62A8 8 0 0 1 90 70H45L25 90V70H10A8 8 0 0 1 2 62V18A8 8 0 0 1 10 10Z'],['打勾','M8 52L22 38 40 56 78 14 92 28 40 86Z'],['加號','M38 5H62V38H95V62H62V95H38V62H5V38H38Z'],['閃電','M58 3L15 55H45L38 97 85 42H54Z'],['水滴','M50 5C50 5 15 45 15 65A35 30 0 0 0 85 65C85 45 50 5 50 5Z'],['月亮','M70 8A45 45 0 1 0 92 70A36 36 0 0 1 70 8Z'],['雲','M25 80A20 20 0 0 1 22 40A28 28 0 0 1 75 35A22 22 0 0 1 78 80Z'],['地標','M50 97C50 97 15 55 15 37A35 35 0 0 1 85 37C85 55 50 97 50 97ZM50 22A15 15 0 1 0 50 52A15 15 0 1 0 50 22Z'],['標籤','M5 20A8 8 0 0 1 13 12H60L95 50 60 88H13A8 8 0 0 1 5 80ZM22 42A8 8 0 1 0 22 58A8 8 0 1 0 22 42Z']];
function fitObjs(ids,frac){const list=S.objs.filter(o=>ids.includes(o.id));if(!list.length)return;const b=aabb(list);if(!(b.w>0)&&!(b.h>0))return;const k=Math.min(S.doc.w*frac/(b.w||1),S.doc.h*frac/(b.h||1)),px=b.x+b.w/2,py=b.y+b.h/2;
  list.forEach(o=>{scaleAbout(o,clone(o),boxOf(o),px,py,k);if(o.stroke)o.stroke.w=Math.max(.2,o.stroke.w*k);});render();list.forEach(o=>translate(o,clone(o),S.doc.w/2-px,S.doc.h/2-py));}
function addShape(d,name){const o=newObj('path',{subs:parseD(d)});o.name=name+' '+o.id;S.objs.push(o);render();fitObjs([o.id],.28);S.sel=[o.id];S.noWelcome=true;setTool('select');commit();}
const ICON_SYS='你是向量圖示設計師。依描述畫出簡潔、好辨識的向量圖，只輸出一段完整的 SVG 程式碼，不要任何說明文字，也不要用程式碼區塊符號包起來。規則：根元素寫 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">；只能用 path、rect、circle、ellipse、polygon、line；每個圖形都要寫 fill="#RRGGBB"，只有線條的圖形寫 fill="none" 加 stroke 和 stroke-width；不要用 text、漸層、filter、clipPath、mask、use、style、class、transform；圖形數量 3 到 25 個；構圖置中，四周留 12 以上的邊距；配色 2 到 4 個顏色、要協調。';
async function aiDraw(prompt){const txt=await callLLM(ICON_SYS,'請畫：'+prompt,6000),m=txt.match(/<svg[\s\S]*<\/svg>/i);if(!m)throw new Error('AI 回傳的內容不是 SVG，請再試一次');const n=S.objs.length;S.noWelcome=true;importSVG(m[0],true);if(S.objs.length===n)throw new Error('AI 畫的圖讀不進來，請再試一次');toast('畫好了。用「選取」移動縮放，用「錨點」改形狀');}
/* ---------- 範例作品（v29）：學 RA 給的參考的「手法」（半調網點、包浩斯幾何、刻度介面、放射扭曲線條），
   全部用程式自己算出來，匯入後每一塊都是可以改的向量。 ---------- */
const f1=v=>Math.round(v*10)/10;
const dot=(x,y,r)=>`M${f1(x-r)} ${f1(y)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(x+r)} ${f1(y)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(x-r)} ${f1(y)}Z`;
const svgWrap=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
function seeded(n){let s=n;return()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};}
const EXAMPLES=[
 ['半調漫波',()=>{let d='';const C=[[300,330],[770,720]];for(let r=14;r<780;r+=17){const n=Math.max(6,Math.round(2*Math.PI*r/17));for(let i=0;i<n;i++){const a=i/n*Math.PI*2,x=540+r*Math.cos(a),y=540+r*Math.sin(a);if(x<-10||y<-10||x>1090||y>1090)continue;const g=C.reduce((s,[cx,cy])=>s+Math.exp(-((x-cx)**2+(y-cy)**2)/(250*250)),0);const rr=7.6*Math.pow(Math.min(1,g),.75);if(rr>.7)d+=dot(x,y,rr);}}
   return{w:1080,h:1080,bg:'#ffffff',body:`<path d="${d}" fill="#111111"/>`};}],
 ['半調星芒',()=>{const st=[[330,330,270],[180,600,120],[790,330,150],[900,215,95],[640,830,180]];let d='';const sp=17;
   for(let y=sp/2;y<1080;y+=sp)for(let x=sp/2;x<1080;x+=sp){let v=0;for(const[cx,cy,s]of st){const q=Math.pow(Math.abs(x-cx)/s,2/3)+Math.pow(Math.abs(y-cy)/s,2/3);v=Math.max(v,1-q);}const rr=8.2*Math.min(1,v*1.5);if(rr>.8)d+=dot(x,y,rr);}
   return{w:1080,h:1080,bg:'#f4f1ea',body:`<path d="${d}" fill="#161616"/>`};}],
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
     const p=rnd();if(p<.5){blk+=half(x-6,y,'l')+half(x+6,y,'r');}else{blk+=half(x,y-6,'u')+half(x,y+6,'d');}}
   return{w:1080,h:1350,bg:'#e8e2d6',body:`<path d="${blk}" fill="#121212"/>`+b};}],
 ['放射彎線',()=>{const cx=540,cy=470,N=34;let d='';
   for(let i=0;i<N;i++){const a1=i/N*Math.PI*2,a2=a1+Math.PI*2/N*(.42+.2*Math.sin(i*1.7));const P=(a,rx,ry)=>[cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
     const E=(a)=>{const dx=Math.cos(a),dy=Math.sin(a)*1.27;let t=1e9;if(dx>0)t=Math.min(t,(1080-cx)/dx);if(dx<0)t=Math.min(t,-cx/dx);if(dy>0)t=Math.min(t,(1350-cy)/dy);if(dy<0)t=Math.min(t,-cy/dy);return[cx+dx*t,cy+dy*t];};const [x1,y1]=P(a1,150,62),[x2,y2]=P(a2,150,62),[X1,Y1]=E(a1+.18),[X2,Y2]=E(a2+.22),[q1x,q1y]=P(a1-.32,520,560),[q2x,q2y]=P(a2-.28,520,560);
     const cor=(Math.abs(X1-X2)>1&&Math.abs(Y1-Y2)>1)?`L${(Math.abs(X1)<1||Math.abs(X2)<1)?0:1080} ${(Math.abs(Y1)<1||Math.abs(Y2)<1)?0:1350}`:'';d+=`M${f1(x1)} ${f1(y1)}Q${f1(q1x)} ${f1(q1y)} ${f1(X1)} ${f1(Y1)}${cor}L${f1(X2)} ${f1(Y2)}Q${f1(q2x)} ${f1(q2y)} ${f1(x2)} ${f1(y2)}Z`;}
   return{w:1080,h:1350,bg:'#2853a3',body:`<path d="${d}" fill="#e8476b"/><ellipse cx="${cx}" cy="${cy+4}" rx="150" ry="62" fill="#2853a3"/>`};}],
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
   return{w:1080,h:1080,bg:'#141414',body:`<path d="${d}" fill="#ff4d2e"/>`};}]
];
const exCache=new Map();function exSpec(i){if(!exCache.has(i))exCache.set(i,EXAMPLES[i][1]());return exCache.get(i);}
function applyExample(i){const e=exSpec(i);S.objs=[];S.sel=[];S.doc={w:e.w,h:e.h,bg:e.bg,bgOn:true};S.noWelcome=true;showWelcome();importSVG(svgWrap(e.w,e.h,e.body),false);S.doc.bg=e.bg;S.doc.bgOn=true;commit();fit();toast('已開啟範例「'+EXAMPLES[i][0]+'」。每一塊都可以點選改顏色、拉形狀');}
function showWelcome(force){const w=$('#welcome');if(!w)return;w.style.display=(force||(!S.objs.length&&!S.noWelcome))?'grid':'none';}
(function initAIUI(){
  const ex=$('#wEx');if(ex)EXAMPLES.forEach(([n],i)=>{const b=el('button','exB');b.title='開啟範例「'+n+'」（會取代目前畫板，可復原）';const im=el('img');im.alt=n;b.append(im,el('span','tn',n));b.onclick=()=>{if(S.objs.length&&!confirm('會取代目前畫板上的東西（可以按復原找回來），要繼續嗎？'))return;applyExample(i);};ex.append(b);
    setTimeout(()=>{const e=exSpec(i);im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgWrap(e.w,e.h,`<rect width="${e.w}" height="${e.h}" fill="${e.bg}"/>`+e.body));},20+i*20);});
  const g=$('#wTpl');SHAPES.forEach(([n,d])=>{const b=el('button');b.title=n;b.innerHTML='<svg viewBox="0 0 100 100" width="34" height="34"><path d="'+d+'" fill="currentColor" fill-rule="evenodd"/></svg>';b.onclick=()=>{addShape(d,n);};g.append(b);});
  const go=()=>{const p=$('#wPrompt').value.trim();if(!p)return toast('請先描述你要畫什麼');aiRun($('#wGo'),()=>aiDraw(p));};
  $('#wGo').onclick=go;$('#wPrompt').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  const hide=()=>{S.noWelcome=true;showWelcome();};$('#wOpen').onclick=()=>{hide();$('#fImp').click();};$('#wBlank').onclick=hide;$('#wClose').onclick=hide;
  $('#bTpl').onclick=()=>showWelcome(true);$('#bAI').onclick=openAI;$('#aiOk').onclick=saveAI;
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
reg('shape.add','新增形狀','kind（rect、ellipse、line、polygon、star，或圖形庫：'+SHAPES.map(x=>x[0]).join('、')+'）, x, y（中心點，畫板百分比）, w（寬度佔畫板百分比）, h（只有 rect 和 ellipse 會用到，高度佔畫板百分比）, fill, stroke, strokeW（線寬佔畫板寬度百分比）, radius（矩形圓角 0-50）, sides（多邊形或星形的角數）, rot, opacity',a=>{let o;const k=a.kind||'rect',lib=SHAPES.find(x=>x[0]===k),hr=(a.h&&a.w)?(a.h*S.doc.h)/(a.w*S.doc.w):1;
  if(lib)o=newObj('path',{subs:parseD(lib[1])});else if(k==='ellipse')o=newObj('ellipse',{cx:50,cy:50,rx:50,ry:50*hr});else if(k==='line'){o=newObj('path',{subs:[{closed:false,nodes:[N(0,50),N(100,50)]}]});o.fill.t='none';o.stroke.on=true;}
  else if(k==='polygon'||k==='star'){const s0=S.sides,st=S.star;S.sides=clamp(Math.round(+a.sides||5),3,40);S.star=k==='star';o=newObj('path',{subs:[{closed:true,nodes:polyNodes(50,50,50,-Math.PI/2)}]});S.sides=s0;S.star=st;}
  else o=newObj('rect',{x:0,y:0,w:100,h:100*hr,r:clamp(+a.radius||0,0,50)*Math.min(1,hr)});
  o.name=(lib?k:({rect:'矩形',ellipse:'橢圓',line:'線段',polygon:'多邊形',star:'星形'})[k]||'形狀')+' '+o.id;S.objs.push(o);styleOf(o,a);placeObj(o,Object.assign({w:20,x:50,y:50},a,{h:undefined}));S.sel=[o.id];});
reg('text.add','新增文字','text, x, y（中心點百分比）, size（字高佔畫板寬度百分比）, fill, weight（400、700、900）',a=>{const o=newObj('text',{x:0,y:0,text:String(a.text||'文字').slice(0,200),font:FONTS[0][1],size:numv(a.size,1,60,8)/100*S.doc.w,weight:+a.weight>=800?'900':+a.weight===400?'400':'700',anchor:'middle'});o.stroke.on=false;S.objs.push(o);styleOf(o,a);placeObj(o,{x:a.x==null?50:a.x,y:a.y==null?50:a.y,rot:a.rot});S.sel=[o.id];});
reg('path.add','用 SVG 路徑資料新增自訂形狀','d（SVG path 的 d 字串，座標範圍 0 到 100，代表畫板的百分比）, fill, stroke, strokeW, opacity',a=>{const subs=parseD(String(a.d||''));if(!subs.length)throw new Error('路徑資料讀不懂');const o=newObj('path',{subs});mapSubs(o,o,(x,y)=>[x/100*S.doc.w,y/100*S.doc.h]);S.objs.push(o);styleOf(o,a);if(a.name)o.name=String(a.name).slice(0,30);S.sel=[o.id];});
reg('object.set','修改物件的位置、大小、顏色、文字','object（物件 id）, x, y, w（寬度百分比，會等比例縮放）, rot, fill（#RRGGBB 或 none）, fill2（漸層第二色）, gradient（lin、rad、solid）, stroke（#RRGGBB 或 none）, strokeW, opacity, name；文字另有 text, size；矩形另有 radius',a=>{const o=cmdObj(a);styleOf(o,a);if(o.type==='text'){if(a.text!=null)o.text=String(a.text).slice(0,200);if(a.size!=null)o.size=numv(a.size,1,60,8)/100*S.doc.w;if(a.weight!=null)o.weight=+a.weight>=800?'900':+a.weight===400?'400':'700';}if(o.type==='rect'&&a.radius!=null)o.r=numv(a.radius,0,50,0)/100*Math.min(o.w,o.h)*2;placeObj(o,a);});
reg('object.delete','刪除物件','object',a=>{const o=cmdObj(a);S.objs=S.objs.filter(x=>x!==o);S.sel=S.sel.filter(i=>i!==o.id);if(S.edit===o.id)S.edit=null;});
reg('object.duplicate','複製物件','object',a=>{const o=cmdObj(a),n=clone(o);n.id=uid++;n.name=o.name+' 複本';delete n.g;translate(n,clone(n),S.doc.w*.03,S.doc.w*.03);S.objs.push(n);S.sel=[n.id];});
reg('object.order','調整物件上下順序','object, to（top、bottom、up、down）',a=>{const o=cmdObj(a),i=S.objs.indexOf(o);S.objs.splice(i,1);const j=a.to==='top'?S.objs.length:a.to==='bottom'?0:a.to==='up'?Math.min(S.objs.length,i+1):Math.max(0,i-1);S.objs.splice(j,0,o);});
reg('object.align','把物件對齊畫板','object, how（left、center、right、top、middle、bottom）',a=>{const o=cmdObj(a);render();const b=aabb([o]),W=S.doc.w,H=S.doc.h,h=a.how;let dx=0,dy=0;if(h==='left')dx=-b.x;else if(h==='center')dx=W/2-(b.x+b.w/2);else if(h==='right')dx=W-(b.x+b.w);else if(h==='top')dy=-b.y;else if(h==='middle')dy=H/2-(b.y+b.h/2);else if(h==='bottom')dy=H-(b.y+b.h);else throw new Error('how 不正確');translate(o,clone(o),dx,dy);});
reg('objects.boolean','兩個形狀做聯集、相減、交集','a（下層主體的 id）, b（上層的 id）, op（or＝聯集、sub＝a 減去 b、and＝交集）',a=>{const A=byId(+a.a),B=byId(+a.b);if(!A||!B)throw new Error('找不到物件');if(!['or','sub','and'].includes(a.op))throw new Error('op 不正確');const fa=flat(A),fb=flat(B);if(!fa||!fb)throw new Error('只有單一封閉形狀可以運算');const res=polyBool(fa,fb,a.op);if(!res.length)throw new Error('運算後沒有剩下形狀');const base=toPath(clone(A));base.rot=0;delete base.g;base.subs=res.map(p=>({closed:true,nodes:simplifyClosed(p,.02).map(q=>N(q.x,q.y))})).filter(x=>x.nodes.length>2);S.objs=S.objs.filter(o=>o!==B).map(o=>o===A?base:o);S.sel=[base.id];});
reg('artboard.set','設定畫板','w, h（像素）, bg（背景色）, transparent（true、false）',a=>{if(a.w!=null)S.doc.w=Math.round(numv(a.w,16,20000,S.doc.w));if(a.h!=null)S.doc.h=Math.round(numv(a.h,16,20000,S.doc.h));if(a.bg)S.doc.bg=hexOk(a.bg,S.doc.bg);if(a.transparent!=null)S.doc.bgOn=!a.transparent;});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);c.run(args&&typeof args==='object'?args:{});render();}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,60)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){S.noWelcome=true;if(S.tool!=='select')setTool('select');commit();}return{ok,fail};}
function docSummary(){render();const W=S.doc.w,H=S.doc.h,r=v=>Math.round(v*10)/10;return{artboard:{w:W,h:H,bg:S.doc.bg},selected:S.sel,objects:S.objs.map((o,i)=>{const b=aabb([o]);return Object.assign({id:o.id,order:i,name:o.name,type:o.type,x:r((b.x+b.w/2)/W*100),y:r((b.y+b.h/2)/H*100),w:r(b.w/W*100),h:r(b.h/H*100)},o.type!=='image'?{fill:o.fill.t==='none'?'none':o.fill.c,stroke:o.stroke.on?o.stroke.c:'none'}:{},o.type==='text'?{text:o.text}:{});})};}
async function aiCommand(text){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM('你在操作一個向量繪圖軟體。依使用者的要求，輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。object 參數填物件的 id；物件清單裡 order 越大越上層。座標和大小都是畫板的百分比，顏色用 #RRGGBB。要畫圖形庫沒有的形狀時用 path.add。做不到的事就不要輸出指令。\n可用指令：\n'+cat,'目前的畫板與物件：\n'+JSON.stringify(docSummary())+'\n\n使用者要求：'+text,4000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const r=runBatch(list);if(!r.ok&&!r.fail.length)throw new Error('AI 判斷這件事目前做不到');toast(`AI 完成 ${r.ok} 個動作`+(r.fail.length?`，${r.fail.length} 個沒成功（${r.fail[0]}）`:'')+'。不滿意按復原');}
(function(){const go=()=>{const t=$('#aiCmd').value.trim();if(!t)return toast('先打你想怎麼改');aiRun($('#aiCmdGo'),async()=>{await aiCommand(t);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});})();
window.raby={run:(id,args)=>{try{runCmd(id,args);S.noWelcome=true;commit();}catch(e){toast(e.message);}},batch:runBatch,commands:CMDS,summary:docSummary};
window.RABY_EXPORT=()=>new Promise(res=>{if(!S.objs.length){toast('畫板上還沒有東西');return res(null);}const u=URL.createObjectURL(new Blob([toSVG()],{type:'image/svg+xml'})),im=new Image();im.onload=()=>{const k=Math.min(2,4096/Math.max(S.doc.w,S.doc.h)),c=document.createElement('canvas');c.width=Math.round(S.doc.w*k);c.height=Math.round(S.doc.h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>res(b?{blob:b,name:'raby-ai.png'}:null),'image/png');};im.onerror=()=>{URL.revokeObjectURL(u);res(null);};im.src=u;});
window.RABY_IMPORT=f=>{S.noWelcome=true;showWelcome();return importFiles([f]);};

/* ---------- 介面 ---------- */
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
(function initUI(){
  const tb=$('#tools');TOOLS.forEach(([t,g,tip])=>{const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+(ICON[t]||'')+'</svg><span>'+(LABEL[t]||'')+'</span>';b.setAttribute('aria-label',tip);b.dataset.t=t;b.title=tip;{const mk=/\(([^)]+)\)\s*$/.exec(tip);if(mk){const i=el('i','kb',mk[1]);b.append(i);}}b.onclick=()=>setTool(t);tb.append(b);});
  const ps=$('#nPreset');ps.append(new Option('自訂',''));PRESETS.forEach(([n,w,h])=>ps.append(new Option(n,w+'x'+h)));ps.onchange=()=>{if(ps.value){const[w,h]=ps.value.split('x');$('#nW').value=w;$('#nH').value=h;}};
  $('#bNew').onclick=()=>{$('#nW').value=S.doc.w;$('#nH').value=S.doc.h;$('#dNew').showModal();};
  $('#nOk').onclick=()=>{S.noWelcome=false;S.doc={w:clamp(parseInt($('#nW').value)||1080,1,20000),h:clamp(parseInt($('#nH').value)||1080,1,20000),bg:$('#nBg').value,bgOn:!$('#nTrans').checked};S.objs=[];S.sel=[];S.edit=S.node=S.pen=null;$('#dNew').close();commit();fit();};
  $('#bImport').onclick=()=>$('#fImp').click();$('#fImp').onchange=e=>{importFiles([...e.target.files]);e.target.value='';};
  $('#bLoad').onclick=()=>$('#fPrj').click();$('#fPrj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{deserialize(await f.text());toast('專案已開啟');}catch(err){toast('開啟失敗：'+err.message);}};
  $('#bSave').onclick=()=>{download(new Blob([serialize()],{type:'application/json'}),`raby-ai-${stamp()}.json`);toast('專案已下載');};
  $('#bSvg').onclick=exportSVG;$('#bPng').onclick=exportPNG;$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bFit').onclick=fit;$('#bHelp').onclick=()=>window.rabyShowKeys&&rabyShowKeys();
  $('#lTop').onclick=()=>order('top');$('#lUp').onclick=()=>order('up');$('#lDown').onclick=()=>order('down');$('#lBot').onclick=()=>order('bot');$('#lDup').onclick=()=>duplicate(selObjs());$('#lDel').onclick=delSel;
  $('#oFill').oninput=()=>S.style.fill=$('#oFill').value;$('#oStroke').oninput=()=>S.style.stroke=$('#oStroke').value;$('#oSw').oninput=()=>S.style.sw=Math.max(0,parseFloat($('#oSw').value)||0);
  $('#oSides').oninput=()=>S.sides=clamp(parseInt($('#oSides').value)||5,3,40);$('#oStar').onchange=()=>S.star=$('#oStar').checked;
  $('#oGrid').onchange=()=>{S.grid=$('#oGrid').checked;render();};$('#oSnap').onchange=()=>S.snap=$('#oSnap').checked;$('#oGs').oninput=()=>{S.gs=clamp(parseInt($('#oGs').value)||20,2,500);render();};
})();
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files.length)importFiles([...e.dataTransfer.files]);});
addEventListener('paste',e=>{if(/INPUT|TEXTAREA/.test(document.activeElement.tagName))return;const fs=[...e.clipboardData.files];if(fs.length){e.preventDefault();importFiles(fs);return;}const t=e.clipboardData.getData('text/plain');if(t&&/^\s*<(\?xml|svg)/.test(t)){e.preventDefault();importSVG(t);return;}if(clip.length){const ids=[];clip.forEach(src=>{const n=clone(src);n.id=uid++;translate(n,clone(n),20,20);S.objs.push(n);ids.push(n.id);});regroup(S.objs.filter(o=>ids.includes(o.id)));clip=clip.map(c=>{const n=clone(c);translate(n,c,20,20);return n;});S.sel=ids;commit();}});
addEventListener('keydown',e=>{
  const ae=document.activeElement,typing=/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox',k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&k==='s'){e.preventDefault();$('#bSave').click();return;}
  if(typing){if(e.key==='Escape')ae.blur();return;}
  if(document.querySelector('dialog[open]'))return;
  if(e.code==='Space'){spaceDown=true;e.preventDefault();return;}
  if(mod){if(k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(k==='y'){e.preventDefault();redo();}
    else if(k==='d'){e.preventDefault();}else if(k==='a'&&e.shiftKey){e.preventDefault();setSel([]);}else if(k==='g'){e.preventDefault();e.shiftKey?ungroupSel():groupSel();}else if(k==='a'){e.preventDefault();setSel(S.objs.filter(o=>o.visible&&!o.locked).map(o=>o.id));}
    else if(k==='c'){clip=selObjs().map(clone);if(clip.length)toast('已複製');}
    else if(k===']'){e.preventDefault();order(e.shiftKey?'top':'up');}else if(k==='['){e.preventDefault();order(e.shiftKey?'bot':'down');}
    else if(k==='}'){e.preventDefault();order('top');}else if(k==='{'){e.preventDefault();order('bot');}
    else if(k==='0'){e.preventDefault();fit();}else if(k==='1'){e.preventDefault();S.zoom=1;render();}else if(k==='='||k==='+'){e.preventDefault();S.zoom=Math.min(32,S.zoom*1.25);render();}else if(k==='-'){e.preventDefault();S.zoom=Math.max(.02,S.zoom/1.25);render();}
    return;}
  const map={v:'select',a:'direct',p:'pen',n:'pencil',m:'rect',l:'ellipse','\\':'line',t:'text',i:'pick',h:'hand'};
  if(k==='d'||k==='x'){const f=S.style.fill,st=S.style.stroke;if(k==='d'){S.style.fill='#ffffff';S.style.stroke='#000000';}else{S.style.fill=st;S.style.stroke=f;}$('#oFill').value=S.style.fill;$('#oStroke').value=S.style.stroke;toast(k==='d'?'填色和外框回到預設（白色、黑色）':'已對調填色和外框');return;}
  if(map[k]){setTool(map[k]);return;}
  if(e.key==='Enter'||e.key==='Escape'){if(S.pen)finishPen();else if(e.key==='Escape'){S.edit=null;setSel([]);}return;}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();
    if(S.tool==='direct'&&S.node&&byId(S.edit)){const o=byId(S.edit),s=o.subs[S.node.si];s.nodes.splice(S.node.ni,1);S.node=null;if(s.nodes.length<2){o.subs.splice(o.subs.indexOf(s),1);}if(!o.subs.length){S.objs=S.objs.filter(x=>x!==o);S.sel=[];S.edit=null;}commit();}
    else if(S.pen){const o=byId(S.pen);if(o){o.subs[0].nodes.pop();if(!o.subs[0].nodes.length){S.objs=S.objs.filter(x=>x!==o);S.pen=null;S.sel=[];}}commit();}
    else delSel();return;}
  if(e.key.startsWith('Arrow')){const list=selObjs().filter(o=>!o.locked);if(!list.length)return;e.preventDefault();const s=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,dy=e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0;list.forEach(o=>translate(o,clone(o),dx,dy));render();refreshProps();clearTimeout(addEventListener.t);addEventListener.t=setTimeout(commit,400);}
});
addEventListener('keyup',e=>{if(e.code==='Space')spaceDown=false;});
window.RABY_BTNKEYS=[['#bImport','Ctrl+O','ctrl+o'],['#bLoad','Ctrl+Alt+O','ctrl+alt+o'],['#bNew','Ctrl+Alt+N','ctrl+alt+n'],['#bSave','Ctrl+S'],['#bSvg','Ctrl+Shift+E','ctrl+shift+e'],['#bPng','Ctrl+Alt+E','ctrl+alt+e'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bFit','Ctrl+0'],['#bHelp','?'],['#aiCmdGo','/'],['#lTop','Ctrl+Shift+]'],['#lUp','Ctrl+]'],['#lDown','Ctrl+['],['#lBot','Ctrl+Shift+['],['#lDel','Delete']];
window.RABY_KEYS=[['V A','選取、直接選取（跟 Illustrator 一樣）'],['P N','鋼筆、鉛筆'],['M L','矩形、橢圓'],['\\','直線'],['T I H','文字、滴管、手形'],['D／X','預設填色外框（白／黑）／對調填色和外框'],['/','跳到「叫 AI 畫」輸入框（我們獨有）'],['Ctrl+O／Ctrl+Alt+O','匯入 SVG 或圖片／開啟專案'],['Ctrl+Shift+E／Ctrl+Alt+E','匯出 SVG／匯出 PNG（我們自己定的）'],['Ctrl+Alt+N','新增畫布（瀏覽器會佔用 Ctrl+N）'],['空白鍵＋拖曳','移動畫面'],['Delete','刪除選取的東西'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['Ctrl+C／Ctrl+V','複製／貼上'],['Ctrl+G／Ctrl+Shift+G','群組／取消群組'],['Ctrl+A／Ctrl+Shift+A','全選／取消選取'],['Ctrl+] ／Ctrl+[','往上、往下一層（加 Shift 到最上、最下）'],['Ctrl+0／Ctrl+1','符合畫板／100%'],['Ctrl+＋／Ctrl+－','放大／縮小'],['方向鍵','微調位置（Shift 一次 10 格）'],['Ctrl+S','儲存專案'],['不能一樣的','Ctrl+D（再次變形）沒有做；多邊形、複製圖形用按鈕']];
new ResizeObserver(()=>render()).observe($('#stage'));
const _commit=commit;commit=function(){_commit();autosave();showWelcome();};const _restore=restore;restore=function(i){_restore(i);showWelcome();};
(function start(){setTool('select');let ok=false;try{const a=localStorage.getItem('raby_ai_auto');if(a){deserialize(a);ok=true;if(S.objs.length)toast('已還原上次的工作（按「新增」可重新開始）');}}catch(e){}
  if(!ok){commit();fit();}})();
window.__ai={addShape,aiDraw,SHAPES,boolOp,polyBool,flat,groupSel,setSel,S,commit,render,toSVG,parseD,importSVG,setTool,toPath,boxOf};
