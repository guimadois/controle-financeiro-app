import { useState } from 'react'
import { TIPOS, brl, dataBR, ok, sb, valor as lerValor } from './lib'
import { somarDias, type Lancamento } from './projecao'
import { Janela, Vazio, parar, useApp } from './ui'

/** O que mexe no saldo de um dia, com as ações de cada lançamento. */
export function DiaDetalhe({ data, fechar }: { data: string; fechar: () => void }) {
  const { dias, dados, lancar, recarregar, avisar } = useApp()
  const dia = dias.find(d => d.data === data)
  const [editando, setEditando] = useState<Lancamento | null>(null)
  const compras = dia?.compras || []

  async function feito(msg: string) { await recarregar(); avisar(msg) }
  async function excluir(l: Lancamento) {
    if (l.id.startsWith('fatura:')) return
    if (!l.recorrenciaId) { ok(await sb.from('movimentacoes').delete().eq('id', l.id)); return feito('Lançamento excluído.') }
    const original = l.id.split(':')[1]
    ok(await sb.from('recorrencia_excecoes').upsert({ recorrencia_id: l.recorrenciaId, data_original: original, cancelada: true }))
    feito('Só esta ocorrência foi cancelada.')
  }
  async function encerrar(l: Lancamento) {
    const original = l.id.split(':')[1]
    ok(await sb.from('recorrencias').update({ data_fim: somarDias(original, -1) }).eq('id', l.recorrenciaId!))
    feito('A repetição termina antes desta data.')
  }

  return (
    <Janela titulo={`Dia ${dataBR(data)}`} fechar={fechar}>
      {dia && <p className="dica">Saldo no fim do dia: <b>{brl(dia.saldo)}</b></p>}
      {!dia?.itens.length && !compras.length ? <Vazio>Nada neste dia.</Vazio> :
        <ul className="itens">
          {dia?.itens.map(l => <li key={l.id} className={'t-' + l.tipo}>
            <span><b>{l.descricao}</b><small>{TIPOS[l.tipo].nome}{l.recorrenciaId && ' · se repete'}{l.investimentoId && ' · ' + (dados.investimentos.find(i => i.id === l.investimentoId)?.nome || '')}</small></span>
            <span className="vao" /><b>{brl(l.valor)}</b>
            {!l.id.startsWith('fatura:') && <span className="acoes">
              {l.recorrenciaId && <button type="button" className="leve" onClick={() => setEditando(l)}>Mudar valor</button>}
              <button type="button" className="leve" onClick={() => excluir(l)}>{l.recorrenciaId ? 'Cancelar só esta' : 'Excluir'}</button>
              {l.recorrenciaId && <button type="button" className="leve" onClick={() => encerrar(l)}>Parar daqui em diante</button>}
            </span>}
          </li>)}
          {compras.map(l => <li key={l.id} className="t-cartao"><span><b>{l.descricao}</b><small>Compra no cartão {dados.cartoes.find(c => c.id === l.cartaoId)?.nome} · entra na fatura{l.recorrenciaId && ' · se repete'}</small></span><span className="vao" /><b>{brl(l.valor)}</b>
            <span className="acoes"><button type="button" className="leve" onClick={() => excluir(l)}>{l.recorrenciaId ? 'Cancelar só esta' : 'Excluir'}</button>
              {l.recorrenciaId && <button type="button" className="leve" onClick={() => encerrar(l)}>Parar daqui em diante</button>}</span></li>)}
        </ul>}
      <p><button type="button" onClick={() => { fechar(); lancar(data) }}>Lançar neste dia</button></p>
      {editando && <MudarValor l={editando} fechar={() => setEditando(null)} salvo={() => feito('Valor desta ocorrência alterado.')} />}
    </Janela>
  )
}

function MudarValor({ l, fechar, salvo }: { l: Lancamento; fechar: () => void; salvo: () => Promise<void> }) {
  const [v, setV] = useState(String(l.valor).replace('.', ','))
  return <Janela titulo={`Mudar só esta: ${l.descricao}`} fechar={fechar} salvar={async () => {
    const n = lerValor(v); if (!(n > 0)) parar('Informe um valor maior que zero.')
    ok(await sb.from('recorrencia_excecoes').upsert({ recorrencia_id: l.recorrenciaId, data_original: l.id.split(':')[1], novo_valor: n, cancelada: false }))
    await salvo(); fechar()
  }}><label className="campo"><span>Novo valor (R$)</span><input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} autoFocus /></label></Janela>
}
