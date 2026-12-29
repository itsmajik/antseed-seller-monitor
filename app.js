'use strict';
const $=id=>document.getElementById(id);
const fmt=(n,d=0)=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:d});
const usd=n=>n==null?'—':'$'+fmt(n,8);
const short=id=>id.slice(0,7)+'…'+id.slice(-5);
const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
const palette=['#0c9175','#7278e6','#f5b04c','#54bfca','#e78283','#a6b1bd'];
const periods=[...document.querySelectorAll('[data-days]')];
const repo='https://github.com/itsmajik/antseed-seller-monitor';
let id='',days=7,market,marketWhen=0,trust,usage,prices=[],logs,sequence=0,updated=0,timer;
const demoNames=['Claude Sonnet 4.5','GPT-4o','Gemini 2.5 Flash','DeepSeek V3','Qwen 3','Kimi K2'];
function demo(){
  const amounts=[86.54,52.4,32.15,19.7,11.1,7.83];
  const factor=days===1?.18:days===7?1:3.72;
  const models=demoNames.map((name,i)=>({name,volumeUsdc:Math.round(amounts[i]*factor*1e6)}));
  usage={models,totals:{settledVolumeUsdc:models.reduce((s,m)=>s+m.volumeUsdc,0),settlementCount:Math.round(184*factor),
    requestCount:Math.round(14892*factor),inputTokens:22330282*factor,outputTokens:6289441*factor}};
  trust={score:78,trust:{power:{score:48},usage:{score:22},identity:{score:8},freeModels:{score:0},poolStakeAnts:1500}};
  prices=demoNames.map((name,i)=>{const input=[2.5,2,.25,.3,.28,.6][i];
    const rates=[input,input*.1,input*[5,4,8,3,4,4][i]];
    return {name,label:name,rates,benchmarks:rates.map((v,j)=>v*[1.2,.92,1.1,1,1.22,.95][(i+j)%6]),peers:[24,18,16,12,10,7][i]};
  });
}
function el(tag,text='',cls=''){
  const node=document.createElement(tag);node.textContent=text;node.className=cls;return node;
}
function btn(label,fn,cls=''){
  const b=el('button',label,cls);b.onclick=fn;return b;
}
function link(text,url){
  const a=el('a',text,'link');a.href=url;a.target='_blank';a.rel='noopener';return a;
}
function notify(text){
  $('toast').textContent=text;$('toast').hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3500);
}
function modal(title,...content){
  $('title').textContent=title;
  $('body').replaceChildren(...content);
  if(!$('dialog').open)$('dialog').showModal();
}
async function request(url){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)});
  if(!r.ok)throw Error('Antscan HTTP '+r.status);
  return r.json();
}
async function getMarket(force=false){
  if(!force && market && Date.now()-marketWhen<180000)return market;
  const data=await request(marketUrl);
  if(!Array.isArray(data.offerings))throw Error('Marketplace data missing');
  market=data;marketWhen=Date.now();return data;
}
function directory(data){
  const entries=new Map();
  for(const s of [...(data.sellers||[]),...data.offerings]){
    const key=address(s.address||s.sellerAddress);
    if(!key||entries.has(key))continue;
    entries.set(key,String(s.name||s.sellerName||short(key)));
  }
  return [...entries].sort((a,b)=>a[1].localeCompare(b[1]));
}
async function choose(){
  const input=el('input');input.placeholder='Seller name or 0x address';input.type='search';input.autocomplete='off';
  const info=el('p','Loading sellers from Antscan…');
  const results=el('div','','results');
  let people=[];
  function render(){
    const q=input.value.trim().toLowerCase();
    const matches=address(q)?[[address(q),people.find(([a])=>a===address(q))?.[1]||'Look up address']]:
      people.filter(([a,n])=>n.toLowerCase().includes(q)||a.includes(q));
    results.replaceChildren(...matches.slice(0,60).map(([a,n])=>{
      const b=btn('',()=>{$('dialog').close();switchSeller(a)});
      b.append(el('b',n),el('code',short(a)));b.title=a;return b;
    }));
    info.textContent=matches.length?'Select a seller and verify the address. Names can repeat.':'No matches. Try the full public address.';
  }
  input.oninput=render;
  input.onkeydown=e=>{if(e.key==='Enter'&&results.children.length===1)results.firstChild.click()};
  modal('Find a seller',input,info,results);input.focus();
  try{people=directory(await getMarket());render()}
  catch{info.textContent='Marketplace unavailable. Paste a public address to load its stats.'}
}
function switchSeller(key){
  if(id!==key){
    logs=null;prices=[];trust=null;usage=null;
    $('metrics').hidden=Boolean(key);
    $('seller').textContent=key?short(key):'Seller overview';
    $('visibility').textContent='Checking';
    $('identifier').textContent='';
    $('avatar').textContent='…';
    $('share').hidden=true;
    $('query').value=''}
  id=key;
  if(location.protocol!=='file:')history.replaceState(null,'',location.pathname+(id?'#'+id:''));
  sync();
}
async function sync(force=false){
  const run=++sequence;
  if(!id){demo();draw();return}
  const end=Math.floor(Date.now()/1000);
  $('banner').textContent='Checking public Antscan records…';
  $('refreshBtn').disabled=true;
  const [book,score,volume]=await Promise.allSettled([getMarket(force),
    request('https://antscan.co/api/trust/'+id),
    request('https://antscan.co/api/sellers/'+id+'/model-usage?from='+(end-days*86400)+'&to='+end)]);
  if(run!==sequence)return;
  trust=score.value;usage=volume.value?.totals?volume.value:null;
  updated=Date.now();
  const status=listing(book.value,id);
  prices=compare(status.offers,book.value?.offerings||[]);
  draw(status);
}
function draw(status){
  $('metrics').hidden=false;
  $('refreshBtn').disabled=false;
  const name=!id?'Northstar AI':trust?.name||status.offers[0]?.sellerName||short(id);
  const title=String(name);
  $('seller').textContent=title;
  $('avatar').textContent=title.slice(0,1).toUpperCase();
  $('visibility').textContent=id?status.state:'Demo';
  $('visibility').className=id&&status.state!=='Listed'?'warn':'';
  const agent=trust?.agentId??trust?.trust?.agentId;
  $('identifier').textContent=id?short(id)+(agent?'  ·  Agent #'+agent:''):'Sample seller · Fictional data';
  $('identifier').title=id;
  $('share').hidden=!id;
  $('updated').textContent=id?'Checked '+new Date(updated).toLocaleTimeString('en-US')+' · Auto every 5 min':'Explore the demo or find a live seller';
  const warnings=[];
  if(id){
    if(status.state==='Unknown')warnings.push('Listing unknown. The collector may be stale, incomplete or unavailable.');
    if(status.state==='Not listed')warnings.push('No offers in the latest marketplace snapshot. This alone cannot confirm downtime.');
    if(!status.complete && status.offers.length)warnings.push('Partial catalog. Seller and competitor counts may be incomplete.');
    if(!usage)warnings.push('Settlement data unavailable.');
    if(!trust)warnings.push('Trust details unavailable.');
  }
  $('banner').textContent=warnings.join(' ');
  periods.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.days)===days));
  const totals=usage?.totals;
  const raw=numberOf(totals?.settledVolumeUsdc);
  $('volume').textContent=raw==null?'—':fmt(raw/1e6,6);
  $('settlements').textContent='USDC · '+fmt(totals?.settlementCount)+' settlements';
  $('requests').textContent=fmt(totals?.requestCount);
  $('tokens').textContent=totals?compact.format(+totals.inputTokens||0)+' in / '+compact.format(+totals.outputTokens||0)+' out':'No token data';
  $('models').textContent=id&&status.state==='Unknown'&&!prices.length?'—':new Set(prices.map(p=>p.name)).size;
  const seen=Math.max(0,...(status?.offers||[]).map(o=>+o.lastSeenAtMs||0));
  $('seen').textContent=!id?'Sample offers':seen?'Seen '+Math.max(0,Math.floor((Date.now()-seen)/60000))+' min ago':'No recent observation';
  $('trust').textContent=fmt(trust?.score??trust?.trust?.score,2);
  $('trust').append(el('small',' / 100'));
  renderSplit();renderHealth();renderTable();
}
function renderSplit(){
  const models=(usage?.models||[]).map(m=>({name:m.name||m.serviceId?.slice(0,10)||'Unknown',n:+m.volumeUsdc})).filter(m=>m.n>0).sort((a,b)=>b.n-a.n);
  const sum=models.reduce((s,m)=>s+m.n,0);
  $('shareCount').textContent=usage?models.length:'—';
  $('legend').replaceChildren();
  const parts=models.slice(0,5);
  if(models.length>5)parts.push({name:'Other',n:models.slice(5).reduce((s,m)=>s+m.n,0)});
  let offset=0;
  const paint=[];
  parts.forEach(({name,n},i)=>{
    const pct=n*100/sum;
    paint.push(palette[i]+' '+offset+'% '+(offset+pct)+'%');
    offset+=pct;
    const row=el('div','','key');
    const dot=el('i');dot.style.background=palette[i];
    const label=el('span',name);label.title=name;
    row.append(dot,label,el('b',fmt(n/1e6,6)));$('legend').append(row);
  });
  $('ring').style.background=sum?'conic-gradient('+paint.join(',')+')':'#e5edea';
  if(!sum)$('legend').textContent=usage?'No attributed volume in this period.':'Settlement records unavailable.';
  const remainder=Number(usage?.totals?.settledVolumeUsdc)-sum;
  $('allocationNote').textContent=remainder?'Attributed volume differs from settlements by '+fmt(Math.abs(remainder)/1e6,6)+' USDC.':'';
}
function renderHealth(){
  const box=$('health');box.replaceChildren();
  if(id&&!logs){
    box.append(el('b','Errors are private to your seller.'),el('p','Open a local JSON export to see failed requests, HTTP status codes and latency. Logs stay in this tab.'),btn('Choose log file',importLogs,'secondary'));
    return;
  }
  const cutoff=Date.now()-days*86400000;
  const filtered=logs?.requests.filter(r=>r.time>=cutoff&&r.time<=Date.now());
  const total=id?filtered.length:Math.round(usage.totals.requestCount*1.018);
  const bad=id?filtered.filter(r=>r.failed).length:Math.round(total*.018);
  const latency=id?median(filtered.map(r=>r.latency)):943;
  const detail=el('div','','line');
  detail.append(el('strong',total?fmt(100*(total-bad)/total,2)+'%':'—'),el('span','success rate'));
  const bar=el('div','','healthbar');
  const ok=el('i');ok.style.width=(total?(total-bad)*100/total:0)+'%';bar.append(ok);
  if(!total)bar.classList.add('empty');
  const counts=el('div','','counts');
  for(const [key,value] of [['Requests',fmt(total)],['Failed',fmt(bad)],['Median latency',latency?fmt(latency,1)+' ms':'—']]){
    const cell=el('div');cell.append(el('span',key),el('b',value));counts.append(cell);
  }
  box.append(detail,bar,counts);
  if(logs){
    const failures={};
    for(const r of filtered.filter(r=>r.failed))failures[r.status||'Other']=(failures[r.status||'Other']||0)+1;
    const text=Object.entries(failures).map(([k,v])=>'HTTP '+k+' × '+v).join(' · ');
    box.append(el('p',(text?text+' · ':'')+'Local files only'+(logs.more?' · Export has a cursor':'')+(logs.skipped?' · Skipped '+logs.skipped:'')),
      btn('Clear local data',()=>{logs=null;renderHealth()},'link'));
  }else box.append(el('p','Example requests · Import logs after selecting a seller.'));
}
function importLogs(){
  const file=el('input');file.type='file';file.multiple=true;file.accept='.json,application/json';
  const note=el('p','Only selected files count. For older requests, export more pages with --cursor and select them together. Use files from this seller only.');
  file.onchange=async()=>{
    try{
      const pages=[...file.files],owner=id;if(!pages.length)return;
      if(pages.reduce((n,f)=>n+f.size,0)>12*1024*1024)throw Error('Choose files under 12 MiB combined.');
      const raw=await Promise.all(pages.map(async item=>JSON.parse(await item.text())));
      if(owner!==id || !$('dialog').open)return;
      logs=mergeLogs(raw);renderHealth();$('dialog').close();notify('Local log loaded');
    }catch(e){note.textContent=e instanceof SyntaxError?'Invalid JSON file.':e.message}
  };
  if(!id){modal('Import request logs',el('p','Select your seller first. Imported data stays in memory and clears when you switch sellers or reload.'),btn('Find seller',choose,'primary'));return}
  modal('Import request logs',el('p','On the machine running Antseed, export one page as the seller user. Transfer the file privately to this device.'),el('pre','antseed seller logs --since 720h --limit 200 --json > requests.json'),note,file);
}
function filteredPrices(){
  const q=$('query').value.toLowerCase().trim();
  return prices.filter(p=>(p.label+' '+p.name).toLowerCase().includes(q));
}
function renderTable(){
  const filtered=filteredPrices(),index=+$('compare').value;
  $('rows').replaceChildren();
  for(const p of filtered){
    const tr=el('tr');
    const label=el('td',p.label);label.title=p.name;
    const base=p.benchmarks[index],rate=p.rates[index];
    const diff=base&&rate!=null?100*(rate/base-1):null;
    const value=diff==null?'—':(diff>0?'+':'')+fmt(diff,1)+'%';
    const td=el('td');td.append(el('span',value,diff==null?'':diff<0?'lower':diff>0?'higher':''));
    if(base)td.append(el('small',' vs '+usd(base)));
    tr.append(label,...p.rates.map(n=>el('td',usd(n))),el('td',fmt(p.peers)),td);
    $('rows').append(tr);
  }
  $('pricingNote').textContent=filtered.length?'Median of positive rates per competing seller for the same model ID. Counts include sellers with free offers. Prices reflect the latest listing.':prices.length?'No matching models.':'No pricing records available.';
  $('csv').disabled=!filtered.length;
}
$('csv').onclick=()=>{
  function quote(v){
    const text=String(v??'');
    return '"'+(/^[\s]*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
  }
  const lines=filteredPrices().map(p=>[p.name,...p.rates,...p.benchmarks,p.peers].map(quote).join(','));
  lines.unshift('model,input,cached,output,median_input,median_cached,median_output,other_sellers');
  const a=el('a');a.download='pricing-'+(id||'demo')+'.csv';
  a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('trustLink').onclick=()=>{
  const data=trust?.trust;
  if(!data){modal('Trust score',el('p','No trust breakdown available.'));return}
  const children=[];
  for(const [label,key] of [['Staking power','power'],['Recognized usage','usage'],['Verified identity','identity'],['Free models','freeModels']]){
    const row=el('div','','row');
    const item=data[key];
    row.append(el('span',label),el('b',fmt(typeof item==='number'?item:item?.score,2)));
    children.push(row);
  }
  modal('Trust score',el('p',id?'Antscan estimate. Buyers calculate their own score. Missing components are shown as dashes.':'Demo breakdown for a fictional seller.'),...children,
    el('p','Verification and wash-trading rules can affect the final score.'),
    link('Antseed reputation guide ↗','https://antseed.com/docs/reputation/'));
};
$('alerts').onclick=()=>modal('Telegram alerts',
  el('p','This page does not store bot tokens or run in the background. For listing changes, run the optional watcher on a trusted computer that stays online.'),
  el('pre','node watch.mjs '+(id||'0xYOUR_SELLER_ADDRESS')),
  el('p','Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID privately on that computer. The watcher checks Antscan for a missing listing and recovery.'),
  link('Watcher setup & limits ↗',repo+'#telegram-listing-alerts'),
  el('p','For upstream errors, low credit or failed model checks, use the Alerts panel in your private Antseed dashboard.'),
  link('Native Antseed alerts ↗','https://antseed.com/docs/provide/monitoring/'));
$('help').onclick=()=>modal('Reading the monitor',
  el('p','Listed means that Antscan recently observed a public offer. It does not confirm that a model can answer. A stale or incomplete feed can leave the state unknown.'),
  el('p','Period buttons change indexed settlement volume, attributed requests and imported logs. Volume is gross USDC before fees and supplier costs. Completed payments may arrive later than requests.'),
  el('p','Listing, pricing and trust describe the current snapshot. The monitor refreshes every five minutes while visible. Local log imports are static and never included in links.'),
  link('Antscan data source ↗','https://antscan.co/api-docs'));
$('share').onclick=async()=>{
  const url=location.href.split('#')[0]+'#'+id;
  try{await navigator.clipboard.writeText(url);notify('Seller link copied')}
  catch{modal('Copy seller link',el('pre',url))}
};
$('choose').onclick=choose;
$('import').onclick=importLogs;
$('refreshBtn').onclick=()=>id?sync(true):choose();
$('sample').onclick=()=>switchSeller('');
$('query').oninput=renderTable;
$('compare').onchange=renderTable;
periods.forEach(b=>b.onclick=()=>{days=+b.dataset.days;sync()});
window.addEventListener('hashchange',()=>switchSeller(address(location.hash.slice(1))));
setInterval(()=>{if(id&&!document.hidden&&!$('refreshBtn').disabled)sync(true)},300000);
document.addEventListener('visibilitychange',()=>{
  if(id&&!document.hidden&&Date.now()-updated>300000&&!$('refreshBtn').disabled)sync(true);
});
for(let i=0;i<28;i++){
  const line=document.createElementNS('http://www.w3.org/2000/svg','path');
  line.setAttribute('d','M '+(i*5-15)+' 160 Q '+(65+i*4)+' 110 '+(60+i*4)+' 80 T '+(185+i*3)+' '+(i*3-20));
  $('pattern').append(line);
}
switchSeller(address(location.hash.slice(1)));
