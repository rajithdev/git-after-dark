import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');

export function build(data) {
  // All modules run in one local script so the page works over file:// too.
  const js=['history.js','skyline.js','../viewer/app.js'].map(name=>
    read(name).replace(/^export /gm,'')).join('\n');
  return read('../viewer/index.html')
    .replace('/*STYLE*/',()=>read('../viewer/style.css'))
    .replace('/*APP*/',()=>js)
    .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}
