/* 手機版面（v440）：螢幕寬 820 以下就換成「一頁看得完」的排法，不用整頁上下捲。
   最上面一列：工具切換、復原重做、選單、匯出；中間是畫布或照片；下面一列分頁，按哪個就在畫面下半部打開哪一塊（再按一次收起來，畫布變大）。
   所有按鈕都是原本那一顆（搬位置或代按），功能沒有另外寫一套。各工具的分頁在 CFG；版面都掛在 body.ph 底下，電腦版完全不受影響。 */
(function(){'use strict';
  const T=window.RABY_OFF?'pdf':(location.pathname.split('/').pop()||'').replace(/\.html$/,'');
  const ws=k=>{if(typeof setWs==='function')setWs(k);};
  /* [名稱, 圖示, body 上的分頁代號, 打開時多做的事] */
  const CFG={ps:{tabs:[['常用','star','q'],['工具','brush','tool'],['屬性','sliders','props'],['圖層','layers','lay']],def:'q'},ai:{tabs:[['常用','star','q'],['工具','brush','tool'],['屬性','sliders','props'],['圖層','layers','lay']],def:'q'},
    ae:{tabs:[['時間軸','time','tl'],['屬性','sliders','props']],def:'tl'},lr:{tabs:[]},
    pr:{tabs:[['時間軸','time','tl',()=>ws('edit')],['素材','folder','bin',()=>ws('edit')],['屬性','sliders','props'],['字幕','text','cap',()=>ws('caption')],['聲音','sound','aud',()=>ws('audio')]],def:'tl'},
    pdf:{tabs:[['頁面','pages','main'],['設定','sliders','props']],def:'main',keep:1}}[T];
  if(!CFG)return;
  const P={star:'M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z',brush:'M14 4l6 6-8 8c-2 2-5 2-8 2 1-2 0-4 2-6zM11 7l6 6',sliders:'M4 6h7M15 6h5M4 12h3M11 12h9M4 18h9M17 18h3M13 4v4M9 10v4M15 16v4',layers:'M12 4l8 4.5-8 4.5-8-4.5zM4 13l8 4.5 8-4.5',time:'M4 6h16M4 12h10M4 18h13M17 10v4',folder:'M4 7h6l2 2h8v9H4z',text:'M5 6V4.5h14V6M12 4.5V19M9 19h6',sound:'M5 10v4h3l4 4V6l-4 4zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11',pages:'M6 4h8l4 4v12H6zM14 4v4h4',menu:'M4 7h16M4 12h16M4 17h16'};
  const svg=n=>`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n]}"/></svg>`;
  const css=document.createElement('style');css.textContent=`
#phTabs,#phMenu,#phSheet{display:none}
body.ph{overflow:hidden!important;height:100dvh!important;overscroll-behavior:none;-webkit-text-size-adjust:100%}html:has(>body.ph){overflow:hidden!important;height:100%!important}
body.ph #app{display:flex!important;flex-direction:column!important;height:100dvh!important;min-height:0!important;overflow:hidden;overflow:clip!important}
body.ph #app>*{width:auto!important;max-width:none!important;min-width:0;flex:none;border-left:0!important;border-right:0!important}
body.ph input:not(#edPage *):not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color]),body.ph select,body.ph textarea:not(#edPage *){font-size:16px!important}
body.ph button{touch-action:manipulation}
body.ph #top{order:0;display:flex!important;flex-wrap:nowrap!important;height:50px;min-height:50px!important;padding:0 8px!important;gap:4px!important;overflow:hidden}
body.ph #top .cmpM,body.ph #top #sendBtn,body.ph #top .sep,body.ph #top #aiCmd,body.ph #top #aiCmdGo,body.ph #top #wsTabs,body.ph #top #bTpl,body.ph #top #bAuto,body.ph #top #autoMark,body.ph #top .brand :is(b,span){display:none!important}body.ph #top>span:first-child{margin-right:0!important}
body.ph #top .grow{display:block!important;flex:1}body.ph #top button{flex:none;height:38px;min-width:38px;white-space:nowrap}
body.ph #phMenu{display:inline-grid!important;place-items:center;padding:0}
body.ph #phTabs{display:flex;order:99;height:54px;background:var(--panel);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom);box-sizing:content-box}
body.ph #phTabs:empty{display:none}
#phTabs button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;background:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;color:var(--mut);font-size:11px;padding:0}#phTabs button.on{color:var(--acc)}
body.ph #phSheet.on{display:flex}#phSheet{position:fixed;inset:0;z-index:90;background:#000a;align-items:flex-end}
#phSheet>div{width:100%;max-height:76dvh;overflow:auto;background:var(--panel);border-radius:20px 20px 0 0;padding:14px 14px calc(18px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#phSheet button{height:50px;font-size:15px;color:var(--tx)}#phSheet i{grid-column:1/-1;height:1px;background:var(--line)}
/* 選單、彈出框：從下面滑上來的樣子，每一項高一點好按 */
body.ph .cmpPop.cmpBar{left:8px!important;right:8px!important;top:auto!important;bottom:calc(8px + env(safe-area-inset-bottom))!important;width:auto!important;max-height:66dvh!important;border-radius:18px;z-index:95}body.ph .cmpPop.cmpBar>button{min-height:44px;font-size:15px;width:100%}body.ph .cmpPop.cmpBar .kk{display:none!important}body.ph .cmpPop.cmpSub{z-index:96}
body.ph .cmpPop{max-width:calc(100vw - 16px)}
body.ph dialog{min-width:0!important;max-width:calc(100vw - 20px)!important;max-height:86dvh;overflow:auto;box-sizing:border-box}body.ph dialog .foot{flex-wrap:wrap}body.ph dialog .foot button{min-height:42px;flex:1 1 40%;white-space:nowrap}body.ph dialog :is(select,input,textarea){max-width:100%;min-width:0}body.ph dialog .row>select{flex:0 1 auto}
body.ph #welcome{position:fixed!important;inset:50px 0 0!important;z-index:40;overflow:auto;align-items:start;grid-template-columns:minmax(0,1fr)!important;justify-items:stretch!important}body.ph .wbox{box-sizing:border-box;width:auto!important;max-width:none!important;margin:10px!important;padding:16px!important;min-width:0}body.ph .wbox .wgrid{grid-template-columns:repeat(2,minmax(0,1fr))!important}body.ph .wbox :is(input,select,textarea){min-width:0;max-width:100%}
body.ph #top :is(#bGoAdd,#bAdd){font-size:0!important;width:38px;padding:0}body.ph #top :is(#bGoAdd,#bAdd)::before{content:'＋';font-size:20px;line-height:1}
body.ph :is(.lpBar,.lgBar,.wvBar,.dimBar,.spBar,.liqBar,.phBar,.guBar,.pcBar,#rtBar,#psRtBar,#soBar){left:8px!important;right:8px!important;top:56px!important;transform:none!important;width:auto!important;max-width:none!important;box-sizing:border-box;flex-wrap:wrap;justify-content:center;white-space:normal!important}body.ph :is(.lpBar,.lgBar,.wvBar,.dimBar,.spBar,.liqBar,.phBar,.guBar) button{min-height:36px}
body.ph #tip{display:none!important}body.ph #toast{bottom:120px!important;max-width:86vw}
body.ph #stage,body.ph #pv,body.ph #main{flex:1 1 0!important;min-height:120px!important;height:auto!important;order:3;position:relative}
/* 修圖、向量：工具一排放下面，可以左右滑 */
body.ph.ph-ps #opt,body.ph.ph-ai #opt{order:1;height:44px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
body.ph.ph-ps #tools,body.ph.ph-ai #tools{order:5;display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;justify-content:flex-start!important;align-items:center!important;height:52px;overflow-x:auto!important;overflow-y:hidden!important;padding:0 6px!important;gap:2px!important;border-top:1px solid var(--line);scrollbar-width:none}
body.ph.ph-ps #tools button,body.ph.ph-ai #tools button{flex:none;width:42px!important;height:42px!important}body.ph #tools #swatch{flex:none;margin:0 10px 0 6px!important;position:relative}
body.ph #status{display:none!important}
body.ph.ph-ps #side,body.ph.ph-ai #side{display:none!important;order:4;height:44dvh;border-top:1px solid var(--line)}
body.ph.ph-ps[data-ph] #side,body.ph.ph-ai[data-ph] #side{display:flex!important}
body.ph[data-ph=props].ph-ps #layersWrap,body.ph[data-ph=props].ph-ai #layersWrap,body.ph[data-ph=lay].ph-ps #props,body.ph[data-ph=lay].ph-ai #props{display:none!important}body.ph.ph-ps #props,body.ph.ph-ai #props,body.ph.ph-ps #layersWrap,body.ph.ph-ai #layersWrap{flex:1 1 0!important}
body.ph .layer{min-height:46px}
/* 調色 */
body.ph.ph-lr #stripWrap{order:4;max-height:none}body.ph.ph-lr #sBar{height:42px;overflow-x:auto;scrollbar-width:none}body.ph.ph-lr #sBar>*{flex:none}body.ph.ph-lr #sBar .icB{width:36px;height:38px}body.ph.ph-lr #sBar button:not(.icB){min-width:32px;height:38px}body.ph.ph-lr #strip{height:66px!important}body.ph.ph-lr #strip:empty{display:none}body.ph.ph-lr #strip>*{height:58px!important;width:74px!important}
body.ph.ph-lr #side{order:5;height:36dvh;display:flex!important;flex-direction:column;overflow:hidden}body.ph.ph-lr :is(#hist,.exifBox){display:none!important}body.ph.ph-lr #panel{flex:1;overflow:auto!important;min-height:0}body.ph.ph-lr #pHead{height:42px;flex:none}
body.ph.ph-lr #rail{order:6;height:50px;padding-bottom:env(safe-area-inset-bottom);box-sizing:content-box;display:flex;align-items:center}body.ph.ph-lr #rail button{width:42px;height:42px}body.ph.ph-lr.phShut #side{display:none!important}
/* 動態 */
body.ph.ph-ae #bar{order:1;flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;height:44px}body.ph.ph-ae #tlWrap{order:4;height:34dvh!important;display:none!important}body.ph.ph-ae[data-ph=tl] #tlWrap{display:flex!important}body.ph.ph-ae #tlBar{display:flex!important;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}body.ph.ph-ae #tlBar>*{flex:none!important}body.ph.ph-ae #props{order:4;height:40dvh;overflow:auto;display:none!important}body.ph.ph-ae[data-ph=props] #props{display:block!important}
/* 剪輯 */
body.ph.ph-pr #xport{order:4;flex-wrap:nowrap!important;height:46px;overflow:hidden}body.ph.ph-pr #xport .xL{flex:none!important}body.ph.ph-pr #xport .xR{display:none!important}body.ph.ph-pr #xport .xC{order:0!important;flex:1 1 auto!important;justify-content:flex-start!important;min-width:0;overflow-x:auto;scrollbar-width:none}body.ph.ph-pr #xport .xC>*{flex:none}
body.ph.ph-pr #bar{order:5;flex-wrap:nowrap!important;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;height:46px;display:none!important}body.ph.ph-pr #bar>*{flex:none!important}body.ph.ph-pr #bar button{min-width:38px;height:38px}body.ph.ph-pr #tl{order:6;height:30dvh!important;display:none!important;grid-template-columns:92px 1fr!important}body.ph.ph-pr[data-ph=tl] #bar{display:flex!important}body.ph.ph-pr[data-ph=tl] #tl{display:grid!important}
body.ph.ph-pr #tlHead{overflow-y:auto;scrollbar-width:none}body.ph.ph-pr #tlHead .th.au{flex-wrap:nowrap}body.ph.ph-pr #bin,body.ph.ph-pr #props{order:6;height:40dvh!important;max-height:none!important;overflow:auto;display:none!important}body.ph.ph-pr:is([data-ph=bin],[data-ph=cap],[data-ph=aud]) #bin{display:flex!important}body.ph.ph-pr[data-ph=props] #props{display:flex!important}
body.ph .clip.on :is(.hl,.hr){width:18px}body.ph #tracks .bar :is(.hl,.hr){width:14px}
/* PDF */
body.ph.ph-pdf #edTools{order:1;display:block!important}body.ph.ph-pdf #tools.cmp{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;height:48px!important;padding:0 6px!important;align-items:center}body.ph.ph-pdf #tools button{flex:none;width:42px;height:42px}
body.ph.ph-pdf #main{display:flex!important;flex-direction:column;overflow:hidden}body.ph.ph-pdf #gridWrap{flex:1 1 0;min-height:0;overflow:auto}body.ph.ph-pdf #side{order:3;display:none!important;flex:1 1 0!important;height:auto;overflow:auto}body.ph.ph-pdf #prevWrap{display:none!important}body.ph.ph-pdf[data-ph=props] #side{display:flex!important}body.ph.ph-pdf[data-ph=props] :is(#main,#edTools,#offHost){display:none!important}
body.ph.ph-pdf :is(#bar2,#edBar){overflow-x:auto;flex-wrap:nowrap!important;scrollbar-width:none}body.ph.ph-pdf :is(#bar2,#edBar)>*{flex:none}
body.ph.ph-pdf.offOn :is(#main,#edTools,#side,#phTabs){display:none!important}body.ph.ph-pdf #offTabs{order:2;overflow-x:auto}body.ph.ph-pdf #offTabs button{min-width:30px}body.ph.ph-pdf #offHost{order:3;flex:1 1 0!important;min-height:0}
`;document.head.append(css);document.body.classList.add('ph-'+T);
  const $=s=>document.querySelector(s),B=document.body,app=$('#app'),top=$('#top');if(!app||!top)return;
  /* 版面變了：通知工具重新量大小，修圖和向量把整張畫布放回看得到的地方 */
  const kick=()=>requestAnimationFrame(()=>{window.dispatchEvent(new Event('resize'));if((T==='ps'||T==='ai')&&B.classList.contains('ph')&&typeof fit==='function')try{fit();}catch(e){}});
  /* 分頁列 */
  const tabs=document.createElement('div');tabs.id='phTabs';app.append(tabs);
  function go(id,quiet){const t=CFG.tabs.find(x=>x[2]===id);if(id)B.dataset.ph=id;else delete B.dataset.ph;tabs.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.id===id));if(t&&t[3]&&!quiet)t[3]();kick();}
  for(const[n,ic,id]of CFG.tabs){const b=document.createElement('button');b.type='button';b.dataset.id=id;b.innerHTML=svg(ic);b.append(n);b.onclick=()=>go(B.dataset.ph===id&&!CFG.keep?'':id);tabs.append(b);}
  /* 選單：把上面那排選單和放不下的按鈕列成大按鈕 */
  const m=document.createElement('button');m.id='phMenu';m.type='button';m.title='選單';m.setAttribute('aria-label','選單');m.dataset.keep='1';m.innerHTML=svg('menu');const ex=top.querySelector('#bExport')||top.querySelector('#bGoExp');ex?ex.before(m):top.append(m);
  const sh=document.createElement('div');sh.id='phSheet';const box=document.createElement('div');sh.append(box);B.append(sh);const shut=()=>sh.classList.remove('on');sh.onclick=e=>{if(e.target===sh)shut();};
  m.onclick=e=>{e.stopPropagation();box.textContent='';const add=(b,n)=>{const x=document.createElement('button');x.type='button';const q=b.cloneNode(true);q.querySelectorAll('.kk,.kb').forEach(z=>z.remove());x.textContent=n||q.textContent.replace('▾','').trim();x.onclick=ev=>{ev.stopPropagation();shut();setTimeout(()=>b.click(),0);};box.append(x);};
    const hid=b=>b.classList.contains('mXls')&&!B.classList.contains('offX')||b.classList.contains('mDoc')&&!B.classList.contains('offW')||b.classList.contains('mPdf')&&(B.classList.contains('offX')||B.classList.contains('offW'));top.querySelectorAll('.cmpM').forEach(b=>{if(!hid(b))add(b);});box.append(document.createElement('i'));for(const s of['#bTpl','#bAuto','#sendBtn']){const b=$(s);if(b)add(b);}sh.classList.add('on');};
  /* 浮動面板跑到畫面外：拉回來 */
  const clamp=e=>{if(!B.classList.contains('ph')||e.nodeType!==1||/^(phSheet|toast|tip|menuBox)$/.test(e.id)||e.classList.contains('cmpBar'))return;const s=getComputedStyle(e);if(s.position!=='fixed'&&s.position!=='absolute'||s.display==='none')return;if(e.style.left&&e.style.right&&e.style.left!=='auto'&&e.style.right!=='auto'&&e.offsetWidth<innerWidth-40){e.style.left=e.style.right='8px';e.style.width='auto';}const r=e.getBoundingClientRect();if(!r.width||r.width>=innerWidth&&r.left>=0)return;if(r.right>innerWidth-4||r.left<4){e.style.maxWidth=innerWidth-16+'px';e.style.right='auto';e.style.left=Math.max(8,Math.min(r.left,innerWidth-8-Math.min(r.width,innerWidth-16)))+'px';}const q=e.getBoundingClientRect();if(q.bottom>innerHeight-4&&q.height<innerHeight){e.style.bottom='auto';e.style.top=Math.max(54,innerHeight-8-q.height)+'px';}else if(q.height>innerHeight-60){e.style.top='54px';e.style.maxHeight=innerHeight-62+'px';e.style.overflow='auto';}if(e.getBoundingClientRect().top<4){e.style.bottom='auto';e.style.top='54px';}};
  new MutationObserver(l=>{for(const q of l)for(const n of q.addedNodes)if(n.nodeType===1)requestAnimationFrame(()=>clamp(n));}).observe(B,{childList:true});
  const mq=matchMedia('(max-width:820px),(max-height:480px) and (pointer:coarse),(max-width:1100px) and (orientation:portrait) and (pointer:coarse)');
  function sync(){const on=mq.matches;if(on===B.classList.contains('ph'))return;B.classList.toggle('ph',on);if(on)go(CFG.def||'',true);else delete B.dataset.ph;kick();}
  mq.addEventListener?mq.addEventListener('change',sync):mq.addListener(sync);
  if(T==='lr'){/* 調色：再按一次同一頁＝收起面板，照片變大 */const r=$('#rail');if(r)r.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!B.classList.contains('ph'))return;if(b.dataset.phWas==='1')B.classList.toggle('phShut');else B.classList.remove('phShut');r.querySelectorAll('button').forEach(x=>x.dataset.phWas=x===b?'1':'0');kick();});}
  sync();window.rabyPhone={go,on:()=>B.classList.contains('ph')};
})();
