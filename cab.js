// Driver's compartment. Metres relative to the driver's station, +X forward, +Z to the right.
// A second local camera shares the driver's lens and gaze. Its short depth range keeps the
// binnacle stable at arm's length without sacrificing the city's distant depth precision.
import {cabGlass} from './cab-glass.js?v=142';
import {lining} from './cab-skin.js?v=142';
import {passengers} from './cab-passengers.js?v=142';
import {shortBack,frontEnd,hingeX,saloonPose,seatPlan} from './saloon.mjs?v=142';
import * as T from 'three';
import { panelLabels } from './cab-panel.js?v=142';
import { panelMotion } from './cab-motion.mjs?v=142';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x,y,z) => new T.Vector3(x,y,z);
const ink=0x161d22, trim=0x353f47, steel=0x99a4a8, yellow=0xf4b229, cream=0xd8d6cc, cloth=0x244d64;
export function createCab(low) {
  const scene=new T.Scene(), eye=new T.PerspectiveCamera(68,1,.025,28);
  const light=new T.HemisphereLight(0xeef6ff,0xdfcbb7,1.55), key=new T.DirectionalLight(0xffe6c8,2);
  const glow=new T.PointLight(0x80e1ff,0,1.9);glow.position.set(.55,1.53,-.68);
  scene.add(light,key,glow,panelLabels(low));
  const motion=panelMotion();
  const {material,dark}=lining(low);
  const staticParts=[],steering=[],folds=[],trailer=[];
  const add=(g,col,parts=staticParts)=>{
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');g.clearGroups();
    const c=new T.Color(col), a=new Float32Array(3*g.attributes.position.count);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    const type=col===cloth?1:col===0x44494b?2:col===0xfff1c8?3:col===steel?4:col===trim||col===ink?5:0;
    g.setAttribute('trimType',new T.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(type),1));
    parts.push(g);
  };
  function box(x,y,z,l,h,w,c,r=0,parts=staticParts,tilt=0){
    const g=r&&!low?new RoundedBoxGeometry(l,h,w,1,r):new T.BoxGeometry(l,h,w);
    add(g.rotateZ(tilt).translate(x,y,z),c,parts);
  }
  function rod(a,b,r,c,parts=staticParts){
    const v=b.clone().sub(a), g=new T.CylinderGeometry(r,r,v.length(),low?6:10);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize()));
    add(g.translate(...a.add(b).multiplyScalar(.5).toArray()),c,parts);
  }
  const group=parts=>{const m=new T.Mesh(mergeGeometries(parts),material);scene.add(m);parts.length=0;return m};
  // The forward bulkhead, windscreen surround and rubber seal.
  box(1.06,.77,0,.18,.94,2.48,trim,.065);
  box(1.04,2.83,0,.31,.35,2.48,cream,.04);
  box(.93,2.66,0,.13,.07,2.46,ink,.025);
  box(.79,2.62,-.66,.04,.19,.9,0x252c30,.015,staticParts,-.17);
  for(const z of [-1.18,1.18]){
    rod(V(1.125,1.12,z),V(.94,2.75,z),.084,ink);
    rod(V(1.06,1.12,z*.95),V(.90,2.75,z*.95),.017,trim);
    box(-.2,2.71,z,2.32,.17,.12,trim,.03);
    box(-.2,1.08,z,2.42,.09,.13,ink,.025);
  }
  // Driver seat, arm rests, front door with two glazed leaves, handholds and ticket reader.
  box(-.19,.99,-.66,.57,.16,.52,cloth,.06);
  box(-.4,1.37,-.66,.16,.77,.54,cloth,.06,staticParts,.13);
  box(-.35,1.44,-.66,.15,.5,.4,0x325c73,.05);
  box(-.44,1.83,-.66,.17,.24,.38,ink,.055);
  for(const z of [-.98,-.34])box(-.13,1.24,z,.42,.08,.074,ink,.025);
  for(const x of [-.49,.22,.29,.99]) box(x,1.49,1.19,.055,2.29,.082,ink,.01);
  for(const x of [-.12,.64]){
    box(x,.56,1.19,.67,.38,.065,trim,.02);
    box(x,2.57,1.19,.67,.19,.08,ink);
    rod(V(x,.96,1.08),V(x,2.02,1.08),.018,yellow);
    for(const h of [.96,2.02])rod(V(x,h,1.08),V(x,h,1.21),.018,ink);
  }
  rod(V(.69,.39,.35),V(.69,2.8,.35),.022,yellow);
  box(.66,1.41,.36,.17,.32,.22,ink,.038);
  box(.569,1.46,.36,.012,.125,.165,0x4baaaa);
  box(.565,1.345,.36,.016,.058,.142,yellow,.008);
  // Moulded dash, anti-glare lip, vents, rocker switches, selector and brake.
  box(.824,1.085,-.53,.454,.58,1.35,trim,.055);
  box(.82,1.32,-.53,.45,.16,1.36,ink,.055);
  // The housing and the instrument glass share one rake. Preserve
  // clearance below the visor and above the rim at both ends of travel.
  const rake=.36, sx=.625, sy=1.505;
  box(sx+.084*Math.cos(rake),sy-.084*Math.sin(rake),-.657,
    .16,.228,.605,0x22292f,.017,staticParts,-rake);
  box(.745,1.638,-.657,.244,.038,.621,ink,.014);
  box(.795,1.496,-.657,.139,.259,.58,trim,.036);
  box(.35,1.12,-1.075,1.34,.26,.236,trim,.04);
  box(.51,1.28,-.16,.33,.24,.31,trim,.028,staticParts,.38);
  for(let i=0;i<5;i++){
    box(.616+i*.042,1.405,-.112,.02,.009,.185,0x090c0e);
    box(.265+i*.065,1.259,-1.07,.05,.03,.123,ink,.006);
    box(.25+i*.065,1.278,-1.07,.015,.007,.043,i===3?yellow:steel);
    for(let j=0;j<3;j++)box(.359+i*.048,1.36+i*.019,-.27+j*.083,.039,.027,.067,i===0&&j===1?0xaf3927:ink,.006,staticParts,.38);
  }
  rod(V(.08,1.25,-1.07),V(.035,1.39,-1.07),.018,ink);
  box(.035,1.39,-1.07,.07,.05,.11,ink,.02);
  rod(V(.567,.79,-.66),V(.339,1.29,-.66),.055,trim);
  rod(V(.382,1.192,-.69),V(.383,1.246,-.966),.012,ink);
  box(.383,1.246,-.956,.045,.037,.105,ink,.016);
  add(new T.TorusGeometry(.226,.018,low?6:12,low?28:56),0x14181a,steering);
  for(const a of [.16,Math.PI-.16,-Math.PI/2]){
    const u=Math.cos(a),v=Math.sin(a);
    rod(V(u*.04,v*.035,-.036),V(u*.219,v*.219,0),.023,ink,steering);
    rod(V(u*.079,v*.075,-.012),V(u*.19,v*.19,.014),.005,steel,steering);
  }
  box(0,0,-.01,.182,.123,.069,trim,.026,steering);
  box(0,.01,.027,.065,.014,.006,steel,.002,steering);
  const wheel=group(steering);wheel.position.set(.339,1.29,-.66);
  const spindle=new T.Quaternion().setFromUnitVectors(V(0,0,1),V(-.41,.912,0).normalize());
  const seats=[],short=[],sideGlass=[],rearGlass=[],rearShort=[];
  const tube=(x,h,z,c,parts)=>{
    rod(V(x,.384,z),V(x,h,z),.018,c,parts);
    for(const y of [.405,h-.03])rod(V(x,y-.015,z),V(x,y+.015,z),.029,steel,parts);
  };
  function carriage(first,last,rows,parts,glass,doors) {
    const length=first-last,mid=(first+last)/2;
    box(mid,.34,0,length,.085,2.46,0x44494b,0,parts);
    box(mid,2.81,0,length,.13,2.46,cream,0,parts);
    for(const s of [-1,1]){
      box(mid,2.586,s*.95,length,.25,.51,0xb3b6b5,.025,parts);
      box(mid,2.448,s*.74,length,.042,.084,0xfff1c8,.012,parts);
      box(mid,2.448,s*.89,length,.028,.07,trim,0,parts);
      box(mid,.417,s*1.18,length,.07,.08,ink,0,parts);
      rod(V(first-.03,2.29,s*.46),V(last+.03,2.29,s*.46),.018,yellow,parts);
    }
    for(const {side:s,x,i,pitch:w,door,open} of seatPlan(first,last,rows,doors)){
      // Frame, window sill and the rail below the sliding vent.
      box(x-w/2,1.47,s*1.19,.074,2.22,.093,ink,0,parts);
      box(x,door?.45:.714,s*1.19,w,door?.14:.658,.09,door?trim:cream,0,parts);
      box(x,2.322,s*1.19,w,.294,.094,trim,0,parts);
      box(x,door?.5:1.06,s*1.173,w,.048,.096,ink,.008,parts);
      box(x,2.016,s*1.19,w,.023,.052,ink,0,parts);
      box(x,2.092,s*1.19,.026,.16,.052,ink,0,parts);
      glass.push(new T.PlaneGeometry(w-.045,door?1.69:1.12).translate(x,door?1.35:1.62,s*1.187));
      if(door) {
        box(x,1.34,s*1.18,.057,1.82,.074,ink,0,parts);
        box(x,.389,s*.95,w,.017,.11,yellow,0,parts);
        for(const a of [-1,1])rod(V(x+w*.38*a,.912,s*1.123),V(x+w*.38*a,1.95,s*1.123),.017,yellow,parts);
      }
      if(i%2===0||door){
        tube(x-.44*w,2.46,s*.455,yellow,parts);
        if(!low){
          box(x-.44*w,1.409,s*.455,.069,.13,.063,trim,.015,parts);
          box(x-.44*w,1.42,s*.416,.042,.047,.016,0xbc3d2a,.006,parts);
        }
      }
      if(!low && rows>2){
        for(const f of [-.18,.18]){
          const a=x+w*f;
          box(a,2.2,s*.455,.032,.18,.021,0x525558,0,parts);
          add(new T.TorusGeometry(.065,.010,5,16).rotateY(Math.PI/2).translate(a,2.056,s*.455),yellow,parts);
        }
        for(let k=0;k<9;k++)box(x+(k-4)*.027,2.444,s*.89,.012,.018,.055,ink,0,parts);
      }
      if(open)continue;
      for(const off of [.61,.994]) {
        const z=s*off;
        // Formed seat pan, contrasting shell, woven inserts and grab loop.
        box(x,.78,z,.465,.096,.378,0x1b303d,.03,parts);
        box(x+.011,.827,z,.427,.083,.335,cloth,.028,parts);
        box(x-.211,1.098,z,.108,.625,.378,0x1b303d,.042,parts,.13);
        box(x-.155,1.097,z,.074,.516,.337,cloth,.035,parts,.13);
        box(x-.252,1.37,z,.089,.103,.349,0x245373,.028,parts,.09);
        box(x-.257,1.457,z,.046,.037,.26,yellow,.014,parts);
        for(const t of [-1,1])rod(V(x-.25,1.37,z+t*.11),V(x-.257,1.456,z+t*.11),.015,yellow,parts);
        if(parts===staticParts)seats.push({x,z});
      }
      rod(V(x,.394,s*.81),V(x,.75,s*.81),.034,steel,parts);
      box(x,.731,s*.805,.097,.058,.724,trim,0,parts);
      box(x,.391,s*.81,.19,.018,.156,ink,0,parts);
    }
    if(rows>=5)for(let i=1;i<rows;i+=3){
      const x=first-i*length/rows;
      box(x,2.725,0,.72,.06,.84,trim,.01,parts);
      box(x,2.681,0,.657,.041,.77,0xe2e2d7,.007,parts);
    }
  }
  function bulkhead(x,parts,glass){
    box(x,.86,0,.094,1.09,2.42,trim,.019,parts);
    box(x,2.48,0,.094,.58,2.42,cream,.017,parts);
    box(x+.06,1.37,0,.19,.074,2.38,ink,0,parts);
    for(const s of [-1,1])box(x,1.806,s*1.09,.11,.83,.29,trim,0,parts);
    glass.push(new T.PlaneGeometry(1.94,.85).rotateY(Math.PI/2).translate(x,1.79,0));
    box(x+.065,2.367,0,.11,.196,.78,ink,.012,parts);
  }
  carriage(-.55,frontEnd,7,staticParts,sideGlass,[3]);
  box(.27,.34,0,1.7,.085,2.46,0x44494b);
  box(.27,2.81,0,1.7,.13,2.46,cream);
  carriage(frontEnd,shortBack,1,short,rearShort,[0]);bulkhead(shortBack,short,rearShort);
  const rigid=group(short);
  for(let i=0;i<12;i++){
    const x=.6-1.4*i/11;
    for(const z of [-1,1])box(x,1.59,z*(1.08+.052*(i%2)),.145,2.4,.12,i%2?ink:trim,0,folds);
    box(x,2.67,0,.14,.15,2.21,i%2?ink:trim,0,folds);
  }
  box(-.10,.35,0,1.69,.072,2.32,trim,0,folds);
  const bellows=group(folds);bellows.position.x=hingeX;
  carriage(0,-6,5,trailer,rearGlass,[1,4]);bulkhead(-5.95,trailer,rearGlass);
  const end=group(trailer);
  // Live instruments and two needle arcs. Canvas updates only when a reading changes.
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=176;
  const ctx=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  function pane(x,y,z,w,h,mat,rot=-Math.PI/2){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);mesh.rotation.y=rot;mesh.position.set(x,y,z);scene.add(mesh);return mesh;
  }
  const screen=pane(sx,sy,-.657,.55,.187,new T.MeshBasicMaterial({map:tex,toneMapped:false}));
  screen.name='instruments';
  screen.rotateX(-rake);
  let reading='';
  function instruments(speed,signal,dark,acceleration){
    const gauge=Math.round(acceleration*5)/5;
    const stamp=[speed,signal,dark,gauge].join('/');
    if(stamp===reading)return;reading=stamp;
    ctx.fillStyle=dark?'#03080d':'#10222a';ctx.fillRect(0,0,512,176);
    ctx.lineCap='round';
    for(const [x,val,caption] of [[96,speed/100,'km/h'],[416,.5+gauge/8,'m/s²']]){
      ctx.strokeStyle='#98b5be';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(x,94,72,.77*Math.PI,2.23*Math.PI);ctx.stroke();
      for(let i=0;i<21;i++){
        let a=(.77+i*.073)*Math.PI;
        ctx.beginPath();ctx.moveTo(x+69*Math.cos(a),94+69*Math.sin(a));ctx.lineTo(x+(i%5?62:55)*Math.cos(a),94+(i%5?62:55)*Math.sin(a));ctx.stroke();
      }
      const a=(.77+1.46*Math.min(1,val))*Math.PI;
      ctx.strokeStyle=x===416 && gauge<-.15?'#62e4cb':'#ff773c';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,94);ctx.lineTo(x+59*Math.cos(a),94+59*Math.sin(a));ctx.stroke();
      ctx.textAlign='center';ctx.font='bold 15px sans-serif';ctx.fillStyle='#c0dce7';ctx.fillText(caption,x,136);
    }
    ctx.font='bold 18px sans-serif';ctx.fillStyle='#9ebbc2';
    ctx.fillText('−',365,152);ctx.fillText('+',467,152);
    ctx.fillStyle='#f1fbff';ctx.font='bold 78px sans-serif';ctx.fillText(speed,256,111);
    ctx.fillStyle='#64d0e7';ctx.font='bold 20px sans-serif';ctx.fillText('D   km/h',256,143);
    ctx.fillStyle='#76ff9e';ctx.font='bold 32px sans-serif';ctx.fillText(signal,256,37);
    tex.needsUpdate=true;
  }
  const glass=cabGlass(low);
  pane(1.067,1.925,0,2.332,1.468,glass.windshield).rotateX(.11);
  for(const s of [-1,1])pane(.21,1.86,s*1.175,1.54,1.47,glass.side,0);
  for(const [obj,faces] of [[scene,sideGlass],[rigid,rearShort],[end,rearGlass]]){
    const windows=new T.Mesh(mergeGeometries(faces),glass.side);
    obj.add(windows);
  }
  const occupants=passengers(scene,seats,low);
  const blades=[];
  for(const z of [-.78,.24]){
    const arm=[];rod(V(0,0,0),V(0,.68,0),.008,ink,arm);rod(V(0,.26,.024),V(0,1.135,.024),.013,ink,arm);
    const w=group(arm);w.position.set(1.095,1.234,z);w.rotation.order='ZXY';w.rotation.z=.11;blades.push(w);
  }
  const mirrors=[];
  for(const s of [-1,1]){
    const z=s*1.64;
    rod(V(.75,2.64,1.18*s),V(1.29,2.64,z),.024,ink);
    rod(V(1.29,2.64,z),V(1.29,2.27,z),.024,ink);
    box(1.31,2.137,z,.103,.47,.265,ink,.04);
    const rt=new T.WebGLRenderTarget(low?64:128,low?112:224,{generateMipmaps:false});
    const rear=new T.PerspectiveCamera(62,rt.width/rt.height,.28,low?65:100);
    const face=pane(1.251,2.137,z,.224,.411,new T.MeshBasicMaterial({map:rt.texture,toneMapped:false,color:new T.Color(1.45,1.51,1.55)}));
    const uv=face.geometry.attributes.uv;for(let k=0;k<uv.count;k++)uv.setX(k,1-uv.getX(k));
    mirrors.push({s,rt,rear,face,last:-Infinity});
  }
  group(staticParts);
  // Local cab geometry is independent of the ground under the map's origin.
  scene.traverse(o=>{if(o.material) o.material.defines={...o.material.defines,SK_OFF:'',LOCAL_SPACE:''}});
  let wipe=0,gaze=0,mirrorIndex=0;
  const front=V(1,0,0);
  return {scene,eye,mirrors,wheel,blades,end,bellows,rigid,
    reset(){motion.reset();wipe=0;for(const m of mirrors)m.last=-Infinity},
    update({yaw,pitch,turn,speed,night,rain,time,dt,joint,sun,heading,cloud,seated}){
      const {angle,signal,accel}=motion.step(speed,turn,dt);
      wheel.quaternion.copy(spindle);wheel.rotateZ(angle);
      const sign=signal&&time%1<.52?(signal>0?'◀':'▶'):'';
      instruments(Math.round(speed||0),sign,night>.5,accel);
      glow.intensity=.16*night;
      light.intensity=1.63-.78*night+.15*cloud;key.intensity=(2.35-2.14*night)*(1-.81*cloud);
      key.position.copy(sun).applyAxisAngle(V(0,1,0),-heading);
      if(rain>.02||wipe>0)wipe+=Math.min(dt,.10)*(.45+.55*rain);
      if(wipe>=1)wipe=rain>.02?wipe%1:0;
      for(const w of blades)w.rotation.x=1.49-1.92*(.5-.5*Math.cos(wipe*2*Math.PI));
      dark.value=night;
      glass.update(wipe,rain,night,time,key);
      bellows.visible=end.visible=!!joint;rigid.visible=!joint;
      if(joint) {
        const p=saloonPose(joint.bend);
        end.position.set(p.x,0,p.z);end.rotation.y=p.yaw;
        bellows.rotation.y=p.yaw*.5;
      }
      occupants(seated);
      gaze=yaw;
      const bounce=Math.min(1,(speed||0)/30)*.005*Math.sin(8*time);
      // Looking over the shoulder moves the eye just inside the aisle, clear of the headrest.
      const lean=T.MathUtils.smoothstep(Math.abs(yaw),1.85,3.03);
      eye.position.set(-.16,1.855+bounce+lean*.095,-.66+.67*lean);front.set(Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.sin(yaw)*Math.cos(pitch));
      eye.lookAt(front.add(eye.position));return bounce;
    },
    draw(renderer,city,camera,heading){
      const old=renderer.autoClear,sh=renderer.shadowMap.autoUpdate,target=renderer.getRenderTarget(),time=performance.now();
      try{
        renderer.shadowMap.autoUpdate=false;renderer.autoClear=true;
        // Only refresh a mirror inside the lens. Each looks back along its own side of the vehicle.
        const hf=Math.atan(camera.aspect*Math.tan(camera.fov*Math.PI/360));
        for(let i=0;i<2;i++){
          const m=mirrors[(mirrorIndex+i)%2];
          const z=m.s*1.64+.66;
          if(Math.abs(Math.atan2(z,1.41)+gaze)>hf+.12||time-m.last<(low?190:92))continue;
          const {rear,rt}=m;rear.position.setFromMatrixPosition(camera.matrixWorld);
          rear.position.add(V(1.41,.282,z).applyAxisAngle(V(0,1,0),heading));
          rear.lookAt(V(-1,-.17,.17*m.s).applyAxisAngle(V(0,1,0),heading).add(rear.position));
          renderer.setRenderTarget(rt);renderer.render(city,rear);m.last=time;mirrorIndex=m.s===-1?1:0;break;
        }
        renderer.setRenderTarget(target);renderer.autoClear=false;renderer.clearDepth();
        if(eye.fov!==camera.fov||eye.aspect!==camera.aspect){eye.fov=camera.fov;eye.aspect=camera.aspect;eye.updateProjectionMatrix()}
        renderer.render(scene,eye);
      } finally {renderer.setRenderTarget(target);renderer.autoClear=old;renderer.shadowMap.autoUpdate=sh}
    }
  };
}
