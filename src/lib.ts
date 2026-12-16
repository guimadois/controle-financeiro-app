import { createClient } from '@supabase/supabase-js'
import type { Cartao, Excecao, Frequencia, Lancamento, Recorrencia, Tipo } from './projecao'

export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)

export type Perfil = { id: string; nome: string; saldo_inicial: number; data_saldo_inicial: string; mostrar_previsao: boolean }
export type PrevisaoDiario = { id: string; descricao: string; valor_mensal: number }
export type Investimento = { id: string; nome: string; tipo: string; instituicao: string; ativo: boolean }
export type Tag = { id: string; nome: string; cor: string }
export type Dados = {
  perfil: Perfil; cartoes: (Cartao & { ativo: boolean })[]; investimentos: Investimento[]; tags: Tag[]
  lancamentos: Lancamento[]; recorrencias: Recorrencia[]; excecoes: Excecao[]; previsoes: PrevisaoDiario[]
  tagsDe: Map<string, string[]> // movimentação ou regra -> ids de tags
}

export const TIPOS: Record<Tipo, { nome: string; dica: string }> = {
  entrada: { nome: 'Entrada', dica: 'salário, comissão, vales' },
  saida: { nome: 'Saída', dica: 'gastos fixos, boletos, aluguel' },
  diario: { nome: 'Diário', dica: 'gastos variáveis, compras' },
  cartao: { nome: 'Cartão', dica: 'compras no cartão ou total da fatura' },
  economia: { nome: 'Economia', dica: 'aporte em um investimento' },
  resgate: { nome: 'Resgate', dica: 'dinheiro que volta de um investimento' },
}
export const FREQUENCIAS: Record<Frequencia | 'nao', string> = { nao: 'Não repete', mensal: 'Todo mês', semanal: 'Toda semana', diaria: 'Todo dia', parcelado: 'Parcelado' }
export const TIPOS_INVESTIMENTO: Record<string, string> = {
  reserva: 'Reserva de emergência', renda_fixa: 'Renda fixa (CDB, LCI, LCA)', tesouro: 'Tesouro Direto', acoes: 'Ações',
  fii: 'Fundos imobiliários', fundos: 'Fundos', previdencia: 'Previdência', cripto: 'Cripto', outro: 'Outro',
}

export const brl = (n: number) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const curto = (n: number) => Math.abs(n) >= 1000 ? (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
export const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
export const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeMes = (m: string) => `${NOMES_MES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`
export const mesCurto = (m: string) => `${NOMES_MES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}`
export const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
/** 'AAAA-MM' somado de n meses. */
export const somarMeses = (m: string, n: number) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7) }
/** Texto digitado ("1.234,56" ou "1234.56") para número. */
export function valor(s: string) {
  const t = s.trim().replace(/\s|R\$/g, '')
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN
}
export const msgErro = (e: unknown) => (e as { message?: string })?.message || String(e)
function ok<T>({ data, error }: { data: T | null; error: unknown }): T { if (error) throw error; return data as T }

/** Lê tudo da pessoa. É pouco dado: lançamentos de alguns anos cabem com folga no navegador. */
export async function carregar(): Promise<Dados> {
  const [perfil, cartoes, investimentos, tags, movs, regras, excecoes, mt, rt, previsoes] = await Promise.all([
    sb.from('perfis').select('id,nome,saldo_inicial,data_saldo_inicial,mostrar_previsao').single(),
    sb.from('cartoes').select('*').order('nome'),
    sb.from('investimentos').select('*').order('nome'),
    sb.from('tags').select('*').order('nome'),
    sb.from('movimentacoes').select('*').order('data'),
    sb.from('recorrencias').select('*').order('data_inicio'),
    sb.from('recorrencia_excecoes').select('*'),
    sb.from('movimentacao_tags').select('movimentacao_id,tag_id'),
    sb.from('recorrencia_tags').select('recorrencia_id,tag_id'),
    sb.from('previsoes_diario').select('id,descricao,valor_mensal').order('criado_em'),
  ])
  const tagsDe = new Map<string, string[]>()
  const ligar = (id: string, tag: string) => tagsDe.set(id, [...(tagsDe.get(id) || []), tag])
  ok(mt).forEach((l: { movimentacao_id: string; tag_id: string }) => ligar(l.movimentacao_id, l.tag_id))
  ok(rt).forEach((l: { recorrencia_id: string; tag_id: string }) => ligar(l.recorrencia_id, l.tag_id))
  const p = ok(perfil) as Perfil
  type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    perfil: { ...p, saldo_inicial: Number(p.saldo_inicial) },
    cartoes: ok(cartoes).map((c: Linha) => ({ id: c.id, nome: c.nome, diaFechamento: c.dia_fechamento, diaVencimento: c.dia_vencimento, ativo: c.ativo })),
    investimentos: ok(investimentos) as Investimento[],
    tags: ok(tags) as Tag[],
    lancamentos: ok(movs).map((m: Linha) => ({ id: m.id, tipo: m.tipo, descricao: m.descricao, valor: Number(m.valor), data: m.data, cartaoId: m.cartao_id, investimentoId: m.investimento_id, totalFatura: m.total_fatura })),
    recorrencias: ok(regras).map((r: Linha) => ({
      id: r.id, tipo: r.tipo, descricao: r.descricao, valor: Number(r.valor), frequencia: r.frequencia, dataInicio: r.data_inicio, dataFim: r.data_fim,
      numParcelas: r.num_parcelas, cartaoId: r.cartao_id, investimentoId: r.investimento_id, totalFatura: r.total_fatura,
    })),
    excecoes: ok(excecoes).map((e: Linha) => ({ recorrenciaId: e.recorrencia_id, dataOriginal: e.data_original, novaData: e.nova_data, novoValor: e.novo_valor == null ? null : Number(e.novo_valor), cancelada: e.cancelada })),
    previsoes: ok(previsoes).map((p: Linha) => ({ ...p, valor_mensal: Number(p.valor_mensal) })) as PrevisaoDiario[],
    tagsDe,
  }
}

export { ok }
export const totalPrevisto = (d: Dados) => d.previsoes.reduce((a, p) => a + Math.round(p.valor_mensal * 100), 0) / 100
