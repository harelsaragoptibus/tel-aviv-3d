// The slab is skew to its window walls. In this frame the teeth of
// each balcony turn a little further to face the sea. Map records
// 41307, 20829, 20830 and the municipal pool retain their own indices.
export const AZ=-16.73;
const c=Math.cos(AZ*Math.PI/180),s=Math.sin(AZ*Math.PI/180);
export const hotelRow=(u,v)=>[-2193.5+c*u-s*v,190.75+s*u+c*v];
export const gardenRow=(x,y)=>[(x+2193.5)*c+(y-190.75)*s,-(x+2193.5)*s+(y-190.75)*c];
export const pool=1960,tower=41307,terrace=20829,conference=20830;
export const podium=11.7,storey=3.46,count=15,crown=podium+storey*count;
export const rowPlan=r=>r.map(p=>hotelRow(...p));
const plain={w:'#cabda3',g:'#4e5a60',a:'#9da3a1',c:3.1,p:.95,s:.245,f:4.25,l:0,t:.071,m:128,k:0,b:0,u:1,n:0,o:0};
const podiumGlass={...plain,g:'#405456',w:'#c7bba4',a:'#aca494',p:.22,s:.15,t:.11,l:0,c:4.31,u:3,m:8};
const rooms={...plain,g:'#475461',a:'#979691',w:'#b7ae9c',p:.063,c:4.22,f:storey,l:podium,s:.08,t:.057,m:12,u:3};
const walls=[[-.19,1.189],[97.67,.234],[106.04,.17],[103.96,9.09],
  [100.1,17.64],[34.39,18.194],[34.03,24.56],[22.18,24.14],[22.12,18.21],[.61,18.46]];
const plant=[[1.01,2.1],[81.83,1.37],[82.19,16.91],[22.24,17.45],[1.41,17.49]];
// Keep the stepped outer survey envelope for picking, setbacks and
// visibility. The room wall is a recessed plane behind the balconies.
export function spiegelBlocks(T){
  const add=(i,n,h,fl,v)=>{
    let r=T.towers.find(r=>r.i===i);
    if(!r)T.towers.push(r={i});
    Object.assign(r,{n,s:'plain',h,fl,w:false,c:plain,v,shell:true});
  };
  add(tower,'Hilton Tel Aviv',69.04,count,[
    {y:[0,podium],d:0,c:{...podiumGlass,f:3.9,s:.19,p:.31}},
    {ring:rowPlan(walls),y:[podium,crown],d:0,c:rooms},
    {ring:rowPlan(plant),y:[crown,crown+3.16],d:0,c:{...podiumGlass,l:crown,f:3.16,p:.098}},
    {ring:rowPlan([[21.32,3.41],[38.25,3.42],[38.25,16.65],[21.32,16.65]]),
      y:[crown+3.16,69.04],d:0,c:plain},
  ]);
  for(const [i,name,h] of [[conference,'Spiegel Garden / conference rooms',9.19],
    [terrace,'Spiegel Garden / pool wing',10.74]]){
    // The wing maxima include the overlapping tower. Use the measured
    // outline and two floors, estimating their height from the pool side.
    add(i,name,h,2,[
      {y:[0,h*.403],d:0,c:{...podiumGlass,f:h*.403,s:.146,p:.35}},
      {y:[h*.403,h],d:0,c:{...plain,l:h*.403,f:h*.597}}
    ]);
  }
}
export function spiegelSeat(list,terrain){
  if(!list[tower])return;
  // The east entrance is on the upper promenade of the park. A common
  // lift keeps all three podium edges aligned above the bank.
  const floor=Math.max(list[tower].hl||0,terrain(...hotelRow(78,-.28)));
  if(!floor)return;
  for(const k of [tower,terrace,conference])if(list[k])list[k].hl=floor;
}

export function balconyPlan(sign,i){
  // A typical room module is 4.2 m wide. The deep side cheek is at
  // the end nearest the park. The irregular returns enclose service
  // rooms and the vertical core on the north elevation.
  const south=sign===-1;
  if(!south&&i>=5&&i<=7)return;
  const w=south?4.223:4.24,x=(south?-.08:.54)+i*w;
  const a=south?.146-.0113*x:19.356-.0061*x;
  const b=south?-1.084-.0113*x:20.458-.0061*x;
  const back=south?1.39-.009*x:18.15-.006*x;
  return {x,w,a,b,back};
}
export const deckRim=[[-15.81,40.05],[-12.51,36.24],[-2.04,36.45],
  [1.88,44.21],[6.57,48.06],[17.56,49.83],[17.57,60.47],[9.09,60.64],[9.1,97.83],[5.21,99.11],
  [-14.22,99.07],[-19.57,96.42],[-19.75,73.07]];
export function poolShape(areas){
  const pts=areas[pool].r[0],uv=[];
  for(let i=0;i<pts.length;i+=2)uv.push(gardenRow(pts[i],pts[i+1]));
  return uv;
}
