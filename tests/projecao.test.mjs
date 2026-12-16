// Regras do motor de projeção. Não usa banco: roda direto no Node (22.18+ lê TypeScript).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dataNoMes, expandir, previsaoDoDia, projetar, saldoInvestimentos, totaisDoMes, vencimentoDaCompra } from '../src/projecao.ts'

const L = (tipo, valor, data, extra = {}) => ({ id: `${tipo}-${data}-${valor}`, tipo, descricao: tipo, valor, data, ...extra })
const dia = (dias, data) => dias.find(d => d.data === data)

test('saldo acumula dia a dia como na planilha', () => {
  const dias = projetar({ saldoInicial: 100, dataSaldoInicial: '2027-01-01', ate: '2027-01-05', lancamentos: [
    L('entrada', 1000, '2027-01-02'), L('saida', 300, '2027-01-03'), L('diario', 50.5, '2027-01-03'), L('economia', 200, '2027-01-04'), L('resgate', 20, '2027-01-05', { investimentoId: 'x' }),
  ] })
  assert.deepEqual(dias.map(d => d.saldo), [100, 1100, 749.5, 549.5, 569.5])
  assert.equal(dia(dias, '2027-01-03').saida, 300)
  assert.equal(dia(dias, '2027-01-03').diario, 50.5)
})

test('lançamento no dia do saldo inicial já conta; antes dele, não', () => {
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-10', ate: '2027-01-10', lancamentos: [L('entrada', 10, '2027-01-10'), L('entrada', 99, '2027-01-09')] })
  assert.equal(dias[0].saldo, 10)
})

test('centavos não acumulam erro de arredondamento', () => {
  const lancamentos = Array.from({ length: 10 }, (_, i) => L('diario', 0.1, '2027-01-01', { id: 'd' + i }))
  const [d] = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-01-01', lancamentos })
  assert.equal(d.saldo, -1)
})

test('mensal usa o último dia em meses mais curtos', () => {
  assert.equal(dataNoMes(2027, 2, 31), '2027-02-28')
  assert.equal(dataNoMes(2028, 2, 31), '2028-02-29')
  assert.equal(dataNoMes(2027, 13, 5), '2028-01-05')
  const r = { id: 'r', tipo: 'saida', descricao: 'Aluguel', valor: 1000, frequencia: 'mensal', dataInicio: '2027-01-31' }
  assert.deepEqual(expandir(r, '2027-04-30').map(l => l.data), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
})

test('mensal respeita data de fim', () => {
  const r = { id: 'r', tipo: 'entrada', descricao: 'Salário', valor: 5000, frequencia: 'mensal', dataInicio: '2027-01-05', dataFim: '2027-02-28' }
  assert.equal(expandir(r, '2027-12-31').length, 2)
})

test('semanal e diária', () => {
  const s = { id: 's', tipo: 'diario', descricao: 'Feira', valor: 80, frequencia: 'semanal', dataInicio: '2027-01-01' }
  assert.deepEqual(expandir(s, '2027-01-22').map(l => l.data), ['2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22'])
  const d = { id: 'd', tipo: 'diario', descricao: 'Café', valor: 5, frequencia: 'diaria', dataInicio: '2027-01-30', dataFim: '2027-02-02' }
  assert.equal(expandir(d, '2027-12-31').length, 4)
})

test('parcelado divide em centavos e joga a sobra na última parcela', () => {
  const r = { id: 'p', tipo: 'saida', descricao: 'Sofá', valor: 1000, frequencia: 'parcelado', numParcelas: 3, dataInicio: '2027-01-10' }
  const ps = expandir(r, '2030-01-01')
  assert.deepEqual(ps.map(p => p.valor), [333.33, 333.33, 333.34])
  assert.deepEqual(ps.map(p => p.descricao), ['Sofá (1/3)', 'Sofá (2/3)', 'Sofá (3/3)'])
  assert.deepEqual(ps.map(p => p.data), ['2027-01-10', '2027-02-10', '2027-03-10'])
})

test('exceções: cancelar, mudar valor e mudar data de uma ocorrência', () => {
  const r = { id: 'r', tipo: 'saida', descricao: 'Academia', valor: 100, frequencia: 'mensal', dataInicio: '2027-01-05' }
  const ex = [
    { recorrenciaId: 'r', dataOriginal: '2027-02-05', cancelada: true },
    { recorrenciaId: 'r', dataOriginal: '2027-03-05', novoValor: 150 },
    { recorrenciaId: 'r', dataOriginal: '2027-04-05', novaData: '2027-04-20' },
    { recorrenciaId: 'outra', dataOriginal: '2027-01-05', cancelada: true },
  ]
  assert.deepEqual(expandir(r, '2027-04-30', ex).map(l => [l.data, l.valor]), [['2027-01-05', 100], ['2027-03-05', 150], ['2027-04-20', 100]])
})

test('fatura: compra antes do fechamento cai na fatura do mês; no dia do fechamento ou depois, na seguinte', () => {
  const itau = { id: 'itau', nome: 'Itaú', diaFechamento: 2, diaVencimento: 9 }
  assert.equal(vencimentoDaCompra('2027-01-01', itau), '2027-01-09')
  assert.equal(vencimentoDaCompra('2027-01-02', itau), '2027-02-09')
  assert.equal(vencimentoDaCompra('2027-01-05', itau), '2027-02-09')
  // Vence antes do dia de fechamento: o vencimento é no mês seguinte ao fechamento.
  const outro = { id: 'o', nome: 'Outro', diaFechamento: 25, diaVencimento: 5 }
  assert.equal(vencimentoDaCompra('2027-01-10', outro), '2027-02-05')
  assert.equal(vencimentoDaCompra('2027-01-26', outro), '2027-03-05')
  // Fechamento no dia 31 em fevereiro vale o último dia.
  const fim = { id: 'f', nome: 'Fim', diaFechamento: 31, diaVencimento: 10 }
  assert.equal(vencimentoDaCompra('2027-02-27', fim), '2027-03-10')
  assert.equal(vencimentoDaCompra('2027-02-28', fim), '2027-04-10')
  assert.equal(vencimentoDaCompra('2027-12-31', fim), '2028-02-10')
})

test('compras no cartão saem do saldo no vencimento, somadas por fatura', () => {
  const mp = { id: 'mp', nome: 'Mercado Pago', diaFechamento: 11, diaVencimento: 16 }
  const dias = projetar({ saldoInicial: 1000, dataSaldoInicial: '2027-01-01', ate: '2027-01-31', cartoes: [mp], lancamentos: [
    L('cartao', 100, '2027-01-03', { cartaoId: 'mp' }), L('cartao', 50.25, '2027-01-10', { cartaoId: 'mp' }), L('cartao', 70, '2027-01-12', { cartaoId: 'mp' }),
  ] })
  assert.equal(dia(dias, '2027-01-03').compraCartao, 100)
  assert.equal(dia(dias, '2027-01-03').saldo, 1000)
  assert.equal(dia(dias, '2027-01-16').fatura, 150.25)
  assert.equal(dia(dias, '2027-01-16').saldo, 849.75)
  assert.equal(dia(dias, '2027-01-31').saldo, 849.75) // a compra do dia 12 vence em fevereiro
  assert.equal(dia(dias, '2027-01-16').itens.length, 1)
})

test('total da fatura lançado direto cai na própria data', () => {
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-01-02', lancamentos: [L('cartao', 500, '2027-01-02', { totalFatura: true })] })
  assert.equal(dia(dias, '2027-01-02').fatura, 500)
  assert.equal(dia(dias, '2027-01-02').saldo, -500)
})

test('compra parcelada no cartão gera uma parcela em cada fatura', () => {
  const nu = { id: 'nu', nome: 'Nubank', diaFechamento: 4, diaVencimento: 12 }
  const r = { id: 'tv', tipo: 'cartao', descricao: 'TV', valor: 300, frequencia: 'parcelado', numParcelas: 3, dataInicio: '2027-01-10', cartaoId: 'nu' }
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-04-30', cartoes: [nu], lancamentos: [], recorrencias: [r] })
  assert.deepEqual(dias.filter(d => d.fatura).map(d => [d.data, d.fatura]), [['2027-02-12', 100], ['2027-03-12', 100], ['2027-04-12', 100]])
})

test('compra no cartão de antes do período conta na fatura que vence dentro dele', () => {
  const nu = { id: 'nu', nome: 'Nubank', diaFechamento: 4, diaVencimento: 12 }
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-02-01', ate: '2027-02-28', cartoes: [nu], lancamentos: [L('cartao', 40, '2027-01-20', { cartaoId: 'nu' })] })
  assert.equal(dia(dias, '2027-02-12').fatura, 40)
})

test('compra no cartão sem cartão cadastrado é erro', () => {
  assert.throws(() => projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-01-31', lancamentos: [L('cartao', 1, '2027-01-02', { cartaoId: 'x' })] }))
})

test('totais do mês', () => {
  const nu = { id: 'nu', nome: 'Nubank', diaFechamento: 4, diaVencimento: 12 }
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-02-28', cartoes: [nu], lancamentos: [
    L('entrada', 10000, '2027-01-05'), L('saida', 3000, '2027-01-10'), L('diario', 100, '2027-01-02'), L('diario', 200, '2027-01-20'),
    L('cartao', 700, '2027-01-02', { cartaoId: 'nu' }), L('economia', 2000, '2027-01-06', { investimentoId: 'selic' }), L('resgate', 500, '2027-01-07', { investimentoId: 'selic' }),
  ] })
  const t = totaisDoMes(dias, '2027-01', '2027-01-10')
  assert.equal(t.custoDeVida, 4000) // 3000 + 300 + fatura de 700 em 12/jan
  assert.equal(t.sobraAntesDeInvestir, 6000)
  assert.equal(t.performance, 4000)
  assert.equal(t.percentualEconomizado, 0.2)
  assert.equal(t.resgates, 500)
  assert.equal(t.diarioMedio, 10) // 100 até o dia 10, em 10 dias
  assert.equal(t.saldoFinal, 4500)
  assert.equal(totaisDoMes(dias, '2027-02', '2027-01-10').percentualEconomizado, 0) // sem entradas, sem erro
  assert.equal(totaisDoMes(dias, '2027-01', '2027-03-01').diarioMedio, Math.round(300 / 31 * 100) / 100)
})

test('saldo aportado por investimento: economias menos resgates', () => {
  const r = { id: 'ap', tipo: 'economia', descricao: 'Aporte', valor: 500, frequencia: 'mensal', dataInicio: '2027-01-10', investimentoId: 'selic' }
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-12-31', recorrencias: [r], lancamentos: [
    L('economia', 1000, '2027-01-02', { investimentoId: 'cdb' }), L('resgate', 300, '2027-02-01', { investimentoId: 'cdb' }),
  ] })
  const s = saldoInvestimentos(dias, '2027-03-31')
  assert.equal(s.get('selic'), 1500)
  assert.equal(s.get('cdb'), 700)
  assert.equal(saldoInvestimentos(dias, '2027-12-31').get('selic'), 6000)
})

test('horizonte de 12 meses com salário e aluguel recorrentes', () => {
  const dias = projetar({ saldoInicial: 0, dataSaldoInicial: '2027-01-01', ate: '2027-12-31', lancamentos: [], recorrencias: [
    { id: 's', tipo: 'entrada', descricao: 'Salário', valor: 5000, frequencia: 'mensal', dataInicio: '2027-01-05' },
    { id: 'a', tipo: 'saida', descricao: 'Aluguel', valor: 2000, frequencia: 'mensal', dataInicio: '2027-01-10' },
  ] })
  assert.equal(dias.length, 365)
  assert.equal(dias.at(-1).saldo, 36000)
})

test('previsão de diário: gasto mensal dividido pelos dias do mês, fechando o mês exato', () => {
  assert.equal(previsaoDoDia(3000, '2027-01-10'), 96.78) // 3000 / 31 = 96,774…: os 24 primeiros dias levam 1 centavo a mais
  assert.equal(previsaoDoDia(3000, '2027-01-31'), 96.77)
  assert.equal(previsaoDoDia(2800, '2027-02-15'), 100)
  const soma = Array.from({ length: 31 }, (_, i) => Math.round(previsaoDoDia(3000, `2027-01-${String(i + 1).padStart(2, '0')}`) * 100)).reduce((a, b) => a + b)
  assert.equal(soma, 300000)
})

test('previsão de diário só nos dias a partir de previsaoDesde, e entra no saldo e no custo de vida', () => {
  const base = { saldoInicial: 10000, dataSaldoInicial: '2027-02-01', ate: '2027-03-31', lancamentos: [L('diario', 50, '2027-02-03')] }
  const sem = projetar(base)
  const com = projetar({ ...base, previsaoMensal: 2800, previsaoDesde: '2027-02-15' })
  assert.equal(dia(com, '2027-02-14').diarioPrevisto, 0)
  assert.equal(dia(com, '2027-02-15').diarioPrevisto, 100)
  assert.equal(dia(com, '2027-02-28').saldo, 10000 - 50 - 14 * 100)
  assert.equal(dia(com, '2027-03-31').saldo, 10000 - 50 - 1400 - 2800)
  assert.equal(dia(sem, '2027-03-31').saldo, 9950)
  const t = totaisDoMes(com, '2027-02', '2027-02-14')
  assert.equal(t.diariosPrevistos, 1400)
  assert.equal(t.diarios, 50)
  assert.equal(t.custoDeVida, 1450)
  assert.equal(totaisDoMes(sem, '2027-02', '2027-02-14').diariosPrevistos, 0)
})
