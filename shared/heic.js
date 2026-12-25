/* RiDEA 芮點：iPhone 照片（HEIC／HEIF）自動轉成 JPG
   做法：先試瀏覽器自己會不會開（Safari 會）；不會就自己拆 HEIF 檔（ISOBMFF 盒子：pitm、iinf、iloc、iref、iprp），
   把每一塊 HEVC 畫面交給我們自己寫的解碼器 hevc.js（v440，開好幾個 Worker 同時解，不用靠電腦有沒有硬體解碼或延伸模組）；
   萬一它解不開才試瀏覽器內建的 VideoDecoder。照片是 Display P3 顏色時會換成一般的 sRGB，顏色才不會變淡。
   照格子（grid）拼回去，照 clap／irot／imir 裁切、轉正、翻面，再存成 JPG（有透明存 PNG）。
   拍攝資訊（Exif）會搬進 JPG，方向改成 1（畫面已經轉正）。
   所有工具的「選檔」和「拖檔進來」都會先經過這裡：在 capture 階段攔下有 HEIC 的事件，轉好後換成 JPG 重新送一次。 */
(function(){
  const SRC=(document.currentScript&&document.currentScript.src||'shared/heic.js').replace('heic.js','hevc.js');
  const isHeic=f=>f&&(/\.(heic|heif|hif)$/i.test(f.name||'')||/image\/hei[cf]/i.test(f.type||''));
  const u32=(d,o)=>((d[o]<<24)>>>0)+(d[o+1]<<16)+(d[o+2]<<8)+d[o+3];
  const u16=(d,o)=>(d[o]<<8)|d[o+1];
  const s4=(d,o)=>String.fromCharCode(d[o],d[o+1],d[o+2],d[o+3]);
  function boxes(d,s,e){const out=[];let o=s;while(o+8<=e){let size=u32(d,o),h=8;const type=s4(d,o+4);if(size===1){size=u32(d,o+8)*4294967296+u32(d,o+12);h=16;}else if(size===0)size=e-o;if(size<h||o+size>e)break;out.push({type,s:o+h,e:o+size,o});o+=size;}return out;}
  function rd(d,o,n){let v=0;for(let i=0;i<n;i++)v=v*256+d[o+i];return v;}
  function parse(buf){const d=new Uint8Array(buf),top=boxes(d,0,d.length);const meta=top.find(b=>b.type==='meta');if(!meta)throw new Error('不是 HEIC／HEIF 檔（找不到 meta）');
    const M=boxes(d,meta.s+4,meta.e),get=t=>M.find(b=>b.type===t);
    const pitm=get('pitm');let primary=null;if(pitm){const v=d[pitm.s];primary=v?u32(d,pitm.s+4):u16(d,pitm.s+4);}
    const items=new Map();const it=id=>{if(!items.has(id))items.set(id,{id,props:[],refs:{}});return items.get(id);};
    const iinf=get('iinf');if(iinf){const v=d[iinf.s],st=iinf.s+4+(v?4:2);for(const b of boxes(d,st,iinf.e)){if(b.type!=='infe')continue;const iv=d[b.s];let o=b.s+4;let id;if(iv>=2){if(iv===2){id=u16(d,o);o+=2;}else{id=u32(d,o);o+=4;}o+=2;it(id).type=s4(d,o);}}}
    const iloc=get('iloc');if(iloc){const v=d[iloc.s];let o=iloc.s+4;const os=d[o]>>4,ls=d[o]&15,bs=d[o+1]>>4,is=v>=1?d[o+1]&15:0;o+=2;const n=v<2?u16(d,o):u32(d,o);o+=v<2?2:4;
      for(let i=0;i<n;i++){const id=v<2?u16(d,o):u32(d,o);o+=v<2?2:4;let cm=0;if(v>=1){cm=u16(d,o)&15;o+=2;}o+=2;const base=rd(d,o,bs);o+=bs;const ec=u16(d,o);o+=2;const ex=[];
        for(let k=0;k<ec;k++){if(is)o+=is;const eo=rd(d,o,os);o+=os;const el=rd(d,o,ls);o+=ls;ex.push([base+eo,el]);}const I=it(id);I.cm=cm;I.ex=ex;}}
    const idat=get('idat');
    const iref=get('iref');if(iref){const v=d[iref.s];for(const b of boxes(d,iref.s+4,iref.e)){let o=b.s;const from=v?u32(d,o):u16(d,o);o+=v?4:2;const n=u16(d,o);o+=2;const to=[];for(let k=0;k<n;k++){to.push(v?u32(d,o):u16(d,o));o+=v?4:2;}(it(from).refs[b.type]=it(from).refs[b.type]||[]).push(...to);}}
    const iprp=get('iprp');if(iprp){const P=boxes(d,iprp.s,iprp.e),ipco=P.find(b=>b.type==='ipco'),props=ipco?boxes(d,ipco.s,ipco.e):[];
      for(const ipma of P.filter(b=>b.type==='ipma')){const v=d[ipma.s],fl=d[ipma.s+3];let o=ipma.s+4;const n=u32(d,o);o+=4;
        for(let i=0;i<n;i++){const id=v<1?u16(d,o):u32(d,o);o+=v<1?2:4;const c=d[o++];for(let k=0;k<c;k++){let x;if(fl&1){x=u16(d,o)&0x7fff;o+=2;}else{x=d[o++]&0x7f;}if(x&&props[x-1])it(id).props.push(props[x-1]);}}}}
    const dataOf=I=>{if(!I.ex)throw new Error('檔案裡找不到第 '+I.id+' 塊的資料');let n=0;for(const e of I.ex)n+=e[1];const out=new Uint8Array(n);let p=0;
      for(const[off,len]of I.ex){const src=I.cm===1?(idat?idat.s+off:-1):off;if(src<0||src+len>d.length)throw new Error('檔案不完整（資料超出檔案）');out.set(d.subarray(src,src+len),p);p+=len;}return out;};
    if(primary==null){const f=[...items.values()].find(x=>x.type==='hvc1'||x.type==='grid');primary=f&&f.id;}
    const P=items.get(primary);if(!P)throw new Error('找不到主要的圖');
    return{d,items,primary:P,dataOf,prop:(I,t)=>I.props.find(p=>p.type===t),exif:[...items.values()].find(x=>x.type==='Exif'&&x.refs&&0===0&&(x.refs.cdsc||[]).includes(P.id))||[...items.values()].find(x=>x.type==='Exif')};}
  function codecOf(d,h){const b1=d[h.s+1],ps=b1>>6,tier=(b1>>5)&1,prof=b1&31,comp=u32(d,h.s+2);let rev=0;for(let i=0;i<32;i++)if(comp&(1<<i))rev|=1<<(31-i);rev>>>=0;
    const cons=[];for(let i=0;i<6;i++)cons.push(d[h.s+6+i]);while(cons.length&&cons[cons.length-1]===0)cons.pop();
    return 'hvc1.'+(ps?String.fromCharCode(64+ps):'')+prof+'.'+rev.toString(16).toUpperCase()+'.'+(tier?'H':'L')+d[h.s+12]+(cons.length?'.'+cons.map(x=>x.toString(16).toUpperCase().padStart(2,'0')).join('.'):'');}
  async function decodeTiles(H,tiles){if(typeof VideoDecoder==='undefined')throw new Error('NOCODEC');const h=H.prop(tiles[0],'hvcC');if(!h)throw new Error('找不到 HEVC 設定（hvcC）');
    const codec=codecOf(H.d,h),description=H.d.slice(h.s,h.e);let ok=false;
    try{ok=(await VideoDecoder.isConfigSupported({codec,description})).supported;}catch(_){}
    if(!ok){try{ok=(await VideoDecoder.isConfigSupported({codec,description,hardwareAcceleration:'prefer-hardware'})).supported;}catch(_){}}
    if(!ok)throw new Error('NOCODEC');
    const frames=new Map();let err=null;const dec=new VideoDecoder({output:f=>{frames.set(f.timestamp,f);},error:e=>{err=e;}});
    dec.configure({codec,description,optimizeForLatency:true});
    tiles.forEach((t,i)=>dec.decode(new EncodedVideoChunk({type:'key',timestamp:i,data:H.dataOf(t)})));
    await dec.flush();try{dec.close();}catch(_){}if(err)throw err;return tiles.map((_,i)=>frames.get(i));}
  /* 自己的解碼器：每個 Worker 一次解一塊 */
  let pool=null,poolT=0;
  function getPool(n){clearTimeout(poolT);poolT=setTimeout(()=>{if(pool&&!pool.some(w=>w.job)){pool.forEach(w=>w.terminate());pool=null;}},60000);pool=pool||[];while(pool.length<n)pool.push(new Worker(SRC));return pool;}
  async function decodeOwn(H,tiles,color,put){const N=Math.min(tiles.length,Math.max(2,Math.min(12,(navigator.hardwareConcurrency||4)-1))),W=getPool(N).slice(0,N);let i=0,bad=null;
    await Promise.all(W.map(async w=>{while(i<tiles.length&&!bad){const k=i++,t=tiles[k],h=H.prop(t,'hvcC');if(!h){bad=new Error('找不到 HEVC 設定（hvcC）');break;}const data=H.dataOf(t);
      const r=await new Promise(ok=>{w.job=1;w.onmessage=e=>ok(e.data);w.onerror=e=>ok({err:'Worker '+(e.message||'開不起來')});w.postMessage({id:k,hv:H.d.slice(h.s,h.e),data,color},[data.buffer]);});w.job=0;if(r.err){bad=new Error(r.err);break;}put(k,new ImageData(r.px,r.w,r.h));}}));
    getPool(0);if(bad)throw bad;}
  function colorOf(H,I,t){const d=H.d,o={};for(const it of[I,t])for(const p of it.props)if(p.type==='colr'){const k=s4(d,p.s);if(k==='nclx'&&o.mx==null){o.mx=u16(d,p.s+8);o.full=d[p.s+10]>>7;o.pri=u16(d,p.s+4);}else if((k==='prof'||k==='rICC')&&o.p3==null){let a='';for(let i=p.s+4;i<p.e;i++)if(d[i]>31&&d[i]<127)a+=String.fromCharCode(d[i]);o.p3=/Display ?P3/.test(a);}}if(o.p3==null)o.p3=o.pri===12;return o;}
  function orient(c,H,I){const ord=I.props.filter(p=>p.type==='clap'||p.type==='irot'||p.type==='imir');const d=H.d;
    for(const p of ord){let n;
      if(p.type==='clap'){const r=k=>{const a=u32(d,p.s+k*8),b=u32(d,p.s+k*8+4)||1;return (a|0)/b;};const cw=r(0),ch=r(1),ho=r(2),vo=r(3);const x=Math.round((c.width-1)/2+ho-(cw-1)/2),y=Math.round((c.height-1)/2+vo-(ch-1)/2);
        n=document.createElement('canvas');n.width=Math.max(1,Math.round(cw));n.height=Math.max(1,Math.round(ch));n.getContext('2d').drawImage(c,-x,-y);}
      else if(p.type==='irot'){const a=d[p.s]&3;if(!a)continue;n=document.createElement('canvas');const sw=a%2;n.width=sw?c.height:c.width;n.height=sw?c.width:c.height;const g=n.getContext('2d');g.translate(n.width/2,n.height/2);g.rotate(-a*Math.PI/2);g.drawImage(c,-c.width/2,-c.height/2);}
      else{const ax=d[p.s]&1;n=document.createElement('canvas');n.width=c.width;n.height=c.height;const g=n.getContext('2d');if(ax===0){g.translate(c.width,0);g.scale(-1,1);}else{g.translate(0,c.height);g.scale(1,-1);}g.drawImage(c,0,0);}
      c=n;}return c;}
  async function decodeHeif(buf){const H=parseCached(buf),P=H.primary;let c;
    const grid=P.type==='grid';let W=0,Hh=0,cols=1,rows=1,ids=[P];
    if(grid){const g=H.dataOf(P),big=g[1]&1;rows=g[2]+1;cols=g[3]+1;W=big?u32(g,4):u16(g,4);Hh=big?u32(g,8):u16(g,6);ids=(P.refs.dimg||[]).map(id=>H.items.get(id));if(ids.length<rows*cols)throw new Error('格子數量不對（'+ids.length+'／'+rows*cols+'）');ids=ids.slice(0,rows*cols);}
    if(grid||P.type==='hvc1'){const col=colorOf(H,P,ids[0]);let x=null,tw=0,th=0;const open=(w,h,p3)=>{c=document.createElement('canvas');c.width=grid?W:w;c.height=grid?Hh:h;x=(p3&&c.getContext('2d',{colorSpace:'display-p3'}))||c.getContext('2d');tw=w;th=h;};
      try{await decodeOwn(H,ids,{mx:col.mx,full:col.full},(k,im)=>{if(!x)open(im.width,im.height,col.p3);let z=im;if(col.p3)try{z=new ImageData(im.data,im.width,im.height,{colorSpace:'display-p3'});}catch(_){}x.putImageData(z,k%cols*tw,(k/cols|0)*th);});
        if(col.p3){const n=document.createElement('canvas');n.width=c.width;n.height=c.height;n.getContext('2d').drawImage(c,0,0);c=n;}}
      catch(e){console.warn('自己的 HEVC 解碼',e.message);let fr;try{fr=await decodeTiles(H,ids);}catch(q){if(q.message==='NOCODEC')throw new Error('這張 HEIC 解不開（'+e.message+'）');throw q;}open(fr[0].displayWidth,fr[0].displayHeight,false);fr.forEach((f,k)=>{if(f){x.drawImage(f,k%cols*tw,(k/cols|0)*th);f.close();}});}}
    else throw new Error('這種 HEIF（'+(P.type||'?')+'）還不支援');
    return orient(c,H,P);}
  let LAST=null;function parseCached(buf){if(LAST&&LAST.buf===buf)return LAST.H;const H=parse(buf);LAST={buf,H};return H;}
  function exifOf(buf){try{const H=parseCached(buf);const E=H.exif;if(!E)return null;const e=H.dataOf(E);const off=u32(e,0);const t=e.slice(4+off);if(t.length<8)return null;
      /* 方向改成 1（畫面已經照 irot 轉正了） */
      const le=t[0]===0x49,r16=o=>le?t[o]|(t[o+1]<<8):(t[o]<<8)|t[o+1],r32=o=>le?(t[o]|(t[o+1]<<8)|(t[o+2]<<16)|(t[o+3]<<24))>>>0:u32(t,o);
      const ifd=r32(4);if(ifd+2<=t.length){const n=r16(ifd);for(let i=0;i<n;i++){const o=ifd+2+i*12;if(o+12>t.length)break;if(r16(o)===0x0112){if(le){t[o+8]=1;t[o+9]=0;}else{t[o+8]=0;t[o+9]=1;}}}}
      return t;}catch(_){return null;}}
  function withExif(jpg,tiff){if(!tiff||tiff.length>65000)return jpg;const head=new Uint8Array([0x45,0x78,0x69,0x66,0,0]),len=2+head.length+tiff.length;
    const seg=new Uint8Array(4+head.length+tiff.length);seg[0]=0xFF;seg[1]=0xE1;seg[2]=len>>8;seg[3]=len&255;seg.set(head,4);seg.set(tiff,4+head.length);
    let p=2;if(jpg[2]===0xFF&&jpg[3]===0xE0)p=4+((jpg[4]<<8)|jpg[5]);const out=new Uint8Array(jpg.length+seg.length);out.set(jpg.subarray(0,p),0);out.set(seg,p);out.set(jpg.subarray(p),p+seg.length);return out;}
  function hasAlpha(c){const k=Math.min(1,300/Math.max(c.width,c.height)),t=document.createElement('canvas');t.width=Math.max(1,c.width*k|0);t.height=Math.max(1,c.height*k|0);t.getContext('2d').drawImage(c,0,0,t.width,t.height);const d=t.getContext('2d').getImageData(0,0,t.width,t.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<250)return true;return false;}
  async function toCanvas(file){let bm=null;try{bm=await createImageBitmap(file);}catch(_){}
    if(bm){const c=document.createElement('canvas');c.width=bm.width;c.height=bm.height;c.getContext('2d').drawImage(bm,0,0);bm.close&&bm.close();return{c,native:true};}
    const buf=await file.arrayBuffer();return{c:await decodeHeif(buf),native:false,buf};}
  async function convert(file,o){o=o||{};const{c,buf}=await toCanvas(file);const a=hasAlpha(c),type=a?'image/png':'image/jpeg';
    const blob=await new Promise(r=>c.toBlob(r,type,o.quality||.93));let bytes=new Uint8Array(await blob.arrayBuffer());if(!a&&buf&&o.exif!==false)bytes=withExif(bytes,exifOf(buf));
    const name=(file.name||'photo').replace(/\.(heic|heif|hif)$/i,'')+(a?'.png':'.jpg');return new File([bytes],name,{type,lastModified:file.lastModified||Date.now()});}
  /* 相機原檔（v449）：調色工具自己沖；其他工具用到才載入 raw.js，先沖成一張原尺寸 JPG */
  const HERE=document.currentScript&&document.currentScript.src,isRaw=f=>!!f&&/\.(arw|sr2|dng|cr2|cr3|nef|nrw|raf|orf|rw2|pef|srw)$/i.test(f.name||'')&&(!window.rabyRaw||window.__rawLazy),need=f=>isHeic(f)||isRaw(f);let rawP=null;
  const sayWhat=l=>{const n=l.filter(need).length;return l.some(isRaw)?`正在沖 ${n} 張相機原檔…`:`正在轉換 ${n} 張 iPhone 照片（HEIC）…`;};
  const loadRaw=()=>rawP||(rawP=new Promise((ok,no)=>{const c=document.createElement('script');c.src=new URL('raw.js?v=502',HERE).href;window.__rawLazy=true;c.onload=()=>ok(window.rabyRaw);c.onerror=()=>{rawP=null;no(new Error('沒有載入成功，請檢查網路'));};document.head.append(c);}));
  async function convRaw(f){const r=await(await loadRaw()).toJpg(f);return r;}
  async function fix(files){const out=[],bad=[];for(const f of files){if(isRaw(f)){try{out.push(await convRaw(f));}catch(e){bad.push((f.name||'')+'：'+e.message);}continue;}if(!isHeic(f)){out.push(f);continue;}try{out.push(await convert(f));}catch(e){bad.push((f.name||'')+'：'+e.message);}}return{files:out,bad};}
  const say=m=>{try{if(typeof toast==='function')return toast(m);}catch(_){}const d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;left:50%;bottom:60px;transform:translateX(-50%);background:#222;color:#fff;padding:10px 14px;border-radius:10px;z-index:9999;max-width:70vw;font-size:13px';document.body.append(d);setTimeout(()=>d.remove(),6000);};
  /* 選檔：input[type=file] 的 change */
  const onPick=async e=>{const inp=e.target;if(!inp||inp.type!=='file'||inp.__heicPass||!inp.files||![...inp.files].some(need))return;
    e.stopImmediatePropagation();say(sayWhat([...inp.files]));const r=await fix([...inp.files]);if(r.bad.length)say(r.bad.join('；'));
    if(!r.files.length)return;const dt=new DataTransfer();r.files.forEach(f=>dt.items.add(f));inp.files=dt.files;inp.__heicPass=true;try{inp.dispatchEvent(new Event('change',{bubbles:true}));}finally{inp.__heicPass=false;}};document.addEventListener('change',onPick,true);
  /* 拖檔進來：drop */
  window.addEventListener('drop',async e=>{if(e.__heicPass||!e.dataTransfer||!e.dataTransfer.files||![...e.dataTransfer.files].some(need))return;
    e.preventDefault();e.stopImmediatePropagation();const tgt=e.target,cx=e.clientX,cy=e.clientY,fl={bubbles:true,cancelable:true,clientX:cx,clientY:cy,shiftKey:e.shiftKey,altKey:e.altKey,ctrlKey:e.ctrlKey};
    say(sayWhat([...e.dataTransfer.files]));const r=await fix([...e.dataTransfer.files]);if(r.bad.length)say(r.bad.join('；'));if(!r.files.length)return;
    const dt=new DataTransfer();r.files.forEach(f=>dt.items.add(f));const ev=new DragEvent('drop',{...fl,dataTransfer:dt});ev.__heicPass=true;(tgt&&tgt.isConnected?tgt:document.body).dispatchEvent(ev);},true);
  /* 讓選檔視窗看得到 .heic */
  const fixA=i=>{const a=i.getAttribute('accept');if(a&&/image|\.(jpe?g|png)/i.test(a)&&!/heic/i.test(a))i.setAttribute('accept',a+',.heic,.heif,.hif,image/heic,image/heif'+(/\.arw/i.test(a)?'':',.arw,.sr2,.dng,.cr2,.cr3,.nef,.nrw,.raf,.orf,.rw2,.pef,.srw'));};
  const addAccept=()=>document.querySelectorAll('input[type=file][accept]').forEach(fixA);
  /* 臨時做出來、沒放進頁面的選檔（換圖片那種）：按下去之前補上 */
  const _ck=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type==='file'){fixA(this);if(!this.isConnected&&!this.__heicOn){this.__heicOn=1;this.addEventListener('change',onPick,true);}}return _ck.call(this);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addAccept);else addAccept();setTimeout(addAccept,1500);
  window.rabyHeic={isHeic,parse,codecOf:(H,I)=>codecOf(H.d,H.prop(I,'hvcC')),decode:async f=>(await toCanvas(f)).c,convert,fix,exifOf,decodeHeif};
})();
