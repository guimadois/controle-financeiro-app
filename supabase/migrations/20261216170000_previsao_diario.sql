-- Previsão de diário: gastos variáveis estimados por mês (mercado, transporte, lazer…).
-- A soma ÷ dias do mês vira um "diário previsto" nos dias futuros, que a pessoa liga ou desliga.
create table public.previsoes_diario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  descricao text not null check (length(trim(descricao)) between 1 and 80),
  valor_mensal numeric(12,2) not null check (valor_mensal > 0),
  criado_em timestamptz not null default now()
);
alter table public.previsoes_diario enable row level security;
create policy previsoes_diario_meu on public.previsoes_diario for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.previsoes_diario from anon;
grant select, insert, update, delete on public.previsoes_diario to authenticated;

-- Liga ou desliga os diários previstos nas telas (vale em todos os aparelhos da pessoa).
alter table public.perfis add column mostrar_previsao boolean not null default true;
