"use client";

import { useState } from "react";
import Link from "next/link";

export default function TestesPage() {
  const [falha, setFalha] = useState(false);

  if (falha) {
    throw new Error(
      "Falha ao processar formulário de reserva no client"
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-8">

      <h1 className="mb-2 text-2xl font-bold">
        Painel de testes de resiliência
      </h1>

      <p className="mb-8 text-slate-400">
        Simulação de falhas do sistema de locação de salas.
      </p>

      <div className="space-y-6">

        <section className="rounded-xl border border-slate-700 p-6">
          <h2 className="mb-2 text-lg font-semibold">
            Teste 01 — Falha Client-side
          </h2>

          <p className="mb-4 text-slate-400">
            Simula um erro durante o processamento de uma reserva.
          </p>

          <button
            onClick={() => setFalha(true)}
            className="rounded-lg bg-red-600 px-4 py-2 text-white"
          >
            Simular falha na reserva
          </button>
        </section>

        <section className="rounded-xl border border-slate-700 p-6">
          <h2 className="mb-2 text-lg font-semibold">
            Teste 02 — Falha Server-side
          </h2>

          <p className="mb-4 text-slate-400">
            Simula uma falha de comunicação com o banco de dados.
          </p>

          <Link
            href="/reservas/testes/servidor"
            prefetch={false}
            className="inline-block rounded-lg bg-red-600 px-4 py-2 text-white"
          >
            Simular falha no servidor
          </Link>
        </section>

        <section className="rounded-xl border border-slate-700 p-6">
          <h2 className="mb-2 text-lg font-semibold">
            Teste 03 — Falha Global
          </h2>

          <p className="mb-4 text-slate-400">
            Simula uma falha crítica na estrutura principal do sistema.
          </p>

          <button
            onClick={() =>
              window.dispatchEvent(
                new Event("teste-falha-global")
              )
            }
            className="rounded-lg bg-red-600 px-4 py-2 text-white"
          >
            Simular falha global
          </button>
        </section>

      </div>
    </main>
  );
}
