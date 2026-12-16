# Controle financeiro

Previsibilidade financeira pessoal: lançamentos avulsos e recorrentes, saldo projetado dia a dia nos próximos
12 meses, cartões com fatura no vencimento e investimentos com aportes e resgates.

React + Vite + TypeScript, com Supabase (banco e login) e Vercel (site). Mesma stack e convenções do
[gestao-estoque](https://github.com/guimadois/gestao-estoque).

- Especificação: [modelo de dados e lógica de projeção](https://claude.ai/artifact/Le2JQRwTdUuyyBCGD2qd3S).
- Motor de projeção: `src/projecao.ts`. É TypeScript puro, sem React nem Supabase, para ser reaproveitado no
  futuro módulo de Pessoa Jurídica do gestao-estoque. Testes em `tests/projecao.test.mjs`.
- Banco: `supabase/migrations/`. Cada pessoa só lê e grava os próprios dados (RLS por `user_id`). Testes em
  `tests/regras.test.mjs`.

## Ambiente local

Precisa do Docker e do Node 22.18 ou mais novo. Os dados são fictícios e nenhum banco na nuvem é usado.
As portas são 553xx, para não brigar com o Supabase local do gestao-estoque (543xx).

1. `npm install`
2. `npm run local:ligar` liga o banco (a primeira vez baixa alguns GB).
3. `npm run local:dados` apaga o banco local e recria com uma conta e dados fictícios.
4. `npm run local` abre o app em http://localhost:5300. Conta `teste@teste.local`; a senha está em
   `scripts/local.mjs`.
5. `npm test` roda os testes (o banco local precisa estar ligado). `npm run test:projecao` roda só os do motor.
6. `npm run local:desligar` desliga o banco e guarda os dados.

## Nuvem (quando o MVP estiver pronto)

Ainda não existe projeto Supabase na nuvem. Quando existir:

- Copie `.env.example` para `.env` com a URL e a chave pública do projeto.
- Contas são criadas no painel do Supabase (Authentication > Users, com Auto Confirm User). Deixe "Allow new
  users to sign up" desligado.
- Na Vercel, `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY` apontam para o projeto.
