/* 剪輯 v604：匯出前檢查、整片音量（在 pr.js 後面載入）
   一、匯出前檢查 window.prCheck：把交片前要自己看一遍的事先看完，每一項點了就跳過去，能修的給按鈕。
      畫面：黑畫面、閃一下的短片段（3 格以內）、邊緣露黑、缺素材、素材不夠長停住、放太大會糊、同一段用兩次、軌道眼睛關著
      字幕：太快來不及讀、超出畫面、直式被 App 的文字蓋住、疊在別的字上、忘了改的「輸入字幕」
      聲音：先混一次音再量：會破音、太大聲太小聲、中間沒聲音、只有一邊有聲音、結尾突然切斷
      看的是時間軸的排法，不是畫面內容（素材自己是黑的、失焦看不出來）。
   二、整片音量：A1 軌道上的 mst={l 目標 LUFS}（跟著復原、專案檔、序列走）。匯出時整條混音調到目標，超過的地方用限幅器壓住，真實峰值不超過 -1 dBTP。
      expAudio() 會呼叫 prMaster.apply；預覽是約略的（瀏覽器內建壓縮器），匯出才是精算。沒設定＝跟以前完全一樣。 */
(function(){
  /* ================= 限幅器（背景執行緒） ================= */
  function work(){
    /* 真實峰值：兩點之間插 3 點再看（4 倍取樣），只算可能超過的地方 */
    const T=12,PH=[1,2,3].map(p=>{const h=[];let s=0;for(let i=-T+1;i<=T;i++){const x=i-p/4,w=.5+.5*Math.cos(Math.PI*x/(T+.5)),v=(x===0?1:Math.sin(Math.PI*x)/(Math.PI*x))*w;h.push(v);s+=v;}return h.map(v=>v/s);});
    function peaks(C,k,ceil){const n=C[0].length,o=new Float32Array(n);let mx=0;const lo=ceil*.6/k;for(const d of C)for(let i=0;i<n;i++){const a=Math.abs(d[i]);let p=a;if(a>lo||i+1<n&&Math.abs(d[i+1])>lo){for(const h of PH){let s=0;for(let j=0;j<h.length;j++){const q=i+j-T+1;if(q>=0&&q<n)s+=d[q]*h[j];}s=Math.abs(s);if(s>p)p=s;}}p*=k;if(p>o[i])o[i]=p;if(p>mx)mx=p;}return{o,mx};}
    function limit(C,sr,k,ceil){const n=C[0].length,{o,mx}=peaks(C,k,ceil);let red=0;if(mx<=ceil){for(const d of C)for(let i=0;i<n;i++)d[i]*=k;return{tp:mx,red:0};}
      /* 要壓多少 → 往前看 5 毫秒取最小 → 放開 120 毫秒 → 平均（所以不會有喀聲） */
      const W=Math.max(8,Math.round(.005*sr)),rel=1-Math.exp(-1/(.12*sr)),g=new Float32Array(n),Q=new Int32Array(n);for(let i=0;i<n;i++)g[i]=o[i]>ceil?ceil/o[i]*.995:1;
      let h=0,t=0;const m=new Float32Array(n);for(let i=0,e=0;i<n;i++){const z=Math.min(n-1,i+W);for(;e<=z;e++){while(t>h&&g[Q[t-1]]>=g[e])t--;Q[t++]=e;}while(Q[h]<i-W)h++;m[i]=g[Q[h]];}
      let v=1;for(let i=0;i<n;i++){v=m[i]<v?m[i]:v+(m[i]-v)*rel;m[i]=v;}
      let s=0;const H=W>>1;for(let i=0;i<Math.min(n,H);i++)s+=m[i];let c=Math.min(n,H);for(let i=0;i<n;i++){if(i+H<n){s+=m[i+H];c++;}if(i-H-1>=0){s-=m[i-H-1];c--;}g[i]=Math.min(1,s/c);}
      for(let i=0;i<n;i++){if(g[i]<1-red)red=1-g[i];}for(const d of C)for(let i=0;i<n;i++)d[i]*=k*g[i];return{tp:peaks(C,1,ceil).mx,red:-20*Math.log10(Math.max(1e-4,1-red))};}
    onmessage=e=>{const{id,C,sr,k,ceil,scan}=e.data;if(!scan){const r=limit(C,sr,k,ceil);postMessage({id,C,...r},C.map(c=>c.buffer));return;}
      /* 只量：真實峰值、破音的時間、每 0.1 秒的大小、左右差、結尾 */
      const{o,mx}=peaks(C,1,1),n=o.length,B=Math.round(sr*.1),lv=[],hot=[];for(let i=0;i<n;i+=B){let p=0,s=0;const z=Math.min(n,i+B);for(let j=i;j<z;j++){if(o[j]>p)p=o[j];for(const d of C)s+=d[j]*d[j];}lv.push(Math.sqrt(s/(z-i)/C.length));if(p>1)hot.push(i/sr);}
      const en=C.map(d=>{let s=0;for(let i=0;i<n;i++)s+=d[i]*d[i];return Math.sqrt(s/n);});let tl=0;const a=Math.max(0,n-Math.round(sr*.03));for(const d of C)for(let i=a;i<n;i++)tl=Math.max(tl,Math.abs(d[i]));postMessage({id,tp:mx,lv,hot,en,tail:tl});};
  }
  let W=null,seq=1;const wait=new Map();
  function ask(d,tr){if(!W){W=new Worker(URL.createObjectURL(new Blob(['('+work+')()'],{type:'text/javascript'})));W.onmessage=e=>{const f=wait.get(e.data.id);wait.delete(e.data.id);f&&f[0](e.data);};W.onerror=e=>{for(const f of wait.values())f[1](new Error('聲音處理失敗：'+e.message));wait.clear();W=null;};}
    const id=seq++;return new Promise((r,j)=>{wait.set(id,[r,j]);W.postMessage({...d,id},tr||[]);});}
  const chans=b=>Array.from({length:Math.min(2,b.numberOfChannels)},(_,c)=>b.getChannelData(c).slice()),dB=v=>20*Math.log10(Math.max(1e-7,v));
  const CEIL=Math.pow(10,-1/20);
  /* 把一段混音調到目標響度；限幅會讓它小聲一點點，所以量完再補一次 */
  async function toLufs(buf,target){const L0=await prAudioExport.lufs(buf);if(L0<=-69)return{buf,lufs:L0,gain:0,out:L0,tp:-99,red:0};let g=Math.min(30,target-L0),R=null,o=null,l=0,lo=null,hi=null;
    for(let k=0;k<6;k++){const C=chans(buf);R=await ask({C,sr:buf.sampleRate,k:Math.pow(10,g/20),ceil:CEIL},C.map(c=>c.buffer));o=new AudioBuffer({length:buf.length,numberOfChannels:R.C.length,sampleRate:buf.sampleRate});R.C.forEach((c,i)=>o.copyToChannel(c,i));if(!R.red){l=target;break;}l=await prAudioExport.lufs(o);if(Math.abs(target-l)<.2||R.red>14&&l<target)break;if(l<target)lo=[g,l];else hi=[g,l];/* 加的一部分會被壓掉，所以多加一點；過頭了就在兩次中間找 */g=lo&&hi?lo[0]+(hi[0]-lo[0])*(target-lo[1])/(hi[1]-lo[1]):g+(target-l)*(l<target?1.6:1);}
    return{buf:o,lufs:L0,gain:g,out:l,tp:dB(R.tp),red:R.red,limited:target-l>1};}

  /* ================= 整片音量 ================= */
  const host=()=>TRACKS.find(t=>t.id==='A1')||TRACKS.find(t=>t.kind==='a'),get=()=>{const t=host();return t&&t.mst||null;};
  const LV=[[-14,'統一到 -14 LUFS','YouTube、IG、抖音、Spotify 的標準'],[-16,'統一到 -16 LUFS','Podcast、Apple 的標準'],[-24,'統一到 -24 LUFS','電視台播出常用'],[0,'照時間軸的音量','不另外調整']];
  let last=null;/* 最近量到的：{key,lufs,tp…} */
  const aKey=()=>JSON.stringify([P.clips.filter(c=>c.kind!=='text'),TRACKS.map(t=>[t.id,t.vol,t.mute,t.solo]),ioOn()?P.io:0]);
  async function measure(){const key=aKey();if(last&&last.key===key)return last;const b=await expAudio({raw:true});const r={key,none:!b};if(b){const C=chans(b);Object.assign(r,{lufs:await prAudioExport.lufs(b)},await ask({C,sr:b.sampleRate,scan:true},C.map(c=>c.buffer)));}last=r;wire();return r;}
  /* 預覽：增益＋瀏覽器的壓縮器（門檻 -1.5 dB、20:1），約略像 */
  let node=null;function wire(){if(!actx||!master||!masterAn)return;const m=get();if(!m){if(node){master.disconnect(node[0]);node[1].disconnect();node[2].disconnect();node=null;master.connect(masterAn);}return;}
    if(!node){const a=actx.createGain(),c=actx.createDynamicsCompressor(),z=actx.createGain();c.threshold.value=-1.5;c.knee.value=0;c.ratio.value=20;c.attack.value=.002;c.release.value=.12;z.gain.value=Math.pow(10,-.86/20);/* 內建的會自己補一點音量，扣回來 */a.connect(c);c.connect(z);z.connect(masterAn);master.disconnect(masterAn);master.connect(a);node=[a,c,z];}
    const g=last&&last.lufs>-69?Math.min(30,m.l-last.lufs):0;node[0].gain.setTargetAtTime(Math.pow(10,g/20),actx.currentTime,.05);}
  let mt=0;const later=()=>{clearTimeout(mt);if(get())mt=setTimeout(()=>{if(P.playing||exporting)return later();measure().catch(()=>{});},1500);};
  function setM(l){const t=host();if(!t)throw new Error('沒有聲音軌');l=+l||0;if(l&&!(l>=-36&&l<=-6))throw new Error('目標響度請填 -36 到 -6（LUFS）');if((t.mst&&t.mst.l||0)===l)return get();if(l)t.mst={l};else delete t.mst;P._lbl=l?'整片音量 '+l+' LUFS':'整片音量照時間軸';commit();return get();}
  window.prMaster={get,set:setM,toLufs,measure,
    apply:async b=>{const m=get();if(!b||!m)return b;const r=await toLufs(b,m.l);prMaster.lastOut=r;return r.buf;},
    async ask(){const m=get(),k=await rabyChoose('整片音量（匯出時用）',LV.map(([l,n,d])=>[String(l),((m?m.l:0)===l?'● ':'')+n,d]));if(k==null)return;try{setM(k);toast(+k?'匯出時會統一到 '+k+' LUFS，最大聲的地方自動壓住不破音':'匯出時照時間軸的音量');}catch(e){toast(e.message);}}};
  const cm=commit;commit=function(){const r=cm.apply(this,arguments);wire();later();soon();return r;};
  const rs=restore;restore=function(){const r=rs.apply(this,arguments);wire();later();soon();return r;};

  /* ================= 檢查 ================= */
  const E=.012,end=c=>c.start+c.dur,fr=()=>1/P.fps,tc=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+s.toFixed(1).padStart(4,'0');};
  const top=()=>P.clips.filter(c=>!c.nest),shown=c=>!c.off&&!(trackOf(c.track)||{}).hide,locked=c=>!!(trackOf(c.track)||{}).lock,nm=c=>c.kind==='text'?String(c.text).replace(/\s+/g,' ').slice(0,14):c.kind==='nest'?c.name:(m=>m?(m.label||m.name):'素材')(mediaOf(c));
  const simple=c=>!c.rot&&!(c.kf&&c.kf.length)&&!c.corner&&!c.stab&&!c.trk&&!c.pin;
  const over=c=>!!(c.gfx||c.shp||c.cred||c.mg);/* 圖卡、形狀、現成動畫：透明的，素材只是一張小圖 */
  const solid=c=>!over(c)&&!c.msk&&!c.tmk&&(c.op==null||c.op>=.995)&&(!c.blend||c.blend==='normal')&&!c.key&&(!c.mask||c.mask==='none')&&!(c.fx||[]).some(f=>/chroma/.test(f.t))&&!(mediaOf(c)||{}).alpha;
  const rect=c=>{if(c.fit==='blur')return[0,0,P.w,P.h];const b=prBox.boxOf(c);return b?[b.x-b.w/2,b.y-b.h/2,b.x+b.w/2,b.y+b.h/2]:null;};
  const covers=c=>{if(!solid(c))return false;if(c.kind==='nest'&&simple(c)&&c.scale===1&&!c.x&&!c.y)return true;const r=rect(c);if(!r)return false;return!!c.rot||r[0]<=1&&r[1]<=1&&r[2]>=P.w-1&&r[3]>=P.h-1;};
  /* 尾巴、開頭還能拉多長 */
  const plain=c=>c.kind!=='nest'&&!c.rev&&!c.ramp&&!c.rv&&!locked(c),room=(c,h)=>{const m=mediaOf(c);if(!m||!plain(c))return 0;if(m.kind==='image')return 1e6;const s=c.speed||1;return h?c.in/s:Math.max(0,(m.dur-c.in)/s-c.dur);};
  const grow=(c,d)=>{c.dur+=d;},growL=(c,d)=>{if(mediaOf(c).kind!=='image')c.in=Math.max(0,c.in-d*(c.speed||1));c.start-=d;c.dur+=d;};
  function scan(){const V=vTracksUp().map(t=>t.id),z=c=>V.indexOf(c.track),A=top(),vis=A.filter(c=>c.kind!=='text'&&kindOf(c)==='v'&&!isAdjClip(c)&&shown(c)),txt=A.filter(c=>c.kind==='text'&&shown(c)&&String(c.text).trim()),T=total(),out=[],F=fr();
    const add=(id,lv,at,title,why,fix)=>{if(at.length)out.push({id,lv,at:at.sort((a,b)=>a.t-b.t),title:typeof title==='function'?title(at.length):title,why,fix});};
    const miss=A.filter(c=>c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{missing:true}).missing);add('missing',3,miss.map(c=>({t:c.start,id:c.id,s:nm(c)})),n=>n+' 段找不到素材檔','把原本的檔案再拖進來一次，檔名一樣就會自動接上。沒接上不能匯出。');
    if(!T)return out;
    /* 畫面一段一段看：最上面、蓋滿畫面的是誰 */
    const pts=[...new Set([0,T,...vis.flatMap(c=>[c.start,Math.min(T,end(c))])].map(v=>Math.round(v*1e4)/1e4))].sort((a,b)=>a-b),cov=new Map(vis.map(c=>[c.id,covers(c)])),seg=[];
    const by=vis.slice().sort((a,b)=>a.start-b.start);let act=[],bi=0;
    for(let i=0;i+1<pts.length;i++){const a=pts[i],b=pts[i+1];if(b-a<1e-3)continue;while(bi<by.length&&by[bi].start<=a+1e-3)act.push(by[bi++]);act=act.filter(c=>end(c)>=b-1e-3);const on=act,f=on.filter(c=>cov.get(c.id)).sort((x,y)=>z(y)-z(x))[0],k=!on.length?'black':f?f.id:'part',l=seg[seg.length-1];if(l&&l.k===k)l.b=b;else seg.push({k,a,b,c:f,on});}
    const black=seg.filter(s=>s.k==='black'&&s.b-s.a>F*.5),lastPic=vis.reduce((m,c)=>Math.max(m,end(c)),0),mid=black.filter(s=>s.a<lastPic-E),tail=black.filter(s=>s.a>=lastPic-E);
    if(vis.length){
      const nb=s=>({p:vis.filter(c=>Math.abs(end(c)-s.a)<E).sort((x,y)=>z(x)-z(y))[0],n:vis.filter(c=>Math.abs(c.start-s.b)<E).sort((x,y)=>z(x)-z(y))[0]});
      add('black',3,mid.map(s=>({t:s.a,d:s.b-s.a,s:s.b-s.a<.5?'閃黑 '+Math.max(1,Math.round((s.b-s.a)/F))+' 格':'黑 '+(s.b-s.a).toFixed(1)+' 秒',seg:s})),n=>n+' 個地方是黑畫面','這幾段時間沒有任何影片或圖片。短的用前後那段補滿；補不滿的把後面往前接。',{n:'補起來',f:list=>{let k=0;for(const q of list.slice().sort((a,b)=>b.t-a.t)){const s=q.seg,d=s.b-s.a,{p,n}=nb(s);if(d<=2&&p&&!p.tr&&room(p)>=d-1e-3){grow(p,d);k++;}else if(d<=2&&n&&room(n,true)>=d-1e-3){growL(n,d);k++;}else{const g=n||p;if(!g||locked(g))continue;const tr=g.track;if(top().some(c=>c.track===tr&&c.start<s.b-E&&end(c)>s.a+E))continue;/* 後面全部往前補（同步的聲音字幕一起） */P.clips.forEach(c=>{if(c.start>=s.b-E&&!locked(c))c.start=Math.max(0,c.start-d);});k++;}}return k;}});
      add('tail',2,tail.map(s=>({t:s.a,d:s.b-s.a,s:'最後 '+(s.b-s.a).toFixed(1)+' 秒'})),'結尾是黑畫面','影片已經播完，聲音或字幕還在。',{n:'剪到畫面結束',f:()=>{let k=0;for(const c of P.clips)if(!locked(c)&&c.start<lastPic-.05&&end(c)>lastPic+E){c.dur=lastPic-c.start;if(kindOf(c)==='a')c.fadeOut=Math.max(c.fadeOut||0,Math.min(.8,c.dur/2));k++;}return k;}});
      const fl=seg.filter((s,i)=>s.c&&s.b-s.a<=F*3.2&&i>0&&i<seg.length-1&&seg[i-1].k!=='black'&&seg[i+1].k!=='black');
      add('flash',3,fl.map(s=>({t:s.a,d:s.b-s.a,id:s.c.id,s:nm(s.c)+'，'+Math.max(1,Math.round((s.b-s.a)/F))+' 格'})),n=>n+' 個片段只閃一下','3 格以內的畫面，多半是剪的時候沒刪乾淨。',{n:'拿掉',f:list=>{let k=0;for(const q of list){const c=P.clips.find(c=>c.id===q.id);if(!c||locked(c))continue;
        if(c.dur>q.d+E){/* 長片段被上面蓋住只露一點：上面那段拉長蓋住 */const u=vis.filter(v=>z(v)>z(c)),p=u.find(v=>Math.abs(end(v)-q.t)<E),n=u.find(v=>Math.abs(v.start-q.t-q.d)<E);if(p&&room(p)>=q.d){grow(p,q.d);k++;}else if(n&&room(n,true)>=q.d){growL(n,q.d);k++;}continue;}
        const same=vis.filter(v=>v.track===c.track&&v!==c),p=same.find(v=>Math.abs(end(v)-c.start)<E),n=same.find(v=>Math.abs(v.start-end(c))<E);if(p&&room(p)>=c.dur)grow(p,c.dur);else if(n&&room(n,true)>=c.dur)growL(n,c.dur);else P.clips.forEach(v=>{if(v!==c&&v.start>=end(c)-E&&!locked(v))v.start=Math.max(0,v.start-c.dur);});P.clips=P.clips.filter(v=>v!==c);k++;}return k;}});
      const ed=[];for(const s of seg)if(s.k==='part'){const c=s.on.slice().sort((x,y)=>z(x)-z(y))[0];if(!c||!simple(c)||!solid(c)||ed.some(q=>q.id===c.id))continue;const r=rect(c);if(!r)continue;const w=Math.min(P.w,r[2])-Math.max(0,r[0]),h=Math.min(P.h,r[3])-Math.max(0,r[1]);if(w>=P.w*.9&&h>=P.h*.9)ed.push({t:s.a,id:c.id,s:nm(c)});}
      add('edge',2,ed,n=>n+' 段的邊邊露出黑色','畫面差一點沒蓋滿，邊緣會有一條黑邊。',{n:'放大到剛好蓋滿',f:list=>{let k=0;for(const q of list){const c=P.clips.find(c=>c.id===q.id);if(!c||locked(c))continue;const r=rect(c),x=(r[0]+r[2])/2-P.w/2,y=(r[1]+r[3])/2-P.h/2,f=Math.max((P.w+2*Math.abs(x))/(r[2]-r[0]),(P.h+2*Math.abs(y))/(r[3]-r[1]));c.scale=Math.ceil(c.scale*f*1000)/1000;k++;}return k;}});
    }else add('novis',2,[{t:0,s:'只有聲音或字幕'}],'整支都沒有畫面','時間軸上沒有影片或圖片。');
    const vv=A.filter(c=>shown(c)&&c.kind!=='text'&&c.kind!=='nest'&&!isAdjClip(c));
    add('short',2,vv.filter(c=>{const m=mediaOf(c);return m&&!m.missing&&m.kind!=='image'&&m.dur&&!c.rev&&!c.ramp&&!c.rv&&!c.freeze&&c.in+c.dur*(c.speed||1)>m.dur+.08;}).map(c=>({t:Math.max(c.start,c.start+(mediaOf(c).dur-c.in)/(c.speed||1)),id:c.id,s:nm(c)})),n=>n+' 段比素材還長','素材播完了，後面會停在最後一格或沒聲音。',{n:'剪到素材結束',f:list=>{let k=0;for(const q of list){const c=P.clips.find(c=>c.id===q.id);if(!c||locked(c))continue;const d=(mediaOf(c).dur-c.in)/(c.speed||1);if(d>.1){c.dur=d;k++;}}return k;}});
    add('soft',1,vis.filter(c=>{const m=mediaOf(c);if(!m||!m.w||over(c)||c.kind==='nest'||c.fit==='blur'||/\.svg$/i.test(m.name||''))return false;const s=(c.fit==='cover'?Math.max(P.w/m.w,P.h/m.h):Math.min(P.w/m.w,P.h/m.h))*c.scale;return s>1.6;}).map(c=>{const m=mediaOf(c),s=(c.fit==='cover'?Math.max(P.w/m.w,P.h/m.h):Math.min(P.w/m.w,P.h/m.h))*c.scale;return{t:c.start,id:c.id,s:nm(c)+'，放大 '+s.toFixed(1)+' 倍'};}),n=>n+' 段放很大，會糊','素材的像素不夠。換大一點的檔，或縮小一點。');
    /* 同一段素材用了兩次 */const dup=[],bm=new Map();for(const c of vis)if(c.kind!=='nest'&&(mediaOf(c)||{}).kind==='video'){const l=bm.get(c.mid)||[];const a=c.in,b=c.in+c.dur*(c.speed||1),h=l.find(q=>Math.min(q.b,b)-Math.max(q.a,a)>.7&&!(q.c.start<end(c)-E&&end(q.c)>c.start+E));if(h)dup.push({t:c.start,id:c.id,s:nm(c)+'，'+tc(h.c.start)+' 用過'});l.push({a,b,c});bm.set(c.mid,l);}
    add('dup',1,dup,n=>n+' 段畫面重複用過','同一段素材在前面出現過。故意的就不用管。');
    const hid=TRACKS.filter(t=>t.hide&&A.some(c=>c.track===t.id&&!c.off));add('hidden',2,hid.map(t=>({t:Math.min(...A.filter(c=>c.track===t.id).map(c=>c.start)),tr:t.id,s:t.name})),n=>n+' 條軌道的眼睛關著','上面的東西匯出不會出現。',{n:'打開',f:l=>{l.forEach(q=>{trackOf(q.tr).hide=false;});return l.length;}});
    const mu=TRACKS.filter(t=>t.kind==='a'&&A.some(c=>c.track===t.id&&!c.off)&&!trackAudible({track:t.id}));add('muted',2,mu.map(t=>({t:Math.min(...A.filter(c=>c.track===t.id).map(c=>c.start)),tr:t.id,s:t.name})),n=>n+' 條聲音軌是靜音的','靜音，或別條開著「獨奏」，匯出不會有聲音。',{n:'打開聲音',f:l=>{TRACKS.forEach(t=>{t.solo=false;});l.forEach(q=>{trackOf(q.tr).mute=false;});return l.length;}});
    if(ioOn())add('io',1,[{t:P.io.a,s:tc(P.io.a)+'～'+tc(P.io.b)}],'只會匯出入點到出點這一段','整支都要的話把入點出點清掉。',{n:'清掉入點出點',f:()=>{P.io=null;drawRuler();return 1;}});
    /* 字幕 */
    const box=new Map(),B=c=>{if(!box.has(c.id))box.set(c.id,fast(c));return box.get(c.id);},caps=txt.filter(isCap).sort((a,b)=>a.start-b.start);
    add('holder',3,txt.filter(c=>/^(輸入字幕|在這裡打字|標題文字)$/.test(String(c.text).trim())).map(c=>({t:c.start,id:c.id,s:nm(c)})),n=>n+' 句字還沒改','還是預設的字。');
    const need=c=>{const s=String(c.bi?c.text.split('\n').slice(0,-1).join(''):c.text).replace(/\s+/g,' '),cj=(s.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)||[]).length,la=(s.replace(/[^\x21-\x7e\u00c0-\u024f]/g,'')).length;return Math.max(.7,cj/9+la/20);};
    const fast1=caps.filter(c=>need(c)>c.dur+.05);
    add('fast',2,fast1.map(c=>({t:c.start,id:c.id,s:nm(c)+'，'+c.dur.toFixed(1)+' 秒'})),n=>n+' 句字幕太快，來不及讀','中文一秒大約讀 9 個字。後面有空就讓它多停一下。',{n:'多停一下',f:l=>{let k=0;const all=P.clips.filter(isCap).sort((a,b)=>a.start-b.start);for(const q of l){const i=all.findIndex(c=>c.id===q.id),c=all[i];if(!c||locked(c))continue;const lim=all[i+1]?all[i+1].start:Math.max(T,end(c)),w=Math.min(need(c)+.02,lim-c.start);if(w>c.dur+.03){c.dur=w;k++;}}return k;}});
    const vert=Math.abs(P.w/P.h-9/16)<.02,os=[],app=[],hitT=[];
    for(const c of txt){if(c.roll||c.credits||c.anim&&c.anim.k==='roll'||c.kf&&c.kf.length)continue;const r=B(c),mx=P.w*.03,my=P.h*.03;if(r[2]-r[0]<P.w*.02)continue;if(r[0]<mx||r[1]<my||r[2]>P.w-mx||r[3]>P.h-my)os.push({t:c.start,id:c.id,s:nm(c)});else if(vert&&isCap(c)&&r[3]>P.h*.775)app.push({t:c.start,id:c.id,s:nm(c)});}
    add('out',3,os,n=>n+' 句字太靠邊或超出畫面','在手機、電視上可能被切掉。',{n:'縮進來',f:l=>{let k=0;for(const q of l){const c=P.clips.find(c=>c.id===q.id);if(!c||locked(c))continue;for(let i=0;i<4;i++){const r=fast(c),w=r[2]-r[0],h=r[3]-r[1],f=Math.min(1,P.w*.9/w,P.h*.9/h);if(f<1){c.size=Math.max(8,Math.floor(c.size*f));continue;}const dx=Math.max(0,P.w*.05-r[0])-Math.max(0,r[2]-P.w*.95),dy=Math.max(0,P.h*.05-r[1])-Math.max(0,r[3]-P.h*.95);c.x+=dx/P.w*100;c.y+=dy/P.h*100;break;}k++;}return k;}});
    add('app',2,app,n=>n+' 句字幕會被 App 的文字蓋住','抖音、Reels 最下面會放帳號名稱和說明，字幕往上移才看得到。',{n:'往上移',f:l=>{const cs=l.map(q=>P.clips.find(c=>c.id===q.id)).filter(c=>c&&!locked(c)),d=Math.max(...cs.map(c=>fast(c)[3]))-P.h*.74;/* 一起移同樣的距離，高低才會一致 */cs.forEach(c=>{c.y=+(c.y-d/P.h*100).toFixed(2);});return cs.length;}});
    const tl=txt.filter(c=>!isCap(c));for(const c of caps)for(const q of tl){if(q.start>=end(c)-.1||end(q)<=c.start+.1)continue;const a=B(c),b=B(q),w=Math.min(a[2],b[2])-Math.max(a[0],b[0]),h=Math.min(a[3],b[3])-Math.max(a[1],b[1]);if(w>4&&h>Math.min(a[3]-a[1],b[3]-b[1])*.2){hitT.push({t:Math.max(c.start,q.start),id:c.id,s:nm(c)+' × '+nm(q)});break;}}
    add('clash',2,hitT,n=>n+' 個地方兩段字疊在一起','字幕和標題同時出現在同一個位置。把其中一個移開。');
    return out;}
  let mx=null;function fast(c){if(c.rich&&c.rich.length&&!c.anim&&!c.shape||!c.anim&&!c.shape&&!c.rich){const x=mx||(mx=document.createElement('canvas').getContext('2d'));let w=0,h=0;const ls=String(c.text).split('\n');if(c.rich){[w,h]=prRich.size(c);}else{x.font=`${c.weight} ${c.size}px ${c.font}`;for(const s of ls)w=Math.max(w,x.measureText(s).width);h=ls.length*c.size*1.12;}w+=(c.strokeW||0);const X=c.x*P.w/100,Y=c.y*P.h/100;return[X-w/2,Y-h/2,X+w/2,Y+h/2];}const b=prBox.boxOf(c);return[b.x-b.w/2,b.y-b.h/2,b.x+b.w/2,b.y+b.h/2];}
  /* 聲音 */
  async function sound(){const m=await measure(),R0=expR0(),out=[],g=get(),add=(id,lv,at,title,why,fix)=>out.push({id,lv,at,title,why,fix}),T=expLen();
    if(m.none||m.lufs<=-69){add('silent',1,[{t:R0}],'整支沒有聲音','故意的就不用管。');return{out,m};}
    if(!g){const fx={n:'統一到 -14',f:()=>{setM(-14);return 1;},self:true},l=m.lufs.toFixed(1);
      const runs=[];for(const t of m.hot)if(!runs.length||t-runs[runs.length-1].z>1)runs.push({t:t+R0,z:t});else runs[runs.length-1].z=t;
      if(m.hot.length)add('clip',3,runs.map(r=>({t:r.t})),runs.length+' 個地方聲音會破掉','幾段聲音疊起來超過上限。統一音量會自動把最大聲的地方壓住。',fx);
      if(m.lufs<-18.5)add('quiet',2,[{t:R0,s:l+' LUFS'}],'整支太小聲','YouTube、IG 的標準是 -14，現在 '+l+'，手機上會聽不清楚。',fx);
      else if(m.lufs>-10.5)add('loud',2,[{t:R0,s:l+' LUFS'}],'整支太大聲','現在 '+l+'，平台會自己把它壓小，聲音會變悶。',fx);}
    const sil=[];let a=-1;const lv=m.lv,q=3e-4,f=lv.findIndex(v=>v>q);let z=lv.length;while(z>0&&lv[z-1]<=q)z--;for(let i=f;i<z;i++){if(lv[i]<=q){if(a<0)a=i;}else{if(a>=0&&i-a>=15)sil.push({t:R0+a/10,s:((i-a)/10).toFixed(1)+' 秒'});a=-1;}}
    if(sil.length)add('hole',1,sil,sil.length+' 個地方完全沒聲音','連現場底噪都沒有，聽起來像斷掉。可以鋪一點音樂或環境音。');
    if(m.en.length>1){const L=m.en[0],R=m.en[1],d=dB(Math.max(L,R))-dB(Math.min(L,R));if(d>20){const cs=P.clips.filter(c=>!c.off&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).kind!=='image'&&!c.chm&&!c.pan);add('oneside',3,[{t:R0,s:L>R?'只有左邊':'只有右邊'}],'只有一邊耳機有聲音','多半是領夾麥克風只錄到一個聲道。',{n:'兩邊都放',f:()=>{cs.forEach(c=>{if(!locked(c))c.chm=L>R?'left':'right';});return cs.length;}});}}
    if(m.tail>.06){const e=R0+T,cs=P.clips.filter(c=>!c.off&&c.kind!=='text'&&c.kind!=='nest'&&(mediaOf(c)||{}).kind!=='image'&&!c.mute&&Math.abs(end(c)-e)<.06);if(cs.length)add('cut',1,[{t:Math.max(0,e-1.5),id:cs[0].id}],'結尾的聲音突然停掉','還很大聲就結束了。',{n:'最後慢慢變小',f:()=>{let k=0;cs.forEach(c=>{if(!locked(c)&&!(c.fadeOut>.1)){c.fadeOut=Math.min(1,c.dur/2);k++;}});return k;}});}
    return{out,m};}

  /* ---- 面板 ---- */
  let pan=null,vis=null,snd=null,busy=false,run=0,st=0;const idx={};
  const css=el('style');css.textContent='#chkPan{position:fixed;right:14px;top:58px;width:350px;max-width:calc(100vw - 20px);max-height:calc(100vh - 380px);min-height:220px;display:flex;flex-direction:column;z-index:80;background:var(--panel2,#26262b);border:1px solid var(--line,#3a3a40);border-radius:var(--r4,14px);box-shadow:var(--sh3,0 14px 40px #0009);color:var(--tx,#eee);font-size:13px}#chkPan[hidden]{display:none}#chkPan .hd{display:flex;align-items:center;gap:8px;padding:10px 12px 8px;cursor:grab;font-weight:600}#chkPan .hd span{flex:1}#chkPan .bd{overflow:auto;padding:0 8px;flex:1}#chkPan .it{display:grid;grid-template-columns:10px 1fr auto;gap:2px 8px;padding:8px 6px;border-radius:10px;cursor:pointer;align-items:center}#chkPan .it:hover{background:var(--panel3,#33333a)}#chkPan .dot{width:8px;height:8px;border-radius:50%;background:#7b8794}#chkPan .l2 .dot{background:#e6b84a}#chkPan .l3 .dot{background:#ff5d5d}#chkPan .wh{grid-column:2/4;color:var(--mut,#9a9aa3);font-size:12px;line-height:1.45}#chkPan .nv{grid-column:2/4;display:flex;align-items:center;gap:6px;font-size:12px}#chkPan .nv b{font-weight:500;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#chkPan .nv button{padding:1px 8px}#chkPan .ft{display:flex;gap:8px;padding:8px 12px 12px;align-items:center}#chkPan .ft span{flex:1;color:var(--mut,#9a9aa3);font-size:12px}#dExp{width:min(590px,94vw);max-width:94vw}#eChk{display:flex;align-items:center;gap:8px;margin:6px 0}#eChk span{flex:1}@media (max-width:820px){#chkPan{left:8px;right:8px;width:auto;max-height:46vh}}';document.head.append(css);
  const list=()=>[...(vis||[]),...(snd?snd.out:[])].sort((a,b)=>b.lv-a.lv);
  function go(it,i){const q=it.at[i];if(!q)return;if(P.playing)pause();idx[it.id]=i;seek(q.t+(q.id&&q.d==null?Math.min(.05,.5/P.fps):0));if(q.id&&P.clips.some(c=>c.id===q.id)){P.selTrack=null;P.sel=q.id;}markSel();buildProps();const sc=$('#tlScroll'),x=P.t*P.pps;if(x<sc.scrollLeft+20||x>sc.scrollLeft+sc.clientWidth-60)sc.scrollLeft=Math.max(0,x-sc.clientWidth/3);draw.ok=false;}
  function fixIt(it){const n=it.fix.f(it.at);if(!n){toast('這幾個要自己處理（軌道鎖住，或前後沒有多的畫面）');return 0;}if(!it.fix.self){P._lbl='檢查：'+it.fix.n;window.__tlForce=true;commit();}return n;}
  function paint(){if(!pan||pan.hidden)return;const L=list(),bd=pan.querySelector('.bd'),y=bd.scrollTop;bd.textContent='';
    for(const it of L){const r=el('div','it l'+it.lv);r.dataset.k=it.id;r.append(el('i','dot'),el('div','tt',it.title));if(it.fix){const b=el('button','mini',it.fix.n);b.onclick=e=>{e.stopPropagation();try{const n=fixIt(it);if(n)toast(it.fix.n+'：好了'+(it.at.length>1&&n<it.at.length?'（'+n+'／'+it.at.length+'，其他的要自己看）':''));}catch(x){toast(x.message);}};r.append(b);}else r.append(el('span'));
      const nv=el('div','nv'),i=Math.min(idx[it.id]||0,it.at.length-1),q=it.at[i];nv.append(el('b',null,tc(q.t)+(q.s?'　'+q.s:'')));if(it.at.length>1){const mv=(d,t)=>{const b=el('button','mini',d<0?'‹':'›');b.title=t;b.onclick=e=>{e.stopPropagation();go(it,(i+d+it.at.length)%it.at.length);paint();};return b;};nv.append(mv(-1,'上一個'),el('span',null,(i+1)+'／'+it.at.length),mv(1,'下一個'));}
      r.append(nv,el('div','wh',it.why));r.onclick=()=>go(it,i);bd.append(r);}
    if(!L.length&&!busy)bd.append(el('div','wh','沒有找到問題，可以匯出了。'));if(busy)bd.append(el('div','wh','正在聽聲音…'));bd.scrollTop=y;
    const m=snd&&snd.m,g=get();pan.querySelector('.ft span').textContent=m&&!m.none&&m.lufs>-69?'整片 '+m.lufs.toFixed(1)+' LUFS'+(g?' → 匯出 '+g.l:''):'';const fx=L.filter(i=>i.fix&&i.id!=='io');const all=pan.querySelector('.al');all.hidden=fx.length<2;pan.querySelector('.hd span').textContent='匯出前檢查'+(L.length?'：'+L.length+' 件事':'');}
  function note(){const e=$('#eChk');if(!e)return;const L=list().filter(i=>i.lv>1),s=e.querySelector('span');s.textContent=L.length?'檢查到：'+L.slice(0,2).map(i=>i.title).join('、')+(L.length>2?'…等 '+L.length+' 件事':''):busy?'正在檢查…':'檢查過了，沒有問題';e.querySelector('button').hidden=!list().length;}
  async function check(){const me=++run;vis=scan();busy=true;paint();note();try{const s=await sound();if(me!==run)return;snd=s;}catch(e){if(me!==run)return;snd=null;}busy=false;vis=scan();paint();note();return list();}
  /* 開著的時候，改了時間軸就自己重看 */const soon=()=>{if(!(pan&&!pan.hidden))return;clearTimeout(st);st=setTimeout(()=>{if(exporting)return;check();},250);};
  function open(){if(!pan){pan=el('div');pan.id='chkPan';pan.innerHTML='<div class="hd"><span></span><button class="mini x" title="關掉">✕</button></div><div class="bd"></div><div class="ft"><span></span><button class="al">能修的都修好</button><button class="pri ex">匯出…</button></div>';document.body.append(pan);
      pan.querySelector('.x').onclick=close;pan.querySelector('.ex').onclick=()=>{close();$('#bExport').click();};
      pan.querySelector('.al').onclick=()=>{let k=0;for(const id of['black','flash','edge','short','fast','out','app','tail','hidden','muted','oneside','cut','clip','quiet','loud']){/* 前面修好了後面可能就不見了，所以每次重看 */const it=[...scan(),...(snd?snd.out:[])].find(i=>i.id===id);if(it&&it.fix)try{if(id==='clip'||id==='quiet'||id==='loud'){if(!get()){const t=host();if(t){t.mst={l:-14};k++;}}}else if(it.fix.f(it.at))k++;}catch(e){}}if(k){P._lbl='檢查：能修的都修好';window.__tlForce=true;commit();toast('修好 '+k+' 件事，不對的話按 Ctrl+Z 一次退回');}else toast('剩下的要自己看');};
      const hd=pan.querySelector('.hd');hd.onpointerdown=e=>{if(e.target.tagName==='BUTTON')return;const r=pan.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;hd.setPointerCapture(e.pointerId);hd.onpointermove=m=>{pan.style.right='auto';pan.style.left=clamp(m.clientX-dx,0,innerWidth-80)+'px';pan.style.top=clamp(m.clientY-dy,0,innerHeight-60)+'px';};hd.onpointerup=()=>{hd.onpointermove=null;};};}
    pan.hidden=false;return check();}
  function close(){if(pan)pan.hidden=true;}
  addEventListener('keydown',e=>{if(e.key==='Escape'&&pan&&!pan.hidden&&!document.querySelector('dialog[open]')){e.stopImmediatePropagation();close();}},true);

  /* 匯出視窗：整片音量＋檢查結果一行 */
  const dx=$('#dExp'),hint=$('#eHint');if(dx&&hint){const r=el('div','row');r.id='eLoudRow';r.append(el('label',null,'整片音量'));const s=el('select');s.id='eLoud';s.append(...[[0,'照時間軸'],[-14,'統一到 -14（YouTube、IG、抖音）'],[-16,'統一到 -16（Podcast）'],[-24,'統一到 -24（電視台）']].map(([v,n])=>new Option(n,v)));s.title='最大聲的地方會自動壓住，不會破音';s.onchange=()=>{try{setM(s.value);}catch(e){toast(e.message);}};r.append(s);const k=el('div');k.id='eChk';k.className='hint';const b=el('button','mini','看一下');b.type='button';b.onclick=()=>{dx.close();open();};k.append(el('span'),b);hint.before(r);hint.after(k);
    const sync=()=>{r.style.display=$('#eFmt').value==='gif'?'none':'';};$('#eFmt').addEventListener('change',sync);
    new MutationObserver(()=>{if(!dx.open)return;const m=get();if(m&&![...s.options].some(o=>+o.value===m.l))s.append(new Option('統一到 '+m.l,m.l));s.value=String(m?m.l:0);sync();check();}).observe(dx,{attributes:true,attributeFilter:['open']});}
  /* 混音台的總輸出 */const bm=buildMixer;buildMixer=function(){bm.apply(this,arguments);const x=[...document.querySelectorAll('#mixer .mx')].pop();if(!x)return;const m=get(),b=el('button','tg'+(m?' on':''),m?String(m.l):'響度');b.id='mxLoud';b.title='整片音量：匯出時統一響度，最大聲的地方自動壓住';b.onclick=()=>prMaster.ask();const h=x.querySelector('.mxs');h&&h.append(b);};
  window.prCheck={open,close,scan,list,run:check};
  reg('project.check','匯出前檢查：黑畫面、閃格、缺素材、字幕太快或超出、聲音破音太小聲…','open（true＝打開面板）, fix（true＝能修的都修好；或給一個 id，例如 black）',async a=>{a=a||{};if(a.open||a.fix)await open();else await check();if(a.fix===true)pan.querySelector('.al').click();else if(a.fix){const it=list().find(i=>i.id===a.fix);if(!it||!it.fix)throw new Error('沒有這一項可以修');fixIt(it);}return{nocommit:true,result:{lufs:snd&&snd.m&&!snd.m.none?+snd.m.lufs.toFixed(1):null,peak:snd&&snd.m&&!snd.m.none?+dB(snd.m.tp).toFixed(1):null,items:list().map(i=>({id:i.id,level:['','看一下','建議改','要處理'][i.lv],title:i.title,at:i.at.map(q=>+q.t.toFixed(2)),fix:i.fix&&i.fix.n}))}};});
  reg('audio.master','整片音量：匯出時統一到目標響度，最大聲的地方自動壓住不破音（-1 dBTP）','lufs（-14 YouTube／IG、-16 Podcast、-24 電視；0＝照時間軸）',a=>{setM(a.lufs);return{nocommit:true,result:get()||{l:0}};});
  wire();
})();
