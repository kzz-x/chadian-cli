// No account or app requests. Verify this host can launch the official Feishu CLI.
import {resolve,delimiter} from 'node:path';
import {findTool,runTool,userPath} from '../scripts/platform.mjs';
import assert from 'node:assert/strict';
const folder=resolve(process.argv[2]);
const env={...process.env,PATH:[folder,userPath()].join(delimiter)};
delete env.CHADIAN_LARK_CLI;
const file=findTool('lark-cli',env);
assert(file.startsWith(folder));
const run=args=>runTool(file,args,{env,encoding:'utf8',windowsHide:true,timeout:30000});
const version=run(['--version']).trim();
assert.match(version,/lark-cli version \d+/);
for(const op of ['+list','+file-upload','+file-get','+file-delete','+file-list']){
  assert(run(['apps',op,'--help']).includes(op));
}
console.log(version,process.platform,process.arch,'local help OK');
