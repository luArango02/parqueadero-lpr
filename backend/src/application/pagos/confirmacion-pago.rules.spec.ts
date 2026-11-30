import {
  esEstadoFinal,
  permiteTransicion,
  registraPago,
} from './confirmacion-pago.rules';

import type { EstadoConfirmacionPago } from './confirmacion-pago.repository';

describe('Reglas de confirmacion de pagos digitales', () => {
  const finales: EstadoConfirmacionPago[] = [
    'APROBADA',
    'RECHAZADA',
    'ANULADA',
    'ERROR',
    'EXPIRADA',
  ];

  const estados: EstadoConfirmacionPago[] = ['PENDIENTE', ...finales];

  it.each(finales)('reconoce %s como estado final', (estado) => {
    expect(esEstadoFinal(estado)).toBe(true);
  });

  it('INICIADA no es un estado final', () => {
    expect(esEstadoFinal('INICIADA')).toBe(false);
  });

  it('PENDIENTE no es un estado final', () => {
    expect(esEstadoFinal('PENDIENTE')).toBe(false);
  });

  it.each(estados)('permite pasar de INICIADA a %s', (estado) => {
    expect(permiteTransicion('INICIADA', estado)).toBe(true);
  });

  it.each(finales)('permite pasar de PENDIENTE a %s', (estado) => {
    expect(permiteTransicion('PENDIENTE', estado)).toBe(true);
  });

  it.each(estados)('permite procesar nuevamente el estado %s', (estado) => {
    expect(permiteTransicion(estado, estado)).toBe(true);
  });

  describe.each(finales)('estado final %s', (actual) => {
    it.each(estados.filter((estado) => estado !== actual))(
      'impide cambiar a %s',
      (siguiente) => {
        expect(permiteTransicion(actual, siguiente)).toBe(false);
      },
    );
  });

  it.each(estados)('solo registra pago cuando corresponde: %s', (estado) => {
    expect(registraPago(estado)).toBe(estado === 'APROBADA');
  });
});
