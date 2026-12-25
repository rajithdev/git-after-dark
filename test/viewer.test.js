import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {build} from '../src/build.mjs';
import {demo} from '../src/history.js';

// A small DOM stub exercises the generated module without a browser dependency.
// It covers control state and data, not CSS layout or native downloads.
function viewer() {
  const page=build(demo());
  const element=()=>({
    children:[], hidden:false, style:{}, offsetWidth:1000,offsetHeight:55,
    classList:{toggle(){}}, append(child){this.children.push(child)},
    setAttribute(k,v){this[k]=String(v)}, getAttribute(k){return this[k]},
    close(){this.open=false}, showModal(){this.open=true}
  });
  const nodes=Object.fromEntries([...page.matchAll(/ id="([\w-]+)"/g)].map(([,id])=>[id,element()]));
  nodes.data.textContent=page.match(/application\/json">(.+?)<\/script>/)[1];
  let tick;
  const document={getElementById:id=>nodes[id],createElement:element,
    querySelectorAll:()=>[],addEventListener(){}};
  const source=page.split('<script type="module">')[1].split('</script>')[0];
  runInNewContext(source,{document,window:{},performance,setInterval:fn=>{tick=fn;return 1},clearInterval(){tick=null}});
  return {nodes,step:()=>tick()};
}

test('standalone app starts, rewinds, plays, switches theme and labels',()=>{
  const {nodes:n,step}=viewer();
  assert.equal(n.name.textContent,'pixel-forge');
  assert.match(n.art.innerHTML,/data-area="0"/);
  assert.equal(n.total.textContent,'1,323');
  n.play.onclick();
  const first=n.range.value;
  assert.equal(first,n.range.min);
  n.speed.onclick();
  step();
  assert.ok(n.range.value>first);
  n.range.oninput({target:{value:n.range.max}});
  assert.equal(n.play['aria-label'],'Play history');
  n.themes.children[1].onclick();
  assert.equal(n.current.textContent,'Aurora');
  n.labels.onclick();
  assert.match(n.art.innerHTML,/components\//);
  n.targets.onclick({target:{closest:()=>({dataset:{id:'0'}})}});
  assert.match(n.tooltip.innerHTML,/src\//);
});
test('viewer imports local history and can restore the demo',async()=>{
  const {nodes:n}=viewer();
  n.load.onclick();
  n.depth.value='auto';
  const file={size:30,text:async()=>'@86400\0\n1\t1\tREADME.md\0'};
  await n.file.onchange({target:{files:[file]}});
  assert.equal(n.error.textContent,'');
  assert.equal(n.play.disabled,true);
  assert.equal(n.districts.textContent,1);
  assert.match(n.list.innerHTML,/README.md/);
  n.reset.onclick();
  assert.equal(n.play.disabled,false);
  assert.equal(n.districts.textContent,10);
});
