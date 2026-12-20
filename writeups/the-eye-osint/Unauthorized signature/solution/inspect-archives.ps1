param([Parameter(Mandatory = $true)][string[]]$ZipPaths)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
function ConvertTo-Base32([byte[]]$Bytes) {
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    $builder = [System.Text.StringBuilder]::new()
    $buffer = 0; $bits = 0
    foreach ($item in $Bytes) {
        $buffer = (($buffer -band 65535) -shl 8) -bor [int]$item
        $bits += 8
        while ($bits -ge 5) {
            [void]$builder.Append($alphabet[($buffer -shr ($bits - 5)) -band 31])
            $bits -= 5
        }
    }
    if ($bits -gt 0) { [void]$builder.Append($alphabet[($buffer -shl (5 - $bits)) -band 31]) }
    return $builder.ToString()
}
function Get-BytesSha256([byte[]]$Bytes) {
    $hasher = [System.Security.Cryptography.SHA256]::Create()
    try { return [Convert]::ToHexString($hasher.ComputeHash($Bytes)).ToLowerInvariant() }
    finally { $hasher.Dispose() }
}
$results = foreach ($filename in $ZipPaths) {
    $resolved = (Resolve-Path -LiteralPath $filename).Path
    $raw = [System.IO.File]::ReadAllBytes($resolved)
    if ($raw.Length -gt 5MB) { throw 'Expected a challenge distribution smaller than 5 MiB' }
    $sha1 = [System.Security.Cryptography.SHA1]::Create()
    try { $cdx = ConvertTo-Base32 $sha1.ComputeHash($raw) } finally { $sha1.Dispose() }
    $zip = [System.IO.Compression.ZipFile]::OpenRead($resolved)
    try {
        $files = @(foreach ($entry in $zip.Entries) {
            if ($entry.FullName -notmatch '(^|/)jqueryFileTree\.(css|js)$') { continue }
            if ($entry.Length -gt 1MB) { throw 'Unexpectedly large source entry' }
            $stream = $entry.Open(); $memory = [System.IO.MemoryStream]::new()
            try { $stream.CopyTo($memory); $bytes = $memory.ToArray() }
            finally { $stream.Dispose(); $memory.Dispose() }
            $lf = [System.Text.Encoding]::UTF8.GetBytes([System.Text.Encoding]::UTF8.GetString($bytes).Replace("`r`n", "`n"))
            [pscustomobject]@{ path = $entry.FullName; bytes = $bytes.Length; sha256 = (Get-BytesSha256 $bytes); lfSha256 = (Get-BytesSha256 $lf) }
        })
    } finally { $zip.Dispose() }
    [pscustomobject]@{ zip = [System.IO.Path]::GetFileName($resolved); bytes = $raw.Length; sha256 = (Get-BytesSha256 $raw); cdxDigest = $cdx; files = $files }
}
$results | ConvertTo-Json -Depth 6
