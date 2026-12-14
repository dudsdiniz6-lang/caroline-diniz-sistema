// Buscas sem acentos. Preserva os nomes cadastrados e a paginação de clientes.
(() => {
  const normalizarBusca = valor => String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const escaparBusca = valor => String(valor ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.carregarAgenda = async function(){

  atualizarTextoDataAgenda();

  const grade = document.getElementById("agendaGrade");
  if(!grade) return;

  grade.innerHTML = "Carregando agenda...";

  const busca = normalizarBusca(document.getElementById("buscaAgenda")?.value);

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
      normalizarBusca(item.clientes?.nome).includes(busca) || normalizarBusca(item.servicos?.nome).includes(busca)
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

                  // Usa a mesma origem e escala dos horários da grade.
                  const inicioGrade = horarioParaMinutos(horarios[0] || '00:00');
                  const pxPorMinuto = alturaBlocoAgenda / 30;
                  const top = Math.max(0,
                    (horarioParaMinutos(horarioInicio) - inicioGrade) * pxPorMinuto);
                  const bottom = Math.min(alturaAgenda,
                    (horarioParaMinutos(horarioFim) - inicioGrade) * pxPorMinuto);

                  if (!(bottom > top)) return '';

                  return `
                    <div
                      class="agenda-bloqueio-card"
                      style="
                        top:${top}px;
                        height:${bottom - top}px;
                        left:0;
                        right:0;
                        box-sizing:border-box;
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

                  const inicioMin = horarioParaMinutos(horario);
                  const fimMin = inicioMin + duracao;
                  const encostaAntes = bloqueiosProf.some(b =>
                    horarioParaMinutos(String(b.horario_fim).slice(0, 5)) === inicioMin);
                  const encostaDepois = bloqueiosProf.some(b =>
                    horarioParaMinutos(String(b.horario_inicio).slice(0, 5)) === fimMin);
                  const encostaBloqueio = encostaAntes || encostaDepois;
                  const inicioGrade = horarioParaMinutos(horarios[0] || '00:00');
                  const pxPorMinuto = alturaBlocoAgenda / 30;
                  const top = encostaBloqueio
                    ? Math.max(0, (inicioMin - inicioGrade) * pxPorMinuto)
                    : calcularTopAgenda(horario);
                  const alturaExata = Math.max(0,
                    Math.min(alturaAgenda, (fimMin - inicioGrade) * pxPorMinuto) - top);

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
                        top:${encostaBloqueio ? top : top + 4}px;
                        height:${encostaBloqueio ? alturaExata : altura}px;
                        ${encostaBloqueio ? "margin-block:0;box-sizing:border-box;" : ""}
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
};

window.carregarClientes = async function(pagina = 0){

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
  const termo = normalizarBusca(busca)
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
        `nome_busca_sem_acentos.ilike.%${termo}%,telefone.ilike.%${termo}%`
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

        ${pode("clientes_visualizar") && pode("pacotes_visualizar") ? `
          <button type="button" onclick="abrirPacotesAtivosCliente(${Number(cliente.id)})">Pacotes ativos</button>
        ` : ""}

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
};

window.carregarProfissionais = async function(){

  const lista = document.getElementById("listaProfissionais");

  if(!lista) return;

  let campo=document.getElementById('buscaProfissionalSemAcentos');
  if(!campo){
    campo=document.createElement('input');campo.id='buscaProfissionalSemAcentos';campo.type='search';
    campo.placeholder='Pesquisar profissional…'; campo.setAttribute('aria-label','Pesquisar profissional');campo.style.cssText='display:block;width:min(100%,320px);margin-bottom:14px';lista.before(campo);
  }
  const filtrar=()=>{
    const termo=normalizarBusca(campo.value);let quantidade=0;
    for(const c of lista.querySelectorAll('[data-busca-profissional]')){const mostrar=normalizarBusca(c.dataset.buscaProfissional).includes(termo);c.hidden=!mostrar;c.style.display=mostrar?'':'none';if(mostrar)quantidade++;}
    const aviso=lista.querySelector('[data-vazio-busca]');if(aviso)aviso.hidden=quantidade>0;
  };
  campo.oninput=filtrar;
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
      <div class="card" data-busca-profissional="${escaparBusca([profissional.nome,profissional.especialidade,profissional.telefone].filter(Boolean).join(" "))}">
        <h3>${escaparBusca(profissional.nome)}</h3>
        <p>${escaparBusca(profissional.especialidade)}</p>
        <small>${escaparBusca(profissional.telefone)}</small>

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

  const aviso=document.createElement('p');aviso.dataset.vazioBusca='';aviso.textContent='Nenhum profissional encontrado.';lista.append(aviso);filtrar();
};

window.carregarServicos = async function(mantereFoco = false){

  const lista =
    document.getElementById("listaServicos");

  if(!lista) return;

  // Guarda os filtros ANTES de recriar o HTML
  const categoriaFiltro =
    document.getElementById("filtroCategoriaServico")
      ?.value || "";

  const campoBusca =
    document.getElementById("buscaServico");

  const buscaOriginal =
    campoBusca?.value || "";

  const busca = normalizarBusca(buscaOriginal);

  const categorias =
    await carregarCategoriasServico();

  let query = supabaseClient
    .from("servicos")
    .select(`
      *,
      categorias_servicos(nome)
    `)
    .eq("ativo", true)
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

      const nome = normalizarBusca(servico.nome);
      const categoria = normalizarBusca(servico.categorias_servicos?.nome || servico.categoria);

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
        value="${escaparBusca(buscaOriginal)}"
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

};
  window.filtrarClientesAgendamento = function(){
    const busca=normalizarBusca(document.getElementById('agClienteBusca')?.value), r=document.getElementById('resultadoBuscaClientesAgendamento');
    if(!r)return;
    r.replaceChildren();
    if(busca.length<2)return;
    for(const c of (window.clientesAgendamentoCache||[]).filter(c=>normalizarBusca(c.nome).includes(busca)||String(c.telefone||'').includes(busca)).slice(0,10)){
      const item=document.createElement('div'), nome=document.createElement('strong'), tel=document.createElement('small');
      item.className='item-busca';nome.textContent=c.nome;tel.textContent=c.telefone||'';item.append(nome,tel);
      item.onclick=()=>selecionarClienteAgendamento(c.id,c.nome);r.append(item);
    }
  };
  // Seletor do serviço principal no modal da Agenda.
  window.filtrarServicosAgendamento = function(){
    const termo=normalizarBusca(document.getElementById('agServicoBusca')?.value);
    const resultado=document.getElementById('resultadoBuscaServicosAgendamento');
    if(!resultado)return;
    resultado.replaceChildren();
    if(!termo)return;
    const filtrados=servicosAgendamentoCache.map(servico=>({servico,nome:normalizarBusca(servico.nome)}))
      .filter(x=>x.nome.includes(termo))
      .sort((a,b)=>Number(b.nome===termo)-Number(a.nome===termo))
      .slice(0,10);
    for(const {servico} of filtrados){
      const item=document.createElement('div'), nome=document.createElement('strong'), detalhes=document.createElement('small');
      item.className='item-busca';nome.textContent=servico.nome;
      detalhes.textContent=dinheiro(servico.valor)+' • '+(servico.duracao || 30)+' min';
      item.onclick=()=>selecionarServicoAgendamento(servico.id);item.append(nome,detalhes);resultado.append(item);
    }
  };
  window.abrirPacotesAtivosCliente = async function(clienteId){
    if(!/^[1-9][0-9]*$/.test(String(clienteId)) || !pode('clientes_visualizar') || !pode('pacotes_visualizar'))return;
    const unidade=unidadeAtualId;
    abrirModal('<h2>Pacotes ativos</h2><div data-pacotes-ativos-cliente role="status">Consultando pacotes…</div><button type="button" onclick="fecharModal()">Fechar</button>');
    const alvo=document.querySelector('#modalConteudo [data-pacotes-ativos-cliente]');
    if(!alvo)return;
    const inserir=(pai,tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;pai.append(n);return n;};
    try{
      const cli=await supabaseClient.from('clientes').select('nome').eq('id',clienteId).eq('unidade_id',unidade).maybeSingle();
      if(cli.error)throw cli.error;
      if(!alvo.isConnected||unidade!==unidadeAtualId)return;
      if(!cli.data){alvo.textContent='Cliente não localizada nesta unidade.';return;}
      const hoje=formatarDataISO(new Date());
      const {data,error}=await supabaseClient.from('pacotes_clientes')
        .select('id,validade,pacotes(nome),pacotes_saldos(quantidade_total,quantidade_usada,cancelado,servicos(nome))')
        .eq('cliente_id',clienteId).eq('ativo',true).eq('status','Ativo').gte('validade',hoje).order('validade').order('id');
      if(error)throw error;
      if(!alvo.isConnected||unidade!==unidadeAtualId||!pode('clientes_visualizar')||!pode('pacotes_visualizar'))return;
      alvo.replaceChildren();
      inserir(alvo,'p','Cliente: '+cli.data.nome);
      const ativos=(data||[]).map(p=>({p,saldos:(p.pacotes_saldos||[]).filter(s=>s.cancelado!==true)})).filter(x=>x.saldos.some(s=>Number(s.quantidade_total||0)-Number(s.quantidade_usada||0)>0));
      if(!ativos.length){inserir(alvo,'p','Nenhum pacote ativo com sessões restantes.');return;}
      for(const {p,saldos} of ativos){
        const card=document.createElement('article');card.className='card';card.style.margin='12px 0';alvo.append(card);
        inserir(card,'h3',p.pacotes?.nome||'Pacote');
        inserir(card,'p','Válido até '+String(p.validade).slice(0,10).split('-').reverse().join('/'));
        const lista=document.createElement('ul');lista.style.cssText='margin:8px 0 0;padding-left:20px';card.append(lista);
        for(const s of saldos){
          const total=Number(s.quantidade_total||0),restante=Math.max(0,total-Number(s.quantidade_usada||0));
          inserir(lista,'li',(s.servicos?.nome||'Serviço')+' — '+restante+' de '+total+' '+(total===1?'sessão restante':'sessões restantes'));
        }
      }
    }catch(e){if(alvo.isConnected)alvo.textContent='Não foi possível consultar os pacotes. Tente novamente.';console.error('Consulta de pacotes da cliente:',e);}
  };
})();
