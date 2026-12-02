export type StatusReserva = 'PENDENTE' | 'CONFIRMADA' | 'EM_ANDAMENTO' | 'FINALIZADA' | 'CANCELADA';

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

export interface Usuario {
  id: number;
  nome: string;
}

export interface Espaco {
  id: number;
  nome: string;
  descricao: string;
  capacidade: number;
  localizacao: string;
  valorPorHora: number;
}

export interface HistoricoReservaReadDto {
  tipoEvento: 'CRIACAO' | 'EDICAO' | 'TRANSICAO';
  dadosAnteriores: Record<string, string | number> | null;
  dadosNovos: Record<string, string | number> | null;
  idRegistro: number;
  estadoAnterior: StatusReserva | null;
  novoEstado: StatusReserva;
  autorId: number | null;
  autorNome: string | null;
  justificativa: string;
  timestamp: string;
}
