import { useState } from 'react'
import { FREQUENCIAS, TIPOS, brl, ok, sb, valor as lerValor } from './lib'
import { saldoInvestimentos, type Frequencia, type Tipo } from './projecao'
import { Campo, Janela, parar, useApp } from './ui'

/** Novo lançamento, avulso ou recorrente. */
export function Lancar({ data: dataInicial, fechar }: { data: string; fechar: () => void }) {
  const { dados, dias, recarregar, avisar } = useApp()
  const [tipo, setTipo] = useState<Tipo>('saida')
  const [valor, setValor] = useState(''), [descricao, setDescricao] = useState(''), [data, setData] = useState(dataInicial)
  const [freq, setFreq] = useState<Frequencia | 'nao'>('nao'), [parcelas, setParcelas] = useState('2'), [fim, setFim] = useState('')
  const [cartao, setCartao] = useState(dados.cartoes.find(c => c.ativo)?.id || ''), [totalFatura, setTotalFatura] = useState(false)
  const [invest, setInvest] = useState(dados.investimentos.find(i => i.ativo)?.id || '')
  const [tags, setTags] = useState<string[]>([])
  const usaCartao = tipo === 'cartao' && !totalFatura, usaInvest = tipo === 'economia' || tipo === 'resgate'

  async function salvar() {
    const v = lerValor(valor)
    if (!(v > 0)) parar('Informe um valor maior que zero.')
    if (!descricao.trim()) parar('Informe uma descrição.')
    if (!data) parar('Informe a data.')
    if (usaCartao && !cartao) parar('Cadastre um cartão em Cartões antes de lançar uma compra no cartão.')
    if (usaInvest && !invest) parar('Cadastre um investimento em Investimentos antes.')
    if (freq === 'parcelado' && !(+parcelas >= 2 && +parcelas <= 48)) parar('O parcelamento vai de 2 a 48 parcelas.')
    if (fim && fim < data) parar('A data final vem antes do início.')
    if (tipo === 'resgate' && freq === 'nao') {
      const disponivel = saldoInvestimentos(dias, data).get(invest) || 0
      if (v > disponivel) parar(`Esse investimento tem ${brl(disponivel)} aportados nessa data. Não dá para resgatar mais que isso.`)
    }
    const comum = {
      tipo, descricao: descricao.trim(), valor: v, cartao_id: usaCartao ? cartao : null,
      investimento_id: usaInvest ? invest : null, total_fatura: tipo === 'cartao' && totalFatura,
    }
    if (freq === 'nao') {
      const m = ok(await sb.from('movimentacoes').insert({ ...comum, data }).select('id').single()) as { id: string }
      if (tags.length) ok(await sb.from('movimentacao_tags').insert(tags.map(tag_id => ({ movimentacao_id: m.id, tag_id }))))
    } else {
      const r = ok(await sb.from('recorrencias').insert({
        ...comum, frequencia: freq, data_inicio: data, data_fim: freq === 'parcelado' ? null : fim || null, num_parcelas: freq === 'parcelado' ? +parcelas : null,
      }).select('id').single()) as { id: string }
      if (tags.length) ok(await sb.from('recorrencia_tags').insert(tags.map(tag_id => ({ recorrencia_id: r.id, tag_id }))))
    }
    await recarregar(); avisar('Lançamento salvo.'); fechar()
  }

  return (
    <Janela titulo="Lançar" fechar={fechar} salvar={salvar} botao="Lançar">
      <div className="tipos" role="radiogroup" aria-label="Tipo">
        {(Object.keys(TIPOS) as Tipo[]).map(t => <button type="button" key={t} role="radio" aria-checked={tipo === t} className={'tipo t-' + t} onClick={() => setTipo(t)}><b>{TIPOS[t].nome}</b><small>{TIPOS[t].dica}</small></button>)}
      </div>
      <div className="duas">
        <Campo rotulo="Valor (R$)"><input inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} placeholder="0,00" autoFocus /></Campo>
        <Campo rotulo={freq === 'nao' ? 'Data' : 'Começa em'}><input type="date" value={data} onChange={e => setData(e.target.value)} /></Campo>
      </div>
      <Campo rotulo="Descrição"><input value={descricao} onChange={e => setDescricao(e.target.value)} maxLength={120} /></Campo>
      {tipo === 'cartao' && <>
        <label className="marcar"><input type="checkbox" checked={totalFatura} onChange={e => setTotalFatura(e.target.checked)} /> É o total da fatura (sai do saldo nesta data)</label>
        {!totalFatura && <Campo rotulo="Cartão" dica="A compra sai do saldo no vencimento da fatura."><select value={cartao} onChange={e => setCartao(e.target.value)}>
          <option value="">Escolha</option>{dados.cartoes.filter(c => c.ativo).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>}
      </>}
      {usaInvest && <Campo rotulo="Investimento"><select value={invest} onChange={e => setInvest(e.target.value)}>
        <option value="">Escolha</option>{dados.investimentos.filter(i => i.ativo).map(i => <option key={i.id} value={i.id}>{i.nome}{i.instituicao && ` (${i.instituicao})`}</option>)}</select></Campo>}
      <div className="duas">
        <Campo rotulo="Repetir"><select value={freq} onChange={e => setFreq(e.target.value as Frequencia | 'nao')}>
          {Object.entries(FREQUENCIAS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        {freq === 'parcelado' && <Campo rotulo="Parcelas" dica={lerValor(valor) > 0 ? `${parcelas}x de ${brl(lerValor(valor) / +parcelas)}` : 'O valor é o total da compra.'}><input type="number" min={2} max={48} value={parcelas} onChange={e => setParcelas(e.target.value)} /></Campo>}
        {freq !== 'nao' && freq !== 'parcelado' && <Campo rotulo="Até (opcional)"><input type="date" value={fim} onChange={e => setFim(e.target.value)} /></Campo>}
      </div>
      {dados.tags.length > 0 && <fieldset className="tags"><legend>Tags</legend>
        {dados.tags.map(t => <label key={t.id} className="tag"><input type="checkbox" checked={tags.includes(t.id)} onChange={e => setTags(ts => e.target.checked ? [...ts, t.id] : ts.filter(x => x !== t.id))} /><i style={{ background: t.cor }} />{t.nome}</label>)}
      </fieldset>}
    </Janela>
  )
}
