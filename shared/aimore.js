'use strict';
/* v614 向量工具：曲線工具、內陰影／內光暈／羽化／顆粒、點陣化（window.aiMore，ai.html 載入）。
   曲線工具（S.tool==='curv'，Shift+`）：使用者只管點在哪裡，把手自己算。
     - 每個平滑點的方向＝通過「前一點、這一點、後一點」那個圓的切線；把手長度照圓弧公式，所以圓周上點四下就是一個圓。
     - 尖角點（t:'c'）和線的兩端：另一頭是平滑點就把那邊的方向鏡射過來（剛好是一段圓弧），兩頭都是尖角就是直線。
     - 只重算動到的那一點和左右鄰居，別的地方原本的曲線不變。
   效果的濾鏡在 ai.js 的 fxInner()；這裡只有介面和指令。
   點陣化：選到的東西（含遮色片、效果）畫成一張透明底 PNG 放回原位，原本的物件拿掉（可以復原）。 */
window.aiMore=(function(){
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
  const hyp=Math.hypot;

  /* ---------- 曲線：算把手 ---------- */
  function tangent(p,m,n){const ax=m.x-p.x,ay=m.y-p.y,bx=n.x-m.x,by=n.y-m.y,a=hyp(ax,ay),b=hyp(bx,by);if(a<1e-6||b<1e-6)return a<1e-6?(b<1e-6?null:[bx/b,by/b]):[ax/a,ay/a];
    let x=ax/a*b+bx/b*a,y=ay/a*b+by/b*a,l=hyp(x,y);if(l<1e-6*(a+b)){x=-ay;y=ax;l=a;}return[x/l,y/l];}
  /* 從 a 走到 b、起點方向 t：圓弧的把手長度 */
  function reach(a,b,t){const x=b.x-a.x,y=b.y-a.y,L=hyp(x,y);if(L<1e-6)return 0;const c=(x*t[0]+y*t[1])/L;return L/(3*Math.max(.5,(1+c)/2));}
  function mirror(t,a,b){const x=b.x-a.x,y=b.y-a.y,L=hyp(x,y)||1,u=x/L,v=y/L,d=t[0]*u+t[1]*v;return[2*d*u-t[0],2*d*v-t[1]];}
  function fitAt(s,which){const N=s.nodes,n=N.length,at=i=>s.closed?N[(i+n)%n]:N[i],round=i=>{const q=at(i);return q&&q.t!=='c'&&at(i-1)&&at(i+1)&&n>2;},dir=i=>tangent(at(i-1),at(i),at(i+1));
    const idx=new Set();for(const i of which)for(const j of[i-1,i,i+1]){const k=s.closed?(j+n)%n:j;if(k>=0&&k<n)idx.add(k);}
    /* 隔一格的端點、尖角也跟著鄰居的方向走 */for(const i of which)for(const j of[i-2,i+2]){const k=s.closed?(j+n)%n:j;if(k>=0&&k<n&&!round(k))idx.add(k);}
    for(const i of idx){const q=N[i];if(round(i)){const t=dir(i);if(!t){q.ix=q.ox=q.x;q.iy=q.oy=q.y;continue;}const a=reach(at(i-1),q,mirror(t,at(i-1),q)),b=reach(q,at(i+1),t);q.ix=q.x-t[0]*a;q.iy=q.y-t[1]*a;q.ox=q.x+t[0]*b;q.oy=q.y+t[1]*b;}
      else{q.ix=q.ox=q.x;q.iy=q.oy=q.y;if(n<3)continue;
        if(at(i-1)&&round(i-1)){const p=at(i-1),t=mirror(dir(i-1),p,q),r=reach(p,q,dir(i-1));q.ix=q.x-t[0]*r;q.iy=q.y-t[1]*r;}
        if(at(i+1)&&round(i+1)){const p=at(i+1),t=mirror(dir(i+1),q,p),r=reach(q,p,t);q.ox=q.x+t[0]*r;q.oy=q.y+t[1]*r;}}}
    return s;}
  const node=(x,y,c)=>{const n=N(x,y);n.t=c?'c':'s';return n;};
  const fitAll=s=>fitAt(s,s.nodes.map((_,i)=>i));

  /* ---------- 曲線工具 ---------- */
  let cur=null,sel=null,D=null,hov=null,down=0;/* cur＝正在畫的路徑 id；sel＝選到的點 [si,ni] */
  const on=()=>S.tool==='curv',curO=()=>{const o=cur&&byId(cur);if(!o)cur=null;return o||null;};
  function target(){const c=curO();if(c)return c;const l=selObjs();return l.length===1&&l[0].type==='path'&&!l[0].rot&&!Lk(l[0])&&!l[0].abr?l[0]:null;}
  function hitNode(o,p){let b=null;const r=8/S.zoom;o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{const d=hyp(n.x-p.x,n.y-p.y);if(d<r&&(!b||d<b.d))b={si,ni,d};}));return b;}
  function finish(quiet){const o=curO();cur=null;sel=null;hov=null;if(o&&o.subs[0].nodes.length<2){S.objs=S.objs.filter(x=>x!==o);S.sel=[];render();buildLayers();}else if(!quiet)render([]);}
  const done=l=>{S._lbl=l;commit();buildProps();};
  const flipSub=s=>{s.nodes.reverse();s.nodes.forEach(q=>{[q.ix,q.ox]=[q.ox,q.ix];[q.iy,q.oy]=[q.oy,q.iy];});};
  function corner(o,si,ni){const s=o.subs[si],n=s.nodes[ni];n.t=n.t==='c'?'s':'c';fitAt(s,[ni]);render();done(n.t==='c'?'曲線：變尖角':'曲線：變平滑');}
  svg.addEventListener('pointerdown',e=>{if(!on()||e.button!==0||spaceDown||e.ctrlKey||e.metaKey)return;e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId);const raw=toDoc(e),p=snapP(raw),o=target(),h=o&&hitNode(o,raw),now=performance.now();
    if(h){const s=o.subs[h.si],n=s.nodes[h.ni],L=s.nodes.length;
      if(e.altKey||now-down<350&&sel&&sel[0]===h.si&&sel[1]===h.ni){down=0;sel=[h.si,h.ni];corner(o,h.si,h.ni);return;}
      down=now;D={o,si:h.si,ni:h.ni,p:raw,src:JSON.stringify(s),off:[n.x-raw.x,n.y-raw.y],close:cur===o.id&&!s.closed&&h.ni===0&&L>2};sel=[h.si,h.ni];hov=null;render([]);return;}
    down=now;
    if(o){const q=nearestOnPath(o,raw);if(q&&q.d<(cur?5:7)/S.zoom){const s=o.subs[q.si],k=q.a+1;s.nodes.splice(k,0,node(raw.x,raw.y));fitAt(s,[k]);sel=[q.si,k];D={o,si:q.si,ni:k,p:raw,src:JSON.stringify(s),off:[0,0],add:'曲線：加一個點'};hov=null;render();return;}}
    if(curO()){const s=o.subs[0],l=s.nodes[s.nodes.length-1],q=e.shiftKey?snap45(l,raw):p;s.nodes.push(node(q.x,q.y));const k=s.nodes.length-1;fitAt(s,[k]);sel=[0,k];D={o,si:0,ni:k,p:raw,src:JSON.stringify(s),off:[0,0],add:k===1?'曲線工具':'曲線：加一個點'};hov=null;render();return;}
    const w=newObj('path',{subs:[{closed:false,nodes:[node(p.x,p.y)]}]});w.fill={...w.fill,t:'none'};if(!w.stroke.on){w.stroke.on=true;if(!(w.stroke.w>0))w.stroke.w=2;}w.name=autoName('曲線');S.objs.push(w);S.sel=[w.id];cur=w.id;sel=[0,0];D={o:w,si:0,ni:0,p:raw,src:JSON.stringify(w.subs[0]),off:[0,0],first:true};render();buildLayers();},true);
  svg.addEventListener('pointermove',e=>{if(!on())return;const raw=toDoc(e);
    if(D){e.stopImmediatePropagation();if(!D.mv&&hyp(raw.x-D.p.x,raw.y-D.p.y)*S.zoom<3)return;D.mv=true;const s=D.o.subs[D.si],n=s.nodes[D.ni],q=snapP({x:raw.x+D.off[0],y:raw.y+D.off[1]});n.x=q.x;n.y=q.y;fitAt(s,[D.ni]);render([D.o]);return;}
    if(e.buttons)return;const o=target();svg.style.cursor=o&&hitNode(o,raw)?'move':'crosshair';if(curO()){const s=o.subs[0],l=s.nodes[s.nodes.length-1];hov=e.shiftKey?snap45(l,raw):snapP(raw);render([]);}},true);
  svg.addEventListener('pointerup',e=>{if(!D)return;e.stopImmediatePropagation();const d=D;D=null;const s=d.o.subs[d.si];
    if(d.add||d.mv&&!d.first){done(d.add||'曲線：移動點');return;}if(d.first)return;
    if(d.close){s.closed=true;fitAll({...s,nodes:s.nodes});cur=null;hov=null;render();done('曲線：圍起來');return;}
    /* 點沒在畫的線的端點：接著畫 */
    if(!cur&&!s.closed&&d.o.subs.length===1&&(d.ni===0||d.ni===s.nodes.length-1)){if(d.ni===0)flipSub(s);cur=d.o.id;sel=[0,s.nodes.length-1];toast('接著畫這條線');render();}},true);
  svg.addEventListener('dblclick',e=>{if(on())e.stopImmediatePropagation();},true);
  function del(){const o=target();if(!o)return false;let[si,ni]=sel||[];if(cur&&(sel==null||!o.subs[si])){si=0;ni=o.subs[0].nodes.length-1;}const s=o.subs[si];if(!s||!s.nodes[ni])return false;
    if(s.nodes.length<=(s.closed?3:2)){if(o.subs.length>1)o.subs.splice(si,1);else{S.objs=S.objs.filter(x=>x!==o);S.sel=[];cur=null;}sel=null;render();done('刪除');return true;}
    s.nodes.splice(ni,1);const k=Math.min(ni,s.nodes.length-1);fitAt(s,[k,Math.max(0,k-1)]);sel=cur?[0,s.nodes.length-1]:null;render();done('曲線：刪掉一個點');return true;}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))||document.querySelector('dialog[open]'))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.code==='Backquote'){e.preventDefault();e.stopImmediatePropagation();setTool('curv');return;}
    if(!on()||e.ctrlKey||e.metaKey)return;
    if((e.key==='Escape'||e.key==='Enter')&&cur){e.preventDefault();e.stopImmediatePropagation();finish();return;}
    if((e.key==='Delete'||e.key==='Backspace')&&sel&&del()){e.preventDefault();e.stopImmediatePropagation();}},true);
  const _st=setTool;setTool=function(t){if(t!=='curv'&&(cur||sel))finish(true);return _st.apply(this,arguments);};
  const _rs=restore;restore=function(){const r=_rs.apply(this,arguments),o=curO();hov=null;D=null;if(!o||o.subs[0].closed)cur=null;sel=cur?[0,o.subs[0].nodes.length-1]:null;if(on())render([]);return r;};
  /* 畫面上的點和「下一段會長怎樣」 */
  const _do=drawOverlay;drawOverlay=function(){_do.apply(this,arguments);if(!on())return;const o=target();if(!o||!V(o))return;overlay.textContent='';const u=1/S.zoom,C='#4da3ff',ln=(d,x)=>overlay.append(sv('path',{d,fill:'none',stroke:C,'stroke-width':1.2*u,'pointer-events':'none',...x}));ln(pathD(o));
    if(curO()&&hov&&!D){const s=o.subs[0],b=s.nodes[0],near=s.nodes.length>2&&hyp(b.x-hov.x,b.y-hov.y)*S.zoom<9,t={closed:near,nodes:s.nodes.map(n=>({...n}))};if(!near)t.nodes.push(node(hov.x,hov.y));near?fitAll(t):fitAt(t,[t.nodes.length-1]);ln(pathD({type:'path',subs:[t]}),{'stroke-dasharray':`${5*u} ${3*u}`,opacity:.85});}
    o.subs.forEach((s,si)=>s.nodes.forEach((n,ni)=>{const k=sel&&sel[0]===si&&sel[1]===ni,a={fill:k?C:'#fff',stroke:C,'stroke-width':1.5*u};overlay.append(n.t==='c'?sv('rect',{x:n.x-4*u,y:n.y-4*u,width:8*u,height:8*u,...a}):sv('circle',{cx:n.x,cy:n.y,r:4.5*u,...a}));}));};
  reg('curve.draw','曲線工具：給幾個點，自動連成順的線','points:[[x,y]…]（第三個值給 true＝尖角）, closed（圍起來）, stroke（顏色）, width, fill（顏色，不給＝沒有）',a=>{const P=(a.points||[]).map(q=>Array.isArray(q)?q:[q.x,q.y,q.corner]);if(P.length<2||P.some(q=>!isFinite(q[0])||!isFinite(q[1])))throw new Error('points 要給 2 個以上的 [x,y]');
    const o=newObj('path',{subs:[fitAll({closed:!!a.closed&&P.length>2,nodes:P.map(q=>node(+q[0],+q[1],q[2]))})]});o.fill=a.fill?{t:'solid',c:hexOk(a.fill,'#000000')}:{...o.fill,t:'none'};o.stroke={...o.stroke,on:true,c:hexOk(a.stroke,o.stroke.c),w:numv(a.width,.1,500,o.stroke.w>0?o.stroke.w:2)};o.name=autoName('曲線');S.objs.push(o);S.sel=[o.id];});
  reg('curve.smooth','把路徑的點重新接順（曲線工具的算法）','object, corners（true＝尖角保留，預設 true）',a=>{const o=cmdObj(a);if(o.type!=='path')throw new Error('要選路徑');o.subs.forEach(s=>{if(a.corners===false)s.nodes.forEach(n=>n.t='s');fitAll(s);});});

  /* ---------- 效果 ---------- */
  const unit=o=>{if(o.type==='text')return Math.max(1,(o.size||20)*.4);const b=aabb([o]);return Math.max(1,Math.min(b.w,b.h));},rnd=v=>v>=10?Math.round(v):Math.round(v*10)/10;
  function init(o,k){const f=o.fx,z=unit(o);if(k==='is'){if(f.isc==null)f.isc='#000000';if(f.isa==null)f.isa=.5;if(f.isb==null)f.isb=rnd(clamp(z*.08,2,60));for(const q of['isx','isy'])if(f[q]==null)f[q]=rnd(clamp(z*.03,1,20));}
    if(k==='ig'){if(f.igc==null)f.igc='#ffffff';if(f.iga==null)f.iga=.8;if(f.igr==null)f.igr=rnd(clamp(z*.12,3,80));}
    if(k==='fe')f.fe=rnd(clamp(z*.12,3,80));if(k==='gn'){f.gn=30;if(f.gns==null)f.gns=rnd(clamp(docPpi()/96,1,6));}}
  function put(o,k,v){o.fx={...(o.fx||{})};if(v){if(k==='is'||k==='ig')o.fx[k]=true;init(o,k);}else if(k==='is'||k==='ig')o.fx[k]=false;else o.fx[k]=0;}
  const NM={is:'內陰影',ig:'內光暈',fe:'羽化邊緣',gn:'顆粒質感'};
  function toggle(k){const l=selObjs().filter(o=>!Lk(o));if(!l.length)throw new Error('先選物件');const v=!l.every(o=>o.fx&&o.fx[k]);l.forEach(o=>put(o,k,v));S._lbl=v?NM[k]:'拿掉'+NM[k];commit();render();buildProps();}
  function fxRows(P,all,o){const later=()=>setTimeout(buildProps),chk=k=>uiCheck(()=>!!(o.fx||{})[k],v=>{all(x=>put(x,k,v));later();},'啟用'),z=unit(o),mx=v=>Math.max(v,Math.ceil(z/2)),rg=(k,d,a,b,s)=>uiRange(()=>{const v=(o.fx||{})[k];return v==null?d:v;},v=>all(x=>x.fx[k]=v),a,b,s),pc=k=>uiRange(()=>Math.round((o.fx[k]==null?.5:o.fx[k])*100),v=>all(x=>x.fx[k]=v/100),0,100,1);
    P.append(uiRow('內陰影',chk('is'),uiColor(()=>o.fx.isc||'#000000',v=>all(x=>x.fx.isc=v))));
    if(o.fx.is){P.append(uiRow('內影模糊',rg('isb',8,0,mx(60),1)));P.append(uiRow('內影位移',uiNum(()=>o.fx.isx||0,v=>all(x=>x.fx.isx=v)),uiNum(()=>o.fx.isy||0,v=>all(x=>x.fx.isy=v))));P.append(uiRow('內影濃度',pc('isa')));}
    P.append(uiRow('內光暈',chk('ig'),uiColor(()=>o.fx.igc||'#ffffff',v=>all(x=>x.fx.igc=v))));
    if(o.fx.ig){P.append(uiRow('內光大小',rg('igr',12,1,mx(80),1)));P.append(uiRow('內光濃度',pc('iga')));}
    P.append(uiRow('羽化',rg('fe',0,0,mx(80),1)));
    P.append(uiRow('顆粒',uiRange(()=>o.fx.gn||0,v=>all(x=>{x.fx.gn=v;if(v&&x.fx.gns==null)init(x,'gn'),x.fx.gn=v;}),0,100,1)));if(o.fx.gn>0)P.append(uiRow('顆粒大小',rg('gns',1,.5,10,.5)));}
  function setFx(o,a){const f=o.fx,op=v=>numv(v,0,100,50)/100;if(a.innerShadow!=null)put(o,'is',!!a.innerShadow);if(a.innerGlow!=null)put(o,'ig',!!a.innerGlow);const g=o.fx;
    if(a.innerShadowColor)g.isc=hexOk(a.innerShadowColor,'#000000');if(a.innerShadowBlur!=null)g.isb=numv(a.innerShadowBlur,0,400,8);if(a.innerShadowX!=null)g.isx=numv(a.innerShadowX,-400,400,3);if(a.innerShadowY!=null)g.isy=numv(a.innerShadowY,-400,400,3);if(a.innerShadowOpacity!=null)g.isa=op(a.innerShadowOpacity);
    if(a.innerGlowColor)g.igc=hexOk(a.innerGlowColor,'#ffffff');if(a.innerGlowSize!=null)g.igr=numv(a.innerGlowSize,1,400,12);if(a.innerGlowOpacity!=null)g.iga=op(a.innerGlowOpacity);
    if(a.feather!=null)g.fe=numv(a.feather,0,400,0);if(a.grain!=null){g.gn=numv(a.grain,0,100,0);if(g.gns==null)g.gns=1;}if(a.grainSize!=null)g.gns=numv(a.grainSize,.3,20,1);}

  /* ---------- 點陣化 ---------- */
  async function raster(o){o=o||{};const l0=selObjs();if(!l0.length)throw new Error('先選要變成圖片的東西');const ids=new Set(l0.map(x=>x.id));l0.forEach(x=>{if(x.isMask)S.objs.forEach(y=>{if(y.clipBy===x.id)ids.add(y.id);});});
    const all=S.objs.filter(x=>ids.has(x.id)),l=all.filter(x=>V(x)&&!x.isMask);if(!l.length)throw new Error('選到的東西都是隱藏的');if(all.some(Lk))throw new Error('有鎖定的物件，先解鎖');
    const b0=aabb(l),pad=exportAssets.padOf(l),b={x:Math.floor(b0.x-pad),y:Math.floor(b0.y-pad)};b.w=Math.ceil(b0.x+b0.w+pad)-b.x;b.h=Math.ceil(b0.y+b0.h+pad)-b.y;const ppi=numv(o.ppi,18,1200,300),k=ppi/docPpi(),W=Math.max(1,Math.round(b.w*k)),H=Math.max(1,Math.round(b.h*k));
    if(W>16000||H>16000||W*H>12e7)throw new Error(`${W}×${H} 點太大了，解析度調低一點`);
    if(window.fontsFor)try{await fontsFor(l.filter(q=>q.type==='text'),false);}catch(e){}
    const txt=exportAssets.svgOf(l,{...b},false),u=URL.createObjectURL(new Blob([txt],{type:'image/svg+xml'})),im=new Image(),c=document.createElement('canvas');try{im.src=u;await im.decode();c.width=W;c.height=H;const x=c.getContext('2d');if(o.bg){x.fillStyle='#ffffff';x.fillRect(0,0,W,H);}x.drawImage(im,0,0,W,H);}finally{URL.revokeObjectURL(u);}
    const n=newObj('image',{...b,href:c.toDataURL('image/png')});n.name=l.length===1?(l[0].name||'物件')+'（圖片）':'點陣圖 '+n.id;n.L=l[l.length-1].L;if(l.length===1&&l[0].blend&&l[0].blend!=='normal'){n.blend=l[0].blend;}
    const gs=new Set(l.map(x=>x.g));if(gs.size===1&&l[0].g&&S.objs.some(x=>x.g===l[0].g&&!ids.has(x.id)))n.g=l[0].g;
    const keepMask=new Set(S.objs.filter(x=>x.clipBy&&!ids.has(x.id)).map(x=>x.clipBy));const at=S.objs.indexOf(l[l.length-1]);const out=[];S.objs.forEach((x,i)=>{if(i===at)out.push(n);if(!ids.has(x.id)||keepMask.has(x.id))out.push(x);});
    /* 整組都變圖片了，沒人用的遮色片也收掉 */const used=new Set(out.map(x=>x.clipBy)),was=new Set(l.map(x=>x.clipBy).filter(Boolean));S.objs=out.filter(x=>!(was.has(x.id)&&!used.has(x.id)));
    S.sel=[n.id];S._lbl='點陣化';commit();render();buildLayers();buildProps();return{id:n.id,w:W,h:H,ppi};}
  function rasterUI(){if(!selObjs().length)return toast('先選要變成圖片的東西');document.getElementById('aiRas')?.remove();const d=E('dialog','aiKitD');d.id='aiRas';d.onkeydown=e=>e.stopPropagation();d.addEventListener('close',()=>d.remove());d.append(E('h3','','點陣化（變成圖片）'));
    const g=E('div');g.style.cssText='display:grid;grid-template-columns:auto 1fr;gap:10px 12px;align-items:center';const s=E('select');s.id='aiRasP';for(const[v,t]of[[300,'300 ppi（印刷）'],[150,'150 ppi（大海報）'],[72,'72 ppi（螢幕）'],[600,'600 ppi（很細的線條）']]){const o=E('option','',t);o.value=v;s.append(o);}s.value=docPpi()>=150?'300':'150';
    const lb=E('label'),c=E('input');c.type='checkbox';c.id='aiRasB';lb.append(c,' 白色底（不勾＝透明）');g.append(E('span','','解析度'),s,E('span','','底'),lb);const inf=E('div','tip'),show=()=>{const l=selObjs(),b=aabb(l),p=exportAssets.padOf(l.filter(x=>!x.isMask)),k=+s.value/docPpi();inf.textContent=`會變成約 ${Math.round((b.w+2*p)*k)}×${Math.round((b.h+2*p)*k)} 點的圖片。變成圖片後就不能再改字、改線條；要改回來按復原。`;};inf.style.margin='12px 0';s.onchange=show;show();
    const r=E('div');r.style.cssText='display:flex;gap:8px;justify-content:flex-end';const no=E('button','','取消'),ok=E('button','pri','變成圖片');ok.id='aiRasOk';no.onclick=()=>d.close();ok.onclick=async()=>{ok.disabled=true;try{const q=await raster({ppi:+s.value,bg:c.checked});d.close();toast(`已變成圖片（${q.w}×${q.h} 點）`);}catch(e){toast(e.message);ok.disabled=false;}};r.append(no,ok);d.append(g,inf,r);document.body.append(d);d.showModal();}
  reg('object.rasterize','點陣化：把選到的東西變成一張圖片，放在原位','ppi（預設 300）, bg（true＝白底，預設透明）, objects',a=>{if(a.objects)S.sel=a.objects.map(Number).filter(byId);return raster(a).then(r=>({nocommit:true,result:r}));});
  return{fitAll,fitAt,toggle,fxRows,setFx,raster,rasterUI,finish,get cur(){return cur;}};
})();
