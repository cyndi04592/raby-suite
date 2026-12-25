/* 大檔的聲音（v440）：以前要聲音就把整支影片讀進記憶體，超過 2GB 一定失敗（匯出沒聲音），超過 150MB 乾脆不畫波形。
   這裡自己拆 MP4／MOV／WAV，只讀聲音那幾塊，要哪一段就讀哪一段，檔案多大都一樣。
   rabyAud.open(file) → {dur,sr,ch,range(從幾秒,到幾秒)→AudioBuffer（48000）}；拆不開會丟錯，呼叫的人退回 decodeAudioData。
   rabyAud.decode(file)＝整支的聲音（大檔走這裡，小檔照舊整份解）；rabyAud.peaks(file,每段回報)＝每秒 40 格的波形和音量。
   認得：AAC、PCM（相機的 twos／sowt／lpcm／ipcm／in24／fl32…）、WAV（含超過 4GB 的 RF64）。 */
window.rabyAud=(function(){
  const BIG=100e6,OUT=48000,cache=new WeakMap();
  const u32=(d,o)=>d.getUint32(o),u64=(d,o)=>d.getUint32(o)*4294967296+d.getUint32(o+4),tag=(d,o)=>String.fromCharCode(d.getUint8(o),d.getUint8(o+1),d.getUint8(o+2),d.getUint8(o+3));
  const rd=async(b,a,z)=>new DataView(await b.slice(a,z).arrayBuffer());
  function kids(d,a,z){const r=[];while(a+8<=z){let n=u32(d,a),h=8;const t=tag(d,a+4);if(n===1){n=u64(d,a+8);h=16;}else if(n===0)n=z-a;if(n<h||a+n>z)break;r.push({t,a:a+h,z:a+n});a+=n;}return r;}
  const one=(d,b,...p)=>{let k=b;for(const t of p){if(!k)return null;k=kids(d,k.a,k.z).find(x=>x.t===t);}return k||null;};
  /* 把一串檔案位置讀回來：靠在一起的合併，一次最多 40 筆同時讀 */
  async function gather(file,list){const runs=[];let n=0;for(const[o,s]of list){const L=runs[runs.length-1];if(L&&o>=L.o&&o-(L.o+L.s)<65536&&o+s-L.o<8e6){L.it.push([o-L.o,s,n]);L.s=Math.max(L.s,o+s-L.o);}else runs.push({o,s,it:[[0,s,n]]});n+=s;}
    const out=new Uint8Array(n);let i=0;await Promise.all(Array.from({length:40},async()=>{while(i<runs.length){const r=runs[i++],u=new Uint8Array(await file.slice(r.o,r.o+r.s).arrayBuffer());for(const[a,s,p]of r.it)out.set(u.subarray(a,a+s),p);}}));return out;}
  /* 相機的 PCM → 每聲道 Float32（只取前兩聲道） */
  function pcm(u,f){const B=f.bits>>3,st=B*f.ch,N=Math.floor(u.length/st),C=Math.min(2,f.ch),out=[],d=new DataView(u.buffer,u.byteOffset,u.byteLength),le=f.le;
    for(let c=0;c<C;c++){const o=new Float32Array(N);let p=c*B;if(f.fl){if(B===8)for(let i=0;i<N;i++,p+=st)o[i]=d.getFloat64(p,le);else for(let i=0;i<N;i++,p+=st)o[i]=d.getFloat32(p,le);}
      else if(B===2)for(let i=0;i<N;i++,p+=st)o[i]=d.getInt16(p,le)/32768;
      else if(B===3)for(let i=0;i<N;i++,p+=st)o[i]=(le?(u[p]|u[p+1]<<8|u[p+2]<<16)<<8:(u[p+2]|u[p+1]<<8|u[p]<<16)<<8)/2147483648;
      else if(B===4)for(let i=0;i<N;i++,p+=st)o[i]=d.getInt32(p,le)/2147483648;
      else for(let i=0;i<N;i++,p+=st)o[i]=f.u8?(u[p]-128)/128:(u[p]<<24>>24)/128;
      out.push(o);}return out;}
  const mkBuf=(ch,n,sr)=>new AudioBuffer({length:Math.max(1,n),numberOfChannels:ch,sampleRate:sr});
  async function resample(b){if(b.sampleRate===OUT)return b;const oc=new OfflineAudioContext(b.numberOfChannels,Math.max(1,Math.round(b.duration*OUT)),OUT),s=oc.createBufferSource();s.buffer=b;s.connect(oc.destination);s.start();return oc.startRendering();}
  /* 從長一點的聲音裡切出剛好 [a,b) 秒（多出來的地方是無聲） */
  function cut(b,off,a,z){const n=Math.max(1,Math.round((z-a)*OUT)),o=mkBuf(b.numberOfChannels,n,OUT),s=Math.round((a-off)*OUT);for(let c=0;c<b.numberOfChannels;c++){const x=b.getChannelData(c);if(s>=0)o.copyToChannel(x.subarray(Math.min(x.length,s),Math.min(x.length,s+n)),c,0);else if(-s<n)o.copyToChannel(x.subarray(0,n+s),c,-s);}return o;}
  const PCMR={twos:{le:false},sowt:{le:true},in24:{le:false,bits:24},in32:{le:false,bits:32},fl32:{le:false,bits:32,fl:1},fl64:{le:false,bits:64,fl:1},'raw ':{u8:1,bits:8}};
  async function mp4(file){let o=0,d=null;while(o+8<=file.size){const h=await rd(file,o,Math.min(file.size,o+16));if(h.byteLength<8)break;let n=u32(h,0);const t=tag(h,4);if(n===1)n=u64(h,8);else if(n===0)n=file.size-o;if(n<8)break;if(!o&&!/^(ftyp|moov|mdat|wide|free|skip|pnot)$/.test(t))throw Error('不是 MP4');if(t==='moov'){if(n>2e8)throw Error('moov');d=await rd(file,o,o+n);break;}o+=n;}
    if(!d)throw Error('不是 MP4');const root={a:8,z:d.byteLength};if(kids(d,root.a,root.z).some(k=>k.t==='mvex'))throw Error('分段的 MP4');const mh=one(d,root,'mvhd'),mts=u32(d,mh.a+(d.getUint8(mh.a)===1?20:12));
    for(const tr of kids(d,root.a,root.z).filter(k=>k.t==='trak')){const hd=one(d,tr,'mdia','hdlr');if(!hd||tag(d,hd.a+8)!=='soun')continue;
      const md=one(d,tr,'mdia','mdhd'),ts=u32(d,md.a+(d.getUint8(md.a)===1?20:12)),st=one(d,tr,'mdia','minf','stbl'),sd=one(d,st,'stsd'),e=kids(d,sd.a+8,sd.z)[0];if(!e)continue;
      const ver=d.getUint16(e.a+8);let ch=d.getUint16(e.a+16),bits=d.getUint16(e.a+18),sr=u32(d,e.a+24)/65536,ex=28,f=null;if(ver===1)ex=44;else if(ver===2){ex=64;sr=d.getFloat64(e.a+32);ch=u32(d,e.a+40);bits=u32(d,e.a+48);}
      const sub=kids(d,e.a+ex,e.z);let aac=null;
      if(e.t==='mp4a'){let es=sub.find(k=>k.t==='esds');if(!es){const w=sub.find(k=>k.t==='wave');es=w&&kids(d,w.a,w.z).find(k=>k.t==='esds');}if(!es)throw Error('沒有 AAC 設定');
        let p=es.a+4,asc=null;const len=()=>{let v=0,b;do{b=d.getUint8(p++);v=v<<7|b&127;}while(b&128);return v;};
        while(p<es.z){const t=d.getUint8(p++),n=len();if(t===3){const fl=d.getUint8(p+2);p+=3+(fl&128?2:0)+(fl&64?1+d.getUint8(p+3):0)+(fl&32?2:0);}else if(t===4){if(d.getUint8(p)!==0x40)throw Error('不是 AAC');p+=13;}else if(t===5){asc=[d.getUint8(p),d.getUint8(p+1)];break;}else p+=n;}
        if(!asc)throw Error('沒有 AAC 設定');const aot=asc[0]>>3,fi=(asc[0]&7)<<1|asc[1]>>7,cc=asc[1]>>3&15;if(aot!==2||fi>12||!cc||cc>7)throw Error('特殊的 AAC');aac={fi,cc};sr=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350][fi];}
      else if(PCMR[e.t])f={ch,bits:bits||16,...PCMR[e.t]};
      else if(e.t==='lpcm'){const fl=ver===2?u32(d,e.a+52):0;f={ch,bits,fl:fl&1,le:!(fl&2)};}
      else if(e.t==='ipcm'||e.t==='fpcm'){const c=sub.find(k=>k.t==='pcmC');f={ch,bits:c?d.getUint8(c.a+5):bits,le:c?!!(d.getUint8(c.a+4)&1):false,fl:e.t==='fpcm'};}
      else throw Error('聲音格式 '+e.t);
      if(f&&f.le!=null){const w=sub.find(k=>k.t==='wave'),en=w&&kids(d,w.a,w.z).find(k=>k.t==='enda');if(en&&/^(in24|in32|fl32|fl64)$/.test(e.t))f.le=!!d.getUint16(en.a);}
      const g=t=>kids(d,st.a,st.z).find(k=>k.t===t),co=g('stco')||g('co64'),lg=co.t==='co64',nc=u32(d,co.a+4),sc=g('stsc'),M=u32(d,sc.a+4),per=[];let j=0;const cOff=new Float64Array(nc);
      for(let k=0;k<nc;k++){while(j+1<M&&u32(d,sc.a+8+(j+1)*12)<=k+1)j++;per.push(u32(d,sc.a+12+j*12));cOff[k]=lg?u64(d,co.a+8+k*8):u32(d,co.a+8+k*4);}
      let sh=0,mt=0;{const el=one(d,tr,'edts','elst');if(el){const v=d.getUint8(el.a),n=u32(d,el.a+4);let p=el.a+8,seen=0;for(let i=0;i<n;i++){const du=v?u64(d,p):u32(d,p),s=v?(d.getInt32(p+8)===-1?-1:u64(d,p+8)):d.getInt32(p+4);p+=v?20:12;if(s===-1){if(!seen)sh+=du/mts;}else{if(seen)throw Error('剪接過的時間表');seen=1;mt=s;}}}}
      const base=sh-mt/ts;
      if(f){const bpf=f.ch*f.bits/8,fr=new Float64Array(nc+1);for(let k=0;k<nc;k++)fr[k+1]=fr[k]+per[k];
        return{file,sr,ch:Math.min(2,f.ch),dur:fr[nc]/sr+base,kind:e.t,async raw(a,z){let i0=Math.max(0,Math.floor(a-base-.02)*sr),i1=Math.min(fr[nc],Math.ceil((z-base)*sr)+1);if(i1<=i0)return null;let k=bs(fr,i0);const L=[];for(;k<nc&&fr[k]<i1;k++){const s=Math.max(i0,fr[k]),t=Math.min(i1,fr[k+1]);L.push([cOff[k]+(s-fr[k])*bpf,(t-s)*bpf]);}
          const cs=pcm(await gather(file,L),f),b=mkBuf(cs.length,cs[0].length,sr);cs.forEach((c,i)=>b.copyToChannel(c,i));return{b:await resample(b),off:i0/sr+base};}};}
      const sz=g('stsz'),fix=u32(d,sz.a+4),N=u32(d,sz.a+8),off=new Float64Array(N),size=new Uint32Array(N);for(let k=0,i=0;k<nc;k++){let p=cOff[k];for(let q=per[k];q>0&&i<N;q--){size[i]=fix||u32(d,sz.a+12+i*4);off[i]=p;p+=size[i++];}}
      const {fi,cc}=aac,FR=1024/sr;
      return{file,sr,ch:Math.min(2,cc),dur:N*FR+base,kind:'aac',async raw(a,z){const s0=Math.floor((a-base)/FR)-3,i0=Math.max(0,s0),i1=Math.min(N,Math.ceil((z-base)/FR)+2);if(i1<=i0)return null;const L=[];let tot=0;for(let i=i0;i<i1;i++){L.push([off[i],size[i]]);tot+=size[i]+7;}
        const u=await gather(file,L),o=new Uint8Array(tot);let p=0,q=0;for(let i=i0;i<i1;i++){const n=size[i],m=n+7;o[q]=0xFF;o[q+1]=0xF1;o[q+2]=1<<6|fi<<2|cc>>2;o[q+3]=(cc&3)<<6|m>>11;o[q+4]=m>>3&255;o[q+5]=(m&7)<<5|31;o[q+6]=0xFC;o.set(u.subarray(p,p+n),q+7);p+=n;q+=m;}
        const b=await new OfflineAudioContext(2,1,OUT).decodeAudioData(o.buffer);return{b,off:i0*FR+base};}};}
    throw Error('沒有聲音');}
  async function wav(file){const h=await rd(file,0,Math.min(file.size,1048576));const T=tag(h,0);if((T!=='RIFF'&&T!=='RF64')||tag(h,8)!=='WAVE')throw Error('不是 WAV');let o=12,f=null,big=0;while(o+8<=h.byteLength){const t=tag(h,o);let n=h.getUint32(o+4,true);if(t==='ds64')big=h.getUint32(o+16,true)+h.getUint32(o+20,true)*4294967296;
      if(t==='fmt '){let k=h.getUint16(o+8,true);if(k===0xFFFE)k=h.getUint16(o+32,true);if(k!==1&&k!==3)throw Error('WAV 格式');f={ch:h.getUint16(o+10,true),sr:h.getUint32(o+12,true),bits:h.getUint16(o+22,true),fl:k===3,le:true};f.u8=f.bits===8;}
      if(t==='data'){if(!f)throw Error('WAV');if(n===0xFFFFFFFF)n=big||file.size-o-8;n=Math.min(n,file.size-o-8);const bpf=f.ch*f.bits/8,N=Math.floor(n/bpf),D=o+8;return{file,sr:f.sr,ch:Math.min(2,f.ch),dur:N/f.sr,kind:'wav',async raw(a,z){const i0=Math.max(0,Math.floor(a-.02)*f.sr),i1=Math.min(N,Math.ceil(z*f.sr)+1);if(i1<=i0)return null;const cs=pcm(new Uint8Array(await file.slice(D+i0*bpf,D+i1*bpf).arrayBuffer()),f),b=mkBuf(cs.length,cs[0].length,f.sr);cs.forEach((c,i)=>b.copyToChannel(c,i));return{b:await resample(b),off:i0/f.sr};}};}
      o+=8+n+(n&1);}throw Error('WAV');}
  const bs=(a,v)=>{let l=0,r=a.length-1,k=0;while(l<=r){const m=l+r>>1;if(a[m]<=v){k=m;l=m+1;}else r=m-1;}return k;};
  function open(file){let p=cache.get(file);if(!p){p=(async()=>{const h=await rd(file,0,12),R=/^(RIFF|RF64)$/.test(tag(h,0))?await wav(file):await mp4(file);R.range=async(a,z)=>{a=Math.max(0,a);const r=await R.raw(a,z);return r?cut(r.b,r.off,a,z):mkBuf(R.ch,Math.max(1,Math.round((z-a)*OUT)),OUT);};return R;})();cache.set(file,p);}return p;}
  async function decode(file){if(file.size>BIG){let R=null;try{R=await open(file);}catch(e){if(/沒有聲音/.test(e.message))throw e;}
      if(R){if(R.dur*OUT*R.ch*4>1.9e9)throw Error('這支聲音超過一個多小時，要整支處理會塞爆記憶體，請先切短');const o=mkBuf(R.ch,Math.ceil(R.dur*OUT),OUT);for(let t=0;t<R.dur;t+=30){const b=await R.range(t,Math.min(R.dur,t+30));for(let c=0;c<R.ch;c++)o.copyToChannel(b.getChannelData(Math.min(c,b.numberOfChannels-1)),c,Math.round(t*OUT));}return o;}}
    return new OfflineAudioContext(2,1,OUT).decodeAudioData(await file.arrayBuffer());}
  /* 波形：每秒 40 格的最大值和平均音量，30 秒一段慢慢讀 */
  async function peaks(file,on,stop){const R=await open(file),st=OUT/40,n=Math.floor(R.dur*40),pk=new Float32Array(n),rm=new Float32Array(n);for(let t=0;t<R.dur;t+=30){if(stop&&stop())return null;const x=(await R.range(t,Math.min(R.dur,t+30))).getChannelData(0),k=Math.round(t*40);
      for(let i=0;i<1200&&k+i<n;i++){let mx=0,sq=0,c=0;for(let j=i*st,e=Math.min(x.length,j+st);j<e;j+=6){const v=Math.abs(x[j]);if(v>mx)mx=v;sq+=v*v;c++;}pk[k+i]=mx;rm[k+i]=Math.sqrt(sq/(c||1));}
      if(on)on(Math.min(1,(t+30)/R.dur),pk,rm);await new Promise(r=>setTimeout(r,0));}return{pk,rm,dur:R.dur};}
  /* WSOLA：frame 40 毫秒、輸出每次前進半個 frame，輸入照速度前進，在 ±12 毫秒內找跟「上一段自然接下去」最像的位置（先在 1/4 取樣找，再細修） */
  /* speed 可以是函式：輸出第幾個點 → 對到輸入第幾個點（變速曲線用，v514），這時要給 outN */function stretch(chs,sr,speed,outN){const fn=typeof speed==='function'?speed:null;const N=Math.round(sr*.04)&~1,H=N/2,D=Math.round(sr*.012),len=chs[0].length,outLen=fn?outN:Math.max(1,Math.floor(len/speed)),out=chs.map(()=>new Float32Array(outLen+N)),wsum=new Float32Array(outLen+N);
    const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/N);
    const mono=new Float32Array(len);for(const c of chs)for(let i=0;i<len;i++)mono[i]+=c[i]/chs.length;
    let prev=0;for(let o=0,k=0;o<outLen;o+=H,k++){const nom=Math.round(fn?fn(k*H):k*H*speed);let pos=nom;if(fn&&(nom<-N||nom>=len)){prev=Math.max(0,Math.min(len-1,nom));for(let i=0;i<N;i++)wsum[o+i]+=win[i];continue;}
      if(k>0){const tgt=prev+H;let best=-Infinity,bp=nom;const corr=(p,st)=>{let s=0;for(let i=0;i<H;i+=st){const a=tgt+i,b=p+i;if(a>=len||b>=len||b<0)break;s+=mono[a]*mono[b];}return s;};
        for(let d=-D;d<=D;d+=4){const p=nom+d;if(p<0||p+N>len)continue;const s=corr(p,4);if(s>best){best=s;bp=p;}}for(let d=-3;d<=3;d++){const p=bp+d;if(p<0||p+N>len)continue;const s=corr(p,1);if(s>best){best=s;bp=p;}}pos=bp;}
      pos=Math.max(0,Math.min(len-1,pos));for(let ci=0;ci<chs.length;ci++){const src=chs[ci],dst=out[ci];for(let i=0;i<N;i++){const j=pos+i;if(j>=len)break;dst[o+i]+=src[j]*win[i];}}for(let i=0;i<N;i++)wsum[o+i]+=win[i];prev=pos;}
    for(let ci=0;ci<out.length;ci++){const d=out[ci];for(let i=0;i<outLen;i++)if(wsum[i]>1e-3)d[i]/=wsum[i];}return out.map(d=>d.subarray(0,outLen));}
  return{open,decode,peaks,stretch,BIG};
})();
