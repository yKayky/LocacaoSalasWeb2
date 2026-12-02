// Contratos de escrita independentes dos Read Models.
export interface AgendarReservaCommand {
  usuarioId: number;
  espacoId: number;
  data: string;
  horarioInicio: string;
  horarioFim: string;
}

export interface ReagendarReservaCommand extends Partial<AgendarReservaCommand> {
  updatedAtEsperado: string;
}

export interface ExecutarAcaoReservaCommand {
  acao: 'CONFIRMAR' | 'INICIAR' | 'FINALIZAR' | 'CANCELAR';
  justificativa: string;
  updatedAtEsperado: string;
}

export interface CommandResult {
  id: number;
}
