# Windows Server deployment helper. Default is a no-write, no-network plan.
[CmdletBinding()]
param(
    [ValidateSet('Plan','war','ratings')][string]$Mode = 'Plan',
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$Database
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
foreach ($p in @($Python, $Database)) {
    if ($p -notmatch '^[A-Za-z]:[\\/]' -or $p.Contains('"') -or $p -match '[\r\n]') {
        throw 'Use an absolute local path for Python and the existing HK database.'
    }
}
$collector = Join-Path $PSScriptRoot 'public_collector.py'
if ($Mode -eq 'Plan') {
    $powerShell = Join-Path $PSHOME 'powershell.exe'
    $argFormat = '-NoLogo -NoProfile -NonInteractive -File "{0}" -Mode {1} -Python "{2}" -Database "{3}"'
    foreach ($entry in @(
        @{ Name='HK-Public-War-VDSina'; Mode='war'; Schedule='Every 10 minutes' },
        @{ Name='HK-Public-Ratings-VDSina'; Mode='ratings'; Schedule='Daily 13:00 UTC (16:00 Moscow)' }
    )) {
        [pscustomobject]@{
            TaskName = $entry.Name
            Schedule = $entry.Schedule
            Execute = $powerShell
            Arguments = $argFormat -f $PSCommandPath, $entry.Mode, $Python, $Database
            WorkingDirectory = $PSScriptRoot
            MultipleInstances = 'IgnoreNew'
        }
    }
    return
}

foreach ($p in @($Python, $collector, $Database)) {
    if (-not (Test-Path -LiteralPath $p -PathType Leaf)) {
        throw 'Configured Python, collector, and existing database must all exist.'
    }
}
# Task arguments contain paths only. Credential files remain separate and ACL-protected.
$env:HK_PUBLIC_COLLECTOR_DB = $Database
& $Python -IB $collector $Mode
exit $LASTEXITCODE
