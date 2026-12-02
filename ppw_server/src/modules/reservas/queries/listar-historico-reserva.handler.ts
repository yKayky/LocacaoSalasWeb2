import { Injectable, NotFoundException } from '@nestjs/common';
import { ReservaReadRepository } from './reserva-read.repository';
import { ListarHistoricoReservaQuery } from './listar-historico-reserva.query';
import type { HistoricoReservaReadDto } from '../dtos/reserva-read.dto';

@Injectable()
export class ListarHistoricoReservaHandler {
  constructor(private readonly leitura: ReservaReadRepository) {}
  async execute(query: ListarHistoricoReservaQuery): Promise<HistoricoReservaReadDto[]> {
    const historico = await this.leitura.historico(query.id, query.contaId);
    if (!historico) throw new NotFoundException('Reserva não encontrada.');
    return historico;
  }
}
