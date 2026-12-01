const $ = id => document.getElementById(id);
const money = n => Number.isFinite(Number(n)) ? `${Number(n).toLocaleString('fr-FR', {maximumFractionDigits: 2})} €` : '—';
const pct = n => Number.isFinite(n) ? `${(100*n).toFixed(1).replace('.', ',')} %` : '—';
const colors = {you:'#5eead4',random_trader:'#93c5fd',random_buyer:'#fbbf24',random_seller:'#f9a8d4'};
const labels = {you:'Votre trader',random_trader:'Trader aléatoire',random_buyer:'Acheteur aléatoire',random_seller:'Vendeur aléatoire'};
const fetchJson = async url => {const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw new Error(`${response.status} pour ${url}`);return response.json()};
const text = (id,value) => {$(id).textContent=value};
function renderLineChart(canvas,series,ticks){
  const width=canvas.clientWidth,height=canvas.clientHeight,ratio=window.devicePixelRatio||1;
  if(!width||!height)return;
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  const values=series.flatMap(line=>line.values).filter(Number.isFinite);
  if(!values.length)return;
  let min=Math.min(...values),max=Math.max(...values);
  const pad=Math.max((max-min)*.1,Math.abs(max)*.005,.01);min-=pad;max+=pad;
  const step=(max-min)/4,decimals=step>=10?0:step>=1?1:step>=.01?2:4;
  const format=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:decimals});
  ctx.font='12px system-ui';
  const left=Math.ceil(Math.max(...Array.from({length:5},(_,i)=>ctx.measureText(format(max-i*step)).width)))+14;
  const right=16,top=14,bottom=32,iw=Math.max(1,width-left-right),ih=Math.max(1,height-top-bottom);
  ctx.fillStyle='#b9c9dd';ctx.strokeStyle='#30435e';ctx.lineWidth=1;ctx.textAlign='right';
  for(let i=0;i<=4;i++){const y=top+ih*i/4;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(width-right,y);ctx.stroke();ctx.fillText(format(max-i*step),left-8,y+4)}
  if(ticks.length){
    ctx.textAlign='left';const count=Math.min(ticks.length,width>=600?5:3);let previousEnd=-Infinity;
    for(let i=0;i<count;i++){
      const index=count===1?0:Math.round(i*(ticks.length-1)/(count-1));
      const label=`${ticks[index]}`,x=left+(ticks.length===1?iw/2:index*iw/(ticks.length-1));
      const labelWidth=ctx.measureText(label).width,start=Math.max(left,Math.min(x-labelWidth/2,width-right-labelWidth));
      if(start<previousEnd+8)continue;ctx.fillText(label,start,height-9);previousEnd=start+labelWidth;
    }
  }
  for(const line of series){
    ctx.strokeStyle=line.color;ctx.fillStyle=line.color;ctx.lineWidth=line.width||2;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();let started=false;
    line.values.forEach((value,i)=>{if(!Number.isFinite(value)){started=false;return}const x=left+(ticks.length===1?iw/2:i*iw/(ticks.length-1)),y=top+(max-value)*ih/(max-min);if(started)ctx.lineTo(x,y);else ctx.moveTo(x,y);started=true});ctx.stroke();
    const valid=line.values.map((value,i)=>({value,i})).filter(point=>Number.isFinite(point.value));
    if(valid.length===1){const point=valid[0],x=left+(ticks.length===1?iw/2:point.i*iw/(ticks.length-1)),y=top+(max-point.value)*ih/(max-min);ctx.beginPath();ctx.arc(x,y,3,0,2*Math.PI);ctx.fill()}
  }
}
function drawChart(snapshots){
  const number=value=>value==null?NaN:Number(value);
  const series=[{values:snapshots.map(s=>number(s.total_value)),color:colors.you,width:3}];
  for(const key of ['random_trader','random_buyer','random_seller'])series.push({values:snapshots.map(s=>number(s.baselines?.[key])),color:colors[key]});
  renderLineChart($('chart'),series,snapshots.map(s=>`Tour ${s.tick}`));
}
function drawPriceCharts(market){
  const box=$('price-charts');box.replaceChildren();
  const charts=[];
  for(const product of market.products){
    const history=market.history;
    const prices=history.map(row=>row[product]==null?NaN:Number(row[product]));
    const card=document.createElement('article');card.className='price-chart';
    const title=document.createElement('h3');title.textContent=`Produit ${product}`;
    const detail=document.createElement('p');detail.textContent=`Dernier prix : ${money(prices.at(-1))}`;
    const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Évolution du prix du produit ${product} et moyennes mobiles sur 5 et 20 tours`);
    card.append(title,detail,canvas);box.append(card);
    if(!prices.some(Number.isFinite)){detail.textContent='Aucun prix disponible.';continue}
    const average=n=>prices.map((_,i)=>{if(i+1<n)return NaN;const slice=prices.slice(i+1-n,i+1);return slice.every(Number.isFinite)?slice.reduce((a,b)=>a+b,0)/n:NaN});
    charts.push({canvas,series:[{values:prices,color:'#5eead4',width:2.5},{values:average(5),color:'#fbbf24'},{values:average(20),color:'#93c5fd'}],ticks:history.map((row,i)=>`Tour ${row.t??i+1}`)});
  }
  const redraw=()=>charts.forEach(chart=>renderLineChart(chart.canvas,chart.series,chart.ticks));
  redraw();return redraw;
}
function drawProducts(market,snapshot,holdings){
  const history=market.history,box=$('products');box.replaceChildren();
  for(const p of market.products){
    const prices=history.map(row=>Number(row[p]));const fast=prices.length>=5?prices.slice(-5).reduce((a,b)=>a+b,0)/5:NaN;
    const slow=prices.length>=20?prices.slice(-20).reduce((a,b)=>a+b,0)/20:NaN;
    const signal=Number(snapshot?.decisions?.[p]?.signal||0),className=signal>0?'buy':signal<0?'sell':'hold';
    const el=document.createElement('div');el.className='product';
    const left=document.createElement('div');const title=document.createElement('b');title.textContent=`Produit ${p} · ${money(prices.at(-1))}`;
    const detail=document.createElement('small');detail.textContent=`Moy. 5 : ${money(fast)} · Moy. 20 : ${money(slow)}`;
    const stock=document.createElement('small');stock.textContent=holdings?`Quantité détenue : ${Number(holdings.products?.[p] ?? 0).toLocaleString('fr-FR')} unités`:'Quantité détenue : —';
    left.append(title,stock,detail);const right=document.createElement('div');right.className=`signal ${className}`;
    right.textContent=`${signal>0?'Acheter':signal<0?'Vendre':'Conserver'} ${Math.round(Math.abs(signal)*100)} unités`;
    el.append(left,right);box.append(el);
  }
}
function drawLeaderboard(rows,traderId){
  const body=$('leaderboard');body.replaceChildren();
  rows.forEach((trader,index)=>{
    const tr=document.createElement('tr');if(trader.id===traderId)tr.className='current-trader';
    for(const value of [String(index+1),`${trader.name || trader.id}${trader.id===traderId?' (vous)':''}`,money(trader.total_value)]){
      const td=document.createElement('td');td.textContent=value;tr.append(td);
    }body.append(tr);
  });
  if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=3;td.textContent='Classement indisponible.';tr.append(td);body.append(tr)}
}
function drawLog(snapshots){const body=$('log');body.replaceChildren();
  for(const s of snapshots.slice(-8).reverse())for(const [p,d] of Object.entries(s.decisions||{})){
    const tr=document.createElement('tr');const signal=Number(d.signal||0);
    for(const value of [s.tick,new Date(s.timestamp).toLocaleString('fr-FR'),p,`${signal>0?'Acheter':signal<0?'Vendre':'Conserver'} ${Math.round(Math.abs(signal)*100)} unités`,d.reason||'—']){
      const td=document.createElement('td');td.textContent=value;tr.append(td);
    }body.append(tr);
  }
  if(!body.children.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent='Le journal commencera après la première exécution de l’algorithme.';tr.append(td);body.append(tr)}
}
async function load(){
  try{
    const config=await fetchJson('config.json');
    const [market,leaderboard,snapshots]=await Promise.all([
      fetchJson(config.market_url||'https://raw.githubusercontent.com/exofri/ensim-trade-center/refs/heads/main/docs/data/market.json'),
      fetchJson(config.leaderboard_url||'https://raw.githubusercontent.com/exofri/ensim-trade-center/refs/heads/main/docs/data/leaderboard.json'),fetchJson('performance.json')]);
    drawLeaderboard(leaderboard.leaderboard||[],config.trader_id);
    const redrawPrices=drawPriceCharts(market);
    let resizeFrame;
    window.addEventListener('resize',()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{redrawPrices();drawChart(snapshots)})});
    if(!config.trader_id){text('status','Inscription à terminer : renseigner trader_id dans config.json après avoir donné l’URL de decision.json à l’organisateur.');drawProducts(market,null);drawLog([]);return}
    const base=config.organizer_base_url.replace(/\/$/,'');
    const holdings=await fetchJson(`${base}/traders/${encodeURIComponent(config.trader_id)}/holdings.json`);
    const prices=market.history.at(-1),value=Number(holdings.money)+market.products.reduce((sum,p)=>sum+Number(holdings.products[p]||0)*Number(prices[p]),0);
    const trader=leaderboard.leaderboard.find(x=>x.id===config.trader_id);
    const rank=leaderboard.leaderboard.findIndex(x=>x.id===config.trader_id)+1;
    text('trader-name',trader?`${trader.name} · ${rank}e sur ${leaderboard.leaderboard.length} au classement`:`Trader ${config.trader_id} · classement en attente`);
    const refs=leaderboard.leaderboard.filter(x=>['random_trader','random_buyer','random_seller'].includes(x.id));
    const best=refs.reduce((a,b)=>!a||Number(b.total_value)>Number(a.total_value)?b:a,null);
    text('value',money(value));text('cash',`Trésorerie ${money(holdings.money)}`);
    const first=snapshots[0],initial=first?.total_value==null?NaN:Number(first.total_value);
    if(Number.isFinite(initial)&&initial>0&&Number.isFinite(value)){
      const gain=(value-initial)/initial;
      text('return',`${gain>0?'+':''}${pct(gain)}`);text('return-period',`Depuis le tour ${first.tick} · valeur initiale ${money(initial)}`);
    }else{text('return','—');text('return-period','Valeur initiale indisponible')}
    text('gap',best?money(value-Number(best.total_value)):'—');text('leader',best?`Face à ${labels[best.id]}`:'Références indisponibles');
    text('tick',String(prices.t));text('updated',new Date(prices.timestamp).toLocaleString('fr-FR'));
    const vals=snapshots.map(s=>Number(s.total_value)).filter(Number.isFinite);let peak=-Infinity,maxDD=0,currentDD=0;
    for(const v of vals){peak=Math.max(peak,v);currentDD=peak>0?(peak-v)/peak:0;maxDD=Math.max(maxDD,currentDD)}
    text('drawdown',pct(maxDD));text('current-drawdown',pct(currentDD));text('samples',String(vals.length));
    drawProducts(market,snapshots.at(-1),holdings);drawLog(snapshots);drawChart(snapshots);
    const legend=$('legend');legend.replaceChildren();for(const [key,color] of Object.entries(colors)){const item=document.createElement('span'),dot=document.createElement('i');dot.style.background=color;item.append(dot,labels[key]);legend.append(item)}
    text('chart-note',snapshots.length<2?'La courbe apparaîtra après deux tours enregistrés. Les valeurs actuelles figurent ci-dessus.':'Historique enregistré depuis la première exécution de l’algorithme.');
    text('status',`Trader ${config.trader_id} inscrit · données du marché : tour ${prices.t}. Valeur actuelle recalculée avec les derniers prix ; journal mis à jour par GitHub Actions.`);
  }catch(error){text('status',`Impossible de charger les données : ${error.message}`)}
}
load();
