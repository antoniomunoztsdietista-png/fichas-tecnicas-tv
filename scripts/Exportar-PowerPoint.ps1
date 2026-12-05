param(
    [string]$Ficha,
    [ValidateSet("invierno","verano")][string]$Menu,
    [ValidateRange(1,3600)][int]$SegundosPorDefecto = 60,
    [switch]$SoloModificados
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Config = Get-Content -LiteralPath (Join-Path $Root 'config.json') -Raw | ConvertFrom-Json
if (!$Menu) { $Menu = $Config.menuActivo }
$Entries = @($Config.menus.$Menu.PSObject.Properties)
if ($Ficha) {
    $Entries = @($Entries | Where-Object Name -eq $Ficha)
    if (!$Entries.Count) { throw "Ficha desconocida: $Ficha" }
}
$PowerPoint = New-Object -ComObject PowerPoint.Application
$Failures = @()
foreach ($Entry in $Entries) {
    $Source = Join-Path $Root $Entry.Value.pptx
    $Target = Join-Path $Root $Entry.Value.mp4
    $Temporary = [IO.Path]::ChangeExtension($Target, '.pendiente.mp4')
    $Presentation = $null
    try {
        $InputFile = Get-Item -LiteralPath $Source
        if ($SoloModificados -and (Test-Path -LiteralPath $Target) -and
            (Get-Item -LiteralPath $Target).LastWriteTimeUtc -ge $InputFile.LastWriteTimeUtc) { continue }
        if (Test-Path -LiteralPath $Temporary) { Remove-Item -LiteralPath $Temporary -Force }
        Write-Host "Exportando $($Entry.Name)"
        $Presentation = $PowerPoint.Presentations.Open($Source, -1, 0, 0)
        $Presentation.CreateVideo($Temporary, $true, $SegundosPorDefecto, 720, 30, 75)
        $Deadline = (Get-Date).AddHours(2)
        do {
            Start-Sleep -Seconds 2
            $State = [int]$Presentation.CreateVideoStatus
        } until ($State -eq 3 -or $State -eq 4 -or (Get-Date) -ge $Deadline)
        if ($State -ne 3 -or !(Test-Path -LiteralPath $Temporary) -or
            (Get-Item -LiteralPath $Temporary).Length -le 0) { throw "Estado de exportacion: $State" }
        if (Test-Path -LiteralPath $Target) {
            [IO.File]::Replace($Temporary, $Target, $null)
        } else {
            [IO.File]::Move($Temporary, $Target)
        }
    } catch {
        $Failures += $Entry.Name
        Write-Warning "$($Entry.Name) - $_"
    } finally {
        if ($null -ne $Presentation) {
            $Presentation.Close()
            [void][Runtime.InteropServices.Marshal]::ReleaseComObject($Presentation)
        }
    }
}
[void][Runtime.InteropServices.Marshal]::ReleaseComObject($PowerPoint)
if ($Failures.Count) { throw "Revisar las fichas: $($Failures -join ', ')" }
