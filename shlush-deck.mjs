// The survey shows one four-metre approach. The narrow deck, side strips
// and red/white kerb paint follow the 2022/23 overhead and ground views.
// Rail members, joints and slab dimensions are visual estimates in metres.
export const bridgeHalf=3.18, roadHalf=1.88, roadway=.047, pavement=roadway+.12;
export function shlushDeck(K,P,box,mid,half,W) {
  const a=mid-15,b=mid+15;
  const plane=(lo,hi,x,y,z,c)=>K.quad(P(lo,x,z),P(hi,x,z),P(hi,y,z),P(lo,y,z),K.col(c));
  // The side stones share their top with the poured walkway.
  box(a-.4,b+.4,-W+.1,W-.1,-.06,roadway-.01,'#948f83');
  const tints=['#8f8b84','#958f87','#8e8b84','#928e88'];
  for(let i=0;i<6;i++){
    const s=a+5*i;
    plane(s,s+4.974,-roadHalf,roadHalf,roadway,tints[i%4]);
    plane(s+4.974,s+5,-roadHalf,roadHalf,roadway,'#5d5a57');
  }
  for(const sign of [-1,1]){
    const side=(lo,hi,x,y,z0,z1,c,o)=>box(lo,hi,sign>0?x:-y,sign>0?y:-x,z0,z1,c,o);
    side(a,b,roadHalf+.14,W-.12,roadway-.02,pavement,'#b8afa0',{top:'#c4bfb3'});
    for(let j=0;j<40;j++){
      const s=a+j*.75;
      side(s,s+.748,roadHalf,roadHalf+.14,roadway-.005,pavement,
        j%2?'#9f4434':'#dbd3c6',{top:j%2?'#bb7660':'#d2cbbc'});
      if(j%4===0)plane(s,s+.015,sign*(roadHalf+.14),sign*(W-.38),pavement+.002,'#807d72');
    }
    const y=sign*(W-.16), A=mid-half, B=mid+half,iron='#39434b',edge='#687278';
    for(const [h,t,w,col] of [[.22,.06,.1,iron],[.61,.06,.09,iron],[1.03,.095,.17,edge]])
      K.bar(P(A,y,h),P(B,y,h),w,t,col);
    const hand=y-sign*.235;
    K.bar(P(A,hand,1.36),P(B,hand,1.36),.038,.038,iron);
    for(let j=0;j<=6;j++){
      const s=A+(B-A)*j/6;
      box(s-.051,s+.051,y-.063,y+.063,.12,1.13,iron);
      K.bar(P(s,y,1.06),P(s,hand,1.36),.047,.041,iron);
      for(const off of [-.037,.037])
        box(s+off-.012,s+off+.012,hand-.018,hand+.018,1.34,1.405,edge);
    }
    // Two-sided welded mesh sheets. Fine wires are quads, rails are solid.
    const wire=K.col('#505e61');
    for(let j=1;j<144;j++){
      const s=A+j*(B-A)/144;
      K.quad(P(s,y,.265),P(s+.011,y,.265),P(s+.011,y,1.05),P(s,y,1.05),wire);
    }
    for(let h=.315;h<1.03;h+=.075)
      K.quad(P(A,y,h),P(B,y,h),P(B,y,h+.009),P(A,y,h+.009),wire);
    // Stone copings on the two approaches to the open span.
    for(const [lo,hi] of [[a,A],[B,b]]){
      for(let s=lo;s<hi-.03;s+=.88)
        side(s,Math.min(s+.871,hi),W-.411,W+.03,.95,1.038,'#c3b69f',{top:'#e0d5c0'});
    }
  }
}
