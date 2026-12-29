// Standalone Node.js 20+ process. No Telegram credentials belong in the site.
import metrics from './metrics.js';
import { pathToFileURL } from 'node:url';
const {listing,address,marketUrl}=metrics;

// Require two distinct, complete marketplace polls for absence.
export function transition(previous, snapshot) {
  const {poll,state}=snapshot;
  if(state==='Unknown'||!Number.isFinite(poll)||poll<=previous.poll)return previous;
  const misses=state==='Listed'?0:previous.misses+1;
  return {poll,misses,down:misses>=2 || (previous.down&&misses>0)};
}
async function main(){
  const seller=address(process.argv[2]);
  const {TELEGRAM_BOT_TOKEN:token,TELEGRAM_CHAT_ID:chat}=process.env;
  const once=process.argv.includes('--once');
  if(!seller || (!once&&(!token||!chat))){
    console.error('Supply a public seller address and Telegram environment variables, or use --once without credentials.');
    process.exitCode=1;return;
  }
  let previous={poll:0,misses:0,down:false};
  async function check(){
    const res=await fetch(marketUrl,{signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw Error();
    const snapshot=listing(await res.json(),seller);
    console.log(new Date().toISOString(),snapshot.state,'offers',snapshot.offers.length);
    if(once)return;
    const next=transition(previous,snapshot);
    if(next.down!==previous.down){
      const text=(next.down?'Listing absent in two Antscan snapshots':'Listing visible again')+
        '\nhttps://itsmajik.github.io/antseed-seller-monitor/#'+seller;
      const response=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{
        method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({chat_id:chat,text,link_preview_options:{is_disabled:true}}),
        signal:AbortSignal.timeout(15000)
      });
      if(!response.ok || !(await response.json()).ok)throw Error();
    }
    previous=next;
  }
  do {
    try{await check()}catch{
      console.error('Fetch or delivery failed. Check connectivity and configuration.');
      if(once)process.exitCode=1;
    }
    if(!once)await new Promise(resolve=>setTimeout(resolve,300000));
  }while(!once);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await main();
