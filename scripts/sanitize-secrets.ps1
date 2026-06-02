# PowerShell helper to sanitize known secrets in this repo by replacing with placeholders.
# Run from repo root: `.	ools\sanitize-secrets.ps1` or `powershell -ExecutionPolicy Bypass -File scripts/sanitize-secrets.ps1`

$filesToCheck = @(
    "Frontend/.env",
    "Frontend/supabase/config.toml",
    "Frontend/package.json"
)

$replacements = @{
    'otcddqydpurebbpylivz' = '__VITE_SUPABASE_PROJECT_ID__'
    'https://otcddqydpurebbpylivz.supabase.co' = '__SUPABASE_URL__'
}

foreach ($file in $filesToCheck) {
    if (Test-Path $file) {
        Write-Output "Sanitizing $file"
        $content = Get-Content $file -Raw
        foreach ($k in $replacements.Keys) {
            $v = $replacements[$k]
            $content = $content -replace [regex]::Escape($k), $v
        }
        Set-Content -Path $file -Value $content -Force
    } else {
        Write-Output "Not found: $file"
    }
}

Write-Output "Sanitization complete. Review changed files and commit."