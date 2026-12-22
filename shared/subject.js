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
window.rabySubject={mask,refine,saliency,sky};
})();
