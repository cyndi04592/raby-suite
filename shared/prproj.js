/* v565 直接打開 Premiere 的專案檔（.prproj）。
   .prproj＝gzip 壓過的 XML（<PremiereData>），裡面是一大堆平的物件，用 ObjectID／ObjectRef（數字）和 ObjectUID／ObjectURef（GUID）互相指。
   時間都是 tick：1 秒＝254016000000。
   序列 Sequence → TrackGroups（影片／聲音／字幕）→ 軌道 → 片段 TrackItem（Start／End）→ SubClip → Clip（InPoint／OutPoint／速度）→ Source → Media（檔案路徑）或另一個 Sequence（巢狀）。
   效果在 ComponentOwner → ComponentChain → Component（MatchName 認是哪一種，名稱會跟著語言變所以不能用）→ Params（ParameterID、StartKeyframe「tick,值,…」、Keyframes「tick,值,內插,…;…」）。
   只讀不寫。讀出來的格式跟 pr.js 讀 Premiere XML（v264）用的一樣，由 prXml.importR 變成時間軸。 */
(function(){
  const TPS=254016000000,NEG=-9e16;
  const kids=(e,n)=>{const o=[];if(e)for(let c=e.firstElementChild;c;c=c.nextElementSibling)if(c.tagName===n)o.push(c);return o;};
  const k1=(e,n)=>{if(e)for(let c=e.firstElementChild;c;c=c.nextElementSibling)if(c.tagName===n)return c;return null;};
  const at=(e,p)=>{for(const n of p.split('/')){e=k1(e,n);if(!e)return null;}return e;};
  const tx=(e,p)=>{const x=p?at(e,p):e;return x?x.textContent.trim():'';};
  const nm=(e,p,d)=>{const v=parseFloat(tx(e,p));return isFinite(v)?v:d;};
  const yes=s=>/^(true|1)$/i.test(s);
  const base=s=>String(s||'').split(/[\\/]/).pop();
  const kindOf=n=>/\.(mp4|mov|m4v|webm|mkv|avi|mxf|mts|m2ts|ts|mpg|mpeg|wmv|braw|r3d|crm)$/i.test(n)?'video':/\.(mp3|wav|m4a|aac|ogg|flac|opus|aif|aiff|wma|caf)$/i.test(n)?'audio':/\.(jpe?g|png|webp|gif|bmp|tiff?|tga|psd|ai|eps|svg|avif|heic)$/i.test(n)?'image':null;

  async function xmlOf(file){let u=file instanceof Uint8Array?file:new Uint8Array(file instanceof ArrayBuffer?file:await file.arrayBuffer());
    if(u[0]===0x1f&&u[1]===0x8b)u=new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const s=new TextDecoder(u[0]===0xff&&u[1]===0xfe?'utf-16le':'utf-8').decode(u);if(!/<PremiereData[\s>]/.test(s.slice(0,4000)))throw new Error('這不是 Premiere 的專案檔（.prproj）');return s;}

  function load(xml){const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;if(!root||root.tagName!=='PremiereData')throw new Error('這個專案檔讀不懂，可能沒有存完整');
    const id=new Map(),uid=new Map(),seqs=[],hash=new Map();for(let e=root.firstElementChild;e;e=e.nextElementSibling){const a=e.getAttribute('ObjectID'),b=e.getAttribute('ObjectUID');if(a)id.set(a,e);if(b)uid.set(b,e);if(e.tagName==='Sequence'&&b)seqs.push(e);}
    /* 一樣的內容只存一次，後面的只寫 BinaryHash */
    for(const n of ['StartKeyframeValue','FormattedTextData'])for(const e of root.getElementsByTagName(n)){const h=e.getAttribute('BinaryHash'),t=e.textContent.trim();if(h&&t&&!hash.has(h))hash.set(h,t);}
    const ref=e=>{if(!e)return null;const a=e.getAttribute('ObjectRef'),b=e.getAttribute('ObjectURef');return(a?id.get(a):b?uid.get(b):null)||null;};
    const bin=e=>{if(!e)return null;const t=e.textContent.trim()||hash.get(e.getAttribute('BinaryHash'));if(!t)return null;try{const s=atob(t.replace(/\s+/g,'')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}catch(x){return null;}};
    return{root,seqs,ref,bin,uid};}

  /* ---------- 字：新版是 FlatBuffer、舊版是 UTF-16 的 JSON ---------- */
  function fbRoot(u,o){const d=new DataView(u.buffer,u.byteOffset,u.byteLength);
    const T=p=>{const vt=p-d.getInt32(p,true),n=d.getUint16(vt,true);const f=i=>{const q=4+i*2;if(q+2>n)return 0;const v=d.getUint16(vt+q,true);return v?p+v:0;};
      return{t:i=>{const q=f(i);return q?T(q+d.getUint32(q,true)):null;},s:i=>{const q=f(i);if(!q)return'';const a=q+d.getUint32(q,true);return new TextDecoder().decode(u.subarray(a+4,a+4+d.getUint32(a,true)));},
        f:(i,x)=>{const q=f(i);return q?d.getFloat32(q,true):x;},b:(i,x)=>{const q=f(i);return q?!!u[q]:x;},u8:(i,x)=>{const q=f(i);return q?u[q]:x;},
        v:(i,fn)=>{const q=f(i);if(!q)return[];const a=q+d.getUint32(q,true),k=d.getUint32(a,true),r=[];if(k>1e5)return[];for(let j=0;j<k;j++){const z=a+4+j*4;r.push(fn(z+d.getUint32(z,true)));}return r;}};};
    return{r:T(o+d.getUint32(o,true)),T,str:a=>new TextDecoder().decode(u.subarray(a+4,a+4+d.getUint32(a,true)))};}
  const hx=(r,g,b)=>'#'+[r,g,b].map(v=>Math.max(0,Math.min(255,v|0)).toString(16).padStart(2,'0')).join(''),hx1=n=>hx(n>>16&255,n>>8&255,n&255);
  function textOf(u){if(!u||u.length<12)return null;
    try{const d=new DataView(u.buffer,u.byteOffset,u.byteLength);
      if(d.getUint32(8,true)===0x11223344){const F=fbRoot(u,12),p=F.r.t(0);if(!p)return null;const run=a=>{const t=F.T(a);return{t:t.s(0),st:t.t(1)};},sh=p.t(8);let R=p.v(0,run);if(!R.length&&sh)R=sh.v(0,run);const st=(R[0]&&R[0].st)||sh&&sh.t(1);if(!R.length)return null;
        const col=(c,q)=>c?hx(c.u8(0,q),c.u8(1,q),c.u8(2,q)):hx(q,q,q);const fonts=p.v(1,F.str);
        return{t:R.map(r=>r.t).join(''),font:fonts[0]||'',al:p.u8(4,0),lead:p.f(6,0),w:p.f(2,0),fs:st?st.f(1,0):0,col:st?col(st.t(2),255):'#ffffff',fill:st?st.b(3,true):true,sc:st?col(st.t(4),255):'#ffffff',sv:st?st.b(5,false):false,sw:st?st.f(6,1):0,tr:st?st.f(8,0):0,bg:p.b(18,false)?col(p.t(17),63):null,bgo:p.f(19,75)/100,bgs:p.f(20,0),bgr:p.f(34,0)};}
      /* 4＋4 位元組長度，後面是 UTF-16 JSON */
      let i=0;while(i<16&&!(u[i]===0x7b&&u[i+1]===0))i++;if(i>=16)return null;const j=JSON.parse(new TextDecoder('utf-16le').decode(u.subarray(i,i+((u.length-i)&~1))).replace(/\0+$/,'')),p=j.mTextParam;if(!p)return j.mStyle?{shape:j.mStyle}:null;const S=p.mStyleSheet||{},g=(k,x)=>{const v=S[k]&&S[k].mParamValues;return v&&v[0]?v[0][1]:x;};
      return{t:String(S.mText||''),font:g('mFontName',''),al:p.mAlignment||0,lead:p.mLeading||0,w:p.mWidth||0,fs:g('mFontSize',0),col:hx1(g('mFillColor',0xffffff)),fill:g('mFillVisible',true),sc:hx1(g('mStrokeColor',0)),sv:g('mStrokeVisible',false),sw:g('mStrokeWidth',1),tr:g('mTracking',0),bi:g('mFauxItalic',false),bb:g('mFauxBold',false),
        bg:p.mBackFillVisible?hx1(p.mBackFillColor||0):null,bgo:(p.mBackFillOpacity==null?75:p.mBackFillOpacity)/100,bgs:p.mBackFillSize||0,bgr:0};}catch(e){return null;}}
  /* 字幕軌：FlatBuffer 尾端就是那一句 */
  function capText(u){if(!u)return'';let e=u.length;while(e>0&&!u[e-1])e--;let s=e;while(s>0&&u[s-1])s--;const d=new DataView(u.buffer,u.byteOffset,u.byteLength);
    if(s>=4&&d.getUint32(s-4,true)===e-s)return new TextDecoder().decode(u.subarray(s,e));
    /* 沒放在最後面：找整份裡最長的一段「長度＋文字」 */let best='';for(let i=0;i+4<u.length;i+=4){const n=d.getUint32(i,true);if(n<1||n>4000||i+4+n>=u.length||u[i+4+n]!==0)continue;try{const t=new TextDecoder('utf-8',{fatal:true}).decode(u.subarray(i+4,i+4+n));if(!/[\u0000-\u0008\u000e-\u001f]/.test(t)&&t.length>best.length&&!/^[\w-]+$/.test(t))best=t;}catch(e){}}return best;}
  function shapeOf(p,a){try{if(!p||p.length<8)return null;const d=new DataView(p.buffer,p.byteOffset,p.byteLength),n=d.getUint32(4,true);if(n<2||n>5000||8+n*28>p.length)return null;const P=[];for(let i=0;i<n;i++){const o=8+i*28,f=k=>d.getFloat32(o+4+k*4,true);P.push([f(0),f(1),f(2),f(3),f(4),f(5)]);}
      const j=textOf(a),S=j&&j.shape||{};return{pts:P,closed:!!p[8+n*28],fill:S.mFillVisible===false?'none':hx1(S.mFillColor==null?0xffffff:S.mFillColor),stroke:S.mStrokeVisible?hx1(S.mStrokeColor||0):'none',sw:S.mStrokeWidth||0};}catch(e){return null;}}

  /* ---------- 參數 ---------- */
  const val=s=>{s=String(s);if(s.includes(':'))return s.split(':').map(parseFloat);if(/^(true|false)$/i.test(s))return/true/i.test(s)?1:0;return parseFloat(s);};
  function kfOf(p){if(!p)return null;const K=[];const s=tx(p,'Keyframes');if(s&&!/false/i.test(tx(p,'IsTimeVarying')))for(const q of s.split(';')){const a=q.split(',');if(a.length<2)continue;const t=parseFloat(a[0]),v=val(a[1]);if(!isFinite(t))continue;K.push({t:t/TPS,v,e:+a[2]===4?'hold':+a[2]===0||a[2]==null?'linear':'smooth'});}
    const st=tx(p,'StartKeyframe').split(',');let v=st.length>1?val(st[1]):null;if(v==null||typeof v==='number'&&!isFinite(v)){const c=tx(p,'CurrentValue');v=c?val(c):null;}
    if(K.length)v=K[0].v;return{v,K:K.length>1?K.sort((a,b)=>a.t-b.t):null,ub:nm(p,'UpperBound',NaN)};}

  function comps(D,owner){const ch=D.ref(at(owner,'ComponentOwner/Components')),out=[];if(!ch)return out;for(const r of kids(at(ch,'ComponentChain/Components'),'Component')){const c=D.ref(r);if(!c)continue;const C=k1(c,'Component')||at(c,'AudioComponent/Component')||at(c,'VideoComponent/Component');if(!C)continue;
      const P={};kids(k1(C,'Params'),'Param').forEach((q,i)=>{const o=D.ref(q);if(!o)return;const pid=nm(o,'ParameterID',i+1);P[pid]=o;P['#'+i]=o;});
      out.push({m:tx(c,'MatchName')||tx(c,'FilterMatchName'),n:tx(C,'InstanceName')||tx(C,'DisplayName')||'',P,off:yes(tx(C,'Bypass')),intr:yes(tx(C,'Intrinsic')),tag:c.tagName});}return out;}

  function mediaInfo(D,m,src){const path=tx(m,'ActualMediaFilePath')||tx(m,'FilePath')||tx(m,'RelativePath')||'',title=tx(m,'Title'),name=base(path)&&/\./.test(base(path))?base(path):title||base(path);const vs=D.ref(k1(m,'VideoStream')),as=D.ref(k1(m,'AudioStream'));const fr=(tx(vs,'FrameRect')||'').split(',').map(Number);
    const od=nm(src,'MediaSource/OriginalDuration',0)||nm(vs,'Duration',0)||nm(as,'Duration',0),kind=kindOf(name);return{name,path,kind:kind||null,title,dur:od>0&&od<TPS*86400?od/TPS:0,w:fr.length===4?fr[2]-fr[0]:0,h:fr.length===4?fr[3]-fr[1]:0,st:nm(m,'Start',0)/TPS,hasA:!!as,synth:!/[\\/.]/.test(path)||!kind&&!!title};}

  function readSeq(D,seq,ctx){const uid=seq.getAttribute('ObjectUID'),notes=ctx.notes,items=[],caps=[];let vg=null,ag=null;const dg=[];
    for(const g of kids(k1(seq,'TrackGroups'),'TrackGroup')){const o=D.ref(k1(g,'Second'));if(!o)continue;if(o.tagName==='VideoTrackGroup')vg=o;else if(o.tagName==='AudioTrackGroup')ag=o;else dg.push(o);}
    const fr=(tx(vg,'FrameRect')||'').split(',').map(Number),W=fr.length===4?fr[2]-fr[0]:1920,H=fr.length===4?fr[3]-fr[1]:1080,tf=nm(vg,'TrackGroup/FrameRate',0),fps=tf>0?TPS/tf:30;
    const trs=g=>kids(at(g,'TrackGroup/Tracks'),'Track').sort((a,b)=>+a.getAttribute('Index')-+b.getAttribute('Index')).map(D.ref),T={v:[],a:[]};
    const read=(tr,kind,ti)=>{if(!tr)return;const Tk=at(tr,'ClipTrack/Track');T[kind].push({name:tx(Tk,'Node/Properties/MZ.TrackName'),mute:yes(tx(Tk,'IsMuted')),lock:yes(tx(Tk,'IsLocked'))});
      const byI=new Map();for(const r of kids(at(tr,'ClipTrack/ClipItems/TrackItems'),'TrackItem')){const o=D.ref(r);if(!o)continue;const it=readItem(D,o,kind,ti,{W,H,fps},ctx);if(it){items.push(it);byI.set(o,it);}}
      const own=[...byI.values()].sort((a,b)=>a.start-b.start);
      for(const r of kids(at(tr,'ClipTrack/TransitionItems/TrackItems'),'TrackItem')){const o=D.ref(r);if(!o)continue;const I=o.getElementsByTagName('TrackItem')[0];if(!I)continue;const s=nm(I,'Start',0)/TPS,e=nm(I,'End',0)/TPS;if(!(e>s))continue;
        let mn=(o.getElementsByTagName('MatchName')[0]||{}).textContent||'',dn=(o.getElementsByTagName('DisplayName')[0]||{}).textContent||'';if(!mn)for(const x of o.getElementsByTagName('*')){const q=x.hasAttribute('ObjectRef')&&D.ref(x);if(!q||q===o)continue;const a=q.getElementsByTagName('MatchName')[0];if(a){mn=a.textContent;dn=dn||(q.getElementsByTagName('DisplayName')[0]||{}).textContent||'';break;}}
        const tol=1.5/fps,B=own.find(c=>c.start>=s-tol&&c.start<=e+tol&&c.start<e-1e-4),A=own.find(c=>c!==B&&c.start+c.dur>=s-tol&&c.start+c.dur<=e+tol&&c.start+c.dur>s+1e-4);const X={s,e,m:mn.trim(),n:dn.trim()};if(B&&A&&Math.abs(A.start+A.dur-B.start)<tol)B.tr=X;else{if(B)B.trIn=X;if(A)A.trOut=X;}}};
    trs(vg).forEach((t,i)=>read(t,'v',i));trs(ag).forEach((t,i)=>read(t,'a',i));
    for(const g of dg)for(const t of trs(g)){if(!t||!/Caption/.test(t.tagName))continue;const L=[];for(const r of kids(at(t,'ClipTrack/ClipItems/TrackItems'),'TrackItem').concat(kids(at(t,'DataClipTrack/ClipTrack/ClipItems/TrackItems'),'TrackItem'))){const o=D.ref(r);if(!o)continue;const I=[...o.getElementsByTagName('TrackItem')].find(x=>k1(x,'End'));if(!I)continue;let s='';for(const b of o.getElementsByTagName('BlockVectorItem')){const q=D.ref(b);if(!q)continue;const x=capText(D.bin(q.getElementsByTagName('FormattedTextData')[0]));if(x)s+=(s?'\n':'')+x;}
          const a=nm(I,'Start',0)/TPS,e=nm(I,'End',0)/TPS;if(s&&e>a)L.push({t:s.replace(/[\r\u2028\u0003]/g,'\n'),start:a,dur:e-a});}if(L.length)caps.push(L);}
    const marks=[];const mo=D.ref(at(seq,'MarkerOwner/Markers'))||D.ref(k1(seq,'Markers'));if(mo)for(const j of mo.textContent.match(/\{"DVAMarker".*?\}\}(?=\s|$|\{)/g)||[]){try{const m=JSON.parse(j).DVAMarker,t=m.mStartTime&&+m.mStartTime.ticks/TPS;if(isFinite(t))marks.push({t,name:m.mName||m.mComment||'標記',note:m.mName&&m.mComment||''});}catch(e){}}
    return{uid,name:tx(seq,'Name')||'Premiere 序列',fps,ntsc:Math.abs(fps-Math.round(fps))>.004,W,H,items,caps,marks,tracks:T,vCount:T.v.length,aCount:T.a.length};}

  function readItem(D,o,kind,ti,S,ctx){const notes=ctx.notes,CT=k1(o,'ClipTrackItem');if(!CT)return null;const start=nm(CT,'TrackItem/Start',0)/TPS,end=nm(CT,'TrackItem/End',0)/TPS;if(!(end>start))return null;
    const it={kind,ti,start,dur:end-start,en:!yes(tx(CT,'IsMuted')),speed:1,in:0,rev:false};const sub=D.ref(k1(CT,'SubClip')),clip=sub&&D.ref(k1(sub,'Clip')),C=k1(clip,'Clip');it.name=tx(sub,'Name');
    const CP=comps(D,CT);
    if(C){const In=Math.max(0,nm(C,'InPoint',0)),Out=nm(C,'OutPoint',0),sp=Math.abs(nm(C,'PlaybackSpeed',1))||1;it.rev=yes(tx(C,'PlayBackwards'))||nm(C,'PlaybackSpeed',1)<0;const L=(Out-In)/TPS;it.speed=sp;
      /* 變速片段的起點有的檔記素材秒數、有的記時間軸秒數：用長度判斷是哪一種 */
      it.in=Math.abs(sp-1)>1e-4&&L>0&&Math.abs(L-it.dur)<Math.abs(L-it.dur*sp)?In/TPS*sp:In/TPS;it.kin=In/TPS;it.klen=L>0?L:it.dur;if(it.rev)notes.add('倒轉的片段請對一下起點');if(k1(C,'TimeRemapping')&&/Keyframes/.test(k1(C,'TimeRemapping').innerHTML||''))notes.add('變速曲線只帶進平均速度');}
    else{it.kin=0;it.klen=it.dur;}
    /* 1＝在 Premiere 按過「縮放到影格大小」：縮放 100% 是剛好放進畫面，不是原本像素 */if(clip&&nm(clip,'ScaleToFramePolicy',0)===1)it.sf=true;
    const src=C&&D.ref(k1(C,'Source'));
    const nested=src&&D.ref(at(src,'SequenceSource/Sequence'));
    if(nested){if(nested.tagName!=='Sequence'||ctx.stack.includes(nested))return null;if(kind==='a'){it.nestA=nested.getAttribute('ObjectUID');return it;}ctx.stack.push(nested);it.nest=readSeq(D,nested,ctx);ctx.stack.pop();if(yes(tx(src,'IsMulticam'))||yes(tx(clip,'IsMulticam'))||yes(tx(o,'IsMulticam')))notes.add('多機位片段照巢狀帶進來，全部機位都在，請自己關掉不用的');}
    const md=src&&D.ref(at(src,'MediaSource/Media'));if(md&&!nested){it.f=mediaInfo(D,md,src);if(it.f.st>0&&it.f.dur&&it.in>it.f.dur+.5&&it.in-it.f.st>=-.1)it.in=Math.max(0,it.in-it.f.st);}
    if(kind==='a'){it.vol=1;const g=nm(clip,'Gain',nm(sub,'Gain',1));if(g>0)it.vol*=g;for(const c of CP){if(c.off)continue;if(/Volume/i.test(c.m)&&!/Channel/i.test(c.m)){const mu=kfOf(c.P['#0']),lv=kfOf(c.P['#1']);if(mu&&mu.v===1)it.en=false;if(lv&&typeof lv.v==='number'&&isFinite(lv.v)){const k=lv.ub>0&&lv.ub<=1?1/.17782794:1;const top=lv.K?Math.max(...lv.K.map(q=>q.v)):lv.v;it.vol*=top*k;if(lv.K&&top>0)it.vk=lv.K.map(q=>({m:q.t,g:q.v/top}));}}else if(!c.intr&&c.m&&!/Panner|Pan\b|Internal/i.test(c.m))ctx.fx.add(c.n||c.m);}return it.f&&!it.f.synth?it:it.f&&it.f.kind?it:null;}
    /* 畫面效果 */
    const ttl=[];it.vis=true;const g=c=>i=>kfOf(c.P[i]);
    for(const c of CP){const q=g(c),m=c.m;
      if(c.off){continue;}
      if(m==='AE.ADBE Motion'){it.mo={p:q(1),s:q(2),sw:q(3),u:q(4),r:q(5),a:q(6)};{const u=it.mo.u,w=it.mo.sw,h=it.mo.s;if(u&&u.v===0&&w&&h&&Math.abs(w.v-h.v)>.5)notes.add('寬高分開縮放的片段，照高度的比例帶進來');}const cr=[8,9,10,11].map(i=>q(i)).map(x=>x&&typeof x.v==='number'?x.v:0);if(cr.some(x=>x>0))it.crop={l:cr[0],t:cr[1],r:cr[2],b:cr[3]};}
      else if(m==='AE.ADBE Opacity'){it.o=q(1);const b=q(2);if(b&&b.v>1)notes.add('疊圖的混合模式要自己重選（檔案裡只有編號）');if(Object.keys(c.P).length>6)void 0;}
      else if(m==='AE.ADBE Text'){const u=D.bin(k1(c.P[1],'StartKeyframeValue')),t=textOf(u);if(t&&t.t)ttl.push({...t,p:q(3),s:q(4),r:q(7),o:q(8),a:q(9)});}
      else if(m==='AE.ADBE Shape'){const s=shapeOf(D.bin(k1(c.P[1],'StartKeyframeValue')),D.bin(k1(c.P[2],'StartKeyframeValue')));if(s)ttl.push({shape:s,p:q(4),s:q(5),r:q(8),o:q(9),a:q(10)});}
      else if(/^AE\.ADBE AECrop/.test(m)){const v=[1,2,3,4].map(i=>{const x=q(i);return x&&typeof x.v==='number'?x.v:0;});it.crop={l:v[0],t:v[1],r:v[2],b:v[3]};}
      else if(/Horizontal Flip/.test(m))it.flipH=true;
      else if(/Black & White|Black and White/.test(m))it.sa=0;
      else if(/Graphic Group|Vector Motion|AE\.ADBE Anchor/i.test(m)||c.intr&&!m)void 0;
      else ctx.fx.add(c.n||m.replace(/^AE\.(ADBE )?/,''));}
    if(ttl.length){it.ttl=ttl;delete it.f;return it;}
    if(it.nest)return it;
    if(yes(tx(clip,'AdjustmentLayer'))||yes(tx(C,'AdjustmentLayer'))||/adjustment/i.test(it.f&&it.f.title||'')){notes.add('調整圖層沒有帶進來（它的調色要在這邊重做）');return null;}
    if(!it.f){notes.add('有一段沒有素材來源，跳過了');return null;}
    if(!it.f.kind&&/^(transparent video|透明視訊|透明视频)$/i.test(it.f.title||it.name))return null;
    if(!it.f.kind&&/^(black video|黑色視訊|黑场视频)$/i.test(it.f.title||it.name)){it.solid='#000000';delete it.f;return it;}
    if(!it.f.kind){if(/graphic|\.mogrt|\.aegraphic/i.test(it.f.name+it.f.title))notes.add('動態圖形範本（mogrt）的字讀不出來，沒有帶進來');else if(/\.aep/i.test(it.f.path))notes.add('連到 After Effects 的片段沒有帶進來（請先在 Premiere 算成影片）');else notes.add('色塊、黑場這類不是檔案的素材沒有帶進來：「'+(it.name||it.f.title||'未命名')+'」');return null;}
    return it;}

  async function open(file){const D=load(await xmlOf(file)),rs=new Map(),memo=new Map();
    /* 清單：每個序列多長、幾段；被別人巢狀用到的排後面 */
    const used=new Set();for(const q of D.root.getElementsByTagName('SequenceSource')){const s=D.ref(k1(q,'Sequence'));if(s)used.add(s);}
    const L=D.seqs.map(s=>{let end=0,n=0;for(const g of kids(k1(s,'TrackGroups'),'TrackGroup')){const o=D.ref(k1(g,'Second'));for(const t of kids(at(o,'TrackGroup/Tracks'),'Track')){const tr=D.ref(t);for(const r of kids(at(tr,'ClipTrack/ClipItems/TrackItems'),'TrackItem')){const i=D.ref(r);if(!i)continue;n++;end=Math.max(end,nm(i,'ClipTrackItem/TrackItem/End',0));}}}return{id:s.getAttribute('ObjectUID'),name:tx(s,'Name')||'序列',dur:end/TPS,n,nested:used.has(s)};}).filter(s=>s.n);
    L.sort((a,b)=>a.nested-b.nested||b.dur-a.dur);
    return{list:L,read:id=>{const s=id?D.seqs.find(x=>x.getAttribute('ObjectUID')===id||tx(x,'Name')===id):L[0]&&D.uid.get(L[0].id);if(!s)throw new Error(L.length?'找不到這個序列':'專案裡沒有放了片段的序列');const ctx={notes:new Set(),fx:new Set(),stack:[s]},r=readSeq(D,s,ctx);if(ctx.fx.size)ctx.notes.add('這些效果要在這邊重做：'+[...ctx.fx].slice(0,6).join('、')+(ctx.fx.size>6?' 等 '+ctx.fx.size+' 種':''));r.notes=[...ctx.notes];return r;}};}
  window.rabyPrproj={open,textOf,TPS,kfOf};
})();
