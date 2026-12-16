import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { brl, nomeMes, somarMeses } from './lib'
import { totaisDoMes } from './projecao'
import { AlternarPrevisao, Titulo, useApp } from './ui'

const pct = (n: number) => (n * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'

/** Indicadores do mês, realizados e projetados. */
export function Totais() {
  const { dias, hoje } = useApp()
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const t = totaisDoMes(dias, mes, hoje)
  const cartoes: [string, string, string, string?][] = [
    ['Saldo no fim do mês', brl(t.saldoFinal), t.saldoFinal < 0 ? 'A conta fecha o mês no vermelho' : 'Quanto sobra na conta no último dia', 'destaque' + (t.saldoFinal < 0 ? ' neg' : '')],
    ['Performance', brl(t.performance), t.performance < 0 ? 'Faltou dinheiro no mês' : 'Sobrou dinheiro no mês', t.performance < 0 ? 'neg' : 'pos'],
    ['Sobra antes de investir', brl(t.sobraAntesDeInvestir), 'Entradas menos custo de vida', t.sobraAntesDeInvestir < 0 ? 'neg' : undefined],
    ['Economizado', pct(t.percentualEconomizado), t.economias ? `${brl(t.economias)} investidos` : 'Nada guardado'],
    ['Custo de vida', brl(t.custoDeVida), t.custoDeVida > t.entradas ? 'Acima da renda' : 'Dentro da renda', t.custoDeVida > t.entradas ? 'neg' : undefined],
    ['Diário médio', brl(t.diarioMedio), 'Gastos variáveis por dia, até hoje'],
  ]
  return <>
    <Titulo extra={<><AlternarPrevisao /><div className="navega">
      <button aria-label="Mês anterior" onClick={() => setMes(somarMeses(mes, -1))}><ChevronLeft size={18} /></button>
      <button onClick={() => setMes(hoje.slice(0, 7))}>Hoje</button>
      <button aria-label="Próximo mês" onClick={() => setMes(somarMeses(mes, 1))}><ChevronRight size={18} /></button>
    </div></>}>Totais <small>{nomeMes(mes)}</small></Titulo>
    <div className="cartoes">{cartoes.map(([n, v, d, c = '']) => <section key={n} className={'caixa' + (c.startsWith('destaque') ? ' destaque' : '')}><h2>{n}</h2><p className={'grande ' + c.replace('destaque', '')}>{v}</p><small>{d}</small></section>)}</div>
    <section className="caixa"><h2>Movimentações do mês</h2><dl className="lista">
      {([['Entradas', t.entradas, 'entrada'], ['Saídas', t.saidas, 'saida'], ['Diários', t.diarios, 'diario'], ['Diários previstos', t.diariosPrevistos, 'diario'], ['Faturas de cartão', t.faturas, 'cartao'], ['Economias', t.economias, 'economia'], ['Resgates', t.resgates, 'resgate']] as const).map(([n, v, k]) => <div key={n}><dt><i style={{ color: `var(--${k})` }} />{n}</dt><dd>{brl(v)}</dd></div>)}
    </dl></section>
  </>
}
