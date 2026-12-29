// One colour per volume for the distant silhouette. Same survey colours,
// plaster pigments, glazing variants and roof observations as the close mesh.
// The high bit of the fourth byte marks a curtain wall. The low bits vary
// window lighting, and do not depend on camera angle or frame number.
const base = [
  [217,211,199], [213,184,140], [237,225,204], [222,207,180],
  [215,198,170], [229,225,214], [93,122,135], [189,188,179],
  [179,176,170], [178,178,173], [107,128,143], [184,184,178],
];

// Variant 11 stores a 16-bit index into the tower skin table and a
// per-building random value where the other variants store RGB. Resolve
// that table once, before the tile workers are sent their compact records.
export function horizonPalette(rows) {
  const rgb=s=>[1,3,5].map(k=>parseInt(s.slice(k,k+2),16));
  return rows.map(s=>{
    const area=Math.max(0,1-s.p)*Math.max(0,1-s.s-s.t);
    const curtain=area>=.55 || !!(s.m&2);
    const pane=rgb(s.g), wall=rgb(s.w), accent=rgb(s.a);
    const frame=(s.m&1)?accent:wall;
    const tint=pane.map((g,i)=>{
      const spandrel=(s.m&2)?g*.69:(s.m&16)?accent[i]:wall[i];
      const facade=s.p*frame[i]+(1-s.p)*((1-s.s-s.t)*g+(s.s+s.t)*spandrel);
      // Leave the broad reveal and slab tones for the shader to band.
      return Math.round(curtain ? facade*.78+wall[i]*.22 : facade*.28+wall[i]*.72);
    });
    return {tint,curtain};
  });
}
export function horizonVolume({pts,p1,wrap,crown,y0,y1,ry,tint,variant}, palette) {
  const out={pts,p1,wrap,crown,y0,y1,ry,tint,variant};
  if(variant===11) {
    out.finish=tint && palette[tint[0]+256*tint[1]];
    // This is the planning pass. Close meshes read their own untouched
    // descriptor, including its per-edge exceptions and packed skin ID.
    out.tint=undefined;
  }
  return out;
}

export function horizonTint(building, volume) {
  const variant = volume.variant || 0;
  const skin = variant===11;
  const glass = skin ? (volume.finish?.curtain ?? building.style===6) : variant ? variant<=3 || variant===5 : [6,10].includes(building.style);
  let color = skin ? volume.finish?.tint : volume.tint;
  if (!color || color[0]+color[1]+color[2] < 2) color = base[glass?6:building.style] || base[0];
  const seed = (building.seed ?? building.i ?? 0) & 127;
  const k = .96+seed*.00059;
  const tone = i => Math.min(255, Math.round(k*color[i]));
  return [tone(0),tone(1),tone(2),seed+(glass?128:0)];
}

// The original ordering also serves the building picker. Hidden records
// and records with no drawable volumes contribute a zero length interval.
export function packSkin(buildings, shells, count) {
  const skylineColors = new Uint8Array(4*count);
  const skylineStarts = new Uint32Array(buildings.length+1);
  for (const shell of shells) skylineStarts[shell.number+1] += 2*shell.ring.length;
  for (let i=1;i<skylineStarts.length;i++) skylineStarts[i]+=skylineStarts[i-1];
  let v=0;
  for (const { number, volume, ring } of shells) {
    const tint=horizonTint(buildings[number],volume);
    for(let i=0;i<ring.length*2;i++) skylineColors.set(tint,4*v++);
  }
  return { skylineColors, skylineStarts };
}
