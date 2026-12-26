# Chorva daftari serverini Windows vazifasi qilib yoqadi (-Amal yoq) yoki olib tashlaydi (-Amal ochir).
# Vazifa SYSTEM nomidan, oynasiz ishlaydi va kompyuter yoqilishi bilan (Windows'ga kirilmasa ham) ishga tushadi.
# Vazifa ichidagi sikl server to'xtasa 10 soniyada qayta yoqadi; sikl ham to'xtasa, har daqiqadagi tekshiruv uni qayta ochadi.
# Ildizdagi "Doimiy ishlashni yoqish.cmd" va "Doimiy ishlashni bekor qilish.cmd" shu faylni ochadi.
param([ValidateSet('yoq', 'ochir')][string]$Amal = 'yoq')
$ErrorActionPreference = 'Stop'
$Ildiz = Split-Path -Parent $PSScriptRoot
$Nom = 'Chorva daftari serveri'
$Oddiy = Join-Path $Ildiz 'Serverni ishga tushirish.cmd'
$Sozlama = Join-Path $Ildiz 'malumot\sozlama.json'

function Kutib-Tur { Write-Host ''; [void](Read-Host 'Oynani yopish uchun Enter tugmasini bosing') }

$men = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $men.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'Administrator ruxsati kerak. Chiqqan oynada "Ha" tugmasini bosing.'
  try { Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Amal $Amal" }
  catch { Write-Host "Ruxsat berilmadi, hech narsa o'zgarmadi."; Kutib-Tur }
  exit
}

# shu papkadagi server: qora oynadagi .cmd sikli, vazifadagi sikl, node va cloudflared jarayonlari
function Toxtat-Hammasi {
  if (Get-ScheduledTask -TaskName $Nom -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $Nom -ErrorAction SilentlyContinue }
  Get-CimInstance Win32_Process | Where-Object {
    $_.ProcessId -ne $PID -and $_.CommandLine -and (
      ($_.Name -eq 'cmd.exe' -and $_.CommandLine.IndexOf($Oddiy, [StringComparison]::OrdinalIgnoreCase) -ge 0) -or
      ($_.Name -eq 'powershell.exe' -and $_.CommandLine.IndexOf($Ildiz, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -like '*server\ishga.mjs*'))
  } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Ildiz + '\', [StringComparison]::OrdinalIgnoreCase) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}

function Server-Port {
  $p = $null
  try { $p = (Get-Content -Raw -LiteralPath $Sozlama | ConvertFrom-Json).port } catch {}
  if ($p) { [int]$p } else { 8790 }
}
function Javob-Bormi([int]$Port) {
  try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:$Port/api/salom").StatusCode -eq 200 } catch { $false }
}
function Oynada-Och { Start-Process explorer.exe -ArgumentList "`"$Oddiy`"" } # oddiy foydalanuvchi nomidan, qora oynada

function Yoq {
  if (-not (Test-Path -LiteralPath $Sozlama)) { Write-Host "malumot\sozlama.json topilmadi: server ma'lumoti shu papkada emas. Hech narsa o'zgarmadi."; return }
  Write-Host "Ishlab turgan server to'xtatilmoqda..."
  Toxtat-Hammasi
  $sikl = "Set-Location -LiteralPath '$Ildiz'; while (`$true) { & '.\node.exe' --disable-warning=ExperimentalWarning server\ishga.mjs; if (`$LASTEXITCODE -ne 75) { Start-Sleep -Seconds 10 } }"
  $amal = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command `"$sikl`"" -WorkingDirectory $Ildiz
  $yoqilganda = New-ScheduledTaskTrigger -AtStartup
  $harDaqiqa = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
  $sozlamalar = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
  $kim = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
  Register-ScheduledTask -TaskName $Nom -Action $amal -Trigger $yoqilganda, $harDaqiqa -Settings $sozlamalar -Principal $kim -Description "Chorva daftari serveri ($Ildiz): oynasiz ishlaydi, to'xtasa qayta yoqiladi." -Force | Out-Null
  Start-ScheduledTask -TaskName $Nom
  Write-Host 'Server yashirin ishga tushirilmoqda (1 daqiqagacha kuting)...'
  $port = Server-Port
  for ($i = 0; $i -lt 30 -and -not (Javob-Bormi $port); $i++) { Start-Sleep -Seconds 3 }
  if (Javob-Bormi $port) {
    # Startup papkasidagi eski yorliq endi kerak emas: Windows'ga kirilganda ikkinchi (kutib turadigan) oyna ochilmasin
    Get-ChildItem -Path "$env:SystemDrive\Users\*\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\Chorva server.lnk", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs\StartUp\Chorva server.lnk" -ErrorAction SilentlyContinue |
      Remove-Item -Force -ErrorAction SilentlyContinue
    Write-Host ''
    Write-Host 'Tayyor. Server endi qora oynasiz ishlaydi:'
    Write-Host ' - kompyuter yoqilishi bilan o''zi ishga tushadi (Windows''ga kirish shart emas);'
    Write-Host ' - xato tufayli to''xtasa, o''zi qayta yoqiladi.'
    Write-Host 'Server nima qilayotganini ko''rish: "Jurnalni ochish.cmd".'
    Write-Host 'Kompyuter uxlab qolmasin: Sozlamalar > Tizim > Quvvat > Uyqu: Hech qachon.'
  } else {
    Write-Host ''
    Write-Host 'Server yashirin ishga tushmadi. Jurnalning oxiri:'
    Get-Content -LiteralPath (Join-Path $Ildiz 'malumot\server.log') -Tail 15 -Encoding UTF8 -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $Nom -Confirm:$false -ErrorAction SilentlyContinue
    Toxtat-Hammasi
    Oynada-Och
    Write-Host ''
    Write-Host 'Server oldingidek qora oynada qayta ochildi. Shu oynaning rasmini yuboring.'
  }
}

function Ochir {
  Write-Host "Server to'xtatilmoqda..."
  Toxtat-Hammasi
  Unregister-ScheduledTask -TaskName $Nom -Confirm:$false -ErrorAction SilentlyContinue
  Oynada-Och
  Write-Host 'Yashirin ishlash bekor qilindi. Server qora oynada qayta ochildi.'
  Write-Host 'Yana yashirin qilish uchun: "Doimiy ishlashni yoqish.cmd".'
}

try { if ($Amal -eq 'yoq') { Yoq } else { Ochir } }
catch { Write-Host "Xato: $($_.Exception.Message)" }
Kutib-Tur
