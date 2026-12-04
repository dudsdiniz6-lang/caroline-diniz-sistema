// Consulta da comanda vinculada a cada lançamento de débito, sem alterações financeiras.
(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const idValido = id => /^[1-9][0-9]*$/.test(String(id));
  const dataBR = d => d ? String(d).slice(0,10).split('-').reverse().join('/') : 'Data não informada';
  const comandaDoDebito = p => ['COMANDA','PACOTE'].includes(String(p.origem || '').trim().toUpperCase()) && idValido(p.origem_id) ? String(p.origem_id) : null;
  const vendaPacote = c => !c.agendamento_id && String(c.forma_origem || '').trim().toLowerCase() === 'pacote';
  const pacotesDaComanda = async (c, clienteId, unidade) => {
    const compra = supabaseClient.from('pacotes_clientes');
    const direta = await compra.select('id,pacotes(nome)').eq('cliente_id',clienteId).eq('comanda_id',c.id);
    if(direta.error) return [];
    if(direta.data?.length) return direta.data.map(p=>p.pacotes?.nome).filter(Boolean);
    if(!vendaPacote(c) || !/^\d{4}-\d{2}-\d{2}$/.test(c.data || '')) return [];
    const [possiveis, vendas] = await Promise.all([
      supabaseClient.from('pacotes_clientes').select('id,comanda_id,pacotes(nome)').eq('cliente_id',clienteId).eq('data_compra',c.data),
      supabaseClient.from('comandas').select('id,forma_origem,agendamento_id').eq('cliente_id',clienteId).eq('unidade_id',unidade).eq('data',c.data).is('agendamento_id',null)
    ]);
    if(possiveis.error || vendas.error || possiveis.data?.length !== 1 || vendas.data?.filter(vendaPacote).length !== 1) return [];
    const pacote=possiveis.data[0];
    return pacote.comanda_id == null && pacote.pacotes?.nome ? [pacote.pacotes.nome] : [];
  };
  // Índice de nomes por comanda; a busca usa o mesmo nome apresentado no cartão.
  const nomesPacotesNaLista = async (comandas, unidade) => {
    const nomes = new Map(), candidatas = comandas.filter(c=>vendaPacote(c) && c.cliente_id);
    const porId = new Map(candidatas.map(c=>[String(c.id),c]));
    const comVinculo = new Set();
    const chave = (id,data) => String(id)+'/'+data;
    for(let i=0;i<candidatas.length;i+=80){
      const lote=candidatas.slice(i,i+80);
      const direta=await supabaseClient.from('pacotes_clientes').select('cliente_id,comanda_id,pacotes(nome)').in('comanda_id',lote.map(c=>c.id));
      if(direta.error)continue;
      for(const p of direta.data||[]){
        const id=String(p.comanda_id), c=porId.get(id);
        if(!c || String(c.cliente_id)!==String(p.cliente_id))continue;
        comVinculo.add(id);
        if(p.pacotes?.nome) nomes.set(id,[...(nomes.get(id)||[]),p.pacotes.nome]);
      }
      const antigas=lote.filter(c=>!comVinculo.has(String(c.id)) && /^\d{4}-\d{2}-\d{2}$/.test(c.data||''));
      if(!antigas.length)continue;
      const clientes=[...new Set(antigas.map(c=>c.cliente_id))], datas=[...new Set(antigas.map(c=>c.data))];
      const [compras,vendas]=await Promise.all([
        supabaseClient.from('pacotes_clientes').select('cliente_id,data_compra,comanda_id,pacotes(nome)').in('cliente_id',clientes).in('data_compra',datas),
        supabaseClient.from('comandas').select('id,cliente_id,data,forma_origem,agendamento_id').eq('unidade_id',unidade).is('agendamento_id',null).in('cliente_id',clientes).in('data',datas)
      ]);
      if(compras.error||vendas.error||(compras.data||[]).length>=1000||(vendas.data||[]).length>=1000)continue;
      const indexar=(itens, campo)=>{const m=new Map();for(const x of itens){const k=chave(x.cliente_id,x[campo]);m.set(k,[...(m.get(k)||[]),x]);}return m;};
      const porCompra=indexar(compras.data||[],'data_compra'), porVenda=indexar((vendas.data||[]).filter(vendaPacote),'data');
      for(const c of antigas){
        const k=chave(c.cliente_id,c.data), p=porCompra.get(k)||[], v=porVenda.get(k)||[];
        if(p.length===1&&v.length===1&&String(v[0].id)===String(c.id)&&p[0].comanda_id==null&&p[0].pacotes?.nome)nomes.set(String(c.id),[p[0].pacotes.nome]);
      }
    }
    return nomes;
  };
  const normalizarBusca = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  let listaComandasVersao=0;
  window.carregarComandas = async function(){
  if(!pode("comandas_visualizar"))return;
  const versao=++listaComandasVersao, unidade=unidadeAtualId;

  const lista =
    document.getElementById("listaComandas");

  if(!lista) return;

  lista.innerHTML = "Carregando comandas...";

  const busca=normalizarBusca(document.getElementById("buscaComanda")?.value);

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
      agendamento_id,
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
    .eq("unidade_id", unidade)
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

  if(versao!==listaComandasVersao || unidade!==unidadeAtualId)return;
  if(error){

    console.error(
      "Erro ao carregar comandas:",
      error
    );

    lista.innerHTML = `
      <div class="card">
        Erro ao carregar comandas:
        ${esc(error.message || "")}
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

const nomesPacotes=await nomesPacotesNaLista(comandas,unidade).catch(()=>new Map());
if(versao!==listaComandasVersao || unidade!==unidadeAtualId)return;
const titulos=c=>[...new Set([...(c.comanda_itens||[]).map(x=>x.descricao).filter(Boolean),...(nomesPacotes.get(String(c.id))||[])])];

if(busca){

    comandas = comandas.filter(comanda => {

      const cliente=normalizarBusca(comanda.clientes?.nome);
      const servicos=normalizarBusca(titulos(comanda).join(" "));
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

      const servicos=titulos(comanda).join(", ") || (vendaPacote(comanda) ? "Venda de pacote — nome sem vínculo confirmado" : "Sem itens");

      html.push(`

        <div class="card">

          <h3>
            Comanda #${comanda.id}
          </h3>

          <p>
            Cliente:
            <strong>
              ${esc(comanda.clientes?.nome || "-")}
            </strong>
          </p>

          <p>
            Serviço:
            <strong>
              ${esc(servicos)}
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
              ${esc(comanda.status || "Aberta")}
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

};
  const abrirComandaOriginal = window.abrirComanda;
  if(typeof abrirComandaOriginal==='function') window.abrirComanda = async function(id,...args){
    const retorno = await abrirComandaOriginal.call(this,id,...args);
    if(!idValido(id)) return retorno;
    const modal=document.getElementById('modalConteudo');
    const titulo=modal?.querySelector('h2');
    if(titulo?.textContent.trim()!=='Comanda #'+id)return retorno;
    const vazio=[...modal.querySelectorAll('p')].find(p=>p.textContent.trim()==='Nenhum item lançado.');
    if(!vazio)return retorno;
    try{
      const {data:c,error}=await supabaseClient.from('comandas').select('id,cliente_id,unidade_id,data,forma_origem,agendamento_id').eq('id',id).eq('unidade_id',unidadeAtualId).maybeSingle();
      if(error || !c || !c.cliente_id)return retorno;
      const nomes=await pacotesDaComanda(c,c.cliente_id,c.unidade_id);
      if(vazio.isConnected && titulo.isConnected && (nomes.length || vendaPacote(c))){
        if(!nomes.length) vazio.textContent='Venda de pacote — nome sem vínculo confirmado.';
        else vazio.outerHTML='<div class="card"><small>PACOTE</small><ul>'+nomes.map(nome=>'<li><strong>'+esc(nome)+'</strong></li>').join('')+'</ul></div>';
      }
    }catch(error){console.error('Erro ao consultar pacote da comanda',error);}
    return retorno;
  };
  const htmlItens = (itens, pacotes, nomes, servicoAgenda) => {
    if (!itens.length && !pacotes.length && !servicoAgenda) return '<p>Nenhum item registrado na comanda.</p>';
    const linhas = itens.length ? itens.map(i => [nomes.get(String(i.servico_id)) || i.descricao || 'Item sem nome registrado',Number(i.quantidade || 1),i.valor]) : pacotes.length ? pacotes.map(nome => [nome,1,null]) : [[servicoAgenda,1,null]];
    if (itens.length && servicoAgenda && !itens.some(i=>i.servico_id || String(i.descricao || '').trim() === servicoAgenda)) linhas.unshift([servicoAgenda,1,null]);
    return '<p><strong>Serviços e itens</strong></p><ul style="margin:8px 0;padding-left:20px">'+linhas.map(([nome,qtd,valor])=>'<li>'+esc(nome)+(qtd>1?' × '+qtd:'')+(valor==null?'':' — '+esc(dinheiro(valor)))+'</li>').join('')+'</ul>';
  };
  window.abrirDetalhesPendenciasCliente = async function(clienteId) {
    if (!idValido(clienteId) || !pode('caixa_visualizar') || !pode('financeiro_clientes_visualizar') || !pode('financeiro_clientes_pendencias')) return;
    try {
      const [cliente, pendencias] = await Promise.all([
        supabaseClient.from('clientes').select('id,nome').eq('id',clienteId).maybeSingle(),
        supabaseClient.from('financeiro_lancamentos').select('id,data,valor,origem,origem_id').eq('cliente_id',clienteId).eq('unidade_id',unidadeAtualId).eq('tipo','PENDENCIA').eq('status','ATIVO').order('data').order('id')
      ]);
      if (cliente.error || pendencias.error) throw cliente.error || pendencias.error;
      const debitos = pendencias.data || [];
      if (!debitos.length) { alert('Nenhuma pendência encontrada.'); return; }
      const ids = [...new Set(debitos.map(comandaDoDebito).filter(Boolean))];
      const comandas = new Map(); let erroComandas = false;
      for (let p=0;p<ids.length;p+=100) {
        const lote = await supabaseClient.from('comandas').select('id,data,status,total,subtotal,desconto,cancelada,forma_origem,agendamento_id,comanda_itens(servico_id,descricao,quantidade,valor)').eq('cliente_id',clienteId).eq('unidade_id',unidadeAtualId).in('id',ids.slice(p,p+100));
        if (lote.error) { erroComandas = true; continue; }
        for (const c of lote.data || []) if (c.cancelada !== true && !/^cancelad[ao]$/i.test(String(c.status || '').trim())) comandas.set(String(c.id),c);
      }
      const pacotes = new Map();
      const candidatas=[...comandas.values()].filter(c=>vendaPacote(c)||!c.comanda_itens?.length);
      for(let i=0;i<candidatas.length;i+=8) await Promise.all(candidatas.slice(i,i+8).map(async c=>pacotes.set(String(c.id),await pacotesDaComanda(c,clienteId,unidadeAtualId))));
      const servicoPorAgendamento = new Map();
      const agIds = [...new Set([...comandas.values()].map(c=>c.agendamento_id).filter(Boolean))];
      for(let i=0;i<agIds.length;i+=100){
        const r=await supabaseClient.from('agendamentos').select('id,servico_id').eq('cliente_id',clienteId).eq('unidade_id',unidadeAtualId).in('id',agIds.slice(i,i+100));
        for(const a of r.data || [])servicoPorAgendamento.set(String(a.id),a.servico_id);
      }
      const idsServicos=[...new Set([...servicoPorAgendamento.values(),...[...comandas.values()].flatMap(c=>(c.comanda_itens||[]).map(i=>i.servico_id))].filter(Boolean))];
      const nomes=new Map();
      for(let i=0;i<idsServicos.length;i+=100){
        const r=await supabaseClient.from('servicos').select('id,nome').in('id',idsServicos.slice(i,i+100));
        for(const item of r.data || [])if(item.nome)nomes.set(String(item.id),item.nome);
      }
      const total=debitos.reduce((t,p)=>t+Number(p.valor||0),0);
      const cards=debitos.map(p=>{
        const chave=comandaDoDebito(p), c=comandas.get(chave);
        const itens=c ? htmlItens(c.comanda_itens || [],pacotes.get(chave) || [],nomes,nomes.get(String(servicoPorAgendamento.get(String(c.agendamento_id))))) : '';
        return '<div class="card" style="margin-bottom:10px"><h3>'+esc(dataBR(p.data))+'</h3><p>Valor em aberto: <strong>'+esc(dinheiro(p.valor))+'</strong></p>'+(c ? '<p><strong>Comanda #'+esc(c.id)+'</strong></p>'+itens+'<details><summary style="cursor:pointer">Ver detalhes da comanda</summary><p>Data: '+esc(dataBR(c.data))+' · Status: '+esc(c.status || 'Não informado')+'</p><p>Subtotal: '+esc(dinheiro(c.subtotal))+' · Desconto: '+esc(dinheiro(c.desconto))+' · Total da comanda: <strong>'+esc(dinheiro(c.total))+'</strong></p></details>' : '<p>'+(chave?(erroComandas?'Não foi possível carregar a comanda vinculada.':'Comanda vinculada não encontrada ou cancelada.'):'Este débito não tem uma comanda vinculada.')+'</p>')+'</div>';
      }).join('');
      abrirModal('<h2>Detalhes das pendências</h2><p><strong>Cliente:</strong> '+esc(cliente.data?.nome || '—')+'</p><p><strong>Total em aberto:</strong> '+esc(dinheiro(total))+'</p><hr>'+cards+'<button type="button" class="principal" onclick="abrirReceberPendenciasCliente(&quot;'+String(clienteId)+'&quot;)">Receber</button> <button type="button" onclick="fecharModal()">Fechar</button>');
    } catch (error) {
      console.error('Erro ao consultar pendências vinculadas:',error);
      alert('Não foi possível carregar os detalhes das pendências.');
    }
  };
})();
