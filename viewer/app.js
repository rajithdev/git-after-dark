// The offline build includes history.js and skyline.js in this same module.
const $=id=>document.getElementById(id);
const icons={
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 5 2.3Q12 12 12 14 M12 17h.01',
  folder:'M3 19V5h7l2 3h9v11z M3 11h18',
  save:'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
  down:'m6 9 6 6 6-6',
  repo:'M5 18V4a1 1 0 0 1 1-1h13v18H6a2.5 2.5 0 0 1 0-5h13 M9 7h6 M9 10h3',
  commit:'M2 12h5m10 0h5 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  city:'M2 21V10h6v11m0-16h8v16H8z M16 12h6v9h-6 M12 2v3M12 9v1m0 4v1',
  moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11 M17 2v6 M14 5h6',
  tag:'M3 3h9l9 9-9 9-9-9z M8 8h.1',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  play:'M6 4v16l13-8z',pause:'M6 4h4v16H6z M14 4h4v16h-4z'
};
function icon(name){
  return `<svg viewBox="0 0 24 24" fill="${['play','pause'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
const original=JSON.parse($('data').textContent);
let data, start, end, today, peak, state, layout, pinned, timer, speed=1, key='count', ascending=false;
let theme=original.theme||'Twilight', labels=!!original.labels;
const fmt=n=>n.toLocaleString('en-US');
const date=(day,options={month:'short',day:'numeric',year:'numeric'})=>
  new Date(day*DAY*1000).toLocaleDateString('en-US',{timeZone:'UTC',...options});

function setup(source) {
  stop();
  data=source;
  pinned=null;
  start=data.rows[0][0];end=data.rows.at(-1)[0];
  peak=Math.max(...snapshot(data,end).areas.map(a=>a.count));
  $('name').textContent=data.name;
  document.title=data.name+' · Git After Dark';
  $('demo').hidden=!data.demo;
  $('group').textContent=data.depth==='files'?'File':'Directory';
  $('omitted').hidden=!data.omitted;
  $('omitted').textContent='Showing the top 10 by total commits. '+fmt(data.omitted)+' other areas are included in the repository total.';
  $('range').min=start;$('range').max=end;
  $('range').disabled=$('play').disabled=$('speed').disabled=start===end;
  const count=Math.min(120,end-start+1);
  const bins=Array(count).fill(0);
  for(const [d,n] of data.rows) bins[Math.floor((d-start)*count/(end-start+1))]+=n;
  const max=Math.max(...bins);
  $('bars').innerHTML=bins.map(n=>'<span style="height:'+Math.round(100*n/max)+'%"></span>').join('');
  const n=Math.min(5,end-start);
  $('ticks').innerHTML=Array.from({length:n+1},(_,i)=>{
    const day=start+Math.round(i*(end-start)/(n||1));
    return '<span>'+date(day,end-start<180?{month:'short',day:'numeric'}:{month:'short',year:'2-digit'})+'</span>';
  }).join('');
  draw(end);
}
function draw(day) {
  today=day;
  state=snapshot(data,today);
  const city=scene(state.areas,peak,theme,labels);
  layout=city.layout;
  // Keep the train moving when the SVG is redrawn during playback.
  const elapsed=performance.now()/1000;
  $('art').innerHTML=city.svg.replace('class="rail"', 'class="rail" style="animation-delay:-'+(elapsed%32)+'s"');
  $('current').textContent=theme;
  $('labels').setAttribute('aria-pressed',labels);
  $('range').value=today;
  $('range').setAttribute('aria-valuetext',date(today));
  $('date').textContent=date(today);
  $('total').textContent=fmt(state.commits);
  const n=state.areas.filter(a=>a.count).length;
  $('districts').textContent=n;
  $('commitWord').textContent=state.commits===1?'commit':'commits';
  $('buildingWord').textContent=n===1?'building':'buildings';
  const fraction=(today-start+1)/(end-start+1);
  const bars=$('bars').children;
  for(let i=0;i<bars.length;i++) bars[i].classList.toggle('future',i>=fraction*bars.length);
  $('targets').innerHTML=state.areas.filter(a=>a.count).map(({id,name})=>{
    const {x,w,h}=layout[id];
    return `<button aria-label="Inspect ${escape(name)}" data-id="${id}" style="left:${x/6}%;top:${(177-h)/2.24}%;width:${w/6}%;height:${h/2.24}%"></button>`;
  }).join('');
  renderList();
}
function renderList(){
  const sorted=state.areas.slice().sort((a,b)=>((a[key]??-Infinity)-(b[key]??-Infinity))*(ascending?1:-1));
  for (const b of document.querySelectorAll('[data-sort]')){
    b.className=b.dataset.sort===key?'sorted'+(ascending?' asc':''):'';
    b.parentNode.setAttribute('aria-sort',b.dataset.sort===key?ascending?'ascending':'descending':'none');
  }
  $('list').innerHTML=sorted.map(a=>{
    const color=paints[a.id][0];
    return `<tr data-id="${a.id}"><td><button title="${escape(a.name)}"><i style="color:${color}">${icon(data.depth==='files'?'repo':'folder')}</i><span>${escape(a.name)}</span></button></td>
      <td><span class="meter"><span style="background:${color};width:${100*a.count/peak}%"></span></span><span class="num">${fmt(a.count)}</span></td>
      <td class="in">+${fmt(a.plus)}</td><td class="out">−${fmt(a.minus)}</td>
      <td>${a.last===null?'—':date(a.last)}</td></tr>`;
  }).join('');
  inspect(pinned);
}
function inspect(id){
  const tip=$('tooltip');
  document.querySelectorAll('[data-id]').forEach(el=>el.classList.toggle('active',Number(el.dataset.id)===id));
  if(id==null||!state.areas[id]?.count) {tip.hidden=true;return}
  const a=state.areas[id],{center,h}=layout[id];
  tip.innerHTML=`<strong style="color:${paints[id][0]}">${escape(a.name)}</strong>${fmt(a.count)} commits · ${fmt(a.recent)} in 30d<br><span class="in">+${fmt(a.plus)}</span> &nbsp;<span class="out">−${fmt(a.minus)}</span> lines`;
  tip.hidden=false;
  const width=$('art').offsetWidth, half=tip.offsetWidth/2+6;
  tip.style.left=Math.max(half,Math.min(width-half,center*width/600))+'px';
  tip.style.top=Math.max(tip.offsetHeight+6,(177-h)*width/600-11)+'px';
}
for(const parent of [$('targets'),$('list')]){
  parent.onclick=e=>{
    const el=e.target.closest('[data-id]');
    if(!el){pinned=null;inspect(null);return}
    const id=Number(el.dataset.id);
    stop();
    pinned=pinned===id?null:id;
    inspect(pinned);
    if(parent===$('list')&&pinned!==null) $('card').scrollIntoView({block:'nearest'});
  };
  parent.onpointerover=e=>{
    const el=e.target.closest('[data-id]');
    if(e.pointerType==='mouse') inspect(el?Number(el.dataset.id):pinned);
  };
  parent.onpointerleave=()=>inspect(pinned);
}
$('art').onclick=()=>{pinned=null;inspect(null)};
window.onresize=()=>inspect(pinned);
for (const b of document.querySelectorAll('[data-sort]')) b.onclick=()=>{
  ascending=b.dataset.sort===key?!ascending:false;key=b.dataset.sort;renderList();
};

function stop(){
  clearInterval(timer);timer=null;
  $('play').innerHTML=icon('play');$('play').setAttribute('aria-label','Play history');
}
$('play').onclick=()=>{
  if(timer) return stop();
  pinned=null;
  if(today===end) draw(start);
  $('play').innerHTML=icon('pause');$('play').setAttribute('aria-label','Pause history');
  let position=today;
  timer=setInterval(()=>{
    position+=speed*Math.max(1,(end-start)/150);
    draw(Math.min(end,Math.floor(position)));
    if(today===end) stop();
  },105);
};
$('range').oninput=e=>{stop();draw(+e.target.value)};
$('speed').onclick=()=>{speed=speed===4?1:speed*2;$('speed').textContent=speed+'×'};
$('labels').onclick=()=>{labels=!labels;draw(today)};
function focusView(on){
  document.body.classList.toggle('focus',on);
  $('expand').setAttribute('aria-pressed',on);
  inspect(pinned);
}
$('expand').onclick=()=>focusView(!document.body.classList.contains('focus'));
function menus(open){
  for(const [id,panel] of [['theme','themes'],['export','downloads']]){
    $(panel).hidden=open!==id;$(id).setAttribute('aria-expanded',open===id);
  }
}
for(const id of ['theme','export']) $(id).onclick=()=>menus($(id).getAttribute('aria-expanded')==='true'?null:id);
document.addEventListener('click',e=>{if(!e.target.closest('.popup')) menus(null)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(document.querySelector('dialog[open]')) return;
    if(!$('themes').hidden||!$('downloads').hidden) menus(null);
    else if(pinned!==null){pinned=null;inspect(null)}
    else focusView(false);
  }
});
for(const [name,p] of Object.entries(themes)){
  const b=document.createElement('button');
  b.innerHTML='<i class="dot" style="background:'+p[3]+'"></i>'+name;
  b.onclick=()=>{theme=name;menus(null);draw(today)};
  $('themes').append(b);
}
$('help').onclick=()=>{stop();$('info').showModal()};
$('load').onclick=()=>{stop();$('error').textContent='';$('importer').showModal()};
document.querySelectorAll('dialog button.close, .done').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('command').textContent=command+' > ~/after-dark.log';
$('copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText($('command').textContent);
    $('copy').textContent='Copied';
  }catch{
    const r=document.createRange();r.selectNodeContents($('command'));
    getSelection().removeAllRanges();getSelection().addRange(r);
    $('copy').textContent='Ctrl/Cmd + C';
  }
  setTimeout(()=>$('copy').textContent='Copy',2400);
};
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  $('error').textContent='';
  try {
    if(file.size>64*1024*1024)throw Error('Choose a file under 64 MiB. Add -n 5000 after git log to sample recent commits.');
    const depth=$('depth').value;
    const history=parseLog(await file.text(),$('repo').value||'my-project',['auto','files'].includes(depth)?depth:Number(depth));
    setup(history);$('importer').close();
  }catch(err){$('error').textContent=err.message}
  finally{e.target.value=''}
};
$('reset').onclick=()=>{setup(original);$('importer').close()};

function download(blob,extension) {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=(data.name.replace(/[^\w.-]/g,'-')||'city')+'-'+dateOf(today)+extension;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function asset(){
  stop();menus(null);
  const caption=$('caption').checked?data.name.slice(0,52)+'  ·  '+state.commits+' commits  ·  '+dateOf(today):'';
  const svg=scene(state.areas,peak,theme,labels,caption).svg;
  return new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
}
$('svg').onclick=()=>download(asset(),'.svg');
$('png').onclick=async()=>{
  const img=new Image(),url=URL.createObjectURL(asset());
  try {
    img.src=url;await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=1800;canvas.height=672;
    canvas.getContext('2d').drawImage(img,0,0);
    const png=await new Promise(resolve=>canvas.toBlob(resolve));
    if(!png)throw Error();
    download(png,'.png');
  }catch{
    $('toast').textContent='PNG export failed. Try the SVG export instead.';
    $('toast').hidden=false;setTimeout(()=>$('toast').hidden=true,4000);
  }finally{URL.revokeObjectURL(url)}
};
setup(original);
