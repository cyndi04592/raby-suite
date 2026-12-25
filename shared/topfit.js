/* 上方工具列放不下時（電腦寬度），把最右邊不常用的按鈕收進「更多 ▾」，不要換成兩行（v43）。
   手機寬度（820 以下）照原本換行。按鈕本身原封不動搬過去，原本的點擊功能都還在。
   想固定留在列上的按鈕加 data-keep。 */
(function(){
  const LOW=[/快捷鍵/,/^連接 AI/,/去背 API/,/SRT/,/^步驟/,/^100%/,/符合視窗/,/節拍/,/自動靠攏/,/^開啟專案/,/^儲存專案/,/截圖/,/^匯入/],LAST=/^(復原|重做|匯出)/;
  const top=()=>document.getElementById('top');let more,menu,moved=[],busy=false;
  const css=document.createElement('style');css.textContent=`#topMore{position:relative}#topMoreMenu{position:fixed;z-index:80;display:none;flex-direction:column;gap:4px;padding:6px;min-width:160px;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 10px 30px #0008)}#topMoreMenu.on{display:flex}#topMoreMenu>*{width:100%;justify-content:flex-start;text-align:left}#topMoreMenu .sep{display:none}`;
  document.head.append(css);
  const wrapped=t=>{const k=[...t.children].filter(x=>x.offsetParent&&x!==menu);if(k.length<2)return false;/* 看中線不看上緣：矮的字（已自動存檔）置中時上緣比較低，不是換行 */const mid=x=>x.offsetTop+x.offsetHeight/2,y0=Math.min(...k.map(mid));return k.some(x=>mid(x)>y0+14);};
  const movable=x=>x!==more&&x!==menu&&!x.classList.contains('brand')&&!x.classList.contains('pri')&&!x.hasAttribute('data-keep')&&!/^(menus|navBtn|sendBtn|navMenu|sendMenu)$/.test(x.id)&&!x.querySelector('.brand,#navBtn,#sendBtn,#menus,[data-keep]')&&x.tagName!=='INPUT'&&!x.querySelector('input,select')&&x.offsetParent;
  function ensure(t){if(more)return;more=document.createElement('button');more.id='topMore';more.type='button';more.textContent='更多 ▾';more.title='放不下的按鈕在這裡';
    menu=document.createElement('div');menu.id='topMoreMenu';document.body.append(menu);
    more.onclick=e=>{e.stopPropagation();const r=more.getBoundingClientRect();menu.classList.toggle('on');menu.style.top=(r.bottom+6)+'px';menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+'px';};
    menu.addEventListener('click',e=>{if(e.target.closest('button'))setTimeout(()=>menu.classList.remove('on'),0);});
    addEventListener('pointerdown',e=>{if(menu.classList.contains('on')&&!menu.contains(e.target)&&e.target!==more)menu.classList.remove('on');});}
  function fit(){const t=top();if(!t||busy)return;busy=true;try{
    /* 先全部放回去 */
    moved.slice().reverse().forEach(({el,next})=>{if(next&&next.parentNode===t)t.insertBefore(el,next);else t.insertBefore(el,more&&more.parentNode===t?more:null);});moved=[];
    if(more&&more.parentNode)more.remove();if(menu)menu.classList.remove('on');
    if(innerWidth<=820||!wrapped(t))return;ensure(t);t.append(more);
    /* 先收不常用的（照 LOW 的順序），再從右邊收；復原、重做、匯出最後才收 */
    const txt=x=>(x.textContent||'').trim(),rank=x=>{const i=LOW.findIndex(r=>r.test(txt(x)));if(i>=0)return i;return LAST.test(txt(x))?1000:100;};
    let guard=60;while(wrapped(t)&&guard--){const k=[...t.children].filter(x=>movable(x)&&!x.classList.contains('sep'));if(!k.length)break;
      let best=null,bs=1e9;k.forEach((x,i)=>{const r=rank(x)*1000-i;if(r<bs){bs=r;best=x;}});moved.push({el:best,next:best.nextSibling});
      const pos=[...t.children].indexOf(best);const after=[...menu.children].find(m=>(m._pos??0)>pos);best._pos=pos;menu.insertBefore(best,after||null);}
    [...t.children].forEach((x,i,a)=>{if(x.classList.contains('sep')){const p=x.previousElementSibling,n=x.nextElementSibling;x.style.display=(!p||!n||p.classList.contains('sep')||n===more)?'none':'';}});
    if(!moved.length)more.remove();
  }finally{busy=false;}}
  let tm;const later=()=>{clearTimeout(tm);tm=setTimeout(fit,120);};
  addEventListener('resize',later);addEventListener('load',()=>setTimeout(fit,300));setTimeout(fit,800);
  /* v59：列上的內容變了（例如出現「已自動存檔 15:51」、選單文字變長）而換成兩行時也重新收 */
  let lastH=0;const watch=()=>{const t=top();if(!t||!window.ResizeObserver)return setTimeout(watch,300);new ResizeObserver(()=>{const h=t.offsetHeight;if(h!==lastH){lastH=h;if(!busy)later();}}).observe(t);};watch();
  window.rabyTopFit=fit;
})();
