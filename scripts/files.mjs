import {begin,remember} from './usage.mjs';
import {constants,createReadStream,existsSync} from 'node:fs';
import {copyFile,mkdir,open,lstat,link,unlink,readFile,mkdtemp,rmdir,realpath} from 'node:fs/promises';
import {resolve,join,extname,dirname,basename} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {lark} from './transport.mjs';
import {site} from './routes.mjs';
import {driveToken} from './site.mjs';
import {requireChannel,sameChannel,guardUploadScope} from './channels.mjs';
export const resource=name=>new URL((existsSync(new URL('./lib/',import.meta.url))?'./lib/':'../../terminal/')+name,import.meta.url);
async function digest(file){
  const h=createHash('sha256');
  for await(const b of createReadStream(file))h.update(b);
  return h.digest('hex');
}
const types={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.png':'image/png','.mp4':'video/mp4','.webm':'video/webm'};
async function describe(path,role){
  const s=await lstat(path);
  if(!s.isFile()||!s.size||s.size>1024**3)throw Error('请选择有效的普通文件，最大 1 GiB。');
  const kind=role==='extra'?'project':role;
  const mime=kind==='project'?'application/octet-stream':types[extname(path).toLowerCase()];
  if(!mime||!['project','poster','preview'].includes(kind))throw Error('请指定正确的文件角色与扩展名。');
  return {name:basename(path),kind,bytes:s.size,mime,digest:await digest(path)};
}
async function stage(client,path,meta){
  const {call}=client;
  const f=await call('file-begin',[],{body:meta});
  if(!f.ready){
    if(f.partSize!==2097152||!Array.isArray(f.parts))throw Error('文件传输规格不一致。');
    let i=0;
    const seen=new Set(f.parts),h=createHash('sha256');
    const input=await open(path,'r');
    try{
      for(let pos=0;pos<meta.bytes;pos+=f.partSize,i++){
        const part=Buffer.alloc(Math.min(meta.bytes-pos,f.partSize));
        let offset=0;
        while(offset<part.length){
          const {bytesRead}=await input.read(part,offset,part.length-offset,pos+offset);
          if(!bytesRead)throw Error('源文件发生变化。');
          offset+=bytesRead;
        }
        h.update(part);
        if(!seen.has(i))await call('file-put',[f.id,i],{raw:part.toString('base64')});
      }
      if(h.digest('hex')!==meta.digest||(await input.stat()).size!==meta.bytes)throw Error('源文件已变化，未提交。');
    }finally{await input.close()}
    if(!(await call('file-finish',[f.id],{body:{}}))?.ready)throw Error('同版完整性校验失败。');
  }
  return {id:f.id,digest:meta.digest,bytes:meta.bytes,existing:f.existing};
}
export async function upload(c,file,o,onlyStage=false){
  if(o.private)throw Object.assign(Error('当前入口不支持受限可见范围，已停止。'),{code:'UPLOAD_SCOPE'});
  const channel=requireChannel(o.channel);
  const path=resolve(file);
  if(!onlyStage&&(await lstat(path)).isDirectory())return fullFolder(c,path,o);
  const meta=await describe(path,onlyStage?o.role||'project':'project');
  const origin=({原创:'original',复刻:'recreated',original:'original',recreated:'recreated'})[o.origin];
  if(!onlyStage&&!['original','recreated'].includes(origin))throw Error('极简投稿须填 --origin 原创 或 --origin 复刻。');
  if(!o.apply)return {dryRun:true,...meta,origin,channel};
  const item=await stage(c,path,meta);
  if(onlyStage)return item;
  const receipt=await c.call('intake',[],{body:{project:item.id,origin,channel}});
  if(!receipt?.id||receipt.channel!==channel)throw Object.assign(Error('收稿单频道未核实。请先查我的提交和原单 '+(receipt?.id||'')+'，不要重复投稿。'),{code:'CHANNEL_RECEIPT'});
  return receipt;
}
async function fullFolder(c,root,o){
  root=await realpath(root); // macOS /tmp and /var can be aliases for /private.
  const {readBound,makePlan,verifyProvenance}=await import(resource('manifest.mjs'));
  const [manifest,stat]=await readBound(root,'投稿清单.json');
  if(stat.size>128*1024)throw Error('清单过大');
  const raw=await readFile(manifest,'utf8');
  const extra=JSON.parse(raw.replace(/^\uFEFF/,''));
  guardUploadScope(extra);
  const plan=await makePlan(root);
  sameChannel(o.channel,plan.channel);
  if(await readFile(manifest,'utf8')!==raw)throw Error('投稿清单已变化，请重新核实可见范围和文件。');
  await verifyProvenance(root,plan);
  for(const k of ['keywords','dependencies'])if(!Array.isArray(extra[k])||!extra[k].some(s=>typeof s==='string'&&s.trim()))throw Error('投稿清单缺少 '+k+'。');
  if(plan.category==='案例'&&!plan.caseSource)throw Error('案例必须填写 caseSource。');
  const seen=await c.call('import-check',[],{body:{assetKey:plan.assetKey}});
  if(seen.existingCardId)throw Error('已有正式卡，请从原卡改版。');
  if(!o.apply)return {dryRun:true,plan,adminDirect:c.brief.admin};
  if(c.brief.admin&&!o.publish)throw Error('管理员完整直传会发布，请获准后加 --publish。');
  const files=[];
  for(const item of plan.files){
    const [p]=await readBound(root,item.path);
    const meta=await describe(p,item.role);
    if(meta.digest!==item.digest)throw Error('同版文件发生变化。');
    const {id}=await stage(c,p,meta);
    files.push({id,role:item.role,path:item.path});
  }
  const {category,title,version,assetKey,origin,prompt,usage,caseSource}=plan;
  if(await readFile(manifest,'utf8')!==raw)throw Error('投稿清单已变化，未提交。请重新核对。');
  const body={category,title,version,assetKey,origin,prompt,usage,caseSource,confirmed:true,files,
    tags:{用途:plan.uses,风格:plan.style,软件或格式:plan.format,频道:[plan.channel],关键词:extra.keywords,依赖:extra.dependencies,简介:extra.description||''}};
  return c.call('package-create',[],{body});
}
export function restriction(source){
  const x=source.caseUsage||source.commercialUsage;
  if(!x||x.kind==='original'&&!x.nonCommercial)return;
  return {kind:x.kind,rule:x.rule||x.brief||'使用范围请先核对',parts:x.parts,nonCommercial:x.nonCommercial};
}
export async function saveFile(c,name,args,o,meta){
  if(!o.out)throw Error('请指定 --out 文件名，已有文件不会被覆盖。');
  const dest=resolve(o.out),dir=dirname(dest);
  await mkdir(dir,{recursive:true});
  if(await lstat(dest).then(()=>true,e=>{if(e.code!=='ENOENT')throw e;return false}))throw Error('目标已存在，未覆盖。');
  const temp=await mkdtemp(join(dir,'.chadian-')),path=join(temp,'item.bin');
  try{
    if(name==='feishu'){
      c.check();
      const token=driveToken(meta.url);
      if(!token)throw Error('缺少同版飞书文件标识。');
      const pinned=/^\d+$/.test(String(meta.revision));
      if(!pinned&&!/^[a-f0-9]{64}$/.test(meta.sha256||''))throw Error('缺少可验证的版本号或摘要，未取最新版本替代。');
      lark(['drive',pinned?'+version-get':'+download','--as','user','--file-token',token,
        ...(pinned?['--version',String(meta.revision)]:[]),'--output','item.bin'],temp);
      c.check();
    }else{
      const f=await open(path,'wx',0o600);
      try{
        const answer=await c.call(name,args,{query:o.query,sink:async chunk=>{await f.writeFile(chunk)}});
        if(answer.bytes!==(await f.stat()).size)throw Error('文件传输长度不一致。');
      }finally{await f.close()}
    }
    const bytes=(await lstat(path)).size,sha=await digest(path);
    if(!bytes||meta?.bytes&&Number(meta.bytes)!==bytes||meta?.sha256&&meta.sha256!==sha)throw Error('同版文件核验失败，未交付。');
    try{await link(path,dest)}
    catch(e){
      // Windows sandboxes and some volumes allow files but not hard links.
      if(!['EPERM','EACCES','EXDEV','ENOSYS','ENOTSUP','EOPNOTSUPP'].includes(e.code))throw e;
      await copyFile(path,dest,constants.COPYFILE_EXCL);
      if((await lstat(dest)).size!==bytes||await digest(dest)!==sha)
        throw Error('目标文件校验不一致，未提交取件回执。');
    }
    return {file:dest,bytes,digest:sha};
  }finally{await unlink(path).catch(()=>{});await rmdir(temp).catch(()=>{})}
}
export async function download(c,key,o){
  const src=await c.call('source',[key],{query:{stamp:o.stamp}});
  if(!src.file||src.asset!==key||!src.stamp||o.stamp&&src.stamp!==o.stamp)throw Error('指定版本与来源单不匹配。');
  const limits=restriction(src);
  if(limits&&!o.ack)return {blocked:true,asset:key,stamp:src.stamp,limits,reason:'请核对限制，确认后加 --ack。'};
  if(!o.apply)return {dryRun:true,source:src,limits,out:o.out};
  if(!o.out||existsSync(resolve(o.out)))throw Error('请指定新的 --out 文件。');
  if((o.project||o.result)&&src.caseUsage&&src.caseUsage.kind!=='original')throw Error('参考或部分原创案例不登记整版使用，请按原限制取用。');
  const task=await begin(o);
  const id=randomUUID(),receipt=await c.call('request',[],{body:{id,asset:key,stamp:src.stamp}});
  const current=receipt.source;
  if(receipt.id!==id||current.asset!==key||current.stamp!==src.stamp||current.file?.url!==src.file.url||
    current.file?.sha256!==src.file.sha256||current.revision!==src.revision||
    JSON.stringify(restriction(current))!==JSON.stringify(limits))throw Error('版本或授权已变化，请重新核对。');
  const meta={...src.file,revision:src.revision};
  let saved;
  if(src.reviewDelivery){
    if(!meta.sha256||meta.url!==site+'studio-approved/'+key+'/project/'+meta.sha256)throw Error('受控工程下载位置不一致。');
    saved=await saveFile(c,'prepared-file',[key,'project',meta.sha256],{out:o.out},meta);
  }else if(driveToken(meta.url)){
    saved=await saveFile(c,'feishu',[],{out:o.out},meta);
  }else{
    saved=await saveFile(c,'download-file',[key],{query:{stamp:src.stamp},out:o.out},meta);
  }
  const proof={id,kind:'download',bytes:saved.bytes,digest:saved.digest,completedAt:new Date().toISOString()};
  if(task){
    try{saved.usage=await remember(task,proof)}catch{saved.usageWarning='未保存任务，保留下载，不重取。'}
  }
  try{await c.call('receipt',[],{body:proof})}
  catch{return {...saved,limits,receiptPending:proof,warning:'已下载，回执未确认。只补回执。'}}
  return {...saved,asset:key,version:src.version,stamp:src.stamp,limits,receipt:id};
}
