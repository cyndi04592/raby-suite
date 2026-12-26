'use strict';
/* v634 一起編輯：按鈕、分享視窗、從連結加入（文件、試算表、簡報共用）。同步的核心在 coedit.js，各工具的接頭在 coppt.js／cosheet.js／codoc.js，用到才載入。
   RABY_RELAY＝中繼的網址（relay/ 那個程式部署後的網址）。空的＝暫未開放：電腦上按鈕是灰的、按了只說明，不載入同步程式、不連任何主機；手機不顯示。 */
window.RABY_RELAY=window.RABY_RELAY||'';
(function(){
  if(!window.RABY_RELAY){
    const msg=()=>window.toast&&window.toast('「一起編輯」暫未開放'),b=document.createElement('button'),q=s=>document.querySelector(s),at=q('#bSave')||q('#offSave')||q('#aiCmd'),c=document.createElement('style');
    b.type='button';b.id='bCo';b.title='多人一起編輯：暫未開放';b.setAttribute('aria-disabled','true');b.innerHTML='一起編輯<span>（暫未開放）</span>';b.onclick=msg;c.textContent='#bCo{opacity:.5;white-space:nowrap}@media (max-width:1200px){#bCo span{display:none}}@media (max-width:820px){#bCo{display:none!important}}';document.head.append(c);at?at.before(b):q('#top').append(b);
    /* 之前傳出去的連結：打開時說明，不要沒反應 */
    if(/[#&]co=/.test(location.hash)){history.replaceState(null,'',location.pathname+location.search);const f=()=>setTimeout(msg,400);document.readyState==='complete'?f():addEventListener('load',f);}
    return;
  }
  const src=document.currentScript.src,ver=(/\?v=.*/.exec(src)||[''])[0],dir=src.replace(/coui\.js.*/,''),PPT=!!window.rabyPptDoc,$=s=>document.querySelector(s),mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;if(t==='button')e.type='button';return e;};
  const say=m=>window.toast&&window.toast(m);
  const COL=['#e4572e','#2e86de','#1f9d6b','#a64ac9','#d9822b','#c2356b','#0f8f9c','#6b6bd6'];
  let ld=null;const lib=()=>ld||(ld=(async()=>{for(const f of['coedit.js',PPT?'coppt.js':null,PPT?null:'cosheet.js',PPT?null:'codoc.js'])if(f)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=dir+f+ver;s.onload=ok;s.onerror=()=>no(new Error('程式載入失敗，請檢查網路'));document.head.append(s);});if(PPT)window.rabyCoApp=pptApp();else window.rabyCoApp=offApp();})().catch(e=>{ld=null;throw e;}));
  /* 各工具怎麼拿到現在這份、怎麼打開收到的那份 */
  function pptApp(){return{
    async now(){if(!S.deck)throw new Error('先打開或新增一份簡報');return{kind:'p',name:S.name,blob:await saveBlob()};},
    async open(kind,buf,name){const c=S.cur;load(await D.open(buf),name);S.saved=S.hist[0];if(!R||!R.O.join)go(c);return rabyCoPpt.make(S);},
    dirty:()=>!!S.deck&&S.hi>0&&S.saved!==S.hist[S.hi]};}
  function offApp(){const O=()=>window.__off;return{
    async now(){const o=O().cur;if(!o||!o.ctl)throw new Error('先打開或新增一份檔案');if(o.kind==='x'&&o.ctl.editing&&!o.ctl.commit())throw new Error('先把正在打的格子改好');return{kind:o.kind,name:o.name,blob:await O().blobOf(o),o};},
    async open(kind,buf,name,old){let j=null;if(kind==='w'&&!old)({buf,j}=rabyCoDoc.unpack(buf));const f=new Blob([buf]);let o=old;if(o){if(o.ctl){o.ctl.destroy();o.ctl=null;}if(o.host){o.host.remove();o.host=null;}o.blob=f;o.bv=o.ver;if(O().cur===o)O().cur=null;}else{o=O().list.find(q=>q.co0===this.room);if(o){await O().show(null);o.ctl&&o.ctl.destroy();o.ctl=null;o.host&&o.host.remove();o.host=null;o.blob=f;o.bv=o.ver;}else o=O().add({kind,name,blob:f,bv:0});}
      o.co0=this.room;if(kind==='x')rabyXlsx.setId(5e6);await O().show(o);const A=(kind==='x'?rabyCoSheet:rabyCoDoc).make(o);A.o=o;if(j)this.j=j;return A;},
    dirty:()=>false};}

  let R=null,C=null,A=null,st='';
  const me=()=>{let n='';try{n=localStorage.getItem('raby-co-name')||'';}catch(e){}return n;};
  const setMe=n=>{try{localStorage.setItem('raby-co-name',n);}catch(e){}if(R){R.O.name=n||'訪客';R.pres(true);}};
  const link=()=>location.origin+location.pathname+'#co='+C.room+'.'+C.key;
  function room(join){const r=new rabyCo.Room({url:RABY_RELAY,...C,name:me()||'訪客',col:COL[crypto.getRandomValues(new Uint8Array(1))[0]%COL.length],join,on:{state:s=>{st=s;paint();if(s==='on')clearTimeout(lost);else{clearTimeout(lost);lost=setTimeout(()=>say('連線斷了。你可以繼續改，連上以後會自己補過去'),4000);}},peers:()=>{paint();if(A&&A.peers)A.peers();},full:k=>{if(k==='peers'){say('這份已經有 30 個人在一起編輯，滿了');end();}else say('這份太大，連線主機放不下，後面改的別人可能收不到。請先存檔，重新開始一起編輯');},reset:async pend=>{/* 離線太久，中間的改動已經整理掉了：先把我這份留下來 */if(pend){say('離線太久，沒送出去的修改已經另外存成一個檔案');try{const n=await window.rabyCoApp.now(),a=document.createElement('a');a.href=URL.createObjectURL(n.blob);a.download=n.name.replace(/(\.\w+)?$/,'（我離線時改的）'+(PPT?'.pptx':n.kind==='x'?'.xlsx':'.docx'));a.click();}catch(e){}}},gone:e=>{say('一起編輯停下來了：'+(e&&e.message||e)+'。你手上這份還在，請先存檔');end();}}});return r;}let lost=0;
  async function start(){await lib();const app=rabyCoApp,n=await app.now(),buf=await n.blob.arrayBuffer();if(buf.byteLength>60e6)throw new Error('這份超過 60 MB，太大了，沒辦法一起編輯');C=rabyCo.make();app.room=C.room;R=room();try{await R.start();for(let i=0;!R.ready;i++){if(i>150)throw new Error('連不上連線主機，請檢查網路');await new Promise(r=>setTimeout(r,60));}
      A=await app.open(n.kind,buf,n.name,n.o);A.room(R);await R.host(A.pack?A.pack(buf):new Uint8Array(buf),n.kind,n.name,A);}catch(e){end();throw e;}A.on();A.stop=()=>end();keepHash();paint();return link();}
  async function join(p,quiet){await lib();const app=rabyCoApp;if(!quiet&&app.dirty()&&!await rabyConfirm('你目前這份還沒存成檔案，要換成大家共用的那一份嗎？',{ok:'打開共用的'}))return false;C=p;app.room=C.room;R=room(async q=>{if(q.kind!==(PPT?'p':window.RABY_OFF==='w'?'w':'x'))throw new Error('這個連結是別的工具的');if(A&&A.off)A.off();A=await app.open(q.kind,q.base.buffer.slice(q.base.byteOffset,q.base.byteOffset+q.base.byteLength),q.name);A.room(q.room);if(A.adopt)A.adopt(app.j);return A;});
    say('正在打開共用的檔案…');try{await R.start();for(let i=0;!R.live;i++){if(!R)return false;if(i>400||R.shut)throw new Error(R.ready&&!R.snap?'這個連結已經沒有內容了（兩週沒人打開就會清掉）':'連不上，請檢查網路或連結');await new Promise(r=>setTimeout(r,60));if(!R)throw new Error('沒有打開');}}catch(e){end();throw e;}A.on();A.stop=()=>end();keepHash();paint();say('打開了，你改的大家馬上看得到。兩週沒人打開會自動刪掉，要留請存成檔案');return true;}
  const keepHash=()=>{history.replaceState(null,'','#co='+C.room+'.'+C.key);};
  function end(){if(R)R.close();if(A&&A.off)A.off();R=null;A=null;C=null;st='';if(/co=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);paint();if(dlg&&dlg.open)dlg.close();}

  /* ---- 按鈕和視窗 ---- */
  const bt=mk('button'),btT=mk('span','coT','一起編輯');bt.setAttribute('aria-label','一起編輯');bt.innerHTML='<svg class="coI" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="2.8"/><path d="M2 16c0-3 2.200-4.800 5-4.800s5 1.800 5 4.800"/><path d="M12.600 4.400a2.800 2.800 0 0 1 0 5.200M14.600 11.700c2 .6 3.400 2.200 3.400 4.300"/></svg>';bt.append(btT);bt.id='bCo';bt.dataset.keep='';bt.title='傳一個連結，大家同時改同一份';const who=mk('span','coWho');bt.append(who);bt.onclick=()=>ui();
  const top=$('#top'),bf=$('#bSave')||$('#offSave')||$('#aiCmd');bf?bf.before(bt):top.append(bt);
  const ini=n=>[...(n||'?').trim()][0]||'?';
  function paint(){bt.classList.toggle('on',!!R);bt.classList.toggle('off',!!R&&st==='off');btT.textContent=R?(st==='off'?'連線中…':'一起編輯中'):'一起編輯';who.textContent='';bt.classList.remove('has');if(R){bt.classList.toggle('has',[...R.peers.values()].some(p=>p.name));const L=[...R.peers.values()].filter(p=>p.name);for(const p of L.slice(0,3)){const i=mk('i','',ini(p.name));i.style.background=p.col;i.title=p.name;who.append(i);}if(L.length>3)who.append(mk('i','more','+'+(L.length-3)));}if(dlg&&dlg.open)fill();if(window.rabyTopFit)rabyTopFit();}
  let dlg=null;const copy=async t=>{try{await navigator.clipboard.writeText(t);say('連結複製好了，傳給要一起改的人');}catch(e){say('請自己選起來複製');}};
  function ui(){if(!dlg){dlg=mk('dialog','rabyDlg coDlg');document.body.append(dlg);dlg.onclick=e=>{if(e.target===dlg)dlg.close();};}fill();dlg.showModal();}
  /* 主機上的那份不是永久保存：開始前、分享中、加入時都要講清楚（天數跟 relay/src/index.js 的 DAYS 一致） */
  const warn=()=>{const w=mk('div','coW');w.setAttribute('role','note');w.append(mk('b','','這裡不會永久保存'),mk('span','','兩週沒有人打開，共用的這一份就會自動刪掉，救不回來。要留的話，請存成檔案放在自己電腦。'));return w;};
  function fill(){const f=document.activeElement&&document.activeElement.id==='coName';if(f)return;dlg.textContent='';dlg.append(mk('h3','','一起編輯'));const nm=mk('label','coN','你的名字'),i=mk('input');i.id='coName';i.value=me();i.placeholder='別人會看到這個名字';i.maxLength=16;i.oninput=()=>setMe(i.value.trim());nm.append(i);
    const row=mk('div','coB'),x=mk('button','','關閉');x.onclick=()=>dlg.close();
    if(!R){dlg.append(mk('p','','按開始會有一個連結，傳給同事，打開就能同時改這一份，也看得到對方在改哪裡。'),nm,mk('p','coS','拿到連結的人都能看、能改。內容在你的電腦先加密，連線主機只負責轉傳，看不到內容。'),warn());const g=mk('button','pri','開始');g.onclick=async()=>{g.disabled=true;g.textContent='準備中…';try{const u=await start();fill();copy(u);}catch(e){console.error(e);say(e.message);if(dlg.open)fill();}};row.append(x,g);}
    else{const l=mk('div','coL'),t=mk('input');t.readOnly=true;t.value=link();t.onfocus=()=>t.select();const c=mk('button','pri','複製連結');c.onclick=()=>copy(link());l.append(t,c);dlg.append(l,nm);const P=mk('div','coP');const add=(n,col,k)=>{const r=mk('div'),d=mk('i','',ini(n));d.style.background=col;r.append(d,mk('span','',n+(k||'')));P.append(r);};add(me()||'訪客',R.O.col,'（你）');for(const p of R.peers.values())if(p.name)add(p.name,p.col);dlg.append(P,warn());if(st==='off')dlg.append(mk('p','coS','現在沒連上，正在重試。你改的會先留著。'));const s=mk('button','','停止（留下我這份）');s.onclick=()=>{end();say('停止了。你手上這份還在，其他人可以繼續');};row.append(s,x);}
    dlg.append(row);}
  const css=mk('style');css.textContent=`#bCo{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}#bCo .coI{display:none}@media (max-width:820px){#bCo{padding:0 9px;min-width:38px;justify-content:center}#bCo .coT{display:none}#bCo .coI{display:block}#bCo.has .coI,#bCo .coWho i:nth-child(n+2){display:none}}@media (max-width:480px){#offPdf,#bOut{display:none!important}}#bCo.on{border-color:var(--acc);color:var(--tx)}#bCo.off{opacity:.7}.coWho{display:inline-flex}.coWho:empty{display:none}.coWho i,.coP i{width:20px;height:20px;border-radius:50%;color:#fff;font:600 11px/20px system-ui;text-align:center;margin-left:-5px;box-shadow:0 0 0 2px var(--panel)}.coWho i:first-child{margin-left:0}.coWho .more{background:#666}
.coDlg h3{margin:0 0 10px;font-size:17px}.coDlg p{margin:0 0 14px;line-height:1.7;font-size:14px}.coDlg .coS{color:var(--mut);font-size:12.5px}.coN{display:flex;align-items:center;gap:10px;margin:0 0 14px;font-size:14px;white-space:nowrap}.coN input,.coL input{flex:1;min-width:0;height:36px;padding:0 10px;box-sizing:border-box}.coL{display:flex;gap:8px;margin:0 0 14px}.coB{display:flex;justify-content:flex-end;gap:8px}.coP{max-height:180px;overflow:auto;margin:0 0 14px}.coP div{display:flex;align-items:center;gap:10px;padding:5px 0;font-size:14px}.coP i{margin:0;box-shadow:none;width:24px;height:24px;line-height:24px}
.coW{display:grid;gap:3px;margin:0 0 14px;padding:10px 12px;border:1px solid rgba(240,170,60,.55);border-radius:10px;background:rgba(240,170,60,.12);font-size:13px;line-height:1.6}.coW b{color:#ffc46b}.coLay{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4}.coBox{position:absolute;border:2px solid var(--c);box-sizing:border-box;border-radius:2px}.coBox.e{border-style:dashed}.coBox b,.coCell b,.coCar b{position:absolute;left:-2px;bottom:100%;background:var(--c);color:#fff;font:600 11px/16px system-ui;padding:0 5px;border-radius:3px 3px 3px 0;white-space:nowrap}.coDoc{overflow:visible}.coCar{position:absolute;width:2px;margin-left:-1px;background:var(--c)}.coSel{position:absolute;background:var(--c);opacity:.22}.coDots{position:absolute;right:6px;top:6px;display:flex;gap:3px}.coDots i{width:9px;height:9px;border-radius:50%;box-shadow:0 0 0 1.5px #fff}`;document.head.append(css);
  window.rabyCoUI={start,join,end,link:()=>R?link():null,setMe,get room(){return R;},get app(){return A;}};
  const p=/[#&]co=([\w-]{20,40})\.([\w-]{22})/.exec(location.hash);const goJ=()=>setTimeout(()=>join({room:p[1],key:p[2]}).catch(e=>{console.error(e);say(e.message);}),50);
  if(p){document.readyState==='complete'?goJ():addEventListener('load',goJ);}
  addEventListener('hashchange',()=>{const q=/[#&]co=([\w-]{20,40})\.([\w-]{22})/.exec(location.hash);if(q&&(!C||C.room!==q[1])){end0();join({room:q[1],key:q[2]}).catch(e=>say(e.message));}});const end0=()=>{if(R){R.close();if(A&&A.off)A.off();R=null;A=null;}};
})();
