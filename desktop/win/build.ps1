# Builds the Windows app: one small file. Usage: build.ps1 [-Test] [-Parts <folder with the WebView2 files>] [-Out <file>]
param([switch]$Test, [string]$Parts, [string]$Out)
$ErrorActionPreference = 'Stop'; $here = $PSScriptRoot; $desk = Split-Path $here; $web = Join-Path (Split-Path $desk) 'web'; $tmp = Join-Path ([IO.Path]::GetTempPath()) "kiki-build-$PID"; New-Item -ItemType Directory -Force $tmp | Out-Null
if (-not $Out) { New-Item -ItemType Directory -Force (Join-Path $desk 'release') | Out-Null; $Out = Join-Path $desk 'release\KIKI-OS.exe' }
if (-not $Parts) {
  # Microsoft's own package, pinned to one version and checked before use.
  $v = '1.0.2903.40'; $zip = Join-Path $tmp 'wv.zip'; Invoke-WebRequest "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/$v" -OutFile $zip -UseBasicParsing; Expand-Archive $zip (Join-Path $tmp 'wv'); $Parts = Join-Path $tmp 'parts'; New-Item -ItemType Directory $Parts | Out-Null
  Copy-Item (Join-Path $tmp 'wv\lib\net462\Microsoft.Web.WebView2.Core.dll'), (Join-Path $tmp 'wv\runtimes\win-x64\native\WebView2Loader.dll') $Parts
}
foreach ($f in 'Microsoft.Web.WebView2.Core.dll', 'WebView2Loader.dll') { $s = Get-AuthenticodeSignature (Join-Path $Parts $f); if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw "$f is not signed by Microsoft." } }
$site = (Get-Content (Join-Path $desk 'config.json') -Raw | ConvertFrom-Json).site; if (-not $site -and -not $Test) { throw 'No website address yet. Run: node scripts/apps.mjs' }
function Add-Part($from, $name) { $o = [IO.File]::Create((Join-Path $tmp $name)); $d = New-Object IO.Compression.DeflateStream $o, ([IO.Compression.CompressionLevel]::Optimal); $b = [IO.File]::ReadAllBytes($from); $d.Write($b, 0, $b.Length); $d.Close(); "/resource:$(Join-Path $tmp $name),$name" }
$res = @(Add-Part (Join-Path $Parts 'Microsoft.Web.WebView2.Core.dll') 'core.dll'; Add-Part (Join-Path $Parts 'WebView2Loader.dll') 'loader.dll'; Add-Part (Join-Path $here 'icon.ico') 'icon.ico'; Add-Part (Join-Path $web 'js\notch.js') 'notch.js'; Add-Part (Join-Path $web 'js\cursor.js') 'cursor-draw.js')
foreach ($f in 'bar.html', 'cursor.html', 'ask.html', 'offline.html', 'local.js', 'page.js', 'risk.js', 'core.js', 'bar.js', 'cursor.js', 'ask.js', 'offline.js') { $res += Add-Part (Join-Path $desk $f) $f }
foreach ($f in 'kiki-text.ttf', 'kiki-text-bold.ttf', 'kiki-key.ttf') { $res += Add-Part (Join-Path $web "fonts\$f") $f }
$code = [IO.File]::ReadAllText((Join-Path $here 'App.cs')).Replace('__SITE__"; public static readonly', "$site`"; public static readonly"); [IO.File]::WriteAllText((Join-Path $tmp 'App.cs'), $code, (New-Object Text.UTF8Encoding $true)); Copy-Item (Join-Path $here 'Hands.cs') $tmp
$csc = @(Get-ChildItem "${env:ProgramFiles}\Microsoft Visual Studio", "${env:ProgramFiles(x86)}\Microsoft Visual Studio" -Recurse -Filter csc.exe -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match 'Roslyn\\csc' })[0].FullName; if (-not $csc) { throw 'The C# compiler that comes with Visual Studio Build Tools is needed.' }
$fw = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"; $refs = 'mscorlib', 'System', 'System.Core', 'System.Drawing', 'System.Windows.Forms', 'System.Web.Extensions', 'System.Speech', 'Microsoft.CSharp', 'WindowsBase', 'UIAutomationClient', 'UIAutomationTypes' | ForEach-Object { $f = Join-Path $fw "$_.dll"; if (-not (Test-Path $f)) { $f = Join-Path $fw "WPF\$_.dll" }; if (-not (Test-Path $f)) { $f = @(Get-ChildItem "$env:WINDIR\Microsoft.NET\assembly" -Recurse -Filter "$_.dll" | Select-Object -First 1)[0].FullName }; "/reference:$f" }
$sys = @(Get-ChildItem "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll -ErrorAction SilentlyContinue)[0]; if ($sys) { $refs += "/reference:$($sys.FullName)" }
$opts = @('/nologo', '/noconfig', '/nostdlib', '/target:winexe', '/platform:x64', '/optimize+', '/nowarn:1701,1702', "/out:$Out", "/win32icon:$(Join-Path $here 'icon.ico')", "/reference:$(Join-Path $Parts 'Microsoft.Web.WebView2.Core.dll')") + $refs + $res; if ($Test) { $opts += '/define:TEST' }
& $csc @opts (Join-Path $tmp 'App.cs') (Join-Path $tmp 'Hands.cs'); if ($LASTEXITCODE) { throw 'The app did not build.' }
Remove-Item -Recurse -Force $tmp; "Built $Out, $([Math]::Round((Get-Item $Out).Length / 1KB)) KB"
