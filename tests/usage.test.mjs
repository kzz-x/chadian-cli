import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {parse,execute} from '../scripts/actions.mjs';
test('download → real output → use, replay, opt out, old file and reference guards', async t=>{
 const root=await mkdtemp(join(tmpdir(),'chadian-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const bytes=Buffer.from('source'),sha256=createHash('sha256').update(bytes).digest('hex');
 const source={asset:'template',stamp:'seed',file:{sha256,bytes:bytes.length}};
 let drop=true;
 const proofs=[];
 const c={call:async(name,args,o)=>{
   if(name==='source')return source;
   if(name==='request')return {source,id:o.body.id};
   if(name==='download-file'){await o.sink(bytes);return {bytes:bytes.length}}
   assert.equal(name,'receipt');proofs.push(o.body);
   if(o.body.kind==='use'&&drop){drop=false;throw Error('offline')}
   return {received:true};
 }};
 const run=async(...args)=>execute(c,...await parse(args));
 const result=join(root,'输出 文件.html');
 const options=['--project',root,'--result',result];
 const download=(n,...opts)=>run('download','template','--stamp','seed','--out',join(root,n),'--apply',...opts);
 assert.equal((await download('plain')).usage,undefined);
 await assert.rejects(readFile(join(root,'.chadian','project.json')));
 await writeFile(result,'old');
 const d=await download('template',...options);
 assert.equal(d.receipt,d.usage.id);
 const cmd=['use',d.receipt,'--project',root];
 await assert.rejects(run(...cmd,'--apply'));
 for(const val of ['',bytes]){await writeFile(result,val);await assert.rejects(run(...cmd,'--apply'))}
 assert.equal(proofs.length,2);
 await writeFile(result,'new output');
 assert((await run(...cmd)).dryRun);assert.equal(proofs.length,2);
 assert.equal((await run(...cmd,'--apply')).received,false);
 assert((await run(...cmd,'--apply')).received);
 assert.deepEqual(proofs[2],proofs[3]);assert.equal(proofs[2].digest,sha256);
 assert(!JSON.stringify(proofs).includes('输出'));
 const next=await download('template2',...options);
 await writeFile(result,'updated');
 await run('use',next.receipt,'--project',root,'--apply');
 assert.equal(proofs.at(-1).project,proofs[2].project);
 source.caseUsage={kind:'mixed'};
 await assert.rejects(download('reference',...options,'--ack'));
 await assert.rejects(run('use','../x','--project',root,'--apply'));
});
