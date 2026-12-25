// SVG uses a 600 × 224 pixel grid. No external fonts, images or scripts.
export const themes = {
  Twilight:['#0b1037','#282272','#6844b9','#d66bb6','#ffad8b','#7761bc','#493da0','#272067','#13133f','#ffb3cb','#fdf5db'],
  Aurora:['#06152c','#093e60','#187f97','#45d1b3','#fbeca6','#3d9baf','#245979','#153956','#092339','#91ffda','#ffffdf'],
  Ember:['#220f33','#602151','#bd4061','#ff785a','#ffdf94','#c2536b','#792953','#471a41','#251231','#ffbd82','#ffedb9']
};
export const paints = [
  ['#ac90ff','#6447cb','#342974'],['#ff82b7','#c0478c','#582052'],
  ['#60deff','#2682d9','#1a3f77'],['#ffb469','#e36662','#632552'],
  ['#83f1d4','#2e9ba8','#194970'],['#e686ff','#9e53c9','#432976'],
  ['#ffe091','#d48866','#653453'],['#8eacff','#4f65d9','#2e307d'],
  ['#ff89a0','#cd4b7f','#622153'],['#8ae5ff','#4484ca','#263970']
];
export function escape(text) {
  return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}
function random(seed) {
  return ()=>(seed=seed*16807%2147483647)/2147483647;
}
function brush() {
  let output='', last='', path='';
  function flush() {
    if(path) output+='<path fill="'+last+'" d="'+path+'"/>';
    path='';
  }
  function box(x,y,w,h,color) {
    if (w<=0||h<=0) return;
    if(color!==last) {flush();last=color}
    path+='M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z';
  }
  function add(text) {flush();output+=text}
  function html() {flush();return output}
  return {box,add,html};
}
function sky(p) {
  const {box,add,html}=brush(), rand=random(1097), int=n=>Math.floor(rand()*n);
  add(`<defs>
    <linearGradient id="sky" x2="0" y2="1">${[0,31,55,76,94].map((s,i)=>`<stop offset="${s}%" stop-color="${p[i]}"/>`).join('')}</linearGradient>
    <radialGradient id="halo"><stop stop-color="${p[9]}" stop-opacity=".36"/><stop offset="1" stop-color="${p[9]}" stop-opacity="0"/></radialGradient>
    <linearGradient id="sea" x2="0" y2="1"><stop stop-color="${p[7]}"/><stop offset="1" stop-color="#080c23"/></linearGradient>
    <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#0a0a29" stop-opacity="0"/><stop offset="1" stop-color="#060820" stop-opacity=".77"/></linearGradient>
  </defs>`);
  box(0,0,600,182,'url(#sky)');
  for(let i=0;i<165;i++){
    const x=int(600),y=int(105);
    box(x,y,1,1,[p[5],p[9],p[10],p[5]][int(4)]);
    if(i%17===2){
      add('<g class="spark" style="animation-delay:-'+int(5)+'s">');
      box(x-1,y,3,1,p[10]); box(x,y-2,1,5,p[10]);add('</g>');
    }
  }
  // Crescent moon, cut from stepped rings.
  add('<circle cx="454" cy="40" r="52" fill="url(#halo)"/>');
  for(let y=-15;y<=15;y++){
    const edge=Math.round(Math.sqrt(15.6**2-y*y));
    const gap=Math.abs(y+6)<14?Math.round(Math.sqrt(14**2-(y+6)**2)):0;
    box(454-edge,40+y,Math.min(edge,7-gap)+edge,1,p[10]);
    if(gap) box(461+gap,40+y,edge-7-gap,1,p[10]);
  }
  for(const [x,y,len] of [[137,26,19],[355,41,12],[113,37,8]]) {
    for(let i=0;i<len;i++) box(x+i*2,y-i,2,1,i<3?p[10]:i<len/2?p[9]:p[5]);
  }
  // Horizontal banks of backlit pixel clouds.
  for(const [x,y,w] of [[-17,62,107],[41,75,73],[154,53,62],[294,65,41],[389,82,75],[500,69,123],[551,48,75],[-33,103,156],[90,97,135],[325,102,107],[469,107,162]]) {
    add('<g opacity=".63">');
    for(let i=0;i<10;i++){
      const left=int(w-12), h=Math.floor((1-Math.abs(left/w-.52))*int(19))+2;
      box(x+left,y-h,12+int(21),h,p[2]);
    }
    box(x,y,w,3,p[2]); box(x-10,y+3,w+12,1,p[3]);
    for(let i=0;i<7;i++) box(x+int(w),y+5+int(6),int(18)+5,1,i%3?p[3]:p[2]);
    add('</g>');
  }
  for(let layer=0;layer<3;layer++){
    const base=165+layer*7;
    for(let x=-5;x<600;){
      const w=6+int(17), y=base-22-int(38-layer*5)-int(13);
      const c=p[5+layer];
      box(x,y,w,base-y,c);
      if(int(2)) box(x+2,y-4,w-5,4,c);
      if(int(4)===1) {box(x+4,y-15,1,15,c);box(x+4,y-15,1,1,p[9])}
      box(x,y,1,base-y,p[4+layer]);
      for(let j=0;j<w*1.6;j++) box(x+1+int(w-2),y+int(base-y),1+int(2),1,int(5)?p[6+layer]:p[9]);
      x+=w+int(4);
    }
  }
  return html();
}
function tower(area,layout,p) {
  const {box,add,html}=brush(), {x,w,h}=layout, y=177-h;
  const {id,count,recent}=area, rand=random(513+id), int=n=>Math.floor(rand()*n);
  const [light,mid,dark]=paints[id], ink='#0b0c2b', edge='#16163d';
  const face=w-9, tint=id%2?p[9]:p[10];
  add('<g data-area="'+id+'">');
  box(x,y,w,h,ink);
  if(id%3===0) {
    box(x+4,y-7,w-9,7,dark);box(x+4,y-7,w-9,1,light);
    box(x+9,y-12,w-19,5,edge);box(x+9,y-12,w-19,1,mid);
    for(let i=0;i<3;i++) box(x+7,y-5+i*2,face-6,1,ink);
  } else if(id%3===1) {
    for(let i=0;i<6;i++) {
      box(x+3+i*4,y-2-i*2,w-5-i*4,2,dark);
      box(x+3+i*4,y-2-i*2,4,1,light);
    }
  } else {
    box(x+4,y-5,12,5,edge);box(x+4,y-5,12,1,mid);
    box(x+w-14,y-3,11,3,ink);
  }
  const aerial=x+(id%3===1?w-8:Math.floor(w/2)), top=y-(id===0?36:id%3===2?14:23);
  box(aerial-1,top+9,3,y-top-9,edge);box(aerial,top,1,y-top,mid);
  box(aerial-1,top,3,2,'#ff577d');add('<g class="spark">');box(aerial,top,1,1,'#ffefdf');add('</g>');
  if (id===0||id===1) {
    box(aerial-3,top+11,7,1,light);box(aerial-2,top+8,5,1,mid);
    box(x+6,y-19,1,12,mid);box(x+6,y-20,1,1,'#ff547b');
  }
  box(x,y,face,h,dark);box(x+1,y+2,face-2,h-2,edge);
  box(x,y,w,1,light);box(x,y+1,w,1,mid);
  box(x+face,y+2,9,h-2,dark);box(x+w-2,y+2,2,h-2,mid);
  box(x,y+2,1,h-2,mid);
  const step = id%4===0?5:id%4===1?7:4;
  const cols=Math.floor((face-3)/step), pad=Math.floor((face-cols*step)/2)+1;
  const lit=.16+.72*Math.min(1,recent/Math.max(3,count*.095));
  const windows=[[],[],[],[]];
  for(let yy=y+5;yy<171;yy+=id%3===0?6:5) {
    box(x+2,yy-1,face-4,5,ink);
    box(x+face+1,yy,5,2,int(5)?edge:mid);
    if(id%4===2 && (yy-y)%20===5){box(x+2,yy,face-4,1,mid);continue}
    for(let c=0;c<cols;c++){
      const xx=x+pad+c*step, length=step-2;
      const chance=rand(),type=rand();
      windows[chance>lit?0:type<.35?1:type<.86?2:3].push([xx,yy,length,2+id%2]);
    }
  }
  windows.forEach((items,i)=>items.forEach(rect=>box(...rect,[dark,mid,light,tint][i])));
  if(id%4===0||id%4===3) {
    box(x+face-3,y+1,3,h-1,ink);
    box(x+face-2,y+1,1,h-1,light);
  }
  if(id%3===1||id===0) {
    const off=y+Math.floor(h*.38);
    box(x-1,off,w+2,5,ink); box(x-1,off,w+2,1,mid);box(x,off+2,face,1,light);
  }
  // Vertical signs and rooftop highlights distinguish the towers at a glance.
  if (id===2||id===5||id===8) {
    const signY=y+8, signH=Math.min(32,h-11);
    box(x-4,signY,7,signH,ink);
    box(x-3,signY+1,5,signH-2,mid);
    for(let i=3;i<signH-3;i+=5) box(x-2,signY+i,3,3,light);
  }
  if (id===0||id===4) {
    for(let n=0;n<3;n++) box(x+face+1+n*2,y+4,1,Math.floor(h*.55)-n*4,mid);
  }
  box(x,y,w,h,'url(#shade)');
  box(x-1,top,w+2,177-top,'transparent');
  add('</g>');
  return html();
}
function shore(p) {
  const {box,add,html}=brush(), rand=random(842), int=n=>Math.floor(rand()*n);
  const ink='#090b25';
  for(let x=-3;x<600;) {
    const w=7+int(25),y=141+int(29);
    box(x,y,w,183-y,ink);box(x+3,y-3,5,3,ink);box(x,y,w,1,p[6]);
    for(let i=0;i<12;i++) box(x+int(w),y+3+int(16),2+int(2),1,int(4)?p[7]:p[9]);
    x+=w+int(9);
  }
  box(0,181,600,44,'url(#sea)');
  for(let i=0;i<185;i++) box(int(600),182+int(42),3+int(20),1,int(2)?p[8]:ink);
  box(0,175,600,7,ink);box(0,181,600,1,p[6]);
  for(let i=0;i<118;i++) box(int(600),177+int(4),int(3)+1,1,int(4)?p[6]:p[4]);
  for(let x=0;x<600;x+=32) {
    box(x,160,1,15,ink);box(x-3,159,7,1,ink);box(x-3,160,2,1,p[4]);box(x+2,160,2,1,p[4]);
    box(x+13,171,5,8,ink);
  }
  box(0,169,600,4,ink);box(0,169,600,1,p[5]);box(0,173,600,1,p[7]);
  add('<g class="rail">');
  for(let x=349;x<445;x+=24){
    box(x,162,23,7,p[6]);box(x+1,161,21,1,p[9]);box(x+1,163,21,4,ink);
    for(let j=0;j<5;j++)box(x+2+j*4,164,3,2,j===3?p[3]:p[10]);
    box(x,168,23,1,p[3]);
  }
  box(445,166,2,2,p[10]);add('</g>');
  return html();
}
const cache=new Map();
export function scene(areas,max,theme,labels=false,caption='') {
  const p=themes[theme],{box,add,html}=brush();
  if(!cache.has(theme)) cache.set(theme,[sky(p),shore(p)]);
  const [background,front]=cache.get(theme);
  const order=[8,4,2,6,0,3,1,9,5,7].filter(i=>i<areas.length);
  const layout=[],rand=random(108),int=n=>Math.floor(rand()*n);
  add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 224" width="1800" height="672" shape-rendering="crispEdges" aria-label="Pixel skyline of Git activity">
    <style>
    @media(prefers-reduced-motion:no-preference){
      .rail{animation:ride 32s linear infinite}
      .spark{animation:blink 4s steps(2) infinite}
      @keyframes ride{from{transform:translateX(-450px)}to{transform:translateX(260px)}}
      @keyframes blink{50%{opacity:.32}}
    }</style>`);
  add(background);
  for(const [i,id] of order.entries()){
    const area=areas[id], w=[44,39,46,34,41,32,36,39,33,36][id];
    const center=Math.round(300+(i-(order.length-1)/2)*Math.min(83,584/order.length))+[1,2,-3,-5,1,-2,3,1,0,3][id];
    const x=center-Math.floor(w/2), h=area.count?Math.round(24+104*(area.count/max)**.78):0;
    layout[id]={x,w,h,center};
    if(h) add(tower(area,layout[id],p));
  }
  add(front);
  for (const {id,count} of areas) {
    if(!count) continue;
    const {center,h,w}=layout[id];
    add('<g opacity=".62">');
    for(let i=0;i<Math.round(20+h*.54);i++){
      const dist=int(41);
      box(center+int(w)-Math.round(w*.6),182+dist,2+int(9),1,paints[id][dist>26?2:int(5)?1:0]);
    }
    add('</g>');
  }
  if(labels) for(const {id,count,name} of areas) {
    if(!count) continue;
    const {center,h}=layout[id],y=177-h-13;
    const label=name.length>12?name.slice(0,9)+'…':name;
    const width=label.length*3.8+9;
    box(center-Math.round(width/2),y,Math.round(width),11,'#090d28');
    add(`<text x="${center}" y="${y+7.5}" fill="${paints[id][0]}" font-family="monospace" font-size="6" text-anchor="middle">${escape(label)}</text>`);
  }
  if(caption) add(`<text x="12" y="215" fill="white" stroke="#0a1028" stroke-width="2" paint-order="stroke" font-family="monospace" font-size="7">${escape(caption)}</text>`);
  add('</svg>');
  return {svg:html(),layout};
}
