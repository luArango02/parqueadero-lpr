// @vitest-environment jsdom

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  mount,
  flushPromises,
  type VueWrapper,
} from '@vue/test-utils'

import CarrilSalida from '../src/views/CarrilSalida.vue'

import {
  guardarSesion,
  cerrarSesion,
} from '../src/admin/sesion'

import {
  guardarContextoPagoSalida,
  recuperarContextoPagoSalida,
} from '../src/carril/contextoPagoSalida'

import type {
  ResultadoSalida,
  PagoDigitalConsultado,
  PagoDigitalIniciado,
} from '../src/services/api'

const mocks = vi.hoisted(() => ({
  consultar: vi.fn(),
  iniciar: vi.fn(),
  salida: vi.fn(),
  salidaManual: vi.fn(),
  efectivo: vi.fn(),
  navegar: vi.fn(),
}))

vi.mock('../src/services/api', () => ({
  consultarPagoDigital: mocks.consultar,
  iniciarPagoDigital: mocks.iniciar,
  registrarSalida: mocks.salida,
  registrarSalidaManual: mocks.salidaManual,
  registrarPagoEfectivo: mocks.efectivo,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({
    fullPath: '/carril/salida',
  }),
  useRouter: () => ({
    push: mocks.navegar,
  }),
}))

vi.mock('../src/tiempoReal/useTiempoReal', () => ({
  useTiempoReal: () => ({
    alEvento: vi.fn(),
    alReconectar: vi.fn(),
  }),
}))

let wrapper: VueWrapper | undefined

function crearSalida(
    cambios: Partial<ResultadoSalida> = {},
): ResultadoSalida {
  return {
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
    ...cambios,
  }
}

function crearSalidaAutorizada(): ResultadoSalida {
  return crearSalida({
    autorizado: true,
    barrera: 'ABIERTA',
    motivo: 'SALIDA AUTORIZADA',
    espacioLiberado: 'A-03',
    cobrosPendientes: [],
  })
}

function crearPago(
    cambios: Partial<PagoDigitalConsultado> = {},
): PagoDigitalConsultado {
  return {
    id: 'transaccion-001',
    cobroId: 'cobro-001',
    proveedor: 'WOMPI',
    modo: 'MOCK',
    referencia: 'PARQ-PRUEBA-001',
    transaccionExternaId: 'MOCK-001',
    estado: 'APROBADA',
    medio: 'TARJETA',
    valorEnCentavos: '800000',
    moneda: 'COP',
    creadoEn: '2026-11-29T12:00:00.000Z',
    actualizadoEn: '2026-11-29T12:01:00.000Z',
    expiraEn: '2099-12-31T23:59:59.000Z',
    finalizadoEn: '2026-11-29T12:01:00.000Z',
    estadoCobro: 'PAGADO',
    ...cambios,
  }
}

function crearInicio(
    cambios: Partial<PagoDigitalIniciado> = {},
): PagoDigitalIniciado {
  return {
    transaccionId: 'transaccion-002',
    cobroId: 'cobro-001',
    proveedor: 'WOMPI',
    modo: 'MOCK',
    referencia: 'PARQ-PRUEBA-002',
    urlCheckout:
        'http://localhost:5174/checkout-simulado?transaccionId=transaccion-002',
    valorEnCentavos: '800000',
    moneda: 'COP',
    expiraEn: '2099-12-31T23:59:59.000Z',
    estado: 'INICIADA',
    ...cambios,
  }
}

function guardarContexto(
    salida: ResultadoSalida = crearSalida(),
) {
  guardarContextoPagoSalida({
    transaccionId: 'transaccion-001',
    cobroId: 'cobro-001',
    salida,
  })
}

async function montar() {
  wrapper = mount(CarrilSalida, {
    global: {
      stubs: {
        FormularioLectura: true,
        CorreccionManual: true,
        IndicadorBarrera: true,
        ResumenCupos: true,
        RouterLink: true,
      },
    },
  })

  await flushPromises()

  return wrapper
}

function buscarBoton(
    vista: VueWrapper,
    texto: string,
) {
  return vista.findAll('button').find(
      (boton) => boton.text().includes(texto),
  )
}

describe('Recuperacion de pagos en el carril de salida', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    cerrarSesion()
    sessionStorage.clear()

    guardarSesion('token-de-prueba', {
      id: 'operador-001',
      nombre: 'Operador de pruebas',
      email: 'operador@example.test',
      rol: 'OPERADOR',
    })

    guardarContexto()

    mocks.consultar.mockResolvedValue(crearPago())
    mocks.salidaManual.mockResolvedValue(
        crearSalidaAutorizada(),
    )
    mocks.salida.mockResolvedValue(
        crearSalidaAutorizada(),
    )
    mocks.efectivo.mockResolvedValue({})
    mocks.iniciar.mockResolvedValue(crearInicio())
    mocks.navegar.mockResolvedValue(undefined)
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    cerrarSesion()
    sessionStorage.clear()
  })

  it('recupera la transaccion al cargar el carril', async () => {
    await montar()

    expect(mocks.consultar).toHaveBeenCalledWith(
        'transaccion-001',
    )
  })

  it('conserva la placa sin solicitar otra lectura', async () => {
    const vista = await montar()

    expect(
        vista.get('.vehiculo-recuperado .placa').text(),
    ).toBe('TST054')

    expect(
        vista.find('formulario-lectura-stub').exists(),
    ).toBe(false)
  })

  it('muestra el resumen del pago aprobado', async () => {
    const vista = await montar()

    const resumen = vista.get('.resumen-pago.confirmado')

    expect(resumen.text()).toContain('Pago confirmado')
    expect(resumen.text()).toContain('TARJETA')
    expect(resumen.text()).toContain('APROBADA')
    expect(resumen.text()).toContain('PAGADO')
    expect(resumen.text()).toContain('PARQ-PRUEBA-001')
  })

  it('mantiene cerrada la barrera antes de autorizar', async () => {
    const vista = await montar()

    expect(
        vista.get('indicador-barrera-stub').attributes('estado'),
    ).toBe('CERRADA')

    expect(mocks.salidaManual).not.toHaveBeenCalled()
    expect(mocks.salida).not.toHaveBeenCalled()
  })

  it('elimina el cobro pagado de las obligaciones visibles', async () => {
    const vista = await montar()

    expect(vista.find('.total').exists()).toBe(false)

    expect(
        buscarBoton(vista, 'Recibir pago en efectivo'),
    ).toBeUndefined()
  })

  it('permite autorizar la salida despues del pago', async () => {
    const vista = await montar()

    const boton = buscarBoton(
        vista,
        'Autorizar salida del vehiculo',
    )

    expect(boton).toBeDefined()

    await boton!.trigger('click')
    await flushPromises()

    expect(mocks.salidaManual).toHaveBeenCalledWith(
        'TST054',
    )

    expect(
        vista.get('indicador-barrera-stub').attributes('estado'),
    ).toBe('ABIERTA')

    expect(vista.text()).toContain('A-03')
  })

  it('elimina el contexto despues de autorizar la salida', async () => {
    const vista = await montar()

    await buscarBoton(
        vista,
        'Autorizar salida del vehiculo',
    )!.trigger('click')

    await flushPromises()

    expect(recuperarContextoPagoSalida()).toBeNull()

    expect(
        vista.find('.vehiculo-recuperado').exists(),
    ).toBe(false)
  })

  it('conserva el contexto si el backend deniega la salida', async () => {
    mocks.salidaManual.mockResolvedValue(
        crearSalida({
          motivo: 'SALIDA DENEGADA',
          cobrosPendientes: [],
        }),
    )

    const vista = await montar()

    await buscarBoton(
        vista,
        'Autorizar salida del vehiculo',
    )!.trigger('click')

    await flushPromises()

    expect(
        vista.get('indicador-barrera-stub').attributes('estado'),
    ).toBe('CERRADA')

    expect(recuperarContextoPagoSalida()).not.toBeNull()
  })

  it.each([
    ['RECHAZADA', 'Pago rechazado', 'fallido'],
    ['ANULADA', 'Pago anulado', 'advertencia'],
    ['ERROR', 'Error en el pago', 'fallido'],
    ['EXPIRADA', 'Intento vencido', 'advertencia'],
  ] as const)(
      'recupera correctamente un pago %s',
      async (estado, titulo, clase) => {
        mocks.consultar.mockResolvedValue(
            crearPago({
              estado,
              estadoCobro: 'PENDIENTE',
            }),
        )

        const vista = await montar()

        expect(
            vista.get(`.resumen-pago.${clase}`).text(),
        ).toContain(titulo)

        expect(vista.find('.total').exists()).toBe(true)

        expect(
            buscarBoton(vista, 'Pago digital'),
        ).toBeDefined()

        expect(
            buscarBoton(vista, 'Recibir pago en efectivo'),
        ).toBeDefined()

        expect(
            buscarBoton(vista, 'Autorizar salida del vehiculo'),
        ).toBeUndefined()

        expect(
            buscarBoton(vista, 'Actualizar estado del pago'),
        ).toBeUndefined()

        expect(
            vista.get('indicador-barrera-stub').attributes('estado'),
        ).toBe('CERRADA')
      },
  )

  it.each(['INICIADA', 'PENDIENTE'] as const)(
      'mantiene bloqueada la salida con un pago %s',
      async (estado) => {
        mocks.consultar.mockResolvedValue(
            crearPago({
              estado,
              estadoCobro: 'PENDIENTE',
            }),
        )

        const vista = await montar()

        expect(
            buscarBoton(vista, 'Autorizar salida del vehiculo'),
        ).toBeUndefined()

        expect(
            buscarBoton(vista, 'Actualizar estado del pago'),
        ).toBeDefined()

        expect(vista.find('.total').exists()).toBe(true)
      },
  )

  it('actualiza un pago pendiente que pasa a aprobado', async () => {
    mocks.consultar.mockResolvedValue(
        crearPago({
          estado: 'PENDIENTE',
          estadoCobro: 'PENDIENTE',
        }),
    )

    const vista = await montar()

    mocks.consultar.mockResolvedValue(crearPago())

    await buscarBoton(
        vista,
        'Actualizar estado del pago',
    )!.trigger('click')

    await flushPromises()

    expect(
        vista.find('.resumen-pago.confirmado').exists(),
    ).toBe(true)

    expect(
        buscarBoton(vista, 'Autorizar salida del vehiculo'),
    ).toBeDefined()
  })

  it('no autoriza directamente si existen otros cobros', async () => {
    const salida = crearSalida()

    salida.cobrosPendientes.push({
      ...salida.cobrosPendientes[0]!,
      id: 'cobro-002',
      valor: 5000,
    })

    guardarContexto(salida)

    const vista = await montar()

    expect(vista.findAll('.cobro')).toHaveLength(1)

    expect(
        buscarBoton(vista, 'Autorizar salida del vehiculo'),
    ).toBeUndefined()

    expect(
        buscarBoton(vista, 'Pago digital'),
    ).toBeDefined()
  })

  it.each([
    { id: 'transaccion-distinta' },
    { cobroId: 'cobro-distinto' },
    { modo: 'SANDBOX' as const },
  ])(
      'rechaza una transaccion incompatible: %j',
      async (cambios) => {
        mocks.consultar.mockResolvedValue(
            crearPago(cambios),
        )

        const vista = await montar()

        expect(vista.get('.error').text()).toContain(
            'no coincide',
        )

        expect(
            vista.find('.resumen-pago').exists(),
        ).toBe(false)

        expect(mocks.salidaManual).not.toHaveBeenCalled()
      },
  )

  it('muestra un error si falla la consulta del pago', async () => {
    mocks.consultar.mockRejectedValue(
        new Error('Servicio no disponible'),
    )

    const vista = await montar()

    expect(vista.get('.error').text()).toContain(
        'Servicio no disponible',
    )

    expect(
        buscarBoton(vista, 'Recuperar pago'),
    ).toBeDefined()
  })

  it('permite recuperar el pago despues de un error', async () => {
    mocks.consultar.mockRejectedValue(
        new Error('Error de comunicacion'),
    )

    const vista = await montar()

    mocks.consultar.mockResolvedValue(crearPago())

    await buscarBoton(
        vista,
        'Recuperar pago',
    )!.trigger('click')

    await flushPromises()

    expect(
        vista.find('.resumen-pago.confirmado').exists(),
    ).toBe(true)
  })

  it('limpia el contexto al seleccionar otro vehiculo', async () => {
    const vista = await montar()

    await buscarBoton(
        vista,
        'Seleccionar otro vehiculo',
    )!.trigger('click')

    expect(recuperarContextoPagoSalida()).toBeNull()

    expect(
        vista.find('formulario-lectura-stub').exists(),
    ).toBe(true)

    expect(vista.find('.resumen-pago').exists()).toBe(false)
  })

  it('no recupera pagos sin una sesion iniciada', async () => {
    cerrarSesion()

    const vista = await montar()

    expect(mocks.consultar).not.toHaveBeenCalled()

    expect(vista.find('.resumen-pago').exists()).toBe(false)
  })

  it('impide solicitar dos salidas simultaneas', async () => {
    let resolver!: (salida: ResultadoSalida) => void

    mocks.salidaManual.mockReturnValue(
        new Promise<ResultadoSalida>((resolve) => {
          resolver = resolve
        }),
    )

    const vista = await montar()

    const boton = buscarBoton(
        vista,
        'Autorizar salida del vehiculo',
    )!

    await boton.trigger('click')

    expect(boton.attributes('disabled')).toBeDefined()

    await boton.trigger('click')

    expect(mocks.salidaManual).toHaveBeenCalledTimes(1)

    resolver(crearSalidaAutorizada())

    await flushPromises()

    expect(recuperarContextoPagoSalida()).toBeNull()
  })

  it('guarda el nuevo contexto antes de navegar al checkout', async () => {
    mocks.consultar.mockResolvedValue(
        crearPago({
          estado: 'RECHAZADA',
          estadoCobro: 'PENDIENTE',
        }),
    )

    mocks.navegar.mockImplementation(async () => {
      expect(
          recuperarContextoPagoSalida()?.transaccionId,
      ).toBe('transaccion-002')
    })

    const vista = await montar()

    await buscarBoton(
        vista,
        'Pago digital',
    )!.trigger('click')

    await flushPromises()

    expect(mocks.iniciar).toHaveBeenCalledWith(
        'cobro-001',
    )

    expect(mocks.navegar).toHaveBeenCalledWith(
        '/checkout-simulado?transaccionId=transaccion-002',
    )

    expect(
        recuperarContextoPagoSalida()?.salida.placa,
    ).toBe('TST054')
  })

  it('rechaza una URL de checkout no permitida', async () => {
    mocks.consultar.mockResolvedValue(
        crearPago({
          estado: 'RECHAZADA',
          estadoCobro: 'PENDIENTE',
        }),
    )

    mocks.iniciar.mockResolvedValue(
        crearInicio({
          urlCheckout:
              'https://example.test/checkout-simulado',
        }),
    )

    const vista = await montar()

    await buscarBoton(
        vista,
        'Pago digital',
    )!.trigger('click')

    await flushPromises()

    expect(vista.get('.error').text()).toContain(
        'La URL del simulador no es válida',
    )

    expect(mocks.navegar).not.toHaveBeenCalled()
  })

  it('limpia el contexto al pagar en efectivo tras un rechazo', async () => {
    mocks.consultar.mockResolvedValue(
        crearPago({
          estado: 'RECHAZADA',
          estadoCobro: 'PENDIENTE',
        }),
    )

    const vista = await montar()

    await buscarBoton(
        vista,
        'Recibir pago en efectivo',
    )!.trigger('click')

    await flushPromises()

    expect(mocks.efectivo).toHaveBeenCalledTimes(1)

    expect(mocks.efectivo).toHaveBeenCalledWith(
        'cobro-001',
        expect.any(String),
    )

    expect(mocks.salida).toHaveBeenCalledWith(
        'TST054',
        1,
    )

    expect(recuperarContextoPagoSalida()).toBeNull()

    expect(vista.find('.resumen-pago').exists()).toBe(false)

    expect(
        vista.get('indicador-barrera-stub').attributes('estado'),
    ).toBe('ABIERTA')
  })

  it('conserva el contexto si falla el pago en efectivo', async () => {
    mocks.consultar.mockResolvedValue(
        crearPago({
          estado: 'RECHAZADA',
          estadoCobro: 'PENDIENTE',
        }),
    )

    mocks.efectivo.mockRejectedValue(
        new Error('No se pudo registrar el efectivo'),
    )

    const vista = await montar()

    await buscarBoton(
        vista,
        'Recibir pago en efectivo',
    )!.trigger('click')

    await flushPromises()

    expect(mocks.salida).not.toHaveBeenCalled()

    expect(recuperarContextoPagoSalida()).not.toBeNull()

    expect(vista.get('.error').text()).toContain(
        'No se pudo registrar el efectivo',
    )

    expect(
        vista.get('indicador-barrera-stub').attributes('estado'),
    ).toBe('CERRADA')
  })

  it('no recupera un pago anterior despues de una salida en efectivo', async () => {
    mocks.consultar.mockResolvedValue(
        crearPago({
          estado: 'RECHAZADA',
          estadoCobro: 'PENDIENTE',
        }),
    )

    const vista = await montar()

    await buscarBoton(
        vista,
        'Recibir pago en efectivo',
    )!.trigger('click')

    await flushPromises()

    vista.unmount()
    wrapper = undefined

    mocks.consultar.mockClear()

    const nuevaVista = await montar()

    expect(mocks.consultar).not.toHaveBeenCalled()

    expect(
        nuevaVista.find('.resumen-pago').exists(),
    ).toBe(false)
  })
  it.each(['INICIADA', 'PENDIENTE'] as const)('recupera un intento %s cuya vigencia termino', async (estado) => {
    mocks.consultar.mockResolvedValue(crearPago({ estado, estadoCobro: 'PENDIENTE', expiraEn: '2000-01-01T00:00:00.000Z' }))
    const vista = await montar()
    const resumen = vista.get('.resumen-pago.advertencia')
    expect(resumen.text()).toContain('Intento vencido')
    expect(resumen.text()).toContain('VENCIDA')
    expect(resumen.text()).toContain(estado)
    expect(vista.find('.total').exists()).toBe(true)
    expect(buscarBoton(vista, 'Pago digital')).toBeDefined()
    expect(buscarBoton(vista, 'Recibir pago en efectivo')).toBeDefined()
    expect(buscarBoton(vista, 'Actualizar estado del pago')).toBeUndefined()
    expect(buscarBoton(vista, 'Autorizar salida del vehiculo')).toBeUndefined()
    expect(vista.get('indicador-barrera-stub').attributes('estado')).toBe('CERRADA')
    expect(mocks.salidaManual).not.toHaveBeenCalled()
    expect(mocks.salida).not.toHaveBeenCalled()
  })
  it('conserva un pago aprobado aunque su fecha de vigencia haya terminado', async () => {
    mocks.consultar.mockResolvedValue(crearPago({ estado: 'APROBADA', estadoCobro: 'PAGADO', expiraEn: '2000-01-01T00:00:00.000Z' }))
    const vista = await montar()
    expect(vista.find('.resumen-pago.confirmado').exists()).toBe(true)
    expect(buscarBoton(vista, 'Autorizar salida del vehiculo')).toBeDefined()
    expect(vista.find('.resumen-pago.advertencia').exists()).toBe(false)
  })
})
