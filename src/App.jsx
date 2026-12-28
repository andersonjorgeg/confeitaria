import { useEffect, useRef, useState } from 'react'
import { data, save, saveMany, remove, load, clear, sb, configured, signIn, signOut, exportBlob, onChange } from './db'

const STATUS = [
  ['pedido', 'Pedido'],
  ['producao', 'Em produção'],
  ['pronto', 'Pronto'],
  ['entregue', 'Entregue'],
]
const statusNome = Object.fromEntries(STATUS)
const CATEGORIAS = ['Ingredientes', 'Embalagem', 'Gás e energia', 'Equipamento', 'Outros']

const brl = (n) => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const digitos = (v) => String(v ?? '').replace(/\D/g, '').length
const MSG_TEL = 'Digite o WhatsApp com DDD, por exemplo 21 99999-9999.'
const num = (v) => Number(String(v ?? '').replace(',', '.')) || 0
const str = (n) => (n ? String(n).replace('.', ',') : '')
const today = () => {
  const d = new Date()
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const partes = (iso) => {
  const d = new Date(iso + 'T12:00')
  const f = (o) => d.toLocaleDateString('pt-BR', o).replace('.', '')
  return { dia: d.getDate(), sem: f({ weekday: 'short' }), mes: f({ month: 'short' }) }
}
const mesExtenso = (ym) =>
  new Date(ym + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

/* ---------- peças comuns ---------- */

function Top({ title, action, onAction }) {
  return (
    <div className="titulo-linha">
      <h1 className="titulo">{title}</h1>
      {action && (
        <button type="button" className="btn-top" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  )
}

function Cabecalho({ aba, setAba }) {
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    if (!aberto) return
    const f = (e) => e.key === 'Escape' && setAberto(false)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [aberto])
  return (
    <header className="top">
      <span className="marca">Niques Cake</span>
      {setAba && (
        <button type="button" className="btn-top" aria-expanded={aberto} aria-controls="menu" onClick={() => setAberto(!aberto)}>
          Menu
        </button>
      )}
      {aberto && (
        <>
          <div className="veu" onClick={() => setAberto(false)} />
          <nav id="menu" className="menu" aria-label="Seções">
            {ABAS.map(([k, nome]) => (
              <button key={k} aria-current={aba === k ? 'page' : undefined} onClick={() => { setAba(k); setAberto(false) }}>
                {nome}
              </button>
            ))}
            <button className="sair" onClick={signOut}>Sair</button>
          </nav>
        </>
      )}
    </header>
  )
}

function Sheet({ title, onClose, children }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="link" onClick={() => ref.current.close()}>
          Fechar
        </button>
      </div>
      {children}
    </dialog>
  )
}

const listaDe = (v) => (v || '').split(' + ').filter(Boolean)
const strn = (n) => (n == null ? '' : String(n).replace('.', ','))
const r2 = (n) => Math.round(n * 100) / 100
// adicionais ficam gravados como "Topo simples=10 + Topo de bolo 3D=80" (preço por encomenda)
const adicionaisDe = (v) =>
  listaDe(v).map((x) => {
    const i = x.lastIndexOf('=')
    const t = i < 0 ? '' : x.slice(i + 1).trim()
    return { nome: i < 0 ? x : x.slice(0, i), preco: t === '' ? null : num(t), legado: i < 0 }
  })
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')
const nomeCliente = (id) => data.clients.find((c) => c.id === id)?.nome
// dia em que o sinal entrou; encomendas antigas, sem essa data, usam o dia em que foram cadastradas
const dataSinalDe = (o) => o.data_sinal || (o.created_at || o.entrega).slice(0, 10)
const temDataSinal = () => !data.orders.length || 'data_sinal' in data.orders[0]
const comCliente = (o) => ({ ...o, cliente: nomeCliente(o.client_id) })

const Vazio = ({ children }) => <p className="vazio">{children}</p>

/* ---------- Ajuda: botão "?" que abre uma explicação simples ---------- */

const AJUDA = {
 "zap": [
  "WhatsApp com DDD",
  [
   "Digite o número do celular com o DDD, sem o 55.",
   "Exemplo: 21 99999-9999.",
   "É para esse número que o app abre o WhatsApp com a mensagem pronta."
  ]
 ],
 "msg": [
  "Mensagem de confirmação",
  [
   "Este é o texto que vai para o cliente.",
   "Você pode mudar qualquer parte antes de enviar.",
   "Ao tocar em Enviar, o WhatsApp abre com o texto pronto. É só apertar enviar lá."
  ]
 ],
 "cliente": [
  "Cliente",
  [
   "Escolha quem fez a encomenda.",
   "Se for um cliente novo, deixe aqui em branco e digite o nome no campo logo abaixo."
  ]
 ],
 "novocli": [
  "Cliente novo",
  [
   "Digite o nome aqui só se o cliente ainda não está na lista.",
   "Ele é salvo junto com a encomenda e passa a aparecer em Clientes.",
   "Para um cliente novo, o WhatsApp também é obrigatório."
  ]
 ],
 "entrega": [
  "Data de entrega",
  [
   "O dia em que o cliente vai retirar ou receber o bolo.",
   "A lista de encomendas é organizada por esta data."
  ]
 ],
 "horario": [
  "Horário",
  [
   "A hora combinada para retirar ou entregar.",
   "Ela aparece na mensagem de WhatsApp. Pode deixar vazio."
  ]
 ],
 "oque": [
  "O que é",
  [
   "Uma descrição curta do pedido.",
   "Exemplo: aniversário de 1 ano, tema safari."
  ]
 ],
 "tamanho": [
  "Tamanho",
  [
   "Escolha um tamanho da lista ou digite, por exemplo 15 cm.",
   "Quando o tamanho está no Cardápio com preço, o valor total é preenchido sozinho.",
   "Se digitar só \"15 cm\", o app ajusta para \"Bolo 15 cm\"."
  ]
 ],
 "massa": [
  "Massa",
  [
   "O sabor da massa: baunilha, chocolate, red velvet…",
   "As opções vêm do Cardápio, mas você pode digitar outro sabor."
  ]
 ],
 "recheio": [
  "Recheio",
  [
   "O recheio do bolo.",
   "As opções vêm do Cardápio, mas você pode digitar outro."
  ]
 ],
 "recheio2": [
  "Segundo recheio",
  [
   "Preencha só se o bolo tiver dois recheios.",
   "Se tiver apenas um, deixe vazio."
  ]
 ],
 "adicionais": [
  "Adicionais e topo",
  [
   "Marque os extras do bolo, como topo de bolo ou frutas.",
   "Ao marcar, aparece um campo de preço. Ele já vem com o preço do Cardápio e é somado no valor total.",
   "Pode mudar o preço só desta encomenda. O valor total muda junto.",
   "Preço 0 quer dizer cortesia (não cobra). Vazio quer dizer que o preço ainda não foi combinado."
  ]
 ],
 "itens": [
  "Doces e outros itens",
  [
   "Para o que é vendido por unidade: marmitas, cupcakes, brownies, docinhos, morangos…",
   "Toque em Adicionar item, escolha ou escreva o nome, digite a quantidade e o preço de cada unidade.",
   "O app multiplica e soma no valor total. Preço 0 quer dizer cortesia."
  ]
 ],
 "valor": [
  "Valor total",
  [
   "O valor total da encomenda.",
   "Ele é preenchido sozinho com a soma do tamanho, dos adicionais e dos itens.",
   "Se vocês combinaram outro valor, pode digitar por cima."
  ]
 ],
 "sinal": [
  "Sinal pago",
  [
   "É o dinheiro que o cliente JÁ pagou para garantir a encomenda.",
   "Deixe vazio enquanto ele não pagou.",
   "Quando o dinheiro entrar, digite o valor ou toque em \"Já recebi o sinal\" (50% do total).",
   "O que está aqui conta como dinheiro recebido no Caixa e aparece na mensagem como \"Sinal pago\"."
  ]
 ],
 "data_sinal": [
  "Data em que o sinal entrou",
  [
   "O dia em que o cliente pagou o sinal.",
   "O Caixa conta o sinal no mês dessa data, mesmo que a entrega seja em outro mês.",
   "O restante é contado no mês da entrega, quando a encomenda for marcada como Entregue."
  ]
 ],
 "situacao": [
  "Situação",
  [
   "Em que ponto está o pedido: Pedido (combinado), Em produção, Pronto (esperando retirar) ou Entregue.",
   "Quando marcar Entregue, o valor total conta como recebido no Caixa."
  ]
 ],
 "obs": [
  "Observações",
  [
   "Detalhes extras do pedido: alergias, cores, frase no bolo, endereço.",
   "Também aparecem na mensagem de confirmação para o cliente."
  ]
 ],
 "cli_nome": [
  "Nome",
  [
   "O nome do cliente, homem ou mulher."
  ]
 ],
 "cli_obs": [
  "Observações",
  [
   "Anotações só sobre o cliente: preferências, endereço, alergias."
  ]
 ],
 "rec_nome": [
  "Nome da receita",
  [
   "Um nome para você reconhecer a receita.",
   "Exemplo: bolo de cenoura com brigadeiro."
  ]
 ],
 "rec_ing": [
  "Ingredientes e custo",
  [
   "Escreva cada ingrediente e quanto você gastou com ele nesta receita, em reais.",
   "O custo total é a soma de todos."
  ]
 ],
 "maoobra": [
  "Seu trabalho",
  [
   "Quanto você quer ganhar pelo seu trabalho nesta receita, em reais.",
   "Esse valor é somado ao custo dos ingredientes."
  ]
 ],
 "margem": [
  "Lucro sobre o custo",
  [
   "Quanto você quer lucrar em cima do custo, em porcentagem.",
   "O preço sugerido é: (ingredientes + seu trabalho) mais essa porcentagem.",
   "Exemplo: custo R$ 50 e lucro 100% dá preço sugerido de R$ 100."
  ]
 ],
 "m_tipo": [
  "Tipo do item",
  [
   "Em que grupo do Cardápio este item entra: tamanho, massa, recheio, adicional ou item por unidade (cupcake, brownie…).",
   "É o grupo que decide onde ele aparece na hora de fazer uma encomenda."
  ]
 ],
 "m_nome": [
  "Nome",
  [
   "Como o item vai aparecer para você ao criar uma encomenda.",
   "Exemplo: Bolo 15 cm, Brigadeiro, Cupcake."
  ]
 ],
 "m_detalhe": [
  "Detalhe",
  [
   "Uma informação extra, opcional.",
   "Exemplo: 10 a 15 fatias."
  ]
 ],
 "m_preco": [
  "Preço",
  [
   "O preço do item em reais.",
   "Deixe vazio quando o valor é combinado caso a caso.",
   "Quando o preço mudar, edite aqui. Encomendas novas já usam o preço novo."
  ]
 ],
 "g_desc": [
  "O que foi comprado",
  [
   "Escreva o que você comprou ou pagou.",
   "Exemplo: chocolate, caixas, gás."
  ]
 ],
 "g_valor": [
  "Valor",
  [
   "Quanto você pagou, em reais."
  ]
 ],
 "g_data": [
  "Data",
  [
   "O dia em que pagou. O gasto entra no mês dessa data, no Caixa."
  ]
 ],
 "g_tipo": [
  "Tipo de gasto",
  [
   "Escolha o grupo que mais combina: ingredientes, embalagem, gás e energia, equipamento ou outros."
  ]
 ],
 "mes": [
  "Mês",
  [
   "Escolha o mês que você quer ver.",
   "O Caixa mostra o que entrou, o que saiu e quanto sobrou naquele mês."
  ]
 ],
 "i_nome": [
  "Nome do ingrediente",
  [
   "O nome do jeito que você compra.",
   "Exemplo: açúcar, leite condensado."
  ]
 ],
 "i_unidade": [
  "Como é medido",
  [
   "Escolha como a embalagem é medida:",
   "Gramas (g): açúcar, farinha, chocolate em pó.",
   "Mililitros (ml): leite, óleo, essência.",
   "Unidades (un): ovos, caixas de creme de leite, leite condensado."
  ]
 ],
 "i_qtd": [
  "Quanto vem na embalagem",
  [
   "Quanto tem dentro da embalagem, na medida escolhida acima.",
   "Pacote de 1 kg = 1000 (gramas).",
   "Garrafa de 1 litro = 1000 (ml).",
   "Cartela de 30 ovos = 30 (unidades)."
  ]
 ],
 "i_preco": [
  "Preço da embalagem",
  [
   "Quanto você pagou pela embalagem inteira.",
   "O app divide pela quantidade para saber o custo de cada grama, ml ou unidade.",
   "Quando o preço mudar, atualize aqui: o custo de todas as receitas muda sozinho."
  ]
 ],
 "p_nome": [
  "Nome da receita",
  [
   "Um nome para reconhecer a receita.",
   "Exemplo: massa de baunilha 20 cm.",
   "Para um tamanho diferente, escreva o tamanho no final do nome (13 cm, 20 cm…). O app usa essa receita nos bolos desse tamanho."
  ]
 ],
 "p_tipo": [
  "Tipo",
  [
   "Em qual grupo a receita entra: massa, calda, recheio, cobertura ou outros.",
   "É o tipo que faz a receita aparecer nas contas de custo dos bolos."
  ]
 ],
 "p_rende": [
  "Rendimento",
  [
   "Escolha o tamanho da forma que esta receita enche.",
   "Por enquanto, as receitas da apostila são para a forma de 15 cm.",
   "Quando ela descobrir as quantidades de outro tamanho, é só criar a receita e escolher o tamanho aqui.",
   "O app usa esse tamanho para calcular o custo dos bolos. Para calda ou recheio que não depende da forma, escolha Não se aplica."
  ]
 ],
 "p_ing": [
  "Ingredientes da receita",
  [
   "Escolha o ingrediente e digite a quantidade, na medida que aparece ao lado (g, ml ou un). O custo da linha aparece na direita.",
   "O campo \"Medida da apostila\" é só para lembrar (ex.: 3 xícaras) e não entra na conta.",
   "Medidas: xícara 240 ml, colher 10 g, tampinha 10 g, lata 295 g.",
   "Se o ingrediente não aparece na lista, cadastre em Ingredientes."
  ]
 ],
 "b_massa": [
  "Massa",
  [
   "Escolha a massa do bolo para ver quanto custa em cada tamanho."
  ]
 ],
 "b_rec": [
  "Recheio",
  [
   "Escolha o recheio. Para um bolo sem recheio, deixe \"Sem recheio\"."
  ]
 ],
 "b_rec2": [
  "Segundo recheio",
  [
   "Use quando o bolo tem dois recheios. O custo de cada um entra pela metade."
  ]
 ],
 "b_chant": [
  "Cobertura de chantilly",
  [
   "Deixe marcado para incluir o chantilly no custo.",
   "A quantidade por tamanho é uma estimativa. Ajuste em Receitas, nas coberturas de chantilly."
  ]
 ],
 "custo": [
  "Custo do bolo",
  [
   "É quanto custa para você fazer o bolo: massa + recheio + chantilly.",
   "Os preços vêm de Ingredientes, então precisam estar preenchidos.",
   "O * quer dizer que o valor foi calculado pelo tamanho da forma, pois não há receita desse tamanho."
  ]
 ]
}

function Ajuda({ k }) {
  const [aberta, setAberta] = useState(false)
  const [titulo, textos] = AJUDA[k]
  return (
    <>
      <button type="button" className="ajuda" aria-label={`Como preencher: ${titulo}`} onClick={(e) => { e.preventDefault(); setAberta(true) }}>?</button>
      {aberta && <AjudaModal titulo={titulo} textos={textos} onClose={() => setAberta(false)} />}
    </>
  )
}

function AjudaModal({ titulo, textos, onClose }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="pergunta ajuda-modal"
      onClose={(e) => {
        e.stopPropagation()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <h2>{titulo}</h2>
      {textos.map((t, i) => <p key={i}>{t}</p>)}
      <button type="button" className="btn" onClick={() => ref.current.close()}>Entendi</button>
    </dialog>
  )
}

function Pergunta({ onConfirm, onClose }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="pergunta"
      onClose={(e) => {
        e.stopPropagation() // senão o React também fecha a folha de edição que está por baixo
        onClose()
      }}
    >
      <h2>Tem certeza?</h2>
      <p>Isso não pode ser desfeito.</p>
      <div className="duas">
        <button type="button" className="btn ghost" onClick={() => ref.current.close()}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            await onConfirm()
            ref.current?.close()
          }}
        >
          Excluir
        </button>
      </div>
    </dialog>
  )
}

function Apagar({ label, onConfirm }) {
  const [perguntando, setPerguntando] = useState(false)
  return (
    <>
      <button type="button" className="link perigo" onClick={() => setPerguntando(true)}>
        {label}
      </button>
      {perguntando && <Pergunta onConfirm={onConfirm} onClose={() => setPerguntando(false)} />}
    </>
  )
}

/* ---------- Encomendas ---------- */

const waLink = (tel, msg) => {
  let d = tel.replace(/\D/g, '')
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}?text=${encodeURIComponent(msg)}`
}

function mensagem(o, c) {
  const rs = listaDe(o.recheio)
  const itens = [
    o.tamanho,
    o.sabor && `massa ${o.sabor.toLowerCase()}`,
    rs.length && `${rs.length > 1 ? 'recheios' : 'recheio'} ${rs.join(' e ').toLowerCase()}`,
  ]
    .filter(Boolean)
    .join(', ')
  const falta = o.valor - o.sinal
  const l = [`Olá, ${(c.nome || '').split(' ')[0]}! Aqui é da Niques Cake. Confirmando a sua encomenda:`, '']
  if (itens) l.push(`Pedido: ${itens}`)
  if (o.adicionais) {
    const txt = adicionaisDe(o.adicionais).map((a) =>
      a.preco === 0 ? `${a.nome} (cortesia)` : a.preco ? `${a.nome} (${brl(a.preco)})` : a.nome,
    )
    l.push(`Adicionais: ${txt.join(', ')}`)
  }
  if (o.descricao) l.push(`Detalhes: ${o.descricao}`)
  if (o.itens?.length) {
    l.push('Itens:')
    o.itens.forEach((i) => {
      const valor = i.preco == null ? '' : `: ${i.preco === 0 ? 'cortesia' : brl(i.qtd * i.preco)}`
      l.push(`- ${i.qtd}x ${i.nome}${i.detalhe ? ` (${i.detalhe})` : ''}${valor}`)
    })
  }
  if (o.obs) l.push(`Observações: ${o.obs}`)
  const hora = o.horario ? ` às ${o.horario.slice(0, 5)}` : ''
  l.push(`Entrega: ${o.entrega.split('-').reverse().join('/')}${hora}`, `Valor: ${brl(o.valor)}`)
  if (o.sinal > 0) {
    l.push(`Sinal pago: ${brl(o.sinal)}`)
    if (falta > 0) l.push(`Falta pagar: ${brl(falta)}`)
  } else if (o.valor > 0) {
    l.push(`Para confirmar, o sinal é de 50% do valor (${brl(o.valor / 2)}).`)
  }
  l.push('', 'Qualquer dúvida é só chamar!')
  return l.join('\n')
}

function Confirmacao({ o, done }) {
  const c = data.clients.find((x) => x.id === o.client_id) || {}
  const [tel, setTel] = useState(c.telefone ?? '')
  const [msg, setMsg] = useState(() => mensagem(o, c))
  const valido = tel.replace(/\D/g, '').length >= 10
  // guarda o telefone no cliente se ele ainda não tinha (ou mudou)
  const guardar = () => {
    if (c.id && tel !== (c.telefone ?? '')) save('clients', { id: c.id, nome: c.nome, telefone: tel, obs: c.obs })
  }
  return (
    <div className="form">
      <p className="ok">
        <strong>Encomenda salva.</strong> Quer avisar {c.nome ? c.nome.split(' ')[0] : 'o cliente'} pelo WhatsApp?
      </p>
      <label>
        WhatsApp do cliente (com DDD) <Ajuda k="zap" />
        <input type="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="21 99999-9999" />
      </label>
      <label>
        Mensagem de confirmação <Ajuda k="msg" />
        <textarea rows="10" value={msg} onChange={(e) => setMsg(e.target.value)} />
      </label>
      {valido ? (
        <a className="btn" href={waLink(tel, msg)} target="_blank" rel="noreferrer" onClick={guardar}>
          Enviar confirmação no WhatsApp
        </a>
      ) : (
        <button className="btn" disabled>Digite o WhatsApp com DDD</button>
      )}
      <button type="button" className="link" onClick={done}>Agora não</button>
    </div>
  )
}

/* custo do bolo: massa + recheios + chantilly, a partir das receitas de Custos.
   Se ela criou uma receita para o tamanho (ex.: "Massa de baunilha 20 cm"), usa essa;
   senão, escala pela área a partir da de 15 cm. */
const plano = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const CM = /\s*(\d+(?:[.,]\d+)?)\s*cm/i
const tamDe = (p) => {
  const m = CM.exec(p.nome) || CM.exec(p.rende || '')
  return m ? Number(m[1].replace(',', '.')) : 15
}
const baseDe = (p) => p.nome.replace(new RegExp(CM.source, 'ig'), '').replace(/\s+/g, ' ').trim()
const basesDe = (cats) => [...new Set(data.preparos.filter((p) => cats.includes(p.categoria)).map(baseDe))].sort((a, b) => a.localeCompare(b))
function custoGrupo(base, cats, cm) {
  // a cobertura antiga (1 litro, sem tamanho) não serve para custo por bolo
  const v = data.preparos.filter((p) => cats.includes(p.categoria) && p.nome !== CHANT && plano(baseDe(p)) === plano(base))
  if (!v.length) return null
  const exato = v.find((p) => tamDe(p) === cm)
  const ref = exato || v.find((p) => tamDe(p) === 15) || v[0]
  const c = custoPreparo(ref)
  return { nome: base, custo: r2(exato ? c.total : c.total * (cm / tamDe(ref)) ** 2), faltam: c.faltam, area: !exato }
}
function achaBase(txt, cats) {
  const t = plano(txt).trim()
  return t ? basesDe(cats).find((b) => plano(b).includes(t) || t.includes(plano(b))) : undefined
}
const CHANT = 'Cobertura de chantilly'
function custoBolo({ tamanho = '', sabor = '', recheio = '' }) {
  const m = CM.exec(tamanho)
  const cm = m ? Number(m[1].replace(',', '.')) : 15
  const partes = []
  const sem = []
  const poe = (nome, g, mult) => {
    if (!g) return sem.push(nome)
    partes.push({ ...g, custo: r2(g.custo * mult) })
  }
  if (sabor.trim()) {
    const b = achaBase(sabor, ['massa'])
    poe(sabor.trim(), b && custoGrupo(b, ['massa'], cm), 1)
  }
  const rs = listaDe(recheio)
  for (const r of rs) {
    for (const x of r.split(/\s+com\s+/i)) {
      const b = achaBase(x, ['recheio', 'outro'])
      poe(x.trim(), b && custoGrupo(b, ['recheio', 'outro'], cm), 1 / rs.length)
    }
  }
  const ch = custoGrupo(CHANT, ['cobertura'], cm)
  if (ch && partes.length) partes.push(ch)
  return { cm, partes, sem, total: r2(partes.reduce((t, x) => t + x.custo, 0)) }
}

function CustoBolo({ vivo, valor }) {
  if (!data.preparos.length) return null
  const c = custoBolo(vivo)
  if (!c.partes.length && !c.sem.length) return null
  const faltam = c.partes.some((x) => x.faltam > 0)
  const lucro = num(valor) - c.total
  return (
    <section className="custo-bolo">
      <h3>Custo estimado do bolo <Ajuda k="custo" /></h3>
      {c.partes.map((x, i) => (
        <p key={i}><span>{x.nome}{x.area ? ' *' : ''}</span><b>{brl(x.custo)}</b></p>
      ))}
      <p className="total"><span>Custo do bolo</span><b>{brl(c.total)}</b></p>
      {num(valor) > 0 && <p><span>Sobra do valor total (sem contar itens e extras)</span><b>{brl(lucro)}</b></p>}
      <p className="mute dica">
        {c.partes.some((x) => x.area) && '* estimado pela área, a partir da receita de 15 cm (crie a receita desse tamanho em Custos para ficar exato).'}
        {c.sem.length > 0 && ` Sem receita em Custos: ${c.sem.join(', ')}.`}
        {faltam && ' Alguns ingredientes ainda estão sem preço.'}
      </p>
    </section>
  )
}

function OrderForm({ o, done }) {
  const clientes = [...data.clients].sort(porNome)
  const [err, setErr] = useState('')
  const [vivo, setVivo] = useState({ tamanho: o.tamanho ?? '', sabor: o.sabor ?? '', recheio: o.recheio ?? '' })
  const [valor, setValor] = useState(str(o.valor))
  const [sinal, setSinal] = useState(str(o.sinal))
  const [dataSinal, setDataSinal] = useState(o.id ? dataSinalDe(o) : today())
  const [salvo, setSalvo] = useState(null)
  const [novo, setNovo] = useState('')
  // adic: { nome: 'preço digitado' } dos adicionais marcados nesta encomenda
  const [adic, setAdic] = useState(() =>
    Object.fromEntries(
      adicionaisDe(o.adicionais).map((a) => [
        a.nome,
        a.preco != null
          ? strn(a.preco)
          : a.legado // gravado antes de existir preço por encomenda: usa o do cardápio
            ? str(data.menu_items.find((m) => m.tipo === 'adicional' && m.nome === a.nome)?.preco)
            : '',
      ]),
    ),
  )
  const [linhas, setLinhas] = useState(() =>
    (o.itens || []).map((i) => ({ nome: i.nome, qtd: String(i.qtd), preco: strn(i.preco), detalhe: i.detalhe || '' })),
  )
  const tamRef = useRef()
  const [rec1, rec2] = listaDe(o.recheio)
  const menu = data.menu_items
  const tamanhos = menu.filter((m) => m.tipo === 'tamanho')
  const massas = menu.filter((m) => m.tipo === 'massa')
  const recheios = menu.filter((m) => m.tipo.startsWith('recheio'))
  const adicionais = menu.filter((m) => m.tipo === 'adicional')
  const itensMenu = menu.filter((m) => m.tipo === 'item')
  const sub = (l) => r2(num(l.qtd) * num(l.preco))
  const somaExtras = (mapa) => Object.values(mapa).reduce((t, p) => t + num(p), 0) + linhas.reduce((t, l) => t + sub(l), 0)
  // escolheu o tamanho: valor = preço do tamanho + adicionais marcados; sinal = 50%
  function sugerir(tamanho, mapa) {
    const base = tamanhos.find((x) => x.nome === tamanho)
    if (base?.preco == null) return
    const total = r2(base.preco + somaExtras(mapa))
    setValor(str(total))
  }
  const escolherTamanho = (e) => sugerir(e.target.value, adic)
  // mexeu num adicional: soma/subtrai a diferença no valor atual (mantém ajustes manuais)
  function ajustar(delta) {
    const novo = r2(num(valor) + delta)
    setValor(str(novo))
  }
  function alternar(a) {
    if (a.nome in adic) {
      const { [a.nome]: preco, ...resto } = adic
      setAdic(resto)
      ajustar(-num(preco))
    } else {
      const preco = str(a.preco ?? 0)
      setAdic({ ...adic, [a.nome]: preco })
      ajustar(num(preco))
    }
  }
  function mudarLinha(i, campo, v) {
    const nova = { ...linhas[i], [campo]: v }
    if (campo === 'nome') {
      const m = itensMenu.find((x) => x.nome === v)
      if (m && !nova.preco) nova.preco = str(m.preco)
    }
    ajustar(sub(nova) - sub(linhas[i]))
    setLinhas(linhas.map((l, j) => (j === i ? nova : l)))
  }
  function tirarLinha(i) {
    ajustar(-sub(linhas[i]))
    setLinhas(linhas.filter((_, j) => j !== i))
  }
  function mudarPreco(nome, v) {
    ajustar(num(v) - num(adic[nome]))
    setAdic({ ...adic, [nome]: v })
  }

  const norm = (v) => v.toLowerCase().replace(/bolo|\s|\./g, '')
  function ajustarTamanho(e) {
    const v = e.target.value.trim()
    if (!v || tamanhos.some((t) => t.nome === v)) return
    const achados = tamanhos.filter((t) => norm(t.nome) === norm(v))
    if (achados.length === 1) {
      e.target.value = achados[0].nome
      escolherTamanho({ target: e.target })
    }
  }

  async function salvar(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    let cid = f.client_id ? Number(f.client_id) : null
    if (f.novo?.trim()) {
      if (digitos(f.novo_tel) < 10) return setErr(MSG_TEL)
      const c = await save('clients', { nome: f.novo.trim(), telefone: f.novo_tel })
      if (!c) return
      cid = c.id
    }
    if (!cid) return setErr('Escolha um cliente ou digite o nome de um novo.')
    const row = {
      id: o.id, client_id: cid, entrega: f.entrega, descricao: f.descricao, sabor: f.sabor,
      recheio: [f.recheio, f.recheio2].map((x) => x.trim()).filter(Boolean).join(' + '),
      tamanho: f.tamanho, valor: num(f.valor), sinal: num(f.sinal), status: f.status, obs: f.obs,
    }
    // só envia quando há algo (ou havia), assim funciona mesmo antes de a coluna existir no banco
    const itens = linhas
      .filter((l) => l.nome.trim())
      .map((l) => ({ nome: l.nome.trim(), qtd: num(l.qtd), preco: l.preco.trim() === '' ? null : num(l.preco), detalhe: l.detalhe.trim() }))
    if (itens.length || o.itens?.length) row.itens = itens
    if (f.horario || o.horario) row.horario = f.horario
    // só envia se a coluna já existe no banco (SQL data_sinal.sql)
    if (temDataSinal()) row.data_sinal = num(f.sinal) > 0 ? dataSinal || today() : null
    if (Object.keys(adic).length || o.adicionais) {
      row.adicionais = Object.entries(adic).map(([n, p]) => `${n}=${p.trim() === '' ? '' : r2(num(p))}`).join(' + ')
    }
    const r = await save('orders', row)
    if (!r) return
    if (o.id) done()
    else setSalvo(r)
  }

  if (salvo) return <Confirmacao o={salvo} done={done} />

  return (
    <form onSubmit={salvar} className="form" onInput={(e) => {
      const f = new FormData(e.currentTarget)
      setVivo({ tamanho: f.get('tamanho') ?? '', sabor: f.get('sabor') ?? '', recheio: [f.get('recheio'), f.get('recheio2')].filter(Boolean).join(' + ') })
    }}>
      <label>
        Cliente <Ajuda k="cliente" />
        <select name="client_id" defaultValue={o.client_id ?? ''}>
          <option value="">Escolher…</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
      {!o.id && (
        <label>
          Ou digite o nome de um novo cliente <Ajuda k="novocli" />
          <input name="novo" autoComplete="off" value={novo} onChange={(e) => setNovo(e.target.value)} />
        </label>
      )}
      {!o.id && novo.trim() && (
        <label>
          WhatsApp do novo cliente (com DDD) <Ajuda k="zap" />
          <input name="novo_tel" type="tel" inputMode="tel" required placeholder="21 99999-9999" />
        </label>
      )}
      <div className="duas">
        <label>
          Data de entrega <Ajuda k="entrega" />
          <input type="date" name="entrega" required defaultValue={o.entrega ?? today()} />
        </label>
        <label>
          Horário <Ajuda k="horario" />
          <input type="time" name="horario" defaultValue={o.horario ?? ''} />
        </label>
      </div>
      <label>
        O que é <Ajuda k="oque" />
        <input name="descricao" placeholder="Ex.: bolo de 2 andares, tema jardim" defaultValue={o.descricao ?? ''} />
      </label>
      <label>
        Tamanho <Ajuda k="tamanho" />
        <input name="tamanho" ref={tamRef} list="dl-tamanho" autoComplete="off" defaultValue={o.tamanho ?? ''} onChange={escolherTamanho} onBlur={ajustarTamanho} />
        <datalist id="dl-tamanho">
          {tamanhos.map((t) => <option key={t.id} value={t.nome} label={t.detalhe || ''} />)}
        </datalist>
      </label>
      <label>
        Massa <Ajuda k="massa" />
        <input name="sabor" list="dl-massa" autoComplete="off" defaultValue={o.sabor ?? ''} />
        <datalist id="dl-massa">{massas.map((m) => <option key={m.id} value={m.nome} />)}</datalist>
      </label>
      <div className="duas">
        <label>
          Recheio <Ajuda k="recheio" />
          <input name="recheio" list="dl-recheio" autoComplete="off" defaultValue={rec1 ?? ''} />
        </label>
        <label>
          Recheio 2 (opcional) <Ajuda k="recheio2" />
          <input name="recheio2" list="dl-recheio" autoComplete="off" defaultValue={rec2 ?? ''} />
        </label>
        <datalist id="dl-recheio">{recheios.map((m) => <option key={m.id} value={m.nome} />)}</datalist>
      </div>
      {adicionais.length > 0 && (
        <fieldset>
          <legend>Adicionais e topo <Ajuda k="adicionais" /></legend>
          {adicionais.map((a) => (
            <div key={a.id} className="check">
              <label className="check-nome">
                <input type="checkbox" checked={a.nome in adic} onChange={() => alternar(a)} />
                <span>{a.nome}{a.detalhe ? ` (${a.detalhe})` : ''}</span>
              </label>
              {a.nome in adic ? (
                <label className="mini preco-adic">
                  <span>Preço (R$)</span>
                  <input
                    className="preco"
                    inputMode="decimal"
                    placeholder="R$"
                    aria-label={`Preço de ${a.nome} nesta encomenda`}
                    value={adic[a.nome]}
                    onChange={(e) => mudarPreco(a.nome, e.target.value)}
                  />
                </label>
              ) : (
                <span className="mute">{a.preco != null ? brl(a.preco) : 'consultar'}</span>
              )}
            </div>
          ))}
        </fieldset>
      )}
      <fieldset>
        <legend>Doces e outros itens por unidade <Ajuda k="itens" /></legend>
        {linhas.map((l, i) => (
          <div key={i} className="linha-item">
            <label className="mini">
              <span>Item</span>
              <input aria-label="Item" list="dl-item" autoComplete="off" placeholder="Ex.: Cupcake" value={l.nome} onChange={(e) => mudarLinha(i, 'nome', e.target.value)} />
            </label>
            <div className="tres">
              <label className="mini">
                <span>Quantidade</span>
                <input aria-label="Quantidade" inputMode="numeric" placeholder="Ex.: 10" value={l.qtd} onChange={(e) => mudarLinha(i, 'qtd', e.target.value)} />
              </label>
              <label className="mini">
                <span>Preço de cada (R$)</span>
                <input aria-label="Preço de cada unidade" inputMode="decimal" placeholder="Ex.: 3,00" value={l.preco} onChange={(e) => mudarLinha(i, 'preco', e.target.value)} />
              </label>
              <div className="mini">
                <span>Total</span>
                <output className="sub">{brl(sub(l))}</output>
              </div>
            </div>
            <label className="mini">
              <span>Detalhe (opcional)</span>
              <input aria-label="Detalhe do item" placeholder="Sabor, forma, recheio" value={l.detalhe} onChange={(e) => mudarLinha(i, 'detalhe', e.target.value)} />
            </label>
            <button type="button" className="link" onClick={() => tirarLinha(i)}>Remover item</button>
          </div>
        ))}
        <datalist id="dl-item">{itensMenu.map((m) => <option key={m.id} value={m.nome} />)}</datalist>
        <button type="button" className="link" onClick={() => setLinhas([...linhas, { nome: '', qtd: '', preco: '', detalhe: '' }])}>
          Adicionar item
        </button>
      </fieldset>
      <div className="duas">
        <label>
          Valor total (R$) <Ajuda k="valor" />
          <input name="valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
        <label>
          Sinal pago (R$) <Ajuda k="sinal" />
          <input name="sinal" inputMode="decimal" value={sinal} onChange={(e) => setSinal(e.target.value)} />
        </label>
      </div>
      {num(sinal) > 0 && (
        <label>
          Data em que o sinal entrou <Ajuda k="data_sinal" />
          <input type="date" value={dataSinal} onChange={(e) => setDataSinal(e.target.value)} />
        </label>
      )}
      <p className="mute dica">
        Preencha o sinal só quando o pagamento entrar.
        {num(valor) > 0 && num(sinal) === 0 && (
          <>
            {' '}Sugestão: 50% = {brl(num(valor) / 2)}.{' '}
            <button type="button" className="link" onClick={() => setSinal(str(r2(num(valor) / 2)))}>Já recebi o sinal</button>
          </>
        )}
      </p>
      <CustoBolo vivo={vivo} valor={valor} />
      <label>
        Situação <Ajuda k="situacao" />
        <select name="status" defaultValue={o.status ?? 'pedido'}>
          {STATUS.map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Observações <Ajuda k="obs" />
        <textarea name="obs" rows="3" defaultValue={o.obs ?? ''} />
      </label>
      {err && <p className="erro" role="alert">{err}</p>}
      <button className="btn">Salvar encomenda</button>
      {o.id && (
        <button type="button" className="btn ghost" onClick={() => setSalvo(o)}>
          Mensagem de confirmação no WhatsApp
        </button>
      )}
      {o.id && <Apagar label="Excluir encomenda" onConfirm={async () => (await remove('orders', o.id)) && done()} />}
    </form>
  )
}

function Agenda() {
  const [aba, setAba] = useState('abertas')
  const [sheet, setSheet] = useState(null)
  const abertas = aba === 'abertas'
  const rows = data.orders
    .filter((o) => (o.status === 'entregue') !== abertas)
    .map(comCliente)
    .sort((a, b) => a.entrega.localeCompare(b.entrega))
  if (!abertas) rows.reverse()
  const hoje = today()

  return (
    <>
      <Top title="Encomendas" action="Nova encomenda" onAction={() => setSheet({})} />
      <main>
        <div className="seg" role="group" aria-label="Filtro">
          <button aria-pressed={abertas} onClick={() => setAba('abertas')}>A entregar</button>
          <button aria-pressed={!abertas} onClick={() => setAba('entregues')}>Entregues</button>
        </div>
        {rows.length === 0 && (
          <Vazio>
            {abertas
              ? 'Nenhuma encomenda a entregar. Toque em Nova encomenda para registrar a primeira.'
              : 'Ainda não há encomendas entregues.'}
          </Vazio>
        )}
        {rows.map((o) => {
          const d = partes(o.entrega)
          const atrasada = abertas && o.entrega < hoje
          const falta = o.valor - o.sinal
          const custo = custoBolo(o).total
          return (
            <button key={o.id} className="row ordem" onClick={() => setSheet(o)}>
              <span className={'data' + (atrasada ? ' atrasada' : '')}>
                <b>{d.dia}</b>
                <small>{d.sem} {d.mes}</small>
                {o.horario && <small>{o.horario.slice(0, 5)}</small>}
                {atrasada && <em>atrasada</em>}
              </span>
              <span className="meio">
                <strong>{o.cliente || 'Sem cliente'}</strong>
                {o.descricao && <span>{o.descricao}</span>}
                <span className="mute">{[[o.sabor, listaDe(o.recheio).join(' e ')].filter(Boolean).join(' com '), o.tamanho].filter(Boolean).join(', ')}</span>
                {o.itens?.length > 0 && <span className="mute">{o.itens.map((i) => `${i.qtd} ${i.nome}`).join(', ')}</span>}
                {o.adicionais && <span className="mute">+ {adicionaisDe(o.adicionais).map((a) => a.nome).join(', ')}</span>}
                <span className={'st st-' + o.status}>{statusNome[o.status]}</span>
              </span>
              <span className="dir">
                <b>{brl(o.valor)}</b>
                {abertas && falta > 0 && <small>falta {brl(falta)}</small>}
                {custo > 0 && (
                  <>
                    <small>custo {brl(custo)}</small>
                    <small>sobra {brl(o.valor - custo)}</small>
                  </>
                )}
              </span>
            </button>
          )
        })}
      </main>
      {sheet && (
        <Sheet title={sheet.id ? 'Editar encomenda' : 'Nova encomenda'} onClose={() => setSheet(null)}>
          <OrderForm o={sheet} done={() => setSheet(null)} />
        </Sheet>
      )}
    </>
  )
}

/* ---------- Clientes ---------- */

function ClientForm({ c, n, done }) {
  const [err, setErr] = useState('')
  async function salvar(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    if (!c.id && digitos(f.telefone) < 10) return setErr(MSG_TEL)
    if (await save('clients', { id: c.id, nome: f.nome, telefone: f.telefone, obs: f.obs })) done()
  }
  return (
    <form onSubmit={salvar} className="form">
      <label>
        Nome <Ajuda k="cli_nome" />
        <input name="nome" required defaultValue={c.nome ?? ''} />
      </label>
      <label>
        WhatsApp com DDD <Ajuda k="zap" />
        <input name="telefone" type="tel" inputMode="tel" required={!c.id} placeholder="21 99999-9999" defaultValue={c.telefone ?? ''} />
      </label>
      <label>
        Observações <Ajuda k="cli_obs" />
        <textarea name="obs" rows="3" placeholder="Alergias, preferências, endereço…" defaultValue={c.obs ?? ''} />
      </label>
      {err && <p className="erro" role="alert">{err}</p>}
      <button className="btn">Salvar cliente</button>
      {c.id && n === 0 && (
        <Apagar label="Excluir cliente" onConfirm={async () => (await remove('clients', c.id)) && done()} />
      )}
      {c.id && n > 0 && <p className="mute">Este cliente tem encomendas, por isso não pode ser excluído.</p>}
    </form>
  )
}

function Clientes() {
  const [sheet, setSheet] = useState(null)
  const rows = data.clients
    .map((c) => {
      const os = data.orders.filter((o) => o.client_id === c.id)
      return { ...c, n: os.length, total: os.reduce((t, o) => t + o.valor, 0) }
    })
    .sort(porNome)
  return (
    <>
      <Top title="Clientes" action="Novo cliente" onAction={() => setSheet({})} />
      <main>
        {rows.length === 0 && <Vazio>Nenhum cliente cadastrado. Toque em Novo cliente para começar.</Vazio>}
        {rows.map((c) => {
          const tel = (c.telefone || '').replace(/\D/g, '')
          return (
            <div key={c.id} className="row cliente">
              <button className="meio-btn" onClick={() => setSheet(c)}>
                <strong>{c.nome}</strong>
                <span className="mute">
                  {c.n === 0 ? 'Sem encomendas' : `${c.n} ${c.n === 1 ? 'encomenda' : 'encomendas'}, ${brl(c.total)}`}
                </span>
              </button>
              {tel.length >= 10 && (
                <a className="link" href={`https://wa.me/55${tel}`} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              )}
            </div>
          )
        })}
      </main>
      {sheet && (
        <Sheet title={sheet.id ? 'Editar cliente' : 'Novo cliente'} onClose={() => setSheet(null)}>
          <ClientForm c={sheet} n={sheet.n ?? 0} done={() => setSheet(null)} />
        </Sheet>
      )}
    </>
  )
}

/* ---------- Receitas e custos ---------- */

function RecipeForm({ r, done }) {
  const [nome, setNome] = useState(r.nome ?? '')
  const [itens, setItens] = useState(r.id ? r.itens : [{ nome: '', custo: '' }])
  const [mao, setMao] = useState(str(r.maoobra))
  const [margem, setMargem] = useState(r.id ? str(r.margem) : '100')

  const ingredientes = itens.reduce((s, i) => s + num(i.custo), 0)
  const custo = ingredientes + num(mao)
  const preco = custo * (1 + num(margem) / 100)
  const setItem = (i, k, v) => setItens(itens.map((x, j) => (j === i ? { ...x, [k]: v } : x)))

  async function salvar(e) {
    e.preventDefault()
    const row = {
      id: r.id, nome, maoobra: num(mao), margem: num(margem),
      itens: itens.filter((i) => i.nome || i.custo),
    }
    if (await save('recipes', row)) done()
  }

  return (
    <form onSubmit={salvar} className="form">
      <label>
        Nome da receita <Ajuda k="rec_nome" />
        <input required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Bolo de cenoura com brigadeiro" />
      </label>
      <fieldset>
        <legend>Ingredientes e quanto custa cada um nesta receita <Ajuda k="rec_ing" /></legend>
        {itens.map((i, idx) => (
          <div key={idx} className="item">
            <input aria-label="Ingrediente" placeholder="Ingrediente" value={i.nome} onChange={(e) => setItem(idx, 'nome', e.target.value)} />
            <input aria-label="Custo em reais" placeholder="R$" inputMode="decimal" value={i.custo} onChange={(e) => setItem(idx, 'custo', e.target.value)} />
            <button type="button" className="link" aria-label="Remover ingrediente" onClick={() => setItens(itens.filter((_, j) => j !== idx))}>
              Remover
            </button>
          </div>
        ))}
        <button type="button" className="link" onClick={() => setItens([...itens, { nome: '', custo: '' }])}>
          Adicionar ingrediente
        </button>
      </fieldset>
      <div className="duas">
        <label>
          Seu trabalho (R$) <Ajuda k="maoobra" />
          <input inputMode="decimal" value={mao} onChange={(e) => setMao(e.target.value)} />
        </label>
        <label>
          Lucro sobre o custo (%) <Ajuda k="margem" />
          <input inputMode="decimal" value={margem} onChange={(e) => setMargem(e.target.value)} />
        </label>
      </div>
      <dl className="resumo">
        <div><dt>Ingredientes</dt><dd>{brl(ingredientes)}</dd></div>
        <div><dt>Custo total</dt><dd>{brl(custo)}</dd></div>
        <div className="destaque"><dt>Preço sugerido</dt><dd>{brl(preco)}</dd></div>
      </dl>
      <button className="btn">Salvar receita</button>
      {r.id && <Apagar label="Excluir receita" onConfirm={async () => (await remove('recipes', r.id)) && done()} />}
    </form>
  )
}

function Receitas() {
  const [sheet, setSheet] = useState(null)
  const rows = [...data.recipes].sort(porNome)
  return (
    <>
      <Top title="Receitas" action="Nova receita" onAction={() => setSheet({})} />
      <main>
        {rows.length === 0 && (
          <Vazio>Cadastre uma receita com o custo dos ingredientes e veja quanto cobrar por ela.</Vazio>
        )}
        {rows.map((r) => {
          const ing = r.itens.reduce((s, i) => s + num(i.custo), 0)
          const custo = ing + r.maoobra
          return (
            <button key={r.id} className="row receita" onClick={() => setSheet(r)}>
              <span className="meio">
                <strong>{r.nome}</strong>
                <span className="mute">Custo {brl(custo)}</span>
              </span>
              <span className="dir">
                <b>{brl(custo * (1 + r.margem / 100))}</b>
                <small>preço sugerido</small>
              </span>
            </button>
          )
        })}
      </main>
      {sheet && (
        <Sheet title={sheet.id ? 'Editar receita' : 'Nova receita'} onClose={() => setSheet(null)}>
          <RecipeForm r={sheet} done={() => setSheet(null)} />
        </Sheet>
      )}
    </>
  )
}

/* ---------- Cardápio ---------- */

const TIPOS = [
  ['tamanho', 'Tamanhos e preços'],
  ['massa', 'Massas'],
  ['recheio_tradicional', 'Recheios tradicionais'],
  ['recheio_especial', 'Recheios especiais'],
  ['adicional', 'Adicionais e extras'],
  ['item', 'Doces e itens por unidade'],
]
const PADRAO = [
  ['tamanho', 'Bolo 13 cm', '7 a 10 fatias', 85],
  ['tamanho', 'Bolo 15 cm', '10 a 15 fatias', 160],
  ['tamanho', 'Bolo 20 cm', '20 a 25 fatias', 180],
  ['tamanho', 'Bolo 25 cm', '30 a 35 fatias', 200],
  ['tamanho', 'Bolo 30 cm', '50 fatias', 250],
  ['massa', 'Baunilha'],
  ['massa', 'Chocolate'],
  ['massa', 'Red Velvet'],
  ['recheio_tradicional', 'Brigadeiro'],
  ['recheio_tradicional', 'Beijinho'],
  ['recheio_tradicional', 'Creme branco'],
  ['recheio_tradicional', 'Amendoim'],
  ['recheio_especial', 'Doce de leite'],
  ['recheio_especial', 'Doce de leite com ameixa'],
  ['recheio_especial', 'Ninho com nutella'],
  ['recheio_especial', 'Creme com morango'],
  ['recheio_especial', 'Abacaxi com coco'],
  ['adicional', 'Topo simples', '', 10],
  ['adicional', 'Adicionais de frutas', 'a partir de', 10],
  ['adicional', 'Topo de bolo 3D'],
  ['adicional', 'Embalagem bolo 13 cm'],
  ['adicional', 'Embalagem bolo 15 cm', '', 8],
  ['adicional', 'Embalagem bolo 20 cm'],
  ['adicional', 'Embalagem bolo 25 cm'],
  ['adicional', 'Embalagem bolo 30 cm'],
  ['item', 'Bolo na marmita', '', 4.5],
  ['item', 'Brownie', '', 4.5],
  ['item', 'Cupcake', '', 4],
  ['item', 'Docinho', 'R$ 150,00 o cento', 1.5],
  ['item', 'Morango da marmita', '', 20],
]

function MenuForm({ m, done }) {
  async function salvar(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const preco = f.preco.trim() === '' ? null : num(f.preco)
    if (await save('menu_items', { id: m.id, tipo: f.tipo, nome: f.nome, detalhe: f.detalhe, preco })) done()
  }
  return (
    <form onSubmit={salvar} className="form">
      <label>
        Tipo <Ajuda k="m_tipo" />
        <select name="tipo" defaultValue={m.tipo ?? 'tamanho'}>
          {TIPOS.map(([k, n]) => (
            <option key={k} value={k}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Nome <Ajuda k="m_nome" />
        <input name="nome" required defaultValue={m.nome ?? ''} />
      </label>
      <label>
        Detalhe (opcional) <Ajuda k="m_detalhe" />
        <input name="detalhe" placeholder="Ex.: 10 a 15 fatias" defaultValue={m.detalhe ?? ''} />
      </label>
      <label>
        Preço (R$) <Ajuda k="m_preco" />
        <input name="preco" inputMode="decimal" defaultValue={str(m.preco)} />
      </label>
      <p className="mute dica">Deixe o preço vazio quando o valor for combinado caso a caso.</p>
      <button className="btn">Salvar item</button>
      {m.id && <Apagar label="Excluir item" onConfirm={async () => (await remove('menu_items', m.id)) && done()} />}
    </form>
  )
}

function Cardapio() {
  const [sheet, setSheet] = useState(null)
  const itens = data.menu_items
  const carregar = (tipo, prefixo) =>
    saveMany('menu_items', PADRAO.filter((p) => (!tipo || p[0] === tipo) && (!prefixo || p[1].startsWith(prefixo))).map(([tipo, nome, detalhe = '', preco = null]) => ({ tipo, nome, detalhe, preco })))
  return (
    <>
      <Top title="Cardápio" action="Novo item" onAction={() => setSheet({})} />
      <main>
        {itens.length === 0 && (
          <>
            <Vazio>Seu cardápio está vazio. Carregue a tabela de valores da Niques Cake e ajuste os preços quando precisar.</Vazio>
            <div className="pad"><button className="btn" onClick={() => carregar()}>Carregar tabela de valores</button></div>
          </>
        )}
        {itens.length > 0 && !itens.some((i) => i.tipo === 'item') && (
          <div className="pad">
            <p className="mute">Cadastre os doces e itens vendidos por unidade (cupcake, brownie, docinhos, bolo na marmita) para usar nas encomendas.</p>
            <button className="btn" onClick={() => carregar('item')}>Carregar doces e itens por unidade</button>
          </div>
        )}
        {itens.length > 0 && !itens.some((i) => i.nome.startsWith('Embalagem')) && (
          <div className="pad">
            <p className="mute">Para as encomendas que levam embalagem, cadastre as embalagens por tamanho. A de 15 cm já vem com R$ 8,00 e as outras ela preenche quando souber o preço.</p>
            <button className="btn" onClick={() => carregar('adicional', 'Embalagem')}>Adicionar embalagens do bolo</button>
          </div>
        )}
        {TIPOS.map(([tipo, nome]) => {
          const lista = itens.filter((i) => i.tipo === tipo)
          if (tipo === 'tamanho') lista.sort((a, b) => (a.preco ?? 1e9) - (b.preco ?? 1e9))
          if (!lista.length) return null
          return (
            <section key={tipo}>
              <h2 className="grupo">{nome}</h2>
              {lista.map((i) => (
                <button key={i.id} className="row item" onClick={() => setSheet(i)}>
                  <span className="meio">
                    <strong>{i.nome}</strong>
                    {i.detalhe && <span className="mute">{i.detalhe}</span>}
                  </span>
                  <span className="dir">
                    <b>{i.preco != null ? brl(i.preco) + (tipo === 'item' ? ' un.' : '') : tipo === 'adicional' ? 'Consultar' : ''}</b>
                  </span>
                </button>
              ))}
            </section>
          )
        })}
      </main>
      {sheet && (
        <Sheet title={sheet.id ? 'Editar item' : 'Novo item'} onClose={() => setSheet(null)}>
          <MenuForm m={sheet} done={() => setSheet(null)} />
        </Sheet>
      )}
    </>
  )
}

/* ---------- Caixa ---------- */

function ExpenseForm({ g, done }) {
  async function salvar(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const row = { id: g.id, data: f.data, descricao: f.descricao, valor: num(f.valor), categoria: f.categoria }
    if (await save('expenses', row)) done()
  }
  return (
    <form onSubmit={salvar} className="form">
      <label>
        O que foi comprado <Ajuda k="g_desc" />
        <input name="descricao" required defaultValue={g.descricao ?? ''} placeholder="Chocolate, caixas, gás…" />
      </label>
      <div className="duas">
        <label>
          Valor (R$) <Ajuda k="g_valor" />
          <input name="valor" required inputMode="decimal" defaultValue={str(g.valor)} />
        </label>
        <label>
          Data <Ajuda k="g_data" />
          <input type="date" name="data" required defaultValue={g.data ?? today()} />
        </label>
      </div>
      <label>
        Tipo <Ajuda k="g_tipo" />
        <select name="categoria" defaultValue={g.categoria ?? 'Ingredientes'}>
          {CATEGORIAS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <button className="btn">Salvar gasto</button>
      {g.id && <Apagar label="Excluir gasto" onConfirm={async () => (await remove('expenses', g.id)) && done()} />}
    </form>
  )
}

function Conta() {
  function baixar() {
    const url = URL.createObjectURL(exportBlob())
    const a = document.createElement('a')
    a.href = url
    a.download = `atelie-${today()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  return (
    <section className="backup">
      <h2>Conta e dados</h2>
      <p className="mute">
        Seus dados ficam guardados na nuvem e aparecem em qualquer aparelho em que você entrar. Se quiser, baixe uma cópia.
      </p>
      <button className="btn ghost" onClick={baixar}>Baixar cópia</button>
    </section>
  )
}

function Caixa() {
  const [mes, setMes] = useState(today().slice(0, 7))
  const [sheet, setSheet] = useState(null)
  const doMes = (d) => d.startsWith(mes)
  const todos = data.orders.map(comCliente)
  const pedidos = todos.filter((o) => doMes(o.entrega))
  const gastos = data.expenses.filter((g) => doMes(g.data))

  // o sinal conta no mês em que entrou; o restante, no mês da entrega
  const entradas = []
  for (const o of todos) {
    const base = { texto: o.cliente || 'Sem cliente' }
    if (o.sinal > 0 && doMes(dataSinalDe(o))) {
      entradas.push({ ...base, k: 's' + o.id, data: dataSinalDe(o), sub: 'Sinal recebido', valor: o.sinal })
    }
    const resto = o.valor - o.sinal
    if (o.status === 'entregue' && resto > 0 && doMes(o.entrega)) {
      entradas.push({ ...base, k: 'r' + o.id, data: o.entrega, sub: o.sinal > 0 ? 'Restante da encomenda entregue' : 'Encomenda entregue', valor: resto })
    }
  }
  const saidas = gastos.map((g) => ({ k: 'g' + g.id, data: g.data, texto: g.descricao, sub: g.categoria, valor: -g.valor, g }))
  const materiais = pedidos
    .filter((o) => custoBolo(o).total > 0)
    .map((o) => ({ k: 'm' + o.id, data: o.entrega, texto: o.cliente || 'Sem cliente', sub: 'Materiais do bolo (estimado)', valor: -custoBolo(o).total }))
  const lista = [...entradas, ...saidas, ...materiais].sort((a, b) => b.data.localeCompare(a.data))

  const totalEntra = entradas.reduce((s, e) => s + e.valor, 0)
  const totalSai = gastos.reduce((s, g) => s + g.valor, 0)
  const custoBolos = r2(-materiais.reduce((t, m) => t + m.valor, 0))
  const aReceber = pedidos.filter((o) => o.status !== 'entregue').reduce((s, o) => s + (o.valor - o.sinal), 0)

  return (
    <>
      <Top title="Caixa" action="Novo gasto" onAction={() => setSheet({})} />
      <main>
        <label className="mes">
          Mês <Ajuda k="mes" />
          <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
        </label>
        <dl className="resumo">
          <div><dt>Recebido em {mesExtenso(mes)}</dt><dd>{brl(totalEntra)}</dd></div>
          <div><dt>Gastos lançados</dt><dd>{brl(totalSai)}</dd></div>
          {custoBolos > 0 && <div><dt>Materiais dos bolos (estimado)</dt><dd>{brl(custoBolos)}</dd></div>}
          <div className="destaque"><dt>Sobrou</dt><dd>{brl(totalEntra - totalSai - custoBolos)}</dd></div>
          <div><dt>Ainda a receber das encomendas do mês</dt><dd>{brl(aReceber)}</dd></div>
        </dl>
        {lista.length === 0 && <Vazio>Nada neste mês ainda. Registre um gasto ou uma encomenda para ver o movimento.</Vazio>}
        {lista.map((l) => {
          const d = partes(l.data)
          const corpo = (
            <>
              <span className="data pequena"><b>{d.dia}</b><small>{d.mes}</small></span>
              <span className="meio">
                <strong>{l.texto}</strong>
                <span className="mute">{l.sub}</span>
              </span>
              <span className={'dir ' + (l.valor < 0 ? 'sai' : 'entra')}>
                <b>{l.valor < 0 ? '−' : '+'} {brl(Math.abs(l.valor))}</b>
              </span>
            </>
          )
          return l.g ? (
            <button key={l.k} className="row mov" onClick={() => setSheet(l.g)}>{corpo}</button>
          ) : (
            <div key={l.k} className="row mov">{corpo}</div>
          )
        })}
        {custoBolos > 0 && <p className="mute dica pad">Os materiais dos bolos são uma estimativa (massa e recheios) e já descontam do "Sobrou". Se ela também lançar a compra desses ingredientes como gasto, o valor entra duas vezes.</p>}
        <Conta />
      </main>
      {sheet && (
        <Sheet title={sheet.id ? 'Editar gasto' : 'Novo gasto'} onClose={() => setSheet(null)}>
          <ExpenseForm g={sheet} done={() => setSheet(null)} />
        </Sheet>
      )}
    </>
  )
}

/* ---------- Custos: ingredientes e receitas da apostila ---------- */

const CATEG = [
  ['massa', 'Massas'],
  ['calda', 'Caldas'],
  ['recheio', 'Recheios'],
  ['cobertura', 'Cobertura'],
  ['outro', 'Outros'],
]
// [nome, unidade, quanto vem na embalagem]. Os preços ficam vazios para ela informar.
const INGREDIENTES = [
  ['Açúcar', 'g', 1000], ['Farinha de trigo', 'g', 1000], ['Ovos', 'un', 30], ['Margarina', 'g', 500],
  ['Leite integral', 'ml', 1000], ['Essência de baunilha', 'ml', 30], ['Chocolate em pó', 'g', 200],
  ['Coco ralado', 'g', 100], ['Chantilly', 'ml', 1000], ['Leite em pó', 'g', 400],
  ['Leite condensado', 'un', 1], ['Creme de leite', 'un', 1], ['Óleo', 'ml', 900], ['Vinagre', 'ml', 750],
  ['Fermento', 'g', 100], ['Limão', 'un', 1], ['Maracujá', 'un', 1], ['Morango', 'g', 300],
]
// [nome, categoria, rende, [[ingrediente, quantidade na unidade do ingrediente, medida da apostila]]]
const LC2 = [['Leite condensado', 2, '2 leite condensado'], ['Creme de leite', 2, '2 creme de leite']]
const PREPAROS = [
  ['Massa de baunilha', 'massa', '1 forma de 15 cm', [['Ovos', 3, '3 ovos'], ['Margarina', 30, '3 colheres'], ['Açúcar', 270, '1 xícara e meia'], ['Farinha de trigo', 360, '3 xícaras'], ['Leite integral', 480, '2 xícaras'], ['Essência de baunilha', 5, 'a gosto (estimado)'], ['Fermento', 10, '1 tampinha']]],
  ['Massa de chocolate', 'massa', '1 forma de 15 cm', [['Ovos', 3, '3 ovos'], ['Margarina', 30, '3 colheres'], ['Açúcar', 270, '1 xícara e meia'], ['Farinha de trigo', 360, '3 xícaras'], ['Chocolate em pó', 90, '1 xícara'], ['Leite integral', 480, '2 xícaras'], ['Fermento', 10, '1 tampinha']]],
  ['Massa red velvet', 'massa', '1 forma de 15 cm', [['Ovos', 2, '2 ovos'], ['Óleo', 125, '115 g'], ['Leite integral', 150, '150 g'], ['Vinagre', 14, '14 g'], ['Farinha de trigo', 250, '250 g'], ['Açúcar', 250, '250 g'], ['Fermento', 10, '1 tampa'], ['Chocolate em pó', 7, '7 g']]],
  ['Calda 1 (essência de baunilha)', 'calda', '1 litro', [['Essência de baunilha', 100, '100 ml']]],
  ['Calda 2 (leite condensado)', 'calda', '', [['Leite condensado', 1, 'quantidade não informada: considerei 1 lata']]],
  ['Creme branco', 'recheio', '', LC2],
  ['Brigadeiro tradicional', 'recheio', '', [...LC2, ['Chocolate em pó', 45, 'meia xícara']]],
  ['Beijinho', 'recheio', '', [...LC2, ['Coco ralado', 100, '100 g']]],
  ['Recheio de ninho', 'recheio', '', [...LC2, ['Leite em pó', 100, '1 xícara']]],
  ['Recheio 4 leites', 'recheio', '', [...LC2, ['Leite integral', 240, '1 xícara'], ['Leite em pó', 100, '1 xícara']]],
  ['Doce de leite', 'recheio', '', [['Leite condensado', 1, '1 lata']]],
  ['Mousse de limão', 'recheio', '', [['Leite condensado', 1, '1 leite condensado'], ['Creme de leite', 2, '2 creme de leite'], ['Limão', 3, '3 limões']]],
  ['Mousse de maracujá', 'recheio', '', [['Leite condensado', 1, '1 leite condensado'], ['Creme de leite', 2, '2 creme de leite'], ['Maracujá', 2, '2 maracujás']]],
  ['Cobertura de chantilly (1 litro)', 'cobertura', '1 litro', [['Chantilly', 1000, 'quantidade não informada: considerei 1 litro'], ['Leite em pó', 40, '4 colheres de sopa']]],
  ['Morangos desidratados', 'outro', '', [['Morango', 300, 'quantidade não informada: considerei 300 g'], ['Açúcar', 25, '2 a 3 colheres']]],
]

const TAMANHOS = [13, 15, 20, 25, 30]
// estimativa de mercado: ~200 ml de chantilly líquido para um bolo de 15 cm, proporcional à área da forma
const COBERTURAS = TAMANHOS.map((cm) => {
  const ml = Math.round((200 * (cm / 15) ** 2) / 10) * 10
  return [`${CHANT} ${cm} cm`, 'cobertura', `1 forma de ${cm} cm (estimativa)`, [['Chantilly', ml, 'estimativa de mercado'], ['Leite em pó', Math.round(ml * 0.04), '4 colheres por litro']]]
})
const precoUn = (i) => (i && num(i.preco_emb) > 0 && num(i.qtd_emb) > 0 ? num(i.preco_emb) / num(i.qtd_emb) : null)
function embalagem(i) {
  const q = num(i.qtd_emb)
  if (i.unidade === 'un') return `${strn(q)} un`
  const grande = q >= 1000
  return `${strn(grande ? q / 1000 : q)} ${i.unidade === 'g' ? (grande ? 'kg' : 'g') : grande ? 'L' : 'ml'}`
}
function rotuloPreco(i) {
  const pu = precoUn(i)
  if (pu == null) return 'informe o preço'
  return i.unidade === 'un' ? `${brl(pu)} a unidade` : `${brl(pu * 1000)} ${i.unidade === 'g' ? 'o kg' : 'o litro'}`
}
function custoPreparo(p) {
  let total = 0
  let faltam = 0
  for (const l of p.itens || []) {
    if (!(num(l.qtd) > 0)) continue
    const pu = precoUn(data.ingredientes.find((x) => x.id === l.ing_id))
    if (pu == null) faltam++
    else total += num(l.qtd) * pu
  }
  return { total: r2(total), faltam }
}

function IngredienteForm({ i, done }) {
  const usado = data.preparos.some((p) => (p.itens || []).some((l) => l.ing_id === i.id))
  async function salvar(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const row = {
      id: i.id, nome: f.nome, unidade: f.unidade, qtd_emb: num(f.qtd_emb) || 1,
      preco_emb: f.preco_emb.trim() === '' ? null : num(f.preco_emb),
    }
    if (await save('ingredientes', row)) done()
  }
  return (
    <form onSubmit={salvar} className="form">
      <label>
        Nome <Ajuda k="i_nome" />
        <input name="nome" required defaultValue={i.nome ?? ''} />
      </label>
      <label>
        Como é medido <Ajuda k="i_unidade" />
        <select name="unidade" defaultValue={i.unidade ?? 'g'}>
          <option value="g">Gramas (g)</option>
          <option value="ml">Mililitros (ml)</option>
          <option value="un">Unidades (un)</option>
        </select>
      </label>
      <div className="duas">
        <label>
          Quanto vem na embalagem <Ajuda k="i_qtd" />
          <input name="qtd_emb" inputMode="decimal" defaultValue={strn(i.qtd_emb)} />
        </label>
        <label>
          Preço da embalagem (R$) <Ajuda k="i_preco" />
          <input name="preco_emb" inputMode="decimal" defaultValue={strn(i.preco_emb)} />
        </label>
      </div>
      <p className="mute dica">Exemplo: açúcar, 1000 g por R$ 5,50. Para 1 kg digite 1000 em gramas.</p>
      <button className="btn">Salvar ingrediente</button>
      {i.id && !usado && <Apagar label="Excluir ingrediente" onConfirm={async () => (await remove('ingredientes', i.id)) && done()} />}
      {i.id && usado && <p className="mute">Este ingrediente é usado em receitas, por isso não pode ser excluído.</p>}
    </form>
  )
}

function PreparoForm({ p, done }) {
  const ings = [...data.ingredientes].sort(porNome)
  const [nome, setNome] = useState(p.nome ?? '')
  const [categoria, setCategoria] = useState(p.categoria ?? 'massa')
  const [rende, setRende] = useState(p.id ? p.rende ?? '' : `1 forma de ${TAMANHOS[1]} cm`)
  const opcoesRende = [...TAMANHOS.map((t) => `1 forma de ${t} cm`), ...(rende && !TAMANHOS.some((t) => rende === `1 forma de ${t} cm`) ? [rende] : [])]
  const [linhas, setLinhas] = useState(() =>
    (p.itens || []).map((l) => ({ ing_id: String(l.ing_id), qtd: strn(l.qtd), medida: l.medida || '' })),
  )
  const ingDe = (l) => data.ingredientes.find((x) => String(x.id) === l.ing_id)
  const custoLinha = (l) => {
    const pu = precoUn(ingDe(l))
    return pu == null ? null : num(l.qtd) * pu
  }
  const total = r2(linhas.reduce((t, l) => t + (custoLinha(l) ?? 0), 0))
  const faltam = linhas.filter((l) => l.ing_id && num(l.qtd) > 0 && custoLinha(l) == null).length
  const setL = (i, campo, v) => setLinhas(linhas.map((l, j) => (j === i ? { ...l, [campo]: v } : l)))

  async function salvar(e) {
    e.preventDefault()
    const itens = linhas
      .filter((l) => l.ing_id)
      .map((l) => ({ ing_id: Number(l.ing_id), qtd: num(l.qtd), medida: l.medida.trim() }))
    if (await save('preparos', { id: p.id, nome, categoria, rende, itens })) done()
  }

  return (
    <form onSubmit={salvar} className="form">
      <label>
        Nome da receita <Ajuda k="p_nome" />
        <input required value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
      <div className="duas">
        <label>
          Tipo <Ajuda k="p_tipo" />
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATEG.map(([k, n]) => (
              <option key={k} value={k}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Rendimento <Ajuda k="p_rende" />
          <select value={rende} onChange={(e) => setRende(e.target.value)}>
            <option value="">Não se aplica</option>
            {opcoesRende.map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>Ingredientes <Ajuda k="p_ing" /></legend>
        {linhas.map((l, i) => {
          const c = custoLinha(l)
          return (
            <div key={i} className="linha-item">
              <label className="mini">
                <span>Ingrediente</span>
                <select aria-label="Ingrediente" value={l.ing_id} onChange={(e) => setL(i, 'ing_id', e.target.value)}>
                  <option value="">Escolher ingrediente…</option>
                  {ings.map((x) => (
                    <option key={x.id} value={x.id}>{x.nome}</option>
                  ))}
                </select>
              </label>
              <div className="tres">
                <label className="mini">
                  <span>Quantidade{ingDe(l) ? ` (${ingDe(l).unidade})` : ''}</span>
                  <input aria-label="Quantidade" inputMode="decimal" placeholder="Ex.: 270" value={l.qtd} onChange={(e) => setL(i, 'qtd', e.target.value)} />
                </label>
                <span />
                <div className="mini">
                  <span>Custo</span>
                  <output className="sub">{c == null ? '—' : brl(c)}</output>
                </div>
              </div>
              <label className="mini">
                <span>Medida da apostila (só para lembrar)</span>
                <input aria-label="Medida da apostila" placeholder="Ex.: 3 xícaras" value={l.medida} onChange={(e) => setL(i, 'medida', e.target.value)} />
              </label>
              <button type="button" className="link" onClick={() => setLinhas(linhas.filter((_, j) => j !== i))}>Remover ingrediente</button>
            </div>
          )
        })}
        <button type="button" className="link" onClick={() => setLinhas([...linhas, { ing_id: '', qtd: '', medida: '' }])}>
          Adicionar ingrediente
        </button>
      </fieldset>
      <dl className="resumo">
        <div className="destaque"><dt>Custo da receita</dt><dd>{brl(total)}</dd></div>
      </dl>
      {faltam > 0 && <p className="erro">Faltam os preços de {faltam} {faltam === 1 ? 'ingrediente' : 'ingredientes'}. Informe em Custos, Ingredientes.</p>}
      <button className="btn">Salvar receita</button>
      {p.id && <Apagar label="Excluir receita" onConfirm={async () => (await remove('preparos', p.id)) && done()} />}
    </form>
  )
}

// guarda a última escolha neste aparelho, para não se perder ao trocar de página
function useGuardado(chave, inicial) {
  const [v, setV] = useState(() => {
    try {
      const g = localStorage.getItem('niques:' + chave)
      return g == null ? inicial : JSON.parse(g)
    } catch {
      return inicial
    }
  })
  const muda = (x) => {
    setV(x)
    try {
      localStorage.setItem('niques:' + chave, JSON.stringify(x))
    } catch {
      /* sem armazenamento: a escolha só vale até sair da página */
    }
  }
  return [v, muda]
}

function Bolos({ criarCoberturas }) {
  const massas = basesDe(['massa'])
  const recheios = basesDe(['recheio'])
  const [massa, setMassa] = useGuardado('bolo-massa', '')
  const [r1, setR1] = useGuardado('bolo-recheio1', '')
  const [r2n, setR2n] = useGuardado('bolo-recheio2', '')
  const [chant, setChant] = useGuardado('bolo-chantilly', true)
  // se a receita escolhida foi apagada ou renomeada, volta para a primeira
  const m = massas.includes(massa) ? massa : massas[0] || ''
  const temCobertura = !!custoGrupo(CHANT, ['cobertura'], 15)
  if (!massas.length) return <Vazio>Carregue as receitas da apostila na aba Receitas para ver o custo dos bolos.</Vazio>
  const rs = [r1, r2n].filter((x) => x && recheios.includes(x))
  return (
    <>
      <div className="form pad">
        <label>
          Massa <Ajuda k="b_massa" />
          <select value={m} onChange={(e) => setMassa(e.target.value)}>
            {massas.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <div className="duas">
          <label>
            Recheio <Ajuda k="b_rec" />
            <select value={recheios.includes(r1) ? r1 : ''} onChange={(e) => setR1(e.target.value)}>
              <option value="">Sem recheio</option>
              {recheios.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>
            Segundo recheio <Ajuda k="b_rec2" />
            <select value={recheios.includes(r2n) ? r2n : ''} onChange={(e) => setR2n(e.target.value)}>
              <option value="">Nenhum</option>
              {recheios.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={chant} onChange={(e) => setChant(e.target.checked)} />
          Cobertura de chantilly <Ajuda k="b_chant" />
        </label>
      </div>
      {chant && !temCobertura && (
        <div className="pad">
          <p className="mute">Falta o chantilly por tamanho. Posso criar com uma estimativa de mercado, e depois ela ajusta em Receitas.</p>
          <button className="btn" onClick={criarCoberturas}>Criar chantilly por tamanho</button>
        </div>
      )}
      {TAMANHOS.map((cm) => {
        const linhas = []
        const g = custoGrupo(m, ['massa'], cm)
        if (g) linhas.push(g)
        for (const r of rs) {
          const x = custoGrupo(r, ['recheio'], cm)
          if (x) linhas.push({ ...x, custo: r2(x.custo / rs.length) })
        }
        if (chant) {
          const x = custoGrupo(CHANT, ['cobertura'], cm)
          if (x) linhas.push({ ...x, nome: 'Chantilly' })
        }
        const total = r2(linhas.reduce((t, x) => t + x.custo, 0))
        const falta = linhas.some((x) => x.faltam > 0)
        const venda = data.menu_items.find((x) => x.tipo === 'tamanho' && x.preco > 0 && new RegExp(`\\b${cm}\\s*cm`, 'i').test(x.nome))
        return (
          <section key={cm} className="custo-bolo bolo-tam">
            <h3>Bolo {cm} cm <b>{brl(total)}</b></h3>
            {linhas.map((x, i) => (
              <p key={i}><span>{x.nome}{x.area ? ' *' : ''}</span><b>{brl(x.custo)}</b></p>
            ))}
            {venda && <p className="total"><span>Preço de venda {brl(venda.preco)}, sobra</span><b>{brl(venda.preco - total)}</b></p>}
            {falta && <p className="erro">Faltam preços de ingredientes: o custo está menor que o real.</p>}
          </section>
        )
      })}
      <p className="mute dica pad">
        * estimado pela área da forma, a partir da receita de 15 cm. Para ficar exato, crie em Receitas a receita desse tamanho (ex.: "Massa de baunilha 20 cm"), que o app passa a usar.
        Conta massa, recheio e chantilly, sem embalagem, topo, gás nem mão de obra.
      </p>
    </>
  )
}

function Custos() {
  const [aba, setAba] = useGuardado('custos-aba', 'bolos')
  const [sheet, setSheet] = useState(null)
  const bolos = aba === 'bolos'
  const receitas = aba === 'receitas'
  const ings = [...data.ingredientes].sort(porNome)
  const semPreco = ings.filter((i) => precoUn(i) == null).length
  const vazio = data.ingredientes.length === 0 && data.preparos.length === 0

  async function carregar() {
    const existentes = data.ingredientes
    const faltando = INGREDIENTES.filter(([n]) => !existentes.some((e) => e.nome === n))
    let todos = existentes
    if (faltando.length) {
      const novos = await saveMany('ingredientes', faltando.map(([nome, unidade, qtd_emb]) => ({ nome, unidade, qtd_emb })))
      if (!novos) return
      todos = [...existentes, ...novos]
    }
    const id = (n) => todos.find((x) => x.nome === n).id
    await saveMany(
      'preparos',
      PREPAROS.map(([nome, categoria, rende, ls]) => ({
        nome, categoria, rende,
        itens: ls.map(([n, qtd, medida]) => ({ ing_id: id(n), qtd, medida })),
      })),
    )
  }
  async function criarCoberturas() {
    const ing = (n) => data.ingredientes.find((x) => x.nome === n)
    if (!ing('Chantilly') || !ing('Leite em pó')) return
    const antiga = data.preparos.find((p) => p.nome === CHANT)
    if (antiga) await save('preparos', { id: antiga.id, nome: `${CHANT} (1 litro)`, rende: antiga.rende || '1 litro' })
    await saveMany(
      'preparos',
      COBERTURAS.filter(([n]) => !data.preparos.some((p) => p.nome === n)).map(([nome, categoria, rende, ls]) => ({
        nome, categoria, rende,
        itens: ls.map(([n, qtd, medida]) => ({ ing_id: ing(n).id, qtd, medida })),
      })),
    )
  }
  const salvarPreco = (i, v) => {
    const novo = v.trim() === '' ? null : num(v)
    if (novo !== (i.preco_emb == null ? null : num(i.preco_emb))) save('ingredientes', { id: i.id, preco_emb: novo })
  }

  return (
    <>
      <Top
        title="Custos"
        action={bolos ? undefined : receitas ? 'Nova receita' : 'Novo ingrediente'}
        onAction={() => setSheet({ tipo: receitas ? 'prep' : 'ing', v: {} })}
      />
      <main>
        <div className="seg" role="group" aria-label="Seção">
          <button aria-pressed={bolos} onClick={() => setAba('bolos')}>Bolos</button>
          <button aria-pressed={receitas} onClick={() => setAba('receitas')}>Receitas</button>
          <button aria-pressed={aba === 'ingredientes'} onClick={() => setAba('ingredientes')}>Ingredientes</button>
        </div>
        {vazio && (
          <>
            <Vazio>Carregue as receitas da apostila (3 massas, 2 caldas, recheios e cobertura) e depois informe o preço de cada ingrediente.</Vazio>
            <div className="pad"><button className="btn" onClick={carregar}>Carregar receitas da apostila</button></div>
          </>
        )}
        {receitas &&
          CATEG.map(([cat, nomeCat]) => {
            const lista = data.preparos.filter((p) => p.categoria === cat).sort(porNome)
            if (!lista.length) return null
            return (
              <section key={cat}>
                <h2 className="grupo">{nomeCat}</h2>
                {lista.map((p) => {
                  const { total, faltam } = custoPreparo(p)
                  return (
                    <button key={p.id} className="row item" onClick={() => setSheet({ tipo: 'prep', v: p })}>
                      <span className="meio">
                        <strong>{p.nome}</strong>
                        {p.rende && <span className="mute">Rende {p.rende}</span>}
                      </span>
                      <span className="dir">
                        <b>{brl(total)}</b>
                        {faltam > 0 && <small>faltam {faltam} preços</small>}
                      </span>
                    </button>
                  )
                })}
              </section>
            )
          })}
        {bolos && !vazio && <Bolos criarCoberturas={criarCoberturas} />}
        {aba === 'ingredientes' && ings.length > 0 && (
          <>
            <p className="mute pad">
              {semPreco > 0 ? `${semPreco} sem preço. ` : ''}Digite o preço da embalagem direto no campo, e o custo das receitas se atualiza.
            </p>
            {ings.map((i) => (
              <div key={i.id} className="row ing">
                <button className="meio-btn" onClick={() => setSheet({ tipo: 'ing', v: i })}>
                  <strong>{i.nome}</strong>
                  <span className="mute">Embalagem de {embalagem(i)}, {rotuloPreco(i)}</span>
                </button>
                <input
                  key={`${i.id}-${i.preco_emb}`}
                  className="preco-ing"
                  inputMode="decimal"
                  placeholder="R$"
                  aria-label={`Preço da embalagem de ${i.nome}`}
                  defaultValue={strn(i.preco_emb)}
                  onBlur={(e) => salvarPreco(i, e.target.value)}
                />
              </div>
            ))}
          </>
        )}
      </main>
      {sheet && (
        <Sheet
          title={sheet.tipo === 'prep' ? (sheet.v.id ? 'Editar receita' : 'Nova receita') : sheet.v.id ? 'Editar ingrediente' : 'Novo ingrediente'}
          onClose={() => setSheet(null)}
        >
          {sheet.tipo === 'prep' ? <PreparoForm p={sheet.v} done={() => setSheet(null)} /> : <IngredienteForm i={sheet.v} done={() => setSheet(null)} />}
        </Sheet>
      )}
    </>
  )
}

/* ---------- App ---------- */

const ABAS = [
  ['agenda', 'Encomendas', Agenda],
  ['clientes', 'Clientes', Clientes],
  ['cardapio', 'Cardápio', Cardapio],
  ['receitas', 'Receitas', Receitas],
  ['custos', 'Custos', Custos],
  ['caixa', 'Caixa', Caixa],
]

function Login() {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function entrar(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    setBusy(true)
    const { error } = await signIn(f.email, f.senha)
    setBusy(false)
    if (error) setErr('E-mail ou senha incorretos.')
  }
  return (
    <>
      <Top title="Entrar" />
      <main>
        <form className="form" onSubmit={entrar}>
          <label>
            E-mail
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label>
            Senha
            <input name="senha" type="password" required autoComplete="current-password" />
          </label>
          {err && <p className="erro" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        </form>
      </main>
    </>
  )
}

const Aviso = ({ children }) => (
  <>
    <Cabecalho />
    <main><p className="vazio">{children}</p></main>
  </>
)

export default function App() {
  const [aba, setAba] = useState('agenda')
  const [estado, setEstado] = useState(configured ? 'carregando' : 'sem-config')
  const [, bump] = useState(0)
  const uid = useRef(undefined)

  useEffect(() => onChange(() => bump((n) => n + 1)), [])

  useEffect(() => {
    if (!configured) return
    const { data: sub } = sb.auth.onAuthStateChange((_ev, session) => {
      const id = session?.user.id ?? null
      if (id === uid.current) return
      uid.current = id
      setTimeout(async () => {
        if (!id) {
          clear()
          return setEstado('login')
        }
        try {
          await load()
          setEstado('pronto')
        } catch {
          setEstado('erro')
        }
      }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (estado === 'sem-config') return <Aviso>Faltam as chaves do Supabase. Veja o README para configurar.</Aviso>
  if (estado === 'carregando') return <Aviso>Abrindo…</Aviso>
  if (estado === 'erro') return <Aviso>Não consegui carregar os dados. Verifique a internet e recarregue a página.</Aviso>
  if (estado === 'login') return <><Cabecalho /><Login /></>

  const Tela = ABAS.find((a) => a[0] === aba)[2]
  return (
    <>
      <Cabecalho aba={aba} setAba={setAba} />
      <Tela />
    </>
  )
}
