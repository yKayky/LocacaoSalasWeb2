import { Injectable, NotFoundException } from '@nestjs/common';
import { ReservaReadRepository } from './reserva-read.repository';
import { BuscarReservaPorIdQuery } from './buscar-reserva-por-id.query';
import type { ReservaDetalheReadDto } from '../dtos/reserva-read.dto';

@Injectable()
export class BuscarReservaPorIdHandler {
  constructor(private readonly leitura: ReservaReadRepository) {}
  async execute(query: BuscarReservaPorIdQuery): Promise<ReservaDetalheReadDto> {
    const reserva = await this.leitura.buscar(query.id, query.contaId);
    if (!reserva) throw new NotFoundException('Reserva não encontrada.');
    return reserva;
  }
}
