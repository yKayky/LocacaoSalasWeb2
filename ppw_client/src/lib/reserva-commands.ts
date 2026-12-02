import { requisicao } from './api';
import type { AgendarReservaCommand, ReagendarReservaCommand, ExecutarAcaoReservaCommand, CommandResult } from '@/types/reserva-command';

export const agendarReserva = (command: AgendarReservaCommand) =>
  requisicao<CommandResult>('/reservas', { method: 'POST', body: JSON.stringify(command) });
export const reagendarReserva = (id: number, command: ReagendarReservaCommand) =>
  requisicao<CommandResult>(`/reservas/${id}`, { method: 'PATCH', body: JSON.stringify(command) });
export const executarAcaoReserva = (id: number, command: ExecutarAcaoReservaCommand) =>
  requisicao<CommandResult>(`/reservas/${id}/acoes`, { method: 'POST', body: JSON.stringify(command) });
