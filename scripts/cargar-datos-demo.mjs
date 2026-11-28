// Deja el parqueadero con algunos espacios ocupados para la demo, usando la API real
// (así pasan por las mismas reglas que en la operación: cobros, espacios y eventos).
//
// Uso, con el backend corriendo:   node scripts/cargar-datos-demo.mjs
// Otra URL:                        node scripts/cargar-datos-demo.mjs http://localhost:3000

const API = `${process.argv[2] ?? 'http://localhost:3000'}/api`

async function pedir(metodo, ruta, cuerpo, token) {
  const respuesta = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  const datos = await respuesta.json()
  if (!respuesta.ok) throw new Error(`${metodo} ${ruta}: ${datos.message ?? respuesta.status}`)
  return datos
}

const { accessToken } = await pedir('POST', '/auth/login', {
  email: 'operador@parqueadero.local',
  password: 'Operador123*',
})

// Tres carros y una moto adentro; uno de los carros ya pagó (pase vigente).
const placas = ['KTR482', 'MNP731', 'HGF205', 'QWE18D']
for (const placa of placas) {
  const r = await pedir('POST', '/accesos/ingreso', { placa, confianza: 0.95 })
  console.log(`${placa}: ${r.barrera} · ${r.motivo}${r.espacio ? ` · ${r.espacio}` : ''}`)
}

const { cobroId } = await pedir('GET', '/pases/KTR482', undefined, accessToken)
if (cobroId) {
  await pedir('POST', '/pagos/efectivo', { cobroId, referencia: `EFECTIVO-${cobroId}` }, accessToken)
  console.log('KTR482: cobro pagado (pase vigente)')
}

console.log('Listo: abra el Mapa o el Panel para ver los espacios ocupados.')
