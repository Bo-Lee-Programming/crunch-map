// Rasterize app/icon.svg's shapes to PNG with no dependencies.
const zlib = require("zlib"), fs = require("fs"), path = require("path");
function crc32(b){let c,r=~0;for(const x of b){c=(r^x)&255;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;r=(r>>>8)^c;}return ~r>>>0;}
function chunk(t,d){const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc32(td));return Buffer.concat([l,td,c]);}
const inR=(u,v,x,y,w,h,r)=>{if(u<x||u>x+w||v<y||v>y+h)return false;r=r||0;if(!r)return true;const cx=Math.min(Math.max(u,x+r),x+w-r),cy=Math.min(Math.max(v,y+r),y+h-r);return (u-cx)**2+(v-cy)**2<=r*r;};
const PAPER=[242,236,223,255],INK=[28,34,56,255];
function color(u,v,full){
  if(!full && !inR(u,v,0,0,64,64,12)) return [0,0,0,0];
  if(!full && !inR(u,v,4,4,56,56,8)) return INK;
  if(inR(u,v,8,52,48,3)) return INK;
  if(inR(u,v,30,14,8,38)) return [229,48,111,255];
  if(inR(u,v,40,26,8,26)) return [236,138,58,255];
  if(inR(u,v,20,30,8,22)) return [243,194,78,255];
  if(inR(u,v,10,38,8,14)) return [246,231,166,255];
  return PAPER;
}
function png(size,file,full){const raw=Buffer.alloc((size*4+1)*size),S=4;
  for(let y=0;y<size;y++){raw[y*(size*4+1)]=0;for(let x=0;x<size;x++){const a=[0,0,0,0];
    for(let sy=0;sy<S;sy++)for(let sx=0;sx<S;sx++){const c=color((x+(sx+.5)/S)/size*64,(y+(sy+.5)/S)/size*64,full);for(let k=0;k<4;k++)a[k]+=c[k];}
    const o=y*(size*4+1)+1+x*4;for(let k=0;k<4;k++)raw[o+k]=Math.round(a[k]/(S*S));}}
  const h=Buffer.alloc(13);h.writeUInt32BE(size,0);h.writeUInt32BE(size,4);h[8]=8;h[9]=6;
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",h),chunk("IDAT",zlib.deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]));}
const out=path.join(__dirname,"..","app");png(192,path.join(out,"icon-192.png"),false);png(512,path.join(out,"icon-512.png"),true);console.log("ok");
