import { Module } from '@nestjs/common';
import { ReservasCommandController } from './controllers/reservas-command.controller';
import { ReservasQueryController } from './controllers/reservas-query.controller';
import { ReservaRepository } from './domain/repositories/reserva.repository';
import { ReservaPrismaRepository } from './infrastructure/repositories/reserva.prisma.repository';
import { ReservaReadRepository } from './queries/reserva-read.repository';
import { ReservaReadPrismaRepository } from './infrastructure/repositories/reserva-read.prisma.repository';
import { AgendarReservaHandler } from './commands/agendar-reserva.handler';
import { ReagendarReservaHandler } from './commands/reagendar-reserva.handler';
import { ExecutarAcaoReservaHandler } from './commands/executar-acao-reserva.handler';
import { ListarReservasResumoHandler } from './queries/listar-reservas-resumo.handler';
import { BuscarReservaPorIdHandler } from './queries/buscar-reserva-por-id.handler';
import { ListarHistoricoReservaHandler } from './queries/listar-historico-reserva.handler';
import { UsuariosModule } from '../../usuarios/usuarios.module';
import { EspacosModule } from '../../espacos/espacos.module';
import { AuthModule } from '../../auth/auth.module';
import { reservaGuardasProvider } from './application/policies/reserva-guardas.provider';

@Module({
  imports: [UsuariosModule, EspacosModule, AuthModule],
  controllers: [ReservasCommandController, ReservasQueryController],
  providers: [
    reservaGuardasProvider,
    { provide: ReservaRepository, useClass: ReservaPrismaRepository },
    { provide: ReservaReadRepository, useClass: ReservaReadPrismaRepository },
    AgendarReservaHandler,
    ReagendarReservaHandler,
    ExecutarAcaoReservaHandler,
    ListarReservasResumoHandler,
    BuscarReservaPorIdHandler,
    ListarHistoricoReservaHandler,
  ],
})
export class ReservasModule {}
