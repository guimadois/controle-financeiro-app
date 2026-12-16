// Ambiente de testes só neste computador (precisa do Docker). Nunca usa banco na nuvem.
//   npm run local:ligar     liga o banco
//   npm run local:dados     apaga o banco local e recria com dados fictícios
//   npm run local           abre o app ligado ao banco local
//   npm run local:desligar  desliga o banco e guarda os dados
import { spawnSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { carregarDados } from './dados-ficticios.mjs'

const REDE = 'controle-financeiro-local'
const CLI = ['-y', 'supabase@2.122.1', '--network-id', REDE]
const FORA = 'studio,imgproxy,edge-runtime,logflare,vector,mailpit,postgres-meta,supavisor,realtime,storage-api'
export const EMAIL = 'teste@teste.local'
export const SENHA = 'teste-local-123' // só existe no banco local

function rodar(cmd, args, opcoes = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opcoes })
  if (r.error) throw r.error
  if (r.status) process.exit(r.status)
  return r
}
function endereco() {
  const r = spawnSync('npx', [...CLI, 'status', '-o', 'json'], { encoding: 'utf8' })
  if (r.status) { console.error('O banco local está desligado. Rode: npm run local:ligar'); process.exit(1) }
  const s = JSON.parse(r.stdout.slice(r.stdout.indexOf('{')))
  for (const u of [s.API_URL, s.DB_URL]) if (!['127.0.0.1', 'localhost'].includes(new URL(u).hostname)) throw new Error('Só roda em banco local.')
  return s
}

function ligar() {
  // Sem esta rede, o Supabase local abriria as portas para outros aparelhos do Wi-Fi.
  if (spawnSync('docker', ['network', 'inspect', REDE]).status) rodar('docker', ['network', 'create', '-o', 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', REDE])
  rodar('npx', [...CLI, 'start', '-x', FORA], { stdio: ['inherit', 'ignore', 'inherit'] })
}

async function dados() {
  endereco()
  rodar('npx', [...CLI, 'db', 'reset', '--local'])
  const s = endereco()
  const sb = createClient(s.API_URL, s.ANON_KEY, { auth: { persistSession: false } })
  // Depois do reset, o login leva alguns segundos para voltar.
  for (let i = 0; ; i++) {
    const { error } = await sb.auth.signUp({ email: EMAIL, password: SENHA, options: { data: { nome: 'Pessoa de teste' } } })
    if (!error) break
    if (i > 30 || !(error.status >= 500)) throw error
    await new Promise(r => setTimeout(r, 1500))
  }
  await carregarDados(sb)
  console.log(`\nPronto. Conta: ${EMAIL}. A senha está em scripts/local.mjs.`)
}

function app() {
  const s = endereco()
  rodar('npx', ['vite', '--host', 'localhost', '--port', '5300', '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: s.API_URL, VITE_SUPABASE_KEY: s.ANON_KEY } })
}

const acao = { ligar, dados, app, desligar: () => rodar('npx', [...CLI, 'stop']) }[process.argv[2]]
if (!acao) { console.error('Use: ligar, dados, app ou desligar'); process.exit(1) }
await acao()
