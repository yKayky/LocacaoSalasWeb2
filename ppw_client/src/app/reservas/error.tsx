"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

type ErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ReservasError({
  error,
  reset,
}: ErrorProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md rounded-xl border p-8 text-center">
        <AlertTriangle
          size={48}
          className="mx-auto mb-4 text-red-500"
        />

        <h2 className="mb-2 text-xl font-semibold">
          Não foi possível carregar as reservas
        </h2>

        <p className="mb-6 text-gray-500">
          Ocorreu um problema inesperado.
          Tente novamente em alguns instantes.
        </p>

        <button
          onClick={() => reset()}
          className="mx-auto flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white"
        >
          <RefreshCw size={18} />
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
