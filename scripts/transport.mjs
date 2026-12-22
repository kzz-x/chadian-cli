// HTTPS and the locally authorized lark-cli only. No exported OAuth tokens or browser profile.
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {site,routes,address} from './routes.mjs';
import {app,setup} from './site.mjs';
const here=dirname(fileURLToPath(import.meta.url));
export const hash=x=>createHash('sha256').update(x).digest('hex');
function fail(message,code='NETWORK'){return Object.assign(Error(message),{code})}
export function lark(args,cwd=here){
  if(!args.every(x=>x==='差点后期'||/^[\w.+:/=-]+$/.test(x)))throw fail('飞书命令参数不正确。','ARGS');
  const env={...process.env};
  if(/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(env.HTTPS_PROXY||''))
    env.NO_PROXY=[env.NO_PROXY,'open.feishu.cn'].filter(Boolean).join(',');
  const opts={encoding:'utf8',windowsHide:true,timeout:240000,maxBuffer:2097152,cwd,env,stdio:['ignore','pipe','pipe']};
  let v;
  try{
    const text=process.platform==='win32'?execFileSync(join(process.env.SystemRoot,'System32','cmd.exe'),['/d','/s','/c','lark-cli.cmd '+args.join(' ')],opts):
        execFileSync('lark-cli',args,opts);
    v=JSON.parse(text);
  }catch(e){
    let error;try{error=JSON.parse(e.stdout||e.stderr).error}catch{}
    const type=/^[a-z_]{1,40}$/.test(error?.subtype)?error.subtype:'unconfirmed';
    throw fail('飞书 CLI '+args.slice(0,2).join(' ')+' 未确认，先核对原记录。('+type+')','FEISHU');
  }
  if(!v||v.ok===false||v.error||v.code||(v.identity&&v.identity!=='user'))throw fail('飞书没有确认本人操作。','FEISHU');
  return v;
}
export function feishu(verify=false){
  const info=lark(['auth','status','--json']),user=info.identities?.user;
  if(!info.appId||!user?.openId||!user.available)throw fail('当前飞书 CLI 本人授权不可用。','FEISHU');
  if(verify){
    const identity=lark(['api','GET','/open-apis/authen/v1/user_info','--as','user']).data;
    if(identity?.open_id!==user.openId)throw fail('飞书 CLI 登录身份不一致。','IDENTITY');
  }
  return hash(info.appId+'/'+user.openId);
}
function files(command,args,cwd){
  return lark(['apps',command,'--app-id',app,'--as','user',...args,'--json'],cwd).data;
}
async function publicCsrf(){
  const r=await fetch(site,{redirect:'error',credentials:'omit',headers:{'Cache-Control':'no-store'},signal:AbortSignal.timeout(16000)});
  await r.body?.cancel();
  const csrf=r.headers.getSetCookie().find(v=>v.startsWith('suda-csrf-token='))?.split(';')[0];
  if(!r.ok||!csrf)throw fail('妙搭未返回 CSRF 校验字段。','CSRF');
  return {Cookie:csrf,'X-Suda-Csrf-Token':decodeURIComponent(csrf.slice('suda-csrf-token='.length))};
}
async function readResponse(r,sink){
  const mime=(r.headers.get('content-type')||'').toLowerCase();
  const binary=sink&&r.status===200&&!/text\/html|application\/json/.test(mime);
  const parts=[];let total=0;
  for await(const chunk of r.body||[]){
    total+=chunk.length;
    if(total>(binary?1024*1024*1024:32*1024*1024))throw fail('响应超过限制。');
    if(binary)await sink(Buffer.from(chunk));else parts.push(chunk);
  }
  if(binary)return {bytes:total,mime};
  const s=Buffer.concat(parts).toString('utf8');
  let v;try{v=JSON.parse(s)}catch{}
  if(!r.ok||mime.includes('text/html')||/^\s*(?:<!doctype html|<html)/i.test(s)){
    const code=/^CLI_[A-Z_]+$/.test(v?.error?.code)?v.error.code:'HTTP_'+r.status;
    throw fail(String(v?.error?.message||v?.message||'妙搭没有接受当前请求。').slice(0,280),code);
  }
  if(sink)throw fail('没有收到需要的文件。');
  if(v===undefined&&s&&!mime.includes('text/plain'))throw fail('妙搭响应格式不正确。');
  return v===undefined?s:v;
}
async function transport(){
  setup(undefined,lark);
  const client=lark(['auth','status','--json']).appId;
  if(!/^cli_[A-Za-z0-9]{6,64}$/.test(client||''))throw fail('无法识别当前飞书 CLI 应用。','FEISHU');
  const csrf=await publicCsrf();
  const secret=randomBytes(32).toString('base64url');
  const digest=hash('chadian-cli-v2/'+app+'/'+secret),name='chadian-'+digest+'.txt';
  const temp=await mkdtemp(join(tmpdir(),'chadian-proof-')),local=join(temp,name);
  let path,closed=false;
  try{
    await writeFile(local,digest,{flag:'wx',mode:0o600});
    let sent;
    try{sent=files('+file-upload',['--file',name],temp)}
    catch(err){
      // An interrupted upload may have succeeded. Recover a single exact match only.
      let found;
      try{found=files('+file-list',['--name',name,'--page-size','2'])}
      catch{throw fail(err.message+' 无法核对身份文件，请确认本人飞书应用存储权限。','FEISHU')}
      if(!found||found.has_more||found.items?.length!==1)throw err;
      sent=found.items[0];
    }
    path=sent?.path;
    if(!/^\/[0-9]{12,24}\.txt$/.test(path)||sent.file_name!==name||Number(sent.size_bytes)!==64)
      throw fail('妙搭未确认校验文件路径。','MARKER');
  }finally{
    await unlink(local).catch(()=>{});await rmdir(temp).catch(()=>{});
  }
  const close=async()=>{
    if(closed)return;closed=true;
    try{
      const check=files('+file-get',['--path',path]);
      if(check?.file_name!==name||check.path!==path||Number(check.size_bytes)!==64)
        throw fail('校验文件已变，未做清理。','CLEANUP');
      try{files('+file-delete',['--path',path,'--yes'])}
      catch(e){if(files('+file-list',['--path',path]).items?.length===0)return;throw e}
      if(files('+file-list',['--path',path]).items?.length!==0)throw fail('临时校验文件清理未确认。','CLEANUP');
    }catch{
      throw fail('本次临时校验文件清理未确认。请核对原单，不能据此重复业务操作。','CLEANUP');
    }
  };
  const request=async(p,sink)=>{
    const {name,args,query,binding,proof}=p,route=routes[name];
    if(closed||!route||name!=='whoami'&&!/^[0-9a-f]{64}$/.test(binding))throw fail('未核实本人身份。','IDENTITY');
    const url=address(name,args,query);
    const headers={...csrf,'X-Chadian-CLI':path,Authorization:'Bearer cd2.'+secret,Origin:new URL(site).origin,Referer:site,
      'Cache-Control':'no-store',Accept:sink?'*/*':'application/json'};
    if(binding)headers['X-Chadian-Bound']=binding;
    if(name==='whoami')headers['X-Chadian-Client']=client;
    if(proof&&name.startsWith('_'))headers['X-Catalog-Terminal']=proof;
    let body;
    if(route.verb!=='GET'){
      body=route.verb==='PUT'?Buffer.from(p.raw,'base64'):Buffer.from(JSON.stringify(p.body??{}));
      headers['Content-Type']=route.verb==='PUT'?'application/octet-stream':'application/json';
    }
    const r=await fetch(url,{method:route.verb,redirect:'error',credentials:'omit',headers,body,signal:AbortSignal.timeout(120000)})
      .catch(()=>{throw fail('妙搭 HTTP 请求中断，先核对原单。')});
    return readResponse(r,sink);
  };
  return {request,close};
}
export async function connect(mode,open=transport,identify=feishu){
  if(mode==='logout')return {close:async()=>{}};
  const expected=identify(true);
  const http=await open();
  const close=http.close;
  const check=()=>{if(identify()!==expected)throw fail('飞书账号已变化。','IDENTITY')};
  try{
    const who=await http.request({name:'whoami'});
    if(who?.protocol!==1||!who.binding||who.fingerprint!==expected){
      throw fail('妙搭和飞书 CLI 身份不匹配，已停止。','IDENTITY');
    }
    const {fingerprint,binding,...brief}=who;
    if(!/^[a-f0-9]{64}$/.test(binding))throw fail('妙搭未确认账号。','IDENTITY');
    return {brief,binding,check,call:(name,args=[],options={})=>{
      if(routes[name]?.verb!=='GET')check();
      const {query,body,raw,proof,sink}=options;
      return http.request({name,args,query,body,raw,proof,binding},sink);
    },close};
  }catch(e){await close();throw e}
}
