/* 影片依序解碼（v437）：匯出、穩定畫面、追蹤這些「一格一格往後讀」的工作，以前每一格都叫 <video> 跳一次，很慢。
   這裡自己拆 MP4／MOV（H.264、HEVC），用瀏覽器內建的 VideoDecoder 從頭往後解，解好的先排隊等著。
   rabyVid.el({w})＝一個「假的 video」：其實是一張畫布，但有 src、currentTime、seeking、readyState、videoWidth、onloadeddata、onseeked，
   所以原本用 <video> 的程式換掉建立那一行就能用。w＝分析用的小圖寬（不給＝原尺寸）。
   拆不開、格式不支援、解到一半出錯，或跟真的 <video> 比對不一樣（每支影片比一次）→ 自動改用真的 <video>，結果不會錯，只是跟以前一樣慢。
   不會播放（沒有聲音、不能 play）；一直往回跳的（倒轉片段）請用真的 <video>。 */
window.rabyVid=(function(){
  const INFO=new Map(),BAD=new Set(),URLS=new Map();
  /* v440：記住每個 blob: 網址是哪個檔案。fetch(blob:) 會把整支影片複製一份到硬碟（幾 GB 的檔會讓整台電腦卡住） */
  {const c=URL.createObjectURL,r=URL.revokeObjectURL;URL.createObjectURL=function(b){const u=c.call(URL,b);if(b instanceof Blob&&(/^video\//.test(b.type)||/\.(mp4|mov|m4v)$/i.test(b.name||'')))URLS.set(u,b);return u;};URL.revokeObjectURL=function(u){URLS.delete(u);return r.call(URL,u);};}
  const u32=(d,o)=>d.getUint32(o),u64=(d,o)=>d.getUint32(o)*4294967296+d.getUint32(o+4),tag=(d,o)=>String.fromCharCode(d.getUint8(o),d.getUint8(o+1),d.getUint8(o+2),d.getUint8(o+3));
  const rd=async(b,a,z)=>new DataView(await b.slice(a,z).arrayBuffer());
  function kids(d,a,z){const r=[];while(a+8<=z){let n=u32(d,a),h=8;const t=tag(d,a+4);if(n===1){n=u64(d,a+8);h=16;}else if(n===0)n=z-a;if(n<h||a+n>z)break;r.push({t,a:a+h,z:a+n});a+=n;}return r;}
  const one=(d,b,...p)=>{let k=b;for(const t of p){if(!k)return null;k=kids(d,k.a,k.z).find(x=>x.t===t);}return k||null;};
  const hex=n=>n.toString(16).padStart(2,'0');
  function hevcStr(d,o,t){const p=d.getUint8(o+1),sp=['','A','B','C'][p>>6],tier=p>>5&1,prof=p&31;let c=u32(d,o+2)>>>0,r=0;for(let i=0;i<32;i++){r=r<<1|c&1;c>>>=1;}let cons=[];for(let i=0;i<6;i++)cons.push(d.getUint8(o+6+i));while(cons.length&&!cons[cons.length-1])cons.pop();return`${t}.${sp}${prof}.${(r>>>0).toString(16).toUpperCase()}.${tier?'H':'L'}${d.getUint8(o+12)}`+cons.map(x=>'.'+x.toString(16).toUpperCase()).join('');}
  async function parse(blob){let o=0,mv=null;while(o+8<=blob.size){const h=await rd(blob,o,Math.min(blob.size,o+16));let n=u32(h,0);const t=tag(h,4);if(n===1)n=u64(h,8);else if(n===0)n=blob.size-o;if(n<8)break;if(t==='moov'){if(n>9e7)throw Error('moov');mv=await rd(blob,o,o+n);break;}o+=n;}
    if(!mv)throw Error('不是 MP4');const d=mv,root={a:8,z:d.byteLength};if(kids(d,root.a,root.z).some(k=>k.t==='mvex'))throw Error('分段的 MP4');const mh=one(d,root,'mvhd'),mts=u32(d,mh.a+(d.getUint8(mh.a)===1?20:12));
    for(const tr of kids(d,root.a,root.z).filter(k=>k.t==='trak')){const hd=one(d,tr,'mdia','hdlr');if(!hd||tag(d,hd.a+8)!=='vide')continue;
      const md=one(d,tr,'mdia','mdhd'),ts=u32(d,md.a+(d.getUint8(md.a)===1?20:12)),st=one(d,tr,'mdia','minf','stbl'),sd=one(d,st,'stsd');if(u32(d,sd.a+4)!==1)throw Error('多種格式');
      const e=kids(d,sd.a+8,sd.z)[0],w=d.getUint16(e.a+24),h=d.getUint16(e.a+26),sub=kids(d,e.a+78,e.z);let codec,cf;
      if(/^avc[13]$/.test(e.t)){cf=sub.find(k=>k.t==='avcC');codec=e.t+'.'+hex(d.getUint8(cf.a+1))+hex(d.getUint8(cf.a+2))+hex(d.getUint8(cf.a+3));}else if(/^h(vc|ev)1$/.test(e.t)){cf=sub.find(k=>k.t==='hvcC');codec=hevcStr(d,cf.a,e.t);}else throw Error('格式 '+e.t);
      const pa=sub.find(k=>k.t==='pasp');if(pa&&Math.abs(u32(d,pa.a)/u32(d,pa.a+4)-1)>.02)throw Error('像素不是正方形');
      const tk=one(d,tr,'tkhd'),mo=tk.a+(d.getUint8(tk.a)===1?52:40),m=i=>d.getInt32(mo+i*4)/65536,rot=((Math.round(Math.atan2(m(1),m(0))*2/Math.PI)*90)+360)%360;if(Math.abs(m(0)*m(4)-m(1)*m(3)-1)>.01)throw Error('畫面有變形');
      const g=t=>st&&kids(d,st.a,st.z).find(k=>k.t===t),sz=g('stsz'),fix=u32(d,sz.a+4),N=u32(d,sz.a+8);if(!N)throw Error('沒有畫面');const size=new Uint32Array(N),off=new Float64Array(N),dts=new Float64Array(N),cts=new Float64Array(N),key=new Uint8Array(N);
      for(let i=0;i<N;i++)size[i]=fix||u32(d,sz.a+12+i*4);
      {const s=g('stts');let i=0,t=0;for(let k=0,n=u32(d,s.a+4);k<n;k++){const c=u32(d,s.a+8+k*8),q=u32(d,s.a+12+k*8);for(let j=0;j<c&&i<N;j++){dts[i++]=t;t+=q;}}}
      {const s=g('ctts');cts.set(dts);if(s){let i=0;for(let k=0,n=u32(d,s.a+4);k<n;k++){const c=u32(d,s.a+8+k*8),q=d.getInt32(s.a+12+k*8);for(let j=0;j<c&&i<N;j++)cts[i++]+=q;}}}
      {const s=g('stss');if(!s)key.fill(1);else for(let k=0,n=u32(d,s.a+4);k<n;k++)key[u32(d,s.a+8+k*4)-1]=1;}
      {const c=g('stco')||g('co64'),lg=c.t==='co64',n=u32(d,c.a+4),s=g('stsc'),M=u32(d,s.a+4);let i=0,j=0;for(let k=0;k<n&&i<N;k++){while(j+1<M&&u32(d,s.a+8+(j+1)*12)<=k+1)j++;let p=lg?u64(d,c.a+8+k*8):u32(d,c.a+8+k*4);for(let q=u32(d,s.a+12+j*12);q>0&&i<N;q--){off[i]=p;p+=size[i++];}}if(i<N)throw Error('表格不完整');}
      let sh=0,mt=0;{const el=one(d,tr,'edts','elst');if(el){const v=d.getUint8(el.a),n=u32(d,el.a+4);let p=el.a+8,seen=0;for(let i=0;i<n;i++){const du=v?u64(d,p):u32(d,p),s=v?(d.getInt32(p+8)===-1?-1:u64(d,p+8)):d.getInt32(p+4);p+=v?20:12;if(s===-1){if(!seen)sh+=du/mts;}else{if(seen)throw Error('剪接過的時間表');seen=1;mt=s;}}}}
      const pt=new Float64Array(N);for(let i=0;i<N;i++)pt[i]=(cts[i]-mt)/ts+sh;const ord=Uint32Array.from({length:N},(_,i)=>i).sort((a,b)=>pt[a]-pt[b]),T=Float64Array.from(ord,i=>pt[i]),us=new Map();const tsu=new Float64Array(N);ord.forEach((i,k)=>{let v=Math.round(pt[i]*1e6);if(us.has(v))v++;tsu[i]=v;us.set(v,k);});
      const keys=[];for(let i=0;i<N;i++)if(key[i])keys.push(i);if(!keys.length)throw Error('沒有起始畫面');
      const cfg={codec,codedWidth:w,codedHeight:h,description:new Uint8Array(d.buffer.slice(cf.a,cf.z))};if(!(await VideoDecoder.isConfigSupported(cfg)).supported)throw Error('不能解 '+codec);
      return{blob,cfg,w:rot%180?h:w,h:rot%180?w:h,rot,N,size,off,key,keys,pt,ord,T,us,tsu,dur:T[N-1]};}
    throw Error('沒有影片');}
  function info(url){let p=INFO.get(url);if(!p){if(typeof VideoDecoder==='undefined'||BAD.has(url))return Promise.reject(Error('不能依序解'));const own=URLS.get(url);p=(own?Promise.resolve(own):fetch(url).then(r=>r.blob())).then(parse);p.catch(()=>BAD.add(url));INFO.set(url,p);if(INFO.size>40)INFO.delete(INFO.keys().next().value);}return p;}
  const bs=(a,v)=>{let l=0,r=a.length-1,k=0;while(l<=r){const m=l+r>>1;if(a[m]<=v){k=m;l=m+1;}else r=m-1;}return k;};
  /* 讀取器：want(第幾張畫面) → 畫到 cv 上 */
  function reader(I,paint){let dec=null,next=0,out=0,fed=0,target=-1,done=null,fail=null,q=[],gen=0,buf=null,ba=0,bz=0,pump=false,flushed=false,last=-1,small=null,ended=false;
    const clear=()=>{q.forEach(f=>f.f.close());q=[];};
    const die=e=>{const f=fail;fail=done=null;stop();if(f)f(e);else ended=true;};
    function stop(){gen++;clear();if(dec&&dec.state!=='closed')try{dec.close();}catch(e){}dec=null;buf=null;}
    function start(i){gen++;clear();if(dec&&dec.state!=='closed'){dec.reset();}else dec=new VideoDecoder({output:onF,error:die});dec.configure(I.cfg);next=i;fed=out=0;flushed=false;}
    function onF(f){out++;const k=I.us.get(f.timestamp);if(k==null){f.close();go();return;}if(small)small.put(k,f);
      if(done&&k>=target){show(k,f);}else if(!done||k<target)(k>last&&!done?q.push({k,f}):f.close());else q.push({k,f});go();}
    function show(k,f){paint(f);f.close();last=k;const d=done;done=fail=null;d(k);}
    async function go(){if(pump)return;pump=true;const G=gen;try{while(G===gen&&dec&&next<I.N){const w=fed-out;if(done?w>=24||dec.decodeQueueSize>8:q.length>=5||w+q.length>=(q.length?6:12))break;
        const a=I.off[next],z=a+I.size[next];if(!buf||a<ba||z>bz){let e=next,m=z;while(e<I.N&&e-next<90&&I.off[e]>=a&&I.off[e]+I.size[e]-a<6e6){m=Math.max(m,I.off[e]+I.size[e]);e++;}const b=await I.blob.slice(a,m).arrayBuffer();if(G!==gen||!dec)break;buf=b;ba=a;bz=m;}
        dec.decode(new EncodedVideoChunk({type:I.key[next]?'key':'delta',timestamp:I.tsu[next],data:new Uint8Array(buf,a-ba,I.size[next])}));next++;fed++;}
      if(G===gen&&dec&&next>=I.N&&!flushed&&done){flushed=true;dec.flush().then(()=>{if(G===gen&&done){const d=done;/* 最後一張比要的早：就用最後那張 */if(last<0||true){done=fail=null;d(last);}}}).catch(()=>{});}}
      catch(e){die(e);}finally{pump=false;if(G!==gen&&dec&&done)go();}}
    return{stop,want(k){return new Promise((res,rej)=>{if(ended)return rej(Error('解碼中斷'));if(k===last)return res(k);
        if(small){const s=small.get(k);if(s){paint(s,true);last=k;return res(k);}}
        while(q.length&&q[0].k<k)q.shift().f.close();if(q.length&&q[0].k===k){const f=q.shift().f;paint(f);f.close();last=k;res(k);go();return;}
        const back=k<last,di=I.ord[k];let ki=0;for(let l=0,r=I.keys.length-1;l<=r;){const m=l+r>>1;if(I.keys[m]<=di&&I.T[bs(I.T,I.pt[I.keys[m]]+1e-7)]<=I.T[k]+1e-7){ki=m;l=m+1;}else r=m-1;}const s=I.keys[ki];
        target=k;done=res;fail=rej;if(back&&I.sw&&!small)small=cache(I.sw);
        if(!dec||dec.state!=='configured'||back||flushed||di<next&&!pending(di))start(s);else if(s>next){clear();next=s;}go();});}};
    function pending(){return fed-out>0;}}
  function cache(w){const m=new Map();return{get:k=>m.get(k),put(k,f){if(m.has(k))return;const c=document.createElement('canvas');c.width=w[0];c.height=w[1];blit(c.getContext('2d'),f,w[0],w[1],w[2]);m.set(k,c);if(m.size>260)m.delete(m.keys().next().value);}};}
  function blit(x,f,W,H,rot){if(!rot){x.drawImage(f,0,0,W,H);return;}x.save();x.translate(W/2,H/2);x.rotate(rot*Math.PI/180);if(rot%180)x.drawImage(f,-H/2,-W/2,H,W);else x.drawImage(f,-W/2,-H/2,W,H);x.restore();}
  /* 跟真的 <video> 比一格（每支影片一次）：時間表、旋轉、顏色讀錯時就不用這套 */
  const CHK=new Map();
  function check(url,I){let p=CHK.get(url);if(!p){p=(async()=>{const v=document.createElement('video');v.muted=true;v.preload='auto';v.playsInline=true;v.src=url;const k=Math.min(I.N-1,Math.floor(I.N*.3)),t=I.T[k]+((I.T[Math.min(I.N-1,k+1)]-I.T[k])||.02)*.5;await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('video'));setTimeout(ok,8000);});
      if(Math.abs(v.videoWidth-I.w)>16||Math.abs(v.videoHeight-I.h)>16)throw Error('大小不對');await new Promise(ok=>{v.onseeked=ok;v.currentTime=t;setTimeout(ok,4000);});const px=s=>{const c=document.createElement('canvas');c.width=48;c.height=27;const x=c.getContext('2d',{willReadFrequently:true});s(x);return x.getImageData(0,0,48,27).data;};const a=px(x=>x.drawImage(v,0,0,48,27));v.removeAttribute('src');v.load();
      let b=null;const r=reader(I,f=>{b=px(x=>blit(x,f,48,27,I.rot));});await r.want(k);r.stop();let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);if(s/a.length>10)throw Error('畫面對不起來');})();CHK.set(url,p);p.catch(()=>{BAD.add(url);INFO.delete(url);});}return p;}
  function el(o={}){const c=document.createElement('canvas'),x=c.getContext('2d');let url='',I=null,R=null,vid=null,cur=0,seeking=false,ready=0,tok=0,vw=0,vh=0,busy=false;const ev=n=>c.dispatchEvent(new Event(n));
    const size=(w,h)=>{vw=w;vh=h;const k=o.w?Math.min(1,o.w/w):1;c.width=Math.max(2,Math.round(w*k));c.height=Math.max(2,Math.round(h*k));};
    const paint=(f,plain)=>{if(plain)x.drawImage(f,0,0,c.width,c.height);else blit(x,f,c.width,c.height,I.rot);};
    async function real(why){if(vid)return;if(R){R.stop();R=null;}vid=document.createElement('video');vid.muted=true;vid.preload='auto';vid.playsInline=true;c.reason=why;vid.src=url;await new Promise((ok,no)=>{vid.onloadeddata=ok;vid.onerror=()=>no(Error('讀不到影片'));});size(vid.videoWidth,vid.videoHeight);}
    async function run(){if(busy)return;busy=true;const T0=tok;try{while(T0===tok&&seeking&&ready>=1){const t=cur;if(R){try{await R.want(bs(I.T,t+.001));}catch(e){if(T0!==tok)return;await real(e.message);}}
          if(vid){if(Math.abs(vid.currentTime-t)>1e-4||vid.readyState<2)await new Promise(ok=>{const h=setTimeout(ok,3000);vid.onseeked=()=>{clearTimeout(h);ok();};vid.currentTime=t;});x.drawImage(vid,0,0,c.width,c.height);}
          if(T0!==tok)return;if(t===cur){seeking=false;const f=ready<2;ready=4;if(f)ev('loadeddata');ev('seeked');}}}catch(e){if(T0===tok){seeking=false;ev('error');}}finally{busy=false;if(T0!==tok&&seeking)run();}}
    async function open(u){const T0=++tok;url=u;ready=0;I=null;if(R)R.stop();R=null;vid=null;seeking=true;try{try{const i=await info(u);await check(u,i);if(T0!==tok)return;I=o.w?{...i}:i;size(i.w,i.h);if(o.w)I.sw=[c.width,c.height,i.rot];R=reader(I,paint);}catch(e){if(T0!==tok)return;await real(e.message);}if(T0!==tok)return;ready=1;run();}catch(e){if(T0===tok){seeking=false;ev('error');}}}
    const P={src:{get:()=>url,set:open},currentTime:{get:()=>cur,set(v){cur=Math.max(0,+v||0);seeking=true;if(ready)run();}},seeking:{get:()=>seeking},readyState:{get:()=>ready},videoWidth:{get:()=>vw},videoHeight:{get:()=>vh},duration:{get:()=>I?I.dur:vid?vid.duration:NaN},paused:{get:()=>true},fast:{get:()=>!!R}};
    for(const k in P)Object.defineProperty(c,k,{configurable:true,...P[k]});c.play=()=>Promise.resolve();c.pause=()=>{};c.load=()=>{};c.muted=true;c.volume=0;c.playbackRate=1;
    const ra=c.removeAttribute.bind(c);c.removeAttribute=n=>{if(n!=='src')return ra(n);tok++;url='';ready=0;seeking=false;if(R)R.stop();R=null;if(vid){vid.removeAttribute('src');vid.load();vid=null;}c.width=c.height=1;};return c;}
  return{el,info,BAD};
})();
