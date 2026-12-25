/* 形狀運算（向量的聯集、相減、交集、分割、形狀組合、橡皮擦、美工刀都用這一支）。v569
   以前先把曲線切成很多小直線再算、算完重新描一次曲線，所以：錨點會跑位、只有兩個錨點的葉子不能算、有洞的不能算、邊貼著邊會掉一塊。
   現在直接用曲線算：交點剪開，留下來的每一段都是原本那條曲線的一部分，沒碰到的錨點和把手原封不動。

   做法（平面切分）：
   1. 每段曲線先在最左右上下的地方剪開，變成「往一個方向走」的小段（外框＝兩端點的框，好算）。
   2. 兩兩找交點（框對半切＋牛頓法），端點落在別人線上的也剪開（貼著的邊就會變成一模一樣的兩段）。
   3. 端點靠得很近的併成同一點；一模一樣的邊併成一條，記住每個形狀在這條邊上走了幾次（wind）。
   4. 每條邊從中間射一條水平或垂直線，數每個形狀的圈數 → 邊的左右兩側各在哪些形狀裡面。
   5. 「左右一邊要、一邊不要」的邊留下來，要的那側放左邊，每個頂點往左轉到底，接成一圈一圈（外圈和洞方向相反）。
   6. 同一條曲線剪開又接在一起的，併回原本那一段。

   形狀＝{subs:[{nodes:[{x,y,ix,iy,ox,oy}]}],rule:'evenodd'|'nonzero'}，都當成封閉的。
   rabyBool.make(shapes)→arr；arr.run(sig=>要不要) 回傳 [{nodes,area}]（sig[k]＝在不在第 k 個形狀裡）；
   arr.regions() 回傳切開的每一塊 {ins,loops}；arr.merge([第幾塊…]) 把那幾塊合起來；arr.minus(k,[第幾塊…]) 第 k 個形狀扣掉那幾塊；rabyBool.islands(loops) 分成一塊一塊（外圈＋洞）。 */
window.rabyBool=(function(){
  const lerp=(a,b,t)=>a+(b-a)*t;
  const at=(s,t)=>{if(s.l)return[lerp(s.p[0],s.p[6],t),lerp(s.p[1],s.p[7],t)];const p=s.p,u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return[a*p[0]+b*p[2]+c*p[4]+d*p[6],a*p[1]+b*p[3]+c*p[5]+d*p[7]];};
  const dv=(s,t)=>{const p=s.p;if(s.l)return[p[6]-p[0],p[7]-p[1]];const u=1-t,a=3*u*u,b=6*u*t,c=3*t*t;return[a*(p[2]-p[0])+b*(p[4]-p[2])+c*(p[6]-p[4]),a*(p[3]-p[1])+b*(p[5]-p[3])+c*(p[7]-p[5])];};
  function cut(p,t0,t1){/* 取 t0～t1 那一段 */
    const split=(q,t)=>{const m=(i,j)=>[lerp(q[i],q[j],t),lerp(q[i+1],q[j+1],t)],a=m(0,2),b=m(2,4),c=m(4,6),d=[lerp(a[0],b[0],t),lerp(a[1],b[1],t)],e=[lerp(b[0],c[0],t),lerp(b[1],c[1],t)],f=[lerp(d[0],e[0],t),lerp(d[1],e[1],t)];return[[q[0],q[1],...a,...d,...f],[...f,...e,...c,q[6],q[7]]];};
    let q=p;if(t1<1)q=split(q,t1)[0];if(t0>0)q=split(q,t1>0?t0/t1:0)[1];return q;}
  function roots(p0,p1,p2,p3){/* 導數＝0 的 t */const a=-p0+3*p1-3*p2+p3,b=2*(p0-2*p1+p2),c=p1-p0,o=[];if(Math.abs(a)<1e-12*(Math.abs(b)+Math.abs(c)+1e-30)){if(b)o.push(-c/b);}else{const d=b*b-4*a*c;if(d>0){const s=Math.sqrt(d);const q=-.5*(b+(b<0?-s:s));o.push(q/a);if(q)o.push(c/q);}}return o.filter(t=>t>1e-6&&t<1-1e-6);}

  function make(shapes){
    /* ---- 1. 小段 ---- */
    const src=[];let x0=1e30,y0=1e30,x1=-1e30,y1=-1e30;
    shapes.forEach((sh,k)=>(sh.subs||[]).forEach(s=>{const n=s.nodes||[];if(!n.length)return;for(let i=0;i<n.length;i++){const a=n[i],b=n[(i+1)%n.length],l=a.ox===a.x&&a.oy===a.y&&b.ix===b.x&&b.iy===b.y;if(l&&a.x===b.x&&a.y===b.y)continue;const p=[a.x,a.y,a.ox,a.oy,b.ix,b.iy,b.x,b.y];if(p.some(v=>!isFinite(v)))continue;src.push({p,l,k});for(let q=0;q<8;q+=2){if(p[q]<x0)x0=p[q];if(p[q]>x1)x1=p[q];if(p[q+1]<y0)y0=p[q+1];if(p[q+1]>y1)y1=p[q+1];}}}));
    const size=Math.max(x1-x0,y1-y0,1e-6),EPS=Math.max(size*2e-6,Math.max(Math.abs(x0),Math.abs(y0),Math.abs(x1),Math.abs(y1))*1e-10);
    const M=[];/* 單調小段：{s 第幾段,a,b 參數範圍,cuts} */
    src.forEach((s,i)=>{let ts=[0,1];if(!s.l){const p=s.p;ts.push(...roots(p[0],p[2],p[4],p[6]),...roots(p[1],p[3],p[5],p[7]));ts=[...new Set(ts)].sort((a,b)=>a-b);
        /* 直的控制點＝其實是直線（兩個把手都在線上）就照曲線算，沒關係 */}
      for(let j=1;j<ts.length;j++){const A=at(s,ts[j-1]),B=at(s,ts[j]);M.push({s:i,a:ts[j-1],b:ts[j],A,B,c:[],x0:Math.min(A[0],B[0]),x1:Math.max(A[0],B[0]),y0:Math.min(A[1],B[1]),y1:Math.max(A[1],B[1])});}});
    /* 單調小段上，離某點最近的 t（沿著比較長的那一軸找） */
    const on=(m,p)=>{if(p[0]<m.x0-EPS||p[0]>m.x1+EPS||p[1]<m.y0-EPS||p[1]>m.y1+EPS)return-1;const s=src[m.s],ax=m.x1-m.x0>=m.y1-m.y0?0:1,v=p[ax],up=m.B[ax]>m.A[ax];let lo=m.a,hi=m.b;
      if(s.l){const d=m.B[ax]-m.A[ax];lo=hi=d?Math.min(m.b,Math.max(m.a,m.a+(m.b-m.a)*(v-m.A[ax])/d)):m.a;}else for(let i=0;i<46&&hi-lo>1e-15;i++){const t=(lo+hi)/2;if((at(s,t)[ax]<v)===up)lo=t;else hi=t;}
      const t=(lo+hi)/2,q=at(s,t);return Math.hypot(q[0]-p[0],q[1]-p[1])<=EPS*1.5?t:-1;};
    /* ---- 2. 交點 ---- */
    function meet(m,n){const s=src[m.s],r=src[n.s],pts=[];
      for(const[a,b,P]of[[m,n,m.A],[m,n,m.B],[n,m,n.A],[n,m,n.B]]){const t=on(b,P);if(t>=0){b.c.push(t);pts.push(P);}}
      if(pts.length>1){/* 兩處碰在一起、中間也貼著＝重疊的邊，不用再找交點 */let far=null,d=EPS*4;for(let i=0;i<pts.length;i++)for(let j=0;j<i;j++){const h=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);if(h>d){d=h;far=[pts[i],pts[j]];}}
        if(far){if(s.l&&r.l)return;const ta=on(m,far[0]),tb=on(m,far[1]);if(ta>=0&&tb>=0&&[.3,.62].every(f=>on2(n,at(s,lerp(ta,tb,f)))))return;}}
      if(s.l&&r.l){const dx=s.p[6]-s.p[0],dy=s.p[7]-s.p[1],ex=r.p[6]-r.p[0],ey=r.p[7]-r.p[1],D=dx*ey-dy*ex;if(Math.abs(D)<1e-14*size*size)return;const t=((r.p[0]-s.p[0])*ey-(r.p[1]-s.p[1])*ex)/D,u=((r.p[0]-s.p[0])*dy-(r.p[1]-s.p[1])*dx)/D;if(t>0&&t<1&&u>0&&u<1){m.c.push(t);n.c.push(u);}return;}
      const tol=size*2e-4,got=[],stack=[[m.a,m.b,m.A,m.B,n.a,n.b,n.A,n.B]];let guard=0;
      while(stack.length&&guard++<6000){const[a0,a1,P,Q,b0,b1,U,V]=stack.pop();
        if(Math.max(P[0],Q[0])<Math.min(U[0],V[0])-EPS||Math.max(U[0],V[0])<Math.min(P[0],Q[0])-EPS||Math.max(P[1],Q[1])<Math.min(U[1],V[1])-EPS||Math.max(U[1],V[1])<Math.min(P[1],Q[1])-EPS)continue;
        const la=Math.max(Math.abs(P[0]-Q[0]),Math.abs(P[1]-Q[1])),lb=Math.max(Math.abs(U[0]-V[0]),Math.abs(U[1]-V[1]));
        if(la<tol&&lb<tol){let t=(a0+a1)/2,u=(b0+b1)/2,ok=false;for(let i=0;i<24;i++){const p=at(s,t),q=at(r,u),fx=p[0]-q[0],fy=p[1]-q[1];if(Math.hypot(fx,fy)<EPS*.02){ok=true;break;}const d=dv(s,t),e=dv(r,u),D=-d[0]*e[1]+d[1]*e[0];if(Math.abs(D)<1e-18)break;let dt=-(-fx*e[1]+fy*e[0])/D,du=-(d[0]*fy-d[1]*fx)/D;dt=Math.max(-.1,Math.min(.1,dt));du=Math.max(-.1,Math.min(.1,du));t+=dt;u+=du;}
          if(ok&&t>=m.a-1e-9&&t<=m.b+1e-9&&u>=n.a-1e-9&&u<=n.b+1e-9&&!got.some(g=>Math.abs(g[0]-t)<1e-7&&Math.abs(g[1]-u)<1e-7))got.push([t,u]);continue;}
        if(la>=lb){const c=(a0+a1)/2,C=at(s,c);stack.push([a0,c,P,C,b0,b1,U,V],[c,a1,C,Q,b0,b1,U,V]);}else{const c=(b0+b1)/2,C=at(r,c);stack.push([a0,a1,P,Q,b0,c,U,C],[a0,a1,P,Q,c,b1,C,V]);}}
      got.forEach(g=>{m.c.push(Math.min(m.b,Math.max(m.a,g[0])));n.c.push(Math.min(n.b,Math.max(n.a,g[1])));});}
    const on2=(m,p)=>{const s=src[m.s],ax=m.x1-m.x0>=m.y1-m.y0?0:1,up=m.B[ax]>m.A[ax];let lo=m.a,hi=m.b;for(let i=0;i<40;i++){const t=(lo+hi)/2;if((at(s,t)[ax]<p[ax])===up)lo=t;else hi=t;}const q=at(s,lo);return Math.hypot(q[0]-p[0],q[1]-p[1])<EPS*6;};
    {const o=M.map((m,i)=>i).sort((a,b)=>M[a].x0-M[b].x0);let act=[];for(const i of o){const m=M[i];act=act.filter(j=>M[j].x1>=m.x0-EPS);for(const j of act){const n=M[j];if(n.y0<=m.y1+EPS&&n.y1>=m.y0-EPS)meet(m,n);}act.push(i);}}
    /* ---- 3. 頂點、邊 ---- */
    const VX=[],grid=new Map(),G=EPS*4;
    const vtx=p=>{const gx=Math.floor(p[0]/G),gy=Math.floor(p[1]/G);let b=-1,bd=EPS*2;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const L=grid.get((gx+i)+','+(gy+j));if(L)for(const v of L){const d=Math.hypot(VX[v][0]-p[0],VX[v][1]-p[1]);if(d<bd){bd=d;b=v;}}}
      if(b<0){b=VX.length;VX.push(p);const k=gx+','+gy;grid.has(k)?grid.get(k).push(b):grid.set(k,[b]);}return b;};
    /* 原本的錨點先放，交點靠過去，錨點才不會被推動 */
    src.forEach(s=>{vtx([s.p[0],s.p[1]]);vtx([s.p[6],s.p[7]]);});
    const E=[],by=new Map(),K=shapes.length;
    M.forEach(m=>{const s=src[m.s],ts=[m.a,...m.c.filter(t=>t>m.a&&t<m.b).sort((a,b)=>a-b),m.b];let a=ts[0],va=vtx(at(s,a));
      for(let i=1;i<ts.length;i++){const b=ts[i],vb=vtx(at(s,b));if(va===vb){if(i===ts.length-1||b-a<1e-9||true){a=b;}continue;}
        const mid=at(s,(a+b)/2),key=va<vb?va+'_'+vb:vb+'_'+va,L=by.get(key)||[];let e=null;for(const q of L){const h=E[q],P=at(src[h.s],(h.a+h.b)/2);/* 同樣兩個端點，中間也貼在一起＝同一條邊 */if(near(h,mid)||Math.hypot(P[0]-mid[0],P[1]-mid[1])<EPS*3){e=h;break;}}
        const dir=e?(e.v===va?1:-1):1;if(!e){e={s:m.s,a,b,v:va,w:vb,wind:new Map()};L.push(E.length);by.set(key,L);E.push(e);}
        e.wind.set(s.k,(e.wind.get(s.k)||0)+dir);a=b;va=vb;}});
    function near(h,p){const s=src[h.s],A=at(s,h.a),B=at(s,h.b),ax=Math.abs(A[0]-B[0])>=Math.abs(A[1]-B[1])?0:1,up=B[ax]>A[ax];let lo=h.a,hi=h.b;for(let i=0;i<30;i++){const t=(lo+hi)/2;if((at(s,t)[ax]<p[ax])===up)lo=t;else hi=t;}const q=at(s,lo);return Math.hypot(q[0]-p[0],q[1]-p[1])<EPS*3;}
    /* ---- 4. 每條邊左右兩側在哪些形狀裡 ---- */
    const n=E.length,P0=new Float64Array(n*4);E.forEach((e,i)=>{const a=VX[e.v],b=VX[e.w];P0.set([a[0],a[1],b[0],b[1]],i*4);});
    const evenodd=shapes.map(s=>s.rule!=='nonzero');
    E.forEach((e,i)=>{const s=src[e.s],mt=(e.a+e.b)/2,m=at(s,mt),dx=P0[i*4+2]-P0[i*4],dy=P0[i*4+3]-P0[i*4+1],H=Math.abs(dy)>=Math.abs(dx),A=H?1:0/* 判斷軸 */,B=H?0:1;const w=new Int32Array(K);
      for(let j=0;j<n;j++){if(j===i)continue;const o=j*4,a=P0[o+A],b=P0[o+2+A];if((a<=m[A])===(b<=m[A]))continue;const hiB=Math.max(P0[o+B],P0[o+2+B]);if(hiB<=m[B])continue;const f=E[j];let hit=Math.min(P0[o+B],P0[o+2+B])>m[B];
        if(!hit){const r=src[f.s];let v;if(r.l){v=lerp(P0[o+B],P0[o+2+B],(m[A]-a)/(b-a));}else{let lo=f.a,hi=f.b;const up=b>a;for(let q=0;q<44;q++){const t=(lo+hi)/2;if((at(r,t)[A]<=m[A])===up)lo=t;else hi=t;}v=at(r,(lo+hi)/2)[B];}hit=v>m[B];}
        if(hit){const d=(b>a)===H?1:-1;f.wind.forEach((c,k)=>{w[k]+=c*d;});}}
      const own=(H?dy>0:dx<0)?1:-1,plus=[],minus=[];for(let k=0;k<K;k++){const c=e.wind.get(k)||0,a=w[k],b=w[k]+c*own;plus.push(evenodd[k]?(a&1)!==0:a!==0);minus.push(evenodd[k]?(b&1)!==0:b!==0);}
      /* +軸那側是不是左邊（左＝(-dy,dx)） */const L=H?dy<0:dx>0;e.L=L?plus:minus;e.R=L?minus:plus;});
    /* ---- 5. 接成一圈一圈 ---- */
    function link(want){/* want(e,'L'|'R')；回傳 [[ [邊,方向]… ]] 要的那側在左邊 */
      const H=[],out=new Map();E.forEach((e,i)=>{const l=!!want(e,'L',i),r=!!want(e,'R',i);if(l===r)return;const d=l?1:-1,h={e,i,d,v:d>0?e.v:e.w,w:d>0?e.w:e.v,used:false};H.push(h);out.has(h.v)?out.get(h.v).push(h):out.set(h.v,[h]);});
      const dir=(h,v,rad,back)=>{/* 從 v 出發，走到離 v rad 那麼遠的方向 */const s=src[h.e.s],fromA=h.e.v===v&&!(h.e.v===h.e.w&&back),V=VX[v];let lo=0,hi=1;for(let q=0;q<26;q++){const t=(lo+hi)/2,p=at(s,fromA?lerp(h.e.a,h.e.b,t):lerp(h.e.b,h.e.a,t));if(Math.hypot(p[0]-V[0],p[1]-V[1])<rad)lo=t;else hi=t;}const p=at(s,fromA?lerp(h.e.a,h.e.b,hi):lerp(h.e.b,h.e.a,hi));return Math.atan2(p[1]-V[1],p[0]-V[0]);};
      const len=h=>Math.hypot(VX[h.v][0]-VX[h.w][0],VX[h.v][1]-VX[h.w][1]),loops=[];let bad=0;
      for(const h0 of H){if(h0.used)continue;const lp=[];let h=h0,g=0;do{h.used=true;lp.push(h);const c=(out.get(h.w)||[]).filter(x=>!x.used||x===h0);let nx=null;if(c.length===1)nx=c[0];else if(c.length){const rad=Math.min(len(h),...c.map(len))*.25,bk=dir(h,h.w,rad,true);let bt=1e9;for(const x of c){let a=(bk-dir(x,h.w,rad))%(2*Math.PI);if(a<=1e-9)a+=2*Math.PI;if(a<bt){bt=a;nx=x;}}}
          if(!nx){/* 接不到（非常小的縫）：找最近的一段 */let bd=EPS*60;for(const x of H)if(!x.used||x===h0){const d=Math.hypot(VX[x.v][0]-VX[h.w][0],VX[x.v][1]-VX[h.w][1]);if(d<bd){bd=d;nx=x;}}}
          if(!nx){bad++;break;}h=nx;}while(h!==h0&&++g<1e6);loops.push(lp);}
      loops.bad=bad;return loops;}
    /* ---- 6. 變回錨點 ---- */
    function nodes(lp){const S=[];for(const h of lp){const t0=h.d>0?h.e.a:h.e.b,t1=h.d>0?h.e.b:h.e.a,l=S[S.length-1];if(l&&l.s===h.e.s&&l.d===h.d&&Math.abs(l.t1-t0)<1e-9){l.t1=t1;l.w=h.w;}else S.push({s:h.e.s,d:h.d,t0,t1,v:h.v,w:h.w});}
      if(S.length>1){const f=S[0],l=S[S.length-1];if(f.s===l.s&&f.d===l.d&&Math.abs(l.t1-f.t0)<1e-9){f.t0=l.t0;f.v=l.v;S.pop();}}
      /* 同一條直線被別的形狀的端點切開、接回去還是直的＝不用多一個錨點 */
      const isL=q=>src[q.s].l,anchor=q=>q.d>0?q.t0<1e-9:q.t0>1-1e-9;
      for(let i=S.length-1;i>=0&&S.length>3;i--){const a=S[(i-1+S.length)%S.length],b=S[i];if(!isL(a)||!isL(b))continue;const A=VX[a.v],B=VX[b.v],C=VX[b.w],d=Math.hypot(C[0]-A[0],C[1]-A[1]);if(!d)continue;if(Math.abs((B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]))/d<EPS*2&&(B[0]-A[0])*(C[0]-B[0])+(B[1]-A[1])*(C[1]-B[1])>0&&!(anchor(b)&&src[b.s].k===src[a.s].k)){a.w=b.w;a.free=true;S.splice(i,1);}}
      const N=S.map(q=>{const V=VX[q.v];return{x:V[0],y:V[1],ix:V[0],iy:V[1],ox:V[0],oy:V[1]};});let area=0;
      S.forEach((q,i)=>{const a=N[i],b=N[(i+1)%N.length];if(!isL(q)){const c=cut(src[q.s].p,Math.min(q.t0,q.t1),Math.max(q.t0,q.t1)),f=q.d>0,z=f?c:[c[6],c[7],c[4],c[5],c[2],c[3],c[0],c[1]];a.ox=z[2]+a.x-z[0];a.oy=z[3]+a.y-z[1];b.ix=z[4]+b.x-z[6];b.iy=z[5]+b.y-z[7];
          const p=[a.x,a.y,a.ox,a.oy,b.ix,b.iy,b.x,b.y];/* 曲線面積 */area+=(6*(p[0]*p[3]-p[1]*p[2])+3*(p[0]*p[5]-p[1]*p[4])+(p[0]*p[7]-p[1]*p[6])+3*(p[2]*p[5]-p[3]*p[4])+3*(p[2]*p[7]-p[3]*p[6])+6*(p[4]*p[7]-p[5]*p[6]))/20;}
        else area+=(a.x*b.y-a.y*b.x)/2;});
      return{nodes:N,area};}
    const minA=size*size*1e-9;
    const run=pred=>{const c=(e,d)=>pred(d==='L'?e.L:e.R);const L=link(c),o=L.map(nodes).filter(l=>Math.abs(l.area)>minA);o.bad=L.bad;return o;};
    let RG=null;
    function regions(){if(RG)return RG;RG=[];const sig=new Map();E.forEach(e=>{for(const q of[e.L,e.R])if(q.some(Boolean)){const k=q.map(v=>v?1:0).join('');if(!sig.has(k))sig.set(k,q);}});
      sig.forEach((q,k)=>{const is=x=>x.every((v,i)=>v===q[i]),L=link((e,d)=>is(d==='L'?e.L:e.R)).map(lp=>Object.assign(nodes(lp),{lp}));islands(L.filter(l=>Math.abs(l.area)>minA*.01)).forEach(I=>{const id=RG.length;I.forEach(l=>l.lp.forEach(h=>{h.e[h.d>0?'rl':'rr']=id;}));RG.push({ins:q.map((v,i)=>v?i:-1).filter(i=>i>=0),loops:I,area:Math.abs(I.reduce((a,l)=>a+l.area,0))});});});return RG;}
    const merge=ids=>{regions();const s=new Set(ids),L=link((e,d)=>s.has(d==='L'?e.rl:e.rr));const o=L.map(nodes).filter(l=>Math.abs(l.area)>minA);o.bad=L.bad;return o;};
    /* 第 k 個形狀扣掉選到的那幾塊 */
    const minus=(k,ids)=>{regions();const s=new Set(ids),L=link((e,d)=>(d==='L'?e.L:e.R)[k]&&!s.has(d==='L'?e.rl:e.rr)),o=L.map(nodes).filter(l=>Math.abs(l.area)>minA);o.bad=L.bad;return o;};
    return{run,regions,merge,minus,size,edges:n};}

  function poly(nodes,k){k=k||8;const o=[];for(let i=0;i<nodes.length;i++){const a=nodes[i],b=nodes[(i+1)%nodes.length];o.push({x:a.x,y:a.y});if(a.ox!==a.x||a.oy!==a.y||b.ix!==b.x||b.iy!==b.y){const s={p:[a.x,a.y,a.ox,a.oy,b.ix,b.iy,b.x,b.y]};for(let j=1;j<k;j++){const q=at(s,j/k);o.push({x:q[0],y:q[1]});}}}return o;}
  const inP=(p,q)=>{let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)c=!c;}return c;};
  /* 分成一塊一塊：外圈＋它的洞（方向相反的圈，放進最小的那個外圈） */
  function islands(L){const out=L.filter(l=>l.area>0).sort((a,b)=>a.area-b.area).map(l=>[l]),pl=out.map(I=>poly(I[0].nodes,16));for(const h of L)if(h.area<0){const q=poly(h.nodes,6);let b=-1;for(let i=0;i<out.length&&b<0;i++){if(out[i][0].area<-h.area)continue;/* 洞可能有一點碰到外圈，看多數點 */let c=0;q.forEach(p=>{if(inP(p,pl[i]))c++;});if(c>q.length/2)b=i;}if(b>=0)out[b].push(h);}return out;}
  return{make,islands,poly,inPoly:inP,cut};
})();
