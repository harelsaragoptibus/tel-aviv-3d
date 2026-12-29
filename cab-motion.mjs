// Signed acceleration is inferred from playback speed, not measured engine
// output. Dampen sample-to-sample variation and ignore discontinuous GPS fixes.
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
export function panelMotion(){
  let last=null, accel=0, angle=0, signal=0, hold=0;
  return {
    reset(){last=null; accel=angle=signal=hold=0;},
    step(kmh,turn,dt){
      const speed=Math.max(0,kmh||0)/3.6;
      const gap=dt<=0 || dt>.3 || last==null || Math.abs(speed-last)>4;
      const seconds=clamp(dt,.001,.09);
      const force=gap ? 0 : clamp((speed-last)/dt,-4,3);
      accel=gap ? 0 : accel+(force-accel)*(1-Math.exp(-seconds*3.6));
      last=speed;
      // turn is the yaw error at a 7/s smoothing rate. Approximate the
      // steering angle from a 5.9 m wheelbase, capped at 1.4 turns of lock.
      const target=clamp(16*Math.atan2(5.9*7*turn,Math.max(4,speed)),-8.8,8.8);
      angle+=clamp((target-angle)*(1-Math.exp(-seconds*7)),-seconds*6,seconds*6);
      hold=Math.max(0,hold-seconds);
      if(Math.abs(angle)>.9&&Math.abs(turn)>.012&&speed>.5){
        signal=Math.sign(angle); hold=.83;
      }else if(!hold) signal=0;
      return {angle,signal,accel};
    }
  };
}
