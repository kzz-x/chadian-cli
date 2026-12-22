import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

function location() {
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
export const saveNative=data=>writeProtected('native-review.dpapi',data);
export async function loadNative(){
  const file=join(location(),'native-review.dpapi');
  return JSON.parse(protect(await readFile(file),true).toString('utf8'));
}
export async function forgetNative(){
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
