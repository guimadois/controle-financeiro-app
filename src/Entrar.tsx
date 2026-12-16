import { useState, type FormEvent } from 'react'
import { msgErro, sb } from './lib'

/** Login por e-mail e senha. Contas são criadas no painel do Supabase (ver README). */
export function Entrar() {
  const [email, setEmail] = useState(''), [senha, setSenha] = useState('')
  const [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false)
  async function entrar(e: FormEvent) {
    e.preventDefault(); setErro(''); setOcupado(true)
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha })
    if (error) setErro(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : msgErro(error))
    setOcupado(false)
  }
  return (
    <main className="entrar">
      <form onSubmit={entrar} className="caixa">
        <h1>Controle financeiro</h1>
        <label className="campo"><span>E-mail</span><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label className="campo"><span>Senha</span><input type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></label>
        <p className="erro" role="alert">{erro}</p>
        <button className="forte cheio" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )
}
