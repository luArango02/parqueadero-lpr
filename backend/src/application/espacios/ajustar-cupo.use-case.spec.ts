import { ConflictException, BadRequestException } from '@nestjs/common';
import { AjustarCupoUseCase } from './ajustar-cupo.use-case';
import {
  CambiosEspacio,
  DatosEspacio,
  EspacioConPlaca,
  EspacioRegistrado,
  EspacioRepositorio,
} from './espacio.repositorio';

class EspaciosEnMemoria implements Partial<EspacioRepositorio> {
  espacios: EspacioConPlaca[] = [];

  agregar(
    codigo: string,
    tipo: 'CARRO' | 'MOTO',
    estado: EspacioConPlaca['estado'] = 'DISPONIBLE',
  ) {
    this.espacios.push({
      id: codigo,
      codigo,
      zona: codigo[0],
      tipoCompatible: tipo,
      estado,
      placa: estado === 'OCUPADO' ? 'ABC123' : null,
    });
  }
  idSedeActual() {
    return Promise.resolve('sede-1');
  }
  listar(_sede: string, filtro: { tipo?: string }) {
    return Promise.resolve(
      this.espacios.filter((e) => e.tipoCompatible === filtro.tipo),
    );
  }
  crear(_sede: string, datos: DatosEspacio): Promise<EspacioRegistrado | null> {
    if (this.espacios.some((e) => e.codigo === datos.codigo))
      return Promise.resolve(null);
    this.agregar(datos.codigo, datos.tipoCompatible);
    return Promise.resolve(this.espacios[this.espacios.length - 1]);
  }
  actualizar(
    id: string,
    cambios: CambiosEspacio,
  ): Promise<EspacioRegistrado | null> {
    const espacio = this.espacios.find((e) => e.id === id)!;
    if (espacio.estado === 'OCUPADO') return Promise.resolve(null);
    if (cambios.estado) espacio.estado = cambios.estado;
    return Promise.resolve(espacio);
  }
  enServicio(tipo: 'CARRO' | 'MOTO') {
    return this.espacios.filter(
      (e) => e.tipoCompatible === tipo && e.estado !== 'FUERA_DE_SERVICIO',
    ).length;
  }
}

describe('AjustarCupoUseCase', () => {
  let repo: EspaciosEnMemoria;
  let casoDeUso: AjustarCupoUseCase;

  beforeEach(() => {
    repo = new EspaciosEnMemoria();
    ['A-01', 'A-02', 'A-03'].forEach((c) => repo.agregar(c, 'CARRO'));
    casoDeUso = new AjustarCupoUseCase(repo as unknown as EspacioRepositorio);
  });

  it('subir el cupo crea los espacios que faltan con el siguiente código de la zona', async () => {
    const resultado = await casoDeUso.ejecutar(
      { tipo: 'CARRO', total: 5 },
      'admin',
    );

    expect(resultado.creados).toEqual(['A-04', 'A-05']);
    expect(repo.enServicio('CARRO')).toBe(5);
  });

  it('al subir, primero rehabilita los que estaban fuera de servicio', async () => {
    repo.agregar('A-04', 'CARRO', 'FUERA_DE_SERVICIO');

    const resultado = await casoDeUso.ejecutar(
      { tipo: 'CARRO', total: 5 },
      'admin',
    );

    expect(resultado.habilitados).toEqual(['A-04']);
    expect(resultado.creados).toEqual(['A-05']);
  });

  it('bajar el cupo pone fuera de servicio los últimos espacios libres', async () => {
    const resultado = await casoDeUso.ejecutar(
      { tipo: 'CARRO', total: 1 },
      'admin',
    );

    expect(resultado.retirados).toEqual(['A-03', 'A-02']);
    expect(repo.enServicio('CARRO')).toBe(1);
  });

  it('nunca retira un espacio con un vehículo adentro', async () => {
    repo.espacios[2].estado = 'OCUPADO';

    const resultado = await casoDeUso.ejecutar(
      { tipo: 'CARRO', total: 1 },
      'admin',
    );

    expect(resultado.retirados).toEqual(['A-02', 'A-01']);
    expect(repo.espacios[2].estado).toBe('OCUPADO');
  });

  it('no deja un cupo menor que los vehículos que están adentro', async () => {
    repo.espacios[0].estado = 'OCUPADO';
    repo.espacios[1].estado = 'OCUPADO';

    await expect(
      casoDeUso.ejecutar({ tipo: 'CARRO', total: 1 }, 'admin'),
    ).rejects.toThrow(ConflictException);
  });

  it('un tipo sin espacios usa su zona por defecto (motos en M)', async () => {
    const resultado = await casoDeUso.ejecutar(
      { tipo: 'MOTO', total: 2 },
      'admin',
    );

    expect(resultado.creados).toEqual(['M-01', 'M-02']);
  });

  it('el mismo total no cambia nada', async () => {
    const resultado = await casoDeUso.ejecutar(
      { tipo: 'CARRO', total: 3 },
      'admin',
    );

    expect(resultado).toMatchObject({
      habilitados: [],
      creados: [],
      retirados: [],
    });
  });

  it('rechaza un cupo negativo o con decimales', async () => {
    await expect(
      casoDeUso.ejecutar({ tipo: 'CARRO', total: -1 }, 'admin'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      casoDeUso.ejecutar({ tipo: 'CARRO', total: 2.5 }, 'admin'),
    ).rejects.toThrow(BadRequestException);
  });
});
