[CmdletBinding()]
param(
  [ValidateSet('AGY','Shared','Codex','OpenCode','Here')][string]$Target='Shared',
  [switch]$WithRenderer,
  [switch]$Upgrade,
  [switch]$Verify
)
$ErrorActionPreference='Stop'
$node=(Get-Command node -CommandType Application | Select-Object -First 1).Source
$parameters=@((Join-Path $PSScriptRoot 'install.mjs'),'--target',$Target)
if($WithRenderer){$parameters+='--with-renderer'}
if($Upgrade){$parameters+='--upgrade'}
if($Verify){$parameters+='--verify'}
& $node @parameters
if($LASTEXITCODE){throw 'chadian-cli installation or verification failed.'}
