'use strict';
/* v633 簡報的手機版（820 以下）：樣子在 ppt.css 最後，這裡加兩顆按鈕：「選單」（上面那排選單收成一顆）、「屬性」（打開下面的面板）。
   打字時（鍵盤出來）把面板收起來、投影片移到看得到的地方。 */
(function(){
const m=el('button','','選單');m.id='phM';m.dataset.keep='1';$('#top').insertBefore(m,$('#bUndo'));m.onclick=()=>{if(!has())return home();under(m,()=>MENUS.map(([n,f])=>[n+'　›',()=>{const r=m.getBoundingClientRect();menu(f(),r.left,r.bottom+4,m);}]));};
const b=el('button','ib','屬性');b.id='phP';b.onmousedown=e=>e.preventDefault();b.onclick=()=>{const o=document.body.classList.toggle('pOn');if(o)panel(true);};$('#bar').prepend(b);
$('#pX').onclick=()=>document.body.classList.remove('pOn');
const mq=matchMedia('(max-width:820px)'),set=()=>{b.hidden=!mq.matches;document.body.classList.toggle('noNotes',mq.matches);if(S.deck)layoutStage();};mq.addEventListener('change',set);set();
/* 鍵盤出來：版面縮到剩下的高度 */if(window.visualViewport)visualViewport.addEventListener('resize',()=>{if(!mq.matches)return;const k=innerHeight-visualViewport.height;$('#app').style.height=k>120?visualViewport.height+'px':'';document.body.classList.toggle('kb',k>120);/* 在面板裡打字（流程圖、留言）：面板留著，墊在鍵盤上面 */const inP=PN.contains(document.activeElement);$('#side').style.bottom=k>120&&inP?k+'px':'';$('#side').style.height=k>120&&inP?Math.min(300,visualViewport.height*.6)+'px':'';if(k>120&&!inP)document.body.classList.remove('pOn');if(S.deck)layoutStage();});
/* 點投影片就收起面板 */$('#stageWrap').addEventListener('pointerdown',()=>{if(mq.matches)document.body.classList.remove('pOn');},true);
})();
