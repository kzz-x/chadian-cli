import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {mkdir,writeFile} from 'node:fs/promises';
import {resource} from './files.mjs';
import {connect} from './transport.mjs';
const providers=['off','codex','opencode','custom'];
export async function preparation(c,[mode='status',id,...rest],o,test={}){
  const vault=test.vault||await import(resource('vault.mjs'));
  const status=await c.call('background');
  if(mode==='status')return status;
  if(rest.length||id&&!['once','retry'].includes(mode))throw Error('请核对原单号。');
  if(!c.brief.canPrepare)throw Error('当前账号没有该工作站的准备权限。');
  if(!['stop','list','enable','provider','once','retry'].includes(mode))throw Error('未知准备命令。');
  const provider=o.provider??'off';
  if(!providers.includes(provider)||mode==='provider'&&!o.provider)throw Error('请选择 --provider off、codex、opencode 或 custom。');
  if(!o.apply&&mode!=='list')return {dryRun:true,mode,id,status,provider};
  if(mode==='enable'){
    if(!status.storageReady)throw Error('未配置经核实的独立待审目录，未启动。');
    if(status.linked&&!o.replace)throw Error('已有设备。核实后若要替换，请加 --replace。');
    await vault.checkProtection();
    const proof=randomBytes(32).toString('base64url');
    const paired=await c.call('_pair',[],{proof,body:{purpose:'prepare',confirmed:true,analysis:provider}});
    if(!paired.link||!paired.background)throw Error('未取得授权回执，请检查后台准备状态。');
    try{await vault.saveNative({proof,link:paired.link,binding:c.binding})}
    catch{throw Object.assign(Error('原站已登记，本机未确认保存。请先查 prepare status，勿重复登记。'),{code:'GRANT_STORAGE'})}
    return {enabled:true,provider,watching:false};
  }
  if(mode==='stop'){
    if(status.linked)await c.call('background-revoke',[],{body:{}});
    await vault.forgetNative();
    return {stopped:true};
  }
  const device=await vault.loadNative().catch(()=>null);
  if(!status.linked||!device?.proof||device.link!==status.device||device.binding!==c.binding)
    throw Object.assign(Error('后台设备未连接、已撤回或登录身份发生变化。'),{code:'REVIEW_ACCESS'});
  if(mode==='provider')return c.call('analysis',[],{body:{device:device.link,analysis:provider}});
  const call=async data=>{
    try{return await c.call('_prepare',[device.link],{proof:device.proof,body:{data}})}
    catch(e){
      if(['LOGIN','HTTP_401','HTTP_403','IDENTITY'].includes(e.code))e.code='REVIEW_ACCESS';
      else if(['NETWORK','HTTP_502','HTTP_504'].includes(e.code))e.code='REVIEW_OFFLINE';
      throw e;
    }
  };
  if(mode==='list')return call({op:'queue'});
  if(mode==='retry'&&!id)throw Error('重试必须指定原收稿单号。');
  const items=id?[{id}]:(await call({op:'queue'})).items;
  const {prepareOne}=await import(resource('intake-core.mjs'));
  const analyze=test.analyze||(await import(resource('review-agent.mjs'))).analyzeCard;
  const results=[];
  for(const item of items){
    c.check();
    results.push(await prepareOne(call,item.id,join(vault.backgroundDirectory(),'native-work'),mode==='retry',analyze));
  }
  return {results};
}
export async function watch(){
  const {backgroundDirectory}=await import(resource('vault.mjs'));
  const dir=backgroundDirectory();
  await mkdir(dir,{recursive:true,mode:0o700});
  let delay=15000,c,since=0;
  for(;;){
    let summary;
    try{
      if(c&&Date.now()-since>600000){await c.close();c=undefined}
      if(!c){since=Date.now();c=await connect('prepare')}
      c.check();
      const {results}=await preparation(c,['once'],{apply:true});
      summary={state:'waiting',items:results.map(x=>({id:x.id,state:x.state}))};delay=15000;
    }catch(e){
      await c?.close();c=undefined;
      const offline=['NETWORK','BUSY','REVIEW_OFFLINE','HTTP_502','HTTP_504'].includes(e.code);
      summary={state:offline?'offline':'stopped',code:e.code||'CHECK_SETUP'};
      if(!offline){await writeStatus(summary);throw e}
      delay=Math.min(delay*2,180000);
    }
    await writeStatus(summary);await wait(delay);
  }
  async function writeStatus(s){
    await writeFile(join(dir,'cli-worker.json'),JSON.stringify({...s,at:new Date().toISOString()}),{mode:0o600});
  }
}
