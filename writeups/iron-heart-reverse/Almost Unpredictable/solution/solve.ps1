#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$chal = Split-Path -Parent $here
$path = Join-Path $chal 'handout\jobcard.ps1'
$text = [System.IO.File]::ReadAllText($path)

$live = $false
$sb = New-Object System.Text.StringBuilder
foreach ($line in ($text -split "`n")) {
    if ($line -match '^\s*\$w4\s*=') { $live = $true; continue }
    if ($live -and $line -match '^\s*\)\s*$') { break }
    if ($live -and $line -match ',@\((\d+),\s*(\d+),\s*(\d+)\)') {
        $min = Get-Random -Minimum 0 -Maximum 101 -SetSeed ([int]$Matches[1])
        $max = Get-Random -Minimum 200 -Maximum 2000000001 -SetSeed ([int]$Matches[2])
        $seed = Get-Random -Minimum 0 -Maximum 2147483647 -SetSeed ([int]$Matches[3])
        $n = Get-Random -Minimum $min -Maximum $max -SetSeed $seed
        [void]$sb.Append([char](($n % 95) + 32))
    }
}

$flag = $sb.ToString()
if ($flag.Length -lt 1) { throw 'live card was not found' }
Write-Output $flag
$known = (Get-Content -LiteralPath (Join-Path $here 'flag.txt') -Raw).Trim()
if ($flag -cne $known) { throw "mismatch: $flag" }
