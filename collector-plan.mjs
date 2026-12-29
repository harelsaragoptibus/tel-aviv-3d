// THS1 is generated from municipal roof imagery by collector_survey.py.
// Entries are image-based estimates. A different roof shape, survey
// revision or explicit landmark always has priority over a fitted unit.
export function readCollectors(data,list){
  const by=new Map();
  if(!data||data.byteLength<8)return by;
  const d=new DataView(data),n=d.getUint32(4,true);
  if(d.getUint32(0)!==0x54485331||data.byteLength!==8+n*10)return by;
  for(let j=8;j<d.byteLength;j+=10){
    const id=d.getUint32(j,true),b=list[id];
    if(!b?.pts||b.hidden||b.onRoad||b.kind||b.nohome||b.listed||b.lm||b.tw||b.oldTown)continue;
    const x=d.getInt16(j+4,true)/8-1600,y=d.getInt16(j+6,true)/8-1800;
    const yaw=d.getInt8(j+8)/100,score=d.getUint8(j+9);
    if(Math.abs(yaw)>.81||score<166||Math.abs(b.cx-x)>85||Math.abs(b.cy-y)>85)continue;
    if(!by.has(id))by.set(id,[]);
    by.get(id).push([x,y,yaw,score]);
  }
  return by;
}
