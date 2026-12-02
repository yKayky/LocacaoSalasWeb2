import { ReservaReadPrismaRepository } from './reserva-read.prisma.repository';
import { PrismaService } from '../../../../database/prisma.service';

describe('Projeções de leitura de reservas', () => {
  const registro = {
    id: 1, contaId: 3, usuarioId: 5, espacoId: 6, status: 'PENDENTE',
    data: new Date('2030-01-01'), horarioInicio: '09:00', horarioFim: '10:00',
    updatedAt: new Date('2026-01-01'), createdAt: new Date('2026-01-01'),
    checkInReal: null, checkOutReal: null, usuario: { nome: 'Maria' },
    espaco: { nome: 'Sala A', valorPorHora: '20.50' },
    tempoExcedenteMinutos: 30,
  };

  it('seleciona somente o resumo da conta e achata as relações', async () => {
    const findMany = jest.fn().mockResolvedValue([registro]);
    const repository = new ReservaReadPrismaRepository({ reserva: { findMany } } as unknown as PrismaService);
    expect(await repository.listar(3)).toEqual([{
      id: 1, usuarioId: 5, usuarioNome: 'Maria', espacoId: 6, espacoNome: 'Sala A',
      data: '2030-01-01', horarioInicio: '09:00', horarioFim: '10:00',
      status: 'PENDENTE', updatedAt: '2026-01-01T00:00:00.000Z',
    }]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { contaId: 3 },
      select: expect.objectContaining({ usuario: { select: { nome: true } }, espaco: { select: { nome: true } } }),
    }));
  });

  it('retorna detalhe específico e não expõe campos internos', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce(registro).mockResolvedValueOnce(null);
    const repository = new ReservaReadPrismaRepository({ reserva: { findFirst } } as unknown as PrismaService);
    const detalhe = await repository.buscar(1, 3);
    expect(detalhe).toMatchObject({ valorPorHora: 20.5, createdAt: '2026-01-01T00:00:00.000Z', checkInReal: null });
    expect(detalhe).not.toHaveProperty('contaId');
    expect(detalhe).not.toHaveProperty('tempoExcedenteMinutos');
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 1, contaId: 3 } }));
    expect(await repository.buscar(1, 4)).toBeNull();
  });

  it('projeta histórico legado sem reescrever auditoria', async () => {
    const row = {
      idRegistro: 2, tipoEvento: null, estadoAnterior: null, novoEstado: 'PENDENTE',
      dadosAnteriores: null, dadosNovos: { horarioFim: '10:00', interno: 'não expor' },
      autorId: 3, autor: { nome: 'Operador' }, justificativa: 'Criada.', timestamp: new Date('2026-01-01'),
    };
    const findFirst = jest.fn().mockResolvedValueOnce({ historicos: [row] }).mockResolvedValueOnce(null);
    const repository = new ReservaReadPrismaRepository({ reserva: { findFirst } } as unknown as PrismaService);
    expect(await repository.historico(1, 3)).toEqual([{
      idRegistro: 2, tipoEvento: 'CRIACAO', estadoAnterior: null, novoEstado: 'PENDENTE',
      dadosAnteriores: null, dadosNovos: { horarioFim: '10:00' },
      autorId: 3, autorNome: 'Operador', justificativa: 'Criada.', timestamp: '2026-01-01T00:00:00.000Z',
    }]);
    expect(row.tipoEvento).toBeNull();
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 1, contaId: 3 } }));
    expect(await repository.historico(1, 4)).toBeNull();
  });
});
