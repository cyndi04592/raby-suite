'use strict';
/* v612 剪輯：跳接接順、減少雜訊、廣角拉直（pr.js 後面載入，自己寫的，不是 AI 模型）。
   一、跳接接順：轉場 `tr.type='morph'`。口播剪掉一段後，同一個人前後兩個姿勢會跳一下；這裡先在背景把轉場那零點幾秒，前後兩段每一格之間「每一點往哪裡動」算好（shared/flow.js），
       畫的時候照動向把前一段的畫面搬成後一段的畫面，兩段都繼續在動。只存動向（小圖），原圖是畫的當下從兩段影片拿，所以預覽、匯出都是原本的清楚度。
       兩段的縮放、位置不一樣（剪接時順手推近）也一起慢慢變。兩個畫面差太多（不是同一個鏡頭）就退回溶解，並告訴使用者。
   二、特效「減少雜訊」「廣角拉直」：EFX 裡 fix:true 的，套在影片原圖上，在調色、去背、LUT 之前，用顯示卡做。 */
window.prMorph=(function(){
  const sleep=t=>new Promise(r=>setTimeout(r,t)),MAP=new Map(),BAD=new Map();let job=null,tm=0,tick=0;
  const vid=c=>{const m=c&&c.kind!=='text'&&c.kind!=='nest'&&c.mid!=null&&mediaOf(c);return m&&m.kind==='video'&&!m.missing?m:null;};
  /* 這個轉場從什麼時候到什麼時候（跟 trK 一樣的算法） */
  const span=c=>{const d=trD(c),pre=trPre(c);return[c.start-pre,pre+d*(1-trO(c))];},isM=c=>!!(c.tr&&c.tr.type==='morph'&&c.tr.d>0&&vid(c));
  const r3=v=>(+v||0).toFixed(3),ck=(c,t0)=>[c.mid,r3(c.in),r3(c.speed||1),c.rev?1:0,r3(c.start-t0),r3(c.dur),c.vr?JSON.stringify(c.vr):''].join('/');
  const key=(A,B)=>{const[t0,d]=span(B);return ck(A,t0)+'|'+ck(B,t0)+'|'+r3(d)+'|'+Math.round(prRate()*100);};
  const at=(c,m,t)=>Math.max(0,Math.min((m.dur||1e9)-.03,srcAt(c,t)));
  async function seek(e,t){if(Math.abs(e.currentTime-t)<1e-4&&e.readyState>=2&&!e.seeking)return;await new Promise((r,j)=>{const k=setTimeout(()=>j(new Error('讀影片太久')),15000),f=()=>{clearTimeout(k);r();};e.onseeked=f;e.onerror=()=>{clearTimeout(k);j(new Error('讀不到影片'));};e.currentTime=t;});}
  function open(url){const e=document.createElement('video');e.muted=true;e.preload='auto';e.playsInline=true;return new Promise((r,j)=>{const k=setTimeout(()=>j(new Error('讀影片太久')),20000);e.onloadeddata=()=>{clearTimeout(k);r(e);};e.onerror=()=>{clearTimeout(k);j(new Error('讀不到影片'));};e.src=url;});}
  async function make(A,B,o){const ma=vid(A),mb=vid(B),[t0,d]=span(B),fps=prRate(),n=Math.max(2,Math.min(120,Math.round(d*fps))),ar=ma.w/ma.h,ab=mb.w/mb.h;if(Math.abs(ar/ab-1)>.02)throw new Error('兩段影片的長寬比例不一樣');
    const L=448,W=ar>=1?L:Math.max(16,Math.round(L*ar)),H=ar>=1?Math.max(16,Math.round(L/ar)):L,F=rabyFlow.open(W,H);let a=null,b=null;
    try{a=await open(ma.proxy||ma.url);b=await open(mb.proxy||mb.url);const Q=[],df=[];let bad=0,cut=0;
      for(let i=0;i<=n;i++){if(o.stop&&o.stop())throw new Error('cancel');const t=t0+d*i/n,k=ease(i/n);await seek(a,at(A,ma,t));await seek(b,at(B,mb,t));if(k<.02||k>.98){Q.push(null);continue;}const x=F.frame(a),y=F.frame(b);Q.push(F.pair(x,y,[k]).then(r=>{if(r.cut)cut++;bad+=r.bad||0;return r.cut?null:pack(r.out[0]);}));F.drop(x);F.drop(y);o.onP&&o.onP(i/n);}
      const R=await Promise.all(Q),m=Q.filter(Boolean).length;if(m&&cut>m/2)throw new Error('這兩個畫面差太多，用溶解代替。適合同一個鏡頭剪掉中間一段的地方');return{w:F.w,h:F.h,n,t0off:0,R,bad:m?bad/m:0};}
    finally{F.close();for(const e of[a,b])if(e){e.removeAttribute('src');e.load();}}}
  /* 動向存小一點：半精度 → 16 位元整數，用的時候再展開 */
  const pack=f=>{const o=new Int16Array(f.length);for(let i=0;i<f.length;i++)o[i]=Math.max(-32767,Math.min(32767,Math.round(f[i]*32767)));return o;},un=(()=>{let b=null,l=null;return q=>{if(l!==q){if(!b||b.length!==q.length)b=new Float32Array(q.length);for(let i=0;i<q.length;i++)b[i]=q[i]/32767;l=q;}return b;};})();
  /* 畫 */
  let E=null;function engine(w,h){const m=Math.min(1,(exporting||fullDraw.on?4096:1600)/Math.max(w,h));w=Math.max(16,Math.round(w*m));h=Math.max(16,Math.round(h*m));if(E&&E.W===w&&E.H===h)return E;if(E)E.F.close();E=null;const F=rabyFlow.open(w,h,{workers:1});return E={F,W:w,H:h};}
  function grab(c){let q=null;const rc=renderClip;renderClip=(X,W,H,C,s,sw,sh)=>{q=[s,sw,sh];};try{drawVisual(c);}finally{renderClip=rc;}return q;}
  const mix=(a,b,k)=>{if(a.kf&&a.kf.length||b.kf&&b.kf.length||a.ek||b.ek||(a.fit||'cover')!==(b.fit||'cover'))return b;const o={...b};for(const p of['scale','x','y','rot'])if(typeof a[p]==='number'&&typeof b[p]==='number'&&a[p]!==b[p])o[p]=a[p]+(b[p]-a[p])*k;return o;};
  const _dp=drawPair;drawPair=function(A,B){if(!isM(B)||!vid(A))return _dp.apply(this,arguments);const q=MAP.get(key(A,B));if(!q){if(!exporting)kick();return _dp.apply(this,arguments);}
    q.use=++tick;const[t0,d]=span(B),i=Math.max(0,Math.min(q.n,Math.round((P.t-t0)/d*q.n))),k=ease(i/q.n),r=q.R[i];if(!r){drawVisual(k<.5?A:B,{ghost:1,pre:P.t<B.start?1:0});return;}
    const a=grab(A),b=grab(B);if(!a||!b)return _dp.apply(this,arguments);try{const e=engine(a[1],a[2]),F=e.F;if(F.w*F.h*4!==r.length)return _dp.apply(this,arguments);const x=F.frame(a[0],1),y=F.frame(b[0],1),c=F.draw(x,y,{cut:false,out:[un(r)]},0,k,1);F.drop(x);F.drop(y);renderClip(ctx,P.w,P.h,mix(A,B,k),c,a[1],a[2],P.t,{ghost:1,pre:P.t<B.start?1:0});}catch(er){console.warn('接順',er);BAD.set(key(A,B),er.message);_dp.apply(this,arguments);}};
  /* 背景做 */
  function todo(){const L=[];for(const c of P.clips){if(!isM(c))continue;const a=adjPrev(c);if(!a||!vid(a))continue;const k=key(a,c);if(!MAP.has(k)&&!BAD.has(k))L.push([a,c,k]);}return L.sort((x,y)=>Math.abs(x[1].start-P.t)-Math.abs(y[1].start-P.t));}
  async function one(A,B,k,o){try{const q=await make(A,B,o);q.use=++tick;MAP.set(k,q);}catch(e){if(e.message==='cancel')throw e;BAD.set(k,e.message);if(!o.quiet)toast('接點 '+clock(B.start)+'：'+e.message);}
    if(MAP.size>80){const live=new Set(P.clips.filter(isM).map(c=>{const a=adjPrev(c);return a?key(a,c):'';}));for(const[z]of[...MAP].sort((x,y)=>x[1].use-y[1].use)){if(MAP.size<=80)break;if(!live.has(z))MAP.delete(z);}}}
  const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  async function run(){if(job)return;const L0=todo();if(!L0.length)return;job={n:L0.length,i:0};try{for(;;){while(P.playing||exporting)await sleep(150);const L=todo();if(!L.length)break;const[a,b,k]=L[0];job.id=b.id;job.i++;bar();try{await one(a,b,k,{stop:()=>exporting||!P.clips.includes(b)&&!P.clips.some(c=>c.id===b.id)});}catch(e){}draw.ok=false;lastDrawKey='';sync();}}finally{const n=job.i;job=null;bar();if(n>1)toast('接順做好了，按空白鍵看');}}
  function bar(){document.querySelectorAll('#tlScroll .mpBar').forEach(e=>e.remove());if(!job)return;const q=document.querySelector('#tlScroll .clip[data-id="'+job.id+'"]');if(q){const b=document.createElement('i');b.className='mpBar';b.style.cssText='position:absolute;left:0;bottom:0;height:3px;width:28px;max-width:100%;background:#ffd34d;pointer-events:none';q.append(b);}}
  const kick=()=>{clearTimeout(tm);tm=setTimeout(()=>run(),350);};
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(P.clips.some(isM))kick();return r;};const _ds=deserialize;deserialize=function(){const r=_ds.apply(this,arguments);BAD.clear();kick();return r;};const _im=importMedia;importMedia=async function(){const r=await _im.apply(this,arguments);BAD.clear();if(P.clips.some(isM))kick();return r;};
  /* 匯出前先全部做完 */
  if(window.rabyFast){const _e=rabyFast.encode;rabyFast.encode=async function(o){if(!exporting||exporting.bg)return _e.apply(this,arguments);const L=todo();if(!L.length)return _e.apply(this,arguments);let i=0;for(const[a,b,k]of L){if(!MAP.has(k))await one(a,b,k,{quiet:true,stop:o.cancelled,onP:p=>o.onProgress&&o.onProgress((i+p)/L.length*.2)});i++;}dropAllEls();return _e.call(this,{...o,onProgress:o.onProgress&&(p=>o.onProgress(.2+p*.8))});};}
  /* 哪些接點是跳接：同一支影片、同一條軌道接在一起，但中間少了一段（或倒回去） */
  function jumps(track){const L=[];for(const c of P.clips){if(track&&c.track!==track||!vid(c))continue;const a=adjPrev(c);if(!a||a.mid!==c.mid||!vid(a)||!!a.rev!==!!c.rev)continue;const e=srcAt(a,a.start+a.dur),b=srcAt(c,c.start);if(Math.abs(b-e)<.04)continue;L.push(c);}return L;}
  function apply(o){o=o||{};const J=jumps(o.track),d=Math.max(.1,Math.min(1,+o.dur||.3));if(o.remove){let n=0;for(const c of P.clips)if(c.tr&&c.tr.type==='morph'){delete c.tr;n++;}return{n};}let n=0,had=0;for(const c of J){if(c.tr&&c.tr.type!=='morph'){had++;continue;}c.tr=trNew(c,'morph',Math.min(d,c.dur*.8,adjPrev(c).dur*.8));n++;}return{n,had};}
  async function ui(){try{const on=P.clips.filter(c=>c.tr&&c.tr.type==='morph').length;if(on&&!jumps().some(c=>!c.tr)){if(!await rabyConfirm('現在有 '+on+' 個接點是接順的，要全部拿掉嗎？',{ok:'拿掉'}))return;apply({remove:true});P._lbl='拿掉接順';window.__tlForce=true;commit();return;}const r=apply({});if(!r.n)throw new Error(NOJ);P._lbl='跳接接順';window.__tlForce=true;commit();buildProps();toast(r.n+' 個跳的地方正在接順，好了就能看');}catch(e){toast(e.message);}}
  const NOJ='沒有找到跳接：要同一支影片剪掉中間一段、前後接在一起的地方';
  reg('clip.morphCuts','把跳接接順：同一個人說話，剪掉中間一段後不會跳一下（影片剪掉一段的接點全部加上）','dur（秒，預設 0.3）, track（只做這條軌道）, remove（true＝全部拿掉）',a=>{const r=apply(a);if(!r.n)throw new Error(a&&a.remove?'沒有接順過的接點':NOJ);window.__tlForce=true;P._lbl=a&&a.remove?'拿掉接順':'跳接接順';commit();return{nocommit:true,result:r};});
  return{run,todo,jumps,apply,ui,busy:()=>job,done:()=>MAP.size,bad:()=>[...BAD.values()],_map:MAP};
})();

/* ---------- 修正畫面：減少雜訊、廣角拉直 ---------- */
window.prFix=(function(){
  let g=null,cv=null,PR={},FB=null,dead=false;const ST=new Map();let tick=0;
  const VS='#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0,1);}',HD='#version 300 es\nprecision highp float;in vec2 uv;out vec4 o;uniform sampler2D A,B;uniform vec2 px;uniform float s,q;const vec3 LU=vec3(.299,.587,.114);\n';
  const FS={
    /* 拉直：中間不動，越外面往裡面取；放大剛好補滿上下左右 */
    lens:HD+'uniform vec2 a;void main(){vec2 v=(uv-.5)*a*2.;float b=min(a.x,a.y),k=s*.5,kb=k*b*b,z=kb<1e-5?1.:(1.-sqrt(1.-4.*kb))/(2.*kb);v*=z;v/=1.+k*dot(v,v);o=texture(A,v/a*.5+.5);}',
    /* 同一格裡：附近顏色相近的才平均。明暗看小範圍（細節留著），顏色看大範圍（夜拍的紅綠雜點） */
    space:HD+'void main(){vec4 c=texture(A,uv);vec3 m=vec3(0.);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++)m+=texture(A,uv+vec2(i,j)*px).rgb;m/=9.;float yc=dot(mix(c.rgb,m,.6),LU),sg=.012+.085*s,wy=0.,wc=0.,Y=0.;vec3 C=vec3(0.);'+
      'for(int i=0;i<18;i++){float f=float(i)+.5,r=sqrt(f/18.),t=f*2.39996;vec3 u=texture(A,uv+vec2(cos(t),sin(t))*r*px*(2.2+2.2*s)*q).rgb;float y=dot(u,LU),e=(y-yc)/sg,w=exp(-e*e-r*r);Y+=y*w;wy+=w;}for(int i=0;i<10;i++){float f=float(i)+.5,r=sqrt(f/10.),t=f*2.39996;vec3 h=textureLod(A,uv+vec2(cos(t),sin(t))*r*px*(4.+8.*s)*q,1.+s).rgb;float yh=dot(h,LU),e=(yh-yc)/(sg*2.),w=exp(-e*e);C+=(h-yh)*w;wc+=w;}'+
      'float y0=dot(c.rgb,LU);Y=wy>0.?Y/wy:y0;C=wc>0.?C/wc:c.rgb-y0;vec3 u=vec3(mix(y0,Y,min(1.,s*1.6)))+mix(c.rgb-y0,C,min(1.,s*2.2));o=vec4(clamp(u,0.,1.)*1.,c.a);}',
    /* 跟上一格比：沒有動的地方跟上一格平均，有動的地方用這一格（不會拖影） */
    time:HD+'void main(){vec4 c=texture(A,uv),b=texture(B,uv);vec3 d=vec3(0.);for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec2 k=uv+(vec2(i,j)-.5)*px*2.*q;d+=textureLod(A,k,1.+log2(q)).rgb-textureLod(B,k,1.+log2(q)).rgb;}d=abs(d/4.);float e=max(d.r,max(d.g,d.b)),T=.008+.022*s,w=(.55+.33*s)*(1.-smoothstep(T,T*2.6,e));o=vec4(mix(c.rgb,b.rgb,w),c.a);}',
    /* v616 磨皮＋膚色提亮：只動膚色的地方。大一點範圍、明暗接近的平均（五官邊緣差很多，不會混進來）＝底；最細的紋理留一半，皮膚才不會像塑膠。
       膚色用色度判斷（Cb、Cr 橢圓），從糊一點的圖看，邊緣才不會一格一格 */
    skin:HD+'uniform float b;float sk(vec3 c){float cb=.5-.168736*c.r-.331264*c.g+.5*c.b,cr=.5+.5*c.r-.418688*c.g-.081312*c.b,y=dot(c,LU);vec2 d=vec2(cb-.425,cr-.585)*mat2(.8,.6,-.6,.8);float e=length(d/vec2(.052,.075));return(1.-smoothstep(.85,1.45,e))*smoothstep(.12,.26,y);}'+
      'void main(){vec4 c=texture(A,uv);vec3 lo=textureLod(A,uv,2.+log2(q)).rgb;float m=max(sk(lo),sk(c.rgb)*.6);if(m<.004){o=c;return;}vec3 fin=vec3(0.);for(int j=0;j<2;j++)for(int i=0;i<2;i++)fin+=texture(A,uv+(vec2(i,j)-.5)*px*2.4*q).rgb;fin/=4.;float y0=dot(mix(fin,lo,.5),LU),W=0.,m1=0.,m2=0.;vec3 S=vec3(0.);'+
      'for(int i=0;i<36;i++){float f=float(i)+.5,r=sqrt(f/36.),t=f*2.39996;vec3 u=textureLod(A,uv+vec2(cos(t),sin(t))*r*px*15.*q,1.4+log2(q)).rgb;float yy=dot(u,LU),e=(yy-y0)/.085,w=exp(-e*e-r*r*.8)*(.05+sk(u));S+=u*w;W+=w;m1+=yy;m2+=yy*yy;}'+
      /* 附近明暗變化很大＝頭髮、五官，少動一點 */'m1/=36.;float sd=sqrt(max(0.,m2/36.-m1*m1)),g=1.-.85*smoothstep(.055,.12,sd);'+
      'vec3 B=W>0.?S/W:c.rgb,d=(c.rgb-fin)*mix(1.,.62,s);vec3 r=mix(c.rgb,B+d+(fin-B)*(1.-min(.92,s)),min(1.,s*1.3)*m*g);float y=dot(r,LU);if(b>0.){float k=b*m*.34*(1.-y)*smoothstep(.1,.5,y);r+=k;r=mix(r,vec3(dot(r,LU)),b*m*.16);r.b+=b*m*.012;}o=vec4(clamp(r,0.,1.)*1.,c.a);}',
    copy:HD+'void main(){o=texture(A,uv);}'};
  function init(){cv=document.createElement('canvas');g=cv.getContext('webgl2',{premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});if(!g){dead=true;return false;}cv.addEventListener('webglcontextlost',()=>{g=null;ST.clear();PR={};});
    const sh=(t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(x));return x;};for(const k in FS){const p=g.createProgram();g.attachShader(p,sh(g.VERTEX_SHADER,VS));g.attachShader(p,sh(g.FRAGMENT_SHADER,FS[k]));g.bindAttribLocation(p,0,'p');g.linkProgram(p);PR[k]={p,u:n=>g.getUniformLocation(p,n)};}
    g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);FB=g.createFramebuffer();g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,true);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);return true;}
  const tex=(w,h)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,b);if(w)g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);return t;};
  function pass(n,A,B,to,w,h,U){const p=PR[n];g.useProgram(p.p);g.bindFramebuffer(g.FRAMEBUFFER,to?FB:null);if(to)g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,to,0);g.viewport(0,0,w,h);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,A);g.uniform1i(p.u('A'),0);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,B||A);g.uniform1i(p.u('B'),1);g.uniform2f(p.u('px'),1/w,1/h);for(const k in U)Array.isArray(U[k])?g.uniform2f(p.u(k),...U[k]):g.uniform1f(p.u(k),U[k]);g.drawArrays(g.TRIANGLE_STRIP,0,4);g.activeTexture(g.TEXTURE0);}
  const kill=s=>s.T.forEach(t=>g.deleteTexture(t));
  /* st：這個片段的暫存 T[0] 原圖、T[1]／T[2] 中間、T[3]／T[4] 輪流放「這一格／上一格」的結果 */
  function apply(src,sw,sh,c,nr,un,t,sk,sb){if(dead)return null;if(!g&&!init())return null;const mx=Math.min(1,(exporting||fullDraw.on?4096:1920)/Math.max(sw,sh)),w=Math.max(2,Math.round(sw*mx)),h=Math.max(2,Math.round(sh*mx)),id=c.id;let s=ST.get(id);
    if(!s||s.w!==w||s.h!==h){if(s)kill(s);s={w,h,t:null,f:3,T:[tex(),tex(w,h),tex(w,h),tex(w,h),tex(w,h)]};ST.set(id,s);if(ST.size>5){const[k,o]=[...ST].filter(e=>e[0]!==id).sort((a,b)=>a[1].use-b[1].use)[0];kill(o);ST.delete(k);}}s.use=++tick;
    if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}g.disable(g.BLEND);g.bindTexture(g.TEXTURE_2D,s.T[0]);let up=src;if(sw!==w||sh!==h){if(!apply.k)apply.k=document.createElement('canvas');const k=apply.k;if(k.width!==w||k.height!==h){k.width=w;k.height=h;}const x=k.getContext('2d');x.clearRect(0,0,w,h);x.drawImage(src,0,0,w,h);up=k;}g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,up);
    let A=s.T[0];const mip=t=>{g.bindTexture(g.TEXTURE_2D,t);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_NEAREST);g.generateMipmap(g.TEXTURE_2D);};if(nr>0)mip(A);const D=Math.hypot(w,h),a=[w/D,h/D],q=Math.max(1,Math.min(w,h)/1080);
    if(nr>0){pass('space',A,null,s.T[1],w,h,{s:nr,q});const st=srcAt(c,t),step=2.6/prRate()*Math.max(1,c.speed||1),same=s.t!=null&&Math.abs(st-s.t)<1e-4&&s.nr===nr;
      /* 連續播放才跟上一格比；停著重畫同一格不可以再疊一次 */if(!same){s.f=s.f===3?4:3;s.has=s.t!=null&&Math.abs(st-s.t)<step&&s.nr===nr;}const cur=s.T[s.f],old=s.T[s.f===3?4:3];if(s.has){mip(s.T[1]);mip(old);pass('time',s.T[1],old,cur,w,h,{s:nr,q});}else pass('copy',s.T[1],null,cur,w,h,{});s.t=st;s.nr=nr;A=cur;}else s.t=null;
    if(sk>0||sb>0){mip(A);pass('skin',A,null,s.T[un>0?1:2],w,h,{s:sk||0,b:sb||0,q:Math.max(.5,Math.min(w,h)/1080)});A=s.T[un>0?1:2];}
    if(un>0)pass('lens',A,null,null,w,h,{s:un,a});else pass('copy',A,null,null,w,h,{});return cv;}
  const amt=(c,k)=>{const f=(c.fx||[]).find(f=>f.t===k);return f?f.a/100:0;};
  /* 圖片（不是影片）也能用 */const _rc=renderClip;renderClip=function(x,W,H,c,src,sw,sh,t,sp){if(c&&c.fx&&src&&sw>0&&sh>0&&c.fx.some(f=>f.t==='denoiseV'||f.t==='unfish'||f.t==='skinV'||f.t==='skinB')){const q=c.ek&&window.prEk?prEk.now(c,t):c,n=amt(q,'denoiseV'),u=amt(q,'unfish'),k=amt(q,'skinV'),b=amt(q,'skinB');if(n>0||u>0||k>0||b>0){try{const o=apply(src,sw,sh,c,n,u,t,k,b);if(o)src=o;else if(!prFix.said){prFix.said=1;toast('這台電腦的瀏覽器沒有 WebGL2，減少雜訊、廣角拉直、磨皮沒辦法用');}}catch(e){console.warn('修正畫面',e);}}}return _rc.call(this,x,W,H,c,src,sw,sh,t,sp);};
  return{apply,ST};
})();
