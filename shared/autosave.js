'use strict';
/* 自動存檔：存在這台電腦的瀏覽器裡（IndexedDB），分頁當掉或不小心關掉後可以接著做。
   用法：const auto=rabyAuto('pr',{save:()=>({data,files})或 null, load:async({data,files})=>{}});改動後呼叫 auto.touch()。
   大檔案（影片、照片）只存一次，之後每次只重寫小小的編輯內容。 */
window.rabyAuto=function(key,o){
  const DB=()=>new Promise((res,rej)=>{const r=indexedDB.open('raby-auto',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const tx=async(mode,fn)=>{const d=await DB();return new Promise((res,rej)=>{const t=d.transaction('kv',mode),st=t.objectStore('kv');let out;fn(st,v=>{out=v;});t.oncomplete=()=>{d.close();res(out);};t.onerror=t.onabort=()=>{d.close();rej(t.error||new Error('存檔被中斷'));};});};
  const fkey=f=>key+'/f/'+f.name+'/'+f.size+'/'+(f.lastModified||0);
  const say=m=>{if(typeof window.toast==='function')window.toast(m);};
  const hm=ts=>{const d=new Date(ts),p=n=>String(n).padStart(2,'0'),same=new Date().toDateString()===d.toDateString();return(same?'今天 ':(d.getMonth()+1)+'/'+d.getDate()+' ')+p(d.getHours())+':'+p(d.getMinutes());};
  let timer=0,running=false,again=false,warned=false,stored=null,loading=false;
  function mark(ts){let m=document.querySelector('#autoMark');if(!m){const b=document.querySelector('#navBtn');if(!b)return;m=document.createElement('span');m.id='autoMark';m.style.cssText='margin-left:8px;font-size:11px;color:#8a8d98;white-space:nowrap';m.title='存在這台電腦的瀏覽器裡。清除瀏覽器資料會不見，重要的東西請另外按「儲存專案」或匯出';b.parentNode.append(m);}m.textContent='已自動存檔 '+hm(ts).replace('今天 ','');}
  async function flush(){if(loading)return;if(running){again=true;return;}running=true;
    try{const s=await o.save();if(s){const files=(s.files||[]).filter(Boolean),keys=files.map(fkey);
        /* 每次都重新看資料庫裡真的有哪些檔（另一個分頁可能刪過），少了就補回去 */
        stored=new Set(await tx('readonly',(st,set)=>{const r=st.getAllKeys(IDBKeyRange.bound(key+'/f/',key+'/f/\uffff'));r.onsuccess=()=>set(r.result);}));
        for(let i=0;i<files.length;i++)if(!stored.has(keys[i])){await tx('readwrite',st=>{st.put(files[i],keys[i]);});stored.add(keys[i]);}
        const ts=Date.now();await tx('readwrite',st=>{st.put({ts,data:s.data,keys},key);for(const k of[...stored])if(!keys.includes(k)){st.delete(k);stored.delete(k);}});mark(ts);}}
    catch(e){if(!warned){warned=true;say('自動存檔沒有成功（素材太大或這台電腦空間不夠）。請記得自己按儲存或匯出');}}
    running=false;if(again){again=false;touch();}}
  let touch=function(){clearTimeout(timer);timer=setTimeout(flush,o.delay||1500);};
  const peek=()=>tx('readonly',(st,set)=>{const r=st.get(key);r.onsuccess=()=>set(r.result||null);}).catch(()=>null);
  async function restore(){const v=await peek();if(!v)return false;loading=true;try{const files=[];for(const k of v.keys||[]){const f=await tx('readonly',(st,set)=>{const r=st.get(k);r.onsuccess=()=>set(r.result);});if(f)files.push(f);}await o.load({data:v.data,files});}finally{loading=false;}touch();return true;}
  async function offer(){const v=await peek(),box=document.querySelector('#welcome .wbox');if(!v||!box||document.querySelector('#autoResume'))return;const b=document.createElement('button');b.id='autoResume';b.className='pri';b.textContent='接著上次沒做完的（'+hm(v.ts)+' 自動存的）';b.style.cssText='display:block;width:100%;margin:0 0 16px;padding:12px;font-size:15px';
    b.onclick=async()=>{b.disabled=true;b.textContent='正在接回上次的內容…';try{await restore();b.remove();say('已接回上次的內容');}catch(e){b.disabled=false;b.textContent='接回失敗：'+e.message;}};box.prepend(b);}
  /* 同一個工具開了兩個分頁：提醒使用者自動存檔只會留最後動的那一個 */
  let bc=null,dirty=false;try{bc=new BroadcastChannel('raby-auto-'+key);bc.onmessage=e=>{if(e.data==='hi'&&dirty)bc.postMessage('busy');if((e.data==='busy'||(e.data==='hi'&&dirty))&&!warnedTab){warnedTab=true;say('你另外還開著一個同樣的分頁：自動存檔只會留「最後動到的那一個」，重要的請按儲存專案');}};}catch(e){}
  let warnedTab=false;const touch0=touch;touch=function(){if(!dirty){dirty=true;try{bc&&bc.postMessage('hi');}catch(e){}}touch0();};
  addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);flush();}});
  setTimeout(offer,0);
  return{touch,flush,restore,peek,offer};
};
