'use strict';
/* v567 修圖：好幾個圖層（或群組、連結的圖層）當成一個來用。window.psMT
   以前選了好幾層，只有主要那一層會跟著縮放、旋轉、複製、合併；群組只能移動不能縮放。
   tops()＝選到的最外層（群組裡的成員已經包含在群組裡就不重複；連結在一起的也算進來）；parts()＝實際要動的圖層 leaf ＋要跟著動的調整範圍 masks（l.amask，跟畫布同尺寸）。
   變形一律用矩陣 M（DOMMatrix，畫布座標）套到每一層：xf(圖層, 開始時的樣子, M)。不等比例只有「全部都沒轉角度、沒有文字」時才能做（圖層沒有歪斜這個屬性），其他時候照比例。
   陰影、描邊這些效果不跟著縮放（跟專業軟體一樣），要一起縮用 layer.scaleEffects。
   圖層欄位 l.lk＝連結編號（同號碼＝連在一起，一起移動、變形；刪除、改顏色不會）。 */
window.psMT=(function(){
  const byId=id=>S.layers.find(l=>l.id===id),DEG=180/Math.PI,busy=()=>!!(S.warp||S.liq||S.pup||S.mw||S.maskEdit||S.crop);
  function tops(ids){let ls=(ids?ids.map(i=>byId(+i)):selLayers()).filter(Boolean);const lk=new Set(ls.map(l=>l.lk).filter(Boolean));if(lk.size)ls=ls.concat(S.layers.filter(l=>l.lk&&lk.has(l.lk)&&!ls.includes(l)));
    return S.layers.filter(l=>ls.includes(l)&&!ls.some(g=>g!==l&&g.type==='group'&&isAncestor(g,l)));}
  const stuck=l=>{for(let q=l,n=0;q&&n++<20;q=q.parent&&byId(q.parent))if(q.locked)return true;return !!l.lockPos;};
  function parts(T){const all=[...new Set(T.flatMap(blockOf))].filter(l=>!stuck(l));return{leaf:all.filter(l=>boxy(l)||l.ab),masks:all.filter(l=>l.amask)};}
  function union(ls,f){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const l of ls){const b=f(l);if(!b)continue;x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.w);y1=Math.max(y1,b.y+b.h);}return x1<x0?null:{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};}
  const box=ls=>{const v=ls.filter(l=>l.visible&&!hiddenByGroup(l));return union(v.length?v:ls,lBox);};
  const cbox=ls=>{if(ls.some(l=>l.ab))ls=ls.filter(l=>l.ab);const b=union(ls.filter(l=>l.visible&&!hiddenByGroup(l)),l=>{const c=contentBox(l);return{x:c.x0,y:c.y0,w:c.x1-c.x0,h:c.y1-c.y0};});return b&&{x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h};};
  /* 現在是不是「整組」狀態（選了好幾層、群組、或連結的圖層）；是就回傳要動的東西和外框 */
  function on(){if(busy()||S.sel==null)return null;const T=tops();if(!T.length||T.length===1&&(boxy(T[0])||T[0].ab))return null;const P=parts(T);if(!P.leaf.length)return null;const b=box(P.leaf);return b?{T,...P,b}:null;}
  const free=ls=>ls.every(l=>l.type!=='text'&&Math.abs(Math.sin(2*(l.rot||0)))<1e-6);
  function scaleText(l,o,k){Object.assign(l,{size:o.size*k,strokeW:(o.strokeW||0)*k,ls:(o.ls||0)*k});if(o.bw>0)l.bw=o.bw*k;if(o.bh>0)l.bh=o.bh*k;if(o.fitW>0){l.fitW=o.fitW*k;if(o.fitSize)l.fitSize=o.fitSize*k;l._fs=l.size;}
    if(o.tp){l.tp={...o.tp};if(o.tp.r)l.tp.r=o.tp.r*k;if(o.tp.pts)l.tp.pts=JSON.parse(JSON.stringify(o.tp.pts),(q,v)=>typeof v==='number'?v*k:v);}measureText(l);}
  function xf(l,o,M){const c=M.transformPoint({x:o.x,y:o.y}),C=Math.cos(o.rot||0),s=Math.sin(o.rot||0),ux=M.a*C+M.c*s,uy=M.b*C+M.d*s,lu=Math.hypot(ux,uy)||1e-6,lv=Math.abs(M.a*M.d-M.b*M.c)/lu,k=Math.sqrt(lu*lv);l.rot=Math.atan2(uy,ux);
    if(Math.abs(l.rot-(o.rot||0))<1e-9||l.ab)l.rot=o.rot||0;/* 畫板不能斜 */
    if(l.type==='text')scaleText(l,o,k);else{l.w=Math.max(1,o.w*lu);l.h=Math.max(1,o.h*lv);if(l.type==='shape'&&Math.abs(k-1)>1e-9){l.strokeW=(o.strokeW||0)*k;l.radius=Array.isArray(o.radius)?o.radius.map(v=>v*k):(o.radius||0)*k;if(o.lw){l.lw=o.lw*k;if(o.kind==='line')l.h=lineBoxH(l);}}}
    l.x=c.x;l.y=c.y;}
  const snap=P=>({leaf:P.leaf.map(l=>[l,cp(l)]),masks:P.masks.map(l=>[l,l.amask])});
  function apply(sn,M,last){for(const[l,o]of sn.leaf)xf(l,o,M);if(last)for(const[l,m]of sn.masks){const c=mk(m.width,m.height),x=c.getContext('2d'),kx=m.width/S.doc.w,ky=m.height/S.doc.h;x.imageSmoothingQuality='high';x.setTransform(new DOMMatrix().scale(kx,ky).multiply(M).scale(1/kx,1/ky));x.drawImage(m,0,0);l.amask=c;}}
  const about=(x,y,f)=>f(new DOMMatrix().translate(x,y)).translate(-x,-y);

  /* ---- 控制框 ---- */
  function corners(b,M){return HANDLES.map(([hx,hy])=>{const p={x:b.x+b.w*(hx+1)/2,y:b.y+b.h*(hy+1)/2},q=M?M.transformPoint(p):p;return{hx,hy,...toScr(q)};});}
  function pts(b,M){const h=corners(b,M),t=h[1],o=h[5],L=Math.hypot(t.x-o.x,t.y-o.y)||1;h.push({rot:true,x:t.x+(t.x-o.x)/L*28,y:t.y+(t.y-o.y)/L*28});return h;}
  function draw(c){const d=drag&&drag.mode==='mt'?drag:null,G=d?{b:d.b,leaf:d.sn.leaf.map(q=>q[0]),T:d.T}:on();if(!G)return false;const mv=S.tool==='move'||d;c.save();
    if(G.leaf.length<=60&&G.T.length>1){c.strokeStyle='#4da3ff77';c.lineWidth=1;for(const l of G.leaf){if(!l.visible||hiddenByGroup(l))continue;const hp=handlePts(l);c.beginPath();[0,2,4,6].forEach((i,n)=>n?c.lineTo(hp[i].x,hp[i].y):c.moveTo(hp[i].x,hp[i].y));c.closePath();c.stroke();}}
    const h=pts(G.b,d&&d.M);c.strokeStyle=mv?'#4da3ff':'#4da3ff88';c.lineWidth=1.5;if(!mv)c.setLineDash([6,4]);c.beginPath();[0,2,4,6].forEach((i,n)=>n?c.lineTo(h[i].x,h[i].y):c.moveTo(h[i].x,h[i].y));c.closePath();c.stroke();c.setLineDash([]);
    if(mv){c.beginPath();c.moveTo(h[1].x,h[1].y);c.lineTo(h[8].x,h[8].y);c.stroke();c.fillStyle='#fff';h.forEach(p=>{c.beginPath();if(p.rot)c.arc(p.x,p.y,6,0,7);else c.rect(p.x-4.5,p.y-4.5,9,9);c.fill();c.stroke();});}
    c.restore();return true;}
  const inside=(b,p)=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
  function hitH(G,mx,my,p){const tiny=Math.min(G.b.w,G.b.h)*S.zoom<44&&inside(G.b,p),near=window.rabyTch?24:10;if(!tiny){const q=pts(G.b).map(h=>[Math.hypot(h.x-mx,h.y-my),h]).filter(q=>q[0]<near).sort((a,b)=>a[0]-b[0])[0];if(q)return q[1];}
    if(!inside(G.b,p)&&corners(G.b).some(h=>h.hx&&h.hy&&Math.hypot(h.x-mx,h.y-my)<28))return{rot:true};return null;}
  function cursor(mx,my,p){const G=on();if(!G)return null;const h=hitH(G,mx,my,p);if(!h)return'default';if(h.rot)return ROT_CUR;const a=((Math.atan2(h.hy*G.b.h,h.hx*G.b.w)*DEG)+360)%180;return a<22.5||a>=157.5?'ew-resize':a<67.5?'nwse-resize':a<112.5?'ns-resize':'nesw-resize';}
  /* 按下去：控制點＝整組縮放、旋轉；在東西上面＝整組移動。回傳 true＝處理好了 */
  function down(e,p){const G=on();if(!G)return false;const r=view.getBoundingClientRect(),h=hitH(G,e.clientX-r.left,e.clientY-r.top,p);
    if(h){const b=G.b;drag={mode:'mt',h,b,T:G.T,sn:snap(G),M:new DOMMatrix(),a0:Math.atan2(p.y-b.y-b.h/2,p.x-b.x-b.w/2),free:free(G.leaf),moved:false};return true;}
    if(e.shiftKey)return false;const hit=hitLayer(p),mine=hit&&G.leaf.includes(hit);if(!(mine||inside(G.b,p)&&(!hit||G.T.length===1&&G.T[0].type==='group')))return false;
    const main=mine?hit:G.leaf.find(l=>l.visible&&!hiddenByGroup(l))||G.leaf[0];drag={mode:'move',p0:p,main,l0:{x:main.x,y:main.y},moved:false,dup:e.altKey,last:{x:0,y:0}};own(drag,G);return true;}
  function own(d,P){d.ls=P.leaf;d.masks=P.masks;d.others=P.leaf.filter(o=>o!==d.main).map(o=>({o,x:o.x,y:o.y}));}
  function move(d,p,e){const b=d.b,cx=b.x+b.w/2,cy=b.y+b.h/2;let say;
    if(d.h.rot&&d.sn.leaf.some(q=>q[0].ab)){$('#sHint').textContent='畫板不能斜放，請進去轉裡面的東西';return;}if(d.h.rot){let a=Math.atan2(p.y-cy,p.x-cx)-d.a0;if(e.shiftKey)a=Math.round(a/(Math.PI/12))*(Math.PI/12);d.M=about(cx,cy,m=>m.rotate(a*DEG));say='旋轉 '+Math.round(((a*DEG+540)%360-180)*10)/10+'°';}
    else{const{hx,hy}=d.h,ax=e.altKey||!hx?cx:b.x+b.w*(1-hx)/2,ay=e.altKey||!hy?cy:b.y+b.h*(1-hy)/2,q=e.altKey?2:1;let sx=hx?Math.max(.01,(p.x-ax)*hx*q/b.w):1,sy=hy?Math.max(.01,(p.y-ay)*hy*q/b.h):1;
      if(!(e.shiftKey&&d.free)){const s=hx&&hy?Math.max(sx,sy):hx?sx:sy;sx=sy=s;}d.M=about(ax,ay,m=>m.scale(sx,sy));say='寬 '+Math.round(sx*1000)/10+'%　高 '+Math.round(sy*1000)/10+'%'+(e.shiftKey&&!d.free?'（有文字或轉過角度的圖層，只能照比例）':'');}
    apply(d.sn,d.M);d.moved=true;$('#sHint').textContent=say;dirty();}

  /* ---- 複製（整組、裡面的圖層一起）：放在每一塊的正上方 ---- */
  function dup(ids,off){const T=tops(ids),map=new Map(),out=[],lks=new Map();for(const t of T){const B=blockOf(t),at=Math.max(...B.map(idxOf))+1,N=B.map(l=>{const n=cp(l);n.id=uid++;map.set(l.id,n);return n;});
      N.forEach((n,i)=>{const pn=map.get(B[i].parent);if(pn)n.parent=pn.id;if(n.lk){if(!lks.has(n.lk))lks.set(n.lk,n.id);n.lk=lks.get(n.lk);}});map.get(t.id).name=t.name+' 複本';if(off)N.forEach(n=>{if(boxy(n)||n.ab){n.x+=off;n.y+=off;}shiftAmask(n,off,off);});S.layers.splice(at,0,...N);out.push(map.get(t.id));}
    out.of=map;return out;}
  function pickTop(ls){const m=ls[ls.length-1];S.sel=m?m.id:null;S.multi=ls.slice(0,-1).map(l=>l.id);}
  function dupDrag(d){const N=dup(d.ls?tops().map(l=>l.id):[S.sel]),m=N.of;d.dup=false;pickTop(N);if(d.main)d.main=m.get(d.main.id)||d.main;if(d.ls)own(d,parts(tops()));buildLayers();return N;}
  function dupSel(){if(!selIds().length)return toast('先在圖層面板點一個圖層');const N=dup();pickTop(N);S._lbl='複製圖層';commit();buildProps();toast(N.length>1?'已複製 '+N.length+' 個圖層，疊在原本的位置':'已複製，疊在原本的位置');}

  /* ---- 合併選到的圖層 ---- */
  function tight(n){/* 四周透明的地方收掉，框才會貼著東西 */const w=n.bmp.width,h=n.bmp.height,q=new Uint32Array(n.bmp.getContext('2d').getImageData(0,0,w,h).data.buffer);let x0=w,y0=h,x1=-1,y1=-1;for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)if(q[i]>>>24){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;y1=y;}if(x1>=0&&(x0||y0||x1<w-1||y1<h-1))framePix(n,x0,y0,x1+1,y1+1);return n;}
  function merge(ids){const T=S.layers.filter(l=>(ids?ids.map(Number):selIds()).includes(l.id)).filter((l,i,A)=>!A.some(g=>g!==l&&g.type==='group'&&isAncestor(g,l)));if(!T.length||T.length===1&&T[0].type!=='group')throw new Error('要選兩個以上的圖層，或一個群組');
    if(T.some(l=>l.locked))throw new Error('選到的圖層裡有鎖住的，先解鎖');const all=[...new Set(T.flatMap(blockOf))].sort((a,b)=>idxOf(a)-idxOf(b)),top=T[T.length-1];if(!all.some(l=>boxy(l)&&l.visible&&!hiddenByGroup(l)))throw new Error('選到的圖層裡沒有看得到的東西可以合併');
    const hid=all.filter(l=>!l.visible).length,one=T.length===1,src=one?all.map(l=>l===top?{...l,opacity:1,blend:'source-over',clip:false}:l):all,n=tight(flattenLayers(src));n.name=(top.type==='adjust'&&[...T].reverse().find(l=>l.type!=='adjust')||top).name;n.parent=top.parent||null;if(one){n.opacity=top.opacity;n.blend=top.blend;n.clip=top.clip;n.lk=top.lk;}
    const at=S.layers.slice(0,Math.max(...all.map(idxOf))+1).filter(l=>!all.includes(l)).length;S.layers=S.layers.filter(l=>!all.includes(l));S.layers.splice(at,0,n);all.forEach(l=>cache.delete(l.id));S.sel=n.id;S.multi=[];return{n:T.length,hid,layer:n.id};}
  function mergeUI(){try{const r=merge();S._lbl='合併圖層';commit();buildLayers();buildProps();toast('已合併成一層'+(r.hid?'（藏起來的 '+r.hid+' 層沒有合進去，已拿掉）':''));}catch(e){toast(e.message);}}

  /* ---- 連結 ---- */
  function link(ids,v){const T=(ids?ids.map(i=>byId(+i)):selLayers()).filter(Boolean);const cur=T.length&&T.every(l=>l.lk&&l.lk===T[0].lk);if(v==null)v=!cur;if(v&&T.length<2)throw new Error('要選兩個以上的圖層才能連結（按住 Ctrl 點圖層）');
    if(v){const id=Math.min(...T.map(l=>l.id));T.forEach(l=>l.lk=id);}else T.forEach(l=>{delete l.lk;});const n={};S.layers.forEach(l=>{if(l.lk)n[l.lk]=(n[l.lk]||0)+1;});S.layers.forEach(l=>{if(l.lk&&n[l.lk]<2)delete l.lk;});S._lbl=v?'連結圖層':'取消連結';return v;}
  function linkUI(v){try{const r=link(null,v);commit();buildLayers();buildProps();toast(r?'已連結：之後移動、縮放其中一個，其他的一起動':'已取消連結');}catch(e){toast(e.message);}}

  /* ---- 方向鍵、數字鍵、上下移 ---- */
  function shiftAll(dx,dy,ids){const P=parts(tops(ids));P.leaf.forEach(l=>{l.x+=dx;l.y+=dy;});P.masks.forEach(l=>shiftAmask(l,dx,dy));return P.leaf.length+P.masks.length;}
  function nudge(dx,dy){if(!shiftAll(dx,dy))return false;note(new DOMMatrix().translate(dx,dy));dirty();refreshProps();clearTimeout(addEventListener.t);addEventListener.t=setTimeout(commit,400);return true;}
  let digT=0,dig='';/* 連按兩個數字＝兩位數（4、5＝45%），跟專業軟體一樣 */
  function digit(d){const n=performance.now();dig=n-digT<700&&dig.length===1?dig+d:d;digT=n;return dig.length===2?Math.max(.01,+dig/100):d==='0'?1:+d/10;}
  function opacity(d,fill){const v=digit(d),L=selLayers().filter(l=>!l.locked&&(!fill||boxy(l)));if(!L.length)return;L.forEach(l=>{if(!fill)l.opacity=v;else if(v>=1)delete l.fillO;else l.fillO=v;});S._lbl=fill?'改填滿':'改透明度';commit();buildProps();toast((fill?'填滿 ':'不透明度 ')+Math.round(v*100)+'%'+(L.length>1?'（'+L.length+' 層）':''));}
  function order(d){const T=tops(selIds()).filter(l=>l);if(T.length<2)return false;const set=new Set(T);for(const l of d>0?[...T].reverse():T){const i=idxOf(l);let j=i+d;while(j>=0&&j<S.layers.length&&(S.layers[j].parent||null)!==(l.parent||null))j+=d;if(j<0||j>=S.layers.length||set.has(S.layers[j]))continue;S.layers.splice(i,1);S.layers.splice(j,0,l);}commit();return true;}

  /* ---- 再次變形：Ctrl+T 之後做的移動、縮放、旋轉合起來算一次；沒按過 Ctrl+T 就是上一次拖的那一下 ---- */
  let ses=null,lastM=null;const key=()=>selIds().join();
  const frame=l=>new DOMMatrix().translate(l.x,l.y).rotate((l.rot||0)*DEG).scale(l.w,l.h);
  function note(M){if(M.isIdentity)return;if(ses&&ses.k!==key())ses=null;lastM=ses?(ses.M=M.multiply(ses.M)):M;}
  function end(d){if(!d.moved)return;if(d.mode==='mt'){apply(d.sn,d.M,true);note(d.M);S._lbl='變形';}
    else if(d.mode==='move'&&d.l0){const l=d.main||sel();if(l){const dx=l.x-d.l0.x,dy=l.y-d.l0.y;if(d.masks)d.masks.forEach(q=>shiftAmask(q,dx,dy));note(new DOMMatrix().translate(dx,dy));}}
    else if((d.mode==='resize'||d.mode==='rotate')&&d.l0&&sel())try{note(frame(sel()).multiply(frame(d.l0).inverse()));}catch(e){}}
  function begin(copy){if(!selIds().length||!parts(tops()).leaf.length)return toast('先選一個圖層');const h=hist[hi];if(copy){pickTop(dup());S._lbl='複製圖層';commit();}setTool('move');ses={k:key(),M:new DOMMatrix(),h};dirtyView=true;buildLayers();buildProps();
    toast((copy?'已複製一份，':'自由變形：')+'拉控制點縮放'+(on()?'（Shift 不等比）':'')+'、角落外面拖曳旋轉、拖中間移動。Enter 完成，Esc 取消');}
  function finish(ok){if(!ses)return false;const s=ses,i=hist.indexOf(s.h);ses=null;if(ok){toast('變形完成。Ctrl+Shift+T 可以再做一次');return true;}if(i>=0&&i<hi){clearTimeout(addEventListener.t);const m=S.multi;restore(i);S.multi=(m||[]).filter(byId);buildLayers();buildProps();toast('已取消變形');return true;}return false;}
  function again(copy){if(!lastM)throw new Error('還沒有做過變形');const M=lastM;ses=null;if(copy)pickTop(dup());const P=parts(tops());if(!P.leaf.length)throw new Error('先選一個圖層');apply(snap(P),M,true);lastM=M;S._lbl=copy?'再次變形並複製':'再次變形';dirty();}
  function transform(a){const P=parts(tops(a.layers||(a.layer!=null?[a.layer]:null)));if(!P.leaf.length)throw new Error('沒有可以變形的圖層');const b=box(P.leaf),f=free(P.leaf);let sx=(a.scaleX??a.scale??100)/100,sy=(a.scaleY??a.scale??100)/100;if(a.w>0){sx=a.w/b.w;if(!(a.h>0))sy=sx;}if(a.h>0){sy=a.h/b.h;if(!(a.w>0))sx=sy;}
    if(!(sx>0&&sy>0&&sx<=100&&sy<=100))throw new Error('比例不對');if(Math.abs(sx/sy-1)>1e-4&&!f)throw new Error('裡面有文字或轉過角度的圖層，只能照比例縮放');
    const px=a.x!=null||a.anchor==='topleft'?b.x:b.x+b.w/2,py=a.y!=null||a.anchor==='topleft'?b.y:b.y+b.h/2,dx=(a.x!=null?a.x-b.x:0)+(+a.dx||0),dy=(a.y!=null?a.y-b.y:0)+(+a.dy||0),M=new DOMMatrix().translate(dx,dy).multiply(about(px,py,m=>m.rotate(+a.rotate||0).scale(sx,sy)));
    apply(snap(P),M,true);note(M);S._lbl='變形';dirty();const n=box(P.leaf);return{layers:P.leaf.length,x:Math.round(n.x),y:Math.round(n.y),w:Math.round(n.w),h:Math.round(n.h)};}

  /* ---- 效果跟著縮放 ---- */
  function scaleFx(k,ids){if(!(k>0&&k<=20))throw new Error('percent 要 1 到 2000');let n=0;for(const l of parts(tops(ids)).leaf){const c=cp(l);c.sh={...c.sh,blur:c.sh.blur*k,x:c.sh.x*k,y:c.sh.y*k};if(c.ol)c.ol={...c.ol,w:c.ol.w*k};const F=c.fx||{},m=(o,ks)=>{if(o)ks.forEach(q=>{if(typeof o[q]==='number')o[q]*=k;});};m(F.og,['size']);m(F.ig,['blur','size']);m(F.is,['blur','x','y']);m(F.bv,['size','soften']);m(F.sa,['size','dist']);m(F.po,['scale']);Object.assign(l,{sh:c.sh,ol:c.ol,fx:F});touch(l);n++;}S._lbl='縮放效果';dirty();return n;}

  /* ---- 淡化：把上一個改像素的動作（筆刷、調色、濾鏡、填滿…）減弱 ---- */
  function fadeSrc(){const l=sel(),h=hist[hi-1];if(!l||l.type!=='image'||!h)return null;const o=h.layers.find(q=>q.id===l.id);if(!o||o.type!=='image'||o.w!==l.w||o.h!==l.h||o.x!==l.x||o.y!==l.y)return null;const a=o.bmp,b=l.bmp;return a&&b&&a!==b&&a.width===b.width&&a.height===b.height?{l,a,b}:null;}
  function mix(a,b,t){const c=mk(b.width,b.height),x=c.getContext('2d');x.globalAlpha=1-t;x.drawImage(a,0,0);x.globalCompositeOperation='lighter';x.globalAlpha=t;x.drawImage(b,0,0);return c;}
  function fade(p,g){const f=g||fadeSrc();if(!f)throw new Error('上一步不是改這張圖片的像素，沒有東西可以淡化');const t=Math.max(0,Math.min(100,+p))/100;f.l.bmp=mix(f.a,f.b,t);S._lbl='淡化 '+Math.round(t*100)+'%';dirty();}
  function fadeUI(){const f=fadeSrc();if(!f)return toast('上一步不是改這張圖片的像素，沒有東西可以淡化');const d=document.createElement('dialog');d.id='dFade';d.innerHTML='<style>#dFade{margin:auto 340px 60px auto}#dFade::backdrop{background:none;backdrop-filter:none}</style><h3 style="margin:0 0 10px">淡化上一步</h3><div class="row" style="display:flex;gap:10px;align-items:center"><input type="range" min="0" max="100" value="100" style="width:240px" aria-label="淡化"><b style="width:48px">100%</b></div><p style="color:var(--mut);font-size:12px;margin:8px 0 0">100%＝剛做完的樣子，0%＝做之前</p>';
    const r=d.querySelector('input'),v=d.querySelector('b'),ft=document.createElement('div');ft.className='foot';ft.style.cssText='display:flex;justify-content:flex-end;gap:8px;margin-top:14px';let q=0;const show=()=>{q=0;f.l.bmp=mix(f.a,f.b,r.value/100);dirty();};r.oninput=()=>{v.textContent=r.value+'%';if(!q)q=requestAnimationFrame(show);};
    let ok=false;const no=document.createElement('button'),ye=document.createElement('button');no.type=ye.type='button';no.textContent='取消';ye.textContent='確定';ye.className='pri';no.onclick=()=>d.close();ye.onclick=()=>{ok=true;d.close();};ft.append(no,ye);d.append(ft);r.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ye.click();}};
    d.onclose=()=>{d.onclose=null;if(q)cancelAnimationFrame(q);f.l.bmp=f.b;if(ok&&+r.value<100){fade(r.value,f);commit();buildProps();}dirty();d.remove();};document.body.append(d);d.showModal();r.focus();}

  /* ---- 屬性面板：整組的位置大小 ---- */
  function props(P){const G=on();if(!G)return;const go=a=>{try{raby.run('layers.transform',a);buildProps();}catch(e){toast(e.message);buildProps();}},num=(v,f,min)=>{const i=el('input');i.type='number';i.step='any';if(min)i.min=min;i.value=Math.round(v*10)/10;i.onchange=()=>{if(isFinite(parseFloat(i.value)))f(parseFloat(i.value));};return i;},b=G.b;
    const h=el('h4','','整組大小（'+(G.T.length===1?G.T[0].name:G.T.length+' 個一起')+'）'),R=[h,uiRow('X / Y',num(b.x,v=>go({x:v})),num(b.y,v=>go({y:v}))),uiRow('寬 / 高',num(b.w,v=>go({w:v,anchor:'topleft'}),1),num(b.h,v=>go({h:v,anchor:'topleft'}),1)),uiRow('縮放 %',num(100,v=>go({scale:v}),1)),uiRow('旋轉',num(0,v=>go({rotate:v})))];
    R[2].title='照比例一起縮放；要拉成不同比例，在畫面上按住 Shift 拖控制點';R[3].title='以中心為準，照比例縮放';R[4].title='以中心為準再轉幾度';if(G.T.length>1||G.T.some(l=>l.lk)){const lk=G.T.every(l=>l.lk&&l.lk===G.T[0].lk);R.push(uiRow('',uiBtn(lk?'取消連結':'連結圖層',()=>linkUI(!lk),'連結後，之後移動或縮放其中一個，其他的一起動'),uiBtn('合併成一層',mergeUI,'Ctrl+E')));}
    P.prepend(...R);}

  /* ---- 右鍵選單 ---- */
  function menu(e){const mb=window.psBar;if(!mb||!mb.at)return;const get=(m,n)=>{for(const i of mb.items(m))if(i&&i!=='-'&&i.n.startsWith(n))return i;return null;},t=S.tool,r=view.getBoundingClientRect(),row=e.target.closest&&e.target.closest('#layers .layer');e.preventDefault();e.stopPropagation();let it=[];
    if(!row&&S.selA&&/^(marq|lasso|osel|qsel|wand|move)$/.test(t)&&selIn(toDoc(e)))it=[get('選取','取消選取'),get('選取','反轉選取'),{n:'羽化…',f:async()=>{const v=await rabyAsk('羽化幾個像素',String(S.modPx||5));if(v!=null&&+v>0)try{selModify('feather',+v);}catch(x){toast(x.message);}}},get('選取','調整邊緣'),get('選取','變形選取範圍'),'-',get('編輯','複製成新圖層'),get('編輯','剪下成新圖層'),get('編輯','填滿'),get('編輯','內容感知填色'),get('編輯','選取範圍描邊'),'-',get('選取','把選取範圍存')];
    else{if(row){const l=rowLayer(row);if(l&&!selIds().includes(l.id))select(l.id);}
      else{if(/^(brush|eraser|clone|heal|spot|focus|smudge|dodge|hbr|bger)$/.test(t)){const b=$('#brTip');if(b&&b.offsetParent){b.click();const p=document.querySelector('.brPop.on');if(p){p.style.left=Math.min(e.clientX+4,innerWidth-p.offsetWidth-6)+'px';p.style.top=Math.min(e.clientY+4,innerHeight-p.offsetHeight-6)+'px';}}return;}
        const p=toDoc(e),U=[];for(let i=S.layers.length-1;i>=0&&U.length<12;i--){const l=S.layers[i];if(!boxy(l)||!l.visible||hiddenByGroup(l))continue;const q=rot({x:p.x-l.x,y:p.y-l.y},-(l.rot||0));if(Math.abs(q.x)>l.w/2||Math.abs(q.y)>l.h/2||!paintedAt(l,q,5/S.zoom))continue;U.push(l);let g=l.parent&&byId(l.parent);if(g&&!U.includes(g))U.push(g);}
        if(U.length){it=U.map(l=>({n:(l.type==='group'?'群組：':'')+String(l.name).slice(0,24),ck:selIds().includes(l.id),f:()=>{setTool('move');select(l.id);}}));it.push('-');if(!U.some(l=>selIds().includes(l.id)))select(U[0].id);}else if(S.sel==null){it=[{n:'貼上',k:'Ctrl+V',on:!!clip,why:'還沒有拷貝東西',f:pasteClip},get('影像','影像尺寸'),get('影像','畫布尺寸')];}}
      const L=selLayers(),l=sel(),many=L.length>1;if(l){const lk=many&&L.every(q=>q.lk&&q.lk===l.lk)||!many&&!!l.lk;
        it.push({n:'自由變形',k:'Ctrl+T',on:parts(tops()).leaf.length>0,f:()=>begin()},{n:'複製圖層',k:'Ctrl+J',f:dupSel},{n:many?'刪除 '+L.length+' 個圖層':'刪除圖層',k:'Delete',f:()=>delLayer()},'-',
          {n:'放進群組',k:'Ctrl+G',f:()=>{makeGroup(selIds());S.multi=[];commit();buildLayers();buildProps();}},l.type==='group'?get('圖層','解散群組'):null,{n:lk?'取消連結':'連結圖層',on:lk||many,why:'先按住 Ctrl 點兩個以上的圖層',f:()=>linkUI(!lk)},{n:many?'合併這 '+L.length+' 層':l.type==='group'?'合併群組':'向下合併',k:'Ctrl+E',f:()=>mergeDown()},'-',
          many?null:get('圖層','圖層樣式'),L.some(boxy)?{n:'效果一起縮放…',f:async()=>{const v=await rabyAsk('陰影、描邊、光暈要縮放成百分之幾','50');if(v!=null)try{scaleFx(+v/100);commit();buildProps();}catch(x){toast(x.message);}}}:null,many?null:get('圖層','圖層遮罩'),many?null:get('圖層','剪裁到下面'),many?null:get('圖層','轉成智慧型')||get('圖層','替換智慧型'),many?null:get('圖層','變成圖片'),'-',
          {n:l.visible?'隱藏':'顯示',f:()=>{const v=!l.visible;L.forEach(q=>q.visible=v);commit();buildLayers();}},{n:l.locked?'解鎖':'鎖定',f:()=>{const v=!l.locked;L.forEach(q=>q.locked=v);commit();buildLayers();buildProps();}},{n:'只看這幾層',on:row!=null||true,f:()=>solo()},row&&!many?{n:'改名…',f:async()=>{const v=await rabyAsk('圖層名稱',l.name);if(v){l.name=v.slice(0,60);commit();buildLayers();}}}:null);}}
    it=it.filter(Boolean).filter((x,i,A)=>x!=='-'||i&&A[i-1]!=='-'&&i<A.length-1);if(it.length)mb.at(it,e.clientX,e.clientY);}
  function solo(){const keep=new Set(tops(selIds()).flatMap(blockOf).map(l=>l.id));for(const id of[...keep]){let l=byId(id);while(l&&l.parent){keep.add(l.parent);l=byId(l.parent);}}const o=S.layers.filter(l=>!keep.has(l.id));if(o.some(l=>l.visible)){S.solo={keep:S.layers.filter(l=>l.visible).map(l=>l.id)};o.forEach(l=>l.visible=false);}else if(S.solo){const k=new Set(S.solo.keep);S.layers.forEach(l=>{if(k.has(l.id))l.visible=true;});S.solo=null;}S._lbl='只看這幾層';commit();buildLayers();}
  const rowLayer=r=>{const i=[...document.querySelectorAll('#layers .layer')].indexOf(r),q=layerRows()[i];return q&&q[0];};
  function selIn(p){const x=Math.floor(p.x),y=Math.floor(p.y);if(x<0||y<0||x>=S.doc.w||y>=S.doc.h)return false;return selToCv().getContext('2d').getImageData(x,y,1,1).data[3]>8;}

  function init(){
    const _bl=buildLayers;buildLayers=function(){const r=_bl.apply(this,arguments);if(S.layers.some(l=>l.lk)){const R=layerRows(),E=[...document.querySelectorAll('#layers .layer')],hot=new Set(selLayers().map(l=>l.lk).filter(Boolean));R.forEach(([l],i)=>{if(!l.lk||!E[i])return;const s=el('span','lkI');s.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M7 5H5a3 3 0 0 0 0 6h2M9 5h2a3 3 0 0 1 0 6H9M6 8h4"/></svg>';s.title='連結的圖層：一起移動、縮放';s.style.cssText='display:inline-flex;color:'+(hot.has(l.lk)?'var(--acc)':'var(--mut)');(E[i].querySelector('.lock')||E[i].lastChild).before(s);});}return r;};
    view.addEventListener('contextmenu',e=>{if(e.altKey||inl)return;menu(e);});$('#layers').addEventListener('contextmenu',menu);
    addEventListener('keydown',e=>{const a=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='range'&&a.type!=='checkbox'||document.querySelector('dialog[open]')||busy())return;const m=e.ctrlKey||e.metaKey,k=rabyKey(e),stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
      if(m&&k==='t'){if(e.shiftKey){stop();try{again(e.altKey);commit();buildLayers();buildProps();}catch(x){toast(x.message);}}else{stop();begin(e.altKey);}}
      else if(m&&e.shiftKey&&!e.altKey&&k==='f'){stop();fadeUI();}
      else if(!m&&ses&&e.key==='Enter'){stop();finish(true);}
      else if(!m&&ses&&e.key==='Escape'){if(finish(false))stop();}
      else if(!m&&!e.altKey&&e.shiftKey&&S.tool==='move'&&/^Digit\d$/.test(e.code)&&S.sel!=null){stop();opacity(e.code[5],true);}},true);
    reg('layers.transform','好幾個圖層（或群組）一起縮放、旋轉、移動','layers（id 陣列，預設＝目前選的）, scale 或 scaleX／scaleY（百分比）, w／h（整組寬高，像素）, rotate（度）, dx／dy, x／y（整組左上角移到哪）',a=>transform(a||{}));
    reg('layers.transformAgain','再做一次剛才的變形（copy:true＝先複製一份再變形，連按可以排成一圈）','copy',a=>{again(!!(a&&a.copy));return{layer:S.sel};});
    reg('layers.duplicate','複製選到的全部圖層（群組連裡面一起），疊在原位','layers（預設＝目前選的）, dx, dy',a=>{a=a||{};const N=dup(a.layers);if(!N.length)throw new Error('先選圖層');pickTop(N);if(a.dx||a.dy)shiftAll(+a.dx||0,+a.dy||0);S._lbl='複製圖層';return{layers:N.map(l=>l.id)};});
    reg('layers.merge','把選到的圖層（或一個群組）合併成一張圖片','layers（預設＝目前選的）',a=>{const r=merge(a&&a.layers);S._lbl='合併圖層';return r;});
    reg('layers.link','連結圖層：之後移動、變形一起動（on:false＝取消）','layers（預設＝目前選的）, on',a=>({linked:link(a&&a.layers,!(a&&a.on===false))}));
    reg('layer.scaleEffects','陰影、描邊、光暈這些效果照比例縮放','percent, layers（預設＝目前選的）',a=>({layers:scaleFx((+a.percent||0)/100,a.layers)}));
    reg('edit.fade','淡化：把上一個改像素的動作減弱','percent（100＝不變，0＝做之前）',a=>{fade(a&&a.percent!=null?a.percent:50);});}
  return{on,down,move,end,draw,cursor,cbox,dupDrag,dupSel,dup,mergeUI,merge,link,linkUI,nudge,digit,opacity,order,props,begin,again,fadeUI,menu,tops,parts,init};
})();
/* ps.js 最後會呼叫 psMT.init()（這個檔要在 ps.js 前面載入） */
