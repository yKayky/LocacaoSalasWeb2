import { Body, Controller, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthSessionGuard } from '../../../auth/auth-session.guard';
import { AuthenticatedUser } from '../../../auth/authenticated-user';
import { CurrentUser } from '../../../auth/current-user.decorator';
import { AgendarReservaCommand } from '../commands/agendar-reserva.command';
import { AgendarReservaHandler } from '../commands/agendar-reserva.handler';
import { ReagendarReservaCommand } from '../commands/reagendar-reserva.command';
import { ReagendarReservaHandler } from '../commands/reagendar-reserva.handler';
import { ExecutarAcaoReservaCommand } from '../commands/executar-acao-reserva.command';
import { ExecutarAcaoReservaHandler } from '../commands/executar-acao-reserva.handler';

@Controller('reservas')
@UseGuards(AuthSessionGuard)
export class ReservasCommandController {
  constructor(
    private readonly agendar: AgendarReservaHandler,
    private readonly reagendar: ReagendarReservaHandler,
    private readonly executarAcao: ExecutarAcaoReservaHandler,
  ) {}

  @Post()
  async create(@Body() command: AgendarReservaCommand, @CurrentUser() actor: AuthenticatedUser) {
    return { id: await this.agendar.execute(command, actor) };
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() command: ReagendarReservaCommand, @CurrentUser() actor: AuthenticatedUser) {
    return { id: await this.reagendar.execute(id, command, actor) };
  }

  @Post(':id/acoes')
  async transicionar(@Param('id', ParseIntPipe) id: number, @Body() command: ExecutarAcaoReservaCommand, @CurrentUser() actor: AuthenticatedUser) {
    return { id: await this.executarAcao.execute(id, command, actor) };
  }
}
