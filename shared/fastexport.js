/* 快速匯出 MP4：用瀏覽器內建的 WebCodecs 編碼（H.264 影像 + AAC 聲音），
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

  function trackBoxes(t,id,movieMs){
    const durMedia=t.dts.length?(t.dts[t.dts.length-1]+t.lastDelta):0;
    const tkhd=full('tkhd',0,3,u32(0,0,id,0,Math.round(durMedia/t.ts*1000)),zeros(8),u16(0,0,t.kind==='a'?0x0100:0,0),MATRIX,u32(t.kind==='v'?t.w*65536:0,t.kind==='v'?t.h*65536:0));
    const mdhd=full('mdhd',0,0,u32(0,0,t.ts,durMedia),u16(0x55c4,0));
    const hdlr=full('hdlr',0,0,u32(0),str(t.kind==='v'?'vide':'soun'),u32(0,0,0),Uint8Array.from([0]));
    const dinf=box('dinf',full('dref',0,0,u32(1),full('url ',0,1)));
    let entry;
    if(t.kind==='v'){
      entry=box('avc1',zeros(6),u16(1),zeros(16),u16(t.w,t.h),u32(0x00480000,0x00480000,0),u16(1),zeros(32),u16(0x18,0xffff),box('avcC',t.desc));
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
    parts.push(full('stco',0,0,u32(nch),u32a(t.chunkOff)));
    const minf=box('minf',t.kind==='v'?full('vmhd',0,1,u16(0,0,0,0)):full('smhd',0,0,u16(0,0)),dinf,box('stbl',...parts));
    return box('trak',tkhd,box('mdia',mdhd,hdlr,minf));
  }

  /* 把影像、聲音的樣本排成一秒一份交錯放進 mdat，再寫出整個 MP4 */
  function buildMP4(V,A){
    const tracks=[V];if(A)tracks.push(A);
    for(const t of tracks){t.sizes=t.samples.map(s=>s.length);t.lastDelta=t.lastDelta||(t.dts.length>1?t.dts[t.dts.length-1]-t.dts[t.dts.length-2]:1);}
    V.per=Math.max(1,Math.round(V.fpsInt));A&&(A.per=Math.max(1,Math.round(A.ts/1024)));
    const ftyp=box('ftyp',str('isom'),u32(512),str('isom'),str('iso2'),str('avc1'),str('mp41'));
    const order=[];const nv=Math.ceil(V.samples.length/V.per),na=A?Math.ceil(A.samples.length/A.per):0;
    for(let i=0;i<Math.max(nv,na);i++){if(i<nv)order.push([V,i]);if(A&&i<na)order.push([A,i]);}
    const sizeOfChunk=(t,i)=>{let n=0;for(let k=i*t.per;k<Math.min(t.sizes.length,(i+1)*t.per);k++)n+=t.sizes[k];return n;};
    const mk=(base)=>{let o=base;tracks.forEach(t=>t.chunkOff=[]);for(const [t,i] of order){t.chunkOff.push(o);o+=sizeOfChunk(t,i);}return o;};
    const mvMs=Math.max(...tracks.map(t=>Math.round((t.dts[t.dts.length-1]+t.lastDelta)/t.ts*1000)));
    const moovFor=()=>box('moov',full('mvhd',0,0,u32(0,0,1000,mvMs,0x00010000),u16(0x0100,0),zeros(8),MATRIX,zeros(24),u32(tracks.length+1)),...tracks.map((t,i)=>trackBoxes(t,i+1,mvMs)));
    mk(0);let moov=moovFor();const head=ftyp.length+moov.length;mk(head+8);moov=moovFor();
    let total=0;for(const [t,i] of order)total+=sizeOfChunk(t,i);
    const mdatHead=new Uint8Array(8),dv=new DataView(mdatHead.buffer);dv.setUint32(0,total+8);mdatHead.set(str('mdat'),4);
    const parts=[ftyp,moov,mdatHead];
    for(const [t,i] of order)for(let k=i*t.per;k<Math.min(t.sizes.length,(i+1)*t.per);k++)parts.push(t.samples[k]);
    return new Blob(parts,{type:'video/mp4'});
  }

  const CODECS=(w,h)=>(w*h>2100000)?['avc1.640033','avc1.4d0033','avc1.640032']:['avc1.640028','avc1.4d0028','avc1.42E01F'];
  async function pickVideo(w,h,fps,bitrate){
    if(typeof VideoEncoder==='undefined')return null;
    for(const codec of CODECS(w,h)){const cfg={codec,width:w,height:h,bitrate,framerate:fps,avc:{format:'avc'},latencyMode:'quality'};try{const r=await VideoEncoder.isConfigSupported(cfg);if(r&&r.supported)return r.config||cfg;}catch(e){}}
    return null;
  }
  async function pickAudio(sr,ch,bitrate){
    if(typeof AudioEncoder==='undefined')return null;
    const cfg={codec:'mp4a.40.2',sampleRate:sr,numberOfChannels:ch,bitrate};try{const r=await AudioEncoder.isConfigSupported(cfg);if(r&&r.supported)return r.config||cfg;}catch(e){}return null;
  }
  /* 這個瀏覽器能不能用快速匯出（要有聲音時，連 AAC 也要能編） */
  async function check(w,h,fps,bitrate,needAudio){
    if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined')return'這個瀏覽器沒有 WebCodecs';
    if(!await pickVideo(w&~1,h&~1,fps,bitrate))return'這個瀏覽器不能編 H.264 影像';
    if(needAudio&&!await pickAudio(48000,2,192000))return'這個瀏覽器不能編 AAC 聲音';
    return'';
  }

  async function encode(o){
    const W=o.w&~1,H=o.h&~1,fps=o.fps,N=Math.max(1,Math.round(o.duration*fps));
    const vcfg=await pickVideo(W,H,fps,o.bitrate);if(!vcfg)throw new Error('這個瀏覽器不能編 H.264 影像');
    const V={kind:'v',ts:90000,w:W,h:H,fpsInt:fps,samples:[],dts:[],cts:[],key:[],desc:null};
    const vchunks=[];let verr=null;
    const venc=new VideoEncoder({output:(c,m)=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);vchunks.push({b,ts:c.timestamp,key:c.type==='key'});if(m&&m.decoderConfig&&m.decoderConfig.description&&!V.desc){const d=m.decoderConfig.description;V.desc=new Uint8Array(d instanceof ArrayBuffer?d:d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));}},error:e=>{verr=e;}});
    venc.configure(vcfg);
    let tmp=null,tctx=null;if(o.canvas.width!==W||o.canvas.height!==H){tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;tctx=tmp.getContext('2d');}
    const step=Math.round(1e6/fps);
    for(let i=0;i<N;i++){
      if(o.cancelled&&o.cancelled())throw new Error('cancel');
      if(verr)throw verr;
      await o.renderFrame(i,i/fps);
      let src=o.canvas;if(tmp){tctx.drawImage(o.canvas,0,0);src=tmp;}
      const vf=new VideoFrame(src,{timestamp:Math.round(i*1e6/fps),duration:step});
      venc.encode(vf,{keyFrame:i%(fps*2)===0});vf.close();
      while(venc.encodeQueueSize>8){await new Promise(r=>setTimeout(r,3));if(verr)throw verr;}
      if(o.onProgress&&i%3===0)o.onProgress(i/N*(o.audio?.92:.97));
    }
    await venc.flush();venc.close();if(verr)throw verr;
    if(!V.desc)throw new Error('編碼器沒有給 H.264 設定資料');
    vchunks.forEach((c,i)=>{V.samples.push(c.b);V.dts.push(Math.round(i*90000/fps));V.cts.push(Math.max(0,Math.round(c.ts*90/1000)-Math.round(i*90000/fps)));V.key.push(c.key);});
    V.lastDelta=Math.round(90000/fps);
    /* 聲音 */
    let A=null;
    if(o.audio){
      const ab=o.audio,sr=ab.sampleRate,ch=Math.min(2,ab.numberOfChannels),acfg=await pickAudio(sr,ch,192000);
      if(!acfg)throw new Error('這個瀏覽器不能編 AAC 聲音');
      A={kind:'a',ts:sr,ch,samples:[],dts:[],cts:[],key:[],desc:null,bitrate:192000,lastDelta:1024};
      let aerr=null;const achunks=[];
      const aenc=new AudioEncoder({output:(c,m)=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);achunks.push(b);if(m&&m.decoderConfig&&m.decoderConfig.description&&!A.desc){const d=m.decoderConfig.description;A.desc=new Uint8Array(d instanceof ArrayBuffer?d:d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));}},error:e=>{aerr=e;}});
      aenc.configure(acfg);
      const total=ab.length,blk=sr;const chans=[];for(let c=0;c<ch;c++)chans.push(ab.getChannelData(c));
      for(let p=0;p<total;p+=blk){
        if(o.cancelled&&o.cancelled())throw new Error('cancel');
        const n=Math.min(blk,total-p),data=new Float32Array(n*ch);for(let c=0;c<ch;c++)data.set(chans[c].subarray(p,p+n),c*n);
        const ad=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:n,numberOfChannels:ch,timestamp:Math.round(p*1e6/sr),data});
        aenc.encode(ad);ad.close();
        while(aenc.encodeQueueSize>8){await new Promise(r=>setTimeout(r,3));}
        if(aerr)throw aerr;if(o.onProgress)o.onProgress(.92+.07*p/total);
      }
      await aenc.flush();aenc.close();if(aerr)throw aerr;
      if(!A.desc){/* 沒給設定資料時，自己用 AAC-LC 的標準寫法算：類型 2、取樣率代號、聲道數 */
        const rates=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350],ix=rates.indexOf(sr);
        if(ix<0)throw new Error('聲音取樣率不支援');A.desc=Uint8Array.from([(2<<3)|(ix>>1),((ix&1)<<7)|(ch<<3)]);}
      achunks.forEach((b,i)=>{A.samples.push(b);A.dts.push(i*1024);A.cts.push(0);A.key.push(true);});
    }
    if(o.onProgress)o.onProgress(.995);
    return buildMP4(V,A&&A.samples.length?A:null);
  }

  window.rabyFast={check,encode,_build:buildMP4};
})();
