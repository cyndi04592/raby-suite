/* v608 做出 ProRes 的 .mov（自己寫的編碼器，照 SMPTE RDD 36，零套件）：給 Final Cut、Premiere、DaVinci 接著做。
   rabyProres.mov({w,h,fps,n,frame(i)→畫布,audio:AudioBuffer|null,onP,cancelled,kind:'hq'|'4444',alpha:true|false}) → Blob
   'hq'＝ProRes 422 HQ，'4444'＝顏色不減半，alpha 時多存一層 16 位元的透明度。
   好幾個 Worker 同時編；封裝用 alphavid.js 的 rabyAlpha.mov（那邊給 enc 就不用 PNG）。
   畫布是 8 位元，所以檔案雖然是 10 位元的格式，顏色層次還是 8 位元。 */
(function(){
  function core(){
    const SP=[0,1,8,9,2,3,10,11,16,17,24,25,18,19,26,27,4,5,12,20,13,6,7,14,21,28,29,22,15,23,30,31,32,33,40,48,41,34,35,42,49,56,57,50,43,36,37,44,51,58,59,52,45,38,39,46,53,60,61,54,47,55,62,63];
    const DCB=[0x04,0x28,0x4D,0x70],RCB=[6,6,5,5,4,0x29,0x29,0x29,0x29,0x28,0x28,0x28,0x28,0x28,0x28,0x4C],LCB=[4,0x0A,5,6,4,0x28,0x28,0x28,0x28,0x4C];
    /* 量化表：高頻稍微粗一點 */
    const QM=[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,5,4,4,4,4,4,4,5,5,4,4,4,4,4,5,5,6,4,4,4,4,5,5,6,7,4,4,4,4,5,6,7,7];
    /* 位元寫入 */
    let B=new Uint8Array(1<<22),P=0,acc=0,nb=0;
    const need=n=>{if(P+n>B.length){const q=new Uint8Array(Math.max(B.length*2,P+n));q.set(B);B=q;}};
    const bits=(n,v)=>{while(n>16){n-=16;bits(16,Math.floor(v/65536)&0xFFFF);v&=0xFFFF;}if(!n)return;acc=(acc<<n|v&(1<<n)-1);nb+=n;while(nb>=8){nb-=8;B[P++]=acc>>>nb&255;}acc&=(1<<nb)-1;};
    const flush=()=>{if(nb){B[P++]=acc<<(8-nb)&255;nb=0;acc=0;}};
    function vlc(cb,v){const sw=(cb&3)+1,rice=cb>>5,ex=(cb>>2)&7,sv=sw<<rice;if(v>=sv){v-=sv-(1<<ex);const e=31-Math.clz32(v);bits(e-ex+sw,0);bits(e+1,v);}else{const e=v>>rice;if(e)bits(e,0);bits(1,1);if(rice)bits(rice,v&(1<<rice)-1);}}
    /* 正向 DCT（跟解碼那邊是一對） */
    const C=[];for(let k=0;k<8;k++)C[k]=Math.cos(k*Math.PI/16)/2;const c1=C[1],c2=C[2],c3=C[3],c4=C[4],c5=C[5],c6=C[6],c7=C[7],T=new Float32Array(64);
    function dct(S,o,st,D,d){
      for(let y=0;y<8;y++,o+=st){const a=S[o],b=S[o+1],c=S[o+2],e=S[o+3],f=S[o+4],g=S[o+5],h=S[o+6],i=S[o+7],s0=a+i,s1=b+h,s2=c+g,s3=e+f,d0=a-i,d1=b-h,d2=c-g,d3=e-f,t0=s0+s3,t1=s1+s2,t2=s0-s3,t3=s1-s2,q=y*8;
        T[q]=(t0+t1)*c4;T[q+4]=(t0-t1)*c4;T[q+2]=t2*c2+t3*c6;T[q+6]=t2*c6-t3*c2;T[q+1]=d0*c1+d1*c3+d2*c5+d3*c7;T[q+3]=d0*c3-d1*c7-d2*c1-d3*c5;T[q+5]=d0*c5-d1*c1+d2*c7+d3*c3;T[q+7]=d0*c7-d1*c5+d2*c3-d3*c1;}
      for(let x=0;x<8;x++){const a=T[x],b=T[x+8],c=T[x+16],e=T[x+24],f=T[x+32],g=T[x+40],h=T[x+48],i=T[x+56],s0=a+i,s1=b+h,s2=c+g,s3=e+f,d0=a-i,d1=b-h,d2=c-g,d3=e-f,t0=s0+s3,t1=s1+s2,t2=s0-s3,t3=s1-s2,q=d+x;
        D[q]=(t0+t1)*c4;D[q+32]=(t0-t1)*c4;D[q+16]=t2*c2+t3*c6;D[q+48]=t2*c6-t3*c2;D[q+8]=d0*c1+d1*c3+d2*c5+d3*c7;D[q+24]=d0*c3-d1*c7-d2*c1-d3*c5;D[q+40]=d0*c5-d1*c1+d2*c7+d3*c3;D[q+56]=d0*c7-d1*c5+d2*c3-d3*c1;}}
    const zz=v=>v<0?-2*v-1:2*v,rnd=v=>v<0?-(.5-v|0):v+.5|0;
    /* 一個顏色、一個 slice 的係數 */
    function coef(D,o,n,q){const dq=4/(4*q);let prev=rnd(D[o]*dq);vlc(0xB8,zz(prev));let sg=0,cb=3;for(let m=1;m<n;m++){const v=rnd(D[o+m*64]*dq),d=v-prev,k=zz((d^sg)-sg);vlc(DCB[cb],k);cb=Math.min(3,k+1>>1);sg=d>>31;prev=v;}
      let run=0,pr=4,pl=2;for(let i=1;i<64;i++){const s=SP[i],f=4/(QM[s]*q);for(let m=0;m<n;m++){const v=rnd(D[o+m*64+s]*f);if(v){const a=v<0?-v:v;vlc(RCB[pr<15?pr:15],run);vlc(LCB[pl<9?pl:9],a-1);bits(1,v<0?1:0);pr=run;pl=a;run=0;}else run++;}}flush();}
    function alpha(A,o,st,wd){const n=wd*16;let prev=65535,run=0;const diff=c=>{let d=c-prev&65535;if(d>=65536-64)d-=65536;if(d<-64||d>64||!d){bits(1,1);bits(16,d&65535);}else{bits(1,0);bits(6,Math.abs(d)-1);bits(1,d<0?1:0);}prev=c;},rn=()=>{if(run){bits(1,0);if(run<16)bits(4,run);else bits(15,run);}else bits(1,1);};
      diff(A[o]*257);for(let i=1;i<n;i++){const c=A[o+(i/wd|0)*st+i%wd]*257;if(c!==prev){rn();diff(c);run=0;}else run++;}rn();flush();}
    let S=null;
    /* rgba → 一格 ProRes。k444＝顏色不減半，al＝有透明 */
    function frame(d,w,h,k444,al){const mw=w+15>>4,mh=h+15>>4,W=mw*16,H=mh*16,cw=k444?W:W/2;if(!S||S.W!==W||S.H!==H||S.cw!==cw)S={W,H,cw,Y:new Float32Array(W*H),U:new Float32Array(cw*H),V:new Float32Array(cw*H),A:new Uint8Array(W*H),D:new Float32Array(64*8*12)};const{Y,U,V,A,D}=S;
      /* 全透明的點沒有顏色：同一格裡填不透明部分的平均色，邊緣才不會糊出黑邊 */
      if(al)for(let y=0;y<h;y+=16)for(let x=0;x<w;x+=16){let r=0,g=0,b=0,n=0,z=0;const ye=Math.min(h,y+16),xe=Math.min(w,x+16);for(let j=y;j<ye;j++)for(let i=x,p=(j*w+x)*4;i<xe;i++,p+=4){if(d[p+3]>8){const a=d[p+3];r+=d[p]*a;g+=d[p+1]*a;b+=d[p+2]*a;n+=a;}else z++;}
          if(z&&n){r=r/n;g=g/n;b=b/n;for(let j=y;j<ye;j++)for(let i=x,p=(j*w+x)*4;i<xe;i++,p+=4)if(d[p+3]<=8){d[p]=r;d[p+1]=g;d[p+2]=b;}}}
      const ky=876/255;for(let y=0;y<H;y++){const sy=Math.min(y,h-1)*w,o=y*W,q=y*cw;for(let x=0;x<W;x++){const p=(sy+(x<w?x:w-1))*4,r=d[p],g=d[p+1],b=d[p+2],l=.2126*r+.7152*g+.0722*b;Y[o+x]=l*ky-448;if(al)A[o+x]=d[p+3];const u=(b-l)*(896/255/1.8556),v=(r-l)*(896/255/1.5748);if(k444){U[q+x]=u;V[q+x]=v;}else if(x&1){U[q+(x>>1)]=(U[q+(x>>1)]+u)/2;V[q+(x>>1)]=(V[q+(x>>1)]+v)/2;}else{U[q+(x>>1)]=u;V[q+(x>>1)]=v;}}}
      P=0;acc=nb=0;const w16=v=>{B[P++]=v>>8&255;B[P++]=v&255;},w32=(o,v)=>{B[o]=v>>>24;B[o+1]=v>>16&255;B[o+2]=v>>8&255;B[o+3]=v&255;};need(4096+mw*mh*8);
      P=4;for(const c of[105,99,112,102])B[P++]=c;w16(148);w16(k444?1:0);for(const c of[114,97,98,121])B[P++]=c;w16(w);w16(h);B[P++]=k444?0xC0:0x80;B[P++]=0;B[P++]=1;B[P++]=1;B[P++]=1;B[P++]=al?2:0;B[P++]=0;B[P++]=3;for(let k=0;k<2;k++)for(let i=0;i<64;i++)B[P++]=QM[i];
      const wid=[];for(let x=0;x<mw;){let n=8;while(mw-x<n)n>>=1;wid.push(n);x+=n;}const ns=wid.length*mh,pic=P;B[P++]=0x40;P+=4;w16(ns);B[P++]=0x30;let ix=P;P+=ns*2;
      /* 每個大格的位元上限：422 HQ 約 950，4444 約 1500；小畫面放寬 */const cap=(k444?1500:950)*(mw*mh<2000?1.5:1);let q=2;const nk=k444?4:2,Dq=[0,0,0];
      for(let r=0;r<mh;r++){let mx=0;for(const n of wid){need(n*4096);const by=r*16*W+mx*16,bc=r*16*cw+mx*(k444?16:8);for(let m=0;m<n;m++){const o=by+m*16;dct(Y,o,W,D,m*256);dct(Y,o+8,W,D,m*256+64);dct(Y,o+8*W,W,D,m*256+128);dct(Y,o+8*W+8,W,D,m*256+192);
            let c=0;for(const F of[U,V]){const z=(n*4+c++*n*nk)*64+m*nk*64,p=bc+m*(k444?16:8);dct(F,p,cw,D,z);dct(F,p+8*cw,cw,D,z+64);if(k444){dct(F,p+8,cw,D,z+128);dct(F,p+8*cw+8,cw,D,z+192);}}}
          const s0=P,hd=al?8:6;let a,b,c;q=Math.max(2,q-1);for(;;){P=s0+hd;coef(D,0,n*4,q);a=P;coef(D,n*256,n*nk,q);b=P;coef(D,(n*4+n*nk)*64,n*nk,q);c=P;const lim=Math.min(65000-(al?n*640:0),cap*n/8);if(c-s0-hd<=lim||q>=128)break;q=Math.min(128,Math.max(q+1,Math.ceil(q*Math.min(2,Math.pow((c-s0-hd)/lim,1.1)))));}
          if(al)alpha(A,by,W,n*16);const e=P;P=s0;B[P++]=hd<<3;B[P++]=q;w16(a-s0-hd);w16(b-a);if(al)w16(c-b);P=e;if(e-s0>65535)throw new Error('這一格太複雜，存不成 ProRes');B[ix++]=e-s0>>8;B[ix++]=e-s0&255;mx+=n;}}
      w32(pic+1,P-pic);w32(0,P);return B.slice(0,P);}
    return{frame};}
  const WS='('+function(core){const K=core();onmessage=e=>{const m=e.data;try{let b=m.b;if(m.bm){const w=m.w,h=m.h;if(!self.C||C.width!==w||C.height!==h){self.C=new OffscreenCanvas(w,h);self.X=C.getContext('2d',{willReadFrequently:true});}X.clearRect(0,0,w,h);X.drawImage(m.bm,0,0);m.bm.close();b=X.getImageData(0,0,w,h).data.buffer;}const r=K.frame(new Uint8ClampedArray(b),m.w,m.h,m.k,m.a);postMessage({id:m.id,r},[r.buffer]);}catch(x){postMessage({id:m.id,err:String(x&&x.message||x)});}};}+')('+core+')';
  async function mov(o){const k444=o.kind!=='hq',al=!!o.alpha&&k444,nW=Math.max(1,Math.min(8,(navigator.hardwareConcurrency||4)-1)),wait=new Map();if(!window.rabyAlpha)throw new Error('缺少封裝影片的功能');let id=0,ws=[];
    const u=URL.createObjectURL(new Blob([WS],{type:'text/javascript'}));for(let i=0;i<nW;i++){const w=new Worker(u);w.onmessage=e=>{const q=wait.get(e.data.id);wait.delete(e.data.id);if(q)e.data.err?q[1](new Error(e.data.err)):q[0](e.data.r);};w.onerror=()=>{for(const q of wait.values())q[1](new Error('編碼中斷'));wait.clear();};ws.push(w);}
    const run=bm=>{const p=new Promise((ok,no)=>{const k=++id;wait.set(k,[ok,no]);ws[k%nW].postMessage({id:k,bm,w:o.w,h:o.h,k:k444,a:al},[bm]);});p.catch(()=>{});return p;};
    try{return await rabyAlpha.mov({...o,enc:{tag:k444?'ap4h':'apch',name:k444?'Apple ProRes 4444':'Apple ProRes 422 HQ',depth:al?32:24,ahead:nW*2,snap:cv=>createImageBitmap(cv),run}});}finally{ws.forEach(w=>w.terminate());URL.revokeObjectURL(u);}}
  /* 大約多大（位元組） */const size=(w,h,fps,s,kind)=>Math.round((w+15>>4)*(h+15>>4)*(kind==='hq'?950:1500)/8*fps*s*.8);
  window.rabyProres={mov,size,_core:core};
})();
