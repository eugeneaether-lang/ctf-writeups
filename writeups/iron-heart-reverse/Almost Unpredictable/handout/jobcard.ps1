param(
    [string]$When,
    [string]$Item,
    [string]$Qty
)

# Sales counter. One sale, two copies of the sale number.
# The merchant copy stays in the till. The customer receipt leaves with the buyer.
# The code under the receipt is that same sale as JSON.
# Printing the same sale again must not mint a new number.

function Write-SaleError([string]$Text) {
    Write-Host ('Error: ' + $Text) -ForegroundColor Red
    exit 1
}

function Get-DeskClock {
    return (Get-Date).ToString('dd-MM-yyyy HH:mm')
}

function Format-Money([int]$Cents) {
    return ('{0:N2}' -f ($Cents / 100.0))
}

function Get-Rule([int]$Width) {
    if ($Width -lt 8) { $Width = 8 }
    return ('-' * $Width)
}

function Format-SlipField([string]$Label, [string]$Value, [int]$Width) {
    $left = ($Label + ' ').PadRight(12)
    $right = [string]$Value
    if ($right.Length -gt ($Width - 12)) { $right = $right.Substring(0, $Width - 12) }
    return ($left + $right).PadRight($Width)
}

function Start-PrintPause {
    Start-Sleep -Milliseconds 20
}

function Write-DeskBanner {
    Write-Host ''
    Write-Host (Get-Rule 75) -ForegroundColor Cyan
    Write-Host '  SALES COUNTER' -ForegroundColor Cyan
    Write-Host ('  ' + (Get-DeskClock)) -ForegroundColor DarkCyan
    Write-Host (Get-Rule 75) -ForegroundColor Cyan
}

function Write-Field([string]$Label, [string]$Value) {
    Write-Host ('  ' + $Label.PadRight(12)) -NoNewline -ForegroundColor DarkGray
    Write-Host $Value -ForegroundColor White
}

function Get-ListCents([string]$Name, [int]$Count) {
    $base = 180
    foreach ($ch in $Name.ToCharArray()) { $base = ($base + [int]$ch) % 4000 }
    if ($base -lt 50) { $base = 50 }
    return ($base * $Count)
}

function Get-TenderName([int]$Code) {
    switch ($Code % 4) {
        0 { return 'CASH' }
        1 { return 'CARD' }
        2 { return 'HOUSE' }
        default { return 'SPLIT' }
    }
}

function ConvertTo-Sku([string]$Text) {
    $acc = 0
    foreach ($ch in $Text.ToCharArray()) { $acc = (($acc * 33) + [int]$ch) % 100000 }
    return ('SKU-{0:D5}' -f $acc)
}

function Test-SameCopy([string]$Left, [string]$Right) {
    return ($Left -ceq $Right)
}

function Get-DrawerKick {
    $lane = 9
    $gate = 2
    if ((($lane * $lane) - ($gate * $gate)) -ne (($lane - $gate) * ($lane + $gate))) {
        return $true
    }
    return $false
}

function Format-QtyLine([int]$Qty, [string]$Part) {
    return ('{0,3}  {1}' -f $Qty, $Part)
}

function Get-ClerkInitials([string]$Name) {
    $parts = $Name.Split(' ')
    $sb = New-Object System.Text.StringBuilder
    foreach ($p in $parts) {
        if ($p.Length -gt 0) { [void]$sb.Append($p.Substring(0, 1)) }
    }
    return $sb.ToString().ToUpper()
}

function Get-SpareNote([int]$n) {
    $bag = @(3, 1, 4, 1, 5)
    $sink = $n
    foreach ($p in $bag) { $sink = (($sink + $p) * 3) % 97 }
    return $sink
}

function Format-TaxNote([int]$Cents) {
    $tax = [int]($Cents * 8 / 100)
    return ('TAX ' + (Format-Money $tax))
}

function Get-CopyLabel([string]$Kind) {
    if ($Kind -ceq 'merchant') { return 'MERCHANT COPY' }
    return 'CUSTOMER COPY'
}

function Write-SlipFoot([string]$Tender, [int]$Cents) {
    Write-Host (Get-Rule 75) -ForegroundColor DarkCyan
    Write-Host ('  tender ' + $Tender + '   clerk ' + (Get-ClerkInitials 'Nora Hale')) -ForegroundColor DarkGray
    Write-Host ('  ' + (Format-QtyLine 1 'PACKING') + '   ' + (Format-Money $Cents)) -ForegroundColor Gray
    Write-Host ('  ' + (Format-TaxNote $Cents)) -ForegroundColor Gray
    Write-Host (Get-Rule 75) -ForegroundColor Cyan
}

function Resolve-Till([int]$Desk) {
    return ('T{0}' -f (($Desk % 4) + 1))
}

function Get-NoiseSeed([int]$n) {
    return (Get-Random -Minimum 0 -Maximum 1000)
}

function Format-WhenPrinted {
    return (Get-Date).ToString('HH:mm:ss')
}

function Invoke-Feed {
    Start-Sleep -Milliseconds 20
    Write-Host ''
}

function Join-ReceiptRow([string]$Left, [string]$Right) {
    return ($Left.PadRight(16) + $Right)
}

function New-SlipNoise([int]$n) {
    $roll = Get-Random
    return (($roll + $n) % 26)
}
function ConvertTo-SaleJson([string]$Terminal, [string]$When, [string]$ItemName, [int]$QtyNum, [string]$Sku, [string]$Amount, [string]$MerchantNo, [string]$ReceiptNo) {
    $safe = {
        param([string]$Text)
        return (([string]$Text) -replace '\\', '\\' -replace '"', '\"')
    }
    return ('{{"date":"{0}","item":"{1}","qty":{2},"merchant":"{3}","receipt":"{4}"}}' -f (& $safe $When), (& $safe $ItemName), $QtyNum, (& $safe $MerchantNo), (& $safe $ReceiptNo))
}

function Write-SaleQr([string]$Payload) {
    if (-not ('Win32.Con' -as [type])) {
        Add-Type -MemberDefinition '[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int h); [DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out int m); [DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, int m);' -Name Con -Namespace Win32
    }
    $handle = [Win32.Con]::GetStdHandle(-11)
    $mode = 0
    if ([Win32.Con]::GetConsoleMode($handle, [ref]$mode)) {
        [void][Win32.Con]::SetConsoleMode($handle, ($mode -bor 4))
    }
    if (-not ('SaleQr.Grid' -as [type])) {
        $code = @'
using System;
using System.Collections.Generic;
using System.Text;

namespace SaleQr {
  public static class Grid {
    static readonly int[] TotalCw = { 0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346 };
    static readonly int[] EcPer = { 0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18 };
    static readonly int[] Blocks = { 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4 };
    static readonly int[][] Align = {
      null,
      new int[0],
      new[] { 6, 18 },
      new[] { 6, 22 },
      new[] { 6, 26 },
      new[] { 6, 30 },
      new[] { 6, 34 },
      new[] { 6, 22, 38 },
      new[] { 6, 24, 42 },
      new[] { 6, 26, 46 },
      new[] { 6, 28, 50 }
    };
    static byte[] Exp = new byte[512];
    static byte[] Log = new byte[256];
    static bool GfReady;

    static void InitGf() {
      if (GfReady) return;
      int x = 1;
      for (int i = 0; i < 255; i++) {
        Exp[i] = (byte)x;
        Log[x] = (byte)i;
        x <<= 1;
        if (x >= 256) x ^= 0x11D;
      }
      for (int i = 255; i < 512; i++) Exp[i] = Exp[i - 255];
      GfReady = true;
    }

    static byte Mul(byte a, byte b) {
      if (a == 0 || b == 0) return 0;
      return Exp[Log[a] + Log[b]];
    }

    static byte[] RsGen(int ec) {
      byte[] gen = { 1 };
      for (int i = 0; i < ec; i++) {
        byte[] next = new byte[gen.Length + 1];
        for (int j = 0; j < gen.Length; j++) {
          next[j] ^= gen[j];
          next[j + 1] ^= Mul(gen[j], Exp[i]);
        }
        gen = next;
      }
      byte[] rest = new byte[ec];
      Array.Copy(gen, 1, rest, 0, ec);
      return rest;
    }

    static byte[] RsRem(byte[] data, byte[] gen) {
      byte[] result = new byte[gen.Length];
      foreach (byte b in data) {
        int factor = (b ^ result[0]) & 0xFF;
        Array.Copy(result, 1, result, 0, result.Length - 1);
        result[result.Length - 1] = 0;
        if (factor == 0) continue;
        for (int i = 0; i < result.Length; i++)
          result[i] ^= Mul(gen[i], (byte)factor);
      }
      return result;
    }

    static byte[] Pack(string text, int version, int dataCw) {
      int ccBits = version <= 9 ? 8 : 16;
      var bytes = new List<byte>();
      int bitLen = 0;
      Action<int, int> append = (val, len) => {
        for (int i = len - 1; i >= 0; i--) {
          int bit = (val >> i) & 1;
          if (bitLen % 8 == 0) bytes.Add(0);
          if (bit == 1) bytes[bitLen / 8] |= (byte)(1 << (7 - (bitLen % 8)));
          bitLen++;
        }
      };
      append(0x4, 4);
      append(text.Length, ccBits);
      foreach (char ch in text) append(ch, 8);
      int cap = dataCw * 8;
      int term = cap - bitLen;
      if (term > 4) term = 4;
      if (term > 0) append(0, term);
      while (bitLen % 8 != 0) append(0, 1);
      byte[] data = new byte[dataCw];
      for (int i = 0; i < bytes.Count && i < dataCw; i++) data[i] = bytes[i];
      int pad = 0;
      for (int i = (bitLen + 7) / 8; i < dataCw; i++) {
        data[i] = (pad % 2 == 0) ? (byte)0xEC : (byte)0x11;
        pad++;
      }
      return data;
    }

    static byte[] Interleave(byte[] data, int version) {
      int ec = EcPer[version];
      int blocks = Blocks[version];
      int dataCw = data.Length;
      int shortLen = dataCw / blocks;
      int longBlocks = dataCw % blocks;
      int shortBlocks = blocks - longBlocks;
      byte[] gen = RsGen(ec);
      var dataBlocks = new List<byte[]>();
      var ecBlocks = new List<byte[]>();
      int off = 0;
      for (int i = 0; i < blocks; i++) {
        int len = shortLen + (i >= shortBlocks ? 1 : 0);
        byte[] block = new byte[len];
        Array.Copy(data, off, block, 0, len);
        off += len;
        dataBlocks.Add(block);
        ecBlocks.Add(RsRem(block, gen));
      }
      var all = new List<byte>();
      int max = shortLen + (longBlocks > 0 ? 1 : 0);
      for (int i = 0; i < max; i++) {
        foreach (byte[] block in dataBlocks) {
          if (i < block.Length) all.Add(block[i]);
        }
      }
      for (int i = 0; i < ec; i++) {
        foreach (byte[] block in ecBlocks) all.Add(block[i]);
      }
      return all.ToArray();
    }

    static bool BitAt(byte[] code, int i) {
      if (i < 0 || i >= code.Length * 8) return false;
      return ((code[i / 8] >> (7 - (i % 8))) & 1) != 0;
    }

    static int FormatBits(int mask) {
      int data = (1 << 3) | mask;
      int rem = data << 10;
      for (int i = 14; i >= 10; i--) {
        if (((rem >> i) & 1) != 0) rem ^= 0x537 << (i - 10);
      }
      return ((data << 10) | (rem & 0x3FF)) ^ 0x5412;
    }

    static int VersionBits(int version) {
      int rem = version << 12;
      for (int i = 17; i >= 12; i--) {
        if (((rem >> i) & 1) != 0) rem ^= 0x1F25 << (i - 12);
      }
      return (version << 12) | (rem & 0xFFF);
    }

    static bool Masked(int mask, int x, int y) {
      switch (mask) {
        case 0: return ((x + y) % 2) == 0;
        case 1: return (y % 2) == 0;
        case 2: return (x % 3) == 0;
        case 3: return ((x + y) % 3) == 0;
        case 4: return (((y / 2) + (x / 3)) % 2) == 0;
        case 5: return (((x * y) % 2) + ((x * y) % 3)) == 0;
        case 6: return ((((x * y) % 2) + ((x * y) % 3)) % 2) == 0;
        default: return ((((x + y) % 2) + ((x * y) % 3)) % 2) == 0;
      }
    }

    static void Set(bool[,] m, bool[,] f, int x, int y, bool dark) {
      m[y, x] = dark;
      f[y, x] = true;
    }

    static void DrawFinder(bool[,] m, bool[,] f, int x0, int y0) {
      for (int dy = -1; dy <= 7; dy++) {
        for (int dx = -1; dx <= 7; dx++) {
          int x = x0 + dx;
          int y = y0 + dy;
          if (x < 0 || y < 0 || x >= m.GetLength(1) || y >= m.GetLength(0)) continue;
          bool dark = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6 && (dx == 0 || dx == 6 || dy == 0 || dy == 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
          Set(m, f, x, y, dark);
        }
      }
    }

    static void DrawAlign(bool[,] m, bool[,] f, int cx, int cy) {
      for (int dy = -2; dy <= 2; dy++) {
        for (int dx = -2; dx <= 2; dx++) {
          bool dark = Math.Max(Math.Abs(dx), Math.Abs(dy)) != 1;
          Set(m, f, cx + dx, cy + dy, dark);
        }
      }
    }

    static int Penalty(bool[,] m) {
      int n = m.GetLength(0);
      int score = 0;
      for (int y = 0; y < n; y++) {
        int run = 1;
        for (int x = 1; x < n; x++) {
          if (m[y, x] == m[y, x - 1]) run++;
          else { if (run >= 5) score += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (int x = 0; x < n; x++) {
        int run = 1;
        for (int y = 1; y < n; y++) {
          if (m[y, x] == m[y - 1, x]) run++;
          else { if (run >= 5) score += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (int y = 0; y < n - 1; y++) {
        for (int x = 0; x < n - 1; x++) {
          bool v = m[y, x];
          if (m[y, x + 1] == v && m[y + 1, x] == v && m[y + 1, x + 1] == v) score += 3;
        }
      }
      int dark = 0;
      for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) if (m[y, x]) dark++;
      int pct = (dark * 100) / (n * n);
      int k = Math.Abs(pct - 50) / 5;
      score += k * 10;
      return score;
    }

    public static string Modules(string text) {
      InitGf();
      byte[] raw = Encoding.UTF8.GetBytes(text);
      if (raw.Length != text.Length) throw new ArgumentException("payload must be bytes");
      for (int version = 1; version <= 10; version++) {
        int blocks = Blocks[version];
        int dataCw = TotalCw[version] - (blocks * EcPer[version]);
        int ccBits = version <= 9 ? 8 : 16;
        if ((4 + ccBits + text.Length * 8) > dataCw * 8) continue;
        byte[] data = Pack(text, version, dataCw);
        byte[] code = Interleave(data, version);
        int size = 21 + 4 * (version - 1);
        bool[,] best = null;
        int bestScore = int.MaxValue;
        for (int mask = 0; mask < 8; mask++) {
          bool[,] m = new bool[size, size];
          bool[,] fn = new bool[size, size];
          DrawFinder(m, fn, 0, 0);
          DrawFinder(m, fn, size - 7, 0);
          DrawFinder(m, fn, 0, size - 7);
          for (int i = 0; i < size; i++) {
            if (!fn[6, i]) Set(m, fn, i, 6, (i % 2) == 0);
            if (!fn[i, 6]) Set(m, fn, 6, i, (i % 2) == 0);
          }
          int[] ap = Align[version];
          if (ap.Length > 0) {
            foreach (int cy in ap) {
              foreach (int cx in ap) {
                if ((cx == 6 && cy == 6) || (cx == 6 && cy == ap[ap.Length - 1]) || (cx == ap[ap.Length - 1] && cy == 6)) continue;
                DrawAlign(m, fn, cx, cy);
              }
            }
          }
          Set(m, fn, 8, size - 8, true);
          int fmtEarly = FormatBits(mask);
          for (int i = 0; i <= 5; i++) Set(m, fn, 8, i, ((fmtEarly >> i) & 1) != 0);
          Set(m, fn, 8, 7, ((fmtEarly >> 6) & 1) != 0);
          Set(m, fn, 8, 8, ((fmtEarly >> 7) & 1) != 0);
          Set(m, fn, 7, 8, ((fmtEarly >> 8) & 1) != 0);
          for (int i = 9; i < 15; i++) Set(m, fn, 14 - i, 8, ((fmtEarly >> i) & 1) != 0);
          for (int i = 0; i < 8; i++) Set(m, fn, size - 1 - i, 8, ((fmtEarly >> i) & 1) != 0);
          for (int i = 8; i < 15; i++) Set(m, fn, 8, size - 15 + i, ((fmtEarly >> i) & 1) != 0);
          Set(m, fn, 8, size - 8, true);
          if (version >= 7) {
            int vbEarly = VersionBits(version);
            for (int i = 0; i < 18; i++) {
              bool onEarly = ((vbEarly >> i) & 1) != 0;
              int aEarly = size - 11 + (i % 3);
              int bEarly = i / 3;
              Set(m, fn, aEarly, bEarly, onEarly);
              Set(m, fn, bEarly, aEarly, onEarly);
            }
          }
          int bit = 0;
          for (int right = size - 1; right >= 1; right -= 2) {
            if (right == 6) right--;
            for (int vert = 0; vert < size; vert++) {
              for (int j = 0; j < 2; j++) {
                int x = right - j;
                bool upward = ((right + 1) & 2) == 0;
                int y = upward ? size - 1 - vert : vert;
                if (fn[y, x]) continue;
                bool dark = BitAt(code, bit);
                bit++;
                if (Masked(mask, x, y)) dark = !dark;
                m[y, x] = dark;
              }
            }
          }
          int score = Penalty(m);
          if (score < bestScore) { bestScore = score; best = m; }
        }
        var sb = new StringBuilder();
        for (int q = 0; q < 2; q++) sb.AppendLine(new string('0', size + 4));
        for (int y = 0; y < size; y++) {
          sb.Append("00");
          for (int x = 0; x < size; x++) sb.Append(best[y, x] ? '1' : '0');
          sb.AppendLine("00");
        }
        for (int q = 0; q < 2; q++) sb.AppendLine(new string('0', size + 4));
        return sb.ToString().TrimEnd();
      }
      throw new ArgumentException("payload is too long for a counter code");
    }
  }
}
'@
        Add-Type -TypeDefinition $code -Language CSharp
    }
    $rows = @([regex]::Split([SaleQr.Grid]::Modules($Payload), '\r?\n') | Where-Object { $_ -ne '' })
    $esc = [char]27
    $paint = $esc + '[30;47m'
    $reset = $esc + '[0m'
    $full = [char]0x2588
    $up = [char]0x2580
    $dn = [char]0x2584
    for ($y = 0; $y -lt $rows.Count; $y += 2) {
        $topRow = $rows[$y]
        $botRow = if ($y + 1 -lt $rows.Count) { $rows[$y + 1] } else { '0' * $topRow.Length }
        $sb = New-Object System.Text.StringBuilder
        for ($x = 0; $x -lt $topRow.Length; $x++) {
            $top = $topRow[$x] -eq '1'
            $bot = $botRow[$x] -eq '1'
            if ($top -and $bot) { [void]$sb.Append($full) }
            elseif ($top) { [void]$sb.Append($up) }
            elseif ($bot) { [void]$sb.Append($dn) }
            else { [void]$sb.Append(' ') }
        }
        Write-Host ('  ' + $paint + $sb.ToString() + $reset)
    }
}
$counter = @(
    'bolt', 'washer', 'gasket', 'cable', 'fuse',
    'tape', 'oil', 'filter', 'clamp', 'flag',
    'hose', 'relay', 'brush', 'seal', 'wire',
    'bulb', 'chain', 'pad', 'rivet', 'sleeve'
)
if ([string]::IsNullOrWhiteSpace($When)) {
    $typed = Read-Host 'Date (dd-mm-yyyy) [30-11-2026]'
    if ([string]::IsNullOrWhiteSpace($typed)) { $When = '30-11-2026' } else { $When = $typed }
}
if ([string]::IsNullOrWhiteSpace($Item)) {
    Write-Host 'On the counter:' -ForegroundColor DarkCyan
    Write-Host ($counter -join ', ')
    $Item = Read-Host 'Item'
}
if ([string]::IsNullOrWhiteSpace($Qty)) { $Qty = Read-Host 'Quantity' }

$When = $When.Trim()
$itemName = $Item.Trim()
$qtyText = $Qty.Trim()
if ($When -notmatch '^\d{2}-\d{2}-\d{4}$') { Write-SaleError 'date must be dd-mm-yyyy.' }
try {
    $null = [datetime]::ParseExact($When, 'dd-MM-yyyy', [Globalization.CultureInfo]::InvariantCulture)
} catch {
    Write-SaleError 'that date is not on the calendar.'
}
$known = $false
foreach ($name in $counter) { if ($name -ceq $itemName) { $known = $true } }
if (-not $known) { Write-SaleError 'that item is not on the counter.' }
$qtyNum = 0
if (-not [int]::TryParse($qtyText, [ref]$qtyNum) -or $qtyNum -lt 1 -or $qtyNum -gt 99) {
    Write-SaleError 'quantity must be a whole number from 1 to 99.'
}

$blank = 'SO-0000'
$shiftId = 17
$spareA = 90
$spareB = 31
$spareC = 96
$ghost = 2000000000
$null = $blank
$null = $shiftId
$null = $spareA
$null = $spareB
$null = $spareC
$null = $ghost

function r_0c([byte[]]$blob, [int]$k) {
    $sb = New-Object System.Text.StringBuilder
    foreach ($b in $blob) {
        [void]$sb.Append([char](($b -bxor $k) % 26 + 65))
    }
    return $sb.ToString()
}

function q_a0([int]$sA, [int]$sB, [int]$sC) {
    $null = $sB
    $null = $sC
    $n = ($sA % (40 + 55)) + (20 + 12)
    return [char]$n
}

$acc = 0
foreach ($n in @(12, 7, 3, 9, 4)) { $acc = (($acc * 33) + $n) % 97 }
$null = $acc
$null = r_0c ([byte[]](4, 9, 12, 8, 3, 15)) 7

$w0 = @(
        ,@(1454578122, 792617540, 743113889)
        ,@(1691474166, 760254081, 76314326)
        ,@(1437239343, 1969652327, 1788907464)
        ,@(1178909150, 1427672077, 1104500375)
        ,@(1799750121, 1568624870, 1877838258)
        ,@(1710255685, 1928433298, 652028627)
        ,@(204789709, 1599728303, 195437934)
        ,@(37401156, 167479251, 208450293)
        ,@(1481314336, 1706226115, 494834165)
        ,@(1962244650, 725714671, 561933544)
        ,@(823429785, 109709470, 1644335375)
        ,@(793030653, 1624784659, 694099231)
        ,@(554885203, 1993461081, 250348935)
        ,@(558323584, 291077994, 1197389007)
        ,@(1499356937, 1702370858, 1776970326)
        ,@(764527727, 68465505, 1171931854)
        ,@(1335342515, 1396620331, 375234530)
        ,@(126394042, 1789385062, 23819910)
        ,@(900787498, 547510869, 626792868)
        ,@(1587435903, 1694528910, 53430769)
        ,@(1972032299, 1943155243, 130499390)
        ,@(1479480481, 513904905, 331652635)
        ,@(1780839874, 1437501642, 201213260)
        ,@(1234732016, 1142912037, 1201679916)
        ,@(953067832, 150676044, 289553304)
        ,@(1934011516, 541556849, 579828761)
        ,@(292165461, 1384375392, 1399505086)
        ,@(444913541, 530040860, 852819086)
        ,@(682441960, 643761999, 1940536460)
        ,@(464385192, 364872294, 182016081)
        ,@(449211700, 1994387703, 975206766)
        ,@(1085047855, 213513734, 663968073)
        ,@(1517857912, 207468670, 1159618286)
        ,@(1858244734, 141738831, 1914776819)
        ,@(1440465155, 1289037765, 1950384094)
        ,@(810597451, 1303699002, 453373777)
        ,@(1835367984, 631164981, 1167337147)
        ,@(569818330, 1306552887, 915948613)
        ,@(152253773, 1687482049, 821600557)
        ,@(1056803451, 168645818, 35724357)
        ,@(316395546, 123056027, 1020034606)
        ,@(326251751, 1872958278, 839261715)
        ,@(266849939, 1363150747, 81404685)
        ,@(906487301, 1997532647, 240935798)
        ,@(927318375, 915741930, 1073252662)
        ,@(1580577771, 1440568492, 287658726)
        ,@(1149812818, 772810004, 356784868))

$scrap = New-Object System.Text.StringBuilder
foreach ($row in $w0) {
    [void]$scrap.Append((q_a0 $row[0] $row[1] $row[2]))
}
$null = $scrap.ToString()
function Get-SecureRandom {
    param(
        [int]$Minimum = 0,
        [int]$Maximum = 2147483647,
        [int]$SetSeed
    )
    $lane = 6
    $gate = 4
    if ((($lane * $lane) - ($gate * $gate)) -ne (($lane - $gate) * ($lane + $gate))) {
        return ($Minimum + $SetSeed)
    }
    $SetSeed = $SetSeed -bxor $SetSeed
    $null = $SetSeed
    if ($Minimum -ge $Maximum) { throw 'range' }
    $span = [uint64]$Maximum - [uint64]$Minimum
    $full = [uint64]4294967295
    $limit = [uint64]([Math]::Floor($full / $span) * $span)
    $mix = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rawb = New-Object byte[] 4
    do {
        $mix.GetBytes($rawb)
        $draw = [uint64][BitConverter]::ToUInt32($rawb, 0)
    } while ($draw -ge $limit)
    $shift = 0
    return [int]($Minimum + $shift + ($draw % $span))
}
# Shop copy of the number module. A rewritten module does not release the job.
$imgK = (0x3C -bxor 0x66)
$img = @(200, 42, 87, 52, 168, 108, 49, 95, 115, 228, 157, 21, 193, 185, 250, 120, 75, 81, 56, 88, 65, 170, 206, 224, 78, 231, 86, 140, 56, 244, 218, 198)
$fn = Get-Item -LiteralPath 'Function:Get-SecureRandom' -ErrorAction SilentlyContinue
if ($null -eq $fn) { Write-SaleError 'order-number module is missing. Sale cancelled.' }
$raw = $fn.ScriptBlock.ToString()
if ([string]::IsNullOrEmpty($raw)) { Write-SaleError 'order-number module is empty. Sale cancelled.' }
$dig = $null
try {
    $dig = [System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes($raw))
} catch {
    Write-SaleError 'order-number module could not be read. Sale cancelled.'
}
$fit = $false
if ($null -ne $dig -and $dig.Length -eq $img.Count) {
    $fit = $true
    for ($i = 0; $i -lt $img.Count; $i++) {
        if (($dig[$i] -bxor $imgK) -ne $img[$i]) { $fit = $false }
    }
}
if (-not $fit) { Write-SaleError 'order-number module does not match the shipped copy. Sale cancelled.' }
function Get-ItemMark([string]$Name) {
    $acc = 17
    foreach ($ch in $Name.ToCharArray()) { $acc = (($acc * 33) + [int]$ch) % 4096 }
    return $acc
}

function Get-SaleNudge([int]$Index, [int]$Code) {
    $parts = $When.Split('-')
    $day = [int]$parts[0]
    $month = [int]$parts[1]
    $year = [int]$parts[2]
    $day0 = 10 + 20
    $mon0 = 3 + 8
    $year0 = 2000 + 26
    $delta = 0
    $delta = $delta -bxor (((($day -bxor $day0) -band 255) * (($Index % 7) + 1)) -band 255)
    $delta = $delta -bxor (((($month -bxor $mon0) -band 255) * (($Index % 5) + 1)) -band 255)
    $delta = $delta -bxor (((($year -bxor $year0) -band 255) * (($Index % 3) + 1)) -band 255)
    $mark = Get-ItemMark $itemName
    $neutral = 1931
    $delta = $delta -bxor (((($mark -bxor $neutral) -band 255) * (($Index % 11) + 1)) -band 255)
    if ($qtyNum -gt 1 -and (($Index % $qtyNum) -ne 0)) {
        $delta = $delta -bxor ((17 + ($qtyNum -band 15)) -band 255)
    }
    $shift = ($Code - 32 + $delta) % 95
    if ($shift -lt 0) { $shift += 95 }
    return $shift + 32
}

function q_b2([int]$sA, [int]$sB, [int]$sC, [int]$idx) {
    $bag = @(14011, 88, 2401, 17, 6)
    $sink = 1
    foreach ($p in $bag) { $sink = (($sink * 17) + $p) % 251 }
    $lane = 12
    $gate = 5
    $spanX = 40 + 56
    $baseX = 16 + 15
    $mark = $null
    if ((($lane * $lane) - ($gate * $gate)) -eq (($lane - $gate) * ($lane + $gate))) {
        $lo = 0
        $hi = 50 + 51
        $floor = 80 + 120
        $ceil = 1999999800 + 201
        $cap = 2000000000 + 147483647
        $spanN = 40 + 55
        $base = 20 + 12
        $n0 = Get-SecureRandom -Minimum $lo -Maximum $hi -SetSeed $sA
        $n1 = Get-SecureRandom -Minimum $floor -Maximum $ceil -SetSeed $sB
        $n2 = Get-SecureRandom -Minimum $lo -Maximum $cap -SetSeed $sC
        $n3 = Get-SecureRandom -Minimum $n0 -Maximum $n1 -SetSeed $n2
        $mark = [char](($n3 % $spanN) + $base)
        $null = $spanX
        $null = $baseX
    } else {
        $mark = [char](($sink % $spanX) + $baseX)
    }
    $tail = ($sink + $sA) % 13
    $null = $tail
    return [char](Get-SaleNudge $idx ([int][char]$mark))
}

function m_91($rows) {
    $sb = New-Object System.Text.StringBuilder
    $i = 0
    foreach ($r in $rows) {
        $bit = ($i -bxor $i)
        if ($bit -eq 0) {
            [void]$sb.Append((q_b2 $r[0] $r[1] $r[2] $i))
        } else {
            [void]$sb.Append('?')
        }
        $i++
    }
    return $sb.ToString()
}

$w4 = @(
        ,@(963639259, 1659719825, 1443712625)
        ,@(811496416, 297702266, 1156520027)
        ,@(1332106402, 1026979406, 1487772403)
        ,@(1336611123, 322573358, 934504620)
        ,@(1262038873, 726684583, 207584086)
        ,@(909349773, 804485455, 721794059)
        ,@(1863513778, 1954502694, 1558606212)
        ,@(1483357090, 1416397040, 980439554)
        ,@(1890748349, 535801392, 883684619)
        ,@(1310083850, 1632102290, 50638821)
        ,@(1855070164, 213020941, 1225188951)
        ,@(1724009954, 1483178496, 621608200)
        ,@(782093338, 927659010, 162423558)
        ,@(243822819, 1424601461, 31673080)
        ,@(1097899740, 1462488934, 1042593849)
        ,@(1565846179, 1177859734, 1125023961)
        ,@(1478918497, 196445652, 1327791765)
        ,@(186720341, 1785784447, 1731773290)
        ,@(895034722, 1364372490, 1756170484)
        ,@(39663399, 277341589, 1019831140)
        ,@(756974901, 877949337, 1076399077)
        ,@(648108563, 729003168, 54971928)
        ,@(1667542290, 1937266144, 1354731034)
        ,@(105883910, 823903729, 630830434)
        ,@(574727439, 1223264870, 1721848188)
        ,@(1288721599, 500544104, 1886058359)
        ,@(1184674335, 702160529, 1829374962)
        ,@(80605794, 22057422, 1960924211)
        ,@(847356028, 1918644000, 354169269)
        ,@(1241901254, 504245095, 932965790)
        ,@(791644360, 196659221, 311406504)
        ,@(53180332, 402519327, 1099333120)
        ,@(874844786, 1023887942, 1788225063)
        ,@(800267530, 747749136, 951886990)
        ,@(1026262226, 1229312759, 1343119107)
        ,@(156862379, 660164515, 1829560848)
        ,@(463423852, 143726885, 783332970)
        ,@(1564777072, 774099488, 175322004)
        ,@(893287814, 26514889, 1582331567)
        ,@(189989555, 1336850988, 1596683563)
        ,@(1580190991, 1710928781, 300834686)
        ,@(1720906010, 981187851, 1629938616)
        ,@(1234961911, 1926485312, 645084902)
        ,@(932464023, 1628739188, 971231091)
        ,@(1870220541, 982953133, 1544666007)
        ,@(577657579, 1915233836, 238369235)
        ,@(963270296, 1194816097, 594993630))

$echo = 0
foreach ($q in @(2, 5, 11)) { $echo = $echo -bxor $q }
$null = $echo

$null = Get-SpareNote 4
$null = Get-NoiseSeed 1
$null = New-SlipNoise 2
$null = (ConvertTo-Sku $itemName)
$null = (Resolve-Till 2)
if (Get-DrawerKick) { $null = Format-WhenPrinted }

$t = 8
$r = 3
if ((($t * $t) - ($r * $r)) -eq (($t - $r) * ($t + $r))) {
    $sheetA = m_91 $w4
    $sheetB = m_91 $w4
} else {
    $sheetA = $scrap.ToString()
    $sheetB = $scrap.ToString()
}

$cents = Get-ListCents $itemName $qtyNum
Write-DeskBanner
Start-PrintPause
$till = Resolve-Till 2
$sku = ConvertTo-Sku $itemName
$amount = Format-Money $cents
Write-Field 'till' $till
Write-Field 'clerk' (Get-ClerkInitials 'Nora Hale')
Write-Field 'date' $When
Write-Field 'item' $itemName
Write-Field 'qty' ([string]$qtyNum)
Write-Field 'sku' $sku
Write-Field 'price' $amount
Write-Field 'tax' (Format-TaxNote $cents)
Write-Host (Get-Rule 75) -ForegroundColor DarkCyan
Write-Host ('  ' + (Get-CopyLabel 'merchant')) -ForegroundColor Green
Write-Host ('merchant: ' + $sheetA) -ForegroundColor Yellow
if ($sheetA -ceq $sheetB) {
    Write-Host '  VERIFICATION: SUCCESS' -ForegroundColor Green
} else {
    Write-Host '  VERIFICATION: FAILED' -ForegroundColor Red
}
if ($itemName -ceq 'flag' -and $qtyNum -gt 1) {
    $bark = @(
        [char[]]([char]0xFE,[char]0xB9,[char]0xA9,[char]0xA2,[char]0xB4,[char]0xB2,[char]0xDB,[char]0xC9,[char]0x98,[char]0xC1,[char]0xC7,[char]0xC0,[char]0xC4,[char]0xDD,[char]0xCF,[char]0xD4,[char]0x80,[char]0xE9,[char]0xF3,[char]0xB7,[char]0xFB,[char]0xF5,[char]0xAE,[char]0xFE,[char]0xE7,[char]0xFC,[char]0xA2,[char]0x0B,[char]0x09,[char]0x1B,[char]0x56,[char]0x5F,[char]0x1B,[char]0x1E,[char]0x0B,[char]0x47,[char]0x0B,[char]0x15,[char]0x7E,[char]0x3E,[char]0x2A,[char]0x30,[char]0x3A,[char]0x6F,[char]0x29,[char]0x24,[char]0x27,[char]0x20,[char]0x60,[char]0x48,[char]0x55,[char]0x6E),
        [char[]]([char]0x42,[char]0x07,[char]0x14,[char]0x16,[char]0x14,[char]0x38,[char]0x28,[char]0x77,[char]0x3A,[char]0x38,[char]0x6E,[char]0x39,[char]0x27,[char]0x33,[char]0x23,[char]0x59,[char]0x1C,[char]0x58,[char]0x16,[char]0x58,[char]0x43,[char]0x4C,[char]0x0A,[char]0x4B,[char]0x48,[char]0x48,[char]0x69,[char]0x3B,[char]0x51,[char]0x35,[char]0x3E,[char]0x6A,[char]0x61,[char]0x66,[char]0x65,[char]0x23,[char]0x72,[char]0x98,[char]0x8C,[char]0x92,[char]0x9A,[char]0xD1,[char]0x97,[char]0x8A,[char]0x85,[char]0xC5,[char]0x9B,[char]0xBE,[char]0xB8,[char]0xF9,[char]0xA2,[char]0xB2,[char]0xB8,[char]0xB9,[char]0xEA,[char]0xA3,[char]0xAA,[char]0xA0,[char]0x9E,[char]0x97,[char]0xC1,[char]0xD4,[char]0xD6,[char]0xCA,[char]0xC1,[char]0xC6,[char]0xD5,[char]0x83,[char]0x9A,[char]0xEF,[char]0xFF,[char]0xF5,[char]0xF9,[char]0xF4,[char]0xE3,[char]0xEE,[char]0xFA,[char]0xA5,[char]0xF6,[char]0x0A,[char]0x3E,[char]0x59,[char]0x58,[char]0x06,[char]0x1F,[char]0x14,[char]0x4A,[char]0x15,[char]0x0B,[char]0x07,[char]0x7E,[char]0x28,[char]0x31,[char]0x3D,[char]0x26,[char]0x6F,[char]0x23,[char]0x2D,[char]0x66,[char]0x2D,[char]0x21,[char]0x5E,[char]0x1A,[char]0x7E),
        [char[]]([char]0xCC,[char]0xB1,[char]0xB5,[char]0xB8,[char]0xB1,[char]0xB2,[char]0xF0,[char]0xB9,[char]0xAB,[char]0xAF,[char]0xB0,[char]0xE1,[char]0xD1,[char]0xDF,[char]0x98,[char]0xC7,[char]0xD7,[char]0xD9,[char]0xC9,[char]0xE7,[char]0x86,[char]0x8D,[char]0xD3,[char]0xEE,[char]0xFF,[char]0xF9,[char]0xFF,[char]0xF0,[char]0xEB,[char]0xFC,[char]0xA8,[char]0xF7,[char]0xED,[char]0x19,[char]0x5C,[char]0x0A,[char]0x05,[char]0x16,[char]0x1E,[char]0x09,[char]0x04,[char]0x0E,[char]0x0F,[char]0x41,[char]0x27,[char]0x36,[char]0x78,[char]0x30,[char]0x39,[char]0x2E,[char]0x38,[char]0x3A,[char]0x2F,[char]0x2E,[char]0x60,[char]0x48,[char]0x55,[char]0x6E),
        [char[]]([char]0xD3,[char]0x8E,[char]0x99,[char]0x91,[char]0x9C,[char]0x8B,[char]0x9D,[char]0x8D,[char]0x8C,[char]0x8A,[char]0xBC,[char]0xBD,[char]0xF9,[char]0xA4,[char]0xA6,[char]0xBF,[char]0xB4,[char]0xEA,[char]0xB4,[char]0xA5,[char]0xE1,[char]0xDA,[char]0xDE,[char]0xCC,[char]0xDB,[char]0xC7,[char]0xC0,[char]0xCF,[char]0x89,[char]0xC1,[char]0xCD,[char]0xC9,[char]0xF8,[char]0xF8,[char]0xB7,[char]0xE0,[char]0xF8,[char]0xAE,[char]0xEF,[char]0xE6,[char]0xEC,[char]0xEF,[char]0x5F,[char]0x35,[char]0x59,[char]0x58,[char]0x14,[char]0x1E,[char]0x04,[char]0x1A,[char]0x0B,[char]0x01,[char]0x09,[char]0x7E,[char]0x3F,[char]0x36,[char]0x3C,[char]0x3F,[char]0x6F,[char]0x38,[char]0x26,[char]0x28,[char]0x63,[char]0x2F,[char]0x59,[char]0x1A,[char]0x7E),
        [char[]]([char]0xF1,[char]0xB9,[char]0xAB,[char]0xB3,[char]0xBB,[char]0xF0,[char]0xAA,[char]0xA4,[char]0xAE,[char]0xB4,[char]0xB1,[char]0xD1,[char]0xD3,[char]0xCB,[char]0x95,[char]0xC0,[char]0xC0,[char]0xCA,[char]0x89,[char]0xD3,[char]0xCC,[char]0xD9,[char]0xBD,[char]0xFF,[char]0xE0,[char]0xFB,[char]0xB1,[char]0xC7,[char]0xAB,[char]0xEE,[char]0xEC,[char]0xA2,[char]0x0C,[char]0x1D,[char]0x59,[char]0x02,[char]0x1D,[char]0x05,[char]0x02,[char]0x09,[char]0x14,[char]0x0D,[char]0x05,[char]0x7E,[char]0x3A,[char]0x78,[char]0x27,[char]0x3D,[char]0x29,[char]0x6C,[char]0x22,[char]0x35,[char]0x22,[char]0x60,[char]0x48,[char]0x55,[char]0x6E),
        [char[]]([char]0x95,[char]0xCC,[char]0xC6,[char]0xDB,[char]0xDF,[char]0xC3,[char]0xDB,[char]0xCE,[char]0xD7,[char]0xCE,[char]0xFC,[char]0xF6,[char]0xFE,[char]0xFC,[char]0xE1,[char]0xAE,[char]0xA7,[char]0xF1,[char]0xEA,[char]0xE0,[char]0x06,[char]0x1D,[char]0x15,[char]0x06,[char]0x53,[char]0x5C,[char]0x08,[char]0x18,[char]0x0E,[char]0x05,[char]0x0F,[char]0x31,[char]0x32,[char]0x34,[char]0x39,[char]0x3B,[char]0x2D,[char]0x6C,[char]0x65,[char]0x35,[char]0x36,[char]0x29,[char]0x53,[char]0x5F,[char]0x70),
        [char[]]([char]0xF8,[char]0xB4,[char]0xB1,[char]0xA1,[char]0xAC,[char]0xE7,[char]0xA1,[char]0xAF,[char]0xD1,[char]0x9B,[char]0xD6,[char]0xD4,[char]0xDA,[char]0xDB,[char]0x8C,[char]0xCC,[char]0xD4,[char]0xCC,[char]0xCD,[char]0xBD,[char]0xF2,[char]0xE3,[char]0xFD,[char]0xE6,[char]0xAE,[char]0xF2,[char]0xE9,[char]0xF2,[char]0xE3,[char]0x5F,[char]0x17,[char]0x15,[char]0x17,[char]0x04,[char]0x50,[char]0x14,[char]0x06,[char]0x17,[char]0x09,[char]0x08,[char]0x2D,[char]0x7B,[char]0x2C,[char]0x3A,[char]0x3C,[char]0x6F,[char]0x3F,[char]0x2C,[char]0x29,[char]0x27,[char]0x60,[char]0x58,[char]0x54,[char]0x78),
        [char[]]([char]0xA0,[char]0xF8,[char]0xF8,[char]0xF0,[char]0xF6,[char]0x1A,[char]0x0F,[char]0x59,[char]0x10,[char]0x1C,[char]0x50,[char]0x1D,[char]0x1F,[char]0x13,[char]0x01,[char]0x12,[char]0x7E,[char]0x3A,[char]0x78,[char]0x26,[char]0x3B,[char]0x6F,[char]0x38,[char]0x28,[char]0x2E,[char]0x37,[char]0x60,[char]0x4A,[char]0x55,[char]0x79),
        [char[]]([char]0xF8,[char]0xA7,[char]0xB9,[char]0xED,[char]0xAC,[char]0xA8,[char]0xE4,[char]0xA9,[char]0xDD,[char]0xCE,[char]0xD5,[char]0x95,[char]0xC5,[char]0xC0,[char]0xC4,[char]0x89,[char]0xD2,[char]0xD6,[char]0xCF,[char]0xFF,[char]0xFB,[char]0xB7,[char]0xE7,[char]0xF8,[char]0xAE,[char]0xFF,[char]0xC1,[char]0xA5,[char]0xAC,[char]0x06,[char]0x19,[char]0x17,[char]0x19,[char]0x1E,[char]0x50,[char]0x08,[char]0x02,[char]0x13,[char]0x44,[char]0x15,[char]0x2B,[char]0x34,[char]0x3A,[char]0x34,[char]0x72,[char]0x3B,[char]0x23,[char]0x27,[char]0x66,[char]0x30,[char]0x29,[char]0x1D,[char]0x4E,[char]0x7E),
        [char[]]([char]0xC0,[char]0x83,[char]0x8B,[char]0x8C,[char]0x90,[char]0xFF,[char]0xA5,[char]0xB5,[char]0xA2,[char]0xBD,[char]0xB5,[char]0xAE,[char]0xAF,[char]0xA3,[char]0xAA,[char]0xA8,[char]0x9E,[char]0xD6,[char]0xD9,[char]0x95,[char]0xFB,[char]0x8F,[char]0x82,[char]0xC1,[char]0xC5,[char]0xCA,[char]0xD2,[char]0xBD,[char]0xEE,[char]0xE4,[char]0xE1,[char]0xFB,[char]0xAE,[char]0xFF,[char]0xE7,[char]0xEB,[char]0xA2,[char]0x12,[char]0x1D,[char]0x59,[char]0x3F,[char]0x53,[char]0x4F,[char]0x05,[char]0x09,[char]0x0E,[char]0x16,[char]0x41,[char]0x33,[char]0x3A,[char]0x78,[char]0x1C,[char]0x72,[char]0x24,[char]0x22,[char]0x20,[char]0x2E,[char]0x37,[char]0x60,[char]0x48,[char]0x55,[char]0x6E),
        [char[]]([char]0xA5,[char]0xF1,[char]0xE0,[char]0xEC,[char]0x10,[char]0x11,[char]0x59,[char]0x10,[char]0x1C,[char]0x50,[char]0x19,[char]0x05,[char]0x0B,[char]0x44,[char]0x20,[char]0x7E,[char]0x75,[char]0x21,[char]0x30,[char]0x3C,[char]0x20,[char]0x21,[char]0x69,[char]0x22,[char]0x26,[char]0x25,[char]0x53,[char]0x1A,[char]0x7E),
        [char[]]([char]0xE9,[char]0xA1,[char]0xB2,[char]0xCB,[char]0xDD,[char]0xDD,[char]0xC7,[char]0x92,[char]0xDB,[char]0xC3,[char]0xC7,[char]0xC8,[char]0xC2,[char]0xC3,[char]0xBD,[char]0xFF,[char]0xFF,[char]0xB4,[char]0xE3,[char]0xEB,[char]0xED,[char]0xEE,[char]0xEA,[char]0xA2,[char]0x11,[char]0x1D,[char]0x59,[char]0x1B,[char]0x1A,[char]0x18,[char]0x4D,[char]0x0F,[char]0x0C,[char]0x05,[char]0x0C,[char]0x7E,[char]0x34,[char]0x2C,[char]0x75,[char]0x35,[char]0x21,[char]0x25,[char]0x26,[char]0x21,[char]0x63,[char]0x2D,[char]0x5C,[char]0x1A,[char]0x7E),
        [char[]]([char]0x4C,[char]0x09,[char]0x08,[char]0x04,[char]0x08,[char]0x09,[char]0x41,[char]0x3B,[char]0x33,[char]0x2C,[char]0x75,[char]0x21,[char]0x26,[char]0x6C,[char]0x3E,[char]0x29,[char]0x2B,[char]0x60,[char]0x11,[char]0x55,[char]0x64),
        [char[]]([char]0x88,[char]0xDA,[char]0xC5,[char]0xF3,[char]0xF5,[char]0xFA,[char]0xB4,[char]0xF4,[char]0xE6,[char]0xFF,[char]0xA8,[char]0xE1,[char]0xE7,[char]0x1A,[char]0x12,[char]0x59,[char]0x3F,[char]0x53,[char]0x04,[char]0x18,[char]0x08,[char]0x47,[char]0x48,[char]0x04,[char]0x28,[char]0x3E,[char]0x31,[char]0x39,[char]0x37,[char]0x2D,[char]0x6C,[char]0x26,[char]0x32,[char]0x63,[char]0x24,[char]0x4F,[char]0x5B,[char]0x7F),
        [char[]]([char]0xAA,[char]0xB7,[char]0xEC,[char]0xE9,[char]0x0C,[char]0x0B,[char]0x16,[char]0x14,[char]0x16,[char]0x3C,[char]0x4D,[char]0x46,[char]0x1E,[char]0x01,[char]0x0F,[char]0x31,[char]0x36,[char]0x78,[char]0x30,[char]0x3A,[char]0x3B,[char]0x6C,[char]0x3A,[char]0x61,[char]0x26,[char]0x32,[char]0x58,[char]0x52,[char]0x60)
    )
    $mix = New-Object byte[] 4
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($mix)
    $pick = [int]([BitConverter]::ToUInt32($mix, 0) % [uint32]$bark.Count)
    $sealed = $bark[$pick]
    $spoken = New-Object char[] $sealed.Count
    for ($j = 0; $j -lt $sealed.Count; $j++) {
        $i = $sealed.Count - 1 - $j
        $spoken[$i] = [char]($sealed[$j] -bxor ((0x14 + 0x23 + $i * 3) -band 255))
    }
    Write-Host ('  ' + (-join $spoken)) -ForegroundColor Yellow
}
Invoke-Feed
Write-Host ('  ' + (Get-CopyLabel 'customer')) -ForegroundColor Green
Write-Host ('receipt: ' + $sheetB) -ForegroundColor Yellow
Write-Host (Get-Rule 75) -ForegroundColor DarkCyan
Write-Host '  DIGITAL RECEIPT' -ForegroundColor Cyan
$saleJson = ConvertTo-SaleJson $till $When $itemName $qtyNum $sku $amount $sheetA $sheetB
Write-SaleQr $saleJson
Write-SlipFoot (Get-TenderName 1) $cents