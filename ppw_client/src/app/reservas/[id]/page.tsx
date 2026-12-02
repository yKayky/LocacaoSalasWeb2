'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ReservaStatusBadge } from '@/components/reservas/reserva-status-badge';
import { useReservas } from '@/components/reservas/reserva-provider';
import { StatusReserva, ReservaDetalheReadDto } from '@/types/reserva';
import { ApiError } from '@/lib/api';
import { buscarHistoricoReserva, buscarReservaPorId } from '@/lib/reserva-queries';

const proximaAcao: Partial<Record<StatusReserva, { texto: string; status: StatusReserva; cor: string }>> = {
  PENDENTE: { texto: 'Confirmar reserva', status: 'CONFIRMADA', cor: 'bg-indigo-600 hover:bg-indigo-500 text-white' },
  CONFIRMADA: { texto: 'Fazer Check-in', status: 'EM_ANDAMENTO', cor: 'bg-indigo-600 hover:bg-indigo-500 text-white' },
  EM_ANDAMENTO: { texto: 'Fazer Check-out', status: 'FINALIZADA', cor: 'bg-emerald-600 hover:bg-emerald-500 text-white' },
};

function InfoItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</dt>
      <dd className="text-sm font-medium text-slate-200">{value}</dd>
    </div>
  );
}

export default function DetalheReserva() {
  const { id } = useParams<{ id: string }>();
  const {
    revisaoReservas,
    usuarios,
    espacos,
    loading,
    authUser,
    alterarStatus,
    editarReserva,
  } = useReservas();

  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [historico, setHistorico] = useState<Awaited<ReturnType<typeof buscarHistoricoReserva>>>([]);
  const [erroHistorico, setErroHistorico] = useState('');
  const [historicoCarregado, setHistoricoCarregado] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<{ chave: string; reserva: ReservaDetalheReadDto | null; erro?: string } | null>(null);
  const chaveHistorico = authUser ? `${authUser.id}/${id}/${revisaoReservas}` : null;
  const reserva = detalhe?.chave === chaveHistorico ? detalhe.reserva : null;
  const carregandoHistorico = chaveHistorico !== historicoCarregado;

  useEffect(() => {
    if (!chaveHistorico) return;
    let ativo = true;
    const chave = chaveHistorico;
    buscarReservaPorId(Number(id))
      .then((result) => { if (ativo) setDetalhe({ chave, reserva: result }); })
      .catch((error: unknown) => {
        if (ativo) setDetalhe({ chave, reserva: null, erro: error instanceof Error ? error.message : 'Falha ao carregar reserva.' });
      });
    buscarHistoricoReserva(Number(id))
      .then((registros) => {
        if (ativo) {
          setHistorico(registros);
          setErroHistorico('');
        }
      })
      .catch((error: unknown) => {
        if (ativo) setErroHistorico(error instanceof Error ? error.message : 'Falha ao carregar histórico.');
      })
      .finally(() => { if (ativo) setHistoricoCarregado(chaveHistorico); });
    return () => { ativo = false; };
  }, [id, chaveHistorico]);

  if (loading || (authUser && detalhe?.chave !== chaveHistorico)) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400 animate-pulse">Carregando detalhes...</div>
      </div>
    );
  }

  if (!authUser) {
    return <Link href="/login" className="text-indigo-300">Entre para consultar a reserva</Link>;
  }

  if (!reserva) {
    return (
      <div className="text-center py-20">
        <p className="text-slate-400 mb-4">{detalhe?.erro ?? "Reserva não encontrada."}</p>
        <Link href="/reservas" className="text-indigo-400 hover:text-indigo-300">
          ← Voltar para reservas
        </Link>
      </div>
    );
  }

  const acao = proximaAcao[reserva.status];
  const isManager = authUser?.papel === 'ADMIN' || authUser?.papel === 'OPERADOR';
  const podeEditar = !!authUser && reserva.status === 'PENDENTE';
  const podeCancelar = !!authUser;
  const agora = new Date();
  const fimReserva = new Date(`${reserva.data}T${reserva.horarioFim}:00-03:00`);
  const atrasada = reserva.status === 'EM_ANDAMENTO' && agora > fimReserva;

  async function mudarStatus(status: StatusReserva) {
    const justificativasAutomaticas: Partial<Record<StatusReserva, string>> = {
      CONFIRMADA: 'Reserva confirmada.',
      EM_ANDAMENTO: 'Check-in realizado.',
      FINALIZADA: 'Check-out realizado.',
    };
    const justificativa = justificativasAutomaticas[status]
      ?? window.prompt('Informe a justificativa para esta mudança:');
    if (justificativa === null) return;
    setErro('');
    setSalvando(true);
    try {
      await alterarStatus(reserva!.id, status, justificativa, reserva!.updatedAt);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setEditando(false);
      setErro(e instanceof Error ? e.message : 'Não foi possível atualizar a reserva.');
    } finally {
      setSalvando(false);
    }
  }

  async function editar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dados = new FormData(event.currentTarget);
    setSalvando(true);
    setErro('');
    try {
      await editarReserva(reserva!.id, {
        usuarioId: Number(dados.get('usuarioId')),
        espacoId: Number(dados.get('espacoId')),
        data: String(dados.get('data')),
        horarioInicio: String(dados.get('horarioInicio')),
        horarioFim: String(dados.get('horarioFim')),
      }, reserva!.updatedAt);
      setEditando(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível editar a reserva.');
    } finally {
      setSalvando(false);
    }
  }

  async function cancelar() {
    if (window.confirm('Confirmar cancelamento desta reserva?')) {
      await mudarStatus('CANCELADA');
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Voltar */}
      <Link href="/reservas" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        </svg>
        Voltar para reservas
      </Link>

      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-mono text-slate-500 mb-1">Reserva #{reserva.id}</p>
          <h1 className="text-2xl font-bold text-white">{reserva.usuarioNome}</h1>
          <p className="text-slate-400 mt-0.5">{reserva.espacoNome}</p>
        </div>
        <ReservaStatusBadge status={reserva.status} />
      </div>

      {atrasada && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 flex items-center gap-2 text-rose-400 text-sm font-medium">
          ⚠️ O horário da reserva já passou. Realize o check-out urgente para liberar o espaço.
        </div>
      )}

      {erro && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-rose-400 text-sm">
          {erro}
        </div>
      )}

      {/* Card de informações */}
      <div className="rounded-2xl bg-slate-800/50 border border-slate-700/50 p-6 space-y-6">
        <dl className="grid grid-cols-2 gap-5">
          <InfoItem label="Usuário" value={reserva.usuarioNome} />
          <InfoItem label="Espaço" value={reserva.espacoNome} />
          <InfoItem label="Data" value={reserva.data} />
          <InfoItem label="Período" value={`${reserva.horarioInicio} até ${reserva.horarioFim}`} />
          <InfoItem label="Valor / hora" value={`R$ ${reserva.valorPorHora.toFixed(2)}`} />
          {reserva.checkInReal && (
            <InfoItem label="Check-in real" value={new Date(reserva.checkInReal).toLocaleString('pt-BR')} />
          )}
          {reserva.checkOutReal && (
            <InfoItem label="Check-out real" value={new Date(reserva.checkOutReal).toLocaleString('pt-BR')} />
          )}
          <InfoItem label="Criada em" value={new Date(reserva.createdAt).toLocaleString('pt-BR')} />
        </dl>

        {/* Botões de ação */}
        <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-700/50">
          {acao && isManager && (
            <button
              disabled={salvando}
              onClick={() => mudarStatus(acao.status)}
              className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 shadow-lg ${acao.cor}`}
            >
              {salvando ? 'Salvando...' : acao.texto}
            </button>
          )}

          {/* Alterar (Editar) */}
          {podeEditar && <button
            disabled={salvando}
            onClick={() => setEditando(!editando)}
            className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-700 transition-colors"
          >
            {editando ? 'Cancelar edição' : 'Alterar Reserva'}
          </button>}

          {podeCancelar && (reserva.status === 'PENDENTE' || reserva.status === 'CONFIRMADA') && (
            <button
              disabled={salvando}
              onClick={cancelar}
              className="rounded-xl border border-amber-500/30 px-4 py-2.5 text-sm font-semibold text-amber-400 hover:bg-amber-500/10 transition-colors"
            >
              Cancelar reserva
            </button>
          )}

        </div>

        {/* Formulário de edição (Alterar) */}
        {editando && (
          <form key={reserva.updatedAt} onSubmit={editar} className="grid gap-4 sm:grid-cols-2 border-t border-slate-700 pt-5">
            <label className="block">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Usuário *</span>
              <select
                name="usuarioId"
                defaultValue={reserva.usuarioId}
                className="mt-1.5 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 outline-none"
              >
                {usuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Espaço *</span>
              <select
                name="espacoId"
                defaultValue={reserva.espacoId}
                className="mt-1.5 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 outline-none"
              >
                {espacos.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Data *</span>
              <input
                name="data"
                type="date"
                defaultValue={reserva.data}
                className="mt-1.5 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Horário Início *</span>
              <input
                name="horarioInicio"
                type="time"
                defaultValue={reserva.horarioInicio}
                className="mt-1.5 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Horário Fim *</span>
              <input
                name="horarioFim"
                type="time"
                defaultValue={reserva.horarioFim}
                className="mt-1.5 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 outline-none"
              />
            </label>
            <div className="sm:col-span-2 flex gap-3 pt-2">
              <button
                type="submit"
                disabled={salvando}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors disabled:opacity-50"
              >
                {salvando ? 'Salvando...' : 'Salvar Alterações'}
              </button>
              <button
                type="button"
                onClick={() => setEditando(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>

      <section className="rounded-2xl bg-slate-800/50 border border-slate-700/50 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Histórico da reserva</h2>
        {carregandoHistorico ? (
          <p className="text-sm text-slate-400">Carregando histórico...</p>
        ) : erroHistorico ? (
          <p role="alert" className="text-sm text-rose-400">{erroHistorico}</p>
        ) : historico.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma alteração registrada.</p>
        ) : (
          <ol className="space-y-3">
            {historico.map((item) => (
              <li key={item.idRegistro} className="border-l-2 border-indigo-500/50 pl-4">
                <p className="text-sm font-medium text-slate-200">
                  {item.tipoEvento === 'EDICAO' ? 'Agendamento alterado' : `${item.estadoAnterior ?? 'NOVA'} → ${item.novoEstado}`}
                </p>
                <p className="text-sm text-slate-400">{item.justificativa}</p>
                {item.tipoEvento === 'EDICAO' && item.dadosNovos && (
                  <ul className="text-xs text-slate-400">
                    {Object.entries(item.dadosNovos).filter(([campo, valor]) => item.dadosAnteriores?.[campo] !== valor).map(([campo, valor]) => (
                      <li key={campo}>{({ usuarioId: 'Pessoa (ID)', espacoId: 'Sala (ID)', data: 'Data', horarioInicio: 'Inicio', horarioFim: 'Fim' } as Record<string, string>)[campo] ?? campo}: {String(item.dadosAnteriores?.[campo] ?? '\u2014')} {String.fromCharCode(8594)} {String(valor)}</li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-slate-500">
                  {item.autorNome ?? (item.autorId ? `Usuário #${item.autorId}` : 'Autor não identificado')} · {new Date(item.timestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
