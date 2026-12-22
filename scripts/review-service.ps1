# Interactive current-user installation. The default action never installs or starts anything.
[CmdletBinding()]
param([ValidateSet('Check','Enable','Run','Status','Pause','Resume','Remove')][string]$Mode='Check')
$ErrorActionPreference='Stop'
$account=[Security.Principal.WindowsIdentity]::GetCurrent()
$taskName='Chadian-Native-Review-'+$account.User.Value
$worker=Join-Path $PSScriptRoot 'chadian.mjs'
$node=(Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$hostExe=Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments='-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -File "'+$PSCommandPath+'" -Mode Run'
if($Mode -eq 'Run'){
  & $node $worker prepare watch --apply
  exit $LASTEXITCODE
}
if($Mode -in @('Check','Enable')){
  if($env:CHADIAN_TERMINAL_STATE_DIR -or $env:CHADIAN_PLAYWRIGHT -or $env:CHADIAN_PREP_WORK){
    throw 'Unset temporary overrides before registering a current-user review worker.'
  }
  $chrome=if($env:CHADIAN_CHROME){$env:CHADIAN_CHROME}else{'C:\Program Files\Google\Chrome\Application\chrome.exe'}
  $blender=if($env:CHADIAN_BLENDER){$env:CHADIAN_BLENDER}else{'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'}
  foreach($item in @($worker,$chrome,$blender,$hostExe)){
    if(-not (Test-Path -LiteralPath $item -PathType Leaf)){throw "Missing dependency $item"}
  }
  foreach($item in @('ffmpeg.exe','ffprobe.exe','Register-ScheduledTask')){Get-Command $item | Out-Null}
  Push-Location -LiteralPath $PSScriptRoot
  try{
    & $node -e "if(Number(process.versions.node.split('.')[0])<22) process.exit(1);require.resolve('playwright-core')"
    if($LASTEXITCODE){throw 'Check Node and run npm ci in the terminal directory.'}
  }finally{Pop-Location}
  if($Mode -eq 'Check'){Write-Output 'Worker dependencies OK. No task changed.';return}
}
$task=Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
if($task -and ($task.Actions.Count -ne 1 -or $task.Actions[0].Execute -ne $hostExe -or $task.Actions[0].Arguments -ne $arguments)){
  throw 'The existing task points to a different program or checkout.'
}
if($Mode -eq 'Status'){
  if($task){$task | Select-Object TaskName,State; & $node $worker prepare status}
  else{Write-Output 'Review worker not installed.'}
  return
}
if($Mode -eq 'Enable'){
  if($task){throw 'Already installed. Use Resume or remove this installation before reauthorizing.'}
  & $node $worker prepare list | Out-Null
  if($LASTEXITCODE){throw 'No task created. Verify the private storage, login and existing preparation device.'}
  $action=New-ScheduledTaskAction -Execute $hostExe -Argument $arguments -WorkingDirectory $PSScriptRoot
  $trigger=New-ScheduledTaskTrigger -AtLogOn -User $account.Name
  $principal=New-ScheduledTaskPrincipal -UserId $account.Name -LogonType Interactive -RunLevel Limited
  $settings=New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2)
  Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Description 'Prepare new Chadian review submissions. Never approve or publish.' -Principal $principal -Action $action -Trigger $trigger -Settings $settings | Out-Null
  Start-ScheduledTask -TaskName $taskName -TaskPath '\'
  Write-Output 'Startup registered. Use Status to check the last successful connection.'
  return
}
if(-not $task){throw 'Review worker not installed.'}
if($Mode -eq 'Resume'){
  Enable-ScheduledTask -InputObject $task | Out-Null
  Start-ScheduledTask -TaskName $taskName -TaskPath '\'
  return
}
Disable-ScheduledTask -InputObject $task | Out-Null
Stop-ScheduledTask -InputObject $task
if($Mode -eq 'Remove'){
  Unregister-ScheduledTask -InputObject $task -Confirm:$false
  Write-Output 'Task removed locally. To revoke the device separately, check prepare status first.'
}
