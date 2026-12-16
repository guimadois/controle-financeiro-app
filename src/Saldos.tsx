import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { brl, nomeMes, somarMeses } from './lib'
import { totaisDoMes, type Dia } from './projecao'
import { Titulo, useApp } from './ui'

const COLUNAS: [keyof Dia, string][] = [['entrada', 'Entradas'], ['saida', 'Saídas'], ['diario', 'Diários'], ['economia', 'Economias'], ['resgate', 'Resgates'], ['fatura', 'Faturas']]

/** A grade da planilha: um mês por vez, uma linha por dia, saldo acumulado. */
export function Saldos() {
  const { dias, hoje, abrirDia, dados } = useApp()
  const primeiro = dados.perfil.data_saldo_inicial.slice(0, 7), ultimo = dias.at(-1)?.data.slice(0, 7) || hoje.slice(0, 7)
  const [mes, setMes] = useState(hoje.slice(0, 7) < primeiro ? primeiro : hoje.slice(0, 7))
  const doMes = dias.filter(d => d.data.startsWith(mes))
  const t = totaisDoMes(dias, mes, hoje)
  const somaCol = (k: keyof Dia) => doMes.reduce((a, d) => a + (d[k] as number), 0)

  return <>
    <Titulo extra={<div className="navega">
      <button aria-label="Mês anterior" disabled={mes <= primeiro} onClick={() => setMes(somarMeses(mes, -1))}><ChevronLeft size={18} /></button>
      <button onClick={() => setMes(hoje.slice(0, 7))}>Hoje</button>
      <button aria-label="Próximo mês" disabled={mes >= ultimo} onClick={() => setMes(somarMeses(mes, 1))}><ChevronRight size={18} /></button>
    </div>}>Saldos <small>{nomeMes(mes)}</small></Titulo>
    <div className="rola caixa"><table className="grade">
      <thead><tr><th scope="col">Dia</th>{COLUNAS.map(([k, n]) => <th key={k} scope="col" className={'t-' + (k === 'fatura' ? 'cartao' : k)}>{n}</th>)}<th scope="col">Saldo</th></tr></thead>
      <tbody>{doMes.map(d => <tr key={d.data} className={d.data === hoje ? 'hoje' : d.data < hoje ? 'passado' : ''} onClick={() => abrirDia(d.data)}>
        <th scope="row"><button className="leve" onClick={e => { e.stopPropagation(); abrirDia(d.data) }}>{+d.data.slice(8)}</button></th>
        {COLUNAS.map(([k]) => <td key={k} className={(d[k] as number) ? '' : 'zero'}>{(d[k] as number) ? brl(d[k] as number) : '–'}</td>)}
        <td className={'saldo ' + (d.saldo < 0 ? 'neg' : '')}>{brl(d.saldo)}</td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">Total</th>{COLUNAS.map(([k]) => <td key={k}>{brl(somaCol(k))}</td>)}<td className={'saldo ' + (t.saldoFinal < 0 ? 'neg' : '')}>{brl(t.saldoFinal)}</td></tr></tfoot>
    </table></div>
    <p className="dica">Toque num dia para ver e mudar os lançamentos. Compras no cartão aparecem em Faturas no dia do vencimento.</p>
  </>
}
