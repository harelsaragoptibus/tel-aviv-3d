"""Extract the former airfield buildings and unfinished roads from a LOCAL
OSM 0.6 map JSON. Original bounds 34.7764,32.1021 to 34.7889,32.1213.
No network access. No change to road, lane, address or building indices.
"""
import argparse
import json
from pathlib import Path

building_ids = {95099886: 'wings', 1181766461: 'tower'}
ways = {
    1252864459, 1252864460, 1436869046, 1436869050, 1523490321, 1558612413, 1559197134,
    1561772926, 1561772928, 1561772929, 1561772930, 1561954741,
    1561954742, 1563513083, 1563513084, 1576307901, 1576307902, 1576307903,
}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--out',type=Path,default=Path('sde-survey.mjs'))
    args=parser.parse_args()
    data=json.loads(args.source.read_text())['elements']
    nodes={e['id']:[round((e['lon']-34.7935)*94314.515726,2),
                    round((e['lat']-32.0875)*110950,2)] for e in data if e['type']=='node'}
    roads=[]
    parts={}
    for e in data:
        if e['type']!='way':
            continue
        key=e['id']
        if key in building_ids:
            assert e['nodes'][0]==e['nodes'][-1]
            levels=int(e['tags']['building:levels'])
            parts[building_ids[key]]=[key,levels,[nodes[n] for n in e['nodes'][:-1]]]
        if key in ways:
            assert e['tags'].get('highway')=='construction', (key,e['tags'])
            roads.append([key,e['tags']['construction'],[nodes[n] for n in e['nodes']]])
    assert len(parts)==2 and len(roads)==len(ways)
    emit=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'))
    out=['// Generated with scripts/sde_survey.py. © OpenStreetMap contributors, ODbL 1.0.',
         '// Map coordinates in metres. The second field is storeys for the two',
         '// structures, or the future road class for unfinished alignments.']
    for name,row in sorted(parts.items()):
        out.append('export const '+name+'='+emit(row)+';')
    out.extend(['export const gradedStreets=[',*['  '+emit(row)+',' for row in sorted(roads)],'];',''])
    args.out.write_text('\n'.join(out))

if __name__=='__main__':
    main()
