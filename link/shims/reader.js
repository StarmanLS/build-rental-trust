import reader from 'tesseract-browser';
const {createWorker:make,OEM}=reader;
export {OEM};
const at=f=>new URL(f,document.baseURI).href;
/** Slips are read in this browser. When that cannot work, nothing is guessed and the slip waits for a person. */
export async function createWorker(){
 const nothing={data:{text:'',confidence:0}};
 try{
  let stop;const blocked=new Promise((_,no)=>{stop=no});blocked.catch(()=>{});
  const w=await Promise.race([blocked,make('eng',OEM.LSTM_ONLY,{langPath:at('.').replace(/\/$/,''),errorHandler:e=>stop(Error(String(e?.message||e||'The reader could not start'))),workerPath:at('reader-worker.js'),corePath:at('reader-core.js'),workerBlobURL:false,cacheMethod:'none',gzip:true}),new Promise((_,no)=>setTimeout(()=>no(Error('The reader took too long')),25000))]);
  return {recognize:async png=>w.recognize(new Blob([png],{type:'image/png'})).catch(()=>nothing),terminate:()=>w.terminate()};
 }catch(e){console.warn('Slip reader not available',e);return {recognize:async()=>nothing,terminate:async()=>{}}}
}
