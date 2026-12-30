#!/bin/bash
# Pruebas locales: Postgres con un stub mínimo de Supabase.
# Uso: PG="psql -h HOST -p PUERTO -U postgres" STUB=ruta/supabase_stub.sql tests/correr.sh
set -e
cd "$(dirname "$0")/.."
P="${PG:-psql -U postgres} -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists trazo_pruebas" -c "create database trazo_pruebas"
$P -d trazo_pruebas -f "${STUB:?Falta STUB}" >/dev/null
$P -d trazo_pruebas -f 01_base.sql >/dev/null
# Superadmin antes de 02 (igual que en producción: así queda como propietario de Trazo).
$P -d trazo_pruebas -c "insert into auth.users (id, email) values ('a0000000-0000-0000-0000-000000000001', 'super@trazo.co'); insert into public.admins values ('a0000000-0000-0000-0000-000000000001');"
$P -d trazo_pruebas -f 02_trazo.sql >/dev/null 2>&1
$P -d trazo_pruebas -f 03_publico.sql >/dev/null
$P -d trazo_pruebas -f tests/trazo.test.sql 2>&1 | grep -E "OK|FALLA|ERROR|PASARON" 
