// Handwritten prices are illustrative, never shop data. Rows 0–3 of
// the canvas already contain the produce price cards.
export function clothesCards(g) {
  const prices=['2 ב־50','₪ 29','₪ 35','3 ב־60','₪ 25','2 ב־30','₪ 45','3 ב־50'];
  const labels=['חולצות','תיקים','כובעים','צעיפים','חולצות','גרביים','כובעים','גופיות'];
  for(let i=0;i<8;i++){
    const x=(i%4)*128,y=256+64*Math.floor(i/4);
    g.fillStyle=i%3===0?'#ffde44':'#fff8e9';
    g.fillRect(x+2,y+2,124,60);
    g.fillStyle='#382828';
    g.textBaseline='middle';g.textAlign='center';g.font='700 20px Arial';
    g.fillText(labels[i],x+64,y+14);
    g.font='bold 33px Arial';g.fillStyle=i%3===0?'#222323':'#b22c28';
    g.fillText(prices[i],x+65,y+43,116);
  }
}

export function tags(kind,box,G,things,h,id) {
  const k=kind==='hats'?2:kind==='cloth'?0:1;
  const label=k+(k===1 || h(id,65)>.55?0:4);
  // A plywood clip, card, and two small clips on the forward edge.
  const x=(h(id,64)-.5)*1.58;
  box(G,x,-.77,.53,.732,.39,.024,0xc4b18c);
  for(const u of [-.14,.14])box(G,x+u,-.638,.712,.78,.016,.286,0x5e6264);
  things.push(['card',x,-.79,.63,0,16+label]);
  if(k===1||h(id,71)<.42)return;
  const u=(h(id,91)>.5?1:-1)*.86;
  const y=k===2?1.52:1.84, v=k===2?-.31:-.551;
  box(G,u,v,y-.084,y+.092,.35,.024,0x878680);
  if(k===0)box(G,u,v,y+.045,y+.76,.012,.02,0xa9a39c);
  things.push(['card',u,v-.025,y,0,16+k]);
}
