// Dados fictícios para o ambiente local: um ano típico, com salário, contas, cartão e investimentos.
const ok = ({ data, error }) => { if (error) throw error; return data }

/** `sb` já está logado na conta de teste. As datas partem do mês atual. */
export async function carregarDados(sb) {
  const hoje = new Date(), ano = hoje.getFullYear(), mes = hoje.getMonth() + 1
  const dia = (d, m = 0) => { const x = new Date(Date.UTC(ano, mes - 1 + m, d)); return x.toISOString().slice(0, 10) }
  const { data: { user } } = await sb.auth.getUser()
  ok(await sb.from('perfis').update({ saldo_inicial: 2500, data_saldo_inicial: dia(1) }).eq('id', user.id))

  const [itau, nubank] = ok(await sb.from('cartoes').insert([
    { nome: 'Itaú', dia_fechamento: 2, dia_vencimento: 9 }, { nome: 'Nubank', dia_fechamento: 4, dia_vencimento: 12 },
  ]).select('id,nome').order('nome'))
  const [cdb, reserva, selic] = ok(await sb.from('investimentos').insert([
    { nome: 'CDB 110% CDI', tipo: 'renda_fixa', instituicao: 'Nubank' },
    { nome: 'Reserva de emergência', tipo: 'reserva', instituicao: 'Itaú' },
    { nome: 'Tesouro Selic 2029', tipo: 'tesouro', instituicao: 'XP' },
  ]).select('id,nome').order('nome'))
  const [casa, lazer] = ok(await sb.from('tags').insert([{ nome: 'Casa', cor: '#c2410c' }, { nome: 'Lazer', cor: '#4338ca' }]).select('id,nome').order('nome'))

  const regras = ok(await sb.from('recorrencias').insert([
    { tipo: 'entrada', descricao: 'Salário', valor: 8500, frequencia: 'mensal', data_inicio: dia(5) },
    { tipo: 'saida', descricao: 'Financiamento apê', valor: 1620.49, frequencia: 'mensal', data_inicio: dia(25) },
    { tipo: 'saida', descricao: 'Contas da casa', valor: 668.88, frequencia: 'mensal', data_inicio: dia(10) },
    { tipo: 'diario', descricao: 'Mercado da semana', valor: 280, frequencia: 'semanal', data_inicio: dia(3) },
    { tipo: 'economia', descricao: 'Aporte mensal', valor: 800, frequencia: 'mensal', data_inicio: dia(6), investimento_id: selic.id },
    { tipo: 'cartao', descricao: 'Streaming e apps', valor: 89.9, frequencia: 'mensal', data_inicio: dia(15), cartao_id: nubank.id },
    { tipo: 'cartao', descricao: 'Notebook', valor: 4800, frequencia: 'parcelado', num_parcelas: 10, data_inicio: dia(8), cartao_id: itau.id },
  ]).select('id,descricao'))
  ok(await sb.from('recorrencia_tags').insert([
    { recorrencia_id: regras.find(r => r.descricao === 'Contas da casa').id, tag_id: casa.id },
    { recorrencia_id: regras.find(r => r.descricao === 'Financiamento apê').id, tag_id: casa.id },
  ]))
  const movs = ok(await sb.from('movimentacoes').insert([
    { tipo: 'diario', descricao: 'Padaria', valor: 23.5, data: dia(2) },
    { tipo: 'cartao', descricao: 'Restaurante', valor: 186.4, data: dia(7), cartao_id: itau.id },
    { tipo: 'economia', descricao: 'Reserva', valor: 1500, data: dia(6), investimento_id: reserva.id },
    { tipo: 'economia', descricao: 'CDB', valor: 2000, data: dia(6, 1), investimento_id: cdb.id },
    { tipo: 'resgate', descricao: 'Resgate para viagem', valor: 1000, data: dia(10, 3), investimento_id: cdb.id },
    { tipo: 'entrada', descricao: '13º salário', valor: 4250, data: dia(20, 11 - (mes - 1) < 0 ? 12 : 12 - mes) },
  ]).select('id,descricao'))
  ok(await sb.from('previsoes_diario').insert([{ descricao: 'Mercado e padaria', valor_mensal: 900 }, { descricao: 'Transporte', valor_mensal: 400 }, { descricao: 'Lazer', valor_mensal: 500 }]))
  ok(await sb.from('movimentacao_tags').insert({ movimentacao_id: movs.find(m => m.descricao === 'Restaurante').id, tag_id: lazer.id }))
}
