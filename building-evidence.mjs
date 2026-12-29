// Snapshot the availability mask before any roof variants or mapped
// colours substitute a visual fallback. One byte per record.
export function roofSampleMask(rgba) {
  const sampled = new Uint8Array(rgba.length >> 2);
  for (let i=0; i<sampled.length; i++) sampled[i]=+(rgba[i*4+3]!==255);
  return sampled;
}

// All strings here describe a source or the reconstruction. A mapped
// spelling of a colour is not a calibrated optical measurement.
export function buildingEvidence(b, aerial, he) {
  const t = (en, local) => he ? local : en;
  const rows = [[t('Outline','מתאר הבניין'), b.flags & 8 ? 'OpenStreetMap' :
    t('Municipal data','נתוני העירייה')]];
  const dark = b.finishSource === 'glass';
  rows.push([dark ? t('Glazing tint','גוון הזכוכית') : t('Façade colour','צבע החזית'),
    b.finishSource ? t('OSM colour tag','תג צבע ב־OSM') :
      t('Reconstructed','שחזור חזותי')]);
  if (aerial[b.i] || b.taggedRoofColour)
    rows.push([t('Roof colour','צבע הגג'), aerial[b.i] ?
      t('Aerial sample, 2022','דגימה מתצלום אוויר, 2022') :
      t('OSM colour tag','תג צבע ב־OSM')]);
  if (b.roofForm && (b.roofed || b.roofForm === 'flat'))
    rows.push([t('Roof shape','צורת הגג'), 'OpenStreetMap']);
  const units = b.hot?.length || 0;
  if (units) {
    let fitted=0;
    for(const item of b.hot) if (item[3]>=166) fitted++;
    const other=units-fitted;
    rows.push([t('Solar heaters','דודי שמש'),[
      fitted && t(`${fitted} from imagery`,`${fitted} לפי תצלום אוויר`),
      other && t(`${other} inferred`,`${other} לפי אומדן`)
    ].filter(Boolean).join(' · ')]);
  }
  return rows;
}
