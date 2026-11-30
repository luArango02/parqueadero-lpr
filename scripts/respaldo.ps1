# Copia de seguridad de la base de datos del parqueadero (contenedor parqueadero-db).
# Uso, desde la raíz del proyecto y con Docker encendido:   .\scripts\respaldo.ps1
# Deja el archivo en la carpeta respaldos\ (no se sube a Git).

$ErrorActionPreference = 'Stop'

# Usuario y base salen del .env, igual que en docker-compose.yml.
$env_ = @{}
Get-Content .env | Where-Object { $_ -match '^\s*([A-Z_]+)\s*=\s*(.*)$' } | ForEach-Object {
  $env_[$Matches[1]] = $Matches[2].Trim().Trim('"')
}

$fecha = Get-Date -Format 'yyyyMMdd-HHmm'
$archivo = "respaldos\respaldo-$fecha.sql"
New-Item -ItemType Directory -Force -Path respaldos | Out-Null

# pg_dump escribe dentro del contenedor y luego se copia: así el archivo no cambia de codificación en Windows.
docker exec parqueadero-db pg_dump -U $env_.POSTGRES_USER -d $env_.POSTGRES_DB --clean --if-exists --no-owner -f /tmp/respaldo.sql
docker cp parqueadero-db:/tmp/respaldo.sql $archivo

Write-Host "Respaldo guardado en $archivo"
