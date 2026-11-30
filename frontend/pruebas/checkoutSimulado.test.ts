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

import CheckoutSimulado from '../src/views/CheckoutSimulado.vue'

import {
  guardarContextoPagoSalida,
} from '../src/carril/contextoPagoSalida'

import type {
  PagoDigitalConsultado,
} from '../src/services/api'

const mocks = vi.hoisted(() => ({
  consultar: vi.fn(),
  confirmar: vi.fn(),
  reemplazar: vi.fn(),
  query: {} as Record<string, string>,
}))

vi.mock('../src/services/api', () => ({
  consultarPagoDigital: mocks.consultar,
  confirmarPagoMock: mocks.confirmar,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({
    query: mocks.query,
  }),
  useRouter: () => ({
    replace: mocks.reemplazar,
  }),
}))

const FIRMA = 'a'.repeat(64)

let wrapper: VueWrapper | undefined

function crearTransaccion(
    cambios: Partial<PagoDigitalConsultado> = {},
): PagoDigitalConsultado {
  return {
    id: 'transaccion-001',
    cobroId: 'cobro-001',
    proveedor: 'WOMPI',
    modo: 'MOCK',
    referencia: 'PARQ-PRUEBA-001',
    transaccionExternaId: null,
    estado: 'INICIADA',
    medio: null,
    valorEnCentavos: '800000',
    moneda: 'COP',
    creadoEn: '2026-11-29T12:00:00.000Z',
    actualizadoEn: '2026-11-29T12:00:00.000Z',
    expiraEn: '2099-12-31T23:59:59.000Z',
    finalizadoEn: null,
    estadoCobro: 'PENDIENTE',
    ...cambios,
  }
}

function configurarQuery(
    transaccion: PagoDigitalConsultado,
) {
  mocks.query = {
    transaccionId: transaccion.id,
    referencia: transaccion.referencia,
    valorEnCentavos: transaccion.valorEnCentavos,
    moneda: transaccion.moneda,
    expiraEn: transaccion.expiraEn,
    modo: 'MOCK',
    firma: FIRMA,
  }
}

function guardarContexto() {
  guardarContextoPagoSalida({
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
  })
}

async function montar() {
  wrapper = mount(CheckoutSimulado, {
    global: {
      stubs: {
        RouterLink: true,
      },
    },
  })

  await flushPromises()

  return wrapper
}

describe('Checkout simulado de pagos digitales', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    sessionStorage.clear()

    const transaccion = crearTransaccion()

    configurarQuery(transaccion)
    guardarContexto()

    mocks.consultar.mockResolvedValue(transaccion)
    mocks.reemplazar.mockResolvedValue(undefined)
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    sessionStorage.clear()
  })

  it('consulta la transaccion al cargar el checkout', async () => {
    await montar()

    expect(mocks.consultar).toHaveBeenCalledWith(
        'transaccion-001',
    )
  })

  it('identifica claramente el ambiente de pruebas', async () => {
    const vista = await montar()

    expect(vista.text()).toContain('AMBIENTE DE PRUEBAS')
    expect(vista.text()).toContain(
        'No solicita datos bancarios ni realiza cargos reales',
    )
  })

  it('presenta los tres medios de pago disponibles', async () => {
    const vista = await montar()

    const medios = vista.findAll('input[type="radio"]')

    expect(medios).toHaveLength(3)

    expect(
        medios.map((medio) => medio.attributes('value')),
    ).toEqual(['TARJETA', 'PSE', 'NEQUI'])
  })

  it('presenta cuatro resultados de simulacion', async () => {
    const vista = await montar()

    expect(
        vista.findAll('.acciones button'),
    ).toHaveLength(4)
  })

  it('no permite seleccionar dejar el pago pendiente', async () => {
    const vista = await montar()

    const botones = vista
        .findAll('.acciones button')
        .map((boton) => boton.text())

    expect(botones).toEqual([
      'Simular pago aprobado',
      'Simular rechazo',
      'Anular pago',
      'Simular error',
    ])
  })

  it.each(['TARJETA', 'PSE', 'NEQUI'] as const)(
      'confirma un pago utilizando %s',
      async (medio) => {
        const vista = await montar()

        const aprobado = crearTransaccion({
          estado: 'APROBADA',
          estadoCobro: 'PAGADO',
          medio,
        })

        mocks.confirmar.mockResolvedValue(aprobado)
        mocks.consultar.mockResolvedValue(aprobado)

        await vista.get(
            `input[value="${medio}"]`,
        ).setValue(true)

        await vista.get('.acciones button.primario').trigger('click')
        await flushPromises()

        expect(mocks.confirmar).toHaveBeenCalledTimes(1)

        expect(mocks.confirmar).toHaveBeenCalledWith(
            'transaccion-001',
            {
              firma: FIRMA,
              medio,
              estado: 'APROBADA',
            },
        )

        expect(mocks.reemplazar).toHaveBeenCalledWith(
            '/carril/salida',
        )
      },
  )

  it.each([
    ['RECHAZADA', 1],
    ['ANULADA', 2],
    ['ERROR', 3],
  ] as const)(
      'regresa al carril cuando el pago termina en %s',
      async (estado, indice) => {
        const vista = await montar()

        const finalizada = crearTransaccion({
          estado,
          estadoCobro: 'PENDIENTE',
          medio: 'TARJETA',
        })

        mocks.confirmar.mockResolvedValue(finalizada)
        mocks.consultar.mockResolvedValue(finalizada)

        await vista.findAll('.acciones button')[indice]!.trigger('click')
        await flushPromises()

        expect(mocks.confirmar).toHaveBeenCalledWith(
            'transaccion-001',
            {
              firma: FIRMA,
              medio: 'TARJETA',
              estado,
            },
        )

        expect(mocks.reemplazar).toHaveBeenCalledWith(
            '/carril/salida',
        )

        expect(vista.find('.actualizar').exists()).toBe(false)
      },
  )

  it.each([
    'APROBADA',
    'RECHAZADA',
    'ANULADA',
    'ERROR',
    'EXPIRADA',
  ] as const)(
      'recupera y redirige una transaccion finalizada: %s',
      async (estado) => {
        mocks.consultar.mockResolvedValue(
            crearTransaccion({
              estado,
              estadoCobro:
                  estado === 'APROBADA'
                      ? 'PAGADO'
                      : 'PENDIENTE',
            }),
        )

        const vista = await montar()

        expect(mocks.reemplazar).toHaveBeenCalledWith(
            '/carril/salida',
        )

        expect(vista.find('.confirmacion').exists()).toBe(false)
        expect(vista.find('.actualizar').exists()).toBe(false)
        expect(mocks.confirmar).not.toHaveBeenCalled()
      },
  )

  it('no redirige una transaccion iniciada', async () => {
    await montar()

    expect(mocks.reemplazar).not.toHaveBeenCalled()
  })

  it('no redirige una transaccion pendiente', async () => {
    mocks.consultar.mockResolvedValue(
        crearTransaccion({
          estado: 'PENDIENTE',
          medio: 'PSE',
        }),
    )

    const vista = await montar()

    expect(mocks.reemplazar).not.toHaveBeenCalled()

    expect(
        vista.get('fieldset').attributes('disabled'),
    ).toBeDefined()
  })

  it('no redirige si no existe contexto del vehiculo', async () => {
    sessionStorage.clear()

    mocks.consultar.mockResolvedValue(
        crearTransaccion({
          estado: 'APROBADA',
          estadoCobro: 'PAGADO',
        }),
    )

    await montar()

    expect(mocks.reemplazar).not.toHaveBeenCalled()
  })

  it('no redirige si la transaccion no coincide con el contexto', async () => {
    const transaccion = crearTransaccion({
      id: 'transaccion-distinta',
      estado: 'APROBADA',
      estadoCobro: 'PAGADO',
    })

    configurarQuery(transaccion)
    mocks.consultar.mockResolvedValue(transaccion)

    await montar()

    expect(mocks.reemplazar).not.toHaveBeenCalled()
  })

  it('rechaza un checkout sin identificador', async () => {
    delete mocks.query.transaccionId

    const vista = await montar()

    expect(vista.get('[role="alert"]').text()).toContain(
        'identificador',
    )

    expect(mocks.consultar).not.toHaveBeenCalled()
  })

  it('rechaza una firma con formato invalido', async () => {
    mocks.query.firma = 'firma-invalida'

    const vista = await montar()

    expect(vista.get('[role="alert"]').text()).toContain(
        'firma',
    )

    expect(mocks.consultar).not.toHaveBeenCalled()
    expect(mocks.confirmar).not.toHaveBeenCalled()
  })

  it.each([
    ['referencia', 'REFERENCIA-MANIPULADA'],
    ['valorEnCentavos', '100'],
    ['moneda', 'USD'],
    ['expiraEn', '2098-01-01T00:00:00.000Z'],
    ['modo', 'SANDBOX'],
  ])(
      'rechaza la manipulacion del parametro %s',
      async (campo, valor) => {
        mocks.query[campo] = valor

        const vista = await montar()

        expect(vista.get('[role="alert"]').text()).toContain(
            'no coinciden',
        )

        expect(vista.find('.confirmacion').exists()).toBe(false)
        expect(mocks.confirmar).not.toHaveBeenCalled()
      },
  )

  it('rechaza transacciones que pertenecen a SANDBOX', async () => {
    mocks.consultar.mockResolvedValue(
        crearTransaccion({
          modo: 'SANDBOX',
        }),
    )

    const vista = await montar()

    expect(vista.get('[role="alert"]').text()).toContain(
        'entorno simulado',
    )

    expect(vista.find('.confirmacion').exists()).toBe(false)
  })

  it('impide confirmar un intento vencido', async () => {
    const vencida = crearTransaccion({
      expiraEn: '2000-01-01T00:00:00.000Z',
    })

    configurarQuery(vencida)
    mocks.consultar.mockResolvedValue(vencida)

    const vista = await montar()

    expect(vista.find('.acciones button.primario').exists()).toBe(false)
    expect(mocks.reemplazar).toHaveBeenCalledWith('/carril/salida')

    expect(vista.get('[role="alert"]').text()).toContain(
        'vencido',
    )

    expect(mocks.confirmar).not.toHaveBeenCalled()
  })

  it('muestra un error cuando falla la consulta al backend', async () => {
    mocks.consultar.mockRejectedValue(
        new Error('Servicio no disponible'),
    )

    const vista = await montar()

    expect(vista.get('[role="alert"]').text()).toContain(
        'Servicio no disponible',
    )

    expect(vista.find('.confirmacion').exists()).toBe(false)
  })

  it('permite reintentar cuando falla la confirmacion', async () => {
    mocks.confirmar.mockRejectedValue(
        new Error('Error de comunicacion'),
    )

    const vista = await montar()

    await vista.get('.acciones button.primario').trigger('click')
    await flushPromises()

    expect(vista.get('[role="alert"]').text()).toContain(
        'Error de comunicacion',
    )

    expect(
        vista.get('.acciones button.primario').attributes('disabled'),
    ).toBeUndefined()

    expect(mocks.reemplazar).not.toHaveBeenCalled()
  })

  it('impide enviar dos confirmaciones simultaneas', async () => {
    let resolver!: (valor: PagoDigitalConsultado) => void

    mocks.confirmar.mockReturnValue(
        new Promise<PagoDigitalConsultado>((resolve) => {
          resolver = resolve
        }),
    )

    const vista = await montar()

    const boton = vista.get('.acciones button.primario')

    await boton.trigger('click')

    expect(boton.attributes('disabled')).toBeDefined()

    await boton.trigger('click')

    expect(mocks.confirmar).toHaveBeenCalledTimes(1)

    const aprobado = crearTransaccion({
      estado: 'APROBADA',
      estadoCobro: 'PAGADO',
      medio: 'TARJETA',
    })

    mocks.consultar.mockResolvedValue(aprobado)

    resolver(aprobado)

    await flushPromises()

    expect(mocks.reemplazar).toHaveBeenCalledWith(
        '/carril/salida',
    )
  })
  it('regresa al carril si un pago pendiente ya vencio', async () => {
    const vencida = crearTransaccion({ estado: 'PENDIENTE', expiraEn: '2000-01-01T00:00:00.000Z' })
    configurarQuery(vencida)
    mocks.consultar.mockResolvedValue(vencida)
    const vista = await montar()
    expect(vista.find('.confirmacion').exists()).toBe(false)
    expect(mocks.confirmar).not.toHaveBeenCalled()
    expect(mocks.reemplazar).toHaveBeenCalledWith('/carril/salida')
  })

  it('bloquea un intento vencido sin contexto de salida', async () => {
    sessionStorage.clear()
    const vencida = crearTransaccion({ expiraEn: '2000-01-01T00:00:00.000Z' })
    configurarQuery(vencida)
    mocks.consultar.mockResolvedValue(vencida)
    const vista = await montar()
    expect(vista.get('[role="alert"]').text()).toContain('vencido')
    expect(vista.find('.confirmacion').exists()).toBe(false)
    expect(mocks.confirmar).not.toHaveBeenCalled()
    expect(mocks.reemplazar).not.toHaveBeenCalled()
  })

  it('bloquea la confirmacion si el intento vence despues de cargar', async () => {
    const ahora = Date.now()
    const transaccion = crearTransaccion({ expiraEn: new Date(ahora + 60000).toISOString() })
    configurarQuery(transaccion)
    mocks.consultar.mockResolvedValue(transaccion)
    const vista = await montar()
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(ahora + 60001)
    try {
      await vista.get('.acciones button.primario').trigger('click')
      await flushPromises()
      expect(mocks.confirmar).not.toHaveBeenCalled()
      expect(mocks.reemplazar).toHaveBeenCalledWith('/carril/salida')
      expect(vista.find('.confirmacion').exists()).toBe(false)
    } finally { reloj.mockRestore() }
  })
})
