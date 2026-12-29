const SUPABASE_URL = "https://hndksymtlzqtbzgrvfkh.supabase.co";
const SUPABASE_KEY = "sb_publishable_F4-5yOEa-lfaK5I-arqfMg_-j9pU0N8";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let usuarioLogado = null;
let permissoesUsuario = [];
let unidadeAtualId = 1;
let dataAgenda = new Date();
let modeloAnamneseAtual = null;

const cacheSistema = {
  clientes: null,
  profissionais: null,
  servicos: null,
  formasPagamento: null,
  unidades: null
};

let assinaturaEstruturaAgenda = "";

const telasCarregadas = {
  agenda: false,
  confirmacoes: false,
  clientes: false,
  profissionais: false,
  servicos: false,
  prontuarios: false,
  pacotes: false,
  comandas: false,
  comissoes: false,
  financeiroProfissionais: false,
  configuracoes: false,
  auditoria: false
};
function invalidarTela(nome){
  if(Object.prototype.hasOwnProperty.call(telasCarregadas, nome)){
    telasCarregadas[nome] = false;
  }
}

function limparCache(nome){

  if(nome){
    cacheSistema[nome] = null;
    return;
  }

  Object.keys(cacheSistema).forEach(chave=>{
    cacheSistema[chave] = null;
  });

}
async function obterServicos(){

  if(cacheSistema.servicos){
    return cacheSistema.servicos;
  }

  const { data, error } = await supabaseClient
    .from("servicos")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  if(error){
    console.error(error);
    return [];
  }

  cacheSistema.servicos = data || [];

  return cacheSistema.servicos;
}
async function obterClientes(){

  if(cacheSistema.clientes){
    return cacheSistema.clientes;
  }

  const { data, error } = await supabaseClient
    .from("clientes")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  if(error){
    console.error(error);
    return [];
  }

  cacheSistema.clientes = data || [];

  return cacheSistema.clientes;
}

async function obterProfissionais(){

  if(cacheSistema.profissionais){
    return cacheSistema.profissionais;
  }

  const { data, error } = await supabaseClient
    .from("profissionais")
    .select("*")
    .eq("ativo", true)
    .order("ordem");

  if(error){
    console.error(error);
    return [];
  }

  cacheSistema.profissionais = data || [];

  return cacheSistema.profissionais;
}

async function obterCategorias(){

  if(cacheSistema.categorias){
    return cacheSistema.categorias;
  }

  const { data, error } = await supabaseClient
    .from("categorias_servicos")
    .select("*")
    .order("nome");

  if(error){
    console.error(error);
    return [];
  }

  cacheSistema.categorias = data || [];

  return cacheSistema.categorias;
}
async function obterFormasPagamento(){

  const { data, error } = await supabaseClient
    .from("formas_pagamento")
    .select("*")
    .eq("ativo", true)
    .order("nome", { ascending:true });

  if(error){
    console.error("Erro ao buscar formas de pagamento:", error);
    return [];
  }

  cacheSistema.formasPagamento = data || [];

  return data || [];
}
function formatarDataBR(data){
  return data.toLocaleDateString("pt-BR");
}
function formatarDataISO(data){

  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

async function registrarAuditoria(
  modulo,
  acao,
  tabela,
  registroId = null,
  valorAnterior = null,
  valorNovo = null,
  observacoes = null
){

  try{

    await supabaseClient.rpc(
      "registrar_auditoria_sistema",
      {
        p_usuario_id: usuarioLogado?.id || null,
        p_usuario_nome: usuarioLogado?.nome || usuarioLogado?.usuario || null,
        p_modulo: modulo,
        p_acao: acao,
        p_tabela: tabela,
        p_registro_id:
  registroId !== null && registroId !== undefined
    ? String(registroId)
    : null,
        p_valor_anterior: valorAnterior,
        p_valor_novo: valorNovo,
        p_observacoes: observacoes,
        p_dispositivo: navigator.userAgent
      }
    );

  }catch(erro){

    console.error(
      "Erro ao registrar auditoria:",
      erro
    );

  }

}
function dinheiro(valor){
  return `R$ ${Number(valor || 0).toFixed(2)}`;
}
function pode(chave){

  if(!usuarioLogado) return false;

  const usuario =
    (usuarioLogado.usuario || "").toLowerCase();

  const nome =
    (usuarioLogado.nome || "").toLowerCase();

  if(
    usuario === "duda" ||
    usuario === "eduarda" ||
    nome.includes("eduarda") ||
    nome.includes("duda")
  ){
    return true;
  }

  return permissoesUsuario.includes(chave);
}
async function gerarHashSenha(senha){
  const encoder = new TextEncoder();
  const data = encoder.encode(senha);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));

  return hashArray
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function fazerLogin(){

  const usuario = document.getElementById("loginUsuario").value.trim().toLowerCase();
  const senha = document.getElementById("loginSenha").value.trim();

  if(!usuario || !senha){
    alert("Digite usuário e senha.");
    return;
  }

  const senhaHash = await gerarHashSenha(senha);

  let { data, error } = await supabaseClient
    .from("usuarios_sistema")
    .select("*")
    .eq("usuario", usuario)
    .eq("senha_hash", senhaHash)
    .eq("ativo", true)
    .single();

  if(error || !data){

    const tentativaAntiga = await supabaseClient
      .from("usuarios_sistema")
      .select("*")
      .eq("usuario", usuario)
      .eq("senha", senha)
      .eq("ativo", true)
      .single();

    if(tentativaAntiga.error || !tentativaAntiga.data){
      alert("Usuário ou senha inválidos.");
      return;
    }

    data = tentativaAntiga.data;

    await supabaseClient
      .from("usuarios_sistema")
      .update({ senha_hash: senhaHash })
      .eq("id", data.id);
  }

  usuarioLogado = data;
  localStorage.setItem("usuarioLogado", JSON.stringify(data));

  await carregarPermissoesUsuario();

  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app").style.display = "flex";

  aplicarPermissoesMenu();

  iniciarSistema();
}

function sairSistema(){
  localStorage.removeItem("usuarioLogado");
  location.reload();
}

function verificarLoginSalvo(){

  const salvo = localStorage.getItem("usuarioLogado");

  if(!salvo) return;

  usuarioLogado = JSON.parse(salvo);

  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app").style.display = "flex";

  carregarPermissoesUsuario().then(()=>{
    aplicarPermissoesMenu();
    iniciarSistema();
  });
}

function aplicarPermissoes(){

  if(!usuarioLogado) return;

  const regrasMenu = [
    { texto:"Agenda", permissao:"agenda_visualizar" },
    { texto:"Clientes", permissao:"clientes_visualizar" },
    { texto:"Profissionais", permissao:"profissionais_visualizar" },
    { texto:"Serviços", permissao:"servicos_visualizar" },
    { texto:"Pacotes", permissao:"pacotes_visualizar" },
    { texto:"Comandas", permissao:"comandas_visualizar" },
    { texto:"Caixa", permissao:"caixa_visualizar" },
    { texto:"Comissões", permissao:"comissoes_visualizar" },
    { texto:"Relatórios", permissao:"rel_profissional" },
    { texto:"Configurações", permissao:"configuracoes_visualizar" },
    { texto:"Gestores", permissao:"gestores_visualizar" }
  ];

  regrasMenu.forEach((regra)=>{

    const botoes = Array.from(
      document.querySelectorAll(".sidebar nav button")
    );

    const botao = botoes.find(b =>
      b.innerText.trim() === regra.texto
    );

    if(botao && !temPermissao(regra.permissao)){
      botao.style.display = "none";
    }

    if(botao && temPermissao(regra.permissao)){
      botao.style.display = "";
    }

  });

}

function esconderBotaoMenu(texto){

  document.querySelectorAll(".sidebar nav button").forEach((botao)=>{

    if(botao.innerText.trim() === texto){
      botao.style.display = "none";
    }

  });

}

async function mostrarTela(nome){

  if(nome === "dashboard" && !pode("dashboard_visualizar")){
    alert("Você não tem permissão para visualizar o dashboard.");
    return;
  }
  if(nome === "agenda" && !pode("agenda_visualizar")){
  alert("Você não tem permissão para acessar agenda.");
  return;
}
 if(
  nome === "confirmacoes" &&
  !pode("confirmacoes_visualizar")
){
  alert("Você não tem permissão para acessar confirmações.");
  return;
}

if(nome === "clientes" && !pode("clientes_visualizar")){
  alert("Você não tem permissão para acessar clientes.");
  return;
}

if(nome === "profissionais" && !pode("profissionais_visualizar")){
  alert("Você não tem permissão para acessar profissionais.");
  return;
}

if(nome === "servicos" && !pode("servicos_visualizar")){
  alert("Você não tem permissão para acessar serviços.");
  return;
}

if(nome === "prontuarios" && !pode("prontuarios_visualizar")){
  alert("Você não tem permissão para acessar prontuários.");
  return;
}

if(nome === "pacotes" && !pode("pacotes_visualizar")){
  alert("Você não tem permissão para acessar pacotes.");
  return;
}

if(nome === "comissoes" && !pode("comissoes_visualizar")){
  alert("Você não tem permissão para acessar comissões.");
  return;
}
  if(
  nome === "financeiroProfissionais" &&
  !pode("financeiro_profissionais_visualizar")
){
  alert("Você não tem permissão para acessar o financeiro dos profissionais.");
  return;
}
if(
  nome === "produtos" &&
  !pode("produtos_visualizar")
){
  alert("Você não tem permissão para acessar produtos.");
  return;
}
  if(nome === "caixa" && !pode("caixa_visualizar")){
    alert("Você não tem permissão para acessar caixa.");
    return;
  }

  if(nome === "comandas" && !pode("comandas_visualizar")){
    alert("Você não tem permissão para acessar comandas.");
    return;
  }

  if(nome === "configuracoes" && !pode("configuracoes_visualizar")){
    alert("Você não tem permissão para acessar configurações.");
    return;
  }

  if(nome === "auditoria" && !pode("auditoria_visualizar")){
    alert("Você não tem permissão para acessar auditoria.");
    return;
  }

  if(nome === "gestores" && !pode("gestores_visualizar")){
    alert("Você não tem permissão para acessar gestores.");
    return;
  }

  if(nome === "relatorios" && !pode("relatorios_visualizar")){
    alert("Você não tem permissão para acessar relatórios.");
    return;
  }

  document.querySelectorAll(".tela").forEach((tela)=>{
    tela.classList.remove("ativa");
  });

  const tela = document.getElementById(`tela-${nome}`);

  if(tela){
    tela.classList.add("ativa");
  }

if(nome === "dashboard"){
  await carregarDashboard();
}

if(nome === "agenda" && !telasCarregadas.agenda){
  await carregarAgenda();
  telasCarregadas.agenda = true;
}

if(nome === "confirmacoes" && !telasCarregadas.confirmacoes){
  await carregarConfirmacoes();
  telasCarregadas.confirmacoes = true;
}

if(nome === "clientes" && !telasCarregadas.clientes){
  await carregarClientes();
  telasCarregadas.clientes = true;
}

if(nome === "profissionais" && !telasCarregadas.profissionais){
  await carregarProfissionais();
  telasCarregadas.profissionais = true;
}

if(nome === "servicos" && !telasCarregadas.servicos){
  await carregarServicos();
  telasCarregadas.servicos = true;
}

if(nome === "prontuarios" && !telasCarregadas.prontuarios){
  await carregarProntuarios();
  telasCarregadas.prontuarios = true;
}

if(nome === "pacotes" && !telasCarregadas.pacotes){
  await carregarPacotes();
  telasCarregadas.pacotes = true;
}

if(nome === "comandas" && !telasCarregadas.comandas){
  await carregarComandas();
  telasCarregadas.comandas = true;
}

if(nome === "caixa"){
  await abrirAbaFinanceiro("caixa");
}

if(nome === "comissoes" && !telasCarregadas.comissoes){
  await carregarComissoes();
  telasCarregadas.comissoes = true;
}

if(
  nome === "financeiroProfissionais" &&
  !telasCarregadas.financeiroProfissionais
){
  await carregarFinanceiroProfissionais();
  telasCarregadas.financeiroProfissionais = true;
}

if(nome === "configuracoes" && !telasCarregadas.configuracoes){
  await carregarConfiguracoes();
  telasCarregadas.configuracoes = true;
}

if(nome === "gestores"){
  await carregarGestores();
}

if(nome === "auditoria" && !telasCarregadas.auditoria){
  await carregarAuditoria();
  telasCarregadas.auditoria = true;
}

if(nome === "relatorios"){
  document.getElementById("areaRelatorios").innerHTML = "";
}

} // FECHA mostrarTela

function abrirModal(html){

  const modal = document.getElementById("modal");
  const conteudo = document.getElementById("modalConteudo");

  conteudo.innerHTML = html;
  modal.style.display = "flex";
}

function fecharModal(){

  document.getElementById("modal").style.display = "none";
  document.getElementById("modalConteudo").innerHTML = "";
}

let politicasSistema = {};

async function carregarPoliticasSistema(){

  const { data, error } = await supabaseClient
    .from("politicas_sistema")
    .select("*")
    .eq("ativo", true);

  if(error){
    console.error("Erro ao carregar políticas:", error);
    politicasSistema = {};
    return;
  }

  politicasSistema = {};

  (data || []).forEach(p => {
    const chaveCompleta = `${p.modulo}.${p.chave}`;

    if(p.tipo === "boolean"){
      politicasSistema[chaveCompleta] = p.valor_boolean;
    }

    if(p.tipo === "numero"){
      politicasSistema[chaveCompleta] = Number(p.valor_numero || 0);
    }

    if(p.tipo === "texto"){
      politicasSistema[chaveCompleta] = p.valor_texto || "";
    }
  });
}

function politica(chave, valorPadrao = false){
  if(Object.prototype.hasOwnProperty.call(politicasSistema, chave)){
    return politicasSistema[chave];
  }

  return valorPadrao;
}

function politica(chave, valorPadrao = false){
  if(Object.prototype.hasOwnProperty.call(politicasSistema, chave)){
    return politicasSistema[chave];
  }

  return valorPadrao;
}
async function iniciarSistema(){

  await carregarPoliticasSistema();

  atualizarTextoDataAgenda();

  await mostrarTela("dashboard");

  carregarResumoAlertasAgenda();
}

function voltarDia(){
  dataAgenda.setDate(dataAgenda.getDate() - 1);
  atualizarTextoDataAgenda();
  carregarAgenda();
}

function avancarDia(){
  dataAgenda.setDate(dataAgenda.getDate() + 1);
  atualizarTextoDataAgenda();
  carregarAgenda();
}

function irHoje(){
  dataAgenda = new Date();
  atualizarTextoDataAgenda();
  carregarAgenda();
}

function atualizarTextoDataAgenda(){

  const campo = document.getElementById("dataAgendaTexto");

  if(campo){

    const diasSemana = [
      "domingo",
      "segunda-feira",
      "terça-feira",
      "quarta-feira",
      "quinta-feira",
      "sexta-feira",
      "sábado"
    ];

    campo.innerText =
      `${formatarDataBR(dataAgenda)} • ${diasSemana[dataAgenda.getDay()]}`;
  }

  const calendario = document.getElementById("calendarioAgenda");

  if(calendario){
    calendario.value = formatarDataISO(dataAgenda);
  }
}
function validarCpfCliente(cpf){

  const numeros =
    String(cpf || "")
      .replace(/\D/g, "");


  if(!numeros){
    return true;
  }


  if(
    numeros.length !== 11 ||
    /^(\d)\1{10}$/.test(numeros)
  ){
    return false;
  }


  let soma = 0;

  for(let i = 0; i < 9; i++){

    soma +=
      Number(numeros[i]) *
      (10 - i);

  }


  let digito =
    11 - (soma % 11);

  if(digito >= 10){
    digito = 0;
  }


  if(
    digito !==
    Number(numeros[9])
  ){
    return false;
  }


  soma = 0;

  for(let i = 0; i < 10; i++){

    soma +=
      Number(numeros[i]) *
      (11 - i);

  }


  digito =
    11 - (soma % 11);

  if(digito >= 10){
    digito = 0;
  }


  return (
    digito ===
    Number(numeros[10])
  );

}
async function salvarCliente(){

  const id = document.getElementById("clienteId").value;

  if(!id && !pode("clientes_criar")){
    alert("Você não tem permissão para criar clientes.");
    return;
  }

  if(id && !pode("clientes_editar")){
    alert("Você não tem permissão para editar clientes.");
    return;
  }

  let clienteAntes = null;

  if(id){
    const antesResp = await supabaseClient
      .from("clientes")
      .select("*")
      .eq("id", id)
      .single();

    clienteAntes = antesResp.data || null;
  }

const comoConheceu =
  document.getElementById(
    "clienteComoConheceu"
  )?.value || "";


const cpf =
  String(
    document.getElementById(
      "clienteCpf"
    )?.value || ""
  )
    .replace(/\D/g, "");


const cep =
  String(
    document.getElementById(
      "clienteCep"
    )?.value || ""
  )
    .replace(/\D/g, "");


const dados = {

  unidade_id:
    unidadeAtualId,

  nome:
    document
      .getElementById("clienteNome")
      .value
      .trim(),

  telefone:
    document
      .getElementById("clienteTelefone")
      .value
      .trim(),

  cpf:
    cpf || null,

  aniversario:
    document
      .getElementById("clienteAniversario")
      .value || null,

  cep:
    cep || null,

  logradouro:
    document
      .getElementById("clienteLogradouro")
      .value
      .trim(),

  numero:
    document
      .getElementById("clienteNumero")
      .value
      .trim(),

  complemento:
    document
      .getElementById("clienteComplemento")
      .value
      .trim(),

  bairro:
    document
      .getElementById("clienteBairro")
      .value
      .trim(),

  cidade:
    document
      .getElementById("clienteCidade")
      .value
      .trim(),

  estado:
    document
      .getElementById("clienteEstado")
      .value
      .trim()
      .toUpperCase(),

  como_conheceu:
    comoConheceu || null,

  indicacao_cliente_id:
    comoConheceu === "INDICACAO"
      ? Number(
          document.getElementById(
            "clienteIndicacaoId"
          )?.value || 0
        ) || null
      : null,

  origem_outro:
    comoConheceu === "OUTRO"
      ? document
          .getElementById(
            "clienteOrigemOutro"
          )
          .value
          .trim() || null
      : null,

  observacoes:
    document
      .getElementById("clienteObservacoes")
      .value
      .trim(),

  vip:
    document
      .getElementById("clienteVip")
      .checked,

  ativo:
    true

};

  if(!dados.nome){
    alert("Digite o nome da cliente.");
    return;
  }
  if(
  dados.cpf &&
  !validarCpfCliente(dados.cpf)
){
  alert("Informe um CPF válido.");
  return;
}


if(
  !id &&
  !dados.como_conheceu
){
  alert(
    "Informe como a cliente conheceu o salão."
  );
  return;
}


if(
  dados.como_conheceu ===
    "INDICACAO" &&
  !dados.indicacao_cliente_id
){
  alert(
    "Selecione quem indicou a cliente."
  );
  return;
}


if(
  dados.como_conheceu ===
    "OUTRO" &&
  !dados.origem_outro
){
  alert(
    "Informe como a cliente conheceu o salão."
  );
  return;
}

  let resposta;

  if(id){

    resposta = await supabaseClient
      .from("clientes")
      .update(dados)
      .eq("id", id);

  }else{

    resposta = await supabaseClient
      .from("clientes")
      .insert([dados])
      .select()
      .single();

  }

if(resposta.error){

  console.error(
    "Erro ao salvar cliente:",
    resposta.error
  );


  const erroDuplicado =
    resposta.error.code === "23505";


  if(erroDuplicado){

    alert(
      "Já existe uma cliente cadastrada com este CPF nesta unidade."
    );

  }else{

    alert(
      "Erro ao salvar cliente: " +
      resposta.error.message
    );

  }

  return;
}

limparCache("clientes");

const clienteIdSalvo =
  id || resposta.data?.id || null;

await registrarHistoricoOperacao(
  id ? "edicao_cliente" : "criacao_cliente",
  String(clienteIdSalvo || ""),
  id ? "Cliente alterada" : "Nova cliente criada",
  {
    cliente_id: clienteIdSalvo,
    antes: clienteAntes,
    depois: dados
  }
);

await registrarAuditoria(
  "CLIENTES",
  id ? "EDIÇÃO" : "CRIAÇÃO",
  "clientes",
  clienteIdSalvo,
  clienteAntes,
  dados,
  id
    ? "Cadastro da cliente alterado"
    : "Nova cliente cadastrada"
);

fecharModal();
carregarClientes();
carregarAgenda();

alert("Cliente salvo com sucesso.");
}
async function alterarStatusCliente(
  clienteId,
  novoStatus
){

  const acao =
    novoStatus
      ? "ativar"
      : "desativar";


  const confirmado =
    confirm(
      `Deseja realmente ${acao} esta cliente?`
    );


  if(!confirmado){
    return;
  }


  const { error } =
    await supabaseClient
      .from("clientes")
      .update({
        ativo:
          novoStatus
      })
      .eq("id", clienteId);


  if(error){

    console.error(
      "Erro ao alterar cliente:",
      error
    );

    alert(
      error.message ||
      "Não foi possível alterar a cliente."
    );

    return;
  }


  limparCache("clientes");

  await carregarClientes();


  alert(
    novoStatus
      ? "Cliente ativada com sucesso."
      : "Cliente desativada com sucesso."
  );

}
function abrirAbaClientes(
  tipo = "ativos"
){

  window.clientesAbaAtual =
    tipo;

  carregarClientes();

}
async function carregarClientes(pagina = 0){

  const lista = document.getElementById("listaClientes");
  if(!lista) return;

  const requisicao =
    (window.clientesRequisicaoAtual || 0) + 1;

  window.clientesRequisicaoAtual = requisicao;

  // Aguarda uma pequena pausa na digitação.
  await new Promise(resolve => setTimeout(resolve, 250));

  if(requisicao !== window.clientesRequisicaoAtual) return;

  const porPagina = 50;
  pagina = Math.max(0, Number(pagina) || 0);

  const ativo = window.clientesAbaAtual !== "desativados";

  const busca = (
    document.getElementById("buscaCliente")?.value || ""
  ).trim();

  // Remove caracteres especiais da expressão de busca.
  const termo = busca
    .replace(/[%_\\(),."']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const escapar = valor => String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const abas = `
    <div style="
      display:flex;
      gap:10px;
      margin-bottom:20px;
      flex-wrap:wrap;
    ">
      <button
        type="button"
        class="${ativo ? "principal" : ""}"
        onclick="abrirAbaClientes('ativos')"
      >
        Clientes ativos
      </button>

      <button
        type="button"
        class="${ativo ? "" : "principal"}"
        onclick="abrirAbaClientes('desativados')"
      >
        Clientes desativados
      </button>
    </div>
  `;

  lista.innerHTML = abas + `
    <div class="card">Carregando clientes...</div>
  `;

  try{

    let consulta = supabaseClient
      .from("clientes")
      .select("id, nome, telefone, observacoes, vip, ativo")
      .eq("ativo", ativo)
      .order("nome")
      .order("id");

    if(termo){
      consulta = consulta.or(
        `nome.ilike.%${termo}%,telefone.ilike.%${termo}%`
      );
    }

    // Busca um registro extra para saber se há próxima página.
    const inicio = pagina * porPagina;

    const { data, error } = await consulta.range(
      inicio,
      inicio + porPagina
    );

    // Ignora respostas de pesquisas anteriores.
    if(requisicao !== window.clientesRequisicaoAtual) return;

    if(error) throw error;

    const temProxima = (data || []).length > porPagina;
    const clientes = (data || []).slice(0, porPagina);

    const cartoes = clientes.map(cliente => `
      <div class="card">
        <h3>
          ${cliente.vip ? "⭐ " : ""}
          ${escapar(cliente.nome)}
        </h3>

        <p>
          ${escapar(cliente.telefone || "Sem telefone")}
        </p>

        <small>${escapar(cliente.observacoes)}</small>

        <br><br>

        <button
          class="principal"
          onclick="abrirModalCliente(${Number(cliente.id)})"
        >
          Editar
        </button>

        <button
          onclick="abrirHistoricoCliente(${Number(cliente.id)})"
        >
          Histórico
        </button>

        <button
          onclick="abrirVendaCreditoCliente(${Number(cliente.id)})"
        >
          Vender crédito
        </button>

        <button
          type="button"
          onclick="alterarStatusCliente(
            ${Number(cliente.id)},
            ${!cliente.ativo}
          )"
        >
          ${cliente.ativo ? "Desativar" : "Ativar"}
        </button>
      </div>
    `).join("");

    const navegacao = `
      <div style="
        display:flex;
        align-items:center;
        gap:12px;
        margin:20px 0;
        flex-wrap:wrap;
      ">
        <button
          type="button"
          ${pagina === 0 ? "disabled" : ""}
          onclick="carregarClientes(${pagina - 1})"
        >
          Anterior
        </button>

        <span>Página ${pagina + 1}</span>

        <button
          type="button"
          ${temProxima ? "" : "disabled"}
          onclick="carregarClientes(${pagina + 1})"
        >
          Próxima
        </button>
      </div>
    `;

    lista.innerHTML = abas
      + (cartoes || `
          <div class="card">Nenhum cliente encontrado.</div>
        `)
      + navegacao;

  }catch(error){

    if(requisicao !== window.clientesRequisicaoAtual) return;

    console.error("Erro ao carregar clientes:", error);

    lista.innerHTML = abas + `
      <div class="card">
        Não foi possível carregar os clientes.
        <button type="button" onclick="carregarClientes()">
          Tentar novamente
        </button>
      </div>
    `;
  }
}
async function abrirVendaCreditoCliente(clienteId){

  const clienteResp = await supabaseClient
    .from("clientes")
    .select("id,nome")
    .eq("id", clienteId)
    .single();

  if(clienteResp.error || !clienteResp.data){
    alert("Cliente não encontrada.");
    return;
  }

  const formas = await obterFormasPagamento();

  const cliente = clienteResp.data;

  abrirModal(`

    <h2>Vender crédito</h2>

    <p>
      <strong>${cliente.nome}</strong>
    </p>

    <label>Valor do crédito</label>
    <input
      id="creditoClienteValor"
      type="number"
      min="0"
      step="0.01"
      placeholder="0,00"
    >

    <label>Formas de pagamento</label>

    <div id="areaPagamentosCreditoCliente">

      <div class="linha-pagamento-credito">

        <select class="creditoFormaPagamento">
          <option value="">Forma</option>

          ${formas.map(f => `
            <option
              value="${f.id}"
              data-nome="${f.nome}"
            >
              ${f.nome}
            </option>
          `).join("")}

        </select>

        <input
          class="creditoValorPagamento"
          type="number"
          min="0"
          step="0.01"
          placeholder="Valor"
        >

      </div>

    </div>

    <button
      type="button"
      onclick="adicionarLinhaPagamentoCreditoCliente()"
    >
      + Adicionar forma de pagamento
    </button>

    <label>Observação</label>
    <textarea
      id="creditoClienteObservacao"
      placeholder="Opcional"
    ></textarea>

    <div style="
      display:flex;
      justify-content:flex-end;
      gap:10px;
      margin-top:20px;
    ">

      <button onclick="fecharModal()">
        Cancelar
      </button>

      <button
        class="principal"
        onclick="salvarVendaCreditoCliente(${cliente.id})"
      >
        Confirmar venda
      </button>

    </div>

  `);
}
function adicionarLinhaPagamentoCreditoCliente(){

  const area =
    document.getElementById(
      "areaPagamentosCreditoCliente"
    );

  if(!area) return;

  const primeira =
    area.querySelector(
      ".linha-pagamento-credito"
    );

  if(!primeira) return;

  const nova =
    primeira.cloneNode(true);

  nova.querySelector(
    ".creditoFormaPagamento"
  ).value = "";

  nova.querySelector(
    ".creditoValorPagamento"
  ).value = "";

  area.appendChild(nova);
}
async function salvarVendaCreditoCliente(clienteId){

  const valorCredito =
    Number(
      document.getElementById("creditoClienteValor")
        ?.value || 0
    );

  const observacao =
    document.getElementById("creditoClienteObservacao")
      ?.value
      ?.trim() || "";

  if(valorCredito <= 0){
    alert("Informe o valor do crédito.");
    return;
  }

  const pagamentos = Array.from(
    document.querySelectorAll(".linha-pagamento-credito")
  )
    .map(linha => {

      const select =
        linha.querySelector(".creditoFormaPagamento");

      const input =
        linha.querySelector(".creditoValorPagamento");

      return {
        formaPagamentoId:
          Number(select?.value || 0),

        formaNome:
          select?.selectedOptions?.[0]?.dataset?.nome || "",

        valor:
          Number(input?.value || 0)
      };

    })
    .filter(
      pagamento =>
        pagamento.formaPagamentoId &&
        pagamento.valor > 0
    );

  if(pagamentos.length === 0){
    alert("Informe pelo menos uma forma de pagamento.");
    return;
  }

  const totalPagamentos =
    pagamentos.reduce(
      (total, pagamento) =>
        total + Number(pagamento.valor || 0),
      0
    );

  if(
    Number(totalPagamentos.toFixed(2)) !==
    Number(valorCredito.toFixed(2))
  ){
    alert(
      "A soma das formas de pagamento precisa ser igual ao valor do crédito."
    );
    return;
  }

  // NÃO PERMITE COMPRAR CRÉDITO USANDO CRÉDITO
  const usandoCredito =
    pagamentos.some(
      pagamento =>
        pagamento.formaNome === "Crédito da Cliente"
    );

  if(usandoCredito){
    alert(
      "Não é possível comprar crédito utilizando Crédito da Cliente."
    );
    return;
  }

  const caixa = await buscarCaixaAberto();

  if(!caixa){
    alert(
      "Não existe caixa aberto. Abra o caixa antes de vender crédito."
    );
    return;
  }
  // CRIA COMANDA DA VENDA DO CRÉDITO
  const comandaResp =
    await supabaseClient
      .from("comandas")
      .insert([{
        unidade_id: unidadeAtualId,
        cliente_id: clienteId,
        data: formatarDataISO(new Date()),
        subtotal: valorCredito,
        desconto: 0,
        total: valorCredito,
        status: "Fechada",
        forma_origem: "credito",
        cancelada: false
      }])
      .select()
      .single();

  if(comandaResp.error){
    alert(
      "Erro ao criar comanda do crédito: " +
      comandaResp.error.message
    );
    return;
  }

  const comanda =
    comandaResp.data;
  // BUSCA CARTEIRA ATUAL DA CLIENTE
  const carteiraResp =
    await supabaseClient
      .from("carteira_clientes")
      .select("*")
      .eq("cliente_id", clienteId)
      .eq("tipo", "CREDITO")
      .maybeSingle();

  if(carteiraResp.error){
    alert(
      "Erro ao consultar crédito da cliente: " +
      carteiraResp.error.message
    );
    return;
  }

  let carteiraId = null;

  const saldoAnterior =
    Number(carteiraResp.data?.saldo || 0);

  const novoSaldo =
    saldoAnterior + valorCredito;

  // ATUALIZA OU CRIA A CARTEIRA
  if(carteiraResp.data){

    carteiraId =
      carteiraResp.data.id;

    const atualizacao =
      await supabaseClient
        .from("carteira_clientes")
        .update({
          saldo: novoSaldo,
          atualizado_em: new Date().toISOString(),
          ativo: true
        })
        .eq("id", carteiraId);

    if(atualizacao.error){
      alert(
        "Erro ao atualizar saldo: " +
        atualizacao.error.message
      );
      return;
    }

  }else{

    const criacao =
      await supabaseClient
        .from("carteira_clientes")
        .insert([{
          unidade_id: unidadeAtualId,
          cliente_id: clienteId,
          tipo: "CREDITO",
          saldo: valorCredito,
          observacao:
            observacao || "Compra de crédito",
          ativo: true
        }])
        .select()
        .single();

    if(criacao.error){
      alert(
        "Erro ao criar crédito: " +
        criacao.error.message
      );
      return;
    }

    carteiraId =
      criacao.data.id;
  }

  // HISTÓRICO DA CARTEIRA
  const movimentacaoResp =
    await supabaseClient
      .from("carteira_movimentacoes")
      .insert([{
        carteira_id: carteiraId,
        cliente_id: clienteId,
        tipo: "ENTRADA",
        origem: "COMPRA",
        origem_id: null,
        valor: valorCredito,
        data: new Date().toISOString(),
        observacao:
          observacao || "Compra de crédito",
        usuario_id:
          usuarioLogado?.id || null
      }]);

  if(movimentacaoResp.error){
    alert(
      "Erro ao registrar movimentação do crédito: " +
      movimentacaoResp.error.message
    );
    return;
  }
  
  // REGISTRA AS FORMAS DE PAGAMENTO NA COMANDA
  const pagamentosComanda =
    pagamentos.map(pagamento => ({
      comanda_id: comanda.id,
      forma_pagamento_id: pagamento.formaPagamentoId,
      valor: pagamento.valor,
      data: formatarDataISO(new Date())
    }));

  const pagamentosResp =
    await supabaseClient
      .from("pagamentos")
      .insert(pagamentosComanda);

  if(pagamentosResp.error){
    alert(
      "Erro ao registrar pagamentos da comanda: " +
      pagamentosResp.error.message
    );
    return;
  }
  // GERA A RECEITA EM CADA FORMA DE PAGAMENTO
  const lancamentos =
    pagamentos.map(pagamento => ({
      unidade_id: unidadeAtualId,
      tipo: "CREDITO",
      origem: "CARTEIRA",
      origem_id: carteiraId,
      cliente_id: clienteId,
      forma_pagamento_id:
        pagamento.formaPagamentoId,
      valor:
        pagamento.valor,
      data: new Date().toISOString(),
      usuario_id:
        usuarioLogado?.id || null,
      status: "ATIVO",
      observacao:
        observacao || "Venda de crédito para cliente"
    }));

  const financeiroResp =
    await supabaseClient
      .from("financeiro_lancamentos")
      .insert(lancamentos);

  if(financeiroResp.error){
    alert(
      "Erro ao registrar receita: " +
      financeiroResp.error.message
    );
    return;
  }

  // REGISTRA CADA FORMA NO CAIXA
  for(const pagamento of pagamentos){

    await registrarEntradaCaixa(
      comanda.id,
      pagamento.formaPagamentoId,
      pagamento.valor
    );

  }

  // HISTÓRICO / AUDITORIA
  await registrarHistoricoOperacao(
    "venda_credito_cliente",
    String(clienteId),
    "Crédito vendido para cliente",
    {
      cliente_id: clienteId,
      carteira_id: carteiraId,
      saldo_anterior: saldoAnterior,
      valor_vendido: valorCredito,
      novo_saldo: novoSaldo,

      pagamentos:
        pagamentos.map(p => ({
          forma_pagamento_id:
            p.formaPagamentoId,
          forma:
            p.formaNome,
          valor:
            p.valor
        })),

      observacao
    }
  );

  fecharModal();

  carregarClientes();
  carregarCaixas();

  alert(
    `Crédito vendido com sucesso. Saldo atual: ${dinheiro(novoSaldo)}`
  );
}
async function carregarProfissionais(){

  const lista = document.getElementById("listaProfissionais");

  if(!lista) return;

  lista.innerHTML = "";

  const { data, error } = await supabaseClient
    .from("profissionais")
    .select("*")
    .eq("ativo", true)
    .order("ordem");

  if(error){
    lista.innerHTML = "<div class='card'>Erro ao carregar profissionais.</div>";
    return;
  }

  if(!data || data.length === 0){
    lista.innerHTML = "<div class='card'>Nenhum profissional cadastrado.</div>";
    return;
  }

  data.forEach((profissional)=>{

    lista.innerHTML += `
      <div class="card">
        <h3>${profissional.nome}</h3>
        <p>${profissional.especialidade || ""}</p>
        <small>${profissional.telefone || ""}</small>

        <br><br>

        ${pode("profissionais_editar") ? `
          <button class="principal" onclick="abrirModalProfissional(${profissional.id})">
            Editar
          </button>
        ` : ""}
        ${pode("profissionais_excluir") ? `
  <button
    type="button"
    onclick="desativarProfissional(${profissional.id})"
    style="color:#b42318;"
  >
    Desativar
  </button>
` : ""}
      </div>
    `;

  });

}
async function desativarProfissional(profissionalId){

  if(!pode("profissionais_excluir")){
    alert(
      "Você não tem permissão para desativar profissionais."
    );
    return;
  }

  const confirmado = confirm(
    "Deseja realmente desativar este profissional? Os registros e atendimentos antigos serão preservados."
  );

  if(!confirmado){
    return;
  }

  const { error } = await supabaseClient
    .from("profissionais")
    .update({
      ativo: false
    })
    .eq("id", profissionalId)
    .eq("unidade_id", unidadeAtualId);

  if(error){

    console.error(
      "Erro ao desativar profissional:",
      error
    );

    alert(
      "Não foi possível desativar: " +
      error.message
    );

    return;
  }

  limparCache("profissionais");

  await carregarProfissionais();

  if(typeof carregarAgenda === "function"){
    carregarAgenda();
  }

  alert("Profissional desativado com sucesso.");
}
async function abrirModalProfissional(id = null){

  if(!id && !pode("profissionais_criar")){
    alert("Você não tem permissão para criar profissionais.");
    return;
  }

  if(id && !pode("profissionais_editar")){
    alert("Você não tem permissão para editar profissionais.");
    return;
  }

  let profissional = null;

  if(id){
    const resposta = await supabaseClient
      .from("profissionais")
      .select("*")
      .eq("id", id)
      .single();

    profissional = resposta.data;
  }

  const usaPadrao = profissional?.usa_comissao_padrao !== false;

  abrirModal(`
    <h2>${id ? "Editar profissional" : "Novo profissional"}</h2>

    <input
      id="profissionalId"
      type="hidden"
      value="${profissional?.id || ""}"
    >

    <label>Nome</label>
    <input
      id="profissionalNome"
      value="${profissional?.nome || ""}"
      placeholder="Nome"
    >

    <label>Telefone</label>
    <input
      id="profissionalTelefone"
      value="${profissional?.telefone || ""}"
      placeholder="Telefone"
    >

    <label>Especialidade</label>
    <input
      id="profissionalEspecialidade"
      value="${profissional?.especialidade || ""}"
      placeholder="Especialidade"
    >

    <label>Ordem na agenda</label>
    <input
      id="profissionalOrdem"
      type="number"
      value="${profissional?.ordem || 0}"
      placeholder="Ordem"
    >

    <div class="card" style="margin-top:18px;">

      <h3>Configuração de comissão</h3>

      <label style="display:flex;gap:10px;align-items:center;">
        <input
          id="profissionalUsaComissaoPadrao"
          type="checkbox"
          ${usaPadrao ? "checked" : ""}
          onchange="selecionarTipoComissaoProfissional('padrao')"
          style="width:auto;height:auto;"
        >

        Utilizar comissão padrão dos serviços
      </label>

      <label style="display:flex;gap:10px;align-items:center;">
        <input
          id="profissionalUsaComissaoPersonalizada"
          type="checkbox"
          ${!usaPadrao ? "checked" : ""}
          onchange="selecionarTipoComissaoProfissional('personalizada')"
          style="width:auto;height:auto;"
        >

        Comissão personalizada
      </label>

    </div>

   <div id="areaComissaoPersonalizada"></div>

<div class="card" style="margin-top:18px;">

  <h3>Configuração de pagamento</h3>

  <label>Tipo de pagamento</label>

  <select id="profissionalTipoPagamento">
    <option value="semanal"
      ${profissional?.tipo_pagamento=="semanal"?"selected":""}>
      Semanal
    </option>

    <option value="quinzenal"
      ${profissional?.tipo_pagamento=="quinzenal"?"selected":""}>
      Quinzenal
    </option>

    <option value="mensal"
      ${profissional?.tipo_pagamento=="mensal"?"selected":""}>
      Mensal
    </option>
  </select>

  <label>Dia do fechamento</label>

  <input
    id="profissionalDiaFechamento"
    type="number"
    min="1"
    max="31"
    value="${profissional?.dia_fechamento ?? 5}"
  >

  <label>Dias para pagamento</label>

  <input
    id="profissionalDiasPagamento"
    type="number"
    min="0"
    value="${profissional?.dias_para_pagamento ?? 0}"
  >

  <label style="display:flex;gap:10px;align-items:center;margin-top:12px;">

    <input
      id="profissionalPermiteVale"
      type="checkbox"
      style="width:auto;height:auto;"
      ${profissional?.permite_vale!==false?"checked":""}
    >

    Permitir vales
  </label>

  <label>Limite de vale</label>

  <input
    id="profissionalLimiteVale"
    type="number"
    step="0.01"
    value="${profissional?.limite_vale ?? 0}"
  >

  <label>Observações</label>

  <textarea
    id="profissionalObsPagamento"
    rows="3"
  >${profissional?.observacoes_pagamento || ""}</textarea>

</div>

<button
      class="principal"
      onclick="salvarProfissional()"
    >
      Salvar
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);

  if(!usaPadrao){
    await carregarComissoesPersonalizadasProfissional(
      profissional?.id || null
    );
  }
}

async function selecionarTipoComissaoProfissional(tipo){

  const checkboxPadrao =
    document.getElementById("profissionalUsaComissaoPadrao");

  const checkboxPersonalizada =
    document.getElementById("profissionalUsaComissaoPersonalizada");

  const area =
    document.getElementById("areaComissaoPersonalizada");

  if(!checkboxPadrao || !checkboxPersonalizada || !area) return;

  if(tipo === "padrao"){
    checkboxPadrao.checked = true;
    checkboxPersonalizada.checked = false;
    area.innerHTML = "";
    return;
  }

  checkboxPadrao.checked = false;
  checkboxPersonalizada.checked = true;

  const profissionalId = Number(
    document.getElementById("profissionalId")?.value || 0
  );

  await carregarComissoesPersonalizadasProfissional(
    profissionalId || null
  );
}
async function carregarComissoesPersonalizadasProfissional(profissionalId = null){

  const area =
    document.getElementById("areaComissaoPersonalizada");

  if(!area) return;

  area.innerHTML = "Carregando serviços...";

  const [servicosResp, categoriasResp, regrasResp] = await Promise.all([
    supabaseClient
      .from("servicos")
      .select("id, nome, categoria_id, comissao_padrao")
      .eq("ativo", true)
      .order("nome"),

    supabaseClient
      .from("categorias_servicos")
      .select("id, nome")
      .order("nome"),

    profissionalId
      ? supabaseClient
          .from("comissoes_regras")
          .select("servico_id, percentual")
          .eq("profissional_id", profissionalId)
      : Promise.resolve({ data: [], error: null })
  ]);

  if(servicosResp.error){
    console.error(servicosResp.error);
    area.innerHTML = "Erro ao carregar serviços.";
    return;
  }

  if(categoriasResp.error){
    console.error(categoriasResp.error);
    area.innerHTML = "Erro ao carregar categorias.";
    return;
  }

  const servicos = servicosResp.data || [];
  const categorias = categoriasResp.data || [];
  const regras = regrasResp.data || [];

  const nomeCategoria = {};

  categorias.forEach(categoria => {
    nomeCategoria[categoria.id] = categoria.nome;
  });

  const grupos = {};

  servicos.forEach(servico => {

    const categoria =
      nomeCategoria[servico.categoria_id] || "Sem categoria";

    if(!grupos[categoria]){
      grupos[categoria] = [];
    }

    grupos[categoria].push(servico);
  });

  area.innerHTML = `
    <div class="card" style="margin-top:15px;">

      <h3>Comissões personalizadas</h3>

      <small>
        Preencha somente os serviços com comissão diferente.
        Campos vazios continuarão usando a comissão padrão.
      </small>

      ${Object.keys(grupos).map(categoria => `

        <div style="margin-top:22px;">

          <h3 style="border-bottom:1px solid #ddd;padding-bottom:8px;">
            ${categoria}
          </h3>

          ${grupos[categoria].map(servico => {

            const regra = regras.find(item =>
              Number(item.servico_id) === Number(servico.id)
            );

            return `
              <div
                style="
                  display:grid;
                  grid-template-columns:1fr 140px;
                  gap:12px;
                  align-items:center;
                  margin-bottom:10px;
                "
              >

                <div>
                  <strong>${servico.nome}</strong><br>
                  <small>
                    Padrão: ${Number(servico.comissao_padrao || 0)}%
                  </small>
                </div>

                <input
                  id="comissaoServico_${servico.id}"
                  class="campo-comissao-personalizada"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  placeholder="Usar padrão"
                  value="${regra ? Number(regra.percentual) : ""}"
                >

              </div>
            `;
          }).join("")}

        </div>
      `).join("")}

    </div>
  `;
}
async function salvarProfissional(){

  const id =
    document.getElementById("profissionalId").value;

  if(!id && !pode("profissionais_criar")){
    alert("Você não tem permissão para criar profissionais.");
    return;
  }

  if(id && !pode("profissionais_editar")){
    alert("Você não tem permissão para alterar profissionais.");
    return;
  }

  const usaComissaoPadrao =
    document.getElementById(
      "profissionalUsaComissaoPadrao"
    )?.checked === true;

  const dados = {
    unidade_id: unidadeAtualId,
    nome:
      document.getElementById(
        "profissionalNome"
      ).value.trim(),

    telefone:
      document.getElementById(
        "profissionalTelefone"
      ).value.trim(),

    especialidade:
      document.getElementById(
        "profissionalEspecialidade"
      ).value.trim(),

    ordem: Number(
      document.getElementById(
        "profissionalOrdem"
      ).value || 0
    ),

    usa_comissao_padrao: usaComissaoPadrao,
   tipo_pagamento:
  document.getElementById(
    "profissionalTipoPagamento"
  ).value,

dia_fechamento:
  Number(
    document.getElementById(
      "profissionalDiaFechamento"
    ).value || 5
  ),

dias_para_pagamento:
  Number(
    document.getElementById(
      "profissionalDiasPagamento"
    ).value || 0
  ),

permite_vale:
  document.getElementById(
    "profissionalPermiteVale"
  ).checked,

limite_vale:
  Number(
    document.getElementById(
      "profissionalLimiteVale"
    ).value || 0
  ),

observacoes_pagamento:
  document.getElementById(
    "profissionalObsPagamento"
  ).value.trim(),
    ativo: true
  };

  if(!dados.nome){
    alert("Digite o nome do profissional.");
    return;
  }

  let resposta;

  if(id){

    resposta = await supabaseClient
      .from("profissionais")
      .update(dados)
      .eq("id", id)
      .select()
      .single();

  }else{

    resposta = await supabaseClient
      .from("profissionais")
      .insert([dados])
      .select()
      .single();
  }

if(resposta.error){
  alert(
    "Erro ao salvar profissional: " +
    resposta.error.message
  );
  return;
}

limparCache("profissionais");

const profissionalIdFinal =
    Number(id || resposta.data?.id);

  try{

    await salvarComissoesPersonalizadas(
      profissionalIdFinal
    );
    limparCacheComissoesProfissional(
  profissionalIdFinal
);

  }catch(erro){

    alert(erro.message);
    return;
  }

  fecharModal();

  carregarProfissionais();
  carregarAgenda();

  alert("Profissional salvo com sucesso.");
}
let timerPesquisaServico = null;

function pesquisarServicoComAtraso(){

  clearTimeout(timerPesquisaServico);

  timerPesquisaServico = setTimeout(() => {

    carregarServicos(true);

  }, 300);

}
async function carregarServicos(mantereFoco = false){

  const lista =
    document.getElementById("listaServicos");

  if(!lista) return;

  // Guarda os filtros ANTES de recriar o HTML
  const categoriaFiltro =
    document.getElementById("filtroCategoriaServico")
      ?.value || "";

  const listarAtivos = document.getElementById("filtroStatusServico")?.value !== "inativos";

  const campoBusca =
    document.getElementById("buscaServico");

  const buscaOriginal =
    campoBusca?.value || "";

  const busca =
    buscaOriginal
      .toLowerCase()
      .trim();

  const categorias =
    await carregarCategoriasServico();

  let query = supabaseClient
    .from("servicos")
    .select(`
      *,
      categorias_servicos(nome)
    `)
    .eq("ativo", listarAtivos)
    .order("nome");

  if(categoriaFiltro){
    query = query.eq(
      "categoria_id",
      Number(categoriaFiltro)
    );
  }

  const { data, error } =
    await query;

  if(error){

    console.error(
      "Erro ao carregar serviços:",
      error
    );

    lista.innerHTML = `
      <div class="card">
        Erro ao carregar serviços.
      </div>
    `;

    return;
  }

  let servicos = data || [];

  // FILTRO DA PESQUISA
  if(busca){

    servicos = servicos.filter(servico => {

      const nome =
        String(servico.nome || "")
          .toLowerCase();

      const categoria =
        String(
          servico.categorias_servicos?.nome || ""
        ).toLowerCase();

      return (
        nome.includes(busca) ||
        categoria.includes(busca)
      );

    });

  }

  // MONTA A TELA
  lista.innerHTML = `

    <div class="servicos-filtros">

      <input
        id="buscaServico"
        placeholder="Pesquisar serviço..."
        value="${buscaOriginal}"
        oninput="pesquisarServicoComAtraso()"
      >

      <select
        id="filtroCategoriaServico"
        onchange="carregarServicos()"
      >

        <option value="">
          Todas as categorias
        </option>

        ${categorias.map(cat => `
          <option
            value="${cat.id}"
            ${
              String(categoriaFiltro) ===
              String(cat.id)
                ? "selected"
                : ""
            }
          >
            ${cat.nome}
          </option>
        `).join("")}

      </select>

      <select id="filtroStatusServico" aria-label="Status dos serviços" onchange="carregarServicos()">
        <option value="ativos" ${listarAtivos ? "selected" : ""}>Serviços ativos</option>
        <option value="inativos" ${listarAtivos ? "" : "selected"}>Serviços desativados</option>
      </select>

    </div>

    <div class="servicos-grid">

      ${
        servicos.length
          ? servicos.map(servico => `

            <div
              class="servico-card"
              onclick="abrirModalServico(${servico.id})"
            >

              <div>

                <small>
                  ${
                    servico.categorias_servicos?.nome ||
                    "Sem categoria"
                  }
                </small>

                <h3>
                  ${servico.nome}
                </h3>

              </div>

              <div class="servico-info">

                <span>
                  ${servico.duracao || 30} min
                </span>

                <strong>
                  ${dinheiro(servico.valor)}
                </strong>

                <em>
                  ${servico.comissao_padrao || 0}% comissão
                </em>

              </div>

              ${pode("servicos_editar") ? `
                <button type="button" onclick="event.stopPropagation(); alterarStatusServico(${Number(servico.id)}, ${!listarAtivos}, this)">
                  ${listarAtivos ? "Desativar" : "Reativar"}
                </button>
              ` : ""}

            </div>

          `).join("")

          : `

            <div class="card">
              Nenhum serviço encontrado.
            </div>

          `
      }

    </div>
  `;


  // DEVOLVE O FOCO PARA A PESQUISA
  if(mantereFoco){

    const novoCampo =
      document.getElementById("buscaServico");

    if(novoCampo){

      novoCampo.focus();

      const tamanho =
        novoCampo.value.length;

      novoCampo.setSelectionRange(
        tamanho,
        tamanho
      );

    }

  }

}
async function alterarStatusServico(id, ativo, botao){
  if(!pode("servicos_visualizar") || !pode("servicos_editar") || !Number.isSafeInteger(id) || id <= 0) return;
  if(!confirm(ativo ? "Reativar este serviço?" : "Desativar este serviço? O histórico será mantido.")) return;
  botao.disabled = true;
  try {
    const { error } = await supabaseClient.from("servicos").update({ ativo })
      .eq("id", id).eq("ativo", !ativo).select("id").single();
    if(error) throw error;
    limparCache("servicos");
    await carregarServicos();
  } catch(erro){
    console.error(erro);
    alert("Não foi possível alterar o status do serviço. Atualize a lista e tente novamente.");
  } finally {
    botao.disabled = false;
  }
}
async function abrirModalServico(id = null){

  if(!id && !pode("servicos_criar")){
    alert("Você não tem permissão para criar serviços.");
    return;
  }

  if(id && !pode("servicos_editar")){
    alert("Você não tem permissão para editar serviços.");
    return;
  }

  let servico = null;

  if(id){

    const resposta = await supabaseClient
      .from("servicos")
      .select("*")
      .eq("id", id)
      .single();

    servico = resposta.data;

  }

  const categorias = await carregarCategoriasServico();
  const salas = await carregarSalas();

  abrirModal(`
    <h2>${id ? "Editar serviço" : "Novo serviço"}</h2>

    <input id="servicoId" type="hidden" value="${servico?.id || ""}">

    <label>Categoria</label>
    <select id="servicoCategoria">

      <option value="">Selecione</option>

      ${categorias.map(cat => `
        <option
          value="${cat.id}"
          ${String(servico?.categoria_id || "") === String(cat.id) ? "selected" : ""}
        >
          ${cat.nome}
        </option>
      `).join("")}

    </select>

    <label>Nome do serviço</label>
    <input id="servicoNome" value="${servico?.nome || ""}" placeholder="Nome do serviço">

    <label>Duração em minutos</label>
    <input id="servicoDuracao" type="number" value="${servico?.duracao || 30}">

    <label>Valor</label>
    <input id="servicoValor" type="number" value="${servico?.valor || 0}">

  <label>Comissão padrão (%)</label>
<input
  id="servicoComissao"
  type="number"
  value="${servico?.comissao_padrao || 40}"
>
${pode("servicos_comissao") ? `
  <label>Comissão pela venda do serviço (%)</label>

  <input
    id="servicoComissaoVenda"
    type="number"
    min="0"
    max="100"
    step="0.1"
    value="${
      Number(
        servico?.comissao_venda_percentual || 0
      )
    }"
  >

  <small style="display:block;margin-top:4px;">
    Use 0% para não pagar comissão pela venda.
  </small>
` : ""}

<label>Sala utilizada</label>

<select id="servicoSala">

  <option value="">
    Nenhuma
  </option>

  ${salas.map(sala => `
    <option
      value="${sala.id}"
      ${String(servico?.sala_id || "") === String(sala.id) ? "selected" : ""}
    >
      ${sala.nome}
    </option>
  `).join("")}

</select>
<div
  style="
    margin-top:16px;
    padding:14px;
    border:1px solid #e5e5e5;
    border-radius:10px;
    background:#fafafa;
  "
>
  <label
    style="
      display:flex;
      align-items:center;
      gap:8px;
      margin:0;
      cursor:pointer;
    "
  >
    <input
      id="servicoRetornoAtivo"
      type="checkbox"
      ${servico?.retorno_ativo === true ? "checked" : ""}
      onchange="
        document.getElementById(
          'camposRetornoServico'
        ).style.display =
          this.checked ? 'grid' : 'none'
      "
    >

    <strong>
      Este serviço possui retorno
    </strong>
  </label>

  <div
    id="camposRetornoServico"
    style="
      display:${
        servico?.retorno_ativo === true
          ? "grid"
          : "none"
      };
      grid-template-columns:
        repeat(auto-fit, minmax(180px, 1fr));
      gap:12px;
      margin-top:14px;
    "
  >
    <div>
      <label>Retorno recomendado em</label>

      <div
        style="
          display:flex;
          align-items:center;
          gap:8px;
        "
      >
        <input
          id="servicoRetornoDias"
          type="number"
          min="1"
          value="${servico?.retorno_dias || 30}"
        >

        <span>dias</span>
      </div>
    </div>

    <div>
      <label>Avisar com antecedência</label>

      <div
        style="
          display:flex;
          align-items:center;
          gap:8px;
        "
      >
        <input
          id="servicoRetornoAvisoDias"
          type="number"
          min="0"
          value="${servico?.retorno_aviso_dias ?? 5}"
        >

        <span>dias</span>
      </div>
    </div>
  </div>
</div>
<button class="principal" onclick="salvarServico()">
      Salvar
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);

}
let resolverReajusteServico = null;

function perguntarAplicacaoReajusteServico(
  nomeServico,
  valorAntigo,
  valorNovo
){

  return new Promise(resolve => {

    resolverReajusteServico = resolve;

    abrirModal(`
      <h2>Alteração de valor</h2>

      <p>
        O valor do serviço
        <strong>${nomeServico}</strong>
        foi alterado.
      </p>

      <div
        style="
          background:#f7f7f7;
          padding:14px;
          border-radius:8px;
          margin:15px 0;
        "
      >
        <div>
          Valor anterior:
          <strong>${dinheiro(valorAntigo)}</strong>
        </div>

        <div style="margin-top:6px;">
          Novo valor:
          <strong>${dinheiro(valorNovo)}</strong>
        </div>
      </div>

      <p>
        Como deseja aplicar esta alteração?
      </p>

      <button
        class="principal"
        style="width:100%; margin-top:10px;"
        onclick="responderReajusteServico('existentes')"
      >
        Aplicar aos agendamentos já existentes
      </button>

      <button
        style="width:100%; margin-top:10px;"
        onclick="responderReajusteServico('novos')"
      >
        Aplicar somente aos novos agendamentos
      </button>

      <button
        style="width:100%; margin-top:10px;"
        onclick="responderReajusteServico(null)"
      >
        Cancelar
      </button>
    `);

  });

}

function responderReajusteServico(escolha){

  fecharModal();

  if(resolverReajusteServico){

    resolverReajusteServico(escolha);

    resolverReajusteServico = null;

  }

}

async function atualizarValorAgendamentosServico(
  servicoId,
  novoValor
){

  const hoje = formatarDataISO(new Date());

  const {
    data: agendamentos,
    error: erroBusca
  } =
    await supabaseClient
      .from("agendamentos")
      .select(`
        id,
        valor,
        desconto,
        tipo_desconto,
        total,
        usar_pacote,
        status,
        data
      `)
      .eq("servico_id", Number(servicoId))
      .gte("data", hoje)
      .neq("status", "Finalizado")
      .neq("status", "Cancelado")
      .neq("status", "Faltou");

  if(erroBusca){
    throw new Error(
      "Erro ao buscar agendamentos: " +
      erroBusca.message
    );
  }

  const agendamentosAtualizar =
    (agendamentos || []).filter(
      agendamento =>
        agendamento.usar_pacote !== true
    );

  for(const agendamento of agendamentosAtualizar){

    const desconto =
      Number(agendamento.desconto || 0);

    const tipoDesconto =
      agendamento.tipo_desconto || "valor";

    const descontoFinal =
      tipoDesconto === "porcentagem"
        ? Number(novoValor) * (desconto / 100)
        : desconto;

    const novoTotal =
      Math.max(
        Number(novoValor) - descontoFinal,
        0
      );

    const { error: erroAtualizacao } =
      await supabaseClient
        .from("agendamentos")
        .update({
          valor: Number(novoValor),
          total: Number(novoTotal.toFixed(2))
        })
        .eq("id", agendamento.id);

    if(erroAtualizacao){
      throw new Error(
        "Erro ao atualizar agendamento: " +
        erroAtualizacao.message
      );
    }

  }

  return agendamentosAtualizar.length;

}
async function salvarServico(){

  const id =
    document.getElementById(
      "servicoId"
    ).value;

  if(id && !pode("servicos_editar")){

    alert(
      "Você não tem permissão para alterar serviços."
    );

    return;

  }

  if(!id && !pode("servicos_criar")){

    alert(
      "Você não tem permissão para criar serviços."
    );

    return;

  }

  let servicoAntes = null;

  if(id){

    const antesResp =
      await supabaseClient
        .from("servicos")
        .select("*")
        .eq("id", id)
        .single();

    if(antesResp.error){

      alert(
        "Erro ao buscar o serviço: " +
        antesResp.error.message
      );

      return;

    }

    servicoAntes =
      antesResp.data || null;

  }

  const categoriaId =
    document.getElementById(
      "servicoCategoria"
    ).value;
const retornoAtivo =
  document.getElementById(
    "servicoRetornoAtivo"
  )?.checked === true;

const retornoDias =
  Number(
    document.getElementById(
      "servicoRetornoDias"
    )?.value || 0
  );

const retornoAvisoDias =
  Number(
    document.getElementById(
      "servicoRetornoAvisoDias"
    )?.value || 0
  );
  const dados = {

    unidade_id: unidadeAtualId,

    categoria_id: categoriaId
        ? Number(categoriaId)
        : null,

    sala_id:
        document.getElementById("servicoSala").value || null,
    nome:
      document.getElementById(
        "servicoNome"
      ).value.trim(),

    duracao:
      Number(
        document.getElementById(
          "servicoDuracao"
        ).value || 30
      ),

    valor:
      Number(
        document.getElementById(
          "servicoValor"
        ).value || 0
      ),

    comissao_padrao:
  Number(
    document.getElementById(
      "servicoComissao"
    ).value || 0
  ),
    comissao_venda_percentual:
  pode("servicos_comissao")
    ? Number(
        document.getElementById(
          "servicoComissaoVenda"
        )?.value || 0
      )
    : Number(
        servicoAntes?.comissao_venda_percentual || 0
      ),

retorno_ativo:
  retornoAtivo,

retorno_dias:
  retornoAtivo
    ? retornoDias
    : null,

retorno_aviso_dias:
  retornoAtivo
    ? retornoAvisoDias
    : 5,

...(id ? {} : { ativo: true })
  };
if(
  retornoAtivo &&
  retornoDias < 1
){

  alert(
    "Informe em quantos dias a cliente deve retornar."
  );

  return;

}

if(
  retornoAtivo &&
  retornoAvisoDias < 0
){

  alert(
    "A antecedência do aviso não pode ser negativa."
  );

  return;

}
  if(!dados.nome){

    alert(
      "Digite o nome do serviço."
    );

    return;

  }

  let aplicacaoReajuste = null;

  const valorFoiAlterado =
    id &&
    servicoAntes &&
    Number(servicoAntes.valor || 0) !==
    Number(dados.valor || 0);

  if(valorFoiAlterado){

    aplicacaoReajuste =
      await perguntarAplicacaoReajusteServico(
        dados.nome,
        Number(servicoAntes.valor || 0),
        Number(dados.valor || 0)
      );

    if(!aplicacaoReajuste){

      abrirModalServico(
        Number(id)
      );

      return;

    }

  }

  let resposta;

  if(id){

    resposta =
      await supabaseClient
        .from("servicos")
        .update(dados)
        .eq("id", id);

  }else{

    resposta =
      await supabaseClient
        .from("servicos")
        .insert([dados])
        .select()
        .single();

  }

  if(resposta.error){

    alert(
      "Erro ao salvar serviço: " +
      resposta.error.message
    );

    return;

  }

  let quantidadeAtualizada = 0;

  if(
    id &&
    valorFoiAlterado &&
    aplicacaoReajuste === "existentes"
  ){

    try{

      quantidadeAtualizada =
        await atualizarValorAgendamentosServico(
          Number(id),
          dados.valor
        );

    }catch(erro){

      alert(
        "O serviço foi atualizado, mas ocorreu um erro " +
        "ao atualizar os agendamentos.\n\n" +
        erro.message
      );

      limparCache("servicos");

      carregarServicos();
      carregarAgenda();

      return;

    }

  }

  limparCache("servicos");

  await registrarHistoricoOperacao(
    id
      ? "edicao_servico"
      : "criacao_servico",

    String(
      id ||
      resposta.data?.id ||
      ""
    ),

    id
      ? "Serviço alterado"
      : "Novo serviço criado",

    {
      servico_id:
        id ||
        resposta.data?.id ||
        null,

      antes: servicoAntes,

      depois: dados,

      aplicacao_reajuste:
        aplicacaoReajuste,

      agendamentos_atualizados:
        quantidadeAtualizada
    }
  );

  fecharModal();

  carregarServicos();
  carregarAgenda();

  if(
    valorFoiAlterado &&
    aplicacaoReajuste === "existentes"
  ){

    alert(
      "Serviço salvo com sucesso.\n\n" +
      quantidadeAtualizada +
      " agendamento(s) futuro(s) atualizado(s)."
    );

    return;

  }

  if(
    valorFoiAlterado &&
    aplicacaoReajuste === "novos"
  ){

    alert(
      "Serviço salvo com sucesso.\n\n" +
      "Os agendamentos existentes permaneceram " +
      "com o valor anterior."
    );

    return;

  }

  alert(
    "Serviço salvo com sucesso."
  );

}
async function carregarAgenda(){

  atualizarTextoDataAgenda();

  const grade = document.getElementById("agendaGrade");
  if(!grade) return;

  grade.innerHTML = "Carregando agenda...";

  const busca =
    document.getElementById("buscaAgenda")
      ?.value
      ?.toLowerCase()
      .trim() || "";

  const dataAgendaISO = formatarDataISO(dataAgenda);

  const [
    profissionaisResultado,
    agendamentosResp,
    bloqueiosResp
  ] = await Promise.all([

    obterProfissionais(),

    supabaseClient
      .from("agendamentos")
      .select(`
        *,
        clientes(nome, telefone, vip),
        profissionais(nome),
        servicos(nome, duracao, valor)
      `)
      .eq("data", dataAgendaISO)
      .order("horario"),

    supabaseClient
      .from("bloqueios_agenda")
      .select("*")
      .eq("ativo", true)
      .eq("data", dataAgendaISO)

  ]);

  if(agendamentosResp.error){
    console.error(
      "Erro ao carregar agendamentos:",
      agendamentosResp.error
    );
  }

  if(bloqueiosResp.error){
    console.error(
      "Erro ao carregar bloqueios:",
      bloqueiosResp.error
    );
  }

  let profissionais = profissionaisResultado || [];
  let agendamentos = agendamentosResp.data || [];
  const bloqueios = bloqueiosResp.data || [];

  /*
    Busca pendências somente das clientes
    que estão agendadas na data selecionada.
  */
  const clientesIdsAgenda = [
    ...new Set(
      agendamentos
        .map(a => a.cliente_id)
        .filter(Boolean)
    )
  ];

  const pendenciasPorCliente = {};

  if(clientesIdsAgenda.length > 0){

    const {
      data: pendencias,
      error: erroPendencias
    } = await supabaseClient
      .from("financeiro_lancamentos")
      .select("cliente_id, valor")
      .eq("tipo", "PENDENCIA")
      .eq("status", "ATIVO")
      .in("cliente_id", clientesIdsAgenda);

    if(erroPendencias){
      console.error(
        "Erro ao carregar pendências:",
        erroPendencias
      );
    }

    (pendencias || []).forEach(p => {

      if(!p.cliente_id) return;

      if(!pendenciasPorCliente[p.cliente_id]){
        pendenciasPorCliente[p.cliente_id] = 0;
      }

      pendenciasPorCliente[p.cliente_id] +=
        Number(p.valor || 0);
    });
  }

  /*
    Usuário que pode visualizar somente
    a própria agenda.
  */
  if(
    pode("agenda_ver_propria") &&
    !pode("agenda_ver_todos")
  ){

    const profissionalIdUsuario =
      usuarioLogado?.profissional_id;

    profissionais = profissionais.filter(p =>
      String(p.id) === String(profissionalIdUsuario)
    );

    agendamentos = agendamentos.filter(a =>
      String(a.profissional_id) ===
      String(profissionalIdUsuario)
    );
  }

  /*
    Remove cancelados.
  */
agendamentos = agendamentos.filter(a => {

  const status = String(a.status || "")
    .trim()
    .toLowerCase();

  return status !== "cancelado" &&
         status !== "cancelada";
});

  /*
    Busca pelo nome da cliente.
  */
  if(busca){

    agendamentos = agendamentos.filter(item =>
      item.clientes?.nome
        ?.toLowerCase()
        .includes(busca)
    );
  }

  if(profissionais.length === 0){

    grade.innerHTML = `
      <div class="card">
        Cadastre profissionais para montar a agenda.
      </div>
    `;

    return;
  }

  const horarios = gerarHorariosAgenda();
  const alturaBlocoAgenda = 48;
  const alturaAgenda =
    horarios.length * alturaBlocoAgenda;

  /*
    Organiza agendamentos e bloqueios por profissional
    antes de montar o HTML.
  */
  const agendaPorProfissional = {};
  const bloqueiosPorProfissional = {};

  agendamentos.forEach(a => {

    const profissionalId =
      String(a.profissional_id);

    if(!agendaPorProfissional[profissionalId]){
      agendaPorProfissional[profissionalId] = [];
    }

    agendaPorProfissional[profissionalId].push(a);
  });

  bloqueios.forEach(b => {

    const profissionalId =
      String(b.profissional_id);

    if(!bloqueiosPorProfissional[profissionalId]){
      bloqueiosPorProfissional[profissionalId] = [];
    }

    bloqueiosPorProfissional[profissionalId].push(b);
  });

  grade.innerHTML = `
    <div class="agenda-scroll">
      <div class="agenda-profissional-wrapper">

        <div class="agenda-coluna-horarios">

          <div class="agenda-cabecalho">
            Horário
          </div>

          ${horarios.map(h => `
            <div class="agenda-horario">
              ${h}
            </div>
          `).join("")}

        </div>

        ${profissionais.map(profissional => {

          const profissionalId =
            String(profissional.id);

          const agendaProf =
            agendaPorProfissional[profissionalId] || [];

          const bloqueiosProf =
            bloqueiosPorProfissional[profissionalId] || [];

          return `
            <div class="agenda-coluna-profissional">

              <div class="agenda-cabecalho">
                ${profissional.nome}
              </div>

              <div
                class="agenda-coluna-corpo"
                style="height:${alturaAgenda}px;"
              >

                ${horarios.map(h => `
                  <div
                    class="agenda-slot"
                    onclick="
                      abrirOpcoesHorarioAgenda(
                        '${profissional.id}',
                        '${h}'
                      )
                    "
                  >
                    <span class="hora-slot">
                      ${h}
                    </span>
                  </div>
                `).join("")}

                ${bloqueiosProf.map(b => {

                  const horarioInicio =
                    String(b.horario_inicio).slice(0, 5);

                  const horarioFim =
                    String(b.horario_fim).slice(0, 5);

                  const top =
                    calcularTopAgenda(horarioInicio);

                  const inicioMin =
                    horarioParaMinutos(horarioInicio);

                  const fimMin =
                    horarioParaMinutos(horarioFim);

                  const duracao =
                    fimMin - inicioMin;

                  const altura = Math.max(
                    (duracao / 30) *
                      alturaBlocoAgenda - 6,
                    42
                  );

                  return `
                    <div
                      class="agenda-bloqueio-card"
                      style="
                        top:${top + 4}px;
                        height:${altura}px;
                      "
                      onclick="
                        event.stopPropagation();
                        abrirModalBloqueioAgenda(${b.id})
                      "
                    >
                      <strong>Bloqueado</strong>

                      <span>
                        ${b.motivo || "Indisponível"}
                      </span>

                      <small>
                        ${formatarHorarioBonito(horarioInicio)}
                        -
                        ${formatarHorarioBonito(horarioFim)}
                      </small>
                    </div>
                  `;
                }).join("")}

                ${agendaProf.map(a => {

                  const horario =
                    String(a.horario).slice(0, 5);

                  const duracao = Number(
                    a.duracao ||
                    a.servicos?.duracao ||
                    30
                  );

                  const top =
                    calcularTopAgenda(horario);

                  const altura = Math.max(
                    (duracao / 30) *
                      alturaBlocoAgenda - 6,
                    58
                  );

                  const fim =
                    somarMinutosHorario(
                      horario,
                      duracao
                    );

                  const clienteVip =
                    a.clientes?.vip === true ||
                    a.clientes?.vip === "true";

                  const valorPendencia = Number(
                    pendenciasPorCliente[a.cliente_id] || 0
                  );

                  return `
                    <div
                      class="
                        agendamento-card
                        status-${normalizarClasse(a.status)}
                      "
                      style="
                        top:${top + 4}px;
                        height:${altura}px;
                      "
                      onclick="
                        event.stopPropagation();
                        abrirModalAgendamento(${a.id})
                      "
                    >

                      ${clienteVip ? `
                        <div class="selo-vip-agenda">
                          ⭐ VIP
                        </div>
                      ` : ""}

                      ${valorPendencia > 0 ? `
                        <div
                          class="bolinha-pendencia-agenda"
                          title="Cliente possui pendência financeira: ${dinheiro(valorPendencia)}"
                        ></div>
                      ` : ""}

                      <strong>
                        ${a.recorrencia_id ? "🔁 " : ""}
                        ${a.clientes?.nome || "Cliente"}
                      </strong>

                      <span>
                        ${a.servicos?.nome || "Serviço"}
                      </span>

                      <small>
                        ${formatarHorarioBonito(horario)}
                        -
                        ${formatarHorarioBonito(fim)}
                      </small>

                      <em>
                        ${a.status || "Agendado"}
                      </em>

                    </div>
                  `;
                }).join("")}

              </div>
            </div>
          `;
        }).join("")}

      </div>
    </div>
  `;
}
function obterConfigAgenda(){

  const horaInicio =
    localStorage.getItem("agenda_hora_inicio") || "07:00";

  const horaFim =
    localStorage.getItem("agenda_hora_fim") || "20:00";

  const alturaBloco =
    Number(localStorage.getItem("agenda_altura_bloco") || 48);

  return {
    horaInicio,
    horaFim,
    alturaBloco
  };
}
function calcularTopAgenda(horario){

  const config = obterConfigAgenda();

  const [hora, minuto] = horario.split(":").map(Number);
  const [horaInicio, minutoInicio] = config.horaInicio.split(":").map(Number);

  const inicio = horaInicio * 60 + minutoInicio;
  const atual = hora * 60 + minuto;

  return ((atual - inicio) / 30) * config.alturaBloco;
}
function gerarHorariosAgenda(){

  const config = obterConfigAgenda();

  const [horaInicial] = config.horaInicio.split(":").map(Number);
  const [horaFinal] = config.horaFim.split(":").map(Number);

  const horarios = [];

  for(let hora = horaInicial; hora <= horaFinal; hora++){

    horarios.push(`${String(hora).padStart(2,"0")}:00`);

    if(hora !== horaFinal){
      horarios.push(`${String(hora).padStart(2,"0")}:30`);
    }

  }

  return horarios;
}

function normalizarClasse(texto){

  return String(texto || "agendado")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll(" ", "-");

}
async function agendamentoJaFoiFaturado(
  agendamentoId
){

  if(!agendamentoId){
    return false;
  }


  const [
    comandaResposta,
    itemResposta
  ] = await Promise.all([

    supabaseClient
      .from("comandas")
      .select(`
        id,
        cancelada
      `)
      .eq(
        "agendamento_id",
        agendamentoId
      ),

    supabaseClient
      .from("comanda_itens")
      .select(`
        id,
        comandas!inner(
          cancelada
        )
      `)
      .eq(
        "agendamento_id",
        agendamentoId
      )

  ]);


  if(
    comandaResposta.error ||
    itemResposta.error
  ){

    console.error(
      "Erro ao verificar faturamento:",
      comandaResposta.error ||
      itemResposta.error
    );

    /*
      Por segurança, se não for possível conferir,
      consideramos faturado e escondemos o botão.
    */

    return true;
  }


  const existeNaComanda =
    (comandaResposta.data || [])
      .some(comanda =>
        comanda.cancelada !== true
      );


  const existeNosItens =
    (itemResposta.data || [])
      .some(item =>
        item.comandas?.cancelada !== true
      );


  return (
    existeNaComanda ||
    existeNosItens
  );

}
async function abrirModalAgendamento(id = null, profissionalPre = "", horarioPre = ""){

  const clientes = await obterClientes();
  const profissionais = await obterProfissionais();
  const servicos = await obterServicos();

  let agendamento = null;

  if(id){
    const resposta = await supabaseClient
      .from("agendamentos")
      .select("*")
      .eq("id", id)
      .single();

    agendamento = resposta.data;
  }
  const agendamentoFaturado =
  id
    ? await agendamentoJaFoiFaturado(id)
    : false;

  const clienteAlertaId =
    agendamento?.cliente_id || null;

  const alertasClienteHtml =
    clienteAlertaId
      ? await carregarAlertasClienteAgenda(clienteAlertaId)
      : "";

  abrirModal(`
    <h2>${id ? "Editar agendamento" : "Novo agendamento"}</h2>

    <input id="agendamentoId" type="hidden" value="${agendamento?.id || ""}">
<label>Cliente</label>

<div style="display:flex;gap:8px;align-items:center;">

  <input
    id="agClienteBusca"
    placeholder="Digite o nome ou telefone da cliente..."
    value="${agendamento ? (clientes.find(c => String(c.id) === String(agendamento.cliente_id))?.nome || "") : ""}"
    oninput="filtrarClientesAgendamento()"
    style="flex:1;"
  >

  <button
    type="button"
    onclick="mostrarCadastroClienteRapidoAgendamento()"
  >
    +
  </button>

</div>

<div class="busca-cliente-agenda">

  <input
    id="agCliente"
    type="hidden"
    value="${agendamento?.cliente_id || ""}"
  >

  <div id="resultadoBuscaClientesAgendamento" class="resultado-busca"></div>

  ${alertasClienteHtml}

  <div id="areaClienteRapidoAgendamento"></div>

</div>

    <label>Profissional</label>
    <select id="agProfissional">
      <option value="">Selecione</option>
      ${profissionais.map(p=>`
        <option value="${p.id}" ${String(agendamento?.profissional_id || profissionalPre) === String(p.id) ? "selected" : ""}>
          ${p.nome}
        </option>
      `).join("")}
    </select>

    <div class="form-grid-2">
  <div>
    <label>Data</label>
    <input id="agData" type="date" value="${agendamento?.data || formatarDataISO(dataAgenda)}">
  </div>

  <div>
    <label>Horário</label>
    <input id="agHorario" type="time" value="${agendamento?.horario || horarioPre || "08:00"}">
  </div>
</div>
   <label>Serviço</label>

<input
  id="agServicoBusca"
  placeholder="Digite para buscar o serviço..."
  value="${agendamento ? (servicos.find(s => String(s.id) === String(agendamento.servico_id))?.nome || "") : ""}"
  oninput="filtrarServicosAgendamento()"
>

<input
  id="agServico"
  type="hidden"
  value="${agendamento?.servico_id || ""}"
>

<div id="resultadoBuscaServicosAgendamento" class="resultado-busca"></div>
<div id="areaPacoteAgendamento"></div>

<div class="form-grid-2">

  <div>
    <label>Duração</label>
    <input id="agDuracao" type="number" value="${agendamento?.duracao || 30}">
  </div>

  <div>
    <label>Status</label>
    <select id="agStatus">
      ${["Agendado","Confirmado","Finalizado","Cancelado","Faltou","Reagendado"].map(st=>`
        <option value="${st}" ${agendamento?.status === st ? "selected" : ""}>${st}</option>
      `).join("")}
    </select>
  </div>

  <div>
    <label>Valor</label>
    <input id="agValor" type="number" value="${agendamento?.valor || 0}" oninput="calcularTotalAgendamento()">
  </div>

  <div>
    <label>Total</label>
    <input id="agTotal" type="number" value="${agendamento?.total || 0}" readonly>
  </div>

  <div>
    <label>Desconto</label>
    <input id="agDesconto" type="number" value="${agendamento?.desconto || 0}" oninput="calcularTotalAgendamento()">
  </div>

  <div>
    <label>Tipo de desconto</label>
    <select id="agTipoDesconto" onchange="calcularTotalAgendamento()">
      <option value="valor" ${agendamento?.tipo_desconto === "valor" ? "selected" : ""}>R$</option>
      <option value="porcentagem" ${agendamento?.tipo_desconto === "porcentagem" ? "selected" : ""}>%</option>
    </select>
  </div>

</div>
    ${!id ? `
  <div id="agServicosExtras"></div>

  <button
    type="button"
    onclick="adicionarServicoSequencia()"
    style="margin:14px 0;"
  >
    + Adicionar mais um serviço
  </button>

  <div
    id="agResumoSequencia"
    class="card"
    style="display:none;"
  ></div>
` : ""}
    <textarea
  id="agObservacoes"
  rows="2"
  style="min-height:60px;resize:vertical;"
>${agendamento?.observacoes || ""}</textarea>
${pode("agenda_recorrencia") ? `
  <label class="bloco-recorrencia-titulo">
    <input
      id="agRepetir"
      type="checkbox"
      style="width:auto;height:auto;"
      ${agendamento?.recorrencia_ativa ? "checked" : ""}
    >
    Repetir agendamento
  </label>

  <div id="areaRecorrenciaAgendamento" class="card-recorrencia">

    <div class="linha-recorrencia">

      <div style="flex:1;">
        <small>Repetir a cada</small>

        <div class="controle-recorrencia">

          <button
            type="button"
            onclick="alterarIntervaloRecorrencia(-1)"
          >
            −
          </button>

          <input
            id="agIntervaloRepeticao"
            type="number"
            min="1"
            value="${agendamento?.recorrencia_intervalo_dias || 7}"
          >

          <button
            type="button"
            onclick="alterarIntervaloRecorrencia(1)"
          >
            +
          </button>

          <span>dias</span>

        </div>

      </div>

      <div style="flex:1;">
        <small>Repetir até</small>

        <input
          id="agRepetirAte"
          type="date"
          value="${agendamento?.recorrencia_ate || ""}"
        >
      </div>

    </div>

  </div>
` : `
  <input id="agRepetir" type="hidden">
  <input id="agIntervaloRepeticao" type="hidden" value="7">
  <input id="agRepetirAte" type="hidden">
`}

${(!id && pode("agenda_criar")) || (id && pode("agenda_editar")) ? `
  <button class="principal" onclick="salvarAgendamento()">
    Salvar
  </button>
` : ""}

${id &&
  pode("agenda_faturar") &&
  !agendamentoFaturado
    ? `
      <button onclick="faturarAgendamento(${id})">
        Faturar
      </button>
    `
    : ""
}
${id && pode("agenda_cancelar") ? `
  <button onclick="excluirAgendamento(${id})">
    Excluir
  </button>
` : ""}

<button onclick="fecharModal()">
  Cancelar
</button>
`);
carregarServicosParaBuscaAgendamento(servicos);
calcularTotalAgendamento();
carregarClientesParaBuscaAgendamento();

if(!id){

  [
    "agHorario",
    "agDuracao",
    "agValor",
    "agDesconto",
    "agTipoDesconto"
  ].forEach(campoId => {

    const campo =
      document.getElementById(campoId);

    if(!campo) return;

    campo.addEventListener(
      "input",
      atualizarResumoServicosSequencia
    );

    campo.addEventListener(
      "change",
      atualizarResumoServicosSequencia
    );
  });
}

}
async function faturarAgendamento(id){

  return abrirFaturamentoClienteDia(id);

  const { data: agendamento, error } = await supabaseClient
    .from("agendamentos")
    .select(`
      *,
      clientes(nome),
      profissionais(nome),
      servicos(nome, comissao_padrao)
    `)
    .eq("id", id)
    .single();

  if(error || !agendamento){
    alert("Agendamento não encontrado.");
    return;
  }
  if(agendamento.usar_pacote){

  const confirmar = confirm(
    "Este atendimento será faturado usando crédito de pacote. Deseja finalizar automaticamente?"
  );

  if(!confirmar) return;

  await salvarFaturamentoPacote(agendamento.id);
  return;
}

  const formasResp = await supabaseClient
    .from("formas_pagamento")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const formas = formasResp.data || [];

  abrirModal(`
    <h2>Faturar atendimento</h2>

    <p><strong>Cliente:</strong> ${agendamento.clientes?.nome || "-"}</p>
    <p><strong>Serviço:</strong> ${agendamento.servicos?.nome || "-"}</p>
    <p><strong>Profissional:</strong> ${agendamento.profissionais?.nome || "-"}</p>

    <br>

    <label>Subtotal</label>
    <input id="fatSubtotal" type="number" value="${agendamento.valor || 0}" readonly>

    <label>Desconto</label>
    <input id="fatDesconto" type="number" value="${agendamento.desconto || 0}" readonly>

    <label>Total</label>
    <input id="fatTotal" type="number" value="${agendamento.total || 0}" readonly>

    <label>Pagamentos</label>

<div id="areaPagamentosFaturamento">
  <div class="linha-pagamento">
    <select class="fatFormaPagamento">
      <option value="">Forma</option>
      ${formas.map(f=>`
        <option value="${f.id}" data-nome="${f.nome}">${f.nome}</option>
      `).join("")}
    </select>

    <input class="fatValorPagamento" type="number" placeholder="Valor" value="${agendamento.total || 0}">
  </div>
</div>

<button type="button" onclick="adicionarLinhaPagamentoFaturamento()">
  + Adicionar pagamento
</button>
    <label>Finalização</label>

<select id="fatTipoRecebimento">
  <option value="receber_agora">
    Receber agora
  </option>

  <option value="deixar_em_aberto">
    Deixar em aberto
  </option>
</select>

    <button class="principal" onclick="salvarFaturamento(${agendamento.id})">
      Confirmar faturamento
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}

async function salvarFaturamento(agendamentoId){

 const tipoRecebimento =
  document.getElementById("fatTipoRecebimento").value;

const pagamentosInformados = Array.from(
  document.querySelectorAll(".linha-pagamento")
).map(linha => ({
  formaPagamentoId: Number(linha.querySelector(".fatFormaPagamento").value),
  formaNome: linha.querySelector(".fatFormaPagamento").selectedOptions[0]?.dataset.nome || "",
  valor: Number(linha.querySelector(".fatValorPagamento").value || 0)
})).filter(p => p.formaPagamentoId && p.valor > 0);

if(
  tipoRecebimento === "receber_agora" &&
  pagamentosInformados.length === 0
){
  alert("Informe pelo menos uma forma de pagamento.");
  return;
}

  const { data: agendamento, error } = await supabaseClient
    .from("agendamentos")
    .select(`
      *,
      servicos(nome, comissao_padrao)
    `)
    .eq("id", agendamentoId)
    .single();

  if(error || !agendamento){
    alert("Agendamento não encontrado.");
    return;
  }

  const comandaResp = await supabaseClient
    .from("comandas")
    .insert([{
      unidade_id: unidadeAtualId,
      agendamento_id: agendamento.id,
      cliente_id: agendamento.cliente_id,
      profissional_id: agendamento.profissional_id,
      data: agendamento.data,
      subtotal: agendamento.valor,
      desconto: agendamento.desconto,
      total: agendamento.total,
     status: tipoRecebimento === "receber_agora"
  ? "Fechada"
  : "Aberta"
    }])
    .select()
    .single();

  if(comandaResp.error){
    alert("Erro ao criar comanda: " + comandaResp.error.message);
    return;
  }

  const comanda = comandaResp.data;
  await consumirPacoteSeNecessario(agendamento);

  const percentualComissao = await buscarPercentualComissao(
    agendamento.profissional_id,
    agendamento.servico_id,
    agendamento.servicos?.comissao_padrao || 0
  );

 await supabaseClient
  .from("comanda_itens")
  .insert([{
    comanda_id: comanda.id,
    servico_id: agendamento.servico_id,
    agendamento_id: agendamento.id,
    profissional_id: agendamento.profissional_id,
    descricao: agendamento.servicos?.nome || "Serviço",
    valor: agendamento.total,
    comissao_percentual: percentualComissao
  }]);

 if(tipoRecebimento === "receber_agora"){

  const totalPagamentos = pagamentosInformados
    .reduce((soma, p) => soma + Number(p.valor || 0), 0);

  if(Number(totalPagamentos.toFixed(2)) !== Number(Number(agendamento.total || 0).toFixed(2))){
    alert("A soma dos pagamentos precisa ser igual ao total do atendimento.");
    return;
  }

  for(const pagamento of pagamentosInformados){

    await supabaseClient
      .from("pagamentos")
      .insert([{
        comanda_id: comanda.id,
        forma_pagamento_id: pagamento.formaPagamentoId,
        valor: pagamento.valor,
        data: agendamento.data
      }]);

    if(pagamento.formaNome !== "Crédito da Cliente"){

      await registrarEntradaCaixa(
        comanda.id,
        pagamento.formaPagamentoId,
        pagamento.valor
      );

    }

  }

}
  await supabaseClient
    .from("agendamentos")
    .update({
      status: "Finalizado"
    })
    .eq("id", agendamento.id);

  fecharModal();
  carregarAgenda();

  alert("Atendimento faturado com sucesso.");
}
const cacheComissoesProfissionais = {};

async function carregarCacheComissoesProfissional(profissionalId){

  if(cacheComissoesProfissionais[profissionalId]){
    return cacheComissoesProfissionais[profissionalId];
  }

  const [profissionalResp, regrasResp] = await Promise.all([
    supabaseClient
      .from("profissionais")
      .select("usa_comissao_padrao")
      .eq("id", profissionalId)
      .single(),

    supabaseClient
      .from("comissoes_regras")
      .select("servico_id, percentual")
      .eq("profissional_id", profissionalId)
  ]);

  const usaPadrao =
    profissionalResp.data?.usa_comissao_padrao !== false;

  const regras = {};

  (regrasResp.data || []).forEach(regra => {
    regras[regra.servico_id] = Number(regra.percentual || 0);
  });

  cacheComissoesProfissionais[profissionalId] = {
    usaPadrao,
    regras
  };

  return cacheComissoesProfissionais[profissionalId];
}

function limparCacheComissoesProfissional(profissionalId){

  if(profissionalId){
    delete cacheComissoesProfissionais[profissionalId];
    return;
  }

  Object.keys(cacheComissoesProfissionais).forEach(id => {
    delete cacheComissoesProfissionais[id];
  });
}
async function buscarPercentualComissao(
  profissionalId,
  servicoId,
  padrao
){

  if(!profissionalId){
    return Number(padrao || 0);
  }

  const cache = await carregarCacheComissoesProfissional(
    profissionalId
  );

  if(cache.usaPadrao){
    return Number(padrao || 0);
  }

  if(
    Object.prototype.hasOwnProperty.call(
      cache.regras,
      servicoId
    )
  ){
    return Number(cache.regras[servicoId] || 0);
  }

  return Number(padrao || 0);
}
async function alterarStatusPacote(
  pacoteId,
  novoStatus
){

  const acao =
    novoStatus
      ? "ativar"
      : "desativar";


  const confirmado =
    confirm(
      `Deseja realmente ${acao} este pacote?`
    );


  if(!confirmado){
    return;
  }


  const { error } =
    await supabaseClient
      .from("pacotes")
      .update({
        ativo:
          novoStatus
      })
      .eq("id", pacoteId)
      .eq(
        "unidade_id",
        unidadeAtualId
      );


  if(error){

    console.error(
      "Erro ao alterar pacote:",
      error
    );

    alert(
      error.message ||
      "Não foi possível alterar o pacote."
    );

    return;
  }


  await carregarPacotes();


  alert(
    novoStatus
      ? "Pacote ativado com sucesso."
      : "Pacote desativado com sucesso."
  );

}
function abrirAbaPacotes(
  tipo = "ativos"
){

  window.pacotesAbaAtual =
    tipo;

  carregarPacotes();

}
async function carregarPacotes(){

  const lista = document.getElementById("listaPacotes");

  if(!lista) return;

lista.innerHTML = `
  <div
    style="
      display:flex;
      gap:10px;
      margin-bottom:20px;
      flex-wrap:wrap;
    "
  >
    <button
      type="button"
      class="${
        window.pacotesAbaAtual === "desativados"
          ? ""
          : "principal"
      }"
      onclick="abrirAbaPacotes('ativos')"
    >
      Pacotes ativos
    </button>

    <button
      type="button"
      class="${
        window.pacotesAbaAtual === "desativados"
          ? "principal"
          : ""
      }"
      onclick="abrirAbaPacotes('desativados')"
    >
      Pacotes desativados
    </button>
  </div>
`;

  const { data, error } = await supabaseClient
    .from("pacotes")
    .select("*")
.eq(
  "ativo",
  window.pacotesAbaAtual !==
    "desativados"
)
    .order("nome");

  if(error){
    lista.innerHTML = "<div class='card'>Erro ao carregar pacotes.</div>";
    return;
  }

  if(!data || data.length === 0){
    lista.innerHTML = "<div class='card'>Nenhum pacote cadastrado.</div>";
    return;
  }

  data.forEach((pacote)=>{

    lista.innerHTML += `
      <div class="card">
        <h3>${pacote.nome}</h3>
        <p>${dinheiro(pacote.valor)}</p>
        <small>Validade: ${pacote.validade_dias || 90} dias</small>

        <br><br>

        <button
  class="principal"
  onclick="abrirModalPacote(${pacote.id})"
>
  Editar
</button>

${
  pacote.ativo
    ? `
      <button onclick="venderPacote(${pacote.id})">
        Vender
      </button>
    `
    : ""
}

<button onclick="abrirCancelamentoPacote()">
  Cancelar créditos
</button>

<button
  type="button"
  onclick="alterarStatusPacote(${pacote.id}, ${pacote.ativo ? false : true})"
>
  ${pacote.ativo ? "Desativar" : "Ativar"}
</button>
      </div>
    `;

  });

}

async function carregarComandasAbertasCaixa(){

  const area =
    document.getElementById(
      "listaComandasAbertasCaixa"
    );

  if(!area) return;

  area.innerHTML =
    "Carregando comandas abertas...";

  const {
    data: comandas,
    error
  } = await supabaseClient
    .from("comandas")
    .select(`
      id,
      cliente_id,
      data,
      subtotal,
      desconto,
      total,
      status,
      cancelada,
      clientes(
        nome,
        telefone
      ),
      comanda_itens(
        id,
        tipo_item,
        descricao,
        quantidade,
        valor
      )
    `)
    .eq(
      "unidade_id",
      unidadeAtualId
    )
  .in(
  "status",
  [
    "Aberta",
    "Parcial"
  ]
)
    .or(
      "cancelada.eq.false,cancelada.is.null"
    )
    .order(
      "data",
      {
        ascending:true
      }
    )
    .order(
      "id",
      {
        ascending:true
      }
    );

  if(error){

    console.error(
      "Erro ao carregar comandas abertas:",
      error
    );

    area.innerHTML = `
      <div class="card">
        Não foi possível carregar as comandas abertas.
      </div>
    `;

    return;
  }

  if(!comandas || comandas.length === 0){

    area.innerHTML = `
      <div
        class="card"
        style="
          border-left:4px solid #2e8b57;
        "
      >
        Nenhuma comanda aberta.
      </div>
    `;

    return;
  }
  const clientesComandaIds =
  [
    ...new Set(
      comandas
        .map(comanda => comanda.cliente_id)
        .filter(Boolean)
    )
  ];

const datasComandas =
  [
    ...new Set(
      comandas
        .map(comanda => comanda.data)
        .filter(Boolean)
    )
  ];

const {
  data: agendamentosPendentes,
  error: erroAgendamentosPendentes
} = await supabaseClient
  .from("agendamentos")
  .select(`
    id,
    cliente_id,
    data,
    status
  `)
  .in(
    "cliente_id",
    clientesComandaIds
  )
  .in(
    "data",
    datasComandas
  );

if(erroAgendamentosPendentes){

  console.error(
    "Erro ao verificar serviços agendados:",
    erroAgendamentosPendentes
  );

  area.innerHTML = `
    <div class="card">
      Não foi possível verificar os serviços agendados.
    </div>
  `;

  return;
}

const chavesComServicoPendente =
  new Set(
    (agendamentosPendentes || [])
      .filter(agendamento => {

        const status =
          String(
            agendamento.status || ""
          )
            .trim()
            .toLowerCase();

        return ![
          "cancelado",
          "cancelada",
          "faltou",
          "reagendado",
          "reagendada",
          "finalizado",
          "finalizada"
        ].includes(status);

      })
      .map(agendamento =>
        `${
          agendamento.cliente_id
        }:${
          agendamento.data
        }`
      )
  );

const comandasParaReceber =
  comandas.filter(comanda =>
    !chavesComServicoPendente.has(
      `${
        comanda.cliente_id
      }:${
        comanda.data
      }`
    )
  );

if(comandasParaReceber.length === 0){

  area.innerHTML = `
    <div
      class="card"
      style="
        border-left:4px solid #2e8b57;
      "
    >
      Nenhuma comanda precisa ser recebida separadamente.
      As comandas abertas estão vinculadas a serviços agendados.
    </div>
  `;

  return;
}

  area.innerHTML =
  comandasParaReceber.map(comanda => {

      const itens =
        (comanda.comanda_itens || [])
          .map(item => {

            const tipo =
              item.tipo_item === "PRODUTO"
                ? "Produto"
                : "Serviço";

            return `
              <div
                style="
                  padding:7px 0;
                  border-bottom:1px solid #eee;
                "
              >
                <strong>
                  ${tipo}:
                </strong>

                ${
                  financeiroEscaparHTML(
                    item.descricao || "Item"
                  )
                }

                <span style="float:right;">
                  ${dinheiro(item.valor || 0)}
                </span>
              </div>
            `;

          })
          .join("");

      return `
        <div
          class="card"
          style="
            border-left:4px solid #e36b2c;
          "
        >
          <h3 style="margin-top:0;">
            ${
              financeiroEscaparHTML(
                comanda.clientes?.nome ||
                "Cliente não informada"
              )
            }
          </h3>

          <p>
            Comanda:
            <strong>#${comanda.id}</strong>
          </p>

          <p>
            Data:
            <strong>
              ${formatarDataComanda(comanda.data)}
            </strong>
          </p>

          <div style="margin:12px 0;">
            ${itens || "Nenhum item encontrado."}
          </div>

          <p
            style="
              font-size:18px;
              margin-top:14px;
            "
          >
            Total:
            <strong>
              ${dinheiro(comanda.total || 0)}
            </strong>
          </p>

          <div
            style="
              display:flex;
              gap:8px;
              flex-wrap:wrap;
              margin-top:14px;
            "
          >
            <button
              type="button"
              class="principal"
              onclick="
                abrirRecebimentoAgora(
                  ${comanda.id}
                )
              "
            >
              Receber agora
            </button>

            <button
              type="button"
              onclick="
                lancarComandaAReceber(
                  ${comanda.id}
                )
              "
            >
              Anotar para pagar depois
            </button>

            <button
              type="button"
              onclick="
                abrirComanda(
                  ${comanda.id}
                )
              "
            >
              Ver detalhes
            </button>
          </div>
        </div>
      `;

    }).join("");

}
async function carregarCaixas(){

  const lista = document.getElementById("listaCaixas");

  if(!lista) return;

  lista.innerHTML = "Carregando caixas...";

  try{

    /* =====================================================
       1. BUSCAR CAIXAS DA UNIDADE
    ===================================================== */

    const { data: caixas, error: erroCaixas } =
      await supabaseClient
        .from("caixas")
        .select("*")
        .eq("unidade_id", unidadeAtualId)
        .neq("status", "Excluído")
        .order("id", { ascending:false });

    if(erroCaixas){
      throw erroCaixas;
    }

    if(!caixas || caixas.length === 0){
      lista.innerHTML =
        "<div class='card'>Nenhum caixa encontrado.</div>";
      return;
    }


    /* =====================================================
       2. BUSCAR MOVIMENTAÇÕES DE CADA CAIXA

       A movimentação do caixa é a fonte usada aqui para:
       - pagamentos
       - reforços
       - sangrias
    ===================================================== */

    const movimentosPorCaixa = {};

    for(const caixa of caixas){

      const {
        data: movimentos,
        error: erroMovimentos
      } = await supabaseClient
        .from("caixa_movimentacoes")
        .select(`
          *,
          formas_pagamento(nome),
          comandas(
            id,
            status,
            cancelada,
            clientes(nome)
          )
        `)
        .eq("caixa_id", caixa.id)
        .order("id", { ascending:true });

      if(erroMovimentos){
        console.error(
          "Erro ao buscar movimentações do caixa:",
          erroMovimentos
        );
        throw erroMovimentos;
      }

      movimentosPorCaixa[String(caixa.id)] =
        movimentos || [];
    }


    /* =====================================================
       3. MONTAR CADA CAIXA
    ===================================================== */

    const htmlCaixas = caixas.map(caixa => {

      const movimentosCaixa =
        movimentosPorCaixa[String(caixa.id)] || [];


      /* ===================================================
         PAGAMENTOS VÁLIDOS
      =================================================== */

      const entradasPagamento =
        movimentosCaixa.filter(movimento => {

          if(movimento.cancelada === true){
            return false;
          }

          if(movimento.tipo !== "Entrada"){
            return false;
          }

          if(!movimento.forma_pagamento_id){
            return false;
          }

          if(movimento.comandas?.cancelada === true){
            return false;
          }

          const statusComanda =
            String(
              movimento.comandas?.status || ""
            )
            .trim()
            .toLowerCase();

          if(
            statusComanda === "cancelada" ||
            statusComanda === "cancelado"
          ){
            return false;
          }

          return true;
        });


      /* ===================================================
         REFORÇOS
      =================================================== */

      const reforcos =
        movimentosCaixa.filter(movimento =>
          movimento.tipo === "Entrada" &&
          !movimento.forma_pagamento_id &&
          movimento.cancelada !== true
        );


      /* ===================================================
         SANGRIAS
      =================================================== */

      const sangrias =
        movimentosCaixa.filter(movimento =>
          movimento.tipo === "Saída" &&
          movimento.cancelada !== true
        );


      /* ===================================================
         AGRUPAR PAGAMENTOS POR FORMA
      =================================================== */

      const porForma = {};

      entradasPagamento.forEach(movimento => {

        const forma =
          movimento.formas_pagamento?.nome ||
          "Forma não informada";

        const cliente =
          movimento.comandas?.clientes?.nome ||
          "Cliente não informado";

        if(!porForma[forma]){
          porForma[forma] = {
            total: 0,
            itens: []
          };
        }

        const valor =
          Number(movimento.valor || 0);

        porForma[forma].total += valor;

        porForma[forma].itens.push({
          cliente,
          valor
        });

      });


      /* ===================================================
         TOTAIS
      =================================================== */

      const totalPagamentos =
        entradasPagamento.reduce(
          (total, movimento) =>
            total + Number(movimento.valor || 0),
          0
        );


      const totalReforcos =
        reforcos.reduce(
          (total, movimento) =>
            total + Number(movimento.valor || 0),
          0
        );


      const totalSangrias =
        sangrias.reduce(
          (total, movimento) =>
            total + Number(movimento.valor || 0),
          0
        );


      /* ===================================================
         PAGAMENTOS EM DINHEIRO
      =================================================== */

      const totalDinheiroEntradas =
        entradasPagamento
          .filter(movimento => {

            const forma =
              String(
                movimento.formas_pagamento?.nome || ""
              )
              .trim()
              .toLowerCase();

            return forma.includes("dinheiro");

          })
          .reduce(
            (total, movimento) =>
              total + Number(movimento.valor || 0),
            0
          );


      /* ===================================================
         DINHEIRO FÍSICO NO CAIXA

         abertura
         + pagamentos em dinheiro
         + reforços
         - sangrias
      =================================================== */

      const totalDinheiro =
        Number(caixa.abertura || 0) +
        totalDinheiroEntradas +
        totalReforcos -
        totalSangrias;


      /* ===================================================
         MOVIMENTO FINANCEIRO

         pagamentos de todas as formas
         + reforços
         - sangrias
      =================================================== */

      const totalTodasFormas =
        totalPagamentos +
        totalReforcos -
        totalSangrias;


      /* ===================================================
         HTML
      =================================================== */

      return `

        <div class="caixa-card">

          <div
            class="caixa-resumo-topo"
            onclick="alternarDetalheCaixa(${caixa.id})"
          >

            <div>

              <h3>
                Caixa ${formatarDataComanda(caixa.data)}
              </h3>

              <small>
                ${caixa.status}
                •
                ${caixa.aberto_por || "Usuário não informado"}
              </small>

            </div>

          </div>


          <div class="caixa-acoes">

            ${
              caixa.status === "Aberto"
                ? `

                  ${
                    pode("caixa_reforco")
                      ? `
                        <button
                          class="principal"
                          onclick="abrirReforcoCaixa(${caixa.id})"
                        >
                          Reforço
                        </button>
                      `
                      : ""
                  }

                  ${
                    pode("caixa_sangria")
                      ? `
                        <button
                          onclick="abrirSangriaCaixa(${caixa.id})"
                        >
                          Sangria
                        </button>
                      `
                      : ""
                  }

                  ${
                    pode("caixa_fechar")
                      ? `
                        <button
                          onclick="abrirFechamentoCaixa(${caixa.id})"
                        >
                          Fechar caixa
                        </button>
                      `
                      : ""
                  }

                `
                : ""
            }


            ${
              pode("caixa_excluir")
                ? `
                  <button
                    onclick="excluirCaixa(${caixa.id})"
                  >
                    Excluir caixa
                  </button>
                `
                : ""
            }

          </div>


          <div
            id="detalheCaixa_${caixa.id}"
            class="caixa-detalhe"
          >


            <h3>Abertura do caixa</h3>

            <div class="caixa-linha">

              <span>Valor de abertura</span>

              <strong>
                ${dinheiro(caixa.abertura || 0)}
              </strong>

            </div>


            <h3>
              Entradas por forma de pagamento
            </h3>


            ${
              Object.keys(porForma).length

                ? Object.keys(porForma)
                    .map(forma => `

                      <div
                        style="margin-bottom:18px;"
                      >

                        <div class="caixa-linha">

                          <strong>
                            ${forma}
                          </strong>

                          <strong>
                            ${dinheiro(
                              porForma[forma].total
                            )}
                          </strong>

                        </div>


                        ${
                          porForma[forma]
                            .itens
                            .map(item => `

                              <div class="caixa-linha">

                                <small>
                                  ${item.cliente}
                                </small>

                                <span>
                                  ${dinheiro(item.valor)}
                                </span>

                              </div>

                            `)
                            .join("")
                        }

                      </div>

                    `)
                    .join("")

                : `
                    <p>
                      Nenhuma entrada de pagamento registrada.
                    </p>
                  `
            }


            <h3>Reforço</h3>

            ${
              reforcos.length

                ? reforcos.map(
                    movimento => `

                      <div class="caixa-linha">

                        <span>
                          ${
                            movimento.descricao ||
                            "Reforço de caixa"
                          }
                        </span>

                        <strong>
                          ${dinheiro(movimento.valor)}
                        </strong>

                      </div>

                    `
                  ).join("")

                : `
                    <p>
                      Nenhum reforço registrado.
                    </p>
                  `
            }


            <h3>Sangria</h3>

            ${
              sangrias.length

                ? sangrias.map(
                    movimento => `

                      <div class="caixa-linha">

                        <span>
                          ${
                            movimento.descricao ||
                            "Sangria de caixa"
                          }
                        </span>

                        <strong>
                          ${dinheiro(movimento.valor)}
                        </strong>

                      </div>

                    `
                  ).join("")

                : `
                    <p>
                      Nenhuma sangria registrada.
                    </p>
                  `
            }


            <h3>Resumo final</h3>


            <div class="caixa-linha">

              <span>
                Total em dinheiro
              </span>

              <strong>
                ${dinheiro(totalDinheiro)}
              </strong>

            </div>


            <div class="caixa-linha">

              <span>
                Total todas as formas de pagamento
              </span>

              <strong>
                ${dinheiro(totalTodasFormas)}
              </strong>

            </div>


            ${
              caixa.status === "Fechado"
                ? `

                  <div class="caixa-linha">

                    <span>
                      Fechamento informado
                    </span>

                    <strong>
                      ${dinheiro(caixa.fechamento || 0)}
                    </strong>

                  </div>


                  <div class="caixa-linha">

                    <span>
                      Diferença
                    </span>

                    <strong>
                      ${dinheiro(caixa.diferenca || 0)}
                    </strong>

                  </div>


                  ${
                    usuarioLogado?.perfil === "dono" ||
                    pode("caixa_reabrir")

                      ? `
                          <button
                            onclick="reabrirCaixa(${caixa.id})"
                          >
                            Reabrir caixa
                          </button>
                        `

                      : ""
                  }

                `
                : ""
            }

          </div>

        </div>

      `;

    }).join("");


    lista.innerHTML = htmlCaixas;


  }catch(erro){

    console.error(
      "Erro ao carregar caixa:",
      erro
    );

    lista.innerHTML = `
      <div class="card">
        Erro ao carregar o caixa:
        ${erro?.message || "erro desconhecido"}
      </div>
    `;

  }

}
async function abrirCaixa(){
  if(!pode("caixa_abrir")){
  alert("Você não tem permissão para abrir caixa.");
  return;
}

  const caixaAberto = await buscarCaixaAberto();

  if(caixaAberto){
    alert("Já existe um caixa aberto. Feche o caixa atual antes de abrir outro.");
    return;
  }

  abrirModal(`
    <h2>Abrir caixa</h2>

    <label>Valor de abertura</label>
    <input
      id="valorAberturaCaixa"
      type="number"
      min="0.01"
      step="0.01"
      placeholder="Ex: 300"
    >

    <button class="principal" onclick="confirmarAberturaCaixa()">
      Confirmar abertura
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}
async function buscarCaixaAberto(){

  const { data, error } = await supabaseClient
    .from("caixas")
    .select("*")
    .eq("unidade_id", unidadeAtualId)
    .eq("status", "Aberto")
    .order("id", { ascending:false })
    .limit(1)
    .maybeSingle();

  if(error){
    console.error(
      "Erro ao buscar caixa aberto:",
      error
    );

    throw error;
  }

  return data || null;
}
async function registrarEntradaCaixa(comandaId, formaPagamentoId, valor){

  const caixa = await buscarCaixaAberto();

  if(!caixa){
    alert("Não existe caixa aberto. Abra o caixa antes de faturar.");
    throw new Error("Caixa fechado");
  }

  const { error } = await supabaseClient
    .from("caixa_movimentacoes")
   .insert([{
  caixa_id: caixa.id,
  tipo: "Entrada",
  descricao: "Pagamento de atendimento",
  valor: Number(valor || 0),
  comanda_id: comandaId,
  forma_pagamento_id: formaPagamentoId,
  cancelada: false
}]);

  if(error){
    alert("Erro ao registrar entrada no caixa: " + error.message);
    throw error;
  }
}
async function abrirModalPacote(id = null){

  if(!id && !pode("pacotes_criar")){
    alert("Você não tem permissão para criar pacotes.");
    return;
  }

  if(id && !pode("pacotes_editar")){
    alert("Você não tem permissão para editar pacotes.");
    return;
  }

const servicos = await obterServicos();

let pacote = null;
let itensPacote = [];

  if(id){

    const pacoteResp = await supabaseClient
      .from("pacotes")
      .select("*")
      .eq("id", id)
      .single();

    pacote = pacoteResp.data;

    const itensResp = await supabaseClient
      .from("pacote_itens")
      .select("*")
      .eq("pacote_id", id);

    itensPacote = itensResp.data || [];
  }

  if(itensPacote.length === 0){
    itensPacote = [{
      servico_id: "",
      quantidade: 1,
      valor_sessao: 0
    }];
  }

  abrirModal(`
    <h2>${id ? "Editar pacote" : "Novo pacote"}</h2>

    <input id="pacoteId" type="hidden" value="${pacote?.id || ""}">

    <label>Nome do pacote</label>
    <input id="pacoteNome" value="${pacote?.nome || ""}" placeholder="Ex: Pacote Corporal Premium">

    <div id="itensPacoteArea">
      ${itensPacote.map((item, index)=>`
        <div class="card item-pacote" style="margin-bottom:15px;">
          <h3>Serviço ${index + 1}</h3>

          <label>Serviço</label>
          <select class="pacoteServicoItem" onchange="calcularTotalPacote()">
            <option value="">Selecione</option>
            ${servicos.map(servico=>`
              <option value="${servico.id}" ${String(item.servico_id || "") === String(servico.id) ? "selected" : ""}>
                ${servico.nome}
              </option>
            `).join("")}
          </select>

          <label>Quantidade de sessões</label>
          <input
            class="pacoteQuantidadeItem"
            type="number"
            min="1"
            value="${item.quantidade || 1}"
            oninput="calcularTotalPacote()"
          >

          <label>Valor por sessão</label>
          <input
            class="pacoteValorSessaoItem"
            type="number"
            min="0"
            value="${item.valor_sessao || 0}"
            oninput="calcularTotalPacote()"
          >
        </div>
      `).join("")}
    </div>

    <button type="button" onclick="adicionarItemPacote()">
      + Adicionar outro serviço
    </button>

    <label>Valor total do pacote</label>
    <input id="pacoteValor" type="number" value="${pacote?.valor || 0}" readonly>

    <label>Validade em dias</label>
    <input id="pacoteValidade" type="number" value="${pacote?.validade_dias || 90}">
    ${pode("pacotes_comissao") ? `
  <label>Comissão pela venda do pacote (%)</label>

  <input
    id="pacoteComissaoVenda"
    type="number"
    min="0"
    max="100"
    step="0.1"
    value="${
      Number(
        pacote?.comissao_venda_percentual || 0
      )
    }"
  >

  <small style="display:block;margin-top:4px;">
    Use 0% para não pagar comissão pela venda.
  </small>
` : ""}

    <button class="principal" onclick="salvarPacote()">
      Salvar pacote
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);

  window.servicosPacoteCache = servicos;
  calcularTotalPacote();
}
async function salvarPacote(){
  if(!pode("pacotes_criar")){
  alert("Você não tem permissão para criar ou editar pacotes.");
  return;
}

  const id = document.getElementById("pacoteId").value;

  const nome = document.getElementById("pacoteNome").value.trim();
  const valor = Number(document.getElementById("pacoteValor").value || 0);
  const validade = Number(document.getElementById("pacoteValidade").value || 90);

  const itens = Array.from(document.querySelectorAll(".item-pacote")).map(item=>({
    servico_id: Number(item.querySelector(".pacoteServicoItem").value),
    quantidade: Number(item.querySelector(".pacoteQuantidadeItem").value || 1),
    valor_sessao: Number(item.querySelector(".pacoteValorSessaoItem").value || 0)
  })).filter(item => item.servico_id && item.quantidade > 0);

  if(!nome){
    alert("Digite o nome do pacote.");
    return;
  }

  if(itens.length === 0){
    alert("Adicione pelo menos um serviço ao pacote.");
    return;
  }

 const dadosPacote = {
  unidade_id: unidadeAtualId,
  nome,
  valor,
  validade_dias: validade,
  ativo: true,

  ...(pode("pacotes_comissao")
    ? {
        comissao_venda_percentual:
          Number(
            document.getElementById(
              "pacoteComissaoVenda"
            )?.value || 0
          )
      }
    : {})
};

  let pacoteId = id;

  if(id){

    const atualizar = await supabaseClient
      .from("pacotes")
      .update(dadosPacote)
      .eq("id", id);

    if(atualizar.error){
      alert("Erro ao atualizar pacote: " + atualizar.error.message);
      return;
    }

    await supabaseClient
      .from("pacote_itens")
      .delete()
      .eq("pacote_id", id);

  }else{

    const criar = await supabaseClient
      .from("pacotes")
      .insert([dadosPacote])
      .select()
      .single();

    if(criar.error){
      alert("Erro ao criar pacote: " + criar.error.message);
      return;
    }

    pacoteId = criar.data.id;
  }

  const itensSalvar = itens.map(item=>({
    pacote_id: pacoteId,
    servico_id: item.servico_id,
    quantidade: item.quantidade,
    valor_sessao: item.valor_sessao
  }));

  const salvarItens = await supabaseClient
    .from("pacote_itens")
    .insert(itensSalvar);

  if(salvarItens.error){
    alert("Erro ao salvar serviços do pacote: " + salvarItens.error.message);
    return;
  }

  fecharModal();
  carregarPacotes();

  alert("Pacote salvo com sucesso.");
}
async function venderPacote(pacoteId){

  const clientes = await obterClientes();
  const formas = await obterFormasPagamento();

  const {
    data: vendedores,
    error: erroVendedores
  } = await supabaseClient
    .from("profissionais")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome");

  if(erroVendedores){
    console.error(
      "Erro ao carregar vendedores:",
      erroVendedores
    );

    alert("Erro ao carregar a lista de vendedores.");
    return;
  }

  const pacoteResp = await supabaseClient
    .from("pacotes")
    .select("*")
    .eq("id", pacoteId)
    .single();

  if(pacoteResp.error || !pacoteResp.data){
    console.error("Erro ao carregar pacote:", pacoteResp.error);
    alert("Não foi possível carregar este pacote.");
    return;
  }

  const itemResp = await supabaseClient
    .from("pacote_itens")
    .select(`
      id,
      pacote_id,
      servico_id,
      quantidade,
      servicos(nome)
    `)
    .eq("pacote_id", pacoteId);

  if(itemResp.error){
    console.error("Erro ao carregar itens:", itemResp.error);
    alert("Não foi possível carregar os serviços do pacote.");
    return;
  }

  const pacote = pacoteResp.data;
  const itens = itemResp.data || [];

  const descricaoItens = itens.length
    ? itens.map(item => `
        <div>
          ${item.servicos?.nome || "Serviço"}
          • ${item.quantidade || 0} sessões
        </div>
      `).join("")
    : `
        <div>
          Nenhum serviço cadastrado neste pacote.
        </div>
      `;

  abrirModal(`
    <h2>Vender pacote</h2>

    <p>
      <strong>${pacote.nome}</strong>
    </p>

    <div>
      ${descricaoItens}
    </div>

    <p>
      Valor:
      <strong>${dinheiro(pacote.valor)}</strong>
    </p>

    <label>Cliente</label>

<select
  id="vendaPacoteCliente"
  onchange="verificarCreditoVendaPacote()"
>
      <option value="">Selecione</option>

          ${(clientes || []).map(c => `
        <option value="${c.id}">
          ${financeiroEscaparHTML(c.nome)}
        </option>
      `).join("")}

    </select>

    <div
      style="
        display:grid;
        grid-template-columns:1fr 120px;
        gap:10px;
        margin-top:12px;
      "
    >
     ${
  Number(
    pacote.comissao_venda_percentual || 0
  ) > 0
    ? `
      <div>
        <label>Vendido por</label>

        <select id="vendaPacoteVendedor">
          <option value="">
            Selecione quem realizou a venda
          </option>

          ${(vendedores || []).map(vendedor => `
            <option value="${vendedor.id}">
              ${financeiroEscaparHTML(
                vendedor.nome
              )}
            </option>
          `).join("")}
        </select>

        <small style="display:block;margin-top:4px;color:#666;">
          Comissão configurada:
          ${
            Number(
              pacote.comissao_venda_percentual || 0
            )
          }%
        </small>
      </div>
    `
    : `
      <input
        id="vendaPacoteVendedor"
        type="hidden"
        value=""
      >
    `
}

      <input
  id="vendaPacoteComissaoPercentual"
  type="hidden"
  value="${
    Number(
      pacote.comissao_venda_percentual || 0
    )
  }"
>
    </div>

    <label>Tipo de recebimento</label>

    <select
      id="vendaPacoteTipoRecebimento"
      onchange="alterarTipoRecebimentoPacote()"
    >
      <option value="receber_agora">
        Receber agora
      </option>

      <option value="a_receber">
        Anotar para pagar depois
      </option>
    </select>

    <div id="areaPagamentoVendaPacote">
<div
  id="creditoDisponivelVendaPacote"
  style="display:none;"
></div>

<label>Formas de pagamento</label>

<div id="areaPagamentosVendaPacote">

  <div class="linha-pagamento-pacote">

    <select class="vendaPacoteForma">
      <option value="">Forma</option>

      ${formas.map(f=>`
        <option
          value="${f.id}"
          data-nome="${f.nome}"
        >
          ${f.nome}
        </option>
      `).join("")}

    </select>

    <input
      class="vendaPacoteValorPagamento"
      type="number"
      min="0"
      step="0.01"
      placeholder="Valor"
    >

  </div>

</div>

<button
  type="button"
  onclick="adicionarPagamentoVendaPacote()"
>
  + Adicionar forma de pagamento
</button>

    </div>

    <button
      type="button"
      class="principal"
      onclick="confirmarVendaPacote(${pacote.id})"
    >
      Confirmar venda
    </button>

    <button
      type="button"
      onclick="fecharModal()"
    >
      Cancelar
    </button>
  `);
}
function adicionarPagamentoVendaPacote(){

  const area =
    document.getElementById(
      "areaPagamentosVendaPacote"
    );

  if(!area) return;

  const primeira =
    area.querySelector(
      ".linha-pagamento-pacote"
    );

  if(!primeira) return;

  const nova =
    primeira.cloneNode(true);

  nova.querySelector(
    ".vendaPacoteForma"
  ).value = "";

  nova.querySelector(
    ".vendaPacoteValorPagamento"
  ).value = "";

  area.appendChild(nova);
}
async function verificarCreditoVendaPacote(){

  const clienteId =
    Number(
      document.getElementById(
        "vendaPacoteCliente"
      )?.value || 0
    );

  const area =
    document.getElementById(
      "creditoDisponivelVendaPacote"
    );

  if(!area) return;

  area.innerHTML = "";
  area.style.display = "none";

  if(!clienteId) return;

  const credito =
    await buscarCreditoDisponivelCliente(
      clienteId
    );

  if(credito.saldo <= 0){
    return;
  }

  area.style.display = "block";

 area.innerHTML = `

  <div style="
    border:2px solid #111;
    border-radius:14px;
    padding:16px;
    margin:16px 0;
    background:#fafafa;
  ">

    <div style="
      font-size:12px;
      font-weight:700;
      letter-spacing:1px;
    ">
      CRÉDITO DISPONÍVEL
    </div>

    <div style="
      font-size:26px;
      font-weight:700;
      margin-top:4px;
    ">
      ${dinheiro(credito.saldo)}
    </div>

    <label style="
      display:flex;
      align-items:center;
      gap:8px;
      margin-top:14px;
      font-weight:600;
      cursor:pointer;
    ">

      <input
        type="checkbox"
        id="usarCreditoVendaPacote"
        onchange="alterarUsoCreditoVendaPacote()"
        style="
          width:18px;
          height:18px;
        "
      >

      Usar crédito nesta venda

    </label>

    <div
      id="areaValorCreditoVendaPacote"
      style="display:none; margin-top:12px;"
    >

      <label>
        Valor do crédito a utilizar
      </label>

      <input
        id="valorCreditoVendaPacote"
        type="number"
        min="0"
        step="0.01"
        max="${credito.saldo}"
        placeholder="0,00"
      >

      <small style="
        display:block;
        margin-top:5px;
        color:#666;
      ">
        Saldo disponível: ${dinheiro(credito.saldo)}
      </small>

    </div>

  </div>
`;
}
async function alterarUsoCreditoVendaPacote(){

  const marcado =
    document.getElementById("usarCreditoVendaPacote")
      ?.checked;

  const area =
    document.getElementById("areaValorCreditoVendaPacote");

  const campo =
    document.getElementById("valorCreditoVendaPacote");

  if(!area || !campo) return;

  if(!marcado){

    area.style.display = "none";
    campo.value = "";

    return;
  }

  area.style.display = "block";

  const clienteId =
    Number(
      document.getElementById("vendaPacoteCliente")
        ?.value || 0
    );

  if(!clienteId) return;

  const credito =
    await buscarCreditoDisponivelCliente(clienteId);

  const valorPacote =
    Number(
      window.pacoteVendaAtual?.valor || 0
    );

  const valorUsar =
    Math.min(
      credito.saldo,
      valorPacote
    );

  campo.value =
    valorUsar.toFixed(2);

}
function alterarTipoRecebimentoPacote(){

  const tipo =
    document.getElementById("vendaPacoteTipoRecebimento")?.value;

  const area =
    document.getElementById("areaPagamentoVendaPacote");

  if(!area) return;

  area.style.display =
    tipo === "receber_agora"
      ? "block"
      : "none";
}
async function verificarPacoteDisponivel(contexto = null){

  const clienteId = Number(
    document.getElementById("agCliente")?.value || 0
  );

  const obterServicoId = () => Number(
    contexto
      ? contexto.querySelector('[data-seq="servico"]').value
      : document.getElementById("agServico")?.value || 0
  );

  const servicoId = obterServicoId();

  const area = contexto
    ? contexto.querySelector('[data-seq="pacote"]')
    : document.getElementById("areaPacoteAgendamento");

  if(!area) return;

  // Identifica esta consulta para ignorar respostas antigas.
  const consulta = String(
    (Number(area.dataset.consulta) || 0) + 1
  );

  area.dataset.consulta = consulta;
  area.replaceChildren();

  if(!clienteId || !servicoId) return;

  const { data, error } = await supabaseClient
    .from("pacotes_clientes")
    .select(`
      *,
      pacotes(nome),
      pacotes_saldos(
        id,
        servico_id,
        quantidade_total,
        quantidade_usada,
        cancelado
      )
    `)
    .eq("cliente_id", clienteId)
    .eq("ativo", true)
    .eq("status", "Ativo");

  if(error || !data) return;

  if(
    !area.isConnected ||
    area.dataset.consulta !== consulta ||
    Number(document.getElementById("agCliente")?.value) !== clienteId ||
    obterServicoId() !== servicoId
  ){
    return;
  }

  let pacoteEncontrado = null;
  let saldoEncontrado = null;

  data.forEach(pacote => {

    (pacote.pacotes_saldos || []).forEach(saldo => {

      const restante =
        Number(saldo.quantidade_total || 0) -
        Number(saldo.quantidade_usada || 0);

      if(
        String(saldo.servico_id) === String(servicoId) &&
        restante > 0 &&
        saldo.cancelado !== true
      ){
        pacoteEncontrado = pacote;
        saldoEncontrado = saldo;
      }
    });
  });

  if(!saldoEncontrado) return;

  const restante =
    Number(saldoEncontrado.quantidade_total || 0) -
    Number(saldoEncontrado.quantidade_usada || 0);

  const card = document.createElement("div");

  card.className = "card";
  card.style.marginBottom = "15px";

  const titulo = document.createElement("h3");
  titulo.textContent = "Pacote disponível";

  const nome = document.createElement("p");
  nome.textContent =
    pacoteEncontrado.pacotes?.nome || "Pacote";

  const informacao = document.createElement("small");
  informacao.textContent =
    `Saldo restante: ${restante} sessão(ões)`;

  const label = document.createElement("label");

  label.style.cssText = `
    display:flex;
    gap:10px;
    align-items:center;
    margin-top:12px;
  `;

  const checkbox = document.createElement("input");

  checkbox.type = "checkbox";

  checkbox.id = contexto
    ? "agUsarPacoteExtra" + contexto.dataset.indice
    : "agUsarPacote";

  checkbox.style.cssText =
    "width:auto;height:auto;margin:0;";

  checkbox.dataset.clienteId = String(clienteId);
  checkbox.dataset.servicoId = String(servicoId);

  checkbox.dataset.pacoteClienteId =
    String(pacoteEncontrado.id);

  checkbox.dataset.pacoteSaldoId =
    String(saldoEncontrado.id);

  checkbox.onchange = () => {

    if(contexto){
      alternarPacoteServicoSequencia(checkbox);
    }else{
      alternarUsoPacoteAgenda();
      atualizarResumoServicosSequencia();
    }
  };

  label.append(
    checkbox,
    document.createTextNode("Usar pacote neste atendimento")
  );

  card.append(titulo, nome, informacao, label);
  area.appendChild(card);
}

async function confirmarVendaPacote(pacoteId){

  const clienteId = Number(
    document.getElementById("vendaPacoteCliente")?.value || 0
  );

   const tipoRecebimento =
    document.getElementById(
      "vendaPacoteTipoRecebimento"
    )?.value;

  const vendedorId = Number(
    document.getElementById(
      "vendaPacoteVendedor"
    )?.value || 0
  );

  const percentualComissaoVenda = Number(
    document.getElementById(
      "vendaPacoteComissaoPercentual"
    )?.value || 0
  );

  if(
    vendedorId &&
    (
      percentualComissaoVenda <= 0 ||
      percentualComissaoVenda > 100
    )
  ){
    alert(
      "Informe uma comissão de venda maior que 0% e menor ou igual a 100%."
    );
    return;
  }

  if(
    !vendedorId &&
    percentualComissaoVenda > 0
  ){
    alert(
      "Selecione quem realizou a venda do pacote."
    );
    return;
  }

  if(!clienteId){
    alert("Selecione a cliente.");
    return;
  }

  if(!tipoRecebimento){
    alert("Selecione o tipo de recebimento.");
    return;
  }


  // =========================
  // BUSCA PACOTE E ITENS
  // =========================

  const [pacoteResp, itensResp] = await Promise.all([

    supabaseClient
      .from("pacotes")
      .select("*")
      .eq("id", pacoteId)
      .single(),

    supabaseClient
      .from("pacote_itens")
      .select("*")
      .eq("pacote_id", pacoteId)

  ]);

  if(pacoteResp.error){
    alert("Erro ao buscar pacote: " + pacoteResp.error.message);
    return;
  }

  if(itensResp.error){
    alert("Erro ao buscar itens do pacote: " + itensResp.error.message);
    return;
  }

  const pacote = pacoteResp.data;
  const itens = itensResp.data || [];

  if(!pacote){
    alert("Pacote não encontrado.");
    return;
  }

  if(itens.length === 0){
    alert("Este pacote não possui serviços cadastrados.");
    return;
  }

  const valorPacote =
    Number(pacote.valor || 0);

  const valorComissaoVenda =
    vendedorId
      ? Number(
          (
            valorPacote *
            (percentualComissaoVenda / 100)
          ).toFixed(2)
        )
      : 0;


  // =========================
  // CRÉDITO DA CLIENTE
  // =========================

  const usarCredito =
    document.getElementById("usarCreditoVendaPacote")?.checked === true;

  let valorCredito = 0;

  if(usarCredito){

    valorCredito = Number(
      document.getElementById("valorCreditoVendaPacote")?.value || 0
    );

    if(valorCredito <= 0){
      alert("Informe quanto do crédito deseja utilizar.");
      return;
    }

    const credito =
      await buscarCreditoDisponivelCliente(clienteId);

    if(valorCredito > credito.saldo){
      alert(
        `Crédito insuficiente. Saldo disponível: ${dinheiro(credito.saldo)}`
      );
      return;
    }

    if(valorCredito > valorPacote){
      alert("O crédito utilizado não pode ser maior que o valor do pacote.");
      return;
    }

  }


  // =========================
  // OUTRAS FORMAS
  // =========================

  const pagamentosInformados = Array.from(
    document.querySelectorAll(".linha-pagamento-pacote")
  )
    .map(linha => {

      const select =
        linha.querySelector(".vendaPacoteForma");

      const input =
        linha.querySelector(".vendaPacoteValorPagamento");

      return {
        formaPagamentoId:
          Number(select?.value || 0),

        formaNome:
          select?.selectedOptions?.[0]?.dataset?.nome || "",

        valor:
          Number(input?.value || 0)
      };

    })
    .filter(
      pagamento =>
        pagamento.formaPagamentoId &&
        pagamento.valor > 0
    );


  const totalOutrasFormas =
    pagamentosInformados.reduce(
      (soma, pagamento) =>
        soma + Number(pagamento.valor || 0),
      0
    );

  const restante =
    Number(
      (valorPacote - valorCredito).toFixed(2)
    );


  // =========================
  // VALIDA PAGAMENTO
  // =========================

  if(tipoRecebimento === "receber_agora"){

    if(
      Number(totalOutrasFormas.toFixed(2)) !==
      Number(restante.toFixed(2))
    ){

      alert(
        `Falta distribuir ${dinheiro(restante)} nas formas de pagamento.`
      );

      return;
    }

  }


  // =========================
  // CAIXA
  // =========================

  let caixa = null;

  if(
    tipoRecebimento === "receber_agora" &&
    totalOutrasFormas > 0
  ){

    caixa = await buscarCaixaAberto();

    if(!caixa){
      alert(
        "Não existe caixa aberto. Abra o caixa antes de receber o pagamento."
      );
      return;
    }

  }


  // =========================
  // CRIA PACOTE DA CLIENTE
  // =========================

  const validade = new Date();

  validade.setDate(
    validade.getDate() +
    Number(pacote.validade_dias || 90)
  );

  const pacoteClienteResp =
    await supabaseClient
            .from("pacotes_clientes")
      .insert([{
        cliente_id:
          clienteId,

        pacote_id:
          pacoteId,

        data_compra:
          formatarDataISO(new Date()),

        validade:
          formatarDataISO(validade),

        vendedor_id:
          vendedorId || null,

        comissao_venda_percentual:
          vendedorId
            ? percentualComissaoVenda
            : 0,

        comissao_venda_valor:
          vendedorId
            ? valorComissaoVenda
            : 0,

        ativo:
          true,

        status:
          "Ativo"
      }])
      .select()
      .single();

  if(pacoteClienteResp.error){
    alert(
      "Erro ao vender pacote: " +
      pacoteClienteResp.error.message
    );
    return;
  }

  const pacoteCliente =
    pacoteClienteResp.data;


  // =========================
  // CRIA SALDOS DO PACOTE
  // =========================

  const saldosSalvar =
    itens.map(item => ({
      pacote_cliente_id: pacoteCliente.id,
      servico_id: item.servico_id,
      quantidade_total: item.quantidade,
      quantidade_usada: 0,
      valor_sessao: item.valor_sessao || 0,
      cancelado: false
    }));

  const saldoResp =
    await supabaseClient
      .from("pacotes_saldos")
      .insert(saldosSalvar);

  if(saldoResp.error){
    alert(
      "Erro ao criar saldos do pacote: " +
      saldoResp.error.message
    );
    return;
  }


  // =========================
  // CRIA COMANDA
  // =========================

  const comandaResp =
    await supabaseClient
      .from("comandas")
      .insert([{
        unidade_id: unidadeAtualId,
        cliente_id: clienteId,
        data: formatarDataISO(new Date()),
        subtotal: valorPacote,
        desconto: 0,
        total: valorPacote,

        status:
          tipoRecebimento === "receber_agora"
            ? "Fechada"
            : "A Receber",

        forma_origem: "pacote",
        cancelada: false
      }])
      .select()
      .single();

  if(comandaResp.error){
    alert(
      "Erro ao criar comanda do pacote: " +
      comandaResp.error.message
    );
    return;
  }

    const comanda = comandaResp.data;


  // LIGA O PACOTE DA CLIENTE À COMANDA DA VENDA
  const {
    error: erroVincularPacoteComanda
  } = await supabaseClient
    .from("pacotes_clientes")
    .update({
      comanda_id:
        comanda.id
    })
    .eq(
      "id",
      pacoteCliente.id
    );

  if(erroVincularPacoteComanda){

    console.error(
      "Erro ao vincular pacote à comanda:",
      erroVincularPacoteComanda
    );

    alert(
      "A venda foi criada, mas ocorreu um erro ao vincular o pacote à comanda: " +
      erroVincularPacoteComanda.message
    );

    return;
  }


  // =========================
  // RECEBER AGORA
  // =========================

  if(tipoRecebimento === "receber_agora"){


    // -------------------------
    // USA CRÉDITO
    // -------------------------

    if(valorCredito > 0){

      await consumirCreditoCliente(
        clienteId,
        valorCredito,
        "PACOTE",
        comanda.id
      );

    }


    // -------------------------
    // OUTRAS FORMAS
    // -------------------------

    if(pagamentosInformados.length > 0){

      const pagamentosBanco =
        pagamentosInformados.map(pagamento => ({
          comanda_id: comanda.id,
          forma_pagamento_id:
            pagamento.formaPagamentoId,
          valor:
            pagamento.valor,
          data:
            formatarDataISO(new Date())
        }));

      const pagamentoResp =
        await supabaseClient
          .from("pagamentos")
          .insert(pagamentosBanco);

      if(pagamentoResp.error){
        alert(
          "Erro ao registrar pagamento: " +
          pagamentoResp.error.message
        );
        return;
      }


      // FINANCEIRO SOMENTE DO DINHEIRO NOVO

      const lancamentos =
        pagamentosInformados.map(
          pagamento => ({
            unidade_id: unidadeAtualId,
            tipo: "RECEBIMENTO",
            origem: "PACOTE",
            origem_id: comanda.id,
            cliente_id: clienteId,
            caixa_id: caixa?.id || null,
            forma_pagamento_id:
              pagamento.formaPagamentoId,
            valor:
              pagamento.valor,
            data:
              new Date().toISOString(),
            usuario_id:
              usuarioLogado?.id || null,
            status: "ATIVO",
            observacao:
              `Venda do pacote: ${pacote.nome}`
          })
        );

      const financeiroResp =
        await supabaseClient
          .from("financeiro_lancamentos")
          .insert(lancamentos);

      if(financeiroResp.error){
        alert(
          "Erro ao registrar financeiro: " +
          financeiroResp.error.message
        );
        return;
      }


      // CAIXA SOMENTE DO DINHEIRO NOVO

      await Promise.all(

        pagamentosInformados.map(
          pagamento =>
            registrarEntradaCaixa(
              comanda.id,
              pagamento.formaPagamentoId,
              pagamento.valor
            )
        )

      );

    }


  }else{


    // =========================
    // A RECEBER
    // =========================

    const pendenciaResp =
      await supabaseClient
        .from("financeiro_lancamentos")
        .insert([{
          unidade_id: unidadeAtualId,
          tipo: "PENDENCIA",
          origem: "PACOTE",
          origem_id: comanda.id,
          cliente_id: clienteId,
          forma_pagamento_id: null,
          valor: valorPacote,
          data: new Date().toISOString(),
          usuario_id:
            usuarioLogado?.id || null,
          status: "ATIVO",
          observacao:
            `Pacote anotado para pagar depois: ${pacote.nome}`
        }]);

    if(pendenciaResp.error){
      alert(
        "Erro ao registrar pendência: " +
        pendenciaResp.error.message
      );
      return;
    }

  }


  // =========================
  // ATUALIZA TELAS
  // =========================

  fecharModal();

  Promise.all([
    carregarPacotes(),
    carregarComandas(),
    carregarPendenciasFinanceiras()
  ]).catch(console.error);


  if(valorCredito > 0){

    const creditoDepois =
      await buscarCreditoDisponivelCliente(
        clienteId
      );

    alert(
      "Pacote vendido com sucesso.\n\n" +
      `Crédito utilizado: ${dinheiro(valorCredito)}\n` +
      `Saldo de crédito: ${dinheiro(creditoDepois.saldo)}`
    );

  }else{

    alert(
      tipoRecebimento === "receber_agora"
        ? "Pacote vendido e pagamento registrado."
        : "Pacote vendido e lançado como A Receber."
    );

  }

}
function alternarUsoPacoteAgenda(){

  const checkbox = document.getElementById("agUsarPacote");

  if(!checkbox) return;

  if(checkbox.checked){

    document.getElementById("agValor").dataset.valorOriginal =
      document.getElementById("agValor").value;

    document.getElementById("agDesconto").dataset.valorOriginal =
      document.getElementById("agDesconto").value;

    document.getElementById("agValor").value = 0;
    document.getElementById("agDesconto").value = 0;
    document.getElementById("agTotal").value = 0;

  }else{

    const valorOriginal =
      document.getElementById("agValor").dataset.valorOriginal || 0;

    const descontoOriginal =
      document.getElementById("agDesconto").dataset.valorOriginal || 0;

    document.getElementById("agValor").value = valorOriginal;
    document.getElementById("agDesconto").value = descontoOriginal;

    calcularTotalAgendamento();

  }

}

async function consumirSaldoPacoteAgendamento(agendamento){

  if(!agendamento.usar_pacote || !agendamento.pacote_saldo_id){
    return;
  }

  const { data: saldo, error } = await supabaseClient
    .from("pacotes_saldos")
    .select("*")
    .eq("id", agendamento.pacote_saldo_id)
    .single();

  if(error || !saldo){
    alert("Erro ao localizar saldo do pacote.");
    throw new Error("Saldo não encontrado");
  }

  const restante =
    Number(saldo.quantidade_total || 0) -
    Number(saldo.quantidade_usada || 0);

  if(restante <= 0){
    alert("Este pacote não possui saldo disponível.");
    throw new Error("Saldo insuficiente");
  }

  const atualizar = await supabaseClient
    .from("pacotes_saldos")
    .update({
      quantidade_usada: Number(saldo.quantidade_usada || 0) + 1
    })
    .eq("id", saldo.id);

  if(atualizar.error){
    alert("Erro ao consumir saldo do pacote: " + atualizar.error.message);
    throw atualizar.error;
  }
}
function preencherDadosServicoAgendamento(){

  const servicoId = document.getElementById("agServico")?.value;

  if(!servicoId) return;

  const servico = servicosAgendamentoCache.find(s =>
    String(s.id) === String(servicoId)
  );

  if(!servico) return;

  const campoDuracao = document.getElementById("agDuracao");
  const campoValor = document.getElementById("agValor");
  const campoDesconto = document.getElementById("agDesconto");
  const campoTipoDesconto = document.getElementById("agTipoDesconto");

  if(campoDuracao){
    campoDuracao.value = servico.duracao || 30;
  }

  if(campoValor){
    campoValor.value = Number(servico.valor || 0);
  }

  if(campoDesconto && !campoDesconto.value){
    campoDesconto.value = 0;
  }

  if(campoTipoDesconto && !campoTipoDesconto.value){
    campoTipoDesconto.value = "valor";
  }

  calcularTotalAgendamento();
}

function calcularTotalAgendamento(){

  const valor = Number(document.getElementById("agValor")?.value || 0);
  const desconto = Number(document.getElementById("agDesconto")?.value || 0);
  const tipo = document.getElementById("agTipoDesconto")?.value || "valor";

  let descontoFinal = tipo === "porcentagem"
    ? valor * (desconto / 100)
    : desconto;

  const total = Math.max(valor - descontoFinal, 0);

  document.getElementById("agTotal").value = total.toFixed(2);
  atualizarResumoServicosSequencia();
}
function horarioParaMinutos(horario){
  const [h, m] = horario.split(":").map(Number);
  return (h * 60) + m;
}

function horariosConflitam(inicioA, duracaoA, inicioB, duracaoB){
  const startA = horarioParaMinutos(inicioA);
  const endA = startA + Number(duracaoA || 30);

  const startB = horarioParaMinutos(inicioB);
  const endB = startB + Number(duracaoB || 30);

  return startA < endB && endA > startB;
}

async function existeConflitoAgendamento(dados, idIgnorar = null){

  const { data, error } = await supabaseClient
    .from("agendamentos")
    .select("id, data, horario, duracao, status, cliente_id")
    .eq("unidade_id", dados.unidade_id)
    .eq("profissional_id", dados.profissional_id)
    .eq("data", dados.data)
    .neq("status", "Cancelado");

  if(error){
    console.error("Erro ao verificar conflito de agenda:", error);
    alert("Erro ao verificar disponibilidade do horário.");
    return true;
  }

  const agendamentos = data || [];

  return agendamentos.some(ag => {
    if(idIgnorar && Number(ag.id) === Number(idIgnorar)) return false;

    return horariosConflitam(
      dados.horario,
      dados.duracao,
      ag.horario,
      ag.duracao
    );
  });
}
async function salvarAgendamento(){
    if(
    !document.getElementById("agendamentoId")?.value &&
    document.querySelector(
      "#agServicosExtras .ag-servico-extra"
    )
  ){
    return salvarAgendamentosEmSequencia();
  }

  const id = document.getElementById("agendamentoId").value;

  if(!id && !pode("agenda_criar")){
    alert("Você não tem permissão para criar agendamentos.");
    return;
  }

  if(id && !pode("agenda_editar")){
    alert("Você não tem permissão para editar agendamentos.");
    return;
  }
  const checkboxPacote = document.getElementById("agUsarPacote");

  const repetirAte = document.getElementById("agRepetirAte")?.value || "";
  const intervaloDias = Number(document.getElementById("agIntervaloRepeticao")?.value || 7);
  const repetir = repetirAte !== "";

  const dados = {
    unidade_id: unidadeAtualId,
    cliente_id: Number(document.getElementById("agCliente").value),
    profissional_id: Number(document.getElementById("agProfissional").value),
    data: document.getElementById("agData").value,
    horario: document.getElementById("agHorario").value,
    servico_id: Number(document.getElementById("agServico").value),
    duracao: Number(document.getElementById("agDuracao").value || 30),
    valor: Number(document.getElementById("agValor").value || 0),
    desconto: Number(document.getElementById("agDesconto").value || 0),
    tipo_desconto: document.getElementById("agTipoDesconto").value,
    total: Number(document.getElementById("agTotal").value || 0),
    status: document.getElementById("agStatus").value,
    observacoes: document.getElementById("agObservacoes").value.trim(),
    usar_pacote: checkboxPacote?.checked || false,
    pacote_cliente_id: checkboxPacote?.checked ? Number(checkboxPacote.dataset.pacoteClienteId) : null,
    pacote_saldo_id: checkboxPacote?.checked ? Number(checkboxPacote.dataset.pacoteSaldoId) : null
  };

  if(!dados.cliente_id){
    alert("Selecione uma cliente.");
    return;
  }

  if(!dados.profissional_id){
    alert("Selecione um profissional.");
    return;
  }

  if(!dados.servico_id){
    alert("Selecione um serviço.");
    return;
  }
  if((id || !repetir) && politica("agenda.bloquear_conflito_profissional", true)){

  const temConflito = await existeConflitoAgendamento(dados, id || null);

  if(temConflito){
    alert("Este horário já está ocupado para este profissional. Escolha outro horário.");
    return;
  }

}
  let resposta;
  const datasSalvasRecorrencia = [];
  const conflitosRecorrencia = [];
  let erroRecorrencia = null;

  if(id){

    const agendamentoAtualResp = await supabaseClient
      .from("agendamentos")
      .select("*")
      .eq("id", id)
      .single();

    const agendamentoAtual = agendamentoAtualResp.data;

    let modo = "unico";

    if(agendamentoAtual?.recorrencia_id){

      const escolha = prompt(
        "Este é um agendamento recorrente.\n\nDigite:\n1 - Alterar apenas este horário\n2 - Alterar este e todos os futuros"
      );

      if(escolha === "2"){
        modo = "futuros";
      }else if(escolha !== "1"){
        return;
      }

    }

  if(modo === "futuros"){

  /*
  ==================================================
  ALTERAR ESTE E TODOS OS FUTUROS

  Mantém cada ocorrência na sua própria data.
  Se a data da ocorrência atual mudou, desloca
  toda a série futura pela mesma quantidade de dias.
  ==================================================
  */

  const {
    data: agendamentosFuturos,
    error: erroFuturos
  } =
    await supabaseClient
      .from("agendamentos")
      .select("*")
      .eq(
        "recorrencia_id",
        agendamentoAtual.recorrencia_id
      )
      .gte(
        "data",
        agendamentoAtual.data
      )
      .order(
        "data",
        { ascending: true }
      );


  if(erroFuturos){

    alert(
      "Erro ao buscar os agendamentos recorrentes: " +
      erroFuturos.message
    );

    return;
  }


  if(
    !agendamentosFuturos ||
    agendamentosFuturos.length === 0
  ){

    alert(
      "Nenhum agendamento futuro foi encontrado."
    );

    return;
  }


  /*
  ==================================================
  CALCULA SE HOUVE MUDANÇA DE DATA

  Exemplo:
  estava 15/08 e mudou para 16/08
  deslocamento = +1 dia

  Então:
  15/08 -> 16/08
  22/08 -> 23/08
  29/08 -> 30/08
  ==================================================
  */

  const dataOriginal =
    new Date(
      agendamentoAtual.data +
      "T00:00:00"
    );


  const novaData =
    new Date(
      dados.data +
      "T00:00:00"
    );


  const diferencaDias =
    Math.round(
      (
        novaData.getTime() -
        dataOriginal.getTime()
      )
      /
      86400000
    );


  /*
  ==================================================
  ATUALIZA UM POR UM

  Isso é essencial:
  NÃO fazemos mais .update(dados) na série inteira,
  porque isso colocava todos na mesma data.
  ==================================================
  */

const alteracoesSerie = [];

for(const agendamentoFuturo of agendamentosFuturos){

  const dataAntiga = new Date(
    agendamentoFuturo.data + "T00:00:00"
  );

  dataAntiga.setDate(
    dataAntiga.getDate() + diferencaDias
  );

  alteracoesSerie.push({
    id: agendamentoFuturo.id,

    dados: {
      unidade_id: dados.unidade_id,
      cliente_id: dados.cliente_id,
      profissional_id: dados.profissional_id,
      servico_id: dados.servico_id,

      data: formatarDataISO(dataAntiga),
      horario: dados.horario,
      duracao: dados.duracao,

      valor: dados.valor,
      desconto: dados.desconto,
      tipo_desconto: dados.tipo_desconto,
      total: dados.total,

      status: dados.status,
      observacoes: dados.observacoes,

      usar_pacote: dados.usar_pacote,
      pacote_cliente_id: dados.pacote_cliente_id,
      pacote_saldo_id: dados.pacote_saldo_id
    }
  });
}

const { error: erroAtualizacao } =
  await supabaseClient.rpc(
    "atualizar_serie_agendamentos",
    {
      p_alteracoes: alteracoesSerie
    }
  );

if(erroAtualizacao){

  console.error(erroAtualizacao);

  alert(
    "Nenhum agendamento da série foi alterado.\n\n" +
    erroAtualizacao.message
  );

  return;
}

resposta = {
  error: null
};


}else{

  /*
  ==================================================
  ALTERAR SOMENTE ESTE AGENDAMENTO
  ==================================================
  */

  resposta =
    await supabaseClient
      .from("agendamentos")
      .update(dados)
      .eq(
        "id",
        id
      );

}

  }else{

    const agendamentosParaInserir = [];

    if(repetir){

      if(!Number.isInteger(intervaloDias) || intervaloDias <= 0){
        alert("Informe um intervalo válido.");
        return;
      }

      const inicio = new Date(dados.data + "T00:00:00");
      const fim = new Date(repetirAte + "T00:00:00");

      if(!Number.isFinite(inicio.getTime()) || !Number.isFinite(fim.getTime()) || fim <= inicio){
        alert("A data final da repetição precisa ser depois da data inicial.");
        return;
      }

      const recorrenciaId = gerarIdRecorrencia();

      let dataAtual = new Date(inicio);

      while(dataAtual <= fim){
        agendamentosParaInserir.push({
          ...dados,
          data: formatarDataISO(dataAtual),
          status: "Agendado",
          recorrencia_id: recorrenciaId,
          recorrencia_ativa: true,
          recorrencia_frequencia: "personalizada",
          recorrencia_intervalo_dias: intervaloDias,
          recorrencia_ate: repetirAte
        });

        dataAtual.setDate(dataAtual.getDate() + intervaloDias);
      }

    }else{

      agendamentosParaInserir.push(dados);

    }

    if(!repetir){
      resposta = await supabaseClient.from("agendamentos").insert(agendamentosParaInserir);
    }else{
      if(window.salvandoRecorrenciaAgenda) return;
      window.salvandoRecorrenciaAgenda=true;
      try{
        for(const ocorrencia of agendamentosParaInserir){
          let erro;
          try{
            ({error:erro}=await supabaseClient.from("agendamentos").insert(ocorrencia));
          }catch(e){erro=e;}
          if(!erro){datasSalvasRecorrencia.push(ocorrencia.data);continue;}
          if(erroDeHorarioOcupadoAgenda(erro)){
            conflitosRecorrencia.push(formatarDataComanda(ocorrencia.data)+" às "+ocorrencia.horario);
            continue;
          }
          erroRecorrencia={data:ocorrencia.data,mensagem:erro.message||"Falha na gravação."};
          break;
        }
      }finally{window.salvandoRecorrenciaAgenda=false;}
      const mensagemRecorrencia=()=>[
        datasSalvasRecorrencia.length+" agendamento(s) confirmado(s) pelo sistema.",
        conflitosRecorrencia.length?"Horários ocupados, não agendados: "+conflitosRecorrencia.join("; ")+".":"",
        erroRecorrencia?"A série foi interrompida em "+formatarDataComanda(erroRecorrencia.data)+": "+erroRecorrencia.mensagem+" Confira essa data na agenda antes de tentar novamente.":""
      ].filter(Boolean).join("\n\n");
      if(!datasSalvasRecorrencia.length){alert(mensagemRecorrencia());return;}
      resposta={error:null,mensagemRecorrencia:mensagemRecorrencia()};
    }

  }

  if(resposta.error){
    alert("Erro ao salvar agendamento: " + resposta.error.message);
    return;
  }

  dataAgenda = new Date(dados.data + "T00:00:00");

const nomeCliente =
  document.getElementById("agClienteBusca")?.value || "Cliente";

fecharModal();
atualizarTextoDataAgenda();
carregarAgenda();

await registrarHistoricoOperacao(
  id ? "edicao_agendamento" : "criacao_agendamento",
  String(dados.cliente_id),
  `${id ? "Agendamento alterado" : "Novo agendamento"} - ${nomeCliente}`,
  {
    cliente_id: dados.cliente_id,
    profissional_id: dados.profissional_id,
    data: dados.data,
    horario: dados.horario,
    servico_id: dados.servico_id,
    valor: dados.total,
    recorrente: repetir,
    repetir_ate: repetirAte || null,
    intervalo_dias: repetir ? intervaloDias : null,
    datas_salvas: datasSalvasRecorrencia,
    conflitos: conflitosRecorrencia
  }
);

alert(resposta.mensagemRecorrencia || "Agendamento salvo com sucesso.");
}

function formatarHorarioBonito(horario){

  if(!horario) return "";

  const [hora, minuto] = horario.split(":");

  return minuto === "00"
    ? `${Number(hora)}h`
    : `${Number(hora)}h${minuto}`;
}

function horarioEstaOcupado(horario, agendamento){

  const [h, m] = horario.split(":").map(Number);
  const minutosHorario = h * 60 + m;

  const [ih, im] = agendamento.horario.split(":").map(Number);
  const inicio = ih * 60 + im;

  const fim = inicio + Number(agendamento.duracao || 30);

  return minutosHorario > inicio && minutosHorario < fim;
}
async function toggleComissaoPersonalizada(){

  const area = document.getElementById("areaComissaoPersonalizada");
  const checkbox = document.getElementById("profissionalUsaComissaoPadrao");

  if(!area || !checkbox) return;

  if(checkbox.checked){
    area.innerHTML = "";
    return;
  }

const servicos = await obterServicos();

area.innerHTML = `
  <h3>Comissões personalizadas</h3>

    ${servicos.map(servico=>`
      <div style="display:flex;gap:10px;margin-bottom:10px;">
        <div style="flex:1;">
          ${servico.nome}
        </div>

        <input
          type="number"
          id="comissaoServico_${servico.id}"
          value="${servico.comissao_padrao || 0}"
          style="width:100px;"
        >
      </div>
    `).join("")}
  `;
}
async function salvarComissoesPersonalizadas(profissionalId){

  const checkbox = document.getElementById("profissionalUsaComissaoPadrao");

  if(!checkbox || checkbox.checked){
    await supabaseClient
      .from("comissoes_regras")
      .delete()
      .eq("profissional_id", profissionalId);

    return;
  }

  const servicosResp = await supabaseClient
    .from("servicos")
    .select("*")
    .eq("ativo", true);

  const servicos = servicosResp.data || [];

  await supabaseClient
    .from("comissoes_regras")
    .delete()
    .eq("profissional_id", profissionalId);

  const regras = servicos.map((servico)=>{

    const campo = document.getElementById(`comissaoServico_${servico.id}`);

    return {
      profissional_id: profissionalId,
      servico_id: servico.id,
      percentual: Number(campo?.value || servico.comissao_padrao || 0)
    };

  });

  if(regras.length > 0){
    await supabaseClient
      .from("comissoes_regras")
      .insert(regras);
  }
}
async function abrirCancelamentoPacote(){

  const clientesResp = await supabaseClient
    .from("clientes")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const clientes = clientesResp.data || [];

  abrirModal(`
    <h2>Cancelar créditos de pacote</h2>

    <label>Cliente</label>
    <select id="cancelarPacoteCliente" onchange="carregarPacotesClienteCancelamento()">
      <option value="">Selecione</option>
      ${clientes.map(c=>`
        <option value="${c.id}">${c.nome}</option>
      `).join("")}
    </select>

    <div id="pacotesClienteCancelamento"></div>

    <button onclick="fecharModal()">Fechar</button>
  `);
}

async function carregarPacotesClienteCancelamento(){

  const clienteId = Number(document.getElementById("cancelarPacoteCliente").value);
  const area = document.getElementById("pacotesClienteCancelamento");

  area.innerHTML = "";

  if(!clienteId) return;

  const { data, error } = await supabaseClient
    .from("pacotes_clientes")
    .select(`
      *,
      pacotes(nome, valor),
      pacotes_saldos(
        id,
        quantidade_total,
        quantidade_usada,
        cancelado,
        servicos(nome)
      )
    `)
    .eq("cliente_id", clienteId)
    .eq("status", "Ativo");

  if(error){
    area.innerHTML = "<div class='card'>Erro ao carregar pacotes.</div>";
    return;
  }

  if(!data || data.length === 0){
    area.innerHTML = "<div class='card'>Cliente sem pacotes ativos.</div>";
    return;
  }

  data.forEach((pacoteCliente)=>{

    area.innerHTML += `
      <div class="card">
        <h3>${pacoteCliente.pacotes?.nome || "Pacote"}</h3>

        ${(pacoteCliente.pacotes_saldos || []).map(saldo=>{
          const restante = Number(saldo.quantidade_total || 0) - Number(saldo.quantidade_usada || 0);

          return `
            <p>${saldo.servicos?.nome || "Serviço"}</p>
            <small>
              Saldo: ${restante}/${saldo.quantidade_total}
            </small>
          `;
        }).join("")}

        <br><br>

        <button class="principal" onclick="abrirOpcoesCancelamentoPacote(${pacoteCliente.id}, ${clienteId}, ${pacoteCliente.pacotes?.valor || 0})">
          Cancelar este pacote
        </button>
      </div>
    `;

  });
}
function abrirOpcoesCancelamentoPacote(pacoteClienteId, clienteId, valorPacote){

  abrirModal(`
    <h2>Cancelar pacote</h2>

    <p>Escolha como deseja cancelar este pacote:</p>

    <label>Tipo de cancelamento</label>
    <select id="tipoCancelamentoPacote">
      <option value="credito">Estornar como crédito para cliente</option>
      <option value="devolucao">Devolução de valor para cliente</option>
      <option value="sem_extorno">Cancelar sem extorno de valores</option>
    </select>

    <label>Valor de crédito para cliente</label>
    <input id="valorCreditoCancelamento" type="number" value="0">

    <label>Valor devolvido para cliente</label>
    <input id="valorDevolvidoCancelamento" type="number" value="0">

    <label>Observação</label>
    <textarea id="observacaoCancelamentoPacote"></textarea>

    <button class="principal" onclick="confirmarCancelamentoPacote(${pacoteClienteId}, ${clienteId})">
      Confirmar cancelamento
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}

async function confirmarCancelamentoPacote(pacoteClienteId, clienteId){

  const tipo = document.getElementById("tipoCancelamentoPacote").value;
  const valorCredito = Number(document.getElementById("valorCreditoCancelamento").value || 0);
  const valorDevolvido = Number(document.getElementById("valorDevolvidoCancelamento").value || 0);
  const observacao = document.getElementById("observacaoCancelamentoPacote").value.trim();

  const caixa = await buscarCaixaAberto();

  if(tipo === "devolucao" && !caixa){
    alert("Abra um caixa antes de registrar devolução de valor.");
    return;
  }

  await supabaseClient
    .from("pacotes_clientes")
    .update({
      status: "Cancelado",
      ativo: false,
      cancelado_em: new Date().toISOString(),
      motivo_cancelamento: observacao || tipo
    })
    .eq("id", pacoteClienteId);

  await supabaseClient
    .from("pacotes_saldos")
    .update({
      cancelado: true,
      cancelado_em: new Date().toISOString()
    })
    .eq("pacote_cliente_id", pacoteClienteId);

  await supabaseClient
    .from("cancelamentos_pacotes")
    .insert([{
      pacote_cliente_id: pacoteClienteId,
      cliente_id: clienteId,
      tipo_cancelamento: tipo,
      valor_devolvido: tipo === "devolucao" ? valorDevolvido : 0,
      valor_credito: tipo === "credito" ? valorCredito : 0,
      observacao
    }]);

  if(tipo === "credito" && valorCredito > 0){

    await supabaseClient
      .from("creditos_clientes")
      .insert([{
        cliente_id: clienteId,
        valor: valorCredito,
        descricao: "Crédito gerado por cancelamento de pacote",
        ativo: true
      }]);

  }

  if(tipo === "devolucao" && valorDevolvido > 0){

    await supabaseClient
      .from("caixa_movimentacoes")
      .insert([{
        caixa_id: caixa.id,
        tipo: "Saída",
        descricao: "Devolução de pacote para cliente",
        valor: Number(valorDevolvido),
        pacote_cliente_id: pacoteClienteId,
        cliente_id: clienteId
      }]);

  }

  fecharModal();

  alert("Pacote cancelado com sucesso.");
}
async function consumirPacoteSeNecessario(agendamento){

  if(!agendamento.usar_pacote || !agendamento.pacote_saldo_id){
    return;
  }

  await consumirSaldoPacoteAgendamento(agendamento);
}
window.clientesAgendamentoCache = [];

async function carregarClientesParaBuscaAgendamento(){

  const { data } = await supabaseClient
    .from("clientes")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  window.clientesAgendamentoCache = data || [];
}

function filtrarClientesAgendamento(){

  const busca = document.getElementById("agClienteBusca")?.value?.toLowerCase().trim() || "";
  const resultado = document.getElementById("resultadoBuscaClientesAgendamento");

  if(!resultado) return;

  resultado.innerHTML = "";

  if(busca.length < 2) return;

  const encontrados = (window.clientesAgendamentoCache || [])
    .filter(cliente =>
      cliente.nome.toLowerCase().includes(busca) ||
      String(cliente.telefone || "").includes(busca)
    )
    .slice(0, 10);

  encontrados.forEach((cliente)=>{

    resultado.innerHTML += `
      <div class="item-busca" onclick="selecionarClienteAgendamento(${cliente.id}, '${cliente.nome.replace(/'/g, "\\'")}')">
        <strong>${cliente.nome}</strong>
        <small>${cliente.telefone || ""}</small>
      </div>
    `;

  });
}

function selecionarClienteAgendamento(id, nome){

  document.getElementById("agCliente").value = id;

  document.getElementById("agClienteBusca").value = nome;

  document.getElementById(
    "resultadoBuscaClientesAgendamento"
  ).innerHTML = "";

  // Atualiza o pacote do primeiro serviço.
  verificarPacoteDisponivel();

  // Atualiza os pacotes dos serviços adicionais.
  document.querySelectorAll(
    "#agServicosExtras .ag-servico-extra"
  ).forEach(linha => {

    const pacoteMarcado = linha.querySelector(
      '[data-seq="pacote"] input:checked'
    );

    if(pacoteMarcado){

      pacoteMarcado.checked = false;

      alternarPacoteServicoSequencia(
        pacoteMarcado
      );
    }

    verificarPacoteDisponivel(linha);
  });

  atualizarResumoServicosSequencia();
}
function limparClienteAgendamento(){

  document.getElementById("agCliente").value = "";
  document.getElementById("agClienteBusca").value = "";
  document.getElementById("resultadoBuscaClientesAgendamento").innerHTML = "";
}
async function carregarComandas(){

  const lista =
    document.getElementById("listaComandas");

  if(!lista) return;

  lista.innerHTML = "Carregando comandas...";

  const busca =
    document.getElementById("buscaComanda")
      ?.value
      ?.toLowerCase()
      .trim() || "";

  const dataInicial =
  document.getElementById("comandaDataInicial")
    ?.value || "";

const dataFinal =
  document.getElementById("comandaDataFinal")
    ?.value || "";

if(
  dataInicial &&
  dataFinal &&
  dataInicial > dataFinal
){
  alert("A data inicial não pode ser maior que a data final.");
  lista.innerHTML = "";
  return;
}

let comandas = [];
let inicioPagina = 0;
const tamanhoPagina = 1000;

while(true){

  let query = supabaseClient
    .from("comandas")
    .select(`
      id,
      cliente_id,
      profissional_id,
      data,
      total,
      status,
      cancelada,
      forma_origem,
      clientes(nome),
      profissionais(nome),
      comanda_itens(descricao)
    `)
    .eq("unidade_id", unidadeAtualId)
    .order("data", {
      ascending: false
    })
    .order("id", {
      ascending: false
    });

  if(dataInicial){
    query = query.gte(
      "data",
      dataInicial
    );
  }

  if(dataFinal){
    query = query.lte(
      "data",
      dataFinal
    );
  }

  // Sem período e sem pesquisa:
  // abre apenas as 100 comandas mais recentes.
  if(
    !dataInicial &&
    !dataFinal &&
    !busca
  ){
    query = query.limit(100);
  }else{
    query = query.range(
      inicioPagina,
      inicioPagina + tamanhoPagina - 1
    );
  }

  const {
    data: paginaComandas,
    error
  } = await query;

  if(error){

    console.error(
      "Erro ao carregar comandas:",
      error
    );

    lista.innerHTML = `
      <div class="card">
        Erro ao carregar comandas:
        ${error.message || ""}
      </div>
    `;

    return;
  }

  comandas.push(
    ...(paginaComandas || [])
  );

  if(
    !dataInicial &&
    !dataFinal &&
    !busca
  ){
    break;
  }

  if(
    !paginaComandas ||
    paginaComandas.length <
      tamanhoPagina
  ){
    break;
  }

  inicioPagina += tamanhoPagina;
}

if(busca){

    comandas = comandas.filter(comanda => {

      const cliente =
        String(
          comanda.clientes?.nome || ""
        ).toLowerCase();

      const servicos =
        (comanda.comanda_itens || [])
          .map(item => item.descricao || "")
          .join(" ")
          .toLowerCase();

      return (
        cliente.includes(busca) ||
        servicos.includes(busca) ||
        String(comanda.id).includes(busca)
      );

    });

  }

  if(comandas.length === 0){

    lista.innerHTML = `
      <div class="card">
        Nenhuma comanda encontrada.
      </div>
    `;

    return;
  }

  const porData = {};

  comandas.forEach(comanda => {

    const dataComanda =
      comanda.data || "Sem data";

    if(!porData[dataComanda]){
      porData[dataComanda] = [];
    }

    porData[dataComanda].push(comanda);

  });


  // MONTA TODO O HTML PRIMEIRO
  // E ALTERA A TELA UMA ÚNICA VEZ.

  const html = [];

  Object.keys(porData).forEach(data => {

    html.push(`

      <div style="
        grid-column:1/-1;
        margin:10px 0;
      ">

        <h2 style="font-size:20px;">
          ${formatarDataComanda(data)}
        </h2>

      </div>

    `);

    porData[data].forEach(comanda => {

      const servicos =
        (comanda.comanda_itens || [])
          .map(item => item.descricao)
          .filter(Boolean)
          .join(", ") || "Sem itens";

      html.push(`

        <div class="card">

          <h3>
            Comanda #${comanda.id}
          </h3>

          <p>
            Cliente:
            <strong>
              ${comanda.clientes?.nome || "-"}
            </strong>
          </p>

          <p>
            Serviço:
            <strong>
              ${servicos}
            </strong>
          </p>

          <p>
            Total:
            <strong>
              ${dinheiro(comanda.total || 0)}
            </strong>
          </p>

          <p>
            Status:
            <strong>
              ${comanda.status || "Aberta"}
            </strong>
          </p>

          <button
            onclick="abrirComanda(${comanda.id})"
          >
            Visualizar
          </button>

          ${
            comanda.status !== "Cancelada" &&
            comanda.cancelada !== true &&
            pode("comandas_cancelar")
              ? `
                <button
                  onclick="cancelarComandaPelaAba(${comanda.id})"
                >
                  Cancelar faturamento
                </button>
              `
              : ""
          }

        </div>

      `);

    });

  });

  lista.innerHTML = html.join("");

}

function limparFiltrosComandas(){

  const dataInicial =
    document.getElementById(
      "comandaDataInicial"
    );

  const dataFinal =
    document.getElementById(
      "comandaDataFinal"
    );

  const busca =
    document.getElementById(
      "buscaComanda"
    );

  if(dataInicial){
    dataInicial.value = "";
  }

  if(dataFinal){
    dataFinal.value = "";
  }

  if(busca){
    busca.value = "";
  }

  carregarComandas();
}

function formatarDataComanda(data){

  if(!data || data === "Sem data"){
    return "Sem data";
  }

  const partes = String(data).split("-");

  if(partes.length !== 3){
    return data;
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}
async function abrirComanda(comandaId){

  const { data: comanda, error } = await supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome, telefone),
      profissionais(nome),
      comanda_itens(*),
      pagamentos(*, formas_pagamento(nome))
    `)
    .eq("id", comandaId)
    .single();

  if(error || !comanda){
    alert("Erro ao abrir comanda.");
    return;
  }

  abrirModal(`
    <h2>Comanda #${comanda.id}</h2>

    <p><strong>Cliente:</strong> ${comanda.clientes?.nome || "-"}</p>
    <p><strong>Telefone:</strong> ${comanda.clientes?.telefone || "-"}</p>
    <p><strong>Status:</strong> ${comanda.status || "Aberta"}</p>

    <hr><br>

    <h3>Itens</h3>

    ${(comanda.comanda_itens || []).map(item=>`
  <div class="card">

    <small
      style="
        display:block;
        margin-bottom:5px;
        font-weight:700;
        color:${
          item.tipo_item === "PRODUTO"
            ? "#d65a1f"
            : "#555"
        };
      "
    >
      ${
        item.tipo_item === "PRODUTO"
          ? "PRODUTO"
          : "SERVIÇO"
      }
    </small>

    <strong>
      ${item.descricao || "Item"}
    </strong>

    <p>
      Valor: ${dinheiro(item.valor)}
    </p>

    ${
      item.tipo_item === "PRODUTO" &&
      Number(
        item.comissao_venda_percentual || 0
      ) > 0
        ? `
          <small>
            Comissão de venda:
            ${
              Number(
                item.comissao_venda_percentual || 0
              )
            }%
          </small>
        `
        : item.tipo_item !== "PRODUTO"
          ? `
            <small>
              Comissão do serviço:
              ${
                Number(
                  item.comissao_percentual || 0
                )
              }%
            </small>
          `
          : ""
    }

  </div>
`).join("") || "<p>Nenhum item lançado.</p>"}

    <br>

    <h3>Pagamentos</h3>

    ${(comanda.pagamentos || []).map(pag=>`
      <div class="card">
        <strong>${dinheiro(pag.valor)}</strong>
        <p>${pag.formas_pagamento?.nome || "-"}</p>
        <small>${pag.data || ""}</small>
      </div>
    `).join("") || "<p>Nenhum pagamento lançado.</p>"}

    <br>

   <h3>Resumo</h3>
<p>Subtotal: ${dinheiro(comanda.subtotal)}</p>
<p>Desconto: ${dinheiro(comanda.desconto)}</p>
<p><strong>Total: ${dinheiro(comanda.total)}</strong></p>

<br>

${comanda.status !== "Fechada" ? `
  <button class="principal" onclick="abrirReceberComanda(${comanda.id})">
    Receber comanda
  </button>
` : ""}

<button onclick="fecharModal()">Fechar</button>
  `);
}
function gerarIdRecorrencia(){
  return "rec_" + Date.now() + "_" + Math.floor(Math.random() * 999999);
}

function adicionarDias(data, dias){

  const nova = new Date(data);
  nova.setDate(nova.getDate() + dias);
  return nova;
}

async function criarAgendamentosRecorrentes(dadosBase){

  const repetirAte = dadosBase.recorrencia_ate;
  const intervaloDias = Number(dadosBase.recorrencia_intervalo_dias || 7);

  if(!repetirAte){
    alert("Informe até quando deseja repetir o agendamento.");
    return;
  }

  if(!intervaloDias || intervaloDias <= 0){
    alert("Informe um intervalo válido para a recorrência.");
    return;
  }

  const inicio = new Date(dadosBase.data + "T00:00:00");
  const fim = new Date(repetirAte + "T00:00:00");

  if(fim <= inicio){
    alert("A data final da repetição precisa ser depois da data inicial.");
    return;
  }

  const recorrenciaId =
    dadosBase.recorrencia_id || gerarIdRecorrencia();

  const novosAgendamentos = [];

  let dataAtual = new Date(inicio);
  dataAtual.setDate(dataAtual.getDate() + intervaloDias);

  while(dataAtual <= fim){

    novosAgendamentos.push({
      ...dadosBase,
      data: formatarDataISO(dataAtual),
      recorrencia_id: recorrenciaId,
      recorrencia_ativa: true,
      recorrencia_frequencia: "personalizada",
      recorrencia_intervalo_dias: intervaloDias,
      recorrencia_ate: repetirAte,
      status: "Agendado"
    });

    dataAtual.setDate(dataAtual.getDate() + intervaloDias);
  }

  if(novosAgendamentos.length === 0){
    alert("Nenhum agendamento recorrente foi criado. Confira a data final.");
    return;
  }

  const { error } = await supabaseClient
    .from("agendamentos")
    .insert(novosAgendamentos);

  if(error){
    alert("Erro ao criar recorrências: " + error.message);
    return;
  }
}
function mudarDataAgendaPeloCalendario(){

  const valor = document.getElementById("calendarioAgenda")?.value;

  if(!valor) return;

  dataAgenda = new Date(valor + "T00:00:00");

  atualizarTextoDataAgenda();
  carregarAgenda();
}
async function abrirRelatorioProfissional(){

  const profissionaisResp = await supabaseClient
    .from("profissionais")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const profissionais = profissionaisResp.data || [];

  const hoje = formatarDataISO(new Date());

  document.getElementById("areaRelatorios").innerHTML = `
    <div class="card">
      <h2>Atendimentos por profissional</h2>

      <label>Profissional</label>
      <select id="relProfissionalId">
        <option value="">Todos</option>
        ${profissionais.map(p=>`
          <option value="${p.id}">${p.nome}</option>
        `).join("")}
      </select>

      <label>Data inicial</label>
      <input id="relProfDataInicio" type="date" value="${hoje}">

      <label>Data final</label>
      <input id="relProfDataFim" type="date" value="${hoje}">

      <button class="principal" onclick="gerarRelatorioProfissional()">
        Gerar relatório
      </button>
    </div>

    <div id="resultadoRelatorioProfissional"></div>
  `;
}
async function gerarRelatorioProfissional(){

  const profissionalId = document.getElementById("relProfissionalId").value;
  const dataInicio = document.getElementById("relProfDataInicio").value;
  const dataFim = document.getElementById("relProfDataFim").value;
  const area = document.getElementById("resultadoRelatorioProfissional");

  area.innerHTML = "Gerando relatório...";

  let query = supabaseClient
    .from("comandas")
    .select(`
  *,
  clientes(nome),
  profissionais(nome),
  comanda_itens(
    descricao,
    valor,
    comissao_percentual,
    profissional_id
  )
`)
    .gte("data", dataInicio)
    .lte("data", dataFim)
    .in("status", ["Fechada", "Aberta", "Parcial"])
    .neq("cancelada", true);

  if(profissionalId){
    query = query.eq("profissional_id", profissionalId);
  }

  const { data, error } = await query;

  if(error){
    area.innerHTML = "<div class='card'>Erro ao gerar relatório.</div>";
    return;
  }

  const resumo = {};

  (data || []).forEach((comanda)=>{

    const itensUnicos = [];
    const chavesItens = new Set();

    (comanda.comanda_itens || []).forEach((item)=>{
      const chave = `${comanda.id}-${item.descricao}-${item.valor}`;

      if(!chavesItens.has(chave)){
        chavesItens.add(chave);
        itensUnicos.push(item);
      }
    });

    itensUnicos.forEach((item)=>{

      const servico = item.descricao || "Serviço";

      if(!resumo[profissional]){
        resumo[profissional] = {};
      }

      if(!resumo[profissional][servico]){
        resumo[profissional][servico] = {
          quantidade: 0,
          valor: 0,
          comissao: 0
        };
      }

      resumo[profissional][servico].quantidade += 1;
      resumo[profissional][servico].valor += Number(item.valor || 0);
      resumo[profissional][servico].comissao +=
        Number(item.valor || 0) * (Number(item.comissao_percentual || 0) / 100);

    });

  });

  area.innerHTML = "";

  Object.keys(resumo).forEach((profissional)=>{

    area.innerHTML += `<h2 style="margin:20px 0 10px;">${profissional}</h2>`;

    Object.keys(resumo[profissional]).forEach((servico)=>{

      const item = resumo[profissional][servico];

      area.innerHTML += `
        <div class="card">
          <h3>${servico}</h3>
          <p>Quantidade: ${item.quantidade}</p>
          <p>Total recebido: ${dinheiro(item.valor)}</p>
          <p>Comissão: ${dinheiro(item.comissao)}</p>
        </div>
      `;
    });
  });

  if(area.innerHTML === ""){
    area.innerHTML = "<div class='card'>Nenhum atendimento encontrado no período.</div>";
  }
}
async function abrirRelatorioPacotesVencendo(){

  document.getElementById("areaRelatorios").innerHTML = `

    <div class="card">

      <h2>Pacotes vencendo</h2>

      <label>Filtro</label>

      <select id="filtroPacoteVencendo">
        <option value="7">Vence em 7 dias</option>
        <option value="15">Vence em 15 dias</option>
        <option value="30">Vence em 30 dias</option>
        <option value="vencidos">Vencidos</option>
        <option value="todos">Todos</option>
      </select>

      <button class="principal"
        onclick="gerarRelatorioPacotesVencendo()">
        Gerar relatório
      </button>

    </div>

    <div id="resultadoPacotesVencendo"></div>

  `;
}
async function gerarRelatorioPacotesVencendo(){

  const filtro = document.getElementById("filtroPacoteVencendo").value;
  const area = document.getElementById("resultadoPacotesVencendo");

  area.innerHTML = "Carregando pacotes...";

  const hoje = new Date();
  const hojeISO = formatarDataISO(hoje);

  let dataLimite = new Date();

  if(!["vencidos", "todos"].includes(filtro)){
    dataLimite.setDate(dataLimite.getDate() + Number(filtro));
  }

  let query = supabaseClient
    .from("pacotes_clientes")
    .select(`
      *,
      clientes(nome, telefone),
      pacotes(nome),
      pacotes_saldos(
        id,
        quantidade_total,
        quantidade_usada,
        cancelado,
        servicos(nome)
      )
    `)
    .eq("ativo", true)
    .eq("status", "Ativo")
    .order("validade", { ascending:true });

  if(filtro === "vencidos"){
    query = query.lt("validade", hojeISO);
  }

  if(!["vencidos", "todos"].includes(filtro)){
    query = query.gte("validade", hojeISO).lte("validade", formatarDataISO(dataLimite));
  }

  const { data, error } = await query;

  if(error){
    area.innerHTML = "<div class='card'>Erro ao carregar pacotes vencendo.</div>";
    return;
  }

  if(!data || data.length === 0){
    area.innerHTML = "<div class='card'>Nenhum pacote encontrado.</div>";
    return;
  }

  area.innerHTML = "";

  data.forEach((pacoteCliente)=>{

    const saldos = pacoteCliente.pacotes_saldos || [];

    const saldoTexto = saldos.map(saldo=>{
      const restante =
        Number(saldo.quantidade_total || 0) -
        Number(saldo.quantidade_usada || 0);

      return `${saldo.servicos?.nome || "Serviço"}: ${restante}/${saldo.quantidade_total}`;
    }).join("<br>");

    area.innerHTML += `
      <div class="card">
        <h3>${pacoteCliente.clientes?.nome || "Cliente"}</h3>

        <p><strong>Pacote:</strong> ${pacoteCliente.pacotes?.nome || "-"}</p>
        <p><strong>Validade:</strong> ${formatarDataComanda(pacoteCliente.validade)}</p>
        <p><strong>Telefone:</strong> ${pacoteCliente.clientes?.telefone || "-"}</p>

        <p><strong>Créditos:</strong><br>${saldoTexto || "Sem saldo"}</p>

        <button onclick="abrirEstenderValidadePacote(${pacoteCliente.id}, '${pacoteCliente.validade || ""}')">
          Estender validade
        </button>
      </div>
    `;
  });
}
function abrirEstenderValidadePacote(pacoteClienteId, validadeAtual){

  abrirModal(`
    <h2>Estender validade do pacote</h2>

    <p>Validade atual: <strong>${formatarDataComanda(validadeAtual)}</strong></p>

    <label>Nova validade</label>
    <input id="novaValidadePacote" type="date" value="${validadeAtual || ""}">

    <label>Motivo/observação</label>
    <textarea id="motivoEstenderPacote"></textarea>

    <button class="principal" onclick="confirmarEstenderValidadePacote(${pacoteClienteId})">
      Salvar nova validade
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}

async function confirmarEstenderValidadePacote(pacoteClienteId){

  const novaValidade = document.getElementById("novaValidadePacote").value;

  if(!novaValidade){
    alert("Informe a nova validade.");
    return;
  }

  const { error } = await supabaseClient
    .from("pacotes_clientes")
    .update({
      validade: novaValidade
    })
    .eq("id", pacoteClienteId);

  if(error){
    alert("Erro ao alterar validade: " + error.message);
    return;
  }

  fecharModal();
  gerarRelatorioPacotesVencendo();

  alert("Validade atualizada com sucesso.");
}
async function abrirRelatorioClientesDevendo(){

  document.getElementById("areaRelatorios").innerHTML = `

    <div class="card">

      <h2>Clientes devendo</h2>

      <label>Filtro</label>

      <select id="filtroClientesDevendo">
        <option value="todos">Todos</option>
        <option value="abertas">Somente comandas abertas</option>
      </select>

      <button
        class="principal"
        onclick="gerarRelatorioClientesDevendo()">
        Gerar relatório
      </button>

    </div>

    <div id="resultadoClientesDevendo"></div>

  `;
}
async function gerarRelatorioClientesDevendo(){

  const area = document.getElementById("resultadoClientesDevendo");
  const filtro = document.getElementById("filtroClientesDevendo").value;

  area.innerHTML = "Carregando comandas em aberto...";

  let query = supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome, telefone),
      comanda_itens(descricao, valor)
    `)
    .order("data", { ascending:false });

  if(filtro === "abertas"){
    query = query.eq("status", "Aberta");
  }else{
    query = query.in("status", ["Aberta", "Em aberto"]);
  }

  const { data, error } = await query;

  if(error){
    area.innerHTML = "<div class='card'>Erro ao carregar clientes devendo.</div>";
    return;
  }

  if(!data || data.length === 0){
    area.innerHTML = "<div class='card'>Nenhuma comanda em aberto encontrada.</div>";
    return;
  }

  area.innerHTML = "";

  data.forEach((comanda)=>{

    const itens = (comanda.comanda_itens || [])
      .map(item => `${item.descricao || "Serviço"} - ${dinheiro(item.valor || 0)}`)
      .join("<br>");

    area.innerHTML += `
      <div class="card">
        <h3>${comanda.clientes?.nome || "Cliente"}</h3>

        <p><strong>Telefone:</strong> ${comanda.clientes?.telefone || "-"}</p>
        <p><strong>Data:</strong> ${formatarDataComanda(comanda.data)}</p>
        <p><strong>Serviços:</strong><br>${itens || "Sem itens"}</p>
        <p><strong>Total em aberto:</strong> ${dinheiro(comanda.total || 0)}</p>
        <p><strong>Status:</strong> ${comanda.status || "Aberta"}</p>

        <button onclick="abrirComanda(${comanda.id})">
          Abrir comanda
        </button>
      </div>
    `;

  });
}
async function abrirReceberComanda(comandaId){

  const { data: comanda, error } = await supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome),
      pagamentos(valor, formas_pagamento(nome))
    `)
    .eq("id", comandaId)
    .single();

  if(error || !comanda){
    alert("Erro ao abrir recebimento.");
    return;
  }

  const total = Number(comanda.total || 0);
  const recebido = (comanda.pagamentos || [])
    .reduce((soma, p) => soma + Number(p.valor || 0), 0);

  const saldo = Math.max(total - recebido, 0);

  abrirModal(`
    <h2>Finalizar comanda #${comanda.id}</h2>

    <p><strong>Cliente:</strong> ${comanda.clientes?.nome || "-"}</p>
    <p><strong>Total:</strong> ${dinheiro(total)}</p>
    <p><strong>Recebido:</strong> ${dinheiro(recebido)}</p>
    <p><strong>Saldo:</strong> ${dinheiro(saldo)}</p>

    <hr>

    <button class="principal" onclick="abrirRecebimentoAgora(${comanda.id})">
      Receber agora
    </button>

    <button onclick="lancarComandaAReceber(${comanda.id})">
      Cliente vai pagar depois
    </button>

    <button onclick="abrirComanda(${comanda.id})">
      Voltar
    </button>
  `);
}
async function abrirRecebimentoAgora(comandaId){

  const { data: comanda, error } = await supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome),
      pagamentos(valor, formas_pagamento(nome))
    `)
    .eq("id", comandaId)
    .single();

  if(error || !comanda){
    alert("Erro ao abrir recebimento.");
    return;
  }

  const formasResp = await supabaseClient
    .from("formas_pagamento")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const formas = formasResp.data || [];

  const total = Number(comanda.total || 0);
  const recebido = (comanda.pagamentos || [])
    .reduce((soma, p) => soma + Number(p.valor || 0), 0);

  const saldo = Math.max(total - recebido, 0);

  abrirModal(`
    <h2>Receber agora - Comanda #${comanda.id}</h2>

    <p><strong>Cliente:</strong> ${comanda.clientes?.nome || "-"}</p>
    <p><strong>Saldo:</strong> ${dinheiro(saldo)}</p>

    <label>Forma de pagamento</label>
    <select id="receberFormaPagamento">
      <option value="">Selecione</option>
      ${formas.map(f=>`
        <option value="${f.id}" data-nome="${f.nome}">
          ${f.nome}
        </option>
      `).join("")}
    </select>

    <label>Valor recebido</label>
    <input id="receberValor" type="number" value="${saldo}">

    <button class="principal" onclick="confirmarRecebimentoComanda(${comanda.id})">
      Adicionar pagamento
    </button>

    <button onclick="abrirReceberComanda(${comanda.id})">
      Voltar
    </button>
  `);
}
async function lancarComandaAReceber(comandaId){

  const { data: comanda, error } = await supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome),
      pagamentos(valor)
    `)
    .eq("id", comandaId)
    .single();

  if(error || !comanda){
    alert("Comanda não encontrada.");
    return;
  }

  const total = Number(comanda.total || 0);
  const recebido = (comanda.pagamentos || [])
    .reduce((soma, p) => soma + Number(p.valor || 0), 0);

  const saldo = Math.max(total - recebido, 0);

  if(saldo <= 0){
    alert("Esta comanda não possui saldo em aberto.");
    return;
  }

  const confirmar = confirm(
    `Lançar ${dinheiro(saldo)} como pendência financeira para ${comanda.clientes?.nome || "cliente"}?`
  );

  if(!confirmar) return;

  const { error: erroLancamento } = await supabaseClient
    .from("financeiro_lancamentos")
    .insert([{
      unidade_id: comanda.unidade_id,
      tipo: "PENDENCIA",
      origem: "COMANDA",
      origem_id: comanda.id,
      cliente_id: comanda.cliente_id,
      profissional_id: comanda.profissional_id,
      valor: saldo,
      data: new Date().toISOString(),
      usuario_id: usuarioLogado?.id || null,
      status: "ATIVO",
      observacao: "Comanda lançada como A Receber"
    }]);

  if(erroLancamento){
    alert("Erro ao lançar pendência: " + erroLancamento.message);
    return;
  }

  await supabaseClient
    .from("comandas")
    .update({
      status: "A Receber"
    })
    .eq("id", comanda.id);

fecharModal();

carregarComandas();
carregarPendenciasFinanceiras();
carregarComandasAbertasCaixa();

alert("Comanda lançada como A Receber.");
}
async function confirmarRecebimentoComanda(comandaId){

  const formaPagamentoId = Number(document.getElementById("receberFormaPagamento").value);
  const valor = Number(document.getElementById("receberValor").value || 0);

  if(!formaPagamentoId){
    alert("Selecione a forma de pagamento.");
    return;
  }

  if(valor <= 0){
    alert("Informe um valor válido.");
    return;
  }

  const formaSelecionada =
    document.getElementById("receberFormaPagamento")
      .selectedOptions[0]
      .dataset.nome;

  const { data: comanda, error } = await supabaseClient
    .from("comandas")
    .select(`
      *,
      pagamentos(valor)
    `)
    .eq("id", comandaId)
    .single();

  if(error || !comanda){
    alert("Comanda não encontrada.");
    return;
  }

  const total = Number(comanda.total || 0);
  const recebidoAtual = (comanda.pagamentos || [])
    .reduce((soma, p) => soma + Number(p.valor || 0), 0);

  const saldoAtual = Math.max(total - recebidoAtual, 0);

  if(valor > saldoAtual){
    alert("O valor recebido não pode ser maior que o saldo em aberto.");
    return;
  }

  await supabaseClient
    .from("pagamentos")
    .insert([{
      comanda_id: comandaId,
      forma_pagamento_id: formaPagamentoId,
      valor,
      data: formatarDataISO(new Date())
    }]);
  await supabaseClient
  .from("financeiro_lancamentos")
  .insert([{
    unidade_id: comanda.unidade_id,
    tipo: "RECEBIMENTO",
    origem: "COMANDA",
    origem_id: comandaId,
    cliente_id: comanda.cliente_id,
    profissional_id: comanda.profissional_id,
    forma_pagamento_id: formaPagamentoId,
    valor: valor,
    data: new Date().toISOString(),
    usuario_id: usuarioLogado?.id || null,
    status: "ATIVO",
    observacao: "Recebimento de comanda"
  }]);

  if(formaSelecionada !== "Crédito da Cliente"){

    await registrarEntradaCaixa(
      comandaId,
      formaPagamentoId,
      valor
    );

  }

  const novoRecebido = recebidoAtual + valor;
  const novoStatus = novoRecebido >= total
    ? "Fechada"
    : "Parcial";

await supabaseClient
  .from("comandas")
  .update({
    status: novoStatus
  })
  .eq("id", comandaId);

carregarComandas();
carregarComandasAbertasCaixa();
carregarCaixas();

alert("Pagamento adicionado.");

if(novoStatus === "Fechada"){
  fecharModal();
}else{
  abrirReceberComanda(comandaId);
}
}
function adicionarLinhaPagamentoFaturamento(){

  const area = document.getElementById("areaPagamentosFaturamento");

  if(!area) return;

  const primeiraLinha = area.querySelector(".linha-pagamento");

  if(!primeiraLinha) return;

  const novaLinha = primeiraLinha.cloneNode(true);

  novaLinha.querySelector(".fatFormaPagamento").value = "";
  novaLinha.querySelector(".fatValorPagamento").value = "";

  area.appendChild(novaLinha);
}
async function carregarAlertasClienteAgenda(clienteId){

  const { data, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO");

  if(error || !data || data.length === 0){
    return "";
  }

  const total = data.reduce((soma, item) => soma + Number(item.valor || 0), 0);

  return `
    <div class="alerta-financeiro-cliente">
      <strong>Atenção financeira</strong>
      <p>Cliente possui ${dinheiro(total)} em aberto.</p>

      <button
        type="button"
        class="principal"
        onclick="abrirReceberPendenciasCliente(${clienteId})"
      >
        Receber agora
      </button>
    </div>
  `;
}
async function carregarResumoAlertasAgenda(){

  const local = document.getElementById("resumoAlertasAgenda");

  if(!local) return;

  local.innerHTML = `
    <div class="alerta-resumo" onclick="abrirCentralAlertas()">
      🔔 0 aniversários • 0 VIPs
    </div>
  `;
}
async function carregarCentralAlertasConteudo(){

  const area = document.getElementById("conteudoCentralAlertas");

  if(!area) return;

  const hoje = formatarDataISO(new Date());
  const hojeMesDia = hoje.slice(5);

  const clientesResp = await supabaseClient
    .from("clientes")
    .select("id,nome,telefone,aniversario,vip")
    .eq("ativo", true);

  const clientes = clientesResp.data || [];

  const aniversariantes = clientes.filter(c =>
    c.aniversario &&
    String(c.aniversario).slice(5) === hojeMesDia
  );

  const vips = clientes.filter(c => c.vip);

  const pacotesResp = await supabaseClient
    .from("pacotes_clientes")
    .select(`
      *,
      clientes(nome),
      pacotes(nome)
    `)
    .eq("ativo", true)
    .eq("status", "Ativo")
    .gte("validade", hoje);

  const pacotesVencendo = (pacotesResp.data || []).filter(p=>{
    const validade = new Date(p.validade + "T00:00:00");
    const agora = new Date(hoje + "T00:00:00");
    const dias = Math.ceil((validade - agora) / (1000 * 60 * 60 * 24));
    return dias <= 7;
  });

  const comandasResp = await supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome)
    `)
    .in("status", ["Aberta", "Parcial"]);

  const comandasAbertas = comandasResp.data || [];
  const clientesEmRisco = await buscarClientesEmRisco();

  area.innerHTML = `
    <div class="card">
      <h3>🎂 Aniversariantes de hoje</h3>
      ${aniversariantes.length ? aniversariantes.map(c=>`
        <p>${c.nome} ${c.telefone ? "• " + c.telefone : ""}</p>
      `).join("") : "<p>Nenhum aniversário hoje.</p>"}
    </div>

    <div class="card">
      <h3>⭐ Clientes VIP</h3>
      ${vips.length ? vips.map(c=>`
        <p>${c.nome} ${c.telefone ? "• " + c.telefone : ""}</p>
      `).join("") : "<p>Nenhuma cliente VIP cadastrada.</p>"}
    </div>

    <div class="card">
      <h3>📦 Pacotes vencendo em até 7 dias</h3>
      ${pacotesVencendo.length ? pacotesVencendo.map(p=>`
        <p>${p.clientes?.nome || "Cliente"} • ${p.pacotes?.nome || "Pacote"} • vence em ${formatarDataComanda(p.validade)}</p>
      `).join("") : "<p>Nenhum pacote vencendo.</p>"}
    </div>

    <div class="card">
      <h3>💰 Comandas em aberto</h3>
      ${comandasAbertas.length ? comandasAbertas.map(c=>`
        <p>${c.clientes?.nome || "Cliente"} • ${dinheiro(c.total || 0)} • ${c.status}</p>
      `).join("") : "<p>Nenhuma comanda em aberto.</p>"}
    </div>
    <div class="card">
  <h3>⚠ Clientes em risco</h3>
  ${clientesEmRisco.length ? clientesEmRisco.slice(0, 10).map(item=>`
    <p>
      ${item.cliente.nome}
      ${item.cliente.telefone ? "• " + item.cliente.telefone : ""}
      <br>
      <small>
        Última visita: ${formatarDataComanda(item.ultimaData)}
        • há ${item.diasSemVir} dias
      </small>
    </p>
  `).join("") : "<p>Nenhuma cliente em risco.</p>"}
</div>
  `;
}
async function buscarClientesEmRisco(){

  const { data: clientes } = await supabaseClient
    .from("clientes")
    .select("*")
    .eq("ativo", true);

  const { data: comandas } = await supabaseClient
    .from("comandas")
    .select("*")
    .order("data", { ascending:false });

  const resultado = [];

  (clientes || []).forEach(cliente => {

    const ultimaComanda = (comandas || [])
      .filter(c => String(c.cliente_id) === String(cliente.id))
      .sort((a,b)=>new Date(b.data) - new Date(a.data))[0];

    if(!ultimaComanda) return;

    const diasSemVir = Math.floor(
      (new Date() - new Date(ultimaComanda.data))
      / (1000 * 60 * 60 * 24)
    );

    if(diasSemVir >= 60){

      resultado.push({
        cliente,
        diasSemVir,
        ultimaData: ultimaComanda.data
      });

    }

  });

  return resultado.sort((a,b)=>
    b.diasSemVir - a.diasSemVir
  );
}
async function carregarConfiguracoes(){

  const area = document.getElementById("areaConfiguracoes");

  if(!area) return;

  area.innerHTML = `
    <div class="config-layout">

      <div class="config-menu-interno">
        <button class="principal" onclick="abrirAbaConfiguracao('geral')">
          Geral
        </button>

        <button onclick="abrirAbaConfiguracao('formas')">
          Formas de pagamento
        </button>
        <button onclick="abrirAbaConfiguracao('salas')">
  Salas
</button>

        <button onclick="abrirAbaConfiguracao('politicas')">
          Políticas do Sistema
        </button>
      </div>

      <div id="conteudoConfiguracoes" class="config-conteudo">
        Carregando...
      </div>

    </div>
  `;

  abrirAbaConfiguracao("geral");
}
async function abrirAbaFinanceiro(aba){
  const abaFinanceiroCliente =
  aba === "pendencias" ||
  aba === "creditos";

if(
  abaFinanceiroCliente &&
  !pode("financeiro_clientes_visualizar")
){
  alert(
    "Você não tem permissão para acessar o financeiro de clientes."
  );
  return;
}

if(
  aba === "pendencias" &&
  !pode("financeiro_clientes_pendencias")
){
  alert(
    "Você não tem permissão para visualizar pendências."
  );
  return;
}

if(
  aba === "creditos" &&
  !pode("financeiro_clientes_creditos")
){
  alert(
    "Você não tem permissão para visualizar créditos."
  );
  return;
}

  const area = document.getElementById("conteudoFinanceiro");

  if(!area) return;

  if(aba === "caixa"){

    area.innerHTML = `
  <div class="topo">
    <button class="principal" onclick="abrirCaixa()">
      Abrir Caixa
    </button>
  </div>

  <div
    style="
      margin-bottom:25px;
      padding:18px;
      border:2px solid #e36b2c;
      border-radius:12px;
      background:#fffaf7;
    "
  >
    <h2 style="margin-top:0;">
      Comandas abertas
    </h2>

    <p>
      Estas comandas precisam ser recebidas ou anotadas para pagamento posterior antes do fechamento do caixa.
    </p>

    <div
      id="listaComandasAbertasCaixa"
      class="cards"
    >
      Carregando comandas abertas...
    </div>
  </div>

  <h2>Histórico de caixas</h2>

  <div id="listaCaixas" class="cards"></div>
`;

    carregarCaixas();
    carregarComandasAbertasCaixa();
    return;
  }

  if(aba === "pendencias"){

  area.innerHTML = `
    <h2>Pendências Financeiras</h2>

    <input
      id="buscaPendenciaCliente"
      placeholder="Pesquisar cliente..."
      oninput="carregarPendenciasFinanceiras()"
    >

    <br><br>

    <div id="listaPendencias" class="cards">
      Carregando...
    </div>
  `;

  carregarPendenciasFinanceiras();
  return;
}

if(aba === "creditos"){

  area.innerHTML = `
    <h2>Créditos da Cliente</h2>

    <input
      id="buscaCreditoCliente"
      placeholder="Pesquisar cliente..."
      oninput="carregarCreditosClientes()"
    >

    <br><br>

   ${pode("financeiro_clientes_creditos") ? `
  <button
    class="principal"
    onclick="abrirNovoCreditoCliente()"
  >
    Adicionar crédito
  </button>
` : ""}

    <div id="listaCreditosClientes" class="cards">
      Carregando...
    </div>
  `;

  carregarCreditosClientes();
  return;
}

  if(aba === "recebimentos"){

    area.innerHTML = `
      <h2>Recebimentos</h2>

      <p>Em desenvolvimento.</p>
    `;

    return;
  }

  if(aba === "extrato"){

    area.innerHTML = `
      <h2>Extrato Financeiro</h2>

      <p>Em desenvolvimento.</p>
    `;

    return;
  }

}
async function carregarConfiguracoesFormasPagamento(){

  const conteudo = document.getElementById("conteudoConfiguracoes");

  conteudo.innerHTML = `
    <div class="card">

      <h3>Formas de pagamento</h3>

      <div id="listaFormasPagamentoConfig">
        Carregando formas...
      </div>

      <br>

      <label>Nova forma de pagamento</label>
      <input
        id="novaFormaPagamentoNome"
        placeholder="Ex: Voucher, Transferência, Link de pagamento"
      >

      <button
        class="principal"
        onclick="criarFormaPagamentoConfig()"
      >
        Adicionar forma
      </button>

    </div>
  `;

  carregarFormasPagamentoConfig();
}
async function carregarPoliticasSistemaTela(){

  const conteudo = document.getElementById("conteudoConfiguracoes");

  conteudo.innerHTML = `
    <div class="card">
      <h3>Políticas do Sistema</h3>
      <div id="listaPoliticasSistema">Carregando políticas...</div>
    </div>
  `;

  const lista = document.getElementById("listaPoliticasSistema");

  const { data, error } = await supabaseClient
    .from("politicas_sistema")
    .select("*")
    .eq("ativo", true)
    .order("modulo", { ascending:true })
    .order("nome", { ascending:true });

  if(error){
    lista.innerHTML = "Erro ao carregar políticas.";
    return;
  }

  if(!data || data.length === 0){
    lista.innerHTML = "Nenhuma política cadastrada.";
    return;
  }

  const grupos = {};

  data.forEach(p => {
    if(!grupos[p.modulo]) grupos[p.modulo] = [];
    grupos[p.modulo].push(p);
  });

  lista.innerHTML = Object.keys(grupos).map(modulo => `
    <div class="card">
      <h3>${modulo.toUpperCase()}</h3>

      ${grupos[modulo].map(p => `
        <div class="caixa-linha">
          <div>
            <strong>${p.nome}</strong><br>
            <small>${p.descricao || ""}</small>
          </div>

          ${p.tipo === "boolean" ? `
            <input
              type="checkbox"
              ${p.valor_boolean ? "checked" : ""}
              onchange="salvarPoliticaBoolean(${p.id}, this.checked)"
            >
          ` : ""}

          ${p.tipo === "numero" ? `
            <input
              type="number"
              value="${p.valor_numero || 0}"
              onchange="salvarPoliticaNumero(${p.id}, this.value)"
            >
          ` : ""}

          ${p.tipo === "texto" ? `
            <input
              type="text"
              value="${p.valor_texto || ""}"
              onchange="salvarPoliticaTexto(${p.id}, this.value)"
            >
          ` : ""}
        </div>
      `).join("")}

    </div>
  `).join("");
}
async function salvarPoliticaBoolean(id, valor){

  const { error } = await supabaseClient
    .from("politicas_sistema")
    .update({ valor_boolean: valor })
    .eq("id", id);

  if(error){
    alert("Erro ao salvar política.");
    return;
  }

  await carregarPoliticasSistema();
}
async function salvarPoliticaNumero(id, valor){

  const { error } = await supabaseClient
    .from("politicas_sistema")
    .update({ valor_numero: Number(valor || 0) })
    .eq("id", id);

  if(error){
    alert("Erro ao salvar política.");
    return;
  }

  await carregarPoliticasSistema();
}
async function salvarPoliticaTexto(id, valor){

  const { error } = await supabaseClient
    .from("politicas_sistema")
    .update({ valor_texto: valor })
    .eq("id", id);

  if(error){
    alert("Erro ao salvar política.");
    return;
  }

  await carregarPoliticasSistema();
}
async function abrirAbaConfiguracao(aba){

  const conteudo =
    document.getElementById("conteudoConfiguracoes");

  if(!conteudo) return;

  if(aba === "geral"){
    await carregarConfiguracoesGerais();
  }

  if(aba === "formas"){
    await carregarConfiguracoesFormasPagamento();
  }

  if(aba === "politicas"){
    await carregarPoliticasSistemaTela();
  }

  if(aba === "salas"){
    abrirConfiguracoesSalas();
  }
}
async function carregarConfiguracoesGerais(){

  const conteudo =
    document.getElementById("conteudoConfiguracoes");

  if(!conteudo) return;

  const { data, error } = await supabaseClient
    .from("configuracoes_sistema")
    .select("chave, valor")
    .in("chave", [
      "clientes_em_risco_dias",
      "agenda_hora_inicio",
      "agenda_hora_fim",
      "agenda_altura_bloco"
    ]);

  if(error){
    console.error(error);
    conteudo.innerHTML = "Erro ao carregar configurações.";
    return;
  }

  const configuracoes = {};

  (data || []).forEach(item => {
    configuracoes[item.chave] = item.valor;
  });

  conteudo.innerHTML = `
    <div class="card">

      <h2>Configurações gerais</h2>

      <label>Clientes em risco após quantos dias</label>
      <input
        id="cfgClientesRiscoDias"
        type="number"
        value="${configuracoes.clientes_em_risco_dias || 30}"
      >

      <label>Horário inicial da agenda</label>
      <input
        id="cfgAgendaHoraInicio"
        type="time"
        value="${configuracoes.agenda_hora_inicio || "07:00"}"
      >

      <label>Horário final da agenda</label>
      <input
        id="cfgAgendaHoraFim"
        type="time"
        value="${configuracoes.agenda_hora_fim || "20:00"}"
      >

      <label>Altura dos horários da agenda</label>
      <input
        id="cfgAgendaAlturaBloco"
        type="number"
        value="${configuracoes.agenda_altura_bloco || 48}"
      >

      <button
        class="principal"
        onclick="salvarConfiguracoes()"
      >
        Salvar configurações
      </button>

    </div>

    <div class="card">

      <h2>Segurança financeira</h2>

      <p>
        Defina a senha necessária para cancelar uma
        pendência financeira.
      </p>

      <label>Nova senha</label>
      <input
        id="cfgNovaSenhaCancelarPendencia"
        type="password"
        autocomplete="new-password"
      >

      <label>Confirmar nova senha</label>
      <input
        id="cfgConfirmarSenhaCancelarPendencia"
        type="password"
        autocomplete="new-password"
      >

      <button
        class="principal"
        onclick="salvarSenhaCancelarPendencia()"
      >
        Salvar senha
      </button>

    </div>
  `;
}
async function salvarSenhaCancelarPendencia(){

  if(!pode("configuracoes_editar")){
    alert("Você não tem permissão para alterar configurações.");
    return;
  }

  const novaSenha =
    document
      .getElementById("cfgNovaSenhaCancelarPendencia")
      ?.value
      ?.trim();

  const confirmarSenha =
    document
      .getElementById("cfgConfirmarSenhaCancelarPendencia")
      ?.value
      ?.trim();

  if(!novaSenha){
    alert("Digite a nova senha.");
    return;
  }

  if(novaSenha.length < 6){
    alert("A senha precisa ter pelo menos 6 caracteres.");
    return;
  }

  if(novaSenha !== confirmarSenha){
    alert("As senhas não são iguais.");
    return;
  }

  const confirmar = confirm(
    "Deseja alterar a senha de cancelamento de pendências?"
  );

  if(!confirmar) return;

  const { data, error } = await supabaseClient.rpc(
    "alterar_senha_cancelamento_pendencia",
    {
      p_nova_senha: novaSenha
    }
  );

  if(error){
    console.error(error);
    alert("Erro ao salvar senha: " + error.message);
    return;
  }

  if(data?.sucesso === false){
    alert(data.mensagem || "Não foi possível salvar a senha.");
    return;
  }

  document.getElementById(
    "cfgNovaSenhaCancelarPendencia"
  ).value = "";

  document.getElementById(
    "cfgConfirmarSenhaCancelarPendencia"
  ).value = "";

  await registrarHistoricoOperacao(
    "alteracao_senha_cancelamento_pendencia",
    null,
    "Senha de cancelamento de pendências alterada",
    {}
  );

  alert("Senha salva com sucesso.");
}
async function salvarConfiguracoes(){
  if(!pode("configuracoes_editar")){
  alert("Você não tem permissão para alterar configurações.");
  return;
}

  const dias =
    document.getElementById("cfgClientesRiscoDias").value;

  const horaInicio =
    document.getElementById("cfgAgendaHoraInicio").value;

  const horaFim =
    document.getElementById("cfgAgendaHoraFim").value;

  const alturaBloco =
    document.getElementById("cfgAgendaAlturaBloco").value;

  await supabaseClient
    .from("configuracoes_sistema")
    .update({ valor: dias })
    .eq("chave", "clientes_em_risco_dias");

  await supabaseClient
    .from("configuracoes_sistema")
    .update({ valor: horaInicio })
    .eq("chave", "agenda_hora_inicio");

  await supabaseClient
    .from("configuracoes_sistema")
    .update({ valor: horaFim })
    .eq("chave", "agenda_hora_fim");

  await supabaseClient
    .from("configuracoes_sistema")
    .update({ valor: alturaBloco })
    .eq("chave", "agenda_altura_bloco");

  localStorage.setItem("agenda_hora_inicio", horaInicio);
  localStorage.setItem("agenda_hora_fim", horaFim);
  localStorage.setItem("agenda_altura_bloco", alturaBloco);

  alert("Configurações salvas.");

  carregarAgenda();
}

async function carregarGestores(){

  const area = document.getElementById("areaGestores");

  if(!area) return;

  area.innerHTML = `

    <div style="
      display:grid;
      grid-template-columns:repeat(3,1fr);
      gap:20px;
    ">

      <div class="card">
        <h3>Usuários</h3>
        <p>Gerenciar usuários do sistema.</p>

        <button
          class="principal"
          onclick="carregarUsuariosSistemaV2()"
        >
          Abrir
        </button>
      </div>

      <div class="card">
        <h3>Perfis</h3>
        <p>Criar e editar perfis.</p>

        <button
          class="principal"
          onclick="carregarPerfisSistemaV2()"
        >
          Abrir
        </button>
      </div>

      <div class="card">
        <h3>Permissões</h3>
        <p>Permissões por perfil.</p>

      <button
  class="principal"
  onclick="carregarPermissoesSistemaV2()"
>
  Abrir
</button>
      </div>

    </div>
  `;
}
async function carregarUsuariosSistema(){

  const area = document.getElementById("areaGestores");

  area.innerHTML = "Carregando usuários...";

  const { data, error } = await supabaseClient
    .from("usuarios_sistema")
    .select(`
      *,
      perfis_acesso(nome)
    `)
    .order("nome");

  if(error){
    area.innerHTML = "<div class='card'>Erro ao carregar usuários.</div>";
    return;
  }

  area.innerHTML = `
    <div class="card">
      <h3>Usuários do sistema</h3>

      <button class="principal" onclick="abrirModalUsuarioSistema()">
        Novo usuário
      </button>

      <br><br>

      ${(data || []).map(usuario=>`
        <div class="linha-tabela" onclick="abrirModalUsuarioSistema(${usuario.id})">
          <span>${usuario.nome || usuario.usuario}</span>
          <span>${usuario.usuario}</span>
          <span>${usuario.perfis_acesso?.nome || usuario.cargo || "-"}</span>
        </div>
      `).join("") || "<p>Nenhum usuário cadastrado.</p>"}

      <br>

      <button onclick="carregarGestores()">Voltar</button>
    </div>
  `;
}
async function abrirModalUsuarioSistema(id = null){

  let usuario = null;

  if(id){
    const resp = await supabaseClient
      .from("usuarios_sistema")
      .select("*")
      .eq("id", id)
      .single();

    usuario = resp.data;
  }

  const perfisResp = await supabaseClient
    .from("perfis_acesso")
    .select("*")
    .order("nome");

  const perfis = perfisResp.data || [];

  abrirModal(`
    <h2>${id ? "Editar usuário" : "Novo usuário"}</h2>

    <input id="usuarioSistemaId" type="hidden" value="${usuario?.id || ""}">

    <label>Nome</label>
    <input id="usuarioSistemaNome" value="${usuario?.nome || ""}">

    <label>Usuário de login</label>
    <input id="usuarioSistemaLogin" value="${usuario?.usuario || ""}">

    <label>Senha</label>
    <input id="usuarioSistemaSenha" type="password" value="${usuario?.senha || ""}">

    <label>Perfil de acesso</label>
    <select id="usuarioSistemaPerfil">
      <option value="">Selecione</option>
      ${perfis.map(p=>`
        <option value="${p.id}" ${String(usuario?.perfil_acesso_id || "") === String(p.id) ? "selected" : ""}>
          ${p.nome}
        </option>
      `).join("")}
    </select>

    <label style="display:flex;gap:10px;align-items:center;">
      <input
        id="usuarioSistemaAtivo"
        type="checkbox"
        style="width:auto;height:auto;"
        ${usuario?.ativo !== false ? "checked" : ""}
      >
      Usuário ativo
    </label>

    <button class="principal" onclick="salvarUsuarioSistema()">
      Salvar usuário
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}
async function salvarUsuarioSistema(){

  const id = document.getElementById("usuarioSistemaId").value;

  const dados = {
    nome: document.getElementById("usuarioSistemaNome").value.trim(),
    usuario: document.getElementById("usuarioSistemaLogin").value.trim().toLowerCase(),
    senha: document.getElementById("usuarioSistemaSenha").value.trim(),
    perfil_acesso_id: Number(document.getElementById("usuarioSistemaPerfil").value),
    ativo: document.getElementById("usuarioSistemaAtivo").checked
  };

  if(!dados.nome){
    alert("Informe o nome do usuário.");
    return;
  }

  if(!dados.usuario){
    alert("Informe o usuário de login.");
    return;
  }

  if(!dados.senha){
    alert("Informe a senha.");
    return;
  }

  if(!dados.perfil_acesso_id){
    alert("Selecione o perfil de acesso.");
    return;
  }

  let resposta;

  if(id){
    resposta = await supabaseClient
      .from("usuarios_sistema")
      .update(dados)
      .eq("id", id);
  }else{
    resposta = await supabaseClient
      .from("usuarios_sistema")
      .insert([dados]);
  }

  if(resposta.error){
    alert("Erro ao salvar usuário: " + resposta.error.message);
    return;
  }

  fecharModal();
  carregarUsuariosSistema();

  alert("Usuário salvo com sucesso.");
}
async function carregarPermissoesUsuario(){

  permissoesUsuario = [];

  if(!usuarioLogado?.perfil_acesso_id){
    return;
  }

  const { data, error } = await supabaseClient
    .from("perfis_permissoes")
    .select("*")
    .eq("perfil_id", usuarioLogado.perfil_acesso_id)
    .eq("permitido", true);

  if(error){
    console.error("Erro ao carregar permissões:", error);
    return;
  }

  permissoesUsuario = (data || []).map(p => p.permissao);

  console.log("Permissões carregadas:", permissoesUsuario);
}
function temPermissao(chave){
  return pode(chave);
}
function adicionarItemPacote(){

  const area = document.getElementById("itensPacoteArea");

  if(!area) return;

  const index = area.querySelectorAll(".item-pacote").length;

  area.insertAdjacentHTML("beforeend", `
    <div class="card item-pacote" style="margin-bottom:15px;">
      <h3>Serviço ${index + 1}</h3>

      <label>Serviço</label>
      <select class="pacoteServicoItem" onchange="calcularTotalPacote()">
        <option value="">Selecione</option>
        ${(window.servicosPacoteCache || []).map(servico=>`
          <option value="${servico.id}">${servico.nome}</option>
        `).join("")}
      </select>

      <label>Quantidade de sessões</label>
      <input
        class="pacoteQuantidadeItem"
        type="number"
        min="1"
        value="1"
        oninput="calcularTotalPacote()"
      >

      <label>Valor por sessão</label>
      <input
        class="pacoteValorSessaoItem"
        type="number"
        min="0"
        value="0"
        oninput="calcularTotalPacote()"
      >
    </div>
  `);

  calcularTotalPacote();
}

function calcularTotalPacote(){

  let total = 0;

  document.querySelectorAll(".item-pacote").forEach((item)=>{

    const quantidade =
      Number(item.querySelector(".pacoteQuantidadeItem")?.value || 0);

    const valorSessao =
      Number(item.querySelector(".pacoteValorSessaoItem")?.value || 0);

    total += quantidade * valorSessao;

  });

  const campoTotal = document.getElementById("pacoteValor");

  if(campoTotal){
    campoTotal.value = total.toFixed(2);
  }
}
async function salvarFaturamentoPacote(agendamentoId){

  const { data: agendamento, error } = await supabaseClient
    .from("agendamentos")
    .select(`
      *,
      servicos(nome, comissao_padrao)
    `)
    .eq("id", agendamentoId)
    .single();

  if(error || !agendamento){
    alert("Agendamento não encontrado.");
    return;
  }

  const { data: saldoPacote } = await supabaseClient
    .from("pacotes_saldos")
    .select("*")
    .eq("id", agendamento.pacote_saldo_id)
    .single();

  const valorSessao = Number(saldoPacote?.valor_sessao || 0);

  if(valorSessao <= 0){
    alert("Este pacote não possui valor por sessão cadastrado. Confira o cadastro do pacote.");
    return;
  }

  await consumirPacoteSeNecessario(agendamento);

  const percentualComissao = await buscarPercentualComissao(
    agendamento.profissional_id,
    agendamento.servico_id,
    agendamento.servicos?.comissao_padrao || 0
  );

  const comandaResp = await supabaseClient
    .from("comandas")
    .insert([{
      unidade_id: unidadeAtualId,
      agendamento_id: agendamento.id,
      cliente_id: agendamento.cliente_id,
      profissional_id: agendamento.profissional_id,
      data: agendamento.data,
      subtotal: valorSessao,
      desconto: 0,
      total: valorSessao,
      status: "Fechada",
      forma_origem: "pacote"
    }])
    .select()
    .single();

  if(comandaResp.error){
    alert("Erro ao criar comanda do pacote: " + comandaResp.error.message);
    return;
  }

  await supabaseClient
    .from("comanda_itens")
    .insert([{
      comanda_id: comandaResp.data.id,
      servico_id: agendamento.servico_id,
      descricao: agendamento.servicos?.nome || "Serviço do pacote",
      valor: valorSessao,
      comissao_percentual: percentualComissao
    }]);

  await supabaseClient
    .from("agendamentos")
    .update({
      status: "Finalizado"
    })
    .eq("id", agendamento.id);

  fecharModal();
  carregarAgenda();

  alert("Atendimento de pacote finalizado com comissão calculada.");
}
async function cancelarAtendimentoFaturado(agendamento, comanda, motivo){

  if(!pode("comandas_cancelar")){
    alert("Você não tem permissão para cancelar faturamentos.");
    return;
  }

  const agora = new Date().toISOString();

  let comandasCancelar = [];

  if(comanda.faturamento_grupo_id){

    const { data: comandasGrupo } = await supabaseClient
      .from("comandas")
      .select("*")
      .eq("faturamento_grupo_id", comanda.faturamento_grupo_id);

    comandasCancelar = comandasGrupo || [];

  }else{

    comandasCancelar = [comanda];

  }

  const idsComandas = comandasCancelar.map(c => c.id);
 let idsAgendamentos = comandasCancelar
  .map(c => c.agendamento_id)
  .filter(Boolean);

const itensResp = await supabaseClient
  .from("comanda_itens")
  .select("agendamento_id")
  .in("comanda_id", idsComandas);

const idsItensAgendamentos = (itensResp.data || [])
  .map(item => item.agendamento_id)
  .filter(Boolean);

idsAgendamentos = [
  ...new Set([
    ...idsAgendamentos,
    ...idsItensAgendamentos
  ])
];
  const comandasComItensResp = await supabaseClient
  .from("comandas")
  .select(`
    cliente_id,
    data,
    comanda_itens(servico_id)
  `)
  .in("id", idsComandas);

const servicosCancelados = [];

(comandasComItensResp.data || []).forEach(c=>{
  (c.comanda_itens || []).forEach(item=>{
    if(item.servico_id){
      servicosCancelados.push(item.servico_id);
    }
  });
});

if(servicosCancelados.length > 0){

  const agsResp = await supabaseClient
    .from("agendamentos")
    .select("id")
    .eq("cliente_id", comanda.cliente_id)
    .eq("data", comanda.data)
    .in("servico_id", servicosCancelados);

  const idsPorServico = (agsResp.data || []).map(a => a.id);

  idsAgendamentos = [
    ...new Set([
      ...idsAgendamentos,
      ...idsPorServico
    ])
  ];

}

  await supabaseClient
    .from("historico_cancelamentos")
    .insert([{
      tipo: "faturamento",
      referencia_id: comanda.faturamento_grupo_id || comanda.id,
      cliente_id: comanda.cliente_id,
      profissional_id: comanda.profissional_id,
      valor: comandasCancelar.reduce((soma, c)=> soma + Number(c.total || 0), 0),
      motivo,
      dados_antigos: {
        agendamento,
        comanda,
        comandas_canceladas: comandasCancelar
      }
    }]);

  if(comanda.faturamento_grupo_id){

    await supabaseClient
      .from("faturamentos_grupos")
      .update({
        status: "Cancelado",
        cancelado_em: agora,
        motivo_cancelamento: motivo
      })
      .eq("id", comanda.faturamento_grupo_id);

  }

  await supabaseClient
    .from("comandas")
    .update({
      status: "Cancelada",
      cancelada: true,
      cancelada_em: agora,
      motivo_cancelamento: motivo
       })
    .in("id", idsComandas);


/*
==========================================
CANCELA OS PACOTES VINCULADOS ÀS COMANDAS
==========================================
*/

const {
  data: pacotesCanceladosPelaComanda,
  error: erroCancelarPacotesComanda
} = await supabaseClient
  .from("pacotes_clientes")
  .update({
    status: "Cancelado",
    ativo: false,
    cancelado_em: agora,
    motivo_cancelamento:
      motivo || "Comanda cancelada"
  })
  .in(
    "comanda_id",
    idsComandas
  )
  .select("id");

if(erroCancelarPacotesComanda){

  console.error(
    "Erro ao cancelar pacote vinculado à comanda:",
    erroCancelarPacotesComanda
  );

  alert(
    "A comanda foi cancelada, mas ocorreu um erro ao cancelar o pacote: " +
    erroCancelarPacotesComanda.message
  );

}

const idsPacotesCancelados =
  (pacotesCanceladosPelaComanda || [])
    .map(item => item.id)
    .filter(Boolean);

if(idsPacotesCancelados.length > 0){

  const {
    error: erroCancelarSaldosPacote
  } = await supabaseClient
    .from("pacotes_saldos")
    .update({
      cancelado: true,
      cancelado_em: agora
    })
    .in(
      "pacote_cliente_id",
      idsPacotesCancelados
    );

  if(erroCancelarSaldosPacote){

    console.error(
      "Erro ao cancelar saldos do pacote:",
      erroCancelarSaldosPacote
    );

  }

}


/*
==========================================
DEVOLVE AO ESTOQUE OS PRODUTOS CANCELADOS
==========================================
*/

const errosDevolucaoEstoque = [];

for(const idComandaCancelar of idsComandas){

  const {
    error: erroDevolucaoEstoque
  } = await supabaseClient.rpc(
    "devolver_produtos_comanda",
    {
      p_comanda_id:
        Number(idComandaCancelar)
    }
  );

  if(erroDevolucaoEstoque){

    console.error(
      "Erro ao devolver produtos da comanda:",
      idComandaCancelar,
      erroDevolucaoEstoque
    );

    errosDevolucaoEstoque.push(
      idComandaCancelar
    );

  }

}


/*
==========================================
CANCELA AS MOVIMENTAÇÕES DO CAIXA
==========================================
*/

await supabaseClient
  .from("caixa_movimentacoes")
  .update({
    cancelada: true,
    cancelada_em: agora,
    motivo_cancelamento: motivo
  })
  .in(
    "comanda_id",
    idsComandas
  );

  const { error: erroCancelarPendencias } = await supabaseClient
  .from("financeiro_lancamentos")
  .update({
    status: "CANCELADO"
  })
  .eq("origem", "COMANDA")
  .in("origem_id", idsComandas)
  .eq("status", "ATIVO");

if(erroCancelarPendencias){
  alert(
    "A comanda foi cancelada, mas ocorreu um erro ao cancelar a pendência: " +
    erroCancelarPendencias.message
  );
}
if(idsAgendamentos.length > 0){

  await supabaseClient
    .from("agendamentos")
    .update({
      status: "Agendado"
    })
    .in("id", idsAgendamentos);

}
await registrarHistoricoOperacao(
  "cancelamento_faturamento",
  String(comanda.id),
  "Cancelamento de faturamento realizado",
  {
    cliente_id: comanda.cliente_id,
    valor: comanda.total,
    motivo: motivo
  }
);
fecharModal();

carregarAgenda();
carregarComandas();
carregarPendenciasFinanceiras();

if(
  typeof carregarProdutosEstoque ===
  "function"
){
  carregarProdutosEstoque(
    window.produtosEstoqueAbaAtual ||
    "ativos"
  );
}

if(errosDevolucaoEstoque.length > 0){

  alert(
    "O faturamento foi cancelado, mas ocorreu um erro ao devolver produtos ao estoque nas comandas: " +
    errosDevolucaoEstoque.join(", ") +
    ". Confira o estoque antes de continuar."
  );

}else{

  alert(
    "Faturamento cancelado. Os produtos voltaram ao estoque e as comissões, o caixa e os relatórios financeiros foram atualizados."
  );

}
}

async function carregarComissoes(){

  const lista = document.getElementById("listaComissoes");

  if(!lista) return;

  const hoje = formatarDataISO(new Date());

  lista.innerHTML = `
   <div class="comissoes-filtros">
      <div>
        <label>Data inicial</label>
        <input id="comissaoDataInicio" type="date" value="${hoje}">
      </div>

      <div>
        <label>Data final</label>
        <input id="comissaoDataFim" type="date" value="${hoje}">
      </div>

      <button class="principal" onclick="gerarComissoesPorPeriodo()">
        Gerar
      </button>
    </div>

    <div id="resultadoComissoes"></div>
  `;

  gerarComissoesPorPeriodo();
}

async function gerarComissoesPorPeriodo(){

  const area = document.getElementById("resultadoComissoes");
  if(!area) return;

  const inicio = document.getElementById("comissaoDataInicio")?.value;
  const fim = document.getElementById("comissaoDataFim")?.value;

  area.innerHTML = "Carregando comissões...";

  let profissionaisQuery = supabaseClient
    .from("profissionais")
    .select("id,nome");

  if(pode("comissoes_ver_propria") && !pode("comissoes_ver_todas")){
    profissionaisQuery = profissionaisQuery.eq(
      "id",
      usuarioLogado?.profissional_id
    );
  }

  const profissionaisResp = await profissionaisQuery;

  const mapaProfissionais = {};

  (profissionaisResp.data || []).forEach(p=>{
    mapaProfissionais[p.id] = p.nome;
  });

  let comandasQuery = supabaseClient
    .from("comandas")
    .select(`
      *,
      clientes(nome),
      profissionais(nome),
      comanda_itens(
        id,
        descricao,
        valor,
        comissao_percentual,
        profissional_id,
        agendamento_id
      )
    `)
    .gte("data", inicio)
    .lte("data", fim)
    .in("status", ["Fechada", "Aberta", "Parcial"])
    .neq("cancelada", true);

  if(pode("comissoes_ver_propria") && !pode("comissoes_ver_todas")){
    comandasQuery = comandasQuery.eq(
      "profissional_id",
      usuarioLogado?.profissional_id
    );
  }

  const { data, error } = await comandasQuery
    .order("data", { ascending:true });

  if(error){
    area.innerHTML = "<div class='card'>Erro ao carregar comissões.</div>";
    return;
  }

  const porProfissional = {};

  (data || []).forEach((comanda)=>{

    const cliente = comanda.clientes?.nome || "Cliente não informado";

    (comanda.comanda_itens || []).forEach((item)=>{

      const profissionalId =
        item.profissional_id || comanda.profissional_id;

      if(
        pode("comissoes_ver_propria") &&
        !pode("comissoes_ver_todas") &&
        String(profissionalId) !== String(usuarioLogado?.profissional_id)
      ){
        return;
      }

      const profissional =
        mapaProfissionais[profissionalId] ||
        comanda.profissionais?.nome ||
        "Sem profissional";

      if(!porProfissional[profissional]){
        porProfissional[profissional] = {
          totalComissao: 0,
          totalAtendimentos: 0,
          itens: []
        };
      }

      const valorReal = Number(item.valor || 0);
      const percentual = Number(item.comissao_percentual || 0);
      const valorComissao = valorReal * (percentual / 100);

      porProfissional[profissional].totalComissao += valorComissao;
      porProfissional[profissional].totalAtendimentos += 1;

      porProfissional[profissional].itens.push({
        data: comanda.data,
        cliente,
        servico: item.descricao || "Serviço",
        valorReal,
        percentual,
        valorComissao
      });

    });

  });

  window.comissoesPeriodoCache = porProfissional;

 const nomesProfissionaisComissao = Object.keys(porProfissional);

if(nomesProfissionaisComissao.length === 0){
    area.innerHTML = "<div class='card'>Nenhuma comissão encontrada no período.</div>";
    return;
  }

  area.innerHTML = `
    <div class="tabela-comissoes">
      <div class="linha cabecalho">
        <span>Profissional</span>
        <span>Atendimentos</span>
        <span>Comissão total</span>
      </div>

${nomesProfissionaisComissao.map((profissional)=>{

        const dados = porProfissional[profissional];

        return `
          <div
            class="linha"
            style="cursor:pointer;"
            onclick="abrirPaginaDetalheComissao('${profissional.replace(/'/g, "\\'")}')"
          >
            <span>${profissional}</span>
            <span>${dados.totalAtendimentos}</span>
            <span>${dinheiro(dados.totalComissao)}</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}
function abrirDetalheComissao(profissional){

  const dados = window.comissoesPeriodoCache?.[profissional];

  if(!dados) return;

  const id = `detalheComissao_${normalizarClasse(profissional)}`;
  const area = document.getElementById(id);

  if(!area) return;

  if(area.style.display === "block"){
    area.style.display = "none";
    return;
  }

  area.style.display = "block";

  const resumoServicos = {};

  dados.itens.forEach(item=>{
    if(!resumoServicos[item.servico]){
      resumoServicos[item.servico] = 0;
    }

    resumoServicos[item.servico] += 1;
  });

  area.innerHTML = `
    <div class="card" style="margin-top:10px;">

      <h3>Detalhamento de ${profissional}</h3>

      <div class="linha-tabela cabecalho">
        <span>Data</span>
        <span>Cliente</span>
        <span>Serviço</span>
        <span>Valor real</span>
        <span>Comissão</span>
      </div>

      ${dados.itens.map(item=>`
        <div class="linha-tabela">
          <span>${formatarDataComanda(item.data)}</span>
          <span>${item.cliente}</span>
          <span>${item.servico}</span>
          <span>${dinheiro(item.valorReal)}</span>
          <span>${dinheiro(item.valorComissao)}</span>
        </div>
      `).join("")}

      <br>

      <h3>Resumo final</h3>

      <p><strong>Total de serviços:</strong> ${dados.totalAtendimentos}</p>

      ${Object.keys(resumoServicos).map(servico=>`
        <p>${resumoServicos[servico]} ${servico}</p>
      `).join("")}

      <p><strong>Total de comissões:</strong> ${dinheiro(dados.totalComissao)}</p>

    </div>
  `;
}
function abrirPaginaDetalheComissao(profissional){

  const dados = window.comissoesPeriodoCache?.[profissional];

  if(!dados) return;

  mostrarTela("comissao-detalhe");

  document.getElementById("tituloComissaoDetalhe").innerText =
    `Comissões - ${profissional}`;

  const area = document.getElementById("areaComissaoDetalhe");

  const resumoServicos = {};

  dados.itens.forEach(item=>{
    if(!resumoServicos[item.servico]){
      resumoServicos[item.servico] = 0;
    }

    resumoServicos[item.servico] += 1;
  });

  area.innerHTML = `
    <div class="comissao-detalhe-grid">

      <div class="comissao-resumo-card">
        <small>Total de serviços</small>
        <strong>${dados.totalAtendimentos}</strong>
      </div>

      <div class="comissao-resumo-card">
        <small>Total de comissões</small>
        <strong>${dinheiro(dados.totalComissao)}</strong>
      </div>

      <div class="comissao-resumo-card">
        <small>Tipos de serviços</small>
        <strong>${Object.keys(resumoServicos).length}</strong>
      </div>

    </div>

    <div class="card">
      <h3>Resumo por serviço</h3>

      ${Object.keys(resumoServicos).map(servico=>`
        <p>${resumoServicos[servico]} ${servico}</p>
      `).join("")}
    </div>

    <div class="comissao-detalhe-tabela">
      <div class="linha cabecalho">
        <span>Data</span>
        <span>Cliente</span>
        <span>Serviço</span>
        <span>Valor real</span>
        <span>Comissão</span>
      </div>

      ${dados.itens.map(item=>`
        <div class="linha">
          <span>${formatarDataComanda(item.data)}</span>
          <span>${item.cliente}</span>
          <span>${item.servico}</span>
          <span>${dinheiro(item.valorReal)}</span>
          <span>${dinheiro(item.valorComissao)}</span>
        </div>
      `).join("")}
    </div>
  `;
}

function abrirOpcoesHorarioAgenda(profissionalId, horario){

  abrirModal(`
    <h2>O que deseja fazer?</h2>

    <p>Horário selecionado: <strong>${horario}</strong></p>

        <button
      class="principal"
      onclick="
        abrirModalAgendamento(
          null,
          '${profissionalId}',
          '${horario}'
        )
      "
    >
      Novo agendamento
    </button>

    <button
      type="button"
      onclick="
        abrirVendaProdutoAgenda(
          '${profissionalId}',
          '${horario}'
        )
      "
    >
      Vender produto
    </button>

    <button
      onclick="
        abrirModalBloqueioAgenda(
          null,
          '${profissionalId}',
          '${horario}'
        )
      "
    >
      Bloquear horário
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}
async function abrirCadastroProdutoAgenda(
  profissionalPre = "",
  horario = ""
){
  if(!pode("produtos_criar")){
  alert("Você não tem permissão para cadastrar produtos.");
  return;
}

  window.produtoCadastroAgendaContexto = {
    profissionalPre,
    horario
  };

  abrirModal(`
    <h2>Cadastrar produto</h2>

    <label for="cadastroProdutoUsoInterno" style="display:block;margin-top:12px">Finalidade</label>
    <select id="cadastroProdutoUsoInterno">
      <option value="false">Para venda</option>
      <option value="true" >Uso interno</option>
    </select>

    <label>Nome do produto *</label>
    <input
      id="cadastroProdutoNome"
      type="text"
      placeholder="Ex.: Shampoo hidratante"
    >

    <div
      style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin-top:12px;
      "
    >
      <div>
        <label>Categoria</label>
        <input
          id="cadastroProdutoCategoria"
          type="text"
          placeholder="Ex.: Cabelos"
        >
      </div>

      <div>
        <label>Marca</label>
        <input
          id="cadastroProdutoMarca"
          type="text"
        >
      </div>
    </div>

    <label style="display:block; margin-top:12px;">
      Código
    </label>
    <input
      id="cadastroProdutoCodigo"
      type="text"
      placeholder="Código interno ou código de barras"
    >

    <div
      style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin-top:12px;
      "
    >
      ${podeVerCustoProduto() ? `
      <div>
        <label>Preço de custo</label>
        <input
          id="cadastroProdutoPrecoCusto"
          type="number"
          min="0"
          step="0.01"
          value="0"
        >
      </div>
      ` : ""}

      <div>
        <label>Preço de venda *</label>
        <input
          id="cadastroProdutoPrecoVenda"
          type="number"
          min="0"
          step="0.01"
        >
      </div>
    </div>

    <div
      style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin-top:12px;
      "
    >
      <div>
        <label>Estoque inicial</label>
        <input
          id="cadastroProdutoEstoqueInicial"
          type="number"
          min="0"
          step="1"
          value="0"
        >
      </div>

      <div>
        <label>Estoque mínimo</label>
        <input
          id="cadastroProdutoEstoqueMinimo"
          type="number"
          min="0"
          step="1"
          value="0"
        >
      </div>
    </div>

   ${pode("produtos_comissao") ? `
  <label style="display:block; margin-top:12px;">
    Comissão pela venda (%)
  </label>

  <input
    id="cadastroProdutoComissao"
    type="number"
    min="0"
    max="100"
    step="0.01"
    value="0"
  >

  <small style="display:block;margin-top:4px;">
    Use 0% para não pagar comissão pela venda.
  </small>
` : ""}

    <div
      style="
        display:flex;
        justify-content:flex-end;
        gap:10px;
        margin-top:20px;
      "
    >
      <button
        type="button"
        onclick="fecharModal()"
      >
        Cancelar
      </button>

      <button
        type="button"
        class="principal"
        onclick="salvarCadastroProdutoAgenda()"
      >
        Salvar produto
      </button>
    </div>
  `);
}
async function salvarCadastroProdutoAgenda(){

  const nome =
    document.getElementById(
      "cadastroProdutoNome"
    )?.value.trim();

  const categoria =
    document.getElementById(
      "cadastroProdutoCategoria"
    )?.value.trim() || "";

  const marca =
    document.getElementById(
      "cadastroProdutoMarca"
    )?.value.trim() || "";

  const codigo =
    document.getElementById(
      "cadastroProdutoCodigo"
    )?.value.trim() || "";

  const precoCusto =
    Number(
      document.getElementById(
        "cadastroProdutoPrecoCusto"
      )?.value || 0
    );

  const precoVenda =
    Number(
      document.getElementById(
        "cadastroProdutoPrecoVenda"
      )?.value || 0
    );

  const estoqueInicial =
    Number(
      document.getElementById(
        "cadastroProdutoEstoqueInicial"
      )?.value || 0
    );

  const estoqueMinimo =
    Number(
      document.getElementById(
        "cadastroProdutoEstoqueMinimo"
      )?.value || 0
    );

  const comissao =
    Number(
      document.getElementById(
        "cadastroProdutoComissao"
      )?.value || 0
    );


  if(!nome){
    alert("Informe o nome do produto.");
    return;
  }


  const usoInterno = document.getElementById("cadastroProdutoUsoInterno")?.value === "true";
  if(precoVenda <= 0){
    alert("Informe um preço de venda válido.");
    return;
  }


  if(
    precoCusto < 0 ||
    estoqueInicial < 0 ||
    estoqueMinimo < 0 ||
    comissao < 0 ||
    comissao > 100
  ){
    alert("Confira os valores informados.");
    return;
  }


  const botao =
    document.querySelector(
      `button[onclick="salvarCadastroProdutoAgenda()"]`
    );

  if(botao){
    botao.disabled = true;
    botao.textContent = "Salvando...";
  }


  try {

    const { error } =
      await supabaseClient.rpc(
        "cadastrar_produto_com_finalidade",
        {
          p_unidade_id:
            Number(unidadeAtualId),

          p_nome:
            nome,

          p_categoria:
            categoria,

          p_marca:
            marca,

          p_codigo:
            codigo,

          p_preco_custo:
            precoCusto,

          p_preco_venda:
            precoVenda,

          p_uso_interno: usoInterno,
          p_estoque_inicial:
            estoqueInicial,

          p_estoque_minimo:
            estoqueMinimo,

          p_comissao_percentual:
            comissao,

          p_registrado_por:
            usuarioLogado?.id || null
        }
      );


    if(error){
      throw error;
    }


    const contexto =
      window.produtoCadastroAgendaContexto || {};


    alert("Produto cadastrado com sucesso.");


    await abrirVendaProdutoAgenda(
      contexto.profissionalPre || "",
      contexto.horario || ""
    );


  } catch(error){

    console.error(
      "Erro ao cadastrar produto:",
      error
    );

    alert(
      error?.message ||
      "Não foi possível cadastrar o produto."
    );


    if(botao){
      botao.disabled = false;
      botao.textContent = "Salvar produto";
    }

  }

}
function podeVerCustoProduto(){
  return ["duda", "eduarda"].includes(String(usuarioLogado?.usuario || "").trim().toLowerCase());
}

async function abrirEditarProduto(produtoId){
  if(!pode("produtos_editar")){
  alert("Você não tem permissão para editar produtos.");
  return;
}

  const { data: produto, error } =
    await supabaseClient
      .from("produtos")
      .select(`id,nome,categoria,marca,codigo,preco_venda,estoque_minimo,estoque_atual,comissao_venda_percentual,uso_interno${podeVerCustoProduto() ? ",preco_custo" : ""}`)
      .eq("id", produtoId)
      .eq("unidade_id", unidadeAtualId)
      .single();


  if(error || !produto){

    console.error(
      "Erro ao buscar produto:",
      error
    );

    alert("Não foi possível localizar o produto.");
    return;
  }


  abrirModal(`
    <h2>Editar produto</h2>

    <input
      id="editarProdutoId"
      type="hidden"
      value="${produto.id}"
    >

    <label for="editarProdutoUsoInterno" style="display:block;margin-top:12px">Finalidade</label>
    <select id="editarProdutoUsoInterno">
      <option value="false">Para venda</option>
      <option value="true" ${produto.uso_interno ? "selected" : ""}>Uso interno</option>
    </select>

    <label>Nome do produto *</label>
    <input
      id="editarProdutoNome"
      type="text"
      value="${financeiroEscaparHTML(produto.nome || "")}"
    >

    <div
      style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin-top:12px;
      "
    >
      <div>
        <label>Categoria</label>

        <input
          id="editarProdutoCategoria"
          type="text"
          value="${financeiroEscaparHTML(
            produto.categoria || ""
          )}"
        >
      </div>

      <div>
        <label>Marca</label>

        <input
          id="editarProdutoMarca"
          type="text"
          value="${financeiroEscaparHTML(
            produto.marca || ""
          )}"
        >
      </div>
    </div>

    <label style="display:block; margin-top:12px;">
      Código
    </label>

    <input
      id="editarProdutoCodigo"
      type="text"
      value="${financeiroEscaparHTML(
        produto.codigo || ""
      )}"
    >

    <div
      style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin-top:12px;
      "
    >
      ${podeVerCustoProduto() ? `
      <div>
        <label>Preço de custo</label>

        <input
          id="editarProdutoPrecoCusto"
          type="number"
          min="0"
          step="0.01"
          value="${Number(produto.preco_custo || 0)}"
        >
      </div>
      ` : ""}

      <div>
        <label>Preço de venda *</label>

        <input
          id="editarProdutoPrecoVenda"
          type="number"
          min="0"
          step="0.01"
          value="${Number(produto.preco_venda || 0)}"
        >
      </div>
    </div>

    <div
      style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin-top:12px;
      "
    >
      <div>
        <label>Estoque mínimo</label>

        <input
          id="editarProdutoEstoqueMinimo"
          type="number"
          min="0"
          step="1"
          value="${Number(produto.estoque_minimo || 0)}"
        >
      </div>

     ${pode("produtos_comissao") ? `
  <div>
    <label>Comissão pela venda (%)</label>

    <input
      id="editarProdutoComissao"
      type="number"
      min="0"
      max="100"
      step="0.01"
      value="${
        Number(
          produto.comissao_venda_percentual || 0
        )
      }"
    >

    <small style="display:block;margin-top:4px;">
      Use 0% para retirar a comissão.
    </small>
  </div>
` : ""}
    </div>

    <p style="margin-top:15px;">
      Estoque atual:
      <strong>
        ${Number(produto.estoque_atual || 0)}
      </strong>
    </p>

    <small>
      Para alterar a quantidade, use o botão
      “Movimentar estoque”. Assim o histórico não vira bagunça.
    </small>

    <div
      style="
        display:flex;
        justify-content:flex-end;
        gap:10px;
        margin-top:20px;
      "
    >
      <button
        type="button"
        onclick="fecharModal()"
      >
        Cancelar
      </button>

      <button
        type="button"
        class="principal"
        onclick="salvarEdicaoProduto()"
      >
        Salvar alterações
      </button>
    </div>
  `);

}
async function salvarEdicaoProduto(){

  const produtoId =
    Number(
      document.getElementById(
        "editarProdutoId"
      )?.value
    );

  const nome =
    document.getElementById(
      "editarProdutoNome"
    )?.value.trim();

  const categoria =
    document.getElementById(
      "editarProdutoCategoria"
    )?.value.trim() || null;

  const marca =
    document.getElementById(
      "editarProdutoMarca"
    )?.value.trim() || null;

  const codigo =
    document.getElementById(
      "editarProdutoCodigo"
    )?.value.trim() || null;

  const precoCusto =
    Number(
      document.getElementById(
        "editarProdutoPrecoCusto"
      )?.value || 0
    );

  const precoVenda =
    Number(
      document.getElementById(
        "editarProdutoPrecoVenda"
      )?.value || 0
    );

  const estoqueMinimo =
    Number(
      document.getElementById(
        "editarProdutoEstoqueMinimo"
      )?.value || 0
    );

 const comissao =
  pode("produtos_comissao")
    ? Number(
        document.getElementById(
          "editarProdutoComissao"
        )?.value || 0
      )
    : null;


  if(!produtoId){
    alert("Produto inválido.");
    return;
  }


  if(!nome){
    alert("Informe o nome do produto.");
    return;
  }


  const usoInterno = document.getElementById("editarProdutoUsoInterno")?.value === "true";
  if(precoCusto < 0 || precoVenda <= 0){

    alert("Confira os preços informados.");
    return;

  }


  if(
    estoqueMinimo < 0 ||
    comissao < 0 ||
    comissao > 100
  ){

    alert("Confira o estoque mínimo e a comissão.");
    return;

  }


  const botao =
    document.querySelector(
      `button[onclick="salvarEdicaoProduto()"]`
    );


  if(botao){

    botao.disabled = true;
    botao.textContent = "Salvando...";

  }


  const { error } =
    await supabaseClient
      .from("produtos")
      .update({
        nome,
        categoria,
        marca,
        codigo,
        ...(podeVerCustoProduto() ? { preco_custo: precoCusto } : {}),
        preco_venda: precoVenda,
        uso_interno: usoInterno,
        estoque_minimo: estoqueMinimo,
        ...(pode("produtos_comissao")
  ? {
      comissao_venda_percentual:
        comissao
    }
  : {}),
        atualizado_em:
          new Date().toISOString()
      })
      .eq("id", produtoId)
      .eq("unidade_id", unidadeAtualId);


  if(error){

    console.error(
      "Erro ao editar produto:",
      error
    );

    alert(
      error.message ||
      "Não foi possível salvar as alterações."
    );


    if(botao){

      botao.disabled = false;
      botao.textContent = "Salvar alterações";

    }

    return;
  }


  fecharModal();

  await carregarProdutosEstoque();

  alert("Produto atualizado com sucesso.");

}
async function abrirMovimentarEstoqueProduto(produtoId){
  if(!pode("produtos_estoque")){
  alert("Você não tem permissão para movimentar o estoque.");
  return;
}

  const { data: produto, error } =
    await supabaseClient
      .from("produtos")
      .select(`
        id,
        nome,
        estoque_atual
      `)
      .eq("id", produtoId)
      .eq("unidade_id", unidadeAtualId)
      .single();


  if(error || !produto){

    console.error(
      "Erro ao localizar produto:",
      error
    );

    alert("Não foi possível localizar o produto.");
    return;
  }


  abrirModal(`
    <h2>Movimentar estoque</h2>

    <p>
      Produto:
      <strong>
        ${financeiroEscaparHTML(produto.nome)}
      </strong>
    </p>

    <p>
      Estoque atual:
      <strong>
        ${Number(produto.estoque_atual || 0)}
      </strong>
    </p>

    <input
      id="movimentarEstoqueProdutoId"
      type="hidden"
      value="${produto.id}"
    >

    <label>Tipo de movimentação</label>

    <select id="movimentarEstoqueTipo">
      <option value="ENTRADA">
        Entrada de mercadoria
      </option>

      <option value="AJUSTE_ENTRADA">
        Correção para aumentar o estoque
      </option>

      <option value="AJUSTE_SAIDA">
        Correção para diminuir o estoque
      </option>
    </select>

    <label style="display:block; margin-top:12px;">
      Quantidade
    </label>

    <input
      id="movimentarEstoqueQuantidade"
      type="number"
      min="1"
      step="1"
      value="1"
    >

    <label style="display:block; margin-top:12px;">
      Motivo ou observação
    </label>

    <textarea
      id="movimentarEstoqueObservacao"
      rows="3"
      placeholder="Ex.: Compra de fornecedor, produto danificado ou correção de contagem"
      style="
        width:100%;
        resize:vertical;
      "
    ></textarea>

    <div
      style="
        display:flex;
        justify-content:flex-end;
        gap:10px;
        margin-top:20px;
      "
    >
      <button
        type="button"
        onclick="fecharModal()"
      >
        Cancelar
      </button>

      <button
        type="button"
        class="principal"
        onclick="confirmarMovimentacaoEstoqueProduto()"
      >
        Confirmar movimentação
      </button>
    </div>
  `);

}
async function confirmarMovimentacaoEstoqueProduto(){

  const produtoId =
    Number(
      document.getElementById(
        "movimentarEstoqueProdutoId"
      )?.value
    );

  const tipo =
    document.getElementById(
      "movimentarEstoqueTipo"
    )?.value;

  const quantidade =
    Number(
      document.getElementById(
        "movimentarEstoqueQuantidade"
      )?.value
    );

  const observacao =
    document.getElementById(
      "movimentarEstoqueObservacao"
    )?.value.trim() || "";


  if(!produtoId){

    alert("Produto inválido.");
    return;

  }


  if(
    !Number.isInteger(quantidade) ||
    quantidade <= 0
  ){

    alert("Informe uma quantidade inteira maior que zero.");
    return;

  }


  if(
    ![
      "ENTRADA",
      "AJUSTE_ENTRADA",
      "AJUSTE_SAIDA"
    ].includes(tipo)
  ){

    alert("Selecione um tipo de movimentação válido.");
    return;

  }


  if(
    tipo !== "ENTRADA" &&
    !observacao
  ){

    alert("Informe o motivo do ajuste de estoque.");
    return;

  }


  const botao =
    document.querySelector(
      `button[onclick="confirmarMovimentacaoEstoqueProduto()"]`
    );


  if(botao){

    botao.disabled = true;
    botao.textContent = "Salvando...";

  }


  const { data: novoEstoque, error } =
    await supabaseClient.rpc(
      "movimentar_estoque_produto",
      {
        p_produto_id:
          produtoId,

        p_unidade_id:
          Number(unidadeAtualId),

        p_tipo:
          tipo,

        p_quantidade:
          quantidade,

        p_observacao:
          observacao,

        p_registrado_por:
          usuarioLogado?.id || null
      }
    );


  if(error){

    console.error(
      "Erro ao movimentar estoque:",
      error
    );

    alert(
      error.message ||
      "Não foi possível movimentar o estoque."
    );


    if(botao){

      botao.disabled = false;
      botao.textContent = "Confirmar movimentação";

    }

    return;
  }


  fecharModal();

  await carregarProdutosEstoque();

  alert(
    `Estoque atualizado. Quantidade atual: ${
      Number(novoEstoque || 0)
    }.`
  );

}
async function abrirHistoricoEstoqueProduto(produtoId){
  if(!pode("produtos_estoque")){
  alert("Você não tem permissão para visualizar o histórico do estoque.");
  return;
}

  const [
    produtoResposta,
    movimentacoesResposta
  ] = await Promise.all([

    supabaseClient
      .from("produtos")
      .select("id,nome,estoque_atual")
      .eq("id", produtoId)
      .eq("unidade_id", unidadeAtualId)
      .single(),

    supabaseClient
      .from("produtos_estoque_movimentacoes")
      .select(`
        id,
        tipo,
        quantidade,
        estoque_anterior,
        estoque_novo,
        origem_tipo,
        observacao,
        created_at
      `)
      .eq("produto_id", produtoId)
      .eq("unidade_id", unidadeAtualId)
      .order("created_at", {
        ascending:false
      })

  ]);


  const produto =
    produtoResposta.data;

  const movimentacoes =
    movimentacoesResposta.data || [];


  if(
    produtoResposta.error ||
    !produto
  ){

    console.error(
      "Erro ao localizar produto:",
      produtoResposta.error
    );

    alert("Não foi possível localizar o produto.");
    return;
  }


 if(movimentacoesResposta.error){

  console.error(
    "Erro ao carregar histórico:",
    movimentacoesResposta.error
  );

  alert(
    "Erro ao carregar histórico: " +
    movimentacoesResposta.error.message
  );

  return;
}

  const nomesTipos = {

    ENTRADA:
      "Entrada de mercadoria",

    SAIDA:
      "Venda do produto",

    AJUSTE_ENTRADA:
      "Ajuste de entrada",

    AJUSTE_SAIDA:
      "Ajuste de saída",

    ESTORNO:
      "Estorno"

  };


  abrirModal(`
    <h2>Histórico de estoque</h2>

    <p>
      Produto:
      <strong>
        ${financeiroEscaparHTML(produto.nome)}
      </strong>
    </p>

    <p>
      Estoque atual:
      <strong>
        ${Number(produto.estoque_atual || 0)}
      </strong>
    </p>

    <hr>

    ${
      movimentacoes.length === 0
        ? `
          <p>
            Nenhuma movimentação registrada.
          </p>
        `
        : movimentacoes.map(movimento => {

            const entrada =
              [
                "ENTRADA",
                "AJUSTE_ENTRADA",
                "ESTORNO"
              ].includes(movimento.tipo);

           const dataHora =
  movimento.created_at
    ? new Date(
        movimento.created_at
      ).toLocaleString(
        "pt-BR"
      )
    : "-";

            return `
              <div
                class="card"
                style="
                  border-left:4px solid ${
                    entrada
                      ? "#2e8b57"
                      : "#c0392b"
                  };
                  margin-bottom:10px;
                "
              >
                <div
                  style="
                    display:flex;
                    justify-content:space-between;
                    gap:10px;
                  "
                >
                  <strong>
                    ${
                      nomesTipos[movimento.tipo] ||
                      movimento.tipo
                    }
                  </strong>

                  <strong
                    style="
                      color:${
                        entrada
                          ? "#2e8b57"
                          : "#c0392b"
                      };
                    "
                  >
                    ${entrada ? "+" : "-"}${
                      Number(movimento.quantidade || 0)
                    }
                  </strong>
                </div>

                <p style="margin:8px 0;">
                  Estoque:
                  ${Number(
                    movimento.estoque_anterior || 0
                  )}
                  →
                  ${Number(
                    movimento.estoque_novo || 0
                  )}
                </p>

                <small>${dataHora}</small>

                ${
                  movimento.observacao
                    ? `
                      <p style="margin-bottom:0;">
                        ${financeiroEscaparHTML(
                          movimento.observacao
                        )}
                      </p>
                    `
                    : ""
                }
              </div>
            `;

          }).join("")
    }

    <div
      style="
        display:flex;
        justify-content:flex-end;
        margin-top:15px;
      "
    >
      <button
        type="button"
        onclick="fecharModal()"
      >
        Fechar
      </button>
    </div>
  `);

}
async function alterarStatusProduto(
  produtoId,
  novoStatus
){

  if(!pode("produtos_status")){
    alert(
      "Você não tem permissão para ativar ou desativar produtos."
    );
    return;
  }

  const acao =
    novoStatus
      ? "ativar"
      : "desativar";


  const confirmado =
    confirm(
      `Deseja realmente ${acao} este produto?`
    );


  if(!confirmado){
    return;
  }


  const { error } =
    await supabaseClient
      .from("produtos")
     .update({
  ativo:
    novoStatus
})
      .eq("id", produtoId)
      .eq("unidade_id", unidadeAtualId);


  if(error){

    console.error(
      "Erro ao alterar status do produto:",
      error
    );

    alert(
      error.message ||
      "Não foi possível alterar o produto."
    );

    return;
  }

await carregarProdutosEstoque(
  window.produtosEstoqueAbaAtual ||
  "ativos"
);

abrirAbaProdutosEstoque(
  window.produtosEstoqueAbaAtual ||
  "ativos"
);

alert(
  novoStatus
    ? "Produto ativado com sucesso."
    : "Produto desativado com sucesso."
);

}
async function abrirVendaProdutoAgenda(
  profissionalPre = "",
  horario = ""
){
  if(!pode("produtos_vender")){
    alert("Você não tem permissão para vender produtos.");
    return;
  }

  const [clientes, profissionais] = await Promise.all([
    obterClientes(),
    obterProfissionais()
  ]);

  const { data: produtos, error } = await supabaseClient
    .from("produtos")
    .select("id,nome,estoque_atual,preco_venda,comissao_venda_percentual")
    .eq("ativo", true)
    .eq("unidade_id", unidadeAtualId)
    .order("nome");

  if(error){
    console.error(error);
    alert("Erro ao carregar os produtos.");
    return;
  }

  if(!produtos?.length){
    abrirCadastroProdutoAgenda(profissionalPre, horario);
    return;
  }

  window.produtosVendaAgendaCache = produtos;
  window.clientesVendaProdutoCache = clientes || [];
  window.salvandoVendaProdutos = false;

  abrirModal(`
    <h2>Vender produtos</h2>

    <fieldset
      id="vendaProdutosFormulario"
      style="border:0;padding:0;margin:0;min-width:0;"
    >
      <label>Data da venda</label>
      <input
        id="vendaProdutoData"
        type="date"
        value="${formatarDataISO(dataAgenda)}"
        readonly
      >

      <label>Cliente</label>
      <input id="vendaProdutoCliente" type="hidden" value="">

      <input
        id="vendaProdutoClienteBusca"
        type="text"
        placeholder="Digite o nome da cliente"
        autocomplete="off"
        oninput="buscarClienteVendaProduto()"
      >

      <div
        id="vendaProdutoClienteResultados"
        style="max-height:220px;overflow-y:auto;"
      ></div>

      <label>Vendido por</label>
      <select id="vendaProdutoVendedor">
        <option value="">Selecione o vendedor</option>

        ${(profissionais || []).map(profissional => `
          <option
            value="${Number(profissional.id)}"
            ${
              String(profissional.id) === String(profissionalPre)
                ? "selected"
                : ""
            }
          >
            ${escaparTextoVendaProduto(profissional.nome)}
          </option>
        `).join("")}
      </select>

      <hr style="margin:20px 0;">

      <div id="vendaProdutosItens"></div>

      <button
        type="button"
        onclick="adicionarItemVendaProduto()"
        style="margin:12px 0;"
      >
        Deseja adicionar mais algum produto?
      </button>

      <div class="card" style="margin-top:16px;padding:15px;">
        <small>Total da venda</small>

        <div
          id="vendaProdutoTotal"
          style="font-size:24px;font-weight:700;margin-top:4px;"
        >
          R$ 0,00
        </div>
      </div>

      <div class="card" style="margin-top:16px;padding:14px;">
        <strong>Pagamento pela comanda</strong>
        <p style="margin:6px 0 0;">
          Os produtos serão adicionados à comanda aberta
          da cliente e cobrados junto com os serviços.
        </p>
      </div>

      <div style="
        display:flex;
        justify-content:flex-end;
        gap:10px;
        margin-top:22px;
      ">
        <button type="button" onclick="fecharModal()">
          Cancelar
        </button>

        <button
          id="botaoConfirmarVendaProdutos"
          type="button"
          class="principal"
          onclick="confirmarVendaProdutoAgenda()"
        >
          Adicionar à comanda
        </button>
      </div>
    </fieldset>
  `);

  adicionarItemVendaProduto();
}

function escaparTextoVendaProduto(valor){
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function adicionarItemVendaProduto(){

  const lista = document.getElementById("vendaProdutosItens");
  if(!lista || window.salvandoVendaProdutos) return;

  const linha = document.createElement("div");

  linha.className = "card item-venda-produto";
  linha.style.cssText = "margin-bottom:12px;padding:14px;";

  linha.innerHTML = `
    <label>Produto</label>

    <select
      data-campo="produto"
      onchange="atualizarProdutoSelecionadoAgenda(this)"
    >
      <option value="">Selecione o produto</option>

      ${(window.produtosVendaAgendaCache || []).map(produto => `
        <option value="${Number(produto.id)}">
          ${escaparTextoVendaProduto(produto.nome)}
          — Estoque: ${Number(produto.estoque_atual || 0)}
        </option>
      `).join("")}
    </select>

    <div style="
      display:grid;
      grid-template-columns:repeat(auto-fit,minmax(100px,1fr));
      gap:10px;
      margin-top:12px;
    ">
      <div>
        <label>Quantidade</label>
        <input
          data-campo="quantidade"
          type="number"
          min="1"
          step="1"
          value="1"
          oninput="calcularVendaProdutoAgenda()"
        >
      </div>

      <div>
        <label>Valor unitário</label>
        <input
          data-campo="valor"
          type="number"
          min="0"
          step="0.01"
          value="0"
          oninput="calcularVendaProdutoAgenda()"
        >
      </div>

      <div>
        <label>Desconto deste produto</label>
        <input
          data-campo="desconto"
          type="number"
          min="0"
          step="0.01"
          value="0"
          oninput="calcularVendaProdutoAgenda()"
        >
      </div>
    </div>

    <div style="
      display:flex;
      justify-content:space-between;
      align-items:center;
      gap:10px;
      margin-top:12px;
    ">
      <strong data-campo="total">R$ 0,00</strong>

      <button
        type="button"
        onclick="removerItemVendaProduto(this)"
      >
        Remover produto
      </button>
    </div>
  `;

  lista.appendChild(linha);
  calcularVendaProdutoAgenda();
}

function removerItemVendaProduto(botao){

  if(window.salvandoVendaProdutos) return;

  const linhas = document.querySelectorAll(
    "#vendaProdutosItens .item-venda-produto"
  );

  if(linhas.length <= 1){
    alert("Mantenha pelo menos um produto na venda.");
    return;
  }

  botao.closest(".item-venda-produto")?.remove();
  calcularVendaProdutoAgenda();
}

function atualizarProdutoSelecionadoAgenda(campo){

  const linha = campo?.closest(".item-venda-produto");
  if(!linha) return;

  const produto = (window.produtosVendaAgendaCache || [])
    .find(item => String(item.id) === String(campo.value));

  const quantidade = linha.querySelector(
    '[data-campo="quantidade"]'
  );

  quantidade.value = "1";

  if(produto){
    quantidade.max = Number(produto.estoque_atual || 0);
  }else{
    quantidade.removeAttribute("max");
  }

  linha.querySelector('[data-campo="valor"]').value =
    Number(produto?.preco_venda || 0).toFixed(2);

  linha.querySelector('[data-campo="desconto"]').value = "0";

  calcularVendaProdutoAgenda();
}

function calcularVendaProdutoAgenda(){

  const arredondar = valor =>
    Math.round((valor + Number.EPSILON) * 100) / 100;

  const linhas = document.querySelectorAll(
    "#vendaProdutosItens .item-venda-produto"
  );

  const itens = Array.from(linhas).map(linha => {

    const ler = campo =>
      linha.querySelector(`[data-campo="${campo}"]`).value;

    const produtoId = Number(ler("produto"));
    const quantidade = Number(ler("quantidade"));
    const valorUnitario = Number(ler("valor"));
    const desconto = Number(ler("desconto"));

    const produto = (window.produtosVendaAgendaCache || [])
      .find(item => String(item.id) === String(produtoId));

    const subtotal = arredondar(quantidade * valorUnitario);

    const total = Math.max(
      0,
      arredondar(subtotal - desconto)
    );

    linha.querySelector('[data-campo="total"]').textContent =
      Number.isFinite(total) ? dinheiro(total) : "Valor inválido";

    return {
      produto,
      produtoId,
      quantidade,
      valorUnitario,
      desconto,
      subtotal,
      total,
      percentualComissao: Number(
        produto?.comissao_venda_percentual || 0
      )
    };
  });

  const total = arredondar(
    itens.reduce((soma, item) =>
      soma + (Number.isFinite(item.total) ? item.total : 0),
      0
    )
  );

  const areaTotal = document.getElementById("vendaProdutoTotal");

  if(areaTotal){
    areaTotal.textContent = dinheiro(total);
  }

  return { itens, total };
}

async function confirmarVendaProdutoAgenda(){

  if(window.salvandoVendaProdutos) return;

  if(!pode("produtos_vender")){
    alert("Você não tem permissão para vender produtos.");
    return;
  }

  const clienteId = Number(
    document.getElementById("vendaProdutoCliente")?.value || 0
  );

  const vendedorId = Number(
    document.getElementById("vendaProdutoVendedor")?.value || 0
  );

  const dataVenda =
    document.getElementById("vendaProdutoData")?.value;

  const { itens, total } = calcularVendaProdutoAgenda();

  if(!clienteId){
    alert("Digite o nome e selecione a cliente nas opções.");
    return;
  }

  if(!dataVenda){
    alert("Informe a data da venda.");
    return;
  }

  if(!itens.length){
    alert("Adicione pelo menos um produto.");
    return;
  }

  const quantidades = new Map();

  for(const [indice, item] of itens.entries()){

    if(!item.produto){
      alert(`Selecione o produto no item ${indice + 1}.`);
      return;
    }

    if(!Number.isInteger(item.quantidade) || item.quantidade <= 0){
      alert(`Informe uma quantidade válida para ${item.produto.nome}.`);
      return;
    }

    if(
      !Number.isFinite(item.valorUnitario) ||
      item.valorUnitario < 0 ||
      !Number.isFinite(item.subtotal)
    ){
      alert(`Informe um valor válido para ${item.produto.nome}.`);
      return;
    }

    if(
      !Number.isFinite(item.desconto) ||
      item.desconto < 0 ||
      item.desconto > item.subtotal
    ){
      alert(`Confira o desconto de ${item.produto.nome}.`);
      return;
    }

    if(
      !Number.isFinite(item.percentualComissao) ||
      item.percentualComissao < 0 ||
      item.percentualComissao > 100
    ){
      alert(`Confira a comissão cadastrada em ${item.produto.nome}.`);
      return;
    }

    if(item.percentualComissao > 0 && !vendedorId){
      alert("Selecione quem realizou a venda.");
      return;
    }

    // Soma também produtos repetidos em linhas diferentes.
    const quantidadeTotal =
      (quantidades.get(item.produtoId) || 0) + item.quantidade;

    quantidades.set(item.produtoId, quantidadeTotal);

    if(quantidadeTotal > Number(item.produto.estoque_atual || 0)){
      alert(
        `Estoque insuficiente de ${item.produto.nome}. ` +
        `Disponível: ${item.produto.estoque_atual || 0}.`
      );
      return;
    }
  }

  const resumo = itens.map(item =>
    `${item.quantidade}x ${item.produto.nome}: ${dinheiro(item.total)}`
  ).join("\n");

  if(!confirm(
    `Adicionar à comanda?\n\n${resumo}\n\nTotal: ${dinheiro(total)}`
  )){
    return;
  }

  const formulario =
    document.getElementById("vendaProdutosFormulario");

  const botao =
    document.getElementById("botaoConfirmarVendaProdutos");

  window.salvandoVendaProdutos = true;

  if(formulario) formulario.disabled = true;
  if(botao) botao.textContent = "Adicionando...";

  try{

    const { data: comandaId, error } =
      await supabaseClient.rpc(
        "lancar_produtos_na_comanda",
        {
          p_unidade_id: Number(unidadeAtualId),
          p_cliente_id: clienteId,
          p_vendedor_id: vendedorId || null,
          p_data: dataVenda,

          p_itens: itens.map(item => ({
            produto_id: item.produtoId,
            quantidade: item.quantidade,
            valor_unitario: item.valorUnitario,
            desconto: item.desconto
          }))
        }
      );

    if(error) throw error;

    fecharModal();

    alert(`Produtos adicionados à comanda #${comandaId}.`);

    // Falhas ao atualizar a tela não são falhas na venda.
    try{
      if(typeof carregarComandas === "function"){
        await carregarComandas();
      }

      if(typeof carregarProdutosEstoque === "function"){
        await carregarProdutosEstoque(
          window.produtosEstoqueAbaAtual || "ativos"
        );
      }
    }catch(erroAtualizacao){
      console.error("Erro ao atualizar a tela:", erroAtualizacao);
    }

  }catch(erro){

    console.error("Erro ao vender produtos:", erro);

    alert(
      "Nenhum produto desta tentativa foi adicionado.\n\n" +
      (erro?.message || "Não foi possível concluir a venda.")
    );

  }finally{

    window.salvandoVendaProdutos = false;

    if(formulario) formulario.disabled = false;
    if(botao) botao.textContent = "Adicionar à comanda";
  }
}

async function abrirModalBloqueioAgenda(id = null, profissionalPre = "", horarioPre = ""){

  let bloqueio = null;

  if(id){
    const resp = await supabaseClient
      .from("bloqueios_agenda")
      .select("*")
      .eq("id", id)
      .single();

    bloqueio = resp.data;
  }

  const inicio = bloqueio?.horario_inicio?.slice(0,5) || horarioPre || "12:00";
  const fim = bloqueio?.horario_fim?.slice(0,5) || somarMinutosHorario(inicio, 60);

  abrirModal(`
    <h2>${id ? "Editar bloqueio" : "Bloquear horário"}</h2>

    <input id="bloqueioId" type="hidden" value="${bloqueio?.id || ""}">
    <input id="bloqueioProfissional" type="hidden" value="${bloqueio?.profissional_id || profissionalPre}">

    <label>Horário de início do bloqueio</label>
    <input id="bloqueioInicio" type="time" value="${inicio}">

    <label>Horário final do bloqueio</label>
    <input id="bloqueioFim" type="time" value="${fim}">

    <label>Descrição do bloqueio</label>
    <input
      id="bloqueioMotivo"
      value="${bloqueio?.motivo || ""}"
      placeholder="Ex: Almoço, Reunião, Folga"
    >

    <input
      id="bloqueioData"
      type="hidden"
      value="${bloqueio?.data || formatarDataISO(dataAgenda)}"
    >

    <label style="display:flex;gap:10px;align-items:center;">
      <input
        id="bloqueioRepetir"
        type="checkbox"
        style="width:auto;height:auto;"
        ${bloqueio?.recorrencia_ativa ? "checked" : ""}
      >
      Repetir bloqueio
    </label>

    <div class="form-grid-2">
      <div>
        <label>Intervalo em dias</label>
        <input
          id="bloqueioIntervalo"
          type="number"
          min="1"
          value="${bloqueio?.recorrencia_intervalo_dias || 7}"
        >
      </div>

      <div>
        <label>Repetir até</label>
        <input
          id="bloqueioRepetirAte"
          type="date"
          value="${bloqueio?.recorrencia_ate || ""}"
        >
      </div>
    </div>

    <button class="principal" onclick="salvarBloqueioAgenda()">
      Salvar bloqueio
    </button>

    ${id ? `
      <button onclick="excluirBloqueioAgenda(${id})">
        Excluir bloqueio
      </button>
    ` : ""}

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}

async function salvarBloqueioAgenda(){if(!pode("agenda_bloqueio")){

  alert(
    "Você não tem permissão para criar ou editar bloqueios na agenda."
  );

  fecharModal();
  return;

}

  const id = document.getElementById("bloqueioId").value;

  const repetir = document.getElementById("bloqueioRepetir")?.checked || false;
  const repetirAte = document.getElementById("bloqueioRepetirAte")?.value || null;
  const intervalo = Number(document.getElementById("bloqueioIntervalo")?.value || 7);

  const dados = {
    unidade_id: unidadeAtualId,
    profissional_id: Number(document.getElementById("bloqueioProfissional").value),
    data: document.getElementById("bloqueioData").value,
    horario_inicio: document.getElementById("bloqueioInicio").value,
    horario_fim: document.getElementById("bloqueioFim").value,
    motivo: document.getElementById("bloqueioMotivo").value.trim(),
    ativo: true,
    recorrencia_ativa: repetir,
    recorrencia_intervalo_dias: intervalo,
    recorrencia_ate: repetirAte
  };

  if(!dados.profissional_id){
    alert("Profissional não identificado.");
    return;
  }

  if(!dados.horario_inicio || !dados.horario_fim){
    alert("Informe início e fim do bloqueio.");
    return;
  }

  if(horarioParaMinutos(dados.horario_fim) <= horarioParaMinutos(dados.horario_inicio)){
    alert("O horário final precisa ser maior que o inicial.");
    return;
  }

  let resp;

  if(id){

    resp = await supabaseClient
      .from("bloqueios_agenda")
      .update(dados)
      .eq("id", id);

  }else{

    if(repetir){
      dados.recorrencia_id = gerarIdRecorrencia();
    }

    resp = await supabaseClient
      .from("bloqueios_agenda")
      .insert([dados])
      .select()
      .single();

    if(!resp.error && repetir){
      await criarBloqueiosRecorrentes(dados);
    }

  }

  if(resp.error){
    alert("Erro ao salvar bloqueio: " + resp.error.message);
    return;
  }

  fecharModal();
  carregarAgenda();

  alert("Bloqueio salvo com sucesso.");
}
function horarioParaMinutos(horario){

  if(!horario) return 0;

  const [h, m] = String(horario)
    .slice(0,5)
    .split(":")
    .map(Number);

  return (h * 60) + m;
}
async function criarBloqueiosRecorrentes(dadosBase){

  if(!dadosBase.recorrencia_ate) return;

  const inicio = new Date(dadosBase.data + "T00:00:00");
  const fim = new Date(dadosBase.recorrencia_ate + "T00:00:00");

  let dataAtual = adicionarDias(
    inicio,
    Number(dadosBase.recorrencia_intervalo_dias || 7)
  );

  const bloqueios = [];

  while(dataAtual <= fim){

    bloqueios.push({
      ...dadosBase,
      data: formatarDataISO(dataAtual)
    });

    dataAtual = adicionarDias(
      dataAtual,
      Number(dadosBase.recorrencia_intervalo_dias || 7)
    );
  }

  if(bloqueios.length > 0){
    await supabaseClient
      .from("bloqueios_agenda")
      .insert(bloqueios);
  }
}
async function excluirBloqueioAgenda(id){

  const { data: bloqueio, error } = await supabaseClient
    .from("bloqueios_agenda")
    .select("*")
    .eq("id", id)
    .single();

  if(error || !bloqueio){
    alert("Bloqueio não encontrado.");
    return;
  }

  let modo = "unico";

  if(bloqueio.recorrencia_id){

    const escolha = prompt(
      "Este é um bloqueio recorrente.\n\nDigite:\n1 - Excluir apenas este bloqueio\n2 - Excluir este e todos os futuros"
    );

    if(escolha === "2"){
      modo = "futuros";
    }else if(escolha !== "1"){
      return;
    }

  }else{

    const confirmar = confirm("Deseja excluir este bloqueio?");
    if(!confirmar) return;

  }

  let resp;

  if(modo === "futuros"){

    resp = await supabaseClient
      .from("bloqueios_agenda")
      .update({ ativo:false })
      .eq("recorrencia_id", bloqueio.recorrencia_id)
      .gte("data", bloqueio.data);

  }else{

    resp = await supabaseClient
      .from("bloqueios_agenda")
      .update({ ativo:false })
      .eq("id", id);

  }

  if(resp.error){
    alert("Erro ao excluir bloqueio: " + resp.error.message);
    return;
  }

  fecharModal();
  carregarAgenda();

  alert("Bloqueio excluído.");
}
function abrirConfiguracoes(){

  let container =
    document.getElementById("configuracoes-container");

  if(!container){

    container = document.createElement("div");
    container.id = "configuracoes-container";
    container.className = "clientes-container";

    document.body.appendChild(container);
  }

  mostrarSecao("configuracoes-container");

  container.innerHTML = `
    <h2>Configurações</h2>

    <div
      onclick="abrirFormasPagamento()"
      class="cliente-card"
      style="cursor:pointer;"
    >
      <strong>Formas de pagamento</strong>

      <p>
        Cadastre Pix, dinheiro, cartão de crédito,
        débito e outras formas.
      </p>
    </div>

    <div
      onclick="abrirConfiguracoesSalas()"
      class="cliente-card"
      style="cursor:pointer;"
    >
      <strong>Salas</strong>

      <p>
        Cadastre, edite, ative ou desative as salas.
      </p>
    </div>
  `;
}
function abrirConfiguracoesSalas(){

  const container =
    document.getElementById("conteudoConfiguracoes");

  if(!container) return;

  container.innerHTML = `
    <h2 style="margin:0 0 22px;">
      Salas
    </h2>

    <div class="cliente-card">
      <label for="novaSalaNome">
        Nome da sala
      </label>

      <input
        id="novaSalaNome"
        type="text"
        placeholder="Ex: Sala de Massagem"
      >

      <button
        class="principal"
        onclick="salvarNovaSala()"
      >
        Adicionar sala
      </button>
    </div>

    <div id="lista-configuracoes-salas"></div>
  `;

  carregarConfiguracoesSalas();
}
async function salvarNovaSala(){

  const campo =
    document.getElementById("novaSalaNome");

  const nome = campo.value.trim();

  if(!nome){
    alert("Digite o nome da sala.");
    return;
  }

  const { data: salaExistente, error: erroBusca } =
    await supabaseClient
      .from("salas")
      .select("id")
      .eq("unidade_id", unidadeAtualId)
      .ilike("nome", nome)
      .maybeSingle();

  if(erroBusca){
    console.error(erroBusca);
    alert("Erro ao verificar a sala.");
    return;
  }

  if(salaExistente){
    alert("Já existe uma sala com esse nome.");
    return;
  }

  const { error } = await supabaseClient
    .from("salas")
    .insert([{
      unidade_id: unidadeAtualId,
      nome,
      ativo: true
    }]);

  if(error){
    console.error(error);
    alert("Erro ao cadastrar sala: " + error.message);
    return;
  }

  campo.value = "";

  carregarConfiguracoesSalas();

}
async function carregarConfiguracoesSalas(){

  const lista =
    document.getElementById("lista-configuracoes-salas");

  if(!lista) return;

  lista.innerHTML = `
    <p>Carregando salas...</p>
  `;

  const { data, error } = await supabaseClient
    .from("salas")
    .select("*")
    .eq("unidade_id", unidadeAtualId)
    .order("nome");

  if(error){
    console.error(error);

    lista.innerHTML = `
      <p>Erro ao carregar salas.</p>
    `;

    return;
  }

  const salas = data || [];

  if(salas.length === 0){

    lista.innerHTML = `
      <div class="cliente-card">
        Nenhuma sala cadastrada.
      </div>
    `;

    return;
  }

  lista.innerHTML = salas.map(sala => `

    <div class="cliente-card">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:15px;
      ">

        <div>
          <strong>${sala.nome}</strong>

          <p style="margin:5px 0 0;">
            ${sala.ativo ? "Ativa" : "Inativa"}
          </p>
        </div>

        <div style="
          display:flex;
          gap:8px;
          flex-wrap:wrap;
        ">

          <button
            onclick="editarSala(${sala.id})"
          >
            Editar
          </button>

          <button
            onclick="alterarStatusSala(
              ${sala.id},
              ${sala.ativo}
            )"
          >
            ${sala.ativo ? "Desativar" : "Ativar"}
          </button>

          <button
            onclick="excluirSala(${sala.id})"
          >
            Excluir
          </button>

        </div>

      </div>

    </div>

  `).join("");

}
async function editarSala(id){

  const { data: sala, error } = await supabaseClient
    .from("salas")
    .select("*")
    .eq("id", id)
    .single();

  if(error || !sala){
    alert("Não foi possível localizar a sala.");
    return;
  }

  const novoNome = prompt(
    "Digite o novo nome da sala:",
    sala.nome
  );

  if(novoNome === null) return;

  const nome = novoNome.trim();

  if(!nome){
    alert("O nome da sala não pode ficar vazio.");
    return;
  }

  const { data: salaExistente, error: erroBusca } =
    await supabaseClient
      .from("salas")
      .select("id")
      .eq("unidade_id", unidadeAtualId)
      .ilike("nome", nome)
      .neq("id", id)
      .maybeSingle();

  if(erroBusca){
    console.error(erroBusca);
    alert("Erro ao verificar o nome da sala.");
    return;
  }

  if(salaExistente){
    alert("Já existe outra sala com esse nome.");
    return;
  }

  const { error: erroAtualizacao } =
    await supabaseClient
      .from("salas")
      .update({
        nome
      })
      .eq("id", id);

  if(erroAtualizacao){
    console.error(erroAtualizacao);
    alert(
      "Erro ao alterar sala: " +
      erroAtualizacao.message
    );
    return;
  }

  carregarConfiguracoesSalas();

}
async function alterarStatusSala(id, statusAtual){

  const novoStatus = !statusAtual;

  const { error } = await supabaseClient
    .from("salas")
    .update({
      ativo: novoStatus
    })
    .eq("id", id);

  if(error){
    console.error(error);
    alert(
      "Erro ao alterar situação da sala: " +
      error.message
    );
    return;
  }

  carregarConfiguracoesSalas();

}
async function excluirSala(id){

  const { data: servicos, error: erroServicos } =
    await supabaseClient
      .from("servicos")
      .select("id, nome")
      .eq("sala_id", id)
      .limit(10);

  if(erroServicos){
    console.error(erroServicos);
    alert("Erro ao verificar os serviços da sala.");
    return;
  }

  if(servicos && servicos.length > 0){

    const nomes =
      servicos
        .map(servico => "• " + servico.nome)
        .join("\n");

    alert(
      "Esta sala está vinculada aos seguintes serviços:\n\n" +
      nomes +
      "\n\nRemova a sala dos serviços antes de excluí-la."
    );

    return;
  }

  const confirmar = confirm(
    "Deseja realmente excluir esta sala?"
  );

  if(!confirmar) return;

  const { error } = await supabaseClient
    .from("salas")
    .delete()
    .eq("id", id);

  if(error){
    console.error(error);
    alert("Erro ao excluir sala: " + error.message);
    return;
  }

  carregarConfiguracoesSalas();

}
async function abrirFaturamentoClienteDia(agendamentoId){

  const { data: agendamentoBase, error } = await supabaseClient
    .from("agendamentos")
    .select(`
      *,
      clientes(nome),
      servicos(nome)
    `)
    .eq("id", agendamentoId)
    .single();

  if(error || !agendamentoBase){
    console.error("Erro ao buscar agendamento:", error);
    alert("Agendamento não encontrado.");
    return;
  }

 const dataHoje = agendamentoBase.data;
  /*
==========================================
PRODUTOS JÁ LANÇADOS NA COMANDA DA CLIENTE
==========================================
*/

const {
  data: comandasProdutosAbertas,
  error: erroProdutosAbertos
} = await supabaseClient
  .from("comandas")
  .select(`
    id,
    total,
    comanda_itens(
      id,
      tipo_item,
      descricao,
      quantidade,
      valor
    )
  `)
  .eq(
    "unidade_id",
    unidadeAtualId
  )
  .eq(
    "cliente_id",
    agendamentoBase.cliente_id
  )
  .eq(
    "data",
    dataHoje
  )
  .eq(
    "status",
    "Aberta"
  )
  .or(
    "cancelada.eq.false,cancelada.is.null"
  );


if(erroProdutosAbertos){

  console.error(
    "Erro ao buscar produtos da comanda:",
    erroProdutosAbertos
  );

  alert(
    "Não foi possível verificar os produtos lançados para esta cliente."
  );

  return;
}


const produtosAbertosFaturamento =
  (comandasProdutosAbertas || [])
    .flatMap(comanda =>
      (comanda.comanda_itens || [])
        .filter(item =>
          String(item.tipo_item || "")
            .toUpperCase() === "PRODUTO"
        )
    );


const totalProdutosAbertosFaturamento =
  produtosAbertosFaturamento.reduce(
    (total, item) =>
      total + Number(item.valor || 0),
    0
  );


window.produtosAbertosFaturamento =
  produtosAbertosFaturamento;

window.totalProdutosAbertosFaturamento =
  totalProdutosAbertosFaturamento;

  const { data: agendamentosCliente, error: erroAgendamentos } =
    await supabaseClient
      .from("agendamentos")
      .select(`
        *,
       servicos(
  nome,
  comissao_padrao,
  comissao_venda_percentual
),
        profissionais(nome)
      `)
      .eq("cliente_id", agendamentoBase.cliente_id);

  if(erroAgendamentos){
    console.error(
      "Erro ao carregar os agendamentos da cliente:",
      erroAgendamentos
    );

    alert("Erro ao carregar os agendamentos da cliente.");
    return;
  }
  const {
    data: vendedoresDisponiveis,
    error: erroVendedores
  } = await supabaseClient
    .from("profissionais")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome");

  if(erroVendedores){
    console.error(
      "Erro ao carregar vendedores:",
      erroVendedores
    );

    alert("Erro ao carregar a lista de vendedores.");
    return;
  }

  window.vendedoresComissaoVenda =
    vendedoresDisponiveis || [];
  let itens = agendamentosCliente || [];
  console.table(itens);

  itens = itens.filter(item => {

    const status =
      String(item.status || "")
        .trim()
        .toLowerCase();

    const cancelado =
      status === "cancelado" ||
      status === "cancelada";

    const dataValida =
      item.data >= dataHoje;

    return !cancelado && dataValida;
  });

  const idsAgendamentos =
    itens.map(item => item.id);

  if(idsAgendamentos.length > 0){

  const [
  comandasResposta,
  itensComandaResposta
] = await Promise.all([

  supabaseClient
    .from("comandas")
    .select(`
      agendamento_id,
      cancelada
    `)
    .in(
      "agendamento_id",
      idsAgendamentos
    ),

  supabaseClient
    .from("comanda_itens")
    .select(`
      agendamento_id,
      comandas!inner(
        cancelada
      )
    `)
    .in(
      "agendamento_id",
      idsAgendamentos
    )

]);


if(
  comandasResposta.error ||
  itensComandaResposta.error
){

  console.error(
    "Erro ao verificar comandas existentes:",
    comandasResposta.error ||
    itensComandaResposta.error
  );

  alert(
    "Erro ao verificar os serviços já faturados."
  );

  return;
}


const idsJaFaturados =
  new Set();


(comandasResposta.data || [])
  .filter(comanda =>
    comanda.cancelada !== true
  )
  .forEach(comanda => {

    if(comanda.agendamento_id){

      idsJaFaturados.add(
        Number(comanda.agendamento_id)
      );

    }

  });


(itensComandaResposta.data || [])
  .filter(item =>
    item.comandas?.cancelada !== true
  )
  .forEach(item => {

    if(item.agendamento_id){

      idsJaFaturados.add(
        Number(item.agendamento_id)
      );

    }

  });


itens = itens.filter(item =>
  !idsJaFaturados.has(
    Number(item.id)
  )
);

}
function removerDuplicadosFaturamento(lista){

  const itensUnicos = new Map();

  lista.forEach(item => {

    const chave = [
      item.data || "",
      String(item.horario || "").slice(0, 5),
      item.profissional_id || item.profissionais?.id || "",
      item.servico_id || item.servicos?.id || item.servico_nome || item.servicos?.nome || "",
      item.pacote_cliente_id || item.pacote_id || ""
    ].join("|");

    if(!itensUnicos.has(chave)){
      itensUnicos.set(chave, item);
    }
  });

  return Array.from(itensUnicos.values());
}

const itensHoje = removerDuplicadosFaturamento(
  itens.filter(item =>
    item.data === dataHoje
  )
);

const itensFuturos = removerDuplicadosFaturamento(
  itens.filter(item =>
    item.data > dataHoje
  )
);

  if(
    itensHoje.length === 0 &&
    itensFuturos.length === 0
  ){
    alert(
      "Não há serviços pendentes para faturar desta cliente."
    );

    return;
  }

  const montarItem = (item, futuro = false) => `
    <label
      style="
        display:grid;
        grid-template-columns:30px 1fr 100px;
        gap:10px;
        align-items:center;
        border-bottom:1px solid #eee;
        padding:10px 0;
      "
    >
      <input
        type="checkbox"
        class="itemFaturamentoCliente"
        value="${item.id}"
        data-total="${
          item.usar_pacote
            ? 0
            : Number(item.total || 0)
        }"
        ${futuro ? "" : "checked"}
        onchange="calcularTotalFaturamentoCliente()"
        style="
          width:auto;
          height:auto;
        "
      >

      <span>
        <strong>
          ${item.servicos?.nome || "Serviço"}
        </strong>

        <br>

               <small>
          ${
            futuro
              ? `${formatarDataComanda(item.data)} • `
              : ""
          }

          ${item.profissionais?.nome || "Profissional"}

          • ${formatarHorarioBonito(item.horario)}

          ${item.usar_pacote ? " • Pacote" : ""}
        </small>

                <div
          style="
            display:grid;
            grid-template-columns:1fr 110px;
            gap:8px;
            margin-top:8px;
          "
        >
        ${
  Number(
    item.servicos?.comissao_venda_percentual || 0
  ) > 0
    ? `
      <div>
        <small style="display:block;margin-bottom:4px;">
          Vendido por
        </small>

        <select
          class="vendedorItemFaturamento"
          data-agendamento-id="${item.id}"
          onclick="event.stopPropagation()"
          style="width:100%;"
        >
          <option value="">
            Selecione quem realizou a venda
          </option>

          ${
            (window.vendedoresComissaoVenda || [])
              .map(vendedor => `
                <option value="${vendedor.id}">
                  ${financeiroEscaparHTML(
                    vendedor.nome
                  )}
                </option>
              `)
              .join("")
          }
        </select>

        <small style="display:block;margin-top:4px;color:#666;">
          Comissão configurada:
          ${
            Number(
              item.servicos
                ?.comissao_venda_percentual || 0
            )
          }%
        </small>
      </div>
    `
    : `
      <input
        type="hidden"
        class="vendedorItemFaturamento"
        data-agendamento-id="${item.id}"
        value=""
      >
    `
}

         <input
  class="percentualVendaItemFaturamento"
  data-agendamento-id="${item.id}"
  type="hidden"
  value="${
    Number(
      item.servicos?.comissao_venda_percentual || 0
    )
  }"
>
        </div>
      </span>

      <strong>
        ${
          item.usar_pacote
            ? dinheiro(0)
            : dinheiro(item.total || 0)
        }
      </strong>
    </label>
  `;

  const saldoFaturamento = await consultarSaldoCreditoFaturamento(agendamentoBase.cliente_id);
  abrirModal(`
    <h2>Faturar cliente</h2>

    <p>
      <strong>Cliente:</strong>
      ${agendamentoBase.clientes?.nome || "-"}
    </p>

    <p>
      <strong>Data atual:</strong>
      ${formatarDataComanda(dataHoje)}
    </p>

    <br>

    <h3>Serviços de hoje</h3>

    <div id="listaItensFaturamentoCliente">
      ${
        itensHoje.length
          ? itensHoje
              .map(item =>
                montarItem(item, false)
              )
              .join("")
          : "<p>Nenhum serviço pendente para hoje.</p>"
      }
    </div>
${
  produtosAbertosFaturamento.length > 0
    ? `
      <div
        style="
          margin-top:22px;
          padding-top:18px;
          border-top:1px solid #ddd;
        "
      >

        <h3 style="margin:0 0 8px;">
          Produtos lançados na comanda
        </h3>

        ${
          produtosAbertosFaturamento
            .map(item => `
              <div
                style="
                  display:grid;
                  grid-template-columns:1fr 100px;
                  gap:10px;
                  align-items:center;
                  border-bottom:1px solid #eee;
                  padding:10px 0;
                "
              >

                <span>
                  <strong>
                    ${
                      financeiroEscaparHTML(
                        item.descricao ||
                        "Produto"
                      )
                    }
                  </strong>

                  <br>

                  <small>
                    Quantidade:
                    ${Number(item.quantidade || 1)}
                  </small>
                </span>

                <strong style="text-align:right;">
                  ${
                    dinheiro(
                      Number(item.valor || 0)
                    )
                  }
                </strong>

              </div>
            `)
            .join("")
        }

      </div>
    `
    : ""
}
    ${
      itensFuturos.length
        ? `
          <div
            class="card"
            style="margin-top:18px;"
          >

            <label
              style="
                display:flex;
                gap:10px;
                align-items:center;
                margin:0;
              "
            >
              <input
                type="checkbox"
                id="mostrarAgendamentosFuturosFaturamento"
                onchange="alternarAgendamentosFuturosFaturamento()"
                style="
                  width:auto;
                  height:auto;
                  margin:0;
                "
              >

              Ver ou dar baixa em agendamentos futuros
            </label>

            <div
              id="areaAgendamentosFuturosFaturamento"
              style="
                display:none;
                margin-top:15px;
              "
            >
              <h3>Agendamentos futuros</h3>

              ${
                itensFuturos
                  .map(item =>
                    montarItem(item, true)
                  )
                  .join("")
              }
            </div>

          </div>
        `
        : ""
    }

    <br>

    <h3>
      Total:
      <span id="totalFaturamentoCliente">
        R$ 0,00
      </span>
    </h3>

    <br>

    ${saldoFaturamento > 0 ? `
      <div class="card" style="margin-bottom:12px">
        <strong>Crédito disponível: ${dinheiro(saldoFaturamento)}</strong>
        <label for="usarCreditoFaturamento">Valor do crédito a abater</label>
        <input id="usarCreditoFaturamento" type="number" min="0" step="0.01" max="${saldoFaturamento}" value="0" oninput="calcularTotalFaturamentoCliente()">
        <p id="restanteCreditoFaturamento" aria-live="polite"></p>
      </div>
    ` : ""}
    <button
      id="continuarCreditoFaturamento"
      class="principal"
      onclick="confirmarFaturamentoClienteDia()"
    >
      Continuar para pagamento
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);

  window.itensFaturamentoClienteCache = itens;

  calcularTotalFaturamentoCliente();
}
function alternarAgendamentosFuturosFaturamento(){

  const checkbox = document.getElementById(
    "mostrarAgendamentosFuturosFaturamento"
  );

  const area = document.getElementById(
    "areaAgendamentosFuturosFaturamento"
  );

  if(!area) return;

  area.style.display = checkbox?.checked
    ? "block"
    : "none";

  if(!checkbox?.checked){

    area
      .querySelectorAll(".itemFaturamentoCliente")
      .forEach(item => {
        item.checked = false;
      });
  }

  calcularTotalFaturamentoCliente();
}
function calcularTotalFaturamentoCliente(){

let total =
  Number(
    window.totalProdutosAbertosFaturamento || 0
  );

  document.querySelectorAll(".itemFaturamentoCliente:checked").forEach(item=>{
    total += Number(item.dataset.total || 0);
  });

  const campo = document.getElementById("totalFaturamentoCliente");

  if(campo){
    campo.innerText = dinheiro(total);
  }
  const credito = document.getElementById("usarCreditoFaturamento");
  const resumo = document.getElementById("restanteCreditoFaturamento");
  const continuar = document.getElementById("continuarCreditoFaturamento");
  if(credito && resumo){
    const valor = Number(credito.value || 0);
    const valido = credito.validity.valid && Number.isFinite(valor) && valor <= Math.round(total*100)/100;
    resumo.textContent = valido ? "Restante a pagar: " + dinheiro(Math.max(0, total-valor)) : "Informe um valor até o saldo disponível e o total da comanda.";
    if(continuar) continuar.textContent = valido && valor>0 && Math.round((total-valor)*100)===0 ? "Revisar quitação com crédito" : "Continuar para pagamento";
  }
}
async function confirmarFaturamentoClienteDia(){

  const creditoCampo = document.getElementById("usarCreditoFaturamento");
  const creditoDesejado = Number(creditoCampo?.value || 0);
  if(creditoCampo && (!creditoCampo.validity.valid || !Number.isFinite(creditoDesejado) || creditoDesejado<0)){
    alert("Confira o valor do crédito informado.");return;
  }
  const selecionados = Array.from(
    document.querySelectorAll(".itemFaturamentoCliente:checked")
  ).map(item => Number(item.value));

  if(selecionados.length === 0){
    alert("Selecione pelo menos um serviço para faturar.");
    return;
  }
  const caixa = await buscarCaixaAberto();

if(!caixa){
  alert("Não existe caixa aberto. Abra o caixa antes de faturar.");
  return;
}

  const itensSelecionados =
    (window.itensFaturamentoClienteCache || [])
      .filter(item =>
        selecionados.includes(Number(item.id))
      )
      .map(item => {

              const campoVendedor =
          document.querySelector(
            `.vendedorItemFaturamento[data-agendamento-id="${item.id}"]`
          );

        const campoPercentualVenda =
          document.querySelector(
            `.percentualVendaItemFaturamento[data-agendamento-id="${item.id}"]`
          );

        const vendedorId =
          campoVendedor?.value
            ? Number(campoVendedor.value)
            : null;

        const percentualVenda =
          vendedorId
            ? Number(campoPercentualVenda?.value || 0)
            : 0;

        return {
          ...item,

          vendedor_id:
            vendedorId,

          comissao_venda_percentual:
            percentualVenda
        };
      });
  const itemComComissaoInvalida =
    itensSelecionados.find(item =>
      item.vendedor_id &&
      (
        Number(item.comissao_venda_percentual || 0) <= 0 ||
        Number(item.comissao_venda_percentual || 0) > 100
      )
    );

  if(itemComComissaoInvalida){
    alert(
      "Informe uma comissão de venda maior que 0% e menor ou igual a 100%."
    );
    return;
  }
const itemReferencia =
  itensSelecionados[0];

const {
  data: comandasAbertasCliente,
  error: erroComandaProdutos
} = await supabaseClient
  .from("comandas")
 .select(`
  id,
  subtotal,
  desconto,
  total,
  comanda_itens(
    tipo_item
  )
`)
  .eq(
    "unidade_id",
    unidadeAtualId
  )
  .eq(
    "cliente_id",
    itemReferencia.cliente_id
  )
  .eq(
    "data",
    itemReferencia.data
  )
  .eq(
    "status",
    "Aberta"
  )
  .or(
    "cancelada.eq.false,cancelada.is.null"
  )
  .order(
    "id",
    {
      ascending:false
    }
  );

if(erroComandaProdutos){
  console.error(
    "Erro ao buscar comanda de produtos:",
    erroComandaProdutos
  );

  alert(
    "Não foi possível verificar os produtos lançados para esta cliente."
  );

  return;
}

const comandaProdutoAberta =
  (comandasAbertasCliente || [])
    .find(comanda =>
      (comanda.comanda_itens || [])
        .some(item =>
          item.tipo_item === "PRODUTO"
        )
    ) || null;

const totalServicosReceber =
  itensSelecionados.reduce(
    (soma, item) =>
      soma +
      (
        item.usar_pacote
          ? 0
          : Number(item.total || 0)
      ),
    0
  );

const totalProdutosAbertos =
  Number(
    comandaProdutoAberta?.total || 0
  );

const totalReceber =
  totalServicosReceber +
  totalProdutosAbertos;

window.comandaProdutoAbertaFaturamento =
  comandaProdutoAberta;

  const itensPacote = itensSelecionados.filter(item => item.usar_pacote);
  const itensPagos = itensSelecionados.filter(item => !item.usar_pacote);

  if(creditoDesejado > Math.round(totalReceber*100)/100){alert("O crédito não pode ultrapassar o total da comanda.");return;}
  if(creditoDesejado > 0 && itensPacote.length){alert("Finalize as sessões de pacote separadamente antes de usar crédito nesta comanda.");return;}
  const restanteComCredito = Math.round((totalReceber-creditoDesejado)*100)/100;
  if(itensPacote.length > 0){
    for(const item of itensPacote){
      await salvarFaturamentoPacote(item.id);
    }
  }

  if(itensPagos.length === 0){
    fecharModal();
    carregarAgenda();
    alert("Atendimentos de pacote finalizados com sucesso.");
    return;
  }

  abrirModal(`
    <h2>Pagamento</h2>

    <p><strong>Total da comanda:</strong> ${dinheiro(totalReceber)}</p>
    ${creditoDesejado > 0 ? `<p>Crédito a abater: ${dinheiro(creditoDesejado)}</p><p><strong>Restante:</strong> ${dinheiro(restanteComCredito)}</p>` : ""}

    <div ${creditoDesejado > 0 && restanteComCredito===0 ? "hidden" : ""}>
    <div id="areaPagamentosFaturamento">
      <div class="linha-pagamento">
        <select class="fatFormaPagamento">
          <option value="">Forma</option>
        </select>

        <input
          class="fatValorPagamento"
          type="number"
          placeholder="Valor"
          value="${restanteComCredito.toFixed(2)}"
        >
      </div>
    </div>

    <button type="button" onclick="adicionarLinhaPagamentoFaturamento()">
      + Adicionar pagamento
    </button>

    <label>Finalização</label>
    <select id="fatTipoRecebimento">
      <option value="receber_agora">Receber agora</option>
      <option value="deixar_em_aberto">Deixar em aberto</option>
    </select>

    </div>
    <button class="principal" onclick="salvarFaturamentoClienteDiaPago()">
      Confirmar faturamento
    </button>

    <button onclick="fecharModal()">Cancelar</button>
  `);

  window.itensFaturamentoClienteSelecionados = itensPagos;
  window.totalFaturamentoClienteSelecionado = totalReceber;
  window.creditoFaturamentoClienteSelecionado = creditoDesejado;

  await carregarFormasPagamentoNosSelects();
  if(creditoDesejado>0) document.querySelectorAll(".fatFormaPagamento option").forEach(o=>{if(/^cr[eé]dito da cliente$/i.test(o.dataset.nome || "")) o.remove();});
}
async function carregarFormasPagamentoNosSelects(){

  const { data } = await supabaseClient
    .from("formas_pagamento")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const formas = data || [];

  document.querySelectorAll(".fatFormaPagamento").forEach(select=>{
    select.innerHTML = `
      <option value="">Forma</option>
      ${formas.map(f=>`
        <option value="${f.id}" data-nome="${f.nome}">
          ${f.nome}
        </option>
      `).join("")}
    `;
  });
}
async function consultarSaldoCreditoFaturamento(clienteId){
  const {data,error}=await supabaseClient.from("carteira_clientes").select("saldo").eq("cliente_id",clienteId).eq("unidade_id",unidadeAtualId).eq("tipo","CREDITO").eq("ativo",true).maybeSingle();
  if(error){console.error("Consulta de crédito no faturamento:",error);return 0;}
  const saldo=Number(data?.saldo || 0);
  return Number.isFinite(saldo) && saldo>0 ? saldo : 0;
}
async function buscarCreditoDisponivelCliente(clienteId){

  if(!clienteId){
    return {
      carteiraId: null,
      saldo: 0
    };
  }

  const { data, error } = await supabaseClient
    .from("carteira_clientes")
    .select("id, saldo")
    .eq("cliente_id", clienteId)
    .eq("tipo", "CREDITO")
    .eq("ativo", true)
    .maybeSingle();

  if(error){
    console.error(
      "Erro ao buscar crédito da cliente:",
      error
    );

    return {
      carteiraId: null,
      saldo: 0
    };
  }

  return {
    carteiraId: data?.id || null,
    saldo: Number(data?.saldo || 0)
  };
}
async function consumirCreditoCliente(
  clienteId,
  valor,
  origem,
  origemId = null
){

  const valorUsar = Number(valor || 0);

  if(valorUsar <= 0){
    return;
  }

  const credito =
    await buscarCreditoDisponivelCliente(
      clienteId
    );

  if(!credito.carteiraId){
    throw new Error(
      "A cliente não possui crédito disponível."
    );
  }

  if(valorUsar > credito.saldo){
    throw new Error(
      `Crédito insuficiente. Saldo disponível: ${dinheiro(credito.saldo)}`
    );
  }

  const novoSaldo =
    credito.saldo - valorUsar;

  const { error: erroSaldo } =
    await supabaseClient
      .from("carteira_clientes")
      .update({
        saldo: novoSaldo,
        atualizado_em:
          new Date().toISOString()
      })
      .eq("id", credito.carteiraId);

  if(erroSaldo){
    throw erroSaldo;
  }

  const { error: erroMovimentacao } =
    await supabaseClient
      .from("carteira_movimentacoes")
      .insert([{
        carteira_id:
          credito.carteiraId,

        cliente_id:
          clienteId,

        tipo:
          "SAIDA",

        origem:
          origem,

        origem_id:
          origemId,

        valor:
          valorUsar,

        data:
          new Date().toISOString(),

        observacao:
          "Utilização de crédito da cliente",

        usuario_id:
          usuarioLogado?.id || null
      }]);

  if(erroMovimentacao){
    throw erroMovimentacao;
  }

  await registrarHistoricoOperacao(
    "uso_credito_cliente",
    String(clienteId),
    "Crédito utilizado pela cliente",
    {
      cliente_id: clienteId,
      carteira_id: credito.carteiraId,
      origem,
      origem_id: origemId,
      valor_utilizado: valorUsar,
      saldo_anterior: credito.saldo,
      saldo_atual: novoSaldo
    }
  );

  return novoSaldo;
}
async function salvarFaturamentoClienteDiaPago(){

  if(!pode("comandas_faturar")){
    alert("Você não tem permissão para faturar atendimentos.");
    return;
  }

  const botaoConfirmar = document.querySelector(
    'button[onclick="salvarFaturamentoClienteDiaPago()"]'
  );

  if(botaoConfirmar?.dataset.salvando === "true") return;

  if(botaoConfirmar){
    botaoConfirmar.dataset.salvando = "true";
    botaoConfirmar.disabled = true;
    botaoConfirmar.innerText = "Salvando...";
  }

  const tipoRecebimento = document.getElementById("fatTipoRecebimento").value;
  const itensPagos = window.itensFaturamentoClienteSelecionados || [];
  const creditoAplicado = Number(window.creditoFaturamentoClienteSelecionado || 0);
  const totalReceber = Number(window.totalFaturamentoClienteSelecionado || 0);

  if(itensPagos.length === 0){
    alert("Nenhum serviço selecionado para faturar.");
    return;
  }

  const idsAgendamentos = itensPagos.map(item => item.id);

 const [
  comandasJaFaturadasResposta,
  itensJaFaturadosResposta
] = await Promise.all([

  supabaseClient
    .from("comandas")
    .select(`
      id,
      agendamento_id,
      cancelada
    `)
    .in(
      "agendamento_id",
      idsAgendamentos
    ),

  supabaseClient
    .from("comanda_itens")
    .select(`
      id,
      agendamento_id,
      comandas!inner(
        id,
        cancelada
      )
    `)
    .in(
      "agendamento_id",
      idsAgendamentos
    )

]);


if(
  comandasJaFaturadasResposta.error ||
  itensJaFaturadosResposta.error
){

  console.error(
    "Erro ao conferir duplicidade:",
    comandasJaFaturadasResposta.error ||
    itensJaFaturadosResposta.error
  );

  alert(
    "Não foi possível conferir se os serviços já foram faturados."
  );

  if(botaoConfirmar){

    botaoConfirmar.dataset.salvando = "false";
    botaoConfirmar.disabled = false;
    botaoConfirmar.innerText =
      "Confirmar faturamento";

  }

  return;
}


const existeFaturamentoDuplicado =

  (comandasJaFaturadasResposta.data || [])
    .some(comanda =>
      comanda.cancelada !== true
    )

  ||

  (itensJaFaturadosResposta.data || [])
    .some(item =>
      item.comandas?.cancelada !== true
    );


if(existeFaturamentoDuplicado){

  alert(
    "Um ou mais serviços selecionados já foram faturados. A operação foi bloqueada para evitar cobrança duplicada."
  );

  if(botaoConfirmar){

    botaoConfirmar.dataset.salvando = "false";
    botaoConfirmar.disabled = false;
    botaoConfirmar.innerText =
      "Confirmar faturamento";

  }

  await carregarAgenda();

  return;
}

  const pagamentosInformados = Array.from(
    document.querySelectorAll(".linha-pagamento")
  ).map(linha => ({
    formaPagamentoId: Number(linha.querySelector(".fatFormaPagamento").value),
    formaNome: linha.querySelector(".fatFormaPagamento").selectedOptions[0]?.dataset.nome || "",
    valor: Number(linha.querySelector(".fatValorPagamento").value || 0)
  })).filter(p => p.formaPagamentoId && p.valor > 0);

  if(creditoAplicado>0){
    try {
      const itensCredito=await Promise.all(itensPagos.map(async item=>({
        agendamento_id:item.id, vendedor_id:item.vendedor_id || null,
        comissao_percentual:await buscarPercentualComissao(item.profissional_id,item.servico_id,item.servicos?.comissao_padrao || 0),
        comissao_venda_percentual:item.comissao_venda_percentual || 0
      })));
      const {data,error}=await supabaseClient.rpc("faturar_cliente_com_credito_v1",{
        p_unidade:unidadeAtualId,p_usuario:usuarioLogado?.id || null,p_cliente:itensPagos[0].cliente_id,
        p_produtos:window.comandaProdutoAbertaFaturamento?.id || null,p_total:Math.round(totalReceber*100)/100,
        p_credito:creditoAplicado,p_pendente:tipoRecebimento==='deixar_em_aberto',p_itens:itensCredito,
        p_pagamentos:pagamentosInformados.map(p=>({forma_pagamento_id:p.formaPagamentoId,valor:p.valor}))
      });
      if(error)throw error;
      window.creditoFaturamentoClienteSelecionado=0;
      if(botaoConfirmar?.isConnected) fecharModal();
      alert("Faturamento concluído com crédito da cliente.");
      await Promise.allSettled([carregarAgenda(),carregarComandas(),carregarPendenciasFinanceiras()]);
      registrarHistoricoOperacao("faturamento_cliente",String(data),"Cliente faturada com crédito",{credito:creditoAplicado,total:totalReceber}).catch(console.error);
    } catch(erro){
      alert(erro.message || "Não foi possível confirmar o faturamento. Confira a lista de comandas antes de tentar novamente.");
    } finally {
      if(botaoConfirmar){botaoConfirmar.dataset.salvando="false";botaoConfirmar.disabled=false;botaoConfirmar.innerText="Confirmar faturamento";}
    }
    return;
  }
  if(tipoRecebimento === "receber_agora"){

    if(pagamentosInformados.length === 0){
      alert("Informe pelo menos uma forma de pagamento.");
      if(botaoConfirmar){
        botaoConfirmar.dataset.salvando = "false";
        botaoConfirmar.disabled = false;
        botaoConfirmar.innerText = "Confirmar faturamento";
      }
      return;
    }

    const totalPagamentos = pagamentosInformados
      .reduce((soma, p) => soma + Number(p.valor || 0), 0);

    if(Number(totalPagamentos.toFixed(2)) !== Number(totalReceber.toFixed(2))){
      alert("A soma dos pagamentos precisa ser igual ao total selecionado.");
      if(botaoConfirmar){
        botaoConfirmar.dataset.salvando = "false";
        botaoConfirmar.disabled = false;
        botaoConfirmar.innerText = "Confirmar faturamento";
      }
      return;
    }
  }

  const primeiroItem = itensPagos[0];

  const grupoResp = await supabaseClient
    .from("faturamentos_grupos")
    .insert([{
      cliente_id: primeiroItem.cliente_id,
      data: primeiroItem.data,
      total: totalReceber,
      status: "Ativo"
    }])
    .select()
    .single();

  if(grupoResp.error){
    alert("Erro ao criar grupo de faturamento: " + grupoResp.error.message);
    return;
  }

  const grupo = grupoResp.data;

  const profissionaisUnicos = [
    ...new Set(itensPagos.map(item => item.profissional_id).filter(Boolean))
  ];

  const profissionalPrincipal =
    profissionaisUnicos.length === 1 ? profissionaisUnicos[0] : null;

const comandaProdutoExistente =
  window.comandaProdutoAbertaFaturamento ||
  null;

const subtotalServicos =
  itensPagos.reduce(
    (soma, item) =>
      soma + Number(item.valor || 0),
    0
  );

const descontoServicos =
  itensPagos.reduce(
    (soma, item) =>
      soma + Number(item.desconto || 0),
    0
  );

let comandaResp;

if(comandaProdutoExistente?.id){

  comandaResp = await supabaseClient
    .from("comandas")
    .update({
      faturamento_grupo_id:
        grupo.id,

      agendamento_id:
        primeiroItem.id,

      profissional_id:
        profissionalPrincipal,

      subtotal:
        Number(
          comandaProdutoExistente.subtotal || 0
        ) +
        subtotalServicos,

      desconto:
        Number(
          comandaProdutoExistente.desconto || 0
        ) +
        descontoServicos,

      total:
        totalReceber,

      status:
        tipoRecebimento === "receber_agora"
          ? "Fechada"
          : "A Receber"
    })
    .eq(
      "id",
      comandaProdutoExistente.id
    )
    .eq(
      "status",
      "Aberta"
    )
    .select()
    .single();

}else{

  comandaResp = await supabaseClient
    .from("comandas")
    .insert([{
      unidade_id:
        unidadeAtualId,

      faturamento_grupo_id:
        grupo.id,

      agendamento_id:
        primeiroItem.id,

      cliente_id:
        primeiroItem.cliente_id,

      profissional_id:
        profissionalPrincipal,

      data:
        primeiroItem.data,

      subtotal:
        subtotalServicos,

      desconto:
        descontoServicos,

      total:
        totalReceber,

      status:
        tipoRecebimento === "receber_agora"
          ? "Fechada"
          : "A Receber",

      cancelada:
        false
    }])
    .select()
    .single();

}

if(comandaResp.error){

  alert(
    "Erro ao preparar a comanda: " +
    comandaResp.error.message
  );

  return;
}

const comanda =
  comandaResp.data;
 const itensComanda =
  await Promise.all(
    itensPagos.map(async item => {

      const percentualComissao =
        await buscarPercentualComissao(
          item.profissional_id,
          item.servico_id,
          item.servicos?.comissao_padrao || 0
        );

            const vendedorId =
        item.vendedor_id
          ? Number(item.vendedor_id)
          : null;

      const percentualVenda =
        vendedorId
          ? Number(
              item.comissao_venda_percentual || 0
            )
          : 0;

      const valorComissaoVenda =
        vendedorId
          ? Number(
              (
                Number(item.total || 0) *
                (percentualVenda / 100)
              ).toFixed(2)
            )
          : 0;

      return {
        comanda_id: comanda.id,
        servico_id: item.servico_id,
        agendamento_id: item.id,

        profissional_id:
          item.profissional_id,

        vendedor_id:
          vendedorId,

        descricao:
          item.servicos?.nome || "Serviço",

        valor:
          item.total,

        comissao_percentual:
          percentualComissao,

        comissao_venda_percentual:
          percentualVenda,

        comissao_venda_valor:
          valorComissaoVenda
      };

    })
  );

  const itensResp = await supabaseClient
    .from("comanda_itens")
    .insert(itensComanda);

  if(itensResp.error){
    alert("Erro ao salvar itens da comanda: " + itensResp.error.message);
    return;
  }

if(tipoRecebimento === "receber_agora"){

    const pagamentosBanco =
      pagamentosInformados.map(pagamento => ({
        comanda_id: comanda.id,
        forma_pagamento_id: pagamento.formaPagamentoId,
        valor: pagamento.valor,
        data: primeiroItem.data
      }));

    const lancamentosFinanceiros =
      pagamentosInformados.map(pagamento => ({
        unidade_id: unidadeAtualId,
        tipo: "RECEBIMENTO",
        origem: "COMANDA",
        origem_id: comanda.id,
        cliente_id: primeiroItem.cliente_id,
        profissional_id: profissionalPrincipal,
        forma_pagamento_id: pagamento.formaPagamentoId,
        valor: pagamento.valor,
        data: new Date().toISOString(),
        usuario_id: usuarioLogado?.id || null,
        status: "ATIVO",
        observacao: "Recebimento de faturamento"
      }));

    const [
      pagamentosResp,
      financeiroResp
    ] = await Promise.all([

      supabaseClient
        .from("pagamentos")
        .insert(pagamentosBanco),

      supabaseClient
        .from("financeiro_lancamentos")
        .insert(lancamentosFinanceiros)

    ]);

    if(pagamentosResp.error){
      throw pagamentosResp.error;
    }

    if(financeiroResp.error){
      throw financeiroResp.error;
    }

    const pagamentosParaCaixa =
  pagamentosInformados.filter(
    pagamento =>
      pagamento.formaNome !== "Crédito da Cliente"
  );

if(pagamentosParaCaixa.length > 0){

  const caixa = await buscarCaixaAberto();

  if(!caixa){
    throw new Error(
      "Não existe caixa aberto."
    );
  }

const movimentacoesCaixa =
  pagamentosParaCaixa.map(pagamento => ({
    caixa_id: caixa.id,
    tipo: "Entrada",
    descricao: "Pagamento de atendimento",
    valor: Number(pagamento.valor || 0),
    comanda_id: comanda.id,
    forma_pagamento_id: pagamento.formaPagamentoId,
    cancelada: false
  }));
  
  const caixaResp =
    await supabaseClient
      .from("caixa_movimentacoes")
      .insert(movimentacoesCaixa);

  if(caixaResp.error){
    throw caixaResp.error;
  }

}
}else{

 const pendenciaResp = await supabaseClient
  .from("financeiro_lancamentos")
  .insert([{
    unidade_id: unidadeAtualId,
    tipo: "PENDENCIA",
    origem: "COMANDA",
    origem_id: comanda.id,
    cliente_id: primeiroItem.cliente_id,
    profissional_id: profissionalPrincipal,
    valor: totalReceber,
    data: new Date().toISOString(),
    usuario_id: usuarioLogado?.id || null,
    status: "ATIVO",
    observacao: "Faturamento lançado como A Receber"
  }]);

if(pendenciaResp.error){
  throw pendenciaResp.error;
}

} // FECHA O ELSE

await supabaseClient
  .from("agendamentos")
  .update({
    status: "Finalizado"
  })
  .in("id", idsAgendamentos);

  await registrarHistoricoOperacao(
    "faturamento_cliente",
    String(comanda.id),
    "Cliente faturada",
    {
      comanda_id: comanda.id,
      faturamento_grupo_id: grupo.id,
      cliente_id: primeiroItem.cliente_id,
      total: totalReceber,
      tipo_recebimento: tipoRecebimento,
      agendamentos: idsAgendamentos,
      itens: itensComanda.map(item => ({
        servico_id: item.servico_id,
        profissional_id: item.profissional_id,
        valor: item.valor,
        comissao_percentual: item.comissao_percentual
      })),
      pagamentos: pagamentosInformados.map(p => ({
        forma_pagamento_id: p.formaPagamentoId,
        forma: p.formaNome,
        valor: p.valor
      }))
    }
  );

  fecharModal();

alert("Faturamento concluído com sucesso.");

Promise.all([
  carregarAgenda(),
  carregarComandas(),
  carregarPendenciasFinanceiras()
]).catch(erro => {
  console.error(
    "Erro ao atualizar telas após faturamento:",
    erro
  );
});
}
function abrirReforcoCaixa(caixaId){

  if(!pode("caixa_reforco")){
    alert("Você não tem permissão para adicionar reforço de caixa.");
    return;
  }

  abrirModal(`
    <h2>Reforço de caixa</h2>

    <label>Valor do reforço</label>
    <input id="valorReforcoCaixa" type="number" min="0" placeholder="Ex: 100">

    <label>Descrição</label>
    <input id="descricaoReforcoCaixa" value="Reforço de caixa">

    <button class="principal" onclick="salvarMovimentacaoCaixa(${caixaId}, 'Entrada')">
      Salvar reforço
    </button>

    <button onclick="fecharModal()">Cancelar</button>
  `);
}

function abrirSangriaCaixa(caixaId){

  if(!pode("caixa_sangria")){
    alert("Você não tem permissão para realizar sangria de caixa.");
    return;
  }

  abrirModal(`
    <h2>Sangria de caixa</h2>

    <label>Valor da sangria</label>
    <input id="valorSangriaCaixa" type="number" min="0" placeholder="Ex: 100">

    <label>Descrição</label>
    <input id="descricaoSangriaCaixa" value="Sangria de caixa">

    <button class="principal" onclick="salvarMovimentacaoCaixa(${caixaId}, 'Saída')">
      Salvar sangria
    </button>

    <button onclick="fecharModal()">Cancelar</button>
  `);
}

async function salvarMovimentacaoCaixa(caixaId, tipo){

  const valor =
    tipo === "Entrada"
      ? Number(document.getElementById("valorReforcoCaixa").value || 0)
      : Number(document.getElementById("valorSangriaCaixa").value || 0);

  const descricao =
    tipo === "Entrada"
      ? document.getElementById("descricaoReforcoCaixa").value.trim()
      : document.getElementById("descricaoSangriaCaixa").value.trim();

  if(valor <= 0){
    alert("Informe um valor maior que zero.");
    return;
  }

const { error } = await supabaseClient
  .from("caixa_movimentacoes")
  .insert([{
    caixa_id: caixaId,
    tipo,
    descricao,
    valor: Number(valor),
    cancelada: false
  }]);

  if(error){
    alert("Erro ao salvar movimentação: " + error.message);
    return;
  }

  await registrarHistoricoOperacao(
    tipo === "Entrada" ? "reforco_caixa" : "sangria_caixa",
    String(caixaId),
    tipo === "Entrada" ? "Reforço de caixa registrado" : "Sangria de caixa registrada",
    {
      caixa_id: caixaId,
      tipo,
      valor,
      descricao
    }
  );

  fecharModal();
  carregarCaixas();

  alert("Movimentação registrada.");
}
async function existemComandasAbertasNoDia(dataCaixa){

  const { data, error } = await supabaseClient
    .from("comandas")
    .select("id, clientes(nome)")
    .eq("data", dataCaixa)
 .in(
  "status",
  [
    "Aberta",
    "Parcial"
  ]
)
    .neq("cancelada", true);

  if(error){
    console.error("Erro ao verificar comandas abertas:", error);
    alert("Erro ao verificar comandas abertas.");
    return true;
  }

  return data || [];
}
async function abrirFechamentoCaixa(caixaId){

  if(!pode("caixa_fechar")){
    alert("Você não tem permissão para fechar caixa.");
    return;
  }

  const { data: caixa } = await supabaseClient
    .from("caixas")
    .select("*")
    .eq("id", caixaId)
    .single();
  if(politica("caixa.bloquear_fechamento_comanda_aberta", true)){

  const comandasAbertas = await existemComandasAbertasNoDia(caixa.data);

  if(comandasAbertas.length > 0){

    const nomes = comandasAbertas
      .map(c => c.clientes?.nome || `Comanda #${c.id}`)
      .join("\n");

    alert(
      `Não é possível fechar o caixa.\n\n` +
      `Existem ${comandasAbertas.length} comandas abertas neste dia:\n\n` +
      nomes
    );

    return;
  }
}

  const { data: movs, error: erroMovs } = await supabaseClient
  .from("caixa_movimentacoes")
  .select("*")
  .eq("caixa_id", caixaId)
  .or("cancelada.eq.false,cancelada.is.null");

if(erroMovs){
  console.error(
    "Erro ao buscar movimentações para fechamento:",
    erroMovs
  );

  alert(
    "Erro ao calcular o fechamento do caixa."
  );

  return;
}

  const movimentacoes = movs || [];

  const entradas = movimentacoes
    .filter(m => m.tipo === "Entrada")
    .reduce((soma, m) => soma + Number(m.valor || 0), 0);

  const saidas = movimentacoes
    .filter(m => m.tipo === "Saída")
    .reduce((soma, m) => soma + Number(m.valor || 0), 0);

  const esperado =
    Number(caixa?.abertura || 0) + entradas - saidas;

  abrirModal(`
    <h2>Fechar caixa</h2>

    <p><strong>Abertura:</strong> ${dinheiro(caixa?.abertura || 0)}</p>
    <p><strong>Entradas:</strong> ${dinheiro(entradas)}</p>
    <p><strong>Saídas:</strong> ${dinheiro(saidas)}</p>

    <hr>

    <p><strong>Total esperado:</strong> ${dinheiro(esperado)}</p>

    <label>Valor contado no caixa</label>
    <input id="valorFechamentoCaixa" type="number" value="${esperado.toFixed(2)}">

    <label>Observação</label>
    <textarea id="observacaoFechamentoCaixa"></textarea>

    <button class="principal" onclick="confirmarFechamentoCaixa(${caixaId}, ${esperado})">
      Confirmar fechamento
    </button>

    <button onclick="fecharModal()">Cancelar</button>
  `);
}
async function confirmarFechamentoCaixa(caixaId, esperado){

  const valorContado =
    Number(document.getElementById("valorFechamentoCaixa").value || 0);

  const observacao =
    document.getElementById("observacaoFechamentoCaixa").value.trim();

  const diferenca = valorContado - Number(esperado || 0);

  const { error } = await supabaseClient
    .from("caixas")
    .update({
      status: "Fechado",
      fechamento: valorContado,
      diferenca: diferenca,
      observacao_fechamento: observacao,
      fechado_em: new Date().toISOString()
    })
    .eq("id", caixaId);

  if(error){
    alert("Erro ao fechar caixa: " + error.message);
    return;
  }

  await registrarHistoricoOperacao(
    "fechamento_caixa",
    String(caixaId),
    "Fechamento de caixa realizado",
    {
      caixa_id: caixaId,
      valor_esperado: esperado,
      valor_contado: valorContado,
      diferenca: diferenca,
      observacao: observacao
    }
  );

  fecharModal();
  carregarCaixas();

  alert("Caixa fechado com sucesso.");
}
async function excluirCaixa(caixaId){

  if(!pode("caixa_excluir")){
    alert("Você não tem permissão para excluir caixa.");
    return;
  }

  const confirmar = confirm(
    "Deseja realmente excluir este caixa?"
  );

  if(!confirmar) return;

  const { error } = await supabaseClient
    .from("caixas")
    .update({
      status: "Excluído"
    })
    .eq("id", caixaId);

  if(error){
    alert("Erro ao excluir caixa: " + error.message);
    return;
  }

  await registrarHistoricoOperacao(
    "exclusao_caixa",
    String(caixaId),
    "Caixa excluído do sistema",
    {
      caixa_id: caixaId
    }
  );

  carregarCaixas();

  alert("Caixa excluído.");
}
function formatarCpfCliente(campo){

  const numeros =
    String(campo.value || "")
      .replace(/\D/g, "")
      .slice(0, 11);

  campo.value =
    numeros
      .replace(
        /(\d{3})(\d)/,
        "$1.$2"
      )
      .replace(
        /(\d{3})(\d)/,
        "$1.$2"
      )
      .replace(
        /(\d{3})(\d{1,2})$/,
        "$1-$2"
      );

}


function formatarCepCliente(campo){

  const numeros =
    String(campo.value || "")
      .replace(/\D/g, "")
      .slice(0, 8);

  campo.value =
    numeros.replace(
      /(\d{5})(\d)/,
      "$1-$2"
    );

}


function alternarCamposOrigemCliente(){

  const origem =
    document.getElementById(
      "clienteComoConheceu"
    )?.value || "";

  const areaIndicacao =
    document.getElementById(
      "areaIndicacaoCliente"
    );

  const areaOutro =
    document.getElementById(
      "areaOrigemOutroCliente"
    );


  if(areaIndicacao){

    areaIndicacao.style.display =
      origem === "INDICACAO"
        ? "block"
        : "none";

  }


  if(areaOutro){

    areaOutro.style.display =
      origem === "OUTRO"
        ? "block"
        : "none";

  }

}


async function buscarEnderecoClientePorCep(){

  const campoCep =
    document.getElementById(
      "clienteCep"
    );

  const cep =
    String(campoCep?.value || "")
      .replace(/\D/g, "");


  if(!cep){
    return;
  }


  if(cep.length !== 8){

    alert(
      "Informe um CEP com 8 números."
    );

    return;
  }


  try{

    const resposta =
      await fetch(
        `https://viacep.com.br/ws/${cep}/json/`
      );


    if(!resposta.ok){
      throw new Error(
        "Não foi possível consultar o CEP."
      );
    }


    const endereco =
      await resposta.json();


    if(endereco.erro){

      alert("CEP não encontrado.");
      return;

    }


    const campoLogradouro =
      document.getElementById(
        "clienteLogradouro"
      );

    const campoBairro =
      document.getElementById(
        "clienteBairro"
      );

    const campoCidade =
      document.getElementById(
        "clienteCidade"
      );

    const campoEstado =
      document.getElementById(
        "clienteEstado"
      );


    if(campoLogradouro){
      campoLogradouro.value =
        endereco.logradouro || "";
    }

    if(campoBairro){
      campoBairro.value =
        endereco.bairro || "";
    }

    if(campoCidade){
      campoCidade.value =
        endereco.localidade || "";
    }

    if(campoEstado){
      campoEstado.value =
        endereco.uf || "";
    }


    document
      .getElementById("clienteNumero")
      ?.focus();


  }catch(erro){

    console.error(
      "Erro ao consultar CEP:",
      erro
    );

    alert(
      "Não foi possível consultar o CEP. Você ainda pode preencher o endereço manualmente."
    );

  }

}
async function abrirModalCliente(id = null){

  let cliente = null;

  if(id){
    const resposta = await supabaseClient
      .from("clientes")
      .select("*")
      .eq("id", id)
      .single();

    cliente = resposta.data;
  }
  let creditoCliente = {
  saldo: 0
};

if(id){
  creditoCliente =
    await buscarCreditoDisponivelCliente(id);
}
  const clientesParaIndicacao =
  (await obterClientes())
    .filter(item =>
      !id ||
      String(item.id) !== String(id)
    )
    .sort((a, b) =>
      String(a.nome || "")
        .localeCompare(
          String(b.nome || ""),
          "pt-BR"
        )
    );

  abrirModal(`
    <h2>${id ? "Editar cliente" : "Novo cliente"}</h2>
    ${id && creditoCliente.saldo > 0 ? `

  <div style="
    margin:12px 0 20px;
    padding:14px 16px;
    border:2px solid #111;
    border-radius:12px;
    background:#fafafa;
  ">

    <div style="
      font-size:12px;
      font-weight:700;
      letter-spacing:1px;
    ">
      CRÉDITO DISPONÍVEL
    </div>

    <div style="
      font-size:22px;
      font-weight:700;
      margin-top:4px;
    ">
      ${cliente?.nome || "Cliente"} — ${dinheiro(creditoCliente.saldo)}
    </div>

  </div>

` : ""}

    <input id="clienteId" type="hidden" value="${cliente?.id || ""}">

  <h3 style="margin:10px 0 12px;">
  Dados pessoais
</h3>

<label>Nome</label>

<input
  id="clienteNome"
  value="${
    financeiroEscaparHTML(
      cliente?.nome || ""
    )
  }"
  placeholder="Nome da cliente"
>


<div
  style="
    display:grid;
    grid-template-columns:1fr 1fr;
    gap:12px;
  "
>

  <div>
    <label>Telefone</label>

    <input
      id="clienteTelefone"
      value="${
        financeiroEscaparHTML(
          cliente?.telefone || ""
        )
      }"
      placeholder="Telefone"
    >
  </div>


  <div>
    <label>CPF</label>

    <input
      id="clienteCpf"
      value="${
        financeiroEscaparHTML(
          cliente?.cpf || ""
        )
      }"
      placeholder="000.000.000-00"
      maxlength="14"
      oninput="formatarCpfCliente(this)"
    >
  </div>

</div>


<label>Aniversário</label>

<input
  id="clienteAniversario"
  type="date"
  value="${cliente?.aniversario || ""}"
>


<h3 style="margin:22px 0 12px;">
  Endereço
</h3>


<div
  style="
    display:grid;
    grid-template-columns:160px 1fr;
    gap:12px;
  "
>

  <div>
    <label>CEP</label>

    <input
      id="clienteCep"
      value="${
        financeiroEscaparHTML(
          cliente?.cep || ""
        )
      }"
      placeholder="00000-000"
      maxlength="9"
      oninput="formatarCepCliente(this)"
      onblur="buscarEnderecoClientePorCep()"
    >
  </div>


  <div>
    <label>Rua</label>

    <input
      id="clienteLogradouro"
      value="${
        financeiroEscaparHTML(
          cliente?.logradouro || ""
        )
      }"
      placeholder="Rua ou avenida"
    >
  </div>

</div>


<div
  style="
    display:grid;
    grid-template-columns:140px 1fr;
    gap:12px;
  "
>

  <div>
    <label>Número</label>

    <input
      id="clienteNumero"
      value="${
        financeiroEscaparHTML(
          cliente?.numero || ""
        )
      }"
      placeholder="Número"
    >
  </div>


  <div>
    <label>Complemento</label>

    <input
      id="clienteComplemento"
      value="${
        financeiroEscaparHTML(
          cliente?.complemento || ""
        )
      }"
      placeholder="Apartamento, sala, referência..."
    >
  </div>

</div>


<div
  style="
    display:grid;
    grid-template-columns:1fr 1fr 90px;
    gap:12px;
  "
>

  <div>
    <label>Bairro</label>

    <input
      id="clienteBairro"
      value="${
        financeiroEscaparHTML(
          cliente?.bairro || ""
        )
      }"
      placeholder="Bairro"
    >
  </div>


  <div>
    <label>Cidade</label>

    <input
      id="clienteCidade"
      value="${
        financeiroEscaparHTML(
          cliente?.cidade || ""
        )
      }"
      placeholder="Cidade"
    >
  </div>


  <div>
    <label>Estado</label>

    <input
      id="clienteEstado"
      value="${
        financeiroEscaparHTML(
          cliente?.estado || ""
        )
      }"
      placeholder="UF"
      maxlength="2"
      style="text-transform:uppercase;"
    >
  </div>

</div>


<h3 style="margin:22px 0 12px;">
  Origem da cliente
</h3>

<label>Como conheceu o salão?</label>

<select
  id="clienteComoConheceu"
  onchange="alternarCamposOrigemCliente()"
>

  <option value="">
    Selecione
  </option>

  <option
    value="INSTAGRAM"
    ${
      cliente?.como_conheceu ===
      "INSTAGRAM"
        ? "selected"
        : ""
    }
  >
    Instagram
  </option>

  <option
    value="INDICACAO"
    ${
      cliente?.como_conheceu ===
      "INDICACAO"
        ? "selected"
        : ""
    }
  >
    Indicação de cliente
  </option>

  <option
    value="GOOGLE"
    ${
      cliente?.como_conheceu ===
      "GOOGLE"
        ? "selected"
        : ""
    }
  >
    Google
  </option>

  <option
    value="WHATSAPP"
    ${
      cliente?.como_conheceu ===
      "WHATSAPP"
        ? "selected"
        : ""
    }
  >
    WhatsApp
  </option>

  <option
    value="FACHADA"
    ${
      cliente?.como_conheceu ===
      "FACHADA"
        ? "selected"
        : ""
    }
  >
    Passou em frente
  </option>

  <option
    value="EVENTO_PARCERIA"
    ${
      cliente?.como_conheceu ===
      "EVENTO_PARCERIA"
        ? "selected"
        : ""
    }
  >
    Evento ou parceria
  </option>

  <option
    value="CLIENTE_ANTIGA"
    ${
      cliente?.como_conheceu ===
      "CLIENTE_ANTIGA"
        ? "selected"
        : ""
    }
  >
    Já era cliente
  </option>

  <option
    value="OUTRO"
    ${
      cliente?.como_conheceu ===
      "OUTRO"
        ? "selected"
        : ""
    }
  >
    Outro
  </option>

</select>


<div
  id="areaIndicacaoCliente"
  style="
    display:${
      cliente?.como_conheceu ===
      "INDICACAO"
        ? "block"
        : "none"
    };
  "
>

  <label>Quem indicou?</label>

  <select id="clienteIndicacaoId">

    <option value="">
      Selecione a cliente
    </option>

    ${
      clientesParaIndicacao
        .map(item => `
          <option
            value="${item.id}"
            ${
              String(
                cliente
                  ?.indicacao_cliente_id ||
                ""
              ) === String(item.id)
                ? "selected"
                : ""
            }
          >
            ${
              financeiroEscaparHTML(
                item.nome || "Cliente"
              )
            }
          </option>
        `)
        .join("")
    }

  </select>

</div>


<div
  id="areaOrigemOutroCliente"
  style="
    display:${
      cliente?.como_conheceu ===
      "OUTRO"
        ? "block"
        : "none"
    };
  "
>

  <label>Informe como conheceu</label>

  <input
    id="clienteOrigemOutro"
    value="${
      financeiroEscaparHTML(
        cliente?.origem_outro || ""
      )
    }"
    placeholder="Descreva a origem da cliente"
  >

</div>

    <label>Observações</label>
    <textarea id="clienteObservacoes">${cliente?.observacoes || ""}</textarea>

    <label style="display:flex;gap:10px;align-items:center;">
      <input
        id="clienteVip"
        type="checkbox"
        style="width:auto;height:auto;"
        ${cliente?.vip ? "checked" : ""}
      >
      Cliente VIP ⭐
    </label>

    <button class="principal" onclick="salvarCliente()">
  Salvar
</button>

${id ? `
  <button onclick="abrirHistoricoCliente(${id})">
    Histórico da cliente
  </button>
` : ""}

<button onclick="fecharModal()">
  Cancelar
</button>
  `);
  const campoCpf =
  document.getElementById(
    "clienteCpf"
  );

const campoCep =
  document.getElementById(
    "clienteCep"
  );


if(campoCpf){
  formatarCpfCliente(campoCpf);
}

if(campoCep){
  formatarCepCliente(campoCep);
}

alternarCamposOrigemCliente();
}
function alternarDetalheCaixa(caixaId){

  const detalhe = document.getElementById(`detalheCaixa_${caixaId}`);

  if(!detalhe) return;

  detalhe.style.display =
    detalhe.style.display === "none" ? "block" : "none";
}
async function abrirCadastroClienteRapidoAgendamento(){

  abrirModal(`
    <h2>Novo cliente</h2>

    <label>Nome</label>
    <input id="clienteRapidoNome" placeholder="Nome da cliente">

    <label>Telefone</label>
    <input id="clienteRapidoTelefone" placeholder="Telefone">

    <button
      class="principal"
      onclick="salvarClienteRapidoAgendamento()"
    >
      Salvar cliente
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);

}
async function salvarClienteRapidoAgendamento(){

  const nome =
    document.getElementById("clienteRapidoNome").value.trim();

  const telefone =
    document.getElementById("clienteRapidoTelefone").value.trim();

  if(!nome){
    alert("Digite o nome da cliente.");
    return;
  }

  const { data, error } = await supabaseClient
    .from("clientes")
    .insert([{
      nome,
      telefone,
      ativo: true
    }])
    .select()
    .single();

  if(error){
    alert("Erro ao salvar cliente: " + error.message);
    return;
  }

  fecharModal();

  document.getElementById("agCliente").value = data.id;
  document.getElementById("agClienteBusca").value = data.nome;

  alert("Cliente cadastrado com sucesso.");
}
function mostrarCadastroClienteRapidoAgendamento(){

  const area = document.getElementById("areaClienteRapidoAgendamento");

  if(!area){
    alert("Área de cadastro rápido não encontrada.");
    return;
  }

  area.innerHTML = `
    <div class="card" style="margin:12px 0;">
      <h3>Cadastrar nova cliente</h3>

      <label>Nome</label>
      <input id="clienteRapidoNome" placeholder="Nome da cliente">

      <label>Telefone</label>
      <input id="clienteRapidoTelefone" placeholder="Telefone">

      <button
        class="principal"
        type="button"
        onclick="salvarClienteRapidoAgendamento()"
      >
        Salvar cliente
      </button>
    </div>
  `;
}

async function salvarClienteRapidoAgendamento(){

  const nome = document.getElementById("clienteRapidoNome")?.value.trim();
  const telefone = document.getElementById("clienteRapidoTelefone")?.value.trim();

  if(!nome){
    alert("Digite o nome da cliente.");
    return;
  }

  const { data, error } = await supabaseClient
    .from("clientes")
    .insert([{
      unidade_id: unidadeAtualId,
      nome,
      telefone,
      ativo: true
    }])
    .select()
    .single();

  if(error){
    alert("Erro ao salvar cliente: " + error.message);
    return;
  }

  document.getElementById("agCliente").value = data.id;
  document.getElementById("agClienteBusca").value = data.nome;

  const area = document.getElementById("areaClienteRapidoAgendamento");
  if(area) area.innerHTML = "";

  alert("Cliente cadastrada e selecionada.");
}
async function cancelarComandaPelaAba(comandaId){

  const { data: comanda, error } = await supabaseClient
    .from("comandas")
    .select("*")
    .eq("id", comandaId)
    .single();

  if(error || !comanda){
    alert("Comanda não encontrada.");
    return;
  }

  const motivo = prompt("Informe o motivo do cancelamento:");

  if(!motivo){
    alert("Informe o motivo do cancelamento.");
    return;
  }

  const agendamentoFake = {
    id: comanda.agendamento_id,
    cliente_id: comanda.cliente_id,
    profissional_id: comanda.profissional_id
  };

  await cancelarAtendimentoFaturado(
    agendamentoFake,
    comanda,
    motivo
  );

  carregarComandas();
}
async function registrarHistoricoOperacao(
  tipo,
  referencia,
  descricao,
  dados = {}
){

  await supabaseClient
    .from("historico_operacoes")
    .insert([{
      usuario_id: usuarioLogado?.id || null,
      usuario_nome:
        usuarioLogado?.nome ||
        usuarioLogado?.usuario ||
        "Sistema",

      tipo: tipo,
      referencia: referencia,
      descricao: descricao,
      dados: dados
    }]);

}
function somarDiasRetorno(dataISO, quantidadeDias){

  if(!dataISO){
    return null;
  }

  const data =
    new Date(
      `${dataISO}T12:00:00`
    );

  data.setDate(
    data.getDate() +
    Number(quantidadeDias || 0)
  );

  return formatarDataISO(data);

}


async function buscarRetornosProximosDashboard(){
  if(!pode("retornos_visualizar")){
  return [];
}

  const hoje =
    formatarDataISO(
      new Date()
    );


  /*
  ==========================================
  SERVIÇOS QUE POSSUEM RETORNO
  ==========================================
  */

  const {
    data: servicosRetorno,
    error: erroServicosRetorno
  } =
    await supabaseClient
      .from("servicos")
      .select(`
        id,
        nome,
        retorno_dias,
        retorno_aviso_dias
      `)
      .eq("ativo", true)
      .eq("retorno_ativo", true);


  if(erroServicosRetorno){
  throw erroServicosRetorno;
}

const servicosValidos =
    (servicosRetorno || [])
      .filter(
        servico =>
          Number(servico.retorno_dias || 0) > 0
      );


  if(servicosValidos.length === 0){
    return [];
  }


  const servicosPorId =
    new Map(
      servicosValidos.map(
        servico => [
          String(servico.id),
          servico
        ]
      )
    );


  const maiorPrazoRetorno =
    Math.max(
      ...servicosValidos.map(
        servico =>
          Number(
            servico.retorno_dias || 0
          )
      )
    );


  /*
  Busca atendimentos suficientes para alcançar
  o maior prazo de retorno, mais 90 dias vencidos.
  */

  const dataInicial = new Date();

  dataInicial.setDate(
    dataInicial.getDate() -
    maiorPrazoRetorno -
    90
  );

  const dataInicialISO =
    formatarDataISO(
      dataInicial
    );


  /*
  ==========================================
  TODAS AS COMANDAS DO PERÍODO
  ==========================================
  */

  const comandas = [];

  const TAMANHO_PAGINA = 500;

  let inicio = 0;


  while(true){

    const {
      data: pagina,
      error: erroComandasRetorno
    } =
      await supabaseClient
        .from("comandas")
        .select(`
          id,
          data,
          cliente_id,
          profissional_id,
          cancelada,
          clientes(
            id,
            nome,
            telefone
          ),
          profissionais(
            nome
          ),
          comanda_itens(
            id,
            servico_id,
            profissional_id,
           servicos(
  id,
  nome,
  retorno_ativo,
  retorno_dias,
  retorno_aviso_dias
)
          )
        `)
        .gte(
          "data",
          dataInicialISO
        )
        .lte(
          "data",
          hoje
        )
        .or(
          "cancelada.eq.false,cancelada.is.null"
        )
        .order(
          "data",
          {
            ascending:false
          }
        )
        .order(
          "id",
          {
            ascending:false
          }
        )
        .range(
          inicio,
          inicio + TAMANHO_PAGINA - 1
        );


    if(erroComandasRetorno){

  alert(
    "ERRO AO BUSCAR COMANDAS:\n" +
    (
      erroComandasRetorno.message ||
      JSON.stringify(
        erroComandasRetorno
      )
    )
  );

  throw erroComandasRetorno;
}


    const registros =
      pagina || [];


    comandas.push(
      ...registros
    );


    if(
      registros.length <
      TAMANHO_PAGINA
    ){
      break;
    }


    inicio += TAMANHO_PAGINA;

  }

  /*
  Mantém somente o atendimento mais recente
  de cada cliente para cada serviço.
  */

  const ultimoAtendimento =
    new Map();


  comandas.forEach(comanda => {

    (comanda.comanda_itens || [])
      .forEach(item => {

        const servico =
          servicosPorId.get(
            String(item.servico_id)
          );

        if(
          !servico ||
          !comanda.cliente_id
        ){
          return;
        }


        const chave =
          `${comanda.cliente_id}:${item.servico_id}`;


        if(
          ultimoAtendimento.has(chave)
        ){
          return;
        }


        const dataRetorno =
          somarDiasRetorno(
            comanda.data,
            servico.retorno_dias
          );


        const dataAviso =
          somarDiasRetorno(
            dataRetorno,
            -Number(
              servico.retorno_aviso_dias || 0
            )
          );


        if(
          !dataRetorno ||
          !dataAviso ||
          hoje < dataAviso
        ){
          return;
        }


        ultimoAtendimento.set(
          chave,
          {
            comandaItemId: item.id,
            clienteId: comanda.cliente_id,
            clienteNome:
              comanda.clientes?.nome ||
              "Cliente não informada",
            telefone:
              comanda.clientes?.telefone ||
              "",
            servicoId: item.servico_id,
            servicoNome:
              servico.nome ||
              item.servicos?.nome ||
              "Serviço",
            profissionalNome:
              item.profissional_item?.nome ||
              comanda.profissionais?.nome ||
              "Não informada",
            dataServico: comanda.data,
            dataRetorno,
            dataAviso,
            contatoRealizado: false,
            contatoEm: null,
            contatoPorNome: null
          }
        );

      });

  });


 let retornos =
  Array.from(
    ultimoAtendimento.values()
  );


if(retornos.length === 0){
  return [];
}


/*
==========================================
AGENDAMENTOS FUTUROS JÁ MARCADOS
==========================================
*/

const clientesRetornoIds =
  [
    ...new Set(
      retornos.map(
        retorno =>
          retorno.clienteId
      )
    )
  ];


const servicosRetornoIds =
  [
    ...new Set(
      retornos.map(
        retorno =>
          retorno.servicoId
      )
    )
  ];


const agendamentosFuturos = [];

let inicioAgendamentos = 0;


while(true){

  const {
    data: paginaAgendamentos,
    error: erroAgendamentosFuturos
  } =
    await supabaseClient
      .from("agendamentos")
      .select(`
        id,
        cliente_id,
        servico_id,
        data,
        status
      `)
      .in(
        "cliente_id",
        clientesRetornoIds
      )
      .in(
        "servico_id",
        servicosRetornoIds
      )
      .gte(
        "data",
        hoje
      )
      .order(
        "data",
        {
          ascending:true
        }
      )
      .range(
        inicioAgendamentos,
        inicioAgendamentos +
          TAMANHO_PAGINA -
          1
      );


  if(erroAgendamentosFuturos){
    throw erroAgendamentosFuturos;
  }


  const registrosAgendamentos =
    paginaAgendamentos || [];


  agendamentosFuturos.push(
    ...registrosAgendamentos
  );


  if(
    registrosAgendamentos.length <
    TAMANHO_PAGINA
  ){
    break;
  }


  inicioAgendamentos +=
    TAMANHO_PAGINA;

}


/*
Somente um agendamento futuro válido
impede o aviso de retorno.
*/

const retornosJaAgendados =
  new Set();


agendamentosFuturos.forEach(
  agendamento => {

    const status =
      String(
        agendamento.status || ""
      )
        .trim()
        .toLowerCase();


    const invalido =
      [
        "cancelado",
        "cancelada",
        "faltou",
        "reagendado",
        "reagendada"
      ].includes(status);


    if(invalido){
      return;
    }


    retornosJaAgendados.add(
      `${
        agendamento.cliente_id
      }:${
        agendamento.servico_id
      }`
    );

  }
);


retornos =
  retornos.filter(
    retorno =>
      !retornosJaAgendados.has(
        `${
          retorno.clienteId
        }:${
          retorno.servicoId
        }`
      )
  );


if(retornos.length === 0){
  return [];
}


  /*
  ==========================================
  CONTATOS JÁ REGISTRADOS
  ==========================================
  */

  const idsItens =
    retornos.map(
      retorno =>
        retorno.comandaItemId
    );


  const {
    data: contatos,
    error: erroContatos
  } =
    await supabaseClient
      .from("retornos_contatos")
      .select(`
        comanda_item_id,
        contato_realizado,
        contato_em,
        contato_por_nome
      `)
      .in(
        "comanda_item_id",
        idsItens
      );


  if(erroContatos){
    throw erroContatos;
  }


  const contatosPorItem =
    new Map(
      (contatos || []).map(
        contato => [
          String(
            contato.comanda_item_id
          ),
          contato
        ]
      )
    );


  retornos.forEach(retorno => {

    const contato =
      contatosPorItem.get(
        String(
          retorno.comandaItemId
        )
      );


    retorno.contatoRealizado =
      contato?.contato_realizado === true;

    retorno.contatoEm =
      contato?.contato_em || null;

    retorno.contatoPorNome =
      contato?.contato_por_nome || null;

  });


  return retornos.sort(
    (a, b) =>
      String(a.dataRetorno)
        .localeCompare(
          String(b.dataRetorno)
        )
  );

}
function escaparPainelDashboard(valor){
  return String(valor ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function paginarReativacaoDashboard(montar){
  const lista=[];
  for(let i=0;;i+=500){
    const {data,error}=await montar().range(i,i+499);
    if(error) throw error;
    lista.push(...(data || []));
    if(!data || data.length<500) return lista;
  }
}
async function buscarReativacaoDashboard(hoje){
  if(!pode("retornos_visualizar") || !unidadeAtualId) return [];
  const [visitas,comandas,clientes]=await Promise.all([
    paginarReativacaoDashboard(()=>supabaseClient.from("agendamentos").select("id,cliente_id,data").eq("unidade_id",unidadeAtualId).eq("status","Finalizado").lte("data",hoje).order("id")),
    paginarReativacaoDashboard(()=>supabaseClient.from("comandas").select("id,cliente_id,data,comanda_itens(id,servico_id,servicos(nome))").eq("unidade_id",unidadeAtualId).lte("data",hoje).in("status",["Fechada","A Receber"]).or("cancelada.eq.false,cancelada.is.null").order("id")),
    paginarReativacaoDashboard(()=>supabaseClient.from("clientes").select("id,nome,telefone").eq("ativo",true).order("id"))
  ]);
  const ultimas=new Map(), ancoras=new Map();
  const marcar=(id,data)=>{if(id!=null && data && data>(ultimas.get(String(id))||""))ultimas.set(String(id),data);};
  visitas.forEach(v=>marcar(v.cliente_id,v.data));
  comandas.forEach(c=>{
    if(c.cliente_id==null)return;
    const item=(c.comanda_itens || []).filter(i=>i.servico_id!=null).sort((a,b)=>Number(b.id)-Number(a.id))[0];
    if(!item)return;
    marcar(c.cliente_id,c.data);
    const k=String(c.cliente_id), anterior=ancoras.get(k);
    if(!anterior || c.data>=anterior.data)ancoras.set(k,{data:c.data,item});
  });
  const candidatos=clientes.flatMap(c=>{
    const data=ultimas.get(String(c.id));
    const dias=(Date.parse(hoje)-Date.parse(data))/86400000;
    if(!data || dias<60)return [];
    const item=ancoras.get(String(c.id))?.item;
    return [{clienteId:c.id,clienteNome:c.nome,telefone:c.telefone,comandaItemId:item?.id,servicoId:item?.servico_id,servicoNome:item?.servicos?.nome || "Reativação",profissionalNome:"—",dataRetorno:data,ultimaVisita:data,dias,reativacao:true}];
  });
  const porCliente=new Map(candidatos.map(c=>[String(c.clienteId),c])), ids=candidatos.map(c=>c.clienteId);
  for(let i=0;i<ids.length;i+=100){
    const contatos=await paginarReativacaoDashboard(()=>supabaseClient.from("retornos_contatos").select("cliente_id,comanda_item_id,servico_id,contato_em,contato_por_nome").eq("contato_realizado",true).in("cliente_id",ids.slice(i,i+100)).order("comanda_item_id"));
    contatos.forEach(c=>{
      const r=porCliente.get(String(c.cliente_id));
      if(c.contato_em && String(c.contato_em).slice(0,10)>=r.ultimaVisita && (!r.contatoEm || Date.parse(c.contato_em)>Date.parse(r.contatoEm))){
        Object.assign(r,{contatoRealizado:true,contatoEm:c.contato_em,contatoPorNome:c.contato_por_nome,comandaItemId:c.comanda_item_id,servicoId:c.servico_id});
      }
    });
  }
  return candidatos.sort((a,b)=>Number(!!a.contatoRealizado)-Number(!!b.contatoRealizado)||b.dias-a.dias);
}
function abrirReativacaoDashboard(){
  if(!pode("retornos_visualizar"))return;
  const esc=escaparPainelDashboard;
  const lista=window.listaReativacaoDashboard || [];
  const linhas=lista.map(r=>{
    const id=Number(r.comandaItemId), tel=String(r.telefone || "").replace(/\D/g,"");
    const whatsapp=tel && (tel.length<=11 ? "55"+tel : tel);
    const contato=r.contatoRealizado ? "Contato realizado" : "A contatar";
    const detalhe=r.contatoRealizado && pode("retornos_contatos_realizados") && r.contatoEm ? " · " + new Date(r.contatoEm).toLocaleString("pt-BR") + (r.contatoPorNome ? " por " + r.contatoPorNome : "") : "";
    return '<div class="card"><strong>'+esc(r.clienteNome)+'</strong><p>'+r.dias+' dias sem atendimento · '+esc(r.ultimaVisita.split('-').reverse().join('/'))+'</p><p>'+esc(contato+detalhe)+'</p>'+(whatsapp?'<a href="https://wa.me/'+whatsapp+'" target="_blank" rel="noopener noreferrer">WhatsApp</a> ':'')+(pode("retornos_marcar_contato") && Number.isSafeInteger(id) && id>0 ? '<button type="button" onclick="alternarContatoRetorno('+id+',true)">'+(r.contatoRealizado?'Desfazer contato':'Marcar contato')+'</button>' : '')+'</div>';
  }).join("");
  abrirModal('<h2>Clientes para reativar</h2><p>Sem atendimento há 60 dias ou mais, considerando qualquer procedimento.</p><div style="max-height:65vh;overflow-y:auto">'+(linhas || '<p>Nenhuma cliente para reativar.</p>')+'</div><button onclick="fecharModal()">Fechar</button>');
}
async function alternarContatoRetorno(
  comandaItemId, reativacao = false
){
  if(!pode("retornos_marcar_contato")){
  alert(
    "Você não tem permissão para alterar o contato desta cliente."
  );
  return;
}

  const retorno = (reativacao ? window.reativacaoDashboardCache : window.retornosDashboardCache)?.[
      String(comandaItemId)
    ];


  if(!retorno){

    alert(
      "Não foi possível localizar este retorno."
    );

    return;

  }


  const novoEstado =
    retorno.contatoRealizado !== true;


  const dadosContato = {

    comanda_item_id:
      retorno.comandaItemId,

    cliente_id:
      retorno.clienteId,

    servico_id:
      retorno.servicoId,

    contato_realizado:
      novoEstado,

    contato_em:
      novoEstado
        ? new Date().toISOString()
        : null,

    contato_por_id:
      novoEstado
        ? String(
            usuarioLogado?.id || ""
          )
        : null,

    contato_por_nome:
      novoEstado
        ? (
            usuarioLogado?.nome ||
            usuarioLogado?.usuario ||
            "Usuário"
          )
        : null,

    atualizado_em:
      new Date().toISOString()

  };


  const {
    error
  } =
    await supabaseClient
      .from("retornos_contatos")
      .upsert(
        dadosContato,
        {
          onConflict:
            "comanda_item_id"
        }
      );


  if(error){

    console.error(
      "Erro ao registrar contato:",
      error
    );

    alert(
      "Não foi possível atualizar o contato."
    );

    return;

  }


await carregarDashboard();
if(reativacao){abrirReativacaoDashboard();return;}

abrirListaRetornosDashboard(
  novoEstado
    ? "pendentes"
    : "realizados"
);

}
function abrirListaRetornosDashboard(
  tipo = "pendentes"
){
  if(!pode("retornos_visualizar")){
  alert(
    "Você não tem permissão para visualizar os retornos."
  );
  return;
}

if(
  tipo === "realizados" &&
  !pode("retornos_contatos_realizados")
){
  alert(
    "Você não tem permissão para visualizar os contatos realizados."
  );
  return;
}

  const todosRetornos =
    Object.values(
      window.retornosDashboardCache || {}
    );


  const mostrarRealizados =
    tipo === "realizados";


  const reativadosContatados = (window.listaReativacaoDashboard || []).filter(r=>r.contatoRealizado && !todosRetornos.some(t=>String(t.comandaItemId)===String(r.comandaItemId)));
  const lista =
    (mostrarRealizados ? todosRetornos.concat(reativadosContatados) : todosRetornos).filter(
      retorno =>
        mostrarRealizados
          ? retorno.contatoRealizado === true
          : retorno.contatoRealizado !== true
    );


  const titulo =
    mostrarRealizados
      ? "Contatos realizados"
      : "Retornos próximos";


  const descricao =
    mostrarRealizados
      ? "Clientes que já receberam contato sobre o retorno."
      : "Clientes que precisam ser contatadas para um novo agendamento.";


  const linhas =
    lista.length === 0

      ? `
        <div
          style="
            padding:25px;
            text-align:center;
            border:1px solid #e5e5e5;
            border-radius:10px;
          "
        >
          Nenhuma cliente nesta lista.
        </div>
      `

      : lista.map(
          retorno => {

            const dataRetorno =
              new Date(
                `${
                  retorno.dataRetorno
                }T12:00:00`
              ).toLocaleDateString(
                "pt-BR"
              );


            const telefoneNumeros =
              String(
                retorno.telefone || ""
              ).replace(
                /\D/g,
                ""
              );


            const telefoneWhatsapp =
              telefoneNumeros
                ? (
                    telefoneNumeros
                      .startsWith("55")
                      ? telefoneNumeros
                      : `55${telefoneNumeros}`
                  )
                : "";


            const dataContato =
              retorno.contatoEm
                ? new Date(
                    retorno.contatoEm
                  ).toLocaleString(
                    "pt-BR"
                  )
                : "";


            return `
              <div
                style="
                  padding:14px;
                  border:1px solid #e5e5e5;
                  border-radius:10px;
                  margin-bottom:10px;
                "
              >
                <div
                  style="
                    display:flex;
                    justify-content:space-between;
                    align-items:flex-start;
                    gap:15px;
                    flex-wrap:wrap;
                  "
                >
                  <div>
                    <strong
                      style="
                        display:block;
                        font-size:16px;
                      "
                    >
                      ${escaparPainelDashboard(retorno.clienteNome)}
                    </strong>

                    <span
                      style="
                        display:block;
                        margin-top:4px;
                      "
                    >
                      ${escaparPainelDashboard(retorno.servicoNome)}
                    </span>

                    <small
                      style="
                        display:block;
                        margin-top:4px;
                      "
                    >
                      ${retorno.reativacao ? "Último atendimento:" : "Retorno previsto:"}
                      ${dataRetorno}
                    </small>

                    <small
                      style="
                        display:block;
                        margin-top:3px;
                      "
                    >
                      Profissional:
                      ${retorno.profissionalNome}
                    </small>

                    <small
                      style="
                        display:block;
                        margin-top:3px;
                      "
                    >
                      Telefone:
                      ${escaparPainelDashboard(retorno.telefone || "-")}
                    </small>

                    ${
                      retorno.contatoRealizado
                        ? `
                          <small
                            style="
                              display:block;
                              margin-top:6px;
                              color:#15803d;
                              font-weight:600;
                            "
                          >
                            Contato realizado em
                            ${dataContato}
                            ${
                              retorno.contatoPorNome
                                ? ` por ${escaparPainelDashboard(retorno.contatoPorNome)}`
                                : ""
                            }
                          </small>
                        `
                        : ""
                    }
                  </div>

                  <div
                    style="
                      display:flex;
                      gap:8px;
                      flex-wrap:wrap;
                    "
                  >
                    ${
                      telefoneWhatsapp
                        ? `
                          <a
                            href="https://wa.me/${telefoneWhatsapp}"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            WhatsApp
                          </a>
                        `
                        : ""
                    }

                  ${pode("retornos_marcar_contato") ? `
  <button
    type="button"
    class="${
      retorno.contatoRealizado
        ? ""
        : "principal"
    }"
    onclick="
      alternarContatoRetorno(
        '${retorno.comandaItemId}', ${retorno.reativacao === true}
      )
    "
  >
    ${
      retorno.contatoRealizado
        ? "Desfazer contato"
        : "Marcar contato"
    }
  </button>
` : ""}
                  </div>
                </div>
              </div>
            `;

          }
        ).join("");


  abrirModal(`
    <h2 style="margin-top:0;">
      ${titulo}
    </h2>

    <p>
      ${descricao}
    </p>

    <div
      style="
        max-height:65vh;
        overflow-y:auto;
        margin-top:18px;
      "
    >
      ${linhas}
    </div>

    <button
      type="button"
      style="
        width:100%;
        margin-top:15px;
      "
      onclick="fecharModal()"
    >
      Fechar
    </button>
  `);

}
async function carregarDashboard(){

  const area = document.getElementById("areaDashboard");

  if(!area) return;

  area.innerHTML = "Carregando dashboard...";

  const hoje = formatarDataISO(new Date());
  let retornosProximos = [];

let erroRetornosDashboard = null;

try{

  retornosProximos =
    await buscarRetornosProximosDashboard();

}catch(erro){

  console.error(
    "Erro ao carregar retornos:",
    erro
  );

  erroRetornosDashboard = erro;

}
  window.retornosDashboardCache = {};

retornosProximos.forEach(
  retorno => {

    window.retornosDashboardCache[
      String(
        retorno.comandaItemId
      )
    ] = retorno;

  }
);

 const comandasResp = await supabaseClient
  .from("comandas")
  .select(`
    *,
    profissionais(nome),
    comanda_itens(valor, comissao_percentual, profissional_id, servico_id)
  `)
  .eq("data", hoje)
  .eq("unidade_id", unidadeAtualId)
  .or("cancelada.eq.false,cancelada.is.null");

  const agendamentosResp = await supabaseClient
    .from("agendamentos")
    .select("id,status,profissional_id,profissionais(nome)")
    .eq("data", hoje)
    .eq("unidade_id", unidadeAtualId);

  const caixaResp = await supabaseClient
    .from("caixas")
    .select("*")
    .eq("status", "Aberto")
    .maybeSingle();

  const metasResp = await supabaseClient.from("metas_financeiras").select("valor").eq("unidade_id",unidadeAtualId).eq("ativo",true).eq("tipo","anual").limit(1);
  const metaAnual=Number(metasResp.data?.[0]?.valor || 0);
  const comandas=(comandasResp.data || []).filter(c=>["Fechada","A Receber"].includes(c.status) && c.forma_origem!=="credito");
  const agendamentos=(agendamentosResp.data || []).filter(a=>!["cancelado","cancelada","reagendado","reagendada"].includes(String(a.status || "").trim().toLowerCase()));
  const atendidos=agendamentos.filter(a=>a.status==="Finalizado");
  const faturamentoHoje=comandas.reduce((s,c)=>s+Number(c.total || 0),0);
  const clientesAtendidos=atendidos.length;
  const totalAgenda=agendamentos.length;
  const ticketMedio=comandas.length ? faturamentoHoje/comandas.length : 0;
  const valores=new Map(), volumes=new Map();
  const somar=(m,id,nome,valor)=>{
    if(!id || !nome)return;
    const anterior=m.get(String(id));
    m.set(String(id),{nome,valor:(anterior?.valor || 0)+valor});
  };
  const nomesProfissionais=new Map(agendamentos.filter(a=>a.profissional_id && a.profissionais?.nome).map(a=>[String(a.profissional_id),a.profissionais.nome]));
  let comissaoHoje=0;
  comandas.forEach(c=>(c.comanda_itens || []).forEach(i=>{
    const valor=Number(i.valor || 0);
    if(i.servico_id) somar(valores,i.profissional_id || c.profissional_id,nomesProfissionais.get(String(i.profissional_id || c.profissional_id)) || (String(i.profissional_id || c.profissional_id)===String(c.profissional_id) ? c.profissionais?.nome : null),valor);
    comissaoHoje+=valor*Number(i.comissao_percentual || 0)/100;
  }));
  atendidos.forEach(a=>somar(volumes,a.profissional_id,a.profissionais?.nome,1));
  const lideres=m=>{
    const max=Math.max(0,...Array.from(m.values(),v=>v.valor));
    return max>0 ? Array.from(m.values()).filter(v=>v.valor===max).map(v=>v.nome).sort().join(", ") : "—";
  };
  const profissionalTop=escaparPainelDashboard(lideres(valores));
  const profissionalMaisAtendimentos=escaparPainelDashboard(lideres(volumes));
const inicioAno = new Date(new Date().getFullYear(), 0, 1);

async function calcularFaturamentoPeriodo(inicio, fim){
  const resp = await supabaseClient
    .from("comandas")
    .select("total")
    .gte("data", formatarDataISO(inicio))
    .lte("data", formatarDataISO(fim))
    .eq("unidade_id", unidadeAtualId)
    .or("cancelada.eq.false,cancelada.is.null");

  return (resp.data || [])
    .reduce((soma, c)=> soma + Number(c.total || 0), 0);
}

const faturamentoAno = await calcularFaturamentoPeriodo(inicioAno, new Date());

function porcentagemMeta(valor, meta){
  if(!meta || meta <= 0) return 0;
  return Math.min((valor / meta) * 100, 100);
}

  let erroReativacao=false;
  window.listaReativacaoDashboard=[];
  window.reativacaoDashboardCache={};
  try {
    window.listaReativacaoDashboard=await buscarReativacaoDashboard(hoje);
    window.reativacaoDashboardCache=Object.fromEntries(window.listaReativacaoDashboard.filter(r=>r.comandaItemId).map(r=>[String(r.comandaItemId),r]));
  } catch(erro) { erroReativacao=true; console.error("Lista de reativação:",erro); }
  const clientesRisco=window.listaReativacaoDashboard.length;
  const retornosPendentes =
  retornosProximos.filter(
    retorno =>
      retorno.contatoRealizado !== true
  ).length;
const retornosRealizados =
  retornosProximos.filter(
    retorno =>
      retorno.contatoRealizado === true
  ).length + window.listaReativacaoDashboard.filter(r=>r.contatoRealizado && !window.retornosDashboardCache[String(r.comandaItemId)]).length;

const htmlRetornosDashboard =
  erroRetornosDashboard

    ? `
      <div
        class="card"
        style="
          margin-top:20px;
          border-left:4px solid #b42318;
        "
      >
        Não foi possível carregar os retornos.
      </div>
    `

    : retornosProximos.length === 0

      ? `
        <div
          class="card"
          style="margin-top:20px;"
        >
          <h2 style="margin-top:0;">
            Retornos próximos
          </h2>

          <p style="margin-bottom:0;">
            Nenhuma cliente precisa ser contatada no momento.
          </p>
        </div>
      `

      : `
        <div
          class="card"
          style="margin-top:20px;"
        >
          <div
            style="
              display:flex;
              justify-content:space-between;
              align-items:center;
              gap:12px;
              flex-wrap:wrap;
              margin-bottom:15px;
            "
          >
            <div>
              <h2 style="margin:0;">
                Retornos próximos
              </h2>

              <p style="margin:5px 0 0;">
                Clientes no período ideal para novo agendamento.
              </p>
            </div>

            <strong>
              ${retornosPendentes}
              pendente(s) de contato
            </strong>
          </div>

          <div style="overflow-x:auto;">

            <table
              style="
                width:100%;
                border-collapse:collapse;
                min-width:980px;
              "
            >
              <thead>
                <tr>
                  <th style="padding:10px;text-align:left;">
                    Retorno
                  </th>

                  <th style="padding:10px;text-align:left;">
                    Cliente
                  </th>

                  <th style="padding:10px;text-align:left;">
                    Serviço
                  </th>

                  <th style="padding:10px;text-align:left;">
                    Profissional
                  </th>

                  <th style="padding:10px;text-align:left;">
                    Telefone
                  </th>

                  <th style="padding:10px;text-align:center;">
                    Situação
                  </th>

                  <th style="padding:10px;text-align:right;">
                    Ações
                  </th>
                </tr>
              </thead>

              <tbody>

                ${
                  retornosProximos.map(
                    retorno => {

                      const dataRetornoFormatada =
                        new Date(
                          `${
                            retorno.dataRetorno
                          }T12:00:00`
                        ).toLocaleDateString(
                          "pt-BR"
                        );


                      const vencido =
                        retorno.dataRetorno <
                        hoje;


                      const telefoneNumeros =
                        String(
                          retorno.telefone || ""
                        ).replace(
                          /\D/g,
                          ""
                        );


                      const telefoneWhatsapp =
                        telefoneNumeros
                          ? (
                              telefoneNumeros
                                .startsWith("55")
                                ? telefoneNumeros
                                : `55${telefoneNumeros}`
                            )
                          : "";


                      const dataContato =
                        retorno.contatoEm
                          ? new Date(
                              retorno.contatoEm
                            ).toLocaleString(
                              "pt-BR"
                            )
                          : "";


                      return `
                        <tr
                          style="
                            border-top:1px solid #e5e5e5;
                            ${
                              retorno.contatoRealizado
                                ? "opacity:0.65;"
                                : ""
                            }
                          "
                        >
                          <td style="padding:12px;">
                            <strong
                              style="
                                ${
                                  vencido
                                    ? "color:#b42318;"
                                    : ""
                                }
                              "
                            >
                              ${dataRetornoFormatada}
                            </strong>

                            ${
                              vencido
                                ? `
                                  <small
                                    style="
                                      display:block;
                                      color:#b42318;
                                    "
                                  >
                                    Retorno vencido
                                  </small>
                                `
                                : ""
                            }
                          </td>

                          <td style="padding:12px;">
                            <strong>
                              ${retorno.clienteNome}
                            </strong>
                          </td>

                          <td style="padding:12px;">
                            ${retorno.servicoNome}
                          </td>

                          <td style="padding:12px;">
                            ${retorno.profissionalNome}
                          </td>

                          <td style="padding:12px;">
                            ${retorno.telefone || "-"}
                          </td>

                          <td
                            style="
                              padding:12px;
                              text-align:center;
                            "
                          >
                            ${
                              retorno.contatoRealizado

                                ? `
                                  <strong style="color:#15803d;">
                                    Contato realizado
                                  </strong>

                                  <small style="display:block;">
                                    ${dataContato}
                                    ${
                                      retorno.contatoPorNome
                                        ? ` por ${retorno.contatoPorNome}`
                                        : ""
                                    }
                                  </small>
                                `

                                : `
                                  <strong style="color:#b45309;">
                                    Pendente
                                  </strong>
                                `
                            }
                          </td>

                          <td
                            style="
                              padding:12px;
                              text-align:right;
                              white-space:nowrap;
                            "
                          >
                            ${
                              telefoneWhatsapp
                                ? `
                                  <a
                                    href="https://wa.me/${telefoneWhatsapp}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style="
                                      display:inline-block;
                                      margin-right:6px;
                                    "
                                  >
                                    WhatsApp
                                  </a>
                                `
                                : ""
                            }

                            ${pode("retornos_marcar_contato") ? `
  <button
    type="button"
    onclick="
      alternarContatoRetorno(
        '${retorno.comandaItemId}'
      )
    "
  >
    ${
      retorno.contatoRealizado
        ? "Desfazer contato"
        : "Marcar contato"
    }
  </button>
` : ""}
                          </td>
                        </tr>
                      `;

                    }
                  ).join("")
                }

              </tbody>
            </table>

          </div>
        </div>
      `;

  area.innerHTML = `

    <div class="dashboard-grid">

      <div class="dashboard-card">
        <h3>Faturamento hoje</h3>
        <strong>${dinheiro(faturamentoHoje)}</strong>
      </div>

      <div class="dashboard-card">
        <h3>Caixa</h3>
        <strong>
          ${caixaResp.data ? "ABERTO" : "FECHADO"}
        </strong>
      </div>

      <div class="dashboard-card">
        <h3>Clientes atendidas</h3>
        <strong>${clientesAtendidos}</strong>
      </div>

      <div class="dashboard-card">
        <h3>Agendamentos hoje</h3>
        <strong>${totalAgenda}</strong>
      </div>

      <div class="dashboard-card">
        <h3>Ticket médio</h3>
        <strong>${dinheiro(ticketMedio)}</strong>
      </div>
      <div class="dashboard-card">
  <h3>Profissional destaque hoje</h3>
  <strong>${profissionalTop}</strong>
  <small>Maior valor em serviços faturados</small>
</div>

<div class="dashboard-card">
  <h3>Mais atendimentos hoje</h3>
  <strong>${profissionalMaisAtendimentos}</strong>
  <small>Mais agendamentos finalizados</small>
</div>

<div class="dashboard-card">
  <h3>Comissão gerada hoje</h3>
  <strong>${dinheiro(comissaoHoje)}</strong>
</div>

${pode("retornos_visualizar") ? `<div class="dashboard-card"><h3>Clientes para reativar</h3><strong>${erroReativacao ? "—" : clientesRisco}</strong><small>60 dias ou mais sem atendimento</small>${erroReativacao ? "<p>Não foi possível carregar a lista.</p>" : `<button type="button" onclick="abrirReativacaoDashboard()">Ver lista</button>`}</div>` : ""}
${pode("retornos_visualizar") ? `
  <div
    class="dashboard-card"
    style="cursor:pointer;"
    onclick="
      abrirListaRetornosDashboard(
        'pendentes'
      )
    "
  >
    <h3>Retornos próximos</h3>

    <strong>
      ${retornosPendentes}
    </strong>

    <small>
      Clique para visualizar
    </small>
  </div>
` : ""}


${pode("retornos_visualizar") &&
pode("retornos_contatos_realizados") ? `
  <div
    class="dashboard-card"
    style="cursor:pointer;"
    onclick="
      abrirListaRetornosDashboard(
        'realizados'
      )
    "
  >
    <h3>Contatos realizados</h3>

    <strong>
      ${retornosRealizados}
    </strong>

    <small>
      Clique para visualizar
    </small>
  </div>
` : ""}

<div class="dashboard-card">
  <h3>Meta anual</h3>
  <strong>${dinheiro(faturamentoAno)} / ${dinheiro(metaAnual)}</strong>
  <div class="barra-meta">
    <div style="width:${porcentagemMeta(faturamentoAno, metaAnual)}%"></div>
  </div>
</div>

</div>


`;
}
async function carregarFormasPagamentoConfig(){

  const area = document.getElementById("listaFormasPagamentoConfig");

  if(!area) return;

  const { data, error } = await supabaseClient
  .from("formas_pagamento")
  .select("*")
  .order("nome");

  if(error){
    area.innerHTML = "Erro ao carregar formas de pagamento.";
    return;
  }

  area.innerHTML = "";
  const formasVisiveis = (data || []).filter(forma =>
  forma.cancelada !== true
);

 formasVisiveis.forEach((forma)=>{

    const ativo = forma.ativo === true;

    area.innerHTML += `
      <div
        style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          margin-bottom:10px;
          padding:10px;
          border:1px solid #eee;
          border-radius:10px;
          opacity:${ativo ? "1" : ".45"};
        "
      >

        <span>
          ${forma.nome}
          <small style="display:block;color:#777;">
            ${ativo ? "Ativa" : "Desativada"}
          </small>
        </span>

      <div style="display:flex;gap:8px;">
  <button onclick="toggleFormaPagamento(${forma.id})">
    ${ativo ? "Desativar" : "Ativar"}
  </button>

  <button onclick="cancelarFormaPagamento(${forma.id})">
    Cancelar
  </button>
</div>

      </div>
    `;

  });

}
async function criarFormaPagamentoConfig(){

  const nome = document.getElementById("novaFormaPagamentoNome").value.trim();

  if(!nome){
    alert("Digite um nome.");
    return;
  }

  const { error } = await supabaseClient
    .from("formas_pagamento")
    .insert([{
      nome,
      ativo: true
    }]);

  if(error){
    alert("Erro: " + error.message);
    return;
  }

  document.getElementById("novaFormaPagamentoNome").value = "";

  carregarFormasPagamentoConfig();
}
async function toggleFormaPagamento(id){

  const { data: forma, error: erroBusca } = await supabaseClient
    .from("formas_pagamento")
    .select("*")
    .eq("id", id)
    .single();

  if(erroBusca || !forma){
    alert("Forma de pagamento não encontrada.");
    return;
  }

  const { error } = await supabaseClient
    .from("formas_pagamento")
    .update({
      ativo: !forma.ativo
    })
    .eq("id", id);

  if(error){
    alert("Erro ao alterar forma de pagamento: " + error.message);
    return;
  }

  carregarFormasPagamentoConfig();
}
async function cancelarFormaPagamento(id){

  const confirmar = confirm(
    "Deseja cancelar esta forma de pagamento? Ela sairá da lista, mas o histórico financeiro será preservado."
  );

  if(!confirmar) return;

  const { error } = await supabaseClient
    .from("formas_pagamento")
    .update({
      ativo: false,
      cancelada: true,
      cancelada_em: new Date().toISOString()
    })
    .eq("id", id);

  if(error){
    alert("Erro ao cancelar forma de pagamento: " + error.message);
    return;
  }

  carregarFormasPagamentoConfig();
}
async function abrirModalCategoriaServico(){

  abrirModal(`
    <h2>Nova categoria</h2>

    <label>Nome da categoria</label>
    <input id="novaCategoriaServico">

    <button class="principal" onclick="salvarCategoriaServico()">
      Salvar
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);

}
async function salvarCategoriaServico(){

  const nome = document
    .getElementById("novaCategoriaServico")
    .value
    .trim();

  if(!nome){
    alert("Digite o nome.");
    return;
  }

  const { error } = await supabaseClient
    .from("categorias_servicos")
    .insert([{
      nome,
      ativo:true
    }]);
if(error){
  alert("Erro: " + error.message);
  return;
}

limparCache("categorias");

fecharModal();

alert("Categoria criada.");
}
async function carregarCategoriasServico(){

  const { data } = await supabaseClient
    .from("categorias_servicos")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  return data || [];
}
async function carregarSalas(){

  const { data, error } = await supabaseClient
    .from("salas")
    .select("*")
    .eq("unidade_id", unidadeAtualId)
    .eq("ativo", true)
    .order("nome");

  if(error){
    console.error(error);
    return [];
  }

  return data || [];

}
async function criarRecorrenciasAgendamentoSeguro(dadosBase){

  const repetirAte = dadosBase.recorrencia_ate;
  const intervaloDias = Number(dadosBase.recorrencia_intervalo_dias || 7);

  if(!repetirAte){
    alert("Informe até quando deseja repetir o agendamento.");
    return;
  }

  const inicio = new Date(dadosBase.data + "T00:00:00");
  const fim = new Date(repetirAte + "T00:00:00");

  if(fim <= inicio){
    alert("A data final precisa ser depois da data inicial.");
    return;
  }

  const novos = [];

  let atual = new Date(inicio);
  atual.setDate(atual.getDate() + intervaloDias);

  while(atual <= fim){

    novos.push({
      unidade_id: dadosBase.unidade_id,
      cliente_id: dadosBase.cliente_id,
      profissional_id: dadosBase.profissional_id,
      data: formatarDataISO(atual),
      horario: dadosBase.horario,
      servico_id: dadosBase.servico_id,
      duracao: dadosBase.duracao,
      valor: dadosBase.valor,
      desconto: dadosBase.desconto,
      tipo_desconto: dadosBase.tipo_desconto,
      total: dadosBase.total,
      status: "Agendado",
      observacoes: dadosBase.observacoes,
      usar_pacote: dadosBase.usar_pacote,
      pacote_cliente_id: dadosBase.pacote_cliente_id,
      pacote_saldo_id: dadosBase.pacote_saldo_id,
      recorrencia_id: dadosBase.recorrencia_id,
      recorrencia_ativa: true,
      recorrencia_frequencia: "personalizada",
      recorrencia_intervalo_dias: intervaloDias,
      recorrencia_ate: repetirAte
    });

    atual.setDate(atual.getDate() + intervaloDias);
  }

  if(novos.length === 0){
    alert("Nenhuma recorrência foi criada.");
    return;
  }

  const { error } = await supabaseClient
    .from("agendamentos")
    .insert(novos);

  if(error){
    alert("Erro ao criar recorrências: " + error.message);
    return;
  }

  alert(`${novos.length} agendamento(s) recorrente(s) criado(s).`);
}
async function abrirHistoricoCliente(clienteId){

  const { data: cliente, error: erroCliente } = await supabaseClient
    .from("clientes")
    .select("*")
    .eq("id", clienteId)
    .single();

  if(erroCliente || !cliente){
    alert("Cliente não encontrada.");
    return;
  }

  const hoje = formatarDataISO(new Date());

  const atendimentosResp = await supabaseClient
    .from("agendamentos")
    .select(`
      *,
      profissionais(nome),
      servicos(nome)
    `)
    .eq("cliente_id", clienteId)
    .lt("data", hoje)
    .neq("status", "Cancelado")
    .order("data", { ascending:false });

  const futurosResp = await supabaseClient
    .from("agendamentos")
    .select(`
      *,
      profissionais(nome),
      servicos(nome)
    `)
    .eq("cliente_id", clienteId)
    .gte("data", hoje)
    .neq("status", "Cancelado")
    .order("data", { ascending:true })
    .order("horario", { ascending:true });

  const atendimentos = atendimentosResp.data || [];
  const futuros = futurosResp.data || [];

  const telefoneLimpo =
    String(cliente.telefone || "").replace(/\D/g, "");

  const telefoneWhats =
    telefoneLimpo.startsWith("55")
      ? telefoneLimpo
      : `55${telefoneLimpo}`;

  abrirModal(`
    <h2>Histórico da cliente</h2>

    <div class="card">
      <h3>${cliente.nome}</h3>
      <p><strong>Telefone:</strong> ${cliente.telefone || "-"}</p>
      <p><strong>Observações:</strong> ${cliente.observacoes || "-"}</p>

      ${telefoneLimpo ? `
        <button onclick="window.open('https://wa.me/${telefoneWhats}', '_blank')">
          WhatsApp
        </button>
      ` : ""}
    </div>

    <div class="card">
      <h3>Agendamentos futuros</h3>

      ${futuros.length ? futuros.map(a=>`
        <div class="linha-historico-cliente">
          <strong>${formatarDataComanda(a.data)} às ${formatarHorarioBonito(a.horario)}</strong>
          <span>${a.servicos?.nome || "Serviço"}</span>
          <small>${a.profissionais?.nome || "Profissional"} • ${a.status || "-"}</small>
        </div>
      `).join("") : "<p>Nenhum agendamento futuro.</p>"}
    </div>

    <div class="card">
      <h3>Histórico de atendimentos</h3>

      ${atendimentos.length ? atendimentos.map(a=>`
        <div class="linha-historico-cliente">
          <strong>${formatarDataComanda(a.data)} às ${formatarHorarioBonito(a.horario)}</strong>
          <span>${a.servicos?.nome || "Serviço"}</span>
          <small>${a.profissionais?.nome || "Profissional"} • ${a.status || "-"}</small>
        </div>
      `).join("") : "<p>Nenhum atendimento anterior encontrado.</p>"}
    </div>

    <button onclick="abrirModalCliente(${clienteId})">
      Voltar
    </button>

    <button onclick="fecharModal()">
      Fechar
    </button>
  `);
}
async function excluirAgendamento(id){

  if(!pode("agenda_cancelar")){
    alert("Você não tem permissão para cancelar agendamentos.");
    return;
  }

  const { data: agendamento, error } = await supabaseClient
    .from("agendamentos")
    .select("*")
    .eq("id", id)
    .single();

  if(error || !agendamento){
    alert("Agendamento não encontrado.");
    return;
  }

  const { data: comanda } = await supabaseClient
    .from("comandas")
    .select("*")
    .eq("agendamento_id", id)
    .neq("cancelada", true)
    .maybeSingle();

  if(comanda){
    alert("Este atendimento já foi faturado. Para cancelar, vá até a aba Comandas e cancele a comanda.");
    return;
  }

  let modo = "unico";

  if(agendamento.recorrencia_id){

    const escolha = prompt(
      "Este é um agendamento recorrente.\n\nDigite:\n1 - Cancelar apenas este horário\n2 - Cancelar este e todos os futuros"
    );

    if(escolha === "2"){
      modo = "futuros";
    }else if(escolha !== "1"){
      return;
    }

  }else{

    const confirmar = confirm("Deseja cancelar este agendamento?");
    if(!confirmar) return;

  }

  let resposta;

  if(modo === "futuros"){

    resposta = await supabaseClient
      .from("agendamentos")
      .update({
        status: "Cancelado"
      })
      .eq("recorrencia_id", agendamento.recorrencia_id)
      .gte("data", agendamento.data);

  }else{

    resposta = await supabaseClient
      .from("agendamentos")
      .update({
        status: "Cancelado"
      })
      .eq("id", id);

  }

  if(resposta.error){
    alert("Erro ao cancelar agendamento: " + resposta.error.message);
    return;
  }

fecharModal();

await carregarAgenda();

await registrarHistoricoOperacao(
  "cancelamento_agendamento",
  String(id),
  "Agendamento cancelado",
  {
    agendamento_id: id,
    cliente_id: agendamento?.cliente_id || null,
    profissional_id: agendamento?.profissional_id || null
  }
);

  alert("Agendamento cancelado.");
}
async function reabrirCaixa(caixaId){

if(
  usuarioLogado?.perfil !== "dono" &&
  !pode("caixa_reabrir")
){
  alert("Você não tem permissão para reabrir caixa.");
  return;
}

  const motivo = prompt("Informe o motivo da reabertura do caixa:");

  if(!motivo){
    alert("Informe o motivo.");
    return;
  }

  const { error } = await supabaseClient
    .from("caixas")
    .update({
      status: "Aberto",
      fechamento: null,
      diferenca: null,
      observacao_fechamento: null,
      fechado_em: null
    })
    .eq("id", caixaId);

  if(error){
    alert("Erro ao reabrir caixa: " + error.message);
    return;
  }

  await registrarHistoricoOperacao(
    "reabertura_caixa",
    String(caixaId),
    "Caixa reaberto",
    {
      caixa_id: caixaId,
      motivo
    }
  );

  carregarCaixas();

  alert("Caixa reaberto com sucesso.");
}
async function confirmarAberturaCaixa(){

  if(!pode("caixa_abrir")){
    alert("Você não tem permissão para abrir caixa.");
    return;
  }

  const valor = Number(document.getElementById("valorAberturaCaixa").value || 0);
  if(valor <= 0){
    alert("O valor de abertura precisa ser maior que zero.");
    return;
  }

  const caixaAberto = await buscarCaixaAberto();

  if(caixaAberto){
    alert("Já existe um caixa aberto. Feche o caixa atual antes de abrir outro.");
    fecharModal();
    return;
  }

  const { error } = await supabaseClient
    .from("caixas")
   .insert([{
  unidade_id: unidadeAtualId,
  data: formatarDataISO(new Date()),
  abertura: valor,
  status: "Aberto",
  aberto_por: usuarioLogado?.nome || usuarioLogado?.usuario || "Usuário",
  aberto_por_usuario_id: usuarioLogado?.id
}]);

  if(error){
    alert("Erro ao abrir caixa: " + error.message);
    return;
  }

  await registrarHistoricoOperacao(
    "abertura_caixa",
    "CAIXA",
    "Abertura de caixa realizada",
    {
      valor_abertura: valor
    }
  );

  fecharModal();
  carregarCaixas();

  alert("Caixa aberto com sucesso.");
}
let servicosAgendamentoCache = [];

function carregarServicosParaBuscaAgendamento(servicos){
  servicosAgendamentoCache = servicos || [];
}

function filtrarServicosAgendamento(){

  const termo = document.getElementById("agServicoBusca")?.value?.toLowerCase().trim() || "";
  const resultado = document.getElementById("resultadoBuscaServicosAgendamento");

  if(!resultado) return;

  resultado.innerHTML = "";

  if(!termo){
    return;
  }

  const filtrados = servicosAgendamentoCache
    .filter(s => s.nome?.toLowerCase().includes(termo))
    .slice(0, 10);

  filtrados.forEach((servico)=>{

    resultado.innerHTML += `
      <div
        class="item-busca"
        onclick="selecionarServicoAgendamento(${servico.id})"
      >
        <strong>${servico.nome}</strong>
        <small>${dinheiro(servico.valor)} • ${servico.duracao || 30} min</small>
      </div>
    `;

  });
}

function selecionarServicoAgendamento(servicoId){

  const servico = servicosAgendamentoCache.find(s =>
    String(s.id) === String(servicoId)
  );

  if(!servico) return;

  document.getElementById("agServico").value = servico.id;
  document.getElementById("agServicoBusca").value = servico.nome;

  document.getElementById("resultadoBuscaServicosAgendamento").innerHTML = "";

  preencherDadosServicoAgendamento();
  verificarPacoteDisponivel();
}
function somarMinutosHorario(horario, duracao){

  if(!horario) return "00:00";

  const [hora, minuto] = String(horario).split(":").map(Number);

  const total = (hora * 60) + minuto + Number(duracao || 0);

  const h = Math.floor(total / 60);
  const m = total % 60;

  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function somarMinutosHorario(horario, duracao){

  if(!horario) return "00:00";

  const [hora, minuto] = String(horario).split(":").map(Number);

  const total = (hora * 60) + minuto + Number(duracao || 0);

  const h = Math.floor(total / 60);
  const m = total % 60;

  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
async function carregarAuditoria(){

  const lista = document.getElementById("listaAuditoria");

  if(!lista) return;

 lista.innerHTML = "Carregando auditoria...";

const busca =
  document.getElementById("buscaAuditoria")
    ?.value
    ?.toLowerCase()
    .trim() || "";

const dataInicio =
  document.getElementById("auditoriaDataInicio")
    ?.value || "";

const dataFim =
  document.getElementById("auditoriaDataFim")
    ?.value || "";

let query = supabaseClient
  .from("historico_operacoes")
  .select("*")
  .order("criado_em", { ascending: false });

if(dataInicio){

  query = query.gte(
    "criado_em",
    `${dataInicio}T00:00:00`
  );

}

if(dataFim){

  query = query.lte(
    "criado_em",
    `${dataFim}T23:59:59.999`
  );

}

const { data, error } = await query;

  if(error){
    lista.innerHTML = "<div class='card'>Erro ao carregar auditoria.</div>";
    return;
  }

  let registros = data || [];

  if(busca){
    registros = registros.filter(item =>
      (item.usuario_nome || "").toLowerCase().includes(busca) ||
      (item.tipo || "").toLowerCase().includes(busca) ||
      (item.descricao || "").toLowerCase().includes(busca) ||
      JSON.stringify(item.dados || {}).toLowerCase().includes(busca)
    );
  }

  if(registros.length === 0){
    lista.innerHTML = "<div class='card'>Nenhum registro encontrado.</div>";
    return;
  }

  lista.innerHTML = registros.map(item=>{

    const dados = item.dados || {};

    return `
      <div class="auditoria-card">

        <div class="auditoria-topo">
          <div>
            <strong>${item.usuario_nome || "Sistema"}</strong>
            <small>${new Date(item.criado_em).toLocaleString("pt-BR")}</small>
          </div>

          <span>${formatarTipoAuditoria(item.tipo)}</span>
        </div>

        <h3>${item.descricao || "-"}</h3>

        <div class="auditoria-dados">
        <div id="auditoria-${item.id}">Carregando detalhes...</div>
        </div>

      </div>
    `;

  }).join("");
  for(const item of registros){

  const areaDetalhe = document.getElementById(`auditoria-${item.id}`);

  if(areaDetalhe){
    areaDetalhe.innerHTML = await montarResumoAuditoria(item.dados || {});
  }

}
}
function formatarTipoAuditoria(tipo){

  const nomes = {
    criacao_agendamento: "Agendamento criado",
    edicao_agendamento: "Agendamento editado",
    cancelamento_agendamento: "Agendamento cancelado",
    faturamento_cliente: "Faturamento",
    cancelamento_faturamento: "Cancelamento",
    abertura_caixa: "Abertura de caixa",
    fechamento_caixa: "Fechamento de caixa",
    reabertura_caixa: "Reabertura de caixa",
    criacao_cliente: "Cliente criada",
    edicao_cliente: "Cliente editada",
    criacao_servico: "Serviço criado",
    edicao_servico: "Serviço editado"
  };

  return nomes[tipo] || tipo || "Operação";
}

async function montarResumoAuditoria(dados){

  if(!dados || Object.keys(dados).length === 0){
    return "<small>Sem detalhes adicionais.</small>";
  }

  let clienteNome = "";
  let profissionalNome = "";
  let servicoNome = "";

  if(dados.cliente_id){
    const resp = await supabaseClient
      .from("clientes")
      .select("nome")
      .eq("id", dados.cliente_id)
      .single();

    clienteNome = resp.data?.nome || "";
  }

  if(dados.profissional_id){
    const resp = await supabaseClient
      .from("profissionais")
      .select("nome")
      .eq("id", dados.profissional_id)
      .single();

    profissionalNome = resp.data?.nome || "";
  }

  if(dados.servico_id){
    const resp = await supabaseClient
      .from("servicos")
      .select("nome")
      .eq("id", dados.servico_id)
      .single();

    servicoNome = resp.data?.nome || "";
  }

  const linhas = [];

  if(clienteNome){
    linhas.push(`<p><strong>Cliente:</strong> ${clienteNome}</p>`);
  }

  if(profissionalNome){
    linhas.push(`<p><strong>Profissional:</strong> ${profissionalNome}</p>`);
  }

  if(servicoNome){
    linhas.push(`<p><strong>Serviço:</strong> ${servicoNome}</p>`);
  }

  if(dados.data){
    linhas.push(`<p><strong>Data:</strong> ${dados.data}</p>`);
  }

  if(dados.horario){
    linhas.push(`<p><strong>Horário:</strong> ${dados.horario}</p>`);
  }

  if(dados.valor){
    linhas.push(`<p><strong>Valor:</strong> ${dinheiro(dados.valor)}</p>`);
  }

  if(dados.total){
    linhas.push(`<p><strong>Total:</strong> ${dinheiro(dados.total)}</p>`);
  }

  return linhas.join("");
}
async function carregarProntuarios(){

  const area = document.getElementById("areaProntuarios");

  if(!area) return;

  area.innerHTML = "Carregando prontuários...";

  const modelosResp = await supabaseClient
    .from("anamnese_modelos")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const fichasResp = await supabaseClient
    .from("anamneses_clientes")
    .select(`
      *,
      clientes(nome, telefone),
      anamnese_modelos(nome)
    `)
    .order("criado_em", { ascending:false });

  const modelos = modelosResp.data || [];
let fichas = fichasResp.data || [];


if(pode("prontuarios_ver_proprios") && !pode("prontuarios_ver_todos")){

  const profissionalId = usuarioLogado?.profissional_id;

  const agendamentosResp = await supabaseClient
    .from("agendamentos")
    .select("cliente_id")
    .eq("profissional_id", profissionalId);

  const idsClientes = [
    ...new Set(
      (agendamentosResp.data || []).map(a => a.cliente_id)
    )
  ];

  fichas = fichas.filter(ficha =>
    idsClientes.includes(ficha.cliente_id)
  );
}


  const estado = window.estadoListaProntuarios ||= { aba:"fichas", busca:"", status:"" };
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const normalizar = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const opcoes = ["Em preenchimento","Finalizado","Assinado"];
  const idSeguro = id => /^\d+$/.test(String(id)) ? String(id) : "";
  if(modelosResp.error || fichasResp.error){area.textContent="Não foi possível carregar os prontuários.";return;}
  area.innerHTML = `    <style>
      #areaProntuarios .pr-lista{grid-column:1/-1;width:100%;min-width:0;background:#fff;border:1px solid #ece5e0;border-radius:16px;padding:clamp(14px,2vw,26px);box-sizing:border-box;color:#25201d}
      #areaProntuarios .pr-abas,#areaProntuarios .pr-filtros,#areaProntuarios .pr-acoes{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
      #areaProntuarios .pr-abas{padding-bottom:16px;border-bottom:1px solid #eee5df;margin-bottom:18px}
      #areaProntuarios .pr-btn,#areaProntuarios summary{background:#fff;color:#33281f;border:1px solid #e1d5cd;border-radius:9px;padding:9px 13px;font:inherit;line-height:1.2;cursor:pointer;white-space:nowrap}
      #areaProntuarios .pr-btn[aria-pressed=true],#areaProntuarios .pr-destaque{background:#a83e16;border-color:#a83e16;color:white}
      #areaProntuarios .pr-filtros{margin:14px 0} #areaProntuarios .pr-filtros input{flex:1 1 240px;min-width:0;width:auto} #areaProntuarios .pr-filtros select{width:auto}
      #areaProntuarios .pr-filtros input,#areaProntuarios .pr-filtros select{border:1px solid #e1d5cd;border-radius:9px;padding:10px;background:white;color:inherit;font:inherit}
      #areaProntuarios .pr-linha{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 0;border-top:1px solid #eee5df}
      #areaProntuarios .pr-linha strong{overflow-wrap:anywhere} #areaProntuarios .pr-meta{display:block;color:#6b5c53;margin:4px 0}
      #areaProntuarios .pr-menu{position:relative} #areaProntuarios .pr-menu div{position:absolute;right:0;top:100%;z-index:3;background:#fff;border:1px solid #e1d5cd;border-radius:10px;padding:6px;box-shadow:0 6px 22px #0002} #areaProntuarios .pr-menu button{display:block;width:100%;text-align:left} #areaProntuarios .pr-excluir{color:#9b241c}
      #areaProntuarios [hidden]{display:none!important}
    </style>
    <div class="pr-lista">
      <nav class="pr-abas" aria-label="Seções de prontuários">
        <button type="button" class="pr-btn" data-pr-aba="fichas">Fichas de clientes</button>
        <button type="button" class="pr-btn" data-pr-aba="modelos">Modelos de anamnese</button>
      </nav>
      <div data-pr-painel="fichas">
        <h3>Fichas de clientes</h3>
        <div class="pr-filtros">
          <input id="buscaProntuario" type="search" aria-label="Pesquisar por cliente ou modelo" placeholder="Pesquisar por cliente ou modelo…" value="${esc(estado.busca)}">
          <select id="filtroStatusProntuario" aria-label="Filtrar por status"><option value="">Todos os status</option>${opcoes.map(s => '<option>'+s+'</option>').join('')}</select>
        </div>
        <p id="contagemProntuario" class="pr-meta" aria-live="polite"></p>
        <div id="listaFichasProntuario"></div>
      </div>
      <div data-pr-painel="modelos" hidden>
        <h3>Modelos de anamnese</h3>
        ${modelos.filter(m=>idSeguro(m.id)).map(m=>`<div class="pr-linha"><strong>${esc(m.nome)}</strong><div class="pr-acoes"><button type="button" class="pr-btn" onclick="abrirModalModeloAnamnese(${idSeguro(m.id)})">Editar</button><button type="button" class="pr-btn" onclick="abrirPerguntasModeloAnamnese(${idSeguro(m.id)})">Perguntas</button></div></div>`).join("") || "<p>Nenhum modelo cadastrado.</p>"}
      </div>
    </div>
  `;
  const busca = area.querySelector("#buscaProntuario");
  const filtro = area.querySelector("#filtroStatusProntuario");
  filtro.value = estado.status;
  const render = () => {
    const termo=normalizar(busca.value);
    estado.busca=busca.value;
    estado.status=filtro.value;
    const lista=fichas.filter(f=>idSeguro(f.id) && (!filtro.value || (f.status || "Em preenchimento")===filtro.value) && (!termo || normalizar(f.clientes?.nome).includes(termo) || normalizar(f.anamnese_modelos?.nome).includes(termo)));
    area.querySelector("#contagemProntuario").textContent=lista.length===1 ? "1 ficha" : lista.length+" fichas";
    area.querySelector("#listaFichasProntuario").innerHTML=lista.map(f=>{
      const id=idSeguro(f.id);
      return `<div class="pr-linha"><div><strong>${esc(f.clientes?.nome || "Cliente")}</strong><small class="pr-meta">${esc(f.anamnese_modelos?.nome || "Modelo")}</small>${badgeStatusAnamnese(f.status)}</div><div class="pr-acoes"><button type="button" class="pr-btn pr-destaque" onclick="abrirFichaAnamnese(${id})">Abrir ficha</button><details class="pr-menu"><summary>Mais ações</summary><div><button type="button" class="pr-btn" onclick="alterarStatusFichaAnamnese(${id})">Alterar status</button><button type="button" class="pr-btn pr-excluir" onclick="excluirFichaAnamnese(${id})">Excluir ficha</button></div></details></div></div>`;
    }).join("") || "<p>Nenhuma ficha encontrada.</p>";
  };
  const trocar = aba => {
    estado.aba=aba;
    area.querySelectorAll("[data-pr-aba]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.prAba===aba)));
    area.querySelectorAll("[data-pr-painel]").forEach(p=>{p.hidden=p.dataset.prPainel!==aba;});
  };
  area.querySelectorAll("[data-pr-aba]").forEach(b=>{b.onclick=()=>trocar(b.dataset.prAba);});
  busca.addEventListener("input",render);
  filtro.addEventListener("change",render);
  trocar(estado.aba);
  render();
  const secao = area.closest("section") || area.parentElement;
  secao?.querySelectorAll('button[onclick="abrirModalAnamneseCliente()"]').forEach(b=>b.classList.add("principal"));
}
function abrirModalModeloAnamnese(){

  abrirModal(`
    <h2>Novo modelo de anamnese</h2>

    <label>Nome do modelo</label>
    <input
      id="modeloAnamneseNome"
      placeholder="Ex: Anamnese Capilar, Facial, Corporal"
    >

    <label>Descrição</label>
    <textarea
      id="modeloAnamneseDescricao"
      placeholder="Descreva quando este modelo será usado"
    ></textarea>

    <button class="principal" onclick="salvarModeloAnamnese()">
      Salvar modelo
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}
async function salvarModeloAnamnese(){

  const id = document.getElementById("modeloAnamneseId")?.value || "";
  const nome = document.getElementById("modeloAnamneseNome").value.trim();
  const descricao = document.getElementById("modeloAnamneseDescricao").value.trim();

  if(!nome){
    alert("Digite o nome do modelo.");
    return;
  }

  const dados = {
    unidade_id: unidadeAtualId,
    nome,
    descricao,
    ativo: true
  };

  let resposta;

  if(id){
    resposta = await supabaseClient
      .from("anamnese_modelos")
      .update(dados)
      .eq("id", id);
  }else{
    resposta = await supabaseClient
      .from("anamnese_modelos")
      .insert([dados]);
  }

  if(resposta.error){
    alert("Erro ao salvar modelo: " + resposta.error.message);
    return;
  }

  fecharModal();
  carregarProntuarios();

  alert("Modelo salvo com sucesso.");
}
async function abrirModalModeloAnamnese(id = null){

  let modelo = null;

  if(id){
    const resp = await supabaseClient
      .from("anamnese_modelos")
      .select("*")
      .eq("id", id)
      .single();

    modelo = resp.data;
  }

  abrirModal(`
    <h2>${id ? "Editar modelo" : "Novo modelo de anamnese"}</h2>

    <input id="modeloAnamneseId" type="hidden" value="${modelo?.id || ""}">

    <label>Nome do modelo</label>
    <input
      id="modeloAnamneseNome"
      value="${modelo?.nome || ""}"
      placeholder="Ex: Anamnese Capilar, Facial, Corporal"
    >

    <label>Descrição</label>
    <textarea
      id="modeloAnamneseDescricao"
      placeholder="Descreva quando este modelo será usado"
    >${modelo?.descricao || ""}</textarea>

    <button class="principal" onclick="salvarModeloAnamnese()">
      Salvar modelo
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}
async function carregarPerguntasAnamnese(){

  const lista =
    document.getElementById("listaPerguntasAnamnese");

  if(!lista) return;

  lista.innerHTML = "Carregando perguntas...";

  const { data, error } = await supabaseClient
    .from("anamnese_perguntas")
    .select("*")
    .eq("modelo_id", modeloAnamneseAtual)
    .eq("ativo", true)
    .order("ordem");

  if(error){
    lista.innerHTML = "<div class='card'>Erro ao carregar perguntas.</div>";
    return;
  }

  if(!data || data.length === 0){
    lista.innerHTML = "<div class='card'>Nenhuma pergunta cadastrada.</div>";
    return;
  }

  lista.innerHTML = data.map(pergunta => `
    <div class="card">
      <strong>${pergunta.pergunta}</strong>
      <p>Tipo: ${pergunta.tipo}</p>

      <div style="display:flex;gap:8px;margin-top:10px;">
        <button onclick="abrirModalPerguntaAnamnese(${pergunta.id})">
          Editar
        </button>

        <button onclick="desativarPerguntaAnamnese(${pergunta.id})">
          Remover
        </button>
      </div>
    </div>
  `).join("");
}
function opcoesMarcaveisAnamnese(valor){
  return Array.isArray(valor) ? valor.filter(v=>typeof v==="string" && v.trim()) : [];
}
async function abrirModalPerguntaAnamnese(id = null){

  let perguntaAtual = null;

  if(id){
    const resp = await supabaseClient
      .from("anamnese_perguntas")
      .select("*")
      .eq("id", id)
      .single();

    perguntaAtual = resp.data;
  }

  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  abrirModal(`
    <h2>${id ? "Editar pergunta" : "Nova pergunta"}</h2>

    <input id="perguntaAnamneseId" type="hidden" value="${perguntaAtual?.id || ""}">

    <label>Pergunta</label>
    <input
      id="perguntaAnamneseTexto"
      value="${esc(perguntaAtual?.pergunta || "")}"
    >

    <label>Tipo</label>
    <select id="perguntaAnamneseTipo">
      <option value="texto" ${perguntaAtual?.tipo === "texto" ? "selected" : ""}>Texto</option>
      <option value="sim_nao" ${perguntaAtual?.tipo === "sim_nao" ? "selected" : ""}>Sim / Não</option>
      <option value="numero" ${perguntaAtual?.tipo === "numero" ? "selected" : ""}>Número</option>
      <option value="multipla_escolha" ${perguntaAtual?.tipo === "multipla_escolha" ? "selected" : ""}>Caixas de seleção</option>
    </select>
    <div id="camposOpcoesAnamnese" hidden>
      <label for="perguntaAnamneseOpcoes">Opções (uma por linha)</label>
      <textarea id="perguntaAnamneseOpcoes" rows="4" placeholder="Duplas&#10;Porosas&#10;Normais">${esc(opcoesMarcaveisAnamnese(perguntaAtual?.opcoes).join("\n"))}</textarea>
      <small>É possível marcar mais de uma opção.</small>
    </div>

    <button class="principal" onclick="salvarPerguntaAnamnese()">
      Salvar
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
  const tipoCampo = document.getElementById("perguntaAnamneseTipo");
  const opcoesCampo = document.getElementById("camposOpcoesAnamnese");
  const atualizar = () => { opcoesCampo.hidden = tipoCampo.value !== "multipla_escolha"; };
  tipoCampo.addEventListener("change", atualizar);
  atualizar();
}
async function salvarPerguntaAnamnese(){

  const id = document.getElementById("perguntaAnamneseId")?.value || "";
  const pergunta = document.getElementById("perguntaAnamneseTexto").value.trim();
  const tipo = document.getElementById("perguntaAnamneseTipo").value;

  if(!modeloAnamneseAtual){
    alert("Modelo de anamnese não selecionado.");
    return;
  }

  if(!pergunta){
    alert("Digite a pergunta.");
    return;
  }

  const opcoes = tipo === "multipla_escolha" ? [...new Set(document.getElementById("perguntaAnamneseOpcoes").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))] : null;
  if(opcoes && opcoes.length<2){alert("Digite pelo menos duas opções diferentes, uma por linha.");return;}
  const dados = {
    modelo_id: modeloAnamneseAtual,
    pergunta,
    tipo,
    opcoes,
    obrigatoria: false,
    ordem: 0,
    ativo: true
  };

  let resposta;

  if(id){
    resposta = await supabaseClient
      .from("anamnese_perguntas")
      .update(dados)
      .eq("id", id);
  }else{
    resposta = await supabaseClient
      .from("anamnese_perguntas")
      .insert([dados]);
  }

  if(resposta.error){
    alert("Erro ao salvar pergunta: " + resposta.error.message);
    return;
  }

  fecharModal();
  carregarPerguntasAnamnese();

  alert("Pergunta salva.");
}
async function desativarPerguntaAnamnese(id){

  const confirmar = confirm("Deseja remover esta pergunta do modelo?");

  if(!confirmar) return;

  const { error } = await supabaseClient
    .from("anamnese_perguntas")
    .update({
      ativo: false
    })
    .eq("id", id);

  if(error){
    alert("Erro ao remover pergunta: " + error.message);
    return;
  }

  carregarPerguntasAnamnese();
}
async function abrirModalAnamneseCliente(){

  if(!pode("prontuarios_criar")){
    alert("Você não tem permissão para criar prontuários.");
    return;
  }

  const [
    clientesResp,
    modelosResp
  ] = await Promise.all([

    supabaseClient
      .from("clientes")
      .select("id, nome, telefone")
      .eq("ativo", true)
      .order("nome"),

    supabaseClient
      .from("anamnese_modelos")
      .select("id, nome")
      .eq("ativo", true)
      .order("nome")

  ]);

  if(clientesResp.error){

    alert(
      "Erro ao carregar clientes: " +
      clientesResp.error.message
    );

    return;
  }

  if(modelosResp.error){

    alert(
      "Erro ao carregar modelos: " +
      modelosResp.error.message
    );

    return;
  }

  const clientes =
    clientesResp.data || [];

  const modelos =
    modelosResp.data || [];

  if(clientes.length === 0){

    alert(
      "Nenhuma cliente cadastrada."
    );

    return;
  }

  if(modelos.length === 0){

    alert(
      "Nenhum modelo de prontuário cadastrado."
    );

    return;
  }

  abrirModal(`
    <h2>Nova ficha</h2>

    <p>
      Selecione a cliente e o modelo de prontuário.
    </p>

    <label for="buscaClienteAnamnese">Cliente</label>
    <input id="buscaClienteAnamnese" type="search" placeholder="Busque por nome ou telefone" autocomplete="off" aria-controls="sugestoesClienteAnamnese" aria-describedby="ajudaClienteAnamnese">
    <small id="ajudaClienteAnamnese">Digite e selecione a cliente na lista.</small>
    <input id="anamneseCliente" type="hidden" value="">
    <div id="sugestoesClienteAnamnese" hidden style="max-height:180px;overflow:auto;border:1px solid #ddd;border-radius:8px;margin:6px 0 12px"></div>

    <label>Modelo de prontuário</label>

    <select id="anamneseModelo">

      <option value="">
        Selecione o modelo
      </option>

      ${modelos.map(modelo => `
        <option value="${modelo.id}">
          ${modelo.nome}
        </option>
      `).join("")}

    </select>

    <button
      class="principal"
      onclick="salvarAnamneseCliente()"
    >
      Criar ficha
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
  const busca = document.getElementById("buscaClienteAnamnese");
  const id = document.getElementById("anamneseCliente");
  const lista = document.getElementById("sugestoesClienteAnamnese");
  const ajuda = document.getElementById("ajudaClienteAnamnese");
  const normalizar = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const digitos = v => String(v ?? "").replace(/\D/g, "");
  const rotulo = c => c.nome + (c.telefone ? " — " + c.telefone : "");
  const escolher = cliente => {
    id.value = String(cliente.id);
    busca.value = rotulo(cliente);
    ajuda.textContent = "Cliente selecionada. Para trocar, edite o campo.";
    lista.hidden = true;
    document.getElementById("anamneseModelo")?.focus();
  };
  const mostrar = () => {
    if(id.value) return;
    const termo = normalizar(busca.value);
    const telefone = /^[0-9()+.\s-]+$/.test(termo) && digitos(termo);
    const resultados = termo ? clientes.filter(c => normalizar(c.nome).includes(termo) || (telefone && digitos(c.telefone).includes(telefone))).slice(0,20) : [];
    lista.replaceChildren();
    lista.hidden = !termo;
    ajuda.textContent = termo && !resultados.length ? "Nenhuma cliente encontrada." : "Digite e selecione a cliente na lista.";
    if(!resultados.length) lista.hidden = true;
    resultados.forEach(cliente => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = rotulo(cliente);
      btn.style.cssText = "display:block;width:100%;padding:9px 12px;text-align:left;background:#fff;border:0;border-bottom:1px solid #eee;color:#25201d;cursor:pointer";
      btn.onclick = () => escolher(cliente);
      lista.append(btn);
    });
  };
  busca.addEventListener("input", () => { id.value = ""; mostrar(); });
  busca.addEventListener("focus", mostrar);
  busca.addEventListener("keydown", e => {
    if(e.key === "Escape" && !lista.hidden){ e.stopPropagation(); lista.hidden=true; }
    if(e.key === "ArrowDown" && !lista.hidden){ e.preventDefault(); lista.querySelector("button")?.focus(); }
    if(e.key === "Enter" && !lista.hidden && lista.children.length===1){ e.preventDefault(); lista.firstElementChild.click(); }
  });
  lista.addEventListener("keydown", e => {
    const alvo = e.key === "ArrowDown" ? e.target.nextElementSibling : e.key === "ArrowUp" ? (e.target.previousElementSibling || busca) : e.key === "Escape" ? busca : null;
    if(alvo){ e.preventDefault(); e.stopPropagation(); alvo.focus(); if(e.key === "Escape") lista.hidden = true; }
  });
}
async function salvarAnamneseCliente(){

  const clienteId =
    document.getElementById("anamneseCliente").value;

  const modeloId =
    document.getElementById("anamneseModelo").value;

  if(!clienteId){
    alert("Selecione a cliente.");
    return;
  }

  if(!modeloId){
    alert("Selecione o modelo.");
    return;
  }

  const { error } = await supabaseClient
    .from("anamneses_clientes")
    .insert([{
      unidade_id: unidadeAtualId,
      cliente_id: Number(clienteId),
      modelo_id: Number(modeloId),
      status: "Em preenchimento"
    }]);

  if(error){
    alert("Erro ao criar ficha: " + error.message);
    return;
  }

  fecharModal();
  carregarProntuarios();

  alert("Ficha criada com sucesso.");
}
async function abrirFichaAnamnese(fichaId){

  const fichaResp = await supabaseClient
    .from("anamneses_clientes")
    .select(`
      *,
      clientes(nome, telefone),
      anamnese_modelos(nome)
    `)
    .eq("id", fichaId)
    .single();

  const ficha = fichaResp.data;

  if(!ficha){
    alert("Ficha não encontrada.");
    return;
  }

  const perguntasResp = await supabaseClient
    .from("anamnese_perguntas")
    .select("*")
    .eq("modelo_id", ficha.modelo_id)
    .eq("ativo", true)
    .order("ordem");

  const respostasResp = await supabaseClient
    .from("anamnese_respostas")
    .select("*")
    .eq("anamnese_cliente_id", fichaId);

  const perguntas = perguntasResp.data || [];
  const respostas = respostasResp.data || [];

  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  abrirModal(`
    <style>
      .ficha-anamnese-ui{display:grid;gap:18px;color:#2a211c}.ficha-anamnese-ui *{box-sizing:border-box}
      .ficha-anamnese-ui .fa-cab{padding:20px;border:1px solid #efded4;border-radius:15px;background:#fff6ef}
      .ficha-anamnese-ui .fa-eyebrow{color:#8a3d20;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
      .ficha-anamnese-ui h2{margin:5px 0 10px;line-height:1.2;overflow-wrap:anywhere}
      .ficha-anamnese-ui .fa-meta,.ficha-anamnese-ui .fa-botoes{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      .ficha-anamnese-ui .fa-meta{justify-content:space-between}.ficha-anamnese-ui .fa-meta p,.ficha-anamnese-ui .fa-secao p{margin:0;line-height:1.45}
      .ficha-anamnese-ui .fa-secao{border:1px solid #eae2dc;border-radius:14px;padding:clamp(12px,3vw,20px);background:white}
      .ficha-anamnese-ui h3{margin:0 0 12px}.ficha-anamnese-ui label{display:block;margin:12px 0 6px;font-weight:600;line-height:1.4}
      .ficha-anamnese-ui .fa-pergunta+.fa-pergunta{margin-top:14px;padding-top:6px;border-top:1px solid #f0e8e2}
      .ficha-anamnese-ui input:not([type=hidden]),.ficha-anamnese-ui select,.ficha-anamnese-ui textarea{display:block;width:100%;padding:10px 12px;border:1px solid #d8ccc4;border-radius:9px;background:#fff;color:#2a211c;font:inherit}
      .ficha-anamnese-ui textarea{min-height:70px;resize:vertical}.ficha-anamnese-ui canvas{display:block}
      .ficha-anamnese-ui .fa-botoes{justify-content:flex-end}.ficha-anamnese-ui .fa-secundario{font:inherit;border:1px solid #d8ccc4;border-radius:9px;padding:8px 12px;background:#fff;color:#33281f;cursor:pointer}
    </style>
    <div class="ficha-anamnese-ui">
    <header class="fa-cab"><span class="fa-eyebrow">Prontuário da cliente</span>
    <h2>${esc(ficha.anamnese_modelos?.nome || "Prontuário")}</h2>

    <div class="fa-meta"><p><strong>Cliente:</strong> ${esc(ficha.clientes?.nome || "—")}</p>${badgeStatusAnamnese(ficha.status)}</div></header>

    <input id="fichaAnamneseId" type="hidden" value="${ficha.id}">

    <section class="fa-secao"><h3>Respostas da ficha</h3>
    ${perguntas.map(pergunta=>{

      const respostaAtual =
        respostas.find(r => String(r.pergunta_id) === String(pergunta.id))?.resposta || "";

      const opcoes = opcoesMarcaveisAnamnese(pergunta.opcoes);
      if(pergunta.tipo === "multipla_escolha" && opcoes.length){
        let marcadas = [];
        let respostaAnterior = "";
        try { const dados = JSON.parse(respostaAtual); if(Array.isArray(dados)) marcadas=dados.filter(v=>typeof v==="string"); else respostaAnterior=respostaAtual; }
        catch { respostaAnterior=respostaAtual; }
        const antigas = marcadas.filter(v=>!opcoes.includes(v));
        if(antigas.length) respostaAnterior=antigas.join(", ");
        return `<fieldset style="border:0;margin:0;padding:0;min-width:0" onchange="atualizarMarcacoesAnamnese(this)">
          <legend style="font-weight:600;padding:0;margin:12px 0 6px">${esc(pergunta.pergunta)}</legend>
          <input type="hidden" class="resposta-anamnese" data-pergunta-id="${esc(pergunta.id)}" value="${esc(respostaAtual)}">
          ${opcoes.map(opcao=>`<label style="display:flex;align-items:center;gap:8px;margin:6px 0;font-weight:400"><input type="checkbox" value="${esc(opcao)}" ${marcadas.includes(opcao) ? "checked" : ""} style="width:auto;margin:0;accent-color:#a83e16">${esc(opcao)}</label>`).join("")}
          ${respostaAnterior ? `<small>Resposta anterior: ${esc(respostaAnterior)}</small>` : ""}
        </fieldset>`;
      }

      if(pergunta.tipo === "sim_nao"){
        return `
          <label for="respostaFicha-${esc(pergunta.id)}">${esc(pergunta.pergunta)}</label>
          <select id="respostaFicha-${esc(pergunta.id)}" class="resposta-anamnese" data-pergunta-id="${esc(pergunta.id)}">
            <option value="">Selecione</option>
            <option value="Sim" ${respostaAtual === "Sim" ? "selected" : ""}>Sim</option>
            <option value="Não" ${respostaAtual === "Não" ? "selected" : ""}>Não</option>
          </select>
        `;
      }

      if(pergunta.tipo === "numero"){
        return `
          <label for="respostaFicha-${esc(pergunta.id)}">${esc(pergunta.pergunta)}</label>
          <input
            id="respostaFicha-${esc(pergunta.id)}" class="resposta-anamnese"
            data-pergunta-id="${esc(pergunta.id)}"
            type="number"
            value="${esc(respostaAtual)}"
          >
        `;
      }

      return `
        <label for="respostaFicha-${esc(pergunta.id)}">${esc(pergunta.pergunta)}</label>
        <textarea
          id="respostaFicha-${esc(pergunta.id)}" class="resposta-anamnese"
          data-pergunta-id="${esc(pergunta.id)}"
        >${esc(respostaAtual)}</textarea>
      `;
    }).map(html=>`<div class="fa-pergunta">${html}</div>`).join("") || "<p>Nenhuma pergunta cadastrada nesse modelo.</p>"}</section>

    <div class="fa-secao">
      <h3>Assinatura digital</h3>

      <p>
        Declaro que as informações preenchidas são verdadeiras e autorizo o uso
        dessas informações para avaliação e acompanhamento estético.
      </p>

      <label for="cpfAssinanteAnamnese">CPF da cliente</label>
      <input
        id="cpfAssinanteAnamnese"
        value="${esc(ficha.cpf_assinante || "")}"
        placeholder="CPF da cliente"
      >

      <label>Assinatura</label>

      ${
        ficha.assinatura_base64
          ? `
            <img
              src="${esc(ficha.assinatura_base64)}" alt="Assinatura registrada da cliente"
              style="width:100%;max-height:160px;object-fit:contain;border:1px solid #ddd;border-radius:10px;background:#fff;"
            >
            <p><small>Assinada em: ${ficha.assinado_em ? new Date(ficha.assinado_em).toLocaleString("pt-BR") : "-"}</small></p>
          `
          : `
            <canvas
              id="canvasAssinaturaAnamnese"
              width="500"
              height="180"
              style="width:100%;height:180px;border:1px solid #ddd;border-radius:10px;background:#fff;touch-action:none;"
            ></canvas>

            <div style="display:flex;gap:8px;margin-top:10px;">
              <button type="button" class="fa-secundario" onclick="limparAssinaturaAnamnese()">
                Limpar assinatura
              </button>
            </div>
          `
      }
    </div>

    <footer class="fa-botoes">
    <button type="button" id="salvarFichaAnamneseBtn" class="principal" onclick="salvarRespostasAnamnese()">
      Salvar ficha
    </button>

    <button type="button" class="fa-secundario" onclick="fecharModal()">
      Fechar
    </button>
    </footer></div>
  `);

  if(!ficha.assinatura_base64){
    iniciarCanvasAssinaturaAnamnese();
  }
}
function atualizarMarcacoesAnamnese(grupo){
  const resposta=grupo.querySelector(".resposta-anamnese");
  resposta.value=JSON.stringify(Array.from(grupo.querySelectorAll('input[type="checkbox"]:checked'),c=>c.value));
}
async function salvarRespostasAnamnese(){
  const campoFicha = document.getElementById("fichaAnamneseId");
  const botao = document.getElementById("salvarFichaAnamneseBtn");
  const fichaId = campoFicha?.value;
  if(!fichaId || !botao || botao.disabled) return;
  const canvas = document.getElementById("canvasAssinaturaAnamnese");
  const cpf = document.getElementById("cpfAssinanteAnamnese")?.value.trim() || "";
  const respostas = Array.from(document.querySelectorAll(".resposta-anamnese"), campo => ({perguntaId:Number(campo.dataset.perguntaId),resposta:campo.value || ""}));
  botao.disabled = true;
  botao.textContent = "Salvando…";
  try {
    let assinatura = null;
    if(canvas){
      const pixels=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
      if(pixels.some((valor,pos)=>pos%4===3 && valor>0)) assinatura=canvas.toDataURL("image/png");
    }
    for(const {perguntaId,resposta} of respostas){
      const existente = await supabaseClient.from("anamnese_respostas").select("id").eq("anamnese_cliente_id",fichaId).eq("pergunta_id",perguntaId).maybeSingle();
      if(existente.error) throw existente.error;
      const gravacao = existente.data
        ? await supabaseClient.from("anamnese_respostas").update({resposta}).eq("id",existente.data.id)
        : await supabaseClient.from("anamnese_respostas").insert([{anamnese_cliente_id:Number(fichaId),pergunta_id:perguntaId,resposta}]);
      if(gravacao.error) throw gravacao.error;
    }
    if(assinatura){
      const {error}=await supabaseClient.from("anamneses_clientes").update({
        cpf_assinante:cpf, assinatura_base64:assinatura, status:"Assinado",
        usuario_responsavel:usuarioLogado?.nome || usuarioLogado?.usuario || "Sistema",
        assinado_em:new Date().toISOString()
      }).eq("id",fichaId);
      if(error) throw error;
    }
    if(campoFicha.isConnected) fecharModal();
    carregarProntuarios();
    alert(assinatura ? "Ficha e assinatura salvas." : "Ficha salva.");
  } catch(erro){
    alert("Não foi possível concluir o salvamento da ficha. Confira os dados e tente novamente: " + (erro.message || "erro ao salvar"));
  } finally {
    botao.disabled = false;
    botao.textContent = "Salvar ficha";
  }
}
async function abrirPerguntasModeloAnamnese(modeloId){

  modeloAnamneseAtual = modeloId;

  document.querySelectorAll(".tela").forEach((tela)=>{
    tela.classList.remove("ativa");
  });

  document
    .getElementById("tela-perguntas-anamnese")
    .classList.add("ativa");

  carregarPerguntasAnamnese();
}
function badgeStatusAnamnese(status){

  if(status === "Assinado"){
    return `<span class="badge-status verde">Assinado</span>`;
  }

  if(status === "Finalizado"){
    return `<span class="badge-status azul">Finalizado</span>`;
  }

  return `<span class="badge-status amarelo">Em preenchimento</span>`;
}
async function alterarStatusFichaAnamnese(fichaId){

  const novoStatus = prompt(
    "Digite o novo status:\n\n1 - Em preenchimento\n2 - Finalizado\n3 - Assinado"
  );

  let status = "";

  if(novoStatus === "1") status = "Em preenchimento";
  if(novoStatus === "2") status = "Finalizado";
  if(novoStatus === "3") status = "Assinado";

  if(!status){
    alert("Status inválido.");
    return;
  }

  const { error } = await supabaseClient
    .from("anamneses_clientes")
    .update({ status })
    .eq("id", fichaId);

  if(error){
    alert("Erro ao alterar status: " + error.message);
    return;
  }

  carregarProntuarios();
}
async function excluirFichaAnamnese(fichaId){

  const confirmar = confirm(
    "Deseja excluir esta ficha? As respostas vinculadas também serão removidas."
  );

  if(!confirmar) return;

  await supabaseClient
    .from("anamnese_respostas")
    .delete()
    .eq("anamnese_cliente_id", fichaId);

  const { error } = await supabaseClient
    .from("anamneses_clientes")
    .delete()
    .eq("id", fichaId);

  if(error){
    alert("Erro ao excluir ficha: " + error.message);
    return;
  }

  carregarProntuarios();
}
let assinaturaAnamneseDesenhando = false;

function iniciarCanvasAssinaturaAnamnese(){

  const canvas = document.getElementById("canvasAssinaturaAnamnese");

  if(!canvas) return;

  const ctx = canvas.getContext("2d");

  ctx.lineWidth = 2;
  ctx.lineCap = "round";

  function posicao(evento){

    const rect = canvas.getBoundingClientRect();

    const toque = evento.touches ? evento.touches[0] : evento;

    return {
      x: (toque.clientX - rect.left) * (canvas.width / rect.width),
      y: (toque.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function iniciar(evento){
    assinaturaAnamneseDesenhando = true;
    const p = posicao(evento);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    evento.preventDefault();
  }

  function desenhar(evento){

    if(!assinaturaAnamneseDesenhando) return;

    const p = posicao(evento);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    evento.preventDefault();
  }

  function parar(){
    assinaturaAnamneseDesenhando = false;
  }

  canvas.addEventListener("mousedown", iniciar);
  canvas.addEventListener("mousemove", desenhar);
  canvas.addEventListener("mouseup", parar);
  canvas.addEventListener("mouseleave", parar);

  canvas.addEventListener("touchstart", iniciar);
  canvas.addEventListener("touchmove", desenhar);
  canvas.addEventListener("touchend", parar);
}
function limparAssinaturaAnamnese(){

  const canvas = document.getElementById("canvasAssinaturaAnamnese");

  if(!canvas) return;

  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
async function editarUsuarioSistema(usuarioId){

  if(!pode("gestores_editar_usuario")){
    alert("Você não tem permissão para editar usuários.");
    return;
  }

  const usuarioResp = await supabaseClient
    .from("usuarios_sistema")
    .select("*")
    .eq("id", usuarioId)
    .single();

  const profissionaisResp = await supabaseClient
    .from("profissionais")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  const perfisResp = await supabaseClient
    .from("perfis_acesso")
    .select("*")
    .order("nome");

  const usuario = usuarioResp.data;
  const profissionais = profissionaisResp.data || [];
  const perfis = perfisResp.data || [];

  abrirModal(`
    <h2>Editar usuário</h2>

    <input id="usuarioSistemaId" type="hidden" value="${usuario.id}">

    <label>Nome</label>
    <input id="usuarioSistemaNome" value="${usuario.nome || ""}">

    <label>Login</label>
    <input id="usuarioSistemaLogin" value="${usuario.usuario || ""}">

    <label>Senha</label>
    <input id="usuarioSistemaSenha" value="${usuario.senha || ""}">


   <label>Perfil</label>

<select id="usuarioPerfilId">

  ${perfis.map(p=>`
    <option
      value="${p.id}"
      ${String(usuario.perfil_acesso_id || "") === String(p.id) ? "selected" : ""}
    >
      ${p.nome}
    </option>
  `).join("")}

</select>
    <label>Profissional vinculado</label>
    <select id="usuarioProfissionalId">
      <option value="">Não vinculado</option>

      ${profissionais.map(p=>`
        <option
          value="${p.id}"
          ${String(usuario.profissional_id || "") === String(p.id) ? "selected" : ""}
        >
          ${p.nome}
        </option>
      `).join("")}
    </select>

    <button class="principal" onclick="salvarUsuarioSistema()">
      Salvar usuário
    </button>

    <button onclick="fecharModal()">Cancelar</button>
  `);
}
async function salvarUsuarioSistema(){

  const id = document.getElementById("usuarioSistemaId").value;

  const profissionalId =
    document.getElementById("usuarioProfissionalId").value;
  const perfilId =
  document.getElementById("usuarioPerfilId").value;

 const dados = {
  nome: document.getElementById("usuarioSistemaNome").value.trim(),
  usuario: document.getElementById("usuarioSistemaLogin").value.trim(),
  senha: document.getElementById("usuarioSistemaSenha").value.trim(),

  perfil_acesso_id: perfilId ? Number(perfilId) : null,

  profissional_id: profissionalId ? Number(profissionalId) : null
};

  if(!dados.nome || !dados.usuario || !dados.senha){
    alert("Preencha nome, login e senha.");
    return;
  }

  const { error } = await supabaseClient
    .from("usuarios_sistema")
    .update(dados)
    .eq("id", id);

  if(error){
    alert("Erro ao salvar usuário: " + error.message);
    return;
  }

  fecharModal();
  carregarGestores();

  alert("Usuário salvo com sucesso.");
}
async function carregarUsuariosSistemaV2(){

  const area = document.getElementById("areaGestores");

  const usuariosResp = await supabaseClient
    .from("usuarios_sistema")
    .select(`
      *,
      profissionais(nome),
      perfis_acesso(nome)
    `)
    .order("nome");

  const usuarios = usuariosResp.data || [];

  area.innerHTML = `

    <div class="card">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
      ">

        <h2>Usuários do sistema</h2>

        <button
          class="principal"
          onclick="abrirModalNovoUsuarioV2()"
        >
          Novo usuário
        </button>

      </div>

      <br>

      ${usuarios.map(usuario => `

        <div class="caixa-linha">

          <span>

            <strong>${usuario.nome}</strong><br>

            <small>
              Login: ${usuario.usuario}
            </small><br>

            <small>
              Perfil:
              ${usuario.perfis_acesso?.nome || "Sem perfil"}
            </small><br>

            <small>
              Profissional:
              ${usuario.profissionais?.nome || "Não vinculado"}
            </small>

          </span>

          <button
            onclick="editarUsuarioSistema(${usuario.id})"
          >
            Editar
          </button>

        </div>

      `).join("")}

      <br>

      <button onclick="carregarGestores()">
        Voltar
      </button>

    </div>
  `;
}
async function carregarPerfisSistemaV2(){

  const area = document.getElementById("areaGestores");

  const perfisResp = await supabaseClient
    .from("perfis_acesso")
    .select("*")
    .order("nome");

  const perfis = perfisResp.data || [];

  area.innerHTML = `

    <div class="card">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
      ">

        <h2>Perfis do sistema</h2>

        <button
          class="principal"
          onclick="abrirModalNovoPerfil()"
        >
          Novo perfil
        </button>

      </div>

      <br>

      ${perfis.map(perfil => `

        <div class="caixa-linha">

          <span>
            <strong>${perfil.nome}</strong>
          </span>

          <button
            onclick="editarPerfilSistema(${perfil.id})"
          >
            Editar
          </button>

        </div>

      `).join("")}

      <br>

      <button onclick="carregarGestores()">
        Voltar
      </button>

    </div>
  `;
}
   
async function abrirModalNovoUsuarioV2(){

  if(!pode("gestores_criar_usuario")){
    alert("Você não tem permissão para criar usuários.");
    return;
  }

  const profissionaisResp = await supabaseClient
    .from("profissionais")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome");

  const perfisResp = await supabaseClient
    .from("perfis_acesso")
    .select("id, nome")
    .order("nome");

  if(profissionaisResp.error){
    console.error(profissionaisResp.error);
    alert("Erro ao carregar profissionais.");
    return;
  }

  if(perfisResp.error){
    console.error(perfisResp.error);
    alert("Erro ao carregar perfis.");
    return;
  }

  const profissionais = profissionaisResp.data || [];
  const perfis = perfisResp.data || [];

  abrirModal(`

    <h2>Novo usuário</h2>

    <p style="color:#777; margin-top:-8px;">
      Crie o acesso e vincule às permissões desejadas.
    </p>

    <label>Nome</label>
    <input
      id="usuarioSistemaNome"
      placeholder="Ex.: Ana"
    >

    <label>Login</label>
    <input
      id="usuarioSistemaLogin"
      placeholder="Ex.: ana"
      autocomplete="off"
    >

    <label>Senha</label>
    <input
      id="usuarioSistemaSenha"
      type="password"
      placeholder="Crie uma senha"
      autocomplete="new-password"
    >

    <label>Perfil de acesso</label>
    <select id="usuarioPerfilId">

      <option value="">
        Selecione
      </option>

      ${perfis.map(perfil => `
        <option value="${perfil.id}">
          ${perfil.nome}
        </option>
      `).join("")}

    </select>

    <label>Profissional vinculado</label>
    <select id="usuarioProfissionalId">

      <option value="">
        Nenhum
      </option>

      ${profissionais.map(profissional => `
        <option value="${profissional.id}">
          ${profissional.nome}
        </option>
      `).join("")}

    </select>

    <div style="
      display:flex;
      justify-content:flex-end;
      gap:10px;
      margin-top:24px;
    ">

      <button
        type="button"
        onclick="fecharModal()"
      >
        Cancelar
      </button>

      <button
        type="button"
        class="principal"
        onclick="salvarNovoUsuarioV2()"
      >
        Criar usuário
      </button>

    </div>

  `);
}
async function abrirModalNovoPerfil(){

  abrirModal(`

    <h2>Novo perfil</h2>

    <label>Nome perfil</label>

    <input id="novoPerfilNome">

    <button class="principal"
      onclick="salvarNovoPerfil()">
      Salvar
    </button>

  `);

}
async function salvarNovoPerfil(){

  const nome =
    document.getElementById("novoPerfilNome").value.trim();

  if(!nome){
    alert("Digite o nome.");
    return;
  }

  await supabaseClient
    .from("perfis_acesso")
    .insert({
      nome
    });

  fecharModal();

  carregarPerfisSistemaV2();

}
async function salvarNovoUsuarioV2(){

  if(!pode("gestores_criar_usuario")){
    alert("Você não tem permissão para criar usuários.");
    return;
  }

  const nome =
    document.getElementById("usuarioSistemaNome")
      ?.value.trim();

  const usuario =
    document.getElementById("usuarioSistemaLogin")
      ?.value.trim()
      .toLowerCase();

  const senha =
    document.getElementById("usuarioSistemaSenha")
      ?.value.trim();

  const perfilId =
    document.getElementById("usuarioPerfilId")
      ?.value;

  const profissionalId =
    document.getElementById("usuarioProfissionalId")
      ?.value;

  if(!nome){
    alert("Informe o nome.");
    return;
  }

  if(!usuario){
    alert("Informe o login.");
    return;
  }

  if(!senha){
    alert("Informe a senha.");
    return;
  }

  if(!perfilId){
    alert("Selecione o perfil.");
    return;
  }

  // Confere se o login já existe
  const { data: usuarioExistente, error: erroConsulta } =
    await supabaseClient
      .from("usuarios_sistema")
      .select("id")
      .eq("usuario", usuario)
      .maybeSingle();

  if(erroConsulta){
    console.error(erroConsulta);
    alert("Erro ao verificar o login.");
    return;
  }

  if(usuarioExistente){
    alert("Este login já está sendo utilizado.");
    return;
  }

  const { data: novoUsuario, error } =
    await supabaseClient
      .from("usuarios_sistema")
      .insert([{
        nome: nome,
        usuario: usuario,
        senha: senha,
        perfil_acesso_id: Number(perfilId),
        profissional_id:
          profissionalId
            ? Number(profissionalId)
            : null,
        ativo: true
      }])
      .select()
      .single();

  if(error){
    console.error(
      "Erro ao criar usuário:",
      error
    );

    alert(
      "Erro ao criar usuário: " +
      error.message
    );

    return;
  }

  await registrarHistoricoOperacao(
    "criacao_usuario",
    String(novoUsuario.id),
    "Usuário do sistema criado",
    {
      usuario_id: novoUsuario.id,
      nome: nome,
      login: usuario,
      perfil_acesso_id: Number(perfilId),
      profissional_id:
        profissionalId
          ? Number(profissionalId)
          : null
    }
  );

  fecharModal();

  await carregarUsuariosSistemaV2();

  alert("Usuário criado com sucesso.");
}
async function abrirModalNovoPerfil(){

  abrirModal(`

    <h2>Novo perfil</h2>

    <label>Nome perfil</label>

    <input id="novoPerfilNome">

    <button class="principal"
      onclick="salvarNovoPerfil()">
      Salvar
    </button>

  `);

}
async function salvarNovoPerfil(){

  const nome =
    document.getElementById("novoPerfilNome").value.trim();

  if(!nome){
    alert("Digite o nome.");
    return;
  }

  await supabaseClient
    .from("perfis_acesso")
    .insert({
      nome
    });

  fecharModal();

  carregarPerfisSistemaV2();

}
async function editarPerfilSistema(perfilId){

  const perfilResp = await supabaseClient
    .from("perfis_acesso")
    .select("*")
    .eq("id", perfilId)
    .single();

  const perfil = perfilResp.data;

 const grupos = [

{
  titulo:"DASHBOARD",
  itens:[
    ["dashboard_visualizar","Visualizar dashboard"],
    ["dashboard_financeiro","Visualizar financeiro"],
    ["dashboard_metas","Visualizar metas"],
    ["dashboard_ranking","Visualizar ranking"]
  ]
},

{
  titulo:"AGENDA",
  itens:[
    ["agenda_visualizar","Visualizar módulo agenda"],

    ["agenda_ver_propria","Ver apenas própria agenda"],
    ["agenda_ver_todos","Ver agenda de todos"],

    ["agenda_criar","Criar agendamento"],
    ["agenda_editar","Editar agendamento"],
    ["agenda_cancelar","Cancelar agendamento"],
    ["agenda_recorrencia","Criar recorrência"],
    ["agenda_bloqueio","Criar bloqueios"],
    ["agenda_faturar","Faturar atendimento"]
  ]
},

{
  titulo:"CLIENTES",
  itens:[
    ["clientes_visualizar","Visualizar módulo clientes"],

    ["clientes_ver_proprios","Ver apenas meus clientes"],
    ["clientes_ver_todos","Ver todos clientes"],

    ["clientes_criar","Criar cliente"],
    ["clientes_editar","Editar cliente"],
    ["clientes_excluir","Excluir cliente"],
    ["clientes_vip","Marcar VIP"],
    ["clientes_observacoes","Ver observações internas"],
    ["clientes_historico","Ver histórico completo"]
  ]
},

{
  titulo:"PROFISSIONAIS",
  itens:[
    ["profissionais_visualizar","Visualizar profissionais"],
    ["profissionais_criar","Criar profissional"],
    ["profissionais_editar","Editar profissional"],
    ["profissionais_excluir","Excluir profissional"],
    ["profissionais_comissao","Alterar comissão profissional"]
  ]
},

{
  titulo:"SERVIÇOS",
  itens:[
    ["servicos_visualizar","Visualizar serviços"],
    ["servicos_criar","Criar serviço"],
    ["servicos_editar","Editar serviço"],
    ["servicos_excluir","Excluir serviço"],
    ["servicos_valor","Alterar valor"],
    ["servicos_comissao","Alterar comissão"]
  ]
},

{
  titulo:"PRONTUÁRIOS",
  itens:[
    ["prontuarios_visualizar","Visualizar prontuários"],

    ["prontuarios_ver_proprios","Ver apenas meus prontuários"],
    ["prontuarios_ver_todos","Ver todos prontuários"],

    ["prontuarios_criar","Criar ficha"],
    ["prontuarios_editar","Editar respostas"],
    ["prontuarios_modelos","Criar modelos"],
    ["prontuarios_perguntas","Criar perguntas"],
    ["prontuarios_assinatura","Assinatura digital"],
    ["prontuarios_excluir","Excluir ficha"]
  ]
},

{
  titulo:"PACOTES",
  itens:[
    ["pacotes_visualizar","Visualizar pacotes"],
    ["pacotes_criar","Criar pacote"],
    ["pacotes_editar","Editar pacote"],
    ["pacotes_vender","Vender pacote"],
    ["pacotes_consumir","Consumir saldo"],
   ["pacotes_cancelar","Cancelar pacote"],
["pacotes_comissao","Definir comissão pela venda"]
  ]
},

  {
  titulo:"CONFIRMAÇÕES",
  itens:[
    ["confirmacoes_visualizar","Visualizar confirmações"],
    ["confirmacoes_enviar","Enviar confirmação"],
    ["confirmacoes_cancelar","Cancelar horários"],
    ["confirmacoes_envio_massa","Enviar confirmações em massa"]
  ]
},

{
  titulo:"RETORNOS DE CLIENTES",
  itens:[
    ["retornos_visualizar","Visualizar retornos próximos"],
    ["retornos_contatos_realizados","Visualizar contatos realizados"],
    ["retornos_marcar_contato","Marcar contato como realizado"]
  ]
},

{
  titulo:"PRODUTOS",
  itens:[
    ["produtos_visualizar","Visualizar produtos"],
    ["produtos_criar","Cadastrar produto"],
    ["produtos_editar","Editar produto"],
    ["produtos_status","Ativar ou desativar produto"],
    ["produtos_estoque","Movimentar estoque"],
    ["produtos_vender","Vender produto"],
    ["produtos_comissao","Definir comissão da venda"]
  ]
},

{
  titulo:"FINANCEIRO DOS PROFISSIONAIS",
  itens:[
    ["financeiro_profissionais_visualizar","Visualizar módulo"],
    ["financeiro_profissionais_resumo","Visualizar resumo"],
    ["financeiro_profissionais_conferir","Conferir pagamento"],
    ["financeiro_profissionais_pagar","Pagar comissão"],
    ["financeiro_profissionais_fechamentos","Visualizar fechamentos"],
    ["financeiro_profissionais_vales","Visualizar e lançar vales"],
    ["financeiro_profissionais_extrato","Visualizar extrato"]
  ]
},

{
  titulo:"FINANCEIRO DE CLIENTES",
  itens:[
    ["financeiro_clientes_visualizar","Visualizar financeiro de clientes"],
    ["financeiro_clientes_creditos","Visualizar e lançar créditos"],
    ["financeiro_clientes_pendencias","Visualizar pendências"],
    ["financeiro_clientes_receber","Receber pendências"],
    ["financeiro_clientes_cancelar","Cancelar pendências"]
  ]
},

{
  titulo:"COMANDAS",
  itens:[
    ["comandas_visualizar","Visualizar comandas"],
    ["comandas_criar","Criar comanda"],
    ["comandas_editar","Editar comanda"],
    ["comandas_faturar","Faturar cliente"],
    ["comandas_cancelar","Cancelar faturamento"],
    ["comandas_desconto","Aplicar desconto"]
  ]
},

{
  titulo:"CAIXA",
  itens:[
    ["caixa_visualizar","Visualizar caixa"],
    ["caixa_abrir","Abrir caixa"],
    ["caixa_fechar","Fechar caixa"],
    ["caixa_sangria","Sangria"],
    ["caixa_reforco","Reforço"],
["caixa_reabrir","Reabrir caixa"]
  ]
},

{
  titulo:"RELATÓRIOS",
  itens:[
    [
      "relatorios_visualizar",
      "Visualizar módulo de relatórios"
    ],
    [
      "relatorios_panorama",
      "Visualizar panorama geral"
    ]
  ]
},

{
  titulo:"CONFIGURAÇÕES",
  itens:[
    [
      "configuracoes_visualizar",
      "Visualizar configurações"
    ],
    [
      "configuracoes_editar",
      "Editar configurações"
    ]
  ]
},

{
  titulo:"GESTORES",
  itens:[
    ["gestores_visualizar","Visualizar gestores"],
    ["gestores_criar_usuario","Criar usuário"],
    ["gestores_editar_usuario","Editar usuário"],
    ["gestores_criar_perfil","Criar perfil"],
    ["gestores_permissoes","Editar permissões"]
  ]
},

{
  titulo:"AUDITORIA",
  itens:[
    ["auditoria_visualizar","Visualizar auditoria"],
    ["auditoria_financeira","Auditoria financeira"]
  ]
}

];
  const permissoesResp = await supabaseClient
    .from("perfis_permissoes")
    .select("*")
    .eq("perfil_id", perfilId);

  const salvas = permissoesResp.data || [];

   abrirModal(`

    <div style="
      width:min(1000px, 90vw);
      max-height:82vh;
      display:flex;
      flex-direction:column;
    ">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        margin-bottom:18px;
      ">
        <div>
          <h2 style="margin:0;">${perfil.nome}</h2>

          <p style="
            margin:5px 0 0;
            color:#777;
            font-size:13px;
          ">
            Configure o que este perfil pode acessar e alterar.
          </p>
        </div>
      </div>

      <input
        id="perfilPermissaoId"
        type="hidden"
        value="${perfilId}"
      >

      <div style="
        overflow-y:auto;
        padding-right:8px;
        flex:1;
      ">

        ${grupos.map((grupo, indice) => `

          <div style="
            border:1px solid #e8e8e8;
            border-radius:12px;
            margin-bottom:10px;
            overflow:hidden;
            background:#fff;
          ">

            <div
              onclick="alternarGrupoPermissao(${indice})"
              style="
                padding:15px 18px;
                display:flex;
                justify-content:space-between;
                align-items:center;
                cursor:pointer;
                background:#fafafa;
                font-weight:600;
              "
            >
              <span>${grupo.titulo}</span>

              <span id="setaPermissao${indice}">
                ${indice === 0 ? "−" : "+"}
              </span>
            </div>

            <div
              id="grupoPermissao${indice}"
              style="
                display:${indice === 0 ? "grid" : "none"};
                grid-template-columns:
                  repeat(auto-fit,minmax(250px,1fr));
                gap:8px 20px;
                padding:16px 18px;
              "
            >

              ${grupo.itens.map(([chave,nome]) => `

                <label style="
                  display:flex;
                  align-items:center;
                  gap:10px;
                  padding:8px;
                  cursor:pointer;
                  border-radius:8px;
                ">

                  <input
                    type="checkbox"
                    class="checkPermissaoPerfil"
                    value="${chave}"
                    style="
                      width:18px;
                      height:18px;
                      margin:0;
                    "
                    ${
                      salvas.find(
                        p => p.permissao === chave
                      )?.permitido
                        ? "checked"
                        : ""
                    }
                  >

                  <span style="
                    font-size:14px;
                    line-height:1.3;
                  ">
                    ${nome}
                  </span>

                </label>

              `).join("")}

            </div>

          </div>

        `).join("")}

      </div>

      <div style="
        display:flex;
        justify-content:flex-end;
        gap:10px;
        padding-top:16px;
        margin-top:10px;
        border-top:1px solid #eee;
      ">

        <button
          onclick="fecharModal()"
        >
          Cancelar
        </button>

        <button
          class="principal"
          onclick="salvarPermissoesPerfilV2()"
        >
          Salvar permissões
        </button>

      </div>

    </div>

  `);
}
function alternarGrupoPermissao(indice){

  const grupo =
    document.getElementById(
      `grupoPermissao${indice}`
    );

  const seta =
    document.getElementById(
      `setaPermissao${indice}`
    );

  if(!grupo) return;

  const estaAberto =
    grupo.style.display !== "none";

  if(estaAberto){
    grupo.style.display = "none";

    if(seta){
      seta.innerText = "+";
    }

  }else{
    grupo.style.display = "grid";

    if(seta){
      seta.innerText = "−";
    }
  }
}
async function salvarPermissoesPerfilV2(){

  const perfilId =
    document.getElementById("perfilPermissaoId").value;

  const checks = Array.from(
    document.querySelectorAll(".checkPermissaoPerfil")
  );

  await supabaseClient
    .from("perfis_permissoes")
    .delete()
    .eq("perfil_id", perfilId);

  const dados = checks.map(check => ({
    perfil_id: Number(perfilId),
    permissao: check.value,
    permitido: check.checked
  }));

  await supabaseClient
    .from("perfis_permissoes")
    .insert(dados);

  alert("Permissões salvas.");

  fecharModal();

}
async function carregarPermissoesSistemaV2(){

  const area = document.getElementById("areaGestores");

  if(!area) return;

  const perfisResp = await supabaseClient
    .from("perfis_acesso")
    .select("*")
    .order("nome");

  const perfis = perfisResp.data || [];

  area.innerHTML = `

    <div class="card">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        margin-bottom:18px;
      ">
        <div>
          <h2>Permissões por perfil</h2>
          <p style="margin:4px 0;color:#777;">
            Configure o que cada perfil pode acessar no sistema.
          </p>
        </div>

        <button onclick="carregarGestores()">
          Voltar
        </button>
      </div>

      <div style="
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(240px,1fr));
        gap:16px;
      ">

        ${perfis.map(perfil=>`

          <div class="permissao-card">

            <h3>${perfil.nome}</h3>

            <p style="color:#777;font-size:14px;">
              Editar acessos laterais, ações e permissões deste perfil.
            </p>

            <button
              class="principal"
              onclick="editarPerfilSistema(${perfil.id})"
            >
              Configurar permissões
            </button>

          </div>

        `).join("")}

      </div>

    </div>

  `;
}
function aplicarPermissoesMenu(){
    /*
  ==========================================
  REMOVE O MÓDULO RELATÓRIOS
  ==========================================
  */

  instalarModuloFinanceiroProfissionais();
  const menuRelatorios =
  document.getElementById(
    "menu-relatorios"
  );

if(menuRelatorios){

  menuRelatorios.style.display =
    pode("relatorios_visualizar")
      ? ""
      : "none";

}

const menuFinanceiroProfissionais =
  document.getElementById(
    "menu-financeiro-profissionais"
  );

if(menuFinanceiroProfissionais){

  menuFinanceiroProfissionais.style.display =
    pode(
      "financeiro_profissionais_visualizar"
    )
      ? ""
      : "none";

}

const menuProdutos =
  document.getElementById(
    "menu-produtos"
  );

if(menuProdutos){

  menuProdutos.style.display =
    pode("produtos_visualizar")
      ? ""
      : "none";

}
  const botaoCadastrarProduto =
  document.getElementById(
    "botaoCadastrarProduto"
  );

if(botaoCadastrarProduto){

  botaoCadastrarProduto.style.display =
    pode("produtos_criar")
      ? ""
      : "none";

}

  if(!pode("dashboard_visualizar")){
    document.getElementById("menu-dashboard")?.remove();
  }

  if(!pode("agenda_visualizar")){
    document.getElementById("menu-agenda")?.remove();
  }

  if(!pode("clientes_visualizar")){
    document.getElementById("menu-clientes")?.remove();
  }

  if(!pode("profissionais_visualizar")){
    document.getElementById("menu-profissionais")?.remove();
  }

  if(!pode("servicos_visualizar")){
    document.getElementById("menu-servicos")?.remove();
  }

  if(!pode("prontuarios_visualizar")){
    document.getElementById("menu-prontuarios")?.remove();
  }

  if(!pode("pacotes_visualizar")){
    document.getElementById("menu-pacotes")?.remove();
  }

  if(!pode("comandas_visualizar")){
    document.getElementById("menu-comandas")?.remove();
  }



  if(!pode("configuracoes_visualizar")){
    document.getElementById("menu-configuracoes")?.remove();
  }

  if(!pode("gestores_visualizar")){
    document.getElementById("menu-gestores")?.remove();
  }

  if(!pode("caixa_visualizar")){
    document.getElementById("menu-caixa")?.remove();
  }

const menuComissoes =
  document.getElementById("menu-comissoes");

if(menuComissoes){
  menuComissoes.style.display = "none";
}
if(!pode("confirmacoes_visualizar")){
  const menuConfirmacoes =
    document.getElementById("menu-confirmacoes");

  if(menuConfirmacoes){
    menuConfirmacoes.style.display = "none";
  }
}
  if(!pode("auditoria_visualizar")){
    document.getElementById("menu-auditoria")?.remove();
  }

}
async function carregarPendenciasFinanceiras(){
if(
  !pode("financeiro_clientes_visualizar") ||
  !pode("financeiro_clientes_pendencias")
){
  return;
}
  const lista = document.getElementById("listaPendencias");
  if(!lista) return;

  const busca =
    document
      .getElementById("buscaPendenciaCliente")
      ?.value
      ?.toLowerCase()
      .trim() || "";

  lista.innerHTML = "Carregando...";

  const { data, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO")
    .order("data", { ascending: true });

  if(error){
    lista.innerHTML = "Erro ao carregar pendências.";
    return;
  }

  if(!data || data.length === 0){
    lista.innerHTML = `
      <div class="card">
        Nenhuma pendência financeira.
      </div>
    `;
    return;
  }

  const clientesIds = [
    ...new Set(
      data
        .map(p => p.cliente_id)
        .filter(Boolean)
    )
  ];

  const clientesResp = await supabaseClient
    .from("clientes")
    .select("id,nome")
    .in("id", clientesIds);

  const clientes = clientesResp.data || [];

  const pendencias = data
    .map(p => ({
      ...p,
      clienteNome:
        clientes.find(c =>
          String(c.id) === String(p.cliente_id)
        )?.nome || "Cliente não informado"
    }))
    .filter(p =>
      !busca ||
      p.clienteNome
        .toLowerCase()
        .includes(busca)
    );

  if(pendencias.length === 0){
    lista.innerHTML = `
      <div class="card">
        Nenhuma pendência encontrada.
      </div>
    `;
    return;
  }

  const porCliente = {};

  pendencias.forEach(p => {

    if(!porCliente[p.cliente_id]){
      porCliente[p.cliente_id] = {
        nome: p.clienteNome,
        total: 0,
        itens: []
      };
    }

    porCliente[p.cliente_id].total +=
      Number(p.valor || 0);

    porCliente[p.cliente_id].itens.push(p);
  });

  lista.innerHTML = "";

  Object.keys(porCliente).forEach(clienteId => {

    const grupo = porCliente[clienteId];

    lista.innerHTML += `
      <div class="card">

       <button
  type="button"
  onclick="
    abrirDetalhesPendenciasCliente(
      ${Number(clienteId)}
    )
  "
  style="
    border:none;
    background:none;
    padding:0;
    margin:0;
    color:#e85b28;
    font-size:18px;
    font-weight:700;
    text-align:left;
    text-decoration:underline;
    cursor:pointer;
  "
>
  ${financeiroEscaparHTML(grupo.nome)}
</button>

        <p>
          Total em aberto:
          <strong>${dinheiro(grupo.total)}</strong>
        </p>

        <p>
          Pendências:
          ${grupo.itens.length}
        </p>

        ${pode("financeiro_clientes_receber") ? `
  <button
    class="principal"
    onclick="abrirReceberPendenciasCliente(${clienteId})"
  >
    Receber
  </button>
` : ""}

       ${pode("financeiro_clientes_cancelar") ? `
  <button
    onclick="abrirCancelarPendenciasCliente(${clienteId})"
  >
    Cancelar pendência
  </button>
` : ""}

      </div>
    `;
  });
}
window.abrirReceberPendenciasCliente = async function(clienteId){
  if(!pode("financeiro_clientes_receber")){
  alert(
    "Você não tem permissão para receber pendências."
  );
  return;
}

  const { data: cliente, error: erroCliente } = await supabaseClient
    .from("clientes")
    .select("id, nome")
    .eq("id", clienteId)
    .single();

  if(erroCliente){
    console.error(erroCliente);
    alert("Erro ao localizar a cliente.");
    return;
  }

  const { data: pendencias, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO")
    .order("data", { ascending: true });

  if(error){
    console.error(error);
    alert("Erro ao carregar as pendências.");
    return;
  }

  if(!pendencias || pendencias.length === 0){
    alert("Esta cliente não possui pendências ativas.");
    carregarPendenciasFinanceiras();
    return;
  }

  const { data: formasPagamento, error: erroFormas } = await supabaseClient
    .from("formas_pagamento")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome");

  if(erroFormas){
    console.error(erroFormas);
    alert("Erro ao carregar as formas de pagamento.");
    return;
  }

  const total = pendencias.reduce(
    (soma, item) => soma + Number(item.valor || 0),
    0
  );

  abrirModal(`
    <h2>Receber pendência</h2>

    <p>
      <strong>Cliente:</strong>
      ${cliente?.nome || "Cliente"}
    </p>

    <p>
      <strong>Total em aberto:</strong>
      ${dinheiro(total)}
    </p>

    <label>Forma de pagamento</label>

    <select id="pendenciaFormaPagamento">
      <option value="">Selecione</option>

      ${(formasPagamento || []).map(forma => `
        <option value="${forma.id}">
          ${forma.nome}
        </option>
      `).join("")}
    </select>

    <label>Valor recebido</label>

    <input
      type="number"
      id="pendenciaValorPago"
      step="0.01"
      min="0.01"
      value="${total.toFixed(2)}"
    >

    <button
      type="button"
      class="principal"
      onclick="confirmarRecebimentoPendenciasCliente(${clienteId})"
    >
      Confirmar recebimento
    </button>

    <button type="button" onclick="fecharModal()">
      Voltar
    </button>
  `);
};
async function abrirCancelarPendenciasCliente(clienteId){if(!pode("financeiro_clientes_cancelar")){
  alert(
    "Você não tem permissão para cancelar pendências."
  );
  return;
}

  const { data: cliente } = await supabaseClient
    .from("clientes")
    .select("id, nome")
    .eq("id", clienteId)
    .single();

  const { data: pendencias, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO")
    .order("data", { ascending: true });

  if(error){
    alert("Erro ao carregar pendências.");
    return;
  }

  if(!pendencias || pendencias.length === 0){
    alert("Esta cliente não possui pendências ativas.");
    carregarPendenciasFinanceiras();
    return;
  }

  abrirModal(`
    <h2>Cancelar pendência</h2>

    <p>
      <strong>Cliente:</strong>
      ${cliente?.nome || "Cliente"}
    </p>

    <p>
      Escolha exatamente qual pendência deseja cancelar.
    </p>

    <hr>

    ${pendencias.map(p => `
      <div class="caixa-linha">

        <span>
          ${formatarDataComanda(p.data)}
          <br>
          <small>
            ${p.observacao || "Pendência financeira"}
          </small>
        </span>

        <div>
          <strong>
            ${dinheiro(p.valor)}
          </strong>

          <button
            onclick="confirmarCancelamentoPendencia(${p.id}, ${clienteId})"
          >
            Cancelar esta
          </button>
        </div>

      </div>
    `).join("")}

    <hr>

    <button onclick="fecharModal()">
      Voltar
    </button>
  `);
}
async function confirmarCancelamentoPendencia(
  lancamentoId,
  clienteId
){
if(!pode("financeiro_clientes_cancelar")){
  alert(
    "Você não tem permissão para cancelar pendências."
  );
  return;
}
  const confirmar = confirm(
    "Tem certeza que deseja cancelar esta pendência financeira?"
  );

  if(!confirmar) return;

  const senha = prompt(
    "Digite a senha de autorização para cancelar a pendência:"
  );

  if(senha === null) return;

  if(!senha.trim()){
    alert("Digite a senha.");
    return;
  }

  const { data, error } = await supabaseClient.rpc(
    "cancelar_pendencia_financeira",
    {
      p_lancamento_id: lancamentoId,
      p_senha: senha
    }
  );

  if(error){
    console.error(error);
    alert(
      "Erro ao cancelar pendência: " +
      error.message
    );
    return;
  }

  if(!data?.sucesso){
    alert(
      data?.mensagem ||
      "Não foi possível cancelar a pendência."
    );
    return;
  }

  await registrarHistoricoOperacao(
    "cancelamento_pendencia_financeira",
    String(lancamentoId),
    "Pendência financeira cancelada",
    {
      lancamento_id: lancamentoId,
      cliente_id: clienteId
    }
  );

  fecharModal();

  await carregarPendenciasFinanceiras();

  alert("Pendência financeira cancelada.");
}
window.abrirReceberPendenciasCliente = async function(clienteId){

  const { data: cliente, error: erroCliente } = await supabaseClient
    .from("clientes")
    .select("id, nome")
    .eq("id", clienteId)
    .single();

  if(erroCliente){
    console.error(erroCliente);
    alert("Erro ao localizar a cliente.");
    return;
  }

  const { data: pendencias, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO")
    .order("data", { ascending: true });

  if(error){
    console.error(error);
    alert("Erro ao carregar as pendências.");
    return;
  }

  if(!pendencias || pendencias.length === 0){
    alert("Esta cliente não possui pendências ativas.");
    return;
  }

  const { data: formasPagamento, error: erroFormas } = await supabaseClient
    .from("formas_pagamento")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome");

  if(erroFormas){
    console.error(erroFormas);
    alert("Erro ao carregar as formas de pagamento.");
    return;
  }

  const total = pendencias.reduce(
    (soma, item) => soma + Number(item.valor || 0),
    0
  );

  abrirModal(`
    <h2>Receber pendência</h2>

    <p>
      <strong>Cliente:</strong>
      ${cliente?.nome || "Cliente"}
    </p>

    <p>
      <strong>Total em aberto:</strong>
      ${dinheiro(total)}
    </p>

    <label>Forma de pagamento</label>

    <select id="pendenciaFormaPagamento">
      <option value="">Selecione</option>

      ${(formasPagamento || []).map(forma => `
        <option value="${forma.id}">
          ${forma.nome}
        </option>
      `).join("")}
    </select>

    <label>Valor recebido</label>

    <input
      type="number"
      id="pendenciaValorPago"
      step="0.01"
      min="0.01"
      value="${total.toFixed(2)}"
    >

    <button
      type="button"
      class="principal"
      onclick="confirmarRecebimentoPendenciasCliente(${clienteId})"
    >
      Confirmar recebimento
    </button>

    <button
      type="button"
      onclick="fecharModal()"
    >
      Voltar
    </button>
  `);
};
async function confirmarRecebimentoPendenciasCliente(clienteId){
  if(!pode("financeiro_clientes_receber")){
  alert(
    "Você não tem permissão para confirmar recebimentos."
  );
  return;
}

  const formaPagamentoId = Number(document.getElementById("pendenciaFormaPagamento").value);
  let valorPago = Number(document.getElementById("pendenciaValorPago").value || 0);

  if(!formaPagamentoId){
    alert("Selecione a forma de pagamento.");
    return;
  }

  if(valorPago <= 0){
    alert("Informe um valor válido.");
    return;
  }

  const { data: pendencias, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO")
    .order("data", { ascending:true });

  if(error || !pendencias || pendencias.length === 0){
    alert("Nenhuma pendência encontrada.");
    return;
  }

  const totalAberto = pendencias.reduce((soma, p)=> soma + Number(p.valor || 0), 0);

  if(valorPago > totalAberto){
    alert("O valor pago não pode ser maior que o total em aberto.");
    return;
  }

  await supabaseClient
    .from("financeiro_lancamentos")
    .insert([{
      unidade_id: unidadeAtualId,
      tipo: "RECEBIMENTO",
      origem: "PENDENCIA_CLIENTE",
      origem_id: null,
      cliente_id: clienteId,
      forma_pagamento_id: formaPagamentoId,
      valor: valorPago,
      data: new Date().toISOString(),
      usuario_id: usuarioLogado?.id || null,
      status: "ATIVO",
      observacao: "Recebimento de pendências financeiras"
    }]);

  let restante = valorPago;

  for(const p of pendencias){

    if(restante <= 0) break;

    const valorPendencia = Number(p.valor || 0);
    const valorBaixado = Math.min(restante, valorPendencia);
    const novoSaldo = valorPendencia - valorBaixado;

    if(p.origem === "COMANDA" && p.origem_id){
      await registrarEntradaCaixa(
        p.origem_id,
        formaPagamentoId,
        valorBaixado
      );
    }

    if(novoSaldo <= 0){

      await supabaseClient
        .from("financeiro_lancamentos")
        .update({
          status: "QUITADO"
        })
        .eq("id", p.id);

      if(p.origem === "COMANDA" && p.origem_id){
        await supabaseClient
          .from("comandas")
          .update({ status: "Fechada" })
          .eq("id", p.origem_id);
      }

    }else{

      await supabaseClient
        .from("financeiro_lancamentos")
        .update({
          valor: novoSaldo,
          observacao: (p.observacao || "") + ` | Parcial recebido: ${dinheiro(valorBaixado)}`
        })
        .eq("id", p.id);

    }

    restante -= valorBaixado;
  }

  fecharModal();
  carregarPendenciasFinanceiras();
  carregarComandas();
  carregarCaixas();

  alert("Recebimento registrado com sucesso.");
}

async function carregarCreditosClientes(){
  if(
  !pode("financeiro_clientes_visualizar") ||
  !pode("financeiro_clientes_creditos")
){
  return;
}

    const area = document.getElementById("listaCreditosClientes");

    if(!area) return;

    area.innerHTML = "Carregando...";

    const { data, error } = await supabaseClient
        .from("carteira_clientes")
        .select("*")
        .eq("ativo", true)
        .order("id",{ascending:false});

    if(error){
        area.innerHTML = "Erro ao carregar créditos.";
        return;
    }

    if(!data || data.length === 0){
        area.innerHTML = `
            <div class="card">
                Nenhum crédito cadastrado.
            </div>
        `;
        return;
    }

    const clientesResp = await supabaseClient
        .from("clientes")
        .select("id,nome");

    const clientes = clientesResp.data || [];

    area.innerHTML = "";

    data.forEach(c=>{

        const cliente = clientes.find(x => String(x.id) === String(c.cliente_id));

        area.innerHTML += `

            <div class="card">

                <h3>${cliente?.nome || "Cliente"}</h3>

                <p>
                    Tipo:
                    <strong>${c.tipo}</strong>
                </p>

                <p>
                    Saldo disponível:
                    <strong>${dinheiro(c.saldo)}</strong>
                </p>

                <button onclick="abrirCarteiraCliente(${c.cliente_id})">
                    Movimentações
                </button>
                ${Number(c.saldo)>0 && String(c.unidade_id)===String(unidadeAtualId) ? `
                  <button type="button" onclick="abrirCancelamentoSaldoCredito(${Number(c.id)}, ${Number(c.saldo)})">Cancelar saldo</button>
                ` : ""}

            </div>

        `;

    });

}
function abrirCancelamentoSaldoCredito(carteiraId, saldo){
  const autorizado=()=>pode("financeiro_clientes_visualizar") && pode("financeiro_clientes_creditos") && usuarioLogado?.id && unidadeAtualId;
  if(!autorizado() || !Number.isSafeInteger(carteiraId) || carteiraId<=0 || !Number.isFinite(saldo) || saldo<=0) return;
  abrirModal(`
    <h2>Cancelar saldo do crédito</h2>
    <p>Saldo a cancelar: <strong>${dinheiro(saldo)}</strong>. As comandas anteriores não serão alteradas. Isso não faz reembolso.</p>
    <label for="motivoCancelamentoSaldoCredito">Motivo obrigatório</label>
    <textarea id="motivoCancelamentoSaldoCredito" maxlength="300"></textarea>
    <button type="button" class="principal" id="confirmarCancelamentoSaldoCredito">Confirmar cancelamento</button>
    <button type="button" onclick="fecharModal()">Voltar</button>
  `);
  const btn=document.getElementById("confirmarCancelamentoSaldoCredito");
  const campo=document.getElementById("motivoCancelamentoSaldoCredito");
  const unidade=unidadeAtualId, usuario=usuarioLogado.id;
  btn.onclick=async()=>{
    if(btn.disabled || !autorizado() || unidade!==unidadeAtualId || usuario!==usuarioLogado?.id) return;
    const motivo=campo.value.trim();
    if(!motivo){alert("Informe o motivo do cancelamento.");campo.focus();return;}
    btn.disabled=true;
    try {
      const {error}=await supabaseClient.rpc("caixa_cancelar_saldo_credito_v1",{
        p_carteira:carteiraId,p_unidade:unidade,p_saldo:saldo,p_motivo:motivo,p_usuario:usuario
      });
      if(error){alert(error.message || "Não foi possível cancelar o saldo.");return;}
      if(btn.isConnected) fecharModal();
      carregarCreditosClientes();
      alert("Saldo cancelado e registrado no histórico.");
    } catch(erro){
      console.error(erro);
      alert("Não foi possível confirmar o resultado. Atualize a lista antes de tentar novamente.");
    } finally {btn.disabled=false;}
  };
}
async function abrirNovoCreditoCliente(){
  if(!pode("financeiro_clientes_creditos")){
  alert(
    "Você não tem permissão para adicionar créditos."
  );
  return;
}

  const clientesResp = await supabaseClient
    .from("clientes")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  if(clientesResp.error){
    alert("Erro ao carregar clientes: " + clientesResp.error.message);
    return;
  }

  const formasResp = await supabaseClient
    .from("formas_pagamento")
    .select("*")
    .eq("ativo", true)
    .order("nome");

  if(formasResp.error){
    alert("Erro ao carregar formas de pagamento: " + formasResp.error.message);
    return;
  }

  const clientes = clientesResp.data || [];
  const formas = formasResp.data || [];

  abrirModal(`
    <h2>Novo crédito</h2>

    <label>Cliente</label>
    <select id="creditoCliente">
      <option value="">Selecione</option>
      ${clientes.map(c=>`
        <option value="${c.id}">${c.nome}</option>
      `).join("")}
    </select>

    <label>Tipo</label>
    <select id="creditoTipo">
      <option value="CREDITO">Crédito</option>
      <option value="VALE_PRESENTE">Vale-presente</option>
      <option value="BONUS">Bônus</option>
    </select>

    <label for="creditoMotivo">Motivo do lançamento</label>
    <select id="creditoMotivo" onchange="document.getElementById('creditoPagamentoCampos').hidden=this.value==='Correção de cobrança';">
      <option>Pagamento antecipado</option>
      <option>Correção de cobrança</option>
      <option>Vale-presente</option>
      <option>Outros</option>
    </select>

    <label>Valor</label>
    <input id="creditoValor" type="number" min="0" step="0.01">

    <div id="creditoPagamentoCampos">
    <label>Forma de pagamento</label>
    <select id="creditoFormaPagamento">
      <option value="">Selecione</option>
      ${formas.map(f=>`
        <option value="${f.id}">${f.nome}</option>
      `).join("")}
    </select>

    </div>
    <label>Observação (obrigatória para correções e outros)</label>
    <textarea id="creditoObservacao"></textarea>

    <button class="principal" onclick="salvarNovoCredito()">
      Salvar
    </button>

    <button onclick="fecharModal()">
      Cancelar
    </button>
  `);
}
async function salvarNovoCredito(){
  if(!pode("financeiro_clientes_creditos")){
  alert(
    "Você não tem permissão para salvar créditos."
  );
  return;
}

  const clienteId = Number(document.getElementById("creditoCliente").value);
  const tipo = document.getElementById("creditoTipo").value;
  const valor = Number(document.getElementById("creditoValor").value || 0);
  const formaPagamentoId = Number(document.getElementById("creditoFormaPagamento").value);
  const motivo = document.getElementById("creditoMotivo").value;
  const detalhe = document.getElementById("creditoObservacao").value.trim();
  const semEntrada = motivo === "Correção de cobrança";
  if (!["Pagamento antecipado", "Correção de cobrança", "Vale-presente", "Outros"].includes(motivo)) return;
  if ((semEntrada || motivo === "Outros") && !detalhe) {
    alert("Descreva o motivo do crédito.");
    return;
  }
  const observacao = detalhe ? motivo + ": " + detalhe : motivo;

  if(!clienteId){
    alert("Selecione uma cliente.");
    return;
  }

  if(valor <= 0){
    alert("Informe um valor válido.");
    return;
  }

  if(!semEntrada && !formaPagamentoId){
    alert("Selecione a forma de pagamento.");
    return;
  }

  const carteiraResp = await supabaseClient
    .from("carteira_clientes")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", tipo)
    .maybeSingle();

  if(carteiraResp.error){
    alert("Não foi possível consultar a carteira da cliente.");
    return;
  }
  let carteiraId = null;
  let novoSaldo = valor;

  if(carteiraResp.data){

    carteiraId = carteiraResp.data.id;
    novoSaldo = Number(carteiraResp.data.saldo || 0) + valor;

    const updateResp = await supabaseClient
      .from("carteira_clientes")
      .update({
        saldo: novoSaldo,
        atualizado_em: new Date().toISOString(),
        observacao
      })
      .eq("id", carteiraId);

    if(updateResp.error){
      alert("Erro ao atualizar carteira: " + updateResp.error.message);
      return;
    }

  }else{

    const insertResp = await supabaseClient
      .from("carteira_clientes")
      .insert([{
        unidade_id: unidadeAtualId,
        cliente_id: clienteId,
        tipo,
        saldo: valor,
        observacao,
        ativo: true
      }])
      .select()
      .single();

    if(insertResp.error){
      alert("Erro ao criar carteira: " + insertResp.error.message);
      return;
    }

    carteiraId = insertResp.data.id;
  }

  await supabaseClient
    .from("carteira_movimentacoes")
    .insert([{
      carteira_id: carteiraId,
      cliente_id: clienteId,
      tipo: "ENTRADA",
      origem: semEntrada ? "AJUSTE" : "COMPRA",
      origem_id: null,
      valor,
      data: new Date().toISOString(),
      observacao: observacao || "Compra de crédito",
      usuario_id: usuarioLogado?.id || null
    }]);

  if(!semEntrada){
  await supabaseClient
    .from("financeiro_lancamentos")
    .insert([{
      unidade_id: unidadeAtualId,
      tipo: "CREDITO",
      origem: "CARTEIRA",
      origem_id: carteiraId,
      cliente_id: clienteId,
      forma_pagamento_id: formaPagamentoId,
      valor,
      data: new Date().toISOString(),
      usuario_id: usuarioLogado?.id || null,
      status: "ATIVO",
      observacao: observacao || "Compra de crédito"
    }]);

  await registrarEntradaCaixa(
    null,
    formaPagamentoId,
    valor
  );
  }

  await registrarHistoricoOperacao(
    "credito_cliente",
    String(clienteId),
    "Crédito lançado para cliente",
    {
      cliente_id: clienteId,
      carteira_id: carteiraId,
      tipo,
      valor,
      novo_saldo: novoSaldo,
      forma_pagamento_id: semEntrada ? null : formaPagamentoId,
      motivo,
      observacao
    }
  );

  fecharModal();
  carregarCreditosClientes();
  carregarCaixas();

  alert("Crédito lançado com sucesso.");
}
async function abrirDetalhesPendenciasCliente(clienteId){

  const { data: cliente } = await supabaseClient
    .from("clientes")
    .select("id,nome")
    .eq("id", clienteId)
    .single();

  const { data: pendencias, error } = await supabaseClient
    .from("financeiro_lancamentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .eq("tipo", "PENDENCIA")
    .eq("status", "ATIVO")
    .order("data", { ascending:true });

  if(error || !pendencias || pendencias.length === 0){
    alert("Nenhuma pendência encontrada.");
    return;
  }

const idsComandas = [
  ...new Set(
    pendencias
      .filter(p =>
        String(p.origem || "")
          .toUpperCase() === "COMANDA" &&
        p.origem_id
      )
      .map(p => p.origem_id)
  )
];

  let itensComandas = [];

 if(idsComandas.length > 0){

  const itensResp = await supabaseClient
    .from("comanda_itens")
    .select(`
      id,
      comanda_id,
      descricao,
      valor,
      quantidade,
      cancelado,
      servicos(nome),
      profissionais(nome)
    `)
    .in("comanda_id", idsComandas);

  if(itensResp.error){

    console.error(
      "Erro ao carregar itens das comandas:",
      itensResp.error
    );

  }else{

    itensComandas =
      (itensResp.data || [])
        .filter(item =>
          item.cancelado !== true
        );

  }

}
  const total = pendencias.reduce((soma, p)=> soma + Number(p.valor || 0), 0);

  abrirModal(`
    <h2>Detalhes das pendências</h2>

    <p><strong>Cliente:</strong> ${cliente?.nome || "-"}</p>
    <p><strong>Total em aberto:</strong> ${dinheiro(total)}</p>

    <hr>

    ${pendencias.map(p => {

      const itens = itensComandas.filter(i => String(i.comanda_id) === String(p.origem_id));

      return `
        <div class="card">
        <h3>
  ${
    p.data
      ? String(p.data)
          .substring(0, 10)
          .split("-")
          .reverse()
          .join("/")
      : "Data não informada"
  }
</h3>

          <p>
            Valor em aberto:
            <strong>${dinheiro(p.valor)}</strong>
          </p>

         ${
  itens.length
    ? `
      <div style="
        margin-top:12px;
        border-top:1px solid #eee;
      ">

        ${itens.map(item => {

          const nomeServico =
            item.servicos?.nome ||
            item.descricao ||
            "Serviço";

          const quantidade =
            Number(item.quantidade || 1);

          const valorFaturado =
            Number(item.valor || 0);

          return `
            <div style="
              display:grid;
              grid-template-columns:1fr auto;
              gap:15px;
              align-items:center;
              padding:12px 0;
              border-bottom:1px solid #eee;
            ">

              <div>
                <strong>
                  ${financeiroEscaparHTML(nomeServico)}
                </strong>

                ${
                  quantidade > 1
                    ? `
                      <br>
                      <small>
                        Quantidade: ${quantidade}
                      </small>
                    `
                    : ""
                }

                ${
                  item.profissionais?.nome
                    ? `
                      <br>
                      <small>
                        Profissional:
                        ${financeiroEscaparHTML(
                          item.profissionais.nome
                        )}
                      </small>
                    `
                    : ""
                }
              </div>

              <strong style="white-space:nowrap;">
                ${dinheiro(valorFaturado)}
              </strong>

            </div>
          `;

        }).join("")}

      </div>
    `
    : `
      <p>
        Sem detalhamento vinculado.
    </p>
    `
}
        </div>
      `;
    }).join("")}

    <button class="principal" onclick="abrirReceberPendenciasCliente(${clienteId})">
      Receber
    </button>

    <button onclick="fecharModal()">
      Fechar
    </button>
  `);
}
function instalarModuloFinanceiroProfissionais(){

  if(document.getElementById("tela-financeiroProfissionais")){
    return;
  }

  const telaComissoes =
    document.getElementById("tela-comissoes");

  if(!telaComissoes) return;

  const novaTela = document.createElement("section");

  novaTela.id = "tela-financeiroProfissionais";
  novaTela.className = "tela";

  novaTela.innerHTML = `
    <div class="topo">
      <h1>Financeiro dos Profissionais</h1>
    </div>

    <div id="listaFinanceiroProfissionais"></div>
  `;

  telaComissoes.insertAdjacentElement(
    "afterend",
    novaTela
  );

  const botao = document.createElement("button");

  botao.id = "menu-financeiro-profissionais";
  botao.textContent = "Financeiro dos Profissionais";
  botao.className =
    document.getElementById("menu-comissoes").className;
botao.style.display =
  pode("financeiro_profissionais_visualizar")
    ? ""
    : "none";
  botao.onclick = () =>
    mostrarTela("financeiroProfissionais");

  const menuComissoes =
    document.getElementById("menu-comissoes");

  menuComissoes.insertAdjacentElement(
    "afterend",
    botao
  );
  /*
  ==========================================
  MÓDULO DE PRODUTOS
  ==========================================
  */

  if(!document.getElementById("tela-produtos")){

    const telaProdutos =
      document.createElement("section");

    telaProdutos.id = "tela-produtos";
    telaProdutos.className = "tela";

    telaProdutos.innerHTML = `
      <div class="topo">
        <h1>Produtos e Estoque</h1>

 <button
  id="botaoCadastrarProduto"
  type="button"
  class="principal"
  onclick="abrirCadastroProdutoAgenda()"
>
  Cadastrar novo produto
</button>

</div>

<div style="margin-bottom:16px;">
  <label
    for="buscaProdutosEstoque"
    style="
      display:block;
      margin-bottom:6px;
      font-weight:600;
    "
  >
    Pesquisar produto
  </label>

  <input
    id="buscaProdutosEstoque"
    type="search"
    placeholder="Digite o nome, marca, categoria ou código..."
    oninput="
      carregarProdutosEstoque(
        window.produtosEstoqueAbaAtual ||
        'ativos'
      )
    "
    style="
      width:100%;
      max-width:600px;
    "
  >
</div>

<div
  style="
    display:flex;
    gap:10px;
    margin-bottom:20px;
    flex-wrap:wrap;
  "
>
  <button
    id="abaProdutosAtivos"
    type="button"
    class="principal"
    onclick="abrirAbaProdutosEstoque('ativos')"
  >
    Produtos ativos
  </button>

  <button
    id="abaProdutosDesativados"
    type="button"
    onclick="abrirAbaProdutosEstoque('desativados')"
  >
    Produtos desativados
  </button>
</div>

<div id="listaProdutosEstoque"></div>
    `;

    novaTela.insertAdjacentElement(
      "afterend",
      telaProdutos
    );


    const botaoProdutos =
      document.createElement("button");

    botaoProdutos.id =
      "menu-produtos";

    botaoProdutos.textContent =
      "Produtos";

    botaoProdutos.className =
      botao.className;
    botaoProdutos.style.display =
  pode("produtos_visualizar")
    ? ""
    : "none";

    botaoProdutos.onclick = () => {

      mostrarTela("produtos");
      carregarProdutosEstoque();

    };


    botao.insertAdjacentElement(
      "afterend",
      botaoProdutos
    );

  }
  // Esconde somente a antiga aba Comissões.
  // Os cálculos continuam funcionando normalmente.
  menuComissoes.style.display = "none";

}
function abrirAbaProdutosEstoque(
  tipo = "ativos"
){
    window.produtosEstoqueAbaAtual =
    tipo;

  const botaoAtivos =
    document.getElementById(
      "abaProdutosAtivos"
    );

  const botaoDesativados =
    document.getElementById(
      "abaProdutosDesativados"
    );


  botaoAtivos?.classList.remove(
    "principal"
  );

  botaoDesativados?.classList.remove(
    "principal"
  );


  if(tipo === "desativados"){

    botaoDesativados?.classList.add(
      "principal"
    );

  }else{

    botaoAtivos?.classList.add(
      "principal"
    );

  }


  carregarProdutosEstoque(tipo);

}
async function carregarProdutosEstoque(
  tipo = "ativos"
){

  const area =
    document.getElementById(
      "listaProdutosEstoque"
    );

  if(!area) return;


  area.innerHTML = `
    <p>Carregando produtos...</p>
  `;


  if(!document.getElementById("filtroFinalidadeProduto")){
    const filtro = document.createElement("select");
    filtro.id = "filtroFinalidadeProduto";
    filtro.setAttribute("aria-label", "Filtrar produtos por finalidade");
    filtro.innerHTML = `<option value="">Todas as finalidades</option><option value="true">Uso interno</option><option value="false">Para venda</option>`;
    filtro.style.cssText = "width:100%;max-width:280px;margin:0 0 12px";
    filtro.onchange = () => carregarProdutosEstoque(window.produtosEstoqueAbaAtual || "ativos");
    area.before(filtro);
  }

  let consultaProdutos =
  supabaseClient
    .from("produtos")
    .select(`
      id,
      nome,
      categoria,
      marca,
      codigo,
      ${podeVerCustoProduto() ? "preco_custo," : ""}
      preco_venda,
      estoque_atual,
      estoque_minimo,
      comissao_venda_percentual,
      uso_interno,
      ativo
    `)
    .eq(
      "unidade_id",
      unidadeAtualId
    )
    .eq(
      "ativo",
      tipo !== "desativados"
    )
    .order(
      "nome",
      {
        ascending:true
      }
    );


const {
  data: produtos,
  error
} = await consultaProdutos;
  const buscaProdutos =
  document
    .getElementById(
      "buscaProdutosEstoque"
    )
    ?.value
    ?.trim()
    ?.toLowerCase() || "";

const produtosFiltrados =
  (produtos || []).filter(produto => {
    const finalidade = document.getElementById("filtroFinalidadeProduto")?.value;
    if(finalidade && String(Boolean(produto.uso_interno)) !== finalidade) return false;

    if(!buscaProdutos){
      return true;
    }

    const textoProduto = [
      produto.nome,
      produto.marca,
      produto.categoria,
      produto.codigo
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return textoProduto.includes(
      buscaProdutos
    );

  });


  if(error){

    console.error(
      "Erro ao carregar produtos:",
      error
    );

    area.innerHTML = `
      <p>Não foi possível carregar os produtos.</p>
    `;

    return;
  }


if(produtosFiltrados.length === 0){

  area.innerHTML = `
    <div class="card">
      <p>Nenhum produto encontrado com os filtros atuais.</p>

      ${pode("produtos_criar") ? `
        <button
          type="button"
          class="principal"
          onclick="abrirCadastroProdutoAgenda()"
        >
          Cadastrar primeiro produto
        </button>
      ` : ""}
    </div>
  `;

  return;
}


 area.innerHTML = produtosFiltrados.map(produto => {

    const estoqueAtual =
      Number(produto.estoque_atual || 0);

    const estoqueMinimo =
      Number(produto.estoque_minimo || 0);

    const estoqueBaixo =
      estoqueAtual <= estoqueMinimo;

    return `
      <div
        class="card"
        style="
          opacity:${produto.ativo ? "1" : "0.65"};
          border-left:4px solid ${
            estoqueBaixo
              ? "#c0392b"
              : "#2e8b57"
          };
        "
      >
        <div
          style="
            display:flex;
            justify-content:space-between;
            align-items:flex-start;
            gap:15px;
            flex-wrap:wrap;
          "
        >
          <div>
            <h3 style="margin:0;">
              ${financeiroEscaparHTML(produto.nome)}
            </h3>
            <p><strong>${produto.uso_interno ? "Uso interno" : "Para venda"}</strong></p>

            <small>
              ${financeiroEscaparHTML(
                produto.marca || "Sem marca"
              )}

              ${produto.categoria
                ? ` • ${financeiroEscaparHTML(
                    produto.categoria
                  )}`
                : ""
              }
            </small>
          </div>

          <strong
            style="
              color:${
                estoqueBaixo
                  ? "#c0392b"
                  : "#2e8b57"
              };
            "
          >
            Estoque: ${estoqueAtual}
          </strong>
        </div>

        <div
          style="
            display:grid;
            grid-template-columns:
              repeat(auto-fit, minmax(140px, 1fr));
            gap:10px;
            margin-top:15px;
          "
        >
          ${podeVerCustoProduto() ? `
          <div>
            <small>Preço de custo</small><br>
            <strong>
              ${dinheiro(produto.preco_custo || 0)}
            </strong>
          </div>
          ` : ""}

          <div>
            <small>Preço de venda</small><br>
            <strong>
              ${dinheiro(produto.preco_venda || 0)}
            </strong>
          </div>

          <div>
            <small>Estoque mínimo</small><br>
            <strong>${estoqueMinimo}</strong>
          </div>

          <div>
            <small>Comissão de venda</small><br>
            <strong>
              ${Number(
                produto.comissao_venda_percentual || 0
              ).toFixed(2)}%
            </strong>
          </div>
        </div>

        <div
          style="
            display:flex;
            gap:8px;
            flex-wrap:wrap;
            margin-top:15px;
          "
        >
          ${pode("produtos_editar") ? `
  <button
    type="button"
    onclick="abrirEditarProduto(${produto.id})"
  >
    Editar
  </button>
` : ""}

       ${pode("produtos_estoque") ? `
  <button
    type="button"
    onclick="abrirMovimentarEstoqueProduto(${produto.id})"
  >
    Movimentar estoque
  </button>
` : ""}
${pode("produtos_estoque") ? `
  <button
    type="button"
    onclick="abrirHistoricoEstoqueProduto(${produto.id})"
  >
    Histórico
  </button>
` : ""}

${pode("produtos_status") ? `
  <button
    type="button"
    onclick="alterarStatusProduto(
      ${produto.id},
      ${produto.ativo ? false : true}
    )"
  >
    ${produto.ativo ? "Desativar" : "Ativar"}
  </button>
` : ""}

</div>
      </div>
    `;

  }).join("");

}

async function carregarFinanceiroProfissionais(){

  const area =
    document.getElementById(
      "listaFinanceiroProfissionais"
    );

  if(!area) return;

  area.innerHTML = `
    <div class="abas-financeiro-profissionais">

     ${pode("financeiro_profissionais_resumo") ? `
  <button
    id="abaFinanceiroProfissionaisResumo"
    class="principal"
    onclick="abrirAbaFinanceiroProfissionais('resumo')"
  >
    Resumo
  </button>
` : ""}

      ${pode("financeiro_profissionais_fechamentos") ? `
  <button
    id="abaFinanceiroProfissionaisFechamentos"
    onclick="abrirAbaFinanceiroProfissionais('fechamentos')"
  >
    Fechamentos
  </button>
` : ""}

      ${pode("financeiro_profissionais_vales") ? `
  <button
    id="abaFinanceiroProfissionaisVales"
    onclick="abrirAbaFinanceiroProfissionais('vales')"
  >
    Vales
  </button>
` : ""}
${pode("financeiro_profissionais_extrato") ? `
  <button
    id="abaFinanceiroProfissionaisExtrato"
    onclick="abrirAbaFinanceiroProfissionais('extrato')"
  >
    Extrato
  </button>
` : ""}

    </div>

    <div
      id="conteudoFinanceiroProfissionais"
      style="margin-top:20px;"
    ></div>
  `;

 const primeiraAbaPermitida =
  pode("financeiro_profissionais_resumo")
    ? "resumo"
    : pode("financeiro_profissionais_fechamentos")
      ? "fechamentos"
      : pode("financeiro_profissionais_vales")
        ? "vales"
        : pode("financeiro_profissionais_extrato")
          ? "extrato"
          : null;

if(primeiraAbaPermitida){

  abrirAbaFinanceiroProfissionais(
    primeiraAbaPermitida
  );

}else{

  const conteudo =
    document.getElementById(
      "conteudoFinanceiroProfissionais"
    );

  if(conteudo){
    conteudo.innerHTML = `
      <div class="card">
        Você não possui acesso às áreas deste módulo.
      </div>
    `;
  }

}
}


function abrirAbaFinanceiroProfissionais(aba){
  const permissoesAbas = {
  resumo:
    "financeiro_profissionais_resumo",

  fechamentos:
    "financeiro_profissionais_fechamentos",

  vales:
    "financeiro_profissionais_vales",

  extrato:
    "financeiro_profissionais_extrato"
};

const permissaoNecessaria =
  permissoesAbas[aba];

if(
  permissaoNecessaria &&
  !pode(permissaoNecessaria)
){
  alert(
    "Você não tem permissão para acessar esta área."
  );
  return;
}

  const botoes = {

    resumo:
      "abaFinanceiroProfissionaisResumo",

    fechamentos:
      "abaFinanceiroProfissionaisFechamentos",

    vales:
      "abaFinanceiroProfissionaisVales",

    extrato:
      "abaFinanceiroProfissionaisExtrato"

  };

  Object.values(botoes).forEach(id=>{

    const botao =
      document.getElementById(id);

    if(botao){
      botao.classList.remove("principal");
    }

  });

  const botaoAtivo =
    document.getElementById(botoes[aba]);

  if(botaoAtivo){
    botaoAtivo.classList.add("principal");
  }

  if(aba === "resumo"){
    FinanceiroProfissionais.abrirAba("resumo");
  }

  if(aba === "fechamentos"){
    FinanceiroProfissionais.abrirAba("pagamentos");
  }

  if(aba === "vales"){
    FinanceiroProfissionais.abrirAba("vales");
  }

  if(aba === "extrato"){
    FinanceiroProfissionais.abrirAba("extrato");
  }

}
async function listarValesProfissionais(){

  const area =
    document.getElementById(
      "listaValesProfissionais"
    );

  if(!area) return;

  const { data: vales, error } =
    await supabaseClient
      .from("profissionais_vales")
      .select("*")
      .order("data_vale", {
        ascending: false
      })
      .order("created_at", {
        ascending: false
      });

  if(error){

    console.error(error);

    area.innerHTML = `
      <p>
        Não foi possível carregar os vales.
      </p>
    `;

    return;
  }

  if(!vales || vales.length === 0){

    area.innerHTML = `
      <div style="
        padding:25px;
        text-align:center;
        border:1px solid #ddd;
        border-radius:8px;
      ">
        Nenhum vale registrado.
      </div>
    `;

    return;
  }

  const profissionais =
    await obterProfissionais();

  const mapaProfissionais = {};

  (profissionais || []).forEach(profissional=>{

    mapaProfissionais[profissional.id] =
      profissional.nome;

  });

  area.innerHTML = `
    <div style="overflow-x:auto;">

      <table style="
        width:100%;
        border-collapse:collapse;
      ">

        <thead>
          <tr>
            <th style="text-align:left;padding:12px;">
              Data
            </th>

            <th style="text-align:left;padding:12px;">
              Profissional
            </th>

            <th style="text-align:left;padding:12px;">
              Descrição
            </th>

            <th style="text-align:right;padding:12px;">
              Valor
            </th>

            <th style="text-align:center;padding:12px;">
              Status
            </th>

              Assinatura
</th>

<th style="text-align:center;padding:12px;">
  Ações
</th>

</tr>
        </thead>

        <tbody>

          ${vales.map(vale=>{

            const nomeProfissional =
              mapaProfissionais[vale.profissional_id]
              || "Profissional não encontrado";

            const dataFormatada =
              formatarDataValeProfissional(
                vale.data_vale
              );

            const valorFormatado =
              Number(
                vale.valor || 0
              ).toLocaleString(
                "pt-BR",
                {
                  style: "currency",
                  currency: "BRL"
                }
              );

            const status =
              vale.status || "pendente";

            return `
              <tr style="
                border-top:1px solid #ddd;
              ">

                <td style="padding:12px;">
                  ${dataFormatada}
                </td>

                <td style="padding:12px;">
                  ${nomeProfissional}
                </td>

                <td style="padding:12px;">
                  ${vale.descricao || "-"}
                </td>

                <td style="
                  padding:12px;
                  text-align:right;
                  font-weight:600;
                ">
                  ${valorFormatado}
                </td>

                <td style="
                  padding:12px;
                  text-align:center;
                ">
               ${
  String(status).toLowerCase() === "pendente"
    ? "Pendente"
    : String(status).toLowerCase() === "cancelado"
      ? "Cancelado"
      : "Quitado"
}
                </td>

                <td style="
                  padding:12px;
                  text-align:center;
                ">

                  ${vale.assinatura
                    ? `
                      <button
                        type="button"
                        onclick="visualizarAssinaturaVale('${vale.id}')"
                      >
                        Visualizar
                      </button>
                    `
                    : "Sem assinatura"
                  }

                </td>
                <td style="
  padding:12px;
  text-align:center;
">

  ${
    String(status).toLowerCase() === "pendente"
      ? `
        <button
          type="button"
          onclick="cancelarValeProfissional('${vale.id}')"
          style="color:#b42318;"
        >
          Cancelar
        </button>
      `
      : "-"
  }

</td>

              </tr>
            `;

          }).join("")}

        </tbody>

      </table>

    </div>
  `;
}
async function cancelarValeProfissional(valeId){
  if(!pode("financeiro_profissionais_vales")){
  alert(
    "Você não tem permissão para cancelar vales."
  );
  return;
}

  const confirmar = confirm(
    "Deseja realmente cancelar este vale?\n\n" +
    "Ele deixará de ser descontado do profissional, mas continuará registrado no histórico."
  );

  if(!confirmar) return;

  const { data: vale, error: erroBusca } =
    await supabaseClient
      .from("profissionais_vales")
      .select("*")
      .eq("id", valeId)
      .single();

  if(erroBusca || !vale){
    alert("Vale não encontrado.");
    return;
  }

  const statusAtual =
    String(vale.status || "")
      .trim()
      .toLowerCase();

  if(statusAtual !== "pendente"){
    alert(
      "Somente vales pendentes podem ser cancelados."
    );
    return;
  }

  if(vale.pagamento_comissao_id){
    alert(
      "Este vale já está vinculado a um pagamento de comissão e não pode ser cancelado por aqui."
    );
    return;
  }

  const { error } =
    await supabaseClient
      .from("profissionais_vales")
      .update({
        status: "cancelado"
      })
      .eq("id", valeId);

  if(error){
    console.error(error);
    alert("Erro ao cancelar vale.");
    return;
  }

  await registrarHistoricoOperacao(
    "cancelamento_vale",
    String(valeId),
    "Vale de profissional cancelado",
    {
      vale_id: valeId,
      profissional_id: vale.profissional_id,
      valor: vale.valor,
      data_vale: vale.data_vale,
      descricao: vale.descricao
    }
  );

  alert("Vale cancelado com sucesso.");

  await listarValesProfissionais();

  if(
    typeof carregarFinanceiroProfissionais === "function"
  ){
    telasCarregadas.financeiroProfissionais = false;
  }

}

function formatarDataValeProfissional(data){

  if(!data) return "-";

  const partes =
    String(data).split("-");

  if(partes.length !== 3){
    return data;
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}


async function abrirModalNovoValeProfissional(){
  if(!pode("financeiro_profissionais_vales")){
  alert(
    "Você não tem permissão para registrar vales."
  );
  return;
}

  let modal =
    document.getElementById(
      "modalNovoValeProfissional"
    );

  if(modal){
    modal.remove();
  }

  const profissionais =
    await obterProfissionais();

  const profissionaisAtivos =
    (profissionais || []).filter(
      profissional =>
        profissional.ativo !== false
    );

  modal =
    document.createElement("div");

  modal.id =
    "modalNovoValeProfissional";

  modal.style.cssText = `
    position:fixed;
    inset:0;
    background:rgba(0,0,0,0.55);
    display:flex;
    align-items:center;
    justify-content:center;
    z-index:99999;
    padding:20px;
  `;

  modal.innerHTML = `
    <div style="
      background:#fff;
      width:100%;
      max-width:650px;
      max-height:95vh;
      overflow-y:auto;
      border-radius:10px;
      padding:25px;
    ">

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        margin-bottom:20px;
      ">

        <h2 style="margin:0;">
          Registrar novo vale
        </h2>

        <button
          type="button"
          onclick="fecharModalNovoValeProfissional()"
          style="
            border:none;
            background:transparent;
            font-size:26px;
            cursor:pointer;
          "
        >
          ×
        </button>

      </div>

      <div style="
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:15px;
      ">

        <div style="grid-column:1 / -1;">

          <label>
            Profissional
          </label>

          <select
            id="valeProfissionalId"
            style="width:100%;"
          >
            <option value="">
              Selecione
            </option>

            ${profissionaisAtivos.map(
              profissional => `
                <option value="${profissional.id}">
                  ${profissional.nome}
                </option>
              `
            ).join("")}

          </select>

        </div>

        <div>

          <label>
            Data do vale
          </label>

          <input
            type="date"
            id="valeData"
            value="${obterDataAtualVale()}"
            style="width:100%;"
          >

        </div>

        <div>

          <label>
            Valor
          </label>

          <input
            type="number"
            id="valeValor"
            min="0.01"
            step="0.01"
            placeholder="0,00"
            style="width:100%;"
          >

        </div>

        <div style="grid-column:1 / -1;">

          <label>
            Descrição
          </label>

          <textarea
            id="valeDescricao"
            rows="3"
            placeholder="Exemplo: adiantamento solicitado pelo profissional"
            style="width:100%;resize:vertical;"
          ></textarea>

        </div>

      </div>

      <div style="margin-top:20px;">

        <label>
          Assinatura do profissional
        </label>

        <p style="
          margin:5px 0 10px;
          font-size:13px;
        ">
          O profissional deve assinar no espaço abaixo.
        </p>

        <canvas
          id="canvasAssinaturaVale"
          width="580"
          height="180"
          style="
            width:100%;
            height:180px;
            border:1px solid #999;
            border-radius:6px;
            background:#fff;
            touch-action:none;
            cursor:crosshair;
          "
        ></canvas>

        <button
          type="button"
          onclick="limparAssinaturaVale()"
          style="margin-top:8px;"
        >
          Limpar assinatura
        </button>

      </div>

      <div style="
        display:flex;
        justify-content:flex-end;
        gap:10px;
        margin-top:25px;
      ">

        <button
          type="button"
          onclick="fecharModalNovoValeProfissional()"
        >
          Cancelar
        </button>

        <button
          type="button"
          class="principal"
          id="botaoSalvarValeProfissional"
          onclick="salvarValeProfissional()"
        >
          Salvar vale
        </button>

      </div>

    </div>
  `;

  document.body.appendChild(modal);

  iniciarCanvasAssinaturaVale();
}


function obterDataAtualVale(){

  const agora = new Date();

  const ano =
    agora.getFullYear();

  const mes =
    String(
      agora.getMonth() + 1
    ).padStart(2, "0");

  const dia =
    String(
      agora.getDate()
    ).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}


function fecharModalNovoValeProfissional(){

  const modal =
    document.getElementById(
      "modalNovoValeProfissional"
    );

  if(modal){
    modal.remove();
  }

  assinaturaValePreenchida = false;
  desenhandoAssinaturaVale = false;
}


function iniciarCanvasAssinaturaVale(){

  const canvas =
    document.getElementById(
      "canvasAssinaturaVale"
    );

  if(!canvas) return;

  const contexto =
    canvas.getContext("2d");

  contexto.lineWidth = 2;
  contexto.lineCap = "round";
  contexto.lineJoin = "round";
  contexto.strokeStyle = "#000";

  assinaturaValePreenchida = false;
  desenhandoAssinaturaVale = false;

  function obterPosicao(evento){

    const retangulo =
      canvas.getBoundingClientRect();

    const ponto =
      evento.touches
        ? evento.touches[0]
        : evento;

    return {
      x:
        (
          ponto.clientX -
          retangulo.left
        ) *
        (
          canvas.width /
          retangulo.width
        ),

      y:
        (
          ponto.clientY -
          retangulo.top
        ) *
        (
          canvas.height /
          retangulo.height
        )
    };
  }

  function iniciarDesenho(evento){

    evento.preventDefault();

    desenhandoAssinaturaVale = true;

    const posicao =
      obterPosicao(evento);

    contexto.beginPath();

    contexto.moveTo(
      posicao.x,
      posicao.y
    );
  }

  function desenhar(evento){

    if(!desenhandoAssinaturaVale){
      return;
    }

    evento.preventDefault();

    const posicao =
      obterPosicao(evento);

    contexto.lineTo(
      posicao.x,
      posicao.y
    );

    contexto.stroke();

    assinaturaValePreenchida = true;
  }

  function finalizarDesenho(evento){

    if(evento){
      evento.preventDefault();
    }

    desenhandoAssinaturaVale = false;

    contexto.closePath();
  }

  canvas.addEventListener(
    "mousedown",
    iniciarDesenho
  );

  canvas.addEventListener(
    "mousemove",
    desenhar
  );

  canvas.addEventListener(
    "mouseup",
    finalizarDesenho
  );

  canvas.addEventListener(
    "mouseleave",
    finalizarDesenho
  );

  canvas.addEventListener(
    "touchstart",
    iniciarDesenho,
    {
      passive: false
    }
  );

  canvas.addEventListener(
    "touchmove",
    desenhar,
    {
      passive: false
    }
  );

  canvas.addEventListener(
    "touchend",
    finalizarDesenho,
    {
      passive: false
    }
  );
}


function limparAssinaturaVale(){

  const canvas =
    document.getElementById(
      "canvasAssinaturaVale"
    );

  if(!canvas) return;

  const contexto =
    canvas.getContext("2d");

  contexto.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  assinaturaValePreenchida = false;
}


async function salvarValeProfissional(){
  if(!pode("financeiro_profissionais_vales")){
  alert(
    "Você não tem permissão para salvar vales."
  );
  return;
}

  const profissionalId =
    document.getElementById(
      "valeProfissionalId"
    )?.value;

  const dataVale =
    document.getElementById(
      "valeData"
    )?.value;

  const valor =
    Number(
      document.getElementById(
        "valeValor"
      )?.value || 0
    );

  const descricao =
    document.getElementById(
      "valeDescricao"
    )?.value?.trim() || "";

  if(!profissionalId){

    alert("Selecione o profissional.");

    return;
  }

  if(!dataVale){

    alert("Informe a data do vale.");

    return;
  }

  if(!valor || valor <= 0){

    alert("Informe um valor válido.");

    return;
  }

  if(!assinaturaValePreenchida){

    alert(
      "A assinatura do profissional é obrigatória."
    );

    return;
  }

  const canvas =
    document.getElementById(
      "canvasAssinaturaVale"
    );

  if(!canvas) return;

  const profissionais =
    await obterProfissionais();

  const profissional =
    (profissionais || []).find(
      item =>
        String(item.id) ===
        String(profissionalId)
    );

  const botao =
    document.getElementById(
      "botaoSalvarValeProfissional"
    );

  if(botao){
    botao.disabled = true;
    botao.textContent = "Salvando...";
  }

  const assinatura =
    canvas.toDataURL("image/png");

  const dados = {
    profissional_id: profissionalId,
    data_vale: dataVale,
    valor: valor,
    descricao: descricao || null,
    status: "pendente",
    assinatura: assinatura,
    assinatura_data:
      new Date().toISOString(),
    assinatura_nome:
      profissional?.nome || null,
    registrado_por:
      usuarioLogado?.id || null
  };

  const { error } =
    await supabaseClient
      .from("profissionais_vales")
      .insert(dados);

  if(error){

    console.error(error);

    alert(
      "Não foi possível salvar o vale."
    );

    if(botao){
      botao.disabled = false;
      botao.textContent = "Salvar vale";
    }

    return;
  }

  alert("Vale registrado com sucesso.");

  fecharModalNovoValeProfissional();

  await carregarValesProfissionais();
}


async function visualizarAssinaturaVale(valeId){

  const { data: vale, error } =
    await supabaseClient
      .from("profissionais_vales")
      .select(
        "assinatura, assinatura_nome, assinatura_data"
      )
      .eq("id", valeId)
      .single();

  if(error || !vale?.assinatura){

    console.error(error);

    alert(
      "Não foi possível carregar a assinatura."
    );

    return;
  }

  const dataAssinatura =
    vale.assinatura_data
      ? new Date(
          vale.assinatura_data
        ).toLocaleString("pt-BR")
      : "-";

  const modal =
    document.createElement("div");

  modal.style.cssText = `
    position:fixed;
    inset:0;
    background:rgba(0,0,0,0.55);
    display:flex;
    align-items:center;
    justify-content:center;
    z-index:100000;
    padding:20px;
  `;

  modal.innerHTML = `
    <div style="
      background:#fff;
      width:100%;
      max-width:600px;
      border-radius:10px;
      padding:25px;
    ">

      <h2 style="margin-top:0;">
        Assinatura do vale
      </h2>

      <p>
        <strong>Profissional:</strong>
        ${vale.assinatura_nome || "-"}
      </p>

      <p>
        <strong>Data da assinatura:</strong>
        ${dataAssinatura}
      </p>

      <div style="
        border:1px solid #ccc;
        border-radius:6px;
        padding:10px;
        margin-top:15px;
      ">

        <img
          src="${vale.assinatura}"
          alt="Assinatura do profissional"
          style="
            width:100%;
            max-height:250px;
            object-fit:contain;
          "
        >

      </div>

      <div style="
        display:flex;
        justify-content:flex-end;
        margin-top:20px;
      ">

        <button
          type="button"
          onclick="this.closest('div[style*=fixed]').remove()"
        >
          Fechar
        </button>

      </div>

    </div>
  `;

  document.body.appendChild(modal);
}
if(document.readyState === "loading"){

  document.addEventListener(
    "DOMContentLoaded",
    instalarModuloFinanceiroProfissionais
  );

}else{

  instalarModuloFinanceiroProfissionais();

}
async function carregarConfirmacoes(){

  const lista =
    document.getElementById("listaConfirmacoes");

  if(!lista) return;


  /* =====================================================
     DATA INICIAL = AMANHÃ
  ===================================================== */

  if(!window.dataConfirmacoesSelecionada){

    const amanha = new Date();

    amanha.setDate(
      amanha.getDate() + 1
    );

    window.dataConfirmacoesSelecionada =
      formatarDataISO(amanha);

  }


  const dataSelecionada =
    window.dataConfirmacoesSelecionada;


  /* =====================================================
     MONTA FILTRO DE DATA
  ===================================================== */

  lista.innerHTML = `

    <div
      class="card"
      style="
        margin-bottom:20px;
        padding:16px;
      "
    >

      <div
        style="
          display:flex;
          align-items:flex-end;
          gap:10px;
          flex-wrap:wrap;
        "
      >

        <div>

          <label
            for="dataFiltroConfirmacoes"
            style="
              display:block;
              margin-bottom:6px;
              font-weight:600;
            "
          >
            Data dos agendamentos
          </label>

          <input
            id="dataFiltroConfirmacoes"
            type="date"
            value="${dataSelecionada}"
            onchange="alterarDataConfirmacoes(this.value)"
          >

        </div>


        <button
          type="button"
          onclick="irParaConfirmacoesHoje()"
        >
          Hoje
        </button>


        <button
          type="button"
          onclick="irParaConfirmacoesAmanha()"
        >
          Amanhã
        </button>

      </div>

    </div>


    <div id="listaConfirmacoesCards">

      <div class="card">
        Carregando confirmações...
      </div>

    </div>

  `;


  const areaCards =
    document.getElementById(
      "listaConfirmacoesCards"
    );

  if(!areaCards) return;


  try{


    /* =====================================================
       BUSCAR SOMENTE AGENDAMENTOS DA DATA SELECIONADA
    ===================================================== */

    const {
      data: agendamentos,
      error
    } = await supabaseClient
      .from("agendamentos")
      .select(`
        *,
        clientes(
          nome,
          telefone
        ),
        servicos(
          nome
        )
      `)
      .eq(
        "data",
        dataSelecionada
      )
      .neq(
        "status",
        "Cancelado"
      )
      .order(
        "horario",
        {
          ascending: true
        }
      );


    if(error){
      throw error;
    }


    /* =====================================================
       REMOVER CANCELADOS E JÁ CONFIRMADOS
    ===================================================== */

    const agendamentosPendentes =
      (agendamentos || [])
        .filter(a => {

          const status =
            String(
              a.status || ""
            )
              .trim()
              .toLowerCase();


          const confirmacao =
            String(
              a.confirmacao_status ||
              "pendente"
            )
              .trim()
              .toLowerCase();


          if(
            status === "cancelado" ||
            status === "cancelada"
          ){
            return false;
          }


          if(
            confirmacao === "confirmado"
          ){
            return false;
          }


          return true;

        });


    /* =====================================================
       NENHUM AGENDAMENTO
    ===================================================== */

    if(
      agendamentosPendentes.length === 0
    ){

      areaCards.innerHTML = `

        <div class="card">

          Nenhuma confirmação pendente
          para ${formatarDataConfirmacao(
            dataSelecionada
          )}.

        </div>

      `;

      window.confirmacoesClientesCache = {};

      return;

    }


    /* =====================================================
       AGRUPAR AGENDAMENTOS POR CLIENTE
    ===================================================== */

    const clientesAgrupados = {};


    agendamentosPendentes.forEach(a => {


      const chave =
        a.cliente_id
          ? `cliente_${a.cliente_id}`
          : `cliente_${a.clientes?.nome || ""}_${a.clientes?.telefone || ""}`;


      if(!clientesAgrupados[chave]){

        clientesAgrupados[chave] = {

          clienteId:
            a.cliente_id || null,

          nome:
            a.clientes?.nome ||
            "Cliente",

          telefone:
            a.clientes?.telefone ||
            "",

          data:
            a.data,

          agendamentos: []

        };

      }


      clientesAgrupados[chave]
        .agendamentos
        .push(a);

    });


    const grupos =
      Object.values(
        clientesAgrupados
      );


    /* =====================================================
       ORDENAR SERVIÇOS DE CADA CLIENTE
    ===================================================== */

    grupos.forEach(grupo => {

      grupo.agendamentos.sort(
        (a, b) =>
          String(
            a.horario || ""
          ).localeCompare(
            String(
              b.horario || ""
            )
          )
      );

    });


    /* =====================================================
       ORDENAR CLIENTES PELO PRIMEIRO HORÁRIO
    ===================================================== */

    grupos.sort(
      (grupoA, grupoB) => {

        const horarioA =
          grupoA.agendamentos[0]
            ?.horario || "";

        const horarioB =
          grupoB.agendamentos[0]
            ?.horario || "";

        return String(
          horarioA
        ).localeCompare(
          String(
            horarioB
          )
        );

      }
    );


    /* =====================================================
       CACHE DOS BOTÕES
    ===================================================== */

    window.confirmacoesClientesCache = {};


    grupos.forEach(
      (grupo, indice) => {

        window.confirmacoesClientesCache[
          indice
        ] = grupo;

      }
    );


    /* =====================================================
       MONTAR CARDS
    ===================================================== */

    areaCards.innerHTML =
      grupos
        .map(
          (grupo, indice) => {


            const procedimentos =
              grupo.agendamentos
                .map(a => `

                  <div
                    style="
                      display:flex;
                      gap:8px;
                      align-items:flex-start;
                      margin-bottom:5px;
                    "
                  >

                    <strong
                      style="
                        min-width:55px;
                      "
                    >
                      ${formatarHorarioBonito(
                        a.horario
                      )}
                    </strong>

                    <span>
                      ${
                        a.servicos?.nome ||
                        "Serviço"
                      }
                    </span>

                  </div>

                `)
                .join("");


            const algumEnviado =
              grupo.agendamentos
                .some(a =>

                  String(
                    a.confirmacao_status ||
                    ""
                  )
                    .trim()
                    .toLowerCase() ===
                    "enviado"

                );


            const statusTexto =
              algumEnviado
                ? "Confirmação enviada"
                : "Pendente";


            return `

              <div
                class="card confirmacao-card"
                id="confirmacaoCliente_${indice}"
              >

                <div>

                  <h3
                    style="
                      margin-bottom:8px;
                    "
                  >
                    ${grupo.nome}
                  </h3>


                  <div
                    style="
                      margin-bottom:10px;
                    "
                  >
                    ${procedimentos}
                  </div>


                  <p>
                    Telefone:
                    ${
                      grupo.telefone ||
                      "Não informado"
                    }
                  </p>


                  <strong>
                    ${statusTexto}
                  </strong>

                </div>


                <div
                  style="
                    display:flex;
                    gap:8px;
                    flex-wrap:wrap;
                    margin-top:10px;
                  "
                >


                 ${pode("confirmacoes_enviar") ? `
  <button
    type="button"
    onclick="
      enviarConfirmacaoWhatsAppCliente(
        ${indice}
      )
    "
  >
    Gerar mensagem
  </button>
` : ""}


                  ${pode("confirmacoes_enviar") ? `
  <button
    type="button"
    onclick="
      marcarMensagemEnviadaCliente(
        ${indice}
      )
    "
  >
    Marcar como enviada
  </button>
` : ""}


                 ${pode("confirmacoes_enviar") ? `
  <button
    type="button"
    class="principal"
    onclick="
      confirmarClienteDia(
        ${indice}
      )
    "
  >
    Confirmar
  </button>
` : ""}


                  ${pode("confirmacoes_cancelar") ? `
  <button
    type="button"
    onclick="
      cancelarConfirmacaoClienteDia(
        ${indice}
      )
    "
  >
    Cancelar
  </button>
` : ""}


                </div>

              </div>

            `;

          }
        )
        .join("");


  }catch(erro){

    console.error(
      "Erro ao carregar confirmações:",
      erro
    );


    areaCards.innerHTML = `

      <div class="card">

        Erro ao carregar confirmações:
        ${
          erro?.message ||
          "erro desconhecido"
        }

      </div>

    `;

  }

}


/* =========================================================
   TROCAR DATA DO FILTRO
========================================================= */

async function alterarDataConfirmacoes(data){

  if(!data){
    return;
  }

  window.dataConfirmacoesSelecionada =
    data;

  await carregarConfirmacoes();

}


/* =========================================================
   FILTRAR HOJE
========================================================= */

async function irParaConfirmacoesHoje(){

  window.dataConfirmacoesSelecionada =
    formatarDataISO(
      new Date()
    );

  await carregarConfirmacoes();

}


/* =========================================================
   FILTRAR AMANHÃ
========================================================= */

async function irParaConfirmacoesAmanha(){

  const amanha =
    new Date();

  amanha.setDate(
    amanha.getDate() + 1
  );

  window.dataConfirmacoesSelecionada =
    formatarDataISO(amanha);

  await carregarConfirmacoes();

}

function formatarDataConfirmacao(dataISO){

  if(!dataISO){
    return "";
  }

  const partes =
    String(dataISO)
      .split("-");

  if(partes.length !== 3){
    return dataISO;
  }

  return (
    partes[2] +
    "/" +
    partes[1] +
    "/" +
    partes[0]
  );

}


/* =========================================================
   NORMALIZAR TELEFONE PARA WHATSAPP
========================================================= */

function normalizarTelefoneWhatsApp(telefone){

  let numero =
    String(telefone || "")
      .replace(/\D/g, "");


  if(!numero){
    return "";
  }


  /*
    Número brasileiro sem código do país.
  */

  if(
    numero.length === 10 ||
    numero.length === 11
  ){
    numero = "55" + numero;
  }


  return numero;

}


/* =========================================================
   GERAR MENSAGEM PERSONALIZADA
========================================================= */

function gerarMensagemConfirmacaoCliente(grupo){

  const nome =
    grupo.nome || "Cliente";

  const data =
    formatarDataConfirmacao(
      grupo.data
    );


  const procedimentos =
    grupo.agendamentos
      .map(a => {

        const horario =
          formatarHorarioBonito(
            a.horario
          );

        const servico =
          a.servicos?.nome ||
          "Procedimento";

        return (
          horario +
          " - " +
          servico
        );

      })
      .join("\n");


  return (
`Olá, ${nome}!

Estamos passando para confirmar seus horários de atendimento.

Data: ${data}

Horários e procedimentos:
${procedimentos}

Podemos confirmar seus horários?`
  );

}


/* =========================================================
   ENVIAR WHATSAPP
========================================================= */

async function enviarConfirmacaoWhatsAppCliente(indice){
  if(!pode("confirmacoes_enviar")){
  alert(
    "Você não tem permissão para enviar confirmações."
  );
  return;
}

  const grupo =
    window.confirmacoesClientesCache?.[
      indice
    ];

  if(!grupo){
    alert(
      "Não foi possível localizar os agendamentos da cliente."
    );
    return;
  }

  const mensagem =
    gerarMensagemConfirmacaoCliente(
      grupo
    );

  abrirModal(`

    <h2>Mensagem de confirmação</h2>

    <p style="margin-bottom:15px;">
      <strong>${grupo.nome}</strong>
    </p>

    <textarea
      id="mensagemConfirmacaoCopiar"
      readonly
      style="
        width:100%;
        min-height:300px;
        padding:14px;
        box-sizing:border-box;
        resize:vertical;
        font-family:inherit;
        font-size:15px;
        line-height:1.5;
        border:1px solid #ddd;
        border-radius:10px;
        background:#fff;
      "
    ></textarea>

    <div
      style="
        display:flex;
        gap:10px;
        margin-top:15px;
        flex-wrap:wrap;
      "
    >

      <button
        class="principal"
        onclick="copiarMensagemConfirmacao(this)"
      >
        Copiar mensagem
      </button>

      <button
        onclick="fecharModal()"
      >
        Fechar
      </button>

    </div>

  `);

  const campo =
    document.getElementById(
      "mensagemConfirmacaoCopiar"
    );

  if(campo){
    campo.value = mensagem;
  }

}
async function copiarMensagemConfirmacao(botao){

  const campo =
    document.getElementById(
      "mensagemConfirmacaoCopiar"
    );

  if(!campo){
    return;
  }


  const texto =
    campo.value;


  try{

    await navigator.clipboard.writeText(
      texto
    );

    if(botao){

      const textoOriginal =
        botao.innerText;

      botao.innerText =
        "Mensagem copiada";

      setTimeout(() => {

        botao.innerText =
          textoOriginal;

      }, 1800);

    }


  }catch(erro){

    /*
      Alternativa para navegadores que
      bloquearem o clipboard.
    */

    campo.removeAttribute("readonly");

    campo.select();

    document.execCommand("copy");

    campo.setAttribute(
      "readonly",
      true
    );

    alert(
      "Mensagem copiada."
    );

  }

}
async function marcarMensagemEnviadaCliente(indice){

  const grupo =
    window.confirmacoesClientesCache?.[
      indice
    ];

  if(!grupo){

    alert(
      "Não foi possível localizar os agendamentos da cliente."
    );

    return;
  }

  const ids =
    grupo.agendamentos
      .map(a => a.id)
      .filter(Boolean);

  if(ids.length === 0){
    return;
  }

  const { error } =
    await supabaseClient
      .from("agendamentos")
      .update({
        confirmacao_status: "enviado"
      })
      .in("id", ids);

  if(error){

    console.error(
      "Erro ao marcar confirmação como enviada:",
      error
    );

    alert(
      "Erro ao atualizar a confirmação: " +
      error.message
    );

    return;
  }

  await carregarConfirmacoes();

}

async function confirmarClienteDia(indice){
  if(!pode("confirmacoes_enviar")){
  alert(
    "Você não tem permissão para confirmar clientes."
  );
  return;
}

  const grupo =
    window.confirmacoesClientesCache?.[
      indice
    ];


  if(!grupo){

    alert(
      "Não foi possível localizar os agendamentos da cliente."
    );

    return;
  }


  const ids =
    grupo.agendamentos
      .map(a => a.id)
      .filter(Boolean);


  if(ids.length === 0){
    return;
  }


  const { error } =
    await supabaseClient
      .from("agendamentos")
      .update({

        /*
          Faz desaparecer da aba
          Confirmações.
        */

        confirmacao_status:
          "confirmado",

        /*
          Faz aparecer como Confirmado
          na agenda.
        */

        status:
          "Confirmado"

      })
      .in("id", ids);


  if(error){

    console.error(
      "Erro ao confirmar cliente:",
      error
    );

    alert(
      "Erro ao confirmar os horários: " +
      error.message
    );

    return;
  }


  /*
    Invalidamos a agenda para que ela
    seja carregada novamente com o
    status Confirmado.
  */

  telasCarregadas.agenda = false;


  /*
    Recarrega Confirmações.

    Como confirmacao_status agora é
    confirmado, o card desaparece.
  */

  await carregarConfirmacoes();

}


/* =========================================================
   CANCELAR CONFIRMAÇÃO DA CLIENTE
========================================================= */

async function cancelarConfirmacaoClienteDia(indice){
  if(!pode("confirmacoes_cancelar")){
  alert(
    "Você não tem permissão para cancelar horários."
  );
  return;
}

  const grupo =
    window.confirmacoesClientesCache?.[
      indice
    ];


  if(!grupo){

    alert(
      "Não foi possível localizar os agendamentos da cliente."
    );

    return;
  }


  const confirmar =
    confirm(
      `Cancelar todos os horários de ${grupo.nome} neste dia?`
    );


  if(!confirmar){
    return;
  }


  const ids =
    grupo.agendamentos
      .map(a => a.id)
      .filter(Boolean);


  if(ids.length === 0){
    return;
  }


  const { error } =
    await supabaseClient
      .from("agendamentos")
      .update({

        confirmacao_status:
          "cancelado",

        status:
          "Cancelado"

      })
      .in("id", ids);


  if(error){

    console.error(
      "Erro ao cancelar horários:",
      error
    );

    alert(
      "Erro ao cancelar os horários: " +
      error.message
    );

    return;
  }


  telasCarregadas.agenda = false;

  await carregarConfirmacoes();

}


/* =========================================================
   ENVIO EM MASSA
========================================================= */

function enviarConfirmacoesDia(){
  if(!pode("confirmacoes_envio_massa")){
  alert(
    "Você não tem permissão para enviar confirmações em massa."
  );
  return;
}

  alert(
    "O envio de todas as confirmações será configurado depois."
  );

}
function buscarClienteVendaProduto(){

  const campo =
    document.getElementById("vendaProdutoClienteBusca");

  const campoId =
    document.getElementById("vendaProdutoCliente");

  const resultados =
    document.getElementById("vendaProdutoClienteResultados");

  if(!campo || !campoId || !resultados) return;

  // Se o nome for alterado, exige uma nova seleção.
  campoId.value = "";
  resultados.replaceChildren();

  const normalizar = valor => String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const busca = normalizar(campo.value);

  // Não mostra nomes enquanto o campo estiver vazio.
  if(!busca) return;

  const clientes = (
    window.clientesVendaProdutoCache || []
  ).filter(cliente =>
    normalizar(cliente.nome).includes(busca)
  ).slice(0, 15);

  if(!clientes.length){
    resultados.textContent = "Nenhuma cliente encontrada.";
    return;
  }

  clientes.forEach(cliente => {

    const botao = document.createElement("button");

    botao.type = "button";

    botao.style.cssText = `
      display:block;
      width:100%;
      text-align:left;
      padding:10px;
      margin-top:4px;
    `;

    botao.textContent = cliente.nome
      + (cliente.telefone ? ` — ${cliente.telefone}` : "");

    botao.onclick = () =>
      selecionarClienteVendaProduto(cliente.id);

    resultados.appendChild(botao);
  });
}

function selecionarClienteVendaProduto(clienteId){

  const cliente = (
    window.clientesVendaProdutoCache || []
  ).find(item =>
    String(item.id) === String(clienteId)
  );

  if(!cliente) return;

  document.getElementById(
    "vendaProdutoCliente"
  ).value = cliente.id;

  document.getElementById(
    "vendaProdutoClienteBusca"
  ).value = cliente.nome;

  document.getElementById(
    "vendaProdutoClienteResultados"
  ).replaceChildren();
}
function adicionarServicoSequencia(){

  const area =
    document.getElementById("agServicosExtras");

  if(!area) return;

  if(document.getElementById("agendamentoId")?.value){
    return;
  }

  const linha = document.createElement("div");

  linha.className = "card ag-servico-extra";

  window.indiceServicoSequencia =
    (window.indiceServicoSequencia || 0) + 1;

  linha.dataset.indice =
    String(window.indiceServicoSequencia);

  linha.style.cssText =
    "padding:14px;margin-top:14px;";

  linha.innerHTML = `
    <strong data-seq="horario">
      Próximo serviço
    </strong>

    <label>Serviço</label>

    <input
      data-seq="busca"
      placeholder="Digite para buscar o serviço..."
      autocomplete="off"
      oninput="buscarServicoSequencia(this)"
    >

    <input
      data-seq="servico"
      type="hidden"
    >

    <div
      data-seq="resultados"
      class="resultado-busca"
    ></div>

    <div data-seq="pacote"></div>

    <div class="form-grid-2">

      <div>
        <label>Duração em minutos</label>

        <input
          data-seq="duracao"
          type="number"
          min="1"
          step="1"
          value="30"
          oninput="atualizarResumoServicosSequencia()"
        >
      </div>

      <div>
        <label>Valor</label>

        <input
          data-seq="valor"
          type="number"
          min="0"
          step="0.01"
          value="0"
          oninput="atualizarResumoServicosSequencia()"
        >
      </div>

      <div>
        <label>Desconto</label>

        <input
          data-seq="desconto"
          type="number"
          min="0"
          step="0.01"
          value="0"
          oninput="atualizarResumoServicosSequencia()"
        >
      </div>

      <div>
        <label>Tipo de desconto</label>

        <select
          data-seq="tipo"
          onchange="atualizarResumoServicosSequencia()"
        >
          <option value="valor">R$</option>
          <option value="porcentagem">%</option>
        </select>
      </div>

    </div>

    <p>
      Total deste serviço:
      <strong data-seq="total">R$ 0,00</strong>
    </p>

    <button
      type="button"
      onclick="
        this.closest('.ag-servico-extra').remove();
        atualizarResumoServicosSequencia();
      "
    >
      Remover serviço
    </button>
  `;

  area.appendChild(linha);

  atualizarResumoServicosSequencia();
}
function buscarServicoSequencia(campo){

  const linha =
    campo.closest(".ag-servico-extra");

  if(!linha) return;

  const campoServico =
    linha.querySelector('[data-seq="servico"]');

  const resultados =
    linha.querySelector('[data-seq="resultados"]');

  const areaPacote =
    linha.querySelector('[data-seq="pacote"]');

  // Ao editar o nome, exige selecionar o serviço novamente.
  campoServico.value = "";

  const pacoteMarcado =
    areaPacote.querySelector("input:checked");

  if(pacoteMarcado){
    pacoteMarcado.checked = false;
    alternarPacoteServicoSequencia(pacoteMarcado);
  }

  areaPacote.replaceChildren();
  resultados.replaceChildren();

  const normalizar = valor =>
    String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const termo = normalizar(campo.value);

  if(!termo){
    atualizarResumoServicosSequencia();
    return;
  }

  const encontrados = servicosAgendamentoCache
    .filter(servico =>
      normalizar(servico.nome).includes(termo)
    )
    .slice(0, 10);

  if(!encontrados.length){
    resultados.textContent =
      "Nenhum serviço encontrado.";
  }

  encontrados.forEach(servico => {

    const botao = document.createElement("button");

    botao.type = "button";

    botao.style.cssText = `
      display:block;
      width:100%;
      text-align:left;
      margin-top:4px;
      padding:10px;
    `;

    botao.textContent =
      `${servico.nome} — ${dinheiro(servico.valor)}`
      + ` • ${servico.duracao || 30} min`;

    botao.onclick = () => {

      campoServico.value = servico.id;
      campo.value = servico.nome;

      resultados.replaceChildren();

      linha.querySelector(
        '[data-seq="duracao"]'
      ).value = servico.duracao || 30;

      linha.querySelector(
        '[data-seq="valor"]'
      ).value = Number(servico.valor || 0).toFixed(2);

      linha.querySelector(
        '[data-seq="desconto"]'
      ).value = "0";

      atualizarResumoServicosSequencia();

      verificarPacoteDisponivel(linha);
    };

    resultados.appendChild(botao);
  });

  atualizarResumoServicosSequencia();
}
function lerServicosSequencia(){

  const valor = id =>
    document.getElementById(id)?.value;

  const primeiro = {
    servico_id: Number(valor("agServico")),
    nome: valor("agServicoBusca") || "Primeiro serviço",
    duracao: Number(valor("agDuracao")),
    valor: Number(valor("agValor")),
    desconto: Number(valor("agDesconto")),
    tipo_desconto: valor("agTipoDesconto") || "valor",
    checkboxPacote:
      document.getElementById("agUsarPacote")
  };

  const extras = Array.from(
    document.querySelectorAll(
      "#agServicosExtras .ag-servico-extra"
    )
  ).map(linha => {

    const ler = campo =>
      linha.querySelector(
        `[data-seq="${campo}"]`
      ).value;

    return {
      linha,
      servico_id: Number(ler("servico")),
      nome: ler("busca") || "Selecione o serviço",
      duracao: Number(ler("duracao")),
      valor: Number(ler("valor")),
      desconto: Number(ler("desconto")),
      tipo_desconto: ler("tipo"),

      checkboxPacote: linha.querySelector(
        '[data-seq="pacote"] input[type="checkbox"]'
      )
    };
  });

  return [primeiro, ...extras].map(item => {

    const descontoReal =
      item.tipo_desconto === "porcentagem"
        ? item.valor * item.desconto / 100
        : item.desconto;

    const total = Math.round(
      (
        Math.max(0, item.valor - descontoReal)
        + Number.EPSILON
      ) * 100
    ) / 100;

    return { ...item, total };
  });
}

function montarHorariosSequencia(horario, servicos){

  if(!/^\d{2}:\d{2}(:\d{2})?$/.test(horario || "")){
    throw new Error("Informe o horário inicial.");
  }

  const [hora, minuto] =
    horario.split(":").map(Number);

  if(hora > 23 || minuto > 59){
    throw new Error("Horário inicial inválido.");
  }

  let inicio = hora * 60 + minuto;

  const formatar = minutos => {
    const horas = Math.floor(minutos / 60);
    const minutosRestantes = minutos % 60;

    return String(horas).padStart(2, "0")
      + ":"
      + String(minutosRestantes).padStart(2, "0");
  };

  return servicos.map(item => {

    if(
      !Number.isInteger(item.duracao) ||
      item.duracao <= 0
    ){
      throw new Error(
        "Informe uma duração inteira e maior que zero em cada serviço."
      );
    }

    const fim = inicio + item.duracao;

    if(inicio >= 1440 || fim > 1440){
      throw new Error(
        "A sequência ultrapassa a meia-noite. Ajuste os horários ou as durações."
      );
    }

    const resultado = {
      ...item,
      horario: formatar(inicio),
      termino: formatar(fim)
    };

    inicio = fim;

    return resultado;
  });
}

function atualizarResumoServicosSequencia(){

  const area =
    document.getElementById("agResumoSequencia");

  if(!area) return;

  const itens = lerServicosSequencia();

  area.style.display =
    itens.length > 1 ? "block" : "none";

  area.replaceChildren();

  if(itens.length <= 1) return;

  try{

    const horarios = montarHorariosSequencia(
      document.getElementById("agHorario")?.value,
      itens
    );

    const titulo = document.createElement("strong");

    titulo.textContent = "Resumo dos atendimentos";
    area.appendChild(titulo);

    horarios.forEach(item => {

      if(item.linha){

        item.linha.querySelector(
          '[data-seq="horario"]'
        ).textContent =
          `${item.horario} às ${item.termino}`;

        item.linha.querySelector(
          '[data-seq="total"]'
        ).textContent = Number.isFinite(item.total)
          ? dinheiro(item.total)
          : "Valor inválido";
      }

      const descricao = document.createElement("p");

      descricao.textContent =
        `${item.horario} às ${item.termino}`
        + ` — ${item.nome} · ${dinheiro(item.total)}`;

      area.appendChild(descricao);
    });

    const total = horarios.reduce(
      (soma, item) => soma + item.total,
      0
    );

    const rodape = document.createElement("strong");

    rodape.textContent = `Total: ${dinheiro(total)}`;

    area.appendChild(rodape);

  }catch(erro){

    area.textContent = erro.message;
  }
}
function alternarPacoteServicoSequencia(checkbox){

  const linha =
    checkbox.closest(".ag-servico-extra");

  if(!linha) return;

  ["valor", "desconto"].forEach(nome => {

    const campo = linha.querySelector(
      `[data-seq="${nome}"]`
    );

    if(checkbox.checked){

      campo.dataset.valorAntesPacote =
        campo.value;

      campo.value = "0";

    }else{

      campo.value =
        campo.dataset.valorAntesPacote || "0";
    }

    campo.readOnly = checkbox.checked;
  });

  atualizarResumoServicosSequencia();
}
function erroDeHorarioOcupadoAgenda(erro){
  return erro?.code === "23P01" || (erro?.code === "P0001" && /^A sala .* j[aá] est[aá] ocupada nesse per[ií]odo\./i.test(erro.message || ""));
}

async function salvarAgendamentosEmSequencia(){

  if(window.salvandoSequenciaAgendamento) return;

  if(!pode("agenda_criar")){
    alert("Você não tem permissão para criar agendamentos.");
    return;
  }

  const ler = id =>
    document.getElementById(id)?.value;

  if(ler("agendamentoId")){
    alert("Edite os atendimentos já salvos individualmente.");
    return;
  }

  let controles = [];
  let gravado = false;

  try{

    const clienteId = Number(ler("agCliente"));
    const profissionalId = Number(ler("agProfissional"));
    const dataInicial = ler("agData");

    if(!clienteId || !profissionalId || !dataInicial){
      throw new Error(
        "Selecione a cliente, a profissional e a data."
      );
    }

    const itens = montarHorariosSequencia(
      ler("agHorario"),
      lerServicosSequencia()
    );

    for(const item of itens){

      const servicoExiste = servicosAgendamentoCache.some(
        servico =>
          String(servico.id) === String(item.servico_id)
      );

      if(!item.servico_id || !servicoExiste){
        throw new Error(
          "Selecione cada serviço nas opções de busca."
        );
      }

      if(
        !Number.isFinite(item.valor) ||
        item.valor < 0 ||
        !Number.isFinite(item.desconto) ||
        item.desconto < 0
      ){
        throw new Error(
          `Confira o valor e o desconto de ${item.nome}.`
        );
      }

      const limiteDesconto =
        item.tipo_desconto === "porcentagem"
          ? 100
          : item.valor;

      if(item.desconto > limiteDesconto){
        throw new Error(
          `O desconto de ${item.nome} ultrapassa o permitido.`
        );
      }

      const pacote = item.checkboxPacote;

      if(pacote?.checked){

        const pacoteValido =
          Number(pacote.dataset.clienteId) === clienteId &&
          Number(pacote.dataset.servicoId) === item.servico_id &&
          Number(pacote.dataset.pacoteClienteId) > 0 &&
          Number(pacote.dataset.pacoteSaldoId) > 0;

        if(!pacoteValido){
          throw new Error(
            "A cliente ou o serviço mudou. Selecione novamente o pacote correspondente."
          );
        }
      }
    }

    const repetir = Boolean(
      document.getElementById("agRepetir")?.checked
    );

    const repetirAte = ler("agRepetirAte");

    const intervalo = Number(
      ler("agIntervaloRepeticao") || 7
    );

    const inicio = new Date(
      dataInicial + "T00:00:00"
    );

    if(Number.isNaN(inicio.getTime())){
      throw new Error("Data inicial inválida.");
    }

    const fim = repetir
      ? new Date(repetirAte + "T00:00:00")
      : new Date(inicio);

    if(repetir){

      if(!pode("agenda_recorrencia")){
        throw new Error(
          "Você não tem permissão para repetir agendamentos."
        );
      }

      if(
        !repetirAte ||
        !Number.isInteger(intervalo) ||
        intervalo <= 0 ||
        Number.isNaN(fim.getTime()) ||
        fim <= inicio
      ){
        throw new Error(
          "Confira o intervalo e a data final da repetição."
        );
      }
    }

    const recorrencias = itens.map(() =>
      repetir ? gerarIdRecorrencia() : null
    );

    const registros = [];

    for(
      let dia = new Date(inicio);
      dia <= fim;
      dia.setDate(
        dia.getDate() + (repetir ? intervalo : 1)
      )
    ){

      itens.forEach((item, indice) => {

        const pacote = item.checkboxPacote;
        const usarPacote = Boolean(pacote?.checked);

        const registro = {
          unidade_id: unidadeAtualId,
          cliente_id: clienteId,
          profissional_id: profissionalId,

          data: formatarDataISO(dia),
          horario: item.horario,
          servico_id: item.servico_id,
          duracao: item.duracao,

          valor: item.valor,
          desconto: item.desconto,
          tipo_desconto: item.tipo_desconto,
          total: item.total,

          status: repetir
            ? "Agendado"
            : ler("agStatus"),

          observacoes:
            (ler("agObservacoes") || "").trim(),

          usar_pacote: usarPacote,

          pacote_cliente_id: usarPacote
            ? Number(pacote.dataset.pacoteClienteId)
            : null,

          pacote_saldo_id: usarPacote
            ? Number(pacote.dataset.pacoteSaldoId)
            : null
        };

        if(repetir){

          Object.assign(registro, {
            recorrencia_id: recorrencias[indice],
            recorrencia_ativa: true,
            recorrencia_frequencia: "personalizada",
            recorrencia_intervalo_dias: intervalo,
            recorrencia_ate: repetirAte
          });
        }

        registros.push(registro);
      });
    }

    const nomeCliente =
      ler("agClienteBusca") || "Cliente";

    const botaoSalvar = document.querySelector(
      'button[onclick="salvarAgendamento()"]'
    );

    const container = botaoSalvar?.parentElement;

    controles = Array.from(
      container?.querySelectorAll(
        "input, select, textarea, button"
      ) || []
    ).map(elemento => ({
      elemento,
      disabled: elemento.disabled
    }));

    window.salvandoSequenciaAgendamento = true;

    controles.forEach(({ elemento }) => {
      elemento.disabled = true;
    });

    const confirmados = [];
    const pulados = [];
    let interrompido = null;
    const porDia = new Map();
    for(const registro of registros){
      if(!porDia.has(registro.data)) porDia.set(registro.data, []);
      porDia.get(registro.data).push(registro);
    }
    for(const [dia, lote] of porDia){
      let erro;
      try{
        // Cada dia é um lote atômico: nenhum serviço daquele dia fica pela metade.
        ({error:erro} = await supabaseClient.from("agendamentos").insert(lote));
      }catch(e){erro=e;}
      if(!erro){confirmados.push(...lote);gravado=true;continue;}
      const horario = lote.map(r=>String(r.horario).slice(0,5)).join(", ");
      const ocorrencia = formatarDataComanda(dia)+" — "+horario;
      if(repetir && erroDeHorarioOcupadoAgenda(erro)){
        pulados.push(ocorrencia);
        continue;
      }
      interrompido = ocorrencia+": "+(erro.message||"Falha na gravação.");
      break;
    }
    const mensagem = [
      confirmados.length+" agendamento(s) confirmado(s) pelo sistema.",
      ...pulados.map(item=>"Dia pulado — horário ocupado: "+item),
      interrompido ? "Gravação interrompida em "+interrompido+" Confira a data na agenda antes de tentar novamente." : ""
    ].filter(Boolean).join("\n");
    if(!gravado){alert(mensagem);return;}
    dataAgenda = new Date(confirmados[0].data + "T00:00:00");
    fecharModal();
    alert(mensagem);

    try{

      atualizarTextoDataAgenda();
      await carregarAgenda();

      await registrarHistoricoOperacao(
        "criacao_agendamentos_sequenciais",
        String(clienteId),
        `Agendamentos em sequência - ${nomeCliente}`,
        {
          cliente_id: clienteId,
          profissional_id: profissionalId,
          quantidade: confirmados.length,
          agendamentos: confirmados,
          datas_puladas: pulados,
          recorrente: repetir,
          repetir_ate: repetir ? repetirAte : null
        }
      );

    }catch(erroAtualizacao){

      console.error(
        "Agendamentos salvos; erro ao atualizar a tela ou o histórico:",
        erroAtualizacao
      );

      alert(
        "Os agendamentos foram salvos. Atualize a agenda para conferir."
      );
    }

  }catch(erro){

    console.error(
      "Erro na sequência de agendamentos:",
      erro
    );

    if(!gravado){
      alert(
        erro?.message ||
        "Não foi possível salvar os agendamentos."
      );
    }

  }finally{

    window.salvandoSequenciaAgendamento = false;

    controles.forEach(({ elemento, disabled }) => {
      elemento.disabled = disabled;
    });
  }
}
