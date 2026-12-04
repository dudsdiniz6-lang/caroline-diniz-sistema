// Consulta da comanda vinculada a cada lançamento de débito, sem alterações financeiras.
(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const idValido = id => /^[1-9][0-9]*$/.test(String(id));
  const dataBR = d => d ? String(d).slice(0,10).split('-').reverse().join('/') : 'Data não informada';
  const comandaDoDebito = p => ['COMANDA','PACOTE'].includes(String(p.origem || '').trim().toUpperCase()) && idValido(p.origem_id) ? String(p.origem_id) : null;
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
        const lote = await supabaseClient.from('comandas').select('id,data,status,total,subtotal,desconto,cancelada,agendamento_id,comanda_itens(servico_id,descricao,quantidade,valor)').eq('cliente_id',clienteId).eq('unidade_id',unidadeAtualId).in('id',ids.slice(p,p+100));
        if (lote.error) { erroComandas = true; continue; }
        for (const c of lote.data || []) if (c.cancelada !== true && !/^cancelad[ao]$/i.test(String(c.status || '').trim())) comandas.set(String(c.id),c);
      }
      const pacotes = new Map();
      const semItens = [...comandas.values()].filter(c=>!c.comanda_itens?.length).map(c=>c.id);
      for (let p=0;p<semItens.length;p+=100) {
        const lote=await supabaseClient.from('pacotes_clientes').select('comanda_id,pacotes(nome)').eq('cliente_id',clienteId).in('comanda_id',semItens.slice(p,p+100));
        for (const x of lote.data || []) if(x.pacotes?.nome){const k=String(x.comanda_id);if(!pacotes.has(k))pacotes.set(k,[]);pacotes.get(k).push(x.pacotes.nome);}
      }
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
