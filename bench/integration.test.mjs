import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const dir = new URL('../',import.meta.url);
const source = name => readFileSync(new URL(name,dir),'utf8');
test('static namespace calls refer to exports of this local version',()=>{
  const app=source('app.js');
  for(const [,ns,file] of app.matchAll(/^import \* as (\w+) from ['"](\.\/[^?'"]+)/gm)){
    const code=source(file);
    const names=new Set([...code.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+(\w+)/g)].map(q=>q[1]));
    for(const [,list] of code.matchAll(/export\s*\{([^}]+)\}/g)) for(const key of list.split(',')) names.add(key.trim().split(/\s+/).pop());
    for(const [,name] of app.matchAll(new RegExp('\\b'+ns+'\\.(\\w+)\\s*\\(','g'))) assert.ok(names.has(name), ns+'.'+name+' absent from '+file);
  }
});
test('entry point and runtime imports agree on a single module revision',()=>{
  const versions=new Set();
  for(const file of readdirSync(dir).filter(f=>/\.(?:m?js|html)$/.test(f))){
    for(const [,v] of source(file).matchAll(/\.m?js\?v=(\d+|VV)/g)) versions.add(v);
  }
  assert.equal(versions.size,1,[...versions].join(', '));assert.ok(!versions.has('VV'));
});
