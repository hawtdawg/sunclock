'use strict';
const $=id=>document.getElementById(id);
const fmt=(d,options)=>new Date(d).toLocaleDateString('en-GB',{...options,timeZone:'UTC'});
const pad=n=>String(n).padStart(2,'0');
const hm=value=>{
 const m=((value%1440)+1440)%1440;
 return pad(Math.floor(m/60))+':'+pad(m%60)+(value>=1440?' +1':value<0?' −1':'');
};
const duration=m=>Math.floor(m/60)+'h '+pad(m%60)+'m';
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
let today,selected,monthly=false,start,days=[],w,h,left,right,topY,bottom;
const X=i=>left+(right-left)*i/(days.length-1);
let low=0,high=1440;
const Y=m=>bottom-(bottom-topY)*(m-low)/(high-low);
const accent=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
let currentMinute;
function context(id){
 const canvas=$(id),scale=devicePixelRatio;
 canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.textBaseline='middle';
 return ctx;
}
function line(c,x,y,x2,y2,color,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function disk(c,x,y,r,color){
 c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function drawSeasonalMarkers(c,compact){
 const dates=seasonalDates(new Date(start).getUTCFullYear());
 c.font=(compact?'9':'11')+'px -apple-system, sans-serif';
 c.textAlign='center';
 c.setLineDash([3,5]);
 let labelRight=w-2;
 for(const {date,label} of dates.reverse()){
   const index=(date-start)/DAY;
   if(index<0||index>=days.length)continue;
   const x=X(index),halfWidth=c.measureText(label).width/2;
   line(c,x,topY,x,bottom,'#111a2b50',2);
   line(c,x,topY,x,bottom,'#eef2ff80');
   c.fillStyle='#aebacf';
   const labelX=clamp(x,halfWidth+2,labelRight-halfWidth);
   c.fillText(label,labelX,9);
   labelRight=labelX-halfWidth-5;
 }
 c.setLineDash([]);
}
function backdrop(){
 const box=$('sky').getBoundingClientRect();w=box.width;h=box.height;
 left=(w<600?37:52)+(high>1440||low<0?10:0);right=w-6;topY=21;bottom=h-29;
 low=Math.min(0,...days.map(d=>Math.floor((d.clock[0]??d.clock[1]??0)/180)*180));
 high=Math.max(1440,...days.map(d=>Math.ceil((d.clock[3]??d.clock[2]??1440)/180)*180));
 const c=context('sky'),compact=w<600;
 c.save();c.beginPath();c.roundRect(left,topY,right-left,bottom-topY,9);c.clip();
 // Interpolate each solar boundary across the plot, keeping clock changes sharp.
 for(let x=left;x<right;x++){
   const pos=(x-left)/(right-left)*(days.length-1),a=Math.floor(pos),f=pos-a;
   const [dawn,rise,set,dusk]=days[a].plot.map((v,k)=>{
     const next=days[a+1].plot[k];
     return clamp((v+(next-v)*(Math.abs(v-next)>40?Math.round(f):f)-low)/(high-low),0,1);
   });
   const day=days[Math.round(pos)];
   if(day.polar && (day.polarDay||day.night)){
     c.fillStyle=day.polarDay?'#ffe19a':'#101d35';c.fillRect(x,topY,1.1,bottom-topY);continue;
   }
   const dark=day.clock[0]===null?'#514c80':'#19294b',late=day.clock[3]===null?'#514c80':'#19294b';
   const g=c.createLinearGradient(0,bottom,0,topY);
   for(const [p,color] of [[0,day.clock[0]===null?dark:'#0a1427'],[dawn,dark],[(dawn+rise)/2,'#74669f'],[rise,'#ffb37b'],[(rise+set)/2,'#ffe19a'],[set,'#ff9870'],[(set+dusk)/2,'#845f91'],[dusk,late],[1,day.clock[3]===null?late:'#0a1427']])g.addColorStop(p,color);
   if(day.polar){
     const glow=c.createLinearGradient(0,bottom,0,topY);
     for(const [p,col] of [[0,'#0a1427'],[dawn,dark],[rise,'#a87590'],[dusk,late],[1,'#0a1427']])glow.addColorStop(p,col);
     c.fillStyle=glow;
   }else c.fillStyle=g;c.fillRect(x,topY,1.1,bottom-topY);
 }
 let seed=5;const random=()=>((seed=seed*16807%2147483647)/2147483647);
 for(let j=0;j<w*.55;j++){
   const i=random()*(days.length-1),m=random()*1440,clock=days[Math.round(i)].clock;
   if(m<clock[0]||(clock[3]!=null&&m>clock[3]))disk(c,X(i),Y(m),random()*.85+.25,'#d7e5ff80');
 }
 const labels=[];
 for(let i=0;i<days.length;i++){
   const dt=new Date(start+i*DAY);
   if(monthly?i%(compact?7:3)===0:dt.getUTCDate()===1){
     let x=X(i);
     if(!monthly)x=X(i-.5);
     line(c,x,topY,x,bottom,'#ffffff25');
     const mid=monthly?x:X(i+(new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate()-1)/2);
     labels.push([mid,monthly?i+1:fmt(dt,{month:compact?'narrow':'short'})]);
   }
 }
 for(let t=low/60;t<=high/60;t+=3)line(c,left,Y(t*60),right,Y(t*60),'#33406630');
 ['#ada5e496','#ffe2a8','#ffd1a8','#ada5e496'].forEach((color,k)=>{
   c.beginPath();days.forEach((v,i)=>{
     if(v.clock[k]===null)return;
     if(i===0||days[i-1].clock[k]===null)c.moveTo(X(i),Y(v.clock[k]));
     else c.lineTo(X(i),Y(v.clock[k]));
   });
   c.strokeStyle=color;c.lineWidth=k===1||k===2?1.7:1;c.stroke();
 });
 c.restore();
 drawSeasonalMarkers(c,compact);
 c.font=(compact?'10':'12')+'px -apple-system, sans-serif';c.fillStyle='#9fb0c5';c.textAlign='right';
 for(let t=low/60;t<=high/60;t+=3)c.fillText(pad(t===24?24:(t+24)%24)+':00'+(t>24?'⁺¹':t<0?'⁻¹':''),left-8,Y(t*60));
 c.textAlign='center';for(const [x,name] of labels)c.fillText(name,Math.min(x,right-2),bottom+17);
}
function overlay(){
 const c=context('cursor'),idx=(selected-start)/DAY,x=X(idx),tx=X((today-start)/DAY);
 const {clock,durations}=days[idx],ys=clock.map(Y);
 const compact=w<600,small=h<340||w<335,side=x>(left+right)/2?-1:1;
 const todayIndex=(today-start)/DAY;
 const todayVisible=todayIndex>=0&&todayIndex<days.length;
 if(todayVisible){
   c.setLineDash([4,4]);
   line(c,tx,topY,tx,bottom,'#3b241b',3.5);
   line(c,tx,topY,tx,bottom,accent,1.5);
   c.setLineDash([]);
   disk(c,tx,bottom,5,accent);
 }
 if(today!==selected)line(c,x,topY,x,bottom,'#fff',1.5);

 function drawCurrentTime(){
   if(!todayVisible)return;
   const y=Y(currentMinute);
   disk(c,tx,y,7,'#121a28');
   disk(c,tx,y,5,accent);
 }

 function tag(y,anchor,value,accent,day=false){
   c.font='600 '+(small?10:compact?11:13)+'px -apple-system, sans-serif';
   const width=Math.min(c.measureText(value).width+(compact?12:22),Math.max(x-left,right-x)-(compact?10:22)),height=small?18:compact?22:27;
   const edge=x+side*(compact?11:23),l=edge-(side<0?width:0);
   line(c,x,anchor,edge,y,'#121b2c',2.5);
   line(c,x,anchor,edge,y,accent,1.25);
   c.beginPath();c.roundRect(l,y-height/2,width,height,6);c.fillStyle=day?'#fff1c8':'#101a2bf5';c.fill();
   c.textAlign='center';c.fillStyle=day?'#482e16':accent;c.fillText(value,l+width/2,y+.5,width-8);
   if(!day){disk(c,x,anchor,5,'#121a28');disk(c,x,anchor,3.2,accent)}
 }
 if(days[idx].polar){
   const mid=(topY+bottom)/2;
   tag(mid,mid,days[idx].polarDay?'Midnight sun · 24h':'Polar night · 0h','#50361c',true);
   for(const k of [0,3])if(clock[k]!==null)tag(ys[k],ys[k],(k?'Dusk  ':'Dawn  ')+hm(clock[k]),'#d5ceff');
   drawCurrentTime();
   return;
 }
 if(today!==selected)line(c,x,ys[1],x,ys[2],'#513523',2);
 const gap=small?21:compact?25:31;
 const a=Math.max(ys[0],ys[1]+gap),b=Math.min(ys[3],ys[2]-gap);
 if(clock[0]!==null)tag(Math.min(a,bottom-3),ys[0],'Dawn  '+hm(clock[0])+' · '+duration(durations[0]),'#d5ceff');
 tag(Math.max(ys[1],(ys[1]+ys[2])/2+gap),ys[1],'Sunrise  '+hm(clock[1]),'#ffcb84');
 const mid=(ys[1]+ys[2])/2;
 tag(mid,mid,'Daylight  '+duration(durations[1]),'#50361c',true);
 if(ys[1]-ys[2]>45)for(const k of [1,2])for(const dx of [-4,4])line(c,x,ys[k]+(k===1?-6:6),x+dx,ys[k]+(k===1?-12:12),'#513523',2);
 tag(Math.min(ys[2],mid-gap),ys[2],'Sunset  '+hm(clock[2]),'#ffa78a');
 if(clock[3]!==null)tag(Math.max(b,topY+3),ys[3],'Dusk  '+hm(clock[3])+' · '+duration(durations[2]),'#d5ceff');
 if(clock[3]===null||ys[3]-topY>12){disk(c,x,topY,6,'#fff');disk(c,x,topY,3,'#334155')}
 drawCurrentTime();
}
const key='sunclock.settings';
let saved={};
try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
monthly=saved.monthly===true;
twilight=[6,12,18].includes(saved.twilight)?saved.twilight:18;
$('twilight').value=twilight;
const regions=new Intl.DisplayNames(['en'],{type:'region'});
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ø/g,'o');
const cityKey=r=>r.slice(0,4).join('|');
let city=cities.find(r=>cityKey(r)===saved.city)||cities.find(r=>r[0]==='Budapest');
function save(){
 try{localStorage.setItem(key,JSON.stringify({city:cityKey(city),twilight,monthly,date:selected===today?'today':selected}))}catch{}
}
function applyCity(row){
 locate(row);city=row;
 $('city').textContent=row[0];
 $('place').title=row[0]+', '+regions.of(row[1])+' · '+row[4];
 $('coords').textContent=row[0]+' ('+lat+'°, '+lng+'°) · '+row[4];
}
applyCity(city);
const search=$('query'),menu=$('cities'),results=$('results');
function closeCities(){
 menu.hidden=true;$('place').setAttribute('aria-expanded','false');
}
const aliases={Vienna:'Wien',Munich:'München',Rome:'Roma',Prague:'Praha',Athens:'Athina',Cologne:'Köln',Lisbon:'Lisboa',Kyiv:'Kiev',London:'UK','New York':'NYC',Beijing:'Peking',Mumbai:'Bombay'};
const cityIndex=cities.map(row=>{
  const [name,cc,,,,state,,ascii]=row;
  const terms=[name,ascii,aliases[name]||''].map(normalize);
  return {row,terms,full:terms.join(' ')+' '+normalize(regions.of(cc))+' '+cc.toLowerCase()+' '+state.toLowerCase()};
});
function listCities(){
 const q=normalize(search.value.trim());
 const matches=[],rest=[];
 for(const {row,terms,full} of cityIndex){
   if(terms.some(t=>t.startsWith(q)))matches.push(row);
   else if(full.includes(q))rest.push(row);
   if(matches.length>=80)break;
 }
 results.replaceChildren();
 const rows=q?[...matches,...rest]:[city,...cities.filter(r=>r!==city)];
 for(const row of rows.slice(0,80)){
   const btn=document.createElement('button'),country=document.createElement('small');
   btn.textContent=row[0];country.textContent=(row[1]==='US'?row[5]+', ':'')+regions.of(row[1]);btn.append(country);
   if(city===row)btn.className='current';
   btn.onclick=()=>{
     applyCity(row);closeCities();$('place').focus();
     updateClock(true);
   };
   results.append(btn);
 }
 if(!rows.length)results.textContent='No matching cities';
 results.scrollTop=0;
}
$('place').onclick=()=>{
 if(!menu.hidden)return closeCities();
 menu.hidden=false;$('place').setAttribute('aria-expanded','true');search.value='';listCities();search.focus();
};
search.oninput=listCities;
menu.onkeydown=e=>{
 if(e.key==='Escape'){closeCities();$('place').focus()}
 if(e.key==='Enter'&&e.target===search){e.preventDefault();results.querySelector('button')?.click()}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault();
  (e.key==='ArrowDown'?(e.target===search?results.firstElementChild:e.target.nextElementSibling):e.target.previousElementSibling||search)?.focus();
 }
};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.location'))closeCities()});
$('twilight').onchange=e=>{twilight=Number(e.target.value);select(selected,true)};

const chart=$('cursor'),min=Date.UTC(1900,0),max=Date.UTC(2099,11,31);
function select(date,refresh=false){
 selected=clamp(date,min,max);
 const dt=new Date(selected),year=dt.getUTCFullYear(),month=monthly?dt.getUTCMonth():0;
 const first=Date.UTC(year,month);
 if(first!==start||refresh){
   start=first;
   const count=(Date.UTC(year,month+(monthly?1:12))-start)/DAY;
   days=Array.from({length:count},(_,i)=>solar(start+i*DAY));
   $('period').textContent=monthly?fmt(selected,{month:'short',year:'numeric'}):String(year);
   chart.setAttribute('aria-valuemin',1);chart.setAttribute('aria-valuemax',count);
   backdrop();
 }
 const i=(selected-start)/DAY,{clock,durations}=days[i];
 $('dateText').textContent=fmt(selected,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
 $('picker').value=dt.toISOString().slice(0,10);
 $('prev').disabled=selected===min;$('next').disabled=selected===max;
 chart.setAttribute('aria-valuenow',i+1);
 chart.setAttribute('aria-valuetext',$('dateText').textContent);
 $('rise').textContent=clock[1]===null?'—':hm(clock[1]);$('set').textContent=clock[2]===null?'—':hm(clock[2]);
 $('lengthOfDay').innerHTML=duration(durations[1]).replace(/h|m/g,'<small>$&</small>');
 for(const k of [0,2])$(k?'evening':'morning').innerHTML=!Number.isFinite(durations[k])?(days[i].polar?(clock[k?3:0]===null?'No crossing':(k?'Dusk ':'Dawn ')+hm(clock[k?3:0])):(k?'No dusk':'No dawn')):hm(clock[k])+' → '+hm(clock[k+1])+'<b>'+duration(durations[k])+'</b>';
 overlay();save();
}
function updateClock(refresh=false){
 const stamp=localTime.format(Date.now());
 const date=Date.parse(stamp.slice(0,10));
 const clockText=stamp.slice(11);
 const minute=Number(clockText.slice(0,2))*60+Number(clockText.slice(3));
 const clockChanged=minute!==currentMinute;
 currentMinute=minute;
 $('now').textContent=clockText;
 if(refresh||date!==today){
   const follow=selected===today;
   today=date;
   select(follow?today:selected,refresh);
 }else if(clockChanged){
   overlay();
 }
}
selected=saved.date==='today'||!Number.isFinite(saved.date)?undefined:saved.date;
$('month').setAttribute('aria-pressed',monthly);$('year').setAttribute('aria-pressed',!monthly);
updateClock();setInterval(updateClock,10000);
document.addEventListener('visibilitychange',()=>updateClock());
new ResizeObserver(()=>{backdrop();overlay()}).observe(chart);
$('info').onclick=()=>document.querySelector('dialog').showModal();
$('picker').onchange=e=>{if(e.target.value)select(Date.parse(e.target.value))};
$('prev').onclick=()=>select(selected-DAY);
$('next').onclick=()=>select(selected+DAY);
$('today').onclick=()=>select(today);
for(const id of ['month','year'])$(id).onclick=()=>{
 monthly=id==='month';
 $('month').setAttribute('aria-pressed',monthly);$('year').setAttribute('aria-pressed',!monthly);
 select(selected,true);
};
function drag(e){
 const f=(e.clientX-chart.getBoundingClientRect().left-left)/(right-left);
 select(start+Math.round(clamp(f,0,1)*(days.length-1))*DAY);
}
chart.onpointerdown=e=>{if(e.isPrimary&&e.button===0){chart.setPointerCapture(e.pointerId);drag(e)}};
chart.onpointermove=e=>{if(e.isPrimary&&chart.hasPointerCapture(e.pointerId))drag(e)};
window.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&['+','=','-','0'].includes(e.key))e.preventDefault();
 if(['INPUT','SELECT'].includes(e.target.tagName)||!$('cities').hidden||document.querySelector('dialog').open)return;
 if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();select(selected+(e.key==='ArrowRight'?DAY:-DAY))}
});
for(const event of ['gesturestart','gesturechange','gestureend','dblclick','selectstart','touchmove','wheel'])
 document.addEventListener(event,e=>{
  if(event==='wheel'?!e.ctrlKey:event==='touchmove'&&e.touches.length<2)return;
  e.preventDefault();
 },{passive:false});
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js');
