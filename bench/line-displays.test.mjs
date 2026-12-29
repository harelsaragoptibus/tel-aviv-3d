import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {norm, searchQuery, withBare} from '../find.js';
import {stopEnglish, stopAliases, destination, lineDestinations, lineSubtitle} from '../transit-english.mjs';

const {stops,routes}=JSON.parse(readFileSync('transit.json','utf8'));
const groups=new Map();
for(const [ref,r] of Object.entries(routes)){
  if(r.t!==3 && r.t!==0)continue;
  const key=r.a+'|'+r.s;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(ref);
}

test('display spellings retain the original stop search names, codes and locations',()=>{
  const source=JSON.stringify(stops);
  for(const [code,expected] of [
    [28665,'Diamond Exchange Market/Jabotinsky Road'],
    [20784,'Dizengoff Center/King George'],
    [25608,'Dizengoff Center/Ben Zion Boulevard'],
    [20783,'Rothschild Blvd/Allenby'],
    [28538,'Textile Center/HaMered']
  ]){
    const stop=stops.find(s=>s[2]===code),english=stopEnglish(stop);
    assert.equal(english,expected);
    assert.ok(stopAliases(stop,english).includes(stop[4]));
    assert.equal(stopEnglish([...stop.slice(0,4),'Different Name']),'Different Name');
  }
  for(const [code,alias] of [[20546,'Shalma'],[20453,'Shalma LRT Station'],[28581,'Sarona Complex/Eliezer Kaplan']]){
    const stop=stops.find(s=>s[2]===code);
    assert.ok(stopAliases(stop,stopEnglish(stop)).includes(alias));
  }
  assert.equal(JSON.stringify(stops),source);
});

test('old and corrected spellings both remain exact stop queries',()=>{
  let corrected=0;
  for(const stop of stops){
    const name=stopEnglish(stop),aliases=stopAliases(stop,name);
    if(!aliases.length)continue;
    const keys=withBare([norm(stop[3]),norm(name),String(stop[2]),...aliases.map(norm)]);
    for(const q of [stop[3],name,stop[4],String(stop[2]),...aliases].filter(Boolean)){
      const want=searchQuery('stop '+q);
      assert.ok(keys.some(k=>want.score(k,'stop')===100),q);
    }
    if(stop[4] && name!==stop[4])corrected++;
  }
  assert.ok(corrected>10);
});

test('branched routes retain every headsign and each distinct city stop count',()=>{
  for(const [key,refs] of groups){
    const expected=new Set(), headings=new Set();
    for(const ref of refs){
      const rt=routes[ref], name=destination(rt.d,rt.de,true);
      headings.add(name);
      expected.add(name+'|'+rt.st.length);
    }
    const rows=lineDestinations(refs,routes,true);
    assert.equal(rows.length,expected.size,key);
    assert.deepEqual(new Set(rows.map(q=>q.name+'|'+q.count)),expected,key);
    const summary=lineSubtitle(refs,routes,stops,true,'Towards');
    for(const head of headings)assert.ok(summary.includes(head),key+' '+head);
    assert.doesNotMatch(summary,/[א-ת]/,key);
    if(headings.size!==2)assert.ok(!summary.includes('↔'),key);
  }
  const refs=groups.get('3|480');
  assert.ok(lineDestinations(refs,routes,true).length<refs.length);
});

test('a local clip or one-way variant cannot imply a return service',()=>{
  const feed={
    a:{st:[0],o:'א',de:'East',d:'מזרח',dir:'0'},
    b:{st:[1],o:'ב',de:'West',d:'מערב',dir:'1'},
    c:{st:[1],o:'ב',de:'Branch',d:'שלוחה',dir:'1'}
  };
  const depot=[[0,0,1,'א','Depot'],[0,0,2,'ב','Yard']];
  const desc=(ids,s=depot)=>lineSubtitle(ids,feed,s,true,'Towards');
  assert.equal(desc(['a']),'Depot → East');
  assert.equal(desc(['a'],[[0,0,4,'אחר','A later stop']]),'Towards East');
  assert.equal(desc(['a','b']),'West ↔ East');
  feed.a.mkt='20048'; feed.b.mkt='24048';
  assert.equal(desc(['a','b']),'Towards East / West');
  feed.b.mkt=feed.a.mkt;
  assert.equal(desc(['b','c']),'Towards West / Branch');
  assert.equal(desc(['a','b','c']),'Towards East / West / Branch');
  assert.equal(lineSubtitle(['a','b'],feed,depot,false,'לכיוון'),'מערב ↔ מזרח');
  assert.equal(lineSubtitle(['a'],feed,depot,false,'לכיוון'),'א ← מזרח');
});

test('passenger rows and search subtitles allow full stop names on a narrow screen',()=>{
  const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const card=app.slice(app.indexOf('function busInfo('),app.indexOf('function startFollow('));
  assert.ok(card.includes('class="lrow stop-call"'));
  const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
  assert.match(css,/#info \.stop-call \.ds\s*\{[^}]*white-space:\s*normal/);
  assert.match(app,/count === 1 \? t\('stopCountOne'\)/);
  assert.match(css,/\.res \.tx b\.stop-name\s*\{[^}]*white-space:\s*normal/);
  assert.match(css,/\.res \.tx span\s*\{[^}]*overflow-wrap:\s*anywhere/);
});
