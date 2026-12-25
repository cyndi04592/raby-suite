'use strict';
/* v601 多張照片合成的運算（window.rabyMulti，core 會放進背景執行緒跑，也可以在 node 直接測）。
   對齊：找轉角特徵（三層縮圖，手機、相機曝光不同也認得）→ 256 位元描述比對 → RANSAC 挑出一致的（會動的人、不同焦點自動排除）
   → 在比較大的圖上用小方塊相關找到小數點位置 → 重新求解。結果是 3×3 投影矩陣（B 圖像素 → A 圖像素）。
   混合：weights（清楚的地方／接縫）、membrane（接縫兩邊顏色接起來）、seamLoop（圈起來換另一張時，沿著最不明顯的地方切）、stackPix（中間值、最亮…）。 */
window.rabyMulti=(function(){
  function core(){
    const mul=(a,b)=>{const o=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)o.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return o;};
    const inv=m=>{const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,t=a*A+b*B+c*C||1e-30;return[A/t,(c*h-b*i)/t,(b*f-c*e)/t,B/t,(a*i-c*g)/t,(c*d-a*f)/t,C/t,(b*g-a*h)/t,(a*e-b*d)/t];};
    const app=(m,x,y)=>{const w=m[6]*x+m[7]*y+m[8];return[(m[0]*x+m[1]*y+m[2])/w,(m[3]*x+m[4]*y+m[5])/w];};
    function box(a,W,H,r){if(r<1)return Float32Array.from(a);const t=new Float32Array(W*H),o=new Float32Array(W*H),n=2*r+1;
      for(let y=0;y<H;y++){const q=y*W;let s=0;for(let x=-r;x<=r;x++)s+=a[q+Math.min(W-1,Math.max(0,x))];for(let x=0;x<W;x++){t[q+x]=s/n;s+=a[q+Math.min(W-1,x+r+1)]-a[q+Math.max(0,x-r)];}}
      const c=new Float64Array(W);for(let y=-r;y<=r;y++){const q=Math.min(H-1,Math.max(0,y))*W;for(let x=0;x<W;x++)c[x]+=t[q+x];}
      for(let y=0;y<H;y++){const q=y*W,p=Math.min(H-1,y+r+1)*W,m=Math.max(0,y-r)*W;for(let x=0;x<W;x++){o[q+x]=c[x]/n;c[x]+=t[p+x]-t[m+x];}}return o;}
    /* 縮圖：線性取樣前先平均，避免鋸齒 */
    function shrink(g,W,H,k){const w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k)),s=box(g,W,H,Math.max(0,Math.round(.5/k-.5)||(k<.8?1:0))),o=new Float32Array(w*h);
      for(let y=0;y<h;y++){const v=Math.min(H-1.001,Math.max(0,(y+.5)*H/h-.5)),iy=v|0,ay=v-iy;for(let x=0;x<w;x++){const u=Math.min(W-1.001,Math.max(0,(x+.5)*W/w-.5)),ix=u|0,ax=u-ix,i=iy*W+ix;o[y*w+x]=(s[i]*(1-ax)+s[i+1]*ax)*(1-ay)+(s[i+W]*(1-ax)+s[i+W+1]*ax)*ay;}}return{g:o,w,h};}
    let PAT=null;function pat(){if(PAT)return PAT;let s=12345;const r=()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff,n=()=>Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(6.2831853*r())*5.2,c=v=>Math.max(-12,Math.min(12,v));PAT=[];for(let i=0;i<256;i++)PAT.push([c(n()),c(n()),c(n()),c(n())]);return PAT;}
    /* 特徵：im={g 灰階 Float32,w,h,a 有沒有像素}（長邊約 1000） */
    function features(im,max){const out=[],P=pat(),LV=[1,.7,.49,.343];
      LV.forEach((k,lv)=>{const{g,w,h}=k===1?im:shrink(im.g,im.w,im.h,k);if(Math.min(w,h)<48)return;const N=w*h,xx=new Float32Array(N),yy=new Float32Array(N),xy=new Float32Array(N),b=box(box(g,w,h,1),w,h,1);
        for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,dx=b[i+1]-b[i-1],dy=b[i+w]-b[i-w];xx[i]=dx*dx;yy[i]=dy*dy;xy[i]=dx*dy;}
        const A=box(xx,w,h,2),B=box(yy,w,h,2),C=box(xy,w,h,2),R=new Float32Array(N);for(let i=0;i<N;i++){const t=A[i]+B[i],d=A[i]-B[i];R[i]=(t-Math.sqrt(d*d+4*C[i]*C[i]))/2;}
        const cell=Math.max(8,Math.round(Math.sqrt(N/(max*.45*k)))),m=17,pts=[];
        for(let cy=m;cy<h-m;cy+=cell)for(let cx=m;cx<w-m;cx+=cell){let b1=null,b2=null;for(let y=cy;y<Math.min(h-m,cy+cell);y++)for(let x=cx;x<Math.min(w-m,cx+cell);x++){const i=y*w+x,v=R[i];if(v<.6||v<R[i-1]||v<R[i+1]||v<R[i-w]||v<R[i+w]||v<R[i-w-1]||v<R[i+w+1]||v<R[i-w+1]||v<R[i+w-1])continue;if(!b1||v>b1.v){b2=b1;b1={x,y,v};}else if(!b2||v>b2.v)b2={x,y,v};}if(b1)pts.push(b1);if(b2)pts.push(b2);}
        pts.sort((p,q)=>q.v-p.v);const s=box(b,w,h,1);
        for(const p of pts.slice(0,Math.round(max*.45*k))){const ox=Math.min(im.w-1,(p.x+.5)/k|0),oy=Math.min(im.h-1,(p.y+.5)/k|0);if(im.a){const q=Math.round(14/k);if(!im.a[oy*im.w+ox]||!im.a[Math.max(0,oy-q)*im.w+ox]||!im.a[Math.min(im.h-1,oy+q)*im.w+ox]||!im.a[oy*im.w+Math.max(0,ox-q)]||!im.a[oy*im.w+Math.min(im.w-1,ox+q)])continue;}
          let mx=0,my=0;for(let y=-11;y<=11;y++)for(let x=-11;x<=11;x++)if(x*x+y*y<=121){const v=s[(p.y+y)*w+p.x+x];mx+=x*v;my+=y*v;}
          const t=Math.atan2(my,mx),c=Math.cos(t),n=Math.sin(t),d=new Uint32Array(8);for(let i=0;i<256;i++){const q=P[i],at=(x,y)=>s[Math.round(p.y+Math.max(-16,Math.min(16,x*n+y*c)))*w+Math.round(p.x+Math.max(-16,Math.min(16,x*c-y*n)))];if(at(q[0],q[1])<at(q[2],q[3]))d[i>>5]|=1<<(i&31);}
          out.push({x:(p.x+.5)/k-.5,y:(p.y+.5)/k-.5,d,lv});}});return out;}
    const pop=v=>{v-=v>>>1&0x55555555;v=(v&0x33333333)+(v>>>2&0x33333333);return(v+(v>>>4)&0xf0f0f0f)*0x1010101>>>24;};
    function match(A,B){const na=A.length,nb=B.length,ba=new Int32Array(na).fill(-1),da=new Int32Array(na).fill(999),sa=new Int32Array(na).fill(999),bb=new Int32Array(nb).fill(-1),db=new Int32Array(nb).fill(999);
      for(let i=0;i<na;i++){const p=A[i].d;for(let j=0;j<nb;j++){const q=B[j].d;let s=pop(p[0]^q[0])+pop(p[1]^q[1])+pop(p[2]^q[2]);if(s>54)continue;s+=pop(p[3]^q[3])+pop(p[4]^q[4])+pop(p[5]^q[5])+pop(p[6]^q[6])+pop(p[7]^q[7]);if(s<da[i]){sa[i]=da[i];da[i]=s;ba[i]=j;}else if(s<sa[i])sa[i]=s;if(s<db[j]){db[j]=s;bb[j]=i;}}}
      const o=[];for(let i=0;i<na;i++){const j=ba[i];if(j>=0&&bb[j]===i&&da[i]<72&&da[i]<sa[i]*.92)o.push({a:A[i],b:B[j],s:da[i]});}return o;}
    /* 解 8 元線性方程（最小平方），w＝每一對的可信度。kind：move、sim、persp */
    function solve(ps,kind){let n=0,ax=0,ay=0,bx=0,by=0;for(const p of ps){n+=p.w;ax+=p.X*p.w;ay+=p.Y*p.w;bx+=p.x*p.w;by+=p.y*p.w;}if(!(n>0))return null;ax/=n;ay/=n;bx/=n;by/=n;
      if(kind==='move')return[1,0,ax-bx,0,1,ay-by,0,0,1];
      if(kind==='sim'){let c=0,s=0,q=0;for(const p of ps){const x=p.x-bx,y=p.y-by,X=p.X-ax,Y=p.Y-ay;c+=p.w*(x*X+y*Y);s+=p.w*(x*Y-y*X);q+=p.w*(x*x+y*y);}if(!q)return null;c/=q;s/=q;return[c,-s,ax-c*bx+s*by,s,c,ay-s*bx-c*by,0,0,1];}
      let sa=0,sb=0;for(const p of ps){sa+=p.w*Math.hypot(p.X-ax,p.Y-ay);sb+=p.w*Math.hypot(p.x-bx,p.y-by);}sa=n*1.4142/(sa||1);sb=n*1.4142/(sb||1);
      const M=Array.from({length:8},()=>new Float64Array(9)),add=(r,t,w)=>{for(let i=0;i<8;i++){if(!r[i])continue;const v=r[i]*w;for(let j=0;j<8;j++)M[i][j]+=v*r[j];M[i][8]+=v*t;}};
      for(const p of ps){const x=(p.x-bx)*sb,y=(p.y-by)*sb,X=(p.X-ax)*sa,Y=(p.Y-ay)*sa;add([x,y,1,0,0,0,-x*X,-y*X],X,p.w);add([0,0,0,x,y,1,-x*Y,-y*Y],Y,p.w);}
      for(let i=0;i<8;i++)M[i][i]+=1e-9*n;
      for(let i=0;i<8;i++){let p=i;for(let r=i+1;r<8;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;if(Math.abs(M[p][i])<1e-12)return null;[M[i],M[p]]=[M[p],M[i]];for(let r=0;r<8;r++)if(r!==i){const f=M[r][i]/M[i][i];if(f)for(let c=i;c<9;c++)M[r][c]-=f*M[i][c];}}
      const h=M.map((r,i)=>r[8]/r[i]);h.push(1);const H=mul(mul([1/sa,0,ax,0,1/sa,ay,0,0,1],h),[sb,0,-sb*bx,0,sb,-sb*by,0,0,1]);return H.map(v=>v/H[8]);}
    const err=(H,p)=>{const q=app(H,p.x,p.y);return Math.hypot(q[0]-p.X,q[1]-p.Y);};
    function sane(H,w,h){const c=[[0,0],[w,0],[w,h],[0,h]].map(p=>app(H,p[0],p[1]));let s=0;for(let i=0;i<4;i++){const a=c[i],b=c[(i+1)%4],d=c[(i+2)%4],z=(b[0]-a[0])*(d[1]-b[1])-(b[1]-a[1])*(d[0]-b[0]);if(!(z>0))return false;s+=a[0]*b[1]-b[0]*a[1];if(!(H[6]*[0,w,w,0][i]+H[7]*[0,0,h,h][i]+1>.15))return false;}s/=2*w*h;return s>.08&&s<12;}
    function ransac(M,sz,w,h){const ps=M.map(m=>({x:m.b.x,y:m.b.y,X:m.a.x,Y:m.a.y,w:1}));const n=ps.length;if(n<8)return null;let sd=777;const rnd=k=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd%k;};let best=null;
      const tryH=(H,t)=>{if(!H||!sane(H,w,h))return;let c=0;for(const p of ps)if(err(H,p)<t)c++;if(!best||c>best.c)best={H,c,t};};
      for(let i=0;i<1500;i++){const a=ps[rnd(n)],b=ps[rnd(n)];if(a===b||Math.hypot(a.x-b.x,a.y-b.y)<sz*.04)continue;tryH(solve([a,b],'sim'),sz*.008);}
      for(let i=0;i<2500;i++){const s=[ps[rnd(n)],ps[rnd(n)],ps[rnd(n)],ps[rnd(n)]];if(new Set(s).size<4)continue;tryH(solve(s,'persp'),sz*.006);}
      if(!best)return null;let H=best.H,t=best.t;for(let it=0;it<8;it++){const inl=ps.filter(p=>err(H,p)<t);if(inl.length<8)break;const xs=inl.map(p=>p.x),ys=inl.map(p=>p.y),sp=(Math.max(...xs)-Math.min(...xs))*(Math.max(...ys)-Math.min(...ys))/(w*h);const G=solve(inl,sp>.12&&inl.length>=14?'persp':'sim');if(!G||!sane(G,w,h))break;H=G;t=Math.max(sz*.0025,t*.75);}
      const inl=ps.filter(p=>err(H,p)<Math.max(2.5,t));return{H,n:inl.length,tot:n};}
    /* 精修：A、B 是較大的灰階圖；H 把 B 的像素帶到 A。在 A 的轉角放小方塊，照 H 從 B 取樣，在 ±r 內找最像的位置 */
    function refine(A,B,H,o){const R=o.half||8,S=2*R+1,sr=o.search||4,Hi0=inv(H),w=A.w,h=A.h;let pts=o.pts;const out=[];const pa=new Float32Array(S*S);
      for(const p of pts){const X=Math.round(p[0]),Y=Math.round(p[1]);if(X<R+sr+1||Y<R+sr+1||X>=w-R-sr-1||Y>=h-R-sr-1)continue;const c=app(Hi0,X,Y);if(c[0]<R+3||c[1]<R+3||c[0]>=B.w-R-3||c[1]>=B.h-R-3)continue;if(B.a&&!B.a[(c[1]|0)*B.w+(c[0]|0)])continue;
        let m=0,s=0,k=0,ok=true;for(let y=-R;y<=R&&ok;y++)for(let x=-R;x<=R;x++){const q=app(Hi0,X+x,Y+y),u=q[0],v=q[1];if(!(u>=0&&v>=0&&u<B.w-1&&v<B.h-1)){ok=false;break;}const ix=u|0,iy=v|0,fx=u-ix,fy=v-iy,i=iy*B.w+ix,z=(B.g[i]*(1-fx)+B.g[i+1]*fx)*(1-fy)+(B.g[i+B.w]*(1-fx)+B.g[i+B.w+1]*fx)*fy;pa[k++]=z;m+=z;s+=z*z;}
        if(!ok)continue;const N=S*S;m/=N;const vb=s-N*m*m;if(vb<N*2)continue;const L=2*sr+1,sc=new Float32Array(L*L);let bi=0;
        for(let dy=-sr;dy<=sr;dy++)for(let dx=-sr;dx<=sr;dx++){let a1=0,a2=0,ab=0;k=0;for(let y=-R;y<=R;y++){let i=(Y+dy+y)*w+X+dx-R;for(let x=0;x<S;x++){const v=A.g[i++];a1+=v;a2+=v*v;ab+=v*pa[k++];}}const va=a2-a1*a1/N,q=(dy+sr)*L+dx+sr;sc[q]=va<N?-1:(ab-a1*m)/Math.sqrt(va*vb);if(sc[q]>sc[bi])bi=q;}
        const bx=bi%L,by=bi/L|0;if(sc[bi]<(o.min||.75)||!bx||!by||bx===L-1||by===L-1)continue;const pk=(a,b,c)=>{const d=a-2*b+c;return d<-1e-6?.5*(a-c)/d:0;};
        const b=app(Hi0,X,Y);out.push({x:b[0],y:b[1],X:X+bx-sr+pk(sc[bi-1],sc[bi],sc[bi+1]),Y:Y+by-sr+pk(sc[bi-L],sc[bi],sc[bi+L]),w:1,s:sc[bi]});}
      return out;}
    function robust(ps,kind,H0,w,h,sz){let H=H0,sig=0;for(let it=0;it<12;it++){const e=ps.map(p=>err(H,p)),so=[...e].sort((a,b)=>a-b);sig=Math.max(sz*.00015,so[so.length>>1]);const c=sig*4.7;ps.forEach((p,i)=>{const u=e[i]/c;p.w=u<1?(1-u*u)**2*(p.s||1):0;});const G=solve(ps.filter(p=>p.w>0),kind);if(!G||(kind==='persp'&&!sane(G,w,h)))break;H=G;}return{H,rms:sig};}
    /* 一對：fa、fb 特徵（小圖）；A、B 大圖；k＝大圖÷小圖。kind auto＝先算投影，差別很小就用「移動＋縮放＋旋轉」（不用重新取樣） */
    function pair(fa,fb,a,b,A,B,kind){const r=pair0(fa,fb,a,b,A,B,kind);if(r.fail||r.n>=.42*Math.min(fa.length,700))return r;/* 對得到的點少（對焦不同、晃到）：兩張都抹糊一點再試，點明顯變多就用這次的 */const S=X=>X.soft||(X.soft={g:box(box(X.g,X.w,X.h,2),X.w,X.h,2),w:X.w,h:X.h,a:X.a}),q=pair0(fa,fb,a,b,S(A),S(B),kind);return!q.fail&&q.n>r.n*1.3?q:r;}
    function pair0(fa,fb,a,b,A,B,kind){const M=match(fa,fb),sz=Math.max(a.w,a.h),r=ransac(M,sz,b.w,b.h);if(!r||r.n<12||(r.n<20&&r.n<r.tot*.35))return{fail:true,n:r?r.n:0,tot:M.length};
      const ka=[A.w/a.w,A.h/a.h],kb=[B.w/b.w,B.h/b.h];let H=mul(mul([ka[0],0,ka[0]/2-.5,0,ka[1],ka[1]/2-.5,0,0,1],r.H),inv([kb[0],0,kb[0]/2-.5,0,kb[1],kb[1]/2-.5,0,0,1]));H=H.map(v=>v/H[8]);
      const S=Math.max(A.w,A.h),step=Math.max(1,Math.floor(fa.length/700)),pts=fa.filter((p,i)=>i%step===0).map(p=>[(p.x+.5)*ka[0]-.5,(p.y+.5)*ka[1]-.5]),K=kind==='auto'?'persp':kind;let rms=0,n=0,ps=null;
      const spread=p=>{const xs=p.map(q=>q.x),ys=p.map(q=>q.y);return(Math.max(...xs)-Math.min(...xs))*(Math.max(...ys)-Math.min(...ys))/(B.w*B.h);};
      for(let it=0;it<3;it++){const q=refine(A,B,H,{pts,search:it?3:6,half:it?9:8});if(q.length<12)break;ps=q;const kk=K==='persp'&&(q.length<24||spread(q)<.12)?'sim':K,z=robust(q,kk,H,B.w,B.h,S);H=z.H;rms=z.rms;n=q.filter(p=>p.w>0).length;}
      let kd=K;if(kind==='auto'&&ps){const z=robust(ps.map(p=>({...p})),'sim',H,B.w,B.h,S),c=[[0,0],[B.w,0],[B.w,B.h],[0,B.h]];const d=Math.max(...c.map(p=>{const u=app(H,p[0],p[1]),v=app(z.H,p[0],p[1]);return Math.hypot(u[0]-v[0],u[1]-v[1]);}));if(d<S*.0009){H=z.H;kd='sim';}}
      if(K!=='persp'&&!ps){const inl=M.map(m=>({x:(m.b.x+.5)*kb[0]-.5,y:(m.b.y+.5)*kb[1]-.5,X:(m.a.x+.5)*ka[0]-.5,Y:(m.a.y+.5)*ka[1]-.5,w:1})).filter(p=>err(H,p)<S*.006);H=robust(inl,K,H,B.w,B.h,S).H;}
      return{H,n:n||r.n,tot:r.tot,rms:rms/S,kind:kd};}
    /* 全部對到 ref：直接對得到就直接對，對不到就透過別張接過去（全景） */
    function align(ims,big,ref,kind,prog){const F=ims.map((im,i)=>{prog&&prog(.4*(i+1)/ims.length);return features(im,1300);}),n=ims.length,res=Array(n).fill(null),I=[1,0,0,0,1,0,0,0,1];res[ref]={H:I,n:0,kind:'ref'};let left=[...Array(n).keys()].filter(i=>i!==ref),done=[ref],tried=new Map(),c=0;
      while(left.length){let best=null;for(const i of left)for(const j of done){const key=i+'-'+j;if(!tried.has(key)){tried.set(key,pair(F[j],F[i],ims[j],ims[i],big[j],big[i],kind));prog&&prog(Math.min(.98,.4+.6*(++c)/(n*1.6)));}const r=tried.get(key);if(!r.fail&&(!best||r.n>best.r.n*(j===ref?.8:1)))best={i,j,r};}
        if(!best)break;const{i,j,r}=best,H=mul(res[j].H,r.H);res[i]={H:H.map(v=>v/H[8]),n:r.n,rms:r.rms,kind:res[j].kind==='persp'||r.kind==='persp'?'persp':r.kind,via:j};left=left.filter(x=>x!==i);done.push(i);}
      return{res,left,feat:F.map(f=>f.length)};}

    /* 景深合成：L＝每張灰階（同一個範圍），C＝有沒有像素；回傳每張的權重 */
    function focus(L,C,W,H,rad){const N=W*H,R=Math.max(2,Math.round(Math.max(W,H)*(rad||.004))),n=L.length,m=new Float32Array(N),E=[];
      for(let k=0;k<n;k++){const g=L[k],c=C[k],e=new Float32Array(N);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!c[i]||!c[i-1]||!c[i+1]||!c[i-W]||!c[i+W])continue;const v=4*g[i]-g[i-1]-g[i+1]-g[i-W]-g[i+W];e[i]=v*v;}const b=box(box(e,W,H,R),W,H,R);for(let i=0;i<N;i++){if(!c[i])b[i]=-1;else if(b[i]>m[i])m[i]=b[i];}E.push(b);}
      const O=[];for(let k=0;k<n;k++){const b=E[k],w=new Float32Array(N);for(let i=0;i<N;i++)w[i]=b[i]<0?0:Math.pow((b[i]+.05)/(m[i]+.05),7);const s=box(box(w,W,H,Math.max(1,Math.round(R*.7))),W,H,Math.max(1,R>>1));for(let i=0;i<N;i++)if(!C[k][i])s[i]=0;O.push(s);}return O;}
    /* 接全景：照順序一張張加進來，接縫走在兩張最像的地方（從兩邊往重疊區淹水，差別大的地方先淹，最後在差別小的地方碰頭） */
    function seams(D,C,W,H,order){const N=W*H,lab=new Int16Array(N).fill(-1),acc=new Float32Array(N*3);
      const core2=order.map(k=>{const f=new Float32Array(N);for(let i=0;i<N;i++)f[i]=C[k][i]?1:0;const b=box(f,W,H,2),o=new Uint8Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;o[i]=C[k][i]&&(b[i]>.999||x<3||y<3||x>W-4||y>H-4)?1:0;}return o;});
      order.forEach((k,q)=>{const d=D[k],c=core2[q];if(!q){for(let i=0;i<N;i++)if(C[k][i])lab[i]=k;}
        else{const st=new Uint8Array(N),df=new Float32Array(N);let ov=0,nw=0;for(let i=0;i<N;i++){const a=lab[i]>=0,b=C[k][i];if(a&&b&&c[i]){st[i]=3;ov++;df[i]=Math.abs(acc[i*3]-d[i*4])+Math.abs(acc[i*3+1]-d[i*4+1])+Math.abs(acc[i*3+2]-d[i*4+2]);}else if(b&&!a){st[i]=2;nw++;}else if(a)st[i]=1;}
          if(ov){if(nw<N*.002){/* 整張都在別張上面：中間給新的這張 */const f=new Float32Array(N);for(let i=0;i<N;i++)f[i]=st[i]===3?1:0;const r=Math.max(3,Math.round(Math.sqrt(ov)*.16)),b=box(f,W,H,r);for(let i=0;i<N;i++)if(st[i]===3&&b[i]>.995)st[i]=2;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(st[i]===3&&(x<2||y<2||x>W-3||y>H-3||!C[k][i-2]||!C[k][i+2]||!C[k][i-2*W]||!C[k][i+2*W]))st[i]=1;}}
            const s=box(box(df,W,H,2),W,H,2),B=64,Q=Array.from({length:B},()=>[]),lv=i=>Math.max(0,B-1-Math.min(B-1,Math.sqrt(s[i])*3.6|0));let cur=0;const push=(i,l)=>{st[i]=l+10;const z=Math.max(cur,lv(i));Q[z].push(i);};
            const nb=(i,f)=>{const x=i%W;if(x)f(i-1);if(x<W-1)f(i+1);if(i>=W)f(i-W);if(i<N-W)f(i+W);};for(let i=0;i<N;i++)if(st[i]===1||st[i]===2)nb(i,j=>{if(st[j]===3)push(j,st[i]);});
            /* 同一級的從外往內輪流淹（先進先出），差不多的地方就會停在正中間 */
            for(;cur<B;cur++){const q2=Q[cur];for(let z=0;z<q2.length;z++){const i=q2[z],l=st[i]-10;nb(i,j=>{if(st[j]===3)push(j,l);});}}
            for(let i=0;i<N;i++)if(st[i]===12)lab[i]=k;else if(st[i]===2)lab[i]=k;}
          else for(let i=0;i<N;i++)if(st[i]===2)lab[i]=k;}
        for(let i=0;i<N;i++)if(lab[i]===k){acc[i*3]=d[i*4];acc[i*3+1]=d[i*4+1];acc[i*3+2]=d[i*4+2];}});
      return lab;}
    function feather(lab,C,W,H,n,r){const N=W*H,O=[];for(let k=0;k<n;k++){const f=new Float32Array(N);for(let i=0;i<N;i++)f[i]=lab[i]===k?1:0;const s=r?box(box(f,W,H,r),W,H,r):f;for(let i=0;i<N;i++)s[i]=C[k][i]?s[i]+1e-7:0;O.push(s);}return O;}
    /* 顏色接起來：lab 分好的區塊，k 在接縫上跟已經放好的 acc 差多少，往自己裡面慢慢淡開；回傳小格子的差值（gw×gh×3）和增益 */
    function tones(D,C,lab,W,H,order,cell){const N=W*H,acc=new Float32Array(N*3),has=new Uint8Array(N),out=[],gw=Math.ceil(W/cell)+1,gh=Math.ceil(H/cell)+1;
      order.forEach((k,q)=>{const d=D[k];if(!q){for(let i=0;i<N;i++)if(C[k][i]&&lab[i]===k){for(let c=0;c<3;c++)acc[i*3+c]=d[i*4+c];has[i]=1;}out.push({k,g:[1,1,1],m:null});for(let i=0;i<N;i++)if(C[k][i]&&!has[i]){for(let c=0;c<3;c++)acc[i*3+c]=d[i*4+c];has[i]=2;}return;}
        const sa=[0,0,0],sb=[0,0,0];let n=0;for(let i=0;i<N;i+=2)if(has[i]&&C[k][i]){let hi=0;for(let c=0;c<3;c++)hi=Math.max(hi,acc[i*3+c],d[i*4+c]);if(hi>248)continue;n++;for(let c=0;c<3;c++){sa[c]+=acc[i*3+c];sb[c]+=d[i*4+c];}}
        const g=[0,1,2].map(c=>n>50&&sb[c]>n?Math.min(3,Math.max(.33,sa[c]/sb[c])):1);
        /* 接縫：自己這格旁邊是已經放好的別張 */const V=new Float32Array(gw*gh*3),K=new Float32Array(gw*gh),on=new Uint8Array(gw*gh),R=Math.max(2,cell);
        for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(lab[i]!==k)continue;on[(y/cell|0)*gw+(x/cell|0)]=1;const e=j=>lab[j]!==k&&has[j]===1;if(!(e(i-1)||e(i+1)||e(i-W)||e(i+W)))continue;
          let c0=0,s=[0,0,0];for(let v=-R;v<=R;v+=1)for(let u=-R;u<=R;u+=1){const X=x+u,Y=y+v;if(X<0||Y<0||X>=W||Y>=H)continue;const j=Y*W+X;if(!has[j]||!C[k][j])continue;c0++;for(let c=0;c<3;c++)s[c]+=acc[j*3+c]-Math.min(255,d[j*4+c]*g[c]);}
          if(!c0)continue;const G=(y/cell|0)*gw+(x/cell|0);K[G]++;for(let c=0;c<3;c++)V[G*3+c]+=s[c]/c0;}
        let any=0;for(let G=0;G<gw*gh;G++)if(K[G]){any=1;for(let c=0;c<3;c++)V[G*3+c]/=K[G];}
        let M=null;if(any){M=V;for(const s of[8,4,2,1])for(let it=0;it<90;it++)for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const G=y*gw+x;if(K[G])continue;for(let c=0;c<3;c++){let t=0,w=0;const f=j=>{t+=M[j*3+c];w++;};f(y*gw+Math.max(0,x-s));f(y*gw+Math.min(gw-1,x+s));f(Math.max(0,y-s)*gw+x);f(Math.min(gh-1,y+s)*gw+x);M[G*3+c]=t/w;}}}
        out.push({k,g,m:M});const o=[0,0,0];for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!C[k][i]||(has[i]===1&&lab[i]!==k))continue;samp(M,gw,gh,cell,x,y,o);for(let c=0;c<3;c++)acc[i*3+c]=Math.max(0,Math.min(255,d[i*4+c]*g[c]+o[c]));has[i]=lab[i]===k?1:2;}});
      return{gw,gh,cell,list:out};}
    function samp(M,gw,gh,cell,x,y,o){if(!M){o[0]=o[1]=o[2]=0;return;}const u=Math.max(0,Math.min(gw-1.001,(x+.5)/cell-.5)),v=Math.max(0,Math.min(gh-1.001,(y+.5)/cell-.5)),ix=u|0,iy=v|0,ax=u-ix,ay=v-iy,i=(iy*gw+ix)*3,j=i+gw*3;for(let c=0;c<3;c++)o[c]=(M[i+c]*(1-ax)+M[i+3+c]*ax)*(1-ay)+(M[j+c]*(1-ax)+M[j+3+c]*ax)*ay;}
    /* 把 tones 的結果套到圖層原始像素：T＝圖層像素 → 工作圖像素（2×3） */
    function toneApply(px,w,h,t,gw,gh,cell,T){const o=[0,0,0],g=t.g;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(!px[i+3])continue;samp(t.m,gw,gh,cell,T[0]*x+T[1]*y+T[2],T[3]*x+T[4]*y+T[5],o);px[i]=px[i]*g[0]+o[0]+.5;px[i+1]=px[i+1]*g[1]+o[1]+.5;px[i+2]=px[i+2]*g[2]+o[2]+.5;}}
    /* 圈一塊換成另一張：在橢圓附近找一圈兩張最像的路線，回傳 72*? 個半徑倍率 */
    function seamLoop(a,b,W,H,cx,cy,rx,ry){const K=240,M=49,r0=.72,r1=1.32,cost=new Float32Array(K*M);const da=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<1||y<1||x>=W-1||y>=H-1)return 40;let s=0;for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){const i=((y+v)*W+x+u)*4;if(!b[i+3]||!a[i+3])return 700;s+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);}return s/9;};
      for(let k=0;k<K;k++){const t=k/K*6.2831853,c=Math.cos(t)*rx,s=Math.sin(t)*ry;for(let m=0;m<M;m++){const r=r0+(r1-r0)*m/(M-1);cost[k*M+m]=Math.pow(da(cx+c*r,cy+s*r),1.4)+5*Math.abs(r-1);}}
      let best=null;for(let s0=0;s0<M;s0+=2){let D=new Float64Array(M).fill(1e18);D[s0]=cost[s0];const P=new Int8Array(K*M);for(let k=1;k<K;k++){const E=new Float64Array(M).fill(1e18);for(let m=0;m<M;m++)for(let d=-2;d<=2;d++){const p=m+d;if(p<0||p>=M)continue;const v=D[p]+Math.abs(d)*1.5;if(v<E[m]){E[m]=v;P[k*M+m]=d;}}for(let m=0;m<M;m++)E[m]+=cost[k*M+m];D=E;}
        for(let d=-2;d<=2;d++){const e=s0+d;if(e<0||e>=M)continue;if(!best||D[e]<best.v){const r=new Float32Array(K);let m=e;for(let k=K-1;k>=0;k--){r[k]=r0+(r1-r0)*m/(M-1);m+=P[k*M+m];}best={v:D[e],r};}}}
      const s=new Float32Array(K);for(let k=0;k<K;k++)s[k]=(best.r[(k+K-1)%K]+2*best.r[k]+best.r[(k+1)%K])/4;return s;}
    /* 同一個位置很多張：median 中間值、mean 平均、max 最亮、min 最暗。S＝每張的 RGBA（同樣大小），g＝每張增益 */
    function stackPix(S,n,mode,g){const k=S.length,o=new Uint8ClampedArray(n*4),v=new Float32Array(k);
      for(let i=0;i<n;i++){const q=i*4;let al=0;for(let c=0;c<3;c++){let m=0;for(let j=0;j<k;j++)if(S[j][q+3]>127){const x=Math.min(255,S[j][q+c]*g[j][c]);if(mode==='median'){let p=m;while(p&&v[p-1]>x){v[p]=v[p-1];p--;}v[p]=x;}else if(!m)v[0]=x;else if(mode==='mean')v[0]+=x;else if(mode==='max'?x>v[0]:x<v[0])v[0]=x;m++;}
          al=m;o[q+c]=!m?0:mode==='median'?(m&1?v[m>>1]:(v[m/2-1]+v[m/2])/2):mode==='mean'?v[0]/m:v[0];}if(al)o[q+3]=255;}return o;}
    /* 沒有空白的最大長方形（接全景後建議裁切的範圍）：mask 縮小算 */
    function maxRect(m,W,H){const h=new Int32Array(W+1);let best={a:0};for(let y=0;y<H;y++){for(let x=0;x<W;x++)h[x]=m[y*W+x]?h[x]+1:0;h[W]=0;const st=[];for(let x=0;x<=W;x++){let s=x;while(st.length&&st[st.length-1][1]>=h[x]){const[p,q]=st.pop();if(q*(x-p)>best.a)best={a:q*(x-p),x:p,y:y-q+1,w:x-p,h:q};s=p;}st.push([s,h[x]]);}}return best;}
    /* 亮度一致：每一點跟基準那張的比例，取中間值（有人走動、換衣服也不影響） */
    function gains(D,C,N,ref){return D.map((d,k)=>{if(k===ref)return[1,1,1];return[0,1,2].map(ch=>{const h=new Int32Array(1601);let n=0;for(let i=0;i<N;i++){if(!C[ref][i]||!C[k][i])continue;const a=D[ref][i*4+ch],b=d[i*4+ch];if(a<16||b<16||a>244||b>244)continue;h[Math.max(0,Math.min(1600,Math.round(800+Math.log(a/b)*500)))]++;n++;}if(n<30)return 1;let s=0,v=0;for(;v<1601;v++){s+=h[v];if(s>=n/2)break;}const g=Math.exp((v-800)/500);return Math.abs(g-1)<.012?1:Math.max(.25,Math.min(4,g));});});}
    /* 全景一張接一張：每張跟已經接好的比 */
    function chainGains(D,C,N,order){const acc=new Uint8ClampedArray(N*4),has=new Uint8Array(N),G=D.map(()=>[1,1,1]);order.forEach((k,q)=>{if(q)G[k]=gains([acc,D[k]],[has,C[k]],N,0)[1];const g=G[k],d=D[k];for(let i=0;i<N;i++)if(C[k][i]&&!has[i]){has[i]=1;for(let c=0;c<3;c++)acc[i*4+c]=d[i*4+c]*g[c];}});return G;}
    return{chainGains,mul,inv,app,box,shrink,features,match,solve,ransac,refine,pair,align,focus,seams,feather,tones,toneApply,seamLoop,stackPix,maxRect,gains};
  }
  let url=null;
  /* 在背景執行緒跑一段：fn(core, data, prog) → 結果 */
  function run(fn,data,tr,onP){if(!url)url=URL.createObjectURL(new Blob(['const C=('+core+')();onmessage=async e=>{try{const r=await(0,eval)("("+e.data.f+")")(C,e.data.d,p=>postMessage({p}));postMessage({r:r.r!==undefined&&r.tr?r.r:r},r.tr||[]);}catch(x){postMessage({e:x&&x.message||String(x)});}}'],{type:'text/javascript'}));
    return new Promise((res,rej)=>{const w=new Worker(url);w.onmessage=e=>{if('p' in e.data)return onP&&onP(e.data.p);w.terminate();if('e' in e.data)rej(new Error(e.data.e));else res(e.data.r);};w.onerror=e=>{w.terminate();rej(new Error(e.message||'背景計算失敗'));};w.postMessage({f:String(fn),d:data},tr||[]);});}
  let C=null;return{get core(){return C||(C=core());},run};
})();
