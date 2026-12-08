# Pide la clave del panel, la comprueba y deja el vigilante de pedidos arrancando con Windows.
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$datos = Join-Path $env:LOCALAPPDATA 'FufuPackReyes'
$carpeta = Join-Path $HOME 'Pedidos Pack Reyes'
New-Item -ItemType Directory -Force $datos, $carpeta | Out-Null
$s = Read-Host 'Escribe la clave del panel de pedidos y pulsa Intro' -AsSecureString
$clave = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
[IO.File]::WriteAllText((Join-Path $datos 'clave.txt'), $clave)
Write-Host 'Comprobando la clave y preparando los pedidos que haya...'
$node = (Get-Command node).Source
$prog = Join-Path $PSScriptRoot 'vigilar.mjs'
& $node $prog --una-vez
if ($LASTEXITCODE -ne 0) { Write-Host 'No se ha podido instalar. Mira el mensaje de arriba.'; exit 1 }
$sh = New-Object -ComObject WScript.Shell
# Arranque con Windows, sin ventana
$vbs = Join-Path $datos 'vigilar.vbs'
[IO.File]::WriteAllText($vbs, "CreateObject(""WScript.Shell"").Run """"""$node"""" """"$prog"""""", 0, False", [Text.Encoding]::Unicode)
$a = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Pedidos Pack Reyes.lnk'))
$a.TargetPath = "$env:WINDIR\System32\wscript.exe"; $a.Arguments = """$vbs"""; $a.Save()
# Acceso directo a la carpeta en el escritorio
$a = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Pedidos Pack Reyes.lnk'))
$a.TargetPath = $carpeta; $a.Save()
Start-Process "$env:WINDIR\System32\wscript.exe" """$vbs"""
Write-Host 'Listo. Los pedidos nuevos apareceran solos en la carpeta "Pedidos Pack Reyes" del escritorio.'
