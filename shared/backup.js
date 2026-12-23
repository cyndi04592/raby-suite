'use strict';
/* 搬家／備份：把這個網址在這台電腦瀏覽器裡存的東西（自動存檔、品牌色票、簽名印章庫、各工具設定）打包成一個檔案，
   到新網址（或另一台電腦）再還原。AI 金鑰、去背服務金鑰不打包（安全起見，搬過去要重新輸入）。
   檔案格式：'RABYBK01' + 4 位元組標頭長度 + 標頭 JSON + 依序接上的原檔（影片、照片）。
   打字用：rabyBackup.save({media:true})、rabyBackup.restore(file) */
(function(){
  if(window.rabyBackup)return;
  const DBS=[['raby-auto','kv'],['raby-ps','kv']],SECRET=new Set(['raby_ai_cfg','raby_ps_api']);
  const say=m=>{if(typeof window.toast==='function')window.toast(m);else console.log(m);};
  const openDB=(name,store,create)=>new Promise((res,rej)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>{if(!create){r.transaction.abort();return;}r.result.createObjectStore(store);};r.onsuccess=()=>res(r.result);r.onerror=()=>res(null);r.onblocked=()=>res(null);});
  async function dbAll(name,store){let d=null;try{d=await openDB(name,store,false);}catch(e){}if(!d||!d.objectStoreNames.contains(store)){if(d)d.close();return[];}
    return new Promise(res=>{const out=[],t=d.transaction(store,'readonly'),st=t.objectStore(store),c=st.openCursor();c.onsuccess=()=>{const cur=c.result;if(cur){out.push([cur.key,cur.value]);cur.continue();}};t.oncomplete=()=>{d.close();res(out);};t.onerror=()=>{d.close();res(out);};});}
  /* 把值裡面的檔案換成編號，其他照 JSON 存 */
  function enc(v,blobs,media){if(v instanceof Blob){if(!media&&v.size>2e6&&/^(video|audio)\//.test(v.type||''))return{__skip:1,name:v.name||'',type:v.type,size:v.size};blobs.push(v);return{__blob:blobs.length-1,type:v.type,name:v instanceof File?v.name:null,lm:v instanceof File?v.lastModified:null};}
    if(v instanceof ArrayBuffer){blobs.push(new Blob([v]));return{__ab:blobs.length-1};}
    if(ArrayBuffer.isView(v)){blobs.push(new Blob([v]));return{__ta:blobs.length-1,t:v.constructor.name};}
    if(Array.isArray(v))return v.map(x=>enc(x,blobs,media));if(v instanceof Map)return{__map:[...v].map(p=>enc(p,blobs,media))};if(v instanceof Set)return{__set:[...v].map(x=>enc(x,blobs,media))};if(v instanceof Date)return{__date:v.getTime()};
    if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v))o[k]=enc(v[k],blobs,media);return o;}return v;}
  async function dec(v,get){if(Array.isArray(v)){const a=[];for(const x of v)a.push(await dec(x,get));return a;}
    if(v&&typeof v==='object'){if('__blob'in v){const b=get(v.__blob,v.type);return v.name!=null?new File([b],v.name,{type:v.type,lastModified:v.lm||Date.now()}):b;}
      if('__ab'in v)return await get(v.__ab).arrayBuffer();if('__ta'in v){const C=self[v.t]||Uint8Array;return new C(await get(v.__ta).arrayBuffer());}
      if('__map'in v)return new Map(await dec(v.__map,get));if('__set'in v)return new Set(await dec(v.__set,get));if('__date'in v)return new Date(v.__date);if('__skip'in v)return null;
      const o={};for(const k of Object.keys(v))o[k]=await dec(v[k],get);return o;}return v;}
  async function build(opt){const media=!opt||opt.media!==false,blobs=[],h={v:1,from:location.origin,date:new Date().toISOString(),ls:{},idb:{},blobs:[]};
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^raby/.test(k)&&!SECRET.has(k))h.ls[k]=localStorage.getItem(k);}
    for(const[name,store]of DBS){const rows=await dbAll(name,store);if(rows.length)h.idb[name]={store,rows:rows.map(([k,v])=>[k,enc(v,blobs,media)])};}
    h.blobs=blobs.map(b=>b.size);const hj=new TextEncoder().encode(JSON.stringify(h)),len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,hj.length,true);
    return new Blob([new TextEncoder().encode('RABYBK01'),len,hj,...blobs],{type:'application/octet-stream'});}
  async function sizeInfo(){let all=0,med=0;for(const[name,store]of DBS)for(const[,v]of await dbAll(name,store)){const walk=x=>{if(x instanceof Blob){all+=x.size;if(x.size>2e6&&/^(video|audio)\//.test(x.type||''))med+=x.size;}else if(x&&typeof x==='object')for(const k of Object.keys(x))walk(x[k]);};walk(v);}return{all,med};}
  const mb=n=>n>1e9?(n/1073741824).toFixed(1)+' GB':(n/1048576).toFixed(n<1048576?2:1)+' MB';
  const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}`;};
  async function save(opt){const b=await build(opt);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='raby-備份-'+stamp()+'.rabybackup';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return b.size;}
  async function restore(file){const head=new Uint8Array(await file.slice(0,12).arrayBuffer());if(new TextDecoder().decode(head.subarray(0,8))!=='RABYBK01')throw new Error('這不是RiDEA 的備份檔');
    const n=new DataView(head.buffer).getUint32(8,true),h=JSON.parse(new TextDecoder().decode(await file.slice(12,12+n).arrayBuffer()));const offs=[];let p=12+n;for(const s of h.blobs){offs.push(p);p+=s;}
    const get=(i,type)=>file.slice(offs[i],offs[i]+h.blobs[i],type||'');
    for(const[k,v]of Object.entries(h.ls||{}))if(!SECRET.has(k))try{localStorage.setItem(k,v);}catch(e){}
    let rows=0;for(const[name,o]of Object.entries(h.idb||{})){if(!DBS.some(d=>d[0]===name))continue;const vals=[];for(const[k,v]of o.rows)vals.push([k,await dec(v,get)]);
      const d=await openDB(name,o.store,true);if(!d)throw new Error('瀏覽器的資料庫打不開，請關掉其他 RiDEA 分頁再試');
      await new Promise((res,rej)=>{const t=d.transaction(o.store,'readwrite'),st=t.objectStore(o.store);for(const[k,v]of vals){if(v!=null){st.put(v,k);rows++;}}t.oncomplete=()=>{d.close();res();};t.onerror=t.onabort=()=>{d.close();rej(t.error||new Error('寫入失敗（電腦空間可能不夠）'));};});}
    return{from:h.from,date:h.date,rows,keys:Object.keys(h.ls||{}).length};}
  /* 畫面：一個小對話框 */
  async function openUI(){const d=document.createElement('dialog');d.id='rabyBackupDlg';d.style.cssText='background:#26272d;color:#e6e7ea;border:1px solid #3b3d47;border-radius:12px;padding:18px;max-width:440px;font:13px/1.6 "Noto Sans TC","Microsoft JhengHei",sans-serif';
    d.innerHTML=`<h3 style="margin:0 0 8px">搬家／備份資料</h3><p style="color:#9a9ca6;margin:0 0 10px">自動存檔、品牌色票、簽名印章、各工具設定，都只存在<b>這個網址、這台電腦</b>的瀏覽器裡。換網址或換電腦前，先在這裡存一個備份檔，到新的地方按「從備份還原」。<br>AI 金鑰不會放進備份，搬過去要重新輸入。</p>
      <label style="display:flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" id="bkMedia" checked> 連影片、音樂原檔一起備份 <span id="bkSize" style="color:#9a9ca6"></span></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button id="bkSave" style="background:#3d7bff;color:#fff;border:0;border-radius:6px;padding:7px 12px;cursor:pointer">存成備份檔</button><button id="bkLoad" style="background:#2f3038;color:#e6e7ea;border:1px solid #3b3d47;border-radius:6px;padding:7px 12px;cursor:pointer">從備份還原</button><span style="flex:1"></span><button id="bkClose" style="background:#2f3038;color:#e6e7ea;border:1px solid #3b3d47;border-radius:6px;padding:7px 12px;cursor:pointer">關閉</button></div>
      <p id="bkMsg" style="color:#9a9ca6;margin:10px 0 0;min-height:1em"></p>`;
    document.body.append(d);d.showModal();const $=s=>d.querySelector(s),msg=t=>{$('#bkMsg').textContent=t;};d.addEventListener('close',()=>d.remove());$('#bkClose').onclick=()=>d.close();
    sizeInfo().then(s=>{$('#bkSize').textContent=s.med?`（約 ${mb(s.all)}；不含的話約 ${mb(s.all-s.med)}，搬過去要重新拖影片進來）`:`（約 ${mb(s.all)}）`;});
    $('#bkSave').onclick=async()=>{msg('打包中…');try{const n=await save({media:$('#bkMedia').checked});msg(`已存好備份檔（${mb(n)}），在「下載」資料夾。`);}catch(e){msg('備份失敗：'+e.message);}};
    $('#bkLoad').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='.rabybackup';i.onchange=async()=>{const f=i.files[0];if(!f)return;msg('還原中…');
      try{const r=await restore(f);msg(`已還原（${r.rows} 筆存檔、${r.keys} 項設定，來自 ${r.from}）。重新整理這一頁就會看到。`);}catch(e){msg('還原失敗：'+e.message);}};i.click();};}
  window.rabyBackup={save,restore,build,openUI};
})();
