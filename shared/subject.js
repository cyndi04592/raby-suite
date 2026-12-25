/* 共用：選取主體（v132 從 ps.js 搬出來，PS 的「選取主體」和 LR 的「主體遮罩」都用它）。
   不是 AI 模型：用顯著度（跟畫面邊緣連得順的多半是背景）＋主體／背景分色＋相鄰平滑，再用導向濾波把邊緣貼齊照片。
   rabySubject.mask(畫布) → {cv（同尺寸，alpha＝主體）,how:'alpha'|'color',share}；refine(照片,遮罩,k)；saliency(Lab,w,h)。 */
(function(){
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function mask(full){const W=full.width,H=full.height;const k=Math.min(1,420/Math.max(W,H)),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k));
  const sm=mk(w,h),sc=sm.getContext('2d');sc.drawImage(full,0,0,w,h);const D=sc.getImageData(0,0,w,h).data,N=w*h;
  const out=mk(W,H),oc=out.getContext('2d');
  let tr=0;for(let i=3;i<D.length;i+=4)if(D[i]<20)tr++;
  if(tr>N*0.05){const id=oc.createImageData(W,H);const fd=full.getContext('2d').getImageData(0,0,W,H).data;for(let i=3;i<fd.length;i+=4)id.data[i]=fd[i]>40?255:0;oc.putImageData(id,0,0);return{cv:out,how:'alpha'};}
  const Lb=new Float32Array(N*3);const lin=v=>(v/=255)<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4),f=t=>t>0.008856?Math.cbrt(t):7.787*t+16/116;
  for(let i=0;i<N;i++){const r=lin(D[i*4]),g=lin(D[i*4+1]),b=lin(D[i*4+2]);const X=f((r*0.4124+g*0.3576+b*0.1805)/0.95047),Y=f(r*0.2126+g*0.7152+b*0.0722),Z=f((r*0.0193+g*0.1192+b*0.9505)/1.08883);Lb[i*3]=116*Y-16;Lb[i*3+1]=500*(X-Y);Lb[i*3+2]=200*(Y-Z);}
  const rnd=(s=>()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff)(7);
  const kmeans=(idx,K)=>{if(!idx.length)return[];const n=Math.min(idx.length,5000),smp=[];for(let i=0;i<n;i++)smp.push(idx[Math.floor(i*idx.length/n)]);const C=[];for(let j=0;j<K;j++){const p=smp[Math.floor(rnd()*smp.length)];C.push([Lb[p*3],Lb[p*3+1],Lb[p*3+2]]);}
    for(let it=0;it<8;it++){const acc=C.map(()=>[0,0,0,0]);for(const p of smp){let bj=0,bd=1e9;for(let j=0;j<K;j++){const c=C[j],d=(Lb[p*3]-c[0])**2+(Lb[p*3+1]-c[1])**2+(Lb[p*3+2]-c[2])**2;if(d<bd){bd=d;bj=j;}}const a=acc[bj];a[0]+=Lb[p*3];a[1]+=Lb[p*3+1];a[2]+=Lb[p*3+2];a[3]++;}
      acc.forEach((a,j)=>{if(a[3])C[j]=[a[0]/a[3],a[1]/a[3],a[2]/a[3]];});}return C;};
  const dmin=(p,C)=>{let bd=1e9;for(const c of C){const d=(Lb[p*3]-c[0])**2+(Lb[p*3+1]-c[1])**2+(Lb[p*3+2]-c[2])**2;if(d<bd)bd=d;}return Math.sqrt(bd);};
  const band=Math.max(2,Math.round(Math.max(w,h)*0.03)),onB=new Uint8Array(N),border=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<band||y<band||x>=w-band||y>=h-band){onB[y*w+x]=1;border.push(y*w+x);}
  let bgC;const sal=saliency(Lb,w,h);let nf=0;const lab=new Uint8Array(N);
  {let mxs=0;for(let i=0;i<N;i++)if(sal[i]>mxs)mxs=sal[i];if(mxs<0.05)throw new Error('畫面顏色太一致，找不到明顯的主體');
   const hist=new Float64Array(256);for(let i=0;i<N;i++)hist[Math.min(255,Math.floor(sal[i]/mxs*255))]++;let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sB=0,wB=0,best=0,th=128;for(let t=0;t<256;t++){wB+=hist[t];if(!wB)continue;const wF=N-wB;if(!wF)break;sB+=t*hist[t];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)**2;if(v>best){best=v;th=t;}}
   const T=Math.max(th/255*mxs,0.15*mxs);for(let i=0;i<N;i++){sal[i]/=mxs;if(sal[i]>T/mxs){lab[i]=1;nf++;}}}
  if(nf<N*0.003)throw new Error('找不到明顯的主體（主體太小或跟背景顏色太像）');
  /* 鄰居相似度權重 */let bsum=0,bn=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(x+1<w){const q=p+1;bsum+=(Lb[p*3]-Lb[q*3])**2+(Lb[p*3+1]-Lb[q*3+1])**2+(Lb[p*3+2]-Lb[q*3+2])**2;bn++;}}const beta=1/(2*Math.max(1,bsum/bn));
  const wR=new Float32Array(N),wD=new Float32Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;const dd=q=>Math.exp(-beta*((Lb[p*3]-Lb[q*3])**2+(Lb[p*3+1]-Lb[q*3+1])**2+(Lb[p*3+2]-Lb[q*3+2])**2));if(x+1<w)wR[p]=dd(p+1);if(y+1<h)wD[p]=dd(p+w);}
  const LAM=14,SALW=30,uF=new Float32Array(N),uB=new Float32Array(N);
  for(let it=0;it<5;it++){const fi=[],bi=[];for(let i=0;i<N;i++)(lab[i]?fi:bi).push(i);if(fi.length<10)break;const fgC=kmeans(fi,8);bgC=kmeans(bi,8);
    for(let i=0;i<N;i++){uF[i]=dmin(i,fgC)+SALW*(1-sal[i]);uB[i]=dmin(i,bgC)+SALW*sal[i];}
    for(let sw=0;sw<4;sw++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;let cF=uF[p],cB=uB[p];
      const nb=(q,ww)=>{const v=LAM*ww;if(lab[q])cB+=v;else cF+=v;};if(x>0)nb(p-1,wR[p-1]);if(x+1<w)nb(p+1,wR[p]);if(y>0)nb(p-w,wD[p-w]);if(y+1<h)nb(p+w,wD[p]);lab[p]=cF<cB?1:0;}}
  /* 留大塊、補小洞 */
  const comp=(val)=>{const id=new Int32Array(N).fill(-1),sizes=[],touch=[];const st=[];for(let i=0;i<N;i++){if(lab[i]!==val||id[i]>=0)continue;const c=sizes.length;let n=0,t=false;id[i]=c;st.push(i);while(st.length){const p=st.pop();n++;const x=p%w,y=(p-x)/w;if(x===0||y===0||x===w-1||y===h-1)t=true;for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(q>=0&&lab[q]===val&&id[q]<0){id[q]=c;st.push(q);}}sizes.push(n);touch.push(t);}return{id,sizes,touch};};
  let A=comp(1);if(!A.sizes.length)throw new Error('找不到明顯的主體');const big=Math.max(...A.sizes);for(let i=0;i<N;i++)if(lab[i]&&A.sizes[A.id[i]]<big*0.08)lab[i]=0;
  const fgN=lab.reduce((s,v)=>s+v,0),Bc=comp(0);for(let i=0;i<N;i++)if(!lab[i]&&!Bc.touch[Bc.id[i]]&&Bc.sizes[Bc.id[i]]<fgN*0.015)lab[i]=1;
  const m=mk(w,h),mc=m.getContext('2d'),mi=mc.createImageData(w,h);for(let i=0;i<N;i++){mi.data[i*4+3]=lab[i]?255:0;}mc.putImageData(mi,0,0);
  oc.imageSmoothingQuality='high';oc.filter=`blur(${Math.max(0.6,0.5/k)}px)`;oc.drawImage(m,0,0,W,H);oc.filter='none';const od=oc.getImageData(0,0,W,H);for(let i=3;i<od.data.length;i+=4){const v=(od.data[i]-96)*255/64;od.data[i]=v<0?0:v>255?255:v;}oc.putImageData(od,0,0);
  try{refine(full,out,k);}catch(e){}
  return{cv:out,how:'color',share:fgN/N};}

function refine(full,out,k){const W=full.width,H=full.height,k2=Math.min(1,1400/Math.max(W,H)),w=Math.max(8,Math.round(W*k2)),h=Math.max(8,Math.round(H*k2)),N=w*h;
  const a=mk(w,h),ac=a.getContext('2d');ac.imageSmoothingQuality='high';ac.drawImage(full,0,0,w,h);const D=ac.getImageData(0,0,w,h).data;
  const b=mk(w,h),bc=b.getContext('2d');bc.imageSmoothingQuality='high';bc.drawImage(out,0,0,w,h);const M=bc.getImageData(0,0,w,h).data;
  const I=new Float32Array(N),P=new Float32Array(N);for(let i=0;i<N;i++){I[i]=(D[i*4]*.299+D[i*4+1]*.587+D[i*4+2]*.114)/255;P[i]=M[i*4+3]/255;}
  const r=Math.max(3,Math.round(1.6*k2/k)),eps=4e-4;
  const box=src=>{const S2=new Float64Array((w+1)*(h+1));for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=src[y*w+x];S2[(y+1)*(w+1)+x+1]=S2[y*(w+1)+x+1]+row;}}
    const o=new Float32Array(N);for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);o[y*w+x]=(S2[y1*(w+1)+x1]-S2[y0*(w+1)+x1]-S2[y1*(w+1)+x0]+S2[y0*(w+1)+x0])/((y1-y0)*(x1-x0));}}return o;};
  const II=new Float32Array(N),IP=new Float32Array(N);for(let i=0;i<N;i++){II[i]=I[i]*I[i];IP[i]=I[i]*P[i];}
  const mI=box(I),mP=box(P),mII=box(II),mIP=box(IP),A=new Float32Array(N),B=new Float32Array(N);
  for(let i=0;i<N;i++){const v=mII[i]-mI[i]*mI[i],cv=mIP[i]-mI[i]*mP[i];A[i]=cv/(v+eps);B[i]=mP[i]-A[i]*mI[i];}
  const mA=box(A),mB=box(B);const id=bc.createImageData(w,h);
  for(let i=0;i<N;i++){let q=mA[i]*I[i]+mB[i];/* 只在邊緣帶裡換：原本很確定（全有／全無）的地方不動 */const p0=P[i];if(p0<=0.001&&q<0.6)q=0;else if(p0>=0.999&&q>0.4)q=1;q=(q-0.5)*1.6+0.5;id.data[i*4+3]=q<0?0:q>1?255:Math.round(q*255);}
  bc.putImageData(id,0,0);const oc=out.getContext('2d');oc.clearRect(0,0,W,H);oc.imageSmoothingQuality='high';oc.drawImage(b,0,0,W,H);}


function saliency(Lb,w,h){const N=w*h,K=500,st=Math.max(4,Math.round(Math.sqrt(N/K))),cx=[],lab=new Int32Array(N).fill(-1),dist=new Float32Array(N);
  for(let y=st/2;y<h;y+=st)for(let x=st/2;x<w;x+=st){const p=Math.floor(y)*w+Math.floor(x);cx.push([Lb[p*3],Lb[p*3+1],Lb[p*3+2],x,y]);}
  const M=10,inv=(M/st)**2;for(let it=0;it<8;it++){dist.fill(1e9);cx.forEach((c,k)=>{const x0=Math.max(0,Math.floor(c[3]-st)),x1=Math.min(w,Math.ceil(c[3]+st)),y0=Math.max(0,Math.floor(c[4]-st)),y1=Math.min(h,Math.ceil(c[4]+st));
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const p=y*w+x,d=(Lb[p*3]-c[0])**2+(Lb[p*3+1]-c[1])**2+(Lb[p*3+2]-c[2])**2+((x-c[3])**2+(y-c[4])**2)*inv;if(d<dist[p]){dist[p]=d;lab[p]=k;}}});
    const acc=cx.map(()=>[0,0,0,0,0,0]);for(let p=0;p<N;p++){const a=acc[lab[p]];if(!a)continue;a[0]+=Lb[p*3];a[1]+=Lb[p*3+1];a[2]+=Lb[p*3+2];a[3]+=p%w;a[4]+=Math.floor(p/w);a[5]++;}
    acc.forEach((a,k)=>{if(a[5])cx[k]=[a[0]/a[5],a[1]/a[5],a[2]/a[5],a[3]/a[5],a[4]/a[5]];});}
  /* 連通：每個標籤只留最大一塊，其他碎片併給鄰居 */
  {const seen=new Int32Array(N).fill(-1),stk=[],pieces=[];for(let i=0;i<N;i++){if(seen[i]>=0)continue;const L=lab[i],mem=[];seen[i]=pieces.length;stk.push(i);while(stk.length){const p=stk.pop();mem.push(p);const x=p%w;for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w])if(q>=0&&q<N&&seen[q]<0&&lab[q]===L){seen[q]=pieces.length;stk.push(q);}}pieces.push({L,mem});}
   const bestOf=new Map();pieces.forEach((pc,i)=>{const b=bestOf.get(pc.L);if(b==null||pieces[b].mem.length<pc.mem.length)bestOf.set(pc.L,i);});
   pieces.forEach((pc,i)=>{if(bestOf.get(pc.L)===i)return;let nl=-1;for(const p of pc.mem){const x=p%w;for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w])if(q>=0&&q<N&&lab[q]!==pc.L){nl=lab[q];break;}if(nl>=0)break;}if(nl>=0)for(const p of pc.mem)lab[p]=nl;});}
  const idm=new Map();let n=0;for(let p=0;p<N;p++){if(!idm.has(lab[p]))idm.set(lab[p],n++);lab[p]=idm.get(lab[p]);}
  const C=new Float64Array(n*3),P=new Float64Array(n*2),cnt=new Float64Array(n),bnd=new Uint8Array(n);
  for(let p=0;p<N;p++){const k=lab[p],x=p%w,y=(p-x)/w;C[k*3]+=Lb[p*3];C[k*3+1]+=Lb[p*3+1];C[k*3+2]+=Lb[p*3+2];P[k*2]+=x/w;P[k*2+1]+=y/h;cnt[k]++;if(x===0||y===0||x===w-1||y===h-1)bnd[k]=1;}
  for(let k=0;k<n;k++){C[k*3]/=cnt[k];C[k*3+1]/=cnt[k];C[k*3+2]/=cnt[k];P[k*2]/=cnt[k];P[k*2+1]/=cnt[k];}
  const cd=(a,b)=>Math.sqrt((C[a*3]-C[b*3])**2+(C[a*3+1]-C[b*3+1])**2+(C[a*3+2]-C[b*3+2])**2);
  const adj=Array.from({length:n},()=>new Set());for(let p=0;p<N;p++){const x=p%w,a=lab[p];if(x<w-1&&lab[p+1]!==a){adj[a].add(lab[p+1]);adj[lab[p+1]].add(a);}if(p+w<N&&lab[p+w]!==a){adj[a].add(lab[p+w]);adj[lab[p+w]].add(a);}}
  /* 四邊裡如果有一邊的顏色跟另外三邊差很多（常見：人或商品從下緣進入畫面），那一邊不當背景 */
  {const side=[[],[],[],[]];for(let p=0;p<N;p++){const x=p%w,y=(p-x)/w,k=lab[p];if(y===0)side[0].push(k);if(y===h-1)side[1].push(k);if(x===0)side[2].push(k);if(x===w-1)side[3].push(k);}
   const sk=side.map(a=>[...new Set(a)]);const sc4=sk.map((a,i)=>{const oth=sk.filter((_,j)=>j!==i).flat();let t=0,wt=0;for(const k of a){let m=1e9;for(const j of oth)m=Math.min(m,cd(k,j));t+=m*cnt[k];wt+=cnt[k];}return wt?t/wt:0;});
   const ord=[...sc4].sort((a,b)=>a-b),med=(ord[1]+ord[2])/2,mi=sc4.indexOf(ord[3]);
   if(ord[3]>12&&ord[3]>2.2*Math.max(med,2)){const keep=new Set(sk.filter((_,j)=>j!==mi).flat());for(const k of sk[mi])if(!keep.has(k))bnd[k]=0;}}
  const B=[];for(let k=0;k<n;k++)if(bnd[k])B.push(k);
  /* 每塊到其他塊的最短「顏色路徑」（邊緣的塊之間當作 0 距離相連） */
  const geo=new Float32Array(n*n);const hp=[];const push=(d,k)=>{hp.push([d,k]);let i=hp.length-1;while(i){const pa=(i-1)>>1;if(hp[pa][0]<=hp[i][0])break;[hp[pa],hp[i]]=[hp[i],hp[pa]];i=pa;}};
  const pop=()=>{const t=hp[0],l=hp.pop();if(hp.length){hp[0]=l;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<hp.length&&hp[a][0]<hp[m][0])m=a;if(b<hp.length&&hp[b][0]<hp[m][0])m=b;if(m===i)break;[hp[m],hp[i]]=[hp[i],hp[m]];i=m;}}return t;};
  const dd=new Float64Array(n);for(let s=0;s<n;s++){dd.fill(1e9);dd[s]=0;hp.length=0;push(0,s);while(hp.length){const [d,k]=pop();if(d>dd[k])continue;const nb=bnd[k]?[...adj[k],...B]:adj[k];for(const j of nb){const nd=d+(bnd[k]&&bnd[j]?0:cd(k,j));if(nd<dd[j]){dd[j]=nd;push(nd,j);}}}geo.set(dd,s*n);}
  const sc=10,bgP=new Float64Array(n);for(let k=0;k<n;k++){let area=0,len=0;for(let j=0;j<n;j++){const e=Math.exp(-(geo[k*n+j]**2)/(2*sc*sc));area+=e;if(bnd[j])len+=e;}const bc=len/Math.sqrt(area);bgP[k]=1-Math.exp(-(bc*bc)/2);}
  const ctr=new Float64Array(n);let cm=0;for(let k=0;k<n;k++){let s=0;for(let j=0;j<n;j++){const ds=(P[k*2]-P[j*2])**2+(P[k*2+1]-P[j*2+1])**2;s+=cd(k,j)*Math.exp(-ds/(2*0.25*0.25))*bgP[j];}ctr[k]=s;if(s>cm)cm=s;}
  for(let k=0;k<n;k++)ctr[k]/=cm||1;
  const s=new Float64Array(n);for(let k=0;k<n;k++)s[k]=ctr[k];const wij=(a,b)=>Math.exp(-(cd(a,b)**2)/(2*sc*sc))+0.1;
  for(let it=0;it<150;it++)for(let k=0;k<n;k++){let num=ctr[k],den=bgP[k]+ctr[k];for(const j of adj[k]){const ww=wij(k,j);num+=ww*s[j];den+=ww;}s[k]=den?num/den:0;}
  const out=new Float32Array(N);for(let p=0;p<N;p++)out[p]=s[lab[p]];return out;}
/* 選取天空（v132）：縮到長邊 480，從上緣「平滑、沒紋理」的點開始往下長：跟鄰點顏色接近、跟天空顏色（上緣取樣分 6 群）不會差太遠才算；
   再把「不連著但顏色就是天空、又在天空範圍內」的點補進來（樹枝、鐵塔縫隙看出去的天空），最後放大、用照片貼齊邊緣。 */
function sky(full){const W=full.width,H=full.height,k=Math.min(1,480/Math.max(W,H)),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k)),N=w*h;
  const sm=mk(w,h),sc=sm.getContext('2d');sc.imageSmoothingQuality='high';sc.drawImage(full,0,0,w,h);const D=sc.getImageData(0,0,w,h).data;
  const Lb=new Float32Array(N*3);const lin=v=>(v/=255)<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4),f=t=>t>0.008856?Math.cbrt(t):7.787*t+16/116;
  for(let i=0;i<N;i++){const r=lin(D[i*4]),g=lin(D[i*4+1]),b=lin(D[i*4+2]);const X=f((r*0.4124+g*0.3576+b*0.1805)/0.95047),Y=f(r*0.2126+g*0.7152+b*0.0722),Z=f((r*0.0193+g*0.1192+b*0.9505)/1.08883);Lb[i*3]=116*Y-16;Lb[i*3+1]=500*(X-Y);Lb[i*3+2]=200*(Y-Z);}
  const cd=(p,q)=>Math.sqrt((Lb[p*3]-Lb[q*3])**2+(Lb[p*3+1]-Lb[q*3+1])**2+(Lb[p*3+2]-Lb[q*3+2])**2);
  /* 紋理：跟上下左右的最大差 */const tx=new Float32Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;let m=0;if(x>0)m=Math.max(m,cd(p,p-1));if(x<w-1)m=Math.max(m,cd(p,p+1));if(y>0)m=Math.max(m,cd(p,p-w));if(y<h-1)m=Math.max(m,cd(p,p+w));tx[p]=m;}
  const band=Math.max(2,Math.round(h*0.04)),seeds=[];for(let y=0;y<band;y++)for(let x=0;x<w;x++){const p=y*w+x;if(tx[p]<4.5&&Lb[p*3]>12)seeds.push(p);}
  if(seeds.length<w*band*0.12)throw new Error('上面一帶找不到平滑的天空（天空太小、被東西擋住或有很多雲紋）');
  /* 天空顏色：種子分 6 群 */const C=[];{const n=Math.min(seeds.length,3000),smp=[];for(let i=0;i<n;i++)smp.push(seeds[Math.floor(i*seeds.length/n)]);for(let j=0;j<6;j++){const q=smp[Math.floor((j+.5)*smp.length/6)];C.push([Lb[q*3],Lb[q*3+1],Lb[q*3+2]]);}
    for(let it=0;it<8;it++){const acc=C.map(()=>[0,0,0,0]);for(const q of smp){let bj=0,bd=1e9;for(let j=0;j<C.length;j++){const c=C[j],d=(Lb[q*3]-c[0])**2+(Lb[q*3+1]-c[1])**2+(Lb[q*3+2]-c[2])**2;if(d<bd){bd=d;bj=j;}}const a=acc[bj];a[0]+=Lb[q*3];a[1]+=Lb[q*3+1];a[2]+=Lb[q*3+2];a[3]++;}acc.forEach((a,j)=>{if(a[3])C[j]=[a[0]/a[3],a[1]/a[3],a[2]/a[3]];});}}
  const dsky=p=>{let bd=1e9;for(const c of C){const d=(Lb[p*3]-c[0])**2+(Lb[p*3+1]-c[1])**2+(Lb[p*3+2]-c[2])**2;if(d<bd)bd=d;}return Math.sqrt(bd);};
  const ds=new Float32Array(N);for(let i=0;i<N;i++)ds[i]=dsky(i);
  const lab=new Uint8Array(N),st=[];for(const p of seeds){lab[p]=1;st.push(p);}
  /* 往下長：天空會慢慢變色（漸層），所以跟鄰點像就可以，但離天空顏色太遠（>30）或紋理多就停 */
  while(st.length){const p=st.pop(),x=p%w;for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w]){if(q<0||q>=N||lab[q])continue;const cl=Lb[q*3]>62&&Math.hypot(Lb[q*3+1],Lb[q*3+2])<18;if(cd(p,q)<4.5&&tx[q]<7&&(ds[q]<80||cl)){lab[q]=1;st.push(q);}}}
  let maxY=0,cnt=0;for(let i=0;i<N;i++)if(lab[i]){cnt++;const y=(i/w)|0;if(y>maxY)maxY=y;}
  if(cnt<N*0.03)throw new Error('找不到天空');
  {let bot=0;for(let x=0;x<w;x++)if(lab[(h-1)*w+x])bot++;if(bot>w*0.5)throw new Error('這張看起來沒有天空（上面的平滑區域一路連到畫面最下面，可能是背景牆或模糊背景）');}
  /* 每一欄天空最低到哪（用來判斷縫隙裡的點是不是天空） */const colLow=new Int32Array(w).fill(-1);for(let i=0;i<N;i++)if(lab[i]){const x=i%w,y=(i/w)|0;if(y>colLow[x])colLow[x]=y;}
  const lowS=new Int32Array(w);for(let x=0;x<w;x++){let m=-1;for(let d=-Math.round(w*.12);d<=Math.round(w*.12);d++){const xx=x+d;if(xx>=0&&xx<w&&colLow[xx]>m)m=colLow[xx];}lowS[x]=m;}
  /* 天空大多是上下漸層：每一列的天空平均色，縫隙裡跟同一列天空色很像的也算 */
  const RM=new Float32Array(h*3),RN=new Float32Array(h);for(let i=0;i<N;i++)if(lab[i]){const y=(i/w)|0;RM[y*3]+=Lb[i*3];RM[y*3+1]+=Lb[i*3+1];RM[y*3+2]+=Lb[i*3+2];RN[y]++;}
  {let last=-1;for(let y=0;y<h;y++){if(RN[y]>2){for(let j=0;j<3;j++)RM[y*3+j]/=RN[y];last=y;}else if(last>=0){for(let j=0;j<3;j++)RM[y*3+j]=RM[last*3+j];RN[y]=-1;}}}
  /* 離已經是天空的地方多遠（縫隙一定就在天空旁邊；離很遠的像色塊不算） */
  const DT=new Float32Array(N);for(let i=0;i<N;i++)DT[i]=lab[i]?0:1e9;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(x>0)DT[p]=Math.min(DT[p],DT[p-1]+1);if(y>0)DT[p]=Math.min(DT[p],DT[p-w]+1);}
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const p=y*w+x;if(x<w-1)DT[p]=Math.min(DT[p],DT[p+1]+1);if(y<h-1)DT[p]=Math.min(DT[p],DT[p+w]+1);}
  const near=Math.max(3,w*0.03);
  const add=[];for(let i=0;i<N;i++){if(lab[i]||DT[i]>near)continue;const x=i%w,y=(i/w)|0;if(y>lowS[x]||!RN[y])continue;const dr=Math.sqrt((Lb[i*3]-RM[y*3])**2+(Lb[i*3+1]-RM[y*3+1])**2+(Lb[i*3+2]-RM[y*3+2])**2);if((ds[i]<13||dr<13)&&tx[i]<24){lab[i]=1;add.push(i);}}
  while(add.length){const p=add.pop(),x=p%w;for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w]){if(q<0||q>=N||lab[q])continue;const qy=(q/w)|0;if(qy>lowS[q%w]+2||DT[q]>near*2)continue;if(cd(p,q)<4.5&&tx[q]<7){lab[q]=1;add.push(q);}}}
  /* 邊上那一格（紋理大所以沒長進來）先補進來，等一下用照片貼齊真正的邊 */
  {const e=lab.slice();for(let i=0;i<N;i++){if(!lab[i])continue;const x=i%w;if(x>0)e[i-1]=1;if(x<w-1)e[i+1]=1;if(i>=w)e[i-w]=1;if(i+w<N)e[i+w]=1;}lab.set(e);}
  const m=mk(w,h),mc=m.getContext('2d'),mi=mc.createImageData(w,h);for(let i=0;i<N;i++)mi.data[i*4+3]=lab[i]?255:0;mc.putImageData(mi,0,0);
  const out=mk(W,H),oc=out.getContext('2d');oc.imageSmoothingQuality='high';oc.filter=`blur(${Math.max(0.6,0.45/k)}px)`;oc.drawImage(m,0,0,W,H);oc.filter='none';
  const od=oc.getImageData(0,0,W,H);for(let i=3;i<od.data.length;i+=4){const v=(od.data[i]-96)*255/64;od.data[i]=v<0?0:v>255?255:v;}oc.putImageData(od,0,0);
  try{refine(full,out,k);}catch(e){}
  /* 稍微往外擴一點：天空遮罩邊緣如果留一圈沒選到，壓暗天空時建築、樹邊會有一圈亮邊 */
  {const r=Math.max(1,Math.max(W,H)/700),t=mk(W,H),tc=t.getContext('2d');tc.filter=`blur(${r}px)`;tc.drawImage(out,0,0);const d=tc.getImageData(0,0,W,H);for(let i=3;i<d.data.length;i+=4)d.data[i]=Math.min(255,d.data[i]*2);oc.clearRect(0,0,W,H);oc.putImageData(d,0,0);}
  return{cv:out,share:cnt/N};}
/* 最大流（Boykov-Kolmogorov 做法，8 個鄰居的格子圖）：tr＝每點偏主體（正）或偏背景（負）的量，cap＝8 個方向的相連強度（大小 PW*PH，四周多留一圈 0）。
   回傳 Uint8Array，1＝主體。 */
function cut(PW,PH,tr,cap){const N=PW*PH,OFF=[1,-1,PW,-PW,PW+1,-PW-1,PW-1,-PW+1],TERM=8,NONE=-1,ORPH=9,INF=1e9;
  const par=new Int8Array(N).fill(NONE),tree=new Uint8Array(N),dist=new Int32Array(N),ts=new Int32Array(N),nx=new Int32Array(N).fill(-1),inQ=new Uint8Array(N);let qh=-1,qt=-1,time=0;
  const push=i=>{if(inQ[i])return;inQ[i]=1;nx[i]=-1;if(qt<0)qh=qt=i;else{nx[qt]=i;qt=i;}};
  let orph=[];
  for(let i=0;i<N;i++)if(tr[i]){tree[i]=tr[i]>0?1:2;par[i]=TERM;dist[i]=1;push(i);}
  let cur=-1;
  for(;;){let i=cur;if(i<0||par[i]===NONE){cur=-1;for(;;){if(qh<0){i=-1;break;}i=qh;qh=nx[i];if(qh<0)qt=-1;inQ[i]=0;if(par[i]!==NONE)break;}if(i<0)break;}
    let a=-1,b=-1,ad=-1;const S=tree[i]===1;
    for(let d=0;d<8;d++){const j=i+OFF[d];if(j<0||j>=N)continue;const r=S?cap[d][i]:cap[d^1][j];if(!(r>1e-7))continue;
      if(par[j]===NONE){tree[j]=tree[i];par[j]=d^1;ts[j]=ts[i];dist[j]=dist[i]+1;push(j);}
      else if(tree[j]!==tree[i]){if(S){a=i;b=j;ad=d;}else{a=j;b=i;ad=d^1;}break;}
      else if(ts[j]<=ts[i]&&dist[j]>dist[i]){par[j]=d^1;ts[j]=ts[i];dist[j]=dist[i]+1;}}
    time++;
    if(a<0){cur=-1;continue;}
    cur=i;
    /* 沿著路徑推水 */let f=cap[ad][a],p=a;while(par[p]!==TERM){const d=par[p],q=p+OFF[d];if(cap[d^1][q]<f)f=cap[d^1][q];p=q;}if(tr[p]<f)f=tr[p];
    p=b;while(par[p]!==TERM){const d=par[p];if(cap[d][p]<f)f=cap[d][p];p+=OFF[d];}if(-tr[p]<f)f=-tr[p];
    cap[ad][a]-=f;cap[ad^1][b]+=f;
    p=a;while(par[p]!==TERM){const d=par[p],q=p+OFF[d];cap[d][p]+=f;cap[d^1][q]-=f;if(!(cap[d^1][q]>1e-7)){cap[d^1][q]=0;par[p]=ORPH;orph.push(p);}p=q;}tr[p]-=f;if(!(tr[p]>1e-7)){tr[p]=0;par[p]=ORPH;orph.push(p);}
    p=b;while(par[p]!==TERM){const d=par[p],q=p+OFF[d];cap[d^1][q]+=f;cap[d][p]-=f;if(!(cap[d][p]>1e-7)){cap[d][p]=0;par[p]=ORPH;orph.push(p);}p=q;}tr[p]+=f;if(!(-tr[p]>1e-7)){tr[p]=0;par[p]=ORPH;orph.push(p);}
    /* 斷掉的點重新找上游 */
    for(let oi=0;oi<orph.length;oi++){const o=orph[oi],T=tree[o];let best=-1,bd=INF;
      for(let d=0;d<8;d++){const j=o+OFF[d];if(j<0||j>=N||tree[j]!==T||par[j]===NONE||par[j]===ORPH)continue;const r=T===1?cap[d^1][j]:cap[d][o];if(!(r>1e-7))continue;
        let q=j,n=0;for(;;){if(ts[q]===time){n+=dist[q];break;}const e=par[q];n++;if(e===TERM){ts[q]=time;dist[q]=1;break;}if(e===ORPH||e===NONE){n=INF;break;}q+=OFF[e];}
        if(n<INF){if(n<bd){bd=n;best=d;}q=j;while(ts[q]!==time){ts[q]=time;dist[q]=n--;q+=OFF[par[q]];}}}
      if(best>=0){par[o]=best;ts[o]=time;dist[o]=bd+1;}
      else{for(let d=0;d<8;d++){const j=o+OFF[d];if(j<0||j>=N||tree[j]!==T||par[j]===NONE)continue;const r=T===1?cap[d^1][j]:cap[d][o];if(r>1e-7)push(j);if(par[j]<8&&par[j]>=0&&j+OFF[par[j]]===o){par[j]=ORPH;orph.push(j);}}par[o]=NONE;tree[o]=0;}}
    orph.length=0;}
  const seg=new Uint8Array(N);for(let i=0;i<N;i++)seg[i]=tree[i]===1&&par[i]!==NONE?1:0;return seg;}

/* 物件選取（v577）：框裡有一個東西，框外一定是背景。用框外的顏色建背景的顏色模型、框內建主體的顏色模型（各 5 群高斯），
   再找「顏色分界最明顯、又把兩邊分開」的那一圈（最大流），反覆 4 次；做法是公開論文的圖割法，自己寫的，不是 AI 模型。
   full＝整張畫布，box＝{x,y,w,h}（像素）；回傳 {cv,share}。 */
function grab(full,box,o){o=o||{};const W=full.width,H=full.height,m=Math.max(6,Math.round(Math.max(box.w,box.h)*.12)),X0=Math.max(0,Math.floor(box.x-m)),Y0=Math.max(0,Math.floor(box.y-m)),X1=Math.min(W,Math.ceil(box.x+box.w+m)),Y1=Math.min(H,Math.ceil(box.y+box.h+m)),cw=X1-X0,ch=Y1-Y0;
  const k=Math.min(1,(o.res||340)/Math.max(cw,ch)),w=Math.max(8,Math.round(cw*k)),h=Math.max(8,Math.round(ch*k)),N=w*h;
  const crop=mk(cw,ch);crop.getContext('2d').drawImage(full,-X0,-Y0);const sm=mk(w,h),sc=sm.getContext('2d',{willReadFrequently:true});sc.imageSmoothingQuality='high';sc.drawImage(crop,0,0,w,h);const D=sc.getImageData(0,0,w,h).data;
  const bx0=(box.x-X0)*w/cw,by0=(box.y-Y0)*h/ch,bx1=(box.x+box.w-X0)*w/cw,by1=(box.y+box.h-Y0)*h/ch;
  /* 顏色開根號：暗部的差別才看得出來（黑瓶子放在暗背景） */const C=new Float32Array(N*3),G=v=>Math.sqrt(v/255)*255;for(let i=0;i<N;i++){C[i*3]=G(D[i*4]);C[i*3+1]=G(D[i*4+1]);C[i*3+2]=G(D[i*4+2]);}
  const lab=new Uint8Array(N),inB=new Uint8Array(N),pri=new Float32Array(N),cx=(bx0+bx1)/2,cy=(by0+by1)/2,rx=(bx1-bx0)/2,ry=(by1-by0)/2;
  const ini=o.ini||(Math.max(w,h)<120?9:.9);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=x+.5,Y=y+.5,i=y*w+x;if(X>bx0&&X<bx1&&Y>by0&&Y<by1){inB[i]=1;const u=Math.abs(X-cx)/rx,v=Math.abs(Y-cy)/ry,e=Math.max(u,v)*.5+Math.hypot(u,v)*.5;pri[i]=(o.pri==null?2.2:o.pri)*(0.62-e);if(e<ini)lab[i]=1;}}
  /* o.fg＝已經確定是主體的範圍（整張畫布大小，加選時用）：框裡這些點固定是主體，框外這些點不拿來當背景參考 */
  let known=null;if(o.fg){const t=mk(w,h),x=t.getContext('2d');x.drawImage(o.fg,X0,Y0,cw,ch,0,0,w,h);const d=x.getImageData(0,0,w,h).data;known=new Uint8Array(N);for(let i=0;i<N;i++)if(d[i*4+3]>200){known[i]=1;lab[i]=inB[i]?1:2;}}
  /* 高斯混合 */
  const K=5,fit=sel=>{const idx=[];for(let i=0;i<N;i++)if(lab[i]===sel)idx.push(i);if(idx.length<K*4)return null;const st=Math.max(1,Math.floor(idx.length/12000)),P=[];for(let i=0;i<idx.length;i+=st)P.push(idx[i]);
    let M=[];{const p=P[P.length>>1];M.push([C[p*3],C[p*3+1],C[p*3+2]]);const dd=new Float32Array(P.length).fill(1e12);while(M.length<K){const c=M[M.length-1];let s=0;for(let i=0;i<P.length;i++){const q=P[i]*3,d=(C[q]-c[0])**2+(C[q+1]-c[1])**2+(C[q+2]-c[2])**2;if(d<dd[i])dd[i]=d;s+=dd[i];}let t=s*((M.length*.37)%1),j=0;while(j<P.length-1&&(t-=dd[j])>0)j++;const q=P[j]*3;M.push([C[q],C[q+1],C[q+2]]);}}
    const as=new Uint8Array(P.length);for(let it=0;it<8;it++){const A=M.map(()=>[0,0,0,0]);for(let i=0;i<P.length;i++){const q=P[i]*3;let b=0,bd=1e12;for(let j=0;j<K;j++){const c=M[j],d=(C[q]-c[0])**2+(C[q+1]-c[1])**2+(C[q+2]-c[2])**2;if(d<bd){bd=d;b=j;}}as[i]=b;const a=A[b];a[0]+=C[q];a[1]+=C[q+1];a[2]+=C[q+2];a[3]++;}A.forEach((a,j)=>{if(a[3])M[j]=[a[0]/a[3],a[1]/a[3],a[2]/a[3]];});}
    const out=[];for(let j=0;j<K;j++){let n=0,a=0,b=0,c=0,d=0,e=0,f=0;const m=M[j];for(let i=0;i<P.length;i++)if(as[i]===j){const q=P[i]*3,x=C[q]-m[0],y=C[q+1]-m[1],z=C[q+2]-m[2];n++;a+=x*x;b+=x*y;c+=x*z;d+=y*y;e+=y*z;f+=z*z;}if(n<3)continue;const v=o.reg||4;a=a/n+v;b/=n;c/=n;d=d/n+v;e/=n;f=f/n+v;
      const A=d*f-e*e,B=c*e-b*f,E=b*e-c*d,det=a*A+b*B+c*E;out.push({m,w:Math.log(n/P.length)-.5*Math.log(det),i:[A/det,B/det,E/det,(a*f-c*c)/det,(b*c-a*e)/det,(a*d-b*b)/det]});}
    return out;};
  const nll=(g,i,Q)=>{Q=Q||C;const r=Q[i*3],s=Q[i*3+1],t=Q[i*3+2];let b=-1e9;for(const c of g){const x=r-c.m[0],y=s-c.m[1],z=t-c.m[2],q=c.i,v=c.w-.5*(x*x*q[0]+y*y*q[3]+z*z*q[5]+2*(x*y*q[1]+x*z*q[2]+y*z*q[4]));if(v>b)b=v;}return-b;};
  /* 相連強度 */const PW=w+2,PH=h+2,D8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[-1,1],[1,-1]],df=(i,j)=>(C[i*3]-C[j*3])**2+(C[i*3+1]-C[j*3+1])**2+(C[i*3+2]-C[j*3+2])**2;
  let s=0,n=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!inB[i])continue;if(x+1<w){s+=df(i,i+1);n++;}if(y+1<h){s+=df(i,i+w);n++;}}const beta=1/(2*Math.max(1,s/Math.max(1,n))),GM=o.gamma||28;
  const base=D8.map(([dx,dy],q)=>{const a=new Float32Array(PW*PH),l=dx&&dy?.7071:1;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;a[(y+1)*PW+x+1]=GM*l*(Math.exp(-beta*df(y*w+x,Y*w+X))+.02);}return a;});
  let seg=null,GF=null,GB=null;const T=o.it||4;for(let it=0;it<T;it++){const gF=fit(1),gB=fit(0);if(!gF||!gB)break;GF=gF;GB=gB;const tr=new Float32Array(PW*PH);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,p=(y+1)*PW+x+1;if(!inB[i]){tr[p]=lab[i]===2?0:-1e6;continue;}if(known&&known[i]){tr[p]=1e6;continue;}let u=nll(gB,i)-nll(gF,i);u=u>12?12:u<-12?-12:u;tr[p]=u+pri[i];}
    seg=cut(PW,PH,tr,base.map(a=>a.slice()));let ch2=0,nf=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,v=seg[(y+1)*PW+x+1];if(lab[i]===2)continue;if(v!==lab[i])ch2++;lab[i]=v;nf+=v;}if(nf<20)throw new Error('框裡找不到明顯的東西，框再貼近一點');if(ch2<N*.001)break;}
  if(known)for(let i=0;i<N;i++)if(lab[i]===2)lab[i]=0;
  /* 留大塊、補小洞 */
  {const id=new Int32Array(N).fill(-1),sz=[],v=[],tch=[],st=[];for(let i=0;i<N;i++){if(id[i]>=0)continue;const c=sz.length,L=lab[i];let q=0,t=false;id[i]=c;st.push(i);while(st.length){const p=st.pop();q++;const x=p%w,y=(p-x)/w;if(!inB[p])t=true;for(const r of[x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(r>=0&&id[r]<0&&lab[r]===L){id[r]=c;st.push(r);}}sz.push(q);v.push(L);tch.push(t);}
   let big=0,nf=0;sz.forEach((q,c)=>{if(v[c]){nf+=q;if(q>big)big=q;}});for(let i=0;i<N;i++){const c=id[i];if(v[c]&&sz[c]<big*.06)lab[i]=0;else if(!v[c]&&!tch[c]&&sz[c]<nf*.012)lab[i]=1;}}
  /* 這一圈切得好不好：分界線上的顏色落差（0-1）、主體碰到框邊的比例、主體佔整張的比例、中心位置（自動選主體時拿來比哪一個框好） */
  let ce=0,cn=0,tb=0,ar=0,mx=0,my=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(lab[i]){ar++;mx+=x;my+=y;}if(x+1<w&&lab[i]!==lab[i+1]){cn++;ce+=1-Math.exp(-beta*df(i,i+1));}if(y+1<h&&lab[i]!==lab[i+w]){cn++;ce+=1-Math.exp(-beta*df(i,i+w));}if(lab[i]&&((x+1<w&&!inB[i+1]&&inB[i])||(x&&!inB[i-1]&&inB[i])||(y&&!inB[i-w])||(y+1<h&&!inB[i+w])))tb++;}
  const q={edge:cn?ce/cn:0,touch:tb/Math.max(1,cn),area:ar/k/k/W/H,per:cn/Math.sqrt(Math.max(1,ar)),cx:(X0+mx/Math.max(1,ar)/k)/W,cy:(Y0+my/Math.max(1,ar)/k)/H};if(o.quick)return{q,lab,w,h,X0,Y0,k};
  const mm=mk(w,h),mc=mm.getContext('2d'),mi=mc.createImageData(w,h);let nf=0;for(let i=0;i<N;i++){mi.data[i*4+3]=lab[i]?255:0;nf+=lab[i];}mc.putImageData(mi,0,0);
  /* 第二次：放大到長邊 1000 左右，只在剛才那圈附近重切一次，邊緣才不會一階一階 */
  const kk=Math.min(1,(o.res2||1000)/Math.max(cw,ch));let M2=mm,K2=k;
  if(kk>k*1.4&&GF){const w2=Math.round(cw*kk),h2=Math.round(ch*kk),c2=mk(w2,h2),x2=c2.getContext('2d',{willReadFrequently:true});x2.imageSmoothingQuality='high';x2.drawImage(crop,0,0,w2,h2);const e=x2.getImageData(0,0,w2,h2).data,Q=new Float32Array(w2*h2*3);for(let i=0;i<w2*h2;i++){Q[i*3]=G(e[i*4]);Q[i*3+1]=G(e[i*4+1]);Q[i*3+2]=G(e[i*4+2]);}
    /* 附近＝低解析的點四周 2 格內有不同的 */const R2=2,bd=new Uint8Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=lab[y*w+x];let q=0;for(let a=-R2;a<=R2&&!q;a++)for(let b=-R2;b<=R2;b++){const X=x+b,Y=y+a;if(X>=0&&Y>=0&&X<w&&Y<h&&lab[Y*w+X]!==v){q=1;break;}}bd[y*w+x]=q;}
    const P2=w2+2,tr=new Float32Array(P2*(h2+2)),low=new Uint8Array(w2*h2),cap=D8.map(()=>new Float32Array(P2*(h2+2))),d2=(i,j)=>(Q[i*3]-Q[j*3])**2+(Q[i*3+1]-Q[j*3+1])**2+(Q[i*3+2]-Q[j*3+2])**2;let s2=0,n2=0;
    for(let y=0;y<h2;y++){const Y=Math.min(h-1,(y+.5)*h/h2|0);for(let x=0;x<w2;x++){const l=Y*w+Math.min(w-1,(x+.5)*w/w2|0),i=y*w2+x;low[i]=bd[l]?2:lab[l];if(low[i]===2&&x+1<w2&&y+1<h2){s2+=d2(i,i+1)+d2(i,i+w2);n2+=2;}}}
    const b2=1/(2*Math.max(1,s2/Math.max(1,n2))),fl=k/kk;for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const i=y*w2+x,p=(y+1)*P2+x+1;if(low[i]!==2)continue;let u=nll(GB,i,Q)-nll(GF,i,Q);u=u>8?8:u<-8?-8:u;tr[p]=u*fl;
      for(let q=0;q<8;q++){const X=x+D8[q][0],Y=y+D8[q][1];if(X<0||Y<0||X>=w2||Y>=h2)continue;const j=Y*w2+X,c=GM*(q>3?.7071:1)*(Math.exp(-b2*d2(i,j))+.02);if(low[j]===2)cap[q][p]=c;else tr[p]+=low[j]?c:-c;}}
    const g2=cut(P2,h2+2,tr,cap),m2=mk(w2,h2),mx2=m2.getContext('2d'),I2=mx2.createImageData(w2,h2);for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const i=y*w2+x;I2.data[i*4+3]=(low[i]===2?g2[(y+1)*P2+x+1]:low[i])?255:0;}mx2.putImageData(I2,0,0);M2=m2;K2=kk;}
  const oc0=mk(cw,ch),oc=oc0.getContext('2d');oc.imageSmoothingQuality='high';oc.filter=`blur(${Math.max(.6,.5/K2)}px)`;oc.drawImage(M2,0,0,cw,ch);oc.filter='none';const od=oc.getImageData(0,0,cw,ch);for(let i=3;i<od.data.length;i+=4){const v=(od.data[i]-96)*255/64;od.data[i]=v<0?0:v>255?255:v;}oc.putImageData(od,0,0);
  try{refine(crop,oc0,K2);}catch(e){}
  const out=mk(W,H);out.getContext('2d').drawImage(oc0,X0,Y0);return{cv:out,share:nf/N};}
/* 自動選主體（v577）：拿顯著度框出來的範圍加上幾個常見構圖的框（置中、偏下、從下緣進畫面的人），每個框各切一次小圖，
   挑「邊界清楚、別的框也切出差不多結果、形狀不碎、在畫面中間」的那個，再用它的外框切一次完整的。每一步都切不出來時退回舊的 mask()。 */
function auto(full,o){o=o||{};const W=full.width,H=full.height;{const t=mk(Math.min(W,200),Math.min(H,200)),c=t.getContext('2d');c.drawImage(full,0,0,t.width,t.height);const d=c.getImageData(0,0,t.width,t.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]<20)n++;if(n>t.width*t.height*.05)return mask(full);}
  const k=Math.min(1,360/Math.max(W,H)),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k)),sm=mk(w,h),sc=sm.getContext('2d',{willReadFrequently:true});sc.imageSmoothingQuality='high';sc.drawImage(full,0,0,w,h);
  let old=null;const bx=[];try{old=mask(sm);const d=old.cv.getContext('2d').getImageData(0,0,w,h).data,X=[],Y=[];for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2)if(d[(y*w+x)*4+3]>127){X.push(x);Y.push(y);}X.sort((a,b)=>a-b);Y.sort((a,b)=>a-b);const n=X.length,l=Math.floor(n*.02);if(n>20)for(const g of[.05,.13]){const m=Math.max(X[n-1-l]-X[l],Y[n-1-l]-Y[l])*g;bx.push([X[l]-m,Y[l]-m,X[n-1-l]+m,Y[n-1-l]+m]);}}catch(e){}
  for(const[a,b,oy]of[[.94,.94,.5],[.9,.7,.5],[.9,.7,.62],[.6,.8,.5],[.4,.85,.5]])bx.push([w*(.5-a/2),h*Math.max(.01,oy-b/2),w*(.5+a/2),h*Math.min(.99,oy+b/2)]);for(const a of[.55,.75,.92])bx.push([w*(.5-a/2),h*.08,w*(.5+a/2),h]);
  const pt=o.pt&&{x:o.pt.x/W,y:o.pt.y/H};if(pt)for(const a of[.16,.3,.45,.65]){const u=a*Math.max(w,h)/2;bx.push([pt.x*w-u,pt.y*h-u,pt.x*w+u,pt.y*h+u]);}
  const L=[];for(let[x0,y0,x1,y1]of bx){x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(w,x1);y1=Math.min(h,y1);try{const r=grab(sm,{x:x0,y:y0,w:x1-x0,h:y1-y0},{res:180,quick:true});const M=new Uint8Array(90*90);let X0=1e9,Y0=1e9,X1=-1,Y1=-1;for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++)if(r.lab[y*r.w+x]){if(x<X0)X0=x;if(x>X1)X1=x;if(y<Y0)Y0=y;if(y>Y1)Y1=y;}
      for(let y=0;y<90;y++)for(let x=0;x<90;x++){const a=Math.floor(((x+.5)*w/90-r.X0)*r.k),b=Math.floor(((y+.5)*h/90-r.Y0)*r.k);if(a>=0&&b>=0&&a<r.w&&b<r.h)M[y*90+x]=r.lab[b*r.w+a];}
      L.push({q:r.q,M,b:[r.X0+X0/r.k,r.Y0+Y0/r.k,r.X0+(X1+1)/r.k,r.Y0+(Y1+1)/r.k]});}catch(e){}}
  if(pt){const i=Math.min(89,Math.floor(pt.y*90))*90+Math.min(89,Math.floor(pt.x*90)),q=L.filter(c=>c.M[i]);if(!q.length)throw new Error('這裡沒有明顯的東西，拖一個框圍住它試試');L.length=0;L.push(...q);}
  if(!L.length)return mask(full);const S=o.w||[2,.5,2,.1,1,1.5];
  for(const c of L){let s=0;for(const d of L)if(d!==c){let I=0,U=0;for(let i=0;i<8100;i++){I+=c.M[i]&d.M[i];U+=c.M[i]|d.M[i];}s+=U?I/U:0;}c.agree=s/Math.max(1,L.length-1);const q=c.q,ar=q.area;c.s=S[0]*q.edge+S[1]*c.agree-S[2]*q.touch-S[3]*q.per-S[4]*(ar<.06?(.06-ar)/.06:ar>.5?(ar-.5)*3:0)-S[5]*(pt?Math.hypot(q.cx-pt.x,q.cy-pt.y):Math.hypot(q.cx-.5,(q.cy-.55)*.7));}
  L.sort((a,b)=>b.s-a.s);if(o.list)return L;const B=L[0].b.map(v=>v/k),m=Math.max(B[2]-B[0],B[3]-B[1])*(o.mg||.12),x0=Math.max(0,B[0]-m),y0=Math.max(0,B[1]-m),x1=Math.min(W,B[2]+m),y1=Math.min(H,B[3]+m);
  const r=grab(full,{x:x0,y:y0,w:x1-x0,h:y1-y0});r.how='color';r.box={x:x0,y:y0,w:x1-x0,h:y1-y0};return r;}
window.rabySubject={mask:auto,maskSal:mask,refine,saliency,sky,grab,auto};
})();
