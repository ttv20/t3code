# fork: windows signing via OIDC
$ErrorActionPreference = 'Stop'
$publisher = 'SMART N.P.V LTD'
$installer = @(Get-ChildItem -LiteralPath release -File -Filter '*.exe')
$archive = @(Get-ChildItem -LiteralPath release-cli -File -Filter '*.zip')
$stages = @(Get-ChildItem -LiteralPath ([IO.Path]::GetTempPath()) -Directory -Filter 't3code-desktop-win-stage-*')
if ($installer.Count -ne 1 -or $archive.Count -ne 1 -or $stages.Count -ne 1) {
  throw 'Expected exactly one installer, CLI archive and retained Windows stage'
}

$unpacked = Join-Path $stages[0].FullName 'app/dist' $env:UNPACKED_DIR
$payload = @(Get-ChildItem -LiteralPath $unpacked -File -Recurse -Force |
  Where-Object { $_.Extension -in '.exe', '.dll', '.node' })
foreach ($extension in '.exe', '.dll', '.node') {
  if ($extension -notin $payload.Extension) { throw "Missing $extension files in $unpacked" }
}

# Check the executable actually shipped in the archive, not the pre-signing build output.
$cli = Join-Path $env:RUNNER_TEMP 'verify-cli-t3.exe'
$zip = [IO.Compression.ZipFile]::OpenRead($archive[0].FullName)
try {
  $entries = @($zip.Entries | Where-Object { $_.Name -eq 't3.exe' })
  if ($entries.Count -ne 1) { throw 'Expected exactly one t3.exe in the CLI archive' }
  [IO.Compression.ZipFileExtensions]::ExtractToFile($entries[0], $cli, $true)
} finally {
  $zip.Dispose()
}

$files = $installer + $payload + @(Get-Item -LiteralPath $cli)
foreach ($file in $files) {
  $sig = Get-AuthenticodeSignature -LiteralPath $file.FullName
  if ($sig.Status -ne 'Valid' -or !$sig.TimeStamperCertificate -or
      !$sig.SignerCertificate -or $sig.SignerCertificate.GetNameInfo('SimpleName', $false) -cne $publisher) {
    throw "Invalid Windows signature, publisher or timestamp on $($file.FullName) ($($sig.Status))"
  }
  Write-Host "Verified $($file.FullName)"
}
$files | Group-Object Extension | Format-Table Name, Count
$summary = "Verified $($files.Count) signed and timestamped Windows files from $publisher (including installer and CLI)."
Write-Host $summary
$summary >> $env:GITHUB_STEP_SUMMARY
if ($files.Count -gt 100) { Write-Host '::warning::Check the 5,000 monthly Artifact Signing allowance.' }
