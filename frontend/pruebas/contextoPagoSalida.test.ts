// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest'
import {
  guardarContextoPagoSalida,
  recuperarContextoPagoSalida,
  eliminarContextoPagoSalida,
  type ContextoPagoSalida,
} from '../src/carril/contextoPagoSalida'

const CLAVE = 'parqueadero-pago-salida'

function crearContexto(): ContextoPagoSalida {
  return {
    transaccionId: 'transaccion-001',
    cobroId: 'cobro-001',
    salida: {
      autorizado: false,
      barrera: 'CERRADA',
      motivo: 'COBRO PENDIENTE',
      placa: 'TST054',
      tipoVehiculo: 'CARRO',
      espacioLiberado: null,
      minutosDentro: 15,
      cobrosPendientes: [
        {
          id: 'cobro-001',
          valor: 8000,
          franja: 'DIURNA',
          estado: 'PENDIENTE',
          diaOperativo: '2026-11-29',
        },
      ],
    },
  }
}

describe('Contexto del pago digital en el carril de salida', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('devuelve null cuando no existe un contexto', () => {
    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('guarda el contexto en sessionStorage', () => {
    const contexto = crearContexto()

    guardarContextoPagoSalida(contexto)

    expect(
      JSON.parse(sessionStorage.getItem(CLAVE)!)
    ).toEqual(contexto)
  })

  it('recupera correctamente el contexto guardado', () => {
    const contexto = crearContexto()

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toEqual(contexto)
  })

  it('conserva la placa del vehiculo seleccionado', () => {
    guardarContextoPagoSalida(crearContexto())

    expect(
      recuperarContextoPagoSalida()?.salida.placa
    ).toBe('TST054')
  })

  it('conserva el identificador de la transaccion', () => {
    guardarContextoPagoSalida(crearContexto())

    expect(
      recuperarContextoPagoSalida()?.transaccionId
    ).toBe('transaccion-001')
  })

  it('conserva el cobro pendiente y su valor', () => {
    guardarContextoPagoSalida(crearContexto())

    const recuperado = recuperarContextoPagoSalida()

    expect(recuperado?.cobroId).toBe('cobro-001')
    expect(
      recuperado?.salida.cobrosPendientes[0]?.valor
    ).toBe(8000)
  })

  it('reemplaza el contexto al iniciar otro intento', () => {
    guardarContextoPagoSalida(crearContexto())

    const nuevo = crearContexto()
    nuevo.transaccionId = 'transaccion-002'

    guardarContextoPagoSalida(nuevo)

    expect(
      recuperarContextoPagoSalida()?.transaccionId
    ).toBe('transaccion-002')
  })

  it('elimina correctamente el contexto', () => {
    guardarContextoPagoSalida(crearContexto())

    eliminarContextoPagoSalida()

    expect(sessionStorage.getItem(CLAVE)).toBeNull()
    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('descarta contenido JSON invalido', () => {
    sessionStorage.setItem(CLAVE, '{json-invalido')

    expect(recuperarContextoPagoSalida()).toBeNull()
    expect(sessionStorage.getItem(CLAVE)).toBeNull()
  })

  it('descarta un contexto sin identificador de transaccion', () => {
    const contexto = crearContexto()
    contexto.transaccionId = ''

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toBeNull()
    expect(sessionStorage.getItem(CLAVE)).toBeNull()
  })

  it('descarta un contexto sin identificador de cobro', () => {
    const contexto = crearContexto()
    contexto.cobroId = ''

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('descarta un contexto sin placa', () => {
    const contexto = crearContexto()
    contexto.salida.placa = ''

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('descarta un contexto cuya salida ya fue autorizada', () => {
    const contexto = crearContexto()
    contexto.salida.autorizado = true

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('descarta un contexto sin cobros pendientes', () => {
    const contexto = crearContexto()
    contexto.salida.cobrosPendientes = []

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('descarta un cobro que no pertenece al contexto', () => {
    const contexto = crearContexto()
    contexto.cobroId = 'cobro-diferente'

    guardarContextoPagoSalida(contexto)

    expect(recuperarContextoPagoSalida()).toBeNull()
    expect(sessionStorage.getItem(CLAVE)).toBeNull()
  })

  it('descarta una estructura de cobros invalida', () => {
    const contexto = crearContexto()

    sessionStorage.setItem(
      CLAVE,
      JSON.stringify({
        ...contexto,
        salida: {
          ...contexto.salida,
          cobrosPendientes: null,
        },
      }),
    )

    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('descarta un contexto nulo almacenado', () => {
    sessionStorage.setItem(CLAVE, 'null')

    expect(recuperarContextoPagoSalida()).toBeNull()
    expect(sessionStorage.getItem(CLAVE)).toBeNull()
  })
})
