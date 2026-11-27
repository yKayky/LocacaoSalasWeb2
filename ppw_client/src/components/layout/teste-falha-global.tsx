"use client";

import { useEffect, useState } from "react";

export default function TesteFalhaGlobal() {
  const [falha, setFalha] = useState(false);

  useEffect(() => {
    function dispararFalha() {
      setFalha(true);
    }

    window.addEventListener("teste-falha-global", dispararFalha);

    return () => {
      window.removeEventListener("teste-falha-global", dispararFalha);
    };
  }, []);

  if (falha) {
    throw new Error(
      "Falha crítica na inicialização do sistema CoworkSpace"
    );
  }

  return null;
}
