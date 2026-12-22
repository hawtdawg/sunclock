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
let today,selected,view="year",start,days=[],w,h,left,right,topY,bottom;
const X=i=>left+(right-left)*i/(days.length-1);
let low=0,high=1440;
const Y=m=>bottom-(bottom-topY)*(m-low)/(high-low);
const todayColor='#d97b3a';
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
   line(c,x,topY,x,bottom,'#94939d');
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
   if(view==='month'?i%(compact?7:3)===0:dt.getUTCDate()===1){
     let x=X(i);
     if(view==='year')x=X(i-.5);
     line(c,x,topY,x,bottom,'#ffffff25');
     const mid=view==='month'?x:X(i+(new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate()-1)/2);
     labels.push([mid,view==='month'?i+1:fmt(dt,{month:compact?'narrow':'short'})]);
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
   line(c,tx,topY,tx,bottom,todayColor,1.5);
   c.setLineDash([]);
 }
 line(c,x,topY,x,bottom,'#fff',1.5);

 function drawCurrentTime(){
   if(!todayVisible)return;
   const y=Y(currentMinute);
   disk(c,tx,y,8.5,'#000');
   disk(c,tx,y,6.5,todayColor);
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
 drawCurrentTime();
}
const key='sunclock.settings';
let saved={};
try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
const views=['year','month','day'];
view=views.includes(saved.view)?saved.view:(saved.monthly===true?'month':'year');
twilight=[6,12,18].includes(saved.twilight)?saved.twilight:18;
$('twilight').value=twilight;
const regions=new Intl.DisplayNames(['en'],{type:'region'});
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ø/g,'o');
const cityKey=r=>r.slice(0,4).join('|');
let city=cities.find(r=>cityKey(r)===saved.city)||cities.find(r=>r[0]==='Budapest');
function save(){
 try{localStorage.setItem(key,JSON.stringify({city:cityKey(city),twilight,view,date:selected===today?'today':selected}))}catch{}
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
function localWallMinute(date,instant){
 const stamp=localTime.format(instant);
 return (Date.parse(stamp.slice(0,10))-date)/60000+Number(stamp.slice(11,13))*60+Number(stamp.slice(14));
}
function instantAtWallMinute(date,minute){
 let instant=date+minute*60000;
 for(let i=0;i<3;i++)instant+=(minute-localWallMinute(date,instant))*60000;
 return instant;
}
const dayPath=$('day-path');
let dayGeometry;
let scrubPosition=null;

function dayText(x,y,value,color='#aebed3',size=10,anchor='middle'){
 return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}" font-size="${size}">${value}</text>`;
}

function positionTimeCursor(){
 const cursor=$('time-cursor');
 const guide=$('time-guide');
 if(!cursor||!dayGeometry)return;
 dayPath.querySelectorAll('.day-tick,.angle-tick').forEach(tick=>tick.removeAttribute('visibility'));
 if(scrubPosition===null){cursor.replaceChildren();guide.replaceChildren();return}
 const {start,end,x,y,left,bottom,radius,width}=dayGeometry;
 const instant=start+scrubPosition*(end-start);
 const altitude=sunAltitude(instant);
 const cx=x(instant),cy=y(altitude);
 const minute=localWallMinute(selected,instant);
 const time=minute===1440?'24:00':hm(minute);
 const size=time.length>5?62:46;
 const center=clamp(cx,size/2,width-size/2);
 dayPath.querySelectorAll('.day-tick').forEach(tick=>{
   if(Math.abs(Number(tick.getAttribute('x'))-center)<size/2+18)tick.setAttribute('visibility','hidden');
 });
 const ringRadius=radius+2;
 const angle=(Math.round(altitude*10)/10).toFixed(1).replace('-', '−')+'°';
 const angleWidth=left-3;
 dayPath.querySelectorAll('.angle-tick').forEach(tick=>{
   if(Math.abs(Number(tick.getAttribute('y'))-3-cy)<17)tick.setAttribute('visibility','hidden');
 });
 guide.innerHTML=`<path d="M${cx} ${cy+ringRadius}V${bottom} M${left} ${cy}H${Math.max(left,cx-ringRadius)}" stroke="#fff" stroke-linecap="butt" stroke-dasharray="4 3" stroke-width="1.8" style="filter:drop-shadow(0 1px 1px #141727)"/>`;
 cursor.innerHTML=`<g stroke-dasharray="4 3" fill="none" stroke="#fff" stroke-width="1.8" style="filter:drop-shadow(0 1px 1px #141727)">
 <circle cx="${cx}" cy="${cy}" r="${ringRadius}"/></g>
 <rect x="${center-size/2}" y="${bottom+3}" width="${size}" height="22" rx="6" fill="#ffca91"/>
 ${dayText(center,bottom+18,time,'#302116',12).replace('<text ','<text class="cursor-time" ')}
 <rect x="0" y="${cy-11}" width="${angleWidth}" height="22" rx="6" fill="#ffca91"/>
 ${dayText(angleWidth/2,cy+4,angle,'#302116',11).replace('<text ','<text class="cursor-angle" ')}`;
}
function scrubDay(event){
 if(!event.isPrimary||!dayGeometry)return;
 const {left,right}=dayGeometry;
 scrubPosition=clamp((event.clientX-dayPath.getBoundingClientRect().left-left)/(right-left),0,1);
 positionTimeCursor();
}
dayPath.onpointerdown=event=>{
 if(event.isPrimary){dayPath.setPointerCapture(event.pointerId);scrubDay(event)}
};
dayPath.onpointermove=scrubDay;
dayPath.onpointerleave=event=>{
 if(event.pointerType==='mouse'&&!dayPath.hasPointerCapture(event.pointerId)){
   scrubPosition=null;
   positionTimeCursor();
 }
};
function clearTimeCursor(){
 scrubPosition=null;
 positionTimeCursor();
}
dayPath.onpointerup=event=>{
 if(event.isPrimary&&event.pointerType==='touch')clearTimeCursor();
};
dayPath.onpointercancel=clearTimeCursor;

function outlinedLine(path,color,dashed=false){
 const dash=dashed?' stroke-dasharray="4 4"':'';
 return `<path d="${path}" fill="none" stroke="#151b2a" stroke-width="3.3"${dash}/>
 <path d="${path}" fill="none" stroke="${color}" stroke-width="1.35"${dash}/>`;
}
function curvePath(curve){
 return curve.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join('');
}

function dayLabels(points,width,top,bottom,radius,compact,curve){
 const height=compact?29:36;
 const boxes=[];
 const disks=points.map(p=>({x:p.cx-radius,y:p.cy-radius,w:2*radius,h:2*radius}));
 const overlaps=(a,b,gap)=>a.x<b.x+b.w+gap&&b.x<a.x+a.w+gap&&a.y<b.y+b.h+gap&&b.y<a.y+a.h+gap;
 const inside=(p,b)=>p.x>b.x-2&&p.x<b.x+b.w+2&&p.y>b.y-2&&p.y<b.y+b.h+2;
 const order=['Solar noon','Sunrise','Sunset','Dawn','Dusk','Now'];
 const ordered=[...points].sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name));
 const leaders=[],labels=[];
 for(const point of ordered){
   const {cx,cy,name,below,color,value}=point;
   const w=(name==='Solar noon'?78:60)+(compact?0:24);
   const preferred=name==='Solar noon'?1:cx<width/2?-1:1;
   const options=[];
   for(const side of [preferred,-preferred]){
     for(const vertical of [below?1:-1,below?-1:1]){
       const maxLength=Math.min(side>0?width-cx-w-5:cx-w-5,vertical>0?bottom-height/2-cy:cy-top-height/2);
       for(let length=(name==='Now'?radius/Math.SQRT2+1:radius+3);length<=maxLength;length+=5){
         const y=cy+vertical*length;
         const elbow=cx+side*length;
         for(const run of [7,15,28,44,65,90,120]){
           const edge=elbow+side*run;
           const box={x:side===1?edge:edge-w,y:y-height/2,w,h:height};
           if(box.x<1||box.x+w>width-1)break;
           if(boxes.some(b=>overlaps(box,b,4)))continue;
           if(disks.some(d=>overlaps(box,d,2)))continue;
           const crosses=curve.some(p=>inside(p,box));
           const score=length+run+(crosses?100:0)+(side===preferred?0:20)+(vertical===(below?1:-1)?0:12);
           options.push({box,score,elbow,edge,y,side,vertical});
           if(!crosses)break;
         }
       }
     }
   }
   if(name==='Now'&&!options.length){
     // Use an open spot and a short vertical jog when a single elbow cannot fit.
     for(let row=top;row<bottom-height;row+=5){
       for(let col=2;col<width-w;col+=5){
         const box={x:col,y:row,w,h:height};
         if(boxes.some(b=>overlaps(box,b,4))||disks.some(d=>overlaps(box,d,2)))continue;
         const side=col+w/2>cx?1:-1;
         const edge=side===1?col:col+w;
         const y=row+height/2;
         const vertical=y>=cy?1:-1;
         const elbow=cx+side*(radius+2);
         const score=Math.hypot(edge-cx,y-cy)+(curve.some(p=>inside(p,box))?100:0);
         options.push({box,score,elbow,edge,y,side,vertical,jog:true});
       }
     }
   }
   const best=options.sort((a,b)=>a.score-b.score)[0];
   if(!best)continue;
   const {box,elbow,edge,y,side,vertical,jog}=best;
   boxes.push(box);
   const inset=(radius+.8)/Math.SQRT2;
   const start=`M${cx+side*inset} ${cy+vertical*inset}`;
   const path=jog?`${start}L${elbow} ${cy+vertical*(radius+2)}V${y}H${edge}`:`${start}L${elbow} ${y}H${edge}`;
   leaders.push(`<g>${outlinedLine(path,color)}</g>`);
   labels.push(`<g class="event-label"><rect x="${box.x}" y="${box.y}" width="${w}" height="${height}" rx="6" fill="#101a2bf5"/>
   ${dayText(box.x+w/2,box.y+height*.4,name,color,compact?10:12)}
   ${dayText(box.x+w/2,box.y+height*.82,value,'#fff',compact?10:12)}</g>`);
 }
 return leaders.join('')+labels.join('');
}
function renderDay({clock,base,events,noon,polar,polarDay,night}){
 const {width,height}=dayPath.getBoundingClientRect();
 if(width<100||height<100)return;
 const compact=width<570||height<300;
 const left=compact?42:46,right=width-10,top=8,bottom=height-29;
 const noonInstant=base+noon*60000;
 const points=[
   {name:'Dawn',instant:base+events[0]*60000,minute:clock[0],below:true,color:'#d5ceff'},
   {name:'Sunrise',instant:base+events[1]*60000,minute:clock[1],color:'#ffcb84'},
   {name:'Solar noon',instant:noonInstant,minute:localWallMinute(selected,noonInstant),color:'#ffe29b'},
   {name:'Sunset',instant:base+events[2]*60000,minute:clock[2],color:'#ffa78a'},
   {name:'Dusk',instant:base+events[3]*60000,minute:clock[3],below:true,color:'#d5ceff'}
 ].filter(p=>Number.isFinite(p.instant));
 const midnight=instantAtWallMinute(selected,0),nextMidnight=instantAtWallMinute(selected,1440);
 const instants=points.map(p=>p.instant);
 const halfSpan=Math.max(noonInstant-midnight,nextMidnight-noonInstant,...instants.map(t=>Math.abs(t-noonInstant)));
 const start=noonInstant-halfSpan,end=noonInstant+halfSpan;
 const samples=Array.from({length:193},(_,i)=>start+(end-start)*i/192);
 const altitudes=samples.map(sunAltitude);
 const low=Math.min(-15,Math.min(...altitudes)-4);
 const high=Math.max(15,Math.max(...altitudes)+5);
 const x=t=>left+(right-left)*(t-start)/(end-start);
 const radius=compact?8:11;
 const chartTop=top+(compact?10:14);
 const y=alt=>chartTop+radius+(bottom-chartTop-2*radius)*(high-alt)/(high-low);
 const horizon=y(0);
 dayGeometry={start,end,x,y,left,right,bottom,radius,width};
 const curve=samples.map((t,i)=>({x:x(t),y:y(altitudes[i])}));
 const path=curvePath(curve);
 const fractions=events.map((m,i)=>Number.isFinite(m)?(base+m*60000-start)/(end-start):i<2?0:1);
 const [dawn,rise,set,dusk]=fractions;
 const morning=clock[0]===null?'#514c80':'#19294b';
 const evening=clock[3]===null?'#514c80':'#19294b';
 let stops=[[0,clock[0]===null?morning:'#0a1427'],[dawn,morning],[(dawn+rise)/2,'#74669f'],[rise,'#ffb37b'],[(rise+set)/2,'#ffe19a'],[set,'#ff9870'],[(set+dusk)/2,'#845f91'],[dusk,evening],[1,clock[3]===null?evening:'#0a1427']];
 if(polar)stops=polarDay?[[0,'#ffd092'],[.5,'#ffe19a'],[1,'#ffd092']]:night?[[0,'#101d35']]:[[0,'#0a1427'],[dawn,morning],[.5,'#a87590'],[dusk,evening],[1,'#0a1427']];
 let markup=`<defs><linearGradient id="daily-sky">${stops.map(([offset,color])=>`<stop offset="${offset}" stop-color="${color}"/>`).join('')}</linearGradient>
 <clipPath id="below"><rect width="${width}" y="${horizon}" height="${bottom-horizon+radius}"/></clipPath>
 <clipPath id="above"><rect x="0" y="0" width="${width}" height="${horizon}"/></clipPath></defs>
 <rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}" rx="8" fill="url(#daily-sky)"/>`;
 for(let degrees=Math.ceil(low/30)*30;degrees<=high;degrees+=30){
   const lineY=y(degrees);
   if(degrees)markup+=`<path d="M${left} ${lineY}H${right}" stroke="#25304940" stroke-width="1"/>`;
   markup+=dayText(left-4,lineY+3,degrees+'°','#aebed3',compact?9:11,'end').replace('<text ','<text class="angle-tick" ');
 }
 const step=width>=1050?1:width>=575?2:width>=340?3:4;
 let lastTick=-Infinity,lastLabel=-Infinity;
 for(let hour=0;hour<=24;hour++){
   const tickX=x(instantAtWallMinute(selected,hour*60));
   if(tickX<=lastTick+1)continue;
   lastTick=tickX;
   markup+=`<path d="M${tickX} ${bottom-4}V${bottom}" stroke="#e0e5f8" stroke-width="1"/>`;
   if(hour%step===0){
     const labelX=clamp(tickX,15,width-16);
     if(labelX-lastLabel<(compact?29:36))continue;
     lastLabel=labelX;
     markup+=dayText(labelX,height-10,pad(hour)+':00','#aebed3',compact?9:11).replace('<text ','<text class="day-tick" ');
   }
 }
 markup+=`<path class="sun-curve" d="${path}" clip-path="url(#below)" fill="none" stroke="#e0d3ff" stroke-width="1.7" stroke-dasharray="4 4"/>
 <path class="sun-curve" d="${path}" clip-path="url(#above)" fill="none" stroke="#603b2b" stroke-width="2.3" stroke-dasharray="none"/>`;
 for(const point of points){
   point.cx=x(point.instant);
   point.cy=y(sunAltitude(point.instant));
   point.value=hm(point.minute)+(point.name==='Solar noon'?' · '+Math.round(sunAltitude(point.instant))+'°':'');
 }
 for(const {cx,cy,color} of points){
   markup+=`<g><circle cx="${cx}" cy="${cy}" r="${radius}" fill="${color}" stroke="#221f32" stroke-width="1.7"/>`;
   if(Math.abs(cy-horizon)<radius){
     markup+=`<ellipse cx="${cx}" cy="${cy}" rx="${radius-1}" ry="${radius-1}" clip-path="url(#below)" fill="#32263d" opacity=".54"/>`;
   }
   markup+='</g>';
 }
 const now=Date.now();
 if(selected===today&&now>=start&&now<=end){
   const currentSun={name:'Now',cx:x(now),cy:y(sunAltitude(now)),value:hm(currentMinute),color:'#ffad72'};
   points.push(currentSun);
   markup+=`<circle cx="${currentSun.cx}" cy="${currentSun.cy}" r="${radius}" fill="${todayColor}" stroke="#000" stroke-width="2"><title>Current Sun position</title></circle>`;
 }
 markup+=`<path id="day-horizon" d="M${left} ${horizon}H${right}" stroke="#000" stroke-width="1.75"/>`;
 markup+=dayLabels(points,width,chartTop+2,bottom,radius,compact,curve);
 dayPath.setAttribute('viewBox',`0 0 ${width} ${height}`);
 dayPath.setAttribute('aria-label','Sun altitude across the day. '+points.map(p=>p.name+' '+p.value).join(', '));
 dayPath.innerHTML=markup+'<g id="time-guide"></g><g id="time-cursor"></g>';
 positionTimeCursor();
}
const yearScrubber=$('year-scrubber');
function syncYearScrubber(year){
 const first=Date.UTC(year,0,1);
 const last=(Date.UTC(year+1,0,1)-first)/DAY-1;
 const value=(selected-first)/DAY;
 if(yearScrubber.dataset.year!==String(year)){
   yearScrubber.dataset.year=year;
   yearScrubber.max=last;
   $('scrubber-year').textContent=year;
   const boundaries=Array.from({length:13},(_,month)=>Math.min(last,(Date.UTC(year,month,1)-first)/DAY));
   const markers=boundaries.map(day=>{
     const tick=document.createElement('i');
     tick.className='month-divider';
     tick.style.left=(day/last*100)+'%';
     return tick;
   });
   const labels=boundaries.slice(0,-1).map((day,month)=>{
     const label=document.createElement('span');
     label.textContent=fmt(first+day*DAY,{month:'short'});
     label.style.left=((day+boundaries[month+1])/2/last*100)+'%';
     return label;
   });
   $('scrubber-months').replaceChildren(...labels,...markers);
 }
 yearScrubber.value=value;
 yearScrubber.style.setProperty('--year-progress',(value/last*100)+'%');
 $('scrubber-date').textContent=fmt(selected,{month:'short',day:'numeric'});
 yearScrubber.setAttribute('aria-valuetext',$('dateText').textContent);
}
function selectScrubberDay(){
 const first=Date.UTC(Number(yearScrubber.dataset.year),0,1);
 const date=first+yearScrubber.valueAsNumber*DAY;
 if(date!==selected)select(date);
}
yearScrubber.addEventListener('input',selectScrubberDay);
function seekScrubber(event){
 const rect=yearScrubber.getBoundingClientRect();
 const position=clamp((event.clientX-rect.left-8)/(rect.width-16),0,1);
 yearScrubber.value=Math.round(position*Number(yearScrubber.max));
 selectScrubberDay();
}
yearScrubber.addEventListener('pointerdown',event=>{
 if(!event.isPrimary||event.button!==0)return;
 event.preventDefault();
 yearScrubber.setPointerCapture(event.pointerId);
 seekScrubber(event);
});
yearScrubber.addEventListener('pointermove',event=>{
 if(yearScrubber.hasPointerCapture(event.pointerId))seekScrubber(event);
});

function select(date,refresh=false){
 scrubPosition=null;
 selected=clamp(date,min,max);
 const dt=new Date(selected),year=dt.getUTCFullYear(),month=dt.getUTCMonth();
 const monthView=view==='month';
 const first=view==='day'?selected:Date.UTC(year,monthView?month:0);
 if(first!==start||refresh){
   start=first;
   const count=view==='day'?1:(Date.UTC(year+(monthView?0:1),monthView?month+1:0)-start)/DAY;
   days=Array.from({length:count},(_,i)=>solar(start+i*DAY));
   $('period').textContent=view==='day'?'Sun path':monthView?fmt(selected,{month:'short',year:'numeric'}):String(year);
   chart.setAttribute('aria-valuemin',1);chart.setAttribute('aria-valuemax',count);
   if(view!=='day')backdrop();
 }
 const i=(selected-start)/DAY,solarDay=days[i],{clock,durations}=solarDay;
 $('dateText').textContent=fmt(selected,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
 $('picker').value=dt.toISOString().slice(0,10);
 $('prev').disabled=selected===min;$('next').disabled=selected===max;
 chart.setAttribute('aria-valuenow',i+1);
 chart.setAttribute('aria-valuetext',$('dateText').textContent);
 $('rise').textContent=clock[1]===null?'—':hm(clock[1]);$('set').textContent=clock[2]===null?'—':hm(clock[2]);
 $('lengthOfDay').innerHTML=duration(durations[1]).replace(/h|m/g,'<small>$&</small>');
 for(const [index,period] of [[0,'morning'],[2,'evening']]){
   const minutes=durations[index];
   const start=clock[index],end=clock[index+1];
   const singleCrossing=index===0?start:end;
   const event=index===0?'Dawn':'Dusk';
   const hasRange=Number.isFinite(minutes);
   const readout=$(period);
   readout.textContent=hasRange?hm(start)+' → '+hm(end):singleCrossing===null?'No '+event.toLowerCase():event+' '+hm(singleCrossing);
   if(hasRange){
     const length=document.createElement('b');
     length.textContent=duration(minutes);
     readout.append(length);
   }
 }
 if(view==='day'){
   syncYearScrubber(year);
   renderDay(solarDay);
 }else overlay();
 save();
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
   if(view==='day')renderDay(days[0]);
   else overlay();
 }
}
selected=saved.date==='today'||!Number.isFinite(saved.date)?undefined:saved.date;
syncView();
updateClock();setInterval(updateClock,10000);
document.addEventListener('visibilitychange',()=>updateClock());
new ResizeObserver(()=>{if(view!=='day'){backdrop();overlay()}}).observe(chart);
new ResizeObserver(()=>{if(view==='day')renderDay(days[0])}).observe($('day-plot'));
$('info').onclick=()=>document.querySelector('dialog').showModal();
const dateSelector=$('date-selector');
let dateGesture=null;
let suppressDateClickUntil=0;
dateSelector.addEventListener('pointerdown',event=>{
 if(!event.isPrimary||event.button!==0)return;
 suppressDateClickUntil=0;
 dateGesture={pointer:event.pointerId,x:event.clientX,y:event.clientY,date:selected,active:false};
});
dateSelector.addEventListener('pointermove',event=>{
 if(!dateGesture||event.pointerId!==dateGesture.pointer)return;
 const dx=dateGesture.x-event.clientX;
 if(!dateGesture.active){
   if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(event.clientY-dateGesture.y))return;
   dateGesture.active=true;
   dateSelector.setPointerCapture(event.pointerId);
 }
 event.preventDefault();
 const offset=Math.sign(dx)*Math.floor(Math.abs(dx)/14);
 const date=clamp(dateGesture.date+offset*DAY,min,max);
 if(date!==selected)select(date);
});
function endDateSwipe(event){
 if(!dateGesture||event.pointerId!==dateGesture.pointer)return;
 if(dateGesture.active)suppressDateClickUntil=performance.now()+400;
 dateGesture=null;
}
dateSelector.addEventListener('pointerup',endDateSwipe);
dateSelector.addEventListener('pointercancel',endDateSwipe);
dateSelector.addEventListener('pointerleave',event=>{
 if(dateGesture&&!dateGesture.active)endDateSwipe(event);
});
dateSelector.addEventListener('click',event=>{
 if(performance.now()<suppressDateClickUntil){event.preventDefault();event.stopPropagation()}
},true);
$('picker').onchange=e=>{if(e.target.value)select(Date.parse(e.target.value))};
$('prev').onclick=()=>select(selected-DAY);
$('next').onclick=()=>select(selected+DAY);
$('today').onclick=()=>select(today);
function syncView(){
 for(const id of views)$(id).setAttribute('aria-pressed',id===view);
 $('range-plot').hidden=view==='day';
 $('day-plot').hidden=view!=='day';
 $('day-scrubber').hidden=view!=='day';
 $('period').classList.toggle('day-heading',view==='day');
}
for(const id of views)$(id).onclick=()=>{
 if(view===id)return;
 view=id;
 syncView();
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
