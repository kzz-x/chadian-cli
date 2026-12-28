import {finish} from './usage.mjs';
import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {routes,address,site} from './routes.mjs';
import {download,upload,saveFile} from './files.mjs';
import {bindChannel,sameChannel,guardUploadScope} from './channels.mjs';
const kinds=new Set(['draft','package','change']);
const grades=new Map([['原创','original'],['复刻','recreated'],['复刻+原创','mixed'],['复刻＋原创','mixed'],['original','original'],['recreated','recreated'],['mixed','mixed']]);
const sensitive=new Set(['member-set','remove','removal-authorize','reconcile','reviewer-set','archive','revoke','background-revoke','drive-disconnect','import','publish-ready','draft-state','package-state','change-state','agent-hint','task-decision','package-create','change-run','change-step','package-step','package-run','attribution','verified-preview','admin-listing','listing','grade','patch','verify-feature','web-task','suggest','drive-revision']);
const bool=['apply','publish','ack','screened','replace','all','json','help'];
const val=['agent','metric','period','category','purpose','project','result','data','query','out','kind','stamp','revision','note','grade','parts','origin','channel','id','role','confirm','provider','offset','limit','file','etag','token','q'];
export const help={
  recommend:'需求关键词 [--category 模板] [--agent Codex] 中文说明、固定版本与取用范围',
  rank:'--metric people|uses|downloads|clicks|likes|favorites --period week|month|all [--category 模板] [--purpose 用途]',
  like:'<稳定 ID> [--apply] 点赞。团队可见总数，Kai 可查看姓名。',unlike:'<稳定 ID> [--apply] 取消点赞',
  setup:'[站点首页地址] 自动查找正式站或核实指定地址，配置仅保存在本机用户目录',
  verify:'核对身份、角色、卡片、检索、待审和后台状态，业务只读',login:'用已有飞书 CLI 授权核实本人，无登录窗口',logout:'只显示临时授权状态，不退出飞书',doctor:'检查环境与飞书 CLI 授权',
  show:'<资产 ID 或站号> 回读卡片',preview:'<ID> --out 文件',poster:'<ID> --out 文件',
  channels:'列出全部投稿频道，不联网、不默认选择',
  upload:'<文件> --channel 频道 --origin 原创|复刻 或 <完整目录> --channel 频道 [--publish]',stage:'<文件> --channel 频道 --role project|preview|poster',
  download:'<ID> [--stamp 版本] --out 文件 [--ack] [--project 项目目录 --result 预计产物路径] --apply',
  use:'<下载回执ID> --project 项目目录 [--apply] 仅获准并制作成功后核对新产物',
  review:'<原单号> --kind draft|package|change',
  approve:'<原单号> --kind 类型 --revision 数字 --screened --apply',
  reject:'<原单号> --kind 类型 --revision 数字 --note 原因 --apply',
  edit:'<ID> --data @字段.json 或 --grade 原创|复刻|复刻+原创 [--parts 范围]',
  publish:'<ID> --apply 恢复上架',unpublish:'<ID> --apply 下架保留工程',
  prepare:'enable|status|list|once|retry|watch|provider|stop [单号] [--provider off|codex|opencode|custom] [--apply]',
  model:'check | model <客户端> <模型> | path custom <程序> | local <端口> <模型>',
};
export function usage(cmd){
  if(cmd&&Object.hasOwn(help,cmd))return {[cmd]:help[cmd]};
  if(cmd&&routes[cmd]&&!cmd.startsWith('_'))return routes[cmd];
  if(cmd)throw Error('没有这个命令。');
  return {common:help,options:'命名接口使用位置参数及 --query @文件 或 --data @文件。写操作默认预演。高影响操作还需 --confirm 实际对象。',
    api:Object.values(routes).filter(r=>!r.name.startsWith('_')).map(r=>[r.name,...r.params.map(p=>'<'+p+'>'),r.binary?'--out':r.verb==='GET'?'查询':'写入',r.summary].join(' '))};
}
async function json(v){
  if(v===undefined)return {};
  const data=v.startsWith('@')?await readFile(v.slice(1),'utf8'):v;
  const parsed=JSON.parse(data.replace(/^\uFEFF/,''));
  if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw Error('请提供 JSON 对象。');
  return parsed;
}
export async function parse(argv){
  const {values:o,positionals:[name='help',...args],tokens}=parseArgs({args:argv,allowPositionals:true,tokens:true,
    options:Object.fromEntries([...bool.map(k=>[k,{type:'boolean'}]),...val.map(k=>[k,{type:'string'}])])});
  if(tokens.filter(t=>t.kind==='option'&&t.name==='channel').length>1)throw Object.assign(Error('每次投稿只能选择一个频道。'),{code:'CHANNEL_REQUIRED'});
  o.body=await json(o.data);o.query=await json(o.query);
  for(const k of ['offset','limit','q','stamp'])if(o[k]!==undefined)o.query[k]=o[k];
  if(o.agent&&!['Codex','OpenCode','AGY','Agent'].includes(o.agent))throw Error('请使用实际代办工具 Codex、AGY、OpenCode 或 Agent。');
  if(['recommend','rank'].includes(name))for(const k of ['metric','period','category','purpose','channel'])if(o[k])o.query[k]=o[k];
  if(o.help)return ['help',[name],o];
  if(name==='upload'&&(o.data!==undefined||tokens.some(t=>t.kind==='option'&&t.name==='query')||Object.keys(o.query).length))
    throw Object.assign(Error('upload 不接收额外请求体或查询参数，请核对命令和清单，避免误发。'),{code:'UPLOAD_SCOPE'});
  if(['package-create','intake','stage','import','file-begin'].includes(name)){
    guardUploadScope(o.body);
    guardUploadScope(o.query);
  }
  bindChannel(name,o);
  return [name,args,o];
}
const preview=(command,target,details)=>({dryRun:true,command,target,...details});
function valid(condition,msg){if(!condition)throw Error(msg)}
async function resolveCard(c,input,o,write=false){
  valid(input,'缺少卡片 ID。');
  if(!/^\d+$/.test(input))return input;
  const rows=(await c.call('index')).assets,card=rows[Number(input)-1];
  valid(card&&card.id&&(!o.id||card.id===o.id),'站号已变化或不可见。请改用稳定资产 ID。');
  if(write&&o.apply&&!o.id)throw Error('站号可能会变。请先核对 show，再用稳定资产 ID 或 --id 指定核对过的 ID。');
  return card.id;
}
async function one(c,key){
  const rows=await c.call('cards',[],{query:{id:key}});
  valid(rows?.length===1&&rows[0].id===key,'未匹配到唯一卡片。');
  return rows[0];
}
async function media(c,key,name,o){
  const card=await one(c,key),field=card[name];
  valid(field&&typeof field==='string','这张卡没有可用的站内媒体。');
  const url=new URL(field,site);
  valid(url.href.startsWith(site),'外部媒体需核对来源。');
  const path=url.pathname.slice(new URL(site).pathname.length).split('/').map(decodeURIComponent);
  const [first,...args]=path;
  const target=new Map([['studio-preview','preview'],['art','preview-asset'],['studio-approved','prepared-file'],['studio-file','file']]).get(first);
  valid(target&&address(target,args)===url.origin+url.pathname,'媒体地址与受支持的格式不符。');
  if(first!=='studio-file')valid(args[0]===key,'同版媒体与卡片不匹配。');
  if(target==='prepared-file')valid(args[1]===name,'附件类型不匹配。');
  return saveFile(c,target,args,{out:o.out,query:Object.fromEntries(url.searchParams)},target==='prepared-file'?{sha256:args[2]}:null);
}
async function decision(c,name,id,o){
  valid(kinds.has(o.kind)&&id,'请从 pending 回执取得 --kind draft、package 或 change 及原单号。');
  const d=await c.call(o.kind,[id]);
  valid(d.id===id,'原单不匹配。');
  if(name==='review')return d;
  const approve=name==='approve',prepared=d.preparation?.state==='ready';
  const channel=d.channel??d.tags?.频道??d.form?.channel??d.preparation?.channel;
  const summary={id,kind:o.kind,title:d.title,author:d.author,revision:d.revision,version:d.version,state:d.state,prepared,channel};
  if(d.quickIntake&&!d.channel)summary.channelNote='原单未登记频道，请先向投稿人确认。';
  valid(!d.own&&(d.actionable===true||d.canReview===true),'不可审核本人稿件、已处理稿件或未获准的投稿。');
  if(approve&&d.quickIntake&&!prepared)throw Error('极简投稿尚未准备好，不能按成品发布。');
  if(approve&&prepared&&d.channel)sameChannel(d.channel,d.preparation.channel);
  if(!o.apply)return preview(name,id,summary);
  valid(String(d.revision)===o.revision&&Number.isSafeInteger(d.revision),'请核对最新原单，并提供对应 --revision。');
  valid(!approve||o.screened,'必须核对过原工程、预览与使用范围后再加 --screened。');
  valid(approve||o.note?.trim(),'退回时请写明 --note 原因。');
  const action=approve&&prepared?'publish-ready':o.kind+'-state';
  const body=approve&&prepared?{revision:d.revision,ticket:d.preparation.ticket}:
    {revision:d.revision,action:approve?'approve':'return',...(approve?{screened:true}:{note:o.note})};
  const receipt=await c.call(action,[id],{body});
  const latest=await c.call(o.kind,[id]);
  if(action==='publish-ready'){
    valid(receipt.asset&&latest.linkedAsset===receipt.asset,'回执关联待核对，请查原单，勿重复发布。');
    const card=await one(c,receipt.asset);
    return {id,receipt,state:'published',asset:card.id,version:card.version,title:card.title};
  }
  return {id,receipt,state:latest.state,revision:latest.revision,complete:latest.complete,asset:latest.cardId||latest.asset};
}
async function edit(c,key,o){
  const kind=o.grade&&grades.get(o.grade);
  if(o.grade!==undefined)valid(kind,'分级只支持原创、复刻、复刻+原创。');
  if(o.parts!==undefined)valid(kind==='mixed','只有混合案例可填写原创范围。');
  if(kind&&!o.data){
    const d=await one(c,key),usage=d.caseUsage;
    valid(d.type==='案例'&&usage?.token,'需指定有版本标记的案例。');
    const parts=kind==='mixed'?(o.parts??(usage.kind==='mixed'?usage.parts:'')??''):'';
    const body={kind,stamp:d.editStamp,token:usage.token,parts};
    if(!o.apply)return preview('grade',key,{title:d.title,version:d.version,before:usage,after:body});
    valid(o.stamp===d.editStamp&&o.token===usage.token,'请先核对预演中的 --stamp 和 --token，避免串版。');
    await c.call('grade',[key],{body});
    const updated=(await one(c,key)).caseUsage;
    valid(updated?.kind===kind&&(updated.parts||'')===parts.trim(),'分级回读不一致，请先核对。');
    return {key,caseUsage:updated};
  }
  const sheet=await c.call('properties',[key]);
  if(!o.data)return sheet;
  const changes=o.body.values??o.body,fields=sheet.groups.flatMap(g=>g.fields);
  valid(Object.keys(changes).length>0&&Object.keys(changes).every(k=>fields.some(f=>f.key===k)),'请用 properties 中的可编辑字段。');
  const body={values:changes,stamp:sheet.stamp,etag:sheet.etag,...(kind?{kind,parts:o.parts||''}:{}),
    confirmIdentity:o.body.confirmIdentity===true,confirmDrafts:o.body.confirmDrafts===true};
  if(!o.apply)return preview('edit',key,{title:sheet.title,before:fields.filter(f=>Object.hasOwn(changes,f.key)),body});
  valid(o.etag===sheet.etag,'请先核对预演中的 --etag，避免覆盖他人修改。');
  const result=await c.call('patch',[key],{body});
  const after=await c.call('properties',[key]);
  return {key,result,stamp:after.stamp,values:after.groups.flatMap(g=>g.fields).filter(f=>Object.hasOwn(changes,f.key))};
}
async function verify(c){
  const {writer,admin}=await c.call('session');
  valid(writer===c.brief.writer&&admin===c.brief.admin,'当前角色发生变化，请重新核对。');
  const index=await c.call('index');
  valid(Array.isArray(index?.assets),'目录格式不正确。');
  const result={readOnly:true,account:c.brief.name,admin,writer,visible:index.assets.length};
  if(index.assets.length){
    const card=await one(c,index.assets[0].id);
    const term=Array.from(card.title).slice(0,32).join('');
    const search=await c.call('search',[],{query:{q:term,limit:5}});
    valid(Array.isArray(search.results),'检索响应异常。');
    result.cardRead=true;
    result.search={ok:true,results:search.total};
  }
  const inbox=await c.call('inbox');
  const queue=await c.call('pending',[],{query:{pending:'1'}});
  valid(inbox&&typeof inbox==='object'&&Array.isArray(queue?.items),'审核队列响应异常。');
  result.queue={ok:true,firstPage:queue.items.length};
  if(admin&&c.brief.canPrepare){
    const {native,storageReady,linked,analysis}=await c.call('background');
    result.preparation={canPrepare:c.brief.canPrepare,native,storageReady,linked,analysis};
  }
  return result;
}
export async function execute(c,name,args,o){
  if(name==='use')return finish(c,args,o);
  if(name==='verify'){
    valid(!o.apply&&!args.length,'verify 仅用于只读验收。');
    return verify(c);
  }
  let [id]=args;
  if(['show','preview','poster','download','edit','publish','unpublish','upload','stage','approve','reject','review'].includes(name))
    valid(args.length===1,'请只指定一个目标。');
  if(['login','whoami'].includes(name))return c.brief;
  if(['review','approve','reject'].includes(name))return decision(c,name,id,o);
  if(['show','preview','poster','download','edit','publish','unpublish'].includes(name)){
    const key=await resolveCard(c,id,o,['edit','publish','unpublish'].includes(name));
    if(name==='show')return one(c,key);
    if(name==='preview'||name==='poster')return media(c,key,name,o);
    if(name==='download')return download(c,key,o);
    if(name==='edit')return edit(c,key,o);
    const hidden=name==='unpublish';
    if(!o.apply)return preview(name,key,{hidden});
    const r=await c.call('listing',[key],{body:{hidden}});
    valid(r?.saved===true&&r.hidden===hidden,'状态未确认。请回读上架记录。');
    if(c.brief.admin){
      const p=await c.call('properties',[key]);
      valid(p.hidden===hidden,'卡片可见性回读不一致，请先核对。');
    }
    return {key,...r};
  }
  if(name==='upload'||name==='stage')return upload(c,id,o,name==='stage');
  if(name==='like'||name==='unlike'){
    valid(args.length===1&&id&&!/^#?\d+$/.test(id),'请核对稳定资产 ID。');
    o.body={liked:name==='like'};
    if(!o.apply)return preview(name,id,{...o.body,notice:'团队可见总数，Kai 可查看姓名。'});
    return c.call(name,[id],{body:o.body});
  }
  if(name==='insights')valid(c.brief.admin&&!o.agent,'需本人管理员权限，不可代办。');
  if(['recommend','rank','search'].includes(name)&&args.length){o.query.q=args.join(' ');args=[]}
  if(['recommend','rank'].includes(name))return c.call(name,[],{query:o.query});
  if(name==='pending'&&!o.all)o.query.pending='1';
  if(name==='cards'&&args.length){o.query.id=args;args=[]}
  valid(Object.hasOwn(routes,name)&&!name.startsWith('_'),'未知命令，请运行 chadian help。');
  const r=routes[name];
  address(name,args,o.query);
  if(r.binary){
    valid(!['download-file','prepared-file'].includes(name),'请从 download 命令按版本取件。');
    return saveFile(c,name,args,o);
  }
  if(r.verb==='GET')return c.call(name,args,{query:o.query});
  valid(r.verb!=='PUT','文件请用 stage 或 upload。');
  const target=id||o.body.assetKey||o.body.id||name;
  if(!o.apply)return preview(name,target,{args,body:o.body,requiresConfirm:sensitive.has(name)?target:undefined});
  if(sensitive.has(name))valid(o.confirm===target,'请核对预演中的目标后使用 --confirm '+target+'。');
  return c.call(name,args,{query:o.query,body:o.body});
}
