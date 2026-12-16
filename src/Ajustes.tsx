import { useState } from 'react'
import { brl, ok, sb, totalPrevisto, valor as lerValor } from './lib'
import { Campo, Titulo, parar, useApp } from './ui'

/** Saldo inicial, previsão de diário e tags. */
export function Ajustes() {
  const { dados, recarregar, avisar } = useApp()
  const [saldo, setSaldo] = useState(String(dados.perfil.saldo_inicial).replace('.', ',')), [data, setData] = useState(dados.perfil.data_saldo_inicial)
  const [nome, setNome] = useState(dados.perfil.nome)
  const [novaTag, setNovaTag] = useState(''), [cor, setCor] = useState('#2346c7')
  const [erro, setErro] = useState('')
  const [novaPrev, setNovaPrev] = useState(''), [valorPrev, setValorPrev] = useState('')
  const total = totalPrevisto(dados)
  const [tema, setTema] = useState(() => localStorage.getItem('tema') || 'escuro')
  function mudarTema(t: string) { localStorage.setItem('tema', t); setTema(t); (window as unknown as { aplicarTema: () => void }).aplicarTema() }
  const tentar = (f: () => Promise<void>) => async () => { setErro(''); try { await f() } catch (e) { setErro((e as Error).message) } }

  return <>
    <Titulo>Ajustes</Titulo>
    <section className="caixa form">
      <h2>Ponto de partida</h2>
      <p className="dica">O saldo da sua conta no começo do dia escolhido. Lançamentos antes dessa data não entram na conta.</p>
      <div className="duas">
        <Campo rotulo="Saldo inicial (R$)"><input inputMode="decimal" value={saldo} onChange={e => setSaldo(e.target.value)} /></Campo>
        <Campo rotulo="Em"><input type="date" value={data} onChange={e => setData(e.target.value)} /></Campo>
      </div>
      <Campo rotulo="Seu nome"><input value={nome} onChange={e => setNome(e.target.value)} maxLength={80} /></Campo>
      <button className="forte" onClick={tentar(async () => {
        const v = lerValor(saldo); if (Number.isNaN(v)) parar('Saldo inválido.')
        ok(await sb.from('perfis').update({ saldo_inicial: v, data_saldo_inicial: data, nome: nome.trim() }).eq('id', dados.perfil.id))
        await recarregar(); avisar('Ajustes salvos.')
      })}>Salvar</button>
    </section>
    <section className="caixa form">
      <h2>Previsão de diário</h2>
      <p className="dica">Quanto você espera gastar por mês com gastos variáveis (mercado, transporte, lazer). O total dividido pelos dias do mês vira um diário previsto em cada dia, a partir de amanhã. Você liga e desliga a previsão em Saldos, Horizonte e Totais.</p>
      <ul className="linhas">{dados.previsoes.map(p => <li key={p.id}><b>{p.descricao}</b><span className="vao" />{brl(p.valor_mensal)}
        <button className="leve" onClick={tentar(async () => { ok(await sb.from('previsoes_diario').delete().eq('id', p.id)); await recarregar() })}>Excluir</button></li>)}</ul>
      <div className="linha"><input aria-label="Gasto mensal previsto" placeholder="Ex.: Mercado" value={novaPrev} onChange={e => setNovaPrev(e.target.value)} maxLength={80} />
        <input aria-label="Valor por mês (R$)" placeholder="R$ por mês" inputMode="decimal" value={valorPrev} onChange={e => setValorPrev(e.target.value)} />
        <button onClick={tentar(async () => {
          const v = lerValor(valorPrev); if (!novaPrev.trim()) parar('Informe o gasto.'); if (!(v > 0)) parar('Informe um valor maior que zero.')
          ok(await sb.from('previsoes_diario').insert({ descricao: novaPrev.trim(), valor_mensal: v })); setNovaPrev(''); setValorPrev(''); await recarregar()
        })}>Adicionar</button></div>
      {total > 0 && <p>Total por mês: <b>{brl(total)}</b> · cerca de <b>{brl(total / 30)}</b> por dia{!dados.perfil.mostrar_previsao && ' (a previsão está desligada)'}</p>}
    </section>
    <section className="caixa form">
      <h2>Tags</h2>
      <ul className="linhas">{dados.tags.map(t => <li key={t.id}><i className="bolinha" style={{ background: t.cor }} /><b>{t.nome}</b><span className="vao" />
        <button className="leve" onClick={tentar(async () => { ok(await sb.from('tags').delete().eq('id', t.id)); await recarregar() })}>Excluir</button></li>)}</ul>
      <div className="linha"><input aria-label="Nova tag" placeholder="Nova tag" value={novaTag} onChange={e => setNovaTag(e.target.value)} maxLength={40} />
        <input type="color" aria-label="Cor" value={cor} onChange={e => setCor(e.target.value)} />
        <button onClick={tentar(async () => { if (!novaTag.trim()) parar('Informe o nome da tag.'); ok(await sb.from('tags').insert({ nome: novaTag.trim(), cor })); setNovaTag(''); await recarregar() })}>Adicionar</button></div>
    </section>
    <section className="caixa form">
      <h2>Aparência</h2>
      <fieldset className="temas" style={{ border: 0, padding: 0, margin: 0 }}><legend className="dica">Tema (fica salvo neste aparelho)</legend>
        {([['escuro', 'Escuro'], ['claro', 'Claro'], ['sistema', 'Usar o do sistema']] as const).map(([id, nome]) =>
          <label key={id}><input type="radio" name="tema" checked={tema === id} onChange={() => mudarTema(id)} />{nome}</label>)}
      </fieldset>
    </section>
    <p className="erro" role="alert">{erro}</p>
  </>
}
