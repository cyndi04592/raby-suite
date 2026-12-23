/* SVG 轉 PDF（v44，自己寫的，不用套件）：rabySvgPdf.make(svg文字,{dpi}) → Promise<Blob>
   - 形狀（path、rect、circle、ellipse、line、polyline、polygon）用「向量」寫進 PDF：純色填色、外框、透明度、虛線、端點樣式都照原本。
   - 做不到向量的（文字、圖片、漸層、模糊陰影、剪裁遮色片裡的東西）會把那一個物件轉成高解析圖片（預設 300dpi）放在原位，
     印刷看起來一樣，但文字不能在 PDF 裡改。回傳的 blob 有 rasterCount（幾個物件變成圖片）。
   - 1 個 SVG 單位＝1 像素＝0.75pt（96dpi）；opt.ppi（或每頁 opt.ppis、出血 opt.bleeds）可改，例如名片 300＝每英寸 300 個單位，決定印出來的實際大小。 */
(function(){
  const enc=new TextEncoder();
  const num=v=>{const r=Math.round(v*1000)/1000;return Object.is(r,-0)?'0':String(r);};
  const cvs=document.createElement('canvas').getContext('2d');
  function color(c){if(!c||c==='none'||c==='transparent')return null;if(/^url\(/.test(c))return'url';cvs.fillStyle='#000';cvs.fillStyle=c;const v=cvs.fillStyle;
    if(v[0]==='#')return{r:parseInt(v.slice(1,3),16)/255,g:parseInt(v.slice(3,5),16)/255,b:parseInt(v.slice(5,7),16)/255,a:1};
    const m=v.match(/rgba?\(([^)]+)\)/);if(!m)return null;const p=m[1].split(',').map(Number);return{r:p[0]/255,g:p[1]/255,b:p[2]/255,a:p[3]==null?1:p[3]};}
  /* 路徑：全部變成絕對座標的 M L C Z */
  /* 印刷四色（簡單換算，跟選色面板顯示的「印刷約 C M Y K」同一套；不是 ICC 色彩描述檔） */
  function cmykOf(c){const k=1-Math.max(c.r,c.g,c.b);if(k>=1)return[0,0,0,1];return[(1-c.r-k)/(1-k),(1-c.g-k)/(1-k),(1-c.b-k)/(1-k),k];}
  function parseD(d){const t=(d||'').match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,cx=0,cy=0,pc='';const out=[],n=()=>parseFloat(t[i++]);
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
  const VEC=new Set(['path','rect','circle','ellipse','line','polyline','polygon']);
  function blobToBytes(b){return b.arrayBuffer().then(x=>new Uint8Array(x));}
  async function deflate(u8){const cs=new CompressionStream('deflate'),w=cs.writable.getWriter();w.write(u8);w.close();return new Uint8Array(await new Response(cs.readable).arrayBuffer());}
  function loadImg(svgText){return new Promise((res,rej)=>{const u=URL.createObjectURL(new Blob([svgText],{type:'image/svg+xml'})),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im);};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('有物件畫不出來'));};im.src=u;});}
  async function page(svgText,opt){opt=opt||{};const dpi=opt.dpi||300,host=document.createElement('div');host.style.cssText='position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none';
    host.innerHTML=svgText.replace(/^<\?xml[^>]*>/,'');document.body.append(host);const svg=host.querySelector('svg');
    try{const vb=(svg.getAttribute('viewBox')||`0 0 ${svg.getAttribute('width')} ${svg.getAttribute('height')}`).split(/[\s,]+/).map(Number),[bx,by,bw,bh]=vb;
      svg.setAttribute('width',bw);svg.setAttribute('height',bh);const rootM=svg.getScreenCTM().inverse(),defs=[...svg.querySelectorAll('defs')].map(d=>d.outerHTML).join('');
      const ops=[],gs=[],imgs=[];let rasterCount=0;const gsOf=(ca,CA)=>{const k=num(ca)+'/'+num(CA);let i=gs.findIndex(g=>g.k===k);if(i<0){gs.push({k,ca,CA});i=gs.length-1;}return'/G'+i+' gs ';};
      const mOf=el=>{const m=rootM.multiply(el.getScreenCTM());return[m.a,m.b,m.c,m.d,m.e-bx,m.f-by];};
      async function raster(el,op){const r=el.getBoundingClientRect(),inv=rootM;if(!r.width||!r.height)return;let pad=8+(el.hasAttribute('filter')||el.querySelector('[filter]')?40:0);try{const sw=parseFloat(getComputedStyle(el).strokeWidth)||0,m=el.getScreenCTM&&el.getScreenCTM();if(sw&&m)pad+=sw*Math.hypot(m.a,m.b);}catch(e){}
        const p1=new DOMPoint(r.left,r.top).matrixTransform(inv),p2=new DOMPoint(r.right,r.bottom).matrixTransform(inv);let x=Math.min(p1.x,p2.x)-pad,y=Math.min(p1.y,p2.y)-pad,w=Math.abs(p2.x-p1.x)+pad*2,h=Math.abs(p2.y-p1.y)+pad*2;
        x=Math.max(x,bx);y=Math.max(y,by);w=Math.min(w,bx+bw-x);h=Math.min(h,by+bh-y);if(w<=0||h<=0)return;
        const k=Math.max(1,dpi/(opt.ppi||96)),W=Math.max(1,Math.min(9000,Math.round(w*k))),H=Math.max(1,Math.min(9000,Math.round(h*k)));
        const one=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">${defs}${el.outerHTML}</svg>`;
        const im=await loadImg(one),cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');c.drawImage(im,0,0,W,H);const d=c.getImageData(0,0,W,H).data,rgb=new Uint8Array(W*H*(opt.cmyk?4:3)),al=new Uint8Array(W*H);let anyA=false;
        if(opt.cmyk){for(let i=0,j=0;i<W*H;i++,j+=4){const a=d[j+3];al[i]=a;if(a<255)anyA=true;const r=d[j],g=d[j+1],b=d[j+2],mx=Math.max(r,g,b);if(!mx){rgb[j+3]=255;continue;}rgb[j]=Math.round((mx-r)*255/mx);rgb[j+1]=Math.round((mx-g)*255/mx);rgb[j+2]=Math.round((mx-b)*255/mx);rgb[j+3]=255-mx;}}
        else for(let i=0,j=0;i<W*H;i++,j+=4){const a=d[j+3];al[i]=a;if(a<255)anyA=true;rgb[i*3]=d[j];rgb[i*3+1]=d[j+1];rgb[i*3+2]=d[j+2];}
        imgs.push({W,H,cmyk:!!opt.cmyk,rgb:await deflate(rgb),al:anyA?await deflate(al):null});ops.push(`q ${num(w)} 0 0 ${num(-h)} ${num(x-bx)} ${num(y-by+h)} cm /I${imgs.length-1} Do Q`);rasterCount++;}
      /* v435：沒有特效、沒被剪裁的 JPG 照片直接把原檔放進 PDF（畫質跟原檔一樣、檔案小很多）；手機直拍要轉正的、四色的照舊點陣化 */
      async function jpegIn(el,o){const h=el.getAttribute('href')||el.getAttribute('xlink:href')||'';if(opt.cmyk||!/^data:image\/jpe?g;base64,/i.test(h)||(el.getAttribute('preserveAspectRatio')||'')!=='none')return false;const g=k=>parseFloat(el.getAttribute(k))||0,w=g('width'),hh=g('height');if(!(w>0&&hh>0))return false;
        let u=new Uint8Array(await(await fetch(h)).arrayBuffer());const inf=jpgInfo(u);if(!inf)return false;
        const m=mOf(el),sc=Math.max(Math.hypot(m[0],m[1])*w/inf.w,Math.hypot(m[2],m[3])*hh/inf.h),max=(opt.ppi||96)/dpi/1.5;/* 解析度比輸出高很多（超過 1.5 倍）才縮小重存 */
        if(sc<max){const f=Math.max(sc*dpi/(opt.ppi||96),.05),im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=h;}),c=document.createElement('canvas');c.width=Math.max(1,Math.round(inf.w*f));c.height=Math.max(1,Math.round(inf.h*f));const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.93));if(b&&b.size<u.length){u=new Uint8Array(await b.arrayBuffer());inf.w=c.width;inf.h=c.height;}}
        imgs.push({W:inf.w,H:inf.h,jpg:u});ops.push(`q ${m.map(num).join(' ')} cm ${gsOf(o,1)}${num(w)} 0 0 ${num(-hh)} ${num(g('x'))} ${num(g('y')+hh)} cm /I${imgs.length-1} Do Q`);return true;}
      async function walk(el,op){for(const ch of el.children){const t=ch.tagName.toLowerCase();if(t==='defs'||t==='title'||t==='desc'||t==='clippath'||t==='lineargradient'||t==='radialgradient'||t==='filter'||t==='mask'||t==='symbol')continue;
          const cs=getComputedStyle(ch);if(cs.display==='none'||cs.visibility==='hidden')continue;const o=op*(parseFloat(cs.opacity)||(cs.opacity==='0'?0:1));if(o<=0)continue;
          const hasClip=cs.clipPath&&cs.clipPath!=='none',hasFx=cs.filter&&cs.filter!=='none',hasMask=cs.mask&&cs.mask!=='none'&&cs.maskImage!=='none';
          if(t==='g'||t==='a'){if(hasClip||hasFx||hasMask)await raster(ch,o);else await walk(ch,o);continue;}
          if(t==='image'&&!hasClip&&!hasFx&&!hasMask&&(!cs.mixBlendMode||cs.mixBlendMode==='normal')&&await jpegIn(ch,o))continue;
          if(!VEC.has(t)||hasClip||hasFx||hasMask){await raster(ch,o);continue;}
          const fc=color(cs.fill),sc=color(cs.stroke),sw=parseFloat(cs.strokeWidth)||0;if(fc==='url'||sc==='url'){await raster(ch,o);continue;}
          const segs=shapeD(ch);if(!segs||!segs.length)continue;const fo=(parseFloat(cs.fillOpacity)||(cs.fillOpacity==='0'?0:1))*o*(fc?fc.a:1),so=(parseFloat(cs.strokeOpacity)||(cs.strokeOpacity==='0'?0:1))*o*(sc?sc.a:1);
          const doF=fc&&fo>0&&t!=='line'&&t!=='polyline'||(t==='polyline'&&fc&&fo>0),doS=sc&&so>0&&sw>0;if(!doF&&!doS)continue;
          const m=mOf(ch);let s='q '+m.map(num).join(' ')+' cm '+gsOf(doF?fo:1,doS?so:1);
          if(doF)s+=opt.cmyk?`${cmykOf(fc).map(num).join(' ')} k `:`${num(fc.r)} ${num(fc.g)} ${num(fc.b)} rg `;
          if(doS){s+=(opt.cmyk?`${cmykOf(sc).map(num).join(' ')} K`:`${num(sc.r)} ${num(sc.g)} ${num(sc.b)} RG`)+` ${num(sw)} w ${({butt:0,round:1,square:2})[cs.strokeLinecap]||0} J ${({miter:0,round:1,bevel:2})[cs.strokeLinejoin]||0} j ${num(parseFloat(cs.strokeMiterlimit)||4)} M `;
            const da=cs.strokeDasharray;if(da&&da!=='none'){const a=da.split(/[\s,]+/).map(parseFloat).filter(v=>!isNaN(v));if(a.length)s+=`[${a.map(num).join(' ')}] ${num(parseFloat(cs.strokeDashoffset)||0)} d `;}}
          let pth='';for(const g of segs)pth+=g[0]==='Z'?'h ':g[0]==='C'?`${g.slice(1).map(num).join(' ')} c `:`${num(g[1])} ${num(g[2])} ${g[0]==='M'?'m':'l'} `;
          const eo=cs.fillRule==='evenodd';if(doF&&doS&&/^stroke/.test(cs.paintOrder||''))s+=pth+'S '+pth+(eo?'f*':'f');else s+=pth+(doF&&doS?(eo?'B*':'B'):doF?(eo?'f*':'f'):'S');ops.push(s+' Q');}}
      await walk(svg,1);
      return{bw,bh,ops,gs,imgs,rasterCount};
    }finally{host.remove();}}

  async function make(svgs,opt){if(!Array.isArray(svgs))svgs=[svgs];opt=opt||{};const ppiOf=i=>(opt.ppis&&+opt.ppis[i])||+opt.ppi||96;const P=[];for(let i=0;i<svgs.length;i++)P.push(await page(svgs[i],{...opt,ppi:ppiOf(i)}));
    const objs=[];const add=s=>{objs.push(s);return objs.length;};const cat=add(null),pages=add(null),kids=[];let rasterCount=0,vectorCount=0;
    const bl0=+opt.bleed||0;let pi=0;/* 出血（SVG 已經多畫了出血範圍）、裁切線放在外面一圈 */
    for(const pg of P){const U=72/ppiOf(pi),bl=(opt.bleeds?+opt.bleeds[pi]||0:bl0)*U,sl=opt.marks?bl+20:0;pi++;rasterCount+=pg.rasterCount;vectorCount+=pg.ops.length-pg.rasterCount;const W=pg.bw*U,H=pg.bh*U;
      let mk='';if(sl){const x0=sl+bl,y0=sl+bl,x1=sl+W-bl,y1=sl+H-bl,g=bl+3,L=14;mk='\nq '+(opt&&opt.cmyk?'1 1 1 1 K':'0 0 0 RG')+' 0.25 w ';for(const[x,y,sx,sy]of[[x0,y0,-1,-1],[x1,y0,1,-1],[x0,y1,-1,1],[x1,y1,1,1]]){mk+=`${num(x+sx*g)} ${num(y)} m ${num(x+sx*(g+L))} ${num(y)} l S ${num(x)} ${num(y+sy*g)} m ${num(x)} ${num(y+sy*(g+L))} l S `;}mk+='Q\n';}
      const cz=await deflate(enc.encode('q '+(sl?`1 0 0 1 ${num(sl)} ${num(sl)} cm `:'')+(bl||sl?`0 0 ${num(W)} ${num(H)} re W n `:'')+`${num(U)} 0 0 ${num(-U)} 0 ${num(H)} cm\n`+pg.ops.join('\n')+'\nQ'+mk));
      const gsRefs=pg.gs.map((g,i)=>[i,add(enc.encode(`<< /Type /ExtGState /ca ${num(g.ca)} /CA ${num(g.CA)} >>`))]),imRefs=[];
      for(let i=0;i<pg.imgs.length;i++){const im=pg.imgs[i];let sm=null;if(im.jpg){imRefs.push([i,add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpg.length} >>\nstream\n`),im.jpg,enc.encode('\nendstream')])]);continue;}if(im.al)sm=add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${im.al.length} >>\nstream\n`),im.al,enc.encode('\nendstream')]);
        imRefs.push([i,add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /${im.cmyk?'DeviceCMYK':'DeviceRGB'} /BitsPerComponent 8 /Filter /FlateDecode${sm?` /SMask ${sm} 0 R`:''} /Length ${im.rgb.length} >>\nstream\n`),im.rgb,enc.encode('\nendstream')])]);}
      const cont=add([enc.encode(`<< /Length ${cz.length} /Filter /FlateDecode >>\nstream\n`),cz,enc.encode('\nendstream')]);
      const res=`<< /ExtGState << ${gsRefs.map(([i,r])=>`/G${i} ${r} 0 R`).join(' ')} >> /XObject << ${imRefs.map(([i,r])=>`/I${i} ${r} 0 R`).join(' ')} >> >>`;
      const MB=[0,0,W+sl*2,H+sl*2],boxes=bl||sl?` /BleedBox [${num(sl)} ${num(sl)} ${num(sl+W)} ${num(sl+H)}] /TrimBox [${num(sl+bl)} ${num(sl+bl)} ${num(sl+W-bl)} ${num(sl+H-bl)}]`:'';
      kids.push(add(enc.encode(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [${MB.map(num).join(' ')}]${boxes} /Resources ${res} /Contents ${cont} 0 R >>`)));}
    objs[cat-1]=enc.encode(`<< /Type /Catalog /Pages ${pages} 0 R >>`);objs[pages-1]=enc.encode(`<< /Type /Pages /Kids [${kids.map(k=>k+' 0 R').join(' ')}] /Count ${kids.length} >>`);
    const parts=[enc.encode('%PDF-1.4\n%\u00e2\u00e3\n')];let off=parts[0].length;const xref=[];
    objs.forEach((o,i)=>{xref.push(off);const head=enc.encode(`${i+1} 0 obj\n`),tail=enc.encode('\nendobj\n'),body=Array.isArray(o)?o:[o];parts.push(head,...body,tail);off+=head.length+body.reduce((a,b)=>a+b.length,0)+tail.length;});
    parts.push(enc.encode(`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+xref.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length+1} /Root ${cat} 0 R /Info << /Producer (raby studio) >> >>\nstartxref\n${off}\n%%EOF\n`));
    const blob=new Blob(parts,{type:'application/pdf'});blob.rasterCount=rasterCount;blob.vectorCount=vectorCount;return blob;}
  /* 一張點陣圖直接做成一頁 PDF（PS 匯出用）。ppi＝每英寸幾個像素，決定印出來的大小；cmyk＝轉成印刷四色（簡單換算）。 */
  async function image(cv,opt){opt=opt||{};const W=cv.width,H=cv.height,ppi=opt.ppi||300,d=cv.getContext('2d').getImageData(0,0,W,H).data,cm=!!opt.cmyk,px=new Uint8Array(W*H*(cm?4:3)),al=new Uint8Array(W*H);let anyA=false;
    for(let i=0,j=0;i<W*H;i++,j+=4){const a=d[j+3];al[i]=a;if(a<255)anyA=true;const r=d[j],g=d[j+1],b=d[j+2];if(cm){const mx=Math.max(r,g,b);if(!mx){px[j+3]=255;continue;}px[j]=Math.round((mx-r)*255/mx);px[j+1]=Math.round((mx-g)*255/mx);px[j+2]=Math.round((mx-b)*255/mx);px[j+3]=255-mx;}else{px[i*3]=r;px[i*3+1]=g;px[i*3+2]=b;}}
    const pz=await deflate(px),az=anyA?await deflate(al):null,pw=W/ppi*72,ph=H/ppi*72,cz=enc.encode(`q ${num(pw)} 0 0 ${num(ph)} 0 0 cm /I0 Do Q`);
    const objs=[enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),enc.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pw)} ${num(ph)}] /Resources << /XObject << /I0 5 0 R >> >> /Contents 4 0 R >>`),
      [enc.encode(`<< /Length ${cz.length} >>\nstream\n`),cz,enc.encode('\nendstream')],
      [enc.encode(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /${cm?'DeviceCMYK':'DeviceRGB'} /BitsPerComponent 8 /Filter /FlateDecode${az?' /SMask 6 0 R':''} /Length ${pz.length} >>\nstream\n`),pz,enc.encode('\nendstream')]];
    if(az)objs.push([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${az.length} >>\nstream\n`),az,enc.encode('\nendstream')]);
    const parts=[enc.encode('%PDF-1.4\n%\u00e2\u00e3\n')];let off=parts[0].length;const xref=[];
    objs.forEach((o,i)=>{xref.push(off);const head=enc.encode(`${i+1} 0 obj\n`),tail=enc.encode('\nendobj\n'),body=Array.isArray(o)?o:[o];parts.push(head,...body,tail);off+=head.length+body.reduce((a,b)=>a+b.length,0)+tail.length;});
    parts.push(enc.encode(`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+xref.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length+1} /Root 1 0 R /Info << /Producer (raby studio) >> >>\nstartxref\n${off}\n%%EOF\n`));
    const blob=new Blob(parts,{type:'application/pdf'});blob.mm=[Math.round(W/ppi*254)/10,Math.round(H/ppi*254)/10];return blob;}
  window.rabySvgPdf={make,parseD,image};
})();
