'use strict';
/* 試算表：快速填入（Ctrl+E）和「整理這一欄」（v599，自己寫的）。window.rabyFill
   ===== 快速填入 =====
   使用者先在旁邊那一欄打一兩個「要的樣子」，程式從左右的欄位找出規律，把其他列填好。做法：
   1. 規律＝一串「零件」接起來。零件是從某一欄拿出來的一段（整格、第幾段、括號裡、前幾個字、第幾串數字、縣市／區／路、日期的年月日…，見 parts()），或固定的字。
   2. solve()：把所有打好的例子一起從頭往後對，每一步選一個在「每個例子」都對得上的零件，用成本（越簡單越便宜）排先後，最便宜的先走到底。
   3. 找到的前幾種規律再拿去算還沒填的列，算不出來的列越多扣越多分，挑最好的。
   填完再改其中一格、再按一次 Ctrl+E：上次自動填的不算例子（LAST 記著），只看使用者自己打的，重新找規律。
   ===== 整理這一欄 =====
   TD 是清單，每一種是「一格的字 → 新的值」；看不懂的格子不動，視窗會先列出會變成什麼。 */
(function(){
const Z=window.rabyXlsx,W=Z.W,el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;if(t==='button')e.type='button';return e;},say=t=>{try{toast(t);}catch(e){}};
const half=s=>String(s).replace(/[\uff01-\uff5e]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/\u3000/g,' ');
/* ---------- 看得懂的數字：12.5萬、3億2000萬、1.2K、NT$ 25,000、(1,200)、１２３、10萬+ ---------- */
const UN={萬:1e4,万:1e4,億:1e8,亿:1e8,千:1e3,百:100,k:1e3,m:1e6,b:1e9};
function numOf(t){let s=half(t).replace(/\s+/g,'').replace(/^約|^共/,'');if(!s)return null;let sg=1;const pa=/^\((.+)\)$/.exec(s);if(pa){sg=-1;s=pa[1];}s=s.replace(/^(?:NT\$|US\$|HK\$|NTD|TWD|USD|RMB|[$¥€£￥])/i,'').replace(/(?:元整?|塊|円|人|位|個|次|則|支|件|份|組|張|TWD|NTD|USD)$/i,'').replace(/\+$/,'');if(/^[-−–]/.test(s)){sg=-sg;s=s.slice(1);}else s=s.replace(/^\+/,'');if(/^\d[\d,.]*-$/.test(s)){sg=-sg;s=s.slice(0,-1);}
  s=s.replace(/^(?:NT\$|US\$|[$¥€£])/i,'');const pc=/%$/.test(s);if(pc)s=s.slice(0,-1);if(/^\d{1,3}(,\d{3})+(\.\d+)?([^\d,].*)?$/.test(s))s=s.replace(/,/g,'');const N='\\d+(?:\\.\\d+)?|\\.\\d+';
  if(new RegExp('^(?:'+N+')$').test(s))return{v:sg*(pc?+(+s/100).toPrecision(15):+s),pc,dp:(s.split('.')[1]||'').length};if(pc)return null;
  const R=new RegExp('('+N+')([萬万億亿千百kmbKMB]+)','y');let v=0,big=0,last=Infinity,m;for(;;){R.lastIndex=big;m=R.exec(s);if(!m)break;let u=1;for(const c of m[2])u*=UN[c.toLowerCase()];if(u>=last)return null;last=u;v+=+m[1]*u;big=R.lastIndex;}if(!big)return null;const rest=s.slice(big);if(rest){if(!/^\d+$/.test(rest)||+rest>=last)return null;v+=+rest;}return{v:sg*+v.toPrecision(15),u:1};}
/* 日期：2026.1.5、2026年1月5日、20260105、115/1/5、民國115年1月5日 */
function dateOf(t,o4){const s=half(t).replace(/\s+/g,'');let m=/^(民國)?(\d{2,4})[.\/年-](\d{1,2})[.\/月-](\d{1,2})日?$/.exec(s),y;if(m){y=+m[2];if(m[1]||m[2].length===3)y+=1911;else if(m[2].length===2)return null;}else{m=/^()(\d{4})(\d\d)(\d\d)$/.exec(s);if(!m)return null;y=+m[2];if(y<1950||y>2100)return null;}const M=+m[3],D=+m[4],x=new Date(Date.UTC(y,M-1,D));if(x.getUTCMonth()!==M-1||x.getUTCDate()!==D||y<1900)return null;return Z.toSer(y,M,D)-(o4?1462:0);}

/* ---------- 零件 ---------- */
const DL=/[\s,，、;；:：@.\-_\/\\|()（）【】\[\]「」<>+&#=~～·*]/g,AD='縣市區鄉鎮路街段巷弄號樓',CLS=[['d',/\d+/g,0],['n',/\d[\d,]*\.\d+|\d[\d,]*\d/g,.1],['a',/[A-Za-z]+/g,0],['w',/[A-Za-z0-9]+/g,.05],['c',/[\u3400-\u9fff]+/g,.05],['s',/\S+/g,.1],['t',new RegExp('[^\\s\\d'+AD+']+?['+AD+']|\\d+(?:[之-]\\d+)?['+AD+']','g'),-.15]];
const nz=s=>s==null||s===''?null:s,WD='日一二三四五六';
/* 一欄的值 x={t 畫面上的字, v 值, d 是不是日期} → [[代號, 函式(x), 成本]] */
function parts(x){const S=x.t,o=[],add=(id,f,c)=>o.push([id,f,c]);add('all',x=>nz(x.t),1);
  if(/^\s|\s$|\s{2}/.test(S))add('trim',x=>nz(x.t.trim().replace(/\s+/g,' ')),1.1);
  if(typeof x.v==='number'&&!x.d)add('raw',x=>typeof x.v==='number'?String(x.v):null,1.2);
  if(x.d){const D=(k,f,c)=>add('D'+k,x=>{if(!x.d)return null;const q=new Date(Math.round((x.v-25569)*864e5));return f(q.getUTCFullYear(),q.getUTCMonth()+1,q.getUTCDate(),q);},c||1.5),p=n=>String(n).padStart(2,'0');D('Y',y=>''+y);D('y',y=>String(y).slice(-2),1.7);D('R',y=>''+(y-1911),1.8);D('M',(y,m)=>p(m));D('m',(y,m)=>''+m,1.45);D('D',(y,m,d)=>p(d));D('d',(y,m,d)=>''+d,1.45);D('w',(y,m,d,q)=>WD[q.getUTCDay()]);D('q',(y,m)=>''+Math.ceil(m/3),1.9);return o;}
  if(numOf(S)&&/[萬万億亿千百kKmMbB,$]/.test(S))add('num',x=>{const n=numOf(x.t);return n?String(n.v):null;},1.8);
  for(const[k,r,c]of[['-s',/[\s\u3000]+/g,1.4],['--',/[-－–]/g,1.4],['-,',/[,，]/g,1.4],['-p',/[\s\-－–()（）.,，]/g,1.5],['-()',/\s*[(（][^)）]*[)）]\s*/g,1.6],['-d',/\d+/g,2],['-D',/\D+/g,1.7],['-c',/[^\u3400-\u9fff]+/g,1.8],['-C',/[\u3400-\u9fff]+/g,1.9]])if(S.replace(r,'')!==S)add(k,x=>nz(x.t.replace(r,'')),c);
  if(/[^.\/]\.[A-Za-z0-9]{2,5}$/.test(S)&&!/[@\s]|^www/.test(S)){add('noext',x=>nz(x.t.replace(/\.[A-Za-z0-9]{2,5}$/,'')),1.6);}
  const pr=/[(（【\[「《<]/.test(S);if(pr)add('()',x=>{const m=/[(（【\[「《<]\s*([^)）】\]」》>]*?)\s*[)）】\]」》>]/.exec(x.t);return m?nz(m[1]):null;},1.7);
  for(const d of new Set(S.match(DL)||[])){const sp=/\s/.test(d),cut=t=>sp?t.trim().split(/[\s\u3000]+/):t.split(d),P=cut(S),n=P.length,tr=q=>q==null?null:nz(q.trim());if(n>30)continue;for(let i=0;i<n;i++){const c=i?.12*i:0;add('f'+d+i,x=>{const q=cut(x.t);return q.length>1?tr(q[i]):null;},2+c);const j=n-1-i;add('l'+d+j,x=>{const q=cut(x.t);return q.length>1?tr(q[q.length-1-j]):null;},2.05+(j?.12*j:0));}
    if(n>2){add('a'+d,x=>{const i=x.t.indexOf(d);return i<0?null:tr(x.t.slice(i+1));},2.1);add('b'+d,x=>{const i=x.t.lastIndexOf(d);return i<0?null:tr(x.t.slice(0,i));},2.15);}}
  for(const[k,r,c]of CLS){const n=(S.match(r)||[]).length;if(!n||n>30)continue;for(let i=0;i<n;i++){add(k+i,x=>nz((x.t.match(r)||[])[i]),2.2+c+.1*i);const j=n-1-i;if(n>1)add(k+'-'+j,x=>{const q=x.t.match(r)||[];return nz(q[q.length-1-j]);},2.35+c+.1*j);}}
  const L=[...S].length;for(let i=1;i<=Math.min(L-1,14);i++){add('p'+i,x=>{const q=[...x.t];return q.length<i?null:q.slice(0,i).join('');},2.4+.03*i);add('e'+i,x=>{const q=[...x.t];return q.length<i?null:q.slice(-i).join('');},2.45+.03*i);add('P'+i,x=>nz([...x.t].slice(i).join('')),2.6+.03*i);add('E'+i,x=>nz([...x.t].slice(0,-i).join('')),2.65+.03*i);}
  if(L<=24)for(let a=1;a<L;a++)for(let b=a+1;b<L;b++)add('m'+a+'_'+b,x=>{const q=[...x.t];return q.length<b?null:q.slice(a,b).join('');},3.2+.02*a+.02*b);
  /* 變化：大小寫、第一個字母、補零、去零、西元民國 */const B=o.slice();for(const[id,f,c]of B){if(id[0]==='m')continue;const v=f(x);if(v==null)continue;const more=(k,g,e)=>o.push([id+k,x=>{const q=f(x);return q==null?null:nz(g(q));},c+e]);
    if(/[a-z]/i.test(v)){if(/[a-z]/.test(v))more('^',q=>q.toUpperCase(),.5);if(/[A-Z]/.test(v))more('v',q=>q.toLowerCase(),.5);more('A',q=>q.toLowerCase().replace(/(^|[^a-z'])([a-z])/g,(m,a,b)=>a+b.toUpperCase()),.55);if(/^[adswfl]/.test(id)&&/^[a-z]/i.test(v)){more('1',q=>[...q][0].toUpperCase(),.6);more('1v',q=>[...q][0].toLowerCase(),.7);}}
    if(/^\d{1,4}$/.test(v)){for(const k of[2,3,4])if(v.length<k)more('0'+k,q=>/^\d+$/.test(q)?q.padStart(k,'0'):null,.6);if(/^0\d/.test(v))more('00',q=>/^\d+$/.test(q)?String(+q):null,.6);if(v.length===4&&+v>1911&&+v<2150)more('R',q=>/^\d{4}$/.test(q)?String(+q-1911):null,.7);if(/^\d{2,3}$/.test(v)&&+v>60&&+v<200)more('Y',q=>/^\d{2,3}$/.test(q)?String(+q+1911):null,.9);}}
  return o;}

/* ---------- 找規律 ---------- */
/* X＝每個例子的欄位（X[例子][欄]），O＝每個例子要的字。回傳 [{cost, seq:[{c 欄,f}|字串]}]，便宜的在前 */
function solve(X,O,far){const N=O.length,atoms=new Map();for(let c=0;c<X[0].length;c++){if(!X[0][c].t)continue;for(const[id,f,k]of parts(X[0][c])){const v=[];let ok=true;for(let i=0;i<N;i++){const q=X[i][c].t?f(X[i][c]):null;if(q==null||!O[i].includes(q)){ok=false;break;}v.push(q);}if(!ok)continue;const key=JSON.stringify(v),a=atoms.get(key)||[];const cost=k+(far?far[c]:0)+(id==='all'||[...v[0]].length>1?0:.35);a.push({c,id,f,v,k:cost});atoms.set(key,a);}}
  const A=[...atoms.values()].map(a=>a.sort((p,q)=>p.k-q.k).slice(0,7));const has=new Set(X[0].map(x=>x.t).join(''));const out=[],seen=new Map(),Q=[{g:0,p:O.map(()=>0),s:[]}];let guard=0;
  const push=q=>{let a=0,b=Q.length;while(a<b){const m=(a+b)>>1;if(Q[m].g>q.g)a=m+1;else b=m;}Q.splice(a,0,q);};
  while(Q.length&&out.length<40&&guard++<30000){const q=Q.pop();if(q.p.every((x,i)=>x===O[i].length)){if(q.s.some(z=>typeof z!=='string'))out.push({cost:q.g,seq:q.s});continue;}const key=q.p.join(),n=(seen.get(key)||0)+1;if(n>14)continue;seen.set(key,n);
    for(const L of A){if(!L[0].v.every((v,i)=>O[i].startsWith(v,q.p[i])))continue;const p=q.p.map((x,i)=>x+L[0].v[i].length);for(const a of L)push({g:q.g+a.k,p,s:[...q.s,a]});}
    /* 固定的字：標點便宜，一般的字貴（多半是從別欄拿的） */if(typeof q.s[q.s.length-1]!=='string'){let g=.7;const t0=O[0].slice(q.p[0]);let s='';for(const ch of t0){s+=ch;if(!O.every((o,i)=>o.startsWith(s,q.p[i])))break;g+=/[^\w\u3400-\u9fff]/.test(ch)?.12:(/[\u3400-\u9fff]/.test(ch)?1.15:1.5)+(has.has(ch)?2:0);/* 旁邊的格子就有這個字，多半是從那裡拿的 */const e=g+(/[\w\u3400-\u9fff]/.test(s)?1.6:0);if(q.p.every((x,i)=>x+s.length<=O[i].length))push({g:q.g+e,p:q.p.map(x=>x+s.length),s:[...q.s,s]});if(s.length>40)break;}}}
  return out;}
const run=(seq,X)=>{let o='';for(const z of seq){if(typeof z==='string'){o+=z;continue;}const q=X[z.c]&&X[z.c].t?z.f(X[z.c]):null;if(q==null)return null;o+=q;}return o;};

let LAST=null;
const cellX=(T,r,c)=>{const v=T.val(r,c),t=T.txt(r,c);const d=typeof v==='number'&&Z.isDate(T.sty(T.cs(r,c)).nf);return{t,v:d&&T.wb.d04?v+1462:v,d};};
const hidR=(T,r)=>{const o=T.sheet.rows.get(r);return!!(o&&o.hid);};
function flash(T,at){const sh=T.sheet,q=at||T.cur(),c=q.c0;if(q.c1>q.c0)throw new Error('一次填一欄，先點在要填的那一欄');const G=T.region(q.r0,c);let g=G;if(g.r1<=g.r0)throw new Error('旁邊要有資料，才看得出規律');
  const old=LAST&&LAST.sh===sh&&LAST.c===c?LAST.m:new Map(),mine=r=>{const x=T.get(r,c);if(!x||x.v==null||x.v==='')return false;return!(x.f==null&&old.has(r)&&old.get(r)===x.v);};
  if(sh.merges.some(m=>m.r0<=g.r1&&m.r1>=g.r0&&m.c0<=c&&m.c1>=c&&m.r1>m.r0))throw new Error('這一欄有上下合併的格子，先取消合併');
  let ex=[],em=[];for(let r=g.r0;r<=g.r1;r++){if(mine(r))ex.push(r);else if(!T.get(r,c)||T.get(r,c).v==null||T.get(r,c).v===''||old.has(r))em.push(r);}
  if(q.r1>q.r0)em=em.filter(r=>r>=q.r0&&r<=q.r1);
  const cols=[];for(let k=g.c0;k<=g.c1;k++)if(k!==c)cols.push(k);if(!cols.length)throw new Error('旁邊要有資料，才看得出規律');
  const head=T.hasHead(g)||ex.length>1&&ex[0]===g.r0;const nx=()=>new Error('先在這一欄打一個你要的樣子（例如第一個人的姓），再按 Ctrl+E');if(!ex.length)throw nx();
  const far=cols.map(k=>Math.abs(k-c)*.02),row=r=>cols.map(k=>cellX(T,r,k));let best=null;
  const tryIt=E=>{if(!E.length)return null;/* 例子很多時挑幾個長得不一樣的來找，再用全部的例子檢查 */const pickE=E.length<=5?E:[E[0],E[1],E[2],E[E.length>>1],E[E.length-1]],X=pickE.map(row),O=pickE.map(r=>T.txt(r,c));if(O.some(o=>o.length>160))return null;const P=solve(X,O,far),rows=em.filter(r=>r>E[0]||E[0]>g.r0+1),chk=rows.filter((_,i)=>i%Math.max(1,Math.ceil(rows.length/200))===0).map(row),more=E.length>5?E.map(r=>[row(r),T.txt(r,c)]):[];let b=null;
    for(const p of P){if(more.some(([x,o])=>run(p.seq,x)!==o))continue;let bad=0,same=new Set();for(const x of chk){if(!x.some(z=>z.t))continue;const o=run(p.seq,x);if(o==null)bad++;else same.add(o);}const s=p.cost+(chk.length?4*bad/chk.length:0);if(!b||s<b.s-1e-9)b={s,p,E};}return b;};
  const noHd=ex.filter(r=>r>g.r0);best=head?tryIt(noHd):tryIt(ex)||tryIt(noHd);if(!best&&head&&!noHd.length)throw nx();if(!best)throw new Error(ex.length>1?'看不出規律。檢查一下打的字是不是都從旁邊的格子來':'看不出規律，再多打一格要的樣子試試');
  const E0=best.E[0],todo=em.filter(r=>!hidR(T,r)&&!(r===g.r0&&(head||E0===g.r0+1)));if(!todo.length)throw new Error('這一欄都填好了');
  const x0=T.get(E0,c),asText=x0&&typeof x0.v==='string',m=new Map();let n=0,miss=0;const val=todo.map(r=>{const X=row(r);if(!X.some(z=>z.t))return null;const o=run(best.p.seq,X);if(o==null)miss++;return[r,o];}).filter(Boolean);
  if(!val.some(v=>v[1]!=null))throw new Error('其他列找不到一樣的規律，再多打一格要的樣子試試');
  T.tx('快速填入',()=>{for(const[r,o]of val){if(o==null){if(old.has(r))T.put(sh,r,c,T.cs(r,c)?{v:null,s:T.cs(r,c)}:null);continue;}let s=T.cs(r,c)||0;const nf=T.sty(s).nf,v=Z.typed(o,nf,T.wb.d04);let w=v.v;if(asText&&typeof w!=='string')w=o;else if(v.nf&&(!nf||nf==='General'))s=T.mod(s,{nf:x0&&T.sty(x0.s).nf&&T.sty(x0.s).nf!=='General'?T.sty(x0.s).nf:v.nf});T.put(sh,r,c,{v:w,s});T.autoW(r,c);m.set(r,w);n++;}if(n)T.wideT(g.r0,c,g.r1,c);});
  LAST={sh,c,m};return{filled:n,missed:miss,seq:best.p.seq.map(z=>typeof z==='string'?z:Z.colName(cols[z.c])+':'+z.id)};}
function flashUI(T){try{const r=flash(T);say('填好 '+r.filled+' 格'+(r.missed?'，'+r.missed+' 格看不出來先空著':'')+'。哪一格不對就直接改，再按一次 Ctrl+E');}catch(e){say(e.message);}}

/* ---------- 整理這一欄 ---------- */
const TD=[['num','文字變成數字','12.5萬、NT$ 25,000、1.2K 這種字變成可以加總的數字',(x,o)=>{const n=numOf(x.t);return n?{v:n.v,nf:n.pc?(n.dp?'0.'+'0'.repeat(Math.min(n.dp,4))+'%':'0%'):Number.isInteger(n.v)?(Math.abs(n.v)>=1000?'#,##0':null):null}:null;}],
  ['date','文字變成日期','115/1/5、2026.1.5、20260105、民國115年1月5日 都看得懂',(x,o)=>{const d=dateOf(x.t,o.d04);return d==null?null:{v:d,nf:'yyyy/m/d'};}],
  ['trim','去掉多餘的空白','前後的空白、換行、中間連續的空白',x=>({v:x.t.replace(/[\s\u3000\u200b\ufeff]+/g,' ').trim()})],['half','全形變半形','ＡＢＣ１２３ 變成 ABC123，中文標點不動',x=>({v:x.t.replace(/[\uff10-\uff19\uff21-\uff3a\uff41-\uff5a\uff05\uff0b\uff0d\uff0e\uff0f\uff20\uff3f]/g,c=>half(c)).replace(/\u3000/g,' ')})],
  ['phone','電話只留數字','0912-345-678、(02) 2345-6789、+886 912… 變成一樣的寫法',x=>{let s=half(x.t).replace(/[^\d+#]/g,'').replace(/^\+?886/,'0').replace(/^00/,'0');return/^\+?\d{6,15}(#\d+)?$/.test(s)?{v:s}:null;},1],['upper','英文全部大寫','',x=>({v:x.t.toUpperCase()})],['lower','英文全部小寫','',x=>({v:x.t.toLowerCase()})],['cap','英文每個字開頭大寫','',x=>({v:x.t.toLowerCase().replace(/(^|[^a-z'])([a-z])/g,(m,a,b)=>a+b.toUpperCase())})]];
function tidyRange(T){const q=T.cur(),u=Z.used(T.sheet);let g={r0:q.r0,c0:q.c0,r1:Math.min(q.r1,u.r),c1:Math.min(q.c1,u.c)};if(q.r0===q.r1&&q.c0===q.c1){const a=T.region(q.r0,q.c0);g={r0:a.r0,r1:a.r1,c0:q.c0,c1:q.c0};if(T.hasHead(a)||typeof T.val(a.r0,q.c0)==='string'&&a.r1>a.r0&&!numOf(T.txt(a.r0,q.c0))&&numOf(T.txt(a.r0+1,q.c0)))g.r0++;}return g;}
/* → {list:[[r,c,舊字,新值,nf]], bad:[看不懂的字], n 有字的格子} */
function plan(T,g,k){const d=TD.find(x=>x[0]===k);if(!d)throw new Error('沒有這種整理：'+k);const list=[],bad=[];let n=0;for(let r=g.r0;r<=g.r1;r++){if(hidR(T,r))continue;for(let c=g.c0;c<=g.c1;c++){const x=T.get(r,c);if(!x||x.f!=null||x.v==null||x.v===''||typeof x.v==='boolean'||Z.isE(x.v))continue;n++;if(typeof x.v==='number'&&k!=='phone'){if(k==='date'&&!Z.isDate(T.sty(x.s).nf)){const o=dateOf(String(x.v),T.wb.d04);if(o!=null)list.push([r,c,T.txt(r,c),o,'yyyy/m/d']);else bad.push(T.txt(r,c));}continue;}const t=typeof x.v==='string'?x.v:T.txt(r,c),o=d[3]({t},{d04:T.wb.d04});if(!o){bad.push(t);continue;}if(o.v===x.v)continue;list.push([r,c,t,o.v,o.nf]);}}return{list,bad,n};}
function tidy(T,g,k){const p=plan(T,g,k);if(p.list.length)T.tx(TD.find(x=>x[0]===k)[1],()=>{for(const[r,c,,v,nf]of p.list){let s=T.cs(r,c);const o=T.sty(s).nf;if(typeof v==='number'){if(!o||o==='General'||o==='@'||k==='date')s=T.mod(s,{nf:nf||null});}else if(k==='phone'&&(!o||o==='General'))s=T.mod(s,{nf:'@'});T.put(T.sheet,r,c,{v,s});}});return{changed:p.list.length,skipped:p.bad.length};}
function tidyUI(T,k0){const g=tidyRange(T);let k=k0;if(!k){const s=[...'num,date'.split(',')].map(q=>[q,plan(T,g,q).list.length]).sort((a,b)=>b[1]-a[1])[0];k=s[1]?s[0]:'trim';}
  const d=el('dialog','rabyDlg shDlg shTd');d.append(el('h3','',g.c0===g.c1?'整理 '+Z.colName(g.c0)+' 欄':'整理選起來的格子'));const s=el('select');for(const[q,n]of TD){const o=el('option','',n);o.value=q;s.append(o);}s.value=k;const hp=el('p','hint'),pv=el('table','shPv'),st=el('p','sub'),ft=el('div','foot'),no=el('button','','取消'),ok=el('button','pri','整理');const cl=()=>{if(d.open)d.close();d.remove();T.focus();};no.onclick=cl;d.addEventListener('cancel',e=>{e.preventDefault();cl();});
  const dr=()=>{hp.textContent=TD.find(x=>x[0]===s.value)[2];hp.hidden=!hp.textContent;const p=plan(T,g,s.value);pv.textContent='';for(const[r,c,t,v,nf]of p.list.slice(0,6)){const tr=el('tr');tr.append(el('td','',t),el('td','ar','→'),el('td','',Z.fmt(v,nf||null,T.wb.d04).s));pv.append(tr);}st.textContent=p.list.length?p.list.length+' 格會改'+(p.bad.length?'；'+p.bad.length+' 格看不懂，不會動：'+[...new Set(p.bad)].slice(0,3).join('、'):''):'沒有需要改的格子';ok.disabled=!p.list.length;};s.onchange=dr;ok.onclick=()=>{const r=tidy(T,g,s.value);cl();say('整理好了：改了 '+r.changed+' 格'+(r.skipped?'，'+r.skipped+' 格看不懂沒有動':''));};
  d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&!ok.disabled&&e.target!==no){e.preventDefault();ok.click();}});ft.append(no,ok);const L=el('label','ln');L.append(el('span','','要做什麼'),s);d.append(L,hp,pv,st,ft);const cs=el('style');cs.textContent='.shTd .shPv td{border:0;padding:3px 8px}.shTd .shPv .ar{color:var(--mut)}.shTd .shPv{margin:4px 0}.shTd .sub{color:var(--mut);font-size:12.5px}';d.append(cs);document.body.append(d);dr();d.showModal();s.focus();}
window.rabyFill={flash,flashUI,tidy,tidyUI,tidyRange,kinds:TD.map(x=>[x[0],x[1]]),solve,run,numOf,dateOf};
})();
