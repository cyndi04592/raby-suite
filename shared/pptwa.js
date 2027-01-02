'use strict';
/* v646 簡報的藝術字和「轉化」切換。
   藝術字：就是一般文字方塊裡的字，多了漸層、外框、陰影（a:rPr 的 gradFill／ln／effectLst）和彎曲（a:bodyPr 的 prstTxWarp），PowerPoint 2007 起就有，存出去還是可以改的字。
   不彎的字由 pptview 直接畫；彎的字借 wordart.js 畫成一張圖蓋上去，原本的字藏著（打字時換回來，搜尋、PDF 的字也靠它）。
   轉化：兩張投影片上「同一個東西」從舊的位置、大小、角度、顏色動到新的。存成 PowerPoint 的「轉化」（p159:morph），舊版 PowerPoint 會看到淡化。 */
window.rabyPptWa=(function(){
const D=window.rabyPptDoc,V=window.rabyPptView,W=window.rabyWordArt,{kid,kids,desc,at,px,put}=D,el=V.el;
/* ---------- 藝術字 ---------- */
const warpOf=n=>{const w=desc(kid(kid(n,'txBody'),'bodyPr'),'prstTxWarp')[0],p=w&&at(w,'prst');return p&&p!=='textNoShape'?p:null;};
/* 畫面上的字方塊 → wordart.js 的 u */
function read(n,t,X,S){const tb=kid(n,'txBody'),P=kids(tb,'p'),p=P.find(q=>kid(q,'r'))||P[0];if(!p)return null;const pr=kid(p,'pPr'),st=V.paraSt(pr,S.lv(Math.min(8,+at(pr,'lvl')||0)),X),r=V.runSt(kid(kid(p,'r'),'rPr'),st.r,X),tx=P.map(q=>[...q.children].map(c=>c.localName==='r'||c.localName==='fld'?(kid(c,'t')||{}).textContent||'':c.localName==='br'?'\n':'').join('')).join('\n');
  const c=V.css(r.c);let f=[c,c];if(r.gr&&r.gr.st.length){const q=[...r.gr.st].sort((a,b)=>a[0]-b[0]).map(z=>V.css(z[1]));f=[q[0],q[q.length-1]];if(r.gr.ang>180&&r.gr.ang<360)f.reverse();}else if(!r.c||!r.c.a)f=null;const cjk=/[\u2e80-\u9fff\uf900-\uffef]/.test(tx);
  return{tx,fs:r.sz,b:r.b?1:0,al:{ctr:'center',r:'right'}[st.al]||'left',wa:{f,oc:r.ol?V.css(r.ol.c):f?null:'#000000',ow:r.ol?r.ol.w*.75:f?0:.75,sh:r.sh?1:0,wp:warpOf(n)||'none',ff:cjk?r.fe||r.fa:r.fa||r.fe}};}
/* pptview 畫完一個東西就來問：要彎的話，蓋上彎好的字 */
function draw(n,o,b,X,S){const wp=warpOf(n),t=o._t;if(!wp||!t||!W.can(wp))return;const u=read(n,t,X,S);if(!u||!u.tx.trim())return;const w=parseFloat(t.style.width)-t._b.l-t._b.r,h=parseFloat(t.style.height)-t._b.t-t._b.b;if(!(w>1&&h>1))return;
  const k=Math.min(2.5,4000/Math.max(w,h)),c=el('canvas'),d=el('div','wa');c.width=Math.ceil(w*k);c.height=Math.ceil(h*k);const g=c.getContext('2d');g.scale(k,k);W.paint(g,u,w,h,k);/* 四邊用距離算，拖大小時會跟著撐 */d.style.cssText=`left:${parseFloat(t.style.left)+t._b.l}px;top:${parseFloat(t.style.top)+t._b.t}px;right:${b.w-parseFloat(t.style.left)-t._b.l-w}px;bottom:${b.h-parseFloat(t.style.top)-t._b.t-h}px;${t.style.transform?'transform:'+t.style.transform:''}`;d.append(c);o.append(d);o._wa=d;o._wk=JSON.stringify([u.tx,u.wa,u.b,u.al]);o.classList.add('wp');}
/* 樣子 → XML */
const col=c=>/^#/.test(c)?`<a:srgbClr val="${c.slice(1).toUpperCase()}"/>`:`<a:schemeClr val="${c}"/>`;
const STY=[['跟著設計',['accent1','accent2'],null,0,0],...W.STY];
function fmt(r,a){/* a 只改有給的：f [上,下]|null、oc 外框色|null、ow 點、sh */const rm=q=>{for(const c of[...r.children])if(q.test(c.localName))c.remove();};
  if('f'in a){rm(/^(noFill|solidFill|gradFill|blipFill|pattFill|grpFill)$/);const[x,y]=a.f||[];put(r,!a.f?'<a:noFill/>':x===y?`<a:solidFill>${col(x)}</a:solidFill>`:`<a:gradFill><a:gsLst><a:gs pos="0">${col(x)}</a:gs><a:gs pos="100000">${col(y)}</a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>`);}
  if('oc'in a){rm(/^ln$/);if(a.oc)put(r,`<a:ln w="${Math.round((a.ow||1)*12700)}"><a:solidFill>${col(a.oc)}</a:solidFill></a:ln>`);}
  if('sh'in a){rm(/^(effectLst|effectDag)$/);if(a.sh)put(r,'<a:effectLst><a:outerShdw blurRad="38100" dist="38100" dir="2700000" algn="tl" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="42000"/></a:srgbClr></a:outerShdw></a:effectLst>');}}
const styOf=s=>{const q=STY.find(z=>z[0]===s)||STY[+s];if(!q)throw new Error('樣式有 '+STY.map(z=>z[0]).join('、'));return{f:q[1]&&q[1].slice(),oc:q[2],ow:q[3],sh:q[4]};};
const wpOf=s=>{const q=W.WP.find(z=>z[0]===s||z[1]===s);if(!q)throw new Error('彎曲有 '+W.WP.map(z=>z[1]).join('、'));return q[0];};
function warp(b,wp){for(const c of desc(b,'prstTxWarp'))c.remove();if(wp&&wp!=='none')put(b,`<a:prstTxWarp prst="${wp}"><a:avLst/></a:prstTxWarp>`);}
const isArt=(n,X,S)=>{const u=read(n,null,X,S);return!!u&&(warpOf(n)||!u.wa.f||u.wa.oc||u.wa.sh||u.wa.f[0]!==u.wa.f[1])?u:null;};

/* ---------- 轉化 ---------- */
const kind=e=>e._n.localName+(e.classList.contains('ta')?'t':e.classList.contains('ch')?'c':''),nm=e=>at(desc(e._n,'cNvPr')[0],'name')||'',txt=e=>e._t?e._t.textContent.trim():'',pic=e=>{const b=e._n.localName==='pic'&&desc(e._n,'blip')[0],i=b&&V.rid(b),m=e.querySelector('img');return i?(m&&m.getAttribute('src'))||i:'';};
const cid=e=>{const c=desc(e._n,'creationId')[0];return c&&at(c,'id')||'';};
/* 哪個對哪個：名字用 !! 開頭的最優先（PowerPoint 也是），再來是同一個編號、同一張圖、同樣的字、同樣的名字 */
function pair(A,B){const M=new Map(),used=new Set(),hid=e=>getComputedStyle(e).visibility==='hidden'||getComputedStyle(e).opacity==='0';A=A.filter(e=>!hid(e));const go=f=>{for(const b of B){if(M.has(b))continue;const a=A.find(q=>!used.has(q)&&f(q,b));if(a){M.set(b,a);used.add(a);}}};const same=(a,b)=>kind(a)===kind(b);
  go((a,b)=>/^!!/.test(nm(b))&&nm(a)===nm(b));const ok=(a,b)=>same(a,b)&&!/^!!/.test(nm(a)+'')&&!/^!!/.test(nm(b));go((a,b)=>ok(a,b)&&cid(a)&&cid(a)===cid(b));go((a,b)=>ok(a,b)&&a.dataset.id===b.dataset.id&&(txt(a)===txt(b)||nm(a)===nm(b))&&pic(a)===pic(b));go((a,b)=>ok(a,b)&&pic(a)&&pic(a)===pic(b));go((a,b)=>ok(a,b)&&txt(a)&&txt(a)===txt(b));go((a,b)=>ok(a,b)&&nm(a)===nm(b)&&a.dataset.id===b.dataset.id);return{M,rest:A.filter(a=>!used.has(a))};}
const ease='cubic-bezier(.45,.05,.25,1)';
/* 兩張放好的投影片（.ps）：A 在下、B 在上，全部在 B 的座標裡動 */
function morph(A,B,dur){const R=[],o={duration:dur,easing:ease,fill:'both'},an=(e,K,q)=>{const a=e.animate(K,{...o,...q});R.push(a);return a;},LA=[...A._l.children].filter(e=>e._x),LB=[...B._l.children].filter(e=>e._x),{M,rest}=pair(LA,LB),add=[];const ghost=(a,before)=>{const c=a.cloneNode(true);/* 複製的畫布是空的，要重畫上去 */const P=a.querySelectorAll('canvas'),Q=c.querySelectorAll('canvas');P.forEach((v,i)=>{if(v.width&&v.height)Q[i].getContext('2d').drawImage(v,0,0);});for(const q of[c,...c.querySelectorAll('[data-id]')])q.removeAttribute('data-id');for(const v of c.querySelectorAll('video,audio'))v.remove();c.classList.add('gh');before?before.before(c):B._l.prepend(c);add.push(c);return c;};
  for(const e of B.children)if(e!==B._l)an(e,[{opacity:0},{opacity:1}]);
  for(const a of rest.reverse())an(ghost(a),[{opacity:1},{opacity:0}],{duration:dur*.45});
  const AL=t=>{const p=t.querySelector('.bd p'),a=p?getComputedStyle(p).textAlign:'';return/center/.test(a)?.5:/right|end/.test(a)?1:0;},mid=(e,t,k)=>{/* 字的定位點（靠左的看左邊、置中的看中間）離整個框的中心多遠，沒轉之前 */const bd=t.firstChild,x=e._x,w=bd.offsetWidth,h=bd.offsetHeight;return{x:t.offsetLeft+bd.offsetLeft+w*k-x.w/2,y:t.offsetTop+bd.offsetTop+h/2-x.h/2};},fs=t=>{const s=t.querySelector('.bd span')||t.querySelector('.bd p');return s?parseFloat(getComputedStyle(s).fontSize):0;};
  const look=e=>{const c=e.cloneNode(true);c.style.cssText='';for(const q of c.querySelectorAll('[data-rp],[data-pp],[data-ep]'))for(const k of['rp','pp','ep'])q.removeAttribute('data-'+k);return c.innerHTML.replace(/(linearGradient|radialGradient|pattern|clipPath) id="[^"]*"|url\([^)]*\)/g,'');};
  for(const b of LB){const a=M.get(b);if(!a){an(b,[{opacity:0},{opacity:1}],{duration:dur*.5,delay:dur*.5});continue;}const p=a._x,q=b._x,dx=p.x+p.w/2-q.x-q.w/2,dy=p.y+p.h/2-q.y-q.h/2;let dr=(p.rot||0)-(q.rot||0);dr=((dr+180)%360+360)%360-180;const sx=q.w>.5?p.w/q.w:1,sy=q.h>.5?p.h/q.h:1,eq=Math.abs(p.w-q.w)<.5&&Math.abs(p.h-q.h)<.5;const same=a._wa&&b._wa&&b.classList.contains('nf')&&a._wk===b._wk||eq&&!b.querySelector('canvas')&&look(a)===look(b);
    const move=(e,from,to)=>{const T=(x,y,r)=>({translate:`${x}px ${y}px`,rotate:r+'deg'});if(dx||dy||dr)an(e,from?[T(dx,dy,dr),T(0,0,0)]:[T(0,0,0),T(-dx,-dy,-dr)]);};
    move(b,1);/* 形狀、圖片跟著框撐；字只等比例放大，不會被拉扁 */
    const parts=(e,x,y,t2,from)=>{for(const c of e.children){if(c.classList.contains('tx')){if(!t2)continue;const k=AL(c)===AL(t2.t)?AL(c):.5,m=mid(e,c,k),z=mid(t2.e,t2.t,k),f=fs(c),g=fs(t2.t),s=f&&g?g/f:1,tx=z.x-m.x,ty=z.y-m.y;if(Math.abs(s-1)<.003&&Math.abs(tx)<.3&&Math.abs(ty)<.3)continue;const bd=c.firstChild;bd.style.transformOrigin=`${k*100}% 50%`;const K=[{translate:`${tx}px ${ty}px`,scale:String(s)},{translate:'0px 0px',scale:'1'}];an(bd,from?K:K.slice().reverse());}else if(Math.abs(x-1)>.002||Math.abs(y-1)>.002){c.style.transformOrigin=c.classList.contains('o')?`${q.w/2-c._x.x}px ${q.h/2-c._x.y}px`:'50% 50%';an(c,from?[{scale:`${x} ${y}`},{scale:'1 1'}]:[{scale:'1 1'},{scale:`${x} ${y}`}]);}}};
    parts(b,sx,sy,b._t&&a._t?{e:a,t:a._t}:null,true);
    if(!same){/* 樣子不一樣：舊的墊在下面，新的慢慢蓋過去 */const c=ghost(a,b);c._x=p;c._t=a._t?c.querySelector(':scope>.tx'):null;for(const[i,k]of[...a.children].entries())if(c.children[i])c.children[i]._x=k._x;move(c,0);const P=p.w>.5?q.w/p.w:1,Q=p.h>.5?q.h/p.h:1;for(const k of c.children)if(!k.classList.contains('tx')&&(Math.abs(P-1)>.002||Math.abs(Q-1)>.002)){k.style.transformOrigin=k._x?`${p.w/2-k._x.x}px ${p.h/2-k._x.y}px`:'50% 50%';an(k,[{scale:'1 1'},{scale:`${P} ${Q}`}]);}if(c._t&&b._t){const k=AL(c._t)===AL(b._t)?AL(b._t):.5,m=mid(c,c._t,k),z=mid(b,b._t,k),f=fs(c._t),g=fs(b._t),s=f&&g?g/f:1,bd=c._t.firstChild;bd.style.transformOrigin=`${k*100}% 50%`;an(bd,[{translate:'0px 0px',scale:'1'},{translate:`${z.x-m.x}px ${z.y-m.y}px`,scale:String(s)}]);}
      /* 字換了才淡出；有底色的舊的先墊著，才不會中間變透明 */const dt=txt(a)!==txt(b),nf=dt&&a.classList.contains('nf')&&b.classList.contains('nf'),out=[{opacity:1},{opacity:0,offset:.6},{opacity:0}];an(b,[{opacity:0},{opacity:1,offset:.6},{opacity:1}]);an(c,nf?out:[{opacity:1},{opacity:1,offset:.6},{opacity:0}]);if(dt&&!nf&&c._t)an(c._t,out);}}
  /* 下面那張只留背景 */A._l.style.visibility='hidden';for(const q of A._l.querySelectorAll('*'))if(q.style.visibility==='visible')q.style.visibility='';
  const clean=()=>{for(const c of add)c.remove();add.length=0;};if(R[0]){const f=R[0];f.addEventListener('finish',()=>setTimeout(clean,60));f.addEventListener('cancel',clean);}setTimeout(clean,dur+400);return R;}
return{read,draw,warpOf,warp,fmt,styOf,wpOf,STY,isArt,morph,pair,col};
})();
