/* 快速匯出 MP4：用瀏覽器內建的 WebCodecs 編碼（H.264 影像 + AAC 聲音；不能編 AAC 的瀏覽器改用 Opus 聲音），
   MP4 封裝是自己寫的，不用任何套件。一格一格算，不用等影片播完，通常比實際長度快。
   用法：await rabyFast.encode({canvas,w,h,fps,bitrate,duration,audio,renderFrame,onProgress,cancelled})
   不支援時 rabyFast.check() 會回傳原因，呼叫的工具要退回舊的錄影方式。 */
(function(){
  const enc=new TextEncoder();
  const cat=(ps)=>{let n=0;ps.forEach(p=>n+=p.length);const b=new Uint8Array(n);let o=0;ps.forEach(p=>{b.set(p,o);o+=p.length;});return b;};
  const box=(type,...parts)=>{const ps=parts.map(p=>p instanceof Uint8Array?p:Uint8Array.from(p));let n=8;ps.forEach(p=>n+=p.length);const b=new Uint8Array(n),dv=new DataView(b.buffer);dv.setUint32(0,n);for(let i=0;i<4;i++)b[4+i]=type.charCodeAt(i);let o=8;ps.forEach(p=>{b.set(p,o);o+=p.length;});return b;};
  const u32=(...v)=>{const b=new Uint8Array(v.length*4),dv=new DataView(b.buffer);v.forEach((x,i)=>dv.setUint32(i*4,x>>>0));return b;};
  const u32a=a=>{const b=new Uint8Array(a.length*4),dv=new DataView(b.buffer);for(let i=0;i<a.length;i++)dv.setUint32(i*4,a[i]>>>0);return b;};
  const u16=(...v)=>{const b=new Uint8Array(v.length*2),dv=new DataView(b.buffer);v.forEach((x,i)=>dv.setUint16(i*2,x&0xffff));return b;};
  const full=(type,ver,flags,...parts)=>box(type,u32(((ver<<24)|flags)>>>0),...parts);
  const str=s=>enc.encode(s);
  const MATRIX=u32(0x00010000,0,0,0,0x00010000,0,0,0,0x40000000);
  const zeros=n=>new Uint8Array(n);

  /* 把一串時間間隔壓成 stts 用的「(數量, 間隔)」 */
  function rle(deltas){const out=[];let last=null,n=0;for(const d of deltas){if(d===last)n++;else{if(n)out.push([n,last]);last=d;n=1;}}if(n)out.push([n,last]);return out;}

  function trackBoxes(t,id,movieMs,big){
    const durMedia=t.dts.length?(t.dts[t.dts.length-1]+t.lastDelta):0;
    const tkhd=full('tkhd',0,3,u32(0,0,id,0,Math.round(durMedia/t.ts*1000)),zeros(8),u16(0,0,t.kind==='a'?0x0100:0,0),MATRIX,u32(t.kind==='v'?t.w*65536:0,t.kind==='v'?t.h*65536:0));
    const mdhd=full('mdhd',0,0,u32(0,0,t.ts,durMedia),u16(0x55c4,0));
    const hdlr=full('hdlr',0,0,u32(0),str(t.kind==='v'?'vide':'soun'),u32(0,0,0),Uint8Array.from([0]));
    const dinf=box('dinf',full('dref',0,0,u32(1),full('url ',0,1)));
    let entry;
    if(t.kind==='v'){
      entry=box('avc1',zeros(6),u16(1),zeros(16),u16(t.w,t.h),u32(0x00480000,0x00480000,0),u16(1),zeros(32),u16(0x18,0xffff),box('avcC',t.desc));
    }else if(t.opus){
      /* Opus 放進 MP4 的標準寫法（dOps）：版本 0、聲道數、預先略過的樣本數、原始取樣率、音量 0、聲道對應 0 */
      const d=new Uint8Array(11),dv=new DataView(d.buffer);d[0]=0;d[1]=t.ch;dv.setUint16(2,t.preSkip);dv.setUint32(4,t.ts);dv.setInt16(8,0);d[10]=0;
      entry=box('Opus',zeros(6),u16(1),zeros(8),u16(t.ch,16,0,0),u32(t.ts*65536),box('dOps',d));
    }else{
      const asc=t.desc,dsi=cat([Uint8Array.from([0x05,asc.length]),asc]);
      const dcd=cat([Uint8Array.from([0x04,13+dsi.length,0x40,0x15,0,0,0]),u32(t.bitrate,t.bitrate),dsi]);
      const sl=Uint8Array.from([0x06,1,2]);
      const esd=cat([Uint8Array.from([0x03,3+dcd.length+sl.length,0,0,0]),dcd,sl]);
      entry=box('mp4a',zeros(6),u16(1),zeros(8),u16(t.ch,16,0,0),u32(t.ts*65536),full('esds',0,0,esd));
    }
    const stsd=full('stsd',0,0,u32(1),entry);
    const st=rle(t.dts.map((d,i)=>(i+1<t.dts.length?t.dts[i+1]-d:t.lastDelta)));
    const stts=full('stts',0,0,u32(st.length),u32a(st.flat()));
    const parts=[stsd,stts];
    if(t.cts.some(v=>v!==0)){const cr=rle(t.cts);parts.push(full('ctts',0,0,u32(cr.length),u32a(cr.flat())));}
    if(t.kind==='v'){const ks=[];t.key.forEach((k,i)=>{if(k)ks.push(i+1);});parts.push(full('stss',0,0,u32(ks.length),u32a(ks)));}
    /* 每 per 個樣本一個 chunk，最後一個可能比較少 */
    const per=t.per,nch=Math.ceil(t.sizes.length/per),rest=t.sizes.length-(nch-1)*per;
    const sc=[[1,per,1]];if(nch===1)sc[0]=[1,rest,1];else if(rest!==per)sc.push([nch,rest,1]);
    parts.push(full('stsc',0,0,u32(sc.length),u32a(sc.flat())));
    parts.push(full('stsz',0,0,u32(0,t.sizes.length),u32a(t.sizes)));
    if(big){const b=new Uint8Array(nch*8),dv=new DataView(b.buffer);t.chunkOff.forEach((o,i)=>{dv.setUint32(i*8,Math.floor(o/4294967296));dv.setUint32(i*8+4,o%4294967296);});parts.push(full('co64',0,0,u32(nch),b));}else parts.push(full('stco',0,0,u32(nch),u32a(t.chunkOff)));
    const minf=box('minf',t.kind==='v'?full('vmhd',0,1,u16(0,0,0,0)):full('smhd',0,0,u16(0,0)),dinf,box('stbl',...parts));
    return box('trak',tkhd,box('mdia',mdhd,hdlr,minf));
  }

  /* 把影像、聲音的樣本排成一秒一份交錯放進 mdat，再寫出整個 MP4 */
  function buildMP4(V,A){
    /* V 沒有＝只有聲音的 .m4a（v513） */const tracks=V?[V]:[];if(A)tracks.push(A);
    for(const t of tracks){t.sizes=t.samples.map(s=>s.length??s.size);t.lastDelta=t.lastDelta||(t.dts.length>1?t.dts[t.dts.length-1]-t.dts[t.dts.length-2]:1);}
    if(V)V.per=Math.max(1,Math.round(V.fpsInt));A&&(A.per=Math.max(1,Math.round(A.ts/(A.opus?960:1024))));
    const ftyp=box('ftyp',str(V?'isom':'M4A '),u32(512),...(V?[]:[str('M4A ')]),str('isom'),str('iso2'),str('avc1'),str('mp41'));
    const order=[];const nv=V?Math.ceil(V.samples.length/V.per):0,na=A?Math.ceil(A.samples.length/A.per):0;
    for(let i=0;i<Math.max(nv,na);i++){if(i<nv)order.push([V,i]);if(A&&i<na)order.push([A,i]);}
    const sizeOfChunk=(t,i)=>{let n=0;for(let k=i*t.per;k<Math.min(t.sizes.length,(i+1)*t.per);k++)n+=t.sizes[k];return n;};
    const mk=(base)=>{let o=base;tracks.forEach(t=>t.chunkOff=[]);for(const [t,i] of order){t.chunkOff.push(o);o+=sizeOfChunk(t,i);}return o;};
    /* v440：檔案超過 4GB 時位置要用 64 位元寫 */
    let total=0;for(const [t,i] of order)total+=sizeOfChunk(t,i);const big=total>4.2e9;
    const mvMs=Math.max(...tracks.map(t=>Math.round((t.dts[t.dts.length-1]+t.lastDelta)/t.ts*1000)));
    const moovFor=()=>box('moov',full('mvhd',0,0,u32(0,0,1000,mvMs,0x00010000),u16(0x0100,0),zeros(8),MATRIX,zeros(24),u32(tracks.length+1)),...tracks.map((t,i)=>trackBoxes(t,i+1,mvMs,big)));
    mk(0);let moov=moovFor();const head=ftyp.length+moov.length;mk(head+(big?16:8));moov=moovFor();
    const mdatHead=new Uint8Array(big?16:8),dv=new DataView(mdatHead.buffer);dv.setUint32(0,big?1:total+8);mdatHead.set(str('mdat'),4);if(big){dv.setUint32(8,Math.floor((total+16)/4294967296));dv.setUint32(12,(total+16)%4294967296);}
    const parts=[ftyp,moov,mdatHead];
    for(const [t,i] of order)for(let k=i*t.per;k<Math.min(t.sizes.length,(i+1)*t.per);k++)parts.push(t.samples[k]);
    return new Blob(parts,{type:V?'video/mp4':'audio/mp4'});
  }

  const CODECS=(w,h)=>(w*h>2100000)?['avc1.640033','avc1.4d0033','avc1.640032']:['avc1.640028','avc1.4d0028','avc1.42E01F'];
  async function pickVideo(w,h,fps,bitrate){
    if(typeof VideoEncoder==='undefined')return null;
    for(const codec of CODECS(w,h)){const cfg={codec,width:w,height:h,bitrate,framerate:fps,avc:{format:'avc'},latencyMode:'quality'};try{const r=await VideoEncoder.isConfigSupported(cfg);if(r&&r.supported)return r.config||cfg;}catch(e){}}
    return null;
  }
  /* 先試 AAC（最通用）；不行再試 Opus（Linux 版 Chrome 常常沒有 AAC 編碼器）。回傳 {cfg,opus} */
  async function pickAudio(sr,ch,bitrate,noOpus){
    if(typeof AudioEncoder==='undefined')return null;
    const tries=[[{codec:'mp4a.40.2',sampleRate:sr,numberOfChannels:ch,bitrate},false]];if(!noOpus&&sr===48000)tries.push([{codec:'opus',sampleRate:sr,numberOfChannels:ch,bitrate:Math.min(bitrate,160000)},true]);
    for(const[cfg,opus]of tries){try{const r=await AudioEncoder.isConfigSupported(cfg);if(r&&r.supported)return{cfg:r.config||cfg,opus};}catch(e){}}return null;
  }
  /* 這個瀏覽器能不能用快速匯出。回傳 {why（不能用的原因，空字串＝可以）, audio（'aac'、'opus' 或 ''）} */
  async function check(w,h,fps,bitrate,needAudio){
    if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined')return{why:'這個瀏覽器沒有 WebCodecs',audio:''};
    if(!await pickVideo(w&~1,h&~1,fps,bitrate))return{why:'這個瀏覽器不能編 H.264 影像',audio:''};
    if(!needAudio)return{why:'',audio:''};
    const a=await pickAudio(48000,2,192000);if(!a)return{why:'這個瀏覽器不能編 AAC 也不能編 Opus 聲音',audio:''};
    return{why:'',audio:a.opus?'opus':'aac'};
  }

  /* 聲音編成 AAC（沒有才用 Opus），回傳可以放進 MP4 的聲音軌 */
  async function encAudio(ab,o){
      const sr=ab.sampleRate,ch=Math.min(2,ab.numberOfChannels),pk=await pickAudio(sr,ch,(o.kbps||192)*1000,o.noOpus);
      if(!pk)throw new Error('這個瀏覽器不能編 AAC 也不能編 Opus 聲音');
      const acfg=pk.cfg;
      const A={kind:'a',ts:sr,ch,samples:[],dts:[],cts:[],key:[],desc:null,bitrate:(o.kbps||192)*1000,lastDelta:pk.opus?960:1024,opus:pk.opus,preSkip:312};
      let aerr=null;const achunks=[];
      const aenc=new AudioEncoder({output:(c,m)=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);achunks.push({b,ts:c.timestamp,du:c.duration});if(m&&m.decoderConfig&&m.decoderConfig.description&&!A.desc){const d=m.decoderConfig.description;A.desc=new Uint8Array(d instanceof ArrayBuffer?d:d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));}},error:e=>{aerr=e;}});
      aenc.configure(acfg);
      const total=ab.length,blk=sr;const chans=[];for(let c=0;c<ch;c++)chans.push(ab.getChannelData(c));
      for(let p=0;p<total;p+=blk){
        if(o.cancelled&&o.cancelled())throw new Error('cancel');
        const n=Math.min(blk,total-p),data=new Float32Array(n*ch);for(let c=0;c<ch;c++)data.set(chans[c].subarray(p,p+n),c*n);
        const ad=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:n,numberOfChannels:ch,timestamp:Math.round(p*1e6/sr),data});
        aenc.encode(ad);ad.close();
        while(aenc.encodeQueueSize>8){await new Promise(r=>setTimeout(r,3));}
        if(aerr)throw aerr;if(o.onP)o.onP(p/total);
      }
      await aenc.flush();aenc.close();if(aerr)throw aerr;
      if(A.opus){/* 編碼器給的設定資料是 OpusHead（小端序），第 10、11 位元組是預先略過的樣本數 */
        if(A.desc&&A.desc.length>=12&&String.fromCharCode(...A.desc.subarray(0,8))==='OpusHead')A.preSkip=A.desc[10]|(A.desc[11]<<8);
        let t=0;achunks.forEach(c=>{const d=c.du?Math.round(c.du*sr/1e6):960;A.samples.push(c.b);A.dts.push(t);A.cts.push(0);A.key.push(true);t+=d;A.lastDelta=d;});
      }else{
      if(!A.desc){/* 沒給設定資料時，自己用 AAC-LC 的標準寫法算：類型 2、取樣率代號、聲道數 */
        const rates=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350],ix=rates.indexOf(sr);
        if(ix<0)throw new Error('聲音取樣率不支援');A.desc=Uint8Array.from([(2<<3)|(ix>>1),((ix&1)<<7)|(ch<<3)]);}
      achunks.forEach((c,i)=>{A.samples.push(c.b);A.dts.push(i*1024);A.cts.push(0);A.key.push(true);});
      }
      return A;}
  /* 只有聲音的 .m4a（v513） */
  async function audioFile(ab,o={}){const A=await encAudio(ab,{...o,onP:o.onProgress});const b=buildMP4(null,A);b.audioCodec=A.opus?'opus':'aac';return b;}

  async function encode(o){
    const W=o.w&~1,H=o.h&~1,fps=o.fps,N=Math.max(1,Math.round(o.duration*fps));
    const vcfg=await pickVideo(W,H,fps,o.bitrate);if(!vcfg)throw new Error('這個瀏覽器不能編 H.264 影像');
    const TS=Number.isInteger(fps)?90000:Math.round(fps*1001);/* 29.97 這種用 30000／1001，每一格才會剛好一樣長 */const V={kind:'v',ts:TS,w:W,h:H,fpsInt:fps,samples:[],dts:[],cts:[],key:[],desc:null};
    const vchunks=[];let verr=null;
    /* v440：編好的畫面每滿 48MB 就交給瀏覽器存到硬碟，長片、4K 匯出才不會越做越吃記憶體 */
    let spB=0,spI=0;const spill=()=>{const a=vchunks.slice(spI);if(!a.length)return;const B=new Blob(a.map(c=>c.b));let p=0;for(const c of a){const n=c.b.length;c.b=B.slice(p,p+n);p+=n;}spI=vchunks.length;spB=0;};
    const venc=new VideoEncoder({output:(c,m)=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);vchunks.push({b,ts:c.timestamp,key:c.type==='key'});spB+=b.length;if(spB>5e7)spill();if(m&&m.decoderConfig&&m.decoderConfig.description&&!V.desc){const d=m.decoderConfig.description;V.desc=new Uint8Array(d instanceof ArrayBuffer?d:d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));}},error:e=>{verr=e;}});
    venc.configure(vcfg);
    let tmp=null,tctx=null;if(o.canvas.width!==W||o.canvas.height!==H){tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;tctx=tmp.getContext('2d');}
    const step=Math.round(1e6/fps);
    for(let i=0;i<N;i++){
      if(o.cancelled&&o.cancelled())throw new Error('cancel');
      if(verr)throw verr;
      await o.renderFrame(i,i/fps);
      let src=o.canvas;if(tmp){tctx.drawImage(o.canvas,0,0);src=tmp;}
      const vf=new VideoFrame(src,{timestamp:Math.round(i*1e6/fps),duration:step});
      venc.encode(vf,{keyFrame:i%Math.round(fps*2)===0});vf.close();
      while(venc.encodeQueueSize>8){await new Promise(r=>setTimeout(r,3));if(verr)throw verr;}
      if(o.onProgress&&i%3===0)o.onProgress(i/N*(o.audio?.92:.97));
    }
    await venc.flush();venc.close();if(verr)throw verr;
    if(!V.desc)throw new Error('編碼器沒有給 H.264 設定資料');
    vchunks.forEach((c,i)=>{V.samples.push(c.b);V.dts.push(Math.round(i*TS/fps));V.cts.push(Math.max(0,Math.round(Math.round(c.ts*fps/1e6)*TS/fps)-Math.round(i*TS/fps)));V.key.push(c.key);});
    V.lastDelta=Math.round(TS/fps);
    /* 聲音 */
    let A=null;
    if(o.audio){
      A=await encAudio(o.audio,{cancelled:o.cancelled,noOpus:o.noOpus,onP:p=>o.onProgress&&o.onProgress(.92+.07*p)});
    }
    if(o.onProgress)o.onProgress(.995);
    const blob=buildMP4(V,A&&A.samples.length?A:null);blob.audioCodec=A&&A.samples.length?(A.opus?'opus':'aac'):'';return blob;
  }

  /* 錄影方式（MediaRecorder）錄出來的 WebM 沒有寫「總長度」，播放器會顯示不出長度、不能拖。
     這裡把長度（毫秒）補進檔案的 Info 區塊。看不懂的檔案就原樣回傳。 */
  async function fixWebm(blob,ms){
    try{
      const u=new Uint8Array(await blob.arrayBuffer());
      const vlen=b=>{for(let i=0;i<8;i++)if(b&(0x80>>i))return i+1;return 0;};
      const rdId=p=>{const n=vlen(u[p]);if(!n||n>4)throw 0;let v=0;for(let i=0;i<n;i++)v=v*256+u[p+i];return{v,n};};
      const rdSz=p=>{const n=vlen(u[p]);if(!n)throw 0;let v=u[p]&(0xff>>n),all=v===(0xff>>n);for(let i=1;i<n;i++){v=v*256+u[p+i];if(u[p+i]!==0xff)all=false;}return{v,n,unk:all};};
      let p=0;const h=rdId(0);if(h.v!==0x1A45DFA3)return blob;const hs=rdSz(h.n);p=h.n+hs.n+hs.v;
      const sg=rdId(p);if(sg.v!==0x18538067)return blob;const ss=rdSz(p+sg.n);const segSzAt=p+sg.n;let q=segSzAt+ss.n;
      for(let guard=0;guard<64&&q<u.length;guard++){
        const id=rdId(q),sz=rdSz(q+id.n),body=q+id.n+sz.n;
        if(id.v===0x1F43B675)return blob;/* 已經到影片資料，沒找到 Info */
        if(id.v===0x1549A966){
          let r=body;const end=body+sz.v;
          while(r<end){const ci=rdId(r),cs=rdSz(r+ci.n),cb=r+ci.n+cs.n;
            if(ci.v===0x4489){const dv=new DataView(u.buffer);if(cs.v===8)dv.setFloat64(cb,ms);else if(cs.v===4)dv.setFloat32(cb,ms);return new Blob([u],{type:blob.type});}
            r=cb+cs.v;}
          const dur=new Uint8Array(11);dur[0]=0x44;dur[1]=0x89;dur[2]=0x88;new DataView(dur.buffer).setFloat64(3,ms);
          const nsz=sz.v+11,szb=new Uint8Array(8);szb[0]=0x01;let x=nsz;for(let i=7;i>=1;i--){szb[i]=x%256;x=Math.floor(x/256);}
          const parts=[u.subarray(0,q+id.n),szb,u.subarray(body,end),dur,u.subarray(end)];
          if(!ss.unk){/* 整段長度是寫死的：改成「不指定長度」，播放器都看得懂 */
            if(ss.n!==8)return blob;const head=new Uint8Array(u.subarray(0,q+id.n));head.set([0x01,0xff,0xff,0xff,0xff,0xff,0xff,0xff],segSzAt);parts[0]=head;}
          return new Blob(parts,{type:blob.type});
        }
        if(sz.unk)return blob;q=body+sz.v;
      }
    }catch(e){}
    return blob;
  }
  /* 快速匯出用不了時，退回錄影方式要選哪個格式：先選 H.264 的 MP4，再選 WebM；「編碼由瀏覽器決定」的 MP4 放最後 */
  function fallbackOption(sel){const os=[...sel.options].filter(x=>x.value!=='fast'&&x.value!=='gif');return os.find(x=>/avc1/.test(x.value))||os.find(x=>/webm/.test(x.value))||os[0]||null;}
  window.rabyFast={audioFile,check,encode,fixWebm,fallbackOption,_build:buildMP4};
})();
