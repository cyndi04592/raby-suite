'use strict';
/* 三個工具共用的 AI 連線：設定存在瀏覽器，同一個網址下只要填一次 */
/* ---------- AI 連線（用使用者自己的金鑰） ---------- */
const AIK='raby_ai_cfg';
function aiCfg(){try{return JSON.parse(localStorage.getItem(AIK)||'{}');}catch(e){return{};}}
function aiReady(){const c=aiCfg();return !!(c.key||(c.provider==='openai'&&c.base));}
async function callLLM(system,user,max=4096){const c=aiCfg();if(!aiReady()){openAI();throw new Error('請先填好 AI 設定');}
  let res,j;
  if((c.provider||'anthropic')==='anthropic'){
    res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model:c.model||'claude-sonnet-5-5',max_tokens:max,system,messages:[{role:'user',content:user}]})});
    j=await res.json().catch(()=>({}));if(!res.ok)throw new Error((j.error&&j.error.message)||('連線失敗 '+res.status));return(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');}
  const h={'content-type':'application/json'};if(c.key)h.authorization='Bearer '+c.key;
  res=await fetch((c.base||'https://api.openai.com/v1').replace(/\/+$/,'')+'/chat/completions',{method:'POST',headers:h,body:JSON.stringify({model:c.model||'gpt-4o-mini',messages:[{role:'system',content:system},{role:'user',content:user}]})});
  j=await res.json().catch(()=>({}));if(!res.ok)throw new Error((j.error&&(j.error.message||String(j.error)))||('連線失敗 '+res.status));return(j.choices&&j.choices[0]&&j.choices[0].message.content)||'';}
/* 傳一張圖給 AI（看得到圖的模型才行）：dataUrl 是 data:image/jpeg;base64,… */
async function callLLMImg(system,text,dataUrl,max=4096){const c=aiCfg(),m=/^data:([^;]+);base64,(.*)$/.exec(dataUrl||'');if(!m)throw new Error('圖片格式不對');
  const content=(c.provider||'anthropic')==='anthropic'?[{type:'image',source:{type:'base64',media_type:m[1],data:m[2]}},{type:'text',text}]:[{type:'text',text},{type:'image_url',image_url:{url:dataUrl}}];
  return callLLM(system,content,max);}
function openAI(){const c=aiCfg();$('#aiProv').value=c.provider||'anthropic';$('#aiKey').value=c.key||'';$('#aiModel').value=c.model||'';$('#aiBase').value=c.base||'';
  if($('#aiSttBase')){$('#aiSttBase').value=c.sttBase||'';$('#aiSttKey').value=c.sttKey||'';$('#aiSttModel').value=c.sttModel||'';}
  if($('#aiImgBase')){$('#aiImgBase').value=c.imgBase||'';$('#aiImgKey').value=c.imgKey||'';$('#aiImgModel').value=c.imgModel||'';}else{window.__aiKeep={imgBase:c.imgBase,imgKey:c.imgKey,imgModel:c.imgModel};}$('#dAI').showModal();}
function saveAI(){const c={provider:$('#aiProv').value,key:$('#aiKey').value.trim(),model:$('#aiModel').value.trim(),base:$('#aiBase').value.trim()};
  if($('#aiSttBase')){c.sttBase=$('#aiSttBase').value.trim();c.sttKey=$('#aiSttKey').value.trim();c.sttModel=$('#aiSttModel').value.trim();}else{const o=aiCfg();c.sttBase=o.sttBase;c.sttKey=o.sttKey;c.sttModel=o.sttModel;}
  if($('#aiImgBase')){c.imgBase=$('#aiImgBase').value.trim();c.imgKey=$('#aiImgKey').value.trim();c.imgModel=$('#aiImgModel').value.trim();}else{const o=aiCfg();c.imgBase=o.imgBase;c.imgKey=o.imgKey;c.imgModel=o.imgModel;}
  try{localStorage.setItem(AIK,JSON.stringify(c));}catch(e){}$('#dAI').close();toast('AI 設定已儲存');}
async function aiRun(btn,fn){const t=btn.textContent;btn.disabled=true;btn.textContent='AI 處理中…';try{await fn();}catch(e){toast('AI 沒有成功：'+e.message);}finally{btn.disabled=false;btn.textContent=t;}}
