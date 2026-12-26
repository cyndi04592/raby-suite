'use strict';
/* v619 PDF「印刷交件標準 PDF/X」（window.pdfX，pdf.html 載入，指令 export.pdf 的 pdfx、export.pdfx）
   印刷廠（尤其國外）常指定的兩種：
   - PDF/X-4（PDF 1.6）：半透明、圖層照留，字和線都還是向量。RIP 自己壓平。內嵌四色描述檔（自己產生的，照 color.js 同一份對照表）。
   - PDF/X-1a:2001（PDF 1.3）：舊設備用。不能有半透明，有的那幾頁整頁變成 300dpi 四色圖片。
   做法：照常做好（表單、留言壓平）→ cmykPDF 換四色 → 這裡重讀一次，檢查每一頁還有沒有 RGB、沒內嵌的字型、半透明（X-1a）、舊規格沒有的圖片壓縮，有就整頁變圖片；
   再拿掉註解、表單、動作、附件，補上 TrimBox／BleedBox、輸出描述（OutputIntent GTS_PDFX）、版本標記、Trapped、檔案 ID。 */
window.pdfX=(function(){
  const N=s=>new Name(s),is=(v,s)=>v instanceof Name&&v.s===s,Sx=s=>new Str(enc('('+String(s).replace(/[()\\]/g,'\\$&')+')'));
  /* 輸出條件：X-1a 用公開登記的名字（color.org 的登記表），不用內嵌描述檔 */
  const COND={japan:['JC200103','Japan Color 2001 Coated','日本／台灣銅版紙（Japan Color 2001）'],fogra39:['FOGRA39','Coated FOGRA39 (ISO 12647-2:2004)','歐洲銅版紙（FOGRA39）'],swop:['CGATS TR 001','U.S. Web Coated (SWOP) v2','美國銅版紙（SWOP）']};

  /* ---- 四色描述檔（ICC v2，prtr，CMYK→Lab 9 格、Lab→CMYK 17 格）---- */
  let ICC=null;
  function icc(){if(ICC)return ICC;const be32=(a,v)=>{a.push(v>>>24&255,v>>>16&255,v>>>8&255,v&255);},be16=(a,v)=>{v=Math.max(0,Math.min(65535,Math.round(v)));a.push(v>>8,v&255);},s15=(a,v)=>be32(a,Math.round(v*65536)|0),str=(a,s)=>{for(const c of s)a.push(c.charCodeAt(0));};
    const lin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4),gam=v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055,W=[.9642,1,.8249],f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,g=t=>t>.2068966?t*t*t:(t-16/116)/7.787;
    const toLab=(r,G,b)=>{r=lin(r);G=lin(G);b=lin(b);const x=f((.4361*r+.3851*G+.1431*b)/W[0]),y=f(.2225*r+.7169*G+.0606*b),z=f((.0139*r+.0971*G+.7141*b)/W[2]);return[116*y-16,500*(x-y),200*(y-z)];};
    const toRgb=(L,a,b)=>{const y=(L+16)/116,X=W[0]*g(y+a/500),Y=g(y),Z=W[2]*g(y-b/200);return[3.1339*X-1.6169*Y-.4906*Z,-.9788*X+1.9161*Y+.0335*Z,.0719*X-.2290*Y+1.4052*Z].map(v=>gam(Math.max(0,Math.min(1,v))));};
    const lut=(ni,no,gp,fn)=>{const a=[];str(a,'mft2');be32(a,0);a.push(ni,no,gp,0);[1,0,0,0,1,0,0,0,1].forEach(v=>s15(a,v));be16(a,2);be16(a,2);for(let i=0;i<ni;i++){be16(a,0);be16(a,65535);}const idx=Array(ni).fill(0),n=gp**ni;for(let k=0;k<n;k++){let q=k;for(let i=ni-1;i>=0;i--){idx[i]=q%gp/(gp-1);q=q/gp|0;}for(const v of fn(idx))be16(a,v);}for(let i=0;i<no;i++){be16(a,0);be16(a,65535);}return a;};
    const a2b=lut(4,3,9,c=>{const[r,G,b]=cmykRgb(...c),L=toLab(r,G,b);return[L[0]*652.8,(L[1]+128)*256,(L[2]+128)*256];});
    const cm=(L,a,b)=>rabyColor.toCmyk(...toRgb(L,a,b),true);
    const b2a=lut(3,4,17,c=>cm(c[0]*65535/652.8,c[1]*65535/256-128,c[2]*65535/256-128).map(v=>v*65535));
    const gm=lut(3,1,9,c=>{const L=[c[0]*65535/652.8,c[1]*65535/256-128,c[2]*65535/256-128],q=cmykRgb(...cm(...L)),M=toLab(...q);return[Math.hypot(L[0]-M[0],L[1]-M[1],L[2]-M[2])>8?65535:0];});
    const desc=t=>{const a=[];str(a,'desc');be32(a,0);be32(a,t.length+1);str(a,t);a.push(0);be32(a,0);be32(a,0);be16(a,0);a.push(0);for(let i=0;i<67;i++)a.push(0);return a;},text=t=>{const a=[];str(a,'text');be32(a,0);str(a,t);a.push(0);return a;},xyz=(...v)=>{const a=[];str(a,'XYZ ');be32(a,0);v.forEach(x=>s15(a,x));return a;};
    const T=[[['desc'],desc('RiDEA Coated CMYK (approximate)')],[['cprt'],text('No copyright, use freely')],[['wtpt'],xyz(...W)],[['A2B0','A2B1','A2B2'],a2b],[['B2A0','B2A1','B2A2'],b2a],[['gamt'],gm]],n=T.reduce((s,t)=>s+t[0].length,0);
    let off=132+12*n;const tt=[],data=[];be32(tt,n);for(const[k,b]of T){while(data.length%4)data.push(0);for(const s of k){str(tt,s);be32(tt,off+data.length);be32(tt,b.length);}for(const v of b)data.push(v);}while(data.length%4)data.push(0);
    const h=[];be32(h,off+data.length);be32(h,0);be32(h,0x02100000);str(h,'prtrCMYKLab ');[2026,1,1,0,0,0].forEach(v=>be16(h,v));str(h,'acsp');for(let i=0;i<7;i++)be32(h,0);W.forEach(v=>s15(h,v));while(h.length<128)h.push(0);
    ICC=new Uint8Array(off+data.length);ICC.set(h);ICC.set(tt,128);ICC.set(data,off);return ICC;}

  /* ---- 一頁有沒有不合規定的東西 ---- */
  async function scan(doc,pg,x1){const R=v=>doc.res(v),st={rgb:false,font:false,tr:false,img:false,oc:false},seen=new Set();
    const badCS=(cs,d=0)=>{cs=R(cs);if(d>5)return false;if(cs instanceof Name)return/^(DeviceRGB|RGB|CalRGB)$/.test(cs.s);if(!Array.isArray(cs))return false;const t=R(cs[0]);if(!(t instanceof Name))return false;if(t.s==='CalRGB'||t.s==='Lab')return true;if(t.s==='ICCBased'){const s=R(cs[1]);return s instanceof Stream&&nnum(R(s.dict.get('N')),3)===3;}if(t.s==='Indexed'||t.s==='I')return badCS(cs[1],d+1);if(t.s==='Separation'||t.s==='DeviceN')return badCS(cs[2],d+1);if(t.s==='Pattern')return cs[1]?badCS(cs[1],d+1):false;return false;};
    const ops=async s=>{try{for(const o of await opsOf(doc,s)){if(o.op==='rg'||o.op==='RG'||(o.op==='cs'||o.op==='CS')&&badCS(o.a[0]))st.rgb=true;if(o.op==='BI'&&o.a[0]&&o.a[0].get&&badCS(o.a[0].get('CS')||o.a[0].get('ColorSpace')))st.rgb=true;}}catch(e){}};
    const fonts=r=>{const F=R(r.get('Font'));if(F instanceof Map)for(const[,f]of F)if(!pdfaKit.fontEmb(doc,f))st.fontRes=true;};
    const res=async(r,d)=>{r=R(r);if(!(r instanceof Map)||seen.has(r)||d>8)return;seen.add(r);fonts(r);const each=async(k,fn)=>{const m=R(r.get(k));if(m instanceof Map)for(const[,v]of m)await fn(v);};if(x1&&R(r.get('Properties'))instanceof Map&&ocOffOf(doc).size)st.oc=true;
      await each('ColorSpace',v=>{if(badCS(v))st.csRes=true;});await each('Shading',v=>{const s=R(v),q=s instanceof Stream?s.dict:s;if(q instanceof Map&&badCS(q.get('ColorSpace')))st.rgb=true;});
      await each('ExtGState',async v=>{const q=R(v);if(!(q instanceof Map))return;for(const k of['ca','CA'])if(q.has(k)&&nnum(R(q.get(k)),1)<1)st.tr=true;const b=R(q.get('BM')),b0=Array.isArray(b)?R(b[0]):b;if(b0 instanceof Name&&!/^(Normal|Compatible)$/.test(b0.s))st.tr=true;const sm=R(q.get('SMask'));if(sm instanceof Map){st.tr=true;const G=R(sm.get('G'));if(G instanceof Stream&&!seen.has(G)){seen.add(G);await ops(G);await res(G.dict.get('Resources'),d+1);}}});
      await each('XObject',async v=>{const s=R(v);if(!(s instanceof Stream)||seen.has(s))return;seen.add(s);const t=R(s.dict.get('Subtype'));if(is(t,'Image')){if(s.dict.has('SMask')||nnum(R(s.dict.get('SMaskInData')),0))st.tr=true;const fl=[].concat(R(s.dict.get('Filter'))||[]).map(q=>R(q)).map(q=>q&&q.s||'');if(x1&&(fl.some(q=>/JPX|JBIG2/.test(q))||nnum(R(s.dict.get('BitsPerComponent')),8)>8))st.img=true;if(R(s.dict.get('ImageMask'))!==true&&(badCS(s.dict.get('ColorSpace'))||fl.includes('JPXDecode')&&!s.dict.has('ColorSpace')))st.rgb=true;}
        else if(is(t,'Form')){const g=R(s.dict.get('Group'));if(g instanceof Map&&(R(g.get('I'))===true||R(g.get('K'))===true))st.grp=true;await ops(s);await res(s.dict.get('Resources'),d+1);}else st.rgb=true;/* PostScript 物件不能有 */});
      await each('Pattern',async v=>{const s=R(v);if(s instanceof Stream){if(!seen.has(s)){seen.add(s);await ops(s);await res(s.dict.get('Resources'),d+1);}}else if(s instanceof Map){const q=R(s.get('Shading')),z=q instanceof Stream?q.dict:q;if(z instanceof Map&&badCS(z.get('ColorSpace')))st.rgb=true;}});};
    const c=pg.dict.get('Contents'),cr=R(c);for(const v of Array.isArray(cr)?cr:[c]){const s=R(v);if(s instanceof Stream)await ops(s);}await res(pg.inh.Resources,0);
    /* 有沒內嵌的字型資源時，看頁面是不是真的用到 */if(st.fontRes){const r=await renderPage(pg,.25,{annots:false});r.canvas.width=1;if(r.runs.some(x=>x.F&&!x.F.embedded&&!x.F.t3&&x.g&&x.g.some(q=>q.u&&q.u.trim())))st.font=true;}
    return st;}

  /* ---- 整頁變成四色圖片 ---- */
  async function flat(W,pg){const B=pg.inh.CropBox||pg.inh.MediaBox,b=(narr(pg.doc,B)||[0,0,595,842]),pt=Math.abs((b[2]-b[0])*(b[3]-b[1])),k=Math.min(300/72,Math.sqrt(6e7/Math.max(1,pt))),r=await renderPage(pg,k,{annots:false}),w=r.canvas.width,h=r.canvas.height,x=r.canvas.getContext('2d'),out=new Uint8Array(w*h*4);
    for(let y=0;y<h;y+=512){const n=Math.min(512,h-y),px=x.getImageData(0,y,w,n).data,o=out.subarray(y*w*4,(y+n)*w*4);rabyColor.cmykPixels(px,o);/* 黑字、灰字只用黑版，不要四色疊 */for(let i=0;i<px.length;i+=4){const a=px[i],g=px[i+1],c=px[i+2];if(a===g&&g===c){const q=GK[a];o[i]=o[i+1]=o[i+2]=0;o[i+3]=q;}}if(y%4096===0)await new Promise(q=>setTimeout(q));}
    r.canvas.width=1;const im=W.stream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceCMYK /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(out)),PW=r.W/k,PH=r.H/k,cn=W.stream('/Filter /FlateDecode',await deflate(enc(`q ${fx(PW)} 0 0 ${fx(PH)} 0 0 cm /RabyIm Do Q\n`)));
    return{PW,PH,im,cn,base:r.base,k,dpi:Math.round(k*72)};}
  const GK=new Uint8Array(256);

  async function make(blob,o){const x1=o.std==='x1a',cond=COND[o.cond]||COND.japan,doc=await PDFDoc.load(await blob.arrayBuffer(),'pdfx'),R=v=>doc.res(v),done=new Map(),st={std:x1?'PDF/X-1a:2001':'PDF/X-4',flat:[],why:{},noTrim:0,bleed:0,pages:doc.pages.length};
    for(let i=0;i<256;i++)GK[i]=Math.round(rabyColor.toCmyk(i/255,i/255,i/255)[3]*255);
    const W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
    for(let i=0;i<doc.pages.length;i++){const pg=doc.pages[i];if(pg.num==null)continue;const q=await scan(doc,pg,x1),d=new Map(pg.dict),why=[q.font&&'font',(q.rgb||q.csRes&&x1)&&'rgb',x1&&q.tr&&'tr',q.img&&'img',q.oc&&'oc'].filter(Boolean);for(const k of['Annots','AA','Metadata','PieceInfo','Thumb','StructParents','Tabs','B','Trans','Dur','PresSteps','ArtBox'])d.delete(k);
      const mb=narr(doc,pg.inh.MediaBox)||[0,0,595,842],nb=a=>[Math.min(a[0],a[2]),Math.min(a[1],a[3]),Math.max(a[0],a[2]),Math.max(a[1],a[3])],in2=(a,b)=>[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];let M=nb(mb),C=pg.inh.CropBox?in2(nb(narr(doc,pg.inh.CropBox)),M):M,tr=narr(doc,pg.dict.get('TrimBox'))||narr(doc,pg.dict.get('ArtBox')),bl=narr(doc,pg.dict.get('BleedBox'));
      if(!tr)st.noTrim++;let TB=tr?in2(nb(tr),M):C,BB=in2(bl?nb(bl):TB,M);BB=[Math.min(BB[0],TB[0]),Math.min(BB[1],TB[1]),Math.max(BB[2],TB[2]),Math.max(BB[3],TB[3])];if(BB[2]-BB[0]>TB[2]-TB[0]+1)st.bleed++;
      if(why.length){st.flat.push(i+1);why.forEach(w=>st.why[w]=(st.why[w]||0)+1);const f=await flat(W,pg);st.dpi=Math.min(st.dpi||999,f.dpi);const bx=a=>{const p=[[a[0],a[1]],[a[2],a[3]]].map(z=>{const m=mapp(f.base,z[0],z[1]);return[m[0]/f.k,f.PH-m[1]/f.k];});return in2(nb([...p[0],...p[1]]),[0,0,f.PW,f.PH]).map(v=>+v.toFixed(3));};
        for(const k of['Contents','Resources','Rotate','Group','CropBox'])d.delete(k);M=[0,0,f.PW,f.PH];TB=bx(TB);BB=bx(BB);d.set('Rotate',0);d.set('CropBox',M);d.set('Resources',new Map([['XObject',new Map([['RabyIm',new NewRef(f.im)]])]]));d.set('Contents',new NewRef(f.cn));}
      else{const g=R(d.get('Group'));if(x1)d.delete('Group');else if(g instanceof Map){const g2=new Map(g);g2.set('CS',N('DeviceCMYK'));d.set('Group',g2);}else if(q.tr)d.set('Group',new Map([['S',N('Transparency')],['CS',N('DeviceCMYK')]]));}
      /* 只是登記在頁面上、沒真的用到的沒內嵌字型（很多軟體會多放一個 Helvetica）換成這頁內嵌的字型 */
      if(!why.length&&q.fontRes){const r=R(pg.inh.Resources),F=r instanceof Map&&R(r.get('Font'));const ok=F instanceof Map&&[...F].find(([,f])=>pdfaKit.fontEmb(doc,f));if(ok){const r2=new Map(r);r2.set('Font',new Map([...F].map(([k,f])=>[k,pdfaKit.fontEmb(doc,f)?f:ok[1]])));d.set('Resources',r2);}}
      d.set('MediaBox',M);d.set('TrimBox',TB);d.set('BleedBox',BB);done.set(pg.num,d);if(o.onProgress)o.onProgress(i+1,doc.pages.length);}
    /* 其他物件：轉換函數、OPI、舊版沒有的東西 */
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2||done.has(n))continue;let v;try{v=doc.get(n);}catch(er){continue;}if(v==null)continue;
      const fix=m=>{let c=null;const del=k=>{if(m.has(k)){c=c||new Map(m);c.delete(k);}};del('OPI');del('Alternates');del('AA');if(!is(R(m.get('Type')),'Catalog'))del('Metadata');if(is(R(m.get('Type')),'ExtGState')||m.has('TR')||m.has('TR2')||m.has('HTP')){for(const k of['TR','TR2','HTP','HT'])del(k);if(x1)for(const k of['ca','CA','BM','SMask','AIS'])del(k);}return c||m;};
      if(v instanceof Stream){let d=fix(v.dict),data=v.data,im=is(R(d.get('Subtype')),'Image');if(im&&d.has('Interpolate')){d=new Map(d);d.delete('Interpolate');}
        if(is(R(d.get('Subtype')),'Form')&&d.has('Group')){d=new Map(d);if(x1)d.delete('Group');else{const g=R(d.get('Group'));if(g instanceof Map&&g.has('CS')&&/^(DeviceRGB|CalRGB)$/.test((R(g.get('CS'))||{}).s||'')){const g2=new Map(g);g2.set('CS',N('DeviceCMYK'));d.set('Group',g2);}}}
        /* LZW 不能用：解開改用 Flate */if([].concat(R(d.get('Filter'))||[]).map(q=>R(q)).some(q=>/^LZW/.test(q&&q.s||''))){try{const b=await decodeStream(v);d=new Map(d);for(const k of['DecodeParms','DP','Length'])d.delete(k);d.set('Filter',N('FlateDecode'));data=await deflate(b);}catch(er){}}
        if(d!==v.dict||data!==v.data)done.set(n,new Stream(d,data));}
      else if(v instanceof Map){const m=fix(v);if(m!==v)done.set(n,m);}}
    /* 整份 */
    const root=doc.trailer.get('Root'),cat=new Map(R(root)),kit=pdfaKit,dt=kit.dates(new Date()),m=o.meta||{},title=(m.title||o.name||'document').trim();for(const k of['AA','OpenAction','AcroForm','Perms','Requirements','Collection','NeedsRendering','Names','Metadata','StructTreeRoot','MarkInfo','Outlines','Dests','URI','Threads'])cat.delete(k);if(x1)cat.delete('OCProperties');cat.set('PageMode',N('UseNone'));cat.delete('Version');
    const oi=new Map([['Type',N('OutputIntent')],['S',N('GTS_PDFX')]]);if(x1){oi.set('OutputConditionIdentifier',Sx(cond[0]));oi.set('RegistryName',Sx('http://www.color.org'));oi.set('OutputCondition',Sx(cond[1]));}else{const p=W.stream('/N 4 /Filter /FlateDecode',await deflate(icc()));oi.set('OutputConditionIdentifier',Sx('Custom'));oi.set('OutputCondition',Sx('Coated paper, target '+cond[1]));oi.set('Info',Sx('RiDEA Coated CMYK (approximate), target '+cond[1]));oi.set('DestOutputProfile',new NewRef(p));}
    cat.set('OutputIntents',[oi]);const hex=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(b=>b.toString(16).padStart(2,'0')).join(''),id=hex(16),X=kit.xesc;
    if(!x1){const u=h=>`uuid:${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`,xb=new TextEncoder().encode(`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${X(title)}</rdf:li></rdf:Alt></dc:title>${m.author?`<dc:creator><rdf:Seq><rdf:li>${X(m.author)}</rdf:li></rdf:Seq></dc:creator>`:''}<pdf:Producer>Raby PDF</pdf:Producer><pdf:Trapped>False</pdf:Trapped><xmp:CreatorTool>RiDEA</xmp:CreatorTool><xmp:CreateDate>${dt.iso}</xmp:CreateDate><xmp:ModifyDate>${dt.iso}</xmp:ModifyDate><xmp:MetadataDate>${dt.iso}</xmp:MetadataDate><xmpMM:DocumentID>${u(id)}</xmpMM:DocumentID><xmpMM:InstanceID>${u(hex(16))}</xmpMM:InstanceID><xmpMM:VersionID>1</xmpMM:VersionID><xmpMM:RenditionClass>default</xmpMM:RenditionClass></rdf:Description></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>`);cat.set('Metadata',new NewRef(W.add([`<< /Type /Metadata /Subtype /XML /Length ${xb.length} >>\nstream\n`,xb,'\nendstream'])));}
    done.set(root.n,cat);
    const old=doc.trailer.get('Info');for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;if(old instanceof Ref&&old.n===n)continue;const v=done.has(n)?done.get(n):doc.get(n);if(v==null)continue;if(v instanceof Stream&&/^(XRef|ObjStm|Metadata)$/.test((R(v.dict.get('Type'))||{}).s||''))continue;const out=[];ser(v,out,r=>r.n+' 0 R');W.set(n,out);}
    /* 沒人用到的物件（拿掉的註解、表單、原本的圖）清空，免得檢查軟體把它當成內容 */
    const live=new Set(),str=c=>typeof c==='string'?c:'',vis=[root.n];while(vis.length){const n=vis.pop();if(live.has(n)||!W.objs[n])continue;live.add(n);const ch=W.objs[n],bin=ch.findIndex(c=>typeof c!=='string'&&c.length>2000);const t=ch.map((c,i)=>typeof c==='string'?c:c.length<200000&&i<(bin<0?1e9:bin)?dec1(c):'').join(' ');for(const q of t.matchAll(/(\d+) 0 R/g))vis.push(+q[1]);void str;}
    for(let n=1;n<W.objs.length;n++)if(!live.has(n))W.objs[n]=null;
    const inf=W.add([`<< /Producer (Raby PDF) /Creator (RiDEA) /Title ${pdfHexStr(title.slice(0,300))}${m.author?` /Author ${pdfHexStr(m.author)}`:''}${x1?' /GTS_PDFXVersion (PDF/X-1:2001) /GTS_PDFXConformance (PDF/X-1a:2001)':' /GTS_PDFXVersion (PDF/X-4)'} /Trapped /False /CreationDate (${dt.pdf}) /ModDate (${dt.pdf}) >>`]);
    const b2=W.build(root.n,inf,`/ID [<${id}> <${id}>] `),ver=x1?'%PDF-1.3':'%PDF-1.6',res=new Blob([enc(ver),b2.slice(8)],{type:'application/pdf'});res.pdfx=st;return res;}
  const dec1=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return s;};

  const WHY={font:'字型沒內嵌',rgb:'有換不掉的 RGB 顏色',tr:'有半透明',img:'圖片壓縮方式太新',oc:'有藏起來的圖層'};
  const msgOf=st=>{const a=[`已存成 ${st.std}`];if(st.flat.length)a.push(`第 ${st.flat.length>12?st.flat.slice(0,12).join('、')+'…':st.flat.join('、')} 頁${Object.keys(st.why).map(k=>WHY[k]).join('、')}，整頁變成 ${st.dpi}dpi 的圖片`+(st.std.startsWith('PDF/X-1a')&&st.why.tr?'（印刷廠收 PDF/X-4 的話選它，字會比較銳利）':''));if(st.bleed<st.pages)a.push(st.bleed?'有些頁沒有出血':'這份沒有出血，滿版的底色或照片要先加出血（印刷 → 印刷標記、出血）');a.push('連結、表單、書籤都拿掉了');return a.join('。');};

  /* ---- 匯出 ---- */
  const _m=makeOutPDF;makeOutPDF=async function(o){if(!o||!o.pdfx)return _m.apply(this,arguments);const std=o.pdfx==='x1a'?'x1a':'x4';if(o.password||o.lock)throw new Error('PDF/X 不能加密碼，請把密碼拿掉');if(o.pdfa)throw new Error('PDF/X 和 PDF/A 只能選一個');if(o.sign)throw new Error('PDF/X 不能加數位簽章');
    const k=A.flatAnn;let r;A.flatAnn=true;try{r=await _m.call(this,{...o,pdfx:undefined,cmyk:true,formFlat:true,password:'',lock:false});}finally{A.flatAnn=k;}
    const nm=document.getElementById('outName'),blob=await make(r.blob,{std,cond:o.cond||(sel2&&sel2.value)||'japan',meta:A.meta,name:o.name||nm&&nm.value.trim()});return{blob,msg:msgOf(blob.pdfx)+'。顏色照一般銅版紙換算，正式印刷以印刷廠打樣為準'};};
  let sel=null,sel2=null;
  {const row=(t,ti,opts,id)=>{const r=document.createElement('div'),s=document.createElement('select');r.className='row';r.title=ti;const l=document.createElement('label');l.textContent=t;l.style.cssText='flex:none;white-space:nowrap';s.id=id;s.style.cssText='flex:1;min-width:0;width:0';for(const[v,x]of opts)s.append(new Option(x,v));r.append(l,s);return[r,s];};
    const[a,s1]=row('印刷標準','印刷廠指定 PDF/X 時選。X-4：新的，半透明和字都保持銳利；X-1a：舊設備用，有半透明的頁會變圖片',[['','不用'],['x4','PDF/X-4（建議）'],['x1a','PDF/X-1a（舊設備）']],'pdfxOut'),[b,s2]=row('紙張條件','印刷廠沒說就用第一個',Object.entries(COND).map(([k,v])=>[k,v[2]]),'pdfxCond');sel=s1;sel2=s2;b.style.display='none';
    const at=document.getElementById('cmykOut'),R=at&&at.closest('.row');/* 放進同一列裡，才會跟著「印刷和保存格式」這一段一起收合 */if(R){R.style.flexWrap='wrap';a.style.cssText=b.style.cssText='flex:1 0 100%;margin:4px 0';b.style.display='none';R.prepend(a,b);}
    s1.onchange=()=>{b.style.display=s1.value?'':'none';if(s1.value){for(const i of['pdfaOut','digiOut','cmykOut']){const c=document.getElementById(i);if(c&&c.checked){c.checked=false;c.dispatchEvent(new Event('change',{bubbles:true}));}}}};}
  const go=async()=>{if(!A.items.length)return toast('還沒有加入任何檔案');const p=document.getElementById('pwOpen'),lk=document.getElementById('pwLock');if(p&&p.value||lk&&lk.checked)return toast('PDF/X 不能加密碼或限制權限，先把「安全」裡的設定拿掉');toast('正在做印刷標準檔…');try{const{blob,msg}=await makeOutPDF({compress:'none',pdfx:sel.value});download(blob,(document.getElementById('outName').value.trim()||'raby-pdf')+(sel.value==='x1a'?'-X1a-':'-X4-')+stamp()+'.pdf');toast(msg);}catch(e){toast('匯出失敗：'+e.message);}};
  /* 按「匯出」時選了印刷標準就走這裡 */
  const bx=document.getElementById('bExport');if(bx)bx.addEventListener('click',e=>{if(sel&&sel.value){e.preventDefault();e.stopImmediatePropagation();go();}},true);
  reg('export.pdfx','印刷標準檔 PDF/X（四色、成品框、輸出描述，交給指定 PDF/X 的印刷廠）','std（x4 建議／x1a 舊設備）, cond（japan／fogra39／swop）, name, noDownload',async a=>{a=a||{};if(!A.items.length)throw new Error('還沒有加入任何檔案');const{blob,msg}=await makeOutPDF({compress:'none',pdfx:a.std==='x1a'?'x1a':'x4',cond:a.cond,name:a.name});if(!a.noDownload)download(blob,(a.name||document.getElementById('outName').value.trim()||'raby-pdf')+(a.std==='x1a'?'-X1a-':'-X4-')+stamp()+'.pdf');toast(msg);raby.lastResult={size:blob.size,...blob.pdfx,msg,blob:a.noDownload?blob:undefined};return'nocommit';});
  return{make,icc,scan,COND};
})();
