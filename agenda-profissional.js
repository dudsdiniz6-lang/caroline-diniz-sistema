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

// Preferências visuais por profissional; não grava nem valida agendamentos.
(() => {
  const chave=id=>'agenda-grade-visual:'+unidadeAtualId+':'+id;
  const horaValida=s=>/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(s||'');
  const ler=id=>{
    try{const p=JSON.parse(localStorage.getItem(chave(id))||'{}');return {inicio:horaValida(p.inicio)?p.inicio:'08:00',intervalo:p.intervalo===40?40:30};}
    catch{return {inicio:'08:00',intervalo:30};}
  };
  const minutos=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
  const texto=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const css=document.createElement('style');
  css.textContent='#agendaGrade .grade-por-profissional>.agenda-coluna-horarios{display:none}#agendaGrade .horario-sugerido{position:absolute;left:0;right:0;width:100%;display:block;text-align:left;padding:4px 8px;margin:0;border:0;border-bottom:1px solid #ebe2dc;border-radius:0;background:transparent;color:#6f5143;font:650 11px/1.2 system-ui;box-sizing:border-box;cursor:pointer}#agendaGrade .horario-sugerido:nth-of-type(even){background:#fdfbf9}#agendaGrade .horario-sugerido:hover{background:#fff1e7;color:#943615}#agendaGrade .horario-sugerido:focus-visible{outline:2px solid #b7431d;outline-offset:-2px}.preferencia-grade-agenda{border:1px solid #ebe2dc;border-radius:12px;margin:12px 0;padding:12px}.preferencia-grade-agenda>div{display:flex;gap:12px;flex-wrap:wrap;align-items:end}.preferencia-grade-agenda label input,.preferencia-grade-agenda label select{display:block;margin:4px 0}.preferencia-grade-agenda p{margin:6px 0;font-size:12px}';
  document.head.append(css);
  const redesenhar=()=>{
    const wrap=document.querySelector('#agendaGrade .agenda-profissional-wrapper:not(.grade-por-profissional)');
    if(!wrap)return;
    const corpos=[...wrap.querySelectorAll('.agenda-coluna-corpo')];
    const planos=corpos.map(corpo=>{
      const slots=[...corpo.querySelectorAll(':scope > .agenda-slot')];
      const id=slots[0]?.getAttribute('onclick')?.match(/abrirOpcoesHorarioAgenda\(\s*'([0-9]+)'/)?.[1];
      if(!id||!slots.length)return null;
      const primeiro=slots[0].querySelector('.hora-slot')?.textContent.trim(), ultimo=slots.at(-1).querySelector('.hora-slot')?.textContent.trim();
      if(!horaValida(primeiro)||!horaValida(ultimo))return null;
      const min=minutos(primeiro), max=minutos(ultimo), altura=parseFloat(corpo.style.height);
      if(!altura||max<min)return null;
      const {inicio,intervalo}=ler(id), px=(altura/slots.length)/30;
      const orig=minutos(inicio), pontos=[];
      for(let n=orig+Math.max(0,Math.ceil((min-orig)/intervalo))*intervalo;n<=max;n+=intervalo)pontos.push(n);
      return {corpo,slots,id,pontos,min,px,altura};
    });
    if(!planos.length||planos.some(p=>!p))return;
    for(const {corpo,slots,id,pontos,min,px,altura} of planos){
      const novos=document.createDocumentFragment();
      pontos.forEach((n,i)=>{
        const b=document.createElement('button'), top=(n-min)*px;
        b.className='horario-sugerido';b.type='button';b.textContent=texto(n);
        b.style.top=top+'px';b.style.height=Math.min(altura-top,((pontos[i+1]??(n+(pontos[i]-pontos[i-1]||30)))-n)*px)+'px';
        b.onclick=()=>abrirOpcoesHorarioAgenda(id,texto(n));novos.append(b);
      });
      corpo.prepend(novos);slots.forEach(s=>s.remove());
    }
    wrap.classList.add('grade-por-profissional');
  };
  const agendaOriginal=window.carregarAgenda;
  if(typeof agendaOriginal==='function')window.carregarAgenda=async function(...args){
    const resultado=await agendaOriginal.apply(this,args);
    try{redesenhar();}catch(e){console.warn('Não foi possível aplicar a grade visual da agenda.',e);}
    return resultado;
  };
  const modalOriginal=window.abrirModalProfissional;
  if(typeof modalOriginal==='function')window.abrirModalProfissional=async function(id,...args){
    const resultado=await modalOriginal.call(this,id,...args);
    const campo=document.getElementById('profissionalId');
    if(!id||String(campo?.value)!==String(id)||!pode('profissionais_editar'))return resultado;
    const grupo=document.createElement('fieldset');grupo.className='preferencia-grade-agenda';
    grupo.innerHTML='<legend>Horários sugeridos na agenda</legend><div><label>Início da grade <input type="time" required></label><label>Intervalo <select><option value="30">30 min</option><option value="40">40 min</option></select></label><button type="button">Aplicar à grade</button></div><p>Preferência visual deste navegador. Não muda a duração nem bloqueia encaixes.</p><p role="status"></p>';
    const inicio=grupo.querySelector('input'), intervalo=grupo.querySelector('select'), status=grupo.querySelector('[role="status"]'), atual=ler(id);
    inicio.value=atual.inicio;intervalo.value=atual.intervalo;
    grupo.querySelector('button').onclick=()=>{
      if(!pode('profissionais_editar')||!inicio.reportValidity()||!horaValida(inicio.value))return;
      try{localStorage.setItem(chave(id),JSON.stringify({inicio:inicio.value,intervalo:Number(intervalo.value)}));status.textContent='Preferência salva neste navegador.';}
      catch{status.textContent='Não foi possível salvar a preferência neste navegador.';}
    };
    campo.after(grupo);
    return resultado;
  };
})();
