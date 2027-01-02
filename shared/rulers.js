/* 尺標與參考線（v41，PS、AI 共用）：學專業軟體的做法。
   Ctrl+R 顯示／隱藏尺標；從上方尺標往下拖＝橫的參考線，從左邊尺標往右拖＝直的參考線；
   用移動／選取工具拖參考線可以移動，拖回尺標上就刪掉；Ctrl+; 顯示／隱藏參考線。
   參考線存在文件裡（S.doc.guides＝[{o:'h'|'v',p:畫布座標}]），換陣列不要直接改，復原才會對。
   工具呼叫 rabyRulers.attach({stage, coordEl, view, guides, set, canGrab})。 */
(function(){
  const RW=18;let C=null,showR=false,showG=true,top,left,corner,ov,sig='',rot0=false,drag=null;
  try{showR=localStorage.getItem('raby-rulers')==='1';showG=localStorage.getItem('raby-guides')!=='0';}catch(e){}
  const css=`.rRuler{position:absolute;z-index:40;background:#1d1e23;pointer-events:auto}.rRuler.h{left:0;right:0;top:0;height:${RW}px;cursor:s-resize}.rRuler.v{top:0;bottom:0;left:0;width:${RW}px;cursor:e-resize}
.rCorner{position:absolute;z-index:41;left:0;top:0;width:${RW}px;height:${RW}px;background:#1d1e23;border-right:1px solid #3a3b44;border-bottom:1px solid #3a3b44}
.rGuides{position:absolute;inset:0;z-index:39;pointer-events:none}.gh-h,.gh-h *{cursor:row-resize!important}.gh-v,.gh-v *{cursor:col-resize!important}`;
  function attach(cfg){C=cfg;const st=document.createElement('style');st.textContent=css;document.head.append(st);const S0=cfg.stage;if(getComputedStyle(S0).position==='static')S0.style.position='relative';
    top=document.createElement('canvas');top.className='rRuler h';left=document.createElement('canvas');left.className='rRuler v';corner=document.createElement('div');corner.className='rCorner';corner.title='尺標（Ctrl+R 關掉）';
    ov=document.createElement('canvas');ov.className='rGuides';S0.append(ov,top,left,corner);
    top.title='往下拖＝拉出一條橫的參考線';left.title='往右拖＝拉出一條直的參考線';
    top.addEventListener('pointerdown',e=>startNew(e,'h'));left.addEventListener('pointerdown',e=>startNew(e,'v'));
    S0.addEventListener('pointerdown',grab,true);S0.addEventListener('pointermove',hover,true);
    addEventListener('pointermove',move);addEventListener('pointerup',up);
    addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;const mod=e.ctrlKey||e.metaKey;
      if(mod&&!e.shiftKey&&!e.altKey&&(e.key==='r'||e.key==='R')){e.preventDefault();toggleRulers();}
      if(mod&&!e.altKey&&(e.key===';'||e.code==='Semicolon')){e.preventDefault();toggleGuides();}},true);
    apply();loop();}
  const gl=()=>(C&&C.guides()||[]);
  function off(){const a=C.coordEl().getBoundingClientRect(),b=C.stage.getBoundingClientRect();return{x:a.left-b.left,y:a.top-b.top,sr:b};}
  function toScr(o,p){const v=C.view(),f=off();return o==='h'?f.y+v.panY+p*v.zoom:f.x+v.panX+p*v.zoom;}
  function toDocP(o,clientX,clientY){const v=C.view(),f=off();return o==='h'?(clientY-f.sr.top-f.y-v.panY)/v.zoom:(clientX-f.sr.left-f.x-v.panX)/v.zoom;}
  function apply(){if(!top)return;const on=showR&&!C.view().rot;/* 畫面轉了角度時尺標先收起來（刻度對不上），參考線照樣跟著轉 */top.style.display=left.style.display=corner.style.display=on?'':'none';sig='';try{localStorage.setItem('raby-rulers',showR?'1':'0');localStorage.setItem('raby-guides',showG?'1':'0');}catch(e){}}
  function toggleRulers(v){showR=v==null?!showR:!!v;apply();if(C&&C.toast)C.toast(showR?'尺標已顯示：從尺標往畫面拖就能拉出參考線（Ctrl+R 關掉）':'尺標已隱藏（Ctrl+R 打開）');return showR;}
  function toggleGuides(v){showG=v==null?!showG:!!v;apply();if(C&&C.toast)C.toast(showG?'參考線顯示（Ctrl+; 隱藏）':'參考線隱藏（Ctrl+; 顯示）');return showG;}
  function loop(){(window.rabyLoop||requestAnimationFrame)(loop);if(!C)return;const v=C.view(),r=C.stage.getBoundingClientRect(),f=off();
    if(!!v.rot!==rot0){rot0=!!v.rot;apply();}const s=JSON.stringify([v.rot||0,C.unit?C.unit():1,v.zoom,v.panX,v.panY,r.width,r.height,f.x,f.y,showR,showG,gl(),drag&&[drag.o,drag.p,drag.out]]);if(s===sig)return;sig=s;draw(r);}
  function niceStep(z){const want=80/z;for(const s of[.05,.1,.2,.5,1,2,5,10,20,25,50,100,200,250,500,1000,2000,2500,5000,10000,20000])if(s>=want)return s;return 50000;}
  function draw(r){const dpr=devicePixelRatio||1,W=Math.round(r.width),H=Math.round(r.height);
    /* v626：沒有參考線就整層收起來；以前縮放、移動的每一格都重開一張跟畫面一樣大的空白畫布 */
    const need=showG&&(gl().length||drag);ov.style.display=need?'':'none';
    if(need){const pw=Math.round(W*dpr),ph=Math.round(H*dpr);if(ov.width!==pw||ov.height!==ph){ov.width=pw;ov.height=ph;ov.style.width=W+'px';ov.style.height=H+'px';}
      const g=ov.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);g.lineWidth=1;const V=C.view(),fo=off(),E=V.rot?W+H:0;if(V.rot){const a=C.coordEl().getBoundingClientRect(),x=fo.x+a.width/2,y=fo.y+a.height/2;g.translate(x,y);g.rotate(V.rot);g.translate(-x,-y);}const list=gl().map(q=>({...q,moving:drag&&drag.g===q}));if(drag&&drag.isNew&&!drag.out)list.push({o:drag.o,p:drag.p,moving:true});
      for(const q of list){if(drag&&drag.g===q&&drag.out)continue;const p=drag&&drag.g===q?drag.p:q.p,s=Math.round(toScr(q.o,p))+.5;g.strokeStyle=q.moving?'#ff4dd2':'#29d3ff';g.beginPath();if(q.o==='h'){g.moveTo(-E,s);g.lineTo(W+E,s);}else{g.moveTo(s,-E);g.lineTo(s,H+E);}g.stroke();}}
    if(!showR||C.view().rot)return;const v=C.view(),f=off(),U=C.unit?C.unit():1,st=niceStep(v.zoom*U)*U;/* U＝一個單位（公釐…）是幾個畫布像素 */
    for(const [cv,o] of[[top,'v'],[left,'h']]){const L=o==='v'?W:H;cv.width=(o==='v'?W:RW)*dpr;cv.height=(o==='v'?RW:H)*dpr;cv.style.width=(o==='v'?W:RW)+'px';cv.style.height=(o==='v'?RW:H)+'px';
      const c=cv.getContext('2d');c.scale(dpr,dpr);c.fillStyle='#1d1e23';c.fillRect(0,0,o==='v'?W:RW,o==='v'?RW:H);c.strokeStyle='#5b5d68';c.fillStyle='#9a9ca6';c.font='9px system-ui,sans-serif';c.lineWidth=1;
      const o0=o==='v'?f.x+v.panX:f.y+v.panY,a=Math.floor((-o0)/v.zoom/st)*st,b=(L-o0)/v.zoom;c.beginPath();
      for(let p=a;p<=b+st;p+=st/10){const s=Math.round(o0+p*v.zoom)+.5,maj=Math.abs(p/st-Math.round(p/st))<1e-6,mid=!maj&&Math.abs(p/(st/2)-Math.round(p/(st/2)))<1e-6,len=maj?RW:mid?7:4;
        if(o==='v'){c.moveTo(s,RW);c.lineTo(s,RW-len);}else{c.moveTo(RW,s);c.lineTo(RW-len,s);}
        if(maj){const t=String(Math.round(p/U*100)/100);if(o==='v')c.fillText(t,s+2,9);else{c.save();c.translate(9,s+2);c.rotate(-Math.PI/2);c.textAlign='right';c.fillText(t,0,0);c.restore();}}}
      c.stroke();c.strokeStyle='#3a3b44';c.beginPath();if(o==='v'){c.moveTo(0,RW-.5);c.lineTo(W,RW-.5);}else{c.moveTo(RW-.5,0);c.lineTo(RW-.5,H);}c.stroke();
      if(drag){const s=toScr(drag.o,drag.p);if((drag.o==='v')===(o==='v')){c.strokeStyle='#ff4dd2';c.beginPath();if(o==='v'){c.moveTo(s,0);c.lineTo(s,RW);}else{c.moveTo(0,s);c.lineTo(RW,s);}c.stroke();}}}}
  const raw=e=>{const p=window.psRot?psRot.raw(e):{x:e.clientX,y:e.clientY};return{clientX:p.x,clientY:p.y};};
  function onRuler(e){if(!showR||C.view().rot)return false;const r=C.stage.getBoundingClientRect();return e.clientY-r.top<RW||e.clientX-r.left<RW;}
  function outside(e){e=raw(e);const r=C.stage.getBoundingClientRect();return onRuler(e)||e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom;}
  function startNew(e,o){if(e.button)return;e.preventDefault();e.stopPropagation();showG=true;drag={o,isNew:true,p:toDocP(o,e.clientX,e.clientY),out:true};}
  function near(e){if(!showG)return null;let best=null,bd=5;for(const q of gl()){const s=toScr(q.o,q.p),r=C.stage.getBoundingClientRect(),d=Math.abs(q.o==='h'?e.clientY-r.top-s:e.clientX-r.left-s);if(d<bd){bd=d;best=q;}}return best;}
  function grab(e){if(e.button||drag||!C.canGrab()||onRuler(e))return;const q=near(e);if(!q)return;e.preventDefault();e.stopPropagation();drag={o:q.o,g:q,p:q.p,out:false};}
  function hover(e){if(drag||e.buttons)return;const q=C.canGrab()&&!onRuler(e)?near(e):null;C.stage.classList.toggle('gh-h',!!q&&q.o==='h');C.stage.classList.toggle('gh-v',!!q&&q.o==='v');}
  function move(e){if(!drag)return;let p=toDocP(drag.o,e.clientX,e.clientY);if(e.shiftKey){const U=C.unit?C.unit():1,st=niceStep(C.view().zoom*U)*U/10;p=Math.round(p/st)*st;}else p=Math.round(p*10)/10;drag.p=p;drag.out=outside(e);}
  function up(e){if(!drag)return;const d=drag;drag=null;sig='';const L=gl();
    if(d.isNew){if(!d.out)C.set([...L,{o:d.o,p:d.p}],'新增參考線');return;}
    if(d.out){C.set(L.filter(q=>q!==d.g),'刪除參考線');return;}
    if(d.p!==d.g.p)C.set(L.map(q=>q===d.g?{o:q.o,p:d.p}:q),'移動參考線');}
  /* 給工具做「靠齊參考線」用 */
  function snapLines(){if(!showG)return{xs:[],ys:[]};const g=gl();return{xs:g.filter(q=>q.o==='v').map(q=>q.p),ys:g.filter(q=>q.o==='h').map(q=>q.p)};}
  window.rabyRulers={attach,toggleRulers,toggleGuides,snapLines,get shown(){return showR;},get guidesShown(){return showG;}};
})();
