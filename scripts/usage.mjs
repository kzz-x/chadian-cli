import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,writeFile,lstat,realpath} from 'node:fs/promises';
import {join,resolve,relative,sep,isAbsolute} from 'node:path';

const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
async function folder(project){
  if(!project)throw Error('需要 --project 指定当前项目目录。');
  const root=await realpath(project), dir=join(root,'.chadian');
  return {root,dir};
}
async function safeDir(dir){
  const st=await lstat(dir);
  if(!st.isDirectory()||st.isSymbolicLink())throw Error('项目记录目录异常。');
}
async function json(file){
  const st=await lstat(file);
  if(!st.isFile()||st.size>32768)throw Error('本地任务记录无效。');
  return JSON.parse(await readFile(file,'utf8'));
}
async function once(file,data){
  try{await writeFile(file,JSON.stringify(data),{flag:'wx',mode:0o600});return data}
  catch(e){if(e.code!=='EEXIST')throw e;return json(file)}
}
function within(root,file){
  const name=relative(root,file);
  if(!name||isAbsolute(name)||['..','.chadian'].includes(name.split(sep)[0].toLowerCase()))throw Error('产物须在当前项目内，不能是记录文件。');
  return name;
}
async function inspect(root,path){
  within(root,path);
  const st=await lstat(path);
  if(!st.isFile())throw Error('只接受普通产物文件。');
  within(root,await realpath(path));
  const h=createHash('sha256');
  for await(const bytes of createReadStream(path))h.update(bytes);
  const after=await lstat(path);
  if(st.size!==after.size||st.mtimeMs!==after.mtimeMs||st.ino!==after.ino)throw Error('文件仍在变化，稍后再试。');
  return {size:st.size,digest:h.digest('hex'),mtime:st.mtimeMs};
}
export async function begin(o){
  if(!o.project&&!o.result)return;
  const {root,dir}=await folder(o.project);
  if(!o.result)throw Error('请指定 --result 预计产物路径。');
  // Keep the user's spelling for the relative path (macOS /var and Windows short names).
  // inspect() separately checks the physical destination against the canonical root.
  const result=within(resolve(o.project),resolve(o.result)),path=resolve(root,result);
  if(resolve(o.result)===resolve(o.out))throw Error('产物不能覆盖原件。');
  let before=null;
  try{before=(await inspect(root,path)).digest}catch(e){if(e.code!=='ENOENT')throw e}
  await mkdir(dir,{recursive:true,mode:0o700});
  await safeDir(dir);
  const {id}=await once(join(dir,'project.json'),{id:randomUUID()});
  if(!uuid.test(id))throw Error('项目编号异常。');
  return {dir,project:id,result,before,start:Date.now()};
}
export async function remember(task,proof){
  const {dir,...state}=task;
  const file=join(dir,'use-'+proof.id+'.json');
  await writeFile(file,JSON.stringify({...state,proof}),{flag:'wx',mode:0o600});
  return {id:proof.id,next:'制作成功后执行 use '+proof.id+' --project 原项目目录 --apply'};
}
export async function finish(c,args,o){
  const [id]=args;
  if(args.length!==1||!uuid.test(id))throw Error('请使用原下载回执编号。');
  const {root,dir}=await folder(o.project);
  await safeDir(dir);
  const t=await json(join(dir,'use-'+id+'.json'));
  if(!uuid.test(t.project)||t.project!==(await json(join(dir,'project.json'))).id||t.proof?.id!==id)throw Error('项目与下载记录不一致。');
  const out=await inspect(root,resolve(root,t.result));
  if(!out.size||out.digest===t.before||out.digest===t.proof.digest||!(out.mtime>=t.start-1000))throw Error('没有检测到有效的新产物。');
  const data={kind:'use',id,project:t.project,bytes:t.proof.bytes,digest:t.proof.digest,downloadedAt:t.proof.completedAt,
    exitCode:0,outputBytes:out.size,outputDigest:out.digest,completedAt:new Date().toISOString()};
  if(!o.apply)return {dryRun:true,body:data};
  // Pin the first success time across retries, even after another edit.
  const saved=await once(join(dir,'sent-'+id+'.json'),{completedAt:data.completedAt,hash:out.digest});
  if(saved.hash!==out.digest)return {received:false,warning:'产物已再次修改，请核对原回执。不要重复取件。'};
  data.completedAt=saved.completedAt;
  try{
    const res=await c.call('receipt',[],{body:data});
    if(res?.received===true)return {received:true,id};
  }catch{}
  return {received:false,id,warning:'使用回执未确认，请重试同一条 use 命令，保留交付物。'};
}
