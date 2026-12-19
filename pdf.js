'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),3000);}

/* ============ PDF 讀取 ============ */
const WS=new Set([0,9,10,12,13,32]),DL=new Set([40,41,60,62,91,93,123,125,47,37]);
class Ref{constructor(n,g){this.n=n;this.g=g;}}
class NewRef{constructor(n){this.n=n;}}
class Name{constructor(s){this.s=s;}}
class Str{constructor(raw){this.raw=raw;}}
class Stream{constructor(dict,data){this.dict=dict;this.data=data;}}
const latin=new TextDecoder('latin1');
const enc=s=>{const a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i)&255;return a;};
const nameIs=(v,s)=>v instanceof Name&&v.s===s;
function findBytes(b,pat,from){outer:for(let i=from;i<=b.length-pat.length;i++){for(let j=0;j<pat.length;j++)if(b[i+j]!==pat[j])continue outer;return i;}return-1;}
const ENDSTREAM=enc('endstream');
class Lexer{
  constructor(b,p){this.b=b;this.p=p||0;}
  skip(){const b=this.b;for(;;){const c=b[this.p];if(WS.has(c))this.p++;else if(c===37){while(this.p<b.length&&b[this.p]!==10&&b[this.p]!==13)this.p++;}else break;}}
  tok(){const b=this.b,s=this.p;while(this.p<b.length&&!WS.has(b[this.p])&&!DL.has(b[this.p]))this.p++;return latin.decode(b.subarray(s,this.p));}
  value(){this.skip();const b=this.b,c=b[this.p];if(c===undefined)throw new Error('檔案不完整');
    if(c===47){this.p++;return new Name(this.tok());}
    if(c===60){if(b[this.p+1]===60){this.p+=2;const m=new Map();for(;;){this.skip();if(b[this.p]===62&&b[this.p+1]===62){this.p+=2;break;}if(b[this.p]!==47)throw new Error('字典格式錯誤');this.p++;const k=this.tok();m.set(k,this.value());}return m;}
      const s=this.p;while(this.p<b.length&&b[this.p]!==62)this.p++;this.p++;return new Str(b.slice(s,this.p));}
    if(c===40){const s=this.p;let d=0;for(;this.p<b.length;this.p++){const x=b[this.p];if(x===92)this.p++;else if(x===40)d++;else if(x===41){d--;if(!d){this.p++;break;}}}return new Str(b.slice(s,this.p));}
    if(c===91){this.p++;const a=[];for(;;){this.skip();if(b[this.p]===93){this.p++;break;}if(this.p>=b.length)throw new Error('陣列格式錯誤');a.push(this.value());}return a;}
    const t=this.tok();if(t==='')throw new Error('無法辨識的內容');
    if(t==='true')return true;if(t==='false')return false;if(t==='null')return null;
    const n=Number(t);if(isNaN(n))throw new Error('無法辨識：'+t.slice(0,20));
    if(Number.isInteger(n)&&n>=0){const save=this.p;this.skip();const t2=this.tok();if(/^\d+$/.test(t2)){this.skip();if(b[this.p]===82&&(this.p+1>=b.length||WS.has(b[this.p+1])||DL.has(b[this.p+1]))){this.p++;return new Ref(n,+t2);}}this.p=save;}
    return n;}
}
function parseIndirect(b,off,doc){const lx=new Lexer(b,off);lx.skip();const n=lx.tok();lx.skip();lx.tok();lx.skip();if(lx.tok()!=='obj')throw new Error('物件位置錯誤');
  const v=lx.value();lx.skip();
  if(v instanceof Map&&latin.decode(b.subarray(lx.p,lx.p+6))==='stream'){let p=lx.p+6;if(b[p]===13)p++;if(b[p]===10)p++;
    let len=v.get('Length');if(len instanceof Ref){try{len=doc.get(len.n);}catch(e){len=null;}}
    let end=typeof len==='number'?p+len:-1;
    const okEnd=e=>{let q=e;while(WS.has(b[q]))q++;return latin.decode(b.subarray(q,q+9))==='endstream';};
    if(end<0||end>b.length||!okEnd(end)){const i=findBytes(b,ENDSTREAM,p);if(i<0)throw new Error('資料流不完整');end=i;if(b[end-1]===10)end--;if(b[end-1]===13)end--;}
    return{num:+n,val:new Stream(v,b.subarray(p,end))};}
  return{num:+n,val:v};}
async function pipe(u8,ts){return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ts)).arrayBuffer());}
const inflate=u8=>pipe(u8,new DecompressionStream('deflate'));
const deflate=u8=>pipe(u8,new CompressionStream('deflate'));
async function decodeStream(o){const f=o.dict.get('Filter');if(!f)return o.data;const fs=Array.isArray(f)?f:[f],pm0=o.dict.get('DecodeParms'),ps=Array.isArray(pm0)?pm0:[pm0];let d=o.data;
  for(let i=0;i<fs.length;i++){if(!(fs[i]instanceof Name)||(fs[i].s!=='FlateDecode'&&fs[i].s!=='Fl'))throw new Error('不支援的壓縮方式');d=await inflate(d);const pm=ps[i];
    if(pm instanceof Map&&(pm.get('Predictor')||1)>=10){const cols=pm.get('Columns')||1,colors=pm.get('Colors')||1,bpc=pm.get('BitsPerComponent')||8,bpp=Math.max(1,colors*bpc>>3),rl=(cols*colors*bpc+7)>>3,rows=Math.floor(d.length/(rl+1)),out=new Uint8Array(rows*rl);
      for(let r=0;r<rows;r++){const ft=d[r*(rl+1)],src=r*(rl+1)+1,dst=r*rl;for(let k=0;k<rl;k++){const x=d[src+k],a=k>=bpp?out[dst+k-bpp]:0,up=r?out[dst-rl+k]:0,c=(r&&k>=bpp)?out[dst-rl+k-bpp]:0;let v;
          if(ft===0)v=x;else if(ft===1)v=x+a;else if(ft===2)v=x+up;else if(ft===3)v=x+((a+up)>>1);else{const pp=a+up-c,pa=Math.abs(pp-a),pb=Math.abs(pp-up),pc=Math.abs(pp-c);v=x+(pa<=pb&&pa<=pc?a:pb<=pc?up:c);}out[dst+k]=v&255;}}d=out;}}
  return d;}

/* ============ 解密（標準密碼保護：RC4 40／128、AES 128、AES 256） ============
   很多公司檔案只有「權限密碼」（可以打開、不能改），開啟密碼是空的，這種直接讀得進來；
   要開啟密碼的檔案，會請使用者輸入一次（只放在這個分頁的記憶體裡，不會存起來）。 */
function md5(u8){const K=new Int32Array(64),S=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  for(let i=0;i<64;i++)K[i]=Math.floor(Math.abs(Math.sin(i+1))*4294967296)|0;
  const n=u8.length,len=((n+8>>6)+1)<<6,m=new Uint8Array(len);m.set(u8);m[n]=128;const bits=n*8;for(let i=0;i<4;i++)m[len-8+i]=(bits>>>(8*i))&255;m[len-4]=Math.floor(n/536870912)&255;
  let a0=0x67452301,b0=0xefcdab89|0,c0=0x98badcfe|0,d0=0x10325476;const W=new Int32Array(16);
  for(let o=0;o<len;o+=64){for(let i=0;i<16;i++)W[i]=m[o+i*4]|m[o+i*4+1]<<8|m[o+i*4+2]<<16|m[o+i*4+3]<<24;let A=a0,B=b0,C=c0,D=d0;
    for(let i=0;i<64;i++){let F,g;if(i<16){F=(B&C)|(~B&D);g=i;}else if(i<32){F=(D&B)|(~D&C);g=(5*i+1)&15;}else if(i<48){F=B^C^D;g=(3*i+5)&15;}else{F=C^(B|~D);g=(7*i)&15;}
      F=(F+A+K[i]+W[g])|0;A=D;D=C;C=B;B=(B+((F<<S[i])|(F>>>(32-S[i]))))|0;}
    a0=(a0+A)|0;b0=(b0+B)|0;c0=(c0+C)|0;d0=(d0+D)|0;}
  const out=new Uint8Array(16);[a0,b0,c0,d0].forEach((v,i)=>{for(let j=0;j<4;j++)out[i*4+j]=(v>>>(8*j))&255;});return out;}
function rc4(key,data){const S=new Uint8Array(256);for(let i=0;i<256;i++)S[i]=i;for(let i=0,j=0;i<256;i++){j=(j+S[i]+key[i%key.length])&255;const t=S[i];S[i]=S[j];S[j]=t;}
  const out=new Uint8Array(data.length);for(let k=0,i=0,j=0;k<data.length;k++){i=(i+1)&255;j=(j+S[i])&255;const t=S[i];S[i]=S[j];S[j]=t;out[k]=data[k]^S[(S[i]+S[j])&255];}return out;}
const cat=(...a)=>{const n=a.reduce((s,x)=>s+x.length,0),o=new Uint8Array(n);let p=0;for(const x of a){o.set(x,p);p+=x.length;}return o;};
const PADPW=new Uint8Array([0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A]);
async function aesKey(k,use){return crypto.subtle.importKey('raw',k,'AES-CBC',false,[use]);}
/* 沒有補位的 AES-CBC 解密：先自己做一個合法的補位區塊接在後面，瀏覽器才肯解 */
async function aesDecNoPad(key,iv,data){const ek=await aesKey(key,'encrypt'),dk=await aesKey(key,'decrypt'),last=data.length?data.subarray(data.length-16):iv;
  const pad=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv:last},ek,new Uint8Array(16).fill(16))).subarray(0,16);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},dk,cat(data,pad)));}
async function aesEncNoPad(key,iv,data){const ek=await aesKey(key,'encrypt');return new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},ek,data)).subarray(0,data.length);}
async function aesDec(key,data){if(data.length<32)return new Uint8Array(0);const iv=data.subarray(0,16),body=data.subarray(16,16+((data.length-16)&~15));
  try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},await aesKey(key,'decrypt'),body));}catch(e){const d=await aesDecNoPad(key,iv,body),p=d[d.length-1];return p>0&&p<=16?d.subarray(0,d.length-p):d;}}
const sha=async(alg,u8)=>new Uint8Array(await crypto.subtle.digest(alg,u8));
async function hash2B(pw,salt,udata,R){let K=await sha('SHA-256',cat(pw,salt,udata));if(R<6)return K;
  for(let i=0;;i++){const K1=new Uint8Array(64*(pw.length+K.length+udata.length));const one=cat(pw,K,udata);for(let j=0;j<64;j++)K1.set(one,j*one.length);
    const E=await aesEncNoPad(K.subarray(0,16),K.subarray(16,32),K1);let m=0;for(let j=0;j<16;j++)m+=E[j];m%=3;K=await sha(m===0?'SHA-256':m===1?'SHA-384':'SHA-512',E);
    if(i>=63&&E[E.length-1]<=i-31)break;}return K.subarray(0,32);}
function strBytes(raw){if(raw[0]===60){const h=latin.decode(raw.subarray(1,raw.length-1)).replace(/[^0-9a-fA-F]/g,'');const o=new Uint8Array((h.length+1)>>1);for(let i=0;i<o.length;i++)o[i]=parseInt((h.substr(i*2,2)+'0').slice(0,2),16);return o;}
  const o=[];for(let i=1;i<raw.length-1;i++){let c=raw[i];if(c===92){c=raw[++i];const m={110:10,114:13,116:9,98:8,102:12};if(m[c]!=null)o.push(m[c]);else if(c>=48&&c<=55){let v=c-48,k=0;while(k<2&&raw[i+1]>=48&&raw[i+1]<=55){v=v*8+raw[++i]-48;k++;}o.push(v&255);}else if(c===13){if(raw[i+1]===10)i++;}else if(c===10){}else o.push(c);}else if(c===13){o.push(10);if(raw[i+1]===10)i++;}else o.push(c);}return new Uint8Array(o);}
const hexStr=u8=>new Str(enc('<'+Array.from(u8,b=>b.toString(16).padStart(2,'0')).join('')+'>'));
async function setupCrypt(doc,pwStr){const E=doc.res(doc.trailer.get('Encrypt'));if(!(E instanceof Map))throw new Error('密碼設定讀不懂');
  const flt=doc.res(E.get('Filter'));if(!nameIs(flt,'Standard'))throw new Error('這個 PDF 用的是特殊的保護方式（不是一般密碼），目前打不開');
  const V=doc.res(E.get('V'))||0,R=doc.res(E.get('R'))||2,O=strBytes(doc.res(E.get('O')).raw),U=strBytes(doc.res(E.get('U')).raw),P=doc.res(E.get('P'))|0;
  const pwRaw=new TextEncoder().encode((pwStr||'').normalize('NFKC'));
  let method='RC4';if(V>=4){const cf=doc.res(E.get('CF')),sm=doc.res(E.get('StmF'));const f=cf instanceof Map&&sm instanceof Name?doc.res(cf.get(sm.s)):null;const cfm=f instanceof Map?doc.res(f.get('CFM')):null;method=nameIs(cfm,'AESV2')?'AES':nameIs(cfm,'AESV3')?'AES256':nameIs(cfm,'None')?'None':'RC4';if(sm instanceof Name&&sm.s==='Identity')method='None';}
  if(R>=5){const pw=pwRaw.subarray(0,127),tryUser=async()=>{const h=await hash2B(pw,U.subarray(32,40),new Uint8Array(0),R);if(h.every((x,i)=>x===U[i])){const k=await hash2B(pw,U.subarray(40,48),new Uint8Array(0),R);return aesDecNoPad(k,new Uint8Array(16),strBytes(doc.res(E.get('UE')).raw).subarray(0,32));}return null;};
    const tryOwner=async()=>{const u48=U.subarray(0,48),h=await hash2B(pw,O.subarray(32,40),u48,R);if(h.every((x,i)=>x===O[i])){const k=await hash2B(pw,O.subarray(40,48),u48,R);return aesDecNoPad(k,new Uint8Array(16),strBytes(doc.res(E.get('OE')).raw).subarray(0,32));}return null;};
    const key=(await tryUser())||(pwStr?await tryOwner():null);if(!key)throw needPw();return{key,method:'AES256',R};}
  const n=R===2?5:Math.max(5,Math.min(16,(doc.res(E.get('Length'))||40)/8|0));
  const ids=doc.res(doc.trailer.get('ID')),id0=Array.isArray(ids)&&doc.res(ids[0])instanceof Str?strBytes(doc.res(ids[0]).raw):new Uint8Array(0);
  const padded=pw=>{const o=new Uint8Array(32);const b=latin.decode(pw).length?enc(pwStr):new Uint8Array(0);o.set(b.subarray(0,32));o.set(PADPW.subarray(0,32-Math.min(32,b.length)),Math.min(32,b.length));return o;};
  const keyFor=pw=>{const em=doc.res(E.get('EncryptMetadata'));let h=md5(cat(pw,O.subarray(0,32),new Uint8Array([P&255,P>>8&255,P>>16&255,P>>>24&255]),id0,R>=4&&em===false?new Uint8Array([255,255,255,255]):new Uint8Array(0)));
    if(R>=3)for(let i=0;i<50;i++)h=md5(h.subarray(0,n));return h.subarray(0,n);};
  const checkU=key=>{if(R===2){const u=rc4(key,PADPW);return u.every((x,i)=>x===U[i]);}let u=md5(cat(PADPW,id0));for(let i=0;i<20;i++){const k=key.map(x=>x^i);u=rc4(k,u);}return u.subarray(0,16).every((x,i)=>x===U[i]);};
  const pwB=padded(pwRaw);let key=keyFor(pwB);
  if(!checkU(key)){/* 也許輸入的是擁有者密碼：先還原出使用者密碼 */let ok=false;if(pwStr){let ok0=md5(pwB);if(R>=3)for(let i=0;i<50;i++)ok0=md5(ok0);ok0=ok0.subarray(0,n);let up=O.subarray(0,32);if(R===2)up=rc4(ok0,up);else for(let i=19;i>=0;i--)up=rc4(ok0.map(x=>x^i),up);key=keyFor(up);ok=checkU(key);}if(!ok)throw needPw();}
  return{key,method,R};}
function needPw(){const e=new Error('這個 PDF 需要開啟密碼');e.needPw=true;return e;}
async function decryptAll(doc,cr){if(cr.method==='None')return;const encNum=doc.trailer.get('Encrypt') instanceof Ref?doc.trailer.get('Encrypt').n:-1;
  const objKey=(num,gen)=>{if(cr.method==='AES256')return cr.key;const k=md5(cat(cr.key,new Uint8Array([num&255,num>>8&255,num>>16&255,gen&255,gen>>8&255]),cr.method==='AES'?enc('sAlT'):new Uint8Array(0)));return k.subarray(0,Math.min(cr.key.length+5,16));};
  const dec=async(k,u8)=>cr.method==='RC4'?rc4(k,u8):aesDec(k,u8);
  const walk=async(v,k)=>{if(v instanceof Str)return hexStr(await dec(k,strBytes(v.raw)));if(Array.isArray(v)){for(let i=0;i<v.length;i++)v[i]=await walk(v[i],k);return v;}
    if(v instanceof Map){for(const[a,b]of v)v.set(a,await walk(b,k));return v;}if(v instanceof Stream){await walk(v.dict,k);return v;}return v;};
  for(const[num,e]of doc.x){if(e.t!==1||num===encNum)continue;const v=doc.get(num);if(v==null)continue;const k=objKey(num,e.g||0);
    if(v instanceof Stream){if(nameIs(v.dict.get('Type'),'XRef'))continue;await walk(v.dict,k);if(!nameIs(v.dict.get('Type'),'Metadata')||doc.res(doc.res(doc.trailer.get('Encrypt')).get('EncryptMetadata'))!==false)v.data=await dec(k,v.data);}
    else await walk(v,k);}}
class PDFDoc{
  static async load(buf,name,pw){const d=new PDFDoc();d.b=new Uint8Array(buf);d.name=name;d.x=new Map();d.cache=new Map();d.trailer=new Map();d.scanned=false;
    if(latin.decode(d.b.subarray(0,1024)).indexOf('%PDF-')<0)throw new Error('這不是 PDF 檔');
    try{await d.readXref();if(!d.trailer.get('Root'))throw new Error('no root');}catch(e){d.x.clear();d.cache.clear();d.trailer=new Map();d.scan();}
    if(d.trailer.get('Encrypt')){const cr=await setupCrypt(d,pw);await decryptAll(d,cr);d.trailer.delete('Encrypt');d.wasEncrypted=true;}
    await d.loadObjStms();
    d.collectPages();return d;}
  async readXref(){const b=this.b,tail=latin.decode(b.subarray(Math.max(0,b.length-2048))),m=tail.lastIndexOf('startxref');if(m<0)throw new Error('startxref');let off=parseInt(tail.slice(m+9));const seen=new Set();
    while(off!=null&&!isNaN(off)&&!seen.has(off)){seen.add(off);const lx=new Lexer(b,off);lx.skip();let tr;
      if(latin.decode(b.subarray(lx.p,lx.p+4))==='xref'){lx.p+=4;
        for(;;){lx.skip();if(b[lx.p]===116)break;const start=+lx.tok();lx.skip();const cnt=+lx.tok();if(isNaN(start)||isNaN(cnt)||lx.p>=b.length)throw new Error('xref');
          for(let i=0;i<cnt;i++){lx.skip();const o=+lx.tok();lx.skip();const g=+lx.tok();lx.skip();const f=lx.tok();if(this.x.has(start+i))continue;this.x.set(start+i,f==='n'?{t:1,off:o,g}:{t:0});}}
        lx.tok();tr=lx.value();if(!(tr instanceof Map))throw new Error('trailer');
        const xs=tr.get('XRefStm');if(typeof xs==='number')await this.xrefStream(xs);
      }else tr=await this.xrefStream(off);
      for(const[k,v]of tr)if(!this.trailer.has(k))this.trailer.set(k,v);
      off=tr.get('Prev');if(typeof off!=='number')off=null;}}
  async xrefStream(off){const o=parseIndirect(this.b,off,this).val;if(!(o instanceof Stream))throw new Error('xref stream');const d=o.dict,data=await decodeStream(o),W=d.get('W'),idx=d.get('Index')||[0,d.get('Size')],w0=W[0],w1=W[1],w2=W[2];let p=0;
    const rd=n=>{let v=0;for(let i=0;i<n;i++)v=v*256+data[p++];return v;};
    for(let s=0;s<idx.length;s+=2)for(let i=0;i<idx[s+1];i++){const t=w0?rd(w0):1,a=rd(w1),c=rd(w2),num=idx[s]+i;if(this.x.has(num))continue;this.x.set(num,t===1?{t:1,off:a,g:c}:t===2?{t:2,stm:a,idx:c}:{t:0});}
    return d;}
  scan(){this.scanned=true;const s=latin.decode(this.b),re=/(\d+)\s+(\d+)\s+obj\b/g;let m;while((m=re.exec(s)))this.x.set(+m[1],{t:1,off:m.index,g:+m[2]});
    const tr=/trailer\s*<</g;while((m=tr.exec(s))){try{const d=new Lexer(this.b,m.index+7).value();for(const[k,v]of d)this.trailer.set(k,v);}catch(e){}}}
  get(num){if(this.cache.has(num))return this.cache.get(num);const e=this.x.get(num);let v=null;this.cache.set(num,null);if(e&&e.t===1){try{v=parseIndirect(this.b,e.off,this).val;}catch(err){v=null;}}this.cache.set(num,v);return v;}
  res(v){return v instanceof Ref?this.get(v.n):v;}
  async loadObjStms(){const stms=new Set();for(const e of this.x.values())if(e.t===2)stms.add(e.stm);
    if(this.scanned)for(const num of[...this.x.keys()]){const o=this.get(num);if(!(o instanceof Stream))continue;const ty=o.dict.get('Type');if(nameIs(ty,'ObjStm'))stms.add(num);else if(nameIs(ty,'XRef'))for(const[k,v]of o.dict)if(k==='Root'||k==='Encrypt'||k==='Info')this.trailer.set(k,v);}
    for(const sn of stms){const o=this.get(sn);if(!(o instanceof Stream))continue;let data;try{data=await decodeStream(o);}catch(e){continue;}
      const n=o.dict.get('N'),first=o.dict.get('First'),lx=new Lexer(data,0),pairs=[];for(let i=0;i<n;i++){lx.skip();const num=+lx.tok();lx.skip();pairs.push([num,+lx.tok()]);}
      for(const[num,off]of pairs){const e=this.x.get(num);if(this.scanned?!!e:!(e&&e.t===2&&e.stm===sn))continue;let v=null;try{v=new Lexer(data,first+off).value();}catch(err){}this.cache.set(num,v);if(this.scanned)this.x.set(num,{t:2,stm:sn});}}}
  collectPages(){let root=this.res(this.trailer.get('Root'));
    if(!(root instanceof Map))for(const num of this.x.keys()){const o=this.get(num);if(o instanceof Map&&nameIs(o.get('Type'),'Catalog')){root=o;break;}}
    if(!(root instanceof Map))throw new Error('讀不懂這個 PDF 的結構，檔案可能損壞');
    this.pages=[];const seen=new Set(),INH=['Resources','MediaBox','CropBox','Rotate'];
    const walk=(ref,inh,depth)=>{const node=this.res(ref);if(!(node instanceof Map)||depth>64)return;if(ref instanceof Ref){if(seen.has(ref.n))return;seen.add(ref.n);}
      const cur=Object.assign({},inh);for(const k of INH)if(node.has(k))cur[k]=node.get(k);const kids=this.res(node.get('Kids'));
      if(Array.isArray(kids)&&!nameIs(node.get('Type'),'Page'))kids.forEach(k=>walk(k,cur,depth+1));else this.pages.push({doc:this,num:ref instanceof Ref?ref.n:null,dict:node,inh:cur});};
    walk(root.get('Pages'),{},0);if(!this.pages.length)throw new Error('這個 PDF 裡沒有頁面');}
  box(pg){const num=v=>{v=this.res(v);return typeof v==='number'?v:0;},arr=v=>{v=this.res(v);return Array.isArray(v)&&v.length>=4?v.slice(0,4).map(num):null;};
    const mb=arr(pg.inh.MediaBox)||[0,0,612,792],cb=arr(pg.inh.CropBox);return{mb,cb,rot:((num(pg.inh.Rotate)%360)+360)%360};}
}

/* ============ PDF 寫出 ============ */
function ser(v,out,mapRef){
  if(v===null||v===undefined)out.push('null');else if(v===true)out.push('true');else if(v===false)out.push('false');
  else if(typeof v==='number')out.push(Number.isInteger(v)?String(v):String(+v.toFixed(5)));
  else if(v instanceof Name)out.push('/'+v.s);else if(v instanceof Str)out.push(v.raw);
  else if(v instanceof NewRef)out.push(v.n+' 0 R');else if(v instanceof Ref)out.push(mapRef(v));
  else if(Array.isArray(v)){out.push('[');v.forEach((x,i)=>{if(i)out.push(' ');ser(x,out,mapRef);});out.push(']');}
  else if(v instanceof Map){out.push('<<');for(const[k,x]of v){out.push('/'+k+' ');ser(x,out,mapRef);out.push(' ');}out.push('>>');}
  else if(v instanceof Stream){const d=new Map(v.dict);d.set('Length',v.data.length);ser(d,out,mapRef);out.push('\nstream\n');out.push(v.data);out.push('\nendstream');}
  else out.push('null');}
class Writer{
  constructor(){this.objs=[null];}
  alloc(){this.objs.push(null);return this.objs.length-1;}
  set(n,chunks){this.objs[n]=chunks;}
  add(chunks){const n=this.alloc();this.objs[n]=chunks;return n;}
  stream(dictStr,bytes){return this.add([`<< ${dictStr} /Length ${bytes.length} >>\nstream\n`,bytes,'\nendstream']);}
  build(root,info){const parts=[];let pos=0;const push=c=>{const u=typeof c==='string'?enc(c):c;parts.push(u);pos+=u.length;};push('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');const offs=[0];
    for(let n=1;n<this.objs.length;n++){offs[n]=pos;push(n+' 0 obj\n');(this.objs[n]||['null']).forEach(push);push('\nendobj\n');}
    const xr=pos;let t='xref\n0 '+this.objs.length+'\n0000000000 65535 f \n';for(let n=1;n<this.objs.length;n++)t+=String(offs[n]).padStart(10,'0')+' 00000 n \n';
    push(t+`trailer\n<< /Size ${this.objs.length} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${xr}\n%%EOF\n`);return new Blob(parts,{type:'application/pdf'});}
}
function makeCopier(W,doc,pageMap){const memo=new Map(),queue=[];
  const mapRef=r=>{const tgt=doc.get(r.n);if(tgt===null||tgt===undefined)return'null';
    if(tgt instanceof Map){const ty=tgt.get('Type');if(nameIs(ty,'Page')){const nn=pageMap.get(r.n);return nn?nn+' 0 R':'null';}if(nameIs(ty,'Pages')||nameIs(ty,'Catalog'))return'null';}
    let nn=memo.get(r.n);if(!nn){nn=W.alloc();memo.set(r.n,nn);queue.push([nn,tgt]);}return nn+' 0 R';};
  return{mapRef,flush(){while(queue.length){const[nn,v]=queue.pop(),out=[];ser(v,out,mapRef);W.set(nn,out);}}};}
const fx=v=>String(+v.toFixed(3));
async function makeWatermark(W,o){const c=document.createElement('canvas'),x=c.getContext('2d'),font='900 120px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';x.font=font;const lines=String(o.text).split('\n'),lh=150;let tw=10;lines.forEach(l=>tw=Math.max(tw,x.measureText(l).width));
  c.width=Math.ceil(tw)+40;c.height=lines.length*lh+20;x.font=font;x.textBaseline='middle';x.textAlign='center';x.fillStyle=o.color;lines.forEach((l,i)=>x.fillText(l,c.width/2,10+lh*(i+.5)));
  const d=x.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,rgb=new Uint8Array(n*3),al=new Uint8Array(n),k=clamp(o.opacity,0,1);for(let i=0;i<n;i++){rgb[i*3]=d[i*4];rgb[i*3+1]=d[i*4+1];rgb[i*3+2]=d[i*4+2];al[i]=Math.round(d[i*4+3]*k);}
  const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al));
  const num=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${sm} 0 R`,await deflate(rgb));return{num,asp:c.height/c.width};}
function overlay(box,rot,idx,total,opt,wm){const[x0,y0,x1,y1]=box,cx=(x0+x1)/2,cy=(y0+y1)/2,R=rot*Math.PI/180,sw=rot%180!==0,vw=sw?y1-y0:x1-x0,vh=sw?x1-x0:y1-y0,cR=Math.cos(R),sR=Math.sin(R);
  const toPage=(ux,uy)=>[cx+ux*cR-uy*sR,cy+ux*sR+uy*cR];let s='';
  if(wm){const th=(opt.wm.angle+rot)*Math.PI/180,co=Math.cos(th),si=Math.sin(th),spots=opt.wm.tile?[[-.25,-.33],[.25,-.33],[-.25,0],[.25,0],[-.25,.33],[.25,.33]]:[[0,0]],ww=vw*opt.wm.size/100*(opt.wm.tile?.5:1),wh=ww*wm.asp;
    for(const[fx0,fy0]of spots){const[px,py]=toPage(fx0*vw,fy0*vh),a=ww*co,b=ww*si,c=-wh*si,d=wh*co;s+=`q ${fx(a)} ${fx(b)} ${fx(c)} ${fx(d)} ${fx(px-(a+c)/2)} ${fx(py-(b+d)/2)} cm /RabyWM Do Q\n`;}}
  if(opt.pn.on){const txt=opt.pn.fmt==='n'?String(idx+1):opt.pn.fmt==='p'?`- ${idx+1} -`:`${idx+1} / ${total}`,fs=clamp(opt.pn.size||10,6,36);let w=0;for(const ch of txt)w+=(ch>='0'&&ch<='9'?.556:ch==='-'?.333:.278)*fs;
    const ux=opt.pn.pos==='l'?-vw/2+28:opt.pn.pos==='r'?vw/2-28-w:-w/2,[tx,ty]=toPage(ux,-vh/2+22);s+=`BT /RabyF ${fs} Tf 0.25 g ${fx(cR)} ${fx(sR)} ${fx(-sR)} ${fx(cR)} ${fx(tx)} ${fx(ty)} Tm (${txt}) Tj ET\n`;}
  return s;}
async function buildPDF(items,opt){if(!items.length)throw new Error('沒有任何頁面');const W=new Writer(),pagesNum=W.alloc(),nums=items.map(()=>W.alloc()),pmaps=new Map(),copiers=new Map();
  items.forEach((it,i)=>{if(it.src.type!=='pdf')return;const d=it.src.page.doc;if(!pmaps.has(d))pmaps.set(d,new Map());const pm=pmaps.get(d),n=it.src.page.num;if(n!=null&&!pm.has(n))pm.set(n,nums[i]);});
  const fontNum=opt.pn.on?W.add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']):0,wm=opt.wm.text.trim()?await makeWatermark(W,opt.wm):null,imgObj=new Map();
  for(let i=0;i<items.length;i++){const it=items[i],dict=new Map();let box,rot,resources,contents,mapRef=()=>'null',cp=null;
    if(it.src.type==='pdf'){const pg=it.src.page,doc=pg.doc;cp=copiers.get(doc);if(!cp){cp=makeCopier(W,doc,pmaps.get(doc));copiers.set(doc,cp);}mapRef=cp.mapRef;
      const b=doc.box(pg);box=b.cb||b.mb;rot=(b.rot+it.rot)%360;
      for(const[k,v]of pg.dict)if(!['Parent','Type','MediaBox','CropBox','Rotate','Resources','Contents','B','StructParents'].includes(k))dict.set(k,v);
      dict.set('MediaBox',b.mb);if(b.cb)dict.set('CropBox',b.cb);const r=doc.res(pg.inh.Resources);resources=r instanceof Map?new Map(r):new Map();
      const c=pg.dict.get('Contents'),cr=doc.res(c);contents=Array.isArray(cr)?cr.slice():(c!=null&&cr!=null?[c]:[]);
      for(const k of['XObject','Font']){const sub=doc.res(resources.get(k));resources.set(k,sub instanceof Map?new Map(sub):new Map());}
    }else{const im=it.src;let num=imgObj.get(im);if(!num){num=W.stream(`/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,im.jpeg);imgObj.set(im,num);}
      let PW,PH,dw,dh;if(opt.img==='orig'){PW=dw=im.w*.75;PH=dh=im.h*.75;}else{const land=im.w>im.h;PW=land?841.89:595.28;PH=land?595.28:841.89;const m=opt.img==='a4m'?28:0,k=Math.min((PW-2*m)/im.w,(PH-2*m)/im.h);dw=im.w*k;dh=im.h*k;}
      box=[0,0,PW,PH];rot=it.rot%360;dict.set('MediaBox',box);resources=new Map([['XObject',new Map([['RabyIm',new NewRef(num)]])],['Font',new Map()]]);
      contents=[new NewRef(W.stream('',enc(`q ${fx(dw)} 0 0 ${fx(dh)} ${fx((PW-dw)/2)} ${fx((PH-dh)/2)} cm /RabyIm Do Q\n`)))];}
    const ov=overlay(box,rot,i,items.length,opt,wm);
    if(ov){if(wm)resources.get('XObject').set('RabyWM',new NewRef(wm.num));if(fontNum)resources.get('Font').set('RabyF',new NewRef(fontNum));
      contents=[new NewRef(W.stream('',enc('q\n'))),...contents,new NewRef(W.stream('',enc('\nQ\n'+ov)))];}
    for(const k of['XObject','Font'])if(!resources.get(k).size)resources.delete(k);
    dict.set('Type',new Name('Page'));dict.set('Parent',new NewRef(pagesNum));dict.set('Rotate',rot);dict.set('Resources',resources);dict.set('Contents',contents);
    const out=[];ser(dict,out,mapRef);W.set(nums[i],out);if(cp)cp.flush();}
  W.set(pagesNum,[`<< /Type /Pages /Kids [${nums.map(n=>n+' 0 R').join(' ')}] /Count ${nums.length} >>`]);
  const root=W.add([`<< /Type /Catalog /Pages ${pagesNum} 0 R >>`]),info=W.add(['<< /Producer (Raby PDF) >>']);return W.build(root,info);}

/* ============ 狀態 ============ */
const A={items:[],sel:new Set(),wm:{text:'',size:60,angle:30,opacity:.18,color:'#888888',tile:false},pn:{on:false,fmt:'nt',pos:'c',size:10},img:'a4m',noWelcome:false};
let uid=1,hist=[],hi=-1,prevURL='',prevT=0;
const snap=()=>({items:A.items.map(i=>({...i})),wm:{...A.wm},pn:{...A.pn},img:A.img});
function commit(){hist=hist.slice(0,hi+1);hist.push(snap());if(hist.length>60)hist.shift();hi=hist.length-1;refresh();}
function restore(i){const h=hist[i];if(!h)return;hi=i;A.items=h.items.map(x=>({...x}));A.wm={...h.wm};A.pn={...h.pn};A.img=h.img;A.sel.clear();refresh();syncForm();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};
function viewSize(it){let w,h,r;if(it.src.type==='pdf'){const b=it.src.page.doc.box(it.src.page),bx=b.cb||b.mb;w=bx[2]-bx[0];h=bx[3]-bx[1];r=(b.rot+it.rot)%360;}else{w=it.src.w;h=it.src.h;r=it.rot%360;}return r%180?{w:h,h:w}:{w,h};}

/* ============ 匯入 ============ */
async function toJpeg(file){let bm;try{bm=await createImageBitmap(file,{imageOrientation:'from-image'});}catch(e){bm=await createImageBitmap(file);}
  const k=Math.min(1,3200/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bm,0,0,c.width,c.height);
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9)),t=document.createElement('canvas'),s=Math.min(1,220/Math.max(c.width,c.height));t.width=c.width*s;t.height=c.height*s;t.getContext('2d').drawImage(c,0,0,t.width,t.height);
  return{type:'img',jpeg:new Uint8Array(await blob.arrayBuffer()),w:c.width,h:c.height,name:file.name,thumb:t.toDataURL('image/jpeg',.7)};}
/* 開啟密碼只放在這個分頁的記憶體，不寫進任何地方 */
const PWS=new Map();
function askPw(name,wrong){return new Promise(res=>{const d=document.createElement('dialog');d.innerHTML='<h3>這個 PDF 有開啟密碼</h3><p class="hint"></p><input type="password" style="width:100%;margin:8px 0" autocomplete="off"><div class="foot" style="display:flex;gap:8px;justify-content:flex-end"><button>取消</button><button class="pri">打開</button></div>';
  d.querySelector('p').textContent=(wrong?'密碼不對，請再試一次。':'')+name;const inp=d.querySelector('input'),[no,ok]=d.querySelectorAll('button');let done=false;const fin=v=>{if(done)return;done=true;d.close();d.remove();res(v);};
  ok.onclick=()=>fin(inp.value);no.onclick=()=>fin(null);inp.onkeydown=e=>{if(e.key==='Enter')fin(inp.value);};d.addEventListener('close',()=>fin(null));document.body.append(d);d.showModal();inp.focus();});}
async function addFiles(files){let pages=0;const bad=[];
  for(const f of files){const fi=(A.files=A.files||[]).push(f)-1;try{
      if(f.type==='application/pdf'||/\.pdf$/i.test(f.name)){const buf=await f.arrayBuffer(),pk=f.name+'/'+f.size;let doc=null,pw=PWS.get(pk),tries=0;
        for(;;){try{doc=await PDFDoc.load(buf,f.name,pw);break;}catch(e){if(!e.needPw||tries>=3)throw e;pw=await askPw(f.name,tries>0);if(pw==null)throw new Error('沒有輸入密碼，所以沒有加入');tries++;}}
        if(pw)PWS.set(pk,pw);if(doc.wasEncrypted)setTimeout(()=>toast(f.name+' 原本有密碼保護，已解開加入；匯出的新檔不會再有密碼'),3400);doc.pages.forEach((pg,i)=>{A.items.push({id:uid++,src:{type:'pdf',page:pg,name:f.name,idx:i},rot:0,fi,pi:i});pages++;});}
      else if(f.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)){A.items.push({id:uid++,src:await toJpeg(f),rot:0,fi,pi:0});pages++;}
      else bad.push(f.name+'（不支援這種檔案）');
    }catch(e){bad.push(f.name+'：'+e.message);}}
  if(pages){A.noWelcome=true;commit();toast(`已加入 ${pages} 頁`+(bad.length?`；${bad.length} 個檔案沒成功`:''));}
  if(bad.length&&!pages)toast('沒有成功：'+bad[0]);else if(bad.length)setTimeout(()=>toast('沒成功的檔案：'+bad.join('、')),3200);}

/* ============ 指令系統：畫面按鈕、AI、外部程式共用 ============ */
const CMDS={};
function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
function pagesOf(v){const n=A.items.length;if(v==null||v==='all')return A.items.map((_,i)=>i);if(v==='selected')return A.items.map((it,i)=>A.sel.has(it.id)?i:-1).filter(i=>i>=0);
  if(v==='odd'||v==='even')return A.items.map((_,i)=>i).filter(i=>(i%2===0)===(v==='odd'));
  const out=new Set();(Array.isArray(v)?v:String(v).split(/[,，、\s]+/)).forEach(part=>{const m=String(part).match(/^(\d+)\s*[-~–]\s*(\d+)$/);if(m){for(let a=+m[1];a<=+m[2];a++)if(a>=1&&a<=n)out.add(a-1);}else{const a=parseInt(part);if(a>=1&&a<=n)out.add(a-1);}});
  if(!out.size)throw new Error('頁碼不在範圍內（目前共 '+n+' 頁）');return[...out].sort((a,b)=>a-b);}
reg('pages.rotate','旋轉頁面','pages（例如 "1-3,5"、"all"、"odd"、"even"）, deg（90、180、270，順時針）',a=>{const d=((Math.round((+a.deg||90)/90)*90)%360+360)%360;pagesOf(a.pages).forEach(i=>{A.items[i].rot=(A.items[i].rot+d)%360;});});
reg('pages.delete','刪除頁面','pages',a=>{const s=new Set(pagesOf(a.pages));if(s.size>=A.items.length)throw new Error('不能把所有頁面都刪掉');A.items=A.items.filter((_,i)=>!s.has(i));A.sel.clear();});
reg('pages.keep','只保留指定的頁面，其他刪掉','pages',a=>{const s=pagesOf(a.pages);A.items=s.map(i=>A.items[i]);A.sel.clear();});
reg('pages.move','把一頁移到另一個位置','from（頁碼）, to（頁碼）',a=>{const f=clamp((+a.from|0)-1,0,A.items.length-1),t=clamp((+a.to|0)-1,0,A.items.length-1),it=A.items.splice(f,1)[0];A.items.splice(t,0,it);});
reg('pages.reverse','把頁面順序整個反過來','無',()=>{A.items.reverse();});
reg('pages.duplicate','複製頁面','pages',a=>{const s=pagesOf(a.pages);for(let k=s.length-1;k>=0;k--){const it=A.items[s[k]];A.items.splice(s[k]+1,0,{...it,id:uid++});}});
reg('watermark.set','設定浮水印（每一頁都會有）','text（文字，可換行）, size（寬度佔頁面百分比 10-100）, angle（角度）, opacity（0.05-1）, color（#RRGGBB）, tile（true 表示鋪滿）',a=>{if(a.text!=null)A.wm.text=String(a.text).slice(0,60);if(a.size!=null)A.wm.size=clamp(+a.size||60,10,100);if(a.angle!=null)A.wm.angle=clamp(+a.angle||0,-180,180);if(a.opacity!=null)A.wm.opacity=clamp(+a.opacity||.18,.03,1);if(/^#[0-9a-fA-F]{6}$/.test(a.color||''))A.wm.color=a.color;if(a.tile!=null)A.wm.tile=!!a.tile;});
reg('watermark.clear','拿掉浮水印','無',()=>{A.wm.text='';});
reg('pagenumber.set','設定頁碼','on（true、false）, format（"n"＝1、"nt"＝1 / 5、"p"＝- 1 -）, position（"l" 左、"c" 中、"r" 右）, size（字級 6-36）',a=>{A.pn.on=a.on!==false;if(['n','nt','p'].includes(a.format))A.pn.fmt=a.format;if(['l','c','r'].includes(a.position))A.pn.pos=a.position;if(a.size!=null)A.pn.size=clamp(+a.size||10,6,36);});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);c.run(args&&typeof args==='object'?args:{});}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,40)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){commit();syncForm();}return{ok,fail};}
function act(id,args){try{runCmd(id,args);commit();syncForm();}catch(e){toast(e.message);}}
function summary(){const groups=[];A.items.forEach((it,i)=>{const nm=it.src.type==='pdf'?it.src.name:it.src.name+'（圖片）',g=groups[groups.length-1];if(g&&g.file===nm)g.to=i+1;else groups.push({file:nm,from:i+1,to:i+1});});
  return{totalPages:A.items.length,files:groups,rotated:A.items.map((it,i)=>it.rot?{page:i+1,deg:it.rot}:null).filter(Boolean),selected:A.items.map((it,i)=>A.sel.has(it.id)?i+1:0).filter(Boolean),watermark:A.wm.text||null,pageNumber:A.pn.on};}
async function aiCommand(text){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM('你在操作一個 PDF 整理工具。依使用者的要求，輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。頁碼從 1 開始，是「目前的順序」。注意：刪除或移動之後頁碼會改變，所以要刪多頁時請用一個 pages.delete 一次列出全部頁碼，不要分成多個指令。做不到的事（例如壓縮、轉成 Word、辨識文字、改內文）就不要輸出指令。\n可用指令：\n'+cat,'目前文件：\n'+JSON.stringify(summary())+'\n\n使用者要求：'+text,2000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const r=runBatch(list);if(!r.ok&&!r.fail.length)throw new Error('這件事目前做不到（這個工具不能壓縮、轉檔或改內文）');toast(`AI 完成 ${r.ok} 個動作`+(r.fail.length?`，${r.fail.length} 個沒成功（${r.fail[0]}）`:'')+'。不滿意按復原');}

/* ============ 畫面 ============ */
function refresh(){const g=$('#grid');g.textContent='';$('#count').textContent=A.items.length?`共 ${A.items.length} 頁`:'';$('#welcome').style.display=(!A.items.length&&!A.noWelcome)?'grid':'none';
  A.items.forEach((it,i)=>{const v=viewSize(it),t=el('div','tile'+(A.sel.has(it.id)?' on':''));t.draggable=true;t.dataset.i=i;
    const paper=el('div','paper');const k=Math.min(120/v.w,150/v.h);paper.style.width=Math.max(30,v.w*k)+'px';paper.style.height=Math.max(30,v.h*k)+'px';
    if(it.src.type==='img'){const im=el('img');im.src=it.src.thumb;im.style.transform=`rotate(${it.rot}deg)`;im.draggable=false;paper.append(im);}else paper.append(el('span','pno',String(i+1)));
    const cap=el('div','cap',(it.src.type==='pdf'?`${it.src.name}・原第 ${it.src.idx+1} 頁`:it.src.name));cap.title=cap.textContent;
    const bar=el('div','tbar');const b1=el('button','','↻');b1.title='順時針轉 90°';b1.onclick=e=>{e.stopPropagation();act('pages.rotate',{pages:[i+1],deg:90});};const b2=el('button','','✕');b2.title='刪除這一頁';b2.onclick=e=>{e.stopPropagation();act('pages.delete',{pages:[i+1]});};bar.append(el('span','idx','第 '+(i+1)+' 頁'),b1,b2);
    t.append(paper,cap,bar);
    t.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey){A.sel.has(it.id)?A.sel.delete(it.id):A.sel.add(it.id);}else{A.sel.clear();A.sel.add(it.id);}document.querySelectorAll('.tile').forEach((x,j)=>x.classList.toggle('on',A.sel.has(A.items[j].id)));showPage(i+1);};
    t.ondragstart=e=>e.dataTransfer.setData('text/raby-page',String(i));t.ondragover=e=>{if([...e.dataTransfer.types].includes('text/raby-page')){e.preventDefault();t.classList.add('over');}};t.ondragleave=()=>t.classList.remove('over');
    t.ondrop=e=>{t.classList.remove('over');const f=e.dataTransfer.getData('text/raby-page');if(f==='')return;e.preventDefault();e.stopPropagation();if(+f!==i)act('pages.move',{from:+f+1,to:i+1});};
    g.append(t);});
  schedulePreview();}
let lastBlob=null,lastPage=1;
function showPage(n){lastPage=n;if(prevURL)$('#preview').src=prevURL+'#page='+n+'&toolbar=0&navpanes=0';}
function schedulePreview(){clearTimeout(prevT);const box=$('#prevWrap');if(!A.items.length){$('#preview').removeAttribute('src');box.classList.add('empty');return;}box.classList.remove('empty');
  prevT=setTimeout(async()=>{try{const blob=await buildPDF(A.items,A);lastBlob=blob;if(prevURL)URL.revokeObjectURL(prevURL);prevURL=URL.createObjectURL(blob);$('#preview').src=prevURL+'#page='+Math.min(lastPage,A.items.length)+'&toolbar=0&navpanes=0';$('#size').textContent='檔案大小約 '+(blob.size/1048576).toFixed(blob.size<1048576?2:1)+' MB';}catch(e){toast('預覽失敗：'+e.message);}},500);}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
async function exportPDF(){if(!A.items.length)return toast('還沒有加入任何檔案');try{download(await buildPDF(A.items,A),($('#outName').value.trim()||'raby-pdf')+'-'+stamp()+'.pdf');toast('已匯出');}catch(e){toast('匯出失敗：'+e.message);}}
async function exportSplit(){const n=A.items.length;if(!n)return toast('還沒有加入任何檔案');if(n>40)return toast('超過 40 頁，請先用「只保留」選出要拆的頁面');const nm=$('#outName').value.trim()||'raby-pdf';
  try{for(let i=0;i<n;i++){download(await buildPDF([A.items[i]],{...A,pn:{...A.pn,on:false}}),`${nm}-第${String(i+1).padStart(2,'0')}頁.pdf`);await new Promise(r=>setTimeout(r,350));}toast(`已拆成 ${n} 個檔案（瀏覽器若詢問，請允許下載多個檔案）`);}catch(e){toast('拆分失敗：'+e.message);}}
function syncForm(){$('#wmText').value=A.wm.text;$('#wmSize').value=A.wm.size;$('#wmAngle').value=A.wm.angle;$('#wmOp').value=Math.round(A.wm.opacity*100);$('#wmColor').value=A.wm.color;$('#wmTile').checked=A.wm.tile;$('#pnOn').checked=A.pn.on;$('#pnFmt').value=A.pn.fmt;$('#pnPos').value=A.pn.pos;$('#imgSize').value=A.img;}
(function init(){
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const pick=()=>$('#fIn').click();$('#bAdd').onclick=pick;$('#wOpen').onclick=pick;$('#fIn').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
  $('#bExport').onclick=exportPDF;$('#bSplit').onclick=exportSplit;$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bAI').onclick=openAI;$('#aiOk').onclick=saveAI;
  $('#bClear').onclick=()=>{if(!A.items.length)return;A.items=[];A.sel.clear();A.noWelcome=false;commit();};
  const rng=()=>$('#range').value.trim();$('#bKeep').onclick=()=>rng()?act('pages.keep',{pages:rng()}):toast('先填頁碼，例如 1-3,5');$('#bDel').onclick=()=>rng()?act('pages.delete',{pages:rng()}):toast('先填頁碼，例如 1-3,5');
  $('#bRotAll').onclick=()=>act('pages.rotate',{pages:A.sel.size?'selected':'all',deg:90});$('#bRev').onclick=()=>act('pages.reverse',{});
  let t=0;const later=fn=>()=>{fn();refresh();clearTimeout(t);t=setTimeout(()=>{hist=hist.slice(0,hi+1);hist.push(snap());hi=hist.length-1;},600);};
  $('#wmText').oninput=later(()=>A.wm.text=$('#wmText').value);$('#wmSize').oninput=later(()=>A.wm.size=+$('#wmSize').value);$('#wmAngle').oninput=later(()=>A.wm.angle=+$('#wmAngle').value);$('#wmOp').oninput=later(()=>A.wm.opacity=$('#wmOp').value/100);$('#wmColor').oninput=later(()=>A.wm.color=$('#wmColor').value);$('#wmTile').onchange=later(()=>A.wm.tile=$('#wmTile').checked);
  [['機密','#cc2222'],['樣本','#888888'],['僅供內部使用','#888888'],['草稿','#888888']].forEach(([w,c])=>{const b=el('button','',w);b.onclick=()=>act('watermark.set',{text:w,color:c});$('#wmQuick').append(b);});$('#wmQuick').append(Object.assign(el('button','','拿掉'),{onclick:()=>act('watermark.clear',{})}));
  $('#pnOn').onchange=later(()=>A.pn.on=$('#pnOn').checked);$('#pnFmt').onchange=later(()=>A.pn.fmt=$('#pnFmt').value);$('#pnPos').onchange=later(()=>A.pn.pos=$('#pnPos').value);$('#imgSize').onchange=later(()=>A.img=$('#imgSize').value);
  const go=()=>{const v=$('#aiCmd').value.trim();if(!v)return toast('先打你想怎麼整理');if(!A.items.length)return toast('請先加入 PDF');aiRun($('#aiCmdGo'),async()=>{await aiCommand(v);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();addFiles([...e.dataTransfer.files]);}});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='checkbox'&&ae.type!=='range')return;if(document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(mod&&k==='y'){e.preventDefault();redo();}else if(mod&&k==='a'){e.preventDefault();A.items.forEach(i=>A.sel.add(i.id));refresh();}
    else if((e.key==='Delete'||e.key==='Backspace')&&A.sel.size){e.preventDefault();act('pages.delete',{pages:'selected'});}});
  window.RABY_BTNKEYS=[['#bAdd','Ctrl+Shift+I','ctrl+shift+i'],['#bAdd','Ctrl+O','ctrl+o'],['#bExport','Ctrl+S','ctrl+s'],['#bExport','Ctrl+Shift+S','ctrl+shift+s'],['#bSplit','Shift+S','shift+s'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bKeep','K','k'],['#bDel','Ctrl+Shift+D','ctrl+shift+d'],['#bRotAll','Ctrl+Shift+＋','ctrl+shift+='],['#bRotAll','Ctrl+Shift+＋','ctrl+shift++'],['#aiCmdGo','/']];
  window.RABY_KEYS=[['Ctrl+O／Ctrl+Shift+I','開啟／插入 PDF 或圖片'],['Ctrl+S／Ctrl+Shift+S','存成 PDF（匯出）'],['Ctrl+Shift+＋','頁面順時針轉 90 度（有選取就轉選取的，沒選就全部）'],['Ctrl+Shift+D／Delete','刪掉選取的頁面'],['Ctrl+A','全選頁面'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['Shift+S','拆成單頁（我們自己定的）'],['K','只保留選取的頁（我們自己定的）'],['/','跳到「叫 AI 整理」輸入框（我們獨有）'],['不能一樣的','Ctrl+Shift+－ 逆時針轉、Ctrl+Shift+R 被瀏覽器佔用']];
  syncForm();commit();
})();
window.RABY_IMPORT=f=>addFiles([f]);
window.raby={run:act,batch:runBatch,commands:CMDS,summary};
window.__pdf={A,PDFDoc,buildPDF,addFiles};

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
const auto=rabyAuto('pdf',{save:()=>!A.items.length?null:{data:{items:A.items.map(i=>({fi:i.fi,pi:i.pi,rot:i.rot})),wm:{...A.wm},pn:{...A.pn},img:A.img},files:A.files||[]},
  load:async s=>{A.items=[];A.files=[];A.sel.clear();await addFiles(s.files);const map=new Map(A.items.map(i=>[i.fi+'_'+i.pi,i]));A.items=s.data.items.map(x=>{const b=map.get(x.fi+'_'+x.pi);return b?{...b,id:uid++,rot:x.rot}:null;}).filter(Boolean);
    Object.assign(A.wm,s.data.wm);Object.assign(A.pn,s.data.pn);A.img=s.data.img;A.noWelcome=true;hist=[];hi=-1;syncForm();commit();}});
{const _c=commit;commit=function(){_c();auto.touch();};}
window.__pdf.auto=auto;
/* 裝成電腦上的程式後，在 PDF 檔上點兩下會從這裡進來 */
if('launchQueue' in window)launchQueue.setConsumer(async p=>{if(!p.files||!p.files.length)return;const fs=[];for(const h of p.files){try{fs.push(await h.getFile());}catch(e){}}if(fs.length){A.noWelcome=true;addFiles(fs);}});
