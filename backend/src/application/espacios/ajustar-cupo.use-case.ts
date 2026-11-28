import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { codigoDeEspacio } from '../../domain/espacios/espacio';
import { TipoVehiculo } from '../../domain/vehiculos/placa';
import { ESPACIO_REPOSITORIO } from './espacio.repositorio';
import type {
  EspacioConPlaca,
  EspacioRepositorio,
} from './espacio.repositorio';

export interface SolicitudCupo {
  tipo: TipoVehiculo;
  /** Espacios en servicio que debe tener ese tipo (disponibles + ocupados). */
  total: number;
}

export interface ResultadoCupo {
  tipo: TipoVehiculo;
  total: number;
  habilitados: string[];
  creados: string[];
  retirados: string[];
}

// Zona por defecto si el tipo aún no tiene espacios: la misma convención del seed.
const ZONA_POR_TIPO: Record<TipoVehiculo, string> = { CARRO: 'A', MOTO: 'M' };
const MAXIMO_POR_ZONA = 99;

const numeroDe = (codigo: string) => Number(codigo.split('-')[1]);

/**
 * El cupo nunca se guarda como un número suelto: se ajusta con espacios reales.
 * Subir el cupo primero rehabilita espacios fuera de servicio y luego crea los que falten;
 * bajarlo pone fuera de servicio espacios libres, nunca uno con un vehículo adentro.
 */
@Injectable()
export class AjustarCupoUseCase {
  constructor(
    @Inject(ESPACIO_REPOSITORIO)
    private readonly repositorio: EspacioRepositorio,
  ) {}

  async ejecutar(
    solicitud: SolicitudCupo,
    usuarioId: string,
  ): Promise<ResultadoCupo> {
    const { tipo, total } = solicitud;
    if (!Number.isInteger(total) || total < 0 || total > MAXIMO_POR_ZONA) {
      throw new BadRequestException(
        `El cupo debe ser un número entero entre 0 y ${MAXIMO_POR_ZONA}`,
      );
    }

    const sedeId = await this.repositorio.idSedeActual();
    if (!sedeId) {
      throw new NotFoundException('No hay sede configurada: ejecute el seed');
    }

    const espacios = await this.repositorio.listar(sedeId, { tipo });
    const enServicio = espacios.filter((e) => e.estado !== 'FUERA_DE_SERVICIO');
    const ocupados = espacios.filter((e) => e.estado === 'OCUPADO').length;
    if (total < ocupados) {
      throw new ConflictException(
        `Hay ${ocupados} ${tipo === 'CARRO' ? 'carro(s)' : 'moto(s)'} adentro: el cupo no puede ser menor`,
      );
    }

    const resultado: ResultadoCupo = {
      tipo,
      total,
      habilitados: [],
      creados: [],
      retirados: [],
    };

    if (total > enServicio.length) {
      await this.subir(
        sedeId,
        tipo,
        espacios,
        total - enServicio.length,
        resultado,
        usuarioId,
      );
    } else if (total < enServicio.length) {
      await this.bajar(
        enServicio,
        enServicio.length - total,
        resultado,
        usuarioId,
      );
    }
    return resultado;
  }

  private async subir(
    sedeId: string,
    tipo: TipoVehiculo,
    espacios: EspacioConPlaca[],
    faltan: number,
    resultado: ResultadoCupo,
    usuarioId: string,
  ): Promise<void> {
    const fueraDeServicio = espacios
      .filter((e) => e.estado === 'FUERA_DE_SERVICIO')
      .sort((a, b) => a.codigo.localeCompare(b.codigo));

    for (const espacio of fueraDeServicio.slice(0, faltan)) {
      await this.repositorio.actualizar(
        espacio.id,
        { estado: 'DISPONIBLE' },
        usuarioId,
      );
      resultado.habilitados.push(espacio.codigo);
    }

    const zona = espacios[0]?.zona ?? ZONA_POR_TIPO[tipo];
    let siguiente =
      Math.max(
        0,
        ...espacios
          .filter((e) => e.zona === zona)
          .map((e) => numeroDe(e.codigo)),
      ) + 1;
    while (resultado.habilitados.length + resultado.creados.length < faltan) {
      if (siguiente > MAXIMO_POR_ZONA) {
        throw new ConflictException(
          `La zona ${zona} no admite más de ${MAXIMO_POR_ZONA} espacios`,
        );
      }
      const creado = await this.repositorio.crear(
        sedeId,
        {
          codigo: codigoDeEspacio(zona, siguiente),
          zona,
          tipoCompatible: tipo,
        },
        usuarioId,
      );
      if (creado) resultado.creados.push(creado.codigo);
      siguiente += 1;
    }
  }

  private async bajar(
    enServicio: EspacioConPlaca[],
    sobran: number,
    resultado: ResultadoCupo,
    usuarioId: string,
  ): Promise<void> {
    // Se retiran primero los últimos espacios libres, así los primeros códigos siguen en uso.
    const libres = enServicio
      .filter((e) => e.estado === 'DISPONIBLE')
      .sort((a, b) => b.codigo.localeCompare(a.codigo));

    for (const espacio of libres) {
      if (resultado.retirados.length === sobran) return;
      // actualizar devuelve null si justo entró un vehículo a ese espacio: se pasa al siguiente.
      const cambiado = await this.repositorio.actualizar(
        espacio.id,
        { estado: 'FUERA_DE_SERVICIO' },
        usuarioId,
      );
      if (cambiado) resultado.retirados.push(espacio.codigo);
    }
    if (resultado.retirados.length < sobran) {
      throw new ConflictException(
        'No hay suficientes espacios libres para bajar el cupo; intente cuando salgan vehículos',
      );
    }
  }
}
