import { requisicao } from './api';
import type { ReservaResumoReadDto, ReservaDetalheReadDto, HistoricoReservaReadDto } from '@/types/reserva';

export const buscarReservas = () => requisicao<ReservaResumoReadDto[]>('/reservas');
export const buscarReservaPorId = (id: number) => requisicao<ReservaDetalheReadDto>(`/reservas/${id}`);
export const buscarHistoricoReserva = (id: number) => requisicao<HistoricoReservaReadDto[]>(`/reservas/${id}/historico`);
