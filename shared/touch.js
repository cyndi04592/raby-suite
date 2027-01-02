/* RiDEA 芮點：iPad、觸控螢幕的手勢（nav.js 自動載入）
   - 兩指捏合＝縮放、兩指拖＝移動畫面（PS、AI、LR、PDF 編輯畫面；做法是送出跟觸控板一樣的滾輪事件，所以每個工具原本的縮放、捲動照用）
   - 兩指點一下＝復原、三指點一下＝重做（跟繪圖 App 的習慣一樣）
   - 長按＝右鍵選單
   - 畫的時候第二根手指（手掌）不會變成另一筆
   做法：觸控的第一根手指先等 70 毫秒，這段時間有第二根手指＝手勢（不會畫到東西），沒有才把按下送給工具。
   滑鼠、觸控筆（Apple Pencil）不經過這裡，照原本馬上畫。 */
(function(){
  const TOOL=window.RABY_OFF?'pdf':(location.pathname.split('/').pop()||'').replace(/\.html$/,'');
  const ALL={ps:[{sel:'#view',k:.0015,turn:true}],ai:[{sel:'#svg',k:.0015}],lr:[{sel:'#stage',k:.002}],pdf:[{sel:'#edScroll',step:1.1,scroll:true}],
    pr:[{sel:'#cv',none:true},{sel:'#tlScroll',none:true,keepScroll:true}],ae:[{sel:'#cv',none:true}]};
  const AREAS=ALL[TOOL]||[];
  const WAIT=70,STILL=110,LONG=550,MOVE=9;   /* 手指沒動就多等一下：兩根手指常常差 0.1 秒才碰到螢幕 */
  const st=document.createElement('style');st.textContent='#view,#svg,#cv,#edPage,.clip,.fdh,.vkDot,.mkm,#cropOv,#mkOv,#hlOv,#ruler,#grBar,#geBox canvas,.tlGrip,.rRuler,:is(.cvEd,.lvEd,.gmEd,.hsEd) canvas{touch-action:none}'
    /* 剪輯時間軸：沒選到的片段，手指滑過去是捲動；點一下選起來，再拖才是移動（不會滑一滑就把片段拖走） */
    +(TOOL==='pr'?'@media (pointer:coarse){.clip:not(.on):not(.multi),.clip:not(.on) *{touch-action:pan-x pan-y}}':'')
    +(TOOL==='ae'?'#tracks :is(.bar,.hl,.hr,.rul){touch-action:pan-y}':'');document.head.append(st);
  let lazy=null,pend=null,owner=null,gest=null,block=new Set(),longT=0,tapInfo=null;
  const areaOf=t=>{for(const a of AREAS){const el=t&&t.closest&&t.closest(a.sel);if(el)return{a,el};}return null;};
  const clone=(e,type)=>new PointerEvent(type||e.type,{bubbles:true,cancelable:true,composed:true,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary,clientX:e.clientX,clientY:e.clientY,screenX:e.screenX,screenY:e.screenY,button:e.button,buttons:e.buttons,pressure:e.pressure||.5,width:e.width,height:e.height,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey,altKey:e.altKey||alt,metaKey:e.metaKey});
  let alt=false;/* 手機的「設來源」：下一次點當成按住 Alt */
  /* 向量：控制點很小，手指按在旁邊一點也算按到（東西越小範圍越小，才拖得動它） */
  const snap=(t,e)=>{if(TOOL!=='ai'||!t.closest||t.closest('[data-h],[data-hn],[data-mn]'))return t;const H=[...document.querySelectorAll('#svg [data-h]')].map(h=>{const r=h.getBoundingClientRect();return{h,x:r.left+r.width/2,y:r.top+r.height/2};});if(!H.length)return t;const xs=H.map(q=>q.x),ys=H.filter(q=>!/rot/.test(q.h.dataset.h)).map(q=>q.y),m=Math.min(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)),inn=e.clientX>Math.min(...xs)&&e.clientX<Math.max(...xs)&&e.clientY>Math.min(...ys)&&e.clientY<Math.max(...ys),R=inn?Math.max(9,Math.min(24,m/4)):24;let b=null,bd=R;for(const q of H){const d=Math.hypot(q.x-e.clientX,q.y-e.clientY);if(d<bd){bd=d;b=q.h;}}return b||t;};
  const pass=new WeakSet();
  const fire=(el,ev)=>{pass.add(ev);if(ev.type==='pointerdown')el=snap(el,ev);el.dispatchEvent(ev);};
  const key=(k,shift)=>{const ev=new KeyboardEvent('keydown',{key:k,code:'Key'+k.toUpperCase(),ctrlKey:true,metaKey:false,shiftKey:!!shift,bubbles:true,cancelable:true});(document.activeElement||document.body).dispatchEvent(ev);};
  /* 修圖的畫面可以轉角度：手勢一律用手指真正的位置算 */
  const rw=e=>window.psRot?psRot.raw(e):{x:e.clientX,y:e.clientY},ang=pts=>{const v=[...pts.values()];return v.length===2?Math.atan2(v[1].y-v[0].y,v[1].x-v[0].x):null;};
  function startGesture(ar,pts){gest={an:ang(pts),tw:0,ar,pts,c0:center(pts),d0:dist(pts),last:{c:center(pts),d:dist(pts)},t0:performance.now(),moved:0,n:pts.size};clearTimeout(longT);}
  const center=pts=>{let x=0,y=0;for(const p of pts.values()){x+=p.x;y+=p.y;}return{x:x/pts.size,y:y/pts.size};};
  const dist=pts=>{const v=[...pts.values()];return v.length<2?1:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y)||1;};
  function gestureMove(){const g=gest,{a,el}=g.ar,c=center(g.pts),d=dist(g.pts);if(a.none){g.last={c,d};return;}
    const z=g.pts.size>=2?d/g.last.d:1,dx=c.x-g.last.c.x,dy=c.y-g.last.c.y;g.moved+=Math.abs(dx)+Math.abs(dy)+Math.abs(d-g.last.d);g.last={c,d};
    if(a.scroll){el.scrollLeft-=dx;el.scrollTop-=dy;}
    else if(dx||dy)fire(el,new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:c.x,clientY:c.y,deltaX:-dx,deltaY:-dy,deltaMode:0}));
    if(Math.abs(z-1)>.002){if(a.step){g.acc=(g.acc||0)+Math.log(z);const s=Math.log(a.step);while(Math.abs(g.acc)>=s){const up=g.acc>0;g.acc+=up?-s:s;fire(el,new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:c.x,clientY:c.y,deltaY:up?-100:100,ctrlKey:true}));}}
      else fire(el,new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:c.x,clientY:c.y,deltaY:-Math.log(z)/a.k,deltaMode:0,ctrlKey:true}));}
    /* 兩指轉動＝轉畫面：先轉超過 12 度才算（只想縮放時不會歪掉） */
    if(a.turn&&window.psRot&&psRot.set){const n=ang(g.pts);if(n!=null&&g.an!=null){let q=n-g.an;q=Math.atan2(Math.sin(q),Math.cos(q));g.tw+=q;if(g.turn)psRot.set(psRot.a+q,c.x,c.y);else if(Math.abs(g.tw)>.21)g.turn=true;}g.an=n;}}
  function endGesture(){const g=gest;gest=null;if(g.turn)psRot.settle(g.last.c);const dt=performance.now()-g.t0;if(dt<300&&g.moved<14){if(g.n>=3)key('z',true);else if(g.n===2)key('z');}}
  const offAlt=()=>{if(alt){alt=false;dispatchEvent(new Event('rabyalt'));}};
  window.addEventListener('pointerdown',e=>{if(!pass.has(e))window.rabyTch=e.pointerType==='touch';},true);
  window.addEventListener('pointerdown',e=>{if(pass.has(e)||e.pointerType!=='touch')return;
    /* 第一根手指＝前面的都放開了（拖的東西重畫時，放開的事件會收不到，不清掉就會整片點不動） */
    if(e.isPrimary){if(pend)clearTimeout(pend.t);clearTimeout(longT);pend=owner=gest=lazy=tapInfo=null;block.clear();}
    if(block.has(e.pointerId)){e.stopImmediatePropagation();return;}
    if(gest){if(gest.ar){gest.pts.set(e.pointerId,rw(e));gest.an=null;gest.n=Math.max(gest.n,gest.pts.size);gest.last={c:center(gest.pts),d:dist(gest.pts)};}e.stopImmediatePropagation();e.preventDefault();return;}
    const ar=areaOf(e.target);if(!ar)return;
    if(owner!=null){/* 已經在畫了：這根手指不要 */block.add(e.pointerId);e.stopImmediatePropagation();e.preventDefault();return;}
    if(pend){/* 70 毫秒內第二根＝手勢 */const pts=new Map([[pend.e.pointerId,rw(pend.e)],[e.pointerId,rw(e)]]);clearTimeout(pend.t);pend=null;startGesture(ar,pts);e.stopImmediatePropagation();e.preventDefault();return;}
    const cl=ar.a.keepScroll&&e.target.closest&&e.target.closest('.clip:not(.on):not(.multi)');
    if(cl){e.stopImmediatePropagation();lazy={id:e.pointerId,e,x:e.clientX,y:e.clientY};return;}
    if(ar.a.keepScroll&&!(e.target.closest&&e.target.closest('.clip,.fdh,.vkDot')))return;   /* 時間軸空白處讓瀏覽器捲動 */
    e.stopImmediatePropagation();e.preventDefault();const tgt=e.target,first=e;
    pend={e:first,x:e.clientX,y:e.clientY,mx:0,t:0};const start=()=>{if(!pend||pend.e!==first)return;if(!pend.ext&&pend.mx<4){pend.ext=true;pend.t=setTimeout(start,STILL);return;}pend=null;owner=first.pointerId;tapInfo={x:first.clientX,y:first.clientY,id:first.pointerId,tgt};
      fire(tgt.isConnected?tgt:document.elementFromPoint(rw(first).x,rw(first).y)||document.body,clone(first,'pointerdown'));
      longT=setTimeout(()=>{if(owner!==first.pointerId||!tapInfo||tapInfo.moved)return;const t=document.elementFromPoint(rw(first).x,rw(first).y)||tgt;
        fire(t,clone({...first,clientX:tapInfo.x,clientY:tapInfo.y,pointerId:first.pointerId,pointerType:'touch',isPrimary:true,button:0,buttons:0},'pointerup'));owner=null;tapInfo=null;
        t.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:rw(first).x,clientY:rw(first).y,button:2}));},LONG);};pend.go=start;pend.t=setTimeout(start,WAIT);},true);
  const onMove=e=>{if(pass.has(e)||e.pointerType!=='touch')return;
    if(lazy&&lazy.id===e.pointerId){e.stopImmediatePropagation();return;}
    if(block.has(e.pointerId)){e.stopImmediatePropagation();return;}
    if(gest&&gest.pts.has(e.pointerId)){gest.pts.set(e.pointerId,rw(e));gestureMove();e.stopImmediatePropagation();e.preventDefault();return;}
    if(pend&&pend.e.pointerId===e.pointerId){e.stopImmediatePropagation();pend.mx=Math.max(pend.mx,Math.hypot(e.clientX-pend.x,e.clientY-pend.y));if(pend.ext&&pend.mx>=4){clearTimeout(pend.t);pend.go();}return;}   /* 還在等：先不動 */
    if(tapInfo&&tapInfo.id===e.pointerId&&Math.hypot(e.clientX-tapInfo.x,e.clientY-tapInfo.y)>MOVE)tapInfo.moved=true;};
  window.addEventListener('pointermove',onMove,true);
  const onUp=e=>{if(pass.has(e)||e.pointerType!=='touch')return;
    if(lazy&&lazy.id===e.pointerId){const z=lazy;lazy=null;e.stopImmediatePropagation();if(e.type==='pointerup'&&Math.hypot(e.clientX-z.x,e.clientY-z.y)<MOVE){fire(z.e.target,clone(z.e,'pointerdown'));fire(z.e.target,clone(e,'pointerup'));}return;}
    if(block.has(e.pointerId)){block.delete(e.pointerId);e.stopImmediatePropagation();return;}
    if(gest&&gest.pts.has(e.pointerId)){gest.pts.delete(e.pointerId);gest.an=null;if(!gest.pts.size)endGesture();else gest.last={c:center(gest.pts),d:dist(gest.pts)};e.stopImmediatePropagation();e.preventDefault();return;}
    if(pend&&pend.e.pointerId===e.pointerId){/* 點一下（還沒送出）：補送按下＋放開 */clearTimeout(pend.t);const f=pend.e,tgt=f.target;pend=null;const el=tgt&&tgt.isConnected?tgt:document.elementFromPoint(rw(f).x,rw(f).y)||document.body;
      fire(el,clone(f,'pointerdown'));fire(el,clone(e,'pointerup'));offAlt();e.stopImmediatePropagation();return;}
    if(owner===e.pointerId){setTimeout(offAlt,0);owner=null;tapInfo=null;clearTimeout(longT);}};
  window.addEventListener('pointerup',onUp,true);window.addEventListener('pointercancel',onUp,true);
  window.rabyTouch={AREAS,get alt(){return alt;},set alt(v){alt=!!v;dispatchEvent(new Event('rabyalt'));},get state(){return{pend:!!pend,owner,gest:!!gest,blocked:block.size};}};
})();
