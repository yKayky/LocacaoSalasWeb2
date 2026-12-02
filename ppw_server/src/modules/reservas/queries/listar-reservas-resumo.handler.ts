import { Injectable } from '@nestjs/common';
import { ReservaReadRepository } from './reserva-read.repository';
import { ListarReservasResumoQuery } from './listar-reservas-resumo.query';
import type { ReservaResumoReadDto } from '../dtos/reserva-read.dto';

@Injectable()
export class ListarReservasResumoHandler {
  constructor(private readonly leitura: ReservaReadRepository) {}
  execute(query: ListarReservasResumoQuery): Promise<ReservaResumoReadDto[]> {
    return this.leitura.listar(query.contaId);
  }
}
