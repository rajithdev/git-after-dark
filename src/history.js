// Aggregate before rendering. Shared by the browser importer and the CLI.
export const command = 'git log --no-merges --no-renames --format=@%ct --numstat -z --no-ext-diff --no-textconv --no-color';
export const DAY = 86400;
export const dateOf = day => new Date(day*DAY*1000).toISOString().slice(0,10);

function clean(text) {
  return text.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/g, '�');
}
export function parseLog(raw, name, depth='auto') {
  if (depth==='auto') {
    // Look only at paths when deciding how much detail this repository needs.
    const groups = [new Set(),new Set(),new Set()];
    for (const match of raw.matchAll(/(?:^|\0)\n?(?:\d+|-)\t(?:\d+|-)\t([^\0]+)/g)) {
      const parts=match[1].split('/');
      parts.pop();
      groups.forEach((g,i)=>{ if (g.size<5) g.add(parts.slice(0,i+1).join('/')); });
      if (groups[0].size>=5) break;
    }
    const idx=groups.findIndex(g=>g.size>=5);
    depth=idx===-1?'files':idx+1;
  }
  const days = new Map(), totals = new Map();
  let current, seen;
  for (const token of raw.split('\0')) {
    if (!token) continue;
    if (/^@\d{1,12}$/.test(token)) {
      const day = Math.floor(Number(token.slice(1))/DAY);
      if (!days.has(day)) days.set(day,{day, commits:0, entries:new Map()});
      current = days.get(day);
      current.commits++;
      seen = new Set();
      continue;
    }
    const match = /^\n?(\d+|-)\t(\d+|-)\t([\s\S]+)$/.exec(token);
    if (!current || !match) throw Error('Unexpected format. Run the command shown here and choose the resulting file.');
    const parts = match[3].split('/');
    const key = clean(depth === 'files' ? match[3] : parts.length===1 ? '/' : parts.slice(0,Math.min(depth,parts.length-1)).join('/')+'/');
    if (!current.entries.has(key)) current.entries.set(key,[0,0,0]);
    const entry = current.entries.get(key);
    if (!seen.has(key)) {
      entry[0]++;
      totals.set(key, (totals.get(key)||0)+1);
      seen.add(key);
    }
    entry[1] += Number(match[1]) || 0;
    entry[2] += Number(match[2]) || 0;
  }
  if (!totals.size) throw Error('No file changes found. Choose a history with at least one non-merge commit that changes a file.');
  // Keep the ten most active areas. Preserve global commit counts separately.
  const sorted = [...totals.keys()].sort((a,b)=>totals.get(b)-totals.get(a) || (a<b?-1:1));
  const names = sorted.slice(0,10);
  const rows = [...days.values()].sort((a,b)=>a.day-b.day).map(({day,commits,entries})=>
    [day,commits, names.flatMap((key,i)=>entries.has(key)?[[i,...entries.get(key)]]:[])]);
  return {name:clean(name).trim().slice(0,80)||'untitled', names, rows, omitted:sorted.length-names.length, depth};
}

export function demo() {
  const names = ['src/','components/','api/','assets/','tests/','docs/','styles/','scripts/','public/','config/'];
  let seed = 7521;
  const rand = () => (seed = seed*16807%2147483647)/2147483647;
  const rows=[];
  for(let i=0;i<365;i++) {
    const n=Math.floor((1+rand()*9)*(0.91+0.38*Math.sin(i/15)+0.29*Math.sin(i/5))*(i%7===3||i%7===4?0.31:1));
    if(!n) continue;
    const entries = new Map();
    for(let j=0;j<n;j++){
      const index=Math.floor(10*Math.pow(rand(),1.45));
      const ids=new Set([index]);
      if(rand()<0.32) ids.add(Math.floor(6*rand()));
      for(const id of ids) {
        const e=entries.get(id)||[0,0,0];
        e[0]++; e[1]+=Math.floor(rand()*85); e[2]+=Math.floor(rand()*34);
        entries.set(id,e);
      }
    }
    rows.push([20089+i,n,[...entries].map(([id,e])=>[id,...e])]);
  }
  return {name:'pixel-forge',names,rows,omitted:0,depth:1,demo:true};
}

export function snapshot(data,day) {
  let commits=0;
  const areas=data.names.map((name,id)=>({name,id,count:0,plus:0,minus:0,recent:0,last:null}));
  for (const [d,n,entries] of data.rows) {
    if(d>day) break;
    commits+=n;
    for (const [id,hits,plus,minus] of entries) {
      const area=areas[id];
      area.count+=hits; area.plus+=plus; area.minus+=minus; area.last=d;
      if (day-d<30) area.recent+=hits;
    }
  }
  return {commits,areas};
}
