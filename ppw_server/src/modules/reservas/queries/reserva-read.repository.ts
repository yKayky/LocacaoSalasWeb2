import type { ReservaResumoReadDto, ReservaDetalheReadDto, HistoricoReservaReadDto } from '../dtos/reserva-read.dto';

// Porta exclusiva de leitura: não oferece métodos de mutação.
export abstract class ReservaReadRepository {
  abstract listar(contaId: number): Promise<ReservaResumoReadDto[]>;
  abstract buscar(id: number, contaId: number): Promise<ReservaDetalheReadDto | null>;
  abstract historico(id: number, contaId: number): Promise<HistoricoReservaReadDto[] | null>;
}
