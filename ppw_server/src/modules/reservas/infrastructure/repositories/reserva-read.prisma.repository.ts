import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../database/prisma.service';
import type { ReservaResumoReadDto, ReservaDetalheReadDto, HistoricoReservaReadDto } from '../../dtos/reserva-read.dto';
import { ReservaReadRepository } from '../../queries/reserva-read.repository';

const resumoSelect = {
  id: true, usuarioId: true, espacoId: true, data: true,
  horarioInicio: true, horarioFim: true, status: true, updatedAt: true,
  usuario: { select: { nome: true } }, espaco: { select: { nome: true } },
} satisfies Prisma.ReservaSelect;

type ResumoRow = Prisma.ReservaGetPayload<{ select: typeof resumoSelect }>;

function resumo(row: ResumoRow): ReservaResumoReadDto {
  return {
    id: row.id, usuarioId: row.usuarioId, usuarioNome: row.usuario.nome,
    espacoId: row.espacoId, espacoNome: row.espaco.nome,
    data: row.data.toISOString().slice(0, 10),
    horarioInicio: row.horarioInicio, horarioFim: row.horarioFim,
    status: row.status, updatedAt: row.updatedAt.toISOString(),
  };
}

export function projetarDados(valor: unknown): Record<string, string | number> | null {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  return Object.fromEntries(Object.entries(valor).filter(
    ([chave, dado]) => ['usuarioId', 'espacoId', 'data', 'horarioInicio', 'horarioFim'].includes(chave)
      && (typeof dado === 'string' || typeof dado === 'number'),
  ));
}

@Injectable()
export class ReservaReadPrismaRepository implements ReservaReadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listar(contaId: number): Promise<ReservaResumoReadDto[]> {
    const rows = await this.prisma.reserva.findMany({
      where: { contaId }, select: resumoSelect,
      orderBy: [{ data: 'asc' }, { horarioInicio: 'asc' }, { id: 'asc' }],
    });
    return rows.map(resumo);
  }

  async buscar(id: number, contaId: number): Promise<ReservaDetalheReadDto | null> {
    const row = await this.prisma.reserva.findFirst({
      where: { id, contaId },
      select: {
        ...resumoSelect, createdAt: true, checkInReal: true, checkOutReal: true,
        espaco: { select: { nome: true, valorPorHora: true } },
      },
    });
    return row ? {
      ...resumo(row), valorPorHora: Number(row.espaco.valorPorHora),
      createdAt: row.createdAt.toISOString(),
      checkInReal: row.checkInReal?.toISOString() ?? null,
      checkOutReal: row.checkOutReal?.toISOString() ?? null,
    } : null;
  }

  async historico(id: number, contaId: number): Promise<HistoricoReservaReadDto[] | null> {
    const reserva = await this.prisma.reserva.findFirst({
      where: { id, contaId },
      select: { historicos: {
        orderBy: [{ timestamp: 'asc' }, { idRegistro: 'asc' }],
        select: { idRegistro: true, tipoEvento: true, dadosAnteriores: true, dadosNovos: true,
          estadoAnterior: true, novoEstado: true, autorId: true, autor: { select: { nome: true } },
          justificativa: true, timestamp: true },
      } },
    });
    return reserva ? reserva.historicos.map(row => ({
      idRegistro: row.idRegistro,
      tipoEvento: row.tipoEvento ?? (row.estadoAnterior === null ? 'CRIACAO' : 'TRANSICAO'),
      dadosAnteriores: projetarDados(row.dadosAnteriores), dadosNovos: projetarDados(row.dadosNovos),
      estadoAnterior: row.estadoAnterior, novoEstado: row.novoEstado,
      autorId: row.autorId, autorNome: row.autor?.nome ?? null,
      justificativa: row.justificativa, timestamp: row.timestamp.toISOString(),
    })) : null;
  }
}
