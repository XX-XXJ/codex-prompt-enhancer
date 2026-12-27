$ErrorActionPreference = 'Stop'
$codex = (Get-Command codex -ErrorAction Stop).Source
$pluginId = 'prompt-enhancer@local-prompt-tools'
if ((& $codex plugin list --json | Out-String | ConvertFrom-Json).installed.pluginId -contains $pluginId) {
    & $codex plugin remove $pluginId --json | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not remove the plugin.' }
}
$marketplaceName = 'local-prompt-tools'
if (((& $codex plugin marketplace list --json | Out-String | ConvertFrom-Json).marketplaces.name) -contains $marketplaceName) {
    & $codex plugin marketplace remove $marketplaceName --json | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not remove the local marketplace.' }
}
Write-Output 'Removed the plugin and marketplace. Plugin settings remain under CODEX_HOME\plugins\data\prompt-enhancer.'
Write-Output 'Remove that data folder separately if you also want to delete per-thread preferences.'
