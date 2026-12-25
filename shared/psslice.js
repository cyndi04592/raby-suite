'use strict';
/* v592 修圖：切片（長圖、商品頁、電子報切成一張張）。window.psSlice
   S.doc.slices＝[{id,x,y,w,h,name,url,alt}]（文件座標、整數；換陣列，不要直接改，復原才不會壞）。沒框到的地方自動補成灰色編號的切片。
   切片可以重疊，後面畫的蓋在上面：tiles() 把整張照所有切線分成格子、每格歸最上面那個切片，再併成長方形，所以匯出的圖一定剛好拼滿整張。
   裁切、改尺寸、轉向時 move() 跟著搬（ps.js 的 reframe、applyCrop、scaleDoc、canvasTurn 有呼叫）。 */
window.psSlice=(function(){
  let pick=null;/* 選到的切片 id */
  const all=()=>S.doc.slices||[],one=()=>all().find(s=>s.id===pick)||null,W=()=>S.doc.w,H=()=>S.doc.h;
  const set=(L,lab)=>{S.doc={...S.doc,slices:L};S._lbl=lab;dirtyView=true;};
  const nid=()=>Math.max(0,...all().map(s=>s.id))+1;
  const clip=r=>{const x=clamp(Math.round(r.x),0,W()-1),y=clamp(Math.round(r.y),0,H()-1),x1=clamp(Math.round(r.x+r.w),x+1,W()),y1=clamp(Math.round(r.y+r.h),y+1,H());return{x,y,w:x1-x,h:y1-y};};
  /* 整份座標變了：f(x,y) 回傳新的點 */
  function move(d,f){if(!d.slices||!d.slices.length)return d;const L=[];for(const s of d.slices){const a=f(s.x,s.y),b=f(s.x+s.w,s.y+s.h),x=Math.max(0,Math.round(Math.min(a[0],b[0]))),y=Math.max(0,Math.round(Math.min(a[1],b[1]))),x1=Math.min(d.w,Math.round(Math.max(a[0],b[0]))),y1=Math.min(d.h,Math.round(Math.max(a[1],b[1])));if(x1-x>0&&y1-y>0)L.push({...s,x,y,w:x1-x,h:y1-y});}return{...d,slices:L};}

  /* 整張分成不重疊、剛好拼滿的長方形；由上到下、左到右編號 */
  let tc=null;
  function tiles(){const L=all(),w=W(),h=H();if(tc&&tc.L===L&&tc.w===w&&tc.h===h)return tc.r;const xs=[...new Set([0,w,...L.flatMap(s=>[s.x,s.x+s.w])])].filter(v=>v>=0&&v<=w).sort((a,b)=>a-b),ys=[...new Set([0,h,...L.flatMap(s=>[s.y,s.y+s.h])])].filter(v=>v>=0&&v<=h).sort((a,b)=>a-b),nx=xs.length-1,ny=ys.length-1;
    const own=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let o=0;for(let k=L.length-1;k>=0;k--){const s=L[k];if(s.x<=xs[i]&&s.y<=ys[j]&&s.x+s.w>=xs[i+1]&&s.y+s.h>=ys[j+1]){o=s.id;break;}}own.push(o);}
    const used=new Uint8Array(nx*ny),r=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=j*nx+i;if(used[k])continue;let a=i+1;while(a<nx&&!used[j*nx+a]&&own[j*nx+a]===own[k])a++;let b=j+1;grow:while(b<ny){/* 自動補的：下一排左右更寬就不往下長，留給那一排自己一整條 */if(!own[k]&&(i>0&&!own[b*nx+i-1]&&!used[b*nx+i-1]||a<nx&&!own[b*nx+a]&&!used[b*nx+a]))break;for(let q=i;q<a;q++)if(used[b*nx+q]||own[b*nx+q]!==own[k])break grow;b++;}
        for(let v=j;v<b;v++)for(let q=i;q<a;q++)used[v*nx+q]=1;r.push({x:xs[i],y:ys[j],w:xs[a]-xs[i],h:ys[b]-ys[j],s:own[k]?L.find(s=>s.id===own[k]):null,ci:i,cj:j,cs:a-i,rs:b-j});}
    r.sort((p,q)=>p.y-q.y||p.x-q.x).forEach((t,i)=>t.n=i+1);tc={L,w,h,r,xs,ys};return r;}

  /* ---- 切法 ---- */
  function grid(cols,rows){cols=clamp(Math.round(+cols)||1,1,50);rows=clamp(Math.round(+rows)||1,1,200);const L=[],base=one(),R=base||{x:0,y:0,w:W(),h:H()};if(cols>R.w||rows>R.h)throw new Error('切太多份了');let id=nid();for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const x=Math.round(R.w*i/cols),y=Math.round(R.h*j/rows);L.push({id:id++,x:R.x+x,y:R.y+y,w:Math.round(R.w*(i+1)/cols)-x,h:Math.round(R.h*(j+1)/rows)-y});}
    set(base?all().flatMap(s=>s===base?L:[s]):L,'平均切成 '+L.length+' 片');pick=null;return L.length;}
  function byLines(X,Y,lab){const xs=[0,...[...new Set(X.map(Math.round))].filter(v=>v>0&&v<W()).sort((a,b)=>a-b),W()],ys=[0,...[...new Set(Y.map(Math.round))].filter(v=>v>0&&v<H()).sort((a,b)=>a-b),H()],L=[];let id=nid();for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++)L.push({id:id++,x:xs[i],y:ys[j],w:xs[i+1]-xs[i],h:ys[j+1]-ys[j]});set(L,lab);pick=null;return L.length;}
  function byGuides(){const g=S.doc.guides||[];if(!g.length)throw new Error('還沒有參考線。從左邊或上面的尺標拖出來（Ctrl+R 顯示尺標）');return byLines(g.filter(q=>q.o==='v').map(q=>q.p),g.filter(q=>q.o==='h').map(q=>q.p),'照參考線切');}
  /* 每一橫排有多「忙」：左右差很多（有字、有圖）或跟下一排差很多（切下去會切到東西的邊）就高 */
  function busy(){const k=Math.min(1,420/W(),6000/H()),w=Math.max(1,Math.round(W()*k)),h=Math.max(2,Math.round(H()*k)),cv=mk(w,h);renderDoc(cv,k);cache.clear();const d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,B=new Float32Array(h),E=new Uint8Array(h),F=new Float32Array(h),lum=(i)=>{const a=d[i+3]/255;return(d[i]*.3+d[i+1]*.59+d[i+2]*.11)*a+255*(1-a);};
    for(let y=0;y<h;y++){let s=0;for(let x=1;x<w;x++){const v=Math.abs(lum((y*w+x)*4)-lum((y*w+x-1)*4));if(v>3)s+=v;}let t=0;if(y+1<h)for(let x=0;x<w;x++){const v=Math.abs(lum((y*w+x)*4)-lum(((y+1)*w+x)*4));if(v>6)t+=v;}B[y]=(s+t*.5)/w;E[y]=t/w>5?1:0;F[y]=s/w;}cv.width=cv.height=1;/* 兩邊都是整片乾淨的底、顏色換了＝段落交界，最適合切 */for(let y=2;y<h-3;y++)if(E[y]&&Math.max(F[y-2],F[y-1],F[y+2],F[y+3])<.6&&F[y]<2&&F[y+1]<2)B[y]=-1;return{B,k,h};}
  /* 交界要切得剛剛好：用原尺寸看附近幾排，找差最多的那一排 */
  function edge(y,k){const r=Math.ceil(3/k)+2,y0=clamp(Math.round(y)-r,0,H()-3),n=Math.min(H()-y0,r*2+2),cv=mk(Math.min(W(),4000),n);cv.__ox=0;cv.__oy=y0;renderDoc(cv,1);cache.clear();const w=cv.width,d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,n).data;let bv=-1,b=r;const st=Math.max(1,w>>8)*4;for(let v=0;v+1<n;v++){let t=0;for(let x=0;x<w*4;x+=st)for(let c=0;c<3;c++)t+=Math.abs(d[v*w*4+x+c]-d[(v+1)*w*4+x+c]);if(t>bv){bv=t;b=v;}}return y0+b+1;}
  function tall(max,smart){max=Math.round(+max);if(!(max>=50))throw new Error('每張最高要 50 像素以上');const Y=[];let hard=0;if(H()<=max)throw new Error('整張只有 '+H()+' 像素高，不用切');
    const q=smart===false?null:busy();let y=0;while(H()-y>max){let c=y+max;if(q){const lo=Math.max(y+Math.round(max*.5),y+20);let bv=1e9,b=c;/* 連續一段空白就切在那段中間 */for(let v=Math.floor(c*q.k)-1;v>=Math.ceil(lo*q.k);v--){let s=0;if(q.B[v]<0)s=-1;else for(let i=-3;i<=3;i++)s=Math.max(s,q.B[clamp(v+i,0,q.h-1)]);s+=(c*q.k-v)/((c-lo)*q.k)*.25;if(s<bv){bv=s;b=v;}}
          if(q.B[b]<0)c=Math.min(c,edge((b+1)/q.k,q.k));else if(bv<4)c=Math.min(c,Math.round((b+.5)/q.k));else hard++;}
        if(H()-c<20)c=H()-20;Y.push(c);y=c;}
    const n=byLines([],Y,'長圖切成 '+(Y.length+1)+' 張');return{n,hard};}
  function byLayers(){const L=[];let id=nid();for(const l of S.layers){if(!l.visible||!boxy(l)||hiddenByGroup(l)||l.locked)continue;const q=lBox(l);if(!q||q.x>=W()||q.y>=H()||q.x+q.w<=0||q.y+q.h<=0)continue;const r=clip(q);if(r.w>=W()&&r.h>=H())continue;L.push({id:id++,...r,name:l.name});}if(!L.length)throw new Error('沒有可以切的圖層（滿版的、鎖住的不算）');set(L,'照圖層切');pick=null;return L.length;}

  /* ---- 畫 ---- */
  const HP=[[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5]];
  const nm=t=>t.s&&t.s.name||'';
  function draw(c){if(S.tool!=='slice')return;const T=tiles(),z=S.zoom,P=one();c.save();c.textBaseline='middle';c.font='600 11px system-ui,sans-serif';
    for(const t of T){const a=toScr(t),w=t.w*z,h=t.h*z;c.strokeStyle='#0008';c.lineWidth=3;c.strokeRect(a.x,a.y,w,h);c.strokeStyle=t.s?'#38a3ff':'#9aa0ad';c.lineWidth=1;c.strokeRect(a.x+.5,a.y+.5,w-1,h-1);if(w>24&&h>16){const s=String(t.n).padStart(2,'0')+(nm(t)&&w>90?' '+nm(t).slice(0,14):''),tw=Math.min(w,c.measureText(s).width+10);c.fillStyle=t.s?'#1c7ed6':'#5b606c';c.fillRect(a.x,a.y,tw,16);c.fillStyle='#fff';c.fillText(s,a.x+5,a.y+8.5,Math.max(4,tw-8));}}
    const box=(r,on)=>{const a=toScr(r);c.strokeStyle='#ffb020';c.lineWidth=2;c.strokeRect(a.x,a.y,r.w*z,r.h*z);if(on){c.fillStyle='#fff';c.lineWidth=1.5;for(const[u,v]of HP){c.beginPath();c.rect(a.x+r.w*z*u-4,a.y+r.h*z*v-4,8,8);c.fill();c.stroke();}}};
    if(D&&D.r)box(D.r,false);else if(P)box(P,true);c.restore();}

  /* ---- 滑鼠：空的地方拖＝切一塊，點切片＝選，拖＝搬，拉邊＝改大小；Ctrl 拖＝在切片裡面再切 ---- */
  let D=null;
  const doc=e=>{const r=view.getBoundingClientRect();return{x:(e.clientX-r.left-S.panX)/S.zoom,y:(e.clientY-r.top-S.panY)/S.zoom};};
  const hnd=(p)=>{const s=one();if(!s)return null;const t=(window.rabyTch?18:8)/S.zoom;return HP.find(([u,v])=>Math.abs(p.x-s.x-s.w*u)<t&&Math.abs(p.y-s.y-s.h*v)<t)||null;};
  const at=p=>{const L=all();for(let i=L.length-1;i>=0;i--){const s=L[i];if(p.x>=s.x&&p.y>=s.y&&p.x<s.x+s.w&&p.y<s.y+s.h)return s;}return null;};
  function lines(skip){const xs=[0,W()/2,W()],ys=[0,H()/2,H()];for(const s of all())if(s.id!==skip){xs.push(s.x,s.x+s.w);ys.push(s.y,s.y+s.h);}for(const g of S.doc.guides||[])(g.o==='v'?xs:ys).push(g.p);for(const l of S.layers){if(!l.visible||!boxy(l)||hiddenByGroup(l))continue;const q=lBox(l);if(q){xs.push(q.x,q.x+q.w);ys.push(q.y,q.y+q.h);}}return{xs,ys};}
  const sn=(v,A,off)=>{if(off)return v;let b=v,d=7/S.zoom;for(const a of A){const q=Math.abs(a-v);if(q<d){d=q;b=a;}}return b;};
  function down(e){if(S.tool!=='slice'||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const ae=document.activeElement;if(ae&&ae!==document.body)ae.blur();const p=doc(e),h=!e.ctrlKey&&!e.metaKey&&hnd(p),s=h?one():at(p),mod=e.ctrlKey||e.metaKey;
    if(h)D={m:'size',h,s,G:lines(s.id)};else if(s&&!mod){if(pick!==s.id){pick=s.id;buildProps();dirtyView=true;}D={m:'move',s,p,G:lines(s.id)};}else D={m:'new',p,G:lines()};
    D.sx=e.clientX;D.sy=e.clientY;try{view.setPointerCapture(e.pointerId);}catch(x){}}
  function drag(e){if(!D)return false;const p=doc(e),G=D.G,off=e.altKey;if(!D.on&&Math.hypot(e.clientX-D.sx,e.clientY-D.sy)<4)return true;D.on=true;
    if(D.m==='new'){const a={x:sn(D.p.x,G.xs,off),y:sn(D.p.y,G.ys,off)};let x=sn(p.x,G.xs,off),y=sn(p.y,G.ys,off);if(e.shiftKey){const m=Math.max(Math.abs(p.x-a.x),Math.abs(p.y-a.y));x=a.x+Math.sign(p.x-a.x||1)*m;y=a.y+Math.sign(p.y-a.y||1)*m;}D.r=clip({x:Math.min(a.x,x),y:Math.min(a.y,y),w:Math.abs(x-a.x),h:Math.abs(y-a.y)});}
    else if(D.m==='move'){let dx=p.x-D.p.x,dy=p.y-D.p.y;if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}const s=D.s,f=(v,w,A)=>{const a=sn(v,A,off);if(a!==v)return a;const b=sn(v+w,A,off);return b!==v+w?b-w:v;};D.r={x:Math.round(clamp(f(s.x+dx,s.w,G.xs),0,W()-s.w)),y:Math.round(clamp(f(s.y+dy,s.h,G.ys),0,H()-s.h)),w:s.w,h:s.h};}
    else{const s=D.s,[u,v]=D.h;let x0=s.x,y0=s.y,x1=s.x+s.w,y1=s.y+s.h;const x=clamp(Math.round(sn(p.x,G.xs,off)),0,W()),y=clamp(Math.round(sn(p.y,G.ys,off)),0,H());if(u===0)x0=Math.min(x,x1-1);if(u===1)x1=Math.max(x,x0+1);if(v===0)y0=Math.min(y,y1-1);if(v===1)y1=Math.max(y,y0+1);D.r={x:x0,y:y0,w:x1-x0,h:y1-y0};}
    if($('#sHint'))$('#sHint').textContent='切片 '+D.r.w+' × '+D.r.h;dirtyView=true;return true;}
  function up(){if(!D)return;const d=D;D=null;dirtyView=true;if(!d.on||!d.r){if(d.m==='new'&&pick!=null){pick=null;buildProps();}return;}
    if(d.m==='new'){if(d.r.w<3||d.r.h<3)return;const n={id:nid(),...d.r};set([...all(),n],'新增切片');pick=n.id;}else set(all().map(s=>s.id===d.s.id?{...s,...d.r}:s),d.m==='move'?'移動切片':'改切片大小');commit();buildProps();}
  const cursor=e=>{const p=doc(e),h=hnd(p);view.style.cursor=h?(h[0]===.5?'ns':h[1]===.5?'ew':h[0]===h[1]?'nwse':'nesw')+'-resize':at(p)&&!e.ctrlKey&&!e.metaKey?'move':'crosshair';};
  function del(){const s=one();if(!s)return false;set(all().filter(q=>q!==s),'刪除切片');pick=null;commit();buildProps();return true;}

  /* ---- 匯出 ---- */
  const MIME={jpg:'image/jpeg',png:'image/png',webp:'image/webp'},safe=s=>String(s||'').replace(/[\\/:*?"<>|#%&\s]+/g,'_').replace(/^[_.]+|[_.]+$/g,'').slice(0,60),h5=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const link=u=>{u=String(u||'').trim();if(!u)return'';if(/^(https?:|mailto:|tel:)/i.test(u))return u;if(/^[a-z][a-z0-9+.-]*:/i.test(u))return'';return'https://'+u.replace(/^\/+/,'');};
  function names(T,base,ext){const used={},pad=Math.max(2,String(T.length).length);return T.map(t=>{let n=safe(t.s&&t.s.name)||base+'-'+String(t.n).padStart(pad,'0');const k=n.toLowerCase();used[k]=(used[k]||0)+1;if(used[k]>1)n+='-'+used[k];return n+'.'+ext;});}
  /* 用表格拼回整張：電子報（信箱）只認得這種寫法 */
  function html(T,F,title){tiles();const w=W(),{xs,ys}=tc,row=[];const nx=xs.length-1,ny=ys.length-1;for(let j=0;j<ny;j++)row.push(T.map((t,i)=>[t,i]).filter(([t])=>t.cj===j).sort((a,b)=>a[0].ci-b[0].ci));
    const cell=([t,i])=>{const u=link(t.s&&t.s.url),im='<img src="images/'+encodeURIComponent(F[i])+'" width="'+t.w+'" height="'+t.h+'" alt="'+h5(t.s&&t.s.alt)+'" border="0" style="display:block;border:0">';return'<td'+(t.cs>1?' colspan="'+t.cs+'"':'')+(t.rs>1?' rowspan="'+t.rs+'"':'')+' width="'+t.w+'" height="'+t.h+'" style="padding:0;line-height:0;font-size:0">'+(u?'<a href="'+h5(u)+'" target="_blank" rel="noopener">'+im+'</a>':im)+'</td>';};
    return'<!DOCTYPE html>\n<html lang="zh-Hant">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>'+h5(title)+'</title>\n</head>\n<body style="margin:0">\n<table width="'+w+'" border="0" cellpadding="0" cellspacing="0" align="center" style="border-collapse:collapse;margin:0 auto">\n'+(nx>1&&T.some(t=>t.cs>1)?'<tr style="height:0">'+xs.slice(1).map((x,i)=>'<td width="'+(x-xs[i])+'" style="padding:0;height:0;line-height:0;font-size:0"></td>').join('')+'</tr>\n':'')+row.map(r=>'<tr>'+r.map(cell).join('')+'</tr>').join('\n')+'\n</table>\n</body>\n</html>\n';}
  async function save(o){o=o||{};const f=String(o.format||'jpg').toLowerCase().replace('jpeg','jpg');if(!MIME[f])throw new Error('format 要 jpg、png、webp');const k=clamp(+o.scale||1,.1,4)*outK(),q=clamp((+o.quality||90)/100,.3,1);let T=tiles();if(!all().length)throw new Error('還沒有切片');if(o.only)T=T.filter(t=>t.s);if(o.which==='selected'){if(!one())throw new Error('先點選一個切片');T=T.filter(t=>t.s===one());}
    const base=safe(o.name||$('#eName')&&$('#eName').value)||'切片',F=names(T,base,f),files=[];if(o.html&&T.length!==tiles().length)throw new Error('要做網頁檔就要整張都匯出');
    for(const t of T)if(t.w*k*t.h*k>1.6e8||t.w*k>16000||t.h*k>16000)throw new Error('第 '+t.n+' 片放大後太大，請再切小一點或用小一點的倍率');
    try{for(let i=0;i<T.length;i++){const t=T[i],x=Math.round(t.x*k),y=Math.round(t.y*k),cv=psPrint.tile(k,x,y,Math.max(1,Math.round((t.x+t.w)*k)-x),Math.max(1,Math.round((t.y+t.h)*k)-y),f==='jpg'),b=await new Promise(r=>cv.toBlob(r,MIME[f],q));if(!b)throw new Error('第 '+t.n+' 片做不出來，可能太大');files.push({name:(o.html?'images/':'')+F[i],blob:b,w:cv.width,h:cv.height,n:t.n});cv.width=cv.height=1;if(o.onProgress)o.onProgress(i+1,T.length);await new Promise(r=>setTimeout(r,0));}}
    finally{cache.clear();dirty();}
    if(o.html)files.unshift({name:base+'.html',blob:new Blob([html(T,F,o.name||base)],{type:'text/html'})});
    if(o.noDownload)return files;if(files.length===1)download(files[0].blob,files[0].name);else download(await rabyZip(files.map(f=>({name:f.name,blob:f.blob}))),base+'-切片.zip');toast('已匯出 '+T.length+' 張'+(files.length>1?'，打包成一個 ZIP（'+(o.html?'打開裡面的網頁檔就是拼好的樣子':'照編號由上到下')+'）':''));return files;}
  const MEM=()=>{try{return{format:'jpg',quality:90,scale:1,html:false,only:false,...JSON.parse(localStorage.getItem('raby-ps-slice')||'{}')};}catch(e){return{format:'jpg',quality:90,scale:1};}};
  function saveUI(){if(!all().length)return toast('還沒有切片：在畫面上拖一塊，或用右邊的「長圖自動切」');const m=MEM(),d=document.createElement('dialog');d.className='rabyDlg';d.id='dSlice';const T=tiles(),nA=T.filter(t=>!t.s).length;
    d.innerHTML='<h3 style="margin:0 0 10px">匯出切片</h3><div style="display:grid;grid-template-columns:auto 1fr;gap:9px 14px;align-items:center;min-width:330px"><span>檔名</span><input class="n"><span>格式</span><select class="f"><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select><span class="ql">畫質</span><span class="qr" style="display:flex;gap:8px;align-items:center"><input class="q" type="range" min="40" max="100" style="flex:1"><b class="qv"></b></span><span>大小</span><select class="s"><option value="1">原尺寸</option><option value="2">2 倍</option><option value="0.5">一半</option></select></div><label class="ol" style="display:flex;gap:8px;margin-top:12px"><input type="checkbox" class="o"><span>只要我框的，灰色自動補的 '+nA+' 片不要</span></label><label style="display:flex;gap:8px;margin-top:8px"><input type="checkbox" class="h"><span>附網頁檔（拼好的整張，電子報、網站用，連結點得到）</span></label><p class="c" style="margin:10px 0 0;color:var(--mut);font-size:13px"></p><div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button type="button" class="x">取消</button><button type="button" class="pri ok">匯出</button></div>';
    const g=s=>d.querySelector(s);g('.n').value=$('#eName')&&$('#eName').value||'切片';g('.f').value=m.format;g('.q').value=m.quality;g('.s').value=String(m.scale);if(!g('.s').value)g('.s').value='1';g('.h').checked=!!m.html;g('.o').checked=!!m.only&&!m.html;g('.ol').style.display=nA?'flex':'none';
    const up=()=>{const j=g('.f').value!=='png';g('.ql').style.display=j?'':'none';g('.qr').style.display=j?'flex':'none';g('.qv').textContent=g('.q').value;g('.o').disabled=g('.h').checked;const L=T.filter(t=>t.s||g('.h').checked||!g('.o').checked);g('.c').textContent='會有 '+L.length+' 張圖，最大的 '+Math.round(Math.max(...L.map(t=>t.w))*g('.s').value*outK())+' × '+Math.round(Math.max(...L.map(t=>t.h))*g('.s').value*outK());};d.oninput=d.onchange=up;up();
    g('.x').onclick=()=>d.close();g('.ok').onclick=async()=>{const o={format:g('.f').value,quality:+g('.q').value,scale:+g('.s').value,html:g('.h').checked,only:g('.o').checked&&!g('.h').checked};try{localStorage.setItem('raby-ps-slice',JSON.stringify(o));}catch(e){}g('.ok').disabled=true;try{await save({...o,name:g('.n').value,onProgress:(i,n)=>g('.ok').textContent=i+' / '+n});d.close();}catch(e){toast(e.message);g('.ok').disabled=false;g('.ok').textContent='匯出';}};d.onclose=()=>d.remove();document.body.append(d);d.showModal();}

  /* ---- 右邊面板 ---- */
  const go=f=>{try{const r=f();commit();buildProps();return r;}catch(e){toast(e.message);}};
  const num=(v,lab,f,w)=>{const i=el('input');i.type='number';i.value=v;i.setAttribute('aria-label',lab);if(w)i.style.width=w;if(f)i.onchange=()=>f(+i.value);return i;};
  let maxH=1500,smart=true;
  function props(P){const s=one(),T=tiles();
    P.append(el('h4','',s?'選到的切片':'切片'));
    if(s){const tx=(k,ph)=>{const i=el('input');i.value=s[k]||'';i.placeholder=ph;i.onchange=()=>go(()=>set(all().map(q=>q.id===s.id?{...q,[k]:i.value.trim()||undefined}:q),'改切片'));return i;},n=k=>num(s[k],k,v=>go(()=>set(all().map(q=>q.id===s.id?{...q,...clip({...q,[k]:v})}:q),'改切片')));P.append(uiRow('名稱',tx('name','當檔名，不填＝用編號')),uiRow('連結',tx('url','點了去哪裡（網頁檔用）')),uiRow('替代文字',tx('alt','圖看不到時顯示的字')),uiRow('位置',n('x'),n('y')),uiRow('寬 / 高',n('w'),n('h')));const q=el('div','btns');q.append(uiBtn('刪掉這片',del));P.append(q);}
    else{const t=el('p','',all().length?'共 '+T.length+' 片。藍色是你切的，灰色是自動補滿的。點一片可以取名、加連結。':'在畫面上拖一塊就是一片，或用上面的自動切。');t.style.cssText='color:var(--mut);font-size:13px;margin:4px 0 10px';P.append(t);}
    P.append(el('h4','','長圖自動切'));const a=num(maxH,'每張最高',v=>{maxH=v;});a.min=50;P.append(uiRow('每張最高',a,el('span','','像素')));const l=el('label','chk'),ck=el('input');ck.type='checkbox';ck.checked=smart;ck.onchange=()=>{smart=ck.checked;};l.append(ck,document.createTextNode(' 避開字和圖，切在空白的地方'));l.style.cssText='display:flex;gap:7px;align-items:center;margin:6px 0';P.append(l);
    const b=el('div','btns');b.append(uiBtn('自動切',()=>{maxH=+a.value||maxH;const r=go(()=>tall(maxH,smart));if(r)toast('切成 '+r.n+' 張'+(r.hard?'。有 '+r.hard+' 刀附近都是字或圖，看一下要不要自己拉':''));}));P.append(b);
    P.append(el('h4','','其他切法'));const c=num(2,'幾欄',null,'58px'),r=num(3,'幾列',null,'58px');c.min=r.min=1;P.append(uiRow('幾份',c,el('span','','欄'),r,el('span','','列'),uiBtn('平均切',()=>go(()=>grid(c.value,r.value)),s?'把選到的這片再平均切':'整張平均切')));
    const b2=el('div','btns');b2.append(uiBtn('照參考線',()=>go(byGuides)),uiBtn('照圖層',()=>go(byLayers),'每個圖層的範圍切一片'));P.append(b2);
    if(all().length){const q=el('div','btns'),x=uiBtn('匯出切片…',saveUI);x.classList.add('pri');q.append(x,uiBtn('全部清掉',()=>go(()=>{set([],'清掉切片');pick=null;})));P.append(q);}
    refreshProps();}

  function init(){const tip='切片（Shift+C 切換）',hint='拖曳切一塊；點切片可以搬、拉邊；Ctrl 拖＝在切片裡再切；Delete 刪掉。右邊可以自動切長圖',ic='<path d="M3 17 L14 6 a2 2 0 0 1 3 3 L9 13"/><path d="M3 3v5M3 3h5M12 17h5v-4" stroke-dasharray="2 2"/>';
    TOOLS.push(['slice','',tip]);ICON.slice=ic;LABEL.slice='切片';if(typeof HINTS!=='undefined')HINTS.slice=hint;
    const A=$('#tools button[data-t="pcrop"]')||$('#tools button[data-t="crop"]');if(A){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>切片</span>';b.dataset.t='slice';b.title=tip+'：'+hint;b.onclick=()=>setTool('slice');A.after(b);}
    const _st=setTool;setTool=function(t){const was=S.tool,r=_st.apply(this,arguments);if((t==='slice')!==(was==='slice')){pick=null;buildProps();dirtyView=true;}if(t==='slice'&&$('#sHint'))$('#sHint').textContent=hint;return r;};
    const _bp=buildProps;buildProps=function(){if(S.tool!=='slice')return _bp.apply(this,arguments);const P=$('#props');P.textContent='';upd=[];if(pick!=null&&!one())pick=null;props(P);};
    view.addEventListener('pointerdown',down,true);view.addEventListener('pointermove',e=>{if(S.tool!=='slice')return;if(drag(e)){e.stopImmediatePropagation();return;}if(!e.buttons&&!spaceDown)cursor(e);},true);addEventListener('pointerup',up,true);addEventListener('pointercancel',()=>{D=null;dirtyView=true;},true);
    view.addEventListener('dblclick',e=>{if(S.tool!=='slice')return;e.preventDefault();e.stopImmediatePropagation();const i=$('#props input[placeholder^="當檔名"]');if(i){i.focus();i.select();}},true);
    addEventListener('psdoc',()=>{pick=null;});
    /* 上面的選項列：最常用的放外面 */const opt=$('#opt'),bar=el('span');if(opt){bar.id='slOpt';bar.style.cssText='display:none;gap:8px;align-items:center';const x=uiBtn('匯出切片…',saveUI),c=uiBtn('全部清掉',()=>go(()=>{set([],'清掉切片');pick=null;})),t=el('span');x.classList.add('pri');t.style.cssText='color:var(--mut);font-size:12px';bar.append(x,c,t);opt.append(bar);
      let was='';setInterval(()=>{const on=S.tool==='slice',n=on?all().length:0,k=on+'|'+n+'|'+(on&&n?tiles().length:0);if(k===was)return;was=k;bar.style.display=on?'inline-flex':'none';x.disabled=c.disabled=!n;t.textContent=n?'共 '+tiles().length+' 片':'在畫面上拖一塊，或用右邊的自動切';},150);}
    const V=()=>({count:tiles().length,slices:tiles().map(t=>({n:t.n,x:t.x,y:t.y,w:t.w,h:t.h,name:t.s&&t.s.name||undefined,auto:!t.s||undefined,id:t.s?t.s.id:undefined}))});
    reg('slice.add','切一塊（切片：匯出時存成一張）','x, y, w, h（像素）, name, url（連結）, alt',a=>{if(!(+a.w>0&&+a.h>0))throw new Error('要給 w、h');const n={id:nid(),...clip({x:+a.x||0,y:+a.y||0,w:+a.w,h:+a.h})};for(const k of['name','url','alt'])if(a[k])n[k]=String(a[k]).slice(0,500);set([...all(),n],'新增切片');return{id:n.id,...V()};});
    reg('slice.set','改切片','id, x, y, w, h, name, url, alt',a=>{const s=all().find(q=>q.id===+a.id);if(!s)throw new Error('沒有這個切片');const o={...s,...clip({x:a.x??s.x,y:a.y??s.y,w:a.w??s.w,h:a.h??s.h})};for(const k of['name','url','alt'])if(a[k]!=null)o[k]=String(a[k]).slice(0,500)||undefined;set(all().map(q=>q===s?o:q),'改切片');return V();});
    reg('slice.auto','自動切：長圖照高度切（避開字和圖）、平均切、照參考線、照圖層','maxHeight（每張最高幾像素）, smart（預設 true＝找空白的地方切）；或 cols, rows；或 by（guides／layers）',a=>{if(a.by==='guides')byGuides();else if(a.by==='layers')byLayers();else if(a.maxHeight){const r=tall(a.maxHeight,a.smart);return{hard:r.hard,...V()};}else if(a.cols||a.rows){pick=null;grid(a.cols||1,a.rows||1);}else throw new Error('要給 maxHeight、cols／rows 或 by');return V();});
    reg('slice.clear','清掉切片','id（不給＝全部）',a=>{set(a.id!=null?all().filter(q=>q.id!==+a.id):[],'清掉切片');pick=null;return V();});
    reg('slice.list','列出切片（含自動補滿的）','',()=>({nocommit:true,result:V()}));
    reg('slice.export','匯出切片（好幾張會包成 ZIP）','format（jpg、png、webp）, quality（40-100）, scale, html（true＝附拼好的網頁檔）, only（true＝不要自動補的）, name, noDownload',async a=>{const r=await save(a);return{nocommit:true,result:r.map(f=>({name:f.name,w:f.w,h:f.h,size:f.blob.size,...(a.noDownload?{blob:f.blob}:{})}))};});
  }
  /* 比 ps.js 先聽，切片工具時 Delete、方向鍵、Esc 管的是切片 */
  addEventListener('keydown',e=>{const t=e.target;if(typeof S==='undefined'||t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))||document.querySelector('dialog[open]'))return;const go=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(S.tool==='pcrop'&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='c'){go();setTool('slice');return;}if(S.tool!=='slice')return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='c'){go();setTool('crop');return;}
    if(e.key==='Delete'||e.key==='Backspace'){go();if(!del())toast('先點選一個切片');}else if(e.key==='Escape'){go();if(D){D=null;dirtyView=true;}else if(pick!=null){pick=null;buildProps();dirtyView=true;}}
    else if(/^Arrow/.test(e.key)&&one()&&!e.ctrlKey&&!e.metaKey){go();const s=one(),n=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0,dy=e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0,x=clamp(s.x+dx,0,W()-s.w),y=clamp(s.y+dy,0,H()-s.h);if(x!==s.x||y!==s.y){set(all().map(q=>q===s?{...q,x,y}:q),'移動切片');commit();buildProps();}}},true);
  return{init,draw,move,tiles,save,saveUI,tall,grid,all,get pick(){return pick;},set pick(v){pick=v;buildProps();}};
})();
