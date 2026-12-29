import {distantChassis} from './fleet-distance.mjs?v=141';
import { busCoat, coachTrim } from './vehicle-finish.js?v=141';
// Operator models, metres. Local +X is the windscreen, +Z the boarding side.
import { hillAt } from './hill.js?v=141';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { articulatedDoors } from './bus-sizes.js?v=141';

// Main paint, lower stripe, lettering and a fictional fleet identifier.
const styles = {
  5: ['דן', 'DAN', '#2153ae', '#163771', '#ffffff', '12094'],
  3: ['אגד', 'EGG', '#008574', '#99dc42', '#ffffff', '31003'],
  18: ['קווים', 'KAV', '#f2f1ee', '#41bf51', '#284b90', '18018'],
  15: ['מטרופולין', 'MET', '#b4ada4', '#534f49', '#eb721a', '15015'],
  25: ['אלקטרה אפיקים', 'AFK', '#e6edf3', '#1381cf', '#104778', '25025']
};
styles[4] = styles[25];
styles[39] = styles[31] = styles[5]; // Dan's subsidiaries
styles[135] = styles[3]; // Egged's Jerusalem corridor
styles[16] = ['סופרבוס', 'SUP', '#a9afb6', '#7f868e', '#4c4660', '16016'];
// Smaller operators: a white body with the company colour. No reference photo was found for these.
for (const [op,name,code,main] of [[34,'תנופה','TNU','#00843d'],[35,'בית שמש אקספרס','BSX','#d71920'],
  [14,'נתיב אקספרס','NTV','#0072bc'],[23,'גלים','GLM','#0072bc'],[40,'יונייטד טורס','UTD','#273c75']])
  styles[op] = [name,code,'#f1f2f3',main,main,`${op}0${op}`];
const plain = ['', 'BUS', '#eceeef', '#59636b', '#59636b', ''];
export const fleetStyle = op => styles[op] || plain;

function mark(c, style, x, y, scale) {
  c.save(); c.translate(x,y); c.scale(scale,scale);
  c.fillStyle=style[4];
  if (style===styles[3]) {
    c.font='900 42px Arial'; c.textAlign='center'; c.fillText('א',0,12);
  } else if (style===styles[15]) {
    c.strokeStyle=style[4]; c.lineWidth=5;
    for (const i of [-1,1]) {
      c.beginPath(); c.ellipse(9*i,0,11,8,.7,0,Math.PI*2); c.stroke();
    }
  } else if (style===styles[18]) {
    for(let i=0;i<4;i++) c.fillRect(-16+i*9,-14,6,i===0?18:27);
    c.fillStyle=style[3]; c.fillRect(-16,7,7,6);
  } else if (style===styles[16]) {
    c.strokeStyle='#35a66b'; c.lineWidth=6; c.lineCap='round';
    c.beginPath(); c.arc(0,0,13,.7,Math.PI*1.95); c.stroke();
    c.beginPath(); c.moveTo(-9,3); c.quadraticCurveTo(4,5,12,-3); c.stroke();
  } else if (style===styles[25]) {
    for(let i=0;i<3;i++) {
      c.beginPath(); c.moveTo(-13,i*8-7); c.lineTo(13,i*8-15);
      c.lineTo(4,i*8-5); c.lineTo(-13,i*8-1); c.fill();
    }
  }
  c.restore();
}
const shade = (color,f) => new THREE.Color(color).multiplyScalar(f).getStyle();

const trim = '#10141b', silver = '#c6ced3';
export function panel(face, phone, style, doorsCount=3, distant=false, trailer=false) {
  const [name, code, blue, stripe, ink, number] = style;
  const dan = style === styles[5];
  const side = face === 'right' || face === 'left';
  const w = side ? 1200 : 255, h = 290;
  const canvas = document.createElement('canvas');
  canvas.width = (side ? 2048 : 512) / (phone ? 2 : 1);
  canvas.height = phone ? 256 : 512;
  if (distant) { canvas.width = side ? 512 : 128; canvas.height=128; }
  const c = canvas.getContext('2d');
  c.scale(canvas.width / w, canvas.height / h);
  function box(x, y, width, height, color, r = 0) {
    c.fillStyle = color; c.beginPath(); c.roundRect(x, y, width, height, r); c.fill();
  }
  function path(color, ...points) {
    c.fillStyle = color; c.beginPath();
    for (const [x,y] of points) c.lineTo(x,y);
    c.fill();
  }
  function label(x, y, size, s, color = 'white') {
    c.fillStyle = color; c.textAlign = 'center'; c.font = 'bold ' + size + 'px Arial'; c.fillText(s,x,y);
  }
  function glass(x,y,width,height) {
    const g = c.createLinearGradient(0,y,0,y+height);
    for (const [stop,color] of [[0,'#172233'],[.32,'#364554'],[.7,'#25303c'],[1,'#131b26']]) g.addColorStop(stop,color);
    box(x,y,width,height,g,4);
    // The passengers and cabin fittings sit behind the reflective layer.
    if (side && width > 90) {
      for (let j=12;j<width-6;j+=36) {
        box(x+j, y+height-32, 23, 32, '#1e2839', 6);
        box(x+j+2, y+height-32, 18, 3, '#445265', 1);
      }
      box(x+8,y+12,width-16,2,'#7c704a');
      box(x+10,y+12,2,height-17,'#71643c');
      box(x+1,y+37,width-2,3,trim);
    }
  }
  const paint = c.createLinearGradient(0,160,0,h);
  for (const [t,col] of [[0,'#193f87'],[.12,'#3166bf'],[.45,blue],[.86,'#133882'],[.88,'#20448c'],[1,'#102b67']]) paint.addColorStop(t,col);
  box(0,0,w,h,paint);
  if (!dan) {
    box(0,0,w,h,blue);
    box(0,268,w,22,stripe);
    // Drawn for the boarding side, whose rear is at x=0. The driver's side mirrors it.
    c.save(); if (face==='left') { c.translate(w,0); c.scale(-1,1); }
    if (side && style===styles[16]) {
      const g=c.createLinearGradient(0,0,330,0);
      for (const [t,col] of [[0,'#53607e'],[.35,'#2f9467'],[.75,'#58b987'],[1,blue]]) g.addColorStop(t,col);
      path(g,[0,160],[330,160],[215,290],[0,290]);
    } else if (side && style===styles[18]) {
      c.strokeStyle='#375caa'; c.lineWidth=63;
      c.beginPath(); c.arc(177,128,143,0,Math.PI); c.stroke();
    } else if (side && style===styles[25]) {
      path('#82bd58',[0,158],[500,162],[260,286],[0,286]);
    } else if (side && style===styles[3]) {
      box(0,229,740,6,stripe);
      box(685,220,37,24,stripe,6);
      for(const y of [223,237]) box(718,y,17,4,stripe);
    }
    c.restore();
  }
  box(0,280,w,10,shade(stripe,.63));
  box(0,8,w,163,trim);
  if (side && style===styles[16] && !trailer) { // the dark glazing dips towards the front door
    if (face==='right') path(trim,[560,165],[1200,165],[1200,206],[700,206]);
    else path(trim,[300,165],[0,165],[0,206],[190,206]);
  }
  if (side) {
    const doors = face === 'right';
    const bays = doors ? [22,148,292,432,566,690,828,950,1050,1178] : [22,148,292,432,566,690,828,950,1070,1178];
    for (let i=1; i<bays.length; i++) {
      const x=bays[i-1], width=bays[i]-x;
      if (doors && (trailer ? x===22 || (doorsCount===2 && x===1050) : x===1050 || x===566 || (doorsCount===3 && x===22))) {
        box(x,12,width,277,trim,4);
        for (const dx of [6,width/2+3]) {
          glass(x+dx,24,width/2-9,244);
          box(x+dx+7,155,3,95,'#c89e40',1);
          box(x+dx,157,width/2-9,4,trim);
        }
        box(x+4,277,width-8,2,'#dbb641');
      } else {
        glass(x+2,16,width-4,149);
        box(x,172,1,104,'#173c7b');
        box(x+12,179,12,3,'#1d3762',1);
      }
    }
    for (const x of trailer ? [600] : [240,960]) {
      if (trailer) { box(x-106,217,212,140,trim,60); continue; }
      box(x-56,216,112,106,'#466290',53);
      box(x-54,219,108,105,'#0d1119',52);
      box(x-54,270,108,20,'#142031');
    }
    for (const x of [55,360,810,1150]) box(x,256,8,4,'#ffa338',2);
    if (trailer) {
      label(842,211,26,name,ink);
    } else if (!dan) {
      mark(c,style,478,197,1.1);
      label(style===styles[16] ? (doors ? 379 : 385) : 379,206,23,name,ink);
      label(doors ? 960 : 240,185,12,number,ink);
    } else {
    const logo = doors ? 1016 : 78;
    path('white',[logo-20,182],[logo+19,182],[logo+10,190],[logo-4,190],[logo,204],[logo-9,201]);
    label(logo+6,201,8,'DAN');
    label(doors ? 960 : 240,185,12,'12094');
    label(doors ? 392 : 570,212,26,'אוטובוס חשמלי');
    }
    if (doors && !trailer) box(838,49,164,36,trim,3);
  } else {
    if (face === 'front') {
      // The windshield itself is shaded over the modelled cab below.
      box(0,9,w,194,'#0a101a',11);
      box(0,57,w,3,'#364354');
      for (const x of [38,217]) {
        if (!dan) { mark(c,style,x,32,.62); continue; }
        path('white',[x-17,24],[x+18,24],[x+11,32],[x-3,32],[x+1,43],[x-6,40]);
        label(x+8,40,6,'DAN');
      }
      if (!dan) {
        const kavim = style === styles[18], metro = style === styles[15], egged = style === styles[3], superbus = style === styles[16];
        const fascia = kavim ? '#192b50' : metro || egged || superbus ? trim : blue;
        box(0,201,w,58,fascia);
        if (egged) {
          path(blue,[0,208],[58,251],[197,251],[255,208],[255,277],[0,277]);
          box(0,276,w,4,stripe);
        } else if (kavim) {
          path(silver,[0,229],[65,245],[190,245],[255,229],[255,252],[177,263],[78,263],[0,252]);
          box(0,260,w,30,stripe);
        } else if (metro) {
          path(blue,[0,218],[66,231],[189,231],[255,218],[255,262],[0,262]);
          path(trim,[49,244],[206,244],[158,263],[97,263]);
        } else if (superbus) {
          path(blue,[0,232],[255,232],[255,290],[0,290]);
          path('#a4abb3',[80,254],[175,254],[166,259],[89,259]);
        } else {
          path(stripe,[0,251],[65,257],[58,290],[0,290]);
          path(stripe,[255,251],[190,257],[197,290],[255,290]);
          box(62,254,131,3,'#5c717e');
        }
        const badge = kavim ? 'white' : superbus ? '#c9c4d8' : ink;
        label(122,222,15,name,badge);
        mark(c,style,184,216,.49);
        label(78,238,9,number,badge);
        box(116,229,23,11,silver,5); box(119,231,17,7,trim,3);
        for (let i=0;i<2;i++) {
          c.save(); if (i) { c.translate(w,0); c.scale(-1,1); }
          path(egged || metro || superbus ? '#363e43' : '#c4ced7',[5,224],[70,249],[57,258],[8,254]);
          path(trim,[9,228],[60,249],[55,255],[10,251]);
          box(14,260,8,3,'#ff9b1d',1);
          for (let j=0;j<5;j++) box(17+j*6,280,3,3,'#fffce7',1.5);
          c.restore();
        }
      } else {
        const lip=c.createLinearGradient(0,201,0,224);
        lip.addColorStop(0,'#0f3170'); lip.addColorStop(.46,'#1958b9'); lip.addColorStop(.52,'#50aefb'); lip.addColorStop(1,'#0350a1');
        box(0,202,255,20,lip);
        label(127,211,8,number.split('').join('       '),ink);
        for (const x of [64,190]) label(x,221,12,x<100?'‹‹‹‹':'››››');
        path('#658dbc',[54,221],[202,221],[185,260],[72,260]);
        path('#0a1017',[55,222],[201,222],[184,259],[73,259]);
        label(128,233,10,'אוטובוס חשמלי');
        label(93,252,9,number); label(166,252,10,'HIGER');
        c.save(); c.translate(128,245); c.rotate(-.24); c.scale(1,.62);
        box(-12,-11,24,22,silver,11); box(-10,-9,20,18,trim,9);
        path(silver,[-10,6],[-3,-8],[2,0],[10,-7],[2,7],[-2,0]); c.restore();
        for (let i=0;i<2;i++) {
          c.save(); if (i) { c.translate(w,0); c.scale(-1,1); }
          path('#060c14',[3,224],[20,234],[65,255],[54,262],[6,255]);
          path('#506276',[7,254],[54,260],[65,255],[54,262],[8,256]);
          box(9,259,2,11,'#d98a09',1);
          path('#5187cf',[8,255],[55,262],[72,260],[56,265]);
          path('#041935',[55,263],[73,260],[59,289],[57,289]);
          for (let j=0;j<5;j++) {
            label(25+j*7,271,11,'‹');
            box(19+j*7,281,3,3,'#fffce7',1.5);
          }
          c.restore();
        }
        path('#090e16',[66,259],[185,259],[197,256],[185,261],[67,261]);
        path('#5db9ef',[66,261],[185,261],[179,263],[70,263]);
        // Moulded seams, tow hatch and chrome trim around the grille.
        for (let j=0;j<2;j++) {
          c.save(); if (j) { c.translate(w,0); c.scale(-1,1); }
          path('#0b2147',[7,215],[55,222],[68,247],[53,223]);
          path('#64a2d5',[8,216],[54,223],[51,224]);
          path('#0b2247',[59,263],[71,261],[56,289],[55,289]);
          box(9,263,1,14,'#102441',.5);
          c.restore();
        }
        for (const [i,icon] of ['♧','♿','↟'].entries()) {
          const x=29+i*14, y=229+i*5;
          box(x-7,y-7,14,14,'white',7); box(x-6.3,y-6.3,12.6,12.6,'#133f99',6);
          label(x,y+3,9,icon);
        }
      }
    } else {
      glass(18,23,219,130);
      box(89,27,77,5,'#fc3934',2);
      label(128,192,21,name,ink);
      for (let i=0;i<8;i++) box(52,202+i*5,151,2,'#172d54');
      for (const x of [19,218]) {
        box(x-3,176,24,87,trim,10);
        for (const [i,color] of ['#ff2d34','#ff9620','#f7efda','#c51429'].entries()) box(x,181+i*20,18,16,color,7);
      }
    }
    if (face==='front') c.translate(0,7);
    box(97,258,61,17,'#0a1724',2);
    box(100,260,55,13,'#ffc534',2); box(100,260,4,13,'#1554b4');
    label(129,270,8,code+'-DEMO',trim);
  }
  // Fine variation in the enamel and seals at close range.
  if (!distant && !phone && !side) {
    const pixels = c.getImageData(0,0,canvas.width,canvas.height);
    let seed=31;
    for (let i=0;i<pixels.data.length;i+=4) {
      seed = (1664525*seed + 1013904223) >>> 0;
      const grain=(seed/4294967296-.5)*8;
      for (let j=0;j<3;j++) pixels.data[i+j]+=grain;
    }
    c.putImageData(pixels,0,0);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = phone ? 1 : 4;
  return map;
}

// Wheels turn in the vertex shader: aHub holds the axle's x and 1, or zeros.
const onHub = (g,x) => { g.userData.hub = x; return g; };
function hubs(parts) {
  for (const g of parts) {
    if (g.attributes.aHub) continue;
    const n=g.attributes.position.count, a=new Float32Array(n*2), x=g.userData.hub;
    if (x !== undefined) for (let i=0;i<n;i++) { a[2*i]=x; a[2*i+1]=1; }
    g.setAttribute('aHub',new THREE.BufferAttribute(a,2));
  }
  return parts;
}
// aRoll is the angle each bus has rolled. Forward is +x, so the top goes to +x.
export function rolling(mat) {
  const previous=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=() => key+'-rolling';
  mat.onBeforeCompile=function(sh,renderer) {
    previous.call(this,sh,renderer);
    sh.vertexShader = `attribute vec2 aHub; attribute float aRoll;
      vec2 rolled(vec2 p) { float c=cos(aRoll), s=sin(aRoll); return vec2(c*p.x+s*p.y,c*p.y-s*p.x); }\n`
      + sh.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        if (aHub.y>.5) objectNormal.xy = rolled(objectNormal.xy);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        if (aHub.y>.5) { vec2 hub=vec2(aHub.x,.38); transformed.xy = hub+rolled(transformed.xy-hub); }`);
    coachTrim(sh);
  };
  return mat;
}

// Keep the six material groups used by litBus. Hardware shares one extra draw.
function coachGeometry(phone, colored) {
  const parts = [], detail = phone ? 1 : 2;
  function shell(w,h,d,r,x,y,z,color) {
    parts.push(colored(new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z),color));
  }
  // Actual cabin depth matters when the camera passes the windscreen.
  const rubber=0x24292c, rail=0xe4ad1d, seat=0x21344b;
  function rod(a,b,r,color) {
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
    const axis=end.clone().sub(start);
    const g=new THREE.CylinderGeometry(r,r,axis.length(),phone ? 5 : 9);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
    parts.push(colored(g.translate(...start.lerp(end,.5).toArray()),color));
  }
  shell(6.9,.08,2.28,.02,2.35,2.65,0,0x393e43);
  shell(6.9,.1,2.28,.01,2.35,1,0,0x181c22);
  shell(.12,1.7,2.5,.02,-1,1.83,0,0x11151b);
  for (const side of [-1,1]) {
    shell(6.8,1.66,.04,.01,2.26,1.82,side*1.215,0x263342);
    shell(6,.035,.09,.01,2.3,2.59,side*.72,0xe2e3cf);
    rod([.5,2.43,side*.51],[4.9,2.43,side*.51],.019,rail);
    for (const x of [.4,1.25,2.1,2.95,3.8]) {
      shell(.16,.76,.72,.075,x,1.54,side*.78,seat);
      shell(.12,.18,.51,.05,x,1.91,side*.78,0x303d4e);
      rod([x,1,side*.44],[x,2.43,side*.44],.016,rail);
    }
  }
  shell(.2,1.08,.58,.08,4.7,1.61,-.55,0x425766);
  shell(.54,.21,.58,.06,4.93,1.15,-.55,seat);
  shell(.58,.22,2.17,.055,5.59,1.15,0,0x4e5860);
  shell(.39,.16,.75,.05,5.51,1.31,-.58,rubber);
  shell(.12,.23,.22,.018,5.62,1.43,-.15,0x35424e);
  rod([5.48,1.14,-.58],[5.21,1.52,-.58],.045,rubber);
  parts.push(colored(new THREE.TorusGeometry(.228,.018,7,32).rotateX(1.13).translate(5.21,1.52,-.58),rubber));
  for (const dz of [-.21,.21]) rod([5.21,1.52,-.58],[5.21,1.52,-.58+dz],.017,rubber);
  rod([5.39,1,.43],[5.39,2.61,.43],.018,0xbfc5cc);
  rod([5.35,1.44,.27],[5.35,1.44,1.17],.019,rail);
  rod([5.35,1,.77],[5.35,1.44,.77],.018,rail);
  shell(.12,.24,.18,.03,5.35,1.48,.36,0x1c2731);
  shell(.13,.07,.14,.01,5.36,1.52,.36,0x539f9a);
  if (!phone) {
    // Ticket console and sun blind.
    shell(.1,.31,.48,.025,5.47,1.45,-.96,0x171e26);
    shell(.11,.24,.4,.021,5.48,1.46,-.96,0x314553);
    shell(.05,.22,.56,.02,5.64,2.54,-.65,0x242930);
  }
  for (const side of [-1,1]) {
    rod([6.015,1.115,.88*side],[6.055,1.245,.47*side],.016,rubber);
    rod([6.055,1.245,.82*side],[6.055,1.267,.025*side],.013,0x090b0e);
    rod([6.055,1.26,.73*side],[6.055,1.275,.06*side],.005,0x676e71);
  }
  shell(11.6,.18,2.27,.08,0,.22,0,0x141920);
  shell(11.82,.132,2.46,.06,0,.284,0,0x202530);
  shell(7.75,.31,2.14,.14,-.7,3.28,0,0xe1e4e5);
  shell(2.5,.09,1.65,.04,-2,3.45,0,0xaab4be);
  if (!phone) {
    for (let i=0;i<18;i++) shell(.051,.013,1.46,.005,-3.11+i*.13,3.5,0,0x596471);
    for (const x of [-4.3,-2.1,.1,2.3]) shell(.018,.24,2.15,.008,x,3.27,0,0x9099a1);
  }
  for (const sign of [-1,1]) {
    // Projector housings and bright inner lenses follow the wraparound nose.
    for (let j=0;j<3;j++) {
      const z=sign*(1.075-j*.154), y=.76-j*.059;
      const x=6.008-.044*z*z;
      for (const [r,offset,color] of [[.072,0,0x0d1116],[.06,.009,0x98a5af],[.053,.014,0x263039],[.043,.02,0x768796],[.022,.024,0xeef1ef]]) {
        const lens=new THREE.CylinderGeometry(r*(1-j*.17),r*(1-j*.17),.023,phone ? 10 : 18);
        parts.push(colored(lens.rotateZ(Math.PI/2).translate(x+offset,y,z),color));
      }
    }
    const mount = sign>0 ? 6.27 : 5.95, mz = sign>0 ? 1.39 : -1.28;
    rod([5.77,2.77,sign*1.16],[mount,2.85,mz],.021,rubber);
    rod([mount,2.85,mz],[mount,2.45,mz],.021,rubber);
    shell(.125,.535,.215,.057,mount,2.38,mz,0x131920);
    shell(.03,.42,.167,.013,mount-.06,2.39,mz,0x8eabb8);
    for (let i=0;i<3;i++) for (const dz of [-1,1])
      rod([mount+.066,2.17+i*.07,mz],[mount+.066,2.205+i*.07,mz+dz*.055],.012,0x1754bd);
    // Separate rubber seals, rub rail and recessed boarding steps.
    for (const [x,len] of (sign>0 ? [[-3.41,2.12],[1.6,1.89],[4.34,.29]] : [[0,11.6]]))
      shell(len,.035,.03,.012,x,1.44,sign*1.278,0x10151c);
    for (const x of [-3.6,3.6]) {
      // Rubber wheel arch trim.
      const arch = new THREE.TorusGeometry(.532,.026,5,phone ? 12 : 24,Math.PI);
      parts.push(colored(arch.translate(x,.38,sign*1.28),0x14171c));
      function ring(r,z,color,dx=0,dy=0,depth=.1) {
        const g = new THREE.CylinderGeometry(r,r,depth,r < .05 ? 8 : phone ? 20 : 40);
        parts.push(onHub(colored(g.rotateX(Math.PI/2).translate(x+dx,.38+dy,sign*z),color),x));
      }
      ring(.5,1.22,0x101115,0,0,.16);
      ring(.46,1.26,0x1d2023); ring(.41,1.265,0x17191e);
      ring(.313,1.27,0x818994); ring(.29,1.275,0xcbd0d3);
      ring(.211,1.277,0x777f86); ring(.153,1.28,0xa3a8aa); ring(.092,1.29,0x525960);
      // The hand holes and nuts are what shows that a wheel turns.
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4, u=Math.cos(a), v=Math.sin(a);
        ring(.043,1.328,0x101317,.245*u,.245*v,.01);
        if (!phone) ring(.014,1.337,0xc0c4c6,.125*u,.125*v,.016);
      }
    }
  }
  const body = new RoundedBoxGeometry(12,2.9,2.55,detail,.26).translate(0,1.7,0);
  // Tuck the roof and skirt in at the ends. Leave the existing LED signs clear.
  const pos=body.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const taper=Math.max(0,Math.abs(x)-5.6);
    pos.setX(i,x-Math.sign(x)*taper*(.17*Math.max(0,y-2.3)+.24*Math.max(0,.7-y)+.12*z*z));
  }
  const hardware = mergeGeometries(hubs(parts));
  hardware.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(hardware.attributes.position.count*2),2));
  const white = new Float32Array(body.attributes.position.count*3).fill(1);
  body.setAttribute('color',new THREE.BufferAttribute(white,3));
  const footprint = new THREE.PlaneGeometry(13.2,3.7).rotateX(-Math.PI/2).translate(0,-.054,0).toNonIndexed();
  footprint.setAttribute('color',new THREE.BufferAttribute(new Float32Array(18).fill(1),3));
  const geo = mergeGeometries(hubs([body,hardware,footprint]));
  for (const g of body.groups) geo.addGroup(g.start,g.count,g.materialIndex);
  geo.addGroup(body.attributes.position.count,hardware.attributes.position.count,6);
  geo.addGroup(body.attributes.position.count+hardware.attributes.position.count,6,7);
  return geo;
}

// Soft contact under the chassis and tyres, independent of sun direction.
function contactShadow() {
  const canvas=document.createElement('canvas');
  canvas.width=256; canvas.height=80;
  const ctx=canvas.getContext('2d');
  ctx.filter='blur(6px)'; ctx.fillStyle='rgba(0,0,0,.74)';
  ctx.fillRect(15,11,226,58);
  ctx.filter='blur(2px)';
  for (const x of [58,198]) for (const y of [12,68]) {
    ctx.beginPath(); ctx.ellipse(x,y,13,5,0,0,Math.PI*2); ctx.fill();
  }
  return new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(canvas), transparent:true,
    depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 });
}

// One probe for the closest vehicles. Sample it directly so the same
// view-dependent reflections work with both Lambert and Standard materials.
// Every pixel looks from its own place in the street, so the picture in the
// glass slides at the speed of the bus on every frame, between captures too.
// A capture draws one cube face at a time into a spare target, then the old
// picture fades into the new one. Nothing is replaced at once.
export function reflections(phone) {
  const cube = () => new THREE.WebGLCubeRenderTarget(phone ? 128 : 512, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
  });
  const step = phone ? 3 : 2, nearest = phone ? 6 : 1.5, FADE = phone ? 350 : 180;
  let before = cube(), shown = cube(), spare = cube();
  const street = { streetReady: { value: 0 }, danStreet: { value: shown.texture }, danBefore: { value: before.texture },
    danFrom: { value: new THREE.Vector3(0,2.1,0) }, danFromBefore: { value: new THREE.Vector3(0,2.1,0) }, danFade: { value: 1 } };
  const probe = new THREE.CubeCamera(.45, 320, spare), at = new THREE.Vector3(Infinity,0,0);
  const centre = new THREE.Vector3();
  let lastNight = -1, night0 = 0, face = -1, tick = 0, swapped = -Infinity, first = true;
  function capture(renderer, scene, buses, night, matrix) {
    const now = performance.now();
    if (!first) street.streetReady.value = Math.min(1,street.streetReady.value + .08);
    street.danFade.value = Math.min(1,(now-swapped)/FADE);
    centre.set(0,2.1,0).applyMatrix4(matrix); centre.y += hillAt(centre.x,-centre.z);
    if (face < 0) {
      if (street.danFade.value < 1 || (Math.abs(night-lastNight)<.08 && centre.distanceToSquared(at) < nearest*nearest)) return;
      probe.position.copy(centre); at.copy(centre);
      if (probe.coordinateSystem !== renderer.coordinateSystem) {
        probe.coordinateSystem = renderer.coordinateSystem; probe.updateCoordinateSystem();
      }
      probe.updateMatrixWorld(true);
      night0 = night; face = 0;
    }
    if (tick++ % step) return;
    const shadows = renderer.shadowMap.autoUpdate, target = renderer.getRenderTarget();
    const side = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel(), seen = buses.visible;
    buses.visible = false;
    renderer.shadowMap.autoUpdate = false;
    spare.texture.generateMipmaps = face === 5;
    try {
      renderer.setRenderTarget(spare,face);
      renderer.render(scene,probe.children[face]);
    } finally {
      renderer.setRenderTarget(target,side,level);
      buses.visible = seen;
      renderer.shadowMap.autoUpdate = shadows;
    }
    if (++face < 6) return;
    face = -1; lastNight = night0;
    [before,shown,spare] = [shown,spare,before];
    street.danStreet.value = shown.texture; street.danBefore.value = before.texture;
    street.danFromBefore.value.copy(street.danFrom.value); street.danFrom.value.copy(at);
    swapped = first ? -Infinity : performance.now(); first = false;
    street.danFade.value = swapped > 0 ? 0 : 1;
  }
  function finish(mat, front, night, sun, sky) {
    if (front) mat.transparent = true;
    const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + (front ? '-dan-cab' : '-dan-gloss');
    if (mat.isMeshStandardMaterial) mat.roughness = .31;
    mat.onBeforeCompile = function (sh, renderer) {
      previous.call(this,sh,renderer);
      if (front) {
        sh.uniforms.uBusN = night;
        sh.uniforms.danSun = { value: sun };
        sh.vertexShader = 'varying vec3 vBP;\n'+sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vBP = position;');
        sh.fragmentShader = '#define DAN_CAB 1\nuniform float uBusN; uniform vec3 danSun; varying vec3 vBP;\n' + sh.fragmentShader;
      }
      Object.assign(sh.uniforms,street);
      sh.uniforms.danHorizon=sky.uHor;sh.uniforms.danZenith=sky.uTop;
      sh.vertexShader = 'varying vec3 danOffset, danPlace; uniform vec3 danFrom;\n' + sh.vertexShader.replace('#include <project_vertex>',
        `#include <project_vertex>
        danOffset = mat3(instanceMatrix) * (position - vec3(0.,2.1,0.));
        danPlace = (instanceMatrix * vec4(position,1.)).xyz - danFrom; danPlace.y += hillUp;`);
      sh.fragmentShader = `varying vec3 danOffset, danPlace;
        #ifdef GF_MIRROR
        vec4 gfMirror(vec3 P,vec3 R,float rough);
        uniform vec3 danHorizon,danZenith;
        #endif
        uniform samplerCube danStreet, danBefore; uniform vec3 danFrom, danFromBefore; uniform float danFade;
        // The street stands about 22 m away. Vehicles far from the probe stop at 14 m.
        vec3 danShift(vec3 p) { return p*min(1.,14./max(length(p),.01))/22.; }
        vec3 danLook(vec3 d, float bias) {
          #ifdef GF_MIRROR
          vec3 sky=mix(danHorizon,danZenith,smoothstep(.0,.75,d.y));
          sky*=mix(.24,1.,smoothstep(-.08,.08,d.y));
          vec4 streetHit=gfMirror(danPlace+danFrom,normalize(d),.095+bias*.068);
          return mix(sky,streetHit.rgb,streetHit.a);
        #else
          return mix(textureCube(danBefore,d+danShift(danPlace+danFrom-danFromBefore),bias).rgb,
            textureCube(danStreet,d+danShift(danPlace),bias).rgb,danFade);
        #endif
        }
      ` + sh.fragmentShader.replace(
        '#include <opaque_fragment>', `
        vec3 pigment = texture2D(map,vMapUv).rgb;
        float glass = smoothstep(.011,.023,pigment.b) * (1.-smoothstep(.098,.15,pigment.b))
                    * step(pigment.r*1.12,pigment.b) * step(pigment.b*.46,pigment.g) * step(.62,vBP.y) * step(vBP.y,2.68);
        vec3 eye = normalize(vViewPosition);
        vec3 direction = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        // Slight vertical curvature in the glazing.
        direction.y += .035 + .045*(vBP.y-1.95);
        direction.y += .003*sin(vBP.x*4.7)*step(1.22,abs(vBP.z));
        float grazing = pow(1.-clamp(dot(eye,normal),0.,1.),4.);
        vec3 reflected = danLook(direction,mix(1.9,0.,glass));
        outgoingLight += reflected * mix(.032,.22,glass) * (.68+grazing) * vec3(.72,.90,1.);
        #ifdef DAN_CAB
          float lower = 1.-step(1.15,vBP.y);
          vec3 coatRay = inverseTransformDirection(reflect(-eye,normalize(normal+
            mat3(viewMatrix)*normalize(danOffset)*.5)),viewMatrix);
          float folded = exp(-abs(vBP.y-.54)*110.) + exp(-abs(vBP.y-.948)*125.);
          outgoingLight += lower*(danLook(coatRay,0.)*.027+
            vec3(.04,.135,.25)*folded)*(1.-.82*uBusN);
          if (abs(vBP.z)>.69 && vBP.y<.4 && pigment.r>.56)
            outgoingLight += vec3(.72,.84,1.)*(.4+uBusN*1.25);
          // A bowed glass surface with a darker sun strip and a ceramic perimeter.
          vec2 corner = abs(vec2(vBP.z,vBP.y-1.862))-vec2(1.046,.628);
          float edge = length(max(corner,0.)) + min(max(corner.x,corner.y),0.) - .08;
          if (edge < 0.) {
            vec3 curved = normalize(normal + mat3(viewMatrix) * normalize(danOffset) * .55);
            vec3 ray = inverseTransformDirection(reflect(-eye,curved),viewMatrix);
            vec3 street = danLook(ray,0.);
            street *= 1.045;
            float sheen = pow(1.-clamp(dot(eye,curved),0.,1.),4.);
            float glint = max(0.,dot(ray,danSun));
            street += vec3(1.,.96,.86)*(1.-uBusN)*(pow(glint,220.)*.36 + pow(glint,1400.)*6.);
            float strip = smoothstep(2.33,2.55,vBP.y);
            outgoingLight = street*vec3(.48,.59,.64)*(.72+sheen) + vec3(.005,.015,.022);
            outgoingLight *= mix(vec3(1.),vec3(.16,.68,.62),strip);
            diffuseColor.a = mix(.53+.3*sheen,1.,max(strip*.65,smoothstep(-.022,0.,edge)));
          }
        #endif
        #include <opaque_fragment>`);
      busCoat(sh);
    };
  }
  function lamps(material, night) {

    material.customProgramCacheKey = () => 'dan-hardware';
    material.onBeforeCompile = function(sh, renderer) {

      sh.uniforms.danNight = night;
      sh.vertexShader = 'varying vec3 danPoint;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n danPoint = position;');
      sh.fragmentShader = 'uniform float danNight; varying vec3 danPoint;\n' + sh.fragmentShader.replace(
        '#include <opaque_fragment>', `
        if (danPoint.x>5.88 && danPoint.y<.89 && danPoint.y>.55 && abs(danPoint.z)>.68) {
          float bulb = clamp(floor((1.075-abs(danPoint.z))/.154+.5),0.,2.);
          vec2 q = vec2(abs(danPoint.z)-1.075+bulb*.154,danPoint.y-.76+bulb*.059)/(.06*(1.-.17*bulb));
          float r = length(q);
          if (r<1.) {
            float flutes = .55+.45*cos(atan(q.y,q.x)*22.+r*15.);
            float rim = smoothstep(.8,.96,r);
            float beam = bulb<.5 ? .32+danNight*3. : .012;
            vec3 lens = vec3(.86,.92,1.)*(rim*.31+flutes*.095+.06*smoothstep(-.1,.45,-q.y));
            lens += vec3(1.,.92,.78)*beam*(1.-smoothstep(.24,.84,r))*(.69+flutes*.31);
            outgoingLight = lens+vec3(1.)*exp(-22.*dot(q-vec2(-.21,.4),q-vec2(-.21,.4)));
          }
        }
        if (danPoint.x>3. && danPoint.x<5.91 && danPoint.y>1. && danPoint.y<2.72)
          outgoingLight += vColor.rgb * (.28+.29*danNight);
        #include <opaque_fragment>`);
    };
  }
  return { capture, finish, lamps, street };
}

// Share static attributes across operators. Each draw still needs its own fade buffer.
let coach, rear, shadow;
function sharedGeometry(source) {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name,attr);
  for (const group of source.groups) g.addGroup(group.start,group.count,group.materialIndex);
  return g;
}
export function coachModel(phone, colored) {
  coach ??= coachGeometry(phone,colored);
  shadow ??= contactShadow();
  return {geo:sharedGeometry(coach),shadow};
}
let farTrailer;
export function trailerGeometry(colored,distant=false) {
  if(distant){
    if(!farTrailer){
      const shell=new THREE.BoxGeometry(6,2.9,2.55).translate(0,1.7,0).toNonIndexed();
      const gear=distantChassis(colored,true);
      const n=shell.attributes.position.count;
      shell.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));
      gear.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(gear.attributes.position.count*2),2));
      farTrailer=mergeGeometries(hubs([shell,gear]));
      for(const g of shell.groups)farTrailer.addGroup(g.start,g.count,g.materialIndex);
      farTrailer.addGroup(n,gear.attributes.position.count,6);
    }
    return sharedGeometry(farTrailer);
  }
  if (!rear) {
    const body = new RoundedBoxGeometry(6,2.9,2.55,1,.17).translate(0,1.7,0);
    const parts = [colored(new THREE.BoxGeometry(5.8,.16,2.33).translate(0,.22,0),0x191c22)];
    for (const sign of [-1,1]) {
      for (const [r,z,color] of [[.5,1.22,0x17191c],[.315,1.24,0xb5b9bd],[.18,1.26,0x3b4146]]) {
        parts.push(onHub(colored(new THREE.CylinderGeometry(r,r,.17,20).rotateX(Math.PI/2).translate(0,.38,sign*z),color),0));
      }
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        parts.push(onHub(colored(new THREE.CylinderGeometry(.043,.043,.01,8).rotateX(Math.PI/2)
          .translate(.245*Math.cos(a),.38+.245*Math.sin(a),sign*1.33),0x101317),0));
      }
    }
    const gear = mergeGeometries(hubs(parts));
    gear.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(gear.attributes.position.count*2),2));
    const n=body.attributes.position.count;
    body.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));
    rear=mergeGeometries(hubs([body,gear]));
    for(const group of body.groups) rear.addGroup(group.start,group.count,group.materialIndex);
    rear.addGroup(n,gear.attributes.position.count,6);
  }
  return sharedGeometry(rear);
}

// Rendering only. Front bumper +6, leading body 10.4, connector 1.6,
// rear body 6. The passive axle follows 3.8 m behind the hinge.
const trails = new WeakMap();
export function busPose(ride, x, y, yaw, frame) {
  let state = trails.get(ride);
  if (!state || state.vehicle !== ride.veh) {
    state = { vehicle:ride.veh, doors:articulatedDoors(ride.veh) };
    trails.set(ride,state);
  }
  return state.doors ? followHinge(state,x,y,yaw,frame) : null;
}

export function followHinge(state,x,y,yaw,frame) {
  const u=Math.cos(yaw), v=Math.sin(yaw);
  const hx=x-5.2*u, hy=y-5.2*v;
  let bend=0;
  if (state.frame===frame-1 && Math.hypot(hx-state.hx,hy-state.hy)<5) {
    const delta=Math.atan2(hy-state.ay,hx-state.ax)-yaw;
    bend=THREE.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.96,.96);
  }
  const angle=yaw+bend, a=Math.cos(angle), b=Math.sin(angle);
  Object.assign(state,{frame,hx,hy,bend,angle,ax:hx-3.8*a,ay:hy-3.8*b,
    frontX:x+.8*u,frontY:y+.8*v,endX:hx-6.8*a,endY:hy-6.8*b});
  return state;
}

// Each rib bisects a slice of the space between the two body end planes.
// Overlapping rubber ribs close up on the inside and fan out on the outside.
export function bellowsGeometry() {
  const g=new THREE.BoxGeometry(.36,2.78,2.37).translate(0,1.7,0).toNonIndexed();
  const rib=new THREE.BoxGeometry(.055,2.83,2.43).translate(0,1.7,0).toNonIndexed();
  for (const part of [g,rib]) part.setAttribute('color',new THREE.BufferAttribute(
    new Float32Array(part.attributes.position.count*3).fill(part === g ? .028 : .14),3));
  return mergeGeometries([g,rib]);
}
export function positionRib(obj, pose, yaw, t) {
  const angle=yaw+t*pose.bend;
  const offset=.8*(1-2*t);
  obj.position.set(pose.hx+offset*Math.cos(angle),.12,-pose.hy-offset*Math.sin(angle));
  obj.rotation.set(0,angle,0);
  obj.scale.set(1,1,1);
  obj.updateMatrix();
}
