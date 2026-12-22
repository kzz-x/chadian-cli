import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import { homedir } from 'node:os';

function location() {
  if (process.platform === 'darwin')
    return process.env.CHADIAN_TERMINAL_STATE_DIR || join(homedir(),'Library','Application Support','ChadianCatalog','Terminal');
  if (process.platform !== 'win32')
    throw Error('本机后台准备需要 Windows 用户凭据保护。');
  return (
    process.env.CHADIAN_TERMINAL_STATE_DIR ||
    join(process.env.LOCALAPPDATA, 'ChadianCatalog', 'Terminal')
  );
}
function protect(value, open) {
  const fn = open ? 'Unprotect' : 'Protect';
  const script =
    "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; " +
    '$b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); ' +
    "$e=[Text.Encoding]::UTF8.GetBytes('chadian-terminal/v1'); " +
    '[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::' +
    fn +
    '($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser)))';
  const binary = join(
    process.env.SystemRoot,
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
  return Buffer.from(
    execFileSync(
      binary,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
      {
        input: Buffer.from(value).toString('base64'),
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
        timeout: 15000,
      },
    ),
    'base64',
  );
}
export const savePair=data=>writeProtected('pair.dpapi',data);
export const saveBackground=data=>writeProtected('review.dpapi',data);
export const backgroundDirectory=()=>location();
// The macOS login keychain holds the optional workstation grant only.
// Feishu credentials always remain under the Feishu CLI's control.
const keyAccount=()=>createHash('sha256').update(location()).digest('hex').slice(0,32);
const keyService='com.chadian.cli.native-review';
const keyError=()=>Object.assign(Error('无法核对当前用户的登录钥匙串。请核对工作站状态后再操作。'),{code:'KEYCHAIN'});
function security(args,input,allowMissing=false){
  try{
    return execFileSync('/usr/bin/security',args,{input,encoding:'utf8',stdio:['pipe','pipe','ignore'],timeout:15000}).trim();
  }catch(e){
    if(allowMissing&&e.status===44)return null;
    throw keyError();
  }
}
function readKey(account){
  return security(['find-generic-password','-s',keyService,'-a',account,'-w']);
}
function saveKey(account,data){
  const encoded=Buffer.from(JSON.stringify(data),'utf8').toString('base64');
  // Send the value only on stdin. Never include it in argv or errors.
  security(['-i'],'add-generic-password -s '+keyService+' -a '+account+' -U -w '+encoded+'\n');
  if(readKey(account)!==encoded)throw keyError();
}
function deleteKey(account){
  security(['delete-generic-password','-s',keyService,'-a',account],undefined,true);
}
export async function checkProtection(){
  if(process.platform==='darwin'){
    const tmp='preflight-'+randomUUID();
    try{saveKey(tmp,{test:true})}finally{deleteKey(tmp)}
  }else{
    const sample=Buffer.from('chadian-cli');
    if(!protect(protect(sample,false),true).equals(sample))throw Error('无法核实本机用户凭据保护。');
  }
}
export async function saveNative(data){
  if(process.platform==='darwin')return saveKey(keyAccount(),data);
  return writeProtected('native-review.dpapi',data);
}
export async function loadNative(){
  if(process.platform==='darwin'){
    try{return JSON.parse(Buffer.from(readKey(keyAccount()),'base64').toString('utf8'))}
    catch{throw keyError()}
  }
  const file=join(location(),'native-review.dpapi');
  return JSON.parse(protect(await readFile(file),true).toString('utf8'));
}
export async function forgetNative(){
  if(process.platform==='darwin')return deleteKey(keyAccount());
  await rm(join(location(),'native-review.dpapi'),{force:true});
}
export async function loadBackground(){
  const file=join(location(),'review.dpapi');
  return JSON.parse(protect(await readFile(file),true).toString('utf8'));
}
export async function forgetBackground(){
  await rm(join(location(),'review.dpapi'),{force:true});
}
async function writeProtected(filename,data) {
  const dir = location();
  await mkdir(dir, { recursive: true });
  const temp = join(dir, randomUUID() + '.tmp');
  try {
    await writeFile(temp, protect(Buffer.from(JSON.stringify(data)), false), {
      flag: 'wx',
    });
    await rename(temp, join(dir, filename));
  } finally {
    await rm(temp, { force: true });
  }
}
export async function loadPair() {
  let ciphertext;
  try {
    ciphertext = await readFile(join(location(), 'pair.dpapi'));
  } catch {
    throw Error('请先运行 pair，在已登录的官网关联一次。');
  }
  const result = JSON.parse(protect(ciphertext, true).toString('utf8'));
  if (
    !Number.isSafeInteger(result.port) ||
    result.port < 1024 ||
    result.port > 65535 ||
    !/^[A-Za-z0-9_-]{43}$/.test(result.channelKey) ||
    !(Date.parse(result.expires) > Date.now())
  )
    throw Error('关联已到期，请重新运行 pair。');
  return result;
}
