/* 修圖的選取工具（v577）：window.psPick，ps.js 前面載入，ps.js 建好「快速選取」後呼叫 psPick.init()。
   osel 物件選取（W）：拖一個框就選出框裡的東西，點一下＝選那個位置的東西；算法是 shared/subject.js 的 grab()／auto()，不是 AI 模型。
   wand 魔術棒：點一下選相近顏色（以前這顆是「點一下就擦掉」，跟大家的習慣相反，會不小心把圖挖掉）。
   mager 魔術橡皮擦：原本那個點一下擦掉相近顏色，搬到橡皮擦那一組。
   removeBg(l)：移除背景＝加遮罩，原圖不動；背景是單一顏色就從四邊往內找，不然用 auto()。 */
window.psPick=(function(){
  const SVG={osel:'<path d="M3 6V3h3M9 3h2M14 3h3v3M17 9v2M3 9v2M3 14v3h3M9 17h1"/><circle cx="9" cy="9" r="3"/><path d="M12.5 12.5l5 2-2.2.9-.9 2.2z"/>',
    mager:'<path d="M4 13l6-6 5 5-4.5 4.5H7z"/><path d="M15 2.5v4M13 4.5h4M4 4v2M3 5h2"/>'};
  const mode=e=>e.shiftKey&&e.altKey?'int':e.altKey?'sub':e.shiftKey?'add':S.selMode||'new';
  /* 把新範圍跟原本的選取合起來 */
  function put(cv,m,base,msg){if(!base||m==='new')return setMaskSel(cv,msg);const o=mk(S.doc.w,S.doc.h),c=o.getContext('2d');c.drawImage(base,0,0);c.globalCompositeOperation=m==='sub'?'destination-out':m==='int'?'destination-in':'source-over';c.drawImage(cv,0,0);return setMaskSel(o,m==='sub'?'已減掉':m==='int'?'只留重疊的地方':'已加選');}
  const full=()=>{const f=mk(S.doc.w,S.doc.h);renderDoc(f,1);return f;};
  const TIP='按住 Shift 再框＝加選、Alt＝減掉';
  function box(r,m){const W=S.doc.w,H=S.doc.h,x0=Math.max(0,Math.min(r.x,r.x+r.w)),y0=Math.max(0,Math.min(r.y,r.y+r.h)),x1=Math.min(W,Math.max(r.x,r.x+r.w)),y1=Math.min(H,Math.max(r.y,r.y+r.h));if(!(x1-x0>=8&&y1-y0>=8))throw new Error('框太小了，框大一點');
    const base=S.selA&&m&&m!=='new'?selToCv():null;const b={x:x0,y:y0,w:x1-x0,h:y1-y0};let fg=null;
    /* 框到原本選取的邊：加選＝照「已選的長怎樣」把框裡漏掉的補進來；減掉＝照「沒選的長怎樣」把框裡多的拿掉 */
    if(base&&(m==='add'||m==='sub')){let q=base;if(m==='sub'){q=mk(S.doc.w,S.doc.h);const c=q.getContext('2d');c.fillRect(0,0,q.width,q.height);c.globalCompositeOperation='destination-out';c.drawImage(base,0,0);}const t=mk(64,64),c=t.getContext('2d');c.drawImage(q,b.x,b.y,b.w,b.h,0,0,64,64);const d=c.getImageData(0,0,64,64).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>200)n++;if(n>120&&n<4000)fg=q;}
    return put(rabySubject.grab(full(),b,{fg}).cv,m,base,'已選出框裡的東西。'+TIP);}
  function at(p,m){if(p.x<0||p.y<0||p.x>=S.doc.w||p.y>=S.doc.h)throw new Error('請點在畫布範圍內');const base=S.selA&&m&&m!=='new'?selToCv():null;return put(rabySubject.auto(full(),{pt:p}).cv,m,base,'已選出這裡的東西。不準的話改用拖框，會準很多。'+TIP);}
  function flatBg(b){const k=Math.min(1,400/Math.max(b.width,b.height)),w=Math.max(4,Math.round(b.width*k)),h=Math.max(4,Math.round(b.height*k)),c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(b,0,0,w,h);const d=x.getImageData(0,0,w,h).data,B=[];let tr=0;for(let i=3;i<d.length;i+=4)if(d[i]<20)tr++;
    for(let i=0;i<w;i++)for(let j=0;j<h;j++)if(i<2||j<2||i>=w-2||j>=h-2)B.push((j*w+i)*4);const med=q=>B.map(i=>d[i+q]).sort((a,b)=>a-b)[B.length>>1],M=[med(0),med(1),med(2)];let n=0;for(const i of B)if((d[i]-M[0])**2+(d[i+1]-M[1])**2+(d[i+2]-M[2])**2<900)n++;return{flat:n/B.length>.93,clear:tr>w*h*.05};}
  function removeBg(l){if(!l||l.type!=='image')throw new Error('先在圖層面板點一張圖片');if(l.locked)throw new Error('這個圖層鎖住了');const b=l.bmp,w=b.width,h=b.height,f=flatBg(b);let m,how;
    if(f.clear)throw new Error('這張的背景已經是透明的');
    if(f.flat){const t={bmp:b},s=[];for(let i=0;i<=8;i++){const u=(w-1)*i/8,v=(h-1)*i/8;s.push({x:u,y:0},{x:u,y:h-1},{x:0,y:v},{x:w-1,y:v});}if(!floodErase(t,s,S.tol,true))throw new Error('找不到可以去掉的背景');m=mk(w,h);m.getContext('2d').drawImage(t.bmp,0,0);try{rabySubject.refine(b,m,1);}catch(e){}how='flat';}
    else{const r=rabySubject.auto(b);m=r.cv;how='subject';}
    /* 邊緣往裡收半個像素左右，免得換背景後看到一圈原本的背景色 */
    {const c=m.getContext('2d'),d=c.getImageData(0,0,w,h),q=d.data;for(let i=3;i<q.length;i+=4)if(q[i]&&q[i]<255){const v=(q[i]-90)*1.55;q[i]=v<0?0:v>255?255:v;}c.putImageData(d,0,0);}
    if(l.mask){const c=m.getContext('2d');c.globalCompositeOperation='destination-in';c.drawImage(l.mask,0,0,w,h);}
    l.mask=m;return how;}
  function removeUI(l){toast('正在找主角…');setTimeout(()=>{try{const how=removeBg(l);S._lbl='移除背景';commit();buildProps();toast(how==='flat'?'背景去掉了，原圖還在（圖層旁邊多一個遮罩）':'背景去掉了，原圖還在。不準就復原，用「物件選取」（W）框住主角再加遮罩');}catch(e){toast(e.message);}},40);}
  function add(id,label,title,tip,key,after){const tb=$('#tools');TOOLS.push([id,'',title]);ICON[id]=SVG[id];LABEL[id]=label;if(typeof HINTS!=='undefined')HINTS[id]=tip;if(!tb)return;
    const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+SVG[id]+'</svg><span>'+label+'</span>';b.dataset.t=id;b.title=title+'：'+tip;b.setAttribute('aria-label',title);if(key)b.append(el('i','kb',key));b.onclick=()=>{setTool(id);toast(tip);};const a=tb.querySelector('button[data-t="'+after+'"]');a?a.after(b):tb.append(b);}
  function init(){
    add('osel','物件選取','物件選取 (W)','拖一個框圍住要選的東西，會自動貼著它的邊選起來；點一下＝選那裡的東西；Shift 加選、Alt 減掉','W','lasso');
    add('mager','魔術橡皮擦','魔術橡皮擦','點一下，把相連的相近顏色擦成透明','','eraser');
    LABEL.wand='魔術棒';const wb=$('#tools button[data-t="wand"]');if(wb){wb.title='魔術棒 (Shift+W)：點一下，選取相近的顏色；Shift 加選、Alt 減掉；上方可以調容差';wb.setAttribute('aria-label','魔術棒 (Shift+W)');const s=wb.querySelector('span');if(s)s.textContent='魔術棒';}
    const CYC=['osel','qsel','wand'];
    addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))&&t.type!=='range'&&t.type!=='checkbox')return;if(e.ctrlKey||e.metaKey||e.altKey||e.key.toLowerCase()!=='w'||document.querySelector('dialog[open]')||(S.liq))return;
      e.preventDefault();e.stopImmediatePropagation();const i=CYC.indexOf(S.tool),to=e.shiftKey?CYC[(i+1)%3]:i<0?(S._wTool||'osel'):S.tool;setTool(to);const b=$('#tools button[data-t="'+to+'"]');if(b)toast(b.title);},true);
    let st=null,bx=null;const hide=()=>{if(bx)bx.style.display='none';};
    view.addEventListener('pointerdown',e=>{const t=S.tool;if((t!=='osel'&&t!=='wand'&&t!=='mager')||e.button||spaceDown||S.pickSel)return;if(e.isPrimary===false)return;const p=toDoc(e);
      if(t==='mager')return;e.preventDefault();e.stopImmediatePropagation();
      if(t==='wand'){const m=mode(e);try{if(m==='int'&&S.selA){const base=selToCv();if(selByColor(p.x,p.y,{contiguous:S.cont}))put(selToCv(),'int',base);}else selByColor(p.x,p.y,{contiguous:S.cont,mode:m});}catch(er){toast(er.message);}return;}
      st={p,c:[e.clientX,e.clientY],id:e.pointerId};try{view.setPointerCapture(e.pointerId);}catch(er){}},true);
    view.addEventListener('pointermove',e=>{if(!st||e.pointerId!==st.id)return;e.stopImmediatePropagation();const r=view.getBoundingClientRect(),x0=Math.min(st.c[0],e.clientX)-r.left,y0=Math.min(st.c[1],e.clientY)-r.top,w=Math.abs(e.clientX-st.c[0]),h=Math.abs(e.clientY-st.c[1]);if(!st.on&&w<4&&h<4)return;st.on=true;
      if(!bx){bx=el('div');bx.id='oselBox';bx.style.cssText='position:fixed;pointer-events:none;z-index:20;border:1px dashed #fff;outline:1px dashed #000;outline-offset:-2px;background:#ffffff12;box-sizing:border-box';document.body.append(bx);}
      bx.style.cssText+=`;display:block;left:${x0+r.left}px;top:${y0+r.top}px;width:${w}px;height:${h}px`;},true);
    const up=(e,cancel)=>{if(!st||e.pointerId!==st.id)return;e.stopImmediatePropagation();const s=st;st=null;if(cancel){hide();return;}const p=toDoc(e),m=mode(e);view.style.cursor='progress';toast('正在找…');
      setTimeout(()=>{try{s.on?box({x:s.p.x,y:s.p.y,w:p.x-s.p.x,h:p.y-s.p.y},m):at(p,m);}catch(er){toast(er.message);}hide();view.style.cursor='crosshair';},30);};
    view.addEventListener('pointerup',e=>up(e),true);view.addEventListener('pointercancel',e=>up(e,true),true);
    addEventListener('keydown',e=>{if(e.key==='Escape'&&st){st=null;hide();e.stopImmediatePropagation();}},true);
    const _s=setTool;setTool=function(t){if(CYC.includes(t))S._wTool=t;return _s.apply(this,arguments);};
    reg('select.click','選取點到的那個東西','x, y（畫布像素）, mode（new／add／sub／int）',a=>at({x:+a.x,y:+a.y},a.mode||'new'));
  }
  return{init,box,at,removeBg,removeUI};
})();
