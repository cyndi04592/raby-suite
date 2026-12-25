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
function fitNodes(pts,tol=.25,cornerDeg=32){
  let p=[];for(const q of pts){const l=p[p.length-1];if(!l||Math.hypot(q.x-l.x,q.y-l.y)>.02)p.push({x:q.x,y:q.y});}
  while(p.length>2&&Math.hypot(p[0].x-p[p.length-1].x,p[0].y-p[p.length-1].y)<.02)p.pop();
  if(p.length<4)return p.map(q=>N(q.x,q.y));
  {const st=Math.max(1,tol*4),q=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],L=Math.hypot(b.x-a.x,b.y-a.y),k=Math.ceil(L/st);q.push(a);for(let j=1;j<k;j++)q.push({x:a.x+(b.x-a.x)*j/k,y:a.y+(b.y-a.y)*j/k});}p=q;}
  const n=p.length;
  const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),add=(a,b)=>({x:a.x+b.x,y:a.y+b.y}),mul=(a,k)=>({x:a.x*k,y:a.y*k}),dot=(a,b)=>a.x*b.x+a.y*b.y,len=a=>Math.hypot(a.x,a.y),nrm=a=>{const l=len(a)||1;return{x:a.x/l,y:a.y/l};};
  const turn=i=>{const a=p[(i-1+n)%n],q=p[i],b=p[(i+1)%n];const u=nrm(sub(q,a)),v=nrm(sub(b,q));return Math.acos(Math.max(-1,Math.min(1,dot(u,v))))*180/Math.PI;};
  let C=[];for(let i=0;i<n;i++)if(turn(i)>cornerDeg)C.push(i);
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
    if(sp<1)sp=1;if(sp>d.length-2)sp=d.length-2;const tc=nrm(sub(d[sp-1],d[sp+1]));fit(d.slice(0,sp+1),t1,tc,out);fit(d.slice(sp),mul(tc,-1),t2,out);}
  const lineLike=d=>{const a=d[0],b=d[d.length-1],L=len(sub(b,a));if(L<1e-9)return false;for(const q of d){const cr=Math.abs((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))/L;if(cr>tol*.6)return false;}return true;};
  const endTan=(d,rev)=>{const a=rev?d[d.length-1]:d[0];let k=rev?d.length-2:1;let v=sub(d[k],a);const L0=len(sub(d[rev?0:d.length-1],a));
    for(let j=1;j<4&&j<d.length-1;j++){const q=d[rev?d.length-1-j:j];if(len(sub(q,a))>L0*.25)break;v=sub(q,a);}return nrm(v);};
  const cubics=[];
  for(const d of segs){if(lineLike(d)){const a=d[0],b=d[d.length-1];cubics.push([a,a,b,b]);continue;}
    let t1,t2;if(smooth){const tc=nrm(sub(d[1],d[d.length-2]));t1=tc;t2=mul(tc,-1);}else{t1=endTan(d,false);t2=endTan(d,true);}
    fit(d,t1,t2,cubics);}
  const nodes=cubics.map(c=>{const nd=N(c[0].x,c[0].y);nd.ox=c[1].x;nd.oy=c[1].y;return nd;});
  for(let i=0;i<cubics.length;i++){const nx=nodes[(i+1)%nodes.length],c=cubics[i];nx.ix=c[2].x;nx.iy=c[2].y;}
  const cset=new Set(C.map(i=>p[i]));
  for(let i=0;i<nodes.length;i++){const nd=nodes[i],q=cubics[i][0];if(!cset.has(q)||smooth&&i===0){const a=nrm(sub({x:nd.x,y:nd.y},{x:nd.ix,y:nd.iy})),b=nrm(sub({x:nd.ox,y:nd.oy},{x:nd.x,y:nd.y}));if(dot(a,b)>.99)nd.t='s';}}
  return nodes;}
return{simplify,simplifyClosed,polyArea,traceSoft,softSubs,fitNodes};
})();
