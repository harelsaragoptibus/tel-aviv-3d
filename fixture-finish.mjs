// Street kit uses one batched material. Classify the component palette before
// instance tint, so a bin's galvanised axle and plastic body age differently.
// Values are an appearance model, not a survey of painted finishes.
// Play sets combine painted metal, rubber and timber in a single kit.
// Scope the palette to the playground so another fixture can use the
// same colour for a different material.
const playSets=/^p(?:Metal|Wood|Nest|Spring|Seesaw|Swing|Carousel|Pyramid|Ladder|Beam|House|Car|Zip|Sand)$/;
const hardware = /^(lRound|lSquare|lOct|wire|rack|signP|nameP|bollardG|aIec|aCobra|repair)$/;
const enamel = /^(hydrantT?|lIron|a[A-Z].*|postbox|bike|moped|kick|gasBot|controller|cabinetS?|elec|g[A-Z].*|ticket|bollard|benchYellow)$/;
const resin = /^(bin(240)?|bigBlue|bigOrange|dogbin|cone|textile|chairW|frog|battery|p(?!allet|lanter).+)$/;

const STEEL = [119, 225], ZINC = [141, 194], IRON = [161, 114];
const PAINT = [103, 0], PLASTIC = [137, 0], WOOD = [190, 0];
const RUBBER = [199, 0], CEMENT = [221, 0], LENS = [55, 0];
export function fixtureFinish(kit, rgb) {
  if(kit==='frameS')return [195,0];
  if(playSets.test(kit)) {
    switch(rgb) {
      case 0x9aa0a3: case 0x8b9092: return STEEL;
      case 0x6d7173: return ZINC;
      case 0x2c2f31: return IRON;
      case 0x9b7b56: case 0x7d6244: case 0xb79a74: return WOOD;
      case 0x1f2123: case 0x2b3646: case 0x4a4e52: case 0x565b5e: return RUBBER;
      case 0x3c5f86: case 0x5a5f63: return PAINT;
      case 0xc9b27e: case 0xc4ab76: case 0xcdb886: return CEMENT;
      default: return PLASTIC;
    }
  }
  switch (rgb) {
    case 0xb4b9bc: return STEEL;
    case 0x8c9195: return ZINC;
    case 0x17191a: return IRON;
    case 0xf4f0df: return LENS;
    case 0x7a4a2c: case 0x5d4029: return WOOD;
    case 0xb7b2a7: return CEMENT;
  }
  if ((kit==='bike'||kit==='kick'||kit==='moped') &&
     (rgb >> 16) < 42 && ((rgb>>8)&255)<42 && (rgb&255)<42) return RUBBER;
  if (hardware.test(kit)) return rgb === 0x2d3134 ? PAINT : ZINC;
  if (enamel.test(kit)) return PAINT;
  if (resin.test(kit)) return PLASTIC;
  return /[Ww]ood|[Bb]ench|picnic|pallet|bookcase/.test(kit) ? WOOD : CEMENT;
}

// Store two bytes per vertex, no extra draws or texture samplers.
export function fitFixture(geometry, kit, THREE) {
  const c = geometry.attributes.color;
  if (!c || geometry.attributes.aFinish || kit === 'pad') return geometry;
  const finish = new Uint8Array(c.count * 2), sample = new THREE.Color();
  const paint=new Uint8Array(c.count);
  const cycle=kit==='bike'||kit==='kick'||kit==='moped';
  let r=-1, g=-1, b=-1, pair;
  for(let i=0; i<c.count; ++i) {
    if(r!==c.getX(i)||g!==c.getY(i)||b!==c.getZ(i)){
      r=c.getX(i); g=c.getY(i); b=c.getZ(i);
      pair=fixtureFinish(kit,sample.setRGB(r,g,b).getHex());
    }
    paint[i]=!cycle||Math.min(r,g,b)>.66?255:0;
    finish[2*i]=pair[0]; finish[2*i+1]=pair[1];
  }
  geometry.setAttribute('aPaint',new THREE.Uint8BufferAttribute(paint,1,true));
  geometry.setAttribute('aFinish', new THREE.Uint8BufferAttribute(finish, 2, true));
  return geometry;
}
