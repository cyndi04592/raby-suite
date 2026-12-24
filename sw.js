/* v454 手機用：把程式檔存在手機裡，第二次打開不用再下載，沒網路也開得了（由 shared/mobile.js 註冊，電腦不會用到）。
   只碰這個網站自己的程式檔，照片、影片、AI 連線一律不經過這裡。
   - 帶 ?v=版本 的 js／css／圖示：有存就用存的（換版本網址就不一樣，所以不會拿到舊的）。
   - 網頁本身（.html）：先問網路，3 秒沒回應或沒網路才用存的，所以上線後打開就是新版。
   只留最近兩版。 */
const NAME='ridea-app',KEEP=2;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const ver=u=>+(new URL(u).searchParams.get('v')||0);
async function trim(c){const ks=await c.keys(),vs=[...new Set(ks.map(k=>ver(k.url)).filter(Boolean))].sort((a,b)=>b-a).slice(KEEP);for(const k of ks)if(vs.includes(ver(k.url)))await c.delete(k);}
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('range'))return;
  if(u.searchParams.has('v')&&/\.(js|css|svg|png)$/.test(u.pathname)){e.respondWith((async()=>{const c=await caches.open(NAME),h=await c.match(r);if(h)return h;const n=await fetch(r);if(n.ok&&n.type==='basic'){const q=n.clone();e.waitUntil(c.put(r,q).then(()=>trim(c)).catch(()=>{}));}return n;})());return;}
  if(r.mode==='navigate'){e.respondWith((async()=>{const c=await caches.open(NAME),key=u.origin+u.pathname;const net=fetch(r).then(n=>{if(n.ok&&n.type==='basic'&&!n.redirected)e.waitUntil(c.put(key,n.clone()).catch(()=>{}));return n;});net.catch(()=>{});
    const h=await c.match(key);if(!h)return net;let t;const slow=new Promise(k=>{t=setTimeout(()=>k(null),3000);});try{return(await Promise.race([net,slow]))||h;}catch(x){return h;}finally{clearTimeout(t);}})());}});
