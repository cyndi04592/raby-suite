/* v454 手機、平板專用的省電省記憶體設定，和 iPhone／安卓不一樣的地方。電腦（用滑鼠的）完全不作用。
   這個檔要排在每個 html 的第一個 script，後面的程式才看得到調整過的數值：
   1. 畫面最多用 2 倍像素畫（手機螢幕是 3 倍，要畫的點多一倍多，肉眼幾乎看不出差別）。只影響畫面，匯出照原尺寸。
   2. iPhone 不會告訴網頁記憶體有多大，以前被當成大電腦用；手機一律當 4GB，各工具的復原記錄、縮圖、照片快取就會用小的上限。
   3. rabyMob.photo／out＝一張照片、一張輸出圖最多幾個像素（iOS 17 以前一張畫布只能 4096×4096，超過會整張空白）。
   4. 返回鍵（安卓）、從左邊往右滑（iPhone）：先關掉開著的東西，沒有東西開著時提醒一次，再按才離開。
   5. 輸出影片時螢幕不會自己關；iPhone 靜音鍵開著時，剪輯照樣有聲音。
   測試：在載入前設 window.RABY_MOB='ios17'｜'ios'｜'android' 可以在電腦模擬，'off' 關掉。 */
/* v624 每格都要跑的迴圈一律用 rabyLoop(迴圈函式, 在忙嗎)，不要直接 requestAnimationFrame（電腦、手機都用）：
   有在播放／匯出，或 1.5 秒內有碰過滑鼠、手指、鍵盤＝每格跑；放著不動＝一秒看 10 次就好，電腦不會一直轉、手機不發燙。
   一碰畫面就馬上醒，不用等。程式自己改了畫面想立刻更新，呼叫 rabyWake()。 */
(function(){let last=performance.now();const W=new Set();window.rabyWake=()=>{last=performance.now();if(W.size)for(const w of[...W])w();};
  for(const n of['pointerdown','pointermove','pointerup','wheel','keydown','keyup','touchstart','touchmove','touchend','input','change','click','scroll','resize','focus','dragover','drop'])addEventListener(n,window.rabyWake,{capture:true,passive:true});
  document.addEventListener('visibilitychange',window.rabyWake);
  window.rabyIdle=()=>performance.now()-last;/* 使用者停手多久了（毫秒） */
  window.rabyLoop=(fn,busy)=>{if(document.hidden||performance.now()-last<1500||busy&&busy()){requestAnimationFrame(fn);return;}const t=setTimeout(()=>{W.delete(w);fn(performance.now());},100),w=()=>{W.delete(w);clearTimeout(t);requestAnimationFrame(fn);};W.add(w);};
})();
(function(){'use strict';
  const f=window.RABY_MOB,ua=navigator.userAgent,ios=f?/^ios/.test(f):/iPhone|iPad|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),
    android=f?f==='android':/Android/.test(ua),on=f?f!=='off':ios||android||(navigator.maxTouchPoints>0&&matchMedia('(pointer:coarse)').matches);
  if(!on)return;
  const ver=f==='ios17'?17:ios?+((/(?:iPhone )?OS (\d+)_/.exec(/Mac OS X/.test(ua)&&!/iPhone|iPad/.test(ua)?'':ua)||/Version\/(\d+)/.exec(ua)||[])[1]||18):0,old=ios&&ver<18;
  const M=window.rabyMob={ios,android,ver,old,photo:old?16.6e6:25e6,out:old?16.77e6:6e7};
  const get=(o,k,g)=>{try{Object.defineProperty(o,k,{configurable:true,get:g});}catch(e){}};
  const d=Object.getOwnPropertyDescriptor(window,'devicePixelRatio'),real=d&&d.get?()=>d.get.call(window):(v=>()=>v)(window.devicePixelRatio);
  get(window,'devicePixelRatio',()=>Math.min(2,real()||1));
  const mem=navigator.deviceMemory;get(navigator,'deviceMemory',()=>Math.min(4,mem||4));

  /* ---- 下次打開更快：程式存在手機裡（sw.js），沒網路也能開 ---- */
  if('serviceWorker'in navigator&&isSecureContext)addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{});});
  /* 沒做完的稿子盡量不要被瀏覽器清掉 */
  let asked=false;addEventListener('pointerup',()=>{if(asked)return;asked=true;try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{});}catch(e){}},true);

  /* ---- 返回 ---- */
  const T=window.RABY_OFF?'pdf':(location.pathname.split('/').pop()||'').replace(/\.html$/,''),tool=/^(ps|ai|pr|ae|lr|pdf)$/.test(T),$=s=>document.querySelector(s),seen=e=>!!(e&&e.getClientRects().length);
  const say=s=>{if(typeof toast==='function')toast(s);};
  function shutOne(){let e;
    if(e=$('#phDone')){e.remove();return true;}
    const ds=[...document.querySelectorAll('dialog[open]')];if(e=ds.pop()){if(e.dispatchEvent(new Event('cancel',{cancelable:true}))&&e.open)e.close();return true;}
    if(e=$('#phSheet.on')){e.classList.remove('on');return true;}
    if($('.cmpPop.on')){rabyCompact.closePop();return true;}
    if(T==='pdf'&&typeof E!=='undefined'&&E.pop&&typeof closePop==='function'){closePop();return true;}
    /* 浮動面板：按它自己的關閉 */
    for(const p of[...document.body.children].reverse()){if(!seen(p)||p.id==='app'||p.id==='toast'||getComputedStyle(p).position!=='fixed')continue;const x=[...p.querySelectorAll('button')].find(b=>seen(b)&&/^(✕|×|✖|關閉|取消)$/.test((b.textContent||'').trim()));if(x){x.click();return true;}}
    if(document.body.classList.contains('phTool')&&(e=$('#phQ .done'))){e.click();return true;}
    if(document.body.classList.contains('phFull')){document.body.classList.remove('phFull');dispatchEvent(new Event('resize'));return true;}
    if(T==='lr'&&$('#cropOv')&&seen($('#cropOv'))){const b=$('#rail button');if(b){b.click();return true;}}
    const def={ps:'q',ai:'q',pr:'tl',ae:'tl',pdf:'main'}[T],cur=document.body.dataset.ph;if(window.rabyPhone&&rabyPhone.on()&&def&&cur&&cur!==def){rabyPhone.go(def);return true;}
    if(T==='pdf'&&typeof E!=='undefined'&&E.on&&typeof closeEditor==='function'){closeEditor();return true;}
    return false;}
  M.back=shutOne;
  if(tool){let armed=false;const arm=()=>{if(!armed){armed=true;history.pushState({rabyBack:1},'');}};
    if(history.state&&history.state.rabyBack)armed=true;
    addEventListener('pointerup',arm,true);
    addEventListener('popstate',()=>{armed=false;let ok=false;try{ok=shutOne();}catch(e){}if(ok)arm();else say('再返回一次就會離開（做到一半的會自動存著）');});}

  /* ---- 輸出時螢幕不要關 ---- */
  if(tool&&navigator.wakeLock){let L=null,told=false;setInterval(async()=>{const m=$('#expMask'),b=!!m&&seen(m);if(b&&!L&&!document.hidden){try{L=await navigator.wakeLock.request('screen');L.addEventListener('release',()=>{L=null;});}catch(e){L=null;}if(!told){told=true;say('輸出中，先不要切到別的 App');}}else if(!b){told=false;if(L){const x=L;L=null;x.release().catch(()=>{});}}},1000);}

  /* ---- iPhone 的聲音 ---- */
  if(ios&&(T==='pr'||T==='ae')){const A=navigator.audioSession;const set=t=>{try{if(A)A.type=t;}catch(e){}};set('playback');
    const md=navigator.mediaDevices;if(md&&md.getUserMedia){const g=md.getUserMedia.bind(md);md.getUserMedia=async c=>{set('play-and-record');try{return await g(c);}catch(e){set('playback');throw e;}};}
    /* Safari 要手指點過才准有聲音的影片播放：被擋下來時先靜音播，下一次點畫面再打開聲音，不會整段停住 */
    const wait=new Set(),pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const p=pl.apply(this,arguments);if(!p||!p.catch||this.muted)return p;return p.catch(e=>{if(!e||e.name!=='NotAllowedError')throw e;if(!wait.size)say('點一下畫面打開聲音');wait.add(this);this.muted=true;return pl.call(this);});};
    addEventListener('pointerup',()=>{if(!wait.size)return;for(const e of wait){e.muted=false;if(!e.paused)pl.call(e).catch(()=>{});}wait.clear();},true);}
})();
