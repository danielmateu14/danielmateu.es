<#
  traer-copias.ps1  (21/11/2026)
  Se trae al PC la copia completa de cada servidor. Cada servidor la genera al
  vuelo ("backup-completo --salida") y no guarda nada en su disco. La conexion la
  abre este PC con tu clave y desde tu IP: encaja con el cortafuegos, y ningun
  servidor tiene forma de entrar en tu ordenador.

  Las copias se quedan en $Destino\<servidor>\ y este script NUNCA las borra:
  cada semana las pasas tu al disco externo. Si se te olvida, sigue guardando, y
  te avisa (una vez al dia) cuando hay copias de mas de 7 dias.

  Probar a mano:       powershell -ExecutionPolicy Bypass -File "$HOME\Backups\traer-copias.ps1"
  Instalar (una vez):  powershell -ExecutionPolicy Bypass -File "$HOME\Backups\traer-copias.ps1" -Instalar
                       (cada dia a las 10:00 y al iniciar sesion; si el PC estaba
                       apagado a esa hora, lo hace en cuanto se enciende)
  Ver que ha hecho:    Get-Content "$HOME\Backups\traer-copias.log" -Tail 20
#>
param([switch]$Instalar)

# ---- Ajustes ---------------------------------------------------------------
$Destino          = 'C:\Users\danim\Desktop\Daniel\ProyectosDani\Copias De Seguridad'
$EspacioMinimoGB  = 15     # si el disco tiene menos libre, no descarga (y te avisa)
$AvisarTrasDias   = 7      # aviso para pasar al disco externo las copias mas viejas
$Servidores = @(
    # Alias = el nombre del "Host" en C:\Users\danim\.ssh\config
    # Un servidor que aun no este preparado sale en el log y no pasa nada.
    @{ Nombre = 'portfolio';    Alias = 'Portfolio';    Comando = 'backup-completo --salida' },
    @{ Nombre = 'ciclos';       Alias = 'ciclos';       Comando = 'backup-completo --salida' },
    # Electricidad Mateu: se entra como «admin» (no root), así que va con sudo (regla de sudoers solo para esto)
    @{ Nombre = 'electricidad'; Alias = 'electricidad'; Comando = 'sudo -n backup-completo --salida' }
)
# ----------------------------------------------------------------------------

$Script = $MyInvocation.MyCommand.Path
$Log    = Join-Path (Split-Path -Parent $Script) 'traer-copias.log'
$Marca  = Join-Path (Split-Path -Parent $Script) 'ultimo-aviso.txt'

function Escribir([string]$texto) {
    $linea = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $texto
    Add-Content -Path $Log -Value $linea -Encoding UTF8
    Write-Host $linea
}

function Avisar([string]$texto) {
    # Como mucho un aviso al dia (la tarea corre a las 10:00 y al iniciar sesion)
    $hoy = Get-Date -Format 'yyyy-MM-dd'
    if ((Test-Path $Marca) -and ((Get-Content $Marca -ErrorAction SilentlyContinue) -eq $hoy)) { return }
    Set-Content -Path $Marca -Value $hoy
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show($texto, 'Copias de seguridad') | Out-Null
}

if ($Instalar) {
    $accion  = New-ScheduledTaskAction -Execute 'powershell.exe' `
               -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $Script)
    $cuando  = @(
        (New-ScheduledTaskTrigger -Daily -At '10:00'),
        (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME")
    )
    $ajustes = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries `
               -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew `
               -ExecutionTimeLimit (New-TimeSpan -Hours 3)
    Register-ScheduledTask -TaskName 'Copias de los servidores' -Action $accion -Trigger $cuando `
        -Settings $ajustes -Force `
        -Description 'Se trae al PC la copia completa del portfolio, Ciclos Sarabia y Electricidad Mateu' | Out-Null
    Write-Host 'Listo: tarea "Copias de los servidores" instalada (cada dia a las 10:00 y al iniciar sesion).'
    exit 0
}

New-Item -ItemType Directory -Force -Path $Destino | Out-Null
$ssh = (Get-Command ssh.exe -ErrorAction Stop).Source
$hoy = Get-Date -Format 'yyyy-MM-dd'

foreach ($s in $Servidores) {
    $dir = Join-Path $Destino $s.Nombre
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $final   = Join-Path $dir ('{0}-{1}.tar.gz' -f $s.Nombre, $hoy)
    $parcial = "$final.parcial"
    if (Test-Path $final) { Escribir ('{0}: la copia de hoy ya estaba.' -f $s.Nombre); continue }

    $libreGB = [math]::Round((New-Object System.IO.DriveInfo ($Destino.Substring(0, 1))).AvailableFreeSpace / 1GB)
    if ($libreGB -lt $EspacioMinimoGB) {
        Escribir ('{0}: NO descargo: solo quedan {1} GB libres en el disco.' -f $s.Nombre, $libreGB)
        Avisar ("Solo quedan $libreGB GB libres en el disco, asi que hoy no he bajado las copias.`n`nPasa al disco externo lo que hay en:`n$Destino")
        break
    }

    Escribir ('{0}: pidiendo la copia (unos 5 minutos)...' -f $s.Nombre)
    # El archivo llega por la salida de ssh y se copia byte a byte (la tuberia de
    # PowerShell 5.1 estropearia un binario).
    $psi = New-Object System.Diagnostics.ProcessStartInfo $ssh
    $psi.Arguments = '-o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=30 {0} {1}' -f $s.Alias, $s.Comando
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    $mensajes = $p.StandardError.ReadToEndAsync()
    $archivo = [System.IO.File]::Create($parcial)
    try { $p.StandardOutput.BaseStream.CopyTo($archivo) } finally { $archivo.Close() }
    $p.WaitForExit()
    $codigo = $p.ExitCode
    $detalle = (($mensajes.Result -split "`r?`n") | Where-Object { $_ } | Select-Object -Last 2) -join ' | '

    if ($codigo -ne 0) {
        if ($detalle -match 'Could not resolve hostname') {
            Escribir ('{0}: todavia no esta configurado ("{1}" no existe en tu .ssh\config).' -f $s.Nombre, $s.Alias)
        } else {
            Escribir ('{0}: ERROR (codigo {1}): {2}' -f $s.Nombre, $codigo, $detalle)
        }
        Remove-Item $parcial -ErrorAction SilentlyContinue
        continue
    }

    # Se abre entera y trae el LEEME? Si no, se descarta.
    $lista = & tar.exe -tzf $parcial 2>$null
    if ($LASTEXITCODE -ne 0 -or -not ($lista -contains 'LEEME.txt')) {
        Escribir ('{0}: ERROR: la copia ha llegado rota; la descarto.' -f $s.Nombre)
        Remove-Item $parcial -ErrorAction SilentlyContinue
        continue
    }
    Move-Item $parcial $final
    $mb = [math]::Round((Get-Item $final).Length / 1MB)
    Escribir ('{0}: copia guardada ({1} MB, {2} archivos): {3}' -f $s.Nombre, $mb, $lista.Count, $final)
}

# Recordatorio para pasarlas al disco externo
$viejas = Get-ChildItem $Destino -Recurse -Filter '*.tar.gz' |
          Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$AvisarTrasDias) }
if ($viejas) {
    $gb = [math]::Round(($viejas | Measure-Object Length -Sum).Sum / 1GB, 1)
    Escribir ('Aviso: {0} copias de hace mas de {1} dias ({2} GB) siguen en el PC.' -f @($viejas).Count, $AvisarTrasDias, $gb)
    Avisar ("Tienes $(@($viejas).Count) copias de hace mas de $AvisarTrasDias dias ($gb GB) en:`n$Destino`n`nPasalas al disco externo cuando puedas.")
}
