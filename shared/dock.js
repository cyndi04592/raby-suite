/* v448 面板拉出來浮動、拉寬拉窄、自動記住擺法、存成工作區（六個工具共用）。
   rabyDock.init({tool, flex, panels:[[id,選擇器,名稱,{own,w,h}]…], split:[上,下], row, cls:[[選擇器,class]…], vis:[選擇器…], toast, reg})
     flex＝#app 的第幾欄（從 0）會伸縮；own＝面板自己的標題列（拿來當把手，不另外加）；split＝同一欄上下兩個面板的分界可以拖；row(高)＝回傳 grid 的列（下面那一塊可以拉高，例如時間軸）。
   做法：面板的元素不搬家（選擇器、事件都不變），浮動只是 position:fixed；欄寬寫在 #app 的 style。擺法自動存在 localStorage raby-dock-工具（剪輯依工作區分開記），自己存的工作區在 raby-ws-工具。手機版面（body.ph）和 Tab 藏面板時不作用。 */
window.rabyDock=(function(){
  let C=null,app=null,L={},shield=null,busy=false,z=45;const B=document.body,E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;},$=s=>document.querySelector(s),cl=(v,a,b)=>Math.max(a,Math.min(Math.max(a,b),v));
  const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d;}catch(e){return d;}},ctx=()=>B.dataset.ws||'-',lay=()=>L[ctx()]||(L[ctx()]={f:{},w:{}}),save=()=>{try{localStorage.setItem('raby-dock-'+C.tool,JSON.stringify(L));}catch(e){}};
  const set=(e,o)=>{for(const k in o){if(o[k]==null)e.style.removeProperty(k);else e.style.setProperty(k,o[k],'important');}};
  const DOTS='<svg viewBox="0 0 22 6" width="22" height="6" fill="currentColor"><circle cx="5" cy="1.300" r="1"/><circle cx="11" cy="1.300" r="1"/><circle cx="17" cy="1.300" r="1"/><circle cx="5" cy="4.700" r="1"/><circle cx="11" cy="4.700" r="1"/><circle cx="17" cy="4.700" r="1"/></svg>',BACK='<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="M12.500 3.500h4v13h-4M3.500 10h8M8.500 7l3 3-3 3"/></svg>';
  const css=E('style');css.textContent=`.dkH{position:fixed;z-index:3;display:none;align-items:center;justify-content:center;height:14px;box-sizing:border-box;background:var(--panel);color:var(--mut);cursor:grab;user-select:none;touch-action:none}.dkH>svg{opacity:.4}.dkH:hover>svg{opacity:1}.dkH b,.dkH button{display:none}
.dkH.fl{height:28px;justify-content:flex-start;padding:0 5px 0 12px;border-radius:11px 11px 0 0;background:#2b2b2f;border-bottom:1px solid var(--line);font-size:12px;color:var(--tx)}.dkH.fl>svg{display:none}.dkH.fl b{display:block;flex:1;font-weight:600}.dkB{display:grid!important;place-items:center;flex:none;width:24px;height:22px;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;color:var(--mut);border-radius:6px}.dkB:hover{color:var(--tx);background:#ffffff1c!important}.dkH:not(.fl) .dkB{display:none!important}
.dkF{background-color:var(--panel)!important;border:1px solid #ffffff24!important;border-radius:11px!important;box-shadow:0 14px 40px #000a!important;overflow:auto}.dkOwn{cursor:grab;touch-action:none}.dkOwn .dkB{margin:-3px -4px -3px 6px}.dkF>.dkOwn{position:sticky;top:0;z-index:2;background:#2b2b2f}
.dkR{position:fixed;z-index:4;display:none;touch-action:none}.dkR.v{width:7px;cursor:col-resize}.dkR.h{height:7px;cursor:row-resize}.dkR:hover,.dkR.on{background:var(--acc);opacity:.55}.dkS{position:fixed;width:18px;height:18px;cursor:nwse-resize;display:none;touch-action:none}.dkS::after{content:'';position:absolute;right:4px;bottom:4px;width:7px;height:7px;border-right:1.500px solid var(--mut);border-bottom:1.500px solid var(--mut)}
.dkDrop{position:fixed;z-index:44;display:none;background:var(--acc);opacity:.22;pointer-events:none}.dkShield{position:fixed;inset:0;z-index:300}
body.noPanels .dkF,body.noPanels .dkH,body.noPanels .dkR,body.noPanels .dkS,body.ph .dkH,body.ph .dkR,body.ph .dkS{display:none!important}`;
  const off=()=>B.classList.contains('ph')||innerWidth<821||getComputedStyle(app).display!=='grid';
  const colOf=p=>{const n=parseInt(getComputedStyle(p.host).gridColumnStart);return n>0?n-1:p.col;};
  /* 照存的擺法套上去 */
  let phA=false;function apply(quiet){if(!C||busy)return;const ph=B.classList.contains('ph');if(quiet&&ph&&phA)return;phA=ph;busy=true;try{
    const o=off(),np=B.classList.contains('noPanels');set(app,{'grid-template-columns':null,'grid-template-rows':null});const S=lay(),flo=p=>!o&&!!S.f[p.id];
    C.P.forEach(p=>{const f=flo(p);p.el.classList.toggle('dkF',f);if(f){const q=S.f[p.id];q.w=cl(q.w,190,innerWidth-20);q.h=cl(q.h,120,innerHeight-20);q.x=cl(q.x,60-q.w,innerWidth-60);q.y=cl(q.y,0,innerHeight-40);p.z=p.z||++z;
        set(p.el,{position:'fixed',left:q.x+'px',top:q.y+'px',width:q.w+'px',height:q.h+'px','z-index':p.z,'max-height':'none','box-sizing':'border-box',flex:'none',margin:'0'});}
      else set(p.el,{position:null,left:null,top:null,width:null,height:null,'z-index':null,'max-height':null,'box-sizing':null,flex:null,margin:null});
      if(!p.own){p.el.style.removeProperty('padding-top');if(!o&&!(np&&!f)){const pt=parseFloat(getComputedStyle(p.el).paddingTop)||0;p.el.style.setProperty('padding-top',(f?28:14)+Math.min(pt,8)+'px','important');}}});
    if(!o&&!np){const cs=getComputedStyle(app),cols=cs.gridTemplateColumns.split(' ').map(parseFloat);if(cols.every(isFinite)&&cols.length>C.flex){const by={};C.P.forEach(p=>{const c=colOf(p);if(c>=0&&c!==C.flex)(by[c]=by[c]||[]).push(p);});let ch=false;C.cols=[];
        for(const c in by){const ps=by[c],alone=ps.every(flo);let w=S.w[c]||cols[c];w=cl(w,200,innerWidth*.45);if(alone){cols[c]=0;ch=true;}else{if(S.w[c]){cols[c]=w;ch=true;}C.cols.push(+c);}ps.forEach(p=>{if(p.host!==p.el)set(p.host,{'border-width':alone?'0':null,padding:alone?'0':null});});}
        if(ch)set(app,{'grid-template-columns':cols.map((v,i)=>i===C.flex?'minmax(0,1fr)':v+'px').join(' ')});}
      const r=C.row&&C.row(S.h);if(r&&S.h){S.h=cl(S.h,120,innerHeight*.7);set(app,{'grid-template-rows':C.row(S.h)});}}
    if(C.split&&!o){const[a,b]=C.split.map(s=>C.P.find(p=>p.el===$(s))),fa=flo(a),fb=flo(b);if(!fa&&!fb&&S.s){const q={flex:'1 1 0','max-height':'none','min-height':'60px'};set(a.el,q);set(b.el,q);const H=a.el.getBoundingClientRect().height+b.el.getBoundingClientRect().height;set(b.el,{flex:'0 1 '+Math.round((1-S.s)*H)+'px','box-sizing':'border-box'});}else{if(!fa)set(a.el,fb?{flex:'1 1 0','max-height':'none'}:{flex:null,'max-height':null,'min-height':null});if(!fb)set(b.el,fa?{flex:'1 1 0','max-height':'none'}:{flex:null,'max-height':null,'min-height':null});}}
  }finally{busy=false;}place();if(!quiet){busy=true;try{dispatchEvent(new Event('resize'));}finally{busy=false;}}}
  /* 把手、分界線跟著面板的位置 */
  let phD=false;function place(){if(!C)return;/* 手機沒有這些把手：收好一次就不用再量 */const ph=B.classList.contains('ph');if(ph&&phD)return;phD=ph;const o=off(),S=lay();C.P.forEach(p=>{const r=p.el.getBoundingClientRect(),vis=!o&&r.width>20&&r.height>20&&getComputedStyle(p.el).visibility!=='hidden',f=!!S.f[p.id];
      if(p.h){p.h.classList.toggle('fl',f);p.h.style.display=vis?'flex':'none';if(vis){const b=f?1:0,sb=p.el.offsetWidth-p.el.clientWidth-2*b;p.h.style.left=r.left+b+'px';p.h.style.top=r.top+b+'px';p.h.style.width=r.width-2*b-(f?0:Math.max(0,sb>3?sb:0))+'px';p.h.style.zIndex=f?p.z:3;}}
      if(p.btn)p.btn.style.setProperty('display',f?'grid':'none','important');p.s.style.display=vis&&f?'block':'none';if(f){p.s.style.left=r.right-18+'px';p.s.style.top=r.bottom-18+'px';p.s.style.zIndex=p.z;}});
    const ar=app.getBoundingClientRect(),cs=getComputedStyle(app),cols=cs.gridTemplateColumns.split(' ').map(parseFloat);let k=0;
    if(!o)(C.cols||[]).forEach(c=>{const g=C.gr[k]||(C.gr[k]=grip('v'));k++;const ps=C.P.filter(p=>colOf(p)===c&&!S.f[p.id]).map(p=>p.host.getBoundingClientRect()).filter(r=>r.width>0);if(!ps.length){g.style.display='none';return;}g._c=c;g._d=c>C.flex?-1:1;const t=Math.min(...ps.map(r=>r.top)),b=Math.max(...ps.map(r=>r.bottom));let x=ar.left;for(let i=0;i<c+(c<C.flex?1:0);i++)x+=cols[i];g.style.cssText='display:block;left:'+(x-3)+'px;top:'+t+'px;height:'+(b-t)+'px';});
    for(;k<C.gr.length;k++)C.gr[k].style.display='none';
    if(C.split){const[a,b]=C.split.map($),pa=C.P.find(p=>p.el===a),pb=C.P.find(p=>p.el===b),ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect(),ok=!o&&!S.f[pa.id]&&!S.f[pb.id]&&ra.height>20&&rb.height>20;C.sg.style.cssText=ok?'display:block;left:'+rb.left+'px;width:'+rb.width+'px;top:'+(rb.top-3)+'px':'display:none';}
    if(C.rg){const e=$(C.rowEl),r=e.getBoundingClientRect();C.rg.style.cssText=!o&&C.row(200)&&r.height>0?'display:block;left:'+r.left+'px;width:'+r.width+'px;top:'+(r.top-3)+'px':'display:none';}}
  let pt=0;const later=()=>{if(!pt)pt=requestAnimationFrame(()=>{pt=0;place();});};
  /* 拖曳：蓋一層透明的，滑過預覽框（iframe）也不會斷 */
  let last=null;
  function drag(e,cur,move,up,dbl){const tg=e.currentTarget,x0=e.clientX,y0=e.clientY;e.preventDefault();e.stopPropagation();const id=e.pointerId;shield=E('div','dkShield');shield.style.cursor=cur;B.append(shield);const m=v=>{if(v.pointerId===id)move(v);},u=v=>{if(v.pointerId!==id)return;removeEventListener('pointermove',m,true);removeEventListener('pointerup',u,true);removeEventListener('pointercancel',u,true);shield.remove();if(up)up(v);save();
      /* 蓋了一層之後瀏覽器不會送 dblclick，自己算兩下 */
      if(Math.hypot(v.clientX-x0,v.clientY-y0)>4)last=null;else if(last&&last.tg===tg&&v.timeStamp-last.t<420){last=null;if(dbl)dbl();}else last={tg,t:v.timeStamp};};addEventListener('pointermove',m,true);addEventListener('pointerup',u,true);addEventListener('pointercancel',u,true);}
  function grip(k){const g=E('div','dkR '+k);B.append(g);let q=0;const go=()=>{if(!q)q=requestAnimationFrame(()=>{q=0;apply();});};
    g.onpointerdown=e=>{if(e.button)return;g.classList.add('on');const S=lay(),end=()=>{g.classList.remove('on');apply();},dbl=()=>{if(k==='v')delete S.w[g._c];else if(g===C.rg)delete S.h;else delete S.s;save();apply();};
      if(k==='v'){const c=g._c,w0=parseFloat(getComputedStyle(app).gridTemplateColumns.split(' ')[c]),x0=e.clientX;drag(e,'col-resize',v=>{S.w[c]=cl(w0+(v.clientX-x0)*g._d,200,innerWidth*.45);go();},end,dbl);}
      else if(g===C.rg){const h0=$(C.rowEl).getBoundingClientRect().height,y0=e.clientY;drag(e,'row-resize',v=>{S.h=cl(h0-(v.clientY-y0),120,innerHeight*.7);go();},end,dbl);}
      else{const a=$(C.split[0]).getBoundingClientRect(),b=$(C.split[1]).getBoundingClientRect(),H=a.height+b.height;drag(e,'row-resize',v=>{S.s=cl((v.clientY-a.top)/H,.12,.88);go();},end,dbl);}};
    g.title='拖曳調大小，點兩下回到原本';return g;}
  const front=p=>{if(p.z!==z){if(z>52){C.P.forEach(q=>q.z=q.z?45:0);z=45;}p.z=++z;if(lay().f[p.id])p.el.style.setProperty('z-index',p.z,'important');place();}};
  function float(p,q){const r=p.el.getBoundingClientRect(),S=lay();S.f[p.id]=Object.assign({x:r.left-40,y:r.top+30,w:Math.max(240,r.width||300),h:cl(r.height||p.o.h||420,200,p.o.h||560)},q||{});p.z=++z;if(p.el.style.display==='none')p.el.style.display='';save();apply();}
  function dock(p){delete lay().f[p.id];save();apply();}
  const home=p=>{const c=colOf(p);return c>C.flex?'r':'l';};
  function hold(p,h){h.addEventListener('pointerdown',e=>{if(e.button||off()||e.target.closest('button,input,select'))return;if(p.own&&h.querySelector('[contenteditable=true]'))return;let on=!!lay().f[p.id];front(p);const x0=e.clientX,y0=e.clientY,q0=on?{...lay().f[p.id]}:null;let q=q0,dx=0,dy=0,near=false;
      drag(e,on?'grabbing':'grab',v=>{if(!on){if(Math.hypot(v.clientX-x0,v.clientY-y0)<7)return;const r=p.el.getBoundingClientRect();on=true;float(p,{x:r.left,y:r.top});q={...lay().f[p.id]};dx=cl(x0-r.left,20,q.w-40)-(x0-r.left);shield.style.cursor='grabbing';}
          const f=lay().f[p.id];f.x=q.x+v.clientX-x0-dx;f.y=Math.max(0,q.y+v.clientY-y0);set(p.el,{left:f.x+'px',top:f.y+'px'});place();
          const s=home(p);near=s==='r'?v.clientX>innerWidth-46:v.clientX<46;C.drop.style.cssText=near?'display:block;top:'+$('#top').offsetHeight+'px;bottom:0;width:'+(lay().w[colOf(p)]||q.w)+'px;'+(s==='r'?'right':'left')+':0':'display:none';},
        ()=>{C.drop.style.display='none';if(near)dock(p);},()=>lay().f[p.id]?dock(p):float(p));});}
  /* 工作區 */
  const WK=()=>'raby-ws-'+C.tool,wsList=()=>read(WK(),[]);
  function snap(){const S=lay();return{lay:JSON.parse(JSON.stringify(S)),ctx:B.dataset.ws||'',cls:(C.cls||[]).filter(([s,c])=>$(s)&&$(s).classList.contains(c)),hid:(C.vis||[]).filter(s=>$(s)&&$(s).style.display==='none')};}
  function put(w){if(w.ctx&&C.setCtx)C.setCtx(w.ctx);L[ctx()]=JSON.parse(JSON.stringify(w.lay));(C.cls||[]).forEach(([s,c])=>$(s)&&$(s).classList.toggle(c,(w.cls||[]).some(q=>q[0]===s&&q[1]===c)));(C.vis||[]).forEach(s=>{const e=$(s);if(e)e.style.display=(w.hid||[]).includes(s)?'none':'';});save();apply();}
  function wsSave(n){n=String(n||'').trim().slice(0,30);if(!n)throw new Error('要給名字');const l=wsList().filter(w=>w.name!==n);l.push({name:n,...snap()});localStorage.setItem(WK(),JSON.stringify(l));return n;}
  function wsLoad(n){const w=wsList().find(w=>w.name===n);if(!w)throw new Error('沒有這個工作區：'+n);put(w);return n;}
  function wsDel(n){const l=wsList();if(!l.some(w=>w.name===n))throw new Error('沒有這個工作區：'+n);localStorage.setItem(WK(),JSON.stringify(l.filter(w=>w.name!==n)));return true;}
  function reset(){L[ctx()]={f:{},w:{}};(C.cls||[]).forEach(([s,c])=>$(s)&&$(s).classList.remove(c));(C.vis||[]).forEach(s=>{if($(s))$(s).style.display='';});save();apply();}
  const err=e=>C.toast((e&&e.message)||String(e)),same=w=>{const a=snap();return JSON.stringify([w.lay,w.ctx,w.cls,w.hid])===JSON.stringify([a.lay,a.ctx,a.cls,a.hid]);};
  /* 「視窗」選單用：工作區子選單的內容（前面可以放工具自己的） */
  const wsItems=()=>{const l=wsList();return[...l.map(w=>({n:w.name,ck:same(w),f:()=>{try{wsLoad(w.name);}catch(e){err(e);}}})),...(l.length?['-']:[]),{n:'把現在的擺法存成工作區…',f:async()=>{const n=await rabyAsk('工作區名字','我的工作區'+(l.length?' '+(l.length+1):''));if(n==null||!String(n).trim())return;try{if(l.some(w=>w.name===String(n).trim())&&!(await rabyConfirm('已經有「'+n+'」，要換成現在的擺法嗎？')))return;C.toast('已存成工作區「'+wsSave(n)+'」，在「視窗 → 工作區」隨時換回來');}catch(e){err(e);}}},
    {n:'刪除工作區…',on:l.length>0,why:'還沒有自己存的工作區',f:async()=>{const n=await rabyChoose('要刪掉哪一個工作區？',l.map(w=>[w.name,w.name,'']));if(n)try{wsDel(n);C.toast('已刪除「'+n+'」');}catch(e){err(e);}}},{n:'回到原本的擺法',f:()=>{reset();C.toast('面板回到原本的位置和大小');}}];};
  const floatItem=()=>({n:'拉出來浮動',sub:C.P.map(p=>({n:p.name,ck:!!lay().f[p.id],f:()=>lay().f[p.id]?dock(p):float(p)}))});
  function init(c){C=c;app=$('#app');if(!app)return;document.head.append(css);L=read('raby-dock-'+c.tool,{});C.gr=[];C.drop=E('div','dkDrop');B.append(C.drop);
    C.P=c.panels.map(([id,s,name,o])=>{const el=$(s),p={id,el,name,o:o||{},col:c.col};let h=el;while(h.parentNode!==app)h=h.parentNode;p.host=h;p.s=E('div','dkS');B.append(p.s);p.s.onpointerdown=e=>{if(e.button)return;front(p);const q=lay().f[p.id],w=q.w,H=q.h,x=e.clientX,y=e.clientY;drag(e,'nwse-resize',v=>{q.w=cl(w+v.clientX-x,190,innerWidth-20);q.h=cl(H+v.clientY-y,120,innerHeight-20);set(el,{width:q.w+'px',height:q.h+'px'});place();},()=>apply());};
      const b=E('button','dkB');b.type='button';b.innerHTML=BACK;b.title='收回原本的位置';b.setAttribute('aria-label',b.title);b.onclick=()=>dock(p);
      if(p.o.own){p.own=$(p.o.own);p.own.classList.add('dkOwn');p.own.append(b);p.btn=b;p.own.title='拖出來＝變成浮動的面板；點兩下也可以';hold(p,p.own);}
      else{p.h=E('div','dkH');p.h.innerHTML=DOTS;p.h.append(E('b','',name),b);p.h.title='拖出來＝變成浮動的面板；點兩下也可以';B.append(p.h);hold(p,p.h);}
      el.addEventListener('pointerdown',()=>{if(lay().f[p.id])front(p);},true);return p;});
    if(c.split)C.sg=grip('h');if(c.row)C.rg=grip('h');
    const ro=new ResizeObserver(later);ro.observe(app);C.P.forEach(p=>{ro.observe(p.el);ro.observe(p.host);});[...app.children].forEach(e=>ro.observe(e));let k='';const key=()=>B.className.replace(/\s*show\w+/g,'')+'|'+B.dataset.ws;k=key();new MutationObserver(()=>{const n=key();if(n!==k){k=n;apply(true);later();}}).observe(B,{attributes:true,attributeFilter:['class','data-ws']});let rt=0;addEventListener('resize',()=>{if(busy)return;clearTimeout(rt);rt=setTimeout(()=>apply(true),60);});
    const N=r=>({nocommit:true,result:r}),pf=a=>{const p=C.P.find(p=>p.id===a.panel||p.name===a.panel);if(!p)throw new Error('沒有這個面板（可用 '+C.P.map(p=>p.id).join('、')+'）');return p;},ids=C.P.map(p=>p.id+'＝'+p.name).join('、');
    c.reg('panel.float','把面板拉出來浮動','panel（'+ids+'）, x, y, w, h',a=>{const q={};for(const k of['x','y','w','h'])if(a[k]!=null)q[k]=+a[k];float(pf(a),q);return N(true);});c.reg('panel.dock','把浮動的面板收回原位','panel（'+ids+'）',a=>{dock(pf(a));return N(true);});
    c.reg('workspace.save','把現在的面板擺法存成工作區','name',a=>N(wsSave(a.name)));c.reg('workspace.load','換成存過的工作區','name',a=>N(wsLoad(a.name)));c.reg('workspace.delete','刪掉存過的工作區','name',a=>N(wsDel(a.name)));c.reg('workspace.list','列出存過的工作區','',()=>N(wsList().map(w=>w.name)));c.reg('workspace.reset','面板回到原本的擺法','',()=>{reset();return N(true);});
    apply();setTimeout(()=>apply(),300);}
  return{init,apply,items:()=>[{n:'工作區',sub:wsItems()},floatItem()],wsItems,floatItem,get panels(){return C&&C.P;}};
})();
