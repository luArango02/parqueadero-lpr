import { describe, expect, it } from 'vitest'
import { intentoMockVencido } from '../src/carril/expiracionPago'
import type { PagoDigitalConsultado } from '../src/services/api'
const AHORA = Date.parse('2026-11-29T12:00:00.000Z')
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

describe('Vigencia de intentos MOCK', () => {
    it('no considera vencida una transaccion inexistente', () => expect(intentoMockVencido(null, AHORA)).toBe(false))
    it.each(['INICIADA', 'PENDIENTE'] as const)('reconoce %s vigente', estado => expect(intentoMockVencido(crearPago({ estado }), AHORA)).toBe(false))
    it.each(['INICIADA', 'PENDIENTE'] as const)('reconoce %s vencida', estado => expect(intentoMockVencido(crearPago({ estado, expiraEn: '2000-01-01T00:00:00Z' }), AHORA)).toBe(true))
    it('reconoce el instante exacto', () => expect(intentoMockVencido(crearPago({ estado: 'INICIADA', expiraEn: new Date(AHORA).toISOString() }), AHORA)).toBe(true))
    it('reconoce EXPIRADA', () => expect(intentoMockVencido(crearPago({ estado: 'EXPIRADA' }), AHORA)).toBe(true))
    it.each(['APROBADA', 'RECHAZADA', 'ANULADA', 'ERROR'] as const)('conserva %s', estado => expect(intentoMockVencido(crearPago({ estado, expiraEn: '2000-01-01T00:00:00Z' }), AHORA)).toBe(false))
    it('no aplica a SANDBOX', () => expect(intentoMockVencido(crearPago({ modo: 'SANDBOX', estado: 'INICIADA', expiraEn: '2000-01-01T00:00:00Z' }), AHORA)).toBe(false))
    it('no interpreta fecha invalida como vencimiento', () => expect(intentoMockVencido(crearPago({ estado: 'INICIADA', expiraEn: 'fecha-invalida' }), AHORA)).toBe(false))
})
