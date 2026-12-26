'use strict';
/* 自動存檔：存在這台電腦的瀏覽器裡（IndexedDB），分頁當掉或不小心關掉後可以接著做。
   用法：const auto=rabyAuto('pr',{save:()=>({data,files})或 null, load:async({data,files})=>{}});改動後呼叫 auto.touch()。
   大檔案（影片、照片）只存一次，之後每次只重寫小小的編輯內容。 */
/* v440 大檔不再複製：以前每支影片都整支複製進瀏覽器，幾 GB 的檔會讓硬碟忙很久。
   工具設 handles:true 時，100MB 以上的檔案只記「它在電腦的哪裡」（Chrome／Edge 的檔案代號），接回時請使用者按允許再讀原檔；
   拿不到代號（Safari、別的方式放進來）的照舊複製。rabyBig.put/get 是另一個小倉庫：預覽小檔做過一次就留著，最多 3GB，太舊的先丟。 */
window.rabyBig=(function(){
  const MIN=100e6,H=new Map(),k=f=>f.name+'|'+f.size+'|'+(f.lastModified||0);
  const db=()=>new Promise((res,rej)=>{const r=indexedDB.open('raby-big',1);r.onupgradeneeded=()=>{r.result.createObjectStore('h');r.result.createObjectStore('px');r.result.createObjectStore('pi');};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const tx=async(st,mode,fn)=>{const d=await db();try{return await new Promise((res,rej)=>{const t=d.transaction(st,mode);let v;fn(t,x=>{v=x;});t.oncomplete=()=>res(v);t.onerror=t.onabort=()=>rej(t.error||new Error('存不進去'));});}finally{d.close();}};
  const note=async(f,h)=>{if(f&&h&&f.size>MIN)H.set(k(f),h);};
  /* 拖進來的檔案：趁還在 drop 事件裡把代號要到手（事件結束就拿不到） */
  addEventListener('drop',e=>{const dt=e.dataTransfer;if(!dt||!dt.items||!dt.items.length||!DataTransferItem.prototype.getAsFileSystemHandle)return;for(const it of dt.items)if(it.kind==='file'){const f=it.getAsFile();if(f&&f.size>MIN)it.getAsFileSystemHandle().then(h=>note(f,h)).catch(()=>{});}},true);
  /* 按「匯入」時改用會給代號的選檔視窗；不支援或出錯就照舊 */
  function hook(inp,types){if(!window.showOpenFilePicker||(navigator.webdriver&&!window.__pickTest))return;inp.addEventListener('click',e=>{e.preventDefault();showOpenFilePicker({multiple:inp.multiple,types}).then(async hs=>{const dt=new DataTransfer();for(const h of hs){const f=await h.getFile();await note(f,h);dt.items.add(f);}inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));}).catch(er=>{if(er&&er.name==='AbortError')return;const c=inp.cloneNode();c.onchange=()=>{inp.files=c.files;inp.dispatchEvent(new Event('change',{bubbles:true}));};c.click();});});}
  return{MIN,note,hook,has:f=>f.size>MIN&&H.has(k(f)),
    keep:(keys,files)=>tx('h','readwrite',t=>{const s=t.objectStore('h');for(const f of files)s.put(H.get(k(f)),k(f));const r=s.getAllKeys();r.onsuccess=()=>{for(const x of r.result)if(!keys.includes(x))s.delete(x);};}),
    key:k,
    /* 接回：要在使用者按下按鈕之後叫，瀏覽器才肯跳「允許讀取」 */
    async open(keys){const hs=await tx('h','readonly',(t,set)=>{const o=[];set(o);for(const x of keys){const r=t.objectStore('h').get(x);r.onsuccess=()=>{if(r.result)o.push([x,r.result]);};}}),out=[],miss=keys.filter(x=>!hs.some(h=>h[0]===x));for(const[x,h]of hs){try{let p=h.queryPermission?await h.queryPermission({mode:'read'}):'granted';if(p!=='granted')p=await h.requestPermission({mode:'read'});if(p!=='granted')throw 0;const f=await h.getFile();H.set(k(f),h);out.push(f);}catch(e){miss.push(x);}}return{files:out,miss:miss.map(x=>x.split('|')[0])};},
    get:async f=>{try{const v=await tx(['px','pi'],'readwrite',(t,set)=>{const r=t.objectStore('px').get(k(f));r.onsuccess=()=>{if(r.result){set(r.result);t.objectStore('pi').put({n:r.result.size,ts:Date.now()},k(f));}};});return v||null;}catch(e){return null;}},
    put:async(f,b)=>{try{await tx(['px','pi'],'readwrite',t=>{const X=t.objectStore('px'),I=t.objectStore('pi');X.put(b,k(f));I.put({n:b.size,ts:Date.now()},k(f));const all=[];I.openCursor().onsuccess=e=>{const c=e.target.result;if(c){all.push([c.key,c.value]);c.continue();return;}all.sort((a,b)=>b[1].ts-a[1].ts);let n=0;for(const[q,v]of all){n+=v.n;if(n>3e9){X.delete(q);I.delete(q);}}};});}catch(e){}}};
})();
window.rabyAuto=function(key,o){
  const DB=()=>new Promise((res,rej)=>{const r=indexedDB.open('raby-auto',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const tx=async(mode,fn)=>{const d=await DB();return new Promise((res,rej)=>{const t=d.transaction('kv',mode),st=t.objectStore('kv');let out;fn(st,v=>{out=v;});t.oncomplete=()=>{d.close();res(out);};t.onerror=t.onabort=()=>{d.close();rej(t.error||new Error('存檔被中斷'));};});};
  const fkey=f=>key+'/f/'+f.name+'/'+f.size+'/'+(f.lastModified||0);
  const say=m=>{if(typeof window.toast==='function')window.toast(m);};
  const hm=ts=>{const d=new Date(ts),p=n=>String(n).padStart(2,'0'),same=new Date().toDateString()===d.toDateString();return(same?'今天 ':(d.getMonth()+1)+'/'+d.getDate()+' ')+p(d.getHours())+':'+p(d.getMinutes());};
  let timer=0,running=false,again=false,warned=false,stored=null,loading=false;
  function mark(ts){let m=document.querySelector('#autoMark');if(!m){const b=document.querySelector('#navBtn');if(!b)return;m=document.createElement('span');m.id='autoMark';m.style.cssText='margin-left:8px;font-size:11px;color:#8a8d98;white-space:nowrap';m.title='存在這台電腦的瀏覽器裡。清除瀏覽器資料會不見，重要的東西請另外按「儲存專案」或匯出';const M=[...document.querySelectorAll('#top .cmpM')].pop();/* 放在選單後面：不然字一出現，選單會往右跳，正要點的就點錯 */if(M&&M.parentNode!==b.parentNode)M.after(m);else b.parentNode.append(m);}m.textContent='已自動存檔 '+hm(ts).replace('今天 ','');}
  async function flush(){if(loading)return;if(running){again=true;return;}running=true;
    try{const s=await o.save();if(s){const all=(s.files||[]).filter(Boolean);
        /* 每次都重新看資料庫裡真的有哪些檔（另一個分頁可能刪過），少了就補回去 */
        stored=new Set(await tx('readonly',(st,set)=>{const r=st.getAllKeys(IDBKeyRange.bound(key+'/f/',key+'/f/\uffff'));r.onsuccess=()=>set(r.result);}));
        /* 記得住位置的大檔不複製（以前已經複製過的就繼續用那份） */
        const byH=o.handles?all.filter(f=>rabyBig.has(f)&&!stored.has(fkey(f))):[],files=all.filter(f=>!byH.includes(f)),keys=files.map(fkey),hk=byH.map(rabyBig.key);if(o.handles)await rabyBig.keep(hk,byH);
        for(let i=0;i<files.length;i++)if(!stored.has(keys[i])){await tx('readwrite',st=>{st.put(files[i],keys[i]);});stored.add(keys[i]);}
        const ts=Date.now();await tx('readwrite',st=>{st.put({ts,data:s.data,keys,hk},key);for(const k of[...stored])if(!keys.includes(k)){st.delete(k);stored.delete(k);}});mark(ts);}}
    catch(e){if(!warned){warned=true;say('自動存檔沒有成功（素材太大或這台電腦空間不夠）。請記得自己按儲存或匯出');}}
    running=false;if(again){again=false;touch();}}
  /* 手還在動就先不存（大檔存一次會停一下），停手 0.9 秒再存；最多等 15 秒 */let first=0;const go=()=>{if(window.rabyIdle&&rabyIdle()<900&&performance.now()-first<15000){timer=setTimeout(go,300);return;}first=0;flush();};
  let touch=function(){clearTimeout(timer);if(!first)first=performance.now();timer=setTimeout(go,o.delay||1500);};
  const peek=()=>tx('readonly',(st,set)=>{const r=st.get(key);r.onsuccess=()=>set(r.result||null);}).catch(()=>null);
  async function restore(){const v=await peek();if(!v)return false;loading=true;try{const files=[];for(const k of v.keys||[]){const f=await tx('readonly',(st,set)=>{const r=st.get(k);r.onsuccess=()=>set(r.result);});if(f)files.push(f);}if(v.hk&&v.hk.length){const r=await rabyBig.open(v.hk);files.push(...r.files);if(r.miss.length)setTimeout(()=>say('有 '+r.miss.length+' 個大檔要重新選一次（沒有允許讀取，或檔案搬走了）：'+r.miss.slice(0,3).join('、')),3000);}await o.load({data:v.data,files});}finally{loading=false;}touch();return true;}
  async function offer(){const v=await peek(),box=document.querySelector('#welcome .wbox');if(!v||!box||document.querySelector('#autoResume'))return;const b=document.createElement('button');b.id='autoResume';b.className='pri';b.textContent='接著上次沒做完的（'+hm(v.ts)+' 自動存的）';b.style.cssText='display:block;width:100%;margin:0 0 16px;padding:12px;font-size:15px';
    b.onclick=async()=>{b.disabled=true;b.textContent='正在接回上次的內容…';try{await restore();b.remove();say('已接回上次的內容');}catch(e){b.disabled=false;b.textContent='接回失敗：'+e.message;}};box.prepend(b);}
  /* 同一個工具開了兩個分頁：提醒使用者自動存檔只會留最後動的那一個 */
  let bc=null,dirty=false;try{bc=new BroadcastChannel('raby-auto-'+key);bc.onmessage=e=>{if(e.data==='hi'&&dirty)bc.postMessage('busy');if((e.data==='busy'||(e.data==='hi'&&dirty))&&!warnedTab){warnedTab=true;say('你另外還開著一個同樣的分頁：自動存檔只會留「最後動到的那一個」，重要的請按儲存專案');}};}catch(e){}
  let warnedTab=false;const touch0=touch;touch=function(){if(!dirty){dirty=true;try{bc&&bc.postMessage('hi');}catch(e){}}touch0();};
  addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);flush();}});
  setTimeout(offer,0);
  return{touch,flush,restore,peek,offer};
};
