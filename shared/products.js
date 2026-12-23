'use strict';
/* 首頁「品牌產品」清單：之後要串自家產品，在這裡加一行就好。
   url 留空＝還沒串接，首頁會顯示「即將串接」。kol、brandos 也會出現在「連接 AI」畫面最下面（不想自己動手的人）。color 是卡片顏色，mark 是圖示上的字（1-3 個字）。 */
window.RABY_PRODUCTS=[
  {id:'kol',mark:'KOL',name:'KOL 數字人',desc:'做出會說話的品牌代言人',color:'#ff6a88',url:'https://ai.rabyai.com/kol'},
  {id:'brandos',mark:'OS',name:'Brand OS',desc:'品牌資料、色票、素材集中管理',color:'#6a8cff',url:'https://ai.rabyai.com/'},
  {id:'voice',mark:'VO',lm:'Vo',name:'芮音',desc:'配音、旁白、聲音素材',color:'#2ec4b6',url:''},
  {id:'font',mark:'TY',lm:'Ty',name:'芮字',desc:'字體與標題字設計',color:'#f4b740',url:''},
  {id:'site',mark:'WB',lm:'Wb',name:'套版網站',desc:'選版型、換文字圖片就能上線',color:'#9b6bff',url:''}
];
/* 「連接 AI」畫面的「用我們的模型」：不用金鑰，但要訂閱 Brand OS（不是免費）。服務接好後把 live 改成 true，url 換成生成頁的網址。整行拿掉＝不顯示。
   patent：目前是申請案（還沒拿到證書），只能寫「專利申請中」；拿到證書號才能改成「專利」。 */
window.RABY_OURS={live:false,url:'https://ai.rabyai.com/',patent:'專利申請中：基於語意核之多代理人協同編排平台'};
