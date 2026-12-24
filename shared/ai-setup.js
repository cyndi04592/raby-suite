'use strict';
/* 連接 AI 的畫面（v442）：選一家 → 照圖一步一步申請金鑰 → 貼上 → 測試 → 告訴使用者可以說什麼。
   六個工具和首頁共用；openAI() 會打開這裡。圖解是自己畫的示意圖，不是對方網站的截圖。
   各家網站改版時改 AI_GUIDE 就好。「不想自己動手」那一塊讀 shared/products.js 的 kol、brandos，url 空白＝即將開放。
   「用我們的模型」（v444，不用金鑰）讀 shared/products.js 的 RABY_OURS，畫面在 ours()；live 還沒打開以前一律寫「即將開放」。 */
(function(){
const h=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const TOOL=(location.pathname.split('/').pop()||'').replace('.html','')||'index';
/* 每一步：t 標題、d 說明、go [按鈕字,網址]、m 示意圖 {url 網址列, side 左邊選單, on 選到哪個, head, rows [欄位名,值], btn 要按的按鈕, say 泡泡} */
const AI_GUIDE={
  anthropic:{name:'Claude',c:'#e08a5f',tag:'推薦',sub:'改圖、寫字幕、畫圖示都拿手',cost:'先儲值約 5 美元，改一次約台幣 1 元',pre:/^sk-ant-/,ph:'sk-ant-…',steps:[
    {t:'登入',d:'用 Google 帳號或 email 登入就好。這裡是給工具連線用的，跟平常聊天的 Claude 月費分開算，買了月費也要另外儲值。',go:['打開 Claude 後台','https://platform.claude.com/'],m:{url:'platform.claude.com',mid:1,head:'Sign in',btn:'Continue with Google',say:'用平常的帳號登入'}},
    {t:'儲值一點點',d:'選最少的 5 美元就可以用很久。自動加值（Auto-reload）不要開，用完就停，不會一直扣。',go:['打開儲值頁','https://platform.claude.com/settings/billing'],m:{url:'platform.claude.com/settings/billing',side:['API keys','Usage','Billing'],on:2,head:'Billing',rows:[['Credit balance','$0.00']],btn:'Purchase credits',say:'按這裡，選 $5 刷卡'}},
    {t:'做一把金鑰',d:'按 Create key，名字隨便取（例如 ridea），工作區選 Default，期限選長一點。如果先問你怎麼連，選 Somewhere else。做好馬上按複製，它只會出現一次。',go:['打開金鑰頁','https://platform.claude.com/keys/api-keys'],m:{url:'platform.claude.com/keys/api-keys',side:['API keys','Usage','Billing'],on:0,head:'API keys',rows:[['Name','ridea']],btn:'Create key',say:'按這裡，做好後複製',key:'sk-ant-…'}}]},
  openai:{name:'ChatGPT',c:'#4fb89a',sub:'多了 AI 生圖、聽聲音自動上字幕',cost:'先儲值約 5 美元，生圖另外算錢',pre:/^sk-(?!ant-)/,ph:'sk-…',steps:[
    {t:'登入',d:'用平常的 ChatGPT 帳號登入就好。這裡是給工具連線用的，跟 ChatGPT 月費分開算。',go:['打開 OpenAI 後台','https://platform.openai.com/'],m:{url:'platform.openai.com',mid:1,head:'Log in',btn:'Continue with Google',say:'用平常的帳號登入'}},
    {t:'儲值一點點',d:'先放 5 美元左右就好。自動儲值（Auto recharge）關掉，用完就停，不會一直扣。',go:['打開儲值頁','https://platform.openai.com/settings/organization/billing/overview'],m:{url:'platform.openai.com/settings/…/billing',side:['API keys','Usage','Billing'],on:2,head:'Billing',rows:[['Credit balance','$0.00']],btn:'Add to credit balance',say:'按這裡，填 5 美元刷卡'}},
    {t:'做一把金鑰',d:'按 Create new secret key，名字隨便取，其他不用改。做好馬上按複製，它只會出現一次。',go:['打開金鑰頁','https://platform.openai.com/api-keys'],m:{url:'platform.openai.com/api-keys',side:['API keys','Usage','Billing'],on:0,head:'API keys',rows:[['Name','ridea']],btn:'Create new secret key',say:'按這裡，做好後複製',key:'sk-…'}}]},
  gemini:{name:'Gemini',c:'#7aa2ff',tag:'免費試',sub:'不用刷卡，先試試看',cost:'每天有免費額度，用完隔天再來',note:'免費版的內容，Google 可能會拿去改進產品。公司機密、客戶資料請換 Claude 或 ChatGPT。',pre:/^(AIza|AQ\.)/,ph:'貼在這裡',steps:[
    {t:'登入',d:'用 Google 帳號登入，第一次會請你同意條款，打勾就好。不用刷卡。',go:['打開 Google AI Studio','https://aistudio.google.com/apikey'],m:{url:'aistudio.google.com',mid:1,head:'Google AI Studio',btn:'Sign in',say:'用 Google 帳號登入'}},
    {t:'複製金鑰',d:'第一次進來，它通常已經幫你做好一把，直接按複製。沒有的話按 Create API key。',go:['打開金鑰頁','https://aistudio.google.com/apikey'],m:{url:'aistudio.google.com/apikey',side:['API keys','Usage','Billing'],on:0,head:'API Keys',rows:[['Project','Default']],btn:'Create API key',say:'按這裡，再按複製',key:'••••••••'}}]}
};
/* 連好以後可以說什麼（按一下就放進打字框） */
const TRY={ps:['標題放大換成黃色，加一點陰影','照片去背，背景換成淺粉色','整張調亮，看起來乾淨一點'],ai:['中間加一顆黃色星星','把圓形改成藍色漸層','畫一個咖啡杯圖示'],pr:['把停頓剪掉','第一段加速 1.5 倍','字幕全部改黃色'],ae:['標題改成彈出','全部慢一點','最後加一行「立即購買」'],lr:['日系清新，皮膚亮一點','天空藍一點','溫暖的傍晚感覺'],pdf:['刪掉第 2 頁','每一頁加上頁碼','全部加上「機密」浮水印']};
const CK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg>';
const CSS=`#dAiSet{width:min(680px,94vw);max-width:none;padding:0;border:1px solid #ffffff22;border-radius:22px;background:#232327;color:#ececf0;font-size:14px;line-height:1.6;box-sizing:border-box;overflow:auto;max-height:92vh}
#dAiSet *{box-sizing:border-box}#dAiSet::backdrop{background:#000a}#dAiSet svg{display:block}
#dAiSet .hd{display:flex;align-items:center;gap:10px;padding:20px 24px 0}#dAiSet h2{margin:0;font-size:20px;font-weight:700;flex:1;letter-spacing:.01em}
#dAiSet p{margin:0;color:#a9a9b3}#dAiSet .bd{padding:6px 24px 20px}
#dAiSet button,#dAiSet a.b{font:inherit;color:#ececf0;background:#ffffff14;border:0;border-radius:11px;padding:9px 16px;cursor:pointer;box-shadow:none;text-decoration:none;display:inline-block;text-align:center;height:auto;min-height:0;white-space:nowrap}
#dAiSet button:hover,#dAiSet a.b:hover{background:#ffffff24}#dAiSet .go{background:#ececf0!important;color:#141416!important;font-weight:600}#dAiSet .go:hover{background:#fff!important}
#dAiSet .lk{background:none!important;padding:6px 2px;color:#a9a9b3}#dAiSet .lk:hover{color:#fff}#dAiSet .xx{background:none;padding:4px 9px;font-size:16px;color:#a9a9b3}
#dAiSet button:disabled{opacity:.55;cursor:default}#dAiSet :focus-visible{outline:2px solid #8fb7ff;outline-offset:2px}
#dAiSet .pick{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0 12px}
#dAiSet .pc{display:flex;flex-direction:column;align-items:flex-start;text-align:left;white-space:normal;padding:16px;border-radius:16px;background:#2e2e33;position:relative;gap:2px}
#dAiSet .pc:hover{background:#38383e}#dAiSet .pc i{width:26px;height:26px;border-radius:9px;background:var(--c);margin-bottom:8px}#dAiSet .pc b{font-size:16px}#dAiSet .pc span{font-size:13px;color:#c9c9d1}#dAiSet .pc small{font-size:12px;color:#9696a0;margin-top:8px}
#dAiSet .pc em{position:absolute;right:12px;top:14px;font-style:normal;font-size:12px;padding:1px 9px;border-radius:9px;background:#ffffff1a}
#dAiSet .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#dAiSet .sp{flex:1}
#dAiSet .dots{display:flex;gap:6px;margin:16px 0 14px}#dAiSet .dots button{flex:1;display:flex;align-items:center;justify-content:center;gap:7px;background:#ffffff0a;color:#9696a0;font-size:13px;padding:7px 6px}
#dAiSet .dots button.on{background:#ffffff22;color:#fff}#dAiSet .dots button.ok{color:#c9c9d1}#dAiSet .dots svg{width:14px;height:14px}
#dAiSet .st{display:grid;grid-template-columns:1.12fr 1fr;gap:20px;align-items:center;min-height:226px}#dAiSet h4{margin:0 0 6px;padding:0;border:0;font-size:18px;font-weight:700;color:#fff;letter-spacing:0}#dAiSet .st .row{margin-top:16px}
#dAiSet .mk{background:#f3f3f5;color:#26262a;border-radius:13px;overflow:hidden;box-shadow:0 10px 30px #0006;user-select:none;font-size:12px}
#dAiSet .mk .u{display:flex;align-items:center;gap:5px;background:#dfdfe4;padding:7px 10px}#dAiSet .mk .u i{width:8px;height:8px;border-radius:50%;background:#b9b9c1}#dAiSet .mk .u span{flex:1;min-width:0;background:#fff;border-radius:7px;padding:2px 9px;margin-left:5px;color:#555;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dAiSet .mk .w{display:flex;height:176px}#dAiSet .mk .s{width:92px;background:#e9e9ed;padding:12px 8px;display:flex;flex-direction:column;gap:5px}#dAiSet .mk .s span{padding:3px 8px;border-radius:6px;color:#777}#dAiSet .mk .s .on{background:#fff;color:#222;font-weight:600}
#dAiSet .mk .c{flex:1;min-width:0;padding:13px 14px;position:relative}#dAiSet .mk .c.mid{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px}#dAiSet .mk .c>b{font-size:14px}
#dAiSet .mk .f{display:flex;justify-content:space-between;background:#fff;border-radius:7px;padding:5px 10px;margin-top:9px;color:#777}#dAiSet .mk .f b{color:#222;font-weight:600}
#dAiSet .mk .bt{display:inline-block;margin-top:11px;background:#26262a;color:#fff;border-radius:8px;padding:6px 13px;font-weight:600;animation:aiPu 1.8s infinite}#dAiSet .mk .mid .bt{margin:0}
#dAiSet .mk .say{display:block;width:max-content;max-width:100%;margin-top:9px;background:#ffd84d;color:#33290a;border-radius:9px;padding:4px 11px;font-weight:600;position:relative}#dAiSet .mk .say:before{content:"";position:absolute;left:20px;top:-5px;width:11px;height:11px;background:#ffd84d;transform:rotate(45deg)}#dAiSet .mk .mid .say{margin:0}#dAiSet .mk .mid .say:before{left:calc(50% - 5px)}
@keyframes aiPu{0%{box-shadow:0 0 0 0 #ffd84dcc}70%,100%{box-shadow:0 0 0 11px #ffd84d00}}@media (prefers-reduced-motion:reduce){#dAiSet .mk .bt{animation:none;box-shadow:0 0 0 3px #ffd84d}}
#dAiSet input{width:100%;background:#0f0f12;color:#ececf0;border:1px solid #ffffff22;border-radius:12px;padding:11px 14px;font:inherit;font-size:15px;user-select:text;height:auto}
#dAiSet .kin{display:flex;gap:8px;margin-top:12px}#dAiSet .msg{margin-top:12px;border-radius:12px;padding:10px 14px;background:#ffffff0d;color:#c9c9d1}#dAiSet .msg.bad{background:#ff5f5f24;color:#ffc9c9}#dAiSet .msg.ok{background:#4fd18b24;color:#b9f3d2}#dAiSet .msg:empty{display:none}
#dAiSet .safe{font-size:13px;margin-top:12px}
#dAiSet .con{display:flex;align-items:center;gap:13px;background:#2e2e33;border-radius:16px;padding:14px 16px;margin:16px 0 0}#dAiSet .con>i{width:34px;height:34px;border-radius:12px;background:#4fd18b;color:#0c2417;display:grid;place-items:center;flex:none}#dAiSet .con>i svg{width:20px;height:20px}#dAiSet .con div{flex:1;min-width:0}#dAiSet .con b{display:block;font-size:15px}#dAiSet .con span{font-size:13px;color:#a9a9b3}
#dAiSet h5{margin:20px 0 8px;font-size:13px;font-weight:600;color:#a9a9b3}#dAiSet .ex{display:flex;flex-wrap:wrap;gap:8px}#dAiSet .ex button{border-radius:18px;padding:7px 15px;white-space:normal;text-align:left}
#dAiSet .can{display:flex;gap:8px 18px;flex-wrap:wrap;font-size:13px;color:#c9c9d1}#dAiSet .can span{display:flex;gap:6px;align-items:center}#dAiSet .can svg{width:14px;height:14px;color:#4fd18b}#dAiSet .can button{padding:3px 11px;font-size:13px}
#dAiSet .adv label{display:block;font-size:13px;color:#a9a9b3;margin:12px 0 4px}#dAiSet .adv .two{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}#dAiSet .adv select{width:100%;background:#0f0f12;color:#ececf0;border:1px solid #ffffff22;border-radius:12px;padding:10px 12px;font:inherit;height:auto}#dAiSet .adv input{font-size:14px;padding:9px 12px}
#dAiSet .shop{border-top:1px solid #ffffff14;padding:14px 24px 18px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;align-items:center}#dAiSet .shop>div b{display:block}#dAiSet .shop>div span{font-size:13px;color:#a9a9b3}
#dAiSet .shop .pd{display:flex;gap:11px;align-items:center;text-align:left;background:#ffffff0a;border-radius:14px;padding:10px 13px;color:#ececf0;text-decoration:none;min-width:0}#dAiSet .shop a.pd:hover{background:#ffffff1a}#dAiSet .shop .pd i{flex:none;width:32px;height:32px;border-radius:10px;border:1.5px solid var(--c);color:var(--c);background:#0f0f12;display:grid;place-items:center;font-style:normal;font-weight:700;font-size:12px}#dAiSet .shop .pd div{min-width:0}#dAiSet .shop .pd b{display:block;font-size:14px}#dAiSet .shop .pd span{display:block;font-size:12px;color:#a9a9b3;line-height:1.4}
#dAiSet .our{display:flex;align-items:center;gap:14px;width:100%;text-align:left;white-space:normal;margin-top:12px;padding:15px 16px;border-radius:16px;background:linear-gradient(100deg,#ff8a4c38,#a05cff3d 55%,#4c8dff38)}#dAiSet .our:hover{background:linear-gradient(100deg,#ff8a4c55,#a05cff5c 55%,#4c8dff55)}
#dAiSet .our i{flex:none;width:44px;height:44px;border-radius:14px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#ff8a4c,#a05cff 55%,#4c8dff)}#dAiSet .our i svg{width:26px;height:26px}#dAiSet .our div{flex:1;min-width:0}#dAiSet .our b{display:block;font-size:17px}#dAiSet .our span{display:block;font-size:14px;color:#e2e2e8}#dAiSet .our small{font-size:13px;color:#b9b9c4}#dAiSet .our small{display:block}#dAiSet .our .pt,#dAiSet p.pt{font-size:13px;color:#d9c8ff}#dAiSet .our em{flex:none;font-style:normal;font-size:12px;padding:1px 9px;border-radius:9px;background:#ffffff24}
#dAiSet .trio{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:16px}#dAiSet .tr>b{display:block;font-size:17px;margin-top:10px;text-align:center}#dAiSet .tp{position:relative;height:180px;border-radius:18px;background:#f3f3f5;padding:14px}
#dAiSet .tp span{border-radius:12px;display:grid;place-items:center;background:#e2e2e8}#dAiSet .tp span.on{box-shadow:0 0 0 3px #a05cff}#dAiSet .t4{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:10px;height:100%}#dAiSet .t4 svg{width:44px;height:44px}#dAiSet .t4 .on{background:#ffd9a8}
#dAiSet .t3{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;height:100%}#dAiSet .t3 span,#dAiSet .t1{background:linear-gradient(160deg,var(--g))}#dAiSet .t3 svg{width:36px;height:36px}#dAiSet .t1{height:100%;width:122px;margin:0 auto;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;position:relative;box-shadow:0 8px 20px #0003}#dAiSet .t1 strong{color:#17264d;font-size:19px}#dAiSet .t1>svg{width:70px;height:70px}#dAiSet .t1 u{position:absolute;right:-13px;bottom:-7px;width:36px;height:36px;border-radius:50%;background:#2fbf7a;color:#fff;display:grid;place-items:center}#dAiSet .t1 u svg{width:20px;height:20px}
#dAiSet .tap{position:absolute;width:34px;height:34px;left:62px;top:56px;filter:drop-shadow(0 2px 3px #0005)}#dAiSet .tr:nth-child(2) .tap{left:calc(50% - 8px);top:112px}
@media (max-width:820px){#dAiSet .hd{padding:16px 16px 0}#dAiSet .bd{padding:6px 16px 16px}#dAiSet .pick{grid-template-columns:1fr}#dAiSet .pc{padding:13px 14px 13px 54px}#dAiSet .pc i{position:absolute;left:14px;top:17px}#dAiSet .pc small{margin-top:2px}#dAiSet .st{grid-template-columns:1fr;gap:14px}#dAiSet .shop{grid-template-columns:1fr 1fr;padding:14px 16px 16px}#dAiSet .shop>div:first-child{grid-column:1/-1}#dAiSet .dots button{font-size:12px;padding:9px 4px}#dAiSet button,#dAiSet a.b{min-height:42px}#dAiSet .adv .two{grid-template-columns:1fr}#dAiSet .xx{min-width:42px}#dAiSet .our{padding:14px;position:relative}#dAiSet .our em{position:absolute;right:12px;top:14px}#dAiSet .trio{grid-template-columns:1fr;gap:12px}#dAiSet .tr{display:grid;grid-template-columns:150px 1fr;gap:14px;align-items:center}#dAiSet .tr>b{text-align:left;margin:0}#dAiSet .tp{height:140px;padding:11px}#dAiSet .t1{width:98px}#dAiSet .t1 strong{font-size:16px}#dAiSet .t1>svg{width:54px;height:54px}#dAiSet .tap{left:46px;top:42px}#dAiSet .tr:nth-child(2) .tap{top:86px}#dAiSet .t3 svg{width:28px;height:28px}#dAiSet .mk .w{height:160px}}`;
let D=null,V={},busy=0;/* V＝目前畫面 {v:'pick'|'guide'|'on'|'adv', p 哪一家, i 第幾步, kind 'img'|'stt'} */
function build(){if(D)return D;const s=h('style');s.textContent=CSS;document.head.append(s);D=h('dialog');D.id='dAiSet';document.body.append(D);
  D.addEventListener('keydown',e=>e.stopPropagation());D.addEventListener('paste',e=>e.stopPropagation());/* 打字、貼上不要變成工具的快捷鍵 */
  D.addEventListener('close',()=>{busy++;});return D;}
const cfg=()=>aiCfg(),who=c=>c.provider==='openai'&&c.base&&!aiOpenAIKey(c)&&!/api\.openai\.com/i.test(c.base)?'自己的 AI 服務':(AI_GUIDE[c.provider||'anthropic']||AI_GUIDE.anthropic).name;
const tail=k=>k?'金鑰結尾 '+k.slice(-4):'';
const hasImg=c=>!!(c.imgKey||c.imgBase||aiOpenAIKey(c)),hasStt=c=>!!(c.sttKey||c.sttBase||(c.provider==='openai'&&(c.key||c.base)));
function head(t,back){const x=h('div','hd');if(back){const b=h('button','xx','←');b.title='上一頁';b.setAttribute('aria-label','上一頁');b.onclick=back;x.append(b);}const t2=h('h2','',t);t2.tabIndex=-1;t2.autofocus=true;t2.style.outline='none';x.append(t2);const c=h('button','xx','✕');c.title='關閉';c.setAttribute('aria-label','關閉');c.onclick=()=>D.close();x.append(c);return x;}
function shop(){const all=window.RABY_PRODUCTS||[],l=['brandos','kol'].map(i=>all.find(p=>p.id===i)).filter(Boolean);if(!l.length)return null;const s=h('div','shop'),t=h('div');t.append(h('b','','不想自己動手？'),h('span','','也可以直接用做好的'));s.append(t);
  for(const p of l){const live=/^https?:/.test(p.url||''),a=h(live?'a':'div','pd');a.dataset.id=p.id;if(live){a.href=p.url;a.target='_blank';a.rel='noopener';}a.style.setProperty('--c',p.color);const d=h('div');d.append(h('b','',p.name),h('span','',live?p.desc:p.desc+'・即將開放'));a.append(h('i','',p.lm||p.mark),d);s.append(a);}return s;}
function mock(m){const k=h('div','mk'),u=h('div','u');u.append(h('i'),h('i'),h('i'),h('span','',m.url));const w=h('div','w');if(m.side){const s=h('div','s');m.side.forEach((t,i)=>s.append(h('span',i===m.on?'on':'',t)));w.append(s);}
  const c=h('div','c'+(m.mid?' mid':''));c.append(h('b','',m.head));for(const[a,b]of m.rows||[]){const f=h('div','f');f.append(h('span','',a),h('b','',b));c.append(f);}c.append(h('span','bt',m.btn),h('span','say',m.say));w.append(c);k.append(u,w);k.setAttribute('aria-hidden','true');return k;}
function show(v){V=v;busy++;build();D.innerHTML='';({pick,guide,on,adv,ours}[v.v])();const s=shop();if(s&&v.v!=='adv'&&v.v!=='ours')D.append(s);D.scrollTop=0;}
const link=(t,f)=>{const b=h('button','lk',t);b.onclick=f;return b;};

/* ---- 選一家 ---- */
function pick(){const c=cfg(),bd=h('div','bd');D.append(head('連接你的 AI',aiReady()?()=>show({v:'on'}):null),bd);bd.append(h('p','','連好之後，打字就能叫它改圖、剪片、寫字幕。用你自己的帳號，用多少付多少。'));
  const g=h('div','pick');for(const id in AI_GUIDE){const a=AI_GUIDE[id],b=h('button','pc');b.dataset.p=id;b.style.setProperty('--c',a.c);b.append(h('i'),h('b','',a.name),h('span','',a.sub),h('small','',a.cost));if(a.tag)b.append(h('em','',a.tag));b.onclick=()=>show({v:'guide',p:id,i:0});g.append(b);}bd.append(g);
  const r=h('div','row');r.append(h('p','','第一次大約 5 分鐘，每一步都有圖。'),h('span','sp'),link('進階設定',()=>show({v:'adv'})));bd.append(r);
  const O=window.RABY_OURS;if(O){const o=h('button','our'),d=h('div');o.id='aiOurs';o.innerHTML='<i>'+SPARK+'</i>';d.append(h('b','','用我們的模型'),h('span','','訂閱 Brand OS 就能用，動動手指就能生成'),h('small','','不用金鑰，小學四年級到 80 歲都會用'));if(O.patent)d.append(h('small','pt',O.patent));o.append(d,h('em','',O.live?'需訂閱':'需訂閱・即將開放'));o.onclick=()=>show({v:'ours'});bd.append(o);}}

/* ---- 用我們的模型：三張圖看懂，全程用點的 ---- */
const SPARK='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 3c.9 5 3 7.1 8 8-5 .9-7.1 3-8 8-.9-5-3-7.1-8-8 5-.9 7.1-3 8-8zM19 2.5c.3 1.8 1 2.5 2.5 2.8-1.5.3-2.2 1-2.5 2.7-.3-1.7-1-2.4-2.5-2.7 1.5-.3 2.2-1 2.5-2.800z"/></svg>';
const TAP='<svg class="tap" viewBox="0 0 24 24" fill="#fff" stroke="#26262a" stroke-width="1.5" stroke-linejoin="round"><path d="M9 11V4.600a1.6 1.6 0 0 1 3.2 0V10l5.3 1.100c1 .2 1.7 1.1 1.6 2.100l-.6 4.800c-.2 1.9-1.8 3.3-3.7 3.300h-2.500c-1.2 0-2.3-.6-3-1.500l-4.1-5.300c-.5-.7-.4-1.6.2-2.1.7-.6 1.7-.5 2.3.2z"/></svg>';
/* 圖示都自己畫：杯子、衣服、保養品、便當 */
const PIC={cup:'<path d="M12 17h20v11a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z"/><path d="M32 20h3a5 5 0 0 1 0 10h-3M18 12c0-2 2-2 2-4M25 12c0-2 2-2 2-4" fill="none"/>',shirt:'<path d="M16 9l-9 6 4 7 4-2v17h18V20l4 2 4-7-9-6c-2 4-14 4-16 0z"/>',jar:'<path d="M14 18h20v16a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z"/><path d="M17 9h14v9H17z"/>',box:'<path d="M7 15h34v18a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"/><path d="M24 15v22M24 26h17" fill="none"/>'};
const pic=k=>'<svg viewBox="0 0 48 48" fill="#ffffffd9" stroke="#26262a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'+PIC[k]+'</svg>';
function ours(){const O=window.RABY_OURS||{},live=O.live&&/^https?:/.test(O.url||''),bd=h('div','bd');D.append(head('用我們的模型',()=>show({v:'pick'})),bd);bd.append(h('p','','訂閱 Brand OS 的會員專用。不用金鑰、不用設定，用點的就好。'));if(O.patent)bd.append(h('p','pt',O.patent));
  const w=h('div','trio'),st=(n,t,html)=>{const c=h('div','tr'),b=h('div','tp');b.innerHTML=html;b.setAttribute('aria-hidden','true');c.append(b,h('b','',n+'. '+t));w.append(c);};
  st(1,'點你要做的','<div class="t4">'+Object.keys(PIC).map((k,i)=>'<span class="'+(i?'':'on')+'">'+pic(k)+'</span>').join('')+'</div>'+TAP);
  st(2,'點喜歡的樣子','<div class="t3"><span style="--g:#ffd9c7,#ff9d7a">'+pic('cup')+'</span><span class="on" style="--g:#cfe3ff,#6f9dff">'+pic('cup')+'</span><span style="--g:#e6d5ff,#a47bff">'+pic('cup')+'</span></div>'+TAP);
  st(3,'好了，存起來','<div class="t1" style="--g:#cfe3ff,#6f9dff"><strong>新品上市</strong>'+pic('cup')+'<u>'+CK+'</u></div>');bd.append(w);
  const r=h('div','row');r.style.marginTop='18px';if(!live)r.append(h('p','','需要訂閱 Brand OS，不是免費功能。目前還在準備，即將開放。'),h('span','sp'));if(/^https?:/.test(O.url||'')){const l=h('a','b go',live?'訂閱 Brand OS，開始生成 ↗':'看 Brand OS 訂閱 ↗');l.id='aiOurGo';l.href=O.url;l.target='_blank';l.rel='noopener';r.append(l);}bd.append(r);}

/* ---- 一步一步 ---- */
const EXTRA={img:'AI 生圖',stt:'自動聽打字幕'};
function guide(){const a=AI_GUIDE[V.p],n=a.steps.length,i=V.i,bd=h('div','bd');D.append(head(V.kind?EXTRA[V.kind]+'要用 ChatGPT 的金鑰':'連接 '+a.name,()=>V.kind?show({v:aiReady()?'on':'pick'}):show({v:'pick'})),bd);
  const go=k=>show({...V,i:k}),ds=h('div','dots');[...a.steps.map(s=>s.t),'貼上來'].forEach((t,k)=>{const b=h('button',k===i?'on':k<i?'ok':'');if(k<i)b.innerHTML=CK;b.append((k<i?'':(k+1)+'. ')+t);b.onclick=()=>go(k);ds.append(b);});bd.append(ds);
  if(i<n){const s=a.steps[i],g=h('div','st'),x=h('div');x.append(h('h4','',s.t),h('p','',s.d));if(!i&&a.note)x.append(h('p','safe',a.note));const r=h('div','row'),l=h('a','b go',s.go[0]+' ↗');l.href=s.go[1];l.target='_blank';l.rel='noopener';const nx=h('button','nx','做好了，下一步');nx.onclick=()=>go(i+1);r.append(l,nx);x.append(r);g.append(mock(s.m),x);bd.append(g);
    const f=h('div','row');f.style.marginTop='14px';f.append(h('p','','網站會開在新分頁，做完再回來這裡。'),h('span','sp'));if(i<n)f.append(link('我已經有金鑰了',()=>go(n)));bd.append(f);return;}
  /* 貼上來 */
  const g=h('div');g.append(h('h4','','把金鑰貼在這裡'));g.firstChild.style.cssText='margin:4px 0 2px;font-size:18px';const k=h('div','kin'),inp=h('input'),ps=h('button','','貼上');inp.type='password';inp.id='aiKeyIn';inp.placeholder=a.ph;inp.autocomplete='off';inp.spellcheck=false;inp.setAttribute('aria-label','金鑰');k.append(inp,ps);const msg=h('div','msg');msg.setAttribute('role','status');
  const r=h('div','row'),ok=h('button','go','連接');ok.id='aiGo';r.style.marginTop='14px';r.append(ok,link('不知道去哪裡拿',()=>go(0)));
  g.append(k,msg,r,Object.assign(h('p','safe'),{textContent:'金鑰就像密碼，不要傳給別人。它只存在這台電腦的瀏覽器，不會進到你存的檔案。公用電腦用完記得按「拿掉」。'}));if(a.note)g.append(h('p','safe',a.note));bd.append(g);
  ps.onclick=async()=>{try{inp.value=(await navigator.clipboard.readText()).trim();ok.click();}catch(e){inp.focus();say('在格子裡按 '+(window.RABY_MAC||/Mac|iPhone|iPad/.test(navigator.platform||'')?'⌘V':'Ctrl+V')+'（手機長按）貼上');}};
  const say=(t,c)=>{msg.className='msg '+(c||'');msg.textContent=t||'';};
  const help=e=>{const at={key:n-1,right:n-1,money:n>2?1:-1}[e.ai];say(e.message,'bad');if(at>=0){const b=link(e.ai==='money'?'去儲值':'重看怎麼做',()=>go(at));b.style.marginLeft='10px';b.style.textDecoration='underline';b.style.color='inherit';msg.append(b);}};
  ok.onclick=async()=>{const key=inp.value.replace(/\s+/g,'');if(!key){inp.focus();return say('先把金鑰貼進來','bad');}
    if(/^https?:|@/.test(key))return say('這看起來是網址或 email，不是金鑰。金鑰是一長串英文和數字','bad');if(/^sk-ant-admin/.test(key))return say('這是管理用的金鑰，請到「API keys」那一頁做一般的','bad');
    let p=V.p;const real=Object.keys(AI_GUIDE).find(x=>AI_GUIDE[x].pre.test(key));if(real&&real!==p){if(V.kind)return say('這是 '+AI_GUIDE[real].name+' 的金鑰，'+EXTRA[V.kind]+'要用 ChatGPT 的','bad');p=real;}
    const me=busy;ok.disabled=true;ok.textContent='連接中…';say(p!==V.p?'這是 '+AI_GUIDE[p].name+' 的金鑰，幫你用它連接':'正在跟 AI 打招呼…');
    try{await test({provider:p,key});if(me!==busy)return;const c=cfg();if(V.kind){c.imgKey=key;c.sttKey=key;delete c.imgBase;delete c.sttBase;if(!aiReady()){c.provider=p;c.key=key;}}else{c.provider=p;c.key=key;delete c.base;delete c.model;}
      if(!aiSetCfg(c))throw new Error('瀏覽器不讓網頁存東西（可能是無痕視窗），換一般視窗再試');show({v:'on',fresh:1});}
    catch(e){if(me===busy)help(e);}finally{ok.disabled=false;ok.textContent='連接';}};
  inp.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ok.click();}};setTimeout(()=>inp.focus(),30);}
const test=c=>aiAsk1(c,'只回覆 OK','OK？',64);

/* ---- 已經連好 ---- */
function on(){const c=cfg(),bd=h('div','bd');D.append(head(V.fresh?'連好了，六個工具都能用':'你的 AI'),bd);
  const x=h('div','con'),i=h('i'),d=h('div');i.innerHTML=CK;d.append(h('b','','已連接 '+who(c)),h('span','',[tail(c.key),'用量和費用看你自己的帳號'].filter(Boolean).join('・')));const t=h('button','','測試');t.id='aiTest';const sw=h('button','','換一個');sw.onclick=()=>show({v:'pick'});const rm=h('button','','拿掉');rm.id='aiOff';x.append(i,d,t,sw,rm);x.style.flexWrap='wrap';bd.append(x);const msg=h('div','msg');msg.setAttribute('role','status');bd.append(msg);
  t.onclick=async()=>{const me=busy;t.disabled=true;msg.className='msg';msg.textContent='測試中…';try{await test(c);if(me===busy){msg.className='msg ok';msg.textContent='正常，可以用';}}catch(e){if(me===busy){msg.className='msg bad';msg.textContent=e.message;}}t.disabled=false;};
  rm.onclick=()=>{if(rm.dataset.sure){const o=cfg();['provider','key','base','model','imgKey','sttKey','imgBase','sttBase','imgModel','sttModel'].forEach(k=>delete o[k]);aiSetCfg(o);return show({v:'pick'});}rm.dataset.sure=1;rm.textContent='確定拿掉？';};
  const T=TRY[TOOL];if(T&&document.querySelector('#aiCmd')){bd.append(h('h5','','試試看，按一句就好'));const e=h('div','ex');for(const s of T){const b=h('button','',s);b.onclick=()=>use(s);e.append(b);}bd.append(e);}
  bd.append(h('h5','','可以用的'));const k=h('div','can'),li=(t,ok,kind)=>{const s=h('span');if(ok)s.innerHTML=CK;s.append(t);if(!ok){const b=h('button','','加 ChatGPT 金鑰');b.dataset.kind=kind;b.onclick=()=>show({v:'guide',p:'openai',i:0,kind});s.append(b);}k.append(s);};
  li('打字改圖、剪片、寫文案',true);li('掃描檔認字',true);const a=hasImg(c),b=hasStt(c);if(a||b||TOOL==='index'){li('AI 生圖',a,'img');li('自動聽打字幕',b,'stt');}else li('AI 生圖、自動聽打字幕',false,TOOL==='pr'?'stt':'img');bd.append(k);
  const r=h('div','row');r.style.marginTop='16px';const g=h('button','go','開始用');g.onclick=()=>T&&document.querySelector('#aiCmd')?use(''):D.close();r.append(g,h('span','sp'),link('進階設定',()=>show({v:'adv'})));bd.append(r);}
function use(s){D.close();const i=document.querySelector('#aiCmd'),t=document.querySelector('#top');if(!i)return;if(t)t.classList.add('aiOn');if(window.rabyTopFit)rabyTopFit();if(s)i.value=s;setTimeout(()=>i.focus(),30);}

/* ---- 進階：自己架的服務、指定型號 ---- */
function adv(){const c=cfg(),bd=h('div','bd adv');D.append(head('進階設定',()=>show({v:aiReady()?'on':'pick'})),bd);bd.append(h('p','','公司自己架的 AI，或想指定型號才要改。空白就用預設。'));const F={};
  const f=(box,k,l,ph,pw)=>{const w=h('div'),la=h('label','',l),i=h('input');i.id='aiA_'+k;la.htmlFor=i.id;i.value=c[k]||'';i.placeholder=ph||'';i.autocomplete='off';if(pw)i.type='password';w.append(la,i);box.append(w);F[k]=i;};
  const g=h('div','two'),w=h('div'),l=h('label','','AI 服務'),s=h('select');s.id='aiA_provider';l.htmlFor=s.id;[['anthropic','Claude'],['openai','ChatGPT，或自己架的（OpenAI 相容）'],['gemini','Gemini']].forEach(([v,t])=>{const o=h('option','',t);o.value=v;s.append(o);});s.value=c.provider||'anthropic';w.append(l,s);g.append(w);f(g,'key','金鑰','',1);f(g,'model','型號','空白＝預設');f(g,'base','服務網址（自己架的才要）','http://主機:11434/v1');bd.append(g);
  const lk=h('label'),lc=h('input');lc.type='checkbox';lc.id='aiA_look';lc.checked=c.look!==false;lk.style.cssText='display:flex;gap:8px;align-items:center;margin-top:12px';lc.style.cssText='width:auto;flex:none';lk.append(lc,'修圖、向量做完讓 AI 看一次成品再修（比較好，會多用一點你的額度）');bd.append(lk);
  bd.append(h('h5','','AI 生圖'));const g2=h('div','two');f(g2,'imgKey','金鑰','空白＝用上面的 ChatGPT 金鑰',1);f(g2,'imgModel','型號','空白＝'+AI_MODEL.img);f(g2,'imgBase','服務網址',OPENAI_URL);bd.append(g2);
  bd.append(h('h5','','自動聽打字幕'));const g3=h('div','two');f(g3,'sttKey','金鑰','空白＝用上面的 ChatGPT 金鑰',1);f(g3,'sttModel','型號','空白＝'+AI_MODEL.stt);f(g3,'sttBase','服務網址',OPENAI_URL);bd.append(g3);
  const msg=h('div','msg');bd.append(msg);const r=h('div','row');r.style.marginTop='16px';const ok=h('button','go','儲存');ok.id='aiAdvOk';ok.onclick=()=>{const o=cfg();o.provider=s.value;for(const k in F){const v=F[k].value.trim();if(v)o[k]=/key$/i.test(k)?v.replace(/\s+/g,''):v;else delete o[k];}if(lc.checked)delete o.look;else o.look=false;
    const u=['base','imgBase','sttBase'].find(k=>o[k]&&!/^https?:\/\//i.test(o[k]));if(u){msg.className='msg bad';msg.textContent='服務網址要用 http:// 或 https:// 開頭';F[u].focus();return;}aiSetCfg(o);show({v:aiReady()?'on':'pick'});};r.append(ok);bd.append(r);}

function open(kind){build();const c=cfg();if(EXTRA[kind]&&!(kind==='img'?hasImg(c):hasStt(c)))show({v:'guide',p:'openai',i:0,kind});else show({v:aiReady()?'on':'pick'});if(!D.open){document.querySelectorAll('dialog[open]').forEach(d=>d!==D&&d.id!=='dGen'&&d.id!=='dCap'&&d.close());D.showModal();}}
const status=()=>{const c=cfg();return{connected:aiReady(),service:aiReady()?who(c):'',image:hasImg(c),captions:hasStt(c)};};
window.rabyAI={open,ours:()=>{open();show({v:'ours'});},close:()=>D&&D.close(),status,guide:(p,i)=>{if(!AI_GUIDE[p])throw new Error('沒有這一家：'+p);open();show({v:'guide',p,i:Math.max(0,Math.min(AI_GUIDE[p].steps.length,(+i||1)-1))});}};
document.addEventListener('DOMContentLoaded',()=>{if(typeof reg!=='function')return;
  reg('ai.connect','打開「連接 AI」的畫面和教學','service（anthropic／openai／gemini，空白＝選一家）, step（第幾步，從 1）',a=>{a=a||{};a.service?rabyAI.guide(a.service,a.step):open();return{nocommit:true,result:status()};});
  reg('ai.status','看 AI 連好了沒','',()=>({nocommit:true,result:status()}));});
})();
