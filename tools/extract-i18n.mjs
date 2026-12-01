import fs from 'node:fs';
const out=[];
for(const file of ['index.html','assets/app.mjs']){const lines=fs.readFileSync(file,'utf8').split('\n');for(const [i,line] of lines.entries()){for(const m of line.matchAll(/(?:placeholder|title|aria-label)="([^"\n]*[\u3400-\u9fff][^"\n]*)"|(?:placeholder|textContent)\s*=\s*(['"])([^\n]*?[\u3400-\u9fff][^\n]*?)\2/g)){out.push({file,line:i+1,text:m[1]||m[3]});}}}console.log(JSON.stringify(out,null,2));
