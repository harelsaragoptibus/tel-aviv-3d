import {area,boxOf,hs,inPoly} from './roof-layout.mjs?v=142';
import {offsetRing} from './towers.js?v=142';
import {houseTone} from './houses.js?v=142';

// Buildings with OSM outlines outside the municipal register. Keep
// style=0, year=0 and the original estimated-height flag. The decisions
// below select a visual treatment, not a construction year or a land use.
export function ordinaryRoofs(list,colours,panels){
  let painted=0,residential=0,terraces=0;
  for(const b of list){
    if(!b?.pts||b.style!==0||b.vols||b.lm||b.listed||b.onRoad||b.hidden||b.kind||b.oldTown||b.tw||b.kit)continue;
    const size=Math.abs(area(b.pts));
    const r=k=>hs(b.i,k+565);
    const household=!!(b.flags&8)&&!b.nohome&&!b.plant&&!b.sol&&!(b.flags&2)&&
      size>=70&&size<(b.floors>3?840:525)&&b.h>4.4&&b.h<=37&&b.floors>=2&&
      !b.br&&!(b.name&&b.floors<=3&&!panels.has(b.i));
    if(household){
      b.contextHome=true;
      residential++;
    }
    if(!b.paint&&!b.observedPaint){
      // Paint samples of neighbouring middle-aged apartment blocks and
      // cream stone. The unknown date remains unknown on the age map.
      const finish=household?(b.floors>=6?4:r(9)<.69?3:4):r(9)<.35?4:5;
      b.paint=houseTone(b,r,false,finish);
      painted++;
    }
    // Respect measured heights and avoid cutting away a detected array.
    // A setback just redistributes the top floor within that envelope.
    if(!household||b.top||b.floors<5||b.h<15||size<170||r(12)>.48||
      colours[b.i*4+3]===1||b.roofForm||panels.has(b.i)||b.pts.length>27)continue;
    const box=b.box||(b.box=boxOf(b.pts));
    if(box.fill<.779||box.hv<5.17)continue;
    const poly=area(b.pts)<0?b.pts.slice().reverse():b.pts;
    const ring=offsetRing(poly,Math.min(2.51,box.hv*.244));
    const fraction=area(ring)/size;
    if(fraction<.49||fraction>.87||!ring.every(([x,y])=>inPoly(x,y,poly)))continue;
    b.fullH=b.h;b.fullF=b.floors;
    b.h-=b.h/b.floors;b.floors--;
    b.top={ring,y0:b.h-.75,y1:b.fullH,tint:b.paint||b.observedPaint||[229,224,213]};
    terraces++;
  }
  return {painted,residential,terraces};
}
