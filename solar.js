'use strict';
// Times are UTC minutes relative to the selected civil date's UTC midnight.
// Iterate the solar position at each crossing (NOAA/Meeus solar equations).
const DAY = 86400000;
let lat,lng,localTime,twilight;
function locate(row){
  lat=row[2];lng=row[3];
  const zone=row[4];
localTime = new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
}
const rad = Math.PI/180, sin = a=>Math.sin(rad*a), cos = a=>Math.cos(rad*a);
function solarPosition(instant){
  const t = (instant/DAY - 10957.5)/36525;
  const L = (280.46646+t*(36000.76983+0.0003032*t))%360;
  const M = 357.52911+t*(35999.05029-0.0001537*t);
  const e = 0.016708634-t*(0.000042037+0.0000001267*t);
  const omega = 125.04-1934.136*t;
  const tilt = 23.4392911-0.01300417*t+0.00256*cos(omega);
  const lon = L+(1.914602-0.004817*t)*sin(M)+(0.019993-0.000101*t)*sin(2*M)+0.000289*sin(3*M)-0.00569-0.00478*sin(omega);
  return {L,M,e,tilt,lon};
}
function seasonalDates(year){
  const events=[
    [2,0,'Mar equinox'],[5,90,'Jun solstice'],
    [8,180,'Sep equinox'],[11,270,'Dec solstice']
  ];
  return events.map(([month,longitude,label])=>{
    let before=Date.UTC(year,month,17),after=Date.UTC(year,month,25);
    // Find when the Sun reaches the event's apparent ecliptic longitude.
    while(after-before>1000){
      const midpoint=(before+after)/2;
      const difference=((solarPosition(midpoint).lon-longitude+180)%360+360)%360-180;
      if(difference<0)before=midpoint;
      else after=midpoint;
    }
    const localDate=localTime.format((before+after)/2).slice(0,10);
    return {date:Date.parse(localDate),label};
  });
}
function solarCoordinates(instant){
  const {L,M,e,tilt,lon}=solarPosition(instant);
  const dec=Math.asin(sin(tilt)*sin(lon))/rad;
  const y=Math.tan(tilt*rad/2)**2;
  const eq=4/rad*(y*sin(2*L)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L)-0.5*y*y*sin(4*L)-1.25*e*e*sin(2*M));
  return {dec,eq};
}
function sunAltitude(instant){
  const {dec,eq}=solarCoordinates(instant);
  const utcMinutes=(instant%DAY+DAY)%DAY/60000;
  const angle=(utcMinutes+eq+4*lng)/4-180;
  const sine=sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(angle);
  return Math.asin(Math.max(-1,Math.min(1,sine)))/rad;
}
function crossing(date, elevation, direction){
  let minutes = 720-4*lng + direction*360;
  for(let i=0;i<4;i++){
    const {dec,eq}=solarCoordinates(date+minutes*60000);
    if(direction===0)return {noon:720-4*lng-eq,dec};
    const angle = Math.acos((sin(elevation)-sin(lat)*sin(dec))/(cos(lat)*cos(dec)))/rad;
    minutes = 720-4*lng-eq+direction*4*angle;
  }
  return minutes;
}
function solar(date){
  // Align solar noon to the calendar day, including cities across the date line.
  const dayOf=m=>Date.parse(localTime.format(m).slice(0,10));
  const base=date+(date-dayOf(date+(720-4*lng)*60000));
  const {noon,dec}=crossing(base,0,0);
  const events=[crossing(base,-twilight,-1),crossing(base,-50/60,-1),crossing(base,-50/60,1),crossing(base,-twilight,1)];
  function wall(m){
    if(!Number.isFinite(m))return null;
    const stamp=localTime.format(base+Math.floor(m)*60000);
    return (Date.parse(stamp.slice(0,10))-date)/60000+Number(stamp.slice(11,13))*60+Number(stamp.slice(14));
  }
  const clock=events.map(wall);
  const durations=events.slice(1).map((m,i)=>Math.round(m-events[i]));
  const polarDay=90-Math.abs(lat-dec)>-50/60;
  const polar=clock[1]===null||clock[2]===null;
  if(polar)durations[1]=polarDay?1440:0;
  const center=wall(noon);
  const plot=[clock[0]??Math.min(0,center-720),clock[1]??(polarDay?center-720:center),
              clock[2]??(polarDay?center+720:center),clock[3]??Math.max(1440,center+720)];
  // Avoid reversing the painted bands during a clock change.
  for(let i=1;i<4;i++)plot[i]=Math.max(plot[i],plot[i-1]);
  return {clock,durations,plot,polar,polarDay,base,events,noon,night:90-Math.abs(lat-dec)<-twilight};
}
