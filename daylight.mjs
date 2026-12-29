// All clocks describe the same instant in Tel Aviv. The solar calculation
// works directly from UTC. Civil time and DST come from the timezone database.
const local = new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Jerusalem',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'
});
let saved=-1, hour=0;
export function cityHour(ms=Date.now()){
  const s=Math.floor(+ms/1000);
  if(s!==saved){
    const [h,m,t]=local.format(s*1000).split(':').map(Number);
    hour=h+m/60+t/3600;saved=s;
  }
  return hour;
}
export function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);
}
export function sunPos(d,lat=32.08,lon=34.78){ // azimuth clockwise from north
  const rad=Math.PI/180,n=(+d)/86400000+2440587.5-2451545;
  const L=(280.46+.9856474*n)%360,g=((357.528+.9856003*n)%360)*rad;
  const lam=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*rad,eps=(23.439-.0000004*n)*rad;
  const dec=Math.asin(Math.sin(eps)*Math.sin(lam)),ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam));
  const H=(((18.697374558+24.06570982441908*n)%24)*15+lon)*rad-ra;
  const el=Math.asin(Math.sin(lat*rad)*Math.sin(dec)+Math.cos(lat*rad)*Math.cos(dec)*Math.cos(H));
  const az=Math.atan2(-Math.sin(H),Math.tan(dec)*Math.cos(lat*rad)-Math.sin(lat*rad)*Math.cos(H));
  return {az:(az+2*Math.PI)%(2*Math.PI),el};
}
// The evening sky stays bright after direct sunlight is gone. A cool fill
// takes over below twilight. It is an artistic fill, not a lunar ephemeris.
export function daylight(d=Date.now()){
  const {az,el}=sunPos(d),deg=el*180/Math.PI;
  const twilight=smooth(-10,1.5,deg),day=smooth(1.5,21,deg);
  const direct=smooth(-.85,7.5,deg),moon=1-smooth(-10,-1.5,deg);
  const e=Math.max(el,.015),c=Math.cos(e);
  const dir=[c*Math.sin(az),Math.sin(e),-c*Math.cos(az)];
  const fill=[.4,.8,-.3];
  const axis=dir.map((v,i)=>v*(1-moon)+fill[i]*moon);
  const len=Math.hypot(...axis);
  return {deg,twilight,day,direct,moon,dir:axis.map(x=>x/len),sun:dir,
    night:1-smooth(-8,6,deg),lamps:1-smooth(-5.5,4,deg)};
}
const rainCodes=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);
export function weatherState(w){
  const wet=Math.max(0,Number(w?.precipitation)||0),showers=rainCodes.has(w?.weather_code);
  const rain=wet||showers?Math.min(1,.18+.43*Math.sqrt(wet||.12)):0;
  const cloud=Math.max(.75*rain,Math.min(1,Math.max(0,(Number(w?.cloud_cover)||0)/100)));
  const speed=Math.min(7,Math.max(0,Number(w?.wind_speed_10m)||0)/6);
  const from=((w?.wind_direction_10m??250)+180)*Math.PI/180;
  return {cloud,rain,wet:rain?Math.min(1,.37+.86*rain):0,windX:Math.sin(from)*speed,windZ:-Math.cos(from)*speed};
}
export function easeWeather(current,target,dt){
  let changed=false;
  for(const k of Object.keys(target)){
    const v=target[k],x=current[k],t=k==='wet'&&v<x?7:k==='rain'?.72:1.1;
    if(x!==v){current[k]=Math.abs(x-v)<.001?v:x+(v-x)*(1-Math.exp(-dt/t));changed=true}
  }
  return changed;
}


// Preserve the measured weather response while the camera zooms out.
// A distant focus must remain readable even when it is raining.
export function visibility(fog, weather, distance=0) {
  const haze=.5*smooth(.15,1,weather.cloud)+.5*weather.rain;
  fog.near=Math.max(3100-2320*haze,distance*1.1);
  fog.far=Math.max(15100-10000*haze,distance*3.0);
  return fog;
}

// Uniform objects are shared between the large ground quilt and individual streets.
export const surfaceWeather={uWet:{value:0},uRainTime:{value:0},uDrops:{value:0},uWetLight:{value:null}};
