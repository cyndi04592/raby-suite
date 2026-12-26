'use strict';
/* v634 多人同時編輯：簡報的接頭（核心在 coedit.js）。
   每個檔（投影片、版面…）拆成「外框＋裡面一個一個的東西」，所以兩個人在同一張改不同的框不會互相蓋掉；同一個框裡改不同的字也會合起來。
   鑰匙：F|檔名＝外框（東西的位置放 <@編號>）、E|檔名|編號＝那個東西（前面 <@前一個>）、P|檔名＝圖片等（值是檔案代號） */
window.rabyCoPpt=(function(){
  const D=window.rabyPptDoc,TAG=/<!--[\s\S]*?-->|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g;
  const CONT=[[/^ppt\/(slides|slideLayouts|slideMasters|notesSlides)\/[^/]+\.xml$/,'p:spTree',s=>(/<p:cNvPr\s[^>]*?\bid="(\d+)"/.exec(s)||[])[1],/^<(p:nvGrpSpPr|p:grpSpPr|p:extLst)\b/],[/^ppt\/presentation\.xml$/,'p:sldIdLst',s=>(/\bid="(\d+)"/.exec(s)||[])[1]],[/\.rels$/,'Relationships',s=>(/\bId="([^"]+)"/.exec(s)||[])[1]],[/^\[Content_Types\]\.xml$/,'Types',s=>(/\b(?:PartName|Extension)="([^"]+)"/.exec(s)||[])[1]]];
  /* 找出容器裡第一層的每一個東西 */
  function split(path,s){const C=CONT.find(c=>c[0].test(path));if(!C)return null;TAG.lastIndex=0;let m,dep=-1,st=0,skel='',at=0,open=false;const it=new Map();while(m=TAG.exec(s)){if(!m[2])continue;const end=m[1],self=m[3].endsWith('/');if(!open){if(m[2]===C[1]&&!end&&!self){open=true;dep=0;skel=s.slice(0,TAG.lastIndex);at=TAG.lastIndex;}continue;}
      if(end){if(dep===0){skel+=s.slice(at,m.index)+s.slice(m.index);at=-1;break;}dep--;}else{if(dep===0)st=m.index;if(!self)dep++;}
      if(dep===0&&(end||self)){const x=s.slice(st,TAG.lastIndex);let id=C[3]&&C[3].test(x)?null:C[2](x);if(id){id=id.replace(/[<>|]/g,'');while(it.has(id))id+='~';skel+=s.slice(at,st)+'<@'+id+'>';at=TAG.lastIndex;it.set(id,x);}}}
    if(!open||at>=0)return null;let prev='';for(const[k,x]of it){it.set(k,'<@'+prev+'>'+x);prev=k;}return{skel,it};}
  function join(skel,get,ids){const seen=new Set(),L=[];const parts=skel.split(/<@([^>]*)>/);for(let i=1;i<parts.length;i+=2)if(!seen.has(parts[i])&&get(parts[i])!=null){seen.add(parts[i]);L.push(parts[i]);}
    if(ids.size===seen.size&&parts.length===seen.size*2+1){let o='';for(let i=0;i<parts.length;i++)o+=i%2?get(parts[i]).replace(/^<@[^>]*>/,''):parts[i];return o;}
    /* 外框沒寫到的（兩個人同時加的）：放在它原本的前一個後面 */const G=new Map(),pre=[];for(const id of[...ids].sort())if(!seen.has(id)){const a=/^<@([^>]*)>/.exec(get(id)||'');const q=a&&a[1];if(q&&(seen.has(q)||ids.has(q)&&q!==id)){(G.get(q)||G.set(q,[]).get(q)).push(id);}else pre.push(id);}
    const out=[],done=new Set(),put=id=>{if(done.has(id))return;done.add(id);out.push(id);for(const q of G.get(id)||[])put(q);};for(const id of L)put(id);for(const id of pre)put(id);for(const id of[...ids].sort())put(id);
    /* 固定的部分：東西都在兩段固定文字中間，前段在前、後段在後 */let head=parts[0],tail='';for(let i=2;i<parts.length;i+=2)tail+=parts[i];if(parts.length===1){const k=skel.lastIndexOf('</');/* 原本是空的 */head=parts[0];const C=/<(p:spTree|p:sldIdLst|Relationships|Types)\b[^>]*>(?=(?:(?!<\/\1>)[\s\S])*<\/\1>)/.exec(skel);if(C){const e=skel.indexOf('</'+C[1]+'>');head=skel.slice(0,e);tail=skel.slice(e);}else if(k>=0){head=skel.slice(0,k);tail=skel.slice(k);}}
    return head+out.map(id=>get(id).replace(/^<@[^>]*>/,'')).join('')+tail;}
  const isX=(p,v)=>typeof v==='string'||/\.(xml|rels|vml)$/i.test(p)||p==='[Content_Types].xml';

  function make(S){const deck=S.deck;let R=null;const last=new Map(),ids=new Map();/* 檔名→裡面有哪些編號 */
    /* 大家從同一份檔案開始：先換成同一種寫法 */
    for(const p of[...deck.parts.keys()])if(isX(p,deck.parts.get(p))){const t=deck.txt(p),x=new DOMParser().parseFromString(t,'application/xml');if(!x.getElementsByTagName('parsererror').length)deck.parts.set(p,new XMLSerializer().serializeToString(x));}
    deck.dom.clear();deck.dirty.clear();deck._rel.clear();deck._ctx.clear();deck.co=true;
    const base=new Map();for(const[p,v]of deck.parts){last.set(p,v);if(typeof v!=='string')base.set(p,v);}
    const cutUp=(p,v,M)=>{const c=split(p,v);const K=new Set();if(!c){M.set('F|'+p,v);}else{M.set('F|'+p,c.skel);for(const[id,x]of c.it){M.set('E|'+p+'|'+id,x);K.add(id);}}ids.set(p,K);};
    const A={str:true,model(){const M=new Map();for(const[p,v]of deck.parts)if(typeof v==='string')cutUp(p,v,M);return M;},room:r=>{R=r;},
      before(){if(S.ed){if(pend())flushType();}deck.flush();A.local('編輯');},
      /* 我改了什麼 */
      local(label){let ch=[];const P=deck.parts;for(const[p,v]of P)if(last.get(p)!==v){last.set(p,v);if(typeof v!=='string'){ch.push(['P|'+p,R.ref(v)]);continue;}
          const N=new Map(),old=ids.get(p)||new Set();cutUp(p,v,N);for(const id of old)if(!ids.get(p).has(id))ch.push(['E|'+p+'|'+id,null]);for(const[k,x]of N){const o=R.M.get(k);/* 前一個是誰只在剛加的時候記，順序看外框 */if(o!=null&&k[0]==='E'){const a=/^<@[^>]*>/.exec(o),y=a?a[0]+x.replace(/^<@[^>]*>/,''):x;if(y!==o)ch.push([k,y]);}else if(o!==x)ch.push([k,x]);}}
        for(const p of[...last.keys()])if(!P.has(p)){const v=last.get(p);last.delete(p);if(typeof v!=='string')ch.push(['P|'+p,'-']);else{ch.push(['F|'+p,null]);for(const id of ids.get(p)||[])ch.push(['E|'+p+'|'+id,null]);ids.delete(p);}}
        const did=ch.length?R.edit(ch,label||'編輯',label==='打字'):false;if(did){S.hist=[{parts:null,cur:S.cur,sel:S.sel.slice(),label}];S.hi=0;}ui();if(did&&auto)auto.touch();R.pres();return did;},
      /* 別人改了（或我按復原）：放回來，畫面跟著換 */
      render(keys,M,mine){const T=new Map();for(const k of keys){const q=k.split('|'),p=q[1];if(q[0]==='P'){T.set(p,null);continue;}if(!T.has(p))T.set(p,new Set());if(q[0]==='E'){const I=ids.get(p)||ids.set(p,new Set()).get(p),id=q.slice(2).join('|');M.has(k)?I.add(id):I.delete(id);T.get(p).add(id);}else T.get(p).add('*');}
        const p0=path(),i0=S.cur,E=S.ed,eN=E&&topOf(E.o)._n0,eId=E&&String(topOf(E.o).dataset.id),live=E&&T.has(p0)&&![...T.get(p0)].some(id=>id.replace(/~+$/,'')===eId);
        for(const[p,I]of T){if(!I){const v=M.get('P|'+p);if(v==null){base.has(p)?deck.parts.set(p,base.get(p)):deck.parts.delete(p);}else if(v==='-')deck.parts.delete(p);else{const u=R.deref(v);if(u)deck.parts.set(p,u);}}
          else{const s=M.get('F|'+p);if(s==null){deck.parts.delete(p);deck.dom.delete(p);}else{const v=join(s,id=>M.get('E|'+p+'|'+id),ids.get(p)||new Set());if(deck.parts.get(p)===v)continue;deck.parts.set(p,v);const c=deck.dom.get(p);deck.dom.delete(p);
              /* 正在這張打字、打的那一塊別人沒動：那一塊留原來的，游標和輸入法才不會斷 */if(live&&p===p0&&c){const x=deck.doc(p);if(x){const o=[...deck.tree(p).children].find(e=>(e.querySelector('*')&&(D.desc(e,'cNvPr')[0]||{getAttribute(){}}).getAttribute('id'))===eId);if(o){o.replaceWith(x.adoptNode(eN));}}}}}
          last.has(p)&&!deck.parts.has(p)?last.delete(p):last.set(p,deck.parts.get(p));}
        const L=deck.slides(),i=L.indexOf(p0);if(!L.length)return;const gone=i<0,near=[...T.keys()].some(p=>p===p0||!/^ppt\/(slides|notesSlides)\//.test(p));
        if(gone){if(S.ed)endEdit(true);S.cur=Math.min(i0,L.length-1);S.sel=[];S.grp=null;render();ui();if(!mine)toast('你在看的這張被刪掉了');}
        else{S.cur=i;if(!near)thumbs();else if(S.ed&&live&&deck.tree(p0).contains(S.ed.tb))around();else if(S.ed){const E=S.ed,id=E.id,rc=E.rc,s=X.getSel(E.bd)||E.last,t0=X.text(E.tb);const cls=E.o;E.bd.contentEditable='false';S.ed=null;render();const o=objEl(id),td=o&&rc?[...o.querySelectorAll('td')].find(t=>t._r===rc[0]&&t._c===rc[1]):null;if(o&&(rc?td:o._t)){startEdit(o,null,td);if(S.ed&&s){const m=mapOff(t0,X.text(S.ed.tb));X.setSel(S.ed.bd,{a:m(s.a),b:m(s.b)});}}else ui();}else{render();ui();}}
        if(auto)auto.touch();draw();},
      where(){return S.deck===deck?{p:path(),o:S.sel.slice(0,8),e:S.ed?1:0}:null;},
      peers:draw};
    const topOf=o=>{while(o.parentNode&&o.parentNode!==S.sl._l)o=o.parentNode;return o;};
    /* 游標位置跟著別人的改動移 */
    const mapOff=(a,b)=>{let i=0,n=Math.min(a.length,b.length);while(i<n&&a[i]===b[i])i++;let j=0;while(j<n-i&&a[a.length-1-j]===b[b.length-1-j])j++;const A=a.split('\n'),B=b.split('\n');return q=>{let o=q.o;for(let k=0;k<q.p&&k<A.length;k++)o+=A[k].length+1;if(o>i)o=o>=a.length-j?o+b.length-a.length:i;o=Math.max(0,Math.min(b.length,o));let p=0;while(p<B.length-1&&o>B[p].length){o-=B[p].length+1;p++;}return{p,o};};};
    /* 只換掉正在打的那一塊以外的東西 */
    function around(){const keep=topOf(S.ed.o),n=V.slide(deck,path(),{edit:true,n:S.cur+1}),old=S.sl,id=keep.dataset.id;const K=[...n._l.children],k=K.findIndex(e=>e.dataset&&e.dataset.id===id);if(k<0)return;for(const e of[...old._l.children])if(e!==keep)e.remove();keep.before(...K.slice(0,k));keep.after(...K.slice(k+1));for(const e of[...old.children])if(e!==old._l)e.remove();const T=[...n.children],q=T.indexOf(n._l);old._l.before(...T.slice(0,q));old._l.after(...T.slice(q+1));old._X=n._X;S.sel=S.sel.filter(i=>objEl(i));thumbs();drawOv();}
    /* 別人在哪裡：框起來＋名字 */
    let lay=null;function draw(){if(!lay||!lay.isConnected){lay=el('div','coLay');stage.append(lay);}lay.textContent='';if(!R||S.co!==A.ctl||!S.sl)return;const p0=path(),by=new Map();for(const q of R.peers.values()){if(!q.at||!q.name)continue;if(q.at.p!==p0){(by.get(q.at.p)||by.set(q.at.p,[]).get(q.at.p)).push(q);continue;}for(const id of q.at.o||[]){const o=objEl(id);if(!o)continue;let b;try{b=absBox(o);}catch(e){continue;}const d=el('div','coBox'+(q.at.e?' e':''));d.style.cssText=`left:${S.ox+b.x*S.z}px;top:${S.oy+b.y*S.z}px;width:${b.w*S.z}px;height:${b.h*S.z}px;transform:rotate(${b.rot}deg);--c:${q.col}`;d.append(el('b','',q.name));lay.append(d);}}
      for(const e of TL.children){let d=e.querySelector('.coDots');const L=by.get(e._p);if(!L){if(d)d.remove();continue;}if(!d){d=el('div','coDots');e.append(d);}d.textContent='';for(const q of L){const i=el('i');i.style.background=q.col;i.title=q.name;d.append(i);}}}
    const _lay=layoutStage;let hooked=false;
    A.ctl={local:l=>A.local(l),undo(){step('undo','復原');},redo(){step('redo','重做');},can:i=>(i?R.red:R.und).length>0,list:()=>[{label:'開始一起編輯'},...R.und.map(u=>({label:u.l})),...R.red.slice().reverse().map(u=>({label:u.l}))],at:()=>R.und.length,go(i){while(R.und.length>i&&R.undo());while(R.und.length<i&&R.redo());ui();},stop(){A.stop();},draw,A};
    const step=(k,t)=>{const u=R[k]();if(!u)return toast('沒有可以'+t+'的了');ui();toast(t+'：'+u.l);R.pres();};
    A.on=()=>{S.co=A.ctl;S.hist=[{parts:null,cur:S.cur,sel:[],label:'開始'}];S.hi=0;S.saved=S.hist[0];ui();draw();};
    A.off=()=>{if(S.co===A.ctl)S.co=null;deck.co=false;if(lay)lay.remove();for(const d of document.querySelectorAll('.coDots'))d.remove();if(S.deck===deck){S.hist=[];S.hi=-1;commit('停止一起編輯');ui();}};
    return A;}
  return{split,join,make};
})();
