/* 手機「常用」大按鈕（v452）：有圖有字的一排，手機上臨時改東西只用這一排就能做完。只在 body.ph（shared/phone.js）時出現，電腦版不受影響。
   - 每個工具的按鈕在 Q：[名稱, 圖示, 做什麼]。做的事一律呼叫原本的指令或原本的按鈕，不另外寫一套。
   - 加文字、改字：手機用自己的打字視窗（畫面上的透明輸入框在手機叫不出鍵盤），askText()。
   - 做好的檔：手機支援分享時先跳出「存到手機／分享」，不支援就照舊下載。 */
(function(){'use strict';
  const T=(location.pathname.split('/').pop()||'').replace(/\.html$/,''),B=document.body,$=s=>document.querySelector(s),on=()=>B.classList.contains('ph');
  if(!window.rabyPhone)return;
  const D={photo:'M4 6h16v12H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.500h.01',text:'M5 7V4.500h14V7M12 4.500V19M9 19h6',magic:'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 17v4M17 19h4',tone:'M12 4a8 8 0 100 16zM12 4a8 8 0 010 16',crop:'M7 2v15h15M2 7h15v15',cut:'M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4',heal:'M5 15L15 5a3 3 0 014 4L9 19a3 3 0 01-4-4zM10 10l4 4',size:'M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6',rot:'M19 12a7 7 0 11-3-5.700M17 3v4h-4',dup:'M8 8h11v11H8zM5 16V5h11',del:'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',tpl:'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',color:'M12 3s6.500 6.500 6.500 11a6.500 6.500 0 01-13 0C5.500 9.500 12 3 12 3z',shape:'M4 11h9v9H4zM14.500 4a5 5 0 110 10',mid:'M12 3v18M5 7h14v4H5zM8 14h8v4H8z',more:'M5 12h.01M12 12h.01M19 12h.01',ok:'M5 12.500l4.500 4.500L19 7',film:'M4 5h16v14H4zM8 5v14M16 5v14M4 12h16',speed:'M4 17a8.500 8.500 0 1116 0M12 15l4-6',sound:'M5 10v4h3l4 4V6l-4 4zM16 9a4 4 0 010 6',time:'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2',move:'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',edit:'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',sign:'M3 17c4 0 5-11 8-11s-2 11 1 11 3-5 5-5 1 3 4 3M3 21h18',mark:'M6 15l8-10 5 4-8 10H7zM4 21h10',black:'M4 8h16v8H4zM7 12h10',zip:'M12 3v6M9 6l3 3 3-3M12 21v-6M9 18l3-3 3 3M4 12h16',ratio:'M8 3h8v18H8z',pen:'M4 20c3 0 3-3 5-5L19 5l-1-1L8 14c-2 2-5 2-4 6z'};
  const svg=n=>`<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${D[n]}"${n==='tone'?' fill="none"':''}/></svg>`;
  const say=t=>{if(typeof toast==='function')toast(t);},err=e=>say((e&&e.message)||String(e));
  const click=s=>{const b=$(s);if(b)b.click();},run=(id,a)=>{try{const r=raby.run(id,a||{});if(r&&r.then)return r.catch(err);return r;}catch(e){err(e);}};
  const go=rabyPhone.go,props=()=>go('props');
  const askText=(title,v)=>rabyAsk(title,v||'',{multi:true,ok:'完成'});
  const RAT=[['9:16','直式 9:16','限時動態、短影音'],['4:5','直式 4:5','貼文'],['1:1','正方形 1:1','貼文'],['16:9','橫式 16:9','影片封面、簡報']],PX={'9:16':[1080,1920],'4:5':[1080,1350],'1:1':[1080,1080],'16:9':[1920,1080]};
  const Q={
    ps(){const cur=()=>S.layers.find(l=>l.id===S.sel),img=()=>{let l=cur();if(!l||l.type!=='image'){const a=S.layers.filter(x=>x.type==='image'&&!x.locked);l=a[a.length-1];if(l&&S.sel!==l.id)select(l.id);}if(!l)say('先放一張照片');return l;},need=()=>{const l=cur();if(!l)say('先點一下要改的東西');return l;};
      return[['放照片','photo',()=>click('#fImg')],['加文字','text',async()=>{const t=await askText('要加什麼字？');if(!t||!t.trim())return;setTool('move');run('text.add',{text:t.trim(),size:8,color:bright()?'#111111':'#ffffff',weight:900});buildLayers();say('拖著可以移動，點「顏色大小」可以改');}],
        ['變好看','magic',()=>{const l=img();if(l){run('adjust.auto',{layer:l.id});buildProps();say('調好了，不喜歡按上面的復原');}}],
        ['調顏色','tone',async()=>{if(!img())return;const k=await rabyChoose('要調什麼？',[['bc','亮度和對比'],['tm','冷暖（色溫）'],['hs','鮮豔度和色相'],['bw','變黑白']].filter(x=>ADJ[x[0]]));if(k)quickAdjust(k);}],
        ['裁切','crop',()=>setTool('crop')],['去背','cut',async()=>{const l=img();if(!l)return;const k=await rabyChoose('照片的背景是哪一種？',[['flat','單一顏色','白牆、純色紙'],['subj','有東西的背景','照顏色找出主體，不是 AI，背景太亂會不準']]);if(!k)return;if(k==='flat')run('image.removeBackground',{layer:l.id});else{say('正在找主體…');setTimeout(()=>{try{raby.run('select.subject',{});raby.run('mask.fromSelection',{layer:l.id});run('select.none');}catch(e){err(e);}},60);}}],
        ['去雜物','heal',()=>{if(!img())return;setTool('spot');say('用手指塗掉不要的東西');}],['換尺寸','size',async()=>{const k=await rabyChoose('要變成什麼尺寸？',RAT);if(k){run('canvas.relayout',{w:PX[k][0],h:PX[k][1]});fit();}}],
        ['轉方向','rot',()=>{run('canvas.rotate',{deg:90});fit();}],['顏色大小','color',()=>{if(need())props();}],['複製','dup',()=>{const l=need();if(l){run('layer.duplicate',{layer:l.id});buildLayers();}}],['刪除','del',()=>{const l=need();if(l){run('layer.delete',{layer:l.id});buildLayers();}}],['範本','tpl',()=>click('#bTpl')]];},
    ai(){const sel=()=>S.objs.filter(o=>S.sel.includes(o.id)),need=()=>{const a=sel();if(!a.length)say('先點一下要改的東西');return a.length;};
      return[['加文字','text',async()=>{const t=await askText('要加什麼字？');if(!t||!t.trim())return;setTool('select');run('text.add',{text:t.trim(),size:9,fill:'#111111',weight:900});say('拖著可以移動，點「顏色大小」可以改');}],['放圖片','photo',()=>click('#fImp')],['圖形庫','tpl',()=>click('#bTpl')],
        ['形狀','shape',async()=>{const k=await rabyChoose('要加什麼形狀？',[['rect','矩形'],['ellipse','圓形'],['star','星形'],['line','線']]);if(k){setTool('select');run('shape.add',{kind:k,x:50,y:S.objs.length?22:50,w:S.objs.length?26:40,h:k==='line'?0:S.objs.length?26:40});}}],['顏色大小','color',()=>{if(need())props();}],['放中間','mid',()=>{if(need()){run('objects.align',{how:'center',to:'board'});run('objects.align',{how:'middle',to:'board'});}}],
        ['畫筆','pen',()=>{setTool('pencil');say('用手指畫，畫完按「完成」');}],['複製','dup',()=>{if(need())for(const o of sel())run('object.duplicate',{object:o.id});}],['刪除','del',()=>{if(need())for(const o of sel())run('object.delete',{object:o.id});}]];},
    pr(){const cur=()=>P.clips.find(c=>c.id===P.sel),need=()=>{const c=cur();if(!c)say('先點一下時間軸上的片段');return c;};
      return[['加素材','film',()=>click('#fMedia')],['一鍵成片','magic',()=>{/* 手機選進來的素材已經自動接在時間軸：還沒動過就拿掉重排，加上轉場和動態 */const mine=P.clips.filter(c=>c._ph);if(mine.length&&mine.length===P.clips.length)P.clips=[];else if(P.clips.length&&P.media.every(m=>m.missing||P.clips.some(c=>c.mid===m.id)))return say('已經剪過了，不會動到你排好的。要重排請先把時間軸的片段刪掉');autoCut();}],['切開','cut',()=>split()],['刪除','del',()=>{const c=need();if(c)run('clip.delete',{clip:c.id,ripple:c.track==='V1'});}],
        ['加字幕','text',async()=>{const t=await askText('這裡要出現什麼字？');if(t&&t.trim()){run('text.add',{text:t.trim(),dur:3});say('字幕加在紅線的位置，拖它可以換時間');}}],['改字','edit',async()=>{let c=cur();if(!c||c.kind!=='text')c=P.clips.find(x=>x.kind==='text'&&P.t>=x.start&&P.t<x.start+x.dur);if(!c)return say('先點一下字幕');const id=c.id,t=await askText('改字',c.text);if(t!=null&&t.trim())run('text.set',{clip:id,text:t});}],
        ['動畫','tpl',()=>{go('bin');const b=[...document.querySelectorAll('#bin button')].find(x=>x.textContent.trim()==='動畫');if(b)b.click();}],['調顏色','tone',()=>{const c=need();if(c){run('clip.autoColor',{clip:c.id});buildProps();}}],['快慢','speed',async()=>{const c=need();if(!c)return;const id=c.id,k=await rabyChoose('這段要多快？',[['50','慢動作','一半速度'],['100','正常'],['150','快一點','1.5 倍'],['200','快兩倍'],['400','快四倍']],{def:1});if(k)run('clip.speedDuration',{clips:[id],speed:+k,ripple:true});}],['大小音量','sound',()=>{if(need())props();}],
        ['畫面比例','ratio',async()=>{const k=await rabyChoose('影片要什麼比例？',RAT);if(k)run('project.size',{size:k});}]];},
    ae(){const cur=()=>C.layers.find(l=>l.id===C.sel),need=()=>{const l=cur();if(!l)say('先點一下畫面上的東西');return l;};
      return[['範本','tpl',()=>click('#bTpl')],['加文字','text',async()=>{const t=await askText('要加什麼字？');if(t&&t.trim())run('layer.addText',{text:t.trim(),size:10,color:'#ffffff',weight:900,y:C.layers.length?80:50});}],['改字','edit',async()=>{const l=cur();if(!l||l.type!=='text')return say('先點一下畫面上的字');const id=l.id,t=await askText('改字',l.text);if(t!=null&&t.trim())run('layer.set',{layer:id,text:t});}],['照片影片','photo',()=>click('#fImg')],
        ['形狀','shape',async()=>{const k=await rabyChoose('要加什麼形狀？',[['rect','矩形'],['ellipse','圓形'],['star','星形']]);if(k)run('layer.addShape',{kind:k,w:40,fill:'#ff4d8d'});}],['顏色動畫','color',()=>{if(need())props();}],['複製','dup',()=>{const l=need();if(l)run('layer.duplicate',{layer:l.id});}],['刪除','del',()=>{const l=need();if(l)run('layer.delete',{layer:l.id});}],
        ['總長度','time',async()=>{const v=await rabyAsk('整支動畫幾秒？',String(C.dur));const n=parseFloat(v);if(n>0)run('comp.set',{dur:n});}],['畫面比例','ratio',async()=>{const k=await rabyChoose('要什麼比例？',RAT);if(k)run('comp.set',{size:k});}]];},
    pdf(){const HOW={edit:'點一下要改的那行字',text:'點一下要放字的地方',hl:'用手指劃過要標的字',redact:'用手指框住要塗黑的地方，匯出後就真的拿掉'};const tool=m=>()=>{if(!A.items.length)return say('先放一個檔案');go('main');const b=$('#edTools :is([data-mode='+m+'],[data-t='+m+'])');if(b)b.click();if(HOW[m])say(HOW[m]);},pg=()=>E.on?[E.i+1]:A.sel.size?[...A.items.keys()].filter(i=>A.sel.has(A.items[i].id)).map(i=>i+1):[],need=f=>()=>{const p=pg();if(!p.length)return say('先點一下要改的那一頁');f(p);};
      return[['加檔案','photo',()=>click('#fIn')],['改字','edit',tool('edit')],['簽名','sign',tool('sig')],['加文字','text',tool('text')],['螢光筆','mark',tool('hl')],['塗黑','black',tool('redact')],['畫筆','pen',tool('pen')],['轉方向','rot',need(p=>run('pages.rotate',{pages:p.join(','),deg:90}))],['刪掉頁','del',need(async p=>{if(A.items.length<=p.length)return say('不能把每一頁都刪掉');if(await rabyConfirm('刪掉第 '+p.join('、')+' 頁？',{ok:'刪掉',danger:true})){if(E.on)closeEditor();run('pages.delete',{pages:p.join(',')});}})],['變小檔','zip',()=>{if(!A.items.length)return say('先放一個檔案');props();const s=[...document.querySelectorAll('#opts select')].find(x=>[...x.options].some(o=>/不壓縮/.test(o.textContent)));if(s){s.value=[...s.options].find(o=>/一般/.test(o.textContent)).value;s.dispatchEvent(new Event('change',{bubbles:true}));say('匯出時會把照片變小，按右上角「匯出」');}}]];}
  };
  /* 照片中間亮不亮：決定字用黑的還是白的 */
  function bright(){try{const c=document.createElement('canvas');c.width=c.height=8;const s=document.createElement('canvas');renderDoc(s,Math.min(1,160/Math.max(S.doc.w,S.doc.h)));c.getContext('2d').drawImage(s,s.width*.2,s.height*.35,s.width*.6,s.height*.3,0,0,8,8);const d=c.getContext('2d').getImageData(0,0,8,8).data;let t=0;for(let i=0;i<d.length;i+=4)t+=(d[i]*.3+d[i+1]*.59+d[i+2]*.11)*d[i+3]/255+255-d[i+3];return t/64>140;}catch(e){return true;}}
  const css=document.createElement('style');css.textContent=`
#phQ{display:none}
body.ph #phQ{display:flex;order:98;height:62px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;background:var(--panel);border-top:1px solid var(--line);padding:0 4px!important;align-items:center;gap:0;-webkit-overflow-scrolling:touch}
#phQ::-webkit-scrollbar{display:none}
#phQ button{flex:none;min-width:62px;height:56px;padding:0 5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:none!important;border:0!important;box-shadow:none!important;color:var(--tx);font-size:12px;white-space:nowrap}
#phQ button:active{background:var(--panel3)!important}
#phQ button.done{display:none;color:var(--onacc,#fff);background:var(--acc)!important;border-radius:14px!important;height:48px;margin:0 6px 0 2px;position:sticky;left:0;z-index:2}body.phTool #phQ button.done{display:flex}
#phQ button.on{color:var(--acc)}
body.ph:is(.ph-ps,.ph-ai):not([data-ph=q]) #phQ{display:none}
body.ph:is(.ph-ps,.ph-ai):not([data-ph=tool]) #tools{display:none!important}
body.ph:is(.ph-ps,.ph-ai):not([data-ph=tool]):not(.phTool) #opt{display:none!important}
body.ph:is(.ph-ps,.ph-ai):is([data-ph=q],[data-ph=tool]) #side{display:none!important}
body.ph.ph-pr:not([data-ph=tl]) #phQ,body.ph.ph-pdf[data-ph=props] #phQ,body.ph.ph-pdf.offOn #phQ,body.ph.ph-pdf.phNo #phQ{display:none}
body.ph.ph-pr:not(.phFull) #bar,body.ph.ph-ae:not(.phFull) #bar,body.ph.ph-pdf:not(.phFull) #edTools,body.ph.ph-pdf:not(.phFull) #bar2{display:none!important}
body.ph.ph-ae[data-ph=props] #phQ{display:none}
/* 一開始的畫面：先放「選檔案」 */
body.ph .wbox{display:flex!important;flex-direction:column}body.ph .wbox>h2{order:-3;padding-right:36px}body.ph .wbox>.wrow{order:-2;margin:12px 0 4px!important;flex-wrap:wrap}body.ph .wbox>.wrow button{min-height:48px;flex:1 1 40%;white-space:normal;font-size:15px}body.ph .wbox>.wrow button:first-child{background:var(--acc)!important;color:var(--onacc,#fff)!important;border-color:transparent!important;font-weight:600}
body.ph .wai{flex-wrap:wrap}body.ph .wai input{flex:1 1 100%!important}body.ph .wai select{flex:1 1 40%;min-height:44px}body.ph .wai button{min-height:44px;flex:1 1 30%}
/* 提示放上面，不擋住下面的按鈕；打字視窗也放上面，鍵盤才不會蓋住 */
body.ph #toast{bottom:auto!important;top:58px!important;z-index:120;width:max-content;max-width:88vw!important}body.ph.ph-pr #tl input[type=range]{display:none!important}body.ph .rabyDlg{margin-top:64px!important;width:calc(100vw - 20px)}body.ph .rabyDlg>div button{min-height:46px}
body.ph #adjBar{top:58px!important;left:8px!important;right:8px!important;transform:none!important;width:auto}body.ph #adjBar span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}body.ph #adjBar button{white-space:nowrap;min-height:42px;padding:0 16px}
/* 調色：圖示下面加名字 */
body.ph.ph-lr #rail{flex-direction:row!important;width:100%!important;padding:0 4px env(safe-area-inset-bottom)!important;height:58px;overflow-x:auto;scrollbar-width:none;justify-content:space-around;gap:0!important}body.ph.ph-lr #rail button{width:auto!important;min-width:48px;height:52px!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;flex:none}body.ph.ph-lr #rail button[data-n]::after{content:attr(data-n);font-size:11px;line-height:1.1}body.ph.ph-lr #rail>:not(button){display:none!important}
body.ph.ph-pr #mgPane .mgL{grid-auto-rows:max-content}body.ph.ph-pr #mgPane{overflow:auto}#phAll{display:none}body.ph.ph-lr:not(.ph1) #phAll{display:inline-block;margin-left:auto}
body.ph.ph-lr.ph1 #stripWrap{display:none!important}
/* 手機橫著拿：高度很少，下面兩排壓扁，畫面留大一點 */
@media (max-height:480px){body.ph #top{height:42px;min-height:42px!important}body.ph #top button{height:34px}body.ph #phQ{height:42px}#phQ button{flex-direction:row;height:36px;gap:5px;padding:0 9px}#phQ svg{width:18px;height:18px}#phQ button.done{height:34px}body.ph #phTabs{height:32px}#phTabs button{flex-direction:row;gap:6px}#phTabs svg{width:16px;height:16px}body.ph #stage,body.ph #pv,body.ph #main{min-height:84px!important}body.ph.ph-pr #tl{height:82px!important}body.ph.ph-pr #xport{height:36px}body.ph.ph-pr :is(#bin,#props){height:138px!important}body.ph.ph-ae #tlWrap{height:110px!important}body.ph.ph-ae #props{height:130px}body.ph.ph-lr #rail{height:34px}body.ph.ph-lr #rail button{flex-direction:row;height:32px!important}body.ph.ph-lr #side{height:112px}body.ph #toast{top:46px!important}body.ph #adjBar{top:44px!important;padding:3px 10px!important}body.ph .rabyDlg{margin-top:8px!important}}
/* 做好了：存到手機 */
#phDone{position:fixed;inset:0;z-index:200;background:#000b;display:flex;align-items:flex-end}#phDone>div{width:100%;background:var(--panel,#1c1c1f);color:var(--tx,#eee);border-radius:22px 22px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom));display:grid;gap:10px;text-align:center}#phDone :is(img,video){max-width:100%;max-height:34dvh;margin:0 auto;border-radius:12px;background:#0004}#phDone b{font-size:17px}#phDone small{color:var(--mut,#999);word-break:break-all}#phDone button{height:50px;font-size:16px}
`;document.head.append(css);
  /* ---- 一排按鈕 ---- */
  const app=$('#app');
  if(Q[T]&&app){const bar=document.createElement('div');bar.id='phQ';const add=(n,ic,f,c)=>{const b=document.createElement('button');b.type='button';if(c)b.className=c;b.innerHTML=svg(ic);b.append(n);b.onclick=e=>{e.stopPropagation();try{const r=f(b);if(r&&r.catch)r.catch(err);}catch(x){err(x);}};bar.append(b);return b;};
    const tools=T==='ps'||T==='ai',base=T==='ai'?'select':'move';
    if(tools)add('完成','ok',()=>{if(T==='ps'&&S.tool==='crop'&&S.crop)applyCrop();setTool(base);fit();},'done');
    for(const[n,ic,f]of Q[T]())add(n,ic,f);
    if(!tools)add('全部工具','more',b=>{const v=B.classList.toggle('phFull');b.classList.toggle('on',v);dispatchEvent(new Event('resize'));});
    app.append(bar);
    if(tools){let was='';setInterval(()=>{if(!on())return;const t=S.tool;if(t===was)return;was=t;B.classList.toggle('phTool',t!==base&&t!=='move'&&t!=='select');},120);}
    /* PDF 還沒放檔案時不顯示（畫面上已經有大按鈕） */
    if(T==='pdf')setInterval(()=>{const v=!A.items.length;if(v!==B.classList.contains('phNo'))B.classList.toggle('phNo',v);},300);}
  /* 直接調整顏色：滑桿在「屬性」裡，自動打開，按確定或取消後回來 */
  const ab=$('#adjBar');if(ab)new MutationObserver(()=>{if(!on())return;const v=ab.style.display!=='none';if(v&&B.dataset.ph!=='props')props();else if(!v&&B.dataset.ph==='props')go('q');}).observe(ab,{attributes:true,attributeFilter:['style']});
  /* 手機改畫面上的字：換成打字視窗 */
  const stage=$('#stage');if((T==='ps'||T==='ai')&&stage)new MutationObserver(l=>{if(!on()||!matchMedia('(pointer:coarse)').matches)return;for(const m of l)for(const n of m.addedNodes)if(n.id==='inlText')typing(n);}).observe(stage,{childList:true});
  let busy=false;async function typing(ta){if(busy)return;busy=true;const v=ta.value,fresh=v==='輸入文字'||v==='在這裡打字';let id;try{if(T==='ps'){id=inl&&inl.l.id;inlineEnd();}else{id=S.sel[0];__ai.inlineEnd();}
      const t=await askText(fresh?'要加什麼字？':'改字',fresh?'':v);
      if(T==='ps'){const l=S.layers.find(x=>x.id===id);if(l&&(t==null?fresh:!t.trim())){run('layer.delete',{layer:id});}else if(l&&t!=null&&t!==v){select(id);l.text=t;touch(l);commit();}buildLayers();buildProps();dirty();setTool('move');}
      else{const o=S.objs.find(x=>x.id===id);if(o&&(t==null?fresh:!t.trim()))run('object.delete',{object:id});else if(o&&t!=null&&t!==v)run('object.set',{object:id,text:t});setTool('select');}}catch(e){err(e);}finally{busy=false;}}
  /* 剪輯：手機選進來的素材直接接到時間軸，不用拖；素材庫點一下＝問要放哪 */
  if(T==='pr'){/* 換到素材、字幕、聲音時，把「動畫」那頁收起來 */$('#phTabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&/^(bin|cap|aud)$/.test(b.dataset.id)){const t=[...document.querySelectorAll('#binTabs button')][0];if(t)t.click();}},true);
    let mine=false;const f=$('#fMedia');f.addEventListener('change',()=>{mine=on();},true);const im=importMedia;importMedia=async function(){const auto=mine;mine=false;const had=new Set(P.media.map(m=>m.id)),r=await im.apply(this,arguments);if(auto){const n=P.media.filter(m=>!had.has(m.id)&&!m.missing);for(const m of n){const c=mkClip(m,m.kind==='audio'?'A1':'V1',trackEnd(m.kind==='audio'?'A1':'V1'));Object.defineProperty(c,'_ph',{value:1});P.clips.push(c);}if(n.length){P.noWelcome=true;commit();go('tl',true);say('已接到時間軸，按播放看看');}}return r;};
    $('#binList').addEventListener('click',async e=>{if(!on())return;const r=e.target.closest('.media');if(!r||r.classList.contains('sub'))return;const m=P.media.find(x=>x.id===+r.dataset.mid);if(!m||m.missing)return;const k=await rabyChoose(m.label||m.name,[['end','接到最後面'],...(m.kind==='audio'?[]:[['top','疊在上面','放在紅線的位置，蓋在影片上，例如 Logo']]),['view','先看看']]);
      if(k==='end')run('media.append',{media:m.id});else if(k==='top'){try{let t=TRACKS.filter(q=>q.kind==='v'&&q.id!=='V1').reverse().find(q=>!P.clips.some(c=>c.track===q.id&&c.start<P.t+3&&c.start+c.dur>P.t));let id=t&&t.id;if(!id){const q=addTrack('v');id=(q&&q.id)||q;}const c=mkClip(m,id,P.t);if(m.kind==='image'){c.fit='contain';c.scale=.4;}P.clips.push(c);P.sel=c.id;commit();}catch(x){err(x);}}else if(k==='view')run('source.open',{media:m.id});if(k==='end'||k==='top')go('tl');});}
  /* 調色：圖示的名字；只有一張照片時收起底片條，照片大一點 */
  if(T==='lr'){const h=$('#pHead');if(h){const b=document.createElement('button');b.id='phAll';b.type='button';b.textContent='套到全部';b.onclick=()=>{run('sync.all',{to:'all'});say('已把這張的顏色套到全部照片（不含裁切）');};h.firstElementChild.after(b);}const N=['編輯','風格','快照','裁切','修復','遮罩'];let i=0;document.querySelectorAll('#rail button').forEach(b=>{if(N[i])b.dataset.n=N[i++];});setInterval(()=>{const v=L.photos.length<2;if(v!==B.classList.contains('ph1')){B.classList.toggle('ph1',v);if(on())dispatchEvent(new Event('resize'));}},300);}
  /* 手機沒有「拖進來」和鍵盤：說明換成手機的講法 */
  const words=[[/用滑鼠／觸控筆寫/g,'用手指寫'],[/把滑鼠移到原本的字上，點一下就能直接改/g,'點一下原本的字就能改'],[/(這台|你的)電腦/g,'這台裝置'],[/右邊可以改字和顏色/g,'按「屬性」可以改字和顏色'],[/檔案已下載/g,'檔案做好了'],[/把檔案拖進來/g,'選一個檔案開始'],[/把照片拖進來，一次可以放很多張。/g,'從手機裡選，一次可以選很多張。'],[/右邊點一個「一鍵風格」，或直接叫 AI 調，再用滑桿微調。/g,'按下面的「風格」點一個喜歡的，再用滑桿微調。'],[/把影片、照片、音樂拖進這個視窗，或按下面的「選擇素材」。/g,'按「選擇素材」，從手機裡選影片、照片、音樂。'],[/；Enter 完成、Esc 取消/g,''],[/ \((Enter|Esc)\)/g,''],[/（Ctrl\+Z 可以復原）/g,''],[/Enter 換行，Ctrl\+Enter 完成/g,'']];
  const swap=r=>{if(!r)return;const w=document.createTreeWalker(r,4);for(let n;n=w.nextNode();){let v=n.nodeValue;for(const[a,b]of words)v=v.replace(a,b);if(v!==n.nodeValue)n.nodeValue=v;}};
  let done1=false;const words1=()=>{if(!on()||done1)return;done1=true;swap(B);};words1();new MutationObserver(l=>{words1();if(on())for(const m of l)for(const n of m.addedNodes)if(n.nodeType===1&&n.matches('dialog'))swap(n);}).observe(B,{childList:true,attributes:true,attributeFilter:['class']});
  if(typeof toast==='function'){const t0=toast;toast=function(s,...a){if(on()&&typeof s==='string')for(const[x,y]of words)s=s.replace(x,y);return t0.call(this,s,...a);};}
  /* ---- 存到手機／分享 ---- */
  const U=new Map(),mk=URL.createObjectURL.bind(URL),rm=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=b=>{const u=mk(b);if(on()&&b instanceof Blob)U.set(u,b);return u;};URL.revokeObjectURL=u=>{U.delete(u);rm(u);};
  const ac=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){const b=this.download&&U.get(this.href);if(b&&on()&&matchMedia('(pointer:coarse)').matches){let f=null;try{f=new File([b],this.download,{type:b.type||'application/octet-stream'});}catch(e){}if(f&&navigator.canShare&&navigator.canShare({files:[f]})){share(f);return;}}return ac.call(this);};
  function share(f){$('#phDone')?.remove();const o=document.createElement('div');o.id='phDone';const d=document.createElement('div');o.append(d);const u=mk(f),end=()=>{o.remove();setTimeout(()=>rm(u),30000);};
    const e=(t,x)=>{const q=document.createElement(t);if(x)q.textContent=x;d.append(q);return q;};if(/^image\//.test(f.type))e('img').src=u;else if(/^video\//.test(f.type)){const v=e('video');v.src=u;v.controls=true;v.playsInline=true;}
    e('b','做好了');e('small',f.name+'　'+(f.size>1048576?(f.size/1048576).toFixed(1)+' MB':Math.max(1,Math.round(f.size/1024))+' KB'));
    const s=e('button',/^(image|video)\//.test(f.type)?'存到相簿或分享':'分享或存檔');s.className='pri';s.onclick=()=>navigator.share({files:[f]}).then(end,x=>{if(x&&x.name!=='AbortError')say('這支手機不能分享，請按「下載檔案」');});
    const g=e('button','下載檔案');g.onclick=()=>{const a=document.createElement('a');a.href=u;a.download=f.name;B.append(a);ac.call(a);a.remove();end();};e('button','關閉').onclick=end;
    /* 有對話框開著時（最上層），要放進裡面才按得到 */([...document.querySelectorAll('dialog[open]')].pop()||B).append(o);}
  window.rabyPhoneQ={share,typing};
  if(on())go(B.dataset.ph||'',true);
  const flat=matchMedia('(max-height:480px) and (orientation:landscape) and (pointer:coarse)'),tell=()=>{if(flat.matches&&on())say('手機轉直的，畫面會比較大、比較好按');};setTimeout(tell,900);flat.addEventListener&&flat.addEventListener('change',tell);
})();
