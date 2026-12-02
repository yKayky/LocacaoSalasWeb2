'use client';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import {
  buscarEspacos,
  buscarUsuarios,
  usuarioAtual,
  criarUsuario as criarUsuarioNaApi,
  atualizarUsuario as atualizarUsuarioNaApi,
  excluirUsuario as excluirUsuarioNaApi,
  criarEspaco as criarEspacoNaApi,
  atualizarEspaco as atualizarEspacoNaApi,
  excluirEspaco as excluirEspacoNaApi,
} from '@/lib/api';

import { ReservaResumoReadDto, Espaco, Usuario, StatusReserva } from '@/types/reserva';
import { AgendarReservaCommand, CommandResult } from '@/types/reserva-command';
import { buscarReservas } from '@/lib/reserva-queries';
import { agendarReserva, reagendarReserva, executarAcaoReserva } from '@/lib/reserva-commands';
import { ApiError, AuthUser } from '@/lib/api';

type Contexto = {
  reservas: ReservaResumoReadDto[];
  revisaoReservas: number;
  usuarios: Usuario[];
  espacos: Espaco[];
  loading: boolean;
  error: string;
  authUser: AuthUser | null;
  criarReserva: (dados: AgendarReservaCommand) => Promise<CommandResult>;
  editarReserva: (id: number, dados: Partial<AgendarReservaCommand>, updatedAtEsperado: string) => Promise<CommandResult>;
  alterarStatus: (id: number, status: StatusReserva, justificativa: string, updatedAtEsperado: string) => Promise<CommandResult>;
  adicionarUsuario: (nome: string) => Promise<Usuario>;
  editarUsuario: (id: number, dados: { nome: string }) => Promise<Usuario>;
  excluirUsuario: (id: number) => Promise<void>;
  adicionarEspaco: (dados: Omit<Espaco, 'id'>) => Promise<Espaco>;
  editarEspaco: (id: number, dados: Partial<Omit<Espaco, 'id'>>) => Promise<Espaco>;
  excluirEspaco: (id: number) => Promise<void>;
};

const ReservaContext = createContext<Contexto | null>(null);

export function ReservaProvider({ children }: { children: ReactNode }) {
  const [revisaoReservas, setRevisaoReservas] = useState(0);
  const [reservas, setReservas] = useState<ReservaResumoReadDto[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [espacos, setEspacos] = useState<Espaco[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    async function iniciar() {
      try {
        const sessao = await usuarioAtual().catch((erro: unknown) => {
          if (erro instanceof ApiError && erro.status === 401) return null;
          throw erro;
        });
        setAuthUser(sessao);
        const [catalogoUsuarios, catalogoEspacos, listaReservas] = await Promise.all([
          sessao ? buscarUsuarios() : Promise.resolve([]),
          sessao ? buscarEspacos() : Promise.resolve([]),
          sessao ? buscarReservas() : Promise.resolve([]),
        ]);
        setUsuarios(catalogoUsuarios);
        setEspacos(catalogoEspacos);
        setReservas(listaReservas);
      } catch (erro) {
        setError(erro instanceof Error ? erro.message : 'Não foi possível carregar os dados.');
      } finally {
        setLoading(false);
      }
    }
    void iniciar();
  }, []);

  useEffect(() => {
    function expirarSessao() {
      setAuthUser(null);
      setReservas([]);
      setUsuarios([]);
      setEspacos([]);
      setError('Sua sessão expirou. Entre novamente.');
    }
    window.addEventListener('sessao-expirada', expirarSessao);
    return () => window.removeEventListener('sessao-expirada', expirarSessao);
  }, []);

  // Reservas
  async function recarregarReservas() {
    try {
      setReservas(await buscarReservas());
    } finally {
      // Invalida os detalhes mesmo se a consulta da lista falhar.
      setRevisaoReservas(prev => prev + 1);
    }
  }

  async function atualizarAposComando(resultado: CommandResult) {
    try {
      await recarregarReservas();
      setError('');
    } catch {
      setError('Alteração salva, mas não foi possível atualizar a lista. Recarregue a página.');
    }
    return resultado;
  }

  async function criarReserva(dados: AgendarReservaCommand) {
    return atualizarAposComando(await agendarReserva(dados));
  }

  async function recuperarConflito(erro: unknown): Promise<never> {
    if (erro instanceof ApiError && erro.status === 409) {
      try {
        await recarregarReservas();
      } catch {
        throw new ApiError('Conflito ao salvar. Recarregue a pagina antes de tentar novamente.', 409);
      }
      throw new ApiError('A operacao nao foi salva. Os dados foram atualizados; revise e tente novamente. ' + erro.message, 409);
    }
    throw erro;
  }

  async function editarReserva(id: number, dados: Partial<AgendarReservaCommand>, updatedAtEsperado: string) {
    const resultado = await reagendarReserva(id, { ...dados, updatedAtEsperado }).catch(recuperarConflito);
    return atualizarAposComando(resultado);
  }

  async function alterarStatus(id: number, status: StatusReserva, justificativa: string, updatedAtEsperado: string) {
    const acaoPorStatus: Partial<Record<StatusReserva, 'CONFIRMAR' | 'INICIAR' | 'FINALIZAR' | 'CANCELAR'>> = {
      CONFIRMADA: 'CONFIRMAR',
      EM_ANDAMENTO: 'INICIAR',
      FINALIZADA: 'FINALIZAR',
      CANCELADA: 'CANCELAR',
    };
    const acao = acaoPorStatus[status];
    if (!acao) throw new Error('Ação de estado inválida.');
    const resultado = await executarAcaoReserva(id, { acao, justificativa, updatedAtEsperado }).catch(recuperarConflito);
    return atualizarAposComando(resultado);
  }

  // Usuários
  async function adicionarUsuario(nome: string) {
    const usuario = await criarUsuarioNaApi({ nome });
    setUsuarios((prev) => [...prev, usuario]);
    return usuario;
  }

  async function editarUsuario(id: number, dados: { nome: string }) {
    const usuario = await atualizarUsuarioNaApi(id, dados);
    setUsuarios((prev) => prev.map((item) => (item.id === id ? usuario : item)));
    await atualizarAposComando({ id });
    return usuario;
  }

  async function excluirUsuario(id: number) {
    await excluirUsuarioNaApi(id);
    setUsuarios((prev) => prev.filter((item) => item.id !== id));
  }

  // Espaços
  async function adicionarEspaco(dados: Omit<Espaco, 'id'>) {
    const espaco = await criarEspacoNaApi(dados);
    setEspacos((prev) => [...prev, espaco]);
    return espaco;
  }

  async function editarEspaco(id: number, dados: Partial<Omit<Espaco, 'id'>>) {
    const espaco = await atualizarEspacoNaApi(id, dados);
    setEspacos((prev) => prev.map((item) => (item.id === id ? espaco : item)));
    await atualizarAposComando({ id });
    return espaco;
  }

  async function excluirEspaco(id: number) {
    await excluirEspacoNaApi(id);
    setEspacos((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <ReservaContext.Provider
      value={{
        reservas,
        revisaoReservas,
        usuarios,
        espacos,
        loading,
        error,
        authUser,
        criarReserva,
        editarReserva,
        alterarStatus,
        adicionarUsuario,
        editarUsuario,
        excluirUsuario,
        adicionarEspaco,
        editarEspaco,
        excluirEspaco,
      }}
    >
      {children}
    </ReservaContext.Provider>
  );
}

export function useReservas() {
  const contexto = useContext(ReservaContext);
  if (!contexto) throw new Error('useReservas deve ser usado dentro de ReservaProvider.');
  return contexto;
}
