import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { CalendarRange, CreditCard, LayoutGrid, LogOut, PiggyBank, Plus, Settings, Sigma } from 'lucide-react'
import { carregar, hoje as hojeSP, msgErro, sb, somarMeses, totalPrevisto, type Dados } from './lib'
import { projetar, somarDias } from './projecao'
import { AppCtx } from './ui'
import { Entrar } from './Entrar'
import { Saldos } from './Saldos'
import { Horizonte } from './Horizonte'
import { Totais } from './Totais'
import { Investimentos } from './Investimentos'
import { Cartoes } from './Cartoes'
import { Ajustes } from './Ajustes'
import { Lancar } from './Lancar'
import { DiaDetalhe } from './DiaDetalhe'

const ABAS = [
  ['saldos', 'Saldos', LayoutGrid], ['horizonte', 'Horizonte', CalendarRange], ['totais', 'Totais', Sigma],
  ['investimentos', 'Investimentos', PiggyBank], ['cartoes', 'Cartões', CreditCard], ['ajustes', 'Ajustes', Settings],
] as const
type Aba = typeof ABAS[number][0]

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>()
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = sb.auth.onAuthStateChange((_ev, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (sessao === undefined) return <p className="carregando">Carregando…</p>
  if (!sessao) return <Entrar />
  return <Logado key={sessao.user.id} />
}

function Logado() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<Aba>(() => (location.hash.slice(1) as Aba) || 'saldos')
  const [aviso, setAviso] = useState('')
  const [lancando, setLancando] = useState<string | null>(null)
  const [dia, setDia] = useState<string | null>(null)
  const hoje = hojeSP()
  // Horizonte: até o fim do 12º mês a partir de hoje.
  const ate = useMemo(() => { const m = somarMeses(hoje.slice(0, 7), 12); return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 0)).toISOString().slice(0, 10) }, [hoje])

  const recarregar = useCallback(async () => {
    try { setDados(await carregar()); setErro('') } catch (e) { setErro(msgErro(e)) }
  }, [])
  useEffect(() => { recarregar() }, [recarregar])
  useEffect(() => { location.hash = aba }, [aba])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 3500); return () => clearTimeout(t) }, [aviso])

  const dias = useMemo(() => {
    if (!dados) return []
    try {
      return projetar({ saldoInicial: dados.perfil.saldo_inicial, dataSaldoInicial: dados.perfil.data_saldo_inicial, ate, lancamentos: dados.lancamentos, recorrencias: dados.recorrencias, excecoes: dados.excecoes, cartoes: dados.cartoes,
        // Diário previsto a partir de amanhã: hoje e o passado já têm os diários reais.
        previsaoMensal: dados.perfil.mostrar_previsao ? totalPrevisto(dados) : 0, previsaoDesde: somarDias(hoje, 1) })
    } catch (e) { setErro(msgErro(e)); return [] }
  }, [dados, ate, hoje])

  if (erro && !dados) return <p className="carregando">Não deu para carregar: {erro} <button onClick={recarregar}>Tentar de novo</button></p>
  if (!dados) return <p className="carregando">Carregando…</p>

  const ctx = { dados, dias, hoje, ate, recarregar, avisar: setAviso, lancar: (d?: string) => setLancando(d || hoje), abrirDia: setDia }
  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        <nav className="lateral" aria-label="Menu">
          <p className="marca display">Controle<br />financeiro</p>
          <button className="forte cheio" onClick={() => setLancando(hoje)}><Plus size={18} aria-hidden /> Lançar</button>
          <ul>{ABAS.map(([id, nome, Icone]) => <li key={id}><button className="item" aria-current={aba === id ? 'page' : undefined} onClick={() => setAba(id)}><Icone size={18} aria-hidden />{nome}</button></li>)}</ul>
          <span className="vao" />
          <button className="item" onClick={() => sb.auth.signOut()}><LogOut size={18} aria-hidden />Sair</button>
        </nav>
        <main>
          {erro && <p className="erro">{erro}</p>}
          {aba === 'saldos' && <Saldos />}
          {aba === 'horizonte' && <Horizonte />}
          {aba === 'totais' && <Totais />}
          {aba === 'investimentos' && <Investimentos />}
          {aba === 'cartoes' && <Cartoes />}
          {aba === 'ajustes' && <Ajustes />}
        </main>
      </div>
      {lancando && <Lancar data={lancando} fechar={() => setLancando(null)} />}
      {dia && <DiaDetalhe data={dia} fechar={() => setDia(null)} />}
      {aviso && <p className="aviso" role="status">{aviso}</p>}
    </AppCtx.Provider>
  )
}
