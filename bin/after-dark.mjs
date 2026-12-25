#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {basename,resolve,extname} from 'node:path';
import {build} from '../src/build.mjs';
import {command,demo,parseLog,snapshot,dateOf} from '../src/history.js';
import {scene,themes} from '../src/skyline.js';

const help = `Git After Dark • Turn local Git history into a pixel skyline

  git-after-dark [path] [options]

  -o, --out PATH   Write .html (interactive) or .svg (README)
                   Default: git-after-dark.html in the current folder
  --depth 1|2|3    Set directory depth (automatic by default)
  --files          Use individual files instead of directories
  --name NAME      Override the repository title
  --theme NAME     Twilight (default), Aurora or Ember
  --labels         Show folder labels
  --demo           Use fictional sample history
  --force          Replace an existing output
  -h, --help       Show help`;

function main(args) {
  let path, name, sample=false, depth='auto', force=false, labels=false;
  let out='git-after-dark.html',theme='Twilight';
  function value(flag) {
    if(!args.length) throw Error('Missing value for '+flag);
    return args.shift();
  }
  while(args.length) {
    const flag=args.shift();
    switch(flag) {
      case '--help':case '-h': console.log(help); return;
      case '-o':case '--out':out=value(flag);break;
      case '--name':name=value(flag);break;
      case '--theme':theme=value(flag);break;
      case '--demo':sample=true;break;
      case '--labels':labels=true;break;
      case '--force':force=true;break;
      case '--files':depth='files';break;
      case '--depth':depth=Number(value(flag));break;
      default:
        if(flag.startsWith('-')||path) throw Error('Unexpected argument '+flag+' (see --help)');
        path=flag;
    }
  }
  if(![1,2,3,'files','auto'].includes(depth)) throw Error('Depth must be 1, 2 or 3');
  if(!Object.hasOwn(themes,theme)) throw Error('Unknown theme (see --help)');
  if(!['.svg','.html'].includes(extname(out))) throw Error('Use an .html or .svg output filename');
  const git=(...args)=>execFileSync('git',args,{cwd:resolve(path||'.'),encoding:'utf8',maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});
  let data;
  if(sample) data=demo();
  else {
    const root=git('rev-parse','--show-toplevel').trimEnd();
    data=parseLog(git(...command.split(' ').slice(1)),name||basename(root),depth);
  }
  if(name && sample) data.name=name.slice(0,80);
  const end=data.rows.at(-1)[0], {areas,commits}=snapshot(data,end);
  const max=Math.max(...areas.map(a=>a.count));
  const result=extname(out)==='.html'?build({...data,theme,labels}):
    scene(areas,max,theme,labels,data.name.slice(0,52)+'  ·  '+commits+' commits  ·  '+dateOf(end)).svg;
  writeFileSync(out,result,{flag:force?'w':'wx'});
  console.log(`Wrote ${resolve(out)} • ${commits} commits • ${areas.length} buildings`);
}
try {main(process.argv.slice(2))}
catch(e) {
  console.error('Git After Dark:', e.code==='EEXIST'?'Output exists. Choose another filename or use --force.':
    e.code==='ENOBUFS'?'History exceeds 64 MiB. Try a shorter history with the browser importer.':e.message);
  process.exitCode=1;
}
