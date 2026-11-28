# Restaura la base de datos desde un archivo .sql (un respaldo o database\parqueadero.sql).
# Uso, desde la raíz del proyecto y con Docker encendido:
#   .\scripts\restaurar.ps1 -Archivo respaldos\respaldo-20261128-1530.sql
# Reemplaza todos los datos actuales.

param(
  [Parameter(Mandatory = $true)]
  [string]$Archivo
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $Archivo)) {
  throw "No existe el archivo $Archivo"
}

$env_ = @{}
Get-Content .env | Where-Object { $_ -match '^\s*([A-Z_]+)\s*=\s*(.*)$' } | ForEach-Object {
  $env_[$Matches[1]] = $Matches[2].Trim().Trim('"')
}

# El backend se detiene mientras tanto para que no tenga tablas abiertas.
docker compose stop backend
docker cp $Archivo parqueadero-db:/tmp/restaurar.sql
docker exec parqueadero-db psql -U $env_.POSTGRES_USER -d $env_.POSTGRES_DB -v ON_ERROR_STOP=1 -q -f /tmp/restaurar.sql
docker compose start backend

Write-Host "Base restaurada desde $Archivo"
