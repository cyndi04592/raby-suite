/* 芮比共用：補洞（像早期內容感知填色的做法，不是 AI）。多層 PatchMatch＋投票（Wexler 2007／Barnes 2009），洞邊用 pull-push 補平亮度差。
   pmInpaint(rgba Uint8ClampedArray（會被改）, W, H, hole Uint8Array（1＝要補）, {sk, ex（Uint8Array，1＝不要從這裡取樣）}) → 成功回傳 rgba，沒有可用來源回傳 null。PS（patchRepair）、LR（去除雜物「找相像紋理」）共用。 */
function pmInpaint(d,W,H,hole,o){o=o||{};if(o.sk==null)o.sk=.1;const R=3,PS=(2*R+1);
  // 金字塔
  const lv=[{w:W,h:H,c:new Float32Array(d),m:new Uint8Array(hole),e:o.ex?new Uint8Array(o.ex):null}];
  let hmax=0;{let x0=W,y0=H,x1=-1,y1=-1;for(let i=0;i<W*H;i++)if(hole[i]){const x=i%W,y=(i/W)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}hmax=Math.max(x1-x0+1,y1-y0+1);}
  while(hmax>10&&Math.min(lv[lv.length-1].w,lv[lv.length-1].h)>=4*PS){const a=lv[lv.length-1],w=a.w>>1,h=a.h>>1,c=new Float32Array(w*h*4),m=new Uint8Array(w*h);const e=a.e?new Uint8Array(w*h):null;if(e)for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=2*y*a.w+2*x;e[y*w+x]=a.e[i]|a.e[i+1]|a.e[i+a.w]|a.e[i+a.w+1];}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let n=0;const j=(y*w+x)*4;let hm=0;for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const i=(2*y+dy)*a.w+2*x+dx;if(a.m[i]){hm=1;continue;}n++;for(let k=0;k<4;k++)c[j+k]+=a.c[i*4+k];}
      if(n)for(let k=0;k<4;k++)c[j+k]/=n;m[y*w+x]=hm;}
    lv.push({w,h,c,m,e});hmax>>=1;}
  let op=true;for(let i=3;i<W*H*4;i+=4)if(d[i]!==255){op=false;break;}
  let nnx=null,nny=null,pw=0,ph=0;let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
  for(let L=lv.length-1;L>=0;L--){const{w,h,c,m,e:ex}=lv[L],N=w*h;
    // 合法的來源中心：整個方塊都在圖內、沒有洞
    const ok=new Uint8Array(N);{const rowH=new Int32Array(N);// 每列水平 PS 個內有沒有洞
      for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=m[y*w+x]|(ex?ex[y*w+x]:0);if(x>=PS)s-=m[y*w+x-PS]|(ex?ex[y*w+x-PS]:0);if(x>=PS-1)rowH[y*w+x-R]=s;}}
      for(let x=R;x<w-R;x++){let s=0;for(let y=0;y<h;y++){s+=rowH[y*w+x];if(y>=PS)s-=rowH[(y-PS)*w+x];if(y>=PS-1&&s===0)ok[(y-R)*w+x]=1;}}}
    let nOk=0;for(let i=0;i<N;i++)nOk+=ok[i];const okList=new Int32Array(nOk);for(let i=0,k=0;i<N;i++)if(ok[i])okList[k++]=i;if(okList.length<24&&!nnx){if(L===0)return null;continue;}
    // 目標：洞擴大 R 的範圍
    const tg=new Uint8Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x])for(let dy=-R;dy<=R;dy++){const Y=y+dy;if(Y<0||Y>=h)continue;for(let dx=-R;dx<=R;dx++){const X=x+dx;if(X>=0&&X<w)tg[Y*w+X]=1;}}
    let nT=0;for(let i=0;i<N;i++)nT+=tg[i];const T=new Int32Array(nT);for(let i=0,k=0;i<N;i++)if(tg[i])T[k++]=i;
    const fx=new Int32Array(N).fill(-1),fy=new Int32Array(N),fd=new Float32Array(N);
    const RW=w*4,ST=PS*4;
    /* 兩個 7×7 方塊的差（超過 best 就提早停）；不透明的圖不用算透明度，少 1/4 */
    const dist=(px,py,qx,qy,best)=>{let s=0,dx0=-R,dx1=R,dy0=-R,dy1=R;if(px<R)dx0=-px;if(px>=w-R)dx1=w-1-px;if(py<R)dy0=-py;if(py>=h-R)dy1=h-1-py;const n=(dx1-dx0+1)*4;let a=((py+dy0)*w+px+dx0)*4,b=((qy+dy0)*w+qx+dx0)*4;
      for(let y=dy0;y<=dy1;y++,a+=RW,b+=RW){if(op)for(let k=0;k<n;k+=4){const e0=c[a+k]-c[b+k],e1=c[a+k+1]-c[b+k+1],e2=c[a+k+2]-c[b+k+2];s+=e0*e0+e1*e1+e2*e2;}
        else for(let k=0;k<n;k++){const e=c[a+k]-c[b+k];s+=e*e;}
        if(s>=best)return s;}return s;};
    const randOk=()=>okList[(rnd()*okList.length)|0];
    // 起始：粗的那層放大，或隨機
    for(const i of T){const x=i%w,y=(i/w)|0;let q=-1;if(nnx){const cx=Math.min(pw-1,x>>1),cy=Math.min(ph-1,y>>1),ci=cy*pw+cx;if(nnx[ci]>=0){const qx=Math.min(w-1-R,Math.max(R,nnx[ci]*2+(x&1))),qy=Math.min(h-1-R,Math.max(R,nny[ci]*2+(y&1)));if(ok[qy*w+qx])q=qy*w+qx;}}if(q<0)q=randOk();fx[i]=q%w;fy[i]=(q/w)|0;}
    if(!nnx){// 最粗：洞先用周圍顏色往內長
      const st=new Uint8Array(N);for(let i=0;i<N;i++)st[i]=m[i]?0:1;let cur=[];for(let i=0;i<N;i++)if(!st[i]){const x=i%w,y=(i/w)|0;if((x>0&&st[i-1])||(x<w-1&&st[i+1])||(y>0&&st[i-w])||(y<h-1&&st[i+w]))cur.push(i);}
      let guard=0;while(cur.length&&guard++<4*(w+h)){const vals=cur.map(i=>{const x=i%w,y=(i/w)|0,v=[0,0,0,0];let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(st[j]!==1)continue;n++;for(let k=0;k<4;k++)v[k]+=c[j*4+k];}return n?v.map(t=>t/n):null;});
        const nx=[];cur.forEach((i,k)=>{if(vals[k]){for(let t=0;t<4;t++)c[i*4+t]=vals[k][t];st[i]=1;}});cur.forEach(i=>{const x=i%w,y=(i/w)|0;for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&st[j]===0){st[j]=2;nx.push(j);}});cur=nx.concat(cur.filter(i=>st[i]!==1));}}
    const vote=(all)=>{const acc=new Float32Array(N*4),ws=new Float32Array(N);let s2=0,cnt=0;for(const i of T){s2+=fd[i];cnt++;}const sig=Math.max(1,s2/Math.max(1,cnt))*(o.sk||1);
      for(let k=0;k<nT;k++){const i=T[k],px=i%w,py=(i/w)|0,qx=fx[i],qy=fy[i],wt=Math.exp(-fd[i]/(2*sig))+1e-6,dx0=px<R?-px:-R,dx1=px>=w-R?w-1-px:R,dy0=py<R?-py:-R,dy1=py>=h-R?h-1-py:R;
        for(let dy=dy0;dy<=dy1;dy++){let t=(py+dy)*w+px+dx0,s=((qy+dy)*w+qx+dx0)*4;for(let dx=dx0;dx<=dx1;dx++,t++,s+=4){if(!m[t]&&!(all&&tg[t]))continue;const u=t*4;acc[u]+=c[s]*wt;acc[u+1]+=c[s+1]*wt;acc[u+2]+=c[s+2]*wt;acc[u+3]+=c[s+3]*wt;ws[t]+=wt;}}}
      if(all){for(let t=0;t<N;t++)if(ws[t]>0)for(let k=0;k<4;k++)acc[t*4+k]/=ws[t];return{acc,ws};}for(let t=0;t<N;t++)if(m[t]&&ws[t]>0){for(let k=0;k<4;k++)c[t*4+k]=acc[t*4+k]/ws[t];}};
    if(nnx){for(const i of T)fd[i]=dist(i%w,(i/w)|0,fx[i],fy[i],Infinity);vote();}
    const EM=L===0?(o.fineIters||1):L===1?2:Math.min(8,3+(lv.length-1-L)),IT=L===0?1:L===1?2:4,RAD=nnx?Math.min(Math.max(w,h),L===0?8:32):Math.max(w,h);
    for(let e=0;e<EM;e++){for(const i of T)fd[i]=dist(i%w,(i/w)|0,fx[i],fy[i],Infinity);
      for(let it=0;it<IT;it++){const rev=it&1;for(let k=0;k<T.length;k++){const i=T[rev?T.length-1-k:k],px=i%w,py=(i/w)|0;let bx=fx[i],by=fy[i],bd=fd[i];
          let qx,qy,j,dd;const s=rev?1:-1;
          if(px+s>=0&&px+s<w&&tg[i+s]){qx=fx[i+s]-s;qy=fy[i+s];if(qx>=R&&qx<w-R&&(qx!==bx||qy!==by)&&ok[qy*w+qx]){dd=dist(px,py,qx,qy,bd);if(dd<bd){bd=dd;bx=qx;by=qy;}}}
          j=i+s*w;if(py+s>=0&&py+s<h&&tg[j]){qx=fx[j];qy=fy[j]-s;if(qy>=R&&qy<h-R&&(qx!==bx||qy!==by)&&ok[qy*w+qx]){dd=dist(px,py,qx,qy,bd);if(dd<bd){bd=dd;bx=qx;by=qy;}}}
          for(let rad=RAD;rad>=1;rad>>=1){qx=bx+Math.round((rnd()*2-1)*rad);qy=by+Math.round((rnd()*2-1)*rad);if(qx<R||qy<R||qx>=w-R||qy>=h-R||!ok[qy*w+qx])continue;dd=dist(px,py,qx,qy,bd);if(dd<bd){bd=dd;bx=qx;by=qy;}}
          fx[i]=bx;fy[i]=by;fd[i]=bd;}}
      vote();}
    if(L===0&&o.seam!==false){// 接縫：洞邊外一圈「原本的顏色－拼出來的顏色」的差，用 pull-push 平滑補進洞裡
      const V=vote(true),D=new Float32Array(N*4),Wt=new Float32Array(N);for(const i of T){if(m[i]||V.ws[i]<=0)continue;const x=i%w,y=(i/w)|0;let nb=0;for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&m[j])nb=1;if(!nb)continue;for(let k=0;k<4;k++)D[i*4+k]=c[i*4+k]-V.acc[i*4+k];Wt[i]=1;}
      /* 只算洞附近那一塊 */let ax=w,ay=h,bx=0,by=0;for(let k=0;k<nT;k++){const x=T[k]%w,y=(T[k]/w)|0;if(x<ax)ax=x;if(x>bx)bx=x;if(y<ay)ay=y;if(y>by)by=y;}const cw=bx-ax+1,ch=by-ay+1,D2=new Float32Array(cw*ch*4),W2=new Float32Array(cw*ch);for(let y=0;y<ch;y++){const r=(ay+y)*w+ax;D2.set(D.subarray(r*4,(r+cw)*4),y*cw*4);W2.set(Wt.subarray(r,r+cw),y*cw);}
      const F=pullPush(D2,W2,cw,ch);for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=(ay+y)*w+ax+x,j=(y*cw+x)*4;if(m[i])for(let k=0;k<4;k++)c[i*4+k]+=F[j+k];}}
    nnx=fx;nny=fy;pw=w;ph=h;}
  const c0=lv[0].c;for(let i=0;i<W*H;i++)if(hole[i])for(let k=0;k<4;k++)d[i*4+k]=Math.max(0,Math.min(255,Math.round(c0[i*4+k])));return d;}
function pullPush(D,Wt,w,h){if(w<=1&&h<=1)return D.slice();const w2=Math.max(1,(w+1)>>1),h2=Math.max(1,(h+1)>>1),d2=new Float32Array(w2*h2*4),t2=new Float32Array(w2*h2);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,wt=Wt[i];if(!wt)continue;const j=(y>>1)*w2+(x>>1);t2[j]+=wt;for(let k=0;k<4;k++)d2[j*4+k]+=D[i*4+k]*wt;}
  for(let j=0;j<w2*h2;j++)if(t2[j]>0){for(let k=0;k<4;k++)d2[j*4+k]/=t2[j];t2[j]=Math.min(1,t2[j]);}
  const up=(w2===w&&h2===h)?d2:pullPush(d2,t2,w2,h2),out=new Float32Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,wt=Math.min(1,Wt[i]);// 雙線性取粗一層
    const fx=Math.min(w2-1,Math.max(0,(x-.5)/2)),fy=Math.min(h2-1,Math.max(0,(y-.5)/2)),x0=fx|0,y0=fy|0,x1=Math.min(w2-1,x0+1),y1=Math.min(h2-1,y0+1),ax=fx-x0,ay=fy-y0;
    for(let k=0;k<4;k++){const v=(up[(y0*w2+x0)*4+k]*(1-ax)+up[(y0*w2+x1)*4+k]*ax)*(1-ay)+(up[(y1*w2+x0)*4+k]*(1-ax)+up[(y1*w2+x1)*4+k]*ax)*ay;out[i*4+k]=wt*D[i*4+k]+(1-wt)*v;}}
  return out;}
/* v434：同一個檔也可以當背景執行緒（PS 污點修復大筆用），收到 {no,d,W,H,hole} 算完回 {no,out}（out＝null 代表沒有可用來源） */
if(typeof window==='undefined'&&typeof postMessage==='function')onmessage=e=>{const a=e.data,r=pmInpaint(a.d,a.W,a.H,a.hole,{});postMessage({no:a.no,out:r||null},r?[r.buffer]:[]);};
