$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$files = @(
  'dev-seed.sql',
  'dev-seed-bulk.sql',
  'dev-seed-clinical.sql',
  'dev-seed-forms.sql',
  'dev-seed-notifications.sql'
)

foreach ($file in $files) {
  $path = Join-Path $PSScriptRoot $file
  Write-Host "==> Applying $file ..."
  # Use cmd /c binary redirection so Windows PowerShell 5.1 preserves UTF-8 Vietnamese text verbatim.
  cmd /c "docker exec -i drmayday-postgres psql -U postgres -d drmayday -v ON_ERROR_STOP=1 < `"$path`""
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to apply $file (exit code $LASTEXITCODE)"
  }
}

Write-Host "==> All dev seed scripts applied successfully."
