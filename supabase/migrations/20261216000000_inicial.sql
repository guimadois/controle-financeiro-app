-- Controle financeiro: tabelas e permissões.
-- Cada pessoa só lê e grava os próprios dados (RLS por user_id). Valores são sempre positivos:
-- quem diz se soma ou subtrai é o tipo. A projeção é calculada no navegador (src/projecao.ts).

-- ---------- Tabelas ----------
create table public.perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text not null default '' check (length(nome) <= 80),
  saldo_inicial numeric(12,2) not null default 0,
  data_saldo_inicial date not null default current_date,
  criado_em timestamptz not null default now()
);

create table public.cartoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  dia_fechamento int not null check (dia_fechamento between 1 and 31),
  dia_vencimento int not null check (dia_vencimento between 1 and 31),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.investimentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 80),
  tipo text not null default 'outro' check (tipo in ('reserva','renda_fixa','tesouro','acoes','fii','fundos','previdencia','cripto','outro')),
  instituicao text not null default '' check (length(instituicao) <= 80),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 40),
  cor text not null default '#57524b' check (cor ~ '^#[0-9a-fA-F]{6}$')
);
create unique index tags_nome on public.tags (user_id, lower(nome));

-- Regras de lançamentos que se repetem. As ocorrências são calculadas na projeção, não gravadas.
create table public.recorrencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('entrada','saida','diario','cartao','economia','resgate')),
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  valor numeric(12,2) not null check (valor > 0),
  frequencia text not null check (frequencia in ('mensal','semanal','diaria','parcelado')),
  data_inicio date not null,
  data_fim date check (data_fim >= data_inicio),
  num_parcelas int check (num_parcelas between 2 and 48),
  cartao_id uuid references public.cartoes on delete restrict,
  investimento_id uuid references public.investimentos on delete restrict,
  total_fatura boolean not null default false,
  criado_em timestamptz not null default now(),
  check ((frequencia = 'parcelado') = (num_parcelas is not null)),
  check ((tipo = 'cartao') = (cartao_id is not null)),
  check ((tipo in ('economia','resgate')) = (investimento_id is not null)),
  check (not total_fatura or tipo = 'cartao')
);

-- "Só esta ocorrência": muda valor, data, ou cancela uma ocorrência de uma regra.
create table public.recorrencia_excecoes (
  recorrencia_id uuid not null references public.recorrencias on delete cascade,
  data_original date not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nova_data date,
  novo_valor numeric(12,2) check (novo_valor > 0),
  cancelada boolean not null default false,
  primary key (recorrencia_id, data_original)
);

create table public.movimentacoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('entrada','saida','diario','cartao','economia','resgate')),
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  valor numeric(12,2) not null check (valor > 0),
  data date not null,
  cartao_id uuid references public.cartoes on delete restrict,
  investimento_id uuid references public.investimentos on delete restrict,
  total_fatura boolean not null default false,
  criado_em timestamptz not null default now(),
  check ((tipo = 'cartao') = (cartao_id is not null) or (tipo = 'cartao' and total_fatura)),
  check ((tipo in ('economia','resgate')) = (investimento_id is not null)),
  check (not total_fatura or tipo = 'cartao')
);
create index movimentacoes_data on public.movimentacoes (user_id, data);

create table public.movimentacao_tags (
  movimentacao_id uuid not null references public.movimentacoes on delete cascade,
  tag_id uuid not null references public.tags on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (movimentacao_id, tag_id)
);
create table public.recorrencia_tags (
  recorrencia_id uuid not null references public.recorrencias on delete cascade,
  tag_id uuid not null references public.tags on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (recorrencia_id, tag_id)
);

-- ---------- Permissões ----------
-- Uma tabela com user_id: só a própria pessoa lê e grava. As ligações a cartão, investimento,
-- regra e tag também precisam ser dela (as regras "ref_*" abaixo), para ninguém apontar para dado alheio.
create function public.e_meu(tabela regclass, alvo uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare ok boolean;
begin
  if alvo is null then return true; end if;
  execute format('select exists (select 1 from %s where id = $1 and user_id = auth.uid())', tabela) into ok using alvo;
  return ok;
end $$;
revoke all on function public.e_meu(regclass, uuid) from public;
grant execute on function public.e_meu(regclass, uuid) to authenticated;

alter table public.perfis enable row level security;
create policy perfis_meu on public.perfis for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['cartoes','investimentos','tags'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_meu', t);
  end loop;
end $$;

alter table public.recorrencias enable row level security;
create policy recorrencias_meu on public.recorrencias for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.e_meu('public.cartoes', cartao_id) and public.e_meu('public.investimentos', investimento_id));

alter table public.movimentacoes enable row level security;
create policy movimentacoes_meu on public.movimentacoes for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.e_meu('public.cartoes', cartao_id) and public.e_meu('public.investimentos', investimento_id));

alter table public.recorrencia_excecoes enable row level security;
create policy excecoes_meu on public.recorrencia_excecoes for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.e_meu('public.recorrencias', recorrencia_id));

alter table public.movimentacao_tags enable row level security;
create policy movimentacao_tags_meu on public.movimentacao_tags for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.e_meu('public.movimentacoes', movimentacao_id) and public.e_meu('public.tags', tag_id));

alter table public.recorrencia_tags enable row level security;
create policy recorrencia_tags_meu on public.recorrencia_tags for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.e_meu('public.recorrencias', recorrencia_id) and public.e_meu('public.tags', tag_id));

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Perfil criado junto com a conta.
create function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome) values (new.id, coalesce(new.raw_user_meta_data->>'nome', ''));
  return new;
end $$;
create trigger ao_criar_conta after insert on auth.users for each row execute function public.criar_perfil();
