import { observations } from './osm-buildings.mjs?v=141';

// Run after volumes have been chosen, before the shared skin texture is
// sealed. A building may have left the ordinary houses path altogether.
// Never edit an existing table row. Other buildings share those rows.
const css = rgb => '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
export function finishSurvey(list,tab,records=observations){
  const result={plain:0,cladding:0,glazing:0,protected:0};
  for (const [i] of records){
    const b=list[i];
    if(!b?.observedPaint || b.hidden || b.onRoad)continue;
    const c=b.observedPaint;
    if(b.fixed || b.tw || b.lm || b.listed || b.oldTown || b.kit){
      result.protected++;
      continue;
    }
    const panes=['glass','mirror'].includes(b.osm?.material);
    if(!b.vols){
      if(panes){ result.protected++; continue; }
      b.paint=c; b.finishSource='wall';
      result.plain++;
      continue;
    }
    if(!b.auto && !b.kind) {
      if(b.paint===c){b.finishSource='wall';result.plain++;}
      else result.protected++;
      continue;
    }
    const tint=css(c), changes=new Map();
    const row=k=>{
      const old=tab.rows[k];
      if(!old || (old.m&128))return k; // blank cores, roof screens
      if(!changes.has(k)){
        // Keep metal frames and spandrels distinct from tinted glazing.
        const paint=panes ? {g:tint} : {w:tint};
        changes.set(k,tab.get('',{...old,...paint}));
      }
      return changes.get(k);
    };
    let assigned=false;
    for(const v of b.vols){
      if(v.partColour || v.crown)continue;
      if(v.variant===9 && !panes){
        v.tint=c;
        assigned=true;
      }else if(v.variant===11 && v.sk!=null){
        const k=row(v.sk);
        if(!changes.has(v.sk))continue;
        if(v.skE)v.skE=v.skE.map(row);
        v.sk=k;
        v.tint=[k&255,k>>8,v.tint[2]];
        assigned=true;
      }
    }
    if(assigned){
      b.finishSource=panes?'glass':'wall';
      result[panes?'glazing':'cladding']++;
    }
    else result.protected++;
  }
  return result;
}
