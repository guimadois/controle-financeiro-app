import { useState } from 'react'
import { Plus } from 'lucide-react'
import { TIPOS_INVESTIMENTO, brl, mesCurto, ok, sb, somarMeses, type Investimento } from './lib'
import { saldoInvestimentos } from './projecao'
import { Campo, Janela, Titulo, Vazio, parar, useApp } from './ui'

/** Para onde foi cada economia: saldo aportado e aportes/resgates mês a mês. */
export function Investimentos() {
  const { dados, dias, hoje } = useApp()
  const [editando, setEditando] = useState<Investimento | 'novo' | null>(null)
  const [arquivados, setArquivados] = useState(false)
  const agora = saldoInvestimentos(dias, hoje), daquiUmAno = saldoInvestimentos(dias, dias.at(-1)?.data || hoje)
  const lista = dados.investimentos.filter(i => arquivados || i.ativo)
  const total = [...agora.values()].reduce((a, v) => a + v, 0), totalFuturo = [...daquiUmAno.values()].reduce((a, v) => a + v, 0)
  const meses = Array.from({ length: 12 }, (_, i) => somarMeses(hoje.slice(0, 7), i))
  const fluxo = (id: string, mes: string) => dias.filter(d => d.data.startsWith(mes)).flatMap(d => d.itens)
    .filter(l => l.investimentoId === id).reduce((a, l) => a + (l.tipo === 'economia' ? l.valor : -l.valor), 0)

  return <>
    <Titulo extra={<button className="forte" onClick={() => setEditando('novo')}><Plus size={18} aria-hidden /> Investimento</button>}>Investimentos</Titulo>
    <div className="cartoes">
      <section className="caixa"><h2>Total aportado hoje</h2><p className="grande">{brl(total)}</p><small>Soma das economias menos os resgates, sem rendimento</small></section>
      <section className="caixa"><h2>Em 12 meses</h2><p className="grande">{brl(totalFuturo)}</p><small>Com os aportes e resgates já lançados</small></section>
    </div>
    {!dados.investimentos.length ? <Vazio>Cadastre seus investimentos (ex.: Tesouro Selic, CDB do banco, reserva de emergência). Depois, cada economia aponta para um deles.</Vazio> : <>
      <div className="rola caixa"><table className="tab">
        <thead><tr><th scope="col">Investimento</th><th scope="col">Tipo</th><th scope="col">Instituição</th><th scope="col">Hoje</th><th scope="col">Em 12 meses</th><th /></tr></thead>
        <tbody>{lista.map(i => <tr key={i.id} className={i.ativo ? '' : 'passado'}><th scope="row">{i.nome}</th><td>{TIPOS_INVESTIMENTO[i.tipo]}</td><td>{i.instituicao || '–'}</td>
          <td>{brl(agora.get(i.id) || 0)}</td><td>{brl(daquiUmAno.get(i.id) || 0)}</td><td><button className="leve" onClick={() => setEditando(i)}>Editar</button></td></tr>)}</tbody>
      </table></div>
      <label className="marcar"><input type="checkbox" checked={arquivados} onChange={e => setArquivados(e.target.checked)} /> Mostrar arquivados</label>
      <h2>Aportes menos resgates, mês a mês</h2>
      <div className="rola caixa"><table className="tab">
        <thead><tr><th scope="col">Investimento</th>{meses.map(m => <th key={m} scope="col">{mesCurto(m)}</th>)}</tr></thead>
        <tbody>{lista.map(i => <tr key={i.id}><th scope="row">{i.nome}</th>{meses.map(m => { const v = fluxo(i.id, m); return <td key={m} className={v < 0 ? 'neg' : v ? '' : 'zero'}>{v ? brl(v) : '–'}</td> })}</tr>)}</tbody>
      </table></div>
    </>}
    {editando && <EditarInvestimento i={editando === 'novo' ? null : editando} fechar={() => setEditando(null)} />}
  </>
}

function EditarInvestimento({ i, fechar }: { i: Investimento | null; fechar: () => void }) {
  const { recarregar, avisar } = useApp()
  const [nome, setNome] = useState(i?.nome || ''), [tipo, setTipo] = useState(i?.tipo || 'renda_fixa'), [inst, setInst] = useState(i?.instituicao || '')
  const [ativo, setAtivo] = useState(i?.ativo ?? true)
  return <Janela titulo={i ? 'Editar investimento' : 'Novo investimento'} fechar={fechar} salvar={async () => {
    if (!nome.trim()) parar('Informe o nome.')
    const linha = { nome: nome.trim(), tipo, instituicao: inst.trim(), ativo }
    ok(i ? await sb.from('investimentos').update(linha).eq('id', i.id) : await sb.from('investimentos').insert(linha))
    await recarregar(); avisar('Investimento salvo.'); fechar()
  }}>
    <Campo rotulo="Nome"><input value={nome} onChange={e => setNome(e.target.value)} maxLength={80} autoFocus placeholder="Ex.: Tesouro Selic 2029" /></Campo>
    <Campo rotulo="Tipo"><select value={tipo} onChange={e => setTipo(e.target.value)}>{Object.entries(TIPOS_INVESTIMENTO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
    <Campo rotulo="Instituição"><input value={inst} onChange={e => setInst(e.target.value)} maxLength={80} placeholder="Ex.: Nubank, XP, Itaú" /></Campo>
    {i && <label className="marcar"><input type="checkbox" checked={!ativo} onChange={e => setAtivo(!e.target.checked)} /> Arquivar (some das opções, mas o histórico fica)</label>}
  </Janela>
}
