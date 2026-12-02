import type { StatusReserva } from '../domain/entities/reserva.entity';

export interface ReservaResumoReadDto {
  id: number;
  usuarioId: number;
  usuarioNome: string;
  espacoId: number;
  espacoNome: string;
  data: string;
  horarioInicio: string;
  horarioFim: string;
  status: StatusReserva;
  updatedAt: string;
}

export interface ReservaDetalheReadDto extends ReservaResumoReadDto {
  valorPorHora: number;
  createdAt: string;
  checkInReal: string | null;
  checkOutReal: string | null;
}

export interface HistoricoReservaReadDto {
  idRegistro: number;
  tipoEvento: 'CRIACAO' | 'EDICAO' | 'TRANSICAO';
  dadosAnteriores: Record<string, string | number> | null;
  dadosNovos: Record<string, string | number> | null;
  estadoAnterior: StatusReserva | null;
  novoEstado: StatusReserva;
  autorId: number | null;
  autorNome: string | null;
  justificativa: string;
  timestamp: string;
}
