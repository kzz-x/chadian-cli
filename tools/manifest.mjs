// Run from the root after reviewing the explicit installation file list.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=[
  "SKILL.md",
  "check.cjs",
  "install.ps1",
  "install.mjs",
  "scripts/platform.mjs",
  "scripts/channels.mjs",
  "references/operations.md",
  "references/publishing.md",
  "agents/openai.yaml",
  "scripts/chadian.cmd",
  "scripts/chadian.mjs",
  "scripts/actions.mjs",
  "scripts/usage.mjs",
  "scripts/routes.mjs",
  "scripts/transport.mjs",
  "scripts/files.mjs",
  "scripts/worker.mjs",
  "scripts/review-service.ps1",
  "scripts/review-service-mac.mjs",
  "scripts/package.json",
  "scripts/package-lock.json",
  "scripts/lib/manifest.mjs",
  "scripts/lib/intake-core.mjs",
  "scripts/lib/intake-media.mjs",
  "scripts/lib/intake-blender.py",
  "scripts/lib/review-agent.mjs",
  "scripts/lib/vault.mjs",
  "scripts/lib/adapters/local-chat.mjs",
  "scripts/site.mjs",
  "README.md"
];
const manifest=files.map(name=>{
  const data=readFileSync(name);
  if(/-----BEGIN .*PRIVATE KEY|(?:ghp_|github_pat_|sk-)[a-zA-Z0-9_-]{18,}|(?:ou_|cli_)[a-f0-9]{16,}|app_[a-z0-9]{8,}|https?:\/\/[\w-]+\.feishuapp\.com|[a-z]:[\\/]Users[\\/]/i.test(data.toString()))throw Error('Check local identifiers in '+name);
  return {name,sha256:createHash('sha256').update(data).digest('hex')};
});
writeFileSync('manifest.json',JSON.stringify(manifest,null,2)+'\n');
