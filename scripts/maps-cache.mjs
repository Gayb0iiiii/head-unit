// Regenerate after editing Maps. Every offline release has an isolated cache.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const hash=content=>createHash('sha256').update(content).digest('hex');
const file='maps/sw.js';
const worker=await readFile(file,'utf8');
const paths=JSON.parse(worker.match(/^const shell=(\[.*\])$/m)[1].replaceAll("'",'"'));
const digests={};
for(const path of paths)digests[path]=hash(await readFile('maps/'+(path==='./'?'index.html':path.slice(2))));
const manifest=JSON.stringify(digests);
const next=worker.replace(/^const manifest=.*$/m,'const manifest='+manifest);
if(process.argv.includes('--write'))await writeFile(file,next);
else if(next!==worker)throw Error('Refresh the offline manifest with node scripts/maps-cache.mjs --write');
