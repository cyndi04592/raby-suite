/* v493 存成 TIFF（印刷、無損；nav.js 自動載入，修圖、向量、調色共用）：
   rabyTiff.save(畫布,{ppi,cmyk,alpha}) → Promise<Blob>。8 位元，ZIP 壓縮＋水平預測（Photoshop CS6、InDesign、Illustrator 都讀得到），一條 64 列，同時壓好幾條所以很快。
   cmyk＝用 rabyColor.cmykPixels 換成印刷四色（透明墊白），alpha＝留透明（只有 RGB）。 */
window.rabyTiff=(function(){
  const zip=async d=>new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  async function save(cv,o={}){const w=cv.width,h=cv.height,x=cv.getContext('2d'),R=64,n=Math.ceil(h/R),cm=!!o.cmyk,parts=new Array(n);let al=!!o.alpha&&!cm;
    if(al){al=false;for(let y=0;y<h&&!al;y+=R){const d=x.getImageData(0,y,w,Math.min(R,h-y)).data;for(let i=3;i<d.length;i+=4)if(d[i]!==255){al=true;break;}}}
    const C=cm||al?4:3,run=new Set();for(let k=0;k<n;k++){const y=k*R,rh=Math.min(R,h-y),d=x.getImageData(0,y,w,rh).data,b=new Uint8Array(w*rh*C);if(!al)for(let i=0;i<d.length;i+=4){const a=d[i+3];if(a!==255){const q=255-a;d[i]=(d[i]*a+255*q)/255;d[i+1]=(d[i+1]*a+255*q)/255;d[i+2]=(d[i+2]*a+255*q)/255;}}
      if(cm)rabyColor.cmykPixels(d,b);else if(al)b.set(d);else for(let i=0,p=0;i<d.length;i+=4){b[p++]=d[i];b[p++]=d[i+1];b[p++]=d[i+2];}
      for(let r=0;r<rh;r++){const a=r*w*C;for(let q=w*C-1;q>=C;q--)b[a+q]-=b[a+q-C];}
      const j=zip(b).then(z=>{parts[k]=z;run.delete(j);});run.add(j);if(run.size>=6)await Promise.race(run);}
    await Promise.all(run);
    const E=[],ppi=Math.max(1,o.ppi||72),X=[];let off=8;const pad=()=>{if(off&1){X.push(new Uint8Array(1));off++;}},put=b=>{pad();const p=off;X.push(b);off+=b.length;return p;},u16=a=>new Uint8Array(new Uint16Array(a).buffer),u32=a=>new Uint8Array(new Uint32Array(a).buffer),O=parts.map(z=>{const p=off;X.push(z);off+=z.length;return p;});
    const add=(t,ty,a)=>{const z=ty===3?2:ty===4?4:1;if(ty===5){E.push([t,5,a.length/2,put(u32(a))]);return;}if(a.length*z<=4)E.push([t,ty,a.length,ty===3?a[0]|(a[1]||0)<<16:a[0]]);else E.push([t,ty,a.length,put(ty===3?u16(a):ty===4?u32(a):new Uint8Array(a))]);};
    add(256,4,[w]);add(257,4,[h]);add(258,3,Array(C).fill(8));add(259,3,[8]);add(262,3,[cm?5:2]);add(273,4,O);add(277,3,[C]);add(278,4,[R]);add(279,4,parts.map(z=>z.length));const r=[Math.round(ppi*10000),10000];add(282,5,r);add(283,5,r);add(284,3,[1]);add(296,3,[2]);add(305,2,[...'RiDEA\0'].map(c=>c.charCodeAt(0)));add(317,3,[2]);if(cm)add(332,3,[1]);if(al)add(338,3,[2]);
    pad();const ifd=off,b=new Uint8Array(6+E.length*12),v=new DataView(b.buffer);v.setUint16(0,E.length,true);E.sort((a,b)=>a[0]-b[0]).forEach((e,i)=>{const p=2+i*12;v.setUint16(p,e[0],true);v.setUint16(p+2,e[1],true);v.setUint32(p+4,e[2],true);v.setUint32(p+8,e[3]>>>0,true);});X.push(b);
    const H=new Uint8Array(8),hv=new DataView(H.buffer);hv.setUint16(0,0x4949);hv.setUint16(2,42,true);hv.setUint32(4,ifd,true);return new Blob([H,...X],{type:'image/tiff'});}
  return{save};
})();
