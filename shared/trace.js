'use strict';
/* 描外形和曲線擬合（v515 從 ai.js 搬出來，向量、修圖共用）：rabyTrace
   traceSoft(d,w,h,最小面積)＝照透明度描出平滑的外圈；fitNodes(點,誤差,轉角度數)＝用少少的錨點重畫成貝茲曲線；softSubs＝兩個一起。
   錨點＝{x,y,ix,iy,ox,oy,t}（i 進來的把手、o 出去的把手、t 'c' 轉角／'s' 平滑）。 */
window.rabyTrace=(function(){
const N=(x,y)=>({x,y,ix:x,iy:y,ox:x,oy:y,t:'c'});
function simplify(pts,tol){if(pts.length<3)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
  while(st.length){const[a,b]=st.pop();let md=0,mi=-1;const ax=pts[a].x,ay=pts[a].y,dx=pts[b].x-ax,dy=pts[b].y-ay,len=Math.hypot(dx,dy)||1;
    for(let i=a+1;i<b;i++){const d=Math.abs((pts[i].x-ax)*dy-(pts[i].y-ay)*dx)/len;if(d>md){md=d;mi=i;}}if(md>tol){keep[mi]=1;st.push([a,mi],[mi,b]);}}
  return pts.filter((_,i)=>keep[i]);}
function simplifyClosed(pts,tol){if(pts.length<4)return pts;let m=1,md=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i].x-pts[0].x,pts[i].y-pts[0].y);if(d>md){md=d;m=i;}}return simplify(pts.slice(0,m+1),tol).slice(0,-1).concat(simplify(pts.slice(m).concat([pts[0]]),tol).slice(0,-1));}
const polyArea=p=>{let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=(p[j].x+p[i].x)*(p[j].y-p[i].y);return a/2;};
/* v507 從「有柔邊」的畫面描外形：traceMask 走像素的邊會有一格一格的階梯，這個照透明度算出邊界真正通過的位置（每個格子四角一半一半的地方），
   字、位移、線條轉形狀描出來是平滑的。d＝Uint32（RGBA）。 */
function traceSoft(d,w,h,minA){const T=127.5,A=(x,y)=>x<0||y<0||x>=w||y>=h?0:d[y*w+x]>>>24,W=w+2,nx=new Map(),pt=new Map();
  const hp=(x,y,a,b)=>{const k=((y+1)*W+x+1)*2;if(!pt.has(k))pt.set(k,{x:x+.5+(T-a)/(b-a),y:y+.5});return k;},vp=(x,y,a,b)=>{const k=((y+1)*W+x+1)*2+1;if(!pt.has(k))pt.set(k,{x:x+.5,y:y+.5+(T-a)/(b-a)});return k;};
  /* 只看有筆畫的列；一格裡四角都在裡面或都在外面就跳過 */
  let up=null,ue=false;const row=y=>{const r=new Uint8Array(w+2);let e=false;if(y>=0&&y<h){const o=y*w;for(let x=0;x<w;x++)if(d[o+x]>>>31){r[x+1]=1;e=true;}}return[r,e];};[up,ue]=row(-1);
  for(let y=-1;y<h;y++){const[dn,de]=row(y+1);if(ue||de)for(let x=-1;x<w;x++){const a=up[x+1],b=x+2<w+2?up[x+2]:0,q=dn[x+1],c=x+2<w+2?dn[x+2]:0,s=a+b*2+c*4+q*8;if(!s||s===15)continue;
      const va=A(x,y),vb=A(x+1,y),vc=A(x+1,y+1),vd=A(x,y+1),t=()=>hp(x,y,va,vb),r=()=>vp(x+1,y,vb,vc),m=()=>hp(x,y+1,vd,vc),l=()=>vp(x,y,va,vd),ln=(p,z)=>nx.set(p,z);
      /* 走的方向：裡面在左手邊 */
      switch(s){case 1:ln(t(),l());break;case 2:ln(r(),t());break;case 3:ln(r(),l());break;case 4:ln(m(),r());break;case 6:ln(m(),t());break;case 7:ln(m(),l());break;case 8:ln(l(),m());break;case 9:ln(t(),m());break;case 11:ln(r(),m());break;case 12:ln(l(),r());break;case 13:ln(t(),r());break;case 14:ln(l(),t());break;
        case 5:if((va+vb+vc+vd)/4>T){ln(t(),r());ln(m(),l());}else{ln(t(),l());ln(m(),r());}break;case 10:if((va+vb+vc+vd)/4>T){ln(l(),t());ln(r(),m());}else{ln(r(),t());ln(l(),m());}break;}}
    up=dn;ue=de;}
  const loops=[];for(const s of pt.keys()){if(!nx.has(s))continue;const p=[];let k=s;while(nx.has(k)){p.push(pt.get(k));const z=nx.get(k);nx.delete(k);k=z;}if(p.length>3&&Math.abs(polyArea(p))>=minA)loops.push(p);}return loops;}
const softSubs=(d,w,h,k)=>traceSoft(d,w,h,3).map(lp=>({closed:true,nodes:fitNodes(simplifyClosed(lp,.06),Math.max(.25,.08*k),30)})).filter(s=>s.nodes.length>2);
/* v62 曲線擬合：把很多點的折線變成少量錨點的貝茲曲線（像 Illustrator 運算後的錨點數）。
   先找轉角（折角大於 cornerDeg），轉角之間用最小平方法擬合三次貝茲（Schneider），誤差超過 tol 就在誤差最大處切開再擬合。 */
function fitNodes(pts,tol=.25,cornerDeg=32,tw=1){/* tw：切開的地方用前後幾點決定方向（描圖有雜訊，要看遠一點） */
  let p=[];for(const q of pts){const l=p[p.length-1];if(!l||Math.hypot(q.x-l.x,q.y-l.y)>.02)p.push({x:q.x,y:q.y,L:q.L});}
  while(p.length>2&&Math.hypot(p[0].x-p[p.length-1].x,p[0].y-p[p.length-1].y)<.02)p.pop();
  if(p.length<4)return p.map(q=>N(q.x,q.y));
  {const st=Math.max(1,tol*4),q=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],L=Math.hypot(b.x-a.x,b.y-a.y),k=Math.ceil(L/st);q.push(a);for(let j=1;j<k;j++)q.push({x:a.x+(b.x-a.x)*j/k,y:a.y+(b.y-a.y)*j/k});}p=q;}
  const n=p.length;
  const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),add=(a,b)=>({x:a.x+b.x,y:a.y+b.y}),mul=(a,k)=>({x:a.x*k,y:a.y*k}),dot=(a,b)=>a.x*b.x+a.y*b.y,len=a=>Math.hypot(a.x,a.y),nrm=a=>{const l=len(a)||1;return{x:a.x/l,y:a.y/l};};
  const turn=i=>{const a=p[(i-1+n)%n],q=p[i],b=p[(i+1)%n];const u=nrm(sub(q,a)),v=nrm(sub(b,q));return Math.acos(Math.max(-1,Math.min(1,dot(u,v))))*180/Math.PI;};
  let C=[];for(let i=0;i<n;i++)if(turn(i)>cornerDeg||p[i].L)C.push(i);
  const smooth=!C.length;if(smooth)C=[0];
  const off=C[0];p=p.slice(off).concat(p.slice(0,off));C=C.map(i=>(i-off+n)%n).sort((a,b)=>a-b);
  const segs=[];for(let k=0;k<C.length;k++){const a=C[k],b=k+1<C.length?C[k+1]:n;const arr=[];for(let i=a;i<=b;i++)arr.push(p[i%n]);segs.push(arr);}
  const B=(c,t)=>{const m=1-t;return{x:m*m*m*c[0].x+3*m*m*t*c[1].x+3*m*t*t*c[2].x+t*t*t*c[3].x,y:m*m*m*c[0].y+3*m*m*t*c[1].y+3*m*t*t*c[2].y+t*t*t*c[3].y};};
  const B1=(c,t)=>{const m=1-t;return{x:3*(m*m*(c[1].x-c[0].x)+2*m*t*(c[2].x-c[1].x)+t*t*(c[3].x-c[2].x)),y:3*(m*m*(c[1].y-c[0].y)+2*m*t*(c[2].y-c[1].y)+t*t*(c[3].y-c[2].y))};};
  const B2=(c,t)=>{const m=1-t;return{x:6*(m*(c[2].x-2*c[1].x+c[0].x)+t*(c[3].x-2*c[2].x+c[1].x)),y:6*(m*(c[2].y-2*c[1].y+c[0].y)+t*(c[3].y-2*c[2].y+c[1].y))};};
  function gen(d,u,t1,t2){const p0=d[0],p3=d[d.length-1];let c00=0,c01=0,c11=0,x0=0,x1=0;
    for(let i=0;i<d.length;i++){const t=u[i],m=1-t,b1=3*t*m*m,b2=3*t*t*m,A1=mul(t1,b1),A2=mul(t2,b2);c00+=dot(A1,A1);c01+=dot(A1,A2);c11+=dot(A2,A2);
      const tmp=sub(d[i],add(mul(p0,m*m*m+b1),mul(p3,b2+t*t*t)));x0+=dot(A1,tmp);x1+=dot(A2,tmp);}
    const det=c00*c11-c01*c01;let al=det?(x0*c11-x1*c01)/det:0,ar=det?(c00*x1-c01*x0)/det:0;const sl=len(sub(p3,p0)),eps=1e-6*sl;
    if(al<eps||ar<eps||al>sl*3||ar>sl*3){al=ar=sl/3;}return[p0,add(p0,mul(t1,al)),add(p3,mul(t2,ar)),p3];}
  function chord(d){const u=[0];for(let i=1;i<d.length;i++)u.push(u[i-1]+len(sub(d[i],d[i-1])));const L=u[u.length-1]||1;return u.map(v=>v/L);}
  function maxErr(d,c,u){let m=0,sp=Math.floor(d.length/2);for(let i=1;i<d.length-1;i++){const e=len(sub(B(c,u[i]),d[i]));if(e>m){m=e;sp=i;}}return[m,sp];}
  function repar(d,c,u){return u.map((t,i)=>{const q=sub(B(c,t),d[i]),q1=B1(c,t),q2=B2(c,t),num=dot(q,q1),den=dot(q1,q1)+dot(q,q2);return den?Math.max(0,Math.min(1,t-num/den)):t;});}
  function fit(d,t1,t2,out){if(d.length===2){const dist=len(sub(d[1],d[0]))/3;out.push([d[0],add(d[0],mul(t1,dist)),add(d[1],mul(t2,dist)),d[1]]);return;}
    let u=chord(d),c=gen(d,u,t1,t2),[e,sp]=maxErr(d,c,u);if(e<tol){out.push(c);return;}
    if(e<tol*4)for(let it=0;it<6;it++){u=repar(d,c,u);c=gen(d,u,t1,t2);[e,sp]=maxErr(d,c,u);if(e<tol){out.push(c);return;}}
    if(sp<1)sp=1;if(sp>d.length-2)sp=d.length-2;const w=Math.min(tw,sp,d.length-1-sp),tc=nrm(sub(d[sp-w],d[sp+w]));fit(d.slice(0,sp+1),t1,tc,out);fit(d.slice(sp),mul(tc,-1),t2,out);}
  const lineLike=d=>{const a=d[0],b=d[d.length-1],L=len(sub(b,a));if(L<1e-9)return false;for(const q of d){const cr=Math.abs((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))/L;if(cr>tol*.6)return false;}return true;};
  const endTan=(d,rev)=>{const a=rev?d[d.length-1]:d[0];let k=rev?d.length-2:1;let v=sub(d[k],a);const L0=len(sub(d[rev?0:d.length-1],a));
    for(let j=1;j<Math.max(4,tw+1)&&j<d.length-1;j++){const q=d[rev?d.length-1-j:j];if(len(sub(q,a))>L0*.25)break;v=sub(q,a);}return nrm(v);};
  const cubics=[];
  for(const d of segs){if(lineLike(d)){const a=d[0],b=d[d.length-1];cubics.push([a,a,b,b]);continue;}
    let t1,t2;if(smooth){const w=Math.min(tw,d.length>>2)||1,tc=nrm(sub(d[w],d[d.length-1-w]));t1=tc;t2=mul(tc,-1);}else{const a=d[0].L,b=d[d.length-1].L;t1=a?a.t:endTan(d,false);t2=b?{x:-b.t.x,y:-b.t.y}:endTan(d,true);}
    fit(d,t1,t2,cubics);}
  const nodes=cubics.map(c=>{const nd=N(c[0].x,c[0].y);nd.ox=c[1].x;nd.oy=c[1].y;return nd;});
  for(let i=0;i<cubics.length;i++){const nx=nodes[(i+1)%nodes.length],c=cubics[i];nx.ix=c[2].x;nx.iy=c[2].y;}
  const cset=new Set(C.map(i=>p[i]));
  for(let i=0;i<nodes.length;i++){const nd=nodes[i],q=cubics[i][0];if(!cset.has(q)||smooth&&i===0){const a=nrm(sub({x:nd.x,y:nd.y},{x:nd.ix,y:nd.iy})),b=nrm(sub({x:nd.ox,y:nd.oy},{x:nd.x,y:nd.y}));if(dot(a,b)>.99)nd.t='s';}}
  return nodes;}
/* 影像描圖（v578 重寫）：image(像素,w,h,選項) → {items:[{c:'#rrggbb',subs:[{closed,nodes}]}],colors:[…],bg}。
   以前是「每個點歸給最近的顏色」再沿像素邊描：紅白交界的粉紅點會被當成別的顏色（一圈雜色），圓會變成多邊形、小字會抖。現在：
   ①調色盤只看平的地方（不看邊緣），剩下解釋不了的顏色才再加；②邊緣的點看成「旁邊兩個顏色混在一起」，算出各佔幾成；
   ③用這個比例描出邊界真正通過的位置（traceSoft），再把糊掉的轉角還原成尖的、圓就用正圓；④下面的顏色往上面的顏色底下多伸 2 點，不會有縫。
   選項：colors（0 自動、1 黑白、2-32）、threshold（黑白用）、detail（平滑）、minArea（雜點大小）、dropBg（去掉背景色）、color（黑白的顏色）。 */
function image(d,w,h,o){o=o||{};let minA=o.minArea==null?4:+o.minArea;const WH=w*h,tol=Math.max(.12,(o.detail==null?1.2:+o.detail)*.3),hex=c=>'#'+[0,1,2].map(i=>Math.max(0,Math.min(255,Math.round(c[i]))).toString(16).padStart(2,'0')).join('');
  const items=[],emit=(F,c)=>{const L=traceSoft(F,w,h,Math.max(1.5,minA*.6)).map(p=>({p,a:polyArea(p)}));if(!L.length)return;const big=L.reduce((m,q)=>Math.abs(q.a)>Math.abs(m.a)?q:m).a>0?1:-1,O=L.filter(q=>q.a*big>0).map(q=>({...q,in:[]})),H=L.filter(q=>q.a*big<0);
      const bb=p=>{let a=1e9,b=1e9,c=-1e9,e=-1e9;for(const q of p){if(q.x<a)a=q.x;if(q.x>c)c=q.x;if(q.y<b)b=q.y;if(q.y>e)e=q.y;}return[a,b,c,e];};O.forEach(q=>q.b=bb(q.p));O.sort((x,y)=>Math.abs(x.a)-Math.abs(y.a));
      const inside=(p,x,y)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i].y>y)!==(p[j].y>y)&&x<(p[j].x-p[i].x)*(y-p[i].y)/(p[j].y-p[i].y)+p[i].x)r=!r;return r;};
      for(const q of H){const t=q.p[0],b=O.find(z=>Math.abs(z.a)>=Math.abs(q.a)&&t.x>=z.b[0]&&t.x<=z.b[2]&&t.y>=z.b[1]&&t.y<=z.b[3]&&inside(z.p,t.x,t.y));if(b)b.in.push(q);}
      for(const q of O){const subs=[q,...q.in].map(z=>shape(z.p,tol)).filter(z=>z.length>1).map(nodes=>({closed:true,nodes}));if(subs.length)items.push({c,subs,a:Math.abs(q.a)});}};
  let tr=false;for(let i=3;i<d.length;i+=4)if(d[i]<250){tr=true;break;}
  if(+o.colors===1){const th=o.threshold==null?128:+o.threshold,F=new Uint32Array(WH);for(let i=0,k=0;i<WH;i++,k+=4){const a=d[k+3]/255,l=(.299*d[k]+.587*d[k+1]+.114*d[k+2])*a+255*(1-a),v=127.5+th-l;F[i]=(v<0?0:v>255?255:v)<<24;}emit(F,o.color||'#111111');return{items,colors:[o.color||'#111111'],bg:null};}
  /* 透明的地方填一個圖裡沒有的顏色，當成背景 */
  let key=null;if(tr){const cand=[[255,255,255],[255,0,255],[0,255,0],[0,255,255],[0,0,0]],m=cand.map(()=>1e9);for(let i=0;i<WH;i+=7){const k=i*4;if(d[k+3]<200)continue;cand.forEach((c,j)=>{const q=(d[k]-c[0])**2+(d[k+1]-c[1])**2+(d[k+2]-c[2])**2;if(q<m[j])m[j]=q;});}key=cand[m.indexOf(Math.max(...m))];}
  const R=new Uint8Array(WH),G=new Uint8Array(WH),B=new Uint8Array(WH);for(let i=0,k=0;i<WH;i++,k+=4){if(key&&d[k+3]<255){const a=d[k+3]/255;R[i]=d[k]*a+key[0]*(1-a);G[i]=d[k+1]*a+key[1]*(1-a);B[i]=d[k+2]*a+key[2]*(1-a);}else{R[i]=d[k];G[i]=d[k+1];B[i]=d[k+2];}}
  const gr=new Uint8Array(WH);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let m=0;const f=j=>{const q=Math.max(Math.abs(R[i]-R[j]),Math.abs(G[i]-G[j]),Math.abs(B[i]-B[j]));if(q>m)m=q;};if(x)f(i-1);if(x<w-1)f(i+1);if(y)f(i-w);if(y<h-1)f(i+w);gr[i]=m;}
  const d2=(i,c)=>(R[i]-c[0])**2+(G[i]-c[1])**2+(B[i]-c[2])**2;
  /* 離「兩個顏色之間的線」多遠；t＝靠近 b 幾成 */
  const seg=(i,a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=x*x+y*y+z*z||1;let t=((R[i]-a[0])*x+(G[i]-a[1])*y+(B[i]-a[2])*z)/l;t=t<0?0:t>1?1:t;return[(R[i]-a[0]-t*x)**2+(G[i]-a[1]-t*y)**2+(B[i]-a[2]-t*z)**2,t];};
  /* 同上，但可以超出 b 三成半：JPG 會讓邊緣旁邊的深色更深、淺色更淺（不是新的顏色） */const ext=(i,a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=x*x+y*y+z*z||1;let t=((R[i]-a[0])*x+(G[i]-a[1])*y+(B[i]-a[2])*z)/l;t=t<0?0:t>1.35?1.35:t;return(R[i]-a[0]-t*x)**2+(G[i]-a[1]-t*y)**2+(B[i]-a[2]-t*z)**2;};
  const want=+o.colors||0,max=Math.max(want,12),C=key?[key.slice()]:[];let left=0;
  const peaks=(idx,lim,min)=>{let P=idx;while(C.length<lim+(key?1:0)&&P.length){const H=new Map();const st=Math.max(1,Math.floor(P.length/60000));for(let q=0;q<P.length;q+=st){const i=P[q],k=(R[i]>>4)<<8|(G[i]>>4)<<4|B[i]>>4;H.set(k,(H.get(k)||0)+st);}let bk=0,bn=0;for(const[k,n]of H)if(n>bn){bn=n;bk=k;}
      let c=[(bk>>8)*16+8,(bk>>4&15)*16+8,(bk&15)*16+8];for(let it=0;it<3;it++){let r=0,g=0,b=0,n=0;for(const i of P)if(d2(i,c)<900){r+=R[i];g+=G[i];b+=B[i];n++;}if(!n)break;c=[r/n,g/n,b/n];}
      const Q=P.filter(i=>d2(i,c)>=2300),n=P.length-Q.length;if(!n)break;if(n<min){if(bn<min*.3)break;P=Q;continue;}C.push(c);P=Q;}return P;};
  const flat=[];for(let i=0;i<WH;i++)if(gr[i]<26&&!(key&&d[i*4+3]<128))flat.push(i);const min=Math.max(12,WH*.0004);if(key)C.length=1;let rest=peaks(flat,max,min);
  /* 只有細線、小字才出現的顏色：不在任何兩個顏色之間 */
  if(C.length<max+(key?1:0)){const un=[];for(let i=0;i<WH;i++){if(gr[i]<26)continue;let ok=false;for(let a=0;a<C.length&&!ok;a++){if(d2(i,C[a])<1600){ok=true;break;}for(let b=0;b<C.length;b++)if(b!==a&&ext(i,C[a],C[b])<1500){ok=true;break;}}if(!ok)un.push(i);}if(un.length>min)peaks(un,max,min);}
  if(!C.length)C.push([255,255,255]);left=rest.length/Math.max(1,flat.length);
  /* 照片、漸層：顏色收不完，改用分群把調色盤拉開 */let dv=0;for(let q=0;q<flat.length;q+=7){let m=1e9;for(const c of C)m=Math.min(m,d2(flat[q],c));dv+=m;}dv/=Math.max(1,flat.length/7);const photo=left>.06||flat.length<WH*.3||dv>150;
  /* 指定的顏色比實際少：留面積大的，其他的換成最像的那個（不是混出一個新顏色） */
  if(!photo&&want&&C.length>want+(key?1:0)){const kp=want+(key?1:0),full=C.slice();C.length=kp;const to=full.map((c,j)=>{if(j<kp)return j;let b=key?1:0,m=1e9;for(let q=0;q<kp;q++){if(key&&!q)continue;const e=((full[q][0]-c[0])**2+(full[q][1]-c[1])**2+(full[q][2]-c[2])**2)*(q?1:2)/* 不要變成底色就不見了 */;if(e<m){m=e;b=q;}}return b;});
    for(let i=0;i<WH;i++){let b=0,m=1e9;for(let j=0;j<full.length;j++){const q=d2(i,full[j]);if(q<m){m=q;b=j;}}if(to[b]!==b){const c=full[to[b]],e=full[b],v=[R[i]-e[0]+c[0],G[i]-e[1]+c[1],B[i]-e[2]+c[2]].map(q=>q<0?0:q>255?255:q);R[i]=v[0];G[i]=v[1];B[i]=v[2];}}}
  if(photo){C.length=key?1:0;if(!C.length){let r=0,g=0,b=0,n=0;for(let i=0;i<WH;i+=97){r+=R[i];g+=G[i];b+=B[i];n++;}C.push([r/n,g/n,b/n]);}const n=(want||12)+(key?1:0),st=Math.max(1,Math.floor(WH/20000)),px=[];for(let i=0;i<WH;i+=st)if(!(key&&d[i*4+3]<128))px.push(i);while(C.length<n){let bi=px[0],bd=-1;for(let q=0;q<px.length;q+=3){let m=1e9;for(const c of C)m=Math.min(m,d2(px[q],c));if(m>bd){bd=m;bi=px[q];}}if(bd<300)break;C.push([R[bi],G[bi],B[bi]]);}
    if(o.minArea==null)minA=16;for(const P of[R,G,B])for(let it=0;it<3;it++){const s=P.slice();for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;P[i]=(s[i]*4+(s[i-1]+s[i+1]+s[i-w]+s[i+w])*2+s[i-w-1]+s[i-w+1]+s[i+w-1]+s[i+w+1]+8)>>4;}}
    for(let it=0;it<10;it++){const s=C.map(()=>[0,0,0,0]);for(const i of px){let b=0,m=1e9;for(let j=key?1:0;j<C.length;j++){const q=d2(i,C[j]);if(q<m){m=q;b=j;}}const t=s[b];t[0]+=R[i];t[1]+=G[i];t[2]+=B[i];t[3]++;}for(let j=key?1:0;j<C.length;j++)if(s[j][3])C[j]=[s[j][0]/s[j][3],s[j][1]/s[j][3],s[j][2]/s[j][3]];}}
  const K=C.length,near=new Uint8Array(WH),nd=new Float32Array(WH);for(let i=0;i<WH;i++){let b=0,m=1e9;for(let j=0;j<K;j++){const q=d2(i,C[j]);if(q<m){m=q;b=j;}}near[i]=b;nd[i]=m;}
  /* 每個點：主要顏色 A1（佔 T/255）、次要顏色 A2 */
  const A1=new Uint8Array(WH),A2=new Uint8Array(WH),T=new Uint8Array(WH).fill(255);
  if(photo){A1.set(near);A2.set(near);/* 照片：3×3 取最多的，去掉一點一點的 */for(let it=0;it<2;it++){const s=A1.slice(),cn=new Uint8Array(K);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,v=s[i];if(s[i-1]===v&&s[i+1]===v&&s[i-w]===v&&s[i+w]===v)continue;cn.fill(0);let b=v,m=0;for(let a=-w;a<=w;a+=w)for(let e=-1;e<=1;e++){const q=s[i+a+e];if(++cn[q]>m){m=cn[q];b=q;}}A1[i]=A2[i]=b;}}}
  else{const dil=(M,r)=>{const t=new Int32Array(WH),u=new Int32Array(WH);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;const o=y*w;for(let a=Math.max(0,x-r),e=Math.min(w-1,x+r);a<=e;a++)v|=M[o+a];t[o+x]=v;}for(let y=0;y<h;y++){const a=Math.max(0,y-r),e=Math.min(h-1,y+r);for(let x=0;x<w;x++){let v=0;for(let q=a;q<=e;q++)v|=t[q*w+x];u[y*w+x]=v;}}return u;};
    const core=new Int32Array(WH);for(let i=0;i<WH;i++)if(nd[i]<2000&&gr[i]<40)core[i]=1<<near[i];const M2=dil(core,2),M6=dil(core,6);
    const all=(1<<K)-1,bits=[];for(let i=0;i<WH;i++){A1[i]=A2[i]=near[i];if(core[i])continue;let m=M2[i];if(!m||!(m&(m-1)))m=M6[i]||m;
      let best=1e9,a=near[i],b=near[i],t=0;const pick=(x,y,pen)=>{const q=seg(i,C[x],C[y]),v=q[0]+pen;if(v<best){best=v;a=x;b=y;t=q[1];}};bits.length=0;for(let j=0;j<K;j++)if(m>>j&1)bits.push(j);
      for(let p=0;p<bits.length;p++)for(let q=p+1;q<bits.length;q++)pick(bits[p],bits[q],0);
      /* 細線：旁邊只看得到底色，另一個顏色從調色盤裡找；要比「旁邊兩色混合」明顯好才用 */if(best>(bits.length>1?5000:500))for(const p of bits)for(let q=0;q<K;q++)if(!(m>>q&1))pick(p,q,best<1e9?260:0);
      if(nd[i]<900&&best>nd[i]+120||best===1e9)continue;if(t<=.5){A1[i]=a;A2[i]=b;T[i]=Math.round((1-t)*255);}else{A1[i]=b;A2[i]=a;T[i]=Math.round(t*255);}}}
  /* 雜點併進旁邊 */
  if(minA>0){const id=new Int32Array(WH).fill(-1),st=[],mem=[];for(let s=0;s<WH;s++){if(id[s]>=0)continue;const v=A1[s];mem.length=0;id[s]=s;st.push(s);let nb=-1,cov=0;while(st.length){const i=st.pop();if(mem.length<=minA)mem.push(i);cov+=T[i];const x=i%w;for(const q of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w]){if(q<0||q>=WH)continue;if(A1[q]===v){if(id[q]<0){id[q]=s;st.push(q);}}else nb=A1[q];}}if(mem.length<=minA&&cov<minA*255&&nb>=0)for(const i of mem){A1[i]=A2[i]=nb;T[i]=255;}}}
  /* 疊的順序：面積大的在下面 */const area=new Float64Array(K);for(let i=0;i<WH;i++)area[A1[i]]++;const ord=[...area.keys()].filter(j=>area[j]>0).sort((a,b)=>(key?(b===0)-(a===0):0)||area[b]-area[a]),rk=new Uint8Array(K);ord.forEach((j,r)=>rk[j]=r);
  let bg=key?0:null;if(bg==null&&o.dropBg!==false){const n=new Uint32Array(K);let t=0;for(let x=0;x<w;x++){n[A1[x]]++;n[A1[WH-1-x]]++;t+=2;}for(let y=0;y<h;y++){n[A1[y*w]]++;n[A1[y*w+w-1]]++;t+=2;}const j=n.indexOf(Math.max(...n));if(n[j]>t*.6)bg=j;}
  const F=new Uint32Array(WH);for(const j of ord){if(j===bg)continue;const r=rk[j],own=new Uint8Array(WH);for(let i=0;i<WH;i++)own[i]=A1[i]===j?1:0;const nr=new Uint8Array(WH);for(let i=0;i<WH;i++)if(own[i]){const x=i%w,y=(i/w)|0;for(let b=Math.max(0,y-2);b<=Math.min(h-1,y+2);b++)for(let a=Math.max(0,x-2);a<=Math.min(w-1,x+2);a++)nr[b*w+a]=1;}
    for(let i=0;i<WH;i++){let v=0;const a=A1[i],b=A2[i];if(nr[i]||a===j||b===j){if(a===j)v+=T[i];else if(rk[a]>r&&nr[i]&&a!==bg)v+=T[i];if(b!==a){if(b===j)v+=255-T[i];else if(rk[b]>r&&nr[i]&&b!==bg)v+=255-T[i];}}F[i]=v>255?255:v;}
    if(photo){const s=F.slice();for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;F[i]=(s[i]*4+(s[i-1]+s[i+1]+s[i-w]+s[i+w])*2+s[i-w-1]+s[i-w+1]+s[i+w-1]+s[i+w+1])>>4;}}
    else{const s=F.slice();for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,v=s[i];/* 比一個點還細的線（襯線字的細筆畫）會變淡，補回來才不會斷掉 */if(v<40||v>=150||y<2||x<2||y>h-3||x>w-3)continue;for(const q of[1,w]){const a=s[i-q],b=s[i+q];if(v>=a&&v>=b&&v>Math.min(a,s[i-2*q])+25&&v>Math.min(b,s[i+2*q])+25){F[i]=150;break;}}}}
    for(let i=0;i<WH;i++)F[i]=F[i]<<24>>>0;emit(F,hex(C[j]));}
  return{items,colors:ord.filter(j=>j!==bg).map(j=>hex(C[j])),bg:bg==null||key?null:hex(C[bg]),photo};}
/* 一圈點 → 節點：正圓／橢圓直接給 4 個節點；不然還原轉角再擬合曲線 */
function shape(p0,tol){let L=0;const n0=p0.length;for(let i=0;i<n0;i++){const a=p0[i],b=p0[(i+1)%n0];L+=Math.hypot(b.x-a.x,b.y-a.y);}
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of p0){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;}const cx=(x0+x1)/2,cy=(y0+y1)/2,rx=(x1-x0)/2,ry=(y1-y0)/2;
  if(Math.min(rx,ry)>3){let m=0;for(const q of p0){const e=Math.abs(Math.hypot((q.x-cx)/rx,(q.y-cy)/ry)-1)*Math.min(rx,ry);if(e>m)m=e;}if(m<Math.max(.3,tol)){let a=rx,b=ry;if(Math.abs(a-b)<.35)a=b=(a+b)/2;const k=.5522848,nd=(x,y,dx,dy)=>({x,y,ix:x-dx,iy:y-dy,ox:x+dx,oy:y+dy,t:'s'});return[nd(cx+a,cy,0,b*k),nd(cx,cy+b,-a*k,0),nd(cx-a,cy,0,-b*k),nd(cx,cy-b,a*k,0)];}}
  if(L<12)return fitNodes(p0,tol,40);
  /* 每 0.5 點取一個 */const n=Math.max(16,Math.round(L/.5)),p=[];{let i=0,s=0,a=p0[0],b=p0[1%n0],l=Math.hypot(b.x-a.x,b.y-a.y);for(let k=0;k<n;k++){const t=k*L/n;while(s+l<t&&i<n0-1){s+=l;i++;a=p0[i];b=p0[(i+1)%n0];l=Math.hypot(b.x-a.x,b.y-a.y);}const u=l?Math.min(1,(t-s)/l):0;p.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});}}
  const at=i=>p[(i%n+n)%n],W=n>=64?1:n/64,q=k=>Math.max(1,Math.round(k*W)),ang=(i,a,b)=>{const A=at(i-b),B=at(i-a),C=at(i+a),D=at(i+b),u=Math.atan2(B.y-A.y,B.x-A.x),v=Math.atan2(D.y-C.y,D.x-C.x);let r=Math.abs(v-u);if(r>Math.PI)r=2*Math.PI-r;return r;};
  /* 找轉角：先用大一點的窗（雜訊影響小），窗裡塞了兩個轉角的細筆畫再用小窗 */
  const cor=[],used=new Uint8Array(n),wd=new Float32Array(n);
  const find=(f1,f2,g1,g2,lo,ks,hi=4,em=9)=>{for(let i=0;i<n;i++)wd[i]=ang(i,f1,f2);for(let i=0;i<n;i++){if(wd[i]<lo||wd[i]>hi||used[i])continue;let top=true;for(let k=1;k<=f1+1&&top;k++)if(wd[(i+k)%n]>wd[i]||wd[(i-k+n)%n]>=wd[i])top=false;if(!top)continue;if(g1&&ang(i,g1,g2)<wd[i]*(f1>3?.72:.64))continue;
    const A=at(i-f2),B=at(i-f1),C=at(i+f1),D=at(i+f2),ux=B.x-A.x,uy=B.y-A.y,vx=D.x-C.x,vy=D.y-C.y,de=ux*vy-uy*vx;if(Math.abs(de)<1e-6)continue;const t=((C.x-B.x)*vy-(C.y-B.y)*vx)/de,X={x:B.x+ux*t,y:B.y+uy*t},e=Math.hypot(X.x-p[i].x,X.y-p[i].y);if(t<0||e>em||e>.5+1.2/Math.max(.25,Math.cos(Math.min(3,wd[i])/2)))continue;cor.push([i,X,f1-1]);for(let k=-ks;k<=ks;k++)used[(i+k+n)%n]=1;}};
  find(q(4),q(10),q(2),q(6),.55,q(8));find(q(3),q(7),q(1),q(4),1.1,q(5),2.1,1.6);find(q(2),q(5),q(1),q(3),1.25,q(4),1.9,.9);
  /* 轉角以外輕輕抹平，再把轉角換成兩條邊的交點 */
  const m1=v=>v.map((c,i)=>{const a=v[(i-1+n)%n],b=v[(i+1)%n];return{x:(a.x+2*c.x+b.x)/4,y:(a.y+2*c.y+b.y)/4};});let s=p;const kill=new Uint8Array(n),put=new Map();for(const[i,X,r]of cor){for(let k=-r;k<=r;k++)kill[(i+k+n)%n]=1;put.set(i,X);}
  for(let it=0;it<3;it++){const z=m1(s);for(let i=0;i<n;i++)if(kill[i]||kill[(i+1)%n]||kill[(i-1+n)%n])z[i]=p[i];s=z;}
  const out=[],mk=[];for(let i=0;i<n;i++){if(put.has(i)){mk.push(out.length);out.push({...put.get(i)});}else if(!kill[i])out.push(s[i]);}
  /* 兩個轉角之間幾乎是直的就拉直；差一點點水平、垂直就擺正 */
  if(mk.length>1){const N0=out.length,del=new Uint8Array(N0),lim=Math.max(.45,tol*1.3);for(let k=0;k<mk.length;k++){const a=mk[k],b=mk[(k+1)%mk.length],P=out[a],Q=out[b],l=Math.hypot(Q.x-P.x,Q.y-P.y);if(l<1)continue;let m=0;const c=(b-a+N0)%N0;for(let j=1;j<c;j++){const z=out[(a+j)%N0],e=Math.abs((Q.x-P.x)*(z.y-P.y)-(Q.y-P.y)*(z.x-P.x))/l;if(e>m)m=e;}if(m>Math.min(lim,l*.06+.2))continue;for(let j=1;j<c;j++)del[(a+j)%N0]=1;
      if(l>4){const g=Math.min(.6,l*.035);if(Math.abs(P.y-Q.y)<g)P.y=Q.y=(P.y+Q.y)/2;else if(Math.abs(P.x-Q.x)<g)P.x=Q.x=(P.x+Q.x)/2;}}
    return fitNodes(lines(simplifyClosed(out.filter((z,i)=>!del[i]),Math.min(.02,tol*.1))),tol,24,5);}
  return fitNodes(lines(simplifyClosed(out,Math.min(.02,tol*.1))),tol,30,5);}
/* 圓角方塊、膠囊形這種「直線接弧線」：24 點以上的直線段找出來，弧線的方向照直線走，才不會鼓一塊 */
function lines(p){const n=p.length,D=(a,b)=>Math.hypot(p[b%n].x-p[a%n].x,p[b%n].y-p[a%n].y);if(n<8)return p;const ok=(a,b)=>{const P=p[a%n],Q=p[b%n],l=Math.hypot(Q.x-P.x,Q.y-P.y);if(l<1)return true;let s=0,m=0,w=0,pv=0,px=P;for(let i=a+1;i<=b;i++){const z=p[i%n],e=((Q.x-P.x)*(z.y-P.y)-(Q.y-P.y)*(z.x-P.x))/l,g=Math.hypot(z.x-px.x,z.y-px.y);s+=(e+pv)/2*g;w+=g;pv=e;px=z;if(Math.abs(e)>m)m=Math.abs(e);}return m<.3&&Math.abs(s/w)<.07;};
  const runs=[];let i=0,lim=n;while(i<lim){let b=i+1;while(b<i+n-1&&D(i,b)<24)b++;if(b>=i+n-1)break;if(!ok(i,b)){i++;continue;}let st=8;while(st>=1){if(b+st<i+n-1&&ok(i,b+st))b+=st;else st>>=1;}if(!runs.length)lim=Math.min(lim,i+n);runs.push([i,b]);i=b;}
  if(!runs.length)return p;const out=[],del=new Uint8Array(n);const mk=new Map();const cor=i=>{const A=p[(i-1+n)%n],B=p[i%n],C=p[(i+1)%n];let r=Math.abs(Math.atan2(C.y-B.y,C.x-B.x)-Math.atan2(B.y-A.y,B.x-A.x));if(r>Math.PI)r=2*Math.PI-r;return r>.42;};
  for(let[a,b]of runs){const a0=a,b0=b;/* 用中間那段決定直線，兩頭已經開始彎的不算 */const P0=p[a%n],Q0=p[b%n],l0=Math.hypot(Q0.x-P0.x,Q0.y-P0.y),ex=(Q0.x-P0.x)/l0,ey=(Q0.y-P0.y)/l0;let sw=0,sx=0,sy=0,xx=0,xy=0;const add=(u,v,g)=>{sw+=g;sx+=u*g;sy+=v*g;xx+=u*u*g;xy+=u*v*g;};
    for(let i=a;i<b;i++){const A=p[i%n],B=p[(i+1)%n],u0=(A.x-P0.x)*ex+(A.y-P0.y)*ey,u1=(B.x-P0.x)*ex+(B.y-P0.y)*ey,v0=(A.y-P0.y)*ex-(A.x-P0.x)*ey,v1=(B.y-P0.y)*ex-(B.x-P0.x)*ey,k=Math.max(1,Math.ceil(Math.abs(u1-u0)));for(let q=0;q<k;q++){const t=(q+.5)/k,u=u0+(u1-u0)*t;if(u>l0*.15&&u<l0*.85)add(u,v0+(v1-v0)*t,Math.abs(u1-u0)/k);}}
    if(sw<5)continue;const de=sw*xx-sx*sx;let m=de>1e-6?(sw*xy-sx*sy)/de:0,c=(sy-m*sx)/sw;/* 差一點點水平、垂直就擺正 */const gx=ex-m*ey,gy=ey+m*ex;if(Math.abs(gy)<.02)m=-ey/ex;else if(Math.abs(gx)<.02)m=ex/ey;c=(sy-m*sx)/sw;
    const pt=u=>({x:P0.x+u*ex-(c+m*u)*ey,y:P0.y+u*ey+(c+m*u)*ex}),off=i=>{const z=p[i%n],u=(z.x-P0.x)*ex+(z.y-P0.y)*ey,v=(z.y-P0.y)*ex-(z.x-P0.x)*ey;return[Math.abs(v-c-m*u),u];};
    const ca=cor(a),cb=cor(b);if(!ca)while(a<b-1&&off(a)[0]>.1)a++;if(!cb)while(b>a+1&&off(b)[0]>.1)b--;const P=ca||mk.has(a%n)?{...(mk.get(a%n)||p[a%n])}:pt(off(a)[1]),Q=cb||mk.has(b%n)?{...(mk.get(b%n)||p[b%n])}:pt(off(b)[1]),l=Math.hypot(Q.x-P.x,Q.y-P.y);if(l<10)continue;const t={x:(Q.x-P.x)/l,y:(Q.y-P.y)/l};/* 緊貼著轉角的直線：轉角也落在這條線上，不會有小缺口 */const near=(i,dir,Z,o)=>{for(let k=0;k<4;k++){const j=((i+dir*k)%n+n)%n,z=mk.get(j)||p[j];if(Math.hypot(z.x-Z.x,z.y-Z.y)>3)return Z;if(cor(j)&&!del[j]){const u=(z.x-P0.x)*ex+(z.y-P0.y)*ey,X=pt(u),V=mk.get(j)||{...z};if(Math.hypot(X.x-V.x,X.y-V.y)>1)return Z;V.x=X.x;V.y=X.y;mk.set(j,V);for(let q=0;q<k;q++)del[((i+dir*q)%n+n)%n]=1;return V;}}return Z;};
    const P1=near(a,-1,P),Q1=near(b,1,Q);for(let j=a+1;j<b;j++)del[j%n]=1;P1.L={t};Q1.L={t};if(P1===P&&!mk.has(a%n))mk.set(a%n,P);if(Q1===Q&&!mk.has(b%n))mk.set(b%n,Q);}
  for(let j=0;j<n;j++){if(mk.has(j))out.push(mk.get(j));else if(!del[j])out.push(p[j]);}return out;}
return{simplify,simplifyClosed,polyArea,traceSoft,softSubs,fitNodes,image};
})();
