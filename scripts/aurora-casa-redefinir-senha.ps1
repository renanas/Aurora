# Redefine a senha de uma conta do modo casa quando ninguém consegue entrar (nem o administrador).
#
#   Na raiz do projeto:  .\scripts\aurora-casa-redefinir-senha.ps1 -Email nome@exemplo.com
#
# A senha é digitada no terminal, sem aparecer na tela, duas vezes. Ela não vai para nenhum arquivo, log ou
# histórico: só o hash BCrypt (o mesmo formato do sistema) é gravado no banco. Pode rodar com o servidor ligado.
# Se a conta estiver bloqueada por tentativas erradas, o bloqueio some sozinho em 15 minutos (ou ao reiniciar
# o servidor).

param(
    [Parameter(Mandatory = $true)]
    [string]$Email
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$envFile = Join-Path $root '.env.casa'
if (-not (Test-Path $envFile)) { throw 'Nao existe .env.casa: o modo casa ainda nao foi ligado neste computador.' }
$composeFile = Join-Path $root 'docker-compose.casa.yml'

$normalizedEmail = $Email.Trim().ToLowerInvariant()
# Sem aspas, espacos ou barras: o e-mail entra no SQL abaixo.
if ($normalizedEmail -notmatch '^[^\s''"\\;]+@[^\s''"\\;]+$') { throw 'E-mail invalido.' }

function Invoke-CasaSql([string]$sql) {
    # O SQL vai pela entrada padrao do psql, nao pela linha de comando.
    $output = $sql | docker compose -f $composeFile --env-file $envFile exec -T db psql -U aurora_migrator -d aurora -tA -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao falar com o banco do modo casa. O Docker e o banco estao ligados?' }
    return $output
}

function Find-Java25 {
    $candidates = @()
    if ($env:AURORA_JAVA_HOME) { $candidates += $env:AURORA_JAVA_HOME }
    if ($env:JAVA_HOME) { $candidates += $env:JAVA_HOME }
    $jdks = Join-Path $env:USERPROFILE '.jdks'
    if (Test-Path $jdks) {
        $candidates += Get-ChildItem $jdks -Directory | Sort-Object Name -Descending | ForEach-Object { $_.FullName }
    }
    $candidates += Get-ChildItem 'C:\Program Files\Java', 'C:\Program Files\Eclipse Adoptium' -Directory -ErrorAction SilentlyContinue |
        ForEach-Object { $_.FullName }
    foreach ($jdkHome in $candidates) {
        $release = Join-Path $jdkHome 'release'
        if ((Test-Path $release) -and ((Get-Content $release -Raw) -match 'JAVA_VERSION="(\d+)')) {
            if ([int]$Matches[1] -ge 25) { return $jdkHome }
        }
    }
    throw 'Java 25 nao encontrado. Instale o JDK 25 ou defina AURORA_JAVA_HOME com a pasta dele.'
}

function Find-MavenJar([string]$relativeFolder) {
    $folder = Join-Path $env:USERPROFILE ".m2\repository\$relativeFolder"
    $jar = Get-ChildItem $folder -Filter '*.jar' -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notmatch 'sources|javadoc' } |
        Sort-Object { [version]($_.Directory.Name -replace '[^\d.].*$', '') } -Descending |
        Select-Object -First 1
    if (-not $jar) { throw "Biblioteca nao encontrada em $folder. Compile o projeto uma vez (mvn package) para baixa-la." }
    return $jar.FullName
}

$accountCount = Invoke-CasaSql "SELECT count(*) FROM app_user WHERE email = '$normalizedEmail';"
if ("$accountCount".Trim() -ne '1') { throw "Nenhuma conta com o e-mail $normalizedEmail no modo casa." }

$javaExe = Join-Path (Find-Java25) 'bin\java.exe'
$classPath = (Find-MavenJar 'org\springframework\security\spring-security-crypto'), (Find-MavenJar 'commons-logging\commons-logging') -join ';'
$hashFile = [IO.Path]::GetTempFileName()
try {
    Write-Host "Conta: $normalizedEmail"
    & $javaExe -cp $classPath (Join-Path $PSScriptRoot 'RedefinirSenha.java') $hashFile
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $passwordHash = (Get-Content $hashFile -Raw).Trim()
} finally {
    Remove-Item $hashFile -Force -ErrorAction SilentlyContinue
}
if ($passwordHash -notmatch '^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$') { throw 'O hash gerado nao tem o formato esperado. Nada foi alterado.' }

$updated = Invoke-CasaSql "UPDATE app_user SET password_hash = '$passwordHash', must_change_password = false WHERE email = '$normalizedEmail' RETURNING 1;"
if ("$updated".Trim() -notmatch '^1') { throw 'Nenhuma conta foi alterada.' }

Write-Host "Senha de $normalizedEmail redefinida. Ja pode entrar com ela."
