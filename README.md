# CoworkSpace — Locação de salas

Sistema para cadastrar pessoas e salas e gerenciar reservas, com transições de estado restritas, proteção contra conflitos de horário e trilha de auditoria. Cada conta administra seus próprios dados.

O frontend usa Next.js e React; o backend usa NestJS, Prisma e PostgreSQL. O monitoramento de erros utiliza o Sentry SDK integrado a uma instância local do GlitchTip, executada com Docker no Linux/WSL.

## Diagrama Entidade-Relacionamento (DER)

```mermaid
erDiagram
    Conta ||--o{ Usuario : cadastra
    Conta ||--o{ Espaco : possui
    Conta ||--o{ Reserva : gerencia
    Conta ||--o| CredencialUsuario : autentica
    Conta ||--o{ SessaoUsuario : abre
    Conta o|--o{ HistoricoReserva : autor
    Usuario ||--o{ Reserva : recebe
    Espaco ||--o{ Reserva : recebe
    Reserva ||--o{ HistoricoReserva : registra

    Conta {
        int id PK
        string nome
        PapelUsuario papel
    }
    Usuario {
        int id PK
        int contaId FK
        string nome
    }
    Espaco {
        int id PK
        int contaId FK
        string nome
        string descricao
        int capacidade
        string localizacao
        decimal valorPorHora
    }
    Reserva {
        int id PK
        int contaId FK
        int usuarioId FK
        int espacoId FK
        date data
        string horarioInicio
        string horarioFim
        StatusReserva status
        datetime createdAt
        datetime updatedAt
        datetime checkInReal "Opcional"
        datetime checkOutReal "Opcional"
        int tempoExcedenteMinutos "Legado, sem uso ativo"
        decimal valorExcedente "Legado, sem uso ativo"
    }
    HistoricoReserva {
        int idRegistro PK
        int reservaId FK
        TipoEventoReserva tipoEvento "Opcional para eventos legados"
        json dadosAnteriores "Opcional"
        json dadosNovos "Opcional"
        StatusReserva estadoAnterior "Opcional na criacao"
        StatusReserva novoEstado
        int autorId FK "Opcional no schema"
        string justificativa
        datetime timestamp
    }
    CredencialUsuario {
        int contaId PK, FK
        string email UK
        string senhaHash
    }
    SessaoUsuario {
        int id PK
        int contaId FK
        string tokenHash UK
        datetime expiraEm
        datetime criadaEm
    }
```

`Conta` identifica o login; `Usuario` representa uma pessoa cadastrada para receber reservas e não possui login próprio. As referências compostas de reserva para pessoa e espaço incluem `contaId`, impedindo vínculos entre contas diferentes. `PK` identifica chave primária, `FK` chave estrangeira e `UK` valor único.

`HistoricoReserva` registra criação, edição e transição (`CRIACAO`, `EDICAO`, `TRANSICAO`). Edições guardam os valores anteriores e novos na mesma transação da reserva. O histórico é protegido contra alteração e exclusão. Os campos de excedentes permanecem no banco somente para preservar dados antigos; não há cobrança de excedentes.

## Diagrama simplificado de estados

```mermaid
stateDiagram-v2
    [*] --> PENDENTE: Cadastrar
    PENDENTE --> CONFIRMADA: CONFIRMAR
    CONFIRMADA --> EM_ANDAMENTO: INICIAR (check-in)
    EM_ANDAMENTO --> FINALIZADA: FINALIZAR (check-out)
    PENDENTE --> CANCELADA: CANCELAR
    CONFIRMADA --> CANCELADA: CANCELAR
    FINALIZADA --> [*]
    CANCELADA --> [*]
```

Somente reservas pendentes podem ter seus dados editados. Confirmar, iniciar e finalizar exigem papel `ADMIN` ou `OPERADOR` da própria conta. O cancelamento é permitido à conta proprietária nos estados indicados. O check-in deve ocorrer dentro do período reservado e exige que a sala esteja livre. `FINALIZADA` e `CANCELADA` não possuem transições de saída.

Edições e ações exigem `updatedAtEsperado`, correspondente à versão exibida ao usuário. Uma versão antiga retorna HTTP 409; a interface atualiza os dados para revisão. Reservas não são excluídas pelo fluxo da aplicação: utiliza-se o cancelamento para preservar a auditoria.

## Arquitetura CQRS — módulo de reservas

O módulo principal foi reorganizado em `ppw_server/src/modules/reservas`, separando operações de escrita (**Commands**) das consultas (**Queries**). O antigo `ReservasService` e os casos de uso substituídos foram removidos.

- `commands/`: contratos de entrada e handlers de agendamento, reagendamento e execução de ações de negócio (confirmar, iniciar, finalizar e cancelar). Validam as invariantes, permissões, versão da reserva e conflitos de horário antes de executar as mutações. Retornam somente o ID.
- `queries/`: parâmetros de busca e handlers de listagem, detalhe e histórico. Dependem de uma porta exclusiva de leitura, sem métodos de mutação nem regras de escrita.
- `dtos/reserva-read.dto.ts`: projeções específicas para as telas; o resumo traz nomes de usuário e espaço já resolvidos, o detalhe acrescenta valor por hora e datas reais, e o histórico apresenta autor e alterações auditadas.
- `controllers/`: dois controllers independentes, um para Commands e outro para Queries.
- `domain/` e `infrastructure/`: as regras de domínio e transações de escrita permanecem preservadas; a leitura usa um repositório Prisma separado, com seleção explícita dos campos e filtro pela conta autenticada.

### Fluxo de um Command e de uma Query

```mermaid
flowchart LR
    A[Next.js: formulário ou ação] -->|POST ou PATCH| B[ReservasCommandController]
    B --> C[Command + Handler]
    C --> D[Regras de domínio e permissões]
    D --> E[ReservaPrismaRepository]
    E -->|Transação: reserva e auditoria| DB[(PostgreSQL)]
    E -->|ID| B
    B -->|id| A

    F[Next.js: lista ou detalhe] -->|GET| G[ReservasQueryController]
    G --> H[Query + Handler]
    H --> I[ReservaReadPrismaRepository]
    I -->|SELECT com filtro de conta| DB
    I -->|Read DTO projetado| G
    G -->|JSON de leitura| F
```

### Contratos HTTP

| Método e rota | Intenção | Resposta |
| --- | --- | --- |
| `POST /reservas` | Agendar reserva | 201 — `{ "id": 1 }` |
| `PATCH /reservas/:id` | Reagendar reserva pendente | 200 — `{ "id": 1 }` |
| `POST /reservas/:id/acoes` | Confirmar, iniciar, finalizar ou cancelar | 201 — `{ "id": 1 }` |
| `GET /reservas` | Listar resumos | `ReservaResumoReadDto[]` |
| `GET /reservas/:id` | Consultar detalhes | `ReservaDetalheReadDto` |
| `GET /reservas/:id/historico` | Consultar auditoria | `HistoricoReservaReadDto[]` |

No Next.js, `src/lib/reserva-commands.ts` utiliza os contratos de entrada de `src/types/reserva-command.ts`; `src/lib/reserva-queries.ts` utiliza os contratos de leitura de `src/types/reserva.ts`. O provider atualiza a interface por meio de uma nova Query após cada Command, inclusive em conflitos de versão. O detalhe consulta sua própria projeção e o histórico, sem montar os nomes e o valor da sala a partir de outras listagens.

Esta implementação utiliza CQRS com o mesmo PostgreSQL para leitura e escrita, sem necessidade de duplicar bancos ou adicionar Event Sourcing. A auditoria, as transações e os bloqueios existentes continuam protegendo as mutações.

## Como executar localmente

**Pré-requisitos:** Node.js 22 LTS ou 24 LTS, npm, PostgreSQL acessível e Docker com Docker Compose no Linux ou WSL 2 para executar o GlitchTip.

| Serviço | Endereço/porta |
| --- | --- |
| Frontend Next.js | http://localhost:3000 |
| API NestJS | http://localhost:8001 |
| GlitchTip | http://localhost:8000 |
| PostgreSQL da aplicação | 5432 (ou a porta configurada) |
| PostgreSQL e Redis do GlitchTip | Portas internas da rede Docker |

### 1. Preparar o banco da aplicação

Para uma instalação nova, conecte-se ao PostgreSQL pelo pgAdmin ou psql e execute:

```sql
CREATE DATABASE coworkspace;
```

Conecte-se ao banco `coworkspace` e execute:

```sql
CREATE SCHEMA IF NOT EXISTS bi3041468;
```

Caso já exista um banco configurado para a aplicação, utilize-o sem recriá-lo. O banco do GlitchTip é separado e não deve ser utilizado para armazenar reservas.

### 2. Subir o GlitchTip (Linux/WSL)

Execute os comandos abaixo no terminal Linux, a partir da raiz do repositório. No Windows, entre primeiro no WSL com `wsl` e acesse a pasta do projeto em `/mnt/c/Users/<usuario>/LocacaoSalasWeb2`.

```bash
cd infra
docker --version
docker compose version
```

Crie a configuração local com uma chave secreta, somente se o arquivo ainda não existir:

```bash
if [ ! -f .env ]; then
  printf 'GLITCHTIP_SECRET_KEY=%s\n' "$(openssl rand -hex 32)" > .env
fi
```

Valide a configuração e inicie a infraestrutura:

```bash
docker compose config --quiet
docker compose up -d postgres redis
docker compose run --rm --no-deps web ./bin/run-migrate.sh
docker compose up -d
docker compose ps
```

O arquivo `infra/docker-compose.yml` define quatro serviços: PostgreSQL 17, Redis 7, GlitchTip Web e GlitchTip Worker (6.2.6). O PostgreSQL e o Redis do monitoramento não publicam portas para o host, evitando conflito com o banco da aplicação. O volume de dados preserva o banco do GlitchTip, e o volume de uploads é compartilhado entre Web e Worker.

Abra [http://localhost:8000](http://localhost:8000), crie uma conta, uma organização e um projeto para Next.js ou JavaScript. Copie a DSN gerada nas configurações do projeto.

Para consultar logs ou encerrar os serviços preservando os dados:

```bash
docker compose logs --tail=50 web worker
docker compose stop
```

Não utilize `docker compose down -v` se desejar preservar eventos e configurações.

### 3. Configurar o ambiente

No PowerShell, a partir da raiz do projeto, copie os exemplos de configuração, sem sobrescrever arquivos existentes:

```powershell
if (!(Test-Path ppw_server/.env)) {
    Copy-Item ppw_server/.env.example ppw_server/.env
}
if (!(Test-Path ppw_client/.env.local)) {
    Copy-Item ppw_client/.env.example ppw_client/.env.local
}
```

Configure `ppw_server/.env` **antes de instalar as dependências**; a instalação gera o cliente Prisma e precisa de `DATABASE_URL`:

```dotenv
DATABASE_URL="postgresql://postgres:SUA_SENHA_LOCAL@127.0.0.1:5432/coworkspace?schema=bi3041468"
CORS_ORIGINS=http://localhost:3000
```

Ajuste usuário, senha, host, porta e nome do banco conforme seu PostgreSQL. Caracteres especiais na senha devem ser codificados para URL. Mantenha o schema `bi3041468` e use um usuário com permissão para criar tabelas, índices, funções e triggers nesse schema.

Em `ppw_client/.env.local`, configure:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8001
NEXT_PUBLIC_SENTRY_DSN=http://SUA_CHAVE_PUBLICA@localhost:8000/ID_DO_PROJETO
```

Substitua a DSN de exemplo pela gerada na sua instância do GlitchTip. Caso a origem do frontend mude, ajuste `CORS_ORIGINS` no backend; múltiplas origens são separadas por vírgula. Reinicie os processos depois de alterá-las. A URL pública da API e a DSN são incorporadas ao build do frontend.

Arquivos `.env`, `.env.local`, tokens de autenticação e chaves secretas não devem ser enviados ao Git.

### 4. Iniciar o backend

No primeiro terminal PowerShell, a partir da raiz do projeto:

```powershell
cd ppw_server
npm ci
npm run db:setup
npm run start:dev
```

O comando `db:setup` sincroniza as tabelas, gera o cliente Prisma, aplica as constraints e verifica as proteções do banco. O processo suportado utiliza `db push` e SQL complementar; o arquivo antigo em `prisma/migrations` não é um histórico completo para `migrate deploy`. Em bancos existentes, não aceite perda de dados nem execute reset para corrigir incompatibilidades.

A API fica em **http://localhost:8001**.

### 5. Iniciar o frontend

Em outro terminal PowerShell, a partir da raiz do projeto:

```powershell
cd ppw_client
npm ci
npm run dev
```

Acesse **http://localhost:3000** e crie sua conta para começar. O cadastro cria um administrador da própria conta. Cadastre uma pessoa em **Usuários**, uma sala em **Espaços** e depois uma reserva. Use o detalhe da reserva para acompanhar os estados e o histórico.

Mantenha os dois terminais abertos. Para encerrar a aplicação, pressione `Ctrl+C` em cada terminal.

## Resiliência e monitoramento de erros

### Arquitetura

O Sentry SDK (`@sentry/nextjs`) captura exceções da aplicação Next.js e envia os eventos para a instância local do GlitchTip por meio da DSN configurada. O monitoramento é independente do banco e das regras de negócio do sistema.

```mermaid
flowchart LR
    A[Aplicação Next.js] --> B[Error Boundary]
    B --> C[Interface de recuperação]
    A --> D[Sentry SDK]
    B --> D
    D --> E[GlitchTip Web]
    E --> F[(PostgreSQL do GlitchTip)]
    E --> G[Redis]
    G --> H[GlitchTip Worker]
    H --> F
```

A inicialização do SDK está dividida entre navegador, servidor e Edge Runtime, com identificação do ambiente de execução. O hook `onRequestError` permite a captura de exceções do servidor Next.js.

| Arquivo (em `ppw_client`) | Responsabilidade |
| --- | --- |
| `src/instrumentation-client.ts` | Inicializa o SDK no navegador. |
| `src/instrumentation.ts` | Carrega a configuração do runtime e registra o hook de erros de requisição. |
| `src/sentry.server.config.ts` | Inicializa o SDK no servidor. |
| `src/sentry.edge.config.ts` | Inicializa o SDK no Edge Runtime. |
| `next.config.ts` | Integra o SDK à configuração do Next.js. |

### Tratamento de falhas por rota

O arquivo `ppw_client/src/app/reservas/error.tsx` é um Client Component que recebe `error` e `reset`. Ele utiliza `useEffect` e `Sentry.captureException(error)` para encaminhar a exceção ao GlitchTip.

Quando ocorre uma falha de renderização no segmento de reservas, o conteúdo afetado é substituído por uma mensagem contextualizada, mantendo o layout e o menu lateral disponíveis. O botão **Tentar novamente** chama `reset()` para tentar renderizar novamente o segmento. Se a origem da falha persistir, a interface de erro pode reaparecer.

### Tratamento de falhas globais

O arquivo `ppw_client/src/app/global-error.tsx` trata falhas críticas não capturadas pelas proteções internas, incluindo erros na estrutura do layout raiz. O componente possui as tags `<html>` e `<body>`, pois substitui o layout principal durante a falha.

A exceção é enviada ao GlitchTip por meio de `Sentry.captureException(error)` dentro de um `useEffect`. A tela oferece uma tentativa de recuperação e permanece independente do menu lateral e dos componentes do layout original.

### Cenários de teste

A rota [http://localhost:3000/reservas/testes](http://localhost:3000/reservas/testes) contém três disparadores intencionais, destinados à demonstração acadêmica.

| Cenário | Falha simulada | Resultado observado |
| --- | --- | --- |
| Client-side | Falha de renderização do formulário de reserva, disparada por alteração de estado. | Exibição do Error Boundary de reservas, com opção de nova tentativa. |
| Server-side | Exceção assíncrona antes da renderização ao simular uma falha de banco na consulta de reservas. | Exibição do Error Boundary de reservas e captura da exceção original no servidor. |
| Global | Exceção de um componente de teste inserido no layout raiz, disparada por um evento do navegador. | Substituição do layout pelo Global Error Boundary. |

No teste de servidor, a captura explícita inclui as tags `modulo=reservas`, `tipo=server-side` e `simulacao=true`. A falha é intencionalmente persistente: para voltar ao painel, acesse novamente a rota de testes. Nenhum dos três cenários precisa derrubar o banco real ou alterar reservas existentes.

Para demonstrar as interfaces sem a sobreposição de depuração do Next.js, encerre o frontend em desenvolvimento e execute:

```powershell
cd ppw_client
npx tsc --noEmit
npm run build
npm run start
```

1. Abra `/reservas/testes` e selecione o teste client-side. Verifique a interface de erro e utilize **Tentar novamente**.
2. Selecione o teste de servidor. Verifique a interface de erro e retorne ao painel pela URL.
3. Selecione o teste global. Verifique a substituição do layout e utilize **Tentar novamente**.
4. Acesse o GlitchTip, abra **Issues** e confira o evento mais recente de cada cenário.

Os disparadores devem permanecer restritos ao ambiente de demonstração acadêmica; não devem ser expostos em um ambiente público de produção.

### Validação no GlitchTip

Os três cenários foram registrados na instância local. Os eventos exibem a mensagem da exceção, stack trace, ambiente, release, informações do SDK e breadcrumbs de navegação e requisições.

A captura de exceções foi validada também em modo de produção. Nos eventos de produção analisados, o stack trace ainda apresenta arquivos JavaScript minificados; o mapeamento para os arquivos TypeScript originais não foi confirmado. A existência do stack trace e dos metadados independe desse mapeamento.

Para configurar opcionalmente o upload de source maps, crie um token em **Profile → Auth Tokens**, com as permissões necessárias de leitura da organização e do projeto e gerenciamento de releases. Em `ppw_client/.env.local`, acrescente:

```dotenv
SENTRY_AUTH_TOKEN=SEU_TOKEN_PRIVADO
SENTRY_ORG=locacao-de-salas
SENTRY_PROJECT=locacaosalas-web2
SENTRY_URL=http://localhost:8000
```

Use os identificadores da sua organização e projeto. Recompile o frontend e verifique o resultado do upload e o stack trace de um novo evento. O token é opcional para a captura de erros e **não** deve receber o prefixo `NEXT_PUBLIC_` nem ser versionado.

Referência: [Documentação do GlitchTip para Next.js](https://glitchtip.com/sdkdocs/javascript-nextjs/).

### Evidências dos testes

As capturas de tela devem ser organizadas na pasta `docs/monitoramento/` do repositório, conforme a estrutura abaixo:

| Arquivo | Evidência |
| --- | --- |
| `erro-client.png` | Interface do Error Boundary da rota de reservas durante a falha client-side. |
| `erro-server.png` | Interface do Error Boundary durante a falha assíncrona. |
| `erro-global.png` | Interface do Global Error Boundary, sem o menu lateral. |
| `glitchtip-issues.png` | Lista de exceções registradas no GlitchTip. |
| `glitchtip-stacktrace.png` | Detalhes do evento de produção, stack trace e metadados. |
| `docker-containers.png` | Estado dos quatro serviços do GlitchTip (evidência complementar). |

## Verificação e atualizações

No diretório `ppw_server`:

```powershell
npm run db:check
npm test -- --runInBand
npm run test:postgres
npm run build
```

`db:check` confere a estrutura e as proteções SQL. Os testes PostgreSQL utilizam tabelas temporárias de teste com prefixo aleatório no schema do projeto e as removem ao terminar; exigem o banco preparado e permissões de criação de objetos. Eles verificam concorrência, isolamento, ocupação exclusiva, rollback e auditoria imutável.

No diretório `ppw_client`:

```powershell
npm run lint
npx tsc --noEmit
npm run build
```

Depois de atualizar o projeto, execute novamente `npm ci` nos diretórios cujas dependências mudaram e `npm run db:setup` no backend quando necessário, antes de iniciar a API. Não execute reset nem aceite perda de dados para resolver incompatibilidades de registros existentes.

| Problema | O que verificar |
| --- | --- |
| Conexão com o banco expirou ou recusada | Serviço PostgreSQL, host, porta, VPN/rede e `DATABASE_URL`. |
| Campos ou triggers ausentes | Execute `npm run db:setup` em `ppw_server`, observando eventuais alertas de perda de dados. |
| Frontend não acessa a API | Backend na porta 8001, `NEXT_PUBLIC_API_URL` e origem em `CORS_ORIGINS`. |
| Porta ocupada | Encerre a instância anterior; não execute a API e o GlitchTip na mesma porta. Se alterar a porta do frontend, ajuste o CORS. |
| Docker não reconhecido no Windows | Execute os comandos Docker dentro do WSL, se o Docker estiver instalado no Linux. |
| GlitchTip não recebe eventos | Verifique os containers, a DSN, a configuração do SDK e se o frontend foi reiniciado/recompilado. |
| Stack trace minificado | Verifique a configuração de source maps, as permissões do token e o resultado da compilação. |
| Check-in recusado | Horário de Brasília dentro da reserva, estado `CONFIRMADA` e ausência de outra reserva em andamento na sala. |
