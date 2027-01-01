'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const R=v=>Math.round(v*100)/100;
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),Math.min(9000,Math.max(2400,String(m).length*90)));}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- 狀態 ---------- */
/* 軌道：由上到下的順序。影片軌越上面越蓋在前面。每條可以 lock（鎖住）、hide（隱藏畫面）、mute（靜音）、solo（只聽這條） */
const DEF_TRACKS=()=>[{id:'T1',kind:'t',name:'字幕'},{id:'V2',kind:'v',name:'影片 2'},{id:'V1',kind:'v',name:'影片 1'},{id:'A1',kind:'a',name:'音訊 1'},{id:'A2',kind:'a',name:'音訊 2'}];
let TRACKS=DEF_TRACKS();
/* v26 工作區用到的設定（放前面，避免還沒宣告就被用到） */
const WS=[['edit','剪接','一般剪接：素材庫、預覽、屬性、時間軸'],['color','調色','調色：右邊屬性面板加寬，調色和特效排最上面'],['audio','聲音','聲音：左邊多一個混音台，每條軌道一支音量推桿和音量表'],['caption','字幕','字幕：左邊是全部字幕的清單，可以直接改字、跳到那一句'],['vertical','直式','直式影片：預覽畫面放到最大，時間軸變矮']];
let binView=(()=>{try{return localStorage.getItem('raby_pr_binview')||'grid';}catch(e){return 'grid';}})();
let curWs=(()=>{try{const v=localStorage.getItem('raby_pr_ws');return WS.some(w=>w[0]===v)?v:'edit';}catch(e){return 'edit';}})();
const SEC_ORDER={color:['調色','特效','畫面'],audio:['聲音','軌道'],caption:['字幕']};
const secClosed=new Set();
const pctDb=v=>v<=0?'靜音':(v===1?'0 dB':(20*Math.log10(v)>0?'+':'')+(20*Math.log10(v)).toFixed(1)+' dB');
let meters=[];
const mBuf=new Float32Array(512);
let subNow=null;
const cpTracks=a=>a.map(t=>({...t}));
const trackOf=id=>TRACKS.find(t=>t.id===id);
const vTracksUp=()=>TRACKS.filter(t=>t.kind==='v').reverse();/* 由下往上畫 */
const trackLocked=c=>!!(trackOf(c.track)||{}).lock;
/* 片段音量最大 +15 dB（跟 Premiere 的音量滑桿一樣，v587；以前只到 2 倍＝+6 dB，收音太小聲救不回來） */const VMAX=Math.pow(10,15/20),volDb=v=>v>.001?20*Math.log10(v):-60;
function trackVol(c){const t=trackOf(c.track);return t&&t.vol!=null?t.vol:1;}
function trackAudible(c){const t=trackOf(c.track);if(!t)return true;if(t.mute)return false;const solo=TRACKS.some(x=>x.solo);return !solo||!!t.solo;}
const MAX_V=20,MAX_A=10;
const SIZES=[['直式 9:16（1080×1920）',1080,1920],['橫式 16:9（1920×1080）',1920,1080],['正方 1:1（1080×1080）',1080,1080],['直式 4:5（1080×1350）',1080,1350],['橫式 720p（1280×720）',1280,720]];
const FONTS=[['黑體','"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'],['明體','"Noto Serif TC","PMingLiU","Songti TC",serif'],['標楷體','"DFKai-SB","BiauKai","Kaiti TC",serif'],['Arial Black','"Arial Black",sans-serif'],['Impact','Impact,sans-serif']];
const P={w:1080,h:1920,fps:30,media:[],clips:[],t:0,playing:false,pps:60,sel:null,sizeTouched:false};
let uid=1,hist=[],hi=-1,exporting=null,lastNow=0;
/* v476：不是 const：畫巢狀時會暫時換成離屏畫布（nestDraw） */let cv=$('#cv'),ctx=cv.getContext('2d');const elMap=new Map();
let actx=null,master=null;
let masterAn=null;const BUS=new Map();
try{actx=new (window.AudioContext||window.webkitAudioContext)();master=actx.createGain();masterAn=actx.createAnalyser();masterAn.fftSize=512;master.connect(masterAn);masterAn.connect(actx.destination);}catch(e){}
/* 每條軌道一個聲音量測點（給混音台的音量表），聲音照樣送到總輸出 */
function busFor(id){if(!actx)return null;let b=BUS.get(id);if(!b){b=actx.createAnalyser();b.fftSize=512;b.connect(master);BUS.set(id,b);}return b;}
const mediaOf=c=>P.media.find(m=>m.id===c.mid);
const kindOf=c=>c.kind==='text'?'t':(mediaOf(c)||{}).kind==='audio'?'a':'v';
const trackKind=id=>(trackOf(id)||{kind:id[0]==='A'?'a':id[0]==='T'?'t':'v'}).kind;
const hasSrc=c=>c.kind!=='text'&&(mediaOf(c)||{}).kind!=='image';
var nestDraw=null;const nestWin=c=>{if(!c.nest)return null;const n=P.clips.find(k=>k.id===c.nest);return n?[n.start,n.start+n.dur]:null;};
const nestVis=c=>(!c.nest||P.openNest===c.nest)&&P.openNest!==c.id;
const total=()=>P.clips.reduce((a,c)=>Math.max(a,c.start+c.dur),0);
const sel=()=>P.clips.find(c=>c.id===P.sel)||null;
const cpClip=c=>({...c,f:c.f?{...c.f}:undefined,tr:c.tr?{...c.tr}:undefined,fx:c.fx?c.fx.map(q=>({...q})):undefined});
const tcStr=t=>{t=Math.max(0,t);const m=Math.floor(t/60),s=Math.floor(t%60),f=Math.floor((t%1)*P.fps+1e-6);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(f).padStart(2,'0');};

/* ---------- 歷史 ---------- */
function commit(){if(window.prRv)prRv.fix();if(window.prVr)prVr.fix();hist=hist.slice(0,hi+1);hist.push({clips:P.clips.map(cpClip),w:P.w,h:P.h,sel:P.sel,tracks:cpTracks(TRACKS)});if(hist.length>100)hist.shift();hi=hist.length-1;afterChange();}
function restore(i){const h=hist[i];if(!h)return;hi=i;P.clips=h.clips.map(cpClip);P.sel=h.sel;if(h.tracks)TRACKS=cpTracks(h.tracks);setSize(h.w,h.h,true);afterChange();}
function showWelcome(){const w=$('#welcome');if(w)w.style.display=(!P.clips.length&&!P.noWelcome)?'grid':'none';}
function afterChange(){showWelcome();for(const id of[...elMap.keys()])if(!P.clips.some(c=>c.id===id))dropEl(id);if(P.selTrack&&!trackOf(P.selTrack))P.selTrack=null;buildTL();buildProps();buildSide();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};
/* 畫面在網頁上的大小固定照比例填滿，跟預覽畫質（畫布實際點數）無關 */
function fitCv(){const p=cv.parentElement;if(!p)return;const W=p.clientWidth-24,H=p.clientHeight-24;if(W<10||H<10)return;const s=Math.min(W/P.w,H/P.h);cv.style.width=Math.floor(P.w*s)+'px';cv.style.height=Math.floor(P.h*s)+'px';}
if(window.ResizeObserver)new ResizeObserver(fitCv).observe(cv.parentElement);addEventListener('resize',fitCv);
function setSize(w,h,quiet){P.w=w;P.h=h;cv.width=w;cv.height=h;fitCv();draw.ok=false;const i=SIZES.findIndex(s=>s[1]===w&&s[2]===h);$('#sSize').value=i<0?'':String(i);if(!quiet)commit();}

/* ---------- 素材 ---------- */
function probe(file,kind,url){return new Promise(res=>{
  if(kind==='image'){const im=new Image();im.onload=()=>res({dur:3,w:im.naturalWidth,h:im.naturalHeight,img:im,thumb:url});im.onerror=()=>res(null);im.src=url;return;}
  const v=document.createElement(kind==='audio'?'audio':'video');v.preload='auto';v.muted=true;v.playsInline=true;let done=false;
  const fin=o=>{if(done)return;done=true;res(o);};
  const ready=()=>{const dur=v.duration;if(kind==='audio')return fin({dur,w:0,h:0});
    /* 縮圖：等那一格真的解出來才畫；整張幾乎全黑（還沒畫好、開頭淡入）就往後面再找一格（v465） */
    const at=[Math.min(.5,dur/3),dur*.3,dur*.6];let k=0,tm=0,best='';const grab=()=>{if(done)return;let dark=false;try{const c=document.createElement('canvas');c.width=240;c.height=150;const s=Math.max(240/v.videoWidth,150/v.videoHeight),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(v,(240-v.videoWidth*s)/2,(150-v.videoHeight*s)/2,v.videoWidth*s,v.videoHeight*s);const d=g.getImageData(0,0,240,150).data;let m=0;for(let i=0;i<d.length;i+=404)m=Math.max(m,d[i],d[i+1],d[i+2]);dark=m<24;if(!best||!dark)best=c.toDataURL('image/jpeg',.75);}catch(e){}
      if(dark&&++k<at.length)return go();fin({dur,w:v.videoWidth,h:v.videoHeight,thumb:best});};
    const go=()=>{clearTimeout(tm);v.onseeked=()=>{v.onseeked=null;clearTimeout(tm);tm=setTimeout(grab,k?160:60);};tm=setTimeout(grab,1500);v.currentTime=at[k];};go();};
  v.onloadedmetadata=()=>{if(isFinite(v.duration)&&v.duration>0)return ready();v.ontimeupdate=()=>{if(isFinite(v.duration)){v.ontimeupdate=null;v.currentTime=0;ready();}};v.currentTime=1e7;};
  v.onerror=()=>fin(null);setTimeout(()=>fin(null),15000);v.src=url;});}
/* 缺檔要接哪一個：檔名一樣就接；好幾個同名（好幾張記憶卡都有 C0001.MP4）時，先比資料夾、再比長度 */
function missFor(f,info){const lo=s=>String(s).toLowerCase().normalize('NFC'),n=lo(f.name),w=f.__was?lo(f.__was):n,L=P.media.filter(m=>m.missing&&(lo(m.name)===n||lo(m.name)===w||m.orig&&lo(m.orig)===w));if(L.length<2)return L[0];const rel=lo(f.webkitRelativePath||f.__rel||'').split('/').reverse();
  const sc=m=>{const p=lo(m.path||'').split(/[\\/]/).reverse();let k=0;while(k<rel.length&&k<p.length&&rel[k]===p[k])k++;return k*10-(m.kind!=='image'&&info&&info.dur?Math.min(9,Math.abs(info.dur-m.dur)):0);};return L.sort((a,b)=>sc(b)-sc(a))[0];}
async function importMedia(files){if(window.rabyMovIn)files=await rabyMovIn.fix(files);let added=0,bigN=0;const skip=[],bad=[];
  for(const f of files){const ext=(f.name.split('.').pop()||'').toLowerCase();let kind=f.type.startsWith('video/')?'video':f.type.startsWith('audio/')?'audio':f.type.startsWith('image/')?'image':
      /^(mp4|mov|m4v|webm|mkv|avi)$/.test(ext)?'video':/^(mp3|wav|m4a|aac|ogg|flac|opus)$/.test(ext)?'audio':/^(jpe?g|png|webp|gif|bmp|avif)$/.test(ext)?'image':null;if(!kind){skip.push(f.name);continue;}
    const url=URL.createObjectURL(f);/* 只有聲音的 MP4：當聲音放 */if(kind==='video'&&window.rabyTs&&/\.(mp4|mov|m4v)$/i.test(f.name)&&await rabyTs.audioOnly(f))kind='audio';const info=await probe(f,kind,url);if(!info||!info.dur||(kind==='video'&&!info.w)){bad.push(info&&info.dur?'「'+f.name+'」的畫面這個瀏覽器解不開，沒有放進來。請先轉成 MP4（H.264）':'這個檔案瀏覽器無法播放：'+f.name);URL.revokeObjectURL(url);continue;}
    if(kind==='video'&&window.rabyMovIn&&await rabyMovIn.hasAlpha(f))info.alpha=true;if(f.__il)info.il=true;
    const miss=missFor(f,info);
    if(miss){Object.assign(miss,info,{url,missing:false,kind,file:f});if(f.__was)miss.orig=f.__was;delete miss._nw;for(const c of P.clips)if(c._mo&&c.mid===miss.id){prXml.place(c,c._mo.it,c._mo.S,miss.w,miss.h);delete c._mo;}delete miss.proxy;delete miss.proxyState;delete miss.px;delete miss.parts;delete miss.pxOld;added++;if(kind!=='image')peaksOf(f,miss);if(proxyOn&&needProxy(miss))queueProxy(miss);continue;}
    const m={id:uid++,name:f.name,kind,url,file:f,...info};if(f.__was)m.orig=f.__was;P.media.push(m);added++;if(kind!=='image')peaksOf(f,m);if(proxyOn&&needProxy(m)){queueProxy(m);bigN=(bigN||0)+1;}
    if(!P.clips.length&&!P.sizeTouched&&curWs!=='vertical'&&kind==='video'&&P.media.filter(x=>x.kind==='video').length===1){const w0=P.w,h0=P.h;if(m.w>m.h)setSize(1920,1080,true);else if(m.w===m.h)setSize(1080,1080,true);else setSize(1080,1920,true);if(P.w!==w0||P.h!==h0){buildProps();setTimeout(()=>{if(!P.sizeTouched&&!(P.w===1080&&P.h===1920))toast('畫面比例照第一支影片改成「'+($('#sSize').selectedOptions[0]||{text:P.w+'×'+P.h}).text+'」，要做直式短影音請到「序列 → 畫面大小」改回 9:16');},4200);}}}
  if(bigN)setTimeout(()=>toast('大影片可以直接開始剪，正在背景把它變順。輸出一定是原檔畫質'),2600);
  if(added){buildBin();buildTL();if(!P.clips.length&&!P.noWelcome){P.noWelcome=true;showWelcome();toast('已加入 '+added+' 個素材。按上面的「一鍵成片」自動排好，或把左邊的素材拖到下面的時間軸');}}
  /* v476：放在最後，才不會被「已加入 N 個素材」蓋掉 */if(skip.length)bad.push('這些不是影片、聲音或圖片，沒有加入：'+skip.slice(0,3).join('、')+(skip.length>3?' 等 '+skip.length+' 個':''));if(bad.length)toast(bad.slice(0,2).join('；')+(bad.length>2?' 等 '+bad.length+' 個':''));}
let peakN=0;/* 正在讀大檔聲音的數目：先把波形做完再做預覽小檔，兩個一起搶會都很慢 */
async function peaksOf(f,m){if(!actx)return;if(f.size>rabyAud.BIG||m.dur>1500){/* v440：大檔只讀聲音那幾塊，一段一段算 */try{peakN++;const r=await rabyAud.peaks(f).finally(()=>peakN--);m.peaks=r.pk;m.rms=r.rm;buildTL();return;}catch(e){if(f.size>150e6||m.dur>1500)return;}}try{const buf=await actx.decodeAudioData(await f.arrayBuffer()),ch=buf.getChannelData(0),step=Math.max(1,buf.sampleRate/40)/* v591 不可以取整數：44.1k 的一格是 1102.5 點，捨掉的話每分鐘會差 0.03 秒，長檔的波形會越來越對不上 */,n=Math.floor(ch.length/step),pk=new Float32Array(n);
    const rm=new Float32Array(n);for(let i=0;i<n;i++){let mx=0,sq=0,c=0;for(let j=Math.round(i*step),e=Math.round(j+step);j<e;j+=6){const v=Math.abs(ch[j]);if(v>mx)mx=v;sq+=v*v;c++;}pk[i]=mx;rm[i]=Math.sqrt(sq/(c||1));}m.peaks=pk;m.rms=rm;buildTL();}catch(e){}}
/* ---------- 預覽用小檔（代理檔）：4K、高位元率、120 格的影片，背景自動做一份 1280 寬、每秒 30 格的小檔給預覽用，匯出仍用原檔 ----------
   v441 全自動，沒有開關、介面上也不提「小檔」：
   一支影片切成 4 秒一塊（CH 格），先做時間軸上用到、離播放頭最近的那幾塊；某個片段要用的範圍做好了，就先包成一個檔（m.parts）給它用，不必等整支做完。
   每一份 m.parts 的時間軸跟原檔一樣長（還沒做的地方由前一格撐著），所以片段的 in／out 不用換算。全部做完才存進 rabyBig、換成 m.proxy。 */
let proxyOn=true;
const PROXY_LONG=1280,PROXY_FPS=30,CH=120;const proxyQ=[];let proxyBusy=false;
function needProxy(m){if(m.alpha/* 透明影片做成小檔會變不透明 */||m.kind!=='video'||!m.file||m.proxy||m.proxyState)return false;const mbps=m.file.size*8/Math.max(.1,m.dur)/1e6;return m.w*m.h>2.3e6||mbps>40;}
function queueProxy(m,force){if(m.alpha)return;if(!window.VideoEncoder||!window.rabyFast||m.kind!=='video'||!m.file||m.proxy)return false;if(!force&&!needProxy(m))return false;if(proxyQ.includes(m)||m.proxyState==='making')return true;m.proxyState='wait';proxyQ.push(m);buildBin();runProxyQ();return true;}
/* 時間軸上用到這支影片的範圍（素材秒數），離播放頭越近越前面 */
function pxUses(m){return P.clips.filter(c=>c.mid===m.id&&c.kind!=='nest').map(c=>({c,a:c.in,b:Math.min(m.dur,c.in+c.dur*(c.speed||1)),d:P.t<c.start?c.start-P.t:P.t>c.start+c.dur?P.t-c.start-c.dur+.5:0})).sort((x,y)=>x.d-y.d);}
const pxCh=m=>Math.max(1,Math.ceil(Math.max(1,Math.round(m.dur*PROXY_FPS))/CH));
function pxHas(done,m,a,b){const s=CH/PROXY_FPS,n=pxCh(m);for(let i=Math.floor(Math.max(0,a-.1)/s);i<=Math.min(n-1,Math.floor((b+.2)/s));i++)if(!done.has(i))return false;return true;}
function pxNext(m){const done=m.px?m.px.done:new Set(),s=CH/PROXY_FPS,n=pxCh(m);for(const u of pxUses(m))for(let i=Math.floor(Math.max(0,u.a-.1)/s);i<=Math.min(n-1,Math.floor((u.b+.2)/s));i++)if(!done.has(i))return{i,d:u.d};for(let i=0;i<n;i++)if(!done.has(i))return{i,d:1e9};return null;}
function pxPick(){let best=null;for(const m of proxyQ){const q=m.px||!m.pxOld?pxNext(m):{i:0,d:pxUses(m).length?1e6:1e9};if(q&&(!best||q.d<best.q.d))best={m,q};}return best;}
const pxDrop=m=>{const i=proxyQ.indexOf(m);if(i>=0)proxyQ.splice(i,1);pxClose(m);};
function pxClose(m){const x=m.px;if(!x)return;if(x.e){x.e.removeAttribute('src');x.e=null;}if(x.enc){try{x.enc.close();}catch(e){}x.enc=null;}}
function pxBar(m){const t=document.querySelector('.media[data-mid="'+m.id+'"] .px i');if(t)t.style.width=Math.round((m.proxyPct||0)*100)+'%';}
const pxIdle=async()=>{while(P.playing||exporting||peakN)await sleep(120);};
async function runProxyQ(){if(proxyBusy)return;proxyBusy=true;let cur=null;try{for(;;){for(const m of proxyQ.slice())if(!P.media.includes(m)||m.missing)pxDrop(m);if(!proxyQ.length)break;await pxIdle();const k=pxPick();if(!k)break;const m=k.m;if(cur&&cur!==m)pxClose(cur);cur=m;
    try{if(m.proxyState!=='making'){m.proxyState='making';m.proxyPct=0;buildBin();const had=!window.__proxyOld&&await rabyBig.get(m.file);/* v440：同一支影片做過就直接拿來用 */if(had){await sleep(60);m.proxy=URL.createObjectURL(had);}}
      if(!m.proxy&&!m.pxOld&&!await pxStep(m,k.q.i)){m.pxOld=true;continue;}
      if(!m.proxy&&m.pxOld)m.proxy=await makeProxy(m,f=>{m.proxyPct=f;pxBar(m);});
      if(!m.proxy&&m.px.done.size>=pxCh(m)){const b=pxBuild(m);rabyBig.put(m.file,b);m.proxy=URL.createObjectURL(b);}
      if(m.proxy){pxDrop(m);m.px=null;m.proxyState='done';draw.ok=false;buildBin();}}
    catch(e){pxDrop(m);m.px=null;m.proxyState='fail';m.proxyErr=e.message;console.warn('預覽小檔失敗',m.name,e.message);buildBin();}}}finally{proxyBusy=false;}}
async function pxCfg(W,H){for(const codec of['avc1.640028','avc1.4d0028','avc1.42E01F']){const c={codec,width:W,height:H,bitrate:3500000,framerate:PROXY_FPS,avc:{format:'avc'},latencyMode:'realtime'};try{const r=await VideoEncoder.isConfigSupported(c);if(r&&r.supported)return r.config||c;}catch(e){}}return null;}
/* 做第 ci 塊。回傳 false＝這支不能依序解碼，改用 makeProxy 整支播一遍的老方法 */
async function pxStep(m,ci){let x=m.px;const k=Math.min(1,PROXY_LONG/Math.max(m.w,m.h)),W=Math.max(2,Math.round(m.w*k/2)*2),H=Math.max(2,Math.round(m.h*k/2)*2),N=Math.max(1,Math.round(m.dur*PROXY_FPS));
  if(!x||!x.e){if(!window.rabyVid||window.__proxyOld)return false;const e=rabyVid.el({w:Math.round(m.w*k)}),ok=await new Promise(r=>{e.onloadeddata=()=>r(e.fast);e.onerror=()=>r(false);e.src=m.url;});if(!ok){e.removeAttribute('src');if(x)throw new Error('原檔讀不了');return false;}if(!x)x=m.px={done:new Set(),ch:[],desc:null};x.e=e;x.cv=document.createElement('canvas');x.cv.width=W;x.cv.height=H;}
  if(!x.enc){const cfg=await pxCfg(W,H);if(!cfg)throw new Error('這個瀏覽器不能編 H.264');x.err=null;x.ts=0;x.enc=new VideoEncoder({output:(c,md)=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);x.out.push([c.timestamp,b,c.type==='key']);const q=md&&md.decoderConfig&&md.decoderConfig.description;
      if(q){const d=new Uint8Array(q instanceof ArrayBuffer?q:q.buffer.slice(q.byteOffset,q.byteOffset+q.byteLength));if(!x.desc)x.desc=d;else if(d.length!==x.desc.length||d.some((v,i)=>v!==x.desc[i]))x.err=new Error('編碼設定變了');}},error:e=>{x.err=e;}});x.enc.configure(cfg);}
  const g=x.cv.getContext('2d'),i0=ci*CH,i1=Math.min(N,i0+CH),map=new Map();x.out=[];
  for(let i=i0;i<i1;i++){await pxIdle();if(x.err)throw x.err;while(x.enc.encodeQueueSize>12)await sleep(4);const t=i/PROXY_FPS;if(x.e.currentTime!==t)await new Promise((r,j)=>{x.e.onseeked=r;x.e.onerror=()=>j(new Error('原檔讀不了'));x.e.currentTime=t;});
    g.drawImage(x.e,0,0,W,H);const ts=Math.round(x.ts++*1e6/PROXY_FPS);map.set(ts,i);const vf=new VideoFrame(x.cv,{timestamp:ts});x.enc.encode(vf,{keyFrame:(i-i0)%PROXY_FPS===0});vf.close();
    if(i%10===0){m.proxyPct=Math.min(.99,(x.done.size+(i-i0)/CH)/pxCh(m));pxBar(m);}}
  await x.enc.flush();if(x.err)throw x.err;if(!x.out.length||!x.desc)throw new Error('沒有畫面');
  /* 一塊存成一個 Blob，樣本只記它的一小段，長片才不會吃光記憶體 */
  const blob=new Blob(x.out.map(o=>o[1]));let p=0;x.ch[ci]=x.out.map(o=>{const q={i:map.get(o[0]),b:blob.slice(p,p+o[1].length),k:o[2]};p+=o[1].length;return q;});x.done.add(ci);x.out=[];
  pxParts(m);return true;}
/* 把做好的塊包成 MP4；開頭或中間還沒做的，由前一格（沒有就用後面第一格）撐著 */
function pxBuild(m){const x=m.px,k=x.cv,V={kind:'v',ts:90000,w:k.width,h:k.height,fpsInt:PROXY_FPS,samples:[],dts:[],cts:[],key:[],desc:x.desc},U=Math.round(90000/PROXY_FPS),add=(q,d)=>{V.samples.push(q.b);V.dts.push(d);V.cts.push(0);V.key.push(q.k);};
  for(const ci of[...x.done].sort((a,b)=>a-b))for(const q of x.ch[ci]){if(!V.dts.length&&q.i>0)add(q,0);add(q,q.i*U);}
  V.lastDelta=Math.max(U,Math.round(m.dur*90000)-V.dts[V.dts.length-1]);return rabyFast._build(V,null);}
function pxParts(m){const x=m.px,ps=m.parts||(m.parts=[]);if(x.done.size>=pxCh(m))return;const need=pxUses(m).some(u=>pxHas(x.done,m,u.a,u.b)&&!ps.some(p=>pxHas(p.done,m,u.a,u.b)));if(!need)return;ps.push({done:new Set(x.done),url:URL.createObjectURL(pxBuild(m))});draw.ok=false;}
/* 片段拖進來、移動、拉長之後，看看已經做好的部分夠不夠它用 */
{let tm=0;setTimeout(()=>{const _c=commit;commit=function(){const r=_c.apply(this,arguments);clearTimeout(tm);tm=setTimeout(()=>{for(const m of P.media)if(m.px&&m.px.done.size)pxParts(m);},300);return r;};},0);}
/* 用 video 元件把原檔播一遍（靜音、加速），每一格縮小後用 H.264 重新編碼，自己包成 MP4 */
function makeProxy(m,onProg){return new Promise(async(res,rej)=>{
  const k=Math.min(1,PROXY_LONG/Math.max(m.w,m.h)),W=Math.max(2,Math.round(m.w*k/2)*2),H=Math.max(2,Math.round(m.h*k/2)*2);
  const cfg=await pxCfg(W,H);
  if(!cfg)return rej(new Error('這個瀏覽器不能編 H.264'));
  const V={kind:'v',ts:90000,w:W,h:H,fpsInt:PROXY_FPS,samples:[],dts:[],cts:[],key:[],desc:null};let err=null;
  const enc=new VideoEncoder({output:(ch,md)=>{const b=new Uint8Array(ch.byteLength);ch.copyTo(b);const d=Math.round(ch.timestamp*.09);if(V.dts.length&&d<=V.dts[V.dts.length-1])return;V.samples.push(b);V.dts.push(d);V.cts.push(0);V.key.push(ch.type==='key');
      if(md&&md.decoderConfig&&md.decoderConfig.description&&!V.desc){const x=md.decoderConfig.description;V.desc=new Uint8Array(x instanceof ArrayBuffer?x:x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength));}},error:e=>{err=e;}});
  enc.configure(cfg);
  const cvs=document.createElement('canvas');cvs.width=W;cvs.height=H;const x=cvs.getContext('2d');
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.url;
  let n=0,lastT=-1,done=false,stall=0,lastSeen=performance.now();const step=1/PROXY_FPS;
  const finish=async()=>{if(done)return;done=true;clearInterval(wd);try{v.pause();}catch(e){}
    try{await enc.flush();enc.close();if(err)throw err;if(!V.desc||!V.samples.length)throw new Error('沒有畫面');V.lastDelta=Math.round(90000/PROXY_FPS);
      const blob=rabyFast._build(V,null);if(lastT>m.dur-1)rabyBig.put(m.file,blob);v.removeAttribute('src');v.load();res(URL.createObjectURL(blob));}catch(e){rej(e);}};
  const onFrame=(now,md)=>{if(done)return;lastSeen=performance.now();const t=md.mediaTime;
    if(t>=lastT+step*.75||lastT<0){lastT=t;x.drawImage(v,0,0,W,H);const vf=new VideoFrame(cvs,{timestamp:Math.round(t*1e6)});enc.encode(vf,{keyFrame:n%PROXY_FPS===0});vf.close();n++;if(n%10===0)onProg(Math.min(.99,t/m.dur));}
    /* 電腦跟不上（每秒做不到 26 張）就改回正常速度，畫面才不會跳格 */
    if(enc.encodeQueueSize>20||(t>1&&n/t<26&&v.playbackRate>1))v.playbackRate=1;
    v.requestVideoFrameCallback(onFrame);};
  /* 卡住保護：太久沒有新畫面就收尾 */
  /* 你按播放（或在匯出）時先停下來做小檔，讓電腦專心播放；停下來後再接著做 */
  let held=false;const wd=setInterval(()=>{if(done)return;const busy=P.playing||exporting;
    if(busy&&!held){held=true;v.pause();}else if(!busy&&held){held=false;v.play().catch(()=>{});}
    if(held){lastSeen=performance.now();return;}if(performance.now()-lastSeen>8000)finish();},250);
  v.onended=()=>{if(!held)finish();};v.onerror=()=>{done=true;clearInterval(wd);rej(new Error('原檔讀不了'));};
  if(!v.requestVideoFrameCallback){clearInterval(wd);return rej(new Error('這個瀏覽器不支援逐格讀影片'));}
  v.requestVideoFrameCallback(onFrame);v.playbackRate=1.5;try{await v.play();}catch(e){clearInterval(wd);rej(new Error('不能播放原檔'));}});}
function setProxyOn(v){proxyOn=!!v;for(const c of P.clips)dropEl(c.id);draw.ok=false;buildBin();}
function buildBin(){const box=$('#binList');box.textContent='';box.classList.toggle('grid',binView==='grid');{const b=$('#bBinView');if(b)b.textContent=binView==='grid'?'清單':'大縮圖';}$('#binCount').textContent=P.media.length+' 個';
  for(const m of P.media){const r=el('div','media'+(m.missing?' missing':''));r.draggable=!m.missing;
    if(m.thumb){const i=el('img');i.src=m.thumb;i.draggable=false;r.append(i);}else r.append(el('span','ic',m.kind==='audio'?'♪':'？'));
    r.dataset.mid=m.id;const nm=el('span','nm',m.missing?'缺檔：'+m.name:m.name);nm.title=m.name;r.append(nm,el('span','du',m.kind==='image'?'圖片':tcStr(m.dur)));
    if(m.kind==='video'&&(m.proxyState==='making'||m.proxyState==='wait')){const t=el('span','px'),i=el('i');i.style.width=Math.round((m.proxyPct||0)*100)+'%';t.append(i);t.title='正在背景把這支影片變順，可以照常剪，輸出用原檔';r.append(t);}
    r.ondblclick=()=>{if(!m.missing)appendClip(m);};r.ondragstart=e=>{e.dataTransfer.setData('text/raby-media',String(m.id));e.dataTransfer.effectAllowed='copy';};
    box.append(r);}}
function mkClip(m,track,start){return{id:uid++,mid:m.id,track,start,dur:m.kind==='image'?3:m.dur,in:0,speed:1,vol:1,mute:false,op:1,scale:1,x:0,y:0,fit:'cover',fadeIn:0,fadeOut:0,inT:'fade',outT:'fade',kb:'none',rot:0,flipH:false,f:{br:100,ct:100,sa:100}};}
function trackEnd(tr){return P.clips.filter(c=>c.track===tr).reduce((a,c)=>Math.max(a,c.start+c.dur),0);}
function appendClip(m){const tr=m.kind==='audio'?'A1':'V1',c=mkClip(m,tr,trackEnd(tr));P.clips.push(c);P.sel=c.id;commit();}
/* 字幕＝第一條文字軌（T1）；其他文字軌是標題，不進字幕清單、SRT、「套到全部字幕」 */
const isCap=c=>c.kind==='text'&&c.track==='T1';
function addText(text,start,dur){const base=P.clips.filter(isCap).pop();
  const c=Object.assign({kind:'text',text:'輸入字幕',size:Math.round(P.w/16),color:'#ffffff',stroke:'#000000',strokeW:Math.round(P.w/180),bgOn:false,bg:'#000000',x:50,y:P.h>P.w*1.6?70:82/* 直式：避開 App 下面的帳號和說明 */,font:FONTS[0][1],weight:'900',fadeIn:0,fadeOut:0},base?{size:base.size,color:base.color,stroke:base.stroke,strokeW:base.strokeW,bgOn:base.bgOn,bg:base.bg,x:base.x,y:base.y,font:base.font,weight:base.weight}:{},{id:uid++,track:'T1',text:text||'輸入字幕',start,dur});
  P.clips.push(c);return c;}

/* ---------- 轉場：兩段影片接在一起的地方 ---------- */
const rectK=(f)=>(x,W,H)=>f(x,W,H);
const TRX={
 dissolve:{n:'溶解',a:()=>({}),b:k=>({al:k})},
 morph:{n:'跳接接順（同一個人說話，剪掉中間一段）',a:()=>({}),b:k=>({al:k})},/* 算好動向以後由 shared/prmorph.js 畫，還沒算好先用溶解 */
 blurDis:{n:'模糊溶解',a:k=>({blur:k*25}),b:k=>({blur:(1-k)*25,al:k})},
 dipBlack:{n:'黑場過渡（先變黑再亮起）',a:k=>k<.5?{}:null,b:k=>k>=.5?{}:null,over:k=>1-Math.abs(2*k-1),oc:'#000'},
 flash:{n:'閃白',a:k=>k<.5?{}:null,b:k=>k>=.5?{}:null,over:k=>1-Math.abs(2*k-1),oc:'#fff'},
 slideL:{n:'右邊滑進來',a:()=>({}),b:(k,W)=>({dx:(1-k)*W})},
 slideR:{n:'左邊滑進來',a:()=>({}),b:(k,W)=>({dx:-(1-k)*W})},
 slideU:{n:'下面滑上來',a:()=>({}),b:(k,W,H)=>({dy:(1-k)*H})},
 slideD:{n:'上面滑下來',a:()=>({}),b:(k,W,H)=>({dy:-(1-k)*H})},
 push:{n:'往左推走',a:(k,W)=>({dx:-k*W}),b:(k,W)=>({dx:(1-k)*W})},
 pushR:{n:'往右推走',a:(k,W)=>({dx:k*W}),b:(k,W)=>({dx:-(1-k)*W})},
 pushU:{n:'往上推走',a:(k,W,H)=>({dy:-k*H}),b:(k,W,H)=>({dy:(1-k)*H})},
 pushD:{n:'往下推走',a:(k,W,H)=>({dy:k*H}),b:(k,W,H)=>({dy:-(1-k)*H})},
 wipe:{n:'往右擦除',a:()=>({}),b:k=>({clip:(x,W,H)=>x.rect(0,0,W*k,H)})},
 wipeL:{n:'往左擦除',a:()=>({}),b:k=>({clip:(x,W,H)=>x.rect(W*(1-k),0,W*k,H)})},
 wipeD:{n:'往下擦除',a:()=>({}),b:k=>({clip:(x,W,H)=>x.rect(0,0,W,H*k)})},
 wipeU:{n:'往上擦除',a:()=>({}),b:k=>({clip:(x,W,H)=>x.rect(0,H*(1-k),W,H*k)})},
 circle:{n:'圓形展開',a:()=>({}),b:k=>({clip:(x,W,H)=>{x.arc(W/2,H/2,k*Math.hypot(W,H)/2,0,Math.PI*2);}})},
 clock:{n:'時鐘轉開',a:()=>({}),b:k=>({clip:(x,W,H)=>{x.moveTo(W/2,H/2);x.arc(W/2,H/2,Math.hypot(W,H),-Math.PI/2,-Math.PI/2+k*Math.PI*2);x.closePath();}})},
 vSplit:{n:'左右對開',a:()=>({}),b:k=>({clip:(x,W,H)=>x.rect(W/2*(1-k),0,W*k,H)})},
 hSplit:{n:'上下對開',a:()=>({}),b:k=>({clip:(x,W,H)=>x.rect(0,H/2*(1-k),W,H*k)})},
 blinds:{n:'橫向百葉窗',a:()=>({}),b:k=>({clip:(x,W,H)=>{for(let i=0;i<8;i++)x.rect(0,i*H/8,W,H/8*k);}})},
 blindsV:{n:'直向百葉窗',a:()=>({}),b:k=>({clip:(x,W,H)=>{for(let i=0;i<10;i++)x.rect(i*W/10,0,W/10*k,H);}})},
 zoom:{n:'放大切入',a:()=>({}),b:k=>({sc:.6+.4*k,al:k})},
 zoomThrough:{n:'穿越放大',order:'ba',a:k=>({sc:1+k*.8,al:1-k}),b:()=>({})},
 spin:{n:'旋轉進入',a:()=>({}),b:k=>({rot:-(1-k)*1.1,sc:.2+.8*k,al:Math.min(1,k*2)})},
 whip:{n:'快速甩動',a:(k,W)=>({dx:-k*W*.5,blur:k*28}),b:(k,W)=>({dx:(1-k)*W*.5,blur:(1-k)*28,al:k})},
 /* v21：短影音常用的動感轉場（做法參考市面外掛，名字和畫法自己的） */
 zoomBlur:{n:'衝刺放大（模糊穿越）',g:'動感',a:k=>k<.5?{sc:1+k*1.2,blur:k*40}:null,b:k=>k>=.5?{sc:1+(1-k)*.8,blur:(1-k)*40}:null},
 spinBlur:{n:'旋轉甩入',g:'動感',a:k=>k<.5?{rot:k*1.4,sc:1+k*.7,blur:k*30}:null,b:k=>k>=.5?{rot:-(1-k)*1.4,sc:1+(1-k)*.7,blur:(1-k)*30}:null},
 stretchTr:{n:'橫向拉扯',g:'動感',a:k=>k<.5?{sx:1+k*3,blur:k*30}:null,b:k=>k>=.5?{sx:1+(1-k)*3,blur:(1-k)*30}:null},
 rollU:{n:'往上翻滾',g:'動感',a:(k,W,H)=>({dy:-k*H,blur:Math.sin(k*Math.PI)*24}),b:(k,W,H)=>({dy:(1-k)*H,blur:Math.sin(k*Math.PI)*24})},
 rollL:{n:'往左翻滾',g:'動感',a:(k,W)=>({dx:-k*W,blur:Math.sin(k*Math.PI)*24}),b:(k,W)=>({dx:(1-k)*W,blur:Math.sin(k*Math.PI)*24})},
 flip:{n:'翻牌',g:'動感',a:k=>k<.5?{sx:Math.max(.002,Math.cos(k*Math.PI))}:null,b:k=>k>=.5?{sx:Math.max(.002,-Math.cos(k*Math.PI))}:null},
 pop:{n:'彈出來',g:'動感',a:()=>({}),b:k=>({sc:Math.max(.01,1+2.7*Math.pow(k-1,3)+1.7*Math.pow(k-1,2)),al:Math.min(1,k*3)})},
 quake:{n:'地震切換',g:'動感',a:(k,W,H)=>k<.5?quakeSp(k,W,H):null,b:(k,W,H)=>k>=.5?quakeSp(k,W,H):null},
 flashBright:{n:'過曝閃切',g:'光感',a:k=>k<.5?{fl:'brightness('+Math.round(100+k*2*350)+'%)'}:null,b:k=>k>=.5?{fl:'brightness('+Math.round(100+(1-k)*2*350)+'%)'}:null},
 blurWhite:{n:'模糊轉白',g:'光感',a:k=>k<.5?{blur:k*50}:null,b:k=>k>=.5?{blur:(1-k)*50}:null,over:k=>(1-Math.abs(2*k-1))*.9,oc:'#fff'},
 leakTr:{n:'漏光溶解',g:'光感',a:()=>({}),b:k=>({al:k}),ov:(x,k,W,H)=>ovLeak(x,W,H,(1-Math.abs(2*k-1))*1.3,k*3)},
 sweep:{n:'光線掃過',g:'光感',a:()=>({}),b:k=>({al:clamp((k-.3)/.4,0,1)}),ov:(x,k,W,H)=>{x.save();x.globalCompositeOperation='screen';const p=-.4+k*1.8,g=x.createLinearGradient(W*p-W*.3,0,W*p+W*.3,H*.4);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.5,'rgba(255,250,235,.95)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,W,H);x.restore();}},
 glitchTr:{n:'故障切換',g:'故障風',a:k=>k<.5?{}:null,b:k=>k>=.5?{}:null,post:(x,k)=>glitchPost(x,1-Math.abs(2*k-1),k)},
 pixelTr:{n:'像素化切換',g:'故障風',a:k=>k<.5?{pix:k*2}:null,b:k=>k>=.5?{pix:(1-k)*2}:null},
 tvOff:{n:'電視關機',g:'故障風',a:k=>k<.35?{sy:Math.max(.006,1-k/.35),fl:'brightness('+Math.round(100+k*600)+'%)'}:k<.5?{sy:.006,sx:Math.max(.006,1-(k-.35)/.15),fl:'brightness(300%)'}:null,b:k=>k>=.5?{al:(k-.5)*2}:null}
};
function quakeSp(k,W,H){const m=Math.sin(k*Math.PI),f=Math.floor(k*40);return{dx:(rnd(f*1.7)-.5)*W*.12*m,dy:(rnd(f*2.3+5)-.5)*H*.08*m,rot:(rnd(f*3.1+2)-.5)*.08*m,sc:1+.12*m,blur:m*6};}
/* 整張畫面切成橫條左右錯開（故障感），直接改畫布上已經畫好的東西 */
function glitchPost(x,amt,k){if(amt<=.02)return;const cv0=x.canvas,w=cv0.width,h=cv0.height,sn=wk(9,w,h),sx=sn.getContext('2d');sx.clearRect(0,0,w,h);sx.drawImage(cv0,0,0);const f=Math.floor(k*30);
  x.save();x.setTransform(1,0,0,1,0,0);for(let i=0;i<12;i++){if(rnd(f*3.1+i*7.7)>.35+.6*amt)continue;const y=rnd(f+i*1.7)*h,hh=h*(.02+.09*rnd(f+i*5.3)),off=(rnd(f*2+i*3.3)-.5)*w*.35*amt;x.drawImage(sn,0,y,w,hh,off,y,w,hh);}
  x.globalCompositeOperation='screen';x.globalAlpha=.5*amt;x.fillStyle=rnd(f)>.5?'#ff0050':'#00e0ff';x.fillRect(0,rnd(f+.5)*h,w,h*.015);x.restore();}
const TRN=Object.keys(TRX).map(id=>[id,TRX[id].n]);
function applySpec(x,sp,W,H){if(!sp)return;x.translate(sp.dx||0,sp.dy||0);if(sp.sc!=null||sp.rot||sp.sx!=null||sp.sy!=null){x.translate(W/2,H/2);if(sp.rot)x.rotate(sp.rot);const q=sp.sc==null?1:sp.sc;x.scale(q*(sp.sx==null?1:sp.sx),q*(sp.sy==null?1:sp.sy));x.translate(-W/2,-H/2);}x.beginPath();if(sp.clip)sp.clip(x,W,H);else x.rect(0,0,W,H);x.clip();}
function adjPrev(c){if(!c||c.kind==='text'||trackKind(c.track)!=='v')return null;const m=mediaOf(c);if(!m||m.kind==='audio')return null;return P.clips.find(k=>k!==c&&k.track===c.track&&(k.nest||0)===(c.nest||0)&&k.kind!=='text'&&Math.abs(k.start+k.dur-c.start)<.06&&mediaOf(k)&&mediaOf(k).kind!=='audio')||null;}
const trD=c=>Math.min(c.tr.d,c.dur*.9);
/* v582 轉場跨在接點上：c.tr.o＝轉場有多少在接點前面（0＝從接點開始、0.5＝跨在中間、1＝到接點結束；沒寫＝0，舊專案不變）。
   trO(c) 比例（巢狀片段只能從接點開始）、trPre(c) 接點前幾秒、trPost(c) 接點後幾秒 */
const trO=c=>c.tr&&c.kind!=='nest'?clamp(+c.tr.o||0,0,1):0;
const trPost=c=>trD(c)*(1-trO(c));
function trPre(c){const o=trO(c);if(!o)return 0;const p=adjPrev(c);return p?Math.min(trD(c)*o,p.dur*.9):0;}
/* 新加的轉場放哪裡：兩邊剪掉的素材都夠長就跨在中間，只有一邊夠就放那一邊（跟 Premiere 一樣），都不夠就從接點開始（上一段停在最後一格） */
function trAuto(c,d){const p=adjPrev(c);if(!p||c.kind==='nest'||p.kind==='nest')return 0;const im=k=>(mediaOf(k)||{}).kind==='image',left=(k,head)=>{if(im(k))return 1e9;const m=mediaOf(k)||{},sp=k.speed||1;if(k.vr||!m.dur)return 0;return head!==!!k.rev?(k.in||0)/sp:(m.dur-(k.in||0)-k.dur*sp)/sp;},a=left(p,false),b=left(c,true),e=.02;return a+e>=d/2&&b+e>=d/2?.5:a+e>=d?0:b+e>=d?1:0;}
function trNew(c,type,d){return{type,d,o:trAuto(c,Math.min(d,c.dur*.9))};}
function trK(c){if(!c||!c.tr||!(c.tr.d>0))return null;const d=trD(c),o=trO(c);if(P.t<c.start-d*o||P.t>=c.start+d*(1-o))return null;const pre=trPre(c);if(P.t<c.start-pre||!adjPrev(c))return null;return ease(clamp((P.t-c.start+pre)/(pre+d*(1-o)),0,1));}
function ghostPairs(){const o=[];for(const c of P.clips)if(c.tr&&trK(c)!=null)o.push([adjPrev(c),c]);return o;}
function ghostSet(){const s=new Set();for(const g of ghostPairs())s.add(g[0].id);return s;}
/* ---------- 播放引擎 ---------- */
/* 每個片段有自己的播放元件。影片有「預覽用小檔」時：畫面用小檔（el，靜音），聲音另外用原檔的 audio 元件（au）播。
   匯出時一律用原檔（useOrig）。 */
let useOrig=false;
function srcOf(m,c){if(useOrig||m.kind!=='video'||!proxyOn)return m.url;if(c&&m.parts&&m.parts.length){const b=Math.min(m.dur,c.in+c.dur*(c.speed||1)),p=m.parts.find(p=>pxHas(p.done,m,c.in,b));if(p)return p.url;}return m.proxy||m.url;}
/* 跳時間一律走 seekTo：跳完（seeked）之前這個元件的畫面不算數，draw() 會留著上一張 */
function seekTo(e,t){e._ok=false;e.currentTime=t;}
function mkMediaEl(tag,url,t){const e=document.createElement(tag);e.preload='auto';e.playsInline=true;e._ok=false;e.addEventListener('seeked',()=>{e._ok=true;e._new=performance.now();});e.addEventListener('loadeddata',()=>{if(!e.seeking)e._ok=true;});e.src=url;e.currentTime=t;return e;}
function wireAudio(e,r){if(actx){try{r.node=actx.createMediaElementSource(e);r.gain=actx.createGain();r.node.connect(r.gain);r.gain.connect(master);}catch(err){}}}
function ensureEl(c){let r=elMap.get(c.id);const m=mediaOf(c),url=srcOf(m,c),sp=!exporting&&m.kind==='video'&&!!window.pvc&&pvc.split(c);if(r&&r.url===url&&(P.playing||!sp||r.au||exporting))return r;if(r)dropEl(c.id);
  /* v437：匯出時用依序解碼（shared/vidread.js），不用每一格跳一次；倒轉的照舊 */const fastV=exporting&&exporting.fast&&m.kind==='video'&&!c.rev&&window.rabyVid&&(url===m.url||exporting.bg||(window.prFlow&&prFlow.own(url))),px=url!==m.url,e=fastV?rabyVid.el():mkMediaEl(m.kind==='audio'?'audio':'video',url,c.in);if(fastV){e.src=url;r={el:e,au:null,gain:null,node:null,url};elMap.set(c.id,r);return r;}r={el:e,au:null,gain:null,node:null,url};
  if(px||sp){e.muted=true;r.au=mkMediaEl('audio',m.url,c.in);wireAudio(r.au,r);}else wireAudio(e,r);
  elMap.set(c.id,r);return r;}
function dropEl(id){const r=elMap.get(id);if(!r)return;for(const e of[r.el,r.au])if(e){try{e.pause();e.removeAttribute('src');e.load();}catch(err){}}try{r.node&&r.node.disconnect();r.gain&&r.gain.disconnect();}catch(err){}elMap.delete(id);}
function dropAllEls(){for(const id of[...elMap.keys()])dropEl(id);draw.ok=false;}
function fadeK(c,t){let k=1;if(c.fadeIn>0)k=Math.min(k,(t-c.start)/c.fadeIn);if(c.fadeOut>0)k=Math.min(k,(c.start+c.dur-t)/c.fadeOut);return clamp(k,0,1);}
/* v626：拖播放頭時，影片剛找到一格、還沒畫出來就又被叫去找下一格，所以手不停畫面就一直不動。
   找到的那格（_new）先畫出來再找下一格；只在畫面迴圈裡等（inLoop），匯出、截圖直接叫 sync 的不等 */
let inLoop=false;function freshHeld(e){return inLoop&&!exporting&&e._new&&performance.now()-e._new<250;}
/* 讓一個播放元件跟上時間軸：差太多才跳（跳完 0.8 秒內不再跳，避免一直找畫面），差一點用快慢追 */
/* 播放中要跳之前先留一張，跳的時候這層才不會停住或變黑 */
function snapEl(e){if(e.tagName!=='VIDEO'||e.readyState<2||e.seeking||!e.videoWidth)return;const k=Math.min(1,640/e.videoWidth),c=e._snap||(e._snap=document.createElement('canvas')),w=Math.round(e.videoWidth*k),h=Math.round(e.videoHeight*k);if(c.width!==w||c.height!==h){c.width=w;c.height=h;}try{c.getContext('2d').drawImage(e,0,0,w,h);}catch(_){}}
/* v441：原檔不大，但這台電腦播不動（一直追不上時間軸）→ 自動也做一份輕的 */
function pxLag(c){const m=mediaOf(c);if(!m||m.kind!=='video'||exporting||m.proxy||m.proxyState||m.w*m.h<8e5||(P.rate||1)>1)return;m._lag=(m._lag||0)+1;if(m._lag>=3)queueProxy(m,true);}
function drive(e,c,active,want){let rate=Math.min(16,c.speed*(P.playing&&!exporting?(P.rate||1):1));const now=performance.now();
  if(active){if(P.playing){const drift=e.currentTime-want;
      if(e.paused){if(Math.abs(drift)>.05&&!e.seeking){snapEl(e);seekTo(e,want);e._sk=now;}e.play().catch(()=>{});}
      else if(Math.abs(drift)>.4&&!e.seeking&&!(now-(e._sk||0)<800)){pxLag(c);snapEl(e);seekTo(e,want+.05*c.speed);e._sk=now;}
      else if(drift<-.04)rate=c.speed*(drift<-.2?1.5:1.15);else if(drift>.04)rate=c.speed*(drift>.2?.6:.87);}
    else{if(!e.paused)e.pause();if(!e.seeking&&!freshHeld(e)&&Math.abs(e.currentTime-want-(exporting?0:.004))>(exporting?.0015:.008))seekTo(e,exporting?want+.0008:want+.004);}/* 匯出：剛好落在兩格交界時要拿後面那格，不然會重複一格。停著看也一樣：播放頭都在格上，瀏覽器有時給前一格，所以多推 0.004 秒（v575） */
    if(Math.abs(e.playbackRate-rate)>.001)e.playbackRate=rate;}
  else{if(!e.paused)e.pause();if(P.playing&&c.start>P.t&&c.start-P.t<1.2&&!e.seeking&&Math.abs(e.currentTime-c.in)>.05)seekTo(e,c.in);}}
/* v57：只替播放頭附近（前 3 秒到後 1.5 秒）的片段開影片元件。以前每個片段都開一個，片段一多（幾百段 4K）分頁會當掉 */
const NEAR_PRE=3,NEAR_POST=1.5;
function nearT(c,t){return t>=c.start-NEAR_PRE&&t<=c.start+c.dur+NEAR_POST;}
function sync(){if(window.pvc&&!exporting)pvc.tick();const gh=new Map(),gb=new Set(),ghNear=new Set();for(const[a,b]of ghostPairs()){if(P.t>=a.start+a.dur-1e-6)gh.set(a.id,b);if(P.t<b.start-1e-6){gb.add(b.id);ghNear.add(b.id);}if(nearT(a,P.t)||nearT(b,P.t))ghNear.add(a.id);}
  for(const c of P.clips){if(c.kind==='text')continue;const m=mediaOf(c);if(!m||m.kind==='image'||m.missing)continue;if(exporting&&exporting.bg&&(m.kind==='audio'||!(P.t>=c.start-.2&&P.t<c.start+c.dur+.2)&&!ghNear.has(c.id)))continue;
    if(!nearT(c,P.t)&&!ghNear.has(c.id)){if(elMap.has(c.id))dropEl(c.id);continue;}
    const r=ensureEl(c),e=r.el;
    if(gh.has(c.id)){/* v576：上一段剪掉的尾巴還有素材就繼續動，不夠長才停在最後一格 */const b=gh.get(c.id),w2=c.in+c.dur*c.speed+(P.t-b.start)*c.speed;if(m.kind==='video'&&!c.vr&&!c.rev&&w2<m.dur-.06){if(r.gain)r.gain.gain.value=0;else e.volume=0;if(r.au&&!r.au.paused)r.au.pause();drive(e,c,true,w2);continue;}
      const w=Math.max(0,Math.min(c.in+c.dur*c.speed-.03,m.dur-.05));if(r.gain)r.gain.gain.value=0;else e.volume=0;for(const x of[e,r.au])if(x){if(!x.paused)x.pause();if(!x.seeking&&Math.abs(x.currentTime-w)>.15)seekTo(x,w);}continue;}
    if(gb.has(c.id)){/* v582：轉場在接點前面就開始，下一段先靜音跑剪掉的開頭，不夠長停在第一格 */if(r.gain)r.gain.gain.value=0;else e.volume=0;if(r.au&&!r.au.paused)r.au.pause();const w=(c.in||0)+(P.t-c.start)*c.speed;if(m.kind==='video'&&!c.vr&&!c.rev&&w>=0){drive(e,c,true,w);continue;}if(!e.paused)e.pause();const w0=c.rev?Math.max(0,Math.min(c.in+c.dur*c.speed-.03,m.dur-.05)):c.vr?srcAt(c,c.start):Math.max(0,c.in||0);if(!e.seeking&&Math.abs(e.currentTime-w0)>.05)seekTo(e,w0);continue;}
    const nw=c.nest?nestWin(c):null,active=P.t>=c.start&&P.t<c.start+c.dur&&(!nw||(P.t>=nw[0]&&P.t<nw[1])),want=c.vr?srcAt(c,P.t):c.in+(P.t-c.start)*c.speed,vol=active&&trackAudible(c)?(c.mute?0:c.vol*trackVol(c))*fadeK(c,P.t)*duckK(c,P.t):0;
    if(r.gain&&r.bus!==c.track){const b=busFor(c.track);if(b){try{r.gain.disconnect();}catch(e){}r.gain.connect(b);r.bus=c.track;}}
    if(r.gain)r.gain.gain.value=vol;else (r.au||e).volume=clamp(vol,0,1);
    if(m.kind==='video'&&window.pvc&&pvc.skip&&!exporting&&(r.au||c.mute||!trackAudible(c))){if(!e.paused)e.pause();}else drive(e,c,active,want);if(r.au)drive(r.au,c,active,want);}}
const ease=k=>k*k*(3-2*k);
/* ---------- 特效庫（自己畫的同類效果，不是 Adobe 外掛） ---------- */
const rnd=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
let _wk=[];function wk(i,w,h){let c=_wk[i];if(!c)c=_wk[i]=document.createElement('canvas');if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c;}
let _noise=null;function noiseTile(){if(_noise)return _noise;const c=document.createElement('canvas');c.width=c.height=160;const x=c.getContext('2d'),im=x.createImageData(160,160);for(let i=0;i<im.data.length;i+=4){const v=Math.floor(rnd(i*.37)*255);im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;}x.putImageData(im,0,0);return _noise=c;}
let _scan=null;function scanTile(){if(_scan)return _scan;const c=document.createElement('canvas');c.width=4;c.height=4;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,4,1.6);return _scan=c;}
const ovTint=(x,W,H,col,al,mode)=>{x.save();x.globalCompositeOperation=mode||'soft-light';x.globalAlpha*=al;x.fillStyle=col;x.fillRect(0,0,W,H);x.restore();};
const ovGrad=(x,W,H,c1,c2,al)=>{x.save();x.globalCompositeOperation='soft-light';x.globalAlpha*=al;const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,c1);g.addColorStop(1,c2);x.fillStyle=g;x.fillRect(0,0,W,H);x.restore();};
const ovVig=(x,W,H,al)=>{x.save();x.globalAlpha*=Math.min(1,al);const g=x.createRadialGradient(W/2,H/2,Math.min(W,H)*.25,W/2,H/2,Math.hypot(W,H)*.55);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.92)');x.fillStyle=g;x.fillRect(0,0,W,H);x.restore();};
const ovGrain=(x,W,H,al,t)=>{x.save();x.globalCompositeOperation='overlay';x.globalAlpha*=al;const n=noiseTile(),k=Math.max(1,W/540),f=Math.floor(t*24);x.translate(-rnd(f)*160*k,-rnd(f+9)*160*k);x.scale(k,k);x.fillStyle=x.createPattern(n,'repeat');x.fillRect(0,0,(W+160*k)/k,(H+160*k)/k);x.restore();};
const ovScan=(x,W,H,al)=>{x.save();x.globalAlpha*=al;const k=Math.max(1,H/540);x.scale(k,k);x.fillStyle=x.createPattern(scanTile(),'repeat');x.fillRect(0,0,W/k,H/k);x.restore();};
const ovLeak=(x,W,H,al,t)=>{x.save();x.globalCompositeOperation='screen';x.globalAlpha*=al;const p=(t*.18)%1,cx=W*(-.1+1.2*p),g=x.createRadialGradient(cx,H*.2,0,cx,H*.2,H*.7);g.addColorStop(0,'rgba(255,150,60,.95)');g.addColorStop(.5,'rgba(255,70,110,.45)');g.addColorStop(1,'rgba(255,70,110,0)');x.fillStyle=g;x.fillRect(0,0,W,H);const g2=x.createRadialGradient(W*(1-p),H*.9,0,W*(1-p),H*.9,H*.5);g2.addColorStop(0,'rgba(120,160,255,.6)');g2.addColorStop(1,'rgba(120,160,255,0)');x.fillStyle=g2;x.fillRect(0,0,W,H);x.restore();};
const EFX={
 denoiseV:{g:'修正畫面',n:'減少雜訊（夜拍、高感光）',d:50,fix:true},/* 這兩個在 shared/prmorph.js，套在最前面（調色之前） */
 skinV:{g:'修正畫面',n:'磨皮（留皮膚紋理）',d:50,fix:true},
 skinB:{g:'修正畫面',n:'膚色透亮',d:40,fix:true},
 unfish:{g:'修正畫面',n:'廣角拉直（運動相機、超廣角）',d:50,fix:true},
 cine:{g:'調色風格',n:'電影感（青橘色調）',d:70,f:a=>[`contrast(${100+16*a}%)`,`saturate(${100-10*a}%)`],o:(x,W,H,a)=>ovGrad(x,W,H,'#1d7f95','#ff8a3d',.5*a)},
 retro:{g:'調色風格',n:'復古底片',d:60,f:a=>[`sepia(${45*a}%)`,`contrast(${100+10*a}%)`,`saturate(${100+25*a}%)`],o:(x,W,H,a,t)=>{ovGrain(x,W,H,.5*a,t);ovVig(x,W,H,.55*a);}},
 bw:{g:'調色風格',n:'黑白',d:100,f:a=>[`grayscale(${100*a}%)`,`contrast(${100+8*a}%)`]},
 sepia:{g:'調色風格',n:'懷舊褐色',d:80,f:a=>[`sepia(${100*a}%)`]},
 cool:{g:'調色風格',n:'冷色調',d:60,f:a=>[`saturate(${100-8*a}%)`],o:(x,W,H,a)=>ovTint(x,W,H,'#3a7bd5',.5*a)},
 warm:{g:'調色風格',n:'暖色調',d:60,f:a=>[`saturate(${100+10*a}%)`],o:(x,W,H,a)=>ovTint(x,W,H,'#ff9a3c',.5*a)},
 vivid:{g:'調色風格',n:'鮮豔',d:60,f:a=>[`saturate(${100+60*a}%)`,`contrast(${100+10*a}%)`]},
 fade:{g:'調色風格',n:'霧面褪色',d:60,f:a=>[`contrast(${100-22*a}%)`,`brightness(${100+10*a}%)`,`saturate(${100-25*a}%)`]},
 invert:{g:'調色風格',n:'負片',d:100,f:a=>[`invert(${100*a}%)`]},
 dream:{g:'調色風格',n:'夢幻柔光',d:60,glow:true,f:a=>[`brightness(${100+8*a}%)`,`saturate(${100+15*a}%)`],o:(x,W,H,a)=>ovTint(x,W,H,'#ffd6f0',.25*a)},
 blur:{g:'畫面效果',n:'模糊',d:40,f:(a,W)=>[`blur(${(a*14*W/1080).toFixed(1)}px)`]},
 glow:{g:'畫面效果',n:'發光（亮處暈開）',d:60,glow:true},
 vignette:{g:'畫面效果',n:'暈影（四周變暗）',d:60,o:(x,W,H,a)=>ovVig(x,W,H,a)},
 grain:{g:'畫面效果',n:'底片顆粒',d:50,o:(x,W,H,a,t)=>ovGrain(x,W,H,.9*a,t)},
 leak:{g:'畫面效果',n:'漏光',d:60,o:(x,W,H,a,t)=>ovLeak(x,W,H,a,t)},
 scan:{g:'畫面效果',n:'掃描線',d:50,o:(x,W,H,a)=>ovScan(x,W,H,.35*a)},
 letterbox:{g:'畫面效果',n:'電影黑邊',d:50,o:(x,W,H,a)=>{const h=H*(.06+.12*a);x.fillStyle='#000';x.fillRect(0,0,W,h);x.fillRect(0,H-h,W,h);}},
 mosaic:{g:'畫面效果',n:'馬賽克',d:40,src:true},
 mirror:{g:'畫面效果',n:'鏡像（左右對稱）',d:100,mirror:true},
 focus:{g:'畫面效果',n:'中間清楚四周模糊',d:60,focus:true},
 shake:{g:'動態',n:'手持抖動',d:40,xf:(a,t,W,H,o)=>{const f=Math.floor(t*24);o.dx+=(rnd(f*1.3)-.5)*W*.03*a;o.dy+=(rnd(f*2.1+4)-.5)*H*.03*a;o.sc*=1+.03*a;}},
 pulse:{g:'動態',n:'心跳放大（跟著節奏跳）',d:50,xf:(a,t,W,H,o)=>{const p=Math.max(0,Math.sin(t*Math.PI*4));o.sc*=1+.10*a*Math.pow(p,4);}},
 smooth:{g:'動態',n:'鏡頭晃動（順順的）',d:40,xf:(a,t,W,H,o)=>{o.dx+=(Math.sin(t*2.1)+.5*Math.sin(t*5.3+1))*W*.012*a;o.dy+=(Math.sin(t*1.7+2)+.5*Math.sin(t*4.1))*H*.012*a;o.rot+=Math.sin(t*1.3)*.012*a;o.sc*=1+.05*a;}},
 sway:{g:'動態',n:'左右搖擺',d:50,xf:(a,t,W,H,o)=>{o.rot+=Math.sin(t*Math.PI*1.2)*.09*a;}},
 spinFx:{g:'動態',n:'一直轉',d:40,xf:(a,t,W,H,o,lt)=>{o.rot+=lt*a*2.5;}},
 popIn:{g:'動態',n:'彈跳出現',d:100,xf:(a,t,W,H,o,lt)=>{const p=clamp(lt/.45,0,1),q=p>=1?1:1+2.7*Math.pow(p-1,3)+1.7*Math.pow(p-1,2);o.sc*=1-(1-Math.max(.01,q))*a;o.al*=Math.min(1,p*3);}},
 popOut:{g:'動態',n:'結尾縮小消失',d:100,xf:(a,t,W,H,o,lt,d)=>{const p=clamp((d-lt)/.35,0,1);o.sc*=1-(1-p*p)*a;o.al*=p<1?Math.min(1,p*2):1;}},
 zoomIn:{g:'動態',n:'慢慢推近',d:50,xf:(a,t,W,H,o,lt,d)=>{o.sc*=1+.35*a*clamp(lt/Math.max(.1,d),0,1);}},
 zoomOut:{g:'動態',n:'慢慢拉遠',d:50,xf:(a,t,W,H,o,lt,d)=>{o.sc*=1+.35*a*(1-clamp(lt/Math.max(.1,d),0,1));}},
 flicker:{g:'動態',n:'閃爍',d:40,xf:(a,t,W,H,o)=>{o.al*=1-.45*a*rnd(Math.floor(t*18));}},
 shadow:{g:'圖片、LOGO',n:'投影',d:60,f:(a,W)=>['drop-shadow(0 '+(a*12*W/1080).toFixed(1)+'px '+(a*18*W/1080).toFixed(1)+'px rgba(0,0,0,.7))']},
 longShadow:{g:'圖片、LOGO',n:'長陰影（斜斜拖很長）',d:50,ls:true},
 stroke:{g:'圖片、LOGO',n:'白色描邊（去背圖用）',d:40,st:true},
 rgb:{g:'故障風',n:'RGB 色差',d:40,src:true},
 glitch:{g:'故障風',n:'故障',d:50,src:true},
 vhs:{g:'故障風',n:'VHS 錄影帶',d:60,src:true,f:a=>['saturate(130%)','blur(.6px)'],o:(x,W,H,a,t)=>{ovScan(x,W,H,.4*a);ovGrain(x,W,H,.6*a,t);}},
 chroma:{g:'去背合成',n:'綠幕去背',d:60,src:true}
};
const EFN=Object.keys(EFX);
function fxSrc(F,src,sw,sh,t){let s=src;const k=Math.min(1,960/sw),tw=Math.max(2,Math.round(sw*k)),th=Math.max(2,Math.round(sh*k));let smooth=true,cur=null;
  const base=()=>{if(!cur){cur=wk(1,tw,th);const x=cur.getContext('2d');x.clearRect(0,0,tw,th);x.drawImage(s,0,0,tw,th);}return cur;};
  const rgb=(a)=>{const b=base(),dx=Math.max(1,Math.round(tw*(.004+a*.03))),o=wk(2,tw,th),ox=o.getContext('2d');ox.clearRect(0,0,tw,th);ox.globalCompositeOperation='lighter';
    [['#f00',-dx],['#0f0',0],['#00f',dx]].forEach(([col,off],i)=>{const c=wk(3+i,tw,th),cx=c.getContext('2d');cx.globalCompositeOperation='source-over';cx.clearRect(0,0,tw,th);cx.drawImage(b,0,0);cx.globalCompositeOperation='multiply';cx.fillStyle=col;cx.fillRect(0,0,tw,th);ox.drawImage(c,off,0);});cur=o;};
  for(const f of F){const E=EFX[f.t];if(!E||!E.src)continue;const a=f.a/100;
    if(f.t==='mosaic'){const q=Math.max(6,Math.round(8+a*50)),mw=Math.max(2,Math.round(tw/q)),mh=Math.max(2,Math.round(th/q)),c=wk(6,mw,mh);c.getContext('2d').drawImage(cur||s,0,0,mw,mh);cur=c;smooth=false;}
    else if(f.t==='rgb')rgb(a);
    else if(f.t==='glitch'){const b=base(),o=wk(7,tw,th),ox=o.getContext('2d');ox.clearRect(0,0,tw,th);ox.drawImage(b,0,0);const fr=Math.floor(t*10);for(let i=0;i<9;i++){if(rnd(fr*3.1+i*7.7)>.45+.35*(1-a))continue;const y=rnd(fr+i*1.7)*th,h=th*(.02+.09*rnd(fr+i*5.3)),off=(rnd(fr*2+i*3.3)-.5)*tw*.25*a;ox.drawImage(b,0,y,tw,h,off,y,tw,h);}cur=o;rgb(.25*a);}
    else if(f.t==='vhs'){const b=base(),o=wk(7,tw,th),ox=o.getContext('2d');ox.clearRect(0,0,tw,th);ox.drawImage(b,0,0);const fr=Math.floor(t*15),y=th*(.8+.15*rnd(fr)),h=th*.04;ox.drawImage(b,0,y,tw,h,tw*.02*(rnd(fr+3)-.3)*a*4,y,tw,h);cur=o;rgb(.12*a);}
    else if(f.t==='chroma'){const b=base(),x=b.getContext('2d'),im=x.getImageData(0,0,tw,th),d=im.data,lo=8+(1-a)*70,hi=lo+45;for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],bl=d[i+2],mx=Math.max(r,bl),m=g-mx;if(m>lo*.35){let al=1-Math.min(1,Math.max(0,(m-lo)/(hi-lo)));d[i+3]=al*d[i+3];if(g>mx)d[i+1]=mx+(g-mx)*.35;}}x.putImageData(im,0,0);}
  }
  return {s:cur||s,smooth};}
/* v441：很大的照片，預覽時自動用縮小的那份（長邊 2560），輸出、截圖用原圖；放很大又停著看時也用原圖 */
function pvImg(m,c){if(exporting||fullDraw.on||!m.img||m.w*m.h<6e6||(!P.playing&&(c.scale||1)>1.6))return m.img;if(!m._pv||m._pvOf!==m.img){const k=2560/Math.max(m.w,m.h);if(k>=1)return m.img;const q=document.createElement('canvas');q.width=Math.max(1,Math.round(m.w*k));q.height=Math.max(1,Math.round(m.h*k));const x=q.getContext('2d');x.imageSmoothingQuality='high';try{x.drawImage(m.img,0,0,q.width,q.height);}catch(e){return m.img;}m._pv=q;m._pvOf=m.img;}return m._pv;}
function drawVisual(c,sp){if(c.kind==='nest'){if(nestDraw)nestDraw(c,sp);return;}const m=mediaOf(c);if(!m||m.missing)return;let src,sw,sh;
  if(m.kind==='image'){src=pvImg(m,c);sw=m.w;sh=m.h;}else{const r=elMap.get(c.id);if(!r)return;const e=r.el;if(!exporting&&P.playing&&e._snap&&(e.readyState<2||e.seeking||e._ok===false)){src=e._snap;sw=src.width;sh=src.height;const k=(m.w||sw)/sw;if(k>1){sw*=k;sh*=k;}}else{if(e.readyState<2)return;src=e;sw=e.videoWidth;sh=e.videoHeight;}}
  if(!sw||!sh)return;renderClip(ctx,P.w,P.h,c,src,sw,sh,P.t,sp);}
const _bcs=new Map();function blurCv(w,h){const k=w+'x'+h;let c=_bcs.get(k);if(!c){if(_bcs.size>8)_bcs.clear();c=document.createElement('canvas');c.width=w;c.height=h;_bcs.set(k,c);}return c;}
function renderClip(x,W,H,c,src,sw,sh,t,sp){const pin=c.fadeIn>0?ease(clamp((t-c.start)/c.fadeIn,0,1)):1,pout=c.fadeOut>0?ease(clamp((c.start+c.dur-t)/c.fadeOut,0,1)):1;let pr=clamp((t-c.start)/c.dur,0,1);
  let al=c.op,dx=0,dy=0,sc=c.scale,wipe=1,pin2=pin,pout2=pout,pr2=pr;
  if(sp){if(sp.ghost){pin2=1;pout2=1;pr2=sp.pre?0:1;}else pin2=1;if(sp.al!=null)al*=sp.al;}
  const fx=(type,k,dir)=>{if(k>=1)return;type=type||'fade';if(type==='fade')al*=k;else if(type==='slideL')dx+=(1-k)*W*dir;else if(type==='slideU')dy+=(1-k)*H*dir;else if(type==='zoom'){sc*=1+(1-k)*.3;al*=k;}else if(type==='wipe')wipe=Math.min(wipe,k);};
  /* 進場／出場：舊的五種照舊；其他轉場名稱＝用轉場庫的「進來」那半段（出場是倒著播） */
  const ioT=[];let spI=null,spO=null;
  if(LEGT.has(c.inT||'fade'))fx(c.inT,pin2,1);else if(pin2<1&&TRX[c.inT]){const T=TRX[c.inT];spI=ioSpec(T,pin2,true,W,H);ioT.push([T,pin2]);if(!spI){ioT.forEach(([T,k])=>trOver(x,T,k,W,H));return;}}
  if(LEGT.has(c.outT||'fade'))fx(c.outT,pout2,-1);else if(pout2<1&&TRX[c.outT]){const T=TRX[c.outT];spO=ioSpec(T,pout2,false,W,H);ioT.push([T,1-pout2]);if(!spO){ioT.forEach(([T,k])=>trOver(x,T,k,W,H));return;}}
  for(const q of[spI,spO])if(q&&q.al!=null)al*=q.al;
  const kb=c.kb||'none';pr=pr2;if(kb==='in')sc*=1+.18*pr;else if(kb==='out')sc*=1.18-.18*pr;else if(kb!=='none'){sc*=1.15;const d=(pr-.5)*.12;if(kb==='left')dx-=d*W;if(kb==='right')dx+=d*W;if(kb==='up')dy-=d*H;if(kb==='down')dy+=d*H;}
  const F=c.fx||[],o={dx:0,dy:0,sc:1,al:1,rot:0},ef=[],glow=[];let mirror=false,focus=0,lsh=0,stk=0;
  for(const f of F){const E=EFX[f.t];if(!E)continue;const a=f.a/100;if(E.xf)E.xf(a,t,W,H,o,t-c.start,c.dur);if(E.glow)glow.push(a);if(E.mirror)mirror=true;if(E.focus)focus=a;if(E.ls)lsh=a;if(E.st)stk=a;}
  dx+=o.dx;dy+=o.dy;sc*=o.sc;al*=o.al;
  const base=c.fit==='cover'?Math.max(W/sw,H/sh):Math.min(W/sw,H/sh);
  x.save();if(sp)applySpec(x,sp,W,H);if(spI)applySpec(x,spI,W,H);if(spO)applySpec(x,spO,W,H);if(wipe<1){x.beginPath();x.rect(0,0,W*wipe,H);x.clip();}
  if(c.blend&&c.blend!=='normal'&&BLENDS[c.blend])x.globalCompositeOperation=BLENDS[c.blend];
  x.save();
  if(c.fit==='blur'){/* 模糊背景：先縮成很小的圖再放大，看起來一樣，但比直接模糊整張 4K 省力很多 */
    const s2=Math.max(W/sw,H/sh)*1.12,bw=Math.max(8,Math.round(sw*s2/24)),bh=Math.max(8,Math.round(sh*s2/24)),bc=blurCv(bw,bh),bx=bc.getContext('2d');bx.clearRect(0,0,bw,bh);bx.drawImage(src,0,0,bw,bh);
    x.save();x.globalAlpha=al;x.filter='blur('+(1.4*(x===ctx?RK:1)*s2*sw/bw).toFixed(1)+'px) brightness(55%)';x.imageSmoothingQuality='high';x.drawImage(bc,(W-sw*s2)/2,(H-sh*s2)/2,sw*s2,sh*s2);x.restore();}
  x.globalAlpha=al;const f0=c.f,fl=[];{const lv=window.prLevelsUrl&&f0.lv&&prLevelsUrl(f0.lv);if(lv)fl.push(lv);}if(f0.br!==100)fl.push(`brightness(${f0.br}%)`);if(f0.ct!==100)fl.push(`contrast(${f0.ct}%)`);if(f0.sa!==100)fl.push(`saturate(${f0.sa}%)`);{const gf=window.prGradeUrl&&prGradeUrl(f0);if(gf)fl.push(gf);}
  for(const f of F){const E=EFX[f.t];if(E&&E.f)fl.push(...E.f(f.a/100,W*(x===ctx?RK:1)));}
  let pix=0;for(const q of[sp,spI,spO]){if(!q)continue;if(q.blur)fl.push('blur('+(q.blur*W/1080*(x===ctx?RK:1)).toFixed(1)+'px)');if(q.fl)fl.push(q.fl);if(q.pix)pix=Math.max(pix,q.pix);}
  const S2=F.length?fxSrc(F,src,sw,sh,t):{s:src,smooth:true},fil=fl.join(' ');if(fil)x.filter=fil;
  if(pix>.02){const s0=S2.s,bw=Math.max(2,Math.round(Math.min(sw,960)/(1+pix*pix*70))),bh=Math.max(2,Math.round(bw*sh/sw)),pc=wk(8,bw,bh);pc.getContext('2d').clearRect(0,0,bw,bh);pc.getContext('2d').drawImage(s0,0,0,bw,bh);S2.s=pc;S2.smooth=false;}
  x.translate(W/2+c.x*W/100+dx,H/2+c.y*H/100+dy);const rr=(c.rot||0)*Math.PI/180+o.rot;if(rr)x.rotate(rr);const s=base*sc;x.scale(c.flipH?-s:s,s);
  /* 裁切（上下左右各切掉幾 %） */
  const cL=(c.cropL||0)/100,cT=(c.cropT||0)/100,cR=(c.cropR||0)/100,cB=(c.cropB||0)/100;if(cL||cT||cR||cB){x.beginPath();x.rect(-sw/2+sw*cL,-sh/2+sh*cT,sw*Math.max(0,1-cL-cR),sh*Math.max(0,1-cT-cB));x.clip();}
  /* 形狀：圓形（取中間最大的正圓）、圓角；外框線寬是畫面上的像素（1080 寬為準） */
  const shp=c.mask==='circle'||c.mask==='round'?c.mask:null,shape=()=>{x.beginPath();const r0=Math.min(sw,sh)/2;if(shp==='circle')x.arc(0,0,r0,0,Math.PI*2);else x.roundRect(-sw/2,-sh/2,sw,sh,r0*clamp((c.radius==null?16:c.radius)/50,0,1));};
  const put=()=>{if(shp){x.save();shape();x.clip();}if(!S2.smooth)x.imageSmoothingEnabled=false;x.drawImage(S2.s,-sw/2,-sh/2,sw,sh);x.imageSmoothingEnabled=true;if(shp)x.restore();};
  const ring=()=>{if(!(c.border>0))return;x.save();x.filter='none';shape();x.lineWidth=c.border*W/1080/s;x.strokeStyle=c.borderColor||'#ffffff';x.stroke();x.restore();};
  /* 長陰影、白色描邊：先做一張剪影（只看透明度），在後面疊很多次；去背的 LOGO、人像 PNG 效果最好 */
  if(lsh||stk){const k0=Math.min(1,640/Math.max(sw,sh)),tw=Math.max(2,Math.round(sw*k0)),th=Math.max(2,Math.round(sh*k0)),sil=wk(10,tw,th),sx2=sil.getContext('2d');sx2.clearRect(0,0,tw,th);sx2.filter=stk&&!lsh?'brightness(0) invert(1)':'brightness(0)';sx2.drawImage(S2.s,0,0,tw,th);sx2.filter='none';
    x.save();x.filter='none';if(lsh){const n=Math.round(8+lsh*40),st=1.6*W/1080/s;x.globalAlpha=al*.5;for(let i=n;i>=1;i--)x.drawImage(sil,-sw/2+i*st,-sh/2+i*st,sw,sh);}
    if(stk){if(lsh){sx2.clearRect(0,0,tw,th);sx2.filter='brightness(0) invert(1)';sx2.drawImage(S2.s,0,0,tw,th);sx2.filter='none';}const r=(2+stk*14)*W/1080/s;x.globalAlpha=al;for(let i=0;i<16;i++){const an=i/16*Math.PI*2;x.drawImage(sil,-sw/2+Math.cos(an)*r,-sh/2+Math.sin(an)*r,sw,sh);}}x.restore();}
  if(focus){x.save();x.filter=(fil?fil+' ':'')+'blur('+((3+focus*14)*W/1080*(x===ctx?RK:1)).toFixed(1)+'px)';put();x.restore();
    /* 清楚的那張先蓋一層由中間往外漸漸透明的遮罩，邊緣才不會有一圈硬線 */
    const k1=Math.min(1,960/Math.max(sw,sh)),fw=Math.max(2,Math.round(sw*k1)),fh=Math.max(2,Math.round(sh*k1)),fc=wk(11,fw,fh),fx2=fc.getContext('2d');fx2.globalCompositeOperation='source-over';fx2.clearRect(0,0,fw,fh);fx2.drawImage(S2.s,0,0,fw,fh);
    fx2.globalCompositeOperation='destination-in';fx2.save();fx2.translate(fw/2,fh/2);fx2.scale(1,fh/fw);const g=fx2.createRadialGradient(0,0,0,0,0,fw*.5);g.addColorStop(0,'#000');g.addColorStop(.45,'#000');g.addColorStop(.8,'rgba(0,0,0,0)');fx2.fillStyle=g;fx2.fillRect(-fw,-fw,fw*2,fw*2);fx2.restore();fx2.globalCompositeOperation='source-over';
    x.save();if(shp){shape();x.clip();}x.drawImage(fc,-sw/2,-sh/2,sw,sh);x.restore();}
  else if(mirror){x.save();x.beginPath();x.rect(-sw/2,-sh/2,sw/2,sh);x.clip();put();x.restore();x.save();x.beginPath();x.rect(0,-sh/2,sw/2,sh);x.clip();x.scale(-1,1);put();x.restore();}else put();ring();
  for(const a of glow){x.save();x.globalCompositeOperation='screen';x.globalAlpha=al*.7*a;x.filter=(fil?fil+' ':'')+'blur('+(14*W/1080*(x===ctx?RK:1)).toFixed(1)+'px) brightness(120%)';put();x.restore();}
  x.restore();
  x.globalAlpha=al;for(const f of F){const E=EFX[f.t];if(E&&E.o){x.save();E.o(x,W,H,f.a/100,t);x.restore();}}
  x.restore();ioT.forEach(([T,k])=>trOver(x,T,k,W,H));}
/* 單一片段的進場／出場用轉場：看轉場是「進來那段」比較有動作，還是「離開那段」比較有動作，就用那一邊（k：1＝完全出現） */
function ioSpec(T,k,isIn,W,H){const n=sp=>sp?Object.keys(sp).length:0,na=T.a?n(T.a(.25,W,H)):0,nb=T.b?n(T.b(.75,W,H)):0;
  if(isIn?nb>=na:nb>na)return T.b?T.b(k,W,H):{};return T.a?T.a(1-k,W,H):{};}
const LEGT=new Set(['fade','slideL','slideU','zoom','wipe']);
const BLENDS={normal:'source-over',multiply:'multiply',screen:'screen',overlay:'overlay',darken:'darken',lighten:'lighten',dodge:'color-dodge',burn:'color-burn',hard:'hard-light',soft:'soft-light',diff:'difference',add:'lighter'};
const BLN=[['normal','正常'],['multiply','變暗疊加（白色消失）'],['screen','變亮疊加（黑色消失）'],['overlay','加強對比疊加'],['soft','柔和疊加'],['hard','強烈疊加'],['darken','只留較暗的'],['lighten','只留較亮的'],['dodge','提亮'],['burn','壓暗'],['add','相加（發光）'],['diff','差異']];
/* 上面的文字軌蓋在下面的上面；關掉眼睛的軌道不畫 */
function textUp(L){const ix=c=>TRACKS.findIndex(t=>t.id===c.track);return L.filter(c=>!(trackOf(c.track)||{}).hide).sort((a,b)=>ix(b)-ix(a));}
function drawText(c,X,TT){X=X&&X.save?X:ctx;const T0=typeof TT==="number"?TT:P.t;if(c.rich&&c.rich.length&&window.prRich){prRich.draw(c,X,T0);return;}const lines=c.text.split('\n'),lh=c.size*1.3,x=c.x*P.w/100,y=c.y*P.h/100;X.save();X.globalAlpha=fadeK(c,T0);X.font=`${c.weight} ${c.size}px ${c.font}`;X.textAlign='center';X.textBaseline='middle';X.lineJoin='round';
  if(c.bgOn){let w=0;lines.forEach(s=>w=Math.max(w,X.measureText(s).width));const pd=c.size*.35;X.fillStyle=c.bg;X.globalAlpha*=.75;X.beginPath();X.roundRect(x-w/2-pd,y-lines.length*lh/2-pd*.5,w+pd*2,lines.length*lh+pd,c.size*.2);X.fill();X.globalAlpha=fadeK(c,T0);}
  lines.forEach((s,i)=>{const yy=y+(i-(lines.length-1)/2)*lh;if(c.strokeW>0){X.lineWidth=c.strokeW*2;X.strokeStyle=c.stroke;X.strokeText(s,x,yy);}X.fillStyle=c.color;X.fillText(s,x,yy);});X.restore();}
function drawPair(A,B){const T=TRX[B.tr.type]||TRX.dissolve,k=trK(B),W=P.w,H=P.h,sa=T.a?T.a(k,W,H):null,sb=T.b?T.b(k,W,H):null;
  const dA=()=>{if(sa)drawVisual(A,Object.assign({ghost:1},sa));},dB=()=>{if(sb)drawVisual(B,P.t<B.start?Object.assign({ghost:1,pre:1},sb):sb);};if(T.order==='ba'){dB();dA();}else{dA();dB();}
  trOver(ctx,T,k,W,H);}
/* 轉場蓋在整張畫面上的東西：整片顏色（閃白、黑場）、光（漏光、光線掃過）、故障橫條 */
function trOver(x,T,k,W,H){if(T.over){const o=T.over(k);if(o>0){x.save();x.globalAlpha=clamp(o,0,1);x.fillStyle=T.oc;x.fillRect(0,0,W,H);x.restore();}}if(T.ov){x.save();T.ov(x,k,W,H);x.restore();}if(T.post)T.post(x,k,W,H);}
/* ---------- 預覽畫質：播放時少算一些點，畫面才順；匯出、截圖永遠完整 ---------- */
let PQ='auto';/* v441：一律自動，不再有選單；指令 preview.quality 只管這次打開 */
let RK=1;const fullDraw={on:false};let PK=1,pkN=0;/* v437：播放跟不上時自動再降一級（停下來就回到完整） */
const COARSE=matchMedia('(pointer:coarse)');function renderK(){if(exporting&&exporting.bg)return exporting.bg;if(exporting||fullDraw.on)return 1;if(PQ==='auto'){/* 手機、平板：畫面上只有幾百點寬，畫到看得出來的大小就好，拖曳、播放才順（匯出、截圖照舊原尺寸） */const sm=COARSE.matches&&cv.clientWidth?clamp(Math.ceil(cv.clientWidth*(window.devicePixelRatio||1)/P.w*8)/8,.25,1):1;if(!P.playing)return sm;const big=P.w*P.h>1.5e6;return Math.min(sm,(big?.5:1)*PK);}return clamp(+PQ||1,.25,1);}
function setPQ(v){PQ=['auto','1','0.5','0.25'].includes(String(v))?String(v):'auto';draw.ok=false;}
function drawFull(){fullDraw.on=true;draw.ok=false;sync();draw();fullDraw.on=false;}
function draw(){if(P.playing&&!exporting&&!fullDraw.on&&window.pvc&&pvc.paint())return;const act=P.clips.filter(c=>P.t>=c.start&&P.t<c.start+c.dur);
  /* 影片還在找畫面（跳時間、剛開始播）時先留著上一張，不要畫成黑的，播放才不會一閃一閃 */
  /* v437：很多層一起播時，以前只要有一層還沒跟上，整個預覽就停住；現在播放中只等 0.12 秒，跟不上的那層先用它的上一張 */
  const late=!exporting&&draw.ok?act.filter(c=>{if(c.kind==='text')return false;const m=mediaOf(c);if(!m||m.kind!=='video')return false;const r=elMap.get(c.id);return !r||r.el.readyState<2||r.el.seeking||r.el._ok===false||r.el.ended||!(r.el._new&&!P.playing)&&Math.abs(r.el.currentTime-(c.rev&&window.prRv&&prRv.at(c,r.el)!=null?prRv.at(c,r.el):c.rev?c.in+(c.start+c.dur-P.t)*c.speed:srcAt(c,P.t)))>.45;}):[];
  if(late.length){const now=performance.now();if(!draw.fz)draw.fz=now;const up=vTracksUp().map(t=>t.id),low=act.filter(c=>c.kind!=='text'&&up.includes(c.track)).sort((a,b)=>up.indexOf(a.track)-up.indexOf(b.track))[0];
    if(!P.playing||now-draw.fz<120||late.some(c=>{const e=(elMap.get(c.id)||{}).el;return c===low&&!(e&&(e._snap||e.readyState>=2&&!e.seeking));})){lastDrawKey='';/* v476：這次沒畫成，下一格要再試，不然停著時會一直留著舊畫面 */return;}}else draw.fz=0;
  const t0=P.playing&&!exporting?performance.now():0;
  draw.ok=true;RK=renderK();const cw=Math.max(2,Math.round(P.w*RK)),ch=Math.max(2,Math.round(P.h*RK));if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch;}
  ctx.setTransform(RK,0,0,RK,0,0);if(exporting&&exporting.alpha)ctx.clearRect(0,0,P.w,P.h);/* v608 匯出透明影片：沒有東西的地方是透明，不是黑 */else{ctx.fillStyle='#000';ctx.fillRect(0,0,P.w,P.h);}
  const gl=ghostPairs(),gA=new Set(gl.map(g=>g[0].id));for(const tr of vTracksUp().filter(t=>!t.hide).map(t=>t.id)){act.filter(c=>c.track===tr&&!c.nest).forEach(c=>{const g=gl.find(q=>q[1]===c)||gl.find(q=>q[0]===c);if(g)drawPair(g[0],g[1]);else if(!gA.has(c.id))drawVisual(c);});}
  textUp(act.filter(c=>c.kind==='text'&&!c.nest)).forEach(c=>drawText(c));
  if(t0&&PQ==='auto'&&!fullDraw.on){pkN=performance.now()-t0>20?pkN+1:Math.max(0,pkN-.5);if(pkN>=8&&window.pvc)pvc.slow();if(pkN>=8&&PK>.5){PK=PK>.8?.7:.5;pkN=0;}}
  const s=sel();if(s&&!P.playing&&!exporting&&act.includes(s)&&s.kind==='text'){ctx.save();ctx.strokeStyle='#ffffff88';ctx.setLineDash([10,8]);ctx.lineWidth=2;ctx.font=`${s.weight} ${s.size}px ${s.font}`;let w=0;const ls=s.text.split('\n');ls.forEach(q=>w=Math.max(w,ctx.measureText(q).width));let h=ls.length*s.size*1.3;if(s.rich&&s.rich.length&&window.prRich)[w,h]=prRich.size(s);ctx.strokeRect(s.x*P.w/100-w/2-10,s.y*P.h/100-h/2-6,w+20,h+12);ctx.restore();}}
function play(){if(P.playing)return;if(!total())return toast('時間軸上還沒有片段');if(P.t>=total()-.02)P.t=0;if(actx&&actx.state!=='running')actx.resume();P.playing=true;rabyWake();PK=1;pkN=0;lastNow=performance.now();$('#bPlay').textContent='暫停';}
function pause(){if(P.playing&&!exporting){const r=prRate();P.t=Math.floor(P.t*r+1e-5)/r;}clearInterval(window.__rev);window.__rev=0;P.rate=1;P.revK=0;P.playing=false;$('#bPlay').textContent='播放';}
/* v575 一切對齊到「格」：prRate()＝每秒幾格（29.97 這種是 30×1000／1001），gq(秒)＝最近的那一格 */
function prRate(){const f=Math.round(P.fps||30);return P.ntsc?f*1000/1001:f;}
function gq(t){const r=prRate();return Math.round(t*r+1e-5)/r;}
function seek(t){P.t=clamp(gq(t),0,Math.max(total(),0));}
/* v57：停著不動時，畫面上的東西沒變就不重畫（以前每一格都把所有片段重畫一次，停著也在吃電腦） */
let lastDrawKey='';
function drawKeyChanged(){if(!draw.ok)return true;const act=P.clips.filter(c=>P.t>=c.start&&P.t<c.start+c.dur),ids=new Set(act.map(c=>c.id));
  for(const[a,b]of ghostPairs())for(const q of[a,b])if(!ids.has(q.id)){act.push(q);ids.add(q.id);}
  let k=P.t+'|'+P.w+'x'+P.h+'|'+PQ+renderK()+'|'+P.sel+'|'+(P.openNest||'')+'|'+TRACKS.map(t=>t.hide?1:0).join('')+'|'+document.fonts.status+'|'+JSON.stringify(act);
  for(const c of act){const r=elMap.get(c.id);if(r)k+='|'+r.el.readyState+(r.el.seeking?'s':'')+r.el.currentTime+r.url;}
  if(k===lastDrawKey)return false;lastDrawKey=k;return true;}
/* 每格都在跑：字沒變就不動，有變只換文字節點（換 textContent 會讓整頁樣式重算） */
function setTxt(e,s){const n=e.firstChild;if(n&&n.nodeType===3&&!n.nextSibling){if(n.data!==s)n.data=s;}else e.textContent=s;}
function setLeft(e,v){if(e.style.left!==v)e.style.left=v;}
function loop(now){
  if(P.playing){P.t+=Math.max(0,(now-lastNow)/1000)*(exporting?1:(P.rate||1));const T=total();if(P.loop&&!exporting){const a=P.io&&P.io.a||0,z=Math.min(T,P.io&&P.io.b||T);if(P.t>=z-.001&&z>a+.05)P.t=a;}if(P.t>=T){P.t=exporting?T:Math.max(0,T-.001);pause();if(exporting)finishExport();}}
  lastNow=now;inLoop=true;try{sync();if(P.playing||exporting||drawKeyChanged())draw();
    if(!P.playing&&!exporting&&lastDrawKey){let n=0;for(const q of elMap.values())for(const e of[q.el,q.au])if(e&&e._new){e._new=0;n++;}if(n)sync();/* 畫好了，馬上去找手現在的位置 */}}finally{inLoop=false;}sideTick();
  setLeft($('#playhead'),(P.t*P.pps)+'px');setTxt($('#tc'),tcStr(P.t)+' / '+tcStr(total()));
  if(P.playing){const sc=$('#tlScroll'),x=P.t*P.pps;if(x>sc.scrollLeft+sc.clientWidth-40||x<sc.scrollLeft)sc.scrollLeft=x-60;}
  if(exporting){const T=total()||1;$('#expBar').firstElementChild.style.width=(P.t/T*100)+'%';setTxt($('#expTxt'),tcStr(P.t)+' / '+tcStr(T));}
  rabyLoop(loop,()=>P.playing||exporting);}

/* ---------- 時間軸 ---------- */
const rows=$('#rows'),ruler=$('#ruler');
function addTrack(kind){const same=TRACKS.filter(t=>t.kind===kind);
  /* v582：文字軌可以有好幾條（標題、角標疊在字幕上面），T1 固定是字幕 */if(kind==='t'){if(same.length>=10)throw new Error('文字軌最多 10 條');let n=2;while(trackOf('T'+n))n++;const t={id:'T'+n,kind,name:'文字 '+(n-1)};TRACKS.splice(0,0,t);return t;}
  if(kind==='v'&&same.length>=MAX_V)throw new Error('影片軌最多 '+MAX_V+' 條');if(kind==='a'&&same.length>=MAX_A)throw new Error('聲音軌最多 '+MAX_A+' 條');
  let n=1;while(trackOf((kind==='v'?'V':'A')+n))n++;const t={id:(kind==='v'?'V':'A')+n,kind,name:(kind==='v'?'影片 ':'音訊 ')+n};
  if(kind==='v'){const i=TRACKS.findIndex(x=>x.kind==='v');TRACKS.splice(i<0?1:i,0,t);}else TRACKS.push(t);return t;}
function removeTrack(id){const t=trackOf(id);if(!t||id==='T1')throw new Error('不能刪這條軌道');if(id==='V1'||id==='A1')throw new Error('影片 1、音訊 1 是主要軌道，不能刪');if(P.clips.some(c=>c.track===id))throw new Error('軌道上還有片段，先刪掉或移走');TRACKS=TRACKS.filter(x=>x!==t);}
function buildHead(){const hd=$('#tlHead');hd.textContent='';const top=el('div','tadd');
  const av=uiBtn('＋影片軌',()=>{try{addTrack('v');commit();toast('已加一條影片軌，越上面的軌道會蓋在越前面');}catch(e){toast(e.message);}}),aa=uiBtn('＋聲音軌',()=>{try{addTrack('a');commit();}catch(e){toast(e.message);}});
  av.title='多加一條影片軌（放 LOGO、字卡、小圓框人像這類疊在上面的東西）';aa.title='多加一條聲音軌（旁白、音效、音樂分開放）';top.append(av,aa);hd.append(top);
  for(const t of TRACKS){const d=el('div','th'+(t.hide?' hid':'')+(t.lock?' lk':'')+(t.kind==='a'?' au':'')+(P.selTrack===t.id?' on':''));d.dataset.track=t.id;const nm=el('span','tn',t.name);nm.title='點一下：在右邊調整這條軌道';d.append(nm);
    d.onclick=()=>{P.selTrack=t.id;P.sel=null;markSel();buildHead();buildProps();};
    const tg=(key,txt,tip)=>{const b=el('button','tg'+(t[key]?' on':''),txt);b.title=tip;b.onclick=e=>{e.stopPropagation();t[key]=!t[key];commit();};return b;};
    d.append(tg('lock','鎖','鎖住：這條軌道的片段不能移動、修改、刪除'));
    if(t.kind!=='a')d.append(tg('hide','隱','隱藏：預覽和匯出都看不到這條軌道的畫面'));
    if(t.kind==='a'){d.append(tg('mute','靜','靜音：這條軌道沒有聲音'));d.append(tg('solo','獨','只聽這條：其他軌道暫時靜音（可以同時開好幾條）'));}
    if(t.id!=='T1'&&t.id!=='V1'&&t.id!=='A1'&&!P.clips.some(c=>c.track===t.id)){const x=el('button','tg del','×');x.title='刪掉這條空的軌道';x.onclick=e=>{e.stopPropagation();try{removeTrack(t.id);commit();}catch(err){toast(err.message);}};d.append(x);}
    if(t.kind==='a'){const v=trackFader(t,'tv');d.append(v);}
    hd.append(d);}
  $('#tlScroll').onscroll=()=>{hd.scrollTop=$('#tlScroll').scrollTop;drawRuler();};hd.scrollTop=$('#tlScroll').scrollTop;}
/* v595：重畫時間軸時很多地方要用編號找片段，片段上千個時一個一個找會慢，先排成表 */
let clX=null,clA=null,clN=0;function clipAt(id){if(clA!==P.clips||clN!==P.clips.length){clX=new Map();for(const c of P.clips)if(!clX.has(c.id))clX.set(c.id,c);clA=P.clips;clN=P.clips.length;}return clX.get(id);}
function buildTL(){clA=null;buildHead();const sc=$('#tlScroll'),W=Math.max(sc.clientWidth,(total()+20)*P.pps);$('#tlInner').style.width=W+'px';rows.textContent='';
  for(const tr of TRACKS){const row=el('div','trow'+(tr.hide?' hid':'')+(tr.lock?' lk':'')+(tr.kind==='a'&&!trackAudible({track:tr.id})?' quiet':''));row.dataset.track=tr.id;
    row.ondragover=e=>{if([...e.dataTransfer.types].includes('text/raby-media')){e.preventDefault();row.classList.add('over');}};row.ondragleave=()=>row.classList.remove('over');
    row.ondrop=e=>{row.classList.remove('over');const m=P.media.find(x=>x.id===+e.dataTransfer.getData('text/raby-media'));if(!m)return;e.preventDefault();if(tr.lock)return toast('這條軌道鎖住了');const need=m.kind==='audio'?'a':'v';
      const track=tr.kind===need?tr.id:(need==='a'?'A1':'V1'),r=row.getBoundingClientRect();
      /* v59：放下時靠齊 0、播放頭、其他片段頭尾（8 像素內）；放在上層軌道的圖片照原本大小（Logo 不會蓋滿整個畫面） */
      let st=Math.max(0,(e.clientX-r.left)/P.pps);{let bd=8/P.pps,best=st;for(const v of[0,P.t,...P.clips.flatMap(k=>[k.start,k.start+k.dur])]){const d=Math.abs(v-st);if(d<bd){bd=d;best=v;}}st=best;}
      const c=mkClip(m,track,st);if(m.kind==='image'&&track!=='V1'&&m.w&&m.h){c.fit='contain';c.scale=+Math.min(1,1/Math.min(P.w/m.w,P.h/m.h)).toFixed(3);}
      P.clips.push(c);place(c,null);P.sel=c.id;commit();};
    row.onpointerdown=e=>{if(e.target===row&&!e.button){P.sel=null;if(P.selTrack){P.selTrack=null;buildHead();}markSel();buildProps();scrub(e);}};
    for(const c of P.clips.filter(c=>c.track===tr.id&&nestVis(c)))row.append(clipEl(c));rows.append(row);}
  drawRuler();}
const WAVE=new Map();/* v57：時間軸波形快取（每次改動重建時間軸時不用重畫幾百條波形） */
function clipEl(c){const m=c.kind==='text'?null:mediaOf(c),d=el('div','clip '+(c.kind==='text'?'t':m&&m.kind==='image'?'i':m&&m.kind==='audio'?'a':'v')+(c.id===P.sel?' on':''));d.dataset.id=c.id;
  d.textContent=c.kind==='text'?c.text.replace(/\n/g,' '):c.kind==='nest'?'▣ '+(c.name||'巢狀'):(m?m.name:'缺檔');if(c.kind==='nest'){d.classList.add('nest');d.title='巢狀片段：點兩下打開來改裡面的片段';d.ondblclick=e=>{e.stopPropagation();window.nestOpen&&nestOpen(c.id);};}if(c.nest)d.classList.add('inNest');d.style.left=(c.start*P.pps)+'px';d.style.width=Math.max(4,c.dur*P.pps)+'px';
  if(window.prTrBox){if(c.tr&&adjPrev(c)&&trO(c)<1)d.append(prTrBox(c));const n=c.kind!=='text'&&P.clips.find(k=>k.tr&&k.tr.o>0&&k!==c&&k.track===c.track&&(k.nest||0)===(c.nest||0)&&Math.abs(k.start-c.start-c.dur)<.06);if(n&&trPre(n)>0)d.append(prTrBox(n,true));}
  if(m&&m.peaks){const gv=c.kind==='nest'||c.mute||c.vol==null?1:+c.vol,vkd=Array.isArray(c.vk)&&c.vk.length&&window.prVkDb,/* v600 波形跟著音量長高變矮（音量點也算），看得出哪一段比較大聲 */w=Math.min(3000,Math.max(4,Math.round(c.dur*P.pps))),wkey=[gv.toFixed(3),Array.isArray(c.vk)&&c.vk.length?JSON.stringify(c.vk):0,m.id,c.in,c.dur,c.speed,w,c.vr?JSON.stringify(c.vr):c.rev?1:0].join('|'),wk0=WAVE.get(wkey);if(wk0&&!wk0.isConnected){d.append(wk0);}else{if(WAVE.size>1500)WAVE.clear();const k=el('canvas');WAVE.set(wkey,k);k.width=w;k.height=34;k.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;opacity:.4';const x=k.getContext('2d');x.fillStyle='#fff';const a=c.in*40,span=c.dur*c.speed*40;
    for(let i=0;i<w;i++){const v=m.peaks[Math.floor(c.vr||c.rev?srcAt(c,c.start+c.dur*i/w)*40:a+i/w*span)]||0,h=Math.min(34,Math.max(1,v*32*gv*(vkd?Math.pow(10,vkd(c,c.start+c.dur*i/w)/20):1)));x.fillRect(i,(34-h)/2,1,h);}d.append(k);}}
  const hl=el('div','hl'),hr=el('div','hr');d.append(hl,hr);
  hl.onpointerdown=e=>clipDrag(e,c,'l');hr.onpointerdown=e=>clipDrag(e,c,'r');d.onpointerdown=e=>clipDrag(e,c,'move');return d;}
function markSel(){document.querySelectorAll('.clip').forEach(d=>d.classList.toggle('on',+d.dataset.id===P.sel));}
function overlaps(c,list){return list.some(k=>c.start<k.start+k.dur-1e-4&&k.start<c.start+c.dur-1e-4);}
function place(c,old){const others=P.clips.filter(k=>k.id!==c.id&&k.track===c.track&&(k.nest||0)===(c.nest||0));if(!overlaps(c,others))return;
  const cand=[0,...others.map(k=>k.start+k.dur),...others.map(k=>k.start-c.dur).filter(v=>v>=0)].filter(s=>!overlaps({start:s,dur:c.dur},others)).sort((a,b)=>Math.abs(a-c.start)-Math.abs(b-c.start));
  if(cand.length)c.start=cand[0];else if(old){c.start=old.start;c.track=old.track;}}
/* v576：滑鼠在「字幕」那條（影片軌的上面）或最後一條聲音軌的下面，就是要放到新的軌道 */
function wantNewTrack(kind,y,row){const id=row&&row.dataset.track,k=id&&trackKind(id);if(kind==='t'){const f=document.querySelector('#rows .trow');return !row&&!!f&&y<f.getBoundingClientRect().top;}if(kind==='v'){if(k==='t')return true;const f=document.querySelector('#rows .trow');return !row&&!!f&&y<f.getBoundingClientRect().top;}const L=document.querySelectorAll('#rows .trow'),l=L[L.length-1];return !!l&&y>l.getBoundingClientRect().bottom;}
/* 最外面那條是空的就直接用它，不然加一條；加滿了就用最外面那條 */
function freeTrack(kind,skip){const L=TRACKS.filter(t=>t.kind===kind),out=kind==='a'?L[L.length-1]:L[0];if(out&&!out.lock&&!P.clips.some(c=>c.track===out.id&&c.id!==skip))return out;try{const t=addTrack(kind);return{id:t.id,made:true};}catch(e){return out&&!out.lock?out:null;}}
function clipDrag(e,c,mode){e.stopPropagation();if(e.button!==0)return;if(P.selTrack){P.selTrack=null;buildHead();}if(P.sel!==c.id){P.sel=c.id;markSel();buildProps();}
  if(trackLocked(c)){toast('「'+trackOf(c.track).name+'」鎖住了，要先按軌道前面的「鎖」解開才能移動');return;}
  const x0=e.clientX,o=cpClip(c),m=c.kind==='text'?null:mediaOf(c),src=hasSrc(c)&&c.kind!=='nest',isN=c.kind==='nest',others=P.clips.filter(k=>k.id!==c.id),same=others.filter(k=>k.track===o.track&&k.nest===c.nest&&!(isN&&k.nest===c.id));
  const snaps=[0,P.t,...(window.prBeat?prBeat.near(c):[]),...(P.markers||[]).map(k=>k.t),...others.flatMap(k=>[k.start,k.start+k.dur])],th=()=>8/P.pps;
  const snap=v=>{let b=v,bd=th();for(const s of snaps){const d=Math.abs(s-v);if(d<bd){bd=d;b=s;}}return gq(b);};
  const prevEnd=same.filter(k=>k.start+k.dur<=o.start+1e-4).reduce((a,k)=>Math.max(a,k.start+k.dur),0),nextStart=same.filter(k=>k.start>=o.start+o.dur-1e-4).reduce((a,k)=>Math.min(a,k.start),Infinity);
  let moved=false,autoT=null;const div=()=>document.querySelector(`.clip[data-id="${c.id}"]`);
  const alt=e.altKey&&mode==='move';
  const sl0=$('#tlScroll').scrollLeft,mv=ev=>{const dt=(ev.clientX-x0+$('#tlScroll').scrollLeft-sl0)/P.pps;/* 拖到邊邊自動捲的份也算進去 */if(!moved&&Math.abs(ev.clientX-x0)<3&&Math.abs(ev.clientY-e.clientY)<3)return;
    if(!moved&&alt){const n=cpClip(o);n.id=uid++;P.clips.push(n);}moved=true;
    if(mode==='move'){const s=gq(Math.max(0,o.start+dt)),s1=snap(s),e1=snap(s+o.dur)-o.dur;c.start=Math.max(0,s1!==s?s1:e1);
      const row=(document.elementFromPoint(ev.clientX,ev.clientY)||{}).closest&&document.elementFromPoint(ev.clientX,ev.clientY).closest('.trow');
      if(row&&trackKind(row.dataset.track)===kindOf(c)&&row.dataset.track!==c.track&&!(trackOf(row.dataset.track)||{}).lock){c.track=row.dataset.track;row.append(div());}
      else if(!isN&&!c.nest&&wantNewTrack(kindOf(c),ev.clientY,row)){/* v576：拖到最上面影片軌的上面（或最下面聲音軌的下面）＝多一條軌道，放開時沒用到就收掉 */const T=freeTrack(kindOf(c),c.id);if(T&&T.id!==c.track){if(T.made)autoT=T.id;c.track=T.id;window.__tlForce=true;buildTL();}}}
    else if(mode==='l'){let s=snap(o.start+dt);s=Math.max(s,prevEnd,src?o.start-o.in/o.speed:isN?o.start-(o.trimL||0):0);s=Math.min(s,o.start+o.dur-.1);c.start=s;c.dur=o.dur-(s-o.start);if(src)c.in=o.in+(s-o.start)*o.speed;}
    else{let en=snap(o.start+o.dur+dt);en=Math.min(en,nextStart,src?o.start+(m.dur-o.in)/o.speed:isN?o.start+o.dur+(o.trimR||0):Infinity);en=Math.max(en,o.start+.1);c.dur=en-o.start;}
    const d=div();if(d){d.style.left=(c.start*P.pps)+'px';d.style.width=Math.max(4,c.dur*P.pps)+'px';}};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(!moved)return;if(mode==='move')place(c,o);if(autoT&&!P.clips.some(k=>k.track===autoT)){TRACKS=TRACKS.filter(t=>t.id!==autoT);window.__tlForce=true;}commit();};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);}
function drawRuler(){const sc=$('#tlScroll'),d=devicePixelRatio||1,W=sc.clientWidth;ruler.width=W*d;ruler.height=26*d;ruler.style.width=W+'px';const c=ruler.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,W,26);
  const steps=[.1,.5,1,2,5,10,30,60,120,300],step=steps.find(s=>s*P.pps>=70)||600,x0=sc.scrollLeft,t0=Math.floor(x0/P.pps/step)*step;c.fillStyle='#9a9ca6';c.strokeStyle='#555862';c.font='11px ui-monospace,Consolas,monospace';
  for(let t=t0;t*P.pps<x0+W;t+=step){const x=t*P.pps-x0;c.beginPath();c.moveTo(x+.5,14);c.lineTo(x+.5,26);c.stroke();const m=Math.floor(t/60),s=R(t%60);c.fillText(m+':'+(s<10?'0':'')+s,x+4,12);
    for(let k=1;k<5;k++){const xx=x+k*step*P.pps/5;c.beginPath();c.moveTo(xx+.5,21);c.lineTo(xx+.5,26);c.stroke();}}}
function scrub(e){const sc=$('#tlScroll'),r=sc.getBoundingClientRect();const set=ev=>{seek((ev.clientX-r.left+sc.scrollLeft)/P.pps);};set(e);if(P.playing)pause();
  const up=()=>{removeEventListener('pointermove',set);removeEventListener('pointerup',up);};addEventListener('pointermove',set);addEventListener('pointerup',up);}
function setPps(v,keep){const sc=$('#tlScroll'),t=keep!=null?keep:P.t,off=t*P.pps-sc.scrollLeft;P.pps=clamp(v,5,400);$('#zoom').value=P.pps;buildTL();sc.scrollLeft=t*P.pps-off;drawRuler();}

/* ---------- 編輯動作 ---------- */
function split(){const t=P.t,inG=c=>P.openNest?(c.nest===P.openNest):!c.nest,targets=(sel()&&t>sel().start+.03&&t<sel().start+sel().dur-.03)?[sel()]:P.clips.filter(c=>inG(c)&&t>c.start+.03&&t<c.start+c.dur-.03&&!trackLocked(c));if(targets.some(trackLocked))return toast('這條軌道鎖住了，先解開才能切');if(!targets.length)return toast('播放頭沒有壓在片段上');
  for(const c of targets){if(c.kind==='nest'){CMDS['clip.split'].run({clip:c.id,at:t});continue;}const n=cpClip(c);n.id=uid++;n.start=t;n.dur=c.start+c.dur-t;if(hasSrc(c))n.in=c.in+(t-c.start)*c.speed;n.fadeIn=0;c.dur=t-c.start;c.fadeOut=0;P.clips.push(n);P.sel=n.id;}commit();}
function del(ripple){const c=sel();if(!c)return;if(trackLocked(c))return toast('這條軌道鎖住了，先解開才能刪');P.clips=P.clips.filter(k=>k!==c);if(ripple)P.clips.forEach(k=>{if(k.track===c.track&&k.start>=c.start+c.dur-1e-4)k.start=Math.max(0,k.start-c.dur);});const st=ripple&&!c.nest?rippleOthers(c.track,c.start,c.start+c.dur):[];P.sel=null;commit();if(st.length)toast('刪掉了'+stuckMsg(st));}
function dup(){const c=sel();if(!c)return;const n=cpClip(c);n.id=uid++;n.start=c.start+c.dur;P.clips.push(n);place(n,null);P.sel=n.id;commit();}

/* ---------- 屬性面板 ---------- */
let upd=[];
function refreshProps(){upd.forEach(f=>f());}
function uiRow(label,...e){const d=el('div','row');d.append(el('label','',label),...e);return d;}
function uiNum(get,set,o={}){const i=el('input');i.type='number';if(o.min!=null)i.min=o.min;if(o.max!=null)i.max=o.max;i.step=o.step||1;i.oninput=()=>{const v=parseFloat(i.value);if(!isNaN(v))set(v);};i.onchange=()=>commit();upd.push(()=>{if(document.activeElement!==i)i.value=R(get());});return i;}
function uiRange(get,set,min,max,step){const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const i=el('input');i.type='range';i.min=min;i.max=max;i.step=step||1;const v=el('span','val');
  i.oninput=()=>{set(parseFloat(i.value));v.textContent=i.value;};i.onchange=()=>commit();upd.push(()=>{i.value=get();v.textContent=R(get());});w.append(i,v);return w;}
function uiColor(get,set){const i=el('input');i.type='color';i.oninput=()=>set(i.value);i.onchange=()=>commit();upd.push(()=>{i.value=get();});return i;}
/* 字型下拉：目前這個字型不在清單裡（別台電腦做的檔、自己選的）也要看得到名字（v574） */
function fontOpts(cur,L){const o=L.map(([n,v])=>[v,n]);if(cur&&!L.some(f=>f[1]===cur)){const f=String(cur).split(',')[0].trim().replace(/^["']|["']$/g,'').replace(/^psf /,'');o.push([cur,f]);}return o;}
function uiSelect(get,set,opts){const s=el('select');opts.forEach(([v,t])=>s.append(new Option(t,v)));s.onchange=()=>{set(s.value);commit();};upd.push(()=>{s.value=get();});return s;}
function uiCheck(get,set,txt){const w=el('label');w.style.cssText='width:auto;color:var(--tx);display:flex;gap:4px;align-items:center';const i=el('input');i.type='checkbox';i.onchange=()=>{set(i.checked);commit();};upd.push(()=>{i.checked=!!get();});w.append(i,txt||'');return w;}
function uiBtn(txt,fn){const b=el('button','',txt);b.onclick=fn;return b;}
function buildProps(){const B=$('#props');B.textContent='';upd=[];const c=sel();
  if(!c&&P.selTrack&&trackOf(P.selTrack)){trackProps(B,trackOf(P.selTrack));sectionize(B);refreshProps();return;}
  if(!c){B.append(el('h4','','專案'));B.append(uiRow('畫面',el('span','',`${P.w} × ${P.h}`)));B.append(uiRow('總長度',el('span','',tcStr(total()))));
    const t=el('p','hint','點選時間軸上的片段，可以在這裡調整音量、速度、縮放、淡入淡出和字幕樣式。');B.append(t);return;}
  const m=c.kind==='text'?null:mediaOf(c),kind=kindOf(c);
  B.append(el('h4','',c.kind==='text'?'字幕':m?m.name:'片段'));
  if(c.kind==='text'){const ta=el('textarea');ta.id='pText';ta.value=c.text;/* 上面的名稱跟著打字（v587） */ta.addEventListener('input',()=>{const pt=document.querySelector('#props .ptl span');if(pt&&/^(文字|字幕)：/.test(pt.textContent))pt.textContent=pt.textContent.slice(0,3)+ta.value.split('\n')[0];});ta.oninput=()=>{c.text=ta.value;const d=document.querySelector(`.clip[data-id="${c.id}"]`);if(d&&d.firstChild)d.firstChild.nodeValue=c.text.replace(/\n/g,' ');};ta.onchange=()=>commit();B.append(ta);
    const fs=uiSelect(()=>c.font,v=>c.font=v,fontOpts(c.font,FONTS));B.append(uiRow('字型',fs,uiSelect(()=>c.weight,v=>c.weight=v,[['400','一般'],['700','粗'],['900','特粗']])));
    B.append(uiRow('大小',uiRange(()=>c.size,v=>c.size=v,16,300,1)));
    B.append(uiRow('文字色',uiColor(()=>c.color,v=>c.color=v)));
    B.append(uiRow('描邊',uiColor(()=>c.stroke,v=>c.stroke=v),uiRange(()=>c.strokeW,v=>c.strokeW=v,0,30,1)));
    B.append(uiRow('底色',uiCheck(()=>c.bgOn,v=>c.bgOn=v,'啟用'),uiColor(()=>c.bg,v=>c.bg=v)));
    B.append(uiRow('左右位置',uiRange(()=>c.x,v=>c.x=v,0,100,1)));B.append(uiRow('上下位置',uiRange(()=>c.y,v=>c.y=v,0,100,1)));
    const pb=el('div','btns');pb.style.cssText='display:flex;gap:4px;flex-wrap:wrap';[['白字黑邊',{color:'#ffffff',stroke:'#000000',strokeW:Math.round(P.w/180),bgOn:false}],['黃字黑邊',{color:'#ffe600',stroke:'#000000',strokeW:Math.round(P.w/160),bgOn:false}],['黑底白字',{color:'#ffffff',strokeW:0,bgOn:true,bg:'#000000'}],['綜藝粉',{color:'#ffffff',stroke:'#ff2d8a',strokeW:Math.round(P.w/120),bgOn:false}],['白底黑字',{color:'#111111',strokeW:0,bgOn:true,bg:'#ffffff'}]].forEach(([n,st])=>pb.append(uiBtn(n,()=>{Object.assign(c,st);commit();})));B.append(uiRow('快速樣式',pb));
    B.append(uiRow('',uiBtn('這個樣式套用到全部字幕',()=>{P.clips.forEach(k=>{if(k.kind==='text'&&k.track===c.track)Object.assign(k,{size:c.size,color:c.color,stroke:c.stroke,strokeW:c.strokeW,bgOn:c.bgOn,bg:c.bg,x:c.x,y:c.y,font:c.font,weight:c.weight});});commit();toast('已套用到全部字幕');})));}
  B.append(el('h4','','時間'));
  B.append(uiRow('開始',uiNum(()=>c.start,v=>{c.start=Math.max(0,v);},{min:0,step:.1}),el('span','hint','秒')));
  const maxDur=()=>hasSrc(c)?(m.dur-c.in)/c.speed:3600;
  B.append(uiRow('長度',uiNum(()=>c.dur,v=>{c.dur=clamp(v,.1,maxDur());},{min:.1,step:.1}),el('span','hint','秒')));
  if(hasSrc(c))B.append(uiRow('速度',uiSelect(()=>String(c.speed),v=>{const span=c.dur*c.speed;c.speed=parseFloat(v);c.dur=span/c.speed;},[...(['0.25','0.5','0.75','1','1.25','1.5','2','3','4'].includes(String(c.speed))?[]:[[String(c.speed),c.vr?'平均 '+c.speed.toFixed(2)+'x（跟著曲線）':+c.speed.toFixed(3)+'x']]),['0.25','0.25x'],['0.5','0.5x'],['0.75','0.75x'],['1','1x 正常'],['1.25','1.25x'],['1.5','1.5x'],['2','2x'],['3','3x'],['4','4x']])));
  if(kind==='v'&&adjPrev(c)){B.append(uiRow('和上一段之間',uiSelect(()=>c.tr?c.tr.type:'none',v=>{if(v==='none')delete c.tr;else c.tr=c.tr?{...c.tr,type:v}:trNew(c,v,.6);},[['none','不用轉場']].concat(TRN)),uiRange(()=>c.tr?c.tr.d:.6,v=>{if(c.tr)c.tr={...c.tr,d:v};},.2,2,.1)));if(c.tr&&c.kind!=='nest')B.append(uiRow('放在哪裡',uiSelect(()=>{const o=trO(c);return o===0?'0':o===1?'1':Math.abs(o-.5)<.01?'.5':'x';},v=>{if(v!=='x')c.tr={...c.tr,o:+v};},[['.5','跨在接點中間'],['0','從接點開始'],['1','到接點結束'],...([0,1].includes(trO(c))||Math.abs(trO(c)-.5)<.01?[]:[['x','自己拖的位置']])])));B.append(uiRow('',uiBtn('從轉場庫挑（有預覽）',openTransDlg)));B.append(el('p','hint','兩段剪掉的素材夠長，轉場時畫面會繼續動；不夠長就停在頭一格或最後一格。'));}
  if(kind==='v'){const TR=IOT();
    B.append(uiRow('進場',uiSelect(()=>c.inT||'fade',v=>{c.inT=v;if(!(c.fadeIn>0))c.fadeIn=.5;},TR),uiRange(()=>c.fadeIn,v=>c.fadeIn=v,0,3,.1)));B.append(uiRow('出場',uiSelect(()=>c.outT||'fade',v=>{c.outT=v;if(!(c.fadeOut>0))c.fadeOut=.5;},TR),uiRange(()=>c.fadeOut,v=>c.fadeOut=v,0,3,.1)));}
  else{B.append(uiRow('淡入',uiRange(()=>c.fadeIn,v=>c.fadeIn=v,0,3,.1)));B.append(uiRow('淡出',uiRange(()=>c.fadeOut,v=>c.fadeOut=v,0,3,.1)));}
  if(hasSrc(c)){B.append(el('h4','','聲音'));B.append(uiRow('',uiBtn('自動剪掉停頓',()=>{try{const r=removeSilence(c,{});if(!r)return toast('這段沒有明顯的停頓');commit();toast('已剪掉 '+r.toFixed(1)+' 秒的停頓，不滿意按復原');}catch(e){toast(e.message);}})));B.append(uiRow('音量',uiRange(()=>+volDb(c.vol).toFixed(1),v=>c.vol=v<=-60?0:Math.pow(10,v/20),-60,15,.5),el("span","mut","dB"),uiCheck(()=>c.mute,v=>c.mute=v,"靜音")));}
  if(kind==='v'){B.append(el('h4','','畫面'));
    B.append(uiRow('填滿方式',uiSelect(()=>c.fit,v=>c.fit=v,[['cover','填滿（會裁切）'],['contain','完整顯示（留黑邊）'],['blur','完整顯示＋模糊背景']])));
    B.append(uiRow('縮放',uiRange(()=>Math.round(c.scale*100),v=>c.scale=v/100,10,400,1)));
    B.append(uiRow('左右位移',uiRange(()=>c.x,v=>c.x=v,-100,100,1)));B.append(uiRow('上下位移',uiRange(()=>c.y,v=>c.y=v,-100,100,1)));
    B.append(uiRow('旋轉',uiRange(()=>c.rot||0,v=>c.rot=v,-180,180,1),uiCheck(()=>c.flipH,v=>c.flipH=v,'鏡像')));
    B.append(uiRow('不透明',uiRange(()=>Math.round(c.op*100),v=>c.op=v/100,0,100,1)));
    B.append(uiRow('疊加方式',uiSelect(()=>c.blend||'normal',v=>c.blend=v,BLN)));
    [['裁掉左邊','cropL'],['裁掉右邊','cropR'],['裁掉上面','cropT'],['裁掉下面','cropB']].forEach(([n,k])=>B.append(uiRow(n,uiRange(()=>c[k]||0,v=>c[k]=v,0,90,1))));
    B.append(uiRow('動態',uiSelect(()=>c.kb||'none',v=>c.kb=v,[['none','無'],['in','慢慢放大'],['out','慢慢縮小'],['left','往左平移'],['right','往右平移'],['up','往上平移'],['down','往下平移']])));
    B.append(uiRow('形狀',uiSelect(()=>c.mask||'none',v=>{c.mask=v;if(v!=='none'&&c.fit==='cover'&&c.scale>=1){c.scale=.4;toast('已縮小成 40%，可以用「縮放」和「位移」調大小位置（例如放在右下角當小圓框人像）');}},[['none','原本的長方形'],['circle','圓形'],['round','圓角']])));
    if(c.mask==='round')B.append(uiRow('圓角大小',uiRange(()=>c.radius==null?16:c.radius,v=>c.radius=v,0,50,1)));
    B.append(uiRow('外框',uiRange(()=>c.border||0,v=>c.border=v,0,40,1),uiColor(()=>c.borderColor||'#ffffff',v=>{c.borderColor=v;})));
    B.append(uiRow('',uiBtn('重設畫面',()=>{c.scale=1;c.x=0;c.y=0;c.op=1;c.rot=0;c.flipH=false;c.kb='none';c.mask='none';c.border=0;c.blend='normal';c.cropL=c.cropR=c.cropT=c.cropB=0;commit();})));
    B.append(el('h4','','特效'));
    (c.fx||[]).forEach((fe,i)=>{const E=EFX[fe.t];if(!E)return;const rw=uiRow(E.n,uiRange(()=>((c.fx||[])[i]||fe).a,v=>{const q=(c.fx||[])[i];if(q)q.a=v;},0,100,1),uiBtn('✕',()=>{c.fx.splice(i,1);if(!c.fx.length)delete c.fx;commit();buildProps();}));B.append(rw);});
    B.append(uiRow('',uiBtn('＋加特效（有預覽）',openFxDlg)));
    B.append(el('h4','','調色'));[['亮度','br',0,200],['對比','ct',0,200],['飽和度','sa',0,300],['色溫','tp',-100,100],['色調','tn',-100,100],['亮部','hi',-100,100],['陰影','sh',-100,100]].forEach(([n,k,a,b])=>B.append(uiRow(n,uiRange(()=>c.f[k]||0,v=>c.f[k]=v,a,b,1))));
    {const pr=el('div');pr.style.cssText='display:flex;gap:4px;flex-wrap:wrap';[['鮮豔',{br:100,ct:108,sa:140}],['柔和',{br:106,ct:92,sa:85}],['電影感',{br:95,ct:125,sa:80}],['黑白',{br:100,ct:115,sa:0}]].forEach(([n,f])=>pr.append(uiBtn(n,()=>{c.f={...f};commit();})));B.append(uiRow('一鍵風格',pr));}
    B.append(uiRow('',uiBtn('重設調色',()=>{c.f={br:100,ct:100,sa:100};commit();})));B.append(uiRow('',uiBtn('複製調色',()=>{prGradeClip=JSON.parse(JSON.stringify(c.f));toast('已複製這段的調色，選別的片段按「貼上調色」');}),uiBtn('貼上調色',()=>{if(!prGradeClip)return toast('先在一段片段按「複製調色」');c.f=JSON.parse(JSON.stringify(prGradeClip));commit();}),uiBtn('套用到全部影片',()=>{try{runCmd('clip.color',{clip:c.id,toAll:true});commit();toast('已把這段的調色套用到所有影片和圖片片段');}catch(e){toast(e.message);}})));}
  sectionize(B);refreshProps();}
const _commit=commit;commit=function(){const c=sel();if(c){const o=P.clips.filter(k=>k.id!==c.id&&k.track===c.track&&(k.nest||0)===(c.nest||0));if(overlaps(c,o)){const nx=o.filter(k=>k.start>=c.start).reduce((a,k)=>Math.min(a,k.start),Infinity);if(isFinite(nx)&&nx-c.start>=.1&&!overlaps({start:c.start,dur:nx-c.start},o))c.dur=nx-c.start;else place(c,null);}}_commit();};

/* ---------- 預覽互動 ---------- */
cv.addEventListener('pointerdown',e=>{if(window.prBox){prBox.down(e);return;}const c=sel();if(!c||kindOf(c)==='a'||exporting)return;cv.setPointerCapture(e.pointerId);const r=cv.getBoundingClientRect(),x0=e.clientX,y0=e.clientY,ox=c.x,oy=c.y;let moved=false;
  const mv=ev=>{moved=true;c.x=R(ox+(ev.clientX-x0)/r.width*100);c.y=R(oy+(ev.clientY-y0)/r.height*100);if(c.kind==='text'){c.x=clamp(c.x,0,100);c.y=clamp(c.y,0,100);}refreshProps();};
  const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved)commit();};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);});
cv.addEventListener('wheel',e=>{const c=sel();if(!c||exporting||window.prBox&&!prBox.live(c))return;e.preventDefault();const k=Math.exp(-e.deltaY*.001);if(c.kind==='text')c.size=clamp(Math.round(c.size*k),16,300);else if(kindOf(c)==='v')c.scale=clamp(R(c.scale*k),.1,4);refreshProps();clearTimeout(cv._t);cv._t=setTimeout(commit,400);},{passive:false});

/* ---------- 字幕檔 ---------- */
function parseSRT(txt){const out=[],re=/(?:(\d+):)?(\d+):(\d+)[,.](\d+)\s*-->\s*(?:(\d+):)?(\d+):(\d+)[,.](\d+)/;
  for(const blk of txt.replace(/\r/g,'').split(/\n\s*\n/)){const ls=blk.split('\n'),i=ls.findIndex(l=>re.test(l));if(i<0)continue;const m=ls[i].match(re),a=+(m[1]||0)*3600+ +m[2]*60+ +m[3]+ +('0.'+m[4]),b=+(m[5]||0)*3600+ +m[6]*60+ +m[7]+ +('0.'+m[8]),text=ls.slice(i+1).join('\n').replace(/<[^>]+>/g,'').replace(/\{\\[^}]*\}/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();if(text&&b>a)out.push({a,b,text});}return out;}
/* v546 SRT、VTT、ASS／SSA、LRC（歌詞）都讀得懂；台灣的舊字幕檔常是 Big5 */
function parseSubs(txt){if(/^\s*\[Script Info\]|^Dialogue:/m.test(txt)){const T=s=>{const m=/(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(s);return m?+m[1]*3600+ +m[2]*60+ +m[3]:NaN;};let F=['Layer','Start','End','Style','Name','MarginL','MarginR','MarginV','Effect','Text'],ev=false;const out=[];
    for(const l of txt.replace(/\r/g,'').split('\n')){if(/^\[/.test(l))ev=/^\[Events\]/i.test(l);if(ev&&/^Format:/i.test(l))F=l.slice(7).split(',').map(x=>x.trim());if(!/^Dialogue:/.test(l))continue;const p=l.slice(9).split(','),v=p.slice(0,F.length-1).concat(p.slice(F.length-1).join(',')),g=k=>v[F.findIndex(f=>f.toLowerCase()===k)]||'',a=T(g('start')),b=T(g('end')),text=g('text').replace(/\{[^}]*\}/g,'').replace(/\\N/gi,'\n').replace(/\\h/g,' ').trim();if(text&&b>a)out.push({a,b,text});}return out;}
  const L=[];for(const l of txt.replace(/\r/g,'').split('\n')){const m=[...l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];if(m.length)for(const q of m)L.push({a:+q[1]*60+ +q[2].replace(':','.'),text:l.replace(/\[[^\]]*\]/g,'').replace(/<[^>]*>/g,'').trim()});}
  if(L.length>1&&!/-->/.test(txt)){L.sort((a,b)=>a.a-b.a);return L.map((q,i)=>({...q,b:L[i+1]?Math.min(L[i+1].a,q.a+8):q.a+4})).filter(q=>q.text&&q.b>q.a);}
  return parseSRT(txt);}
async function readSubs(f){const b=await f.arrayBuffer(),u=new Uint8Array(b);if(u[0]===0xff&&u[1]===0xfe||u[0]===0xfe&&u[1]===0xff)return new TextDecoder(u[0]===0xff?'utf-16le':'utf-16be').decode(b);try{return new TextDecoder('utf-8',{fatal:true}).decode(b);}catch(e){return new TextDecoder('big5').decode(b);}}
function importSRT(txt,map){let items=parseSubs(txt);if(map)items=items.map(map).filter(Boolean);if(!items.length)return toast('讀不到字幕，請確認是 SRT、VTT 或 ASS 字幕檔');importItems(items);}
function importItems(items,quiet){let last=0;items.sort((p,q)=>p.a-q.a).forEach(it=>{const s=Math.max(it.a,last),d=it.b-s;if(d<.05)return;const ex=P.clips.filter(c=>c.track==='T1');if(overlaps({start:s,dur:d},ex))return;addText(it.text,s,d);last=s+d;});commit();if(!quiet)toast(`已匯入 ${items.length} 句字幕`);}
function exportSubs(kind,no){const ts=P.clips.filter(c=>isCap(c)&&!c.off).sort((a,b)=>a.start-b.start);if(!ts.length)throw new Error('時間軸上沒有字幕');const p=(v,n=2)=>String(v).padStart(n,'0'),f=t=>{const x=Math.round(t*1000);return`${p(Math.floor(x/3600000))}:${p(Math.floor(x/60000)%60)}:${p(Math.floor(x/1000)%60)}${kind==='vtt'?'.':','}${p(x%1000,3)}`;};
  const txt=kind==='txt'?ts.map(c=>c.text.replace(/\n/g,' ')).join('\n')+'\n':(kind==='vtt'?'WEBVTT\n\n':'')+ts.map((c,i)=>`${i+1}\n${f(c.start)} --> ${f(c.start+c.dur)}\n${c.text}\n`).join('\n');if(!no)download(new Blob([txt],{type:'text/plain'}),'raby-pr-'+stamp()+'.'+kind);return txt;}
function exportSRT(){try{exportSubs('srt');}catch(e){toast(e.message);}}

/* ---------- 匯出 ---------- */
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
const MIMES=[['video/mp4;codecs=avc1.640028,mp4a.40.2','MP4（H.264，最通用）','mp4'],['video/mp4;codecs=avc1.42E01E,mp4a.40.2','MP4（H.264 基本，最通用）','mp4'],['video/mp4;codecs=avc1,mp4a.40.2','MP4（H.264）','mp4'],['video/mp4','MP4（編碼由瀏覽器決定，相容性較差）','mp4'],['video/webm;codecs=vp9,opus','WebM（VP9）','webm'],['video/webm;codecs=vp8,opus','WebM（VP8）','webm'],['video/webm','WebM','webm']];
/* 快速匯出：一格一格算，不用等影片播完（WebCodecs，見 shared/fastexport.js） */
const _abufCache=new Map();
async function decodeAudioOf(m){if(_abufCache.has(m.id))return _abufCache.get(m.id);let b=null;try{if(m.file){b=await rabyAud.decode(m.file);}}catch(e){b=null;if(m.file&&m.file.size>rabyAud.BIG&&!/沒有聲音/.test(e.message))toast('「'+m.name+'」的聲音讀不出來：'+e.message);}_abufCache.set(m.id,b);return b;}
async function mixAudio(T){const cl=P.clips.filter(c=>c.kind!=='text'&&!c.mute&&trackAudible(c)&&c.vol*trackVol(c)>0&&c.dur>0.01&&(mediaOf(c)||{}).kind!=='image');if(!cl.length)return null;
  const bufs=new Map();let any=false;for(const c of cl){const m=mediaOf(c);if(!m||m.missing)continue;if(!bufs.has(m.id)){/* v440：很長的素材只讀片段用到的那一段，不用把整支聲音放進記憶體 */let R=null;if(m.file&&m.dur>240&&!prCl(c)&&!_abufCache.has(m.id))try{R=await rabyAud.open(m.file);}catch(e){}if(R){const a=Math.max(0,c.in-3),z=Math.min(R.dur,c.in+c.dur*c.speed+3);if(z>a){const b=await R.range(a,z);bufs.set('r'+c.id,{b,a,d:R.dur});any=true;}continue;}bufs.set(m.id,await decodeAudioOf(m));}if(prCl(c)&&window.dnBuf){const dk='dn'+m.id+'|'+prCl(c);if(!bufs.has(dk)){let db=null;try{db=await dnBuf(m,prCl(c));}catch(e){}bufs.set(dk,db);}}if(bufs.get(m.id))any=true;}if(!any)return null;
  const SR=48000,oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(T*SR)),SR);
  for(const c0 of cl){const rg=bufs.get('r'+c0.id),b=rg?rg.b:(prCl(c0)&&c0.mid&&mediaOf(c0)&&bufs.get('dn'+mediaOf(c0).id+'|'+prCl(c0)))||bufs.get(c0.mid&&mediaOf(c0)?mediaOf(c0).id:-1);if(!b)continue;let c=c0;const nw=nestWin(c0);if(nw){const a=Math.max(c0.start,nw[0]),z=Math.min(c0.start+c0.dur,nw[1]);if(z-a<.01)continue;c={...c0,start:a,dur:z-a,in:c0.in+(a-c0.start)*c0.speed,fadeIn:a>c0.start?0:c0.fadeIn,fadeOut:z<c0.start+c0.dur?0:c0.fadeOut};}const X=window.xfInfo?xfInfo(c0,c,rg?rg.d:b.duration):null;if(X)c=X.c;const s=c.start,e=c.start+c.dur,vol=c.vol*trackVol(c),g=oc.createGain(),src=oc.createBufferSource();src.buffer=b;src.playbackRate.value=c.speed;
    g.gain.setValueAtTime(c.fadeIn>0?0:vol,s);if(c.fadeIn>0)g.gain.linearRampToValueAtTime(vol,s+c.fadeIn);if(c.fadeOut>0){g.gain.setValueAtTime(vol,Math.max(s+c.fadeIn,e-c.fadeOut));g.gain.linearRampToValueAtTime(0,e);}
    src.connect(window.prEqIn?prEqIn(oc,c0,g):g);let gx=g;if(X){const g3=oc.createGain();g3.gain.setValueCurveAtTime(X.curve,s,Math.max(.01,e-s));g.connect(g3);gx=g3;}const dk=duckCurve(c0,s,e);if(dk){const g2=oc.createGain();g2.gain.setValueCurveAtTime(dk,s,Math.max(.01,e-s));gx.connect(g2);g2.connect(oc.destination);}else gx.connect(oc.destination);src.start(s,rg?Math.max(0,c.in-rg.a):c.in,c.dur*c.speed);}
  return await oc.startRendering();}
async function waitSeeks(){const dl=performance.now()+3000;for(;;){const pend=[...elMap.values()].map(r=>r.el).filter(e=>e.seeking||(e.readyState<2&&e.src&&e.tagName==='VIDEO'));if(!pend.length||performance.now()>dl)return;
    await Promise.race([...pend.map(e=>new Promise(r=>{const f=()=>{e.removeEventListener('seeked',f);e.removeEventListener('loadeddata',f);r();};e.addEventListener('seeked',f);e.addEventListener('loadeddata',f);})),sleep(300)]);}}
function origOn(){useOrig=true;dropAllEls();}function origOff(){useOrig=false;dropAllEls();}
async function fastExport(){const fps=prFps.exact(+$('#eFps').value),bit=+$('#eBit').value,T=expLen(),R0=expR0();$('#dExp').close();pause();P.sel=null;markSel();buildProps();origOn();
  const ex={cancel:false,fast:true,fps0:P.fps};exporting=ex;$('#expMask').style.display='grid';const hint=$('#expBox').querySelectorAll('.hint')[1]||document.createElement('div'),oldHint=hint.innerHTML;hint.innerHTML='快速匯出：一格一格算，通常比影片本身還快。<br>請把這個分頁留在最前面。';
  const bar=f=>{$('#expBar').firstElementChild.style.width=(f*100)+'%';$('#expTxt').textContent=Math.round(f*100)+'%';};const t0=performance.now();
  let audio=null;
  try{bar(0);$('#expTxt').textContent='正在處理聲音…';audio=await expAudio();
    const ck=await rabyFast.check(P.w,P.h,fps,bit,!!audio);
    if(ck.why){exporting=null;$('#expMask').style.display='none';hint.innerHTML=oldHint;const o=rabyFast.fallbackOption($('#eFmt'));if(!o)return toast('快速匯出用不了：'+ck.why);$('#eFmt').value=o.value;toast('快速匯出用不了（'+ck.why+'），改用一般錄影方式（'+o.textContent+'），影片多長就要等多久');return startExport();}
    const blob=await rabyFast.encode({canvas:cv,w:P.w,h:P.h,fps,bitrate:bit,duration:T,audio,renderFrame:async(i,t)=>{P.t=t+R0;sync();await waitSeeks();draw();},cancelled:()=>ex.cancel,onProgress:bar});
    download(blob,($('#eName').value||'raby-pr')+'-'+stamp()+'.mp4');
    toast('匯出完成（用了 '+((performance.now()-t0)/1000).toFixed(1)+' 秒），檔案已下載。'+(blob.audioCodec==='opus'?'這台電腦的瀏覽器不能編 AAC，聲音改用 Opus：手機、新版播放器和剪輯軟體大多能播，少數舊播放器可能沒聲音。':''),blob.audioCodec==='opus'?9000:undefined);}
  catch(e){if(e.message==='cancel')toast('已取消匯出');else toast('快速匯出失敗：'+e.message+'。可以改選其他格式再試');}
  finally{if(exporting===ex){exporting=null;$('#expMask').style.display='none';hint.innerHTML=oldHint;}origOff();P.t=0;sync();}}
/* GIF 動圖：一格一格畫，縮小後交給 shared/gif.js。沒有聲音。 */
const GIF_MAX=60;
async function gifExport(){const T=expLen(),R0=expR0(),gw=Math.min(P.w,+$('#eGifW').value||480),gh=Math.max(2,Math.round(P.h*gw/P.w)),fps=+$('#eGifFps').value||12;
  if(T>GIF_MAX)return toast('動圖最多 '+GIF_MAX+' 秒（GIF 檔案會非常大）。請先把影片剪短，或改匯出 MP4');
  $('#dExp').close();pause();P.sel=null;markSel();buildProps();origOn();
  const ex={cancel:false,fast:true,fps0:P.fps};exporting=ex;$('#expMask').style.display='grid';const hint=$('#expBox').querySelectorAll('.hint')[1]||document.createElement('div'),oldHint=hint.innerHTML;hint.innerHTML='正在做動圖（沒有聲音）。<br>請把這個分頁留在最前面。';
  const bar=f=>{$('#expBar').firstElementChild.style.width=(f*100)+'%';$('#expTxt').textContent=Math.round(f*100)+'%';};const t0=performance.now();
  try{const sc=document.createElement('canvas');sc.width=gw;sc.height=gh;const sx=sc.getContext('2d',{willReadFrequently:true});sx.imageSmoothingQuality='high';
    const g=rabyGif.create(gw,gh,{fps}),N=Math.max(1,Math.round(T*fps));
    for(let i=0;i<N;i++){if(ex.cancel)throw new Error('cancel');P.t=R0+i/fps;sync();await waitSeeks();draw();sx.drawImage(cv,0,0,gw,gh);g.addFrame(sx.getImageData(0,0,gw,gh));if(i%2===0){bar(i/N);await sleep(0);}}
    const blob=g.finish();download(blob,($('#eName').value||'raby-pr')+'-'+stamp()+'.gif');
    toast('動圖完成（'+gw+'×'+gh+'，'+(blob.size/1048576).toFixed(1)+' MB，用了 '+((performance.now()-t0)/1000).toFixed(1)+' 秒），檔案已下載。'+(blob.size>15*1048576?'檔案偏大，有些聊天軟體可能傳不上去，可以改小一點的寬度或順暢度。':''));}
  catch(e){if(e.message==='cancel')toast('已取消匯出');else toast('動圖匯出失敗：'+e.message);}
  finally{if(exporting===ex){exporting=null;$('#expMask').style.display='none';hint.innerHTML=oldHint;}origOff();P.t=0;sync();}}
/* v608 ProRes（後製、交片用的高畫質影片，shared/prores.js 自己編）：一格一格畫，跟快速匯出同一套畫面；4444 沒有東西的地方是透明 */
const isPR=v=>v==='prores'||v==='prores4444';
async function proresExport(kind){const fps=prFps.exact(+$('#eFps').value),T=expLen(),R0=expR0(),k4=kind==='prores4444',big=rabyProres.size(P.w,P.h,fps,T,k4?'4444':'hq');
  if(big>2e9&&!await rabyConfirm('這支大約會有 '+(big/1e9).toFixed(1)+' GB（ProRes 是後製用的，檔案本來就很大）。硬碟空間夠嗎？要繼續嗎？'))return;
  $('#dExp').close();pause();P.sel=null;markSel();buildProps();origOn();
  const ex={cancel:false,fast:true,fps0:P.fps,alpha:k4};exporting=ex;$('#expMask').style.display='grid';const hint=$('#expBox').querySelectorAll('.hint')[1]||document.createElement('div'),oldHint=hint.innerHTML;hint.innerHTML='正在做 ProRes：一格一格算。<br>請把這個分頁留在最前面。';
  const bar=f=>{$('#expBar').firstElementChild.style.width=(f*100)+'%';$('#expTxt').textContent=Math.round(f*100)+'%';},t0=performance.now();
  try{bar(0);$('#expTxt').textContent='正在處理聲音…';const audio=await expAudio(),n=Math.max(1,Math.round(T*fps));
    const blob=await rabyProres.mov({w:P.w,h:P.h,fps,n,kind:k4?'4444':'hq',alpha:k4,audio,frame:async i=>{P.t=i/fps+R0;sync();await waitSeeks();draw();return cv;},onP:bar,cancelled:()=>ex.cancel});
    download(blob,($('#eName').value||'raby-pr')+'-'+stamp()+'.mov');toast('匯出完成（'+(blob.size>1e9?(blob.size/1e9).toFixed(1)+' GB':Math.max(.1,blob.size/1e6).toFixed(1)+' MB')+'，用了 '+((performance.now()-t0)/1000).toFixed(1)+' 秒），檔案已下載。');}
  catch(e){toast(e.message==='cancel'?'已取消匯出':'ProRes 匯出失敗：'+e.message);}
  finally{if(exporting===ex){exporting=null;$('#expMask').style.display='none';hint.innerHTML=oldHint;}origOff();draw.ok=false;P.t=0;sync();}}
const EXP_HINT={prores:'交給 Premiere、Final Cut、達文西繼續做，或交片用的高畫質 MOV，檔案很大，一般播放器、LINE 不適合。',prores4444:'同樣是後製用的 MOV，沒有東西的地方是透明，可以疊在別的影片上。只有圖卡、字幕或去背的片段時用。',fast:'一格一格算出影片，通常比影片本身還快。匯出期間請把分頁留在最前面。',gif:'做成會動的圖片，沒有聲音，適合貼在網頁、簡報或聊天。最多 '+60+' 秒。',rec:'會從頭播放一次並即時錄下來，所以需要的時間等於影片長度。匯出期間請把分頁留在最前面。'};
function expUI(){const v=$('#eFmt').value,gif=v==='gif';$('#eGifRow').style.display=$('#eGifFpsRow').style.display=gif?'':'none';const pr=isPR(v);$('#eBitRow').style.display=gif||pr?'none':'';$('#eFpsRow').style.display=gif?'none':'';const z=pr&&total()?rabyProres.size(P.w,P.h,+$('#eFps').value||30,expLen(),v==='prores'?'hq':'4444'):0;$('#eHint').textContent=EXP_HINT[v==='fast'||gif||pr?v:'rec']+(z?' 這支大約 '+(z>1e9?(z/1e9).toFixed(1)+' GB':Math.max(1,Math.round(z/1e6))+' MB')+'。':'');}
async function startExport(){if(!total())return toast('時間軸上還沒有片段');if(P.clips.some(c=>c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{missing:true}).missing))return toast('有片段缺少素材檔，請先把檔案重新匯入');
  if(exporting)return toast('正在匯出中，請等它完成');
  if($('#eFmt').value==='fast')return fastExport();
  if($('#eFmt').value==='gif')return gifExport();
  if(isPR($('#eFmt').value))return proresExport($('#eFmt').value);
  const mime=$('#eFmt').value,ext=(MIMES.find(m=>m[0]===mime)||[])[2]||'webm',fps=+$('#eFps').value;$('#dExp').close();pause();P.sel=null;markSel();buildProps();
  if(actx&&actx.state!=='running')await actx.resume();origOn();
  const stream=cv.captureStream(fps);let dest=null;if(actx){dest=actx.createMediaStreamDestination();masterAn.connect(dest);/* 整片音量之後的聲音 */dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));}
  let rec;try{rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:+$('#eBit').value,audioBitsPerSecond:192000});}catch(e){if(dest)masterAn.disconnect(dest);origOff();return toast('這個瀏覽器不支援這個格式，請換一個格式');}
  const chunks=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
  exporting={rec,cancel:false,fps0:P.fps,len:total()};P.fps=fps;$('#expMask').style.display='grid';
  rec.onstop=()=>{const ex=exporting;exporting=null;P.fps=ex.fps0;origOff();$('#expMask').style.display='none';stream.getTracks().forEach(t=>t.stop());if(dest)try{masterAn.disconnect(dest);}catch(e){}
    if(ex.cancel){toast('已取消匯出');return;}let blob=new Blob(chunks,{type:mime.split(';')[0]});const nm=($('#eName').value||'raby-pr')+'-'+stamp()+'.'+ext;
    if(ext==='webm')rabyFast.fixWebm(blob,ex.len*1000).then(b=>{download(b,nm);toast('匯出完成，檔案已下載');});else{download(blob,nm);toast('匯出完成，檔案已下載');}};
  P.t=0;sync();await sleep(900);rec.start(1000);play();}
function finishExport(){const ex=exporting;if(!ex||ex.done)return;ex.done=true;setTimeout(()=>{try{ex.rec.stop();}catch(e){}},250);}

/* ---------- 專案檔 ---------- */
let realClips=null;/* v438：送到剪映時會暫時把時間軸換成一段一段算，這時候自動存檔要存原本整條 */
const serialize=()=>JSON.stringify({app:'raby-pr',v:1,w:P.w,h:P.h,fps:P.fps,ntsc:P.ntsc||undefined,fpsT:P.fpsT||undefined,media:P.media.map(m=>({id:m.id,name:m.name,kind:m.kind,dur:m.dur,w:m.w,h:m.h,label:m.label||undefined,orig:m.orig||undefined,bin:m.bin||undefined,bgk:m.bgk,alpha:m.alpha||undefined,il:m.il||undefined})),bins:P.bins||[],subs:P.subs||[],clips:realClips||P.clips,tracks:TRACKS,markers:P.markers||[],io:P.io||null,seqs:P.seqs||[],seqCur:P.seqCur||1,seqName:P.seqName||'序列 1'});
function deserialize(txt){const d=JSON.parse(txt);if(d.app!=='raby-pr')throw new Error('不是 RiDEA PR 的專案檔');pause();P.media.forEach(m=>m.url&&URL.revokeObjectURL(m.url));
  P.media=d.media.map(m=>({...m,missing:true,url:null,thumb:''}));P.clips=d.clips;TRACKS=Array.isArray(d.tracks)&&d.tracks.length?cpTracks(d.tracks):DEF_TRACKS();P.markers=Array.isArray(d.markers)?d.markers.filter(m=>m&&isFinite(m.t)).map(m=>({t:+m.t,name:String(m.name||'標記').slice(0,40)})):[];P.io=d.io&&isFinite(d.io.a)&&isFinite(d.io.b)?{a:+d.io.a,b:+d.io.b}:null;P.sel=null;P.t=0;P.sizeTouched=true;if(+d.fps>=12)P.fps=Math.min(60,Math.round(+d.fps));P.ntsc=!!d.ntsc;P.fpsT=!!d.fpsT;uid=Math.max(0,...P.media.map(m=>m.id),...P.clips.map(c=>c.id))+1;setSize(d.w,d.h,true);hist=[];hi=-1;commit();buildBin();
  if(P.media.length)toast('專案已開啟。請把原本的素材檔再拖進來一次（檔名相同會自動對上）');}


/* AI 連線在 shared/ai-connect.js */

/* ---------- 一鍵成片、AI 字幕 ---------- */
function autoCut(){const used=new Set(P.clips.map(c=>c.mid)),vis=P.media.filter(m=>!m.missing&&m.kind!=='audio'&&!used.has(m.id)),aud=P.media.filter(m=>!m.missing&&m.kind==='audio'&&!used.has(m.id));
  if(!vis.length&&!aud.length)return toast(P.media.length?'素材庫裡的素材都已經在時間軸上了':'請先把影片或照片拖進來');
  const KB=['in','out','left','right'],ar=P.w/P.h;let t=trackEnd('V1'),lastC=null;
  vis.forEach((m,i)=>{const c=mkClip(m,'V1',t);if(m.kind==='image'){c.dur=3;c.kb=KB[i%4];}if(!lastC){c.fadeIn=.4;}else{c.tr={type:['dissolve','push','dissolve','zoom','wipe'][i%5],d:.5};}const r=m.w/m.h;if(m.kind==='video'&&(r>ar*1.25||r<ar/1.25))c.fit='blur';P.clips.push(c);t+=c.dur;lastC=c;});
  if(lastC){lastC.fadeOut=.5;}
  const T=total();if(aud.length&&T>0){const m=aud[0],c=mkClip(m,'A1',trackEnd('A1'));c.dur=Math.min(m.dur,T-c.start);if(c.dur>.4){c.fadeOut=Math.min(1.5,c.dur/2);c.vol=P.clips.some(k=>(mediaOf(k)||{}).kind==='video')?.35:1;P.clips.push(c);}}
  P.sel=null;P.noWelcome=true;commit();seek(0);$('#tlScroll').scrollLeft=0;toast('已自動排好。按播放看看，不滿意可以直接拖曳調整');}
async function aiCaptions(){const topic=$('#capTopic').value.trim(),n=+$('#capN').value;if(!topic)throw new Error('請先寫影片主題');
  const txt=await callLLM('你是短影音文案寫手。依主題寫出影片字幕，用繁體中文，每句 8 到 16 個字，一行一句，口語、有節奏，第一句要能吸引人停下來看。只輸出字幕本身，不要編號、引號和說明。',`主題：${topic}\n句數：${n}`,800);
  const lines=txt.split('\n').map(l=>l.replace(/^[\s\d.、\-•*]+/,'').trim()).filter(Boolean).slice(0,n);if(!lines.length)throw new Error('沒有收到字幕');
  if($('#capRep').checked)P.clips=P.clips.filter(c=>c.kind!=='text');
  const T=total()||lines.length*2.5,span=T/lines.length;let added=0;lines.forEach((l,i)=>{const s=i*span,d=Math.max(.3,span-.05);if(overlaps({start:s,dur:d},P.clips.filter(c=>c.track==='T1')))return;addText(l,s,d);added++;});
  P.noWelcome=true;commit();$('#dCap').close();toast(`已加上 ${added} 句字幕，點字幕可以改字和樣式`);}
async function aiTranscribe(){const cfg=aiCfg();let c=sel();if(!c||!hasSrc(c))c=P.clips.filter(k=>hasSrc(k)).sort((a,b)=>a.start-b.start)[0];if(!c)throw new Error('時間軸上沒有影片或聲音片段');
  const m=mediaOf(c);if(!m||!m.file)throw new Error('這個片段的原始檔不在，請重新匯入素材');if(m.file.size>25e6)throw new Error('檔案超過 25MB，語音辨識服務通常不收，請先剪短或壓縮');
  const key=cfg.sttKey||(cfg.provider==='openai'?cfg.key:''),base=(cfg.sttBase||(cfg.provider==='openai'&&cfg.base)||'https://api.openai.com/v1').replace(/\/+$/,'');
  if(!key&&!cfg.sttBase)throw aiNeed('stt','自動聽打字幕要用 ChatGPT 的金鑰');
  const fd=new FormData();fd.append('file',m.file,m.name);fd.append('model',cfg.sttModel||AI_MODEL.stt);fd.append('response_format','srt');fd.append('language','zh');
  const{t:txt}=await aiFetch(base+'/audio/transcriptions',{method:'POST',headers:key?{authorization:'Bearer '+key}:{},body:fd});
  const before=P.clips.length;importSRT(txt,it=>{const a=c.start+(it.a-c.in)/c.speed,b=c.start+(it.b-c.in)/c.speed,s=Math.max(a,c.start),e=Math.min(b,c.start+c.dur);return e-s>.15?{a:s,b:e,text:it.text}:null;});
  if(P.clips.length>before)$('#dCap').close();}
(function initAIUI(){
  $('#bAI').onclick=()=>openAI();$('#bAuto').onclick=autoCut;$('#wAuto').onclick=autoCut;$('#bCap').onclick=()=>$('#dCap').showModal();
  $('#capGo').onclick=()=>aiRun($('#capGo'),aiCaptions);$('#capStt').onclick=()=>aiRun($('#capStt'),aiTranscribe);
  $('#wOpen').onclick=()=>$('#fMedia').click();$('#wBlank').onclick=()=>{P.noWelcome=true;showWelcome();};
})();

/* ---------- 指令系統：畫面按鈕、AI、外部程式共用 ---------- */
const CMDS={};function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
const numv=(v,lo,hi,d)=>{v=+v;return isFinite(v)?clamp(v,lo,hi):d;},hexOk=(v,d)=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:d;
function cmdClip(a){const v=a&&a.clip;let c;if(v==null||v==='selected'){c=sel();if(!c)throw new Error('沒有選取片段');}else{c=P.clips.find(x=>x.id===+v);if(!c)throw new Error('找不到片段 '+v);}if(trackLocked(c))throw new Error('「'+trackOf(c.track).name+'」鎖住了，先解開才能改');return c;}
function removeSilence(c,o){o=o||{};const m=c.kind==='text'?null:mediaOf(c);if(!m||!hasSrc(c))throw new Error('這個片段沒有聲音可以分析');if(!m.peaks)throw new Error('這個素材的聲音還沒分析好（檔案超過 150MB、太長，或沒有聲音）');
  const RT=40,a0=Math.floor(c.in*RT),a1=Math.min(m.peaks.length,Math.ceil((c.in+c.dur*c.speed)*RT));let mx=0;for(let i=a0;i<a1;i++)mx=Math.max(mx,m.peaks[i]);if(mx<.01)throw new Error('這段幾乎沒有聲音');
  const thr=mx*clamp(+o.level||.08,.01,.5),minGap=clamp(+o.minGap||.45,.15,5),pad=clamp(o.pad==null?.08:+o.pad,0,.5),loud=[];let st=-1;
  for(let i=a0;i<a1;i++){const on=m.peaks[i]>=thr;if(on&&st<0)st=i;if(st>=0&&(!on||i===a1-1)){loud.push([st/RT,(on?i+1:i)/RT]);st=-1;}}
  if(!loud.length)throw new Error('找不到有聲音的部分');const segs=[loud[0].slice()];for(let i=1;i<loud.length;i++){const L=segs[segs.length-1];if(loud[i][0]-L[1]<minGap)L[1]=loud[i][1];else segs.push(loud[i].slice());}
  const s0=c.in,s1=c.in+c.dur*c.speed;segs.forEach(g=>{g[0]=Math.max(s0,g[0]-pad);g[1]=Math.min(s1,g[1]+pad);});
  const kept=segs.reduce((t,g)=>t+(g[1]-g[0]),0),removed=(s1-s0-kept)/c.speed;if(removed<.2)return 0;
  const end0=c.start+c.dur,idx=P.clips.indexOf(c);let t=c.start;const parts=segs.map((g,i)=>{const n=cpClip(c);n.id=i?uid++:c.id;n.in=g[0];n.dur=(g[1]-g[0])/c.speed;n.start=t;t+=n.dur;if(i)n.fadeIn=0;if(i<segs.length-1)n.fadeOut=0;return n;});
  P.clips.splice(idx,1,...parts);P.clips.forEach(k=>{if(k.track===c.track&&!parts.includes(k)&&k.start>=end0-1e-4)k.start=Math.max(0,k.start-removed);});P.sel=parts[0].id;return removed;}
const IOT=()=>[['fade','淡入淡出'],['slideL','左右滑動'],['slideU','上下滑動'],['zoom','縮放'],['wipe','擦除']].concat(TRN.filter(([id])=>!LEGT.has(id)&&id!=='dissolve'));
const TRS=IOT().map(x=>x[0]),KBS=['none','in','out','left','right','up','down'];
reg('clip.set','修改片段','clip（片段 id）, start（開始秒數）, dur（長度秒數）, speed（0.25-4）, vol（音量倍數 0-5.6，1＝原本）, mute, fit（cover、contain、blur＝模糊背景）, scale（0.1-4）, x, y（位移百分比 -100 到 100）, rot（-180 到 180）, flipH, opacity（0-1）, fadeIn, fadeOut（秒 0-3）, inT, outT（進場／出場方式：fade、slideL、slideU、zoom、wipe，也可以用轉場庫的名稱，例如 zoomBlur、spinBlur、pop、glitchTr、flashBright）, blend（疊加方式：'+BLN.map(b=>b[0]+'＝'+b[1]).join('、')+'）, cropL, cropR, cropT, cropB（裁掉的 % 0-90）, kb（none、in、out、left、right、up、down）, br, ct, sa（亮度對比飽和，100 是原樣）, mask（none、circle＝圓形、round＝圓角）, radius（圓角 0-50）, border（外框粗細 0-40）, borderColor',a=>{const c=cmdClip(a),txt=c.kind==='text',m=txt?null:mediaOf(c);
  if(a.start!=null)c.start=numv(a.start,0,7200,c.start);if(a.speed!=null&&hasSrc(c)){const span=c.dur*c.speed,e0=c.start+c.dur;c.speed=numv(a.speed,.25,4,1);c.dur=span/c.speed;const d=c.start+c.dur-e0;P.clips.forEach(k=>{if(k!==c&&k.track===c.track&&k.start>=e0-1e-4)k.start=Math.max(0,k.start+d);});}
  if(a.dur!=null)c.dur=clamp(+a.dur||c.dur,.1,hasSrc(c)?(m.dur-c.in)/c.speed:3600);if(a.fadeIn!=null)c.fadeIn=numv(a.fadeIn,0,3,0);if(a.fadeOut!=null)c.fadeOut=numv(a.fadeOut,0,3,0);
  if(!txt){for(const[k,lo,hi]of[['vol',0,VMAX],['scale',.1,4],['x',-100,100],['y',-100,100],['rot',-180,180]])if(a[k]!=null)c[k]=numv(a[k],lo,hi,c[k]||0);if(a.opacity!=null)c.op=numv(a.opacity,0,1,1);if(a.mute!=null)c.mute=!!a.mute;if(a.flipH!=null)c.flipH=!!a.flipH;
    if(['cover','contain','blur'].includes(a.fit))c.fit=a.fit;if(['none','circle','round'].includes(a.mask))c.mask=a.mask;if(a.radius!=null)c.radius=numv(a.radius,0,50,16);if(a.border!=null)c.border=numv(a.border,0,40,0);if(a.borderColor)c.borderColor=hexOk(a.borderColor,'#ffffff');if(a.blend!=null){if(!BLENDS[a.blend])throw new Error('沒有這種疊加方式：'+a.blend);c.blend=a.blend;}for(const k of['cropL','cropR','cropT','cropB'])if(a[k]!=null)c[k]=numv(a[k],0,90,0);if(a.inT!=null&&!TRS.includes(a.inT))throw new Error('沒有這種進場方式：'+a.inT);if(a.outT!=null&&!TRS.includes(a.outT))throw new Error('沒有這種出場方式：'+a.outT);if(TRS.includes(a.inT))c.inT=a.inT;if(TRS.includes(a.outT))c.outT=a.outT;if(KBS.includes(a.kb))c.kb=a.kb;for(const k of['br','ct','sa'])if(a[k]!=null)c.f[k]=numv(a[k],0,300,100);}
  place(c,null);});
reg('clip.split','把片段在指定秒數切開','clip, at（時間軸上的秒數）',a=>{const c=cmdClip(a),t=numv(a.at,0,7200,P.t);if(!(t>c.start+.03&&t<c.start+c.dur-.03))throw new Error('切點不在這個片段裡');const n=cpClip(c);n.id=uid++;n.start=t;n.dur=c.start+c.dur-t;if(hasSrc(c))n.in=c.in+(t-c.start)*c.speed;n.fadeIn=0;c.dur=t-c.start;c.fadeOut=0;P.clips.push(n);});
reg('clip.transition','設定這段和前一段之間的轉場（兩段要接在一起）','clip, type（none＝取消；可用：'+TRN.map(x=>x[0]+'＝'+x[1]).join('、')+'）, dur（秒 0.2-2，預設 0.6）, align（center 跨在接點中間、start 從接點開始、end 到接點結束；不給＝自動）',a=>{const c=cmdClip(a);if(!adjPrev(c))throw new Error('這段前面沒有緊接著的影片或照片，轉場要兩段接在一起才能用');const ty=String(a.type||'dissolve');if(ty==='none'){delete c.tr;return;}if(!TRN.some(x=>x[0]===ty))throw new Error('沒有這種轉場：'+ty);c.tr=trNew(c,ty,numv(a.dur,.2,2,.6));if(a.align!=null){const o={center:.5,start:0,end:1}[a.align];if(o==null)throw new Error('align 要是 center、start 或 end');c.tr.o=o;}});
reg('clip.transitionAll','影片 1 全部接縫一次加上同一種轉場','type（同 clip.transition，none＝全部取消）, dur',a=>{const ty=String(a.type||'dissolve');let n=0;for(const c of P.clips.filter(k=>k.track==='V1')){if(!adjPrev(c))continue;if(ty==='none')delete c.tr;else{if(!TRN.some(x=>x[0]===ty))throw new Error('沒有這種轉場：'+ty);c.tr=trNew(c,ty,numv(a.dur,.2,2,.6));}n++;}if(!n)throw new Error('影片 1 上沒有兩段接在一起的地方');});
reg('clip.trim','把片段的開頭或結尾剪到指定秒數（保留另一邊）','clip, side（start＝剪掉前面、end＝剪掉後面）, at（時間軸上的秒數，預設播放頭）',a=>{const c=cmdClip(a),t=numv(a.at,0,7200,P.t),ed=c.start+c.dur;if(!(t>c.start+.1&&t<ed-.1))throw new Error('剪的位置要在這個片段中間');if(a.side==='start'){const d=t-c.start;if(hasSrc(c))c.in+=d*c.speed;c.start=t;c.dur=ed-t;}else if(a.side==='end'){c.dur=t-c.start;}else throw new Error('side 要是 start 或 end');});
const isVisClip=c=>c.kind!=='text'&&mediaOf(c)&&mediaOf(c).kind!=='audio';
const fxPut=(c,id,a)=>{c.fx=c.fx||[];const i=c.fx.findIndex(f=>f.t===id);if(a.remove){if(i>=0)c.fx.splice(i,1);if(!c.fx.length)delete c.fx;return;}const amt=numv(a.amount,0,100,EFX[id].d);if(i>=0)c.fx[i].a=amt;else{if(c.fx.length>=6)throw new Error('一個片段最多疊 6 個特效，先移除幾個');c.fx.push({t:id,a:amt});}};
reg('clip.effect','給影片或照片片段加上、調整或移除一個特效（可疊加）','clip, effect（'+EFN.map(k=>k+'＝'+EFX[k].n).join('、')+'）, amount（強度 0-100）, remove（true＝移除這個特效）',a=>{const c=cmdClip(a);if(!isVisClip(c))throw new Error('特效只能用在影片或照片片段');const id=String(a.effect||'');if(!EFX[id])throw new Error('沒有這個特效：'+id);fxPut(c,id,a);});
reg('clip.effectsClear','清掉一個片段上所有特效','clip',a=>{const c=cmdClip(a);delete c.fx;});
reg('effects.applyAll','把同一個特效一次加到全部影片和照片片段（或全部移除）','effect, amount（0-100）, remove（true＝從全部片段移除）',a=>{const id=String(a.effect||'');if(!EFX[id])throw new Error('沒有這個特效：'+id);const list=P.clips.filter(isVisClip);if(!list.length)throw new Error('時間軸上沒有影片或照片');list.forEach(c=>fxPut(c,id,a));});
reg('clip.delete','刪除片段','clip, ripple（true 表示後面的片段往前補上）',a=>{const c=cmdClip(a);P.clips=P.clips.filter(k=>k!==c);if(a.ripple)P.clips.forEach(k=>{if(k.track===c.track&&k.start>=c.start+c.dur-1e-4)k.start=Math.max(0,k.start-c.dur);});if(P.sel===c.id)P.sel=null;});
reg('clip.removeSilence','自動把片段裡沒聲音的停頓剪掉，後面自動往前補','clip, level（靈敏度 0.03-0.3，越大剪越多，預設 0.08）, minGap（停頓超過幾秒才剪，預設 0.45）',a=>{const r=removeSilence(cmdClip(a),a);if(!r)throw new Error('這段沒有明顯的停頓');});
reg('text.add','新增字幕','text, start, dur（秒）, size（像素）, color, y（上下位置百分比）',a=>{let s=numv(a.start,0,7200,P.t),d=numv(a.dur,.2,600,3);if(overlaps({start:s,dur:d},P.clips.filter(c=>c.track==='T1')))s=trackEnd('T1');const c=addText(String(a.text||'').slice(0,200),s,d);if(a.size!=null)c.size=numv(a.size,16,300,c.size);if(a.color)c.color=hexOk(a.color,c.color);if(a.y!=null)c.y=numv(a.y,0,100,c.y);});
const txSet=(c,a)=>{if(a.text!=null)c.text=String(a.text).slice(0,200);if(a.size!=null)c.size=numv(a.size,16,300,c.size);if(a.color)c.color=hexOk(a.color,c.color);if(a.stroke)c.stroke=hexOk(a.stroke,c.stroke);if(a.strokeW!=null)c.strokeW=numv(a.strokeW,0,30,c.strokeW);if(a.bgOn!=null)c.bgOn=!!a.bgOn;if(a.bg)c.bg=hexOk(a.bg,c.bg);if(a.x!=null)c.x=numv(a.x,0,100,c.x);if(a.y!=null)c.y=numv(a.y,0,100,c.y);};
reg('text.set','修改一句字幕','clip, text, size, color, stroke（描邊色）, strokeW, bgOn（底色開關）, bg, x, y（位置百分比）',a=>{const c=cmdClip(a);if(c.kind!=='text')throw new Error('這個片段不是字幕');txSet(c,a);});
reg('text.styleAll','一次修改全部字幕的樣式','size, color, stroke, strokeW, bgOn, bg, x, y',a=>{const b=Object.assign({},a);delete b.text;const list=P.clips.filter(isCap);if(!list.length)throw new Error('時間軸上沒有字幕');list.forEach(c=>txSet(c,b));});
reg('media.append','把素材庫裡的素材接到時間軸最後面','media（素材 id）',a=>{const m=P.media.find(x=>x.id===+a.media);if(!m||m.missing)throw new Error('找不到素材');const tr=m.kind==='audio'?'A1':'V1';P.clips.push(mkClip(m,tr,trackEnd(tr)));});
reg('project.size','改畫面比例','size（"9:16"、"16:9"、"1:1"、"4:5"）',a=>{const m={'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080],'4:5':[1080,1350]}[a.size];if(!m)throw new Error('size 不正確');P.sizeTouched=true;setSize(m[0],m[1],true);});
/* ---------- 主軌自動靠攏：影片 1 永遠不留空隙，上面的字幕和疊圖跟著走 ---------- */
let magnetOn=true;try{magnetOn=localStorage.getItem('raby_pr_magnet')!=='0';}catch(e){}
function packMain(){const main=P.clips.filter(c=>c.track==='V1'&&!c.nest).sort((a,b)=>a.start-b.start);let t=0;const moves=[];for(const c of main){const d=t-c.start;if(Math.abs(d)>1e-4)moves.push([c.start,c.start+c.dur,d]);t+=c.dur;}
  if(!moves.length)return;const others=P.clips.filter(c=>c.track!=='V1'&&trackKind(c.track)!=='a').map(c=>[c,moves.find(m=>c.start>=m[0]-1e-4&&c.start<m[1]-1e-4)]);
  let u=0;for(const c of main){c.start=u;u+=c.dur;}others.forEach(([c,m])=>{if(m)c.start=Math.max(0,c.start+m[2]);});if(window.nestFix)nestFix();}
const _commitM=commit;commit=function(){if(magnetOn)packMain();_commitM();};
/* ---------- 找出音樂的節拍 ---------- */
function beatsOf(m){if(m.beat!==undefined)return m.beat;m.beat=null;const pk=m.peaks;if(!pk||pk.length<400)return null;const RT=40,n=pk.length,on=new Float32Array(n);for(let i=2;i<n;i++)on[i]=Math.max(0,pk[i]-(pk[i-1]+pk[i-2])/2);
  let best=0,lag=0;const N=Math.min(n,RT*90);for(let L=Math.round(RT*60/180);L<=Math.round(RT*60/70);L++){let v=0;for(let i=L;i<N;i++)v+=on[i]*on[i-L];v/=(N-L);if(v>best){best=v;lag=L;}}
  if(!lag||best<=0)return null;const y0=lag>1?acAt(on,N,lag-1):0,y2=acAt(on,N,lag+1),den=y0-2*best+y2,fine=lag+(den?clamp(.5*(y0-y2)/den,-.5,.5):0),step=fine/RT;
  let bp=0,bv=-1;for(let ph=0;ph<lag;ph++){let v=0;for(let t=ph/RT;t<N/RT;t+=step)v+=on[Math.round(t*RT)]||0;if(v>bv){bv=v;bp=ph;}}
  /* v591：量出來的一拍有一點點誤差，歌長了會越差越多。從前面開始一段一段往後對齊真正的拍點，最後用直線算出準的速度 */
  let s1=step,f1=bp/RT;const fit=()=>{for(let span=8;;span*=2){const E=Math.min(n/RT,span),X=[],Y=[],V=[];for(let k=0;f1+k*s1<E;k++){const c=(f1+k*s1)*RT,R=Math.max(1,Math.min(4,Math.round(s1*RT*.15)));let bi=-1,b=0,sum=0,sw=0;for(let i=Math.max(0,Math.round(c)-R);i<=Math.min(n-1,Math.round(c)+R);i++)if(on[i]>b){b=on[i];bi=i;}
      if(bi<0)continue;for(let i=Math.max(0,bi-1);i<=Math.min(n-1,bi+1);i++){sum+=on[i];sw+=on[i]*i;}X.push(k);Y.push(sw/sum/RT);V.push(b);}
    if(X.length>7){let W=0,mx=0,my=0;X.forEach((x,i)=>{W+=V[i];mx+=V[i]*x;my+=V[i]*Y[i];});mx/=W;my/=W;let a=0,b=0;X.forEach((x,i)=>{a+=V[i]*(x-mx)*(Y[i]-my);b+=V[i]*(x-mx)**2;});const k=b?a/b:s1;if(Math.abs(k/s1-1)<.03){s1=k;f1=my-k*mx;}}
    if(E>=n/RT)break;}f1=((f1%s1)+s1)%s1;};fit();
  /* 有時候會對到兩拍中間的小聲音（踩鈸），那半拍比較重就換過去 */{const w=f=>{let v=0;for(let t=f;t<n/RT-.1;t+=s1){const i=Math.round(t*RT);v+=Math.max(on[i-1]||0,on[i]||0,on[i+1]||0);}return v;},h=(f1+s1/2)%s1;if(w(h)>w(f1)*1.15){f1=h;fit();}}
  if(f1>s1-.045)f1-=s1;
  /* 每 2、4 拍取一次時，從第一個夠大聲的拍點開始數（歌通常從第一拍進來）；不對的話可以整排往後挪一拍 */
  const at=k=>{const i=Math.round((f1+k*s1)*RT);return i<2?Math.max(pk[0],pk[1],pk[2]):Math.max(on[i-1]||0,on[i]||0,on[i+1]||0);},K=Math.floor((n/RT-f1)/s1),V=Array.from({length:K},(_,k)=>at(k)),mid=V.slice().sort((a,b)=>a-b)[K>>1]||0,k0=Math.max(0,V.findIndex(v=>v>mid*.5));
  return m.beat={step:s1,first:f1,bpm:Math.round(60/s1),ph2:k0%2,ph4:k0%4};}
function acAt(on,N,L){let v=0;for(let i=L;i<N;i++)v+=on[i]*on[i-L];return v/(N-L);}
function cutToBeat(o){o=o||{};const mu=P.clips.filter(c=>trackKind(c.track)==='a').map(c=>[c,mediaOf(c)]).find(x=>x[1]&&x[1].kind==='audio');if(!mu)throw new Error('時間軸上要先有一首音樂');
  const b=beatsOf(mu[1]);if(!b)throw new Error('這首音樂抓不到明顯的節拍（太短、太安靜，或檔案太大沒分析）');const main=P.clips.filter(c=>c.track==='V1').sort((a,b)=>a.start-b.start);if(!main.length)throw new Error('影片 1 軌道上還沒有片段');
  const every=clamp(Math.round(+o.every||mu[0].bt||(b.step<.45?4:2)),1,16),unit=b.step*every,t0=window.prBeat?prBeat.first(mu[0],every):mu[0].start+((b.first-mu[0].in)%b.step+b.step)%b.step;let t=0,k=0;
  for(const c of main){const m=mediaOf(c),max=hasSrc(c)?(m.dur-c.in)/c.speed:3600;let end=t0+unit*Math.max(1,Math.round((t+c.dur-t0)/unit));while(end-t<.25)end+=unit;while(end-t>max+1e-3&&end-unit-t>=.25)end-=unit;const d=Math.min(end-t,max);
    const others=P.clips.filter(x=>x.track!=='V1'&&trackKind(x.track)!=='a'&&x.start>=c.start-1e-4&&x.start<c.start+c.dur-1e-4);others.forEach(x=>{x.start=Math.max(0,x.start+t-c.start);});c.start=t;c.dur=d;t+=d;k++;}
  return{bpm:b.bpm,n:k,every};}
reg('music.cutToBeat','照時間軸上音樂的節拍，重新調整影片 1 每個片段的長度，讓換畫面剛好落在拍點上','every（每幾拍換一個畫面，1-16，不填會自動選）',a=>{cutToBeat(a);});
reg('track.add','多加一條軌道','kind（video＝影片軌、audio＝聲音軌、text＝文字軌）',a=>{const k=String(a.kind||'video')[0];addTrack(k==='a'||k==='t'?k:'v');});
reg('track.remove','刪掉一條空的軌道','track（例如 V3、A2）',a=>{removeTrack(String(a.track||''));});
reg('track.set','設定軌道的開關','track（例如 V2、A1）, lock（鎖住）, hide（隱藏畫面，只限影片軌）, mute（靜音）, solo（只聽這條，只限聲音軌）, vol（整條軌道音量 0-2，1＝原本）, name（名稱）',a=>{const t=trackOf(String(a.track||''));if(!t)throw new Error('沒有這條軌道：'+a.track);for(const k of['lock','hide','mute','solo'])if(a[k]!=null)t[k]=!!a[k];if(a.vol!=null)t.vol=numv(a.vol,0,2,1);if(a.name)t.name=String(a.name).slice(0,20);});
reg('preview.quality','設定預覽畫質（越低播放越順，匯出不受影響）','quality（auto＝自動、1＝完整、0.5＝一半、0.25＝四分之一）',a=>{setPQ(a.quality);});
reg('media.proxy','（除錯用，平常全自動）開關大影片的輕版預覽，或替某個素材先做一份','on（true、false：全部開關）, media（素材 id：替這個素材做小檔）',a=>{if(a.on!=null)setProxyOn(!!a.on);if(a.media!=null){const m=P.media.find(x=>x.id===+a.media);if(!m)throw new Error('找不到素材');if(!queueProxy(m,true))throw new Error('這個素材不能做小檔（只有影片可以，而且瀏覽器要支援）');}});
reg('timeline.magnet','開關「自動靠攏」（影片 1 不留空隙）','on（true、false）',a=>{setMagnet(!!a.on);});
function setMagnet(v){magnetOn=v;try{localStorage.setItem('raby_pr_magnet',v?'1':'0');}catch(e){}const b=$('#bMagnet');if(b){b.textContent='自動靠攏：'+(v?'開':'關');b.classList.toggle('on',v);}}
(function(){const b=$('#bMagnet');if(!b)return;b.onclick=()=>{setMagnet(!magnetOn);if(magnetOn){commit();toast('已打開：影片 1 的片段會自動接在一起，不留黑畫面');}else toast('已關閉：片段可以自由擺放，中間可以留空');};setMagnet(magnetOn);
  $('#bBeat').onclick=()=>{try{const r=cutToBeat({});commit();toast('已照節拍排好（約 '+r.bpm+' BPM，每 '+r.every+' 拍換一個畫面）。不滿意按復原');}catch(e){toast(e.message);}};})();
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);return c.run(args&&typeof args==="object"?args:{});}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,60)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){P.noWelcome=true;commit();}return{ok,fail};}
function projSummary(){const r=v=>Math.round(v*100)/100;return{size:P.w+'x'+P.h,totalSeconds:r(total()),playhead:r(P.t),selected:P.sel,media:P.media.filter(m=>!m.missing).map(m=>({id:m.id,name:m.name,kind:m.kind,seconds:r(m.dur),onTimeline:P.clips.some(c=>c.mid===m.id)})),
  clips:P.clips.slice().sort((a,b)=>a.start-b.start).map(c=>c.kind==='text'?{id:c.id,track:'字幕',text:c.text,start:r(c.start),dur:r(c.dur)}:{id:c.id,track:c.track,kind:(mediaOf(c)||{}).kind,name:(mediaOf(c)||{}).name,start:r(c.start),dur:r(c.dur),speed:c.speed,vol:c.vol,fit:c.fit})};}
async function aiCommand(text){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM('你是影片剪輯師，在操作一個剪輯軟體。依使用者的要求，輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。clip 參數填片段的 id。你看不到影片畫面，只能依片段清單判斷。V1、V2 是影片軌，A1、A2 是音訊軌。做不到的事（例如看畫面挑精彩片段、去背、調整講話內容）就不要輸出指令。\n可用指令：\n'+cat,'目前專案：\n'+JSON.stringify(projSummary())+'\n\n使用者要求：'+text,4000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const r=runBatch(list);if(!r.ok&&!r.fail.length)throw new Error('AI 判斷這件事目前做不到');toast(`AI 完成 ${r.ok} 個動作`+(r.fail.length?`，${r.fail.length} 個沒成功（${r.fail[0]}）`:'')+'。不滿意按復原');}
(function(){const go=()=>{const t=$('#aiCmd').value.trim();if(!t)return toast('先打你想怎麼剪');if(!P.media.length)return toast('請先放素材進來');aiRun($('#aiCmdGo'),async()=>{await aiCommand(t);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});})();
/* 匯出也可以用打字叫：raby.export({format:'mp4'|'gif'|'webm'|'prores'|'prores4444', fps, quality:'一般|高|很高|最高', width（動圖寬）, name}) */
async function exportCmd(o){o=o||{};const ef=$('#eFmt'),f=String(o.format||'mp4').toLowerCase(),opts=[...ef.options];
  const pick=isPR(f)?opts.find(x=>x.value===f):f==='gif'?opts.find(x=>x.value==='gif'):f==='webm'?opts.find(x=>/webm/.test(x.value)):(opts.find(x=>x.value==='fast')||opts.find(x=>/avc1/.test(x.value)));
  if(!pick)return toast('這個瀏覽器不能匯出 '+f);ef.value=pick.value;expUI();
  if(o.fps){if(f==='gif')$('#eGifFps').value=String([8,12,15].reduce((a,b)=>Math.abs(b-o.fps)<Math.abs(a-o.fps)?b:a));else $('#eFps').value=String([...$('#eFps').options].map(q=>+q.value).reduce((a,b)=>Math.abs(b-o.fps)<Math.abs(a-o.fps)?b:a));}
  if(o.width)$('#eGifW').value=String([320,480,640,800].reduce((a,b)=>Math.abs(b-o.width)<Math.abs(a-o.width)?b:a));
  const q={'一般':0,'高':1,'很高':2,'最高':3,low:0,high:1,veryhigh:2,max:3}[o.quality];if(q!=null)$('#eBit').selectedIndex=q;if(o.name)$('#eName').value=String(o.name).slice(0,60);
  return startExport();}
window.raby={export:exportCmd,run:(id,args)=>{try{const r=runCmd(id,args);P.noWelcome=true;if(r&&typeof r.then==='function')return r.then(v=>{if(v&&v.nocommit)return v.result;commit();return v;},e=>{toast(e.message);});if(r&&r.nocommit)return r.result;commit();return r;}catch(e){toast(e.message);}},batch:runBatch,commands:CMDS,summary:projSummary};
window.RABY_IMPORT=f=>{P.noWelcome=true;showWelcome();return importMedia([f]);};

/* ---------- 介面 ---------- */
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
(function initUI(){
  const ss=$('#sSize');SIZES.forEach(([n],i)=>ss.append(new Option(n,String(i))));ss.value='0';ss.onchange=()=>{const s=SIZES[+ss.value];if(s){P.sizeTouched=true;const f=window.prReflow&&P.clips.length&&(s[1]!==P.w||s[2]!==P.h)?prReflow(P.clips,s[1],s[2]):null;if(f){setSize(s[1],s[2],true);f();P._lbl='改畫面大小';commit();buildProps();}else setSize(s[1],s[2]);}};
  const ef=$('#eFmt');if(window.rabyFast&&typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined')ef.append(new Option('MP4（快速，H.264，建議）','fast'));MIMES.forEach(([m,n])=>{if(window.MediaRecorder&&MediaRecorder.isTypeSupported(m))ef.append(new Option(n,m));});if(window.rabyGif)ef.append(new Option('GIF 動圖（沒有聲音）','gif'));if(window.rabyProres&&window.rabyAlpha){ef.append(new Option('ProRes 422 HQ（後製、交片用）','prores'));ef.append(new Option('ProRes 4444（透明背景）','prores4444'));}ef.onchange=expUI;expUI();
  $('#bImport').onclick=()=>$('#fMedia').click();$('#fMedia').onchange=e=>{importMedia([...e.target.files]);e.target.value='';};
  $('#bLoad').onclick=()=>$('#fPrj').click();$('#fPrj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{deserialize(await f.text());}catch(err){toast('開啟失敗：'+err.message);}};
  $('#bSave').onclick=()=>{download(new Blob([serialize()],{type:'application/json'}),'raby-pr-'+stamp()+'.json');toast('專案已下載（不含素材檔，請把素材留在原資料夾）');};
  /* v541 檔名：還沒自己改過就用序列名稱，沒有取名就用第一支影片的檔名 */
  window.prAutoName=()=>{const i=$('#eName');if(!i||!(i.value==='raby-pr'||!i.value.trim()||i.value===i._auto))return;const q=P.seqName&&!/^序列 \d+$/.test(P.seqName)?P.seqName:'',m=P.media.find(m=>m.kind==='video'),n=q||(m?(m.label||m.name).replace(/\.[^.]+$/,''):'')||'raby-pr';i.value=n;i._auto=n;};
  $('#bExport').onclick=()=>{prAutoName();if(!$('#eFmt').options.length)return toast('這個瀏覽器不支援影片匯出，請改用 Chrome 或 Edge');$('#eFps').value=prFps.name();expUI();$('#dExp').showModal();};$('#eOk').onclick=startExport;
  $('#expCancel').onclick=()=>{if(exporting){exporting.cancel=true;pause();finishExport();}};
  $('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bHelp').onclick=()=>window.rabyShowKeys&&rabyShowKeys();
  $('#bSrtIn').onclick=()=>$('#fSrt').click();$('#fSrt').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)importSRT(await readSubs(f));};$('#bSrtOut').onclick=exportSRT;
  $('#bPlay').onclick=()=>P.playing?pause():play();$('#bStart').onclick=()=>{pause();seek(0);$('#tlScroll').scrollLeft=0;};$('#bEnd').onclick=()=>{pause();seek(total());};
  $('#bSplit').onclick=split;$('#bDel').onclick=()=>del(false);$('#bRipple').onclick=()=>del(true);$('#bDup').onclick=dup;
  $('#bText').onclick=()=>newText();
  $('#bShot').onclick=()=>{drawFull();cv.toBlob(b=>b&&download(b,'raby-pr-截圖-'+stamp()+'.png'),'image/png');};
  $('#zoom').oninput=()=>setPps(+$('#zoom').value);$('#bFitTL').onclick=()=>{const T=total()||10;setPps(($('#tlScroll').clientWidth-40)/T,0);$('#tlScroll').scrollLeft=0;};
  ruler.onpointerdown=scrub;$('#tlScroll').onscroll=drawRuler;
  $('#tlScroll').addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey||e.altKey){e.preventDefault();setPps(P.pps*Math.exp(-e.deltaY*.002));}},{passive:false});
})();
/* 特效庫 */
let _sc=null;function fxScene(){if(_sc)return _sc;const c=document.createElement('canvas');c.width=176;c.height=99;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,99);g.addColorStop(0,'#5aa9ff');g.addColorStop(.58,'#ffd9a0');g.addColorStop(.6,'#2fbf5b');g.addColorStop(1,'#1d9a3a');x.fillStyle=g;x.fillRect(0,0,176,99);x.fillStyle='#ffe066';x.beginPath();x.arc(135,26,12,0,7);x.fill();x.fillStyle='#e8503a';x.fillRect(26,48,36,30);x.fillStyle='#3a4fe8';x.beginPath();x.arc(98,62,15,0,7);x.fill();x.fillStyle='#fff';x.font='bold 16px sans-serif';x.fillText('Aa',8,26);return _sc=c;}
function fxPreview(x,id,a,t,W,H){x.fillStyle='#333';x.fillRect(0,0,W,H);const fake={fit:'cover',scale:1,x:0,y:0,rot:0,flipH:false,f:{br:100,ct:100,sa:100},op:1,kb:'none',fadeIn:0,fadeOut:0,start:0,dur:999,fx:[{t:id,a}]};renderClip(x,W,H,fake,fxScene(),176,99,t,null);}
let fxDlg=null,fxRaf=0;
function openFxDlg(){const c=sel(),can=c&&isVisClip(c);
  if(!fxDlg){fxDlg=document.createElement('dialog');fxDlg.id='dFx';fxDlg.style.cssText='max-width:820px;width:94vw';document.body.append(fxDlg);fxDlg.addEventListener('close',()=>cancelAnimationFrame(fxRaf));}
  fxDlg.textContent='';fxDlg.append(el('h3','','特效庫'));fxDlg.append(el('p','hint',can?'點一個特效加到你選的這一段（再點一次就移除）。可以疊加好幾個，強度在右邊屬性面板調。':'你還沒選片段，所以會套用到全部影片和照片。（綠幕去背要拍在綠色背景前才有用）'));
  const lb=el('label','');lb.style.cssText='display:flex;gap:6px;align-items:center;margin:6px 0';const ck=el('input');ck.type='checkbox';ck.checked=!can;lb.append(ck,document.createTextNode('套用到全部影片和照片片段'));fxDlg.append(lb);
  const wrap=el('div','');wrap.style.cssText='max-height:54vh;overflow:auto';const cvs=[];let last='';
  for(const id of EFN){const E=EFX[id];if(E.g!==last){last=E.g;wrap.append(el('h4','',E.g));var grid=el('div','trg');wrap.append(grid);}
    const card=el('button','trc');const cv=el('canvas');cv.width=132;cv.height=74;card.append(cv,el('span','',E.n));if(c&&c.fx&&c.fx.some(f=>f.t===id))card.classList.add('on');
    card.onclick=()=>{try{const has=c&&c.fx&&c.fx.some(f=>f.t===id);if(ck.checked)runCmd('effects.applyAll',{effect:id,amount:E.d});else{if(!can)throw new Error('先點選一個影片或照片片段');runCmd('clip.effect',{clip:c.id,effect:id,amount:E.d,remove:has});}commit();card.classList.toggle('on',ck.checked||!has);toast((has&&!ck.checked?'已移除：':'已加上：')+E.n);}catch(e){toast(e.message);}};
    grid.append(card);cvs.push([cv.getContext('2d'),id,E.d]);}
  fxDlg.append(wrap);const ft=el('div','foot');const clr=el('button','','清掉這段的全部特效');clr.onclick=()=>{try{if(!can)throw new Error('先點選一個片段');runCmd('clip.effectsClear',{clip:c.id});commit();fxDlg.close();toast('已清掉特效');}catch(e){toast(e.message);}};const cl=el('button','pri','完成');cl.onclick=()=>fxDlg.close();ft.append(clr,cl);fxDlg.append(ft);fxDlg.showModal();
  const t0=performance.now();const loop=()=>{const t=(performance.now()-t0)/1000;cvs.forEach(([x,id,d])=>fxPreview(x,id,d,t,132,74));fxRaf=requestAnimationFrame(loop);};loop();}
(function(){const b=$('#bFx');if(b)b.onclick=openFxDlg;})();
/* 轉場庫：每種轉場都有會動的小預覽，點一下就套用 */
function trPreview(x,type,k,W,H){const T=TRX[type];x.fillStyle='#222';x.fillRect(0,0,W,H);const sa=T.a?T.a(k,W,H):null,sb=T.b?T.b(k,W,H):null;
  const paint=(sp,col,txt)=>{if(!sp)return;x.save();applySpec(x,sp,W,H);x.globalAlpha=sp.al==null?1:sp.al;{const q=[];if(sp.blur)q.push('blur('+(sp.blur/8).toFixed(1)+'px)');if(sp.fl)q.push(sp.fl);if(sp.pix)q.push('blur('+(sp.pix*3).toFixed(1)+'px)');if(q.length)x.filter=q.join(' ');}const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,col[0]);g.addColorStop(1,col[1]);x.fillStyle=g;x.fillRect(-W,-H,W*3,H*3);x.filter='none';x.fillStyle='#fff';x.font='bold '+Math.round(H*.55)+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(txt,W/2,H/2+2);x.restore();};
  const A=['#ff9f43','#ee5a24'],B=['#54a0ff','#2e86de'];if(T.order==='ba'){paint(sb,B,'B');paint(sa,A,'A');}else{paint(sa,A,'A');paint(sb,B,'B');}
  trOver(x,T,k,W,H);}
let trDlg=null,trRaf=0;
function openTransDlg(){const c=sel(),can=c&&adjPrev(c);
  if(!trDlg){trDlg=document.createElement('dialog');trDlg.id='dTrans';trDlg.style.cssText='max-width:760px;width:94vw';document.body.append(trDlg);trDlg.addEventListener('close',()=>cancelAnimationFrame(trRaf));}
  trDlg.textContent='';const h=el('h3','','挑一個轉場');
  const hint=el('p','hint',can?'會套用到你選的這一段和它前一段之間。':'你還沒選片段，所以會套用到影片 1 所有接在一起的地方。');
  const rw=el('div','');rw.style.cssText='display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:8px 0';
  const dl=el('span','','長度');const rg=el('input');rg.type='range';rg.min=.2;rg.max=2;rg.step=.1;rg.value=(c&&c.tr&&c.tr.d)||.6;const rv=el('span','val',(+rg.value).toFixed(1)+' 秒');rg.oninput=()=>{rv.textContent=(+rg.value).toFixed(1)+' 秒';};
  const lb=el('label','');lb.style.cssText='display:flex;gap:6px;align-items:center';const ck=el('input');ck.type='checkbox';ck.checked=!can;lb.append(ck,document.createTextNode('套用到全部接縫'));
  rw.append(dl,rg,rv,lb);
  const grid=el('div','');grid.style.cssText='max-height:52vh;overflow:auto';const cvs=[];let lastG='',gg=null;
  const apply=ty=>{try{if(ck.checked)runCmd('clip.transitionAll',{type:ty,dur:+rg.value});else{if(!can)throw new Error('先點選一段接在別的影片後面的片段，或勾「套用到全部接縫」');runCmd('clip.transition',{clip:c.id,type:ty,dur:+rg.value});}commit();trDlg.close();toast(ty==='none'?'已取消轉場':'已加上轉場：'+TRX[ty].n+'（'+(+rg.value).toFixed(1)+' 秒）');}catch(e){toast(e.message);}};
  TRN.forEach(([id,name])=>{const card=el('button','trc');const cv=el('canvas');cv.width=132;cv.height=74;card.append(cv,el('span','',name));card.onclick=()=>apply(id);if(c&&c.tr&&c.tr.type===id)card.classList.add('on');const g=TRX[id].g||'基本';if(g!==lastG){lastG=g;grid.append(el('h4','',g));gg=el('div','trg');grid.append(gg);}gg.append(card);cvs.push([cv.getContext('2d'),id]);});
  const ft=el('div','foot');const no=el('button','','不要轉場');no.onclick=()=>apply('none');const cl=el('button','','關閉');cl.onclick=()=>trDlg.close();ft.append(no,cl);
  trDlg.append(h,hint,rw,grid,ft);trDlg.showModal();
  const t0=performance.now();const loop=()=>{const ph=((performance.now()-t0)/1000)%2.2,k=ease(clamp((ph-.35)/1.2,0,1));cvs.forEach(([x,id])=>trPreview(x,id,k,132,74));trRaf=requestAnimationFrame(loop);};loop();}
(function(){const b=$('#bTrans');if(b)b.onclick=openTransDlg;})();
function newText(){const ex=P.clips.filter(c=>c.track==='T1');let s=P.t,d=3;const nx=ex.filter(c=>c.start>s).reduce((a,c)=>Math.min(a,c.start),Infinity);if(overlaps({start:s,dur:.1},ex))s=trackEnd('T1');else if(nx-s<d)d=Math.max(.3,nx-s);
  const c=addText('',s,d);P.sel=c.id;commit();const ta=$('#pText');if(ta){ta.focus();ta.select();}}
addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});
addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();const fs=[...e.dataTransfer.files],SB=/\.(srt|vtt|ass|ssa|lrc)$/i,srt=fs.find(f=>SB.test(f.name));if(srt)readSubs(srt).then(t=>importSRT(t));const md=fs.filter(f=>!SB.test(f.name));if(md.length)importMedia(md);}});
addEventListener('keydown',e=>{
  const ae=document.activeElement,typing=/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox',k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&k==='s'){e.preventDefault();$('#bSave').click();return;}
  if(typing){if(e.key==='Escape')ae.blur();return;}
  if(document.querySelector('dialog[open]')||exporting)return;
  if(e.code==='Space'){e.preventDefault();P.playing?pause():play();return;}
  /* v576：先看播放頭旁邊 1 秒內最近的接縫（選取那條、點到的軌道、影片 1 優先），不用先點對片段；旁邊沒有接縫就用選取那段的頭或尾，後面沒接東西就淡入／淡出 */
  const defTrans=()=>{const inG=c=>P.openNest?c.nest===P.openNest:!c.nest,s0=sel(),pr=c=>c.track===(s0||{}).track?0:c.track===P.selTrack?1:c.track==='V1'?2:3,put=(c,where)=>{try{runCmd('clip.transition',{clip:c.id,type:'dissolve',dur:.6});P._lbl='加上溶解轉場';commit();toast('已在'+where+'加上「溶解」轉場');}catch(er){toast(er.message);}};
    const J=P.clips.filter(c=>inG(c)&&!trackLocked(c)&&adjPrev(c)),near=J.filter(c=>Math.abs(c.start-P.t)<=1).sort((a,b)=>pr(a)-pr(b)||Math.abs(a.start-P.t)-Math.abs(b.start-P.t))[0];if(near)return put(near,'播放頭旁邊的接縫');
    if(!s0)return toast('把播放頭移到兩段的接縫旁邊，再按一次');if(trackLocked(s0))return toast('這條軌道鎖住了');if(J.includes(s0))return put(s0,'這段開頭');const nx=J.find(c=>c.track===s0.track&&Math.abs(c.start-s0.start-s0.dur)<.06);if(nx)return put(nx,'這段結尾');
    const tail=Math.abs(P.t-s0.start-s0.dur)<Math.abs(P.t-s0.start),k=tail?'fadeOut':'fadeIn',v=Math.min(.6,s0.dur/2);s0[k]=v;P._lbl=tail?'淡出':'淡入';commit();buildProps();toast('這段旁邊沒有接東西，已加上'+(tail?'淡出':'淡入'));};
  if(mod){if(k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(k==='y'){e.preventDefault();redo();}
    else if(k==='k'){e.preventDefault();if(e.shiftKey)P.sel=null;split();}
    else if(k==='d'){e.preventDefault();defTrans();}
    else if(k==='c'){const c=sel();if(c){window.__clipBoard=cpClip(c);toast('已複製片段，按 Ctrl+V 貼在播放頭');}}
    else if(k==='v'){const b=window.__clipBoard;if(b){e.preventDefault();const n=cpClip(b);n.id=uid++;n.start=P.t;P.clips.push(n);place(n,null);P.sel=n.id;commit();}}
    return;}
  if(e.shiftKey&&k==='d'){e.preventDefault();defTrans();return;}
  if(e.shiftKey&&e.code==='Digit7'&&!mod&&!e.altKey){e.preventDefault();$('#bFx').click();return;}
  /* v639：F 跟 Premiere 一樣是「對應畫面」；特效庫用 Shift+7 */if(k==='f'&&!e.shiftKey&&!mod&&!e.altKey){e.preventDefault();try{if(!window.prExtract)throw new Error('');window.prExtract.matchFrame();}catch(er){toast((er.message?er.message+'。':'')+'特效庫在 Shift+7');}return;}
  if(k==='s'&&!e.shiftKey){$('#bMagnet').click();return;}
  if(k==='q'||k==='w'){const c=sel();if(!c)return toast('先點選一個片段');runCmd('clip.trim',{clip:c.id,side:k==='q'?'start':'end',at:P.t});commit();return;}
  if(k==='l'){if(window.__kDown){pause();seek(P.t+1/P.fps);return;}if(P.playing&&!window.__rev){P.rate=Math.min(8,(P.rate||1)*2);}else{pause();play();P.rate=1;}shuttleTip();return;}
  if(k==='k'){window.__kDown=1;pause();return;}
  if(k==='j'){if(window.__kDown){pause();seek(Math.max(0,P.t-1/P.fps));return;}if(window.__rev){P.revK=Math.min(8,(P.revK||1)*2);shuttleTip();return;}pause();P.revK=1;window.__rev=setInterval(()=>{if(P.t<=0){pause();return;}seek(Math.max(0,P.t-(P.revK||1)/30));},33);$('#bPlay').textContent='暫停';shuttleTip();return;}
  if(k==='t'){e.preventDefault();if(curWs==='caption'||!window.prTitle)newText();else prSetTool('type');return;}
  if(e.key==='Backspace'&&e.altKey){e.preventDefault();del(true);return;}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();del(e.shiftKey);return;}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pause();seek(P.t+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?5:1)/P.fps);return;}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();pause();const pts=[...new Set(P.clips.flatMap(c=>[c.start,c.start+c.dur]).map(v=>Math.round(v*1000)/1000))].sort((a,b)=>a-b);const t=P.t;const nx=e.key==='ArrowDown'?pts.find(v=>v>t+.01):[...pts].reverse().find(v=>v<t-.01);if(nx!=null)seek(nx);return;}
  if(e.key==='Home'){pause();seek(0);$('#tlScroll').scrollLeft=0;return;}
  if(e.key==='End'){pause();seek(total());return;}
  if(k==='='||k==='+'){setPps(P.pps*1.25);return;}
  if(k==='-'){setPps(P.pps/1.25);return;}
  if(e.key==='Escape'){P.sel=null;markSel();buildProps();}
});
addEventListener('beforeunload',e=>{if(P.clips.length){e.preventDefault();e.returnValue='';}});
new ResizeObserver(()=>{buildTL();}).observe($('#tlScroll'));
commit();buildBin();requestAnimationFrame(loop);
window.RABY_BTNKEYS=[['#bImport','Ctrl+I','ctrl+i'],['#bAuto','Ctrl+Alt+A','ctrl+alt+a'],['#bLoad','Ctrl+O','ctrl+o'],['#bMagnet','S'],['#bSave','Ctrl+S'],['#bExport','Ctrl+M','ctrl+m'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bHelp','?'],['#aiCmdGo','/'],['#bStart','Home'],['#bPlay','Space'],['#bEnd','End'],['#bSplit','Ctrl+K'],['#bDel','Delete'],['#bRipple','Shift+Del'],['#bDup','Ctrl+C／V'],['#bFx','F'],['#bText','T'],['#bShot','Ctrl+Shift+E','ctrl+shift+e'],['#bFitTL','\\','\\']];
window.RABY_KEYS=[['空白鍵／J K L','播放暫停／倒退／暫停／播放（跟 Premiere 一樣）'],['Ctrl+K／Ctrl+Shift+K','在播放頭切一刀／所有軌道都切'],['Q／W','剪掉播放頭前面／後面並補位'],['S','自動靠攏開關（Premiere 的 S 是「吸附」）'],['Shift+D／Ctrl+D','貼上預設轉場（溶解）'],['Shift+7','特效庫'],['T','文字工具：點畫面哪裡，標題就放哪裡（字幕工作區是加一句字幕）'],['Delete／Shift+Delete／Alt+Backspace','刪除片段／刪除並補位'],['Ctrl+C／Ctrl+V','複製片段／貼在播放頭'],['← →／Shift+← →','前後一格／前後五格'],['↑ ↓','跳到上一個／下一個剪接點'],['Home／End','開頭／結尾'],['＝ －','時間軸放大縮小'],['\\','看全部（時間軸縮到剛好）'],['Ctrl+I／Ctrl+O','匯入素材／開啟專案'],['Ctrl+M／Ctrl+Shift+E','匯出影片／匯出目前這一格（存成圖片）'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['Ctrl+S／Ctrl+Shift+S','儲存專案'],['/','跳到「叫 AI 剪」輸入框（我們獨有）'],['Ctrl+Alt+A','一鍵成片（我們獨有；Shift+A 讓給 Premiere 的工具）'],['F','對應畫面：打開這段的原始素材（跟 Premiere 一樣）'],['Ctrl+Shift+M／Shift+M','上一個／下一個標記'],['拖曳片段邊緣','修剪長度'],['預覽畫面上拖曳','移動畫面或字幕'],['預覽畫面上滾輪','縮放畫面'],['V B N Y U','選取、波紋修剪、滾動修剪、內滑、外滑（跟 Premiere 一樣）'],['C／A／R','剃刀、往後選整軌、變速（跟 Premiere 一樣）'],['I／O','標記入點／出點'],['Alt＋拖曳片段','複製一份（原本的留在原地）'],['Ctrl 或 Alt＋滾輪（時間軸）','時間軸放大縮小']];
window.__pr={autoCut,aiCaptions,P,elMap,commit,importMedia,split,del,play,pause,seek,total,parseSRT,importSRT,addText,serialize};

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
rabyBig.hook($('#fMedia'),[{description:'影片、聲音、圖片',accept:{'video/*':['.mp4','.mov','.m4v','.webm','.mkv'],'audio/*':['.mp3','.wav','.m4a','.aac','.ogg','.flac'],'image/*':['.jpg','.jpeg','.png','.webp','.gif','.heic','.heif','.hif','.avif']}}]);
const auto=rabyAuto('pr',{handles:true,save:()=>(!P.media.length&&!P.clips.length)?null:{data:serialize(),files:P.media.filter(m=>m.file&&!m.missing).map(m=>m.file)},
  load:async s=>{deserialize(s.data);P.noWelcome=true;if(s.files.length)await importMedia(s.files);showWelcome();}});
{const _c=commit;commit=function(){_c();auto.touch();};}
window.__pr.auto=auto;

/* ---------- 工作區（v26）：剪接／調色／聲音／字幕／直式，換的是版面，不改專案 ---------- */
function sectionize(B){const kids=[...B.childNodes];B.textContent='';let sec=null;const pri=SEC_ORDER[curWs]||[];
  for(let ki=0;ki<kids.length;ki++){const k=kids[ki];if(k.tagName==='H4'&&ki===0&&kids[1]&&kids[1].tagName==='H4'){k.classList.add('ptl');k.style.order='-99';B.append(k);continue;}
    if(k.tagName==='H4'){const name=k.textContent;sec=el('div','psec');sec.dataset.sec=name;const i=pri.findIndex(p=>name.startsWith(p));if(i>=0)sec.style.order=String(i-10);
      if(secClosed.has(name))sec.classList.add('shut');k.title='點一下收起來／打開';k.onclick=()=>{const sh=sec.classList.toggle('shut');if(sh)secClosed.add(name);else secClosed.delete(name);};sec.append(k);B.append(sec);continue;}
    (sec||B).append(k);}}
function trackFader(t,cls,vertical){const i=el('input',cls);i.type='range';i.min=0;i.max=200;i.step=1;i.value=Math.round((t.vol==null?1:t.vol)*100);
  if(vertical)i.classList.add('vert');const tip=()=>{i.title=t.name+' 音量 '+i.value+'%（'+pctDb(i.value/100)+'）｜點兩下回到 100%';};tip();
  i.oninput=()=>{t.vol=i.value/100;tip();syncFaders(t,i);};i.onchange=()=>commit();i.ondblclick=()=>{t.vol=1;i.value=100;commit();};
  i.onpointerdown=e=>e.stopPropagation();i.onclick=e=>e.stopPropagation();return i;}
function syncFaders(t,src){document.querySelectorAll('input[data-tk="'+t.id+'"]').forEach(x=>{if(x!==src)x.value=Math.round(t.vol*100);});document.querySelectorAll('[data-tkv="'+t.id+'"]').forEach(x=>{x.textContent=Math.round(t.vol*100)+'%';});}
function trackProps(B,t){B.append(el('h4','','軌道：'+t.name));
  const nm=el('input');nm.value=t.name;nm.style.cssText='flex:1;user-select:text';nm.onchange=()=>{t.name=nm.value.trim().slice(0,20)||t.name;commit();};B.append(uiRow('名稱',nm));
  const n=P.clips.filter(c=>c.track===t.id).length;B.append(uiRow('片段',el('span','',n+' 個')));
  if(t.kind!=='t'){const f=trackFader(t,'');f.dataset.tk=t.id;f.style.flex='1';const v=el('span','val',Math.round((t.vol==null?1:t.vol)*100)+'%');v.dataset.tkv=t.id;v.style.width='44px';
    B.append(el('h4','',t.kind==='a'?'聲音':'聲音（這條軌道上影片的原音）'));B.append(uiRow('音量',f,v));
    B.append(el('p','hint','整條軌道一起變大聲或變小聲，片段自己的音量不會被改掉。最大 200%，點兩下推桿回到 100%。'));}
  B.append(el('h4','','開關'));const ck=(k,txt)=>uiCheck(()=>!!t[k],v=>{t[k]=v;},txt);
  B.append(uiRow('',ck('lock','鎖住（不能移動、修改、刪除）')));if(t.kind==='v')B.append(uiRow('',ck('hide','隱藏畫面')));
  if(t.kind==='a'){B.append(uiRow('',ck('mute','靜音')));B.append(uiRow('',ck('solo','只聽這條')));}}
/* 混音台 */
function buildMixer(){const box=$('#mixer');if(!box)return;box.textContent='';meters=[];
  const strips=TRACKS.filter(t=>t.kind==='a'||(t.kind==='v'&&P.clips.some(c=>c.track===t.id&&(mediaOf(c)||{}).kind==='video')));
  const strip=(t,label)=>{const d=el('div','mx'+(t&&!trackAudible({track:t.id})?' quiet':''));const top=el('div','mxn',label);top.title=label;d.append(top);
    const body=el('div','mxb');const mt=el('canvas','mxm');mt.width=8;mt.height=120;body.append(mt);
    if(t){const f=trackFader(t,'',true);f.dataset.tk=t.id;body.prepend(f);}d.append(body);
    if(t){const v=el('div','mxv',Math.round((t.vol==null?1:t.vol)*100)+'%');v.dataset.tkv=t.id;d.append(v);
      const bs=el('div','mxs');if(t.kind==='a'){const tg=(k,txt,tip)=>{const b=el('button','tg'+(t[k]?' on':''),txt);b.title=tip;b.onclick=()=>{t[k]=!t[k];commit();};return b;};bs.append(tg('mute','靜','靜音'),tg('solo','獨','只聽這條'));}
      else bs.append(el('span','hint','影片原音'));d.append(bs);}
    else{d.append(el('div','mxv','　'),el('div','mxs'));}
    meters.push({cv:mt,an:t?()=>BUS.get(t.id):()=>masterAn,lv:0});return d;};
  strips.forEach(t=>box.append(strip(t,t.name)));box.append(strip(null,'總輸出'));
  const tip=el('p','hint','推桿是整條軌道的音量（不會改掉每個片段自己的音量）。播放時旁邊的音量表會跳；跳到紅色代表太大聲，匯出可能會破音。');box.append(tip);}
function drawMeters(){for(const m of meters){const an=m.an();let pk=0;if(an&&P.playing){an.getFloatTimeDomainData(mBuf);for(let i=0;i<mBuf.length;i++){const a=Math.abs(mBuf[i]);if(a>pk)pk=a;}}
    const db=pk>0?20*Math.log10(pk):-72,lv=clamp((db+60)/60,0,1);m.lv=Math.max(lv,m.lv-.03);const x=m.cv.getContext('2d'),H=m.cv.height,h=Math.round(m.lv*H);
    x.fillStyle='#111';x.fillRect(0,0,8,H);const g=x.createLinearGradient(0,H,0,0);g.addColorStop(0,'#3fbf6f');g.addColorStop(.75,'#e6d14a');g.addColorStop(.94,'#ff4d4d');x.fillStyle=g;x.fillRect(0,H-h,8,h);}}
/* 字幕清單 */
function buildSubs(){const box=$('#subList');if(!box)return;const fo=document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.sub');const fid=fo?+fo.dataset.id:null,fs=fid!=null?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
  box.textContent='';subNow=undefined;const ts=P.clips.filter(isCap).sort((a,b)=>a.start-b.start);$('#subCount').textContent=ts.length+' 句';
  if(!ts.length)box.append(el('p','hint','還沒有字幕。按上面「＋加一句」，或用「AI 字幕」、「貼文稿」、「匯入」字幕檔。'));
  for(const c of ts){const r=el('div','sub'+(c.id===P.sel?' on':''));r.dataset.id=c.id;const tm=el('button','subt',tcStr(c.start));tm.title='跳到這一句';
    tm.onclick=()=>{P.selTrack=null;P.sel=c.id;seek(c.start);markSel();buildProps();buildSubs();};
    const ta=el('textarea','subx');ta.value=c.text;ta.rows=Math.min(3,Math.max(1,c.text.split('\n').length));ta.placeholder='（空白）';
    ta.onfocus=()=>{if(P.sel!==c.id){P.sel=c.id;markSel();buildProps();}document.querySelectorAll('.sub.on').forEach(x=>x.classList.remove('on'));r.classList.add('on');};
    ta.oninput=()=>{c.text=ta.value;const d=document.querySelector(`.clip[data-id="${c.id}"]`);if(d&&d.firstChild)d.firstChild.nodeValue=c.text.replace(/\n/g,' ');draw.ok=false;};ta.onchange=()=>commit();
    ta.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const nid=r.nextElementSibling&&r.nextElementSibling.dataset.id;ta.blur();if(nid){const nx=document.querySelector(`.sub[data-id="${nid}"] textarea`);if(nx)nx.focus();}}};
    const x=el('button','subd','✕');x.title='刪掉這一句';x.onclick=()=>{P.clips=P.clips.filter(k=>k!==c);if(P.sel===c.id)P.sel=null;commit();};
    r.append(tm,ta,x);box.append(r);}
  if(fid!=null){const t=box.querySelector(`.sub[data-id="${fid}"] textarea`);if(t){t.focus();try{t.setSelectionRange(fs[0],fs[1]);}catch(e){}}}}
function sideTick(){if(curWs==='audio'&&meters.length)drawMeters();
  if(curWs==='caption'){const c=P.clips.find(k=>isCap(k)&&P.t>=k.start&&P.t<k.start+k.dur),id=c?c.id:null;if(id!==subNow){subNow=id;document.querySelectorAll('.sub.now').forEach(x=>x.classList.remove('now'));if(id!=null){const r=document.querySelector(`.sub[data-id="${id}"]`);if(r){r.classList.add('now');if(P.playing)r.scrollIntoView({block:'nearest'});}}}}}
function buildSide(){if(curWs==='audio')buildMixer();else meters=[];if(curWs==='caption')buildSubs();}
function setWs(w,quiet){if(!WS.some(x=>x[0]===w))throw new Error('沒有這個工作區：'+w+'（可用 edit、color、audio、caption、vertical）');curWs=w;document.body.dataset.ws=w;try{localStorage.setItem('raby_pr_ws',w);}catch(e){}
  document.querySelectorAll('#wsTabs button').forEach(b=>b.classList.toggle('on',b.dataset.ws===w));buildSide();buildProps();requestAnimationFrame(()=>{fitCv();buildTL();});
  if(!quiet&&w==='vertical'&&P.w>P.h)toast('目前畫面是橫的。要做直式影片，到「序列 → 畫面大小」選 9:16');}
function setBinView(v){binView=v==='list'?'list':'grid';try{localStorage.setItem('raby_pr_binview',binView);}catch(e){}buildBin();}
(function(){const tabs=$('#wsTabs');WS.forEach(([id,n,tip])=>{const b=el('button','',n);b.dataset.ws=id;b.title=tip;b.onclick=()=>setWs(id);tabs.append(b);});
  $('#bBinView').onclick=()=>setBinView(binView==='grid'?'list':'grid');
  $('#subAdd').onclick=()=>newText();$('#subAI').onclick=()=>$('#bCap').click();$('#subIn').onclick=()=>$('#bSrtIn').click();$('#subOut').onclick=async()=>{const k=await rabyChoose('字幕存成哪一種？',[['srt','SRT（最通用）','YouTube、臉書、其他剪輯軟體都能用'],['vtt','VTT（網頁影片）',''],['txt','純文字（沒有時間）','校對、給客戶看']],{def:0});if(k)try{exportSubs(k);}catch(e){toast(e.message);}};
  setWs(curWs,true);buildBin();})();
reg('workspace.set','切換工作區（只換版面，不改專案）','name（edit＝剪接、color＝調色、audio＝聲音、caption＝字幕、vertical＝直式）',a=>{setWs(String(a.name||a.ws||'edit'),true);});
reg('bin.view','素材庫顯示方式','mode（grid＝大縮圖、list＝清單）',a=>{setBinView(String(a.mode||'grid'));});
/* ---------- v45：巢狀（把幾個片段包成一個，整組一起移動、縮放、加遮罩和特效；點兩下打開來改裡面） ---------- */
(function(){
  const N=document.createElement('canvas');
  const members=n=>P.clips.filter(c=>c.nest===n.id);
  nestDraw=(n,sp)=>{const ms=members(n);if(!ms.length)return;const cw=Math.max(2,Math.round(P.w*RK)),ch=Math.max(2,Math.round(P.h*RK));if(N.width!==cw||N.height!==ch){N.width=cw;N.height=ch;}
    const x=N.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,cw,ch);x.setTransform(RK,0,0,RK,0,0);
    const s0=Math.min(...ms.map(m=>m.start)),t=P.t-(n.start-(n._s!=null&&Math.abs(n.dur-(n._d||n.dur))<1e-6?s0+(n.trimL||0):n.start));/* 拖曳中還沒存檔時，裡面跟著位移 */
    /* v476：暫時把主畫布換成離屏畫布，走跟主畫面一樣的 drawPair／drawVisual，所以裡面的轉場、調整圖層、圖卡、圖形都會畫 */
    const cv0=cv,ctx0=ctx,t0=P.t;cv=N;ctx=x;P.t=t;try{const gl=ghostPairs().filter(g=>g[1].nest===n.id),gA=new Set(gl.map(g=>g[0].id));
      for(const tr of vTracksUp().filter(q=>!q.hide).map(q=>q.id))for(const m of ms){if(m.track!==tr||m.kind==='text'||t<m.start||t>=m.start+m.dur)continue;const g=gl.find(q=>q[1]===m)||gl.find(q=>q[0]===m);if(g)drawPair(g[0],g[1]);else if(!gA.has(m.id))drawVisual(m);}
      for(const m of textUp(ms.filter(k=>k.kind==='text')))if(t>=m.start&&t<m.start+m.dur)drawText(m,x,t);
    }finally{cv=cv0;ctx=ctx0;P.t=t0;}
    renderClip(ctx,P.w,P.h,n,N,cw,ch,P.t,sp);};
  function fix(){let dead=false;{const ids=new Set(P.clips.filter(c=>c.kind==='nest').map(c=>c.id)),n0=P.clips.length;P.clips=P.clips.filter(c=>!c.nest||ids.has(c.nest));if(P.clips.length!==n0&&P.sel&&!P.clips.some(c=>c.id===P.sel))P.sel=null;}for(const n of P.clips.filter(c=>c.kind==='nest')){const ms=members(n);if(!ms.length){n._dead=dead=true;continue;}let s0=Math.min(...ms.map(m=>m.start));
      let tl=n.trimL||0,tr=n.trimR||0;const e00=Math.max(...ms.map(m=>m.start+m.dur));
      if(n._s!=null&&n._d!=null&&P.openNest!==n.id){const ds=n.start-n._s,de=(n.start+n.dur)-(n._s+n._d);
        if(Math.abs(ds)>1e-6&&Math.abs(de)<1e-6)tl+=ds;/* 拉左邊 */else if(Math.abs(ds)<1e-6&&Math.abs(de)>1e-6)tr-=de;/* 拉右邊 */
        else if(Math.abs(ds)>1e-6){const d=n.start-(s0+tl);if(Math.abs(d)>1e-6)ms.forEach(m=>m.start+=d);/* 剪掉的頭可以跑到 0 秒以前，不能夾在 0，不然裡面會錯開 */s0=Math.min(...ms.map(m=>m.start));}}
      const e0=Math.max(...ms.map(m=>m.start+m.dur)),span=e0-s0;tl=Math.max(0,Math.min(tl,span-.05));tr=Math.max(0,Math.min(tr,span-tl-.05));n.trimL=tl;n.trimR=tr;
      n.start=s0+tl;n.dur=Math.max(.05,span-tl-tr);n._s=n.start;n._d=n.dur;}
    if(dead){P.clips=P.clips.filter(c=>!c._dead);if(P.openNest&&!P.clips.some(c=>c.id===P.openNest))P.openNest=null;}}
  window.nestFix=fix;
  {const _c=commit;commit=function(){fix();_c();};}
  const vis=c=>c.kind!=='nest'&&!c.nest&&(c.kind==='text'||(mediaOf(c)||{}).kind!=='audio');
  reg('clip.nest','把幾個片段包成一個「巢狀片段」：整組一起移動、縮放、加圓形遮罩、特效和轉場（像 Premiere 的巢狀序列）','clips（片段 id 陣列；不給＝跟選取片段時間重疊的所有影片／圖片片段）, name（名稱）',a=>{
    let ids=Array.isArray(a.clips)?a.clips.map(Number):null;if(!ids){const c=sel();if(!c)throw new Error('先選一個片段，或給 clips');ids=P.clips.filter(k=>vis(k)&&k.kind!=='text'&&k.start<c.start+c.dur-1e-3&&k.start+k.dur>c.start+1e-3).map(k=>k.id);if(vis(c)&&!ids.includes(c.id))ids.push(c.id);}
    const ms=P.clips.filter(k=>ids.includes(k.id)&&vis(k));if(!ms.length)throw new Error('沒有可以包進去的片段（聲音、已經在巢狀裡的不行）');if(ms.some(k=>trackLocked(k)))throw new Error('有片段在鎖住的軌道上');
    if(!ms.some(k=>k.kind!=='text'))throw new Error('巢狀裡至少要有一個影片或圖片片段');const order=TRACKS.map(t=>t.id),track=ms.filter(k=>k.kind!=='text').map(k=>k.track).sort((p,q)=>order.indexOf(p)-order.indexOf(q))[0],s0=Math.min(...ms.map(k=>k.start)),e0=Math.max(...ms.map(k=>k.start+k.dur));
    const n={id:uid++,kind:'nest',name:String(a.name||'巢狀 '+(P.clips.filter(c=>c.kind==='nest').length+1)).slice(0,30),mid:null,track,start:s0,dur:e0-s0,in:0,speed:1,vol:1,mute:false,op:1,scale:1,x:0,y:0,fit:'cover',fadeIn:0,fadeOut:0,inT:'fade',outT:'fade',kb:'none',rot:0,flipH:false,f:{br:100,ct:100,sa:100},_s:s0};
    ms.forEach(k=>k.nest=n.id);P.clips.push(n);P.sel=n.id;P.openNest=null;toast(`已把 ${ms.length} 個片段包成「${n.name}」。點兩下可以打開來改裡面`);});
  reg('nest.open','打開巢狀片段，改裡面的片段（改完按「完成」）','clip（巢狀片段 id，不給＝選取的）',a=>{const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c||c.kind!=='nest')throw new Error('選的不是巢狀片段');P.openNest=c.id;P.sel=null;});
  reg('nest.close','關起巢狀片段（回到整組）','無',()=>{const id=P.openNest;P.openNest=null;if(id&&P.clips.some(c=>c.id===id))P.sel=id;});
  reg('nest.unnest','拆開巢狀片段：裡面的片段回到時間軸（巢狀上的縮放、遮罩、特效會拿掉）','clip（不給＝選取的）',a=>{const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c||c.kind!=='nest')throw new Error('選的不是巢狀片段');{/* 剪掉頭尾的巢狀：拆開後照露出來的範圍剪 */const A=c.start,Z=c.start+c.dur,gone=new Set();for(const m of members(c)){delete m.nest;const x=Math.max(m.start,A),y=Math.min(m.start+m.dur,Z);if(y-x<.03){gone.add(m);continue;}if(x>m.start+1e-6){if(hasSrc(m))m.in=m.vr?srcAt(m,x):m.in+(x-m.start)*(m.speed||1);m.fadeIn=0;}if(y<m.start+m.dur-1e-6)m.fadeOut=0;m.start=x;m.dur=y-x;}P.clips=P.clips.filter(k=>k!==c&&!gone.has(k));}if(P.openNest===c.id)P.openNest=null;P.sel=null;});
  {const d=CMDS['clip.delete'].run;CMDS['clip.delete'].run=a=>{const c=cmdClip(a);if(c.kind==='nest'){P.clips=P.clips.filter(k=>k!==c&&k.nest!==c.id);if(P.sel===c.id)P.sel=null;if(P.openNest===c.id)P.openNest=null;return;}d(a);};}
  {const sp=CMDS['clip.split'].run;CMDS['clip.split'].run=a=>{const c=cmdClip(a);if(c.kind!=='nest')return sp(a);fix();const t=numv(a.at,0,7200,P.t);if(!(t>c.start+.03&&t<c.start+c.dur-.03))throw new Error('切點不在這個片段裡');
    /* 切巢狀：複製一份裡面的片段給後半段，兩邊各用 trim 只露出自己那一段 */
    const n=cpClip(c);n.id=uid++;const ms=members(c),s0=Math.min(...ms.map(m=>m.start)),e0=Math.max(...ms.map(m=>m.start+m.dur));
    ms.forEach(m=>{const k=cpClip(m);k.id=uid++;k.nest=n.id;P.clips.push(k);});
    c.trimR=(e0-s0)-(t-s0);c.dur=t-c.start;c._s=c.start;c._d=c.dur;c.fadeOut=0;
    n.trimL=t-s0;n.start=t;n.dur=(e0-(n.trimR||0))-t;n._s=n.start;n._d=n.dur;n.fadeIn=0;n.tr=undefined;P.clips.push(n);P.sel=n.id;};}
  window.nestOpen=id=>{try{runCmd('nest.open',{clip:id});commit();}catch(e){toast(e.message);}};
  /* 打開時上方顯示一條提示 */
  const bar=el('div','nestBar');bar.hidden=true;const lab=el('span'),done=el('button','pri','完成');done.onclick=()=>{runCmd('nest.close',{});commit();};bar.append(lab,done);const tl=$('#tlScroll'),tp=tl.parentNode;if(getComputedStyle(tp).position==='static')tp.style.position='relative';tp.append(bar);
  const _a=afterChange;afterChange=function(){_a.apply(this,arguments);const n=P.openNest&&P.clips.find(c=>c.id===P.openNest);bar.hidden=!n;if(n)lab.textContent=`正在改巢狀「${n.name}」裡面的片段（有斜線的是裡面的片段）`;};
  /* 選取的巢狀：屬性面板最上面加名稱和按鈕 */
  const _b=buildProps;buildProps=function(){_b.apply(this,arguments);const c=sel();if(!c||c.kind!=='nest')return;const B=$('#props'),h=B.querySelector('h4');if(h)h.textContent='巢狀片段';
    const box=el('div','nestProps'),nm=el('input');nm.value=c.name;nm.onchange=()=>{c.name=nm.value.slice(0,30)||c.name;commit();};
    const op=el('button','','打開來改裡面');op.onclick=()=>nestOpen(c.id);const un=el('button','','拆開');un.title='裡面的片段回到時間軸，巢狀上的設定會拿掉';un.onclick=()=>{runCmd('nest.unnest',{clip:c.id});commit();};
    box.append(uiRow('名稱',nm),uiRow('',op,un),el('p','hint',`裡面有 ${members(c).length} 個片段。縮放、位置、圓形遮罩、特效、轉場、音量、速度會套在整組上。拉兩端可以剪掉頭尾、播放頭停在中間按「分割」可以切成兩段。`));{const v=el('input');v.type='range';v.min=0;v.max=200;v.id='nestVol';v.value=Math.round((c.vol==null?1:c.vol)*100);v.title='點兩下回到 100%';const t=el('span','val',v.value+'%');v.oninput=()=>{c.vol=v.value/100;t.textContent=v.value+'%';sync();};v.onchange=()=>{P._lbl='巢狀音量';commit();};v.ondblclick=()=>{c.vol=1;P._lbl='巢狀音量';commit();buildProps();};const m=el('input');m.type='checkbox';m.id='nestMute';m.checked=!!c.mute;m.onchange=()=>{c.mute=m.checked;P._lbl='巢狀靜音';commit();};const q=el('label','chk');q.append(m,' 靜音');box.append(uiRow('整組音量',v,t),uiRow('',q));q.closest('.row').dataset.keep=box.lastChild.previousSibling.dataset.keep='1';}
    (h?h.after(box):B.prepend(box));B.querySelectorAll('.row').forEach(r=>{const l=r.querySelector('label');if(l&&!r.dataset.keep&&/^(速度|音量|靜音|長度|倒轉|聲音)/.test(l.textContent.trim()))r.style.display='none';});};
  /* 按鈕：屬性面板「包成巢狀」（選了一般片段時）＋ 右鍵 */
  function nestDialog(){const c=sel();const cand=P.clips.filter(vis).sort((p,q)=>TRACKS.findIndex(t=>t.id===p.track)-TRACKS.findIndex(t=>t.id===q.track)||p.start-q.start);if(!cand.length)return toast('時間軸上沒有可以包的影片或圖片片段');
    const d=document.createElement('dialog');d.className='nestDlg';d.innerHTML='<h3>包成巢狀片段</h3><p class="hint">勾選要包在一起的片段（預設是跟選取片段時間重疊的）。包好後整組一起移動、縮放、加遮罩；點兩下可以打開來改。</p>';
    const list=el('div','nestList');cand.forEach(k=>{const lb=el('label','chk'),cb=el('input');cb.type='checkbox';cb.value=k.id;cb.checked=!!c&&(k.kind!=='text'||k===c)&&k.start<c.start+c.dur-1e-3&&k.start+k.dur>c.start+1e-3;const m=mediaOf(k);lb.append(cb,` ${k.track}　${tcStr(k.start)}　${k.kind==='text'?'字：'+k.text.slice(0,16):m?m.name:''}`);list.append(lb);});
    const nm=el('input');nm.placeholder='名稱（可不填）';const row=el('div','drow'),ok=el('button','pri','包起來'),no=el('button','','取消');no.onclick=()=>{d.close();d.remove();};
    ok.onclick=()=>{const ids=[...list.querySelectorAll('input:checked')].map(i=>+i.value);if(!ids.length)return toast('至少勾一個');try{runCmd('clip.nest',{clips:ids,name:nm.value.trim()||undefined});commit();d.close();d.remove();}catch(e){toast(e.message);}};
    row.append(no,ok);d.append(list,nm,row);document.body.append(d);d.showModal();}
  window.nestDialog=nestDialog;
  const _b2=buildProps;buildProps=function(){_b2.apply(this,arguments);const c=sel();if(!c||c.kind==='nest'||!vis(c))return;const B=$('#props'),b=el('button','','包成巢狀（整組一起動）');b.id='bNest';b.style.cssText='width:100%;margin:6px 0';b.onclick=nestDialog;const h=B.querySelector('h4');h?h.after(b):B.prepend(b);};
  addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)||document.querySelector('dialog[open]'))return;if(e.key==='Escape'&&P.openNest){runCmd('nest.close',{});commit();}
    if((e.ctrlKey||e.metaKey)&&e.altKey&&rabyKey(e)==='n'){e.preventDefault();nestDialog();}});
  window.RABY_KEYS&&window.RABY_KEYS.push(['Ctrl+Alt+N','把片段包成巢狀'],['點兩下巢狀片段','打開來改裡面（Esc 或「完成」關起來）']);
  fix();
})();

/* ---------- v61 調色：色溫、色調、亮部、陰影（SVG 濾鏡，canvas 的 filter 用 url() 套）＋複製／貼上／套用到全部 ---------- */
var prGradeClip=null;
function prGradeUrl(f){const tp=+f.tp||0,tn=+f.tn||0,hi=+f.hi||0,sh=+f.sh||0;if(!tp&&!tn&&!hi&&!sh)return'';const key=[tp,tn,hi,sh].map(v=>Math.round(v)).join('_').replace(/-/g,'m'),id='prg_'+key;
  if(!document.getElementById(id)){let svg=document.getElementById('prGradeDefs');if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id='prGradeDefs';svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.cssText='position:absolute;width:0;height:0';document.body.append(svg);}
    const k=tp/100,m=tn/100,r=1+.14*k,b=1-.14*k,g=1-.1*m,rr=1+.04*m,bb=1+.04*m;
    const a=sh/100*.3,hh=hi/100*.3,T=[];for(let i=0;i<=16;i++){const x=i/16,S=x*(1-x)**3*9.48,H=x**3*(1-x)*9.48;T.push(Math.max(0,Math.min(1,x+a*S+hh*H)).toFixed(4));}
    const f2=document.createElementNS('http://www.w3.org/2000/svg','filter');f2.id=id;f2.setAttribute('color-interpolation-filters','sRGB');f2.setAttribute('x','0');f2.setAttribute('y','0');f2.setAttribute('width','1');f2.setAttribute('height','1');
    f2.innerHTML=`<feColorMatrix type="matrix" values="${(r*rr).toFixed(4)} 0 0 0 0 0 ${g.toFixed(4)} 0 0 0 0 0 ${(b*bb).toFixed(4)} 0 0 0 0 0 1 0"/>`+((a||hh)?`<feComponentTransfer><feFuncR type="table" tableValues="${T.join(' ')}"/><feFuncG type="table" tableValues="${T.join(' ')}"/><feFuncB type="table" tableValues="${T.join(' ')}"/></feComponentTransfer>`:'');svg.append(f2);}
  return`url(#${id})`;}
reg('clip.color','調整片段的顏色','clip（不給＝選取的）, br／ct／sa（亮度、對比、飽和度 0-300，100＝不變）, temp（色溫 -100 冷到 100 暖）, tint（色調 -100 綠到 100 洋紅）, highlights, shadows（-100～100）, toAll（true＝把這段的調色套到所有影片／圖片片段）',a=>{const c=a.clip!=null?P.clips.find(x=>x.id===+a.clip):P.clips.find(x=>x.id===P.sel);if(!c||!c.f)throw new Error('先選一段影片或圖片');
  const set=(k,v,lo,hi2)=>{if(v!=null&&isFinite(+v))c.f[k]=Math.max(lo,Math.min(hi2,+v));};set('br',a.br,0,300);set('ct',a.ct,0,300);set('sa',a.sa,0,300);set('tp',a.temp,-100,100);set('tn',a.tint,-100,100);set('hi',a.highlights,-100,100);set('sh',a.shadows,-100,100);
  if(a.toAll){let n=0;P.clips.forEach(q=>{if(q!==c&&q.f&&kindOf(q)==='v'){q.f=JSON.parse(JSON.stringify(c.f));n++;}});return n;}});

// v61 字幕清單：「＋加一句」直接在清單裡打字；最後一句按 Enter 接著加下一句（從上一句結尾開始）
(function(){
  function focusSub(id){setTimeout(()=>{const t=document.querySelector(`#subList .sub[data-id="${id}"] textarea`);if(t){t.focus();t.select();t.scrollIntoView({block:'nearest'});}},0);}
  const nt0=newText;
  newText=function(){nt0();if(curWs==='caption'&&P.sel!=null){if(document.activeElement)document.activeElement.blur();buildSubs();focusSub(P.sel);}};
  window.subNext=function(id){const c=P.clips.find(k=>k.id===id);if(!c)return;if(c.text!=null)commit();
    const ex=P.clips.filter(k=>k.track==='T1'),s=c.start+c.dur;const nx=ex.filter(k=>k.start>=s-1e-6&&k!==c).reduce((a,k)=>Math.min(a,k.start),Infinity);
    if(nx-s<.3){const n=ex.filter(k=>k.start>c.start).sort((a,b)=>a.start-b.start)[0];if(n){P.sel=n.id;buildSubs();focusSub(n.id);}return;}
    const d=Math.min(3,nx-s);const n=addText('',s,d);n._fresh=n.text;P.sel=n.id;P.t=s;commit();buildSubs();focusSub(n.id);};
  document.addEventListener('keydown',e=>{const ta=e.target;if(e.key!=='Enter'||e.shiftKey||!ta.classList||!ta.classList.contains('subx'))return;
    const r=ta.closest('.sub');if(!r||r.nextElementSibling)return;e.preventDefault();e.stopImmediatePropagation();
    const c=P.clips.find(k=>k.id===+r.dataset.id);if(c)c.text=ta.value;subNext(+r.dataset.id);},true);
  // 按 Enter 自動加出來、沒打字就離開的那句拿掉（不留「輸入字幕」）
  document.addEventListener('focusout',e=>{const ta=e.target;if(!ta.classList||!ta.classList.contains('subx'))return;const r=ta.closest('.sub');const c=r&&P.clips.find(k=>k.id===+r.dataset.id);
    if(c&&c._fresh!=null){if(ta.value===c._fresh||!ta.value.trim()){setTimeout(()=>{const a=document.activeElement;if(a&&a.closest&&a.closest(`.sub[data-id="${c.id}"]`))return;if(!P.clips.includes(c)||c.text!==c._fresh&&c.text.trim())return;P.clips=P.clips.filter(k=>k!==c);if(P.sel===c.id)P.sel=null;commit();},0);}else delete c._fresh;}},true);
})();

/* v63 旁白剪輯：音樂遇到人聲自動變小（c.duck={on,db}）、標記人聲（c.dlg）、選空隙一鍵補上、Q／W 剪掉後自動往前補 */
const DUCK_RATE=20,DUCK_CACHE=new Map();
function duckSources(c){const all=P.clips.filter(k=>k!==c&&k.kind!=='text'&&hasSrc(k)&&!k.mute&&!(k.duck&&k.duck.on)&&trackAudible(k)&&(mediaOf(k)||{}).peaks);const dl=all.filter(k=>k.dlg);return dl.length?dl:all;}
function duckEnv(c){if(!c||!c.duck||!c.duck.on)return null;const src=duckSources(c);
  const key=JSON.stringify([c.start,c.dur,c.duck,src.map(k=>[k.id,k.start,k.dur,k.in,k.speed,k.vr,k.mid,(mediaOf(k).peaks||[]).length])]);const hit=DUCK_CACHE.get(c.id);if(hit&&hit.key===key)return hit;
  const n=Math.max(2,Math.ceil(c.dur*DUCK_RATE)+1),L=new Uint8Array(n);
  for(const k of src){const m=mediaOf(k),pk=m.peaks;if(m._pmax==null){let mx=0;for(let i=0;i<pk.length;i++)if(pk[i]>mx)mx=pk[i];m._pmax=mx;}const thr=Math.max(.02,m._pmax*.15);
    for(let i=0;i<n;i++){const t=c.start+i/DUCK_RATE;if(t<k.start||t>=k.start+k.dur)continue;const j=Math.floor(srcAt(k,t)*40);let v=0;for(let q=j-2;q<=j+2;q++)if(pk[q]>v)v=pk[q];if(v>thr)L[i]=1;}}
  /* 人聲前 0.15 秒先降、講完留 0.4 秒再回來（不會一句話中間一直忽大忽小） */
  const pre=Math.round(.15*DUCK_RATE),hold=Math.round(.4*DUCK_RATE),D=new Uint8Array(n);for(let i=0;i<n;i++)if(L[i])for(let q=Math.max(0,i-pre);q<=Math.min(n-1,i+hold);q++)D[q]=1;
  const amt=Math.pow(10,(c.duck.db==null?-12:+c.duck.db)/20),step=(1-amt)/(.25*DUCK_RATE),g=new Float32Array(n);let cur=D[0]?amt:1;
  for(let i=0;i<n;i++){const tg=D[i]?amt:1;cur=tg<cur?Math.max(tg,cur-step):Math.min(tg,cur+step);g[i]=cur;}
  const r={key,g,amt,talk:L.reduce((a,v)=>a+v,0)/DUCK_RATE};DUCK_CACHE.set(c.id,r);return r;}
function duckK(c,t){if(!c.duck||!c.duck.on)return 1;const e=duckEnv(c);if(!e)return 1;const x=(t-c.start)*DUCK_RATE,i=Math.max(0,Math.min(e.g.length-1,Math.floor(x))),j=Math.min(e.g.length-1,i+1),f=Math.max(0,Math.min(1,x-i));return e.g[i]*(1-f)+e.g[j]*f;}
function duckCurve(c,s,e){if(!c.duck||!c.duck.on)return null;const n=Math.max(2,Math.ceil((e-s)*DUCK_RATE)+1),a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=duckK(c,s+(e-s)*i/(n-1));return a;}
window.duckK=duckK;
(()=>{
  /* 屬性面板：聲音段落加兩個開關 */
  const _b=buildProps;buildProps=function(){_b.apply(this,arguments);const c=sel();if(!c||!hasSrc(c)||c.kind==='nest')return;const B=$('#props');const sec=B.querySelector('.psec[data-sec="聲音"]')||B;
    const dk=c.duck&&c.duck.on;
    sec.append(uiRow('背景音樂',uiCheck(()=>c.duck&&c.duck.on,v=>{c.duck={on:v,db:(c.duck&&c.duck.db!=null)?c.duck.db:-12};if(v)c.dlg=false;setTimeout(()=>{buildProps();const e=duckEnv(c);if(v&&e)toast(e.talk>0?`有人說話的地方會自動變小（約 ${e.talk.toFixed(0)} 秒）`:'目前沒有找到人聲，先把旁白放進時間軸');},0);},'遇到人聲自動變小')));
    if(dk)sec.append(uiRow('變小多少',uiSelect(()=>String(c.duck.db),v=>{c.duck={...c.duck,db:+v};},[['-6','一點點（-6 dB）'],['-12','一般（-12 dB）'],['-18','很多（-18 dB）'],['-24','幾乎聽不到（-24 dB）']])));
    if(!dk)sec.append(uiRow('人聲',uiCheck(()=>c.dlg,v=>{c.dlg=v;},'這段是旁白，音樂只讓它')));
    refreshProps&&refreshProps();};
  /* 時間軸：開了自動變小的片段畫出音量線 */
  const _t=buildTL;buildTL=function(){_t.apply(this,arguments);for(const d of document.querySelectorAll('.clip')){const c=clipAt(+d.dataset.id);if(c&&c.dlg){const b=el('span','dlgTag','人聲');d.append(b);}
      if(!c||!c.duck||!c.duck.on)continue;const e=duckEnv(c);if(!e)continue;const n=e.g.length,ns='http://www.w3.org/2000/svg',sv=document.createElementNS(ns,'svg');sv.setAttribute('class','duckLine');sv.setAttribute('viewBox',`0 0 ${n-1} 100`);sv.setAttribute('preserveAspectRatio','none');
      const pl=document.createElementNS(ns,'polyline');let pts='';const st=Math.max(1,Math.floor(n/600));for(let i=0;i<n;i+=st)pts+=i+','+(8+(1-e.g[i])*80).toFixed(1)+' ';pl.setAttribute('points',pts);pl.setAttribute('vector-effect','non-scaling-stroke');sv.append(pl);d.append(sv);}
    if(P.gap)drawGap();};
  /* 空隙：點時間軸同一條軌道兩個片段中間的空白＝選空隙，Delete＝後面往前補 */
  function gapAt(track,t){const cs=P.clips.filter(k=>k.track===track&&nestVis(k));if(cs.some(k=>t>=k.start&&t<k.start+k.dur))return null;const nx=cs.filter(k=>k.start>t).sort((a,b)=>a.start-b.start)[0];if(!nx)return null;const pv=cs.filter(k=>k.start+k.dur<=t+1e-6).reduce((a,k)=>Math.max(a,k.start+k.dur),0);return nx.start-pv>.04?{track,a:pv,b:nx.start}:null;}
  function drawGap(){document.querySelectorAll('.gapSel').forEach(x=>x.remove());const g=P.gap;if(!g)return;const row=document.querySelector(`.trow[data-track="${g.track}"]`);if(!row)return;const d=el('div','gapSel');d.style.left=g.a*P.pps+'px';d.style.width=(g.b-g.a)*P.pps+'px';d.title='空隙 '+(g.b-g.a).toFixed(2)+' 秒：按 Delete 讓後面的片段往前補上';row.append(d);}
  window.prGapAt=gapAt;window.prGapClose=g=>closeGap(g);
  function closeGap(g){g=g||P.gap;if(!g)return 0;const t=trackOf(g.track);if(t&&t.lock){toast('這條軌道鎖住了');return 0;}const d=g.b-g.a;P.clips.forEach(k=>{if(k.track===g.track&&k.start>=g.b-1e-4)k.start=Math.max(0,k.start-d);});const st=rippleOthers(g.track,g.a,g.b);P.gap=null;commit();toast('已補上 '+d.toFixed(2)+' 秒的空隙'+stuckMsg(st));return d;}
  document.addEventListener('pointerdown',e=>{const row=e.target.closest&&e.target.closest('.trow');if(P.gap&&!(e.target.classList&&e.target.classList.contains('gapSel'))){P.gap=null;drawGap();}
    if(!row||e.target!==row||e.button!==0)return;const r=row.getBoundingClientRect(),t=(e.clientX-r.left)/P.pps,g=gapAt(row.dataset.track,t);if(g){P.gap=g;setTimeout(drawGap,0);}},true);
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    if(P.gap&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();e.stopImmediatePropagation();closeGap();return;}
    /* Q／W：剪掉播放頭前面／後面那段，同一條軌道後面的片段自動往前補（跟專業剪輯軟體一樣） */
    const k=(e.key||'').toLowerCase();if((k==='q'||k==='w')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){const c=underHead();e.preventDefault();e.stopImmediatePropagation();if(!c)return toast('播放頭沒有壓在片段上');if(c.id!==P.sel){P.sel=c.id;markSel();}
      if(trackLocked(c))return toast('這條軌道鎖住了');const s0=c.start,e0=c.start+c.dur,t=P.t;try{runCmd('clip.trim',{clip:c.id,side:k==='q'?'start':'end',at:t});}catch(er){return toast(er.message);}
      const d=k==='q'?t-s0:e0-t;if(k==='q')c.start=s0;P.clips.forEach(x=>{if(x!==c&&x.track===c.track&&(x.nest||null)===(c.nest||null)&&x.start>=e0-1e-4)x.start=Math.max(0,x.start-d);});const st=c.nest?[]:rippleOthers(c.track,k==='q'?s0:t,k==='q'?t:e0);if(k==='q')seek(s0);commit();toast((k==='q'?'已剪掉前面 ':'已剪掉後面 ')+d.toFixed(2)+' 秒，後面自動往前補'+stuckMsg(st));}},true);
  reg('gap.close','補上空隙：同一條軌道上，某個時間點的空白拿掉、後面的片段往前補','track（例如 A1、V2）, at（空隙裡的秒數）',a=>{const g=gapAt(String(a.track||''),+a.at);if(!g)throw new Error('那個位置不是空隙');return closeGap(g);});
  reg('audio.duck','背景音樂遇到人聲自動變小','clip, on（true/false）, db（-6、-12、-18、-24，預設 -12）',a=>{const c=cmdClip(a);if(!hasSrc(c))throw new Error('這個片段沒有聲音');c.duck={on:a.on!==false,db:a.db==null?-12:Math.max(-40,Math.min(0,+a.db))};if(c.duck.on)c.dlg=false;const e=duckEnv(c);return e?{talkSec:+e.talk.toFixed(1)}:null;});
  reg('audio.dialogue','標記這段是旁白／說話（自動變小只讓開標記過的）','clip, on（true/false）',a=>{const c=cmdClip(a);c.dlg=a.on!==false;});
})();
/* v64：屬性面板改縮放、位置、顏色這些「時間軸上看不出來」的東西時，不重建整條時間軸（300 多段片段重建一次 0.1-0.2 秒，拖滑桿會卡） */
{const VIS_ONLY=new Set(['x','y','scale','rot','f','op','fit','flipH','flipV','blend','cropL','cropR','cropT','cropB','mask','radius','border','borderColor','kb','size','color','stroke','strokeW','bg','bgOn','font','weight','align','anim','_s','_d']);
  const rep=(k,v)=>VIS_ONLY.has(k)?undefined:v;let last=null,lastSel=null;
  const sigOf=()=>{const sc=$('#tlScroll');return JSON.stringify([P.pps,sc?sc.clientWidth:0,P.openNest,P.gap,TRACKS,P.media.map(m=>[m.id,!!m.peaks,!!m.missing,m.name,m.dur]),P.clips],rep);};
  const _b=buildTL;buildTL=function(){let s=null;try{s=sigOf();}catch(e){}
    if(s&&s===last&&document.querySelector('#tlInner .clip, #tlInner .trow')){if(lastSel!==P.sel){lastSel=P.sel;markSel();}return;}
    last=s;lastSel=P.sel;return _b.apply(this,arguments);};
  window.__tlForce=()=>{last=null;};}
/* v71：關鍵影格（動畫）、定格、標記（學剪映／Final Cut 的做法） */
(function(){
  const KFV=['x','y','scale','rot','op'],KFT=['x','y','size'],NAMES={x:'左右',y:'上下',scale:'縮放',rot:'旋轉',op:'不透明',size:'大小'};
  const kfProps=c=>c.kind==='text'?KFT:KFV;
  /* 關鍵影格 c.kf=[{t(片段內秒數),x,y,...}]，每次改都換新陣列（復原才不會壞） */
  function kfAt(c,lt){const K=c.kf;if(!K||!K.length)return null;const ps=kfProps(c),o={};
    if(lt<=K[0].t){ps.forEach(p=>o[p]=K[0][p]);return o;}const L=K[K.length-1];if(lt>=L.t){ps.forEach(p=>o[p]=L[p]);return o;}
    let i=0;while(i<K.length-2&&K[i+1].t<=lt)i++;const a=K[i],b=K[i+1];let u=(lt-a.t)/Math.max(1e-6,b.t-a.t);u=rabyEase.at(a.e||c.kfE,u);/* v528：每一格可以有自己的快慢 k.e，沒有就用整段的 c.kfE */
    ps.forEach(p=>{const va=+a[p]||0,vb=+b[p]||0;let v=va+(vb-va)*u;if(p==='op')v=clamp(v,Math.min(va,vb),Math.max(va,vb));else if(p==='scale'||p==='size')v=Math.max(0,v);o[p]=v;});return o;}
  const tol=()=>.5/(P.fps||30);
  function upsert(c,lt,vals){const K=(c.kf||[]).filter(k=>Math.abs(k.t-lt)>tol());const k={t:Math.round(lt*1000)/1000},was=(c.kf||[]).find(k=>Math.abs(k.t-lt)<=tol());if(was&&was.e)k.e=was.e;kfProps(c).forEach(p=>k[p]=+vals[p]||0);K.push(k);K.sort((a,b)=>a.t-b.t);return K;}
  const curVals=c=>{const o={};kfProps(c).forEach(p=>o[p]=p==='rot'?(c.rot||0):+c[p]||0);return o;};
  window.kfAt=kfAt;
  /* 倒過來：快慢記在每一段的開頭那格，所以要往後搬一格 */
  window.kfRev=(K,D)=>K.map((k,i)=>{const n={...k,t:Math.round((D-k.t)*1000)/1000},e=i?K[i-1].e:null;if(e)n.e=rabyEase.rev(e);else delete n.e;return n;}).reverse();
  /* 播放頭這一格（位置大小、還有特效遮罩那些）的快慢；at 不給＝播放頭，all＝整段都一樣 */
  function keyEase(c,e,o){o=o||{};if(!c)throw new Error('先點選一個片段');if(!rabyEase.ok(e))throw new Error('沒有這種快慢');const lt=o.at!=null?o.at-c.start:P.t-c.start;let n=0;const hit=k=>o.all||Math.abs(k.t-lt)<=tol(),
      f=K=>K.map(k=>{if(!hit(k))return k;n++;const q={...k};if(o.all||e==null)delete q.e;else q.e=e;return q;});const kf=c.kf&&f(c.kf),ek=c.ek&&Object.fromEntries(Object.entries(c.ek).map(([p,K])=>[p,f(K)]));
    if(!n)throw new Error(c.kf||c.ek?'播放頭沒有停在關鍵影格上（按 ◀ ▶ 跳過去）':'這個片段還沒有關鍵影格');if(kf)c.kf=kf;if(ek)c.ek=ek;if(o.all)c.kfE=e||'smooth';lastObj=null;return n;}
  const keyNow=c=>{const lt=P.t-c.start,H=[...(c.kf||[]),...Object.values(c.ek||{}).flat()].filter(k=>Math.abs(k.t-lt)<=tol());return H.length?H:null;};
  window.prKeyEase=keyEase;
  /* 畫的時候用插出來的數值；選取中、停著、畫的是播放頭那一格時用面板上的數值（拖滑桿立刻看得到） */
  const live=(c,t)=>c.id===P.sel&&!P.playing&&!exporting&&Math.abs(t-P.t)<1e-4;
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&c.kf&&c.kf.length&&!live(c,t))c={...c,...kfAt(c,t-c.start)};return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  const _dt=drawText;drawText=function(c,X,TT){const t=typeof TT==='number'?TT:P.t;if(c&&c.kf&&c.kf.length&&!live(c,t))c={...c,...kfAt(c,t-c.start)};return _dt.call(this,c,X,TT);};
  /* 播放頭移動時，面板數值跟著關鍵影格走 */
  let lastObj=null,lastKey='',synced=null,busy=false;
  document.addEventListener('pointerdown',e=>{if(e.target.closest&&(e.target.closest('#props,#pvBox')||e.target===cv))busy=true;},true);
  addEventListener('pointerup',()=>{busy=false;},true);
  function kfSync(){const c=sel();if(!c||!c.kf||!c.kf.length){synced=null;lastObj=null;return;}if(busy)return;
    const key=P.t.toFixed(4)+'|'+c.start+'|'+JSON.stringify(c.kf);if(c===lastObj&&key===lastKey)return;lastObj=c;lastKey=key;
    const v=kfAt(c,P.t-c.start);let ch=false;for(const p in v){const nv=Math.round(v[p]*100)/100;if((p==='rot'?(c.rot||0):c[p])!==nv){c[p]=nv;ch=true;}}synced={id:c.id,v:curVals(c)};if(ch)refreshProps();}
  window.kfSync=kfSync;window.prKfAt=kfAt;
  const _sy=sync;sync=function(){kfSync();return _sy.apply(this,arguments);};
  /* commit 前：使用者改了有關鍵影格的數值＝在播放頭寫一個關鍵影格；切開、剪頭的片段關鍵影格跟著內容走 */
  const _cm=commit;commit=function(){try{const prev=hist[hi]?new Map(hist[hi].clips.map(k=>[k.id,k])):new Map();
      for(const c of P.clips){if(!c.kf||!c.kf.length)continue;const o=prev.get(c.id);
        if(o&&o.kf&&c.start!==o.start){const trimL=hasSrc(c)?(Math.abs((c.in-o.in)-(c.start-o.start)*c.speed)<1e-3&&c.in!==o.in):(Math.abs((c.start+c.dur)-(o.start+o.dur))<1e-3&&c.dur!==o.dur);
          if(trimL){const d=c.start-o.start;c.kf=c.kf.map(k=>({...k,t:Math.round((k.t-d)*1000)/1000}));}}
        if(!o){const tw=P.clips.find(k=>k!==c&&k.kf===c.kf);if(tw){const isSplit=hasSrc(c)?(c.in!==tw.in&&Math.abs(c.in-(tw.in+(c.start-tw.start)*c.speed))<1e-3):Math.abs(c.start-(tw.start+tw.dur))<1e-3;
          if(isSplit){const d=c.start-tw.start;c.kf=c.kf.map(k=>({...k,t:Math.round((k.t-d)*1000)/1000}));}else c.kf=c.kf.map(k=>({...k}));}}}
      const c=sel();if(c&&c.kf&&c.kf.length&&synced&&synced.id===c.id&&!window.__kfNoAuto){const cur=curVals(c),lt=P.t-c.start;
        if(lt>=-1e-3&&lt<=c.dur+1e-3&&Object.keys(cur).some(p=>Math.abs(cur[p]-synced.v[p])>1e-6)){c.kf=upsert(c,clamp(lt,0,c.dur),cur);synced={id:c.id,v:cur};}}
      }catch(e){console.warn(e);}
    _cm.apply(this,arguments);if(hist[hi])hist[hi].markers=(P.markers||[]).map(m=>({...m}));drawRuler();};
  const _rs=restore;restore=function(i){_rs.apply(this,arguments);const h=hist[i];if(h&&h.markers)P.markers=h.markers.map(m=>({...m}));lastObj=null;drawRuler();};
  function kfCmd(c,act,lt){if(!c)throw new Error('先點選一個片段');if(kindOf(c)==='a')throw new Error('聲音片段沒有畫面，不能做動畫');
    if(lt==null)lt=P.t-c.start;if(act!=='clear'&&!(lt>=-1e-3&&lt<=c.dur+1e-3))throw new Error('播放頭不在這個片段上，先把播放頭移到片段裡');lt=clamp(lt,0,c.dur);
    if(act==='add'){c.kf=upsert(c,lt,curVals(c));synced={id:c.id,v:curVals(c)};}
    else if(act==='remove'){const K=(c.kf||[]).filter(k=>Math.abs(k.t-lt)>tol());if(K.length===(c.kf||[]).length)throw new Error('播放頭這裡沒有關鍵影格');if(K.length)c.kf=K;else delete c.kf;}
    else if(act==='clear'){delete c.kf;}lastObj=null;}
  function kfHere(c){return c&&c.kf?c.kf.find(k=>Math.abs(k.t-(P.t-c.start))<=tol()):null;}
  function kfJump(c,dir){if(!c||!c.kf)return;const lt=P.t-c.start,ts=c.kf.map(k=>k.t).filter(t=>t>=0&&t<=c.dur);const n=dir>0?ts.find(t=>t>lt+tol()):ts.reverse().find(t=>t<lt-tol());if(n==null)return toast(dir>0?'後面沒有關鍵影格了':'前面沒有關鍵影格了');pause();seek(c.start+n);}
  reg('clip.keyframe','關鍵影格（讓片段動起來）：在播放頭記下目前的位置、縮放、旋轉、不透明（字幕是位置和大小）。有關鍵影格以後，移到別的時間改數值會自動再記一個','clip, action（add 新增／更新、remove 刪掉播放頭這個、clear 全部清掉）, at（時間軸上的秒數，預設播放頭）, x, y, scale, rot, op, size（給了就先套上再記）, ease（smooth 慢進慢出／linear 等速）',a=>{
    const c=cmdClip(a),act=a.action||'add';if(a.at!=null){pause();seek(numv(a.at,0,7200,P.t));}
    if(act==='add')for(const p of kfProps(c))if(a[p]!=null)c[p]=+a[p];if(a.ease)c.kfE=a.ease==='linear'?'linear':'smooth';kfCmd(c,act);return{keys:(c.kf||[]).length};});
  /* 屬性面板：「動畫（關鍵影格）」段落 */
  let kfEaseUp=null;{const _sy2=sync;sync=function(){if(kfEaseUp&&!P.playing)kfEaseUp();return _sy2.apply(this,arguments);};}
  reg('clip.keyEase','關鍵影格的快慢（從那一格變到下一格）','clip, at（時間軸秒數，預設播放頭）, ease（'+rabyEase.NAMES.map(n=>n[0]).join('、')+'）或 curve（[x1,y1,x2,y2]）, all（true＝整段每一格都一樣）',a=>{let e=a.ease;if(a.curve){if(!Array.isArray(a.curve)||a.curve.length!==4||!a.curve.every(v=>isFinite(+v)))throw new Error('curve 要 4 個數字');e=rabyEase.str(a.curve);}if(!e||!rabyEase.ok(e))throw new Error('ease 要是：'+rabyEase.NAMES.map(n=>n[0]).join('、'));return{keys:keyEase(cmdClip(a),e,{at:a.at==null?null:+a.at,all:!!a.all})};});
  const _bp=buildProps;buildProps=function(){kfEaseUp=null;_bp.apply(this,arguments);const c=sel(),B=$('#props');if(!c||!B||kindOf(c)==='a')return;
    const sec=el('div','psec'),h=el('h4','','動畫（關鍵影格）');sec.dataset.sec=h.textContent;if(secClosed.has(h.textContent))sec.classList.add('shut');h.title='點一下收起來／打開';h.onclick=()=>{if(sec.classList.toggle('shut'))secClosed.add(h.textContent);else secClosed.delete(h.textContent);};sec.append(h);
    const info=el('p','hint');const n=(c.kf||[]).length;
    info.textContent=n?`有 ${n} 個關鍵影格。把播放頭移到別的時間，再改上面的${c.kind==='text'?'位置、大小':'縮放、位移、旋轉、不透明'}，會自動記一個新的。`:`做法：播放頭移到開始的地方按「◆ 記下這一格」，再移到後面改${c.kind==='text'?'位置、大小':'縮放、位移、旋轉、不透明'}，畫面就會從前一格慢慢變過去。`;
    const here=kfHere(c),bAdd=uiBtn(here?'◆ 更新這一格':'◆ 記下這一格',()=>{try{kfCmd(c,'add');commit();toast('已在 '+tcStr(P.t)+' 記下關鍵影格');}catch(e){toast(e.message);}});bAdd.title='Shift+K';
    const bPrev=uiBtn('◀ 上一格',()=>kfJump(c,-1)),bNext=uiBtn('下一格 ▶',()=>kfJump(c,1));
    const row=el('div','btns');row.style.cssText='display:flex;gap:4px;flex-wrap:wrap';row.append(bPrev,bAdd,bNext);
    if(n){const bDel=uiBtn('刪掉這一格',()=>{try{kfCmd(c,'remove');commit();}catch(e){toast(e.message);}});bDel.disabled=!here;const bClr=uiBtn('全部清掉',()=>{kfCmd(c,'clear');commit();toast('已清掉關鍵影格，片段回到不會動');});row.append(bDel,bClr);}
    sec.append(info,uiRow('',row));
    if(n||c.ek){const row=el('div','kfEase'),fill=()=>{const H=keyNow(c),cur=H?H[0].e||c.kfE||'smooth':c.kfE||'smooth',own=!H&&[...(c.kf||[]),...Object.values(c.ek||{}).flat()].some(k=>k.e);row.textContent='';const s=el('select');s.id='kfEaseSel';if(own)s.append(new Option('每一格不一樣',''));for(const[v,t]of rabyEase.NAMES)s.append(new Option(t,v));if(!own&&![...s.options].some(o=>o.value===cur))s.append(new Option(rabyEase.label(cur),cur));s.value=own?'':cur;
        const go=(e,all)=>{try{keyEase(c,e,{all});P._lbl='快慢：'+rabyEase.label(e);commit();buildProps();}catch(x){toast(x.message);}};s.onchange=()=>{if(s.value)go(s.value,!H);};
        const b=uiBtn('曲線…',()=>{const kf=c.kf,ek=c.ek,ke=c.kfE;rabyEase.edit({e:cur,title:H?'速度曲線（這一格到下一格）':'速度曲線（整段每一格）',live:e=>{try{keyEase(c,e,{all:!H});draw();}catch(x){}},done:e=>{c.kf=kf;if(ek)c.ek=ek;c.kfE=ke;if(!kf)delete c.kf;if(ke===undefined)delete c.kfE;if(e)go(e,!H);else draw();}});});b.title='拖曲線自己調快慢';
        const r=uiRow(H?'這格快慢':'整段快慢',s,b);r.title=H?'從這一格變到下一格的快慢':'播放頭停在某一格時，可以只改那一格';row.append(r);if(H&&(c.kf||[]).length+Object.values(c.ek||{}).flat().length>2){const a=uiBtn('每一格都用這個',()=>go(cur,true));row.append(uiRow('',a));}row.dataset.k=H?H[0].t+'|'+cur:'';};fill();sec.append(row);
      kfEaseUp=()=>{if(!row.isConnected)return;const H=keyNow(c),k=H?H[0].t+'|'+(H[0].e||c.kfE||'smooth'):'';if(k!==row.dataset.k&&!row.contains(document.activeElement))fill();};}
    if(n){
      const ls=el('div','kfList');ls.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:4px 0';c.kf.forEach(k=>{const b=el('button','',tcStr(c.start+k.t));b.title=kfProps(c).map(p=>NAMES[p]+' '+R(k[p])).join('、');if(Math.abs(k.t-(P.t-c.start))<=tol())b.classList.add('on');b.onclick=()=>{pause();seek(c.start+k.t);};ls.append(b);});sec.append(ls);}
    const after=[...B.querySelectorAll('.psec')].find(s=>/^(畫面|字幕)/.test(s.dataset.sec||''));if(after)after.after(sec);else B.append(sec);};
  /* 拉到影片結尾：Logo、字幕、音樂一鍵跟主影片一樣長 */
  function mainEnd(c){const v1=P.clips.filter(k=>k!==c&&k.track==='V1'&&!k.nest);const pool=v1.length?v1:P.clips.filter(k=>k!==c&&kindOf(k)==='v'&&!k.nest);return pool.reduce((a,k)=>Math.max(a,k.start+k.dur),0);}
  function toEnd(c){if(!c)throw new Error('先點選一個片段');if(trackLocked(c))throw new Error('這條軌道鎖住了');const e=mainEnd(c);if(!(e>c.start+.1))throw new Error('影片 1 上沒有比這段開始還晚的影片');
    let d=e-c.start,short=false;if(hasSrc(c)){const m=mediaOf(c),mx=(m.dur-c.in)/c.speed;if(d>mx){d=mx;short=true;}}c.dur=Math.round(d*1000)/1000;
    if(kindOf(c)==='a'&&!short&&!(c.fadeOut>0))c.fadeOut=1.5;return{dur:c.dur,short};}
  reg('clip.toEnd','長度拉到影片結尾（Logo、字幕、背景音樂跟主影片一樣長，音樂會自動淡出）','clip',a=>toEnd(cmdClip(a)));
  const _bp2=buildProps;buildProps=function(){_bp2.apply(this,arguments);const c=sel();if(!c||(c.track==='V1'&&c.kind!=='text'))return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='時間');if(!sec)return;
    const b=uiBtn('長度拉到影片結尾',()=>{try{const r=toEnd(c);commit();toast(r.short?'素材不夠長，拉到素材的最後（'+R(r.dur)+' 秒），後面會沒有畫面或聲音':'已拉到影片結尾（'+R(r.dur)+' 秒）'+(kindOf(c)==='a'?'，最後 1.5 秒自動淡出':''));}catch(e){toast(e.message);}});b.id='bToEnd';b.title='跟影片 1 的最後一段一起結束';sec.append(uiRow('',b));};
  /* 時間軸自動放大：片段只佔一小段時（剛開始剪），自動放大到看得清楚；使用者自己縮放過就不再動 */
  let userZoom=false;$('#zoom').addEventListener('input',()=>{userZoom=true;});$('#bFitTL').addEventListener('click',()=>{userZoom=true;});
  $('#tlScroll').addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey||e.altKey)userZoom=true;},true);
  addEventListener('keydown',e=>{if((e.key==='='||e.key==='-'||e.key==='+')&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName))userZoom=true;},true);
  const _cm2=commit;commit=function(){const r=_cm2.apply(this,arguments);try{if(!userZoom&&!P.openNest){const sc=$('#tlScroll'),W=sc.clientWidth-60,T=total();if(T>.5&&W>200&&T*P.pps<W*.45){const np=Math.min(400,W*.85/T);if(np>P.pps*1.2)setPps(np,0);}}}catch(e){}return r;};
  /* 播放頭跨過關鍵影格時更新面板按鈕（只在選取的片段有關鍵影格時） */
  let lastHere=null;setInterval(()=>{const c=sel();if(!c||!c.kf||P.playing)return;const h=kfHere(c),id=h?c.id+':'+h.t:'';if(id!==lastHere){lastHere=id;buildProps();}},250);
  /* 時間軸片段上畫菱形 */
  const _tl=buildTL;buildTL=function(){_tl.apply(this,arguments);for(const d of document.querySelectorAll('#tlInner .clip')){if(d.querySelector('.kfm'))continue;const c=clipAt(+d.dataset.id);if(!c||!c.kf)continue;
      for(const k of c.kf){if(k.t<0||k.t>c.dur)continue;const m=el('span','kfm');m.style.cssText=`position:absolute;bottom:1px;left:${k.t*P.pps-4}px;width:7px;height:7px;background:#ffd84a;transform:rotate(45deg);pointer-events:none;box-shadow:0 0 0 1px #0008`;d.append(m);}}};
  /* ---------- 定格：把播放頭這一格變成一張圖，插進來，後面往後推 ---------- */
  async function grabFrame(m,srcT){const v=document.createElement('video');v.muted=true;v.preload='auto';v.src=m.url;
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),15000);});
    await new Promise(res=>{v.onseeked=res;v.currentTime=clamp(srcT,0,Math.max(0,(v.duration||m.dur)-.02));setTimeout(res,4000);});
    const k=document.createElement('canvas');k.width=v.videoWidth;k.height=v.videoHeight;k.getContext('2d').drawImage(v,0,0);v.removeAttribute('src');v.load();
    return await new Promise(r=>k.toBlob(r,'image/jpeg',.95));}
  async function freeze(a){a=a||{};const c=a.clip!=null?cmdClip(a):sel();if(!c)throw new Error('先點選一段影片，播放頭放在要定格的那一格');const m=mediaOf(c);
    if(!m||m.kind!=='video')throw new Error('定格只能用在影片片段');if(m.missing)throw new Error('這支影片缺檔，先把檔案拖進來');if(trackLocked(c))throw new Error('這條軌道鎖住了');
    const at=a.at!=null?numv(a.at,0,7200,P.t):P.t;if(!(at>=c.start&&at<c.start+c.dur))throw new Error('播放頭不在這段影片上');const d=numv(a.dur,.2,30,2);pause();
    const blob=await grabFrame(m,srcAt(c,at)),nm=m.name.replace(/\.[^.]+$/,'')+'_定格_'+tcStr(at).replace(/[:.]/g,'-')+'.jpg';
    const f=new File([blob],nm,{type:'image/jpeg'});await importMedia([f]);const im=P.media.filter(x=>x.name===nm&&x.kind==='image').pop();if(!im)throw new Error('定格圖做不出來');
    let cut=at;if(at>c.start+.03&&at<c.start+c.dur-.03){const ids=new Set(P.clips.map(k=>k.id));runCmd('clip.split',{clip:c.id,at});const nw=P.clips.find(k=>!ids.has(k.id));if(nw&&nw.ek&&nw.ek===c.ek){const dd=at-c.start,o={};for(const p in nw.ek)o[p]=nw.ek[p].map(k=>({...k,t:Math.round((k.t-dd)*1000)/1000}));nw.ek=o;}if(nw&&nw.kf){const dd=at-c.start;nw.kf=nw.kf.map(k=>({...k,t:Math.round((k.t-dd)*1000)/1000}));}}else if(at<=c.start+.03)cut=c.start;else cut=c.start+c.dur;
    P.clips.forEach(k=>{if(k.track===c.track&&(k.nest||null)===(c.nest||null)&&k.start>=cut-1e-4)k.start+=d;});
    const n=mkClip(im,c.track,cut);n.dur=d;['x','y','scale','rot','op','fit','flipH','blend','mask','radius','border','borderColor','cropL','cropR','cropT','cropB','nest'].forEach(p=>{if(c[p]!=null)n[p]=c[p];});
    if(c.f)n.f={...c.f};if(c.fx)n.fx=c.fx.map(q=>({...q}));if(c.kf&&c.kf.length)Object.assign(n,kfAt(c,at-c.start));if(c.ek){const w=prEk.now(c,at);for(const p in c.ek){const k=p.split('.')[0];if(k in n)n[k]=w[k];}}
    P.clips.push(n);P.sel=n.id;P.noWelcome=true;commit();seek(cut);toast('已在 '+tcStr(cut)+' 定格 '+d+' 秒，後面的片段往後推了 '+d+' 秒（只推同一條軌道）');return{clip:n.id,media:im.id};}
  reg('clip.freeze','定格：把影片播放頭這一格停住幾秒（插一張圖，同一條軌道後面往後推）','clip（預設選取的）, at（秒數，預設播放頭）, dur（停幾秒，預設 2）',a=>freeze(a));
  window.prFreeze=freeze;
  /* ---------- 標記 ---------- */
  P.markers=P.markers||[];
  const mkSort=()=>P.markers.sort((a,b)=>a.t-b.t);
  function addMarker(t,name){t=Math.round(clamp(t,0,7200)*1000)/1000;if(P.markers.some(m=>Math.abs(m.t-t)<tol()))throw new Error('這裡已經有標記了');P.markers=P.markers.concat([{t,name:name||'標記 '+(P.markers.length+1)}]);mkSort();drawRuler();return P.markers.length;}
  function jumpMarker(dir){const ts=P.markers.map(m=>m.t);const n=dir>0?ts.find(t=>t>P.t+tol()):ts.reverse().find(t=>t<P.t-tol());if(n==null)return toast('沒有'+(dir>0?'後面':'前面')+'的標記了');pause();seek(n);}
  reg('marker.add','加標記（在時間上做記號，例如節拍、要換畫面的地方）','at（秒數，預設播放頭）, name',a=>({count:addMarker(a.at!=null?+a.at:P.t,a.name?String(a.name).slice(0,40):'')}));
  reg('marker.delete','刪標記','at（秒數）或 all:true',a=>{if(a.all){P.markers=[];}else{const t=+a.at,b=P.markers.length;P.markers=P.markers.filter(m=>Math.abs(m.t-t)>tol());if(b===P.markers.length)throw new Error('那裡沒有標記');}drawRuler();});
  reg('marker.list','列出所有標記','',()=>P.markers.map(m=>({...m})));
  const _dr=drawRuler;drawRuler=function(){_dr.apply(this,arguments);if(!P.markers||!P.markers.length)return;const sc=$('#tlScroll'),W=sc.clientWidth,x0=sc.scrollLeft,c=ruler.getContext('2d');
    c.font='10px system-ui,sans-serif';for(const m of P.markers){const x=m.t*P.pps-x0;if(x<-60||x>W+4)continue;c.fillStyle='#ff9f2e';c.beginPath();c.moveTo(x-5,0);c.lineTo(x+5,0);c.lineTo(x+5,8);c.lineTo(x,13);c.lineTo(x-5,8);c.closePath();c.fill();
      c.fillStyle='#ffc27a';c.fillText(m.name,x+7,24);}};
  $('#tlScroll').onscroll=drawRuler;
  const markerAt=e=>{const sc=$('#tlScroll'),r=ruler.getBoundingClientRect(),x=e.clientX-r.left+sc.scrollLeft;return P.markers.find(m=>Math.abs(m.t*P.pps-x)<=6);};
  ruler.addEventListener('pointerdown',e=>{const m=markerAt(e);if(!m||e.button!==0)return;e.stopImmediatePropagation();e.preventDefault();pause();seek(m.t);},true);
  ruler.addEventListener('dblclick',async e=>{const m=markerAt(e);if(!m)return;const v=await rabyAsk('標記名稱（清空＝刪掉這個標記）',m.name);if(v==null)return;if(!v.trim())P.markers=P.markers.filter(x=>x!==m);else{P.markers=P.markers.map(x=>x===m?{...x,name:v.trim().slice(0,40)}:x);}commit();});
  ruler.addEventListener('contextmenu',e=>{const m=markerAt(e);if(!m)return;e.preventDefault();P.markers=P.markers.filter(x=>x!==m);commit();toast('已刪掉標記「'+m.name+'」，按 Ctrl+Z 可以救回來');});
  {const sh=$('#bShot');if(sh){const bf=el('button',sh.className,'定格');bf.id='bFreeze';bf.title='把播放頭這一格停住 2 秒（Shift+F）';bf.onclick=()=>freeze({}).catch(er=>toast(er.message));
    const bm=el('button',sh.className,'標記');bm.id='bMarker';bm.title='在播放頭加標記（M），Shift+M 跳到下一個';bm.onclick=()=>{try{addMarker(P.t);commit();toast('已在 '+tcStr(P.t)+' 加標記');}catch(er){toast(er.message);}};sh.before(bf,bm);}}
  ruler.title='點一下跳到那個時間｜橘色是標記：點兩下改名、右鍵刪掉（M 加標記）';
  /* 快捷鍵：M 加標記、Shift+M 下一個、Alt+M 上一個；Shift+K 關鍵影格；Shift+F 定格 */
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||exporting)return;
    /* v639：Premiere 的上一個標記是 Ctrl+Shift+M（Alt+M 也留著） */if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&rabyKey(e)==='m'){e.preventDefault();e.stopImmediatePropagation();return jumpMarker(-1);}
    if(e.ctrlKey||e.metaKey)return;
    const k=rabyKey(e);
    if(k==='m'&&!(e.altKey&&e.shiftKey)){e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)return jumpMarker(1);if(e.altKey)return jumpMarker(-1);try{addMarker(P.t);commit();toast('已在 '+tcStr(P.t)+' 加標記（Shift+M 跳到下一個，在尺上點兩下改名）');}catch(er){toast(er.message);}return;}
    if(k==='k'&&e.shiftKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();try{const c=sel();kfCmd(c,'add');commit();toast('已記下關鍵影格');}catch(er){toast(er.message);}return;}
    if(k==='f'&&e.shiftKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();freeze({}).catch(er=>toast(er.message));return;}},true);
})();
/* v74：LUT 色彩檔（.cube）：Sony S-Log 轉一般色彩、電影色調。用 shared/lut.js（跟 LR 共用 LUT 庫），每段片段 c.lut={id,name,amt} */
(function(){
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){let lt=false;if(c&&c.lut&&window.rabyLut&&src){const o=rabyLut.apply(src,sw,sh,c.lut.id,(c.lut.amt==null?100:c.lut.amt)/100);if(o){src=o;lt=true;}}if(c&&c.hc&&src&&window.prHC&&prHC.on(c.hc))src=prHC.apply(src,sw,sh,c,lt);return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  const findId=k=>{const L=rabyLut.list();const v=L.find(x=>x.id===k)||L.find(x=>x.name===k);if(!v)throw new Error('找不到 LUT：'+k+'（先用「載入 .cube」加進來）');return v;};
  function setLut(c,v,amt){if(!v){delete c.lut;return;}c.lut={id:v.id,name:v.name,amt:amt==null?(c.lut&&c.lut.id===v.id?c.lut.amt:100):clamp(+amt,0,150)};}
  reg('clip.lut','LUT 色彩檔：套在影片片段上（例如 S-Log 轉一般色彩）','clip, name 或 id（null＝拿掉）, amount（0-150，預設 100）, toAll（true＝套到全部影片）',a=>{const c=cmdClip(a);const v=(a.name===null||a.id===null)?null:findId(a.id||a.name);
    const list=a.toAll?P.clips.filter(k=>kindOf(k)==='v'&&k.kind!=='text'):[c];list.forEach(k=>setLut(k,v,a.amount));return list.length;});
  reg('lut.load','載入 LUT 色彩檔（.cube，3D）','text 或 url, name',async a=>{let t=a.text;if(!t&&a.url)t=await (await fetch(a.url)).text();if(!t)throw new Error('沒有 LUT 內容');return rabyLut.add(a.name||'LUT',t);});
  reg('lut.list','列出這台電腦存的 LUT','',()=>rabyLut.list());
  const fi=document.createElement('input');fi.type='file';fi.accept='.cube';fi.multiple=true;fi.style.display='none';document.body.append(fi);let target=null;
  fi.onchange=async()=>{const fs=[...fi.files];fi.value='';let last=null;const bad=[];for(const f of fs){try{last=rabyLut.add(f.name,await f.text());if(!last.saved)toast('LUT 太多，瀏覽器存不下，這次可以用，重開後要再載入');}catch(e){bad.push(f.name+'：'+e.message);}}
    if(bad.length)toast(bad.join('；'));const c=target&&P.clips.find(k=>k.id===target);if(last&&c){setLut(c,last);commit();toast('已套用「'+last.name+'」，強度可以在下面調');}};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||kindOf(c)!=='v'||c.kind==='text'||!window.rabyLut)return;
    const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const s=el('select');s.append(new Option('（不用 LUT）',''));rabyLut.list().forEach(v=>s.append(new Option(v.name+'（'+v.n+'）',v.id)));if(c.lut&&!rabyLut.get(c.lut.id))s.append(new Option('找不到：'+c.lut.name,c.lut.id));s.value=c.lut?c.lut.id:'';
    s.onchange=()=>{const v=rabyLut.list().find(x=>x.id===s.value);setLut(c,v||null);commit();s.blur();};
    const b=uiBtn('載入 .cube…',()=>{target=c.id;fi.click();});b.title='S-Log、電影色調等 .cube 色彩檔（跟 LR 共用，存在這台電腦）';
    sec.append(uiRow('LUT',s,b));
    if(c.lut){sec.append(uiRow('LUT 強度',uiRange(()=>c.lut?Math.round(c.lut.amt):100,v=>{if(c.lut)c.lut={...c.lut,amt:v};},0,150,1)));
      sec.append(uiRow('',uiBtn('這個 LUT 套到全部影片',()=>{const v=rabyLut.list().find(x=>x.id===c.lut.id);let n=0;P.clips.forEach(k=>{if(kindOf(k)==='v'&&k.kind!=='text'&&k!==c){setLut(k,v,c.lut.amt);n++;}});commit();toast('已套到另外 '+n+' 段');})));}};
})();
/* v75：字幕動畫和文字模板（學剪映的「文字模板」做法，樣式和動畫自己配） c.anim（進場）、c.animOut（出場）、c.animD（秒） */
(function(){
  const ANIMS=[['none','沒有'],['fade','淡入'],['pop','彈出'],['up','往上浮出'],['left','從左滑入'],['zoom','由大縮小'],['type','打字機']];
  const eo=u=>1-Math.pow(1-u,3),back=u=>{const s=1.70158;u=u-1;return u*u*((s+1)*u+s)+1;};
  function prog(c,t){const d=Math.max(.05,c.animD||.5);const a=c.anim&&c.anim!=='none'?clamp((t-c.start)/d,0,1):1,b=c.animOut&&c.animOut!=='none'?clamp((c.start+c.dur-t)/d,0,1):1;return{a,b};}
  const alphaOf=(type,u)=>type==='fade'||type==='up'||type==='left'||type==='zoom'?eo(u):1;
  const _fk=fadeK;fadeK=function(c,t){let k=_fk.apply(this,arguments);if(c&&c.kind==='text'&&(c.anim||c.animOut)){const{a,b}=prog(c,t);if(a<1)k*=alphaOf(c.anim,a);if(b<1)k*=alphaOf(c.animOut,b);}return k;};
  function shape(c,type,u,dir){if(u>=1||!type||type==='none')return c;const o={...c};
    if(type==='pop')o.size=c.size*Math.max(.05,dir>0?back(u):eo(u));
    else if(type==='up')o.y=c.y+(1-eo(u))*6*dir;
    else if(type==='left')o.x=c.x-(1-eo(u))*25*dir;
    else if(type==='zoom')o.size=c.size*(1+(1-eo(u))*.6);
    else if(type==='type'){const s=String(c.text),n=Math.ceil(s.length*u);o.text=s.slice(0,n);}
    return o;}
  const _dt=drawText;drawText=function(c,X,TT){const t=typeof TT==='number'?TT:P.t;if(c&&(c.anim||c.animOut)){const{a,b}=prog(c,t);c=shape(c,c.anim,a,1);c=shape(c,c.animOut,b,-1);if(!c.text)return;}return _dt.call(this,c,X,TT);};
  /* 模板：樣式＋動畫 */
  const sw=k=>Math.max(2,Math.round(P.w/k));
  const TPL=[['綜藝黃字',()=>({color:'#ffe600',stroke:'#000000',strokeW:sw(130),bgOn:false,weight:'900',anim:'pop',animOut:'fade'})],
    ['黑條白字',()=>({color:'#ffffff',strokeW:0,bgOn:true,bg:'#000000',weight:'700',anim:'up',animOut:'fade'})],
    ['打字機',()=>({color:'#ffffff',stroke:'#000000',strokeW:sw(240),bgOn:false,weight:'700',anim:'type',animOut:'none',animD:Math.min(1.2,Math.max(.4,(this_len()||8)*.07))})],
    ['粗體大標',()=>({color:'#ffffff',stroke:'#111111',strokeW:sw(90),bgOn:false,weight:'900',size:Math.round(P.w/9),anim:'zoom',animOut:'fade'})],
    ['新聞字卡',()=>({color:'#ffffff',strokeW:0,bgOn:true,bg:'#d7263d',weight:'700',anim:'left',animOut:'left'})],
    ['重點粉紅',()=>({color:'#ffffff',strokeW:0,bgOn:true,bg:'#ff2d8a',weight:'900',anim:'pop',animOut:'pop'})],
    ['極簡細字',()=>({color:'#ffffff',strokeW:0,bgOn:false,weight:'400',anim:'fade',animOut:'fade',animD:.8})],
    ['電影字幕',()=>({color:'#f3f0e6',stroke:'#000000',strokeW:sw(400),bgOn:false,weight:'400',size:Math.round(P.w/22),y:88,anim:'fade',animOut:'fade'})]];
  let curText=null;const this_len=()=>curText?String(curText.text).length:8;
  function applyTpl(c,name){const t=TPL.find(x=>x[0]===name);if(!t)throw new Error('沒有這個模板：'+name+'（有：'+TPL.map(x=>x[0]).join('、')+'）');curText=c;Object.assign(c,t[1]());c.tpl=name;}
  reg('text.template','字幕套用文字模板（樣式＋進出場動畫）','clip, name（'+TPL.map(x=>x[0]).join('、')+'）, toAll（true＝全部字幕）',a=>{const c=cmdClip(a);if(c.kind!=='text')throw new Error('請選一段字幕');const list=a.toAll?P.clips.filter(k=>k.kind==='text'&&k.track===c.track):[c];list.forEach(k=>applyTpl(k,a.name));return list.length;});
  reg('text.anim','字幕進場／出場動畫','clip, in（'+ANIMS.map(x=>x[0]).join('、')+'）, out, dur（動畫秒數，預設 0.5）',a=>{const c=cmdClip(a);if(c.kind!=='text')throw new Error('請選一段字幕');const ok=v=>ANIMS.some(x=>x[0]===v);if(a.in!=null){if(!ok(a.in))throw new Error('進場動畫不對');c.anim=a.in;}if(a.out!=null){if(!ok(a.out))throw new Error('出場動畫不對');c.animOut=a.out;}if(a.dur!=null)c.animD=clamp(+a.dur,.1,3);});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind!=='text')return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^字幕/.test(s.dataset.sec||''))||$('#props');
    const g=el('div','tplGrid');g.style.cssText='display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0';
    TPL.forEach(([n,f])=>{const st=f(),b=el('button','',n);b.title='套用「'+n+'」（樣式＋動畫）';b.style.cssText=`font-weight:${st.weight};color:${st.color};background:${st.bgOn?st.bg:'#2a2b31'};${st.strokeW?`-webkit-text-stroke:1px ${st.stroke};paint-order:stroke fill;`:''}font-size:12px;padding:6px 2px;white-space:nowrap;overflow:hidden`;if(c.tpl===n)b.style.outline='2px solid var(--acc)';
      b.onclick=()=>{applyTpl(c,n);commit();seek(c.start);if(!P.playing)play();setTimeout(()=>{if(P.playing&&P.t>c.start+Math.min(c.dur,1.6))pause();},1700);};g.append(b);});
    const h=el('div','hint','文字模板（點一下套用，會自動播一次給你看）');h.style.cssText='font-size:11px;color:var(--mut);margin-top:6px';
    const first=sec.querySelector('.row');const wrap=el('div');wrap.append(h,g,uiRow('進場動畫',uiSelect(()=>c.anim||'none',v=>c.anim=v,ANIMS)),uiRow('出場動畫',uiSelect(()=>c.animOut||'none',v=>c.animOut=v,ANIMS)),uiRow('動畫秒數',uiRange(()=>c.animD||.5,v=>c.animD=v,.1,2,.1)));
    if(first)first.before(wrap);else sec.append(wrap);refreshProps();};
  /* 新字幕跟著上一句的動畫 */
  const _at=addText;addText=function(){const base=P.clips.filter(isCap).pop(),c=_at.apply(this,arguments);if(base&&c){['anim','animOut','animD','tpl'].forEach(k=>{if(base[k]!=null)c[k]=base[k];});}return c;};
})();
/* v75：音量關鍵影格（像專業剪輯軟體的音量線）：c.vk=[{m（素材裡的秒數）,db}]。用素材時間記，所以剪頭、切開、移動都跟著聲音走。
   時間軸：Ctrl 點片段＝在那裡加一點，上下拖點＝改音量、左右拖＝改時間，點兩下或 Alt 點＝刪 */
(function(){
  const TOP=6,BOT=-40,yOf=db=>8+(TOP-db)/(TOP-BOT)*80,dbOfY=y=>clamp(TOP-(y-8)/80*(TOP-BOT),BOT,TOP);
  const lt=(c,p)=>c.vr?prVr.T(c,p.m)-c.start:c.rev?c.dur-(p.m-c.in)/(c.speed||1):(p.m-c.in)/(c.speed||1),srcT=(c,t)=>srcAt(c,t);/* 倒轉的片段：畫面右邊＝素材比較前面（v513） */
  window.prVkDb=(c,t)=>vkDb(c,t);
  function vkDb(c,t){const v=c.vk;if(!v||!v.length)return 0;const m=srcT(c,t);if(m<=v[0].m)return v[0].db;if(m>=v[v.length-1].m)return v[v.length-1].db;for(let i=1;i<v.length;i++)if(m<=v[i].m){const a=v[i-1],b=v[i],f=(m-a.m)/Math.max(1e-6,b.m-a.m);return a.db+(b.db-a.db)*f;}return 0;}
  const gainAt=(c,t)=>{const d=vkDb(c,t);return d<=BOT+.01?0:Math.pow(10,d/20);};
  window.vkGain=gainAt;
  const _dk=duckK;duckK=function(c,t){const k=_dk.apply(this,arguments);return c&&c.vk&&c.vk.length?k*gainAt(c,t):k;};
  const _dc=duckCurve;duckCurve=function(c,s,e){if(!(c.vk&&c.vk.length))return _dc.apply(this,arguments);const n=Math.max(2,Math.ceil((e-s)*40)+1),a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=duckK(c,s+(e-s)*i/(n-1));return a;};
  const sorted=v=>v.slice().sort((a,b)=>a.m-b.m);
  function addPt(c,t,db){const m=srcT(c,t);const v=(c.vk||[]).filter(p=>Math.abs(p.m-m)>.02);v.push({m:+m.toFixed(3),db:+(db==null?vkDb(c,t):db).toFixed(1)});c.vk=sorted(v);}
  const audible=c=>c&&c.kind!=='text'&&c.kind!=='nest'&&hasSrc(c);
  reg('audio.volumeKey','音量關鍵影格（讓聲音在某個時間慢慢變大變小）','clip, action（add／remove／clear／list）, at（時間軸秒數，預設播放頭）, db（音量 dB，-40 到 6，0＝原本；-40＝無聲）',a=>{const c=cmdClip(a);if(!audible(c))throw new Error('這段沒有聲音');const act=a.action||'add',t=a.at!=null?+a.at:P.t;
    if(act==='list')return (c.vk||[]).filter(p=>{const x=lt(c,p);return x>=-1e-3&&x<=c.dur+1e-3;}).map(p=>({at:+(c.start+lt(c,p)).toFixed(3),db:p.db}));
    if(act==='clear'){c.vk=[];return 0;}
    if(act==='remove'){const m=srcT(c,t);const v=c.vk||[];if(!v.length)throw new Error('沒有音量點');let bi=0;v.forEach((p,i)=>{if(Math.abs(p.m-m)<Math.abs(v[bi].m-m))bi=i;});c.vk=v.filter((_,i)=>i!==bi);return c.vk.length;}
    if(t<c.start-1e-6||t>c.start+c.dur+1e-6)throw new Error('時間不在這段片段裡');addPt(c,t,a.db!=null?clamp(+a.db,BOT,TOP):null);return c.vk.length;});
  /* 時間軸畫線和點 */
  const _t=buildTL;buildTL=function(){_t.apply(this,arguments);for(const d of document.querySelectorAll('.clip')){const c=clipAt(+d.dataset.id);if(!c||!c.vk||!c.vk.length)continue;draw(d,c);}};
  function draw(d,c){d.querySelectorAll('.vkLine,.vkDot').forEach(x=>x.remove());const ns='http://www.w3.org/2000/svg',sv=document.createElementNS(ns,'svg');sv.setAttribute('class','vkLine');sv.setAttribute('viewBox','0 0 1000 100');sv.setAttribute('preserveAspectRatio','none');
    sv.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible';const pl=document.createElementNS(ns,'polyline');const X=t=>clamp(t/c.dur,0,1)*1000;
    let pts='0,'+yOf(vkDb(c,c.start)).toFixed(1)+' ';(c.rev?c.vk.slice().reverse():c.vk).forEach(p=>{const x=lt(c,p);if(x>=0&&x<=c.dur)pts+=X(x).toFixed(1)+','+yOf(p.db).toFixed(1)+' ';});pts+='1000,'+yOf(vkDb(c,c.start+c.dur)).toFixed(1);
    pl.setAttribute('points',pts);pl.setAttribute('vector-effect','non-scaling-stroke');pl.style.cssText='fill:none;stroke:#fff;stroke-width:1.5;opacity:.9';sv.append(pl);d.append(sv);
    c.vk.forEach((p,i)=>{const x=lt(c,p);if(x<-1e-6||x>c.dur+1e-6)return;const s=el('span','vkDot');s.dataset.i=i;s.title=p.db.toFixed(1)+' dB（上下拖改音量、左右拖改時間、點兩下刪掉）';s.style.cssText=`position:absolute;left:${x/c.dur*100}%;top:${yOf(p.db)}%;width:9px;height:9px;margin:-5px 0 0 -5px;border-radius:50%;background:#fff;border:1.5px solid #222;z-index:3;cursor:move`;d.append(s);});}
  document.addEventListener('pointerdown',e=>{const dot=e.target.closest&&e.target.closest('.vkDot');const cd=e.target.closest&&e.target.closest('.clip');if(!cd)return;const c=P.clips.find(k=>k.id===+cd.dataset.id);if(!c)return;
    if(dot){e.preventDefault();e.stopPropagation();const i=+dot.dataset.i;if(e.altKey){c.vk=c.vk.filter((_,j)=>j!==i);commit();return;}
      const r=cd.getBoundingClientRect(),v=c.vk.map(p=>({...p})),lo=i>0?v[i-1].m+.01:c.in,hi=i<v.length-1?v[i+1].m-.01:c.in+c.dur*(c.speed||1);let moved=false;
      const tip=el('div','vkTip');tip.style.cssText='position:fixed;z-index:99;background:#000c;color:#fff;font-size:11px;padding:2px 6px;border-radius:6px;pointer-events:none';document.body.append(tip);
      const mv=ev=>{moved=true;const fx=clamp((ev.clientX-r.left)/r.width,0,1),fy=(ev.clientY-r.top)/r.height*100;v[i].m=+clamp(srcT(c,c.start+fx*c.dur),lo,hi).toFixed(3);v[i].db=+dbOfY(ev.shiftKey?yOf(v[i].db):fy).toFixed(1);c.vk=v;draw(cd,c);tip.textContent=(v[i].db<=BOT+.01?'無聲':(v[i].db>0?'+':'')+v[i].db.toFixed(1)+' dB');tip.style.left=ev.clientX+12+'px';tip.style.top=ev.clientY-24+'px';};
      const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);tip.remove();if(moved)commit();};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);return;}
    if((e.ctrlKey||e.metaKey)&&audible(c)&&!e.target.closest('.hl,.hr')){e.preventDefault();e.stopPropagation();const r=cd.getBoundingClientRect(),t=c.start+clamp((e.clientX-r.left)/r.width,0,1)*c.dur;addPt(c,t,null);P.sel=c.id;commit();toast('已加音量點：上下拖改音量，點兩下刪掉');}},true);
  document.addEventListener('dblclick',e=>{const dot=e.target.closest&&e.target.closest('.vkDot');if(!dot)return;e.preventDefault();e.stopPropagation();const c=P.clips.find(k=>k.id===+dot.closest('.clip').dataset.id);if(!c)return;const i=+dot.dataset.i;c.vk=c.vk.filter((_,j)=>j!==i);commit();},true);
  /* 屬性面板：聲音段落 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!audible(c))return;const sec=[...document.querySelectorAll('#props .psec')].find(s=>(s.dataset.sec||'')==='聲音');if(!sec)return;
    const n=(c.vk||[]).length,box=el('div');box.style.cssText='display:flex;gap:4px;flex-wrap:wrap;margin:4px 0';
    const inC=P.t>=c.start&&P.t<=c.start+c.dur;
    box.append(uiBtn('在播放頭加音量點',()=>{if(!(P.t>=c.start&&P.t<=c.start+c.dur))return toast('播放頭要在這段片段上');addPt(c,P.t,null);commit();toast('已加音量點：在時間軸上下拖它改音量');}));
    if(n)box.append(uiBtn('清掉音量點（'+n+'）',()=>{c.vk=[];commit();}));
    const h=el('div','hint',n?'音量點 '+n+' 個：時間軸上白色的線，拖點改音量；Ctrl 點片段再加一點。':'要讓聲音在某處慢慢變大變小：Ctrl 點時間軸上的片段加點，或按下面的按鈕。');h.style.cssText='font-size:11px;color:var(--mut);margin-top:6px';
    sec.append(h,box);if(!inC)box.firstChild.title='播放頭要在這段片段上';};
  window.RABY_KEYS&&window.RABY_KEYS.push(['Ctrl＋點片段','加音量點（上下拖改音量）']);
})();
/* v78：入點／出點（I／O）：在尺上標一段範圍，匯出 MP4（快速匯出）和 GIF 時只匯出這段。P.io={a,b}，存進專案檔 */
function ioOn(){return!!(P.io&&P.io.b>P.io.a+.04&&P.ioUse!==false);}
function expR0(){return ioOn()?Math.max(0,P.io.a):0;}
function expLen(){return ioOn()?Math.max(.05,Math.min(total(),P.io.b)-expR0()):total();}
async function expAudio(o){const b=await expAudio0();return b&&window.prMaster&&!(o&&o.raw)?prMaster.apply(b):b;}/* v604 整片音量 */
async function expAudio0(){const R0=expR0(),L=expLen();const buf=await mixAudio(R0+L);if(!buf||!R0)return buf;const SR=buf.sampleRate,n=Math.max(1,Math.round(L*SR)),o=new AudioBuffer({length:n,numberOfChannels:buf.numberOfChannels,sampleRate:SR}),s0=Math.round(R0*SR);
  for(let ch=0;ch<buf.numberOfChannels;ch++)o.copyToChannel(buf.getChannelData(ch).subarray(s0,s0+n),ch);return o;}
(function(){
  const fmt=t=>{const m=Math.floor(t/60),s=t-m*60;return String(m).padStart(2,'0')+':'+s.toFixed(2).padStart(5,'0');};
  function setIO(k,t){const io={a:0,b:total(),...(P.io||{})};t=clamp(t,0,Math.max(total(),t));if(k==='a'){io.a=t;if(io.b<=t+.04)io.b=total()>t+.04?total():t+1;}else{io.b=t;if(io.a>=t-.04)io.a=0;}P.io=io;P.ioUse=true;drawRuler();}
  function clearIO(){P.io=null;drawRuler();}
  reg('range.set','設定入點／出點（匯出只匯出這段）','in（秒）, out（秒）, clear（true＝清掉）',a=>{if(a.clear){clearIO();return null;}if(a.in!=null)setIO('a',+a.in);if(a.out!=null)setIO('b',+a.out);return P.io;});
  const _dr=drawRuler;drawRuler=function(){_dr.apply(this,arguments);if(!P.io)return;const sc=$('#tlScroll'),W=sc.clientWidth,x0=sc.scrollLeft,c=ruler.getContext('2d'),xa=P.io.a*P.pps-x0,xb=P.io.b*P.pps-x0;if(xb<0||xa>W)return;
    c.save();c.fillStyle='rgba(80,160,255,.28)';c.fillRect(Math.max(0,xa),0,Math.min(W,xb)-Math.max(0,xa),26);c.strokeStyle='#5aa7ff';c.lineWidth=2;c.beginPath();
    if(xa>=0&&xa<=W){c.moveTo(xa+5,2);c.lineTo(xa+1,2);c.lineTo(xa+1,24);c.lineTo(xa+5,24);}if(xb>=0&&xb<=W){c.moveTo(xb-5,2);c.lineTo(xb-1,2);c.lineTo(xb-1,24);c.lineTo(xb-5,24);}c.stroke();c.restore();};
  $('#tlScroll').onscroll=drawRuler;
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable)return;if(document.querySelector('dialog[open]'))return;
    const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if(!mod&&!e.altKey&&!e.shiftKey&&(k==='i'||k==='o')){e.preventDefault();e.stopImmediatePropagation();setIO(k==='i'?'a':'b',P.t);toast((k==='i'?'入點 ':'出點 ')+fmt(P.t)+'：匯出時只匯出藍色範圍（Ctrl+Shift+X 清掉）');return;}
    if(mod&&e.shiftKey&&k==='x'){e.preventDefault();e.stopImmediatePropagation();clearIO();toast('已清掉入點出點，匯出會匯出整支');}},true);
  /* 匯出視窗：有範圍時顯示勾選 */
  const dx=$('#dExp'),row=document.createElement('div');row.className='row';row.id='eRangeRow';row.innerHTML='<label>範圍</label><label style="flex:1;display:flex;gap:6px;align-items:center;width:auto"><input type="checkbox" id="eRange" checked><span id="eRangeTx"></span></label>';
  const nm=$('#eName');if(nm&&nm.closest('.row'))nm.closest('.row').before(row);
  const upd=()=>{const has=!!(P.io&&P.io.b>P.io.a+.04);row.style.display=has?'':'none';if(has){$('#eRangeTx').textContent='只匯出入點到出點（'+fmt(P.io.a)+' – '+fmt(Math.min(total(),P.io.b))+'）';$('#eRange').checked=P.ioUse!==false;}
    const f=$('#eFmt').value;const ok=f==='fast'||f==='gif'||isPR(f);$('#eRange').disabled=!ok;if(has&&!ok)$('#eRangeTx').textContent='這個格式只能匯出整支（範圍只有 MP4 快速匯出、ProRes 和 GIF 有用）';};
  $('#eRange').onchange=()=>{P.ioUse=$('#eRange').checked;};
  new MutationObserver(()=>{if(dx.open)upd();}).observe(dx,{attributes:true,attributeFilter:['open']});$('#eFmt').addEventListener('change',upd);
  /* 錄影方式的格式不支援範圍：匯出整支 */
  const _se=startExport;startExport=async function(){const f=$('#eFmt').value;if(f!=='fast'&&f!=='gif'&&!isPR(f)&&ioOn()){const u=P.ioUse;P.ioUse=false;try{return await _se.apply(this,arguments);}finally{P.ioUse=u;}}return _se.apply(this,arguments);};
  window.RABY_KEYS&&window.RABY_KEYS.push(['I／O','入點／出點（匯出只匯出這段）'],['Ctrl+Shift+X','清掉入點出點']);
})();

/* v83：J／K／L 倍速（跟專業剪輯軟體一樣）：L 一直按＝1、2、4、8 倍往前，J＝倒著放 1、2、4、8 倍，K 停；按住 K 再按 J／L＝一格一格。 */
function shuttleTip(){const r=window.__rev?-(P.revK||1):(P.rate||1);toast(r===1?'播放':r<0?'倒著播放 ×'+(-r):'快轉 ×'+r);}
addEventListener('keyup',e=>{if((e.key||'').toLowerCase()==='k')window.__kDown=0;});
addEventListener('blur',()=>{window.__kDown=0;});
reg('play.speed','用倍速播放（J／K／L）','rate（-8 到 8，負數＝倒著放，0＝停）',a=>{const r=Math.max(-8,Math.min(8,Math.round(+a.rate||0)));pause();if(!r)return 0;
  if(r>0){play();P.rate=r;}else{P.revK=-r;window.__rev=setInterval(()=>{if(P.t<=0){pause();return;}seek(Math.max(0,P.t-(P.revK||1)/30));},33);$('#bPlay').textContent='暫停';}return r;});

/* v83：音量統一（像剪映的「音量統一」、Premiere 的「標準化」）：量每段實際用到那一段的響度（25 毫秒一格的 RMS，去掉安靜的格子再平均，
   跟 LUFS 的門檻做法類似，是約略值），把片段音量（c.vol，0-VMAX）調到目標；峰值不超過 -0.5 dB。專案裡有標記「人聲」的片段時，其他（音樂）放在人聲下面 10 dB。 */
function loudOf(c){const m=mediaOf(c);if(!m||!m.peaks)return null;const rm=m.rms||m.peaks.map(v=>v*.6),a=Math.max(0,Math.floor(c.in*40)),b=Math.min(rm.length,Math.ceil((c.in+c.dur*(c.speed||1))*40));
  if(b-a<4)return null;let e=[],pk=0;for(let i=a;i<b;i++){const v=rm[i];if(m.peaks[i]>pk)pk=m.peaks[i];if(v>0.00316)e.push(v*v);}if(!e.length)return{db:-99,pk};
  const mean=e.reduce((x,y)=>x+y,0)/e.length,g=e.filter(v=>v>mean*.1),m2=g.reduce((x,y)=>x+y,0)/(g.length||1);return{db:10*Math.log10(m2),pk};}
function normalizeAudio(list,target){const anyDlg=P.clips.some(k=>k.dlg);let done=0,capped=0,none=0,amb=0;const out=[];
  /* v587：影片原音只是現場的底噪（大小幾乎不變）、上面又有旁白或音樂時，不把它放大 */const steady=c=>{const m=mediaOf(c),r=m.rms||m.peaks,q=Array.from(r.slice(Math.floor(c.in*40),Math.ceil((c.in+c.dur*(c.speed||1))*40))).sort((x,y)=>x-y);return q.length>=20&&q[Math.floor(q.length*.9)]<2*q[Math.floor(q.length*.2)];},over=c=>P.clips.some(k=>k!==c&&k.kind!=='text'&&!k.mute&&(mediaOf(k)||{}).kind==='audio'&&k.start<c.start+c.dur&&c.start<k.start+k.dur);
  for(const c of list){const L=loudOf(c);if(!L||L.db<-90){none++;continue;}const isBed=anyDlg&&!c.dlg&&(c.duck&&c.duck.on||!/video/.test((mediaOf(c)||{}).kind||''));const tg=target-(isBed?10:0);
    let v=Math.pow(10,(tg-L.db)/20);if(L.pk>0)v=Math.min(v,.944/L.pk);if(v>1&&(mediaOf(c)||{}).kind==='video'&&over(c)&&steady(c)){amb++;continue;}if(v>VMAX){v=VMAX;capped++;}c.vol=Math.round(v*100)/100;done++;out.push({id:c.id,from:+L.db.toFixed(1),vol:c.vol});}
  return{done,capped,none,amb,out};}
reg('audio.normalize','音量統一：把聲音片段調到差不多一樣大聲','clips（"all"、"selected" 或 id 陣列，預設 all）, target（目標 dBFS，-14 大聲、-18 一般、-23 電視，預設 -18）',a=>{
  const ids=Array.isArray(a.clips)?a.clips.map(Number):null;const list=P.clips.filter(c=>c.kind!=='text'&&c.kind!=='nest'&&hasSrc(c)&&(mediaOf(c)||{}).kind!=='image'&&(ids?ids.includes(c.id):a.clips==='selected'?c.id===P.sel:true));
  if(!list.length)throw new Error('沒有可以調的聲音片段');const r=normalizeAudio(list,a.target!=null?+a.target:-18);commit();return r;});
(()=>{const _b=buildProps;buildProps=function(){_b.apply(this,arguments);const c=sel();if(!c||!hasSrc(c)||c.kind==='nest'||(mediaOf(c)||{}).kind==='image')return;const B=$('#props');const sec=B.querySelector('.psec[data-sec="聲音"]')||B;
    const tg=el('select');[['-14','大聲（短影音）'],['-18','一般'],['-23','小聲（電視標準）']].forEach(([v,n])=>{const o=el('option','',n);o.value=v;tg.append(o);});tg.value=localStorage.getItem('raby_pr_norm')||'-18';tg.onchange=()=>{localStorage.setItem('raby_pr_norm',tg.value);tg.blur();};
    const go=all=>{try{const r=runCmd('audio.normalize',{clips:all?'all':'selected',target:+tg.value});buildProps();toast(r.done?`已調整 ${r.done} 段的音量`+(r.capped?`，其中 ${r.capped} 段原本太小聲，最多只能放大 15 dB`:'')+(r.none?`（${r.none} 段沒有聲音或還在分析）`:'')+(r.amb?`。${r.amb} 段影片原音只是現場底噪，沒有放大`:'')+'。是約略響度，請再聽一次':'這些片段還在分析聲音或沒有聲音');}catch(e){toast(e.message);}};
    const row=uiRow('音量統一',tg);sec.append(row);sec.append(uiRow('',uiBtn('這段',()=>go(false)),uiBtn('全部片段',()=>go(true))));
    refreshProps&&refreshProps();};})();

/* v87：步驟記錄（F9／「步驟」按鈕，shared/history.js）：用 rabyHist.diff 猜這一步做了什麼，完全沒改到東西就不記。 */
(function(){
  const nm=c=>c.kind==='text'?(c.text||'字幕'):c.kind==='nest'?(c.name||'巢狀'):((mediaOf(c)||{}).name||'片段');
  const KEYS=[[c=>c.text,'改字'],[c=>JSON.stringify(c.rich||null),'單獨改幾個字'],[c=>[c.start,c.track],'移動'],[c=>[c.in,c.dur,c.speed,c.trimL,c.trimR],'剪輯長度'],[c=>JSON.stringify([c.kf||null,c.ek||null]),'關鍵影格'],[c=>[c.x,c.y,c.scale,c.rot,c.fit,c.cropL,c.cropR,c.cropT,c.cropB],'位置大小'],
    [c=>[c.vol,c.mute,JSON.stringify(c.ac||null),JSON.stringify(c.vk||null),JSON.stringify(c.duck||null),c.dlg,c.fadeIn,c.fadeOut],'聲音'],[c=>[c.br,c.ct,c.sa,c.tp,c.tn,c.hi,c.sh,JSON.stringify(c.hc||null),JSON.stringify(c.lut||null),JSON.stringify(c.f||null),JSON.stringify(c.hsl||null)],'調色'],[c=>[c.inT,c.outT,c.tr,c.trD],'轉場'],[c=>JSON.stringify(c),'修改']];
  function label(a,b){if(!a)return'開始';let t=window.rabyHist?rabyHist.diff(a.clips,b.clips,c=>c.id,nm,KEYS):'編輯';if(t)return t;
    if(a.w!==b.w||a.h!==b.h)return'改畫面比例';if(JSON.stringify(a.tracks)!==JSON.stringify(b.tracks))return'改軌道';if(JSON.stringify(a.markers||[])!==JSON.stringify(b.markers||[]))return'標記';return null;}
  const _c=commit;commit=function(){const prev=hist[hi];_c.apply(this,arguments);const h=hist[hi];if(!h)return;let lab;try{lab=label(prev,h);}catch(e){lab='編輯';}if(P._lbl){if(lab!==null)lab=P._lbl;P._lbl=null;}
    /* 標記、入出點等不在記錄裡的東西改了也算一步，所以只在連 sel 以外都一樣時才丟掉 */
    if(lab===null&&prev&&h!==prev&&h.sel===prev.sel){hist.pop();hi=hist.length-1;}else h.label=lab||'選取';window.rabyHist&&rabyHist.refresh();};
  const _r=restore;restore=function(){const v=_r.apply(this,arguments);window.rabyHist&&rabyHist.refresh();return v;};
  window.RABY_HIST={list:()=>{hist.forEach((h,i)=>{if(!h.label)h.label=i?'編輯':'開始';});return hist;},cur:()=>hi,go:i=>restore(i),max:100};
})();

/* v91：貼圖（像剪映的貼紙）：自己畫的 SVG 貼圖（箭頭、圈起來、星星、愛心、對話框、NEW、SALE、打勾、打叉、閃光、波浪底線、驚嘆號、HOT），
   可以換顏色。放進來是一般的圖片片段（PNG 透明背景），放在播放頭、找一條那段時間空著的影片軌（沒有就加一條），進場「彈出來」。 */
var STICKERS=[
 ['箭頭','#ffd400','<path d="M28 160C52 92 102 52 166 50" fill="none" stroke="C" stroke-width="16" stroke-linecap="round"/><path d="M128 26 170 50 134 84" fill="none" stroke="C" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>'],
 ['圈起來','#ff3b5c','<path d="M100 28C150 26 184 54 182 98 180 146 136 174 92 172 46 170 18 140 20 100 22 60 58 34 110 32 140 31 162 40 172 52" fill="none" stroke="C" stroke-width="10" stroke-linecap="round"/>'],
 ['星星','#ffd400','<path d="M100 14 124 72 186 76 138 116 154 178 100 144 46 178 62 116 14 76 76 72Z" fill="C" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>'],
 ['愛心','#ff3b6b','<path d="M100 176C40 132 14 104 14 70 14 42 36 22 62 22 80 22 92 32 100 46 108 32 120 22 138 22 164 22 186 42 186 70 186 104 160 132 100 176Z" fill="C" stroke="#fff" stroke-width="8"/>'],
 ['對話框','#ffffff','<path d="M30 30H170Q186 30 186 46V122Q186 138 170 138H86L50 172 58 138H30Q14 138 14 122V46Q14 30 30 30Z" fill="C" stroke="#1a1a1a" stroke-width="7" stroke-linejoin="round"/>'],
 ['NEW','#ff2d55','<path d="'+(()=>{let d='';for(let i=0;i<32;i++){const a=i/32*Math.PI*2,r=i%2?74:92;d+=(i?'L':'M')+(100+r*Math.cos(a)).toFixed(1)+' '+(100+r*Math.sin(a)).toFixed(1);}return d+'Z';})()+'" fill="C"/><text x="100" y="116" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="46" fill="#fff">NEW</text>'],
 ['SALE','#ffd400','<path d="M24 64 64 24H176V176H64L24 136Z" fill="C" stroke="#1a1a1a" stroke-width="6" stroke-linejoin="round"/><circle cx="56" cy="100" r="10" fill="#1a1a1a"/><text x="120" y="116" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="40" fill="#1a1a1a">SALE</text>'],
 ['打勾','#21c26b','<path d="M32 104 78 150 170 48" fill="none" stroke="C" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>'],
 ['打叉','#ff3b3b','<path d="M44 44 156 156M156 44 44 156" fill="none" stroke="C" stroke-width="26" stroke-linecap="round"/>'],
 ['閃光','#ffe14d','<path d="M88 18Q96 82 160 90 96 98 88 162 80 98 16 90 80 82 88 18Z" fill="C"/><path d="M156 116Q160 144 186 148 160 152 156 180 152 152 126 148 152 144 156 116Z" fill="C"/><path d="M150 16Q153 38 172 41 153 44 150 66 147 44 128 41 147 38 150 16Z" fill="C"/>'],
 ['波浪底線','#ff8a00','<path d="M14 110Q36 82 58 110T102 110T146 110T190 110" fill="none" stroke="C" stroke-width="14" stroke-linecap="round"/>'],
 ['驚嘆號','#ff3b3b','<circle cx="100" cy="100" r="86" fill="C"/><path d="M100 46V112" stroke="#fff" stroke-width="22" stroke-linecap="round"/><circle cx="100" cy="146" r="13" fill="#fff"/>'],
 ['HOT','#ff4d00','<rect x="18" y="56" width="164" height="88" rx="44" fill="C"/><text x="100" y="118" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="50" fill="#fff">HOT</text>']];
function stickerSvg(name,color){const s=STICKERS.find(x=>x[0]===name);if(!s)throw new Error('沒有這個貼圖：'+name);const c=/^#[0-9a-f]{6}$/i.test(color||'')?color:s[1];return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="600" height="600">'+s[2].replace(/"C"/g,'"'+c+'"')+'</svg>';}
async function stickerFile(name,color){const svg=stickerSvg(name,color),im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await im.decode();const cv=document.createElement('canvas');cv.width=cv.height=600;cv.getContext('2d').drawImage(im,0,0,600,600);
  const blob=await new Promise(r=>cv.toBlob(r,'image/png'));return new File([blob],'貼圖_'+name+(color?'_'+String(color).replace('#',''):'')+'.png',{type:'image/png'});}
async function addSticker(a){a=a||{};const name=a.name||'箭頭',at=a.at!=null?numv(a.at,0,7200,P.t):P.t,d=numv(a.dur,.3,60,2);const f=await stickerFile(name,a.color);
  let m=P.media.find(x=>x.name===f.name&&x.kind==='image'&&!x.missing);if(!m){await importMedia([f]);m=P.media.filter(x=>x.name===f.name&&x.kind==='image').pop();}if(!m)throw new Error('貼圖做不出來');
  const vs=TRACKS.filter(t=>t.kind==='v'&&!t.lock);const free=t=>!P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3);let tr=vs.find(t=>t.id!=='V1'&&free(t));if(!tr){tr=addTrack('v');}
  const c=mkClip(m,tr.id,at);c.dur=d;c.fit='contain';c.scale=a.scale!=null?numv(a.scale,.05,4,.35):.35;c.x=a.x!=null?numv(a.x,-100,100,0):0;c.y=a.y!=null?numv(a.y,-100,100,0):0;c.inT='pop';c.outT='fade';c.fadeOut=.2;
  P.clips.push(c);P.sel=c.id;P.noWelcome=true;commit();buildTL&&buildTL();return c.id;}
reg('sticker.add','加貼圖（箭頭、圈起來、星星、NEW…，可換顏色）','name（'+STICKERS.map(s=>s[0]).join('、')+'）, color（#rrggbb）, at（秒，預設播放頭）, dur（秒，預設 2）, scale（0.05-4，預設 0.35）, x, y（位移百分比）',a=>addSticker(a));
reg('sticker.list','列出可以用的貼圖','',()=>STICKERS.map(s=>({name:s[0],color:s[1]})));
(function(){
  function openPanel(btn){document.querySelector('.stkPan')?.remove();const pan=el('div','stkPan');const r=btn.getBoundingClientRect();
    pan.style.cssText=`position:fixed;left:${Math.min(innerWidth-330,r.left)}px;bottom:${innerHeight-r.top+6}px;z-index:90;width:320px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:10px;font-size:13px`;
    const top=el('div');top.style.cssText='display:flex;align-items:center;gap:8px;margin-bottom:8px';const t=el('b','','貼圖');t.style.flex='1';const col=el('input');col.type='color';col.value=localStorage.getItem('raby_pr_stkc')||'#ffd400';const use=el('input');use.type='checkbox';use.checked=localStorage.getItem('raby_pr_stku')==='1';
    const ul=el('label');ul.style.cssText='display:flex;gap:4px;align-items:center;font-size:12px';ul.append(use,document.createTextNode('用這個顏色'));const x=el('button','','✕');x.onclick=()=>pan.remove();top.append(t,ul,col,x);
    const g=el('div');g.style.cssText='display:grid;grid-template-columns:repeat(5,1fr);gap:6px';
    const paint=()=>{g.textContent='';STICKERS.forEach(s=>{const b=el('button');b.title=s[0];b.style.cssText='padding:4px;aspect-ratio:1;background:#0003;border-radius:8px';const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(stickerSvg(s[0],use.checked?col.value:null));im.style.cssText='width:100%;height:100%;display:block';b.append(im);
      b.onclick=async()=>{try{await addSticker({name:s[0],color:use.checked?col.value:null});toast('已加貼圖「'+s[0]+'」在 '+tcStr(P.t)+'，可以拖位置、改大小，進場會彈出來');}catch(e){toast(e.message);}};g.append(b);});};
    col.oninput=()=>{localStorage.setItem('raby_pr_stkc',col.value);if(!use.checked){use.checked=true;localStorage.setItem('raby_pr_stku','1');}paint();};use.onchange=()=>{localStorage.setItem('raby_pr_stku',use.checked?'1':'0');paint();};
    const tip=el('div','','點一下放在播放頭（自己找空的影片軌）。放進來後跟圖片一樣可以縮放、移動、加特效。');tip.style.cssText='font-size:11px;color:var(--mut,#999);margin-top:8px';
    pan.append(top,g,tip);document.body.append(pan);paint();setTimeout(()=>{const off=e=>{if(!pan.contains(e.target)&&e.target!==btn){pan.remove();removeEventListener('pointerdown',off,true);}};addEventListener('pointerdown',off,true);},0);}
  const sh=$('#bMarker')||$('#bShot');if(sh){const b=el('button',sh.className,'貼圖');b.id='bSticker';b.title='加貼圖：箭頭、圈起來、星星、NEW…';b.onclick=()=>openPanel(b);sh.after(b);}
})();
/* v95：變速曲線（像剪映「曲線變速」、Premiere 時間重新對應的效果）。做法：把片段照素材長度切成 N 小段，每段用曲線在那裡的速度（0.25-4x），
   所以預覽、聲音、匯出、轉場都用原本的機制；同一條軌道後面的片段自動往後／往前推。每段記 ramp:{g,base,name}，「取消變速」會併回一段。 */
(function(){
  const RAMPS={'蒙太奇':[[0,2.5],[.3,2.5],[.45,.4],[.6,.4],[.75,2.5],[1,2.5]],'英雄時刻':[[0,1],[.35,1],[.45,.3],[.65,.3],[.75,1],[1,1]],'子彈時間':[[0,1.5],[.25,1.5],[.35,.25],[.75,.25],[.85,1.5],[1,1.5]],
    '閃進':[[0,4],[.25,2],[.45,1],[1,1]],'閃出':[[0,1],[.55,1],[.75,2],[1,4]],'越來越快':[[0,.5],[1,3]],'越來越慢':[[0,3],[1,.5]]};
  const sm=x=>x*x*(3-2*x);
  function curveAt(pts,u){if(u<=pts[0][0])return pts[0][1];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(u<=b[0]){const k=b[0]>a[0]?sm((u-a[0])/(b[0]-a[0])):1;return Math.exp(Math.log(a[1])+(Math.log(b[1])-Math.log(a[1]))*k);}}return pts[pts.length-1][1];}
  const segsOf=c=>c.ramp?P.clips.filter(k=>k.ramp&&k.ramp.g===c.ramp.g).sort((a,b)=>a.start-b.start):[c];
  function shiftAfter(track,e0,d,skip){P.clips.forEach(k=>{if(!skip.has(k)&&k.track===track&&k.start>=e0-1e-4)k.start=Math.max(0,k.start+d);});}
  function unramp(c){const g=segsOf(c);if(g.length<2&&!c.ramp)return c;const f=g[0],l=g[g.length-1],base=(f.ramp&&f.ramp.base)||1,span=l.in+l.dur*l.speed-f.in,e0=l.start+l.dur;
    const n=f;n.speed=base;n.dur=span/base;n.fadeOut=l.fadeOut;n.outT=l.outT;delete n.ramp;const set=new Set(g);P.clips=P.clips.filter(k=>k===n||!set.has(k));shiftAfter(n.track,e0,n.start+n.dur-e0,new Set([n]));return n;}
  function speedRamp(c,name,opt={}){if(!c)throw new Error('先點選一段影片');if(!hasSrc(c)||c.kind==='nest')throw new Error('只有影片、聲音片段可以變速');if(c.nest)throw new Error('巢狀裡面的片段要先打開巢狀外面做');if(trackLocked(c))throw new Error('這條軌道鎖住了');
    c=unramp(c);const e1=c.start+c.dur;if(name==='none'||!name){if(c.vr){prVr.set(c,null);shiftAfter(c.track,e1,c.start+c.dur-e1,new Set([c]));}return{segments:1,dur:c.dur};}if(c.rev)throw new Error('倒轉的片段不能加變速曲線（先取消倒轉）');if(c.remix)throw new Error('音樂自動配長度的片段不能加變速曲線');const pts=Array.isArray(name)?name:RAMPS[name];if(!pts)throw new Error('沒有這種變速：'+name+'（可用：'+Object.keys(RAMPS).join('、')+'）');
    if(!opt.segments){/* v514：整段一條連續的曲線，不切段 */prVr.set(c,pts,Array.isArray(name)?opt.label||'自訂':name);shiftAfter(c.track,e1,c.start+c.dur-e1,new Set([c]));return{dur:c.dur,avg:+c.speed.toFixed(3)};}
    const base=c.speed||1,span=c.dur*base,N=Math.max(4,Math.min(24,Math.round(opt.segments||Math.min(16,Math.max(6,span/0.25))))),e0=c.start+c.dur,g=Date.now()%1e9+Math.floor(Math.random()*1e3),hadKf=!!(c.kf&&c.kf.length||c.ek);
    let t=c.start;const out=[];for(let i=0;i<N;i++){const n=i?cpClip(c):c;if(i)n.id=uid++;const s=Math.max(.25,Math.min(4,Math.round(base*curveAt(pts,(i+.5)/N)*100)/100));
      n.in=c.in+span*i/N;n.speed=s;n.dur=(span/N)/s;n.start=t;t+=n.dur;n.ramp={g,base,name:Array.isArray(name)?'自訂':name};delete n.kf;delete n.ek;
      if(i){n.fadeIn=0;n.tr=null;}if(i<N-1){n.fadeOut=0;}out.push(n);}
    const fo=c.fadeOut;out.forEach((n,i)=>{if(i<N-1)n.fadeOut=0;});out[N-1].fadeOut=fo;
    const idx=P.clips.indexOf(c);P.clips.splice(idx+1,0,...out.slice(1));shiftAfter(c.track,e0,t-e0,new Set(out));return{segments:N,dur:t-out[0].start,droppedKf:hadKf};}
  window.speedRamp=speedRamp;
  reg('clip.speedRamp','變速曲線（蒙太奇、英雄時刻、子彈時間、閃進、閃出、越來越快、越來越慢；none＝取消）','clip, preset（名稱或 none）, points（自訂 [[位置0-1,倍速]…]）, segments（舊做法：切成幾段 4-24）',a=>speedRamp(cmdClip(a),a.points||a.preset,a));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||!hasSrc(c)||c.kind==='nest'||c.nest)return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='時間');if(!sec)return;
    const opts=[['none',c.ramp||c.vr?'取消變速曲線':'不用']].concat(Object.keys(RAMPS).map(k=>[k,k]));
    const s=uiSelect(()=>c.ramp?c.ramp.name:c.vr?c.vrn||'自訂':'none',v=>{try{if(v==='自訂'){if(!c.vr)speedRamp(c,[[0,1],[.5,1],[1,1]]);}else{const r=speedRamp(c,v);P._lbl=v==='none'?'取消變速曲線':'變速曲線：'+v;toast(v==='none'?'已取消變速曲線':'已套用「'+v+'」，總長 '+R(r.dur)+' 秒');}setTimeout(buildProps,0);}catch(e){toast(e.message);}},opts.concat([['自訂','自己拉曲線']]));
    s.title='快慢連續變化，聲音也跟著變速';sec.append(uiRow('變速曲線',s));if(c.vr)sec.append(prVr.editor(c,pts=>{try{const e1=c.start+c.dur;prVr.set(c,pts.map(q=>[q[0],q[1]/(c.vrb||1)]),'自訂');shiftAfter(c.track,e1,c.start+c.dur-e1,new Set([c]));P._lbl='改變速曲線';commit();buildProps();}catch(e){toast(e.message);}}));
    if(c.ramp){const n=segsOf(c).length;sec.append(uiRow('',el('div','hint','這段是「'+c.ramp.name+'」變速的一部分（共 '+n+' 小段），改速度請用上面的變速曲線')));}};
})();
/* v104：自動切場景（像專業剪輯軟體的「場景偵測」）：把一支已經剪好的影片，在換鏡頭的地方自動切開。
   做法：隱藏的 video 用 4 倍速播一遍（requestVideoFrameCallback 每格取樣；不支援時改成每 0.1 秒跳一次），每格縮成 64×36 算亮度差＋直方圖差，
   跟前後 1 秒的中位數比，明顯跳一下（而且超過門檻）的地方就是換鏡頭，至少隔 0.5 秒。不是 AI：淡入淡出、很慢的轉場可能抓不到；閃光可能多切一刀（可 Ctrl+Z）。 */
(function(){
  async function sceneScan(c,o={}){const m=mediaOf(c);if(!m||m.kind!=='video')throw new Error('先選一段影片');const a=c.in,b=Math.min(m.dur||1e9,c.in+c.dur*c.speed);
    const v=window.rabyVid?rabyVid.el({w:128}):document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.url;
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),20000);});
    const W=64,H=36,k=document.createElement('canvas');k.width=W;k.height=H;const x=k.getContext('2d',{willReadFrequently:true});let prev=null,ph=null;const out=[];
    const sample=t=>{x.drawImage(v,0,0,W,H);const d=x.getImageData(0,0,W,H).data,lum=new Float32Array(W*H),hist=new Float32Array(16);for(let i=0,j=0;i<d.length;i+=4,j++){const L=.299*d[i]+.587*d[i+1]+.114*d[i+2];lum[j]=L;hist[Math.min(15,L>>4)]++;}
      if(prev){let s=0;for(let j=0;j<lum.length;j++)s+=Math.abs(lum[j]-prev[j]);let hd=0;for(let q=0;q<16;q++)hd+=Math.abs(hist[q]-ph[q]);out.push({t,d:.5*s/lum.length/255+.5*hd/(2*lum.length)});}prev=lum;ph=hist;};
    await new Promise(res=>{v.onseeked=res;v.currentTime=a;setTimeout(res,4000);});
    if(v.requestVideoFrameCallback&&!o.seek){await new Promise((res)=>{let done=false;const fin=()=>{if(done)return;done=true;v.pause();res();};
        const cb=(now,meta)=>{const t=meta.mediaTime;if(t>=b-.01){fin();return;}sample(t);if(o.onProgress)o.onProgress((t-a)/(b-a));v.requestVideoFrameCallback(cb);};v.requestVideoFrameCallback(cb);v.onended=fin;
        v.playbackRate=Math.min(4,o.rate||4);v.play().catch(()=>fin());setTimeout(fin,((b-a)/2+20)*1000);});}
    if(out.length<(b-a)*2){out.length=0;prev=null;for(let t=a;t<b-.05;t+=.1){await new Promise(res=>{v.onseeked=res;v.currentTime=t;setTimeout(res,2000);});sample(t);if(o.onProgress)o.onProgress((t-a)/(b-a));}}
    const sens=clamp(o.sens==null?50:+o.sens,0,100),thr=.16-sens*.0011,cuts=[];
    for(let i=0;i<out.length;i++){const p=out[i],win=out.filter(q=>Math.abs(q.t-p.t)<=1&&q!==p).map(q=>q.d).sort((u,w)=>u-w),med=win.length?win[win.length>>1]:0;
      if(p.d>thr&&p.d>med*3+.02&&(!out[i+1]||p.d>=out[i+1].d)&&(!out[i-1]||p.d>out[i-1].d)){if(!cuts.length||p.t-cuts[cuts.length-1]>=.5)cuts.push(p.t);}}
    /* 4 倍速取樣會晚幾格：在每個切點前 0.3 秒一格一格跳，找第一張「變了」的畫面 */
    const fps=m.fps||30,refined=[];for(const t of cuts){let pv=null,ph2=null,best=t,bd=0;const grab=async tt=>{await new Promise(res=>{v.onseeked=res;v.currentTime=tt;setTimeout(res,1500);});x.drawImage(v,0,0,W,H);return x.getImageData(0,0,W,H).data;};
      for(let f0=Math.floor(Math.max(a,t-.3)*fps),fi=f0;fi<=Math.ceil((t+.02)*fps);fi++){const d=await grab((fi+.5)/fps);if(pv){let s2=0;for(let i=0;i<d.length;i+=4)s2+=Math.abs(d[i]-pv[i])+Math.abs(d[i+1]-pv[i+1])+Math.abs(d[i+2]-pv[i+2]);if(s2>bd){bd=s2;best=fi/fps;}}pv=d;}refined.push(best);}
    v.removeAttribute('src');v.load();
    return refined.filter(t=>t>a+.2&&t<b-.2);}
  async function sceneSplit(c,o={}){if(!c)throw new Error('先選一段影片');if(trackLocked(c))throw new Error('這條軌道鎖住了');if(c.nest||c.kind==='nest')throw new Error('巢狀裡的片段不能自動切');
    const cuts=await sceneScan(c,o);const tl=cuts.map(mt=>c.start+(mt-c.in)/c.speed).sort((u,w)=>w-u);if(o.dry)return tl;
    for(const t of tl)CMDS['clip.split'].run({clip:c.id,at:t});return tl;}
  reg('clip.sceneSplit','自動切場景：在換鏡頭的地方把影片切開','clip, sens（靈敏度 0-100，預設 50）, dry（true＝只找不切）',async a=>{const tl=await sceneSplit(cmdClip(a),a);if(!a.dry&&tl.length)commit();return tl.map(t=>Math.round(t*100)/100);});
  window.sceneSplit=sceneSplit;
  async function ui(){const c=sel();if(!c||(mediaOf(c)||{}).kind!=='video')return toast('先點選一段影片');pause&&pause();let last=0;const t0=toast('正在找換鏡頭的地方…');
    try{const tl=await sceneSplit(c,{onProgress:p=>{const n=Math.round(p*100);if(n-last>=10){last=n;toast('正在找換鏡頭的地方… '+n+'%');}}});if(tl.length){commit();toast('切成 '+(tl.length+1)+' 段（換鏡頭 '+tl.length+' 處），不對可以按 Ctrl+Z');}else toast('沒有找到明顯換鏡頭的地方');}catch(e){toast(e.message);}}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||(mediaOf(c)||{}).kind!=='video'||c.nest)return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='時間');if(!sec)return;
    const b=uiBtn('自動切場景',ui);b.id='bScene';b.title='一支已經剪好的影片，在換鏡頭的地方自動切成很多段（不是 AI，淡入淡出可能抓不到）';sec.append(uiRow('',b));};
})();

/* v110：聲音交叉淡化（像專業剪輯軟體的「固定功率」聲音轉場）：片段 `c.axf`（秒）＝跟同一條軌道「緊接在前面」那段交叉淡化。
   匯出（mixAudio）時 `xfInfo()`：前一段往後多播 h 秒、這段往前多播 h 秒（h＝axf/2，受兩邊素材多出來的長度限制），重疊的地方用 sin／cos 曲線（加起來音量不變）；
   素材沒有多的就在接點各自淡出淡入。預覽沒辦法多播素材以外的部分，所以只在接點前後做音量曲線（近似）。Ctrl+Shift+D＝替選取片段兩端加 0.5 秒。 */
(function(){
  const EPS=.03;
  function trk(c){return P.clips.filter(k=>k.track===c.track&&k.id!==c.id&&k.kind!=='text'&&k.kind!=='nest'&&(k.nest||null)===(c.nest||null));}
  function prevOf(c){return trk(c).find(k=>Math.abs(k.start+k.dur-c.start)<EPS)||null;}
  function nextOf(c){return trk(c).find(k=>Math.abs(c.start+c.dur-k.start)<EPS)||null;}
  window.axfPrev=prevOf;window.axfNext=nextOf;
  function mdur(c){const m=mediaOf(c);return m&&m.dur?m.dur:0;}
  /* A 在前、B 在後：可以多播的秒數 */
  function pairH(A,B){const want=(+B.axf||0)/2;if(!(want>0))return 0;const tailA=(mdur(A)-(A.in+A.dur*A.speed))/A.speed,headB=B.in/B.speed;return Math.max(0,Math.min(want,tailA,headB));}
  window.xfInfo=function(c0,c,bufDur){const A=prevOf(c0),N=nextOf(c0),inX=A&&c0.axf>0?(+c0.axf):0,outX=N&&N.axf>0?(+N.axf):0;if(!inX&&!outX)return null;
    const pre=inX?pairH(A,c0):0,post=outX?pairH(c0,N):0;const cc={...c,start:c.start-pre,in:c.in-pre*c.speed,dur:c.dur+pre+post,fadeIn:inX?0:c.fadeIn,fadeOut:outX?0:c.fadeOut};
    if(cc.in<0){cc.start-=cc.in/c.speed;cc.dur+=cc.in/c.speed;cc.in=0;}
    const s=cc.start,e=cc.start+cc.dur,n=Math.max(2,Math.ceil((e-s)*200)),cv=new Float32Array(n),j0=c0.start,j1=c0.start+c0.dur;
    for(let i=0;i<n;i++){const t=s+(e-s)*i/(n-1);let g=1;
      if(inX){if(pre>.005){const x=(t-(j0-pre))/(2*pre);if(x<1)g*=Math.sin(Math.PI/2*Math.max(0,x));}else{const x=(t-j0)/(inX/2);if(x<1)g*=Math.sin(Math.PI/2*Math.max(0,x));}}
      if(outX){if(post>.005){const x=((j1+post)-t)/(2*post);if(x<1)g*=Math.sin(Math.PI/2*Math.max(0,x));}else{const x=(j1-t)/(outX/2);if(x<1)g*=Math.sin(Math.PI/2*Math.max(0,x));}}
      cv[i]=g;}
    return{c:cc,curve:cv,pre,post};};
  /* 預覽：接點前後的音量（素材外的部分播不到，近似） */
  function xfPrev(c,t){let g=1;if(c.axf>0&&prevOf(c)){const h=c.axf/2,x=(t-c.start)/h;if(x<1)g*=Math.sin(Math.PI/2*(.5+.5*Math.max(0,x)));}const N=nextOf(c);if(N&&N.axf>0){const h=N.axf/2,x=(c.start+c.dur-t)/h;if(x<1)g*=Math.sin(Math.PI/2*(.5+.5*Math.max(0,x)));}return g;}
  const _dk=duckK;duckK=function(c,t){const k=_dk.apply(this,arguments);return c&&!exporting&&(c.axf>0||P.clips.some(n=>n.axf>0))?k*xfPrev(c,t):k;};window.duckK=duckK;
  function setX(c,sec){c.axf=sec>0?+sec:0;if(!c.axf)delete c.axf;}
  reg('audio.crossfade','聲音交叉淡化：跟同一條軌道緊接在前面（或後面）的那段聲音慢慢交接','clip（預設選取的）, dur（秒，0＝拿掉，預設 0.5）, side（in＝跟前一段、out＝跟後一段、both＝兩邊，預設 both）',a=>{
    const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c||!hasSrc(c))throw new Error('先選一段有聲音的片段');const d=a.dur==null?.5:clamp(+a.dur,0,4),side=a.side||'both';let n=0;
    if(side!=='out'){const A=prevOf(c);if(A){setX(c,d);n++;}}if(side!=='in'){const N=nextOf(c);if(N&&hasSrc(N)){setX(N,d);n++;}}
    if(!n)throw new Error('這段前後沒有緊接著的片段（中間有空隙就不能交叉淡化）');return{done:n,dur:d};});
  addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&rabyKey(e)==='d'){e.preventDefault();e.stopImmediatePropagation();
      try{let o={dur:.5};const s0=sel();if(!s0||!hasSrc(s0)||!prevOf(s0)&&!(nextOf(s0)&&hasSrc(nextOf(s0)))){/* v582：沒選或選的旁邊沒接東西，就用播放頭 1 秒內最近的聲音接縫 */const J=P.clips.filter(c=>hasSrc(c)&&!trackLocked(c)&&prevOf(c)&&hasSrc(prevOf(c))&&Math.abs(c.start-P.t)<=1).sort((a,b)=>Math.abs(a.start-P.t)-Math.abs(b.start-P.t))[0];if(!J)throw new Error('把播放頭移到兩段聲音的接縫旁邊，再按一次');o={clip:J.id,dur:.5,side:'in'};}const r=runCmd('audio.crossfade',o);commit();buildProps();toast('已加 '+r.done+' 個聲音交叉淡化（0.5 秒）');}catch(er){toast(er.message);}}},true);
  const _b=buildProps;buildProps=function(){_b.apply(this,arguments);const c=sel();if(!c||!hasSrc(c)||c.kind==='nest')return;const B=$('#props');const sec=B.querySelector('.psec[data-sec="聲音"]');if(!sec)return;
    const A=prevOf(c),N=nextOf(c);if(!A&&!N)return;const optOf=k=>{const v=+(k&&k.axf||0),o=[['0','不要'],['0.25','0.25 秒'],['0.5','0.5 秒'],['1','1 秒'],['2','2 秒']];if(!o.some(x=>+x[0]===v))o.splice(1,0,[String(v),v+' 秒'+(v<.1?'（接起來不會咔一聲）':'')]);return o;};
    if(A)sec.append(uiRow('跟前一段',uiSelect(()=>String(c.axf||0),v=>{setX(c,+v);},optOf(c))));
    if(N&&hasSrc(N))sec.append(uiRow('跟後一段',uiSelect(()=>String(N.axf||0),v=>{setX(N,+v);setTimeout(()=>{commit();buildTL&&buildTL();},0);},optOf(N))));
    const h=el('div','hint','交叉淡化：兩段聲音慢慢交接，不會「咔」一下（Ctrl+Shift+D）。匯出時會用到素材多出來的部分；預覽是近似的。');sec.append(h);};
  /* 時間軸：接點畫一個小 X */
  const _t=buildTL;buildTL=function(){_t.apply(this,arguments);for(const d of document.querySelectorAll('.clip')){const c=clipAt(+d.dataset.id);if(!c||!(c.axf>0)||!prevOf(c))continue;const m=el('span','axfMark');m.title='聲音交叉淡化 '+c.axf+' 秒';m.style.cssText=`position:absolute;left:${-c.axf/2*P.pps}px;width:${c.axf*P.pps}px;top:0;bottom:0;pointer-events:none;background:linear-gradient(to top right,transparent 46%,rgba(255,220,90,.9) 48%,rgba(255,220,90,.9) 52%,transparent 54%),linear-gradient(to bottom right,transparent 46%,rgba(255,220,90,.9) 48%,rgba(255,220,90,.9) 52%,transparent 54%);z-index:3`;d.style.overflow='visible';d.append(m);}};
  window.RABY_KEYS&&window.RABY_KEYS.push(['Ctrl+Shift+D','聲音交叉淡化（選取片段兩端）']);
})();
/* v116 調整圖層（像 Premiere 的調整圖層）：一段放在上面軌道的「空白片段」，它的調色、LUT、特效、透明度、淡入淡出會套用到下面所有軌道畫好的畫面。
   做法：素材是一張叫「調整圖層.png」的透明小圖（存檔、自動存檔、復原都跟一般圖片一樣），畫的時候不用那張圖，改拿「目前畫布」當來源，
   用原本的 renderClip 畫回去（所以所有片段設定都能用）。在巢狀裡面不作用。 */
const ADJ_NAME='調整圖層.png';
const isAdjClip=c=>!!c&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).name===ADJ_NAME;
(function(){
  let snap=null;
  const _dv=drawVisual;drawVisual=function(c,sp){if(!isAdjClip(c))return _dv.apply(this,arguments);
    const W=cv.width,H=cv.height;if(!snap)snap=document.createElement('canvas');if(snap.width!==W||snap.height!==H){snap.width=W;snap.height=H;}
    const s=snap.getContext('2d');s.clearRect(0,0,W,H);s.drawImage(cv,0,0);
    const keep={fit:c.fit};c.fit='cover';try{renderClip(ctx,P.w,P.h,c,snap,W,H,P.t,sp);}finally{c.fit=keep.fit;}};
  async function adjFile(){const c=document.createElement('canvas');c.width=16;c.height=9;const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],ADJ_NAME,{type:'image/png'});}
  async function addAdj(a){a=a||{};const at=a.at!=null?numv(a.at,0,7200,P.t):P.t,end=total(),d=a.dur!=null?numv(a.dur,.2,7200,5):Math.max(1,(end>at+.5?end-at:5));
    let m=P.media.find(x=>x.name===ADJ_NAME&&x.kind==='image'&&!x.missing);if(!m){await importMedia([await adjFile()]);m=P.media.filter(x=>x.name===ADJ_NAME&&x.kind==='image').pop();}if(!m)throw new Error('調整圖層做不出來');
    const vs=TRACKS.filter(t=>t.kind==='v'&&!t.lock);const free=t=>!P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3);
    /* 要在所有有東西的影片軌上面：從最上面那條有東西的軌道再往上找空的 */
    const up=vTracksUp().map(t=>t.id),used=up.filter(id=>P.clips.some(c=>c.track===id&&!c.nest&&c.start<at+d&&c.start+c.dur>at));const top=used.length?Math.max(...used.map(id=>up.indexOf(id))):-1;
    let tr=up.slice(top+1).map(id=>TRACKS.find(t=>t.id===id)).find(t=>t&&t.kind==='v'&&!t.lock&&free(t));if(!tr)tr=addTrack('v');
    const c=mkClip(m,tr.id,at);c.dur=d;c.fit='cover';
    if(a.lut)c.lut=a.lut;if(a.f)c.f={...c.f,...a.f};
    P.clips.push(c);P.sel=c.id;P.noWelcome=true;commit();buildTL&&buildTL();buildProps&&buildProps();return c.id;}
  window.addAdjLayer=addAdj;
  reg('clip.adjustLayer','加調整圖層（這段時間下面所有軌道一起調色、套 LUT、加特效）','at（秒，預設播放頭）, dur（秒，預設到影片結尾）',a=>addAdj(a));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!isAdjClip(c))return;const B=$('#props'),h=B.querySelector('h4');if(h)h.textContent='調整圖層';const bn=$('#bNest');if(bn)bn.remove();
    const t=el('p','','這一段會把「下面所有軌道」在這段時間的畫面一起調：用下面的調色、LUT、特效、透明度（透明度＝效果強度），淡入淡出也可以。拉長、移動就改變作用的時間。');t.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 8px;line-height:1.5';
    if(h)h.after(t);else B.prepend(t);};
  const sh=$('#bSticker')||$('#bMarker');if(sh){const b=el('button',sh.className,'調整圖層');b.id='bAdjL';b.title='加調整圖層：這段時間下面所有軌道一起調色、套 LUT、加特效';b.onclick=()=>addAdj({}).catch(e=>toast(e.message));sh.after(b);}
  /* 時間軸上顯示成「◐ 調整圖層」 */
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);if(!isAdjClip(c))return;d.classList.add('adjL');if(d.firstChild&&d.firstChild.nodeType===3)d.firstChild.nodeValue='◐ 調整圖層';d.style.background='repeating-linear-gradient(135deg,#6b5bd6 0 8px,#5a4bc4 8px 16px)';});return r;};
})();
/* v121 示波器（調色用，像專業剪輯軟體的波形圖／向量圖／直方圖）：從預覽畫面縮到 256 寬取樣，每 0.2 秒更新一次（只在打開時算）。
   波形：橫軸＝畫面左到右、直軸＝亮度 0-100（可切 RGB 三色並排）；向量圖：顏色的色相／濃度（中心＝灰，膚色線在左上 123°）；直方圖：紅綠藍＋亮度。
   調色工作區預設打開，開關記在 localStorage raby_pr_scopes。 */
(function(){
  const MODES=[['wave','波形'],['parade','RGB 波形'],['vec','向量圖'],['hist','直方圖']];let mode=localStorage.getItem('raby_pr_scopes_m')||'wave',on=null,timer=0;
  const box=el('div','scopes');box.style.cssText='position:absolute;right:8px;bottom:8px;z-index:6;width:300px;background:#000c;border:1px solid #ffffff22;border-radius:12px;padding:6px;display:none;backdrop-filter:blur(4px)';
  const tabs=el('div');tabs.style.cssText='display:flex;gap:3px;margin-bottom:4px;align-items:center';MODES.forEach(([k,n])=>{const b=el('button','',n);b.dataset.m=k;b.style.cssText='font-size:11px;padding:2px 7px';b.onclick=()=>{mode=k;localStorage.setItem('raby_pr_scopes_m',k);sync();upd();};tabs.append(b);});
  const x=el('button','','✕');x.title='關掉示波器';x.style.cssText='margin-left:auto;font-size:11px;padding:2px 7px';x.onclick=()=>show(false);tabs.append(x);
  const sc=document.createElement('canvas');sc.width=576;sc.height=320;sc.style.cssText='width:288px;height:160px;display:block;border-radius:8px;background:#050506';box.append(tabs,sc);
  const pv=$('#pv');if(pv)pv.append(box);
  const smp=document.createElement('canvas'),sx=smp.getContext('2d',{willReadFrequently:true});
  function sync(){tabs.querySelectorAll('button[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));}
  function grab(){const c=$('#cv');if(!c||!c.width)return null;const w=(mode==='wave'||mode==='parade')?576:256,h=Math.max(8,Math.round(w*c.height/c.width*(w>256?.45:1)));if(smp.width!==w||smp.height!==h){smp.width=w;smp.height=h;}sx.drawImage(c,0,0,w,h);return{d:sx.getImageData(0,0,w,h).data,w,h};}
  function upd(){if(!on)return;const g=grab();if(!g)return;const c=sc.getContext('2d'),W=sc.width,H=sc.height,{d,w,h}=g;c.globalCompositeOperation='source-over';c.fillStyle='#050506';c.fillRect(0,0,W,H);
    const grid=(n)=>{c.strokeStyle='#ffffff1c';c.lineWidth=1;for(let i=0;i<=n;i++){const y=Math.round(8+(H-16)*i/n)+.5;c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}};
    if(mode==='wave'||mode==='parade'){grid(4);const img=c.getImageData(0,0,W,H),o=img.data,P=mode==='parade',cols=P?3:1,cw=W/cols,yy=v=>Math.round(8+(H-16)*(1-v/255));
      const add=(px,py,r,g2,b,k)=>{const i=(py*W+px)*4;o[i]=Math.min(255,o[i]+r*k);o[i+1]=Math.min(255,o[i+1]+g2*k);o[i+2]=Math.min(255,o[i+2]+b*k);o[i+3]=255;};const k=Math.max(24,Math.round(6000/h));
      for(let yq=0;yq<h;yq++)for(let xq=0;xq<w;xq++){const i=(yq*w+xq)*4,r=d[i],g2=d[i+1],b=d[i+2];
        if(!P){const L=r*.2126+g2*.7152+b*.0722,px=Math.min(W-1,Math.floor(xq*W/w));add(px,yy(L),.55,1,.6,k);}
        else{const px=Math.floor(xq*cw/w);add(Math.min(W-1,px),yy(r),1,.15,.15,k);add(Math.min(W-1,px+cw|0),yy(g2),.15,1,.15,k);add(Math.min(W-1,px+2*cw|0),yy(b),.2,.35,1,k);}}
      c.putImageData(img,0,0);c.fillStyle='#ffffff66';c.font='18px sans-serif';c.fillText('100',4,22);c.fillText('0',4,H-12);}
    else if(mode==='vec'){const cx=W/2,cy=H/2,R=H/2-10;c.strokeStyle='#ffffff26';c.beginPath();c.arc(cx,cy,R,0,7);c.stroke();c.beginPath();c.arc(cx,cy,R*.5,0,7);c.stroke();
      const sk=123*Math.PI/180;c.strokeStyle='#ffb48a66';c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+Math.cos(sk)*R,cy-Math.sin(sk)*R);c.stroke();
      const tg=[['R',[255,0,0]],['Y',[255,255,0]],['G',[0,255,0]],['C',[0,255,255]],['B',[0,0,255]],['M',[255,0,255]]],uv=(r,g2,b)=>{const u=-.1146*r-.3854*g2+.5*b,v=.5*r-.4542*g2-.0458*b;return[u/255,v/255];};
      c.fillStyle='#ffffff88';c.font='16px sans-serif';for(const[n,[r,g2,b]]of tg){const[u,v]=uv(r,g2,b);c.fillText(n,cx+u*R*1.75-5,cy-v*R*1.75+6);}
      const img=c.getImageData(0,0,W,H),o=img.data;for(let i=0;i<d.length;i+=4){const[u,v]=uv(d[i],d[i+1],d[i+2]),px=Math.round(cx+u*R*1.75),py=Math.round(cy-v*R*1.75);for(let q=0;q<4;q++){const qx=px+(q&1),qy=py+(q>>1);if(qx<0||qy<0||qx>=W||qy>=H)continue;const j=(qy*W+qx)*4;o[j]=Math.min(255,o[j]+d[i]*.3+40);o[j+1]=Math.min(255,o[j+1]+d[i+1]*.3+40);o[j+2]=Math.min(255,o[j+2]+d[i+2]*.3+40);o[j+3]=255;}}
      c.putImageData(img,0,0);}
    else{const hs=[new Float32Array(256),new Float32Array(256),new Float32Array(256),new Float32Array(256)];for(let i=0;i<d.length;i+=4){hs[0][d[i]]++;hs[1][d[i+1]]++;hs[2][d[i+2]]++;hs[3][Math.round(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)]++;}
      let mx=1;for(const a of hs)for(let i=2;i<254;i++)mx=Math.max(mx,a[i]);c.globalCompositeOperation='lighter';
      [['#ff3b3b99',0],['#3bff5a99',1],['#3b7bff99',2]].forEach(([col,k])=>{c.fillStyle=col;c.beginPath();c.moveTo(0,H);for(let i=0;i<256;i++)c.lineTo(i*W/255,H-Math.min(1,hs[k][i]/mx)*(H-10));c.lineTo(W,H);c.fill();});
      c.globalCompositeOperation='source-over';c.strokeStyle='#ffffffcc';c.lineWidth=2;c.beginPath();for(let i=0;i<256;i++){const y=H-Math.min(1,hs[3][i]/mx)*(H-10);i?c.lineTo(i*W/255,y):c.moveTo(0,y);}c.stroke();}}
  function show(v,auto){on=!!v;box.style.display=on?'block':'none';if(!auto)try{localStorage.setItem('raby_pr_scopes',on?'1':'0');}catch(e){}clearInterval(timer);if(on){sync();upd();timer=setInterval(()=>{if(!document.hidden)upd();},200);}const b=$('#bScopes');if(b)b.classList.toggle('on',on);}
  window.prScopes={show,upd,get on(){return on;},set mode(m){mode=m;sync();upd();},get mode(){return mode;}};
  reg('view.scopes','打開／關掉示波器（波形、RGB 波形、向量圖、直方圖）','on（true/false，不給＝切換）, mode（wave、parade、vec、hist）',a=>{if(a.mode){if(!MODES.some(m=>m[0]===a.mode))throw new Error('mode 只能是 '+MODES.map(m=>m[0]).join('、'));mode=a.mode;localStorage.setItem('raby_pr_scopes_m',mode);}show(a.on==null?!on:!!a.on);return{on,mode};});
  const ref=$('#bAdjL')||$('#bSticker');if(ref){const b=el('button',ref.className,'示波器');b.id='bScopes';b.title='調色用：看亮度波形、顏色向量圖、直方圖';b.onclick=()=>show(!on);ref.after(b);}
  const _ws=setWs;setWs=function(w){const r=_ws.apply(this,arguments);const s=localStorage.getItem('raby_pr_scopes');if(w==='color'&&s!=='0')show(true,true);else if(w!=='color'&&s!=='1')show(false,true);return r;};
  const s0=localStorage.getItem('raby_pr_scopes');if(s0==='1'||(s0!=='0'&&document.body.dataset.ws==='color'))show(true,true);
})();
/* v125 自動置中（像剪輯軟體的「自動重新構圖」，不是 AI）：橫的影片放進直的畫面時，自動找畫面裡的主體（會動的地方＋跟整體顏色差很多的地方），
   每 0.25 秒取一格算主體的左右位置，平滑後變成位置關鍵影格，讓主體一直在畫面中間。動得很少就只設一個固定位置。
   限制：同時有好幾個主體、背景一直在動（車流、樹葉）時會被拉走，要照實講；可以再手動改關鍵影格。 */
(function(){
  async function scan(c,o){const m=mediaOf(c);if(!m||m.kind!=='video'&&m.kind!=='image')throw new Error('先選一段影片');
    if(m.kind==='image')return[{lt:0,u:.5}];
    const v=window.rabyVid?rabyVid.el({w:192}):document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.url;
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),20000);});
    const W=96,H=Math.max(16,Math.round(96*(v.videoHeight||9)/(v.videoWidth||16))),k=document.createElement('canvas');k.width=W;k.height=H;const x=k.getContext('2d',{willReadFrequently:true});
    const step=o.step||.25,n=Math.max(2,Math.ceil(c.dur/step)+1),out=[];let prev=null;
    for(let i=0;i<n;i++){const lt=Math.min(c.dur-.001,i*step),st=c.in+lt*c.speed;await new Promise(res=>{const t0=setTimeout(res,3000);v.onseeked=()=>{clearTimeout(t0);res();};v.currentTime=st;});
      x.drawImage(v,0,0,W,H);const d=x.getImageData(0,0,W,H).data,N=W*H,lum=new Float32Array(N);let mr=0,mg=0,mb=0;for(let j=0;j<N;j++){mr+=d[j*4];mg+=d[j*4+1];mb+=d[j*4+2];lum[j]=.299*d[j*4]+.587*d[j*4+1]+.114*d[j*4+2];}mr/=N;mg/=N;mb/=N;
      const col=new Float32Array(W);let tot=0;for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const j=y*W+xx,ct=Math.hypot(d[j*4]-mr,d[j*4+1]-mg,d[j*4+2]-mb)/255,mo=prev?Math.abs(lum[j]-prev[j])/255:0,cb=1-.35*Math.abs(xx/W-.5)*2,w=(ct*ct*.6+mo*2.2)*cb;col[xx]+=w;tot+=w;}
      prev=lum;/* 取權重最高的那一段（比整體平均穩，不會被兩邊的雜訊拉走） */const sm=new Float32Array(W),R=Math.max(2,Math.round(W*.08));for(let xx=0;xx<W;xx++){let s=0;for(let q=-R;q<=R;q++){const z=xx+q;if(z>=0&&z<W)s+=col[z];}sm[xx]=s;}
      let bi=0;for(let xx=1;xx<W;xx++)if(sm[xx]>sm[bi])bi=xx;let sw=0,sx=0;for(let xx=Math.max(0,bi-R*2);xx<=Math.min(W-1,bi+R*2);xx++){sw+=col[xx];sx+=col[xx]*(xx+.5);}
      out.push({lt,u:tot>1e-3&&sw>0?sx/sw/W:.5});if(o.onProgress)o.onProgress((i+1)/n);}
    v.removeAttribute('src');v.load();return out;}
  function smoothPath(p,maxV){const u=p.map(q=>q.u);/* 先中位數去掉跳動，再雙向平滑，最後限制移動速度 */const med=u.map((_,i)=>{const w=u.slice(Math.max(0,i-2),i+3).sort((a,b)=>a-b);return w[w.length>>1];});
    let s=med.slice();for(let it=0;it<3;it++){s=s.map((v,i)=>((s[i-1]??v)+2*v+(s[i+1]??v))/4);}
    for(let i=1;i<s.length;i++){const dt=p[i].lt-p[i-1].lt,d=s[i]-s[i-1],m=maxV*dt;if(Math.abs(d)>m)s[i]=s[i-1]+Math.sign(d)*m;}
    for(let i=s.length-2;i>=0;i--){const dt=p[i+1].lt-p[i].lt,d=s[i]-s[i+1],m=maxV*dt;if(Math.abs(d)>m)s[i]=s[i+1]+Math.sign(d)*m;}return s;}
  async function autoReframe(c,o={}){if(!c)throw new Error('先選一段影片');if(c.kind==='text'||c.kind==='nest')throw new Error('只有影片可以自動置中');const m=mediaOf(c);if(!m)throw new Error('找不到素材');
    const sw=m.w||(m.kind==='video'?1920:1),sh=m.h||1080,W=P.w,H=P.h;
    const pts=await scan(c,o),s=smoothPath(pts,o.speed||.35);
    /* 換成位置 x（畫面寬 %）：cover 時影片顯示寬 Dw，主體在 u 要往反方向移；不能露出黑邊 */
    const base=Math.max(W/sw,H/sh)*(c.scale||1),Dw=sw*base,lim=Math.max(0,(Dw-W)/2)/W*100,toX=u=>clamp(-(u-.5)*Dw/W*100,-lim,lim);
    c.fit='cover';const xs=s.map(toX),span=Math.max(...xs)-Math.min(...xs);
    if(lim<.5){c.kf=null;toast('這段影片的比例跟畫面差不多，不需要左右移動');return{keys:0};}
    if(span<lim*.12||o.static){const mid=xs.slice().sort((a,b)=>a-b)[xs.length>>1];c.x=mid;c.kf=null;return{keys:0,x:mid};}
    /* 每 0.5 秒一個關鍵影格就夠（中間線性內插），轉折明顯的地方保留 */const keys=[];for(let i=0;i<pts.length;i++){if(i%2&&i!==pts.length-1)continue;keys.push({t:+pts[i].lt.toFixed(3),x:+xs[i].toFixed(2),y:c.y||0,scale:c.scale||1,rot:c.rot||0,op:c.op??1});}
    c.kf=keys;c.kfE='linear';c.x=keys[0].x;return{keys:keys.length,span:+span.toFixed(1)};}
  async function run(a){const c=a&&a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();const r=await autoReframe(c,a||{});commit();buildProps&&buildProps();return r;}
  reg('clip.autoReframe','自動置中：橫的影片放到直的畫面時，讓主體一直在中間（會加位置關鍵影格）','clip（不給＝選取的）, static（true＝只找一個固定位置）, speed（每秒最多移動畫面寬的比例，預設 0.35）',a=>run(a));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind==='text'||c.kind==='nest'||isAdjClip&&isAdjClip(c))return;const m=mediaOf(c);if(!m||m.kind!=='video')return;
    const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='畫面')||$('#props');const b=el('button','','自動置中（跟著主體）');b.id='bReframe';b.title='橫的影片放進直的畫面時，自動找主體、加位置關鍵影格讓它一直在中間（不是 AI）';
    b.onclick=async()=>{b.disabled=true;const t=b.textContent;try{const r=await autoReframe(c,{onProgress:p=>{b.textContent='分析中 '+Math.round(p*100)+'%';}});commit();buildProps();toast(r.keys?'已加 '+r.keys+' 個位置關鍵影格，主體會一直在中間；不對的地方可以再拖位置修':r.x!=null?'主體幾乎沒移動，已放在固定位置':'不需要移動');}catch(e){toast(e.message);}finally{b.disabled=false;b.textContent=t;}};
    const body=sec.querySelector('.pbody')||sec;body.append(b);};
})();
/* v131 穩定畫面（防手震，像專業剪輯軟體的「變形穩定」，做法自己寫）：隱藏的 video 2 倍速播一遍，每格縮到寬 192，
   畫面切 4×3 塊各自找跟上一格的位移（±14 像素、找最小差＋拋物線取小數），用最小平方法配「平移＋旋轉」（去掉離群的塊再配一次），
   一格一格跳著取（播放時取樣的畫面跟時間常對不準一格，快速抖動會修錯），累加成攝影機路徑；目標路徑＝路徑做高斯平滑（一般 0.5 秒／強 1.5 秒）或「鎖定」（整段固定），修正量＝目標−原本。
   畫的時候 renderClip 包一層：先把這格照修正量平移、旋轉、放大（剛好蓋住邊）畫到暫存畫布，再交給原本的流程，所以縮放、位置、濾鏡、轉場照常。
   資料存在片段 c.stab={t0 素材起點秒,dt 取樣間隔,d:[[dx,dy,角度]…]（dx dy 是畫面寬高的比例）,z 放大,mode}，用素材時間查，剪頭剪尾、切開都還對。 */
(function(){
  const GW=256;
  /* 一塊（bs×bs，每 2 點取 1）在 (cx,cy) 附近 ±R 找最小差，再用拋物線取小數 */
  function blockShift(A,B,w,h,bx,by,bs,R,cx,cy){let best=1e18,bxx=0,byy=0;const tab=new Float64Array((2*R+1)*(2*R+1)).fill(1e18);
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const ox=cx+dx,oy=cy+dy;if(bx+ox<0||by+oy<0||bx+bs+ox>w||by+bs+oy>h)continue;let s=0;
      for(let y=by;y<by+bs;y+=2){const r0=y*w,r1=(y+oy)*w+ox;for(let x=bx;x<bx+bs;x+=2)s+=Math.abs(A[r0+x]-B[r1+x]);if(s>=best)break;}
      tab[(dy+R)*(2*R+1)+dx+R]=s;if(s<best){best=s;bxx=dx;byy=dy;}}
    if(best>=1e17)return null;const g=(dx,dy)=>{if(Math.abs(dx)>R||Math.abs(dy)>R)return best;const v=tab[(dy+R)*(2*R+1)+dx+R];return v>=1e17?best:v;},par=(a,b,c)=>{const d=a-2*b+c;return d>0?.5*(a-c)/d:0;};
    /* 沒紋理的塊：四周跟最小值差不多＝不可靠 */const nb=(g(bxx-2,byy)+g(bxx+2,byy)+g(bxx,byy-2)+g(bxx,byy+2))/4;if(nb<best*1.15+bs)return null;
    return[cx+bxx+clamp(par(g(bxx-1,byy),best,g(bxx+1,byy)),-.5,.5),cy+byy+clamp(par(g(bxx,byy-1),best,g(bxx,byy+1)),-.5,.5)];}
  function down2(g,w,h){const w2=w>>1,h2=h>>1,o=new Float32Array(w2*h2);for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const i=2*y*w+2*x;o[y*w2+x]=(g[i]+g[i+1]+g[i+w]+g[i+w+1])/4;}return{g:o,w:w2,h:h2};}
  function frameMotion(A,B,w,h){/* 先在一半大小找整張大概的位移，再分 6×4 塊細找，配平移＋旋轉 */
    const a2=down2(A,w,h),b2=down2(B,w,h),m=Math.round(a2.w*.12),G=blockShift(a2.g,b2.g,a2.w,a2.h,m,m,a2.w-2*m,10,0,0)||[0,0];const gx=Math.round(G[0]*2),gy=Math.round(G[1]*2);
    const cols=6,rows=4,bs=Math.floor(Math.min(w/(cols+1),h/(rows+1))),P=[];
    for(let r=0;r<rows;r++)for(let q=0;q<cols;q++){const bx=Math.round((q+.5)*w/cols-bs/2),by=Math.round((r+.5)*h/rows-bs/2);const s=blockShift(A,B,w,h,bx,by,bs,5,gx,gy);if(s)P.push([bx+bs/2-w/2,by+bs/2-h/2,s[0],s[1]]);}
    if(P.length<3)return[G[0]*2,G[1]*2,0,P.length];let f=fitRT(P);
    for(let it=0;it<2&&P.length>5;it++){const res=P.map(([px,py,dx,dy])=>Math.hypot(dx-(f[0]-f[2]*py),dy-(f[1]+f[2]*px))),srt=res.slice().sort((u,z)=>u-z),lim=Math.max(.5,srt[Math.floor(srt.length*.6)]*2);const Q=P.filter((p,i)=>res[i]<=lim);if(Q.length>=3)f=fitRT(Q);}
    return[...refine(A,B,w,h,f),P.length];}
  /* v437：上面的方塊比對每格會偏零點幾個點，一百格累積起來會差很多。這裡用整張圖的明暗坡度把平移＋旋轉修到約 0.02 點（差太多的點當作會動的東西，不算） */
  function refine(A,B,w,h,f){let[tx,ty,th]=f;const cx=w/2,cy=h/2,rs=[];for(let it=0;it<8;it++){let a=0,b=0,c=0,d=0,e=0,g=0,p=0,q=0,r=0,n=0;const lim=it<2?40:Math.max(4,3*(rs.length?rs[rs.length>>1]:8));rs.length=0;
      for(let y=4;y<h-4;y+=2)for(let x=4;x<w-4;x+=2){const X=x-cx,Y=y-cy,u=x+tx-th*Y,v=y+ty+th*X,ui=Math.floor(u),vi=Math.floor(v);if(ui<1||vi<1||ui>w-3||vi>h-3)continue;const fu=u-ui,fv=v-vi,o=vi*w+ui,l=(k)=>(B[k]*(1-fu)+B[k+1]*fu)*(1-fv)+(B[k+w]*(1-fu)+B[k+w+1]*fu)*fv;
        const E=l(o)-A[y*w+x],ae=Math.abs(E);if((x&14)===4&&(y&6)===4)rs.push(ae);if(ae>lim)continue;const gx=(l(o+1)-l(o-1))/2,gy=vi>1&&vi<h-3?(l(o+w)-l(o-w))/2:0,gt=gy*X-gx*Y,k=ae<lim*.4?1:.4*lim/ae;
        a+=k*gx*gx;b+=k*gx*gy;c+=k*gx*gt;d+=k*gy*gy;e+=k*gy*gt;g+=k*gt*gt;p-=k*gx*E;q-=k*gy*E;r-=k*gt*E;n++;}
      if(n<200)return f;rs.sort((s,t)=>s-t);const D=a*(d*g-e*e)-b*(b*g-c*e)+c*(b*e-c*d);if(!(Math.abs(D)>1e-3))return f;const dx=(p*(d*g-e*e)-b*(q*g-e*r)+c*(q*e-d*r))/D,dy=(a*(q*g-e*r)-p*(b*g-c*e)+c*(b*r-q*c))/D,dt=(a*(d*r-q*e)-b*(b*r-q*c)+p*(b*e-c*d))/D;tx+=dx;ty+=dy;th+=dt;if(Math.abs(dx)+Math.abs(dy)+Math.abs(dt)*w<.004)break;}
    return Math.abs(tx-f[0])+Math.abs(ty-f[1])>4||Math.abs(th-f[2])>.05||!isFinite(tx+ty+th)?f:[tx,ty,th];}
  function fitRT(P){/* P：[[x,y,dx,dy]]（相對中心），配 dx≈tx−θy, dy≈ty+θx */const n=P.length;if(!n)return[0,0,0];let mx=0,my=0,tx=0,ty=0;P.forEach(p=>{mx+=p[0];my+=p[1];tx+=p[2];ty+=p[3];});mx/=n;my/=n;tx/=n;ty/=n;
    let num=0,den=0;P.forEach(([x,y,dx,dy])=>{const X=x-mx,Y=y-my;num+=X*(dy-ty)-Y*(dx-tx);den+=X*X+Y*Y;});const th=den>0?num/den:0;return[tx+th*my,ty-th*mx,th];}
  async function analyze(c,o={}){const m=mediaOf(c);if(!m||m.kind!=='video')throw new Error('先選一段影片');const a=c.in,b=Math.min(m.dur||1e9,c.in+c.dur*c.speed);
    const v=window.rabyVid?rabyVid.el({w:512}):document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.url;
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),20000);});
    const w=GW,h=Math.max(16,Math.round(GW*v.videoHeight/v.videoWidth)),k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d',{willReadFrequently:true});
    let prev=null;const pts=[];let X=0,Y=0,A=0;
    const sample=t=>{x.drawImage(v,0,0,w,h);const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);for(let i=0,j=0;i<d.length;i+=4,j++)g[j]=.299*d[i]+.587*d[i+1]+.114*d[i+2];
      if(prev){const f=frameMotion(prev,g,w,h);if(f[3]>=3&&Math.abs(f[0])<w*.15&&Math.abs(f[1])<h*.15){X+=f[0];Y+=f[1];A+=f[2];}}
      prev=g;pts.push({t,x:X/w,y:Y/h,a:A});};
    await new Promise(res=>{v.onseeked=res;v.currentTime=a;setTimeout(res,4000);});
    if(v.requestVideoFrameCallback&&o.rvfc){await new Promise(res=>{let done=false;const fin=()=>{if(done)return;done=true;v.pause();res();};
      const cb=(now,meta)=>{const t=meta.mediaTime;if(t>=b-.005){fin();return;}sample(t);if(o.onProgress)o.onProgress((t-a)/(b-a));v.requestVideoFrameCallback(cb);};v.requestVideoFrameCallback(cb);v.onended=fin;
      v.playbackRate=clamp(o.rate||2,.25,4);v.play().catch(()=>fin());setTimeout(fin,((b-a)/(o.rate||2)+20)*1000);});}
    if(pts.length<(b-a)*8){pts.length=0;prev=null;X=Y=A=0;const st=1/30;for(let t=a+st/2;t<b-.01;t+=st){await new Promise(res=>{v.onseeked=res;v.currentTime=t;setTimeout(res,2000);});sample(t);if(o.onProgress)o.onProgress((t-a)/(b-a));}}
    const ar=v.videoWidth/v.videoHeight||16/9;v.removeAttribute('src');v.load();if(pts.length<4)throw new Error('影片太短，不能分析');return{pts,a,b,ar};}
  function build(an,mode){const P=an.pts,n=P.length,dur=P[n-1].t-P[0].t,dt=dur/(n-1)||1/30;
    /* 平均間隔取樣到固定 dt（插值） */const T=[],RX=[],RY=[],RA=[];let j=0;for(let i=0;i<n;i++){const t=P[0].t+i*dt;while(j<n-2&&P[j+1].t<t)j++;const p=P[j],q=P[j+1]||p,u=q.t>p.t?clamp((t-p.t)/(q.t-p.t),0,1):0;T.push(t);RX.push(p.x+(q.x-p.x)*u);RY.push(p.y+(q.y-p.y)*u);RA.push(p.a+(q.a-p.a)*u);}
    const sm=(arr,sig)=>{if(!isFinite(sig)){const m=arr.reduce((s,v)=>s+v,0)/arr.length;return arr.map(()=>m);}const r=Math.ceil(sig*3),wts=[];for(let k=-r;k<=r;k++)wts.push(Math.exp(-k*k/(2*sig*sig)));
      return arr.map((_,i)=>{let s=0,ws=0;for(let k=-r;k<=r;k++){const ii=clamp(i+k,0,arr.length-1);s+=arr[ii]*wts[k+r];ws+=wts[k+r];}return s/ws;});};
    const sig=mode==='lock'?Infinity:(mode==='strong'?1.5:.5)/dt,SX=sm(RX,sig),SY=sm(RY,sig),SA=sm(RA,sig);
    const d=T.map((t,i)=>[SX[i]-RX[i],SY[i]-RY[i],SA[i]-RA[i]]);
    /* 放大：每格要蓋住邊（平移 2×比例＋旋轉造成的角落外露），取第 97 百分位，上限 1.35，超過的修正量壓回去 */
    const need=d.map(([dx,dy,th])=>1+2*Math.max(Math.abs(dx),Math.abs(dy))+Math.abs(th)*(1+an.ar)*.5).sort((u,v)=>u-v);let z=clamp(need[Math.floor(need.length*.97)]||1,1,1.35);
    const lim=(z-1)/2;d.forEach(q=>{const r=Math.abs(q[2])*(1+an.ar)*.25,l2=Math.max(0,lim-r);q[0]=clamp(q[0],-l2,l2);q[1]=clamp(q[1],-l2,l2);});
    return{t0:T[0],dt,d:d.map(q=>q.map(v=>+v.toFixed(5))),z:+z.toFixed(4),mode};}
  function corrAt(st,mt){const d=st.d,f=clamp((mt-st.t0)/st.dt,0,d.length-1),i=Math.floor(f),u=f-i,p=d[i],q=d[Math.min(i+1,d.length-1)];return[p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u,p[2]+(q[2]-p[2])*u];}
  window.stabCorr=corrAt;window.__stabAn=analyze;
  const pool=new Map();
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&c.stab&&c.stab.d&&src&&sw>0&&sh>0&&c.kind!=='text'){const mt=srcAt(c,t),[dx,dy,th]=corrAt(c.stab,mt),z=c.stab.z||1;
      const key=c.id+':'+sw+'x'+sh;let cv=pool.get(key);if(!cv){if(pool.size>12)pool.clear();cv=document.createElement('canvas');cv.width=sw;cv.height=sh;pool.set(key,cv);}
      const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,sw,sh);g.translate(sw/2,sh/2);g.scale(z,z);g.rotate(th);g.translate(-sw/2+dx*sw,-sh/2+dy*sh);g.imageSmoothingQuality='high';g.drawImage(src,0,0,sw,sh);src=cv;}
    return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  async function stabilize(c,o={}){if(!c)throw new Error('先選一段影片');if(o.off){c.stab=null;return{off:true};}const mode=o.mode==='strong'||o.mode==='lock'?o.mode:'smooth';
    const an=await analyze(c,o),st=build(an,mode);c.stab=st;const mx=Math.max(...st.d.map(q=>Math.hypot(q[0],q[1])));return{samples:st.d.length,zoom:st.z,mode,maxShift:+mx.toFixed(4)};}
  window.prStabilize=stabilize;
  reg('clip.stabilize','穩定畫面（防手震）：分析影片的晃動，自動反方向修正，畫面會稍微放大蓋住邊','clip（不給＝選取的）, mode（"smooth" 一般、"strong" 很穩、"lock" 鎖定像腳架）, off（true＝取消穩定）',async a=>{const c=a&&a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();const r=await stabilize(c,a||{});commit();buildProps&&buildProps();return r;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind==='text'||c.kind==='nest'||(typeof isAdjClip==="function"&&isAdjClip(c)))return;const m=mediaOf(c);if(!m||m.kind!=='video')return;
    const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='畫面')||$('#props'),body=sec.querySelector('.pbody')||sec,row=el('div','');row.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px';
    const md=el('select','');[['smooth','一般（保留走動感）'],['strong','很穩'],['lock','鎖定（像架腳架）']].forEach(([v,t])=>{const op=el('option','',t);op.value=v;md.append(op);});md.value=(c.stab&&c.stab.mode)||'smooth';
    const b=el('button','',c.stab?'重新穩定':'穩定畫面（防手震）');b.id='bStab';b.title='分析手持晃動，自動反方向修正；畫面會稍微放大來蓋住邊（不是 AI）';
    b.onclick=async()=>{b.disabled=true;const t0=b.textContent;try{const r=await stabilize(c,{mode:md.value,onProgress:p=>{b.textContent='分析中 '+Math.round(p*100)+'%';}});commit();buildProps();toast('已穩定，畫面放大 '+Math.round((r.zoom-1)*100)+'% 蓋住邊；晃很大或有快速甩鏡頭的地方可能還會抖');}catch(e){toast(e.message);}finally{b.disabled=false;b.textContent=t0;}};
    row.append(md,b);if(c.stab){const x2=el('button','','取消穩定');x2.onclick=()=>{c.stab=null;commit();buildProps();};row.append(x2,el('span','hint','放大 '+Math.round((c.stab.z-1)*100)+'%'));}body.append(row);};
})();

/* v136 聲音降噪（學專業剪輯軟體「減少雜音」的做法，不是 AI）：頻譜減法。
   每 2048 點做一次 FFT（Hann 窗、每次前進 512 點），每個頻率的「底噪」＝最安靜的 15% 時間的平均（冷氣聲、電流聲、風扇聲這種一直在的聲音），
   比底噪大很多的保留，跟底噪差不多的壓低（最多壓 30 dB），增益在時間上慢慢放開（避免「水聲」）、頻率上平均 3 格。
   片段 c.dn＝強度 0-100。結果是整個素材處理一次的新聲音（快取在 DN），預覽用它的 WAV、匯出用它的 AudioBuffer。只對一直在的底噪有效；車聲、人聲背景、回音不會去掉。 */
(function(){
  /* v600 起算法在 shared/prclean.js（背景執行緒算，不會卡住），多了回音、齒音、電源聲：片段 c.ac={rev,ess,hum}。prCl(c) 把設定變成一串字，沒設定＝空字串 */
  const DN=new Map();
  window.prCl=c=>{const a=c.ac||{};return c.dn>0||a.rev>0||a.ess>0||a.hum?[c.dn||0,a.rev||0,a.ess||0,a.hum||0].join(','):'';};
  function wav(buf){const ch=buf.numberOfChannels,n=buf.length,sr=buf.sampleRate,ab=new ArrayBuffer(44+n*ch*2),v=new DataView(ab);const W=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
    W(0,'RIFF');v.setUint32(4,36+n*ch*2,true);W(8,'WAVE');W(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);v.setUint32(24,sr,true);v.setUint32(28,sr*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);W(36,'data');v.setUint32(40,n*ch*2,true);
    const cs=[];for(let c=0;c<ch;c++)cs.push(buf.getChannelData(c));let o=44;for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const s=Math.max(-1,Math.min(1,cs[c][i]));v.setInt16(o,s<0?s*32768:s*32767,true);o+=2;}return new Blob([ab],{type:'audio/wav'});}
  function dnEntry(m,key,onP){const k=m.id+'|'+key;let e=DN.get(k);if(e)return e;e={k,ready:false,p:null,hum:0};DN.set(k,e);const[dn,rev,ess,hum]=key.split(',').map(Number);
    e.p=(async()=>{const src=await decodeAudioOf(m);if(!src)throw new Error('這個素材讀不到聲音');const r=await rabyClean.run(src,{dn,rev,ess,hum},onP);
      e.buf=r.buf;e.hum=r.hum;e.url=URL.createObjectURL(wav(r.buf));e.ready=true;
      /* 拉來拉去試強度會留下很多份：只留最近 6 份 */const old=[...DN.values()].filter(x=>x.ready&&x!==e&&!P.clips.some(c=>prCl(c)&&c.mid+'|'+prCl(c)===x.k));old.slice(0,Math.max(0,old.length-5)).forEach(x=>{DN.delete(x.k);URL.revokeObjectURL(x.url);});return e;})();e.p.catch(()=>{DN.delete(k);});return e;}
  window.dnBuf=async(m,amt)=>{const e=dnEntry(m,amt);await e.p;return e.buf;};
  /* 預覽：處理好了就把聲音換成降噪後的 WAV（影片元件靜音，另開一個 audio 元件，跟預覽小檔的做法一樣） */
  const _ee=ensureEl;ensureEl=function(c){const r=_ee.apply(this,arguments);if(!r)return r;const m=mediaOf(c);if(!m||!prCl(c)||m.kind==='image'||exporting&&exporting.bg){return r;}
    const e=dnEntry(m,prCl(c));if(!e.ready){if(!e.waiting){e.waiting=true;e.p.then(()=>{draw.ok=false;}).catch(()=>{});}return r;}
    if(r.dnu===e.url)return r;r.dnu=e.url;
    if(r.au){try{r.au.pause();}catch(x){}r.au.src=e.url;r.au.currentTime=c.in;}else{r.el.muted=true;try{r.node&&r.node.disconnect();}catch(x){}r.au=mkMediaEl('audio',e.url,c.in);wireAudio(r.au,r);}
    return r;};
  /* 設定聲音清理：o={dn,rev,ess,hum}，沒給的照原本。處理完才算數（失敗就不改） */
  async function clean(list,o,onP){const done=[];let hum=0;const n=(v,d)=>v==null?d:clamp(Math.round(+v)||0,0,100);
    for(const c of list){const m=mediaOf(c);if(!m||m.kind==='image'||c.kind==='text')continue;const a=c.ac||{},q={dn:n(o.dn,c.dn||0),ac:{rev:n(o.rev,a.rev||0),ess:n(o.ess,a.ess||0),hum:o.hum==null?a.hum||0:+o.hum===50||+o.hum===60?+o.hum:o.hum?1:0}},key=prCl(q);
      if(key){const e=dnEntry(m,key,onP);await e.p;hum=hum||e.hum;}if(q.dn)c.dn=q.dn;else delete c.dn;for(const k in q.ac)if(!q.ac[k])delete q.ac[k];if(Object.keys(q.ac).length)c.ac=q.ac;else delete c.ac;dropEl(c.id);done.push(c.id);}
    return Object.assign(done,{hum});}
  const denoise=(list,amt,onP)=>clean(list,{dn:amt},onP);window.prDenoise=denoise;window.prClean=clean;
  const pickL=a=>{const l=(a.clips||[]).map(id=>P.clips.find(c=>c.id===+id)).filter(Boolean);if(!l.length){const s=P.clips.find(c=>c.id===P.sel);if(s)l.push(s);}if(!l.length)throw new Error('先選一個有聲音的片段');return l;};
  reg('audio.denoise','降噪：減少一直在的底噪（冷氣、風扇、電流聲），不是 AI','clips（片段 id 陣列，不給＝選取的）, amount（強度 0-100，預設 50；0＝取消）',async a=>{
    const r=await denoise(pickL(a),a.amount==null?50:a.amount);return{clips:r.length,amount:a.amount==null?50:+a.amount};});
  const VOICE={dn:50,rev:55,ess:55,hum:1};
  reg('audio.clean','聲音清乾淨：降噪、減少房間回音、壓齒音、去電源嗡聲（不是 AI）','clips（不給＝選取的）, preset:"voice"（說話一次清乾淨）, denoise, dereverb, deess（0-100）, hum（true 自動找／50／60／false）, off:true 全部拿掉',async a=>{
    const q=a.off?{dn:0,rev:0,ess:0,hum:0}:{...(a.preset==='voice'?VOICE:{}),...(a.denoise!=null?{dn:a.denoise}:{}),...(a.dereverb!=null?{rev:a.dereverb}:{}),...(a.deess!=null?{ess:a.deess}:{}),...(a.hum!=null?{hum:a.hum}:{})};
    const L=pickL(a),r=await clean(L,q);if(!r.length)throw new Error('這段沒有聲音');P._lbl='聲音清乾淨';return{clips:r.length,denoise:L[0].dn||0,...(L[0].ac||{}),humFound:r.hum||null};});
  /* 屬性面板「聲音」段落 */
  let more=false;
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=P.clips.find(x=>x.id===P.sel);if(!c||c.kind==='text')return;const m=mediaOf(c);if(!m||m.kind==='image'||(typeof isAdjClip==='function'&&isAdjClip(c)))return;
    const Pp=$('#props');const h=[...Pp.querySelectorAll('h4')].find(x=>/^聲音/.test(x.textContent.trim()));if(!h)return;const a=c.ac||{};
    const box=document.createElement('div');box.className='dnBox';const near=(v,l)=>v?l.reduce((p,q)=>Math.abs(q-v)<Math.abs(p-v)?q:p):0;
    const go=async(q,el,ok)=>{const list=window.prMulti&&prMulti.all().length>1?prMulti.all().map(x=>typeof x==='object'?x:P.clips.find(k=>k.id===x)).filter(k=>k&&k.kind!=='text'&&mediaOf(k)&&mediaOf(k).kind!=='image'):[c];
      box.querySelectorAll('select,button,input').forEach(x=>x.disabled=true);const t0=performance.now();const st=document.createElement('div');st.className='hint';box.append(st);try{const r=await clean(list,q,p=>{st.textContent='處理聲音中 '+Math.round(p*100)+'%';});P._lbl='聲音清理';commit();buildProps();if(ok)toast(ok(r)+'（'+((performance.now()-t0)/1000).toFixed(1)+' 秒）');}catch(e){toast(e.message);buildProps();}};
    const selR=(lb,v,opts,q,tip,ok)=>{const row=document.createElement('div');row.className='row';const l=document.createElement('label');l.textContent=lb;l.title=tip;const s=document.createElement('select');opts.forEach(([k,t])=>s.append(new Option(t,k)));s.value=String(v);s.dataset.cl=q;s.onchange=()=>go({[q]:+s.value},s,+s.value?ok:()=>'已取消'+lb);row.append(l,s);return row;};
    const b1=document.createElement('button');b1.id='bVoiceClean';b1.textContent='說話一次清乾淨';b1.title='降噪、減少回音、壓齒音、去電源嗡聲一起開（一般強度），再加「人聲清楚」。之後每一項都可以自己調';
    b1.onclick=()=>{more=true;if(!c.aeq)runCmd('audio.eq',{clips:[c.id],preset:'voice'});go(VOICE,b1,r=>'清好了'+(r.hum?'，找到 '+r.hum+' Hz 的電源聲也拿掉了':'')+'。播放聽聽看');};const r0=document.createElement('div');r0.className='row';r0.append(document.createElement('label'),b1);box.append(r0);
    box.append(selR('降噪',near(c.dn,[30,50,75]),[['0','不降噪'],['30','輕（保留空氣感）'],['50','一般'],['75','強（底噪很大）']],'dn','減少一直在的底噪：冷氣、風扇、電流聲',()=>'降噪好了。只去掉一直在的底噪，車聲不會去掉'));
    const d=document.createElement('details');d.open=more||!!c.ac;d.ontoggle=()=>{more=d.open;};const sm=document.createElement('summary');sm.textContent='回音、齒音、電源聲';sm.style.cssText='cursor:pointer;color:var(--mut);font-size:12px;margin:4px 0';d.append(sm);const LV=[['0','不用'],['30','輕'],['55','一般'],['85','強']];
    d.append(selR('回音',near(a.rev,[30,55,85]),LV,'rev','在空房間、浴室錄的，聲音後面拖的尾巴變短',()=>'回音變少了。聲音變薄就改輕一點'),selR('齒音',near(a.ess,[30,55,85]),LV,'ess','ㄙ、ㄘ、ㄕ、s 太刺耳的那一下壓下來',()=>'齒音壓好了'),selR('電源聲',a.hum||0,[['0','不用'],['1','自動找'],['60','60 Hz（台灣）'],['50','50 Hz（歐洲、中國）']],'hum','接線沒接好、變壓器的嗡嗡聲',r=>r.hum?'拿掉 '+r.hum+' Hz 的電源聲了':'這段沒有找到電源聲，聲音沒有變'));box.append(d);
    const sec=h.parentNode,vr=sec?[...sec.querySelectorAll('.row')].find(r=>{const l=r.querySelector('label');return l&&l.textContent.trim()==='音量';}):null;
    if(vr)vr.after(box);else if(sec&&sec.classList&&sec.classList.contains('psec'))sec.append(box);else h.after(box);}catch(e){}};
})();

/* v140 動態追蹤（像剪映的「追蹤」、專業軟體的點追蹤，做法自己寫）：把貼圖、文字、Logo 放在影片裡要跟的東西上，按「追蹤」，
   就在下面那段影片裡找那一小塊（方塊比對：先半解析度大範圍找、再整張解析度 ±2 細找、拋物線取小數，樣板每格慢慢更新），一格一格往後、往前找，
   換成這個片段的位置關鍵影格（每 0.1 秒一個、線性），所以預覽、匯出、之後手動修都照原本的關鍵影格。
   只跟位置（不跟大小、旋轉）；下面的影片有自己的位置關鍵影格、穩定畫面時用的是固定的位置。被擋住、移出畫面、變形太多時會「跟丟」，之後保持最後的位置。 */
(function(){
  const GW=480;
  function gray(x,w,h){const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);for(let i=0,j=0;i<d.length;i+=4,j++)g[j]=.299*d[i]+.587*d[i+1]+.114*d[i+2];return g;}
  function half(g,w,h){const w2=w>>1,h2=h>>1,o=new Float32Array(w2*h2);for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const i=2*y*w+2*x;o[y*w2+x]=(g[i]+g[i+1]+g[i+w]+g[i+w+1])/4;}return{g:o,w:w2,h:h2};}
  function patch(g,w,h,cx,cy,r){const n=2*r+1,o=new Float32Array(n*n);for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const X=clamp(Math.round(cx+x),0,w-1),Y=clamp(Math.round(cy+y),0,h-1);o[(y+r)*n+x+r]=g[Y*w+X];}return o;}
  /* 樣板 T（邊長 2r+1，先減平均）在 g 上以 (px,py) 為中心 ±R 找最小差；回傳 [x,y,每點差] */
  function search(T,r,g,w,h,px,py,R,step){const n=2*r+1;let tm=0;for(let i=0;i<T.length;i++)tm+=T[i];tm/=T.length;let best=1e18,bx=px,by=py;const tab=new Map();
    for(let dy=-R;dy<=R;dy+=step)for(let dx=-R;dx<=R;dx+=step){const cx=Math.round(px+dx),cy=Math.round(py+dy);if(cx-r<0||cy-r<0||cx+r>=w||cy+r>=h)continue;
      let m=0;for(let y=-r;y<=r;y+=2){const o=(cy+y)*w+cx;for(let x=-r;x<=r;x+=2)m+=g[o+x];}m/=Math.ceil(n/2)*Math.ceil(n/2);
      let s=0;for(let y=-r;y<=r;y++){const o=(cy+y)*w+cx,t=(y+r)*n+r;for(let x=-r;x<=r;x++)s+=Math.abs(g[o+x]-m-T[t+x]+tm);if(s>=best)break;}
      tab.set(cx+','+cy,s);if(s<best){best=s;bx=cx;by=cy;}}
    if(best>=1e17)return null;const at=(x,y)=>tab.get(x+','+y)??best,par=(a,b,c)=>{const d=a-2*b+c;return d>0?clamp(.5*(a-c)/d,-.5,.5):0;};
    return[bx+(step===1?par(at(bx-1,by),best,at(bx+1,by)):0),by+(step===1?par(at(bx,by-1),best,at(bx,by+1)):0),best/(n*n)];}
  async function openVid(m){const v=window.rabyVid?rabyVid.el({w:960}):document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.url;
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),20000);});return v;}
  const seek=(v,t)=>new Promise(res=>{v.onseeked=res;v.currentTime=t;setTimeout(res,2500);});
  /* 在影片片段 B 裡追蹤素材座標 (u,v)（0-1），時間軸範圍 [ta,tb]，從 t0 開始往兩邊 */
  async function trackPoint(B,o){const m=mediaOf(B);if(!m||m.kind!=='video')throw new Error('下面要是一段影片');const v=await openVid(m);
    const w=GW,h=Math.max(16,Math.round(GW*v.videoHeight/v.videoWidth)),k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d',{willReadFrequently:true});
    const sp=B.speed||1,mt=t=>clamp(srcAt(B,t),0,(m.dur||1e9)-.001),r=Math.max(6,Math.round((o.size||.06)*w/2)),dt=1/30;
    const grab=async t=>{await seek(v,Math.min((m.dur||1e9)-.001,mt(t)+dt*sp/2));/* 取格子中間的時間，才不會落在前後一格 */x.drawImage(v,0,0,w,h);return gray(x,w,h);};
    const g0=await grab(o.t0);let T0=patch(g0,w,h,o.u*w,o.v*h,r);
    let tex=0;{let mm=0;for(const q of T0)mm+=q;mm/=T0.length;for(const q of T0)tex+=Math.abs(q-mm);tex/=T0.length;}if(tex<2.5){v.removeAttribute('src');v.load();throw new Error('選的地方幾乎沒有花紋（一片平的顏色），找不到可以跟的東西。換一個有明顯圖案、邊角的位置');}
    const out=[{t:o.t0,u:o.u,v:o.v,ok:true}];let lost=null,done=0;const total=Math.max(1,Math.round((o.tb-o.ta)/dt));
    for(const dir of[1,-1]){let px=o.u*w,py=o.v*h,vx=0,vy=0,T=T0.slice(),med=[];
      for(let t=o.t0+dir*dt;dir>0?t<=o.tb+1e-6:t>=o.ta-1e-6;t+=dir*dt){const g=await grab(t),H=half(g,w,h);
        /* 半解析度大範圍 */const R=Math.max(10,Math.round(r*1.2)),ph=Math.max(3,r>>1);const hT=new Float32Array((2*ph+1)**2);{const n=2*r+1,n2=2*ph+1;for(let yy=0;yy<n2;yy++)for(let xx=0;xx<n2;xx++){let s=0,c=0;for(let a=0;a<2;a++)for(let b=0;b<2;b++){const sy=yy*2+a,sx=xx*2+b;if(sy<n&&sx<n){s+=T[sy*n+sx];c++;}}hT[yy*n2+xx]=s/c;}}
        const c1=search(hT,ph,H.g,H.w,H.h,(px+vx)/2,(py+vy)/2,Math.round(R/2),1);if(!c1){lost=lost??t;break;}
        const c2=search(T,r,g,w,h,c1[0]*2,c1[1]*2,2,1);if(!c2){lost=lost??t;break;}
        med.push(c2[2]);if(med.length>15)med.shift();const ms=med.slice().sort((a,b)=>a-b)[med.length>>1];
        if(c2[2]>Math.max(30,ms*3.5)||c2[0]<r||c2[1]<r||c2[0]>w-r-1||c2[1]>h-r-1){lost=lost??t;break;}
        vx=(c2[0]-px)*.7+vx*.3;vy=(c2[1]-py)*.7+vy*.3;px=c2[0];py=c2[1];
        const np=patch(g,w,h,px,py,r);for(let i=0;i<T.length;i++)T[i]=T[i]*.8+np[i]*.2;/* 樣板慢慢更新，也拉回一點最原本的樣子，不容易越跟越偏 */for(let i=0;i<T.length;i++)T[i]=T[i]*.95+T0[i]*.05;
        out.push({t,u:px/w,v:py/h,ok:true});done++;if(o.onProgress)o.onProgress(Math.min(1,done/total));}}
    v.removeAttribute('src');v.load();out.sort((a,b)=>a.t-b.t);return{pts:out,lost};}
  /* v476：連大小、旋轉一起追（s 倍數、a 弧度）。中心附近挑最多 12 個有花紋的小方塊，每一格用上一格的位置大小角度去預測，
     樣板直接從「參考格」照預測的大小角度取樣（所以轉了也對得上），各自找到新位置後用最小平方配一組「移動＋大小＋旋轉」，跟大家不一樣的點（背景、被擋住的）丟掉。
     越來越不像時把現在這格當新的參考格。剩不到 3 個點＝跟丟。 */
  async function trackArea(B,o){const m=mediaOf(B);if(!m||m.kind!=='video')throw new Error('下面要是一段影片');const v=await openVid(m);
    const w=GW,h=Math.max(16,Math.round(GW*v.videoHeight/v.videoWidth)),k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d',{willReadFrequently:true}),dt=1/30,sp=B.speed||1,md=(m.dur||1e9)-.001,PR=6,NP=2*PR+1;
    const grab=async t=>{await seek(v,Math.min(md,clamp(srcAt(B,t),0,md)+dt*sp/2));x.drawImage(v,0,0,w,h);return gray(x,w,h);};
    const bil=(g,X,Y)=>{X=clamp(X,0,w-1.001);Y=clamp(Y,0,h-1.001);const i=X|0,j=Y|0,f=X-i,e=Y-j,p=j*w+i;return(g[p]*(1-f)+g[p+1]*f)*(1-e)+(g[p+w]*(1-f)+g[p+w+1]*f)*e;};
    const R0=Math.max(14,o.size*w/2);
    const pick=(g,cx,cy,R)=>{const C=[];const st=Math.max(3,R/6);for(let dy=-R;dy<=R;dy+=st)for(let dx=-R;dx<=R;dx+=st){const X=Math.round(cx+dx),Y=Math.round(cy+dy);if(X<PR+2||Y<PR+2||X>w-PR-3||Y>h-PR-3)continue;let a=0,b=0,c=0;for(let j=-PR;j<=PR;j++)for(let i=-PR;i<=PR;i++){const p=(Y+j)*w+X+i,gx=(g[p+1]-g[p-1])/2,gy=(g[p+w]-g[p-w])/2;a+=gx*gx;b+=gx*gy;c+=gy*gy;}
        C.push([(a+c)/2-Math.sqrt((a-c)*(a-c)/4+b*b),X,Y]);}C.sort((p,q)=>q[0]-p[0]);const out=[],mx=C.length?C[0][0]:0;for(const c of C){if(c[0]<Math.max(NP*NP*6,mx*.04))break;if(out.every(q=>Math.hypot(q[0]-c[1],q[1]-c[2])>=PR*1.4))out.push([c[1],c[2]]);if(out.length>=12)break;}return out;};
    const g0=await grab(o.t0),c0=[o.u*w,o.v*h],q0=pick(g0,c0[0],c0[1],R0);if(q0.length<3){v.removeAttribute('src');v.load();throw new Error('選的地方花紋太少，量不出大小和旋轉。把要跟的東西放到比較有圖案的位置，或取消「也跟著變大變小、轉動」');}
    const out=[{t:o.t0,u:o.u,v:o.v,s:1,a:0}];let lost=null,done=0;const total=Math.max(1,Math.round((o.tb-o.ta)/dt));
    /* M＝[p,q,tx,ty]：x'=p·x−q·y+tx、y'=q·x+p·y+ty（座標相對參考格的中心） */
    const fit=L=>{let n=L.length,mx=0,my=0,mX=0,mY=0;for(const l of L){mx+=l[0];my+=l[1];mX+=l[2];mY+=l[3];}mx/=n;my/=n;mX/=n;mY/=n;let A=0,Bq=0,D=0;for(const l of L){const a=l[0]-mx,b=l[1]-my,c=l[2]-mX,d=l[3]-mY;A+=a*c+b*d;Bq+=a*d-b*c;D+=a*a+b*b;}if(D<1e-6)return null;const p=A/D,q=Bq/D;return[p,q,mX-p*mx+q*my,mY-q*mx-p*my];};
    const ap=(M,X,Y)=>[M[0]*X-M[1]*Y+M[2],M[1]*X+M[0]*Y+M[3]];
    for(const dir of[1,-1]){let G=g0,rc=c0.slice(),Q=q0.map(q=>[q[0]-c0[0],q[1]-c0[1]]),bs=1,ba=0,M=[1,0,c0[0],c0[1]],V=[0,0],e0=null,bad=0;
      for(let t=o.t0+dir*dt;dir>0?t<=o.tb+1e-6:t>=o.ta-1e-6;t+=dir*dt){const g=await grab(t);let P1=[M[0],M[1],M[2]+V[0],M[3]+V[1]],res=null;
        for(const Rg of[12,5]){const L=[];for(const q of Q){const c=ap(P1,q[0],q[1]);if(c[0]<PR+1||c[1]<PR+1||c[0]>w-PR-2||c[1]>h-PR-2)continue;const d=P1[0]*P1[0]+P1[1]*P1[1],T=new Float32Array(NP*NP),cx=Math.round(c[0]),cy=Math.round(c[1]);
              for(let j=-PR;j<=PR;j++)for(let i=-PR;i<=PR;i++){const X=cx+i-c[0],Y=cy+j-c[1];T[(j+PR)*NP+i+PR]=bil(G,rc[0]+q[0]+(P1[0]*X+P1[1]*Y)/d,rc[1]+q[1]+(-P1[1]*X+P1[0]*Y)/d);}
              const s=search(T,PR,g,w,h,cx,cy,Rg,1);if(s)L.push([q[0],q[1],s[0]+c[0]-cx,s[1]+c[1]-cy,s[2]]);}
            /* 先用「大家移動多少」的中位數找出一致的點，再配、再丟 */
            let S=L;if(L.length>=3){const mv=L.map(l=>{const c=ap(P1,l[0],l[1]);return[l[2]-c[0],l[3]-c[1]];}),md1=i=>mv.map(q=>q[i]).sort((a,b)=>a-b)[mv.length>>1],mx=md1(0),my=md1(1);S=L.filter((l,i)=>Math.hypot(mv[i][0]-mx,mv[i][1]-my)<(Rg>5?4:3));}
            let F=null;for(let it=0;it<3&&S.length>=3;it++){F=fit(S);if(!F)break;const r=S.map(l=>{const c=ap(F,l[0],l[1]);return Math.hypot(c[0]-l[2],c[1]-l[3]);}),me=r.slice().sort((a,b)=>a-b)[r.length>>1],lim=Math.max(.8,me*2.5),K=S.filter((l,i)=>r[i]<=lim);if(K.length===S.length)break;S=K;}
            if(!F||S.length<3){res=null;break;}res={F,S};P1=F;}
        const err=res?res.S.reduce((a,l)=>a+l[4],0)/res.S.length:1e9;if(e0==null&&res)e0=Math.max(2,err);
        const k1=res?Math.hypot(res.F[0],res.F[1])/Math.hypot(M[0],M[1]):0;
        if(!res||err>Math.max(34,e0*6)||k1<.8||k1>1.25||res.S.length<Math.max(3,Q.length*.34)){if(++bad>2){lost=lost==null?t:lost;break;}M=[M[0],M[1],M[2]+V[0],M[3]+V[1]];continue;}bad=0;
        V=[(res.F[2]-M[2])*.7+V[0]*.3,(res.F[3]-M[3])*.7+V[1]*.3];M=res.F;const s=bs*Math.hypot(M[0],M[1]),a=ba+Math.atan2(M[1],M[0]);
        if(M[2]<0||M[3]<0||M[2]>w||M[3]>h){lost=lost==null?t:lost;break;}
        out.push({t,u:M[2]/w,v:M[3]/h,s,a});done++;if(o.onProgress)o.onProgress(Math.min(1,done/total));
        const zs=Math.hypot(M[0],M[1]);if(err>Math.max(9,e0*2.2)||res.S.length<Q.length*.6||zs>1.6||zs<.62){const nq=pick(g,M[2],M[3],R0*s);if(nq.length>=4){G=g;rc=[M[2],M[3]];Q=nq.map(q=>[q[0]-rc[0],q[1]-rc[1]]);bs=s;ba=a;M=[1,0,rc[0],rc[1]];e0=null;}}}}
    v.removeAttribute('src');v.load();out.sort((a,b)=>a.t-b.t);/* 大小、角度前後三格平均，去掉小抖動 */const sm=out.map((p,i)=>{const L=out.slice(Math.max(0,i-1),i+2);return[L.reduce((a,q)=>a+q.s,0)/L.length,L.reduce((a,q)=>a+q.a,0)/L.length];});out.forEach((p,i)=>{p.s=sm[i][0];p.a=sm[i][1];});return{pts:out,lost};}
  /* 影片片段 B 的素材座標 ↔ 畫面像素（用片段固定的位置、縮放、旋轉、翻轉） */
  function mapOf(B){const m=mediaOf(B),sw=m.w||1920,sh=m.h||1080,W=P.w,H=P.h,base=B.fit==='cover'?Math.max(W/sw,H/sh):Math.min(W/sw,H/sh),s=base*(B.scale||1),r=(B.rot||0)*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r),fl=B.flipH?-1:1,cx=W/2+(B.x||0)*W/100,cy=H/2+(B.y||0)*H/100;
    return{toScr:(u,v)=>{const lx=(u-.5)*sw*s*fl,ly=(v-.5)*sh*s;return[cx+lx*cs-ly*sn,cy+lx*sn+ly*cs];},
      toSrc:(X,Y)=>{const dx=X-cx,dy=Y-cy,lx=dx*cs+dy*sn,ly=-dx*sn+dy*cs;return[lx/(sw*s*fl)+.5,ly/(sh*s)+.5];}};}
  function centerOf(O){const W=P.w,H=P.h;return O.kind==='text'?[(O.x||0)*W/100,(O.y||0)*H/100]:[W/2+(O.x||0)*W/100,H/2+(O.y||0)*H/100];}
  function videoUnder(O,t){const ti=TRACKS.findIndex(k=>k.id===O.track);return P.clips.filter(c=>{if(c===O||c.nest||c.kind==='text'||c.kind==='nest')return false;const m=mediaOf(c);if(!m||m.kind!=='video')return false;const i=TRACKS.findIndex(k=>k.id===c.track),tr=TRACKS[i];
      return i>ti&&tr&&tr.kind==='v'&&!tr.hide&&c.start<=t+1e-6&&c.start+c.dur>t;}).sort((a,b)=>TRACKS.findIndex(k=>k.id===a.track)-TRACKS.findIndex(k=>k.id===b.track))[0]||null;}
  async function motionTrack(O,o={}){if(!O)throw new Error('先選要跟著動的貼圖、文字或圖片');if(O.kind==='nest')throw new Error('巢狀片段不能追蹤，請選裡面的東西或一般片段');
    let t0=o.at!=null?+o.at:P.t;if(t0<O.start||t0>=O.start+O.dur)t0=O.start;
    const B=o.target!=null?P.clips.find(c=>c.id===+o.target):videoUnder(O,t0);if(!B)throw new Error('這個片段下面（比較下面的影片軌）在播放頭的時間沒有影片可以跟');if(t0<B.start||t0>=B.start+B.dur)t0=Math.max(B.start,O.start);
    const mp=mapOf(B),W=P.w,H=P.h;const [cx,cy]=o.x!=null&&o.y!=null?[+o.x/100*W,+o.y/100*H]:centerOf(O);const [u,v]=mp.toSrc(cx,cy);
    if(u<0||v<0||u>1||v>1)throw new Error('要跟的位置不在下面那段影片的畫面裡');
    const ta=Math.max(O.start,B.start),tb=Math.min(O.start+O.dur,B.start+B.dur)-1/60;
    const full=!!(o.full||o.scale||o.rotate),r=await(full?trackArea:trackPoint)(B,{u,v,t0,ta,tb,size:o.size?clamp(+o.size/100,.02,.6):full?.16:.06,onProgress:o.onProgress});
    const base=r.pts.find(p=>Math.abs(p.t-t0)<1e-6)||r.pts[0],[bx,by]=mp.toScr(base.u,base.v);
    const props=O.kind==='text'?['x','y','size']:['x','y','scale','rot','op'],keys=[];let last=-1;
    r.pts.forEach((p,i)=>{if(i!==r.pts.length-1&&p.t-last<.099)return;last=p.t;const [X,Y]=mp.toScr(p.u,p.v),k={t:+(p.t-O.start).toFixed(3)};const s1=full?p.s/(base.s||1):1,a1=full?(p.a-base.a)*(B.flipH?-1:1):0;let ox=0,oy=0;if(full){const c0=centerOf(O),vx=c0[0]-bx,vy=c0[1]-by;ox=s1*(vx*Math.cos(a1)-vy*Math.sin(a1))-vx;oy=s1*(vx*Math.sin(a1)+vy*Math.cos(a1))-vy;}
      props.forEach(q=>k[q]=q==='x'?+((O.x||0)+(X-bx+ox)/W*100).toFixed(2):q==='y'?+((O.y||0)+(Y-by+oy)/H*100).toFixed(2):q==='op'?(O.op??1):q==='scale'?+((O.scale||1)*s1).toFixed(4):q==='rot'?+((O.rot||0)+a1*180/Math.PI).toFixed(2):q==='size'?+(O.size*s1).toFixed(1):(O[q]||0));keys.push(k);});
    if(keys.length<2)throw new Error('追蹤的時間太短');O.kf=keys;O.kfE='linear';O.track_=B.id;
    return{keys:keys.length,from:+r.pts[0].t.toFixed(2),to:+r.pts[r.pts.length-1].t.toFixed(2),lost:r.lost!=null?+r.lost.toFixed(2):null,target:B.id};}
  window.prMotionTrack=motionTrack;window.__trackPoint=trackPoint;window.prTrackTools={mapOf,videoUnder};
  reg('clip.track','動態追蹤：讓選取的貼圖／文字／圖片跟著下面影片裡的某個東西移動（會加位置關鍵影格）','clip（不給＝選取的）, target（要看的影片片段 id，不給＝正下方的影片）, at（從哪個時間的位置開始，不給＝播放頭）, x, y（要跟的地方，畫面寬高 %，不給＝片段現在的中心）, size（找的方塊大小，畫面寬 %，預設 6；full 時 16）, full（true＝大小和旋轉也一起跟）',
    async a=>{const O=a&&a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();const r=await motionTrack(O,a||{});buildProps&&buildProps();return r;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=sel();if(!c||c.kind==='nest'||isAdjClip(c))return;if(!videoUnder(c,clamp(P.t,c.start,c.start+c.dur-.001))&&!videoUnder(c,c.start))return;
    const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='畫面'||s.dataset.sec==='文字')||$('#props');const b=el('button','','跟著影片裡的東西動（追蹤）');b.id='bTrack';
    b.title='先把這個片段放在影片裡要跟的東西上面（播放頭停在那一格），再按這裡：會一格一格找那個東西在哪，自動加位置關鍵影格（不是 AI）';
    b.onclick=async()=>{b.disabled=true;const t=b.textContent;try{const r=await motionTrack(c,{full:!!localStorage.getItem('raby_pr_trkfull'),onProgress:p=>{b.textContent='追蹤中 '+Math.round(p*100)+'%';}});commit();buildProps();
        toast('已追蹤 '+r.from+'～'+r.to+' 秒，加了 '+r.keys+' 個位置關鍵影格'+(r.lost!=null?'；在 '+r.lost+' 秒跟丟了（被擋住或變化太大），之後停在最後的位置，可以手動修':''));}
      catch(e){toast(e.message);}finally{b.disabled=false;b.textContent=t;}};
    const body=sec.querySelector('.pbody')||sec,ck=el('input'),lb=el('label','');ck.type='checkbox';ck.id='trkFull';ck.checked=!!localStorage.getItem('raby_pr_trkfull');ck.onchange=()=>{localStorage.setItem('raby_pr_trkfull',ck.checked?'1':'');};lb.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin:4px 0';lb.append(ck,c.kind==='text'?'也跟著變大變小（文字不會跟著轉）':'也跟著變大變小、轉動');body.append(b,lb);}catch(e){}};
})();

/* v141 綠幕／藍幕去背（像專業剪輯軟體的「超級鍵」做法，自己寫）：片段 c.key={col 背景色,tol 範圍,soft 邊緣柔和,spill 去掉色邊,choke 收邊,view 'mask' 看黑白遮罩}（換新物件）。
   每格把來源畫到暫存畫布（預覽長邊最多 1280，匯出整張），轉 YCbCr，跟背景色在色度（CbCr）上的距離決定透明度（tol～tol+soft 之間柔和），
   太暗或太亮的地方色度不可靠，距離按亮度差補一點；去色邊＝把顏色在「背景色色度方向」上的分量拿掉（主體邊上反射的綠光），收邊＝透明度整體往內縮。
   在 renderClip 最外層換掉 src，所以位置、縮放、調色、轉場、穩定畫面照常。舊的特效「綠幕去背」還在（只認綠色）。 */
(function(){
  const pool=new Map();
  const ycc=(r,g,b)=>[.299*r+.587*g+.114*b,-.168736*r-.331264*g+.5*b,.5*r-.418688*g-.081312*b];
  function hexRgb(h){const m=/^#?([0-9a-f]{6})$/i.exec(h||'');if(!m)return[0,177,64];const v=parseInt(m[1],16);return[v>>16,(v>>8)&255,v&255];}
  function keyFrame(d,n,K){const [kr,kg,kb]=hexRgb(K.col),[ky,kcb,kcr]=ycc(kr,kg,kb),kc=Math.hypot(kcb,kcr)||1,ux=kcb/kc,uy=kcr/kc;
    const t0=(K.tol??40)/100*kc,t1=t0+Math.max(1,(K.soft??30)/100*kc),sp=(K.spill??50)/100,ch=(K.choke??0)/100,mask=K.view==='mask';
    for(let i=0;i<n*4;i+=4){const r=d[i],g=d[i+1],b=d[i+2],y=.299*r+.587*g+.114*b,cb=-.168736*r-.331264*g+.5*b,cr=.5*r-.418688*g-.081312*b;
      const dc=Math.hypot(cb-kcb,cr-kcr)+Math.abs(y-ky)*.25;let a=dc<=t0?0:dc>=t1?1:(dc-t0)/(t1-t0);a=a*a*(3-2*a);if(ch)a=Math.max(0,Math.min(1,(a-ch)/(1-ch)));
      if(sp&&a>0){/* 去色邊：色度往背景色方向的分量拿掉 */const pr=cb*ux+cr*uy;if(pr>0){const k=pr*Math.min(1.4,sp*2),ncb=cb-ux*k,ncr=cr-uy*k;d[i]=y+1.402*ncr;d[i+1]=y-.344136*ncb-.714136*ncr;d[i+2]=y+1.772*ncb;}}
      if(mask){const v=a*255;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}else d[i+3]=d[i+3]*a;}}
  /* 自動找背景色：畫面四邊一圈的點，挑彩度高的那群取中位數 */
  function autoColor(src,sw,sh){const w=160,h=Math.max(8,Math.round(160*sh/sw)),k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d');x.drawImage(src,0,0,w,h);const d=x.getImageData(0,0,w,h).data,S=[];
    for(let y=0;y<h;y++)for(let X=0;X<w;X++){if(y>h*.12&&y<h*.88&&X>w*.12&&X<w*.88)continue;const i=(y*w+X)*4,[,cb,cr]=ycc(d[i],d[i+1],d[i+2]);const c=Math.hypot(cb,cr);if(c>25)S.push([d[i],d[i+1],d[i+2],Math.atan2(cr,cb)]);}
    if(S.length<20)return null;const bins=new Array(12).fill(0);S.forEach(s=>bins[Math.floor(((s[3]+Math.PI)/(2*Math.PI))*12)%12]++);const bi=bins.indexOf(Math.max(...bins));const Q=S.filter(s=>Math.floor(((s[3]+Math.PI)/(2*Math.PI))*12)%12===bi);
    const med=j=>Q.map(q=>q[j]).sort((a,b)=>a-b)[Q.length>>1];return'#'+[med(0),med(1),med(2)].map(v=>v.toString(16).padStart(2,'0')).join('');}
  window.prKeyAuto=autoColor;
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&c.key&&c.key.on!==false&&src&&sw>0&&sh>0&&c.kind!=='text'){
      const full=!!exporting||fullDraw.on,k=full?1:Math.min(1,1280/Math.max(sw,sh)),w=Math.max(2,Math.round(sw*k)),h=Math.max(2,Math.round(sh*k));
      const key=c.id+':'+w+'x'+h;let cv=pool.get(key);if(!cv){if(pool.size>12)pool.clear();cv=document.createElement('canvas');cv.width=w;cv.height=h;pool.set(key,cv);}
      const lm=c.key.bg==='black'||c.key.bg==='white',o=window.rabyVidFx&&rabyVidFx[lm?'luma':'key'](src,w,h,{...c.key,col:hexRgb(c.key.col),mask:c.key.view==='mask'}),g=cv.getContext('2d',{willReadFrequently:!o});g.clearRect(0,0,w,h);if(o)g.drawImage(o,0,0);else{g.drawImage(src,0,0,w,h);const id=g.getImageData(0,0,w,h);(lm?rabyFxBg.lumaData:keyFrame)(id.data,w*h,c.key);g.putImageData(id,0,0);}
      return _rc.call(this,x,W,H,c,cv,sw,sh,t,sp);}
    return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  async function frameOf(c){const m=mediaOf(c);if(!m)throw new Error('找不到素材');if(m.kind==='image'){const im=new Image();im.src=m.url;await im.decode();return{src:im,w:im.naturalWidth,h:im.naturalHeight};}
    const v=document.createElement('video');v.muted=true;v.preload='auto';v.src=m.url;await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到影片'));setTimeout(res,8000);});
    const lt=clamp(P.t,c.start,c.start+c.dur-.01);await new Promise(res=>{v.onseeked=res;v.currentTime=clamp(srcAt(c,lt),0,(m.dur||1e9)-.05);setTimeout(res,3000);});
    const k=document.createElement('canvas');k.width=v.videoWidth;k.height=v.videoHeight;k.getContext('2d').drawImage(v,0,0);v.removeAttribute('src');v.load();return{src:k,w:k.width,h:k.height};}
  async function setKey(c,o={}){if(!c||c.kind==='text'||c.kind==='nest')throw new Error('先選一段影片或圖片');if(o.off){c.key=null;return{off:true};}
    if(['black','white','黑','白'].includes(o.color)||(c.key&&c.key.bg&&!o.color)){const K={tol:8,den:0,view:'result',...(c.key&&c.key.bg?c.key:{})};if(o.color)K.bg=/black|黑/.test(o.color)?'black':'white';if(o.tolerance!=null)K.tol=clamp(+o.tolerance,0,100);if(o.density!=null)K.den=clamp(+o.density,0,100);if(o.view)K.view=o.view==='mask'?'mask':'result';c.key=K;return{...K};}
    if(c.key&&c.key.bg)c.key=null;
    const K={...(c.key||{col:'#00b140',tol:40,soft:30,spill:50,choke:0,view:'result'})};
    if(o.color&&o.color!=='auto')K.col=/^#?[0-9a-f]{6}$/i.test(o.color)?('#'+o.color.replace('#','')):({green:'#00b140',綠:'#00b140',blue:'#0047bb',藍:'#0047bb'})[o.color]||K.col;
    if(o.color==='auto'||(!c.key&&!o.color)){const f=await frameOf(c),a=autoColor(f.src,f.w,f.h);if(a)K.col=a;else if(o.color==='auto')throw new Error('畫面邊上找不到明顯的綠色或藍色背景');}
    if(o.tolerance!=null)K.tol=clamp(+o.tolerance,0,100);if(o.softness!=null)K.soft=clamp(+o.softness,1,100);if(o.spill!=null)K.spill=clamp(+o.spill,0,100);if(o.choke!=null)K.choke=clamp(+o.choke,0,90);if(o.view)K.view=o.view==='mask'?'mask':'result';
    c.key=K;return{...K};}
  window.prSetKey=setKey;
  reg('clip.key','去背：把影片或圖片裡的綠幕、藍幕、黑底、白底變透明（可調範圍、邊緣、去掉色邊）','clip（不給＝選取的）, color（"auto" 自動找綠藍、"green"、"blue"、"black"、"white" 或 #色碼）, density（黑底白底加濃 0-100）, tolerance（範圍 0-100，預設 40）, softness（邊緣柔和 1-100）, spill（去掉色邊 0-100）, choke（收邊 0-90）, view（"mask" 看黑白遮罩／"result"）, off（true＝取消）',
    async a=>{const c=a&&a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();return await setKey(c,a||{});});
  /* v529 特效素材自動去底：片段放到別的畫面上面時看素材四邊是什麼底色，黑底、白底、綠底就自動變透明（多記一步，按一次 Ctrl+Z 只退這一步，退掉就不再自動做） */
  const want=new Set(),bgOf=new WeakMap();
  const under=c=>{const v=vTracksUp().map(t=>t.id),i=v.indexOf(c.track);return i>0&&P.clips.some(k=>k!==c&&k.kind!=='text'&&(k.nest||null)===(c.nest||null)&&v.indexOf(k.track)>=0&&v.indexOf(k.track)<i&&k.start<c.start+c.dur&&k.start+k.dur>c.start);};
  function mediaBg(m){if(!bgOf.has(m))bgOf.set(m,(async()=>{if(!m||!m.url||m.missing)return'';if(m.bgk!=null)return m.bgk;if(m.alpha)return'alpha';if(m.kind==='video')return rabyFxBg.scan(m.url,m.name);if(m.kind==='image'){const i=new Image();i.src=m.url;await i.decode();return rabyFxBg.still(i,m.name);}return'';})().catch(()=>''));return bgOf.get(m);}
  const fxAble=c=>c.kind!=='text'&&c.kind!=='nest'&&!c.key&&!c.mg&&!c.gfx&&!c.shp&&!c.cred&&!isAdjClip(c)&&(!c.blend||c.blend==='normal')&&!(c.fx||[]).some(f=>f.t==='chroma');
  async function autoBg(){for(const c of P.clips.slice()){if(!want.delete(c.id)||!fxAble(c)||!under(c))continue;const m=mediaOf(c);if(!m||m.missing||(m.kind!=='video'&&m.kind!=='image'))continue;const b=await mediaBg(m),k=P.clips.find(q=>q.id===c.id);if(!k||!fxAble(k)||!under(k)||exporting||!rabyFxBg.auto(b,m.kind==='image',m.name))continue;
      try{did.add(k.id);await setKey(k,{color:b==='green'||b==='blue'?'auto':b});P._lbl='特效底色自動變透明';commit();buildProps();draw();toast(`這是${rabyFxBg.NAME[b]}的素材，底色已自動變透明。不要的話按 Ctrl+Z，或在右邊「綠幕、黑底、白底去背」調`);}catch(e){}}}
  /* 只看「新放進來」或「換到別條軌道」的片段；開專案、復原、從同一段切出來的不算 */
  let abT=0;const did=new Set(),_cAB=commit;commit=function(){const old=hist[hi]?hist[hi].clips:null,by=old&&new Map(old.map(k=>[k.id,k]));
    for(const c of P.clips){const o=by&&by.get(c.id),cut=by&&!o&&old.some(k=>k.mid===c.mid&&k.track===c.track&&k.start<=c.start+.01&&k.start+k.dur>=c.start+c.dur-.01);if(by&&!cut&&(!o||o.track!==c.track&&!did.has(c.id)))want.add(c.id);}
    const r=_cAB.apply(this,arguments);clearTimeout(abT);abT=setTimeout(autoBg,60);return r;};
  window.prFxBg={mediaBg};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=sel(),B=$('#props');if(!c||!B||c.kind==='text'||c.kind==='nest'||isAdjClip(c))return;const m=mediaOf(c);if(!m||(m.kind!=='video'&&m.kind!=='image'))return;
    const sec=el('div','psec'),h=el('h4','','綠幕、黑底、白底去背');sec.dataset.sec=h.textContent;if(secClosed.has(h.textContent))sec.classList.add('shut');h.title='點一下收起來／打開';h.onclick=()=>{if(sec.classList.toggle('shut'))secClosed.add(h.textContent);else secClosed.delete(h.textContent);};sec.append(h);
    if(!c.key){const b=uiBtn('開始去背（自動找背景色）',async()=>{b.disabled=true;try{const r=await setKey(c,{});commit();buildProps();toast('已去掉背景色 '+r.col+'。邊上還有一圈就拉「範圍」，主體被吃掉就調小');}catch(e){toast(e.message);b.disabled=false;}});b.id='bKey';b.textContent='綠幕／藍幕（自動找背景色）';
      const q=(t,v,tip)=>{const b=uiBtn(t,async()=>{try{await setKey(c,{color:v});P._lbl=t+'變透明';commit();buildProps();}catch(e){toast(e.message);}});b.dataset.bg=v;b.title=tip;return b;};
      sec.append(el('p','hint','把素材的底色變透明，下面軌道的畫面就會露出來。'),uiRow('',b),uiRow('',q('黑底','black','煙、火、光、粒子這種黑底的特效素材：黑色變透明'),q('白底','white','白底的墨水、紙屑、手寫字：白色變透明')));}
    else if(c.key.bg){const K=()=>c.key,setk=(k,v)=>{c.key={...c.key,[k]:v};};
      sec.append(uiRow('底色',uiSelect(()=>K().bg,v=>setk('bg',v),[['black','黑底（黑色變透明）'],['white','白底（白色變透明）']])),uiRow('去乾淨',uiRange(()=>K().tol,v=>setk('tol',v),0,100)),uiRow('加濃',uiRange(()=>K().den||0,v=>setk('den',v),0,100)),
        uiRow('看',uiSelect(()=>K().view||'result',v=>setk('view',v),[['result','結果'],['mask','黑白遮罩（白＝留下）']])),uiRow('',uiBtn('取消去背',()=>{c.key=null;did.add(c.id);commit();buildProps();})));
      sec.append(el('p','hint','底還看得到一層灰就把「去乾淨」拉大。素材裡本來就是黑色（白色）的東西也會變透明。'));}
    else{const K=()=>c.key,setk=(k,v)=>{c.key={...c.key,[k]:v};};
      sec.append(uiRow('背景色',uiColor(()=>K().col,v=>setk('col',v)),uiBtn('自動找',async()=>{try{await setKey(c,{color:'auto'});commit();buildProps();}catch(e){toast(e.message);}})),
        uiRow('範圍',uiRange(()=>K().tol,v=>setk('tol',v),0,100)),uiRow('邊緣柔和',uiRange(()=>K().soft,v=>setk('soft',v),1,100)),uiRow('去掉色邊',uiRange(()=>K().spill,v=>setk('spill',v),0,100)),uiRow('收邊',uiRange(()=>K().choke,v=>setk('choke',v),0,90)),
        uiRow('看',uiSelect(()=>K().view||'result',v=>setk('view',v),[['result','結果'],['mask','黑白遮罩（白＝留下）']])),uiRow('',uiBtn('取消去背',()=>{c.key=null;commit();buildProps();})));
      sec.append(el('p','hint','不是 AI 去背：背景要是一片接近的顏色。主體穿綠色、頭髮細的地方可能要調「範圍」「邊緣柔和」。'));}
    const after=[...B.querySelectorAll('.psec')].find(s=>s.dataset.sec==='畫面');if(after)after.after(sec);else B.append(sec);refreshProps();}catch(e){}};
})();

/* v146 用聲音對齊（像專業剪輯軟體的「依音訊同步」、Final Cut 的同步片段，做法自己寫）：相機的聲音和另外錄的收音（領夾麥、錄音機）、
   兩台相機，都錄到同一段聲音（拍手、講話），用聲音把它們對齊。做法：兩段聲音各算每 2 毫秒的「音量突然變大」程度（對數能量的正向變化，
   不同麥克風音色不同也能比），用 FFT 做互相關找最像的位移，拋物線取小數；最高峰要明顯比第二高（隔 0.1 秒以外）高，不然說找不到。
   只動選取的片段（位置、必要時剪掉前面），參考片段不動。速度要是 1×。 */
(function(){
  const R=500;
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
    for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const p=i+k,q=p+len/2,xr=re[q]*cr-im[q]*ci,xi=re[q]*ci+im[q]*cr;re[q]=re[p]-xr;im[q]=im[p]-xi;re[p]+=xr;im[p]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}}}
  function onset(buf,t0,t1){const sr=buf.sampleRate,st=Math.round(sr/R),a=Math.max(0,Math.floor(t0*sr)),b=Math.min(buf.length,Math.floor(t1*sr)),n=Math.floor((b-a)/st);if(n<R)return null;
    const chs=[];for(let c=0;c<Math.min(2,buf.numberOfChannels);c++)chs.push(buf.getChannelData(c));const e=new Float64Array(n);
    for(let i=0;i<n;i++){let s=0;const o=a+i*st;for(const ch of chs)for(let k=0;k<st;k++){const v=ch[o+k];s+=v*v;}e[i]=Math.log(s/(st*chs.length)+1e-7);}
    const o=new Float64Array(n);for(let i=1;i<n;i++){const d=e[i]-e[i-1];o[i]=d>0?d:0;}let m=0;for(let i=0;i<n;i++)m+=o[i];m/=n;let v=0;for(let i=0;i<n;i++){o[i]-=m;v+=o[i]*o[i];}v=Math.sqrt(v)||1;for(let i=0;i<n;i++)o[i]/=v;return o;}
  /* 回傳 L（秒）：A 在 i 秒的聲音，出現在 B 的 i+L 秒 */
  function xcorr(a,b){let N=1;while(N<a.length+b.length)N<<=1;const ar=new Float64Array(N),ai=new Float64Array(N),br=new Float64Array(N),bi=new Float64Array(N);ar.set(a);br.set(b);fft(ar,ai);fft(br,bi);
    /* B × conj(A) → 反轉換（用正轉換＋取共軛） */for(let i=0;i<N;i++){const r=br[i]*ar[i]+bi[i]*ai[i],m=bi[i]*ar[i]-br[i]*ai[i];ar[i]=r;ai[i]=-m;}fft(ar,ai);
    const val=L=>ar[(L+N)%N]/N;let best=-Infinity,bl=0;const lo=-(a.length-R),hi=b.length-R;for(let L=lo;L<=hi;L++){const v=val(L);if(v>best){best=v;bl=L;}}
    let sec=-Infinity;const gap=R/10;for(let L=lo;L<=hi;L++)if(Math.abs(L-bl)>gap){const v=val(L);if(v>sec)sec=v;}
    const y0=val(bl-1),y2=val(bl+1),den=y0-2*best+y2,fr=den<0?.5*(y0-y2)/den:0;return{L:(bl+fr)/R,score:best,ratio:sec>0?best/sec:99};}
  const hasAudio=c=>{if(!c||c.kind==='text'||c.kind==='nest')return false;const m=mediaOf(c);return m&&(m.kind==='video'||m.kind==='audio')&&!(typeof isAdjClip==='function'&&isAdjClip(c));};
  function pickRef(c){const end=x=>x.start+x.dur;let best=null,bs=-1;for(const o of P.clips){if(o===c||o.track===c.track||!hasAudio(o)||o.nest)continue;const ov=Math.min(end(o),end(c))-Math.max(o.start,c.start),s=ov>0?ov:-Math.abs(o.start-c.start)/1000;if(s>bs){bs=s;best=o;}}return best;}
  async function syncAudio(c,ref){if(!hasAudio(c))throw new Error('選的片段沒有聲音');ref=ref||pickRef(c);if(!ref)throw new Error('找不到另一條軌道上有聲音的片段可以對齊（要放在不同軌道）');if(!hasAudio(ref))throw new Error('參考的片段沒有聲音');
    if((c.speed||1)!==1||(ref.speed||1)!==1)throw new Error('有改過速度的片段不能用聲音對齊，先把速度改回 1×');
    if(typeof trackLocked==='function'&&trackLocked(c))throw new Error('這條軌道鎖住了');
    const ma=mediaOf(ref),mb=mediaOf(c),[A,B]=await Promise.all([decodeAudioOf(ma),decodeAudioOf(mb)]);if(!A||!B)throw new Error('讀不到聲音（檔案太大或格式不支援）');
    const a0=ref.in||0,a1=Math.min(A.duration,a0+Math.min(ref.dur,300)),oa=onset(A,a0,a1),ob=onset(B,0,Math.min(B.duration,1500));if(!oa||!ob)throw new Error('聲音太短（至少要 1 秒）');
    const r=xcorr(oa,ob);if(r.ratio<1.25||r.score<.08)throw new Error('找不到兩段相同的聲音（要錄到同一段聲音，例如拍手、講話）');
    /* 參考片段裡 i 秒的聲音在 B 素材 (i+L) 秒；要在時間軸同一點：start = ref.start + c.in − L（以 a0 起算） */
    /* 參考片段開頭（素材 a0 秒）在時間軸 ref.start；B 素材 t 秒在時間軸 start+(t−in)。同一個聲音要在同一點：start = ref.start − L + in */
    let inn=c.in||0,st=ref.start-r.L+inn,dur=c.dur;if(st<0){inn-=st;dur+=st;st=0;}if(dur<.1)throw new Error('對齊後這段幾乎不剩了（聲音在參考片段開始之前）');
    const clash=P.clips.find(o=>o!==c&&o.track===c.track&&(o.nest||null)===(c.nest||null)&&o.start<st+dur-1e-3&&o.start+o.dur>st+1e-3);if(clash)throw new Error('對齊後會跟同一條軌道的其他片段重疊，先把它移到空的軌道');
    const old={start:c.start,in:c.in||0};c.start=st;c.in=inn;c.dur=dur;dropEl&&dropEl(c.id);return{ref:ref.id,offset:+r.L.toFixed(3),start:+st.toFixed(3),in:+inn.toFixed(3),moved:+(st-old.start).toFixed(3),confidence:+r.ratio.toFixed(2)};}
  window.prSyncAudio=syncAudio;
  reg('clip.syncAudio','用聲音對齊：把選取的片段（另外錄的聲音、第二台相機）照聲音對齊到另一條軌道的片段','clip（要移動的片段 id，預設選取的）, ref（參考片段 id，不給＝自動找別條軌道上時間重疊最多、有聲音的）',async a=>{
    const c=P.clips.find(x=>x.id===+(a.clip||P.sel));if(!c)throw new Error('先選一個片段');const ref=a.ref!=null?P.clips.find(x=>x.id===+a.ref):null;if(a.ref!=null&&!ref)throw new Error('找不到參考片段');return syncAudio(c,ref);});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=P.clips.find(x=>x.id===P.sel);if(!hasAudio(c))return;const Pp=$('#props');const h=[...Pp.querySelectorAll('h4')].find(x=>/^聲音/.test(x.textContent.trim()));if(!h)return;
    const b=uiBtn('用聲音對齊',async()=>{b.disabled=true;toast('正在比對聲音…');try{const r=await syncAudio(c);commit();const ref=P.clips.find(x=>x.id===r.ref);toast('已對齊到「'+(ref&&mediaOf(ref)?mediaOf(ref).name:'參考片段')+'」，'+(Math.abs(r.moved)>=.005?'移動 '+r.moved.toFixed(2)+' 秒':'位置不用動')+(r.in>0.005?'、前面剪掉 '+r.in.toFixed(2)+' 秒':'')+'（相似度 '+r.confidence+' 倍，越高越可靠）');}catch(e){toast(e.message);}b.disabled=false;});
    b.id='bSyncA';b.title='另外錄的聲音或第二台相機：照聲音自動對齊到別條軌道上的片段（要錄到同一段聲音）';const sec=h.parentNode,box=sec&&sec.querySelector('.dnBox');if(box)box.after(b);else if(sec&&sec.classList.contains('psec'))sec.append(b);else h.after(b);}catch(e){}};
})();
/* v152 剪輯工具（學專業剪輯軟體的修剪做法）：P.etool＝sel 選取（V）／ripple 波紋修剪（B）／roll 滾動修剪（N）／slip 內滑（Y）／slide 外滑（U）。
   拖曳時每次從按下那一刻的片段狀態重算（trimOp），所以來回拖不會累積誤差。指令 clip.ripple／clip.roll／clip.slip／clip.slide、edit.tool。 */
(function(){
  P.etool='sel';const EPS=.03,MIN=.1;
  const spd=c=>c.speed||1,same=c=>P.clips.filter(k=>k.id!==c.id&&k.track===c.track&&(k.nest||0)===(c.nest||0));
  const head=c=>hasSrc(c)&&c.kind!=='nest'?(c.in||0)/spd(c):Infinity,tail=c=>{if(!hasSrc(c)||c.kind==='nest')return Infinity;const m=mediaOf(c);return m?(m.dur-(c.in||0))/spd(c)-c.dur:Infinity;};
  const prevOf=c=>same(c).find(k=>Math.abs(k.start+k.dur-c.start)<EPS),nextOf=c=>same(c).find(k=>Math.abs(k.start-(c.start+c.dur))<EPS);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const trimL=(c,d)=>{c.start+=d;c.dur-=d;if(hasSrc(c)&&c.kind!=='nest')c.in=(c.in||0)+d*spd(c);};
  // 回傳實際用到的位移（受素材長度、最短 0.1 秒限制）
  const OPS={
    ripple(c,side,d){const after=same(c).filter(k=>k.start>=c.start+c.dur-EPS);let dd;
      if(side==='r'){dd=clamp(d,MIN-c.dur,tail(c));c.dur+=dd;after.forEach(k=>k.start+=dd);}
      else{dd=clamp(d,-head(c),c.dur-MIN);if(hasSrc(c)&&c.kind!=='nest')c.in=(c.in||0)+dd*spd(c);c.dur-=dd;after.forEach(k=>k.start-=dd);}
      return dd;},
    roll(c,side,d){const a=side==='r'?c:prevOf(c),b=side==='r'?nextOf(c):c;if(!a||!b)throw new Error('這一邊沒有緊接著的片段，滾動修剪要在兩段接在一起的地方用（可以改用一般拖曳或波紋修剪）');
      const dd=clamp(d,Math.max(MIN-a.dur,-head(b)),Math.min(b.dur-MIN,tail(a)));a.dur+=dd;trimL(b,dd);return dd;},
    slip(c,side,d){if(!hasSrc(c)||c.kind==='nest')throw new Error('內滑只能用在影片和聲音（圖片、字幕沒有前後內容可以滑）');
      const m=mediaOf(c),lo=-(m.dur-(c.in||0))+c.dur*spd(c),hi=c.in||0;const dIn=clamp(-d*spd(c),-hi,-lo);c.in=(c.in||0)+dIn;return-dIn/spd(c);},
    slide(c,side,d){const p=prevOf(c),n=nextOf(c);if(!p&&!n)throw new Error('外滑要用在前後有接著片段的地方（前後片段會跟著變長變短）');
      let lo=-c.start,hi=Infinity;if(p)lo=Math.max(lo,MIN-p.dur,-Infinity);if(p)hi=Math.min(hi,tail(p));if(n){hi=Math.min(hi,n.dur-MIN);lo=Math.max(lo,-head(n));}
      if(!p){const pe=same(c).filter(k=>k.start+k.dur<=c.start+EPS).reduce((a,k)=>Math.max(a,k.start+k.dur),0);lo=Math.max(lo,pe-c.start);}
      if(!n){const ns=same(c).filter(k=>k.start>=c.start+c.dur-EPS).reduce((a,k)=>Math.min(a,k.start),Infinity);hi=Math.min(hi,ns-c.start-c.dur);}
      const dd=clamp(d,lo,hi);if(p)p.dur+=dd;c.start+=dd;if(n)trimL(n,dd);return dd;}};
  window.prTrim=OPS;
  const NAMES={sel:'選取',ripple:'波紋修剪',roll:'滾動修剪',slip:'內滑',slide:'外滑'},KEYS={sel:'v',ripple:'b',roll:'n',slip:'y',slide:'u'};
  const TIPS={sel:'一般拖曳：移動片段、拉頭尾改長度',ripple:'拉片段頭尾改長度，後面的片段自動跟著往前／往後，不留空隙',roll:'拉兩段接在一起的地方，前一段變長、後一段就變短（總長不變）',slip:'拖片段本身：位置和長度不變，換成素材裡前面或後面的內容',slide:'拖片段本身：內容不變，在前後兩段之間左右移動（前後片段自動變長變短）'};
  const _cd=clipDrag;
  clipDrag=function(e,c,mode){const t=P.etool;if(t==='sel'||e.button!==0||e.altKey)return _cd.apply(this,arguments);
    const useMove=t==='slip'||t==='slide',useEdge=t==='ripple'||t==='roll';if((useMove&&mode!=='move')||(useEdge&&mode==='move'))return _cd.apply(this,arguments);
    e.stopPropagation();if(P.sel!==c.id){P.sel=c.id;markSel();buildProps();}
    if(trackLocked(c)){toast('「'+trackOf(c.track).name+'」鎖住了，要先解開');return;}
    if(c.kind==='nest'&&t!=='ripple'){toast('巢狀片段不能用'+NAMES[t]+'，請用一般拖曳');return;}
    const snapAll=P.clips.map(k=>[k,cpClip(k)]),x0=e.clientX;let moved=false,err=null,last=0;
    const reset=()=>snapAll.forEach(([k,o])=>{k.start=o.start;k.dur=o.dur;k.in=o.in;});
    const paint=()=>snapAll.forEach(([k])=>{const d=document.querySelector(`.clip[data-id="${k.id}"]`);if(d){d.style.left=(k.start*P.pps)+'px';d.style.width=Math.max(4,k.dur*P.pps)+'px';}});
    const mv=ev=>{if(!moved&&Math.abs(ev.clientX-x0)<3)return;moved=true;reset();try{last=OPS[t](c,mode==='move'?null:mode,(ev.clientX-x0)/P.pps);}catch(er){err=er.message;reset();}paint();
      const tip=document.getElementById('trimTip');if(tip){tip.style.display='block';tip.style.left=ev.clientX+14+'px';tip.style.top=ev.clientY-30+'px';tip.textContent=NAMES[t]+' '+(last>=0?'+':'')+last.toFixed(2)+' 秒'+(t==='slip'?'｜素材從 '+((c.in||0)).toFixed(2)+' 秒開始':'');}
      if(t==='slip'||t==='slide'){cancelAnimationFrame(window.__trimRaf);window.__trimRaf=requestAnimationFrame(()=>{try{seekTo(t==='slip'?c.start+.001:c.start+.001);}catch(_){}});}};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);const tip=document.getElementById('trimTip');if(tip)tip.style.display='none';
      if(err){toast(err);return;}if(!moved)return;window.__tlForce=true;commit();};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);};
  function setTool(t){if(!NAMES[t])throw new Error('沒有這個工具：'+t);P.etool=t;document.querySelectorAll('#etools button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));
    const tl=document.getElementById('tlScroll');if(tl)tl.dataset.etool=t;}
  window.prSetTool=setTool;
  reg('edit.tool','換剪輯工具','tool（sel 選取、ripple 波紋修剪、roll 滾動修剪、slip 內滑、slide 外滑）',a=>{setTool(a.tool||'sel');return{nocommit:true,result:{tool:P.etool}};});
  const one=(name,side)=>a=>{const c=cmdClip(a);if(trackLocked(c))throw new Error('軌道鎖住了');const s=side?(a.side==='l'||a.side==='start'?'l':'r'):null;const d=OPS[name](c,s,+a.delta||0);window.__tlForce=true;return{applied:+d.toFixed(3),start:c.start,dur:c.dur,in:c.in};};
  reg('clip.ripple','波紋修剪：改片段頭或尾的長度，後面的片段跟著移','clip、side（l 頭／r 尾）、delta（秒，正＝往右）',one('ripple',1));
  reg('clip.roll','滾動修剪：移動兩段之間的接點（前一段變長、後一段變短）','clip、side（l＝這段開頭那個接點／r＝這段結尾那個接點）、delta（秒）',one('roll',1));
  reg('clip.slip','內滑：位置長度不變，換素材裡前後的內容','clip、delta（秒，正＝片段往右拖＝看到更前面的內容）',one('slip',0));
  reg('clip.slide','外滑：內容不變，在前後片段之間移動','clip、delta（秒）',one('slide',0));
  // 介面：分割按鈕前面一組工具
  const css=document.createElement('style');css.textContent=`#etools{display:inline-flex;gap:2px;background:var(--field,#222);border-radius:var(--r2,8px);padding:2px}#etools button{padding:3px 7px;min-width:0;font-size:12px;background:transparent;border:0}#etools button.on{background:var(--acc,#9b6cff);color:var(--onacc,#fff)}
#trimTip{position:fixed;z-index:99;display:none;background:#000c;color:#fff;font:12px ui-monospace,monospace;padding:3px 8px;border-radius:6px;pointer-events:none}
#tlScroll[data-etool=ripple] .clip .hl,#tlScroll[data-etool=ripple] .clip .hr{background:#f5c84288}#tlScroll[data-etool=roll] .clip .hl,#tlScroll[data-etool=roll] .clip .hr{background:#ff6b6b88}#tlScroll[data-etool=slip] .clip,#tlScroll[data-etool=slide] .clip{cursor:ew-resize}`;document.head.append(css);
  const tip=document.createElement('div');tip.id='trimTip';document.body.append(tip);
  const g=document.createElement('span');g.id='etools';g.title='剪輯工具';
  Object.keys(NAMES).forEach(t=>{const b=document.createElement('button');b.dataset.t=t;b.textContent=NAMES[t];b.title=TIPS[t]+'（'+KEYS[t].toUpperCase()+'）';b.onclick=()=>setTool(t);g.append(b);});
  const ref=document.getElementById('bSplit');if(ref)ref.before(g);setTool('sel');
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    const t=Object.keys(KEYS).find(x=>KEYS[x]===e.key.toLowerCase());if(!t)return;e.preventDefault();setTool(t);toast(NAMES[t]+'：'+TIPS[t]);});
})();
/* v156 多機位剪輯（學專業剪輯軟體的多機位做法）：兩台以上相機（不同軌道、時間重疊、已經對齊好，例如用「用聲音對齊」）
   → 按「多機位」，播放時按 1、2、3… 切換（畫面上即時只顯示那一台），停下來就在新的「多機位」軌道剪好一段一段；
   每段記得 c.mc={ang:[{mid,off,sp,name}],a}（off＝那台素材 0 秒在時間軸上的位置），之後選一段按 Ctrl+數字或指令 multicam.switch 換成別台。
   聲音：選一台當聲音（其他角度的片段靜音），新軌道的片段本身靜音。 */
(function(){
  let MC=null;// {angles:[clip], cuts:[[t,a]], audio, rec, bar}
  const vis=c=>c&&c.kind!=='text'&&hasSrc(c)&&(mediaOf(c)||{}).kind!=='image'&&(mediaOf(c)||{}).kind!=='audio';
  function pickAngles(ids){let l;if(ids&&ids.length)l=ids.map(id=>P.clips.find(c=>c.id===+id||c.id===id)).filter(Boolean);
    else{const t=P.t;l=P.clips.filter(c=>vis(c)&&!c.nest&&trackOf(c.track).kind==='v'&&c.start<=t+1e-3&&c.start+c.dur>t);if(l.length<2){const s=P.clips.find(c=>c.id===P.sel);if(s&&vis(s))l=P.clips.filter(c=>vis(c)&&!c.nest&&trackOf(c.track).kind==='v'&&c.start<s.start+s.dur&&c.start+c.dur>s.start);}}
    const seen=new Set();l=l.filter(c=>{if(seen.has(c.track))return false;seen.add(c.track);return true;});
    // 軌道由下往上＝1、2、3…
    const order=vTracksUp().map(t=>t.id);l.sort((a,b)=>order.indexOf(a.track)-order.indexOf(b.track));return l.slice(0,9);}
  const angName=(c,i)=>(i+1)+' '+((trackOf(c.track)||{}).name||c.track);
  function build(angles,cuts,audio){if(angles.length<2)throw new Error('至少要兩台相機（兩條影片軌上時間重疊的影片）');
    const A=angles.map(c=>({mid:c.mid,off:c.start-(c.in||0)/(c.speed||1),sp:c.speed||1,name:(trackOf(c.track)||{}).name||c.track,fit:c.fit,s:c.start,e:c.start+c.dur}));
    const T0=Math.min(...A.map(a=>a.s)),T1=Math.max(...A.map(a=>a.e));
    cuts=(cuts||[]).map(([t,a])=>[Math.max(T0,Math.min(T1,+t)),Math.max(0,Math.min(A.length-1,a|0))]).sort((x,y)=>x[0]-y[0]);if(!cuts.length||cuts[0][0]>T0+1e-3)cuts.unshift([T0,cuts.length?cuts[0][1]:0]);
    // 同一個時間只留最後一個、相同角度併掉
    const cs=[];for(const c of cuts){if(cs.length&&Math.abs(cs[cs.length-1][0]-c[0])<.04){cs[cs.length-1][1]=c[1];continue;}if(cs.length&&cs[cs.length-1][1]===c[1])continue;cs.push(c);}
    const tr=addTrack('v');tr.name='多機位';const out=[];
    // 每段再照各台有畫面的範圍切細：選的那台有畫面就用它，沒有就用別台有的；相鄰同一台併起來
    const pieces=[];for(let i=0;i<cs.length;i++){const[s0,want]=cs[i],s1=i+1<cs.length?cs[i+1][0]:T1;const bs=[s0,s1];A.forEach(a=>{if(a.s>s0&&a.s<s1)bs.push(a.s);if(a.e>s0&&a.e<s1)bs.push(a.e);});bs.sort((x,y)=>x-y);
      for(let j=0;j+1<bs.length;j++){const p0=bs[j],p1=bs[j+1];if(p1-p0<1e-3)continue;const cov=k=>A[k].s<=p0+1e-3&&A[k].e>=p1-1e-3;let ai=want;if(!cov(ai)){const k=A.findIndex((_,k)=>cov(k));if(k<0)continue;ai=k;}
        const L=pieces[pieces.length-1];if(L&&L[2]===ai&&Math.abs(L[1]-p0)<1e-3)L[1]=p1;else pieces.push([p0,p1,ai]);}}
    for(const[a0,a1,ai]of pieces){if(a1-a0<.04)continue;
      const a=A[ai],src=angles[ai],c=cpClip(src);c.id=uid++;c.track=tr.id;c.start=a0;c.dur=a1-a0;c.in=(a0-a.off)*a.sp;c.mute=true;delete c.tr;delete c.kf;delete c.ek;delete c.fadeIn;delete c.fadeOut;delete c.vk;delete c.axf;
      c.mc={ang:A.map(({mid,off,sp,name,fit})=>({mid,off,sp,name,fit})),a:ai};P.clips.push(c);out.push(c);}
    // 原本那幾台：只有角度片段的軌道整條藏起來；聲音只留選的那一台
    const ids=new Set(angles.map(c=>c.id));for(const t of new Set(angles.map(c=>c.track))){if(P.clips.filter(c=>c.track===t).every(c=>ids.has(c.id)))trackOf(t).hide=true;}
    angles.forEach((c,i)=>{c.mute=audio==null?i!==0:i!==audio;});
    window.__tlForce=true;return{track:tr.id,clips:out.length,cuts:cs.map(([t,a])=>[+t.toFixed(2),a+1])};}
  function switchAngle(c,a){if(!c||!c.mc)throw new Error('先選多機位軌道上的一段');const A=c.mc.ang;if(!(a>=0&&a<A.length))throw new Error('只有 '+A.length+' 台');const g=A[a];c.mid=g.mid;c.speed=g.sp;c.in=(c.start-g.off)*g.sp;c.fit=g.fit;c.mc={...c.mc,a};
    const m=mediaOf(c);if(m&&(c.in<0||c.in+c.dur*c.speed>m.dur+.05))toast('這台在這段時間沒有拍到完整的畫面，前後可能是黑的');window.__tlForce=true;}
  // 即時切換
  function bar(){const b=document.createElement('div');b.id='mcBar';b.style.cssText='position:fixed;width:max-content;max-width:calc(100vw - 16px);flex-wrap:wrap;box-sizing:border-box;left:50%;transform:translateX(-50%);bottom:350px;z-index:70;display:flex;gap:6px;align-items:center;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:14px;padding:8px 10px;box-shadow:0 12px 40px #0008;font-size:13px;color:var(--tx,#eee)';
    const lab=document.createElement('b');lab.textContent='多機位';b.append(lab);
    MC.angles.forEach((c,i)=>{const x=document.createElement('button');x.dataset.a=i;x.textContent=angName(c,i);x.title='按 '+(i+1)+' 切到這台';x.onclick=()=>pick(i);b.append(x);});
    const au=document.createElement('select');au.title='整支用哪一台的聲音';MC.angles.forEach((c,i)=>au.append(new Option('聲音：'+angName(c,i),i)));au.value=MC.audio;au.onchange=()=>{MC.audio=+au.value;au.blur();};
    const go=document.createElement('button');go.className='pri';go.textContent='▶ 播放並切換';go.onclick=()=>{if(P.playing)pause();else{MC.rec=true;play();}};
    const gb=document.createElement('button');gb.id='mcGridB';gb.textContent='全部一起看';gb.title='預覽區排成格子，每一台同時播；點一格就切過去';if(gOn)gb.classList.add('pri');gb.onclick=()=>gridSet(!gOn);b.append(gb);
    const done=document.createElement('button');done.textContent='完成';done.title='照記下來的切換剪好（Enter）';done.onclick=()=>finish();
    const no=document.createElement('button');no.textContent='取消';no.onclick=()=>end(false);
    const tip=document.createElement('span');tip.style.cssText='color:var(--mut,#999);font-size:11px';tip.textContent='播放時按 1～'+MC.angles.length+' 切換';
    b.append(au,go,done,no,tip);document.body.append(b);return b;}
  function show(a){MC.cur=a;MC.angles.forEach((c,i)=>{const t=trackOf(c.track);if(t)t.hide=i!==a;});MC.bar.querySelectorAll('button[data-a]').forEach(x=>{x.classList.toggle('pri',+x.dataset.a===a);});}
  function pick(a){if(!MC||a>=MC.angles.length)return;show(a);const t=P.t;MC.cuts=MC.cuts.filter(([x])=>!(P.playing?false:Math.abs(x-t)<.04));MC.cuts.push([t,a]);}
  function start(ids){if(MC)return;const angles=pickAngles(ids);if(angles.length<2)return toast('要兩台以上：把各台相機的影片放在不同影片軌、時間對齊（可以用「用聲音對齊」），播放頭停在它們都有畫面的地方再按');
    MC={angles,cuts:[],audio:0,saved:TRACKS.map(t=>({id:t.id,hide:!!t.hide})),cur:0};MC.bar=bar();const t0=Math.min(...angles.map(c=>c.start));seek(t0);MC.cuts.push([t0,0]);show(0);if(gOn)gridOn();
    toast('多機位：按播放，看到想換的時候按 1～'+angles.length+'；按完成就會剪好');}
  function end(keep){if(!MC)return;if(P.playing)pause();MC.saved.forEach(s=>{const t=trackOf(s.id);if(t)t.hide=s.hide;});gridOff();MC.bar.remove();const m=MC;MC=null;if(!keep){window.__tlForce=true;afterChangeSafe();}return m;}
  const afterChangeSafe=()=>{try{buildTL();}catch(e){}};
  function finish(){const m=end(true);if(!m)return;try{const r=build(m.angles,m.cuts,m.audio);commit();toast('已剪好 '+r.clips+' 段在「多機位」軌道。選一段按 Ctrl+數字可以換成別台，也可以用滾動修剪 N 微調切點');}catch(e){toast(e.message);}}
  /* v476 全部一起看：預覽區排成格子，每台一格同時播（自己的靜音影片元件，用預覽小檔），亮框＝現在用的那台，點一格＝切過去 */
  let GR=null,gOn=localStorage.getItem('raby_pr_mcgrid')!=='0';
  function gridOff(){if(!GR)return;cancelAnimationFrame(GR.raf);GR.t.forEach(q=>{q.v.pause();q.v.removeAttribute('src');q.v.load();});GR.box.remove();GR=null;}
  function gridOn(){gridOff();if(!MC)return;const n=MC.angles.length,box=document.createElement('div');box.id='mcGrid';const wide=P.w>P.h,col=n<=2?(wide?1:2):n<=4?(wide?2:n):n<=6?3:wide?3:5;box.style.cssText='position:absolute;inset:0;z-index:6;background:#0b0c0e;display:grid;gap:6px;padding:8px;grid-template-columns:repeat('+col+',1fr);grid-auto-rows:1fr';
    const pv=document.getElementById('pv');if(getComputedStyle(pv).position==='static')pv.style.position='relative';
    const t=MC.angles.map((c,i)=>{const d=document.createElement('div'),v=document.createElement('video'),m=mediaOf(c),s=document.createElement('span');d.dataset.a=i;d.style.cssText='position:relative;min-height:0;min-width:0;border-radius:8px;overflow:hidden;background:#000;cursor:pointer;outline:3px solid transparent;outline-offset:-3px';v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.proxy||m.url;v.style.cssText='width:100%;height:100%;object-fit:contain;display:block;pointer-events:none';
      s.textContent=angName(c,i);s.style.cssText='position:absolute;left:6px;top:6px;background:#000a;color:#fff;font-size:12px;padding:2px 7px;border-radius:6px;pointer-events:none';d.append(v,s);d.onclick=()=>pick(i);box.append(d);return{d,v,c};});
    pv.append(box);{const a=pv.getBoundingClientRect(),b=MC.bar.getBoundingClientRect(),o=a.bottom-b.top;if(o>0&&o<a.height*.5)box.style.paddingBottom=(o+8)+'px';}MC.bar.querySelectorAll('button').forEach(b=>b.style.whiteSpace='nowrap');GR={box,t,raf:0};const tick=()=>{if(!GR||!MC)return;for(const q of GR.t){const c=q.c,sp=c.speed||1,w=(c.in||0)+(P.t-c.start)*sp,ok=P.t>=c.start-1e-3&&P.t<c.start+c.dur;q.v.style.visibility=ok?'visible':'hidden';q.d.style.outlineColor=+q.d.dataset.a===MC.cur?'var(--acc,#9b6cff)':'transparent';
          if(!ok){if(!q.v.paused)q.v.pause();continue;}const df=Math.abs(q.v.currentTime-w);if(P.playing&&(P.rate||1)>0){q.v.playbackRate=Math.min(16,sp*(P.rate||1));if(q.v.paused)q.v.play().catch(()=>{});if(df>.25&&!q.v.seeking)q.v.currentTime=w+.05;}else{if(!q.v.paused)q.v.pause();if(df>.02&&!q.v.seeking)q.v.currentTime=w;}}
        GR.raf=requestAnimationFrame(tick);};tick();}
  function gridSet(v){gOn=!!v;localStorage.setItem('raby_pr_mcgrid',gOn?'1':'0');if(gOn)gridOn();else gridOff();const b=MC&&MC.bar.querySelector('#mcGridB');if(b)b.classList.toggle('pri',gOn);}
  reg('multicam.grid','多機位切換時，要不要把每一台排成格子一起看','on',a=>{gridSet(a.on!==false);return{nocommit:true,result:{on:gOn,showing:!!GR}};});
  window.prMulticam={start,end,finish,build,switchAngle,get:()=>MC};
  // 從中間重新播放＝後面的切換重錄
  const _play=play;play=function(){if(MC&&!P.playing){const t=P.t;MC.cuts=MC.cuts.filter(c=>c[0]<=t+1e-3);const last=MC.cuts[MC.cuts.length-1];show(last?last[1]:0);}return _play.apply(this,arguments);};
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    const d=/^Digit([1-9])$/.exec(e.code);
    if(MC){if(d&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();pick(+d[1]-1);return;}if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();finish();return;}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false);return;}return;}
    if(d&&(e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey){const c=P.clips.find(x=>x.id===P.sel);if(c&&c.mc){e.preventDefault();e.stopImmediatePropagation();try{switchAngle(c,+d[1]-1);commit();toast('這段換成第 '+d[1]+' 台');}catch(er){toast(er.message);}}}},true);
  reg('multicam.cut','多機位剪輯：照切換時間剪成一段一段放在新軌道','angles（片段 id 陣列，不給＝播放頭上不同影片軌的影片）, cuts（[[秒數, 第幾台（1 起算）], …]）, audio（用第幾台的聲音，預設 1）',a=>{const ang=pickAngles(a.angles);
    return build(ang,(a.cuts||[]).map(([t,k])=>[+t,(+k||1)-1]),a.audio!=null?(+a.audio||1)-1:0);});
  reg('multicam.switch','把多機位軌道上的一段換成別台','clip, angle（第幾台，1 起算）',a=>{const c=cmdClip(a);switchAngle(c,(+a.angle||1)-1);return{clip:c.id,angle:c.mc.a+1};});
  reg('multicam.start','開始多機位即時切換（顯示切換列）','angles（片段 id 陣列，可省略）',a=>{start(a.angles);return{nocommit:true,result:{angles:MC?MC.angles.length:0}};});
  // 按鈕：在「複製」後面
  const ref=document.getElementById('bDup');if(ref){const b=document.createElement('button');b.id='bMulti';b.textContent='多機位';b.title='兩台以上相機（放在不同影片軌、已經對齊）：播放時按 1、2、3 切換，自動剪好';b.onclick=()=>MC?finish():start();ref.after(b);}
  // 屬性面板：多機位片段顯示換台按鈕
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);const c=P.clips.find(x=>x.id===P.sel);if(c&&c.mc){const B=document.getElementById('props');if(B){const box=document.createElement('div');box.className='mcBox';const h=document.createElement('h4');h.textContent='多機位：換成別台';box.append(h);const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px';
      c.mc.ang.forEach((g,i)=>{const x=document.createElement('button');x.textContent=(i+1)+' '+g.name;if(i===c.mc.a)x.className='pri';x.title='Ctrl+'+(i+1);x.onclick=()=>{try{switchAngle(c,i);commit();}catch(e){toast(e.message);}};row.append(x);});box.append(row);B.insertBefore(box,B.children[1]||null);}}return r;};
})();
/* v162 配樂自動配長度（像「重新混音」的做法）：背景音樂太長或太短時，在拍點上找兩個「聽起來很像」的地方，
   中間那段拿掉（太長）或往回跳重複一段（太短），接點用聲音交叉淡化（v110 的 axf），前奏和結尾保留。
   特徵：解碼後降到約 11kHz，每個拍點前後各 4 個半拍的 16 段頻帶能量（自己寫的 FFT 1024），兩個拍點的相似度＝餘弦；
   同一小節位置（差 4 拍的倍數）加分、跟目標長度差越多扣分。最後還差一點就剪尾巴＋淡出。 */
(function(){
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
    for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const p=i+k,q=p+len/2,tr=re[q]*cr-im[q]*ci,ti=re[q]*ci+im[q]*cr;re[q]=re[p]-tr;im[q]=im[p]-ti;re[p]+=tr;im[p]+=ti;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr;}}}}
  const NB=16,N=1024;
  function monoOf(buf){const sr=buf.sampleRate,d=Math.max(1,Math.round(sr/11025)),n=Math.floor(buf.length/d),out=new Float32Array(n),chs=[];for(let c=0;c<buf.numberOfChannels;c++)chs.push(buf.getChannelData(c));
    for(let i=0;i<n;i++){let s=0;for(const ch of chs)for(let k=0;k<d;k++)s+=ch[i*d+k]||0;out[i]=s/(d*chs.length);}return{x:out,sr:sr/d};}
  function bandsAt(M,t,win){const i0=Math.round(t*M.sr)-N/2,re=new Float32Array(N),im=new Float32Array(N);for(let i=0;i<N;i++){const v=M.x[i0+i]||0;re[i]=v*win[i];}fft(re,im);
    const f=new Float32Array(NB),lo=Math.log(60),hi=Math.log(5000);for(let b=0;b<NB;b++){const k0=Math.max(1,Math.floor(Math.exp(lo+(hi-lo)*b/NB)/M.sr*N)),k1=Math.max(k0+1,Math.floor(Math.exp(lo+(hi-lo)*(b+1)/NB)/M.sr*N));let s=0;for(let k=k0;k<k1&&k<N/2;k++)s+=Math.hypot(re[k],im[k]);f[b]=Math.log1p(s/(k1-k0)*10);}return f;}
  async function analyze(m){if(m._rmx)return m._rmx;const buf=await decodeAudioOf(m);if(!buf)throw new Error('讀不到這段聲音');const M=monoOf(buf),D=buf.duration;
    const bt=beatsOf(m),step=bt&&bt.step>.25&&bt.step<1.5?bt.step:.5,first=bt?bt.first%step:0;const beats=[];for(let t=first;t<D;t+=step)beats.push(t);
    const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));
    const half=step/2,ctx=beats.map(t=>{const v=new Float32Array(NB*8);for(let j=-4;j<4;j++)v.set(bandsAt(M,t+j*half+half/2,win),(j+4)*NB);let s=0;for(const q of v)s+=q*q;s=Math.sqrt(s)||1;for(let i=0;i<v.length;i++)v[i]/=s;return v;});
    const rms=beats.map(t=>{let s=0;const i0=Math.round(t*M.sr),n=Math.round(step*M.sr);for(let i=0;i<n;i++){const v=M.x[i0+i]||0;s+=v*v;}return Math.sqrt(s/n);});
    return m._rmx={beats,step,ctx,rms,D,bpm:bt?bt.bpm:0};}
  const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
  /* 找最好的一個接點：short＝要拿掉 need 秒；回傳 {a,b,sim,excess} */
  function bestPair(A,from,to,need,shorten,keep){const B=A.beats,st=A.step;let best=null;const need0=need;
    for(let i=0;i<B.length;i++){const a=B[i];if(a<from+keep||a>to-keep)continue;
      if(shorten){for(let j=i+1;j<B.length;j++){const b=B[j],R=b-a;if(R<need0-Math.max(8,4*st))continue;if(R>need0+1e-6)break;if(b>to-keep)break;/* 拿掉的比需要的少一點，剩下的從尾巴剪掉淡出 */
          const sim=dot(A.ctx[i],A.ctx[j]),bar=(j-i)%4===0?.04:0,lv=Math.abs(A.rms[i]-A.rms[j])/(Math.max(A.rms[i],A.rms[j])||1),sc=sim+bar-.012*(need0-R)-.1*lv;if(!best||sc>best.sc)best={a,b,sim,sc,excess:need0-R};}}
      else{for(let j=i-1;j>=0;j--){const b=B[j],R=a-b;if(R<1.5)continue;if(b<from+keep)break;const n=Math.ceil(need0/R-1e-9);if(n>6)continue;
          const sim=dot(A.ctx[i],A.ctx[j]),bar=(i-j)%4===0?.04:0,lv=Math.abs(A.rms[i]-A.rms[j])/(Math.max(A.rms[i],A.rms[j])||1),ex=n*R-need0,sc=sim+bar-.012*ex-.1*lv-.01*n;if(!best||sc>best.sc)best={a:b,b:a,sim,sc,excess:ex,n};}}}
    return best;}
  async function remix(c,o){o=o||{};if(!c)throw new Error('先點選一段音樂');if(kindOf(c)!=='a'&&!(mediaOf(c)&&mediaOf(c).kind==='audio'))throw new Error('要選聲音（音樂）片段');if(trackLocked(c))throw new Error('這條軌道鎖住了');
    if(Math.abs((c.speed||1)-1)>1e-3)throw new Error('速度要是 1 倍才能自動配長度');const m=mediaOf(c);if(!m)throw new Error('找不到素材');
    const T=o.dur!=null?+o.dur:(()=>{const v=P.clips.filter(k=>k!==c&&k.track==='V1'&&!k.nest);const e=(v.length?v:P.clips.filter(k=>k!==c&&kindOf(k)==='v')).reduce((a,k)=>Math.max(a,k.start+k.dur),0);return e-c.start;})();
    if(!(T>3))throw new Error('目標長度太短（至少 3 秒），或影片 1 上沒有影片');
    const A=await analyze(m),from=c.in,end=A.D,avail=end-from,keep=Math.min(6,T*.2);let pieces,info;
    if(Math.abs(avail-T)<.05){pieces=[[from,end]];info={how:'same'};}
    else if(avail>T){const need=avail-T;const p=bestPair(A,from,end,need,true,keep);
      if(!p||need<A.step){pieces=[[from,from+T]];info={how:'trim'};}else{pieces=[[from,p.a],[p.b,end]];info={how:'cut',sim:p.sim,at:[p.a,p.b]};}}
    else{const need=T-avail;const p=bestPair(A,from,end,need,false,Math.min(6,avail*.15));/* 重複的段落不要包到前奏、結尾 */if(!p)throw new Error('找不到可以重複的段落（音樂太短或太亂）');
      pieces=[[from,p.b]];for(let k=0;k<p.n;k++)pieces.push([p.a,k===p.n-1?end:p.b]);info={how:'loop',sim:p.sim,at:[p.a,p.b],n:p.n};}
    // 照順序排起來，最後剪到 T
    let t=c.start;const out=[];for(const[s,e]of pieces){if(t-c.start>=T-1e-3)break;const d=Math.min(e-s,T-(t-c.start));out.push({s,d,t});t+=d;}
    const span=[c.start,c.start+T],clash=P.clips.some(k=>k!==c&&!k.nest&&k.track===c.track&&k.start<span[1]-.03&&k.start+k.dur>span[0]+.03&&!(k.remix&&k.remix===c.remix));if(clash)throw new Error('這條軌道後面有別的片段，先挪開或換一條軌道');
    if(c.remix)P.clips=P.clips.filter(k=>k===c||k.remix!==c.remix);
    const g=uid++,tailFade=out.length&&(out[out.length-1].s+out[out.length-1].d<end-.05);
    out.forEach((p,i)=>{const k=i?cpClip(c):c;if(i){k.id=uid++;P.clips.push(k);}k.start=Math.round(p.t*1000)/1000;k.in=p.s;k.dur=Math.round(p.d*1000)/1000;k.remix=g;k.fadeIn=i?0:c.fadeIn||0;k.fadeOut=0;if(i)k.axf=Math.min(.35,A.step*.75);else delete k.axf;});
    const last=out.length?P.clips.find(k=>k.remix===g&&Math.abs(k.start-out[out.length-1].t)<1e-3):c;if(last&&tailFade)last.fadeOut=Math.min(2,last.dur*.5);
    return{target:Math.round(T*100)/100,parts:out.length,how:info.how,bpm:A.bpm,similarity:info.sim!=null?Math.round(info.sim*1000)/1000:null,cut:info.at?info.at.map(v=>Math.round(v*100)/100):null,repeats:info.n||0};}
  window.prRemix=remix;
  reg('audio.remix','配樂自動配長度：在拍點上找聽起來很像的地方，拿掉中間或重複一段，讓音樂剛好跟影片一樣長（前奏、結尾保留）','clip（預設選取的音樂）, dur（目標秒數，預設到影片 1 結尾）',async a=>{const r=await remix(cmdClip(a),a);commit();return r;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||kindOf(c)!=='a')return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='時間');if(!sec)return;
    const b=uiBtn('音樂自動配長度',async()=>{toast('分析音樂中…');try{const r=await remix(c);commit();buildProps();toast(r.how==='cut'?`已拿掉中間一段（${R(r.cut[0])}→${R(r.cut[1])} 秒），音樂剛好 ${R(r.target)} 秒`:r.how==='loop'?`已重複中間一段 ${r.repeats} 次，音樂剛好 ${R(r.target)} 秒`:r.how==='trim'?`只差一點，直接剪尾巴並淡出（${R(r.target)} 秒）`:'長度本來就一樣');}catch(e){toast(e.message);}});
    b.id='bRemix';b.title='音樂太長或太短時，在拍點上找聽起來一樣的地方接起來，跟影片 1 一起結束';sec.append(uiRow('',b));};
})();
/* v169 聲音等化器＋壓縮（像專業剪輯軟體的「基本聲音」人聲加強：做法自己寫）：片段 c.aeq={hp（低切 Hz，0＝不切）,lp（高切 Hz，0＝不切）,lo（低音 dB，120Hz 低架）,mid（中音 dB）,mf（中音頻率 Hz）,hi（高音 dB，6kHz 高架）,comp（壓縮 0-100）,p（預設名）}。
   預覽：wireAudio 包一層，在 MediaElementSource 和音量之間插一串 Biquad＋DynamicsCompressor（`r.eq`），sync 時照片段設定更新（設定一樣就不動）。
   匯出：mixAudio 的 src.connect(g) 改成 src→同一串→g（`prEqIn`）。 */
(function(){
  const PRE=[['none','不加效果',null],['voice','人聲清楚（訪談、口播）',{hp:80,lo:-2,mid:3,mf:3000,hi:3,comp:45}],['bright','收音偏悶 → 變亮',{hp:60,lo:-3,mid:1,mf:2500,hi:6,comp:15}],['rumble','去掉低頻嗡聲、風聲',{hp:130,lo:-4,comp:0}],
    ['warm','廣播溫暖',{hp:70,lo:3,mid:-1,mf:500,hi:1,comp:55}],['phone','電話／對講機',{hp:400,lp:3200,mid:5,mf:1500,comp:60}],['music','音樂讓開人聲（中頻挖空）',{mid:-5,mf:2500,comp:0}],['loud','更大聲更扎實（壓縮）',{comp:75}]];
  const DEF={hp:0,lp:0,lo:0,mid:0,mf:1500,hi:0,comp:0};
  const on=q=>q&&(q.hp>0||q.lp>0||q.lo||q.mid||q.hi||q.comp>0);
  function build(ctx,q){q={...DEF,...q};const n=[];const bq=(t,f,g,Q)=>{const b=ctx.createBiquadFilter();b.type=t;b.frequency.value=f;if(g!=null)b.gain.value=g;if(Q!=null)b.Q.value=Q;n.push(b);return b;};
    const hp=bq('highpass',q.hp>0?q.hp:10,null,.707),lp=bq('lowpass',q.lp>0?q.lp:22000,null,.707),lo=bq('lowshelf',120,q.lo),mid=bq('peaking',q.mf||1500,q.mid,1),hi=bq('highshelf',4500,q.hi);
    const cp=ctx.createDynamicsCompressor(),c=Math.max(0,Math.min(100,q.comp||0))/100;cp.threshold.value=c?-8-c*24:0;cp.ratio.value=1+c*7;cp.knee.value=8;cp.attack.value=.006;cp.release.value=.18;
    const mk=ctx.createGain();mk.gain.value=Math.pow(10,(c*c*9)/20);n.push(cp,mk);for(let i=0;i<n.length-1;i++)n[i].connect(n[i+1]);return{inp:n[0],out:mk,hp,lp,lo,mid,hi,cp,mk,key:JSON.stringify(q)};}
  function setTo(ch,q){q={...DEF,...(q||{})};const k=JSON.stringify(q);if(ch.key===k)return;ch.key=k;ch.hp.frequency.value=q.hp>0?q.hp:10;ch.lp.frequency.value=q.lp>0?q.lp:22000;ch.lo.gain.value=q.lo||0;ch.mid.frequency.value=q.mf||1500;ch.mid.gain.value=q.mid||0;ch.hi.gain.value=q.hi||0;
    const c=Math.max(0,Math.min(100,q.comp||0))/100;ch.cp.threshold.value=c?-8-c*24:0;ch.cp.ratio.value=1+c*7;ch.mk.gain.value=Math.pow(10,(c*c*9)/20);}
  window.prEqIn=function(ctx,c,dest){if(!on(c.aeq))return dest;const ch=build(ctx,c.aeq);ch.out.connect(dest);return ch.inp;};
  const _w=wireAudio;wireAudio=function(e,r){_w.apply(this,arguments);if(!r.node||!r.gain)return;try{r.node.disconnect();const ch=build(r.node.context,DEF);r.node.connect(ch.inp);ch.out.connect(r.gain);r.eq=ch;}catch(err){}};
  const _s=sync;sync=function(){const x=_s.apply(this,arguments);try{for(const[id,r]of elMap){if(!r.eq)continue;const c=P.clips.find(q=>q.id===id);if(c)setTo(r.eq,on(c.aeq)?c.aeq:DEF);}}catch(e){}return x;};
  function targets(a){const l=(a.clips||[]).map(id=>P.clips.find(c=>c.id===+id)).filter(Boolean);if(!l.length){const s=P.clips.find(c=>c.id===P.sel);if(s)l.push(s);}const ok=l.filter(c=>c.kind!=='text'&&mediaOf(c)&&mediaOf(c).kind!=='image');if(!ok.length)throw new Error('先選一個有聲音的片段');return ok;}
  reg('audio.eq','聲音等化器＋壓縮：人聲清楚、變亮、去低頻嗡聲、電話聲…或自己調低中高音','clips（片段 id 陣列，不給＝選取的）, preset（'+PRE.map(p=>p[0]).join('／')+'）, low, mid, midFreq, high（dB -15～15）, highpass, lowpass（Hz）, compress（0-100）',a=>{
    const l=targets(a);let q=null;if(a.preset){const p=PRE.find(x=>x[0]===a.preset);if(!p)throw new Error('沒有這個效果');q=p[2]?{...p[2],p:p[0]}:null;}
    const num=(v,lo,hi)=>Math.max(lo,Math.min(hi,+v||0));
    for(const c of l){let o=a.preset?(q?{...q}:null):{...(c.aeq||{})};const set=(k,v)=>{o=o||{};o[k]=v;o.p='custom';};
      if(a.low!=null)set('lo',num(a.low,-15,15));if(a.mid!=null)set('mid',num(a.mid,-15,15));if(a.midFreq!=null)set('mf',num(a.midFreq,100,10000));if(a.high!=null)set('hi',num(a.high,-15,15));
      if(a.highpass!=null)set('hp',num(a.highpass,0,1000));if(a.lowpass!=null)set('lp',num(a.lowpass,0,20000));if(a.compress!=null)set('comp',num(a.compress,0,100));c.aeq=on(o)?o:null;}
    return{clips:l.length,eq:l[0].aeq};});
  // 屬性面板「聲音」段落：效果下拉＋細調
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=P.clips.find(x=>x.id===P.sel);if(!c||c.kind==='text')return;const m=mediaOf(c);if(!m||m.kind==='image'||(typeof isAdjClip==='function'&&isAdjClip(c)))return;
    const Pp=$('#props');const h=[...Pp.querySelectorAll('h4')].find(x=>/^聲音/.test(x.textContent.trim()));if(!h)return;
    const box=document.createElement('div');box.className='eqBox';const row=document.createElement('div');row.className='row';const lab=document.createElement('label');lab.textContent='聲音效果';
    const s=document.createElement('select');PRE.forEach(([v,t])=>s.append(new Option(t,v)));s.append(new Option('自己調的','custom'));s.value=c.aeq?(c.aeq.p&&PRE.some(p=>p[0]===c.aeq.p)?c.aeq.p:'custom'):'none';
    s.onchange=()=>{if(s.value==='custom')return;runCmd('audio.eq',{clips:[c.id],preset:s.value});commit();buildProps();toast(s.value==='none'?'已拿掉聲音效果':'已套用，播放時就聽得到');};row.append(lab,s);box.append(row);
    const det=document.createElement('details');det.open=!!(c.aeq&&c.aeq.p==='custom');const sm=document.createElement('summary');sm.textContent='細調（低音、中音、高音、壓縮）';sm.style.cssText='cursor:pointer;color:var(--mut);font-size:12px;margin:4px 0';det.append(sm);
    const q={...DEF,...(c.aeq||{})};const sl=(t,k,mn,mx,st,arg)=>{const r=document.createElement('div');r.className='row';const l2=document.createElement('label');l2.textContent=t;const i=document.createElement('input');i.type='range';i.min=mn;i.max=mx;i.step=st;i.value=q[k];i.style.flex='1';const v=document.createElement('span');v.style.cssText='width:44px;text-align:right;font-size:12px';v.textContent=q[k];
      i.oninput=()=>{v.textContent=i.value;runCmd('audio.eq',{clips:[c.id],[arg]:+i.value});s.value=c.aeq?'custom':'none';};i.onchange=()=>commit();r.append(l2,i,v);det.append(r);};
    sl('低切（Hz）','hp',0,400,10,'highpass');sl('低音','lo',-15,15,.5,'low');sl('中音','mid',-15,15,.5,'mid');sl('中音頻率','mf',200,8000,50,'midFreq');sl('高音','hi',-15,15,.5,'high');sl('壓縮','comp',0,100,1,'compress');
    box.append(det);const dn=h.parentNode.querySelector('.dnBox');if(dn)dn.after(box);else{const sec=h.parentNode;if(sec&&sec.classList&&sec.classList.contains('psec'))sec.append(box);else h.after(box);}}catch(e){}};
  window.prEq={PRE,build,on};
})();
/* v174 三向色輪＋曲線（像專業調色面板的「暗部／中間調／亮部」色輪）：片段 c.f.cw={sh:[色相,濃度,亮暗],mid:[…],hi:[…]}（色相度數、濃度 0-100、亮暗 -100～100），c.f.cvp＝曲線預設。
   每個顏色各自一條：暗部＝lift（x+lift×(1−x)）、中間＝gamma（x^(1/(1+g))）、亮部＝gain（x×(1+gain)），再套曲線預設，做成 feComponentTransfer 表（33 點），
   跟原本的調色濾鏡一起放進 canvas filter（prGradeUrl 包一層），所以預覽、匯出一樣。 */
(function(){
  const CURVES={none:['不用',x=>x],soft:['柔和對比（S 曲線）',x=>x+.35*(x-.5)*(1-Math.abs(2*x-1))*1.2],strong:['強烈對比',x=>x+.7*(x-.5)*(1-Math.abs(2*x-1))*1.2],
    fade:['底片褪色（黑色變灰）',x=>.07+x*.9],matte:['霧面（黑白都收）',x=>.08+x*.84+.12*(x-.5)*(1-Math.abs(2*x-1))],lift:['提亮暗部',x=>x+.25*x*(1-x)**2*3],
    crush:['壓暗暗部（更沉）',x=>Math.max(0,x-.18*(1-x)**3)],film:['電影感（S 曲線＋褪色黑）',x=>{const y=x+.5*(x-.5)*(1-Math.abs(2*x-1))*1.2;return .05+y*.93;}]};
  const hueV=h=>{const t=h*Math.PI/180,r=Math.cos(t),g=Math.cos(t-2*Math.PI/3),b=Math.cos(t+2*Math.PI/3);return[r,g,b];};/* 0°＝紅，平均是 0，所以只改色不改亮 */
  const w0=w=>!w||(!+w[1]&&!+w[2]);
  function active(f){const cw=f.cw||{};return['sh','mid','hi'].some(k=>!w0(cw[k]))||(f.cvp&&f.cvp!=='none');}
  function tables(f){const cw=f.cw||{},S=cw.sh||[0,0,0],M=cw.mid||[0,0,0],H=cw.hi||[0,0,0],vs=hueV(+S[0]),vm=hueV(+M[0]),vh=hueV(+H[0]),cf=(CURVES[f.cvp]||CURVES.none)[1];
    return[0,1,2].map(c=>{const lift=S[1]/100*.14*vs[c]+S[2]/100*.18,g=M[1]/100*.35*vm[c]+M[2]/100*.45,gain=H[1]/100*.2*vh[c]+H[2]/100*.3,T=[];
      for(let i=0;i<=32;i++){let x=i/32;x=x+lift*(1-x);x=Math.max(0,x);x=Math.pow(x,1/Math.max(.2,1+g));x=x*(1+gain);x=cf(Math.max(0,Math.min(1,x)));T.push(Math.max(0,Math.min(1,x)).toFixed(4));}return T.join(' ');});}
  function url(f){if(!active(f))return'';const T=tables(f),key=T.join('|');let h=0;for(let i=0;i<key.length;i++)h=(h*31+key.charCodeAt(i))|0;const id='prw_'+(h>>>0).toString(36);
    if(!document.getElementById(id)){let svg=document.getElementById('prGradeDefs');if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id='prGradeDefs';svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.cssText='position:absolute;width:0;height:0';document.body.append(svg);}
      const fe=document.createElementNS('http://www.w3.org/2000/svg','filter');fe.id=id;fe.setAttribute('color-interpolation-filters','sRGB');['x','y'].forEach(a=>fe.setAttribute(a,'0'));['width','height'].forEach(a=>fe.setAttribute(a,'1'));
      fe.innerHTML=`<feComponentTransfer><feFuncR type="table" tableValues="${T[0]}"/><feFuncG type="table" tableValues="${T[1]}"/><feFuncB type="table" tableValues="${T[2]}"/></feComponentTransfer>`;svg.append(fe);}
    return`url(#${id})`;}
  const _g=prGradeUrl;prGradeUrl=function(f){const a=_g.apply(this,arguments),b=f?url(f):'';return a&&b?a+' '+b:(a||b);};
  window.prWheels={tables,url,CURVES};
  /* 色輪介面 */
  const NAMES={sh:'暗部',mid:'中間調',hi:'亮部'};
  function wheel(c,k){const box=el('div');box.style.cssText='display:flex;flex-direction:column;align-items:center;gap:3px;flex:1;min-width:0';const D=86,cv=document.createElement('canvas'),dpr=devicePixelRatio||1;cv.width=cv.height=D*dpr;cv.style.cssText=`width:${D}px;height:${D}px;cursor:crosshair;touch-action:none`;cv.title=NAMES[k]+'色輪：拖曳加顏色（越外面越濃），點兩下歸零';
    const get=()=>((c.f.cw||{})[k])||[0,0,0],set=v=>{c.f.cw={...(c.f.cw||{}),[k]:v};};
    const draw=()=>{const x=cv.getContext('2d'),R=D*dpr/2;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,cv.width,cv.height);const g=x.createConicGradient(-Math.PI/2+Math.PI/2,R,R);for(let i=0;i<=12;i++)g.addColorStop(i/12,`hsl(${i*30},70%,55%)`);
      x.beginPath();x.arc(R,R,R-2*dpr,0,Math.PI*2);x.fillStyle=g;x.fill();const rg=x.createRadialGradient(R,R,0,R,R,R);rg.addColorStop(0,'rgba(60,60,60,1)');rg.addColorStop(1,'rgba(60,60,60,0)');x.fillStyle=rg;x.fill();
      x.strokeStyle='rgba(255,255,255,.25)';x.lineWidth=dpr;x.beginPath();x.moveTo(R-6*dpr,R);x.lineTo(R+6*dpr,R);x.moveTo(R,R-6*dpr);x.lineTo(R,R+6*dpr);x.stroke();
      const w=get(),t=(+w[0])*Math.PI/180,r=(+w[1])/100*(R-8*dpr);x.beginPath();x.arc(R+Math.cos(t)*r,R+Math.sin(t)*r,5*dpr,0,Math.PI*2);x.fillStyle='#fff';x.fill();x.strokeStyle='#000';x.stroke();};
    let drag=false;const at=e=>{const b=cv.getBoundingClientRect(),dx=e.clientX-b.left-D/2,dy=e.clientY-b.top-D/2,R=D/2-8;let s=Math.min(1,Math.hypot(dx,dy)/R)*100;if(e.shiftKey)s=Math.min(s,30);let h=Math.atan2(dy,dx)*180/Math.PI;if(h<0)h+=360;const w=get();set([Math.round(h),Math.round(s),w[2]||0]);draw();lab();};
    cv.onpointerdown=e=>{drag=true;cv.setPointerCapture(e.pointerId);at(e);};cv.onpointermove=e=>{if(drag)at(e);};cv.onpointerup=()=>{if(drag){drag=false;commit();}};cv.ondblclick=()=>{set([0,0,get()[2]||0]);draw();lab();commit();};
    const t=el('div');t.style.cssText='font-size:11px;opacity:.85;white-space:nowrap';const lab=()=>{const w=get();t.textContent=NAMES[k]+(+w[1]?' '+w[1]+'%':'');};
    const sl=el('input');sl.type='range';sl.min=-100;sl.max=100;sl.value=get()[2]||0;sl.style.width='80px';sl.title=NAMES[k]+'變亮／變暗';sl.oninput=()=>{const w=get();set([w[0]||0,w[1]||0,+sl.value]);};sl.onchange=()=>{commit();sl.blur();};sl.ondblclick=()=>{sl.value=0;sl.oninput();commit();};
    draw();lab();box.append(cv,t,sl);box.dataset.ek=[0,1,2].map(j=>'f.cw.'+k+'.'+j).join(' ');box.dataset.ekn=NAMES[k]+'色輪';box.__ek=()=>{draw();lab();sl.value=get()[2]||0;};return box;}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=typeof sel==='function'?sel():null;if(!c||!c.f||kindOf(c)!=='v'||c.kind==='text')return;
    const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const hd=el('div');hd.style.cssText='font-size:12px;opacity:.75;margin:8px 0 2px';hd.textContent='色輪（拖曳加顏色，滑桿改亮暗，點兩下歸零）';const row=el('div');row.style.cssText='display:flex;gap:6px;justify-content:space-between';row.append(wheel(c,'sh'),wheel(c,'mid'),wheel(c,'hi'));
    const s=el('select');Object.entries(CURVES).forEach(([k,v])=>s.append(new Option(v[0],k)));s.value=c.f.cvp||'none';s.onchange=()=>{c.f.cvp=s.value==='none'?undefined:s.value;commit();s.blur();};
    const rs=uiBtn('色輪曲線歸零',()=>{delete c.f.cw;delete c.f.cvp;commit();buildProps();});
    sec.append(hd,row,uiRow('曲線',s),uiRow('',rs));};
  reg('clip.wheels','三向色輪和曲線（暗部、中間調、亮部各加一個顏色和亮暗）','clip（不給＝選取的）, shadows／midtones／highlights（[色相度數,濃度0-100,亮暗-100～100]，或 {hue,amount,lum}）, curve（'+Object.keys(CURVES).join('、')+'）, reset, toAll',a=>{
    const c=a.clip!=null?P.clips.find(x=>x.id===+a.clip):P.clips.find(x=>x.id===P.sel);if(!c||!c.f)throw new Error('先選一段影片或圖片');if(a.reset){delete c.f.cw;delete c.f.cvp;}
    const norm=v=>{if(v==null)return null;if(Array.isArray(v))return[((+v[0]||0)%360+360)%360,Math.max(0,Math.min(100,+v[1]||0)),Math.max(-100,Math.min(100,+v[2]||0))];return norm([v.hue,v.amount,v.lum]);};
    const cw={...(c.f.cw||{})};[['shadows','sh'],['midtones','mid'],['highlights','hi']].forEach(([n,k])=>{const v=norm(a[n]);if(v)cw[k]=v;});c.f.cw=cw;
    if(a.curve!=null){if(!CURVES[a.curve])throw new Error('沒有這種曲線：'+a.curve);c.f.cvp=a.curve==='none'?undefined:a.curve;}
    if(a.toAll){let n=0;P.clips.forEach(q=>{if(q!==c&&q.f&&kindOf(q)==='v'&&q.kind!=='text'){q.f={...q.f,cw:JSON.parse(JSON.stringify(c.f.cw||{})),cvp:c.f.cvp};n++;}});return n;}return true;});
})();
/* v180 替換素材（像 Premiere「以素材取代」、Final Cut「取代」）：選一段，換成素材庫裡另一個（或從電腦選檔），
   位置、長度、特效、調色、轉場、關鍵影格、字幕動畫都留著；入點照舊（新素材不夠長就從 0 開始，還不夠就把片段縮短並提示）。
   影片／圖片可以互換，聲音只能換聲音。「全部用到這個素材的片段」＝一次換掉整個專案裡同一個素材（素材換版本時用）。
   穩定畫面、多機位、自動配長度這些跟原本素材綁在一起的分析結果會拿掉（toast 會講）。 */
(function(){
  const grp=k=>k==='audio'?'a':'v';
  function swap(c,m){const om=mediaOf(c);if(!om)throw new Error('這段沒有素材可以換');if(grp(om.kind)!==grp(m.kind))throw new Error(m.kind==='audio'?'影片、圖片片段不能換成聲音':'聲音片段只能換成聲音');
    if(c.ramp||c.vr)throw new Error('這段有變速曲線，先在「時間」取消變速曲線再換');if(c.remix)throw new Error('這段是「音樂自動配長度」做出來的，先刪掉重來再換');
    const gone=[];if(c.stab){delete c.stab;gone.push('穩定畫面');}if(c.mc){delete c.mc;gone.push('多機位');}
    c.mid=m.id;let note='';
    if(m.kind==='image'){c.in=0;}else{const sp=c.speed||1;if((c.in||0)+c.dur*sp>m.dur+1e-3)c.in=0;const avail=(m.dur-(c.in||0))/sp;if(c.dur>avail+1e-3){c.dur=Math.max(.1,avail);note='新素材比較短，這段縮短成 '+c.dur.toFixed(1)+' 秒';}}
    if(om.kind==='image'&&m.kind==='video'&&c.dur>m.dur/(c.speed||1)){c.dur=m.dur/(c.speed||1);note='新影片比較短，這段縮短成 '+c.dur.toFixed(1)+' 秒';}
    try{dropEl(c.id);}catch(e){}return{gone,note};}
  function replace(cs,m){if(!cs.length)throw new Error('先點選要換的片段');if(cs.some(c=>trackLocked(c)))throw new Error('有片段的軌道鎖住了');
    const before=JSON.stringify(cs);const res=[];try{cs.forEach(c=>res.push(swap(c,m)));}catch(e){const old=JSON.parse(before);cs.forEach((c,i)=>Object.assign(c,old[i]));throw e;}
    P._lbl='替換素材';commit();buildProps&&buildProps();const gone=[...new Set(res.flatMap(r=>r.gone))],notes=res.map(r=>r.note).filter(Boolean);
    toast('已換成「'+m.name+'」'+(cs.length>1?'（'+cs.length+' 段）':'')+(gone.length?'；'+gone.join('、')+'要重新做':'')+(notes.length?'；'+notes[0]:''));return{clips:cs.length,media:m.id};}
  async function pickFile(kind){return new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept=kind==='audio'?'audio/*':'video/*,image/*,.mts,.m2ts,.ts,.m2t';i.onchange=()=>res(i.files[0]||null);i.click();});}
  async function addFile(f){const n0=P.media.length;await importMedia([f]);const m=P.media.length>n0?P.media[P.media.length-1]:P.media.find(x=>x.name===f.name&&!x.missing);if(!m)throw new Error('這個檔案不能用');return m;}
  async function ui(c){const om=mediaOf(c);if(!om)return toast('這段沒有素材可以換');const g=grp(om.kind),list=P.media.filter(m=>m!==om&&!m.missing&&grp(m.kind)===g);
    const items=[['__file','從電腦選檔…','加進素材庫再換'],...list.slice(0,30).map(m=>[String(m.id),m.name,(m.kind==='image'?'圖片':m.kind==='audio'?'聲音 ':'影片 ')+(m.kind==='image'?'':m.dur.toFixed(1)+' 秒')])];
    const n=P.clips.filter(k=>k.mid===om.id).length;const r=await rabyChoose('換成別的素材',items,{hint:'位置、長度、特效、調色、轉場都會留著。',check:n>1?['專案裡用到「'+om.name+'」的 '+n+' 段全部換',false]:undefined});
    const v=n>1?(r&&r.value):r;if(!v)return;let m=v==='__file'?null:P.media.find(x=>x.id===+v);if(!m){const f=await pickFile(om.kind);if(!f)return;m=await addFile(f);}
    const cs=n>1&&r.checked?P.clips.filter(k=>k.mid===om.id):[c];replace(cs,m);}
  window.prReplaceMedia=replace;
  /* v476 從素材庫按住 Alt 拖到時間軸的片段上＝換素材（位置、長度、效果都留著） */
  {const R=document.getElementById('rows'),has=e=>e.altKey&&e.dataTransfer&&[...e.dataTransfer.types].includes('text/raby-media');let hot=null;const mark=d=>{if(hot===d)return;if(hot)hot.classList.remove('swapHot');hot=d;if(d)d.classList.add('swapHot');};
    const st=document.createElement('style');st.textContent='.clip.swapHot{outline:3px solid var(--acc,#9b6cff);outline-offset:-1px;filter:brightness(1.35)}';document.head.append(st);
    R.addEventListener('dragover',e=>{const d=has(e)&&e.target.closest('.clip');mark(d||null);if(d){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';}},true);R.addEventListener('dragleave',e=>{if(!R.contains(e.relatedTarget))mark(null);});
    R.addEventListener('drop',e=>{const d=has(e)&&e.target.closest('.clip');mark(null);if(!d)return;e.preventDefault();e.stopPropagation();const c=P.clips.find(k=>k.id===+d.dataset.id),m=P.media.find(x=>x.id===+e.dataTransfer.getData('text/raby-media'));if(!c||!m||c.kind==='text'||c.kind==='nest')return toast('這段不能換素材');try{P.sel=c.id;replace([c],m);}catch(er){toast(er.message);}},true);}
  reg('clip.replaceMedia','替換素材：把片段換成別的素材，位置長度效果都留著','clip（不給＝選取的）, media（素材 id 或檔名）或 url（新檔案）, all（true＝專案裡用到同一個素材的片段全部換）',async a=>{const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c)throw new Error('先點選要換的片段');
    let m=null;if(a.url){const b=await (await fetch(a.url)).blob();const nm=a.name||decodeURIComponent(a.url.split('/').pop().split('?')[0])||'素材';m=await addFile(new File([b],nm,{type:b.type}));}
    else m=P.media.find(x=>x.id===+a.media)||P.media.find(x=>x.name===a.media);if(!m||m.missing)throw new Error('找不到要換成的素材');
    const om=mediaOf(c);const cs=a.all&&om?P.clips.filter(k=>k.mid===om.id):[c];return replace(cs,m);});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind==='text'||c.kind==='nest'||isAdjClip(c))return;if(!mediaOf(c))return;
    const sec=$('#props').querySelector('.psec');const body=sec?(sec.querySelector('.pbody')||sec):$('#props');const b=el('button','','換成別的素材…');b.id='bReplace';b.title='把這段換成別的影片／圖片（或聲音），位置、長度、特效、調色都留著';b.onclick=()=>ui(c).catch(e=>toast(e.message));body.append(b);};
})();
/* v186 片段遮罩（像剪輯軟體效果控制的「不透明度遮罩」：橢圓、矩形，可羽化、反轉、擴張）：片段 `c.msk=[{k:'ellipse'|'rect',x,y,w,h（畫面 %，x/y 是中心）,f（羽化，畫面寬 %）,exp（擴張 %）,inv,sub（挖掉）}]`（換新陣列）。
   位置照「畫面」算（不跟著片段的位置縮放走），常用在直式影片把臉圈出來、局部調色（配調整圖層）、兩段疊在一起只露一塊。
   畫法：片段先畫到跟畫面一樣大的暫存畫布，再用遮罩（canvas blur 羽化）destination-in，最後照片段的疊加方式疊回去；預覽和匯出一樣。
   選取片段、停著時畫面畫黃色虛線框，拖框裡＝移動、拖四個角＝改大小（Shift 等比例）。 */
(function(){
  const pool={};const get=(k,w,h)=>{let c=pool[k];if(!c){c=pool[k]=document.createElement('canvas');}if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c;};
  const has=c=>c&&Array.isArray(c.msk)&&c.msk.length&&c.kind!=='nest';
  function buildMask(c,W,H,T,cw,ch){const m=get('m',cw,ch),g=m.getContext('2d');g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.filter='none';g.clearRect(0,0,cw,ch);const k=T.a||1;
    c.msk.forEach((q,i)=>{const t=get('t',cw,ch),tg=t.getContext('2d');tg.setTransform(1,0,0,1,0,0);tg.filter='none';tg.clearRect(0,0,cw,ch);const e=1+(q.exp||0)/100,w=q.w/100*W*e,h=q.h/100*H*e,cx=q.x/100*W,cy=q.y/100*H,fp=(q.f||0)/100*W*k;
      tg.setTransform(T.a,T.b,T.c,T.d,T.e,T.f);if(fp>.3)tg.filter=`blur(${fp/2}px)`;tg.fillStyle='#fff';tg.beginPath();if(q.k==='rect')tg.rect(cx-w/2,cy-h/2,w,h);else tg.ellipse(cx,cy,Math.max(.5,w/2),Math.max(.5,h/2),0,0,Math.PI*2);tg.fill();
      if(q.inv){tg.filter='none';tg.setTransform(1,0,0,1,0,0);tg.globalCompositeOperation='xor';tg.fillRect(0,0,cw,ch);tg.globalCompositeOperation='source-over';}
      g.globalCompositeOperation=q.sub?(i?'destination-out':'source-over'):'source-over';if(q.sub&&!i){g.fillStyle='#fff';g.fillRect(0,0,cw,ch);g.globalCompositeOperation='destination-out';}g.drawImage(t,0,0);g.globalCompositeOperation='source-over';});return m;}
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(!has(c))return _rc.apply(this,arguments);const cw=x.canvas.width,ch=x.canvas.height,T=x.getTransform(),off=get('o',cw,ch),og=off.getContext('2d');
    og.setTransform(1,0,0,1,0,0);og.globalCompositeOperation='source-over';og.globalAlpha=1;og.filter='none';og.clearRect(0,0,cw,ch);og.setTransform(T);_rc.call(this,og,W,H,{...c,blend:'normal'},src,sw,sh,t,sp);
    og.setTransform(1,0,0,1,0,0);og.globalAlpha=1;og.filter='none';og.globalCompositeOperation='destination-in';og.drawImage(buildMask(c,W,H,T,cw,ch),0,0);og.globalCompositeOperation='source-over';
    x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.filter='none';x.globalCompositeOperation=c.blend&&c.blend!=='normal'&&BLENDS[c.blend]?BLENDS[c.blend]:'source-over';x.drawImage(off,0,0);x.restore();};
  function setM(c,list){if(c.ek&&c.msk&&window.prEk)for(let i=c.msk.length-1;i>=0;i--)if(!list.includes(c.msk[i]))prEk.delMask(c,i);c.msk=list.length?list:undefined;if(!c.msk)delete c.msk;}
  function addMask(c,o){if(!c||c.kind==='nest'||c.kind!=='text'&&!mediaOf(c))throw new Error('先點選一段影片、圖片或字幕');const q={k:o.shape==='rect'?'rect':'ellipse',x:o.x??50,y:o.y??45,w:o.w??(o.shape==='rect'?60:45),h:o.h??(o.shape==='rect'?40:30),f:o.feather??4,exp:o.expand??0,inv:!!o.invert,sub:!!o.subtract};
    if(q.k==='ellipse'&&o.w==null&&o.h==null){/* 預設畫成正圓（照畫面比例換算） */q.h=q.w*P.w/P.h;}setM(c,[...(c.msk||[]),q]);return c.msk.length-1;}
  window.prMask={addMask,has};
  /* 畫面上的虛線框＋拖曳 */
  const _dr=draw;draw=function(){const r=_dr.apply(this,arguments);const c=sel();if(!has(c)||P.playing||exporting||(window.fullDraw&&fullDraw.on)||!(P.t>=c.start&&P.t<c.start+c.dur))return r;
    ctx.save();ctx.setTransform(RK,0,0,RK,0,0);const lw=2/RK*(P.w/Math.max(1,cv.getBoundingClientRect().width||P.w))*RK;ctx.lineWidth=Math.max(1,lw);ctx.strokeStyle='#ffd400';ctx.setLineDash([8*lw,5*lw]);
    c.msk.forEach(q=>{const w=q.w/100*P.w,h=q.h/100*P.h,cx=q.x/100*P.w,cy=q.y/100*P.h;ctx.beginPath();if(q.k==='rect')ctx.rect(cx-w/2,cy-h/2,w,h);else ctx.ellipse(cx,cy,Math.max(.5,w/2),Math.max(.5,h/2),0,0,Math.PI*2);ctx.stroke();
      ctx.setLineDash([]);ctx.fillStyle='#ffd400';const s=2.5*lw;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b])=>ctx.fillRect(cx+a*w/2-s,cy+b*h/2-s,s*2,s*2));ctx.setLineDash([8*lw,5*lw]);});ctx.restore();return r;};
  const fp=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100,r];};
  cv.addEventListener('pointerdown',e=>{const c=sel();if(e.button||!has(c)||P.playing||!(P.t>=c.start&&P.t<c.start+c.dur))return;const[px,py,r]=fp(e),tolX=9/r.width*100,tolY=9/r.height*100;let hit=null;
    c.msk.forEach((q,i)=>{[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b],j)=>{if(Math.abs(px-(q.x+a*q.w/2))<tolX&&Math.abs(py-(q.y+b*q.h/2))<tolY)hit={i,j,a,b};});});
    if(!hit)for(let i=c.msk.length-1;i>=0;i--){const q=c.msk[i],u=(px-q.x)/(q.w/2),v=(py-q.y)/(q.h/2);if(q.k==='rect'?Math.abs(u)<=1&&Math.abs(v)<=1:u*u+v*v<=1){hit={i,move:true};break;}}
    if(!hit)return;e.preventDefault();e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);const q0={...c.msk[hit.i]};let moved=false;
    const mv=ev=>{const[x2,y2]=fp(ev);const q={...q0};if(hit.move){q.x=q0.x+(x2-px);q.y=q0.y+(y2-py);}else{let w=Math.max(1,q0.w+hit.a*(x2-px)*2),h=Math.max(1,q0.h+hit.b*(y2-py)*2);if(ev.shiftKey){const k=Math.max(w/q0.w,h/q0.h);w=q0.w*k;h=q0.h*k;}q.w=w;q.h=h;}
      ['x','y','w','h'].forEach(k=>q[k]=+q[k].toFixed(2));c.msk=c.msk.map((z,j)=>j===hit.i?q:z);moved=true;draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved){commit();buildProps();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  reg('clip.mask','片段遮罩：只顯示（或挖掉）畫面上的一塊，可以羽化','clip, action（add 加、set 改、delete 刪、clear 全部清掉）, index（第幾個，從 0）, shape（ellipse、rect）, x, y（中心，畫面 %）, w, h（畫面 %）, feather（羽化，畫面寬 %）, expand（擴張 %）, invert, subtract（挖掉）',a=>{
    const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c)throw new Error('先點選一段片段');const act=a.action||'add';
    if(act==='clear'){setM(c,[]);return{masks:0};}if(act==='add'){const i=addMask(c,a);return{index:i,masks:c.msk.length};}
    const i=+a.index||0;if(!c.msk||!c.msk[i])throw new Error('沒有第 '+i+' 個遮罩');if(act==='delete'){setM(c,c.msk.filter((_,j)=>j!==i));return{masks:(c.msk||[]).length};}
    const q={...c.msk[i]};if(a.shape)q.k=a.shape==='rect'?'rect':'ellipse';['x','y','w','h'].forEach(k=>{if(a[k]!=null)q[k]=+a[k];});if(a.feather!=null)q.f=clamp(+a.feather,0,50);if(a.expand!=null)q.exp=clamp(+a.expand,-90,200);if(a.invert!=null)q.inv=!!a.invert;if(a.subtract!=null)q.sub=!!a.subtract;
    c.msk=c.msk.map((z,j)=>j===i?q:z);return{index:i};});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind==='nest'||(c.kind!=='text'&&(!mediaOf(c)||mediaOf(c).kind==='audio')))return;
    const box=el('div','psec');box.dataset.sec='遮罩';const h=el('h4','','遮罩（只顯示一塊）');const body=el('div','pbody');box.append(h,body);h.onclick=()=>box.classList.toggle('shut');
    const add=(t,s)=>uiBtn(t,()=>{try{addMask(c,{shape:s});commit();buildProps();toast('拖黃色框裡面移動、拖四個角改大小（Shift 等比例）');}catch(e){toast(e.message);}});const bt=el('div','btns');bt.append(add('＋ 橢圓','ellipse'),add('＋ 矩形','rect'));body.append(bt);
    (c.msk||[]).forEach((q,i)=>{const card=el('div','mskCard');card.dataset.i=i;card.style.cssText='border:1px solid var(--line,#333);border-radius:8px;padding:6px;margin:6px 0';card.append(el('div','',(q.k==='rect'?'矩形':'橢圓')+' '+(i+1)));const pz=uiRow('位置大小',el('span','hint','拖畫面上的黃框'));pz.dataset.ek=['x','y','w','h'].map(k=>'msk.'+i+'.'+k).join(' ');pz.dataset.ekn='遮罩 '+(i+1)+' 位置大小';card.append(pz);
      const S2=(k,v)=>{c.msk=c.msk.map((z,j)=>j===i?{...z,[k]:v}:z);};const G=k=>(c.msk[i]||{})[k]||0;
      card.append(uiRow('羽化',uiRange(()=>G('f'),v=>{S2('f',v);draw();},0,30,.5)),uiRow('擴張',uiRange(()=>G('exp'),v=>{S2('exp',v);draw();},-50,100,1)));
      const ck=(t,k)=>{const i2=el('input');i2.type='checkbox';i2.checked=!!q[k];i2.onchange=()=>{S2(k,i2.checked);commit();buildProps();};const lb=el('label','');lb.style.cssText='display:inline-flex;gap:4px;align-items:center;margin-right:10px';lb.append(i2,document.createTextNode(t));return lb;};
      const r2=el('div','');r2.append(ck('反轉','inv'),i?ck('挖掉這塊','sub'):'');card.append(r2);const b2=el('div','btns');b2.append(uiBtn('置中',()=>{S2('x',50);S2('y',50);commit();buildProps();}),(()=>{const b=uiBtn('跟著裡面的東西走',async()=>{b.disabled=true;try{const r=await prTrackMask(c,i,{onProgress:p=>{b.textContent='追蹤中 '+Math.round(p*100)+'%';}});commit();buildProps();toast('遮罩會跟著走了（'+r.from+'～'+r.to+' 秒）'+(r.lost!=null?'；'+r.lost+' 秒跟丟了，後面停在最後的位置，可以把播放頭移過去再拖黃框修':''));}catch(e){toast(e.message);b.disabled=false;b.textContent='跟著裡面的東西走';}});b.title='播放頭停在框住那個東西的時間再按：一格一格找它移到哪（照花紋比對，不是 AI）';return b;})(),uiBtn('刪除',()=>{setM(c,c.msk.filter((_,j)=>j!==i));commit();buildProps();}));card.append(b2);body.append(card);});
    if(c.msk&&c.msk.length){const t=el('div','');t.style.cssText='font-size:11px;color:var(--mut,#999)';t.textContent='遮罩照畫面位置算，不會跟著片段移動。要它動：按「跟著裡面的東西走」，或按數值旁的碼表再換時間改。';body.append(t);}
    upd.forEach(f=>{try{f();}catch(e){}});const P2=$('#props'),secs=[...P2.querySelectorAll('.psec')],at=secs.find(s=>s.dataset.sec==='畫面');if(at)at.after(box);else P2.append(box);};
})();
/* v192 倒轉播放（像剪輯軟體的「速度／持續時間 → 倒轉」）：片段 `c.rev`＝這段倒著播（畫面＋聲音）。
   畫面：時間對應改成 in＋(結尾−t)×速度；預覽播放時影片元件不能倒著播，改成每格跳到要的位置（會比較不順），停著、匯出一格一格都準。
   v513 起：背景會做倒過來的影片和聲音給預覽用、匯出聲音也走一般混音（看 prRv）；這裡是還沒做好時的做法。 */
(function(){
  const revWant=c=>c.in+Math.max(0,(c.start+c.dur-P.t))*c.speed-.001;
  const _dr=drive;drive=function(e,c,active,want){
    if(!c||!c.rev){if(e._revM){e.muted=false;e._revM=false;}return _dr.apply(this,arguments);}
    if(!e.muted){e.muted=true;e._revM=true;}if(!e.paused)e.pause();
    if(e.tagName==='AUDIO')return;
    if(active){const w=Math.max(0,revWant(c));if(!e.seeking&&!freshHeld(e)&&Math.abs(e.currentTime-w)>(P.playing?.04:.015))seekTo(e,w);}
    else if(P.playing&&c.start>P.t&&c.start-P.t<1.2&&!e.seeking){const w=c.in+c.dur*c.speed-.05;if(Math.abs(e.currentTime-w)>.05)seekTo(e,w);}};
  /* 匯出聲音：倒轉片段另外混 */
  const RB=new Map();function revBuf(b){let r=RB.get(b);if(r)return r;const oc=new OfflineAudioContext(b.numberOfChannels,b.length,b.sampleRate);r=oc.createBuffer(b.numberOfChannels,b.length,b.sampleRate);
    for(let ch=0;ch<b.numberOfChannels;ch++){const s=b.getChannelData(ch),d=r.getChannelData(ch),n=s.length;for(let i=0;i<n;i++)d[i]=s[n-1-i];}RB.set(b,r);return r;}
  const _mx=mixAudio;mixAudio=async function(T){const rv=P.clips.filter(c=>c.rev&&c.kind!=='text'&&!c.mute&&trackAudible(c)&&c.vol*trackVol(c)>0&&c.dur>.01&&mediaOf(c)&&mediaOf(c).kind!=='image');
    if(!rv.length)return _mx.apply(this,arguments);rv.forEach(c=>{c._rm=c.mute;c.mute=true;});let base;try{base=await _mx.apply(this,arguments);}finally{rv.forEach(c=>{c.mute=c._rm;delete c._rm;});}
    const SR=48000,oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(T*SR)),SR);let any=false;
    for(const c of rv){const m=mediaOf(c);let b=null;try{b=await decodeAudioOf(m);}catch(e){}if(!b)continue;any=true;const rb=revBuf(b),off=Math.max(0,b.duration-(c.in+c.dur*c.speed)),s=c.start,e=c.start+c.dur,vol=c.vol*trackVol(c);
      const src=oc.createBufferSource(),g=oc.createGain();src.buffer=rb;src.playbackRate.value=c.speed;g.gain.setValueAtTime(c.fadeIn>0?0:vol,s);if(c.fadeIn>0)g.gain.linearRampToValueAtTime(vol,s+c.fadeIn);
      if(c.fadeOut>0){g.gain.setValueAtTime(vol,Math.max(s+(c.fadeIn||0),e-c.fadeOut));g.gain.linearRampToValueAtTime(0,e);}src.connect(g);g.connect(oc.destination);src.start(s,off,c.dur*c.speed);}
    if(!any)return base;const add=await oc.startRendering();if(!base)return add;
    for(let ch=0;ch<Math.min(base.numberOfChannels,add.numberOfChannels);ch++){const d=base.getChannelData(ch),a=add.getChannelData(ch),n=Math.min(d.length,a.length);for(let i=0;i<n;i++)d[i]+=a[i];}return base;};
  function setRev(c,on){if(!c||!hasSrc(c))throw new Error('只有影片、聲音片段可以倒轉');if(c.kind==='nest')throw new Error('巢狀不能倒轉，請打開巢狀把裡面的片段倒轉');const m=mediaOf(c);if(m&&m.kind==='image')throw new Error('圖片不用倒轉');
    if(c.ramp)throw new Error('有變速曲線的片段不能倒轉（先取消變速曲線）');if(c.vr)throw new Error('有變速曲線的片段不能倒轉（先取消變速曲線）');c.rev=on==null?!c.rev:!!on;if(!c.rev)delete c.rev;return!!c.rev;}
  window.prReverse=setRev;
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||!hasSrc(c)||c.kind==='nest'||c.nest)return;const m=mediaOf(c);if(!m||m.kind==='image')return;
    const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='時間');if(!sec)return;
    const ck=uiCheck(()=>c.rev,v=>{try{setRev(c,v);toast(v?'這段會倒著播（背景準備一下，預覽就會順，也有聲音）':'恢復正著播');}catch(e){toast(e.message);c.rev=false;}},'倒著播放');ck.title='整段倒過來播（畫面和聲音），像倒帶';sec.append(uiRow('倒轉',ck));};
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);let b=d.querySelector('.revTag');
      if(c&&c.rev){if(!b){b=el('span','revTag','◀◀');b.title='倒著播放';b.style.cssText='position:absolute;right:4px;top:2px;font-size:10px;padding:0 4px;border-radius:6px;background:#0008;color:#ffd166;pointer-events:none;z-index:3';d.append(b);}}else if(b)b.remove();});return r;};
  reg('clip.reverse','片段倒著播放（畫面＋聲音）','clip, on（true／false，不給＝切換）',a=>{const c=cmdClip(a);return setRev(c,a.on);});
})();
/* v198 分割畫面版型（像剪映的分屏、Final Cut 的畫中畫做法，自己寫）：播放頭上不同影片軌的影片／圖片，照版型排好。
   每格＝填滿（cover）＋裁切（cropL/R/T/B 從素材兩邊對稱切掉）＋位置；所以之後一樣可以用「畫面」段落微調。
   版型：lr 左右、tb 上下、col3 三欄、row3 三列、grid4 四格、big1 左大右二、pip 子母畫面（主畫面滿版，其他縮小放角落、圓角白框）、reset 回滿版。
   影片 1（最下面的軌道）是第 1 格，往上依序。gap＝格子之間的空隙（畫面短邊 %，空隙露出黑底）。 */
(function(){
  const LAY={lr:['左右兩格',2],tb:['上下兩格',2],col3:['三欄',3],row3:['三列',3],grid4:['四格',4],big1:['左大右二',3],pip:['子母畫面',2],reset:['回到滿版',1]};
  function cells(k,n,W,H,g){const G=g*Math.min(W,H)/100,r=(x,y,w,h)=>({x:x+G/2,y:y+G/2,w:Math.max(8,w-G),h:Math.max(8,h-G)}),C=[];
    if(k==='lr')for(let i=0;i<2;i++)C.push(r(i*W/2,0,W/2,H));
    else if(k==='tb')for(let i=0;i<2;i++)C.push(r(0,i*H/2,W,H/2));
    else if(k==='col3')for(let i=0;i<3;i++)C.push(r(i*W/3,0,W/3,H));
    else if(k==='row3')for(let i=0;i<3;i++)C.push(r(0,i*H/3,W,H/3));
    else if(k==='grid4')for(let i=0;i<4;i++)C.push(r((i%2)*W/2,(i>>1)*H/2,W/2,H/2));
    else if(k==='big1'){if(W>=H){C.push(r(0,0,W*2/3,H),r(W*2/3,0,W/3,H/2),r(W*2/3,H/2,W/3,H/2));}else{C.push(r(0,0,W,H*2/3),r(0,H*2/3,W/2,H/3),r(W/2,H*2/3,W/2,H/3));}}
    return C;}
  const visual=c=>c.kind!=='text'&&c.kind!=='nest'&&!c.nest&&kindOf(c)==='v'&&!(window.isAdjClip&&isAdjClip(c))&&mediaOf(c)&&mediaOf(c).kind!=='audio';
  function pick(t){const out=[];for(let i=TRACKS.length-1;i>=0;i--){const tk=TRACKS[i];if(tk.kind!=='v'||tk.hide)continue;const c=P.clips.find(c=>c.track===tk.id&&visual(c)&&c.start<=t+1e-3&&c.start+c.dur>t+1e-3);if(c)out.push(c);}return out;}
  function fitCell(c,cell,W,H){const m=mediaOf(c),sw=m.w||W,sh=m.h||H,base=Math.max(W/sw,H/sh),s=Math.max(cell.w/sw,cell.h/sh);
    c.fit='cover';c.scale=R(s/base*1000)/1000;const fw=cell.w/(sw*s),fh=cell.h/(sh*s);c.cropL=c.cropR=R((1-fw)/2*100);c.cropT=c.cropB=R((1-fh)/2*100);
    c.x=R((cell.x+cell.w/2-W/2)/W*100);c.y=R((cell.y+cell.h/2-H/2)/H*100);c.rot=0;c.mask='none';c.border=0;c.kf=undefined;}
  function full(c){c.fit='cover';c.scale=1;c.x=0;c.y=0;c.cropL=c.cropR=c.cropT=c.cropB=0;c.rot=0;c.mask='none';c.border=0;}
  function apply(k,o){o=o||{};if(!LAY[k])throw new Error('沒有這個版型：'+k);const t=o.at!=null?+o.at:P.t;let L=o.clips?o.clips.map(id=>P.clips.find(c=>c.id===id)).filter(Boolean):pick(t);
    if(!L.length)throw new Error('播放頭上沒有影片或圖片（版型要用不同影片軌上、同時出現的片段）');
    const lock=L.filter(c=>trackLocked(c));if(lock.length)throw new Error('有片段的軌道鎖住了');
    const W=P.w,H=P.h,g=o.gap==null?0:clamp(+o.gap,0,10),need=LAY[k][1];let msg='';
    if(k==='reset')L.forEach(full);
    else if(k==='pip'){if(L.length<2)throw new Error('子母畫面要兩段以上：主畫面放影片 1，小畫面放上面的軌道');full(L[0]);
      const pos=o.corner||'br',sz=clamp(o.size==null?32:+o.size,10,60)/100,M=Math.min(W,H)*.04;
      L.slice(1,5).forEach((c,i)=>{const m=mediaOf(c),sw=m.w||W,sh=m.h||H,base=Math.max(W/sw,H/sh),w=W*sz,s=w/sw,h=sh*s,cs=['br','bl','tr','tl'],cn=i===0?pos:cs.filter(q=>q!==pos)[i-1]||'tl';
        const cx=cn[1]==='r'?W-M-w/2:M+w/2,cy=cn[0]==='b'?H-M-h/2:M+h/2;c.fit='cover';c.scale=R(s/base*1000)/1000;c.cropL=c.cropR=c.cropT=c.cropB=0;c.x=R((cx-W/2)/W*100);c.y=R((cy-H/2)/H*100);c.rot=0;c.mask='round';c.radius=10;c.border=4;c.borderColor='#ffffff';c.kf=undefined;});
      if(L.length>5)msg='只排前 5 段';}
    else{const C=cells(k,need,W,H,g);L.slice(0,need).forEach((c,i)=>fitCell(c,C[i],W,H));if(L.length<need)msg=`這個版型有 ${need} 格，只找到 ${L.length} 段，空的格子是黑的`;else if(L.length>need)msg=`只排了下面 ${need} 條軌道的片段，上面的沒動`;}
    commit();if(typeof buildProps==='function')buildProps();if(msg)toast(msg);return{layout:k,clips:L.slice(0,k==='pip'?5:k==='reset'?L.length:need).map(c=>c.id),note:msg||undefined};}
  window.prSplit={apply,LAY};
  reg('layout.split','分割畫面版型：播放頭上不同影片軌的片段排成左右、上下、四格、子母畫面','layout（lr 左右、tb 上下、col3 三欄、row3 三列、grid4 四格、big1 左大右二、pip 子母畫面、reset 回滿版）, gap（格子空隙，畫面短邊 %，0-10）, corner（子母畫面小畫面位置 br/bl/tr/tl）, size（小畫面寬度 %）, clips（指定片段 id 陣列，第一個＝第 1 格）, at（時間，不給＝播放頭）',a=>apply(a.layout||'lr',a));
  /* 時間軸按鈕＋小面板 */
  const ref=document.getElementById('bMulti')||document.getElementById('bDup');
  if(ref){const b=document.createElement('button');b.id='bSplitLay';b.textContent='分割畫面';b.title='把播放頭上不同軌道的影片排成左右、上下、四格或子母畫面';ref.after(b);
    b.onclick=e=>{e.stopPropagation();let pan=document.querySelector('.slPan');if(pan){pan.remove();return;}pan=el('div','slPan');
      pan.style.cssText='position:fixed;z-index:60;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:14px;padding:10px;box-shadow:0 10px 30px #0008;display:grid;grid-template-columns:repeat(4,72px);gap:8px';
      const r=b.getBoundingClientRect();pan.style.left=Math.max(8,Math.min(innerWidth-340,r.left))+'px';pan.style.bottom=(innerHeight-r.top+6)+'px';
      const gapI=el('input');gapI.type='range';gapI.min=0;gapI.max=6;gapI.step=.5;gapI.value=localStorage.getItem('raby_pr_splitgap')||0;
      Object.keys(LAY).forEach(k=>{const bt=el('button');bt.title=LAY[k][0];bt.style.cssText='display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;font-size:11px';
        const cv=el('canvas');cv.width=56;cv.height=36;const x=cv.getContext('2d');x.fillStyle='#111';x.fillRect(0,0,56,36);const cols=['#4aa3ff','#ff6aa2','#ffd24a','#6ee08a'];
        if(k==='pip'){x.fillStyle=cols[0];x.fillRect(0,0,56,36);x.fillStyle=cols[1];x.strokeStyle='#fff';x.beginPath();x.roundRect(34,21,18,12,2);x.fill();x.stroke();}
        else if(k==='reset'){x.fillStyle=cols[0];x.fillRect(0,0,56,36);}
        else cells(k,LAY[k][1],56,36,6).forEach((q,i)=>{x.fillStyle=cols[i];x.fillRect(q.x,q.y,q.w,q.h);});
        bt.append(cv,el('span','',LAY[k][0]));bt.onclick=()=>{localStorage.setItem('raby_pr_splitgap',gapI.value);try{apply(k,{gap:+gapI.value});pan.remove();}catch(err){toast(err.message);}};pan.append(bt);});
      const row=el('label');row.style.cssText='grid-column:1/5;display:flex;gap:8px;align-items:center;font-size:12px;color:var(--mut,#aaa)';row.append('格子空隙',gapI);pan.append(row);
      const tip=el('div','','影片 1（最下面）＝第 1 格，往上依序。要先把影片放在不同影片軌、同一個時間。');tip.style.cssText='grid-column:1/5;font-size:11px;color:var(--mut,#999);max-width:300px;white-space:normal';pan.append(tip);
      document.body.append(pan);setTimeout(()=>document.addEventListener('pointerdown',function f(ev){if(!pan.contains(ev.target)&&ev.target!==b){pan.remove();document.removeEventListener('pointerdown',f,true);}},true),0);};}
})();
/* v204 比例伸縮工具（像專業剪輯軟體的「比例伸縮」，R）：拉片段的頭或尾＝內容不變、改速度讓它剛好填滿新的長度（快動作／慢動作對準音樂）。
   用的素材範圍不變（in 不變，span＝長度×速度），速度＝span÷新長度，限制 0.25-4 倍，也不會蓋到同一軌前後的片段。關鍵影格時間照比例縮放。
   加在 v152 的工具列（#etools）最後；clipDrag 包一層，只接管頭尾把手。 */
(function(){
  const EPS=.03,same=c=>P.clips.filter(k=>k.id!==c.id&&k.track===c.track&&(k.nest||0)===(c.nest||0));
  function stretch(c,side,d){if(!hasSrc(c)||c.kind==='nest')throw new Error('比例伸縮只能用在影片和聲音（圖片、字幕本來就可以直接拉長）');if(c.ramp)throw new Error('有變速曲線的片段先取消變速曲線');
    const sp=c.speed||1,span=c.dur*sp,lo=span/4,hiD=span/.25;let nd;const mag=c.track==='V1'&&!c.nest;/* 影片 1 會自動靠攏：後面的片段會被推開，不用擋 */
    if(mag){nd=Math.max(lo,Math.min(hiD,side==='r'?c.dur+d:c.dur-d));}
    else if(side==='r'){const nxt=same(c).filter(k=>k.start>=c.start+c.dur-EPS).reduce((a,k)=>Math.min(a,k.start),Infinity);nd=Math.max(lo,Math.min(hiD,c.dur+d,nxt-c.start));}
    else{const prv=same(c).filter(k=>k.start+k.dur<=c.start+EPS).reduce((a,k)=>Math.max(a,k.start+k.dur),0);const end=c.start+c.dur;nd=Math.max(lo,Math.min(hiD,c.dur-d,end-prv));c.start=end-nd;}
    const r=nd/c.dur;if(Array.isArray(c.kf)&&r!==1)c.kf=c.kf.map(k=>({...k,t:k.t*r}));if(c.ek&&r!==1)c.ek=prEk.map(c.ek,t=>t*r);c.speed=Math.round(span/nd*1000)/1000;c.dur=span/c.speed;if(side!=='r'&&!mag)c.start=c.start+(nd-c.dur);return c.speed;}
  window.prStretch=stretch;
  const _cd=clipDrag;clipDrag=function(e,c,mode){if(P.etool!=='rate'||e.button!==0||e.altKey||mode==='move')return _cd.apply(this,arguments);
    e.stopPropagation();if(P.sel!==c.id){P.sel=c.id;markSel();buildProps();}if(trackLocked(c)){toast('軌道鎖住了，要先解開');return;}
    const o=cpClip(c),x0=e.clientX;let moved=false,err=null;const tip=document.getElementById('trimTip');
    const mv=ev=>{if(!moved&&Math.abs(ev.clientX-x0)<3)return;moved=true;c.start=o.start;c.dur=o.dur;c.speed=o.speed;c.kf=o.kf;if(o.ek)c.ek=o.ek;err=null;try{stretch(c,mode,(ev.clientX-x0)/P.pps);}catch(er){err=er.message;}
      const dv=document.querySelector(`.clip[data-id="${c.id}"]`);if(dv){dv.style.left=(c.start*P.pps)+'px';dv.style.width=Math.max(4,c.dur*P.pps)+'px';}
      if(tip){tip.style.display='block';tip.style.left=ev.clientX+14+'px';tip.style.top=ev.clientY-30+'px';tip.textContent=err||('速度 '+Math.round((c.speed||1)*100)+'%｜長度 '+c.dur.toFixed(2)+' 秒');}};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(tip)tip.style.display='none';if(err){Object.assign(c,{start:o.start,dur:o.dur,speed:o.speed,kf:o.kf});if(o.ek)c.ek=o.ek;toast(err);return;}if(!moved)return;window.__tlForce=true;commit();buildProps();toast('速度改成 '+Math.round(c.speed*100)+'%');};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);};
  const g=document.getElementById('etools');
  function setRate(){P.etool='rate';document.querySelectorAll('#etools button').forEach(b=>b.classList.toggle('on',b.dataset.t==='rate'));const tl=document.getElementById('tlScroll');if(tl)tl.dataset.etool='rate';}
  if(g){const b=document.createElement('button');b.dataset.t='rate';b.textContent='比例伸縮';b.title='拉片段頭尾：內容不變，改速度剛好填滿（快動作／慢動作對準音樂）（R）';b.onclick=setRate;g.append(b);}
  const st=document.createElement('style');st.textContent='#tlScroll[data-etool=rate] .clip .hl,#tlScroll[data-etool=rate] .clip .hr{background:#4dd0e188}';document.head.append(st);
  const _st=window.prSetTool;if(_st)window.prSetTool=function(t){if(t==='rate')return setRate();return _st.apply(this,arguments);};
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.key.toLowerCase()!=='r')return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;e.preventDefault();setRate();toast('比例伸縮：拉片段頭尾，內容不變、改速度剛好填滿');});
  reg('clip.rateStretch','比例伸縮：內容不變，改速度讓片段變成指定長度','clip（不給＝選取的）, dur（新長度秒）或 side（l 頭／r 尾）＋delta（秒）',a=>{a=a||{};const c=cmdClip(a);if(trackLocked(c))throw new Error('軌道鎖住了');
    const sp=a.dur!=null?stretch(c,'r',+a.dur-c.dur):stretch(c,a.side==='l'||a.side==='start'?'l':'r',+a.delta||0);window.__tlForce=true;return{speed:sp,dur:+c.dur.toFixed(3),start:+c.start.toFixed(3)};});
  if(typeof CMDS!=='undefined'&&CMDS['edit.tool']){const r0=CMDS['edit.tool'].run;CMDS['edit.tool'].run=a=>{if(a&&a.tool==='rate'){setRate();return{nocommit:true,result:{tool:'rate'}};}return r0(a);};CMDS['edit.tool'].params+='、rate 比例伸縮';}
})();

/* v210 軌道遮罩（像剪輯軟體的「軌道遮罩鍵」）：片段 `c.tmk={src:'text'|'above',mode:'alpha'|'luma',inv}`。
   src text＝用這時間的字幕當遮罩（影片放進字裡）；above＝用上面最近一條有東西的影片軌那段當遮罩。當遮罩的那段不會直接畫出來。
   alpha＝看遮罩不透明的地方、luma＝看遮罩的亮暗（白＝露出）；inv＝反過來（挖掉）。片段先畫到暫存畫布，destination-in／out 遮罩，再照片段的疊加方式疊回。預覽和匯出一樣。 */
(function(){
  const pool={};const get=(k,w,h)=>{let c=pool[k];if(!c)c=pool[k]=document.createElement('canvas');if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c;};
  const on=c=>c&&c.tmk&&c.tmk.src&&c.tmk.src!=='none'&&c.kind!=='text'&&c.kind!=='nest';
  const act=(k,T,n)=>T>=k.start&&T<k.start+k.dur&&(k.nest||0)===(n||0);
  function matteOf(c,T){if(c.tmk.src==='text')return P.clips.filter(k=>k.kind==='text'&&act(k,T,c.nest)&&!(TRACKS.find(t=>t.id===k.track)||{}).hide);
    const up=vTracksUp(),i=up.findIndex(t=>t.id===c.track);for(const t of up.slice(i+1)){if(t.hide)continue;const k=P.clips.find(q=>q.track===t.id&&q.kind!=='text'&&q.kind!=='nest'&&act(q,T,c.nest)&&!(q.tmk&&q.tmk.src&&q.tmk.src!=='none'));if(k)return[k];}return[];}
  let MS=new Set();
  function srcOf(k){const m=mediaOf(k);if(!m||m.missing)return null;if(m.kind==='image')return[pvImg(m,k),m.w,m.h];if(m.kind!=='video')return null;const r=elMap.get(k.id);if(!r||r.el.readyState<2||!r.el.videoWidth)return null;return[r.el,r.el.videoWidth,r.el.videoHeight];}
  const _d=draw;draw=function(){MS=new Set();const T=P.t;for(const c of P.clips)if(on(c)&&act(c,T,c.nest)&&!(TRACKS.find(t=>t.id===c.track)||{}).hide)for(const k of matteOf(c,T))MS.add(k.id);return _d.apply(this,arguments);};
  const _dt=drawText;drawText=function(c,X,TT){if((!X||!X.save||X===ctx)&&MS.has(c.id))return;return _dt.apply(this,arguments);};
  const _dv=drawVisual;drawVisual=function(c,sp){if(c&&MS.has(c.id))return;if(!on(c))return _dv.apply(this,arguments);const s=srcOf(c);if(!s)return;
    const cw=cv.width,ch=cv.height,T=ctx.getTransform(),M=get('m',cw,ch),mg=M.getContext('2d'),O=get('o',cw,ch),og=O.getContext('2d');
    for(const g of[mg,og]){g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;g.filter='none';g.clearRect(0,0,cw,ch);g.setTransform(T);}
    for(const k of matteOf(c,P.t)){if(k.kind==='text')_dt.call(this,k,mg,P.t);else{const q=srcOf(k);if(q)renderClip(mg,P.w,P.h,k,q[0],q[1],q[2],P.t);}}
    renderClip(og,P.w,P.h,{...c,blend:'normal'},s[0],s[1],s[2],P.t,sp);
    mg.setTransform(1,0,0,1,0,0);og.setTransform(1,0,0,1,0,0);
    if(c.tmk.mode==='luma'){const d=mg.getImageData(0,0,cw,ch),a=d.data;for(let i=0;i<a.length;i+=4){const l=(a[i]*.2126+a[i+1]*.7152+a[i+2]*.0722)*a[i+3]/255;a[i]=a[i+1]=a[i+2]=255;a[i+3]=l;}mg.putImageData(d,0,0);}
    og.globalCompositeOperation=c.tmk.inv?'destination-out':'destination-in';og.drawImage(M,0,0);og.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation=c.blend&&c.blend!=='normal'&&BLENDS[c.blend]?BLENDS[c.blend]:'source-over';ctx.drawImage(O,0,0);ctx.restore();};
  function setTM(c,o){if(!c||c.kind==='text'||c.kind==='nest'||!mediaOf(c)||mediaOf(c).kind==='audio')throw new Error('先點選一段影片或圖片');
    if(o.source==='none'||o.off){delete c.tmk;return null;}const n={src:o.source||(c.tmk&&c.tmk.src)||'text',mode:o.mode||(c.tmk&&c.tmk.mode)||'alpha',inv:o.invert!=null?!!o.invert:!!(c.tmk&&c.tmk.inv)};
    if(!['text','above'].includes(n.src))throw new Error('source 要是 text 或 above');if(!['alpha','luma'].includes(n.mode))throw new Error('mode 要是 alpha 或 luma');c.tmk=n;
    const T=clamp(P.t,c.start,c.start+c.dur-.01),ms=matteOf(c,T);return{...n,matteNow:ms.map(k=>k.kind==='text'?'字幕：'+k.text:'片段 '+k.id)};}
  reg('clip.trackMatte','軌道遮罩：用字幕或上面那段當遮罩（例如影片放進字裡）','clip, source（text＝字幕／above＝上面那條影片軌／none＝取消）, mode（alpha 看透明、luma 看亮暗）, invert（true＝挖掉）',a=>setTM(cmdClip(a),a||{}));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind==='text'||c.kind==='nest'||!mediaOf(c)||mediaOf(c).kind==='audio')return;
    const box=el('div','psec');box.dataset.sec='軌道遮罩';const h=el('h4','','軌道遮罩（影片放進字裡）');const body=el('div','pbody');box.append(h,body);h.onclick=()=>box.classList.toggle('shut');
    const s=el('select','');[['none','不用'],['text','用字幕當遮罩（影片只出現在字裡）'],['above','用上面那條影片軌當遮罩']].forEach(([v,t])=>s.append(new Option(t,v)));s.value=c.tmk?c.tmk.src:'none';
    const m=el('select','');[['alpha','看形狀（透明的地方藏起來）'],['luma','看亮暗（白的地方露出）']].forEach(([v,t])=>m.append(new Option(t,v)));m.value=c.tmk?c.tmk.mode:'alpha';
    const inv=el('input','');inv.type='checkbox';inv.checked=!!(c.tmk&&c.tmk.inv);const il=el('label','');il.append(inv,' 反過來（字的地方挖空）');
    const go=()=>{try{const r=setTM(c,{source:s.value,mode:m.value,invert:inv.checked});commit();buildProps();if(r&&!r.matteNow.length)toast(s.value==='text'?'這段時間沒有字幕，加一句字幕放在同一段時間就會看到效果':'上面的軌道這段時間沒有東西');}catch(e){toast(e.message);}};
    s.onchange=go;m.onchange=go;inv.onchange=go;body.append(uiRow('遮罩來源',s));if(c.tmk){body.append(uiRow('看什麼',m),il);const t=el('div','');t.style.cssText='font-size:11px;color:var(--mut,#999);margin-top:4px';t.textContent='當遮罩的字幕或片段不會直接顯示。字越粗越大，看得到的影片越多。';body.append(t);}
    const P2=$('#props'),secs=[...P2.querySelectorAll('.psec')],at=secs.find(x=>x.dataset.sec==='遮罩')||secs.find(x=>x.dataset.sec==='畫面');if(at)at.after(box);else P2.append(box);};
  window.prTrackMatte={set:setTM,matteOf};
})();

/* v216 PR 改速度時保持音調（像 Premiere 的「保持音訊音調」）：預覽本來就是瀏覽器播放元件（preservesPitch 預設開），
   但匯出用 AudioBufferSourceNode 的 playbackRate，會變成娃娃音／低沉聲，跟預覽聽到的不一樣。
   現在匯出時，速度不是 1 而且沒有勾掉「保持音調」的片段，先用 WSOLA（找最像的接點再重疊相加）把那一段聲音拉長／壓短成新的聲音，再用 1 倍速混音。
   片段 `c.pitch`：沒設定＝保持音調（跟預覽一樣），'shift'＝跟著速度變音調（預覽也照這樣播）。倒轉片段（v192 自己處理）不動。 */
(function(){
  const wsola=rabyAud.stretch;/* 拉長壓短聲音的做法搬到 shared/bigaudio.js（AE 也用） */
  window.prWsola=wsola;
  const CACHE=new Map();
  async function stretched(c,m,src){const M=1.5,a=Math.max(0,c.in-M*c.speed),b=Math.min(src.duration,c.in+(c.dur+M)*c.speed),key=[m.id,prCl(c),c.speed,Math.round(a*1000),Math.round(b*1000)].join('|');if(CACHE.has(key))return CACHE.get(key);
    const sr=src.sampleRate,i0=Math.floor(a*sr),i1=Math.min(src.length,Math.ceil(b*sr)),chs=[];for(let ch=0;ch<src.numberOfChannels;ch++)chs.push(src.getChannelData(ch).subarray(i0,i1));
    const o=wsola(chs,sr,c.speed),ab=new AudioBuffer({numberOfChannels:o.length,length:o[0].length,sampleRate:sr});o.forEach((d,i)=>ab.copyToChannel(d,i));const r={buf:ab,a};if(CACHE.size>40)CACHE.clear();CACHE.set(key,r);return r;}
  const _mx=mixAudio;mixAudio=async function(T){const list=P.clips.filter(c=>c.kind!=='text'&&!c.rev&&c.pitch!=='shift'&&Math.abs((c.speed||1)-1)>.001&&!c.mute&&trackAudible(c)&&c.vol*trackVol(c)>0&&c.dur>.01&&mediaOf(c)&&mediaOf(c).kind!=='image'&&!mediaOf(c).missing);
    if(!list.length)return _mx.apply(this,arguments);const saved=[],tmpM=[];
    try{for(const c of list){const m=mediaOf(c);let src=null;if(prCl(c)&&window.dnBuf){try{src=await dnBuf(m,prCl(c));}catch(e){}}if(!src)src=await decodeAudioOf(m);if(!src)continue;
        const r=await stretched(c,m,src),tm={...m,id:'ts'+c.id+'_'+Math.random().toString(36).slice(2,7),file:null,missing:false};_abufCache.set(tm.id,r.buf);P.media.push(tm);tmpM.push(tm);
        saved.push([c,{mid:c.mid,in:c.in,speed:c.speed,dn:c.dn,ac:c.ac,vk:c.vk}]);const sp=c.speed,in0=c.in;c.mid=tm.id;c.in=(in0-r.a)/sp;c.speed=1;c.dn=0;c.ac=null;if(Array.isArray(c.vk))c.vk=c.vk.map(q=>({...q,m:(q.m-r.a)/sp}));}
      return await _mx.apply(this,arguments);}
    finally{for(const[c,o]of saved)Object.assign(c,o);for(const tm of tmpM){const i=P.media.indexOf(tm);if(i>=0)P.media.splice(i,1);_abufCache.delete(tm.id);}}};
  // 預覽：勾掉保持音調的片段才讓瀏覽器跟著速度變音調
  const _dr=drive;drive=function(e,c){const r=_dr.apply(this,arguments);if(e&&'preservesPitch' in e){const want=c.pitch!=='shift';if(e.preservesPitch!==want)e.preservesPitch=want;}return r;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||!hasSrc(c)||c.kind==='text')return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>s.dataset.sec==='時間');if(!sec)return;
    const w=uiCheck(()=>c.pitch!=='shift',v=>{if(v)delete c.pitch;else c.pitch='shift';},'改速度時保持音調（不會變娃娃音）');w.id='cPitch';w.title='勾著：快轉、慢動作時聲音音調不變（跟 Premiere 的「保持音訊音調」一樣）。不勾：聲音跟著速度變高變低';
    const rows=[...sec.querySelectorAll('.row')],sp=rows.find(r=>(r.querySelector('label')||{}).textContent==='速度');const row=uiRow('',w);sp?sp.after(row):sec.append(row);upd.forEach(f=>{try{f();}catch(er){}});};
  reg('clip.pitch','改速度時要不要保持音調','clips（id 陣列，預設選取的）, keep（true＝保持音調，false＝跟著速度變）',a=>{const ids=Array.isArray(a.clips)?a.clips.map(Number):[(cmdClip(a)||{}).id];let n=0;
    for(const c of P.clips){if(!ids.includes(c.id))continue;if(a.keep===false)c.pitch='shift';else delete c.pitch;n++;}if(!n)throw new Error('沒有選到片段');commit();buildProps();return n;});
})();

/* v222 PR 預覽參考線（安全邊距、三分線、中心、短影音 App 介面會蓋住的地方）＋片段標籤顏色
   參考線：#pv 裡疊一個 SVG（跟 #cv 一樣大，pointer-events:none），只是預覽，匯出不會有。
   安全邊距＝動作安全 90%、字幕安全 80%（電視的老規矩，現在手機裁切也適用）；短影音介面＝直式 9:16 時，用半透明色塊標出一般短影音 App 的
   右側按鈕、下方帳號文字、上方標籤、下方選單大概的位置（每個 App 不一樣，是約略值）。
   標籤顏色：片段 `c.lab`（色碼），時間軸片段上緣一條顏色，屬性面板第一段選色；`clips.byLabel` 列出某個顏色的片段。 */
(function(){
  const G=JSON.parse(localStorage.getItem('raby_pr_guides')||'null')||{safe:false,thirds:false,center:false,app:false};
  const pv=$('#pv'),ns='http://www.w3.org/2000/svg',sv=document.createElementNS(ns,'svg');sv.id='pvGuides';sv.style.cssText='position:absolute;pointer-events:none;z-index:3;display:none;overflow:visible';sv.setAttribute('preserveAspectRatio','none');if(pv)pv.append(sv);
  const APP=[[.86,.42,.14,.42,'按鈕（愛心、留言、分享）'],[0,.76,.84,.15,'帳號名稱、文字說明'],[0,.92,1,.08,'App 下方選單'],[0,0,1,.075,'上方標籤']];
  function draw(){const on=G.safe||G.thirds||G.center||G.app;if(!pv||!on){sv.style.display='none';return;}const r=cv.getBoundingClientRect(),pr=pv.getBoundingClientRect();if(!r.width){sv.style.display='none';return;}
    Object.assign(sv.style,{display:'block',left:(r.left-pr.left)+'px',top:(r.top-pr.top)+'px',width:r.width+'px',height:r.height+'px'});const W=r.width,H=r.height;sv.setAttribute('viewBox',`0 0 ${W} ${H}`);
    let s='';const ln=(x1,y1,x2,y2,c,d)=>s+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="1" ${d?'stroke-dasharray="5 4"':''}/>`;
    if(G.app&&Math.abs(P.w/P.h-9/16)<.02){for(const[x,y,w,h,t]of APP){s+=`<rect x="${x*W}" y="${y*H}" width="${w*W}" height="${h*H}" fill="#ff3b6b33" stroke="#ff3b6b99" stroke-dasharray="4 3"/>`;{const cx=(x+w/2)*W,cy=(y+h/2)*H;s+=`<text x="${cx}" y="${cy}" ${w<.3?`transform="rotate(90 ${cx} ${cy})"`:''} fill="#fff" font-size="${Math.max(9,W/34)}" text-anchor="middle" dominant-baseline="middle" style="paint-order:stroke;stroke:#000a;stroke-width:3px">${t}</text>`;}}}
    if(G.safe){for(const[k,c]of[[.05,'#ffffffaa'],[.1,'#ffd23faa']])s+=`<rect x="${k*W}" y="${k*H}" width="${W*(1-2*k)}" height="${H*(1-2*k)}" fill="none" stroke="${c}" stroke-width="1"/>`;
      s+=`<text x="${.1*W+4}" y="${.1*H+12}" fill="#ffd23f" font-size="10" style="paint-order:stroke;stroke:#000a;stroke-width:3px">字幕安全範圍</text>`;}
    if(G.thirds)for(const f of[1/3,2/3]){ln(f*W,0,f*W,H,'#ffffff88',1);ln(0,f*H,W,f*H,'#ffffff88',1);}
    if(G.center){const z=Math.min(W,H)*.04;ln(W/2-z,H/2,W/2+z,H/2,'#ffffffcc');ln(W/2,H/2-z,W/2,H/2+z,'#ffffffcc');}
    sv.innerHTML=s;}
  new ResizeObserver(draw).observe(cv);addEventListener('resize',draw);setInterval(()=>{if(G.safe||G.thirds||G.center||G.app)draw();},1000);
  function setG(o){Object.assign(G,o);localStorage.setItem('raby_pr_guides',JSON.stringify(G));draw();syncBtn();return{...G};}
  reg('view.guides','預覽參考線（只是看，不會匯出）：安全邊距、三分線、中心、短影音 App 介面會蓋住的地方','safe, thirds, center, app（true/false）, off（true＝全部關掉）',a=>{if(a.off)return setG({safe:false,thirds:false,center:false,app:false});const o={};for(const k of['safe','thirds','center','app'])if(a[k]!=null)o[k]=!!a[k];return setG(o);});
  /* 按鈕＋選單 */
  let btn=null;function syncBtn(){if(btn)btn.classList.toggle('on',!!(G.safe||G.thirds||G.center||G.app));}
  const ref=$('#bScopes')||$('#bAdjL');if(ref){btn=el('button',ref.className.replace(/\bon\b/,''),'參考線');btn.id='bGuides';btn.title='預覽上顯示安全邊距、三分線、短影音 App 會蓋住的地方（匯出不會有）';
    btn.onclick=async()=>{const opts=[['safe',(G.safe?'☑ ':'☐ ')+'安全邊距（字幕不要超出黃框）'],['thirds',(G.thirds?'☑ ':'☐ ')+'三分線（構圖）'],['center',(G.center?'☑ ':'☐ ')+'中心十字'],['app',(G.app?'☑ ':'☐ ')+'短影音 App 介面（直式 9:16，約略位置）'],['off','全部關掉']];
      const v=await rabyChoose('預覽參考線',opts);if(v==null)return;if(v==='off')setG({safe:false,thirds:false,center:false,app:false});else{setG({[v]:!G[v]});if(v==='app'&&G.app&&Math.abs(P.w/P.h-9/16)>.02)toast('短影音介面只在直式 9:16 的畫面顯示');}};ref.after(btn);syncBtn();}
  draw();
  /* ---------- 標籤顏色 ---------- */
  const LABS=[['','無'],['#e5484d','紅'],['#f08c2e','橙'],['#e6c84a','黃'],['#46a758','綠'],['#3fc1c9','青'],['#3e7bfa','藍'],['#8e5cf7','紫'],['#e24fb6','粉紅']];
  const labOf=v=>{if(!v)return'';const f=LABS.find(x=>x[0]===v||x[1]===v);if(f)return f[0];if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase();throw new Error('沒有這個顏色：'+v);};
  const _ce=clipEl;clipEl=function(c){const d=_ce.apply(this,arguments);if(c&&c.lab&&d){d.style.boxShadow=`inset 0 3px 0 ${c.lab}`;d.dataset.lab=c.lab;}return d;};
  reg('clip.label','片段標籤顏色（時間軸上緣一條色，方便分類：例如 A 鏡頭、B 鏡頭、要補的）','clips（id 陣列，預設選取的）, color（紅、橙、黃、綠、青、藍、紫、粉紅 或色碼；空白＝拿掉）',a=>{const ids=Array.isArray(a.clips)?a.clips.map(Number):[(cmdClip(a)||{}).id],v=labOf(a.color||'');let n=0;
    for(const c of P.clips)if(ids.includes(c.id)){if(v)c.lab=v;else delete c.lab;n++;}if(!n)throw new Error('沒有選到片段');commit();buildProps();return n;});
  reg('clips.byLabel','列出某個標籤顏色的片段','color',a=>{const v=labOf(a.color||'');return P.clips.filter(c=>(c.lab||'')===v).map(c=>({id:c.id,start:c.start,dur:c.dur,name:c.kind==='text'?c.text:(mediaOf(c)||{}).name}));});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();const box=$('#props');if(!c||!box)return;const row=el('div','labRow');row.style.cssText='display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin:2px 0 6px';
    row.append(el('span','hint','標籤'));LABS.forEach(([v,n])=>{const b=el('button');b.title=n;b.style.cssText=`width:18px;height:18px;min-width:0;padding:0;border-radius:50%;background:${v||'transparent'};border:${(c.lab||'')===v?'2px solid var(--tx)':'1px solid var(--line)'}`;if(!v)b.textContent='×';b.onclick=()=>{try{CMDS['clip.label'].run({color:v});}catch(e){toast(e.message);}};row.append(b);});
    const first=box.querySelector('.psec')||box.firstElementChild;if(first&&first.parentNode)first.parentNode.insertBefore(row,first);else box.append(row);};
  window.prGuides={G,draw,setG};
})();
/* v228 HSL 只調某個顏色（像調色面板的 HSL 次要調整、剪映的 HSL）：c.hsl={red:[色相,飽和,明亮],...}（-100～100），做成 33 格 3D LUT 用 rabyLut.apply（WebGL） */
(function(){
  const COLS=[['red','紅',0,'#e5484d'],['orange','橙',30,'#f28c28'],['yellow','黃',60,'#f5d90a'],['green','綠',120,'#30a46c'],['aqua','青',180,'#12a5b8'],['blue','藍',230,'#3e63dd'],['purple','紫',275,'#8e4ec6'],['magenta','洋紅',320,'#d6409f']];
  const PRE={sky:['天空更藍',{aqua:[8,25,-10],blue:[-5,30,-15]}],skin:['膚色自然（不黃不紅）',{red:[6,-12,4],orange:[-4,-15,6],yellow:[-8,-20,0]}],teal:['電影青橙',{green:[30,-35,-15],aqua:[5,10,-10],blue:[-8,10,-10],orange:[-3,15,0]}],autumn:['秋天暖色',{green:[-25,-10,0],yellow:[-12,20,0],orange:[0,20,0]}],food:['食物更可口',{red:[0,15,0],orange:[0,20,4],yellow:[-5,15,5],green:[5,10,0]}],mute:['低飽和質感',{red:[0,-30,0],orange:[0,-15,0],yellow:[0,-40,0],green:[0,-45,0],aqua:[0,-40,0],blue:[0,-35,0],purple:[0,-50,0],magenta:[0,-50,0]}]};
  const N=33,CACHE=new Map();
  function rgb2hsl(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;}return[h,s,l];}
  function hsl2rgb(h,s,l){h=((h%360)+360)%360/360;if(s<=0)return[l,l,l];const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=t=>{t<0&&(t+=1);t>1&&(t-=1);return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};return[f(h+1/3),f(h),f(h-1/3)];}
  function weights(h){const w=new Array(8).fill(0);for(let i=0;i<8;i++){const a=COLS[i][2],b=COLS[(i+1)%8][2]+(i===7?360:0);let x=h;if(i===7&&x<a)x+=360;if(x>=a&&x<=b){const t=(x-a)/(b-a),u=t*t*(3-2*t);w[i]+=1-u;w[(i+1)%8]+=u;break;}}return w;}
  function active(v){return v&&COLS.some(c=>{const a=v[c[0]];return a&&(a[0]||a[1]||a[2]);});}
  function build(v){const key='hsl'+JSON.stringify(v);if(CACHE.has(key))return CACHE.get(key);const rgb=new Uint8Array(N*N*N*3);
    const A=COLS.map(c=>v[c[0]]||[0,0,0]);
    for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){const R=r/(N-1),G=g/(N-1),B=b/(N-1);let[h,s,l]=rgb2hsl(R,G,B);const w=weights(h),k=Math.min(1,s*2.2)*(1-Math.pow(Math.abs(2*l-1),3));let dh=0,ds=0,dl=0;
      for(let i=0;i<8;i++){if(!w[i])continue;dh+=w[i]*A[i][0];ds+=w[i]*A[i][1];dl+=w[i]*A[i][2];}
      let o=[R,G,B];if(k>0&&(dh||ds||dl)){const h2=h+dh*.3*k,s2=Math.max(0,Math.min(1,s*(1+ds/100*k))),L=dl/100*k*.5,l2=L>0?l+(1-l)*L:l*(1+L);o=hsl2rgb(h2,s2,Math.max(0,Math.min(1,l2)));}
      const i=(r+g*N+b*N*N)*3;rgb[i]=Math.round(o[0]*255);rgb[i+1]=Math.round(o[1]*255);rgb[i+2]=Math.round(o[2]*255);}
    const L={n:N,rgb,key};if(CACHE.size>40)CACHE.clear();CACHE.set(key,L);return L;}
  let tmp=null;
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&active(c.hsl)&&window.rabyLut&&src){let s=src;if(c.lut){if(!tmp)tmp=document.createElement('canvas');tmp.width=Math.round(sw);tmp.height=Math.round(sh);tmp.getContext('2d').drawImage(src,0,0,tmp.width,tmp.height);s=tmp;}
      const o=rabyLut.apply(s,sw,sh,build(c.hsl),1);if(o){if(c.lut){/* 原本的 LUT 在外層：先套好 HSL 存起來再交給它 */const k=document.createElement('canvas');k.width=o.width;k.height=o.height;k.getContext('2d').drawImage(o,0,0);src=k;}else src=o;}}
    return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  function norm(n){n=String(n||'');const f=COLS.find(c=>c[0]===n||c[1]===n);if(!f)throw new Error('顏色要是 '+COLS.map(c=>c[0]).join('、'));return f[0];}
  function setOne(c,col,h,s,l){const v={...(c.hsl||{})},o=v[col]||[0,0,0];const nv=[h==null?o[0]:clamp(+h,-100,100),s==null?o[1]:clamp(+s,-100,100),l==null?o[2]:clamp(+l,-100,100)];if(nv.every(x=>!x))delete v[col];else v[col]=nv;c.hsl=Object.keys(v).length?v:undefined;if(!c.hsl)delete c.hsl;}
  let cur='red';
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||kindOf(c)!=='v'||c.kind==='text')return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const box=el('div','hslBox');box.style.cssText='margin-top:8px;padding-top:6px;border-top:1px solid var(--line,#333)';const h=el('div');h.style.cssText='font-weight:700;margin-bottom:4px';h.textContent='只調某個顏色（HSL）';box.append(h);
    const tip=el('div');tip.style.cssText='font-size:11px;opacity:.65;margin-bottom:6px';tip.textContent='選一個顏色，只改它：色相（往旁邊的顏色偏）、飽和度、明亮度。灰色和黑白不會被改到。';box.append(tip);
    const ps=el('select');ps.append(new Option('現成…',''));Object.entries(PRE).forEach(([k,v])=>ps.append(new Option(v[0],k)));ps.onchange=()=>{if(!ps.value)return;c.hsl=JSON.parse(JSON.stringify(PRE[ps.value][1]));commit();toast('已套用「'+PRE[ps.value][0]+'」，可以再細調');};box.append(uiRow('',ps));
    const dots=el('div');dots.style.cssText='display:flex;gap:6px;margin:6px 0';COLS.forEach(([k,n,,col])=>{const d=el('button','hslDot');d.dataset.col=k;d.title=n+((c.hsl&&c.hsl[k])?'（有調過）':'');d.style.cssText='width:22px;height:22px;border-radius:50%;padding:0;border:2px solid '+(cur===k?'#fff':'transparent')+';background:'+col+';position:relative';if(c.hsl&&c.hsl[k]){const m=el('span');m.style.cssText='position:absolute;right:-3px;top:-3px;width:7px;height:7px;border-radius:50%;background:#fff';d.append(m);}d.onclick=()=>{cur=k;buildProps();};dots.append(d);});box.append(dots);
    const nm=COLS.find(x=>x[0]===cur)[1];[['色相',0],['飽和度',1],['明亮度',2]].forEach(([lb,j])=>box.append(uiRow(nm+'：'+lb,uiRange(()=>((c.hsl&&c.hsl[cur])||[0,0,0])[j],v=>{const a=[null,null,null];a[j]=v;setOne(c,cur,...a);},-100,100,1))));
    box.append(uiRow('',uiBtn('這個顏色歸零',()=>{setOne(c,cur,0,0,0);commit();})),uiRow('',uiBtn('HSL 全部歸零',()=>{delete c.hsl;commit();})),uiRow('',uiBtn('HSL 套到全部影片',()=>{let n=0;P.clips.forEach(k=>{if(kindOf(k)==='v'&&k.kind!=='text'&&k!==c){k.hsl=c.hsl?JSON.parse(JSON.stringify(c.hsl)):undefined;if(!k.hsl)delete k.hsl;n++;}});commit();toast('已套到另外 '+n+' 段');})));
    sec.append(box);if(window.prHC)sec.append(prHC.editor(c));};
  reg('clip.hsl','只調某個顏色（HSL）：色相、飽和度、明亮度','clip, color（red／orange／yellow／green／aqua／blue／purple／magenta）, hue, sat, light（-100～100）, preset（sky／skin／teal／autumn／food／mute）, reset, toAll',a=>{const c=cmdClip(a);if(!c||kindOf(c)!=='v'||c.kind==='text')throw new Error('請選影片或圖片片段');
    if(a.reset)delete c.hsl;if(a.preset){const p=PRE[a.preset];if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));c.hsl=JSON.parse(JSON.stringify(p[1]));}
    if(a.color)setOne(c,norm(a.color),a.hue,a.sat,a.light);
    if(a.toAll)P.clips.forEach(k=>{if(kindOf(k)==='v'&&k.kind!=='text'&&k!==c){k.hsl=c.hsl?JSON.parse(JSON.stringify(c.hsl)):undefined;if(!k.hsl)delete k.hsl;}});return c.hsl||null;});
  window.prHSL={build,COLS,PRE};
})();
/* v234 多個序列（像剪輯軟體一個專案裡有好幾條時間軸：16:9 正片、9:16 短影音、15 秒版）。
   目前這條就是 P.clips／TRACKS／P.w／P.h／P.markers／P.io；其他的放在 P.seqs=[{id,name,w,h,clips,tracks,markers,io}]，P.seqCur／P.seqName＝目前這條。
   切換時把目前的存進 P.seqs、換成另一條；復原記錄從切換那一刻重新開始（跟開專案一樣）。素材庫共用。存進專案檔和自動存檔。 */
(function(){
  P.seqs=P.seqs||[];P.seqCur=P.seqCur||1;P.seqName=P.seqName||'序列 1';
  const snap=()=>({id:P.seqCur,name:P.seqName,w:P.w,h:P.h,clips:P.clips.map(cpClip),tracks:cpTracks(TRACKS),markers:(P.markers||[]).map(m=>({...m})),io:P.io?{...P.io}:null});
  const all=()=>[snap(),...P.seqs].sort((a,b)=>a.id-b.id);
  const nextId=()=>Math.max(P.seqCur,...P.seqs.map(s=>s.id))+1;
  function load(s){pause();P.seqCur=s.id;P.seqName=s.name;P.clips=s.clips.map(cpClip);TRACKS=Array.isArray(s.tracks)&&s.tracks.length?cpTracks(s.tracks):DEF_TRACKS();P.markers=(s.markers||[]).map(m=>({...m}));P.io=s.io?{...s.io}:null;P.sel=null;P.t=Math.min(P.t,Math.max(0,...P.clips.map(c=>c.start+c.dur),0));
    uid=Math.max(uid,...P.clips.map(c=>c.id+1));setSize(s.w,s.h,true);window.__tlForce=1;hist=[];hi=-1;commit();if(typeof buildProps==='function')buildProps();bar();}
  function find(v){const L=all();const s=L.find(x=>x.id===+v||x.name===v);if(!s)throw new Error('沒有這個序列');return s;}
  function switchTo(v){const s=find(v);if(s.id===P.seqCur)return s.id;const cur=snap();P.seqs=P.seqs.filter(x=>x.id!==s.id).concat([cur]);load(s);toast('已切換到「'+s.name+'」');return s.id;}
  function create(o){o=o||{};const cur=snap();const id=nextId();const name=String(o.name||('序列 '+id)).slice(0,40);let w=+o.w||P.w,h=+o.h||P.h;
    const s={id,name,w,h,clips:o.copy?cur.clips.map(cpClip):[],tracks:o.copy?cur.tracks:DEF_TRACKS(),markers:o.copy?cur.markers:[],io:null};
    if(o.copy&&(w!==P.w||h!==P.h)){/* 換比例：影片／圖片照新畫面填滿，位置歸中 */s.clips.forEach(c=>{if(c.kind!=='text'&&c.kind!=='nest'&&kindOf(c)==='v'&&(!c.track||c.track==='V1'||c.fit==='cover')){c.fit='cover';}});}
    P.seqs=P.seqs.concat([cur]);if(o.copy&&(w!==P.w||h!==P.h)&&window.prReflow){const f=prReflow(s.clips,w,h);P.w=w;P.h=h;f();P.w=cur.w;P.h=cur.h;}load(s);toast('已建立「'+name+'」'+(o.copy?'（複製了 '+s.clips.length+' 段）':''));return id;}
  function rename(v,name){const s=find(v);name=String(name||'').trim().slice(0,40);if(!name)throw new Error('名字不能空白');if(s.id===P.seqCur)P.seqName=name;else{const t=P.seqs.find(x=>x.id===s.id);t.name=name;}auto&&auto.touch&&auto.touch();bar();return name;}
  function remove(v){const s=find(v);if(!P.seqs.length)throw new Error('至少要留一個序列');if(s.id===P.seqCur){const other=P.seqs.slice().sort((a,b)=>a.id-b.id)[0];P.seqs=P.seqs.filter(x=>x.id!==other.id);load(other);}else{P.seqs=P.seqs.filter(x=>x.id!==s.id);auto&&auto.touch&&auto.touch();bar();}return true;}
  const _ds=deserialize;deserialize=function(txt){_ds.apply(this,arguments);let d={};try{d=JSON.parse(txt);}catch(e){}P.seqs=Array.isArray(d.seqs)?d.seqs.filter(s=>s&&Array.isArray(s.clips)):[];P.seqCur=+d.seqCur||1;P.seqName=String(d.seqName||'序列 1');P.seqs.forEach(s=>s.clips.forEach(c=>{uid=Math.max(uid,c.id+1);}));bar();};
  /* 序列分頁列（時間軸上面） */
  const B=document.createElement('div');B.id='seqBar';B.style.cssText='display:flex;gap:4px;align-items:center;padding:0 4px;overflow-x:auto;font-size:12px;flex:1;min-width:120px;scrollbar-width:none';
  {const z=$('#zoom').closest('label');z.before(B);}/* v423：跟時間軸工具同一列（以前自己佔了 270px 的格子，把時間軸擠到下面） */
  const SZ=[['same','跟目前一樣'],['1920x1080','橫式 16:9'],['1080x1920','直式 9:16'],['1080x1080','方形 1:1'],['1080x1350','直式 4:5'],['3840x2160','4K 16:9']];
  function bar(){B.textContent='';
    all().forEach(s=>{const t=document.createElement('button');t.className='seqTab';t.dataset.id=s.id;t.textContent=s.name;t.title=`${s.name}（${s.w}×${s.h}，${s.clips.length} 段）\n點一下切換、點兩下改名、右鍵刪除`;
      t.style.cssText='font-size:12px;padding:2px 10px;border-radius:8px;white-space:nowrap;'+(s.id===P.seqCur?'background:var(--acc,#9b6bff);color:var(--onacc,#fff)':'');
      t.onclick=()=>{try{switchTo(s.id);}catch(e){toast(e.message);}};t.ondblclick=async()=>{const n=await rabyAsk('序列名字',s.name);if(n){try{rename(s.id,n);}catch(e){toast(e.message);}}};
      t.oncontextmenu=async e=>{e.preventDefault();if(!P.seqs.length)return toast('至少要留一個序列');if(await rabyConfirm('刪掉序列「'+s.name+'」？（素材不會被刪）'))remove(s.id);};B.append(t);});
    const add=document.createElement('button');add.id='seqAdd';add.textContent='＋';add.title='新增序列（空白、複製成直式、橫式、方形）';add.style.cssText='font-size:12px;padding:2px 8px;white-space:nowrap';
    add.onclick=async()=>{const r=await rabyChoose('新序列',[['empty','空白序列','跟目前一樣大小'],['copy','複製目前這個','同樣的片段，再改成別的版本'],['v916','複製成直式 9:16','短影音版：影片自動填滿直式畫面'],['h169','複製成橫式 16:9','正片版'],['s11','複製成方形 1:1','']]);if(!r)return;
      const o={empty:{},copy:{copy:true},v916:{copy:true,w:1080,h:1920,name:P.seqName+'（直式）'},h169:{copy:true,w:1920,h:1080,name:P.seqName+'（橫式）'},s11:{copy:true,w:1080,h:1080,name:P.seqName+'（方形）'}}[r];create(o);};B.append(add);}
  bar();
  reg('sequence.new','新增序列（一個專案好幾條時間軸）','name, copy（true＝複製目前的片段）, size（1920x1080／1080x1920／1080x1080…，不給＝跟目前一樣）',a=>{let w,h;if(a.size&&a.size!=='same'){const m=String(a.size).match(/(\d+)\D+(\d+)/);if(!m)throw new Error('size 要像 1080x1920');w=+m[1];h=+m[2];}return{nocommit:true,result:create({name:a.name,copy:!!a.copy,w,h})};});
  reg('sequence.switch','切換到別的序列','id 或 name',a=>({nocommit:true,result:switchTo(a.id??a.name)}));
  reg('sequence.rename','序列改名','id 或 name（不給＝目前這個）, to',a=>({nocommit:true,result:rename(a.id??a.name??P.seqCur,a.to)}));
  reg('sequence.delete','刪掉序列（素材不會被刪）','id 或 name',a=>({nocommit:true,result:remove(a.id??a.name)}));
  reg('sequence.list','列出序列','',()=>({nocommit:true,result:all().map(s=>({id:s.id,name:s.name,size:s.w+'x'+s.h,clips:s.clips.length,current:s.id===P.seqCur}))}));
  window.prSeq={all,switchTo,create,rename,remove};
})();
/* v240 動態圖卡（像剪映、Premiere 的動態圖形範本）：名字字卡（下方字卡）、進度條、倒數計時、追蹤按鈕。
   做法跟 v116 調整圖層一樣：素材是一張叫「圖卡.png」的透明小圖（存檔、自動存檔、復原、拖曳、剪短都照一般圖片片段），片段多一個 c.gfx={k,t1,t2,col,col2,pos,n}；
   畫的時候 gfxDraw() 照「片段內的時間」把圖卡畫在跟畫面一樣大的透明畫布上，再交給原本的 renderClip（所以位置、縮放、透明度、特效、淡入淡出照用）。
   進場／出場動畫圖卡自己做（0.45 秒），預覽和匯出一樣。 */
const GFX_NAME='圖卡.png';
const isGfxClip=c=>!!c&&!!c.gfx&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).name===GFX_NAME;
(function(){
  const KINDS={lower:'名字字卡',progress:'進度條',countdown:'倒數計時',cta:'追蹤按鈕'};
  const DEF={lower:{t1:'王小明',t2:'品牌主理人',col:'#ff4d8d',col2:'#ffffff',pos:'bl'},progress:{col:'#ff4d8d',col2:'#ffffff33',pos:'bottom'},countdown:{n:5,col:'#ffffff',col2:'#ff4d8d',pos:'c'},cta:{t1:'追蹤我',t2:'看更多',col:'#ff2d55',col2:'#ffffff',pos:'br'}};
  const FAM='"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif';
  const ease=x=>x<=0?0:x>=1?1:1-Math.pow(1-x,3);const back=x=>{x=Math.max(0,Math.min(1,x));const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};
  let buf=null;
  function gfxDraw(c,lt){const W=P.w,H=P.h;if(!buf)buf=document.createElement('canvas');if(buf.width!==W||buf.height!==H){buf.width=W;buf.height=H;}const x=buf.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);
    const g=c.gfx,D=Math.max(.1,c.dur),u=Math.min(W,H)/1080,A=.45,kin=ease(lt/A),kout=ease((D-lt)/A),k=Math.min(kin,kout),safe=Math.min(W,H)*.07;
    if(g.k==='lower'){const fs1=56*u,fs2=34*u;x.font=`800 ${fs1}px ${FAM}`;const w1=x.measureText(g.t1||'').width;x.font=`500 ${fs2}px ${FAM}`;const w2=g.t2?x.measureText(g.t2).width:0;
      const bw=Math.max(w1,w2)+60*u,bh=(g.t2?fs1+fs2+46*u:fs1+36*u),right=g.pos==='br',x0=right?W-safe-bw:safe,y0=H-safe*1.6-bh;
      x.save();x.beginPath();x.rect(right?x0+bw*(1-k):x0,y0-4*u,bw*k+12*u,bh+8*u);x.clip();
      x.fillStyle='rgba(0,0,0,.55)';x.beginPath();x.roundRect(x0,y0,bw,bh,14*u);x.fill();x.fillStyle=g.col;x.fillRect(right?x0+bw-10*u:x0,y0,10*u,bh);
      x.fillStyle=g.col2;x.textBaseline='top';const tx=right?x0+bw-30*u:x0+30*u;x.textAlign=right?'right':'left';x.font=`800 ${fs1}px ${FAM}`;x.globalAlpha=ease((lt-.15)/A)*Math.min(1,kout*1.4);x.fillText(g.t1||'',tx,y0+18*u);
      if(g.t2){x.font=`500 ${fs2}px ${FAM}`;x.globalAlpha*=.85;x.fillStyle=g.col;x.fillText(g.t2,tx,y0+24*u+fs1);}x.restore();}
    else if(g.k==='progress'){const h=Math.max(4,10*u),y=g.pos==='top'?0:H-h,p=Math.max(0,Math.min(1,lt/D));x.fillStyle=g.col2||'#ffffff33';x.fillRect(0,y,W,h);x.fillStyle=g.col;x.fillRect(0,y,W*p,h);x.beginPath();x.arc(W*p,y+h/2,h*1.1,0,Math.PI*2);x.fill();}
    else if(g.k==='countdown'){const n=Math.max(1,Math.round(g.n||D)),per=D/n,i=Math.min(n-1,Math.floor(lt/per)),f=(lt-i*per)/per,num=n-i,R=200*u,cx=W/2,cy=g.pos==='t'?safe+R+20*u:H/2;
      x.lineWidth=16*u;x.strokeStyle='rgba(255,255,255,.2)';x.beginPath();x.arc(cx,cy,R,0,Math.PI*2);x.stroke();x.strokeStyle=g.col2;x.lineCap='round';x.beginPath();x.arc(cx,cy,R,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-f));x.stroke();
      const s=back(f/.25);x.save();x.translate(cx,cy);x.scale(s,s);x.globalAlpha=f>.85?Math.max(0,(1-f)/.15):1;x.fillStyle=g.col;x.font=`900 ${R*1.15}px ${FAM}`;x.textAlign='center';x.textBaseline='middle';x.fillText(String(num),0,R*.05);x.restore();}
    else if(g.k==='cta'){const fs=50*u;x.font=`800 ${fs}px ${FAM}`;const tw=x.measureText(g.t1||'').width,bw=tw+fs*2.6,bh=fs*2.1,right=g.pos!=='bl'&&g.pos!=='bc',cx0=g.pos==='bc'?W/2-bw/2:right?W-safe-bw:safe,cy0=H-safe*2.6-bh;
      const s=Math.min(back(lt/A),kout);x.save();x.translate(cx0+bw/2,cy0+bh/2);x.scale(s,s);x.fillStyle=g.col;x.beginPath();x.roundRect(-bw/2,-bh/2,bw,bh,bh/2);x.fill();
      x.fillStyle=g.col2;x.beginPath();x.arc(-bw/2+bh*.5,0,bh*.28,0,Math.PI*2);x.fill();x.strokeStyle=g.col;x.lineWidth=5*u;x.beginPath();x.moveTo(-bw/2+bh*.5-bh*.12,0);x.lineTo(-bw/2+bh*.5+bh*.12,0);x.moveTo(-bw/2+bh*.5,-bh*.12);x.lineTo(-bw/2+bh*.5,bh*.12);x.stroke();
      x.fillStyle=g.col2;x.textAlign='left';x.textBaseline='middle';x.fillText(g.t1||'',-bw/2+bh*.95,2*u);
      if(g.t2){const p=(lt%1.6)/1.6;x.globalAlpha=1-p;x.strokeStyle=g.col;x.lineWidth=4*u;x.beginPath();x.roundRect(-bw/2-p*24*u,-bh/2-p*24*u,bw+p*48*u,bh+p*48*u,bh/2+p*24*u);x.stroke();}x.restore();}
    return buf;}
  const _dv=drawVisual;drawVisual=function(c,sp){if(!isGfxClip(c))return _dv.apply(this,arguments);const lt=P.t-c.start;if(lt<0||lt>c.dur)return;const src=gfxDraw(c,lt);const keep=c.fit;c.fit='cover';try{renderClip(ctx,P.w,P.h,c,src,P.w,P.h,P.t,sp);}finally{c.fit=keep;}};
  async function gfxFile(){const c=document.createElement('canvas');c.width=16;c.height=9;const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],GFX_NAME,{type:'image/png'});}
  async function add(a){a=a||{};const k=a.kind||'lower';if(!KINDS[k])throw new Error('kind 要是 lower、progress、countdown、cta');const at=a.at!=null?numv(a.at,0,7200,P.t):(k==='progress'?0:P.t),end=total();
    const d=a.dur!=null?numv(a.dur,.5,7200,4):k==='progress'?Math.max(2,end||10):k==='countdown'?(+a.n||5):4;
    let m=P.media.find(x=>x.name===GFX_NAME&&x.kind==='image'&&!x.missing);if(!m){await importMedia([await gfxFile()]);m=P.media.filter(x=>x.name===GFX_NAME&&x.kind==='image').pop();}if(!m)throw new Error('圖卡做不出來');
    const free=t=>!P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3);const up=vTracksUp().map(t=>t.id),used=up.filter(id=>P.clips.some(c=>c.track===id&&!c.nest&&c.start<at+d&&c.start+c.dur>at));const top=used.length?Math.max(...used.map(id=>up.indexOf(id))):-1;
    let tr=up.slice(top+1).map(id=>TRACKS.find(t=>t.id===id)).find(t=>t&&t.kind==='v'&&!t.lock&&free(t));if(!tr)tr=addTrack('v');
    const c=mkClip(m,tr.id,at);c.dur=d;c.fit='cover';c.inT='none';c.outT='none';c.gfx={k,...DEF[k]};['t1','t2','col','col2','pos'].forEach(q=>{if(a[q]!=null)c.gfx[q]=String(a[q]);});if(a.text!=null)c.gfx.t1=String(a.text);if(a.sub!=null)c.gfx.t2=String(a.sub);if(a.color)c.gfx.col=a.color;if(k==='countdown')c.gfx.n=Math.max(1,Math.round(+a.n||d));
    P.clips.push(c);P.sel=c.id;P.noWelcome=true;commit();buildTL&&buildTL();buildProps&&buildProps();return c.id;}
  function set(c,a){if(!isGfxClip(c))throw new Error('要選一段圖卡');const g={...c.gfx};['t1','t2','col','col2','pos'].forEach(q=>{if(a[q]!=null)g[q]=String(a[q]);});if(a.text!=null)g.t1=String(a.text);if(a.sub!=null)g.t2=String(a.sub);if(a.color)g.col=a.color;if(a.n!=null)g.n=Math.max(1,Math.round(+a.n));c.gfx=g;return g;}
  window.prGfx={add,set,gfxDraw,KINDS};
  reg('graphics.add','加動態圖卡（名字字卡、進度條、倒數計時、追蹤按鈕）','kind（lower／progress／countdown／cta）, text（主文字）, sub（副標）, color（主色）, col2（文字或底色）, pos（lower：bl/br；progress：top/bottom；cta：bl/bc/br；countdown：c/t）, at, dur, n（倒數幾秒）',a=>add(a));
  reg('graphics.set','改圖卡的字、顏色、位置','clip（不給＝選取的）, text, sub, color, col2, pos, n',a=>{const c=a.clip?P.clips.find(x=>x.id===+a.clip):sel();return set(c,a);});
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!isGfxClip(c))return;const B=$('#props'),h=B.querySelector('h4');if(h)h.textContent='圖卡：'+KINDS[c.gfx.k];const bn=$('#bNest');if(bn)bn.remove();
    const box=el('div','gfxBox');box.style.cssText='margin:4px 0 10px;display:grid;gap:6px';const g=c.gfx;
    const row=(lab,inp)=>{const r=el('label');r.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px';const s=el('span','',lab);s.style.width='56px';r.append(s,inp);return r;};
    const ch=(q,v)=>{set(c,{[q]:v});commit();};
    if(g.k==='lower'||g.k==='cta'){[['t1','主文字'],['t2',g.k==='cta'?'閃動外框（空白＝不要）':'副標']].forEach(([q,n])=>{const i=el('input');i.value=g[q]||'';i.style.flex='1';i.dataset.gfx=q;i.onchange=()=>ch(q,i.value);box.append(row(n,i));});}
    if(g.k==='countdown'){const i=el('input');i.type='number';i.min=1;i.max=60;i.value=g.n||5;i.dataset.gfx='n';i.onchange=()=>{set(c,{n:+i.value});c.dur=Math.max(.5,+i.value);commit();buildTL&&buildTL();};box.append(row('倒數秒數',i));}
    [['col','主色'],['col2',g.k==='progress'?'底色':'文字色']].forEach(([q,n])=>{const i=el('input');i.type='color';i.value=/^#[0-9a-f]{6}$/i.test(g[q])?g[q]:'#ffffff';i.dataset.gfx=q;i.onchange=()=>ch(q,i.value);box.append(row(n,i));});
    const PO={lower:[['bl','左下'],['br','右下']],progress:[['bottom','下面'],['top','上面']],countdown:[['c','正中間'],['t','上面']],cta:[['br','右下'],['bc','下中'],['bl','左下']]}[g.k];const s=el('select');PO.forEach(([v,n])=>s.append(new Option(n,v)));s.value=g.pos;s.dataset.gfx='pos';s.onchange=()=>{ch('pos',s.value);s.blur();};box.append(row('位置',s));
    const t=el('p','',g.k==='progress'?'進度條會在這段時間從 0 跑到滿；拉長片段就變慢。':'進場、出場動畫是圖卡自己做的；拉長片段就停留比較久。');t.style.cssText='color:var(--mut);font-size:12px;margin:0';box.append(t);
    if(h)h.after(box);else B.prepend(box);};
  /* 時間軸按鈕＋顯示 */
  const ref=$('#bAdjL')||$('#bSticker');if(ref){const b=el('button',ref.className,'圖卡');b.id='bGfx';b.title='名字字卡、進度條、倒數計時、追蹤按鈕';b.onclick=async()=>{const r=await rabyChoose('加哪一種圖卡？（放在播放頭，進度條從頭到尾）',[['lower','名字字卡','左下角名字＋職稱'],['progress','進度條','上面或下面一條跑的線'],['countdown','倒數計時','5、4、3、2、1'],['cta','追蹤按鈕','「追蹤我」彈出來']]);if(r)add({kind:r}).catch(e=>toast(e.message));};ref.after(b);}
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);if(!isGfxClip(c))return;if(d.firstChild&&d.firstChild.nodeType===3)d.firstChild.nodeValue='▤ '+KINDS[c.gfx.k]+(c.gfx.t1&&(c.gfx.k==='lower'||c.gfx.k==='cta')?'：'+c.gfx.t1:'');d.style.background='repeating-linear-gradient(135deg,#d6467a 0 8px,#c23a6b 8px 16px)';});return r;};
})();
/* v246 去掉沒講話的空白（像剪輯 App 的「智慧剪口播」）：用素材的音量（`m.rms`，每秒 40 格）找出片段裡安靜超過 minGap 秒的地方剪掉，
   講話的段落前後各留 pad 秒（不會切到字頭字尾），剩下的段落在同一條軌道上接起來，後面同軌的片段一起往前補（漣漪）。
   門檻＝這段聲音第 95 百分位音量往下 db（預設 -26 dB，「比講話小聲很多」就算安靜），所以錄音大小聲不同也能用。
   每一段接點加 0.06 秒聲音交叉淡化（v110 `axf`），不會有「啪」一聲。片段的關鍵影格會拿掉（時間對不起來）。
   限制：只看音量，不懂內容（呼吸聲、背景音樂大聲時會當成講話；很小聲的講話可能被剪掉）。面板按鈕從 v595 起用 prText.cut，字幕、圖片一起對齊；指令 audio.removeSilence 還是只動這一條軌道（要一起對齊用 text.removeGaps）。 */
(function(){
  function speechRanges(c,o={}){const m=mediaOf(c);if(!m||!m.rms)throw new Error('這段的聲音還在分析，等幾秒再試（或這段沒有聲音）');
    const sp=c.speed||1,a=Math.max(0,Math.floor(c.in*40)),b=Math.min(m.rms.length,Math.ceil((c.in+c.dur*sp)*40));if(b-a<8)throw new Error('片段太短了');
    const seg=Array.from(m.rms.slice(a,b)),sorted=[...seg].sort((p,q)=>p-q),loud=sorted[Math.floor(sorted.length*.95)]||0;if(!(loud>1e-4))throw new Error('這段幾乎沒有聲音');
    const thr=loud*Math.pow(10,(o.db??-26)/20),pad=Math.round((o.pad??.12)*40),gap=Math.max(2,Math.round((o.minGap??.5)*40)-2*pad);/* 安靜多久是量整段空白，前後留的那一點也算在裡面（v587） */
    const on=seg.map(v=>v>thr);/* 去掉很短的雜音（< 0.075 秒）*/for(let i=0;i<on.length;){if(!on[i]){i++;continue;}let j=i;while(j<on.length&&on[j])j++;if(j-i<3)for(let k=i;k<j;k++)on[k]=false;i=j;}
    const keep=new Uint8Array(on.length);on.forEach((v,i)=>{if(v)for(let k=Math.max(0,i-pad);k<=Math.min(on.length-1,i+pad);k++)keep[k]=1;});
    /* 安靜但不夠長的留著 */for(let i=0;i<keep.length;){if(keep[i]){i++;continue;}let j=i;while(j<keep.length&&!keep[j])j++;if(j-i<gap&&i>0&&j<keep.length)for(let k=i;k<j;k++)keep[k]=1;i=j;}
    const R=[];for(let i=0;i<keep.length;){if(!keep[i]){i++;continue;}let j=i;while(j<keep.length&&keep[j])j++;R.push([(a+i)/40,(a+j)/40]);i=j;}
    const t0=c.in,t1=c.in+c.dur*sp;return R.map(([s,e])=>[Math.max(t0,s),Math.min(t1,e)]).filter(([s,e])=>e-s>.05);}
  function removeSilence(c,o={}){if(!c)throw new Error('先選一個有聲音的片段');if(c.kind==='text'||c.kind==='nest'||!mediaOf(c)||mediaOf(c).kind==='image')throw new Error('要選影片或聲音片段');if(trackLocked(c))throw new Error('這條軌道鎖住了');
    if(c.ramp||c.vr||c.remix||c.rev)throw new Error('有變速曲線、音樂自動配長度或倒轉的片段不能用');const sp=c.speed||1,R=speechRanges(c,o);if(!R.length)throw new Error('整段都很安靜，沒有東西可以留');
    const t0=c.in,t1=c.in+c.dur*sp,cuts=[];let p=t0;R.forEach(([s,e])=>{if(s-p>.01)cuts.push([p,s]);p=e;});if(t1-p>.01)cuts.push([p,t1]);
    const removed=cuts.reduce((s,[a,b])=>s+(b-a)/sp,0);if(o.dry)return{cuts:cuts.map(x=>x.map(v=>+v.toFixed(2))),removed:+removed.toFixed(2),pieces:R.length};
    if(removed<.05)return{cuts:[],removed:0,pieces:1};
    const end0=c.start+c.dur,hadKf=!!(c.kf&&c.kf.length||c.ek),pieces=[];let t=c.start;
    R.forEach(([s,e],i)=>{const n=i?cpClip(c):c;if(i)n.id=uid++;n.start=+t.toFixed(4);n.in=s;n.dur=+((e-s)/sp).toFixed(4);if(i){n.fadeIn=0;n.axf=.06;if(n.tr)delete n.tr;n.inT='none';}if(i<R.length-1){n.fadeOut=0;n.outT='none';}else if(i)n.fadeOut=c.fadeOut;
      if(hadKf){delete n.kf;delete n.ek;}if(i)P.clips.push(n);pieces.push(n);t+=n.dur;});
    const sh=end0-t;P.clips.forEach(k=>{if(pieces.includes(k))return;if(k.track===c.track&&(k.nest||null)===(c.nest||null)&&k.start>=end0-1e-4)k.start=Math.max(0,+(k.start-sh).toFixed(4));});
    return{cuts:cuts.map(x=>x.map(v=>+v.toFixed(2))),removed:+removed.toFixed(2),pieces:pieces.length,clips:pieces.map(k=>k.id),kfDropped:hadKf};}
  reg('audio.removeSilence','去掉沒講話的空白：把片段裡安靜的地方剪掉、後面接上（像智慧剪口播）','clip（預設選取的）, db（比講話小聲多少算安靜，預設 -26）, minGap（安靜超過幾秒才剪，預設 0.5）, pad（講話前後留幾秒，預設 0.12）, dry（true＝只列出會剪哪裡）',a=>{
    const c=P.clips.find(x=>x.id===+(a.clip||P.sel));const r=removeSilence(c,{db:a.db!=null?+a.db:undefined,minGap:a.minGap!=null?+a.minGap:undefined,pad:a.pad!=null?+a.pad:undefined,dry:!!a.dry});
    if(a.dry||!r.removed)return{nocommit:true,result:r};P.sel=r.clips[0];return r;});
  const LV=[['normal','一般（安靜 0.5 秒以上就剪）',{db:-26,minGap:.5}],['tight','剪得緊湊（0.3 秒，節奏快）',{db:-24,minGap:.3,pad:.08}],['loose','保守（1 秒以上才剪，留呼吸）',{db:-30,minGap:1,pad:.2}]];
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=P.clips.find(x=>x.id===P.sel);if(!c||c.kind==='text'||c.kind==='nest')return;const m=mediaOf(c);if(!m||!(m.kind==='video'||m.kind==='audio'))return;
    const h=[...$('#props').querySelectorAll('h4')].find(x=>/^聲音/.test(x.textContent.trim()));if(!h)return;
    const b=uiBtn('去掉沒講話的空白…',async()=>{const v=await rabyChoose('去掉沒講話的空白',LV.map(([k,t])=>[k,t,'']));if(!v)return;const o=LV.find(x=>x[0]===v)[2];
      try{const d=removeSilence(c,{...o,dry:true});if(!d.cuts.length)return toast('沒有找到夠長的安靜地方');
        if(!(await rabyConfirm(`會剪掉 ${d.cuts.length} 段安靜的地方，共 ${d.removed} 秒，後面的片段會往前補。`)))return;/* v595：字幕、圖片、標題一起對齊 */if(window.prText&&!c.nest&&!P.openNest){const s=c.speed||1,q=prText.cut(d.cuts.map(x=>x.map(v=>c.start+(v-c.in)/s)),null,'去掉沒講話的空白',c);toast(`剪掉 ${q.cuts} 段、${q.seconds} 秒，字幕和圖片一起對齊了`);return;}const r=removeSilence(c,o);P.sel=r.clips[0];commit();toast(`剪掉 ${r.cuts.length} 段、${r.removed} 秒`+(r.kfDropped?'（關鍵影格拿掉了）':''));}catch(e){toast(e.message);}});
    b.id='bSilence';b.title='講話的影片：自動把沒講話、停頓的地方剪掉接起來（只看音量）';const sec=h.parentNode,ref=sec&&(sec.querySelector('#bSyncA')||sec.querySelector('.dnBox'));if(ref)ref.after(b);else if(sec&&sec.classList.contains('psec'))sec.append(b);else h.after(b);}catch(e){}};
  window.prSilence={speechRanges,removeSilence};
})();
/* v252 左右聲道（像專業剪輯軟體的「聲像」「聲道音量」「用左聲道填滿」）：片段 c.pan（-1 左～1 右）、c.chm（stereo 原本／mono 合成單聲道／left 只用左聲道／right 只用右聲道／swap 左右對調）。
   做法：先把聲音變成兩聲道（單聲道素材自動複製到兩邊），ChannelSplitter→4 個 gain 的矩陣→ChannelMerger，左右＝平衡（往左＝右邊變小，不會變大聲）。
   預覽：wireAudio 包一層插在等化器（v169）和音量之間（`r.pn`），sync 時照片段更新；匯出：prEqIn 包一層（src→等化器→聲道→音量）。 */
(function(){
  const MAT={stereo:[1,0,0,1],mono:[.5,.5,.5,.5],left:[1,0,1,0],right:[0,1,0,1],swap:[0,1,1,0]};
  const CHN=[['stereo','原本（立體聲）'],['mono','合成單聲道（兩邊一樣）'],['left','只用左聲道（填滿兩邊）'],['right','只用右聲道（填滿兩邊）'],['swap','左右對調']];
  const kp=c=>c&&c.ek&&c.ek.pan&&c.ek.pan.length,panAt=(c,t)=>kp(c)?prEk.at(c,'pan',t-c.start):+c.pan||0;/* v524：左右可以做動畫（c.ek.pan） */
  const on=c=>c&&(kp(c)||(c.pan&&Math.abs(c.pan)>.001)||(c.chm&&c.chm!=='stereo'));
  function build(ctx){const up=ctx.createGain();up.channelCount=2;up.channelCountMode='explicit';up.channelInterpretation='speakers';
    const sp=ctx.createChannelSplitter(2),mg=ctx.createChannelMerger(2),g=[0,1,2,3].map(()=>ctx.createGain());
    up.connect(sp);sp.connect(g[0],0);sp.connect(g[1],1);sp.connect(g[2],0);sp.connect(g[3],1);g[0].connect(mg,0,0);g[1].connect(mg,0,0);g[2].connect(mg,0,1);g[3].connect(mg,0,1);
    return{inp:up,out:mg,g,key:''};}
  function setTo(ch,c,t){const m=MAT[(c&&c.chm)||'stereo']||MAT.stereo,p=Math.max(-1,Math.min(1,c?t==null?+c.pan||0:panAt(c,t):0)),k=m.join()+'|'+p;if(ch.key===k)return;ch.key=k;const kL=p>0?1-p:1,kR=p<0?1+p:1;m.forEach((v,i)=>ch.g[i].gain.value=v*(i<2?kL:kR));}
  const _e=window.prEqIn;window.prEqIn=function(ctx,c,dest){let d=dest;if(on(c)){const ch=build(ctx);setTo(ch,c,kp(c)?c.start:null);if(kp(c)){const n=Math.max(2,Math.ceil(c.dur*50)+1),m=MAT[c.chm||'stereo']||MAT.stereo,P0=Array.from({length:n},(_,i)=>Math.max(-1,Math.min(1,panAt(c,c.start+c.dur*i/(n-1))))),s0=Math.max(0,c.start),k0=Math.max(0,Math.round(-c.start/c.dur*(n-1)));m.forEach((v,i)=>{if(v&&n-k0>1)ch.g[i].gain.setValueCurveAtTime(Float32Array.from(P0.slice(k0),p=>v*(i<2?p>0?1-p:1:p<0?1+p:1)),s0,c.start+c.dur-s0);});}ch.out.connect(dest);d=ch.inp;}return _e?_e(ctx,c,d):d;};
  const _w=wireAudio;wireAudio=function(e,r){_w.apply(this,arguments);if(!r.node||!r.gain)return;try{const ch=build(r.node.context);setTo(ch,null);const from=r.eq?r.eq.out:r.node;from.disconnect();from.connect(ch.inp);ch.out.connect(r.gain);r.pn=ch;}catch(err){}};
  const _s=sync;sync=function(){const x=_s.apply(this,arguments);try{for(const[id,r]of elMap){if(!r.pn)continue;const c=P.clips.find(q=>q.id===id);if(c)setTo(r.pn,c,kp(c)&&!(c.id===P.sel&&!P.playing)?P.t:null);}}catch(e){}return x;};
  function targets(a){const l=(a.clips||(a.clip!=null?[a.clip]:[])).map(id=>P.clips.find(c=>c.id===+id)).filter(Boolean);if(!l.length){const s=P.clips.find(c=>c.id===P.sel);if(s)l.push(s);}const ok=l.filter(c=>c.kind!=='text'&&mediaOf(c)&&mediaOf(c).kind!=='image');if(!ok.length)throw new Error('先選一個有聲音的片段');return ok;}
  reg('audio.pan','左右聲道：聲音往左或往右（聲像）、只用左／右聲道、合成單聲道、左右對調','clips（片段 id 陣列，不給＝選取的）, pan（-100 左～100 右，0＝中間）, channels（stereo／mono／left／right／swap）, reset',a=>{const l=targets(a);
    if(a.channels!=null&&!MAT[a.channels])throw new Error('channels 要是 '+Object.keys(MAT).join('、'));
    for(const c of l){if(a.reset){delete c.pan;delete c.chm;continue;}if(a.pan!=null)c.pan=Math.round(Math.max(-100,Math.min(100,+a.pan||0)))/100;if(a.channels!=null)c.chm=a.channels;if(!c.pan)delete c.pan;if(c.chm==='stereo')delete c.chm;}
    return{clips:l.length,pan:Math.round((l[0].pan||0)*100),channels:l[0].chm||'stereo'};});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=P.clips.find(x=>x.id===P.sel);if(!c||c.kind==='text')return;const m=mediaOf(c);if(!m||m.kind==='image'||(typeof isAdjClip==='function'&&isAdjClip(c)))return;
    const h=[...$('#props').querySelectorAll('h4')].find(x=>/^聲音/.test(x.textContent.trim()));if(!h)return;const box=el('div','panBox');
    const lab=el('div');lab.style.cssText='font-size:12px;margin:6px 0 2px';const show=()=>{const v=Math.round((c.pan||0)*100);lab.textContent='左右：'+(v===0?'中間':v<0?'偏左 '+(-v):'偏右 '+v);};show();
    const r=document.createElement('input');r.type='range';r.min=-100;r.max=100;r.step=1;r.value=Math.round((c.pan||0)*100);r.id='cPan';r.style.width='100%';r.title='點兩下回到中間';
    r.oninput=()=>{c.pan=(+r.value)/100;show();sync();};r.onchange=()=>{runCmd('audio.pan',{clips:[c.id],pan:+r.value});commit();};r.ondblclick=()=>{r.value=0;runCmd('audio.pan',{clips:[c.id],pan:0});commit();buildProps();};
    const s=document.createElement('select');s.id='cChm';CHN.forEach(([v,t])=>s.append(new Option(t,v)));s.value=c.chm||'stereo';s.onchange=()=>{runCmd('audio.pan',{clips:[c.id],channels:s.value});commit();toast(s.value==='left'||s.value==='right'?'常用在只有一邊有收到音的麥克風':'已改聲道');};
    const pr=el('div');pr.dataset.ekn='左右聲道';pr.style.cssText='display:flex;align-items:center;gap:6px';pr.append(r);box.append(lab,pr,uiRow('聲道',s));const eq=h.parentElement.querySelector('.eqBox');if(eq)eq.after(box);else h.parentElement.append(box);}catch(e){}};
  window.prPan={MAT,on,panAt};
})();

/* ---------- v258 只匯出聲音（WAV、分軌、響度標準化）＋ YouTube 章節 ---------- */
(function(){
  function wav(buf,bits){const ch=buf.numberOfChannels,n=buf.length,sr=buf.sampleRate,bps=bits/8,data=n*ch*bps,ab=new ArrayBuffer(44+data),v=new DataView(ab);let o=0;
    const s=t=>{for(let i=0;i<t.length;i++)v.setUint8(o++,t.charCodeAt(i));},u32=x=>{v.setUint32(o,x,true);o+=4;},u16=x=>{v.setUint16(o,x,true);o+=2;};
    s('RIFF');u32(36+data);s('WAVE');s('fmt ');u32(16);u16(1);u16(ch);u32(sr);u32(sr*ch*bps);u16(ch*bps);u16(bits);s('data');u32(data);
    const C=[];for(let c=0;c<ch;c++)C.push(buf.getChannelData(c));
    for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const x=Math.max(-1,Math.min(1,C[c][i]));if(bits===16){v.setInt16(o,x<0?x*32768:x*32767,true);o+=2;}else{const q=Math.round(x<0?x*8388608:x*8388607);v.setUint8(o,q&255);v.setUint8(o+1,(q>>8)&255);v.setUint8(o+2,(q>>16)&255);o+=3;}}
    return new Blob([ab],{type:'audio/wav'});}
  /* 響度（近似 LUFS：K 加權＋400ms 方塊＋-70 絕對、-10 相對門檻） */
  async function lufs(buf){const ch=Math.min(2,buf.numberOfChannels),oc=new OfflineAudioContext(ch,buf.length,buf.sampleRate),src=oc.createBufferSource();src.buffer=buf;
    const hs=oc.createBiquadFilter();hs.type='highshelf';hs.frequency.value=1681;hs.gain.value=4;const hp=oc.createBiquadFilter();hp.type='highpass';hp.frequency.value=38;hp.Q.value=-6.02;/* 瀏覽器的高通 Q 是用 dB 算的：0.5 倍＝-6 dB */
    src.connect(hs);hs.connect(hp);hp.connect(oc.destination);src.start();const k=await oc.startRendering(),sr=k.sampleRate,B=Math.round(.4*sr),H=Math.round(.1*sr),C=[];for(let c=0;c<ch;c++)C.push(k.getChannelData(c));
    const bl=[];for(let s=0;s+B<=k.length;s+=H){let z=0;for(const d of C){let q=0;for(let i=s;i<s+B;i++)q+=d[i]*d[i];z+=q/B;}bl.push(z);}if(!bl.length)return -70;
    const L=z=>-.691+10*Math.log10(z||1e-12);let g=bl.filter(z=>L(z)>-70);if(!g.length)return -70;const m=g.reduce((a,b)=>a+b,0)/g.length,rel=L(m)-10;g=g.filter(z=>L(z)>rel);return L(g.reduce((a,b)=>a+b,0)/g.length);}
  const peakOf=buf=>{let p=0;for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>p)p=a;}}return p;};
  async function norm(buf,target){const l=await lufs(buf),pk=peakOf(buf);if(l<=-69||!pk)return{buf,lufs:l,gain:0};let g=target-l;const lim=20*Math.log10(Math.pow(10,-1/20)/pk);if(g>lim)g=lim;const k=Math.pow(10,g/20);
    for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]*=k;}return{buf,lufs:l,gain:g,limited:g===lim};}
  /* MP3（v504，編碼器在 shared/mp3.js）：混音是 48kHz，直接編 */
  const toMp3=(buf,o)=>rabyMp3.encode({sr:buf.sampleRate,ch:Array.from({length:Math.min(2,buf.numberOfChannels)},(_,c)=>buf.getChannelData(c))},o);
  /* M4A（AAC，v513）：Chrome、Edge 在 Windows、Mac 都能編；不能編的瀏覽器請改 MP3 */
  async function toM4a(buf,o){const b=await rabyFast.audioFile(buf,{kbps:o.kbps||256,onProgress:o.onProgress,noOpus:!o.anyCodec}).catch(e=>{throw new Error(/AAC/.test(e.message)?'這個瀏覽器不能存 M4A，請改用 MP3':e.message);});return b;}
  async function exportAudio(o){o=o||{};const bits=o.bits==24?24:16,mp3=o.format==='mp3',m4=o.format==='m4a',name=(o.name||($('#eName')&&$('#eName').value)||'raby-pr').replace(/\.(wav|mp3|m4a)$/i,'');const res=[];
    const tracks=o.stems?TRACKS.filter(t=>P.clips.some(c=>c.track===t.id&&c.kind!=='text'&&(mediaOf(c)||{}).kind!=='image')):[null];if(!tracks.length)throw new Error('時間軸上沒有聲音');
    const sv=TRACKS.map(t=>[t,t.solo,t.mute]);try{for(const t of tracks){if(t)TRACKS.forEach(x=>{x.solo=x===t;x.mute=false;});
        const lu=o.lufs!=null&&o.lufs!==''&&o.lufs!==false;let buf=await expAudio({raw:!!t||lu});if(!buf){if(t)continue;throw new Error('時間軸上沒有聲音（或都靜音了）');}
        let info={};if(lu){if(t||!window.prMaster)info=await norm(buf,+o.lufs);else{info=await prMaster.toLufs(buf,+o.lufs);buf=info.buf;}}
        const nm=name+(t?'-'+(t.name||t.id):'')+(m4?'.m4a':mp3?'.mp3':'.wav'),blob=m4?await toM4a(buf,o):mp3?await toMp3(buf,{kbps:o.kbps,title:o.title||name,onProgress:o.onProgress}):wav(buf,bits);res.push({name:nm,blob,sec:+(buf.length/buf.sampleRate).toFixed(2),lufs:info.lufs!=null?+info.lufs.toFixed(1):undefined,gain:info.gain!=null?+info.gain.toFixed(1):undefined,limited:info.limited});}}
    finally{sv.forEach(([t,s,m])=>{t.solo=s;t.mute=m;});}
    if(!res.length)throw new Error('沒有可以匯出的聲音');
    if(!o.noDownload){if(res.length>1&&o.zip!==false)download(await rabyZip(res.map(r=>({name:r.name,blob:r.blob}))),name+'-分軌.zip');else res.forEach(r=>download(r.blob,r.name));}
    window.__prAudioOut=res;return res.map(({blob,...r})=>({...r,bytes:blob.size}));}
  function chapters(){const ms=(P.markers||[]).slice().sort((a,b)=>a.t-b.t);const f=t=>{t=Math.floor(t);const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0');};
    const L=ms.map((m,i)=>({t:m.t,name:m.name||('段落 '+(i+1))}));if(!L.length)throw new Error('時間軸上沒有標記（按 M 加標記，每個標記＝一個章節）');if(L[0].t>.5)L.unshift({t:0,name:'開場'});else L[0].t=0;
    const warn=[];if(L.length<3)warn.push('YouTube 至少要 3 個章節');for(let i=1;i<L.length;i++)if(L[i].t-L[i-1].t<10)warn.push('「'+L[i-1].name+'」不到 10 秒（YouTube 每章至少 10 秒）');
    return{text:L.map(x=>f(x.t)+' '+x.name).join('\n'),warn};}
  window.prAudioExport={exportAudio,lufs,wav,toMp3,chapters};
  const dlg=$('#dExp');if(dlg){const ft=dlg.querySelector('.foot');const b1=el('button',null,'只匯出聲音…');b1.id='bAudOut';const b2=el('button',null,'YouTube 章節');b2.id='bChap';b2.title='把時間軸上的標記變成影片說明裡的章節（0:00 開場…）';
    ft.prepend(b2);ft.prepend(b1);ft.style.flexWrap='wrap';
    b1.onclick=async()=>{const r=await rabyChoose('只匯出聲音',[['mix','整段混音（一個檔）'],['stems','分軌（每條軌道一個檔，ZIP）']],{check:['音量統一到 -14 LUFS（YouTube、IG 的標準）',false]});if(!r)return;const v=r.value||r;
      const bits=await rabyChoose('存成哪一種',[['mp3','MP3（傳給別人聽、上傳，檔案小）','256kbps，聽不出差別'],['320','MP3 最高音質','320kbps'],['m4a','M4A（AAC，蘋果裝置、IG 常用）','同樣大小音質比 MP3 好一點'],['16','WAV 16 位元（不壓縮）','要再剪輯用這個'],['24','WAV 24 位元（給混音師）']]);if(!bits)return;const bv=String(bits.value||bits),m3=bv==='mp3'||bv==='320',ma=bv==='m4a';
      toast('正在混音…');try{const out=await exportAudio({stems:v==='stems',bits:m3||ma?16:+bv,format:ma?'m4a':m3?'mp3':'wav',kbps:bv==='320'?320:256,onProgress:p=>toast('正在存檔… '+Math.round(p*100)+'%'),lufs:r.checked?-14:null});const a=out[0];toast('已匯出 '+out.length+' 個 '+(ma?'M4A':m3?'MP3':'WAV')+(a.lufs!=null?'（原本約 '+a.lufs+' LUFS，'+(a.gain>=0?'加 ':'減 ')+Math.abs(a.gain)+' dB'+(a.limited?'，為了不破音沒有完全拉到 -14':'')+'）':''));}catch(e){toast(e.message);}};
    b2.onclick=async()=>{try{const c=chapters();try{await navigator.clipboard.writeText(c.text);}catch(e){}await rabyAsk('YouTube 章節（已複製，貼到影片說明）'+(c.warn.length?'\n注意：'+c.warn.join('；'):''),c.text);}catch(e){toast(e.message);}};}
  reg('export.audio','只匯出聲音（WAV、MP3、M4A）：整段混音或分軌','stems（每條軌道一個檔）、format wav/mp3/m4a、kbps 128～320、bits 16/24、lufs（例如 -14，給了就統一響度、峰值不超過 -1 dB）、name、zip、noDownload；有入點出點時只匯出那段',async a=>({nocommit:true,result:await exportAudio(a)}));
  reg('export.chapters','把標記變成 YouTube 章節文字（0:00 開場…）','',()=>({nocommit:true,result:chapters()}));
})();

/* v264 跟 Premiere／Final Cut 交換專案（FCP7 XML，xmeml）：讀入 Premiere「匯出 → Final Cut Pro XML」的檔，變成我們的時間軸（素材先是「缺檔」，把原本的檔案拖進來或在對話框選，檔名一樣就自動接上）；
   也能把我們的時間軸存成 XML，給還在用 Premiere／DaVinci 的同事打開。 */
(function(){
  const kids=(e,n)=>e?[...e.children].filter(x=>x.tagName===n):[],k1=(e,n)=>kids(e,n)[0]||null,tx=(e,n)=>{const x=k1(e,n);return x?x.textContent.trim():'';},num=(e,n,d)=>{const v=parseFloat(tx(e,n));return isFinite(v)?v:d;};
  const rateOf=e=>{const r=k1(e,'rate');if(!r)return null;const tb=num(r,'timebase',0);if(!tb)return null;return/true/i.test(tx(r,'ntsc'))?tb*1000/1001:tb;};
  const fname=s=>{s=String(s||'');try{s=decodeURIComponent(s);}catch(e){}return s.replace(/^file:\/\/(localhost)?/i,'').split(/[\\/]/).pop();};
  const kindOf=n=>/\.(mp4|mov|m4v|webm|mkv|avi|mxf|mts|m2ts)$/i.test(n)?'video':/\.(mp3|wav|m4a|aac|ogg|flac|opus|aif|aiff)$/i.test(n)?'audio':/\.(jpe?g|png|webp|gif|bmp|tiff?|psd|avif)$/i.test(n)?'image':null;
  function parse(xml){const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw new Error('讀不懂這個檔（要是 Premiere「匯出 → Final Cut Pro XML」的 .xml）');
    const root=doc.documentElement;if(root.tagName!=='xmeml')throw new Error(root.tagName==='fcpxml'?'這是 Final Cut Pro X 的新格式（fcpxml），請在 Premiere 用「檔案 → 匯出 → Final Cut Pro XML」':'這不是 Final Cut Pro XML（xmeml）');
    const allS=[...doc.getElementsByTagName('sequence')].filter(s=>k1(s,'media')),seqs=allS.filter(s=>!s.parentElement||s.parentElement.tagName!=='clipitem');if(!seqs.length)throw new Error('檔案裡沒有序列');
    /* 巢狀序列可能只寫 id，內容在別的地方 */const seqBy=new Map(allS.map(s=>[s.getAttribute('id'),s]));const seq0=seqs.sort((a,b)=>num(b,'duration',0)-num(a,'duration',0))[0],notes=new Set(),stack=[];
    const files=new Map();for(const f of doc.getElementsByTagName('file')){const id=f.getAttribute('id');if(!id)continue;if(f.children.length&&!files.has(id)){const name=tx(f,'name')||fname(tx(f,'pathurl'));const sc=f.querySelector('media video samplecharacteristics');
        files.set(id,{name:name||fname(tx(f,'pathurl')),path:fname(tx(f,'pathurl'))?decodeURIComponent(tx(f,'pathurl').replace(/%(?![0-9a-f]{2})/gi,'%25')):'',kind:kindOf(name)||kindOf(fname(tx(f,'pathurl')))||(f.querySelector('media video')?'video':f.querySelector('media audio')?'audio':null),dur:num(f,'duration',0)/(rateOf(f)||rateOf(seq0)||30),w:sc?num(sc,'width',0):0,h:sc?num(sc,'height',0):0,hasA:!!f.querySelector('media audio')});}}
    const readSeq=seq=>{const fps=rateOf(seq)||30;
    const sc=seq.querySelector('media > video > format samplecharacteristics');const W=sc?num(sc,'width',0):0,H=sc?num(sc,'height',0):0;
    const items=[];
    const xy=v=>{const h=num(v,'horiz',NaN),q=num(v,'vert',NaN);return isFinite(h)&&isFinite(q)?[h,q]:null;},pv=(p,f)=>{const v=k1(p,'value');return v?f?f(v):parseFloat(v.textContent):NaN;};
    /* 參數：有關鍵影格的 when 是素材的格數 */const par=(p,inF,r,f)=>{if(!p)return null;const g=v=>f?f(v):parseFloat(v.textContent),K=kids(p,'keyframe').map(k=>({t:(num(k,'when',0)-inF)/r,v:k1(k,'value')?g(k1(k,'value')):NaN,e:'linear'})).filter(k=>Array.isArray(k.v)||isFinite(k.v));const v=K.length?K[0].v:k1(p,'value')?g(k1(p,'value')):null;return{v,K:K.length>1?K:null};};
    const gen=ci=>/^(generatoritem)$/.test(ci.tagName);
    const trackItems=(tr,kind,ti)=>{const els=[...tr.children],mine=[];els.forEach((ci,idx)=>{if(ci.tagName!=='clipitem'&&!gen(ci))return;
        const mm=(k1(ci,'sequence')||{getAttribute:()=>null}).getAttribute('id'),ns=k1(ci,'sequence')?(k1(k1(ci,'sequence'),'media')?k1(ci,'sequence'):seqBy.get(mm)):null;
        const fe=k1(ci,'file'),f=fe&&files.get(fe.getAttribute('id'));const filt=[...ci.getElementsByTagName('filter')].filter(x=>x.parentElement===ci),eff=filt.map(x=>k1(x,'effect')).concat(kids(ci,'effect')).filter(e=>e&&!/^false$/i.test(tx(e.parentElement,'enabled'))||e&&e.parentElement===ci);
        const P1=(e,id)=>[...e.getElementsByTagName('parameter')].find(p=>tx(p,'parameterid')===id),byE=id=>eff.find(e=>tx(e,'effectid')===id);
        let st=num(ci,'start',-1),en=num(ci,'end',-1);const inF=num(ci,'in',0),outF=num(ci,'out',0),r=rateOf(ci)||fps;
        const tAt=j=>{const t=els[j];return t&&t.tagName==='transitionitem'?t:null;},cutOf=t=>{const a=num(t,'start',0),b=num(t,'end',0),al=tx(t,'alignment');return al==='start-black'||al==='start'?a:al==='end-black'||al==='end'?b:(a+b)/2;};
        const T0=tAt(idx-1),T1=tAt(idx+1);let sh=0;if(st<0&&T0){st=cutOf(T0);sh=st-num(T0,'start',0);/* 寫 -1 時 in 是從轉場開頭算的 */}else if(st<0)st=0;if(en<0)en=T1?cutOf(T1):st+(outF-inF);if(en<=st)return;
        let sp=1,rev=false;const tr0=byE('timeremap');if(tr0){const v=pv(P1(tr0,'speed')||tr0);if(v<0)rev=true;if(Math.abs(v)>0)sp=Math.abs(v)/100;if(P1(tr0,'reverse')&&/true/i.test(tx(P1(tr0,'reverse'),'value')))rev=true;if(P1(tr0,'variablespeed')&&pv(P1(tr0,'variablespeed'))>0)notes.add('變速曲線（時間重新對應的關鍵影格）只帶進平均速度');}
        if(!isFinite(sp)||sp<=0)sp=1;const o={kind,ti,f,start:st/fps,dur:(en-st)/fps,in:inF/r+sh/fps*sp,speed:Math.round(Math.max(.1,Math.min(16,sp))*1000)/1000,rev,en:!/false/i.test(tx(ci,'enabled')),name:tx(ci,'name'),kin:0,id:ci.getAttribute('id')||'',vis:true};o.klen=o.dur*sp;
        if(!o.en)notes.add('Premiere 裡停用的片段一起帶進來了（已靜音／隱藏）');
        if(kind==='a'){for(const e of eff){if(/^audiolevels$/i.test(tx(e,'effectid'))){const p=par(P1(e,'level'),inF,r);if(p&&typeof p.v==='number'&&isFinite(p.v)){/* 有音量變化時以最大聲為準，從 0 淡入的才不會整段變沒聲音 */const top=p.K?Math.max(...p.K.map(k=>k.v)):p.v;o.vol=top;if(p.K&&top>0)o.vk=p.K.map(k=>({m:k.t+inF/r,g:k.v/top}));}}}}
        else{const m=byE('basic');if(m)o.mo={ctr:par(P1(m,'center'),inF,r,xy),s:par(P1(m,'scale'),inF,r),r:par(P1(m,'rotation'),inF,r),off:par(P1(m,'centerOffset'),inF,r,xy),nestApp:!!ns&&/PremierePro/.test((P1(m,'center')||m).getAttribute('authoringApp')||'')};const op=byE('opacity');if(op)o.o=par(P1(op,'opacity'),inF,r);
          const cm0=tx(ci,'compositemode').toLowerCase();if(CMODE[cm0])o.bl=CMODE[cm0];const cr=byE('crop');if(cr)o.crop={l:pv(P1(cr,'left'))||0,r:pv(P1(cr,'right'))||0,t:pv(P1(cr,'top'))||0,b:pv(P1(cr,'bottom'))||0};
          const G=eff.filter(e=>tx(e,'effectid')==='GraphicAndType');if(G.length&&window.rabyPrproj){o.ttl=[];for(const e of G){const p=P1(e,'1');let t=null;try{t=rabyPrproj.textOf(Uint8Array.from(atob(tx(p,'value').replace(/\s+/g,'')),c=>c.charCodeAt(0)));}catch(x){}const q=i=>{const v=tx(P1(e,String(i)),'value').split(',')[1];return v==null?null:{v:v.includes(':')?v.split(':').map(parseFloat):parseFloat(v)};};if(t&&t.t)o.ttl.push({...t,p:q(3),s:q(4),r:q(7),o:q(8),a:q(9)});}}
          const cm=byE('Color');if(gen(ci)&&cm){const v=k1(P1(cm,'fillcolor'),'value');if(v){const h=n=>Math.max(0,Math.min(255,num(v,n,0)|0)).toString(16).padStart(2,'0');o.solid='#'+h('red')+h('green')+h('blue');}}
          for(const e of eff){const id=tx(e,'effectid');if(id&&!/^(basic|opacity|crop|timeremap|GraphicAndType|Color)$/.test(id))notes.add('特效「'+(tx(e,'name')||id)+'」沒有帶進來');}}
        if(ns){if(stack.includes(ns))return;if(kind==='a'){o.nestA=ns.getAttribute('id')||tx(ns,'name');}else{stack.push(ns);o.nest=readSeq(ns);stack.pop();}delete o.f;}
        else if(kind==='v'&&f&&!f.path&&/^(transparent video|透明視訊|透明视频)$/i.test(f.name))return;else if(kind==='v'&&f&&!f.path&&/^(black video|黑色視訊|黑场视频)$/i.test(f.name)){o.solid='#000000';delete o.f;}
        else if(o.ttl&&o.ttl.length||o.solid){delete o.f;}
        else if(!f){notes.add(kind==='v'?'沒有素材檔的項目（調整圖層、讀不出字的標題）沒有帶進來':'有一段聲音沒有素材來源');return;}else if(!f.kind){notes.add('有不認得的素材');return;}
        const X=t=>({s:num(t,'start',0)/fps,e:num(t,'end',0)/fps,m:tx(k1(t,'effect'),'effectid'),n:tx(k1(t,'effect'),'name')});
        const prev=mine[mine.length-1];if(T0){if(prev&&Math.abs(prev.start+prev.dur-o.start)<1.5/fps)o.tr=X(T0);else o.trIn=X(T0);}if(T1){const nx=els.slice(idx+2).find(x=>x.tagName==='clipitem'||gen(x)),ns0=nx?num(nx,'start',-1):null;if(nx==null||ns0>=0&&ns0>en+1)o.trOut=X(T1);}
        mine.push(o);items.push(o);});};
    const vt=kids(k1(k1(seq,'media'),'video'),'track'),at=kids(k1(k1(seq,'media'),'audio'),'track');vt.forEach((t,i)=>trackItems(t,'v',i));at.forEach((t,i)=>trackItems(t,'a',i));
    const TI=t=>({name:'',mute:/^false$/i.test(tx(t,'enabled')),lock:/^true$/i.test(tx(t,'locked'))});
    const marks=[...seq.querySelectorAll(':scope > marker')].map(m=>({t:num(m,'in',0)/fps,name:tx(m,'name')||tx(m,'comment')||'標記'}));
    return{uid:seq.getAttribute('id')||tx(seq,'name'),name:tx(seq,'name')||'Premiere 序列',fps,ntsc:Math.abs(fps-Math.round(fps))>.001,W,H,items,vCount:vt.length,aCount:at.length,marks,tracks:{v:vt.map(TI),a:at.map(TI)}};};
    stack.push(seq0);const R0=readSeq(seq0);R0.notes=[...notes];return R0;}
  /* v565：位置縮放（含關鍵影格）換成我們的 x／y／scale／rot。Premiere 的縮放 100% ＝素材原本的像素；我們的 1 ＝剛好放進畫面，所以要除以「放進畫面」的倍率。
     位置是錨點在畫面上的比例，錨點不在中間時要加上旋轉、縮放後的距離。
     xmeml 的 center：以素材的寬高為 1、離中間多遠，再減掉錨點的偏移（centerOffset）；Premiere 匯出的巢狀是從左上角算，所以沒移動時寫 -0.5（網路上好幾個人用真的 Premiere 對過）。 */
  function place(c,it,S,sw,sh,k0){const m=it.mo;sw=sw||S.W;sh=sh||S.H;if(it.sf){const f=Math.min(S.W/sw,S.H/sh);sw*=f;sh*=f;}const base=Math.min(S.W/sw,S.H/sh)*(k0||1);c.fit='contain';const ev=(q,t,d)=>{if(!q||q.v==null)return d;if(!q.K)return q.v;const K=q.K;if(t<=K[0].t)return K[0].v;const L=K[K.length-1];if(t>=L.t)return L.v;let i=0;while(i<K.length-2&&K[i+1].t<=t)i++;const a=K[i],b=K[i+1];let u=(t-a.t)/Math.max(1e-6,b.t-a.t);u=rabyEase.at(a.e,u);return Array.isArray(a.v)?[a.v[0]+(b.v[0]-a.v[0])*u,a.v[1]+(b.v[1]-a.v[1])*u]:a.v+(b.v-a.v)*u;};
    const calc=t=>{const o={x:0,y:0,scale:1/base,rot:0,op:1};if(it.o&&it.o.v!=null)o.op=Math.max(0,Math.min(1,ev(it.o,t,100)/100));if(m){let s=ev(m.s,t,100)/100,r=ev(m.r,t,0);if(!isFinite(s))s=1;o.scale=s/base;o.rot=((r+180)%360+360)%360-180;let px,py,ax=0,ay=0;if(m.ctr){const q=ev(m.ctr,t,[0,0])||[0,0],f=ev(m.off,t,null)||[0,0],z=m.nestApp&&(q[0]||q[1])?.5:0;px=(q[0]+z+f[0])*sw;py=(q[1]+z+f[1])*sh;ax=-f[0]*sw;ay=-f[1]*sh;}else{const p=ev(m.p,t,[.5,.5]),a=ev(m.a,t,[.5,.5]);px=(p[0]-.5)*S.W;py=(p[1]-.5)*S.H;ax=(.5-a[0])*sw;ay=(.5-a[1])*sh;}
          const g=r*Math.PI/180;o.x=(px+(ax*Math.cos(g)-ay*Math.sin(g))*s)/S.W*100;o.y=(py+(ax*Math.sin(g)+ay*Math.cos(g))*s)/S.H*100;}return o;};
    const rd=o=>{for(const k in o)o[k]=Math.round(o[k]*1e4)/1e4;return o;},toL=t=>(t-(it.kin||0))*it.dur/(it.klen||it.dur);
    const src=t=>(it.kin||0)+t*(it.klen||it.dur)/it.dur,ks=[it.o,m&&m.p,m&&m.ctr,m&&m.s,m&&m.r,m&&m.a].filter(q=>q&&q.K);
    Object.assign(c,rd(calc(ks.length?src(0):0)));if(!ks.length)return;const T=new Map();for(const q of ks)for(const k of q.K){const l=Math.round(toL(k.t)*1000)/1000;const e=T.get(l);if(!e||e==='linear')T.set(l,k.e||'linear');}
    /* 不在片段範圍裡的那幾格也留著（拉長片段時還在），但離太遠的不要 */const L=[...T].filter(([t])=>t>-30&&t<it.dur+30).sort((a,b)=>a[0]-b[0]);if(L.length>1){c.kf=L.map(([t,e])=>({t,...rd(calc(src(t))),e}));c.kfE='linear';}else if(L.length)Object.assign(c,rd(calc(src(it.dur/2))));}
  const TRMAP=[[/dip to black|dip.*black/i,'dipBlack'],[/dip to white|dip.*white/i,'flash'],[/film dissolve|cross dissolve|additive|dissolve|morph/i,'dissolve'],[/push/i,'push'],[/slide/i,'slideL'],[/iris round|iris/i,'circle'],[/clock/i,'clock'],[/wipe/i,'wipe'],[/zoom/i,'zoom'],[/split|barn/i,'vSplit']];
  const trKind=(X,notes)=>{const n=X.m+' '+X.n;for(const[re,k]of TRMAP)if(re.test(n)&&TRX[k]){if(!/dissolve|dip/i.test(n))notes.add('有些轉場換成這邊最像的那一種');return k;}notes.add('不認得的轉場（'+(X.n||X.m||'沒有名字')+'）先用溶解');return'dissolve';};
  function build(r){const notes=new Set(r.notes),flat=[];let maxV=0,maxA=-1;const scan=(q,d)=>{for(const i of q.items){if(i.kind==='v')maxV=Math.max(maxV,i.ti);else maxA=Math.max(maxA,i.ti);if(i.nest)scan(i.nest,d+1);}};scan(r,0);
    if(!r.items.length&&!(r.caps&&r.caps.length))throw new Error('序列裡沒有可以帶進來的片段');
    const mediaBy=new Map(),media=[],mOf=f=>{const key=(f.path||'').toLowerCase()||f.name;if(mediaBy.has(key))return mediaBy.get(key);const ex=P.media.find(m=>m.name===f.name&&!m.missing&&(!m.path||!f.path||m.path===f.path)&&!media.includes(m)&&![...mediaBy.values()].includes(m)&&(!f.dur||m.kind==='image'||Math.abs(m.dur-f.dur)<1));const m=ex||{id:uid++,name:f.name,kind:f.kind,dur:f.kind==='image'?f.dur||5:f.dur||60,w:f.w||1920,h:f.h||1080,missing:true,url:null,thumb:''};if(!ex&&f.path)m.path=f.path;if(!ex&&!f.w)m._nw=1;mediaBy.set(key,m);if(!ex)media.push(m);return m;};
    const nv=Math.max(1,Math.min(MAX_V,1+maxV)),na=Math.max(1,Math.min(MAX_A,1+maxA));if(maxV>=MAX_V||maxA>=MAX_A)notes.add('軌道太多，超過 '+MAX_V+' 條影片、'+MAX_A+' 條聲音的沒有帶進來');
    const TV=(r.tracks&&r.tracks.v)||[],TA=(r.tracks&&r.tracks.a)||[];
    const tracks=[{id:'T1',kind:'t',name:'字幕'}];for(let i=nv;i>=1;i--){const q=TV[i-1]||{};tracks.push({id:'V'+i,kind:'v',name:q.name&&!/^(video|影片|視訊)\s*\d+$/i.test(q.name)?q.name:'影片 '+i,...(q.mute?{hide:true}:{}),...(q.lock?{lock:true}:{})});}for(let i=1;i<=na;i++){const q=TA[i-1]||{};tracks.push({id:'A'+i,kind:'a',name:q.name&&!/^(audio|音訊|音频)\s*\d+$/i.test(q.name)?q.name:'音訊 '+i,...(q.mute?{mute:true}:{}),...(q.lock?{lock:true}:{})});}
    const clips=[];
    /* off＝這個序列的 0 秒在時間軸哪裡，sp＝巢狀的速度，win＝只留這段時間（時間軸秒數）碰得到的，nid＝屬於哪個巢狀 */
    const walk=(q,off,sp,win,nid,depth,mute)=>{const S={W:q.W||r.W||1920,H:q.H||r.H||1080},vByFile=[],V=q.items.filter(i=>i.kind==='v'&&i.ti<MAX_V),A=q.items.filter(i=>i.kind==='a'&&i.ti<MAX_A),vm=new Map();
      const hid=k=>depth&&((q.tracks&&q.tracks[k[0]]||[])[k[1]]||{}).mute;
      for(const it of V){const st=off+it.start/sp,du=it.dur/sp;if(win&&(st>=win[1]-.01||st+du<=win[0]+.01))continue;if(hid(['v',it.ti]))continue;const tr='V'+(it.ti+1);
        if(it.nest){const aud=q.items.some(a=>a.kind==='a'&&a.nestA===it.nest.uid&&a.en&&Math.abs(a.start-it.start)<.05),nsp=sp*it.speed,no=st-it.in/nsp;
          if(!depth){const n={...mkClip({id:null,kind:'nest'},tr,st),kind:'nest',name:(it.name||it.nest.name||'巢狀').slice(0,30),mid:null,dur:du,inT:'none',outT:'none',trimL:0,trimR:0};const n0=clips.length;walk(it.nest,no,nsp,[st,st+du],n.id,1,!aud||mute);const ms=clips.slice(n0);if(!ms.length)continue;
            const a=Math.min(...ms.map(m=>m.start)),b=Math.max(...ms.map(m=>m.start+m.dur));n.trimL=Math.max(0,st-a);n.trimR=Math.max(0,b-st-du);n.start=a+n.trimL;n.dur=Math.max(.05,b-n.trimR-n.start);n._s=n.start;n._d=n.dur;
            const w=it.nest.W||S.W,h=it.nest.H||S.H,s0=clips.length;/* 巢狀畫在跟外面一樣大的畫布上，大小不同就換算 */place(n,it,S,w,h);n.scale=(n.scale||1);if(!it.mo&&it.o==null){n.x=n.y=0;}n.fit='cover';if(Math.abs(w/h-S.W/S.H)>.02)notes.add('巢狀「'+n.name+'」的畫面比例跟外面不同，位置請自己對一下');if(!it.en)n.op=0;clips.push(n);vm.set(it,n);if(it.mo&&it.crop)crop(n,it);}
          else{notes.add('巢狀裡面還有巢狀，裡面那層直接攤開（那一層自己的縮放、透明度沒有帶進來）');walk(it.nest,no,nsp,[Math.max(st,win?win[0]:st),Math.min(st+du,win?win[1]:st+du)],nid,depth+1,!aud||mute);}
          continue;}
        let c;if(it.ttl||it.solid){c={...mkClip({id:null,kind:'image'},tr,st),dur:du,in:0,fit:'cover',inT:'none',outT:'none',_ttl:1};if(it.solid)c.ttl={W:S.W,H:S.H,bg:it.solid,it:[]};else c.ttl=window.prTitle?prTitle.from(it,S):null;c._need=1;if(it.mo||it.o)place(c,it,S,S.W,S.H);c.fit='cover';}
        else{const m=mOf(it.f);c={...mkClip(m,tr,st),dur:du,in:it.in,speed:Math.round(it.speed*sp*1e4)/1e4,inT:'none',outT:'none'};if(m.kind==='image'){c.in=0;c.speed=1;}if(it.vis){place(c,it,S,m.missing?it.f.w||0:m.w,m.missing?it.f.h||0:m.h);if(m.missing&&!it.f.w)c._mo={it:{mo:it.mo,o:it.o,sf:it.sf,dur:it.dur,kin:it.kin,klen:it.klen},S};}}
        if(it.crop)crop(c,it);if(it.bl)c.blend=it.bl;if(it.flipH)c.flipH=true;if(it.sa!=null)c.f={...c.f,sa:it.sa};if(it.rev&&c.mid!=null)c.rev=true;if(!it.en){c.op=0;delete c.kf;c.mute=true;}if(nid)c.nest=nid;
        clips.push(c);vm.set(it,c);if(it.f)vByFile.push([c,it]);}
      /* 轉場：v582 起可以跨在接點上，照原本的位置放（以前要搬接點） */
      for(const it of V){const c=vm.get(it);if(!c)continue;if(it.tr){const k=trKind(it.tr,notes),s=off+it.tr.s/sp,d=(it.tr.e-it.tr.s)/sp,p=V.find(a=>a!==it&&a.ti===it.ti&&Math.abs(a.start+a.dur-it.start)<.06),pc=p&&vm.get(p);if(!pc)continue;const cut=c.start,pre=c.kind==='nest'||pc.kind==='nest'?0:Math.max(0,Math.min(d,cut-s)),dd=pre?d:Math.max(.05,s+d-cut);c.tr={type:k,d:Math.max(.05,Math.round(dd*1000)/1000),o:Math.round(pre/dd*1000)/1000};}
        for(const[X,a,b]of[[it.trIn,'fadeIn','inT'],[it.trOut,'fadeOut','outT']])if(X){const k=trKind(X,notes);c[a]=Math.min(c.dur*.9,(X.e-X.s)/sp);c[b]=k==='dissolve'||k==='dipBlack'?'fade':k;}}
      const used=new Set(),aOf=new Set(),cl2=v=>Math.max(0,Math.min(VMAX,v));
      for(const it of A){if(!it.f||hid(['a',it.ti]))continue;const st=off+it.start/sp,du=it.dur/sp;if(win&&(st>=win[1]-.01||st+du<=win[0]+.01))continue;const key=(it.f.path||it.f.name)+'|'+it.start.toFixed(3)+'|'+it.in.toFixed(3);
        const w=vByFile.find(([c,v])=>(v.f.path||v.f.name)===(it.f.path||it.f.name)&&Math.abs(v.start-it.start)<.02&&Math.abs(v.dur-it.dur)<.05&&Math.abs(v.in-it.in)<.05);
        const vk=(c,m0)=>{if(it.vk&&it.vk.length)c.vk=it.vk.map(k=>({m:+k.m.toFixed(3),db:Math.max(-60,Math.min(12,+(20*Math.log10(Math.max(1e-3,k.g))).toFixed(1)))}));};
        if(it.vol>2.01)notes.add('有片段音量超過 +6 dB，已降到 +6 dB');
        if(w){aOf.add(w[0]);if(used.has(key))continue;used.add(key);if(it.vol!=null)w[0].vol=cl2(it.vol);vk(w[0]);if(!it.en)w[0].mute=true;continue;}
        if(used.has(key))continue;used.add(key);const m=mOf(it.f);const c={...mkClip(m,'A'+(it.ti+1),st),dur:du,in:it.in,speed:Math.round(it.speed*sp*1e4)/1e4,inT:'none',outT:'none'};if(it.vol!=null)c.vol=cl2(it.vol);vk(c);if(it.rev)c.rev=true;if(!it.en||mute)c.mute=true;if(nid)c.nest=nid;
        if(it.trIn)c.fadeIn=Math.min(c.dur*.9,it.trIn.e-it.trIn.s);if(it.trOut)c.fadeOut=Math.min(c.dur*.9,it.trOut.e-it.trOut.s);clips.push(c);}
      for(const[c,v]of vByFile)if((!aOf.has(c)||mute)&&v.f.kind==='video')c.mute=true;};
    const crop=(c,it)=>{const v=x=>Math.max(0,Math.min(100,x||0));c.cropL=v(it.crop.l);c.cropR=v(it.crop.r);c.cropT=v(it.crop.t);c.cropB=v(it.crop.b);};
    walk(r,0,1,null,0,0,false);
    /* 字幕軌：第一條有字的放進我們的字幕軌（同時間只能有一句），其他條提醒 */
    if(r.capT&&r.caps)r.caps.forEach((L,k)=>{const id='T'+(k+1);if(k)tracks.unshift({id,kind:'t',name:'文字 '+k});let e=0;for(const q of L){const s0=Math.max(e,q.start),d=q.start+q.dur-s0;if(d<.05)continue;const t=addText(q.t,s0,d);P.clips.pop();t.size=Math.round(Math.min(r.W||1920,r.H||1080)/18);t.y=88;t.track=id;if(q.st)Object.assign(t,q.st);clips.push(t);e=s0+d;}});else if(r.caps&&r.caps.length){const L=r.caps.slice().sort((a,b)=>b.length-a.length)[0].sort((a,b)=>a.start-b.start);let e=0;for(const q of L){const s0=Math.max(e,q.start),d=q.start+q.dur-s0;if(d<.05)continue;const t=addText(q.t,s0,d);P.clips.pop();t.size=Math.round(Math.min(r.W||1920,r.H||1080)/18);t.y=88;clips.push(t);e=s0+d;}if(r.caps.length>1)notes.add('有 '+r.caps.length+' 條字幕軌，只帶進句數最多的那一條');}
    return{media,clips,tracks,notes:[...notes]};}
  async function importXml(xml,o){return importR(parse(xml),o);}
  async function importR(r,o){o=o||{};const b=build(r);pause&&pause();r.notes=b.notes;if(b.clips.some(c=>c._need)){const m=await prTitle.media();for(const c of b.clips)if(c._need){c.mid=m.id;delete c._need;delete c._ttl;}}
    /* 影片 1 中間有空隙時，「自動靠攏」會把後面的片段往前拉、跟聲音對不上：先關掉 */{let e=0,g=false;for(const c of b.clips.filter(c=>c.track==='V1'&&!c.nest).sort((x,y)=>x.start-y.start)){if(c.start-e>.02)g=true;e=c.start+c.dur;}if(g&&magnetOn){setMagnet(false);r.notes.unshift('影片 1 中間有空隙，已幫你關掉「自動靠攏」');}}
    if(o.replace!==false){P.clips=b.clips;TRACKS=b.tracks;P.markers=r.marks||[];P.io=null;P.openNest=null;}else{throw new Error('目前只支援取代整條時間軸');}
    P.media=P.media.concat(b.media);if(r.W&&r.H){P.sizeTouched=true;setSize(Math.round(r.W),Math.round(r.H),true);}P.fps=Math.min(60,Math.max(12,Math.round(r.fps)))||P.fps;P.ntsc=!!r.ntsc;P.fpsT=true;P.seqName=r.name;P.sel=null;P.t=0;
    commit();buildBin();buildTL();const miss=[...new Set(b.media.filter(m=>m.missing).map(m=>m.name))];
    return{name:r.name,clips:b.clips.length,video:b.clips.filter(c=>c.track[0]==='V').length,audio:b.clips.filter(c=>c.track[0]==='A').length,size:r.W&&r.H?r.W+'x'+r.H:null,fps:r.fps,markers:(r.marks||[]).length,missing:miss,titles:b.clips.filter(c=>c.ttl).length,captions:b.clips.filter(c=>c.kind==='text').length,nests:b.clips.filter(c=>c.kind==='nest').length,notes:r.notes};}
  /* 存成 XML（v566 重寫）：片段、位置縮放旋轉透明（含關鍵影格）、裁切、混合模式、轉場、巢狀、音量變化、標記。
     位置縮放不一項一項換算：prJianying.measure() 記下每一格實際畫在哪裡，所以進出場、慢慢放大、「動態」也變成關鍵影格。
     標題、圖卡、形狀、動畫在 pack() 先畫成透明的圖或影片，用 o.gfx（片段 id→{name,w,h,dur,photo}）告訴這裡。 */
  const CMODE={add:'add',difference:'diff',multiply:'multiply',screen:'screen',overlay:'overlay',hardlight:'hard',softlight:'soft',darken:'darken',lighten:'lighten',colordodge:'dodge',colorburn:'burn'},CMR=Object.fromEntries(Object.entries(CMODE).map(([a,b])=>[b,a]));
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
  function exportXml(o){o=o||{};const fps=Math.round(P.fps||30),nt=!!P.ntsc,rf=fps*(nt?1000/1001:1),F=t=>Math.round(t*rf),rate=`<rate><timebase>${fps}</timebase><ntsc>${nt?'TRUE':'FALSE'}</ntsc></rate>`,J=window.prJianying,gfx=o.gfx||new Map(),sfx=o.sfx||new Map(),hide=o.hide||new Set(),notes=new Set(),seen=new Set(),seqSeen=new Set();let n=0,sq=0;const N=v=>+(+v).toFixed(6);
    const url=(m,g)=>{const p=!g&&o.inc&&o.inc.get(m.id)||(!g&&m.path&&/^([a-z]:[\\/]|\/)/i.test(m.path)?m.path.replace(/\\/g,'/').replace(/^\//,''):g?g.name:m.orig||m.name);return'file://localhost/'+p.split('/').map(encodeURIComponent).join('/');};
    const fileEl=(m,g)=>{const id='file-'+(g?'g'+g.id:m.id);if(seen.has(id))return`<file id="${id}"/>`;seen.add(id);const k=g?(g.audio?'audio':g.photo?'image':'video'):m.kind,w=g?g.w:m.w||P.w,h=g?g.h:m.h||P.h,d=k==='image'?3600:g?g.dur:m.dur;
      const md=k==='audio'?'<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>2</channelcount></audio>':`<video><samplecharacteristics>${rate}<width>${w}</width><height>${h}</height></samplecharacteristics></video>${k==='video'&&!g?'<audio><channelcount>2</channelcount></audio>':''}`;
      return`<file id="${id}"><name>${esc(g?g.name.split('/').pop():o.inc&&o.inc.get(m.id)?m.name:m.orig||m.name)}</name><pathurl>${esc(url(m,g))}</pathurl>${rate}<duration>${F(d)}</duration><media>${md}</media></file>`;};
    const fil=(name,id,cat,ps,type)=>`<filter><effect><name>${name}</name><effectid>${id}</effectid><effectcategory>${cat}</effectcategory><effecttype>${type||cat}</effecttype><mediatype>${cat==='audiolevels'?'audio':'video'}</mediatype>${ps}</effect></filter>`;
    const val=v=>Array.isArray(v)?`<value><horiz>${N(v[0])}</horiz><vert>${N(v[1])}</vert></value>`:`<value>${N(v)}</value>`,lim={scale:[0,1000],rotation:[-8640,8640],opacity:[0,100],level:[0,3.98107]};
    const par=(id,name,v,K)=>`<parameter><parameterid>${id}</parameterid><name>${name}</name>${lim[id]?`<valuemin>${lim[id][0]}</valuemin><valuemax>${lim[id][1]}</valuemax>`:''}${val(v)}${(K||[]).map(k=>`<keyframe><when>${k[0]}</when>${val(k[1])}</keyframe>`).join('')}</parameter>`;
    /* 秒 → 素材的格數（同一格只留最後一個） */const keys=(K,inF,sp)=>{const m=new Map();for(const[t,v]of K)m.set(inF+Math.round(t*sp*rf),v);return[...m];};
    const at=(K,t)=>{if(t<=K[0][0])return K[0][1];for(let i=1;i<K.length;i++)if(t<=K[i][0]){const a=K[i-1],b=K[i];return a[1]+(b[1]-a[1])*(t-a[0])/Math.max(1e-6,b[0]-a[0]);}return K[K.length-1][1];};
    /* O＝這個序列的 0 秒在我們時間軸的哪裡 */
    const S=(inner,O,nid)=>{const same=c=>(c.nest||null)===nid,off=c=>!!c.off;
      const vItem=(c,pv,nx)=>{n++;const id=n,g=gfx.get(c.id),nest=c.kind==='nest'&&!g,m=nest?null:mediaOf(c),still=!nest&&(g?g.photo:m.kind==='image'),sw=nest?P.w:g?g.w:m.w||P.w,sh=nest?P.h:g?g.h:m.h||P.h;let sp=still||g||nest?1:c.speed||1,inF=nest?F(c.trimL||0):g&&!still?F(g.pre||0):still||g?0:F(c.in||0);
        if(c.vr&&!still&&!g&&!nest){sp=(srcAt(c,c.start+c.dur)-srcAt(c,c.start))/c.dur;notes.add('變速曲線變成平均速度');}const st=F(c.start-O),en=F(c.start-O+c.dur),tO=nx?F(trPost(nx)):0,tI=pv?Math.min(inF,Math.round(F(trPre(c))*sp)):0,fx=[];
        if(!g&&(Math.abs(sp-1)>.001||c.rev))fx.push(fil('Time Remap','timeremap','motion',par('speed','speed',(c.rev?-1:1)*Math.round(sp*10000)/100)));
        if(J&&!(g&&g.mode==='frame')){const cc={...c,cropL:0,cropT:0,cropR:0,cropB:0,...(g&&!g.mode?{fit:'cover'}:{})},q=J.measure(cc,sw,sh,c.start,c.start+c.dur),base=Math.min(P.w/sw,P.h/sh),X=v=>v*P.w/2/sw,Y=v=>-v*P.h/2/sh,k=q.kf;
          const kx=k.x||[[0,q.x]],ky=k.y||[[0,q.y]],pos=k.x||k.y?[...new Set([...kx,...ky].map(e=>e[0]))].sort((a,b)=>a-b).map(t=>[t,[X(at(kx,t)),Y(at(ky,t))]]):null;
          if(!q.kf.sx&&Math.abs(q.sx-q.sy)>.004||q.kf.sy)notes.add('寬高分開拉伸的片段只照寬度縮放');
          const sc=k.sx&&k.sx.map(e=>[e[0],e[1]*base*100]),ro=k.rot,al=k.al&&k.al.map(e=>[e[0],e[1]*100]),s0=q.sx*base*100;
          if(Math.abs(s0-100)>.05||q.rot||q.x||q.y||pos||sc||ro)fx.push(fil('Basic Motion','basic','motion',par('scale','Scale',s0,sc&&keys(sc,inF,sp))+par('rotation','Rotation',q.rot,ro&&keys(ro,inF,sp))+par('center','Center',[X(q.x),Y(q.y)],pos&&keys(pos,inF,sp))+par('centerOffset','Anchor Point',[0,0])));
          if(al||q.al<.995)fx.push(fil('Opacity','opacity','motion',par('opacity','opacity',q.al*100,al&&keys(al,inF,sp))));}
        const cp=!g||!g.mode||g.crop,mir=g&&g.crop&&c.flipH;if(cp&&(c.cropL||c.cropR||c.cropT||c.cropB))fx.push(fil('Crop','crop','motion',par('left','left',(mir?c.cropR:c.cropL)||0)+par('right','right',(mir?c.cropL:c.cropR)||0)+par('top','top',c.cropT||0)+par('bottom','bottom',c.cropB||0)));
        if(!g&&!nest&&J&&J.looks(c))notes.add('調色、特效、穩定畫面要在 Premiere 重做（放的是原片）');if(c.flipH&&!(g&&g.mode))notes.add('左右鏡像要在 Premiere 重做');if(!(g&&g.mode)&&(c.mask&&c.mask!=='none'||c.msk&&c.msk.length||c.tmk||c.pin))notes.add('遮罩、「貼到四個角」要在 Premiere 重做');if(c.fit==='blur'&&!(g&&g.mode))notes.add('模糊背景沒有帶過去');
        let bl=c.blend;if(c.key&&c.key.bg)bl=c.key.bg==='white'?'multiply':'screen';else if(c.key&&c.key.on!==false&&!(g&&g.mode))notes.add('綠幕去背要在 Premiere 重做');
        const outF=inF+Math.round((en-st)*sp)+(nx?Math.round(tO*sp):0),head=`<name>${esc(nest?c.name||'巢狀':g?g.name.split('/').pop():m.name)}</name><enabled>${off(c)?'FALSE':'TRUE'}</enabled><duration>${nest?F(c.dur+(c.trimL||0)+(c.trimR||0)):F(still?3600:g?g.dur:m.dur)}</duration>${rate}<start>${pv?-1:st}</start><end>${nx?-1:en}</end><in>${inF-tI}</in><out>${outF}</out>`;
        return`<clipitem id="clipitem-${id}">${head}${CMR[bl]?`<compositemode>${CMR[bl]}</compositemode>`:''}${nest?inner(c):fileEl(m,g)}${fx.join('')}</clipitem>`;};
      const aItem=c=>{n++;const g=sfx.get(c.id),nest=c.kind==='nest',m=nest?null:mediaOf(c),sp=nest||g?1:c.speed||1,inF=nest?F(c.trimL||0):g?0:F(c.in||0),fx=[];if(!nest){if(!g&&(Math.abs(sp-1)>.001||c.rev))fx.push(fil('Time Remap','timeremap','motion',par('speed','speed',(c.rev?-1:1)*Math.round(sp*10000)/100)));
          const v0=c.vol*trackVol(c),cnt=Math.min(6000,Math.max(1,Math.round(c.dur*20))),T=[],V=[];for(let i=0;i<=cnt;i++){const u=c.dur*i/cnt;T.push(u);V.push(Math.min(3.98,v0*duckK(c,c.start+u)*(typeof fadeK==='function'?fadeK(c,c.start+u):1)));}const K=J&&!J.flat(V,.01)?J.rdp(T,V,.015):null;if(K||Math.abs(V[0]-1)>.004)fx.push(fil('Audio Levels','audiolevels','audiolevels',par('level','Level',K?Math.max(...V):V[0],K&&keys(K,inF,sp))));if(J&&J.sound(c)&&!g)notes.add('降噪、等化器、左右聲道要在 Premiere 重做');}
        const st=F(c.start-O),en=F(c.start-O+c.dur);return`<clipitem id="clipitem-${n}"><name>${esc(nest?c.name||'巢狀':m.name)}</name><enabled>${off(c)?'FALSE':'TRUE'}</enabled><duration>${nest?F(c.dur+(c.trimL||0)+(c.trimR||0)):F(g?g.dur:m.dur)}</duration>${rate}<start>${st}</start><end>${en}</end><in>${inF}</in><out>${inF+Math.round((en-st)*sp)}</out>${nest?inner(c):g?fileEl(m,{...g,id:'a'+g.id,audio:true}):fileEl(m)}${fx.join('')}</clipitem>`;};
      const ok=c=>{if(!same(c)||c.kind==='text'&&!gfx.has(c.id)||hide.has(c.id))return false;const t=trackOf(c.track);if(!t)return false;if(c.kind==='text')return true;if(c.kind==='nest')return true;const m=mediaOf(c);if(!m)return false;if(t.kind==='v'&&!gfx.has(c.id)&&/^(調整圖層|圖卡|片尾名單|形狀|動畫|標題)\.png$/.test(m.name)){notes.add(isAdjClip(c)?'調整圖層沒有帶過去':'標題、圖卡、形狀、動畫要用「存給 Premiere」打包才會帶過去');return false;}return true;};
      const L=P.clips.filter(ok),TX=t=>`<enabled>${t.hide||t.mute?'FALSE':'TRUE'}</enabled><locked>${t.lock?'TRUE':'FALSE'}</locked>`;
      const vT=[...TRACKS.filter(t=>t.kind==='v').slice().reverse(),...TRACKS.filter(t=>t.kind==='t'&&L.some(c=>c.track===t.id)).reverse()].map(t=>{const q=L.filter(c=>c.track===t.id).sort((a,b)=>a.start-b.start);if(nid&&!q.length)return'';const tr=(a,b)=>!!(b&&a&&b.tr&&b.tr.d>0&&Math.abs(a.start+a.dur-b.start)<.02);
        return`<track>${q.map((c,i)=>{const pv=tr(q[i-1],c),nx=tr(c,q[i+1])?q[i+1]:null;let x='';if(pv){if(c.tr.type!=='dissolve')notes.add('轉場都變成交叉溶解（「'+((TRX[c.tr.type]||{}).n||c.tr.type)+'」這類要重選）');const a=F(c.start-O),p0=trPre(c),p1=trPost(c),a0=a-F(p0);x=`<transitionitem><start>${a0}</start><end>${Math.max(a0+1,a+F(p1))}</end><alignment>${p0<.001?'start':p1<.001?'end':'center'}</alignment>${rate}<effect><name>Cross Dissolve</name><effectid>Cross Dissolve</effectid><effectcategory>Dissolve</effectcategory><effecttype>transition</effecttype><mediatype>video</mediatype><wipecode>0</wipecode><wipeaccuracy>100</wipeaccuracy><startratio>0</startratio><endratio>1</endratio><reverse>FALSE</reverse></effect></transitionitem>`;}return x+vItem(c,pv,nx);}).join('')}<enabled>${t.hide?'FALSE':'TRUE'}</enabled><locked>${t.lock?'TRUE':'FALSE'}</locked></track>`;}).join('');
      const aT=TRACKS.filter(t=>t.kind==='a').map(t=>{const q=L.filter(c=>c.track===t.id).sort((a,b)=>a.start-b.start);return nid&&!q.length?'':`<track>${q.map(aItem).join('')}${TX(t)}</track>`;});
      /* 影片自己的聲音：同時間只能有一段，重疊的往下一條放 */
      const lanes=[],hasA=c=>P.clips.some(k=>k.nest===c.id&&k.kind!=='text'&&(trackKind(k.track)==='a'||(mediaOf(k)||{}).kind==='video'&&!k.mute&&k.vol!==0));for(const c of L.filter(c=>trackKind(c.track)==='v'&&!c.mute&&(c.kind==='nest'?hasA(c):mediaOf(c).kind==='video'&&(c.vol==null||c.vol>0))).sort((a,b)=>a.start-b.start)){let l=lanes.find(q=>q[q.length-1].start+q[q.length-1].dur<=c.start+1e-4);if(!l)lanes.push(l=[]);l.push(c);}
      for(const l of lanes)aT.push(`<track>${l.map(aItem).join('')}<enabled>TRUE</enabled><locked>FALSE</locked></track>`);
      return`<media><video><format><samplecharacteristics>${rate}<width>${P.w}</width><height>${P.h}</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>${vT}</video><audio>${aT.join('')}</audio></media>`;};
    const inner=c=>{const id='sequence-n'+c.id;if(seqSeen.has(id))return`<sequence id="${id}"/>`;seqSeen.add(id);return`<sequence id="${id}"><name>${esc(c.name||'巢狀')}</name><duration>${F(c.dur+(c.trimL||0)+(c.trimR||0))}</duration>${rate}${S(inner,c.start-(c.trimL||0),c.id)}</sequence>`;};
    const body=S(inner,0,null),tn=P.clips.filter(isCap).length,tt=P.clips.filter(c=>c.kind==='text'&&!isCap(c)&&!gfx.has(c.id)).length;if(tt)notes.add(tt+' 個標題文字沒有帶過去，要在 Premiere 重打（字幕有放在 SRT）');if(tn)notes.add(o.srt?'字幕在 SRT 檔：在 Premiere 匯入後拖到時間軸':tn+' 句字幕沒有放進 XML（請另外「匯出 SRT」）');if(P.clips.some(c=>c.duck&&c.duck.on))notes.add('自動閃避的音量已經變成音量關鍵影格');
    const dur=Math.max(0,...P.clips.map(c=>c.start+c.dur)),mk=(P.markers||[]).map(m=>`<marker><name>${esc(m.name)}</name><comment>${esc(m.note||'')}</comment><in>${F(m.t)}</in><out>-1</out></marker>`).join(''),name=o.name||P.seqName||'Raby 序列';
    const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence id="sequence-1"><name>${esc(name)}</name><duration>${F(dur)}</duration>${rate}<timecode>${rate}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>${mk}${body}</sequence></xmeml>\n`;
    return{xml,clips:n,notes:[...notes]};}
  /* 存給 Premiere：標題、圖卡、形狀畫成透明 PNG，會動的變成透明影片，字幕存 SRT，全部包成一個 ZIP；都沒有就只有一個 XML */
  let packing=false;
  /* 兩邊（Premiere、Final Cut）共用：先算好要算的 → 寫剪輯檔 → 加 SRT、原始素材 → ZIP。o.look===false＝只放原片，o.media＝原始素材也放進去 */
  async function packFor(to,o,prog){o=o||{};if(!P.clips.length)throw new Error('時間軸是空的');if(packing||exporting)throw new Error('正在匯出，等它做完再試');const name=String(o.name||P.seqName||'RiDEA 剪輯').replace(/[\\/:*?"<>|]/g,'_');packing=true;pack.stop=false;let B;
    try{B=window.prBake?await prBake.run(to,o,prog,()=>pack.stop):{gfx:new Map(),sfx:new Map(),hide:new Set(),files:[],notes:[]};}finally{packing=false;}
    const files=B.files.slice(),tx=P.clips.filter(c=>isCap(c)&&String(c.text||'').trim());let srt=null;if(tx.length)srt=exportSubs('srt',true);const inc=new Map();
    if(o.media&&window.prBake){const used=new Set(files.map(f=>f.name.toLowerCase()));for(const m of prBake.originals()){let nm=m.name,i=2;while(used.has(('素材/'+nm).toLowerCase()))nm=m.name.replace(/(\.[^.]+)?$/,e=>'-'+(i++)+e);used.add(('素材/'+nm).toLowerCase());files.push({name:'素材/'+nm,blob:m.file});inc.set(m.id,'素材/'+nm);}}
    const q={...o,gfx:B.gfx,sfx:B.sfx,hide:B.hide,srt:!!srt,inc},r=to==='fc'?prFcpxml.exportFcp(q):exportXml(q),ext=to==='fc'?'.fcpxml':'.xml';r.notes=[...B.notes,...r.notes];
    if(srt)files.push({name:name+'.srt',blob:new Blob(['\ufeff'+srt],{type:'text/plain'})});files.unshift({name:name+ext,blob:new Blob([r.xml],{type:'application/xml'})});prog&&prog(1,'打包中…');
    return{...r,name,files,blob:files.length>1?await rabyZip(files):files[0].blob,file:name+(files.length>1?'.zip':ext)};}
  const pack=(o,prog)=>packFor('pr',o,prog);
  window.prXml={parse,importXml,exportXml,importR,place,pack,packFor,cancel:()=>{pack.stop=true;}};
  reg('project.exportPremiere','存給 Premiere：XML，加上標題圖卡、算好調色特效去背的片段和字幕 SRT，包成 ZIP','name, look（false＝調色特效去背不要先算，只放原片）, media（true＝原始素材也放進去）, noDownload',async a=>{a=a||{};const r=await pack(a);if(!a.noDownload)download(r.blob,r.file);return{nocommit:true,result:{file:r.file,files:r.files.map(f=>f.name),clips:r.clips,notes:r.notes,xml:a.noDownload?r.xml:undefined,blob:a.noDownload?r.blob:undefined}};});
  reg('project.importXml','讀入 Premiere／Final Cut 匯出的 XML（取代目前時間軸，素材檔名一樣會自動接上）','text 或 url',async a=>{let t=a.text;if(!t&&a.url)t=await (await fetch(a.url)).text();if(!t)throw new Error('要給 text 或 url');const r=await importXml(t);return{nocommit:true,result:r};});
  reg('project.exportXml','把時間軸存成 Final Cut Pro XML（Premiere、DaVinci 可以打開）','name, noDownload',a=>{const r=exportXml(a);if(!a.noDownload)download(new Blob([r.xml],{type:'application/xml'}),(a.name||P.seqName||'raby-pr')+'.xml');return{nocommit:true,result:{clips:r.clips,notes:r.notes,xml:a.noDownload?r.xml:undefined}};});
  /* 存給別的剪輯軟體：先問要帶什麼，做的時候有進度可以取消 */
  function outUI(to){const fc=to==='fc',who=fc?'Final Cut':'Premiere',mb=n=>n>1e9?(n/1e9).toFixed(1)+' GB':Math.max(.1,n/1e6).toFixed(1)+' MB',J=window.prBake,todo=J?J.list(to):[],size=J?J.size():0,big=size>3.6e9,d=el('dialog','pjDlg');d.id='pkDlg';d.append(el('h3','','存給 '+who));
    const opt=(id,t,sub,on,dis)=>{const l=el('label','pkOpt'),c=el('input');c.type='checkbox';c.id=id;c.checked=on&&!dis;c.disabled=!!dis;const s=el('span');s.append(el('b','',t),el('small','',sub));l.append(c,s);d.append(l);return c;};
    const lk=todo.length?opt('pkLook','調色、特效、去背一起帶過去','有 '+todo.length+' 段會先算成新影片，畫面才會一樣',true):null,md=opt('pkMedia','原始素材也放進去',big?'素材共 '+mb(size)+'，太大放不進一個 ZIP，請另外給對方':size?'約 '+mb(size)+'，要給別台電腦的時候勾':'沒有可以放的素材檔',false,big||!size);
    const pr=el('div','pkProg'),bar=el('div'),b=el('b'),tx=el('span');bar.append(b);pr.append(bar,tx);pr.hidden=true;d.append(pr);const w=el('div','pjRow'),go=el('button','pri','存檔'),no=el('button','','取消');go.type=no.type='button';go.id='pkGo';w.style.justifyContent='flex-end';w.append(no,go);d.append(w);let busy=false;
    no.onclick=()=>{if(busy){pack.stop=true;tx.textContent='正在停下來…';}else d.close();};d.addEventListener('cancel',e=>{if(busy){e.preventDefault();pack.stop=true;}});
    go.onclick=async()=>{busy=true;go.disabled=true;pr.hidden=false;for(const c of[lk,md])if(c)c.disabled=true;try{const r=await packFor(to,{look:lk?lk.checked:true,media:md.checked},(f,t)=>{b.style.width=Math.round(f*100)+'%';tx.textContent=t||'';});download(r.blob,r.file);busy=false;d.close();outDlg(r,to);}catch(e){busy=false;toast(e.message==='cancel'?'已取消':e.message);d.close();}};
    d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
  function outDlg(r,to){const fc=to==='fc',d=el('dialog','pjDlg'),L=(t,q)=>{const u=el(q||'ul');t.forEach(x=>u.append(el('li','',x)));return u;};d.append(el('h3','','已存成「'+r.file+'」'));
    d.append(L(fc?[...(r.files.length>1?['把 ZIP 解壓縮，裡面的檔案和資料夾放在一起不要分開。']:[]),'在 Final Cut 按「檔案 → 輸入 → XML…」，選裡面的 .fcpxml。','有紅色「缺少素材」時，選那些片段按「檔案 → 重新連結檔案」，指到素材資料夾。']:[...(r.files.length>1?['把 ZIP 解壓縮到素材旁邊。']:[]),'在 Premiere 按「檔案 → 匯入」，選裡面的 .xml。','跳出「連結媒體」時指到素材資料夾，選到一個其他會自動接上。'],'ol'));if(r.notes.length){const h=el('div','','要留意的地方');h.style.fontWeight='700';d.append(h,L(r.notes));}const w=el('div','pjRow'),b=el('button','pri','知道了');b.type='button';b.onclick=()=>d.close();w.append(b);d.append(w);d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
  window.prXml.outUI=outUI;{const st=el('style');st.textContent='.pkOpt{display:flex;gap:10px;align-items:flex-start;margin:10px 0;cursor:pointer}.pkOpt input{margin-top:3px;flex:none}.pkOpt b{display:block;font-weight:600}.pkOpt small{color:var(--mut);font-size:12px;line-height:1.5}.pkProg{margin:14px 0}.pkProg[hidden]{display:none}.pkProg div{height:6px;border-radius:3px;background:var(--field);overflow:hidden}.pkProg b{display:block;height:100%;width:0;background:var(--acc)}.pkProg span{font-size:12px;color:var(--mut)}';document.head.append(st);}
  async function ui(){const c=await rabyChoose('跟 Premiere／DaVinci 交換專案',[['in','打開 Premiere 專案…','直接選 .prproj，或 Premiere、DaVinci 匯出的 XML'],['out','存給 Premiere…','剪輯點、位置縮放、關鍵影格、轉場、巢狀、標題、字幕、調色特效都帶過去']]);if(!c)return;
    if(c==='out')return P.clips.length?outUI('pr'):toast('時間軸是空的');
    if(P.clips.length&&!(await rabyConfirm('讀入會取代目前的時間軸（可以按復原回來），要繼續嗎？')))return;
    const f=document.createElement('input');f.type='file';f.accept='.prproj,.xml';f.onchange=async()=>{const q=f.files[0];if(!q)return;try{const r=/\.prproj$/i.test(q.name)?await prProj.open(q):await importXml(await q.text());if(r)prProj.report(r);}catch(e){toast('打不開：'+e.message);}};f.click();}
  const ref=$('#bSrtOut');if(ref){const b=document.createElement('button');b.id='bXml';b.textContent='Premiere XML';b.title='跟 Premiere／DaVinci 交換專案：直接打開 .prproj，或讀入、存成 XML';b.onclick=ui;ref.after(b);}
})();
/* v270 顏色比對（像調色面板的「色彩比對」）：選一段當參考，讓目前這段的明暗和色調跟它一樣（同一場戲不同機器、不同時間拍的接起來不跳色）。
   取樣：每段在中間 5 個時間點取畫面（縮到寬 160）。參考段用「調色後」的樣子（renderClip 畫出來，含亮度對比、色溫、LUT、HSL…），目前這段用原始畫面。
   在 Lab 空間把平均和標準差對齊（Reinhard 做法，標準差比例限 0.5-2），做成 33 格 3D LUT（c.cm={p:{ms,ss,mr,sr},amt,lum,ref}），renderClip 包一層最先套在原始畫面上，之後才走這段自己的調色，所以預覽和匯出一樣。 */
(function(){
  const N=33,CACHE=new Map();
  const lin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4),gam=v=>v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;
  const fl=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,fi=t=>{const c=t*t*t;return c>.008856?c:(t-16/116)/7.787;};
  function lab(r,g,b){r=lin(r);g=lin(g);b=lin(b);const X=(r*.4124+g*.3576+b*.1805)/.95047,Y=r*.2126+g*.7152+b*.0722,Z=(r*.0193+g*.1192+b*.9505)/1.08883;const fx=fl(X),fy=fl(Y),fz=fl(Z);return[116*fy-16,500*(fx-fy),200*(fy-fz)];}
  function rgb(L,a,b){const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200,X=fi(fx)*.95047,Y=fi(fy),Z=fi(fz)*1.08883;const r=3.2406*X-1.5372*Y-.4986*Z,g=-.9689*X+1.8758*Y+.0415*Z,bb=.0557*X-.204*Y+1.057*Z;return[r,g,bb].map(v=>Math.max(0,Math.min(1,gam(Math.max(0,v)))));}
  function stats(datas){let n=0;const s=[0,0,0],q=[0,0,0];for(const d of datas)for(let i=0;i<d.length;i+=8){if(d[i+3]<128)continue;const l=lab(d[i]/255,d[i+1]/255,d[i+2]/255);for(let k=0;k<3;k++){s[k]+=l[k];q[k]+=l[k]*l[k];}n++;}
    if(n<20)throw new Error('畫面太小或是全透明，沒辦法比對');const m=s.map(v=>v/n);return{m,sd:q.map((v,k)=>Math.max(1e-3,Math.sqrt(Math.max(0,v/n-m[k]*m[k]))))};}
  async function srcFrames(c,ts,graded){const m=mediaOf(c);if(!m||m.missing)throw new Error('找不到這段的素材');let el,W=160,H=90;
    if(m.kind==='image'){el=new Image();el.src=m.url;await el.decode();}else{el=document.createElement('video');el.muted=true;el.playsInline=true;el.preload='auto';el.src=m.url;await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=()=>no(new Error('讀不到這支影片'));setTimeout(()=>no(new Error('讀取影片太久')),20000);});}
    const sw=el.videoWidth||el.naturalWidth,sh=el.videoHeight||el.naturalHeight;H=Math.max(16,Math.round(W*sh/sw));const out=[];
    for(const t of ts){if(m.kind!=='image'){const st=c.in+(t-c.start)*c.speed;await new Promise(res=>{const t0=setTimeout(res,3000);el.onseeked=()=>{clearTimeout(t0);res();};el.currentTime=Math.max(0,Math.min((m.dur||1)-.01,st));});}
      const k=document.createElement('canvas');const x=k.getContext('2d',{willReadFrequently:true});
      if(graded){k.width=192;k.height=Math.max(16,Math.round(192*P.h/P.w));const cm=c.cm;delete c.cm;try{renderClip(x,k.width,k.height,{...c,cm,fadeIn:0,fadeOut:0,inT:'none',outT:'none',kf:undefined},el,sw,sh,t,1);}catch(e){x.drawImage(el,0,0,k.width,k.height);}finally{if(cm)c.cm=cm;}}
      else{k.width=W;k.height=H;x.drawImage(el,0,0,W,H);}
      out.push(x.getImageData(0,0,k.width,k.height).data);}
    if(m.kind!=='image'){el.removeAttribute('src');el.load();}return out;}
  const times=c=>{const a=c.start+Math.min(.3,c.dur*.1),b=c.start+c.dur-Math.min(.3,c.dur*.1);return[0,1,2,3,4].map(i=>a+(b-a)*(i+.5)/5);};
  function build(cm){const key='cm'+JSON.stringify(cm);if(CACHE.has(key))return CACHE.get(key);const{ms,ss,mr,sr}=cm.p,k=(cm.amt==null?100:cm.amt)/100,rgbA=new Uint8Array(N*N*N*3);
    const ratio=[0,1,2].map(i=>Math.max(.5,Math.min(2,sr[i]/ss[i])));
    for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){const R=r/(N-1),G=g/(N-1),B=b/(N-1),l=lab(R,G,B),o=[0,1,2].map(i=>(cm.lum&&i>0)?l[i]:(l[i]-ms[i])*ratio[i]+mr[i]);
      const L2=[0,1,2].map(i=>l[i]+(o[i]-l[i])*k);const v=rgb(Math.max(0,Math.min(100,L2[0])),L2[1],L2[2]);const j=(r+g*N+b*N*N)*3;rgbA[j]=Math.round(v[0]*255);rgbA[j+1]=Math.round(v[1]*255);rgbA[j+2]=Math.round(v[2]*255);}
    const L={n:N,rgb:rgbA,key};if(CACHE.size>30)CACHE.clear();CACHE.set(key,L);return L;}
  const pool=new Map();
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&c.cm&&c.cm.p&&window.rabyLut&&src){try{const o=rabyLut.apply(src,sw,sh,build(c.cm),1);if(o){let k=pool.get(c.id);if(!k){k=document.createElement('canvas');pool.set(c.id,k);if(pool.size>24)pool.delete(pool.keys().next().value);}k.width=o.width;k.height=o.height;k.getContext('2d').drawImage(o,0,0);src=k;sw=k.width;sh=k.height;}}catch(e){}}
    return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  const videoish=c=>c&&kindOf(c)==='v'&&c.kind!=='text'&&!c.nest&&mediaOf(c)&&!mediaOf(c).missing&&!(window.isAdjClip&&isAdjClip(c))&&!(window.isGfxClip&&isGfxClip(c));
  async function match(c,ref,o){o=o||{};if(!videoish(c))throw new Error('先選一段影片或圖片');if(!videoish(ref)||ref===c)throw new Error('參考要是另一段影片或圖片');
    const S=stats(await srcFrames(c,times(c),false)),R=stats(await srcFrames(ref,times(ref),true));
    c.cm={p:{ms:S.m.map(v=>+v.toFixed(3)),ss:S.sd.map(v=>+v.toFixed(3)),mr:R.m.map(v=>+v.toFixed(3)),sr:R.sd.map(v=>+v.toFixed(3))},amt:o.amount==null?100:clamp(+o.amount,0,100),lum:!!o.lumOnly,ref:ref.id};
    return{before:S.m.map(v=>+v.toFixed(1)),target:R.m.map(v=>+v.toFixed(1))};}
  const label=k=>`${(TRACKS.find(t=>t.id===k.track)||{}).name||k.track}｜${tcStr(k.start)}｜${(mediaOf(k)||{}).name||''}`;
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!videoish(c))return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const box=el('div','cmBox');box.style.cssText='margin-top:8px;padding-top:6px;border-top:1px solid var(--line,#333)';const h=el('div');h.style.cssText='font-weight:700;margin-bottom:4px';h.textContent='顏色比對（照另一段配色）';box.append(h);
    const tip=el('div');tip.style.cssText='font-size:11px;opacity:.65;margin-bottom:6px';tip.textContent='選一段調好的當參考，這段的明暗和色調會跟它一樣。建議先比對，再用上面的滑桿微調。';box.append(tip);
    const s=el('select');s.id='cmRef';const others=P.clips.filter(k=>k!==c&&videoish(k));s.append(new Option(others.length?'選參考的那一段…':'（時間軸上沒有別的影片）',''));others.forEach(k=>s.append(new Option(label(k),k.id)));if(c.cm&&c.cm.ref)s.value=String(c.cm.ref);box.append(uiRow('參考',s));
    const lum=el('input');lum.type='checkbox';lum.checked=!!(c.cm&&c.cm.lum);const lb=el('label');lb.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin:4px 0';lb.append(lum,document.createTextNode('只配明暗（顏色不動）'));box.append(lb);
    const go=uiBtn('比對',async()=>{const ref=P.clips.find(k=>k.id===+s.value);if(!ref)return toast('先選參考的那一段');go.disabled=true;go.textContent='比對中…';try{await match(c,ref,{amount:c.cm?c.cm.amt:100,lumOnly:lum.checked});P._lbl='顏色比對';commit();toast('已照「'+((mediaOf(ref)||{}).name||'參考')+'」配色');}catch(e){toast(e.message);}finally{go.disabled=false;go.textContent='比對';}});go.id='bCMatch';box.append(uiRow('',go));
    if(c.cm){box.append(uiRow('比對強度',uiRange(()=>c.cm?c.cm.amt:100,v=>{if(c.cm)c.cm={...c.cm,amt:v};},0,100,1)));box.append(uiRow('',uiBtn('取消比對',()=>{delete c.cm;commit();})));}
    lum.onchange=()=>{lum.blur();if(c.cm){c.cm={...c.cm,lum:lum.checked};commit();}};sec.append(box);};
  window.prColorMatch={match,build};
  reg('clip.colorMatch','顏色比對：讓這段的明暗和色調跟參考那段一樣','clip（不給＝選取的）, ref（參考片段 id）, amount（0-100，預設 100）, lumOnly（只配明暗）, off（取消）',async a=>{const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c)throw new Error('先選一段影片');
    if(a.off){delete c.cm;return{off:true};}if(a.ref==null&&c.cm&&a.amount!=null){c.cm={...c.cm,amt:clamp(+a.amount,0,100)};return{amount:c.cm.amt};}const ref=P.clips.find(k=>k.id===+a.ref);if(!ref)throw new Error('找不到參考片段');P._lbl='顏色比對';return await match(c,ref,{amount:a.amount,lumOnly:a.lumOnly});});
})();
/* v281 剃刀工具（C）＋往後全選工具（A）（學專業剪輯軟體的做法）：
   剃刀＝在片段上點哪裡就從哪裡切開（Shift＝所有沒鎖的軌道一起切；靠近播放頭 8 像素會對齊播放頭）。
   往後全選＝點一個片段，同一條軌道從它開始到最後的片段全部選起來，可以一起左右拖（Shift＝所有軌道）；影片 1 會自動靠攏，所以不跟著拖。 */
(function(){
  const EPS=.03,inG=c=>P.openNest?(c.nest===P.openNest):!c.nest;
  const g=document.getElementById('etools');
  const tipOf={razor:'剃刀：點片段哪裡就從哪裡切開（Shift＝所有軌道一起切）（C）',fwd:'往後全選：點一個片段，選這條軌道從它開始到最後的全部，一起拖（Shift＝所有軌道）（A）'};
  function setT(t){P.etool=t;document.querySelectorAll('#etools button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));const tl=document.getElementById('tlScroll');if(tl)tl.dataset.etool=t;if(t!=='fwd')mark([]);}
  if(g)[['razor','剃刀'],['fwd','往後全選']].forEach(([t,n])=>{const b=document.createElement('button');b.dataset.t=t;b.textContent=n;b.title=tipOf[t];b.onclick=()=>{P.fwdBack=false;setT(t);};g.append(b);});
  const _st=window.prSetTool;window.prSetTool=function(t){if(t==='razor'||t==='fwd')return setT(t);mark([]);return _st.apply(this,arguments);};
  const css=document.createElement('style');css.textContent='#tlScroll[data-etool=razor] .clip{cursor:crosshair}#tlScroll[data-etool=fwd] .clip{cursor:e-resize}.clip.fwdOn{outline:2px solid #ffd24d;outline-offset:-2px}#razLine{position:fixed;width:1px;background:#ff5a5a;pointer-events:none;z-index:60;display:none}';document.head.append(css);
  const line=document.createElement('div');line.id='razLine';document.body.append(line);
  function timeAt(c,x){const d=document.querySelector(`.clip[data-id="${c.id}"]`);if(!d)return null;const r=d.getBoundingClientRect();let t=c.start+(x-r.left)/P.pps;if(Math.abs(t-P.t)*P.pps<8)t=P.t;return t;}
  function cutAt(t,list){const done=[];for(const c of list){if(!(t>c.start+EPS&&t<c.start+c.dur-EPS))continue;if(trackLocked(c))continue;if(c.kind==='nest'||c.ramp||c.remix){continue;}CMDS['clip.split'].run({clip:c.id,at:t});done.push(c.id);}return done;}
  function razor(t,all,c){const list=all?P.clips.filter(k=>inG(k)&&!k.nest===!c.nest):[c];const done=cutAt(t,list);if(!done.length)throw new Error(c&&(c.kind==='nest'||c.ramp||c.remix)?'巢狀、變速曲線、音樂自動配長度的片段不能用剃刀切（用「分割」按鈕）':'這裡沒有可以切的片段（太靠近頭尾或軌道鎖住）');return done;}
  function fwdSet(c,all){return P.clips.filter(k=>inG(k)&&(k.nest||0)===(c.nest||0)&&(all||k.track===c.track)&&(P.fwdBack?k.start<=c.start+EPS:k.start>=c.start-EPS)&&!trackLocked(k)&&!(k.track==='V1'&&!k.nest));}
  function mark(ids){const s=new Set(ids);document.querySelectorAll('.clip').forEach(d=>d.classList.toggle('fwdOn',s.has(+d.dataset.id)));}
  /* 往左最多能移多少：每條軌道上，這組最前面的片段不能蓋到不在這組的前一段 */
  function minShift(grp){const ids=new Set(grp.map(k=>k.id));let lo=-Infinity;const byT={};grp.forEach(k=>{(byT[k.track]=byT[k.track]||[]).push(k);});
    for(const t in byT){const first=Math.min(...byT[t].map(k=>k.start)),ne=byT[t][0].nest||0;const pe=P.clips.filter(k=>!ids.has(k.id)&&k.track===t&&(k.nest||0)===ne&&k.start<first-EPS).reduce((a,k)=>Math.max(a,k.start+k.dur),0);lo=Math.max(lo,pe-first);}return lo;}
  function shift(grp,d){const lo=minShift(grp);let hi=Infinity;if(P.fwdBack){/* 往前全選往右推：不能蓋到後面沒選的那一段 */const ids=new Set(grp.map(k=>k.id));for(const k of grp)for(const q of P.clips)if(!ids.has(q.id)&&q.track===k.track&&(q.nest||0)===(k.nest||0)&&q.start>=k.start)hi=Math.min(hi,q.start-k.start-k.dur);hi=Math.max(0,hi);}const dd=Math.max(lo,Math.min(hi,d));grp.forEach(k=>k.start+=dd);return dd;}
  const _cd=clipDrag;clipDrag=function(e,c,mode){const t=P.etool;if((t!=='razor'&&t!=='fwd')||e.button!==0||e.altKey)return _cd.apply(this,arguments);e.stopPropagation();
    if(t==='razor'){const at=timeAt(c,e.clientX);if(at==null)return;try{const d=razor(at,e.shiftKey,c);window.__tlForce=true;P._lbl='剃刀切開';commit();toast('在 '+at.toFixed(2)+' 秒切開 '+d.length+' 段');}catch(er){toast(er.message);}return;}
    if(trackLocked(c)){toast('軌道鎖住了，要先解開');return;}
    if(c.track==='V1'&&!c.nest&&!e.shiftKey){toast('影片 1 會自動靠攏不留空隙，所以不能往後推；要推其他軌道可以按 Shift 點（所有軌道，影片 1 不動）');return;}
    const grp=fwdSet(c,e.shiftKey);if(!grp.length)return;P.sel=c.id;markSel();buildProps();mark(grp.map(k=>k.id));
    const o=grp.map(k=>k.start),x0=e.clientX;let moved=false,last=0;const tip=document.getElementById('trimTip');
    const mv=ev=>{if(!moved&&Math.abs(ev.clientX-x0)<3)return;moved=true;grp.forEach((k,i)=>k.start=o[i]);last=shift(grp,(ev.clientX-x0)/P.pps);grp.forEach(k=>{const d=document.querySelector(`.clip[data-id="${k.id}"]`);if(d)d.style.left=(k.start*P.pps)+'px';});
      if(tip){tip.style.display='block';tip.style.left=ev.clientX+14+'px';tip.style.top=ev.clientY-30+'px';tip.textContent=grp.length+' 段一起移 '+(last>=0?'+':'')+last.toFixed(2)+' 秒';}};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(tip)tip.style.display='none';if(!moved)return;window.__tlForce=true;P._lbl=P.fwdBack?'往前全選一起移':'往後全選一起移';commit();setTimeout(()=>mark(grp.map(k=>k.id)),0);};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);};
  /* 剃刀的紅線 */
  addEventListener('pointermove',e=>{if(P.etool!=='razor'){line.style.display='none';return;}const d=e.target&&e.target.closest&&e.target.closest('.clip');if(!d){line.style.display='none';return;}const c=P.clips.find(k=>k.id===+d.dataset.id);if(!c){line.style.display='none';return;}
    const t=timeAt(c,e.clientX),r=d.getBoundingClientRect(),x=r.left+(t-c.start)*P.pps;let top=r.top,bot=r.bottom;if(e.shiftKey){const s=document.getElementById('tlScroll');if(s){const q=s.getBoundingClientRect();top=q.top;bot=q.bottom;}}
    line.style.cssText=`display:block;left:${x}px;top:${top}px;height:${bot-top}px`;});
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const k=e.key.toLowerCase();if(k!=='c'&&k!=='a')return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(ae.isContentEditable||document.querySelector('dialog[open]'))return;
    e.preventDefault();const t=k==='c'?'razor':'fwd';P.fwdBack=false;setT(t);toast(tipOf[t]);});
  /* v641：Shift+A 往前全選（跟 Premiere 一樣）：點一個片段，選這條軌道從開頭到它為止的全部，一起拖 */
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||!e.shiftKey)return;if(rabyKey(e)!=='a')return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(ae.isContentEditable||document.querySelector('dialog[open]'))return;
    e.preventDefault();e.stopImmediatePropagation();P.fwdBack=true;setT('fwd');toast('往前全選：點一個片段，選這條軌道從開頭到它為止的全部，一起拖（Shift 點＝所有軌道）（Shift+A）');},true);
  if(typeof CMDS!=='undefined'&&CMDS['edit.tool']){const r0=CMDS['edit.tool'].run;CMDS['edit.tool'].run=a=>{if(a&&(a.tool==='razor'||a.tool==='fwd')){setT(a.tool);return{nocommit:true,result:{tool:a.tool}};}mark([]);return r0(a);};CMDS['edit.tool'].params+='、razor 剃刀、fwd 往後全選';}
  reg('clip.razor','剃刀：在指定秒數切開','at（時間軸秒數，不給＝播放頭）, clip（只切這段）, track（只切這條軌道）, all（true＝所有軌道）',a=>{a=a||{};const t=a.at!=null?+a.at:P.t;let list;
    if(a.clip!=null)list=[cmdClip(a)];else if(a.track)list=P.clips.filter(k=>inG(k)&&k.track===a.track);else list=P.clips.filter(inG);if(!a.all&&a.clip==null&&!a.track){const s=sel();list=s?[s]:list;}
    const d=cutAt(t,list);if(!d.length)throw new Error('這個時間沒有可以切的片段');window.__tlForce=true;return{cut:d,at:t};});
  reg('clips.shiftForward','把某個時間之後的片段一起往前／往後移','at（秒，從這裡開始的片段）, delta（秒，正＝往後）, track（只移這條，不給＝所有軌道，影片 1 不動）',a=>{const at=+a.at||0;const grp=P.clips.filter(k=>inG(k)&&k.start>=at-EPS&&(!a.track||k.track===a.track)&&!trackLocked(k)&&!(k.track==='V1'&&!k.nest));if(!grp.length)throw new Error('這個時間之後沒有可以移的片段（影片 1 會自動靠攏，不在這裡移）');const d=shift(grp,+a.delta||0);window.__tlForce=true;return{moved:grp.length,delta:+d.toFixed(3)};});
  const clr=()=>setTimeout(()=>{if(P.etool!=='fwd')mark([]);},0);addEventListener('keydown',()=>{if(P.etool!=='fwd')mark([]);clr();});if(g)g.addEventListener('click',clr);
  window.prRazor={razor,fwdSet,shift};
})();/* v582 文字工具（T）：點畫面哪裡，標題就放在哪裡，直接打字；點到現有的文字＝改那個。放在自己的文字軌（字幕那條只放字幕），所以標題、角標、字幕可以同時出現。
   沒打字就離開＝不留空的文字。字幕工作區按 T 仍然是「加一句字幕」。指令 text.title。 */
(function(){
  const g=document.getElementById('etools'),TIP='點畫面，點哪裡字就放哪裡；點現有的文字就改它';let fresh=null;
  function setY(){P.etool='type';document.querySelectorAll('#etools button').forEach(b=>b.classList.toggle('on',b.dataset.t==='type'));const tl=document.getElementById('tlScroll');if(tl)tl.dataset.etool='type';toast('文字：'+TIP);}
  if(g){const b=document.createElement('button');b.dataset.t='type';b.textContent='文字';b.title='文字：'+TIP+'（T）';b.onclick=()=>window.prSetTool('type');g.append(b);}
  const st=document.createElement('style');st.textContent='#pv.typing,#pv.typing *{cursor:text!important}';document.head.append(st);/* 不要用 body:has()：每次改到畫面任何東西，整頁都要重算 */{const tl=document.getElementById('tlScroll'),pv=document.getElementById('pv');if(tl&&pv)new MutationObserver(()=>pv.classList.toggle('typing',tl.dataset.etool==='type')).observe(tl,{attributes:true,attributeFilter:['data-etool']});}
  const _st=window.prSetTool;window.prSetTool=function(t){if(t==='type')return setY();return _st.apply(this,arguments);};
  function add(o){const s=o.start!=null?Math.max(0,gq(+o.start)):P.t,T=total(),left=T-s,d=o.dur!=null?clamp(+o.dur||3,.1,3600):left>=.5?Math.min(3,left):3;
    const L=TRACKS.filter(t=>t.kind==='t'&&t.id!=='T1'&&!t.lock&&!t.hide).reverse(),tr=L.find(t=>!P.clips.some(c=>c.track===t.id&&c.start<s+d-1e-4&&c.start+c.dur>s+1e-4))||addTrack('t');
    const base=P.clips.filter(c=>c.kind==='text'&&!isCap(c)&&!c.nest).pop(),c=addText(o.text||'',s,d);c.track=tr.id;for(const k of['kara','anim','animOut','animD','tpl','rich'])delete c[k];
    Object.assign(c,base?{size:base.size,color:base.color,stroke:base.stroke,strokeW:base.strokeW,bgOn:base.bgOn,bg:base.bg,font:base.font,weight:base.weight}:{size:Math.round(P.w/(P.w>P.h?14:9)),bgOn:false});
    if(o.size!=null)c.size=clamp(+o.size||c.size,8,600);if(o.color)c.color=hexOk(o.color,c.color);const x=o.x!=null?+o.x:50,y=o.y!=null?+o.y:50;c.x=clamp(Math.abs(x-50)<1.5?50:Math.round(x*10)/10,0,100);c.y=clamp(Math.round(y*10)/10,0,100);return c;}
  const edit=()=>setTimeout(()=>{const ta=document.getElementById('pText');if(ta){ta.focus();ta.select();}},0);
  function place(x,y){const h=prBox.at(x,y);P.selTrack=null;window.prSetTool('sel');if(h&&h.kind==='text'){P.sel=h.id;markSel();buildProps();edit();return h;}
    if(window.prMulti)prMulti.clear();const c=add({x:x/P.w*100,y:y/P.h*100});P.sel=c.id;P._lbl='加標題文字';window.__tlForce=true;commit();buildProps();fresh={id:c.id,t:c.text};edit();return c;}
  addEventListener('pointerdown',e=>{if(P.etool!=='type'||e.button||exporting)return;const t=e.target;if(!t.closest)return;if(t.closest('#tlScroll')){window.prSetTool('sel');return;}if(!t.closest('#pv')||t.closest('button,input,select'))return;
    const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;e.preventDefault();e.stopImmediatePropagation();if(x<0||y<0||x>1||y>1)return;if(P.playing)pause();const a=document.activeElement;if(a&&a!==document.body&&a.blur)a.blur();try{place(x*P.w,y*P.h);}catch(er){toast(er.message);}},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&P.etool==='type'&&!document.querySelector('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();window.prSetTool('sel');}},true);
  document.addEventListener('focusout',e=>{if(!fresh||e.target.id!=='pText')return;const f=fresh;setTimeout(()=>{const a=document.activeElement;if(a&&(a.id==='pText'||a.closest&&a.closest('#props'))&&P.sel===f.id)return;if(fresh!==f)return;fresh=null;const c=P.clips.find(k=>k.id===f.id);if(!c||c.text!==f.t&&c.text.trim())return;P.clips=P.clips.filter(k=>k!==c);if(P.sel===c.id)P.sel=null;const T=trackOf(c.track);if(T&&T.id!=='T1'&&!P.clips.some(k=>k.track===T.id))TRACKS=TRACKS.filter(k=>k!==T);P._lbl='拿掉空的文字';window.__tlForce=true;commit();buildProps();},0);});
  window.prTitle={add,place};
  reg('text.title','在畫面上放標題文字（跟字幕分開的軌道，可以同時出現）','text, x, y（0-100，畫面百分比）, start, dur（秒）, size（像素）, color',a=>{if(!String(a.text||'').trim())throw new Error('要給文字');const c=add({...a,text:String(a.text).slice(0,500)});P.sel=c.id;window.__tlForce=true;return{clip:c.id,track:c.track};});
})();

/* v287 來源監看＋三點剪輯（學專業剪輯軟體的做法）：素材庫點兩下＝在來源監看打開（不是直接接到最後），可以播放、拖時間、I／O 標入點出點，
   再用「插入」（,）＝在播放頭插進去、後面全部往後推，或「覆蓋」（.）＝蓋掉播放頭後面那段，放在選取的軌道（沒選＝影片 1／聲音 1）。 */
(function(){
  let M=null,mon=null,sink=null,vid=null,bar=null,tl=null,rafId=0;const SM={};/* 每個素材記住自己的入點出點 {a,b} */
  const lenOf=m=>m.kind==='image'?(window.prBinSel?prBinSel.still():3):(m.dur||0);
  const io=m=>{const s=SM[m.id]||{},L=lenOf(m);let a=s.a!=null?s.a:0,b=s.b!=null?s.b:L;if(m.kind==='image'){a=0;b=s.b!=null?s.b:L;}a=clamp(a,0,L);b=clamp(b,a+.05,m.kind==='image'?600:L);return{a,b};};
  const fmt=t=>{t=Math.max(0,t);const m=Math.floor(t/60),s=t-m*60;return m+':'+s.toFixed(2).padStart(5,'0');};
  function targetTrack(m,only){const want=m.kind==='audio'||m.kind==='video'&&only==='a'?'a':'v';const t=P.selTrack&&trackOf(P.selTrack);if(t&&t.kind===want&&!t.lock)return t.id;return want==='a'?'A1':'V1';}
  function splitAt(c,t){if(!(t>c.start+.03&&t<c.start+c.dur-.03))return null;const before=new Set(P.clips.map(k=>k.id));CMDS['clip.split'].run({clip:c.id,at:t});return P.clips.find(k=>!before.has(k.id))||null;}
  function edit(mode,o){o=o||{};const m=o.media!=null?P.media.find(x=>x.id===+o.media||x.name===o.media):M;if(!m||m.missing)throw new Error('先在來源監看打開一個素材（素材庫點兩下）');
    let{a,b}=io(m);if(o.in!=null)a=+o.in;if(o.out!=null)b=+o.out;const L=lenOf(m);if(m.kind!=='image'){a=clamp(a,0,L);b=clamp(b,a+.05,L);}if(o.in==null&&o.out==null){a=gq(a);b=Math.min(gq(b),m.kind==='image'?Infinity:L);if(b<=a)b=a+1/prRate();}/* v582：入出點對齊到格，接出來的時間才不會差半格 */const d=m.kind==='image'?Math.max(.1,b-a):b-a;
    const only=m.kind==='video'?(o.only!=null?o.only:o.media!=null?'':prSource.only||''):'';const tr=o.track||targetTrack(m,only),T=trackOf(tr);if(!T)throw new Error('沒有這條軌道');if(T.lock)throw new Error('這條軌道鎖住了');if((T.kind==='a')!==(m.kind==='audio'||only==='a'))throw new Error(m.kind==='audio'?'聲音素材要放在聲音軌道':'影片、圖片要放在影片軌道');
    const t=o.at!=null?Math.max(0,+o.at):P.t;
    if(mode==='insert'){for(const k of TRACKS){if(k.lock||(tr!=='V1'&&k.id!==tr))continue;for(const c of P.clips.filter(c=>c.track===k.id&&!c.nest&&c.start<t-.03&&c.start+c.dur>t+.03))splitAt(c,t);}
      const all=tr==='V1';for(const c of P.clips){if(c.nest||trackLocked(c)||(!all&&c.track!==tr))continue;if(c.start>=t-1e-6)c.start+=d;}
      if(all&&P.markers)P.markers=P.markers.map(k=>k.t>=t?{...k,t:k.t+d}:k);}
    else{const e=t+d;for(const c of P.clips.filter(c=>c.track===tr&&!c.nest&&c.start<e-1e-6&&c.start+c.dur>t+1e-6)){const ce=c.start+c.dur;
        if(c.start>=t-1e-6&&ce<=e+1e-6){P.clips=P.clips.filter(k=>k!==c);continue;}
        if(c.start<t&&ce>e){const r=splitAt(c,e);c.dur=t-c.start;c.fadeOut=0;if(r)r.fadeIn=0;continue;}
        if(c.start<t){c.dur=t-c.start;c.fadeOut=0;continue;}
        const cut=e-c.start;if(hasSrc(c))c.in+=cut*(c.speed||1);c.start=e;c.dur-=cut;c.fadeIn=0;}}
    const c=mkClip(m,tr,t);c.dur=d;if(m.kind!=='image')c.in=a;if(only==='v')c.mute=true;P.clips.push(c);P.sel=c.id;P._lbl=mode==='insert'?'插入（三點剪輯）':'覆蓋（三點剪輯）';commit();if(o.move!==false){P.t=t+d;sync();}return{clip:c.id,track:tr,start:+t.toFixed(3),dur:+d.toFixed(3)};}
  /* ---- 面板 ---- */
  function css(){if($('#srcMonCss'))return;const s=el('style');s.id='srcMonCss';s.textContent=`.srcMon{position:fixed;z-index:60;width:440px;background:var(--panel,#1c1c20);border:1px solid var(--line,#333);border-radius:14px;box-shadow:0 14px 40px #0008;padding:8px 10px 10px;outline:none}
.srcMon .hd{display:flex;align-items:center;gap:6px;cursor:move;font-size:12px;margin-bottom:6px}.srcMon .hd b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.srcMon .vw{background:#000;border-radius:8px;height:230px;display:flex;align-items:center;justify-content:center;overflow:hidden}.srcMon .vw video,.srcMon .vw img{max-width:100%;max-height:100%}
.srcMon .au{color:#8fb7ff;font-size:40px}.srcMon canvas.sb{width:100%;height:28px;display:block;margin-top:6px;cursor:pointer;touch-action:none;border-radius:6px}
.srcMon .ct{display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;align-items:center}.srcMon .ct button{padding:3px 8px}.srcMon .tc{font:12px ui-monospace,monospace;opacity:.85;margin-left:auto}
.srcMon .ed{display:flex;gap:6px;margin-top:8px}.srcMon .ed button{flex:1;padding:6px}.srcMon .tip{font-size:11px;opacity:.6;margin-top:6px;line-height:1.5}`;document.head.append(s);}
  const cur=()=>vid&&vid.tagName!=='IMG'?vid.currentTime:0;
  function drawBar(){if(!bar||!M)return;const r=bar.getBoundingClientRect(),W=bar.width=Math.max(10,Math.round(r.width*2)),H=bar.height=56,x=bar.getContext('2d'),L=lenOf(M)||1,{a,b}=io(M),X=t=>t/(M.kind==='image'?Math.max(L,b):L)*W;
    x.fillStyle='#2a2a30';x.fillRect(0,0,W,H);x.fillStyle='#3b6fd6aa';x.fillRect(X(a),0,X(b)-X(a),H);x.fillStyle='#fff';x.fillRect(X(a)-2,0,4,H);x.fillRect(X(b)-2,0,4,H);
    if(M.kind!=='image'){x.fillStyle='#ff4d6d';x.fillRect(X(cur())-2,0,4,H);}if(tl)tl.textContent=fmt(cur())+'　入 '+fmt(a)+'　出 '+fmt(b)+'　長 '+fmt(b-a);}
  function loop(){drawBar();rafId=vid&&!vid.paused?requestAnimationFrame(loop):0;}
  const setIO=(k,v)=>{const s=SM[M.id]=SM[M.id]||{};s[k]=v;const q=io(M);if(k==='a'&&q.b<=v+.04)s.b=null;if(k==='b'&&q.a>=v-.04)s.a=null;drawBar();};
  function open(m){if(!m||m.missing)throw new Error('找不到素材');M=m;css();if(!mon){mon=el('div','srcMon');sink=el('input','srcSink');sink.readOnly=true;sink.setAttribute('aria-label','來源監看');sink.style.cssText='position:absolute;width:1px;height:1px;opacity:0;left:0;top:0;pointer-events:none';const _f=mon.focus.bind(mon);mon.focus=()=>{try{sink.focus({preventScroll:true});}catch(e){_f();}};mon.addEventListener('pointerup',e=>{if(!/INPUT|SELECT|BUTTON/.test(e.target.tagName))mon.focus();});const r=($('#pv')||document.body).getBoundingClientRect();mon.style.left=Math.max(8,r.left+12)+'px';mon.style.top=Math.max(60,r.top+12)+'px';document.body.append(mon);
      mon.addEventListener('keydown',e=>{if(!M||(e.target.tagName==='INPUT'&&e.target!==sink))return;const k=e.key.toLowerCase();let h=true;if(e.ctrlKey||e.metaKey){if(k==='z'){e.preventDefault();e.stopPropagation();e.shiftKey?redo():undo();}else if(k==='y'){e.preventDefault();e.stopPropagation();redo();}return;}
        if(k==='i')setIO('a',cur());else if(k==='o')setIO('b',M.kind==='image'?(io(M).b):cur());else if(k===' ')toggle();else if(k==='arrowleft')step(-1);else if(k==='arrowright')step(1);else if(k===',')run('insert');else if(k==='.')run('overwrite');else if(k==='escape')close();else h=false;
        if(h){e.preventDefault();e.stopPropagation();}},true);
      mon.addEventListener('keyup',e=>e.stopPropagation());}
    mon.textContent='';mon.append(sink);const hd=el('div','hd');hd.append(el('span','','來源'),el('b','',m.name));const x=el('button','','✕');x.title='關閉（Esc）';x.onclick=close;hd.append(x);mon.append(hd);
    hd.onpointerdown=e=>{if(e.target.tagName==='BUTTON')return;const sx=e.clientX-mon.offsetLeft,sy=e.clientY-mon.offsetTop;const mv=ev=>{mon.style.left=(ev.clientX-sx)+'px';mon.style.top=Math.max(0,ev.clientY-sy)+'px';};const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);};addEventListener('pointermove',mv);addEventListener('pointerup',up);};
    const vw=el('div','vw');if(vid&&vid.pause)try{vid.pause();}catch(e){}
    if(m.kind==='image'){vid=el('img');vid.src=m.url;vw.append(vid);}else{vid=document.createElement(m.kind==='audio'?'audio':'video');vid.src=typeof srcOf==='function'?srcOf(m):m.url;vid.preload='auto';vid.playsInline=true;vid.currentTime=io(m).a;
      vid.onplay=()=>{if(!rafId)rafId=requestAnimationFrame(loop);};vid.onseeked=drawBar;vid.onloadeddata=drawBar;if(m.kind==='audio'){vw.append(el('span','au','♪'));vw.append(vid);}else vw.append(vid);}mon.append(vw);
    bar=el('canvas','sb');bar.title='點或拖＝換時間；I＝入點、O＝出點';mon.append(bar);
    bar.onpointerdown=e=>{if(M.kind==='image')return;bar.setPointerCapture(e.pointerId);const go=ev=>{const r=bar.getBoundingClientRect();vid.currentTime=clamp((ev.clientX-r.left)/r.width,0,1)*lenOf(M);drawBar();};go(e);bar.onpointermove=ev=>{if(ev.buttons)go(ev);};};
    const ct=el('div','ct'),B=(t,f,ti)=>{const b=el('button','',t);b.onclick=()=>{f();mon.focus();};if(ti)b.title=ti;ct.append(b);return b;};
    if(m.kind!=='image'){B('◀',()=>step(-1),'上一格（←）');B('▶ ／ ❚❚',toggle,'播放／暫停（空白鍵）');B('▶',()=>step(1),'下一格（→）');B('{ 入點',()=>setIO('a',cur()),'這裡開始（I）');B('出點 }',()=>setIO('b',cur()),'到這裡結束（O）');}
    else{const s=el('select');[1,2,3,4,5,8,10].forEach(n=>s.append(new Option(n+' 秒',n)));s.value=String(Math.round(io(m).b));s.onchange=()=>{SM[m.id]={a:0,b:+s.value};drawBar();s.blur();mon.focus();};ct.append('圖片長度',s);}
    B('清掉入出點',()=>{delete SM[m.id];drawBar();});tl=el('span','tc');ct.append(tl);mon.append(ct);
    const ed=el('div','ed'),E=(t,ti,f)=>{const b=el('button','',t);b.title=ti;b.onclick=()=>{f();mon.focus();};ed.append(b);return b;};
    E('插入（,）','在播放頭插進去，後面往後推（放影片 1＝所有沒鎖的軌道一起推；放其他軌道＝只推那一條，因為影片 1 不留空隙）',()=>run('insert')).classList.add('pri');E('覆蓋（.）','蓋掉播放頭後面同一條軌道那一段，其他不動',()=>run('overwrite'));E('接到最後','接在這條軌道最後面',()=>{try{const tr=targetTrack(M,prSource.only);edit('overwrite',{at:trackEnd(tr),track:tr,move:false});}catch(e){toast(e.message);}});mon.append(ed);
    if(m.kind==='video'){const s=el('select','avSel');[['','影像＋聲音'],['v','只要影像'],['a','只要聲音']].forEach(([v,n])=>s.append(new Option(n,v)));s.value=prSource.only||'';s.title='插入、覆蓋、拖到時間軸時要帶什麼';s.onchange=()=>{prSource.only=s.value;s.blur();mon.focus();};ed.prepend(s);}
    mon.append(el('div','tip','放在：選取的軌道（點軌道名稱選），沒選就是影片 1／聲音 1。I／O 標入點出點，空白鍵播放，← → 一格。'));
    mon.style.display='';requestAnimationFrame(drawBar);mon.focus();}
  function toggle(){if(!vid||vid.tagName==='IMG')return;if(vid.paused){const{a,b}=io(M);if(vid.currentTime>=b-.02)vid.currentTime=a;vid.play().catch(()=>{});}else vid.pause();}
  function step(n){if(!vid||vid.tagName==='IMG')return;vid.pause();vid.currentTime=clamp(vid.currentTime+n/(P.fps||30),0,lenOf(M));drawBar();}
  function run(mode){try{if(vid&&vid.pause)vid.pause();const r=edit(mode);toast((mode==='insert'?'已插入 ':'已覆蓋 ')+fmt(r.dur)+'（'+(trackOf(r.track)||{}).name+'）');}catch(e){toast(e.message);}}
  function close(){if(vid&&vid.pause)try{vid.pause();}catch(e){}if(mon)mon.style.display='none';}
  /* 素材庫點兩下改成打開來源監看 */
  const _bb=buildBin;buildBin=function(){const r=_bb.apply(this,arguments);document.querySelectorAll('#binList .media').forEach(row=>{const m=P.media.find(x=>x.id===+row.dataset.mid);if(!m||m.missing)return;row.ondblclick=()=>open(m);row.title=(row.title?row.title+'\n':'')+'點兩下＝在來源監看打開（標入出點、插入或覆蓋）';});return r;};
  document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||!M)return;const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable))return;if(mon&&mon.contains(t))return;
    if(e.key===','){e.preventDefault();run('insert');}else if(e.key==='.'){e.preventDefault();run('overwrite');}});
  try{buildBin();}catch(e){}
  reg('source.open','在來源監看打開素材','media（素材 id 或檔名）',a=>{const m=P.media.find(x=>x.id===+(a&&a.media)||x.name===(a&&a.media));if(!m)throw new Error('找不到素材');open(m);return{nocommit:true,result:{media:m.id,length:lenOf(m)}};});
  reg('source.mark','設定來源素材的入點出點','media（不給＝來源監看裡那個）, in, out（秒；圖片的 out＝長度）, clear',a=>{a=a||{};const m=a.media!=null?P.media.find(x=>x.id===+a.media||x.name===a.media):M;if(!m)throw new Error('找不到素材');if(a.clear)delete SM[m.id];else{SM[m.id]={...(SM[m.id]||{}),...(a.in!=null?{a:+a.in}:{}),...(a.out!=null?{b:+a.out}:{})};}if(m===M)drawBar();return{nocommit:true,result:io(m)};});
  reg('edit.insert','三點剪輯：插入（播放頭插進去，後面往後推）','media（不給＝來源監看裡那個）, in, out, at（秒，不給＝播放頭）, track, only（v 只要影像、a 只要聲音）',a=>({nocommit:true,result:edit('insert',a)}));
  reg('edit.overwrite','三點剪輯：覆蓋（蓋掉播放頭後面那一段）','media, in, out, at, track',a=>({nocommit:true,result:edit('overwrite',a)}));
  window.prSource={open,close,edit,io,SM,cur:()=>M,only:''};
})();
/* v293 提取／挖空（像專業剪輯軟體的 Extract ' 和 Lift ;）＋對應畫面：
   用入點出點（I／O，P.io）圍一段：挖空＝所有沒鎖的軌道把那段拿掉、留空白；提取＝拿掉之後後面全部往前補（標記也跟著移）。
   跨過範圍的片段用 clip.split 切開（關鍵影格跟著平移），整段在範圍裡的刪掉；巢狀、變速曲線、音樂自動配長度的片段跨過邊界時不切（會提示）。
   影片 1 本來就會自動靠攏，所以挖空在影片 1 上看起來跟提取一樣（會提示）。
   對應畫面：選了片段，在來源監看打開它的素材、跳到播放頭那一格（可以接著設入出點、用三點剪輯放回去）。 */
(function(){
  const EPS=.02;
  function range(o){o=o||{};let a=o.in!=null?+o.in:P.io?P.io.a:null,b=o.out!=null?+o.out:P.io?P.io.b:null;if(a==null||b==null||!(b-a>.04))throw new Error('先用 I（入點）和 O（出點）在時間軸上圍出要拿掉的那段');return[Math.max(0,a),b];}
  function remove(mode,o){const[a,b]=range(o),len=b-a,skipped=[];let cut=0,del=0;
    const top=()=>P.clips.filter(c=>!c.nest&&!trackLocked(c));
    for(const t of[a,b])for(const c of top()){if(!(t>c.start+EPS&&t<c.start+c.dur-EPS))continue;if(c.kind==='nest'||c.ramp||c.remix){skipped.push(c);continue;}CMDS['clip.split'].run({clip:c.id,at:t});cut++;}
    const sk=new Set(skipped.map(c=>c.id)),gone=new Set();for(const c of top()){if(sk.has(c.id))continue;if(c.start>=a-EPS&&c.start+c.dur<=b+EPS){gone.add(c.id);del++;}}
    P.clips=P.clips.filter(c=>!gone.has(c.id)&&!(c.nest&&gone.has(c.nest)));
    let moved=0;if(mode==='extract'){for(const c of top()){if(sk.has(c.id))continue;if(c.start>=b-EPS){c.start=Math.max(0,c.start-len);moved++;}}if(Array.isArray(P.markers))P.markers=P.markers.filter(m=>!(m.t>a+EPS&&m.t<b-EPS)).map(m=>m.t>=b-EPS?{...m,t:m.t-len}:m);}
    const locked=TRACKS.filter(t=>t.lock).map(t=>t.id);P.sel=null;P.io=null;P.t=a;P._lbl=mode==='extract'?'提取（後面往前補）':'挖空（留空白）';commit();buildProps();
    const v1=mode==='lift'&&P.clips.some(c=>c.track==='V1'&&!c.nest);
    toast(`${mode==='extract'?'提取':'挖空'} ${len.toFixed(2)} 秒：拿掉 ${del} 段${skipped.length?`，${skipped.length} 段（巢狀／變速曲線／自動配長度）沒切`:''}${locked.length?`，鎖住的 ${locked.join('、')} 沒動（可能會對不上）`:''}${v1?'；影片 1 會自動靠攏所以那裡沒有留空白':''}`);
    return{removed:del,cut,moved,seconds:+len.toFixed(3),skipped:skipped.map(c=>c.id),locked};}
  function matchFrame(o){o=o||{};const c=o.clip!=null?P.clips.find(x=>x.id===+o.clip):sel();if(!c)throw new Error('先選一段影片或聲音');const m=mediaOf(c);if(!m||c.kind==='nest'||c.text!=null&&!m)throw new Error('這段沒有素材（字幕、巢狀不能對應）');
    if(!window.prSource)throw new Error('來源監看還沒載入');const t=o.at!=null?+o.at:P.t;const lt=clamp(t,c.start,c.start+c.dur-1e-3)-c.start,mt=m.kind==='image'?0:clamp(srcAt(c,c.start+lt),0,(m.dur||0));
    prSource.open(m);const v=document.querySelector('.srcMon video,.srcMon audio');if(v){const go=()=>{try{v.currentTime=mt;}catch(e){}};if(v.readyState>=1)go();else v.addEventListener('loadedmetadata',go,{once:true});}return{media:m.id,name:m.name,time:+mt.toFixed(3)};}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==="'"||e.key===';'){e.preventDefault();e.stopImmediatePropagation();try{remove(e.key==="'"?'extract':'lift');}catch(er){toast(er.message);}}
    else if(e.shiftKey&&(e.key==='T'||e.key==='t')&&sel()){e.preventDefault();e.stopImmediatePropagation();try{matchFrame();}catch(er){toast(er.message);}}},true);
  const _b=buildProps;buildProps=function(){_b.apply(this,arguments);try{const c=sel(),r=$('#bReplace');if(!c||!r||!mediaOf(c)||c.kind==='nest')return;if($('#bMatchF'))return;const b=el('button','','對應畫面');b.id='bMatchF';b.title='在來源監看打開這段的原始素材，跳到播放頭這一格（Shift+T）';b.onclick=()=>{try{matchFrame();}catch(er){toast(er.message);}};r.after(b);}catch(e){}};
  /* 入出點有設定時，尺上方多兩顆按鈕 */
  function bar(){let w=$('#ioXbar');if(!P.io){if(w)w.remove();return;}if(!w){w=el('div');w.id='ioXbar';w.style.cssText='position:fixed;z-index:40;display:flex;gap:4px;font-size:11px';
      const B=(t,ti,f)=>{const b=el('button','',t);b.title=ti;b.style.cssText='font-size:11px;padding:2px 8px';b.onclick=f;w.append(b);};B('挖空 ;','把入點到出點這段從所有沒鎖的軌道拿掉，留空白',()=>{try{remove('lift');}catch(er){toast(er.message);}});B("提取 '",'拿掉這段，後面全部往前補',()=>{try{remove('extract');}catch(er){toast(er.message);}});document.body.append(w);}
    const tl=$('#tlScroll');if(tl){const r=tl.getBoundingClientRect();w.style.left=(r.right-150)+'px';w.style.top=(r.top-28)+'px';}}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);try{bar();}catch(e){}return r;};setInterval(()=>{try{bar();}catch(e){}},700);
  window.prExtract={remove,matchFrame};
  reg('edit.extract','提取：把入點到出點那段從所有沒鎖的軌道拿掉，後面全部往前補',"in, out（秒，不給＝I／O 設的範圍）",a=>({nocommit:true,result:remove('extract',a)}));
  reg('edit.lift','挖空：把入點到出點那段拿掉，留空白（影片 1 會自動靠攏）','in, out',a=>({nocommit:true,result:remove('lift',a)}));
  reg('clip.matchFrame','對應畫面：在來源監看打開這段的原始素材，跳到同一格','clip, at（時間軸秒數，不給＝播放頭）',a=>({nocommit:true,result:matchFrame(a)}));
})();

/* v299 錄旁白：從播放頭開始一邊播時間軸一邊錄麥克風，停下來自動放到空的聲音軌（標記成人聲，音樂會自動讓開） */
(function(){
  let R=null;const N=()=>P.media.filter(m=>/^旁白 \d+/.test(m.name)).length+1;
  async function devices(){try{return(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');}catch(e){return[];}}
  function freeA(t0,t1){const ok=t=>t&&t.kind==='a'&&!t.lock&&!P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<t1-1e-3&&c.start+c.dur>t0+1e-3);
    const s=trackOf(P.selTrack);if(ok(s))return s;return TRACKS.find(ok)||addTrack('a');}
  async function start(o){o=o||{};if(R)throw new Error('正在錄音');if(!navigator.mediaDevices||!window.MediaRecorder)throw new Error('這個瀏覽器不能錄音');
    let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:o.device?{exact:o.device}:undefined,echoCancellation:true,noiseSuppression:o.ns!==false,autoGainControl:false}});}catch(e){throw new Error('拿不到麥克風（'+(e.name==='NotAllowedError'?'沒有允許使用麥克風，請在網址列左邊打開':e.message)+'）');}
    const mime=['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/mp4'].find(m=>MediaRecorder.isTypeSupported(m))||'';
    const cd=Math.max(0,Math.min(10,o.countdown!=null?+o.countdown:3));
    R={stream,mime,chunks:[],t0:P.t,mutes:null,o,ui:o.ui||null,cancel:false};
    if(cd&&R.ui){for(let k=cd;k>0;k--){R.ui.count(k);await new Promise(r=>setTimeout(r,1000));if(!R||R.cancel){stop(true);throw new Error('取消了');}}R.ui.count(0);}
    if(o.muteOthers){R.mutes=TRACKS.map(t=>[t,t.mute]);TRACKS.forEach(t=>t.mute=true);}
    const ac=new AudioContext(),an=ac.createAnalyser();an.fftSize=1024;ac.createMediaStreamSource(stream).connect(an);R.ac=ac;R.an=an;
    const rec=new MediaRecorder(stream,mime?{mimeType:mime,audioBitsPerSecond:160000}:undefined);R.rec=rec;rec.ondataavailable=e=>{if(e.data&&e.data.size)R&&R.chunks.push(e.data);};
    R.done=new Promise(res=>{rec.onstop=res;});rec.start(250);R.ms0=performance.now();P.t=R.t0;if(total()>R.t0+.05)play();
    if(o.seconds)R.timer=setTimeout(()=>stop(false),Math.max(.3,+o.seconds)*1000);return R;}
  function level(){if(!R||!R.an)return 0;const a=new Float32Array(R.an.fftSize);R.an.getFloatTimeDomainData(a);let m=0;for(const v of a)m=Math.max(m,Math.abs(v));return m;}
  async function stop(cancel){if(!R)return null;const r=R;clearTimeout(r.timer);r.cancel=!!cancel;if(P.playing)pause();
    if(r.rec&&r.rec.state!=='inactive'){r.rec.stop();await r.done;}const ms=performance.now()-(r.ms0||performance.now());r.stream.getTracks().forEach(t=>t.stop());try{r.ac&&r.ac.close();}catch(e){}
    if(r.mutes)r.mutes.forEach(([t,m])=>t.mute=m);R=null;if(cancel||!r.chunks.length){P.t=r.t0;return null;}
    let blob=new Blob(r.chunks,{type:(r.mime||'audio/webm').split(';')[0]});if(/webm/.test(blob.type)&&window.rabyFast&&rabyFast.fixWebm){try{blob=await rabyFast.fixWebm(blob,ms);}catch(e){}}
    const ext=/ogg/.test(blob.type)?'ogg':/mp4/.test(blob.type)?'m4a':'webm',name=`旁白 ${N()}.${ext}`,f=new File([blob],name,{type:blob.type});
    await importMedia([f]);const m=P.media.filter(x=>x.name===name).pop();if(!m)throw new Error('錄好的聲音讀不進來');
    const d=Math.min(m.dur||ms/1000,ms/1000+.5),tr=freeA(r.t0,r.t0+d),c=mkClip(m,tr.id,r.t0);c.dur=d;c.dlg=true;c.inT='none';c.outT='none';P.clips.push(c);P.sel=c.id;P.t=r.t0;P._lbl='錄旁白';commit();buildTL&&buildTL();buildProps&&buildProps();
    return{clip:c.id,track:tr.id,start:+r.t0.toFixed(2),dur:+d.toFixed(2),name};}
  window.prVoiceover={start,stop,level,devices,get recording(){return!!R;}};
  /* 面板 */
  async function panel(btn){document.querySelector('.voPan')?.remove();const pan=el('div','voPan');const rc=btn.getBoundingClientRect();
    pan.style.cssText=`position:fixed;left:${Math.min(innerWidth-320,rc.left)}px;bottom:${innerHeight-rc.top+6}px;z-index:90;width:300px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px;display:grid;gap:8px`;
    const S0=(()=>{try{return JSON.parse(localStorage.getItem('raby_pr_vo')||'{}');}catch(e){return{};}})();
    pan.innerHTML=`<b>錄旁白</b><label>麥克風 <select id="voDev" style="max-width:190px"><option value="">預設麥克風</option></select></label>
      <label><input type="checkbox" id="voMute"${S0.mute?' checked':''}> 錄音時把其他聲音關掉（沒戴耳機時勾）</label><label><input type="checkbox" id="voNs"${S0.ns===false?'':' checked'}> 降低背景雜音</label>
      <div style="height:8px;background:#0006;border-radius:4px;overflow:hidden"><div id="voLv" style="height:100%;width:0;background:linear-gradient(90deg,#3c6,#fc3 70%,#f44)"></div></div>
      <div id="voInfo" class="hint" style="opacity:.8">從播放頭（${P.t.toFixed(1)} 秒）開始，倒數 3 秒後一邊播一邊錄。空白鍵或「停止」結束，Esc 取消。</div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button id="voClose">關閉</button><button id="voGo" class="pri">● 開始錄</button></div>`;
    document.body.append(pan);const $p=s=>pan.querySelector(s);(await devices()).forEach((d,i)=>$p('#voDev').append(new Option(d.label||('麥克風 '+(i+1)),d.deviceId)));if(S0.dev)$p('#voDev').value=S0.dev;
    const save=()=>{try{localStorage.setItem('raby_pr_vo',JSON.stringify({dev:$p('#voDev').value,mute:$p('#voMute').checked,ns:$p('#voNs').checked}));}catch(e){}};pan.querySelectorAll('select,input').forEach(x=>x.onchange=()=>{save();x.blur();});
    let raf=0,big=null;const meter=()=>{const v=level();$p('#voLv').style.width=Math.min(100,v*130)+'%';if(R&&R.ms0)$p('#voInfo').textContent=`錄音中 ${((performance.now()-R.ms0)/1000).toFixed(1)} 秒…（空白鍵停止，Esc 取消）`+(v>.98?'  太大聲了，離麥克風遠一點':'');raf=requestAnimationFrame(meter);};
    const ui={count:k=>{if(!big){big=el('div');big.style.cssText='position:fixed;inset:0;display:grid;place-items:center;font:700 140px system-ui;color:#fff;text-shadow:0 4px 30px #000;pointer-events:none;z-index:200';document.body.append(big);}big.textContent=k||'';if(!k){big.remove();big=null;}}};
    const end=async cancel=>{cancelAnimationFrame(raf);removeEventListener('keydown',key,true);$p('#voGo').textContent='● 開始錄';try{const r=await stop(cancel);if(r)toast(`已放到 ${r.track}，${r.dur} 秒，標記成人聲（音樂會自動讓開）`);else if(cancel)toast('取消錄音');}catch(e){toast(e.message);}};
    const key=e=>{if(!R)return;if(e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();end(false);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(big){R.cancel=true;}else end(true);}};
    $p('#voGo').onclick=async()=>{if(R){end(false);return;}save();addEventListener('keydown',key,true);$p('#voGo').textContent='■ 停止';try{await start({device:$p('#voDev').value||null,muteOthers:$p('#voMute').checked,ns:$p('#voNs').checked,ui});meter();}catch(e){$p('#voGo').textContent='● 開始錄';removeEventListener('keydown',key,true);if(big){big.remove();big=null;}toast(e.message);}};
    $p('#voClose').onclick=()=>{if(R)end(true);pan.remove();};}
  const ref=$('#bAdjL')||$('#bSticker');if(ref){const b=el('button',ref.className,'錄旁白');b.id='bVO';b.title='用麥克風錄旁白：從播放頭開始一邊播一邊錄，錄好自動放到聲音軌';b.onclick=()=>panel(b);ref.after(b);}
  reg('voiceover.record','錄旁白：從播放頭開始一邊播一邊錄麥克風，錄好放到空的聲音軌（標記成人聲）','seconds（錄幾秒，必填）, device（麥克風 id）, muteOthers（錄音時關掉其他聲音）, ns（降低雜音，預設 true）, at（從幾秒開始，預設播放頭）',async a=>{a=a||{};if(!(+a.seconds>0))throw new Error('要給 seconds（錄幾秒）');if(a.at!=null)P.t=Math.max(0,+a.at);
    const{seconds,...o}=a;await start({...o,countdown:0});await new Promise(r=>setTimeout(r,+seconds*1000));const r=await stop(false);if(!r)throw new Error('沒有錄到聲音');return{nocommit:true,result:r};});
  reg('voiceover.devices','列出麥克風','',async()=>({nocommit:true,result:(await devices()).map(d=>({id:d.deviceId,name:d.label}))}));
})();

/* v305 分開影像和聲音（解除連結）＋J／L 剪接（聲音先進、聲音延後），剪輯師最常用的「聲音跟畫面錯開」接法，做法自己寫：
   分開＝影片片段的聲音複製一份放到空的聲音軌（同一個素材、同樣的入點和速度，只出聲音），原本的影片片段改成靜音；
   之後聲音片段可以自己剪、自己移。J 剪接＝下一段的聲音提早 N 秒出現（蓋在上一段畫面的尾巴），L 剪接＝上一段的聲音延後 N 秒（蓋在下一段畫面上）。 */
(function(){
  const AUDIO_KEYS=['vr','vrn','vrb','mid','in','speed','vol','fadeIn','fadeOut','dn','aeq','vfx','pan','chm','vk','duck','dlg','pitch','rev','lab','nest'];
  function freeA(t0,t1,prefer){const ok=t=>t&&t.kind==='a'&&!t.lock&&!P.clips.some(c=>c.track===t.id&&(c.nest||0)===0&&c.start<t1-1e-3&&c.start+c.dur>t0+1e-3);
    const p=trackOf(prefer);if(ok(p))return p;const s=trackOf(P.selTrack);if(ok(s))return s;return TRACKS.find(ok)||addTrack('a');}
  const byId=id=>P.clips.find(c=>c.id===+id);
  const audioOf=c=>c&&c.ulk?P.clips.find(k=>k.id===c.ulk&&k.ulkOf===c.id):null;
  function canUnlink(c){if(!c||c.kind==='text'||c.kind==='nest')throw new Error('請選一段影片');const m=mediaOf(c);if(!m||m.kind!=='video')throw new Error('只有影片片段有自己的聲音可以分開');if(trackKind(c.track)!=='v')throw new Error('這段已經在聲音軌上');if(trackLocked(c))throw new Error('這條軌道鎖住了');if(c.ramp||c.remix)throw new Error('有變速曲線的片段不能分開聲音');}
  function unlink(c,prefer){if(audioOf(c))return audioOf(c);canUnlink(c);if(c.mute)throw new Error('這段影片是靜音的，沒有聲音可以分開');
    const tr=freeA(c.start,c.start+c.dur,prefer);const a=mkClip(mediaOf(c),tr.id,c.start);a.dur=c.dur;for(const k of AUDIO_KEYS)if(c[k]!==undefined)a[k]=Array.isArray(c[k])?c[k].map(x=>Array.isArray(x)?[...x]:typeof x==='object'?{...x}:x):(c[k]&&typeof c[k]==='object'?{...c[k]}:c[k]);
    a.inT='none';a.outT='none';a.ulkOf=c.id;c.ulk=a.id;c.mute=true;P.clips.push(a);return a;}
  function relink(c){let v=c,a=audioOf(c);if(!a&&c.ulkOf){a=c;v=byId(c.ulkOf);}if(!a||!v)throw new Error('這段沒有分開過的聲音');
    const off=+(a.start-v.start-(a.in-v.in)/(v.speed||1)).toFixed(3),same=Math.abs(a.start-v.start)<.02&&Math.abs(a.dur-v.dur)<.02;
    P.clips=P.clips.filter(k=>k!==a);v.mute=false;delete v.ulk;if(a.vol!=null)v.vol=a.vol;return{video:v.id,sameTiming:same,offset:off};}
  /* 找同一條影片軌、緊接在 c 前面的那段 */
  const prevOf=c=>P.clips.filter(k=>k!==c&&k.track===c.track&&(k.nest||0)===(c.nest||0)&&k.kind!=='text'&&Math.abs(k.start+k.dur-c.start)<.04)[0]||null;
  function mediaLeft(a){const m=mediaOf(a);return Math.max(0,(m.dur-(a.in+a.dur*(a.speed||1)))/(a.speed||1));}
  function splitEdit(c,o){o=o||{};const kind=o.kind==='L'?'L':'J',sec=Math.max(.04,Math.min(10,+o.sec||1));if(!c)throw new Error('請選接點後面那一段影片');
    const p=prevOf(c);if(!p)throw new Error('這段前面沒有緊接的影片（要選接點「後面」那一段）');canUnlink(c);canUnlink(p);
    if(kind==='J'){const cc=audioOf(c)||c;if(c.mute&&!audioOf(c))throw new Error('後面那段沒有聲音');if(cc.in/(cc.speed||1)<.04)throw new Error('後面那段素材前面沒有多的可以提早（入點是 0），請先剪掉它的開頭');}
    else{const pp=audioOf(p)||p;if(p.mute&&!audioOf(p))throw new Error('前面那段沒有聲音');if(mediaLeft(pp)<.04)throw new Error('前面那段素材後面沒有多的可以延後，請先把它的結尾剪短');}
    const pre=P.selTrack;const aP=audioOf(p)||(p.mute?null:unlink(p,pre)),aC=audioOf(c)||(c.mute?null:unlink(c,aP?aP.track:pre));
    if(kind==='J'){if(!aC)throw new Error('後面那段沒有聲音');const room=aC.in/(aC.speed||1),d=Math.min(sec,room,aC.start-(aP?aP.start+.1:0));if(d<.04)throw new Error('後面那段素材前面沒有多的可以提早（入點是 0），請先剪掉它的開頭');
      if(aP&&aP.track===aC.track&&aP.start+aP.dur>aC.start-d)aP.dur=Math.max(.1,aC.start-d-aP.start);aC.start-=d;aC.in-=d*(aC.speed||1);aC.dur+=d;return{kind,sec:+d.toFixed(3),audio:[aP&&aP.id,aC.id]};}
    if(!aP)throw new Error('前面那段沒有聲音');const d=Math.min(sec,mediaLeft(aP),aC?aC.dur-.1:sec);if(d<.04)throw new Error('前面那段素材後面沒有多的可以延後，請先把它的結尾剪短');
    if(aC&&aC.track===aP.track){aC.start+=d;aC.in+=d*(aC.speed||1);aC.dur-=d;}aP.dur+=d;return{kind,sec:+d.toFixed(3),audio:[aP.id,aC&&aC.id]};}
  /* 分開的聲音跟著影片走：影片 1 自動靠攏、往後推、移動片段時，聲音片段照影片移動的距離一起移（保持同步或原本的錯開） */
  function follow(){let n=0;for(const v of P.clips){if(!v.ulk)continue;const a=audioOf(v);if(!a){delete v.ulk;delete v._vs;continue;}if(v._vs!=null&&Math.abs(v.start-v._vs)>1e-4&&!trackLocked(a)){a.start=Math.max(0,a.start+v.start-v._vs);n++;}v._vs=v.start;}return n;}
  const _cm=commit;commit=function(){follow();const r=_cm.apply(this,arguments);if(follow()&&hist[hi]){hist[hi]={...hist[hi],clips:P.clips.map(cpClip)};buildTL();}return r;};
  window.prLink={unlink,relink,splitEdit,audioOf};
  reg('clip.unlink','分開影像和聲音：影片的聲音變成聲音軌上的一段（可以自己剪、移動），影片改成靜音','clip, track（放哪條聲音軌，不給＝空的那條）',a=>{const c=byId(a.clip||P.sel);const r=unlink(c,a.track);P._lbl='分開影像和聲音';return{audio:r.id,track:r.track};});
  reg('clip.relink','接回影像和聲音：把分開的聲音片段拿掉，影片恢復自己的聲音','clip（影片或分開出來的聲音片段）',a=>{const r=relink(byId(a.clip||P.sel));P._lbl='接回影像和聲音';return r;});
  reg('clip.splitEdit','J／L 剪接：J＝下一段的聲音提早出現；L＝上一段的聲音延後到下一段畫面','clip（接點後面那一段影片）, kind（J／L）, sec（秒，預設 1）',a=>{const r=splitEdit(byId(a.clip||P.sel),{kind:String(a.kind||'J').toUpperCase(),sec:a.sec});P._lbl=r.kind+' 剪接';return r;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const c=byId(P.sel);if(!c||c.kind==='text'||c.kind==='nest')return;const m=mediaOf(c);if(!m)return;
    const linkedA=c.ulkOf&&byId(c.ulkOf);if(m.kind!=='video'&&!linkedA)return;
    const h=[...$('#props').querySelectorAll('h4')].find(x=>/^聲音/.test(x.textContent.trim()));const box=el('div','lkBox');
    const run=(id,o,ok)=>{try{const r=CMDS[id].run(o);commit();if(ok)toast(ok(r));}catch(e){toast(e.message);}};
    if(trackKind(c.track)==='v'){if(audioOf(c)){box.append(uiBtn('接回影像和聲音',()=>run('clip.relink',{clip:c.id},r=>r.sameTiming?'已接回':'已接回（聲音原本錯開 '+r.offset+' 秒，已回到跟畫面同步）')));}
      else if(!c.mute)box.append(uiBtn('分開影像和聲音',()=>run('clip.unlink',{clip:c.id},r=>'聲音放在「'+(trackOf(r.track)||{}).name+'」，現在可以單獨剪、移動')));
      if(prevOf(c)){const ask=async k=>{const v=await rabyAsk(k==='J'?'J 剪接：這段的聲音提早幾秒出現（蓋在上一段畫面尾巴）':'L 剪接：上一段的聲音延後幾秒（蓋在這段畫面開頭）','1');if(v==null)return;run('clip.splitEdit',{clip:c.id,kind:k,sec:+v||1},r=>(r.kind==='J'?'聲音提早 ':'聲音延後 ')+r.sec+' 秒');};
        const j=uiBtn('J 剪接（聲音先進）',()=>ask('J')),l=uiBtn('L 剪接（聲音延後）',()=>ask('L'));j.id='bJcut';l.id='bLcut';j.title='下一個鏡頭的聲音先出現，畫面晚一點切過去（訪談、對話最常用）';l.title='上一個鏡頭的聲音繼續，畫面先切到下一個（反應鏡頭、旁白）';box.append(j,l);}}
    else if(linkedA){box.append(uiBtn('接回影像和聲音',()=>run('clip.relink',{clip:c.id},r=>r.sameTiming?'已接回':'已接回（聲音原本錯開 '+r.offset+' 秒，已回到跟畫面同步）')));box.append(el('p','hint','這段是從影片分開出來的聲音。'));}
    if(!box.children.length)return;const sec=h&&h.parentNode;if(sec&&sec.classList.contains('psec'))sec.append(box);else if(h)h.after(box);else $('#props').append(box);}catch(e){}};
})();
/* v311 片尾名單（滾動字幕／跑馬燈，像 Premiere 的「捲動／橫向捲動」標題）：素材是透明小圖「片尾名單.png」（做法跟 v240 圖卡一樣，存檔、復原、拖曳、剪短都照一般圖片片段），
   片段多 c.cred={txt,mode roll/crawl,fs 字級（畫面短邊 1080 為準）,col 文字色,col2 職稱色,bg 底色透明度 0-1,so 從畫面外開始,eo 捲到畫面外結束,al center/split,ease 頭尾慢,lh 行高}。
   名單一行一筆：「職稱｜名字」或「職稱:名字」＝左右兩欄（al split）或上下兩行（center），「# 標題」＝大字標題，空白行＝空一段。
   捲動速度＝片段長度決定（拉長片段＝捲慢），layout() 算好每行位置後每格只畫看得到的行。 */
const CRED_NAME='片尾名單.png';
const isCredClip=c=>!!c&&!!c.cred&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).name===CRED_NAME;
(function(){
  const FAM='"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif';
  const DEF={mode:'roll',fs:44,col:'#ffffff',col2:'#ffffffaa',bg:0,so:true,eo:true,al:'split',ease:false,lh:1.5,
    txt:'# 製作團隊\n導演｜王小明\n攝影｜李大華\n剪輯｜陳美玲\n調色｜林子豪\n\n# 演出\n主持人｜張雅婷\n來賓｜黃志明\n\n# 特別感謝\nRiDEA 芮點\n\n謝謝收看'};
  let buf=null,LC=new Map();
  function parse(txt){return String(txt||'').split(/\r?\n/).map(s=>s.replace(/\s+$/,'')).map(s=>{if(!s.trim())return{k:'gap'};if(/^#\s*/.test(s))return{k:'h',t:s.replace(/^#\s*/,'')};const m=s.match(/^(.*?)\s*[｜|:：]\s*(.+)$/);if(m&&m[1].trim())return{k:'pair',a:m[1].trim(),b:m[2].trim()};return{k:'line',t:s.trim()};});}
  /* 直的：每行的 y（從 0 開始）和總高；橫的：一整串的寬 */
  function layout(g,W,H,x){const key=JSON.stringify(g)+'|'+W+'x'+H;if(LC.has(key))return LC.get(key);const u=Math.min(W,H)/1080,fs=g.fs*u,lh=fs*g.lh,rows=parse(g.txt),out=[];let y=0;
    if(g.mode==='crawl'){const parts=rows.filter(r=>r.k!=='gap').map(r=>r.k==='pair'?r.a+'　'+r.b:r.t);x.font=`700 ${fs}px ${FAM}`;const s=parts.join('　　•　　');const r={k:'crawl',s,w:x.measureText(s).width,fs,u};LC.set(key,r);return r;}
    rows.forEach((r,i)=>{if(r.k==='gap'){y+=lh*.8;return;}if(r.k==='h'){if(i>0&&rows[i-1].k!=='gap')y+=lh*.4;out.push({...r,y,fs:fs*1.35});y+=fs*1.35*g.lh+lh*.15;return;}
      if(r.k==='pair'&&g.al!=='split'){out.push({k:'line',t:r.a,y,fs:fs*.72,c2:true});y+=fs*.72*g.lh;out.push({k:'line',t:r.b,y,fs});y+=lh+fs*.25;return;}
      out.push({...r,y,fs});y+=lh;});
    const res={k:'roll',rows:out,h:y,fs,u};if(LC.size>40)LC.clear();LC.set(key,res);return res;}
  function credDraw(c,lt){const W=P.w,H=P.h;if(!buf)buf=document.createElement('canvas');if(buf.width!==W||buf.height!==H){buf.width=W;buf.height=H;}const x=buf.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);
    const g={...DEF,...c.cred},D=Math.max(.1,c.dur);let p=Math.max(0,Math.min(1,lt/D));if(g.ease)p=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
    if(g.bg>0){x.fillStyle=`rgba(0,0,0,${Math.min(1,g.bg)})`;x.fillRect(0,0,W,H);}
    const L=layout(g,W,H,x),safe=Math.min(W,H)*.08;x.textBaseline='top';
    if(L.k==='crawl'){const y=H-safe-L.fs*1.6,a=g.so?W:safe,b=g.eo?-L.w:W-safe-L.w,X=a+(b-a)*p;if(g.bg<=0){x.fillStyle='rgba(0,0,0,.45)';x.fillRect(0,y-L.fs*.35,W,L.fs*1.7);}x.font=`700 ${L.fs}px ${FAM}`;x.fillStyle=g.col;x.textAlign='left';x.fillText(L.s,X,y);return buf;}
    const a=g.so?H:safe,b=g.eo?-L.h:H-safe-L.h,Y=a+(b-a)*p,cx=W/2,gap=L.fs*.6;
    for(const r of L.rows){const y=Y+r.y;if(y>H||y+r.fs*1.4<0)continue;
      if(r.k==='h'){x.font=`800 ${r.fs}px ${FAM}`;x.fillStyle=g.col;x.textAlign='center';x.fillText(r.t,cx,y);}
      else if(r.k==='pair'){x.font=`500 ${r.fs*.85}px ${FAM}`;x.fillStyle=g.col2;x.textAlign='right';x.fillText(r.a,cx-gap,y+r.fs*.1);x.font=`700 ${r.fs}px ${FAM}`;x.fillStyle=g.col;x.textAlign='left';x.fillText(r.b,cx+gap,y);}
      else{x.font=`${r.c2?500:700} ${r.fs}px ${FAM}`;x.fillStyle=r.c2?g.col2:g.col;x.textAlign='center';x.fillText(r.t,cx,y);}}
    return buf;}
  const _dv=drawVisual;drawVisual=function(c,sp){if(!isCredClip(c))return _dv.apply(this,arguments);const lt=P.t-c.start;if(lt<0||lt>c.dur)return;const src=credDraw(c,lt);const keep=c.fit;c.fit='cover';try{renderClip(ctx,P.w,P.h,c,src,P.w,P.h,P.t,sp);}finally{c.fit=keep;}};
  async function mkFile(){const c=document.createElement('canvas');c.width=16;c.height=9;const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],CRED_NAME,{type:'image/png'});}
  function norm(g,a){if(a.text!=null)g.txt=String(a.text).slice(0,20000);if(a.mode!=null){if(!/^(roll|crawl)$/.test(a.mode))throw new Error('mode 要是 roll（往上捲）或 crawl（橫向跑馬燈）');g.mode=a.mode;}
    if(a.size!=null)g.fs=numv(a.size,12,200,g.fs);if(a.color)g.col=hexOk(a.color,g.col);if(a.color2)g.col2=/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(a.color2)?a.color2:g.col2;
    if(a.bg!=null)g.bg=numv(+a.bg>1?a.bg/100:a.bg,0,1,0);if(a.startOff!=null)g.so=!!a.startOff;if(a.endOff!=null)g.eo=!!a.endOff;if(a.align!=null){if(!/^(center|split)$/.test(a.align))throw new Error('align 要是 center 或 split');g.al=a.align;}
    if(a.ease!=null)g.ease=!!a.ease;if(a.lineHeight!=null)g.lh=numv(a.lineHeight,1,3,1.5);return g;}
  /* 每秒捲幾行（給介面看速度）*/
  function speed(c){const g={...DEF,...c.cred},x=document.createElement('canvas').getContext('2d'),L=layout(g,P.w,P.h,x),safe=Math.min(P.w,P.h)*.08;
    if(L.k==='crawl'){const d=(g.so?P.w:safe)-(g.eo?-L.w:P.w-safe-L.w);return{px:Math.round(d/c.dur),unit:'像素／秒',readable:d/c.dur<Math.min(P.w,P.h)*.6};}
    const d=(g.so?P.h:safe)-(g.eo?-L.h:P.h-safe-L.h);return{px:Math.round(d/c.dur),lines:+(d/c.dur/(L.fs*g.lh)).toFixed(1),unit:'像素／秒',readable:d/c.dur/(L.fs*g.lh)<=2.6};}
  async function add(a){a=a||{};const mode=a.mode||'roll',g=norm({...DEF,mode},a);const end=total();
    const at=a.at!=null?numv(a.at,0,7200,P.t):end;let d=a.dur!=null?numv(a.dur,1,3600,10):0;
    if(!d){const x=document.createElement('canvas').getContext('2d'),L=layout(g,P.w,P.h,x);d=L.k==='crawl'?Math.max(6,Math.round((P.w+L.w)/(Math.min(P.w,P.h)*.35))):Math.max(6,Math.round((P.h+L.h)/(L.fs*g.lh*1.6)));}
    let m=P.media.find(x=>x.name===CRED_NAME&&x.kind==='image'&&!x.missing);if(!m){await importMedia([await mkFile()]);m=P.media.filter(x=>x.name===CRED_NAME&&x.kind==='image').pop();}if(!m)throw new Error('片尾名單做不出來');
    const free=t=>!P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3);
    /* 片尾（放在最後）預設接在影片 1；中途跑馬燈放在上面空的軌道 */
    let tr=null;if(a.track){tr=TRACKS.find(t=>t.id===a.track||t.name===a.track);if(!tr||tr.kind!=='v')throw new Error('track 要是影片軌');}
    else{const up=vTracksUp().map(id=>TRACKS.find(t=>t.id===id.id||t.id===id)).filter(Boolean);if(at>=end-1e-3&&mode==='roll'){tr=up.find(t=>t.kind==='v'&&!t.lock);}else{const used=up.filter(t=>P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<at+d&&c.start+c.dur>at));const top=used.length?Math.max(...used.map(t=>up.indexOf(t))):-1;tr=up.slice(top+1).find(t=>t.kind==='v'&&!t.lock&&free(t));}
      if(!tr||!free(tr))tr=addTrack('v');}
    const c=mkClip(m,tr.id,at);c.dur=d;c.fit='cover';c.inT='none';c.outT='none';c.cred=g;if(mode==="roll"&&at>=end-1e-3&&g.bg<=0&&tr===vTracksUp()[0])c.cred.bg=1;
    P.clips.push(c);P.sel=c.id;P.noWelcome=true;P._lbl='加片尾名單';commit();buildTL&&buildTL();buildProps&&buildProps();return{clip:c.id,dur:d,track:tr.id,speed:speed(c)};}
  function set(c,a){if(!isCredClip(c))throw new Error('要選一段片尾名單');const g=norm({...DEF,...c.cred},a);if(a.dur!=null){c.dur=numv(a.dur,1,3600,c.dur);}c.cred=g;return{speed:speed(c)};}
  function selC(){return P.clips.find(c=>c.id===P.sel);}
  window.prCredits={add,set,credDraw,speed,parse};
  reg('credits.add','加片尾名單（往上捲）或跑馬燈（橫向）','text（一行一筆：「職稱｜名字」、「# 標題」、空白行）, mode（roll／crawl）, at（不給＝接在最後）, dur（不給＝照長度自動）, size, color, color2（職稱色）, bg（底色 0-1）, startOff, endOff, align（split 左右兩欄／center 上下）, ease, lineHeight, track',async a=>({nocommit:true,result:await add(a)}));
  reg('credits.set','改片尾名單的字、速度（dur）、樣式','clip（不給＝選取的）＋同 credits.add',a=>{const c=a.clip?P.clips.find(x=>x.id===+a.clip):selC();const r=set(c,a);P._lbl='改片尾名單';return r;});
  reg('credits.speed','看片尾名單捲動速度（每秒幾行，太快會提醒）','clip',a=>({nocommit:true,result:speed(a.clip?P.clips.find(x=>x.id===+a.clip):selC())}));
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=selC();if(!isCredClip(c))return;const B=$('#props'),h=B.querySelector('h4');if(h)h.textContent=c.cred.mode==='crawl'?'跑馬燈':'片尾名單';const bn=$('#bNest');if(bn)bn.remove();
    const g={...DEF,...c.cred},box=el('div','credBox');box.style.cssText='margin:4px 0 10px;display:grid;gap:6px';
    const tip=el('div');tip.style.cssText='font-size:11px;opacity:.7';tip.textContent='一行一筆。「導演｜王小明」＝職稱和名字，「# 演出」＝標題，空一行＝空一段。片段拉長＝捲得慢。';
    const ta=document.createElement('textarea');ta.id='credTxt';ta.value=g.txt;ta.rows=8;ta.style.cssText='width:100%;resize:vertical;font-size:12px';
    let tm=null;ta.oninput=()=>{c.cred={...c.cred,txt:ta.value};clearTimeout(tm);tm=setTimeout(()=>{P._lbl='改片尾名單';commit();sp.textContent=spTxt();},500);};
    const row=(lab,node)=>{const r=el('div');r.style.cssText='display:flex;align-items:center;gap:6px;font-size:12px';r.append(el('span','',lab),node);return r;};
    const selN=(id,opts,v,fn)=>{const s=document.createElement('select');s.id=id;opts.forEach(([k,t])=>{const o=document.createElement('option');o.value=k;o.textContent=t;if(k===v)o.selected=true;s.append(o);});s.onchange=()=>{try{fn(s.value);commit();buildProps();}catch(e){toast(e.message);}};return s;};
    const ch=(id,lab,v,k)=>{const l=document.createElement('label');l.className='chk';l.style.fontSize='12px';const i=document.createElement('input');i.type='checkbox';i.id=id;i.checked=!!v;i.onchange=()=>{set(c,{[k]:i.checked});commit();buildProps();};l.append(i,' '+lab);return l;};
    const num=(id,v,lo,hi,st,k)=>{const i=document.createElement('input');i.type='number';i.id=id;i.min=lo;i.max=hi;i.step=st;i.value=v;i.style.width='64px';i.onchange=()=>{try{set(c,{[k]:+i.value});commit();buildProps();}catch(e){toast(e.message);}};return i;};
    const col=(id,v,k)=>{const i=document.createElement('input');i.type='color';i.id=id;i.value=v.slice(0,7);i.onchange=()=>{set(c,{[k]:i.value});commit();};return i;};
    const spTxt=()=>{const s=speed(c);return s.lines!=null?`速度：每秒約 ${s.lines} 行${s.readable?'':'（太快了，觀眾來不及看，把片段拉長）'}`:`速度：每秒 ${s.px} 像素${s.readable?'':'（太快了，把片段拉長）'}`;};
    const sp=el('div');sp.id='credSpeed';sp.style.cssText='font-size:11px;opacity:.8';sp.textContent=spTxt();if(!speed(c).readable)sp.style.color='#ffb020';
    box.append(tip,ta,row('方式',selN('credMode',[['roll','往上捲（片尾名單）'],['crawl','橫向跑馬燈']],g.mode,v=>set(c,{mode:v}))),
      row('排法',selN('credAl',[['split','職稱｜名字 左右兩欄'],['center','職稱在上、名字在下置中']],g.al,v=>set(c,{align:v}))),
      row('字級',num('credFs',g.fs,12,200,2,'size')),row('長度（秒）',num('credDur',+c.dur.toFixed(1),1,3600,.5,'dur')),
      row('文字色',col('credCol',g.col,'color')),row('職稱色',col('credCol2',g.col2,'color2')),
      row('黑色底',selN('credBg',[['0','沒有（疊在影片上）'],['0.5','半透明'],['1','全黑']],String(g.bg>=1?1:g.bg>0?.5:0),v=>set(c,{bg:+v}))),
      ch('credSo','從畫面外開始',g.so,'startOff'),ch('credEo','捲到畫面外結束',g.eo,'endOff'),ch('credEase','開頭結尾慢一點',g.ease,'ease'),sp);
    const first=B.querySelector('h4');if(first&&first.nextSibling)B.insertBefore(box,first.nextSibling);else B.append(box);};
  /* 時間軸按鈕 */
  const ref=$('#bGfx')||$('#bAdjL');if(ref){const b=el('button',ref.className,'片尾名單');b.id='bCred';b.title='片尾名單（往上捲）、跑馬燈（橫向）';b.onclick=async()=>{const r=await rabyChoose('加哪一種？',[['roll','片尾名單（接在最後，往上捲）'],['crawl','跑馬燈（在播放頭，橫向跑過下方）']]);if(!r)return;try{await add(r==='crawl'?{mode:'crawl',at:P.t,text:'今日特價：全館 8 折\n限時免運\n追蹤我們看更多'}:{});toast('已加好。右邊打名單，拉長片段＝捲得慢');}catch(e){toast(e.message);}};ref.after(b);}
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);if(!isCredClip(c))return;const lab=d.querySelector('.lab,.name,span');const t=(c.cred.mode==='crawl'?'⇠ 跑馬燈':'⇡ 片尾名單');if(d.firstChild&&d.firstChild.nodeType===3)d.firstChild.textContent=t;else if(lab)lab.textContent=t;d.style.backgroundImage='repeating-linear-gradient(135deg,#4a3a8a,#4a3a8a 6px,#3a2d70 6px,#3a2d70 12px)';});return r;};
})();

/* ===== v317 貼上屬性（像 Premiere 的「貼上屬性」：把一段的動態、不透明、調色、特效、轉場、速度、聲音、遮罩、關鍵影格選擇性貼到別段） ===== */
(function(){
  const G=[
    ['motion','位置、大小、旋轉、裁切',['x','y','scale','rot','flipH','fit','kb','cropL','cropR','cropT','cropB','mask','radius','border','borderColor'],'vt'],
    ['tstyle','字的樣式（字型、大小、顏色、外框、底色、逐字亮起）',['font','size','weight','color','stroke','strokeW','bgOn','bg','kara'],'t'],
    ['opacity','不透明度、混合模式',['op','blend'],'vt'],
    ['color','調色（亮度對比、色溫、色輪、LUT、只調某色、色相曲線、去背）',['f','lut','hsl','key','cm','hq','hc','vib'],'v'],
    ['fx','特效',['fx'],'v'],
    ['trans','進出場和淡入淡出',['inT','outT','fadeIn','fadeOut','anim','animOut','animD'],'vta'],
    ['speed','速度、倒轉、保持音調',['speed','rev','pitch'],'va'],
    ['audio','聲音（音量、聲音效果、變聲、降噪回音齒音、左右聲道、自動變小、人聲）',['vol','mute','aeq','dn','ac','vfx','pan','chm','duck','dlg','vk'],'va'],
    ['masks','遮罩、軌道遮罩',['msk','tmk'],'v'],
    ['kf','關鍵影格（動畫）',['kf','kfE','ek','ekn'],'vt']];
  let CLIP=null;const CLIP0=()=>CLIP;
  const deep=v=>v==null?v:JSON.parse(JSON.stringify(v));
  function copy(c){c=c||sel();if(!c)throw new Error('先選一段片段');const k=kindOf(c),d={};for(const[g,,keys]of G)for(const q of keys)if(c[q]!==undefined)d[q]=deep(c[q]);CLIP={k,d,dur:c.dur,from:c.id,name:(mediaOf(c)||{}).name||c.text||'片段'};return{kind:k,keys:Object.keys(d).length};}
  function targets(scope){const c=sel();if(scope==='all'||!c){if(!CLIP)return[];const want=CLIP.k;return P.clips.filter(x=>x.id!==CLIP.from&&!x.nest&&!trackLocked(x)&&(want==='t'?kindOf(x)==='t':kindOf(x)!=='t'));}
    if(scope==='track')return P.clips.filter(x=>x.track===c.track&&x.id!==CLIP.from&&!x.nest&&!trackLocked(x));return(window.prMulti&&prMulti.all().length>1?prMulti.all():[c]).filter(x=>x.id!==CLIP.from&&!trackLocked(x));}
  function paste(o){o=o||{};const CLIP=o.from||CLIP0();if(!CLIP)throw new Error('先在一段片段上「複製屬性」');const groups=o.groups&&o.groups.length?o.groups:G.map(g=>g[0]);
    const list=o.clips?o.clips.map(id=>P.clips.find(c=>c.id===+id)).filter(Boolean):targets(o.scope||'sel');if(!list.length)throw new Error('沒有可以貼上的片段（選一段別的片段，或改成同一軌／全部）');
    let n=0,skip=0;for(const c of list){if(c.ramp&&groups.includes('speed')){skip++;}const k=kindOf(c);let did=false;
      for(const[g,,keys,ok]of G){if(!groups.includes(g))continue;if(!ok.includes(k))continue;if(g==='speed'&&(c.ramp||c.vr||c.remix||k==='t'))continue;if((g==='audio'||g==='speed')&&k==='t')continue;
        if(g==='speed'&&CLIP.d.speed&&c.speed!==CLIP.d.speed){const span=c.dur*(c.speed||1);c.dur=Math.max(.1,span/CLIP.d.speed);}
        for(const q of keys){if(k==='t'&&(q==='size')&&CLIP.k!=='t')continue;if(CLIP.k==='t'&&k!=='t'&&q==='size')continue;
          if(CLIP.d[q]===undefined){if(q in c&&!['x','y','scale','rot','op','vol','speed','fit','inT','outT','fadeIn','fadeOut','mute','flipH','kb'].includes(q))delete c[q];continue;}
          let v=deep(CLIP.d[q]);if(o.stretch&&CLIP.dur>0&&Array.isArray(v)&&/^(kf|vk)$/.test(q)){const z=c.dur/CLIP.dur;if(q==='kf')v=v.map(f=>({...f,t:+(f.t*z).toFixed(3)}));}if(q==='kf'&&Array.isArray(v))v=v.filter(f=>f.t<=c.dur+1e-6);if(q==='kf'&&!v.length)continue;if(q==='vk'&&k!==CLIP.k)continue;c[q]=v;did=true;}}
      if(did)n++;}
    for(const c of list)if(groups.includes('audio')&&CLIP.k!=='t')dropEl(c.id);P._lbl=o.label||'貼上屬性';commit();if(typeof buildTL==='function'){window.__tlForce=1;buildTL();}return{pasted:n,clips:list.length,groups,skippedRamp:skip};}
  function dlg(){if(!CLIP)return toast('先選一段片段按「複製屬性」（Ctrl+Alt+C）');const d=el('dialog','paDlg');const last=JSON.parse(localStorage.getItem('raby_pr_paste')||'null');
    d.innerHTML=`<h3>貼上屬性</h3><p class="hint">從「${String(CLIP.name).replace(/[<>&]/g,'')}」貼上勾選的設定（原本的那些設定會被取代）</p>`+G.map(([g,t])=>`<label class="chk" style="display:block;margin:4px 0"><input type="checkbox" data-g="${g}" ${(!last||last.includes(g))?'checked':''}> ${t}</label>`).join('')+
      `<div class="row" style="margin-top:8px"><label>貼到</label><select id="paScope"><option value="sel">選取的片段</option><option value="track">同一軌全部片段</option><option value="all">全部同類片段（${CLIP.k==='t'?'字幕':'影片、圖片、聲音'}）</option></select></div>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px"><button id="paNo">取消</button><button id="paOk" class="pri">貼上</button></div>`;
    document.body.append(d);d.showModal();d.querySelector('#paNo').onclick=()=>d.remove();
    d.querySelector('#paOk').onclick=()=>{const gs=[...d.querySelectorAll('input[data-g]')].filter(i=>i.checked).map(i=>i.dataset.g);localStorage.setItem('raby_pr_paste',JSON.stringify(gs));try{const r=paste({groups:gs,scope:d.querySelector('#paScope').value});toast(`已貼到 ${r.pasted} 段片段`);}catch(e){toast(e.message);}d.remove();};
    d.addEventListener('close',()=>d.remove());}
  const _bp=buildProps;
  buildProps=function(){const r=_bp.apply(this,arguments);const c=sel(),B=$('#props');if(!c||!B||B.querySelector('.paRow'))return r;const row=el('div','row paRow');row.style.cssText='gap:6px';
    const b1=el('button','','複製屬性');b1.title='記住這一段的位置、調色、特效、聲音…（Ctrl+Alt+C）';b1.onclick=()=>{const x=copy(c);toast('已複製這一段的屬性，選別段按「貼上屬性…」（Ctrl+Alt+V）');buildProps();};
    const b2=el('button','','貼上屬性…');b2.title='選要貼哪些設定（Ctrl+Alt+V）';b2.disabled=!CLIP;b2.onclick=dlg;row.append(b1,b2);const lk=()=>{const b=el('button','bLook','我的效果…');b.title='把這一段的調色、特效、聲音、字幕樣式存起來，或套用存過的';b.onclick=()=>prLook.open();return b;};row.append(lk());{const fx=[...B.querySelectorAll('.psec')].find(s=>s.dataset.sec==='特效');if(fx){const q=fx.querySelector('h4');const w=el('div','row');w.append(lk());q.after(w);}}B.prepend(row);return r;};
  addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||!e.altKey||e.shiftKey)return;const k=e.key.toLowerCase();if(k!=='c'&&k!=='v'&&e.code!=='KeyC'&&e.code!=='KeyV')return;if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)||document.querySelector('dialog[open]'))return;
    e.preventDefault();e.stopPropagation();if(e.code==='KeyC'||k==='c'){try{copy();toast('已複製這一段的屬性');buildProps();}catch(er){toast(er.message);}}else dlg();},true);
  window.prPasteAttr={G,copy,paste,groups:()=>G.map(g=>({id:g[0],name:g[1]})),get:()=>CLIP};
  reg('clip.copyAttributes','複製這一段的屬性（之後用「貼上屬性」貼到別段）','clip',a=>{const c=a&&a.clip!=null?P.clips.find(x=>x.id===+a.clip):sel();return{nocommit:true,result:copy(c)};});
  reg('clip.pasteAttributes','貼上屬性：把複製的設定選擇性貼到別段','groups（'+G.map(g=>g[0]).join('/')+'，不給＝全部）, scope（sel／track／all）, clips（片段 id 陣列）',a=>({nocommit:true,result:paste(a||{})}));
})();
/* v323 自動調色（像調色面板的「自動」、修圖軟體的「自動色彩」：一鍵把偏色、灰濛濛、太暗修好）：
   每段在中間 3 個時間點取原始畫面（寬 160），每個顏色各自找 0.5%／99.5% 的亮暗端點拉開（色偏在亮部暗部會被拉掉，拉開最多約 3 倍免得雜訊爆出來），
   再用每色的中間調伽瑪讓「接近灰色的地方」三色一樣（白平衡），整體中間亮度往 0.45 靠（夜景這種本來就暗的最多亮 1.6 倍）。
   結果存在 f.lv={r:[黑,白,伽瑪],g,b}，用 SVG 濾鏡（先線性拉開再 gamma，color-interpolation-filters sRGB）放在所有調色的最前面，預覽和匯出一樣；
   原本的亮度、對比、色溫…滑桿不動，可以在上面再微調。強度 amount 照比例往原本拉。 */
(function(){
  window.prLevelsUrl=function(lv){if(!lv||!lv.r)return'';const key=['r','g','b'].map(k=>lv[k].map(v=>(+v).toFixed(3)).join('_')).join('_').replace(/[-.]/g,'x'),id='prl_'+key;
    if(!document.getElementById(id)){let svg=document.getElementById('prGradeDefs');if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id='prGradeDefs';svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.cssText='position:absolute;width:0;height:0';document.body.append(svg);}
      const NS='http://www.w3.org/2000/svg',f=document.createElementNS(NS,'filter');f.id=id;f.setAttribute('color-interpolation-filters','sRGB');const t1=document.createElementNS(NS,'feComponentTransfer'),t2=document.createElementNS(NS,'feComponentTransfer');
      for(const[k,F]of[['r','feFuncR'],['g','feFuncG'],['b','feFuncB']]){const[b0,w0,g0]=lv[k],sl=1/Math.max(.05,w0-b0);const a=document.createElementNS(NS,F);a.setAttribute('type','linear');a.setAttribute('slope',sl.toFixed(5));a.setAttribute('intercept',(-b0*sl).toFixed(5));t1.append(a);
        const g=document.createElementNS(NS,F);g.setAttribute('type','gamma');g.setAttribute('amplitude','1');g.setAttribute('exponent',(1/g0).toFixed(5));g.setAttribute('offset','0');t2.append(g);}
      f.append(t1,t2);svg.append(f);}return`url(#${id})`;};
  const ok=c=>c&&c.kind!=='text'&&c.kind!=='nest'&&c.f&&mediaOf(c)&&!mediaOf(c).missing&&['video','image'].includes(mediaOf(c).kind)&&!(window.isAdjClip&&isAdjClip(c))&&!(window.isGfxClip&&isGfxClip(c));
  async function grab(c){const m=mediaOf(c);let el;if(m.kind==='image'){el=new Image();el.src=m.url;await el.decode();}else{el=document.createElement('video');el.muted=true;el.playsInline=true;el.preload='auto';el.src=m.url;
      await new Promise((res,no)=>{el.onloadeddata=res;el.onerror=()=>no(new Error('讀不到這支影片'));setTimeout(()=>no(new Error('讀取影片太久')),20000);});}
    const sw=el.videoWidth||el.naturalWidth,sh=el.videoHeight||el.naturalHeight,W=160,H=Math.max(16,Math.round(160*sh/sw)),out=[];const n=m.kind==='image'?1:3;
    for(let i=0;i<n;i++){if(m.kind!=='image'){const t=c.start+c.dur*(i+.5)/n,st=srcAt(c,t);
        await new Promise(res=>{const t0=setTimeout(res,3000);el.onseeked=()=>{clearTimeout(t0);res();};el.currentTime=Math.max(0,Math.min((m.dur||1)-.02,st));});}
      const k=document.createElement('canvas');k.width=W;k.height=H;const x=k.getContext('2d',{willReadFrequently:true});x.drawImage(el,0,0,W,H);out.push(x.getImageData(0,0,W,H).data);}
    if(m.kind!=='image'){el.removeAttribute('src');el.load();}return out;}
  const pct=(h,n,p)=>{let s=0;const t=n*p;for(let i=0;i<256;i++){s+=h[i];if(s>=t)return i/255;}return 1;};
  function analyze(datas,o,amt){amt=amt==null?1:amt;const H=[new Float64Array(256),new Float64Array(256),new Float64Array(256)];let n=0;for(const d of datas)for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;H[0][d[i]]++;H[1][d[i+1]]++;H[2][d[i+2]]++;n++;}
    if(n<30)throw new Error('畫面太小沒辦法分析');const HY=new Float64Array(256);for(const d of datas)for(let i=0;i<d.length;i+=4)if(d[i+3]>=128)HY[Math.round(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2])]++;
    const yl=pct(HY,n,.01)*255,yh=pct(HY,n,.99)*255,dk=[0,0,0],lt=[0,0,0];let nd=0,nl=0;for(const d of datas)for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;const y=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];if(y<=yl+.5){dk[0]+=d[i];dk[1]+=d[i+1];dk[2]+=d[i+2];nd++;}if(y>=yh-.5){lt[0]+=d[i];lt[1]+=d[i+1];lt[2]+=d[i+2];nl++;}}
    const lim=(arr,cnt)=>{const m=arr.map(v=>v/Math.max(1,cnt)/255),av=(m[0]+m[1]+m[2])/3;return m.map(v=>Math.max(av-.12,Math.min(av+.12,v)));},DK=lim(dk,nd),LT=lim(lt,nl);
    const lv={};['r','g','b'].forEach((k,i)=>{let b=DK[i],w=LT[i];if(o.tone===false&&o.wb===false){b=0;w=1;}
      const span=w-b;if(span<.34){const m=(b+w)/2;b=Math.max(0,m-.17);w=Math.min(1,b+.34);b=w-.34;}lv[k]=[b*amt,1-(1-w)*amt,1];});
    const ap=(v,k)=>Math.pow(Math.max(0,Math.min(1,(v-lv[k][0])/(lv[k][1]-lv[k][0]))),1/lv[k][2]);
    // 中性的地方：拉開後彩度低、不太暗不太亮
    let sr=0,sg=0,sb=0,nn=0;const L=[];for(const d of datas)for(let i=0;i<d.length;i+=8){if(d[i+3]<128)continue;const r=ap(d[i]/255,'r'),g=ap(d[i+1]/255,'g'),b=ap(d[i+2]/255,'b'),mx=Math.max(r,g,b),mn=Math.min(r,g,b),y=.2126*r+.7152*g+.0722*b;L.push(y);
      if(mx-mn<.12&&y>.12&&y<.9){sr+=r;sg+=g;sb+=b;nn++;}}
    if(o.wb!==false&&nn>L.length*.03){const m=[sr/nn,sg/nn,sb/nn],gray=(m[0]+m[1]+m[2])/3;['r','g','b'].forEach((k,i)=>{lv[k][2]=Math.max(.6,Math.min(1.7,Math.log(Math.max(.02,gray))/Math.log(Math.max(.02,m[i]))));});}
    if(o.tone!==false){L.sort((a,b)=>a-b);const med=L[Math.floor(L.length/2)]||.45;const tgt=med<.2?Math.min(.45,med*1.6):.45;const gm=Math.pow(Math.max(.6,Math.min(1.8,Math.log(Math.max(.02,med))/Math.log(tgt))),amt);['r','g','b'].forEach(k=>{lv[k][2]=Math.max(.5,Math.min(2.4,lv[k][2]*gm));});}
    else['r','g','b'].forEach(k=>{if(o.wb===false)lv[k][2]=1;});
    if(o.tone===false)['r','g','b'].forEach(k=>{const avg=(lv.r[0]+lv.g[0]+lv.b[0])/3,avw=(lv.r[1]+lv.g[1]+lv.b[1])/3;lv[k][0]-=avg;lv[k][1]+=1-avw;});
    return{lv,neutral:nn/Math.max(1,L.length)};}
  function stat(datas,lv){const ap=lv?(v,k)=>Math.pow(Math.max(0,Math.min(1,(v-lv[k][0])/(lv[k][1]-lv[k][0]))),1/lv[k][2]):(v=>v);let sr=0,sg=0,sb=0,nn=0;const Y=[];
    for(const d of datas)for(let i=0;i<d.length;i+=8){const r=ap(d[i]/255,'r'),g=ap(d[i+1]/255,'g'),b=ap(d[i+2]/255,'b');const y=.2126*r+.7152*g+.0722*b;Y.push(y);const mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(mx-mn<.15&&y>.12&&y<.9){sr+=r;sg+=g;sb+=b;nn++;}}
    Y.sort((a,b)=>a-b);const q=p=>+(Y[Math.floor(Y.length*p)]*255).toFixed(0);return{median:q(.5),low:q(.02),high:q(.98),cast:nn?[(sr/nn-sg/nn)*255,(sb/nn-sg/nn)*255].map(v=>+v.toFixed(1)):[0,0]};}
  async function auto(c,o){o=o||{};if(!ok(c))throw new Error('先選一段影片或圖片');const D=await grab(c),amt=(o.amount==null?100:clamp(+o.amount,0,100))/100;const A=analyze(D,o,amt);
    const lv={};['r','g','b'].forEach(k=>{lv[k]=A.lv[k].map(v=>+v.toFixed(4));});
    const id=['r','g','b'].every(k=>Math.abs(lv[k][0])<.002&&Math.abs(lv[k][1]-1)<.002&&Math.abs(lv[k][2]-1)<.01);c.f={...c.f};if(id)delete c.f.lv;else c.f.lv=lv;
    return{before:stat(D,null),after:stat(D,id?null:lv),levels:c.f.lv||null,neutralShare:+A.neutral.toFixed(3)};}
  async function run(a){a=a||{};let list;if(a.all)list=P.clips.filter(ok);else if(Array.isArray(a.clips))list=a.clips.map(id=>P.clips.find(x=>x.id===+id)).filter(Boolean);else{const c=a.clip!=null?P.clips.find(x=>x.id===+a.clip):P.clips.find(x=>x.id===P.sel);list=c?[c]:[];}
    if(a.reset){list=list.filter(ok);if(!list.length)throw new Error('先選一段影片或圖片');list.forEach(c=>{c.f={...c.f};delete c.f.lv;});P._lbl='取消自動調色';commit();return{reset:list.length};}
    if(!list.length)throw new Error('先選一段影片或圖片');const res=[];for(const c of list){if(typeof trackLocked==='function'&&trackLocked(c))continue;if(!ok(c))continue;res.push({clip:c.id,...await auto(c,a)});}if(!res.length)throw new Error('選的片段不能自動調色（要是影片或圖片，軌道沒鎖）');P._lbl='自動調色';commit();return list.length===1?res[0]:{count:res.length,clips:res};}
  window.prAutoColor={auto,run};
  reg('clip.autoColor','自動調色：一鍵修偏色、灰濛濛、太暗（不動調色滑桿，可以在上面再微調）','clip（不給＝選取的）, clips（陣列）, all（true＝所有影片和圖片各自調）, amount（0-100 強度，預設 100）, wb（false＝不修偏色）, tone（false＝不調明暗）, reset（true＝取消）',a=>run(a));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!ok(c))return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const row=el('div','acRow');row.style.cssText='display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0';const st=+(localStorage.getItem('raby_pr_acamt')||100);
    const amt=el('select');amt.id='acAmt';[[100,'強度 100%'],[70,'強度 70%'],[50,'強度 50%']].forEach(([v,t])=>amt.append(new Option(t,v)));amt.value=String(st);amt.onchange=()=>localStorage.setItem('raby_pr_acamt',amt.value);
    const go=(all)=>async()=>{const b=all?b2:b1;b.disabled=true;const t0=b.textContent;b.textContent='分析中…';try{const r=await run(all?{all:true,amount:+amt.value}:{clip:c.id,amount:+amt.value});toast(all?'已自動調色 '+r.count+' 段':'已自動調色，可以再用下面的滑桿微調');}catch(e){toast(e.message);}finally{b.disabled=false;b.textContent=t0;}};
    const b1=uiBtn(c.f.lv?'重新自動調色':'自動調色',go(false),'一鍵修偏色、灰濛濛、太暗');b1.id='bAutoColor';const b2=uiBtn('全部影片各自自動',go(true),'每段各自分析');b2.id='bAutoColorAll';row.append(b1,amt,b2);
    if(c.f.lv){const b3=uiBtn('取消自動',()=>{run({clip:c.id,reset:true}).catch(e=>toast(e.message));},'拿掉自動調色');b3.id='bAutoColorOff';row.append(b3);}
    const h=sec.querySelector('h4');sec.insertBefore(row,h?h.nextSibling:sec.firstChild);};
})();
/* v329 逐字亮起字幕（卡拉 OK／短影音逐字字幕，學剪映、Premiere 字幕的做法，樣式自己配）：
   c.kara={m:'fill'|'word'|'box',col 亮起顏色,r 用片段多少比例跑完（預設 .92）}。
   做法：包在 drawText 最外層，畫的時候暫時接手 X.fillText：字的顏色那一筆照常畫，再把「已經念到的那部分」用亮起顏色剪一塊疊上去，
   所以進出場動畫、打字機、位置大小都照用。時間照字數平均分（中文一字一格、英文一個字照長度），不是聽聲音對時間。 */
(function(){
  const CJK=/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF]/;
  function units(s){const u=[];let i=0;while(i<s.length){const ch=s[i];if(/[A-Za-z0-9'’]/.test(ch)){let j=i;while(j<s.length&&/[A-Za-z0-9'’\-.,!?]/.test(s[j]))j++;u.push({a:i,b:j,w:.3+(j-i)*.45});i=j;}else if(/\s/.test(ch)){u.push({a:i,b:i+1,w:0});i++;}else{u.push({a:i,b:i+1,w:CJK.test(ch)&&!/[，。、！？：；「」『』（）]/.test(ch)?1:.25});i++;}}return u;}
  function total(c){return String(c.text).split('\n').reduce((s,l)=>s+units(l).reduce((q,x)=>q+x.w,0),0);}
  const MODES=[['none','不要'],['fill','念到的地方變色'],['word','只有現在這個字變色'],['box','現在這個字加色塊']];
  const PRE=[['黃色',{m:'fill',col:'#ffe600'}],['粉紅',{m:'fill',col:'#ff4fa3'}],['綠色逐字',{m:'word',col:'#3dff7a'}],['色塊',{m:'box',col:'#ff2d55'}]];
  const norm=(()=>{let cx;return v=>{cx=cx||document.createElement('canvas').getContext('2d');cx.fillStyle='#000';cx.fillStyle=v;return cx.fillStyle;};})();
  const _dt=drawText;drawText=function(c,X,TT){
    if(!c||!c.kara||!c.kara.m||c.kara.m==='none')return _dt.apply(this,arguments);
    const XX=X&&X.save?X:ctx,t=typeof TT==='number'?TT:P.t,k=c.kara,N=total(c);if(!N)return _dt.apply(this,arguments);
    const p=clamp((t-c.start)/Math.max(.1,c.dur*(k.r||.92)),0,1),pos=p*N;/* pos＝念到第幾「格」（加權） */
    const base=norm(c.color),hc=k.col||'#ffe600',orig=XX.fillText;let used=0;
    XX.fillText=function(s,x,y,mw){orig.call(this,s,x,y,mw);if(this.fillStyle!==base&&!this.__rich)return;
      const us=units(String(s)),al=this.textAlign,W=this.measureText(s).width,L=al==='center'?x-W/2:al==='right'||al==='end'?x-W:x,me=q=>this.measureText(String(s).slice(0,q)).width;
      const fh=parseFloat(this.font.match(/(\d+(\.\d+)?)px/)?.[1]||40);
      let acc=used;for(const u of us){const a0=acc,a1=acc+u.w;acc=a1;if(!u.w)continue;
        const x0=L+me(u.a),x1=L+me(u.b);
        if(k.m==='fill'){if(pos<=a0)break;const f=clamp((pos-a0)/u.w,0,1);this.save();this.beginPath();this.rect(x0-1,y-fh,(x1-x0)*f+(f>=1?1:0),fh*2);this.clip();const fs=this.fillStyle;this.fillStyle=hc;orig.call(this,s,x,y,mw);this.fillStyle=fs;this.restore();}
        else if(pos>=a0&&pos<a1){this.save();const fs=this.fillStyle;
          if(k.m==='box'){const pd=fh*.12;this.globalAlpha*=.9;this.fillStyle=hc;this.beginPath();this.roundRect(x0-pd,y-fh*.62,x1-x0+pd*2,fh*1.24,fh*.18);this.fill();this.globalAlpha/=.9;this.beginPath();this.rect(x0,y-fh,x1-x0,fh*2);this.clip();this.fillStyle=k.tc||'#ffffff';}
          else{this.beginPath();this.rect(x0-1,y-fh,x1-x0+2,fh*2);this.clip();this.fillStyle=hc;}
          orig.call(this,s,x,y,mw);this.fillStyle=fs;this.restore();}}
      used+=us.reduce((q,x)=>q+x.w,0);};
    try{return _dt.apply(this,arguments);}finally{XX.fillText=orig;}};
  function setK(c,a){if(a.off||a.mode==='none'){delete c.kara;return;}const pr=a.preset!=null?PRE.find(x=>x[0]===a.preset):null;if(a.preset!=null&&!pr)throw new Error('沒有這個樣式：'+a.preset+'（有：'+PRE.map(x=>x[0]).join('、')+'）');
    const k=Object.assign({m:'fill',col:'#ffe600',r:.92},c.kara||{},pr?pr[1]:{});if(a.mode!=null){if(!MODES.some(x=>x[0]===a.mode))throw new Error('mode 只能是 fill、word、box、none');k.m=a.mode;}
    if(a.color)k.col=hexOk(a.color,k.col);if(a.textColor)k.tc=hexOk(a.textColor,k.tc||'#ffffff');if(a.ratio!=null)k.r=numv(a.ratio,.2,1,k.r);c.kara=k;}
  reg('text.karaoke','字幕逐字亮起（卡拉 OK）','clip, mode（fill 念到的變色／word 只有現在這個字／box 現在這個字加色塊／none 拿掉）, preset（'+PRE.map(x=>x[0]).join('、')+'）, color, textColor（box 時字的顏色）, ratio（用片段多少比例跑完，0.2-1）, toAll, off',a=>{
    const list=a.toAll?P.clips.filter(isCap):[cmdClip(a)];if(!list.length||list.some(c=>c.kind!=='text'))throw new Error('請選一段字幕');list.forEach(c=>setK(c,a));P._lbl=a.off||a.mode==='none'?'拿掉逐字亮起':'逐字亮起';commit();draw.ok=false;return{nocommit:true,result:{clips:list.length,kara:list[0].kara||null}};});
  window.prKaraoke={units,total};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!c||c.kind!=='text')return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^字幕/.test(s.dataset.sec||''))||$('#props');
    const w=el('div','karaBox');w.style.cssText='margin:6px 0;padding:6px;border:1px solid var(--line);border-radius:var(--r2,8px)';
    const h=el('div','hint','逐字亮起（卡拉 OK）：照字數平均分時間，不是聽聲音對時間；要對準講話請把字幕切短');h.style.cssText='font-size:11px;color:var(--mut);margin-bottom:4px';
    const g=el('div');g.style.cssText='display:flex;gap:4px;flex-wrap:wrap;margin-bottom:4px';
    PRE.forEach(([n,v])=>{const b=el('button','',n);b.style.cssText=`border-bottom:3px solid ${v.col}`;b.onclick=()=>{setK(c,{preset:n});P._lbl='逐字亮起';commit();buildProps();seek(c.start);if(!P.playing)play();setTimeout(()=>{if(P.playing&&P.t>=c.start+c.dur-.05)pause();},c.dur*1000+300);};g.append(b);});
    const sm=uiSelect(()=>c.kara?c.kara.m:'none',v=>{if(v==='none')delete c.kara;else c.kara=Object.assign({col:'#ffe600',r:.92},c.kara||{},{m:v});P._lbl='逐字亮起';},MODES);sm.id='karaMode';
    w.append(h,g,uiRow('方式',sm));
    if(c.kara){const cc=uiColor(()=>c.kara.col||'#ffe600',v=>{c.kara=Object.assign({},c.kara,{col:v});draw.ok=false;});cc.id='karaCol';
      const rr=uiRange(()=>Math.round((c.kara.r||.92)*100),v=>{c.kara=Object.assign({},c.kara,{r:v/100});draw.ok=false;},20,100,1);
      const all=uiBtn('套到全部字幕',()=>{const k=c.kara;P.clips.filter(isCap).forEach(x=>x.kara=Object.assign({},k));P._lbl='逐字亮起';commit();toast('全部字幕都會逐字亮起');},'所有字幕用一樣的設定');all.id='bKaraAll';
      w.append(uiRow('亮起顏色',cc),uiRow('跑完 %',rr),all);}
    const tg=sec.querySelector('.tplGrid');if(tg&&tg.parentNode&&tg.parentNode!==sec)tg.parentNode.after(w);else sec.append(w);refreshProps();};
  /* 新字幕跟著上一句 */
  const _at=addText;addText=function(){const base=P.clips.filter(isCap).pop(),c=_at.apply(this,arguments);if(base&&c&&base.kara)c.kara=Object.assign({},base.kara);return c;};
})();
/* v335 匯出畫面（像剪輯軟體的「匯出影格」＋分鏡表）：
   `grab(t,k)`：暫時設 exporting（完整畫質、有預覽小檔時改用原檔）→ 跳到 t、等影片找好畫面（waitSeeks）→ draw → 複製畫布（照 k 縮放），做完回到原本的時間。
   這一格（PNG／JPG、原尺寸／一半／兩倍、可順便加到素材庫）、每個標記一張（ZIP，檔名＝時間＋標記名）、每 N 秒一張（ZIP）、分鏡表（一張圖：格子＋時間碼）。
   截圖按鈕 #bShot 和 Ctrl+Shift+E 打開選單。 */
(function(){
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const tc=t=>{const m=Math.floor(t/60),s=t-m*60;return String(m).padStart(2,'0')+'：'+s.toFixed(2).padStart(5,'0');};
  const fileTc=t=>{const m=Math.floor(t/60),s=Math.floor(t-m*60),f=Math.round((t%1)*100);return String(m).padStart(2,'0')+'m'+String(s).padStart(2,'0')+'s'+String(f).padStart(2,'0');};
  let busy=false;
  async function grabMany(ts,k){if(busy)throw new Error('正在匯出畫面，請等一下');if(P.playing&&typeof pause==='function')pause();busy=true;const t0=P.t,ex={cancel:false,still:true},px=P.media.some(m=>m.proxy);
    exporting=ex;if(px)origOn();const out=[];try{for(const t of ts){P.t=Math.max(0,Math.min(t,Math.max(0,total()-.001)));sync();await waitSeeks();await sleep(0);sync();await waitSeeks();draw();
      const w=Math.max(1,Math.round(P.w*k)),h=Math.max(1,Math.round(P.h*k)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cv,0,0,w,h);out.push({t:P.t,c});}}
    finally{if(exporting===ex)exporting=null;if(px)origOff();busy=false;P.t=t0;sync();await waitSeeks();draw();}return out;}
  const toBlob=(c,fmt)=>new Promise(r=>c.toBlob(r,fmt==='jpg'?'image/jpeg':'image/png',.92));
  const baseName=()=>(($('#eName')&&$('#eName').value)||'raby-pr').replace(/[\\/:*?"<>|]/g,'_');
  async function frame(a){a=a||{};const fmt=a.format==='jpg'?'jpg':'png',k=Math.max(.1,Math.min(+a.scale||1,4)),t=a.at!=null?+a.at:P.t;if(!total())throw new Error('時間軸上還沒有東西');
    const [g]=await grabMany([t],k),blob=await toBlob(g.c,fmt),name=(a.name||baseName()+'-畫面-'+fileTc(g.t))+'.'+fmt;
    if(a.toBin){const f=new File([blob],name,{type:blob.type});await importMedia([f]);}if(!a.noDownload)download(blob,name);return{t:+g.t.toFixed(3),w:g.c.width,h:g.c.height,name,size:blob.size,toBin:!!a.toBin,blob:a.noDownload?blob:undefined};}
  function times(a){const T=total();if(!T)throw new Error('時間軸上還沒有東西');if(a.mode==='markers'){const m=(P.markers||[]).filter(x=>x.t<=T).sort((x,y)=>x.t-y.t);if(!m.length)throw new Error('還沒有標記（按 M 在播放頭加標記）');return m.map(x=>({t:x.t,name:x.name||''}));}
    const ev=Math.max(.25,+a.every||(T/12));const r=[];for(let t=Math.min(ev/2,T/2);t<T&&r.length<300;t+=ev)r.push({t,name:''});return r;}
  async function frames(a){a=a||{};const fmt=a.format==='jpg'?'jpg':'png',k=Math.max(.1,Math.min(+a.scale||1,4)),L=times(a);const gs=await grabMany(L.map(x=>x.t),k);const files=[],used={};
    for(let i=0;i<gs.length;i++){let n=String(i+1).padStart(3,'0')+'_'+fileTc(gs[i].t)+(L[i].name?'_'+L[i].name.replace(/[\\/:*?"<>|]/g,'_').slice(0,40):'');if(used[n])n+='-'+(++used[n]);else used[n]=1;files.push({name:n+'.'+fmt,blob:await toBlob(gs[i].c,fmt)});}
    let blob;if(files.length===1&&a.zip===false)blob=files[0].blob;else blob=await rabyZip(files);const name=(a.name||baseName()+(a.mode==='markers'?'-標記畫面':'-畫面'))+(files.length===1&&a.zip===false?'.'+fmt:'.zip');
    if(!a.noDownload)download(blob,name);return{count:files.length,times:gs.map(g=>+g.t.toFixed(2)),name,blob:a.noDownload?blob:undefined};}
  async function board(a){a=a||{};const L=times(a.mode==='markers'?a:{every:a.every}),cols=Math.max(1,Math.min(+a.cols||4,8)),cw=Math.max(120,Math.min(+a.width||360,960)),k=cw/P.w,gs=await grabMany(L.map(x=>x.t),k);
    const ch=Math.round(P.h*k),pad=16,lab=26,rows=Math.ceil(gs.length/cols),head=a.title===''?0:56,W=pad+cols*(cw+pad),H=head+pad+rows*(ch+lab+pad);if(W*H>60e6)throw new Error('太多張了，請把間隔拉大或減少欄數');
    const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle=a.bg||'#ffffff';x.fillRect(0,0,W,H);const dark=(a.bg||'#ffffff').toLowerCase()<'#888888';x.fillStyle=dark?'#fff':'#111';
    if(head){x.font='bold 24px system-ui,"Noto Sans TC",sans-serif';x.textBaseline='middle';x.fillText(a.title||baseName()+' 分鏡表',pad,head/2+6);x.font='14px system-ui,sans-serif';x.textAlign='right';x.fillText(`${gs.length} 格・總長 ${tc(total())}`,W-pad,head/2+6);x.textAlign='left';}
    gs.forEach((g,i)=>{const cx=pad+(i%cols)*(cw+pad),cy=head+pad+Math.floor(i/cols)*(ch+lab+pad);x.drawImage(g.c,cx,cy);x.strokeStyle=dark?'#444':'#ccc';x.lineWidth=1;x.strokeRect(cx+.5,cy+.5,cw-1,ch-1);
      x.fillStyle=dark?'#ddd':'#333';x.font='bold 13px ui-monospace,monospace';x.textBaseline='top';x.fillText(String(i+1).padStart(2,'0')+'  '+tc(g.t),cx,cy+ch+6);if(L[i].name){x.font='13px system-ui,"Noto Sans TC",sans-serif';x.textAlign='right';x.fillText(L[i].name.slice(0,24),cx+cw,cy+ch+6);x.textAlign='left';}});
    const fmt=a.format==='png'?'png':'jpg',blob=await toBlob(c,fmt),name=(a.name||baseName()+'-分鏡表')+'.'+fmt;if(!a.noDownload)download(blob,name);return{count:gs.length,w:W,h:H,name,blob:a.noDownload?blob:undefined};}
  async function menu(){const v=await rabyChoose('匯出畫面',[['png','這一格存 PNG','畫質最好、可透明背景以外的一般用途'],['jpg','這一格存 JPG','檔案小，給 YouTube 縮圖、LINE'],['bin','這一格加到素材庫','存成圖片片段，可以接著放到時間軸（例如片頭停格）'],['markers','每個標記各一張（ZIP）',(P.markers||[]).length+' 個標記'],['every','每隔幾秒一張（ZIP）'],['board','分鏡表（一張圖）','格子排好，標上時間碼，給客戶看']]);if(!v)return;
    try{if(v==='png'||v==='jpg'){const r=await frame({format:v});toast(`已匯出畫面 ${r.w}×${r.h}（${tc(r.t)}）`);}
      else if(v==='bin'){const r=await frame({format:'png',toBin:true,noDownload:true});toast('已加到素材庫：'+r.name);}
      else if(v==='markers'){const r=await frames({mode:'markers',format:'jpg'});toast(`已匯出 ${r.count} 張標記畫面（ZIP）`);}
      else if(v==='every'){const s=await rabyAsk('每隔幾秒一張？',String(Math.max(1,Math.round(total()/12))));if(s==null)return;const r=await frames({every:+s,format:'jpg'});toast(`已匯出 ${r.count} 張（ZIP）`);}
      else{const m=await rabyChoose('分鏡表怎麼取畫面？',[['every','平均取 12 格'],['every6','平均取 24 格'],['markers','每個標記一格']]);if(!m)return;const r=await board(m==='markers'?{mode:'markers'}:{every:total()/(m==='every'?12:24)});toast(`分鏡表已匯出：${r.count} 格、${r.w}×${r.h}`);}}catch(e){toast(e.message);}}
  const bs=$('#bShot');if(bs){bs.onclick=menu;bs.title='匯出畫面：這一格、每個標記、分鏡表（Ctrl+Shift+E）';}
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range')return;if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&(e.key||'').toLowerCase()==='e'){e.preventDefault();e.stopImmediatePropagation();menu();}},true);
  const strip=r=>{if(r&&r.blob)delete r.blob;return r;};
  reg('export.frame','匯出目前這一格（或指定時間）成圖片','at（秒，不給＝播放頭）, format（png／jpg）, scale（倍率）, toBin（true＝加到素材庫）, name, noDownload',async a=>({nocommit:true,result:strip(await frame(a||{}))}));
  reg('export.frames','一次匯出很多張畫面（ZIP）','mode（markers＝每個標記一張；不給＝每隔 every 秒一張）, every, format, scale, zip, name, noDownload',async a=>({nocommit:true,result:strip(await frames(a||{}))}));
  reg('export.storyboard','匯出分鏡表（一張圖，格子＋時間碼）','every（秒）或 mode markers, cols（欄數 1-8）, width（每格寬 px）, title（空白＝不要標題）, bg（底色）, format（jpg／png）, name, noDownload',async a=>({nocommit:true,result:strip(await board(a||{}))}));
  window.prFrames={frame,frames,board,grabMany,menu};
})();
/* v341 匯出佇列（像轉檔佇列）：好幾個序列、不同尺寸格式排在一起，一次做完打包。 */
(function(){
  const Q=[];let qid=1,running=false;
  const BIT={low:4e6,high:8e6,veryhigh:14e6,max:24e6};
  const seqs=()=>window.prSeq?window.prSeq.all():[{id:P.seqCur||1,name:P.seqName||'序列 1',w:P.w,h:P.h}];
  function findSeq(v){const L=seqs();if(v==null||v==='')return L.find(s=>s.id===(P.seqCur||1))||L[0];const s=L.find(x=>x.id===+v||x.name===v);if(!s)throw new Error('沒有這個序列：'+v);return s;}
  function add(o){o=o||{};const s=findSeq(o.seq);const fmt=['mp4','wav','mp3'].includes(o.format)?o.format:'mp4';const sc=Math.max(.25,Math.min(1,+o.scale||1));
    const it={id:qid++,seq:s.id,seqName:s.name,format:fmt,fps:prFps.LIST.includes(+o.fps)?+o.fps:+prFps.name(),quality:BIT[o.quality]?o.quality:'high',scale:sc,range:o.range==='io'?'io':'all',name:String(o.name||(s.name+(sc<1?'-'+Math.round(sc*100)+'%':''))).replace(/[\\/:*?"<>|]/g,'_').slice(0,60)};
    Q.push(it);ui();return {...it};}
  function remove(id){const i=Q.findIndex(x=>x.id===+id);if(i<0)throw new Error('佇列裡沒有這一項');Q.splice(i,1);ui();return Q.length;}
  const ev=v=>Math.max(2,Math.round(v/2)*2);
  async function encodeCur(it,onP){if(!total())throw new Error('「'+it.seqName+'」時間軸上沒有片段');if(P.clips.some(c=>c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{missing:true}).missing))throw new Error('「'+it.seqName+'」有片段缺少素材檔');
    const ioSave=P.ioUse;if(it.range==='all')P.ioUse=false;
    try{const T=expLen(),R0=expR0();pause();P.sel=null;origOn();const ex={cancel:false,fast:true,fps0:P.fps,queue:true};exporting=ex;
      try{const audio=await expAudio();
        if(it.format==='mp3'){if(!audio)throw new Error('「'+it.seqName+'」沒有聲音');return{blob:await window.prAudioExport.toMp3(audio,{kbps:256,title:it.name}),ext:'mp3',sec:+T.toFixed(2)};}
        if(it.format==='wav'){if(!audio)throw new Error('「'+it.seqName+'」沒有聲音');return {blob:window.prAudioExport.wav(audio,16),ext:'wav',sec:+T.toFixed(2)};}
        const w=ev(P.w*it.scale),h=ev(P.h*it.scale),bit=BIT[it.quality]*(it.scale<1?Math.max(.35,it.scale*it.scale*1.4):1);
        const ck=await rabyFast.check(w,h,it.fps,bit,!!audio);if(ck.why)throw new Error('這台電腦不能快速匯出 MP4（'+ck.why+'）');
        let src=cv,sx=null;if(w!==cv.width||h!==cv.height){src=document.createElement('canvas');src.width=w;src.height=h;sx=src.getContext('2d');}
        const blob=await rabyFast.encode({canvas:src,w,h,fps:prFps.exact(it.fps),bitrate:bit,duration:T,audio,renderFrame:async(i,t)=>{P.t=t+R0;sync();await waitSeeks();draw();if(sx)sx.drawImage(cv,0,0,w,h);},cancelled:()=>ex.cancel,onProgress:onP});
        return {blob,ext:'mp4',sec:+T.toFixed(2),w,h};}
      finally{if(exporting===ex)exporting=null;origOff();}}
    finally{P.ioUse=ioSave;}}
  async function run(o){o=o||{};if(running)throw new Error('佇列正在匯出中');if(!Q.length)throw new Error('匯出佇列是空的');running=true;
    const cur=P.seqCur,out=[],fail=[],t0=performance.now();const mask=$('#expMask'),txt=$('#expTxt'),barI=$('#expBar')&&$('#expBar').firstElementChild;if(mask)mask.style.display='grid';
    const list=Q.slice().sort((a,b)=>(a.seq===cur?-1:0)-(b.seq===cur?-1:0)||a.seq-b.seq);
    try{for(let k=0;k<list.length;k++){const it=list[k];if(window.__qCancel)break;
        const show=f=>{if(barI)barI.style.width=((k+f)/list.length*100)+'%';if(txt)txt.textContent='佇列 '+(k+1)+'／'+list.length+'：'+it.name+'　'+Math.round(f*100)+'%';};show(0);
        try{if(window.prSeq&&it.seq!==P.seqCur)window.prSeq.switchTo(it.seq);const r=await encodeCur(it,show);let nm=it.name+'.'+r.ext,n=2;while(out.some(x=>x.name===nm))nm=it.name+'-'+(n++)+'.'+r.ext;out.push({name:nm,blob:r.blob,sec:r.sec,w:r.w,h:r.h});}
        catch(e){if(e.message==='cancel')break;fail.push({name:it.name,why:e.message});}}}
    finally{window.__qCancel=false;running=false;if(mask)mask.style.display='none';try{if(window.prSeq&&P.seqCur!==cur)window.prSeq.switchTo(cur);}catch(e){}P.t=0;sync();}
    if(out.length&&!o.noDownload){if(out.length>1&&o.zip!==false)download(await rabyZip(out.map(x=>({name:x.name,blob:x.blob}))),'匯出佇列-'+stamp()+'.zip');else out.forEach(x=>download(x.blob,x.name));}
    if(o.clear!==false)out.forEach(x=>{const i=Q.findIndex(q=>q.name+'.'+(q.format==='wav'||q.format==='mp3'?q.format:'mp4')===x.name);if(i>=0)Q.splice(i,1);});ui();
    window.__prQueueOut=out;const sec=((performance.now()-t0)/1000).toFixed(1);
    toast('匯出佇列完成：'+out.length+' 個檔'+(fail.length?'，'+fail.length+' 個失敗（'+fail.map(f=>f.name+'：'+f.why).join('；')+'）':'')+'，用了 '+sec+' 秒',fail.length?9000:undefined);
    return {done:out.map(({blob,...x})=>({...x,bytes:blob.size})),failed:fail,seconds:+sec};}
  /* 介面：匯出視窗多「加到佇列」「匯出佇列…」 */
  let pan=null;
  function ui(){const b=$('#bQueue');if(b)b.textContent='匯出佇列'+(Q.length?'（'+Q.length+'）':'')+'…';if(!pan||pan.hidden)return;const L=pan.querySelector('.qList');L.textContent='';
    if(!Q.length){L.innerHTML='<div class="hint" style="padding:8px">佇列是空的。選好序列、格式後按「＋ 加進去」。</div>';}
    Q.forEach(it=>{const r=el('div');r.style.cssText='display:flex;gap:6px;align-items:center;padding:4px 6px;border-bottom:1px solid var(--line,#333);font-size:12px';
      const s=seqs().find(x=>x.id===it.seq)||{w:0,h:0};const t=el('span');t.style.flex='1';t.textContent=it.name+'　'+(it.format==='wav'||it.format==='mp3'?'聲音 '+it.format.toUpperCase():'MP4 '+ev(s.w*it.scale)+'×'+ev(s.h*it.scale)+' '+it.fps+'fps')+(it.range==='io'?'　（入點到出點）':'');
      const x=el('button',null,'✕');x.title='從佇列拿掉';x.onclick=()=>remove(it.id);r.append(t,x);L.append(r);});
    pan.querySelector('#qGo').disabled=!Q.length;}
  function open(){if(!pan){pan=el('div');pan.className='qPan';pan.style.cssText='position:fixed;right:24px;top:80px;width:420px;z-index:60;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;box-shadow:0 12px 40px #0008;padding:10px';
      pan.innerHTML='<div style="display:flex;align-items:center;margin-bottom:6px"><b style="flex:1">匯出佇列（一次做好幾個版本）</b><button id="qClose">✕</button></div>'+
        '<div class="hint" style="margin-bottom:6px">把正片、直式短影音、純聲音排在一起，按一次全部做完打包成 ZIP。</div>'+
        '<div style="display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center;font-size:12px">'+
        '<label>序列</label><select id="qSeq"></select><label>格式</label><select id="qFmt"><option value="mp4">MP4 影片</option><option value="mp3">只有聲音（MP3）</option><option value="wav">只有聲音（WAV）</option></select>'+
        '<label>大小</label><select id="qSc"><option value="1">原尺寸</option><option value="0.5">一半（給客戶看片、傳訊息）</option><option value="0.25">四分之一（很小的預覽）</option></select>'+
        '<label>每秒格數</label><select id="qFps"><option>24</option><option>25</option><option selected>30</option><option>60</option></select>'+
        '<label>畫質</label><select id="qQ"><option value="low">一般</option><option value="high" selected>高</option><option value="veryhigh">很高</option><option value="max">最高</option></select>'+
        '<label>範圍</label><select id="qR"><option value="all">整段</option><option value="io">入點到出點（要先設）</option></select>'+
        '<label>檔名</label><input id="qName" placeholder="不填＝序列名字"></div>'+
        '<div style="margin:6px 0"><button id="qAdd">＋ 加進去</button> <button id="qAddAll">每個序列都加一個</button></div><div class="qList" style="max-height:220px;overflow:auto;border:1px solid var(--line,#333);border-radius:8px"></div>'+
        '<div style="margin-top:8px;display:flex;gap:6px;align-items:center"><label style="font-size:12px;flex:1"><input type="checkbox" id="qZip" checked> 打包成一個 ZIP</label><button class="pri" id="qGo">全部開始</button></div>';
      document.body.append(pan);pan.querySelector('#qClose').onclick=()=>{pan.hidden=true;};
      const opt=()=>({seq:+pan.querySelector('#qSeq').value,format:pan.querySelector('#qFmt').value,scale:+pan.querySelector('#qSc').value,fps:+pan.querySelector('#qFps').value,quality:pan.querySelector('#qQ').value,range:pan.querySelector('#qR').value,name:pan.querySelector('#qName').value.trim()||undefined});
      pan.querySelector('#qAdd').onclick=()=>{try{add(opt());pan.querySelector('#qName').value='';}catch(e){toast(e.message);}};
      pan.querySelector('#qAddAll').onclick=()=>{const o=opt();delete o.name;seqs().forEach(s=>add({...o,seq:s.id}));};
      pan.querySelector('#qGo').onclick=()=>{pan.hidden=true;run({zip:pan.querySelector('#qZip').checked}).catch(e=>toast(e.message));};}
    const sel=pan.querySelector('#qSeq');sel.textContent='';seqs().forEach(s=>{const o=el('option',null,s.name+'（'+s.w+'×'+s.h+'）');o.value=s.id;if(s.id===(P.seqCur||1))o.selected=true;sel.append(o);});pan.hidden=false;ui();}
  const dlg=$('#dExp');if(dlg){const ft=dlg.querySelector('.foot');const b=el('button',null,'匯出佇列…');b.id='bQueue';b.title='好幾個序列、不同大小排在一起一次匯出';b.onclick=()=>{dlg.close();open();};ft.insertBefore(b,ft.firstChild);}
  const ec=$('#expCancel');if(ec)ec.addEventListener('click',()=>{if(running)window.__qCancel=true;});
  reg('queue.add','加到匯出佇列','seq（序列 id 或名字，不給＝目前）, format mp4/wav, scale 1/0.5/0.25, fps, quality low/high/veryhigh/max, range all/io, name',a=>({nocommit:true,result:add(a)}));
  reg('queue.remove','從匯出佇列拿掉','id',a=>({nocommit:true,result:remove(a.id)}));
  reg('queue.clear','清空匯出佇列','',()=>{Q.length=0;ui();return{nocommit:true,result:0};});
  reg('queue.list','列出匯出佇列','',()=>({nocommit:true,result:Q.map(x=>({...x}))}));
  reg('queue.run','開始匯出佇列（一個一個做，做完打包）','zip（預設 true）, noDownload, clear（做完拿掉，預設 true）',async a=>({nocommit:true,result:await run(a)}));
  reg('queue.open','打開匯出佇列視窗','',()=>{open();return{nocommit:true,result:true};});
  window.prQueue={add,remove,run,list:()=>Q.slice(),open};
})();
/* ---------- v347 素材庫整理：資料夾、搜尋、排序、改名、子片段 ----------
   素材 m.label（顯示的名字，原本的檔名 m.name 不動，重新連結素材照用）、m.bin（資料夾名稱）；P.bins＝資料夾清單（空的也留著）；
   子片段 P.subs=[{id,of 素材 id,in,out,name,bin}]：素材裡的一段，放到時間軸就是那個素材從 in 到 out 的片段（不是另外的檔案）。
   都存進專案檔、自動存檔（serialize 那行），不算在復原步驟裡（跟 Premiere 的素材庫一樣另外管）。 */
(function(){
  if(!P.bins)P.bins=[];if(!P.subs)P.subs=[];
  const V={q:'',folder:'',sort:localStorage.getItem('raby_pr_binsort')||'added'};
  const coll=new Intl.Collator('zh-Hant',{numeric:true,sensitivity:'base'});
  const nameOf=m=>m.label||m.name;
  const used=id=>P.clips.filter(c=>c.mid===id).length+((P.seqs||[]).reduce((a,s)=>a+(s.clips||[]).filter(c=>c.mid===id).length,0));
  const touch=()=>{try{window.__pr.auto.touch();}catch(e){}};
  const findM=v=>{if(v==null)return null;const m=P.media.find(x=>x.id===+v||x.name===v||x.label===v);if(!m)throw new Error('找不到素材：'+v);return m;};
  const findS=v=>{const s=P.subs.find(x=>x.id===v||x.name===v);if(!s)throw new Error('找不到子片段：'+v);return s;};
  let subDrag=null;
  /* 拖子片段到時間軸：drop 會用 mkClip 做片段，這裡換成子片段的範圍 */
  const _mk=mkClip;mkClip=function(m,track,start){const c=_mk.apply(this,arguments);if(subDrag&&subDrag.of===m.id){c.in=subDrag.in;c.dur=Math.max(.1,subDrag.out-subDrag.in);}return c;};
  function rowMatch(nm,bin,m){if(V.q&&!nm.toLowerCase().includes(V.q.toLowerCase()))return false;if(V.folder==='__none')return!bin;if(V.folder.startsWith('__bg:'))return!!m&&m.bgk===V.folder.slice(5);if(V.folder)return bin===V.folder;return true;}
  function sortKey(a,b){const by=V.sort;if(by==='name')return coll.compare(a.nm,b.nm);if(by==='kind')return(a.kind+'').localeCompare(b.kind+'')||coll.compare(a.nm,b.nm);if(by==='dur')return(b.dur||0)-(a.dur||0);if(by==='used')return b.u-a.u;return a.ord-b.ord;}
  function tools(){if($('#binTools'))return;const box=$('#binList');if(!box)return;const t=el('div');t.id='binTools';
    t.innerHTML='<input id="binQ" placeholder="找素材…" title="打名字找"><select id="binFolder" title="資料夾"></select><select id="binSort" title="排序"><option value="added">加入順序</option><option value="name">名稱</option><option value="kind">種類</option><option value="dur">長度</option><option value="used">用得最多</option></select><button id="binNewF" class="mini" title="新資料夾">＋資料夾</button>';
    box.before(t);const st=el('style');st.textContent='#binTools{display:flex;gap:4px;padding:4px 6px;flex-wrap:wrap}#binTools input{flex:1;min-width:70px}#binTools select{max-width:100px;font-size:12px}.media .uc{font-size:10px;opacity:.55}.media .bgT{flex:none;font-size:10px;line-height:15px;padding:0 5px;border-radius:4px;background:#000;color:#fff;box-shadow:inset 0 0 0 1px #ffffff40}.media .bgT[data-bg=white]{background:#fff;color:#111;box-shadow:0 0 0 1px #0005}.media .bgT[data-bg=green]{background:#1fa84f}.media .bgT[data-bg=blue]{background:#2f6bff}.media .bgT[data-bg=alpha]{background:#5b6070}#binList.grid .media .bgT{position:absolute;left:8px;top:8px}.media .bn{font-size:10px;color:#8fb7ff}.media.sub{border:1px dashed #8fb7ff66}.media.sub .ic{color:#8fb7ff}.binCtx{position:fixed;z-index:80;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:10px;padding:4px;box-shadow:var(--sh2,0 8px 24px #0008);min-width:170px}.binCtx button{display:block;width:100%;text-align:left;padding:5px 10px;background:none;border:0;color:inherit;border-radius:6px}.binCtx button:hover{background:#ffffff14}.binCtx button[disabled]{opacity:.4}';document.head.append(st);
    const q=t.querySelector('#binQ'),f=t.querySelector('#binFolder'),s=t.querySelector('#binSort');s.value=V.sort;
    q.oninput=()=>{V.q=q.value.trim();buildBin();};q.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){q.value='';V.q='';buildBin();q.blur();}};
    f.onchange=async()=>{if(f.value==='__new'){f.value=V.folder;await newFolder();return;}V.folder=f.value;f.blur();buildBin();};
    s.onchange=()=>{V.sort=s.value;localStorage.setItem('raby_pr_binsort',V.sort);s.blur();buildBin();};
    t.querySelector('#binNewF').onclick=newFolder;}
  async function newFolder(){const n=await rabyAsk('新資料夾名稱（例如：A-roll、B-roll、音樂、Logo）','');if(!n||!n.trim())return;try{folder('create',n.trim());V.folder=n.trim();buildBin();toast('已建立資料夾：'+n.trim()+'（素材右鍵「移到資料夾」）');}catch(e){toast(e.message);}}
  function fillFolders(){const f=$('#binFolder');if(!f)return;const cnt=b=>P.media.filter(m=>(m.bin||'')===b).length+P.subs.filter(s=>(s.bin||'')===b).length;
    f.textContent='';f.append(new Option('全部素材',''),new Option('未分類（'+cnt('')+'）','__none'));P.bins.forEach(b=>f.append(new Option('📁 '+b+'（'+cnt(b)+'）',b)));BGS.forEach(k=>{const n=P.media.filter(m=>m.bgk===k).length;if(n)f.append(new Option('只看'+BGN[k]+'（'+n+'）','__bg:'+k));});f.append(new Option('＋ 新資料夾…','__new'));
    if(V.folder&&V.folder!=='__none'&&!P.bins.includes(V.folder)&&![...f.options].some(o=>o.value===V.folder))V.folder='';f.value=V.folder;}
  /* v532 素材底色 m.bgk（black／white／green／blue／alpha，''＝一般畫面，沒有＝還沒看過；存進專案檔）：放進來後閒著時一個一個看，播放、匯出中先等 */
  const BGS=['black','white','green','blue','alpha'],BGN={black:'黑底',white:'白底',green:'綠幕',blue:'藍幕',alpha:'透明'},BGT={black:'煙、火、光這類特效常見的黑底：放到別的畫面上面，黑色可以變透明',white:'白底：右邊「綠幕、黑底、白底去背」可以把白色變透明',green:'綠幕：放到別的畫面上面會自動去掉',blue:'藍幕：右邊「綠幕、黑底、白底去背」可以去掉',alpha:'底本來就是透明的，直接疊上去就好'};
  const OWN=/^(調整圖層|圖卡|片尾名單|形狀|動畫|標題)\.png$/;/* 程式自己做的小圖不算素材 */
  let bgOn=false,bgT=0;function bgLater(ms){clearTimeout(bgT);bgT=setTimeout(bgStep,ms);}
  async function bgStep(){if(bgOn)return;const m=P.media.find(m=>m.bgk==null&&!OWN.test(m.name)&&!m.missing&&m.url&&(m.kind==='video'||m.kind==='image'));if(!m)return;if(P.playing||exporting)return bgLater(1500);bgOn=true;try{m.bgk=await window.prFxBg.mediaBg(m)||'';}catch(e){m.bgk='';}bgOn=false;if(m.bgk&&P.media.includes(m)){touch();buildBin();}else bgLater(30);}
  const _bb=buildBin;buildBin=function(){bgLater(400);const r=_bb.apply(this,arguments);try{tools();fillFolders();const box=$('#binList');let ord=0;const items=[];
      [...box.querySelectorAll('.media')].forEach(row=>{const m=P.media.find(x=>x.id===+row.dataset.mid);ord++;if(!m)return;const nm=nameOf(m),u=used(m.id);
        const ns=row.querySelector('.nm');if(ns&&m.label&&!m.missing){ns.textContent=m.label;ns.title=m.label+'（檔名：'+m.name+'）';}
        if(m.bgk&&BGN[m.bgk]){const t=el('span','bgT',BGN[m.bgk]);t.dataset.bg=m.bgk;t.title=BGT[m.bgk];row.append(t);}
        if(m.bin)row.append(el('span','bn','📁 '+m.bin));if(!u)row.append(el('span','uc','沒用到'));
        row.oncontextmenu=e=>{e.preventDefault();menu(e,m,null);};items.push({row,nm,kind:m.kind,dur:m.dur,u,ord:m.id,show:rowMatch(nm,m.bin,m)});});
      P.subs.forEach((s,i)=>{const m=P.media.find(x=>x.id===s.of);if(!m)return;const row=el('div','media sub');row.draggable=!m.missing;row.dataset.sid=s.id;
        if(m.thumb){const im=el('img');im.src=m.thumb;im.draggable=false;row.append(im);}else row.append(el('span','ic',m.kind==='audio'?'♪':'✂'));
        const ns=el('span','nm','✂ '+s.name);ns.title=s.name+'\n子片段：'+nameOf(m)+' 的 '+tcStr(s.in)+'～'+tcStr(s.out)+'\n點兩下＝在來源監看打開，拖到時間軸＝放這一段';row.append(ns,el('span','du',tcStr(s.out-s.in)));if(s.bin)row.append(el('span','bn','📁 '+s.bin));
        row.ondblclick=()=>{try{window.prSource.SM[m.id]={a:s.in,b:s.out};window.prSource.open(m);}catch(e){toast(e.message);}};
        row.ondragstart=e=>{subDrag={...s};e.dataTransfer.setData('text/raby-media',String(m.id));e.dataTransfer.effectAllowed='copy';};row.ondragend=()=>setTimeout(()=>{subDrag=null;},0);
        row.oncontextmenu=e=>{e.preventDefault();menu(e,m,s);};const u=P.clips.filter(c=>c.mid===m.id&&Math.abs((c.in||0)-s.in)<.02).length;
        items.push({row,nm:s.name,kind:m.kind,dur:s.out-s.in,u,ord:1e6+i,show:rowMatch(s.name,s.bin,m)});});
      items.sort(sortKey);items.forEach(it=>{it.row.style.display=it.show?'':'none';box.append(it.row);});
      const vis=items.filter(i=>i.show).length;$('#binCount').textContent=(vis<items.length?vis+'／':'')+items.length+' 個';
      if(!vis&&items.length){const p=el('div','hint',V.q?'找不到「'+V.q+'」':'這個資料夾是空的（素材右鍵「移到資料夾」）');p.style.cssText='padding:10px;opacity:.6;font-size:12px';box.append(p);}}catch(e){console.warn(e);}return r;};
  /* 右鍵選單 */
  let ctx=null;function menu(e,m,s){if(ctx)ctx.remove();ctx=el('div','binCtx');const A=(t,f,dis)=>{const b=el('button','',t);b.disabled=!!dis;b.onclick=async()=>{ctx.remove();ctx=null;try{await f();}catch(er){toast(er.message);}};ctx.append(b);};
    if(s){A('在來源監看打開',()=>{window.prSource.SM[m.id]={a:s.in,b:s.out};window.prSource.open(m);},m.missing);A('接到時間軸最後',()=>placeSub(s),m.missing);A('重新命名…',async()=>{const v=await rabyAsk('子片段名稱',s.name);if(v&&v.trim()){renameSub(s.id,v.trim());}});
      A('移到資料夾…',()=>moveUI([s.id]));A('刪掉這個子片段',()=>{P.subs=P.subs.filter(x=>x!==s);touch();buildBin();toast('已刪掉子片段（時間軸上已經放的不受影響）');});}
    else{A('在來源監看打開（做子片段）',()=>window.prSource.open(m),m.missing);A('重新命名…',async()=>{const v=await rabyAsk('素材名稱（只改在這裡顯示的名字，原本的檔名不變）',nameOf(m));if(v!=null)rename(m.id,v.trim());});
      A('移到資料夾…',()=>moveUI([m.id]));const u=used(m.id);A(u?'刪掉素材（用了 '+u+' 次，不能刪）':'刪掉素材（沒用到）',()=>delMedia(m.id),!!u);}
    document.body.append(ctx);const W=ctx.offsetWidth,H=ctx.offsetHeight;ctx.style.left=Math.min(e.clientX,innerWidth-W-6)+'px';ctx.style.top=Math.min(e.clientY,innerHeight-H-6)+'px';
    setTimeout(()=>addEventListener('pointerdown',function f(ev){if(ctx&&!ctx.contains(ev.target)){ctx.remove();ctx=null;}removeEventListener('pointerdown',f,true);},true),0);}
  async function moveUI(ids){const opts=[['','未分類（不放資料夾）'],...P.bins.map(b=>[b,'📁 '+b]),['__new','＋ 新資料夾…']];const v=await rabyChoose('移到哪個資料夾？',opts);if(v==null)return;let to=v;
    if(v==='__new'){const n=await rabyAsk('新資料夾名稱','');if(!n||!n.trim())return;to=n.trim();folder('create',to);}move(ids,to);toast(to?'已移到「'+to+'」':'已移到未分類');}
  /* 動作 */
  function folder(act,name,to){name=String(name||'').trim();if(!name)throw new Error('要給資料夾名稱');
    if(act==='create'){if(P.bins.includes(name))throw new Error('已經有「'+name+'」資料夾');if(/^__/.test(name))throw new Error('名稱不能用 __ 開頭');P.bins=[...P.bins,name];}
    else if(act==='rename'){to=String(to||'').trim();if(!P.bins.includes(name))throw new Error('沒有「'+name+'」資料夾');if(!to)throw new Error('要給新名稱');if(P.bins.includes(to))throw new Error('已經有「'+to+'」資料夾');P.bins=P.bins.map(b=>b===name?to:b);P.media.forEach(m=>{if(m.bin===name)m.bin=to;});P.subs.forEach(s=>{if(s.bin===name)s.bin=to;});if(V.folder===name)V.folder=to;}
    else if(act==='delete'){if(!P.bins.includes(name))throw new Error('沒有「'+name+'」資料夾');P.bins=P.bins.filter(b=>b!==name);P.media.forEach(m=>{if(m.bin===name)delete m.bin;});P.subs.forEach(s=>{if(s.bin===name)delete s.bin;});if(V.folder===name)V.folder='';}
    else throw new Error('action 要 create／rename／delete');touch();buildBin();return P.bins.slice();}
  function move(ids,to){to=to?String(to).trim():'';if(to&&!P.bins.includes(to))P.bins=[...P.bins,to];let n=0;
    ids.forEach(v=>{const s=P.subs.find(x=>x.id===v||x.name===v);if(s){if(to)s.bin=to;else delete s.bin;n++;return;}const m=findM(v);if(to)m.bin=to;else delete m.bin;n++;});touch();buildBin();return n;}
  function rename(id,name){const m=findM(id);if(!name||name===m.name)delete m.label;else m.label=name;touch();buildBin();try{buildTL&&(window.__tlForce=1,buildTL());}catch(e){}return nameOf(m);}
  function renameSub(id,name){const s=findS(id);s.name=name;touch();buildBin();return name;}
  function delMedia(id){const m=findM(id);const u=used(m.id);if(u)throw new Error('這個素材在時間軸上用了 '+u+' 次，先把片段刪掉才能刪素材');P.media=P.media.filter(x=>x!==m);P.subs=P.subs.filter(s=>s.of!==m.id);touch();buildBin();return true;}
  function makeSub(o){const m=o.media!=null?findM(o.media):window.prSource.cur&&window.prSource.cur();if(!m)throw new Error('先在來源監看打開一個素材（素材庫點兩下）');if(m.kind==='image')throw new Error('圖片不能做子片段');
    let a=o.in,b=o.out;if(a==null||b==null){const r=window.prSource.io(m);a=a==null?r.a:+a;b=b==null?r.b:+b;}a=Math.max(0,+a);b=Math.min(m.dur||b,+b);if(!(b-a>=.1))throw new Error('子片段至少要 0.1 秒（先用 I／O 標入點出點）');
    const n=P.subs.filter(s=>s.of===m.id).length+1;const s={id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),of:m.id,in:+a.toFixed(3),out:+b.toFixed(3),name:(o.name&&String(o.name).trim())||nameOf(m).replace(/\.[^.]+$/,'')+' 子片段 '+n};
    if(o.bin||m.bin)s.bin=o.bin||m.bin;if(s.bin&&!P.bins.includes(s.bin))P.bins=[...P.bins,s.bin];P.subs=[...P.subs,s];touch();buildBin();return s;}
  function placeSub(s,o){o=o||{};const m=P.media.find(x=>x.id===s.of);if(!m||m.missing)throw new Error('子片段的素材找不到（缺檔）');const tr=o.track||(m.kind==='audio'?'A1':'V1');
    const c=mkClip(m,tr,o.at!=null?+o.at:trackEnd(tr));c.in=s.in;c.dur=Math.max(.1,s.out-s.in);P.clips.push(c);try{place(c,null);}catch(e){}P.sel=c.id;P._lbl='放子片段';commit();return c.id;}
  /* 來源監看多一顆「做成子片段」 */
  function addSrcBtn(mon){const ed=mon.querySelector('.ed');if(!ed||ed.querySelector('.mkSub'))return;const b=el('button','mkSub','做成子片段');b.title='把入點到出點這一段存成素材庫裡的子片段（不會另外存檔，放到時間軸就是這一段）';
    b.onclick=async()=>{try{const m=window.prSource.cur();if(!m)return;const r=window.prSource.io(m);const n=P.subs.filter(s=>s.of===m.id).length+1;const v=await rabyAsk('子片段名稱（'+tcStr(r.a)+'～'+tcStr(r.b)+'）',nameOf(m).replace(/\.[^.]+$/,'')+' 子片段 '+n);if(v==null)return;const s=makeSub({media:m.id,in:r.a,out:r.b,name:v});toast('已做成子片段「'+s.name+'」，在素材庫');}catch(e){toast(e.message);}mon.focus&&mon.focus();};
    if(window.prSource.cur()&&window.prSource.cur().kind==='image')b.disabled=true;ed.append(b);}
  new MutationObserver(()=>{const mon=document.querySelector('.srcMon');if(mon&&!mon._subObs){mon._subObs=new MutationObserver(()=>addSrcBtn(mon));mon._subObs.observe(mon,{childList:true});addSrcBtn(mon);}}).observe(document.body,{childList:true});
  /* 讀專案檔 */
  const _ds=deserialize;deserialize=function(txt){const r=_ds.apply(this,arguments);try{const d=JSON.parse(txt);P.bins=Array.isArray(d.bins)?d.bins.filter(x=>typeof x==='string'):[];P.subs=Array.isArray(d.subs)?d.subs.filter(s=>s&&isFinite(s.in)&&isFinite(s.out)):[];
    (d.media||[]).forEach(dm=>{const m=P.media.find(x=>x.id===dm.id);if(m){if(dm.label)m.label=dm.label;if(dm.bin)m.bin=dm.bin;}});buildBin();}catch(e){}return r;};
  window.prBin={folder,move,rename,renameSub,delMedia,makeSub,placeSub,view:V};
  const nr=r=>({nocommit:true,result:r});
  reg('bin.folder','素材庫資料夾：新增／改名／刪除（刪資料夾不會刪素材）','action create/rename/delete, name, to',a=>nr(folder(a.action||'create',a.name,a.to)));
  reg('bin.move','把素材或子片段移到資料夾','media（id／名稱，或陣列）, folder（空白＝未分類）',a=>nr(move([].concat(a.media),a.folder)));
  reg('media.rename','改素材在素材庫顯示的名字（原本的檔名不變）','media, name（空白＝回到檔名）',a=>nr(rename(a.media,String(a.name||'').trim())));
  reg('media.delete','刪掉沒用到的素材','media',a=>nr(delMedia(a.media)));
  reg('bin.view','素材庫：找名字、只看資料夾、排序','search, folder（"" 全部／"__none" 未分類／"__bg:black"、white、green、blue、alpha＝只看那種底色）, sort added/name/kind/dur/used',a=>{if(a.search!=null)V.q=String(a.search);if(a.folder!=null)V.folder=String(a.folder);if(a.sort){V.sort=a.sort;localStorage.setItem('raby_pr_binsort',V.sort);}const q=$('#binQ');if(q)q.value=V.q;const s=$('#binSort');if(s)s.value=V.sort;buildBin();
    const vis=[...document.querySelectorAll('#binList .media')].filter(r=>r.style.display!=='none').map(r=>r.querySelector('.nm').textContent);return nr({visible:vis,view:{...V}});});
  reg('subclip.make','把素材的一段做成子片段（素材庫）','media（不給＝來源監看那個）, in, out（秒，不給＝來源監看的入出點）, name, bin',a=>nr(makeSub(a)));
  reg('subclip.place','把子片段放到時間軸','subclip（id 或名稱）, at（秒，不給＝接到最後）, track',a=>nr(placeSub(findS(a.subclip),a)));
  reg('subclip.rename','改子片段名稱','subclip, name',a=>nr(renameSub(findS(a.subclip).id,String(a.name||'').trim()||'子片段')));
  reg('subclip.delete','刪掉子片段（時間軸上已經放的不受影響）','subclip',a=>{const s=findS(a.subclip);P.subs=P.subs.filter(x=>x!==s);touch();buildBin();return nr(true);});
  reg('bin.list','列出素材庫（資料夾、素材、子片段）','',()=>nr({bins:P.bins.slice(),media:P.media.filter(m=>!/^ts/.test(String(m.id))).map(m=>({id:m.id,name:nameOf(m),file:m.name,kind:m.kind,bin:m.bin||'',background:m.bgk==null?'還沒看':m.bgk||'一般',used:used(m.id)})),subs:P.subs.map(s=>({...s}))}));
  try{buildBin();}catch(e){}
})();
/* v353 標記面板＋標記顏色、範圍、備註（像剪輯軟體的「標記」面板）＋ Alt+← → 一格一格挪片段。
   標記多 col（顏色）、d（長度秒，範圍標記）、note（備註）；尺上照顏色畫，有長度時畫一條色帶。面板 .mkPanPR：清單（點＝跳過去，點兩下名字改名）、顏色、長度、備註、刪除、篩選顏色、在播放頭加、全部複製成文字。
   Alt+← / Alt+→＝選取的片段往前／往後挪一格（Shift 五格），不能蓋到同軌的片段；影片 1 會自動靠攏，所以不挪（提示）。 */
(function(){
  const COLS=[['','橘（預設）'],['#e5484d','紅'],['#e6c84a','黃'],['#46a758','綠'],['#3fc1c9','青'],['#3e7bfa','藍'],['#8e5cf7','紫'],['#e24fb6','粉紅'],['#ffffff','白']];
  const colOf=v=>{if(v==null||v==='')return '';v=String(v);const f=COLS.find(c=>c[1]===v||c[1].startsWith(v)||c[0]===v.toLowerCase());if(f)return f[0];if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase();throw new Error('沒有這個顏色：'+v);};
  const tol=()=>.5/P.fps;
  const _dr=drawRuler;drawRuler=function(){_dr.apply(this,arguments);if(!P.markers||!P.markers.length)return;const sc=$('#tlScroll'),W=sc.clientWidth,x0=sc.scrollLeft,c=ruler.getContext('2d');
    for(const m of P.markers){if(!m.col&&!(m.d>0)&&!m.note)continue;const x=m.t*P.pps-x0,x1=x+(m.d||0)*P.pps;if(x1<-60||x>W+4)continue;const col=m.col||'#ff9f2e';
      if(m.d>0){c.fillStyle=col;c.globalAlpha=.45;c.fillRect(x,9,Math.max(2,x1-x),5);c.globalAlpha=1;c.fillRect(x1-1,4,2,10);}
      if(m.col){c.fillStyle=col;c.beginPath();c.moveTo(x-5,0);c.lineTo(x+5,0);c.lineTo(x+5,8);c.lineTo(x,13);c.lineTo(x-5,8);c.closePath();c.fill();}
      if(m.note){c.fillStyle='#fff';c.beginPath();c.arc(x,4,1.6,0,7);c.fill();}}};
  function idxOf(a){const L=P.markers||[];if(a.index!=null){const m=L[(+a.index||1)-1];if(!m)throw new Error('沒有第 '+a.index+' 個標記');return m;}const t=a.at!=null?+a.at:P.t;const m=L.find(x=>Math.abs(x.t-t)<=Math.max(tol(),.05));if(!m)throw new Error('那裡沒有標記（用 index 或 at）');return m;}
  function setMarker(m,a){const o={...m};if(a.name!=null)o.name=String(a.name).slice(0,40)||m.name;if(a.color!==undefined)o.col=colOf(a.color);if(a.dur!=null)o.d=Math.max(0,Math.min(3600,Math.round((+a.dur||0)*1000)/1000));if(a.note!=null)o.note=String(a.note).slice(0,500);if(a.to!=null)o.t=Math.round(clamp(+a.to,0,7200)*1000)/1000;
    ['col','d','note'].forEach(k=>{if(!o[k])delete o[k];});P.markers=P.markers.map(x=>x===m?o:x).sort((p,q)=>p.t-q.t);return o;}
  let pan=null,filt='';
  function list(){if(!pan||pan.hidden)return;const box=pan.querySelector('.mkL');box.textContent='';const L=(P.markers||[]).map((m,i)=>[m,i]).filter(([m])=>!filt||(filt==='-'?!m.col:m.col===filt));
    pan.querySelector('.mkN').textContent=`${(P.markers||[]).length} 個標記`+(filt?`（顯示 ${L.length} 個）`:'');
    if(!L.length){const t=el('div','hint','還沒有標記。按 M 或下面的「在播放頭加」。');box.append(t);return;}
    for(const[m,i]of L){const r=el('div','mkR');r.style.cssText='display:grid;grid-template-columns:16px 64px 1fr auto;gap:6px;align-items:center;padding:5px 4px;border-radius:6px;cursor:pointer;'+(Math.abs(m.t-P.t)<tol()?'background:var(--panel3,#333)':'');
      const dot=el('span');dot.style.cssText=`width:12px;height:12px;border-radius:50%;background:${m.col||'#ff9f2e'}`;const tm=el('span','',tcStr(m.t)+(m.d>0?' +'+(Math.round(m.d*10)/10)+'s':''));tm.style.cssText='font-size:11px;opacity:.8;font-variant-numeric:tabular-nums';
      const nm=el('span','',m.name);nm.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap';nm.title='點兩下改名';const x=el('button','','✕');x.title='刪掉';x.style.cssText='padding:0 6px';
      r.append(dot,tm,nm,x);r.onclick=e=>{if(e.target===x)return;pause();seek(m.t);list();};nm.ondblclick=async()=>{const v=await rabyAsk('標記名稱',m.name);if(v==null||!v.trim())return;setMarker(m,{name:v.trim()});P._lbl='改標記';commit();list();};
      x.onclick=()=>{P.markers=P.markers.filter(k=>k!==m);P._lbl='刪標記';commit();list();};
      const det=el('div');det.style.cssText='grid-column:2/5;display:'+(m.note||i===openI?'flex':'none')+';gap:4px;flex-wrap:wrap;font-size:12px';
      if(i===openI){const cs=el('select');COLS.forEach(([v,t])=>{const o=el('option','',t);o.value=v;if((m.col||'')===v)o.selected=true;cs.append(o);});cs.onchange=()=>{setMarker(m,{color:cs.value});P._lbl='改標記';commit();list();};
        const du=el('input');du.type='number';du.min=0;du.step=.1;du.value=m.d||0;du.style.width='64px';du.title='長度（秒，0＝一個點）';du.onchange=()=>{setMarker(m,{dur:du.value});P._lbl='改標記';commit();list();};
        const toPh=el('button','','長度到播放頭');toPh.onclick=()=>{if(P.t<=m.t)return toast('播放頭要在標記後面');setMarker(m,{dur:P.t-m.t});P._lbl='改標記';commit();list();};
        const nt=el('textarea');nt.rows=2;nt.value=m.note||'';nt.placeholder='備註（給剪輯或客戶看）';nt.style.cssText='flex-basis:100%;resize:vertical';nt.addEventListener('keydown',e=>e.stopPropagation());nt.onchange=()=>{setMarker(m,{note:nt.value});P._lbl='改標記';commit();list();};
        det.append(cs,du,el('span','','秒'),toPh,nt);}else if(m.note){const n=el('span','',m.note);n.style.cssText='opacity:.75;white-space:pre-wrap';det.append(n);}
      const more=el('span','',i===openI?'▴':'▾');more.style.cssText='font-size:10px;opacity:.6;margin-left:4px';nm.append(more);more.onclick=e=>{e.stopPropagation();openI=openI===i?-1:i;list();};
      box.append(r,det);}}
  let openI=-1;
  function ui(){if(!pan){pan=el('div','mkPanPR');pan.style.cssText='position:fixed;right:16px;top:90px;width:340px;max-height:72vh;display:flex;flex-direction:column;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;box-shadow:var(--sh3,0 8px 30px #0008);padding:10px;z-index:90;font-size:13px';
      pan.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;font-weight:700">標記<button class="mkX">✕</button></div><div style="display:flex;gap:6px;align-items:center;margin:6px 0"><span class="mkN hint" style="flex:1;font-size:12px"></span><select class="mkF"></select></div><div class="mkL" style="overflow:auto;flex:1;min-height:40px"></div><div style="display:flex;gap:4px;margin-top:6px"><button class="mkAdd" style="flex:1">在播放頭加（M）</button><button class="mkCopy" style="flex:1">全部複製成文字</button></div>';
      document.body.append(pan);const f=pan.querySelector('.mkF');[['','全部顏色'],['-','橘（沒設顏色）'],...COLS.slice(1)].forEach(([v,t])=>{const o=el('option','',t);o.value=v;f.append(o);});f.onchange=()=>{filt=f.value;list();};
      pan.querySelector('.mkX').onclick=()=>{pan.hidden=true;};pan.querySelector('.mkAdd').onclick=()=>{try{runCmd('marker.add',{});commit();openI=P.markers.findIndex(m=>Math.abs(m.t-P.t)<tol());list();}catch(e){toast(e.message);}};
      pan.querySelector('.mkCopy').onclick=async()=>{const s=text();try{await navigator.clipboard.writeText(s);toast('已複製 '+P.markers.length+' 個標記');}catch(e){await rabyAsk('複製這些文字',s,{multi:true});}};}
    pan.hidden=false;list();}
  function text(){return(P.markers||[]).map(m=>tcStr(m.t)+(m.d>0?'–'+tcStr(m.t+m.d):'')+'  '+m.name+(m.note?'：'+m.note.replace(/\n/g,' '):'')).join('\n');}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(pan&&!pan.hidden)list();return r;};
  const _rs=restore;restore=function(){const r=_rs.apply(this,arguments);if(pan&&!pan.hidden)list();return r;};
  {const bm=$('#bMarker');if(bm){bm.oncontextmenu=e=>{e.preventDefault();ui();};const bp=el('button',bm.className,'標記清單');bp.id='bMarkers';bp.title='標記清單：顏色、範圍、備註（Shift+Alt+M）';bp.onclick=ui;bm.after(bp);}}
  /* 片段一格一格挪 */
  function nudge(n,ids){const L=(ids&&ids.length?ids.map(id=>P.clips.find(c=>c.id===id)):[sel()]).filter(Boolean);if(!L.length)throw new Error('先點選一段片段');const d=n/P.fps;let moved=0;
    for(const c of L){if(c.track==='V1'&&!c.nest){toast('影片 1 會自動靠攏，不能單獨挪（要錯開請放到影片 2）');continue;}if(trackLocked(c))continue;const ns=Math.max(0,c.start+d);
      const t={...c,start:ns},others=P.clips.filter(k=>k.id!==c.id&&k.track===c.track&&(k.nest||0)===(c.nest||0)&&!L.includes(k));if(overlaps(t,others)){toast('會蓋到同一條軌道的片段，挪不過去');continue;}c.start=Math.round(ns*1e6)/1e6;moved++;}
    return moved;}
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||exporting)return;
    if(e.altKey&&!e.ctrlKey&&!e.metaKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();e.stopImmediatePropagation();try{const n=nudge((e.key==='ArrowLeft'?-1:1)*(e.shiftKey?5:1));if(n){P._lbl='挪動片段';commit();}}catch(er){toast(er.message);}return;}
    if(e.altKey&&e.shiftKey&&!e.ctrlKey&&e.code==='KeyM'){e.preventDefault();e.stopImmediatePropagation();ui();}},true);
  reg('marker.set','改標記：名稱、顏色、長度（範圍標記）、備註、時間','index（從 1）或 at（秒）, name, color（紅黃綠青藍紫粉紅白或色碼，空白＝預設橘）, dur（秒，0＝一個點）, note, to（搬到幾秒）',a=>{const m=idxOf(a);const o=setMarker(m,a);P._lbl='改標記';return{...o};});
  reg('marker.panel','打開標記清單','',()=>{ui();return{nocommit:true,result:(P.markers||[]).length};});
  reg('marker.text','標記清單變成文字（時間碼＋名稱＋備註）','',()=>({nocommit:true,result:text()}));
  reg('clip.nudge','片段一格一格往前／往後挪（Alt+← →）','frames（負＝往前）, clips（id 陣列，預設選取的）',a=>{const n=nudge(Math.round(+a.frames||1),a.clips);if(!n)throw new Error('沒有挪到任何片段');P._lbl='挪動片段';return{moved:n};});
  window.prMarkers={ui,setMarker,nudge,text};
})();
/* v359 片段上的淡入淡出把手（學剪輯軟體時間軸片段角落的小圓點，做法自己寫）：滑到片段上，左上角、右上角各一個小圓點，
   往裡面拖＝淡入／淡出變長（影像淡入淡出、聲音音量一起），片段上畫斜線三角形看得出多長；點兩下圓點＝拿掉。 */
(function(){
  const st=document.createElement('style');st.textContent=`.clip .fdh{position:absolute;top:1px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#fff;border:1px solid #222;cursor:ew-resize;z-index:3;opacity:0;transition:opacity .12s}
.clip:hover .fdh,.clip.on .fdh,.clip .fdh.act{opacity:1}.clip .fdo{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2}
#fdTip{position:fixed;z-index:9999;background:#111d;color:#fff;font-size:12px;padding:3px 7px;border-radius:6px;pointer-events:none}`;document.head.append(st);
  const MAX=10,fmt=v=>v.toFixed(2)+' 秒';
  function shade(d,c){let s=d.querySelector(':scope>svg.fdo');if(!s){s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','fdo');s.setAttribute('preserveAspectRatio','none');d.append(s);}
    const w=Math.max(4,c.dur*P.pps),a=Math.min(w,(c.fadeIn||0)*P.pps),b=Math.min(w,(c.fadeOut||0)*P.pps);s.setAttribute('viewBox',`0 0 ${w} 100`);
    s.innerHTML=(a>0?`<polygon points="0,0 ${a},0 0,100" fill="#0008"/><line x1="0" y1="100" x2="${a}" y2="0" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/>`:'')+(b>0?`<polygon points="${w},0 ${w-b},0 ${w},100" fill="#0008"/><line x1="${w-b}" y1="0" x2="${w}" y2="100" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/>`:'');
    d.querySelectorAll(':scope>.fdh').forEach(h=>{h.style.left=Math.max(6,Math.min(w-6,h.dataset.s==='l'?a:w-b))+'px';});}
  function lim(c,side,v){const other=side==='l'?(c.fadeOut||0):(c.fadeIn||0);return clamp(v,0,Math.max(0,Math.min(MAX,c.dur-other)));}
  const _ce=clipEl;clipEl=function(c){const d=_ce.apply(this,arguments);if(!d||!c)return d;
    ['l','r'].forEach(sd=>{const h=el('div','fdh');h.dataset.s=sd;h.title=(sd==='l'?'淡入':'淡出')+'：往裡面拖變長、點兩下拿掉';
      h.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.stopPropagation();e.preventDefault();if(typeof trackLocked==='function'&&trackLocked(c)){toast('這條軌道鎖住了');return;}
        if(P.sel!==c.id){P.sel=c.id;markSel();buildProps();}const k=sd==='l'?'fadeIn':'fadeOut',v0=c[k]||0,x0=e.clientX;h.classList.add('act');h.setPointerCapture(e.pointerId);
        let tip=document.getElementById('fdTip');if(!tip){tip=el('div');tip.id='fdTip';document.body.append(tip);}let moved=false;
        const mv=ev=>{const dx=(ev.clientX-x0)/P.pps*(sd==='l'?1:-1);if(Math.abs(ev.clientX-x0)>2)moved=true;c[k]=+lim(c,sd,v0+dx).toFixed(3);shade(d,c);tip.style.left=(ev.clientX+12)+'px';tip.style.top=(ev.clientY-26)+'px';tip.textContent=(sd==='l'?'淡入 ':'淡出 ')+fmt(c[k]);};
        const up=()=>{h.removeEventListener('pointermove',mv);h.removeEventListener('pointerup',up);h.classList.remove('act');tip.remove();if(moved&&c[k]!==v0){P._lbl=sd==='l'?'淡入':'淡出';commit();buildProps();}};
        h.addEventListener('pointermove',mv);h.addEventListener('pointerup',up);});
      h.addEventListener('dblclick',e=>{e.stopPropagation();const k=sd==='l'?'fadeIn':'fadeOut';if(!(c[k]>0))return;c[k]=0;P._lbl=sd==='l'?'拿掉淡入':'拿掉淡出';commit();buildProps();});
      d.append(h);});shade(d,c);return d;};
  function targets(a){if(a.clips==='all')return P.clips.filter(c=>!c.nest||P.openNest);if(Array.isArray(a.clips))return a.clips.map(id=>P.clips.find(c=>c.id===+id)).filter(Boolean);
    if(a.clip!=null){const c=P.clips.find(x=>x.id===+a.clip);if(!c)throw new Error('找不到片段 '+a.clip);return[c];}const c=P.clips.find(x=>x.id===P.sel);if(!c)throw new Error('請先選一段片段');return[c];}
  function fade(a){const L=targets(a);if(!L.length)throw new Error('沒有片段');let n=0,skip=0;
    for(const c of L){if(typeof trackLocked==='function'&&trackLocked(c)){skip++;continue;}if(a.in!=null)c.fadeIn=0,c.fadeIn=+lim(c,'l',+a.in||0).toFixed(3);if(a.out!=null)c.fadeOut=0,c.fadeOut=+lim(c,'r',+a.out||0).toFixed(3);n++;}
    P._lbl=L.length>1?'淡入淡出（'+n+' 段）':'淡入淡出';commit();buildProps();if(skip)toast(skip+' 段在鎖住的軌道上，沒改');return L.map(c=>({id:c.id,fadeIn:c.fadeIn,fadeOut:c.fadeOut}));}
  window.prFadeHandles={fade,lim};
  reg('clip.fade','設定片段的淡入淡出秒數（影像和聲音一起；時間軸上片段左上角、右上角的小圓點也可以拖）','clip 或 clips（id 陣列、"all"）, in（淡入秒數，0＝拿掉）, out（淡出秒數）；最多 10 秒，淡入＋淡出不超過片段長度',a=>{a=a||{};if(a.in==null&&a.out==null)throw new Error('要給 in 或 out');return{nocommit:true,result:fade(a)};});
})();
/* v364 看片版字樣（燒入時間碼、片段名稱、浮水印） */
(()=>{const KEY='raby_pr_burn',POS=['tl','tc','tr','bl','bc','br'];
  const DEF={on:false,tc:true,tcPos:'bl',name:false,namePos:'br',text:'',textPos:'tl',wm:'',wmOp:.18,size:3.2,bg:true,onlyExport:false,start:0};
  let B;try{B={...DEF,...JSON.parse(localStorage.getItem(KEY)||'{}')};}catch(e){B={...DEF};}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(B));}catch(e){}};
  const tc=t=>{t=Math.max(0,t+(+B.start||0));const fps=Math.round((exporting&&exporting.fps0)||P.fps||30),f=Math.floor(t*fps+1e-6),ff=f%fps,s=Math.floor(f/fps),p=n=>String(n).padStart(2,'0');return p(Math.floor(s/3600))+':'+p(Math.floor(s/60)%60)+':'+p(s%60)+':'+p(ff);};
  const nameAt=t=>{for(const tr of vTracksUp().reverse()){if(tr.hide)continue;const c=P.clips.find(c=>c.track===tr.id&&!c.nest&&c.kind!=='text'&&t>=c.start&&t<c.start+c.dur);if(c){const m=P.media.find(m=>m.id===c.mid);if(m)return m.label||m.name||'';}}return '';};
  function paint(){if(!B.on||exporting&&exporting.bg)return;if(B.onlyExport&&!exporting)return;const x=cv.getContext('2d'),W=cv.width,H=cv.height,u=Math.min(W,H)/100,fs=Math.max(8,B.size*u),pad=fs*.6;
    x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.filter='none';
    if(B.wm){x.save();x.translate(W/2,H/2);x.rotate(-Math.atan2(H,W)*.6);let s=Math.min(W,H)*.16;x.font=`900 ${s}px sans-serif`;const w=x.measureText(B.wm).width;if(w>Math.hypot(W,H)*.75){s*=Math.hypot(W,H)*.75/w;x.font=`900 ${s}px sans-serif`;}x.textAlign='center';x.textBaseline='middle';x.fillStyle=`rgba(255,255,255,${B.wmOp})`;x.strokeStyle=`rgba(0,0,0,${B.wmOp*.6})`;x.lineWidth=s*.03;x.strokeText(B.wm,0,0);x.fillText(B.wm,0,0);x.restore();}
    const items=[];if(B.tc)items.push([B.tcPos,tc(P.t),true]);if(B.name){const n=nameAt(P.t);if(n)items.push([B.namePos,n]);}if(B.text)items.push([B.textPos,B.text]);
    const by={};for(const it of items)(by[it[0]]=by[it[0]]||[]).push(it);
    for(const pos in by){const L=by[pos],top=pos[0]==='t';L.forEach((it,k)=>{x.font=`${it[2]?'600':'500'} ${fs}px ${it[2]?'ui-monospace,Consolas,monospace':'sans-serif'}`;const w=x.measureText(it[1]).width,h=fs*1.45,
      X=pos[1]==='l'?pad:pos[1]==='r'?W-pad-w-fs*.5:(W-w-fs*.5)/2,Y=top?pad+k*(h+fs*.25):H-pad-(L.length-k)*(h+fs*.25)+fs*.25;
      if(B.bg){x.fillStyle='rgba(0,0,0,.6)';x.beginPath();x.roundRect?x.roundRect(X,Y,w+fs*.5,h,fs*.2):x.rect(X,Y,w+fs*.5,h);x.fill();}
      x.fillStyle='#fff';x.textBaseline='middle';x.textAlign='left';x.fillText(it[1],X+fs*.25,Y+h/2);});}
    x.restore();}
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);try{paint();}catch(e){}return r;};
  function set(a){a=a||{};const map={on:'on',timecode:'tc',timecodePos:'tcPos',name:'name',namePos:'namePos',text:'text',textPos:'textPos',watermark:'wm',watermarkOpacity:'wmOp',size:'size',background:'bg',onlyExport:'onlyExport',start:'start'};
    for(const k in a){const m=map[k];if(!m)throw new Error('不認得的設定：'+k);let v=a[k];if(/Pos$/.test(m)&&!POS.includes(v))throw new Error(k+' 要是 '+POS.join('/'));if(m==='wmOp')v=Math.max(.03,Math.min(1,+v>1?+v/100:+v));if(m==='size')v=Math.max(1,Math.min(10,+v));if(m==='start')v=+v||0;if(m==='text'||m==='wm')v=String(v??'');if(['on','tc','name','bg','onlyExport'].includes(m))v=!!v;B[m]=v;}
    if(a.on===undefined&&Object.keys(a).length)B.on=true;save();draw.ok=false;draw();if(btn)btn.classList.toggle('on',B.on);return{...B};}
  let btn=null,dlg=null;
  function ui(){if(!dlg){dlg=document.createElement('dialog');dlg.className='burnDlg';dlg.innerHTML=`<h3>看片版字樣（給客戶看片用）</h3><p class="hint">勾了之後預覽和匯出的影片都會壓上這些字（不會改到片段）。適合寄給客戶挑片、標時間回饋。</p>
<label><input type="checkbox" id="brOn"> 開啟</label><label><input type="checkbox" id="brTc"> 時間碼 時:分:秒:格 <select id="brTcPos"></select></label>
<label>時間碼從 <input type="number" id="brStart" step="1" style="width:70px"> 秒開始算（例如 3600＝01:00:00:00）</label>
<label><input type="checkbox" id="brName"> 片段名稱（最上面那段影片的檔名） <select id="brNamePos"></select></label>
<label>自己的字 <input id="brText" placeholder="例：初剪 v2／客戶：霧光咖啡" style="width:200px"> <select id="brTextPos"></select></label>
<label>中間大浮水印 <input id="brWm" placeholder="例：樣片 PROOF" style="width:160px"> 濃淡 <input type="range" id="brWmOp" min="5" max="60"></label>
<label>字大小 <input type="range" id="brSize" min="1.5" max="7" step=".1"> <label><input type="checkbox" id="brBg"> 黑底</label></label>
<label><input type="checkbox" id="brOnly"> 只在匯出時壓上（預覽不顯示）</label>
<div style="text-align:right;margin-top:8px"><button id="brOk">好</button></div>`;document.body.append(dlg);
      const PN={tl:'左上',tc:'上中',tr:'右上',bl:'左下',bc:'下中',br:'右下'};dlg.querySelectorAll('select').forEach(s=>{for(const p of POS){const o=document.createElement('option');o.value=p;o.textContent=PN[p];s.append(o);}});
      const g=id=>dlg.querySelector('#'+id);const upd=()=>set({on:g('brOn').checked,timecode:g('brTc').checked,timecodePos:g('brTcPos').value,start:+g('brStart').value||0,name:g('brName').checked,namePos:g('brNamePos').value,text:g('brText').value,textPos:g('brTextPos').value,watermark:g('brWm').value,watermarkOpacity:+g('brWmOp').value/100,size:+g('brSize').value,background:g('brBg').checked,onlyExport:g('brOnly').checked});
      dlg.addEventListener('input',upd);dlg.addEventListener('change',upd);g('brOk').onclick=()=>dlg.close();}
    const g=id=>dlg.querySelector('#'+id);g('brOn').checked=B.on||true;g('brTc').checked=B.tc;g('brTcPos').value=B.tcPos;g('brStart').value=B.start;g('brName').checked=B.name;g('brNamePos').value=B.namePos;g('brText').value=B.text;g('brTextPos').value=B.textPos;g('brWm').value=B.wm;g('brWmOp').value=Math.round(B.wmOp*100);g('brSize').value=B.size;g('brBg').checked=B.bg;g('brOnly').checked=B.onlyExport;
    set({on:true});dlg.showModal();}
  const ref=$('#bGuides')||$('#bScopes');if(ref){btn=document.createElement('button');btn.className=ref.className.replace(/\bon\b/,'');btn.id='bBurn';btn.textContent='看片版字樣';btn.title='在預覽和匯出的影片壓上時間碼、片段名稱、浮水印（給客戶看片）';btn.onclick=ui;ref.after(btn);btn.classList.toggle('on',B.on);}
  window.prBurnIn={set,get:()=>({...B}),tc,ui};
  reg('view.burnIn','看片版字樣：在預覽和匯出的影片壓上時間碼、片段名稱、自己的字、中間大浮水印（設定記在這台電腦）','on, timecode, timecodePos, name, namePos, text, textPos（tl tc tr bl bc br）, watermark, watermarkOpacity（0-1）, size（短邊 %）, background, onlyExport, start（時間碼從幾秒開始）',a=>({nocommit:true,result:set(a)}));
})();

/* v370 一次選很多片段、群組、停用片段（像專業剪輯軟體的 Shift 點選、在空白處拖框選、Ctrl+G 群組、Shift+E 停用）：
   P.sel 還是主要那一段（屬性面板照它），其他選到的在 MS（不存檔、不進復原）。群組＝片段多 grp（群組 id），點一下就選整組（Alt 點＝只選這一段）。
   停用＝片段多 off:true：畫面、聲音、匯出都當它不存在（時間軸上變淡、有斜線），位置還佔著。 */
(function(){
  const MS=new Set();
  const all=()=>{const s=new Set(MS);if(P.sel!=null&&P.clips.some(c=>c.id===P.sel))s.add(P.sel);return[...s].map(id=>P.clips.find(c=>c.id===id)).filter(Boolean);};
  const grpOf=c=>c&&c.grp?P.clips.filter(k=>k.grp===c.grp):c?[c]:[];
  function clear(){MS.clear();}
  function setMulti(list,add){if(!add){MS.clear();}for(const c of list)MS.add(c.id);if(list.length&&(!add||P.sel==null))P.sel=list[0].id;markSel();buildProps();}
  const _ms=markSel;markSel=function(){_ms.apply(this,arguments);document.querySelectorAll('.clip').forEach(d=>{const id=+d.dataset.id;if(MS.has(id))d.classList.add('on','multi');else d.classList.remove('multi');});};
  const _ce=clipEl;clipEl=function(c){const d=_ce.apply(this,arguments);if(MS.has(c.id))d.classList.add('on','multi');if(c.off){d.classList.add('off');d.title=(d.title?d.title+'\n':'')+'已停用（Shift+E 開回來）：畫面和聲音都不會出現';}if(c.grp){const g=el('span','grpMk','⛓');g.title='群組：點一下會選整組（Alt 點＝只選這一段，Ctrl+Shift+G 拆開）';d.prepend(g);}return d;};
  const st=document.createElement('style');st.textContent='.clip.multi{outline:2px solid #5ab0ff!important}.clip.off{opacity:.38;background-image:repeating-linear-gradient(135deg,transparent 0 6px,rgba(0,0,0,.35) 6px 9px)!important}.grpMk{font-size:10px;margin-right:3px;opacity:.85}.tlMarq{position:fixed;border:1px dashed #5ab0ff;background:rgba(90,176,255,.12);pointer-events:none;z-index:50}';document.head.append(st);
  /* 停用：畫的時候、播放聲音、匯出混音時暫時把它拿掉 */
  const without=fn=>function(){const off=P.clips.some(c=>c.off);if(!off)return fn.apply(this,arguments);const keep=P.clips;P.clips=keep.filter(c=>!c.off);try{const r=fn.apply(this,arguments);if(r&&r.then)return r.finally(()=>{if(P.clips!==keep&&P.clips.length<=keep.length)P.clips=keep;});P.clips=keep;return r;}catch(e){P.clips=keep;throw e;}};
  draw=without(draw);sync=without(sync);
  const _mix=mixAudio;mixAudio=async function(){if(!P.clips.some(c=>c.off))return _mix.apply(this,arguments);const keep=P.clips,saved=keep.filter(c=>c.off).map(c=>[c,c.mute]);saved.forEach(([c])=>c.mute=true);try{return await _mix.apply(this,arguments);}finally{saved.forEach(([c,m])=>c.mute=m);}};
  /* 點選：Shift 點＝加減；點到群組＝選整組（Alt＝只這段）；點到已選的其中一個＝保留多選（拖曳一起移） */
  const tool=()=>!P.etool||P.etool==='sel';
  document.addEventListener('pointerdown',e=>{if(e.button!==0||!tool())return;const d=e.target.closest&&e.target.closest('#tlScroll .clip');if(!d)return;if(e.target.closest('.hl,.hr,.fdh,.vkDot,.duckLine'))return;const c=P.clips.find(k=>k.id===+d.dataset.id);if(!c)return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey){e.stopImmediatePropagation();e.preventDefault();const g=e.altKey?[c]:grpOf(c),cur=new Set(all().map(k=>k.id)),on=g.every(k=>cur.has(k.id));
      if(on){g.forEach(k=>MS.delete(k.id));if(g.some(k=>k.id===P.sel)){const r=[...MS][0];P.sel=r!=null?r:null;if(r!=null)MS.delete(r);}}else{if(P.sel!=null&&P.sel!==c.id)MS.add(P.sel);g.forEach(k=>MS.add(k.id));P.sel=c.id;MS.delete(c.id);}markSel();buildProps();return;}
    const cur=all();if(cur.length>1&&cur.includes(c))return;clear();if(!e.altKey&&c.grp){grpOf(c).forEach(k=>{if(k.id!==c.id)MS.add(k.id);});setTimeout(markSel,0);}},true);
  /* 空白處：點一下＝跟以前一樣（取消選取、移播放頭），拖曳＝框選 */
  document.addEventListener('pointerdown',e=>{if(e.button!==0||!tool())return;const row=e.target.closest&&e.target.closest('#tlScroll .trow');if(!row||e.target!==row)return;e.stopImmediatePropagation();
    const x0=e.clientX,y0=e.clientY,add=e.shiftKey;let box=null;
    const mv=ev=>{if(!box&&Math.hypot(ev.clientX-x0,ev.clientY-y0)<6)return;if(!box){box=el('div','tlMarq');document.body.append(box);}const l=Math.min(x0,ev.clientX),t=Math.min(y0,ev.clientY);Object.assign(box.style,{left:l+'px',top:t+'px',width:Math.abs(ev.clientX-x0)+'px',height:Math.abs(ev.clientY-y0)+'px'});};
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);
      if(!box){P.sel=null;clear();if(P.selTrack){P.selTrack=null;buildHead();}markSel();buildProps();const r=row.getBoundingClientRect();seek(Math.max(0,(ev.clientX-r.left)/P.pps));return;}
      const R=box.getBoundingClientRect();box.remove();const hit=[...document.querySelectorAll('#tlScroll .clip')].filter(d=>{const b=d.getBoundingClientRect();return b.right>R.left&&b.left<R.right&&b.bottom>R.top&&b.top<R.bottom;}).map(d=>P.clips.find(c=>c.id===+d.dataset.id)).filter(c=>c&&!trackLocked(c));
      const ext=new Set();hit.forEach(c=>grpOf(c).forEach(k=>ext.add(k)));const list=[...ext];if(!list.length&&!add){P.sel=null;clear();markSel();buildProps();return;}
      if(add){const cur=all();setMulti([...new Set([...cur,...list])],false);}else setMulti(list,false);toast('選了 '+all().length+' 段（拖其中一段＝一起移，Delete＝一起刪，Ctrl+G＝包成群組）');};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  /* 一起移動 */
  const _cd=clipDrag;clipDrag=function(e,c,mode){const r=_cd.apply(this,arguments);const cur=all();if(mode!=='move'||cur.length<2||!cur.includes(c)||trackLocked(c)||e.altKey&&!tool())return r;
    const others=cur.filter(k=>k!==c&&!trackLocked(k)),o0=c.start,O=new Map(others.map(k=>[k,k.start])),minS=Math.min(...others.map(k=>k.start));let moved=false;
    const mv=()=>{let dt=c.start-o0;if(minS+dt<0)dt=-minS;if(dt!==c.start-o0)c.start=o0+dt;if(dt)moved=true;for(const[k,s]of O){k.start=s+dt;const d=document.querySelector(`.clip[data-id="${k.id}"]`);if(d)d.style.left=(k.start*P.pps)+'px';}if(moved)P._lbl='移動 '+cur.length+' 個片段';};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(!moved)return;const dt=c.start-o0,set=new Set(cur);
      for(const[k,s]of O)k.start=s+dt;const bad=cur.some(k=>P.clips.some(q=>!set.has(q)&&q.track===k.track&&(q.nest||0)===(k.nest||0)&&k.start<q.start+q.dur-1e-4&&q.start<k.start+k.dur-1e-4));
      if(bad){c.start=o0;for(const[k,s]of O)k.start=s;toast('有片段會蓋到別的片段，已放回原位（可以先把擋住的移開）');}
      hi--;P._lbl=bad?null:'移動 '+cur.length+' 個片段';commit();markSel();};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);return r;};
  /* 刪除、群組、停用 */
  function delMany(ripple){const cur=all().filter(c=>!trackLocked(c));if(!cur.length)return 0;const ids=new Set(cur.map(c=>c.id));for(const c of cur)if(c.kind==='nest')P.clips.forEach(k=>{if(k.nest===c.id)ids.add(k.id);});
    const gone=P.clips.filter(c=>ids.has(c.id));P.clips=P.clips.filter(c=>!ids.has(c.id));
    if(ripple)for(const c of gone.filter(c=>!c.nest).sort((a,b)=>b.start-a.start))P.clips.forEach(k=>{if(k.track===c.track&&(k.nest||0)===(c.nest||0)&&k.start>=c.start+c.dur-1e-4)k.start=Math.max(0,k.start-c.dur);});
    if(ripple&&!gone.some(c=>c.nest)){/* 其他軌道：每一段刪掉的時間只補一次 */const R=[];for(const c of gone.sort((a,b)=>a.start-b.start)){const p=R[R.length-1];if(p&&c.start<p.b+1e-4){p.b=Math.max(p.b,c.start+c.dur);p.t.add(c.track);}else R.push({a:c.start,b:c.start+c.dur,t:new Set([c.track])});}const st=new Set();for(const q of R.reverse())rippleOthers(q.t,q.a,q.b).forEach(n=>st.add(n));if(st.size)setTimeout(()=>toast('已刪除'+stuckMsg([...st])),0);}
    const n=cur.length;P.sel=null;clear();P._lbl=(ripple?'波紋刪除 ':'刪除 ')+n+' 個片段';commit();return n;}
  function group(list){list=list||all();list=list.filter(c=>!c.nest);if(list.length<2)throw new Error('至少要選 2 段才能包成群組（Shift 點或在空白處拖框選）');const g=uid++;list.forEach(c=>c.grp=g);P._lbl='群組 '+list.length+' 個片段';return{group:g,clips:list.map(c=>c.id)};}
  function ungroup(list){list=list||all();const gs=new Set(list.map(c=>c.grp).filter(Boolean));if(!gs.size)throw new Error('選的片段沒有群組');let n=0;P.clips.forEach(c=>{if(gs.has(c.grp)){delete c.grp;n++;}});P._lbl='拆開群組';return{clips:n};}
  function enable(list,on){list=(list||all()).filter(c=>!trackLocked(c));if(!list.length)throw new Error('沒有選取片段');const v=on==null?!list.every(c=>c.off):!on;list.forEach(c=>{if(v)c.off=true;else delete c.off;});P._lbl=(v?'停用 ':'啟用 ')+list.length+' 個片段';return{off:v,clips:list.length};}
  const typing=e=>{const t=e.target;return t&&(/INPUT|TEXTAREA|SELECT/.test(t.tagName)||t.isContentEditable);};
  addEventListener('keydown',e=>{if(typing(e))return;const k=e.key.toLowerCase();
    if((e.key==='Delete'||e.key==='Backspace')&&all().length>1){e.preventDefault();e.stopImmediatePropagation();delMany(e.shiftKey);return;}
    if((e.ctrlKey||e.metaKey)&&k==='g'&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();try{const r=e.shiftKey?ungroup():group();commit();toast(e.shiftKey?'已拆開群組':'已包成群組（'+r.clips.length+' 段）：點一下會選整組，拖曳一起移');}catch(x){toast(x.message);}return;}
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&k==='e'){if(!all().length)return;e.preventDefault();e.stopImmediatePropagation();try{const r=enable();commit();toast(r.off?'已停用 '+r.clips+' 段：畫面和聲音都不會出現，再按 Shift+E 開回來':'已重新啟用');}catch(x){toast(x.message);}return;}
    if((e.ctrlKey||e.metaKey)&&k==='a'&&!e.shiftKey&&!e.altKey&&document.activeElement===document.body){e.preventDefault();e.stopImmediatePropagation();const inG=c=>P.openNest?c.nest===P.openNest:!c.nest;setMulti(P.clips.filter(c=>inG(c)&&!trackLocked(c)),false);toast('全選 '+all().length+' 段');return;}
    if(e.key==='Escape'&&MS.size){clear();markSel();}},true);
  /* 屬性面板：選很多段時最上面顯示 */
  /* v591：剛放進來的新片段（從素材庫拖、貼上…）不要跟先前選的那幾段混在一起，不然接著按 Delete 會全部刪掉 */
  let known=new Set(P.clips.map(c=>c.id));const _cm0=commit;commit=function(){const n=P.clips.filter(c=>!known.has(c.id));if(MS.size&&n.some(c=>c.id===P.sel)&&![...MS].some(id=>n.some(c=>c.id===id)))clear();known=new Set(P.clips.map(c=>c.id));const r=_cm0.apply(this,arguments);if(n.length)markSel();return r;};
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);const cur=all(),c=sel();const host=document.querySelector('#props')||document.querySelector('#pProps');if(!host)return r;
    if(cur.length>1||c&&(c.grp||c.off)){const b=el('div','msBoxPR');b.style.cssText='padding:8px;border-bottom:1px solid var(--line,#444);display:flex;flex-wrap:wrap;gap:6px;align-items:center';
      b.append(el('b','',cur.length>1?'已選 '+cur.length+' 段':c.off?'這段已停用':'這段在群組裡'));if(cur.length>1&&window.prMultiEdit)b.append(prMultiEdit.ui());
      const B=(t,fn,tt)=>{const x=uiBtn(t,()=>{try{const v=fn();if(v!==false){commit();buildProps();}}catch(e){toast(e.message);}},tt);b.append(x);return x;};
      if(cur.length>1)B('包成群組',()=>group(),'Ctrl+G').id='bGrpPR';if(cur.some(k=>k.grp))B('拆開群組',()=>ungroup(),'Ctrl+Shift+G').id='bUngrpPR';
      B(cur.every(k=>k.off)?'啟用':'停用',()=>enable(),'Shift+E：停用的片段畫面和聲音都不會出現，位置還在').id='bOffPR';
      if(cur.length>1){B('全部刪除',()=>{delMany(false);return false;}).id='bDelMany';B('只選這一段',()=>{clear();markSel();}).id='bOnlyPR';}
      host.prepend(b);}return r;};
  const byIds=v=>(Array.isArray(v)?v:[v]).map(x=>P.clips.find(c=>c.id===+x)).filter(Boolean);
  reg('clips.select','一次選很多片段（之後可以一起移、刪、包成群組、停用）','clips（id 陣列，或 "all"）, add（加到目前選的）',a=>{const inG=c=>P.openNest?c.nest===P.openNest:!c.nest;const list=a.clips==='all'?P.clips.filter(c=>inG(c)&&!trackLocked(c)):byIds(a.clips||[]);if(a.add)setMulti([...new Set([...all(),...list])],false);else setMulti(list,false);return{nocommit:true,result:all().map(c=>c.id)};});
  reg('clips.move','把選取的片段一起往前／往後移','dt（秒，正＝往後）, clips',a=>{const cur=a.clips?byIds(a.clips):all();if(!cur.length)throw new Error('沒有選取片段');if(cur.some(trackLocked))throw new Error('有片段在鎖住的軌道上');let dt=+a.dt||0;const mn=Math.min(...cur.map(c=>c.start));if(mn+dt<0)dt=-mn;
    const set=new Set(cur),O=cur.map(c=>[c,c.start]);cur.forEach(c=>c.start+=dt);const bad=cur.some(k=>P.clips.some(q=>!set.has(q)&&q.track===k.track&&(q.nest||0)===(k.nest||0)&&k.start<q.start+q.dur-1e-4&&q.start<k.start+k.dur-1e-4));if(bad){O.forEach(([c,s])=>c.start=s);throw new Error('會蓋到別的片段，沒有移動');}P._lbl='移動 '+cur.length+' 個片段';return{dt,clips:cur.length};});
  reg('clips.delete','刪掉選取的所有片段','ripple（true＝後面往前補）, clips',a=>{if(a.clips)setMulti(byIds(a.clips),false);const n=delMany(!!a.ripple);if(!n)throw new Error('沒有可以刪的片段');return{nocommit:true,result:{deleted:n}};});
  reg('clips.group','把片段包成群組（點一下就選整組、一起移）','clips（不給＝目前選的）',a=>group(a.clips?byIds(a.clips):null));
  reg('clips.ungroup','拆開群組','clips（不給＝目前選的）',a=>ungroup(a.clips?byIds(a.clips):null));
  reg('clip.enable','停用／啟用片段（停用＝畫面和聲音都不出現，位置還在）','clips（不給＝目前選的）, on（true 啟用／false 停用，不給＝切換）',a=>enable(a.clips?byIds(a.clips):null,a.on));
  window.prMulti={all,set:setMulti,clear,group,ungroup,enable,delMany};
})();
/* v376 速度／長度對話框（像剪輯軟體的「速度／持續時間」Ctrl+R）：一次設好速度 %、長度、倒轉、保持音調、波紋編輯。
   有素材的片段（影片、聲音）：速度和長度連動＝素材用的範圍不變（span＝長度×速度），改速度長度跟著變、改長度速度跟著變；不連動＝只改長度（剪尾巴，不能超過素材）或只改速度（長度不變，用到的素材範圍變）。
   圖片、字幕：只改長度。關鍵影格照比例縮放時間。波紋編輯＝同軌後面的片段跟著移（影片 1 本來就會自動靠攏）；沒勾時變長會蓋到後面的就報錯。
   可以一次改很多段（v370 多選）：每段照自己的素材範圍算。 */
(function(){
  const LO=.1,HI=10;
  function parseT(s){s=String(s==null?'':s).trim();if(!s)return NaN;if(!s.includes(':'))return parseFloat(s);const p=s.split(':');const last=p.pop();let sec,fr=0;
    if(p.length>=2&&/^\d+$/.test(last)&&p.length===3){fr=+last;sec=+p.pop();}else{const q=last.split('.');sec=+q[0];fr=q[1]!=null?+q[1]:0;}
    let t=sec+fr/P.fps,mul=60;while(p.length){t+=(+p.pop())*mul;mul*=60;}return t;}
  const isSrc=c=>hasSrc(c)&&c.kind!=='nest',canSp=c=>isSrc(c)||c.kind==='nest';
  /* v524 巢狀整組變速、倒轉：直接改裡面每一段的位置、長度、速度（n.speed 只是記住現在幾倍，n.nrev＝整組倒著） */
  function nestSp(n,sp){const f=sp/(n.speed||1);if(Math.abs(f-1)<1e-6)return;const ms=P.clips.filter(c=>c.nest===n.id);if(!ms.length)return;
    for(const m of ms)if(isSrc(m)&&(mediaOf(m)||{}).kind!=='image'){const v=(m.speed||1)*f;if(v<LO||v>HI)throw new Error('巢狀裡有一段會變成 '+Math.round(v*100)+'%，超過 '+LO*100+'%～'+HI*100+'%');}
    const s0=Math.min(...ms.map(m=>m.start)),div=(o,k)=>{if(o[k])o[k]/=f;},ts=o=>{if(Array.isArray(o.kf))o.kf=o.kf.map(k=>({...k,t:k.t/f}));if(o.ek)o.ek=prEk.map(o.ek,t=>t/f);div(o,'fadeIn');div(o,'fadeOut');};
    for(const m of ms){m.start=s0+(m.start-s0)/f;m.dur/=f;if(isSrc(m)&&(mediaOf(m)||{}).kind!=='image')m.speed=Math.round((m.speed||1)*f*1e6)/1e6;ts(m);if(m.tr&&m.tr.d)m.tr={...m.tr,d:m.tr.d/f};}
    n.trimL=(n.trimL||0)/f;n.trimR=(n.trimR||0)/f;ts(n);n.dur/=f;n.speed=Math.round(sp*1e6)/1e6;place(n,ms);}
  function place(n,ms){const d=n.start-(Math.min(...ms.map(m=>m.start))+(n.trimL||0));ms.forEach(m=>m.start+=d);n._s=n.start;n._d=n.dur;}
  function nestRev(n){const ms=P.clips.filter(c=>c.nest===n.id);if(!ms.length)return;if(ms.some(m=>m.vr||m.ramp))throw new Error('巢狀裡有變速曲線的片段，不能整組倒轉');const s0=Math.min(...ms.map(m=>m.start)),e0=Math.max(...ms.map(m=>m.start+m.dur));
    for(const m of ms){m.start=s0+e0-(m.start+m.dur);if(isSrc(m)&&(mediaOf(m)||{}).kind!=='image'&&window.prReverse)prReverse(m,!m.rev);const D=m.dur;if(Array.isArray(m.kf))m.kf=kfRev(m.kf,D);if(m.ek){m.ek={...m.ek};for(const p in m.ek)m.ek[p]=kfRev(m.ek[p],D);}[m.fadeIn,m.fadeOut]=[m.fadeOut||0,m.fadeIn||0];}
    [n.trimL,n.trimR]=[n.trimR||0,n.trimL||0];if(n.nrev)delete n.nrev;else n.nrev=true;place(n,ms);}
  const list=()=>{const m=window.prMulti&&prMulti.all();const L=m&&m.length?m:[sel()].filter(Boolean);return L;};
  function apply(clips,o){o=o||{};clips=clips.filter(Boolean);if(!clips.length)throw new Error('先選一段片段');const out=[],skip=[];
    const link=o.link!==false;const saved=P.clips.map(c=>[c,c.start,c.dur,c.speed,c.kf,c.rev,c.pitch,c.ek]),nsv=clips.some(c=>c.kind==='nest')?P.clips.map(c=>[c,{...c}]):null;
    try{for(const c of clips){if(trackLocked(c)){skip.push('鎖住的軌道');continue;}if(c.ramp||c.remix){skip.push('有變速曲線／自動配長度的片段');continue;}
      const src=isSrc(c),m=mediaOf(c),e0=c.start+c.dur,d0=c.dur,sp0=c.speed||1;
      if(c.kind==='nest'){let sp=o.speed!=null?o.speed/100:o.dur!=null?sp0*d0/+o.dur:null;if(sp!=null){if(!(sp>=LO-1e-9&&sp<=HI+1e-9))throw new Error('速度要在 '+LO*100+'%～'+HI*100+'% 之間');nestSp(c,sp);}if(o.rev!=null&&!!c.nrev!==!!o.rev)nestRev(c);if(o.pitch!=null)for(const k of P.clips)if(k.nest===c.id&&isSrc(k)){if(o.pitch)delete k.pitch;else k.pitch='shift';}}else{
      if(src&&o.speed!=null){let sp=o.speed/100;if(!(sp>=LO-1e-9&&sp<=HI+1e-9))throw new Error('速度要在 '+LO*100+'%～'+HI*100+'% 之間');sp=Math.round(sp*1000)/1000;
        if(link){c.speed=sp;c.dur=d0*sp0/sp;}else{const room=m&&m.dur?(m.dur-c.in)/sp:Infinity;c.speed=sp;c.dur=Math.min(d0,room);}}
      if(o.dur!=null){let D=+o.dur;if(!(D>=.05))throw new Error('長度要大於 0.05 秒');
        if(src&&link&&o.speed==null){const span=c.dur*c.speed,sp=Math.round(span/D*1000)/1000;if(sp<LO||sp>HI)throw new Error('這個長度要 '+Math.round(span/D*100)+'% 速度，超過 '+LO*100+'%～'+HI*100+'%');c.speed=sp;c.dur=span/sp;}
        else{if(src&&m&&m.dur){const room=(m.dur-c.in)/c.speed;if(D>room+1e-6){D=room;skip.push('素材不夠長，'+(m.label||m.name)+' 最長 '+room.toFixed(2)+' 秒');}}c.dur=D;}}}
      if(src&&o.rev!=null&&!!c.rev!==!!o.rev){if(window.prReverse)prReverse(c,!!o.rev);}
      if(src&&o.pitch!=null){if(o.pitch)delete c.pitch;else c.pitch='shift';}
      const r=c.dur/d0;if(Math.abs(r-1)>1e-6&&c.ek&&src&&link)c.ek=prEk.map(c.ek,t=>t*r);if(Math.abs(r-1)>1e-6&&Array.isArray(c.kf)&&src&&link)c.kf=c.kf.map(k=>({...k,t:k.t*r}));else if(Array.isArray(c.kf))c.kf=c.kf.filter(k=>k.t<=c.dur+1e-6);
      const dE=c.start+c.dur-e0,isV1=c.track==='V1'&&!c.nest&&magnetOn,set=new Set(clips);
      if(Math.abs(dE)>1e-6&&!isV1){const after=P.clips.filter(k=>k!==c&&k.track===c.track&&(k.nest||0)===(c.nest||0)&&k.start>=e0-1e-4);
        if(o.ripple){after.forEach(k=>k.start=Math.max(0,k.start+dE));}else if(dE>0){const hit=after.find(k=>!set.has(k)&&k.start<c.start+c.dur-1e-4);if(hit)throw new Error('「'+((mediaOf(c)||{}).label||(mediaOf(c)||{}).name||'片段')+'」變長會蓋到後面的片段（勾「後面的片段跟著移」）');}}
      out.push({id:c.id,speed:Math.round(c.speed*1000)/10,dur:Math.round(c.dur*1000)/1000,rev:!!(c.rev||c.nrev)});}}
    catch(e){if(nsv)nsv.forEach(([c,b])=>{for(const k in c)if(!(k in b))delete c[k];Object.assign(c,b);});saved.forEach(([c,s,d,sp,kf,rv,pt,ek])=>{if(ek)c.ek=ek;c.start=s;c.dur=d;c.speed=sp;c.kf=kf;if(rv)c.rev=rv;else delete c.rev;if(pt)c.pitch=pt;else delete c.pitch;});throw e;}
    if(!out.length)throw new Error('沒有可以改的片段'+(skip.length?'（'+[...new Set(skip)].join('、')+'）':''));
    P._lbl='速度／長度'+(out.length>1?'（'+out.length+' 段）':'');return{clips:out,skipped:[...new Set(skip)]};}
  function dialog(){const L=list();if(!L.length){toast('先選一段片段');return;}const c=L[0],src=L.some(canSp),rv=k=>!!(k.rev||k.nrev);
    const d=document.createElement('dialog');d.className='sdDlg';d.style.cssText='padding:16px;border-radius:14px;min-width:330px;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444)';
    const same=(f)=>L.every(k=>f(k)===f(c));
    d.innerHTML=`<h3 style="margin:0 0 10px">速度／長度${L.length>1?'（'+L.length+' 段）':''}</h3>
      <div style="display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center">
      <label>速度</label><input id="sdSp" type="number" min="10" max="1000" step="1" ${src?'':'disabled'}><span>%</span>
      <label>長度</label><input id="sdDur" placeholder="00:05.12 或 5.5"><span id="sdDurH" style="font-size:12px;opacity:.7"></span></div>
      <label style="display:block;margin-top:10px"><input type="checkbox" id="sdLink" checked> 速度和長度連動（不連動＝只改其中一個）</label>
      <label style="display:block"><input type="checkbox" id="sdRev" ${src?'':'disabled'}> 倒著播放</label>
      <label style="display:block"><input type="checkbox" id="sdPitch" ${src?'':'disabled'}> 改速度時保持音調</label>
      <label style="display:block"><input type="checkbox" id="sdRip"> 後面的片段跟著移（波紋編輯）</label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${[25,50,200,400,1000].map(v=>`<button data-sp="${v}" ${src?'':'disabled'}>${v}%</button>`).join('')}</div>
      <p id="sdMsg" style="font-size:12px;opacity:.75;min-height:1em;margin:8px 0"></p>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button id="sdCancel">取消</button><button id="sdOk" class="pri">好</button></div>`;
    document.body.append(d);const g=id=>d.querySelector('#'+id);
    g('sdSp').value=same(k=>k.speed)?Math.round((c.speed||1)*1000)/10:'';if(!same(k=>k.speed))g('sdSp').placeholder='每段不一樣';
    g('sdDur').value=same(k=>Math.round(k.dur*1000))?tcStr(c.dur):'';if(!g('sdDur').value)g('sdDur').placeholder='每段不一樣';
    g('sdRev').checked=L.every(rv);g('sdPitch').checked=L.every(k=>k.pitch!=='shift');try{g('sdRip').checked=localStorage.getItem('raby_pr_sdrip')==='1';}catch(e){}
    let touched=null;const sp0=g('sdSp').value,du0=g('sdDur').value;
    const upd=()=>{const t=parseT(g('sdDur').value);g('sdDurH').textContent=isFinite(t)?t.toFixed(2)+' 秒':'';
      if(touched==='sp'&&g('sdLink').checked&&L.length===1&&canSp(c)){const v=parseFloat(g('sdSp').value);if(v>0){g('sdDur').value=tcStr(c.dur*c.speed/(v/100));g('sdDurH').textContent=(c.dur*c.speed/(v/100)).toFixed(2)+' 秒';}}
      if(touched==='du'&&g('sdLink').checked&&L.length===1&&canSp(c)&&isFinite(t)&&t>0)g('sdSp').value=Math.round(c.dur*c.speed/t*1000)/10;
      const v=parseFloat(g('sdSp').value);g('sdMsg').textContent=v>400?'超過 400% 時預覽播放可能不順，匯出正常':v&&v<25?'很慢時畫面會一格一格停（沒有補格）':'';};
    g('sdSp').oninput=()=>{touched='sp';upd();};g('sdDur').oninput=()=>{touched='du';upd();};d.querySelectorAll('[data-sp]').forEach(b=>b.onclick=()=>{g('sdSp').value=b.dataset.sp;touched='sp';upd();});upd();
    const close=()=>{d.close();d.remove();};g('sdCancel').onclick=close;d.addEventListener('cancel',e=>{e.preventDefault();close();});
    g('sdOk').onclick=()=>{const o={link:g('sdLink').checked,ripple:g('sdRip').checked};try{localStorage.setItem('raby_pr_sdrip',o.ripple?'1':'0');}catch(e){}
      if(src&&g('sdSp').value!==sp0&&g('sdSp').value!=='')o.speed=parseFloat(g('sdSp').value);
      if(g('sdDur').value!==du0&&g('sdDur').value!==''){const t=parseT(g('sdDur').value);if(!isFinite(t)){g('sdMsg').textContent='長度看不懂，請打 00:05.12 或 5.5';return;}if(!(o.speed!=null&&o.link))o.dur=t;}
      if(src){if(g('sdRev').checked!==L.every(rv))o.rev=g('sdRev').checked;if(g('sdPitch').checked!==L.every(k=>k.pitch!=='shift'))o.pitch=g('sdPitch').checked;}
      try{const r=apply(L,o);commit();buildProps();close();toast('已改 '+r.clips.length+' 段'+(r.skipped.length?'（'+r.skipped.join('、')+'）':''));}catch(e){g('sdMsg').textContent=e.message;}};
    d.showModal();setTimeout(()=>{(src?g('sdSp'):g('sdDur')).select();},30);
    d.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();g('sdOk').click();}e.stopPropagation();});return d;}
  addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey||e.key.toLowerCase()!=='r')return;const t=e.target;if(t&&(/INPUT|TEXTAREA|SELECT/.test(t.tagName)||t.isContentEditable))return;if(!list().length)return;e.preventDefault();e.stopImmediatePropagation();dialog();},true);
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);const c=sel();if(!c)return r;const sec=[...document.querySelectorAll('#props .psec')].find(s=>s.dataset.sec==='時間');const host=sec||document.querySelector('#props');if(!host||host.querySelector('#bSpeedDur'))return r;
    const b=uiBtn('速度／長度…',()=>dialog());b.id='bSpeedDur';b.title='Ctrl+R：一次設好速度 %、長度、倒轉、保持音調、後面的片段跟著移';host.append(b);return r;};
  reg('clip.speedDuration','速度／長度：設速度 %、長度、倒轉、保持音調、波紋編輯（可以一次改很多段）','clips（id 陣列，不給＝選取的）, speed（%，10-1000）, dur（秒或 "00:05.12"）, link（速度和長度連動，預設 true）, reverse, keepPitch, ripple',a=>{
    const L=a.clips?(Array.isArray(a.clips)?a.clips:[a.clips]).map(x=>P.clips.find(c=>c.id===+x)).filter(Boolean):list();
    const o={link:a.link,ripple:!!a.ripple};if(a.speed!=null)o.speed=+a.speed;if(a.dur!=null){o.dur=parseT(a.dur);if(!isFinite(o.dur))throw new Error('長度看不懂');}if(a.reverse!=null)o.rev=!!a.reverse;if(a.keepPitch!=null)o.pitch=!!a.keepPitch;
    return apply(L,o);});
  reg('clip.speedDurationDialog','打開速度／長度視窗（Ctrl+R）','',()=>{dialog();return{nocommit:true,result:true};});
  window.prSpeedDur={apply,dialog,parseT};
})();
/* v382 形狀圖形（像 Premiere 基本圖形、剪映的形狀）：矩形、圓角矩形、圓形、直線、箭頭、三角形、星形、對話框。
   做法跟 v240 圖卡一樣：素材是一張叫「形狀.png」的透明小圖（存檔、復原、拖曳、剪短都照一般圖片片段），片段多 c.shp={k,fill,stroke,sw,w,h,r,an,ad}；
   畫的時候照「片段內的時間」把形狀畫在畫面正中間（w／h＝畫面寬高 %），再交給 renderClip，所以位置（c.x／c.y）、縮放、旋轉、透明度、淡入淡出、關鍵影格、特效照用。
   進場動畫自己做：pop 彈出、draw 描出來（外框從頭畫到尾，畫完再填色）、grow 從左邊長出來、none。 */
const SHP_NAME='形狀.png';
const isShpClip=c=>!!c&&!!c.shp&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).name===SHP_NAME;
(function(){
  const KINDS={rect:'矩形',round:'圓角矩形',ellipse:'圓形',line:'直線',arrow:'箭頭',tri:'三角形',star:'星形',bubble:'對話框'};
  const DEF={rect:[40,22],round:[40,22],ellipse:[24,0],line:[40,0],arrow:[34,0],tri:[22,0],star:[24,0],bubble:[38,20]};
  const ANIM={none:'不要',pop:'彈出',draw:'描出來',grow:'從左邊長出來'};
  const ease=x=>x<=0?0:x>=1?1:1-Math.pow(1-x,3);const back=x=>{x=Math.max(0,Math.min(1,x));const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};
  let buf=null;
  function path(x,k,w,h,r){x.beginPath();const L=-w/2,T=-h/2;
    if(k==='rect')x.rect(L,T,w,h);else if(k==='round')x.roundRect(L,T,w,h,Math.min(r,w/2,h/2));else if(k==='ellipse')x.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
    else if(k==='line'){x.moveTo(L,0);x.lineTo(-L,0);}
    else if(k==='arrow'){const hd=Math.min(w*.35,h*2.2);x.moveTo(L,0);x.lineTo(-L,0);x.moveTo(-L-hd,-hd*.6);x.lineTo(-L,0);x.lineTo(-L-hd,hd*.6);}
    else if(k==='tri'){x.moveTo(0,T);x.lineTo(-L,-T);x.lineTo(L,-T);x.closePath();}
    else if(k==='star'){for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?.42:1;x[i?'lineTo':'moveTo'](Math.cos(a)*w/2*rr,Math.sin(a)*h/2*rr);}x.closePath();}
    else if(k==='bubble'){const rr=Math.min(r,w/4,h/3),th=h*.32;x.moveTo(L+rr,T);x.lineTo(-L-rr,T);x.arcTo(-L,T,-L,T+rr,rr);x.lineTo(-L,-T-rr);x.arcTo(-L,-T,-L-rr,-T,rr);x.lineTo(L+w*.36,-T);x.lineTo(L+w*.16,-T+th);x.lineTo(L+w*.22,-T);x.lineTo(L+rr,-T);x.arcTo(L,-T,L,-T-rr,rr);x.lineTo(L,T+rr);x.arcTo(L,T,L+rr,T,rr);x.closePath();}}
  const open=k=>k==='line'||k==='arrow';
  function draw(c,lt){const W=P.w,H=P.h;if(!buf)buf=document.createElement('canvas');if(buf.width!==W||buf.height!==H){buf.width=W;buf.height=H;}const x=buf.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);
    const s=c.shp,u=Math.min(W,H)/1080,w=Math.max(2,s.w/100*W),h=s.k==='ellipse'||s.k==='tri'||s.k==='star'?(s.h>0?s.h/100*H:w):open(s.k)?Math.max(8,(s.sw||8)*u*2):Math.max(2,s.h/100*H),ad=Math.max(.05,s.ad||.6),p=lt/ad;
    x.save();x.translate(W/2,H/2);x.lineJoin='round';x.lineCap='round';const sw=(s.sw||0)*u;
    if(s.an==='pop'){const k=back(p);x.scale(k,k);}
    if(s.an==='grow'&&p<1){x.beginPath();x.rect(-w/2-sw-2,-H,(w+sw*2+4)*ease(p),H*2);x.clip();}
    path(x,s.k,w,h,(s.r||0)*u);
    const fillOk=!open(s.k)&&s.fill&&s.fill!=='none';const strokeOk=sw>0&&s.stroke&&s.stroke!=='none'||open(s.k);
    if(s.an==='draw'&&p<1){const len=perim(s.k,w,h);x.setLineDash([len*ease(p),len*2]);x.strokeStyle=open(s.k)?(s.fill&&s.fill!=='none'?s.fill:s.stroke||'#fff'):(s.stroke&&s.stroke!=='none'?s.stroke:s.fill);x.lineWidth=Math.max(sw,3*u);x.stroke();x.restore();return buf;}
    if(fillOk){x.fillStyle=s.fill;x.fill();}
    if(strokeOk){x.strokeStyle=open(s.k)?(s.fill&&s.fill!=='none'?s.fill:s.stroke||'#fff'):s.stroke;x.lineWidth=open(s.k)?Math.max(sw,2*u):sw;x.stroke();}
    x.restore();return buf;}
  function perim(k,w,h){if(k==='ellipse')return Math.PI*(3*(w+h)/2-Math.sqrt((3*w/2+h/2)*(w/2+3*h/2)));if(k==='line')return w;if(k==='arrow')return w*1.6;if(k==='tri')return w+2*Math.hypot(w/2,h);if(k==='star')return (w+h)*2.6;return 2*(w+h);}
  const _dv=drawVisual;drawVisual=function(c,sp){if(!isShpClip(c))return _dv.apply(this,arguments);const lt=P.t-c.start;if(lt<0||lt>c.dur)return;const src=draw(c,lt);const keep=c.fit;c.fit='cover';try{renderClip(ctx,P.w,P.h,c,src,P.w,P.h,P.t,sp);}finally{c.fit=keep;}};
  async function file(){const c=document.createElement('canvas');c.width=16;c.height=9;const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],SHP_NAME,{type:'image/png'});}
  const col=(v,d)=>v==null?d:v==='none'||v===''?'none':/^#[0-9a-f]{3,8}$/i.test(String(v))?String(v):(()=>{throw new Error('顏色要用 #色碼 或 none');})();
  function norm(s,a){if(a.kind!=null){if(!KINDS[a.kind])throw new Error('kind 要是 '+Object.keys(KINDS).join('、'));s.k=a.kind;}
    if(a.fill!=null)s.fill=col(a.fill);if(a.stroke!=null)s.stroke=col(a.stroke);if(a.strokeWidth!=null)s.sw=Math.max(0,Math.min(80,+a.strokeWidth||0));
    if(a.w!=null)s.w=Math.max(1,Math.min(200,+a.w));if(a.h!=null)s.h=Math.max(0,Math.min(200,+a.h));if(a.radius!=null)s.r=Math.max(0,Math.min(400,+a.radius));
    if(a.anim!=null){if(!ANIM[a.anim])throw new Error('anim 要是 none、pop、draw、grow');s.an=a.anim;}if(a.animDur!=null)s.ad=Math.max(.1,Math.min(5,+a.animDur));return s;}
  async function add(a){a=a||{};const k=a.kind||'round';if(!KINDS[k])throw new Error('kind 要是 '+Object.keys(KINDS).join('、'));const at=a.at!=null?numv(a.at,0,7200,P.t):P.t,d=a.dur!=null?numv(a.dur,.3,7200,4):4;
    let m=P.media.find(x=>x.name===SHP_NAME&&x.kind==='image'&&!x.missing);if(!m){await importMedia([await file()]);m=P.media.filter(x=>x.name===SHP_NAME&&x.kind==='image').pop();}if(!m)throw new Error('形狀做不出來');
    const free=t=>!P.clips.some(c=>c.track===t.id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3);const up=vTracksUp().map(t=>t.id),used=up.filter(id=>P.clips.some(c=>c.track===id&&!c.nest&&c.start<at+d&&c.start+c.dur>at));const top=used.length?Math.max(...used.map(id=>up.indexOf(id))):-1;
    let tr=(a.track!=null?[TRACKS.find(t=>t.id===a.track||t.name===a.track)]:up.slice(top+1).map(id=>TRACKS.find(t=>t.id===id))).find(t=>t&&t.kind==='v'&&!t.lock&&free(t));if(!tr){if(a.track!=null)throw new Error('那條軌道這段時間有東西或鎖住了');tr=addTrack('v');}
    const c=mkClip(m,tr.id,at);c.dur=d;c.fit='cover';c.inT='none';c.outT='fade';c.fadeOut=.25;
    const[dw,dh]=DEF[k];c.shp=norm({k,fill:open(k)?'#ffffff':'#ff4d8d',stroke:'none',sw:open(k)?10:0,w:dw,h:dh,r:k==='round'?36:k==='bubble'?40:0,an:open(k)?'draw':'pop',ad:.6},a);
    if(a.x!=null)c.x=Math.max(-100,Math.min(100,+a.x));if(a.y!=null)c.y=Math.max(-100,Math.min(100,+a.y));
    P.clips.push(c);P.sel=c.id;P.noWelcome=true;P._lbl='加形狀：'+KINDS[c.shp.k];commit();buildTL&&buildTL();buildProps&&buildProps();return c.id;}
  function set(c,a){if(!isShpClip(c))throw new Error('要選一段形狀');const s=norm({...c.shp},a);c.shp=s;if(a.x!=null)c.x=Math.max(-100,Math.min(100,+a.x));if(a.y!=null)c.y=Math.max(-100,Math.min(100,+a.y));return s;}
  window.prShape={add,set,draw,KINDS};
  reg('shape.add','加形狀（矩形、圓角矩形、圓形、直線、箭頭、三角形、星形、對話框）','kind（rect/round/ellipse/line/arrow/tri/star/bubble）, fill（#色碼 或 none）, stroke, strokeWidth（像素，以 1080 為準）, w, h（畫面寬／高 %；圓、三角形、星形 h 不給＝跟寬一樣）, radius（圓角）, anim（none/pop/draw/grow）, animDur, x, y（離中間，畫面 %）, at, dur, track',a=>add(a));
  reg('shape.set','改形狀的種類、顏色、外框、大小、動畫','clip（不給＝選取的）＋shape.add 的欄位',a=>{a=a||{};const c=a.clip?P.clips.find(x=>x.id===+a.clip):sel();const r=set(c,a);P._lbl='改形狀';return r;});
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!isShpClip(c))return;const B=$('#props'),hd=B.querySelector('h4');if(hd)hd.textContent='形狀：'+KINDS[c.shp.k];const bn=$('#bNest');if(bn)bn.remove();
    const box=el('div','shpBox');box.style.cssText='margin:4px 0 10px;display:grid;gap:6px';const s=c.shp;
    const row=(lab,inp)=>{const r=el('label');r.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px';const t=el('span','',lab);t.style.width='56px';r.append(t,inp);return r;};
    const ch=(q,v,re)=>{set(c,{[q]:v});P._lbl='改形狀';commit();if(re)buildProps();};
    const sk=el('select');Object.entries(KINDS).forEach(([v,n])=>sk.append(new Option(n,v)));sk.value=s.k;sk.dataset.shp='kind';sk.onchange=()=>{ch('kind',sk.value,1);sk.blur();buildTL&&buildTL();};box.append(row('種類',sk));
    const cc=(q,n)=>{const w=el('span');w.style.cssText='display:flex;gap:6px;align-items:center';const i=el('input');i.type='color';i.value=/^#[0-9a-f]{6}$/i.test(s[q])?s[q]:'#ffffff';i.dataset.shp=q;i.onchange=()=>ch(q,i.value,1);
      const no=el('label');no.style.cssText='display:flex;gap:3px;align-items:center;width:auto';const nb=el('input');nb.type='checkbox';nb.checked=s[q]==='none';nb.dataset.shp=q+'None';nb.onchange=()=>ch(q,nb.checked?'none':i.value,1);no.append(nb,'不要');w.append(i,no);box.append(row(n,w));};
    if(!open(s.k))cc('fill','填色');else{const i=el('input');i.type='color';i.value=/^#[0-9a-f]{6}$/i.test(s.fill)?s.fill:'#ffffff';i.dataset.shp='fill';i.onchange=()=>ch('fill',i.value);box.append(row('線的顏色',i));}
    if(!open(s.k))cc('stroke','外框');
    const rng=(q,n,min,max,key)=>{const w=el('span');w.style.cssText='display:flex;gap:6px;align-items:center;flex:1';const i=el('input');i.type='range';i.min=min;i.max=max;i.value=s[q]||0;i.style.flex='1';i.dataset.shp=key;const v=el('span','val',String(s[q]||0));
      i.oninput=()=>{v.textContent=i.value;set(c,{[key]:+i.value});};i.onchange=()=>{P._lbl='改形狀';commit();};w.append(i,v);box.append(row(n,w));};
    rng('sw',open(s.k)?'線粗':'外框粗',0,80,'strokeWidth');rng('w','寬（%）',1,200,'w');if(!open(s.k))rng('h',s.k==='ellipse'||s.k==='tri'||s.k==='star'?'高（0＝等寬）':'高（%）',0,200,'h');if(s.k==='round'||s.k==='bubble')rng('r','圓角',0,400,'radius');
    const sa=el('select');Object.entries(ANIM).forEach(([v,n])=>sa.append(new Option(n,v)));sa.value=s.an||'none';sa.dataset.shp='anim';sa.onchange=()=>{ch('anim',sa.value);sa.blur();};box.append(row('進場',sa));
    const t=el('p','','位置、大小、旋轉、透明度和關鍵影格用下面「畫面」那段；「描出來」會先畫外框再填色。');t.style.cssText='color:var(--mut);font-size:12px;margin:0';box.append(t);
    if(hd)hd.after(box);else B.prepend(box);};
  /* 時間軸按鈕＋顯示 */
  const ref=$('#bGfx')||$('#bAdjL')||$('#bSticker');if(ref){const b=el('button',ref.className,'形狀');b.id='bShape';b.title='矩形、圓形、直線、箭頭、星形、對話框';b.onclick=async()=>{const r=await rabyChoose('加哪一種形狀？（放在播放頭）',Object.entries(KINDS).map(([v,n])=>[v,n]));if(r){try{await add({kind:r});}catch(e){toast(e.message);}}};ref.after(b);}
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);if(!isShpClip(c))return;if(d.firstChild&&d.firstChild.nodeType===3)d.firstChild.nodeValue='◆ '+KINDS[c.shp.k];d.style.background='repeating-linear-gradient(135deg,#3a8f7a 0 8px,#2f7d6a 8px 16px)';});return r;};
})();
/* ===== v388 調色前後對照（分割、並排、跟參考畫面並排），學調色面板的「比較檢視」 ===== */
(function(){
  const CS={on:false,mode:'split',pos:.5,ref:null,refT:null};
  /* 拿掉調色：亮度對比飽和、色溫色調亮部陰影、自動調色、色輪曲線、LUT、HSL、顏色比對 */
  function strip(c){const s={f:c.f};CK.forEach(k=>s[k]=c[k]);const f=Object.assign({},c.f||{});f.br=100;f.ct=100;f.sa=100;['tp','tn','hi','sh','lv','cw','cvp'].forEach(k=>delete f[k]);c.f=f;CK.forEach(k=>delete c[k]);return s;}
  const CK=['lut','hsl','cm','hq','hc','vib'];function back(c,s){c.f=s.f;CK.forEach(k=>{if(s[k]!==undefined)c[k]=s[k];else delete c[k];});}
  const graded=c=>{const f=c.f||{};return f.br!==100&&f.br!=null||f.ct!==100&&f.ct!=null||f.sa!==100&&f.sa!=null||f.tp||f.tn||f.hi||f.sh||f.lv||f.cw||f.cvp||CK.some(k=>c[k]);};
  let B=null,A=null;const cnv=(c,w,h)=>{if(!c)c=document.createElement('canvas');if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c;};
  function label(x,t,X,Y,al){const dw=cv.getBoundingClientRect().width||cv.width,s=Math.max(11,Math.round(12*cv.width/dw));x.font='600 '+s+'px system-ui,sans-serif';const w=x.measureText(t).width+s;x.fillStyle='rgba(0,0,0,.55)';const xx=al==='r'?X-w:X;x.fillRect(xx,Y,w,s*1.5);x.fillStyle='#fff';x.textBaseline='middle';x.fillText(t,xx+s/2,Y+s*.75);}
  function fitIn(x,img,X,Y,W,H){const k=Math.min(W/img.width,H/img.height),w=img.width*k,h=img.height*k;x.drawImage(img,X+(W-w)/2,Y+(H-h)/2,w,h);}
  const _d=draw;draw=function(){
    if(!CS.on||exporting||fullDraw.on)return _d.apply(this,arguments);
    const T=P.t,act=P.clips.filter(c=>T>=c.start&&T<c.start+c.dur&&c.kind!=='text');let r;
    if(CS.mode!=='ref'){const sv=act.map(c=>[c,strip(c)]);RK=-1;try{r=_d.apply(this,arguments);}finally{sv.forEach(([c,s])=>back(c,s));}
      if(RK===-1)return r;B=cnv(B,cv.width,cv.height);B.getContext('2d').drawImage(cv,0,0);}
    RK=-1;r=_d.apply(this,arguments);if(RK===-1)return r;
    const x=ctx,W=cv.width,H=cv.height,m=Math.round(6*W/(cv.getBoundingClientRect().width||W));x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.filter='none';
    if(CS.mode==='split'){const sx=Math.round(CS.pos*W);x.drawImage(B,0,0,sx,H,0,0,sx,H);x.fillStyle='#fff';x.fillRect(sx-1,0,2,H);
      x.beginPath();x.arc(sx,H/2,Math.max(8,W*.012),0,Math.PI*2);x.fill();label(x,'調色前',m,m);label(x,'調色後',W-m,m,'r');}
    else{A=cnv(A,W,H);A.getContext('2d').drawImage(cv,0,0);x.fillStyle='#111';x.fillRect(0,0,W,H);const side=W>=H,hw=side?W/2:W,hh=side?H:H/2;
      const L=CS.mode==='ref'?CS.ref:B;if(L)fitIn(x,L,0,0,hw,hh);else{x.fillStyle='#555';x.font=Math.round(Math.min(W,H)*.03)+'px system-ui';x.fillText('按「目前這格設成參考」',m*2,hh/2);}
      fitIn(x,A,side?hw:0,side?0:hh,hw,hh);x.fillStyle='#fff';side?x.fillRect(hw-1,0,2,H):x.fillRect(0,hh-1,W,2);
      label(x,CS.mode==='ref'?'參考 '+(CS.refT!=null?fmtT(CS.refT):''):'調色前',m,m);label(x,CS.mode==='ref'?'目前 '+fmtT(T):'調色後',side?W-m:W-m,side?m:hh+m,'r');}
    x.restore();return r;};
  const fmtT=t=>{const s=Math.max(0,t);return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+String(Math.floor(s%1*100)).padStart(2,'0');};
  function redraw(){draw.ok=false;try{draw();}catch(e){}}
  function setRef(){const sv=CS.on;CS.on=false;draw.ok=false;try{fullDraw.on=true;draw();}finally{fullDraw.on=false;CS.on=sv;}CS.ref=cnv(null,cv.width,cv.height);CS.ref.getContext('2d').drawImage(cv,0,0);CS.refT=P.t;redraw();return CS.refT;}
  /* 畫面上的小工具列 */
  let bar=null;function ui(){if(!bar){bar=document.createElement('div');bar.className='cmpBar';bar.style.cssText='position:absolute;left:8px;top:8px;z-index:30;display:flex;gap:6px;align-items:center;background:rgba(20,20,24,.88);border:1px solid var(--line,#333);border-radius:10px;padding:5px 8px;font-size:12px;color:#ddd';
      bar.innerHTML='<b style="font-weight:600">調色對照</b><select class="cm" title="對照方式"><option value="split">分割（拖白線）</option><option value="side">左右並排</option><option value="ref">跟參考畫面並排</option></select><button class="rf" title="把目前這一格存成參考（之後跳到別段比較顏色）">目前這格設成參考</button><button class="x" title="關掉對照">✕</button>';
      bar.querySelector('.cm').onchange=e=>set({mode:e.target.value});bar.querySelector('.rf').onclick=()=>{setRef();if(CS.mode!=='ref')set({mode:'ref'});toast('已存參考畫面：'+fmtT(CS.refT));};bar.querySelector('.x').onclick=()=>set({on:false});
      const pv=$('#pv');if(getComputedStyle(pv).position==='static')pv.style.position='relative';pv.append(bar);}
    bar.style.display=CS.on?'flex':'none';bar.querySelector('.cm').value=CS.mode;bar.querySelector('.rf').style.display=CS.mode==='ref'?'':'none';if(btn)btn.classList.toggle('on',CS.on);}
  function set(o){if(o.mode!=null){if(!['split','side','ref'].includes(o.mode))throw new Error('mode 要 split（分割）、side（並排）、ref（跟參考畫面）');CS.mode=o.mode;if(o.on==null)o.on=true;}
    if(o.pos!=null)CS.pos=clamp(+o.pos,0,1);if(o.on!=null)CS.on=!!o.on;ui();redraw();return state();}
  const state=()=>({on:CS.on,mode:CS.mode,pos:Math.round(CS.pos*1000)/1000,ref:CS.refT,graded:P.clips.filter(c=>P.t>=c.start&&P.t<c.start+c.dur&&graded(c)).length});
  /* 拖分割線 */
  window.addEventListener('pointerdown',e=>{if(!CS.on||CS.mode!=='split'||e.target!==cv||e.button!==0)return;const r=cv.getBoundingClientRect(),lx=r.left+CS.pos*r.width;if(Math.abs(e.clientX-lx)>14)return;
    e.preventDefault();e.stopPropagation();const mv=ev=>{CS.pos=clamp((ev.clientX-r.left)/r.width,0,1);redraw();},up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);};window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);},true);
  let btn=null;const ref=$('#bBurn')||$('#bGuides')||$('#bScopes');if(ref){btn=document.createElement('button');btn.className=ref.className.replace(/\bon\b/,'');btn.id='bCompare';btn.textContent='調色對照';btn.title='預覽上看調色前後（分割、並排），或跟另一段的參考畫面並排比較顏色（匯出不會有）';btn.onclick=()=>set({on:!CS.on});ref.after(btn);}
  window.prCompare={set,setRef,state,strip,back};
  reg('view.compare','調色前後對照（預覽用，匯出不會有）','on, mode（split 分割／side 並排／ref 跟參考畫面）, pos（分割線 0-1）, setRef（true＝目前這格設成參考）',a=>{a=a||{};if(a.setRef)setRef();const r=set({on:a.on!=null?a.on:(a.mode||a.pos!=null||a.setRef?true:!CS.on),mode:a.mode||(a.setRef&&!a.mode?'ref':undefined),pos:a.pos});return{nocommit:true,result:r};});
})();

/* v394 補上所有空隙＋刪掉空的軌道＋跳到上／下一個空隙（像剪輯軟體的「關閉空隙」「刪除空軌道」），做法自己寫：
   每條軌道照時間排（巢狀裡的成員跟著巢狀走，不另外算），片段一個接一個往前靠，鎖住的軌道不動；影片 1 本來就會自動靠攏。 */
(function(){
  const EPS=.04;
  const top=tr=>P.clips.filter(k=>k.track===tr&&!k.nest).sort((a,b)=>a.start-b.start);
  function gapsOf(tr,lead){const cs=top(tr),g=[];let cur=0,first=true;for(const k of cs){if(k.start-cur>EPS&&(lead||!first))g.push({track:tr,a:cur,b:k.start});cur=Math.max(cur,k.start+k.dur);first=false;}return g;}
  function list(o){o=o||{};const lead=o.lead!==false;const ts=TRACKS.filter(t=>t.kind!=='t'&&(!o.tracks||o.tracks.includes(t.id)));return ts.flatMap(t=>gapsOf(t.id,lead).map(g=>({...g,len:+(g.b-g.a).toFixed(3)})));}
  function closeAll(o){o=o||{};const lead=o.lead!==false;let ts=TRACKS.filter(t=>t.kind!=='t');
    if(o.tracks){const want=o.tracks.map(String);const bad=want.filter(x=>!trackOf(x));if(bad.length)throw new Error('沒有這條軌道：'+bad.join('、'));ts=ts.filter(t=>want.includes(t.id));}
    let n=0,sec=0;const locked=[],tr=[];
    for(const t of ts){const g=gapsOf(t.id,lead);if(!g.length)continue;if(t.lock){locked.push(t.name);continue;}
      let cur=0,first=true;for(const k of top(t.id)){const want=(first&&!lead)?k.start:cur;if(k.start-want>EPS){sec+=k.start-want;k.start=+want.toFixed(4);n++;}cur=Math.max(cur,k.start+k.dur);first=false;}
      tr.push(t.name);}
    if(!n){if(locked.length)throw new Error('有空隙的軌道都鎖住了：'+locked.join('、'));return{gaps:0,seconds:0,tracks:[],locked};}
    window.nestFix&&nestFix();P._lbl='補上所有空隙';commit();
    toast('補上 '+n+' 個空隙、共 '+sec.toFixed(2)+' 秒'+(locked.length?'（鎖住的不動：'+locked.join('、')+'）':''));
    return{gaps:n,seconds:+sec.toFixed(3),tracks:tr,locked};}
  function dropEmpty(o){o=o||{};const gone=[];for(const t of [...TRACKS]){if(t.id==='T1'||t.id==='V1'||t.id==='A1')continue;if(o.kind&&t.kind!==o.kind)continue;if(P.clips.some(c=>c.track===t.id))continue;TRACKS=TRACKS.filter(x=>x!==t);gone.push(t.name);}
    if(!gone.length)return{removed:[]};P._lbl='刪掉空的軌道';commit();toast('刪掉 '+gone.length+' 條空的軌道');return{removed:gone};}
  function jump(dir,o){o=o||{};const tr=o.track||P.selTrack||(P.sel&&(P.clips.find(c=>c.id===P.sel)||{}).track)||null;const g=list({tracks:tr?[tr]:null}).map(x=>x.a);
    const ts=[...new Set(g.map(a=>+a.toFixed(3)))].sort((a,b)=>a-b);const t=P.t;const to=dir>0?ts.find(a=>a>t+1e-3):[...ts].reverse().find(a=>a<t-1e-3);if(to==null){toast(dir>0?'後面沒有空隙了':'前面沒有空隙了');return null;}seek(to);return to;}
  window.prGaps={list,closeAll,dropEmpty,jump};
  reg('gaps.closeAll','補上所有空隙：每條軌道的片段一個接一個往前靠（鎖住的軌道不動）','tracks（軌道陣列，不給＝全部）, lead（false＝最前面的空白留著）',a=>{const tr=a.tracks?(Array.isArray(a.tracks)?a.tracks:[a.tracks]):(a.track?[a.track]:null);return{nocommit:true,result:closeAll({tracks:tr,lead:a.lead})};});
  reg('gaps.list','列出所有空隙','tracks, lead',a=>({nocommit:true,result:list({tracks:a.tracks?(Array.isArray(a.tracks)?a.tracks:[a.tracks]):null,lead:a.lead})}));
  reg('tracks.removeEmpty','刪掉空的軌道（影片 1、音訊 1、字幕軌留著）','kind（v／a，不給＝都刪）',a=>({nocommit:true,result:dropEmpty({kind:a.kind})}));
  reg('gap.next','播放頭跳到下一個空隙（有選軌道或片段＝只看那條）','track',a=>({nocommit:true,result:jump(1,a)}));
  reg('gap.prev','播放頭跳到上一個空隙','track',a=>({nocommit:true,result:jump(-1,a)}));
  const ref=$('#bVO')||$('#bAdjL');if(ref){const b=el('button',ref.className,'空隙');b.id='bGaps';b.title='補上所有空隙、刪掉空的軌道、跳到下一個空隙';
    b.onclick=async()=>{const n=list().length;const r=await rabyChoose('空隙和空軌道（現在有 '+n+' 個空隙）',[['all','補上所有軌道的空隙'],['sel','只補選取的軌道'+(P.selTrack?'（'+(trackOf(P.selTrack)||{}).name+'）':'（先點左邊的軌道名稱）')],['keep','補空隙，但每條軌道最前面的空白留著'],['next','跳到下一個空隙'],['prev','跳到上一個空隙'],['empty','刪掉空的軌道']]);
      try{if(r==='all')closeAll({});else if(r==='keep')closeAll({lead:false});else if(r==='sel'){if(!P.selTrack)return toast('先點左邊的軌道名稱選一條軌道');closeAll({tracks:[P.selTrack]});}else if(r==='next')jump(1);else if(r==='prev')jump(-1);else if(r==='empty'){const x=dropEmpty({});if(!x.removed.length)toast('沒有空的軌道');}}catch(e){toast(e.message);}};
    ref.after(b);}
})();

/* v400 用滴管選顏色範圍再調（像調色面板的 HSL 次要調整：先在畫面上點要改的顏色，範圍照色相／飽和度／明暗圈出來，只調那一塊）。
   c.hq={h 中心色相,hr 色相範圍±度,s0,s1 飽和度範圍,l0,l1 明暗範圍（0-1）,soft 邊緣柔和 0-100,inv 反過來,show 只看範圍（白＝選到）,
   exp 曝光,con 對比,sat 飽和度,tp 色溫,tn 色調,hue 色相偏移（-100～100）}。跟 v228 一樣做成 33 格 3D LUT 用 rabyLut.apply，預覽和匯出一樣。 */
(function(){
  const N=33,CACHE=new Map(),pool=new Map();
  const {rgb2hsl,hsl2rgb}=(()=>{function a(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;}return[h,s,l];}
    function b(h,s,l){h=((h%360)+360)%360/360;if(s<=0)return[l,l,l];const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=t=>{t<0&&(t+=1);t>1&&(t-=1);return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};return[f(h+1/3),f(h),f(h-1/3)];}return{rgb2hsl:a,hsl2rgb:b};})();
  const DEF={h:0,hr:25,s0:.12,s1:1,l0:.06,l1:.96,soft:40,inv:false,show:false,exp:0,con:0,sat:0,tp:0,tn:0,hue:0};
  const ss=(a,b,x)=>{if(b<=a)return x>=b?1:0;const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  function wOf(q,h,s,l){const sf=.02+q.soft/100*.25,hs=4+q.soft/100*40;let d=Math.abs(((h-q.h)%360+540)%360-180);
    const wh=1-ss(q.hr,q.hr+hs,d),wsat=ss(q.s0-sf,q.s0,s)*(1-ss(q.s1,q.s1+sf,s)),wl=ss(q.l0-sf,q.l0,l)*(1-ss(q.l1,q.l1+sf,l));let w=wh*wsat*wl;return q.inv?1-w:w;}
  function active(q){return q&&(q.show||q.exp||q.con||q.sat||q.tp||q.tn||q.hue);}
  function build(q0,forShow){const q={...DEF,...q0},key='hq'+JSON.stringify(q)+(forShow?'s':'');if(CACHE.has(key))return CACHE.get(key);const rgb=new Uint8Array(N*N*N*3);
    for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){let R=r/(N-1),G=g/(N-1),B=b/(N-1);const[h,s,l]=rgb2hsl(R,G,B),w=wOf(q,h,s,l);let o;
      if(forShow){const v=w;o=[v,v,v];}
      else if(w<=0)o=[R,G,B];
      else{let x=[R,G,B];const e=Math.pow(2,q.exp/100*w);x=x.map(v=>v*e);x[0]+=q.tp/100*.12*w;x[2]-=q.tp/100*.12*w;x[1]-=q.tn/100*.1*w;
        const c=1+q.con/100*w;x=x.map(v=>(v-.5)*c+.5);x=x.map(v=>Math.max(0,Math.min(1,v)));
        if(q.sat||q.hue){let[h2,s2,l2]=rgb2hsl(...x);h2+=q.hue/100*60*w;s2=Math.max(0,Math.min(1,q.sat>=0?s2+(1-s2)*q.sat/100*w*.6:s2*(1+q.sat/100*w)));x=hsl2rgb(h2,s2,l2);}o=x;}
      const i=(r+g*N+b*N*N)*3;rgb[i]=Math.round(o[0]*255);rgb[i+1]=Math.round(o[1]*255);rgb[i+2]=Math.round(o[2]*255);}
    const L={n:N,rgb,key};if(CACHE.size>30)CACHE.clear();CACHE.set(key,L);return L;}
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&active(c.hq)&&window.rabyLut&&src){const show=c.hq.show&&!exporting&&!fullDraw.on;
      const o=rabyLut.apply(src,sw,sh,build(c.hq,show),1);if(o){let k=pool.get(c.id);if(!k){k=document.createElement('canvas');pool.set(c.id,k);if(pool.size>24)pool.delete(pool.keys().next().value);}if(k.width!==o.width||k.height!==o.height){k.width=o.width;k.height=o.height;}const kx=k.getContext('2d');kx.clearRect(0,0,k.width,k.height);kx.drawImage(o,0,0);src=k;}}
    return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  function vid(c){return c&&kindOf(c)==='v'&&c.kind!=='text';}
  function set(c,a){const q={...DEF,...(c.hq||{})};const NM={h:'hue0',hr:'range',s0:'sat0',s1:'sat0',l0:'light0',l1:'light0',soft:'soft',exp:'exposure',con:'contrast',sat:'saturation',tp:'temp',tn:'tint',hue:'hueShift'};const num=(k,v,lo,hi)=>{if(v==null)return;v=+v;if(!isFinite(v))throw new Error(NM[k]+' 要是數字');q[k]=clamp(v,lo,hi);};
    if(a.color){const m=/^#?([0-9a-f]{6})$/i.exec(String(a.color));if(!m)throw new Error('color 要是 #色碼');const n=parseInt(m[1],16),[h,s,l]=rgb2hsl((n>>16)/255,(n>>8&255)/255,(n&255)/255);center(q,h,s,l);}
    num('h',a.hue0,0,360);num('hr',a.range,2,180);if(a.sat0!=null){num('s0',a.sat0[0],0,1);num('s1',a.sat0[1],0,1);}if(a.light0!=null){num('l0',a.light0[0],0,1);num('l1',a.light0[1],0,1);}
    num('soft',a.soft,0,100);num('exp',a.exposure,-200,200);num('con',a.contrast,-100,100);num('sat',a.saturation,-100,100);num('tp',a.temp,-100,100);num('tn',a.tint,-100,100);num('hue',a.hueShift,-100,100);
    if(a.invert!=null)q.inv=!!a.invert;if(a.show!=null)q.show=!!a.show;c.hq=q;return q;}
  function center(q,h,s,l){q.h=Math.round(h);if(s<.08)throw new Error('這個顏色幾乎是灰色，請點有顏色的地方（例如膚色、天空、衣服）');q.s0=+Math.max(.04,s-.35).toFixed(2);q.s1=1;q.l0=+Math.max(0,l-.32).toFixed(2);q.l1=+Math.min(1,l+.32).toFixed(2);}
  function pick(c,u,v){const save=c.hq;c.hq=null;let col;try{draw();const X=Math.max(0,Math.min(cv.width-3,Math.round(u*cv.width)-2)),Y=Math.max(0,Math.min(cv.height-3,Math.round(v*cv.height)-2)),d=ctx.getImageData(X,Y,5,5).data;let r=0,g=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];}col=[r/25/255,g/25/255,b/25/255];}finally{c.hq=save;}
    const q={...DEF,...(c.hq||{})};const[h,s,l]=rgb2hsl(...col);center(q,h,s,l);c.hq=q;return{rgb:col.map(x=>Math.round(x*255)),h:q.h};}
  let picking=false;
  window.addEventListener('pointerdown',e=>{if(!picking||e.target!==cv)return;e.preventDefault();e.stopPropagation();picking=false;cv.style.cursor='';const c=sel();if(!vid(c))return;const r=cv.getBoundingClientRect();
    try{const o=pick(c,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);P._lbl='選顏色範圍';commit();toast(`已選色相 ${o.h}° 附近，打開「只看範圍」確認選到哪裡`);}catch(er){toast(er.message);}},true);
  window.addEventListener('keydown',e=>{if(picking&&e.key==='Escape'){picking=false;cv.style.cursor='';}},true);
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!vid(c))return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const box=el('div','hqBox');box.style.cssText='margin-top:8px;padding-top:6px;border-top:1px solid var(--line,#333)';const hd=el('div');hd.style.cssText='font-weight:700;margin-bottom:4px';hd.textContent='用滴管選顏色範圍再調';box.append(hd);
    const tip=el('div');tip.style.cssText='font-size:11px;opacity:.65;margin-bottom:6px';tip.textContent='按「在畫面上點顏色」再點畫面（例如膚色、天空、衣服），只調那個顏色範圍。照顏色判斷，不是 AI。';box.append(tip);
    const pk=uiBtn('🎯 在畫面上點顏色',()=>{picking=true;cv.style.cursor='crosshair';toast('點畫面上要改的顏色（Esc 取消）');});pk.id='bHqPick';box.append(uiRow('',pk));
    if(c.hq){const q={...DEF,...c.hq};const sw=el('div');sw.style.cssText='height:10px;border-radius:5px;margin:4px 0;background:linear-gradient(90deg,'+[-1,-.5,0,.5,1].map(k=>`hsl(${q.h+k*q.hr},80%,50%)`).join(',')+')';box.append(sw);
      const sh=el('label');sh.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0';const cb=el('input');cb.type='checkbox';cb.id='hqShow';cb.checked=!!q.show;cb.onchange=()=>{c.hq={...c.hq,show:cb.checked};commit();};sh.append(cb,document.createTextNode('只看範圍（白＝選到）'));box.append(sh);
      const iv=el('label');iv.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0';const ci=el('input');ci.type='checkbox';ci.id='hqInv';ci.checked=!!q.inv;ci.onchange=()=>{c.hq={...c.hq,inv:ci.checked};commit();};iv.append(ci,document.createTextNode('反過來（調選到以外的地方）'));box.append(iv);
      const rg=(lb,k,lo,hi,st)=>{const r=uiRange(()=>({...DEF,...c.hq})[k],v=>{c.hq={...c.hq,[k]:v};},lo,hi,st||1);r.dataset&&(r.dataset.hq=k);box.append(uiRow(lb,r));};
      rg('色相範圍 ±','hr',2,90);rg('邊緣柔和','soft',0,100);rg('曝光','exp',-200,200);rg('對比','con',-100,100);rg('飽和度','sat',-100,100);rg('色溫','tp',-100,100);rg('色調','tn',-100,100);rg('色相偏移','hue',-100,100);
      box.append(uiRow('',uiBtn('拿掉顏色範圍調整',()=>{delete c.hq;P._lbl='拿掉顏色範圍調整';commit();})));}
    sec.append(box);};
  reg('clip.hslSecondary','用顏色範圍調色（HSL 次要調整）：先選顏色範圍（color 或 pick 畫面位置），再調曝光、對比、飽和度、色溫、色調、色相','clip, pick {x,y}（畫面 0-1，從畫面取色）, color（#色碼）, hue0（中心色相）, range（色相範圍 ±度）, sat0 [下,上], light0 [下,上]（0-1）, soft, invert, show, exposure, contrast, saturation, temp, tint, hueShift, off',a=>{
    const c=cmdClip(a);if(!vid(c))throw new Error('請選影片或圖片片段');if(a.off){delete c.hq;P._lbl='拿掉顏色範圍調整';return null;}
    let picked=null;if(a.pick)picked=pick(c,+a.pick.x,+a.pick.y);const q=set(c,a);P._lbl='顏色範圍調整';return{...q,picked};});
  window.prHslSecondary={build,wOf,pick,DEF};
})();

/* v406 自然飽和度＋銳利化（像調色面板「基本」的鮮豔度和「創意」的銳利化）：片段 c.vib（-100～100：淡的顏色加比較多、已經很鮮豔的少加、膚色減半，
   負的＝慢慢變淡）做成 33 格 3D LUT 用 rabyLut.apply；c.shp（0-100）＝銳利化（SVG feConvolveMatrix 拉普拉斯，只加強亮暗交界），預覽和匯出一樣。
   都套在原始畫面上（跟 HSL 一樣在亮度對比色溫滑桿之前）。 */
(function(){
  const N=33,CACHE=new Map(),NS='http://www.w3.org/2000/svg';
  function vibLut(v){const key='vib'+v;if(CACHE.has(key))return CACHE.get(key);const rgb=new Uint8Array(N*N*N*3),k=v/100;
    for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){const R=r/(N-1),G=g/(N-1),B=b/(N-1),mx=Math.max(R,G,B),mn=Math.min(R,G,B),s=mx>0?(mx-mn)/mx:0,L=.299*R+.587*G+.114*B;
      /* 膚色（紅＞綠＞藍、不太淡不太濃）少加 */const skin=R>G&&G>B&&s>.15&&s<.6?.5:1;let f;
      if(k>=0)f=1+k*1.2*Math.pow(1-s,1.6)*skin;else f=1+k*(1-.5*s);
      let o=[L+(R-L)*f,L+(G-L)*f,L+(B-L)*f];const m2=Math.max(...o),n2=Math.min(...o);if(m2>1||n2<0){const t=Math.min(m2>1?(1-L)/(m2-L):1,n2<0?L/(L-n2):1);o=o.map(x=>L+(x-L)*t);}
      const i=(r+g*N+b*N*N)*3;rgb[i]=Math.round(o[0]*255);rgb[i+1]=Math.round(o[1]*255);rgb[i+2]=Math.round(o[2]*255);}
    const out={n:N,rgb,key};if(CACHE.size>30)CACHE.clear();CACHE.set(key,out);return out;}
  let svgEl=null;const fid=a=>'prShp'+Math.round(a);
  function shpUrl(a,k){/* k＝畫布縮小倍率：預覽縮小時半徑不變（以像素算），強度照原本 */a=Math.round(a);if(!svgEl){svgEl=document.createElementNS(NS,'svg');svgEl.setAttribute('width','0');svgEl.setAttribute('height','0');svgEl.style.cssText='position:absolute;width:0;height:0';document.body.append(svgEl);}
    const id=fid(a);if(!svgEl.querySelector('#'+id)){const f=document.createElementNS(NS,'filter');f.id=id;f.setAttribute('color-interpolation-filters','sRGB');f.setAttribute('x','0');f.setAttribute('y','0');f.setAttribute('width','1');f.setAttribute('height','1');
      const s=a/100*.9,cm=document.createElementNS(NS,'feConvolveMatrix');cm.setAttribute('order','3');cm.setAttribute('kernelMatrix',[0,-s,0,-s,1+4*s,-s,0,-s,0].map(x=>+x.toFixed(4)).join(' '));cm.setAttribute('edgeMode','duplicate');cm.setAttribute('preserveAlpha','true');f.append(cm);svgEl.append(f);}
    return'url(#'+id+')';}
  const pool=new Map();const cvFor=(id,w,h)=>{let c=pool.get(id);if(!c){c=document.createElement('canvas');pool.set(id,c);}if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c;};
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){
    if(c&&src&&(+c.vib||+c.shp)&&kindOf(c)==='v'&&c.kind!=='text'){const w=Math.max(1,Math.round(sw)),h=Math.max(1,Math.round(sh));let s=src;
      try{if(+c.vib&&window.rabyLut){const o=rabyLut.apply(s,sw,sh,vibLut(Math.round(+c.vib)),1);if(o){const k=cvFor('v'+c.id,w,h);const g=k.getContext('2d');g.clearRect(0,0,w,h);g.drawImage(o,0,0,w,h);s=k;}}
        if(+c.shp>0){const k=cvFor('s'+c.id,w,h),g=k.getContext('2d'),o=window.rabyVidFx&&rabyVidFx.sharp(s,w,h,+c.shp);g.clearRect(0,0,w,h);if(o)g.drawImage(o,0,0);else{g.filter=shpUrl(+c.shp);g.drawImage(s,0,0,w,h);g.filter='none';}s=k;}}catch(e){}
      src=s;}
    return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  const isV=c=>c&&kindOf(c)==='v'&&c.kind!=='text';
  function set(c,a){if(!isV(c))throw new Error('請選影片或圖片片段');if(a.vibrance!=null){const v=+a.vibrance;if(!isFinite(v))throw new Error('vibrance 要是數字');c.vib=Math.max(-100,Math.min(100,Math.round(v)));if(!c.vib)delete c.vib;}
    if(a.sharpen!=null){const v=+a.sharpen;if(!isFinite(v))throw new Error('sharpen 要是數字');if(isShpClip(c))throw new Error('形狀不用銳利化');c.shp=Math.max(0,Math.min(100,Math.round(v)));if(!c.shp)delete c.shp;}
    if(a.reset){delete c.vib;if(!isShpClip(c))delete c.shp;}let n=0;if(a.toAll)P.clips.forEach(k=>{if(isV(k)&&k!==c){if(c.vib)k.vib=c.vib;else delete k.vib;if(isShpClip(k)||isShpClip(c));else if(c.shp)k.shp=c.shp;else delete k.shp;n++;}});return{vibrance:c.vib||0,sharpen:c.shp||0,applied:n};}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!isV(c))return;const sec=[...$('#props').querySelectorAll('.psec')].find(s=>/^調色/.test(s.dataset.sec||''));if(!sec)return;
    const box=el('div','vsBox');box.style.cssText='margin-top:8px;padding-top:6px;border-top:1px solid var(--line,#333)';const h=el('div');h.style.cssText='font-weight:700;margin-bottom:4px';h.textContent='自然飽和度、銳利化';box.append(h);
    const r1=uiRange(()=>c.vib||0,v=>{c.vib=v;if(!v)delete c.vib;},-100,100,1);r1.querySelector('input').id='prVib';const r2=uiRange(()=>c.shp||0,v=>{c.shp=v;if(!v)delete c.shp;},0,100,1);r2.querySelector('input').id='prShp';
    box.append(uiRow('自然飽和度',r1));if(!isShpClip(c))box.append(uiRow('銳利化',r2));const tip=el('div');tip.style.cssText='font-size:11px;opacity:.65;margin:2px 0 4px';tip.textContent='自然飽和度先加淡的顏色、膚色少加（比「飽和度」自然）；銳利化只加強亮暗交界，太大會有白邊。';box.append(tip);
    box.append(uiRow('',uiBtn('這兩個套到全部影片',()=>{const r=set(c,{toAll:true});commit();toast('已套到另外 '+r.applied+' 段');})));
    const hsl=sec.querySelector('.hslBox');if(hsl)sec.insertBefore(box,hsl);else sec.append(box);};
  reg('clip.creative','自然飽和度（淡的顏色加比較多、膚色少加）和銳利化','clip, vibrance（-100～100）, sharpen（0-100）, reset, toAll',a=>{a=a||{};const c=cmdClip(a);P._lbl='自然飽和度／銳利化';return set(c,a);});
  window.prCreative={vibLut,set,shpUrl};
})();

/* v414 跟 Final Cut Pro（Mac／iPad）交換專案：FCPXML（.fcpxml）讀入、存出，Apple 和 Windows 的剪輯可以互相接著做 */
(function(){
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
  const fname=s=>{s=String(s||'');try{s=decodeURIComponent(s);}catch(e){}return s.replace(/^file:\/\/(localhost)?/i,'').split(/[\\/]/).pop();};
  const kindOf=n=>/\.(mp4|mov|m4v|webm|mkv|avi|mxf|mts|m2ts|hevc)$/i.test(n)?'video':/\.(mp3|wav|m4a|aac|ogg|flac|opus|aif|aiff|caf)$/i.test(n)?'audio':/\.(jpe?g|png|webp|gif|bmp|tiff?|psd|heic|heif|avif)$/i.test(n)?'image':null;
  /* "1001/30000s"、"10s"、"0s" → 秒 */
  const T=s=>{if(!s)return 0;const m=/^\s*(-?[\d.]+)(?:\/([\d.]+))?s?\s*$/.exec(String(s));if(!m)return 0;return +m[1]/(m[2]?+m[2]:1);};
  const CLIPS=new Set(['asset-clip','clip','video','audio','title','gap','ref-clip','sync-clip','mc-clip','audition','spine','caption']);
  function parse(xml){const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw new Error('讀不懂這個檔（要是 Final Cut Pro「檔案 → 輸出 XML」存出來的 .fcpxml）');
    const root=doc.documentElement;if(root.tagName!=='fcpxml')throw new Error(root.tagName==='xmeml'?'這是舊版 Final Cut／Premiere 的 XML，請用「Premiere XML」那個按鈕讀入':'這不是 FCPXML');
    const fmts=new Map(),assets=new Map();
    for(const f of doc.querySelectorAll('resources > format'))fmts.set(f.id,{w:+f.getAttribute('width')||0,h:+f.getAttribute('height')||0,fd:T(f.getAttribute('frameDuration'))});
    for(const a of doc.querySelectorAll('resources > asset')){const mr=a.querySelector('media-rep[kind="original-media"]')||a.querySelector('media-rep');const src=(mr&&mr.getAttribute('src'))||a.getAttribute('src')||'';
      const name=fname(src)||a.getAttribute('name')||'素材';const fm=fmts.get(a.getAttribute('format'))||{};const hv=a.getAttribute('hasVideo')==='1',ha=a.getAttribute('hasAudio')==='1';
      let kind=kindOf(name);if(!kind)kind=hv?(T(a.getAttribute('duration'))>0?'video':'image'):(ha?'audio':null);
      assets.set(a.id,{name,kind,dur:T(a.getAttribute('duration'))||(kind==='image'?3600:60),w:fm.w||0,h:fm.h||0,hasA:ha,hasV:hv,start:T(a.getAttribute('start'))});}
    const projs=[...doc.getElementsByTagName('project')];const seqEl=(projs.length?projs.map(p=>p.querySelector('sequence')).filter(Boolean):[...doc.getElementsByTagName('sequence')]).sort((a,b)=>T(b.getAttribute('duration'))-T(a.getAttribute('duration')))[0];
    if(!seqEl)throw new Error('檔案裡沒有專案（時間軸）。請在 Final Cut 選專案後再「輸出 XML」');
    const sf=fmts.get(seqEl.getAttribute('format'))||{};const fps=sf.fd?1/sf.fd:30;
    const notes=new Set(),marks=[],caps=[],medias=new Map([...doc.querySelectorAll('resources > media')].map(m=>[m.id,m])),styles=new Map([...doc.getElementsByTagName('text-style-def')].map(e=>[e.id,e.getElementsByTagName('text-style')[0]])),stack=[];
    const kid=(e,n)=>e?[...e.children].find(x=>x.tagName===n):null,nums=v=>String(v||'').trim().split(/\s+/).map(parseFloat);
    /* 一個值加上關鍵影格 → {v,K}；t0＝片段的 start */
    const keyed=(e,name,def,t0,f)=>{const g=v=>f(nums(v)),q=e&&[...e.children].find(x=>x.tagName==='param'&&(x.getAttribute('name')||'').toLowerCase()===name),K=q?[...q.getElementsByTagName('keyframe')].map(k=>({t:T(k.getAttribute('time'))-t0,v:g(k.getAttribute('value')),e:'linear'})):[];const v0=e&&e.getAttribute(name)!=null?g(e.getAttribute(name)):q&&q.getAttribute('value')?g(q.getAttribute('value')):def;return{v:K.length?K[0].v:v0,K:K.length>1?K:null};};
    function readSeq(seqEl,top,cap){const items=[],sf=fmts.get(seqEl.getAttribute('format'))||{},W=sf.w||0,H=sf.h||0,RW=W||1920,RH=H||1080,tc0=T(seqEl.getAttribute('tcStart'));
    const speedOf=el=>{const tm=[...el.children].find(x=>x.tagName==='timeMap');if(!tm)return null;const pts=[...tm.children].filter(x=>x.tagName==='timept').map(p=>[T(p.getAttribute('time')),T(p.getAttribute('value'))]);
      if(pts.length<2)return null;const st=T(el.getAttribute('start')),du=T(el.getAttribute('duration')),val=x=>{let i=0;while(i<pts.length-2&&pts[i+1][0]<=x)i++;const a=pts[i],b=pts[i+1];return a[1]+(b[1]-a[1])*(x-a[0])/Math.max(1e-9,b[0]-a[0]);};if(!(du>0))return null;const sp=(val(st+du)-val(st))/du;if(pts.length>2&&Math.abs(val(st+du/2)-val(st)-sp*du/2)>.02)notes.add('變速曲線（好幾段速度）只取平均速度');return{sp,a:[st,val(st)]};};
    const volOf=el=>{const v=[...el.children].find(x=>x.tagName==='adjust-volume');if(!v)return null;const g=q=>{const d=parseFloat(q);return isFinite(d)?d<=-95?0:Math.pow(10,d/20):null;},K=[...v.getElementsByTagName('keyframe')].map(k=>[T(k.getAttribute('time')),g(k.getAttribute('value'))]).filter(k=>k[1]!=null);if(K.length>1){const top=Math.max(...K.map(k=>k[1]));return{v:Math.min(VMAX,top),K:top>0?K.map(k=>[k[0],k[1]/top]):null};}const q=g(v.getAttribute('amount'));return q==null?null:{v:Math.max(0,Math.min(VMAX,q))};};
    /* 位置、縮放、旋轉、透明、裁切（含關鍵影格）→ 跟 Premiere XML 一樣的 it.mo／it.o／it.crop */
    const look=(el,o,sw,sh,st)=>{o.vis=true;o.kin=0;o.klen=o.dur;const tf=kid(el,'adjust-transform'),bl=kid(el,'adjust-blend'),cr=kid(el,'adjust-crop'),cf=kid(el,'adjust-conform'),ty=cf&&cf.getAttribute('type');o.sf=ty==='none'?0:1;const k0=ty==='fill'&&sw&&sh?Math.max(RW/sw,RH/sh)/Math.min(RW/sw,RH/sh):1;let bad=false;
      const an=tf&&tf.getAttribute('anchor');if(an&&nums(an).some(v=>Math.abs(v)>.01))notes.add('有片段改過旋轉中心點，位置可能要微調');
      o.mo={p:keyed(tf,'position',[.5,.5],st,v=>[.5+(v[0]||0)/100*RH/RW,.5-(v[1]||0)/100]),s:keyed(tf,'scale',100*k0,st,v=>{if(v.length>1&&Math.abs(Math.abs(v[0]/v[1])-1)>.01)bad=true;if(v[0]<0)o.flipH=true;return Math.abs(v[0])*100*k0;}),r:keyed(tf,'rotation',0,st,v=>-(v[0]||0))};if(bad)notes.add('寬高分開拉伸的片段只照寬度縮放');
      if(bl){o.o=keyed(bl,'amount',100,st,v=>Math.max(0,Math.min(100,v[0]*100)));if(bl.getAttribute('mode')&&bl.getAttribute('mode')!=='0')notes.add('混合模式要重選');}
      if(cr&&cr.getAttribute('enabled')!=='0'){const m=cr.getAttribute('mode'),t=kid(cr,m+'-rect');if((m==='trim'||m==='crop')&&t){const g=n=>parseFloat(t.getAttribute(n))||0,q=sw&&sh?sh/sw:RH/RW;o.crop={l:g('left')*q,r:g('right')*q,t:g('top'),b:g('bottom')};if(m==='crop')notes.add('「裁切後放滿畫面」的片段只帶進裁切，大小要自己調');}else notes.add('推近效果（Ken Burns）沒有帶進來');}};
    /* 標題、字幕 → 字幕軌 */
    const words=(c,t0,dur)=>{const tx=kid(c,'text'),runs=tx?[...tx.getElementsByTagName('text-style')]:[],text=(tx?tx.textContent:'').replace(/\r/g,'').trim();if(!text||!(dur>0))return;const st={},d=runs[0]&&styles.get(runs[0].getAttribute('ref')),A=n=>runs[0]&&runs[0].getAttribute(n)||d&&d.getAttribute(n),hex=v=>'#'+nums(v).slice(0,3).map(x=>Math.round(Math.max(0,Math.min(1,x))*255).toString(16).padStart(2,'0')).join(''),k=Math.min(RW,RH)/1080;
      if(c.tagName==='title'){if(+A('fontSize'))st.size=Math.round(+A('fontSize')*k*10)/10;if(A('fontColor'))st.color=hex(A('fontColor'));st.weight=A('bold')==='1'||/bold|heavy|black|semibold/i.test(A('fontFace')||'')?'900':'400';if(A('italic')==='1')st.italic=true;const sw=Math.abs(+A('strokeWidth')||0);st.strokeW=sw?Math.max(1,Math.round(sw/50*(st.size||60))):0;if(sw&&A('strokeColor'))st.stroke=hex(A('strokeColor'));const f=A('font'),F=f&&FONTS.find(q=>q[1].toLowerCase().includes(f.toLowerCase()));if(F)st.font=F[1];else if(f&&!/^PingFang/i.test(f)){st.font='"'+f.replace(/["\\]/g,'')+'", sans-serif';}
        const tf=kid(c,'adjust-transform'),ps=[...c.children].find(x=>x.tagName==='param'&&/^(position|位置)$/i.test(x.getAttribute('name')||'')),a=tf?nums(tf.getAttribute('position')||'0 0'):[0,0],b=ps?nums(ps.getAttribute('value')):[0,0];st.x=Math.round((50+a[0]*RH/RW+(b[0]||0)/RW*100)*100)/100;st.y=Math.round((50-a[1]-(b[1]||0)/RH*100)*100)/100;if(new Set(runs.map(q=>q.getAttribute('ref'))).size>1)notes.add('同一句裡混用的字型、顏色只取第一種');}
      cap.push({t:text,start:t0,dur,st});};
    /* mapT：這個元素「自己的時間」→ 時間軸秒數 */
    function walk(el,mapT,lane){for(const c of el.children){const tag=c.tagName;
      if(tag==='marker'||tag==='chapter-marker'){if(top)marks.push({t:mapT(T(c.getAttribute('start'))),name:c.getAttribute('value')||'標記'});continue;}
      if(tag==='transition')continue;
      if(!CLIPS.has(tag))continue;
      const ln=c.hasAttribute('lane')?+c.getAttribute('lane'):lane;const off=T(c.getAttribute('offset')),T0=mapT(off),st=T(c.getAttribute('start')),dur=T(c.getAttribute('duration'));
      const sp=speedOf(c);const local=x=>T0+(x-st);   /* 子元素的時間 → 時間軸（忽略變速，子元素少見） */
      if(tag==='spine'){walk(c,c.hasAttribute('offset')?x=>T0+x:mapT,ln);continue;}/* 上面那條的 spine：裡面的時間從它自己的 0 開始 */
      if(c.getAttribute('enabled')==='0')notes.add('Final Cut 裡停用的片段一起帶進來了（已靜音／隱藏）');
      if(tag==='gap'){walk(c,local,0);continue;}
      if(tag==='title'||tag==='caption'){if(c.getAttribute('enabled')!=='0')words(c,T0,dur);walk(c,local,0);continue;}
      const on=c.getAttribute('enabled')!=='0',se=c.getAttribute('srcEnable'),X=t=>({s:mapT(T(t.getAttribute('offset'))),e:mapT(T(t.getAttribute('offset')))+T(t.getAttribute('duration')),m:'',n:t.getAttribute('name')||'Cross Dissolve'});
      const trs=o=>{const a=c.previousElementSibling,b=c.nextElementSibling,ck=e=>e&&CLIPS.has(e.tagName)&&e.tagName!=='gap';if(a&&a.tagName==='transition')o[ck(a.previousElementSibling)?'tr':'trIn']=X(a);if(b&&b.tagName==='transition'&&!ck(b.nextElementSibling))o.trOut=X(b);};
      if(tag==='ref-clip'){const me=medias.get(c.getAttribute('ref')),sq=me&&kid(me,'sequence');if(!sq||stack.includes(sq)){notes.add(me?'複合片段（ref-clip）沒有帶進來':'有找不到內容的複合片段');walk(c,local,0);continue;}
        stack.push(sq);const in0=sp?sp.a[1]:st,cp2=[],q=readSeq(sq,false,cp2);stack.pop();q.uid='m'+c.getAttribute('ref');q.name=me.getAttribute('name')||'複合片段';const v=volOf(c),o={kind:ln<0||se==='audio'?'a':'v',ti:Math.max(0,ln<0?-ln-1:ln),start:T0,dur,in:Math.max(0,in0-T(sq.getAttribute('tcStart'))),speed:sp?Math.max(.1,Math.min(16,Math.abs(sp.sp))):1,rev:false,en:on,name:c.getAttribute('name')||q.name};
        for(const k of cp2){const a=Math.max(T0,T0+(k.start-o.in)/o.speed),b=Math.min(T0+dur,T0+(k.start+k.dur-o.in)/o.speed);if(b-a>.05){cap.push({...k,start:a,dur:b-a});notes.add('複合片段裡的字幕搬到外面的字幕軌');}}
        if(q.items.length&&dur>0){if(o.kind==='v'){o.nest=q;look(c,o,q.W||RW,q.H||RH,st);trs(o);items.push(o);}if(se!=='video'&&!(v&&v.v<.0001))items.push({kind:'a',ti:o.kind==='a'?o.ti:0,nestA:q.uid,start:T0,dur,in:o.in,speed:o.speed,en:on});}walk(c,local,0);continue;}
      if(tag==='mc-clip'){notes.add('多機位片段沒有帶進來');walk(c,local,0);continue;}
      if(tag==='audition'){const first=[...c.children].find(x=>CLIPS.has(x.tagName));if(first){const w=document.implementation.createDocument(null,'w');w.documentElement.append(first.cloneNode(true));walk(w.documentElement,mapT,ln);}notes.add('試演（audition）只取第一個');continue;}
      /* 找真的素材：asset-clip 自己有 ref；clip／sync-clip 裡面的 video／audio／asset-clip */
      let ref=c.getAttribute('ref'),inner=null;if(!ref||tag==='clip'||tag==='sync-clip'){inner=[...c.children].find(x=>/^(video|asset-clip)$/.test(x.tagName))||[...c.children].find(x=>x.tagName==='audio');if(inner)ref=inner.getAttribute('ref');if(tag==='sync-clip')notes.add('同步片段（sync-clip）只取畫面那一個');}
      const a=assets.get(ref);if(!a||!a.kind){if(ref)notes.add('有找不到素材的片段');walk(c,local,0);continue;}
      let src=st,speed=1;if(sp){speed=Math.abs(sp.sp);src=sp.a[1]+(st-sp.a[0])*sp.sp;}
      if(inner&&inner!==c)src=T(inner.getAttribute('start'))+(src-T(inner.getAttribute('offset')));
      src-=a.start;   /* 有些素材的時間從時間碼開始 */
      const kind=(ln<0||a.kind==='audio'||se==='audio')?'a':'v';
      const o={kind,ti:kind==='v'?Math.max(0,ln):Math.max(0,Math.abs(ln)-1),f:{name:a.name,kind:a.kind,dur:a.dur,w:a.w,h:a.h},start:T0,dur,in:Math.max(0,a.kind==='image'?0:src),speed:Math.round(Math.max(.1,Math.min(16,speed||1))*1000)/1000,rev:!!(sp&&sp.sp<0),en:c.getAttribute('enabled')!=='0'};
      if(kind==='v')look(c,o,a.w,a.h,st);trs(o);
      const vol=volOf(c),silent=vol!=null&&vol.v<0.0001;if(vol!=null&&!silent)o.vol=Math.round(vol.v*1000)/1000;const vk=vol&&vol.K&&!silent?vol.K.map(([t,g])=>({m:o.in+(t-st)*o.speed,g})):null;if(kind==='a'&&vk)o.vk=vk;
      if([...c.children].some(x=>/^filter-/.test(x.tagName)))notes.add('效果、調色沒有帶進來');
      if(dur>0)items.push(o);
      /* 畫面片段自己的聲音：照 Premiere XML 那套，加一個同檔同時間的聲音項目，表示不用靜音 */
      if(kind==='v'&&a.kind==='video'&&a.hasA&&!silent&&se!=='video'&&dur>0)items.push({...o,kind:'a',ti:0,vk,mo:null,o:null,tr:null,trIn:null,trOut:null});
      if(inner&&inner!==c){const w=document.implementation.createDocument(null,'w');for(const k of c.children)if(k!==inner)w.documentElement.append(k.cloneNode(true));walk(w.documentElement,local,0);}else walk(c,local,0);}}
    const sp=seqEl.querySelector(':scope > spine');if(!sp){if(top)throw new Error('時間軸是空的');return{items,W,H};}walk(sp,t=>t-tc0,0);return{items,W,H};}
    stack.push(seqEl);const{items}=readSeq(seqEl,true,caps);
    const vMax=Math.max(-1,...items.filter(i=>i.kind==='v').map(i=>i.ti)),aMax=Math.max(-1,...items.filter(i=>i.kind==='a').map(i=>i.ti));
    /* 同時出現的標題各放一條文字軌 */const L=[];let over=0;for(const q of caps.sort((a,b)=>a.start-b.start||b.dur-a.dur)){let k=L.find(l=>q.start>=l[l.length-1].start+l[l.length-1].dur-.05);if(!k){if(L.length>=10){over++;continue;}L.push(k=[]);}k.push(q);}if(over)notes.add('有 '+over+' 句標題同時出現太多層，沒有帶進來');
    const name=(seqEl.closest('project')&&seqEl.closest('project').getAttribute('name'))||'Final Cut 專案';
    return{name,fps,ntsc:Math.abs(fps-Math.round(fps))>.001,W:sf.w||0,H:sf.h||0,items,vCount:vMax+1,aCount:aMax+1,marks,caps:L.length?L:null,capT:true,notes:[...notes]};}
  async function importFcp(xml,o){const r=parse(xml);if(!window.prXml||!prXml.importR)throw new Error('缺少讀入時間軸的功能');const res=await prXml.importR(r,o);return res;}
  /* 存成 FCPXML 1.10（v608 重寫）：片段、位置縮放旋轉透明（含關鍵影格）、裁切、溶解、音量變化、變速、標題和字幕（在 Final Cut 還能改字）、巢狀（複合片段）、標記。
     位置照蘋果文件：畫面高度的百分比、上面是正的；旋轉逆時針是正的，所以跟我們相反。位置縮放一樣用 prJianying.measure() 記每一格，進出場、「動態」都會變成關鍵影格。
     o.gfx／o.sfx／o.hide 是 prBake 先算好的檔，o.inc 是一起打包的原始素材（路徑用相對的 ./素材/…）。 */
  const TITLE='.../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti',XDIS='FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265';
  function exportFcp(o){o=o||{};const J=window.prJianying,fps=Math.round(P.fps||30),nt=!!P.ntsc,rate=fps*(nt?1000/1001:1),gfx=o.gfx||new Map(),sfx=o.sfx||new Map(),hide=o.hide||new Set(),notes=new Set();let count=0;
    const num=nt?1001:100,den=nt?fps*1000:fps*100,fr=t=>Math.round(Math.max(0,t)*rate),FS=f=>f>0?`${f*num}/${den}s`:'0s',TS=t=>FS(fr(t)),N=(v,d=4)=>String(+(+v).toFixed(d));
    const W=P.w||1920,H=P.h||1080,assets=new Map(),fmts=new Map(),medias=[],eff=new Map();let rid=2;
    const fmt=(w,h,still)=>{if(!still&&w===W&&h===H)return'r1';const k=w+'x'+h+(still?'s':'');if(!fmts.has(k))fmts.set(k,{id:'r'+(rid++),w,h,still});return fmts.get(k).id;};
    const effect=(name,uid)=>{if(!eff.has(uid))eff.set(uid,{id:'r'+(rid++),name});return eff.get(uid).id;};
    const url=(m,g)=>{const p=g?'./'+g.name:o.inc&&o.inc.get(m.id)?'./'+o.inc.get(m.id):null;if(p)return p.split('/').map(encodeURIComponent).join('/');if(m.path&&/^([a-z]:[\\/]|\/)/i.test(m.path))return'file:///'+m.path.replace(/\\/g,'/').replace(/^\//,'').split('/').map(encodeURIComponent).join('/');return'./'+encodeURIComponent(m.orig||m.name);};
    const asset=(m,g)=>{const k=(g?(g.audio?'a':'g')+g.id:'m'+m.id);if(!assets.has(k)){const kind=g?(g.audio?'audio':g.photo?'image':'video'):m.kind;assets.set(k,{id:'r'+(rid++),name:g?g.name.split('/').pop():m.label||m.orig||m.name,src:url(m,g),kind,hasA:kind==='audio'||kind==='video'&&!g,dur:g?g.dur:m.dur,w:g?g.w:m.w,h:g?g.h:m.h});}return assets.get(k).id;};
    const vOrder=TRACKS.filter(t=>t.kind==='v').slice().reverse(),aOrder=TRACKS.filter(t=>t.kind==='a'),V1=vOrder[0],hidden=c=>!!(c.off||(trackOf(c.track)||{}).hide||trackKind(c.track)==='a'&&(trackOf(c.track)||{}).mute);
    const kfs=(name,K,f)=>`<param name="${name}"><keyframeAnimation>${K.map(([t,v])=>`<keyframe time="${t}" value="${f(v)}" curve="linear"/>`).join('')}</keyframeAnimation></param>`,dedupe=(K,ls)=>{const m=new Map();for(const[t,v]of K)m.set(FS(fr(ls)+Math.round(t*rate)),v);return[...m];};
    const at=(K,t)=>{if(t<=K[0][0])return K[0][1];for(let i=1;i<K.length;i++)if(t<=K[i][0]){const a=K[i-1],b=K[i];return a[1]+(b[1]-a[1])*(t-a[0])/Math.max(1e-6,b[0]-a[0]);}return K[K.length-1][1];};
    /* 位置縮放旋轉、透明 */
    const pic=(c,sw,sh,ls,g)=>{const cp=!g||!g.mode||g.crop,mir=g&&g.crop&&c.flipH;let x='';if(cp&&(c.cropL||c.cropR||c.cropT||c.cropB)){const L=(mir?c.cropR:c.cropL)||0,R=(mir?c.cropL:c.cropR)||0;x+=`<adjust-crop mode="trim"><trim-rect left="${N(L*sw/sh)}" top="${N(c.cropT||0)}" right="${N(R*sw/sh)}" bottom="${N(c.cropB||0)}"/></adjust-crop>`;}
      if(g&&g.mode==='frame'||!J)return x;const q=J.measure({...c,cropL:0,cropT:0,cropR:0,cropB:0,...(g&&!g.mode?{fit:'cover'}:{})},sw,sh,c.start,c.start+c.dur),k=q.kf,X=v=>v*W/H*50,Y=v=>v*50;
      const pair=(a,b,a0,b0,f)=>{if(!a&&!b)return null;const A=a||[[0,a0]],B=b||[[0,b0]];return dedupe([...new Set([...A,...B].map(e=>e[0]))].sort((p,q)=>p-q).map(t=>[t,f(at(A,t),at(B,t))]),ls);};
      const po=pair(k.x,k.y,q.x,q.y,(a,b)=>N(X(a))+' '+N(Y(b))),sc=pair(k.sx,k.sy||k.sx&&k.sx.map(e=>[e[0],e[1]*q.sy/(q.sx||1)])/* 沒寫＝跟寬一起變 */,q.sx,q.sy,(a,b)=>N(a)+' '+N(b)),ro=k.rot&&dedupe(k.rot,ls),id=v=>v;
      if(po||sc||ro||Math.abs(q.x)>1e-3||Math.abs(q.y)>1e-3||Math.abs(q.sx-1)>1e-3||Math.abs(q.sy-1)>1e-3||Math.abs(q.rot)>.01)x+=`<adjust-transform position="${N(X(q.x))} ${N(Y(q.y))}" scale="${N(q.sx)} ${N(q.sy)}"${q.rot?` rotation="${N(-q.rot,3)}"`:''}>${po?kfs('position',po,id):''}${sc?kfs('scale',sc,id):''}${ro?kfs('rotation',ro,v=>N(-v,3)):''}</adjust-transform>`;
      return x+op(q.al,k.al&&dedupe(k.al,ls));};
    const op=(v,K)=>K||v<.995?`<adjust-blend amount="${N(v,3)}">${K?kfs('amount',K,v=>N(v,3)):''}</adjust-blend>`:'';
    const dB=v=>(v<=.0002?-96:Math.max(-96,Math.min(12,20*Math.log10(v)))).toFixed(1)+'dB';
    const vol=(c,ls)=>{if(c.mute||c.vol===0)return'<adjust-volume amount="-96dB"/>';const v0=(c.vol==null?1:c.vol)*trackVol(c),n=Math.min(6000,Math.max(1,Math.round(c.dur*20))),A=[],V=[];for(let i=0;i<=n;i++){const u=c.dur*i/n;A.push(u);V.push(v0*duckK(c,c.start+u)*(typeof fadeK==='function'?fadeK(c,c.start+u):1));}const K=J&&!J.flat(V,.01)?J.rdp(A,V,.015):null;return K||Math.abs(V[0]-1)>.004?`<adjust-volume amount="${dB(K?Math.max(...V):V[0])}">${K?kfs('amount',dedupe(K,ls),dB):''}</adjust-volume>`:'';};
    const timeMap=(c,ls)=>{const sp=c.speed||1;if(Math.abs(sp-1)<.001&&!c.vr)return'';if(c.vr){/* 變速曲線：每 1/10 秒一點，Final Cut 裡就是同一條曲線 */const n=Math.max(2,Math.min(400,Math.ceil(c.dur*10))),z0=ls*sp;let q='';for(let i=0;i<=n;i++){const t=c.dur*i/n;q+=`<timept time="${TS(ls+t)}" value="${TS(z0+srcAt(c,c.start+t)-c.in)}" interp="linear"/>`;}return`<timeMap>${fr(ls)>0?'<timept time="0s" value="0s" interp="linear"/>':''}${q}</timeMap>`;}const e=ls+c.dur+1;return`<timeMap><timept time="0s" value="0s" interp="linear"/><timept time="${TS(e)}" value="${TS(e*sp)}" interp="linear"/></timeMap>`;};
    const rgba=(h,a)=>{const v=String(h||'#ffffff').replace('#',''),x=v.length===3?v.replace(/./g,'$&$&'):v;return[0,2,4].map(i=>N((parseInt(x.slice(i,i+2),16)||0)/255)).join(' ')+' '+N(a==null?1:a);};let tsN=0;
    /* 字幕、標題 → 基本標題（可以改字） */
    const title=(c,lane,off,kids)=>{const ref=effect('Basic Title',TITLE),D=[],B=[],k=1080/Math.min(W,H),R=c.rich&&c.rich.length&&window.prRich?prRich.runs(c):[{a:0,b:String(c.text).length,col:c.color,sc:100,w:c.weight,f:c.font}],fam=f=>String(f||'').split(',')[0].replace(/["']/g,'').trim();
      for(const r of R){const id='ts'+(++tsN),f=fam(r.f);D.push(`<text-style-def id="${id}"><text-style font="${esc(f&&!/^(sans-serif|serif|system-ui)$/.test(f)?f:'PingFang TC')}" fontSize="${N(c.size*(r.sc||100)/100*k,1)}" fontColor="${rgba(r.col)}"${(+r.w||400)>=600?' bold="1"':''}${c.italic?' italic="1"':''}${c.strokeW>0?` strokeColor="${rgba(c.stroke)}" strokeWidth="${N(-Math.max(1,c.strokeW/c.size*50),1)}"`:''}${c.shadow?' shadowColor="0 0 0 0.75" shadowOffset="4 315"':''} alignment="${c.align==='left'||c.align==='right'?c.align:'center'}"/></text-style-def>`);B.push(`<text-style ref="${id}">${esc(String(c.text).slice(r.a,r.b))}</text-style>`);}
      const fi=Math.max(0,c.fadeIn||0),fo=Math.max(0,c.fadeOut||0),o1=c.op==null?1:c.op,K=fi||fo?dedupe([[0,fi?0:o1],...(fi?[[fi,o1]]:[]),...(fo?[[Math.max(fi,c.dur-fo),o1]]:[]),[c.dur,fo?0:o1]],0):null;if(c.anim&&c.anim!=='none'||c.kara)notes.add('字幕的動畫、逐字變色要在 Final Cut 重選');if(c.bgOn)notes.add('字幕的底色框沒有帶過去');if(c.kf&&c.kf.length)notes.add('會移動的標題字放在一開始的位置');
      count++;return`<title ref="${ref}"${lane!=null?` lane="${lane}"`:''} offset="${off}" name="${esc(String(c.text).replace(/\s+/g,' ').slice(0,40))}" start="0s" duration="${FS(fr(c.start+c.dur)-fr(c.start))}"><text>${B.join('')}</text>${D.join('')}<adjust-transform position="${N((c.x-50)*W/H)} ${N(50-c.y)}"/>${op(o1,K)}${kids||''}</title>`;};
    const locSt=c=>{const g=gfx.get(c.id);if(c.kind==='text')return 0;if(g)return g.photo?0:g.pre||0;if(c.kind==='nest')return c.trimL||0;return mediaOf(c).kind==='image'?0:(c.in||0)/(c.speed||1);};
    /* 聲音要另外放的：畫面算成新影片的、聲音算成新檔的 */
    const split=c=>c.kind!=='text'&&trackKind(c.track)==='v'&&(gfx.has(c.id)||sfx.has(c.id))&&(c.kind==='nest'||mediaOf(c).kind==='video')&&!c.mute&&c.vol!==0;
    const clip=(c,lane,off,kids,only)=>{if(c.kind==='text')return title(c,lane,off,kids);count+=only?0:1;const g=only?null:gfx.get(c.id),ls=only&&sfx.has(c.id)?0:only&&c.kind!=='nest'?(c.in||0)/(c.speed||1):locSt(c),D=FS(fr(c.start+c.dur)-fr(c.start)),a=`${lane!=null?` lane="${lane}"`:''} offset="${off}"`,en=hidden(c)?' enabled="0"':'';kids=kids||'';
      if(!only&&c.blend&&c.blend!=='normal')notes.add('混合模式要在 Final Cut 重選');if(!only&&!g&&c.kind!=='nest'&&trackKind(c.track)==='v'&&J&&(J.looks(c)||c.flipH||c.mask&&c.mask!=='none'||(c.msk||[]).length||c.key||c.pin||c.tmk||c.fit==='blur'))notes.add('調色、特效、去背、遮罩沒有帶過去（放的是原片）');
      if(c.kind==='nest'&&!g){const id=nestMedia(c);return`<ref-clip ref="${id}"${a} name="${esc(c.name||'巢狀')}" start="${TS(ls)}" duration="${D}"${en}${only?' srcEnable="audio"':sfx.has(c.id)?' srcEnable="video"':''}>${only?'':pic(c,W,H,ls)}${only||!c.mute?'':'<adjust-volume amount="-96dB"/>'}${kids}</ref-clip>`;}
      const m=c.kind==='nest'?null:mediaOf(c),isA=trackKind(c.track)==='a',s=(only||isA)&&sfx.get(c.id),nm=esc(c.kind==='nest'?c.name||'巢狀':m.label||m.name);
      if(only||isA){const t={...c,...(s?{speed:1,vr:null}:{})},l2=s?0:ls,k=s?'audio':m.kind;return`<asset-clip ref="${asset(m,s?{...s,audio:true}:null)}"${a} name="${nm}" start="${TS(l2)}" duration="${D}"${en}${k==='video'?' srcEnable="audio"':''} audioRole="${/^(音樂|music)/i.test((trackOf(c.track)||{}).name||'')?'music':'dialogue'}">${timeMap(t,l2)}${vol(c,l2)}${kids}</asset-clip>`;}
      if(g?g.photo:m.kind==='image')return`<video ref="${asset(m,g)}"${a} name="${nm}" start="0s" duration="${D}"${en}>${pic(c,g?g.w:m.w||W,g?g.h:m.h||H,0,g)}${kids}</video>`;
      const vo=!g&&split(c);return`<asset-clip ref="${asset(m,g)}"${a} name="${nm}" start="${TS(ls)}" duration="${D}"${en}${vo?' srcEnable="video"':''}>${g?'':timeMap(c,ls)}${pic(c,g?g.w:m.w||W,g?g.h:m.h||H,ls,g)}${g||vo?'':vol(c,ls)}${kids}</asset-clip>`;};
    const nestMedia=c=>{const old=medias.find(x=>x.c===c.id);if(old)return old.id;const e={c:c.id,id:'r'+(rid++),name:c.name||'巢狀',xml:''};medias.push(e);const O=c.start-(c.trimL||0),L=c.dur+(c.trimL||0)+(c.trimR||0);e.xml=`<sequence format="r1" duration="${TS(L)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k"><spine>${body(c.id,O,L,[])}</spine></sequence>`;return e.id;};
    const adj=(a,b)=>!!(a&&b&&b.tr&&b.tr.d>0&&Math.abs(a.start+a.dur-b.start)<.02);
    const trans=(c,O)=>{if(c.tr.type!=='dissolve')notes.add('轉場都變成交叉溶解（「'+((TRX[c.tr.type]||{}).n||c.tr.type)+'」這類要重選）');const a=fr(c.start-O)-fr(trPre(c)),z=fr(c.start-O)+fr(trPost(c));return`<transition name="Cross Dissolve" offset="${FS(a)}" duration="${FS(Math.max(1,z-a))}"><filter-video ref="${effect('Cross Dissolve',XDIS)}" name="Cross Dissolve"/></transition>`;};
    /* 一條時間軸（nid＝null 是主線）；O＝它的 0 秒在我們時間軸哪裡 */
    function body(nid,O,end,marks){const L=P.clips.filter(c=>{if((c.nest||null)!==nid||hide.has(c.id))return false;if(c.kind==='text')return!!String(c.text||'').trim()&&!c.off&&!(trackOf(c.track)||{}).hide;if(!trackOf(c.track))return false;if(c.kind==='nest')return true;const m=mediaOf(c);if(!m)return false;if(isAdjClip(c)){notes.add('調整圖層沒有帶過去');return false;}if(J&&J.graphic(c)&&!gfx.has(c.id)){notes.add('圖卡、形狀、動畫要用「存給 Final Cut」打包才會帶過去');return false;}return true;});
      const main=L.filter(c=>c.kind!=='text'&&c.track===V1.id).sort((a,b)=>a.start-b.start),spine=[];let t=0;for(const c of main){if(fr(c.start-O)>fr(t))spine.push({gap:true,a:t,z:c.start-O});spine.push({c,a:c.start-O,z:c.start-O+c.dur});t=Math.max(t,c.start-O+c.dur);}if(fr(end)>fr(t))spine.push({gap:true,a:t,z:end});if(!spine.length)spine.push({gap:true,a:0,z:Math.max(1/rate,end)});
      const par=x=>spine.find(s=>fr(x)>=fr(s.a)&&fr(x)<fr(s.z))||spine[spine.length-1],kid=new Map(spine.map(s=>[s,[]])),loc=(s,x)=>FS(fr(s.gap?0:locSt(s.c))+fr(x)-fr(s.a)),put=(x,lane,f)=>{const s=par(x);kid.get(s).push([lane,f(loc(s,x))]);};
      /* 同一條上重疊的往上（聲音往下）放 */
      const lanes=[],lay=(cs,base,dir,f)=>{const ls=[];for(const c of cs.sort((a,b)=>a.start-b.start)){let i=ls.findIndex(e=>fr(e)<=fr(c.start-O));if(i<0){i=ls.length;ls.push(0);}ls[i]=c.start-O+c.dur;put(c.start-O,base+dir*i,off=>f(c,base+dir*i,off));}return ls.length;};
      vOrder.slice(1).forEach((tk,i)=>{const cs=L.filter(c=>c.kind!=='text'&&c.track===tk.id).sort((a,b)=>a.start-b.start);for(let j=0;j<cs.length;){let e=j+1;while(e<cs.length&&adj(cs[e-1],cs[e]))e++;const G=cs.slice(j,e);j=e;if(G.length===1)put(G[0].start-O,i+1,off=>clip(G[0],i+1,off));else put(G[0].start-O,i+1,off=>`<spine lane="${i+1}" offset="${off}">${G.map((c,q)=>(q?trans(c,G[0].start):'')+clip(c,null,FS(fr(c.start-O)-fr(G[0].start-O)))).join('')}</spine>`);}});
      lay(L.filter(c=>c.kind==='text'),vOrder.length,1,(c,l,off)=>clip(c,l,off));
      let low=-1;for(const tk of aOrder){const n=lay(L.filter(c=>c.kind!=='text'&&c.track===tk.id),low,-1,(c,l,off)=>clip(c,l,off));low-=Math.max(1,n);}lay(L.filter(split),low,-1,(c,l,off)=>clip(c,l,off,'',true));
      const mk=new Map();for(const m of marks){const s=par(m.t);mk.set(s,(mk.get(s)||'')+`<marker start="${loc(s,m.t)}" duration="${TS(Math.max(1/rate,m.d||1/rate))}" value="${esc(m.name||'標記')}"${m.note?` note="${esc(m.note)}"`:''}/>`);}
      let x='';spine.forEach((s,i)=>{const k=kid.get(s).sort((a,b)=>a[0]-b[0]).map(e=>e[1]).join('')+(mk.get(s)||'');if(s.gap)x+=`<gap name="Gap" offset="${TS(s.a)}" start="0s" duration="${FS(fr(s.z)-fr(s.a))}">${k}</gap>`;else{const pv=spine[i-1];if(pv&&pv.c&&adj(pv.c,s.c))x+=trans(s.c,O);x+=clip(s.c,null,TS(s.a),k);}});return x;}
    const live=P.clips.filter(c=>!hide.has(c.id)),end=Math.max(1/rate,...live.map(c=>c.start+c.dur)),main=body(null,0,end,P.markers||[]);
    if(P.clips.some(c=>c.kind==='text'))notes.add('標題和字幕是 Final Cut 的「基本標題」，可以直接改字；字級、外框粗細可能要微調');if(P.clips.some(c=>c.kind!=='text'&&!gfx.has(c.id)&&c.rev&&!sfx.has(c.id)))notes.add('倒轉播放沒有放進去（照正著播）');if(P.clips.some(c=>J&&c.kind!=='text'&&c.kind!=='nest'&&J.sound(c)&&!sfx.has(c.id)))notes.add('降噪、等化器、左右聲道沒有帶過去');
    let res=`<format id="r1" frameDuration="${num}/${den}s" width="${W}" height="${H}" colorSpace="1-1-1 (Rec. 709)"/>`,as='';
    for(const a of assets.values()){const v=a.kind!=='audio';as+=`<asset id="${a.id}" name="${esc(a.name)}" start="0s" duration="${a.kind==='image'?'0s':TS(a.dur)}" hasVideo="${v?1:0}"${v?` format="${fmt(a.w||W,a.h||H,a.kind==='image')}" videoSources="1"`:''} hasAudio="${a.hasA?1:0}"${a.hasA?' audioSources="1" audioChannels="2" audioRate="48000"':''}><media-rep kind="original-media" src="${esc(a.src)}"/></asset>`;}
    for(const f of fmts.values())res+=`<format id="${f.id}"${f.still?' name="FFVideoFormatRateUndefined"':` frameDuration="${num}/${den}s"`} width="${f.w}" height="${f.h}"/>`;res+=as;for(const[u,e]of eff)res+=`<effect id="${e.id}" name="${e.name}" uid="${u}"/>`;for(const m of medias)res+=`<media id="${m.id}" name="${esc(m.name)}">${m.xml}</media>`;
    const name=esc(o.name||P.seqName||'RiDEA 專案');
    const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.10"><resources>${res}</resources><library><event name="${name}"><project name="${name}"><sequence format="r1" duration="${TS(end)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k"><spine>${main}</spine></sequence></project></event></library></fcpxml>`;
    return{xml,clips:count,assets:assets.size,notes:[...notes]};}
  window.prFcpxml={parse,importFcp,exportFcp};
  reg('project.importFcpxml','讀入 Final Cut Pro 的 .fcpxml（取代目前時間軸，素材檔名一樣會自動接上）','text 或 url',async a=>{let t=a.text;if(!t&&a.url)t=await (await fetch(a.url)).text();if(!t)throw new Error('要給 text 或 url');return{nocommit:true,result:await importFcp(t)};});
  reg('project.exportFcpxml','把時間軸存成 Final Cut Pro 的 .fcpxml；pack true＝調色、去背、圖卡先算好，跟素材一起打包成 ZIP','name, pack, look（預設 true：算好調色、特效、去背、遮罩）, media（把原始素材也放進去）, noDownload',async a=>{a=a||{};if(a.pack){const r=await prXml.packFor('fc',a);if(!a.noDownload)download(r.blob,r.file);return{nocommit:true,result:{file:r.file,files:r.files.map(f=>f.name),bytes:r.blob.size,notes:r.notes,xml:a.noDownload?r.xml:undefined}};}const r=exportFcp(a);if(!a.noDownload)download(new Blob([r.xml],{type:'application/xml'}),(a.name||P.seqName||'raby-pr')+'.fcpxml');return{nocommit:true,result:{clips:r.clips,assets:r.assets,notes:r.notes,xml:a.noDownload?r.xml:undefined}};});
  async function ui(){const c=await rabyChoose('跟 Final Cut Pro（Mac、iPad）交換專案',[['in','讀入 Final Cut 的 .fcpxml…','在 Final Cut 選專案，用「檔案 → 輸出 XML」存出來的檔（.fcpxml 或 .fcpxmld 資料夾裡的 Info.fcpxml）'],['out','存給 Final Cut…','標題、字幕還能改字；調色、去背、圖卡先算好，一起打包']]);if(!c)return;
    if(c==='out'){prXml.outUI('fc');return;}
    if(P.clips.length&&!(await rabyConfirm('讀入會取代目前的時間軸，確定嗎？（素材庫的東西會留著）')))return;
    const inp=document.createElement('input');inp.type='file';inp.accept='.fcpxml,.xml,application/xml';inp.onchange=async()=>{const f=inp.files[0];if(!f)return;try{const r=await importFcp(await f.text());
      toast('讀入「'+r.name+'」：'+r.clips+' 段'+(r.missing.length?'，請把這些素材拖進來接上：'+r.missing.slice(0,4).join('、')+(r.missing.length>4?'…':''):'')+(r.notes.length?'。沒帶進來：'+r.notes.join('；'):''));}catch(e){toast(e.message);}};inp.click();}
  window.prFcpxml.ui=ui;
  const b0=document.getElementById('bXml');if(b0){const b=document.createElement('button');b.id='bFcpx';b.textContent='Final Cut';b.title='跟 Final Cut Pro（Mac、iPad）交換專案（.fcpxml）';b.className=b0.className;b.onclick=ui;b0.after(b);}
})();

/* v438 送到剪映專業版：把時間軸變成剪映的草稿資料夾（格式和特效對照表在 shared/jianying.js）。
   剪映自己存的專案有加密，讀不回來，所以只有送過去。
   - 位置、縮放、旋轉、透明度、進出場、關鍵影格、「動態」：不用一項一項換算。measure() 用假畫布跑一次真的 renderClip，記下每一格圖片畫在哪裡，再精簡成剪映的關鍵影格，所以新的動態不用改這裡也會帶過去。
   - 剪映沒有的調色、LUT、特效、穩定畫面、倒轉：bakeV() 把那一段先算成影片（跟匯出同一套畫法，但還沒縮放移動），在剪映裡位置大小照樣能改。聲音效果、降噪同樣用 bakeA() 算成 WAV。
   - 圖卡、形狀、動畫範本、片尾名單：bakeG() 一格一格存成透明背景的 MOV。
   - 做不到的一定寫進 notes 告訴使用者。 */
(function(){const J=window.rabyJY;if(!J)return;
  const TRM={dissolve:'fade',blurDis:'blur',dipBlack:'black',flash:'white',flashBright:'white',blurWhite:'glow',leakTr:'glow',sweep:'glow',slideL:'left',push:'left',rollL:'left',slideR:'right',pushR:'right',slideU:'up',pushU:'up',rollU:'up',slideD:'down',pushD:'down',wipe:'wipeR',wipeL:'wipeL',wipeD:'wipeD',wipeU:'wipeU',circle:'circle',clock:'scan',vSplit:'split',hSplit:'split',blinds:'blinds',blindsV:'blinds',zoom:'zoom',zoomThrough:'zoom',zoomBlur:'zoom',pop:'zoom',spin:'spin',spinBlur:'spin',whip:'whip',stretchTr:'stretch',glitchTr:'glitch',tvOff:'glitch',quake:'glitch',pixelTr:'pixel'};
  const moving=f=>!!(EFX[f.t]&&EFX[f.t].xf),graphic=c=>(window.prMotion&&prMotion.isMg(c))||isGfxClip(c)||isShpClip(c)||isCredClip(c)||isTtlClip(c),nz=o=>o&&JSON.stringify(o).match(/[1-9]/);
  const looks=c=>{const f=c.f||{};return f.br!==100&&f.br!=null||f.ct!==100&&f.ct!=null||f.sa!==100&&f.sa!=null||['tp','tn','hi','sh'].some(k=>+f[k])||!!f.lv||!!f.cw&&!!nz(f.cw)||!!f.cvp||!!c.lut||!!nz(c.hsl)||!!(c.cm&&c.cm.p)||!!c.hq||!!c.hc||!!+c.vib||!!+c.shp||!!(c.stab&&c.stab.d)||(c.fx||[]).some(x=>!moving(x));};
  const sound=c=>!!(prCl(c)||nz(c.aeq)&&Object.keys(c.aeq).some(k=>k!=='p'&&k!=='mf'&&+c.aeq[k])||!!c.vfx||+c.pan||c.chm&&c.chm!=='stereo');
  const clean=c=>({...c,id:-1,flipH:false,blend:'normal',fx:(c.fx||[]).filter(moving),f:{br:100,ct:100,sa:100},lut:null,hsl:null,cm:null,hq:null,hc:null,vib:0,shp:0,stab:null,key:null,msk:null,tmk:null,border:0,mask:null,cropL:0,cropT:0,cropR:0,cropB:0,fit:c.fit==='blur'?'contain':c.fit});
  /* 精簡：直線內插誤差在 tol 以內的格子不用留 */
  function rdp(t,v,tol){const keep=new Set([0,t.length-1]),st=[[0,t.length-1]];while(st.length){const[a,b]=st.pop();let m=0,k=-1;for(let i=a+1;i<b;i++){const e=Math.abs(v[i]-(v[a]+(v[b]-v[a])*(t[i]-t[a])/(t[b]-t[a])));if(e>m){m=e;k=i;}}if(m>tol){keep.add(k);st.push([a,k],[k,b]);}}return[...keep].sort((a,b)=>a-b).map(i=>[t[i],v[i]]);}
  const flat=(v,tol)=>Math.max(...v)-Math.min(...v)<=tol;
  let probe=null;const TINY=document.createElement('canvas');TINY.width=TINY.height=2;
  /* 一段片段在 a～z 秒之間每一格畫在哪裡 → 剪映的位置、縮放、旋轉、不透明 */
  function measure(c,sw,sh,a,z){const W=P.w,H=P.h,k=clean(c);if(!probe){const q=document.createElement('canvas');q.width=q.height=4;probe=q.getContext('2d');}
    const cw=1-(c.cropL||0)/100-(c.cropR||0)/100,ch=1-(c.cropT||0)/100-(c.cropB||0)/100,base=Math.min(W/(sw*cw),H/(sh*ch)),ox=((c.cropL||0)-(c.cropR||0))/200*sw*(c.flipH?-1:1),oy=((c.cropT||0)-(c.cropB||0))/200*sh;
    const n=Math.max(1,Math.min(5400,Math.round((z-a)*30))),T=[],R={x:[],y:[],sx:[],sy:[],rot:[],al:[]};let last=null,hit=null;
    probe.drawImage=function(s,dx,dy,dw){if(Math.abs(dx+sw/2)<.01&&Math.abs(dw-sw)<.01)hit={m:probe.getTransform(),al:probe.globalAlpha};};
    try{for(let i=0;i<=n;i++){const u=(z-a)*i/n;hit=null;probe.setTransform(1,0,0,1,0,0);renderClip(probe,W,H,k,TINY,sw,sh,Math.min(a+u,c.start+c.dur-1e-4));
      if(hit){const m=hit.m,sx=Math.hypot(m.a,m.b)||1e-6,sy=(m.a*m.d-m.b*m.c)/sx;let r=Math.atan2(m.b,m.a)*180/Math.PI;if(last)r+=360*Math.round((last.rot-r)/360);const X=m.a*ox+m.c*oy+m.e,Y=m.b*ox+m.d*oy+m.f;last={x:X/W*2-1,y:1-Y/H*2,sx:sx/base,sy:sy/base,rot:r,al:hit.al};}
      else last={...(last||{x:0,y:0,sx:1,sy:1,rot:0}),al:0};T.push(u);for(const q in R)R[q].push(last[q]);}}finally{delete probe.drawImage;}
    const o={kf:{}},TOL={x:.003,y:.003,sx:.003,sy:.003,rot:.15,al:.012},uni=R.sx.every((v,i)=>Math.abs(v-R.sy[i])<.004);
    for(const q in R){o[q]=R[q][0];if(q==='sy'&&uni){o.sy=o.sx;continue;}if(!flat(R[q],TOL[q]*.7))o.kf[q]=rdp(T,R[q],TOL[q]);}
    if(!uni&&(o.kf.sx||o.kf.sy)){o.kf.sx=o.kf.sx||[[0,o.sx],[z-a,o.sx]];o.kf.sy=o.kf.sy||[[0,o.sy],[z-a,o.sy]];}
    return o;}
  const pngOf=c=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('圖片存不起來')),'image/png'));
  const even=v=>Math.max(2,Math.round(v/2)*2),fpsOf=()=>Math.max(10,Math.min(60,Math.round(P.fps||30)));
  /* 暫時讓時間軸上只剩這一段，用匯出的方式算 */
  async function solo(cl,fn){const keep=P.clips,t0=P.t;realClips=keep;dropAllEls();P.clips=[cl];try{return await fn();}finally{dropAllEls();P.clips=keep;realClips=null;P.t=t0;}}
  const alone=(c,a,z)=>{const q={...c,id:uid++,nest:undefined,start:0,dur:z-a,in:(c.in||0)+(a-c.start)*(c.speed||1),fadeIn:0,fadeOut:0,inT:'none',outT:'none',kb:'none',kf:undefined,mv:undefined,tr:undefined,axf:0,vk:undefined,duck:undefined,off:false,mute:false,vol:1,op:1,x:0,y:0,scale:1,rot:0,flipH:false,mask:null,msk:undefined,tmk:undefined,border:0,cropL:0,cropT:0,cropR:0,cropB:0,blend:'normal',fit:'contain',key:undefined,fx:(c.fx||[]).filter(f=>!moving(f)),mc:undefined,grp:undefined};
    if(c.rev)q.in=(c.in||0)+(c.start+c.dur-z)*(c.speed||1);if(c.vr){q.in=srcAt(c,a);q.speed=(srcAt(c,z)-q.in)/(z-a);}return q;};
  async function bakeA(c,a,z){const t=trackOf(c.track),k={vol:t.vol,mute:t.mute,solo:t.solo},all=TRACKS.map(x=>x.solo);t.vol=1;t.mute=false;TRACKS.forEach(x=>x.solo=false);
    try{const cl=alone(c,a,z);return await solo(cl,()=>mixAudio(z-a));}finally{Object.assign(t,k);TRACKS.forEach((x,i)=>x.solo=all[i]);}}
  async function bakeV(c,m,a,z,prog,stop){const s=Math.min(1,Math.max(1920,P.w,P.h)/Math.max(m.w,m.h)),w=even(m.w*s),h=even(m.h*s),fps=fpsOf(),bit=Math.round(Math.min(6e7,Math.max(1.2e7,w*h*fps*.24)));
    let au=c.mute?null:await bakeA(c,a,z),wv=null;const ck=await rabyFast.check(w,h,fps,bit,!!au);if(ck.why)throw new Error(ck.why);if(ck.audio==='opus'){wv=au;au=null;}/* 不能編 AAC 的瀏覽器：剪映讀不到 Opus，聲音另外放一段 WAV */
    const cv2=document.createElement('canvas');cv2.width=w;cv2.height=h;const x=cv2.getContext('2d'),cl=alone(c,a,z);
    const blob=await solo(cl,()=>rabyFast.encode({canvas:cv2,w,h,fps,bitrate:bit,duration:z-a,audio:au,cancelled:stop,onProgress:prog,renderFrame:async(i,t)=>{P.t=Math.min(t,cl.dur-1e-4);sync();await waitSeeks();const r=elMap.get(cl.id);x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.filter='none';x.globalCompositeOperation='source-over';x.fillStyle='#000';x.fillRect(0,0,w,h);if(r&&r.el.readyState>=2)renderClip(x,w,h,cl,r.el,r.el.videoWidth,r.el.videoHeight,P.t);}}));
    return{blob,w,h,wv};}
  async function bakeI(c,m){const s=Math.min(1,4096/Math.max(m.w,m.h)),w=Math.round(m.w*s),h=Math.round(m.h*s),q=document.createElement('canvas');q.width=w;q.height=h;const cl=alone(c,c.start,c.start+c.dur);renderClip(q.getContext('2d'),w,h,cl,m.img,m.w,m.h,cl.dur/2);return{blob:await pngOf(q),w,h};}
  async function bakeG(c,a,z,still,prog,stop,pro){const k=Math.min(1,1920/Math.max(P.w,P.h)),w=even(P.w*k),h=even(P.h*k),q=document.createElement('canvas');q.width=w;q.height=h;const x=q.getContext('2d',{willReadFrequently:true}),fps=Math.min(30,fpsOf()),t0=P.t,rc=renderClip,N=still?1:Math.max(1,Math.round((z-a)*fps)),out=[];let prev=null,pb=null;
    const keepC=realClips=P.clips;P.clips=[];/* 畫的時候時間軸先清空，預覽才不會一直重畫整條時間軸 */
    const one=t=>{x.clearRect(0,0,w,h);renderClip=(X,W,H,C,src)=>{x.drawImage(src,0,0,w,h);};P.t=t;try{drawVisual(c);}finally{renderClip=rc;P.t=t0;}};
    try{for(let i=0;i<N;i++){if(stop())throw new Error('cancel');one(still?a+(z-a)*.5:Math.min(a+(i+.5)/fps,c.start+c.dur-1e-3));const d=new Uint32Array(x.getImageData(0,0,w,h).data.buffer);let same=!!prev;if(same)for(let j=0;j<d.length;j++)if(d[j]!==prev[j]){same=false;break;}if(!same){pb=await pngOf(q);prev=d;}out.push(pb);if(i%5===0){prog(i/N);await sleep(0);}}}finally{P.clips=keepC;realClips=null;}
    if(new Set(out).size===1)return{blob:out[0],w,h,photo:true};if(pro&&window.rabyProres){/* 給 Premiere、Final Cut：ProRes 4444 */let bm=null,of=null;const y=q.getContext('2d');return{blob:await rabyProres.mov({w,h,fps,n:N,kind:'4444',alpha:true,cancelled:stop,frame:async i=>{if(out[i]!==of){bm&&bm.close();bm=await createImageBitmap(out[i]);of=out[i];y.setTransform(1,0,0,1,0,0);y.clearRect(0,0,w,h);y.drawImage(bm,0,0);}return q;}}),w,h,dur:N/fps};}return{blob:await J.mov(out,w,h,fps),w,h,dur:N/fps};}
  /* 時間軸 → 剪映的軌道。o：{look 調色特效算進去, gfx mov/png/none, text 字幕大小倍率, path 素材資料夾} */
  async function collect(o,prog,stop){const notes=new Set(),files=[],used=new Set(),W=P.w,H=P.h,seen=new Map();let baked=0,done=0;
    const fname=n=>{n=String(n||'素材').replace(/[\\/:*?"<>|#%&]/g,'_').trim()||'素材';let q=n,i=2;while(used.has(q.toLowerCase()))q=n.replace(/(\.[^.]+)?$/,e=>'-'+(i++)+e);used.add(q.toLowerCase());return q;};
    const put=(n,blob)=>{const f=fname(n);files.push({name:'materials/'+f,blob});return{path:J.HOLD+'/materials/'+f,name:f};};
    const srcMat=async m=>{if(seen.has(m.id))return seen.get(m.id);let r;const kind=m.kind==='image'?'photo':m.kind;
      if(kind==='photo'&&!/\.(png|jpe?g)$/i.test(m.name)){const q=document.createElement('canvas');q.width=m.w;q.height=m.h;q.getContext('2d').drawImage(m.img,0,0,m.w,m.h);r=put(m.name.replace(/\.[^.]+$/,'')+'.png',await pngOf(q));}
      else if(o.path){const s=o.path.includes('\\')?'\\':'/';r={path:o.path.replace(/[\\/]+$/,'')+s+m.name,name:m.name};}
      else{let b=m.file;if(!b)b=await(await fetch(m.url)).blob();r=put(m.name,b);}
      if(/\.(webm|ogg|opus)$/i.test(m.name))notes.add('剪映可能打不開 WebM／OGG 素材（'+m.name+'）');
      r={...r,kind,w:m.w,h:m.h,dur:m.dur};seen.set(m.id,r);return r;};
    const span=c=>{const n=nestWin(c),a=Math.max(c.start,n?n[0]:c.start),z=Math.min(c.start+c.dur,n?n[1]:c.start+c.dur);return z-a>.02?[a,z]:null;};
    const vUp=vTracksUp(),lanes=new Map(),aud=new Map(),txt=[],place=(L,s)=>{let l=L.find(q=>!q.some(k=>k.start<s.start+s.dur-1e-4&&k.start+k.dur>s.start+1e-4));if(!l)L.push(l=[]);l.push(s);return l;};
    const lane=(i,j)=>{const k=i*1000+j;if(!lanes.has(k))lanes.set(k,[[]]);return lanes.get(k);},segOf=new Map(),NV=P.clips.filter(c=>c.kind==='nest');
    NV.forEach(n=>{if(n.x||n.y||n.rot||n.scale!==1&&n.scale!=null||n.op<1||n.kf&&n.kf.length||n.mask||n.msk||n.mv||looks(n)||(n.fx||[]).length)notes.add('巢狀整組的縮放、位置、特效不會帶過去（裡面的片段會攤開放在時間軸上）');});
    const list=P.clips.filter(c=>c.kind!=='nest').sort((a,b)=>a.start-b.start);
    for(const c of list){if(stop())throw new Error('cancel');prog(done/list.length,'整理第 '+(done+1)+' 段');done++;const sp=span(c);if(!sp)continue;const[a,z]=sp,dur=z-a,nest=c.nest&&P.clips.find(k=>k.id===c.nest),tk=trackOf(c.track),visible=!c.off&&!(nest&&nest.off)&&!(tk&&tk.hide)&&!(nest&&(trackOf(nest.track)||{}).hide);
      const sub=(f,k)=>prog((done-1+f)/list.length,k);
      if(c.kind==='text'){if(!c.text||!String(c.text).trim())continue;const s={text:c.text,start:a,dur,size:Math.max(1,+(c.size/(Math.min(W,H)/1080)/10*(o.text||1)).toFixed(2)),color:c.color,bold:(+c.weight||400)>=700,x:(c.x-50)/50,y:(50-c.y)/50,visible,kf:{}};
        if(c.rich&&c.rich.length)s.runs=prRich.runs(c);if(c.strokeW>0)s.stroke={c:c.stroke,w:Math.min(.2,c.strokeW/c.size)};if(c.bgOn)s.bg={c:c.bg,a:.75};
        if(c.kf&&c.kf.length){const T=[],X=[],Y=[],S=[],n=Math.min(5400,Math.round(dur*30));for(let i=0;i<=n;i++){const u=dur*i/n,q=kfAt(c,a-c.start+u);T.push(u);X.push((q.x-50)/50);Y.push((50-q.y)/50);S.push(q.size/c.size);}s.x=X[0];s.y=Y[0];s.sx=S[0];if(!flat(X,.002))s.kf.x=rdp(T,X,.003);if(!flat(Y,.002))s.kf.y=rdp(T,Y,.003);if(!flat(S,.002))s.kf.sx=rdp(T,S,.003);}
        const d=Math.max(.1,c.animD||.5);s.anim=c.anim&&c.anim!=='none'?[c.anim,d]:c.fadeIn>0?['fade',c.fadeIn]:null;s.out=c.animOut&&c.animOut!=='none'?[c.animOut,d]:c.fadeOut>0?['fade',c.fadeOut]:null;
        if(c.kara)notes.add('字幕逐字變色沒有帶過去（剪映裡可以自己選一個）');notes.add('字幕是可以改的文字，字型會變成剪映的預設字型');place(txt,s);continue;}
      const m=mediaOf(c);if(!m||m.missing){notes.add('缺素材的片段跳過了');continue;}
      if(isAdjClip(c)){notes.add('調整圖層不會帶過去');continue;}
      const fIn=a>c.start+1e-4?0:c.fadeIn||0,fOut=z<c.start+c.dur-1e-4?0:c.fadeOut||0,tv=trackVol(c);let s={start:a,dur,visible,speed:c.speed||1,in:(c.in||0)+(a-c.start)*(c.speed||1),vol:c.mute||!trackAudible(c)||(nest&&nest.mute)?0:c.vol*tv,fadeIn:fIn,fadeOut:fOut,tone:c.pitch==='shift',kf:{}};
      const volKf=()=>{if(!(s.vol>0)||!((c.vk&&c.vk.length)||(c.duck&&c.duck.on)))return;const T=[],V=[],n=Math.min(6000,Math.round(dur*20));for(let i=0;i<=n;i++){const u=dur*i/n;T.push(u);V.push(s.vol*duckK(c,a+u));}if(!flat(V,.01))s.kf.vol=rdp(T,V,.015);else s.vol=V[0];};
      const ai=vUp.findIndex(t=>t.id===c.track);
      if(ai<0){if(!aud.has(c.track))aud.set(c.track,[[]]);volKf();
        if((c.rev||c.vr||sound(c))&&o.look&&s.vol>0){sub(.2,'處理聲音效果');const b=await bakeA(c,a,z);if(b){const q=put(m.name.replace(/\.[^.]+$/,'')+'-處理好.wav',new Blob([prAudioExport.wav(b,16)],{type:'audio/wav'}));s.mat={...q,kind:'audio',dur:b.duration};s.in=0;s.speed=1;baked++;}}
        else if(c.rev||c.vr||sound(c))notes.add('降噪、等化器、左右聲道、倒轉的聲音沒有帶過去');
        if(!s.mat){const q=await srcMat(m);s.mat={...q,kind:'audio'};}if(c.axf>0)notes.add('聲音交叉淡化沒有帶過去');place(aud.get(c.track),s);continue;}
      const L=nest?Math.max(0,vUp.findIndex(t=>t.id===nest.track)):ai,L2=lane(L,nest?ai+1:0);let sw=m.w,sh=m.h,cc=c,side=null;
      if(graphic(c)){if(o.gfx==='none'){notes.add('圖卡、形狀、動畫沒有帶過去');continue;}const b=await bakeG(c,a,z,o.gfx==='png',f=>sub(f,'畫動畫 '+Math.round(f*100)+'%'),stop),nm=c.mg?'動畫':c.gfx?'圖卡':c.shp?'形狀':c.ttl?'標題':'片尾名單',q=put(nm+'.'+(b.photo?'png':'mov'),b.blob);sw=W;sh=H;cc={...c,fit:'cover'};s.mat={...q,kind:b.photo?'photo':'video',w:b.w,h:b.h,dur:b.dur};s.in=0;s.speed=1;s.vol=1;notes.add('圖卡、形狀、動畫變成'+(o.gfx==='png'?'圖片':'透明背景的影片')+'，字要回這裡改');}
      else{const rev=!!(c.rev||c.vr)&&m.kind==='video',lk=looks(c),want=lk||rev||(m.kind==='video'&&sound(c)&&s.vol>0);
        if(want&&o.look){if(c.key&&lk)notes.add('去背的片段，調色和特效也一起算進影片了，去背在剪映裡要再微調');sub(0,'把調色和特效算進影片');
          try{if(m.kind==='image'){const b=await bakeI(c,m);s.mat={...put(m.name.replace(/\.[^.]+$/,'')+'-調好.png',b.blob),kind:'photo',w:b.w,h:b.h};}
            else{const b=await bakeV(c,m,a,z,f=>sub(f,'把調色和特效算進影片 '+Math.round(f*100)+'%'),stop);s.mat={...put(m.name.replace(/\.[^.]+$/,'')+'-調好.mp4',b.blob),kind:'video',w:b.w,h:b.h,dur};s.in=0;s.speed=1;if(b.wv&&s.vol>0){const q=put(m.name.replace(/\.[^.]+$/,'')+'-聲音.wav',new Blob([prAudioExport.wav(b.wv,16)],{type:'audio/wav'}));side={mat:{...q,kind:'audio',dur:b.wv.duration}};}}baked++;}
          catch(e){if(e.message==='cancel')throw e;notes.add('「'+m.name+'」的調色特效算不出來，改放原片（'+e.message+'）');}}
        else if(want)notes.add('調色、特效、穩定畫面、倒轉沒有帶過去（只放原片）');
        if(!s.mat)s.mat=await srcMat(m);}
      volKf();const g=measure(cc,sw,sh,a,z);s={...s,...g,kf:{...g.kf,...s.kf}};
      if(c.cropL||c.cropT||c.cropR||c.cropB)s.crop={l:(c.cropL||0)/100,t:(c.cropT||0)/100,r:(c.cropR||0)/100,b:(c.cropB||0)/100};
      s.flip=!!c.flipH;if(c.fit==='blur')s.blur=true;if(c.blend&&c.blend!=='normal'){const b=c.blend==='add'?'screen':c.blend;if(J.MIX[b])s.blend=b;else notes.add('「差異」混合模式剪映沒有');}
      if(c.key&&c.key.bg){s.blend=c.key.bg==='white'?'multiply':'screen';notes.add('黑底、白底的特效改用剪映的混合模式');}
      else if(c.key&&c.key.on!==false){s.key={col:c.key.col||'#00b140',amt:Math.max(.05,Math.min(1,(c.key.tol==null?40:c.key.tol)/100))};notes.add('綠幕去背改用剪映的色度摳圖，強度要在剪映看一下');}
      if(c.mask==='circle'||c.mask==='round'){const r=Math.min(sw,sh),cw=1-((c.cropL||0)+(c.cropR||0))/100,ch=1-((c.cropT||0)+(c.cropB||0))/100;/* 剪映的遮罩照裁切後的範圍算 */s.mask=c.mask==='circle'?{k:'circle',w:r/sw/cw,h:r/sh/ch,cx:((c.cropR||0)-(c.cropL||0))/100/cw,cy:((c.cropT||0)-(c.cropB||0))/100/ch}:{k:'rect',w:1,h:1,round:Math.max(0,Math.min(1,(c.radius==null?16:c.radius)/50))};if(c.border>0)notes.add('圓形、圓角片段的外框線沒有帶過去');}
      else if(c.msk&&c.msk.length)notes.add('自己畫的遮罩沒有帶過去');if(c.pin)notes.add('「貼到四個角」沒有帶過去');if(c.tmk)notes.add('「影片放進字裡」沒有帶過去');
      [c.inT,c.outT].forEach((v,i)=>{if((i?fOut:fIn)>0&&v&&!['none','fade','slideL','slideU','zoom'].includes(v))notes.add('有些進出場動畫只帶了位置和透明度');});
      if(side){if(!aud.has('side'))aud.set('side',[[]]);place(aud.get('side'),{...s,...side,kf:s.kf.vol?{vol:s.kf.vol}:{}});s.vol=0;delete s.kf.vol;}place(L2,s);segOf.set(c.id,s);
      if(c.tr&&c.tr.d>0){const p=adjPrev(c),ps=p&&segOf.get(p.id);if(ps&&Math.abs(ps.start+ps.dur-s.start)<.02){ps.tr={k:TRM[c.tr.type]||'fade',d:Math.max(.1,trD(c))};notes.add('轉場換成剪映裡最像的那一種（要連網下載）');}}}
    const tracks=[];[...lanes.keys()].sort((a,b)=>a-b).forEach(k=>lanes.get(k).forEach(l=>{if(l.length)tracks.push({kind:'v',segs:l});}));
    ['side',...TRACKS.filter(t=>t.kind==='a').map(t=>t.id)].forEach(t=>(aud.get(t)||[]).forEach(l=>{if(l.length)tracks.push({kind:'a',segs:l});}));txt.forEach(l=>tracks.push({kind:'t',segs:l}));
    if(!tracks.length)throw new Error('時間軸是空的');if((P.markers||[]).length)notes.add('標記沒有帶過去');
    const v1=(tracks.find(t=>t.kind==='v')||{segs:[]}).segs,magnet=!!v1.length&&v1.every((s,i)=>Math.abs(s.start-(i?v1[i-1].start+v1[i-1].dur:0))<.002);
    return{tracks,files,notes:[...notes],baked,magnet,segs:tracks.reduce((n,t)=>n+t.segs.length,0)};}
  let busy=null;
  /* 做出草稿資料夾裡的全部檔案 */
  async function make(o,prog){o={look:true,gfx:'mov',text:1,path:'',...o};if(!P.clips.length)throw new Error('時間軸是空的');if(busy||exporting)throw new Error('正在匯出，等它做完再試');pause();const psel=P.sel;busy={cancel:false};const me=busy;prog=prog||(()=>{});
    let cover=null;try{const s=Math.min(1,480/Math.max(P.w,P.h)),f=await prFrames.grabMany([Math.min(1,total()/2)],s);const q=f&&f[0]&&f[0].c;if(q&&q.toBlob)cover=await new Promise(r=>q.toBlob(r,'image/jpeg',.85));}catch(e){}
    const ex={cancel:false,fast:true,fps0:P.fps};let r;try{origOn();exporting=ex;P.sel=null;r=await collect(o,prog,()=>me.cancel);}finally{if(exporting===ex)exporting=null;origOff();P.sel=psel;busy=null;sync();draw.ok=false;}
    const name=String(o.name||P.seqName||'RiDEA 剪輯').replace(/[\\/:*?"<>|]/g,'_').trim()||'RiDEA 剪輯',d=J.build({name,w:P.w,h:P.h,fps:fpsOf(),tracks:r.tracks,cover:!!cover,magnet:r.magnet}),txt=new Blob([JSON.stringify(d.content)],{type:'application/json'});
    /* Windows 版讀 draft_content.json，Mac 版讀 draft_info.json，內容一樣，兩個都放 */
    const files=[{name:'draft_content.json',blob:txt},{name:'draft_info.json',blob:txt},{name:'draft_meta_info.json',blob:new Blob([JSON.stringify(d.meta)],{type:'application/json'})},...(cover?[{name:'draft_cover.jpg',blob:cover}]:[]),...r.files];
    return{...r,name,files,size:files.reduce((n,f)=>n+f.blob.size,0),content:d.content,meta:d.meta};}
  /* 直接寫進使用者選的草稿資料夾：只新增一個資料夾，不動別的 */
  async function writeTo(dir,r){let n=r.name,i=2;for(;;){try{await dir.getDirectoryHandle(n);n=r.name+'-'+(i++);}catch(e){if(e.name==='NotFoundError')break;if(e.name==='TypeMismatchError'){n=r.name+'-'+(i++);continue;}throw e;}}
    const d=await dir.getDirectoryHandle(n,{create:true}),mt=r.files.some(f=>f.name.startsWith('materials/'))?await d.getDirectoryHandle('materials',{create:true}):null;
    if(n!==r.name){r.meta.draft_name=n;r.files.find(f=>f.name==='draft_meta_info.json').blob=new Blob([JSON.stringify(r.meta)]);}
    /* 草稿檔最後才寫，寫到一半失敗時剪映不會看到壞的草稿 */
    for(const f of[...r.files].reverse()){const h=f.name.startsWith('materials/')?await mt.getFileHandle(f.name.slice(10),{create:true}):await d.getFileHandle(f.name,{create:true}),w=await h.createWritable();await w.write(f.blob);await w.close();}return n;}
  const KEY='raby_pr_jy';let S={look:true,gfx:'mov',text:100,path:'',usePath:false};try{S={...S,...JSON.parse(localStorage.getItem(KEY)||'{}')};}catch(e){}
  const mb=n=>n>1e9?(n/1e9).toFixed(1)+' GB':Math.max(.1,n/1e6).toFixed(1)+' MB';let dlg=null;
  function ui(){if(!P.clips.length)return toast('時間軸是空的，先放影片');const canDir=!!window.showDirectoryPicker;
    if(!dlg){dlg=document.createElement('dialog');dlg.className='jyDlg';dlg.innerHTML=`<h3>送到剪映專業版</h3>
<label class="r"><span>草稿名稱</span><input id="jyName"></label>
<label class="r"><span>調色、特效</span><select id="jyLook"><option value="1">算進影片（畫面一樣）</option><option value="0">不帶，只放原片</option></select></label>
<label class="r"><span>圖卡、動畫</span><select id="jyGfx"><option value="mov">會動的透明影片</option><option value="png">靜止的圖片</option><option value="none">不帶</option></select></label>
<label class="r"><span>素材檔</span><select id="jyMat"><option value="0">一起放進去</option><option value="1">用電腦上原本的檔案</option></select></label>
<label class="r" id="jyPathR"><span>素材資料夾</span><input id="jyPath" placeholder="例：D:\\拍攝\\1223"></label>
<label class="r" title="剪映的字級跟這裡不一樣，過去後太大或太小就調這裡再送一次"><span>字幕大小</span><input type="number" id="jyText" min="30" max="300" step="5"><i>%</i></label>
<div id="jyProg" hidden><div><b></b></div><span></span></div><div id="jyOut" hidden></div>
<div class="b"><button id="jyClose">關閉</button><button id="jyDir" title="選剪映的草稿資料夾，直接把草稿寫進去">直接放進剪映…</button><button id="jyZip" class="pri">存成 ZIP</button></div>`;document.body.append(dlg);
      const st=document.createElement('style');st.textContent='.jyDlg{width:min(440px,94vw)}.jyDlg h3{margin:0 0 12px}.jyDlg .r{display:flex;align-items:center;gap:8px;margin:8px 0}.jyDlg .r span{width:84px;flex:none;color:var(--mut)}.jyDlg .r input:not([type=number]),.jyDlg .r select{flex:1;min-width:0}.jyDlg .r input[type=number]{width:80px}.jyDlg .r i{font-style:normal;color:var(--mut)}.jyDlg .b{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}.jyDlg [hidden]{display:none!important}#jyProg{margin:12px 0}#jyProg div{height:6px;border-radius:3px;background:var(--field);overflow:hidden}#jyProg b{display:block;height:100%;width:0;background:var(--acc)}#jyProg span{font-size:12px;color:var(--mut)}#jyOut{margin-top:12px;padding:10px 12px;border-radius:var(--r2);background:var(--field);font-size:13px;line-height:1.6;max-height:38vh;overflow:auto}#jyOut ol,#jyOut ul{margin:4px 0 8px;padding-left:20px}';document.head.append(st);
      const g=i=>dlg.querySelector('#'+i),save=()=>{S={look:g('jyLook').value==='1',gfx:g('jyGfx').value,usePath:g('jyMat').value==='1',path:g('jyPath').value.trim(),text:Math.max(30,Math.min(300,+g('jyText').value||100))};g('jyPathR').hidden=!S.usePath;try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}};dlg.addEventListener('change',save);
      g('jyClose').onclick=()=>{if(busy)busy.cancel=true;else dlg.close();};dlg.addEventListener('cancel',e=>{if(busy){e.preventDefault();busy.cancel=true;}});
      const run=async dir=>{save();if(S.usePath&&!/^([a-z]:[\\/]|\/|\\\\)/i.test(S.path))return toast('請貼上素材資料夾的完整路徑，例如 D:\\拍攝\\1223');
        let h=null;if(dir){try{h=await showDirectoryPicker({id:'raby-jy',mode:'readwrite'});}catch(e){if(e.name!=='AbortError')toast('這個資料夾不能寫入，請改用「存成 ZIP」');return;}}
        const bs=['jyZip','jyDir'].map(g);bs.forEach(b=>b.disabled=true);g('jyClose').textContent='取消';g('jyOut').hidden=true;g('jyProg').hidden=false;const prog=(f,t)=>{g('jyProg').querySelector('b').style.width=Math.round(f*100)+'%';g('jyProg').querySelector('span').textContent=t||'';};
        try{const r=await make({name:g('jyName').value,look:S.look,gfx:S.gfx,text:S.text/100,path:S.usePath?S.path:''},prog);let how;
          if(h){prog(1,'寫進資料夾（'+mb(r.size)+'）');const n=await writeTo(h,r);how='<b></b><ol><li>打開剪映（已經開著就關掉重開），草稿清單裡會有這一份。</li></ol>';g('jyOut').innerHTML=how;g('jyOut').querySelector('b').textContent='已放進「'+h.name+'／'+n+'」';}
          else{prog(1,'打包 ZIP（'+mb(r.size)+'）');download(await rabyZip(r.files),r.name+'.zip');g('jyOut').innerHTML='<b>ZIP 已下載，接下來：</b><ol><li>剪映右上角「全局设置 → 草稿」，看「草稿位置」是哪個資料夾，打開它。</li><li>把 ZIP 移進去，按右鍵「解壓縮全部」（Mac 點兩下）。</li><li>關掉剪映重開，草稿清單裡就有了。</li></ol>';}
          if(r.notes.length){const u=document.createElement('ul');r.notes.forEach(t=>{const l=document.createElement('li');l.textContent=t;u.append(l);});g('jyOut').append(Object.assign(document.createElement('b'),{textContent:'要留意'}),u);}g('jyOut').hidden=false;}
        catch(e){toast(e.message==='cancel'?'已取消':e.message);}finally{bs.forEach(b=>b.disabled=false);g('jyClose').textContent='關閉';g('jyProg').hidden=true;}};
      g('jyZip').onclick=()=>run(false);g('jyDir').onclick=()=>run(true);}
    const g=i=>dlg.querySelector('#'+i);g('jyName').value=P.seqName&&P.seqName!=='序列 1'?P.seqName:'RiDEA 剪輯 '+new Date().toLocaleDateString('sv-SE');g('jyLook').value=S.look?'1':'0';g('jyGfx').value=S.gfx;g('jyMat').value=S.usePath?'1':'0';g('jyPath').value=S.path;g('jyPathR').hidden=!S.usePath;g('jyText').value=S.text;g('jyDir').hidden=!canDir;g('jyOut').hidden=true;dlg.showModal();}
  window.prJianying={make,writeTo,measure,rdp,flat,bakeG,bakeA,alone,solo,graphic,looks,sound,ui,cancel:()=>{if(busy)busy.cancel=true;}};
  reg('project.exportJianying','把時間軸做成剪映專業版的草稿（ZIP，解壓縮到剪映的草稿資料夾）','name, look（調色特效算進影片，預設 true）, gfx（圖卡動畫：mov、png、none）, text（字幕大小倍率，1＝原本）, path（素材資料夾完整路徑；給了就不打包素材）, noDownload',async a=>{a=a||{};if(a.gfx!=null&&!['mov','png','none'].includes(a.gfx))throw new Error('gfx 要是 mov、png 或 none');const r=await make({...a,look:a.look!==false,gfx:a.gfx||'mov',text:a.text!=null?numv(a.text,.3,3,1):1});if(!a.noDownload)download(await rabyZip(r.files),r.name+'.zip');return{nocommit:true,result:{name:r.name,segments:r.segs,baked:r.baked,size:r.size,files:r.files.map(f=>f.name),notes:r.notes}};});
  const b0=document.getElementById('bFcpx');if(b0){const b=document.createElement('button');b.id='bJy';b.textContent='送到剪映';b.title='把時間軸做成剪映專業版的草稿';b.className=b0.className;b.onclick=ui;b0.after(b);}
})();

/* v608 把別的剪輯軟體沒有的畫面先算好（存給 Premiere、Final Cut 時用）：prBake.run(目標,選項,進度,停) → {gfx,sfx,hide,files,notes}
   - need(c,目標)：這一段要不要先算。src＝照素材大小算（調色、去背、圓形、鏡像…），位置縮放還能在那邊改；
     frame＝照畫面算（畫面上的遮罩、貼到四個角、影片放進字裡、外框、模糊背景、會超出素材的特效），位置也一起算進去。
   - 要透明的存 ProRes 4444（shared/prores.js），不透明的存 H.264；整段不動的存 PNG。前後有轉場時多算一小段，轉場才有畫面可以疊。
   - 聲音效果（降噪、等化器、左右聲道、倒轉、變速曲線）另外算成 WAV。原本的時間軸不會動。 */
window.prBake=(function(){const J=window.prJianying;if(!J||!window.rabyProres)return null;
  const even=v=>Math.max(2,Math.round(v/2)*2),keyOn=c=>!!(c.key&&c.key.on!==false),shaped=c=>c.mask==='circle'||c.mask==='round',png=q=>new Promise((r,j)=>q.toBlob(b=>b?r(b):j(new Error('圖片存不起來')),'image/png')),rateF=()=>{const f=Math.round(P.fps||30);return P.ntsc?f*1000/1001:f;};
  const over=c=>(c.fx||[]).some(f=>EFX[f.t]&&!EFX[f.t].xf);
  function full(c,m){if(c.cropL||c.cropR||c.cropT||c.cropB||c.mask&&c.mask!=='none'||Math.abs(m.w/m.h/(P.w/P.h)-1)>.01)return false;const q=J.measure({...c,fadeIn:0,fadeOut:0},m.w,m.h,c.start,c.start+c.dur);return!q.kf.x&&!q.kf.y&&!q.kf.sx&&!q.kf.rot&&Math.abs(q.x)<.004&&Math.abs(q.y)<.004&&Math.abs(q.rot)<.1&&Math.abs(q.sx-1)<.01&&Math.abs(q.sy-1)<.01;}
  /* 底下沒有別的畫面：直接畫在黑底上，不用透明（檔案小很多，加在整個畫面的顏色也一模一樣） */
  const bottom=c=>{if(c.nest||c.blend&&c.blend!=='normal')return false;const up=vTracksUp(),i=up.findIndex(t=>t.id===c.track);return!P.clips.some(k=>k!==c&&!k.nest&&k.kind!=='text'&&!k.off&&k.start<c.start+c.dur-.01&&k.start+k.dur>c.start+.01&&up.findIndex(t=>t.id===k.track)<i&&trackKind(k.track)==='v'&&!(trackOf(k.track)||{}).hide);};
  function need(c,to){const q=need0(c,to);return q&&q.mode==='frame'?{mode:'frame',alpha:!bottom(c)}:q;}
  function need0(c,to){if(c.kind==='text'||isAdjClip(c)||trackKind(c.track)!=='v')return null;const G=J.graphic(c),nest=c.kind==='nest',m=nest?null:mediaOf(c);if(!nest&&(!m||m.missing))return null;
    const lk=J.looks(c),msk=!!(c.msk&&c.msk.length),tmk=!!(c.tmk&&c.tmk.src&&c.tmk.src!=='none'),bg=keyOn(c)&&!!c.key.bg,key=keyOn(c)&&(!bg||to==='fc'),ek=!!c.ek;
    if(nest)return lk||msk||shaped(c)||c.border>0||c.pin||over(c)?{mode:'frame',alpha:true}:null;
    if(G)return lk||msk||tmk||c.pin||key||shaped(c)||c.border>0?{mode:'frame',alpha:true}:null;
    if(msk||tmk||c.pin||c.border>0||over(c)&&!full(c,m))return{mode:'frame',alpha:true};
    if(c.fit==='blur')return{mode:'frame',alpha:true};
    const alpha=key||shaped(c)||!!m.alpha||m.kind==='image';
    if(lk||ek||key||shaped(c)||c.flipH||m.kind==='video'&&(c.vr&&to==='pr'||c.rev&&to==='fc'))return{mode:'src',alpha};return null;}
  /* 一格一格畫 → 影片檔 */
  async function movie(w,h,n,fps,alpha,frame,prog,stop){if(!alpha){const br=Math.round(Math.min(8e7,Math.max(1.5e7,w*h*fps*.3))),ck=await rabyFast.check(w,h,fps,br,false);if(!ck.why)return{ext:'.mp4',blob:await rabyFast.encode({canvas:await frame(0),w,h,fps,bitrate:br,duration:n/fps,audio:null,cancelled:stop,onProgress:prog,renderFrame:i=>frame(i)})};}
    return{ext:'.mov',blob:await rabyProres.mov({w,h,fps,n,kind:alpha?'4444':'hq',alpha,frame,onP:prog,cancelled:stop})};}
  const canvas=(w,h)=>{const q=document.createElement('canvas');q.width=w;q.height=h;return q;};
  async function src(c,q,prog,stop){const m=mediaOf(c),k=Math.min(1,Math.max(1920,P.w,P.h)/Math.max(m.w,m.h)),w=even(m.w*k),h=even(m.h*k),sp=c.speed||1,fps=rateF(),img=m.kind==='image',cut=c.rev||c.vr||c.ek||img;
    const nx=P.clips.find(x=>x!==c&&x.track===c.track&&(x.nest||null)===(c.nest||null)&&x.tr&&Math.abs(c.start+c.dur-x.start)<.02),pre=cut?0:Math.min(trPre(c),(c.in||0)/sp),post=cut||!nx?0:Math.max(0,Math.min(trPost(nx),(m.dur-(c.in||0))/sp-c.dur));
    const a=c.start-pre,z=c.start+c.dur+post,cl={...J.alone(c,a,z),flipH:!!c.flipH,key:keyOn(c)&&(!c.key.bg||q.to==='fc')?c.key:undefined,mask:c.mask,radius:c.radius};if(q.alpha)for(const e of['cropL','cropT','cropR','cropB'])cl[e]=c[e];
    const cv2=canvas(w,h),x=cv2.getContext('2d',{alpha:q.alpha}),dr=(s,sw,sh,t)=>{x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.filter='none';x.globalCompositeOperation='source-over';if(q.alpha)x.clearRect(0,0,w,h);else{x.fillStyle='#000';x.fillRect(0,0,w,h);}renderClip(x,w,h,cl,s,sw,sh,t);};
    const T=z-a,n=Math.max(1,Math.round(T*fps)),B={w,h,dur:n/fps,pre,crop:!q.alpha};
    if(img&&!c.ek&&!over(c)){dr(m.img,m.w,m.h,cl.dur/2);return{...B,photo:true,ext:'.png',blob:await png(cv2)};}
    return J.solo(cl,async()=>({...B,...await movie(w,h,n,fps,q.alpha,async i=>{if(stop())throw new Error('cancel');P.t=Math.min(i/fps,cl.dur-1e-4);if(img){dr(m.img,m.w,m.h,P.t);return cv2;}sync();await waitSeeks();const r=elMap.get(cl.id);if(r&&r.el.readyState>=2)dr(r.el,r.el.videoWidth,r.el.videoHeight,P.t);return cv2;},prog,stop)}));}
  async function frame(c,q,prog,stop){const w=even(P.w),h=even(P.h),fps=rateF(),n=Math.max(1,Math.round(c.dur*fps)),keep=P.clips,t0=P.t,q2=canvas(w,h),x=q2.getContext('2d',{willReadFrequently:false}),all=c.tmk||c.pin||c.kind==='nest',tint=(c.fx||[]).some(f=>EFX[f.t]&&EFX[f.t].o),qm=tint&&q.alpha?canvas(w,h):null;let moved=c.kind==='nest'||(mediaOf(c)||{}).kind!=='image'||J.graphic(c)||c.kf||c.mv||c.ek||c.fadeIn>0||c.fadeOut>0||(c.kb||'none')!=='none'||(c.fx||[]).length||c.tmk||c.pin;
    realClips=keep;if(!all)P.clips=keep.filter(k=>k===c||k.id===c.nest);const cl={...c,blend:'normal',...(c.key&&c.key.bg&&q.to!=='fc'&&!q.key?{key:undefined}:{})};
    const one=async i=>{if(stop())throw new Error('cancel');P.t=Math.min(c.start+(i+.02)/fps,c.start+c.dur-1e-3);sync();await waitSeeks();const c0=cv,x0=ctx,r0=RK;cv=q2;ctx=x;RK=1;try{x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.filter='none';x.globalCompositeOperation='source-over';if(q.alpha)x.clearRect(0,0,w,h);else{x.fillStyle='#000';x.fillRect(0,0,w,h);}drawVisual(cl);if(q.alpha&&tint){/* 疊在整個畫面的顏色、顆粒：只留在這一段自己的範圍裡 */const m2=qm.getContext('2d');cv=qm;ctx=m2;m2.setTransform(1,0,0,1,0,0);m2.clearRect(0,0,w,h);drawVisual({...cl,fx:cl.fx.filter(f=>!(EFX[f.t]&&EFX[f.t].o))});x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.filter='none';x.globalCompositeOperation='destination-in';x.drawImage(qm,0,0);x.globalCompositeOperation='source-over';}}finally{cv=c0;ctx=x0;RK=r0;}return q2;};
    try{const B={w,h,dur:n/fps,pre:0,frame:true};if(!moved)return{...B,photo:true,ext:'.png',blob:await png(await one(n>>1))};return{...B,...await movie(w,h,n,fps,q.alpha,one,prog,stop)};}finally{P.clips=keep;realClips=null;P.t=t0;}}
  /* 標題字 → 透明圖；一格一格都一樣就只存一張 */
  async function words(c,q,prog,stop){const w=even(P.w),h=even(P.h),fps=rateF(),n=Math.max(1,Math.round(c.dur*fps)),cv2=canvas(w,h),x=cv2.getContext('2d'),still=!(c.fadeIn>0||c.fadeOut>0||c.kf&&c.kf.length||c.anim&&c.anim!=='none'||c.animOut&&c.animOut!=='none'||c.kara||c.ek||c.mv),t0=P.t;
    const one=async i=>{if(stop())throw new Error('cancel');const t=Math.min(c.start+(i+.02)/fps,c.start+c.dur-1e-3);x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.clearRect(0,0,w,h);P.t=t;try{drawText(c,x,t);}finally{P.t=t0;}return cv2;};
    const B={w,h,dur:n/fps,pre:0};if(still)return{...B,photo:true,ext:'.png',blob:await png(await one(n>>1))};return{...B,...await movie(w,h,n,fps,true,one,prog,stop)};}
  const list=to=>P.clips.filter(c=>!c.off&&!(trackOf(c.track)||{}).hide&&need(c,to));
  async function run(to,o,prog,stop){prog=prog||(()=>{});stop=stop||(()=>false);const gfx=new Map(),sfx=new Map(),files=[],notes=new Set(),hide=new Set(),used=new Set(),live=P.clips.filter(c=>!c.off&&!(trackOf(c.track)||{}).hide),V=live.filter(c=>c.kind!=='text'&&trackKind(c.track)==='v'&&!isAdjClip(c));
    const nm=(s,e)=>{s=s.replace(/[\\/:*?"<>|#%&]/g,'_');let q=s,i=2;while(used.has((q+e).toLowerCase()))q=s+'-'+(i++);used.add((q+e).toLowerCase());return'素材/'+q+e;};
    const flat=new Set(o.look===false?[]:V.filter(c=>c.kind==='nest'&&need(c,to)).map(c=>c.id)),jobs=[];
    for(const c of V){const q=o.look===false||c.nest&&flat.has(c.nest)?null:need(c,to);if(q)jobs.push([c,{...q,to},c.kind==='nest'?'巢狀':J.graphic(c)?(c.mg?'動畫':c.gfx?'圖卡':c.shp?'形狀':c.ttl?'標題':'片尾名單'):'調好']);else if(J.graphic(c)&&!(c.nest&&flat.has(c.nest)))jobs.push([c,null,c.mg?'動畫':c.gfx?'圖卡':c.shp?'形狀':c.ttl?'標題':'片尾名單']);}
    /* 字幕軌以外的標題字：Premiere 的 XML 放不進文字，變成透明圖（會動的變成透明影片） */if(to==='pr')for(const c of live)if(c.kind==='text'&&!isCap(c)&&String(c.text||'').trim()&&!(c.nest&&flat.has(c.nest)))jobs.push([c,{text:true,alpha:true},'標題']);
    const W=jobs.map(j=>Math.max(.3,j[0].dur)),A=o.look===false?[]:live.filter(c=>c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).kind!=='image'&&!(mediaOf(c)||{missing:1}).missing&&!c.mute&&!(c.vol===0)&&(J.sound(c)||c.vr&&to==='pr'||c.rev&&to==='fc')),tot=W.reduce((a,b)=>a+b,0)+A.length*.5||1;let done=0;
    /* 只拿來當遮罩的那一段，已經算進下面那段了 */if(o.look!==false)for(const c of V)if(c.tmk&&c.tmk.src==='above'){const up=vTracksUp(),i=up.findIndex(t=>t.id===c.track);const k=V.find(k=>k!==c&&(k.nest||null)===(c.nest||null)&&up.findIndex(t=>t.id===k.track)>i&&k.start>=c.start-.02&&k.start+k.dur<=c.start+c.dur+.02);if(k)hide.add(k.id);}
    if(!jobs.length&&!A.length)return{gfx,sfx,files,hide,notes:[]};
    const psel=P.sel,t0=P.t,ex={cancel:false,fast:true,fps0:P.fps},st=()=>ex.cancel||stop();pause();P.sel=null;origOn();exporting=ex;
    try{let i=0;for(const[c,q,kind]of jobs){i++;if(hide.has(c.id)){done+=W[i-1];continue;}const t='先算好畫面 '+i+'／'+jobs.length,pg=f=>prog((done+W[i-1]*f)/tot,t);pg(0);let b;
        if(!q){b=await J.bakeG(c,c.start,c.start+c.dur,false,pg,st,true);b.ext=b.photo?'.png':'.mov';b.dur=b.dur||c.dur;}else b=await(q.text?words:q.mode==='src'?src:frame)(c,q,pg,st);
        const m=c.kind==='nest'||c.kind==='text'?null:mediaOf(c),f=nm(kind+'-'+String(i).padStart(2,'0')+(q&&m&&!J.graphic(c)?'-'+m.name.replace(/\.[^.]+$/,'').slice(0,40):''),b.ext);files.push({name:f,blob:b.blob});gfx.set(c.id,{id:c.id,name:f,w:b.w,h:b.h,dur:b.dur,pre:b.pre||0,photo:!!b.photo,mode:q?q.text?'frame':q.mode:null,text:!!(q&&q.text),crop:!!b.crop,alpha:q?q.alpha:true});done+=W[i-1];await sleep(0);}
      let j=0;for(const c of A){j++;if(st())throw new Error('cancel');prog(done/tot,'處理聲音 '+j+'／'+A.length);const b=await J.bakeA(c,c.start,c.start+c.dur);if(b){const f=nm('聲音-'+String(j).padStart(2,'0')+'-'+mediaOf(c).name.replace(/\.[^.]+$/,'').slice(0,40),'.wav');files.push({name:f,blob:new Blob([prAudioExport.wav(b,16)],{type:'audio/wav'})});sfx.set(c.id,{id:c.id,name:f,dur:b.duration});}done+=.5;}
    }finally{if(exporting===ex)exporting=null;origOff();P.sel=psel;P.t=t0;draw.ok=false;sync();}
    if(o.look!==false&&jobs.some(([c,q])=>q&&q.alpha&&(c.fx||[]).some(f=>EFX[f.t]&&EFX[f.t].o)))notes.add('疊在別人上面的片段，調色風格的顏色只留在那一段自己身上');const n1=[...gfx.values()].filter(g=>g.mode==='src').length,n2=[...gfx.values()].filter(g=>g.mode==='frame'&&!g.text).length;if(n1+n2)notes.add('有 '+(n1+n2)+' 段的調色、特效、去背已經算進新影片（「素材」資料夾），要改效果請回這裡改');if(n2)notes.add('其中 '+n2+' 段連位置、淡入淡出也算進去了，在那邊不能再分開調');
    const gn=[...gfx.values()].filter(g=>!g.mode||g.text);if(gn.some(g=>!g.photo))notes.add('標題、會動的圖卡是透明背景的圖片或影片，字要回這裡改');else if(gn.length)notes.add('標題、圖卡變成透明圖片，字要回這裡改');if(sfx.size)notes.add(sfx.size+' 段聲音的降噪、等化器已經算成新的聲音檔');
    return{gfx,sfx,files,hide,notes:[...notes]};}
  /* 原始素材 */
  function originals(gfx){const s=new Set();for(const c of P.clips)if(c.kind!=='text'&&c.kind!=='nest'&&!c.off){const m=mediaOf(c);if(m&&!m.missing&&m.file&&!J.graphic(c)&&!isAdjClip(c))s.add(m);}return[...s];}
  return{need,list,run,originals,size:()=>originals().reduce((n,m)=>n+m.file.size,0)};})();

/* v437 同一時間有 4 層以上影片疊在一起時，用到的 1080p 影片也自動做預覽小檔（以前只有 4K、高位元率才做） */
(function(){let tm=0;function crowd(){if(!proxyOn||exporting)return;const V=P.clips.filter(c=>{const m=c.kind!=='text'&&c.kind!=='nest'&&mediaOf(c);return m&&m.kind==='video'&&(TRACKS.find(t=>t.id===c.track)||{}).kind==='v';}),need=new Set();
    for(const c of V){const l=V.filter(k=>k.start<=c.start+1e-3&&k.start+k.dur>c.start+1e-3);if(l.length>=3)l.forEach(k=>need.add(mediaOf(k)));}
    for(const m of need)if(m.w*m.h>1.2e6&&m.file&&!m.proxy&&!m.proxyState)queueProxy(m,true);}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);clearTimeout(tm);tm=setTimeout(crowd,1200);return r;};window.prCrowd=crowd;})();
/* v436 動畫範本庫（RA：AE 太難，要像剪映那樣有一大堆現成又好看的動畫，在時間軸一點就套）：
   畫法在 shared/motion.js（rabyMotion，60 幾款，全部程式畫、自己設計）；這裡是 PR 的接法：
   - 範本片段跟 v240 圖卡同一招：素材是透明小圖「動畫.png」（MG_NAME），片段多 c.mg={id,t:[文字],c:[顏色],sp 速度}（改的時候換新物件）。位置、縮放、旋轉、透明度、關鍵影格、淡入淡出都用「畫面」段落原本的。
   - 「動態」那一組不是新的片段，是讓選到的片段自己動：c.mv={id,amt}，renderClip 外面包一層 canvas 變形，不寫關鍵影格，所以跟關鍵影格可以一起用。
   - 左邊「素材｜動畫」分頁 #binTabs、#mgPane；點＝加在播放頭，拖＝放到軌道上。轉場那組會自動對準離播放頭最近的接點。
   - 「我的」＝改好字和顏色的存起來（localStorage raby-pr-mine），公司固定的樣式可以一直用。
   加新範本：在 shared/motion.js 用 A() 加一筆就會出現在面板，這裡不用改。 */
const MG_NAME='動畫.png';
const isMgClip=c=>!!c&&!!c.mg&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).name===MG_NAME;
(function(){const M=window.rabyMotion;if(!M)return;
  /* 讓片段自己動：f(秒,長度,強度) → s 放大、x y 位移（畫面比例）、r 角度（弧度） */
  const cl=v=>v<0?0:v>1?1:v,ex=v=>v>=1?1:1-Math.pow(2,-10*cl(v)),bk=v=>{v=cl(v);return 1+2.7*Math.pow(v-1,3)+1.7*Math.pow(v-1,2);},sn=Math.sin;
  const MOVES=[['push','慢慢推近',(t,D,a)=>({s:1+.16*a*t/D})],['pull','慢慢拉遠',(t,D,a)=>({s:1+.16*a*(1-t/D)})],['panR','往右慢移',(t,D,a)=>({s:1+.14*a,x:(t/D-.5)*.13*a})],['panL','往左慢移',(t,D,a)=>({s:1+.14*a,x:(.5-t/D)*.13*a})],['rise','往上慢移',(t,D,a)=>({s:1+.14*a,y:(.5-t/D)*.13*a})],
    ['hand','手持感',(t,D,a)=>({s:1+.05*a,x:(sn(t*1.7)+sn(t*2.9+1))*.007*a,y:(sn(t*2.1+2)+sn(t*3.3))*.007*a,r:(sn(t*1.3)+sn(t*2.3+1))*.004*a})],['breathe','呼吸',(t,D,a)=>({s:1+(.03-.03*Math.cos(t*2.6))*a})],['beat','跟拍彈一下',(t,D,a)=>({s:1+.1*a*Math.exp(-(t%.5)*9)})],['shake','震動',(t,D,a)=>{const f=Math.floor(t*24);return{s:1+.05*a,x:sn(f*12.9)*.012*a,y:sn(f*78.2)*.012*a};}],['swing','左右擺',(t,D,a)=>({s:1+.09*a,r:sn(t*2.4)*.035*a})],
    ['zoomIn','衝進來',(t,D,a)=>({s:1+1.1*a*(1-ex(t/.5))})],['pop','彈出來',(t,D,a)=>({s:Math.max(.001,bk(t/.45))})],['flyL','從左甩進來',(t,D,a)=>{const k=1-ex(t/.6);return{x:-1.2*k,r:-.12*a*k};}],['flyU','從下面衝上來',(t,D,a)=>({y:1.1*(1-bk(t/.55))})],['drop','掉下來彈一下',(t,D,a)=>{const v=cl(t/.7),b=v<.36?1-7.56*v*v:v<.73?.25-7.56*(v-.545)*(v-.545):v<.91?.0625-7.56*(v-.82)*(v-.82):0;return{y:-1.1*Math.max(0,b)};}],['spinIn','轉進來',(t,D,a)=>{const k=ex(t/.6);return{s:Math.max(.001,k),r:-2.2*a*(1-k)};}],
    ['outZoom','結尾衝出去',(t,D,a)=>{const k=cl((t-D+.35)/.35);return{s:1+1.6*a*k*k*k};}],['inout','進場彈、出場縮',(t,D,a)=>({s:Math.max(.001,Math.min(bk(t/.4),1-Math.pow(cl((t-D+.3)/.3),3)))})]],MV={};MOVES.forEach(m=>MV[m[0]]=m);
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t){if(!c||!c.mv||!MV[c.mv.id])return _rc.apply(this,arguments);const q=MV[c.mv.id][2](Math.max(0,Math.min(c.dur,t-c.start)),Math.max(.1,c.dur),c.mv.amt==null?1:c.mv.amt),ox=(c.x||0)/100*W,oy=(c.y||0)/100*H;
    x.save();x.translate(W/2+ox+(q.x||0)*W,H/2+oy+(q.y||0)*H);if(q.r)x.rotate(q.r);if(q.s!=null)x.scale(q.s,q.s);x.translate(-W/2-ox,-H/2-oy);try{return _rc.apply(this,arguments);}finally{x.restore();}};
  /* 畫範本片段：照預覽的倍率畫，放大過的多畫一點才不會糊 */
  let buf=null;
  const _dv=drawVisual;drawVisual=function(c,sp){if(!isMgClip(c))return _dv.apply(this,arguments);const lt=P.t-c.start;if(lt<0||lt>c.dur)return;const k=Math.min(2,Math.max(.1,ctx.getTransform().a||1)*Math.max(1,c.scale||1)),w=Math.max(2,Math.round(P.w*k)),h=Math.max(2,Math.round(P.h*k));if(!buf)buf=document.createElement('canvas');if(buf.width!==w||buf.height!==h){buf.width=w;buf.height=h;}const x=buf.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.clearRect(0,0,w,h);
    M.draw(x,w,h,c.mg.id,c.mg,lt,c.dur);const keep=c.fit;c.fit='cover';try{renderClip(ctx,P.w,P.h,c,buf,w,h,P.t,sp);}finally{c.fit=keep;}};
  let mine=[];const loadMine=()=>{try{mine=JSON.parse(localStorage.getItem('raby-pr-mine')||'[]').filter(m=>M.BY[m.id]);}catch(e){mine=[];}};loadMine();const saveMine=()=>{try{localStorage.setItem('raby-pr-mine',JSON.stringify(mine));}catch(e){}};
  const find=v=>{v=String(v||'');return M.BY[v]||M.LIST.find(q=>q.n===v)||M.LIST.find(q=>v&&q.n.includes(v));};
  async function media(){const get=()=>P.media.filter(x=>x.name===MG_NAME&&x.kind==='image'&&!x.missing).pop();let m=get();if(!m){const c=document.createElement('canvas');c.width=16;c.height=9;const b=await new Promise(r=>c.toBlob(r,'image/png'));await importMedia([new File([b],MG_NAME,{type:'image/png'})]);m=get();}if(!m)throw new Error('動畫做不出來');return m;}
  const cols=(q,a)=>q.c.map((v,i)=>{const n=a&&a[i];if(n==null||n==='')return v;if(!/^#[0-9a-f]{6}$/i.test(n))throw new Error('顏色要用 #色碼，例如 #ff6a3d');return n;});
  async function add(a){a=a||{};const q=find(a.id||a.name||a.template);if(!q)throw new Error('找不到這款動畫，用 motion.list 看有哪些');const d=a.dur!=null?numv(a.dur,.3,7200,q.d):q.d,ts=a.texts||(a.text!=null?[a.text]:null),mg={id:q.id,t:q.t.map((v,i)=>ts&&ts[i]!=null?String(ts[i]):v),c:cols(q,a.colors),sp:a.speed!=null?numv(a.speed,.25,4,1):1};
    let at=a.at!=null?numv(a.at,0,7200,P.t):P.t,cut=null;
    if(a.at==null){if(q.cut){const V=P.clips.filter(c=>!c.nest&&c.kind!=='text'&&(TRACKS.find(t=>t.id===c.track)||{}).kind==='v'&&!isMgClip(c)),cs=V.filter(c=>c.start>.05&&V.some(k=>k!==c&&k.track===c.track&&Math.abs(k.start+k.dur-c.start)<.05)).map(c=>c.start);if(cs.length)cut=cs.reduce((b,v)=>Math.abs(v-P.t)<Math.abs(b-P.t)?v:b);at=Math.max(0,(cut==null?P.t:cut)-d/2);}else if(q.id==='end'&&total()>0)at=total();}
    const m=await media(),busy=id=>P.clips.some(c=>c.track===id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3),up=vTracksUp().map(t=>t.id);let top=0;up.forEach((id,i)=>{if(busy(id))top=Math.max(top,i);});
    let tr=null;if(a.track!=null){tr=TRACKS.find(t=>t.id===a.track||t.name===a.track);if(!tr||tr.kind!=='v'||tr.lock||busy(tr.id))throw new Error('那條軌道這段時間有東西或鎖住了');}
    else tr=up.slice(top+1).map(id=>TRACKS.find(t=>t.id===id)).find(t=>t&&!t.lock&&!t.hide&&!busy(t.id))||addTrack('v');
    const c=mkClip(m,tr.id,at);c.dur=d;c.fit='cover';c.inT=c.outT='none';c.mg=mg;if(q.blend)c.blend=q.blend;if(a.size!=null)c.scale=numv(a.size,.1,5,1);
    P.clips.push(c);P.sel=c.id;P.noWelcome=true;P._lbl='加動畫：'+q.n;commit();if(a.show!==false&&!P.playing&&(P.t<at+.05||P.t>at+d-.05||a.at==null))seek(at+Math.min(d*.6,q.hold));buildTL();buildProps();return{clip:c.id,at:+at.toFixed(3),track:tr.id,cut};}
  function set(c,a){if(!isMgClip(c))throw new Error('要先選一段動畫範本');const g={...c.mg,t:[...c.mg.t],c:[...c.mg.c]};if(a.id){const q=find(a.id);if(!q)throw new Error('找不到這款動畫');const old=M.BY[g.id];g.t=q.t.map((v,i)=>g.t[i]!=null&&g.t[i]!==(old.t[i])?g.t[i]:v);g.c=[...q.c];g.id=q.id;c.blend=q.blend||(old.blend?'normal':c.blend);}
    const q=M.BY[g.id];if(a.texts)a.texts.forEach((v,i)=>{if(v!=null&&i<q.t.length)g.t[i]=String(v);});if(a.text!=null&&q.t.length)g.t[0]=String(a.text);if(a.colors)g.c=cols(q,a.colors.map((v,i)=>v||g.c[i]));if(a.speed!=null)g.sp=numv(a.speed,.25,4,1);c.mg=g;return g;}
  const targets=()=>window.prMulti?prMulti.all():[sel()].filter(Boolean);
  function move(a){a=a||{};const id=a.id==null?'':String(a.id),m=id&&id!=='none'?(MV[id]||MOVES.find(q=>q[1]===id)):null;if(id&&id!=='none'&&!m)throw new Error('id 要是 '+MOVES.map(q=>q[0]).join('、')+'、none');const l=(a.clips?P.clips.filter(c=>a.clips.map(Number).includes(c.id)):targets()).filter(c=>c.kind!=='text'&&c.kind!=='nest'&&kindOf(c)!=='a'&&!trackLocked(c));if(!l.length)throw new Error('先點時間軸上的影片、圖片或動畫，再選動態');
    l.forEach(c=>{if(m)c.mv={id:m[0],amt:a.amount!=null?numv(a.amount,0,3,1):c.mv&&c.mv.amt!=null?c.mv.amt:1};else delete c.mv;});P._lbl=m?'動態：'+m[1]:'拿掉動態';return{clips:l.map(c=>c.id),move:m?m[0]:null};}
  window.prMotion={add,set,move,MOVES,find,mine:()=>mine,isMg:isMgClip};
  reg('motion.list','列出全部動畫範本和動態','group（只看一組）',a=>({nocommit:true,result:{templates:M.LIST.filter(q=>!a||!a.group||q.g===a.group).map(q=>({id:q.id,name:q.n,group:q.g,dur:q.d,texts:q.tn,colors:q.cn})),moves:MOVES.map(m=>({id:m[0],name:m[1]}))}}));
  reg('motion.add','加一段現成動畫（標題、字卡、促銷、標註、社群、氣氛、轉場、片頭片尾）到時間軸','id（motion.list 的 id 或中文名）, texts（照順序的文字，\\n 換行）, colors（照順序的 #色碼）, at, dur, speed, size（1＝原本）, track',async a=>({nocommit:true,result:await add(a)}));
  reg('motion.set','改動畫範本的字、顏色、速度，或換成另一款','clip（不給＝選取的）, texts, colors, speed, id（換一款）',a=>{a=a||{};const c=a.clip?P.clips.find(x=>x.id===+a.clip):sel(),r=set(c,a);P._lbl='改動畫';return r;});
  reg('clip.move','讓選到的影片或圖片自己動（推近、手持感、跟拍彈、甩進來…）','id（motion.list 的 moves；none＝拿掉）, amount（強度，預設 1）, clips',a=>move(a));
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel(),B=$('#props');if(!c)return;const h=B.querySelector('h4');
    const row=(lab,...e)=>{const r=el('div','row mgRow');r.append(el('label','',lab),...e);return r;};
    if(c.mv&&MV[c.mv.id]&&!isMgClip(c)||c.mv&&isMgClip(c)){const b=el('div','mvBox'),i=el('input');i.type='range';i.min=0;i.max=200;i.value=Math.round((c.mv.amt==null?1:c.mv.amt)*100);const v=el('span','val',i.value+'%');i.oninput=()=>{c.mv={...c.mv,amt:+i.value/100};v.textContent=i.value+'%';};i.onchange=()=>{P._lbl='動態強度';commit();};const x=el('button','','拿掉');x.onclick=()=>{move({id:'none'});commit();buildProps();};b.append(row('動態',el('span','mvN',MV[c.mv.id][1]),i,v,x));if(h)h.after(b);else B.prepend(b);}
    if(!isMgClip(c))return;const q=M.BY[c.mg.id];if(h)h.textContent='動畫：'+(q?q.n:'');const bn=$('#bNest');if(bn)bn.remove();if(!q)return;const box=el('div','mgBox');
    q.tn.forEach((n,i)=>{const v=c.mg.t[i]||'',ta=el(/\n/.test(q.t[i])||/\n/.test(v)?'textarea':'input');ta.value=v;ta.dataset.mgt=i;if(ta.tagName==='TEXTAREA')ta.rows=Math.max(2,v.split('\n').length);let t0=0;const go=()=>{const t=[...c.mg.t];t[i]=ta.value;if(t[i]===c.mg.t[i])return false;c.mg={...c.mg,t};return true;};ta.oninput=()=>{go();clearTimeout(t0);t0=setTimeout(()=>{P._lbl='改動畫的字';commit();},700);};ta.onchange=()=>{clearTimeout(t0);go();P._lbl='改動畫的字';commit();};const r=row(n,ta);r.classList.add('tall');box.append(r);});
    if(q.c.length){const w=el('span','mgCols');q.cn.forEach((n,i)=>{const e=el('input');e.type='color';e.value=c.mg.c[i]||q.c[i];e.title=n;e.dataset.mgc=i;e.oninput=()=>{const k=[...c.mg.c];k[i]=e.value;c.mg={...c.mg,c:k};};e.onchange=()=>{e.oninput();P._lbl='改動畫的顏色';commit();};w.append(e);});box.append(row('顏色',w));}
    const s=el('select');[[.5,'慢一點（0.5）'],[.75,'稍慢（0.75）'],[1,'原本速度'],[1.5,'快一點（1.5）'],[2,'很快（2）']].forEach(([v,n])=>s.append(new Option(n,v)));s.value=String(c.mg.sp||1);s.dataset.mgsp=1;s.onchange=()=>{set(c,{speed:+s.value});P._lbl='動畫速度';commit();s.blur();};
    const o=el('select');M.LIST.filter(k=>k.g===q.g).forEach(k=>o.append(new Option(k.n,k.id)));o.value=q.id;o.dataset.mgid=1;o.onchange=()=>{set(c,{id:o.value});P._lbl='換動畫';commit();buildTL();buildProps();};box.append(row('速度',s),row('換一款',o));
    const sv=el('button','','存成我的');sv.title='把現在的字和顏色存進動畫面板的「我的」，下次直接用';sv.onclick=async()=>{const n=await rabyAsk('存成我的動畫，取個名字',q.n);if(!n)return;mine=mine.filter(m=>m.n!==n);mine.unshift({n,id:q.id,t:[...c.mg.t],c:[...c.mg.c],sp:c.mg.sp||1});saveMine();if(pane.isConnected){grp='我的';fill();}toast('存好了，在「動畫 → 我的」');};box.append(row('',sv));
    if(h)h.after(box);else B.prepend(box);};
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);if(!isMgClip(c)||!M.BY[c.mg.id])return;const q=M.BY[c.mg.id],t=(c.mg.t[0]||'').replace(/\n/g,' ');if(d.firstChild&&d.firstChild.nodeType===3)d.firstChild.nodeValue='✦ '+q.n+(t?'：'+t:'');d.classList.add('mg');});return r;};
  /* 左邊面板：分類＋會動的縮圖 */
  const bin=$('#bin'),tabs=el('div','','');tabs.id='binTabs';const pane=el('div','','');pane.id='mgPane';let grp='標題',raf=0,cards=[];
  const show=v=>{bin.dataset.tab=v?'mg':'';tabs.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('on',!!v===!!i));if(v)fill();else stop();};
  ['素材','動畫'].forEach((n,i)=>{const b=el('button','',n);b.title=i?'現成的動畫：點一下加到時間軸':'匯入的影片、圖片、音樂';b.onclick=()=>show(i);tabs.append(b);});bin.prepend(tabs);bin.append(pane);
  const G=['標題','字卡','促銷','標註','社群','氣氛','轉場','片頭片尾','動態','我的'];
  const bg=(x,W,H,dark)=>{const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,dark||'#54627a');g.addColorStop(1,dark||'#8d7a6e');x.fillStyle=g;x.fillRect(0,0,W,H);};
  const scene=(()=>{let c=null;return()=>{if(c)return c;c=document.createElement('canvas');c.width=300;c.height=200;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,200);g.addColorStop(0,'#ffb27a');g.addColorStop(.6,'#ff7d8b');g.addColorStop(1,'#6a5acd');x.fillStyle=g;x.fillRect(0,0,300,200);x.fillStyle='#fff3d6';x.beginPath();x.arc(205,78,26,0,7);x.fill();[['#7a5bb0',120,[0,130,60,78,120,132,190,92,300,140]],['#3b2f6b',150,[0,165,80,120,150,168,220,130,300,172]]].forEach(([k,,p])=>{x.fillStyle=k;x.beginPath();x.moveTo(0,200);for(let i=0;i<p.length;i+=2)x.lineTo(p[i],p[i+1]);x.lineTo(300,200);x.fill();});return c;};})();
  let ov=null;
  function paint(k,t){const c=k.cv,x=c.getContext('2d'),W=c.width,H=c.height;x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';
    if(k.mv){x.fillStyle='#15161a';x.fillRect(0,0,W,H);const q=k.mv[2](t%2.4,2.4,1);x.save();x.translate(W/2+(q.x||0)*W,H/2+(q.y||0)*H);if(q.r)x.rotate(q.r);if(q.s!=null)x.scale(q.s,q.s);x.drawImage(scene(),-W/2,-H/2,W,H);x.restore();return;}
    const q=k.q;bg(x,W,H,q.dark);if(!ov)ov=document.createElement('canvas');ov.width=W;ov.height=H;M.draw(ov.getContext('2d'),W,H,q.id,{t:k.t||q.t,c:k.c||q.c,u:q.full?1:1.45},t,q.d);x.globalCompositeOperation=q.blend||'source-over';x.drawImage(ov,0,0);x.globalCompositeOperation='source-over';}
  const stop=()=>{cancelAnimationFrame(raf);raf=0;};
  function play(k){stop();const t0=performance.now(),D=k.mv?2.4:k.q.d;const f=()=>{if(!k.cv.isConnected)return stop();paint(k,(performance.now()-t0)/1000%(D+.25));raf=requestAnimationFrame(f);};f();}
  const rest=k=>{stop();paint(k,k.mv?1:k.q.hold);};
  function fill(){pane.textContent='';const gs=el('div','mgG');G.forEach(n=>{const b=el('button',n===grp?'on':'',n);b.onclick=()=>{grp=n;fill();};gs.append(b);});const li=el('div','mgL');pane.append(gs,li);
    const L=grp==='動態'?MOVES.map(m=>({mv:m,n:m[1]})):grp==='我的'?mine.map(m=>({q:M.BY[m.id],n:m.n,t:m.t,c:m.c,my:m})):M.LIST.filter(q=>q.g===grp).map(q=>({q,n:q.n}));
    if(grp==='動態'){const p=el('div','mgTip','先點時間軸上的影片或圖片');li.append(p);}if(grp==='我的'&&!L.length)li.append(el('div','mgTip','把動畫的字和顏色改好後，按右邊的「存成我的」，就會出現在這裡'));
    L.forEach(k=>{const b=el('button','mgC');k.cv=document.createElement('canvas');k.cv.width=240;k.cv.height=160;b.append(k.cv,el('span','',k.n));b.dataset.mg=k.mv?k.mv[0]:k.q.id;if(k.my)b.title='右鍵刪掉';
      b.onmouseenter=b.onfocus=()=>play(k);b.onmouseleave=b.onblur=()=>rest(k);
      b.onclick=()=>{b.blur();add({id:k.q.id,texts:k.t,colors:k.c,speed:k.my?k.my.sp:1}).then(r=>toast(r.cut!=null?'放在兩段影片的接點上了':'加好了，右邊可以改字和顏色')).catch(e=>toast(e.message));};
      if(k.mv)b.onclick=()=>{b.blur();try{const on=targets().some(c=>c.mv&&c.mv.id===k.mv[0]);move({id:on?'none':k.mv[0]});commit();buildProps();toast(on?'拿掉「'+k.n+'」':'套好了，按空白鍵看；再點一次就拿掉');}catch(e){toast(e.message);}};
      else{b.draggable=true;b.ondragstart=e=>{drag=k;e.dataTransfer.setData('text/raby-mg',k.q.id);e.dataTransfer.effectAllowed='copy';};b.ondragend=()=>{drag=null;};}
      if(k.my)b.oncontextmenu=async e=>{e.preventDefault();if(await rabyConfirm('刪掉「'+k.n+'」？')){mine=mine.filter(m=>m!==k.my);saveMine();fill();}};
      li.append(b);paint(k,k.mv?1:k.q.hold);});}
  /* 拖到軌道上：放在影片軌＝那條（有東西就往上找），放在時間那一點 */
  let drag=null;const R=$('#rows'),has=e=>[...e.dataTransfer.types].includes('text/raby-mg');
  R.addEventListener('dragover',e=>{if(!has(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';},true);
  R.addEventListener('drop',e=>{if(!has(e)||!drag)return;e.preventDefault();e.stopPropagation();const k=drag,q=k.q,r=R.getBoundingClientRect(),rw=e.target.closest('.trow'),tr=rw&&TRACKS.find(t=>t.id===rw.dataset.track);let at=Math.max(0,(e.clientX-r.left)/P.pps),bd=8/P.pps;const d=q.d,off=q.cut?d/2:0;let best=at;for(const v of[0,P.t,...P.clips.flatMap(c=>[c.start,c.start+c.dur])])if(Math.abs(v-at)<bd){bd=Math.abs(v-at);best=v;}at=Math.max(0,best-off);
    const ok=tr&&tr.kind==='v'&&tr.id!=='V1'&&!tr.lock&&!P.clips.some(c=>c.track===tr.id&&!c.nest&&c.start<at+d-1e-3&&c.start+c.dur>at+1e-3);add({id:q.id,texts:k.t,colors:k.c,speed:k.my?k.my.sp:1,at,track:ok?tr.id:undefined}).catch(er=>toast(er.message));},true);
  /* 圖卡、動畫這些小圖不是使用者的素材，素材庫不列出來 */
  const _bb=buildBin;buildBin=function(){const r=_bb.apply(this,arguments);const H=/^(調整圖層|圖卡|片尾名單|形狀|動畫|標題)\.png$/;document.querySelectorAll('#binList .media[data-mid]').forEach(d=>{const m=P.media.find(x=>x.id===+d.dataset.mid);if(m&&!m.missing&&H.test(m.name))d.style.display='none';});return r;};
  /* 打開專案檔時，這些小圖不用使用者重新選檔，自己補回來 */
  const _ds=deserialize;deserialize=function(){const r=_ds.apply(this,arguments);const l=P.media.filter(m=>m.missing&&/^(調整圖層|圖卡|片尾名單|形狀|動畫|標題)\.png$/.test(m.name));if(l.length){const c=document.createElement('canvas');c.width=16;c.height=9;c.toBlob(b=>importMedia([...new Set(l.map(m=>m.name))].map(n=>new File([b],n,{type:'image/png'}))).then(()=>{window.__tlForce=true;buildTL();}),'image/png');}return r;};
  window.prMotion.open=g=>{if(document.body.classList.contains('noPanels')&&window.prCompact)prCompact.panels(false);if(g)grp=g;show(true);bin.scrollIntoView&&innerWidth<821&&bin.scrollIntoView();};
  {const ref=$('#bShape')||$('#bGfx');if(ref){const b=el('button',ref.className,'動畫');b.id='bMotion';b.title='現成動畫：標題、字卡、促銷、標註、氣氛、轉場，點一下就加';b.onclick=()=>window.prMotion.open();ref.before(b);}}
  show(false);
})();
/* v488 慢動作補格（shared/flow.js）：片段 `c.slow='flow'`，放慢後原本的格數不夠時，在背景把用到的那一段補成每一格都有畫面的影片（時間跟原檔一樣，只是格數變多），
   預覽、匯出都改讀這份（srcOf），聲音照舊用原檔。做好的放在 FL（素材 id、範圍 a～b、每格間隔 step），剪短、移動不用重做；範圍變長或速度變了才重做。不存檔，重開專案會自己再做一次。
   匯出前會先等全部做完（包 rabyFast.encode），所以輸出一定是順的。 */
window.prFlow=(function(){
  const FL=[],URLSET=new Set(),BAD=new Map(),FPS=new Map();let job=null,tm=0;
  const vid=c=>{const m=c&&c.kind!=='text'&&c.kind!=='nest'&&mediaOf(c);return m&&m.kind==='video'&&!m.missing&&trackKind(c.track)==='v'?m:null;};
  const sp=c=>c.speed||1,rng=(c,m)=>[Math.max(0,c.in),Math.min(m.dur,c.in+c.dur*sp(c))],step=(c,fps)=>(c.vr?prVr.min(c):sp(c))/(fps||P.fps||30);
  /* 原檔一秒幾格（讀過一次就記住） */
  async function srcFps(m){if(!FPS.has(m.id)){const I=await rabyVid.info(m.url);FPS.set(m.id,{I,f:I.N>1?(I.N-1)/(I.T[I.N-1]-I.T[0]):1});}return FPS.get(m.id);}
  const needs=(c,fps)=>{const m=vid(c);if(!m||c.slow!=='flow'||c.off)return false;const q=FPS.get(m.id);return!q||q.f*step(c,fps)<.97;};
  function find(c,fps){const m=vid(c);if(!m)return null;const[a,b]=rng(c,m),s=step(c,fps);let best=null;for(const f of FL)if(f.mid===m.id&&f.a<=a+1e-3&&f.b>=b-1e-3&&f.step<=s*1.02&&(!best||f.step>best.step))best=f;return best;}
  const _so=srcOf;srcOf=function(m,c){if(c&&c.slow==='flow'&&m.kind==='video'){const f=find(c);if(f)return f.url;}return _so.apply(this,arguments);};
  const idle=async()=>{while(P.playing||exporting)await sleep(150);};
  async function bake(c,fps,o){const m=vid(c),[a,b]=rng(c,m),st=step(c,fps),{I}=await srcFps(m),{url}=await rabyFlow.bake({url:m.url,info:I,dur:m.dur,a,b,step:st,idle:o.force?null:idle,cancelled:o.cancelled,onP:o.onP}),f={mid:m.id,a,b,step:st,url};FL.push(f);URLSET.add(url);
      /* 沒有片段在用的舊份，最多留 6 份（復原時不用重做） */const old=FL.filter(q=>q!==f&&!P.clips.some(k=>k.slow==='flow'&&find(k)===q));while(old.length>6){const q=old.shift();FL.splice(FL.indexOf(q),1);URLSET.delete(q.url);URL.revokeObjectURL(q.url);}return f;}
  const bk=(c,m)=>[m.id,rng(c,m).map(v=>v.toFixed(3)),step(c).toFixed(6)].join();
  async function todo(fps){const L=[];for(const c of P.clips){const m=vid(c);if(!m||c.slow!=='flow'||c.off)continue;try{await srcFps(m);}catch(e){BAD.set(bk(c,m),'這支影片的格式不能補格，請先轉成 MP4');continue;}if(needs(c,fps)&&!find(c,fps)&&!BAD.has(bk(c,m)))L.push(c);}return L.sort((x,y)=>Math.abs(x.start-P.t)-Math.abs(y.start-P.t));}
  const pct=c=>job&&job.id===c.id?job.p:null;
  function show(){const c=P.clips.find(k=>k.id===P.sel),e=document.querySelector('#props .flSt');if(c&&e)e.textContent=state(c);if(job){const q=document.querySelector('#tlScroll .clip[data-id="'+job.id+'"]');if(q){let b=q.querySelector('.flBar');if(!b){b=document.createElement('i');b.className='flBar';b.style.cssText='position:absolute;left:0;bottom:0;height:3px;background:#ffd34d;pointer-events:none';q.append(b);}b.style.width=Math.round(job.p*100)+'%';}}}
  const clean=()=>document.querySelectorAll('#tlScroll .flBar').forEach(e=>e.remove());
  function state(c){const m=vid(c);if(!m||c.slow!=='flow')return'';const b=BAD.get(bk(c,m));if(b)return b;if(find(c))return'已補好';if(pct(c)!=null)return'補格中 '+Math.round(pct(c)*100)+'%，可以先繼續剪';return needs(c)?'等一下就會開始補格':'速度沒有放慢到需要補格';}
  async function run(){if(job)return;try{for(;;){const L=await todo();if(!L.length)break;const c=L[0],m=vid(c),key0=bk(c,m);if(job)return;job={id:c.id,p:0};show();try{await idle();await bake(c,0,{onP:p=>{if(job)job.p=p;show();},cancelled:()=>{const k=P.clips.find(q=>q.id===c.id);return!k||k.slow!=='flow'||!vid(k)||bk(k,vid(k))!==key0;}});draw.ok=false;sync();}catch(e){if(e.message!=='cancel'){BAD.set(key0,'補格沒有成功：'+e.message);console.warn('補格',e);}}finally{job=null;clean();show();}}}finally{}}
  const kick=()=>{clearTimeout(tm);tm=setTimeout(()=>{if(P.clips.some(c=>c.slow==='flow'))run();},700);};
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);kick();return r;};const _ds=deserialize;deserialize=function(){const r=_ds.apply(this,arguments);FPS.clear();BAD.clear();kick();return r;};const _im=importMedia;importMedia=async function(){const r=await _im.apply(this,arguments);BAD.clear();kick();return r;};
  /* 匯出前先補完 */
  if(window.rabyFast){const _e=rabyFast.encode;rabyFast.encode=async function(o){if(!exporting||exporting.bg||!P.clips.some(c=>c.slow==='flow'))return _e.apply(this,arguments);const L=await todo(o.fps);if(!L.length)return _e.apply(this,arguments);
      while(job)await sleep(60);const L2=await todo(o.fps);let k=0;for(const c of L2){try{await bake(c,o.fps,{force:true,cancelled:o.cancelled,onP:p=>o.onProgress&&o.onProgress((k+p)/L2.length*.5)});}catch(e){if(e.message==='cancel')throw e;BAD.set(bk(c,vid(c)),'補格沒有成功：'+e.message);console.warn('補格',e);}k++;}dropAllEls();return _e.call(this,{...o,onProgress:o.onProgress&&(p=>o.onProgress(.5+p*.5))});};}
  const fam=c=>c.ramp?P.clips.filter(k=>k.ramp&&k.ramp.g===c.ramp.g):[c];
  function set(list,on){let n=0,slow=0;for(const c0 of list)for(const c of fam(c0)){if(!vid(c))continue;if(on)c.slow='flow';else delete c.slow;n++;if((c.vr?prVr.min(c):sp(c))<1)slow++;}if(!n)throw new Error('先點選一段影片');P._lbl=on?'慢動作補格':'不補格';commit();buildProps();return{clips:n,slow};}
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);const c=P.clips.find(k=>k.id===P.sel);if(!c||!vid(c))return r;const host=[...document.querySelectorAll('#props .psec')].find(s=>s.dataset.sec==='時間');if(!host||host.querySelector('#cSlow'))return r;
    const w=uiCheck(()=>c.slow==='flow',v=>{const q=set([c],v);if(v&&!q.slow)toast('把速度調慢（低於 1 倍）就會自動補格');},'慢動作補格（放慢也順）');w.id='cSlow';w.title='放慢時自動算出中間的畫面，不會一格一格停。在背景做，做好前可以先剪；匯出一定會先做完。動作太快、互相遮住的地方邊緣可能有一點糊';const st=document.createElement('div');st.className='flSt';st.style.cssText='font-size:11px;color:var(--mut);margin:2px 0 4px';st.textContent=state(c);const bx=document.createElement('div');bx.className='slowBox';bx.append(w,st);const v0=[...host.querySelectorAll('.row')].find(r=>(r.querySelector('label')||{}).textContent==='速度');v0?v0.after(bx):host.append(bx);w.querySelector('input').checked=c.slow==='flow';return r;};
  reg('clip.smoothSlow','慢動作補格：放慢時算出中間的畫面，不會一頓一頓','clips（不給＝選取的）, on（false＝不要）',a=>{a=a||{};const l=a.clips?(a.clips==='all'?P.clips.slice():P.clips.filter(c=>[].concat(a.clips).includes(c.id))):[cmdClip(a)];const r=set(l,a.on!==false);return{nocommit:true,result:r};});
  return{own:u=>URLSET.has(u),key:c=>c.slow==='flow'&&find(c)?'f':'',state,find,todo,run,busy:()=>job,list:FL};
})();

/* ===== v513 倒轉片段預覽順、有聲音 =====
   背景把用到的那一段做成「倒過來的影片」（長邊 1280、每秒 30 張，只給預覽用）和「倒過來的聲音」（WAV），放在 RV（素材、降噪、範圍 a～b）。
   倒過來的檔的第 0 秒＝素材的 b 秒，所以素材 s 秒＝檔裡 b−s 秒；播放時把片段當成正著播的片段（in＝b−結尾），原本的追時間、音量、等化器都照用。
   沒做好之前照舊一格一格跳、沒聲音。匯出：畫面照舊用原檔一格一格取；聲音整段換成倒好的再走原本的混音，所以降噪、等化器、左右聲道、音量點、交叉淡化、保持音調都有作用（以前倒轉片段這些都沒作用）。 */
window.prRv=(function(){
  const RV=[],BAD=new Set(),EL=new WeakMap();let job=null,tm=0;
  const med=c=>{if(!c||!c.rev||c.off||c.kind==='text'||c.kind==='nest')return null;const m=mediaOf(c);return m&&!m.missing&&m.kind!=='image'?m:null;};
  const rng=(c,m)=>[Math.max(0,c.in),Math.min(m.dur||1e9,c.in+c.dur*(c.speed||1))];
  const find=(c,k)=>{const m=med(c);if(!m)return null;const[a,b]=rng(c,m);return RV.find(f=>f.k===k&&f.mid===m.id&&(k==='v'||f.dn===prCl(c))&&f.a<=a+.002&&f.b>=b-.002)||null;};
  const key=(c,k)=>{const m=med(c),[a,b]=rng(c,m);return[k,m.id,prCl(c),a.toFixed(2),b.toFixed(2)].join();};
  /* 倒過來的聲音：範圍前後多留 1.5 秒（交叉淡化、拉長聲音要用） */
  async function revAudio(c){const m=med(c),[a0,b0]=rng(c,m),a=Math.max(0,a0-1.5),b=Math.min(m.dur||b0+1.5,b0+1.5);let src=null,off=0;
    if(!prCl(c)&&m.file&&m.dur>240)try{const R=await rabyAud.open(m.file);if(R){src=await R.range(a,b);off=a;}}catch(e){}
    if(!src){if(prCl(c)&&window.dnBuf)try{src=await dnBuf(m,prCl(c));}catch(e){}if(!src)src=await decodeAudioOf(m);}if(!src)return null;
    const sr=src.sampleRate,i1=Math.min(src.length,Math.round((b-off)*sr)),i0=Math.max(0,Math.round((a-off)*sr)),n=i1-i0;if(n<2)return null;const o=new AudioBuffer({numberOfChannels:src.numberOfChannels,length:n,sampleRate:sr});
    for(let ch=0;ch<src.numberOfChannels;ch++)o.copyToChannel(src.getChannelData(ch).slice(i0,i1).reverse(),ch);return{buf:o,a:off+i0/sr,b:off+i1/sr};}
  const idle=async()=>{while(P.playing||exporting)await sleep(150);};
  async function bakeA(c){const m=med(c),r=await revAudio(c);if(!r)throw new Error('沒有聲音');const f={k:'a',mid:m.id,dn:prCl(c),a:r.a,b:r.b,buf:r.buf,url:URL.createObjectURL(prAudioExport.wav(r.buf,16))};RV.push(f);return f;}
  /* 倒過來的影片：從尾巴開始，一次往前讀一小段（正著讀比較快），再倒著編進去 */
  async function bakeV(c,stop){const m=med(c),[a,b]=rng(c,m),k=Math.min(1,1280/Math.max(m.w,m.h)),W=Math.max(2,Math.round(m.w*k/2)*2),H=Math.max(2,Math.round(m.h*k/2)*2),FPS=30,N=Math.max(1,Math.ceil((b-a)*FPS)),K=24;
    const cfg=await pxCfg(W,H);if(!cfg)throw new Error('這個瀏覽器不能編 H.264');const e=rabyVid.el({w:W}),V={kind:'v',ts:90000,w:W,h:H,fpsInt:FPS,samples:[],dts:[],cts:[],key:[],desc:null};let er=null,enc=null;const pool=Array.from({length:K},()=>{const q=document.createElement('canvas');q.width=W;q.height=H;return q;});
    try{await new Promise((r,j)=>{e.onloadeddata=r;e.onerror=()=>j(new Error('讀不到影片'));e.src=m.url;});
      enc=new VideoEncoder({output:(q,md)=>{const d=new Uint8Array(q.byteLength);q.copyTo(d);V.samples.push(d);V.key.push(q.type==='key');const z=md&&md.decoderConfig&&md.decoderConfig.description;if(z&&!V.desc)V.desc=new Uint8Array(z instanceof ArrayBuffer?z.slice(0):z.buffer.slice(z.byteOffset,z.byteOffset+z.byteLength));},error:q=>er=q});enc.configure(cfg);
      for(let i=0;i<N;i+=K){const n=Math.min(K,N-i);for(let j=n-1;j>=0;j--){await idle();if(stop())throw new Error('cancel');const t=Math.max(0,Math.min((m.dur||1e9)-.001,b-(i+j+.5)/FPS));if(Math.abs(e.currentTime-t)>1e-6||e.seeking)await new Promise((r,x)=>{e.onseeked=r;e.onerror=()=>x(new Error('讀不到影片'));e.currentTime=t;});pool[j].getContext('2d').drawImage(e,0,0,W,H);}
        for(let j=0;j<n;j++){if(er)throw er;const g=i+j,vf=new VideoFrame(pool[j],{timestamp:Math.round(g*1e6/FPS),alpha:'discard'});enc.encode(vf,{keyFrame:g%15===0});vf.close();V.dts.push(g*3000);V.cts.push(0);while(enc.encodeQueueSize>10)await sleep(4);}
        if(job){job.p=(i+n)/N;bar();}}
      await enc.flush();if(er)throw er;if(!V.desc||V.samples.length!==V.dts.length)throw new Error('編碼沒有完成');V.lastDelta=3000;const f={k:'v',mid:m.id,a:b-N/FPS,b,url:URL.createObjectURL(rabyFast._build(V,null))};RV.push(f);return f;
    }finally{if(enc&&enc.state!=='closed')enc.close();e.removeAttribute('src');}}
  function bar(){if(!job)return;const q=document.querySelector('#tlScroll .clip[data-id="'+job.id+'"]');if(!q)return;let b=q.querySelector('.rvBar');if(!b){b=document.createElement('i');b.className='rvBar';b.style.cssText='position:absolute;left:0;bottom:0;height:3px;background:#ffd166;pointer-events:none';q.append(b);}b.style.width=Math.round((job.p||0)*100)+'%';}
  const todo=()=>{const L=[];for(const c of P.clips){const m=med(c);if(!m)continue;const V=m.kind==='video'&&trackKind(c.track)==='v';if(!find(c,'a')&&!BAD.has(key(c,'a')))L.push([c,'a']);if(V&&!m.alpha&&!find(c,'v')&&!BAD.has(key(c,'v')))L.push([c,'v']);}return L.sort((x,y)=>(x[1]>y[1])-(x[1]<y[1])||Math.abs(x[0].start-P.t)-Math.abs(y[0].start-P.t));};
  async function run(){if(job)return;for(;;){const q=todo()[0];if(!q||job)break;const[c,k]=q,k0=key(c,k),gone=()=>{const n=P.clips.find(x=>x.id===c.id);return!n||!med(n)||key(n,k)!==k0;};job={id:c.id,k,p:0};try{await idle();if(k==='a')await bakeA(c);else await bakeV(c,gone);dropEl(c.id);draw.ok=false;sync();}catch(e){if(e.message!=='cancel'){BAD.add(k0);if(e.message!=='沒有聲音')console.warn('倒轉預覽',e);}}finally{job=null;document.querySelectorAll('#tlScroll .rvBar').forEach(x=>x.remove());}}
    /* 沒在用的最多留 6 份 */const old=RV.filter(f=>!P.clips.some(c=>find(c,f.k)===f));while(old.length>6){const f=old.shift();RV.splice(RV.indexOf(f),1);URL.revokeObjectURL(f.url);}}
  const kick=()=>{clearTimeout(tm);tm=setTimeout(()=>{if(P.clips.some(c=>c.rev))run();},500);};
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);kick();return r;};const _ds=deserialize;deserialize=function(){const r=_ds.apply(this,arguments);BAD.clear();kick();return r;};const _im=importMedia;importMedia=async function(){const r=await _im.apply(this,arguments);BAD.clear();kick();return r;};
  /* 播放元件換成倒好的檔 */
  const _so=srcOf;srcOf=function(m,c){if(c&&c.rev&&!exporting&&m.kind==='video'){const f=find(c,'v');if(f)return f.url;}return _so.apply(this,arguments);};
  const _ee=ensureEl;ensureEl=function(c){const r=_ee.apply(this,arguments);if(!r||!c.rev||exporting)return r;const m=mediaOf(c),fv=m.kind==='video'?find(c,'v'):null,fa=find(c,'a');if(fv&&r.url===fv.url)EL.set(r.el,fv.b);
    if(fa&&r.rvu!==fa.url){r.rvu=fa.url;const t=Math.max(0,fa.b-c.in-c.dur*c.speed);
      if(m.kind==='audio'){r.el.src=fa.url;r.el.currentTime=t;EL.set(r.el,fa.b);if(r.au){try{r.au.pause();r.au.muted=true;}catch(e){}}}
      else{if(r.au){try{r.au.pause();}catch(e){}r.au.src=fa.url;r.au.currentTime=t;}else{r.el.muted=true;try{r.node&&r.node.disconnect();}catch(e){}r.au=mkMediaEl('audio',fa.url,t);wireAudio(r.au,r);r.bus=null;}EL.set(r.au,fa.b);}}
    return r;};
  const _dr=drive;drive=function(e,c,active,want){const b=c&&c.rev&&!exporting?EL.get(e):null;if(b==null)return _dr.apply(this,arguments);const i=b-c.in-c.dur*c.speed;if(e._revM||e.tagName==='AUDIO'&&e.muted){e.muted=false;e._revM=false;}
    return _dr.call(this,e,{...c,rev:undefined,in:Math.max(0,i)},active,i+(P.t-c.start)*c.speed);};
  const at=(c,e)=>{const b=EL.get(e);return b==null?null:b-c.in-c.dur*c.speed+(P.t-c.start)*c.speed;};
  /* 匯出：倒轉片段先換成倒好的聲音，當成一般片段混 */
  const _mx=mixAudio;mixAudio=async function(){const L=P.clips.filter(c=>med(c)&&!c.mute&&trackAudible(c)&&c.vol*trackVol(c)>0&&c.dur>.01);if(!L.length)return _mx.apply(this,arguments);const sv=[],tmp=[];
    try{for(const c of L){let f=find(c,'a');if(!f)try{f=await bakeA(c);}catch(e){continue;}const m=mediaOf(c),pk=x=>x?Float32Array.from(x.slice(Math.floor(f.a*40),Math.ceil(f.b*40))).reverse():x,tm={...m,id:'rv'+c.id+'_'+Math.random().toString(36).slice(2,7),file:null,missing:false,dur:f.buf.duration,peaks:pk(m.peaks),rms:pk(m.rms)};_abufCache.set(tm.id,f.buf);P.media.push(tm);tmp.push(tm);
        sv.push([c,{mid:c.mid,in:c.in,rev:c.rev,dn:c.dn,ac:c.ac,vk:c.vk}]);c.in=Math.max(0,f.b-c.in-c.dur*c.speed);c.mid=tm.id;c.dn=0;c.ac=null;delete c.rev;if(Array.isArray(c.vk))c.vk=c.vk.map(q=>({...q,m:f.b-q.m})).sort((x,y)=>x.m-y.m);}
      return await _mx.apply(this,arguments);}
    finally{for(const[c,o]of sv)Object.assign(c,o);for(const tm of tmp){const i=P.media.indexOf(tm);if(i>=0)P.media.splice(i,1);_abufCache.delete(tm.id);}}};
  /* 剪短、拉長、切開都是照「正著播」算入點；倒轉的片段左邊是素材的後面，所以存這一步之前換算過來（以前剪倒轉的片段，內容會跑掉）。
     off＝這段從原本那段的哪裡開始（時間軸秒數） */
  function fix(){const h=hist[hi];if(!h||!P.clips.some(c=>c.rev))return;let old;try{old=typeof h==='string'?JSON.parse(h):h;}catch(e){return;}const L=(old.clips||[]).filter(c=>c.rev);if(!L.length)return;
    for(const c of P.clips){const m=med(c);if(!m)continue;const sp=c.speed||1,ok=p=>p.mid===c.mid&&Math.abs((p.speed||1)-sp)<1e-6;let p=L.find(q=>q.id===c.id);if(p&&!ok(p))continue;if(p){if(Math.abs(p.dur-c.dur)<1e-4)continue;}
      else{const R=L.filter(ok);if(R.some(q=>Math.abs(q.in-c.in)<1e-4&&Math.abs(q.dur-c.dur)<1e-4))continue;p=R.find(q=>c.in>=q.in-1e-3&&c.in+c.dur*sp<=q.in+q.dur*sp+1e-3);if(!p)continue;}
      const off=(c.in-p.in)/sp;let i=p.in+(p.dur-off-c.dur)*sp;if(i<0){c.dur=Math.max(.04,c.dur+i/sp);i=0;}const ov=i+c.dur*sp-(m.dur||1e9);if(ov>1e-6){c.dur-=ov/sp;c.start+=ov/sp;}c.in=+i.toFixed(6);}}
  return{at,find,fix,list:RV,busy:()=>job,todo};
})();

/* ===== v514 連續變速曲線 =====
   片段 c.vr=[[素材秒,倍速]…]（照素材時間排、換新陣列；兩點之間倍速平滑變化，前後照頭尾那點），c.vrn＝用哪個現成的、c.vrb＝套之前的速度。
   c.in、c.dur 照舊；c.speed 是整段的平均速度（素材長度÷片段長度），所以只看這三個欄位的舊程式範圍都還是對的。
   要知道「時間軸 t 秒對到素材第幾秒」一律用 srcAt(c,t)（倒轉、變速都算），反過來用 prVr.T(c,素材秒)。
   剪短、切開、改速度照平均速度算完後，fix() 在存那一步時照曲線換算回來，跟倒轉的 prRv.fix 一樣。
   播放＝播放元件的快慢每格跟著變；匯出畫面照 srcAt 取，聲音先照曲線拉好再混（保持音調用 WSOLA，不保持就跟著變高變低）。 */
function srcAt(c,t){return c.vr&&window.prVr?prVr.S(c,t):c.rev?c.in+(c.start+c.dur-t)*(c.speed||1):c.in+(t-c.start)*(c.speed||1);}
window.prVr=(function(){
  const LO=.1,HI=8,sm=x=>x*x*(3-2*x),cl=v=>Math.max(LO,Math.min(HI,+v||1)),TB=new WeakMap();
  function vAt(vr,m){const n=vr.length;if(m<=vr[0][0])return vr[0][1];for(let i=1;i<n;i++)if(m<=vr[i][0]){const a=vr[i-1],b=vr[i],k=b[0]>a[0]?sm((m-a[0])/(b[0]-a[0])):1;return a[1]*Math.pow(b[1]/a[1],k);}return vr[n-1][1];}
  /* 時間表：從第一點往前後都能算；T[i]＝素材 m0+i*D 秒在「曲線時間」第幾秒 */
  const D=1/240;function tab(vr){let t=TB.get(vr);if(t)return t;const m0=vr[0][0],m1=vr[vr.length-1][0],n=Math.max(1,Math.ceil((m1-m0)/D)),T=new Float64Array(n+1);let p=1/vAt(vr,m0);for(let i=1;i<=n;i++){const q=1/vAt(vr,m0+i*D);T[i]=T[i-1]+(p+q)/2*D;p=q;}t={m0,n,T,v0:vr[0][1],v1:vr[vr.length-1][1]};TB.set(vr,t);return t;}
  const m2t=(q,m)=>{const x=(m-q.m0)/D;if(x<=0)return x*D/q.v0;if(x>=q.n)return q.T[q.n]+(x-q.n)*D/q.v1;const i=x|0;return q.T[i]+(q.T[i+1]-q.T[i])*(x-i);};
  const t2m=(q,t)=>{if(t<=0)return q.m0+t*q.v0;if(t>=q.T[q.n])return q.m0+q.n*D+(t-q.T[q.n])*q.v1;let a=0,b=q.n;while(b-a>1){const k=a+b>>1;if(q.T[k]<=t)a=k;else b=k;}return q.m0+(a+(t-q.T[a])/Math.max(1e-9,q.T[b]-q.T[a]))*D;};
  const S=(c,t)=>{const q=tab(c.vr);return t2m(q,m2t(q,c.in)+(t-c.start));},T=(c,m)=>{const q=tab(c.vr);return c.start+m2t(q,m)-m2t(q,c.in);},v=(c,t)=>vAt(c.vr,S(c,t));
  const min=c=>{const a=c.in,b=c.in+c.dur*c.speed;let k=9;for(let i=0;i<=24;i++)k=Math.min(k,vAt(c.vr,a+(b-a)*i/24));return k;};
  /* 照素材範圍 a～b 定出長度和平均速度 */
  const lay=(c,a,b)=>{const q=tab(c.vr);c.in=a;c.dur=Math.max(.04,m2t(q,b)-m2t(q,a));c.speed=(b-a)/c.dur;};
  const same=(a,b)=>a===b||!!a&&!!b&&JSON.stringify(a)===JSON.stringify(b);
  function fix(){const old=hist[hi];if(!P.clips.some(c=>c.vr))return;const L=((old&&old.clips)||[]).filter(c=>c.vr);
    for(const c of P.clips){if(!c.vr)continue;const m=mediaOf(c);if(!m){delete c.vr;continue;}const md=m.dur||1e9;let p=L.find(q=>q.id===c.id),own=!!p;if(!p)p=L.find(q=>q.mid===c.mid&&same(q.vr,c.vr)&&Math.abs(q.speed-c.speed)<1e-9&&c.in>=q.in-1e-3&&c.in+c.dur*c.speed<=q.in+q.dur*q.speed+1e-3);
      if(!p||!same(p.vr,c.vr)||p.mid!==c.mid)continue;if(p.in===c.in&&p.dur===c.dur&&p.speed===c.speed)continue;
      if(Math.abs(c.speed-p.speed)>1e-9){/* 整段改速度、比例伸縮：曲線一起乘 */const k=c.speed/p.speed,b=Math.min(md,c.in+c.dur*c.speed);c.vr=c.vr.map(q=>[q[0],cl(q[1]*k)]);const s0=c.start+c.dur;lay(c,c.in,b);if(Math.abs(c.start-p.start)>1e-6&&Math.abs(s0-(p.start+p.dur))<1e-3)c.start=s0-c.dur;continue;}
      const slip=own&&Math.abs(c.dur-p.dur)<1e-6,off=(c.in-p.in)/p.speed;let a=slip?c.in:S(p,p.start+off);a=Math.max(0,a);const q=tab(c.vr);let b=t2m(q,m2t(q,a)+c.dur);if(b>md){b=md;const d=m2t(q,b)-m2t(q,a);if(slip){a=Math.max(0,t2m(q,m2t(q,md)-c.dur));}else c.dur=d;}
      c.in=a;c.speed=(b-a)/c.dur;}}
  /* 播放：快慢每格跟著曲線 */
  const _dr=drive;drive=function(e,c,active,want){if(!c||!c.vr)return _dr.apply(this,arguments);return _dr.call(this,e,{...c,speed:v(c,Math.max(c.start,Math.min(c.start+c.dur,P.t)))},active,want);};
  /* 匯出聲音 */
  const AC=new Map();async function warped(c){const m=mediaOf(c);let src=null;if(prCl(c)&&window.dnBuf)try{src=await dnBuf(m,prCl(c));}catch(e){}const PAD=1,q=tab(c.vr),t0=m2t(q,c.in)-PAD,a=Math.max(0,t2m(q,t0)-.2),b=Math.min(m.dur||1e9,t2m(q,t0+c.dur+2*PAD)+.2);let off=0;
    const key=JSON.stringify([m.id,prCl(c),c.vr,c.in,c.dur,c.pitch||0]);if(AC.has(key))return AC.get(key);
    if(!src&&m.file&&m.dur>240)try{const R=await rabyAud.open(m.file);if(R){src=await R.range(a,b);off=a;}}catch(e){}if(!src)src=await decodeAudioOf(m);if(!src)return null;const sr=src.sampleRate,i0=Math.max(0,Math.floor((a-off)*sr)),i1=Math.min(src.length,Math.ceil((b-off)*sr)),N=Math.ceil((c.dur+2*PAD)*sr),ch=[];for(let k=0;k<src.numberOfChannels;k++)ch.push(src.getChannelData(k).subarray(i0,i1));
    const at=o=>(t2m(q,t0+o/sr)-off)*sr-i0;let out;if(c.pitch==='shift'){out=ch.map(()=>new Float32Array(N));const L=ch[0].length;for(let i=0;i<N;i++){const x=at(i),j=Math.floor(x),f=x-j;if(j<0||j+1>=L)continue;for(let k=0;k<ch.length;k++)out[k][i]=ch[k][j]*(1-f)+ch[k][j+1]*f;}}else out=rabyAud.stretch(ch,sr,at,N);
    const buf=new AudioBuffer({numberOfChannels:out.length,length:N,sampleRate:sr});out.forEach((d,k)=>buf.copyToChannel(d,k));const r={buf,pad:PAD};if(AC.size>30)AC.clear();AC.set(key,r);return r;}
  const _mx=mixAudio;mixAudio=async function(){const L=P.clips.filter(c=>c.vr&&!c.mute&&trackAudible(c)&&c.vol*trackVol(c)>0&&c.dur>.01&&mediaOf(c)&&!mediaOf(c).missing);if(!L.length)return _mx.apply(this,arguments);const sv=[],tmp=[];
    try{for(const c of L){let r=null;try{r=await warped(c);}catch(e){console.warn('變速聲音',e);}if(!r)continue;const m=mediaOf(c),pk=x=>{if(!x)return x;const n=Math.ceil(r.buf.duration*40),o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=x[Math.round(S(c,c.start-r.pad+i/40)*40)]||0;return o;},tm={...m,id:'vr'+c.id+'_'+Math.random().toString(36).slice(2,7),file:null,missing:false,dur:r.buf.duration,peaks:pk(m.peaks),rms:pk(m.rms)};_abufCache.set(tm.id,r.buf);P.media.push(tm);tmp.push(tm);
        sv.push([c,{mid:c.mid,in:c.in,speed:c.speed,vr:c.vr,dn:c.dn,ac:c.ac,vk:c.vk}]);if(Array.isArray(c.vk))c.vk=c.vk.map(q=>({...q,m:T(c,q.m)-c.start+r.pad}));c.mid=tm.id;c.in=r.pad;c.speed=1;c.dn=0;c.ac=null;delete c.vr;}
      return await _mx.apply(this,arguments);}finally{for(const[c,o]of sv)Object.assign(c,o);for(const tm of tmp){const i=P.media.indexOf(tm);if(i>=0)P.media.splice(i,1);_abufCache.delete(tm.id);}}};
  /* 套用：pts＝[[位置 0-1,倍速]…]；null＝拿掉 */
  function set(c,pts,name){const a=c.in,b=c.in+c.dur*(c.speed||1),d0=c.dur,base=c.vrb||(c.vr?1:c.speed||1);if(!pts){delete c.vr;delete c.vrn;delete c.vrb;c.speed=base;c.dur=(b-a)/base;}
    else{c.vrb=base;c.vrn=name||'自訂';c.vr=pts.map(([u,s])=>[a+(b-a)*Math.max(0,Math.min(1,+u||0)),cl(base*s)]).sort((x,y)=>x[0]-y[0]);lay(c,a,b);}
    const r=c.dur/d0;if(Math.abs(r-1)>1e-6){if(Array.isArray(c.kf))c.kf=c.kf.map(k=>({...k,t:k.t*r}));if(c.ek)c.ek=prEk.map(c.ek,t=>t*r);}return c.dur;}
  const rel=c=>{const a=c.in,b=c.in+c.dur*c.speed,o=[[0,vAt(c.vr,a)]];c.vr.forEach(q=>{const u=(q[0]-a)/(b-a);if(u>.001&&u<.999)o.push([u,q[1]]);});o.push([1,vAt(c.vr,b)]);return o;};
  /* ---- 曲線編輯 ---- */
  const Yv=(v,h)=>8+(1-(Math.log(v)-Math.log(LO))/(Math.log(HI)-Math.log(LO)))*(h-16),vY=(y,h)=>cl(Math.exp(Math.log(LO)+(1-(y-8)/(h-16))*(Math.log(HI)-Math.log(LO))));
  function editor(c,done){const w=250,h=120,b=el('div','vrEd'),k=el('canvas'),tip=el('div','vrT');b.append(k,tip);const dp=devicePixelRatio||1;k.width=w*dp;k.height=h*dp;k.style.cssText='width:100%;height:120px;display:block;border-radius:8px;background:#0d0d10;cursor:crosshair;touch-action:none';let P0=rel(c),drag=-1;
    const draw=()=>{const x=k.getContext('2d');x.setTransform(dp,0,0,dp,0,0);x.clearRect(0,0,w,h);x.font='10px sans-serif';for(const s of[.25,.5,1,2,4]){const y=Yv(s,h);x.strokeStyle=s===1?'#ffffff55':'#ffffff1c';x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke();x.fillStyle='#ffffff66';x.fillText(s+'×',3,y-2);}
      x.strokeStyle=getComputedStyle(document.body).getPropertyValue('--acc')||'#9b6bff';x.lineWidth=2;x.beginPath();for(let i=0;i<=w;i+=2){const y=Yv(vAt(P0,i/w),h);i?x.lineTo(i,y):x.moveTo(i,y);}x.stroke();x.fillStyle='#fff';for(const[u,s]of P0){x.beginPath();x.arc(Math.max(5,Math.min(w-5,u*w)),Yv(s,h),4.5,0,7);x.fill();}
      const t=P.t>=c.start&&P.t<=c.start+c.dur&&c.vr?(S(c,P.t)-c.in)/(c.dur*c.speed):-1;if(t>=0){x.strokeStyle='#ff4d4d';x.lineWidth=1;x.beginPath();x.moveTo(t*w,0);x.lineTo(t*w,h);x.stroke();}
      tip.textContent=drag>=0?'速度 '+P0[drag][1].toFixed(2)+'×':'拖點改快慢，點線上加點，點兩下刪掉。現在總長 '+c.dur.toFixed(2)+' 秒';};
    const pos=e=>{const r=k.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height*h];},near=(u,y)=>P0.findIndex(q=>Math.hypot((q[0]-u)*w,Yv(q[1],h)-y)<(window.rabyTch?18:10));
    k.onpointerdown=e=>{e.preventDefault();const[u,y]=pos(e);let i=near(u,y);if(i<0){const s=vAt(P0,u);P0.push([u,s]);P0.sort((a,b)=>a[0]-b[0]);i=P0.findIndex(q=>q[0]===u);}drag=i;k.setPointerCapture(e.pointerId);draw();};
    k.onpointermove=e=>{if(drag<0)return;const[u,y]=pos(e),q=P0.map(p=>p.slice()),last=q.length-1;let s=vY(y,h);if(Math.abs(Math.log(s))<.09)s=1;q[drag]=[drag===0?0:drag===last?1:Math.max(q[drag-1][0]+.01,Math.min(q[drag+1][0]-.01,u)),s];P0=q;draw();};
    k.onpointerup=()=>{if(drag<0)return;drag=-1;const pts=P0;done(pts);};k.ondblclick=e=>{const[u,y]=pos(e),i=near(u,y);if(i>0&&i<P0.length-1){P0=P0.filter((_,j)=>j!==i);done(P0);}};draw();b._draw=draw;return b;}
  {const st=document.createElement('style');st.textContent='.vrEd{margin:6px 0}.vrT{font-size:11px;color:var(--mut);margin-top:4px}.vrTag{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2}';document.head.append(st);}
  /* 時間軸片段上畫一條速度線 */
  const _ce=clipEl;clipEl=function(c){const d=_ce.apply(this,arguments);if(c&&c.vr&&d){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','vrTag');s.setAttribute('viewBox','0 0 100 100');s.setAttribute('preserveAspectRatio','none');let p='';for(let i=0;i<=60;i++){const y=100-(Math.log(vAt(c.vr,S(c,c.start+c.dur*i/60)))-Math.log(LO))/(Math.log(HI)-Math.log(LO))*100;p+=(i?'L':'M')+(i/60*100).toFixed(1)+' '+y.toFixed(1);}s.innerHTML='<path d="'+p+'" fill="none" stroke="#ffd166" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';d.append(s);}return d;};
  return{S,T,v,min,vAt,fix,set,rel,editor,LO,HI};
})();

/* v530 貼到四個角（換掉影片裡的手機螢幕、電視、看板、名片）：c.pin={q:[左上,右上,右下,左下],m,q0,tr,r,f}（換新物件）。
   q 是下面那段影片「素材畫面」裡的位置（0-1），m＝那支素材的 id；所以下面的影片搬走、剪短、切開、變速、放大縮小，貼的東西都還在原位。下面沒有影片時 m＝null，q 照整個畫面算。
   tr＝跟著動的結果 [[素材第幾秒, 8 個數]…]，q0＝開始跟的那一格的四點；要某一刻的四點：先算 q0→那一刻的投影變換，再套到 q。所以跟完再拖角落，整段會一起修正。
   追蹤和畫法在 shared/planar.js。畫：renderClip 最外層先把來源貼成整個畫面大小，再照一般片段走（去背、調色、透明度、混合都照用；位置、縮放、旋轉、裁切不作用）。 */
(function(){
  const pcts=q=>q.map(p=>[+p[0].toFixed(5),+p[1].toFixed(5)]),nestOf=c=>c.nest||null;
  const can=c=>c&&c.kind!=='text'&&c.kind!=='nest'&&!isAdjClip(c)&&mediaOf(c)&&mediaOf(c).kind!=='audio';
  /* 下面那段：正在播放頭上的優先，沒有就找時間最近的 */
  function under(c,T){const m=c.pin&&c.pin.m;if(m==null)return null;let best=null,bd=1e9;for(const k of P.clips){if(k===c||k.mid!==m||nestOf(k)!==nestOf(c)||k.id===c.id)continue;const d=T<k.start?k.start-T:T>=k.start+k.dur?T-k.start-k.dur+1e-6:0;if(d<bd){bd=d;best=k;}}return best;}
  const map=(B,T)=>prTrackTools.mapOf(B.kf&&B.kf.length?{...B,...kfAt(B,clamp(T,B.start,B.start+B.dur)-B.start)}:B);
  const homoAt=(c,B,T)=>B?rabyPlanar.at(c.pin,srcAt(B,clamp(T,B.start,B.start+B.dur-1e-4)),!!B.slow):null;
  /* v536 擋在螢幕前面的東西（手指）露出來：pin.ref＝開始跟那一格的螢幕，pin.occ＝靈敏度（0＝不做） */
  const REF=new Map();function refOf(p){let r=REF.get(p.ref);if(r)return r.d?r:null;r={};if(REF.size>40)REF.clear();REF.set(p.ref,r);const i=new Image();i.onload=()=>{const k=document.createElement('canvas');k.width=r.w=i.width;k.height=r.h=i.height;const x=k.getContext('2d');x.drawImage(i,0,0);r.d=x.getImageData(0,0,r.w,r.h).data;if(!P.playing&&!exporting)draw();};i.src=p.ref;r.ready=new Promise(z=>{i.addEventListener('load',z);i.addEventListener('error',z);});return null;}
  const HC=document.createElement('canvas');
  function hideBehind(c,F,w,h,T){const p=c.pin;if(!p.ref||!p.occ)return F;const R=refOf(p),B=under(c,T);if(!R||!B||T<B.start||T>=B.start+B.dur)return F;const e=elMap.get(B.id),v=e&&e.el;if(!v||v.readyState<2||!v.videoWidth)return F;const H=homoAt(c,B,T);if(!H)return F;const q=p.q0.map(z=>rabyPlanar.ap(H,z[0],z[1]));let M=null;try{const C=rabyPlanar.flat(v,v.videoWidth,v.videoHeight,q,R.w,R.h);M=C&&rabyPlanar.occlude(R,C,p.occ);}catch(x){return F;}if(!M)return F;
    if(HC.width!==w||HC.height!==h){HC.width=w;HC.height=h;}const g=HC.getContext('2d');g.globalCompositeOperation='copy';g.drawImage(F,0,0);const m=map(B,T),Q=q.map(z=>{const s=m.toScr(z[0],z[1]);return[s[0]*w/P.w,s[1]*h/P.h];}),cx=(Q[0][0]+Q[1][0]+Q[2][0]+Q[3][0])/4,cy=(Q[0][1]+Q[1][1]+Q[2][1]+Q[3][1])/4;/* 往外多蓋一點，手指跨過螢幕邊時才不會留一條細線 */const K=rabyPlanar.draw(M,R.w,R.h,w,h,Q.map(z=>{const l=Math.hypot(z[0]-cx,z[1]-cy)||1,k=1+2/l;return[cx+(z[0]-cx)*k,cy+(z[1]-cy)*k];}),{});if(K){g.globalCompositeOperation='destination-out';g.drawImage(K,0,0);}g.globalCompositeOperation='source-over';return HC;}
  /* 那一刻四點在畫面上的位置（P.w×P.h 的像素） */
  function quadAt(c,T){const B=under(c,T),H=homoAt(c,B,T),q=H?c.pin.q.map(p=>rabyPlanar.ap(H,p[0],p[1])):c.pin.q;if(!B)return q.map(p=>[p[0]*P.w,p[1]*P.h]);const m=map(B,T);return q.map(p=>m.toScr(p[0],p[1]));}
  function fromScr(c,T,pts){const B=under(c,T);if(!B)return pts.map(p=>[p[0]/P.w,p[1]/P.h]);const m=map(B,T),H=homoAt(c,B,T),I=H&&rabyPlanar.inv(H);return pts.map(p=>{const u=m.toSrc(p[0],p[1]);return I?rabyPlanar.ap(I,u[0],u[1]):u;});}
  const convex=rabyPlanar.convex;
  const here=c=>clamp(P.t,c.start,c.start+c.dur-1e-3);
  function pin(c,o){o=o||{};if(!can(c))throw new Error('先點一段影片或圖片（要貼上去的那個）');if(o.off){delete c.pin;return null;}const T=here(c);
    if(!c.pin||o.corners){const B=c.pin?under(c,T):prTrackTools.videoUnder(c,T);let s=o.corners;if(s){if(!Array.isArray(s)||s.length!==4||!s.flat().every(v=>isFinite(+v)))throw new Error('corners 要是四個 [x,y]（畫面 %，左上、右上、右下、左下）');s=s.map(p=>[p[0]/100*P.w,p[1]/100*P.h]);}
      else{/* 預設：照素材比例放在中間 */const m=mediaOf(c),a=(m.w||16)/(m.h||9),h=Math.min(P.h*.5,P.w*.5/a),w=h*a,x=P.w/2+(c.x||0)*P.w/100,y=P.h/2+(c.y||0)*P.h/100;s=[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]];}
      if(!convex(s))throw new Error('四個角的順序不對或交叉了（左上、右上、右下、左下）');const n={r:0,f:0,fit:'cover',...(c.pin||{m:B?B.mid:null})};const k={...c,pin:n};n.q=pcts(fromScr(k,T,s));c.pin=n;}
    if(o.radius!=null)c.pin={...c.pin,r:clamp(+o.radius||0,0,50)};if(o.fit){if(!['fill','cover','contain'].includes(o.fit))throw new Error('fit 要是 fill、cover、contain');c.pin={...c.pin,fit:o.fit};}if(o.occlude!=null&&c.pin)c.pin={...c.pin,occ:clamp(+o.occlude||0,0,100)};if(o.soft!=null)c.pin={...c.pin,f:clamp(+o.soft||0,0,50)};return c.pin;}
  let job=null;
  async function follow(c,o){o=o||{};if(!c||!c.pin)throw new Error('先按「貼到四個角」，把四個角拖到要貼的地方');if(job)throw new Error('正在跟，等它做完或按「停止」');const T=here(c),B=under(c,T);if(!B||mediaOf(B).kind!=='video'||T<B.start||T>=B.start+B.dur)throw new Error('播放頭的位置下面沒有影片可以跟');const m=mediaOf(B);if(m.missing)throw new Error('下面的影片素材不見了');
    const q0=pcts((()=>{const H=homoAt(c,B,T);return H?c.pin.q.map(p=>rabyPlanar.ap(H,p[0],p[1])):c.pin.q;})()),J=job={stop:false};
    try{const a=Math.max(c.start,B.start),z=Math.min(c.start+c.dur,B.start+B.dur)-1e-3;let s0=Infinity,s1=-Infinity;for(let i=0;i<=40;i++){const s=srcAt(B,a+(z-a)*i/40);s0=Math.min(s0,s);s1=Math.max(s1,s);}
      const r=await rabyPlanar.follow({url:m.url,dur:m.dur,s0,s1,sref:srcAt(B,T),quad:q0,onProgress:o.onProgress,stop:()=>J.stop||!P.clips.includes(c)||!c.pin});c.pin={...c.pin,q0,q:q0,skip:r.skip,tr:r.tr,ref:r.ref,occ:c.pin.occ==null?50:c.pin.occ};
      const at=s=>{if(s==null)return null;for(let t=a;t<=z;t+=1/30)if(B.rev?srcAt(B,t)<=s:srcAt(B,t)>=s)return+t.toFixed(2);return null;},L=r.lost.map(at);if(B.rev)L.reverse();return{frames:r.frames,total:r.total,lostBefore:L[0],lostAfter:L[1]};
    }finally{job=null;}}
  const asp=(c,t)=>{const B=under(c,t),m=B&&mediaOf(B);return rabyPlanar.aspect(c.pin.q,m?m.w||16:P.w,m?m.h||9:P.h);};
  /* 畫 */
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(!c||!c.pin||!src||!(sw>0&&sh>0))return _rc.apply(this,arguments);const T=x.getTransform(),k=Math.max(.05,Math.min(4,Math.hypot(T.a,T.b)||1)),w=Math.max(2,Math.round(W*k)),h=Math.max(2,Math.round(H*k)),F=rabyPlanar.draw(src,sw,sh,w,h,quadAt(c,t).map(p=>[p[0]*w/P.w,p[1]*h/P.h]),{...c.pin,A:asp(c,t)});if(!F)return;const F2=hideBehind(c,F,w,h,t);
    return _rc.call(this,x,W,H,{...c,pin:null,fit:'cover',x:0,y:0,scale:1,rot:0,flipH:false,cropL:0,cropR:0,cropT:0,cropB:0,mask:'none',border:0,kb:'none',kf:undefined,stab:undefined},F2,w,h,t,sp);};
  /* 畫面上的四個角 */
  const show=()=>{const c=sel();return c&&c.pin&&!P.playing&&!exporting&&P.t>=c.start&&P.t<c.start+c.dur?c:null;};
  const _dr=draw;draw=function(){const r=_dr.apply(this,arguments),c=show();if(!c||window.fullDraw&&fullDraw.on)return r;const q=quadAt(c,P.t),u=P.w/Math.max(1,cv.getBoundingClientRect().width||P.w);ctx.save();ctx.setTransform(RK,0,0,RK,0,0);ctx.lineWidth=1.5*u;ctx.strokeStyle='#ffd400';ctx.beginPath();q.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.stroke();
    q.forEach(p=>{ctx.beginPath();ctx.arc(p[0],p[1],6*u,0,7);ctx.fillStyle='rgba(0,0,0,.35)';ctx.fill();ctx.stroke();ctx.fillStyle='#ffd400';ctx.fillRect(p[0]-1.2*u,p[1]-1.2*u,2.4*u,2.4*u);});ctx.restore();return r;};
  addEventListener('pointerdown',e=>{if(e.target!==cv||e.button)return;const c=show();if(!c||job)return;const r=cv.getBoundingClientRect(),S=ev=>[(ev.clientX-r.left)/r.width*P.w,(ev.clientY-r.top)/r.height*P.h],p0=S(e),q0=quadAt(c,P.t),tol=(window.rabyTch?26:13)/r.width*P.w;let i=-1,bd=tol;q0.forEach((q,k)=>{const d=Math.hypot(q[0]-p0[0],q[1]-p0[1]);if(d<bd){bd=d;i=k;}});
    if(i<0){/* 框裡面＝整個移動 */if(!rabyPlanar.inside(q0,p0)){e.stopImmediatePropagation();return;}}
    e.preventDefault();e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);let moved=false;const mv=ev=>{const p=S(ev),dx=p[0]-p0[0],dy=p[1]-p0[1];if(!moved&&Math.hypot(dx,dy)*r.width/P.w<2)return;const q=q0.map((v,k)=>i<0||k===i?[v[0]+dx,v[1]+dy]:v);if(!convex(q))return;moved=true;c.pin={...c.pin,q:pcts(fromScr(c,P.t,q))};draw();};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(moved){P._lbl=i<0?'移動四個角':'拖角落';commit();}};addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);},true);
  window.prPin={pin,follow,quadAt,stop(){if(job)job.stop=true;}};
  reg('clip.cornerPin','貼到四個角：把影片或圖片貼到下面影片裡的手機螢幕、電視、看板上（透視變形）','clip, corners（[[x,y],[x,y],[x,y],[x,y]] 畫面 %，左上、右上、右下、左下；不給＝放中間自己拖）, radius（圓角 0-50）, soft（邊緣柔和 0-50）, fit（cover 裁切填滿、contain 整張放進、fill 拉滿）, occlude（擋在前面的手指露出來，靈敏度 0-100，0＝不做，要先跟過）, off（true＝拿掉）',a=>{const c=cmdClip(a),r=pin(c,a);return r?{q:r.q}:{off:true};});
  reg('clip.planarTrack','貼上去的四個角跟著影片動（從播放頭這一格往前往後找，連角度、遠近一起）','clip, at（從時間軸第幾秒開始，預設播放頭）',async a=>{const c=cmdClip(a);if(a.at!=null)seek(+a.at);return follow(c,a);});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel(),B=$('#props');if(!B||!can(c))return;const sec=el('div','psec pinBox'),h=el('h4','','貼到四個角（手機螢幕、看板）');sec.dataset.sec=h.textContent;if(secClosed.has(h.textContent))sec.classList.add('shut');h.onclick=()=>{if(sec.classList.toggle('shut'))secClosed.add(h.textContent);else secClosed.delete(h.textContent);};sec.append(h);
    const run=(f,l)=>{try{f();P._lbl=l;commit();buildProps();draw();}catch(e){toast(e.message);}};
    if(!c.pin){const b=uiBtn('貼到四個角',()=>{run(()=>pin(c),'貼到四個角');toast('把畫面上四個黃色圓點拖到螢幕的四個角，再按「跟著影片動」');});b.id='bPin';sec.append(el('p','hint','換掉下面影片裡的手機螢幕、電視、看板：這段會照四個角變形貼上去。'),uiRow('',b));}
    else{const b=uiBtn(c.pin.tr?'從這一格重新跟':'跟著影片動',async()=>{if(job){prPin.stop();return;}const t=b.textContent;try{const r=await follow(c,{onProgress:p=>{b.textContent='停止（'+Math.round(p*100)+'%）';}});P._lbl='四個角跟著動';commit();const w=[r.lostBefore!=null?r.lostBefore+' 秒以前':'',r.lostAfter!=null?r.lostAfter+' 秒以後':''].filter(Boolean).join('、');toast(w?'跟好了，但 '+w+' 認不出來（被擋住或跑出畫面），會停在最後的位置':'跟好了，整段 '+r.frames+' 格都有跟到');}catch(e){toast(e.message);}b.textContent=t;buildProps();draw();});b.id='bPinTr';b.title='播放頭停在螢幕看得最清楚、沒被手擋住的那一格再按';
      const o=uiBtn('拿掉',()=>run(()=>pin(c,{off:true}),'拿掉四個角'));sec.append(uiRow('',b,o),uiRow('比例',uiSelect(()=>c.pin.fit||'fill',v=>{c.pin={...c.pin,fit:v};},[['cover','裁切填滿（不變形）'],['contain','整張放進（旁邊留空）'],['fill','拉滿（會變形）']])),uiRow('圓角',uiRange(()=>c.pin.r||0,v=>{c.pin={...c.pin,r:v};},0,30,.5)),uiRow('邊緣柔和',uiRange(()=>c.pin.f||0,v=>{c.pin={...c.pin,f:v};},0,30,.5)),...(c.pin.ref?[uiRow('露出手指',uiRange(()=>c.pin.occ||0,v=>{c.pin={...c.pin,occ:v};},0,100,1))]:[]),el('p','hint',c.pin.tr?'手指從螢幕前面經過會自動露出來；露太多就把「露出手指」調小，0＝不做。已經跟著動了。角落有偏就停在那一格拖一下，整段會一起修正。':'把畫面上四個黃色圓點拖到螢幕的四個角（拖框裡面＝整個移動），停在沒被手擋住的那一格按「跟著影片動」。'));}
    const after=[...B.querySelectorAll('.psec')].find(s=>s.dataset.sec==='畫面');if(after)after.after(sec);else B.append(sec);refreshProps();};
})();

/* v489 一句字幕裡單獨改幾個字的顏色、大小、粗細、字型：c.rich=[{a,b,col,sc 大小 %,w 粗細,f 字型}]（第幾個字到第幾個字，換新陣列）、c.richT＝設定當下的字。
   改了字之後 `fit()` 用「前後沒變的部分」把範圍移過去；打字機動畫只露出前面幾個字時範圍照舊。畫在 drawText 最裡面，所以進出場、逐字亮起、關鍵影格、軌道遮罩都照用。 */
window.prRich=(function(){
  const K=['col','sc','w','f'];
  /* 舊的字 → 新的字，範圍跟著移 */
  function shift(R,o,n){if(o===n||o.startsWith(n))return R;let p=0;while(p<o.length&&p<n.length&&o[p]===n[p])p++;let q=0;while(q<o.length-p&&q<n.length-p&&o[o.length-1-q]===n[n.length-1-q])q++;const oe=o.length-q,ne=n.length-q,mv=(x,end)=>x<p||x===p&&(!end||oe>p&&0)?x:x>=oe?x+ne-oe:end?ne:Math.min(x,ne);return R.map(r=>({...r,a:mv(r.a,false),b:r.b<=p?r.b:mv(r.b,true)})).filter(r=>r.b>r.a);}
  const ranges=c=>shift(c.rich||[],c.richT==null?String(c.text):c.richT,String(c.text));
  function fit(c){if(!c.rich)return;const t=String(c.text);if(c.richT!==t){c.rich=ranges(c);c.richT=t;}if(!c.rich.length){delete c.rich;delete c.richT;}}
  /* 切成一段一段（[a,b) 內樣式都一樣） */
  function runs(c){const t=String(c.text),R=ranges(c),at=new Set([0,t.length]);for(const r of R){at.add(Math.min(t.length,r.a));at.add(Math.min(t.length,r.b));}const L=[...at].sort((a,b)=>a-b),o=[];for(let i=0;i+1<L.length;i++){const s={a:L[i],b:L[i+1],col:c.color,sc:100,w:c.weight,f:c.font};for(const r of R)if(r.a<=s.a&&r.b>=s.b)for(const k of K)if(r[k]!=null)s[k]=r[k];o.push(s);}return o;}
  function set(c,a,b,v){fit(c);const t=String(c.text);a=clamp(a|0,0,t.length);b=clamp(b|0,a,t.length);if(b<=a)throw new Error('先在上面的框裡選幾個字');const W={col:v.col,sc:v.sc,w:v.w,f:v.f};const N=[];for(const r of c.rich||[]){const hit=r.a<b&&r.b>a;if(!hit){N.push(r);continue;}if(r.a<a)N.push({...r,b:a});if(r.b>b)N.push({...r,a:b});if(!v.clear){const m={...r,a:Math.max(a,r.a),b:Math.min(b,r.b)};for(const k of K)if(W[k]!==undefined)delete m[k];if(K.some(k=>m[k]!=null))N.push(m);}}
    if(!v.clear){const m={a,b};for(const k of K)if(W[k]!=null)m[k]=W[k];if(m.sc===100)delete m.sc;if(K.some(k=>m[k]!=null))N.push(m);}
    N.sort((x,y)=>x.a-y.a);if(N.length){c.rich=N;c.richT=t;}else{delete c.rich;delete c.richT;}}
  function size(c){const x=document.createElement('canvas').getContext('2d'),R=runs(c);let W=0,H=0,i=0;for(const s of String(c.text).split('\n')){const a=i,b=i+s.length;i=b+1;let w=0,m=0;for(const r of R)if(r.a<b&&r.b>a){const px=c.size*r.sc/100;x.font=`${r.w} ${px}px ${r.f}`;w+=x.measureText(String(c.text).slice(Math.max(a,r.a),Math.min(b,r.b))).width;m=Math.max(m,px);}W=Math.max(W,w);H+=(m||c.size)*1.3;}return[W,H];}
  function draw(c,X,T0){const t=String(c.text),R=runs(c),lines=[];let i=0;for(const s of t.split('\n')){const a=i,b=i+s.length;i=b+1;const seg=R.filter(r=>r.a<b&&r.b>a).map(r=>({...r,s:t.slice(Math.max(a,r.a),Math.min(b,r.b)),px:c.size*r.sc/100}));lines.push(seg.length?seg:[{s:'',px:c.size,w:c.weight,f:c.font,col:c.color}]);}
    X.save();const al=fadeK(c,T0);X.globalAlpha=al;X.textAlign='left';X.lineJoin='round';const font=r=>{X.font=`${r.w} ${r.px}px ${r.f}`;};let H=0,W=0;
    for(const L of lines){L.mx=0;L.w=0;for(const r of L){font(r);X.textBaseline='alphabetic';r.wd=X.measureText(r.s).width;L.w+=r.wd;if(r.px>=L.mx){L.mx=r.px;X.textBaseline='middle';L.bl=X.measureText('H').actualBoundingBoxDescent;}}L.h=L.mx*1.3;H+=L.h;W=Math.max(W,L.w);}
    const x=c.x*P.w/100,y=c.y*P.h/100;X.textBaseline='alphabetic';
    if(c.bgOn){const pd=c.size*.35;X.fillStyle=c.bg;X.globalAlpha=al*.75;X.beginPath();X.roundRect(x-W/2-pd,y-H/2-pd*.5,W+pd*2,H+pd,c.size*.2);X.fill();X.globalAlpha=al;}
    let yy=y-H/2;for(const L of lines){const b=yy+L.h/2+L.bl;yy+=L.h;if(c.strokeW>0){let q=x-L.w/2;X.strokeStyle=c.stroke;for(const r of L){font(r);X.lineWidth=c.strokeW*2*Math.sqrt(r.sc/100||1);X.strokeText(r.s,q,b);q+=r.wd;}}let q=x-L.w/2;X.__rich=true;for(const r of L){font(r);X.fillStyle=r.col;X.fillText(r.s,q,b);q+=r.wd;}X.__rich=false;}X.restore();}
  const _c=commit;commit=function(){for(const c of P.clips)if(c.rich)fit(c);return _c.apply(this,arguments);};
  /* 介面：在字幕框選幾個字，下面這一列就是改選到的字 */
  let SEL={id:0,a:0,b:0};
  const _bp=buildProps;buildProps=function(){const r0=_bp.apply(this,arguments);const c=P.clips.find(k=>k.id===P.sel);const ta=document.querySelector('#props #pText');if(!c||c.kind!=='text'||!ta||document.querySelector('#props .richBox'))return r0;
    const bx=el('div','richBox');bx.style.cssText='display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:6px 0';const nm=el('span','richTip');nm.style.cssText='width:100%;font-size:11px;color:var(--mut)';
    if(SEL.id!==c.id)SEL={id:c.id,a:0,b:0};
    const has=()=>SEL.b>SEL.a,cur=()=>{const R=runs(c).filter(r=>r.a<SEL.b&&r.b>SEL.a);return R[0]||{col:c.color,sc:100,w:c.weight,f:c.font};};
    const go=v=>{try{set(c,SEL.a,SEL.b,v);}catch(e){toast(e.message);return;}P._lbl='單獨改幾個字';draw_();commit();sync_();};const draw_=()=>{window.draw&&(window.draw.ok=false);};
    const col=el('input');col.type='color';col.id='richCol';col.title='選到的字的顏色';col.onchange=()=>go({col:col.value});
    const sz=el('select');sz.id='richSz';sz.title='選到的字的大小（跟其他字比）';[60,80,100,120,140,160,200,250].forEach(v=>sz.append(new Option(v===100?'一樣大':v+'%',v)));sz.onchange=()=>go({sc:+sz.value});
    const wt=el('select');wt.id='richW';wt.title='粗細';[['400','一般'],['700','粗'],['900','特粗']].forEach(([v,n])=>wt.append(new Option(n,v)));wt.onchange=()=>go({w:wt.value});
    const ft=el('select');ft.id='richF';ft.title='字型';ft.style.maxWidth='92px';FONTS.forEach(([n,v])=>ft.append(new Option(n,v)));ft.onchange=()=>go({f:ft.value});
    const cl=el('button','','還原');cl.id='richClr';cl.title='選到的字變回跟其他字一樣';cl.onclick=()=>go({clear:true});
    const Q=['#ffe600','#ff3b5c','#3dff7a','#38b6ff'].map(v=>{const b=el('button');b.type='button';b.className='richQ';b.dataset.c=v;b.title='換成這個顏色';b.style.cssText='width:20px;height:20px;min-width:0;padding:0;border-radius:50%;background:'+v;b.onclick=()=>go({col:v});return b;});
    bx.append(nm,...Q,col,sz,wt,ft,cl);
    const sync_=()=>{const h=has(),r=cur();nm.textContent=h?'選到的字：「'+String(c.text).slice(SEL.a,SEL.b).replace(/\n/g,' ')+'」':'在上面選幾個字，可以單獨換顏色、大小';for(const e of[...Q,col,sz,wt,ft,cl])e.style.display=h?'':'none';if(h){col.value=/^#[0-9a-f]{6}$/i.test(r.col)?r.col:'#ffffff';if(![...sz.options].some(o=>+o.value===r.sc))sz.append(new Option(r.sc+'%',r.sc));sz.value=r.sc;wt.value=r.w;ft.value=r.f;}};
    const rd=()=>{if(document.activeElement!==ta)return;SEL={id:c.id,a:ta.selectionStart,b:ta.selectionEnd};sync_();};for(const e of['select','keyup','mouseup','input'])ta.addEventListener(e,rd);ta.addEventListener('pointerup',()=>setTimeout(rd));
    ta.after(bx);sync_();return r0;};
  document.addEventListener('selectionchange',()=>{const t=document.activeElement;if(t&&t.id==='pText')t.dispatchEvent(new Event('select'));});
  reg('text.range','字幕裡單獨改幾個字的顏色、大小、粗細、字型','clip, find（要改的字，全部符合的都改）或 from, to（第幾個字，從 0）, color, size（跟其他字比的 %，40-400）, weight（400／700／900）, font（字型名稱）, clear（true＝還原）',a=>{const c=cmdClip(a);if(c.kind!=='text')throw new Error('請選一段字幕');const t=String(c.text),L=[];if(a.find!=null){const f=String(a.find);if(!f)throw new Error('find 要給字');for(let i=t.indexOf(f);i>=0;i=t.indexOf(f,i+f.length))L.push([i,i+f.length]);if(!L.length)throw new Error('這句字幕裡沒有「'+f+'」');}else L.push([+a.from||0,a.to!=null?+a.to:t.length]);
    const v={};if(a.clear)v.clear=true;if(a.color!=null){v.col=hexOk(a.color,null);if(!v.col)throw new Error('顏色要寫成 #rrggbb');}if(a.size!=null)v.sc=Math.round(numv(a.size,40,400,100));if(a.weight!=null)v.w=String(a.weight);if(a.font!=null){const f=FONTS.find(x=>x[0]===a.font||x[1]===a.font);if(!f)throw new Error('沒有這個字型');v.f=f[1];}if(!Object.keys(v).length)throw new Error('要給 color、size、weight、font 或 clear');for(const[x,y]of L)set(c,x,y,v);P._lbl='單獨改幾個字';commit();return{nocommit:true,result:{changed:L.length,rich:c.rich||[]}};});
  return{draw,size,runs,set,fit,shift};
})();

/* v423 精簡介面（跟 PS v419–v421、AI v422 同一套，共用做法在 shared/compact.js；對照 RA 桌面上的 Premiere）：
   - 上方選單 prMenus()：檔案、編輯、剪輯、序列、標記、圖形、檢視、視窗、AI。功能只有一份：id() 按原本有 id 的按鈕（搬進看不見的 #menuBox，事件不變），pb() 按屬性面板裡的按鈕，press() 送快捷鍵。
   - 播放鍵搬到預覽下面（#xport），時間軸上面一列圖示：剪輯工具疊成 5 格、字幕、形狀、靠攏、切開、轉場、特效、序列分頁、縮放。
   - 屬性面板 tidy()：重排原本的列（不是另一份）：每種片段只打開最常用的段落，少用的收在「更多…設定」，片段名稱旁 ⋯ 放複製屬性、換素材、標籤。
   - 直式工作區照 RA 的排法：左邊素材和屬性、中間時間軸、右邊整條直的預覽（版面在 pr.css 最下面）。
   新功能：動作放進 prMenus()，數值放進對的段落；不要再往時間軸上面加文字按鈕。 */
function prMenus(C,before,A){
  const err=e=>toast((e&&e.message)||String(e)),byI=i=>document.getElementById(i),c=()=>sel(),k=()=>{const x=c();return!x?'':x.kind==='text'?'text':x.kind==='nest'?'nest':(mediaOf(x)||{}).kind||'';};
  const no=(ok,why)=>ok?{}:{on:false,why},N1=()=>no(!!c(),'先點時間軸上的一段'),NV=()=>no(/video|image|nest/.test(k()),'先點一段影片或圖片'),NM=()=>no(k()==='video','先點一段影片'),NT=()=>no(P.clips.length,'時間軸上還沒有片段'),NIO=()=>no(!!P.io,'先用 I、O 設入點和出點');
  const id=(n,i,key,o)=>Object.assign({n,k:key,on:!!byI(i),f:()=>byI(i).click()},o||{});
  const find=t=>t[0]==='#'?$('#props').querySelector(t):[...$('#props').querySelectorAll('button')].find(b=>(b._t||b.textContent).trim().startsWith(t));
  const pb=(n,t,why,key)=>{const b=find(t);return{n,k:key,on:!!b&&!b.disabled,why:why||'選到的這段用不到',f:()=>{const x=find(t);if(x)x.click();}};};
  const press=(key,m,code)=>{m=m||'';if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key,code:code||(/^[a-z]$/i.test(key)?'Key'+key.toUpperCase():key),ctrlKey:m.includes('c'),shiftKey:m.includes('s'),altKey:m.includes('a'),bubbles:true,cancelable:true}));};
  const key=(n,q,m,s,o,code)=>Object.assign({n,k:s,f:()=>press(q,m,code)},o||{});
  const cmd=(n,q,a,s,o)=>Object.assign({n,k:s,f:()=>{try{const r=raby.run(q,typeof a==='function'?a():a||{});if(r&&r.catch)r.catch(err);}catch(e){err(e);}}},o||{});
  const sec=(n,t,o,s)=>Object.assign({n,k:s,f:()=>A.show(t)},o||{}),on=i=>!!byI(i)&&byI(i).classList.contains('on');
  const audio=()=>no(/video|audio/.test(k()),'先點一段有聲音的片段');
  const defs={
    檔案:()=>[id('匯入素材…','bImport','Ctrl+I'),{n:'錄影（鏡頭、螢幕、提詞機）…',f:()=>prRec.ui()},'-',id('開啟專案…','bLoad','Ctrl+O'),id('儲存專案','bSave','Ctrl+S'),'-',{n:'匯入',sub:[id('字幕檔（SRT、VTT、ASS）…','bSrtIn'),id('Premiere／DaVinci 專案…','bXml'),id('Final Cut 專案…','bFcpx')]},{n:'匯出',sub:A.exports()}],
    編輯:()=>[id('復原','bUndo','Ctrl+Z'),id('重做','bRedo','Ctrl+Shift+Z'),id('步驟記錄','bHist','F9'),'-',key('剪下','x','c','Ctrl+X',N1()),key('拷貝','c','c','Ctrl+C',N1()),key('貼上','v','c','Ctrl+V',no(!!window.__clipBoard,'還沒有拷貝片段')),key('貼上插入（後面往後推）','v','cs','Ctrl+Shift+V',no(!!window.__clipBoard,'還沒有拷貝片段')),id('原地複製一份','bDup','Alt+拖曳',N1()),'-',pb('拷貝屬性','複製屬性','先點時間軸上的一段','Ctrl+Alt+C'),pb('貼上屬性…','貼上屬性','先拷貝另一段的屬性，再點要貼的片段','Ctrl+Alt+V'),{n:'我的效果…',f:()=>prLook.open()},'-',id('清除','bDel','Delete',N1()),id('波紋刪除（後面補上）','bRipple','Shift+Delete',N1()),'-',{n:'圖片預設長度…',f:async()=>{const v=await rabyAsk('圖片放到時間軸預設幾秒？',String(prBinSel.still()));if(v==null)return;try{CMDS['media.stillDuration'].run({sec:v});toast('之後放進來的圖片都是 '+prBinSel.still()+' 秒');}catch(e){toast(e.message);}}},'-',key('全選','a','c','Ctrl+A',NT()),key('取消全選','Escape','','Esc',N1()),'-',{n:'標籤',on:!!c(),why:'先點時間軸上的一段',sub:c()?['紅','橘','黃','綠','青','藍','紫','粉紅'].map(x=>cmd(x+'色','clip.label',{color:x})).concat('-',cmd('拿掉標籤','clip.label',{color:''})):[]}],
    剪輯:()=>[key('剪接點拉到播放頭','e','','E',NT()),key('分開／接回影音','l','c','Ctrl+L',N1()),cmd('接回切開的地方','clip.join',{},'',N1()),'-',pb('速度／長度…','速度／長度','先點時間軸上的一段','Ctrl+R'),cmd('慢動作補格（放慢也順）','clip.smoothSlow',()=>({on:!c().slow}),'',Object.assign({ck:!!(c()&&c().slow)},NM())),cmd('把跳接接順（口播剪掉一段的地方）','clip.morphCuts',{},'',NT()),cmd('口播剪接點自動推近','clip.punchIn',{},'',NT()),cmd('倒著播放','clip.reverse',()=>({on:!c().rev}),'',Object.assign({ck:!!(c()&&c().rev)},audio())),sec('變速曲線','時間',NM()),id('定格（停住這一格）','bFreeze','Shift+F',NM()),pb('自動切場景','#bScene','先點一段影片'),'-',
      {n:'影像',sub:[pb('自動置中（跟著主體）','自動置中','先點一段影片'),pb('穩定畫面（防手震）','穩定畫面','先點一段影片'),pb('跟著影片裡的東西動','跟著影片裡的東西動','先點疊在影片上面的貼圖、文字或圖片'),cmd('遮住臉、車牌（馬賽克）','clip.hideArea',{},'',no(/video|image/.test(k())&&c()&&!isAdjClip(c()),'先點一段影片或圖片')),'-',sec('遮罩','遮罩',NV()),sec('放進字裡（軌道遮罩）','軌道遮罩',NV()),sec('去背（綠幕、黑底、白底）','綠幕',NV()),sec('貼到手機螢幕、看板…','貼到四個角',NV()),sec('關鍵影格動畫','動畫',no(c()&&k()!=='audio','先點一段影片、圖片或字幕')),'-',id('分割畫面…','bSplitLay','',NT())]},
      {n:'聲音',sub:[{n:'音效庫（咻、叮、撞擊…）',f:()=>prSfx.ui()},cmd('轉場自動配音效','sfx.transitions',{},'',NT()),'-',sec('變聲、空間感','聲音',audio()),sec('降噪、聲音效果','聲音',audio()),pb('去掉沒講話的空白…','去掉沒講話的空白','先點一段有聲音的片段'),pb('用聲音對齊','用聲音對齊','先點一段有聲音的片段'),'-',pb('分開影像和聲音','分開影像和聲音','先點一段有聲音的影片'),pb('接回影像和聲音','接回影像和聲音','這段沒有分開過'),pb('聲音先進（J 剪接）…','J 剪接','先點接在另一段後面的影片'),pb('聲音延後（L 剪接）…','L 剪接','先點接在另一段後面的影片'),'-',pb('音樂自動配長度…','#bRemix','先點一段音樂'),{n:'拍點（剪接會吸住）',on:!!prBeat.music(),why:'先放一首音樂到時間軸',sub:prBeat.menu()},id('畫面照音樂節拍排','bBeat','',NT())]},'-',
      pb('換成別的素材…','換成別的素材','先點一段影片、圖片或聲音'),pb('打開原始素材（對應畫面）','對應畫面','先點一段影片、圖片或聲音','Shift+T'),'-',key('啟用','e','s','Shift+E',Object.assign({ck:!!c()&&!c().off},N1())),key('群組','g','c','Ctrl+G',no(document.querySelectorAll('.clip.multi').length>1,'先選兩段以上（Shift 點，或在空白處拖框）')),key('取消群組','g','cs','Ctrl+Shift+G',no(!!(c()&&c().grp),'選到的片段沒有群組')),pb('包成巢狀…','包成巢狀','先點一段影片或圖片','Ctrl+Alt+N'),id('多機位…','bMulti','',NT())],
    序列:()=>[id('新增序列…','seqAdd'),{n:'畫面大小',sub:[...$('#sSize').options].map(o=>({n:o.text,ck:$('#sSize').value===o.value,f:()=>{$('#sSize').value=o.value;$('#sSize').dispatchEvent(new Event('change'));buildProps();}}))},id('一鍵成片','bAuto','Ctrl+Alt+A',no(P.media.length,'先放素材進來')),'-',id('在播放頭切開','bSplit','Ctrl+K',NT()),key('所有軌道都切開','k','cs','Ctrl+Shift+K',NT()),'-',key('加預設轉場','d','c','Ctrl+D',NT()),id('轉場庫…','bTrans','',NT()),id('特效庫…','bFx','F',NT()),'-',key('挖空入點到出點',';','',';',NIO()),key('提取入點到出點',"'",'',"'",NIO()),id('空隙…','bGaps','',NT()),'-',{n:'影片 1 自動靠攏',k:'S',ck:magnetOn,f:()=>$('#bMagnet').click()},key('放大','=','','＝'),key('縮小','-','','－'),id('看全部','bFitTL','\\'),'-',cmd('新增影片軌','track.add',{kind:'video'}),cmd('新增聲音軌','track.add',{kind:'audio'}),cmd('刪掉空的軌道','tracks.removeEmpty')],
    標記:()=>[key('標記入點','i','','I'),key('標記出點','o','','O'),key('清除入點和出點','x','cs','Ctrl+Shift+X',NIO()),'-',id('加標記','bMarker','M'),key('下一個標記','m','s','Shift+M',no((P.markers||[]).length,'還沒有標記')),key('上一個標記','m','a','Alt+M',no((P.markers||[]).length,'還沒有標記')),id('標記清單…','bMarkers','Alt+Shift+M'),'-',id('變成 YouTube 章節','bChap','',no((P.markers||[]).length,'還沒有標記'))],
    圖形:()=>[id('字幕','bText'),{n:'標題文字：點畫面放',k:'T',f:()=>prSetTool('type')},id('AI 字幕…','bCap'),{n:'貼文稿變字幕…',f:()=>prScript.ui()},{n:'雙語字幕…',f:()=>prBi.ui()},{n:'照字剪片',f:()=>runCmd('view.textEdit',{})},'-',id('現成動畫…','bMotion'),id('圖卡（名字、進度條、倒數）…','bGfx'),id('形狀…','bShape'),id('貼圖…','bSticker'),id('片尾名單、跑馬燈…','bCred'),'-',id('調整圖層','bAdjL','',NT())],
    檢視:()=>[{n:'全螢幕看片',k:'`',f:()=>prPlus.full()},{n:'循環播放',k:'Ctrl+Alt+L',ck:!!P.loop,f:()=>prPlus.loopOn()},'-',cmd('片段上顯示畫面','view.filmstrip',{},'',{ck:!!(window.prFilm&&prFilm.on)}),id('參考線、安全範圍…','bGuides','',{ck:on('bGuides')}),id('示波器','bScopes','',{ck:on('bScopes')}),id('調色前後對照','bCompare','',{ck:on('bCompare')}),id('看片版字樣（時間碼、浮水印）…','bBurn','',{ck:on('bBurn')}),'-',{n:'素材用大縮圖',ck:binView==='grid',f:()=>$('#bBinView').click()},{n:'顯示文字說明',ck:C.text.get(),f:()=>{C.text.set(!C.text.get());buildProps();if(window.rabyTopFit)rabyTopFit();}},'-',id('快捷鍵','bHelp')],
    視窗:()=>[{n:'工作區',sub:[...WS.map(([w,n])=>({n,ck:curWs===w,f:()=>setWs(w)})),'-',...rabyDock.wsItems()]},rabyDock.floatItem(),'-',sec('畫面','畫面',NV()),sec('時間','時間',N1()),sec('聲音','聲音',audio()),sec('調色','調色',NV()),sec('特效','特效',NV()),'-',id('標記清單','bMarkers','Alt+Shift+M'),id('錄旁白…','bVO'),id('步驟記錄','bHist','F9',{ck:on('bHist')}),'-',{n:'藏起左右面板',k:'Tab',ck:document.body.classList.contains('noPanels'),f:()=>A.panels()}],
    AI:()=>[{n:'打字叫 AI 剪',k:'/',ck:$('#top').classList.contains('aiOn'),f:A.ai},id('AI 字幕…','bCap'),id('連接 AI…','bAI')]};
  const B=C.bar(['檔案','編輯','剪輯','序列','標記','圖形','檢視','視窗','AI'].map(n=>[n,defs[n]]),{before});
  /* v576 時間軸右鍵選單：項目都從上面的選單拿（同一份功能），只是照點到的東西挑幾個 */
  const all=()=>[...defs.編輯(),...defs.剪輯(),...defs.序列()].flatMap(x=>x&&Array.isArray(x.sub)?[x,...x.sub]:[x]),pickM=(...n)=>{const A=all();return n.map(x=>x==='-'?x:typeof x==='object'?x:A.find(q=>q&&q.n&&q.n.startsWith(x))).filter(Boolean);};
  window.prCtx={bar:B,
    clip:(x,y)=>{const t=k(),snd=/video|audio/.test(t);B.at(pickM('剪下','拷貝','貼上插入','清除','波紋刪除','-','在播放頭切開','接回切開',t!=='text'&&'速度／長度',t==='video'&&'定格','-',...(t==='text'?[]:['換成別的素材','打開原始素材']),t==='video'&&'分開／接回影音',snd&&{n:'音量（dB）…',k:'G',f:()=>prGainAsk()},snd&&'去掉沒講話的空白',t==='audio'&&'拍點',t==='video'&&'用聲音對齊',t==='nest'&&{n:'打開巢狀',f:()=>nestOpen(P.sel)},/video|image/.test(t)&&'包成巢狀',/video|image/.test(t)&&{n:'縮放成剛好放滿畫面',f:()=>{const c=sel();Object.assign(c,{x:0,y:0,scale:1,rot:0,fit:'cover'});P._lbl='放滿畫面';commit();buildProps();}},/video|image/.test(t)&&{n:'整張看得到（留邊）',f:()=>{const c=sel();Object.assign(c,{x:0,y:0,scale:1,rot:0,fit:'contain'});P._lbl='整張看得到';commit();buildProps();}},'-','拷貝屬性','貼上屬性','-','啟用','群組','取消群組','標籤'),x,y);},
    gap:(x,y,g)=>B.at([g&&{n:'補上這個空隙',k:'Delete',f:()=>{P.gap=g;prGapClose(g);}},...pickM('貼上','貼上插入'),'-',...pickM('全選','新增影片軌','新增聲音軌','刪掉空的軌道','看全部')],x,y),
    head:(x,y,t)=>B.at([{n:'改軌道名字…',f:async()=>{const v=await rabyAsk('軌道名字',t.name);if(v==null)return;const n=v.trim().slice(0,20);if(n&&n!==t.name){t.name=n;P._lbl='改軌道名字';window.__tlForce=true;commit();}}},'-',...pickM('新增影片軌','新增聲音軌'),{n:'刪掉這條軌道',on:t.kind!=='t'&&t.id!=='V1'&&t.id!=='A1',why:'這是主要軌道，不能刪',f:async()=>{const n=P.clips.filter(c=>c.track===t.id).length;if(t.lock)return toast('這條軌道鎖住了');if(n&&!await rabyConfirm('「'+t.name+'」上面有 '+n+' 段，要一起刪掉嗎？'))return;P.clips=P.clips.filter(c=>c.track!==t.id);P.sel=null;try{removeTrack(t.id);P._lbl='刪掉軌道';window.__tlForce=true;commit();}catch(e){err(e);}}},...pickM('刪掉空的軌道')],x,y),
    tr:(x,y,cp)=>B.at([{n:'換成別的轉場…',f:()=>{P.sel=cp.id;markSel();buildProps();openTransDlg();}},{n:'長度…',f:async()=>{const v=await rabyAsk('轉場幾秒？（0.1 到 5）',String(cp.tr.d));if(v==null)return;const n=parseFloat(v);if(!(n>=.1&&n<=5))return toast('請填 0.1 到 5');cp.tr={...cp.tr,d:n};P._lbl='轉場長度';commit();buildProps();}},{n:'放在哪裡',sub:[[.5,'跨在接點中間'],[0,'從接點開始'],[1,'到接點結束']].map(([o,n])=>({n,ck:Math.abs(trO(cp)-o)<.01,on:cp.kind!=='nest',f:()=>{cp.tr={...cp.tr,o};P._lbl='轉場位置';window.__tlForce=true;commit();buildProps();}}))},{n:'用在影片 1 全部接縫',f:()=>{try{runCmd('clip.transitionAll',{type:cp.tr.type,dur:Math.min(2,Math.max(.2,cp.tr.d))});P._lbl='全部接縫加轉場';commit();}catch(e){err(e);}}},'-',{n:'拿掉轉場',k:'Delete',f:()=>prTrDel(cp)}],x,y)};
  return B;
}
(function(){const C=window.rabyCompact;if(!C)return;
  Object.assign(C.icons,{capt:'M3 4.500h14v11H3zM5.500 12.500h5M12 12.500h2.500M5.500 9.800h2M9 9.800h5.500',watch:'M10 5.500a5.500 5.500 0 100 11 5.500 5.500 0 000-11zM10 8.500V11l1.700 1.200M8.500 3.200h3',motion:'M7 5h10v10H7zM10.700 7.800v4.400l3.500-2.200zM2.800 7.300H5M1.800 10H5M2.800 12.700H5',tSel:'M6 3.5l9 7-4.200.6 2.400 4.400-1.900 1-2.300-4.500L6 15z',tFwd:'M3.500 5.500h3M3.500 10h3M3.500 14.500h3M9 10h7.500M13 6.500l3.500 3.500-3.500 3.500',tRip:'M10 4v12M3.500 10H8M5.500 8l-2 2 2 2M12 10h4.500M14.500 8l2 2-2 2M12.500 4H10v12h2.500',tRoll:'M10 3.500v13M3.500 10H8M5.500 8l-2 2 2 2M12 10h4.500M14.500 8l2 2-2 2',tRate:'M4 4v12M16 4v12M6.500 10h7M8.500 8l-2 2 2 2M11.500 8l2 2-2 2',tRaz:'M4.500 12.500l8-8 3 3-8 8h-3zM10.200 6.800l3 3',tSlip:'M5.500 4H3.500v12h2M14.500 4h2v12h-2M6.500 10h7M8.500 8l-2 2 2 2M11.500 8l2 2-2 2',tSlide:'M7 5.500h6v9H7zM5 8l-2 2 2 2M15 8l2 2-2 2',
    magnet:'M5 4v6a5 5 0 0010 0V4h-3v6a2 2 0 01-4 0V4zM5 7h3M12 7h3',cut:'M10 3v14M3.500 6.500h4v7h-4M16.500 6.500h-4v7h4',trans:'<path d="M3.500 5h13v10h-13z"/><path fill="currentColor" fill-opacity=".45" d="M3.500 5l13 10h-13z"/>',mark:'M6 4h8v8l-4 4-4-4z',play:'<path fill="currentColor" d="M6.500 4.500v11l9-5.500z"/>',stop:'<path fill="currentColor" d="M6 5h2.800v10H6zM11.200 5H14v10h-2.800z"/>',toS:'M5.500 5v10M14.500 5.500L8.500 10l6 4.500z',toE:'M14.500 5v10M5.500 5.500l6 4.500-6 4.500z',stB:'M13 5.500L7 10l6 4.500z',stF:'M7 5.500l6 4.500-6 4.500z',inP:'M12 4c-2 0-2 1-2 2.500S9.500 9.500 8 10c1.500.5 2 2 2 3.500S10 16 12 16',outP:'M8 4c2 0 2 1 2 2.500s.5 3 2 3.500c-1.500.5-2 2-2 3.500S10 16 8 16',lift:'M3.500 13h4v3h-4zM12.500 13h4v3h-4zM10 11V4M7.800 6.200L10 4l2.200 2.200',extr:'M3.500 13h4.500v3H3.500zM12 13h4.500v3H12zM10 11V4M7.800 6.200L10 4l2.200 2.200M8.500 14.500h3',cam:'M3.500 6.500h3l1.200-2h4.600l1.200 2h3v9h-13zM10 8.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z',eyeX:'M2.800 10S5.400 5.400 10 5.400 17.200 10 17.200 10 14.600 14.600 10 14.600 2.800 10 2.800 10zM4 16L16 4',grid:'M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z',mic:'M10 3.500a2 2 0 00-2 2v4a2 2 0 004 0v-4a2 2 0 00-2-2zM5.500 9.500a4.500 4.500 0 009 0M10 14v2.500'});
  const css=document.createElement('style');css.textContent='.cHide{display:none!important}#aiCmd,#aiCmdGo{display:none}#top.aiOn #aiCmd,#top.aiOn #aiCmdGo{display:inline-block}#ioXbar{display:none!important}'
    +'.psec>h4.cmpH::after{display:none}.psec>h4.cmpH{letter-spacing:0}#props{padding:8px 12px}#props .ptl{order:-99;display:flex;align-items:center;gap:6px;font-weight:600;font-size:13px;padding:2px 0 6px}#props .ptl span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'#props .row{margin:4px 0;flex-wrap:nowrap}#props .row.wrap{flex-wrap:wrap}#props .row>label:first-child{width:60px;white-space:nowrap;font-size:12.5px}#props .row>label:first-child:empty{display:none}#props select{min-width:0;max-width:100%}#props .row>select{flex:1 1 60px}#props .psec{border:0}#props .fHide{display:none!important}body:not(.showTxt) #props .fTip{display:none}body:not(.showTxt) #props .psec .hint:not(.cmpS):not(.keep){display:none}'
    +'.cmpAdvB{border:0!important;background:none!important;box-shadow:none!important;color:var(--mut)!important;font-size:12px;padding:5px 0!important;text-align:left;width:100%}.cmpAdvB:hover{color:var(--tx)!important}#props .cmpNum input{width:38px}'
    +'#tlHead .tg{border:0!important;background:none!important;box-shadow:none!important;padding:1px 2px;min-width:20px;opacity:.5;color:var(--mut);display:grid;place-items:center;font-weight:600}#tlHead .tg:hover{opacity:1}#tlHead .tg.on{color:var(--acc);opacity:1;background:none!important}#tlHead .tadd button{background:none;border-color:transparent;box-shadow:none;color:var(--mut)}#tlHead .tadd button:hover{color:var(--tx)}'
    +'body:not(.showTxt) .media .uc{display:none}@media (min-width:821px){#toast{bottom:390px}body[data-ws=vertical] #toast{bottom:40px}}#bin .ptitle .icB{width:26px;height:24px}#binTools{flex-wrap:nowrap!important}#binTools #binSort,#binTools #binNewF{display:none}#binHint{display:none}#bin.empty #binHint{display:block;border:0!important;text-align:center;padding:24px 14px!important}#seqBar .seqTab,#seqBar #seqAdd{border-color:transparent;box-shadow:none}#seqBar .seqTab:not([style*="--acc"]){background:transparent;color:var(--mut)}';document.head.append(css);
  const E=(t,c,x)=>{const b=el(t,c,x);if(t==='button')b.type='button';return b;},isText=()=>{const c=sel();return c&&c.kind==='text';};
  const top=$('#top'),X=$('#xport'),bar=$('#bar'),byI=i=>document.getElementById(i);
  const A={
    exports:()=>[{n:'影片…',k:'Ctrl+M',f:()=>$('#bExport').click()},{n:'匯出前檢查…',f:()=>prCheck.open()},'-',{n:'只匯出聲音…',f:()=>byI('bAudOut').click()},{n:'畫面圖片、分鏡表…',k:'Ctrl+Shift+E',f:()=>$('#bShot').click()},{n:'匯出佇列…',f:()=>byI('bQueue').click()},'-',{n:'字幕檔 SRT',f:()=>$('#bSrtOut').click()},{n:'Premiere／DaVinci 專案（XML）…',f:()=>byI('bXml').click()},{n:'Final Cut 專案…',f:()=>byI('bFcpx').click()},{n:'剪映專業版草稿…',f:()=>byI('bJy').click()}],
    ai:()=>{const on=top.classList.toggle('aiOn');if(on)$('#aiCmd').focus();if(window.rabyTopFit)rabyTopFit();},
    panels:v=>{document.body.classList.toggle('noPanels',v);dispatchEvent(new Event('resize'));requestAnimationFrame(()=>{fitCv();buildTL();});},
    show:t=>{if(document.body.classList.contains('noPanels'))A.panels(false);const h=C.open($('#props'),t);if(h)h.scrollIntoView({block:'start'});else toast(sel()?'選到的這段沒有「'+t+'」可以調':'先點時間軸上的一段');}};
  /* 看不見的盒子：還留著位置，貼圖、錄旁白這些小面板才知道要在哪裡打開；原本「看得到才會動」的快捷鍵也照常 */
  const box=E('div','');box.id='menuBox';document.body.append(box);
  /* 上方：選單｜復原重做、工作區、一鍵成片、匯出 */
  const mb=prMenus(C,$('#wsTabs'),A);C.icon($('#bUndo'),'undo');C.icon($('#bRedo'),'redo');const g=E('span','grow');g.style.alignSelf='stretch';mb.buttons[mb.buttons.length-1].after(g);g.after($('#aiCmd'),$('#aiCmdGo'),$('#bUndo'),$('#bRedo'),$('#wsTabs'),$('#bAuto'),$('#bExport'));
  $('#bAuto').classList.remove('pri');$('#bExport').classList.add('pri');$('#bExport').childNodes[0].textContent='匯出';['wsTabs','bAuto','bExport','bUndo','bRedo'].forEach(i=>byI(i).dataset.keep='1');
  const lab=$('#sSize').closest('label');box.append(lab);top.querySelectorAll('.sep').forEach(s=>s.remove());
  const MB=['bImport','bBeat','bLoad','bSave','bHist','bAI','bHelp','bSrtIn','bSrtOut','bCap','bXml','bFcpx','bJy'],stow=()=>MB.forEach(i=>{const e=byI(i);if(e&&e.parentNode!==box)box.append(e);});stow();let tk=0;new MutationObserver(()=>{if(!tk&&MB.some(i=>{const e=byI(i);return e&&e.parentNode===top;}))tk=setTimeout(()=>{tk=0;stow();},0);}).observe(top,{childList:true});
  /* 預覽下面的播放列 */
  const press=(key,m)=>{if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key,code:/^[a-z]$/.test(key)?'Key'+key.toUpperCase():key,bubbles:true,cancelable:true}));};
  const ib=(t,ic,tip,f)=>{const b=E('button','',t);b.title=tip;C.icon(b,ic);b.onclick=f;return b;};
  const L=E('div','xL'),M=E('div','xC'),R=E('div','xR');L.append($('#tc'));
  const name=(i,t,ic)=>{const b=byI(i);b.childNodes[0].textContent=t;C.icon(b,ic);return b;};
  $('#bStart').title='Home';$('#bEnd').title='End';$('#bMarker').title='M';$('#bShot').title='匯出這一格、分鏡表（Ctrl+Shift+E）';
  M.append(name('bMarker','加標記','mark'),ib('標記入點','inP','I',()=>press('i')),ib('標記出點','outP','O',()=>press('o')),name('bStart','到開頭','toS'),ib('前一格','stB','←',()=>press('ArrowLeft')));
  const pl=$('#bPlay');pl.classList.remove('pri');pl.classList.add('icB');pl.title='播放／暫停（空白鍵）';const pic=()=>{if(pl.firstElementChild&&pl.firstElementChild.tagName==='svg')return;const p=pl.textContent.trim().startsWith('暫停');pl.setAttribute('aria-label',p?'暫停':'播放');pl.innerHTML=C.svg(p?'stop':'play',20);};new MutationObserver(pic).observe(pl,{childList:true});pic();
  M.append(pl,ib('後一格','stF','→',()=>press('ArrowRight')),name('bEnd','到結尾','toE'),ib('挖空入點到出點','lift','挖空：拿掉入點到出點，留空白（;）',()=>P.io?press(';'):toast('先用 I、O 設入點和出點')),ib('提取入點到出點','extr',"提取：拿掉入點到出點，後面補上（'）",()=>P.io?press("'"):toast('先用 I、O 設入點和出點')),name('bShot','截圖','cam'));
  X.append(L,M,R);
  /* 時間軸上面一列 */
  const T={sel:'tSel',fwd:'tFwd',ripple:'tRip',roll:'tRoll',rate:'tRate',razor:'tRaz',slip:'tSlip',slide:'tSlide',type:'type'},ET=$('#etools');ET.title='';ET.querySelectorAll('button').forEach(b=>{const n=b.textContent,k=/（([A-Z])）$/.exec(b.title);if(!b.title.startsWith(n))b.title=n+(k?'（'+k[1]+'）：':'：')+b.title.replace(/（[A-Z]）$/,'');b.setAttribute('aria-label',n);b.innerHTML=C.svg(T[b.dataset.t]||'dots');b.append(E('span','',n));if(k)b.append(E('span','kb',k[1]));});
  const tl=C.tools({box:ET,side:'down',current:()=>P.etool||'sel',set:t=>window.prSetTool(t),groups:[['sel'],['fwd'],['ripple','roll','rate'],['razor'],['slip','slide'],['type']]});let lt=P.etool;new MutationObserver(()=>{if(P.etool!==lt){lt=P.etool;tl.sync();}}).observe(ET,{subtree:true,attributes:true,attributeFilter:['class']});
  const mg=$('#bMagnet'),mgT='影片 1 自動靠攏（S）：不留空隙，刪掉或縮短片段後面會自動補上',mgi=()=>{if(mg.firstElementChild&&mg.firstElementChild.tagName==='svg')return;mg.classList.add('icB');mg.innerHTML=C.svg('magnet');mg.title=mgT;};mg.setAttribute('aria-label','自動靠攏');new MutationObserver(mgi).observe(mg,{childList:true});mgi();
  $('#bText').title='加一句字幕（放在下面，一次一句）；要放標題用文字工具（T）';$('#bSplit').title='在播放頭切開（Ctrl+K）';$('#bFx').title='F';$('#bTrans').title='轉場庫：選一段再按＝換這段前面的轉場；沒選＝全部接縫一起加';
  const sp=()=>E('span','sep');const z=$('#zoom').closest('label'),SB=byI('seqBar');const keep=[ET,name('bText','字幕','capt'),name('bMotion','動畫','motion'),name('bShape','形狀','shape'),sp(),mg,name('bSplit','切開','cut'),name('bTrans','轉場','trans'),name('bFx','特效','fx'),name('bVO','錄旁白','mic'),sp(),SB,z,$('#bFitTL')];$('#bVO').title='錄旁白：從播放頭開始邊播邊錄';
  [...bar.children].forEach(e=>{if(!keep.includes(e)&&e.id)box.append(e);else if(!keep.includes(e))e.remove();});bar.append(...keep);$('#bFitTL').childNodes[0].textContent='全部';
  /* 素材庫：匯入、大縮圖、⋯ */
  {const t=document.querySelector('#binPane .ptitle'),im=ib('匯入素材','add','Ctrl+I',()=>$('#bImport').click()),d=E('button','','更多');d.id='binMore';C.icon(d,'dots');$('#binCount').style.marginRight='auto';box.append($('#bBinView'));t.append(im,d);const p=C.mkPop();C.opener(d,p);
    d.addEventListener('click',()=>{p.textContent='';const it=(n,f,ck)=>{const b=E('button','');b.append(E('span','ck',ck?'✓':''),document.createTextNode(n));b.onclick=f;p.append(b);};it('新資料夾…',()=>$('#binNewF').click());p.append(E('hr',''));const s=$('#binSort');[...s.options].forEach(o=>it('照'+o.text+'排',()=>{s.value=o.value;s.dispatchEvent(new Event('change'));},s.value===o.value));p.append(E('hr',''));it('大縮圖',()=>$('#bBinView').click(),binView==='grid');},true);
    $('#binHint').innerHTML='把影片、圖片、音樂拖進來<br>或按上面的 ＋';const e=()=>$('#bin').classList.toggle('empty',!P.media.length),_bb=buildBin;buildBin=function(){const r=_bb.apply(this,arguments);e();return r;};e();}
  /* 軌道表頭：文字開關換成圖示 */
  const _bh=buildHead;buildHead=function(){const r=_bh.apply(this,arguments);document.querySelectorAll('#tlHead .tg').forEach(b=>{const x=b.textContent;b._x=x;if(x==='鎖')b.innerHTML=C.svg('lock',15);else if(x==='隱')b.innerHTML=C.svg(b.classList.contains('on')?'eyeX':'eye',16);else if(x==='靜')b.textContent='M';else if(x==='獨')b.textContent='S';});document.querySelectorAll('#tlHead .tadd button').forEach(b=>{b.textContent=b.textContent.replace('軌','');});return r;};
  /* 屬性面板 */
  let folds={};try{folds=JSON.parse(localStorage.getItem('raby_pr_folds')||'{}');}catch(e){}
  const lab1=r=>r&&r.classList&&r.classList.contains('row')&&r.firstElementChild?r.firstElementChild.textContent.trim():'';
  function fold(key,title,els,end){els=els.filter(e=>e&&e.isConnected);if(!els.length)return;const b=E('button','cmpAdvB'),set=v=>{els.forEach(e=>e.classList.toggle('fHide',!v));b.textContent=(v?'▾ ':'▸ ')+title;b.dataset.open=v?'1':'';};b.dataset.fold=key;{const ns=els.flatMap(e=>[...e.querySelectorAll('p,div')].filter(x=>!x.children.length&&x.textContent.trim().length>24&&!/#f|yellow|ffd/.test(x.getAttribute('style')||'')));ns.forEach(x=>x.classList.add('fTip'));if(ns.length)b.title=ns.map(x=>x.textContent.trim()).join(' ').slice(0,260);}
    const s=els[0].closest('.psec')||els[0].parentNode;if(end)s.append(...els);els[0].before(b);const F=document.createDocumentFragment();els.forEach(e=>F.append(e));b.after(F);
    b.onclick=()=>{const v=!b.dataset.open;folds[key]=v;try{localStorage.setItem('raby_pr_folds',JSON.stringify(folds));}catch(e){}set(v);};set(!!folds[key]);}
  function tidy(P0){const c=sel(),S=n=>[...P0.querySelectorAll('.psec')].find(s=>s.dataset.sec&&s.dataset.sec.startsWith(n)),hide=e=>{if(e)(e.closest('.row')||e).classList.add('cmpX');},btn=(t,s)=>[...(s||P0).querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t));
    P0.querySelectorAll('.psec').forEach(s=>{s.classList.remove('shut');const h=s.querySelector('h4');if(h&&/^點一下收/.test(h.title))h.title='';});
    if(!c){if(!P.selTrack){P0.querySelectorAll('.hint').forEach(h=>h.classList.add('keep'));const r=[...P0.querySelectorAll('.row')].find(x=>lab1(x)==='畫面');if(r){const s=$('#sSize').cloneNode(true);s.id='pSize';s.value=$('#sSize').value;s.onchange=()=>{$('#sSize').value=s.value;$('#sSize').dispatchEvent(new Event('change'));buildProps();};[...r.children].slice(1).forEach(x=>x.remove());r.append(s);}}return;}
    /* 名稱列＋⋯ */
    const old=P0.querySelector('h4.ptl'),t=E('div','ptl'),nm=c.kind==='text'?(isCap(c)?'字幕：':'文字：')+(c.text||'').split('\n')[0]:old?old.textContent:'片段';t.append(E('span','',nm),dots);t.title='';if(old)old.replaceWith(t);else P0.prepend(t);
    hide(P0.querySelector('.paRow'));P0.querySelectorAll('.labRow').forEach(hide);['#bNest','#bReplace','#bMatchF','#bSpeedDur','#bScene','#bRemix','#bSyncA','#bSilence','#bReframe','#bTrack'].forEach(q=>hide(P0.querySelector(q)));
    P0.querySelectorAll('.psec .row').forEach(r=>{if(r.querySelectorAll('button').length>1)r.classList.add('wrap');});
    const rowsIn=s=>s?[...s.children].filter(x=>x.classList.contains('row')):[],R=(s,n)=>rowsIn(s).find(r=>lab1(r)===n),nums=r=>{if(!r)return;r.querySelectorAll('input[type=range]').forEach(i=>{const v=i.parentNode.querySelector('.val');C.num(i,v);});};
    const join=(a,b,txt)=>{if(!a||!b)return;a.append(E('span','jl',txt));[...b.children].slice(1).forEach(x=>a.append(x));b.remove();};
    const rest=(s,keep)=>[...s.children].filter(x=>x.tagName!=='H4'&&!keep.includes(x)&&!x.classList.contains('cmpX')&&!x.classList.contains('cmpAdvB'));
    const v=S('畫面');if(v){const z=R(v,'縮放'),x=R(v,'左右位移'),y=R(v,'上下位移'),ro=R(v,'旋轉'),op=R(v,'不透明'),bl=R(v,'疊加方式'),ft=R(v,'填滿方式');[z,x,y,ro,op].forEach(nums);if(x){x.firstElementChild.textContent='位置';x.title='左右、上下';join(x,y,'');}
      if(op&&bl){const s=bl.querySelector('select');s.title='疊加方式';op.append(s);bl.remove();}if(ft)ft.firstElementChild.textContent='填滿';if(x&&z)z.before(x);
      const rs=btn('重設畫面',v),rr=rs&&rs.closest('.row');if(rr&&ro){rs.textContent='重設';rs.title='重設畫面：縮放、位置、旋轉、裁切都回到原本';ro.append(rs);rr.remove();}
      fold('v','更多畫面設定',rest(v,[x,z,ro,op,ft]),true);}
    const tm=S('時間');if(tm){const a=R(tm,'開始'),d=R(tm,'長度'),sp0=R(tm,'速度');[a,d].forEach(r=>r&&r.querySelectorAll('.hint').forEach(h=>h.remove()));join(a,d,'長度');const io=['進場','出場','淡入','淡出','和上一段之間'].map(n=>R(tm,n));if(io[4]){io[4].firstElementChild.textContent='轉場';}const tr=btn('從轉場庫挑',tm);hide(tr);io.forEach(nums);fold('t','更多時間設定',rest(tm,[a,sp0,R(tm,'變速曲線'),tm.querySelector('.vrEd'),c.speed<1||c.slow||c.vr&&prVr.min(c)<1?tm.querySelector('.slowBox'):null,...io]),true);}
    const au=S('聲音');if(au&&c.kind!=='text'){const vo=R(au,'音量');nums(vo);hide(btn('自動剪掉停頓',au));const dn=au.querySelector('.dnBox'),eq=au.querySelector('.eqBox');if(vo)au.querySelector('h4').after(vo);au.querySelectorAll('.lkBox button').forEach(hide);fold('a','更多聲音設定',rest(au,[vo,dn,eq]),true);}
    const co=S('調色');if(co){const k=[...co.children],at=x=>k.indexOf(x),q=s=>co.querySelector(s),lut=R(co,'LUT'),wheelT=k.find(e=>/^色輪（/.test(e.textContent)),cv=R(co,'曲線'),wr=btn('色輪曲線歸零',co),cp=btn('複製調色',co),rs=btn('重設調色',co),all=q('#bAutoColorAll');hide(all);if(rs&&rs.closest('.row')){const st=R(co,'一鍵風格');rs.textContent='重設';rs.title='重設調色';if(st)st.firstElementChild.textContent='風格';const o=rs.closest('.row'),ac=q('.acRow');if(ac){ac.append(rs);if(o!==ac&&!o.querySelector('button'))o.remove();}}
      const wl=wheelT?k.slice(at(wheelT),at(cv)>0?at(cv):at(wheelT)+2):[];fold('c1','創意：LUT、自然飽和度、銳利化',[lut,q('.vsBox')]);fold('c2','色輪和曲線',[...wl,cv,wr&&wr.closest('.row')]);fold('c3','只調某個顏色',[q('.hslBox'),q('.hqBox')]);fold('c5','色相曲線',[q('.hcBox')]);fold('c4','比對、複製調色',[q('.cmBox'),cp&&cp.closest('.row')]);}
    if(c.kind==='text'){const tx=S('字幕');if(tx){const ta=tx.querySelector('textarea'),ff=R(tx,'字型'),sz=R(tx,'大小'),cl=R(tx,'文字色'),st=R(tx,'描邊'),bg=R(tx,'底色'),x=R(tx,'左右位置'),y=R(tx,'上下位置');[sz,st,x,y].forEach(nums);if(sz&&cl)join(sz,cl,'');if(x&&y){x.firstElementChild.textContent='位置';x.title='左右、上下 %';join(x,y,'');}const tp=[...tx.children].find(e=>/^文字模板/.test(e.textContent.trim())),kr=tx.querySelector('.karaBox');if(ta)tx.querySelector('h4').after(ta);
      const qs=R(tx,'快速樣式'),all=btn('這個樣式套用到全部字幕',tx);const o=[ff,sz,st,bg,x].filter(Boolean);if(ta)ta.after(...[tx.querySelector('.richBox')].filter(Boolean),...o);fold('s1','文字模板和動畫',[tp]);fold('s2','逐字亮起（卡拉 OK）',[kr]);fold('s3','快速樣式、套到全部字幕',[qs,all&&all.closest('.row')]);}}
  }
  /* 正在打字時點段落標題：打完字會重畫面板，那一下點擊就不見了，所以按下去的當下先做 */
  {let sk=0;$('#props').addEventListener('pointerdown',e=>{const a=document.activeElement,h=e.target.closest('.cmpAdvB,h4.cmpH');if(!h||e.target.closest('.inf')||!a||a===e.target||!$('#props').contains(a)||!/^(INPUT|TEXTAREA)$/.test(a.tagName))return;sk=Date.now();h.onclick&&h.onclick(e);},true);$('#props').addEventListener('click',e=>{if(Date.now()-sk<600&&e.target.closest('.cmpAdvB,h4.cmpH')){e.stopPropagation();e.preventDefault();}sk=0;},true);}
  /* ⋯：這段片段的動作（跟選單、右邊原本的按鈕是同一份） */
  const dots=E('button','','這一段的更多動作');dots.id='pMore';C.icon(dots,'dots');{const p=C.mkPop();C.opener(dots,p);dots.addEventListener('click',()=>{p.textContent='';const f=t=>[...$('#props').querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t)),it=(n,t,k)=>{const b0=f(t);if(!b0)return;const b=E('button','',n);if(k)b.append(E('span','kk',k));if(b0.disabled){b.disabled=true;b.style.opacity=.4;}b.onclick=()=>b0.click();p.append(b);};
      it('速度／長度…','速度／長度','Ctrl+R');it('換成別的素材…','換成別的素材');it('打開原始素材','對應畫面','Shift+T');p.append(E('hr',''));it('拷貝屬性','複製屬性','Ctrl+Alt+C');it('我的效果…','我的效果…');it('貼上屬性…','貼上屬性','Ctrl+Alt+V');p.append(E('hr',''));it('包成巢狀…','包成巢狀','Ctrl+Alt+N');
      const lr=$('#props').querySelector('.labRow');if(lr){const w=E('div','');w.style.cssText='display:flex;gap:5px;padding:7px 10px;align-items:center';[...lr.querySelectorAll('button')].forEach(b=>{const n=b.cloneNode(true);n.style.cursor='pointer';n.onclick=()=>b.click();w.append(n);});p.append(E('hr',''),w);}},true);}
  const kind=()=>{const c=sel();return!c?(P.selTrack?'track':'none'):c.kind==='text'?'text':c.kind==='nest'?'nest':((mediaOf(c)||{}).kind==='image'&&/^(調整圖層|圖卡|片尾名單|形狀|動畫|標題)\.png$/.test(mediaOf(c).name))?'gfx':(mediaOf(c)||{}).kind||'none';};
  const _bp=buildProps;let dep=0;buildProps=function(){const P0=$('#props'),y=P0.scrollTop,k0=P0.dataset.k;dep++;let r;try{r=_bp.apply(this,arguments);}finally{dep--;}if(dep)return r;tidy(P0);const k=kind();
    C.sections(P0,{key:'raby_pr_secs',moreName:sel()&&sel().kind==='text'?'更多（遮罩）':'更多（遮罩、去背、貼到螢幕）',kind:()=>k+(curWs==='color'||curWs==='audio'?'@'+curWs:''),main:q=>{const w=q.split('@')[1];if(w==='color'&&/video|image|nest|gfx/.test(q))return['調色'];if(w==='audio'&&/video|audio/.test(q))return['聲音'];q=q.split('@')[0];return q==='text'?['字幕']:q==='audio'?['聲音','時間']:q==='none'?['專案']:q==='track'?['軌道','聲音','開關']:q==='gfx'?['圖卡','形狀','片尾','跑馬燈','調整','畫面']:['畫面'];},hide:()=>false,more:['遮罩','軌道遮罩','綠幕','貼到四個角']});
    const O=['畫面','聲音','時間','調色','特效','動畫'],pri=SEC_ORDER[curWs]||[];P0.querySelectorAll('.psec').forEach(s=>{const n=s.dataset.sec||'';const p=pri.findIndex(x=>n.startsWith(x)),i=O.findIndex(x=>n.startsWith(x));if(p>=0)s.style.order=p;else if(i>=0&&k!=='track')s.style.order=20+i+(k==='text'?20:0);else if(n.startsWith('字幕'))s.style.order=5;});
    const id=k+'|'+(P.sel||P.selTrack||'');P0.dataset.k=id;if(k0===id)P0.scrollTop=y;return r;};
  /* 快捷鍵：/ 打字叫 AI、Tab 藏面板 */
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)&&!/^(range|checkbox|color)$/.test(ae.type))||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();A.panels();}else if(e.key==='/'){e.preventDefault();e.stopImmediatePropagation();if(!top.classList.contains('aiOn'))A.ai();else $('#aiCmd').focus();}},true);
  $('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();top.classList.remove('aiOn');$('#aiCmd').blur();}});
  buildBin();buildProps();window.__tlForce=true;buildTL();requestAnimationFrame(fitCv);if(window.rabyTopFit)rabyTopFit();window.prCompact=A;
})();

/* v468 遮罩、特效、調色……的數值和顏色也能做動畫：c.ek={路徑:[{t（片段內秒數，跟 c.kf 一樣）,v（數字或 #rrggbb）,e}]}，換新陣列。
   路徑例：'fx.blur'（特效強度，用種類名）、'msk.0.x'、'f.br'、'f.cw.sh.2'、'hsl.red.1'、'key.tol'、'color'。快慢用這一格的 e，沒有就用 c.kfE（rabyEase，v528）。
   畫：draw() 前把每一段換成那一刻的值、畫完換回來（預覽、輸出、疊層預做都走這裡）；選取中停著的那段直接用面板上的值（拖滑桿立刻看得到）。
   存：commit 前值跟剛才寫進去的不一樣＝使用者改了 → 在播放頭記一格；存進復原記錄的一律是第一格的值。
   碼表跟動態（AE）一樣自動長：試撥滑桿看哪個值跟著變。沒有滑桿的（遮罩位置、色輪）在元素上寫 data-ek="路徑 路徑"、data-ekn="名稱"。 */
(function(){
  const HEX=/^#[0-9a-f]{6}$/i;
  const OK=/^(fx\.\w+|msk\.\d+\.(x|y|w|h|f|exp)|f\.(br|ct|sa|tp|tn|hi|sh|cw\.(sh|mid|hi)\.[012])|hsl\.\w+\.[012]|(lut|cm|mv)\.amt|hq\.(hr|soft|exp|con|sat|tp|tn|hue)|vib|shp|pan|key\.(tol|soft|spill|choke)|crop[LRTB]|radius|border|borderColor|strokeW|color|stroke|bg|kara\.col|gfx\.col2?|shp\.(fill|stroke|sw|w|h|r)|mg\.c\.\d+)$/;
  const DV={'f.br':100,'f.ct':100,'f.sa':100,radius:16,borderColor:'#ffffff','hq.hr':25,'hq.soft':40,'mv.amt':1,'lut.amt':100,'cm.amt':100},ZERO=/^(f\.(tp|tn|hi|sh|cw)|hsl\.|hq\.|vib$|shp$|pan$|crop|border$)/;
  const defOf=p=>p in DV?DV[p]:ZERO.test(p)?0:undefined;
  const get=(c,p)=>{if(p.startsWith('fx.')){const q=(c.fx||[]).find(f=>f.t===p.slice(3));return q?q.a:undefined;}
    const a=p.split('.');if(/^(lut|cm|hq|key|mv|kara|gfx|mg|msk)$/.test(a[0])&&!c[a[0]])return undefined;let o=c;for(const k of a){if(o==null)break;o=o[k];}return o==null||typeof o==='object'?(a[0]==='shp'&&a.length===1&&o!=null?undefined:defOf(p)):o;};
  const put=(c,p,v)=>{if(p.startsWith('fx.')){const id=p.slice(3);if(c.fx)c.fx=c.fx.map(f=>f.t===id?{...f,a:v}:f);return;}const a=p.split('.');if(a.length===1){c[p]=v;return;}if(c[a[0]]==null&&a[0]!=='hsl')return;
    const go=(o,i)=>{const n=Array.isArray(o)?o.slice():o==null?(/^[012]$/.test(a[i])?[0,0,0]:{}):{...o};n[a[i]]=i===a.length-1?v:go(n[a[i]],i+1);return n;};c[a[0]]=go(c[a[0]],1);};
  const paths=c=>c&&c.ek?Object.keys(c.ek):[];
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,u)=>{const p=rgb(a),q=rgb(b);return'#'+p.map((v,i)=>Math.round(v+(q[i]-v)*u).toString(16).padStart(2,'0')).join('');};
  const RND=/^(hsl|hq|f)\./;
  function at(c,p,lt){const K=c.ek[p],L=K[K.length-1];if(lt<=K[0].t)return K[0].v;if(lt>=L.t)return L.v;let i=0;while(i<K.length-2&&K[i+1].t<=lt)i++;const a=K[i],b=K[i+1];let u=(lt-a.t)/Math.max(1e-6,b.t-a.t);u=rabyEase.at(a.e||c.kfE,u);if(!/^msk\.\d+\.[xy]$/.test(p))u=clamp(u,0,1);/* 只有位置可以衝過頭，其他數值超出範圍會壞掉 */
    if(typeof a.v==='string')return mix(a.v,b.v,u);let d=b.v-a.v;const hue=/^f\.cw\.\w+\.0$/.test(p);if(hue)d=((d+540)%360)-180;let v=a.v+d*u;if(hue)v=(v+360)%360;return RND.test(p)?Math.round(v):Math.round(v*1000)/1000;}
  const tol=()=>.5/(P.fps||30);
  function key(c,p,v,lt,e){const K=(c.ek&&c.ek[p]||[]).slice(),i=K.findIndex(k=>Math.abs(k.t-lt)<=tol());const k={t:Math.round(lt*1000)/1000,v};if(e||i>=0&&K[i].e)k.e=e||K[i].e;if(i>=0)K[i]=k;else K.push(k);K.sort((a,b)=>a.t-b.t);c.ek={...(c.ek||{}),[p]:K};}
  function drop(c,p){const n={...c.ek};delete n[p];if(Object.keys(n).length)c.ek=n;else delete c.ek;}
  const evalAll=(c,lt)=>{for(const p of paths(c))if(get(c,p)!==undefined){const v=at(c,p,lt);if(get(c,p)!==v)put(c,p,v);}};
  const TOP=p=>p.split('.')[0];
  /* 換上那一刻的值，回傳還原用的函式（只記最上層那個欄位，裡面都是換新物件所以夠用） */
  function wear(c,lt){const keep={};for(const p of paths(c))keep[TOP(p)]=c[TOP(p)];const had=new Set(Object.keys(c));evalAll(c,lt);return()=>{for(const k in keep)if(had.has(k))c[k]=keep[k];else delete c[k];};}
  const base=c=>{for(const p of paths(c))if(get(c,p)!==undefined&&get(c,p)!==c.ek[p][0].v)put(c,p,c.ek[p][0].v);};
  /* 外面用：第一格的值（給預做的快取當鑰匙）、那一刻的樣子、時間平移和縮放 */
  window.prEk={base:c=>{if(!c.ek)return c;const n={...c};base(n);return n;},now:(c,t)=>{if(!c.ek)return c;const n={...c};evalAll(n,t-c.start);return n;},
    map:(ek,f)=>{if(!ek)return ek;const o={};for(const p in ek)o[p]=ek[p].map(k=>({...k,t:Math.round(f(k.t)*1000)/1000}));return o;},key,get,drop,at,
    times:c=>[...new Set(paths(c).flatMap(p=>c.ek[p].map(k=>k.t)))].sort((a,b)=>a-b),
    /* 遮罩刪掉第 i 個：後面的往前搬 */
    delMask(c,i){if(!c.ek)return;const o={};for(const p in c.ek){const m=/^msk\.(\d+)\.(.*)$/.exec(p);if(!m){o[p]=c.ek[p];continue;}const j=+m[1];if(j===i)continue;o['msk.'+(j>i?j-1:j)+'.'+m[2]]=c.ek[p];}if(Object.keys(o).length)c.ek=o;else delete c.ek;SY.delete(c);}};
  /* 選取的那段：值跟著播放頭走；其他段一律是第一格的值 */
  const SY=new WeakMap();let busy=false;
  addEventListener('pointerdown',e=>{if(e.target.closest&&(e.target.closest('#props,#pvBox')||e.target===cv))busy=true;},true);for(const k of['pointerup','pointercancel'])addEventListener(k,()=>{busy=false;},true);
  function sync1(c){if(!c.ek)return false;const live=c.id===P.sel,sg=live?(P.t-c.start).toFixed(4):'b',s=SY.get(c);if(s&&s.sg===sg&&s.ek===c.ek&&s.e===c.kfE)return false;if(live)evalAll(c,P.t-c.start);else base(c);const v={};for(const p of paths(c))v[p]=get(c,p);SY.set(c,{sg,ek:c.ek,e:c.kfE,v});return live;}
  function syncAll(){let ch=false;for(const c of P.clips)if(c.ek&&sync1(c))ch=true;return ch;}
  const _sy=sync;sync=function(){if(!busy&&syncAll())dirty=true;if(dirty&&!P.playing&&!exporting){dirty=false;later();}return _sy.apply(this,arguments);};
  let lt0=0,dirty=false;function later(){if(lt0)return;lt0=requestAnimationFrame(()=>{lt0=0;const c=sel();if(c)show(c);refreshProps();});}
  /* 畫 */
  let depth=0;const _d=draw;draw=function(){if(depth||!P.clips.some(c=>c.ek))return _d.apply(this,arguments);const un=[];depth++;try{for(const c of P.clips)if(c.ek&&!(c.id===P.sel&&!P.playing&&!exporting)&&P.t>=c.start-.5&&P.t<=c.start+c.dur+3)un.push(wear(c,P.t-c.start));return _d.apply(this,arguments);}finally{depth--;un.forEach(f=>f());prune();}};
  const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(!depth&&c&&c.ek&&!(c.id===P.sel&&!P.playing&&!exporting&&Math.abs(t-P.t)<1e-4))c=prEk.now(c,t);return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  /* 調色濾鏡每個數值都會做一個 SVG 濾鏡，動畫時會越積越多：超過 400 個就丟掉舊的（要用時會重做） */
  function prune(){for(const id of['prGradeDefs']){const s=document.getElementById(id);if(s&&s.children.length>400)for(let i=0;i<200;i++)s.firstChild.remove();}}
  /* 存：剪頭、切開時跟著內容平移 */
  const shift=(c,d)=>{c.ek=prEk.map(c.ek,t=>t-d);SY.delete(c);};
  const _c=commit;commit=function(){if(P.clips.some(c=>c.ek)){const prev=hist[hi]?new Map(hist[hi].clips.map(k=>[k.id,k])):new Map();
      for(const c of P.clips){if(!c.ek)continue;const s=SY.get(c),lt=clamp(P.t-c.start,0,c.dur);
        for(const p of paths(c)){const v=get(c,p),K=c.ek[p];if(v===undefined||!K.length||typeof v!==typeof K[0].v){drop(c,p);continue;}if(s&&s.v[p]!==undefined&&s.v[p]!==v)key(c,p,v,lt);}}
      for(const c of P.clips){if(!c.ek)continue;const o=prev.get(c.id);
        if(o&&o.ek&&c.start!==o.start){const trimL=hasSrc(c)?(Math.abs((c.in-o.in)-(c.start-o.start)*c.speed)<1e-3&&c.in!==o.in):(Math.abs((c.start+c.dur)-(o.start+o.dur))<1e-3&&c.dur!==o.dur);if(trimL)shift(c,c.start-o.start);}
        if(!o){const tw=P.clips.find(k=>k!==c&&k.ek===c.ek);if(tw&&(hasSrc(c)?(c.in!==tw.in&&Math.abs(c.in-(tw.in+(c.start-tw.start)*c.speed))<1e-3):Math.abs(c.start-(tw.start+tw.dur))<1e-3))shift(c,c.start-tw.start);}}
      for(const c of P.clips)if(c.ek){base(c);SY.delete(c);}}
    const r=_c.apply(this,arguments);syncAll();return r;};
  /* 介面：碼表 */
  const SEEN={},LB={msk:'遮罩'},K=window.rabyCompact;let ROWS=[],EX=[];
  function pname(c,p){const a=p.split('.');if(c&&c.ekn&&c.ekn[p])return c.ekn[p];if(SEEN[p])return SEEN[p];if(a[0]==='fx')return(EFX[a[1]]||{}).n||a[1];
    if(a[0]==='msk')return'遮罩 '+(+a[1]+1)+' '+({x:'左右',y:'上下',w:'寬',h:'高',f:'羽化',exp:'擴張'})[a[2]];
    if(a[1]==='cw')return({sh:'暗部',mid:'中間調',hi:'亮部'})[a[2]]+'色輪'+['色相','濃度','亮暗'][a[3]];return({'f.br':'亮度','f.ct':'對比','f.sa':'飽和度','f.tp':'色溫','f.tn':'色調','f.hi':'亮部','f.sh':'陰影',vib:'自然飽和度',pan:'左右聲道',shp:'銳利化',cropL:'裁掉左邊',cropR:'裁掉右邊',cropT:'裁掉上面',cropB:'裁掉下面',border:'外框粗細',borderColor:'外框顏色',radius:'圓角大小','lut.amt':'LUT 強度','cm.amt':'比對強度','mv.amt':'動態強度'})[p]||p;}
  const leaves=c=>{const m=new Map(),go=(o,p,d)=>{for(const k in o){if(k==='ek'||k==='kf'||k==='ekn'||k[0]==='_')continue;const v=o[k],q=p?p+'.'+k:k;if(typeof v==='number'||typeof v==='string'){if(OK.test(q))m.set(q,v);}else if(v&&typeof v==='object'&&d<4&&k!=='fx')go(v,q,d+1);}};go(c,'',0);for(const f of c.fx||[])m.set('fx.'+f.t,f.a);return m;};
  function quiet(c,fn){const keep=cpClip(c),lb=P._lbl,ok=draw.ok,f=[draw,commit,buildProps,buildTL,refreshProps,toast],no=()=>{};no.ok=ok;draw=commit=buildProps=buildTL=refreshProps=toast=no;
    try{return fn();}finally{[draw,commit,buildProps,buildTL,refreshProps,toast]=f;for(const k in c)if(!(k in keep))delete c[k];for(const k in keep)if(keep[k]===undefined&&!(k in c));else c[k]=keep[k];P._lbl=lb;}}
  const fire=(i,v)=>{i.value=v;i.dispatchEvent(new Event('input'));if(i.type==='color'&&i.onchange)i.dispatchEvent(new Event('change'));};
  function probe(c,i){const vl=i.parentElement&&i.parentElement.querySelector('.val'),t0=vl&&vl.textContent;const r=quiet(c,()=>{const a=leaves(c),v0=i.value,num=i.type==='range';let v1;if(num){const lo=+i.min,hi=+i.max,d=(hi-lo)*.13||1;v1=+v0+d<=hi?+v0+d:+v0-d;}else v1=v0.toLowerCase()==='#123456'?'#654321':'#123456';
      let b;try{fire(i,v1);v1=i.value;b=leaves(c);fire(i,v0);}catch(e){try{i.value=v0;}catch(x){}return null;}
      const ch=[...b].filter(([p,v])=>a.get(p)!==v&&(num?typeof v==='number':HEX.test(v)));if(!ch.length)return null;const h=(num&&ch.find(q=>q[1]===+v1))||ch[0],p=h[0];if(!num)return{i,p,to:v=>v,from:v=>v};
      const r0=a.has(p)?a.get(p):defOf(p)||0,k=+v1!==+v0?(h[1]-r0)/(+v1-+v0):1;if(!isFinite(k)||!k)return null;const m=h[1]-k*+v1;return{i,p,to:v=>(v-m)/k,from:s=>+(k*s+m).toFixed(5)};});if(vl)vl.textContent=t0;return r;}
  const isOn=(c,e)=>e.L.some(q=>c.ek&&c.ek[q.p]);
  function show(c){for(const e of ROWS){if(e.r.isConnected&&isOn(c,e))quiet(c,()=>{for(const q of e.L){if(!q.i){if(e.r.__ek)e.r.__ek();continue;}const v=get(c,q.p);if(v===undefined)continue;const s=q.to(v);if(q.i.type==='range'?Math.abs(+q.i.value-s)>(+q.i.step||1)/2:q.i.value!==s)try{fire(q.i,s);}catch(x){}}});}
    for(const f of EX)f();}
  const inside=c=>P.t>=c.start-1e-3&&P.t<=c.start+c.dur+1e-3;
  function setKey(c,ps,names){if(!inside(c))throw new Error('播放頭不在這個片段上，先把播放頭移到片段裡');const lt=clamp(P.t-c.start,0,c.dur);for(const p of ps){let v=get(c,p);if(v===undefined)throw new Error('這個片段沒有「'+pname(c,p)+'」可以做動畫（效果要先加上去）');if(typeof v==='string'&&!HEX.test(v))throw new Error('先選一個顏色，再開始做動畫');key(c,p,v,lt);if(names)c.ekn={...(c.ekn||{}),[p]:names(p)};}SY.delete(c);}
  function toggle(c,e){try{if(isOn(c,e)){const v={};for(const q of e.L)if(c.ek&&c.ek[q.p]){v[q.p]=get(c,q.p);drop(c,q.p);}SY.delete(c);for(const p in v)put(c,p,v[p]);P._lbl='拿掉「'+e.n+'」動畫';}
      else{setKey(c,e.L.map(q=>q.p),p=>e.L.length===1?e.n:e.L.every(q=>/^msk\.|cw\./.test(q.p))?pname(null,p):e.n+' '+(e.L.findIndex(q=>q.p===p)+1));P._lbl='「'+e.n+'」開始做動畫';toast('「'+e.n+'」開始做動畫：把播放頭移到別的時間，再改這個數值');}commit();buildProps();}catch(x){toast(x.message);}}
  function deco(){const c=sel(),B=$('#props');ROWS=[];EX=[];if(!c||!B)return;const m=new Map();
    for(const i of B.querySelectorAll('input[type=range],input[type=color]')){const r=i.closest('[data-ek]')||i.closest('.row')||i.closest('.shpBox>label,.gfxBox>label')||i.parentElement;if(!r||r.dataset.ek)continue;const q=probe(c,i);if(q)(m.get(r)||m.set(r,[]).get(r)).push(q);}
    for(const r of B.querySelectorAll('[data-ek]'))m.set(r,r.dataset.ek.split(' ').map(p=>({p})));
    for(const[r,L]of m){const lb=r.tagName==='LABEL'?r.querySelector('span'):r.querySelector('label'),mc=r.closest('.mskCard');let n=r.dataset.ekn||(lb&&lb.textContent.trim())||L[0].i&&L[0].i.title||'數值';if(mc&&!/遮罩/.test(n))n='遮罩 '+(+mc.dataset.i+1)+' '+n;else if(L[0].p.startsWith('key.'))n='去背 '+n;else if(L[0].p.startsWith('hq.'))n='選色 '+n;
      if(L.length===1&&L[0].p==='color')n='文字色';const e={L,n:n.replace(/[：:]$/,''),r};if(L.length===1)SEEN[L[0].p]=e.n;ROWS.push(e);
      const b=el('button','ekb');b.type='button';if(K&&K.svg)b.innerHTML=K.svg('watch',14);else b.textContent='⏱';b.title='「'+e.n+'」做動畫：開啟後，在不同時間改這個數值就會自己變過去；再按一次＝拿掉';b.setAttribute('aria-label',b.title);b.classList.toggle('on',isOn(c,e));b.onclick=v=>{v.preventDefault();v.stopPropagation();toggle(c,e);};r.classList.add('hasEk');r.append(b);}
    list(c,B);}
  /* 「動畫（關鍵影格）」段落：列出有動畫的效果 */
  function list(c,B){const ps=paths(c);if(!ps.length)return;const sec=[...B.querySelectorAll('.psec')].find(s=>/^動畫/.test(s.dataset.sec||''));if(!sec)return;const box=el('div','ekList');
    const same={};for(const p of ps){const k=/^msk\.\d+\.[xywh]$/.test(p)?p.replace(/\.\w$/,'.xywh'):p;(same[k]=same[k]||[]).push(p);}
    for(const k in same){const g=same[k],r=el('div','ekRow'),n=el('span','n',/xywh$/.test(k)?'遮罩 '+(+k.split('.')[1]+1)+' 位置大小':pname(c,g[0])),ts=()=>[...new Set(g.flatMap(p=>(c.ek&&c.ek[p]||[]).map(q=>q.t)))].sort((a,b)=>a-b);
      const go=d=>{const lt=P.t-c.start,l=ts().filter(t=>t>=0&&t<=c.dur),t=d>0?l.find(t=>t>lt+tol()):l.reverse().find(t=>t<lt-tol());if(t==null)return toast(d>0?'後面沒有關鍵影格了':'前面沒有關鍵影格了');pause();seek(c.start+t);};
      const a=uiBtn('◀',()=>go(-1)),z=uiBtn('▶',()=>go(1)),dm=uiBtn('◆',()=>{try{const lt=P.t-c.start,h=ts().some(t=>Math.abs(t-lt)<=tol());if(h){for(const p of g){const K=c.ek[p].filter(q=>Math.abs(q.t-lt)>tol());if(K.length)c.ek={...c.ek,[p]:K};else drop(c,p);}P._lbl='刪掉關鍵影格';}else{setKey(c,g);P._lbl='記下關鍵影格';}SY.delete(c);commit();buildProps();}catch(e){toast(e.message);}}),x=uiBtn('✕',()=>{for(const p of g)drop(c,p);SY.delete(c);P._lbl='拿掉動畫';commit();buildProps();});
      a.title='上一格';z.title='下一格';x.title='拿掉這個動畫（數值停在現在的樣子）';x.onclick=(f=>()=>{const v={};for(const p of g)v[p]=get(c,p);const o=commit;commit=()=>{for(const p in v)put(c,p,v[p]);commit=o;return o();};try{f();}finally{commit=o;}})(x.onclick);
      const mark=()=>{const h=ts().some(t=>Math.abs(t-(P.t-c.start))<=tol());dm.classList.toggle('on',h);dm.title=h?'刪掉播放頭這一格':'在播放頭記一格';};mark();EX.push(mark);r.append(n,el('span','c',ts().length+' 格'),a,dm,z,x);box.append(r);}
    sec.append(box);const h=sec.querySelector('h4');if(h&&h._open){const o=h._open;h._open=v=>{o(v);box.classList.toggle('cmpZ',!v);};box.classList.toggle('cmpZ',!h.classList.contains('open'));}}
  const _b=buildProps;buildProps=function(){syncAll();const r=_b.apply(this,arguments);try{deco();}catch(e){console.error(e);}return r;};
  /* 時間軸菱形（放在上緣，跟位置大小的分開） */
  const _tl=buildTL;buildTL=function(){const r=_tl.apply(this,arguments);for(const d of document.querySelectorAll('#tlInner .clip')){const o=d.querySelector('.ekm');if(o)continue;const c=clipAt(+d.dataset.id);if(!c||!c.ek)continue;
      for(const t of prEk.times(c)){if(t<0||t>c.dur)continue;const m=el('span','ekm');m.style.left=(t*P.pps-3)+'px';d.append(m);}}return r;};
  /* 遮罩跟著影片裡的東西走：用動態追蹤（v140）找位置，換成遮罩左右、上下的關鍵影格 */
  async function trackMask(c,i,o){o=o||{};const q=c.msk&&c.msk[i];if(!q)throw new Error('先加一個遮罩，框住要跟的東西');const own=!isAdjClip(c)&&(mediaOf(c)||{}).kind==='video';let t0=inside(c)?clamp(P.t,c.start,c.start+c.dur-.001):c.start;
    const B=own?c:prTrackTools.videoUnder(c,t0);if(!B)throw new Error('播放頭這個時間，下面沒有影片可以跟');if(B.rev||B.ramp)throw new Error('倒轉或有變速曲線的影片不能追蹤');
    const mp=t=>prTrackTools.mapOf(B.kf&&B.kf.length?{...B,...kfAt(B,t-B.start)}:B),[u,v]=mp(t0).toSrc(q.x/100*P.w,q.y/100*P.h);if(u<0||v<0||u>1||v>1)throw new Error('遮罩中心不在影片的畫面裡');
    const ta=Math.max(c.start,B.start),tb=Math.min(c.start+c.dur,B.start+B.dur)-1/60,size=clamp(Math.abs(mp(t0).toSrc((q.x+q.w*.3)/100*P.w,q.y/100*P.h)[0]-u)*1.4,.04,.16);
    const r=await __trackPoint(B,{u,v,t0,ta,tb,size,onProgress:o.onProgress});if(!P.clips.includes(c)||!c.msk||!c.msk[i])throw new Error('片段在追蹤的時候被改掉了，請再按一次');if(r.pts.length<3)throw new Error('追蹤的時間太短');
    const X=[],Y=[];let last=-9;r.pts.forEach((p,j)=>{if(j!==r.pts.length-1&&p.t-last<.099)return;last=p.t;const[x,y]=mp(p.t).toScr(p.u,p.v),t=+(p.t-c.start).toFixed(3);X.push({t,v:+(x/P.w*100).toFixed(2),e:'linear'});Y.push({t,v:+(y/P.h*100).toFixed(2),e:'linear'});});
    c.ek={...(c.ek||{}),['msk.'+i+'.x']:X,['msk.'+i+'.y']:Y};SY.delete(c);P._lbl='遮罩跟著走';return{keys:X.length,from:+r.pts[0].t.toFixed(2),to:+r.pts[r.pts.length-1].t.toFixed(2),lost:r.lost!=null?+r.lost.toFixed(2):null};}
  window.prTrackMask=trackMask;
  reg('clip.maskTrack','遮罩跟著影片裡的東西走（播放頭停在遮罩框住那個東西的時間）','clip, index（第幾個遮罩，從 0）',a=>trackMask(cmdClip(a),+(a.index||0)));
  /* 遮住一塊並跟著走：一層調整圖層＋馬賽克（或模糊）＋遮罩，原本的影片不動 */
  reg('clip.hideArea','遮住臉、車牌：加一層馬賽克（或模糊）蓋住一塊，還可以跟著走','clip（影片，不給＝選取的）, kind（mosaic 馬賽克／blur 模糊）, x, y, w, h（畫面 %）, amount（0-100）, track（true＝跟著走）',async a=>{a=a||{};const v=cmdClip(a);if((mediaOf(v)||{}).kind!=='video'&&(mediaOf(v)||{}).kind!=='image'||isAdjClip(v))throw new Error('先點選要遮的影片');if(a.kind&&!/^(mosaic|blur)$/.test(a.kind))throw new Error('kind 要是 mosaic 或 blur');
    const t=P.t,id=await addAdjLayer({at:v.start,dur:v.dur}),c=P.clips.find(k=>k.id===id);c.fx=[{t:a.kind||'mosaic',a:numv(a.amount,0,100,60)}];const w=numv(a.w,2,100,24);prMask.addMask(c,{x:numv(a.x,0,100,50),y:numv(a.y,0,100,40),w,h:a.h!=null?numv(a.h,2,100,30):Math.min(100,w*P.w/P.h*1.2),feather:1});seek(t);let r=null;if(a.track)r=await trackMask(c,0);P._lbl='遮住一塊';commit();buildProps();if(!a.track)toast('把黃框拖到要遮的地方；要它跟著走，按右邊「遮罩」裡的「跟著裡面的東西走」');return{clip:id,...(r||{})};});
  reg('clip.effectKey','效果的數值或顏色做動畫（遮罩、特效強度、調色…）：在某個時間記一格','clip, prop（路徑，看 clip.effectProps）, value, at（時間軸秒數，預設播放頭）, action（add／remove 刪這一格／clear 拿掉）, ease（linear＝等速）',a=>{const c=cmdClip(a),p=String(a.prop||''),lt=(a.at!=null?numv(a.at,0,7200,P.t):P.t)-c.start;if(!OK.test(p)||get(c,p)===undefined)throw new Error('這個片段沒有可以做動畫的「'+p+'」（用 clip.effectProps 看有哪些；效果要先加上去）');
    sync1(c);if(a.action==='clear'){if(c.ek)drop(c,p);}else if(a.action==='remove'){const L=(c.ek&&c.ek[p]||[]).filter(k=>Math.abs(k.t-lt)>tol());if(c.ek&&c.ek[p]){if(L.length)c.ek={...c.ek,[p]:L};else drop(c,p);}}
    else{if(lt<-1e-3||lt>c.dur+1e-3)throw new Error('這個時間不在片段上');let v=a.value==null?get(c,p):a.value;if(typeof get(c,p)==='string'){if(!HEX.test(v))throw new Error('顏色要寫成 #rrggbb');}else{v=+v;if(!isFinite(v))throw new Error('value 要是數字');}key(c,p,v,clamp(lt,0,c.dur),a.ease==='linear'?'linear':undefined);}SY.delete(c);if(c.ek)sync1(c);return{keys:(c.ek&&c.ek[p]||[]).length};});
  reg('clip.effectProps','列出片段現在可以做動畫的效果數值和顏色','clip',a=>{const c=cmdClip(a);return{nocommit:true,result:[...new Map([...(kindOf(c)==='v'&&c.f?['f.tp','f.tn','f.hi','f.sh','vib','shp','cropL','cropR','cropT','cropB','border','borderColor'].map(p=>[p,defOf(p)]):[]),...leaves(c)])].map(([p,v])=>({prop:p,name:pname(c,p),value:v,keys:(c.ek&&c.ek[p]||[]).length}))};});
})();

/* v448 面板浮動、拉大小、存工作區（shared/dock.js） */
if(window.rabyDock)rabyDock.init({tool:'pr',flex:1,col:0,panels:[['bin','#bin','素材',{h:460}],['props','#props','屬性',{h:520}]],rowEl:'#tl',row:h=>document.body.dataset.ws==='vertical'?null:'auto minmax(0,1fr) auto auto '+Math.round(h||290)+'px',setCtx:w=>setWs(w,true),cls:[['body','noPanels']],toast,reg});
/* v450 疊很多層也順：停下來沒在操作時，自動把「同時疊很多層」的地方先合成好一份輕的（BL 秒一塊，長邊 1280、每秒 30 張），播放到那裡就只播這一支，不用同時解很多支影片。
   介面上沒有任何開關。改到那一塊的東西（key 不一樣）就作廢重做；停著、截圖、輸出一律用原本的畫法，不會用到這份。
   做的時候借用匯出那條路：exporting={fast,bg:縮小倍率}，elMap 暫時換成自己的 BM，同一段程式裡做完就換回來，所以畫面不會閃。
   聲音照舊由原本的元件播。看片版字樣（burnIn）是播放時才壓上去的，不會做進去。 */
window.pvc=(function(){
  const BL=2,FPS=30,LONG=1280,DONE=new Map(),SLOW=new Set(),BAD=new Set(),BM=new Map(),EL=new Map(),SP=new Map();let sv=-1,on=true,ver=0,seen=-1,running=false,lastIn=0,cur=null,stats={made:0,ms:0};
  const KF=['x','y','scale','rot','op','size'];
  const isV=c=>{if(c.kind==='text'||c.kind==='nest')return false;const m=mediaOf(c);return!!m&&m.kind==='video';},vis=c=>{const t=TRACKS.find(t=>t.id===c.track);return!!t&&t.kind!=='a'&&!t.hide;};
  function of(i){const a=i*BL,b=a+BL;return P.clips.filter(c=>c.start-(c.tr&&c.tr.o>0?trPre(c):0)<b+.05&&c.start+c.dur>a-.08&&vis(c));}
  function key(i){const l=of(i);return[i,P.w,P.h,window.prFlow?l.map(prFlow.key).join(''):'',Math.min(BL,total()-i*BL).toFixed(3),TRACKS.map(t=>t.id+(t.hide?1:0)).join(),JSON.stringify(window.prEk?l.map(prEk.base):l,function(k,v){if(k[0]==='_'||k==='ekn'||k==='lab'||k==='vol'||k==='mute')return undefined;if(this&&this.kf&&this.kf.length&&KF.includes(k))return undefined;return v;})].join('|');}
  /* 一塊有多重：同一時間幾支影片，加上去背、穩定、特效這些比較花時間的 */
  function heavy(i,k){if(SLOW.has(k))return true;const l=of(i);if(l.some(c=>{const m=c.kind!=='text'&&c.kind!=='nest'&&mediaOf(c);return m&&m.missing;}))return false;const v=l.filter(isV);if(!v.length)return false;const w=c=>1+(c.key?1:0)+(c.stab?1:0)+(c.fx&&c.fx.length?1:0)+(c.hq||c.hc||c.cm||c.hsl||c.lut?.5:0);
    for(const c of v){let n=0;for(const q of v)if(q.start<=c.start+.01&&q.start+q.dur>c.start+.01||q===c)n+=w(q);if(n>=3)return true;}return false;}
  const usable=()=>on&&!!window.VideoEncoder&&!!window.rabyFast&&!!window.rabyVid;
  const busy=()=>P.playing||exporting||proxyBusy||peakN||document.hidden||performance.now()-lastIn<1200;
  for(const t of['pointerdown','pointermove','keydown','wheel','input'])addEventListener(t,e=>{if(t==='pointermove'&&!e.buttons)return;lastIn=performance.now();},{capture:true,passive:true});
  const idle=async()=>{while(busy())await sleep(200);};
  function swap(f){const keep=[...elMap],t=P.t,s=P.sel,rk=RK,ok=draw.ok,fz=draw.fz,ex0=exporting;elMap.clear();for(const[k,v]of BM)elMap.set(k,v);P.sel=null;try{return f();}finally{BM.clear();for(const[k,v]of elMap)BM.set(k,v);elMap.clear();for(const[k,v]of keep)elMap.set(k,v);exporting=ex0;P.t=t;P.sel=s;RK=rk;draw.ok=ok;draw.fz=fz;}}
  function free(){swap(()=>{for(const id of[...elMap.keys()])dropEl(id);});}
  async function ready(){const dl=performance.now()+6000;for(;;){if(![...BM.values()].some(r=>r.el.tagName!=='AUDIO'&&(r.el.seeking||r.el.readyState<2)))return true;if(performance.now()>dl)return false;await new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0);});}}
  let bk=null;
  async function build(i,k){const q=Math.min(1,LONG/Math.max(P.w,P.h)),W=Math.max(2,Math.round(P.w*q/2)*2),H=Math.max(2,Math.round(P.h*q/2)*2),n=Math.max(1,Math.round(Math.min(BL,total()-i*BL)*FPS)),cfg=await pxCfg(W,H);if(!cfg){on=false;return;}
    const U=90000/FPS,V={kind:'v',ts:90000,w:W,h:H,fpsInt:FPS,samples:[],dts:[],cts:[],key:[],desc:null,lastDelta:U};let err=null;const t0=performance.now();
    const enc=new VideoEncoder({output:(c,md)=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);V.samples.push(b);V.dts.push(Math.round(c.timestamp*.09));V.cts.push(0);V.key.push(c.type==='key');const d=md&&md.decoderConfig&&md.decoderConfig.description;if(d&&!V.desc)V.desc=new Uint8Array(d instanceof ArrayBuffer?d:d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));},error:e=>{err=e;}});enc.configure({...cfg,bitrate:6000000});
    try{for(let f=0;f<n;f++){if(busy()){await idle();}if(err)throw err;if(key(i)!==k)return;const t=i*BL+f/FPS;
        swap(()=>{exporting={fast:true,bg:q,fps0:P.fps};P.t=t;sync();});if([...elMap].length)sync();
        if(!await ready()){BAD.add(k);return;}if(busy()){f--;continue;}if(key(i)!==k)return;
        if(!bk)bk=document.createElement('canvas');const w0=cv.width,h0=cv.height;if(bk.width!==w0||bk.height!==h0){bk.width=w0;bk.height=h0;}const bx=bk.getContext('2d');bx.globalCompositeOperation='copy';bx.drawImage(cv,0,0);
        let vf=null;swap(()=>{exporting={fast:true,bg:q,fps0:P.fps};P.t=t;draw();vf=new VideoFrame(cv,{timestamp:Math.round(f*1e6/FPS),visibleRect:{x:0,y:0,width:Math.min(W,cv.width),height:Math.min(H,cv.height)}});});
        if(cv.width!==w0||cv.height!==h0){cv.width=w0;cv.height=h0;}ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='copy';ctx.drawImage(bk,0,0);ctx.restore();
        enc.encode(vf,{keyFrame:f%15===0});vf.close();while(enc.encodeQueueSize>8)await sleep(3);if(f%6===5)await sleep(0);}
      await enc.flush();if(err)throw err;if(!V.desc||!V.samples.length)throw new Error('沒有畫面');put(k,URL.createObjectURL(rabyFast._build(V,null)));stats.made++;stats.ms+=performance.now()-t0;}
    catch(e){BAD.add(k);console.warn('預先合成失敗',e.message);}finally{try{enc.close();}catch(e){}}}
  function put(k,url){DONE.set(k,url);while(DONE.size>400){const o=DONE.keys().next().value;URL.revokeObjectURL(DONE.get(o));DONE.delete(o);}}
  function next(){const n=Math.ceil(total()/BL-1e-6),c=Math.floor(P.t/BL);for(let j=0;j<n;j++){const i=(c+j)%n,k=key(i);if(!DONE.has(k)&&!BAD.has(k)&&heavy(i,k))return{i,k};}return null;}
  async function run(){if(running||!usable())return;running=true;try{for(;;){await idle();const v=ver,q=next();if(!q){seen=v;break;}await build(q.i,q.k);}}catch(e){console.warn(e);}finally{running=false;free();}}
  setInterval(()=>{if(usable()&&!running&&seen!==ver&&!busy())run();},700);
  setTimeout(()=>{for(const n of['commit','restore']){const o=window[n]||(n==='commit'?commit:restore);const w=function(){const r=o.apply(this,arguments);ver++;return r;};if(n==='commit')commit=w;else restore=w;}},0);
  /* ---- 播放 ---- */
  let kc={t:0,i:-1,k:''},pT=0,pS=0;const keyNow=i=>{const n=performance.now();if(kc.i!==i||n-kc.t>250)kc={t:n,i,k:key(i)};return kc.k;};
  function elOf(i,k){const u=DONE.get(k);if(!u)return null;let r=EL.get(i);if(!r||r.k!==k){if(r)kill(i);const e=document.createElement('video');e.muted=true;e.playsInline=true;e.preload='auto';e.src=u;r={k,e};EL.set(i,r);}return r.e;}
  function kill(i){const r=EL.get(i);if(!r)return;r.e.pause();r.e.removeAttribute('src');r.e.load();EL.delete(i);}
  const api={skip:false,
    tick(){api.skip=false;cur=null;if(!usable()||!DONE.size)return;const rate=P.rate||1,i=Math.floor(P.t/BL+1e-9),off=P.t-i*BL,now=performance.now();for(const j of[...EL.keys()])if(j<i||j>i+1)kill(j);
      const cmp=window.prCompare&&prCompare.state().on;if(cmp||P.revK)return;const e=elOf(i,keyNow(i));
      if(!P.playing){if(!e)return;if(!e.paused)e.pause();if(pT!==P.t){pT=P.t;pS=now;}else if(now-pS>150&&!e.seeking&&e.readyState>0&&Math.abs(e.currentTime-off)>.02)e.currentTime=off;return;}
      let nx=null;if(off>BL-1.6&&(i+1)*BL<total()-.01){const k=key(i+1);nx=elOf(i+1,k);}
      if(!e)return;const d=e.currentTime-off;if(e.paused){if(e.readyState>0&&!e.seeking&&Math.abs(d)>.06)e.currentTime=off;e.play().catch(()=>{});}else if(Math.abs(d)>.3&&!e.seeking)e.currentTime=off+.03;const pr=rate*(d<-.03?1.1:d>.03?.92:1);if(Math.abs(e.playbackRate-pr)>.001)e.playbackRate=pr;
      if(e.readyState>=2&&!e.seeking&&(Math.abs(d)<.25||e.ended)){cur=e;api.skip=off<BL-1||!!nx||(i+1)*BL>=total()-.01;}},
    paint(){const e=cur;if(!e||e.readyState<2||e.seeking)return false;const W=e.videoWidth,H=e.videoHeight;if(!W)return false;RK=W/P.w;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(e,0,0,W,H);ctx.setTransform(RK,0,0,RK,0,0);draw.ok=true;draw.fz=0;api.n=(api.n||0)+1;return true;},
    /* 疊很多層的片段：畫面和聲音分開兩個元件，播合成好的那份時畫面那個可以停下來 */
    split(c){if(!usable()||c.mute)return false;if(sv!==ver){sv=ver;SP.clear();}let q=SP.get(c.id);if(q===undefined){q=false;if(isV(c)){const a=Math.floor(c.start/BL),b=Math.floor((c.start+c.dur-.01)/BL);for(let i=a;i<=b&&!q;i++)q=heavy(i,key(i));}SP.set(c.id,q);}return q;},
    slow(){const k=key(Math.floor(P.t/BL));if(!SLOW.has(k)&&P.clips.some(isV)){SLOW.add(k);ver++;}},
    stat(){const n=Math.ceil(total()/BL-1e-6);let h=0,d=0;for(let i=0;i<n;i++){const k=key(i);if(heavy(i,k))h++;if(DONE.has(k))d++;}return{heavy:h,done:d,running,bad:BAD.size,painted:api.n||0,...stats};},
    set on(v){on=!!v;ver++;if(!on)for(const i of[...EL.keys()])kill(i);},get on(){return on;}};
  return api;})();
/* v519 選了好幾段：屬性面板改一個設定＝全部一起改（shared/multiedit.js）。
   字幕的字型大小位置只給字幕；聲音的設定給有聲音的；位置在「同時間疊在一起」的片段用相對移動（不然會疊成一團），不同時間的設成一樣；有關鍵影格的那幾個欄位不動。 */
(function(){
  const AUD=/^(vol|mute|dn|aeq|pan|chm|duck|dlg|fadeIn|fadeOut|pitch|axf)$/,txt=c=>c.kind==='text',md=c=>P.media.find(m=>m.id===c.mid)||{},snd=c=>!txt(c)&&/video|audio/.test(md(c).kind||''),vis=c=>!txt(c)&&(TRACKS.find(t=>t.id===c.track)||{}).kind!=='a';
  const KFV=/^(x|y|scale|rot|op|size)$/;
  window.prMultiEdit=rabyMultiEdit({key:'raby_pr_multiedit',box:()=>$('#props'),main:()=>sel(),others:()=>prMulti.all().filter(c=>c.id!==P.sel&&!(TRACKS.find(t=>t.id===c.track)||{}).lock),prev:id=>hist[hi]&&hist[hi].clips.find(k=>k.id===id),
    skip:/^(id|mid|kind|track|start|in|dur|nest|name|text|rich|richT|grp|off|lab|kf|kfE|ek|ekn|vk|speed|rev|vr\w*|ramp|remix|mc|stab|pin|cm|tr|ulk\w*|trim[LR]|slow|gfx|cred|shp|mg|key|sticker)$/,
    ok(k,c,t){if(KFV.test(k)&&(c.kf&&c.kf.length||t.kf&&t.kf.length))return false;if(c.nest!==t.nest)return false;if(txt(c)!==txt(t))return false;if(txt(c))return true;if(AUD.test(k)&&!/^fade/.test(k))return snd(t);if(/^fade/.test(k))return true;return vis(c)&&vis(t);},
    put(t,k,v,old,c){if(!/^[xy]$/.test(k)||typeof v!=='number')return false;const ov=c.start<t.start+t.dur-.01&&t.start<c.start+c.dur-.01;if(!ov)return false;t[k]=(+t[k]||0)+v-(+old||0);return true;}});
  const _c=commit;commit=function(){let n=0;try{n=prMultiEdit.before(P._lbl);}catch(e){console.warn(e);}const r=_c.apply(this,arguments);if(n){try{buildTL();draw();}catch(e){}}return r;};
})();
/* v524 巢狀整組音量：裡面每一段的聲音再乘上巢狀的音量、靜音、淡入淡出（預覽走 duckK，匯出走 duckCurve） */
(function(){
  const nestOf=c=>c&&c.nest?P.clips.find(n=>n.id===c.nest&&n.kind==='nest'):null,busy=n=>n&&(n.mute||(n.vol!=null&&n.vol!==1)||n.fadeIn>0||n.fadeOut>0);
  const gain=(n,t)=>{if(n.mute)return 0;let g=n.vol==null?1:Math.max(0,+n.vol||0);const a=t-n.start,b=n.start+n.dur-t;if(n.fadeIn>0)g*=clamp(a/n.fadeIn,0,1);if(n.fadeOut>0)g*=clamp(b/n.fadeOut,0,1);return g;};
  const _k=duckK;duckK=function(c,t){const k=_k.apply(this,arguments),n=nestOf(c);return busy(n)?k*gain(n,t):k;};window.duckK=duckK;
  const _c=duckCurve;duckCurve=function(c,s,e){const n=nestOf(c);if(!busy(n))return _c.apply(this,arguments);const m=Math.max(2,Math.ceil((e-s)*50)+1),a=new Float32Array(m);for(let i=0;i<m;i++)a[i]=duckK(c,s+(e-s)*i/(m-1));return a;};
  reg('nest.sound','巢狀整組的音量','clip（巢狀片段 id，不給＝選取的）, volume（0-2）, mute',a=>{a=a||{};const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):sel();if(!c||c.kind!=='nest')throw new Error('選的不是巢狀片段');if(a.volume!=null)c.vol=clamp(+a.volume||0,0,2);if(a.mute!=null)c.mute=!!a.mute;P._lbl='巢狀音量';return{volume:c.vol,mute:!!c.mute};});
})();

/* v533 剪輯手感（對照專業剪輯軟體的日常動作）：
   1. 素材庫：滑鼠在影片縮圖上左右滑就看得到內容（不用點開）。
   2. 從素材庫拖到時間軸：先看得到會放在哪條軌道、多長、靠齊哪裡（.dropG）；按住 Ctrl 放開＝插入（後面往後推，走 edit.insert）。
   3. 從電腦直接把檔案拖到時間軸上：匯入後就放在那個位置（好幾個檔照順序接著放）。
   4. 軌道高度：拖軌道名字下緣、Shift+＝／Shift+－ 全部一起；高度存在 t.h（TRACKS，跟著專案檔，不算一步）。
   5. 點時間碼直接打時間：1:05.10、65.4 秒寫 65.4、+15 或 -15＝前後幾格，1000＝10 秒 00 格。 */
(function(){
  const R0=$('#rows'),binL=$('#binList'),st=el('style');st.textContent='.dropG{position:absolute;top:3px;bottom:3px;border-radius:6px;background:color-mix(in srgb,var(--acc) 38%,transparent);border:1.5px solid var(--acc2,#c9b2ff);pointer-events:none;z-index:6;color:#fff;font-size:11px;padding:2px 7px;overflow:hidden;white-space:nowrap;box-sizing:border-box}.dropG.below{top:calc(100% + 3px);bottom:auto;height:36px}#rows{padding-bottom:44px}#tlHead{padding-bottom:0}#tlHead::after{content:"";display:block;height:60px;flex:none}.dropG.ins{background:#ffb02e55;border-color:#ffb02e;border-left-width:4px}.dropLn{position:absolute;top:0;bottom:0;width:0;border-left:1.5px dashed #ffd54a;pointer-events:none;z-index:7}'+
    '#binScrub{position:fixed;z-index:70;pointer-events:none;border-radius:5px;overflow:hidden;background:#000}#binScrub.pop{border-radius:10px;box-shadow:0 10px 30px #000a;border:1px solid var(--line)}#binScrub video,#binScrub img{width:100%;height:100%;object-fit:contain;display:block}#binScrub i{position:absolute;top:0;bottom:0;width:2px;background:var(--acc2,#c9b2ff)}#binScrub b{position:absolute;left:4px;bottom:3px;font:500 10px/14px ui-monospace,Consolas,monospace;background:#000b;color:#fff;border-radius:3px;padding:0 4px}'+
    'body.scrubOn #tip{display:none}.thRz{position:absolute;left:0;right:0;bottom:-1px;height:5px!important;min-height:0!important;padding:0!important;border:0!important;cursor:ns-resize;z-index:3}#tlHead .th{position:relative}.thRz:hover{background:var(--acc)}#tcIn{width:118px;font:500 12.5px ui-monospace,Consolas,monospace;padding:1px 5px}#tc{cursor:text}';document.head.append(st);
  /* ---- 1. 素材庫滑過看內容 ---- */
  let S=null;const endS=()=>{if(!S)return;document.body.classList.remove('scrubOn');S.box.remove();if(S.v){S.v.removeAttribute('src');S.v.load();}S=null;};
  function seekS(){const s=S;if(!s||s.busy||s.v.readyState<1)return;if(Math.abs(s.want-s.at)<.02)return;s.busy=true;s.at=s.want;s.v.currentTime=s.want;}
  binL.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||e.buttons)return endS();const row=e.target.closest('.media'),im=row&&row.querySelector('img');if(!im)return endS();const sid=row.dataset.sid,sub=sid&&(P.subs||[]).find(s=>s.id===sid),m=P.media.find(x=>x.id===+(sub?sub.of:row.dataset.mid));if(!m||m.missing||m.kind!=='video'||P.playing||exporting)return endS();
    const r=im.getBoundingClientRect(),grid=binL.classList.contains('grid');if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)return endS();
    if(!S||S.row!==row){endS();const box=el('div'),v=el('video'),i=el('i'),b=el('b');box.id='binScrub';v.muted=true;v.playsInline=true;v.preload='auto';v.src=m.proxy||m.url;let L=r.left,T=r.top,W=r.width,H=r.height;if(!grid){box.className='pop';const k=(m.w||16)/(m.h||9);W=k>=1?260:150;H=W/k;L=Math.min(innerWidth-W-8,binL.getBoundingClientRect().right+8);T=clamp(r.top+r.height/2-H/2,8,innerHeight-H-8);}
      box.style.cssText=`left:${L}px;top:${T}px;width:${W}px;height:${H}px`;box.append(v,i,b);document.body.append(box);document.body.classList.add('scrubOn');S={row,box,v,i,b,at:-1,want:0,busy:false};const me=S;box.style.opacity=0;v.onseeked=()=>{me.busy=false;box.style.opacity=1;if(S===me)seekS();};v.onloadedmetadata=()=>S===me&&seekS();v.onerror=()=>S===me&&endS();}
    const f=clamp((e.clientX-r.left)/r.width,0,1),a=sub?sub.in:0,z=sub?sub.out:m.dur;S.want=clamp(a+(z-a)*f,0,Math.max(0,m.dur-.05));S.i.style.left=(f*100)+'%';S.b.textContent=tcStr(S.want);seekS();});
  binL.addEventListener('pointerleave',endS);for(const k of['pointerdown','dragstart','wheel'])binL.addEventListener(k,endS,{capture:true,passive:true});addEventListener('keydown',endS,true);
  /* ---- 2. 拖進時間軸先看位置，Ctrl＝插入 ---- */
  let D=null,G=null,Ln=null;const clr=()=>{if(G)G.remove();if(Ln)Ln.remove();G=Ln=null;};
  binL.addEventListener('dragstart',e=>{const row=e.target.closest&&e.target.closest('.media');if(!row)return;const sub=row.dataset.sid&&(P.subs||[]).find(s=>s.id===row.dataset.sid),m=P.media.find(x=>x.id===+(sub?sub.of:row.dataset.mid));D=m?{m,in:sub?sub.in:0,dur:sub?sub.out-sub.in:m.kind==='image'?3:m.dur}:null;},true);
  addEventListener('dragend',()=>{D=null;clr();},true);
  const span=()=>{const L=prFeel.multi;if(!L)return D.dur;let v=0,a=0;for(const q of L)q.m.kind==='audio'||q.only==='a'?a+=q.dur:v+=q.dur;return Math.max(v,a);},kind=()=>{const L=prFeel.multi;return!L?D.m.kind:L.some(q=>q.m.kind!=='audio'&&q.only!=='a')?'video':'audio';};
  const types=e=>e.dataTransfer?[...e.dataTransfer.types]:[],mine=e=>D&&types(e).includes('text/raby-media')&&!e.altKey,files=e=>types(e).includes('Files')&&!types(e).includes('text/raby-media');
  function spot(e,kind){const row=e.target.closest&&e.target.closest('.trow')||[...R0.children].reduce((a,q)=>{const r=q.getBoundingClientRect(),d=Math.abs((r.top+r.bottom)/2-e.clientY);return!a||d<a.d?{q,d}:a;},null)?.q;if(!row)return null;const t0=TRACKS.find(t=>t.id===row.dataset.track),need=kind==='audio'?'a':'v',track=!kind||t0&&t0.kind===need?t0:TRACKS.find(t=>t.id===(need==='a'?'A1':'V1')),r=row.getBoundingClientRect();
    const nw=wantNewTrack(kind==='audio'?'a':'v',e.clientY,e.target.closest&&e.target.closest('.trow'));const raw=Math.max(0,(e.clientX-r.left)/P.pps);let at=raw,bd=8/P.pps,sn=false;for(const v of[0,P.t,...P.clips.flatMap(k=>[k.start,k.start+k.dur])]){const d=Math.abs(v-raw);if(d<bd){bd=d;at=v;sn=true;}}return{track,at,sn,nw:nw&&(kind==='audio'?'a':'v'),row};}
  /* v576：放開時真的把新軌道準備好 */const real=q=>{if(q.nw){const T=freeTrack(q.nw);if(T)q.track=trackOf(T.id);}return q;};
  R0.addEventListener('dragover',e=>{const f=files(e);if(!f&&!mine(e))return clr();e.preventDefault();const q=spot(e,f?null:kind());if(!q||!q.track)return clr();const ins=!f&&(e.ctrlKey||e.metaKey),nw=q.nw,row=nw?q.row:R0.querySelector(`.trow[data-track="${q.track.id}"]`);if(!row)return clr();R0.querySelectorAll('.over').forEach(x=>x!==row&&x.classList.remove('over'));
    if(!G){G=el('div');Ln=el('div','dropLn');}G.className='dropG'+(ins?' ins':'')+(nw==='a'?' below':'');G.style.left=q.at*P.pps+'px';G.style.width=Math.max(6,(f?2:span())*P.pps)+'px';G.textContent=nw?'放到新的'+(nw==='v'?'影片軌，會疊在最上面':'聲音軌'):q.track.lock?'這條軌道鎖住了':f?'放在這裡':ins?'插入，後面往後推':prFeel.multi&&prFeel.multi.length>1?tcStr(q.at)+'　'+prFeel.multi.length+' 個素材照順序放（按住 Ctrl＝插入）':tcStr(q.at)+(D.m.label||D.m.name?'　'+(D.m.label||D.m.name):'')+'（按住 Ctrl＝插入）';if(G.parentNode!==row)row.append(G);
    Ln.style.left=q.at*P.pps+'px';if(q.sn){if(Ln.parentNode!==R0)R0.append(Ln);}else Ln.remove();},true);
  addEventListener('dragover',e=>{if(G&&!R0.contains(e.target))clr();},true);
  R0.addEventListener('drop',async e=>{clr();
    if(mine(e)&&prFeel.multi){e.preventDefault();e.stopPropagation();R0.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));const L=prFeel.multi,q=real(spot(e,kind())),k=q.track.kind;D=null;prFeel.multi=null;try{prFeel.place(L,{v:k==='v'?q.track.id:'V1',a:k==='a'?q.track.id:'A1',at:{v:q.at,a:q.at}},e.ctrlKey||e.metaKey);}catch(x){toast(x.message);}return;}
    if(mine(e)&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();R0.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));const d=D,q=real(spot(e,d.m.kind));D=null;try{runCmd('edit.insert',{media:d.m.id,in:d.in,out:d.in+d.dur,at:q.at,track:q.track.id});}catch(x){toast(x.message);}return;}
    if(mine(e)){const q=spot(e,D.m.kind);if(q&&q.nw){e.preventDefault();e.stopPropagation();R0.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));real(q);const m=D.m;D=null;const c=mkClip(m,q.track.id,q.at);if(m.kind==='image'&&q.track.id!=='V1'&&m.w&&m.h){c.fit='contain';c.scale=+Math.min(1,1/Math.min(P.w/m.w,P.h/m.h)).toFixed(3);}P.clips.push(c);place(c,null);P.sel=c.id;P._lbl='放到新的軌道';commit();return;}}
    if(!files(e))return;const L=[...e.dataTransfer.files];if(!L.length||L.every(f=>/\.srt$/i.test(f.name)))return;e.preventDefault();e.stopPropagation();const q=spot(e,null);if(q.track.lock)return toast('這條軌道鎖住了');const had=new Set(P.media.map(m=>m.id)),srt=L.find(f=>/\.srt$/i.test(f.name));if(srt)srt.text().then(importSRT);
    P.noWelcome=true;await importMedia(L.filter(f=>f!==srt));const add=P.media.filter(m=>!had.has(m.id)&&!m.missing);if(!add.length)return;const at={v:q.at,a:q.at};let last=null;
    for(const m of add){const k=m.kind==='audio'?'a':'v',tr=q.track.kind===k?q.track.id:k==='a'?'A1':'V1';if(TRACKS.find(t=>t.id===tr).lock)continue;const c=mkClip(m,tr,at[k]);if(m.kind==='image'&&tr!=='V1'&&m.w&&m.h){c.fit='contain';c.scale=+Math.min(1,1/Math.min(P.w/m.w,P.h/m.h)).toFixed(3);}P.clips.push(c);place(c,null);at[k]=c.start+c.dur;last=c;}
    if(last){P.sel=last.id;P._lbl='拖檔案到時間軸';commit();}},true);
  /* ---- 4. 軌道高度 ---- */
  const hOf=t=>clamp(t.h||42,28,160);
  function sizes(){for(const t of TRACKS){const h=hOf(t),row=R0.querySelector(`.trow[data-track="${t.id}"]`),hd=document.querySelector(`#tlHead .th[data-track="${t.id}"]`);if(row&&t.h){row.style.height=h+'px';row.style.setProperty('--ch',(h-8)+'px');row.classList.add('hh');}else if(row){row.style.height='';row.classList.remove('hh');}if(hd){hd.style.height=t.h?h+'px':'';if(!hd.querySelector('.thRz')){const z=el('div','thRz');z.title='上下拖：改這條軌道的高度（點兩下還原，Shift+＝／－ 全部一起）';z.onclick=e=>e.stopPropagation();z.onpointerdown=e=>drag(e,t.id);z.ondblclick=e=>{e.stopPropagation();setH([t.id],null);};hd.append(z);}}}}
  st.textContent+='.trow.hh .clip{height:var(--ch);line-height:min(var(--ch),34px)}.trow.hh .clip>canvas{height:100%!important}';
  const touch=()=>{try{window.__pr.auto.touch();}catch(e){}};
  function setH(ids,h){for(const t of TRACKS)if(ids.includes(t.id)){if(h==null)delete t.h;else t.h=Math.round(clamp(h,28,160));}const cur=hist[hi];if(cur&&cur.tracks)for(const s of hist)for(const q of s.tracks||[]){const t=TRACKS.find(k=>k.id===q.id);if(t&&ids.includes(t.id)){if(t.h)q.h=t.h;else delete q.h;}}sizes();touch();}
  function drag(e,id){if(e.button)return;e.preventDefault();e.stopPropagation();const t=TRACKS.find(k=>k.id===id),y=e.clientY,h=hOf(t),mv=ev=>setH(ev.shiftKey?TRACKS.map(k=>k.id):[id],h+ev.clientY-y),up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);};addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);}
  const _tl=buildTL;buildTL=function(){const r=_tl.apply(this,arguments);sizes();return r;};const _hd=buildHead;buildHead=function(){const r=_hd.apply(this,arguments);sizes();return r;};
  addEventListener('keydown',e=>{if(!e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||!/^(Equal|Minus)$/.test(e.code))return;const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='range'&&a.type!=='checkbox'||document.querySelector('dialog[open]'))return;e.preventDefault();e.stopImmediatePropagation();const d=e.code==='Equal'?14:-14;for(const t of TRACKS)setH([t.id],hOf(t)+d);},true);
  reg('track.height','軌道高度（像素）','track（軌道 id，不給＝全部）, height（28-160，不給＝還原）',a=>{const ids=a.track?[a.track]:TRACKS.map(t=>t.id);if(!TRACKS.some(t=>ids.includes(t.id)))throw new Error('沒有這條軌道');setH(ids,a.height==null?null:+a.height||42);return{nocommit:true,result:TRACKS.map(t=>[t.id,hOf(t)])};});
  /* ---- 5. 點時間碼打時間 ---- */
  function parseT(s){s=String(s).trim().replace(/[：]/g,':').replace(/[。；;]/g,'.');const f=P.fps||30;let m;if((m=/^([+-])\s*(\d+)$/.exec(s)))return P.t+(m[1]==='-'?-1:1)*m[2]/f;if((m=/^([+-])\s*(\d*\.\d+)$/.exec(s)))return P.t+(m[1]==='-'?-1:1)*m[2];
    if((m=/^(?:(\d+):)?(\d+):(\d+)(?:\.(\d+))?$/.exec(s)))return(+(m[1]||0))*3600+m[2]*60+ +m[3]+(m[4]?tcFrac(m[4]):0);if(/^\d+$/.test(s)&&s.length>2){const n=s.padStart(8,'0');return n.slice(0,2)*3600+n.slice(2,4)*60+ +n.slice(4,6)+n.slice(6)/f;}if(/^\d+(\.\d+)?$/.test(s))return+s;return NaN;}
  const tcFrac=q=>{/* 跟畫面上的時間碼一樣的小數寫法 */const a=tcStr(.5).split('.')[1];return a==='50'?+('0.'+q):q/(P.fps||30);};
  $('#tc').title='點一下直接打時間：1:05.10、65.4（秒）、1000＝10 秒、+15＝往後 15 格';
  $('#tc').addEventListener('click',()=>{if(exporting||$('#tcIn'))return;pause();const i=el('input');i.id='tcIn';i.value=tcStr(P.t);const tc=$('#tc');tc.style.display='none';tc.after(i);i.focus();i.select();let end=false;const done=ok=>{if(end)return;end=true;const v=ok?parseT(i.value):NaN;i.remove();tc.style.display='';if(ok){if(isFinite(v))seek(clamp(v,0,Math.max(total(),0)));else toast('看不懂這個時間。例如 1:05.10、65.4、+15');}};
    i.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')done(true);else if(e.key==='Escape')done(false);};i.onblur=()=>done(false);});
  window.prFeel={parseT,multi:null,start:d=>{D=d;}};buildTL();
})();

/* v534 時間軸片段上直接看到畫面（一格一格的縮圖）：
   每個影片、圖片片段放一張 .film 畫布，只畫看得到的那一段；縮圖照「素材第幾秒」存（TH：素材 id → Map(秒 → 小畫布)），所以切開、剪短、變速、倒轉都對得上，也能共用。
   還沒有的先用最近的那張頂著，閒著時一張一張補（grab），播放、匯出、拖曳中先等。檢視選單可以關（localStorage raby_pr_film）。 */
(function(){
  const TH=new Map(),OWN=/^(調整圖層|圖卡|片尾名單|形狀|動畫|標題)\.png$/,HH=72,MAX=2400,rowsEl=$('#rows'),sc=$('#tlScroll');let total_=0,on=localStorage.getItem('raby_pr_film')!=='0',ver=0;
  const st=el('style');st.textContent='#rows.filmOn .clip.v,#rows.filmOn .clip.i{isolation:isolate;text-shadow:0 1px 2px #000,0 0 4px #000b}#rows.filmOn .film{position:absolute;top:0;height:100%;z-index:-1;pointer-events:none;opacity:1}#rows.filmOn .clip.v:has(.film)>canvas:not(.film){top:auto!important;bottom:0;height:46%!important;opacity:.8!important;background:linear-gradient(transparent,#0009 60%)}#rows.filmOn .clip:has(.film)::before{content:"";position:absolute;left:0;right:0;top:0;height:18px;background:linear-gradient(#0009,transparent);z-index:-1;pointer-events:none}';document.head.append(st);
  const map=m=>TH.get(m.id)||(TH.set(m.id,new Map()),TH.get(m.id)),step=s=>{let k=.25;while(k<s*.75&&k<64)k*=2;return k;};
  function near(M,t){let b=null,d=1e9;for(const[k,v]of M){const q=Math.abs(k-t);if(q<d){d=q;b=v;}}return b;}
  let need=[],busy=false,tm=0;const idle=()=>!P.playing&&!exporting&&!document.hidden&&rabyIdle()>700/* 手還在動就先不截縮圖，不跟拖播放頭搶 */&&!document.querySelector('.dropG');
  const soon=ms=>{if(!tm)tm=setTimeout(()=>{tm=0;grab();},ms);};/* 已經排好就不重排，不然畫面一直重畫時會永遠輪不到 */
  let V=null;const shut=()=>{if(V){V.v.removeAttribute('src');V.v.load();V=null;}};
  async function open(m){const url=m.proxy||m.url;if(V&&V.url===url)return V.v;shut();const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=url;V={v,url};await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(new Error('video'));setTimeout(()=>j(new Error('slow')),8000);});return v;}
  const dead=new Set();
  async function grab(){if(busy)return;busy=true;let n=0;try{while(need.length&&on){if(!idle()){soon(900);break;}const q=need.shift(),m=P.media.find(x=>x.id===q.id);if(!m||m.missing||dead.has(m.id)||map(m).has(q.t))continue;
        try{const v=await open(m);await new Promise(r=>{v.onseeked=r;v.currentTime=Math.min(Math.max(0,(m.dur||0)-.05),q.t+.02);setTimeout(r,2500);});if(!v.videoWidth)throw new Error('no');const h=HH,w=Math.max(8,Math.round(h*v.videoWidth/v.videoHeight)),k=document.createElement('canvas');k.width=w;k.height=h;k.getContext('2d').drawImage(v,0,0,w,h);map(m).set(q.t,k);total_++;ver++;n++;
          if(total_>MAX){let big=null;for(const M of TH.values())if(!big||M.size>big.size)big=M;for(const key of[...big.keys()].slice(0,200)){big.delete(key);total_--;}}}
        catch(e){dead.add(m.id);shut();}
        if(n%4===0||!need.length)later();await new Promise(r=>setTimeout(r,0));}}finally{busy=false;if(!need.length)setTimeout(()=>{if(!busy&&!need.length)shut();},4000);}}
  let raf=0;const later=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;paint();});};
  /* 畫好的留著（KEEP：片段 id → 畫布），時間軸重建時直接放回去，不用整條重畫 */
  const KEEP=new Map();
  function paint(){rowsEl.classList.toggle('filmOn',on);if(!on)return;const x0=sc.scrollLeft,x1=x0+sc.clientWidth,y=sc.getBoundingClientRect(),want=[],dpr=Math.min(2,devicePixelRatio||1),by=new Map(P.clips.map(c=>[c.id,c]));if(KEEP.size>1200)KEEP.clear();
    for(const row of rowsEl.children){const r=row.getBoundingClientRect();if(!row.dataset.track||r.bottom<y.top-20||r.top>y.bottom+20)continue;const H=Math.max(10,Math.round(r.height)-10);for(const d of row.children){const c=by.get(+d.dataset.id);if(!c||c.kind==='nest'||c.kind==='text'||c.start*P.pps>x1+60||(c.start+c.dur)*P.pps<x0-60)continue;const m=mediaOf(c);if(!m||m.missing||OWN.test(m.name)||m.kind!=='video'&&m.kind!=='image')continue;
      const L=c.start*P.pps,W=Math.max(4,c.dur*P.pps),a=Math.max(0,x0-L-60),b=Math.min(W,x1-L+60);if(b<=a)continue;const tw=Math.max(10,H*(m.w||16)/(m.h||9)),i0=Math.floor(a/tw),i1=Math.ceil(b/tw),l=i0*tw,w=Math.min(i1*tw,W)-l,M=m.kind==='video'?map(m):null;
      const sig=[m.id,c.in,c.dur,c.speed,c.rev?1:0,c.vr?JSON.stringify(c.vr):'',P.pps,i0,i1,H,M?M.size:0].join('|');let k=d.firstElementChild;if(!k||!k.classList.contains('film')){k=KEEP.get(c.id)||null;if(k&&k.isConnected)k=null;if(k)d.prepend(k);}if(k&&k._s===sig){want.push(...k._w);continue;}if(!k){k=el('canvas','film');d.prepend(k);KEEP.set(c.id,k);}k._s=sig;k._w=[];k.style.left=l+'px';k.style.width=w+'px';k.width=Math.max(1,Math.round(w*dpr));k.height=Math.round(H*dpr);const g=k.getContext('2d');g.scale(dpr,dpr);
      const sec=tw/P.pps*(c.speed||1),q=step(sec);for(let i=i0;i<i1;i++){const x=i*tw-l;let im=null;if(!M)im=m.img&&(m.img.complete===undefined||m.img.complete)?(window.pvImg?pvImg(m,c):m.img):null;else{const t=clamp(srcAt(c,c.start+Math.min(c.dur-.001,i*tw/P.pps)),0,m.dur||0),key=Math.min(Math.round(t/q)*q,Math.floor((m.dur||0)/.25)*.25);im=M.get(key);if(!im){const q={id:m.id,t:key};k._w.push(q);want.push(q);im=near(M,t);}}
        if(im)try{g.drawImage(im,x,0,tw,H);}catch(e){}}}}
    if(want.length){const seen=new Set();need=want.filter(q=>{const k=q.id+'|'+q.t;if(seen.has(k)||dead.has(q.id))return false;seen.add(k);return true;}).sort((a,b)=>a.id-b.id||a.t-b.t);soon(250);}else need=[];}
  const _tl=buildTL;buildTL=function(){const r=_tl.apply(this,arguments);later();return r;};sc.addEventListener('scroll',later,{passive:true});new MutationObserver(later).observe(rowsEl,{childList:true,subtree:false});
  new ResizeObserver(later).observe(rowsEl);window.prFilm={get on(){return on;},set(v){on=!!v;localStorage.setItem('raby_pr_film',on?'1':'0');if(!on){rowsEl.querySelectorAll('.film').forEach(k=>k.remove());KEEP.clear();need=[];shut();}later();return on;},TH,paint};
  reg('view.filmstrip','時間軸片段上顯示畫面縮圖','on（true／false，不給＝切換）',a=>({nocommit:true,result:{on:prFilm.set(a.on==null?!on:!!a.on)}}));later();
})();

/* v535 拖片段、剪頭尾的手感，和好幾段一起拷貝：
   - 拖的時候旁邊顯示移了多少、放在幾分幾秒；靠齊到別的片段、播放頭、標記時畫黃色虛線；拖到時間軸左右邊會自動捲；Esc 取消，全部回到原位。
   - 拉片段頭尾時，預覽畫面直接顯示剪到的那一格，放開後播放頭回到原本的位置。只管選取工具（V），其他剪輯工具有自己的提示。
   - Ctrl+C／X／V：選了好幾段（或巢狀）時整組拷貝，軌道、間隔照原樣，貼在播放頭；[ ] 音量小／大 1 dB（加 Shift 6 dB），G 直接打音量。 */
(function(){
  const sc=$('#tlScroll'),R0=$('#rows'),st=el('style');st.textContent='#dragTip{position:fixed;z-index:90;pointer-events:none;background:#000d;color:#fff;font:500 11.5px/1.5 ui-monospace,Consolas,"Microsoft JhengHei",monospace;padding:3px 8px;border-radius:7px;white-space:nowrap}';document.head.append(st);
  const sg=v=>(v<0?'−':'+')+Math.abs(v).toFixed(2);let on=null;
  const _cd=clipDrag;clipDrag=function(e,c,mode){const plain=(P.etool||'sel')==='sel';const r=_cd.apply(this,arguments);if(!plain||e.button||trackLocked(c)||!['move','l','r'].includes(mode))return r;
    const o=cpClip(c),ids=new Set(P.clips.map(k=>k.id)),all=new Map(P.clips.map(k=>[k.id,{start:k.start,dur:k.dur,in:k.in,track:k.track,trimL:k.trimL,trimR:k.trimR}])),t0=P.t,x0=e.clientX,y0=e.clientY,edges=[0,t0,...(P.markers||[]).map(m=>m.t),...P.clips.filter(k=>k.id!==c.id).flatMap(k=>[k.start,k.start+k.dur])];let tip=null,ln=null,last=e,raf=0,moved=false,peek=false;
    const paint=ev=>{if(!moved){if(Math.abs(ev.clientX-x0)<3&&Math.abs(ev.clientY-y0)<3)return;moved=true;tip=el('div');tip.id='dragTip';document.body.append(tip);ln=el('div','dropLn');}
      const S=c.start,E=S+c.dur,at=mode==='r'?[E]:mode==='l'?[S]:[S,E],hit=at.find(v=>edges.some(q=>Math.abs(q-v)<1e-4));if(hit!=null){ln.style.left=hit*P.pps+'px';if(!ln.isConnected)R0.append(ln);}else ln.remove();
      tip.textContent=mode==='move'?sg(S-o.start)+' 秒　'+tcStr(S)+(c.track!==o.track?'　'+(trackOf(c.track)||{}).name:''):'長度 '+tcStr(c.dur)+'　'+sg(c.dur-o.dur)+' 秒';tip.style.left=Math.min(innerWidth-tip.offsetWidth-6,ev.clientX+14)+'px';tip.style.top=Math.max(4,ev.clientY-34)+'px';
      if(mode!=='move'&&kindOf(c)==='v'){const t=mode==='l'?S:Math.max(S,E-1/(P.fps||30));if(Math.abs(P.t-t)>1e-4){peek=true;P.t=t;sync();}}};
    const mv=ev=>{if(ev.isTrusted||ev.__auto)last=ev;paint(ev);if(!raf&&moved)raf=requestAnimationFrame(auto);};
    function auto(){raf=0;if(on!==ctl)return;const q=sc.getBoundingClientRect(),z=36,d=last.clientX<q.left+z?-(q.left+z-last.clientX):last.clientX>q.right-z?last.clientX-(q.right-z):0;const vz=22,v=mode!=='move'?0:last.clientY<q.top+26+vz&&sc.scrollTop>0?-(q.top+26+vz-last.clientY):last.clientY>q.bottom-vz?last.clientY-(q.bottom-vz):0;if(!d&&!v||last.clientY<q.top-60||last.clientY>q.bottom+60)return;const b=sc.scrollLeft,b2=sc.scrollTop;if(d)sc.scrollLeft+=clamp(d*.5,-28,28);if(v)sc.scrollTop+=clamp(v*.35,-9,9);if(sc.scrollLeft!==b||sc.scrollTop!==b2){const n=new PointerEvent('pointermove',{clientX:last.clientX,clientY:last.clientY,shiftKey:last.shiftKey,altKey:last.altKey,ctrlKey:last.ctrlKey,bubbles:true});n.__auto=1;R0.dispatchEvent(n);}else return;raf=raf||requestAnimationFrame(auto);}
    const end=()=>{if(on!==ctl)return;on=null;for(const[k,f]of[['pointermove',mv],['pointerup',end],['pointercancel',end]])removeEventListener(k,f);if(raf)cancelAnimationFrame(raf);if(tip)tip.remove();if(ln)ln.remove();if(peek){P.t=Math.min(t0,total());sync();draw();}};
    const ctl={cancel(){P.clips=P.clips.filter(k=>ids.has(k.id));for(const k of P.clips){const q=all.get(k.id);for(const f in q)if(q[f]===undefined)delete k[f];else k[f]=q[f];}window.__tlForce=true;R0.dispatchEvent(new PointerEvent('pointerup',{clientX:x0,clientY:y0,bubbles:true}));end();window.__tlForce=true;buildTL();toast('取消了，沒有改到東西');}};on=ctl;
    addEventListener('pointermove',mv);addEventListener('pointerup',end);addEventListener('pointercancel',end);return r;};
  addEventListener('keydown',e=>{if(e.key==='Escape'&&on){e.preventDefault();e.stopImmediatePropagation();on.cancel();}},true);
  /* ---- 拷貝好幾段 ---- */
  let CB=null;const picked=()=>prMulti.all(),withIn=L=>{const s=new Set(L.map(c=>c.id));let n;do{n=s.size;for(const c of P.clips)if(c.nest&&s.has(c.nest))s.add(c.id);}while(s.size>n);return P.clips.filter(c=>s.has(c.id));};
  function copy(){const L=withIn(picked());if(!L.length)throw new Error('先選片段');CB={from:Math.min(...L.map(c=>c.start)),L:L.map(cpClip)};window.__clipBoard=cpClip(L.find(c=>c.id===P.sel)||L[0]);return L;}
  function cut(){const L=copy(),lk=L.filter(trackLocked);if(lk.length)throw new Error('有片段在鎖住的軌道上，不能剪下');const s=new Set(L.map(c=>c.id));P.clips=P.clips.filter(c=>!s.has(c.id));P.sel=null;P._lbl='剪下';commit();return L.length;}
  function paste(at,ins){if(!CB&&ins&&window.__clipBoard)CB={from:window.__clipBoard.start,L:[cpClip(window.__clipBoard)]};if(!CB)throw new Error('還沒有拷貝片段');const t=at==null?P.t:+at,id=new Map(CB.L.map(c=>[c.id,uid++])),grp=new Map(),out=[];for(const k of CB.L){if(k.mid!=null&&!P.media.some(m=>m.id===k.mid))continue;const n=cpClip(k);n.id=id.get(k.id);n.start=t+k.start-CB.from;if(n.nest)n.nest=id.get(k.nest)||undefined;if(!n.nest)delete n.nest;for(const f of['ulk','ulkOf'])if(n[f]!=null){if(id.has(n[f]))n[f]=id.get(n[f]);else delete n[f];}if(n.grp){if(!grp.has(n.grp))grp.set(n.grp,uid++);n.grp=grp.get(n.grp);}delete n._s;delete n._d;delete n._vs;
        if(!TRACKS.some(q=>q.id===n.track))n.track=kindOf(n)==='a'?'A1':'V1';if(trackLocked(n))continue;out.push(n);}
    if(!out.length)throw new Error('沒有東西可以貼（素材不見了或軌道鎖住）');
    if(ins){/* 貼上插入：壓在插入點上的先切開，後面全部往後推 */const len=Math.max(...out.map(n=>n.start+n.dur))-t;for(const c of P.clips.filter(c=>!c.nest&&!trackLocked(c)&&c.start<t-.03&&c.start+c.dur>t+.03))CMDS['clip.split'].run({clip:c.id,at:t});for(const c of P.clips)if(!c.nest&&!trackLocked(c)&&c.start>=t-1e-4)c.start+=len;if(P.markers)P.markers=P.markers.map(k=>k.t>=t?{...k,t:k.t+len}:k);}for(const n of out)P.clips.push(n);const top=out.filter(n=>!n.nest);
    /* 整組一起找得到空位的地方：有一段會壓到別的就整組往後挪，間隔不變 */const mine=new Set(out.map(n=>n.id)),rest=P.clips.filter(c=>!mine.has(c.id)&&!c.nest);let sh=0;for(let i=0;i<200;i++){let d=0;for(const n of top){if(n.track==='V1'&&magnetOn)continue;const h=rest.find(k=>k.track===n.track&&n.start+sh<k.start+k.dur-1e-4&&k.start<n.start+sh+n.dur-1e-4);if(h)d=Math.max(d,h.start+h.dur-n.start-sh);}if(!d)break;sh+=d;}
    if(sh)for(const n of out)n.start+=sh;P.sel=top[0].id;P._lbl=(ins?'貼上插入 ':'貼上 ')+top.length+' 個片段';commit();if(top.length>1)prMulti.set(P.clips.filter(c=>top.some(n=>n.id===c.id)));const e=Math.max(...top.map(n=>n.start+n.dur));P.t=Math.min(e,total());sync();return{clips:top.map(n=>n.id),moved:+sh.toFixed(3)};}
  /* ---- 音量快捷鍵 ---- */
  const aud=()=>picked().filter(c=>c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).kind!=='image'&&!trackLocked(c)),dB=c=>20*Math.log10(Math.max(1e-4,c.vol==null?1:c.vol));
  function gain(L,f){if(!L.length)throw new Error('先選有聲音的片段');for(const c of L)c.vol=clamp(Math.pow(10,f(dB(c))/20),0,VMAX);P._lbl='音量';commit();buildProps();return L.map(c=>+dB(c).toFixed(1));}
  addEventListener('keydown',e=>{const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='range'&&a.type!=='checkbox'||a.isContentEditable||document.querySelector('dialog[open]')||exporting)return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey,go=f=>{e.preventDefault();e.stopImmediatePropagation();try{f();}catch(x){toast(x.message);}};
    if(mod&&!e.altKey&&!e.shiftKey){const P1=picked(),many=P1.length>1||P1.some(c=>c.kind==='nest');if(k==='c'){if(many)go(()=>toast('已拷貝 '+copy().filter(c=>!c.nest).length+' 個片段，按 Ctrl+V 貼在播放頭'));else CB=null;}else if(k==='x'&&P1.length)go(()=>{cut();toast('已剪下，按 Ctrl+V 貼在播放頭');});else if(k==='v'&&CB)go(()=>{const r=paste();if(r.moved)toast('那裡已經有東西，整組往後放 '+r.moved.toFixed(1)+' 秒');});return;}
    if(mod||e.altKey)return;if(e.code==='BracketLeft'||e.code==='BracketRight'){const d=(e.code==='BracketLeft'?-1:1)*(e.shiftKey?6:1);go(()=>{const v=gain(aud(),q=>Math.min(15,Math.max(-60,q+d)));toast('音量 '+(v[0]>0?'+':'')+v[0]+' dB'+(v.length>1?'（'+v.length+' 段）':''));});}
    else if(k==='g'&&!e.shiftKey)go(askGain);},true);
  async function askGain(){const L=aud();if(!L.length)return toast('先選有聲音的片段');const v=await rabyAsk('音量幾 dB？（0＝原本，-6＝小一半，最多 +15）',String(+dB(L[0]).toFixed(1)));if(v==null)return;const n=parseFloat(String(v).replace('−','-'));if(!isFinite(n))return toast('要打數字，例如 -6');gain(L,()=>Math.min(15,n));}window.prGainAsk=()=>askGain().catch(e=>toast(e.message));
  reg('clips.copy','拷貝選取的片段（好幾段、巢狀都可以）','',()=>({nocommit:true,result:{clips:copy().length}}));
  reg('clips.cut','剪下選取的片段','',()=>({nocommit:true,result:{clips:cut()}}));
  reg('clips.paste','貼上拷貝的片段（整組，間隔和軌道照原樣）','at（秒，不給＝播放頭）, insert（true＝後面往後推）',a=>({nocommit:true,result:paste(a.at,a.insert)}));
  reg('clip.gain','音量（dB）','db（直接設成幾 dB）或 by（加減幾 dB）',a=>{if(a.db==null&&a.by==null)throw new Error('要給 db 或 by');return{nocommit:true,result:gain(aud(),q=>Math.min(15,a.db!=null?+a.db:q+ +a.by))};});
})();

/* v542 素材庫一次選好幾個、只要影像／只要聲音、貼上插入：
   - 點一下選、Ctrl 點加減、Shift 點連續、Ctrl+A 全選看得到的、Delete 刪掉沒用到的；拖其中一個＝全部照選的順序接著放（Ctrl 放開＝插入）。選了好幾個時右鍵是整批的選單。
   - 來源監看下面選「影像＋聲音／只要影像／只要聲音」，插入、覆蓋、從監看畫面拖到時間軸都照它（edit() 的 only：'v'、'a'）。只要聲音＝影片素材放在聲音軌，本來就只出聲音。
   - Ctrl+Shift+V 貼上插入（後面往後推）、D 選播放頭上的那一段；圖片預設幾秒存 localStorage raby_pr_still。 */
(function(){
  const box=$('#binList'),K=new Set(),st=el('style');let last=null,focus=false;st.textContent='.media.bsel{outline:2px solid var(--acc2,#c9b2ff);outline-offset:-2px;border-radius:8px;background:color-mix(in srgb,var(--acc) 22%,transparent)}.srcMon .vw video,.srcMon .vw img{cursor:grab}.srcMon .ed button{white-space:nowrap;font-size:12px;padding:6px 4px}.srcMon .avSel{flex:none;width:92px;font-size:12px;padding:4px}';document.head.append(st);
  const key=r=>r.dataset.sid?'s'+r.dataset.sid:'m'+r.dataset.mid,rows=()=>[...box.querySelectorAll('.media')].filter(r=>r.style.display!=='none'),paint=()=>box.querySelectorAll('.media').forEach(r=>r.classList.toggle('bsel',K.has(key(r))));
  const item=k=>{if(k[0]==='s'){const s=(P.subs||[]).find(s=>s.id===k.slice(1)),m=s&&P.media.find(m=>m.id===s.of);return m&&!m.missing?{m,in:s.in,dur:s.out-s.in}:null;}const m=P.media.find(m=>m.id===+k.slice(1));return m&&!m.missing?{m,in:0,dur:m.kind==='image'?still():m.dur}:null;},items=()=>[...K].map(item).filter(Boolean);
  const _bb=buildBin;buildBin=function(){const r=_bb.apply(this,arguments);for(const k of[...K])if(!(k[0]==='s'?(P.subs||[]).some(s=>s.id===k.slice(1)):P.media.some(m=>m.id===+k.slice(1))))K.delete(k);paint();return r;};
  box.addEventListener('click',e=>{if(document.body.classList.contains('ph'))return;focus=true;const r=e.target.closest('.media');if(!r){if(e.target===box){K.clear();paint();}return;}const k=key(r);
    if(e.shiftKey&&last){const L=rows().map(key),a=L.indexOf(last),b=L.indexOf(k);if(a>=0&&b>=0){if(!e.ctrlKey&&!e.metaKey)K.clear();const s=a<b?1:-1;for(let i=a;i!==b+s;i+=s)K.add(L[i]);}}else if(e.ctrlKey||e.metaKey){K.has(k)?K.delete(k):K.add(k);last=k;}else{K.clear();K.add(k);last=k;}paint();});
  addEventListener('pointerdown',e=>{if(!e.target.closest||!e.target.closest('#bin,.binCtx,dialog'))focus=false;},true);
  addEventListener('keydown',e=>{if(!focus)return;const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)||document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if(mod&&!e.shiftKey&&k==='a'){rows().forEach(r=>K.add(key(r)));paint();}else if((e.key==='Delete'||e.key==='Backspace')&&K.size)delSel();else if(e.key==='Escape'&&K.size){K.clear();paint();}else return;e.preventDefault();e.stopImmediatePropagation();},true);
  /* ---- 整批 ---- */
  function delSel(){let n=0,u=0;for(const k of[...K])try{if(k[0]==='s'){P.subs=P.subs.filter(s=>s.id!==k.slice(1));n++;}else{CMDS['media.delete'].run({media:+k.slice(1)});n++;}K.delete(k);}catch(e){u++;}buildBin();try{window.__pr.auto.touch();}catch(e){}toast((n?'已從素材庫拿掉 '+n+' 個（電腦裡的檔案不會動）':'')+(u?(n?'；':'')+u+' 個時間軸上有用到，沒有刪':''));}
  box.addEventListener('contextmenu',e=>{const r=e.target.closest('.media');if(!r||K.size<2||!K.has(key(r)))return;e.preventDefault();e.stopImmediatePropagation();document.querySelectorAll('.binCtx').forEach(x=>x.remove());const c=el('div','binCtx'),A=(t,f)=>{const b=el('button','',t);b.onclick=async()=>{c.remove();try{await f();}catch(x){toast(x.message);}};c.append(b);};
    A('照順序接到時間軸最後（'+K.size+' 個）',()=>{const L=items();place_(L,{v:'V1',a:'A1',at:{v:trackEnd('V1'),a:trackEnd('A1')}});});A('移到資料夾…',async()=>{const v=await rabyChoose('移到哪個資料夾？',[['','未分類（不放資料夾）'],...P.bins.map(b=>[b,'📁 '+b]),['__new','＋ 新資料夾…']]);if(v==null)return;let to=v;if(v==='__new'){const n=await rabyAsk('新資料夾名稱','');if(!n||!n.trim())return;to=n.trim();CMDS['bin.folder'].run({action:'create',name:to});}CMDS['bin.move'].run({media:[...K].map(k=>k[0]==='s'?k.slice(1):+k.slice(1)),folder:to});buildBin();toast(to?'已移到「'+to+'」':'已移到未分類');});
    A('刪掉（有用到的會留著）',delSel);A('取消選取',()=>{K.clear();paint();});document.body.append(c);c.style.left=Math.min(e.clientX,innerWidth-c.offsetWidth-6)+'px';c.style.top=Math.min(e.clientY,innerHeight-c.offsetHeight-6)+'px';setTimeout(()=>addEventListener('pointerdown',function f(ev){if(!c.contains(ev.target))c.remove();removeEventListener('pointerdown',f,true);},true),0);},true);
  /* 一個接一個放。T={v 影片軌,a 聲音軌,at:{v,a}}，ins＝插入（先切開、後面往後推）。只記一步 */
  function place_(L,T,ins){L=L.filter(q=>!trackOf(q.m.kind==='audio'?T.a:T.v).lock);if(!L.length)throw new Error('這條軌道鎖住了');const kd=q=>q.m.kind==='audio'||q.only==='a'?'a':'v';
    if(ins){const h=hi,tot={v:0,a:0};const at={...T.at};L.forEach(q=>{const k=kd(q);prSource.edit('insert',{media:q.m.id,in:q.in,out:q.in+q.dur,at:at[k],track:T[k],only:q.only,move:false});at[k]+=q.dur;if(k==='v'&&T.v==='V1')at.a=Math.max(at.a,at.v-q.dur);});if(hi>h+1){hist.splice(h+1,hi-h-1);hi=h+1;}if(hist[hi])hist[hi].label='插入 '+L.length+' 個素材';if(window.rabyHist)rabyHist.refresh();return;}
    const at={...T.at},out=[];for(const q of L){const k=kd(q),m=q.m,c=mkClip(m,T[k],at[k]);c.in=m.kind==='image'?0:q.in;c.dur=q.dur;if(q.only==='v')c.mute=true;if(m.kind==='image'&&T[k]!=='V1'&&m.w&&m.h){c.fit='contain';c.scale=+Math.min(1,1/Math.min(P.w/m.w,P.h/m.h)).toFixed(3);}P.clips.push(c);place(c,null);at[k]=c.start+c.dur;out.push(c);}
    P.sel=out[0].id;P._lbl=out.length>1?'放進 '+out.length+' 個素材':'放進素材';commit();if(out.length>1)prMulti.set(out);return out.map(c=>c.id);}
  /* ---- 拖到時間軸：交給 v533 的位置預覽（prFeel.multi） ---- */
  box.addEventListener('dragstart',e=>{const r=e.target.closest&&e.target.closest('.media');if(!r)return;if(!K.has(key(r))||K.size<2){K.clear();K.add(key(r));last=key(r);paint();prFeel.multi=null;return;}const L=items();if(L.length<2)return;prFeel.multi=L;const g=el('div','',L.length+' 個素材');g.style.cssText='position:fixed;left:-300px;top:0;background:#6b46d9;color:#fff;padding:6px 12px;border-radius:8px;font:600 13px system-ui';document.body.append(g);try{e.dataTransfer.setDragImage(g,10,14);}catch(_){}setTimeout(()=>g.remove(),0);},true);
  prFeel.place=place_;
  /* 從來源監看的畫面拖 */
  document.addEventListener('pointerdown',e=>{const v=e.target.closest&&e.target.closest('.srcMon .vw');if(v)[...v.children].forEach(x=>x.draggable=true);},true);
  document.addEventListener('dragstart',e=>{if(!e.target.closest||!e.target.closest('.srcMon .vw'))return;const m=prSource.cur();if(!m)return;const{a,b}=prSource.io(m);e.dataTransfer.setData('text/raby-media',String(m.id));e.dataTransfer.effectAllowed='copy';prFeel.multi=[{m,in:a,dur:b-a,only:m.kind==='video'?prSource.only||'':''}];prFeel.start(prFeel.multi[0]);},true);
  addEventListener('dragend',()=>{prFeel.multi=null;},true);
  /* ---- 貼上插入、D 選播放頭上的片段 ---- */
  addEventListener('keydown',e=>{const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='range'&&a.type!=='checkbox'||a.isContentEditable||document.querySelector('dialog[open]')||exporting)return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if(mod&&e.shiftKey&&!e.altKey&&k==='v'){e.preventDefault();e.stopImmediatePropagation();try{CMDS['clips.paste'].run({insert:true});}catch(x){toast(x.message);}}
    else if(!mod&&!e.shiftKey&&!e.altKey&&k==='d'){e.preventDefault();e.stopImmediatePropagation();try{runCmd('clip.selectAtPlayhead',{});}catch(x){toast(x.message);}}},true);
  reg('clip.selectAtPlayhead','選播放頭上的那一段（先看選取的軌道，沒有就最上面的影片軌）','track',a=>{const L=P.clips.filter(c=>(P.openNest?c.nest===P.openNest:!c.nest)&&P.t>=c.start-1e-4&&P.t<c.start+c.dur-1e-4&&!(trackOf(c.track)||{}).hide),tr=(a&&a.track)||P.selTrack,o=TRACKS.map(t=>t.id),c=L.find(c=>c.track===tr)||L.sort((x,y)=>(kindOf(x)==='v'?0:1)-(kindOf(y)==='v'?0:1)||o.indexOf(x.track)-o.indexOf(y.track))[0];if(!c)throw new Error('播放頭這裡沒有片段');prMulti.set([c]);return{nocommit:true,result:{clip:c.id}};});
  /* ---- 圖片預設長度 ---- */
  function still(){const v=+localStorage.getItem('raby_pr_still');return v>=.1&&v<=600?v:3;}
  const _mk=mkClip;mkClip=function(m){const c=_mk.apply(this,arguments);if(m.kind==='image'&&c.dur===3)c.dur=still();return c;};
  reg('media.stillDuration','圖片放到時間軸預設幾秒','sec（0.1-600）',a=>{const v=+a.sec;if(!(v>=.1&&v<=600))throw new Error('要 0.1 到 600 秒');localStorage.setItem('raby_pr_still',String(v));return{nocommit:true,result:{sec:v}};});
  reg('bin.select','選素材庫裡的素材（可以好幾個）','media（id 或檔名的陣列，"all"＝看得到的全部，[]＝取消）',a=>{K.clear();if(a.media==='all')rows().forEach(r=>K.add(key(r)));else for(const v of[].concat(a.media||[])){const m=P.media.find(m=>m.id===+v||m.name===v||m.label===v);if(!m)throw new Error('找不到素材：'+v);K.add('m'+m.id);}paint();return{nocommit:true,result:{selected:K.size}};});
  reg('bin.toTimeline','把選取的素材照順序放到時間軸','at（秒，不給＝接在最後）, track, insert（true＝後面往後推）, media（不給＝素材庫選取的）',a=>{if(a.media)CMDS['bin.select'].run({media:a.media});const L=items();if(!L.length)throw new Error('先在素材庫選素材');const t=a.track&&trackOf(a.track),v=t&&t.kind==='v'?t.id:'V1',u=t&&t.kind==='a'?t.id:'A1',at=a.at==null?{v:trackEnd(v),a:trackEnd(u)}:{v:+a.at,a:+a.at};return{nocommit:true,result:{clips:place_(L,{v,a:u,at},a.insert)}};});
  window.prBinSel={get:()=>[...K],still};
})();

/* v543 剪輯常用動作：全螢幕看片（`）、循環播放（Ctrl+Alt+L）、E 把最近的剪接點拉到播放頭、Ctrl+←／→ 剪接點移一格（加 Shift 五格）、
   Ctrl+L 影像和聲音分開／接回、接回切開的地方（同一支影片連著的兩段變回一段）。
   剪接點＝選取的片段（沒選就選取的軌道、再來影片 1）離播放頭最近的那一頭；兩段接在一起時兩邊一起改（滾動修剪），不會留空隙。 */
(function(){
  const pv=$('#pv'),st=el('style');st.textContent='#pv:fullscreen,#pv.pvFull{background:#000!important}#pv.pvFull{position:fixed!important;inset:0;z-index:200}#pv:fullscreen .scopes,#pv:fullscreen .cmpBar,#pv.pvFull .scopes,#pv.pvFull .cmpBar{display:none}#pvEx{position:absolute;right:16px;top:calc(12px + env(safe-area-inset-top));z-index:5;display:none;background:#000a;color:#fff;border-radius:8px;padding:6px 12px;font-size:13px}#pv:fullscreen #pvEx,#pv.pvFull #pvEx{display:block;opacity:0;transition:opacity .25s}#pv.mvd #pvEx{opacity:1!important}';document.head.append(st);
  const ex=el('button','','離開全螢幕（Esc）');ex.id='pvEx';ex.onclick=()=>full(false);pv.append(ex);let mt=0;pv.addEventListener('pointermove',()=>{pv.classList.add('mvd');clearTimeout(mt);mt=setTimeout(()=>pv.classList.remove('mvd'),1500);});
  const isF=()=>document.fullscreenElement===pv||pv.classList.contains('pvFull');
  /* 留白 24 是給平常看的，全螢幕要貼滿 */const _f=fitCv;fitCv=function(){if(!isF())return _f();const s=Math.min(pv.clientWidth/P.w,pv.clientHeight/P.h);cv.style.width=Math.floor(P.w*s)+'px';cv.style.height=Math.floor(P.h*s)+'px';};
  function full(on){on=on==null?!isF():on;if(on===isF())return on;if(on){if(pv.requestFullscreen)pv.requestFullscreen().catch(()=>{pv.classList.add('pvFull');fitCv();draw.ok=false;});else pv.classList.add('pvFull');}else{if(document.fullscreenElement)document.exitFullscreen();pv.classList.remove('pvFull');}setTimeout(()=>{fitCv();draw.ok=false;},60);return on;}
  document.addEventListener('fullscreenchange',()=>{fitCv();draw.ok=false;});new ResizeObserver(()=>fitCv()).observe(pv);
  function near(){const s=sel(),tr=P.selTrack||'V1',L=s?[s]:P.clips.filter(c=>c.track===tr&&(P.openNest?c.nest===P.openNest:!c.nest));if(!L.length)throw new Error('先點選一個片段');let b=null;for(const c of L)for(const side of['l','r']){const t=side==='l'?c.start:c.start+c.dur,d=Math.abs(t-P.t);if(!b||d<b.d-1e-6)b={c,side,t,d};}
    /* v591：音樂後面沒有東西、播放頭在它中間時，要拉的是尾巴（把太長的音樂收到影片結束），不然會照距離拉到開頭 */
    if(s&&s.kind!=='nest'&&trackKind(s.track)==='a'&&b.side==='l'&&P.t>s.start+.5&&P.t<s.start+s.dur&&!adj(s,'r'))b={c:s,side:'r',t:s.start+s.dur,d:s.start+s.dur-P.t};return b;}
  const adj=(c,side)=>P.clips.some(k=>k!==c&&k.track===c.track&&(k.nest||0)===(c.nest||0)&&Math.abs(side==='l'?k.start+k.dur-c.start:k.start-c.start-c.dur)<.03);
  function edge(delta,label){const q=near(),c=q.c;if(trackLocked(c))throw new Error('這條軌道鎖住了');const d=delta==null?P.t-q.t:delta;if(Math.abs(d)<1e-4)throw new Error('剪接點已經在播放頭上');let r;
    if(adj(c,q.side))r=prTrim.roll(c,q.side,d);else{const o={start:c.start,dur:c.dur,in:c.in},L=P.clips.filter(k=>k!==c&&k.track===c.track&&(k.nest||0)===(c.nest||0));
      /* 旁邊是空的：波紋修剪會推後面的，這裡不要，所以自己算 */const src=hasSrc(c)&&c.kind!=='nest',sp=c.speed||1,m=src?mediaOf(c):null;if(c.kind==='nest')throw new Error('巢狀請直接拉頭尾');
      if(q.side==='r'){const nx=L.filter(k=>k.start>=c.start+c.dur-.03).reduce((a,k)=>Math.min(a,k.start),Infinity),mx=Math.min(nx-c.start,src?(m.dur-c.in)/sp:Infinity);c.dur=clamp(o.dur+d,.1,mx);r=c.dur-o.dur;}
      else{const pe=L.filter(k=>k.start+k.dur<=c.start+.03).reduce((a,k)=>Math.max(a,k.start+k.dur),0),lo=Math.max(pe,src?c.start-c.in/sp:0,0),s=clamp(o.start+d,lo,o.start+o.dur-.1);r=s-o.start;c.start=s;c.dur=o.dur-r;if(src)c.in=o.in+r*sp;}}
    if(Math.abs(r)<1e-4)throw new Error('這一頭沒有多的素材可以拉了');P._lbl=label;window.__tlForce=true;commit();return{clip:c.id,side:q.side,moved:+r.toFixed(3),wanted:+d.toFixed(3)};}
  /* 接回切開的地方 */
  function join(c){if(!c)throw new Error('先點選一個片段');const nx=k=>P.clips.find(n=>n!==k&&n.track===k.track&&(n.nest||0)===(k.nest||0)&&Math.abs(n.start-k.start-k.dur)<.03),ok=(a,b)=>a&&b&&a.mid!=null&&a.mid===b.mid&&(a.speed||1)===(b.speed||1)&&!!a.rev===!!b.rev&&!a.vr&&!b.vr&&!a.rev&&!a.ramp&&!b.ramp&&!a.remix&&!b.remix&&!a.kind&&!b.kind&&!b.tr&&(!hasSrc(a)||Math.abs(a.in+a.dur*(a.speed||1)-b.in)<.05);
    let a=c;for(;;){const p=P.clips.find(k=>ok(k,a)&&nx(k)===a);if(!p)break;a=p;}let n=0;for(;;){const b=nx(a);if(!ok(a,b))break;const D=a.dur,sh=L=>(L||[]).map(k=>({...k,t:k.t+D}));if(a.kf||b.kf)a.kf=[...(a.kf||[]),...sh(b.kf)];if(b.ek){const e={...(a.ek||{})};for(const p in b.ek)e[p]=[...(e[p]||[]),...sh(b.ek[p])];a.ek=e;a.ekn={...(b.ekn||{}),...(a.ekn||{})};}if(a.vk||b.vk)a.vk=[...(a.vk||[]),...(b.vk||[])];a.dur+=b.dur;a.fadeOut=b.fadeOut;a.outT=b.outT;P.clips=P.clips.filter(k=>k!==b);n++;}
    if(!n)throw new Error('旁邊沒有可以接回的片段（要是同一支影片切開、中間沒有剪掉的）');P.sel=a.id;P._lbl='接回切開的地方';window.__tlForce=true;commit();return{clip:a.id,joined:n};}
  const loopOn=v=>{P.loop=v==null?!P.loop:!!v;toast(P.loop?'循環播放：開'+(P.io?'（只播入點到出點）':''):'循環播放：關');return P.loop;};
  addEventListener('keydown',e=>{const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='range'&&a.type!=='checkbox'||a.isContentEditable||document.querySelector('dialog[open]')||exporting)return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey,go=f=>{e.preventDefault();e.stopImmediatePropagation();try{f();}catch(x){toast(x.message);}};
    if(e.code==='Backquote'&&!e.altKey)go(()=>full());else if(e.key==='Escape'&&pv.classList.contains('pvFull'))go(()=>full(false));
    else if(mod&&e.altKey&&k==='l')go(()=>loopOn());else if(mod&&!e.altKey&&!e.shiftKey&&k==='l')go(()=>{const c=sel();if(!c)throw new Error('先點選一個片段');const j=c.ulk||c.ulkOf;runCmd(j?'clip.relink':'clip.unlink',{clip:c.id});commit();toast(j?'影像和聲音接回去了':'影像和聲音分開了，可以各自移動、剪');});
    else if(mod&&!e.altKey&&/^Arrow(Left|Right)$/.test(e.key))go(()=>{const n=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?5:1),q=near(),on=q.d<1/(P.fps||30)*1.5;const r=edge(n/(P.fps||30),'剪接點移 '+Math.abs(n)+' 格');if(on){P.t=q.t+r.moved;sync();draw();}});
    else if(!mod&&!e.altKey&&!e.shiftKey&&k==='e')go(()=>{const r=edge(null,'剪接點拉到播放頭');if(Math.abs(r.moved-r.wanted)>.02)toast('素材只剩這麼多，拉到底了');});},true);
  const M=document.querySelector('#xport .xC');if(M&&window.rabyCompact){rabyCompact.icons.fullS='M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4';const b=el('button','icB','全螢幕');b.id='bFull';b.title='全螢幕看（`）';rabyCompact.icon(b,'fullS');b.onclick=()=>{full();b.blur();};M.append(b);}
  reg('view.fullscreen','全螢幕看片','on',a=>({nocommit:true,result:{on:full(a.on)}}));reg('play.loop','循環播放（有入點出點就只播那一段）','on',a=>({nocommit:true,result:{on:loopOn(a.on)}}));
  reg('clip.extendToPlayhead','把離播放頭最近的剪接點拉到播放頭','',()=>({nocommit:true,result:edge(null,'剪接點拉到播放頭')}));reg('clip.nudgeEdge','把離播放頭最近的剪接點移幾格','frames（正＝往後）',a=>({nocommit:true,result:edge((+a.frames||0)/(P.fps||30),'剪接點移 '+Math.abs(+a.frames||0)+' 格')}));
  reg('clip.join','接回切開的地方（同一支影片連著的片段變回一段）','clip',a=>({nocommit:true,result:join(a.clip!=null?cmdClip(a):sel())}));
  window.prPlus={full,edge,join,loopOn};
})();

/* v546 貼文稿變字幕：文稿切成一句一句，照聲音的停頓和字數排時間（不是語音辨識，不懂內容；講的跟文稿差很多就會對不準），或跟著播放按空白鍵一句一句打點。
   排時間：把講話的段落接成「只算講話的時間」，每一句該講多久照字數比例，切點盡量落在停頓上（動態規劃：句長差多少＋沒切在停頓上＋句子中間跨過長停頓，三種扣分加起來最小）。 */
(function(){
  const CJ=/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/;
  /* 念這句大概要多久（單位＝一個中文字） */const weight=s=>{let w=0;for(const m of s.match(/[A-Za-z\u00C0-\u024F']+|\d|[^\s]/gu)||[])w+=CJ.test(m)?1:/^\d$/.test(m)?1:/^[A-Za-z\u00C0-\u024F']/.test(m)?Math.max(1,m.length*.42):/[。！？!?；;…]/.test(m)?.8:/[，、,：:]/.test(m)?.5:0;return Math.max(.5,w);},
    wid=s=>{let w=0;for(const c of s)w+=/[\u1100-\uffe6]/.test(c)?1:.5;return w;};
  /* 照詞切（瀏覽器內建的斷詞），不要把「最好」切成兩半；英文、數字連在一起 */const SG=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('zh-Hant',{granularity:'word'}):null;
  function words(t){const o=[];for(const q of t.match(/[A-Za-z0-9\u00C0-\u024F'.%$-]+\s*|\s+|[^A-Za-z0-9\u00C0-\u024F'.%$\s-]+/gu)||[]){if(SG&&CJ.test(q))for(const s of SG.segment(q))o.push(s.segment);else if(CJ.test(q))o.push(...q);else o.push(q);}return o;}
  function lines(text,max=16){const out=[],trim=s=>s.replace(/^[\s，、。,；;：:]+|[\s，、。；;]+$/g,'').replace(/([^.])[.,:：]+$/,'$1').trim();
    for(const para of String(text||'').replace(/\r/g,'').split('\n')){const p=para.trim();if(!p)continue;if(wid(p)<=max){const t=trim(p);if(t)out.push(t);continue;}
      for(const sen of p.match(/[^。！？!?；;…]+[。！？!?；;…]*[」』”"）)]*/g)||[p]){let cur='';const flush=()=>{const t=trim(cur);if(t)out.push(t);cur='';};
        for(const cl of sen.match(/[^，、,：:]+(?:(?<=\d)[,:](?=\d)[^，、,：:]+)*[，、,：:]*/g)||[sen]){if(cur&&wid(trim(cur+cl))>max)flush();if(wid(trim(cl))<=max){cur+=cl;continue;}
          /* 沒有標點又太長：平均切，英文不切斷 */const tk=words(cl),n=Math.ceil(wid(cl)/max),lim=wid(cl)/n+1;for(const t of tk){if(cur&&(wid(cur+t.trim())>max||wid(cur)>=lim-1&&!/[，、。！？)）」』]/.test(t)))flush();cur+=t;}}
        flush();}}
    return out;}
  /* 哪些片段是講話的：指定的 → 選取的 → 標成人聲的 → 影片 1 的聲音 → 聲音軌 */
  const good=c=>{const m=c&&mediaOf(c);return!!(m&&m.kind!=='image'&&m.rms&&!c.mute&&!c.off&&!c.rev&&!c.vr);};
  function voice(id){const all=P.clips.filter(c=>good(c)&&(P.openNest?c.nest===P.openNest:!c.nest));if(id!=null){const c=all.find(c=>c.id===+id);if(!c)throw new Error('這段沒有聲音可以對');return[c];}const s=all.find(c=>c.id===P.sel);if(s&&!s.dlg)return all.filter(c=>c.track===s.track);const d=all.filter(c=>c.dlg);if(d.length)return d;const v=all.filter(c=>c.track==='V1'),au=all.filter(c=>kindOf(c)==='a').sort((a,b)=>b.dur-a.dur);/* v595：影片只有環境音、旁白在聲音軌時，用旁白 */const nar=v.length&&v.every(steady)&&au.find(c=>!steady(c));if(v.length&&!nar)return v;const g=nar||au[0];return g?all.filter(c=>c.track===g.track):[];}
  /* 幾乎沒有停頓＝音樂、環境音 */function steady(c){const m=mediaOf(c);if(!m||!m.rms)return true;const s=c.speed||1,L=m.rms.slice(Math.floor(c.in*40),Math.ceil((c.in+c.dur*s)*40));if(L.length<40)return false;const th=L.slice().sort()[Math.floor(L.length*.95)]*.05;let n=0;for(const v of L)if(v<th)n++;return n/L.length<.12;}
  function talk(list){const R=[];for(const c of list){let r=[];try{r=prSilence.speechRanges(c,{minGap:.16,pad:.04});}catch(e){continue;}for(const[a,b]of r)R.push([c.start+(a-c.in)/(c.speed||1),c.start+(b-c.in)/(c.speed||1)]);}R.sort((a,b)=>a[0]-b[0]);const o=[];for(const r of R){const l=o[o.length-1];if(l&&r[0]<l[1]+.02)l[1]=Math.max(l[1],r[1]);else o.push(r.slice());}return o;}
  function align(L,R){const T=R.reduce((s,r)=>s+r[1]-r[0],0),W=L.map(weight),sum=W.reduce((a,b)=>a+b,0),N=L.length;if(!(T>.2))throw new Error('聲音裡找不到講話的地方');if(T/N<.25)throw new Error('文稿太長了，這段聲音只有 '+T.toFixed(1)+' 秒的講話');
    /* 候選切點：停頓（gap 多長）＋每 0.1 秒一個 */const C=[{t:0,g:9}];let t=0;R.forEach((r,i)=>{const e=t+r[1]-r[0];for(let x=Math.ceil((t+.05)*10)/10;x<e-.05;x+=.1)C.push({t:x,g:0});t=e;C.push({t:e,g:i+1<R.length?R[i+1][0]-r[1]:9});});const M=C.length,gp=new Float64Array(M);for(let i=1;i<M;i++)gp[i]=gp[i-1]+(i<M-1&&C[i].g>.3?Math.min(1,C[i].g/.7):0);
    const pen=c=>c.g>0?.12*Math.max(0,1-c.g/.35):.55,rate=T/sum;let prev=new Float64Array(M).fill(Infinity);prev[0]=0;const from=[];let acc=0;
    for(let k=0;k<N;k++){const cur=new Float64Array(M).fill(Infinity),fr=new Int32Array(M).fill(-1),e=W[k]*rate;acc+=e;/* 只看該在的位置前後一段 */const win=Math.max(4,T*.12);for(let j=1;j<M;j++){if(k===N-1&&j!==M-1||Math.abs(C[j].t-acc)>win&&k!==N-1)continue;for(let i=j-1;i>=0;i--){const d=C[j].t-C[i].t;if(d>e*3+1.5)break;if(d<.2||prev[i]===Infinity)continue;const x=Math.log(d/e),v=prev[i]+x*x*2.2+pen(C[j])+(i<j-1?(gp[j-1]-gp[i])*.6:0);if(v<cur[j]){cur[j]=v;fr[j]=i;}}}from.push(fr);prev=cur;}
    if(prev[M-1]===Infinity)throw new Error('排不進去：文稿和聲音長度差太多');const B=[M-1];let j=M-1;for(let k=N-1;k>=0;k--){j=from[k][j];B.unshift(j);}
    const at=(x,end)=>{let s=0;for(let i=0;i<R.length;i++){const l=R[i][1]-R[i][0];if(end?x<=s+l+1e-6:x<s+l-1e-6)return R[i][0]+x-s;s+=l;}return R[R.length-1][1];};let snap=0;
    const out=L.map((text,k)=>{const a=C[B[k]],b=C[B[k+1]];if(k<N-1&&b.g>0)snap++;return{a:at(a.t,false),b:at(b.t,true),text};});
    /* 停頓很短就接著顯示，不要一閃一閃 */out.forEach((q,i)=>{const n=out[i+1],lim=n?n.a:q.b+.35;q.b=lim-q.b<.5?lim:q.b+.25;});return{items:out,snap};}
  function put(items,replace){if(replace)P.clips=P.clips.filter(c=>c.kind!=='text'||c.nest);const n0=P.clips.length;P._lbl='貼文稿變字幕';importItems(items,true);return P.clips.length-n0;}
  function fromScript(o){const L=o.lines||lines(o.text,o.max);if(!L.length)throw new Error('文稿是空的');const V=voice(o.clip);if(!V.length)throw new Error('時間軸上沒有講話的聲音。先放影片或錄音，或改用「跟著播放打點」');const r=align(L,talk(V));if(o.dry)return{items:r.items,snapped:r.snap};const n=put(r.items,o.replace);return{lines:L.length,added:n,snapped:r.snap};}
  /* ---- 跟著播放打點 ---- */
  let tap=null;function tapStart(L,replace){tapEnd(true);const box=el('div','tapBar');box.innerHTML='<div class="t1"></div><div class="t2"></div><div class="t3"><span></span><button data-u>退一句</button><button data-e>完成</button></div>';document.body.append(box);tap={L,i:-1,items:[],box,replace,t0:P.t};box.querySelector('[data-u]').onclick=()=>back();box.querySelector('[data-e]').onclick=()=>tapEnd();show();play();}
  function show(){const{box,i,L}=tap;box.querySelector('.t1').textContent=i<0?'開始講第一句時按空白鍵':L[i]||'';box.querySelector('.t2').textContent=L[i+1]?'下一句：'+L[i+1]:i>=0?'最後一句，講完再按一次':'';box.querySelector('span').textContent=Math.max(0,i+1)+'／'+L.length+'　空白鍵＝下一句，↓＝這句講完先空著，Backspace＝退一句，Esc＝完成';}
  function hit(blank){const T=tap,t=P.t;if(T.i>=0){const q=T.items[T.i];if(q&&q.b==null)q.b=t;}if(blank){show();return;}T.i++;if(T.i>=T.L.length){tapEnd();return;}T.items[T.i]={a:t,b:null,text:T.L[T.i]};show();}
  function back(){if(!tap||tap.i<0)return;const q=tap.items.pop();tap.i--;const p=tap.items[tap.i];if(p)p.b=null;seek(Math.max(0,(p?p.a:q.a)-1));if(!P.playing)play();show();}
  function tapEnd(drop){if(!tap)return;const T=tap;tap=null;T.box.remove();pause();if(drop)return;const it=T.items.filter(Boolean);it.forEach((q,i)=>{if(q.b==null)q.b=it[i+1]?it[i+1].a:Math.max(P.t,q.a+1.5);});const n=it.length?put(it.filter(q=>q.b-q.a>.05),T.replace):0;toast(n?'已放好 '+n+' 句字幕':'沒有打到點');return n;}
  addEventListener('keydown',e=>{if(!tap)return;const k=e.key;if(k===' '||k==='Enter')hit(false);else if(k==='ArrowDown')hit(true);else if(k==='Backspace')back();else if(k==='Escape')tapEnd();else return;e.preventDefault();e.stopImmediatePropagation();},true);
  /* ---- 視窗 ---- */
  function ui(){let d=document.querySelector('.scrDlg');if(!d){d=el('dialog','scrDlg');d.innerHTML='<h3>貼文稿變字幕</h3><textarea class="scrT" rows="9" placeholder="把旁白稿貼在這裡。一行太長會自動照標點切開。"></textarea><div class="row"><label>一句最多</label><select class="scrM"><option value="10">10 個字</option><option value="13">13 個字（直式影片）</option><option value="16">16 個字</option><option value="20">20 個字（橫式影片）</option></select><span class="scrN"></span></div><label class="chk"><input type="checkbox" class="scrR"> 換掉時間軸上原本的字幕</label><p class="scrI"></p><div class="foot"><button data-x>取消</button><button data-t title="一邊聽一邊按空白鍵，最準">跟著播放打點</button><button class="pri" data-a>自動排時間</button></div>';document.body.append(d);
      const T=d.querySelector('.scrT'),M=d.querySelector('.scrM'),n=()=>{const L=lines(T.value,+M.value);d.querySelector('.scrN').textContent=L.length?'會變成 '+L.length+' 句':'';d.querySelector('[data-a]').disabled=d.querySelector('[data-t]').disabled=!L.length;return L;};T.oninput=n;M.onchange=()=>{localStorage.setItem('raby_pr_scrmax',M.value);n();};T.onkeydown=e=>e.stopPropagation();d._n=n;d.querySelector('[data-x]').onclick=()=>d.close();const rep=()=>d.querySelector('.scrR').checked;
      d.querySelector('[data-a]').onclick=()=>{try{const r=fromScript({lines:n(),replace:rep()});d.close();toast('放好 '+r.added+' 句。時間是照停頓和字數排的，播一次看看，差一點的拖一下就好');}catch(e){d.querySelector('.scrI').textContent=e.message;}};
      d.querySelector('[data-t]').onclick=()=>{const L=n();if(!P.clips.length){d.querySelector('.scrI').textContent='時間軸上還沒有東西可以播';return;}d.close();if(P.t>=total()-.1)seek(0);tapStart(L,rep());};}
    d.querySelector('.scrM').value=localStorage.getItem('raby_pr_scrmax')||(P.h>P.w?'13':'16');d.querySelector('.scrR').checked=P.clips.some(c=>c.kind==='text');d.querySelector('.scrI').textContent='自動排時間是看聲音的停頓和字數，不是聽內容。現場有音樂或雜音時，用「跟著播放打點」比較準。';d._n();d.showModal();d.querySelector('.scrT').focus();}
  const st=el('style');st.textContent='.scrDlg{width:520px;max-width:94vw}.scrDlg textarea{width:100%;box-sizing:border-box;resize:vertical;line-height:1.6}.scrDlg .scrI,.scrDlg .scrN{font-size:12px;color:var(--mut)}.tapBar{position:fixed;left:50%;transform:translateX(-50%);top:64px;z-index:80;width:min(620px,94vw);background:var(--panel2,#26262b);border:1px solid var(--line);border-radius:14px;padding:12px 16px;box-shadow:0 12px 40px #0008;text-align:center}.tapBar .t1{font-size:20px;font-weight:700;min-height:28px}.tapBar .t2{font-size:13px;color:var(--mut);min-height:18px;margin:2px 0 8px}.tapBar .t3{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--mut)}.tapBar .t3 span{flex:1;text-align:left}';document.head.append(st);
  {const b=el('button','','貼文稿');b.id='subScript';b.title='把旁白稿貼上，自動切句、照聲音排時間';b.onclick=ui;$('#subAI').after(b);}
  reg('captions.fromScript','貼文稿變字幕：自動切句，照聲音的停頓和字數排時間（不是語音辨識）','text 或 lines（自己切好的陣列）, max（一句最多幾個字，預設 16）, clip（對哪一段的聲音）, replace（true＝換掉原本的字幕）, dry（true＝只列出時間）',a=>{const r=fromScript(a||{});return{nocommit:true,result:r};});
  reg('captions.import','匯入字幕檔（SRT、VTT、ASS、LRC）','text',a=>{const it=parseSubs(String(a.text||''));if(!it.length)throw new Error('讀不到字幕');const n=P.clips.length;importItems(it,true);return{nocommit:true,result:{added:P.clips.length-n}};});
  reg('captions.export','字幕存成檔案','format（srt、vtt、txt）, noDownload',a=>({nocommit:true,result:exportSubs(a.format||'srt',a.noDownload)}));
  window.prScript={ui,lines,fromScript,tapStart,tapEnd,weight,voice,talk,steady};
})();

/* v558 交錯掃描（1080i 攝影機）：動得快的地方邊緣會有梳子一樣的橫線。畫之前把上下兩行混在一起，預覽、匯出、截圖都一樣。素材 m.il＝要不要順過 */
(function(){const C=[null,null],get=(i,w,h)=>{const k=C[i]||(C[i]=document.createElement('canvas'));if(k.width!==w||k.height!==h){k.width=w;k.height=h;}const g=k.getContext('2d');g.globalCompositeOperation='source-over';g.globalAlpha=1;return[k,g];};
  /* 亮度混兩行（細節還在）；顏色在影片裡只有一半高，要混四行才不會留下彩色條紋 */
  const of=(src,sw,sh)=>{const w=Math.round(sw),h=Math.round(sh),[a,x]=get(0,w,h),[b,y]=get(1,w,h);x.drawImage(src,0,0,w,h);x.globalAlpha=.5;x.drawImage(src,0,1,w,h);x.globalAlpha=1;y.drawImage(a,0,0);y.globalAlpha=1/3;y.drawImage(a,0,-2);y.globalAlpha=.25;y.drawImage(a,0,2);y.globalAlpha=1;y.globalCompositeOperation='luminosity';y.drawImage(a,0,0);y.globalCompositeOperation='source-over';return b;};
  const _r=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){const m=c&&c.mid!=null&&src&&P.media.find(k=>k.id===c.mid);/* 已經縮小過的預覽檔沒有橫線了 */if(m&&m.il&&sh>=m.h*.98)src=of(src,sw,sh);return _r.call(this,x,W,H,c,src,sw,sh,t,sp);};
  reg('media.deinterlace','交錯掃描的影片（1080i）把梳子狀的橫線順掉；放攝影機的 .MTS 時會自動開','media, on（預設 true）',a=>{const m=P.media.find(k=>k.id===+a.media);if(!m||m.kind!=='video')throw new Error('先選一支影片素材');m.il=a.on===false||a.on==='false'?undefined:true;return{media:m.id,on:!!m.il};});
})();

/* v565 標題文字（從 Premiere 帶進來的標題、圖形）：跟圖卡同一招，素材是透明小圖「標題.png」，片段多 c.ttl={W,H 原本序列的大小,bg 整片顏色,it:[…]}。
   it 每一項是一段字 {t,font,fs,col,sc 外框色,sw,bg 底色,bgo,bgs 底色留邊,al 0 左 1 右 2 中,w 框寬（0＝不換行）,lead,p 位置,s 縮放,r 旋轉,o 不透明,a 錨點} 或一個形狀 {shape:{pts,fill,stroke,sw},…}。
   p 是畫面的 0-1，單位、行為跟 Premiere 的基本圖形一樣：靠左的字 p 在第一行基準線的左邊；有框寬時 p 是框的左上角。位置縮放、關鍵影格、淡入淡出照「畫面」那段再疊上去。
   字型用檔案裡記的名字（PostScript 名）在這台電腦上找，沒裝就用系統字。 */
const TTL_NAME='標題.png';
const isTtlClip=c=>!!c&&!!c.ttl&&c.kind!=='text'&&c.kind!=='nest';
(function(){
  let buf=null;const FF=new Map();
  function fam(n){if(!n)return'';let f=FF.get(n);if(f===undefined){f='';FF.set(n,'');const id='raby-ps-'+FF.size;try{const q=new FontFace(id,'local("'+n.replace(/["\\]/g,'')+'")');q.load().then(()=>{document.fonts.add(q);FF.set(n,'"'+id+'"');draw.ok=false;P.playing||window.draw&&draw();}).catch(()=>{});}catch(e){}}return FF.get(n);}
  const FB='"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif';
  const css=t=>{const n=t.font||'',f=fam(n),b=/black|heavy/i.test(n)?900:/bold|semibold|demi|w[6-9]/i.test(n)?700:400;return(t.bi||!f&&/italic|oblique/i.test(n)?'italic ':'')+(t.bb||!f?Math.max(b,t.bb?700:0):400)+' '+t.fs+'px '+(f?f+',':'')+FB;};
  function wrap(x,t){const out=[];for(const L of String(t.t).split(/\r\n|[\r\n\u2028\u0003]/)){if(!(t.w>0)){out.push(L);continue;}let c='';for(const q of L.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]|\s+|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+/g)||['']){if(c&&x.measureText(c+q).width>t.w+1&&!/^\s/.test(q)){out.push(c.replace(/\s+$/,''));c=q;}else c+=q;}out.push(c);}return out;}
  /* K＝標題自己的關鍵影格（片段開始後的秒數） */const ev=(q,lt,d)=>{if(!q||q.v==null)return d;const K=q.K;if(!K)return q.v;if(lt<=K[0].t)return K[0].v;const Z=K[K.length-1];if(lt>=Z.t)return Z.v;let i=0;while(K[i+1].t<=lt)i++;const a=K[i],b=K[i+1],u=rabyEase.at(a.e,(lt-a.t)/Math.max(1e-6,b.t-a.t));return Array.isArray(a.v)?a.v.map((v,j)=>v+(b.v[j]-v)*u):a.v+(b.v-a.v)*u;};
  function drawIt(x,t,W,H,lt){const p=ev(t.p,lt,[.5,.5]),a=ev(t.a,lt,[0,0]),s=ev(t.s,lt,100)/100,r=ev(t.r,lt,0),o=ev(t.o,lt,100)/100;x.save();x.globalAlpha*=Math.max(0,Math.min(1,o));x.translate(p[0]*W,p[1]*H);x.rotate(r*Math.PI/180);x.scale(s,s);x.translate(-a[0]*W,-a[1]*H);
    if(t.shape){const S=t.shape,P0=S.pts,n=P0.length;x.beginPath();x.moveTo(P0[0][0],P0[0][1]);for(let i=1;i<=(S.closed?n:n-1);i++){const A=P0[i-1],B=P0[i%n];/* 每點存（點、把手 1、把手 2），離下一點近的那支當出去的 */const d=(u,k)=>Math.hypot(u[k]-B[0],u[k+1]-B[1]),oA=d(A,2)<d(A,4)?2:4,e=(k)=>Math.hypot(B[k]-A[0],B[k+1]-A[1]),iB=e(2)<e(4)?2:4;x.bezierCurveTo(A[oA],A[oA+1],B[iB],B[iB+1],B[0],B[1]);}if(S.closed)x.closePath();
      if(S.fill!=='none'){x.fillStyle=S.fill;x.fill();}if(S.stroke!=='none'&&S.sw>0){x.strokeStyle=S.stroke;x.lineWidth=S.sw;x.stroke();}x.restore();return;}
    x.font=css(t);x.textBaseline='alphabetic';x.textAlign='left';x.lineJoin='round';if('letterSpacing'in x)x.letterSpacing=((t.tr||0)/1000*t.fs).toFixed(2)+'px';
    const L=wrap(x,t),lh=t.lead>t.fs*.5?t.lead:t.fs*1.2+(t.lead||0),ws=L.map(q=>x.measureText(q).width),mw=Math.max(1,...ws),y0=t.w>0?t.fs*.88:0,lx=i=>{const f=t.al===2?.5:t.al===1?1:0;return t.w>0?(t.w-ws[i])*f:-ws[i]*f;};
    if(t.bg){const m=t.bgs||0,X0=Math.min(...ws.map((_,i)=>lx(i)))-m-t.fs*.12;x.save();x.globalAlpha*=t.bgo==null?1:t.bgo;x.fillStyle=t.bg;const hh=lh*(L.length-1)+t.fs*1.2+m*2,rr=(t.bgr||0)/100*hh/2;x.beginPath();x.roundRect(X0,y0-t.fs*.95-m,mw+m*2+t.fs*.24,hh,Math.max(0,rr));x.fill();x.restore();}
    L.forEach((q,i)=>{const X=lx(i),Y=y0+i*lh;if(t.sv&&t.sw>0){x.strokeStyle=t.sc;x.lineWidth=t.sw*2;x.strokeText(q,X,Y);}if(t.fill!==false){x.fillStyle=t.col;x.fillText(q,X,Y);}});x.restore();}
  function drawT(c,lt,k){const W=Math.max(2,Math.round(P.w*k)),H=Math.max(2,Math.round(P.h*k));if(!buf)buf=document.createElement('canvas');if(buf.width!==W||buf.height!==H){buf.width=W;buf.height=H;}const x=buf.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.clearRect(0,0,W,H);const T=c.ttl;if(T.bg){x.fillStyle=T.bg;x.fillRect(0,0,W,H);}
    const s=Math.min(W/T.W,H/T.H);x.setTransform(s,0,0,s,(W-T.W*s)/2,(H-T.H*s)/2);/* 檔案裡後面的效果畫在上面 */for(const t of T.it)drawIt(x,t,T.W,T.H,lt);return buf;}
  const _dv=drawVisual;drawVisual=function(c,sp){if(!isTtlClip(c))return _dv.apply(this,arguments);const lt=P.t-c.start;if(lt<0||lt>c.dur)return;const k=Math.min(2,Math.max(.1,ctx.getTransform().a||1)*Math.max(1,c.scale||1)),b=drawT(c,lt,k),keep=c.fit;c.fit='cover';try{renderClip(ctx,P.w,P.h,c,b,b.width,b.height,P.t,sp);}finally{c.fit=keep;}};
  async function media(){const get=()=>P.media.filter(x=>x.name===TTL_NAME&&x.kind==='image'&&!x.missing).pop();let m=get();if(!m){const c=document.createElement('canvas');c.width=16;c.height=9;const b=await new Promise(r=>c.toBlob(r,'image/png'));await importMedia([new File([b],TTL_NAME,{type:'image/png'})]);m=get();}if(!m)throw new Error('標題做不出來');return m;}
  const st=(q,it)=>q?{v:q.v,...(q.K?{K:q.K.map(k=>({t:+((k.t-(it.kin||0))*it.dur/(it.klen||it.dur)).toFixed(3),v:k.v,e:k.e}))}:{})}:null;
  const from=(it,S)=>({W:S.W,H:S.H,it:it.ttl.map(t=>{const q={...t};for(const k of['p','s','r','o','a'])q[k]=st(t[k],it);if(q.t!=null)q.t=q.t.replace(/\r\n?|[\u2028\u0003]/g,'\n').replace(/\n+$/,'');return q;})});
  const txts=c=>c.ttl.it.filter(t=>t.t!=null);
  function set(c,a){if(!isTtlClip(c))throw new Error('要先選一段標題');const T={...c.ttl,it:c.ttl.it.map(t=>({...t}))},L=T.it.filter(t=>t.t!=null),i=a.index||0,ok=v=>{if(!/^#[0-9a-f]{6}$/i.test(v))throw new Error('顏色要用 #色碼');return v;};if(a.texts)a.texts.forEach((v,k)=>{if(v!=null&&L[k])L[k].t=String(v);});const t=L[i];
    if(t){if(a.text!=null)t.t=String(a.text);if(a.size!=null)t.fs=numv(a.size,4,2000,t.fs);if(a.color)t.col=ok(a.color);if(a.font!=null)t.font=String(a.font);if(a.align!=null){const al={left:0,right:1,center:2}[a.align];if(al==null)throw new Error('align 要是 left、center、right');t.al=al;}if(a.outline!=null){t.sv=a.outline!=='none';if(t.sv)t.sc=ok(a.outline);t.sw=t.sw||4;}if(a.bg!=null)t.bg=a.bg==='none'?null:ok(a.bg);}else if(a.bg)T.bg=ok(a.bg);c.ttl=T;return T;}
  window.prTitle={media,from,set,draw:drawT,is:isTtlClip};
  reg('title.set','改標題的字、大小、顏色、對齊（從 Premiere 帶進來的標題）','clip（不給＝選取的）, index（第幾段字，從 0）, text, texts（全部）, size, color, font, align（left／center／right）, outline（#色碼或 none）, bg（#色碼或 none）',a=>{a=a||{};const c=a.clip?P.clips.find(x=>x.id===+a.clip):sel(),r=set(c,a);P._lbl='改標題';return r.it.filter(t=>t.t!=null).map(t=>t.t);});
  const lab=c=>{const t=txts(c)[0];return t?'T '+t.t.replace(/\s+/g,' ').slice(0,24):c.ttl.bg?'■ 色塊':'◆ 圖形';};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const c=sel();if(!isTtlClip(c))return;const B=$('#props'),hd=B.querySelector('.ptl')||B.querySelector('h4'),hs=hd&&(hd.querySelector('span')||hd);if(hs)hs.textContent=txts(c).length?'標題文字':c.ttl.bg?'色塊':'圖形';const box=el('div','ttlBox');box.style.cssText='margin:4px 0 10px;display:grid;gap:8px';
    const go=(a,re)=>{try{set(c,a);P._lbl='改標題';commit();draw.ok=false;buildTL();if(re)buildProps();}catch(e){toast(e.message);}};
    if(c.ttl.bg){const i=el('input');i.type='color';i.value=c.ttl.bg;i.onchange=()=>{c.ttl={...c.ttl,bg:i.value};P._lbl='改色塊顏色';commit();};box.append(uiRow('整片顏色',i));}
    txts(c).forEach((t,i)=>{const a=el('textarea');a.rows=Math.min(5,t.t.split('\n').length+1);a.value=t.t;a.dataset.ttl=i;a.style.cssText='width:100%;box-sizing:border-box;resize:vertical';let tm=0;a.oninput=()=>{set(c,{index:i,text:a.value});draw.ok=false;clearTimeout(tm);tm=setTimeout(()=>{P._lbl='改標題';commit();},500);};
      const r=el('div');r.style.cssText='display:flex;gap:6px;align-items:center';const n=el('input');n.type='number';n.min=4;n.max=2000;n.value=Math.round(t.fs);n.style.width='70px';n.title='字的大小（像素）';n.dataset.ttlSize=i;n.onchange=()=>go({index:i,size:+n.value});const k=el('input');k.type='color';k.value=t.col;k.title='顏色';k.dataset.ttlCol=i;k.onchange=()=>go({index:i,color:k.value});
      const s=el('select');[['left','靠左'],['center','置中'],['right','靠右']].forEach(([v,x])=>s.append(new Option(x,v)));s.value=['left','right','center'][t.al]||'left';s.onchange=()=>{go({index:i,align:s.value});s.blur();};r.append(n,k,s);box.append(a,r);});
    if(hd){box.style.order=hd.style.order||'';hd.after(box);}else B.prepend(box);};
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);document.querySelectorAll('.clip[data-id]').forEach(d=>{const c=clipAt(+d.dataset.id);if(!isTtlClip(c))return;if(d.firstChild&&d.firstChild.nodeType===3)d.firstChild.nodeValue=lab(c);d.style.background='repeating-linear-gradient(135deg,#8a5fb0 0 8px,#7a52a0 8px 16px)';});return r;};
})();
/* v565 直接打開 Premiere 專案檔（.prproj，shared/prproj.js 讀）＋素材資料夾一次接上 */
(function(){
  const PJ=/\.prproj$/i,XM=/\.(xml|fcpxml)$/i;let last=null;
  async function openFile(f,o){o=o||{};const D=await rabyPrproj.open(f);if(!D.list.length)throw new Error('這個專案裡沒有放了片段的序列');let id=o.sequence;if(id==null&&!o.auto&&D.list.length>1){const t=s=>tcStr(s).replace(/\.\d+$/,'');id=await rabyChoose('要打開哪一個序列？',D.list.slice(0,12).map(s=>[s.id,s.name,t(s.dur)+'，'+s.n+' 段'+(s.nested?'（被別的序列用到）':'')]));if(!id)return null;}
    const q=D.read(id),r=await prXml.importR(q);r.sequences=D.list.map(s=>s.name);last=r;return r;}
  const sum=r=>'已打開「'+r.name+'」：'+r.video+' 段畫面'+(r.audio?'、'+r.audio+' 段聲音':'')+(r.titles?'、'+r.titles+' 個標題':'')+(r.captions?'、'+r.captions+' 句字幕':'')+(r.nests?'、'+r.nests+' 個巢狀':'');
  /* 結果視窗：缺幾個素材、什麼沒帶進來；素材用「選資料夾」一次接上 */
  function report(r){let d=document.querySelector('.pjDlg');if(d)d.remove();d=el('dialog','pjDlg');const miss=()=>P.media.filter(m=>m.missing&&P.clips.some(c=>c.mid===m.id));d.append(el('h3','',sum(r)));const m0=el('div','pjMiss');d.append(m0);
    if(r.notes.length){const u=el('ul');r.notes.slice(0,10).forEach(n=>u.append(el('li','',n)));const h=el('div','','要留意的地方');h.style.fontWeight='700';d.append(h,u);}
    const row=el('div','pjRow'),bF=el('button','pri','選素材資料夾…'),bS=el('button','','只選檔案…'),bX=el('button','','完成');bF.type=bS.type=bX.type='button';row.append(bF,bS,bX);d.append(row);
    const up=()=>{const L=miss();m0.textContent=L.length?'還缺 '+L.length+' 個素材：'+[...new Set(L.map(m=>m.name))].slice(0,6).join('、')+(L.length>6?'…':'')+'。選放素材的資料夾，會照檔名自動接上。':'素材都接上了，可以開始剪。';bF.style.display=bS.style.display=L.length?'':'none';};up();
    const pick=dir=>{const i=document.createElement('input');i.type='file';i.multiple=true;if(dir)i.webkitdirectory=true;i.onchange=async()=>{m0.textContent='正在接素材…';const n=await link([...i.files]);up();if(!n&&miss().length)m0.textContent='這裡面沒有需要的檔案。'+m0.textContent;};i.click();};bF.onclick=()=>pick(true);bS.onclick=()=>pick(false);bX.onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
  /* 只拿缺的那些，資料夾裡其他檔不會塞進素材庫。攝影機的 .MTS 會先換成 .mp4，所以改名後也要認得 */
  async function link(files){const lo=s=>s.toLowerCase().normalize('NFC'),need=new Set(P.media.filter(m=>m.missing).map(m=>lo(m.name))),L=files.filter(f=>need.has(lo(f.name)));if(!L.length)return 0;const n0=P.media.filter(m=>m.missing).length;await _im(L);sync&&sync();buildTL();buildProps();draw.ok=false;return n0-P.media.filter(m=>m.missing).length;}
  const _im=importMedia;importMedia=async function(files){const L=[...files],pj=L.find(f=>PJ.test(f.name));if(!pj)return _im(L);const rest=L.filter(f=>f!==pj&&!PJ.test(f.name));if(P.clips.length&&!(await rabyConfirm('打開專案會取代目前的時間軸（可以按復原回來），要繼續嗎？')))return;try{const r=await openFile(pj);if(!r)return;if(rest.length)await link(rest);report(r);}catch(e){toast('打不開：'+e.message);}};
  /* 「開啟專案」也收 Premiere、Final Cut 的檔 */
  {const f=$('#fPrj'),old=f.onchange;f.accept='.json,application/json,.prproj,.xml,.fcpxml';f.onchange=async e=>{const q=e.target.files[0];if(q&&PJ.test(q.name)){e.target.value='';return importMedia([q]);}if(q&&XM.test(q.name)){e.target.value='';try{if(P.clips.length&&!(await rabyConfirm('打開專案會取代目前的時間軸（可以按復原回來），要繼續嗎？')))return;const t=await q.text(),r=/<fcpxml[\s>]/.test(t.slice(0,3000))?await prFcpxml.importFcp(t):await prXml.importXml(t);report(r);}catch(x){toast('打不開：'+x.message);}return;}return old.call(f,e);};}
  window.prProj={open:openFile,report,link,last:()=>last};
  reg('project.openPrproj','直接打開 Premiere 專案檔（.prproj）：片段、軌道、位置縮放、關鍵影格、轉場、音量、標題、字幕、巢狀都帶進來，取代目前時間軸','file 或 url, sequence（序列名稱，不給＝最長的）',async a=>{a=a||{};let f=a.file;if(!f&&a.url){const q=await fetch(a.url);if(!q.ok)throw new Error('抓不到檔案');f=await q.blob();}if(!f)throw new Error('要給 file 或 url');return{nocommit:true,result:await openFile(f,{sequence:a.sequence,auto:true})};});
  const s=el('style');s.textContent='.pjDlg{width:520px;max-width:94vw}.pjDlg h3{margin:0 0 10px;font-size:15px;line-height:1.5}.pjDlg ol,.pjDlg ul{margin:4px 0 12px;padding-left:18px;font-size:13px;line-height:1.6;color:var(--mut)}.pjDlg .pjMiss{margin:0 0 12px;line-height:1.6}.pjRow{display:flex;gap:8px;flex-wrap:wrap}';document.head.append(s);
})();
/* v574 選字型時先在畫面上看效果（shared/fontpick.js 滑過清單時呼叫；只試字幕整段的字型） */
(function(){let L=null;window.RABY_FONT_LIVE={text:()=>{const c=sel();return c&&c.kind==='text'?c.text:'';},begin(){const c=sel();if(!c||c.kind!=='text'||trackLocked(c))return false;L={c,f:c.font};},set(v){if(L)L.c.font=v;},end(){if(L){L.c.font=L.f;L=null;}}};})();
/* ===== v575 對齊到格、波紋修剪帶著其他軌道 =====
   1. 所有片段的頭尾都落在「格」上（prRate／gq）：commit() 最外層先跑 grid()。同一支素材連著切開的、從左邊修剪的，起點挪多少素材入點就跟著挪多少，內容不會跳；挪不到一格。巢狀只在自己被動過時對齊，裡面的片段照常。
      播放頭（seek、暫停）、拖曳也直接落在格上，所以切開、Q／W、入點出點都是整格，給 Premiere 的檔不會差一格。
   2. rippleOthers(這條軌道, 拿掉的那段 a～b)：波紋刪除、Q／W、補空隙時，其他沒鎖的軌道後面的片段一起往前，字幕、旁白、疊圖才不會跟畫面錯開。那條軌道沒有位置（例如整條配樂）就留著不動，回傳軌道名字。影片 1 開著自動靠攏時本來就不留空隙，別的軌道波紋不會動到它。分開的聲音（ulkOf）由 prLink 的 follow() 帶，這裡不重複。
   3. 畫面格數：P.fps＋P.ntsc，屬性面板「專案」可以選；放進第一支影片時跟影片一樣（60／120 格的對半取到 30 以下）。使用者選過（P.fpsT）就不再自動改。匯出預設用同一個。 */
function stuckMsg(L){return L&&L.length?'。'+L.join('、')+'沒有位置，留在原來的地方':'';}
function underHead(){const t=P.t,on=c=>(P.openNest?c.nest===P.openNest:!c.nest)&&t>c.start+1e-4&&t<c.start+c.dur-1e-4,s=sel();if(s&&on(s))return s;const L=P.clips.filter(c=>on(c)&&!trackLocked(c));return L.find(c=>c.track===P.selTrack)||L.find(c=>c.track==='V1')||L.filter(c=>trackKind(c.track)==='v')[0]||L[0]||null;}
function rippleOthers(track,a,b){const d=b-a,own=track instanceof Set?track:new Set([track]),stuck=[];if(!(d>1e-4))return stuck;for(const T of TRACKS){if(own.has(T.id)||T.lock||T.id==='V1'&&magnetOn)continue;const all=P.clips.filter(c=>c.track===T.id&&!c.nest),L=all.filter(c=>c.start>=b-1e-4&&!c.ulkOf);if(!L.length)continue;const pre=all.filter(c=>c.start<b-1e-4).reduce((m,c)=>Math.max(m,c.start+c.dur),0),first=Math.min(...L.map(c=>c.start));if(first-d<pre-1e-3){stuck.push(T.name);continue;}for(const c of L)c.start=Math.max(0,c.start-d);}return stuck;}
window.prFps=(function(){
  const LIST=[23.976,24,25,29.97,30,50,59.94,60],exact=v=>/^(23\.976|29\.97|59\.94)$/.test(String(v))?Math.round(v)*1000/1001:+v,name=()=>{const f=Math.round(P.fps||30);return String(P.ntsc?({24:23.976,30:29.97,60:59.94}[f]||f):f);};
  function grid(){const prev=new Map(((hist[hi]||{}).clips||[]).map(c=>[c.id,c])),r=prRate();let n=0;const touch=c=>c.kind!=='text'&&c.kind!=='nest'&&hasSrc(c)&&c.in!=null&&!c.rev&&!c.ramp;
    const J=[];for(const c of P.clips){if(c.kind==='nest'&&c._s!=null&&Math.abs(c.start-c._s)<1e-6&&Math.abs(c.dur-c._d)<1e-6)continue;const s=gq(c.start),e=Math.max(s+1/r,gq(c.start+c.dur));if(Math.abs(s-c.start)>1e-7||Math.abs(e-c.start-c.dur)>1e-7)J.push([c,s,e]);}
    const ends=J.length&&P.clips.map(k=>touch(k)?{c:k,e:k.start+k.dur,o:k.in+k.dur*(k.speed||1)}:null).filter(Boolean);
    for(const[c,s,e]of J){const dl=s-c.start;if(Math.abs(dl)>1e-7&&touch(c)){const o=prev.get(c.id),sp=c.speed||1,trim=o&&Math.abs(o.in-c.in)>1e-6&&Math.abs((c.start-o.start)*sp-(c.in-o.in))<1e-3,cut=ends.some(k=>k.c!==c&&k.c.mid===c.mid&&k.c.track===c.track&&Math.abs(k.e-c.start)<1e-3&&Math.abs(k.o-c.in)<1e-3);if(trim||cut)c.in=Math.max(0,c.in+dl*sp);}
      c.start=s;c.dur=e-s;n++;}return n;}
  const _c=commit;commit=function(){try{grid();}catch(e){console.warn(e);}return _c.apply(this,arguments);};
  function set(v,quiet){const x=LIST.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a);if(Math.abs(x-v)>.02)throw new Error('畫面格數可以選：'+LIST.join('、'));P.fps=Math.round(x);P.ntsc=!Number.isInteger(x);if(!quiet)P.fpsT=true;P._lbl='畫面格數 '+x;P.t=gq(P.t);if(P.clips.length)commit();else if(window.rabyHist)rabyHist.refresh();buildProps();return x;}
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{if(!sel()&&!P.selTrack){const row=[...$('#props').querySelectorAll('.row')].find(e=>/^畫面/.test(e.textContent)&&e.querySelector('select,span'));if(row&&!$('#pFps')){const s=el('select');s.id='pFps';LIST.forEach(v=>s.append(new Option('每秒 '+v+' 格',String(v))));s.value=name();s.title='第一支影片放進來時會自動選。剪接點都對齊到格';s.onchange=()=>{try{set(+s.value);}catch(e){toast(e.message);}};const q=uiRow('格數',s);q.style.order=row.style.order;row.after(q);}}}catch(e){console.warn(e);}return r;};
  /* 第一支影片決定格數 */
  const _im=importMedia;importMedia=async function(){const had=P.media.some(m=>m.kind==='video')||P.clips.length,r=await _im.apply(this,arguments);if(!had&&!P.fpsT&&window.rabyVid){const m=P.media.find(m=>m.kind==='video'&&m.url);if(m)(async()=>{try{const I=await rabyVid.info(m.url);if(!(I.N>8))return;let f=(I.N-1)/(I.T[I.N-1]-I.T[0]);const f0=f;while(f>30.5)f/=2;const x=[23.976,24,25,29.97,30].find(v=>Math.abs(exact(v)-f)<.008);if(!x||String(x)===name()||P.fpsT)return;set(x,true);/* 不另外跳提示：專案面板看得到，也不會蓋掉「畫面比例照第一支影片」那句 */}catch(e){}})();}return r;};
  buildProps();/* 一開啟就要看得到格數 */
  reg('project.fps','畫面格數（每秒幾格），剪接點都對齊到格','fps（'+LIST.join('、')+'）',a=>({nocommit:true,result:set(+a.fps)}));
  return{LIST,exact,name,grid,set};
})();

/* ===== v576 直接在畫面上調位置、大小、角度 =====
   1. 停著時點畫面＝選最上面那一段（字幕、LOGO、子母畫面、影片）；點到圖片透明的地方會往下找。鎖住、隱藏的軌道點不到。
      已經選到而且播放頭上看得到的那段，點在框裡（外擴 6 像素）優先拖它。佔滿整個畫面的底片第一下只選取，選到之後才拖得動，免得不小心把底片移走。
   2. 框（#pvBox，放在 #pv 裡，不會進匯出）：拖四角＝等比例放大縮小（中心不動），角落外面一圈＝旋轉（Shift 每 15 度），拖裡面＝移動（Shift 鎖水平垂直）。
      移動時會吸到畫面正中間、四邊（6 像素內，按住 Ctrl 不吸），粉紅線是對齊線。文字的四角改的是字級。
   3. 框的大小：影片圖片用素材尺寸算（跟 renderClip 同一套：fit、縮放、位置、旋轉、裁切、圓形）；文字是真的畫一次小圖量出來的，所以逐段樣式、範本都準。「貼到四個角」的片段用它自己的四個點，這裡不畫框。
   4. 點兩下文字＝跳到右邊改字（全選，直接打就換掉，畫面同步變）。 */
(function(){
  const pv=$('#pv'),ns='http://www.w3.org/2000/svg',sv=document.createElementNS(ns,'svg'),st=el('style');sv.id='pvBox';sv.setAttribute('width','100%');sv.setAttribute('height','100%');
  const ROT='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16A8 8 0 0 1 18 7M18 7l-5-.6M18 7l-.8 5" stroke="#fff" stroke-width="4.5"/><path d="M6 16A8 8 0 0 1 18 7M18 7l-5-.6M18 7l-.8 5" stroke="#111" stroke-width="2"/></g></svg>')+'") 12 12,grab';
  st.textContent='#pvBox{position:absolute;inset:0;z-index:4;pointer-events:none;overflow:hidden}#pvBox .bx{fill:none;stroke:#fff;stroke-width:1.25;filter:drop-shadow(0 0 1px #000c)}#pvBox .hv{fill:none;stroke:var(--acc2,#c9b2ff);stroke-width:1.25;opacity:.85}#pvBox .hd{fill:#fff;stroke:#0009;stroke-width:1;pointer-events:none}#pvBox .hh{fill:transparent;pointer-events:all}#pvBox .rt{fill:transparent;pointer-events:all}#pvBox .gl{stroke:#ff4fa3;stroke-width:1}#pvBox .tx{fill:#fff;font:500 11px ui-monospace,Consolas,monospace;paint-order:stroke;stroke:#000c;stroke-width:3px}';document.head.append(st);pv.append(sv);
  const mk=(t,a)=>{const e=document.createElementNS(ns,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
  let hov=null,D=null,sig='';
  const on=c=>!!c&&P.t>=c.start-1e-6&&P.t<c.start+c.dur-1e-6&&!c.off,vis=c=>on(c)&&kindOf(c)!=='a'&&!(trackOf(c.track)||{}).hide&&(P.openNest?c.nest===P.openNest:!c.nest);
  const live=c=>vis(c)&&!P.playing&&!exporting,free=c=>live(c)&&!trackLocked(c);
  const now=c=>c.id!==P.sel&&c.kf&&c.kf.length&&window.prKfAt?{...c,...prKfAt(c,P.t-c.start)}:c;
  /* ---- 量框：回傳中心、寬高（畫面像素）、角度 ---- */
  const TC=new Map();let tcv=null;
  function textBox(c){const k0=JSON.stringify({...c,start:0,dur:c.dur,id:0,x:0,y:0})+P.w+'x'+P.h;let b=TC.get(k0);if(!b){const K=Math.min(1,480/Math.max(P.w,P.h)),w=Math.ceil(P.w*K*1.5),h=Math.ceil(P.h*K*1.5);if(!tcv)tcv=document.createElement('canvas');tcv.width=w;tcv.height=h;const g=tcv.getContext('2d',{willReadFrequently:true});
      const q={...c,x:50,y:50,op:1,fadeIn:0,fadeOut:0,anim:null,animOut:null,kf:null,mv:null};g.setTransform(K,0,0,K,w/2-P.w*K/2,h/2-P.h*K/2);try{drawText(q,g,c.start+c.dur*.6);}catch(e){}
      const d=g.getImageData(0,0,w,h).data;let x0=w,x1=-1,y0=h,y1=-1;for(let y=0;y<h;y++)for(let x=0,i=(y*w)*4+3;x<w;x++,i+=4)if(d[i]>40){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
      b=x1<0?{dx:0,dy:0,w:c.size||60,h:c.size||60}:{dx:((x0+x1+1)/2-w/2)/K,dy:((y0+y1+1)/2-h/2)/K,w:(x1-x0+1)/K+8,h:(y1-y0+1)/K+8};if(TC.size>200)TC.clear();TC.set(k0,b);}
    return{x:c.x/100*P.w+b.dx,y:c.y/100*P.h+b.dy,w:b.w,h:b.h,r:0,ox:c.x/100*P.w,oy:c.y/100*P.h};}
  function boxOf(c0){const c=now(c0);if(c.kind==='text')return textBox(c);let sw,sh;if(c.kind==='nest'){sw=P.w;sh=P.h;}else{const m=mediaOf(c);if(!m||m.missing||m.kind==='audio')return null;sw=m.w;sh=m.h;}if(!sw||!sh)return null;
    const s=(c.fit==='cover'?Math.max(P.w/sw,P.h/sh):Math.min(P.w/sw,P.h/sh))*c.scale,a=(c.rot||0)*Math.PI/180,X=P.w/2+c.x*P.w/100,Y=P.h/2+c.y*P.h/100;let l=(c.cropL||0)/100,rr=(c.cropR||0)/100,t=(c.cropT||0)/100,b=(c.cropB||0)/100;if(l+rr>=1||t+b>=1)l=rr=t=b=0;
    let w=sw*s,h=sh*s,u=(l-rr)/2*w,v=(t-b)/2*h;w*=1-l-rr;h*=1-t-b;if(c.flipH)u=-u;if(c.mask==='circle'){w=h=Math.min(sw,sh)*s;u=v=0;}
    return{x:X+u*Math.cos(a)-v*Math.sin(a),y:Y+u*Math.sin(a)+v*Math.cos(a),w,h,r:a,ox:X,oy:Y};}
  const rel=(b,x,y)=>{const c=Math.cos(-b.r),s=Math.sin(-b.r),X=x-b.x,Y=y-b.y;return[X*c-Y*s,X*s+Y*c];},inB=(b,x,y,pd)=>{const[u,v]=rel(b,x,y);return Math.abs(u)<=b.w/2+(pd||0)&&Math.abs(v)<=b.h/2+(pd||0);};
  const corners=b=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{const X=i*b.w/2,Y=j*b.h/2,c=Math.cos(b.r),s=Math.sin(b.r);return[b.x+X*c-Y*s,b.y+X*s+Y*c];});
  const covers=c=>{if(c.kind==='text')return false;const b=boxOf(c);return!!b&&[[1,1],[P.w-1,1],[P.w-1,P.h-1],[1,P.h-1]].every(([x,y])=>inB(b,x,y,2));};
  let px1=null;function solid(c,b,x,y){/* 去背圖片：點到透明的地方不算 */if(c.kind==='text'||c.kind==='nest'||c.fit==='blur')return true;const m=mediaOf(c);if(!m||m.kind!=='image')return true;try{const[u,v]=rel(b,x,y),s=boxScale(c,m);if(!px1){px1=document.createElement('canvas');px1.width=px1.height=5;}const g=px1.getContext('2d',{willReadFrequently:true});g.clearRect(0,0,5,5);const X=(c.flipH?-1:1)*u/s+m.w/2,Y=v/s+m.h/2,q=Math.max(1,8/s);g.drawImage(pvImg(m,c),X-q,Y-q,q*2,q*2,0,0,5,5);const d=g.getImageData(0,0,5,5).data;for(let i=3;i<100;i+=4)if(d[i]>16)return true;return false;}catch(e){return true;}}
  const boxScale=(c,m)=>(c.fit==='cover'?Math.max(P.w/m.w,P.h/m.h):Math.min(P.w/m.w,P.h/m.h))*c.scale;
  function stack(){const up=vTracksUp().map(t=>t.id),z=c=>c.kind==='text'?1e3+TRACKS.findIndex(t=>t.id===c.track):up.indexOf(c.track);return P.clips.filter(c=>free(c)&&!(c.pin&&c.kind!=='text')).sort((a,b)=>z(b)-z(a)||b.start-a.start);}
  function at(x,y){const k=scl();for(const c of stack()){const b=boxOf(now(c));if(b&&inB(b,x,y,c.kind==='text'?3/k:0)&&solid(now(c),b,x,y))return c;}return null;}
  const scl=()=>(cv.getBoundingClientRect().width||1)/P.w,pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*P.w,(e.clientY-r.top)/r.height*P.h];};
  const pick=c=>{if(window.prMulti)prMulti.clear();if(P.selTrack){P.selTrack=null;buildHead();}P.sel=c?c.id:null;markSel();buildProps();draw.ok=false;};
  const sigOf=()=>{const c=sel(),r=cv.getBoundingClientRect(),q=pv.getBoundingClientRect();return[P.t,P.playing,!!exporting,P.sel,hov&&hov.id,r.width,r.left-q.left,r.top-q.top,P.w,c?JSON.stringify([c.x,c.y,c.scale,c.rot,c.size,c.text,c.start,c.dur,c.cropL,c.cropR,c.cropT,c.cropB,c.fit,c.mask,c.track,c.off,c.kf&&c.kf.length,c.rich,c.font,c.weight,c.pin&&1]):'',D&&D.mode,D&&D.gx,D&&D.gy,(trackOf((c||{}).track)||{}).lock,(trackOf((c||{}).track)||{}).hide].join('|');};
  function paint(force){if(P.playing||exporting){if(sig!=='off'){sig='off';sv.textContent='';}return;}const g=sigOf();if(!force&&g===sig)return;sig=g;sv.textContent='';if(P.playing||exporting||pv.classList.contains('pvFull'))return;const R=cv.getBoundingClientRect(),Q=pv.getBoundingClientRect(),k=R.width/P.w,L=R.left-Q.left,T=R.top-Q.top,m=q=>[L+q[0]*k,T+q[1]*k],poly=b=>corners(b).map(m).map(q=>q.map(v=>v.toFixed(1)).join()).join(' ');
    if(D&&D.gx!=null)sv.append(mk('line',{class:'gl',x1:L+D.gx*k,x2:L+D.gx*k,y1:T,y2:T+P.h*k}));if(D&&D.gy!=null)sv.append(mk('line',{class:'gl',y1:T+D.gy*k,y2:T+D.gy*k,x1:L,x2:L+P.w*k}));
    if(hov&&hov.id!==P.sel&&free(hov)&&!D){const b=boxOf(hov);if(b)sv.append(mk('polygon',{class:'hv',points:poly(b)}));}
    const c=sel();if(!free(c)||c.pin)return;const b=boxOf(c);if(!b)return;sv.append(mk('polygon',{class:'bx',points:poly(b)}));const big=matchMedia('(pointer:coarse)').matches,cs=corners(b).map(m),cx=L+b.x*k,cy=T+b.y*k;
    if(c.kind!=='text')cs.forEach((q,i)=>{const a=Math.atan2(q[1]-cy,q[0]-cx),e=mk('circle',{class:'rt',cx:q[0]+Math.cos(a)*(big?16:12),cy:q[1]+Math.sin(a)*(big?16:12),r:big?24:15,'data-h':'rot'});e.style.cursor=ROT;sv.append(e);});
    cs.forEach((q,i)=>{const a=((Math.atan2(q[1]-cy,q[0]-cx)*180/Math.PI)%180+180)%180,e=mk('circle',{class:'hh',cx:q[0],cy:q[1],r:big?18:9,'data-h':'sc'});e.style.cursor=a<22.5||a>157.5?'ew-resize':a<67.5?'nwse-resize':a<112.5?'ns-resize':'nesw-resize';sv.append(e,mk('rect',{class:'hd',x:q[0]-4,y:q[1]-4,width:8,height:8,rx:2}));});
    if(D&&D.tip){const t=mk('text',{class:'tx',x:cx+8,y:Math.max(T+14,Math.min(...cs.map(q=>q[1]))-8),'text-anchor':'middle'});t.textContent=D.tip;sv.append(t);}}
  const _dr=draw;draw=function(){const r=_dr.apply(this,arguments);try{paint();}catch(e){}return r;};new ResizeObserver(()=>paint(true)).observe(pv);
  /* ---- 拖 ---- */
  function drag(e,c,mode){const p0=pt(e),b0=boxOf(c),o={x:c.x,y:c.y,scale:c.scale,rot:c.rot||0,size:c.size};if(!b0)return;let moved=false;const id=e.pointerId;D={mode,gx:null,gy:null,tip:''};
    const mv=ev=>{if(ev.pointerId!==id)return;const p=pt(ev),k=scl();if(!moved&&Math.hypot(p[0]-p0[0],p[1]-p0[1])*k<3)return;moved=true;D.gx=D.gy=null;
      if(mode==='mv'){let dx=p[0]-p0[0],dy=p[1]-p0[1];if(ev.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
        if(!ev.ctrlKey&&!ev.metaKey){const cs=corners(b0),xs=cs.map(q=>q[0]),ys=cs.map(q=>q[1]),th=6/k,sn=(v,d,size)=>{let best=null;for(const[a,to]of[[(Math.min(...v)+Math.max(...v))/2,size/2],[Math.min(...v),0],[Math.max(...v),size]]){const q=to-(a+d);if(Math.abs(q)<th&&(!best||Math.abs(q)<Math.abs(best[0])))best=[q,to];}return best;};
          if(!ev.shiftKey||dx){const s=sn(xs,dx,P.w);if(s){dx+=s[0];D.gx=s[1];}}if(!ev.shiftKey||dy){const s=sn(ys,dy,P.h);if(s){dy+=s[0];D.gy=s[1];}}}
        c.x=R(o.x+dx/P.w*100);c.y=R(o.y+dy/P.h*100);if(c.kind==='text'){c.x=clamp(c.x,0,100);c.y=clamp(c.y,0,100);}D.tip='';}
      else if(mode==='sc'){const q=c.kind==='text'?[b0.x,b0.y]:[b0.ox,b0.oy],f=Math.max(.02,Math.hypot(p[0]-q[0],p[1]-q[1])/Math.max(1,Math.hypot(p0[0]-q[0],p0[1]-q[1])));if(c.kind==='text'){c.size=clamp(Math.round(o.size*f),8,600);if(o.rich0)c.rich=o.rich0;D.tip='字級 '+c.size;}else{c.scale=clamp(Math.round(o.scale*f*1000)/1000,.02,10);D.tip=Math.round(c.scale*100)+'%';}}
      else{let a=Math.atan2(p[1]-b0.oy,p[0]-b0.ox)-Math.atan2(p0[1]-b0.oy,p0[0]-b0.ox);let g=o.rot+a*180/Math.PI;g=((g+180)%360+360)%360-180;if(ev.shiftKey)g=Math.round(g/15)*15;else for(const z of[-180,-90,0,90,180])if(Math.abs(g-z)<2)g=z;c.rot=Math.round(g*10)/10;D.tip=c.rot+'°';}
      refreshProps();draw.ok=false;paint(true);};
    const up=ev=>{if(ev&&ev.pointerId!==id)return;for(const[n,f]of[['pointermove',mv],['pointerup',up],['pointercancel',up]])removeEventListener(n,f,true);removeEventListener('keydown',esc,true);D=null;if(moved){P._lbl=mode==='mv'?'在畫面上移動':mode==='sc'?'在畫面上改大小':'在畫面上旋轉';commit();}paint(true);};
    const esc=ev=>{if(ev.key!=='Escape')return;ev.preventDefault();ev.stopImmediatePropagation();Object.assign(c,{x:o.x,y:o.y,scale:o.scale,size:o.size});if(o.rot||c.rot)c.rot=o.rot;moved=false;refreshProps();draw.ok=false;up();};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);addEventListener('keydown',esc,true);}
  sv.addEventListener('pointerdown',e=>{const h=e.target.dataset&&e.target.dataset.h,c=sel();if(!h||e.button||!free(c))return;e.preventDefault();e.stopPropagation();const a=document.activeElement;if(a&&a!==document.body)a.blur();drag(e,c,h);});
  function down(e){if(exporting||e.button)return;if(P.playing){return;}const a=document.activeElement;if(a&&a!==document.body&&a.blur)a.blur();const[x,y]=pt(e),c=sel(),k=scl();if(free(c)&&!c.pin){const b=boxOf(c);if(b&&inB(b,x,y,6/k)){const top=at(x,y);if(!covers(c)||!top||top===c)return drag(e,c,'mv');}else if(b&&e.pointerType==='touch'&&!covers(c)&&!at(x,y))return drag(e,c,'mv');}
    const h=at(x,y);if(!h){if(c&&free(c))pick(null);return;}pick(h);hov=null;if(!covers(h))drag(e,h,'mv');else paint(true);}
  cv.addEventListener('pointermove',e=>{if(e.buttons||P.playing||exporting||e.pointerType==='touch'||cv.style.cursor==='crosshair')return;const[x,y]=pt(e),c=sel(),k=scl(),b=free(c)&&!c.pin&&boxOf(c),h=at(x,y),own=b&&inB(b,x,y,6/k);hov=own&&!(covers(c)&&h!==c)?null:h;cv.style.cursor=own||h&&!covers(h)?'move':'';paint();});
  cv.addEventListener('pointerleave',()=>{hov=null;paint();});
  cv.addEventListener('dblclick',e=>{if(P.playing||exporting)return;const[x,y]=pt(e),h=at(x,y);if(!h||h.kind!=='text')return;if(P.sel!==h.id)pick(h);const ta=$('#props textarea');if(ta){ta.focus();ta.select();}});
  /* 點畫面外面的黑色地方＝不選 */pv.addEventListener('pointerdown',e=>{if(e.target===pv&&!e.button&&!P.playing&&!exporting&&P.sel!=null)pick(null);});
  window.prBox={down,live,at,boxOf,paint,textBox};
  reg('clip.boxes','畫面上看得到的東西和它的位置大小（像素，中心點）','',()=>({nocommit:true,result:stack().map(c=>{const b=boxOf(c);return b&&{clip:c.id,track:c.track,name:c.kind==='text'?c.text:c.name||(mediaOf(c)||{}).name||'巢狀',x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.w),h:Math.round(b.h),rot:Math.round(b.r*1800/Math.PI)/10};}).filter(Boolean)}));
})();

/* ===== v576 時間軸上的轉場方塊、右鍵選單 =====
   轉場畫成片段開頭的一塊（.trB，寬度＝實際秒數，上半部，下半部留給修剪把手）：點一下選取（P.trSel），拖右邊改長短（0.1-5 秒，不超過片段的九成），點兩下換款式，Delete 拿掉。
   右鍵：片段、轉場、空白（空隙）、軌道名字各有選單，內容在 prMenus() 的 prCtx。 */
(function(){
  const st=el('style');st.textContent='.clip .trB{position:absolute;left:0;top:0;height:46%;min-height:13px;max-height:22px;box-sizing:border-box;z-index:4;cursor:pointer;border:1px solid #ffe66d;border-radius:4px 3px 3px 0;overflow:hidden;background:linear-gradient(to top right,#0009 49%,#ffe66d99 50%);font-size:10px;line-height:12px;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;padding:0 3px;white-space:nowrap}.clip .trB.pre{left:auto;right:0;border-radius:3px 0 0 4px;border-right:0;text-align:right}.clip .trB.pre i{right:auto;left:0}.clip .trB:hover{border-color:#fff}.clip .trB.on{border:2px solid #fff;background:linear-gradient(to top right,#0009 49%,#ffd400dd 50%)}.clip .trB i{position:absolute;right:0;top:0;bottom:0;width:7px;cursor:ew-resize}.clip:has(.trB:not(.pre)) .fdh[data-s=l],.clip:has(.trB.pre) .fdh[data-s=r]{top:auto;bottom:1px}.clip:has(.trB:not(.pre)){line-height:calc(var(--ch,34px) + 15px)!important}';document.head.append(st);
  const nm=c=>(TRN.find(x=>x[0]===c.tr.type)||[])[1]||'轉場',cap=c=>Math.max(.1,Math.min(5,c.dur*.9));
  const mark=()=>document.querySelectorAll('.trB').forEach(b=>b.classList.toggle('on',+b.dataset.tr===P.trSel));
  window.prTrDel=c=>{delete c.tr;P.trSel=null;P._lbl='拿掉轉場';commit();buildProps();};
  /* 跨在接點上的轉場分兩塊畫：接點後面那塊放在這一段（B）開頭，前面那塊（pre）放在上一段尾巴。拖外側的邊改長短，拖中間改放在哪裡（吸住 中間／開始／結束） */
  window.prTrBox=function(c,pre){const b=el('span','trB'+(pre?' pre':'')+(P.trSel===c.id?' on':'')),h=el('i');b.dataset.tr=c.id;const both=()=>[...document.querySelectorAll('.trB')].filter(x=>+x.dataset.tr===c.id);
    b._put=()=>{const w=(pre?trPre(c):trPost(c))*P.pps;b.style.width=Math.max(pre||trO(c)?3:9,w)+'px';{const W=Math.max(9,(trPre(c)+trPost(c))*P.pps);b.style.backgroundSize=W+'px 100%';b.style.backgroundPosition=(pre?0:-trPre(c)*P.pps)+'px 0';b.style.backgroundRepeat='no-repeat';}b.title='轉場：'+nm(c)+'　'+trD(c).toFixed(2)+' 秒\n拖邊邊改長短、拖中間改位置、點兩下換款式、Delete 拿掉';b.firstChild&&b.firstChild.nodeType===3&&(b.firstChild.nodeValue=(pre?trPre(c)>trPost(c):trPost(c)>=trPre(c))&&w>34?nm(c):'');};b.append(document.createTextNode(''),h);b._put();
    b.addEventListener('pointerdown',e=>{if(e.button===2){e.stopPropagation();return;}if(e.button||(P.etool||'sel')!=='sel')return;e.stopPropagation();e.preventDefault();const a=document.activeElement;if(a&&a!==document.body)a.blur();P.trSel=c.id;if(P.sel!==c.id){P.sel=c.id;markSel();buildProps();}mark();if(trackLocked(c)){if(e.target===h)toast('這條軌道鎖住了');return;}
      const x0=e.clientX,t0=c.tr,o0=trO(c),d0=trD(c),p0=trPre(c),q0=trPost(c),edge=e.target===h,A=adjPrev(c);if(!A||!edge&&c.kind==='nest')return;const pm=c.kind==='nest'?0:A.dur*.9,qm=cap(c);let mvd=false,tip=null;
      const mv=ev=>{const dx=(ev.clientX-x0)/P.pps;if(!mvd&&Math.abs(ev.clientX-x0)<(edge?2:4))return;mvd=true;let p=p0,q=q0;if(edge){/* 跨在正中間的兩邊一起改，其他只改拖的那邊 */if(Math.abs(o0-.5)<.01){const v=gq(d0/2+(pre?-dx:dx));p=q=clamp(v,.05,Math.min(pm,qm));}else if(pre)p=clamp(gq(p0-dx),q0>0?0:.1,pm);else q=clamp(gq(q0+dx),p0>0?0:.1,qm);}
        else{const sn=6/P.pps;p=clamp(p0-dx,Math.max(0,d0-qm),Math.min(d0,pm));let sp=0;for(const v of[0,d0/2,d0])if(Math.abs(p-v)<sn){p=v;sp=1;}if(!sp)p=clamp(gq(p),0,d0);q=d0-p;}
        const d=Math.max(.1,Math.min(cap(c),p+q));c.tr={...t0,d:+d.toFixed(4),o:p+q>0?+(p/(p+q)).toFixed(4):0};const L=both();L.forEach(x=>x._put());if(!L.includes(b))b._put();
        if(!tip){tip=el('div');tip.id='fdTip';document.body.append(tip);}const o=trO(c);tip.textContent=edge?nm(c)+' '+d.toFixed(2)+' 秒':Math.abs(o-.5)<.01?'跨在接點中間':o===0?'從接點開始':o===1?'到接點結束':'接點前 '+p.toFixed(2)+' 秒';tip.style.left=ev.clientX+12+'px';tip.style.top=ev.clientY-26+'px';};
      const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(tip)tip.remove();if(mvd){P._lbl=edge?'轉場長度':'轉場位置';window.__tlForce=true;commit();buildProps();}};addEventListener('pointermove',mv);addEventListener('pointerup',up);});
    b.addEventListener('dblclick',e=>{e.stopPropagation();P.sel=c.id;openTransDlg();});return b;};
  document.addEventListener('pointerdown',e=>{if(P.trSel!=null&&!(e.target.closest&&e.target.closest('.trB,.cmpPop,#props,dialog'))){P.trSel=null;mark();}},true);
  addEventListener('keydown',e=>{if(P.trSel==null||!/^(Delete|Backspace)$/.test(e.key))return;const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='range'&&a.type!=='checkbox'||document.querySelector('dialog[open]')||exporting)return;const c=P.clips.find(k=>k.id===P.trSel);if(!c||!c.tr){P.trSel=null;return;}e.preventDefault();e.stopImmediatePropagation();if(trackLocked(c))return toast('這條軌道鎖住了');prTrDel(c);toast('轉場拿掉了');},true);
  /* 右鍵 */
  $('#tl').addEventListener('contextmenu',e=>{if(!window.prCtx||e.target.closest('input,#ruler,button'))return;const T=e.target,x=e.clientX,y=e.clientY,tb=T.closest('.trB'),d=T.closest('.clip'),hd=T.closest('.th'),row=T.closest('.trow');if(!tb&&!d&&!hd&&!row&&!T.closest('#rows'))return;e.preventDefault();
    if(tb){const c=P.clips.find(k=>k.id===+tb.dataset.tr);P.trSel=c.id;mark();return prCtx.tr(x,y,c);}
    if(d){const id=+d.dataset.id;if(!d.classList.contains('multi')&&P.sel!==id){if(window.prMulti)prMulti.clear();if(P.selTrack){P.selTrack=null;buildHead();}P.sel=id;markSel();buildProps();}return prCtx.clip(x,y);}
    if(hd){const t=trackOf(hd.dataset.track);return t&&prCtx.head(x,y,t);}
    const g=row&&prGapAt(row.dataset.track,(x-row.getBoundingClientRect().left)/P.pps);prCtx.gap(x,y,g);});
  buildTL();
})();

/* ===== v591 音樂拍點 =====
   聲音片段多 bt（每幾拍一點：1／2／4，沒有＝不顯示）、bo（往後挪幾拍）。拍點只是照 beatsOf() 算出來畫在片段上的小圓點，不是標記，不會跑進章節或匯出；
   拖片段、修剪時跟剪接點一樣會吸住（prBeat.near 給 clipDrag 用），「畫面照音樂節拍排」也用同一組拍點。變速曲線、倒著播的片段沒有拍點。 */
(function(){
  const st=el('style');st.textContent='.clip .btDots{position:absolute;inset:auto 0 1px 0;height:7px;pointer-events:none;z-index:2;background-repeat:repeat-x}';document.head.append(st);
  const ok=c=>c&&c.kind!=='nest'&&trackKind(c.track)==='a'&&!c.vr&&!c.rev,musics=()=>P.clips.filter(c=>ok(c)&&(mediaOf(c)||{}).kind==='audio');
  const music=()=>{const c=P.clips.find(k=>k.id===P.sel);return ok(c)&&(mediaOf(c)||{}).kind==='audio'?c:musics().sort((a,b)=>b.dur-a.dur)[0];};
  /* 這一段裡第一個拍點在時間軸第幾秒 */
  function first(c,q){const b=beatsOf(mediaOf(c));if(!b)return null;q=q||c.bt||1;const u=b.step*q,p=((q===2?b.ph2:q>=4&&q%4===0?b.ph4:0)||0)+(c.bo||0),z=b.first+p*b.step-c.in;return c.start+((z%u+u)%u)/(c.speed||1);}
  function times(c){if(!c.bt||!ok(c)||c.off)return[];const b=beatsOf(mediaOf(c));if(!b)return[];const u=b.step*c.bt/(c.speed||1),t0=first(c),L=[];for(let k=0;t0+k*u<c.start+c.dur-1e-4;k++)L.push(t0+k*u);return L;}
  const near=skip=>P.clips.filter(c=>c.bt&&c!==skip&&c.id!==skip.id).flatMap(times);
  function set(c,q,o){if(!c)throw new Error('先放一首音樂到時間軸');if(!ok(c))throw new Error('倒著播、變速曲線的聲音沒有固定的拍點');if(!q){delete c.bt;delete c.bo;P._lbl='不顯示拍點';window.__tlForce=true;return{on:false};}
    const b=beatsOf(mediaOf(c));if(!b)throw new Error('這段聲音抓不到明顯的節拍（太短、太安靜，或還在分析）');c.bt=q;if(o!=null){c.bo=((o%q)+q)%q;if(!c.bo)delete c.bo;}P._lbl='顯示拍點';window.__tlForce=true;return{on:true,every:q,bpm:b.bpm,count:times(c).length};}
  const run=(q,o)=>{try{const c=music(),r=set(c,q,o);commit();buildProps();if(r.on)toast('大約 '+r.bpm+' BPM，'+(q>1?'每 '+q+' 拍':'每一拍')+'一點。拖片段、修剪長短都會吸住拍點');}catch(e){toast(e.message);}};
  const menu=()=>{const c=music(),b=c&&c.bt;return[[1,'每一拍'],[2,'每 2 拍'],[4,'每 4 拍（一小節）']].map(([q,n])=>({n,ck:b===q,f:()=>run(q)})).concat('-',{n:'整排往後挪一拍',on:b>1,why:'先選每 2 拍或每 4 拍',f:()=>run(b,(c.bo||0)+1)},{n:'不顯示拍點',on:!!b,why:'現在沒有顯示拍點',f:()=>run(0)});};
  const _ce=clipEl;clipEl=function(c){const d=_ce.apply(this,arguments);if(c.bt&&ok(c)){const b=beatsOf(mediaOf(c)),u=b&&b.step*c.bt/(c.speed||1)*P.pps;if(u>=5){const x=(first(c)-c.start)*P.pps,s=el('span','btDots');s.style.backgroundImage='radial-gradient(circle at 3.5px 3.5px,#fff 0 2.4px,#000a 2.5px 3.3px,transparent 3.5px)';s.style.backgroundSize=u+'px 7px';s.style.backgroundPosition=(x-3.5)+'px 0';d.append(s);}}return d;};
  window.prBeat={music,first,times,near,menu,set};
  reg('audio.beats','在音樂上顯示拍點，拖片段、修剪時會吸住','clip（聲音片段 id，不給＝選到的或最長的音樂）, every（1／2／4，0＝不顯示）, shift（往後挪幾拍）',a=>{const c=a.clip!=null?P.clips.find(k=>k.id===+a.clip):music(),q=a.every==null?1:+a.every;if(![0,1,2,4].includes(q))throw new Error('every 只能是 0、1、2、4');const r=set(c,q,a.shift!=null?Math.round(+a.shift):null);return{result:r};});
})();

/* ===== v591 換畫面比例時自動擺好 =====
   prReflow(片段們,新寬,新高) 先在舊尺寸量好每一段在哪裡，回傳一個函式；P.w／P.h 換成新的之後呼叫它才會改片段。「複製成橫式／方形」和「畫面大小」都走這裡。
   鋪滿畫面的（底片）：中間那一點不變、一定還是鋪滿；疊在上面的（Logo、貼圖、標題）：大小照短邊的比例，靠邊的維持一樣的邊距、在中間的維持在中間，超出畫面就縮小。有關鍵影格的每一格都照算。 */
window.prReflow=function(list,W,H){const W0=P.w,H0=P.h,k=Math.min(W,H)/Math.min(W0,H0),J=[];
  const box=(c,q)=>prBox.boxOf({...c,kf:null,ek:null,...q}),pts=c=>[{scale:c.scale,x:c.x,y:c.y,rot:c.rot},...(c.kf||[])];
  /* 一個方向的中心：在中間 1/3 照比例，靠哪一邊就跟那一邊保持一樣的距離 */const axis=(p,z,L0,L1,z1)=>{const f=p/L0,a=p-z/2,b=L0-p-z/2,q=Math.sqrt(k*Math.min(k,L1/L0));/* 變短的那個方向邊距也收一點 */return f>.34&&f<.66?f*L1:f<.5?a*q+z1/2:L1-b*q-z1/2;};
  for(const c of list){if(kindOf(c)!=='v'&&c.kind!=='text')continue;const txt=c.kind==='text';if(txt&&(c.pin||c.roll))continue;const m=txt?null:c.kind==='nest'?{w:0}:mediaOf(c);if(!txt&&!m)continue;
    J.push([c,pts(c).map(q=>{let b=null;try{b=box(c,q);}catch(e){}if(!b||!b.w)return null;const co=Math.abs(Math.cos(b.r)),si=Math.abs(Math.sin(b.r));return{b,bw:b.w*co+b.h*si,bh:b.w*si+b.h*co,full:!txt&&!(b.r%(Math.PI))&&b.x-b.w/2<2&&b.x+b.w/2>W0-2&&b.y-b.h/2<2&&b.y+b.h/2>H0-2};})]);}
  return()=>{const R=v=>+v.toFixed(3);for(const[c,M]of J){const txt=c.kind==='text';if(!M[0])continue;const full=M[0].full,Q=pts(c),out=[];
    if(full&&c.fit!=='cover'&&c.fit!=='blur'&&c.kind!=='nest')c.fit='cover';
    Q.forEach((q,i)=>{const o=M[i]||M[0];let scale=q.scale==null?1:q.scale,x=q.x||0,y=q.y||0;
      if(full){const b=box(c,{...q,x:0,y:0});if(b){/* 原本畫面中間是素材的哪一點，新的也是那一點 */const z=b.w/o.b.w,mx=Math.max(0,(b.w-W)/2),my=Math.max(0,(b.h-H)/2);x=clamp((q.x||0)/100*W0*z,-mx,mx)/W*100;y=clamp((q.y||0)/100*H0*z,-my,my)/H*100;}}
      else{const lim=(L1,z,L0)=>Math.max(.94,z/L0)*L1/z,f=Math.min(k,lim(W,o.bw,W0),lim(H,o.bh,H0)),nw=o.bw*f,nh=o.bh*f,X=axis(o.b.x,o.bw,W0,W,nw),Y=axis(o.b.y,o.bh,H0,H,nh);
        if(txt){if(i===0)o.f=f;x=(q.x||0)+(X-o.b.x*W/W0)/W*100;y=(q.y||0)+(Y-o.b.y*H/H0)/H*100;if(i&&q.scale!=null)scale=q.scale;}
        else{const b=box(c,{...q,scale:1,x:0,y:0});scale=f*o.b.w/b.w;const b2=box(c,{...q,scale,x:0,y:0});x=(X-b2.x)/W*100;y=(Y-b2.y)/H*100;}}
      out.push({scale:R(scale),x:R(x),y:R(y)});});
    const f0=M[0].f;if(txt&&f0&&Math.abs(f0-1)>.004){const z=v=>v==null?v:Math.max(1,Math.round(v*f0*10)/10);c.size=z(c.size);if(c.strokeW)c.strokeW=z(c.strokeW);if(c.kf)c.kf=c.kf.map(K=>K.size!=null?{...K,size:z(K.size)}:K);}
    if(!txt)c.scale=out[0].scale;c.x=out[0].x;c.y=out[0].y;
    if(c.kf)c.kf=c.kf.map((K,i)=>{const n={...K},o=out[i+1];if(!o)return n;if(n.scale!=null&&!txt)n.scale=o.scale;if(n.x!=null)n.x=o.x;if(n.y!=null)n.y=o.y;return n;});}
  };};

/* v639：剪輯工具按鈕（選取、波紋、剃刀…）也標出按鍵小標，打開「在按鈕上顯示快捷鍵」就看得到 */
addEventListener('load',()=>setTimeout(()=>{const KK={sel:'V',ripple:'B',roll:'N',slip:'Y',slide:'U',rate:'R',razor:'C',fwd:'A',type:'T'};document.querySelectorAll('#etools button').forEach(b=>{if(b.querySelector('.kk'))return;const m=/[（(]([A-Za-z0-9])[)）]\s*$/.exec(b.title||''),v=KK[b.dataset.t]||(m&&m[1].toUpperCase());if(!v)return;const k=document.createElement('span');k.className='kk';k.textContent=v;b.append(k);if(!/[（(][A-Za-z0-9][)）]\s*$/.test(b.title||''))b.title=(b.title||'')+'（'+v+'）';});},200));
/* v639：Shift+I ／ Shift+O 跳到入點／出點（跟 Premiere 一樣） */
addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;if(document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||!e.shiftKey)return;
  const k=rabyKey(e);if(k!=='i'&&k!=='o')return;e.preventDefault();e.stopImmediatePropagation();if(!P.io){toast('還沒有入點和出點（先按 I、O 設）');return;}pause();seek(k==='i'?P.io.a:P.io.b);toast((k==="i"?"到入點 ":"到出點 ")+(typeof tcStr==="function"?tcStr(P.t):P.t.toFixed(2)+" 秒"));},true);
if(window.RABY_KEYS)RABY_KEYS.push(['Shift+I／Shift+O','跳到入點／出點（跟 Premiere 一樣）']);
/* v640：Alt+Shift+1～5 換工作區（跟 Premiere 一樣）：剪接、調色、聲音、字幕、直式 */
addEventListener('keydown',e=>{if(!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey)return;const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;
  const m=/^Digit([1-5])$/.exec(e.code||'');if(!m)return;e.preventDefault();e.stopImmediatePropagation();const w=['edit','color','audio','caption','vertical'][+m[1]-1];try{setWs(w);}catch(er){toast(er.message);}},true);
if(window.RABY_KEYS)RABY_KEYS.push(['Alt+Shift+1～5','換工作區：剪接、調色、聲音、字幕、直式（跟 Premiere 一樣）']);
if(window.RABY_KEYS)RABY_KEYS.push(['A／Shift+A','往後全選／往前全選（點一個片段，同軌後面或前面全部一起拖，跟 Premiere 一樣）']);
