// Chart.js 4.4.6, the same pinned renderer as TCG Top Metrics. Display only:
// Copied from Genesis admin/line-charts.js; Pyramid money uses micros rather
// than cents. Values, missing days and denominators remain the caller's data.
const count=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const number=value=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
const percent=value=>`${Number(value.toFixed(1))}%`;
const dayLabel=iso=>{const parts=String(iso??'').split('-');return parts.length===3?`${Number(parts[1])}/${Number(parts[2])}`:String(iso??'');};
// Copied from TCG admin/app.js: colour changes at the actual $0 pixel,
// rather than making an entire segment red when only one endpoint is a loss.
const SIGNED_GREEN='#22C55E',SIGNED_RED='#EF4444';
function signedStroke(){
 return ({chart:{ctx,chartArea,scales}})=>{
  if(!chartArea||!scales?.y)return SIGNED_GREEN;
  const zero=scales.y.getPixelForValue(0),{top,bottom}=chartArea;
  if(zero<=top)return SIGNED_RED;
  if(zero>=bottom)return SIGNED_GREEN;
  const stop=(zero-top)/(bottom-top),gradient=ctx.createLinearGradient(0,top,0,bottom);
  gradient.addColorStop(0,SIGNED_GREEN);gradient.addColorStop(stop,SIGNED_GREEN);
  gradient.addColorStop(stop,SIGNED_RED);gradient.addColorStop(1,SIGNED_RED);
  return gradient;
 };
}
export function lineChartConfig({title,unit,days,series,money=false,percentage=false,signed=false,markEstimates=false,calendar="Eastern",now=new Date()}){
 const dateParts=new Intl.DateTimeFormat('en-CA',{timeZone:calendar==='Pacific'?'America/Los_Angeles':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const today=['year','month','day'].map(k=>dateParts.find(p=>p.type===k).value).join('-');
 const format=value=>money?dollars.format(value/1e6):percentage?percent(value):count.format(value);
 return {
  type:'line',
  data:{labels:days,datasets:series.map(s=>({
   label:s.label,data:s.points.map(p=>number(p.value)),
   borderColor:signed?signedStroke():s.color??'#d7b77a',backgroundColor:series.length===1?(s.color??'#d7b77a')+'1a':s.color,
   pointBackgroundColor:signed?c=>(c.parsed?.y??0)<0?SIGNED_RED:SIGNED_GREEN:s.color??'#d7b77a',pointBorderWidth:0,borderWidth:2,
   pointRadius:days.length>45?0:3,pointHoverRadius:5,pointHitRadius:14,
   tension:.25,fill:signed?{target:{value:0},above:SIGNED_GREEN+'22',below:SIGNED_RED+'22'}:series.length===1,spanGaps:false,
   borderCapStyle:'round',segment:{borderDash:ctx=>markEstimates
    ?s.points[ctx.p0DataIndex]?.estimated||s.points[ctx.p1DataIndex]?.estimated?[6,4]:[]
    :days[ctx.p1DataIndex]===today?[1,5]:[]},
  }))},
  options:{
   responsive:true,maintainAspectRatio:false,animation:false,
   events:['mousemove','mouseout','click','touchstart','touchmove'],
   interaction:{mode:'index',intersect:false,axis:'x'},
   plugins:{
    legend:{display:percentage||series.length>1,position:'bottom',labels:{color:'#d5dfe2',usePointStyle:true,pointStyle:'circle',padding:18}},
    tooltip:{
     enabled:true,mode:'index',intersect:false,backgroundColor:'#0b181f',borderColor:'#69837a',borderWidth:1,
     titleColor:'#f4eddf',bodyColor:'#e9eeee',padding:12,
     callbacks:{
      title:items=>items.length?`${days[items[0].dataIndex]} (${calendar})`:'',
      label:ctx=>{
       const source=series[ctx.datasetIndex],point=source.points[ctx.dataIndex];
       const value=number(point.value);if(value==null)return '';
       const users=typeof point.users==='number'&&typeof point.total==='number'?` (${count.format(point.users)} / ${count.format(point.total)} users)`:'';
       return `${source.label}${markEstimates&&point.estimated?' (estimated)':''}: ${format(value)}${users}`;
      },
      afterLabel:ctx=>series[ctx.datasetIndex].points[ctx.dataIndex].note??'',
     },
    },
   },
   scales:{
    x:{title:{display:true,text:`Date (${calendar})`,color:'#c3d0d4'},ticks:{color:'#aebdc1',maxTicksLimit:6,maxRotation:0,callback:value=>dayLabel(days[Number(value)])},grid:{display:false}},
    y:{beginAtZero:true,...(percentage?{min:0,max:100}:signed?{}:{suggestedMax:money?1e6:1}),
     title:{display:true,text:unit,color:'#c3d0d4'},
     ticks:{color:'#aebdc1',...(percentage?{stepSize:25}:{precision:0}),callback:value=>format(Number(value))},
     grid:{color:signed?ctx=>ctx.tick?.value===0?'rgba(255,255,255,.28)':'rgba(159,176,182,.13)':'rgba(159,176,182,.13)'},
    },
   },
  },
 };
}
let infoId=0;
function chartHeading(article,title,note){
 const heading=document.createElement('div');heading.className='card-heading';
 const h=document.createElement('h2');h.textContent=title;heading.append(h);
 if(note){
  const button=document.createElement('button'),info=document.createElement('aside'),id='chart-info-'+(++infoId);
  button.type='button';button.className='info-button';button.textContent='ⓘ';button.setAttribute('aria-label','About '+title);button.setAttribute('popovertarget',id);
  info.id=id;info.className='metric-explanation';info.setAttribute('popover','auto');info.textContent=note;heading.append(button);article.append(info);
 }
 article.append(heading);
}
export function renderLineChart(article,options){
 chartHeading(article,options.title,options.note);
 if(options.description){const description=document.createElement('small');description.textContent=options.description;article.append(description);}
 if(!options.series.some(s=>s.points.some(p=>number(p.value)!=null))){
  const empty=document.createElement('p');empty.className='chart-empty';empty.textContent=options.emptyText??'No recorded data in this period.';article.append(empty);return ()=>{};
 }
 const frame=document.createElement('div');frame.className='metrics-chart-frame';
 const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${options.title}, ${options.unit} by ${options.calendar??"Eastern"} date`);
 frame.append(canvas);article.append(frame);
 const chart=new globalThis.Chart(canvas,lineChartConfig(options));

 return ()=>chart.destroy();
}

// Combined bar/line chart ported from Genesis admin/rewarded-ads.js.
// Pyramid's available vendor count is impressions, not completed ad watches.
export function adRevenueChartConfig(rows){
 const days=rows.map(r=>r.day);
 const config=lineChartConfig({title:'Ad revenue and ads shown',unit:'USD',days,calendar:'Pacific',series:[]});
 config.type='bar';
 config.data.datasets=[
  {type:'bar',label:'Revenue',data:rows.map(r=>number(r.revenue)==null?null:r.revenue/1e6),backgroundColor:'#5DCAA5',borderRadius:3,yAxisID:'money',order:2},
  {type:'line',label:'Ads shown',data:rows.map(r=>number(r.impressions)),borderColor:'#a69ff0',backgroundColor:'#a69ff0',pointRadius:rows.length>45?0:3,borderWidth:2,tension:.25,spanGaps:false,yAxisID:'count',order:1},
 ];
 config.options.plugins.legend={position:'bottom',labels:{color:'#d5dfe2',usePointStyle:true,padding:18}};
 config.options.plugins.tooltip.callbacks={
  title:items=>items.length?`${days[items[0].dataIndex]} (Pacific)`:'',
  label:ctx=>`${ctx.dataset.label}: ${ctx.raw==null?'N/A':ctx.dataset.yAxisID==='money'?dollars.format(ctx.raw):count.format(ctx.raw)}`,
 };
 config.options.scales={
  x:config.options.scales.x,
  money:{position:'left',beginAtZero:true,title:{display:true,text:'Revenue (USD)',color:'#c3d0d4'},ticks:{color:'#aebdc1',callback:v=>dollars.format(v)},grid:{color:'rgba(159,176,182,.13)'}},
  count:{position:'right',beginAtZero:true,title:{display:true,text:'Ads shown',color:'#c3d0d4'},ticks:{color:'#aebdc1',precision:0},grid:{display:false}},
 };
 return config;
}
export function renderAdRevenueChart(article,rows){
 const note='AdMob estimated publisher earnings and impressions, by Pacific date. Impressions count ads shown, not completed watches. Missing reports stay blank; test devices cannot be excluded from vendor totals.';
 chartHeading(article,'Ad revenue and ads shown',note);
 if(!rows.some(r=>r.revenue!=null||r.impressions!=null)){
  const empty=document.createElement('p');empty.className='chart-empty';empty.textContent='No AdMob reports for these dates yet.';article.append(empty);return ()=>{};
 }
 const frame=document.createElement('div');frame.className='metrics-chart-frame';
 const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Daily ad revenue in USD and ads shown by Pacific date');
 frame.append(canvas);article.append(frame);
 const chart=new globalThis.Chart(canvas,adRevenueChartConfig(rows));return ()=>chart.destroy();
}
