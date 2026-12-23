/* HEVC 靜態畫面解碼（v440，自己寫的）：iPhone、Sony 相機的 HEIC／HIF 照片用。瀏覽器自己解不開（沒有硬體解碼、沒裝延伸模組）時就用它，哪一台電腦都打得開。
   只做「整張都是獨立畫面」（I 畫面）需要的部分：CABAC、畫面內預測、反轉換、去方塊（deblock）、SAO。4:2:0／4:2:2／4:4:4／單色，8～12 位元。
   RabyHEVC.decode(hvcC 內容, 資料（前面有長度的 NAL）) → {w,h,cw,ch,cf 色度格式,bd,bdc,Y,U,V,full,mx}；toRGBA(圖,{full,mx}) → Uint8ClampedArray。
   這個檔也直接當 Worker 用（heic.js 開好幾個，一格一格分給它們同時解）。跟 ffmpeg 逐點比過，一模一樣。 */
(function(G){'use strict';
const LPS=new Uint8Array([128,176,208,240,128,167,197,227,128,158,187,216,123,150,178,205,116,142,169,195,111,135,160,185,105,128,152,175,100,122,144,166,95,116,137,158,90,110,130,150,85,104,123,142,81,99,117,135,77,94,111,128,73,89,105,122,69,85,100,116,66,80,95,110,62,76,90,104,59,72,86,99,56,69,81,94,53,65,77,89,51,62,73,85,48,59,69,80,46,56,66,76,43,53,63,72,41,50,59,69,39,48,56,65,37,45,54,62,35,43,51,59,33,41,48,56,32,39,46,53,30,37,43,50,29,35,41,48,27,33,39,45,26,31,37,43,24,30,35,41,23,28,33,39,22,27,32,37,21,26,30,35,20,24,29,33,19,23,27,31,18,22,26,30,17,21,25,28,16,20,23,27,15,19,22,25,14,18,21,24,14,17,20,23,13,16,19,22,12,15,18,21,12,14,17,20,11,14,16,19,11,13,15,18,10,12,15,17,10,12,14,16,9,11,13,15,9,11,12,14,8,10,12,14,8,9,11,13,7,9,11,12,7,9,10,12,7,8,10,11,6,8,9,11,6,7,9,10,6,7,8,9,2,2,2,2]);
const NL=new Uint8Array([0,0,1,2,2,4,4,5,6,7,8,9,9,11,11,12,13,13,15,15,16,16,18,18,19,19,21,21,22,22,23,24,24,25,26,26,27,27,28,29,29,30,30,30,31,32,32,33,33,33,34,34,35,35,35,36,36,36,37,37,37,38,38,63]);
/* 機率模型的起始值（I 畫面），位置：SAO 0,1｜split 2｜bypass 5｜qpdelta 6｜part 8｜prev_intra 9｜chroma 10｜split_tf 11｜cbf_luma 14｜cbf_c 16｜tskip 21｜lastx 23｜lasty 41｜csbf 59｜sig 63｜g1 105｜g2 129 */
const LASTP=[110,110,124,125,140,153,125,127,140,109,111,143,127,111,79,108,123,63];
const INIT=new Uint8Array([153,200,139,141,157,154,154,154,184,184,63,153,138,138,111,141,94,138,182,154,154,139,139,...LASTP,...LASTP,91,171,134,141,
 111,111,125,110,110,94,124,108,124,107,125,141,179,153,125,107,125,141,179,153,125,107,125,141,179,153,125,140,139,182,182,152,136,152,136,153,136,139,111,136,139,111,
 140,92,137,138,140,152,138,139,153,74,149,92,139,107,122,152,140,179,166,182,140,227,122,197,138,153,136,167,152,152]);
const NC=INIT.length;
const COS=[64,90,90,90,89,88,87,85,83,82,80,78,75,73,70,67,64,61,57,54,50,46,43,38,36,31,25,22,18,13,9,4,0];
const DCT=new Int32Array(1024);for(let u=0;u<32;u++)for(let x=0;x<32;x++){let a=u*(2*x+1)%128,s=1;if(a>64)a=128-a;if(a>32){a=64-a;s=-1;}DCT[u*32+x]=u?s*COS[a]:64;}
const ANG=[0,0,32,26,21,17,13,9,5,2,0,-2,-5,-9,-13,-17,-21,-26,-32,-26,-21,-17,-13,-9,-5,-2,0,2,5,9,13,17,21,26,32],INV=[-4096,-1638,-910,-630,-482,-390,-315,-256,-315,-390,-482,-630,-910,-1638,-4096];
const M422=[0,1,2,2,2,2,3,5,7,8,10,12,13,15,17,18,19,20,21,22,23,23,24,24,25,25,26,27,27,28,28,29,29,30,31];
const QC=[29,30,31,32,33,33,34,34,35,35,36,36,37,37],LS=[40,45,51,57,64,72],CMAP=[0,1,4,5,2,3,4,5,6,6,8,8,7,7,8,8];
const BETA=new Uint8Array(52),TC=new Uint8Array([0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,5,5,6,6,7,8,9,10,11,13,14,16,18,20,22,24]);for(let i=16;i<52;i++)BETA[i]=i<29?i-10:i*2-38;
const DEFI=[16,16,16,16,16,16,16,16,16,16,17,16,17,16,17,18,17,18,18,17,18,21,19,20,21,20,19,21,24,22,22,24,24,22,22,24,25,25,27,30,27,25,25,29,31,35,35,31,29,36,41,44,41,36,47,54,54,47,65,70,65,88,88,115],
 DEFP=[16,16,16,16,16,16,16,16,16,16,17,17,17,17,17,18,18,18,18,18,18,20,20,20,20,20,20,20,24,24,24,24,24,24,24,24,25,25,25,25,25,25,25,28,28,28,28,28,28,33,33,33,33,33,41,41,41,41,54,54,54,71,71,91];
/* 掃描順序：SC[方式][log2 大小] = [x…, y…] */
const SC=[[],[],[]];for(let l=0;l<4;l++){const n=1<<l,N=n*n,d=[new Uint8Array(N),new Uint8Array(N)],h=[new Uint8Array(N),new Uint8Array(N)],v=[new Uint8Array(N),new Uint8Array(N)];let i=0;for(let s=0;s<2*n-1;s++)for(let y=Math.min(s,n-1);y>=0&&s-y<n;y--){d[0][i]=s-y;d[1][i++]=y;}for(i=0;i<N;i++){h[0][i]=i%n;h[1][i]=i/n|0;v[0][i]=i/n|0;v[1][i]=i%n;}SC[0][l]=d;SC[1][l]=h;SC[2][l]=v;}
class Bits{constructor(u){this.u=u;this.p=0;}
  b(){const v=this.u[this.p>>3]>>(7-(this.p&7))&1;this.p++;return v;}
  n(k){let v=0;while(k--)v=v*2+this.b();return v;}
  ue(){let z=0;while(!this.b()){if(++z>32||this.p>this.u.length*8)throw Error('HEVC 資料壞了');}return 2**z-1+this.n(z);}
  se(){const v=this.ue();return v&1?(v+1)/2:-v/2;}}
function rbsp(u){let k=0;for(let i=2;i<u.length;i++)if(u[i]===3&&!u[i-1]&&!u[i-2]){k++;i+=2;}if(!k)return u;const o=new Uint8Array(u.length-k);let z=0,j=0;for(let i=0;i<u.length;i++){const c=u[i];if(z>=2&&c===3){z=0;continue;}o[j++]=c;z=c?0:z+1;}return o.subarray(0,j);}
function ptl(b,sub){b.p+=88;b.p+=8;const a=[];for(let i=0;i<sub;i++)a.push([b.b(),b.b()]);if(sub)b.p+=2*(8-sub);for(const[x,y]of a){if(x)b.p+=88;if(y)b.p+=8;}}
function scaling(b,cf){const L=defScaling(null);for(let s=0;s<4;s++)for(let m=0;m<6;m+=s===3?3:1){const n=Math.min(64,1<<4+(s<<1));if(!b.b()){const d=b.ue()*(s===3?3:1);if(d){L[s][m]=L[s][m-d].slice();}else{L[s][m]=s?(m<3?DEFI:DEFP).slice():Array(16).fill(16);L[s][m].dc=16;}if(d)L[s][m].dc=L[s][m-d].dc;}
    else{let c=8;const l=Array(n);let dc=16;if(s>1){c=b.se()+8;dc=c;}for(let i=0;i<n;i++){c=(c+b.se()+256)%256;l[i]=c;}l.dc=dc;L[s][m]=l;}}
  if(cf===3)for(const m of[1,2,4,5])L[3][m]=L[2][m];return L;}
function defScaling(){const L=[];for(let s=0;s<4;s++){L[s]=[];for(let m=0;m<6;m++){L[s][m]=s?(m<3?DEFI:DEFP).slice():Array(16).fill(16);L[s][m].dc=16;}}return L;}
function factors(L){return L.map((Q,s)=>Q.map(l=>{const n=4<<s,f=new Uint8Array(n*n),k=s?3:2,sh=s?s-1:0,[X,Y]=SC[0][k];const t=new Uint8Array(1<<2*k);for(let i=0;i<t.length;i++)t[Y[i]<<k|X[i]]=l[i];for(let y=0;y<n;y++)for(let x=0;x<n;x++)f[y*n+x]=t[(y>>sh)<<k|x>>sh];if(s>1)f[0]=l.dc;return f;}));}
function parseSPS(u){const b=new Bits(u);b.p=16;const s={};b.n(4);const sub=b.n(3);b.b();ptl(b,sub);s.id=b.ue();s.cf=b.ue();if(s.cf===3&&b.b())throw Error('分開的色彩平面');s.w=b.ue();s.h=b.ue();s.win=[0,0,0,0];if(b.b())s.win=[b.ue(),b.ue(),b.ue(),b.ue()];s.bd=b.ue()+8;s.bdc=b.ue()+8;s.poc=b.ue()+4;const all=b.b();for(let i=all?0:sub;i<=sub;i++){b.ue();b.ue();b.ue();}
  s.minCb=b.ue()+3;s.ctb=s.minCb+b.ue();s.minTb=b.ue()+2;s.maxTb=s.minTb+b.ue();b.ue();s.depth=b.ue();s.sl=b.b();if(s.sl)s.list=b.b()?scaling(b,s.cf):defScaling();b.b();s.sao=b.b();s.pcm=b.b();if(s.pcm){s.pbd=b.n(4)+1;s.pbdc=b.n(4)+1;s.pmin=b.ue()+3;s.pmax=s.pmin+b.ue();s.plf=b.b();}
  const nst=b.ue(),nd=[];for(let i=0;i<nst;i++){let inter=0;if(i)inter=b.b();if(inter){b.b();b.ue();let c=0;for(let j=0;j<=nd[i-1];j++){const uc=b.b();let ud=1;if(!uc)ud=b.b();if(uc||ud)c++;}nd[i]=c;}else{const n=b.ue(),p=b.ue();for(let j=0;j<n+p;j++){b.ue();b.b();}nd[i]=n+p;}}
  s.nst=nst;s.lt=0;if(b.b()){const n=b.ue();s.lt=n?2:1;for(let i=0;i<n;i++){b.n(s.poc);b.b();}}s.tm=b.b();s.strong=b.b();s.full=null;s.mx=null;
  if(b.b()){if(b.b()&&b.n(8)===255)b.n(32);if(b.b())b.b();if(b.b()){b.n(3);s.full=b.b();if(b.b()){s.pri=b.n(8);b.n(8);s.mx=b.n(8);}}}/* 後面的 VUI 和延伸用不到 */
  s.W=Math.ceil(s.w/(1<<s.ctb));s.H=Math.ceil(s.h/(1<<s.ctb));return s;}
function parsePPS(u,SPS){const b=new Bits(u);b.p=16;const p={};p.id=b.ue();p.sps=b.ue();const s=SPS.get(p.sps);if(!s)throw Error('沒有 SPS');p.dep=b.b();p.outf=b.b();p.extra=b.n(3);p.hide=b.b();b.b();b.ue();b.ue();p.qp=26+b.se();b.b();p.tskip=b.b();p.dqp=b.b();p.dqd=p.dqp?b.ue():0;p.cb=b.se();p.cr=b.se();p.sco=b.b();b.b();b.b();p.byp=b.b();p.tiles=b.b();p.wpp=b.b();let cw=[s.W],rh=[s.H];p.lft=1;
  if(p.tiles){const c=b.ue()+1,r=b.ue()+1;if(b.b()){cw=[];rh=[];for(let i=0;i<c;i++)cw.push(((i+1)*s.W/c|0)-(i*s.W/c|0));for(let i=0;i<r;i++)rh.push(((i+1)*s.H/r|0)-(i*s.H/r|0));}else{cw=[];rh=[];let t=s.W;for(let i=1;i<c;i++){const v=b.ue()+1;cw.push(v);t-=v;}cw.push(t);t=s.H;for(let i=1;i<r;i++){const v=b.ue()+1;rh.push(v);t-=v;}rh.push(t);}p.lft=b.b();}
  p.lfs=b.b();p.dbo=0;p.dbd=0;p.beta=p.tc=0;if(b.b()){p.dbo=b.b();p.dbd=b.b();if(!p.dbd){p.beta=b.se()*2;p.tc=b.se()*2;}}p.sl=b.b();if(p.sl)p.list=scaling(b,s.cf);b.b();b.ue();p.sext=b.b();if(b.b()){const r=b.b();b.n(7);if(r){if(p.tskip&&b.ue())throw Error('大的跳過轉換');if(b.b())throw Error('跨色彩預測');if(b.b())throw Error('色度 QP 表');if(b.ue()||b.ue())throw Error('SAO 位移');}}
  const n=s.W*s.H;p.r2t=new Int32Array(n);p.t2r=new Int32Array(n);p.tid=new Int32Array(n);p.first=new Uint8Array(n);let a=0,t=0,y0=0;for(const h of rh){let x0=0;for(const w of cw){p.first[a]=1;for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++){const r=y*s.W+x;p.r2t[r]=a;p.t2r[a++]=r;p.tid[r]=t;}t++;x0+=w;}y0+=h;}p.colX=new Uint8Array(s.W);{let x=0;for(const w of cw){p.colX[x]=1;x+=w;}}
  const L=p.sl?p.list:s.sl?s.list:null;p.F=L?factors(L):null;return p;}

function Dec(){const SPS=new Map(),PPS=new Map();let s,p,sh,pic=null;
  /* --- CABAC --- */
  let D=null,dp=0,de=0,rg=510,of=0,nb=0;const cx=new Uint8Array(NC),wp=new Uint8Array(NC),dc=new Uint8Array(NC);
  const refill=()=>{of=of<<16|(dp<de?D[dp]:0)<<8|(dp+1<de?D[dp+1]:0);dp+=2;nb+=16;};
  function cabInit(pos){dp=pos;of=(D[dp]||0)<<16|(D[dp+1]||0)<<8|(D[dp+2]||0);dp+=3;nb=15;rg=510;}
  function ctxInit(){const q=Math.max(0,Math.min(51,sh.qp));for(let i=0;i<NC;i++){const v=INIT[i],m=(v>>4)*5-45,n=((v&15)<<3)-16,t=Math.max(1,Math.min(126,(m*q>>4)+n));cx[i]=t<=63?(63-t)<<1:(t-64)<<1|1;}}
  function bin(i){const c=cx[i],st=c>>1;const l=LPS[st<<2|rg>>6&3];rg-=l;const sc=rg<<nb;let v=c&1;if(of<sc){if(st<62)cx[i]=c+2;if(rg<256){rg<<=1;if(--nb<0)refill();}}else{of-=sc;const k=Math.clz32(l)-23;rg=l<<k;nb-=k;if(nb<0)refill();v^=1;if(!st)cx[i]=c^1;else cx[i]=NL[st]<<1|c&1;}return v;}
  function byp(){if(--nb<0)refill();const sc=rg<<nb;if(of>=sc){of-=sc;return 1;}return 0;}
  function bypN(n){let v=0;while(n--)v=v<<1|byp();return v;}
  function term(){rg-=2;const sc=rg<<nb;if(of>=sc)return 1;if(rg<256){rg<<=1;if(--nb<0)refill();}return 0;}
  const endPos=()=>Math.ceil((dp*8-nb)/8);/* 結束後下一段資料從哪個位元組開始 */
  /* --- 這張圖 --- */
  let W,H,P=[],SW=[],bdA=[],sx=0,sy=0,U4,done,ctDep,ipm,qpT,nof,edV,edH,sl4,ctbS,saoP,curS,curT,sAddr;
  let qgx=0,qgy=0,qPred=0,qLast=0,dqC=0,dqV=0,qpY=0,qp=[0,0,0],bypass=0,xCtb=0,yCtb=0;
  function newPic(){W=s.w;H=s.h;const cf=s.cf;sx=cf===1||cf===2?1:0;sy=cf===1?1:0;const cw=cf?W>>sx:0,ch=cf?H>>sy:0;P=[new Uint16Array(W*H),new Uint16Array(cw*ch),new Uint16Array(cw*ch)];SW=[W,cw,cw];bdA=[s.bd,s.bdc,s.bdc];U4=(W+3>>2)+1;const h4=(H+3>>2)+1;done=new Uint8Array(U4*h4);ctDep=new Uint8Array(U4*h4);ipm=new Uint8Array(U4*h4).fill(1);qpT=new Int8Array(U4*h4);nof=new Uint8Array(U4*h4);edV=new Uint8Array(U4*h4);edH=new Uint8Array(U4*h4);ctbS=new Int32Array(s.W*s.H).fill(-1);sl4=[];saoP=Array(s.W*s.H);pic={n:0};}
  const avail=(x,y)=>{if(x<0||y<0||x>=W||y>=H||!done[(y>>2)*U4+(x>>2)])return false;const c=(y>>s.ctb)*s.W+(x>>s.ctb);return ctbS[c]===sAddr&&p.tid[c]===curT;};
  /* --- 畫面內預測 --- */
  const RL=new Int32Array(129),RT=new Int32Array(129),FL=new Int32Array(129),FT=new Int32Array(129),REF=new Int32Array(200);/* RL[0]=RT[0]=左上角 */
  function predict(c,x0,y0,l2,mode){const n=1<<l2,B=P[c],st=SW[c],hx=c?sx:0,hy=c?sy:0,ux=Math.max(1,4>>hx),uy=Math.max(1,4>>hy);let L=RL,T=RT,any=0,o0=y0*st+x0;const mid=1<<bdA[c]-1;
    /* 從左下往上、再往右收集鄰居；沒有的用前一個補 */
    let firstV=-1,last=0,miss=0;
    for(let y=2*n-uy;y>=0;y-=uy){if(avail((x0-1)<<hx,(y0+y)<<hy)){let q=o0+(y+uy-1)*st-1;if(!any){any=1;firstV=B[q];if(miss)for(let i=y+uy;i<2*n;i++)L[i+1]=firstV;}for(let i=uy-1;i>=0;i--,q-=st)L[y+i+1]=B[q];last=B[o0+y*st-1];}else if(any)for(let i=0;i<uy;i++)L[y+i+1]=last;else miss=1;}
    if(avail((x0-1)<<hx,(y0-1)<<hy)){const v=B[o0-st-1];if(!any){any=1;for(let i=1;i<=2*n;i++)L[i]=v;}L[0]=T[0]=last=v;}else if(any)L[0]=T[0]=last;else miss=1;
    for(let x=0;x<2*n;x+=ux){if(avail((x0+x)<<hx,(y0-1)<<hy)){const q=o0-st+x;if(!any){any=1;const v=B[q];for(let i=0;i<=2*n;i++)L[i]=v;T[0]=v;for(let i=1;i<=x;i++)T[i]=v;}for(let i=0;i<ux;i++)T[x+i+1]=B[q+i];last=B[q+ux-1];}else if(any)for(let i=0;i<ux;i++)T[x+i+1]=last;}
    if(!any)for(let i=0;i<=2*n;i++)L[i]=T[i]=mid;
    if((!c||s.cf===3)&&mode!==1&&n!==4){const d=Math.min(Math.abs(mode-26),Math.abs(mode-10));if(d>(n===8?7:n===16?1:0)){const N=2*n,z=L[0];
        if(s.strong&&!c&&n===32&&Math.abs(z+T[64]-2*T[32])<1<<s.bd-5&&Math.abs(z+L[64]-2*L[32])<1<<s.bd-5){FL[0]=FT[0]=z;for(let i=1;i<64;i++){FL[i]=(64-i)*z+i*L[64]+32>>6;FT[i]=(64-i)*z+i*T[64]+32>>6;}FL[64]=L[64];FT[64]=T[64];}
        else{FL[0]=FT[0]=L[1]+2*z+T[1]+2>>2;for(let i=1;i<N;i++){FL[i]=L[i-1]+2*L[i]+L[i+1]+2>>2;FT[i]=T[i-1]+2*T[i]+T[i+1]+2>>2;}FL[N]=L[N];FT[N]=T[N];}L=FL;T=FT;}}
    const mx=(1<<bdA[c])-1;
    if(mode===0){const a=T[n+1],b=L[n+1];for(let y=0;y<n;y++){let q=o0+y*st;const l=L[y+1];for(let x=0;x<n;x++)B[q++]=(n-1-x)*l+(x+1)*a+(n-1-y)*T[x+1]+(y+1)*b+n>>l2+1;}}
    else if(mode===1){let v=n;for(let i=1;i<=n;i++)v+=L[i]+T[i];v>>=l2+1;for(let y=0;y<n;y++)B.fill(v,o0+y*st,o0+y*st+n);if(!c&&n<32){B[o0]=L[1]+2*v+T[1]+2>>2;for(let x=1;x<n;x++)B[o0+x]=T[x+1]+3*v+2>>2;for(let y=1;y<n;y++)B[o0+y*st]=L[y+1]+3*v+2>>2;}}
    else{const an=ANG[mode],ver=mode>=18,A=ver?T:L,O=ver?L:T,R=REF,K=64;for(let i=0;i<=n;i++)R[K+i]=A[i];if(an<0){const e=n*an>>5;if(e<-1){const iv=INV[mode-11];for(let i=-1;i>=e;i--)R[K+i]=O[i*iv+128>>8];}}else for(let i=n+1;i<=2*n;i++)R[K+i]=A[i];
      const da=ver?1:st,db=ver?st:1;for(let j=0;j<n;j++){const t=(j+1)*an,ii=(t>>5)+K+1,f=t&31;let q=o0+j*db;if(f)for(let i=0;i<n;i++,q+=da)B[q]=(32-f)*R[ii+i]+f*R[ii+i+1]+16>>5;else for(let i=0;i<n;i++,q+=da)B[q]=R[ii+i];}
      if(!an&&!c&&n<32){const z=O[0],r=A[1];for(let j=0;j<n;j++){const v=r+(O[j+1]-z>>1);B[o0+j*db]=v<0?0:v>mx?mx:v;}}}}
  /* --- 係數 --- */
  const CF=new Int32Array(1024),TM=new Int32Array(1024),csf=new Uint8Array(64),ps=new Uint8Array(16),lv=new Int32Array(16);
  function residual(c,x0,y0,l2,mode){const n=1<<l2;let ts=0;if(p.tskip&&!bypass&&l2===2)ts=bin(21+(c?1:0));
    const o=c?15:3*(l2-2)+(l2-1>>2),sf=c?l2-2:l2+1>>2,mxp=(l2<<1)-1;let lx=0,ly=0;while(lx<mxp&&bin(23+o+(lx>>sf)))lx++;while(ly<mxp&&bin(41+o+(ly>>sf)))ly++;
    if(lx>3){const k=(lx>>1)-1;lx=(1<<k)*(2+(lx&1))+bypN(k);}if(ly>3){const k=(ly>>1)-1;ly=(1<<k)*(2+(ly&1))+bypN(k);}
    let sc=0;if(l2===2||l2===3&&(!c||s.cf===3)){if(mode>=6&&mode<=14)sc=2;else if(mode>=22&&mode<=30)sc=1;}if(sc===2){const t=lx;lx=ly;ly=t;}
    const[X,Y]=SC[sc][2],[SX,SY]=SC[sc][l2-2],sw=1<<l2-2;let ls=0,lp=0;{const a=lx>>2,b=ly>>2;while(SX[ls]!==a||SY[ls]!==b)ls++;const d=lx&3,e=ly&3;while(X[lp]!==d||Y[lp]!==e)lp++;}
    csf.fill(0,0,sw*sw);const q=qp[c],bs=bdA[c]+l2-5,F=p.F&&!(ts&&n>4)?p.F[l2-2][c]:null,ql=LS[q%6]*(1<<(q/6|0)),dv=1/(1<<bs),ad=1<<bs-1,flat=ql*16;let g1c=1,colM=0,rowM=0,nz=0;
    for(let i=ls;i>=0;i--){const xs=SX[i],ys=SY[i],r=xs+1<sw?csf[ys*sw+xs+1]:0,b=ys+1<sw?csf[(ys+1)*sw+xs]:0;let cf=1,inf=0;if(i<ls&&i>0){cf=bin(59+(c?2:0)+(r|b));inf=1;}csf[ys*sw+xs]=cf;if(!cf)continue;
      let k=15,m=0;if(i===ls){k=lp-1;ps[m++]=lp;}const pc=r|b<<1,base=c?(l2===3?9:12)+27:(i?3:0)+(l2===3?(sc?15:9):21);
      for(;k>=0;k--){let g;if(k>0||!inf){let sg;const xp=X[k],yp=Y[k];if(l2===2)sg=(c?27:0)+CMAP[yp<<2|xp];else if(!k&&!i)sg=c?27:0;else{let t;if(pc===0){const z=xp+yp;t=z===0?2:z<3?1:0;}else if(pc===1)t=yp===0?2:yp===1?1:0;else if(pc===2)t=xp===0?2:xp===1?1:0;else t=2;sg=t+base;}g=bin(63+sg);}else g=1;if(g){ps[m++]=k;inf=0;}}
      if(!m)continue;let cs=i===0||c?0:2;if(i!==ls&&g1c===0)cs++;g1c=1;const co=105+(c?16:0)+(cs<<2),n8=m<8?m:8;let f1=-1;for(let j=0;j<n8;j++){const g=bin(co+g1c);lv[j]=1+g;if(g){g1c=0;if(f1<0)f1=j;}else if(g1c>0&&g1c<3)g1c++;}for(let j=n8;j<m;j++)lv[j]=1;
      if(f1>=0)lv[f1]+=bin(129+(c?4:0)+cs);const hid=p.hide&&!bypass&&ps[0]-ps[m-1]>3;let sn=bypN(hid?m-1:m);if(hid)sn<<=1;sn<<=16-m;let ri=0,sum=0;
      for(let j=0;j<m;j++){let v=lv[j];if(v===(j<8?(j===f1?3:2):1)){let pr=0;while(pr<32&&byp())pr++;v+=pr<=3?(pr<<ri)+bypN(ri):((1<<pr-3)+2<<ri)+bypN(pr-3+ri);if(v>3*(1<<ri)&&ri<4)ri++;}
        sum+=v;let w=sn&0x8000?-v:v;sn<<=1;if(hid&&j===m-1&&sum&1)w=-w;const xc=(xs<<2)+X[ps[j]],yc=(ys<<2)+Y[ps[j]];nz++;
        if(!bypass){w=Math.floor((w*(F?F[yc<<l2|xc]*ql:flat)+ad)*dv);if(w>32767)w=32767;else if(w<-32768)w=-32768;}CF[yc<<l2|xc]=w;if(xc>colM)colM=xc;if(yc>rowM)rowM=yc;}}
    recon(c,x0,y0,l2,ts,colM,rowM);}
  function recon(c,x0,y0,l2,ts,cm,rm){const n=1<<l2,B=P[c],st=SW[c],mx=(1<<bdA[c])-1,o0=y0*st+x0,sh2=20-bdA[c],r2=1<<sh2-1;
    if(bypass){for(let y=0;y<n;y++)for(let x=0;x<n;x++)B[o0+y*st+x]+=CF[y<<l2|x];CF.fill(0,0,n*n);return;}
    if(ts){for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=B[o0+y*st+x]+((CF[y<<l2|x]<<7)+r2>>sh2);B[o0+y*st+x]=v<0?0:v>mx?mx:v;}CF.fill(0,0,n*n);return;}
    if(l2===2&&!c){for(let x=0;x<4;x++){const a=CF[x],b=CF[4+x],d=CF[8+x],e=CF[12+x];for(let y=0;y<4;y++){let v=y===0?29*a+74*b+84*d+55*e:y===1?55*a+74*b-29*d-84*e:y===2?74*a-74*d+74*e:84*a-74*b+55*d-29*e;v=v+64>>7;TM[y<<2|x]=v<-32768?-32768:v>32767?32767:v;}}
      for(let y=0;y<4;y++){const a=TM[y<<2],b=TM[y<<2|1],d=TM[y<<2|2],e=TM[y<<2|3];let q=o0+y*st;for(let x=0;x<4;x++,q++){let v=x===0?29*a+74*b+84*d+55*e:x===1?55*a+74*b-29*d-84*e:x===2?74*a-74*d+74*e:84*a-74*b+55*d-29*e;v=B[q]+(v+r2>>sh2);B[q]=v<0?0:v>mx?mx:v;}}CF.fill(0,0,16);return;}
    if(!cm&&!rm){let v=CF[0]*64+64>>7;v=v*64+r2>>sh2;CF[0]=0;if(v)for(let y=0;y<n;y++){let q=o0+y*st;for(let x=0;x<n;x++,q++){const w=B[q]+v;B[q]=w<0?0:w>mx?mx:w;}}return;}
    const k=5-l2,h=n>>1;/* 每一欄、再每一列；偶數項對稱、奇數項反對稱，只算一半 */
    for(let x=0;x<=cm;x++)for(let y=0;y<h;y++){let e=0,o=0;for(let u=0;u<=rm;u+=2)e+=DCT[(u<<k)*32+y]*CF[u<<l2|x];for(let u=1;u<=rm;u+=2)o+=DCT[(u<<k)*32+y]*CF[u<<l2|x];let a=e+o+64>>7,b=e-o+64>>7;TM[y<<l2|x]=a<-32768?-32768:a>32767?32767:a;TM[n-1-y<<l2|x]=b<-32768?-32768:b>32767?32767:b;}
    for(let y=0;y<n;y++){const q=o0+y*st,t=y<<l2;for(let x=0;x<h;x++){let e=0,o=0;for(let u=0;u<=cm;u+=2)e+=DCT[(u<<k)*32+x]*TM[t|u];for(let u=1;u<=cm;u+=2)o+=DCT[(u<<k)*32+x]*TM[t|u];let a=B[q+x]+(e+o+r2>>sh2),b=B[q+n-1-x]+(e-o+r2>>sh2);B[q+x]=a<0?0:a>mx?mx:a;B[q+n-1-x]=b<0?0:b>mx?mx:b;}}
    CF.fill(0,0,(rm+1)<<l2);}
  /* --- 語法 --- */
  function setQp(){const o=6*(s.bd-8);qpY=p.dqp?((qPred+dqV+52+2*o)%(52+o)+(52+o))%(52+o)-o:sh.qp;/* 餘數要是正的 */qp[0]=qpY+o;if(s.cf){const oc=6*(s.bdc-8);for(let c=1;c<3;c++){const i=Math.max(-oc,Math.min(57,qpY+(c===1?p.cb+sh.cb:p.cr+sh.cr)));qp[c]=(s.cf===1?(i<30?i:i>=44?i-6:QC[i-30]):Math.min(i,51))+oc;}}}
  function fill(A,x,y,n,v){const a=x>>2,b=y>>2,e=Math.min(U4,a+(n>>2)),f=Math.min(A.length/U4,b+(n>>2));for(let j=b;j<f;j++)A.fill(v,j*U4+a,j*U4+e);}
  const chromaMode=(c,l)=>{const m=c===4?l:[0,26,10,1][c]===l?34:[0,26,10,1][c];return s.cf===2?M422[m]:m;};
  function tree(x,y,bx,by,l2,d,bi,cu,pb,pr){let sp;if(l2<=s.maxTb&&l2>s.minTb&&d<cu.md&&!(cu.nxn&&!d))sp=bin(11+5-l2);else sp=l2>s.maxTb||cu.nxn&&!d?1:0;let cb=pb,cr=pr;
    if(l2>2&&s.cf||s.cf===3){const two=s.cf===2&&(!sp||l2===3);cb=cr=0;if(pb){cb=bin(16+d);if(two)cb|=bin(16+d)<<1;}if(pr){cr=bin(16+d);if(two)cr|=bin(16+d)<<1;}}
    if(sp){const h=1<<l2-1,k=l2-1;tree(x,y,x,y,k,d+1,0,cu,cb,cr);tree(x+h,y,x,y,k,d+1,1,cu,cb,cr);tree(x,y+h,x,y,k,d+1,2,cu,cb,cr);tree(x+h,y+h,x,y,k,d+1,3,cu,cb,cr);return;}
    const cl=bin(14+(d?0:1)),n=1<<l2;if((cl||cb||cr)&&p.dqp&&!dqC){let v=0;while(v<5&&bin(6+(v?1:0)))v++;if(v===5){let k=0;while(k<31&&byp()){v+=1<<k;k++;}v+=bypN(k);}if(v&&byp())v=-v;dqC=1;dqV=v;setQp();}
    markEdge(x,y,n);const pi=cu.nxn?(x>=cu.x+(cu.n>>1)?1:0)+(y>=cu.y+(cu.n>>1)?2:0):0,m=cu.m[pi];predict(0,x,y,l2,m);if(cl)residual(0,x,y,l2,m);fill(done,x,y,n,1);
    if(!s.cf)return;if(s.cf===3){const mc=cu.mc[pi];predict(1,x,y,l2,mc);if(cb&1)residual(1,x,y,l2,mc);predict(2,x,y,l2,mc);if(cr&1)residual(2,x,y,l2,mc);return;}
    let k=l2-1,X=x,Y=y;if(l2===2){if(bi!==3)return;k=2;X=bx;Y=by;}const xc=X>>1,yc=Y>>sy,mc=cu.mc[0],t=s.cf===2?2:1;
    for(let c=1;c<3;c++){const f=c===1?cb:cr;for(let j=0;j<t;j++){predict(c,xc,yc+(j<<k),k,mc);if(f>>j&1)residual(c,xc,yc+(j<<k),k,mc);}}}
  function markEdge(x,y,n){if(!(x&7)&&x){const a=x>>2;for(let j=y>>2,e=Math.min(y+n,H)+3>>2;j<e;j++)edV[j*U4+a]|=1;}if(!(y&7)&&y){const o=(y>>2)*U4;for(let i=x>>2,e=Math.min(x+n,W)+3>>2;i<e;i++)edH[o+i]|=1;}}
  function cuDec(x,y,l2){const n=1<<l2;bypass=p.byp?bin(5):0;let nxn=0;if(l2===s.minCb)nxn=bin(8)?0:1;let pcm=0;setQp();if(!nxn&&s.pcm&&l2>=s.pmin&&l2<=s.pmax)pcm=term();
    if(pcm){const b=new Bits(D);b.p=endPos()*8;for(let c=0;c<(s.cf?3:1);c++){const w=c?n>>sx:n,h=c?n>>sy:n,o=(c?y>>sy:y)*SW[c]+(c?x>>sx:x),k=c?s.pbdc:s.pbd,z=bdA[c]-k;for(let j=0;j<h;j++)for(let i=0;i<w;i++)P[c][o+j*SW[c]+i]=b.n(k)<<z;}cabInit(Math.ceil(b.p/8));fill(ipm,x,y,n,1);fill(done,x,y,n,1);markEdge(x,y,n);if(s.plf||bypass)fill(nof,x,y,n,1);}
    else{const np=nxn?4:1,h=nxn?n>>1:n,pf=[],M=[],K=[];for(let i=0;i<np;i++)pf.push(bin(9));
      for(let i=0;i<np;i++){const X=x+(i&1?h:0),Y=y+(i&2?h:0);let mi=0,rem=0;if(pf[i])mi=byp()?1+byp():0;else rem=bypN(5);
        const nb1=(a,b)=>inCu(a,b,x,y,n)||avail(a,b)?ipm[(b>>2)*U4+(a>>2)]:1;const A=nb1(X-1,Y),B=Y-1<(Y>>s.ctb<<s.ctb)?1:nb1(X,Y-1);let c0,c1,c2;if(A===B){if(A<2){c0=0;c1=1;c2=26;}else{c0=A;c1=2+(A+29)%32;c2=2+(A-2+1)%32;}}else{c0=A;c1=B;c2=A&&B?0:A!==1&&B!==1?1:26;}
        let m;if(pf[i])m=mi===0?c0:mi===1?c1:c2;else{let t;if(c0>c1){t=c0;c0=c1;c1=t;}if(c0>c2){t=c0;c0=c2;c2=t;}if(c1>c2){t=c1;c1=c2;c2=t;}m=rem;if(m>=c0)m++;if(m>=c1)m++;if(m>=c2)m++;}M.push(m);fill(ipm,X,Y,h,m);}
      if(s.cf)for(let i=0;i<(s.cf===3?np:1);i++){const c=bin(10)?bypN(2):4;K.push(chromaMode(c,M[i]));}
      if(bypass)fill(nof,x,y,n,1);tree(x,y,x,y,l2,0,0,{x,y,n,nxn,m:M,mc:K,md:s.depth+nxn},1,1);}
    fill(qpT,x,y,n,qpY);qLast=qpY;fq=0;}
  const inCu=(a,b,x,y,n)=>a>=x&&b>=y&&a<x+n&&b<y+n;
  function quad(x,y,l2,d){const n=1<<l2;let sp;if(x+n<=W&&y+n<=H&&l2>s.minCb){let c=0;if(avail(x-1,y)&&ctDep[(y>>2)*U4+(x-1>>2)]>d)c++;if(avail(x,y-1)&&ctDep[(y-1>>2)*U4+(x>>2)]>d)c++;sp=bin(2+c);}else sp=l2>s.minCb?1:0;
    if(p.dqp&&l2>=s.ctb-p.dqd){dqC=0;dqV=0;qgStart(x,y);}
    if(sp){const h=n>>1;quad(x,y,l2-1,d+1);if(x+h<W)quad(x+h,y,l2-1,d+1);if(y+h<H)quad(x,y+h,l2-1,d+1);if(x+h<W&&y+h<H)quad(x+h,y+h,l2-1,d+1);}else{fill(ctDep,x,y,n,d);cuDec(x,y,l2);}}
  let fq=1;function qgStart(x,y){const pv=fq?sh.qp:qLast;const m=(1<<s.ctb)-1,a=x&m&&avail(x-1,y)?qpT[(y>>2)*U4+(x-1>>2)]:pv,b=y&m&&avail(x,y-1)?qpT[(y-1>>2)*U4+(x>>2)]:pv;qPred=a+b+1>>1;}
  function saoParse(rx,ry,a){if(!sh.saoL&&!sh.saoC)return null;const W0=s.W,ok=q=>ctbS[q]===sAddr&&p.tid[q]===curT;if(rx&&ok(a-1)&&bin(0))return saoP[a-1];if(ry&&ok(a-W0)&&bin(0))return saoP[a-W0];const r=[null,null,null];let ty=0,cl=0;
    for(let c=0;c<(s.cf?3:1);c++){if(!(c?sh.saoC:sh.saoL))continue;if(c<2)ty=bin(1)?1+byp():0;if(!ty)continue;const mb=Math.min(bdA[c],10),mx=(1<<mb-5)-1,o=[0,0,0,0];for(let i=0;i<4;i++){let v=0;while(v<mx&&byp())v++;o[i]=v;}let bp=0;if(ty===1){for(let i=0;i<4;i++)if(o[i]&&byp())o[i]=-o[i];bp=bypN(5);}else{o[2]=-o[2];o[3]=-o[3];if(c<2)cl=bypN(2);}const z=bdA[c]-mb;r[c]={ty,cl,bp,o:o.map(v=>v*(1<<z))};}return r;}
  function slice(u,nt){const b=new Bits(u);b.p=16;const first=b.b();if(nt>=16&&nt<=23)b.b();const pp=PPS.get(b.ue());if(!pp)throw Error('沒有 PPS');p=pp;s=SPS.get(p.sps);const N=s.W*s.H;if(first||!pic)newPic();let dep=0,ad=0;if(!first){if(p.dep)dep=b.b();ad=b.n(Math.ceil(Math.log2(N)));}
    if(!dep){const q={};b.n(p.extra);if(b.ue()!==2)throw Error('不是獨立畫面');if(p.outf)b.b();if(nt!==19&&nt!==20){/* 不是 IDR：跳過參考畫面的設定 */b.n(s.poc);if(!b.b()){if(s.nst&&b.b())throw Error('不是獨立畫面');const n=b.ue()+b.ue();for(let i=0;i<n;i++){b.ue();b.b();}}else if(s.nst>1)b.n(Math.ceil(Math.log2(s.nst)));if(s.lt){if(s.lt>1)if(b.ue())throw Error('不是獨立畫面');if(b.ue())throw Error('不是獨立畫面');}if(s.tm)b.b();}
      q.saoL=q.saoC=0;if(s.sao){q.saoL=b.b();if(s.cf)q.saoC=b.b();}q.qp=p.qp+b.se();q.cb=q.cr=0;if(p.sco){q.cb=b.se();q.cr=b.se();}let ov=0;if(p.dbo)ov=b.b();q.dbd=p.dbd;q.beta=p.beta;q.tc=p.tc;if(ov){q.dbd=b.b();if(!q.dbd){q.beta=b.se()*2;q.tc=b.se()*2;}}q.lf=p.lfs;if(p.lfs&&(q.saoL||q.saoC||!q.dbd))q.lf=b.b();q.addr=ad;sh=q;sAddr=ad;}
    if(p.tiles||p.wpp){const n=b.ue();if(n){const l=b.ue()+1;b.p+=n*l;}}if(p.sext)b.p+=8*b.ue();b.b();const st=Math.ceil(b.p/8);D=u;de=u.length;cabInit(st);
    let ts=p.r2t[ad];curT=p.tid[ad];if(dep)cx.set(dc);else ctxInit();fq=dep?0:1;/* 這一片的第一個 QP 組 */if(p.wpp&&dep&&p.colX[ad%s.W]&&ad>=s.W)wppSync(ad);
    for(;;){const a=p.t2r[ts],rx=a%s.W,ry=a/s.W|0;curT=p.tid[a];ctbS[a]=sAddr;sl4[a]=sh;saoP[a]=saoParse(rx,ry,a);quad(rx<<s.ctb,ry<<s.ctb,s.ctb,0);pic.n++;const end=term();if(p.wpp&&rx&&!p.colX[rx]&&p.colX[rx-1])wp.set(cx);
      ts++;if(end){dc.set(cx);break;}if(ts>=N)break;const nx=p.t2r[ts];if(p.tiles&&p.tid[nx]!==p.tid[a]||p.wpp&&p.colX[nx%s.W]){term();cabInit(endPos());if(p.tid[nx]!==p.tid[a]){ctxInit();}else{curT=p.tid[nx];wppSync(nx);}fq=1;}}}
  function wppSync(a){/* 上面那列第 2 格做完時的機率表；沒有就重來 */const up=a-s.W+1;if(a>=s.W&&a%s.W+1<s.W&&ctbS[up]===sAddr&&p.tid[up]===p.tid[a])cx.set(wp);else ctxInit();}
  /* --- 去方塊 --- */
  function deblock(){let any=0;for(const q of sl4)if(q&&!q.dbd)any=1;if(!any)return;
    const okE=(x,y,x2,y2)=>{/* (x,y) 是後面那邊，(x2,y2) 是前面 */const a=(y>>s.ctb)*s.W+(x>>s.ctb),b=(y2>>s.ctb)*s.W+(x2>>s.ctb),q=sl4[a];if(q.dbd)return null;if(a!==b){if(ctbS[a]!==ctbS[b]&&!(ctbS[a]>ctbS[b]?q.lf:sl4[b].lf))return null;if(p.tid[a]!==p.tid[b]&&!p.lft)return null;}return q;};
    const Y=P[0],md=1<<s.bd-8,mx=(1<<s.bd)-1;
    for(let dir=0;dir<2;dir++){const E=dir?edH:edV,a=dir?W:1,b=dir?1:W;/* a＝跨過邊的方向，b＝沿著邊 */
      for(let y=0;y<H;y+=dir?8:4)for(let x=0;x<W;x+=dir?4:8){const u=(y>>2)*U4+(x>>2);if(!E[u])continue;const v=dir?u-U4:u-1,q=dir?okE(x,y,x,y-1):okE(x,y,x-1,y);if(!q)continue;const ql=qpT[u]+qpT[v]+1>>1,be=BETA[Math.max(0,Math.min(51,ql+q.beta))]*md,tc=TC[Math.max(0,Math.min(53,ql+2+q.tc))]*md,o=y*W+x,o3=o+3*b;
        const dp0=Math.abs(Y[o-3*a]-2*Y[o-2*a]+Y[o-a]),dp3=Math.abs(Y[o3-3*a]-2*Y[o3-2*a]+Y[o3-a]),dq0=Math.abs(Y[o+2*a]-2*Y[o+a]+Y[o]),dq3=Math.abs(Y[o3+2*a]-2*Y[o3+a]+Y[o3]),d0=dp0+dq0,d3=dp3+dq3;if(d0+d3>=be)continue;
        const str=(z,d)=>2*d<be>>2&&Math.abs(Y[z-4*a]-Y[z-a])+Math.abs(Y[z]-Y[z+3*a])<be>>3&&Math.abs(Y[z-a]-Y[z])<5*tc+1>>1;const strong=str(o,d0)&&str(o3,d3),eP=dp0+dp3<be+(be>>1)>>3,eQ=dq0+dq3<be+(be>>1)>>3,nP=nof[v],nQ=nof[u];
        for(let k=0,z=o;k<4;k++,z+=b){const p0=Y[z-a],p1=Y[z-2*a],p2=Y[z-3*a],q0=Y[z],q1=Y[z+a],q2=Y[z+2*a];if(strong){const p3=Y[z-4*a],q3=Y[z+3*a],t=2*tc,cl=(v,r)=>v<r-t?r-t:v>r+t?r+t:v;if(!nP){Y[z-a]=cl(p2+2*p1+2*p0+2*q0+q1+4>>3,p0);Y[z-2*a]=cl(p2+p1+p0+q0+2>>2,p1);Y[z-3*a]=cl(2*p3+3*p2+p1+p0+q0+4>>3,p2);}if(!nQ){Y[z]=cl(p1+2*p0+2*q0+2*q1+q2+4>>3,q0);Y[z+a]=cl(p0+q0+q1+q2+2>>2,q1);Y[z+2*a]=cl(p0+q0+q1+3*q2+2*q3+4>>3,q2);}}
          else{let d=9*(q0-p0)-3*(q1-p1)+8>>4;if(Math.abs(d)>=tc*10)continue;d=d<-tc?-tc:d>tc?tc:d;const h=tc>>1;const C=v=>v<0?0:v>mx?mx:v;if(!nP){Y[z-a]=C(p0+d);if(eP){let e=(p2+p0+1>>1)-p1+d>>1;e=e<-h?-h:e>h?h:e;Y[z-2*a]=C(p1+e);}}if(!nQ){Y[z]=C(q0-d);if(eQ){let e=(q2+q0+1>>1)-q1-d>>1;e=e<-h?-h:e>h?h:e;Y[z+a]=C(q1+e);}}}}}
      if(s.cf){const cw=SW[1],ca=dir?cw:1,cb=dir?1:cw,mc=1<<s.bdc-8,mxc=(1<<s.bdc)-1,gx=dir?4:8<<sx,gy=dir?8<<sy:4,len=dir?4>>sx:4>>sy;for(let y=0;y<H;y+=gy)for(let x=0;x<W;x+=gx){const u=(y>>2)*U4+(x>>2);if(!E[u])continue;const v=dir?u-U4:u-1,q=dir?okE(x,y,x,y-1):okE(x,y,x-1,y);if(!q)continue;
          for(let c=1;c<3;c++){const B=P[c],i=(qpT[u]+qpT[v]+1>>1)+(c===1?p.cb:p.cr),qc=s.cf===1?(i<30?i:i>=44?i-6:QC[i-30]):Math.min(i,51),tc=TC[Math.max(0,Math.min(53,qc+2+q.tc))]*mc;if(!tc)continue;for(let k=0,z=(y>>sy)*cw+(x>>sx);k<len;k++,z+=cb){const p0=B[z-ca],q0=B[z];let d=((q0-p0)*4+B[z-2*ca]-B[z+ca]+4)>>3;d=d<-tc?-tc:d>tc?tc:d;if(!nof[v]){const w=p0+d;B[z-ca]=w<0?0:w>mxc?mxc:w;}if(!nof[u]){const w=q0-d;B[z]=w<0?0:w>mxc?mxc:w;}}}}}}}
  /* --- SAO --- */
  function sao(){let nl=0;for(let i=0;i<nof.length;i++)if(nof[i]){nl=1;break;}let mixed=0;for(let i=1;i<ctbS.length;i++)if(ctbS[i]!==ctbS[0]||p.tid[i]!==p.tid[0]){mixed=1;break;}
    for(let c=0;c<(s.cf?3:1);c++){if(!saoP.some(r=>r&&r[c]))continue;const B=P[c],st=SW[c],hx=c?sx:0,hy=c?sy:0,w=SW[c],h=B.length/w,S=B.slice(),mx=(1<<bdA[c])-1,cw=1<<s.ctb-hx,chh=1<<s.ctb-hy,bt=new Int32Array(32);
      for(let a=0;a<saoP.length;a++){const q=saoP[a]&&saoP[a][c];if(!q)continue;const x0=a%s.W*cw,y0=(a/s.W|0)*chh,x1=Math.min(w,x0+cw),y1=Math.min(h,y0+chh);
        if(q.ty===1){const z=bdA[c]-5;bt.fill(0);for(let k=0;k<4;k++)bt[k+q.bp&31]=q.o[k];for(let y=y0;y<y1;y++)for(let x=x0,i=y*st+x0;x<x1;x++,i++){if(nl&&nof[(y<<hy>>2)*U4+(x<<hx>>2)])continue;const v=S[i]+bt[S[i]>>z];B[i]=v<0?0:v>mx?mx:v;}continue;}
        const dx=[-1,0,-1,1][q.cl],dy=[0,-1,-1,-1][q.cl],o=dy*st+dx,O=q.o,E=[O[0],O[1],0,O[2],O[3]];
        for(let y=y0;y<y1;y++){if(dy&&(y===0||y===h-1))continue;for(let x=x0,i=y*st+x0;x<x1;x++,i++){if(dx&&(x===0||x===w-1))continue;if(nl&&nof[(y<<hy>>2)*U4+(x<<hx>>2)])continue;
            if(mixed&&(x===x0||x===x1-1||y===y0||y===y1-1)){let bad=0;for(const g of[1,-1]){const b=((y+g*dy)/chh|0)*s.W+((x+g*dx)/cw|0);if(b===a)continue;if(ctbS[b]!==ctbS[a]&&!(ctbS[a]>ctbS[b]?sl4[a].lf:sl4[b].lf))bad=1;if(p.tid[b]!==p.tid[a]&&!p.lft)bad=1;}if(bad)continue;}
            const v=S[i],m=S[i+o],k=S[i-o],e=E[2+(v>m?1:v<m?-1:0)+(v>k?1:v<k?-1:0)];if(e){const t=v+e;B[i]=t<0?0:t>mx?mx:t;}}}}}}
  function nal(u){const nt=u[0]>>1&63;if(nt===33){const q=parseSPS(rbsp(u));SPS.set(q.id,q);}else if(nt===34){const r=rbsp(u);PPS.raw=PPS.raw||[];PPS.raw.push(r);const q=parsePPS(r,SPS);PPS.set(q.id,q);}else if(nt<32)slice(rbsp(u),nt);}
  this.run=(hv,data)=>{let o=22;const ls=(hv[21]&3)+1,na=hv[o++];const sets=[];for(let i=0;i<na;i++){const t=hv[o]&63;o++;const n=hv[o]<<8|hv[o+1];o+=2;for(let k=0;k<n;k++){const l=hv[o]<<8|hv[o+1];o+=2;sets.push([t,hv.subarray(o,o+l)]);o+=l;}}sets.sort((a,b)=>a[0]-b[0]).forEach(z=>{if(z[0]===33||z[0]===34)nal(z[1]);});
    for(o=0;o+ls<=data.length;){let l=0;for(let i=0;i<ls;i++)l=l*256+data[o++];if(l<2||o+l>data.length)break;nal(data.subarray(o,o+l));o+=l;}if(!pic||!pic.n)throw Error('沒有畫面');deblock();sao();
    const[l,r,t,b]=s.win,ux=s.cf===1||s.cf===2?2:1,uy=s.cf===1?2:1;return{W:SW[0],Hh:H,x:l*ux,y:t*uy,w:W-(l+r)*ux,h:H-(t+b)*uy,CW:SW[1],sx,sy,cf:s.cf,bd:s.bd,bdc:s.bdc,Y:P[0],U:P[1],V:P[2],full:s.full,mx:s.mx};};}
/* YUV → RGB（色度往中間內插，跟瀏覽器顯示影片差不多） */
function toRGBA(I,c){c=c||{};const full=c.full!=null?c.full:I.full!=null?I.full:0,mx=c.mx!=null&&c.mx!==2?c.mx:I.mx!=null&&I.mx!==2?I.mx:6,[kr,kb]=mx===1?[.2126,.0722]:mx===9||mx===10?[.2627,.0593]:[.299,.114],kg=1-kr-kb,{w,h,W,CW,sx,sy}=I,out=new Uint8ClampedArray(w*h*4),m=(1<<I.bd)-1,mc=(1<<I.bdc)-1,ya=full?255/m:255/(219*(1<<I.bd-8)),yo=full?0:16*(1<<I.bd-8),ca=full?255/mc:255/(224*(1<<I.bdc-8)),co=1<<I.bdc-1;
  if(mx===0&&I.cf===3){for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++,o+=4){const i=(y+I.y)*W+x+I.x;out[o]=(I.V[i]-yo)*ya;out[o+1]=(I.Y[i]-yo)*ya;out[o+2]=(I.U[i]-yo)*ya;out[o+3]=255;}return out;}
  const rv=2*(1-kr)*ca,bu=2*(1-kb)*ca,gu=-bu*kb/kg,gv=-rv*kr/kg,CH=I.cf?I.U.length/CW:0,U=I.U,V=I.V,LU=new Float32Array(CW+2),LV=new Float32Array(CW+2);
  for(let y=0,o=0;y<h;y++){const yy=y+I.y;if(I.cf){const c0=yy>>sy;let c1=c0,f=0;if(sy){c1=Math.max(0,Math.min(CH-1,yy&1?c0+1:c0-1));f=.25;}const a=c0*CW,b=c1*CW;for(let x=0;x<CW;x++){LU[x]=U[a+x]*(1-f)+U[b+x]*f-co;LV[x]=V[a+x]*(1-f)+V[b+x]*f-co;}LU[CW]=LU[CW-1];LV[CW]=LV[CW-1];}
    for(let x=0;x<w;x++,o+=4){const xx=x+I.x,l=(I.Y[yy*W+xx]-yo)*ya;let u=0,v=0;if(I.cf){const k=xx>>sx;if(sx&&xx&1){u=(LU[k]+LU[k+1])*.5;v=(LV[k]+LV[k+1])*.5;}else{u=LU[k];v=LV[k];}}out[o]=l+rv*v;out[o+1]=l+gu*u+gv*v;out[o+2]=l+bu*u;out[o+3]=255;}}return out;}
const API={decode:(hv,d)=>new Dec().run(hv,d),toRGBA};G.RabyHEVC=API;
if(typeof WorkerGlobalScope!=='undefined'&&G instanceof WorkerGlobalScope)G.onmessage=e=>{const{id,hv,data,color}=e.data;try{const I=API.decode(hv,data),px=toRGBA(I,color);G.postMessage({id,w:I.w,h:I.h,px},[px.buffer]);}catch(err){G.postMessage({id,err:String(err&&err.message||err)});}};
})(typeof self!=='undefined'?self:globalThis);
