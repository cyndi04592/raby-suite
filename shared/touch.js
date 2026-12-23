/* RiDEA 芮點：iPad、觸控螢幕的手勢（nav.js 自動載入）
   - 兩指捏合＝縮放、兩指拖＝移動畫面（PS、AI、LR、PDF 編輯畫面；做法是送出跟觸控板一樣的滾輪事件，所以每個工具原本的縮放、捲動照用）
   - 兩指點一下＝復原、三指點一下＝重做（跟繪圖 App 的習慣一樣）
   - 長按＝右鍵選單
   - 畫的時候第二根手指（手掌）不會變成另一筆
   做法：觸控的第一根手指先等 70 毫秒，這段時間有第二根手指＝手勢（不會畫到東西），沒有才把按下送給工具。
   滑鼠、觸控筆（Apple Pencil）不經過這裡，照原本馬上畫。 */
(function(){
  const TOOL=(location.pathname.split('/').pop()||'').replace(/\.html$/,'');
  const ALL={ps:[{sel:'#view',k:.0015}],ai:[{sel:'#svg',k:.0015}],lr:[{sel:'#stage',k:.002}],pdf:[{sel:'#edScroll',step:1.1,scroll:true}],
    pr:[{sel:'#cv',none:true},{sel:'#tlScroll',none:true,keepScroll:true}],ae:[{sel:'#cv',none:true}]};
  const AREAS=ALL[TOOL]||[];
  const WAIT=70,LONG=550,MOVE=9;
  const st=document.createElement('style');st.textContent='#view,#svg,#cv,#edPage,.clip,.fdh,.vkDot,.mkm,#cropOv,#mkOv{touch-action:none}';document.head.append(st);
  let pend=null,owner=null,gest=null,block=new Set(),longT=0,tapInfo=null;
  const areaOf=t=>{for(const a of AREAS){const el=t&&t.closest&&t.closest(a.sel);if(el)return{a,el};}return null;};
  const clone=(e,type)=>new PointerEvent(type||e.type,{bubbles:true,cancelable:true,composed:true,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary,clientX:e.clientX,clientY:e.clientY,screenX:e.screenX,screenY:e.screenY,button:e.button,buttons:e.buttons,pressure:e.pressure||.5,width:e.width,height:e.height,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey,altKey:e.altKey,metaKey:e.metaKey});
  const pass=new WeakSet();
  const fire=(el,ev)=>{pass.add(ev);el.dispatchEvent(ev);};
  const key=(k,shift)=>{const ev=new KeyboardEvent('keydown',{key:k,code:'Key'+k.toUpperCase(),ctrlKey:true,metaKey:false,shiftKey:!!shift,bubbles:true,cancelable:true});(document.activeElement||document.body).dispatchEvent(ev);};
  function startGesture(ar,pts){gest={ar,pts,c0:center(pts),d0:dist(pts),last:{c:center(pts),d:dist(pts)},t0:performance.now(),moved:0,n:pts.size};clearTimeout(longT);}
  const center=pts=>{let x=0,y=0;for(const p of pts.values()){x+=p.x;y+=p.y;}return{x:x/pts.size,y:y/pts.size};};
  const dist=pts=>{const v=[...pts.values()];return v.length<2?1:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y)||1;};
  function gestureMove(){const g=gest,{a,el}=g.ar,c=center(g.pts),d=dist(g.pts);if(a.none){g.last={c,d};return;}
    const z=g.pts.size>=2?d/g.last.d:1,dx=c.x-g.last.c.x,dy=c.y-g.last.c.y;g.moved+=Math.abs(dx)+Math.abs(dy)+Math.abs(d-g.last.d);g.last={c,d};
    if(a.scroll){el.scrollLeft-=dx;el.scrollTop-=dy;}
    else if(dx||dy)fire(el,new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:c.x,clientY:c.y,deltaX:-dx,deltaY:-dy,deltaMode:0}));
    if(Math.abs(z-1)>.002){if(a.step){g.acc=(g.acc||0)+Math.log(z);const s=Math.log(a.step);while(Math.abs(g.acc)>=s){const up=g.acc>0;g.acc+=up?-s:s;fire(el,new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:c.x,clientY:c.y,deltaY:up?-100:100,ctrlKey:true}));}}
      else fire(el,new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:c.x,clientY:c.y,deltaY:-Math.log(z)/a.k,deltaMode:0,ctrlKey:true}));}}
  function endGesture(){const g=gest;gest=null;const dt=performance.now()-g.t0;if(dt<300&&g.moved<14){if(g.n>=3)key('z',true);else if(g.n===2)key('z');}}
  window.addEventListener('pointerdown',e=>{if(pass.has(e)||e.pointerType!=='touch')return;
    if(block.has(e.pointerId)){e.stopImmediatePropagation();return;}
    if(gest){if(gest.ar){gest.pts.set(e.pointerId,{x:e.clientX,y:e.clientY});gest.n=Math.max(gest.n,gest.pts.size);gest.last={c:center(gest.pts),d:dist(gest.pts)};}e.stopImmediatePropagation();e.preventDefault();return;}
    const ar=areaOf(e.target);if(!ar)return;
    if(owner!=null){/* 已經在畫了：這根手指不要 */block.add(e.pointerId);e.stopImmediatePropagation();e.preventDefault();return;}
    if(pend){/* 70 毫秒內第二根＝手勢 */const pts=new Map([[pend.e.pointerId,{x:pend.x,y:pend.y}],[e.pointerId,{x:e.clientX,y:e.clientY}]]);clearTimeout(pend.t);pend=null;startGesture(ar,pts);e.stopImmediatePropagation();e.preventDefault();return;}
    if(ar.a.keepScroll&&!(e.target.closest&&e.target.closest('.clip,.fdh,.vkDot')))return;   /* 時間軸空白處讓瀏覽器捲動 */
    e.stopImmediatePropagation();e.preventDefault();const tgt=e.target,first=e;
    pend={e:first,x:e.clientX,y:e.clientY,t:setTimeout(()=>{if(!pend)return;pend=null;owner=first.pointerId;tapInfo={x:first.clientX,y:first.clientY,id:first.pointerId,tgt};
      fire(tgt.isConnected?tgt:document.elementFromPoint(first.clientX,first.clientY)||document.body,clone(first,'pointerdown'));
      longT=setTimeout(()=>{if(owner!==first.pointerId||!tapInfo||tapInfo.moved)return;const t=document.elementFromPoint(tapInfo.x,tapInfo.y)||tgt;
        fire(t,clone({...first,clientX:tapInfo.x,clientY:tapInfo.y,pointerId:first.pointerId,pointerType:'touch',isPrimary:true,button:0,buttons:0},'pointerup'));owner=null;tapInfo=null;
        t.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:first.clientX,clientY:first.clientY,button:2}));},LONG);},WAIT)};},true);
  const onMove=e=>{if(pass.has(e)||e.pointerType!=='touch')return;
    if(block.has(e.pointerId)){e.stopImmediatePropagation();return;}
    if(gest&&gest.pts.has(e.pointerId)){gest.pts.set(e.pointerId,{x:e.clientX,y:e.clientY});gestureMove();e.stopImmediatePropagation();e.preventDefault();return;}
    if(pend&&pend.e.pointerId===e.pointerId){e.stopImmediatePropagation();return;}   /* 還在等：先不動 */
    if(tapInfo&&tapInfo.id===e.pointerId&&Math.hypot(e.clientX-tapInfo.x,e.clientY-tapInfo.y)>MOVE)tapInfo.moved=true;};
  window.addEventListener('pointermove',onMove,true);
  const onUp=e=>{if(pass.has(e)||e.pointerType!=='touch')return;
    if(block.has(e.pointerId)){block.delete(e.pointerId);e.stopImmediatePropagation();return;}
    if(gest&&gest.pts.has(e.pointerId)){gest.pts.delete(e.pointerId);if(!gest.pts.size)endGesture();else gest.last={c:center(gest.pts),d:dist(gest.pts)};e.stopImmediatePropagation();e.preventDefault();return;}
    if(pend&&pend.e.pointerId===e.pointerId){/* 點一下（還沒送出）：補送按下＋放開 */clearTimeout(pend.t);const f=pend.e,tgt=f.target;pend=null;const el=tgt&&tgt.isConnected?tgt:document.elementFromPoint(f.clientX,f.clientY)||document.body;
      fire(el,clone(f,'pointerdown'));fire(el,clone(e,'pointerup'));e.stopImmediatePropagation();return;}
    if(owner===e.pointerId){owner=null;tapInfo=null;clearTimeout(longT);}};
  window.addEventListener('pointerup',onUp,true);window.addEventListener('pointercancel',onUp,true);
  window.rabyTouch={AREAS,get state(){return{pend:!!pend,owner,gest:!!gest,blocked:block.size};}};
})();
