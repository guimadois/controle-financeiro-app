import { brl, curto, mesCurto, somarMeses } from './lib'
import { AlternarPrevisao, Titulo, useApp } from './ui'

/** Mapa de calor do saldo diário nos próximos 12 meses. */
export function Horizonte() {
  const { dias, hoje, abrirDia } = useApp()
  const meses = Array.from({ length: 12 }, (_, i) => somarMeses(hoje.slice(0, 7), i))
  const porData = new Map(dias.map(d => [d.data, d]))
  const futuros = dias.filter(d => d.data >= hoje)
  const max = Math.max(1, ...futuros.map(d => Math.abs(d.saldo)))
  const menor = futuros.reduce((m, d) => (!m || d.saldo < m.saldo ? d : m), futuros[0])
  const forca = (s: number) => s < 0 ? 0.25 + 0.75 * Math.min(1, -s / max) : 0.12 + 0.78 * Math.min(1, s / max)
  const cor = (s: number) => s < 0 ? `rgb(180 35 24 / ${forca(s)})` : `rgb(17 115 75 / ${forca(s)})`

  return <>
    <Titulo extra={<AlternarPrevisao />}>Horizonte <small>próximos 12 meses</small></Titulo>
    {menor && <p className="dica">Menor saldo no período: <b className={menor.saldo < 0 ? 'neg' : ''}>{brl(menor.saldo)}</b> em {menor.data.split('-').reverse().join('/')}. Saldo em {mesCurto(meses[11])}: <b>{brl(futuros.at(-1)?.saldo || 0)}</b>.</p>}
    <p className="legenda" aria-hidden>Negativo <i /> Mais dinheiro</p>
    <div className="rola caixa"><table className="calor">
      <thead><tr><th scope="col">Dia</th>{meses.map(m => <th key={m} scope="col">{mesCurto(m)}</th>)}</tr></thead>
      <tbody>{Array.from({ length: 31 }, (_, i) => i + 1).map(n => <tr key={n}><th scope="row">{n}</th>
        {meses.map(m => { const data = `${m}-${String(n).padStart(2, '0')}`, d = porData.get(data)
          if (!d) return <td key={m} className="fora" />
          return <td key={m} className={(forca(d.saldo) < 0.55 ? 'claro ' : '') + (data === hoje ? 'hoje' : '')} style={{ background: cor(d.saldo) }} title={`${data.split('-').reverse().join('/')}: ${brl(d.saldo)}`} onClick={() => abrirDia(data)}>{curto(d.saldo)}</td>
        })}</tr>)}</tbody>
    </table></div>
  </>
}
