import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLog, snapshot, demo, DAY} from '../src/history.js';
import {renderSVG} from '../src/svg.js';
import {City} from '../src/city.js';
import {build} from '../src/build.mjs';

const log = ['@'+DAY*31,'\n2\t3\tsrc/view/app.jsx','4\t2\tsrc/server.js','-\t-\timg/logo.png',
             '@'+DAY*2,'\n1\t1\tsrc/test file','@'+DAY,'\n3\t0\tREADME.md',''].join('\0');

test('counts distinct commits per directory, preserves line stats and binary touches',()=>{
  const data=parseLog(log,'example',1);
  const {commits,areas}=snapshot(data,31);
  assert.equal(commits,3);
  assert.deepEqual(areas[0],{id:0,name:'src/',count:2,plus:7,minus:6,recent:2,last:31,lang:'JavaScript'});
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
  const {svg}=renderSVG(data,{labels:true,caption:name});
  assert.ok(svg.includes('&lt;a&amp;b&gt;'));
  assert.ok(!svg.includes('<script>'));
});
test('sample is reproducible and height increases as commits accrue',()=>{
  const data=demo();
  assert.deepEqual(data,demo());
  const city=new City(data,{width:900,height:260}),tall=id=>city.buildings.find(b=>b.id===id).h;
  assert.ok(tall(0)>tall(1));
  const end=tall(0);
  city.setDay(data.rows[40][0]);
  assert.ok(tall(0)<=end);
});
test('version 2 of the log keeps names, time zones and hours',()=>{
  // 1970-01-02 01:00 in +0200 is 23:00 UTC the day before.
  const raw=['@82800 82800 +0200 Ada','\n1\t1\ta.js','@172800 172800 -0500 Grace','\n1\t1\tb.py',''].join('\0');
  const people=parseLog(raw,'x','auto',{by:'contributors'});
  assert.deepEqual([...people.names].sort(),['Ada','Grace']);
  assert.equal(people.people,2);
  assert.equal(people.hours.reduce((a,b)=>a+b,0),2);
  assert.equal(people.hours[5*24+1],1); // Friday, one in the morning
  assert.equal(people.hours[5*24+19],1);
});
