import {config} from './config.js';
import {reviewsAdmin} from './reviews.js?v=admin-links-20261208';
import {adminHash,hasAdminRoute,readAdminHash,range,money,count,pnl,advertisingSpend,appleReportedSales,iapProceedsNote,sourceTotal,aggregateDaily,funnelSteps,share,withTests,testDevices} from './reporting.mjs?v=admin-links-20261208';
import {pyramidAdRows,adSpendRows,adSpendTotals,adSpendMoney,adSpendCount} from './ad_spend_utils.mjs?v=ads-coverage-20261208';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const titles={metrics:'📊 Top Metrics',funnel:'🔻 Funnel',ads:'📣 Ad Spend',pnl:'🧾 P&L',reviews:'⭐ Reviews'};
let signedIn=false,generation=0,snapshot=null;
let selection=readAdminHash(location.hash);
const pendingViewKey='pyramid-admin-pending-view';
let reviewsPanel=null;
function clearReviews(){reviewsPanel?.clear();reviewsPanel=null;}
const client=supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',storageKey:'pyramid-admin-auth'}});
function dates(){return {from:$('from').value,through:$('through').value};}
function applyDates(){
 const selected=selection.period==='custom'?selection:range(selection.period);
 $('period').value=selection.period;
 $('from').value=selected.from;
 $('through').value=selected.through;
}
function restoreView(hash=location.hash){
 selection=readAdminHash(hash);
 applyDates();
}
function updateView(changes={},push=false){
 Object.assign(selection,changes);
 const hash=adminHash(selection);
 if(location.hash!==hash)history[push?'pushState':'replaceState'](history.state,'',hash);
}
function pendingView(hash){
 // Keep the registered OAuth callback URL exact. Only the validated view is
 // stored in this tab while Google redirects back to Pyramid.
 try{
  if(hash)sessionStorage.setItem(pendingViewKey,hash);
  else{
   const saved=sessionStorage.getItem(pendingViewKey);
   sessionStorage.removeItem(pendingViewKey);
   return saved;
  }
 }catch{
  // The URL remains the source of truth when browser storage is unavailable.
 }
 return null;
}
applyDates();
window.addEventListener('hashchange',()=>{restoreView();render();});
function clear(){generation++;clearReviews();snapshot=null;$('view').replaceChildren();$('source-list').replaceChildren();$('updated').textContent='';$('status').textContent='';$('nav').hidden=true;$('content').hidden=true;}
function card(grid,title,value,note=''){const c=el('article',null,'card');c.append(el('span',title),el('strong',value));if(note)c.append(el('small',note));grid.append(c);}
function appleSalesCard(grid,source,from,through) {
 const report=appleReportedSales(source,from,through);
 const details=[];
 if(report.orders!==null)details.push(count(report.orders)+' net purchase'+(report.orders===1?'':'s'));
 if(report.proceeds!==null)details.push(money(report.proceeds)+' estimated proceeds');
 if(report.excluded)details.push(count(report.excluded)+' owner purchase'+(report.excluded===1?'':'s')+' excluded from customer revenue');
 details.push(report.note);
 card(grid,'App Store IAP sales · reported',money(report.sales),details.join(' · '));
}
function table(headers,rows,{footer=null,sorters=null}={}){
 const scroll=el('div',null,'scroll'),t=el('table'),head=el('tr');
 const {sort,direction}=selection;
 headers.forEach((s,i)=>{const th=el('th');if(sorters?.[i]){const key=sorters[i],b=el('button',s+(sort===key?(direction==='desc'?' ↓':' ↑'):''));th.setAttribute('aria-sort',sort===key?(direction==='desc'?'descending':'ascending'):'none');b.onclick=()=>{updateView({sort:key,direction:sort===key&&direction==='desc'?'asc':'desc'});render();};th.append(b);}else th.textContent=s;head.append(th);});
 const thead=el('thead');thead.append(head);t.append(thead);const tbody=el('tbody');
 function row(values,root){const tr=el('tr');values.forEach(value=>{const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=value??'N/A';tr.append(td);});root.append(tr);}
 rows.forEach(r=>row(r,tbody));t.append(tbody);if(footer){const f=el('tfoot');row(footer,f);t.append(f);}scroll.append(t);return scroll;
}
function chart(title,days,format=count){const box=el('article',null,'chart');box.append(el('h2',title));const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 600 170');svg.setAttribute('role','img');svg.setAttribute('aria-label',title);const values=days.filter(d=>d.value!=null),max=Math.max(1,...values.map(d=>d.value));let last=null;
 days.forEach((d,i)=>{if(d.value==null){last=null;return;}const x=20+i/Math.max(1,days.length-1)*560,y=145-d.value/max*120;if(last){const line=document.createElementNS(ns,'line');for(const [k,v]of Object.entries({x1:last.x,y1:last.y,x2:x,y2:y,stroke:'#e7b76c','stroke-width':2}))line.setAttribute(k,v);svg.append(line);}const dot=document.createElementNS(ns,'circle');for(const [k,v]of Object.entries({cx:x,cy:y,r:3,fill:'#b3dac5'}))dot.setAttribute(k,v);const tooltip=document.createElementNS(ns,'title');tooltip.textContent=d.day+': '+format(d.value);dot.append(tooltip);svg.append(dot);last={x,y};});box.append(svg,el('small',values.length?'Daily reports; gaps are left blank.':'No reported data for these dates.'));return box;
}
// Test devices are hidden unless this box is ticked, as in the Genesis admin.
// The choice is shared by Top Metrics and Funnel.
function testsToggle(){const box=el('input');box.type='checkbox';box.checked=selection.includeTests;box.onchange=()=>{updateView({includeTests:box.checked});render();};const label=el('label');label.append(box,' Include test devices');return label;}
function testsNote(s){const n=testDevices(s.funnel),launch=(s.funnel??s.posthog)?.launch_utc;
 return (n==null?'Test devices ':count(n)+' test device'+(n===1?' ':'s '))+(selection.includeTests?'included. ':'excluded. ')+(launch?'A test device is one first seen before launch on '+new Date(launch).toLocaleDateString()+'.':'Pyramid has not launched yet, so every device so far is a test device.');}
function metrics(view,s,from,through){const {includeTests}=selection;const cards=el('div',null,'cards'),a=s.posthog,act=a.status!=='ok'?null:includeTests?a.activity:a.activity_players,toolbar=el('div',null,'toolbar');toolbar.append(testsToggle());view.append(toolbar,el('p',testsNote(s),'muted'));
 card(cards,'Reporting devices · 24h',count(act?.devices1),'Observed event devices, not people or accounts');card(cards,'Reporting devices · 7 days',count(act?.devices7));card(cards,'Reporting devices · 30 days',count(act?.devices30));
 card(cards,'Google Play acquisitions',count(sourceTotal(s.play_downloads,'installs',from,through)),'Store report; can lag several days');card(cards,'Apple first downloads',count(sourceTotal(s.apple_downloads,'installs',from,through)),'First-time downloads, excluding updates');
 const p=pnl(s,from,through);card(cards,'Google Play IAP sales · provisional',money(p.playSalesExTax),(p.playOrders==null?'Purchase count pending':count(p.playOrders)+' net purchase'+(p.playOrders===1?'':'s'))+' · Excludes tax; before Google fee (UTC)');appleSalesCard(cards,s.apple_sales,from,through);card(cards,'IAP net proceeds',money(p.netIap),iapProceedsNote(s,from,through));card(cards,'AdMob earnings estimate',money(p.admob),'Publisher earnings; adjustments can follow');const adSpend=advertisingSpend(s.ads,from,through);card(cards,'Advertising spend',adSpend.value===null?money(null):money(adSpend.value)+(adSpend.partial?'*':''),adSpend.note);view.append(cards);
 const grids=el('div',null,'grid');for(const [title,source,key,fmt]of [['Observed device reports',s.posthog,'devices',count],['Google Play acquisitions',s.play_downloads,'installs',count],['Apple first downloads',s.apple_downloads,'installs',count],['AdMob earnings estimate',s.admob,'net_micros',money]])grids.append(chart(title,aggregateDaily(source,key,from,through,source===s.posthog?withTests(includeTests):null),fmt));view.append(grids);
 view.append(el('p','PostHog is anonymous device telemetry. Test devices, those first seen before the public launch, are left out of the device cards and chart unless Include test devices is ticked; store and ad figures are not affected. Daily activity is the device’s first local-day report, grouped by its event timestamp in Eastern time; it does not measure every session. Store dates retain each provider’s reporting calendar. No server accounts, battles or verified payer counts are inferred.','muted'));
}
// Owner-only funnel, laid out like the Genesis one: a step per row with how
// many devices reached it, as a share of those that opened the game and of
// the step before, and a bar. Labels are assigned with textContent.
function funnel(view,s,from,through){const toolbar=el('div',null,'toolbar'),label=el('label','Platform '),platform=el('select');for(const [v,t]of [['all','All platforms'],['ios','iPhone'],['android','Android']]){const o=el('option',t);o.value=v;platform.append(o);}platform.value=selection.funnelPlatform;label.append(platform);toolbar.append(label,testsToggle());const body=el('div');
 view.append(el('p','Devices that first opened the game '+(from===through?'on '+from:from+' to '+through)+' (Eastern), and how far they have got by now.','muted'),toolbar,el('p',testsNote(s),'muted'),body);
 const draw=()=>{const steps=funnelSteps(s.funnel,from,through,platform.value,selection.includeTests);if(!steps){body.replaceChildren(el('p',s.funnel?.gap||'Funnel data has not been collected yet. It arrives with the next hourly refresh.','empty'));return;}
  const opened=steps[0].count,rows=steps.map((step,i)=>{const track=el('div',null,'funnel-track'),bar=el('div',null,'funnel-bar');bar.style.width=opened?Math.min(100,step.count/opened*100)+'%':'0';track.append(bar);return [step.label,count(step.count),i?share(step.count,opened):share(opened,opened),i?share(step.count,steps[i-1].count):'',track];});
  const t=table(['Step','Devices','Of opened','Of previous',''],rows);t.classList.add('funnel');body.replaceChildren(t);if(!opened)body.append(el('p',selection.includeTests?'No devices first reported in this period.':'No players first reported in this period. Tick Include test devices to see testing.','empty'));};
 platform.onchange=()=>{updateView({funnelPlatform:platform.value});draw();};draw();
 const details=el('details');details.append(el('summary','Funnel details'),el('p','Devices are grouped by the Eastern date of their first report, as in Top Metrics. Each step counts how many of those devices have reached it by now, so recent arrivals may still be progressing. Floors and the first boon, ad and dedication come from once-only milestone events, backed up by the running totals each device sends on its first report of a day. Came back on a later day means a report on any day after the first. Steps follow the order most players meet them but are not strictly nested, so a later step can exceed an earlier one. A device is an anonymous install: reinstalling counts as a new device. A test device is one first seen before the public launch, which until launch means every device; they are left out unless Include test devices is ticked. A simulator or TestFlight install made after launch is not recognised as testing. Bought Patron is a telemetry milestone, sandbox purchases included, not verified revenue.'));view.append(details);
}
function profit(view,s,from,through){const p=pnl(s,from,through),cards=el('div',null,'cards');card(cards,'Google Play IAP sales · provisional',money(p.playSalesExTax),'Excludes tax; before Google fee (UTC)');appleSalesCard(cards,s.apple_sales,from,through);card(cards,'IAP net proceeds',money(p.netIap),iapProceedsNote(s,from,through));card(cards,'AdMob earnings estimate',money(p.admob));card(cards,'Advertising spend',money(p.spend));card(cards,'Net income estimate',money(p.income),'Known revenue less advertising; N/A if a source is missing');view.append(cards);
 view.append(table(['Revenue / expense','Amount','Treatment'],[
 ['Google Play sales excluding tax · provisional',money(p.playSalesExTax),'Before Google fee; not added to income'],['Google Play tax collected',money(p.playTax),'Included in buyer charges; not your revenue'],['Google Play buyer charges · provisional',money(p.playSales),'Sales + tax, UTC estimate; not added to income'],['Google Play IAP · gross',money(p.play),'Pacific monthly earnings; same basis as Play net'],['Apple IAP · buyer charges',money(p.apple),'USD charges including applicable taxes. Owner purchases excluded'],['Store deductions',money(p.fees),'Shown only when comparable gross and proceeds are both reported'],['IAP developer proceeds',money(p.netIap),'Counted once; store fees are already deducted'],['AdMob publisher earnings',money(p.admob),'Estimate; no additional App Store / Play fee'],['Pyramid advertising',money(p.spend),'Campaign identity determines the game'],
 ],{footer:['Net income estimate',money(p.income),'IAP proceeds + AdMob earnings − advertising']}));
 view.append(el('p','No game-server or AI costs are allocated to Pyramid. PostHog purchase events and sandbox purchases are not financial revenue. Financial reports may arrive days or weeks later; unavailable dates remain N/A. AdMob earnings are estimates, not settled cash.','muted'));
}
function ads(view,s,from,through){
 const toolbar=el('div',null,'toolbar');
 const field=(id,label,options)=>{const l=el('label',label+' '),select=el('select');select.id=id;options.forEach(([v,t])=>{const o=el('option',t);o.value=v;select.append(o);});l.append(select);return [l,select];};
 const [pl,platform]=field('ads-platform','Platform',[['all','All platforms'],['android','Android'],['ios','iOS']]);
 const [nl,network]=field('ads-network','Network',[['all','All networks'],['google','Google Ads'],['meta','Meta']]);
 const paused=el('input');paused.type='checkbox';const label=el('label','Show paused ');label.append(paused);
 platform.value=selection.adsPlatform;network.value=selection.adsNetwork;paused.checked=selection.adsPaused;toolbar.append(pl,nl,label);view.append(toolbar);
 const body=el('div');view.append(body);
 const draw=()=>{
  const rows=adSpendRows({rows:pyramidAdRows(s.ads,from,through)},paused.checked,platform.value,network.value,selection.sort,selection.direction);
  const total=adSpendTotals(rows);
  const gaps=s.ads.networks?.filter(n=>n.status!=='ok'&&(network.value==='all'||network.value===n.network))??[];
  const missing=gaps.some(n=>!rows.some(r=>r.network===n.network));
  const note=gaps.map(n=>n.gap).filter(Boolean).join(' · ');
  body.replaceChildren();
  if(note)body.append(el('p',note,'muted'));
  if(!rows.length){body.append(el('p',note?'Campaign delivery is unavailable for these filters.':'No connected campaigns match these filters.','empty'));return;}
  body.append(table(['Campaign / creative','Budget/day','Spend','Net Value','Impr.','Clicks','#inst','#payers','Basis'],
   rows.map(r=>[r.label,adSpendMoney(r.budget),adSpendMoney(r.spend,false,r.partial),adSpendMoney(r.net,r.modeled||r.net_estimated,r.partial),adSpendCount(r.impressions),adSpendCount(r.clicks),adSpendCount(r.installs),adSpendCount(r.payers),r.basis]),
   {sorters:[null,'budget','spend','net','impressions','clicks','installs','payers'],footer:['Total (shown)',adSpendMoney(total.budget.value,false,total.budget.partial||missing),adSpendMoney(total.spend.value,false,total.spend.partial||missing),adSpendMoney(total.net.value,total.net.modeled,total.net.partial),'','','','','Visible rows']}));
 };
 platform.onchange=()=>{updateView({adsPlatform:platform.value});draw();};network.onchange=()=>{updateView({adsNetwork:network.value});draw();};paused.onchange=()=>{updateView({adsPaused:paused.checked});draw();};draw();
 view.append(el('p','Meta shows individual ads and Google Ads shows campaigns. Spend and delivery use the selected dates. Current budgets shared across rows count once in the total. Revenue and payers remain N/A where attribution is unavailable. P&L uses campaign spend once, which can differ from Meta creative totals while the network updates.','muted'));
}
function readOnlyReviews(view,s){const toolbar=el('div',null,'toolbar'),store=el('select'),rating=el('select');for(const [v,t]of [['all','All stores'],['google_play','Google Play'],['apple_app_store','App Store']]){const o=el('option',t);o.value=v;store.append(o);}for(const [v,t]of [['all','All ratings'],...[5,4,3,2,1].map(n=>[String(n),n+' stars'])]){const o=el('option',t);o.value=v;rating.append(o);}store.value=selection.reviewStore;rating.value=selection.reviewRating;toolbar.append(store,rating);const list=el('div');view.append(toolbar,list);const draw=()=>{const rows=(s.reviews.records??[]).filter(r=>(store.value==='all'||r.store===store.value)&&(rating.value==='all'||r.rating===Number(rating.value))).sort((a,b)=>b.at.localeCompare(a.at));list.replaceChildren(table(['Date','Store','Rating','Review','Version'],rows.map(r=>[new Date(r.at).toLocaleDateString(),r.store==='google_play'?'Google Play':'App Store','★'.repeat(r.rating),el('div',r.text,'review-copy'),r.version||'—'])));if(!rows.length)list.append(el('p','No written reviews match these filters.','empty'));};store.onchange=rating.onchange=()=>{updateView({reviewStore:store.value,reviewRating:rating.value});draw();};draw();view.append(el('p','Written reviews only; star-only ratings are not exposed by the Play Reviews API. This page reads reviews and never posts public replies. Previously fetched reviews are retained when a provider is unavailable.','muted'));}
function reviews(view,s){if(!config.reviewRepliesEnabled)return readOnlyReviews(view,s);reviewsPanel=reviewsAdmin(client,config.url+'/functions/v1/pyramid-store-reviews',()=>signedIn&&selection.tab==='reviews',undefined,{selection,onChange:updateView});reviewsPanel.load();}
function render(){if(!snapshot||!signedIn)return;const {tab}=selection;const {from,through}=dates();if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(through)||from>through||Date.parse(through)-Date.parse(from)>366*86400000){$('status').textContent='Choose a valid period of up to 367 days.';return;}$('status').textContent='';const age=Date.now()-Date.parse(snapshot.snapshot_utc);$('updated').textContent='Saved '+new Date(snapshot.snapshot_utc).toLocaleString()+(age>3*3600000?' · Refresh is overdue; saved data may be stale.':' · Refreshes hourly.');$('page-title').textContent=titles[tab];clearReviews();$('view').replaceChildren();const s=snapshot.sources;const relevant=tab==='ads'?['ads']:tab==='reviews'?['reviews']:tab==='funnel'?['funnel']:tab==='pnl'?['google_sales','google_earnings','apple_sales','admob','ads']:Object.keys(s).filter(k=>k!=='reviews');const gaps=relevant.filter(k=>s[k]?.status!=='ok').map(k=>(s[k]?.label||k)+': '+(s[k]?.gap||'source unavailable'));$('status').textContent=gaps.join(' · ');({metrics,funnel,ads,pnl:profit,reviews}[tab])($('view'),s,from,through);$('source-list').replaceChildren(...Object.entries(s).map(([name,source])=>{const div=el('div',null,'source');div.append(el('strong',source.label||name),el('div',(source.status==='ok'?'Connected':'Attention needed')+(source.through_day?' · reported through '+source.through_day:'')+(source.calendar?' · '+source.calendar:'')),el('small',source.gap||source.note||''));return div;}));document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false'));}
async function load(){if(!signedIn)return;const g=++generation;$('updates').disabled=true;$('status').textContent='Checking saved data…';try{const {data,error}=await client.rpc('pyramid_admin_reporting');if(!signedIn||g!==generation)return;if(error)throw error;if(!data||data.game!=='pyramid'||data.schema!==1||!data.sources)throw Error('Pyramid reporting has not been activated yet.');snapshot=data;$('nav').hidden=false;$('content').hidden=false;render();}catch(e){if(signedIn&&g===generation){snapshot=null;clearReviews();$('view').replaceChildren();$('source-list').replaceChildren();$('updated').textContent='';$('content').hidden=true;$('nav').hidden=true;$('status').textContent=e.message;}}finally{if(g===generation)$('updates').disabled=false;}}
$('google').onclick=async()=>{
 pendingView(adminHash(selection));
 const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});
 if(error){pendingView();$('status').textContent=error.message;}
};
$('logout').onclick=async()=>{signedIn=false;clear();$('login').hidden=false;$('logout').hidden=true;const {error}=await client.auth.signOut({scope:'local'});if(error)$('status').textContent=error.message;};
client.auth.onAuthStateChange((_event,session)=>{
 signedIn=!!session;clear();$('login').hidden=signedIn;$('logout').hidden=!signedIn;
 if(signedIn){
  const saved=pendingView();
  if(!hasAdminRoute(location.hash)&&saved)restoreView(saved);
  updateView();
  setTimeout(load,0);
 }
});
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{updateView({tab:b.dataset.tab},true);render();};
$('period').onchange=()=>{
 const period=$('period').value;
 updateView(period==='custom'?{period,...dates()}:{period});
 applyDates();
 render();
};
for(const id of ['from','through'])$(id).onchange=()=>{
 $('period').value='custom';
 updateView({period:'custom',...dates()});
 render();
};
$('updates').onclick=load;
