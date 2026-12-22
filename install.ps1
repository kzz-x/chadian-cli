[CmdletBinding()]
param(
  [ValidateSet('AGY','Shared','Codex','OpenCode','Here')][string]$Target='Shared',
  [switch]$WithRenderer
)
$ErrorActionPreference='Stop'
if($env:OS -ne 'Windows_NT' -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64'){throw 'This installer is for Windows x64.'}
$node=(Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
& $node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<22||a===22&&b<12)process.exit(1)"
if($LASTEXITCODE){throw 'Install Node.js 22.12+ first.'}
$source=$PSScriptRoot
$dest=switch($Target){
  AGY {Join-Path $HOME '.gemini\config\skills\chadian-cli'}
  Shared {Join-Path $HOME '.agents\skills\chadian-cli'}
  Codex {Join-Path $HOME '.codex\skills\chadian-cli'}
  OpenCode {Join-Path $HOME '.config\opencode\skills\chadian-cli'}
  Here {$source}
}
$manifest=Join-Path $source 'manifest.json'
$items=Get-Content -LiteralPath $manifest -Encoding UTF8 -Raw | ConvertFrom-Json
if(!$items -or $items.Count -lt 10){throw 'Unpack the complete skill zip first.'}
foreach($item in $items){
  if($item.name -notmatch '^[a-zA-Z0-9_-][a-zA-Z0-9._-]*(/[a-zA-Z0-9_-][a-zA-Z0-9._-]*)*$'){throw 'Invalid package path.'}
  $file=Join-Path $source $item.name
  if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $item.sha256){throw "Invalid or edited file $file"}
}
if($dest -ne $source){
  if(Test-Path -LiteralPath $dest){throw "Preserving existing skill. To resume an interrupted install use its install.ps1 -Target Here. $dest"}
  New-Item -ItemType Directory -Path $dest | Out-Null
  foreach($item in $items){
    $file=Join-Path $dest $item.name
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $file) | Out-Null
    Copy-Item -LiteralPath (Join-Path $source $item.name) -Destination $file
  }
  Copy-Item -LiteralPath $manifest -Destination $dest
}
$cli=Join-Path $dest 'scripts'
Push-Location -LiteralPath $cli
try{
  if($WithRenderer -and !(Test-Path -LiteralPath 'node_modules')){
    $npm=(Get-Command npm.cmd -CommandType Application | Select-Object -First 1).Source
    & $npm ci --ignore-scripts --no-fund --no-audit --registry=https://registry.npmjs.org
    if($LASTEXITCODE){throw 'Could not install locked dependencies.'}
  }
  if($WithRenderer){
    & $node -e "require.resolve('playwright-core')"
    if($LASTEXITCODE){throw 'Missing renderer dependency.'}
  }
  & $node (Join-Path $cli 'chadian.mjs') help verify | Out-Null
  if($LASTEXITCODE){throw 'CLI runtime check failed.'}
  Write-Output "Installed $dest"
  Write-Output "Run with: node `"$cli\chadian.mjs`" doctor"
  Write-Output "Check your access: node `"$cli\chadian.mjs`" verify"
  Write-Output 'No site login, device pairing or scheduled task was started.'
}finally{Pop-Location}
