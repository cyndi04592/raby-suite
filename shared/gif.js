/* GIF 動圖編碼器：自己寫的，不用任何套件。
   用法：const g=rabyGif.create(w,h,{fps:12,loop:0});  g.addFrame(imageData 或 RGBA 陣列);  const blob=g.finish();
   做法：每一格自己挑 255 種顏色（中位數切割），沒變的地方用透明、只存有變動的方框，檔案才不會太大。
   限制：GIF 本來就只有 256 色、沒有聲音；顏色漸層多的畫面會有一點色階。 */
(function(){
  /* 中位數切割：先把顏色縮成 32×32×32 格，再一直把最大的盒子從中間切開 */
  function palette(px,n,skip){
    const cnt=new Uint32Array(32768),sr=new Float64Array(32768),sg=new Float64Array(32768),sb=new Float64Array(32768);
    for(let i=0;i<px.length;i+=4*skip){const r=px[i],g=px[i+1],b=px[i+2],k=((r>>3)<<10)|((g>>3)<<5)|(b>>3);cnt[k]++;sr[k]+=r;sg[k]+=g;sb[k]+=b;}
    const bins=[];for(let k=0;k<32768;k++)if(cnt[k])bins.push(k);
    const boxes=[{a:0,b:bins.length}];
    const ch=(k,c)=>c===0?k>>10:c===1?(k>>5)&31:k&31;
    const info=bx=>{let lo=[31,31,31],hi=[0,0,0],w=0;for(let i=bx.a;i<bx.b;i++){const k=bins[i];w+=cnt[k];for(let c=0;c<3;c++){const v=ch(k,c);if(v<lo[c])lo[c]=v;if(v>hi[c])hi[c]=v;}}
      const rg=[hi[0]-lo[0],hi[1]-lo[1]*1.15,hi[2]-lo[2]*0.85];let c=0;if(rg[1]>rg[c])c=1;if(rg[2]>rg[c])c=2;bx.c=c;bx.w=w;bx.score=(hi[c]-lo[c])*Math.sqrt(w);bx.can=bx.b-bx.a>1;};
    info(boxes[0]);
    while(boxes.length<n){let best=null;for(const bx of boxes)if(bx.can&&(!best||bx.score>best.score))best=bx;if(!best||best.score<=0)break;
      const c=best.c,arr=bins.slice(best.a,best.b).sort((x,y)=>ch(x,c)-ch(y,c));for(let i=0;i<arr.length;i++)bins[best.a+i]=arr[i];
      let half=best.w/2,acc=0,m=best.a;for(;m<best.b-1;m++){acc+=cnt[bins[m]];if(acc>=half)break;}m=Math.min(best.b-1,Math.max(best.a+1,m+1));
      const nb={a:m,b:best.b};best.b=m;info(best);info(nb);boxes.push(nb);}
    const pal=[];for(const bx of boxes){let w=0,r=0,g=0,b=0;for(let i=bx.a;i<bx.b;i++){const k=bins[i];w+=cnt[k];r+=sr[k];g+=sg[k];b+=sb[k];}if(w)pal.push([Math.round(r/w),Math.round(g/w),Math.round(b/w)]);}
    if(!pal.length)pal.push([0,0,0]);
    /* 每個 32 階的格子先算好最接近的顏色 */
    const map=new Int16Array(32768).fill(-1);
    for(const k of bins){const r=((k>>10)<<3)+4,g=(((k>>5)&31)<<3)+4,b=((k&31)<<3)+4;let bi=0,bd=1e9;for(let j=0;j<pal.length;j++){const p=pal[j],d=(p[0]-r)*(p[0]-r)*3+(p[1]-g)*(p[1]-g)*4+(p[2]-b)*(p[2]-b)*2;if(d<bd){bd=d;bi=j;}}map[k]=bi;}
    return{pal,map};
  }
  function nearest(pal,r,g,b){let bi=0,bd=1e9;for(let j=0;j<pal.length;j++){const p=pal[j],d=(p[0]-r)*(p[0]-r)*3+(p[1]-g)*(p[1]-g)*4+(p[2]-b)*(p[2]-b)*2;if(d<bd){bd=d;bi=j;}}return bi;}

  /* 可以一直長大的位元組陣列 */
  function Bytes(){let b=new Uint8Array(1<<16),n=0;const need=k=>{if(n+k>b.length){const c=new Uint8Array(Math.max(b.length*2,n+k));c.set(b.subarray(0,n));b=c;}};
    return{byte(v){need(1);b[n++]=v;},word(v){need(2);b[n++]=v&255;b[n++]=(v>>8)&255;},arr(a){need(a.length);b.set(a,n);n+=a.length;},str(s){for(let i=0;i<s.length;i++)this.byte(s.charCodeAt(i));},get(){return b.subarray(0,n);},get length(){return n;}};}

  /* GIF 用的 LZW 壓縮（最小碼長 8） */
  const TAB=new Int32Array(4096*256),STAMP=new Int32Array(4096*256);let gen=1;
  function lzw(idx,out){
    const MIN=8,CLEAR=256,EOI=257;out.byte(MIN);
    let cur=0,curBits=0,blk=new Uint8Array(255),bn=0;
    const flushBlk=()=>{if(bn){out.byte(bn);out.arr(blk.subarray(0,bn));bn=0;}};
    let size=MIN+1,next=EOI+1;
    const emit=c=>{cur|=c<<curBits;curBits+=size;while(curBits>=8){blk[bn++]=cur&255;if(bn===255)flushBlk();cur>>>=8;curBits-=8;}};
    gen++;emit(CLEAR);
    let pre=idx[0];
    for(let i=1;i<idx.length;i++){const k=idx[i],h=(pre<<8)|k;
      if(STAMP[h]===gen){pre=TAB[h];continue;}
      emit(pre);
      if(next<4096){STAMP[h]=gen;TAB[h]=next++;if(next>(1<<size)&&size<12)size++;}
      else{emit(CLEAR);gen++;size=MIN+1;next=EOI+1;}
      pre=k;}
    emit(pre);emit(EOI);if(curBits>0){blk[bn++]=cur&255;if(bn===255)flushBlk();}flushBlk();out.byte(0);
  }

  function create(w,h,o){
    o=o||{};const fps=Math.max(1,Math.min(50,o.fps||12)),out=Bytes();
    out.str('GIF89a');out.word(w);out.word(h);out.byte(0);out.byte(0);out.byte(0);
    out.byte(0x21);out.byte(0xff);out.byte(11);out.str('NETSCAPE2.0');out.byte(3);out.byte(1);out.word(o.loop==null?0:o.loop);out.byte(0);
    const prev=new Uint8Array(w*h*3);let frames=0,first=true;const TH=o.still==null?6:o.still;
    function addFrame(src,dl){
      const px=src.data||src;if(px.length<w*h*4)throw new Error('影格大小不對');
      /* 找出跟上一格不一樣的方框 */
      let x0=0,y0=0,x1=w-1,y1=h-1;
      if(!first){x0=w;y0=h;x1=-1;y1=-1;for(let y=0;y<h;y++){let row=y*w;for(let x=0;x<w;x++){const i=(row+x)*4,j=(row+x)*3;if(Math.abs(px[i]-prev[j])>TH||Math.abs(px[i+1]-prev[j+1])>TH||Math.abs(px[i+2]-prev[j+2])>TH){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}}
        if(x1<0){x0=y0=0;x1=y1=0;}}
      const bw=x1-x0+1,bh=y1-y0+1,sub=new Uint8Array(bw*bh*4);
      for(let y=0;y<bh;y++)sub.set(px.subarray(((y0+y)*w+x0)*4,((y0+y)*w+x0+bw)*4),y*bw*4);
      const{pal,map}=palette(sub,first?256:255,bw*bh>200000?2:1),T=first?-1:pal.length;
      const idx=new Uint8Array(bw*bh);
      for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const i=(y*bw+x)*4,gx=x0+x,gy=y0+y,j=(gy*w+gx)*3,r=sub[i],g=sub[i+1],b=sub[i+2];
        if(T>=0&&Math.abs(r-prev[j])<=TH&&Math.abs(g-prev[j+1])<=TH&&Math.abs(b-prev[j+2])<=TH){idx[y*bw+x]=T;continue;}
        let c=map[((r>>3)<<10)|((g>>3)<<5)|(b>>3)];if(c<0)c=nearest(pal,r,g,b);idx[y*bw+x]=c;const p=pal[c];prev[j]=p[0];prev[j+1]=p[1];prev[j+2]=p[2];}
      const delay=dl!=null?Math.round(dl):Math.round((frames+1)*100/fps)-Math.round(frames*100/fps);
      out.byte(0x21);out.byte(0xf9);out.byte(4);out.byte((1<<2)|(T>=0?1:0));out.word(Math.max(2,delay));out.byte(T>=0?T:0);out.byte(0);
      out.byte(0x2c);out.word(x0);out.word(y0);out.word(bw);out.word(bh);out.byte(0x80|7);
      const ct=new Uint8Array(768);pal.forEach((p,i)=>{ct[i*3]=p[0];ct[i*3+1]=p[1];ct[i*3+2]=p[2];});out.arr(ct);
      lzw(idx,out);frames++;first=false;
    }
    function finish(){out.byte(0x3b);return new Blob([out.get().slice()],{type:'image/gif'});}
    return{addFrame,finish,get size(){return out.length;},get frames(){return frames;}};
  }
  window.rabyGif={create};
})();
