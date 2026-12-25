/* v593 向量的「特別色版」（window.aiSpot，ai.html 載入）：刀模線、壓線、燙金、上光、白墨、指定色號各自一個版。
   資料就是文件色票 S.doc.gsw 多三個欄位：spot 是特別色、plate 印刷廠看到的版名、ov 疊印（底下的四色照印，不挖空）。
   認顏色：畫面上剛好是這個色碼的填色和外框就屬於這一版（跟全域色票同一個規則），所以新加的版會避開文件裡已經用到的色碼。
   匯出：shared/svg2pdf.js 會問 window.rabySpots()，PDF、.ai、.eps、印刷廠格式都自動分版。打開 .ai、PDF、.eps 時 fromFile() 把版放回色票。
   黑稿：有的印刷廠要每一版另外一個黑白檔，blackSVG() 只留這一版、換成黑色。 */
(function(){
  /* 版名用英文，印刷廠的機器不會變亂碼 */
  const PRE=[{n:'刀模線',plate:'DieCut',c:'#ff00aa',line:1,tip:'裁切的形狀，印刷廠照這條線做刀模'},{n:'壓線',plate:'Crease',c:'#0096ff',line:1,dash:'6,4',tip:'要摺的地方'},{n:'撕線',plate:'Perforation',c:'#ff7800',line:1,dash:'3,3',tip:'可以撕開的地方，像票根'},
    {n:'燙金',plate:'GoldFoil',c:'#c9a040',tip:'畫面上是代表色，不會有金屬反光'},{n:'燙銀',plate:'SilverFoil',c:'#aeb4bb',tip:'畫面上是代表色，不會有金屬反光'},{n:'局部上光',plate:'SpotUV',c:'#5ce0c8',tip:'只有這些地方亮亮的'},{n:'白墨',plate:'White',c:'#b9d2ff',tip:'透明貼紙、牛皮紙先印一層白；畫面用淺藍代表'},{n:'打凸',plate:'Emboss',c:'#8f7cff',tip:'紙面壓出高低'}];
  const list=()=>(S.doc.gsw||[]).filter(s=>s.spot),plateOf=s=>s.plate||s.name,used=()=>new Set([...colorRefs(S.objs).map(r=>r.hex),...(S.doc.gsw||[]).map(s=>s.c)]);
  window.rabySpots=()=>list().map(s=>({name:plateOf(s),c:s.c,ov:!!s.ov}));
  const n6=h=>/^#[0-9a-f]{6}$/i.test(h||'')?h.toLowerCase():null;
  /* 藍色加減 1 差一點點，眼睛看不出來，但不會跟本來就有的顏色混在一起 */
  function free(c){const u=used();let v=parseInt(c.slice(1),16);for(let k=0;k<40&&u.has('#'+v.toString(16).padStart(6,'0'));k++)v+=(v&255)>200?-1:1;return'#'+v.toString(16).padStart(6,'0');}
  const put=(s,o)=>{S.doc.gsw=(S.doc.gsw||[]).map(x=>x.id===s.id?{...x,...o}:x);return S.doc.gsw.find(x=>x.id===s.id);};
  function get(a){const v=a.id!=null?a.id:a.name!=null?a.name:a.spot,s=list().find(x=>x.id===+v||x.name===v||x.plate===v);if(!s)throw new Error('沒有這個特別色版：'+v);return s;}
  function add(a){const p=PRE.find(q=>q.n===a.name||q.plate===a.name),nm=String(a.name||'').trim().slice(0,60);if(!nm)throw new Error('要給版的名字');let s=list().find(x=>x.name===(p?p.n:nm)||p&&x.plate===p.plate);if(s)return s;
    const c=p?p.c:n6(a.color&&window.rabyColor?rabyColor.parse(a.color)||a.color:a.color);if(!c)throw new Error('要給 color（畫面上用什麼顏色代表）');const L=S.doc.gsw||[];s={id:Math.max(0,...L.map(x=>x.id))+1,name:p?p.n:nm,c:free(c),spot:true,plate:p?p.plate:nm,ov:a.overprint!=null?!!a.overprint:!!p};S.doc.gsw=[...L,s];S._lbl='加特別色版「'+s.name+'」';return s;}
  const lineOf=s=>{const p=PRE.find(q=>q.plate===s.plate);return p&&p.line?p:null;};
  function apply(s){const l=selObjs().filter(o=>o.type!=='image');if(!l.length)return 0;const p=lineOf(s),w=.25/25.4*boardPpi(curBoard());
    for(const o of l){if(p&&o.type!=='text'){const st=o.stroke&&typeof o.stroke==='object'?o.stroke:{};if(o.fill&&typeof o.fill==='object')o.fill={...o.fill,t:'none'};o.stroke={...st,on:true,t:'solid',c:s.c,w,dash:p.dash||''};delete o.wp;continue;}
      if(o.rich){colorRefs([o]).forEach(r=>r.set(s.c));continue;}
      const f=o.fill,no=f&&f.t==='none',st=o.stroke;if(o.type!=='text'&&no&&st&&st.on)o.stroke={...st,t:'solid',c:s.c};else if(f&&typeof f==='object')o.fill={...f,t:'solid',c:s.c};if(st&&st.on&&!no)o.stroke={...st,t:'solid',c:s.c};}
    S._lbl='改成「'+s.name+'」版';return l.length;}
  /* 這個東西只有特別色（刀模線、壓線）：印刷檢查不用管它太細、太靠邊 */
  function only(o){const L=list();if(!L.length||!o||o.type==='image')return false;const r=colorRefs([o]);return r.length>0&&r.every(q=>L.some(s=>s.c===q.hex&&lineOf(s)));}
  const SH='path,rect,circle,ellipse,line,polyline,polygon,text,tspan,textPath';
  /* hex＝只留這一版（變黑色）；null＝四色版（特別色拿掉，沒疊印的挖白） */
  function plateSVG(svg,hex,thumb){const h=document.createElement('div');h.style.cssText='position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none';h.innerHTML=svg.replace(/^<\?xml[^>]*>/,'');document.body.append(h);
    try{const s=h.querySelector('svg'),L=list(),hit=v=>{const c=v&&v!=='none'&&!/^url/.test(v)?rabySvgPdf.color(v):null;return c?rabySvgPdf.hx(c):'';};let n=0;
      const J=[...s.querySelectorAll(SH)].filter(e=>!e.closest('defs,clipPath,mask,pattern,symbol')).map(e=>{const c=getComputedStyle(e);return[e,hit(c.fill),hit(c.stroke),parseFloat(c.strokeWidth)>0,c.fill,c.stroke];});
      const mw=thumb?s.viewBox.baseVal.width/110:0;/* 小圖上細線要看得到 */
      for(const[e,f,k,w]of J){let hitN=0;if(mw&&w&&hex&&k===hex)e.style.strokeWidth=Math.max(mw,parseFloat(getComputedStyle(e).strokeWidth));const one=(p,v,on)=>{const q=L.find(x=>x.c===v);if(hex){const y=on&&v===hex;if(y)hitN=1;e.style.setProperty(p,y?'#000000':'none');}else if(q)e.style.setProperty(p,q.ov?'none':'#ffffff');};one('fill',f,true);one('stroke',k,w);n+=hitN;}
      if(hex)s.querySelectorAll('image').forEach(e=>e.remove());if(hex)s.querySelectorAll('[filter]').forEach(e=>e.removeAttribute('filter'));return{svg:new XMLSerializer().serializeToString(s),n};}finally{h.remove();}}
  const safe=t=>String(t||'').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,50);
  async function black(a){a=a||{};const L=a.name!=null||a.id!=null?[get(a)]:list();if(!L.length)throw new Error('還沒有特別色版');const B=boardsAll(),pp=B.map(boardPpi),mm=a.bleed!=null?+a.bleed:S.doc.pf?S.doc.pf.b:3,bl=pp.map(p=>mm/25.4*p);await fontsFor(S.objs.filter(o=>o.type==='text'&&V(o)),!a.noDownload);
    const out=[],empty=[];for(const s of L){const pg=B.map((b,i)=>({p:plateSVG(toSVG(b,bl[i]),s.c),i})).filter(q=>q.p.n);if(!pg.length){empty.push(s.name);continue;}
      const blob=await rabySvgPdf.make(pg.map(q=>q.p.svg),{dpi:600,ppis:pg.map(q=>pp[q.i]),bleeds:pg.map(q=>bl[q.i]),marks:a.marks!==false,cmyk:true,spots:[{name:'Black',c:'#000000',raw:true}]});out.push({name:safe((S.doc.fname?S.doc.fname+'-':'')+s.name)+'.pdf',blob,pages:pg.length});}
    if(!out.length)throw new Error('還沒有東西用到'+(L.length>1?'這些版':'「'+L[0].name+'」')+'：先選物件，再按版的名字');
    if(!a.noDownload)download(out.length>1?await rabyZip(out):out[0].blob,out.length>1?safe(S.doc.fname||'特別色版')+'-黑稿.zip':out[0].name);return{files:out,empty};}
  function fromFile(m){if(!m||!m.size)return 0;const R=colorRefs(S.objs);let n=0;for(const[nm,rgb]of m){let name=nm;try{if(/[\x80-\xff]/.test(nm)&&!/[^\x00-\xff]/.test(nm))name=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(nm,c=>c.charCodeAt(0)));}catch(e){}if(!rgb||/^(All|None|Cyan|Magenta|Yellow|Black)$/i.test(name))continue;const c='#'+rgb.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join(''),r=R.filter(q=>q.hex===c);if(!r.length)continue;
      const p=PRE.find(q=>q.plate===name),L=S.doc.gsw||[];if(L.some(x=>x.spot&&plateOf(x)===name))continue;let to=c;if(p||L.some(x=>x.c===c)){to=free(p?p.c:c);r.forEach(q=>q.set(to));}S.doc.gsw=[...L,{id:Math.max(0,...L.map(x=>x.id))+1,name:p?p.n:name,c:to,spot:true,plate:name,ov:!!p}];n++;}return n;}
  /* ---------- 視窗 ---------- */
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
  const css=E('style');css.textContent='#dSpot{width:min(680px,94vw)}#dSpot h3{margin:0 0 4px}#dSpot .sub{color:var(--mut);font-size:12px;margin:0 0 12px;line-height:1.6}#dSpot .chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}#dSpot .chips button{display:inline-flex;align-items:center;gap:7px;height:32px}#dSpot .chips i{width:12px;height:12px;border-radius:4px;flex:none}#dSpot .pl{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:12px;max-height:52vh;overflow:auto;padding:2px}#dSpot .pc{border:1px solid var(--line);border-radius:12px;padding:8px;background:var(--panel2);display:flex;flex-direction:column;gap:6px;min-width:0}#dSpot .th{height:104px;border-radius:8px;background:#e9e9ec;display:flex;align-items:center;justify-content:center;overflow:hidden}#dSpot .th img{max-width:100%;max-height:100%;background:#fff}#dSpot .nm{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600}#dSpot .nm i{width:12px;height:12px;border-radius:4px;flex:none}#dSpot .nm span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dSpot .ds{font-size:11px;color:var(--mut)}#dSpot .bt{display:flex;gap:4px}#dSpot .bt button{flex:1;height:26px;font-size:11px;padding:0 4px;white-space:nowrap}#dSpot label{font-size:11px;display:flex;align-items:center;gap:5px;color:var(--mut)}#dSpot .foot{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}'
    +'.gsw.spot{position:relative;overflow:hidden}.gsw.spot::after{content:"";position:absolute;right:0;bottom:0;border:5px solid;border-color:transparent #fff #fff transparent;filter:drop-shadow(0 0 1px #000)}';document.head.append(css);
  const go=async f=>{try{return await f();}catch(e){toast(e.message);}};
  function ui(){let d=document.getElementById('dSpot');if(d)d.remove();d=E('dialog');d.id='dSpot';document.body.append(d);d.onkeydown=e=>e.stopPropagation();d.addEventListener('close',()=>d.remove());
    const draw=()=>{d.textContent='';const n=selObjs().filter(o=>o.type!=='image').length;d.append(E('h3','','特別色版'),E('p','sub',n?`選了 ${n} 個東西，按一下就會變成那一版。`:'先在畫面上選要做的東西，再打開這裡按一下，就會變成那一版。'));
      const ch=E('div','chips');PRE.forEach(p=>{const b=E('button'),i=E('i');i.style.background=p.c;b.append(i,p.n);b.title=p.tip;b.onclick=()=>go(async()=>{const s=add({name:p.n}),k=apply(s);commit();buildProps();if(!k)toast('加好了「'+p.n+'」。選好東西再按一次，就會變成這一版');draw();});ch.append(b);});
      const o=E('button','','指定色號…');o.title='例如 PANTONE 186 C';o.onclick=()=>go(async()=>{const nm=await rabyAsk('色號，照色票本上的寫法（例如 PANTONE 186 C）','PANTONE ');if(!nm||!nm.trim()||/^pantone$/i.test(nm.trim()))return;const k=window.rabyColor&&rabyColor.find&&rabyColor.find(nm.trim()),f0=selObjs().map(o=>o.fill&&o.fill.t==='solid'&&n6(o.fill.c)).find(Boolean);let c=k&&n6(k.c||k.hex||k);if(!c){const q=await rabyAsk('畫面上先用什麼顏色代表？打色碼（色票本旁邊有印）',f0||'#c8102e');if(!q)return;c=n6(window.rabyColor&&rabyColor.parse(q)||q);if(!c)throw new Error('看不懂的色碼');}
        const s=add({name:nm.trim(),color:c,overprint:false});apply(s);commit();buildProps();draw();});ch.append(o);d.append(ch);
      const L=list(),pl=E('div','pl'),bd=curBoard();const th=(svg)=>{const t=E('div','th'),im=new Image();im.src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));im.onload=()=>URL.revokeObjectURL(im.src);t.append(im);return t;};
      if(L.length){const base=toSVG(bd),c0=E('div','pc');c0.append(th(plateSVG(base,null,1).svg),E('div','nm','四色'),E('div','ds','其他的東西'));pl.append(c0);
        L.forEach(s=>{const c=E('div','pc'),r=plateSVG(base,s.c,1),nm=E('div','nm'),i=E('i'),t=E('span','',s.name);i.style.background=s.c;nm.append(i,t);nm.title='印刷廠看到的版名：'+plateOf(s);const lb=E('label'),ck=E('input');ck.type='checkbox';ck.checked=!!s.ov;lb.append(ck,'疊印');lb.title='打勾＝底下的四色照樣印；不勾＝底下挖空';ck.onchange=()=>{put(s,{ov:ck.checked});S._lbl='疊印';commit();draw();};
          const bt=E('div','bt'),b1=E('button','','存黑稿'),b2=E('button','','移除');b1.disabled=!r.n;b1.title='只有這一版的黑白 PDF';b1.onclick=()=>go(async()=>{await black({id:s.id});toast('「'+s.name+'」黑稿下載了');});b2.title='變回一般顏色，東西不會不見';b2.onclick=()=>{S.doc.gsw=S.doc.gsw.filter(x=>x.id!==s.id);S._lbl='移除特別色版';commit();buildProps();draw();};bt.append(b1,b2);
          c.append(th(r.svg),nm,E('div','ds',r.n?plateOf(s)+'・'+r.n+' 個':'這個畫板還沒用到'),lb,bt);pl.append(c);});d.append(pl,E('p','sub','匯出 PDF、.ai、.eps 時會自動分版。漸層、陰影和照片進不了特別色版。'));}
      const ft=E('div','foot');if(L.length>1){const a=E('button','','全部黑稿（一版一個檔）');a.onclick=()=>go(async()=>{const r=await black({});toast(r.files.length+' 版黑稿下載了'+(r.empty.length?'；'+r.empty.join('、')+'還沒用到，沒有存':''));});ft.append(a);}
      const x=E('button','pri','完成');x.onclick=()=>d.close();ft.append(x);d.append(ft);};draw();d.showModal();}
  const info=b=>(b.spots&&b.spots.length?`。特別色自己一版：${b.spots.join('、')}`:'')+(b.spotLost?`。注意：有 ${b.spotLost} 個用到特別色的東西是漸層或有特效，會變成一般顏色`:'');
  window.aiSpot={PRE,list,add,apply,only,plateSVG,black,fromFile,ui,info,put,n6};
  reg('spot.add','加一個特別色版，選取的東西會變成這一版（刀模線、壓線、撕線、燙金、燙銀、局部上光、白墨、打凸，或自己打色號）','name, color（自己打色號時要給）, overprint 疊印, noApply',a=>{const s=add(a),n=a.noApply?0:apply(s);return{id:s.id,name:s.name,plate:plateOf(s),color:s.c,overprint:!!s.ov,applied:n};});
  reg('spot.set','改特別色版：疊印、版名','name 或 id, overprint, plate',a=>{const s=get(a),o={};if(a.overprint!=null)o.ov=!!a.overprint;if(a.plate)o.plate=String(a.plate).slice(0,60);S._lbl='改特別色版';const r=put(s,o);return{name:r.name,plate:plateOf(r),overprint:!!r.ov};});
  reg('spot.list','列出特別色版','',()=>({nocommit:true,result:list().map(s=>({id:s.id,name:s.name,plate:plateOf(s),color:s.c,overprint:!!s.ov}))}));
  reg('spot.black','特別色版各自存成黑白 PDF（給印刷廠做刀模、燙金版）','name（不給＝全部）, bleed 公釐, marks, noDownload',async a=>({nocommit:true,result:await black(a)}));
  reg('spot.panel','打開特別色版視窗','',()=>{ui();return{nocommit:true,result:true};});
})();
