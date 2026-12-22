import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parse} from '../scripts/actions.mjs';
import {channels} from '../scripts/channels.mjs';
const cli=fileURLToPath(new URL('../scripts/chadian.mjs',import.meta.url));
const run=args=>spawnSync(process.execPath,[cli,...args],{env:{...process.env,CHADIAN_LARK_CLI:'invalid'},encoding:'utf8',windowsHide:true});
test('channel selection is required even before auth, file staging or submission',async()=>{
  const list=JSON.parse(run(['channels']).stdout).data;
  assert.deepEqual(list.channels,['差评君','硬件部','汽车部','游戏部','知危','前沿部']);
  assert(list.required&&!list.multiple);
  for(const opts of [[],['--channel','团队投稿'],['--channel','汽车部','--channel','游戏部']]){
    const r=run(['upload','missing.blend','--origin','原创','--apply',...opts]);
    assert.equal(r.status,1);
    assert.equal(JSON.parse(r.stderr).code,'CHANNEL_REQUIRED');
  }
  for(const channel of channels){
    const [,args,opts]=await parse(['upload','example.blend','--origin','复刻','--channel',channel]);
    assert.equal(opts.channel,channel);
    assert.equal(args[0],'example.blend');
    const [,,raw]=await parse(['intake','--channel',channel,'--data','{"origin":"original"}']);
    assert.equal(raw.body.channel,channel);
    await assert.rejects(parse(['package-create','--channel',channel,'--data','{"tags":{"频道":["无效"]}}']),{code:'CHANNEL_MISMATCH'});
  }
  await assert.rejects(parse(['intake','--data','{"channel":"汽车部"}']),{code:'CHANNEL_REQUIRED'});
  await assert.rejects(parse(['import','--data','{"intakeId":"existing"}','--channel','游戏部']));
  await assert.rejects(parse(['import','--data','{"intakeId":"existing","channel":"游戏部"}']));
  for(const cmd of ['stage','file-begin','draft-save'])await assert.rejects(parse([cmd]),{code:'CHANNEL_REQUIRED'});
  assert.equal((await parse(['import','--data','{"intakeId":"existing"}']))[2].channel,undefined);
});
test('approval preview displays the original channel and refuses stale prepared tags',async()=>{
  const {execute}=await import('../scripts/actions.mjs');
  const d={id:'t',own:false,actionable:true,quickIntake:true,channel:'游戏部',preparation:{state:'ready',channel:['游戏部']}};
  const c={call:async n=>{assert.equal(n,'draft');return d}};
  const cmd=await parse(['approve','t','--kind','draft']);
  assert.equal((await execute(c,...cmd)).channel,'游戏部');
  d.preparation.channel=['前沿部'];
  await assert.rejects(execute(c,...cmd),{code:'CHANNEL_MISMATCH'});
});
