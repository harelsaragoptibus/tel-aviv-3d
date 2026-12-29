import * as THREE from 'three';
import { part, tube, box } from './rides.js?v=141';

const brushed = { metal:.81, rough:.31 }, mirror = { metal:.94, rough:.12 };
const lens = { rough:.14 }, rubber = { rough:.85 };
function oval(x,y,z,rx,ry,rz,paint,finish) {
  const g = new THREE.SphereGeometry(1,10,6);
  return part(g.scale(rx,ry,rz).translate(x,y,z),paint,finish);
}

// Hardware that remains visible when a parked machine is seen from the
// pavement. Limit the extra curves and fasteners to the close model.
export function scooterTrim() {
  const out = [
    oval(.64,.84,0,.041,.088,.137,0x424951,brushed),
    oval(.655,.84,0,.04,.07,.114,0xd9e4eb,lens),
    oval(-1.02,.66,0,.04,.055,.132,0x8b1812,lens),
    part(box(.02,.022,.18,-1.015,.567,0),0x1b1e21,rubber),
    part(box(.012,.106,.196,-1.025,.506,0,.17),0xdeb32d,lens),
    part(box(.013,.013,.13,-1.036,.507,0,.17),0x453122,rubber),
    oval(.43,1.026,0,.133,.037,.115,0x1a232a,lens),
  ];
  for (const side of [-1,1]) {
    out.push(
      oval(.377,1.24,side*.3,.005,.042,.061,0xb9cedc,mirror),
      oval(.63,.744,side*.159,.038,.026,.038,0xe1a149,lens),
      oval(-.999,.662,side*.151,.028,.029,.033,0xf2af43,lens),
      part(tube([[-.84,.598,.229*side],[-.59,.545,.24*side],[-.4,.51,.235*side],
        [-.21,.513,.229*side]],.011,6,5),0x747b7f,brushed),
      part(tube([[.33,.322,.19*side],[.43,.55,.269*side],[.442,.736,.282*side],
        [.407,.919,.265*side]],.014,6,5),0x6e7580,brushed),
      part(box(.34,.018,.014,.102,.328,.187*side),0x888d94,brushed),
      oval(.66,.235,.093*side,.034,.034,.01,0x898d93,brushed)
    );
  }
  return out;
}
