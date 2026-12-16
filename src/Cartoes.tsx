import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ok, sb } from './lib'
import type { Cartao } from './projecao'
import { Campo, Janela, Titulo, Vazio, parar, useApp } from './ui'

type C = Cartao & { ativo: boolean }

export function Cartoes() {
  const { dados } = useApp()
  const [editando, setEditando] = useState<C | 'novo' | null>(null)
  return <>
    <Titulo extra={<button className="forte" onClick={() => setEditando('novo')}><Plus size={18} aria-hidden /> Cartão</button>}>Cartões</Titulo>
    {!dados.cartoes.length ? <Vazio>Cadastre seus cartões com o dia de fechamento e o de vencimento. As compras caem no saldo no vencimento da fatura.</Vazio> :
      <ul className="linhas caixa">{dados.cartoes.map(c => <li key={c.id} className={c.ativo ? '' : 'passado'}>
        <span><b>{c.nome}</b><small>Fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}{!c.ativo && ' · arquivado'}</small></span><span className="vao" />
        <button className="leve" onClick={() => setEditando(c)}>Editar</button></li>)}</ul>}
    {editando && <EditarCartao c={editando === 'novo' ? null : editando} fechar={() => setEditando(null)} />}
  </>
}

function EditarCartao({ c, fechar }: { c: C | null; fechar: () => void }) {
  const { recarregar, avisar } = useApp()
  const [nome, setNome] = useState(c?.nome || ''), [fecha, setFecha] = useState(String(c?.diaFechamento || '')), [vence, setVence] = useState(String(c?.diaVencimento || ''))
  const [ativo, setAtivo] = useState(c?.ativo ?? true)
  return <Janela titulo={c ? 'Editar cartão' : 'Novo cartão'} fechar={fechar} salvar={async () => {
    if (!nome.trim()) parar('Informe o nome.')
    if (!(+fecha >= 1 && +fecha <= 31 && +vence >= 1 && +vence <= 31)) parar('Os dias vão de 1 a 31.')
    const linha = { nome: nome.trim(), dia_fechamento: +fecha, dia_vencimento: +vence, ativo }
    ok(c ? await sb.from('cartoes').update(linha).eq('id', c.id) : await sb.from('cartoes').insert(linha))
    await recarregar(); avisar('Cartão salvo.'); fechar()
  }}>
    <Campo rotulo="Nome"><input value={nome} onChange={e => setNome(e.target.value)} maxLength={60} autoFocus /></Campo>
    <div className="duas">
      <Campo rotulo="Dia do fechamento"><input type="number" min={1} max={31} value={fecha} onChange={e => setFecha(e.target.value)} /></Campo>
      <Campo rotulo="Dia do vencimento"><input type="number" min={1} max={31} value={vence} onChange={e => setVence(e.target.value)} /></Campo>
    </div>
    {c && <label className="marcar"><input type="checkbox" checked={!ativo} onChange={e => setAtivo(!e.target.checked)} /> Arquivar (some das opções, mas o histórico fica)</label>}
  </Janela>
}
