// Visão de leitura por profissional: não altera a agenda diária.
(() => {
  const iniciar = () => {
    const topo = document.querySelector('#tela-agenda .agenda-acoes-topo');
    if (!topo || !window.HTMLDialogElement || topo.querySelector('[data-agenda-profissional]')) return;
    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.dataset.agendaProfissional = '';
    abrir.textContent = 'Agenda por profissional';
    abrir.hidden = true;
    topo.append(abrir);
    const painel = document.createElement('dialog');
    painel.setAttribute('aria-labelledby', 'agenda-prof-titulo');
    painel.style.cssText = 'width:min(1180px,94vw);max-width:94vw;max-height:90vh;border:1px solid #ddd;border-radius:14px;padding:18px;color:#222';
    painel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 id="agenda-prof-titulo">Agenda por profissional</h2><button type="button" data-fechar>Fechar</button></div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0"><label>Profissional <select data-pessoa></select></label><label>Visualização <select data-modo><option value="semana">Semanal</option><option value="mes">Mensal</option></select></label><button type="button" data-anterior>Anterior</button><button type="button" data-hoje>Hoje</button><button type="button" data-proximo>Próximo</button><strong data-periodo></strong></div><div data-status role="status"></div><div data-cal style="overflow-x:auto"></div>';
    document.body.append(painel);
    const el = nome => painel.querySelector('[data-' + nome + ']');
    const pessoa = el('pessoa'), modo = el('modo'), cal = el('cal'), estado = el('status');
    const dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
    const meses = new Intl.DateTimeFormat('pt-BR', { month:'long', year:'numeric', timeZone:'UTC' });
    const iso = d => d.toISOString().slice(0,10);
    const dia = s => new Date(s + 'T00:00:00Z');
    const somar = (d,n) => { const r = new Date(d); r.setUTCDate(r.getUTCDate()+n); return r; };
    const segunda = d => somar(d, -((d.getUTCDay()+6)%7));
    const inicioMes = (d,n=0) => new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1));
    const hoje = () => dia(formatarDataISO(new Date()));
    let ref, pessoas = [], pedido = 0;
    const podeAbrir = () => Boolean(usuarioLogado && pode('agenda_visualizar') &&
      (pode('agenda_ver_todos') || (pode('agenda_ver_propria') && usuarioLogado.profissional_id != null)));
    const permitido = id => podeAbrir() && (pode('agenda_ver_todos') || String(usuarioLogado.profissional_id) === String(id));
    const atualizarAtalho = () => {
      abrir.hidden = !podeAbrir();
      abrir.style.display = abrir.hidden ? 'none' : '';
      if (abrir.hidden && painel.open) painel.close();
    };
    const carregarAgendaDiaria = window.carregarAgenda;
    if (typeof carregarAgendaDiaria === 'function') {
      window.carregarAgenda = function (...args) {
        atualizarAtalho();
        return carregarAgendaDiaria.apply(this, args);
      };
    }
    atualizarAtalho();
    const buscar = async () => {
      const numero = ++pedido, id = pessoa.value;
      cal.replaceChildren();
      el('periodo').textContent = '';
      if (!painel.open || !id || !pessoas.some(p => String(p.id) === id) || !permitido(id)) {
        estado.textContent = 'Nenhum profissional disponível.'; return;
      }
      const mensal = modo.value === 'mes';
      const inicio = mensal ? inicioMes(ref) : segunda(ref);
      const fim = mensal ? inicioMes(ref,1) : somar(inicio,7);
      const br = d => iso(d).split('-').reverse().join('/');
      el('periodo').textContent = mensal ? meses.format(inicio) : br(inicio) + ' a ' + br(somar(fim,-1));
      estado.textContent = 'Carregando agendamentos…';
      try {
        const grupos = new Map();
        for (let pos=0;;pos+=500) {
          const {data,error} = await supabaseClient.from('agendamentos')
            .select('id,data,horario,status,clientes(nome),servicos(nome)')
            .eq('profissional_id',id).eq('unidade_id',unidadeAtualId)
            .gte('data',iso(inicio)).lt('data',iso(fim))
            .order('data').order('horario').order('id').range(pos,pos+499);
          if (numero !== pedido || !painel.open || !permitido(id)) return;
          if (error) throw error;
          for (const a of data || []) {
            if (['cancelado','cancelada'].includes(String(a.status || '').trim().toLowerCase())) continue;
            if (!grupos.has(a.data)) grupos.set(a.data,[]);
            grupos.get(a.data).push(a);
          }
          if (!data || data.length < 500) break;
        }
        const grade = document.createElement('div');
        grade.style.cssText = 'display:grid;grid-template-columns:repeat(7,minmax(116px,1fr));gap:6px;min-width:850px';
        for (const nome of dias) {
          const cab = document.createElement('strong'); cab.textContent = nome; grade.append(cab);
        }
        for (let d=segunda(inicio); d<fim || d.getUTCDay()!==1; d=somar(d,1)) {
          const cel = document.createElement('div');
          cel.style.cssText = 'min-height:95px;padding:7px;border:1px solid #e6e6e6;border-radius:8px;overflow-wrap:anywhere';
          grade.append(cel);
          if (d<inicio || d>=fim) { cel.style.background='#fafafa'; continue; }
          const dataCel = document.createElement('strong'); dataCel.textContent=br(d).slice(0,5); cel.append(dataCel);
          const itens = grupos.get(iso(d)) || [];
          const lista = document.createElement('div'); cel.append(lista);
          const render = n => {
            lista.replaceChildren();
            for (const a of itens.slice(0,n)) {
              const card = document.createElement('div');
              card.style.cssText='background:#f7f7f7;border-radius:5px;padding:5px;margin-top:5px;font-size:13px';
              const cliente = document.createElement('strong');
              cliente.textContent=(a.horario ? String(a.horario).slice(0,5)+' · ' : '') + (a.clientes?.nome || 'Cliente não informado');
              const servico = document.createElement('div'); servico.textContent=a.servicos?.nome || 'Procedimento não informado';
              card.append(cliente,servico); lista.append(card);
            }
            if (itens.length>3 && mensal) {
              const mais=document.createElement('button'); mais.type='button';
              mais.textContent=n===3 ? '+'+(itens.length-3)+' atendimentos' : 'Mostrar menos';
              mais.setAttribute('aria-expanded',String(n!==3));
              mais.onclick=() => { render(n===3 ? itens.length : 3); lista.querySelector('button')?.focus(); }; lista.append(mais);
            }
          };
          render(mensal ? 3 : itens.length);
        }
        estado.textContent = grupos.size ? '' : 'Nenhum agendamento neste período.';
        cal.append(grade);
      } catch (error) {
        if (numero===pedido && painel.open) estado.textContent='Não foi possível carregar os agendamentos. Tente reabrir a visão.';
        console.error('Erro na agenda por profissional:',error);
      }
    };
    abrir.onclick = async () => {
      if (!podeAbrir() || painel.open) return;
      const anterior = pessoa.value;
      ref = dia(formatarDataISO(dataAgenda));
      pessoa.replaceChildren(); cal.replaceChildren(); el('periodo').textContent='';
      estado.textContent = 'Carregando profissionais…'; painel.showModal();
      const numero = ++pedido;
      try {
        const lista = await obterProfissionais();
        if (numero!==pedido || !painel.open) return;
        pessoas = (lista || []).filter(p => permitido(p.id));
        pessoa.add(new Option('Selecione o profissional',''));
        for (const p of pessoas) pessoa.add(new Option(p.nome,String(p.id)));
        if (pessoas.some(p => String(p.id)===anterior)) pessoa.value=anterior;
        else if (pessoas.length===1) pessoa.value=String(pessoas[0].id);
        if (pessoa.value) buscar();
        else estado.textContent=pessoas.length ? 'Escolha um profissional para ver a agenda.' : 'Nenhum profissional disponível.';
      } catch (e) { if (numero===pedido && painel.open) estado.textContent='Não foi possível carregar os profissionais.'; }
    };
    const carregarSeEscolhido = () => { if (pessoa.value) buscar(); };
    const mover = n => { if (!pessoa.value) return; ref = modo.value==='mes' ? inicioMes(ref,n) : somar(ref,n*7); buscar(); };
    el('anterior').onclick=() => mover(-1);
    el('proximo').onclick=() => mover(1);
    el('hoje').onclick=() => { ref=hoje(); carregarSeEscolhido(); };
    el('fechar').onclick=() => painel.close();
    pessoa.onchange=() => {
      if (pessoa.value) buscar();
      else { ++pedido; cal.replaceChildren(); el('periodo').textContent=''; estado.textContent='Escolha um profissional para ver a agenda.'; }
    };
    modo.onchange=carregarSeEscolhido;
    painel.addEventListener('close',() => { ++pedido; cal.replaceChildren(); });
  };
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',iniciar,{once:true});
  else iniciar();
})();
