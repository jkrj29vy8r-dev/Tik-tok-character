# Pregătește Social Stream Ninja pentru Chrome: dezarhivează, găsește folderul extensiei,
# copiază calea în clipboard și deschide pagina de extensii din Chrome.
$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:USERPROFILE 'Documents\SocialStreamNinja'

function Find-Manifest($root) {
  if (-not (Test-Path $root)) { return $null }
  Get-ChildItem -Path $root -Recurse -Filter 'manifest.json' -ErrorAction SilentlyContinue |
    Sort-Object { $_.FullName.Length } | Select-Object -First 1
}

$manifest = Find-Manifest $dest
if (-not $manifest) {
  $zip = Get-ChildItem -Path (Join-Path $env:USERPROFILE 'Downloads') -Filter 'social_stream*.zip' -ErrorAction SilentlyContinue |
    Where-Object { $_.Length -gt 50MB } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $zip) {
    Write-Host ''
    Write-Host '  Nu gasesc social_stream-main.zip in Downloads.' -ForegroundColor Yellow
    Write-Host '  Descarca-l de pe https://socialstream.ninja (butonul de download) si porneste din nou acest fisier.'
    Start-Process 'https://socialstream.ninja'
    exit 1
  }
  Write-Host ''
  Write-Host "  Dezarhivez $($zip.Name) in Documents\SocialStreamNinja ..."
  Write-Host '  (e mare, poate dura 2-5 minute, nu inchide fereastra)'
  Expand-Archive -Path $zip.FullName -DestinationPath $dest -Force
  $manifest = Find-Manifest $dest
}
if (-not $manifest) {
  Write-Host '  Nu gasesc manifest.json dupa dezarhivare. Fa o poza la fereastra asta si trimite-o.' -ForegroundColor Red
  exit 1
}

$folder = $manifest.DirectoryName
Set-Clipboard -Value $folder
Write-Host ''
Write-Host '  GATA! Folderul extensiei este:' -ForegroundColor Green
Write-Host "  $folder"
Write-Host '  (calea e deja copiata, o lipesti cu Ctrl+V)'
try { Start-Process 'chrome' 'chrome://extensions' } catch { Write-Host '  Deschide singur Chrome si scrie in bara de adresa: chrome://extensions' }
