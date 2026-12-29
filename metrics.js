'use strict';
// Shared by the dashboard and the optional command-line watcher.
const marketUrl='https://antscan.co/api/marketplace?limit=5000';
function address(value) {
  const clean=String(value??'').trim().toLowerCase();
  return /^(0x)?[a-f0-9]{40}$/.test(clean)?'0x'+clean.replace(/^0x/,''):'';
}
function numberOf(v) {
  return v!=null && v!=='' && Number.isFinite(+v) && +v>=0 ? +v : null;
}
function timestamp(v){
  const n=numberOf(v);
  return n==null ? Date.parse(v) : n<1e11?n*1000:n;
}
function listing(market,id,now=Date.now()){
  const key=address(id);
  const poll=timestamp(market?.collector?.lastPollCompletedAt??market?.updatedAt);
  const invalid=!key || market?.status!=='live' || !Array.isArray(market?.offerings) ||
    !Number.isFinite(poll) || now-poll>35*60000 || poll>now+5*60000 || market.collector?.lastError;
  const offers=(market?.offerings??[]).filter(o=>key && address(o.sellerAddress)===key);
  const total=numberOf(market?.totals?.activeOfferings);
  const complete=total!==null && total>0 && market.offerings?.length>=total;
  const state=invalid?'Unknown':offers.length?'Listed':complete?'Not listed':'Unknown';
  return {state,offers,poll,complete};
}
function median(arr){
  const a=arr.filter(n=>n!==null && n>0).sort((a,b)=>a-b);
  if(!a.length)return null;
  const mid=Math.floor(a.length/2);
  return a.length%2?a[mid]:(a[mid-1]+a[mid])/2;
}
const rateKeys=['inputUsdPerMillion','cachedInputUsdPerMillion','outputUsdPerMillion'];
function compare(offers,all){
  return offers.map(own=>{
    const others=new Map();
    for(const o of all){
      const key=address(o.sellerAddress);
      if(!key || key===address(own.sellerAddress) || o.service!==own.service)continue;
      if(!others.has(key))others.set(key,[]);
      others.get(key).push(o);
    }
    const rates=rateKeys.map(k=>numberOf(own[k]));
    const benchmarks=rateKeys.map(k=>median([...others.values()].map(group=>median(group.map(o=>numberOf(o[k]))))));
    return {name:own.service,label:own.serviceDisplayName||own.service,rates,benchmarks,peers:others.size};
  });
}
function parseLogs(raw){
  const rows=Array.isArray(raw)?raw:[raw?.entries,raw?.items,raw?.logs,raw?.requests,raw?.rows,raw?.data].find(Array.isArray);
  if(!rows)throw Error('Choose a seller logs JSON export or an array of requests.');
  const result=[];
  for(const entry of rows){
    if(!entry || typeof entry!=='object')continue;
    const time=timestamp(entry.at??entry.timestamp??entry.createdAt);
    const status=numberOf(entry.statusCode??entry.status);
    if(!Number.isFinite(time) || time<=0 || time>8640000000000000 || (status===null&&!entry.error))continue;
    result.push({event:entry.id,time,status,failed:Boolean(entry.error)||!status||status>=400,
      name:String(entry.service??entry.model??entry.provider??'Unknown').slice(0,160),latency:numberOf(entry.latencyMs)});
  }
  if(!result.length && rows.length)throw Error('No supported requests. Check timestamps and HTTP status fields.');
  return {requests:result.sort((a,b)=>b.time-a.time),skipped:rows.length-result.length,more:Boolean(raw.next??raw.nextCursor)};
}
function mergeLogs(pages){
  const seen=new Set(),requests=[];
  let skipped=0,more=true;
  for(const page of pages){
    const part=parseLogs(page);
    skipped+=part.skipped;
    more=more&&part.more;
    for(const row of part.requests){
      if(row.event!=null && seen.has(row.event))continue;
      if(row.event!=null)seen.add(row.event);
      requests.push(row);
    }
  }
  return {requests,skipped,more};
}
if(typeof module!=='undefined')module.exports={listing,address,marketUrl,compare,parseLogs,mergeLogs,median};
