'use strict';
/* 六個工具共用的 AI 連線（v442）：用使用者自己的金鑰，存在這台電腦的瀏覽器，填一次六個工具都能用。
   連接畫面和教學在 shared/ai-setup.js（rabyAI）。這裡只管「送出去、拿回來、把錯誤講成白話」。
   設定 raby_ai_cfg＝{provider:'anthropic'|'openai'|'gemini', key, model, base, sttBase, sttKey, sttModel, imgBase, imgKey, imgModel} */
const AIK='raby_ai_cfg',OPENAI_URL='https://api.openai.com/v1',GEMINI_URL='https://generativelanguage.googleapis.com/v1beta/openai';
/* 沒有自己指定型號時用的預設。服務商會停用舊型號，停用時改這裡就好 */
const AI_MODEL={anthropic:'claude-sonnet-5-5',openai:'gpt-6-luna',gemini:'gemini-3.8-flash',img:'gpt-image-2.5-flare',stt:'whisper-1'};
function aiCfg(){try{return JSON.parse(localStorage.getItem(AIK)||'{}')||{};}catch(e){return{};}}
function aiSetCfg(c){try{localStorage.setItem(AIK,JSON.stringify(c));return true;}catch(e){return false;}}
function aiReady(){const c=aiCfg();return !!(c.key||(c.provider==='openai'&&c.base));}
/* 真正的 OpenAI 金鑰（生圖、聽打要用）；自己架的服務和 Gemini 的金鑰不可以送到 OpenAI */
function aiOpenAIKey(c){return c.provider==='openai'&&(!c.base||/\/\/api\.openai\.com/i.test(c.base))?c.key||'':'';}
function openAI(kind){if(window.rabyAI)rabyAI.open(kind);}

/* 錯誤講成白話；e.ai＝key／money／busy／model／right／net／other，連接畫面用它決定帶去哪一步 */
function aiErr(status,j,text){let m='';if(Array.isArray(j))j=j[0];const er=j&&j.error;m=er?(er.message||(typeof er==='string'?er:'')):(text||'');const code=String(er&&(er.code||er.type)||''),all=(m+' '+code).toLowerCase();let k='other',s;
  if(/credit balance|insufficient_quota|billing|payment|exceeded your current quota/.test(all)||status===402){k='money';s='帳號裡沒有額度了，先儲值（免費版是今天用完了，明天再來）';}
  else if(status===401||/api key|api_key|x-api-key|authentication/.test(all)){k='key';s='金鑰不對，可能少複製幾個字，或已經刪掉、到期了';}
  else if(status===429){k='busy';s='用得太快了，等一分鐘再試';}
  else if(status===404||/model/.test(all)&&/not found|does not exist|not exist|deprecated|retired|no longer/.test(all)){k='model';s='這個型號用不了，可能已經停用。到「連接 AI → 進階」把型號清空就會用預設的';}
  else if(status===403){k='right';s='這把金鑰沒有權限用這個功能';}
  else if(status>=500){k='busy';s='AI 那邊現在很忙，等一下再試';}
  else s=m||('連線失敗 '+status);
  const e=new Error(s);e.ai=k;e.status=status;e.raw=m;return e;}
async function aiFetch(url,opt){let res;try{res=await fetch(url,opt);}catch(x){const e=new Error('連不到 AI 服務，看一下網路，或是被公司網路、擋廣告的外掛擋住了');e.ai='net';throw e;}
  const t=await res.text();let j=null;try{j=JSON.parse(t);}catch(x){}if(!res.ok)throw aiErr(res.status,j,j?'':t.slice(0,160));return{j,t};}
/* 用指定的設定問一次（連接畫面測試用，設定還沒存也能測） */
async function aiAsk1(c,system,user,max=4096){const p=c.provider||'anthropic';
  if(p==='anthropic'){const body={model:c.model||AI_MODEL.anthropic,max_tokens:Math.max(max,16000),system,messages:[{role:'user',content:user}]};/* 上限含 AI 思考的份，太小答案會斷掉 */
    if(!c.model)body.output_config={effort:'medium'};
    const{j}=await aiFetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
    const out=((j&&j.content)||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
    if(j&&j.stop_reason==='refusal')throw new Error('AI 不願意做這件事，換個說法試試');if(j&&j.stop_reason==='max_tokens')throw new Error('要做的東西太多，AI 沒講完，分成兩次說');return out;}
  const base=(p==='gemini'?GEMINI_URL:c.base||OPENAI_URL).replace(/\/+$/,''),h={'content-type':'application/json'};if(c.key)h.authorization='Bearer '+c.key;
  const{j}=await aiFetch(base+'/chat/completions',{method:'POST',headers:h,body:JSON.stringify({model:c.model||(p==='gemini'?AI_MODEL.gemini:AI_MODEL.openai),messages:[{role:'system',content:system},{role:'user',content:user}]})});
  return(j&&j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)||'';}
function aiNeed(kind,msg){openAI(kind);const e=new Error(msg||'先連接 AI，照畫面做一次就好');e.quiet=true;return e;}
async function callLLM(system,user,max=4096){if(!aiReady())throw aiNeed();return aiAsk1(aiCfg(),system,user,max);}
/* 傳一張圖給 AI（看得到圖的模型才行）：dataUrl 是 data:image/jpeg;base64,… */
async function callLLMImg(system,text,dataUrl,max=4096){const c=aiCfg(),m=/^data:([^;]+);base64,(.*)$/.exec(dataUrl||'');if(!m)throw new Error('圖片格式不對');
  const content=(c.provider||'anthropic')==='anthropic'?[{type:'image',source:{type:'base64',media_type:m[1],data:m[2]}},{type:'text',text}]:[{type:'text',text},{type:'image_url',image_url:{url:dataUrl}}];
  return callLLM(system,content,max);}
/* 一邊想一邊回傳（v461，AI 當面動手做用）：每收到一段字就叫 onText(到目前為止的全文)。服務不支援分段回傳時，等整份回來再叫一次。
   system 裡固定的指令說明會請 Claude 記住（cache），同一件事問第二次比較便宜。img 是 data:image/jpeg;base64,…，可以不給 */
async function aiStream(system,text,img,onText,signal){if(!aiReady())throw aiNeed();const c=aiCfg(),p=c.provider||'anthropic',ant=p==='anthropic',m=img&&/^data:([^;]+);base64,(.*)$/.exec(img);let url,h={'content-type':'application/json'},body;
  if(ant){url='https://api.anthropic.com/v1/messages';h['x-api-key']=c.key;h['anthropic-version']='2023-06-01';h['anthropic-dangerous-direct-browser-access']='true';
    body={model:c.model||AI_MODEL.anthropic,max_tokens:16000,stream:true,system:[{type:'text',text:system,cache_control:{type:'ephemeral'}}],messages:[{role:'user',content:[...(m?[{type:'image',source:{type:'base64',media_type:m[1],data:m[2]}}]:[]),{type:'text',text}]}]};if(!c.model)body.output_config={effort:'medium'};}
  else{url=(p==='gemini'?GEMINI_URL:c.base||OPENAI_URL).replace(/\/+$/,'')+'/chat/completions';if(c.key)h.authorization='Bearer '+c.key;
    body={model:c.model||(p==='gemini'?AI_MODEL.gemini:AI_MODEL.openai),stream:true,messages:[{role:'system',content:system},{role:'user',content:m?[{type:'text',text},{type:'image_url',image_url:{url:img}}]:text}]};}
  /* 自己架的模型（Ollama 這類）：先想很久會把長度用完、答案出不來，叫它直接答；不認得這個設定的服務就拿掉再問一次 */const own=p==='openai'&&c.base&&!/\/\/api\.openai\.com/i.test(c.base);if(own)body.reasoning_effort='none';
  const net=()=>{const e=new Error('連不到 AI 服務，看一下網路，或是被公司網路、擋廣告的外掛擋住了');e.ai='net';return e;};let res;const go=()=>fetch(url,{method:'POST',headers:h,body:JSON.stringify(body),signal});
  try{res=await go();if(own&&(res.status===400||res.status===422)){delete body.reasoning_effort;res=await go();}}catch(x){if(x.name==='AbortError')throw x;throw net();}
  if(!res.ok){const t=await res.text();let j=null;try{j=JSON.parse(t);}catch(x){}throw aiErr(res.status,j,j?'':t.slice(0,160));}
  let out='',raw='',buf='',stop='',sse=false,fin=false;const one=line=>{if(!line.startsWith('data:'))return;sse=true;const d=line.slice(5).trim();if(d==='[DONE]')fin=true;if(!d||d==='[DONE]')return;let j;try{j=JSON.parse(d);}catch(x){return;}
    if(j.type==='error'||j.error)throw aiErr(/overloaded/.test(JSON.stringify(j.error||''))?529:0,j,'');
    if(ant){if(j.type==='content_block_delta'&&j.delta&&j.delta.type==='text_delta')out+=j.delta.text;else if(j.type==='message_delta'&&j.delta)stop=j.delta.stop_reason||stop;}
    else{const q=j.choices&&j.choices[0];if(q){if(q.delta&&typeof q.delta.content==='string')out+=q.delta.content;if(q.finish_reason)stop=q.finish_reason;}}};
  const rd=res.body.getReader(),dec=new TextDecoder();
  try{for(;;){const{done,value}=await rd.read();const s=done?dec.decode():dec.decode(value,{stream:true});if(!sse)raw+=s;buf+=s;const L=buf.split(/\r?\n/);buf=done?'':L.pop();const n=out.length;for(const l of L)one(l);if(out.length>n)onText(out);if(done)break;}}
  catch(x){if(x.name==='AbortError'||x.ai)throw x;throw net();}
  if(!sse){let j=null;try{j=JSON.parse(raw);}catch(x){}if(j){out=ant?(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join(''):(((j.choices||[])[0]||{}).message||{}).content||'';stop=j.stop_reason||'';if(out)onText(out);}}
  /* 沒說結束就沒了＝講到一半斷線，不可以當成做完 */if(sse&&!fin&&!stop){const e=new Error('AI 講到一半斷線了');e.ai='net';throw e;}
  if(stop==='refusal'||stop==='content_filter')throw new Error('AI 不願意做這件事，換個說法試試');return{text:out,cut:stop==='max_tokens'||stop==='length'};}
async function aiRun(btn,fn){const t=btn.textContent;btn.disabled=true;btn.textContent='AI 處理中…';try{await fn();}catch(e){if(!e.quiet)toast('AI 沒有成功：'+e.message);}finally{btn.disabled=false;btn.textContent=t;}}
