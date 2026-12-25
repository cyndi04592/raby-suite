/* SVG 轉 PDF（v44，自己寫的，不用套件）：rabySvgPdf.make(svg文字,{dpi}) → Promise<Blob>
   - 形狀（path、rect、circle、ellipse、line、polyline、polygon）用「向量」寫進 PDF：純色填色、外框、透明度、虛線、端點樣式都照原本。
   - v499：花紋寫成 PDF 的花紋（一格一格、裡面照樣是向量），漸層網格和自由漸層寫成網格漸層（window.rabyMeshOf(花紋 id) 給格點）。
   - v483：漸層（含色標透明度、外框漸層）寫成 PDF 的漸層，剪裁寫成剪裁，混合模式也帶；文字用字型原本的曲線（shared/fonts.js，
     先叫過 rabyFonts.ready() 而且使用者允許讀字型才有），所以在別的向量軟體打開還是一塊一塊的形狀。
   - 做不到向量的（讀不到字型的文字、模糊陰影、不透明度遮色片）會把那一個物件轉成高解析圖片（預設 300dpi）放在原位，
     印刷看起來一樣，但不能在 PDF 裡改。回傳的 blob 有 rasterCount（幾個物件變成圖片）、outlined（幾段文字變成線條）。
   - 1 個 SVG 單位＝1 像素＝0.75pt（96dpi）；opt.ppi（或每頁 opt.ppis、出血 opt.bleeds）可改，例如名片 300＝每英寸 300 個單位，決定印出來的實際大小。 */
/* v593 特別色（燙金、刀模、白墨、指定色號）：opt.spots＝[{name 印刷廠看到的版名,c '#色碼',ov 疊印,raw 只印黑版}]，沒給就問 window.rabySpots()。
   畫面上剛好是這個色碼的填色、外框，寫成自己一個色版（Separation）；漸層、變成圖片的東西進不了特別色版，算在 blob.spotLost。 */
(function(){
  const enc=new TextEncoder();
  const hx=c=>'#'+[c.r,c.g,c.b].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
  const spotsOf=opt=>opt.spots||(window.rabySpots?window.rabySpots():[])||[];
  const pdfName=n=>'/'+[...enc.encode(n||'Spot')].map(b=>b>32&&b<127&&!/[#()<>\[\]{}\/%]/.test(String.fromCharCode(b))?String.fromCharCode(b):'#'+b.toString(16).padStart(2,'0').toUpperCase()).join('');
  const psStr=n=>'('+[...enc.encode(n||'Spot')].map(b=>b>31&&b<127&&!/[()\\]/.test(String.fromCharCode(b))?String.fromCharCode(b):'\\'+b.toString(8).padStart(3,'0')).join('')+')';
  const num=v=>{const r=Math.round(v*1000)/1000;return Object.is(r,-0)?'0':String(r);};
  const cvs=document.createElement('canvas').getContext('2d');
  function color(c){if(!c||c==='none'||c==='transparent')return null;if(/^url\(/.test(c))return'url';cvs.fillStyle='#000';cvs.fillStyle=c;const v=cvs.fillStyle;
    if(v[0]==='#')return{r:parseInt(v.slice(1,3),16)/255,g:parseInt(v.slice(3,5),16)/255,b:parseInt(v.slice(5,7),16)/255,a:1};
    const m=v.match(/rgba?\(([^)]+)\)/);if(!m)return null;const p=m[1].split(',').map(Number);return{r:p[0]/255,g:p[1]/255,b:p[2]/255,a:p[3]==null?1:p[3]};}
  /* 路徑：全部變成絕對座標的 M L C Z */
  /* 印刷四色：用 color.js 的對照表（v486，跟選色面板的「印刷約 C M Y K」同一套）；還沒載入時用簡單公式 */
  function cmykOf(c){if(window.rabyColor&&rabyColor.toCmyk)return rabyColor.toCmyk(c.r,c.g,c.b);const k=1-Math.max(c.r,c.g,c.b);if(k>=1)return[0,0,0,1];return[(1-c.r-k)/(1-k),(1-c.g-k)/(1-k),(1-c.b-k)/(1-k),k];}
  /* 弧線的兩個開關（0／1）後面常常不留空白（很多軟體存的精簡寫法 a.5.5 0 01.5-.5），先拆開再讀 */
  function arcSpace(d){if(!/[aA]/.test(d))return d;return d.replace(/([aA])([^a-df-zA-DF-Z]*)/g,(m,c,t)=>{const N=/[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/y,F=/[\s,]*([01])/y,o=[];let p=0;for(;;){const a=[];for(let k=0;k<7;k++){const r=k===3||k===4?F:N;r.lastIndex=p;const q=r.exec(t);if(!q)break;a.push(q[1]);p=r.lastIndex;}if(a.length<7)break;o.push(a.join(' '));}return c+' '+o.join(' ')+' ';});}
  function parseD(d){const t=arcSpace(d||'').match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,cx=0,cy=0,pc='';const out=[],n=()=>parseFloat(t[i++]);
    while(i<t.length){if(/[a-zA-Z]/.test(t[i]))cmd=t[i++];const rel=cmd===cmd.toLowerCase(),C=cmd.toUpperCase(),ox=rel?x:0,oy=rel?y:0;
      if(C==='M'){x=ox+n();y=oy+n();sx=x;sy=y;out.push(['M',x,y]);cmd=rel?'l':'L';}
      else if(C==='L'){x=ox+n();y=oy+n();out.push(['L',x,y]);}
      else if(C==='H'){x=ox+n();out.push(['L',x,y]);}
      else if(C==='V'){y=oy+n();out.push(['L',x,y]);}
      else if(C==='C'){const a=[ox+n(),oy+n(),ox+n(),oy+n(),ox+n(),oy+n()];out.push(['C',...a]);cx=a[2];cy=a[3];x=a[4];y=a[5];}
      else if(C==='S'){const r1=/[CS]/.test(pc)?2*x-cx:x,r2=/[CS]/.test(pc)?2*y-cy:y,a=[ox+n(),oy+n(),ox+n(),oy+n()];out.push(['C',r1,r2,...a]);cx=a[0];cy=a[1];x=a[2];y=a[3];}
      else if(C==='Q'||C==='T'){let qx,qy;if(C==='Q'){qx=ox+n();qy=oy+n();}else{qx=/[QT]/.test(pc)?2*x-cx:x;qy=/[QT]/.test(pc)?2*y-cy:y;}const ex=ox+n(),ey=oy+n();
        out.push(['C',x+2/3*(qx-x),y+2/3*(qy-y),ex+2/3*(qx-ex),ey+2/3*(qy-ey),ex,ey]);cx=qx;cy=qy;x=ex;y=ey;}
      else if(C==='A'){const rx=n(),ry=n(),rot=n(),la=n(),sw=n(),ex=ox+n(),ey=oy+n();arc(out,x,y,rx,ry,rot,la,sw,ex,ey);x=ex;y=ey;}
      else if(C==='Z'){out.push(['Z']);x=sx;y=sy;}
      else{i++;continue;}
      pc=C;}
    return out;}
  function arc(out,x1,y1,rx,ry,phi,fa,fs,x2,y2){if(!rx||!ry){out.push(['L',x2,y2]);return;}rx=Math.abs(rx);ry=Math.abs(ry);const p=phi*Math.PI/180,c=Math.cos(p),s=Math.sin(p),dx=(x1-x2)/2,dy=(y1-y2)/2,x1p=c*dx+s*dy,y1p=-s*dx+c*dy;
    let l=x1p*x1p/(rx*rx)+y1p*y1p/(ry*ry);if(l>1){rx*=Math.sqrt(l);ry*=Math.sqrt(l);}const sg=(fa!=fs)?1:-1,num2=rx*rx*ry*ry-rx*rx*y1p*y1p-ry*ry*x1p*x1p,co=sg*Math.sqrt(Math.max(0,num2/(rx*rx*y1p*y1p+ry*ry*x1p*x1p))),
      cxp=co*rx*y1p/ry,cyp=-co*ry*x1p/rx,cxx=c*cxp-s*cyp+(x1+x2)/2,cyy=s*cxp+c*cyp+(y1+y2)/2,ang=(ux,uy,vx,vy)=>Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);
    let t1=ang(1,0,(x1p-cxp)/rx,(y1p-cyp)/ry),dt=ang((x1p-cxp)/rx,(y1p-cyp)/ry,(-x1p-cxp)/rx,(-y1p-cyp)/ry);if(!fs&&dt>0)dt-=2*Math.PI;if(fs&&dt<0)dt+=2*Math.PI;
    const segs=Math.ceil(Math.abs(dt)/(Math.PI/2)),d=dt/segs,k=4/3*Math.tan(d/4),P=t=>[cxx+rx*Math.cos(t)*c-ry*Math.sin(t)*s,cyy+rx*Math.cos(t)*s+ry*Math.sin(t)*c],D=t=>[-rx*Math.sin(t)*c-ry*Math.cos(t)*s,-rx*Math.sin(t)*s+ry*Math.cos(t)*c];
    for(let i=0;i<segs;i++){const a=t1+i*d,b=a+d,pa=P(a),pb=P(b),da=D(a),db=D(b);out.push(['C',pa[0]+k*da[0],pa[1]+k*da[1],pb[0]-k*db[0],pb[1]-k*db[1],pb[0],pb[1]]);}}
  function shapeD(e){const g=k=>parseFloat(e.getAttribute(k))||0,t=e.tagName.toLowerCase();
    if(t==='path')return parseD(e.getAttribute('d'));
    if(t==='rect'){const x=g('x'),y=g('y'),w=g('width'),h=g('height');let rx=e.hasAttribute('rx')?g('rx'):g('ry'),ry=e.hasAttribute('ry')?g('ry'):rx;rx=Math.min(rx,w/2);ry=Math.min(ry,h/2);
      if(!rx||!ry)return[['M',x,y],['L',x+w,y],['L',x+w,y+h],['L',x,y+h],['Z']];const o=[['M',x+rx,y],['L',x+w-rx,y]];arc(o,x+w-rx,y,rx,ry,0,0,1,x+w,y+ry);o.push(['L',x+w,y+h-ry]);arc(o,x+w,y+h-ry,rx,ry,0,0,1,x+w-rx,y+h);o.push(['L',x+rx,y+h]);arc(o,x+rx,y+h,rx,ry,0,0,1,x,y+h-ry);o.push(['L',x,y+ry]);arc(o,x,y+ry,rx,ry,0,0,1,x+rx,y);o.push(['Z']);return o;}
    if(t==='circle'||t==='ellipse'){const cx=g('cx'),cy=g('cy'),rx=t==='circle'?g('r'):g('rx'),ry=t==='circle'?g('r'):g('ry'),o=[['M',cx+rx,cy]];arc(o,cx+rx,cy,rx,ry,0,0,1,cx-rx,cy);arc(o,cx-rx,cy,rx,ry,0,0,1,cx+rx,cy);o.push(['Z']);return o;}
    if(t==='line')return[['M',g('x1'),g('y1')],['L',g('x2'),g('y2')]];
    if(t==='polyline'||t==='polygon'){const p=(e.getAttribute('points')||'').trim().split(/[\s,]+/).map(Number),o=[];for(let i=0;i+1<p.length;i+=2)o.push([i?'L':'M',p[i],p[i+1]]);if(t==='polygon')o.push(['Z']);return o;}
    return null;}
  /* 讀 JPG 的大小、色版數、方向；只收一般的 3 色 JPG */
  function jpgInfo(u){if(u[0]!==0xFF||u[1]!==0xD8)return null;let p=2,w=0,h=0;while(p+9<u.length){if(u[p]!==0xFF){p++;continue;}const k=u[p+1];if(k===0xFF){p++;continue;}if(k===0xD8||(k>=0xD0&&k<=0xD7)||k===1){p+=2;continue;}const n=u[p+2]<<8|u[p+3];
      if(k===0xE1&&u[p+4]===0x45&&u[p+5]===0x78){const t=p+10,le=u[t]===0x49,r2=q=>le?u[q]|u[q+1]<<8:u[q]<<8|u[q+1],r4=q=>le?r2(q)|r2(q+2)<<16:r2(q)<<16|r2(q+2),d=t+r4(t+4),c=r2(d);for(let i=0;i<c&&d+2+i*12+10<p+n+2;i++)if(r2(d+2+i*12)===0x112&&r2(d+2+i*12+8)>1)return null;}
      if(k===0xEE&&u[p+4]===0x41&&u[p+5]===0x64&&u[p+15]===0)return null;/* RGB 直接存的 JPG */
      if((k>=0xC0&&k<=0xCF)&&k!==0xC4&&k!==0xC8&&k!==0xCC){if(u[p+4]!==8||u[p+9]!==3)return null;h=u[p+5]<<8|u[p+6];w=u[p+7]<<8|u[p+8];return w&&h?{w,h}:null;}if(k===0xDA)return null;p+=2+n;}return null;}
  const BM={multiply:'Multiply',screen:'Screen',overlay:'Overlay',darken:'Darken',lighten:'Lighten','color-dodge':'ColorDodge','color-burn':'ColorBurn','hard-light':'HardLight','soft-light':'SoftLight',difference:'Difference',exclusion:'Exclusion',hue:'Hue',saturation:'Saturation',color:'Color',luminosity:'Luminosity'};
  /* 漸層的顏色函式：每兩個色標一段，接起來 */
  function fnOf(st,val){const seg=[],bd=[];for(let i=0;i+1<st.length;i++){if(st[i+1].o-st[i].o<1e-6&&st.length>2)continue;if(seg.length)bd.push(st[i].o);seg.push(`<< /FunctionType 2 /Domain [0 1] /N 1 /C0 [${val(st[i]).map(num).join(' ')}] /C1 [${val(st[i+1]).map(num).join(' ')}] >>`);}if(!seg.length){const v=val(st[0]).map(num).join(' ');return`<< /FunctionType 2 /Domain [0 1] /N 1 /C0 [${v}] /C1 [${v}] >>`;}
    return seg.length===1?seg[0]:`<< /FunctionType 3 /Domain [0 1] /Functions [${seg.join(' ')}] /Bounds [${bd.map(v=>v.toFixed(5)).join(' ')}] /Encode [${seg.map(()=>'0 1').join(' ')}] >>`;}
  const shOf=(p,cs,val)=>`<< /ShadingType ${p.lin?2:3} /ColorSpace /${cs} /Coords [${p.a.map(v=>+v.toFixed(5)).join(' ')}] /Function ${fnOf(p.st,val)} /Extend [true true] >>`;
  /* 網格漸層（漸層網格、自由漸層）：m＝{cols 一列幾點,p:[u,v,r,g,b…]（0-1、0-255）} → 第 5 種漸層的內容（16 位元座標、8 位元顏色） */
  function meshData(m,cm){const n=m.p.length/5,nc=cm?4:3,o=new Uint8Array(n*(4+nc)),q=v=>Math.max(0,Math.min(65535,Math.round((v+1)/3*65535)));for(let i=0,j=0;i<n;i++){const k=i*5,x=q(m.p[k]),y=q(m.p[k+1]);o[j++]=x>>8;o[j++]=x&255;o[j++]=y>>8;o[j++]=y&255;const c=[m.p[k+2]/255,m.p[k+3]/255,m.p[k+4]/255];(cm?cmykOf({r:c[0],g:c[1],b:c[2]}):c).forEach(v=>o[j++]=Math.round(Math.max(0,Math.min(1,v))*255));}return o;}
  const VEC=new Set(['path','rect','circle','ellipse','line','polyline','polygon']);
  function blobToBytes(b){return b.arrayBuffer().then(x=>new Uint8Array(x));}
  async function deflate(u8){const cs=new CompressionStream('deflate'),w=cs.writable.getWriter();w.write(u8);w.close();return new Uint8Array(await new Response(cs.readable).arrayBuffer());}
  function loadImg(svgText){return new Promise((res,rej)=>{const u=URL.createObjectURL(new Blob([svgText],{type:'image/svg+xml'})),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im);};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('有物件畫不出來'));};im.src=u;});}
  async function page(svgText,opt){opt=opt||{};const dpi=opt.dpi||300,host=document.createElement('div');host.style.cssText='position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none';
    host.innerHTML=svgText.replace(/^<\?xml[^>]*>/,'');document.body.append(host);const svg=host.querySelector('svg');
    try{const vb=(svg.getAttribute('viewBox')||`0 0 ${svg.getAttribute('width')} ${svg.getAttribute('height')}`).split(/[\s,]+/).map(Number),[bx,by,bw,bh]=vb;
      svg.setAttribute('width',bw);svg.setAttribute('height',bh);const rootM=svg.getScreenCTM().inverse(),defs=[...svg.querySelectorAll('defs')].map(d=>d.outerHTML).join('');
      const ops=[],gs=[],imgs=[],pats=[],gc=new Map(),SPS=spotsOf(opt),sps=new Set();let rasterCount=0,outlined=0,spotLost=0;const spotOf=c=>{if(!SPS.length||!c)return-1;const h=hx(c);return SPS.findIndex(q=>q.c===h);},hasSpot=el=>SPS.length&&[el,...el.querySelectorAll('*')].some(q=>{const c=getComputedStyle(q);return[c.fill,c.stroke].some((v,i)=>v&&v!=='none'&&!/^url/.test(v)&&!(i&&!(parseFloat(c.strokeWidth)>0))&&spotOf(color(v))>=0);});const cells=new Map();const gsOf=(ca,CA,bm,ov)=>{bm=BM[bm]||'';const k=num(ca)+'/'+num(CA)+bm+(ov||'');let i=gc.get(k);if(i==null){i=gs.push({ca,CA,bm,ov})-1;gc.set(k,i);}return'/G'+i+' gs ';};
      const byU=v=>{const m=String(v||'').match(/url\(["']?#([^"')]+)["']?\)/);return m?svg.querySelector('#'+CSS.escape(m[1])):null;};
      /* 漸層 → {i: 第幾個花紋, sm: 要先套的透明遮罩}；做不到（反射、重複）回傳 null */
      const gradOf=(v,el)=>{const g0=byU(v);if(!g0||!/gradient$/i.test(g0.tagName))return null;const ch=[g0];for(let q=g0;ch.length<8;){const h=q.getAttribute('href')||q.getAttribute('xlink:href')||'';if(h[0]!=='#')break;q=svg.querySelector('#'+CSS.escape(h.slice(1)));if(!q||ch.includes(q))break;ch.push(q);}
        const at=(n,d)=>{for(const q of ch)if(q.hasAttribute(n))return q.getAttribute(n);return d;},sp=at('spreadMethod','pad');if(sp!=='pad')return null;const lin=/^linear/i.test(g0.tagName),obj=at('gradientUnits','')!=='userSpaceOnUse';let last=0;
        const st=[...(ch.find(q=>q.querySelector('stop'))||g0).querySelectorAll('stop')].map(q=>{const c=getComputedStyle(q),o=q.getAttribute('offset')||'0',k=color(c.stopColor)||{r:0,g:0,b:0,a:1};last=Math.max(last,Math.min(1,Math.max(0,/%/.test(o)?parseFloat(o)/100:parseFloat(o)||0)));const so=parseFloat(c.stopOpacity);return{o:last,c:k,a:k.a*(isNaN(so)?1:so)};});if(!st.length)return null;if(st.some(q=>spotOf(q.c)>=0))spotLost++;
        if(st.length===1)st.push({...st[0],o:1});if(st[0].o>0)st.unshift({...st[0],o:0});if(st[st.length-1].o<1)st.push({...st[st.length-1],o:1});
        const V=(n,d,L)=>{const v=at(n,d);return/%/.test(v)?parseFloat(v)/100*(obj?1:L):parseFloat(v);},bb=obj?el.getBBox():null;if(obj&&!(bb.width>0&&bb.height>0))return null;
        let a;if(lin)a=[V('x1','0%',bw),V('y1','0%',bh),V('x2','100%',bw),V('y2','0%',bh)];else{const cx=V('cx','50%',bw),cy=V('cy','50%',bh),R=V('r','50%',Math.sqrt((bw*bw+bh*bh)/2));a=[at('fx')!=null?V('fx','',bw):cx,at('fy')!=null?V('fy','',bh):cy,at('fr')!=null?V('fr','',bw):0,cx,cy,R];}
        let M=new DOMMatrix(mOf(el));if(obj)M=M.multiply(new DOMMatrix([bb.width,0,0,bb.height,bb.x,bb.y]));const t=ch.find(q=>q.hasAttribute('gradientTransform')),tm=t&&t.gradientTransform.baseVal.consolidate();if(tm){const q=tm.matrix;M=M.multiply(new DOMMatrix([q.a,q.b,q.c,q.d,q.e,q.f]));}
        const i=pats.push({lin,a,st,M:[M.a,M.b,M.c,M.d,M.e,M.f]})-1;let sm='';if(st.some(q=>q.a<.999))sm='/G'+(gs.push({ca:1,CA:1,sm:i})-1)+' gs ';return{i,sm};};
      /* 花紋填色 → 一格花紋的內容（照樣是向量）；漸層網格、自由漸層 → 網格漸層。做不到回傳 null */
      const patOf=async(v,el)=>{const g=byU(v);if(!g||g.tagName.toLowerCase()!=='pattern')return null;if(opt.flat&&(opt.deep||g.getAttribute('patternUnits')!=='userSpaceOnUse'))return null;const obj=g.getAttribute('patternUnits')!=='userSpaceOnUse';
        if(obj){const m=g.id&&window.rabyMeshOf&&rabyMeshOf(g.id);if(!m)return null;const bb=el.getBBox();if(!(bb.width>0&&bb.height>0))return null;const M=new DOMMatrix(mOf(el)).multiply(new DOMMatrix([bb.width,0,0,bb.height,bb.x,bb.y]));return{i:pats.push({mesh:m,bg:m.p.slice(2,5),M:[M.a,M.b,M.c,M.d,M.e,M.f]})-1};}
        if((opt.deep||0)>2||g.getAttribute('patternContentUnits')==='objectBoundingBox'||g.hasAttribute('viewBox'))return null;const n=k=>parseFloat(g.getAttribute(k))||0,w=n('width'),h=n('height');if(!(w>0&&h>0))return null;
        let c=cells.get(g.id);if(!c){c=await page(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${g.innerHTML}</svg>`,{...opt,deep:(opt.deep||0)+1});cells.set(g.id,c);spotLost+=c.spotLost;c.sps.forEach(q=>sps.add(q));if(!opt.flat||!c.rasterCount&&!c.pats.length)rasterCount+=c.rasterCount;outlined+=c.outlined;}if(opt.flat&&(c.rasterCount||c.pats.length||c.imgs.length||c.ops.join().length>150000))return null;
        let M=new DOMMatrix(mOf(el));const tm=g.patternTransform.baseVal.consolidate();if(tm){const q=tm.matrix;M=M.multiply(new DOMMatrix([q.a,q.b,q.c,q.d,q.e,q.f]));}M=M.translate(n('x'),n('y'));return{i:pats.push({cell:c,w,h,M:[M.a,M.b,M.c,M.d,M.e,M.f]})-1};};
      /* 剪裁：遮色片只有一個形狀時寫成真的剪裁 */
      const clipOf=(v,el)=>{const c=byU(v);if(!c||c.tagName.toLowerCase()!=='clippath'||c.getAttribute('clipPathUnits')==='objectBoundingBox'||c.getAttribute('clip-path'))return null;const k=[...c.children].filter(q=>!/^(title|desc)$/i.test(q.tagName));if(k.length!==1||!VEC.has(k[0].tagName.toLowerCase())||k[0].getAttribute('clip-path'))return null;const segs=shapeD(k[0]);if(!segs||!segs.length)return null;
        const t=k[0].transform.baseVal.consolidate();let M=new DOMMatrix(mOf(el));if(t){const q=t.matrix;M=M.multiply(new DOMMatrix([q.a,q.b,q.c,q.d,q.e,q.f]));}const P=(x,y)=>num(M.a*x+M.c*y+M.e)+' '+num(M.b*x+M.d*y+M.f);let d='';for(const g of segs)d+=g[0]==='Z'?'h ':g[0]==='C'?`${P(g[1],g[2])} ${P(g[3],g[4])} ${P(g[5],g[6])} c `:`${P(g[1],g[2])} ${g[0]==='M'?'m':'l'} `;const ro=k[0].getAttribute('clip-rule')||k[0].getAttribute('fill-rule')||getComputedStyle(k[0]).clipRule;return'q '+d+(ro==='evenodd'?'W* n':'W n');};
      const mOf=el=>{const m=rootM.multiply(el.getScreenCTM());return[m.a,m.b,m.c,m.d,m.e-bx,m.f-by];};
      /* EPS 沒有透明度：把這個東西和它下面的畫面一起變成一塊不透明的圖（上面的東西照樣是向量） */
      async function flatten(el,x,y,w,h){const k=Math.max(1,dpi/(opt.ppi||96)),W=Math.max(1,Math.min(9000,Math.round(w*k))),H=Math.max(1,Math.min(9000,Math.round(h*k))),hid=[];
        for(let q=el;q&&q!==svg;q=q.parentNode)for(let n=q.nextElementSibling;n;n=n.nextElementSibling)if(n.tagName.toLowerCase()!=='defs'){hid.push([n,n.style.display]);n.style.display='none';}
        const src=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">${svg.innerHTML}</svg>`;hid.forEach(([n,d])=>n.style.display=d);
        const im=await loadImg(src),cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,W,H);c.drawImage(im,0,0,W,H);const d=c.getImageData(0,0,W,H).data,out=new Uint8Array(W*H*(opt.cmyk?4:3));
        if(opt.cmyk)rabyColor.cmykPixels(d,out);else for(let i=0,j=0;i<out.length;i+=3,j+=4){out[i]=d[j];out[i+1]=d[j+1];out[i+2]=d[j+2];}
        imgs.push({W,H,cmyk:!!opt.cmyk,rgb:await deflate(out),al:null});ops.push(`q ${num(w)} 0 0 ${num(-h)} ${num(x-bx)} ${num(y-by+h)} cm /I${imgs.length-1} Do Q`);rasterCount++;}
      async function raster(el,op,bm){if(hasSpot(el))spotLost++;const r=el.getBoundingClientRect(),inv=rootM;if(!r.width||!r.height)return;let pad=8+(el.hasAttribute('filter')||el.querySelector('[filter]')?40:0);try{const sw=parseFloat(getComputedStyle(el).strokeWidth)||0,m=el.getScreenCTM&&el.getScreenCTM();if(sw&&m)pad+=sw*Math.hypot(m.a,m.b);}catch(e){}
        const p1=new DOMPoint(r.left,r.top).matrixTransform(inv),p2=new DOMPoint(r.right,r.bottom).matrixTransform(inv);let x=Math.min(p1.x,p2.x)-pad,y=Math.min(p1.y,p2.y)-pad,w=Math.abs(p2.x-p1.x)+pad*2,h=Math.abs(p2.y-p1.y)+pad*2;
        x=Math.max(x,bx);y=Math.max(y,by);w=Math.min(w,bx+bw-x);h=Math.min(h,by+bh-y);if(w<=0||h<=0)return;
        if(opt.flat){await flatten(el,x,y,w,h);return;}
        const k=Math.max(1,dpi/(opt.ppi||96)),W=Math.max(1,Math.min(9000,Math.round(w*k))),H=Math.max(1,Math.min(9000,Math.round(h*k)));
        const one=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">${defs}${el.outerHTML}</svg>`;
        const im=await loadImg(one),cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');c.drawImage(im,0,0,W,H);const d=c.getImageData(0,0,W,H).data,rgb=new Uint8Array(W*H*(opt.cmyk?4:3)),al=new Uint8Array(W*H);let anyA=false;
        if(opt.cmyk&&window.rabyColor&&rabyColor.cmykPixels){rabyColor.cmykPixels(d,rgb);for(let i=0,j=3;i<W*H;i++,j+=4){al[i]=d[j];if(d[j]<255)anyA=true;}}
        else if(opt.cmyk){for(let i=0,j=0;i<W*H;i++,j+=4){const a=d[j+3];al[i]=a;if(a<255)anyA=true;const r=d[j],g=d[j+1],b=d[j+2],mx=Math.max(r,g,b);if(!mx){rgb[j+3]=255;continue;}rgb[j]=Math.round((mx-r)*255/mx);rgb[j+1]=Math.round((mx-g)*255/mx);rgb[j+2]=Math.round((mx-b)*255/mx);rgb[j+3]=255-mx;}}
        else for(let i=0,j=0;i<W*H;i++,j+=4){const a=d[j+3];al[i]=a;if(a<255)anyA=true;rgb[i*3]=d[j];rgb[i*3+1]=d[j+1];rgb[i*3+2]=d[j+2];}
        imgs.push({W,H,cmyk:!!opt.cmyk,rgb:await deflate(rgb),al:anyA?await deflate(al):null});ops.push(`q ${op<1||BM[bm]?gsOf(op,op,bm):''}${num(w)} 0 0 ${num(-h)} ${num(x-bx)} ${num(y-by+h)} cm /I${imgs.length-1} Do Q`);rasterCount++;}
      /* v435：沒有特效、沒被剪裁的 JPG 照片直接把原檔放進 PDF（畫質跟原檔一樣、檔案小很多）；手機直拍要轉正的、四色的照舊點陣化 */
      async function jpegIn(el,o,bm){const h=el.getAttribute('href')||el.getAttribute('xlink:href')||'';if(opt.cmyk||opt.flat&&(o<.999||BM[bm])||!/^data:image\/jpe?g;base64,/i.test(h)||(el.getAttribute('preserveAspectRatio')||'')!=='none')return false;const g=k=>parseFloat(el.getAttribute(k))||0,w=g('width'),hh=g('height');if(!(w>0&&hh>0))return false;
        let u=new Uint8Array(await(await fetch(h)).arrayBuffer());const inf=jpgInfo(u);if(!inf)return false;
        const m=mOf(el),sc=Math.max(Math.hypot(m[0],m[1])*w/inf.w,Math.hypot(m[2],m[3])*hh/inf.h),max=(opt.ppi||96)/dpi/1.5;/* 解析度比輸出高很多（超過 1.5 倍）才縮小重存 */
        if(sc<max){const f=Math.max(sc*dpi/(opt.ppi||96),.05),im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=h;}),c=document.createElement('canvas');c.width=Math.max(1,Math.round(inf.w*f));c.height=Math.max(1,Math.round(inf.h*f));const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.93));if(b&&b.size<u.length){u=new Uint8Array(await b.arrayBuffer());inf.w=c.width;inf.h=c.height;}}
        imgs.push({W:inf.w,H:inf.h,jpg:u});ops.push(`q ${m.map(num).join(' ')} cm ${gsOf(o,1,bm)}${num(w)} 0 0 ${num(-hh)} ${num(g('x'))} ${num(g('y')+hh)} cm /I${imgs.length-1} Do Q`);return true;}
      async function walk(el,op,bm0){for(const ch of el.children){const t=ch.tagName.toLowerCase();if(t==='defs'||t==='title'||t==='desc'||t==='clippath'||t==='lineargradient'||t==='radialgradient'||t==='filter'||t==='mask'||t==='symbol')continue;
          const cs=getComputedStyle(ch);if(cs.display==='none'||cs.visibility==='hidden')continue;const o=op*(parseFloat(cs.opacity)||(cs.opacity==='0'?0:1));if(o<=0)continue;
          const hasClip=cs.clipPath&&cs.clipPath!=='none',hasFx=cs.filter&&cs.filter!=='none',hasMask=cs.mask&&cs.mask!=='none'&&cs.maskImage!=='none';
          const bm=cs.mixBlendMode&&cs.mixBlendMode!=='normal'?cs.mixBlendMode:bm0;/* op＝外面幾層的透明度，o＝連自己的 */
          if(t==='g'||t==='a'){if(hasFx||hasMask){await raster(ch,op,bm);continue;}if(hasClip){const c=clipOf(cs.clipPath,ch);if(!c){await raster(ch,op,bm);continue;}ops.push(c);await walk(ch,o,bm);ops.push('Q');continue;}await walk(ch,o,bm);continue;}
          let cq='';if(hasClip&&!hasFx&&!hasMask)cq=clipOf(cs.clipPath,ch)||'';if(cq){ops.push(cq);await one(ch,t,cs,op,o,bm);ops.push('Q');}else await one(ch,t,cs,op,o,bm,hasClip||hasFx||hasMask);}}
      async function one(ch,t,cs,op,o,bm,no){do{
          if(no){await raster(ch,op,bm);continue;}
          if(t==='image'){if(await jpegIn(ch,o,bm))continue;await raster(ch,op,bm);continue;}
          let runs=null;if(t==='text'&&window.rabyFonts){runs=rabyFonts.glyphs(ch);if(runs)outlined++;}
          if(!VEC.has(t)&&!runs){await raster(ch,op,bm);continue;}
          let ok=true;for(const q of runs||[{el:ch,segs:shapeD(ch)}])ok=ok&&await draw(ch,t,q.el===ch?cs:getComputedStyle(q.el),o,bm,q.segs);if(!ok)await raster(ch,op,bm);}while(0);}
      async function draw(ch,t,cs,o,bm,segs){do{
          let fc=color(cs.fill),sc=color(cs.stroke);const sw=parseFloat(cs.strokeWidth)||0;let gf=null,gk=null;if(fc==='url'){gf=gradOf(cs.fill,ch)||await patOf(cs.fill,ch);if(!gf)return false;fc={r:0,g:0,b:0,a:1};}if(sc==='url'){if(!(sw>0))sc=null;else{gk=gradOf(cs.stroke,ch)||await patOf(cs.stroke,ch);if(!gk)return false;sc={r:0,g:0,b:0,a:1};}}
          if(!segs||!segs.length)continue;const fo=(parseFloat(cs.fillOpacity)||(cs.fillOpacity==='0'?0:1))*o*(fc?fc.a:1),so=(parseFloat(cs.strokeOpacity)||(cs.strokeOpacity==='0'?0:1))*o*(sc?sc.a:1);
          const doF=fc&&fo>0&&t!=='line'&&t!=='polyline'||(t==='polyline'&&fc&&fo>0),doS=sc&&so>0&&sw>0;if(!doF&&!doS)continue;
          if(opt.flat&&(doF&&fo<.999||doS&&so<.999||BM[bm]||doF&&gf&&gf.sm||doS&&gk&&gk.sm))return false;
          const pf=doF&&!gf?spotOf(fc):-1,pk=doS&&!gk?spotOf(sc):-1,raw=i=>SPS[i].raw;[pf,pk].forEach(i=>{if(i>=0&&!raw(i))sps.add(i);});const ov=(pf>=0&&SPS[pf].ov?'f':'')+(pk>=0&&SPS[pk].ov?'s':'');
          const m=mOf(ch);let pre='q ',s=m.map(num).join(' ')+' cm '+gsOf(doF?fo:1,doS?so:1,bm,ov);
          if(doF)s+=pf>=0?raw(pf)?'0 0 0 1 k ':opt.flat?`/SP${pf} ${SPS[pf].ov?'sfo':'sf'} `:`/SP${pf} cs 1 scn `:gf?`/Pattern cs /P${gf.i} scn `:opt.cmyk?`${cmykOf(fc).map(num).join(' ')} k `:`${num(fc.r)} ${num(fc.g)} ${num(fc.b)} rg `;
          if(doS){s+=(pk>=0?raw(pk)?'0 0 0 1 K':opt.flat?`/SP${pk} ${SPS[pk].ov?'sko':'sk'}`:`/SP${pk} CS 1 SCN`:gk?`/Pattern CS /P${gk.i} SCN`:opt.cmyk?`${cmykOf(sc).map(num).join(' ')} K`:`${num(sc.r)} ${num(sc.g)} ${num(sc.b)} RG`)+` ${num(sw)} w ${({butt:0,round:1,square:2})[cs.strokeLinecap]||0} J ${({miter:0,round:1,bevel:2})[cs.strokeLinejoin]||0} j ${num(parseFloat(cs.strokeMiterlimit)||4)} M `;
            const da=cs.strokeDasharray;if(da&&da!=='none'){const a=da.split(/[\s,]+/).map(parseFloat).filter(v=>!isNaN(v));if(a.length)s+=`[${a.map(num).join(' ')}] ${num(parseFloat(cs.strokeDashoffset)||0)} d `;}}
          let pth='';for(const g of segs)pth+=g[0]==='Z'?'h ':g[0]==='C'?`${g.slice(1).map(num).join(' ')} c `:`${num(g[1])} ${num(g[2])} ${g[0]==='M'?'m':'l'} `;
          const eo=cs.fillRule==='evenodd'&&t!=='text';
          /* 花紋格子裡的漸層：有的閱讀器會把「花紋裡的漸層花紋」畫錯位置，改成剪裁後直接塗漸層 */
          if(opt.deep&&doF&&gf&&!gf.sm&&!(gk&&gk.sm)&&pats[gf.i].a){const Q=new DOMMatrix(m).invertSelf().multiply(new DOMMatrix(pats[gf.i].M));ops.push(`q ${m.map(num).join(' ')} cm ${gsOf(fo,1,bm)}${pth}${eo?'W*':'W'} n ${[Q.a,Q.b,Q.c,Q.d,Q.e,Q.f].map(v=>+v.toFixed(6)).join(' ')} cm /S${gf.i} sh Q`);if(doS)ops.push('q '+s.replace(/^(.*? cm )/,'$1')+pth+'S Q');continue;}
          const sf=gf&&gf.sm,sk=gk&&gk.sm;if(doF&&doS&&(sf||sk)){/* 有透明漸層：填色和外框分開畫，各自套遮罩 */const F='q '+(sf||'')+s+pth+(eo?'f*':'f')+' Q',K='q '+(sk||'')+s+pth+'S Q';ops.push(/^stroke/.test(cs.paintOrder||'')?K+' '+F:F+' '+K);continue;}pre+=(doF?sf:sk)||'';
          if(doF&&doS&&/^stroke/.test(cs.paintOrder||''))s+=pth+'S '+pth+(eo?'f*':'f');else s+=pth+(doF&&doS?(eo?'B*':'B'):doF?(eo?'f*':'f'):'S');ops.push(pre+s+' Q');}while(0);return true;}
      await walk(svg,1);
      return{bw,bh,deep:opt.deep,ops,gs,imgs,pats,rasterCount,outlined,sps,spotLost};
    }finally{host.remove();}}

  async function make(svgs,opt){if(!Array.isArray(svgs))svgs=[svgs];opt=opt||{};const ppiOf=i=>(opt.ppis&&+opt.ppis[i])||+opt.ppi||96;const P=[];for(let i=0;i<svgs.length;i++)P.push(await page(svgs[i],{...opt,ppi:ppiOf(i)}));
    const objs=[];const add=s=>{objs.push(s);return objs.length;};let outlined=0,spotLost=0;const SPS=spotsOf(opt),spR=new Map(),used=new Set();
    const spRef=i=>{if(!spR.has(i)){const q=i==='A'?{name:'All',c:'#000000'}:SPS[i],v=color(q.c),cm=opt.cmyk,z=(i==='A'?cm?[1,1,1,1]:[0,0,0]:cm?cmykOf(v):[v.r,v.g,v.b]).map(num).join(' ');spR.set(i,add(enc.encode(`[/Separation ${pdfName(q.name)} /Device${cm?'CMYK':'RGB'} << /FunctionType 2 /Domain [0 1] /N 1 /C0 [${cm?'0 0 0 0':'1 1 1'}] /C1 [${z}] >>]`)));if(i!=='A')used.add(q.name);}return spR.get(i);};const cat=add(null),pages=add(null),kids=[];let rasterCount=0,vectorCount=0;
    /* 一頁（或一格花紋）用到的圖片、漸層、透明度 → 資源字典；PM＝花紋座標要乘的換算 */
    const mm=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]],fx=a=>a.map(v=>+v.toFixed(6)).join(' ');
    async function resOf(pg,PM){
      const ptRefs=[];for(let i=0;i<pg.pats.length;i++){const p=pg.pats[i],MX=`/Matrix [${fx(mm(p.M,PM))}]`;if(p.mesh){const d=await deflate(meshData(p.mesh,opt.cmyk)),sh=add([enc.encode(`<< /ShadingType 5 /ColorSpace /${opt.cmyk?'DeviceCMYK':'DeviceRGB'} /BitsPerCoordinate 16 /BitsPerComponent 8 /VerticesPerRow ${p.mesh.cols} /Decode [-1 2 -1 2 ${opt.cmyk?'0 1 0 1 0 1 0 1':'0 1 0 1 0 1'}] /Background [${(opt.cmyk?cmykOf({r:p.bg[0]/255,g:p.bg[1]/255,b:p.bg[2]/255}):p.bg.map(v=>v/255)).map(num).join(' ')}] /Filter /FlateDecode /Length ${d.length} >>\nstream\n`),d,enc.encode('\nendstream')]);ptRefs.push([i,add(enc.encode(`<< /Type /Pattern /PatternType 2 ${MX} /Shading ${sh} 0 R >>`))]);continue;}
        if(p.cell){const res=await resOf(p.cell,[1,0,0,1,0,0]),c=await deflate(enc.encode(p.cell.ops.join('\n')));ptRefs.push([i,add([enc.encode(`<< /Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 ${num(p.w)} ${num(p.h)}] /XStep ${num(p.w)} /YStep ${num(p.h)} ${MX} /Resources ${res} /Filter /FlateDecode /Length ${c.length} >>\nstream\n`),c,enc.encode('\nendstream')])]);continue;}
        ptRefs.push([i,add(enc.encode(`<< /Type /Pattern /PatternType 2 /Matrix [${fx(mm(p.M,PM))}] /Shading ${opt.cmyk?shOf(p,'DeviceCMYK',q=>cmykOf(q.c)):shOf(p,'DeviceRGB',q=>[q.c.r,q.c.g,q.c.b])} >>`))]);}
      const gsRefs=pg.gs.map((g,i)=>{let sm='';if(g.sm!=null){const p=pg.pats[g.sm],c=enc.encode(`${fx(p.M)} cm /S0 sh`),f=add([enc.encode(`<< /Type /XObject /Subtype /Form /BBox [0 0 ${num(pg.bw)} ${num(pg.bh)}] /Group << /S /Transparency /CS /DeviceGray >> /Resources << /Shading << /S0 ${shOf(p,'DeviceGray',q=>[q.a])} >> >> /Length ${c.length} >>\nstream\n`),c,enc.encode('\nendstream')]);sm=`/SMask << /Type /Mask /S /Luminosity /G ${f} 0 R >>`;return[i,add(enc.encode(`<< /Type /ExtGState ${sm} >>`))];}return[i,add(enc.encode(`<< /Type /ExtGState /ca ${num(g.ca)} /CA ${num(g.CA)}${g.bm?` /BM /${g.bm}`:''}${g.ov?` /op ${/f/.test(g.ov)} /OP ${/s/.test(g.ov)} /OPM 1`:''} >>`))];}),imRefs=[];
      for(let i=0;i<pg.imgs.length;i++){const im=pg.imgs[i];let sm=null;if(im.jpg){imRefs.push([i,add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpg.length} >>\nstream\n`),im.jpg,enc.encode('\nendstream')])]);continue;}if(im.al)sm=add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${im.al.length} >>\nstream\n`),im.al,enc.encode('\nendstream')]);
        imRefs.push([i,add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /${im.cmyk?'DeviceCMYK':'DeviceRGB'} /BitsPerComponent 8 /Filter /FlateDecode${sm?` /SMask ${sm} 0 R`:''} /Length ${im.rgb.length} >>\nstream\n`),im.rgb,enc.encode('\nendstream')])]);}
      const spd=[...pg.sps].map(i=>`/SP${i} ${spRef(i)} 0 R`).join(' ');
      return `<< ${spd?`/ColorSpace << ${spd} >> `:''}/ExtGState << ${gsRefs.map(([i,r])=>`/G${i} ${r} 0 R`).join(' ')} >> /XObject << ${imRefs.map(([i,r])=>`/I${i} ${r} 0 R`).join(' ')} >>${ptRefs.length?` /Pattern << ${ptRefs.map(([i,r])=>`/P${i} ${r} 0 R`).join(' ')} >>`:''}${pg.deep&&pg.pats.some(p=>p.a)?` /Shading << ${pg.pats.map((p,i)=>p.a?`/S${i} ${opt.cmyk?shOf(p,'DeviceCMYK',q=>cmykOf(q.c)):shOf(p,'DeviceRGB',q=>[q.c.r,q.c.g,q.c.b])}`:'').join(' ')} >>`:''} >>`;}
    const bl0=+opt.bleed||0;let pi=0;/* 出血（SVG 已經多畫了出血範圍）、裁切線放在外面一圈 */
    for(const pg of P){const U=72/ppiOf(pi),bl=(opt.bleeds?+opt.bleeds[pi]||0:bl0)*U,sl=opt.marks?bl+20:0;pi++;outlined+=pg.outlined;spotLost+=pg.spotLost;rasterCount+=pg.rasterCount;vectorCount+=pg.ops.filter(q=>/ Q$/.test(q)).length-pg.rasterCount;const W=pg.bw*U,H=pg.bh*U;
      let mk='';if(sl){const x0=sl+bl,y0=sl+bl,x1=sl+W-bl,y1=sl+H-bl,g=bl+3,L=14;if(pg.sps.size)pg.sps.add('A');mk='\nq '+(pg.sps.size?'/SPA CS 1 SCN':SPS.some(q=>q.raw)?'0 0 0 1 K':opt&&opt.cmyk?'1 1 1 1 K':'0 0 0 RG')+' 0.25 w ';for(const[x,y,sx,sy]of[[x0,y0,-1,-1],[x1,y0,1,-1],[x0,y1,-1,1],[x1,y1,1,1]]){mk+=`${num(x+sx*g)} ${num(y)} m ${num(x+sx*(g+L))} ${num(y)} l S ${num(x)} ${num(y+sy*g)} m ${num(x)} ${num(y+sy*(g+L))} l S `;}mk+='Q\n';}
      const cz=await deflate(enc.encode('q '+(sl?`1 0 0 1 ${num(sl)} ${num(sl)} cm `:'')+(bl||sl?`0 0 ${num(W)} ${num(H)} re W n `:'')+`${num(U)} 0 0 ${num(-U)} 0 ${num(H)} cm\n`+pg.ops.join('\n')+'\nQ'+mk));
      /* 花紋的座標是相對整頁的，所以要乘上這一頁的換算 */const PM=[U,0,0,-U,sl,sl+H];
      const res=await resOf(pg,PM);
      const cont=add([enc.encode(`<< /Length ${cz.length} /Filter /FlateDecode >>\nstream\n`),cz,enc.encode('\nendstream')]);
      const MB=[0,0,W+sl*2,H+sl*2],boxes=bl||sl?` /BleedBox [${num(sl)} ${num(sl)} ${num(sl+W)} ${num(sl+H)}] /TrimBox [${num(sl+bl)} ${num(sl+bl)} ${num(sl+W-bl)} ${num(sl+H-bl)}]`:'';
      kids.push(add(enc.encode(`<< /Type /Page /Parent ${pages} 0 R /Group << /S /Transparency /CS /${opt.cmyk?'DeviceCMYK':'DeviceRGB'} >> /MediaBox [${MB.map(num).join(' ')}]${boxes} /Resources ${res} /Contents ${cont} 0 R >>`)));}
    objs[cat-1]=enc.encode(`<< /Type /Catalog /Pages ${pages} 0 R >>`);objs[pages-1]=enc.encode(`<< /Type /Pages /Kids [${kids.map(k=>k+' 0 R').join(' ')}] /Count ${kids.length} >>`);
    const parts=[enc.encode('%PDF-1.4\n%\u00e2\u00e3\n')];let off=parts[0].length;const xref=[];
    objs.forEach((o,i)=>{xref.push(off);const head=enc.encode(`${i+1} 0 obj\n`),tail=enc.encode('\nendobj\n'),body=Array.isArray(o)?o:[o];parts.push(head,...body,tail);off+=head.length+body.reduce((a,b)=>a+b.length,0)+tail.length;});
    parts.push(enc.encode(`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+xref.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length+1} /Root ${cat} 0 R /Info << /Producer (raby studio) >> >>\nstartxref\n${off}\n%%EOF\n`));
    const blob=new Blob(parts,{type:'application/pdf'});blob.rasterCount=rasterCount;blob.vectorCount=vectorCount;blob.spots=[...used];blob.spotLost=spotLost;blob.outlined=outlined;return blob;}
  /* 一張點陣圖直接做成一頁 PDF（PS 匯出用）。ppi＝每英寸幾個像素，決定印出來的大小；trim＝四邊有幾公釐是出血（寫進 TrimBox）；cmyk＝轉成印刷四色（簡單換算）。 */
  /* cv 可以是陣列＝一張一頁（v568 修圖的畫板） */
  async function image(cvs,opt){opt=opt||{};cvs=Array.isArray(cvs)?cvs:[cvs];const objs=[enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),null],kids=[];let mm=null;for(const cv of cvs){const n0=objs.length;const W=cv.width,H=cv.height,ppi=opt.ppi||300,d=cv.getContext('2d').getImageData(0,0,W,H).data,cm=!!opt.cmyk,px=new Uint8Array(W*H*(cm?4:3)),al=new Uint8Array(W*H);let anyA=false;
    for(let i=0,j=0;i<W*H;i++,j+=4){const a=d[j+3];al[i]=a;if(a<255)anyA=true;const r=d[j],g=d[j+1],b=d[j+2];if(cm){const mx=Math.max(r,g,b);if(!mx){px[j+3]=255;continue;}px[j]=Math.round((mx-r)*255/mx);px[j+1]=Math.round((mx-g)*255/mx);px[j+2]=Math.round((mx-b)*255/mx);px[j+3]=255-mx;}else{px[i*3]=r;px[i*3+1]=g;px[i*3+2]=b;}}
    if(cm&&window.rabyColor&&rabyColor.cmykPixels)rabyColor.cmykPixels(d,px);
    const pz=await deflate(px),az=anyA?await deflate(al):null,pw=W/ppi*72,ph=H/ppi*72,cz=enc.encode(`q ${num(pw)} 0 0 ${num(ph)} 0 0 cm /I0 Do Q`);
    kids.push(n0+1);objs.push(enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pw)} ${num(ph)}]${opt.trim?(t=>` /BleedBox [0 0 ${num(pw)} ${num(ph)}] /TrimBox [${num(t)} ${num(t)} ${num(pw-t)} ${num(ph-t)}]`)(opt.trim/25.4*72):''} /Resources << /XObject << /I0 ${n0+3} 0 R >> >> /Contents ${n0+2} 0 R >>`),
      [enc.encode(`<< /Length ${cz.length} >>\nstream\n`),cz,enc.encode('\nendstream')],
      [enc.encode(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /${cm?'DeviceCMYK':'DeviceRGB'} /BitsPerComponent 8 /Filter /FlateDecode${az?` /SMask ${n0+4} 0 R`:''} /Length ${pz.length} >>\nstream\n`),pz,enc.encode('\nendstream')]);
    if(az)objs.push([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${az.length} >>\nstream\n`),az,enc.encode('\nendstream')]);
    mm=mm||[Math.round(W/ppi*254)/10,Math.round(H/ppi*254)/10];}
    objs[1]=enc.encode(`<< /Type /Pages /Kids [${kids.map(k=>k+' 0 R').join(' ')}] /Count ${kids.length} >>`);
    const parts=[enc.encode('%PDF-1.4\n%\u00e2\u00e3\n')];let off=parts[0].length;const xref=[];
    objs.forEach((o,i)=>{xref.push(off);const head=enc.encode(`${i+1} 0 obj\n`),tail=enc.encode('\nendobj\n'),body=Array.isArray(o)?o:[o];parts.push(head,...body,tail);off+=head.length+body.reduce((a,b)=>a+b.length,0)+tail.length;});
    parts.push(enc.encode(`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+xref.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length+1} /Root 1 0 R /Info << /Producer (raby studio) >> >>\nstartxref\n${off}\n%%EOF\n`));
    const blob=new Blob(parts,{type:'application/pdf'});blob.mm=mm;return blob;}
  /* v544 EPS（給印刷廠、舊軟體）：畫面內容跟 PDF 用同一套指令，前面放一段小字典讓 PostScript 看得懂。
     只有一個畫板；漸層是真的漸層（PostScript 3）；半透明、陰影、混合模式先跟下面的畫面合成一塊圖（opt.flat）。bleed＝SVG 已經多畫的出血（單位跟 SVG 一樣），會算進範圍 */
  const PROLOG=`/raby 200 dict def raby begin
/bd{bind def}bind def
/q{gsave}bd /Q{grestore}bd /cm{6 array astore concat}bd /m{moveto}bd /l{lineto}bd /c{curveto}bd /h{closepath}bd /n{newpath}bd /W{clip}bd /W*{eoclip}bd
/w{setlinewidth}bd /J{setlinecap}bd /j{setlinejoin}bd /M{setmiterlimit}bd /d{setdash}bd /gs{pop}bd /cs{pop}bd /CS{pop}bd
/rg{/f3 exch def /f2 exch def /f1 exch def /FS{f1 f2 f3 setrgbcolor}def}bd /RG{/k3 exch def /k2 exch def /k1 exch def /KS{k1 k2 k3 setrgbcolor}def}bd
/k{/f4 exch def /f3 exch def /f2 exch def /f1 exch def /FS{f1 f2 f3 f4 setcmykcolor}def}bd /K{/k4 exch def /k3 exch def /k2 exch def /k1 exch def /KS{k1 k2 k3 k4 setcmykcolor}def}bd
/scn{/fp exch load def /FS{fp setpattern}def}bd /SCN{/kp exch load def /KS{kp setpattern}def}bd
/sf{/fs exch load def /FS{fs setcolorspace 1 setcolor}def}bd /sfo{sf /FS{fs setcolorspace 1 setcolor true setoverprint}def}bd /sk{/ks exch load def /KS{ks setcolorspace 1 setcolor}def}bd /sko{sk /KS{ks setcolorspace 1 setcolor true setoverprint}def}bd
/f{FS fill}bd /f*{FS eofill}bd /S{KS stroke}bd /B{gsave f grestore S}bd /B*{gsave f* grestore S}bd
end
`;
  function a85(u){const out=[];let s='';for(let i=0;i<u.length;i+=4){const n=Math.min(4,u.length-i);let v=((u[i]<<24)>>>0)+((u[i+1]||0)<<16)+((u[i+2]||0)<<8)+(u[i+3]||0);if(!v&&n===4)s+='z';else{const c=[0,0,0,0,0];for(let k=4;k>=0;k--){c[k]=v%85+33;v=Math.floor(v/85);}s+=String.fromCharCode(...c.slice(0,n+1));}
      if(s.length>=100){/* 一行開頭是 % 會被當成說明 */out.push(s[0]==='%'?' '+s:s);s='';}}out.push(s+'~>');return out.join('\n');}
  const wrap=s=>s.length<240?s:s.replace(/(.{180,240}?) /g,'$1\n');
  async function eps(svgText,opt){opt=opt||{};const ppi=+opt.ppi||96,pg=await page(svgText,{...opt,ppi,flat:true}),U=72/ppi,W=pg.bw*U,H=pg.bh*U,cs=opt.cmyk?'DeviceCMYK':'DeviceRGB',bl=(+opt.bleed||0)*U,parts=[];
    const usedP=new Set();for(const o of pg.ops)for(const m of o.matchAll(/\/P(\d+) (?:scn|SCN)/g))usedP.add(+m[1]);const title=String(opt.title||'RiDEA').replace(/[^\x20-\x7e]/g,'')||'RiDEA';
    const SPS=spotsOf(opt),sp=[...pg.sps].filter(i=>i!=='A');
    parts.push(`%!PS-Adobe-3.0 EPSF-3.0\n%%Creator: RiDEA\n%%Title: ${title}\n%%BoundingBox: 0 0 ${Math.ceil(W-.001)} ${Math.ceil(H-.001)}\n%%HiResBoundingBox: 0 0 ${num(W)} ${num(H)}\n${bl?`%%CropBox: ${num(bl)} ${num(bl)} ${num(W-bl)} ${num(H-bl)}\n`:''}%%DocumentData: Clean7Bit\n%%LanguageLevel: 3\n%%Pages: 1\n${sp.length?sp.map((i,n)=>`%%${n?'+':'DocumentCustomColors:'} ${psStr(SPS[i].name)}\n`).join('')+sp.map((i,n)=>`%%${n?'+':'CMYKCustomColor:'} ${cmykOf(color(SPS[i].c)).map(num).join(' ')} ${psStr(SPS[i].name)}\n`).join(''):''}%%EndComments\n%%BeginProlog\n${PROLOG}%%EndProlog\n%%Page: 1 1\nraby begin gsave\n0 0 ${num(W)} ${num(H)} rectclip\n[${num(U)} 0 0 ${num(-U)} 0 ${num(H)}] concat\n`);
    for(const i of sp){const k=cmykOf(color(SPS[i].c)).map(num);parts.push(`/SP${i} [/Separation ${psStr(SPS[i].name)} /DeviceCMYK {${k.slice(0,3).map(v=>`dup ${v} mul exch`).join(' ')} ${k[3]} mul}] def\n`);}
    pg.pats.forEach((p,i)=>{if(!usedP.has(i))return;const M=`[${p.M.map(v=>+v.toFixed(6)).join(' ')}]`;
      if(p.cell)parts.push(`/P${i} << /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 ${num(p.w)} ${num(p.h)}] /XStep ${num(p.w)} /YStep ${num(p.h)} /PaintProc {pop raby begin\n${p.cell.ops.map(wrap).join('\n')}\nend} >> ${M} makepattern def\n`);
      else parts.push(wrap(`/P${i} << /PatternType 2 /Shading ${opt.cmyk?shOf(p,cs,q=>cmykOf(q.c)):shOf(p,cs,q=>[q.c.r,q.c.g,q.c.b])} >> ${M} makepattern def`)+'\n');});
    for(const o of pg.ops){const m=/\/I(\d+) Do/.exec(o);if(!m){parts.push(wrap(o.replace(/\/G\d+ gs /g,''))+'\n');continue;}
      const im=pg.imgs[+m[1]],sp=im.cmyk?'DeviceCMYK':'DeviceRGB';parts.push(o.slice(0,m.index).replace(/\/G\d+ gs /g,'')+`\n/${sp} setcolorspace\n<< /ImageType 1 /Width ${im.W} /Height ${im.H} /BitsPerComponent 8 /Decode [${im.cmyk?'0 1 0 1 0 1 0 1':'0 1 0 1 0 1'}] /ImageMatrix [${im.W} 0 0 ${-im.H} 0 ${im.H}]\n/DataSource currentfile /ASCII85Decode filter /${im.jpg?'DCTDecode':'FlateDecode'} filter >> image\n`,a85(im.jpg||im.rgb),'\n'+o.slice(m.index+m[0].length).trim()+'\n');}
    parts.push('grestore end\nshowpage\n%%Trailer\n%%EOF\n');const blob=new Blob(parts,{type:'application/postscript'});blob.rasterCount=pg.rasterCount;blob.outlined=pg.outlined;blob.spots=sp.map(i=>SPS[i].name);blob.spotLost=pg.spotLost;return blob;}
  window.rabySvgPdf={color,hx,make,parseD,image,eps};
})();
