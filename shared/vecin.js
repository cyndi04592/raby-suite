'use strict';
/* v482 向量匯入：把 .ai、PDF、SVG 變成向量工具裡可以改的物件（ai.html 載入；其他工具由 vecfile.js 用到才載入）。
   1. PDF 和 .ai（Illustrator 存檔時預設會帶一份 PDF 內容）用 PDF 工具自己的讀取、繪圖程式：
      抓 pdf.js「PDF 讀取」到「PDF 寫出」中間那段來跑（engine()），所以那段只能用自己裡面的東西，
      外面的只有 el、clamp、toast、Path2D。畫的時候給它一個假的畫布 Rec，不畫，只把每一筆記下來。
   2. SVG 用瀏覽器算好樣式和位置再記（svgPrims()）。
   兩邊記下來的格式一樣（下面叫「筆」，座標已經是畫板座標），最後都交給 build() 變成物件：
   {k:'path',subs,rule,fill,stroke,op,bm,clips,layer,hint}、{k:'img',…}、{k:'text',…} */
(()=>{
const VER=((document.currentScript||{}).src||'').split('?')[1];const EPS=1e-6;
const mul=(m,n)=>[m[0]*n[0]+m[1]*n[2],m[0]*n[1]+m[1]*n[3],m[2]*n[0]+m[3]*n[2],m[2]*n[1]+m[3]*n[3],m[4]*n[0]+m[5]*n[2]+n[4],m[4]*n[1]+m[5]*n[3]+n[5]];
const ap=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const inv=m=>{const d=m[0]*m[3]-m[1]*m[2]||1e-9;return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];};
const scl=m=>Math.sqrt(Math.abs(m[0]*m[3]-m[1]*m[2]))||1;
const nd=(x,y)=>({x,y,ix:x,iy:y,ox:x,oy:y,t:'c'});
const mapS=(subs,f)=>subs.map(s=>({closed:s.closed,nodes:s.nodes.map(n=>{const a=f(n.x,n.y),b=f(n.ix,n.iy),c=f(n.ox,n.oy);return{x:a[0],y:a[1],ix:b[0],iy:b[1],ox:c[0],oy:c[1],t:n.t||'c'};})}));

/* ---------- 記路徑：跟畫布一樣，點加進來的那一刻就換算座標 ---------- */
class Trail{
  constructor(){this.subs=[];this.cur=null;}
  m(p){this.cur={closed:false,nodes:[nd(p[0],p[1])]};this.subs.push(this.cur);}
  need(p){if(!this.cur)this.m(p);else if(this.cur.closed){const f=this.cur.nodes[0];this.m([f.x,f.y]);}}
  l(p){this.need(p);this.cur.nodes.push(nd(p[0],p[1]));}
  c(a,b,p){this.need(a);const q=this.cur.nodes[this.cur.nodes.length-1];q.ox=a[0];q.oy=a[1];const n=nd(p[0],p[1]);n.ix=b[0];n.iy=b[1];this.cur.nodes.push(n);}
  z(){const s=this.cur;if(!s||s.closed)return;s.closed=true;const f=s.nodes[0],e=s.nodes[s.nodes.length-1];if(s.nodes.length>2&&Math.hypot(f.x-e.x,f.y-e.y)<1e-3){f.ix=e.ix+(f.x-e.x);f.iy=e.iy+(f.y-e.y);s.nodes.pop();}}
  /* fill＝填色用：沒封閉的也當成封閉；只有一個點的拿掉 */
  out(fill){return this.subs.filter(s=>s.nodes.length>1).map(s=>{const o={closed:s.closed||fill,nodes:s.nodes.map(n=>({...n}))};if(fill&&!s.closed&&o.nodes.length>2){const f=o.nodes[0],e=o.nodes[o.nodes.length-1];if(Math.hypot(f.x-e.x,f.y-e.y)<1e-3){f.ix=e.ix;f.iy=e.iy;o.nodes.pop();}}return o;});}
}
/* 字的外框：pdf.js 的字形用 Path2D 存，換成會自己記住指令的 */
class Glyph extends Path2D{
  constructor(d){super(d);this.q=[];}
  moveTo(x,y){super.moveTo(x,y);this.q.push(['m',x,y]);}
  lineTo(x,y){super.lineTo(x,y);this.q.push(['l',x,y]);}
  bezierCurveTo(a,b,c,d,e,f){super.bezierCurveTo(a,b,c,d,e,f);this.q.push(['c',a,b,c,d,e,f]);}
  quadraticCurveTo(a,b,c,d){super.quadraticCurveTo(a,b,c,d);this.q.push(['q',a,b,c,d]);}
  closePath(){super.closePath();this.q.push(['z']);}
  trail(m){const t=new Trail();let x=0,y=0;for(const q of this.q){if(q[0]==='m'){t.m(ap(m,q[1],q[2]));x=q[1];y=q[2];}else if(q[0]==='l'){t.l(ap(m,q[1],q[2]));x=q[1];y=q[2];}
      else if(q[0]==='c'){t.c(ap(m,q[1],q[2]),ap(m,q[3],q[4]),ap(m,q[5],q[6]));x=q[5];y=q[6];}
      else if(q[0]==='q'){t.c(ap(m,x+2/3*(q[1]-x),y+2/3*(q[2]-y)),ap(m,q[3]+2/3*(q[1]-q[3]),q[4]+2/3*(q[2]-q[4])),ap(m,q[3],q[4]));x=q[3];y=q[4];}else t.z();}return t;}
}
/* 外框（含曲線鼓出去的地方） */
function bbS(subs){let a=1/0,b=1/0,c=-1/0,d=-1/0;const pt=(x,y)=>{if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>d)d=y;};
  for(const s of subs){const N=s.nodes;for(let i=0;i<N.length;i++){const p=N[i];pt(p.x,p.y);const q=N[i+1]||(s.closed?N[0]:null);if(!q)continue;if(p.ox===p.x&&p.oy===p.y&&q.ix===q.x&&q.iy===q.y)continue;
      for(const[k,o,e]of[['x','ox','ix'],['y','oy','iy']]){const p0=p[k],p1=p[o],p2=q[e],p3=q[k],A=-p0+3*p1-3*p2+p3,B=2*(p0-2*p1+p2),C=p1-p0,ts=[];if(Math.abs(A)<1e-9){if(Math.abs(B)>1e-9)ts.push(-C/B);}else{const D=B*B-4*A*C;if(D>=0){const r=Math.sqrt(D);ts.push((-B+r)/(2*A),(-B-r)/(2*A));}}
        for(const t of ts)if(t>0&&t<1){const u=1-t,v=u*u*u*p0+3*u*u*t*p1+3*u*t*t*p2+t*t*t*p3;if(k==='x')pt(v,p.y);else pt(p.x,v);}}}}
  return{x:a,y:b,w:c-a,h:d-b,r:c,b:d};}
/* 是不是正的長方形 */
function asRect(subs){if(subs.length!==1)return null;const n=subs[0].nodes;if(n.length<4||n.length>5)return null;const e=.02;if(n.length===5&&Math.hypot(n[4].x-n[0].x,n[4].y-n[0].y)>e)return null;
  for(let i=0;i<n.length;i++){const p=n[i];if(Math.abs(p.ix-p.x)>e||Math.abs(p.iy-p.y)>e||Math.abs(p.ox-p.x)>e||Math.abs(p.oy-p.y)>e)return null;}
  const v=Math.abs(n[0].x-n[1].x)<e;for(let i=0;i<4;i++){const p=n[i],q=n[(i+1)%4],vert=v?i%2===0:i%2===1;if(vert?Math.abs(p.x-q.x)>e:Math.abs(p.y-q.y)>e)return null;}
  const b=bbS(subs);return b;}
const rectSubs=b=>[{closed:true,nodes:[nd(b.x,b.y),nd(b.x+b.w,b.y),nd(b.x+b.w,b.y+b.h),nd(b.x,b.y+b.h)]}];
const inside=(a,b,e=.05)=>a.x>=b.x-e&&a.y>=b.y-e&&a.x+a.w<=b.x+b.w+e&&a.y+a.h<=b.y+b.h+e;
const inter=(a,b)=>{const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),r=Math.min(a.x+a.w,b.x+b.w),t=Math.min(a.y+a.h,b.y+b.h);return{x,y,w:Math.max(0,r-x),h:Math.max(0,t-y)};};
/* 好幾層剪裁合成最少：長方形的先合成一個，碰不到這個東西的拿掉。回傳 null＝整個被剪掉 */
function trimClips(clips,bb){let R=null;const other=[];for(const c of clips){const r=c.r===undefined?(c.r=asRect(c.subs)):c.r;if(r)R=R?inter(R,r):{x:r.x,y:r.y,w:r.w,h:r.h};else other.push(c);}
  if(R&&(R.w<1e-3||R.h<1e-3))return null;if(R){const i=inter(bb,R);if(i.w<=0&&bb.w>0||i.h<=0&&bb.h>0)return null;}
  const out=other.slice();if(R&&!inside(bb,R)){const small=other.find(c=>inside(c.bb||(c.bb=bbS(c.subs)),R));if(!small)out.unshift({subs:rectSubs(R),rule:'nonzero',r:R,rk:[R.x,R.y,R.w,R.h].map(v=>v.toFixed(2)).join()});}
  return out;}
/* 好幾層剪裁併成一個形狀：長方形用切的，其他用形狀運算；併不了的用最裡面那層 */
function one(cl){let a=cl[cl.length-1];for(let i=cl.length-2;i>=0;i--){const b=cl[i],r=b.r||asRect(b.subs);if(r){const s=cutRect(a.subs,r);if(s.length)a={subs:s,rule:a.rule};continue;}
    if(window.rabyBool){try{const P=rabyBool.make([a,b].map(s=>({subs:s.subs,rule:s.rule||'nonzero'}))).run(q=>q[0]&&q[1]);if(P.length&&!P.bad)a={subs:P.map(q=>({closed:true,nodes:q.nodes})),rule:'nonzero'};}catch(e){}}}
  return a;}
const pts=s=>flatS(s).map(z=>({x:z[0],y:z[1]}));
function flatS(s){const N=s.nodes,o=[];for(let i=0;i<N.length;i++){const p=N[i],q=N[(i+1)%N.length];o.push([p.x,p.y]);if(p.ox===p.x&&p.oy===p.y&&q.ix===q.x&&q.iy===q.y)continue;for(let k=1;k<16;k++){const t=k/16,u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;o.push([a*p.x+b*p.ox+c*q.ix+d*q.x,a*p.y+b*p.oy+c*q.iy+d*q.y]);}}return o;}
function cutRect(subs,r){if(inside(bbS(subs),r))return subs;const E=[[0,r.x,1],[0,r.x+r.w,-1],[1,r.y,1],[1,r.y+r.h,-1]],out=[];for(const s of subs){let P=flatS(s);for(const[ax,v,sg]of E){const o=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],ia=(a[ax]-v)*sg>=0,ib=(b[ax]-v)*sg>=0;if(ia)o.push(a);if(ia!==ib){const t=(v-a[ax])/(b[ax]-a[ax]);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}P=o;if(!P.length)break;}if(P.length>2)out.push({closed:true,nodes:P.map(z=>nd(z[0],z[1]))});}return out;}
const hex=v=>{if(typeof v!=='string')return'#000000';if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase();if(/^#[0-9a-f]{3}$/i.test(v))return'#'+[...v.slice(1)].map(c=>c+c).join('').toLowerCase();const m=v.match(/rgba?\(([^)]+)\)/);if(!m)return'#000000';return'#'+m[1].split(/[, /]+/).slice(0,3).map(n=>Math.min(255,Math.max(0,Math.round(parseFloat(n)))).toString(16).padStart(2,'0')).join('');};
/* 色標太密（PDF 的漸層是用函式算的）就拿掉可以從兩邊算出來的 */
function thinStops(st){const P=st.map(q=>[q[0],...[1,3,5].map(i=>parseInt(q[1].slice(i,i+2),16)),(q[2]==null?1:q[2])*255]);const keep=new Set([0,P.length-1]),go=(a,b)=>{let w=0,wi=-1;for(let i=a+1;i<b;i++){const k=(P[i][0]-P[a][0])/((P[b][0]-P[a][0])||1);let d=0;for(let c=1;c<5;c++)d=Math.max(d,Math.abs(P[a][c]+(P[b][c]-P[a][c])*k-P[i][c]));if(d>w){w=d;wi=i;}}if(w>3&&wi>0){keep.add(wi);go(a,wi);go(wi,b);}};go(0,P.length-1);return st.filter((q,i)=>keep.has(i));}

/* 填色乘上一個透明漸層：純色＝同色的透明漸層；漸層＝同一條線時逐點乘 */
function fade(f,g){const at=(st,t,i)=>{let a=st[0],b=st[st.length-1];if(t<=a[0])return a[i];if(t>=b[0])return b[i];for(let k=1;k<st.length;k++)if(t<=st[k][0]){a=st[k-1];b=st[k];break;}const u=(t-a[0])/((b[0]-a[0])||1);return i===1&&typeof a[1]==='string'?'#'+[1,3,5].map(j=>Math.round(parseInt(a[1].slice(j,j+2),16)*(1-u)+parseInt(b[1].slice(j,j+2),16)*u).toString(16).padStart(2,'0')).join(''):a[i]+(b[i]-a[i])*u;};
  if(f.t==='solid')return{t:g.t,p:g.p,q:g.q,st:g.st.map(z=>[z[0],f.c,z[1]])};const T=[...new Set([...f.st,...g.st].map(z=>+z[0].toFixed(4)))].sort((a,b)=>a-b);return{...f,st:T.map(t=>[t,at(f.st,t,1),at(g.st,t,1)])};}

/* ---------- 假畫布：只記錄 ---------- */
class Grad{constructor(k,a){this.k=k;this.a=a;this.st=[];}addColorStop(o,c){this.st.push([o,hex(c)]);}}
class Tile{constructor(cv){this.cv=cv;this.m=[1,0,0,1,0,0];}setTransform(m){this.m=[m.a,m.b,m.c,m.d,m.e,m.f];}}
class Rec{
  constructor(W,H,k,dx,dy){Object.assign(this,{W,H,k,dx,dy,prims:[],st:[],tr:new Trail(),lay:[],txt:null,first:true,
    s:{m:[1,0,0,1,0,0],fillStyle:'#000',strokeStyle:'#000',lineWidth:1,lineCap:'butt',lineJoin:'miter',miterLimit:10,dash:[],lineDashOffset:0,globalAlpha:1,globalCompositeOperation:'source-over',font:'',clips:[]}});
    for(const p of['fillStyle','strokeStyle','lineWidth','lineCap','lineJoin','miterLimit','lineDashOffset','globalAlpha','globalCompositeOperation','font'])Object.defineProperty(this,p,{get:()=>this.s[p],set:v=>{this.s[p]=v;}});}
  get __mesh(){return Math.max(1,Math.min(4,2000/Math.max(this.W,this.H)));}
  save(){this.st.push({...this.s});}restore(){if(this.st.length)this.s=this.st.pop();}
  setTransform(a,b,c,d,e,f){this.s.m=typeof a==='object'?[a.a,a.b,a.c,a.d,a.e,a.f]:[a,b,c,d,e,f];}
  setLineDash(a){this.s.dash=a.slice();}
  createLinearGradient(...a){return new Grad('lin',a);}createRadialGradient(...a){return new Grad('rad',a);}createPattern(cv){return new Tile(cv);}
  measureText(t){Rec.mx.font=this.s.font;return Rec.mx.measureText(t);}
  T(x,y){return ap(this.s.m,x,y);}
  P(x,y){return[x/this.k+this.dx,y/this.k+this.dy];}
  beginPath(){this.tr=new Trail();this.lastFill=null;}
  moveTo(x,y){this.tr.m(this.T(x,y));}lineTo(x,y){this.tr.l(this.T(x,y));}bezierCurveTo(a,b,c,d,e,f){this.tr.c(this.T(a,b),this.T(c,d),this.T(e,f));}closePath(){this.tr.z();}
  rect(x,y,w,h){const t=this.tr;t.m(this.T(x,y));t.l(this.T(x+w,y));t.l(this.T(x+w,y+h));t.l(this.T(x,y+h));t.z();}
  clip(r){const subs=this.tr.out(true);this.s.clips=[...this.s.clips,{subs,rule:r||'nonzero'}];}
  base(){return{op:this.s.globalAlpha,bm:this.s.globalCompositeOperation==='source-over'?'normal':this.s.globalCompositeOperation,clips:this.s.clips,layer:this.lay.length?this.lay.find(l=>l)||null:null};}
  push(p){const g=this.mg;if(g){this.mg=null;if(p.fill)p.fill=fade(p.fill,g);}this.prims.push(p);return p;}
  /* 透明遮罩裡只有一個漸層（最常見：漸層淡出）→ 記下來，下一筆的填色照它變透明 */
  async __sm(R,sm){const E=await engine(),c=Rec.sc||(Rec.sc=new WeakMap());let v=c.get(sm);if(v===undefined){v=null;try{const G=R.doc.res(sm.d.get('G'));if(G instanceof E.Stream&&!sm.d.get('TR')){const lum=(R.doc.res(sm.d.get('S'))||{}).s!=='Alpha',q=new Rec(this.W,this.H,this.k,0,0);q.first=false;q.sub=true;const fm=E.nmatrix(R.doc,G.dict.get('Matrix'))||E.MID,m=Object.assign({},R,{ctx:q,depth:R.depth+1,collect:false,gs:Object.assign(E.gs0(),{ctm:E.mmul(fm,sm.ctm)}),stack:[],hide:0,gm:1});
        await E.runOps(m,await E.opsOf(R.doc,G),R.doc.res(G.dict.get('Resources'))||R.res,m.gs.ctm,false);const P=q.prims;if(P.length===1&&P[0].k==='path'&&P[0].fill&&P[0].fill.p&&P[0].op===1&&!P[0].stroke){const f=P[0].fill;v={...f,st:f.st.map(z=>[z[0],lum?(.3*parseInt(z[1].slice(1,3),16)+.59*parseInt(z[1].slice(3,5),16)+.11*parseInt(z[1].slice(5,7),16))/255:(z[2]==null?1:z[2])])};}}}catch(e){v=null;}c.set(sm,v);}
    if(!v||this.sub)return false;this.mg=v;return true;}
  paint(st){if(st instanceof Grad){const m=this.s.m,a=st.a;let st2=st.st.slice();
      if(st.k==='lin'){const p=ap(m,a[0],a[1]),q=ap(m,a[2],a[3]),v=ap([m[0],m[1],m[2],m[3],0,0],-(a[3]-a[1]),a[2]-a[0]);/* 漸層線要跟等色線垂直（圖形被斜拉過時） */let ex=q[0]-p[0],ey=q[1]-p[1];const vl=v[0]*v[0]+v[1]*v[1];if(vl>EPS){const t=(ex*v[0]+ey*v[1])/vl;ex-=v[0]*t;ey-=v[1]*t;}return{t:'lin',p,q:[p[0]+ex,p[1]+ey],st:st2};}
      const k=scl(m),r0=a[2],r1=a[5],big=Math.max(r0,r1)||1;let c=r1>=r0?[a[3],a[4]]:[a[0],a[1]];if(r0>r1)st2=st2.map(q=>[1-q[0],q[1]]).reverse();const lo=Math.min(r0,r1)/big;if(lo>0){st2=st2.map(q=>[lo+(1-lo)*q[0],q[1]]);st2.unshift([0,st2[0][1]]);}
      /* 被壓扁的放射漸層：q＝長軸的邊，ra＝短軸÷長軸 */const p=ap(m,c[0],c[1]),[A,B,C,D]=m,e=(A*A+B*B+C*C+D*D)/2,f=Math.sqrt(Math.max(0,e*e-(A*D-B*C)**2)),s1=Math.sqrt(e+f),s2=Math.sqrt(Math.max(0,e-f)),G=(A*A+C*C-B*B-D*D)/2,H=A*B+C*D,an=f<1e-9?0:Math.atan2(H,G)/2,ra=s2/(s1||1);
      return ra>.995?{t:'rad',p,q:[p[0]+big*k,p[1]],st:st2}:{t:'rad',p,q:[p[0]+big*s1*Math.cos(an),p[1]+big*s1*Math.sin(an)],ra:+ra.toFixed(4),st:st2};}
    return{t:'solid',c:hex(st)};}
  strokeSt(){const k=scl(this.s.m),g=this.s.strokeStyle instanceof Grad?this.paint(this.s.strokeStyle):null;return{c:g?g.st[0][1]:hex(this.s.strokeStyle),g,w:this.s.lineWidth*k,cap:this.s.lineCap,join:this.s.lineJoin,dash:this.s.dash.map(d=>d*k)};}
  fill(a,b){
    if(a instanceof Glyph){const t=a.trail(this.s.m);if(this.txt)this.txt.subs.push(...t.out(true));else this.push({k:'path',subs:t.out(true),rule:'nonzero',fill:this.paint(this.s.fillStyle),...this.base()});return;}
    const subs=this.tr.out(true);if(!subs.length)return;this.lastFill=this.push({k:'path',subs,rule:a||'nonzero',fill:this.paint(this.s.fillStyle),...this.base()});}
  stroke(a){
    if(a instanceof Glyph){const st=this.strokeSt();if(this.txt)this.txt.stroke=st;else this.push({k:'path',subs:a.trail(this.s.m).out(false),rule:'nonzero',stroke:st,...this.base()});return;}
    const subs=this.tr.out(false);if(!subs.length)return;const b=this.base(),f=this.lastFill;
    if(f&&f===this.prims[this.prims.length-1]&&f.op===b.op&&f.bm===b.bm&&!f.stroke&&b.op===1){f.stroke=this.strokeSt();if(!this.tr.subs.some(s=>s.nodes.length>1&&!s.closed))return;f.subs=subs;return;}
    this.push({k:'path',subs,rule:'nonzero',stroke:this.strokeSt(),...b});}
  fillRect(x,y,w,h){if(this.first){this.first=false;return;}/* 第一筆是紙的白底 */
    const q=[this.T(x,y),this.T(x+w,y),this.T(x+w,y+h),this.T(x,y+h)];let subs=[{closed:true,nodes:q.map(p=>nd(p[0],p[1]))}],rule='nonzero';const page={x:0,y:0,w:this.W,h:this.H},b=this.base(),bb=bbS(subs);
    if(inside(page,bb,1)){/* 整頁塗滿再剪裁＝其實是用這個漸層填那個形狀 */const cl=trimClips(b.clips,page);if(!cl)return;const sh=cl.pop();if(sh){subs=sh.subs;rule=sh.rule;}else subs=rectSubs(page);b.clips=cl;}
    if(this.s.fillStyle instanceof Tile){this.tile(subs,rule,b);return;}
    this.push({k:'path',subs,rule,fill:this.paint(this.s.fillStyle),...b});}
  tile(subs,rule,b){const bb=inter(bbS(subs),{x:0,y:0,w:this.W,h:this.H});if(bb.w<.5||bb.h<.5)return;const cv=document.createElement('canvas');cv.width=Math.ceil(bb.w)+1;cv.height=Math.ceil(bb.h)+1;const x=cv.getContext('2d'),t=this.s.fillStyle,pt=x.createPattern(t.cv,'repeat');
    x.translate(-bb.x,-bb.y);pt.setTransform(new DOMMatrix(t.m));x.fillStyle=pt;x.fill(p2(subs),rule);this.push({k:'img',cv,m:[1,0,0,1,bb.x,bb.y],w:cv.width,h:cv.height,name:'花紋',...b});}
  drawImage(im){let w=im.width||im.naturalWidth,h=im.height||im.naturalHeight,m=this.s.m;if(!w||!h)return;
    if(w===this.W&&h===this.H&&m[0]===1&&m[3]===1&&!m[4]&&!m[5]){const c=crop(im);if(!c)return;im=c.cv;w=c.w;h=c.h;m=[1,0,0,1,c.x,c.y];}
    this.push({k:'img',cv:im,m,w,h,...this.base()});}
  fillText(t){if(this.txt)this.txt.css.push([t,this.s.m.slice(),this.s.font]);else this.push({k:'text',run:null,css:[[t,this.s.m.slice(),this.s.font]],subs:[],fill:this.paint(this.s.fillStyle),...this.base()});}
  strokeText(t){if(this.txt)this.txt.stroke=this.strokeSt();this.fillText(t);}
  __txt(R,rec){if(rec===undefined&&!this.txt){this.txt={k:'text',subs:[],css:[],tmode:R.gs.tmode%4,cssF:R.gs.font&&R.gs.font.css,F:R.gs.font};return;}
    const t=this.txt;this.txt=null;if(!t||!(t.subs.length||t.css.length))return;t.run=rec?{...rec,g:rec.g.slice()}:null;/* 後面的字會接到同一個 rec 上，先抄一份 */t.B=R.base;
    Object.assign(t,this.base(),{op:R.gs.fa*(R.gm||1),fill:t.tmode===1?null:{t:'solid',c:hex(R.uncolored||R.gs.fcss)},clips:this.s.clips});this.push(t);}
  __mc(R,a,res){if(!R){this.lay.pop();return;}let n=null;try{if(a[0]&&a[0].s==='OC'&&a[1]&&a[1].s){const pd=R.doc.res(res&&R.doc.res(res.get('Properties'))),v=pd instanceof Map?pd.get(a[1].s):null,d=R.doc.res(v);if(d instanceof Map){const nm=R.doc.res(d.get('Name'));if(nm&&nm.raw)n={id:v.n!=null?v.n:a[1].s,name:Rec.str(nm),vis:!(Rec.off&&Rec.off.has(v.n))};}}}catch(e){}this.lay.push(n);}
}
Rec.mx=document.createElement('canvas').getContext('2d');
function p2(subs){const p=new Path2D();for(const s of subs){const n=s.nodes;p.moveTo(n[0].x,n[0].y);for(let i=1;i<n.length;i++)p.bezierCurveTo(n[i-1].ox,n[i-1].oy,n[i].ix,n[i].iy,n[i].x,n[i].y);if(s.closed){const e=n[n.length-1];p.bezierCurveTo(e.ox,e.oy,n[0].ix,n[0].iy,n[0].x,n[0].y);p.closePath();}}return p;}
/* 整頁大小的透明圖（有透明遮罩的東西）只留有畫到的範圍 */
function crop(cv){const w=cv.width,h=cv.height,d=cv.getContext('2d').getImageData(0,0,w,h).data;let a=w,b=h,c=-1,e=-1;for(let y=0;y<h;y++)for(let x=0,i=y*w*4+3;x<w;x++,i+=4)if(d[i]){if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;e=y;}
  if(c<0)return null;const o=document.createElement('canvas');o.width=c-a+1;o.height=e-b+1;o.getContext('2d').drawImage(cv,-a,-b);return{cv:o,x:a,y:b,w:o.width,h:o.height};}

/* ---------- PDF 讀取程式 ---------- */
let eng=null;
function engine(){return eng||(eng=(async()=>{const r=await fetch('pdf.js'+(VER?'?'+VER:''));if(!r.ok)throw new Error('讀取 PDF 的程式沒有載入，請檢查網路再試一次');const s=await r.text(),a=s.indexOf('/* ============ PDF 讀取'),b=s.indexOf('/* ============ PDF 寫出');if(a<0||b<a)throw new Error('讀取 PDF 的程式版本不對，請重新整理');
    return new Function('Path2D','el','clamp','toast',s.slice(a,b)+'\nreturn{PDFDoc,renderPage,pageBase,ocOffOf,mapp,mmul,strBytes,sfnt,parseTT,ttCmds,t2Cmds,runOps,opsOf,gs0,nmatrix,Stream,Name,MID,unPredict,lzwDec,t1Cmds,t1Decrypt,glyphUni,ENC_STD,ENC_WIN,CSCMYK,meshTris,meshCv};')(Glyph,(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;},(v,p,q)=>Math.min(q,Math.max(p,v)),()=>{});})().catch(e=>{eng=null;throw e;}));}
async function openDoc(file){const E=await engine(),buf=await file.arrayBuffer(),h=new Uint8Array(buf,0,Math.min(1024,buf.byteLength)),head=String.fromCharCode(...h);
  if(!head.includes('%PDF-')){if(/%!PS|\xc5\xd0\xd3\xc6/.test(head)){Rec.E=E;const g=await rabyEps.prims(buf);return{eps:{prims:toBoard(g.prims,g.k,0,0,E),w:g.w,h:g.h,notes:g.notes,spotInks:g.spotInks},pages:[0]};}throw new Error('讀不懂這個檔案（不是 .ai 或 PDF）');}
  let pw,n=0;for(;;){try{const d=await E.PDFDoc.load(buf.slice(0),file.name,pw);const off=E.ocOffOf(d);d._off=off;d._oc=new Set();return d;}catch(e){if(!e.needPw||n>3)throw e;pw=await rabyAsk((n++?'密碼不對，再試一次：':'這個檔案有密碼：')+file.name,'',{pw:1});if(pw==null)throw new Error('沒有輸入密碼，沒有打開');}}}
async function pagePrims(doc,i,dx=0,dy=0){if(doc.eps)return doc.eps;const E=await engine(),pg=doc.pages[i],one=E.pageBase(pg,1),k=Math.min(4,Math.max(1,4000/Math.max(one.W,one.H))),pb=E.pageBase(pg,k);
  Rec.str=s=>{const b=E.strBytes(s.raw);if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be').decode(b.subarray(2));return new TextDecoder('windows-1252').decode(b);};Rec.off=doc._off;
  const rec=new Rec(pb.W,pb.H,k,0,0),cv={width:0,height:0,getContext:()=>rec};const r=await E.renderPage(pg,k,{canvas:cv,timeout:60000});
  const out=toBoard(rec.prims,k,dx,dy,E),w=(pb.box[2]-pb.box[0]),h=(pb.box[3]-pb.box[1]);return{prims:out,w:one.rot%180?h:w,h:one.rot%180?w:h,notes:r.notes};}
/* 假畫布的座標 → 畫板座標（1 單位＝1pt） */
function toBoard(P,k,dx,dy,E){const f=(x,y)=>[x/k+dx,y/k+dy],cm=new Map(),mapC=c=>{let q=cm.get(c);if(!q)cm.set(c,q={subs:mapS(c.subs,f),rule:c.rule,rk:null});return q;};
  const out=[];
  for(const p of P){const q={...p,clips:p.clips.map(mapC)};if(p.subs)q.subs=mapS(p.subs,f);if(p.stroke)q.stroke={...p.stroke,w:p.stroke.w/k,dash:p.stroke.dash.map(v=>v/k),g:p.stroke.g?{...p.stroke.g,p:f(...p.stroke.g.p),q:f(...p.stroke.g.q)}:null};if(p.fill&&p.fill.p)q.fill={...p.fill,p:f(...p.fill.p),q:f(...p.fill.q)};if(p.m)q.m=[p.m[0]/k,p.m[1]/k,p.m[2]/k,p.m[3]/k,...f(p.m[4],p.m[5])];
    if(p.k==='text'){q.css=p.css.map(c=>[c[0],[c[1][0]/k,c[1][1]/k,c[1][2]/k,c[1][3]/k,...f(c[1][4],c[1][5])],c[2]]);if(p.run)q.line=lineOf(p,E,f);else if(p.ln){const o=f(p.ln.x,p.ln.y);q.line={...p.ln,x:o[0],y:o[1],size:p.ln.size/k,len:p.ln.len/k};}}out.push(q);}
  return out;}
/* 一段字：文字內容、起點、方向、字級、長度 */
function lineOf(p,E,f){const r=p.run,B=p.B,M=E.mmul(r.m0,B),e=E.mapp(E.mmul(r.m1,B),0,0);if(!r.g.length||r.F.vert||r.F.t3)return null;const o=f(...E.mapp(B,r.g[0].x,r.g[0].y)),q=f(...e),u=r.g.map(g=>g.u||'').join('');if(!u||/\ufffd/.test(u)||r.g.some(g=>!g.u))return null;
  const cs=Math.hypot(M[0],M[1])||1,det=M[0]*M[3]-M[1]*M[2],z0=f(0,0),z1=f(0,1),k=Math.hypot(z1[0]-z0[0],z1[1]-z0[1]),size=Math.abs(r.fs)*Math.abs(det)/cs*k;if(!(size>.2)||det*(r.fs<0?-1:1)>0)return null;/* 左右顛倒的字不能變成一般文字 */
  const sk=Math.abs((M[0]*M[2]+M[1]*M[3])/det);const sg=r.fs*r.th<0?-1:1,cos=M[0]/cs*sg,sin=M[1]/cs*sg;return{text:u,x:o[0],y:o[1],cos,sin,size,len:(q[0]-o[0])*cos+(q[1]-o[1])*sin,name:r.F.name||'',bold:r.F.bold,italic:r.F.italic||(sk>.12&&sk<.6),serif:r.F.serif,mono:r.F.mono,cjk:/[\u3000-\u9fff\uf900-\ufaff]/.test(u)};}

/* ---------- 字型：檔案裡寫的字型名稱 → 這台電腦的字型 ---------- */
const KNOWN={MicrosoftJhengHei:'Microsoft JhengHei',MicrosoftYaHei:'Microsoft YaHei',PMingLiU:'PMingLiU',MingLiU:'MingLiU',DFKaiSB:'DFKai-SB','DFKai-SB':'DFKai-SB',TimesNewRoman:'Times New Roman',CourierNew:'Courier New',HelveticaNeue:'Helvetica Neue',Helvetica:'Helvetica',Times:'Times New Roman',Courier:'Courier New',Symbol:'Symbol',SourceHanSansTC:'Source Han Sans TC',NotoSansTC:'Noto Sans TC',NotoSansCJKtc:'Noto Sans CJK TC',PingFangTC:'PingFang TC'};
const FM=new Map();
function family(name){if(FM.has(name))return FM.get(name);const raw=name.replace(/#20/g,' '),m=raw.split(/[-,]/),wt=/thin|hairline/i.test(raw)?100:/extralight|ultralight/i.test(raw)?200:/light/i.test(raw)?300:/medium/i.test(raw)?500:/semi-?bold|demi/i.test(raw)?600:/extrabold|ultrabold|black|heavy/i.test(raw)?900:/bold/i.test(raw)?700:400;
  let b=m[0].replace(/(PS)?MT$/,'').replace(/(Bold|Italic|Regular|Oblique)+$/,'')||m[0];const sp=b.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2');const list=[KNOWN[b]||KNOWN[raw],raw,b,sp].filter((v,i,a)=>v&&a.indexOf(v)===i),ok=list.find(has);const r={fam:ok||KNOWN[b]||sp,ok:!!ok,w:wt};FM.set(name,r);return r;}
const HV=new Map();function has(n){if(HV.has(n))return HV.get(n);const x=Rec.mx,t='mmwwiiAG字永123',q='"'+n.replace(/["\\]/g,'')+'"';let ok=false;for(const g of['monospace','serif','sans-serif']){x.font='72px '+g;const a=x.measureText(t).width;x.font='72px '+q+','+g;if(Math.abs(x.measureText(t).width-a)>.5){ok=true;break;}}HV.set(n,ok);return ok;}
function cssFont(l){const f=family(l.name),gen=l.mono?'"Courier New",monospace':l.serif?(l.cjk?'"Noto Serif TC","PMingLiU","Songti TC",serif':'"Times New Roman","Noto Serif TC",serif'):l.cjk?'"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif':'Arial,"Noto Sans TC",sans-serif';
  return{font:(f.fam?'"'+f.fam.replace(/["\\]/g,'')+'",':'')+gen,w:f.w>400?f.w:l.bold?700:f.w,ok:f.ok};}

/* 一段一段的字接成一行；左邊（或中間）對齊、行距一樣的幾行併成一個文字物件 */
function joinText(P){const out=[];
  for(const p of P){const l=p.line,q=out[out.length-1],k=q&&q.k==='text'&&q.line;
    if(l&&k&&!l.off&&q.clipKey===p.clipKey&&p.op===q.op&&p.bm===q.bm&&p.layer===q.layer&&JSON.stringify([p.fill,p.stroke])===JSON.stringify([q.fill,q.stroke])&&l.name===k.name&&l.italic===k.italic&&Math.abs(l.size-k.size)<.02*k.size&&Math.abs(l.cos-k.cos)<.001&&Math.abs(l.sin-k.sin)<.001){
      const dx=l.x-k.x,dy=l.y-k.y,u=dx*k.cos+dy*k.sin,v=-dx*k.sin+dy*k.cos,gap=u-k.len,S=k.size;
      if(Math.abs(v)<.03*S&&gap>-.35*S&&gap<1.1*S){k.text+=(gap>.18*S&&!/\s$/.test(k.text)&&!/^\s/.test(l.text)?' ':'')+l.text;k.len=u+l.len;q.subs=q.subs.concat(p.subs);q.css=q.css.concat(p.css);q.n=(q.n||1)+1;continue;}}
    out.push(p.line?{...p,line:{...p.line}}:p);}
  const res=[];for(const p of out){const l=p.line;if(l){const t=l.text.replace(/\s+$/,'');if(!t.trim())continue;if(t!==l.text){const w=measure(l,l.text);if(w>0)l.len*=measure(l,t)/w;l.text=t;}l.lines=[{x:l.x,len:l.len,text:l.text,y:l.y}];}
    const q=res[res.length-1],k=q&&q.k==='text'&&q.line;
    if(l&&k&&q.clipKey===p.clipKey&&p.op===q.op&&p.bm===q.bm&&p.layer===q.layer&&JSON.stringify([p.fill,p.stroke])===JSON.stringify([q.fill,q.stroke])&&l.name===k.name&&l.italic===k.italic&&Math.abs(l.size-k.size)<.02*k.size&&Math.abs(l.cos-k.cos)<.001&&Math.abs(l.sin-k.sin)<.001&&Math.abs(k.sin)<.001){
      const a=k.lines,e=a[a.length-1],S=k.size,dy=l.y-e.y,ld=k.ld||0,left=Math.abs(l.x-e.x)<.06*S,mid=Math.abs((l.x+l.len/2)-(e.x+e.len/2))<.06*S,al=k.al||(left?'start':mid?'middle':null);
      if(dy>.85*S&&dy<2.2*S&&(!ld||Math.abs(dy-ld)<.03*S)&&al&&(al==='start'?left:mid)){k.ld=ld||dy;k.al=al;a.push(l.lines[0]);k.text+='\n'+l.text;q.subs=q.subs.concat(p.subs);q.css=q.css.concat(p.css);continue;}}
    res.push(p);}
  return res;}
function measure(l,t){const f=cssFont(l),x=Rec.mx;x.font=(l.italic?'italic ':'')+f.w+' 100px '+f.font;return x.measureText(t).width/100*l.size;}

/* ---------- 變成物件 ---------- */
const urls=new WeakMap();
function toURL(cv){if(typeof cv==='string')return cv;if(urls.has(cv))return urls.get(cv);let c=cv;if(!c.toDataURL){c=document.createElement('canvas');c.width=cv.width||cv.naturalWidth;c.height=cv.height||cv.naturalHeight;c.getContext('2d').drawImage(cv,0,0);}
  let op=true;const w=c.width,h=c.height;if(w*h>40000){const t=document.createElement('canvas');t.width=Math.min(w,400);t.height=Math.min(h,400);const x=t.getContext('2d');x.drawImage(c,0,0,t.width,t.height);const d=x.getImageData(0,0,t.width,t.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<255){op=false;break;}}else op=false;
  const u=op?c.toDataURL('image/jpeg',.94):c.toDataURL('image/png');urls.set(cv,u);return u;}
function imgObj(p){const m=p.m,w=p.w,h=p.h,sx=Math.hypot(m[0],m[1]),sy=Math.hypot(m[2],m[3]),det=m[0]*m[3]-m[1]*m[2],skew=Math.abs(m[0]*m[2]+m[1]*m[3])>.002*sx*sy;
  const c=ap(m,w/2,h/2);if(!skew){const ang=Math.atan2(m[1],m[0])*180/Math.PI;let src=p.cv,a=ang;if(det<0&&typeof src!=='string'){const f=document.createElement('canvas');f.width=w;f.height=h;const x=f.getContext('2d');/* 上下顛倒的先翻正 */x.setTransform(1,0,0,-1,0,h);x.drawImage(src,0,0,w,h);src=f;}
    if(typeof src==='string'||det>0||src!==p.cv){const W=w*sx,H=h*sy;if(Math.abs(Math.abs(a)-180)<.01&&det<0&&typeof src!=='string'){const f=document.createElement('canvas');f.width=w;f.height=h;const x=f.getContext('2d');x.setTransform(-1,0,0,-1,w,h);x.drawImage(src,0,0);src=f;a=0;}
      return newObj('image',{x:c[0]-W/2,y:c[1]-H/2,w:W,h:H,rot:Math.abs(a)<.01?0:a,href:toURL(src)});}}
  /* 斜拉過的圖片：照樣子重畫成一張透明底的圖 */
  const q=[ap(m,0,0),ap(m,w,0),ap(m,w,h),ap(m,0,h)],x0=Math.min(...q.map(z=>z[0])),y0=Math.min(...q.map(z=>z[1])),x1=Math.max(...q.map(z=>z[0])),y1=Math.max(...q.map(z=>z[1]));let k=Math.max(1/sx,1/sy);k=Math.min(k,6000/Math.max(x1-x0,y1-y0));const f=document.createElement('canvas');f.width=Math.max(1,Math.ceil((x1-x0)*k));f.height=Math.max(1,Math.ceil((y1-y0)*k));const x=f.getContext('2d');x.imageSmoothingQuality='high';x.setTransform(m[0]*k,m[1]*k,m[2]*k,m[3]*k,(m[4]-x0)*k,(m[5]-y0)*k);x.drawImage(p.cv,0,0);
  return newObj('image',{x:x0,y:y0,w:x1-x0,h:y1-y0,href:toURL(f)});}
function setFill(o,f,bb){if(!f){o.fill={t:'none',c:'#888888',c2:'#ffffff',a:0};return;}if(f.t==='solid'){o.fill={t:'solid',c:f.c,c2:'#ffffff',a:0,...(f.op!=null&&f.op<1?{}:{})};return;}
  const st=thinStops(f.st);if(st.length<2){o.fill={t:'solid',c:st[0]?st[0][1]:'#888888',c2:'#ffffff',a:0};return;}const g={t:f.t,c:st[0][1],c2:st[st.length-1][1],a:0,st:st.map(q=>q[2]!=null&&q[2]<1?[q[0],q[1],q[2]]:[q[0],q[1]])};const w=bb.w||1,h=bb.h||1;g.gl={x1:(f.p[0]-bb.x)/w,y1:(f.p[1]-bb.y)/h,x2:(f.q[0]-bb.x)/w,y2:(f.q[1]-bb.y)/h};if(f.ra)g.gl.ra=f.ra;o.fill=g;}
/* 外框漸層：我們的外框漸層只有頭尾兩色和角度（照外框算） */const strokeG=(o,g,bb)=>{if(!g||!g.st.length||!bb)return;const a=g.st[0],b=g.st[g.st.length-1];Object.assign(o.stroke,{t:g.t,c:a[1],c2:b[1],a:g.t==='lin'?Math.round(Math.atan2((g.q[1]-g.p[1])/(bb.h||1),(g.q[0]-g.p[0])/(bb.w||1))*180/Math.PI):0});};
const setStroke=(o,s)=>{o.stroke=s?{on:true,c:s.c,w:Math.max(.01,s.w),dash:s.dash&&s.dash.some(v=>v>0)?(s.dash.length%2?s.dash.concat(s.dash):s.dash).map(v=>+(v/Math.max(.01,s.w)).toFixed(4)).join(','):'',cap:s.cap||'butt',join:s.join||'miter'}:{on:false,c:'#000000',w:1,dash:'',cap:'butt',join:'miter'};};
function pathObj(p){let o;const h=p.hint,r=!h&&p.subs.length===1&&p.subs[0].closed?asRect(p.subs):null;
  if(h)o=newObj(h.type,{...h.a});else if(r&&r.w>.01&&r.h>.01)o=newObj('rect',{x:r.x,y:r.y,w:r.w,h:r.h,r:0});else{o=newObj('path',{subs:p.subs.map(s=>({closed:s.closed,nodes:s.nodes.map(n=>({...n}))}))});if(p.subs.length>1&&p.rule!=='evenodd')o.rule='nonzero';}
  setFill(o,p.fill,p.fill&&p.fill.p?bbS(p.subs):null);setStroke(o,p.stroke);if(p.stroke&&p.stroke.g)strokeG(o,p.stroke.g,bbS(p.subs));return o;}
function textObj(p){if(p.line.css)return svgLine(p);const l=p.line,f=cssFont(l),L=l.lines||[l],al=l.al||l.anchor||'start',o=newObj('text',{text:l.text,x:0,y:l.y,font:f.font,size:l.size,weight:String(f.w),anchor:al});if(l.italic)o.italic=true;if(l.ld)o.lh=l.ld/l.size;
  /* 字距調到跟原本一樣寬（電腦的字型跟檔案裡的不一定同寬） */let a=0,n=0;for(const q of L){const c=[...q.text].length-1;if(c>0&&q.len){a+=q.len-measure(l,q.text);n+=c;}}const ls=n&&l.fit!==false?Math.max(-120,Math.min(400,a/n/l.size*1000)):0;if(Math.abs(ls)>1.5)o.ls=+ls.toFixed(1);
  o.x=al==='middle'?L[0].x+L[0].len/2:l.x;setFill(o,p.fill||null);setStroke(o,p.stroke||null);
  const ang=Math.atan2(l.sin||0,l.cos==null?1:l.cos)*180/Math.PI;if(Math.abs(ang)>.02){o.rot=ang;o._at=[l.x,l.y];}return o;}
/* prims → 物件。text：'edit' 可以改字、'shape' 變成形狀（跟原本一模一樣）。回傳物件 id 清單 */
function build(prims,opt={}){let P=prims;const pid=new Map();let cn=0;const keyOf=c=>{if(c.rk)return c.rk;let k=pid.get(c);if(k==null){k='c'+(++cn);const b=bbS(c.subs),sg=[b.x,b.y,b.w,b.h].map(v=>v.toFixed(2)).join()+'|'+c.subs.map(s=>s.nodes.length).join()+'|'+c.subs.slice(0,3).map(s=>s.nodes.slice(0,8).map(n=>n.x.toFixed(2)+','+n.y.toFixed(2)).join(' ')).join('/');pid.set(c,sg);k=sg;}return k;};
  P=P.map(p=>{let bb;if(p.k==='img'){const q=[[0,0],[p.w,0],[p.w,p.h],[0,p.h]].map(z=>ap(p.m,z[0],z[1]));bb={x:Math.min(...q.map(z=>z[0])),y:Math.min(...q.map(z=>z[1]))};bb.w=Math.max(...q.map(z=>z[0]))-bb.x;bb.h=Math.max(...q.map(z=>z[1]))-bb.y;}else if(p.subs&&p.subs.length)bb=bbS(p.subs);else if(p.line){const S=p.line.size;bb={x:Math.min(p.line.x,p.line.x+p.line.len*p.line.cos)-S*.2,y:Math.min(p.line.y,p.line.y+p.line.len*p.line.sin)-S,w:Math.abs(p.line.len*p.line.cos)+S*.4,h:Math.abs(p.line.len*p.line.sin)+S*1.3};}else if(p.css&&p.css.length){const X=[],Y=[];for(const[t,m]of p.css){const z=100*Math.hypot(m[2],m[3])*(t.length+1);X.push(m[4]-z,m[4]+z);Y.push(m[5]-z,m[5]+z);}bb={x:Math.min(...X),y:Math.min(...Y)};bb.w=Math.max(...X)-bb.x;bb.h=Math.max(...Y)-bb.y;}else bb={x:0,y:0,w:0,h:0};
    if(p.stroke){const s=p.stroke.w/2;bb={x:bb.x-s,y:bb.y-s,w:bb.w+2*s,h:bb.h+2*s};}
    const cl=trimClips(p.clips||[],bb);if(!cl)return null;
    /* 長方形被長方形剪：直接把長方形縮小，不用遮色片 */
    if(p.k==='path'&&!p.stroke&&!p.hint&&cl.length===1&&cl[0].r&&(!p.fill||p.fill.t==='solid')){const r=asRect(p.subs);if(r){const i=inter(r,cl[0].r);if(i.w>0&&i.h>0)return{...p,subs:rectSubs(i),clips:[],clipKey:''};}}
    return{...p,clips:cl,clipKey:cl.map(keyOf).join('&')};}).filter(Boolean);
  if(opt.text==='edit'&&!P.some(p=>p.line&&p.line.css))P=joinText(P);else P=P.map(p=>p.k==='text'&&!p.line&&p.css.length?p:p);
  /* 圖層：同一個圖層的東西沒有被別的圖層打斷，才照檔案分圖層（不然上下順序會亂） */
  let useL=false;if(opt.layers){const seen=new Set();let last;useL=true;for(const p of P){const k=p.layer?p.layer.id:null;if(k!==last){if(seen.has(k)){useL=false;break;}seen.add(k);last=k;}}if(seen.size<2)useL=seen.size===1&&[...seen][0]!=null;}
  const tops=new Map(),ids=[],lay=new Map(),stats={path:0,text:0,img:0,clip:0};let run=null;
  const close=()=>{if(!run)return;const g=uid++;let last=null;{const c=one(run.clips);const m=newObj('path',{subs:c.subs.map(s=>({closed:true,nodes:s.nodes.map(n=>({...n}))}))});const r=asRect(c.subs);if(r){delete m.subs;Object.assign(m,{type:'rect',x:r.x,y:r.y,w:r.w,h:r.h,r:0});}else if(c.subs.length>1&&c.rule!=='evenodd')m.rule='nonzero';m.name='遮色片 '+m.id;setFill(m,null);setStroke(m,null);m.isMask=true;m.g=g;m.L=run.L;last=m;}
    run.objs.forEach(o=>{o.g=g;o.clipBy=last.id;});S.objs.push(last);ids.push(last.id);stats.clip++;run=null;};
  for(const p of P){const objs=[];
    if(p.k==='path')objs.push(pathObj(p));else if(p.k==='img'){objs.push(imgObj(p));if(p.name)objs[0].name=p.name+' '+objs[0].id;}
    else if(opt.text==='edit'&&p.line){const o=textObj(p);if(p.line.tp&&p.line.tp.subs.length){/* 沿路徑的字：路徑另外放一份看不見的 */const q=newObj('path',{subs:p.line.tp.subs});setFill(q,null);setStroke(q,null);q.name='文字路徑 '+q.id;S.objs.push(q);ids.push(q.id);o.tp=q.id;o.po=Math.max(0,Math.min(100,p.line.tp.po));o.x=p.line.tp.subs[0].nodes[0].x;o.y=p.line.tp.subs[0].nodes[0].y;delete o.rot;delete o._at;}objs.push(o);}
    else{if(p.subs.length){const o=pathObj({...p,rule:'nonzero'});const t=p.run?p.run.g.map(g=>g.u||'').join('').trim():'';if(t)o.name=t.slice(0,24);objs.push(o);}
      if(p.css.length)for(const q of cssRuns(p))objs.push(q);}
    for(const o of objs){stats[o.type==='image'?'img':o.type==='text'?'text':'path']++;if(p.op!=null&&p.op<1)o.opacity=Math.max(0,p.op);if(p.bm&&p.bm!=='normal')o.blend=p.bm;if(p.fxk){if(p.fxk.blur>0)o.fx={...(o.fx||{}),blur:+p.fxk.blur.toFixed(2)};if(p.fxk.sh)o.sh={...(o.sh||{}),on:true,...p.fxk.sh};}
      if(useL){const l=p.layer||{id:null,name:'圖層',vis:true};let L=lay.get(l.id);if(L==null){const n=addLayer(l.name||'圖層');n.vis=l.vis!==false;L=n.id;lay.set(l.id,L);}o.L=L;}
      if(p.clips.length){if(!run||run.key!==p.clipKey||run.L!==o.L){close();run={key:p.clipKey,clips:p.clips,objs:[],L:o.L};}run.objs.push(o);}else{close();if(p.top){let g=tops.get(p.top);if(!g)tops.set(p.top,g=uid++);o.g=g;}}
      S.objs.push(o);ids.push(o.id);}}
  close();
  /* 轉過的字：我們的字是繞外框中間轉，先量出沒轉的外框再把起點搬回原位 */
  const turn=ids.map(byId).filter(o=>o&&o._at);if(turn.length){render();for(const o of turn){const b=tboxes.get(o.id);const[x,y]=o._at;delete o._at;if(b){const cx=b.x+b.width/2,cy=b.y+b.height/2,a=o.rot*Math.PI/180,vx=o.x-cx,vy=o.y-cy;o.x+=x-(cx+vx*Math.cos(a)-vy*Math.sin(a));o.y+=y-(cy+vx*Math.sin(a)+vy*Math.cos(a));}}}
  return{ids,stats};}
/* 檔案沒帶字型、電腦也沒有外框可用的字：照位置放成一般文字 */
function cssRuns(p){const L=p.line;if(L){const o=textObj({...p,line:{...L,lines:[L]}});return[o];}
  const out=[];for(const[t,m,font]of p.css){const s=Math.hypot(m[2],m[3])*100,f=font.replace(/^(italic )?(\d+) 100px /,''),q=font.match(/^(italic )?(\d+)/)||[];const o=newObj('text',{text:t,x:m[4],y:m[5],font:f,size:s,weight:q[2]||'400',anchor:'start'});if(q[1])o.italic=true;setFill(o,p.fill||{t:'solid',c:'#000000'});setStroke(o,null);const a=Math.atan2(m[1],m[0])*180/Math.PI;if(Math.abs(a)>.02){o.rot=a;o._at=[m[4],m[5]];}out.push(o);}return out;}

/* ---------- 打開 .ai／PDF ---------- */
function parsePages(s,n){const out=[];for(const p of String(s||'').split(/[,，、\s]+/)){const m=p.match(/^(\d+)(?:[-~～](\d+|end)?)?$/);if(!m)continue;const a=+m[1],b=/[-~～]/.test(p)?(m[2]&&m[2]!=='end'?+m[2]:n):a;for(let i=a;i<=Math.min(b,n);i++)if(i>=1&&!out.includes(i-1))out.push(i-1);}return out;}
async function openPdf(file,o={}){const doc=await openDoc(file),n=doc.pages.length,name=file.name.replace(/\.[^.]+$/,'');
  let pages=o.pages==='all'?doc.pages.map((_,i)=>i):o.pages!=null?parsePages(o.pages,n):null;if(!pages){if(n===1||o.quiet)pages=doc.pages.map((_,i)=>i).slice(0,20);else{const v=await rabyAsk(`「${file.name}」有 ${n} 頁，要打開哪幾頁？每一頁會變成一個畫板`,n<=10?'1-'+n:'1-5');if(v==null)return null;pages=parsePages(v,n);}}
  if(!pages.length)throw new Error('沒有這一頁（這個檔案有 '+n+' 頁）');
  const got=[],notes=new Set();let x=0,y=0,rh=0;for(let i=0;i<pages.length;i++){if(pages.length>1&&!o.quiet)toast(`正在讀第 ${i+1}／${pages.length} 頁…`);const g=await pagePrims(doc,pages[i]);g.no=pages[i]+1;if(i&&i%5===0){x=0;y+=rh+60;rh=0;}g.x=x;g.y=y;x+=g.w+60;rh=Math.max(rh,g.h);g.notes.forEach(t=>notes.add(t));got.push(g);}
  if(!got.some(g=>g.prims.length))throw new Error('這個檔案裡沒有看到任何圖形');
  /* 字怎麼處理 */
  let text=o.text;const L=got.flatMap(g=>g.prims.filter(p=>p.k==='text')),miss=[...new Set(L.filter(p=>p.line&&!family(p.line.name).ok).map(p=>family(p.line.name).fam||p.line.name))].filter(Boolean);
  if(!text){if(!L.length||o.quiet)text='edit';else{const r=await rabyChoose('檔案裡的字要怎麼放進來？',[['edit','可以改字',miss.length?`這台電腦沒有這些字型：${miss.slice(0,4).join('、')}${miss.length>4?' 等 '+miss.length+' 種':''}，會先用相近的字型`:'用這台電腦的同一套字型，之後還可以改內容'],['shape','保持原本的樣子','字變成形狀，跟原本一模一樣，但不能再改字']],{def:miss.length?1:0});if(r==null)return null;text=r;}}
  let where=o.into;if(!where)where=!S.objs.length?'new':o.quiet?'new':await rabyChoose('要開在哪裡？',[['new','打開成新的畫板','目前畫面上的東西會收起來（按 Ctrl+Z 可以回來）'],['here','放進目前的畫板','跟現在的東西放在一起']],{def:0});if(where==null)return null;
  const shift=(p,dx,dy,k)=>{if(!dx&&!dy&&k===1)return p;const f=(a,b)=>[a*k+dx,b*k+dy],q={...p};if(p.subs)q.subs=mapS(p.subs,f);if(p.stroke)q.stroke={...p.stroke,w:p.stroke.w*k,dash:p.stroke.dash.map(v=>v*k),g:p.stroke.g?{...p.stroke.g,p:f(...p.stroke.g.p),q:f(...p.stroke.g.q)}:null};if(p.fill&&p.fill.p)q.fill={...p.fill,p:f(...p.fill.p),q:f(...p.fill.q)};if(p.m)q.m=[p.m[0]*k,p.m[1]*k,p.m[2]*k,p.m[3]*k,...f(p.m[4],p.m[5])];if(p.css)q.css=p.css.map(c=>[c[0],[c[1][0]*k,c[1][1]*k,c[1][2]*k,c[1][3]*k,...f(c[1][4],c[1][5])],c[2]]);if(p.line){const z=f(p.line.x,p.line.y);q.line={...p.line,x:z[0],y:z[1],size:p.line.size*k,len:p.line.len*k};}
    q.clips=p.clips.map(c=>{const m=c._m||(c._m=new Map()),key=dx+','+dy+','+k;let v=m.get(key);if(!v)m.set(key,v={subs:mapS(c.subs,f),rule:c.rule});return v;});return q;};
  const all={ids:[],stats:{path:0,text:0,img:0,clip:0}},add=(prims,opt)=>{const r=build(prims,opt);all.ids.push(...r.ids);for(const k in r.stats)all.stats[k]+=r.stats[k];return r;};
  if(where==='new'){S.noWelcome=true;if(typeof showWelcome==='function')showWelcome();const f=got[0];S.objs=[];S.sel=[];S.edit=S.node=S.pen=null;S.curB=0;S.curL=null;S.doc={w:+f.w.toFixed(2),h:+f.h.toFixed(2),bg:'#ffffff',bgOn:true,ppi:72,name0:got.length>1?'第 '+f.no+' 頁':name.slice(0,30)||'畫板 1'};normLayers();const L0=S.doc.layers[0].id;
    got.forEach((g,i)=>{if(i){const b=addBoard({name:'第 '+g.no+' 頁',x:g.x,y:g.y,w:g.w,h:g.h});S.doc.boards=S.doc.boards.map(q=>q.id===b.id?{...q,w:+g.w.toFixed(2),h:+g.h.toFixed(2),ppi:72}:q);}S.curL=L0;add(g.prims.map(p=>shift(p,g.x,g.y,1)),{text,layers:got.length===1});});S.curB=0;
    if(S.doc.layers.length>1&&!S.objs.some(q=>q.L===L0)){S.doc.layers=S.doc.layers.filter(l=>l.id!==L0);S.curL=S.doc.layers[S.doc.layers.length-1].id;}else S.curL=L0;S.sel=[];}
  else{const b=curBoard(),pk=boardPpi(b)/72;let ox=0;const tw=got.reduce((a,g)=>a+g.w*pk+20,-20),th=Math.max(...got.map(g=>g.h*pk)),k=Math.min(1,b.w/tw,b.h/th),keep=S.curL;for(const g of got){add(g.prims.map(p=>shift(p,b.x+(b.w-tw*k)/2+ox,b.y+(b.h-g.h*pk*k)/2,pk*k)),{text});ox+=(g.w*pk+20)*k;}S.curL=keep;S.sel=all.ids.slice();}
  const inks=window.aiSpot&&aiSpot.fromFile?aiSpot.fromFile(doc.spotInks||doc.eps&&doc.eps.spotInks):0;if(inks)notes.add('有 '+inks+' 個特別色版，放在文件色票');
  S._lbl='打開 '+file.name.slice(0,20);setTool('select');commit();if(where==='new')fit();
  if(notes.size||miss.length&&text==='edit')toast(`已打開 ${file.name}：${all.stats.path} 個形狀、${all.stats.text} 段文字、${all.stats.img} 張圖片。${miss.length&&text==='edit'?'沒有的字型先用相近的代替：'+miss.slice(0,3).join('、')+'。':''}${[...notes].join('；')}`);else toast(`已打開 ${file.name}：${all.stats.path} 個形狀、${all.stats.text} 段文字、${all.stats.img} 張圖片`);
  return{pages:got.length,...all.stats,missingFonts:miss,notes:[...notes],layers:S.doc.layers.length};}

/* ---------- SVG：瀏覽器算樣式，記成同一種格式 ---------- */
function svgPrims(s){const XL='http://www.w3.org/1999/xlink',href=e=>e.getAttribute('href')||e.getAttributeNS(XL,'href')||'',byU=v=>{const m=String(v||'').match(/url\(["']?#([^"')]+)["']?\)/);return m?s.querySelector('#'+CSS.escape(m[1])):null;},notes=new Set();
  /* <use> 展開成真的東西 */for(let r=0;r<6;r++){const u=[...s.querySelectorAll('use')].filter(e=>!e._d);if(!u.length)break;for(const e of u){e._d=1;const t=s.querySelector('#'+CSS.escape(href(e).slice(1)||'_'));if(!t||t.contains(e)){e.remove();continue;}const g=document.createElementNS('http://www.w3.org/2000/svg','g');for(const a of[...e.attributes])if(!/^(x|y|width|height|href|xlink:href)$/.test(a.name))g.setAttribute(a.name,a.value);g.setAttribute('transform',(e.getAttribute('transform')||'')+` translate(${parseFloat(e.getAttribute('x'))||0} ${parseFloat(e.getAttribute('y'))||0})`);
      let c=t.cloneNode(true);c.removeAttribute('id');if(t.tagName.toLowerCase()==='symbol'){const n=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const a of[...t.attributes])if(a.name!=='id')n.setAttribute(a.name,a.value);['width','height'].forEach(k=>{if(e.getAttribute(k))n.setAttribute(k,e.getAttribute(k));});n.append(...c.childNodes);c=n;}g.append(c);e.replaceWith(g);}}
  const NSV='http://www.w3.org/2000/svg';
  /* 圖片沒寫寬高、或比例跟框不一樣：從檔案開頭讀原本的大小 */
  const imgSize=h=>{const q=/^data:image\/[^,]*;base64,([\s\S]*)/.exec(h);if(!q)return null;try{const b=atob(q[1].replace(/\s+/g,'').slice(0,400000).replace(/=+$/,'').replace(/^((?:.{4})*).{0,3}$/,'$1')),c=i=>b.charCodeAt(i);if(b.startsWith('\x89PNG'))return[c(16)*16777216+(c(17)<<16)+(c(18)<<8)+c(19),(c(20)<<24)+(c(21)<<16)+(c(22)<<8)+c(23)];if(b.startsWith('GIF8'))return[c(6)|c(7)<<8,c(8)|c(9)<<8];if(c(0)===255&&c(1)===216)for(let i=2;i<b.length-9;){if(c(i)!==255){i++;continue;}const t=c(i+1);if(t>=0xc0&&t<=0xcf&&t!==0xc4&&t!==0xc8&&t!==0xcc)return[c(i+7)<<8|c(i+8),c(i+5)<<8|c(i+6)];i+=2+(c(i+2)<<8|c(i+3));}}catch(e){}return null;};
  /* 線的箭頭（marker）：照位置、方向、線粗放大，變成真的形狀 */
  const markers=e=>{const cs=getComputedStyle(e),ms=byU(cs.markerStart),mm=byU(cs.markerMid),me=byU(cs.markerEnd);if(!ms&&!mm&&!me)return;const S=subsOf(e).filter(q=>q.nodes.length);if(!S.length)return;const V=[];S.forEach(q=>{const N=q.nodes,n=N.length;N.forEach((z,i)=>{const pv=i?N[i-1]:q.closed?N[n-1]:null,nx=i<n-1?N[i+1]:q.closed?N[0]:null,far=(...L)=>{for(const[a,b,c,d]of L)if(Math.hypot(c-a,d-b)>1e-6)return[c-a,d-b];return null;},A=pv&&far([z.ix,z.iy,z.x,z.y],[pv.ox,pv.oy,z.x,z.y],[pv.x,pv.y,z.x,z.y]),B=nx&&far([z.x,z.y,z.ox,z.oy],[z.x,z.y,nx.ix,nx.iy],[z.x,z.y,nx.x,nx.y]);V.push([z.x,z.y,A,B]);});if(q.closed)V.push([N[0].x,N[0].y,V[V.length-n][2],V[V.length-n][3]]);});
    const an=v=>Math.atan2(v[1],v[0]),box=document.createElementNS(NSV,'g');for(const a of['transform','clip-path','mask'])if(e.hasAttribute(a))box.setAttribute(a,e.getAttribute(a));box.style.opacity=cs.opacity;box.style.display=cs.display;const sw=parseFloat(cs.strokeWidth)||0;
    const put=(k,[x,y,A,B],where)=>{if(!k)return;const num=(n,d)=>{const v=k[n]&&k[n].baseVal;return v&&k.hasAttribute(n)?v.value:d;},mw=num('markerWidth',3),mh=num('markerHeight',3),vb=k.hasAttribute('viewBox')?k.viewBox.baseVal:null,or=(k.getAttribute('orient')||'0').trim();let a=0;if(/^auto/.test(or)){const p=A&&an(A),q=B&&an(B);a=A&&B?Math.atan2(Math.sin(p)+Math.sin(q),Math.cos(p)+Math.cos(q)):A?p:B?q:0;if(where==='s'&&or==='auto-start-reverse')a+=Math.PI;a=a*180/Math.PI;}else a=parseFloat(or)||0;
      const s=k.getAttribute('markerUnits')==='userSpaceOnUse'?1:sw,z=vb&&vb.width>0&&vb.height>0?Math.min(mw/vb.width,mh/vb.height):1;if(!(s*z>0))return;const g=document.createElementNS(NSV,'g'),kc=getComputedStyle(k);g.setAttribute('transform',`translate(${x} ${y}) rotate(${a}) scale(${s*z}) translate(${-num('refX',0)} ${-num('refY',0)})`);for(const p of['fill','stroke','strokeWidth','fillOpacity','strokeOpacity','strokeLinejoin','strokeLinecap','strokeDasharray','fillRule','opacity'])g.style[p]=kc[p];
      for(const c of k.childNodes)g.append(c.cloneNode(true));g.querySelectorAll('*').forEach(c=>{for(const p of['fill','stroke']){const v=c.getAttribute(p)||c.style[p];if(v==='context-stroke')c.style[p]=cs.stroke;else if(v==='context-fill')c.style[p]=cs.fill;}});for(const p of['fill','stroke'])if(kc[p]==='context-stroke')g.style[p]=cs.stroke;else if(kc[p]==='context-fill')g.style[p]=cs.fill;box.append(g);};
    put(ms,V[0],'s');for(let i=1;i<V.length-1;i++)put(mm,V[i],'m');put(me,V[V.length-1],'e');if(box.childNodes.length)e.after(box);};
  /* 濾鏡：單純的模糊、陰影看得懂，其他的跳過 */
  const filt=f=>{const K=[...f.children].filter(k=>/^fe/i.test(k.tagName)),n=(k,a)=>parseFloat(k.getAttribute(a))||0,T=K.map(k=>k.tagName.toLowerCase());if(T.length===1&&T[0]==='fegaussianblur')return{blur:n(K[0],'stdDeviation')};if(T.length===1&&T[0]==='fedropshadow'){const c=getComputedStyle(K[0]);return{sh:{dx:n(K[0],'dx'),dy:n(K[0],'dy'),blur:n(K[0],'stdDeviation')*2,c:hex(c.floodColor),a:parseFloat(c.floodOpacity)}};}
    /* 設計軟體匯出的陰影：位移＋模糊＋一個顏色 */const of=K.filter((k,i)=>T[i]==='feoffset'),bl=K.filter((k,i)=>T[i]==='fegaussianblur'),cm=K.filter((k,i)=>T[i]==='fecolormatrix').map(k=>(k.getAttribute('values')||'').trim().split(/[\s,]+/).map(Number)).filter(v=>v.length===20),fl=K.find((k,i)=>T[i]==='feflood'&&!/^(BackgroundImageFix)$/.test(k.getAttribute('result')||''));
    if(of.length===1&&bl.length<=1&&T.every(t=>/^fe(flood|colormatrix|offset|gaussianblur|blend|merge|composite)$/.test(t))&&!K.some(k=>/^(arithmetic|out)$/.test(k.getAttribute('operator')||'')&&k.getAttribute('operator')==='arithmetic')){let c='#000000',a=1;const v=cm[cm.length-1];if(v&&cm.length){c='#'+[4,9,14].map(i=>Math.round(Math.max(0,Math.min(1,v[i]))*255).toString(16).padStart(2,'0')).join('');a=v[18];}if(fl&&!(cm.length>1)){const q=getComputedStyle(fl);if(parseFloat(q.floodOpacity)>0){c=hex(q.floodColor);a=parseFloat(q.floodOpacity);}}return{sh:{dx:n(of[0],'dx'),dy:n(of[0],'dy'),blur:bl.length?n(bl[0],'stdDeviation')*2:0,c,a}};}return null;};
  const subsOf=(e)=>{const g=n=>parseFloat(e.getAttribute(n))||0,L=n=>{try{return e[n].baseVal.value;}catch(x){return g(n);}},tag=e.tagName.toLowerCase();let d='';
    if(tag==='path')d=e.getAttribute('d')||'';
    else if(tag==='rect'){const x=L('x'),y=L('y'),w=L('width'),h=L('height');if(!(w>0&&h>0))return[];let rx=e.hasAttribute('rx')?L('rx'):L('ry'),ry=e.hasAttribute('ry')?L('ry'):rx;rx=Math.min(rx,w/2);ry=Math.min(ry,h/2);d=rx>0&&ry>0?`M${x+rx} ${y}H${x+w-rx}A${rx} ${ry} 0 0 1 ${x+w} ${y+ry}V${y+h-ry}A${rx} ${ry} 0 0 1 ${x+w-rx} ${y+h}H${x+rx}A${rx} ${ry} 0 0 1 ${x} ${y+h-ry}V${y+ry}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z`:`M${x} ${y}H${x+w}V${y+h}H${x}Z`;}
    else if(tag==='circle'||tag==='ellipse'){const cx=L('cx'),cy=L('cy'),rx=tag==='circle'?L('r'):L('rx'),ry=tag==='circle'?L('r'):L('ry');if(!(rx>0&&ry>0))return[];d=`M${cx-rx} ${cy}A${rx} ${ry} 0 1 1 ${cx+rx} ${cy}A${rx} ${ry} 0 1 1 ${cx-rx} ${cy}Z`;}
    else if(tag==='line')d=`M${L('x1')} ${L('y1')}L${L('x2')} ${L('y2')}`;
    else if(tag==='polyline'||tag==='polygon'){const p=(e.getAttribute('points')||'').trim().split(/[\s,]+/).map(parseFloat);if(p.length<4)return[];d='M'+p.join(' ')+(tag==='polygon'?'Z':'');}
    return d?parseD(d):[];};
  [...s.querySelectorAll('path,line,polyline,polygon')].forEach(e=>{if(!e.closest('defs,clipPath,mask,pattern,symbol,marker'))try{markers(e);}catch(x){console.warn('marker',x);}});
  const MX=e=>{const m=e.getCTM();return m?[m.a,m.b,m.c,m.d,m.e,m.f]:null;};
  const tm=e=>{const l=e.gradientTransform&&e.gradientTransform.baseVal.consolidate();return l?[l.matrix.a,l.matrix.b,l.matrix.c,l.matrix.d,l.matrix.e,l.matrix.f]:[1,0,0,1,0,0];};
  const grad=(g,e,m,op)=>{const ch=[g];for(let q=g;ch.length<8;){const h=href(q);if(!h||h[0]!=='#')break;q=s.querySelector('#'+CSS.escape(h.slice(1)));if(!q||ch.includes(q))break;ch.push(q);}
    const at=(n,d)=>{for(const q of ch)if(q.hasAttribute(n))return q.getAttribute(n);return d;},tag=g.tagName.toLowerCase(),obj=at('gradientUnits','objectBoundingBox')!=='userSpaceOnUse',stops=(ch.find(q=>q.querySelector('stop'))||g).querySelectorAll('stop');let last=0;
    const st=[...stops].map(q=>{const c=getComputedStyle(q),v=q.getAttribute('offset')||'0';last=Math.max(last,Math.min(1,Math.max(0,/%/.test(v)?parseFloat(v)/100:parseFloat(v)||0)));const cc=c.stopColor.match(/rgba?\(([^)]+)\)/),al=cc&&cc[1].split(/[, /]+/)[3];return[last,hex(c.stopColor),(parseFloat(c.stopOpacity)??1)*(al!=null?parseFloat(al):1)*op];});if(!st.length)return null;
    const t0=ch.find(q=>q.hasAttribute('gradientTransform'));let M=t0?tm(t0):[1,0,0,1,0,0];const bb=e.getBBox();if(obj)M=mul(M,[bb.width,0,0,bb.height,bb.x,bb.y]);M=mul(M,m);const vb=s.viewBox.baseVal,W=vb&&vb.width||s.width.baseVal.value,H=vb&&vb.height||s.height.baseVal.value;
    const n=(k,d,full)=>{const v=at(k,d);return/%/.test(v)?parseFloat(v)/100*(obj?1:full):parseFloat(v);};
    const G=new Grad(tag==='lineargradient'?'lin':'rad',[]);G.st=st;if(G.k==='lin')G.a=[n('x1','0%',W),n('y1','0%',H),n('x2','100%',W),n('y2','0%',H)];else{const cx=n('cx','50%',W),cy=n('cy','50%',H),r=n('r','50%',Math.sqrt((W*W+H*H)/2));G.a=[cx,cy,n('fr','0%',W)||0,cx,cy,r];}
    const F=Rec.prototype.paint.call({s:{m:M}},G);if(obj&&G.k==='lin'){/* 外框不是正方形時，漸層方向照拉過的樣子 */}F.st=st.length===1?[[0,st[0][1],st[0][2]],[1,st[0][1],st[0][2]]]:F.st;return F;};
  const paintOf=(v,e,m,op)=>{if(!v||v==='none')return null;if(/url\(/.test(v)){const g=byU(v);if(!g)return null;const t=g.tagName.toLowerCase();if(/gradient$/.test(t))return grad(g,e,m,op);notes.add('花紋填色變成單色');return{t:'solid',c:'#888888',op};}const a=v.match(/rgba?\(([^)]+)\)/),al=a&&a[1].split(/[, /]+/)[3];const o=(al!=null?parseFloat(al):1)*op;if(o<=0)return null;return{t:'solid',c:hex(v),op:o};};
  const out=[],gm=new Map(),clipC=new Map();
  const clipOfEl=(c,e)=>{const key=c,m0=MX(e);if(!m0)return null;let units=[1,0,0,1,0,0];if(c.getAttribute('clipPathUnits')==='objectBoundingBox'){const b=e.getBBox();units=[b.width,0,0,b.height,b.x,b.y];}const id=c.id+'|'+m0.map(v=>v.toFixed(3))+'|'+units.map(v=>v.toFixed(3));if(clipC.has(id))return clipC.get(id);const subs=[];let rule='nonzero';for(const q of c.querySelectorAll('rect,circle,ellipse,polygon,polyline,path')){const l=q.transform&&q.transform.baseVal.consolidate(),t=l?[l.matrix.a,l.matrix.b,l.matrix.c,l.matrix.d,l.matrix.e,l.matrix.f]:[1,0,0,1,0,0],M=mul(mul(t,units),m0);if(getComputedStyle(q).clipRule==='evenodd')rule='evenodd';subs.push(...mapS(subsOf(q).map(z=>({closed:true,nodes:z.nodes})),(x,y)=>ap(M,x,y)));}const r=subs.length?{subs,rule}:null;clipC.set(id,r);return r;};
  const SHP='rect,circle,ellipse,line,polyline,polygon,path,text,image';
  /* 遮罩裡只有「全白的形狀」（或白底上挖黑洞）＝剪裁。回傳 undefined＝這個遮罩沒作用，null＝看不懂 */
  const maskClip=(k,e)=>{const L=[...k.querySelectorAll(SHP)],alpha=/alpha/.test(getComputedStyle(k).maskType||'')||/alpha/.test(k.getAttribute('mask-type')||'');if(!L.length)return null;const W=[],B=[];for(const q of L){const c=getComputedStyle(q);if(/^(text|image|line)$/i.test(q.tagName)||c.stroke!=='none'&&parseFloat(c.strokeWidth)>0||c.display==='none')return null;let o=parseFloat(c.fillOpacity)*parseFloat(c.opacity);for(let z=q.parentNode;z&&z!==k;z=z.parentNode)o*=parseFloat(getComputedStyle(z).opacity);if(c.fill==='none'||o<=0)continue;const p=paintOf(c.fill,q,[1,0,0,1,0,0],o);if(!p||p.t!=='solid'||p.op<.99)return null;const h=parseInt(p.c.slice(1),16),l=(.2126*(h>>16)+.7152*(h>>8&255)+.0722*(h&255))/255;if(alpha||l>.99)B.length?W.push(null):W.push(q);else if(l<.01)B.push(q);else return null;}
    if(!W.length||W.includes(null))return null;const bb=e.getBBox();if(!B.length&&W.length===1&&/^rect$/i.test(W[0].tagName)&&k.getAttribute('maskContentUnits')!=='objectBoundingBox'){const r=W[0],f=n=>r[n].baseVal.value;if(!r.getAttribute('transform')&&f('x')<=bb.x+.01&&f('y')<=bb.y+.01&&f('x')+f('width')>=bb.x+bb.width-.01&&f('y')+f('height')>=bb.y+bb.height-.01&&!f('rx'))return undefined;}
    const m0=MX(e);if(!m0)return null;const units=k.getAttribute('maskContentUnits')==='objectBoundingBox'?[bb.width,0,0,bb.height,bb.x,bb.y]:[1,0,0,1,0,0],one=q=>{let t=[1,0,0,1,0,0];for(let z=q;z&&z!==k;z=z.parentNode){const l=z.transform&&z.transform.baseVal.consolidate();if(l)t=mul(t,[l.matrix.a,l.matrix.b,l.matrix.c,l.matrix.d,l.matrix.e,l.matrix.f]);}const M=mul(mul(t,units),m0);return mapS(subsOf(q).map(z=>({closed:true,nodes:z.nodes})),(x,y)=>ap(M,x,y));};
    const subs=[...W,...B].flatMap(one);return subs.length?{subs,rule:B.length||W.length===1&&getComputedStyle(W[0]).fillRule==='evenodd'?'evenodd':'nonzero'}:null;};
  s.querySelectorAll(SHP).forEach(e=>{if(e.closest('defs,clipPath,mask,pattern,symbol,marker'))return;const m=MX(e);if(!m)return;const cs=getComputedStyle(e);if(cs.visibility==='hidden')return;let op=1,top=e,bm='normal',fe=null;const clips=[];
    for(let q=e;q&&q!==s;q=q.parentNode){const c=q===e?cs:getComputedStyle(q);if(c.display==='none')return;op*=parseFloat(c.opacity);if(c.mixBlendMode&&c.mixBlendMode!=='normal'&&bm==='normal')bm=c.mixBlendMode;const cp=c.clipPath&&c.clipPath!=='none'?byU(c.clipPath):null;if(cp){const v=clipOfEl(cp,q);if(v)clips.unshift(v);}const mk=c.mask&&/url\(/.test(c.mask)?byU(c.mask):null;if(mk){const v=maskClip(mk,q);if(v)clips.unshift(v);else if(v===null)notes.add('有的透明遮罩沒有帶進來');}const fu=c.filter&&c.filter!=='none'?byU(c.filter):null;if(fu){const v=filt(fu);if(v&&(q===e||q.querySelectorAll(SHP).length===1||v.blur!=null)&&!fe)fe={v,q};else notes.add('有的濾鏡效果沒有帶進來');}else if(c.filter&&c.filter!=='none')notes.add('有的濾鏡效果沒有帶進來');if(q.parentNode===s)top=q;}
    if(!(op>0))return;const sc=scl(m),tag=e.tagName.toLowerCase(),fxk=fe?(()=>{const k=scl(MX(fe.q)||m),v=fe.v;return v.blur!=null?{blur:v.blur*k}:{sh:{...v.sh,dx:v.sh.dx*k,dy:v.sh.dy*k,blur:v.sh.blur*k}};})():null,base={op,bm,clips,fxk,layer:null,top:top!==e&&/^(g|svg)$/i.test(top.tagName)&&top.childElementCount>1?top:null};
    const fo=parseFloat(cs.fillOpacity),so=parseFloat(cs.strokeOpacity);let fill=/^(line|image)$/.test(tag)?null:paintOf(cs.fill,e,m,isNaN(fo)?1:fo);const sp=tag==='image'?null:paintOf(cs.stroke,e,m,isNaN(so)?1:so),sw=parseFloat(cs.strokeWidth);
    const stroke=sp&&sw>0?{c:sp.t==='solid'?sp.c:sp.st[0][1],op:sp.op==null?1:sp.op,w:sw*sc,cap:cs.strokeLinecap||'butt',join:/^(miter|round|bevel)$/.test(cs.strokeLinejoin)?cs.strokeLinejoin:'miter',dash:cs.strokeDasharray&&cs.strokeDasharray!=='none'?cs.strokeDasharray.split(/[\s,]+/).map(v=>parseFloat(v)*sc):[],g:sp.t!=='solid'?sp:null}:null;
    const put=p=>{/* 填色和外框的透明度不一樣時分成兩個 */const f=p.fill&&p.fill.t==='solid'&&p.fill.op<1?p.fill.op:1,q=p.stroke&&p.stroke.op<1?p.stroke.op:1;if(p.fill&&p.stroke&&f!==q){out.push({...p,stroke:null,op:p.op*f});out.push({...p,fill:null,op:p.op*q});}else out.push({...p,op:p.op*(p.fill?f:q)});};
    if(tag==='image'){let w=e.width.baseVal.value,h=e.height.baseVal.value,x=e.x.baseVal.value,y=e.y.baseVal.value;const z=imgSize(href(e));if(z&&z[0]&&z[1]){if(!(w>0)&&!(h>0)){w=z[0];h=z[1];}else if(!(w>0))w=h*z[0]/z[1];else if(!(h>0))h=w*z[1]/z[0];const pa=(e.getAttribute('preserveAspectRatio')||'xMidYMid meet').trim();if(!/^none/.test(pa)&&!/slice/.test(pa)){/* 照原本比例放進框裡 */const k=Math.min(w/z[0],h/z[1]),W=z[0]*k,H=z[1]*k;x+=(w-W)*(/xMin/.test(pa)?0:/xMax/.test(pa)?1:.5);y+=(h-H)*(/YMin/.test(pa)?0:/YMax/.test(pa)?1:.5);w=W;h=H;}}if(w>0&&h>0)out.push({k:'img',cv:href(e),m:mul([1,0,0,1,x,y],m),w,h,...base});return;}
    if(tag==='text'&&e.querySelector('textPath')){const tp=e.querySelector('textPath'),pe=s.querySelector('#'+CSS.escape(href(tp).slice(1)||'_')),L=svgText(e,m,cs);if(pe&&L.length&&e.querySelectorAll('textPath').length===1){const l=pe.transform&&pe.transform.baseVal.consolidate(),M0=l?mul([l.matrix.a,l.matrix.b,l.matrix.c,l.matrix.d,l.matrix.e,l.matrix.f],m):m,so=(tp.getAttribute('startOffset')||'0').trim();let po=parseFloat(so)||0;if(!/%$/.test(so))try{po=po/pe.getTotalLength()*100;}catch(x){po=0;}const c2=getComputedStyle(tp);
      put({k:'text',line:{...L[0],text:tp.textContent.replace(/\s+/g,' ').trim(),sin:0,cos:1,tp:{subs:mapS(subsOf(pe),(x,y)=>ap(M0,x,y)),po}},subs:[],css:[],fill:paintOf(c2.fill,e,m,isNaN(fo)?1:fo),stroke,...base});return;}}
    if(tag==='text'){svgText(e,m,cs).forEach(l=>put({k:'text',line:l,subs:[],css:[],fill:l.fill?paintOf(l.fill,e,m,isNaN(fo)?1:fo):fill,stroke,...base}));return;}
    let subs=subsOf(e);if(!subs.length)return;if(fill&&!stroke)subs=subs.filter(q=>q.nodes.length>1);if(!subs.length||(!fill&&!stroke))return;const M=mapS(subs,(x,y)=>ap(m,x,y)),diag=Math.abs(m[1])<EPS&&Math.abs(m[2])<EPS&&m[0]>0&&m[3]>0;let hint=null;
    if(diag&&(tag==='rect'||tag==='circle'||tag==='ellipse')){const b=bbS(M);if(tag==='rect'){const r=(e.rx?Math.max(e.rx.baseVal.value,e.ry.baseVal.value):0)*sc;if(Math.abs(m[0]-m[3])<1e-6*m[0]||!r)hint={type:'rect',a:{x:b.x,y:b.y,w:b.w,h:b.h,r:Math.min(r,b.w/2,b.h/2)}};}else hint={type:'ellipse',a:{cx:b.x+b.w/2,cy:b.y+b.h/2,rx:b.w/2,ry:b.h/2}};}
    put({k:'path',subs:M,rule:cs.fillRule==='evenodd'?'evenodd':'nonzero',fill,stroke,hint,...base});});
  return{prims:out,notes};}
/* SVG 文字：有自己位置的 tspan 各自變成一段 */
function svgText(e,m,cs0){const out=[],pre=/pre/.test(cs0.whiteSpace)||e.getAttribute('xml:space')==='preserve',P=[];let cur=null;
  const walk=(n,ps)=>{for(const c of n.childNodes){if(c.nodeType===3){let t=c.nodeValue;t=pre?t.replace(/[\r\n\t]/g,' '):t.replace(/[\r\n\t ]+/g,' ');if(!t||(!cur&&!t.trim()))continue;const st=n;if(!cur||cur.el!==st&&ps.b){cur={el:st,t:'',at:ps};P.push(cur);}if(cur.el!==st&&cur.el!==n){const a=getComputedStyle(cur.el),b=getComputedStyle(st);if(a.fill!==b.fill||a.fontFamily!==b.fontFamily||a.fontSize!==b.fontSize||a.fontWeight!==b.fontWeight||a.fontStyle!==b.fontStyle){cur={el:st,t:'',at:ps};P.push(cur);}}cur.t+=t;ps.b=false;}
      else if(/^(tspan|a|textPath)$/i.test(c.nodeName)){const br=['x','y','dy'].some(k=>c.hasAttribute(k));walk(c,br?{b:true}:ps);}}};walk(e,{b:true});
  let from=0;const all=e.textContent;const n=e.getNumberOfChars?e.getNumberOfChars():0;
  for(const p of P){const t=p.t.trim();if(!t)continue;const cs=getComputedStyle(p.el);/* 在畫面上的第幾個字（瀏覽器已經把多的空白收掉） */let x=null,y=null,a=0,len=0;try{const shown=chars(e,n),i=shown.indexOf(t.replace(/\s+/g,' '),from);if(i>=0){const s0=e.getStartPositionOfChar(i),e0=e.getEndPositionOfChar(i+t.replace(/\s+/g,' ').length-1);x=s0.x;y=s0.y;a=e.getRotationOfChar(i)*Math.PI/180;len=Math.hypot(e0.x-s0.x,e0.y-s0.y);from=i+1;}}catch(err){}
    if(x==null){x=parseFloat(e.getAttribute('x'))||0;y=parseFloat(e.getAttribute('y'))||0;}
    const o=ap(m,x,y),v=[m[0]*Math.cos(a)+m[2]*Math.sin(a),m[1]*Math.cos(a)+m[3]*Math.sin(a)],hv=Math.hypot(v[0],v[1])||1,sc=scl(m),fam=cs.fontFamily||'sans-serif',ls=parseFloat(cs.letterSpacing);const an=P.length===1?cs0.textAnchor:'start',L=len*hv;
    out.push({text:t,x:o[0]+(an==='middle'?v[0]/hv*L/2:an==='end'?v[0]/hv*L:0),y:o[1]+(an==='middle'?v[1]/hv*L/2:an==='end'?v[1]/hv*L:0),cos:v[0]/hv,sin:v[1]/hv,size:(parseFloat(cs.fontSize)||16)*sc,len:L,css:fam,wt:cs.fontWeight,anchor:an||'start',italic:/italic|oblique/.test(cs.fontStyle),name:'',fit:false,ls:(()=>{const fs=parseFloat(cs.fontSize)||16;let q=ls||0;/* 有指定字的總寬（textLength）：差的平均加在字距 */const E=p.el.hasAttribute&&p.el.hasAttribute('textLength')?p.el:P.length===1&&e.hasAttribute('textLength')?e:null,w=E&&parseFloat(E.getAttribute('textLength')),n=[...t].length;if(w>0&&n>1){const c=svgText.c||(svgText.c=document.createElement('canvas').getContext('2d'));c.font=`${cs.fontStyle} ${cs.fontWeight} 100px ${cs.fontFamily}`;q=(w-c.measureText(t).width*fs/100)/n;}return q/fs*1000;})(),ul:/underline/.test(cs.textDecorationLine||cs.textDecoration||''),fill:P.length>1?cs.fill:null});}
  return out;}
function chars(e,n){/* 瀏覽器實際排出來的字：照 SVG 規則收空白 */let s='';const pre=/pre/.test(getComputedStyle(e).whiteSpace);const w=(q)=>{for(const c of q.childNodes)if(c.nodeType===3)s+=c.nodeValue;else if(c.nodeType===1&&!/^(title|desc)$/i.test(c.nodeName))w(c);};w(e);if(!pre)s=s.replace(/[\r\n\t ]+/g,' ').trim();return s;}
function svgLine(p){const l=p.line,o=newObj('text',{text:l.text,x:l.x,y:l.y,font:l.css,size:l.size,weight:String(l.wt||400),anchor:l.anchor});if(l.italic)o.italic=true;if(Math.abs(l.ls)>.5)o.ls=+l.ls.toFixed(1);if(l.ul)o.ul=true;setFill(o,p.fill,null);setStroke(o,p.stroke);const a=Math.atan2(l.sin,l.cos)*180/Math.PI;if(Math.abs(a)>.02){o.rot=a;o._at=[l.x,l.y];}return o;}
/* 筆 → SVG 文字（給其他工具用：v485）。字一律是外框；k＝寬高放大幾倍（viewBox 不變） */
function toSVG(P,w,h,k=1){const q=v=>+(+v).toFixed(3),X=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),D=S=>S.map(s=>{const n=s.nodes;let d='M'+q(n[0].x)+' '+q(n[0].y);const g=(a,b)=>a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y?'L'+q(b.x)+' '+q(b.y):'C'+[a.ox,a.oy,b.ix,b.iy,b.x,b.y].map(q).join(' ');for(let i=1;i<n.length;i++)d+=g(n[i-1],n[i]);if(s.closed)d+=g(n[n.length-1],n[0])+'Z';return d;}).join('');
  let defs='',id=0;const cid=new Map(),grad=f=>{const i='v'+(++id),st=thinStops(f.st).map(z=>`<stop offset="${q(z[0])}" stop-color="${z[1]}"${z[2]!=null&&z[2]<1?` stop-opacity="${q(z[2])}"`:''}/>`).join('');if(f.t==='lin')defs+=`<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${q(f.p[0])}" y1="${q(f.p[1])}" x2="${q(f.q[0])}" y2="${q(f.q[1])}">${st}</linearGradient>`;else{const a=Math.atan2(f.q[1]-f.p[1],f.q[0]-f.p[0])*180/Math.PI;defs+=`<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${q(f.p[0])}" cy="${q(f.p[1])}" r="${q(Math.hypot(f.q[0]-f.p[0],f.q[1]-f.p[1]))}"${f.ra?` gradientTransform="translate(${q(f.p[0])} ${q(f.p[1])}) rotate(${q(a)}) scale(1 ${f.ra}) rotate(${q(-a)}) translate(${q(-f.p[0])} ${q(-f.p[1])})"`:''}>${st}</radialGradient>`;}return'url(#'+i+')';};
  const pt=f=>!f?'none':f.t==='solid'?f.c:grad(f),out=[];
  for(const p of P){if(p.layer&&p.layer.vis===false)continue;let bb=null;if(p.k==='img'){const c=[[0,0],[p.w,0],[p.w,p.h],[0,p.h]].map(z=>ap(p.m,z[0],z[1]));bb={x:Math.min(...c.map(z=>z[0])),y:Math.min(...c.map(z=>z[1]))};bb.w=Math.max(...c.map(z=>z[0]))-bb.x;bb.h=Math.max(...c.map(z=>z[1]))-bb.y;}else if(p.subs&&p.subs.length){bb=bbS(p.subs);if(p.stroke){const z=p.stroke.w/2;bb={x:bb.x-z,y:bb.y-z,w:bb.w+2*z,h:bb.h+2*z};}}const cl=bb?trimClips(p.clips||[],bb):p.clips||[];if(!cl)continue;
    let s='';const a=(p.op!=null&&p.op<1?` opacity="${q(p.op)}"`:'')+(!cl.length&&p.bm&&p.bm!=='normal'?` style="mix-blend-mode:${p.bm}"`:'');
    if(p.k==='img')s=`<image${a} width="${p.w}" height="${p.h}" transform="matrix(${p.m.map(v=>+v.toFixed(6)).join(' ')})" preserveAspectRatio="none" href="${X(toURL(p.cv))}"/>`;
    else{if(p.subs&&p.subs.length){const k2=p.stroke;s=`<path${a} d="${D(p.subs)}" fill="${pt(p.fill)}"${p.rule==='evenodd'?' fill-rule="evenodd"':''}${k2?` stroke="${k2.g?grad(k2.g):k2.c}" stroke-width="${q(k2.w)}" stroke-linecap="${k2.cap||'butt'}" stroke-linejoin="${k2.join||'miter'}" stroke-miterlimit="10"${k2.dash&&k2.dash.some(v=>v>0)?` stroke-dasharray="${k2.dash.map(q).join(' ')}"`:''}`:''}/>`;}
      for(const[t,m,f]of p.css||[]){const z=f.match(/^(italic )?(\d+) 100px (.*)$/)||[];s+=`<text${a} transform="matrix(${m.map(v=>+v.toFixed(6)).join(' ')})" font-size="100" font-family="${X(z[3]||'sans-serif')}" font-weight="${z[2]||400}"${z[1]?' font-style="italic"':''} fill="${pt(p.fill)}">${X(t)}</text>`;}}
    if(!s)continue;cl.forEach((c,i)=>{let n=cid.get(c.rk||c);if(!n){n='k'+(++id);cid.set(c.rk||c,n);defs+=`<clipPath id="${n}"><path d="${D(c.subs)}"${c.rule==='evenodd'?' clip-rule="evenodd"':''}/></clipPath>`;}s=`<g clip-path="url(#${n})"${i===cl.length-1&&p.bm&&p.bm!=='normal'?` style="mix-blend-mode:${p.bm}"`:''}>${s}</g>`;});out.push(s);}
  return`<svg xmlns="http://www.w3.org/2000/svg" width="${q(w*k)}" height="${q(h*k)}" viewBox="0 0 ${q(w)} ${q(h)}">${defs?'<defs>'+defs+'</defs>':''}${out.join('')}</svg>`;}
window.rabyVecIn={_:{Rec,Trail,p2},toSVG,parsePages,openPdf,build,svgPrims,svgLine,engine,pagePrims,openDoc,bbS,family};
})();
