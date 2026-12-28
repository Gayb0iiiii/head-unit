// Export only the Maps payload from the headunit build to a static site checkout.
import {cp,readdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {strict as assert} from 'node:assert';
const target=process.argv[2];
assert(target,'Pass the static output directory');
const entries=await readdir('maps');
for(const name of entries){
  const file=join('dist/maps',name);
  assert.deepEqual(await readFile(file),await readFile(join('maps',name)),'Stale Maps build');
}
await cp('dist/maps',resolve(target),{recursive:true});
assert.deepEqual((await readdir(target)).sort(),entries.sort(),'Unexpected site assets');
for(const name of entries)assert.deepEqual(await readFile(join(target,name)),await readFile(join('maps',name)));
console.log('Verified shared Maps files:',entries.length);
