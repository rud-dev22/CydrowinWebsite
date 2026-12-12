# Local Windows development only. No system services or global php.ini changes.
param([ValidateSet('Setup', 'Start', 'Stop', 'Status')] [string] $Action = 'Start')
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:USERPROFILE 'AppData\Local\Cydrowin\Katalog'
$packages = "$root\packages"
$wp = "$root\www\zaplecze"
$url = 'http://127.0.0.1:18780'
$php = (Get-Command php.exe).Source
$mysql = (Get-Command mysqld.exe).Source
$bin = Split-Path $mysql
$project = Split-Path $PSScriptRoot

function Get-LocalProcess([string] $Name) {
    if (!(Test-Path -LiteralPath "$root\$Name.json")) { return }
    $info = Get-Content -Raw -LiteralPath "$root\$Name.json" | ConvertFrom-Json
    $proc = Get-Process -Id $info.id -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq $Name -and $proc.StartTime.ToFileTimeUtc() -eq $info.started) {
        return $proc
    }
}

function Start-LocalProcess([string] $Program, [string[]] $Arguments) {
    $name = [IO.Path]::GetFileNameWithoutExtension($Program)
    if (Get-LocalProcess $name) { return }
    $proc = Start-Process -FilePath $Program -ArgumentList $Arguments -WorkingDirectory $root `
        -WindowStyle Hidden -PassThru -RedirectStandardError "$root\$name.log" -RedirectStandardOutput "$root\$name.out"
    @{id=$proc.Id; started=$proc.StartTime.ToFileTimeUtc()} | ConvertTo-Json | Set-Content -LiteralPath "$root\$name.json"
}

function New-LocalSecret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '')
}

function Get-LocalPackage([string] $Name, [string] $Source, [string] $Hash) {
    $file = "$packages\$Name"
    if ((Test-Path -LiteralPath $file) -and (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -eq $Hash) { return }
    & curl.exe -fsSL --retry 2 -o "$file.part" $Source
    if ($LASTEXITCODE) { throw "Pobieranie $Name nie powiodlo sie." }
    if ((Get-FileHash -LiteralPath "$file.part" -Algorithm SHA256).Hash -ne $Hash) {
        throw "Nieprawidlowa suma kontrolna $Name."
    }
    Move-Item -LiteralPath "$file.part" -Destination $file -Force
}

function Install-LocalPackages {
    Get-LocalPackage 'wordpress.zip' 'https://pl.wordpress.org/wordpress-7.2-pl_PL.zip' '3AAD376B9707AB284AF4010E8F01B9B64096709495B3EAF18C2F325E04C5E630'
    Get-LocalPackage 'woocommerce.zip' 'https://downloads.wordpress.org/plugin/woocommerce.11.3.2.zip' 'FC14C4F29B37CE23074BDDD243784DCFFDD4F991CFE87C24C2A5FF3278881455'
    Get-LocalPackage 'pl_PL.zip' 'https://downloads.wordpress.org/translation/plugin/woocommerce/11.3.2/pl_PL.zip' '439595544F6FC14B0B16ABB591DBD2A175DF65E6000062A683D9CFCEFF0E9B23'
    Get-LocalPackage 'wp-cli.phar' 'https://github.com/wp-cli/wp-cli/releases/download/v3.0.1/wp-cli-3.0.1.phar' '9FA301A5A49818ABC77F5A0C70656978487CEFC53150C1ABC3AC2562D733A161'
    if (!(Test-Path -LiteralPath "$wp\wp-load.php")) {
        New-Item -ItemType Directory -Force -Path $wp | Out-Null
        & tar.exe -xf "$packages\wordpress.zip" -C $wp --strip-components 1
        if ($LASTEXITCODE) { throw 'Blad rozpakowania WordPress.' }
    }
    $content = "$wp\wp-content"
    if (!(Test-Path -LiteralPath "$content\plugins\woocommerce\woocommerce.php")) {
        & tar.exe -xf "$packages\woocommerce.zip" -C "$content\plugins"
        if ($LASTEXITCODE) { throw 'Blad rozpakowania WooCommerce.' }
    }
    New-Item -ItemType Directory -Force -Path "$content\languages\plugins","$content\mu-plugins" | Out-Null
    & tar.exe -xf "$packages\pl_PL.zip" -C "$content\languages\plugins"
    if ($LASTEXITCODE) { throw 'Blad tlumaczenia.' }
}

function Initialize-LocalDatabase {
    if (!(Test-Path -LiteralPath "$root\private.json")) {
        if (Test-Path -LiteralPath "$root\data") { throw 'Brak danych dostepowych do istniejacej bazy.' }
        $settings = @{db=New-LocalSecret; salt=New-LocalSecret; shutdown=New-LocalSecret; root=New-LocalSecret}
        [IO.File]::WriteAllText("$root\private.json", ($settings | ConvertTo-Json))
        [IO.File]::WriteAllText("$root\haslo-panelu.txt", (New-LocalSecret))
    }
    $credentials = Get-Content -Raw -LiteralPath "$root\private.json" | ConvertFrom-Json
    [IO.File]::WriteAllText("$root\shutdown.ini", @"
[client]
host=127.0.0.1
port=13316
user=cw_stop
password=$($credentials.shutdown)
"@)
    if (!(Test-Path -LiteralPath "$root\data\mysql")) {
        & $mysql --no-defaults --initialize "--datadir=$root\data" "--log-error=$root\init.log"
        if ($LASTEXITCODE) { throw "Blad inicjalizacji MySQL. Zobacz $root\init.log" }
    }
    if (!(Test-Path -LiteralPath "$root\database.ready")) {
        [IO.File]::WriteAllText("$root\init.sql", @"
ALTER USER 'root'@'localhost' IDENTIFIED BY '$($credentials.root)';
CREATE DATABASE IF NOT EXISTS cydrowin CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS 'cydrowin'@'127.0.0.1' IDENTIFIED BY '$($credentials.db)';
GRANT ALL ON cydrowin.* TO 'cydrowin'@'127.0.0.1';
CREATE USER IF NOT EXISTS 'cw_stop'@'127.0.0.1' IDENTIFIED BY '$($credentials.shutdown)';
GRANT SHUTDOWN ON *.* TO 'cw_stop'@'127.0.0.1';
"@)
    }
}

function Start-LocalDatabase {
    $options = @('--no-defaults', '--bind-address=127.0.0.1', '--port=13316', '--mysqlx=OFF',
        '--innodb-buffer-pool-size=64M', '--performance-schema=OFF', "--datadir=`"$root\data`"", '--console')
    if (Test-Path -LiteralPath "$root\init.sql") { $options += "--init-file=`"$root\init.sql`"" }
    Start-LocalProcess $mysql $options
    for ($i=0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 500
        if (!(Get-LocalProcess 'mysqld')) { throw "MySQL nie dziala. Zobacz $root\mysqld.log" }
        # Windows PowerShell 5 treats a transient connection refusal as an error record.
        $previous = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            & "$bin\mysql.exe" "--defaults-file=$root\shutdown.ini" --connect-timeout=1 --execute="SELECT 1" 2>$null | Out-Null
            $ready = $LASTEXITCODE -eq 0
        } finally { $ErrorActionPreference = $previous }
        if ($ready) {
            if (Test-Path -LiteralPath "$root\init.sql") {
                New-Item -ItemType File -Path "$root\database.ready" -Force | Out-Null
                Remove-Item -LiteralPath "$root\init.sql"
            }
            return
        }
    }
    throw "Brak odpowiedzi MySQL. Zobacz $root\mysqld.log"
}

function Invoke-LocalWp {
    & $php -c "$root\php.ini" "$packages\wp-cli.phar" "--path=$wp" --no-color @args
    if ($LASTEXITCODE) { throw "Blad WP-CLI: $args" }
}

if ($Action -eq 'Status') {
    foreach ($service in 'mysqld','php') {
        $p = Get-LocalProcess $service
        if ($p) { "$service - PID $($p.Id)" } else { "$service - zatrzymany" }
    }
    return
}
if ($Action -eq 'Stop') {
    $web = Get-LocalProcess 'php'
    if ($web) { Stop-Process -InputObject $web }
    $db = Get-LocalProcess 'mysqld'
    if ($db) {
        & "$bin\mysqladmin.exe" "--defaults-file=$root\shutdown.ini" shutdown
        if ($LASTEXITCODE) { throw 'Nie udalo sie zatrzymac lokalnej bazy.' }
        if (!$db.WaitForExit(30000)) { throw 'MySQL nadal konczy prace.' }
    }
    return
}
if ($Action -eq 'Setup') {
    New-Item -ItemType Directory -Force -Path $packages | Out-Null
    Install-LocalPackages
    Initialize-LocalDatabase
}
if (!(Test-Path -LiteralPath "$wp\wp-load.php") -or !(Test-Path -LiteralPath "$root\private.json") -or
    ($Action -eq 'Start' -and !(Test-Path -LiteralPath "$root\catalog.ready"))) {
    throw 'Najpierw uruchom backend\local.ps1 Setup.'
}

$ext = Join-Path (Split-Path $php) 'ext'
[IO.File]::WriteAllText("$root\php.ini", @"
extension_dir="$ext"
extension=mysqli
extension=mbstring
extension=openssl
extension=curl
extension=fileinfo
extension=gd
extension=intl
extension=zip
extension=sodium
date.timezone=Europe/Warsaw
memory_limit=512M
max_execution_time=120
upload_max_filesize=16M
post_max_size=20M
display_errors=Off
log_errors=On
error_log="$root\php-errors.log"
opcache.enable_cli=1
"@)
Copy-Item -LiteralPath "$PSScriptRoot\wp-config-local.php" -Destination "$wp\wp-config.php"
Copy-Item -LiteralPath "$PSScriptRoot\cydrowin-catalog.php" -Destination "$wp\wp-content\mu-plugins\cydrowin-catalog.php"
Copy-Item -LiteralPath "$PSScriptRoot\cydrowin-orders.php" -Destination "$wp\wp-content\mu-plugins\cydrowin-orders.php"
Copy-Item -LiteralPath "$PSScriptRoot\cydrowin-payu.php" -Destination "$wp\wp-content\mu-plugins\cydrowin-payu.php"
Start-LocalDatabase
if ($Action -eq 'Setup') {
    $env:CYDROWIN_PROJECT = $project
    & $php -c "$root\php.ini" "$packages\wp-cli.phar" "--path=$wp" core is-installed
    if ($LASTEXITCODE) {
        (Get-Content -LiteralPath "$root\haslo-panelu.txt" -Raw) | & $php -c "$root\php.ini" "$packages\wp-cli.phar" "--path=$wp" core install `
            "--url=$url/zaplecze" '--title=Cydrowin' --admin_user=katalog --admin_email=katalog@example.invalid --skip-email --prompt=admin_password | Out-Null
        if ($LASTEXITCODE) { throw 'Blad instalacji WordPress.' }
    }
    Invoke-LocalWp plugin activate woocommerce
    Invoke-LocalWp eval-file "$PSScriptRoot\setup.php"
    Invoke-LocalWp eval-file "$PSScriptRoot\seed.php"
    New-Item -ItemType File -Path "$root\catalog.ready" -Force | Out-Null
}
Start-LocalProcess $php @('-c', "`"$root\php.ini`"", '-S', '127.0.0.1:18780', '-t', "`"$root\www`"", "`"$PSScriptRoot\local-router.php`"")
Start-Sleep -Milliseconds 500
if (!(Get-LocalProcess 'php')) { throw "Serwer nie dziala. Zobacz $root\php.log" }
# A cold WordPress and WooCommerce load on Windows can take more than 30 s.
$catalog = & curl.exe --max-time 125 --retry 2 --retry-connrefused -fsS "$url/zaplecze/?rest_route=/cydrowin/v1/products" | ConvertFrom-Json
if ($LASTEXITCODE -or $catalog.currency -ne 'PLN' -or $null -eq $catalog.products) {
    throw "Katalog nie odpowiada. Zobacz $root\php-errors.log"
}
Write-Output "Sklep: $url/sklep.html"
Write-Output "Panel: $url/zaplecze/wp-admin/edit.php?post_type=product"
Write-Output "Zamowienia testowe: $url/zaplecze/wp-admin/admin.php?page=wc-orders"
Write-Output "Login: katalog. Haslo poczatkowe: $root\haslo-panelu.txt"
