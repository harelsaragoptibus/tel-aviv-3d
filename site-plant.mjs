import {Vector3} from 'three';
const coal=0x282b2d,floor=0x494e4e,glass=0x365160,cream=0xeee8d5;
const amber=0xdda039,chrome=0xb9c2c0,edge=0x734734;

function equipment(kit,x,z,base,heading){
  const c=Math.cos(heading),s=Math.sin(heading);
  const P=(a,h,b)=>new Vector3(x+a*c+b*s,base+h,z-a*s+b*c);
  const box=(a,h,b,l,t,w,col)=>kit.slab(P(a,h,b),l,t,w,heading,col);
  const arm=(a,h,b,u,v,w,r,col,n=5)=>kit.tube(P(a,h,b),P(u,v,w),r,col,n,r,true);
  const panel=(a,h,b,l,t,col)=>kit.panel(P(a,h,b),l,t,heading,col);
  return {P,box,arm,panel};
}
export function crawler(kit,x,z,base,heading,low,rig=false){
  const {P,box,arm,panel}=equipment(kit,x,z,base,heading);
  const paint=rig?0xf0eade:amber;
  for(const b of [-1.2,1.2]){
    box(0,0,b,4.4,.85,.66,coal);
    box(0,.18,b,4.67,.5,.64,floor);
    if(!low)for(let j=-2;j<=2;j++){
      const r=j===0?.19:.255;
      arm(j*.87,.407,b-.34,j*.87,.407,b+.34,r,j&1?floor:0x76695d,7);
    }
  }
  box(.03,.57,0,2.83,.46,2.54,floor);
  arm(0,.86,0,0,1.285,0,1.13,0x33383a,low?6:12);
  box(-.61,1.25,0,4.96,.54,2.82,paint);
  box(-1.67,1.76,0,2.98,1.05,2.81,paint);
  box(-1.7,2.79,.28,2.48,.135,1.89,floor);
  box(-3.025,1.545,0,.27,.78,2.58,paint);
  box(.67,1.76,.83,1.95,1.77,1.153,coal);
  box(.67,2.02,.83,1.99,1.36,1.192,glass);
  box(.67,3.48,.83,2.02,.16,1.24,paint);
  for(const side of [-1,1]){
    box(.67+side*.97,1.96,1.405,.076,1.47,.062,coal);
    if(!low)for(let j=0;j<7;j++)panel(-2.47+.14*j,2.11,side*1.418,.058,.48,floor);
  }
  arm(-1.4,2.75,-.75,-1.4,3.48,-.75,.085,coal);
  if(rig){
    // Rotary bored pile rig. The hydraulic rams meet the mast at its
    // hinge. The soil auger is on a separate moving carriage.
    const red=0xb5462c;
    box(3,.12,0,.93,22.6,1.06,red);
    box(3.08,22.5,0,2.13,.45,1.16,coal);
    box(3.64,5.69,0,1.89,1.26,1.47,paint);
    for(const s of [-1,1]){
      arm(.9,1.79,s*.42,3,4.76,s*.44,.212,chrome);
      arm(.24,1.79,s*.42,3,11.31,s*.44,.171,chrome);
      arm(.24,1.79,s*.42,1.96,7.71,s*.43,.245,red);
      arm(3.98,22.56,s*.45,3.98,6.57,s*.45,.04,floor,4);
      box(2.52,.83,s*.455,.094,21.67,.096,paint);
    }
    arm(4.05,.02,0,4.05,21.49,0,.205,floor,7);
    for(let j=0;j<10;j++)arm(4.05,.21+.426*j,0,4.05,.433+.426*j,0,.57,edge,6);
    return;
  }
  // Articulated boom, exposed piston rods, dipper and bucket.
  arm(1.26,1.52,-.38,3.39,5.16,-.38,.495,amber,4);
  arm(3.32,5.135,-.38,6.12,5.65,-.38,.407,amber,4);
  arm(5.991,5.86,-.38,7.03,.91,-.38,.337,amber,4);
  arm(1.586,1.5,-.83,3.29,4.99,-.83,.105,chrome);
  arm(1.586,1.5,-.83,2.71,3.79,-.83,.187,amber);
  arm(3.37,5.47,-.38,5.97,6.37,-.38,.156,coal);
  arm(6.25,5.42,-.8,7.1,1.025,-.8,.091,chrome);
  arm(6.25,5.42,-.8,6.75,2.84,-.8,.153,amber);
  arm(5.988,5.68,-.89,5.988,5.68,.12,.28,floor);
  box(6.66,.018,-.38,1.52,.22,1.51,edge);
  box(7.25,.186,-.38,.34,.87,1.51,floor);
  for(const b of [-1.08,.32])kit.face(P(6.01,.21,b),P(7.42,.21,b),P(7.41,1.11,b),null,edge);
  for(let j=0;j<5;j++)box(5.858,.011,-.96+j*.295,.438,.118,.142,coal);
}

export function tipper(kit,x,z,base,heading,low){
  const {box,arm,P,panel}=equipment(kit,x,z,base,heading);
  const red=0xb63327,umber=0x885334,grey=0x687179;
  // Chassis, three axles, split rim and hub. Wheel geometry touches the
  // same surface at both ends, even on the low-detail octagonal tyres.
  box(0,.82,0,8.32,.463,2.12,floor);
  for(const a of [-3.1,-1.73,2.63])for(const e of [-1,1]){
    arm(a,.577,e*.866,a,.577,e*1.229,.577,coal,low?8:12);
    arm(a,.577,e*1.227,a,.577,e*1.246,.341,chrome,low?6:10);
    if(!low){
      arm(a,.577,e*1.245,a,.577,e*1.256,.239,grey,9);
      arm(a,.577,e*1.254,a,.577,e*1.294,.16,chrome,7);
    }
  }
  box(.256,1.213,0,7.61,.118,2.18,coal);
  box(2.871,1.245,0,2.36,.869,2.37,cream);
  box(2.871,2.10,0,2.214,1.068,2.22,glass);
  box(2.82,3.154,0,2.312,.179,2.416,cream);
  box(1.925,2.05,0,.43,1.19,2.37,cream);
  box(2.816,3.129,0,2.361,.061,2.393,coal);
  // Raked windscreen, sun visor and stepped grille.
  kit.face(P(4.062,2.102,-1.13),P(4.062,2.102,1.13),P(3.92,3.143,1.13),P(3.92,3.143,-1.13),0x263c48);
  box(4.03,3.096,0,.227,.11,2.395,grey);
  box(4.074,1.059,0,.102,.957,1.72,coal);
  box(4.115,.614,0,.163,.434,2.386,cream);
  box(4.164,.519,0,.136,.126,2.163,coal);
  box(4.201,.784,0,.017,.143,.565,0xfac442);
  for(const s of [-1,1]){
    const side=(a,h,b,l,t,w,col)=>box(a,h,s*b,l,t,w,col);
    side(3.079,2.089,1.145,1.775,1.042,.064,coal);
    panel(3.048,2.167,s*1.196,1.59,.899,glass);
    arm(4.025,2.077,s*1.142,3.902,3.191,s*1.142,.081,cream,4);
    side(3.911,2.519,1.376,.159,.559,.207,coal);
    side(3.911,2.976,1.265,.072,.069,.389,coal);
    side(4.194,.755,.937,.031,.195,.358,0xeae7d7);
    side(4.196,.816,1.134,.033,.143,.101,amber);
    side(3.743,.647,.97,.594,.628,.41,grey);
    side(.442,.558,.91,1.945,.657,.484,grey);
    side(-2.389,1.162,1.115,2.917,.138,.304,coal);
    side(-4.106,.728,.857,.164,.237,.512,red);
    side(2.442,3.332,.905,.377,.081,.339,grey);
    if(low)continue;
    side(2.442,3.395,.905,.192,.193,.18,amber);
    side(2.31,1.923,1.186,.238,.069,.035,coal);
    panel(3.153,2.137,s*1.212,.05,.915,coal);
    side(3.825,2.495,1.381,.039,.441,.152,chrome);
    side(3.762,.813,1.18,.489,.284,.065,coal);
    for(const f of [.625,.858,1.099])side(3.733,f,1.224,.61,.065,.06,chrome);
    for(const f of [-.215,1.043])side(f,.566,1.152,.075,.64,.041,coal);
    arm(4.119,2.136,s*.079,4.077,2.329,s*.917,.022,coal,4);
    for(const a of [-3.847,1.954])side(a,.319,1.027,.048,.853,.392,coal);
  }
  if(!low)for(let j=0;j<5;j++)box(4.131,1.175+j*.168,0,.029,.046,1.638,grey);
  // Ribbed steel bed, folded top lip, hinge and a loose aggregate load.
  box(-1.319,1.294,0,5.908,.282,2.46,edge);
  box(-1.319,1.524,0,5.666,1.247,2.14,0x916c4a);
  for(const s of [-1,1]){
    box(-1.319,1.481,s*1.14,5.908,1.568,.161,0xbd6b34);
    box(-1.319,3.02,s*1.14,6.026,.135,.232,edge);
    box(-1.319+s*2.892,1.47,0,.137,1.593,2.42,edge);
    for(let i=0;i<=(low?3:7);i++){
      const a=-4.194+5.74*i/(low?3:7);
      box(a,1.471,s*1.217,.091,1.604,.111,umber);
      if(!low)panel(a,1.417,s*1.299,.131,.091,i%2?cream:red);
    }
  }
  box(1.494,3.032,0,.21,.729,2.511,0xb46335);
  box(1.917,3.681,0,1.089,.107,2.612,edge);
  box(-4.294,1.486,0,.118,.147,2.489,grey);
  if(low)return;
  for(let j=0;j<9;j++){
    const a=-4.09+.61*j,b=a+.61,p1=P(a,3.197+.139*Math.sin(j*3),-.026),p2=P(b,3.197+.139*Math.sin((j+1)*3),-.026);
    for(const s of [-1,1])kit.face(P(a,2.751,s*1.05),P(b,2.751,s*1.05),p2,p1,j%3===0?0x997552:0x9f7d57);
    if(j===0||j===8)kit.face(P(j===0?a:b,2.74,-1.05),P(j===0?a:b,2.74,1.05),j===0?p1:p2,null,0x937553);
  }
}
