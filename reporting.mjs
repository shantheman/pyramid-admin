import {AD_SPEND_SORT_KEYS} from './ad_spend_utils.mjs?v=ads-coverage-20261208';

const ROUTES = new Map([
 ['metrics','top-metrics'], ['funnel','funnel'], ['ads','ad-spend'], ['pnl','pnl'], ['reviews','reviews'],
]);
const TABS = new Map([...ROUTES].map(([tab,route])=>[route,tab]));
const PLATFORMS = ['all','ios','android'];
// The first entry is the default. Only non-default filters appear in the link.
const HASH_FILTERS = [
 ['period','period',['30d','7d','yesterday','today','all','custom']],
 ['adsPlatform','platform',PLATFORMS],
 ['adsNetwork','network',['all','google','meta']],
 ['adsPaused','paused',[false,true]],
 ['sort','sort',['spend',...AD_SPEND_SORT_KEYS.filter(key=>key!=='spend')]],
 ['direction','direction',['desc','asc']],
 ['funnelPlatform','funnel-platform',PLATFORMS],
 ['includeTests','test',[false,true]],
 ['reviewStore','store',['all','google_play','apple_app_store']],
 ['reviewRating','rating',['all','1','2','3','4','5']],
 ['reviewReply','reply',['all','replied','unreplied']],
];
const parameterValue = value => typeof value==='boolean'?(value?'1':'0'):value;
const dateValue = day => {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day??'')||day.startsWith('0000'))return null;
 const date=new Date(day+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day?day:null;
};

export function hasAdminRoute(hash) {
 const route=hash.replace(/^#/,'').split('?',1)[0];
 return TABS.has(route)||ROUTES.has(route);
}

export function readAdminHash(hash) {
 const [route,query]=hash.replace(/^#/,'').split('?',2);
 const tab=TABS.get(route)??(ROUTES.has(route)?route:null);
 const params=new URLSearchParams(tab?query:undefined);
 const state={tab:tab??'metrics'};
 for(const [key,param,values] of HASH_FILTERS){
  const value=params.get(param);
  state[key]=values.find(v=>parameterValue(v)===value)??values[0];
 }
 if(state.period==='custom'){
  const from=dateValue(params.get('from')),through=dateValue(params.get('through'));
  if(from&&through&&from<=through&&Date.parse(through)-Date.parse(from)<=366*86400000){
   state.from=from;
   state.through=through;
  }else state.period='30d';
 }
 return state;
}

export function adminHash(state) {
 const route=ROUTES.get(state.tab)??ROUTES.get('metrics');
 const params=new URLSearchParams();
 for(const [key,param,values] of HASH_FILTERS){
  const value=state[key];
  if(values.includes(value)&&value!==values[0])params.set(param,parameterValue(value));
 }
 if(state.period==='custom'){
  for(const key of ['from','through']){
   const day=dateValue(state[key]);
   if(day)params.set(key,day);
  }
 }
 const query=params.toString();
 return '#'+route+(query?'?'+query:'');
}

export function easternDay(now=new Date()) {return new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
export function range(period='30d',now=new Date(),start='2026-11-24') {
 const through=easternDay(now), d=new Date(through+'T12:00:00Z');
 const shift=n=>new Date(d.getTime()-n*86400000).toISOString().slice(0,10);
 return period==='yesterday'?{from:shift(1),through:shift(1)}:{from:period==='all'?start:period==='today'?through:[start,shift(period==='7d'?6:29)].sort().at(-1),through};
}
export const inRange=(r,from,through)=>r.day>=from&&r.day<=through;
export const money=v=>v==null||!Number.isFinite(v)?'N/A':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v/1e6);
export const count=v=>v==null?'N/A':Number(v).toLocaleString('en-US',{maximumFractionDigits:0});
// Testing devices, by the Genesis rule of a fixed cutoff: a device first seen
// before the public launch is a testing device. The collector marks each
// PostHog row; a row from before the mark existed predates launch too.
export const isTest=r=>r.test!==false;
export const withTests=include=>include?null:r=>!isTest(r);
// How many testing devices the funnel source knows of, over all dates.
export function testDevices(source) {
 if(!source?.records||source.status!=='ok')return null;
 return source.records.filter(isTest).reduce((sum,r)=>sum+(Number(r.installed)||0),0);
}
// `keep` narrows the rows that are summed (PostHog sources only: store
// reports carry no test mark and must not be passed one).
export function sourceTotal(source,key,from,through,keep=null) {
 // A successful lookup does not cover dates before/after the provider's report.
 if(!source?.records||source.status!=='ok'||!source.from_day||!source.through_day||from<source.from_day||through>source.through_day)return null;
 if(source.coverage_days){for(let day=new Date(from+'T12:00:00Z');day.toISOString().slice(0,10)<=through;day.setUTCDate(day.getUTCDate()+1)){if(!source.coverage_days.includes(day.toISOString().slice(0,10)))return null;}}
 const rows=source.records.filter(r=>inRange(r,from,through)&&(!keep||keep(r)));
 if(rows.some(r=>r[key]==null))return null;
 return rows.reduce((sum,r)=>sum+Number(r[key]),0);
}
// Report the complete accounting total when available. The Top Metrics card
// can show a labelled subtotal from current networks while accounting waits.
export function advertisingSpend(source,from,through) {
 const value=sourceTotal(source,'spend_micros',from,through);
 if(value!==null)return {value,partial:false,note:'Pyramid campaigns only'};
 if(!source?.records||!source.from_day||from<source.from_day)return {value:null,partial:false,note:source?.gap||'Advertising reports unavailable for these dates'};
 const networks=source.networks??[];
 const coverage=networks.flatMap(n=>(n.coverage??[n]).map(c=>({...c,network:n.network})));
 const amounts=coverage.filter(c=>c.status==='ok'&&c.through_day>=from).map(c=>{
  const last=through<c.through_day?through:c.through_day;
  const records=source.records.filter(r=>r.network===c.network&&(!c.campaign_id||r.campaign_id===c.campaign_id));
  return sourceTotal({status:'ok',from_day:source.from_day,through_day:last,records},'spend_micros',from,last);
 }).filter(amount=>amount!==null);
 const label=c=>[c.network==='google'?'Google Ads':'Meta',c.platform].filter(Boolean).join(' ');
 const gaps=networks.filter(n=>n.status!=='ok').flatMap(n=>n.gap?[n.gap]:[label(n)+' unavailable']);
 gaps.push(...coverage.filter(c=>c.status==='ok'&&c.through_day<through).map(c=>label(c)+' reported through '+c.through_day));
 return {value:amounts.length?amounts.reduce((a,b)=>a+b,0):null,partial:amounts.length>0,note:(amounts.length?'* Reported spend subtotal. ':'')+(gaps.join(' · ')||source.gap||'Advertising reports unavailable for these dates')};
}
// Store activity is visible through Apple's latest published sales day, while
// P&L still requires complete coverage of the selected period.
export function appleReportedSales(source,from,through) {
 const missing={sales:null,proceeds:null,orders:null,excluded:null,note:'Apple sales report pending for these dates'};
 if(source?.status!=='ok'||source.basis!=='sales-and-trends-summary')return missing;
 const days=(source.coverage_days??[]).filter(day=>day>=from&&day<=through);
 const covered=new Set(days);
 const rows=source.records.filter(r=>covered.has(r.day));
 if(!days.length||rows.length!==days.length)return missing;
 const total=key=>rows.some(r=>r[key]==null)?null:rows.reduce((sum,r)=>sum+Number(r[key]),0);
 const last=days.reduce((a,b)=>a>b?a:b);
 const expected=(Date.parse(through)-Date.parse(from))/86400000+1;
 const note=days.length===expected?'Pacific sales dates':`Reported through ${last} (Pacific) · ${days.length} of ${expected} days`;
 return {sales:total('reported_gross_micros'),proceeds:total('reported_net_micros'),
  orders:total('reported_orders'),excluded:total('excluded_owner_orders'),note};
}
export function pnl(sources,from,through){
 const playSales=sourceTotal(sources.google_sales,'gross_micros',from,through), playOrders=sourceTotal(sources.google_sales,'orders',from,through), playSalesExTax=sourceTotal(sources.google_sales,'sales_ex_tax_micros',from,through), playTax=sourceTotal(sources.google_sales,'tax_micros',from,through), play=sourceTotal(sources.google_earnings,'gross_micros',from,through), apple=sourceTotal(sources.apple_sales,'gross_micros',from,through);
 const playNet=sourceTotal(sources.google_earnings,'net_micros',from,through), appleNet=sourceTotal(sources.apple_sales,'net_micros',from,through);
 const admob=sourceTotal(sources.admob,'net_micros',from,through), spend=sourceTotal(sources.ads,'spend_micros',from,through);
 const sum=xs=>xs.some(x=>x==null)?null:xs.reduce((a,b)=>a+b,0);
 const gross=sum([play,apple]),netIap=sum([playNet,appleNet]),fees=gross==null||netIap==null?null:gross-netIap;
 return {playSales,playOrders,playSalesExTax,playTax,play,apple,playNet,appleNet,admob,spend,gross,fees,netIap,income:sum([netIap,admob,spend==null?null:-spend])};
}
// Operational profit can use provisional Google sales while monthly proceeds
// are pending. Verified Dec 11, 2026 against a Pyramid Play order: $4.99 item,
// $4.24 estimated developer revenue (15% fee, rounded). This remains a proxy:
// monthly Pacific proceeds take priority over UTC sales minus estimated fees.
export const PLAY_ESTIMATED_FEE_RATE=.15;
export function profitDaily(sources,from,through){
 const days=[];
 for(let d=new Date(from+'T12:00:00Z');d.toISOString().slice(0,10)<=through;d.setUTCDate(d.getUTCDate()+1)){
  const day=d.toISOString().slice(0,10),p=pnl(sources,day,day);
  const provisional=p.playNet===null&&p.playSalesExTax!==null;
  const play=provisional?Math.round(p.playSalesExTax*(1-PLAY_ESTIMATED_FEE_RATE)):p.playNet;
  const complete=[play,p.appleNet,p.admob,p.spend].every(v=>v!==null);
  days.push({day,value:complete?play+p.appleNet+p.admob-p.spend:null,estimated:complete&&provisional,
   note:[`Google Play: ${money(play)}${provisional?` (estimated; ${PLAY_ESTIMATED_FEE_RATE*100}% fee)`:' (reported proceeds)'}`,
    `Apple proceeds: ${money(p.appleNet)}`,`AdMob earnings: ${money(p.admob)}`,`Advertising: ${money(p.spend)}`]});
 }
 return days;
}
// Explain why final proceeds are pending without substituting estimated
// buyer charges (which include taxes and have a different reporting calendar).
export function iapProceedsNote(sources,from,through) {
 const pending=[];
 for(const [key,label] of [['google_earnings','Google Play'],['apple_sales','Apple']]) {
  const s=sources[key];
  if(sourceTotal(s,'net_micros',from,through)!==null)continue;
  if(!s||s.status!=='ok'||!s.from_day||!s.through_day)pending.push(`${label} proceeds report unavailable`);
  else if(through>s.through_day)pending.push(`${label} proceeds reported through ${s.through_day}`);
  else if(from<s.from_day)pending.push(`${label} proceeds reports start ${s.from_day}`);
  else pending.push(`${label} proceeds incomplete for these dates`);
 }
 return pending.length?pending.join(' · ')+'. Full selected period awaits reports.':'After store deductions; buyer charges are shown separately.';
}
// The funnel: devices grouped by the day of their first report, and how many
// of each group have reached each step by now. Steps are listed in the order
// most players meet them; they are not strictly nested (a player can buy
// Patron before floor 45), so "of previous" can exceed 100%.
export const FUNNEL_STEPS=[['installed','Opened the game'],['floor6','Reached floor 6'],['first_boon','Took a deity\u2019s boon'],['floor12','Reached floor 12 \u00b7 first perk'],['returned','Came back on a later day'],['first_ad','Watched a rewarded ad'],['floor25','Reached floor 25 \u00b7 can dedicate'],['dedicated','Dedicated a pyramid'],['floor45','Reached floor 45'],['purchased','Bought Patron of the Gods'],['floor75','Reached floor 75'],['floor100','Reached floor 100'],['floor120','Reached floor 120 \u00b7 the summit']];
// Steps for devices first seen from..through, optionally on one platform.
// Testing devices are left out unless asked for.
// null when the source cannot answer; a day with no new devices is a true zero.
export function funnelSteps(source,from,through,platform='all',includeTests=false) {
 if(!source?.records||source.status!=='ok'||!source.from_day||!source.through_day)return null;
 const rows=source.records.filter(r=>inRange(r,from,through)&&(platform==='all'||r.os===platform)&&(includeTests||!isTest(r)));
 if(rows.some(r=>FUNNEL_STEPS.some(([key])=>!Number.isFinite(Number(r[key])))))return null;
 return FUNNEL_STEPS.map(([key,label])=>({key,label,count:rows.reduce((sum,r)=>sum+Number(r[key]),0)}));
}
export const share=(n,d)=>d?Math.round(n/d*100)+'%':'\u2014';
export function aggregateDaily(source,key,from,through,keep=null) {
 const days=[];for(let d=new Date(from+'T12:00:00Z');d.toISOString().slice(0,10)<=through;d.setUTCDate(d.getUTCDate()+1)){
  const day=d.toISOString().slice(0,10);days.push({day,value:sourceTotal(source,key,day,day,keep)});
 }return days;
}

// Visible report subtotals use only covered days. Accounting's sourceTotal stays
// strict: a delayed vendor report must never silently become complete income.
export function reportedMetric(source,key,from,through,keep=null){
 const daily=aggregateDaily(source,key,from,through,keep);
 const reported=daily.filter(d=>d.value!==null);
 return {daily,value:reported.length?reported.reduce((sum,d)=>sum+d.value,0):null,
  partial:reported.length>0&&reported.length<daily.length,days:reported.length,totalDays:daily.length,
  note:reported.length?`${reported.length} of ${daily.length} selected days reported${reported.length<daily.length?' · through '+reported.at(-1).day:''}`:'No reports for the selected dates yet'};
}
export function adRevenueDaily(source,from,through){
 const revenue=aggregateDaily(source,'net_micros',from,through);
 const impressions=aggregateDaily(source,'impressions',from,through);
 return revenue.map((r,i)=>({day:r.day,revenue:r.value,impressions:impressions[i].value}));
}

// Each activity-day pattern represents disjoint devices, so a device with
// several selected days counts once. Daily totals alone cannot answer this.
export function periodDevices(source,from,through,includeTests=false){
 if(source?.status!=='ok'||!Array.isArray(source.records)||!source.from_day||!source.through_day||from<source.from_day||through>source.through_day)return null;
 let total=0;
 for(const row of source.records){
  if(!Array.isArray(row.days)||!Number.isInteger(row.devices)||row.devices<1||typeof row.test!=='boolean')return null;
  if((includeTests||!row.test)&&row.days.some(day=>day>=from&&day<=through))total+=row.devices;
 }
 return total;
}
export function iapSalesSummary(sources,from,through){
 const google=reportedMetric(sources.google_sales,'sales_ex_tax_micros',from,through);
 const apple=reportedMetric(sources.apple_sales,'gross_micros',from,through);
 const known=[apple,google].filter(r=>r.value!==null);
 return {apple:apple.value,google:google.value,value:known.length?known.reduce((sum,r)=>sum+r.value,0):null,
  partial:known.length>0&&(known.length<2||known.some(r=>r.partial)),
  note:`Google: ${google.note}. Apple: ${apple.note}. Google sales exclude collected tax; Apple's buyer charges can include applicable tax. Recorded owner purchases are excluded from Apple's customer sales. Before store fees; not developer proceeds.`};
}
