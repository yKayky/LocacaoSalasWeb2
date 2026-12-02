import { Controller, Get, Param, ParseIntPipe, UseGuards } from '@nestjs/common';
import { AuthSessionGuard } from '../../../auth/auth-session.guard';
import { AuthenticatedUser } from '../../../auth/authenticated-user';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { ListarReservasResumoHandler } from '../queries/listar-reservas-resumo.handler';
import { ListarReservasResumoQuery } from '../queries/listar-reservas-resumo.query';
import { BuscarReservaPorIdHandler } from '../queries/buscar-reserva-por-id.handler';
import { BuscarReservaPorIdQuery } from '../queries/buscar-reserva-por-id.query';
import { ListarHistoricoReservaHandler } from '../queries/listar-historico-reserva.handler';
import { ListarHistoricoReservaQuery } from '../queries/listar-historico-reserva.query';

@Controller('reservas')
@UseGuards(AuthSessionGuard)
export class ReservasQueryController {
  constructor(
    private readonly listar: ListarReservasResumoHandler,
    private readonly buscar: BuscarReservaPorIdHandler,
    private readonly historico: ListarHistoricoReservaHandler,
  ) {}

  @Get()
  findAll(@CurrentUser() actor: AuthenticatedUser) {
    return this.listar.execute(new ListarReservasResumoQuery(actor.id));
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthenticatedUser) {
    return this.buscar.execute(new BuscarReservaPorIdQuery(id, actor.id));
  }

  @Get(':id/historico')
  findHistory(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthenticatedUser) {
    return this.historico.execute(new ListarHistoricoReservaQuery(id, actor.id));
  }
}
