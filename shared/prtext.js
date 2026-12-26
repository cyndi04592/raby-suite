/* v595 照字剪片（剪輯）：把字幕排成一整篇文字，選字按 Delete＝把那段影片剪掉，Ctrl+X 再 Ctrl+V＝把那段影片搬到別的地方。
   文字就是時間軸第一條文字軌（T1）的字幕：貼文稿、自動聽打、匯入字幕檔都可以。
   每個字在第幾秒：自動聽打有給就用它（字幕片段的 `tw`＝每個字開頭的秒數，比字數多一個；`twd`＝那時候的長度，長度變了就作廢），
   沒有就照字數分在「有聲音的地方」，切點再往旁邊找最安靜的那一格（quiet）。
   剪掉 [a,b] 時（cutOne）：影片、講話的聲音切開拿掉；音樂不切（從頭播到尾，本來跟影片一起結束的就跟著縮短）；圖片、標題、圖卡、跟講話無關的空景跨過去的縮短，不從中間切；後面全部往前補。
   要一起切的＝synced()：講話那條軌道、從影片拆出來的聲音，還有音量起伏跟講話很像的（外接麥克風、第二台攝影機）；其他聲音當音樂。
   window.prText＝{cut(範圍陣列),move(a,b,到哪),lines(),times(字幕),fillers(),silences(),mode}。指令 text.cutRanges、text.cutWords、text.move、text.fillers、text.removeGaps。 */
(function(){
  const EPS=.02,GAP=.5,byT=(a,b)=>a.start-b.start,end=c=>c.start+c.dur,list=$('#subList'),pane=$('#subPane');if(!list||!pane||!window.prScript)return;
  const caps=()=>P.clips.filter(c=>isCap(c)&&!c.nest).sort(byT),top=()=>P.clips.filter(c=>!c.nest);
  /* ---- 聲音 ---- */
  const rmsAt=(c,t)=>{const m=mediaOf(c);if(!m||!m.rms||t<c.start||t>=end(c))return 0;return(m.rms[Math.floor((c.in+(t-c.start)*(c.speed||1))*40)]||0)*(c.vol==null?1:c.vol);},raw=(c,t)=>{const m=mediaOf(c);return m.rms[Math.floor((c.in+(t-c.start)*(c.speed||1))*40)]||0;};
  function voices(){const s=P.sel;P.sel=null;try{return prScript.voice().filter(c=>!c.nest);}finally{P.sel=s;}}
  /* 這一段是不是跟講話的聲音同步（外接麥克風、第二台攝影機）：音量起伏像不像 */
  const SY=new Map();let OP=null;/* 剪的時候先全部判斷好，切出來的小段照原本那段算 */function synced(c,V){if(OP&&OP.has(c.id))return OP.get(c.id);if(V.includes(c)||c.kind==='nest'||c.dlg)return true;if(c.ulk&&V.some(v=>v.id===c.ulk)||c.ulkOf&&V.some(v=>v.id===c.ulkOf))return true;const m=mediaOf(c);/* 沒有聲音（或還沒分析好）的主影片，底下又沒有別人在講話：就是要剪的那支，要從中間剪開 */if(m&&m.kind==='video'&&(c.track==='V1'||!V.length)&&!V.some(v=>v.start<end(c)-EPS&&end(v)>c.start+EPS))return true;if(!m||!m.rms||m.kind==='image')return false;
    const key=[c.id,c.start,c.in,c.dur].join();if(SY.has(key))return SY.get(key);let best=0;for(const v of V){const a=Math.max(c.start,v.start),b=Math.min(end(c),end(v),a+90);if(b-a<.6)continue;if(v.mid===c.mid&&Math.abs(c.in-c.start-(v.in-v.start))<.05){best=1;break;}
      for(let lag=-2;lag<=2;lag++){let n=0,x=0,y=0,xx=0,yy=0,xy=0;for(let t=a;t<b;t+=.025){const p=raw(c,t+lag*.025),q=raw(v,t);n++;x+=p;y+=q;xx+=p*p;yy+=q*q;xy+=p*q;}const d=Math.sqrt((n*xx-x*x)*(n*yy-y*y));if(d>0)best=Math.max(best,(n*xy-x*y)/d);}}SY.set(key,best>.35);return best>.35;}
  const isMusic=(c,V)=>kindOf(c)==='a'&&!synced(c,V);
  /* 在 t 附近 r 秒內找最安靜的地方 */
  function quiet(t,r,V){let b=t,bs=Infinity;for(let x=t-r;x<=t+r+1e-6;x+=.025){let e=0;for(const c of V)e+=rmsAt(c,x);const s=Math.log(e+.002)+Math.abs(x-t)/r*.7;if(s<bs-1e-9){bs=s;b=x;}}return b;}
  /* ---- 每個字的時間（時間軸的秒數，長度＝字數＋1）---- */
  let TK=null,TV=null;const fresh=()=>{TK=TV=null;TM.clear();SY.clear();};const TM=new Map();
  function talkAll(){if(!TK){TV=voices();TK=TV.length?prScript.talk(TV):[];}return TK;}
  function times(c){const n=String(c.text).length;if(c.tw&&c.tw.length===n+1&&Math.abs((c.twd||0)-c.dur)<.06)return c.tw.map(v=>c.start+v);
    const k=c.start+'|'+c.dur+'|'+c.text,h=TM.get(c.id);if(h&&h.k===k)return h.v;
    const w=[];for(const ch of c.text)for(let i=0;i<ch.length;i++)w.push(i?0:/\s/.test(ch)?.08:/[A-Za-z\u00C0-\u024F]/.test(ch)?.4:/[\d\u3040-\uffff]/.test(ch)&&!/[\u3000-\u303f\uff00-\uff0f\uff1a-\uff20]/.test(ch)?1:.05);
    let R=talkAll().map(r=>[Math.max(r[0],c.start),Math.min(r[1],end(c))]).filter(r=>r[1]-r[0]>.03);if(!R.length)R=[[c.start,end(c)]];
    const T=R.reduce((s,r)=>s+r[1]-r[0],0),S=w.reduce((a,b)=>a+b,0)||1,at=x=>{for(const r of R){if(x<r[1]-r[0]-1e-6)return r[0]+x;x-=r[1]-r[0];}return R[R.length-1][1];};
    const v=[];let a=0;for(let i=0;i<=n;i++){v.push(i===0?c.start:i===n?end(c):at(a/S*T));a+=w[i]||0;}TM.set(c.id,{k,v});return v;}
  /* ---- 要剪的東西有沒有不能切的 ---- */
  function check(ts,V){OP=null;const q=new Map();for(const c of top())if(c.kind!=='text')q.set(c.id,synced(c,V));OP=q;for(const c of top()){if(trackLocked(c)||isMusic(c,V)||still(c,V))continue;for(const t of ts)if(t>c.start+EPS&&t<end(c)-EPS&&(c.ramp||c.remix))throw new Error('這裡有變速曲線的片段，不能從中間剪。先把變速拿掉，或移開那一段');}
    const L=TRACKS.filter(t=>t.lock&&P.clips.some(c=>c.track===t.id&&end(c)>Math.min(...ts)));return L.map(t=>t.name);}
  /* 切開：右半段不帶轉場、不重播進場 */
  function split(t,V){for(const c of top()){if(trackLocked(c)||c.kind==='text'||isMusic(c,V)||still(c,V)||!(t>c.start+EPS&&t<end(c)-EPS))continue;const had=new Set(P.clips.map(k=>k.id));CMDS['clip.split'].run({clip:c.id,at:t});
      for(const n of P.clips)if(!had.has(n.id)&&!n.nest){OP.set(n.id,true);delete n.tr;if(n.inT)n.inT='none';if(hasSrc(n)&&n.kind!=='nest')n.axf=.06;if(V.includes(c))V.push(n);}if(c.outT)c.outT='none';}}
  /* 只縮短、不從中間切：圖片、標題、圖卡，還有跟講話無關的空景（B-roll）——切開畫面會跳一下 */const still=(c,V)=>c.kind==='text'||c.kind!=='nest'&&(!mediaOf(c)||mediaOf(c).kind==='image'||!synced(c,V));
  const shiftTw=(c,f)=>{if(!c.tw)return;c.tw=c.tw.map(f);};
  /* 剪掉一段 [a,b]。字幕只動時間，字由呼叫的人先改好 */
  function cutOne(a,b,V,T0){const len=b-a,map=t=>t<=a?t:t>=b?t-len:a;split(a,V);split(b,V);const gone=new Set();
    for(const c of top()){if(trackLocked(c))continue;const s=c.start,e=end(c);if(e<=a+EPS)continue;if(s>=b-EPS){c.start=Math.max(0,s-len);continue;}
      if(isMusic(c,V)){if(s>a+EPS)c.start=a;else if(e>=T0-.15)c.dur=Math.max(.1,c.dur-len);continue;}
      if(s>=a-EPS&&e<=b+EPS){gone.add(c.id);continue;}
      if(!still(c,V))continue;/* 影片：上面已經切開了 */
      const tw=c.tw&&isCap(c)&&Math.abs((c.twd||0)-c.dur)<.06?c.tw.map(v=>map(s+v)):null;c.start=map(s);c.dur=map(e)-c.start;if(tw){c.tw=tw.map(v=>v-c.start);c.twd=c.dur;}if(c.dur<.05)gone.add(c.id);}
    P.clips=P.clips.filter(c=>!gone.has(c.id)&&!(c.nest&&gone.has(c.nest)));for(let i=V.length;i--;)if(gone.has(V[i].id))V.splice(i,1);
    if(Array.isArray(P.markers))P.markers=P.markers.filter(m=>!(m.t>a+EPS&&m.t<b-EPS)).map(m=>m.t>=b-EPS?{...m,t:m.t-len}:m);P.io=null;return len;}
  function norm(R){const L=R.map(r=>[gq(Math.max(0,+r[0])),gq(+r[1])]).filter(r=>isFinite(r[0])&&r[1]-r[0]>.03).sort((a,b)=>a[0]-b[0]),o=[];for(const r of L){const l=o[o.length-1];if(l&&r[0]<=l[1]+.06)l[1]=Math.max(l[1],r[1]);else o.push(r.slice());}return o;}
  function finish(lbl,t,who){fresh();OP=null;P.clips=P.clips.map((c,i)=>[c,i]).sort((x,y)=>x[0].start-y[0].start||x[1]-y[1]).map(x=>x[0]);P.sel=who?(P.clips.find(c=>c.track===who.track&&c.mid===who.mid&&c.start>=who.start-1)||{}).id||null:null;if(window.prMulti&&prMulti.clear)try{prMulti.clear();}catch(e){}P._lbl=lbl;window.__tlForce=true;commit();fresh();const T=total();seek(clamp(t,0,Math.max(0,T-.001)));buildProps();}
  /* edits＝[{c,i,j}]：這些字幕拿掉第 i 到第 j 個字 */
  function cut(R,edits,lbl,who){if(P.openNest)throw new Error('先離開巢狀再剪');pause();R=norm(R);if(!R.length)throw new Error('這段太短，剪不出來');const V=(who?top().filter(k=>k.track===who.track&&hasSrc(k)&&k.kind!=='nest'):voices()).slice(),lock=check(R.flat(),V),T0=Math.max(0,...top().filter(c=>!isMusic(c,V)&&!trackLocked(c)).map(end));
    if(trackOf('T1')&&trackOf('T1').lock&&edits&&edits.length)throw new Error('字幕軌鎖住了，先解開才能剪');
    const by=new Map();for(const e of edits||[]){if(!by.has(e.c))by.set(e.c,[]);by.get(e.c).push(e);}
    for(const[c,L]of by){L.sort((x,y)=>y.i-x.i);const ok=c.tw&&c.tw.length===c.text.length+1&&Math.abs((c.twd||0)-c.dur)<.06;let t=c.text;for(const{i,j}of L){t=t.slice(0,i)+t.slice(j);if(ok)c.tw=c.tw.slice(0,i).concat(c.tw.slice(j));}
      if(!ok){delete c.tw;delete c.twd;}t=t.replace(/^[\s，、。,；;：:！？!?]+/,m=>{if(ok)c.tw=[c.tw[0]].concat(c.tw.slice(m.length+1));return'';});c.text=t;if(!t.trim())c.__x=1;}
    let s=0;const at=R[0][0];let T=T0;for(const r of R.slice().reverse()){const l=cutOne(r[0],r[1],V,T);s+=l;T-=l;}
    P.clips=P.clips.filter(c=>!c.__x);finish(lbl||'照字剪掉',at,who);return{cuts:R.length,seconds:+s.toFixed(2),locked:lock};}
  /* 字幕在第 i 個字切成兩句 */
  function splitCap(c,i){const n=c.text.length;if(i<=0||i>=n)return;const v=times(c),t=gq(v[i]);if(!(t>c.start+.03&&t<end(c)-.03))return;const d=cpClip(c);d.id=uid++;d.text=c.text.slice(i);d.start=t;d.dur=end(c)-t;d.tw=v.slice(i).map(x=>Math.max(0,x-t));d.twd=d.dur;c.text=c.text.slice(0,i);c.dur=t-c.start;c.tw=v.slice(0,i+1).map(x=>Math.min(c.dur,x-c.start));c.twd=c.dur;P.clips.push(d);return t;}
  /* 把 [a,b] 搬到 t：中間那段往反方向補，什麼都不會少 */
  function move(a,b,t,lbl){if(P.openNest)throw new Error('先離開巢狀再搬');pause();a=gq(a);b=gq(b);t=gq(t);if(!(b-a>.03))throw new Error('這段太短');if(t>=a-EPS&&t<=b+EPS)throw new Error('要搬到別的地方，不能放在自己裡面');const V=voices().slice();check([a,b,t],V);for(const x of[a,b,t])split(x,V);
    const lo=Math.min(a,t),hi=Math.max(b,t),len=b-a,dn=t>b?t-b:t-a,mid=t>b?-len:len,mv=s=>s>=a-EPS&&s<b-EPS?s+dn:s>=lo-EPS&&s<hi-EPS?s+mid:s;
    for(const c of top()){if(trackLocked(c)||isMusic(c,V))continue;const s=c.start,e=end(c);if(still(c,V)&&![[lo,Math.min(a,t>b?a:a)],[a,b],[t>b?b:lo,t>b?t:a]].some(r=>s>=r[0]-EPS&&e<=r[1]+EPS))continue;c.start=Math.max(0,mv(s));if(c.tr)delete c.tr;}
    if(Array.isArray(P.markers))P.markers=P.markers.map(m=>({...m,t:mv(m.t)}));P.io=null;finish(lbl||'照字搬動',mv(a));return{from:+a.toFixed(2),to:+mv(a).toFixed(2),seconds:+len.toFixed(2)};}
  /* ---- 停頓 ---- */
  function silences(o={}){const V=voices(),R=[];for(const c of V){let K;try{K=prSilence.speechRanges(c,o);}catch(e){continue;}const s=c.speed||1,f=x=>c.start+(x-c.in)/s;let p=c.start;for(const[a,b]of K){if(f(a)-p>.06)R.push([p,f(a)]);p=f(b);}if(end(c)-p>.06)R.push([p,end(c)]);}return norm(R);}
  /* ---- 口頭禪 ---- */
  const FL=[['嗯／呃',/[嗯呃唔]+|\b(?:um+|uh+|erm*)\b/gi,1],['結巴重複',/([我你他她它就是在有這那要會可])\1+/g,1,1],['欸',/[欸誒]+/g],['那個',/那個/g],['這個',/這個/g],['就是',/就是說?/g],['然後',/然後/g],['其實',/其實/g],['基本上',/基本上/g],['對啊',/對[啊吧]?(?=[，、。\s]|$)/g]];
  function fillers(){const o=[];for(const c of caps())FL.forEach(([n,re,sure,rep],k)=>{for(const m of c.text.matchAll(re)){let i=m.index,j=i+m[0].length;if(rep)j-=1;else{const q=/^[，、,\s]+/.exec(c.text.slice(j));if(q)j+=q[0].length;}o.push({c,i,j,k,name:n,sure:!!sure,key:c.id+':'+i+':'+k});}});return o;}
  /* 一批字 → 時間範圍 */
  function rangeOf(c,i,j,V){const n=c.text.length,v=times(c),known=c.tw&&c.tw.length===n+1&&Math.abs((c.twd||0)-c.dur)<.06,r=known?.05:.16;let a=i<=0?c.start:quiet(v[i],r,V),b;if(j>=n){const nx=caps().find(k=>k.start>=end(c)-EPS&&k!==c);b=nx&&nx.start-end(c)<GAP?nx.start:end(c);}else b=quiet(v[j],r,V);return[a,b];}
  function cutWords(E,lbl){const V=voices(),R=E.map(e=>rangeOf(e.c,e.i,e.j,V));return cut(R.concat(E.gaps||[]),E.map(({c,i,j})=>({c,i,j})),lbl);}

  /* ---- 畫面 ---- */
  let mode=false,clip=null,on=new Set(),known=new Set();
  const css=el('style');css.textContent=`#subPane .tabs2{display:flex;gap:2px;margin:6px 6px 0;background:var(--field,#0003);border-radius:9px;padding:2px}#subPane .tabs2 button{flex:1;border:0;background:none;padding:5px 0;font-size:12px;border-radius:7px;color:var(--mut)}#subPane .tabs2 button.on{background:var(--panel3,#444);color:var(--tx)}
#txPane{display:none;flex:1;min-height:0;flex-direction:column}#subPane.tx #txPane{display:flex}#subPane.tx #subList,#subPane.tx #subTools{display:none}#txBar{padding-top:6px}
#txBar{display:flex;flex-wrap:wrap;gap:4px;padding:0 6px 6px}#txBar button{font-size:12px;padding:3px 8px}#txBar .chip{border-radius:99px}#txBar .chip.on{background:#ff9f434d;border-color:#ff9f43;color:var(--tx)}#txBar .go{background:#ff9f43;border-color:#ff9f43;color:#221300;font-weight:600}
#txDoc{flex:1;overflow:auto;padding:2px 8px 40px;outline:none;font-size:15px;line-height:1.85;caret-color:var(--acc);user-select:text;-webkit-user-select:text;cursor:text}
#txDoc .ln{content-visibility:auto;contain-intrinsic-size:auto 28px;position:relative;padding-left:48px;white-space:pre-wrap;overflow-wrap:anywhere}#txDoc .ln::before{content:attr(data-t);position:absolute;left:0;top:0;font:11px/28px ui-monospace,Consolas,monospace;color:var(--mut)}#txDoc .ln.now::before{color:#ff4d6d;font-weight:700}
#txDoc .gp{padding-left:48px;line-height:1.7}#txDoc .gp span{display:inline-block;font-size:11px;line-height:1.5;color:var(--mut);border:1px dashed var(--line);border-radius:99px;padding:0 8px}
#txDoc ::selection{background:#ff4d6d66}::highlight(prtnow){background:#9b6bff88;color:#fff}::highlight(prtfill){background:#ff9f4366}
#txEmpty{padding:14px 10px;color:var(--mut);font-size:13px;line-height:1.8}#txEmpty button{margin:4px 4px 0 0}#txFoot{font-size:11px;color:var(--mut);padding:5px 8px;border-top:1px solid var(--line);min-height:16px}`;document.head.append(css);
  const tabs=el('div','tabs2'),bL=el('button','','字幕清單'),bT=el('button','','照字剪片');bL.id='subTabL';bT.id='subTabT';bL.title='改字、改時間';bT.title='選字按 Delete，那段影片就剪掉';tabs.append(bL,bT);pane.querySelector('.ptitle').after(tabs);
  const box=el('div'),bar=el('div'),doc=el('div'),foot=el('div');box.id='txPane';bar.id='txBar';doc.id='txDoc';foot.id='txFoot';doc.contentEditable='true';doc.spellcheck=false;doc.setAttribute('inputmode','none');doc.setAttribute('role','textbox');doc.setAttribute('aria-label','照字剪片');box.append(bar,doc,foot);pane.append(box);
  const HINT='選字按 Delete 剪掉　Ctrl+X、Ctrl+V 搬動　空白鍵播放';
  function setMode(m){mode=!!m;pane.classList.toggle('tx',mode);bL.classList.toggle('on',!mode);bT.classList.toggle('on',mode);if(mode)build();else buildSubs();}
  bL.onclick=()=>setMode(false);bT.onclick=()=>setMode(true);
  const nodeOf=new Map(),mmss=t=>{t=Math.floor(t+.001);const h=Math.floor(t/3600),m=Math.floor(t/60)%60,z=n=>String(n).padStart(2,'0');return(h?h+':'+z(m):m)+':'+z(t%60);};
  function gaps(L){const o=[];if(!L.length)return o;const V=talkAll().length?TV:[],T=V.length?Math.max(...V.map(end)):0,s0=V.length?Math.min(...V.map(c=>c.start)):L[0].start;if(L[0].start-s0>=GAP)o.push([s0,L[0].start,L[0].id]);for(let i=0;i<L.length-1;i++)if(L[i+1].start-end(L[i])>=GAP)o.push([end(L[i]),L[i+1].start,L[i+1].id]);const e=end(L[L.length-1]);if(T-e>=GAP)o.push([e,T,null]);return o;}
  function build(){if(!mode||curWs!=='caption')return;const L=caps(),st=doc.scrollTop,keep=getCaret();doc.textContent='';nodeOf.clear();nowId=null;
    const E=box.querySelector('#txEmpty');if(E)E.remove();doc.style.display=L.length?'':'none';
    if(!L.length){bar.textContent='';foot.textContent='';const e=el('div');e.id='txEmpty';e.append('先要有字幕，才能照著字剪。');e.append(document.createElement('br'));const B=(t,f)=>{const b=el('button','',t);b.onclick=f;e.append(b);};B('貼文稿',()=>prScript.ui());B('自動聽打',()=>$('#dCap').showModal());B('匯入字幕檔',()=>$('#subIn').click());bar.after(e);return;}
    const G=gaps(L),GM=new Map(G.map(g=>[g[2],g]));const gp=g=>{const d=el('div','gp'),s=el('span','',(g[0]<.01?'開頭':g[2]==null?'結尾':'停頓')+' '+(g[1]-g[0]).toFixed(1)+' 秒');d.contentEditable='false';d._g=g;d.title='點一下選起來，按 Delete 剪掉';d.append(s);doc.append(d);};
    for(const c of L){const g=GM.get(c.id);if(g)gp(g);const d=el('div','ln');d.dataset.id=c.id;d.dataset.t=mmss(c.start);d.append(document.createTextNode(c.text));doc.append(d);nodeOf.set(c.id,d);}
    const z=GM.get(null);if(z)gp(z);doc.scrollTop=st;foot.textContent=HINT;chips();if(keep&&document.activeElement===doc)setCaret(keep[0],keep[1]);}
  /* 口頭禪的小按鈕 */
  function chips(){bar.textContent='';const F=fillers(),K=new Map();for(const f of F){if(!K.has(f.k))K.set(f.k,[]);K.get(f.k).push(f);if(f.sure&&!known.has(f.key))on.add(f.key);known.add(f.key);}
    const ids=new Set(F.map(f=>f.key));for(const k of[...on])if(!ids.has(k))on.delete(k);
    for(const[k,A]of K){const n=A.filter(f=>on.has(f.key)).length,b=el('button','chip'+(n?' on':''),FL[k][0]+' '+(n&&n<A.length?n+'／':'')+A.length);b.title=n?'點一下＝這種都不要剪':'點一下＝把這種都標起來（標起來的字點一下可以單獨取消）';b.onclick=()=>{for(const f of A)n?on.delete(f.key):on.add(f.key);chips();};bar.append(b);}
    const S=F.filter(f=>on.has(f.key));if(S.length){const b=el('button','go','剪掉標起來的 '+S.length+' 處');b.id='txGo';b.onclick=()=>act(()=>cutFill(S));bar.append(b);}
    const g=el('button','','去掉停頓…');g.id='txGap';g.title='沒講話的空白一次剪掉，字幕、圖片、標題跟著對齊，音樂不會斷';g.onclick=gapUI;bar.append(g);
    {const m=el('button','','接順');m.id='txMorph';m.title='剪掉字或停頓以後，人會跳一下。按這個，把每個跳的地方接順';m.onclick=()=>prMorph.ui();bar.append(m);}
    if(window.Highlight&&CSS.highlights){const R=S.map(f=>rng(f.c.id,f.i,f.j)).filter(Boolean);CSS.highlights.set('prtfill',new Highlight(...R));}}
  const rng=(id,i,j)=>{const d=nodeOf.get(id),t=d&&d.firstChild;if(!t||t.nodeType!==3||j>t.length)return null;const r=document.createRange();r.setStart(t,i);r.setEnd(t,j);return r;};
  function uniq(S){/* 重疊的合併 */const by=new Map();for(const f of S){if(!by.has(f.c))by.set(f.c,[]);by.get(f.c).push([f.i,f.j]);}const E=[];for(const[c,L]of by){L.sort((a,b)=>a[0]-b[0]);const o=[];for(const r of L){const l=o[o.length-1];if(l&&r[0]<=l[1])l[1]=Math.max(l[1],r[1]);else o.push(r.slice());}for(const[i,j]of o)E.push({c,i,j});
      const rest=o.reduceRight((t,[i,j])=>t.slice(0,i)+t.slice(j),c.text).replace(/[\s，、。,；;：:！？!?.]/g,'');if(!rest){for(let k=E.length;k--;)if(E[k].c===c)E.splice(k,1);E.push({c,i:0,j:c.text.length});}}return E;}
  function cutFill(S){const n=S.length,r=cutWords(uniq(S),'剪掉口頭禪');return'剪掉 '+n+' 處，共 '+r.seconds+' 秒'+lockMsg(r);}
  const lockMsg=r=>r.locked&&r.locked.length?'。鎖住的「'+r.locked.join('、')+'」沒有動，可能會對不上':'';
  async function gapUI(){const LV=[['normal','一般','停 0.5 秒以上就剪',{db:-26,minGap:.5}],['tight','緊湊','停 0.3 秒就剪，節奏快',{db:-24,minGap:.3,pad:.08}],['loose','保守','停 1 秒以上才剪，留呼吸',{db:-30,minGap:1,pad:.2}]].map(l=>[...l,silences(l[3])]);const sum=R=>R.reduce((s,r)=>s+r[1]-r[0],0);
    if(!LV.some(l=>l[4].length))return toast('沒有找到夠長的停頓');const v=await rabyChoose('去掉停頓',LV.map(l=>[l[0],l[1],l[2]+'：'+(l[4].length?l[4].length+' 個，共 '+sum(l[4]).toFixed(1)+' 秒':'沒有')]));if(!v)return;const R=LV.find(l=>l[0]===v)[4];if(!R.length)return toast('沒有找到夠長的停頓');act(()=>{const r=cut(R,null,'去掉停頓');return'剪掉 '+r.cuts+' 個停頓，共 '+r.seconds+' 秒'+lockMsg(r);});}
  function act(f){try{const m=f();if(m)toast(m);}catch(e){toast(e.message);}}
  /* ---- 選取 ---- */
  const hold=n=>{while(n&&n!==doc&&n.parentNode!==doc)n=n.parentNode;return n&&n!==doc?n:null;};
  function pos(n,o){/* DOM 位置 → {d 那一行, i 第幾個字} */if(n===doc){const k=doc.childNodes[o];return k?{d:k,i:0}:{d:doc.lastChild,i:1e9};}const d=hold(n);if(!d)return null;if(d._g)return{d,i:0};return{d,i:n.nodeType===3?o:o>0?1e9:0};}
  function getCaret(){const s=getSelection();if(!s.rangeCount||!doc.contains(s.focusNode))return null;const p=pos(s.focusNode,s.focusOffset);return p&&p.d.dataset&&p.d.dataset.id?[+p.d.dataset.id,p.i]:null;}
  function setCaret(id,i){const d=nodeOf.get(id),t=d&&d.firstChild;if(t)getSelection().collapse(t,Math.min(i,t.length));}
  function picked(){const s=getSelection();if(!s.rangeCount||s.isCollapsed||!doc.contains(s.anchorNode))return null;const r=s.getRangeAt(0),a=pos(r.startContainer,r.startOffset),b=pos(r.endContainer,r.endOffset);if(!a||!b)return null;const K=[...doc.children],x=K.indexOf(a.d),y=K.indexOf(b.d),E=[];E.gaps=[];for(let k=x;k<=y;k++){const d=K[k];if(d._g){if(k<y||b.i>0||r.endContainer!==d&&r.endContainer!==doc||x===y)E.gaps.push(d._g.slice(0,2));continue;}const c=P.clips.find(c=>c.id===+d.dataset.id);if(!c)continue;const n=c.text.length,i=k===x?Math.min(a.i,n):0,j=k===y?Math.min(b.i,n):n;if(j>i)E.push({c,i,j});}return E.length||E.gaps.length?E:null;}
  function del(){const E=picked();if(!E)return toast('先用滑鼠選要剪掉的字');act(()=>{const r=cutWords(E,'照字剪掉');foot.textContent='剪掉 '+r.seconds+' 秒，Ctrl+Z 可以還原';return r.locked.length?lockMsg(r).slice(1):'';});}
  function take(){const E=picked();if(!E||!E.length)return toast('先用滑鼠選要搬的字');clip={from:E[0].c.id,i:E[0].i,to:E[E.length-1].c.id,j:E[E.length-1].j,txt:E.map(e=>e.c.text.slice(e.i,e.j)).join('')};foot.textContent='「'+(clip.txt.length>12?clip.txt.slice(0,12)+'…':clip.txt)+'」　點要放的地方，按 Ctrl+V';}
  function put(){if(!clip)return toast('先選字按 Ctrl+X');const q=getCaret();if(!q)return toast('先點一下要放的地方');const by=id=>P.clips.find(c=>c.id===id),A=by(clip.from),B=by(clip.to),C=by(q[0]);if(!A||!B||!C)return toast('字幕改過了，請重新選一次');const at=(c,i)=>times(c)[clamp(i,0,c.text.length)];
    act(()=>{const V=voices(),ta=clip.i<=0?A.start:quiet(at(A,clip.i),.1,V),L=caps(),nx=c=>{const k=L[L.indexOf(c)+1];return k&&k.start-end(c)<GAP?k.start:end(c);},tb=clip.j>=B.text.length?nx(B):quiet(at(B,clip.j),.1,V),n=C.text.length,tc=q[1]<=0?C.start:q[1]>=n?nx(C):quiet(at(C,q[1]),.1,V);if(tc>=ta-EPS&&tc<=tb+EPS)throw new Error('要放在別的地方，不能放在自己裡面');check([ta,tb,tc].map(gq),V.slice());
      const force=(c,i,t)=>{const v=times(c).slice();v[i]=t;for(let k=i-1;k>=0;k--)v[k]=Math.min(v[k],t);for(let k=i+1;k<v.length;k++)v[k]=Math.max(v[k],t);c.tw=v.map(x=>x-c.start);c.twd=c.dur;};/* 切點對到剛剛找的安靜處 */
      const cuts=[[A,clip.i,ta],[B,clip.j,tb],[C,q[1],tc]].filter(([c,i])=>i>0&&i<c.text.length).sort((x,y)=>y[1]-x[1]);for(const[c,i,t]of cuts)force(c,i,t);for(const[c,i]of cuts)splitCap(c,i);const r=move(ta,tb,tc,'照字搬動');clip=null;foot.textContent='搬好了，Ctrl+Z 可以還原';return'';});}
  doc.addEventListener('beforeinput',e=>e.preventDefault());doc.addEventListener('compositionend',()=>build());['cut','paste','drop','dragstart'].forEach(k=>doc.addEventListener(k,e=>e.preventDefault()));
  doc.addEventListener('keydown',e=>{const k=e.key.toLowerCase(),m=e.ctrlKey||e.metaKey;const go=f=>{e.preventDefault();e.stopPropagation();f();};
    if(k==='delete'||k==='backspace')go(del);else if(m&&k==='x')go(take);else if(m&&k==='v')go(put);else if(m&&k==='z')go(()=>{e.shiftKey?redo():undo();build();});else if(m&&k==='y')go(()=>{redo();build();});else if(k===' '&&!m)go(()=>P.playing?pause():play());else if(k==='escape')go(()=>{getSelection().removeAllRanges();doc.blur();});
    else if(m&&(k==='a'||k==='c')||/^(arrow|home|end|page|shift|control|meta|alt|f\d)/.test(k))e.stopPropagation();else if(!m&&k.length===1)go(()=>{foot.textContent='要改錯字，按上面的「字幕清單」';});});
  /* 點一下＝跳到那個字；點停頓＝選起來；點標起來的字＝單獨取消 */
  doc.addEventListener('click',e=>{const d=hold(e.target);if(d&&d._g){const r=document.createRange();r.selectNode(d);const s=getSelection();doc.focus({preventScroll:true});s.removeAllRanges();s.addRange(r);seek(d._g[0]);return;}if(!getSelection().isCollapsed)return;const q=getCaret();if(!q)return;const c=P.clips.find(c=>c.id===q[0]);if(!c)return;const i=Math.min(q[1],c.text.length);
    const f=fillers().find(f=>f.c===c&&(on.has(f.key)||off.has(f.key))&&i>f.i-(e.offsetX>=0?0:1)&&i<=f.j);if(f){if(on.has(f.key)){on.delete(f.key);off.add(f.key);}else{on.add(f.key);off.delete(f.key);}chips();}
    const v=times(c);pause();seek(clamp(v[Math.min(i,v.length-1)]+.001,0,Math.max(0,total()-.001)));});const off=new Set();
  /* 播到哪個字 */
  let nowId=null,nowI=-1;function tick(){if(!mode||curWs!=='caption'||!nodeOf.size)return;const c=caps1();const id=c?c.id:null;if(id!==nowId){const o=doc.querySelector('.ln.now');if(o)o.classList.remove('now');nowId=id;nowI=-1;const d=nodeOf.get(id);if(d){d.classList.add('now');if(P.playing){const r=d.getBoundingClientRect(),b=doc.getBoundingClientRect();if(r.bottom>b.bottom-30||r.top<b.top)doc.scrollTop+=r.top-b.top-b.height*.3;}}}
    if(!window.Highlight||!CSS.highlights)return;if(!c){if(nowI!==-2){nowI=-2;CSS.highlights.delete('prtnow');}return;}const v=times(c);let i=0;while(i<v.length-2&&v[i+1]<=P.t+1e-3)i++;if(i===nowI)return;nowI=i;const r=rng(c.id,i,i+1);r?CSS.highlights.set('prtnow',new Highlight(r)):CSS.highlights.delete('prtnow');}
  const caps1=()=>P.clips.find(k=>isCap(k)&&!k.nest&&P.t>=k.start&&P.t<end(k));
  const _st=sideTick;sideTick=function(){_st.apply(this,arguments);tick();};
  const _bs=buildSubs;buildSubs=function(){if(mode){$('#subCount').textContent=caps().length+' 句';fresh();build();return;}return _bs.apply(this,arguments);};
  setMode(false);

  /* ---- 自動聽打：讀時間軸上講話的聲音（剪過、大檔都可以），轉成小檔再送，每個字都有時間 ---- */
  async function voiceWav(V,on){const sr=16000,T=Math.max(...V.map(end)),x=new Float32Array(Math.ceil(T*sr));let n=0;for(const c of V){const m=mediaOf(c),s=c.speed||1;if(!m.file)throw new Error('「'+m.name+'」的原始檔不在，請重新放進來');if(on)on(n++/V.length);
      for(let p=0;p<c.dur;p+=60){const q=Math.min(c.dur,p+60),a=c.in+p*s,z=c.in+q*s;let b=null,off=a;try{b=await(await rabyAud.open(m.file)).range(a,z);}catch(e){b=m.__abuf||(m.__abuf=await rabyAud.decode(m.file));off=0;}
        const S=b.sampleRate,ch=[...Array(b.numberOfChannels).keys()].map(i=>b.getChannelData(i)),st=S*s/sr,w=Math.max(1,Math.floor(st)),i0=Math.round((c.start+p)*sr),N=Math.min(x.length-i0,Math.round((q-p)*sr));for(let i=0;i<N;i++){const j=Math.floor((a-off)*S+i*st);let v=0;for(let k=0;k<w;k++)for(const d of ch)v+=d[j+k]||0;x[i0+i]+=v/w/ch.length*(c.vol==null?1:Math.min(c.vol,2));}}delete m.__abuf;}return{sr,x};}
  function wavBlob(x,sr){const d=new DataView(new ArrayBuffer(44+x.length*2)),S=(o,s)=>{for(let i=0;i<s.length;i++)d.setUint8(o+i,s.charCodeAt(i));};S(0,'RIFF');d.setUint32(4,36+x.length*2,true);S(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,sr,true);d.setUint32(28,sr*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);S(36,'data');d.setUint32(40,x.length*2,true);for(let i=0;i<x.length;i++)d.setInt16(44+i*2,Math.max(-1,Math.min(1,x[i]))*32767,true);return new Blob([d.buffer],{type:'audio/wav'});}
  /* 太長就分段，切在最安靜的地方（一段最多 12 分鐘，25MB 以內） */
  function chunks(x,sr){const M=720*sr,o=[];let a=0;while(x.length-a>M){let b=a+M,bs=Infinity,p=b;for(let i=a+M-30*sr;i<a+M;i+=sr/10){let s=0;for(let k=0;k<sr/5;k+=4)s+=Math.abs(x[i+k]||0);if(s<bs){bs=s;p=i+sr/10;}}o.push([a,p]);a=p;}o.push([a,x.length]);return o;}
  aiTranscribe=async function(){const cfg=aiCfg(),key=cfg.sttKey||(cfg.provider==='openai'?cfg.key:''),base=(cfg.sttBase||(cfg.provider==='openai'&&cfg.base)||'https://api.openai.com/v1').replace(/\/+$/,'');let V;try{V=prScript.voice().filter(c=>!c.nest);}catch(e){V=[];}if(!V.length)throw new Error('時間軸上沒有講話的影片或聲音，或聲音還在分析，等幾秒再試');if(!key&&!cfg.sttBase)throw aiNeed('stt','自動聽打字幕要用 ChatGPT 的金鑰');
    const{x,sr}=await voiceWav(V),W=[],SG=[];for(const[a,b]of chunks(x,sr)){const send=async word=>{const fd=new FormData();fd.append('file',wavBlob(x.subarray(a,b),sr),'voice.wav');fd.append('model',cfg.sttModel||AI_MODEL.stt);fd.append('language','zh');fd.append('response_format',word?'verbose_json':'srt');if(word){fd.append('timestamp_granularities[]','word');fd.append('timestamp_granularities[]','segment');}return aiFetch(base+'/audio/transcriptions',{method:'POST',headers:key?{authorization:'Bearer '+key}:{},body:fd});};
      let r,j=null;try{r=await send(true);}catch(e){if(/^(key|money|busy|net|model)$/.test(e.ai||''))throw e;r=await send(false);}j=r.j;if(!j)try{j=JSON.parse(r.t);}catch(e){}const o=a/sr;
      if(j&&j.segments){for(const s of j.segments)SG.push({a:s.start+o,b:s.end+o,text:String(s.text||'').trim()});for(const w of j.words||[])W.push({a:w.start+o,b:w.end+o,t:String(w.word||'').trim()});}else for(const q of parseSubs(r.t))SG.push({a:q.a+o,b:q.b+o,text:q.text});}
    if(!SG.length)throw new Error('沒有聽到講話');const items=lay(SG,W);if(!items.length)throw new Error('沒有聽到講話');
    if($('#capRep').checked)P.clips=P.clips.filter(c=>!isCap(c)||c.nest);const had=new Set(P.clips.map(c=>c.id));P._lbl='自動聽打字幕';const add=addText;/* importItems 只收時間和字，字的時間另外補 */importItems(items,true);
    for(const c of P.clips)if(!had.has(c.id)&&isCap(c)){const q=items.find(q=>q.text===c.text&&Math.abs(q.a-c.start)<.1);if(q&&q.tw){const s=c.start,v=q.tw.map(t=>clamp(t-s,0,c.dur));v[0]=0;v[v.length-1]=c.dur;c.tw=v;c.twd=c.dur;}}
    hist[hi]={...hist[hi],clips:P.clips.map(cpClip)};fresh();$('#dCap').close();buildSubs();toast('聽打好了 '+items.length+' 句。到「照字剪片」選字按 Delete 就能剪');return items.length;};
  /* 每一句 16（直式 13）字以內，照字的時間切開 */
  function lay(SG,W){const max=P.h>P.w?13:16,out=[];let wi=0;for(const s of SG){if(!s.text)continue;const n=s.text.length,tw=new Array(n+1).fill(null);let k=0;
      if(W.length){while(wi<W.length&&W[wi].b<=s.a-.3)wi++;let q=wi;while(q<W.length&&W[q].a<s.b+.3){const t=W[q].t,i=t?s.text.toLowerCase().indexOf(t.toLowerCase(),k):-1;if(i>=0&&i-k<12){for(let u=0;u<t.length;u++)tw[i+u]=W[q].a+(W[q].b-W[q].a)*u/t.length;tw[i+t.length]=W[q].b;k=i+t.length;}else if(W[q].a>=s.b)break;q++;}wi=q;}
      const ok=tw.filter(v=>v!=null).length>n*.4;if(ok){if(tw[0]==null)tw[0]=s.a;if(tw[n]==null)tw[n]=s.b;for(let i=1;i<n;i++)if(tw[i]==null){let j=i;while(tw[j]==null)j++;const a=tw[i-1],b=tw[j];for(let u=i;u<j;u++)tw[u]=a+(b-a)*(u-i+1)/(j-i+1);}for(let i=1;i<=n;i++)tw[i]=Math.max(tw[i],tw[i-1]);}
      const L=prScript.lines(s.text,max);let p=0;for(const t of L.length?L:[s.text]){let i=s.text.indexOf(t,p);if(i<0)i=p;const j=Math.min(n,i+t.length);p=j;out.push(ok?{a:tw[i],b:tw[j],text:t,tw:tw.slice(i,j+1)}:{a:s.a+(s.b-s.a)*i/n,b:s.a+(s.b-s.a)*j/n,text:t});}}
    for(let i=0;i<out.length;i++){const q=out[i],nx=out[i+1];if(nx&&nx.a-q.b<GAP)q.b=Math.max(q.a+.1,nx.a);else q.b+=.2;q.a=gq(q.a);q.b=gq(q.b);}return out.filter(q=>q.b-q.a>.05);}
  {const b=$('#capStt'),d=b&&b.closest('.row').previousElementSibling;if(d)d.textContent='方法二：自動聽打。AI 把時間軸上講話的聲音變成字幕、對好時間（沒點選就用影片 1）。用你自己的 ChatGPT 金鑰，只會送出聲音。';}

  /* ---- 指令 ---- */
  const capOf=(a,k)=>{const L=caps();if(a.clip!=null){const c=L.find(c=>c.id===+a.clip);if(!c)throw new Error('找不到字幕 '+a.clip);return c;}const c=L[+a[k||'line']-1];if(!c)throw new Error('沒有第 '+a[k||'line']+' 句');return c;};
  reg('text.cutRanges','剪掉時間軸上的幾段，字幕、圖片、標題一起對齊，音樂不斷','ranges（[[開始,結束],…] 秒）',a=>({nocommit:true,result:cut(a.ranges||[],null,'剪掉一段')}));
  reg('text.cutWords','照字剪片：剪掉某一句裡的字（那段影片一起剪掉）','line（第幾句，從 1 起）或 clip, text（要剪掉的字，不給＝整句）, all（true＝每一句都找）',a=>{const E=[];if(a.all){if(!a.text)throw new Error('要給 text');for(const c of caps())for(let i=c.text.indexOf(a.text);i>=0;i=c.text.indexOf(a.text,i+a.text.length))E.push({c,i,j:i+a.text.length});}else{const c=capOf(a),i=a.text?c.text.indexOf(a.text):0;if(i>=0)E.push({c,i,j:a.text?i+a.text.length:c.text.length});}if(!E.length)throw new Error('字幕裡找不到「'+a.text+'」');return{nocommit:true,result:cutWords(uniq(E.map(e=>e)),'照字剪掉')};});
  reg('text.move','照字搬動：把第幾句到第幾句的影片搬到另一句前面','line, to（到第幾句，不給＝只有那一句）, before（放在第幾句前面；比最後一句大＝放最後）',a=>{const L=caps(),A=capOf(a),B=a.to!=null?capOf(a,'to'):A,nx=c=>{const k=L[L.indexOf(c)+1];return k&&k.start-end(c)<GAP?k.start:end(c);},C=L[+a.before-1];return{nocommit:true,result:move(A.start,nx(B),C?C.start:nx(L[L.length-1]))};});
  reg('text.fillers','找口頭禪和結巴；cut＝true 就剪掉','cut, kinds（例如 ["那個","然後"]，不給＝只剪確定的）',a=>{const F=fillers(),S=F.filter(f=>a.kinds?a.kinds.includes(f.name):f.sure);if(!a.cut)return{nocommit:true,result:F.map(f=>({line:caps().indexOf(f.c)+1,text:f.c.text.slice(f.i,f.j),kind:f.name,sure:f.sure}))};if(!S.length)throw new Error('沒有找到');return{nocommit:true,result:{...cutWords(uniq(S),'剪掉口頭禪'),found:S.length}};});
  reg('text.removeGaps','去掉停頓，字幕、圖片、標題一起對齊，音樂不斷','minGap（秒，預設 0.5）, db（預設 -26）, pad（預設 0.12）, dry',a=>{const R=silences({db:a.db!=null?+a.db:undefined,minGap:a.minGap!=null?+a.minGap:undefined,pad:a.pad!=null?+a.pad:undefined});if(a.dry)return{nocommit:true,result:R.map(r=>r.map(v=>+v.toFixed(2)))};if(!R.length)throw new Error('沒有找到夠長的停頓');return{nocommit:true,result:cut(R,null,'去掉停頓')};});
  reg('view.textEdit','打開照字剪片','on',a=>{setWs('caption');setMode(a.on!==false);return{nocommit:true,result:{on:mode}};});
  window.prText={cut,cutWords,move,times,fillers,silences,setMode,get mode(){return mode;},caps,isMusic,lay,chunks};
})();
