'use strict';
/* v648 修圖的「旋轉畫面」：像把紙轉個角度比較好畫，圖本身、存檔、匯出完全不變。
   做法：工具裡所有的座標照舊用「沒轉的畫面」算；滑鼠、手指的位置在最前面先轉回來（這支要在 touch.js 之前載入），畫的時候整個畫面再轉過去。
   psRot.a＝目前轉了幾度（弧度）。疊在畫面上的網頁元件（打字框…）用 place() 放到轉過的位置。 */
(function(){
const R=window.psRot={a:0},view=()=>document.getElementById('view'),done=new WeakMap(),act=new Set();
const mid=()=>{const r=view().getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2];};
const turn=(x,y,a,c)=>{const k=Math.cos(a),s=Math.sin(a),dx=x-c[0],dy=y-c[1];return[c[0]+dx*k-dy*s,c[1]+dx*s+dy*k];};
/* 螢幕位置 → 沒轉的位置；反過來 */
R.fwd=(x,y)=>R.a?turn(x,y,-R.a,mid()):[x,y];R.back=(x,y)=>R.a?turn(x,y,R.a,mid()):[x,y];
/* 事件真正在螢幕上的位置 */
R.raw=e=>done.get(e)||{x:e.clientX,y:e.clientY};R.seen=e=>done.has(e);
const fix=e=>{const x=e.clientX,y=e.clientY,[u,v]=R.fwd(x,y);done.set(e,{x,y});Object.defineProperty(e,'clientX',{value:u,configurable:true});Object.defineProperty(e,'clientY',{value:v,configurable:true});
  if(e.type==='wheel'&&!(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)){const k=Math.cos(-R.a),s=Math.sin(-R.a),p=e.deltaX,q=e.deltaY;Object.defineProperty(e,'deltaX',{value:p*k-q*s});Object.defineProperty(e,'deltaY',{value:p*s+q*k});}
  for(const n of['getCoalescedEvents','getPredictedEvents'])if(e[n]){const f=e[n].bind(e);Object.defineProperty(e,n,{value:()=>f().map(q=>{if(!done.has(q))fix(q);return q;})});}};
const on=e=>{const t=e.target===view();if(e.type==='pointerdown'){if(t)act.add(e.pointerId);else act.delete(e.pointerId);}const mine=t||act.has(e.pointerId)&&e.pointerId!=null;if(R.a&&mine&&!done.has(e)&&(e.isTrusted||e.type==='wheel'))fix(e);if((e.type==='pointerup'||e.type==='pointercancel')&&e.isTrusted)act.delete(e.pointerId);};
for(const t of['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup','click','dblclick','wheel','dragover','drop'])addEventListener(t,on,{capture:true,passive:true});
/* 畫布：設成「轉過的畫面」的座標；看得到的範圍（沒轉的座標裡） */
R.tf=(c,d)=>{c.setTransform(d,0,0,d,0,0);if(R.a){const w=c.canvas.width/d/2,h=c.canvas.height/d/2;c.translate(w,h);c.rotate(R.a);c.translate(-w,-h);}};
R.vis=(w,h)=>{if(!R.a)return[0,0,w,h];const k=Math.abs(Math.cos(R.a)),s=Math.abs(Math.sin(R.a)),x=(w*k+h*s)/2,y=(w*s+h*k)/2;return[w/2-x,h/2-y,w/2+x,h/2+y];};
/* 網頁元件：(x,y)＝它在 #stage 裡、沒轉時的支點，回傳要多移多少 */
R.off=(x,y)=>{if(!R.a)return[0,0];const r=view().getBoundingClientRect(),s=document.getElementById('stage').getBoundingClientRect(),p=turn(x,y,R.a,[r.left-s.left+r.width/2,r.top-s.top+r.height/2]);return[p[0]-x,p[1]-y];};
})();
