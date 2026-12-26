// Mobile parking uses the second LOD at every distance. Keep that existing
// mesh byte-for-byte, with the same padding and the same model IDs.
export function parkingLayout(cars) {
  let offset = 0;
  return cars.map(({ lod }) => {
    const { o, v, i } = lod[1];
    const length = Math.ceil(v*6/4)*4 + v*8 + Math.ceil(i*2/4)*4;
    const row = { source:o, length, o:offset, v, i };
    offset += length;
    return row;
  });
}
