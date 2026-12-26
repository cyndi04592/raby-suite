'use strict';
/* v620 剪輯「變聲、空間感」（window.prVoice，prkol.js 後面載入，指令 audio.voice）：片段 `c.vfx={k 效果,m 強度 0-100,p 音高半音}`。
   全部用瀏覽器內建的聲音節點即時算，預覽和匯出同一套 build()：
   - 音高：兩條一直滑動的延遲線交替淡入淡出（不改速度）；變很多會有一點顫，這是這種做法的特性。
   - 空間：自己算的殘響（固定亂數的雜訊照指數變小），放進 ConvolverNode；回音＝延遲＋回授。
   位置在等化器、左右聲道之後、音量之前（預覽 `r.vx`；匯出包 prEqIn）。片段結束後尾音會自然留著。 */
window.prVoice=(function(){
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
  /* k:[名稱, 分組, 音高, 有沒有強度, 預設強度] */
  const L={low:['低沉','變聲',-4],deep:['怪獸','變聲',-9,1,60],high:['高一點','變聲',3],chip:['花栗鼠','變聲',8],robot:['機器人','變聲',0,1,80],mega:['大聲公','變聲',0,1,80],radio:['老收音機','變聲',0,1,90],water:['水底','變聲',0,1,90],
    room:['房間','空間',0,1,30],bath:['浴室','空間',0,1,40],hall:['大廳','空間',0,1,35],church:['教堂','空間',0,1,35],echo:['回音','空間',0,1,45],chorus:['合唱（變厚）','空間',0,1,50]};
  const IR={room:[.35,7000,.004],bath:[.8,9500,.008],hall:[1.9,5200,.022],church:[4.2,3600,.04]},irC=new Map();
  const on=c=>!!(c&&c.vfx&&(c.vfx.k||c.vfx.p));
  function ir(ctx,k){const id=k+ctx.sampleRate;if(irC.has(id))return irC.get(id);const[T,lp,pre]=IR[k],sr=ctx.sampleRate,n=Math.round((T+pre)*sr),b=ctx.createBuffer(2,n,sr),a=1-Math.exp(-2*Math.PI*lp/sr);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);let s=ch?77003:19937,y=0;const p=Math.round(pre*sr);for(let i=p;i<n;i++){s=(s*1103515245+12345)&0x7fffffff;const t=(i-p)/sr,al=a*Math.exp(-t/T*1.6);y+=al*((s/0x3fffffff-1)-y);d[i]=y*Math.exp(-6.9*t/T)*(t<.004?t/.004:1);}}irC.set(id,b);return b;}
  function build(ctx,v,t0){const inp=ctx.createGain(),out=ctx.createGain(),src=[],K=[];inp.channelCount=2;inp.channelCountMode='explicit';let cur=inp;const G=g=>{const n=ctx.createGain();n.gain.value=g;return n;},BQ=(t,f,q,g)=>{const n=ctx.createBiquadFilter();n.type=t;n.frequency.value=f;if(q!=null)n.Q.value=q;if(g!=null)n.gain.value=g;return n;},osc=(f,t)=>{const o=ctx.createOscillator();o.type=t||'sine';o.frequency.value=f;o.start(t0||0);src.push(o);return o;},chain=(...n)=>{for(let i=1;i<n.length;i++)n[i-1].connect(n[i]);return n[n.length-1];},drive=k=>{const w=ctx.createWaveShaper(),c=new Float32Array(1025);for(let i=0;i<1025;i++){const x=i/512-1;c[i]=Math.tanh(x*k)/Math.tanh(k);}w.curve=c;w.oversample='2x';return w;};
    const p=Math.max(-12,Math.min(12,+v.p||0));
    if(Math.abs(p)>.05){const r=Math.pow(2,p/12),D=.075,sr=ctx.sampleRate,n=Math.max(64,Math.round(D/Math.abs(1-r)*sr)),mix=G(1),bd=ctx.createBuffer(1,n,sr),bg=ctx.createBuffer(1,n,sr),d=bd.getChannelData(0),g=bg.getChannelData(0);for(let i=0;i<n;i++){const u=i/n;d[i]=(r>1?1-u:u)*D;g[i]=Math.sin(Math.PI*u);}
      for(const o of[0,.5]){const dl=ctx.createDelay(.2),gg=G(0),a=ctx.createBufferSource(),b=ctx.createBufferSource();dl.delayTime.value=.003;a.buffer=bd;b.buffer=bg;a.loop=b.loop=true;a.connect(dl.delayTime);b.connect(gg.gain);a.start(t0||0,o*n/sr);b.start(t0||0,o*n/sr);src.push(a,b);chain(cur,dl,gg,mix);}mix.gain.value=.86;cur=mix;}
    const k=v.k,m=Math.max(0,Math.min(100,v.m==null?(L[k]||[])[4]||50:+v.m))/100;
    if(IR[k]||k==='echo'||k==='chorus'){const dry=G(1-m*.45),wet=G(IR[k]?m*(k==='church'?1:1.4):m);chain(cur,dry,out);if(IR[k]){const c=ctx.createConvolver();c.buffer=ir(ctx,k);chain(cur,c,wet,out);}
      else if(k==='echo'){const d=ctx.createDelay(1),f=G(.25+m*.35),lp=BQ('lowpass',3800,.7);d.delayTime.value=.32;chain(cur,d,lp,wet,out);lp.connect(f);f.connect(d);}
      else for(const[t,f,a]of[[.017,.7,.0022],[.024,1.1,.0018]]){const d=ctx.createDelay(.1),q=G(a);d.delayTime.value=t;osc(f).connect(q);q.connect(d.delayTime);chain(cur,d,wet,out);}}
    else if(k==='deep'){const dry=G(1-m*.5),w=G(m*.7);chain(cur,dry,out);chain(cur,drive(5),BQ('lowpass',2200,.7),w,out);}
    else if(k==='robot'){const dry=G(1-m),w=G(m*1.5),rm=G(0),d=ctx.createDelay(.1),f=G(.55);osc(62).connect(rm.gain);d.delayTime.value=.009;chain(cur,dry,out);cur.connect(rm);chain(rm,d,f,d);rm.connect(w);d.connect(w);w.connect(out);}
    else if(k==='mega'||k==='radio'){const dry=G(1-m),w=G(m*(k==='mega'?.75:1));chain(cur,dry,out);chain(cur,BQ('highpass',k==='mega'?520:380,.9),BQ('lowpass',k==='mega'?3600:2900,.9),BQ('peaking',k==='mega'?1800:1300,1.1,k==='mega'?9:5),drive(k==='mega'?6:2.5),w,out);}
    else if(k==='water'){const dry=G(1-m),w=G(m*1.25),lp=BQ('lowpass',480,3),q=G(140);osc(1.7).connect(q);q.connect(lp.frequency);chain(cur,dry,out);chain(cur,lp,w,out);}
    else chain(cur,out);
    return{inp,out,stop(){src.forEach(s=>{try{s.stop();s.disconnect();}catch(e){}});}};}
  const key=v=>v&&(v.k||v.p)?[v.k||'',v.m,v.p||0].join('|'):'';
  /* 匯出 */const _e=window.prEqIn;window.prEqIn=function(ctx,c,dest){if(!on(c))return _e?_e(ctx,c,dest):dest;const b=build(ctx,c.vfx,0);b.out.connect(dest);return _e?_e(ctx,c,b.inp):b.inp;};
  /* 預覽：片段有開才建節點 */
  const _w=wireAudio;wireAudio=function(e,r){_w.apply(this,arguments);if(!r.node||!r.gain)return;try{const from=r.pn?r.pn.out:r.eq?r.eq.out:r.node,a=r.node.context.createGain();from.disconnect();from.connect(a);a.connect(r.gain);r.vx={a,key:'',b:null};}catch(x){}};
  function set(r,c){const x=r.vx,k=key(c&&c.vfx);if(!x||x.key===k)return;x.key=k;x.a.disconnect();if(x.b){x.b.stop();x.b.out.disconnect();x.b=null;}if(!k)x.a.connect(r.gain);else{x.b=build(x.a.context,c.vfx,0);x.a.connect(x.b.inp);x.b.out.connect(r.gain);}}
  const _s=sync;sync=function(){const q=_s.apply(this,arguments);for(const[id,r]of elMap)if(r.vx){const c=P.clips.find(z=>z.id===id);if(c)try{set(r,c);}catch(e){}}return q;};
  function targets(a){const l=(a.clips||(a.clip!=null?[a.clip]:[])).map(id=>P.clips.find(c=>c.id===+id)).filter(Boolean);if(!l.length){const M=window.prMulti?prMulti.all():[],s=P.clips.find(c=>c.id===P.sel);l.push(...(M.length>1?M:s?[s]:[]));}const ok=l.filter(c=>c.kind!=='text'&&mediaOf(c)&&mediaOf(c).kind!=='image');if(!ok.length)throw new Error('先選一個有聲音的片段');return ok;}
  function apply(a){const l=targets(a);if(a.preset&&a.preset!=='none'&&!L[a.preset])throw new Error('沒有這種聲音效果，可以用：'+Object.keys(L).join('、'));for(const c of l){let v=c.vfx?{...c.vfx}:{};if(a.preset==='none')v={};else if(a.preset){v={k:a.preset,p:L[a.preset][2]};if(L[a.preset][3])v.m=L[a.preset][4];}if(a.amount!=null)v.m=Math.max(0,Math.min(100,+a.amount||0));if(a.pitch!=null)v.p=Math.max(-12,Math.min(12,Math.round((+a.pitch||0)*2)/2));if(v.k||v.p)c.vfx=v;else delete c.vfx;}return l;}
  reg('audio.voice','變聲、空間感：低沉、花栗鼠、機器人、大聲公、收音機，或大廳、教堂、回音（可另外調音高，不改速度）','preset（none 拿掉／'+Object.entries(L).map(([k,v])=>k+' '+v[0]).join('／')+'）, pitch（半音 -12～12）, amount（強度 0-100）, clips（片段 id 陣列，不給＝選取的）',a=>{const l=apply(a||{});P._lbl='變聲、空間感';return{clips:l.length,vfx:l[0].vfx||null};});
  const _bp=buildProps;buildProps=function(){const q=_bp.apply(this,arguments);try{const c=P.clips.find(x=>x.id===P.sel);if(!c||c.kind==='text')return q;const m=mediaOf(c);if(!m||m.kind==='image'||typeof isAdjClip==='function'&&isAdjClip(c))return q;const at=document.querySelector('#props .panBox');if(!at)return q;
      const box=E('div','vfxBox'),s=E('select');s.id='cVfx';s.append(new Option('不用','none'));for(const g of['變聲','空間']){const o=E('optgroup');o.label=g;for(const k in L)if(L[k][1]===g)o.append(new Option(L[k][0],k));s.append(o);}const v=c.vfx||{};s.value=v.k||'none';s.onchange=()=>{runCmd('audio.voice',{clips:[c.id],preset:s.value});commit();sync();buildProps();if(s.value!=='none')toast('已套用，播放時就聽得到');};box.append(uiRow('變聲、空間',s));
      const sl=(t,id,lo,hi,val,arg,u)=>{const r=E('div','row'),i=E('input'),b=E('label','',t),n=E('span','',val+u);i.type='range';i.id=id;i.min=lo;i.max=hi;i.step=arg==='pitch'?.5:1;i.value=val;n.style.cssText='min-width:46px;text-align:right;font-size:12px';i.oninput=()=>{n.textContent=i.value+u;apply({clips:[c.id],[arg]:+i.value});sync();};i.onchange=()=>{P._lbl='變聲、空間感';commit();};i.ondblclick=()=>{i.value=arg==='pitch'?(L[v.k]||[])[2]||0:(L[v.k]||[])[4]||50;i.oninput();i.onchange();};r.append(b,i,n);box.append(r);};
      if(v.k&&L[v.k][3])sl('強度','cVm',0,100,v.m==null?L[v.k][4]:v.m,'amount','');sl('音高','cVp',-12,12,v.p||0,'pitch',' 半音');at.after(box);}catch(e){}return q;};
  return{L,on,build,apply};
})();
