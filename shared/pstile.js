'use strict';
/* v613 圖樣預覽（包裝紙、布料、背景圖樣）：打開後畫布四周直接看到拼滿的樣子；圖層超出畫布的那一邊會從對面接回來，筆刷也一樣，所以怎麼放都沒有接縫。
   狀態存在 `S.doc.tile`（進復原、存檔）。畫面在 frame() 裡叫 `psTile.paint()`；圖層在 drawLayer 外面包一層，超出去的再畫一次；筆刷的位置在 ps.js 的 `tileOff()`。
   匯出、定義成圖樣都是接好的樣子（用同一個 drawLayer）。 */
window.psTile=(function(){
  /* 圖層外框（含陰影、描邊、光暈的大概範圍） */
  function box(l){const w=Math.abs(l.w||0),h=Math.abs(l.h||0),r=l.rot||0,c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));let e=1;if(l.ol&&l.ol.on)e+=l.ol.w||0;if(l.f&&l.f.blur)e+=l.f.blur*3;const g=l.fx&&l.fx.og;if(g&&g.on)e+=(g.size||0)*2;let sx=0,sy=0;if(l.sh&&l.sh.on){e+=(l.sh.blur||0)*2;sx=Math.abs(l.sh.x||0);sy=Math.abs(l.sh.y||0);}const W=(w*c+h*s)/2+e+sx,H=(w*s+h*c)/2+e+sy;return[l.x-W,l.y-H,l.x+W,l.y+H];}
  const _dl=drawLayer;drawLayer=function(c,l,k){if(!S.doc.tile||!l||l.x==null||!l.w)return _dl.apply(this,arguments);const W=S.doc.w,H=S.doc.h,b=box(l);if(b[0]>=-1.01&&b[1]>=-1.01&&b[2]<=W+1.01&&b[3]<=H+1.01)return _dl.apply(this,arguments);
    /* 太大的（比兩張還大）只接一圈 */for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const x=i*W,y=j*H;if(b[2]+x<=0||b[0]+x>=W||b[3]+y<=0||b[1]+y>=H)continue;c.save();c.translate(x,y);try{_dl.call(this,c,l,k);}finally{c.restore();}}};
  const _dr=dirtyRect;dirtyRect=function(x0,y0,x1,y1){if(S.doc.tile&&(x0<0||y0<0||x1>S.doc.w||y1>S.doc.h))return dirty();return _dr.apply(this,arguments);};
  function paint(c,x0,y0,w,h,W,H,chk){if(w<4||h<4)return;const d0=devicePixelRatio||1,rd=v=>Math.round(v*d0)/d0,sw=Math.max(1,Math.floor(S.doc.w*viewK+1e-6)),sh=Math.max(1,Math.floor(S.doc.h*viewK+1e-6)),ia=Math.floor(-x0/w),ib=Math.ceil((W-x0)/w),ja=Math.floor(-y0/h),jb=Math.ceil((H-y0)/h);if((ib-ia)*(jb-ja)>1200)return;/* 縮很小時先做一塊小圖再拼 */
    c.save();c.imageSmoothingEnabled=true;const m=(ib-ia)*(jb-ja)>30?(()=>{const d=devicePixelRatio||1,t=mk(Math.max(1,Math.round(w*d)),Math.max(1,Math.round(h*d))),x=t.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(comp,0,0,sw,sh,0,0,t.width,t.height);return t;})():null;
    for(let j=ja;j<jb;j++)for(let i=ia;i<ib;i++){/* 對齊螢幕像素、不要拿最邊上那條半透明的，拼起來才不會有細線 */const x=rd(x0+i*w),y=rd(y0+j*h),w2=rd(x0+(i+1)*w)-x,h2=rd(y0+(j+1)*h)-y;if(!S.doc.bgOn){c.fillStyle=chk;c.fillRect(x,y,w2,h2);}if(m)c.drawImage(m,x,y,w2,h2);else c.drawImage(comp,0,0,sw,sh,x,y,w2,h2);}
    /* 中間那張＝真正的畫布，框一下 */c.strokeStyle='#4da3ff';c.lineWidth=1;c.strokeRect(x0+.5,y0+.5,w-1,h-1);c.restore();}
  function set(on){on=!!on;if(on&&S.layers.some(l=>l.ab))throw new Error('有好幾個畫板時不能用圖樣預覽，先開一份只有一張畫布的文件');if(!!S.doc.tile===on)return on;S.doc={...S.doc,tile:on};if(!on)delete S.doc.tile;return on;}
  /* 縮小一點，四周才看得到 */
  function room(){const r=document.querySelector('#stage').getBoundingClientRect(),z=Math.min(r.width/S.doc.w,r.height/S.doc.h)/2.4;if(S.zoom>z){S.zoom=z;S.panX=(r.width-S.doc.w*z)/2;S.panY=(r.height-S.doc.h*z)/2;dirtyView=true;}}
  function toggle(){try{const on=set(!S.doc.tile);S._lbl=on?'打開圖樣預覽':'關掉圖樣預覽';commit();dirty();if(on)room();buildProps();toast(on?'四周是拼滿的樣子，中間藍框是畫布。東西拖出邊界會從對面接回來':'圖樣預覽關了');}catch(e){toast(e.message);}}
  reg('view.patternPreview','圖樣預覽：四周顯示拼滿的樣子，超出畫布的東西和筆刷會從對面接回來','on（true／false，不給＝切換）',a=>{const on=set(a&&a.on!=null?a.on:!S.doc.tile);S._lbl=on?'打開圖樣預覽':'關掉圖樣預覽';dirty();if(on)room();});
  /* 屬性面板：畫布那一頁多兩顆 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);if(S.doc.tile){const P=document.querySelector('#props');if(P&&!P.querySelector('#ptBar')){const d=el('div','btns');d.id='ptBar';d.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px';const a=el('button','pri','存成圖樣');a.title='存起來以後，填滿、圖層樣式的圖樣疊加都能選';a.onclick=async()=>{const n=await rabyAsk('圖樣名字',S.doc.name||'我的圖樣');if(n==null)return;const s=S.sel,m=S.multi,q=S.selA;S.sel=null;S.multi=[];S.selA=null;try{raby.run('pattern.define',{name:n,all:true});toast('存好了');}catch(e){toast(e.message);}S.sel=s;S.multi=m;S.selA=q;buildProps();};const b=el('button','','關掉圖樣預覽');b.onclick=toggle;d.append(a,b);P.prepend(d);}}return r;};
  return{paint,toggle,set};
})();
