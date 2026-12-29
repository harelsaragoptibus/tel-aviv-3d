// Gabled warehouses at Jaffa Port. The outlines and ridge bends come
// from the existing survey. The 2022 overhead view shows paired arrays
// at the centre of the west shed, two groups separated by a broad skylight
// on the north wing. Fasteners and individual module counts are typical.
const blend=(a,b,t)=>a+(b-a)*t;
const centre=([a,b])=>a.map((x,i)=>(x+b[i])*.5);
export function roofBand(id,station,side){
  if(id===45130)return {along:[[.033,.47],[.518,.967]],range:side?[.465,.84]:[.435,.804]};
  if(id===39349&&station===2)return {along:[[.093,.43],[.659,.948]],range:side?[.396,.94]:[.35,.96]};
  return null;
}
export function portRoof(K,id,outline,z,rise,sheet,wall,mobile=false){
  const ridge=outline.map(centre);
  function section(i,side){
    const a=outline[i][side], b=outline[i+1][side];
    const m=ridge[i], n=ridge[i+1];
    const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
    const width=(Math.hypot(a[0]-m[0],a[1]-m[1])+Math.hypot(b[0]-n[0],b[1]-n[1]))*.5;
    const q=(u,v,h)=>[
      blend(blend(a[0],b[0],u),blend(m[0],n[0],u),v),
      blend(blend(a[1],b[1],u),blend(m[1],n[1],u),v),z+rise*v+h
    ];
    const quad=(u,t,v,w,h,col)=>K.quad(q(u,v,h),q(t,v,h),q(t,w,h),q(u,w,h),col);
    quad(0,1,0,1,0,sheet);
    // Long sheets have a ridge flashing. The raised seams run downhill.
    quad(0,1,1-.19/width,1,.039,'#969fa3');
    const count=Math.ceil(length/(mobile?3.6:1.16)), step=1/count;
    for(let i=1;i<count;i++){
      const u=i*step;
      quad(u-.038/length,u+.016/length,0,1,.026,'#859195');
    }
    // Outboard gutter and vertical downstand, visible under the eave.
    const p=q(0,0,.028),r=q(1,0,.028);
    K.quad(p,r,q(1,0,-.135),q(0,0,-.135),'#787f81');
    if(id===39349&&i===2){
      quad(.445,.646,0,1,.041,'#819094');
      for(let j=1;j<5;j++){
        const u=.445+j*.04;
        quad(u,u+.0014,0,1,.053,'#a4aaad');
      }
    }
    const band=roofBand(id,i,side);
    if(!band)return;
    const [base,edge]=band.range;
    const rows=mobile?2:Math.max(2,Math.round((edge-base)*width/1.97));
    for(const [from,to] of band.along){
      const columns=Math.round((to-from)*length/(mobile?2.44:1.15)), gap=(to-from)/columns;
      // A dark support tray under pale metal joints, inset absorbers above.
      quad(from-.036/length,to+.036/length,base-.006,edge+.006,.084,'#596365');
      for(let k=0;k<=rows;k++){
        const v=blend(base,edge,k/rows);
        quad(from,to,v-.0008,v+.0008,.092,'#b3bfc4');
      }
      for(let j=0;j<columns;j++){
        const u=from+j*gap;
        for(let k=0;k<rows;k++){
          const a=blend(base,edge,k/rows), b=blend(base,edge,(k+1)/rows);
          const tone=['#212f3f','#273344','#21303c','#243444'][(j+3*k)%4];
          const space=mobile ? .003 : .0016;
          quad(u+.024/length,u+gap-.024/length,a+space,b-space,.102,tone);
        }
      }
    }
  }
  for(let i=0;i<outline.length-1;i++)for(const side of [0,1])section(i,side);
  for(const i of [0,outline.length-1])
    K.tri([...outline[i][0],z],[...outline[i][1],z],[...ridge[i],z+rise],wall);
}

// Door head, side guides and main frame, part of the hall mesh. Mounted
// hardware follows the wall rather than a single cardinal direction.
export function warehouseBay(K,F,u,glass,mobile){
  const dark='#5c6262', frame='#8d9393';
  const half=glass?2.77:2.59;
  for(const side of [-1,1]){
    K.box(F,u+side*half,.128,.164,.234,-.13,4.64,frame);
    K.box(F,u+side*(half+.017),.241,.059,.031,.08,4.63,dark);
  }
  K.box(F,u,.127,2*half+.32,.248,4.42,4.68,'#818988');
  if(glass){
    K.panel(F,u,.157,.018,5.4,.16,dark,0);
    if(!mobile)for(let s of [-1,1]) K.box(F,u+.35*s,.17,.047,.079,.85,1.57,'#adb7b6');
  }else{
    K.panel(F,u,.129,.025,5,.164,dark,0);
    K.panel(F,u,.137,.091,.073,4.31,frame,0);
    if(!mobile){
      for(const t of [-1.68,-.55,.55,1.68]){
        K.panel(F,u+t,.126,3.24,.93,.75,'#c4c1b4',0);
        K.panel(F,u+t,.144,3.31,.826,.612,'#3d4c52',0);
      }
      for(const t of [-.22,.22])K.box(F,u+t,.15,.096,.14,1.02,1.13,'#b9bcb4');
    }
  }
}
