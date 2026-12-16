# Regras do projeto

- Mesma stack e convenções do gestao-estoque (React + Vite + TS, Supabase, Vercel), código e textos em português.
- `src/projecao.ts` não importa React, Supabase nem nada do navegador: é o motor reaproveitável. Toda regra
  nova de cálculo entra com teste em `tests/projecao.test.mjs`.
- Toda mudança de banco é uma migration nova em `supabase/migrations/`, com teste em `tests/regras.test.mjs`.
- Valores no banco são sempre positivos; quem diz se soma ou subtrai é o tipo.
- Fluxo de branches: issues saem de `develop`, PRs vão para `develop`. `main` só recebe de `develop`.
- Testes de banco só rodam em banco local. Nunca rodar `local:dados` contra a nuvem.
