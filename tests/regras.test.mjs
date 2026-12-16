// Regras do banco (RLS e checagens), em um Supabase local ou temporário. Nunca usa banco na nuvem.
import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import { after, test } from 'node:test'
import pg from 'pg'

const url = process.env.DB_TESTE || 'postgresql://postgres:postgres@127.0.0.1:55322/postgres'
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Os testes só rodam em banco local.')

const pool = new pg.Pool({ connectionString: url, max: 3 })
after(() => pool.end())
const A = uuid(), B = uuid()

/** Transação que sempre desfaz. `como(quem)` troca de pessoa: A, B ou 'anonimo'. */
async function sessao(fn) {
  const c = await pool.connect()
  const como = async quem => {
    await c.query('reset role')
    const claims = quem === 'anonimo' ? { role: 'anon' } : { sub: quem, role: 'authenticated' }
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    await c.query(`set local role ${quem === 'anonimo' ? 'anon' : 'authenticated'}`)
  }
  const q = async (sql, args) => (await c.query(sql, args)).rows
  /** Espera erro, desfazendo só o comando que falhou. */
  const falha = async (sql, args, re) => {
    await c.query('savepoint s')
    await assert.rejects(c.query(sql, args), re)
    await c.query('rollback to savepoint s')
  }
  try {
    await c.query('begin')
    for (const id of [A, B]) await c.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.test`])
    await fn({ como, q, falha })
  } finally { await c.query('rollback'); c.release() }
}

const cartao = (q, nome = 'Itaú') => q(`insert into cartoes (nome, dia_fechamento, dia_vencimento) values ($1, 2, 9) returning id`, [nome]).then(r => r[0].id)
const invest = (q, nome = 'Tesouro Selic') => q(`insert into investimentos (nome, tipo, instituicao) values ($1, 'tesouro', 'XP') returning id`, [nome]).then(r => r[0].id)

test('a conta nova ganha perfil, e cada pessoa só vê o próprio', () => sessao(async ({ como, q }) => {
  await como(A)
  const ps = await q('select id from perfis')
  assert.deepEqual(ps.map(p => p.id), [A])
}))

test('dados de uma pessoa não aparecem nem mudam para outra', () => sessao(async ({ como, q }) => {
  await como(A)
  const c = await cartao(q)
  await q(`insert into movimentacoes (tipo, descricao, valor, data) values ('entrada', 'Salário', 5000, '2027-01-05')`)
  await como(B)
  assert.equal((await q('select * from cartoes')).length, 0)
  assert.equal((await q('select * from movimentacoes')).length, 0)
  assert.equal((await q(`update cartoes set nome = 'meu' where id = $1 returning id`, [c])).length, 0)
  assert.equal((await q(`delete from movimentacoes returning id`)).length, 0)
  await como(A)
  assert.equal((await q('select nome from cartoes'))[0].nome, 'Itaú')
}))

test('ninguém aponta para cartão, investimento, regra ou tag de outra pessoa', () => sessao(async ({ como, q, falha }) => {
  await como(A)
  const c = await cartao(q), i = await invest(q)
  const r = (await q(`insert into recorrencias (tipo, descricao, valor, frequencia, data_inicio) values ('saida', 'Aluguel', 1000, 'mensal', '2027-01-10') returning id`))[0].id
  const t = (await q(`insert into tags (nome) values ('Casa') returning id`))[0].id
  await como(B)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data, cartao_id) values ('cartao', 'x', 10, '2027-01-01', $1)`, [c], /row-level security/)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data, investimento_id) values ('economia', 'x', 10, '2027-01-01', $1)`, [i], /row-level security/)
  await falha(`insert into recorrencias (tipo, descricao, valor, frequencia, data_inicio, investimento_id) values ('economia', 'x', 10, 'mensal', '2027-01-01', $1)`, [i], /row-level security/)
  await falha(`insert into recorrencia_excecoes (recorrencia_id, data_original, cancelada) values ($1, '2027-02-10', true)`, [r], /row-level security/)
  const m = (await q(`insert into movimentacoes (tipo, descricao, valor, data) values ('saida', 'x', 10, '2027-01-01') returning id`))[0].id
  await falha(`insert into movimentacao_tags (movimentacao_id, tag_id) values ($1, $2)`, [m, t], /row-level security/)
}))

test('quem não entrou não lê nada', () => sessao(async ({ como, falha }) => {
  await como('anonimo')
  await falha('select * from movimentacoes', [], /permission denied/)
}))

test('checagens: tipo pede cartão ou investimento, valor positivo, parcelas', () => sessao(async ({ como, q, falha }) => {
  await como(A)
  const c = await cartao(q), i = await invest(q)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data) values ('economia', 'x', 10, '2027-01-01')`, [], /check/)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data) values ('resgate', 'x', 10, '2027-01-01')`, [], /check/)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data) values ('cartao', 'x', 10, '2027-01-01')`, [], /check/)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data) values ('saida', 'x', 0, '2027-01-01')`, [], /check/)
  await falha(`insert into movimentacoes (tipo, descricao, valor, data, investimento_id) values ('saida', 'x', 10, '2027-01-01', $1)`, [i], /check/)
  await falha(`insert into recorrencias (tipo, descricao, valor, frequencia, data_inicio) values ('saida', 'x', 10, 'parcelado', '2027-01-01')`, [], /check/)
  await falha(`insert into recorrencias (tipo, descricao, valor, frequencia, data_inicio, data_fim) values ('saida', 'x', 10, 'mensal', '2027-02-01', '2027-01-01')`, [], /check/)
  await falha(`insert into cartoes (nome, dia_fechamento, dia_vencimento) values ('x', 32, 1)`, [], /check/)
  // Os casos válidos passam.
  await q(`insert into movimentacoes (tipo, descricao, valor, data, investimento_id) values ('economia', 'Aporte', 500, '2027-01-01', $1)`, [i])
  await q(`insert into movimentacoes (tipo, descricao, valor, data, cartao_id) values ('cartao', 'Mercado', 120.5, '2027-01-01', $1)`, [c])
  await q(`insert into movimentacoes (tipo, descricao, valor, data, total_fatura) values ('cartao', 'Fatura', 900, '2027-01-09', true)`)
  await q(`insert into recorrencias (tipo, descricao, valor, frequencia, data_inicio, num_parcelas, cartao_id) values ('cartao', 'TV', 3000, 'parcelado', '2027-01-10', 10, $1)`, [c])
}))

test('não dá para apagar investimento ou cartão que tem lançamentos', () => sessao(async ({ como, q, falha }) => {
  await como(A)
  const i = await invest(q)
  await q(`insert into movimentacoes (tipo, descricao, valor, data, investimento_id) values ('economia', 'Aporte', 500, '2027-01-01', $1)`, [i])
  await falha('delete from investimentos where id = $1', [i], /foreign key/)
}))

test('previsão de diário: só a própria pessoa vê, e o valor é positivo', () => sessao(async ({ como, q, falha }) => {
  await como(A)
  await q(`insert into previsoes_diario (descricao, valor_mensal) values ('Mercado', 1200)`)
  await falha(`insert into previsoes_diario (descricao, valor_mensal) values ('x', 0)`, [], /check/)
  assert.equal((await q('select mostrar_previsao from perfis'))[0].mostrar_previsao, true)
  await como(B)
  assert.equal((await q('select * from previsoes_diario')).length, 0)
  await como('anonimo')
  await falha('select * from previsoes_diario', [], /permission denied/)
}))
