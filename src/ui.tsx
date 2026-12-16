import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Dados } from './lib'
import { msgErro, sb } from './lib'
import type { Dia } from './projecao'

export type Ctx = {
  dados: Dados; dias: Dia[]; hoje: string; ate: string
  recarregar: () => Promise<void>; avisar: (m: string) => void
  lancar: (data?: string) => void; abrirDia: (data: string) => void
}
export const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

/** Janela de formulário: cuida do envio, do erro e do botão travado. */
export function Janela({ titulo, fechar, salvar, botao = 'Salvar', perigo, children }: {
  titulo: string; fechar: () => void; salvar?: () => Promise<void>; botao?: string; perigo?: boolean; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  async function enviar(e: FormEvent) {
    e.preventDefault(); e.stopPropagation()
    if (!salvar || ocupado) return
    setErro(''); setOcupado(true)
    try { await salvar() } catch (x) { setErro(msgErro(x)) } finally { setOcupado(false) }
  }
  return (
    <dialog ref={ref} aria-label={titulo} onClose={e => { if (e.target === ref.current) fechar() }} onCancel={e => { e.preventDefault(); if (!ocupado) fechar() }}>
      <form onSubmit={enviar} noValidate>
        <h2>{titulo}</h2>
        {children}
        <p className="erro" role="alert">{erro}</p>
        <div className="pe">
          <span className="vao" />
          <button type="button" onClick={fechar} disabled={ocupado}>{salvar ? 'Cancelar' : 'Fechar'}</button>
          {salvar && <button className={perigo ? 'perigo' : 'forte'} disabled={ocupado}>{ocupado ? 'Aguarde…' : botao}</button>}
        </div>
      </form>
    </dialog>
  )
}

/** Erro que aparece na janela sem virar exceção do sistema. */
export function parar(msg: string): never { throw new Error(msg) }

export function Campo({ rotulo, children, dica }: { rotulo: string; children: ReactNode; dica?: string }) {
  return <label className="campo"><span>{rotulo}</span>{children}{dica && <small>{dica}</small>}</label>
}
export const Titulo = ({ children, extra }: { children: ReactNode; extra?: ReactNode }) => <header className="topo"><h1>{children}</h1><span className="vao" />{extra}</header>
export const Vazio = ({ children }: { children: ReactNode }) => <p className="vazio">{children}</p>

/** Liga e desliga os diários previstos em todas as telas (fica salvo no perfil). */
export function AlternarPrevisao() {
  const { dados, recarregar } = useApp()
  const [ocupado, setOcupado] = useState(false)
  const total = dados.previsoes.reduce((a, p) => a + p.valor_mensal, 0)
  if (!total) return null
  return <label className="marcar alterna-previsao"><input type="checkbox" disabled={ocupado} checked={dados.perfil.mostrar_previsao} onChange={async e => {
    setOcupado(true)
    try { const { error } = await sb.from('perfis').update({ mostrar_previsao: e.target.checked }).eq('id', dados.perfil.id); if (error) throw error; await recarregar() } finally { setOcupado(false) }
  }} /> Incluir diários previstos</label>
}
