/**
 * Motor de projeção: recebe lançamentos, regras de recorrência e cartões, e devolve o saldo dia a dia.
 * Não depende de React nem do Supabase, para ser reaproveitado no futuro módulo de Pessoa Jurídica.
 * Datas são texto 'AAAA-MM-DD' e valores são números positivos: quem diz se soma ou subtrai é o tipo.
 */

export type Tipo = 'entrada' | 'saida' | 'diario' | 'cartao' | 'economia' | 'resgate'
export type Frequencia = 'mensal' | 'semanal' | 'diaria' | 'parcelado'

export type Lancamento = {
  id: string
  tipo: Tipo
  descricao: string
  valor: number
  data: string
  cartaoId?: string | null
  investimentoId?: string | null
  /** Só para tipo 'cartao': o valor já é o total da fatura e cai no saldo na própria data. */
  totalFatura?: boolean
  recorrenciaId?: string | null
  parcela?: { numero: number; total: number } | null
}

export type Recorrencia = {
  id: string
  tipo: Tipo
  descricao: string
  valor: number
  frequencia: Frequencia
  dataInicio: string
  dataFim?: string | null
  numParcelas?: number | null
  cartaoId?: string | null
  investimentoId?: string | null
  totalFatura?: boolean
}

export type Excecao = {
  recorrenciaId: string
  dataOriginal: string
  novaData?: string | null
  novoValor?: number | null
  cancelada?: boolean
}

export type Cartao = { id: string; nome: string; diaFechamento: number; diaVencimento: number }

export type Dia = {
  data: string
  entrada: number
  saida: number
  diario: number
  /** Compras no cartão feitas neste dia (informativo: não mexem no saldo do dia). */
  compraCartao: number
  /** Faturas que vencem neste dia: estas saem do saldo. */
  fatura: number
  economia: number
  resgate: number
  saldo: number
  /** Lançamentos que mexem no saldo do dia (faturas já agrupadas por cartão). */
  itens: Lancamento[]
  /** Compras no cartão feitas neste dia, uma a uma. */
  compras: Lancamento[]
  /** Gasto variável estimado para o dia (previsão de diário). Só em dias futuros, e só se pedida. */
  diarioPrevisto: number
}

export type Entrada = {
  saldoInicial: number
  /** O saldo inicial vale no começo deste dia: os lançamentos dele já contam. */
  dataSaldoInicial: string
  ate: string
  lancamentos: Lancamento[]
  recorrencias?: Recorrencia[]
  excecoes?: Excecao[]
  cartoes?: Cartao[]
  /** Previsão de diário: quanto se espera gastar por mês em gastos variáveis. Vale a partir de `previsaoDesde`. */
  previsaoMensal?: number
  /** Primeiro dia com previsão (normalmente amanhã): o passado já tem os diários reais. */
  previsaoDesde?: string
}

// ---------- datas ----------

const MS_DIA = 86_400_000
const paraData = (s: string) => new Date(s + 'T00:00:00Z')
const paraTexto = (d: Date) => d.toISOString().slice(0, 10)
export const somarDias = (s: string, n: number) => paraTexto(new Date(paraData(s).getTime() + n * MS_DIA))
export const diasNoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate()
const partes = (s: string) => ({ ano: +s.slice(0, 4), mes: +s.slice(5, 7), dia: +s.slice(8, 10) })
/** Data no mês `mes` (1–12, pode passar de 12 ou ficar abaixo de 1), no dia pedido ou no último dia do mês. */
export function dataNoMes(ano: number, mes: number, dia: number) {
  const ajustado = new Date(Date.UTC(ano, mes - 1, 1))
  const a = ajustado.getUTCFullYear(), m = ajustado.getUTCMonth() + 1
  return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(dia, diasNoMes(a, m))).padStart(2, '0')}`
}
const centavos = (v: number) => Math.round(v * 100)
const reais = (c: number) => c / 100

// ---------- recorrências ----------

/** Expande uma regra nas ocorrências até `ate`, já com as exceções aplicadas. */
export function expandir(r: Recorrencia, ate: string, excecoes: Excecao[] = []): Lancamento[] {
  const fim = r.dataFim && r.dataFim < ate ? r.dataFim : ate
  const datas: string[] = []
  const inicio = partes(r.dataInicio)
  if (r.frequencia === 'parcelado') {
    const n = Math.max(1, r.numParcelas || 1)
    for (let i = 0; i < n; i++) datas.push(dataNoMes(inicio.ano, inicio.mes + i, inicio.dia))
  } else if (r.frequencia === 'mensal') {
    for (let i = 0; ; i++) { const d = dataNoMes(inicio.ano, inicio.mes + i, inicio.dia); if (d > fim) break; datas.push(d) }
  } else {
    const passo = r.frequencia === 'semanal' ? 7 : 1
    for (let d = r.dataInicio; d <= fim; d = somarDias(d, passo)) datas.push(d)
  }

  // Parcelas: divide em centavos e joga a sobra do arredondamento na última.
  const total = centavos(r.valor), n = datas.length
  const base = r.frequencia === 'parcelado' ? Math.floor(total / n) : total
  const porData = new Map(excecoes.filter(e => e.recorrenciaId === r.id).map(e => [e.dataOriginal, e]))

  const saida: Lancamento[] = []
  datas.forEach((dataOriginal, i) => {
    const e = porData.get(dataOriginal)
    if (e?.cancelada) return
    const parcelado = r.frequencia === 'parcelado'
    const valor = e?.novoValor != null ? e.novoValor : reais(parcelado && i === n - 1 ? total - base * (n - 1) : base)
    const data = e?.novaData || dataOriginal
    if (data > ate) return
    saida.push({
      id: `${r.id}:${dataOriginal}`, tipo: r.tipo, valor, data,
      descricao: parcelado ? `${r.descricao} (${i + 1}/${n})` : r.descricao,
      cartaoId: r.cartaoId, investimentoId: r.investimentoId, totalFatura: r.totalFatura,
      recorrenciaId: r.id, parcela: parcelado ? { numero: i + 1, total: n } : null,
    })
  })
  return saida
}

// ---------- cartões ----------

/** Dia em que a compra feita em `data` sai do saldo: o vencimento da fatura em que ela cai. */
export function vencimentoDaCompra(data: string, c: Cartao) {
  const { ano, mes, dia } = partes(data)
  const fechaNesteMes = dia < Math.min(c.diaFechamento, diasNoMes(ano, mes))
  const mesFechamento = fechaNesteMes ? mes : mes + 1
  const mesVencimento = c.diaVencimento > c.diaFechamento ? mesFechamento : mesFechamento + 1
  return dataNoMes(ano, mesVencimento, c.diaVencimento)
}

// ---------- projeção ----------

const SOMA: Record<Tipo, 1 | -1> = { entrada: 1, resgate: 1, saida: -1, diario: -1, cartao: -1, economia: -1 }

/** Saldo dia a dia de `dataSaldoInicial` até `ate`, com avulsos, recorrências e faturas. */
export function projetar(e: Entrada): Dia[] {
  const cartoes = new Map((e.cartoes || []).map(c => [c.id, c]))
  const todos = [...e.lancamentos, ...(e.recorrencias || []).flatMap(r => expandir(r, e.ate, e.excecoes))]

  const dias = new Map<string, Dia>()
  for (let d = e.dataSaldoInicial; d <= e.ate; d = somarDias(d, 1))
    dias.set(d, { data: d, entrada: 0, saida: 0, diario: 0, compraCartao: 0, fatura: 0, economia: 0, resgate: 0, saldo: 0, itens: [], compras: [], diarioPrevisto: 0 })

  const faturas = new Map<string, Lancamento>() // chave: cartão + vencimento
  for (const l of todos) {
    if (l.tipo === 'cartao' && !l.totalFatura) {
      const c = l.cartaoId ? cartoes.get(l.cartaoId) : undefined
      if (!c) throw new Error(`Compra no cartão sem cartão cadastrado: ${l.descricao}`)
      const compra = dias.get(l.data)
      if (compra) { compra.compraCartao = reais(centavos(compra.compraCartao) + centavos(l.valor)); compra.compras.push(l) }
      const venc = vencimentoDaCompra(l.data, c), chave = `${c.id}|${venc}`
      const f = faturas.get(chave) || { id: `fatura:${chave}`, tipo: 'cartao', descricao: `Fatura ${c.nome}`, valor: 0, data: venc, cartaoId: c.id, totalFatura: true }
      f.valor = reais(centavos(f.valor) + centavos(l.valor))
      faturas.set(chave, f)
      continue
    }
    const dia = dias.get(l.data)
    if (!dia) continue
    somarNoDia(dia, l)
  }
  for (const f of faturas.values()) { const dia = dias.get(f.data); if (dia) somarNoDia(dia, f) }

  if (e.previsaoMensal && e.previsaoMensal > 0 && e.previsaoDesde)
    for (const dia of dias.values()) if (dia.data >= e.previsaoDesde) dia.diarioPrevisto = previsaoDoDia(e.previsaoMensal, dia.data)

  let saldo = centavos(e.saldoInicial)
  for (const dia of dias.values()) {
    for (const l of dia.itens) saldo += SOMA[l.tipo] * centavos(l.valor)
    saldo -= centavos(dia.diarioPrevisto)
    dia.saldo = reais(saldo)
  }
  return [...dias.values()]
}

/** Gasto mensal ÷ dias do mês, em centavos; a sobra do arredondamento vai nos primeiros dias, e o mês fecha exato. */
export function previsaoDoDia(mensal: number, data: string) {
  const { ano, mes, dia } = partes(data), n = diasNoMes(ano, mes), total = centavos(mensal)
  const base = Math.floor(total / n), sobra = total - base * n
  return reais(base + (dia <= sobra ? 1 : 0))
}

function somarNoDia(dia: Dia, l: Lancamento) {
  const campo = l.tipo === 'cartao' ? 'fatura' : l.tipo
  dia[campo] = reais(centavos(dia[campo]) + centavos(l.valor))
  dia.itens.push(l)
}

// ---------- totais ----------

export type TotaisDoMes = {
  entradas: number; saidas: number; diarios: number; diariosPrevistos: number; faturas: number; economias: number; resgates: number
  performance: number; sobraAntesDeInvestir: number; percentualEconomizado: number
  custoDeVida: number; diarioMedio: number; saldoFinal: number
}

/** Totais de um mês ('AAAA-MM'). `hoje` define quantos dias já passaram, para o diário médio. */
export function totaisDoMes(dias: Dia[], mes: string, hoje: string): TotaisDoMes {
  const doMes = dias.filter(d => d.data.startsWith(mes))
  const s = (f: (d: Dia) => number) => reais(doMes.reduce((a, d) => a + centavos(f(d)), 0))
  const entradas = s(d => d.entrada), saidas = s(d => d.saida), diarios = s(d => d.diario)
  const faturas = s(d => d.fatura), economias = s(d => d.economia), resgates = s(d => d.resgate), diariosPrevistos = s(d => d.diarioPrevisto)
  const custoDeVida = reais(centavos(saidas) + centavos(diarios) + centavos(diariosPrevistos) + centavos(faturas))
  const sobra = reais(centavos(entradas) - centavos(custoDeVida))
  const { ano, mes: m } = partes(mes + '-01')
  const passados = hoje.slice(0, 7) > mes ? diasNoMes(ano, m) : hoje.slice(0, 7) === mes ? partes(hoje).dia : 0
  const diariosAteHoje = reais(doMes.filter(d => d.data <= hoje).reduce((a, d) => a + centavos(d.diario), 0))
  return {
    entradas, saidas, diarios, diariosPrevistos, faturas, economias, resgates, custoDeVida,
    sobraAntesDeInvestir: sobra,
    performance: reais(centavos(sobra) - centavos(economias)),
    percentualEconomizado: entradas > 0 ? economias / entradas : 0,
    diarioMedio: passados > 0 ? Math.round(diariosAteHoje / passados * 100) / 100 : 0,
    saldoFinal: doMes.length ? doMes[doMes.length - 1].saldo : 0,
  }
}

// ---------- investimentos ----------

/** Quanto foi aportado em cada investimento até `ate` (economias menos resgates). Sem rendimento. */
export function saldoInvestimentos(dias: Dia[], ate: string): Map<string, number> {
  const saldo = new Map<string, number>()
  for (const d of dias) {
    if (d.data > ate) break
    for (const l of d.itens) {
      if ((l.tipo !== 'economia' && l.tipo !== 'resgate') || !l.investimentoId) continue
      const atual = centavos(saldo.get(l.investimentoId) || 0)
      saldo.set(l.investimentoId, reais(atual + (l.tipo === 'economia' ? 1 : -1) * centavos(l.valor)))
    }
  }
  return saldo
}
