import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaModule } from '../../database/prisma.module';
import { ReservasModule } from './reservas.module';
import { AuthService } from '../../auth/auth.service';
import { PrismaService } from '../../database/prisma.service';
import { UsuarioRepository } from '../../usuarios/domain/repositories/usuario.repository';
import { EspacoRepository } from '../../espacos/domain/repositories/espaco.repository';
import { InMemoryUsuarioRepository } from '../../usuarios/infrastructure/repositories/in-memory-usuario.repository';
import { InMemoryEspacoRepository } from '../../espacos/infrastructure/repositories/in-memory-espaco.repository';
import { ReservaRepository } from './domain/repositories/reserva.repository';
import { InMemoryReservaRepository } from './infrastructure/repositories/in-memory-reserva.repository';

import { ReservaReadRepository } from './queries/reserva-read.repository';
import { projetarDados } from './infrastructure/repositories/reserva-read.prisma.repository';
import type { Reserva } from './domain/entities/reserva.entity';

describe('API de reservas e isolamento de contas', () => {
  let app: INestApplication;
  let versao: string;

  beforeEach(async () => {
    const pessoas = new InMemoryUsuarioRepository();
    const espacos = new InMemoryEspacoRepository();
    const reservas = new InMemoryReservaRepository();
    for (const contaId of [1, 2]) {
      const pessoa = await pessoas.create({ nome: 'Pessoa cadastrada', contaId });
      const espaco = await espacos.create({ contaId, nome: 'Sala', descricao: 'Sala', capacidade: 4, localizacao: 'Bloco A', valorPorHora: 20 });
      await reservas.create({ contaId, usuarioId: pessoa.id, espacoId: espaco.id, data: '2030-01-10', horarioInicio: '09:00', horarioFim: '10:00' }, contaId);
    }
    versao = (await reservas.findById(1, 1))!.updatedAt;
    async function projetar(reserva: Reserva) {
      const pessoa = await pessoas.findById(reserva.usuarioId, reserva.contaId);
      const espaco = await espacos.findById(reserva.espacoId, reserva.contaId);
      return {
        id: reserva.id, usuarioId: reserva.usuarioId, usuarioNome: pessoa!.nome,
        espacoId: reserva.espacoId, espacoNome: espaco!.nome, data: reserva.data,
        horarioInicio: reserva.horarioInicio, horarioFim: reserva.horarioFim,
        status: reserva.status, updatedAt: reserva.updatedAt,
      };
    }
    const leitura: ReservaReadRepository = {
      listar: async contaId => Promise.all((await reservas.findAll(contaId)).map(projetar)),
      buscar: async (id, contaId) => {
        const reserva = await reservas.findById(id, contaId);
        if (!reserva) return null;
        const espaco = await espacos.findById(reserva.espacoId, contaId);
        return { ...await projetar(reserva), valorPorHora: espaco!.valorPorHora, createdAt: reserva.createdAt,
          checkInReal: reserva.checkInReal ?? null, checkOutReal: reserva.checkOutReal ?? null };
      },
      historico: async (id, contaId) => {
        if (!await reservas.findById(id, contaId)) return null;
        return reservas.findHistory(id, contaId).map(row => ({
          idRegistro: row.idRegistro, tipoEvento: row.tipoEvento,
          dadosAnteriores: projetarDados(row.dadosAnteriores), dadosNovos: projetarDados(row.dadosNovos),
          estadoAnterior: row.estadoAnterior, novoEstado: row.novoEstado,
          autorId: row.autorId, autorNome: row.autor?.nome ?? null,
          justificativa: row.justificativa, timestamp: row.timestamp.toISOString(),
        }));
      },
    };
    const module = await Test.createTestingModule({ imports: [PrismaModule, ReservasModule] })
      .overrideProvider(PrismaService).useValue({})
      .overrideProvider(UsuarioRepository).useValue(pessoas)
      .overrideProvider(EspacoRepository).useValue(espacos)
      .overrideProvider(ReservaRepository).useValue(reservas)
      .overrideProvider(ReservaReadRepository).useValue(leitura)
      .overrideProvider(AuthService).useValue({
        authenticate: async (token: string) => {
          if (token === 'kayky') return { id: 1, nome: 'Kayky', papel: 'ADMIN' };
          if (token === 'outra') return { id: 2, nome: 'Outra conta', papel: 'ADMIN' };
          if (token === 'cliente') return { id: 1, nome: 'Acesso limitado', papel: 'CLIENTE' };
          return null;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterEach(async () => { await app.close(); });

  it('requires an explicit version and rejects stale edits and actions', async () => {
    const server = app.getHttpServer();
    await request(server).patch('/reservas/1').set('Cookie', 'locacao_session=kayky')
      .send({ horarioFim: '11:00' }).expect(400);
    await request(server).post('/reservas/1/acoes').set('Cookie', 'locacao_session=kayky')
      .send({ acao: 'CONFIRMAR', justificativa: 'Teste.' }).expect(400);
    const resultado = await request(server).patch('/reservas/1').set('Cookie', 'locacao_session=kayky')
      .send({ updatedAtEsperado: versao, horarioFim: '11:00' }).expect(200);
    expect(resultado.body).toEqual({ id: 1 });
    const editada = await request(server).get('/reservas/1').set('Cookie', 'locacao_session=kayky').expect(200);
    expect(editada.body.updatedAt).not.toBe(versao);
    await request(server).patch('/reservas/1').set('Cookie', 'locacao_session=kayky')
      .send({ updatedAtEsperado: versao, horarioFim: '12:00' }).expect(409);
    await request(server).post('/reservas/1/acoes').set('Cookie', 'locacao_session=kayky')
      .send({ updatedAtEsperado: versao, acao: 'CONFIRMAR', justificativa: 'Teste.' }).expect(409);
    const historico = await request(server).get('/reservas/1/historico').set('Cookie', 'locacao_session=kayky').expect(200);
    expect(historico.body).toHaveLength(2);
    expect(historico.body[1]).toMatchObject({ tipoEvento: 'EDICAO', autorId: 1,
      dadosAnteriores: { horarioFim: '10:00' }, dadosNovos: { horarioFim: '11:00' } });
    const semMudanca = await request(server).patch('/reservas/1').set('Cookie', 'locacao_session=kayky')
      .send({ updatedAtEsperado: editada.body.updatedAt, horarioFim: '11:00' }).expect(200);
    expect(semMudanca.body).toEqual({ id: 1 });
    const consulta = await request(server).get('/reservas/1').set('Cookie', 'locacao_session=kayky').expect(200);
    expect(consulta.body.updatedAt).toBe(editada.body.updatedAt);
    const final = await request(server).get('/reservas/1/historico').set('Cookie', 'locacao_session=kayky').expect(200);
    expect(final.body).toHaveLength(2);
  });

  it('retorna projeções distintas sem alterar a reserva nem registrar auditoria', async () => {
    const server = app.getHttpServer();
    const cookie = 'locacao_session=kayky';
    const antes = await request(server).get('/reservas/1/historico').set('Cookie', cookie).expect(200);
    const lista = await request(server).get('/reservas').set('Cookie', cookie).expect(200);
    expect(lista.body[0]).toMatchObject({ usuarioNome: 'Pessoa cadastrada', espacoNome: 'Sala', updatedAt: versao });
    expect(lista.body[0]).not.toHaveProperty('createdAt');
    expect(lista.body[0]).not.toHaveProperty('contaId');
    const detalhe = await request(server).get('/reservas/1').set('Cookie', cookie).expect(200);
    expect(detalhe.body).toMatchObject({ updatedAt: versao, valorPorHora: 20, checkInReal: null });
    const depois = await request(server).get('/reservas/1/historico').set('Cookie', cookie).expect(200);
    expect(depois.body).toEqual(antes.body);
  });

  it('exige sessão para reservas e cadastros', async () => {
    for (const route of ['/reservas', '/usuarios', '/espacos']) {
      await request(app.getHttpServer()).get(route).expect(401);
    }
  });

  it('rejeita status arbitrário e autor forjado', async () => {
    await request(app.getHttpServer()).patch('/reservas/1')
      .set('Cookie', 'locacao_session=kayky').send({ updatedAtEsperado: versao, status: 'CONFIRMADA' }).expect(400);
    await request(app.getHttpServer()).post('/reservas/1/acoes')
      .set('Cookie', 'locacao_session=kayky')
      .send({ updatedAtEsperado: versao, acao: 'CONFIRMAR', justificativa: 'Aprovação.', autorId: 2 }).expect(400);
  });

  it('rejeita campos nulos, datas inexistentes e horários impossíveis', async () => {
    for (const dados of [{ horarioInicio: null }, { horarioFim: '99:99' }, { data: '2026-02-30' }]) {
      await request(app.getHttpServer()).patch('/reservas/1')
        .set('Cookie', 'locacao_session=kayky').send({ ...dados, updatedAtEsperado: versao }).expect(400);
    }
  });

  it('mantém a restrição de ação por papel', async () => {
    await request(app.getHttpServer()).post('/reservas/1/acoes')
      .set('Cookie', 'locacao_session=cliente')
      .send({ updatedAtEsperado: versao, acao: 'CONFIRMAR', justificativa: 'Tentativa.' }).expect(403);
  });

  it('cada conta lista somente suas pessoas, salas e reservas', async () => {
    for (const route of ['/usuarios', '/espacos', '/reservas']) {
      const resposta = await request(app.getHttpServer()).get(route)
        .set('Cookie', 'locacao_session=outra').expect(200);
      expect(resposta.body).toHaveLength(1);
      if (route === '/reservas') {
        expect(resposta.body[0].id).toBe(2);
        expect(resposta.body[0]).not.toHaveProperty('contaId');
      } else expect(resposta.body[0].contaId).toBe(2);
    }
  });

  it('protege leitura, edição, exclusão e histórico contra acesso por ID de outra conta', async () => {
    for (const route of ['/usuarios/1', '/espacos/1', '/reservas/1', '/reservas/1/historico']) {
      await request(app.getHttpServer()).get(route).set('Cookie', 'locacao_session=outra').expect(404);
    }
    for (const route of ['/usuarios/1', '/espacos/1']) {
      await request(app.getHttpServer()).patch(route).set('Cookie', 'locacao_session=outra')
        .send({ nome: 'Alterado' }).expect(404);
      await request(app.getHttpServer()).delete(route).set('Cookie', 'locacao_session=outra').expect(404);
    }
    await request(app.getHttpServer()).patch('/reservas/1').set('Cookie', 'locacao_session=outra')
      .send({ updatedAtEsperado: versao, horarioFim: '11:00' }).expect(404);
    await request(app.getHttpServer()).post('/reservas/1/acoes').set('Cookie', 'locacao_session=outra')
      .send({ updatedAtEsperado: versao, acao: 'CANCELAR', justificativa: 'Tentativa.' }).expect(404);
  });

  it('agenda para uma pessoa cadastrada pela conta, distinta da identidade de login', async () => {
    const pessoa = await request(app.getHttpServer()).post('/usuarios')
      .set('Cookie', 'locacao_session=kayky').send({ nome: 'Maria' }).expect(201);
    expect(pessoa.body.id).not.toBe(1);
    const reserva = await request(app.getHttpServer()).post('/reservas')
      .set('Cookie', 'locacao_session=kayky')
      .send({ usuarioId: pessoa.body.id, espacoId: 1, data: '2030-01-11', horarioInicio: '09:00', horarioFim: '10:00' }).expect(201);
    expect(reserva.body).toEqual({ id: expect.any(Number) });
    const detalhe = await request(app.getHttpServer()).get(`/reservas/${reserva.body.id}`).set('Cookie', 'locacao_session=kayky').expect(200);
    expect(detalhe.body).toMatchObject({ usuarioId: pessoa.body.id, usuarioNome: 'Maria', espacoNome: 'Sala', valorPorHora: 20 });
    expect(detalhe.body).not.toHaveProperty('contaId');
    const historico = await request(app.getHttpServer()).get(`/reservas/${reserva.body.id}/historico`)
      .set('Cookie', 'locacao_session=kayky').expect(200);
    expect(historico.body[0].autorId).toBe(1);
    const outraConta = await request(app.getHttpServer()).get('/reservas')
      .set('Cookie', 'locacao_session=outra').expect(200);
    expect(outraConta.body.some((item: { id: number }) => item.id === reserva.body.id)).toBe(false);
  });

  it('rejeita referências a pessoas ou salas de outra conta', async () => {
    for (const dados of [{ usuarioId: 2, espacoId: 1 }, { usuarioId: 1, espacoId: 2 }]) {
      await request(app.getHttpServer()).post('/reservas').set('Cookie', 'locacao_session=kayky')
        .send({ ...dados, data: '2030-01-12', horarioInicio: '09:00', horarioFim: '10:00' }).expect(404);
    }
  });

  it('registra a conta autenticada como autora da mudança de estado', async () => {
    const resultado = await request(app.getHttpServer()).post('/reservas/1/acoes').set('Cookie', 'locacao_session=kayky')
      .send({ updatedAtEsperado: versao, acao: 'CONFIRMAR', justificativa: 'Aprovação.' }).expect(201);
    expect(resultado.body).toEqual({ id: 1 });
    const historico = await request(app.getHttpServer()).get('/reservas/1/historico')
      .set('Cookie', 'locacao_session=kayky').expect(200);
    expect(historico.body.at(-1)).toMatchObject({ estadoAnterior: 'PENDENTE', novoEstado: 'CONFIRMADA', autorId: 1 });
  });
});
