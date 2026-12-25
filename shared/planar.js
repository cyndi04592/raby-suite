/* 平面追蹤和「貼到四個角」（v530，剪輯、動態共用）：把畫面貼到影片裡的手機螢幕、看板、電視上，跟著透視變形。
   rabyPlanar.homo(四點, 四點)＝投影變換（9 個數，一列一列），.ap(H,x,y)、.inv、.mul。四點順序：左上、右上、右下、左下。
   rabyPlanar.track({grab(第幾格)→{g 灰階,w,h}, order 要做的格號（從參考格往外）, quad 參考格上的四點（像素）, onProgress, stop})→ {quads:Map(格號→四點), lost 跟丟的格號}
     做法：在四邊形（往外放一點，連邊框一起看）裡挑有花紋的點，每一格先在小圖上找大概移到哪，再從小圖到大圖用最小平方把投影變換修準（Gauss-Newton），
     跟大家不一樣的點（手指、反光）自動不算；整體變亮變暗也會扣掉。太不像就停下來，回報跟丟在哪。
   rabyPlanar.draw(來源, 來源寬, 高, 輸出寬, 高, 四點（輸出像素）, {r 圓角 0-50, f 邊緣柔和 0-50, fit fill 拉滿／cover 裁切填滿／contain 整張放進, A 四邊形本來的寬÷高})→ 共用的畫布（馬上畫走）。 */
(function(){
  function solve(A,b,n){for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r*n+i])>Math.abs(A[p*n+i]))p=r;if(Math.abs(A[p*n+i])<1e-14)return null;if(p!==i){for(let c=0;c<n;c++){const t=A[i*n+c];A[i*n+c]=A[p*n+c];A[p*n+c]=t;}const t=b[i];b[i]=b[p];b[p]=t;}
      for(let r=i+1;r<n;r++){const f=A[r*n+i]/A[i*n+i];if(!f)continue;for(let c=i;c<n;c++)A[r*n+c]-=f*A[i*n+c];b[r]-=f*b[i];}}
    for(let i=n-1;i>=0;i--){let s=b[i];for(let c=i+1;c<n;c++)s-=A[i*n+c]*b[c];b[i]=s/A[i*n+i];}return b;}
  function homo(s,d){const A=new Float64Array(64),b=new Float64Array(8);for(let i=0;i<4;i++){const[x,y]=s[i],[u,v]=d[i];A.set([x,y,1,0,0,0,-u*x,-u*y],i*16);A.set([0,0,0,x,y,1,-v*x,-v*y],i*16+8);b[i*2]=u;b[i*2+1]=v;}const h=solve(A,b,8);return h?[...h,1]:null;}
  const mul=(a,b)=>{const o=new Array(9);for(let r=0;r<3;r++)for(let c=0;c<3;c++)o[r*3+c]=a[r*3]*b[c]+a[r*3+1]*b[3+c]+a[r*3+2]*b[6+c];return o;};
  const inv=m=>{const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,D=a*A+b*B+c*C;if(Math.abs(D)<1e-15)return null;return[A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(v=>v/D);};
  const ap=(H,x,y)=>{const w=H[6]*x+H[7]*y+H[8];return[(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w];};
  const half=I=>{const w=I.w>>1,h=I.h>>1,o=new Float32Array(w*h),g=I.g,W=I.w;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=2*y*W+2*x;o[y*w+x]=(g[i]+g[i+1]+g[i+W]+g[i+W+1])/4;}return{g:o,w,h};};
  const smooth=I=>{/* 3×3 平滑，雜訊和壓縮方塊才不會影響坡度 */const{g,w,h}=I,t=new Float32Array(w*h),o=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;t[i]=(g[i-(x?1:0)]+2*g[i]+g[i+(x<w-1?1:0)])/4;}for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;o[i]=(t[i-(y?w:0)]+2*t[i]+t[i+(y<h-1?w:0)])/4;}return{g:o,w,h};};
  const pyr=I=>{const a=smooth(I),b=half(a),c=half(b);return[a,b,c];};
  const LV=[1,2,4],toL=(v,l)=>(v+.5)/LV[l]-.5;
  function bil(I,x,y){if(!(x>=1&&y>=1&&x<I.w-2&&y<I.h-2))return NaN;const i=x|0,j=y|0,f=x-i,e=y-j,p=j*I.w+i,g=I.g;return(g[p]*(1-f)+g[p+1]*f)*(1-e)+(g[p+I.w]*(1-f)+g[p+I.w+1]*f)*e;}
  /* 挑點：每一小格挑坡度最大的幾個 */
  function pick(I,quad){const cx=quad.reduce((a,q)=>a+q[0],0)/4,cy=quad.reduce((a,q)=>a+q[1],0)/4,Q=quad.map(q=>[cx+(q[0]-cx)*1.1,cy+(q[1]-cy)*1.1]);
    const inside=(x,y)=>{let s=0;for(let i=0;i<4;i++){const a=Q[i],b=Q[(i+1)%4],c=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);if(c>0)s++;else if(c<0)s--;}return Math.abs(s)===4;};
    const x0=Math.max(3,Math.floor(Math.min(...Q.map(q=>q[0])))),x1=Math.min(I.w-4,Math.ceil(Math.max(...Q.map(q=>q[0])))),y0=Math.max(3,Math.floor(Math.min(...Q.map(q=>q[1])))),y1=Math.min(I.h-4,Math.ceil(Math.max(...Q.map(q=>q[1])))),N=16,C=Array.from({length:N*N},()=>[]),g=I.g,w=I.w;let area=0;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){if(!inside(x,y))continue;area++;const p=y*w+x,gx=g[p+1]-g[p-1],gy=g[p+w]-g[p-w],m=gx*gx+gy*gy;if(m<60)continue;C[Math.min(N-1,((y-y0)*N/(y1-y0+1))|0)*N+Math.min(N-1,((x-x0)*N/(x1-x0+1))|0)].push([m,x,y]);}
    const out=[];for(const c of C){c.sort((a,b)=>b[0]-a[0]);for(const q of c.slice(0,10))out.push([q[1],q[2]]);}return{pts:out,area};}
  async function track(o){const first=await o.grab(o.ref),G0=pyr(first),S=pick(G0[0],o.quad);if(S.area<150)throw new Error('四個角圍起來的範圍太小，跟不住');if(S.pts.length<60)throw new Error('這一塊幾乎沒有花紋（一片平的顏色），跟不住。把四個角對到有邊框、有圖案的地方');
    const cx=o.quad.reduce((a,q)=>a+q[0],0)/4,cy=o.quad.reduce((a,q)=>a+q[1],0)/4,sc=Math.max(...o.quad.map(q=>Math.hypot(q[0]-cx,q[1]-cy))),n=S.pts.length,X=new Float64Array(n),Y=new Float64Array(n);S.pts.forEach((q,i)=>{X[i]=(q[0]-cx)/sc;Y[i]=(q[1]-cy)/sc;});
    const H0=[sc,0,cx,0,sc,cy,0,0,1],qn=o.quad.map(q=>[(q[0]-cx)/sc,(q[1]-cy)/sc]),quads=new Map([[o.ref,o.quad.map(q=>q.slice())]]),order=o.order.filter(k=>k!==o.ref),lost={};let done=0;
    const sampleT=(P,H)=>P.map((I,l)=>{const T=new Float32Array(n);for(let i=0;i<n;i++){const q=ap(H,X[i],Y[i]);T[i]=bil(I,toL(q[0],l),toL(q[1],l));}return T;});
    const I0=new Float64Array(n),GX=new Float64Array(n),GY=new Float64Array(n),D=new Float64Array(n);
    /* 把 H 修準：回傳 {H, ncc, inl} */
    function refine(H,P,T,l,iters){const I=P[l],t=T[l],k=LV[l];let sig=20,ncc=0,inl=0,lam=1e-3;
      for(let it=0;it<iters;it++){let m=0,sI=0,sT=0;const ok=[];for(let i=0;i<n;i++){D[i]=NaN;if(l===2&&i%2)continue;const w=H[6]*X[i]+H[7]*Y[i]+H[8];if(w<.05)continue;const x=toL((H[0]*X[i]+H[1]*Y[i]+H[2])/w,l),y=toL((H[3]*X[i]+H[4]*Y[i]+H[5])/w,l),v=bil(I,x,y);if(v!==v||t[i]!==t[i])continue;I0[i]=v;GX[i]=(bil(I,x+.5,y)-bil(I,x-.5,y))/k;GY[i]=(bil(I,x,y+.5)-bil(I,x,y-.5))/k;if(GX[i]!==GX[i]||GY[i]!==GY[i])continue;ok.push(i);}
        if(ok.length<30)return null;/* 亮度：先用全部，再用像的那些點對一次 */let ga=1,be=0;let use=ok;for(let r=0;r<2;r++){m=use.length;sI=sT=0;for(const i of use){sI+=I0[i];sT+=t[i];}sI/=m;sT/=m;let a=0,b=0,c=0;for(const i of use){const p=I0[i]-sI,q=t[i]-sT;a+=p*p;b+=p*q;c+=q*q;}ga=a>1e-6?Math.max(.3,Math.min(3,b/a)):1;be=sT-ga*sI;ncc=b/Math.sqrt(a*c+1e-9);const R=ok.map(i=>Math.abs(D[i]=ga*I0[i]+be-t[i])).sort((p,q)=>p-q);sig=Math.max(3,1.4826*R[R.length>>1]);use=ok.filter(i=>Math.abs(D[i])<2.5*sig);if(use.length<20)return null;}
        inl=use.length/ok.length;const A=new Float64Array(64),B=new Float64Array(8),J=new Float64Array(8),lim=4.685*sig;
        for(const i of ok){const r=D[i],q=r/lim;if(Math.abs(q)>=1)continue;const wt=(1-q*q)**2,x=X[i],y=Y[i],w=H[6]*x+H[7]*y+H[8],u=(H[0]*x+H[1]*y+H[2])/w,v=(H[3]*x+H[4]*y+H[5])/w,gx=GX[i]*ga,gy=GY[i]*ga;
          const px=(gx*(H[0]-u*H[6])+gy*(H[3]-v*H[6]))/w,py=(gx*(H[1]-u*H[7])+gy*(H[4]-v*H[7]))/w,pz=-(px*x+py*y);
          J[0]=px*x;J[1]=px*y;J[2]=px;J[3]=py*x;J[4]=py*y;J[5]=py;J[6]=pz*x;J[7]=pz*y;for(let a=0;a<8;a++){const f=wt*J[a];B[a]-=f*r;for(let b=a;b<8;b++)A[a*8+b]+=f*J[b];}}
        for(let a=0;a<8;a++){for(let b=0;b<a;b++)A[a*8+b]=A[b*8+a];A[a*8+a]*=1+lam;A[a*8+a]+=1e-6;}
        const d=solve(A,B,8);if(!d)return null;const mx=Math.max(...[...d].map(Math.abs));if(mx>.5)for(let a=0;a<8;a++)d[a]*=.5/mx;H=mul(H,[1+d[0],d[1],d[2],d[3],1+d[4],d[5],d[6],d[7],1]);const z=H[8];H=H.map(v=>v/z);if(mx<2e-5)break;}
      return{H,ncc,inl};}
    function coarse(H,P,T,R){const I=P[2],t=T[2],idx=[];for(let i=0;i<n;i+=Math.max(1,Math.floor(n/260)))idx.push(i);const px=[],py=[];for(const i of idx){const q=ap(H,X[i],Y[i]);px.push(toL(q[0],2));py.push(toL(q[1],2));}let best=1e18,bx=0,by=0;const V=new Float64Array(idx.length);
      for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){let c=0,mi=0,mt=0;for(let j=0;j<idx.length;j++){const x=Math.round(px[j]+dx),y=Math.round(py[j]+dy);if(x<0||y<0||x>=I.w||y>=I.h||t[idx[j]]!==t[idx[j]]){V[j]=NaN;continue;}V[j]=I.g[y*I.w+x];mi+=V[j];mt+=t[idx[j]];c++;}if(c<idx.length*.4)continue;mi/=c;mt/=c;let s=0;for(let j=0;j<idx.length;j++)if(V[j]===V[j])s+=Math.min(60,Math.abs(V[j]-mi-t[idx[j]]+mt));s=s/c+Math.hypot(dx,dy)*.05;if(s<best){best=s;bx=dx;by=dy;}}
      return mul([1,0,bx*4,0,1,by*4,0,0,1],H);}
    const area=q=>{let a=0;for(let i=0;i<4;i++){const p=q[i],r=q[(i+1)%4];a+=p[0]*r[1]-r[0]*p[1];}return a/2;},convex=q=>{let s=0;for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4];s+=Math.sign((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]));}return Math.abs(s)===4;};
    for(const dir of[1,-1]){const L=order.filter(k=>dir>0?k>o.ref:k<o.ref).sort((a,b)=>dir*(a-b));let H=H0.slice(),Hp=null,T=sampleT(G0,H0),pa=area(o.quad);
      let last=1,PG=G0,Dg=null;const full=(g,P)=>{let r=refine(g,P,T,2,12);if(r)r=refine(r.H,P,T,1,10);return r&&refine(r.H,P,T,0,12);},sc2=r=>r.ncc*Math.sqrt(r.inl),jump=(a,b)=>Math.max(...qn.map(p=>{const u=ap(a,p[0],p[1]),v=ap(b,p[0],p[1]);return Math.hypot(u[0]-v[0],u[1]-v[1]);}));
      for(const k of L){if(o.stop&&o.stop())return{quads,lost,stopped:true};const P=pyr(await o.grab(k));let best=null,Db=null;
        /* 猜法：照原來的速度 → 沒動 → 附近全部找一遍；夠像就不用再試下一個（附近全找放最後，不然一排一樣的圖案會跳到隔壁） */
        const g0=Hp?mul(H,mul(inv(Hp),H)):H,g1=g0.map(v=>v/g0[8]),find=()=>{best=null;for(const f of[()=>g1,()=>H,()=>coarse(g1,P,T,Hp?8:12)]){const r=full(f(),P);if(r){r.sc=sc2(r)-.6*Math.min(jump(r.H,g1),jump(r.H,H))/sc;if(!best||r.sc>best.sc){best=r;Db=D.slice();}}if(best&&best.ncc>Math.min(.985,last-.006)&&best.inl>.5&&best.sc>.7)break;}};find();
        const good=()=>{const q=best&&qn.map(p=>ap(best.H,p[0],p[1])),a=q?area(q):0;return best&&best.ncc>=.62&&best.inl>=.3&&best.sc>.3&&convex(q)&&a/pa>.6&&a/pa<1.65?[q,a]:null;};let z=good();
        /* 平常一直跟參考格比，才不會越跟越偏；真的認不出來（變大很多、角度差太多）才換成上一格當樣板，被擋住的點留舊的 */
        if(!z&&Dg){const N=sampleT(PG,H);T=T.map((t,l)=>t.map((v,i)=>N[l][i]===N[l][i]&&Math.abs(Dg[i])<25?N[l][i]:v));last=1;find();z=good();}
        if(!z){lost[dir]=k;break;}
        pa=z[1];Hp=H;H=best.H;last=best.ncc;PG=P;Dg=Db;quads.set(k,z[0]);
        done++;if(o.onProgress)o.onProgress(done/order.length);if(done%6===0)await new Promise(r=>setTimeout(r));}}
    return{quads,lost};}
  /* 整段跟：從影片檔 url 的第 sref 秒開始，跟 s0～s1 秒；quad＝那一格的四點（素材畫面 0-1）。
     回傳 {ref 開始那一格攤平的小圖（dataURL）, tr:[[這張畫面從第幾秒開始, 四點 8 個數]…], skip 有沒有跳著跟, frames, total, lost:[往前停在第幾秒, 往後停在第幾秒]}；停止時丟「已停止」。 */
  async function follow(o){const v=rabyVid.el({w:960});v.muted=true;v.playsInline=true;v.preload='auto';v.src=o.url;
    try{await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),20000);});
      let F;try{F=Array.from((await rabyVid.info(o.url)).T);}catch(e){F=Array.from({length:Math.ceil((o.dur||1)*30)},(_,i)=>i/30);}
      const fps=F.length>1?(F.length-1)/(F[F.length-1]-F[0]):30,skip=Math.max(1,Math.floor(fps/50)),ix=s=>{let l=0,r=F.length-1;while(l<r){const k=(l+r+1)>>1;if(F[k]<=s+1e-4)l=k;else r=k-1;}return l;},i0=ix(o.s0),i1=ix(o.s1),ref=ix(o.sref),order=[];
      for(let k=ref;k<=i1;k+=skip)order.push(k);for(let k=ref-skip;k>=i0;k-=skip)order.push(k);if(order.length<2)throw new Error('重疊的時間太短');if(order.length>6000)throw new Error('太長了（一次最多約 3 分鐘），先切短');
      const W=Math.max(200,640*Math.min(1,v.videoWidth/v.videoHeight*1.2)|0),H=Math.max(16,Math.round(W*v.videoHeight/v.videoWidth)),k=document.createElement('canvas');k.width=W;k.height=H;const x=k.getContext('2d',{willReadFrequently:true});
      const grab=async i=>{const mid=F[i+1]!=null?(F[i]+F[i+1])/2:F[i]+.4/fps;await new Promise(r=>{v.onseeked=r;v.currentTime=mid;setTimeout(r,2500);});x.drawImage(v,0,0,W,H);const d=x.getImageData(0,0,W,H).data,g=new Float32Array(W*H);for(let j=0,p=0;j<g.length;j++,p+=4)g[j]=.299*d[p]+.587*d[p+1]+.114*d[p+2];return{g,w:W,h:H};};
      await grab(ref);const A=aspect(o.quad,v.videoWidth,v.videoHeight),rw=A>=1?144:Math.max(48,Math.round(144*A)),rh=A>=1?Math.max(48,Math.round(144/A)):144,rf=flat(v,v.videoWidth,v.videoHeight,o.quad,rw,rh);let refUrl=null;if(rf){const c=document.createElement('canvas');c.width=rw;c.height=rh;c.getContext('2d').putImageData(new ImageData(rf.d,rw,rh),0,0);refUrl=c.toDataURL('image/png');}
      const r=await track({grab,ref,order,quad:o.quad.map(p=>[p[0]*W-.5,p[1]*H-.5]),onProgress:o.onProgress,stop:o.stop});if(r.stopped)throw new Error('已停止，沒有改到東西');
      if(r.quads.size<2)throw new Error('跟不住：第一格就認不出來。把四個角對準有邊框的地方，從沒被手擋住的那一格開始');
      return{tr:[...r.quads].sort((a,b)=>a[0]-b[0]).map(([i,q])=>[+F[i].toFixed(5),...q.flatMap(p=>[+((p[0]+.5)/W).toFixed(5),+((p[1]+.5)/H).toFixed(5)])]),ref:refUrl,skip:skip>1,frames:r.quads.size,total:order.length,lost:[-1,1].map(d=>r.lost[d]==null?null:F[r.lost[d]])};
    }finally{v.removeAttribute('src');try{v.load();}catch(e){}}}
  /* ---- 被手指擋住的地方（v536）：把螢幕那一塊攤平成小圖，跟開始跟的那一格比，明顯不一樣的就是擋在前面的東西 ---- */
  const FC=document.createElement('canvas'),fx=FC.getContext('2d',{willReadFrequently:true});
  /* 來源畫面裡的四邊形（0-1）→ 攤平的 w×h 彩色小圖 */
  function flat(src,sw,sh,q,w,h){const W=Math.min(640,sw),H=Math.max(2,Math.round(W*sh/sw));if(FC.width!==W||FC.height!==H){FC.width=W;FC.height=H;}fx.drawImage(src,0,0,W,H);const d=fx.getImageData(0,0,W,H).data,M=homo([[0,0],[1,0],[1,1],[0,1]],q);if(!M)return null;const o=new Uint8ClampedArray(w*h*4);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){const p=ap(M,(x+.5)/w,(y+.5)/h),X=p[0]*W-.5,Y=p[1]*H-.5;if(X<0||Y<0||X>=W-1||Y>=H-1){o[i+3]=0;continue;}const a=X|0,b=Y|0,f=X-a,g=Y-b,k=(b*W+a)*4;for(let c=0;c<3;c++)o[i+c]=(d[k+c]*(1-f)+d[k+4+c]*f)*(1-g)+(d[k+W*4+c]*(1-f)+d[k+W*4+4+c]*f)*g;o[i+3]=255;}return{d:o,w,h};}
  /* 底稿 R、現在 C（都是 flat 的結果）→ 遮罩畫布（不透明＝被擋住）；amt 靈敏度 0-100。一半以上都不一樣＝螢幕本身在變，回傳 null 不做 */
  const MC=document.createElement('canvas');
  function occlude(R,C,amt){const w=R.w,h=R.h,n=w*h,a=R.d,b=C.d,G=[1,1,1];/* 整體變亮變暗先扣掉：每色取比例的中位數 */for(let c=0;c<3;c++){const L=[];for(let i=c;i<n*4;i+=28)if(b[i-c+3]&&a[i]>12&&a[i]<245)L.push((b[i]+6)/(a[i]+6));if(L.length>20){L.sort((x,y)=>x-y);G[c]=Math.max(.5,Math.min(2,L[L.length>>1]));}}
    const D=new Float32Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=i*4;if(!b[k+3]||!a[k+3])continue;let m=1e9;/* 旁邊一格內有一樣的就算一樣（對位差一點點不算） */for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){const X=x+u,Y=y+v;if(X<0||Y<0||X>=w||Y>=h)continue;const j=(Y*w+X)*4,s=Math.abs(b[k]-a[j]*G[0])+Math.abs(b[k+1]-a[j+1]*G[1])+Math.abs(b[k+2]-a[j+2]*G[2]);if(s<m)m=s;}D[i]=m;}
    const box=(S,r)=>{const T=new Float32Array(n),O=new Float32Array(n);for(let y=0;y<h;y++){let s=0,c=0;for(let x=-r;x<w;x++){if(x+r<w){s+=S[y*w+x+r];c++;}if(x-r-1>=0){s-=S[y*w+x-r-1];c--;}if(x>=0)T[y*w+x]=s/c;}}for(let x=0;x<w;x++){let s=0,c=0;for(let y=-r;y<h;y++){if(y+r<h){s+=T[(y+r)*w+x];c++;}if(y-r-1>=0){s-=T[(y-r-1)*w+x];c--;}if(y>=0)O[y*w+x]=s/c;}}return O;};
    const th=110-amt*.9,S=new Float32Array(n);for(let i=0;i<n;i++)S[i]=D[i]>th?1:0;/* 去掉小點、補小洞、邊緣放軟 */const E=box(S,2),K=new Float32Array(n);let on=0;for(let i=0;i<n;i++)if(E[i]>.5){K[i]=1;on++;}if(on>n*.5)return null;if(on<n*.002)return false;const Z=box(K,1);
    if(MC.width!==w||MC.height!==h){MC.width=w;MC.height=h;}const g=MC.getContext('2d'),I=g.createImageData(w,h);for(let i=0;i<n;i++)I.data[i*4+3]=Math.min(1,Z[i]*1.15)*255;g.putImageData(I,0,0);return MC;}
  /* 素材第 s 秒時，從開始跟的那一格（p.q0）到現在的投影變換；p＝{q0,tr,skip} */
  function at(p,s,smooth){if(!p.tr||!p.tr.length)return null;s+=1e-4;const L=p.tr;let a=0,b=L.length-1;while(a<b){const m=(a+b+1)>>1;if(L[m][0]<=s)a=m;else b=m-1;}let q=L[a];const n=L[a+1];if(n&&s>q[0]&&(p.skip||smooth)){const u=Math.min(1,(s-q[0])/(n[0]-q[0]));q=q.map((v,i)=>v+(n[i]-v)*u);}return homo(p.q0,[1,3,5,7].map(i=>[q[i],q[i+1]]));}
  const convex=q=>{let s=0;for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4],z=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(z)<1e-9)return false;s+=Math.sign(z);}return Math.abs(s)===4;};
  const inside=(q,p)=>{let s=0;for(let k=0;k<4;k++){const a=q[k],b=q[(k+1)%4];s+=Math.sign((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]));}return Math.abs(s)===4;};
  /* 四邊形大概的寬÷高（q 0-1，乘上素材寬高） */
  const aspect=(q,w,h)=>{const d=(a,b)=>Math.hypot((q[a][0]-q[b][0])*w,(q[a][1]-q[b][1])*h);return Math.max(.05,Math.min(20,(d(0,1)+d(3,2))/Math.max(1e-6,d(0,3)+d(1,2))));};
  /* ---- 畫 ---- */
  let G=null;const VS='#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}',FS=`#version 300 es
precision highp float;uniform sampler2D t;uniform mat3 M;uniform vec2 S,Z;uniform vec4 q;out vec4 o;
void main(){vec3 p=M*vec3(gl_FragCoord.x,S.y-gl_FragCoord.y,1.);vec2 u=p.xy/p.z;vec2 a=vec2(q.x,1.);vec2 c=abs((u-.5)*a)-a*.5+q.y;float d=length(max(c,0.))+min(max(c.x,c.y),0.)-q.y;float w=max(fwidth(d),1e-5);
vec2 dx=dFdx(u),dy=dFdy(u);float k=clamp(.5-d/w,0.,1.);if(q.z>0.)k*=smoothstep(0.,q.z,-d);if(p.z<=0.||k<=0.){o=vec4(0.);return;}u=(u-.5)*Z+.5;dx*=Z;dy*=Z;vec2 e=.5-abs(u-.5),z=max(abs(dx)+abs(dy),1e-6);if(Z.x>1.)k*=clamp(e.x/z.x+.5,0.,1.);if(Z.y>1.)k*=clamp(e.y/z.y+.5,0.,1.);o=textureGrad(t,clamp(u,0.,1.),dx,dy)*k;}`;
  function boot(){if(G)return G;const c=document.createElement('canvas'),gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true});if(!gl)return G={bad:true};const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return G={bad:true};
    gl.useProgram(p);gl.bindVertexArray(gl.createVertexArray());gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const e=gl.getExtension('EXT_texture_filter_anisotropic');if(e)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);c.addEventListener('webglcontextlost',v=>{v.preventDefault();G=null;});return G={c,gl,u:k=>gl.getUniformLocation(p,k),max:gl.getParameter(gl.MAX_TEXTURE_SIZE)};}
  let F=null;
  function draw(src,sw,sh,W,H,quad,o){o=o||{};W=Math.max(1,Math.round(W));H=Math.max(1,Math.round(H));const Q=homo([[0,0],[1,0],[1,1],[0,1]],quad);if(!Q)return null;const sa=sw/sh,A=o.fit&&o.fit!=='fill'&&o.A>0?o.A:sa,z=A/sa,Z=A===sa?[1,1]:(o.fit==='cover')===(z<1)?[z,1]:[1,1/z],r=Math.min(.5,(o.r||0)/100)*Math.min(A,1),f=(o.f||0)/100*.5*Math.min(A,1),g=boot();/* Z：來源要取多大一塊（小於 1＝裁切，大於 1＝旁邊留空） */
    if(!g.bad&&!window.RABY_NO_GPU&&Math.max(sw,sh,W,H)<=g.max)try{const gl=g.gl,M=inv(Q);if(g.c.width!==W||g.c.height!==H){g.c.width=W;g.c.height=H;}gl.viewport(0,0,W,H);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniformMatrix3fv(g.u('M'),true,M);gl.uniform2f(g.u('S'),W,H);gl.uniform2f(g.u('Z'),Z[0],Z[1]);gl.uniform4f(g.u('q'),A,r,f,0);gl.drawArrays(gl.TRIANGLES,0,3);if(!gl.isContextLost()&&!gl.getError())return g.c;}catch(e){g.bad=true;}
    /* 沒有 WebGL：切成小格一塊一塊貼（圓角先在來源上剪） */F=F||document.createElement('canvas');if(F.width!==W||F.height!==H){F.width=W;F.height=H;}const x=F.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);let s=src;if(r>0||A!==sa){const h=Math.round(Math.max(sh*Math.min(1,Z[1]),16)),w=Math.round(h*A);s=document.createElement('canvas');s.width=w;s.height=h;const x2=s.getContext('2d');if(r>0){x2.beginPath();x2.roundRect(0,0,w,h,r*h);x2.clip();}const dw=w/Z[0],dh=h/Z[1];x2.drawImage(src,(w-dw)/2,(h-dh)/2,dw,dh);sw=w;sh=h;}
    const N=14;for(let j=0;j<N;j++)for(let i=0;i<N;i++){const p=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(q=>ap(Q,q[0]/N,q[1]/N));for(const[a,b,c,U]of[[0,1,3,0],[2,3,1,1]]){const w=sw/N,h=sh/N,A=p[a],B=p[b],C=p[c],m=U?[(A[0]-B[0])/w,(A[1]-B[1])/w,(A[0]-C[0])/h,(A[1]-C[1])/h]:[(B[0]-A[0])/w,(B[1]-A[1])/w,(C[0]-A[0])/h,(C[1]-A[1])/h],mx=(A[0]+B[0]+C[0])/3,my=(A[1]+B[1]+C[1])/3;
        x.save();x.beginPath();[A,B,C].forEach((q,k)=>{const l=Math.hypot(q[0]-mx,q[1]-my)||1,e=1+.7/l;x[k?'lineTo':'moveTo'](mx+(q[0]-mx)*e,my+(q[1]-my)*e);});x.clip();const ox=U?(i+1)*w:i*w,oy=U?(j+1)*h:j*h;x.setTransform(m[0],m[1],m[2],m[3],A[0]-m[0]*ox-m[2]*oy,A[1]-m[1]*ox-m[3]*oy);x.drawImage(s,0,0,sw,sh);x.restore();}}
    return F;}
  window.rabyPlanar={homo,ap,inv,mul,track,follow,at,aspect,flat,occlude,convex,inside,draw};
})();
