import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLog, snapshot, demo, DAY} from '../src/history.js';
import {scene} from '../src/skyline.js';
import {build} from '../src/build.mjs';

const log = ['@'+DAY*31,'\n2\t3\tsrc/view/app.jsx','4\t2\tsrc/server.js','-\t-\timg/logo.png',
             '@'+DAY*2,'\n1\t1\tsrc/test file','@'+DAY,'\n3\t0\tREADME.md',''].join('\0');

test('counts distinct commits per directory, preserves line stats and binary touches',()=>{
  const data=parseLog(log,'example',1);
  const {commits,areas}=snapshot(data,31);
  assert.equal(commits,3);
  assert.deepEqual(areas[0],{id:0,name:'src/',count:2,plus:7,minus:6,recent:2,last:31});
  assert.equal(areas.find(a=>a.name==='img/').plus,0);
  assert.equal(areas.find(a=>a.name==='/').recent,0);
  assert.equal(snapshot(data,2).areas[0].count,1);
});
test('depth, automatic file fallback, tabs and line breaks in paths',()=>{
  assert.equal(parseLog(log,'test',2).names.includes('src/view/'),true);
  assert.equal(parseLog(log,'test').names.length,5);
  assert.deepEqual(parseLog('@0\0\n1\t0\tx\ty\nz.js\0','test','files').names,['x�y�z.js']);
  const many='@0\0'+Array.from({length:6},(_,i)=>'1\t0\tlib/'+i+'/a.js\0').join('');
  assert.equal(parseLog(many,'test').depth,2);
});
test('limits buildings while keeping global commits, even empty ones',()=>{
  let raw='@0\0';
  for(let i=0;i<13;i++)raw+='@100\0'+'1\t2\t'+i+'/file\0';
  const data=parseLog(raw,'test');
  assert.equal(data.omitted,3);
  assert.equal(data.names.length,10);
  assert.equal(snapshot(data,0).commits,14);
});
test('invalid input produces a useful error',()=>{
  assert.throws(()=>parseLog('oops','x'),/Unexpected format/);
  assert.throws(()=>parseLog('@123\0','x'),/No file changes/);
});
test('HTML and SVG keep special names inert',()=>{
  const name='</script><script>alert(1)</script>&$&';
  const data=parseLog('@0\0'+'1\t0\t<a&b>\0',name,'files');
  assert.ok(!build(data).includes(name));
  const svg=scene(snapshot(data,0).areas,1,'Twilight',true,name).svg;
  assert.ok(svg.includes('&lt;a&amp;b&gt;'));
  assert.ok(!svg.includes('<script>'));
});
test('sample is reproducible and height increases as commits accrue',()=>{
  const data=demo(), areas=snapshot(data,20453).areas;
  assert.deepEqual(data,demo());
  const a=scene(areas,areas[0].count,'Twilight');
  assert.equal(a.svg,scene(areas,areas[0].count,'Twilight').svg);
  assert.ok(a.layout[0].h>a.layout[1].h);
  assert.doesNotMatch(a.svg,/NaN|undefined/);
});
