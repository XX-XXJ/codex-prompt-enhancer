$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$codexCommand = Get-Command codex -ErrorAction Stop
$codex = $codexCommand.Source
$marketplaceName = 'local-prompt-tools'
$pluginId = 'prompt-enhancer@local-prompt-tools'
$pluginDir = Join-Path $root 'plugins/prompt-enhancer'
$marketplace = Join-Path $root '.agents/plugins/marketplace.json'
$manifest = Join-Path $pluginDir '.codex-plugin/plugin.json'
$mcp = Join-Path $pluginDir '.mcp.json'
$settingsServer = Join-Path $pluginDir 'scripts/settings-mcp.mjs'
foreach ($required in @($marketplace, $manifest, $mcp, $settingsServer, (Join-Path $pluginDir 'skills/optimize-prompt/SKILL.md'))) {
    if (!(Test-Path -LiteralPath $required -PathType Leaf)) { throw "Required plugin file not found: $required" }
}
$settings = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
if ($settings.name -ne 'prompt-enhancer' -or $settings.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Plugin manifest identity or version is invalid.' }
& $codex plugin marketplace add $root --json | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not register this project as a local marketplace.' }
& $codex plugin add $pluginId --json | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Codex did not install the plugin.' }
$installed = ((& $codex plugin list --json | Out-String | ConvertFrom-Json).installed | Where-Object pluginId -eq $pluginId | Select-Object -First 1)
if (!$installed -or !$installed.enabled -or $installed.version -ne $settings.version) { throw 'Codex did not enable this plugin version.' }
Write-Output "Installed $pluginId $($settings.version) from $root"
Write-Output 'Mention @提示词优化 in the composer, or select $optimize-prompt.'
