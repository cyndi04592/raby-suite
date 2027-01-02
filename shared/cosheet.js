'use strict';
/* v634 多人同時編輯：試算表的接頭（核心在 coedit.js）。試算表的動作都走 tx()，這裡把每一步改了哪些格子、哪些設定變成改動送出去；別人的改動直接放進活頁簿再重算。
   鑰匙：c/工作表/列,欄 格子　r、k 列高欄寬　l 連結　m 註解　g 合併　u 圖表圖片　f/工作表/名稱 其他設定　N/工作表 新增刪除　O 工作表順序　W 名稱　P/路徑 圖片檔 */
window.rabyCoSheet=(function(){
  const Z=window.rabyXlsx,W=Z.W,FL=['name','hidden','tab','noGrid','showF','defW','defH','fr','filter','pr','prCh','ntCh','olB','olR','dv','cf','cfX','dvX','sp','prot','pv','tb','skel'];
  const js=v=>v==null?null:JSON.stringify(v,(k,x)=>k[0]==='_'?undefined:x instanceof Map?{$m:[...x]}:x instanceof Set?{$s:[...x]}:x),un=s=>s==null?undefined:JSON.parse(s,(k,x)=>x&&x.$m?new Map(x.$m):x&&x.$s?new Set(x.$s):x);
  /* 經過別人的插刪列欄 */
  const rgs=(v,op)=>{if(!v||typeof v!=='object')return v;if(Array.isArray(v))return v.map(x=>rgs(x,op)).filter(x=>x!==null);let o={};for(const k in v){const q=rgs(v[k],op);if(q!==null||v[k]===null)o[k]=q;}if(typeof v.r0==='number'&&typeof v.c0==='number'){const g=Z.opRange({r0:v.r0,c0:v.c0,r1:v.r1,c1:v.c1},op);if(!g)return null;Object.assign(o,g);}else if(typeof v.r==='number'&&typeof v.c==='number'){const g=Z.opRange({r0:v.r,c0:v.c,r1:v.r,c1:v.c},op);if(g){o.r=g.r0;o.c=g.c0;}}return o;};
  function mapSet(o,x){const q=o[1].split('/'),sid=x[1],op={t:x[2],at:x[3],n:x[4]},mv=n=>rabyCo.mvAt(n,x);let k=o[1],v=o[2];
    if(q[1]===sid&&/^[clm]$/.test(q[0])){let[r,c]=q[2].split(',').map(Number);if(op.t==='r')r=mv(r);else c=mv(c);if(r<0||c<0)return[];k=q[0]+'/'+sid+'/'+r+','+c;}
    else if(q[1]===sid&&(q[0]==='r'&&op.t==='r'||q[0]==='k'&&op.t==='c')){const n=mv(+q[2]);if(n<0)return[];k=q[0]+'/'+sid+'/'+n;}
    else if(q[1]===sid&&q[0]==='g'){const a=q[2].split(',').map(Number),g=Z.opRange({r0:a[0],c0:a[1],r1:a[2],c1:a[3]},op);if(!g||g.r0===g.r1&&g.c0===g.c1)return[];k='g/'+sid+'/'+[g.r0,g.c0,g.r1,g.c1];}
    else if(q[1]===sid&&(q[0]==='u'||q[0]==='f')&&v!=null&&/"r0?"/.test(v)){const g=rgs(JSON.parse(v),op);v=JSON.stringify(g);}
    if(q[0]==='c'&&v!=null&&v.includes('"f":')){const c=JSON.parse(v);if(c.f!=null){c.f=Z.mapRefs(c.f,(r,sn)=>(sn==null?q[1]===sid:sn===x[5])?Z.opRange(r,op):undefined);if(c.af&&q[1]===sid){const g=Z.opRange(Z.pRng(c.af),op);if(g)c.af=Z.rng(g);}v=JSON.stringify(c);}}
    return[['s',k,v]];}
  const FX=new Set(['g','u','f']);

  function make(o){const T=o.ctl,I=T.coIn,wb=T.wb,nS=wb.styles.length;let R=null,out=[],inv=[],c=null,xs=0;Z.setCo(true);rabyCo.setMap(mapSet);let ordL=wb.sheets.map(s=>String(s.id));/* 順序＝最後一次排的，沒排到的照編號接在後面：每個人算出來才會一樣 */const ordS=L=>{const P=new Map(ordL.map((i,j)=>[i,j]));return L.map(s=>[P.has(String(s.id))?P.get(String(s.id)):1e9,s]).sort((a,b)=>a[0]-b[0]||a[1].id-b[1].id).map(x=>x[1]);};const say=m=>window.toast(m),by=id=>wb.sheets.find(s=>String(s.id)===id);
    /* 樣式：檔案裡本來有的用編號，後來的整個寫出來 */const SC=new Map(),st=i=>{if(!i)return undefined;if(i<nS)return i;let v=SC.get(i);if(!v)SC.set(i,v=JSON.parse(JSON.stringify(wb.styles[i])));return v;},sd=v=>v==null?0:typeof v==='number'?v:Z.styleId(wb,v);
    const cE=x=>{if(!x)return null;const q={};for(const k in x)if(k[0]!=='_'&&x[k]!==undefined&&k!=='s'&&!(k==='v'&&x.f!=null))q[k]=x[k];const s=st(x.s);if(s!==undefined)q.s=s;return Object.keys(q).length?JSON.stringify(q):null;},cD=s=>{const x=JSON.parse(s);x.s=sd(x.s);if(x.v===undefined)x.v=null;return x;};
    const dE=x=>{if(!x)return null;const q={...x};if(q.s!=null)q.s=st(q.s)??0;const s=js(q);return s==='{}'?null:s;},dD=s=>{const x=un(s);if(x.s!=null)x.s=sd(x.s);return x;};
    const rc=k=>{const q=k%W;return(k-q)/W+','+q;},cr=s=>{const[r,q]=s.split(',').map(Number);return r*W+q;},gk=m=>[m.r0,m.c0,m.r1,m.c1].join();
    const set=(k,v,old)=>{if(v===old)return;out.push(['s',k,v]);inv.unshift(['s',k,old]);};
    const parts=new Set(wb.parts.keys());const pics=()=>{if(wb.parts.size===parts.size)return;for(const[p,v]of wb.parts)if(!parts.has(p)){parts.add(p);out.push(['s','P/'+p,R.ref(typeof v==='string'?new TextEncoder().encode(v):v)]);}};
    const fE=(s,k)=>{const v=s[k];return v===undefined||v===null||v===false||Array.isArray(v)&&!v.length&&k!=='dv'&&k!=='cf'?null:js(v);};
    const mapD=(p,id,a,b,E,K)=>{if(a===b)return;for(const[k,v]of b||[])if(!a||a.get(k)!==v)set(p+'/'+id+'/'+K(k),E(v),E(a&&a.get(k)));for(const[k,v]of a||[])if(!b||!b.has(k))set(p+'/'+id+'/'+K(k),null,E(v));};
    const idt=k=>k;
    /* 整張工作表寫成改動 */
    const dump=s=>{const L=[],id=String(s.id);L.push(['s','N/'+id,js({name:s.name,defW:s.defW,defH:s.defH})]);for(const k of FL){const v=fE(s,k);if(v!=null)L.push(['s','f/'+id+'/'+k,v]);}for(const[k,x]of s.cells){const v=cE(x);if(v)L.push(['s','c/'+id+'/'+rc(k),v]);}for(const[p,M,K,E]of[['r',s.rows,idt,dE],['k',s.cols,idt,dE],['l',s.links,rc,js],['m',s.nt,rc,js]])for(const[k,x]of M||[]){const v=E(x);if(v!=null)L.push(['s',p+'/'+id+'/'+K(k),v]);}for(const m of s.merges)L.push(['s','g/'+id+'/'+gk(m),'1']);for(const u of s.uc||[])L.push(['s','u/'+id+'/'+u.id,js(u)]);if((s.uc||[]).length>1)L.push(['s','f/'+id+'/uo',JSON.stringify(s.uc.map(u=>u.id))]);return L;};
    const uOrd=L=>JSON.stringify((L||[]).map(u=>u.id));
    function newC(){c={d:[],snaps:new Map(),seen:new Map(),sheets:wb.sheets.slice(),names:wb.names};}
    const back=(s)=>{const q=I.shot(s);for(const[t,k,v]of c.d)if(t===s){if(v)q.cells.set(k,v);else q.cells.delete(k);}return{...q,skel:s.skel,defH:s.defH};};
    /* 到目前為止改了什麼，寫成改動 */
    function flush(){const q=c;if(!q)return;pics();const old=new Set(q.sheets),now=new Set(wb.sheets);const done=new Set();
      for(const s of wb.sheets)if(!old.has(s)){const L=dump(s);out.push(...L);inv.unshift(['s','N/'+s.id,null]);done.add(s);}
      for(const s of q.sheets)if(!now.has(s)){/* 刪掉的：先把這一步裡改過的換回去再記 */const a=q.snaps.get(s);out.push(['s','N/'+s.id,null]);inv.unshift(...dump(a?{...s,...a,cells:a.cells||s.cells}:s));done.add(s);}
      const cell=(s,k,a)=>set('c/'+s.id+'/'+rc(k),cE(s.cells.get(k)),cE(a));
      for(const[s,k,a]of q.d){if(done.has(s)||q.snaps.get(s)&&q.snaps.get(s).cells)continue;cell(s,k,a);}
      for(const[s,a]of q.snaps){if(done.has(s))continue;const id=String(s.id);if(a.cells){for(const[k,x]of s.cells)if(a.cells.get(k)!==x)cell(s,k,a.cells.get(k));for(const[k,x]of a.cells)if(!s.cells.has(k))cell(s,k,x);}
        for(const k of FL)if(a[k]!==s[k])set('f/'+id+'/'+k,fE(s,k),fE(a,k));mapD('r',id,a.rows,s.rows,dE,idt);mapD('k',id,a.cols,s.cols,dE,idt);mapD('l',id,a.links,s.links,js,rc);mapD('m',id,a.nt,s.nt,js,rc);
        if(a.merges!==s.merges){const A=new Set(a.merges.map(gk)),B=new Set(s.merges.map(gk));for(const g of A)if(!B.has(g))set('g/'+id+'/'+g,null,'1');for(const g of B)if(!A.has(g))set('g/'+id+'/'+g,'1',null);}
        if(a.uc!==s.uc){const A=new Map((a.uc||[]).map(u=>[u.id,u])),B=new Map((s.uc||[]).map(u=>[u.id,u]));for(const[i,u]of A)if(!B.has(i))set('u/'+id+'/'+i,null,js(u));for(const[i,u]of B)if(A.get(i)!==u)set('u/'+id+'/'+i,js(u),A.has(i)?js(A.get(i)):null);const x=uOrd(a.uc),y=uOrd(s.uc);if(x!==y)set('f/'+id+'/uo',y,x);}}
      const O=L=>JSON.stringify(L.map(s=>String(s.id)));if(O(q.sheets)!==O(wb.sheets)){set('O',O(wb.sheets),O(q.sheets));ordL=wb.sheets.map(s=>String(s.id));}if(q.names!==wb.names)set('W',js(wb.names),js(q.names));newC();}
    /* 刪列欄的反方向：插回來，再把被刪掉的、公式變成 #REF! 的補回去 */
    function invX(s,op,name){const id=String(s.id),rv={t:op.t,at:op.at,n:-op.n},L=[['x',id,op.t,op.at,-op.n,name]];if(op.n>0)return L;const gone=p=>p>=op.at&&p<op.at-op.n;const cg=(M,p,E)=>{for(const[k,x]of M||[]){const q=k%W;if(gone(op.t==='r'?(k-q)/W:q)){const v=E(x);if(v!=null)L.push(['s',p+'/'+id+'/'+rc(k),v]);}}};cg(s.cells,'c',cE);cg(s.links,'l',js);cg(s.nt,'m',js);for(const[k,x]of op.t==='r'?s.rows:s.cols)if(gone(k))L.push(['s',(op.t==='r'?'r/':'k/')+id+'/'+k,dE(x)]);
      for(const m of s.merges){const g=Z.opRange(m,op),h=g&&(g.r1>g.r0||g.c1>g.c0)&&Z.opRange(g,rv);if(!h||gk(h)!==gk(m)){if(h)L.push(['s','g/'+id+'/'+gk(h),null]);L.push(['s','g/'+id+'/'+gk(m),'1']);}}
      for(const t of wb.sheets){for(const[k,x]of t.cells)if(x.f!=null){const f=(f,p)=>Z.mapRefs(f,(q,sn)=>(sn==null?t===s:sn===name)?Z.opRange(q,p):undefined);if(f(f(x.f,op),rv)!==x.f)L.push(['s','c/'+t.id+'/'+rc(k),cE(x)]);}for(const k of['dv','cf','sp','filter','tb','pv','fr'])if(fE(t,k)!=null&&fE(t,k)!=='[]')L.push(['s','f/'+t.id+'/'+k,fE(t,k)]);for(const u of t.uc||[])L.push(['s','u/'+t.id+'/'+u.id,js(u)]);}L.push(['s','W',js(wb.names)]);return L;}

    const step=(k,t)=>{const u=R[k]();if(!u)return I.sync(),say('沒有可以'+t+'的了');say(t+'：'+u.l);R.pres();};
    const co={begin(){out=[];inv=[];newC();},snap(s,full){if(!c)return;const a=c.snaps.get(s);if(a){if(full&&!a.cells)c.snaps.set(s,{...a,cells:back(s).cells});return;}c.snaps.set(s,full?back(s):{...I.lay(s),skel:s.skel,defH:s.defH});},
      put(s,k,v){if(!c)return;const sp=c.snaps.get(s);if(sp&&sp.cells)return;let q=c.seen.get(s);if(!q)c.seen.set(s,q=new Set());if(!q.has(k)){q.add(k);c.d.push([s,k,v]);}},
      str(op,fn){flush();const s=T.sheet,L=invX(s,op,s.name);out.push(['x',String(s.id),op.t,op.at,op.n,s.name]);inv.unshift(...L);const k=c;c=null;try{fn();}finally{c=k;newC();}},
      end(q){flush();c=null;const f=out,r=inv;out=[];inv=[];if(f.length)R.step(f,r,q.label||'編輯',false);R.pres();},
      id:()=>1e6+Math.floor(Math.random()*2e9),undo(){step('undo','復原');},redo(){step('redo','重做');},can:i=>!!R&&(i?R.red:R.und).length>0,sel(){if(R)R.pres();},draw};

    const A={str:false,room:r=>{R=r;},before(){},heal:k=>FX.has(k[0])&&k[1]==='/',
      healX(id){const s=by(id),L=[];if(!s)return L;for(const k of['merges','dv','cf','sp','filter','tb','pv','fr'])L.push('f/'+id+'/'+k);for(const u of s.uc||[])L.push('u/'+id+'/'+u.id);if(wb.names.length)L.push('W');for(const t of wb.sheets)for(const[k,x]of t.cells)if(x.f!=null&&x.f.includes(':')&&(t===s||x.f.includes('!'))){if(L.length>3000)return L;L.push('c/'+t.id+'/'+rc(k));}return L;},
      value(k){if(k==='W')return js(wb.names);const q=k.split('/'),s=by(q[1]);if(!s)return null;if(q[0]==='c')return cE(s.cells.get(cr(q[2])));if(q[0]==='g')return s.merges.some(m=>gk(m)===q[2])?'1':null;if(q[0]==='u'){const u=(s.uc||[]).find(u=>String(u.id)===q[2]);return u?js(u):null;}return q[2]==='uo'?uOrd(s.uc):fE(s,q[2]);},
      /* 放進活頁簿。rv＝要回傳反方向的改動 */
      apply(L,rv){const inv=[],chg=[];let full=false,lay=false;const own=new Map();/* 第一次改到才複製一份 */const M=(s,k)=>{const q=s.id+k;if(!own.has(q)){s[k]=new Map(s[k]);own.set(q,1);}return s[k];};
        for(const e of L){if(e[0]==='x'){const s=by(e[1]);if(!s)continue;const op={t:e[2],at:e[3],n:e[4]};if(rv)inv.unshift(...invX(s,op,s.name));I.core(s,op);own.clear();full=true;const mv=p=>{const q=rabyCo.mvAt(p,e);return q<0?e[3]:q;};if(s===T.sheet){const S=I.S,[a,b]=op.t==='r'?['r','c']:['c','r'];S[a]=mv(S[a]);S['a'+a]=mv(S['a'+a]);S['e'+a]=S['e'+a]>=(op.t==='r'?Z.RMAX:Z.CMAX)?S['e'+a]:mv(S['e'+a]);S.x=[];}if(I.ed&&I.ed.sh===s)I.ed[op.t]=mv(I.ed[op.t]);continue;}
          const q=e[1].split('/'),v=e[2],t=q[0];const bk=old=>{if(rv&&old!==v)inv.unshift(['s',e[1],old]);};
          if(t==='P'){const p=q.slice(1).join('/'),u=v&&R.deref(v);if(u&&!wb.parts.has(p)){wb.parts.set(p,u);parts.add(p);(wb.picM=wb.picM||new Set()).add(p);}continue;}
          if(t==='O'){bk(JSON.stringify(wb.sheets.map(s=>String(s.id))));ordL=JSON.parse(v);I.sheets(ordS(wb.sheets));full=true;continue;}
          if(t==='W'){bk(js(wb.names));wb.names=un(v)||[];full=true;continue;}
          if(t==='N'){const s=by(q[1]);full=true;if(v==null){if(!s||wb.sheets.length<2)continue;if(rv)inv.unshift(...dump(s),['s','O',JSON.stringify(wb.sheets.map(s=>String(s.id)))]);const N=wb.sheets.filter(x=>x!==s);if(!N.some(x=>!x.hidden))N[0].hidden=0;I.sheets(ordS(N));if(s.id&&!rv&&!by(q[1]))say('「'+s.name+'」這張工作表被刪掉了');}else if(!s){const d=un(v),n=Z.newSheet(d.name);n.id=+q[1];Object.assign(n,{defW:d.defW,defH:d.defH,dv:[],cf:[],uc:[],sp:[]});I.sheets(ordS([...wb.sheets,n]));if(rv)inv.unshift(['s','N/'+q[1],null]);}continue;}
          const s=by(q[1]);if(!s)continue;
          if(t==='c'){const k=cr(q[2]),old=s.cells.get(k);if(rv)bk(cE(old));chg.push([s,k,old]);if(v==null)s.cells.delete(k);else s.cells.set(k,cD(v));s.rev++;}
          else if(t==='r'||t==='k'){const m=M(s,t==='r'?'rows':'cols');if(rv)bk(dE(m.get(+q[2])));if(v==null)m.delete(+q[2]);else m.set(+q[2],dD(v));full=true;}
          else if(t==='l'||t==='m'){const f=t==='l'?'links':'nt',m=M(s,f),k=cr(q[2]);if(rv)bk(js(m.get(k)));if(v==null)m.delete(k);else m.set(k,un(v));full=true;}
          else if(t==='g'){const[r0,c0,r1,c1]=q[2].split(',').map(Number),has=s.merges.some(m=>gk(m)===q[2]);if(rv)bk(has?'1':null);if(v==null)s.merges=s.merges.filter(m=>gk(m)!==q[2]);else if(!has)s.merges=[...s.merges.filter(m=>m.r1<r0||m.r0>r1||m.c1<c0||m.c0>c1),{r0,c0,r1,c1}];full=true;}
          else if(t==='u'){const L=s.uc||[],i=L.findIndex(u=>String(u.id)===q[2]);if(rv)bk(i<0?null:js(L[i]));s.uc=v==null?L.filter((u,j)=>j!==i):i<0?[...L,un(v)]:L.map((u,j)=>j===i?un(v):u);full=true;}
          else if(t==='f'){if(q[2]==='uo'){if(rv)bk(uOrd(s.uc));const P=new Map(JSON.parse(v||'[]').map((i,j)=>[i,j]));s.uc=(s.uc||[]).map((u,j)=>[P.has(u.id)?P.get(u.id):1e6+j,u]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);}else{if(rv)bk(fE(s,q[2]));s[q[2]]=v==null?(/^(dv|cf|uc|sp|merges|olB|olR)$/.test(q[2])?(q[2][0]==='o'?undefined:[]):q[2]==='fr'?{r:0,c:0}:q[2]==='pr'?{}:q[2]==='filter'?null:undefined):un(v);}s.rev++;full=true;}}
        for(const s of wb.sheets)s._bad=null;I.after(0,full?null:chg);if(I.ed&&I.place)I.place();return inv;},
      where(){const s=T.sheet,S=I.S,g=T.cur();return{s:String(s.id),g:[g.r0,g.c0,g.r1,g.c1],e:I.ed?1:0};},peers:()=>draw(),
      digest(){const m=new Map();for(const s of wb.sheets)for(const e of dump(s))m.set(e[1],e[2]);m.set('O',JSON.stringify(wb.sheets.map(s=>String(s.id))));m.set('W',js(wb.names));for(const s of wb.sheets)for(const[k,x]of s.cells)if(x.f!=null)m.set('v/'+s.id+'/'+rc(k),JSON.stringify(x.v));return[...m].sort((a,b)=>a[0]<b[0]?-1:1);},
      on(){draw();},off(){T.coIn.set(null);Z.setCo(false);if(lay)lay.remove();}};
    I.set(co);
    let lay=null;function draw(){if(!lay){lay=document.createElement('div');lay.className='coLay';I.G.append(lay);}lay.textContent='';if(!R)return;const[hw,hh]=I.head(),me=String(T.sheet.id);lay.style.clipPath='inset('+hh+'px 0 0 '+hw+'px)';for(const p of R.peers.values()){if(!p.at||!p.name||p.at.s!==me)continue;const[r0,c0,r1,c1]=p.at.g,b=I.box(T.sheet,{r0,c0,r1:Math.min(r1,I.n[0]-1),c1:Math.min(c1,I.n[1]-1)});if(!b||b.some(x=>!isFinite(x)))continue;const d=document.createElement('div');d.className='coBox coCell'+(p.at.e?' e':'');d.style.cssText=`left:${b[0]}px;top:${b[1]}px;width:${b[2]-b[0]}px;height:${b[3]-b[1]}px;--c:${p.col}`;const n=document.createElement('b');n.textContent=p.name;d.append(n);if(r0===0||b[1]<hh+18)n.style.cssText='bottom:auto;top:100%;border-radius:0 3px 3px 3px';lay.append(d);}}
    return A;}
  return{make,mapSet};
})();
