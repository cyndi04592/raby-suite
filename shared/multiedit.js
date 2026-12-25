'use strict';
/* v519 選了好幾個時，在屬性面板改一個設定＝全部一起改（剪輯、動態、修圖共用）：rabyMultiEdit({box 屬性面板,main() 主要那個,others() 其他選到的,prev(id) 上一步的樣子,skip 不抄的欄位,ok(欄位,來源,目標,舊的) 這個欄位能不能給它,put(目標,欄位,新值,舊值,來源) 特別處理（回傳 true＝處理好了）,key})
   只認「在屬性面板裡動手」的那一次（滑桿、下拉、顏色、按鈕），指令和畫面上的拖曳不算；只抄這一次改到的欄位，物件裡也只抄改到的那幾格，其他設定各自保留。
   呼叫 before() 在 commit 之前，回傳改了幾個。 */
window.rabyMultiEdit=function(o){
  let hot=0,on=true;try{on=localStorage.getItem(o.key)!=='0';}catch(e){}
  for(const t of['input','change','click','dblclick','keydown','pointerup'])addEventListener(t,e=>{const b=[].concat(o.box()).filter(Boolean);const c=e.target.closest;if(b.length&&(b.some(q=>q.contains(e.target))||c&&e.target.closest('.cmpNumP'/* 數字欄拉出來的滑桿 */))&&!(c&&e.target.closest('.msBox,.msBoxPR')))hot=performance.now()+60;},true);
  const J=v=>JSON.stringify(v===undefined?null:v),pl=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype,cp=v=>v&&typeof v==='object'?(typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v))):v;
  function merge(a,b,t){/* a 舊 → b 新，套到 t */if(!pl(a)||!pl(b)||!pl(t))return cp(b);const r={...t};for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(J(a[k])!==J(b[k])){if(b[k]===undefined)delete r[k];else r[k]=merge(a[k],b[k],t[k]);}return r;}
  function before(lab){if(!on||performance.now()>hot||/對齊|分佈|排列|貼上|移動/.test(lab||''))return 0;const c=o.main(),L=c?o.others():[];if(!L.length)return 0;const old=o.prev(c.id);if(!old||L.some(x=>!o.prev(x.id)))return 0;
    const K=[...new Set([...Object.keys(old),...Object.keys(c)])].filter(k=>k[0]!=='_'&&!o.skip.test(k)&&typeof c[k]!=='function'&&!(c[k]instanceof Element)&&!(c[k]instanceof Blob)&&c[k]!==old[k]&&J(c[k])!==J(old[k])&&!L.some(t=>J(t[k])!==J(o.prev(t.id)[k])/* 這一步本來就一次改好幾個（對齊、貼上…），不要再加一次 */));if(!K.length)return 0;let n=0;
    for(const t of L){let ch=false;for(const k of K){if(!o.ok(k,c,t,old))continue;ch=true;if(o.put&&o.put(t,k,c[k],old[k],c))continue;if(c[k]===undefined)delete t[k];else t[k]=merge(old[k],c[k],t[k]);}if(ch)n++;}return n;}
  function ui(){const l=document.createElement('label');l.className='meAll';l.style.cssText='display:flex;gap:6px;align-items:center;width:100%;font-size:12px';const i=document.createElement('input');i.type='checkbox';i.checked=on;i.onchange=()=>{on=i.checked;try{localStorage.setItem(o.key,on?'1':'0');}catch(e){}};l.append(i,document.createTextNode('改下面的設定＝全部一起改'));l.title='勾起來：改大小、顏色、音量…選到的全部一起變，其他設定各自保留。不勾：只改主要那一個';return l;}
  return{before,ui,get on(){return on;},set on(v){on=!!v;}};
};
