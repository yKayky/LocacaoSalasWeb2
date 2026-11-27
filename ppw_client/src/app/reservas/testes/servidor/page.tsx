import * as Sentry from "@sentry/nextjs";

export const dynamic = "force-dynamic";

async function consultarReservas() {
  await new Promise((resolve) => setTimeout(resolve, 1000));

  throw new Error(
    "Falha na conexão com o banco de dados ao consultar reservas"
  );
}

export default async function ServidorPage() {
  try {
    await consultarReservas();
  } catch (error) {
    Sentry.captureException(error, {
      tags: {
        modulo: "reservas",
        tipo: "server-side",
        simulacao: "true",
      },
    });

    throw error;
  }

  return <h1>Reservas carregadas</h1>;
}
