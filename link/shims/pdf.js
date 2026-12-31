import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
globalThis.pdfjsWorker=worker;
/** Draws each page, because this page cannot open a PDF on its own. */
export async function pages(bytes,max=30){
 const doc=await getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise,out=[];
 for(let n=1;n<=Math.min(max,doc.numPages);n++){const p=await doc.getPage(n),v=p.getViewport({scale:1.8}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;out.push({url:c.toDataURL('image/png'),text:(await p.getTextContent()).items.map(i=>i.str).join(' ')})}
 return out;
}
