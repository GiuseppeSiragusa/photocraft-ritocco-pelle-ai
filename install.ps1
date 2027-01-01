# Ritocco pelle AI per PhotoCraft: installazione su Windows.
#   irm https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/main/install.ps1 | iex
# Per rimuoverlo:  $env:PELLE_DISINSTALLA=1; irm ... | iex
& {
  $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $repo = 'GiuseppeSiragusa/photocraft-ritocco-pelle-ai'; $dati = Join-Path $HOME 'PhotoCraft Plugins'
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('pelle-' + [guid]::NewGuid()); New-Item -ItemType Directory $tmp | Out-Null
  try {
    $src = $args[0]
    if (-not $src -or -not (Test-Path (Join-Path $src 'plugin\installa.mjs'))) {
      Write-Host 'Scarico Ritocco pelle AI...'
      Invoke-WebRequest -UseBasicParsing "https://github.com/$repo/archive/refs/heads/main.zip" -OutFile "$tmp\src.zip"
      Expand-Archive "$tmp\src.zip" "$tmp\src"; $src = (Get-ChildItem "$tmp\src" -Directory)[0].FullName
    }
    function Test-Nodo($n) { if (-not $n -or -not (Test-Path $n)) { return $false }; $v = (& $n -p process.versions.node) -split '\.'; return ([int]$v[0] -gt 20 -or ([int]$v[0] -eq 20 -and [int]$v[1] -ge 11)) }
    $nodo = (Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if ($env:PELLE_NODE_PROPRIO) { $nodo = $null }
    if (-not (Test-Nodo $nodo)) { $nodo = Join-Path $dati 'node\node.exe' }
    if (-not (Test-Nodo $nodo)) {
      $arch = if ("$env:PROCESSOR_ARCHITEW6432$env:PROCESSOR_ARCHITECTURE" -match 'ARM64') { 'arm64' } else { 'x64' }
      Write-Host 'Scarico Node.js da nodejs.org (solo per questo programma)...'
      $url = 'https://nodejs.org/dist/latest-v24.x'
      Invoke-WebRequest -UseBasicParsing "$url/SHASUMS256.txt" -OutFile "$tmp\somme"
      Invoke-WebRequest -UseBasicParsing "$url/win-$arch/node.exe" -OutFile "$tmp\node.exe"
      $attesa = ((Get-Content "$tmp\somme" | Where-Object { $_ -match " win-$arch/node\.exe$" }) -split '\s+')[0]
      if (-not $attesa -or (Get-FileHash "$tmp\node.exe" -Algorithm SHA256).Hash -ne $attesa) { throw 'Il file di Node.js scaricato non e integro.' }
      New-Item -ItemType Directory -Force (Split-Path $nodo) | Out-Null; Copy-Item "$tmp\node.exe" $nodo -Force
    }
    $env:PELLE_NODE = $nodo; try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
    $opz = @(); if ($env:PELLE_DISINSTALLA) { $opz = @('--disinstalla') }
    & $nodo (Join-Path $src 'plugin\installa.mjs') @opz
    if ($LASTEXITCODE) { throw 'Installazione non riuscita: vedi il messaggio qui sopra.' }
    if ($env:PELLE_DISINSTALLA -and (Test-Path (Join-Path $dati 'node')) -and -not (Test-Path (Join-Path $dati '*\installazione.json'))) { Remove-Item -Recurse -Force (Join-Path $dati 'node') }
  } finally { Remove-Item -Recurse -Force $tmp; Remove-Item Env:PELLE_NODE, Env:PELLE_DISINSTALLA -ErrorAction SilentlyContinue }
} $PSScriptRoot
