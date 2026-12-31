import {Buffer} from 'buffer';
// Photos are redrawn on a canvas, which also drops location and camera details.
async function open(source){
 const head=new TextDecoder().decode(source.subarray(0,5));if(!/^<svg|^<\?xml/.test(head)){const b=await createImageBitmap(new Blob([source]),{imageOrientation:'from-image'});return {b,w:b.width,h:b.height}}
 const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));try{const i=new Image();i.src=url;await i.decode();return {b:i,w:i.naturalWidth,h:i.naturalHeight}}finally{URL.revokeObjectURL(url)}
}
export default function sharp(source){
 let made,size=null,grey=false,type='png',quality=.82;const load=()=>made||=open(source);
 const as=t=>o=>{type=t;if(o?.quality)quality=o.quality/100;return x},x={
  async metadata(){const {w,h}=await load();if(w*h>20e6)throw Error('Too large');return {width:w,height:h}},
  rotate:()=>x,flatten:()=>x,normalise:()=>x,grayscale(){grey=true;return x},resize(a,b,c){size=typeof a==='object'?a:{width:a,height:b,...c};return x},
  webp:as('webp'),jpeg:as('jpeg'),png:as('png'),toFormat:(t,o)=>as(t)(o),
  async toBuffer(){
   const {b,w,h}=await load();if(w*h>20e6)throw Error('Too large');
   let k=size?Math.min(size.width?size.width/w:Infinity,size.height?size.height/h:Infinity):Math.min(1,1600/Math.max(w,h));if(size?.withoutEnlargement)k=Math.min(1,k);
   const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);if(grey)g.filter='grayscale(1)';g.drawImage(b,0,0,c.width,c.height);
   const enc=t=>new Promise(r=>c.toBlob(r,'image/'+t,quality));let out=await enc(type);if(out.type!=='image/'+type)out=await enc('jpeg');return Buffer.from(await out.arrayBuffer());
  }};
 return x;
}
