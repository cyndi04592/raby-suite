/* v485 修圖、剪輯、動態、調色直接放 .ai、.eps、PDF（nav.js 自動載入，向量、PDF、文件、試算表自己會開，不用這個）
   做法跟 heic.js 一樣：選檔、拖檔進來時先攔下，轉好再送一次，所以各工具的匯入程式不用改。
   修圖拿到的是 SVG（變成向量物件，放大不會糊），剪輯和動態拿到透明底的 PNG（長邊 3000）。
   讀檔用向量工具那一套（vecin.js、eps.js），用到才載入。 */
(function(){
  const ME=document.currentScript&&document.currentScript.src,page=(location.pathname.split('/').pop()||'').replace(/\.html$/,'');if(!/^(ps|pr|ae|lr)$/.test(page))return;
  const need=f=>!!f&&/\.(ai|ait|eps|epsf|pdf)$/i.test(f.name||''),say=m=>{try{toast(m);}catch(e){}};let P=null;
  const one=n=>new Promise((ok,no)=>{const c=document.createElement('script'),u=new URL(n,ME);u.search=new URL(ME).search;c.src=u.href;c.onload=ok;c.onerror=()=>no(new Error('沒有載入成功，請檢查網路'));document.head.append(c);});
  const load=()=>P||(P=(async()=>{if(!window.rabyBool)await one('pathbool.js');if(!window.rabyVecIn)await one('vecin.js');if(!window.rabyEps)await one('eps.js');return window.rabyVecIn;})().catch(e=>{P=null;throw e;}));
  const png=async(svg)=>{const u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'})),im=new Image();try{await new Promise((ok,no)=>{im.onload=ok;im.onerror=()=>no(new Error('畫不出來'));im.src=u;});const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext('2d');if(page==='lr'){x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);}/* 調色當照片用，墊白底 */x.drawImage(im,0,0);return await new Promise(r=>c.toBlob(r,'image/png'));}finally{URL.revokeObjectURL(u);}};
  /* 一個檔案 → 一個或好幾個（每頁一個）；o.pages 不給時多頁會問 */
  async function convert(f,o={}){const V=await load(),d=await V.openDoc(f),n=d.pages.length,nm=f.name.replace(/\.[^.]+$/,'');let pg=o.pages!=null?V.parsePages(o.pages,n):[0];if(o.pages==null&&n>1){const v=await rabyAsk(`「${f.name}」有 ${n} 頁，要放哪幾頁？（例如 1 或 1-3）`,'1');if(v==null)return[];pg=V.parsePages(v,n);}if(!pg.length)throw new Error('沒有這一頁（這個檔案有 '+n+' 頁）');const out=[],notes=new Set();
    for(const i of pg.slice(0,30)){const g=await V.pagePrims(d,i);if(!g.prims.length)throw new Error('這個檔案裡沒有看到任何圖形');g.notes.forEach(t=>notes.add(t));const k=Math.max(1,(page==='ps'?2000:3000)/Math.max(g.w,g.h)),svg=V.toSVG(g.prims,g.w,g.h,k),name=nm+(pg.length>1?'-'+(i+1):'');out.push(page==='ps'?new File([svg],name+'.svg',{type:'image/svg+xml'}):new File([await png(svg)],name+'.png',{type:'image/png'}));}
    if(notes.size)setTimeout(()=>say(f.name+'：'+[...notes].join('；')),2500);return out;}
  async function fix(files){const out=[],bad=[];for(const f of files){if(!need(f)){out.push(f);continue;}try{out.push(...await convert(f));}catch(e){console.warn(e);bad.push(f.name+'：'+e.message);}}return{files:out,bad};}
  const tell=l=>say('正在打開 '+l.filter(need).map(f=>f.name).slice(0,2).join('、')+'…');
  const onPick=async e=>{const inp=e.target;if(!inp||inp.type!=='file'||inp.__vecPass||!inp.files||![...inp.files].some(need))return;e.stopImmediatePropagation();const l=[...inp.files];tell(l);const r=await fix(l);if(r.bad.length)say(r.bad.join('；'));if(!r.files.length)return;const dt=new DataTransfer();r.files.forEach(f=>dt.items.add(f));inp.files=dt.files;inp.__vecPass=true;try{inp.dispatchEvent(new Event('change',{bubbles:true}));}finally{inp.__vecPass=false;}};
  document.addEventListener('change',onPick,true);
  window.addEventListener('drop',async e=>{if(e.__vecPass||!e.dataTransfer||![...e.dataTransfer.files].some(need))return;e.preventDefault();e.stopImmediatePropagation();const t=e.target,k={bubbles:true,cancelable:true,clientX:e.clientX,clientY:e.clientY,shiftKey:e.shiftKey,altKey:e.altKey,ctrlKey:e.ctrlKey},l=[...e.dataTransfer.files];tell(l);const r=await fix(l);if(r.bad.length)say(r.bad.join('；'));if(!r.files.length)return;
    const dt=new DataTransfer();r.files.forEach(f=>dt.items.add(f));const ev=new DragEvent('drop',{...k,dataTransfer:dt});ev.__vecPass=true;(t&&t.isConnected?t:document.body).dispatchEvent(ev);},true);
  const fixA=i=>{const a=i.getAttribute('accept');if(a&&/image/i.test(a)&&!/\.eps/i.test(a))i.setAttribute('accept',a+',.ai,.eps,.pdf');};
  const _ck=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type==='file'){fixA(this);if(!this.isConnected&&!this.__vecOn){this.__vecOn=1;this.addEventListener('change',onPick,true);}}return _ck.call(this);};
  const all=()=>document.querySelectorAll('input[type=file][accept]').forEach(fixA);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',all);else all();setTimeout(all,1600);
  window.rabyVecFile={need,convert,load};
})();
