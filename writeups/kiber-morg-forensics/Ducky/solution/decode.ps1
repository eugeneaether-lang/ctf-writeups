param([Parameter(Mandatory = $true)][string]$b64)

$bytes = [Convert]::FromBase64String($b64)
$bytes.Length
[BitConverter]::ToString($bytes)

$decoded = 0..($bytes.Length - 1) | ForEach-Object {
    $mask = 51 + (($_ -band 7) * 11)
    $bytes[$_] -bxor $mask
}
[BitConverter]::ToString([byte[]]$decoded)
[Text.Encoding]::ASCII.GetString([byte[]]$decoded)
