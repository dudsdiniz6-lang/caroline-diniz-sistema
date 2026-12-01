"use strict";

let financeiroResumoDataInicio;
let financeiroResumoDataFim;

let financeiroPagamentoDataFim;
let financeiroModoResumo = "pagamento";
let financeiroSnapshotPagamento = {};

window.FinanceiroProfissionais = {
  abrirAba
};
function abrirAba(nome){

  if(nome === "resumo"){
    carregarResumoFinanceiroProfissionaisNovo();
    return;
  }

  if(nome === "pagamentos"){
    carregarPagamentosProfissionaisNovo();
    return;
  }

  if(nome === "vales"){
    carregarValesProfissionaisNovo();
    return;
  }

  if(nome === "extrato"){
    carregarExtratoFinanceiroProfissionaisNovo();
  }

}


/* =========================================================
   UTILITÁRIOS
========================================================= */

function financeiroFormatarMoeda(valor){

  return Number(valor || 0).toLocaleString(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL"
    }
  );

}


function financeiroFormatarData(data){

  if(!data){
    return "-";
  }

  const partes = String(data).split("-");

  if(partes.length !== 3){
    return data;
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;

}


function financeiroDataLocalISO(data){

  const ano = data.getFullYear();

  const mes = String(
    data.getMonth() + 1
  ).padStart(2, "0");

  const dia = String(
    data.getDate()
  ).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;

}


function financeiroPrimeiroDiaMes(){

  const hoje = new Date();

  return financeiroDataLocalISO(
    new Date(
      hoje.getFullYear(),
      hoje.getMonth(),
      1
    )
  );

}


function financeiroUltimoDiaMes(){

  const hoje = new Date();

  return financeiroDataLocalISO(
    new Date(
      hoje.getFullYear(),
      hoje.getMonth() + 1,
      0
    )
  );

}


function financeiroEscaparHTML(valor){

  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

}


function financeiroNormalizarStatus(valor){

  return String(valor || "")
    .trim()
    .toLowerCase();
}

function financeiroValeEstaPendente(vale){

  if(!vale){
    return false;
  }

  /*
  Se já pertence a um fechamento,
  não pode ser descontado novamente.
  */
  if(vale.pagamento_comissao_id){
    return false;
  }


  const status =
    financeiroNormalizarStatus(
      vale.status
    );


  /*
  Somente estes estados retiram o vale
  da fila de desconto.
  */
  if([
    "descontado",
    "cancelado",
    "cancelada"
  ].includes(status)){
    return false;
  }


  /*
  Todo vale sem pagamento associado
  continua pendente.
  */
  return true;

}
function financeiroMostrarErro(area, mensagem){

  if(!area){
    return;
  }

  area.innerHTML = `
    <div
      class="card"
      style="
        padding:20px;
        border-left:4px solid #b42318;
      "
    >
      <strong>Não foi possível carregar.</strong>

      <p style="margin:8px 0 0;">
        ${financeiroEscaparHTML(mensagem)}
      </p>
    </div>
  `;

}

async function buscarTodasComandasFinanceiroAte(
  dataFim
){

  const todasComandas = [];

  const TAMANHO_PAGINA = 500;

  let inicio = 0;


  while(true){

    const {
      data: pagina,
      error
    } =
      await supabaseClient
        .from("comandas")
        .select(`
          id,
          profissional_id,
          cliente_id,
          data,
          status,
          cancelada
        `)
        .gte(
          "data",
          FINANCEIRO_PROFISSIONAIS_DATA_CORTE
        )
        .lte(
          "data",
          dataFim
        )
        .or(
          "cancelada.eq.false,cancelada.is.null"
        )
        .order(
          "id",
          {
            ascending:true
          }
        )
        .range(
          inicio,
          inicio + TAMANHO_PAGINA - 1
        );

    if(error){
      throw error;
    }

    const registros =
      pagina || [];

    todasComandas.push(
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


  return todasComandas.filter(
    comanda =>
      comanda.cancelada !== true
  );

}
/* =========================================================
   RESUMO
========================================================= */

async function carregarResumoFinanceiroProfissionaisNovo(){

  const area =
    document.getElementById(
      "conteudoFinanceiroProfissionais"
    );

  if(!area){
    return;
  }

  const hoje =
    financeiroDataLocalISO(new Date());

  if(!financeiroPagamentoDataFim){
    financeiroPagamentoDataFim = hoje;
  }

  if(!financeiroResumoDataInicio){
    financeiroResumoDataInicio =
      financeiroPrimeiroDiaMes();
  }

  if(!financeiroResumoDataFim){
    financeiroResumoDataFim = hoje;
  }

  area.innerHTML = `

    <div class="card">

      <div>

        <h2 style="margin:0 0 5px;">
          Financeiro dos profissionais
        </h2>

        <p style="margin:0;">
          Pagamentos, comissões, vales e saldos.
        </p>

      </div>


      <!-- PAGAMENTO -->

      <div style="
        margin-top:22px;
        padding:18px;
        border:1px solid #ddd;
        border-radius:12px;
      ">

        <div style="
          display:flex;
          justify-content:space-between;
          align-items:flex-end;
          gap:15px;
          flex-wrap:wrap;
        ">

          <div>

            <strong style="
              display:block;
              font-size:16px;
              margin-bottom:5px;
            ">
              PAGAMENTO
            </strong>

            <small>
              O sistema considera automaticamente
              serviços anteriores ainda não pagos.
            </small>

          </div>


          <div style="
            display:flex;
            align-items:flex-end;
            gap:10px;
            flex-wrap:wrap;
          ">

            <div>

              <label
                for="financeiroPagamentoDataFim"
                style="
                  display:block;
                  margin-bottom:5px;
                  font-size:13px;
                "
              >
                Pagar serviços até
              </label>

              <input
                id="financeiroPagamentoDataFim"
                type="date"
                value="${financeiroPagamentoDataFim}"
              >

            </div>

            <button
              type="button"
              class="principal"
              onclick="
                FinanceiroProfissionais
                  .carregarParaPagamento()
              "
            >
              Calcular pagamentos
            </button>

          </div>

        </div>

      </div>

      <div
        id="modoFinanceiroProfissionais"
        style="
          margin-top:18px;
          font-size:13px;
          font-weight:600;
        "
      ></div>


      <div
        id="totaisGeraisFinanceiroProfissionais"
        style="margin-top:14px;"
      >
      </div>


      <div
        id="cardsResumoFinanceiro"
        style="
          display:grid;
          grid-template-columns:
            repeat(auto-fill,minmax(310px,1fr));
          gap:16px;
          margin-top:20px;
        "
      >
       Informe a data e clique em Calcular pagamentos.
      </div>

    </div>
  `;

}
window.FinanceiroProfissionais.carregarParaPagamento =
  async function(){

    const dataFim =
      document.getElementById(
        "financeiroPagamentoDataFim"
      )?.value;

    if(!dataFim){
      alert("Informe até qual data deseja pagar.");
      return;
    }

    financeiroPagamentoDataFim = dataFim;
    financeiroModoResumo = "pagamento";

    await atualizarResumoFinanceiroProfissionaisPagamento(
      dataFim
    );

  };

async function atualizarResumoFinanceiroProfissionais(){

  const container =
    document.getElementById(
      "cardsResumoFinanceiro"
    );

  const areaTotais =
    document.getElementById(
      "totaisGeraisFinanceiroProfissionais"
    );

  if(!container){
    return;
  }

  const dataInicio =
    document.getElementById(
      "financeiroResumoDataInicio"
    )?.value;

  const dataFim =
    document.getElementById(
      "financeiroResumoDataFim"
    )?.value;
  financeiroResumoDataInicio = dataInicio;
financeiroResumoDataFim = dataFim;

  if(!dataInicio || !dataFim){

    alert(
      "Informe a data inicial e a data final."
    );

    return;
  }

  if(dataInicio > dataFim){

    alert(
      "A data inicial não pode ser maior que a data final."
    );

    return;
  }

  container.innerHTML = `
    <div class="card">
      Calculando comissões...
    </div>
  `;

  if(areaTotais){
    areaTotais.innerHTML = "";
  }

  try{

    const profissionais =
      await obterProfissionais();

    const profissionaisAtivos =
      (profissionais || [])
        .filter(
          profissional =>
            profissional.ativo !== false
        )
        .sort(
          (a, b) =>
            String(a.nome || "")
              .localeCompare(
                String(b.nome || ""),
                "pt-BR"
              )
        );

    const {
      data: comandas,
      error: erroComandas
    } =
      await supabaseClient
        .from("comandas")
        .select(
          `
            id,
            profissional_id,
            data,
            status,
            cancelada
          `
        )
       .gte(
  "data",
  FINANCEIRO_PROFISSIONAIS_DATA_CORTE
)
.lte(
  "data",
  dataFim
)
.or(
  "cancelada.eq.false,cancelada.is.null"
);
    if(erroComandas){
      throw erroComandas;
    }

const comandasValidas =
  (comandas || []).filter(comanda => {

    if(comanda.cancelada === true){
      return false;
    }

    const status =
      financeiroNormalizarStatus(
        comanda.status
      );
return ![
  "",
  "aberta",
  "aberto",
  "pendente",
  "cancelada",
  "cancelado"
].includes(status);

  });

const idsComandas =
  comandasValidas.map(
    comanda => comanda.id
  );

    let itens = [];

    if(idsComandas.length > 0){

      const {
        data: itensRecebidos,
        error: erroItens
      } =
        await supabaseClient
          .from("comanda_itens")
          .select(
            `
              id,
              comanda_id,
              profissional_id,
              descricao,
              valor,
              comissao_percentual
            `
          )
          .in(
            "comanda_id",
            idsComandas
          );

      if(erroItens){
        throw erroItens;
      }

const idsBloqueados =
  await obterIdsItensComissaoBloqueados();

itens =
  (itensRecebidos || []).filter(
    item =>
      !idsBloqueados.has(String(item.id))
  );

}

const {
  data: vales,
      error: erroVales
    } =
      await supabaseClient
        .from("profissionais_vales")
        .select(
          `
            id,
            profissional_id,
            data_vale,
            valor,
            descricao,
            status,
            pagamento_comissao_id
          `
        )
        .lte("data_vale", dataFim);

    if(erroVales){
      throw erroVales;
    }

    const {
      data: pagamentos,
      error: erroPagamentos
    } =
      await supabaseClient
        .from("comissoes_pagamentos")
        .select(
          `
            id,
            profissional_id,
            data_inicio,
            data_fim,
            data_pagamento,
            saldo_resultante,
            status,
            created_at
          `
        )
        .order(
          "data_pagamento",
          {
            ascending: false
          }
        )
        .order(
          "created_at",
          {
            ascending: false
          }
        );

    if(erroPagamentos){
      throw erroPagamentos;
    }

    const mapaComandas = {};

  comandasValidas.forEach(
      comanda => {

        mapaComandas[comanda.id] =
          comanda;

      }
    );

    const comissoesPorProfissional = {};

    itens.forEach(item => {

      const comanda =
        mapaComandas[item.comanda_id];

      if(!comanda){
        return;
      }

      const profissionalId =
        item.profissional_id ||
        comanda.profissional_id;

      if(!profissionalId){
        return;
      }

      const valor =
        Number(item.valor || 0);

      const percentual =
        Number(item.comissao_percentual || 0);

      const comissao =
        valor * percentual / 100;

      if(
        !comissoesPorProfissional[
          profissionalId
        ]
      ){

        comissoesPorProfissional[
          profissionalId
        ] = {
          valor: 0,
          quantidade: 0
        };

      }

      comissoesPorProfissional[
        profissionalId
      ].valor += comissao;

      comissoesPorProfissional[
        profissionalId
      ].quantidade += 1;

    });

    const valesPorProfissional = {};

    (vales || []).forEach(vale => {

      const status =
        financeiroNormalizarStatus(
          vale.status
        );

      const valeAberto =
        status === "aberto" ||
        status === "pendente";

      if(
        !valeAberto ||
        vale.pagamento_comissao_id
      ){
        return;
      }

      const profissionalId =
        vale.profissional_id;

      if(!profissionalId){
        return;
      }

      if(
        !valesPorProfissional[
          profissionalId
        ]
      ){

    valesPorProfissional[
  profissionalId
] = {
  valor: 0,
  quantidade: 0,
  itens: []
};

      }

      valesPorProfissional[
        profissionalId
      ].valor +=
        Number(vale.valor || 0);

      valesPorProfissional[
        profissionalId
      ].quantidade += 1;
      valesPorProfissional[
  profissionalId
].itens.push(vale);

    });

 const ultimoPagamentoPorProfissional = {};

(pagamentos || []).forEach(pagamento => {

  const status =
    financeiroNormalizarStatus(
      pagamento.status
    );

  if(
    status === "cancelado" ||
    status === "cancelada"
  ){
    return;
  }

  const profissionalId =
    pagamento.profissional_id;

  if(!profissionalId){
    return;
  }

  // Ignora o relatório atual e os futuros
  if(
    !pagamento.data_fim ||
    pagamento.data_fim >= dataInicio
  ){
    return;
  }

  const anteriorAtual =
    ultimoPagamentoPorProfissional[
      profissionalId
    ];

  // Guarda sempre o relatório anterior mais recente
  if(
    !anteriorAtual ||
    pagamento.data_fim >
      anteriorAtual.data_fim
  ){
    ultimoPagamentoPorProfissional[
      profissionalId
    ] = pagamento;
  }

});

    let totalComissoes = 0;
    let totalVales = 0;
    let totalSaldos = 0;
    let totalPagar = 0;

    const cards =
      profissionaisAtivos.map(
        profissional => {

          const dadosComissao =
            comissoesPorProfissional[
              profissional.id
            ] || {
              valor: 0,
              quantidade: 0
            };

          const dadosVales =
            valesPorProfissional[
              profissional.id
            ] || {
              valor: 0,
              quantidade: 0
            };

          const ultimoPagamento =
  ultimoPagamentoPorProfissional[
    profissional.id
  ];

const saldoAnterior =
  Number(
    ultimoPagamento?.saldo_resultante || 0
  );

       const comissao =
  Number(
    dadosComissao.valor || 0
  );

          const totalValesProfissional =
            Number(
              dadosVales.valor || 0
            );

        const totalDevido =
  comissao +
  saldoAnterior -
  totalValesProfissional;

          totalComissoes += comissao;

          totalVales +=
            totalValesProfissional;

          totalSaldos += saldoAnterior;

          totalPagar += totalDevido;

          const totalNegativo =
            totalDevido < 0;

          return `
           <div
  class="card"
  onclick="
    FinanceiroProfissionais
      .abrirDetalhesPeriodo(
        '${profissional.id}',
        '${dataInicio}',
        '${dataFim}'
      )
  "
  style="
    padding:18px;
    border:1px solid #e5e5e5;
    cursor:pointer;
    transition:0.2s;
  "
  onmouseenter="
    this.style.transform='translateY(-2px)';
    this.style.boxShadow='0 6px 18px rgba(0,0,0,0.10)';
  "
  onmouseleave="
    this.style.transform='none';
    this.style.boxShadow='none';
  "
>

              <div
                style="
                  display:flex;
                  justify-content:space-between;
                  align-items:flex-start;
                  gap:10px;
                "
              >

                <div>
                  <h3 style="margin:0;">
                    ${
                      financeiroEscaparHTML(
                        profissional.nome
                      )
                    }
                  </h3>

                  <small>
                    ${
                      dadosComissao.quantidade
                    }
                    item(ns) com comissão
                  </small>
                </div>

                <span
                  style="
                    padding:5px 8px;
                    border-radius:20px;
                    background:#f3f3f3;
                    font-size:12px;
                  "
                >
                  ${
                    financeiroEscaparHTML(
                      profissional
                        .tipo_pagamento ||
                      "semanal"
                    )
                  }
                </span>

              </div>

              <div
                style="
                  border-top:1px solid #ddd;
                  margin:14px 0;
                "
              ></div>

              <div
                style="
                  display:grid;
                  gap:10px;
                "
              >

                <div
                  style="
                    display:flex;
                    justify-content:space-between;
                    gap:15px;
                  "
                >
                  <span>Comissão do período</span>

                  <strong>
                    ${
                      financeiroFormatarMoeda(
                        comissao
                      )
                    }
                  </strong>
                </div>

                <div
                  style="
                    display:flex;
                    justify-content:space-between;
                    gap:15px;
                  "
                >
                  <span
  style="
    ${dadosVales.quantidade > 0
      ? "cursor:pointer;text-decoration:underline;"
      : ""}
  "
  onclick="
    event.stopPropagation();
    FinanceiroProfissionais.verValesPendentes(
      '${profissional.id}'
    );
  "
>
  Vales pendentes
  ${
    dadosVales.quantidade > 0
      ? `(${dadosVales.quantidade})`
      : ""
  }
</span>

                  <strong>
                    -${
                      financeiroFormatarMoeda(
                        totalValesProfissional
                      )
                    }
                  </strong>
                </div>

                <div
                  style="
                    display:flex;
                    justify-content:space-between;
                    gap:15px;
                  "
                >
                  <span>Saldo anterior</span>

                  <strong>
                    ${
                      financeiroFormatarMoeda(
                        saldoAnterior
                      )
                    }
                  </strong>
                </div>

              </div>

              <div
                style="
                  border-top:1px solid #ddd;
                  margin:14px 0;
                "
              ></div>

              <div
                style="
                  display:flex;
                  justify-content:space-between;
                  align-items:flex-end;
                  gap:15px;
                "
              >

                <div>
                  <small>Total a pagar</small>

                  <div
                    style="
                      font-size:22px;
                      font-weight:700;
                      margin-top:3px;
                      ${
                        totalNegativo
                          ? "color:#b42318;"
                          : ""
                      }
                    "
                  >
                    ${
                      financeiroFormatarMoeda(
                        totalDevido
                      )
                    }
                  </div>
                </div>

              <button
  type="button"
  onclick="
    event.stopPropagation();

    FinanceiroProfissionais
      .abrirDetalhesPeriodo(
        '${profissional.id}',
        '${dataInicio}',
        '${dataFim}'
      );
  "
>
  Ver detalhes
</button>

              </div>

            </div>
          `;

        }
      ).join("");

    container.innerHTML =
      cards ||
      `
        <div class="card">
          Nenhum profissional ativo encontrado.
        </div>
      `;

    if(areaTotais){

      areaTotais.innerHTML = `
        <div
          style="
            display:grid;
            grid-template-columns:repeat(
              auto-fit,
              minmax(180px, 1fr)
            );
            gap:12px;
          "
        >

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Comissões</small>

            <div
              style="
                font-size:20px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalComissoes
                )
              }
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Vales pendentes</small>

            <div
              style="
                font-size:20px;
                font-weight:700;
                margin-top:5px;
              "
            >
              -${
                financeiroFormatarMoeda(
                  totalVales
                )
              }
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Saldos anteriores</small>

            <div
              style="
                font-size:20px;
                  font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalSaldos
                )
              }
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Total previsto</small>
             <div
              style="
                font-size:20px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalPagar
                )
              }
            </div>
          </div>

        </div>
      `;

    }

  }catch(erro){

    console.error(
      "Erro no resumo financeiro:",
      erro
    );

    financeiroMostrarErro(
      container,
      erro?.message ||
      "Erro desconhecido."
    );

  }

}
async function atualizarResumoFinanceiroProfissionaisPagamento(dataFim){

  const container =
    document.getElementById("cardsResumoFinanceiro");

  const areaTotais =
    document.getElementById(
      "totaisGeraisFinanceiroProfissionais"
    );

  const modo =
    document.getElementById(
      "modoFinanceiroProfissionais"
    );

  if(!container) return;

  if(!dataFim){
    alert("Informe até qual data deseja pagar.");
    return;
  }
  // DATA ANTERIOR AO INÍCIO DO NOVO FINANCEIRO:
// TUDO DEVE APARECER ZERADO.
if(dataFim < FINANCEIRO_PROFISSIONAIS_DATA_CORTE){

  if(modo){
    modo.innerHTML =
      `PAGAMENTO: serviços pendentes até ${
        financeiroFormatarData(dataFim)
      }`;
  }

  const profissionais =
    await obterProfissionais();

  const profissionaisAtivos =
    (profissionais || [])
      .filter(
        profissional =>
          profissional.ativo !== false
      )
      .sort(
        (a, b) =>
          String(a.nome || "")
            .localeCompare(
              String(b.nome || ""),
              "pt-BR"
            )
      );

  if(areaTotais){

    areaTotais.innerHTML = `
      <div style="
        display:grid;
        grid-template-columns:repeat(4,1fr);
        gap:12px;
      ">

        <div class="card" style="padding:15px;">
          <small>Comissões pendentes</small>
          <div style="font-size:20px;font-weight:700;margin-top:5px;">
            R$ 0,00
          </div>
        </div>

        <div class="card" style="padding:15px;">
          <small>Vales pendentes</small>
          <div style="font-size:20px;font-weight:700;margin-top:5px;">
            R$ 0,00
          </div>
        </div>

        <div class="card" style="padding:15px;">
          <small>Saldos anteriores</small>
          <div style="font-size:20px;font-weight:700;margin-top:5px;">
            R$ 0,00
          </div>
        </div>

        <div class="card" style="padding:15px;">
          <small>Total previsto</small>
          <div style="font-size:20px;font-weight:700;margin-top:5px;">
            R$ 0,00
          </div>
        </div>

      </div>
    `;
  }

  container.innerHTML =
    profissionaisAtivos.map(
      profissional => `

        <div
          class="card"
          style="
            padding:18px;
            border:1px solid #e5e5e5;
          "
        >

          <div style="
            display:flex;
            justify-content:space-between;
            align-items:flex-start;
            gap:10px;
          ">

            <h3 style="margin:0;">
              ${
                financeiroEscaparHTML(
                  profissional.nome
                )
              }
            </h3>

            <span style="
              padding:5px 8px;
              border-radius:20px;
              background:#f3f3f3;
              font-size:12px;
            ">
              ${
                financeiroEscaparHTML(
                  profissional.tipo_pagamento ||
                  "semanal"
                )
              }
            </span>

          </div>

          <small>
            0 serviço(s) ainda não pago(s)
          </small>

          <div style="
            border-top:1px solid #ddd;
            margin:14px 0;
          "></div>

          <div style="display:grid;gap:10px;">

            <div style="
              display:flex;
              justify-content:space-between;
            ">
              <span>Comissões pendentes</span>
              <strong>R$ 0,00</strong>
            </div>

            <div style="
              display:flex;
              justify-content:space-between;
            ">
              <span>Vales pendentes</span>
              <strong>R$ 0,00</strong>
            </div>

            <div style="
              display:flex;
              justify-content:space-between;
            ">
              <span>Saldo anterior</span>
              <strong>R$ 0,00</strong>
            </div>

          </div>

          <div style="
            border-top:1px solid #ddd;
            margin:14px 0;
          "></div>

          <small>Total a pagar</small>

          <div style="
            font-size:20px;
            font-weight:700;
            margin-top:4px;
          ">
            R$ 0,00
          </div>

        </div>

      `
    ).join("");

  return;
}

  if(modo){
    modo.innerHTML =
      `PAGAMENTO: serviços pendentes até ${
        financeiroFormatarData(dataFim)
      }`;
  }

  container.innerHTML = `
    <div class="card">
      Buscando todos os serviços ainda não pagos...
    </div>
  `;

  if(areaTotais){
    areaTotais.innerHTML = "";
  }

  try{

    // ==========================================
    // PROFISSIONAIS
    // ==========================================

    const profissionais =
      await obterProfissionais();

    const profissionaisAtivos =
      (profissionais || [])
        .filter(
          profissional =>
            profissional.ativo !== false
        )
        .sort(
          (a, b) =>
            String(a.nome || "")
              .localeCompare(
                String(b.nome || ""),
                "pt-BR"
              )
        );


// ==========================================
// TODAS AS COMANDAS ATÉ A DATA ESCOLHIDA
// SEM DATA INICIAL
// ==========================================

const comandasValidas =
  await buscarTodasComandasFinanceiroAte(
    dataFim
  );

const mapaComandas = {};

comandasValidas.forEach(comanda => {
  mapaComandas[comanda.id] = comanda;
});


    const idsComandas =
      comandasValidas.map(
        comanda => comanda.id
      );


    // ==========================================
    // ITENS QUE JÁ FORAM PAGOS
    // ==========================================

    const idsBloqueados =
      await obterIdsItensComissaoBloqueados();


    // ==========================================
    // ITENS DAS COMANDAS
    // ==========================================

let itensPendentes = [];
let todosItensComandas = [];

if(idsComandas.length > 0){

  const TAMANHO_LOTE_COMANDAS = 200;

  let todosItens = [];

  for(
    let i = 0;
    i < idsComandas.length;
    i += TAMANHO_LOTE_COMANDAS
  ){

    const loteIdsComandas =
      idsComandas.slice(
        i,
        i + TAMANHO_LOTE_COMANDAS
      );

    const {
      data: itensLote,
      error: erroItens
    } =
      await supabaseClient
               .from("comanda_itens")
        .select(`
          id,
          comanda_id,
          profissional_id,
          vendedor_id,
          descricao,
          valor,
          comissao_percentual,
          comissao_venda_percentual,
          comissao_venda_valor
        `)
        .in(
          "comanda_id",
          loteIdsComandas
        );

    if(erroItens){
      throw erroItens;
    }

    todosItens.push(
      ...(itensLote || [])
    );
  }
    todosItensComandas =
    todosItens;

  itensPendentes =
    todosItens.filter(
      item =>
        !idsBloqueados.has(
          String(item.id)
        )
    );

}


    // ==========================================
    // COMISSÕES PENDENTES POR PROFISSIONAL
    // ==========================================

 const comissoesPorProfissional = {};
const itensPendentesPorProfissional = {};
    financeiroSnapshotPagamento = {};

itensPendentes.forEach(item => {

      const comanda =
        mapaComandas[item.comanda_id];

      if(!comanda){
        return;
      }

      const profissionalId =
        item.profissional_id ??
        comanda.profissional_id;

      if(!profissionalId){
        return;
      }
  if(!itensPendentesPorProfissional[profissionalId]){
  itensPendentesPorProfissional[profissionalId] = [];
}

itensPendentesPorProfissional[profissionalId].push({
  ...item,
  data: comanda.data,
  cliente_id: comanda.cliente_id
});

      const valor =
        Number(item.valor || 0);

      const percentual =
        Number(
          item.comissao_percentual || 0
        );

      const comissao =
        valor * percentual / 100;


      if(
        !comissoesPorProfissional[
          profissionalId
        ]
      ){

        comissoesPorProfissional[
          profissionalId
        ] = {
          valor: 0,
          quantidade: 0,
          itens: [],
          primeiraData: null
        };

      }


      const dados =
        comissoesPorProfissional[
          profissionalId
        ];

      dados.valor += comissao;
      dados.quantidade += 1;

      dados.itens.push(item);


      const dataComanda =
        comanda.data || null;

      if(
        dataComanda &&
        (
          !dados.primeiraData ||
          dataComanda < dados.primeiraData
        )
      ){
        dados.primeiraData =
          dataComanda;
      }

    });
    // ==========================================
    // COMISSÕES PELA VENDA DE SERVIÇOS
    // ==========================================

    const vendasBloqueadas =
      await obterComissoesVendaBloqueadas();

    const vendasServicosPorProfissional = {};
    const vendasServicosPendentesPorProfissional = {};

    todosItensComandas.forEach(item => {

      const comanda =
        mapaComandas[item.comanda_id];

      if(!comanda){
        return;
      }

      const vendedorId =
        item.vendedor_id;

      const percentualVenda =
        Number(
          item.comissao_venda_percentual || 0
        );

      if(
        !vendedorId ||
        percentualVenda <= 0 ||
        vendasBloqueadas.servicos.has(
          String(item.id)
        )
      ){
        return;
      }

      const valorCliente =
        Number(item.valor || 0);

      const valorComissaoVenda =
        Number(item.comissao_venda_valor || 0) > 0
          ? Number(item.comissao_venda_valor)
          : Number(
              (
                valorCliente *
                percentualVenda /
                100
              ).toFixed(2)
            );

      if(
        !vendasServicosPorProfissional[
          vendedorId
        ]
      ){
        vendasServicosPorProfissional[
          vendedorId
        ] = {
          valor: 0,
          quantidade: 0,
          itens: [],
          primeiraData: null
        };
      }

      const dadosVenda =
        vendasServicosPorProfissional[
          vendedorId
        ];

      const itemVenda = {
        origemTipo: "SERVICO",
        origemId: item.id,
        comandaItemId: item.id,
        pacoteClienteId: null,
        data: comanda.data,
        cliente_id: comanda.cliente_id,
        descricao:
          item.descricao || "Serviço",
        valorCliente,
        percentual:
          percentualVenda,
        valorComissao:
          valorComissaoVenda
      };

      dadosVenda.valor +=
        valorComissaoVenda;

      dadosVenda.quantidade += 1;

      dadosVenda.itens.push(
        itemVenda
      );

      if(
        comanda.data &&
        (
          !dadosVenda.primeiraData ||
          comanda.data <
            dadosVenda.primeiraData
        )
      ){
        dadosVenda.primeiraData =
          comanda.data;
      }

      if(
        !vendasServicosPendentesPorProfissional[
          vendedorId
        ]
      ){
        vendasServicosPendentesPorProfissional[
          vendedorId
        ] = [];
      }

      vendasServicosPendentesPorProfissional[
        vendedorId
      ].push(itemVenda);

    });

    // ==========================================
    // VALES AINDA NÃO DESCONTADOS
    // ==========================================

    const {
      data: vales,
      error: erroVales
    } =
      await supabaseClient
   .from("profissionais_vales")
.select(`
  id,
  profissional_id,
  data_vale,
  valor,
  descricao,
  status,
  pagamento_comissao_id
`)
.gte(
  "data_vale",
  FINANCEIRO_PROFISSIONAIS_DATA_CORTE
)
.lte(
  "data_vale",
  dataFim
)
.is(
  "pagamento_comissao_id",
  null
);

    if(erroVales){
      throw erroVales;
    }


    const valesPorProfissional = {};

    (vales || []).forEach(vale => {

      const status =
        financeiroNormalizarStatus(
          vale.status
        );

   const pendente =
  financeiroValeEstaPendente(vale);

      if(!pendente){
        return;
      }

      const profissionalId =
        vale.profissional_id;

      if(!profissionalId){
        return;
      }

      if(
        !valesPorProfissional[
          profissionalId
        ]
      ){

        valesPorProfissional[
          profissionalId
        ] = {
          valor: 0,
          quantidade: 0,
          itens: []
        };

      }

      valesPorProfissional[
        profissionalId
      ].valor +=
        Number(vale.valor || 0);

      valesPorProfissional[
        profissionalId
      ].quantidade += 1;

      valesPorProfissional[
        profissionalId
      ].itens.push(vale);

    });
// ==========================================
// ÚLTIMO FECHAMENTO ATIVO DE CADA PROFISSIONAL
// ==========================================

const {
  data: pagamentos,
  error: erroPagamentos
} =
  await supabaseClient
    .from("comissoes_pagamentos")
    .select(`
      id,
      profissional_id,
      data_inicio,
      data_fim,
      data_pagamento,
      saldo_resultante,
      status,
      created_at
    `)
    .order(
      "created_at",
      {
        ascending: false
      }
    );

if(erroPagamentos){
  throw erroPagamentos;
}

const ultimoPagamentoPorProfissional = {};

(pagamentos || []).forEach(
  pagamento => {

    const status =
      financeiroNormalizarStatus(
        pagamento.status
      );

    if(
      status === "cancelado" ||
      status === "cancelada"
    ){
      return;
    }

    const profissionalId =
      pagamento.profissional_id;

    if(!profissionalId){
      return;
    }

    if(
      !ultimoPagamentoPorProfissional[
        profissionalId
      ]
    ){
      ultimoPagamentoPorProfissional[
        profissionalId
      ] = pagamento;
    }

  }
);

    let totalComissoes = 0;
    let totalVales = 0;
    let totalSaldos = 0;
    let totalPagar = 0;


    const cards =
      profissionaisAtivos.map(
        profissional => {

          const dadosComissao =
            comissoesPorProfissional[
              profissional.id
            ] || {
              valor: 0,
              quantidade: 0,
              itens: [],
              primeiraData: null
            };
          const dadosVenda =
  vendasServicosPorProfissional[
    profissional.id
  ] || {
    valor: 0,
    quantidade: 0,
    itens: [],
    primeiraData: null
  };


          const dadosVales =
            valesPorProfissional[
              profissional.id
            ] || {
              valor: 0,
              quantidade: 0,
              itens: []
            };


          const ultimoPagamento =
            ultimoPagamentoPorProfissional[
              profissional.id
            ];


          const saldoAnterior =
            Number(
              ultimoPagamento
                ?.saldo_resultante || 0
            );


          const comissaoExecucao =
  Number(
    dadosComissao.valor || 0
  );

const comissaoVenda =
  Number(
    dadosVenda.valor || 0
  );

const comissao =
  comissaoExecucao +
  comissaoVenda;


          const totalValesProfissional =
            Number(
              dadosVales.valor || 0
            );


          const totalDevido =
            comissao +
            saldoAnterior -
            totalValesProfissional;


          totalComissoes += comissao;
          totalVales += totalValesProfissional;
          totalSaldos += saldoAnterior;
          totalPagar += totalDevido;


          const datasPendentes = [
  dadosComissao.primeiraData,
  dadosVenda.primeiraData
].filter(Boolean);

const inicioPendente =
  datasPendentes.length > 0
    ? datasPendentes.sort()[0]
    : null;
          financeiroSnapshotPagamento[String(profissional.id)] = {
  profissionalId: profissional.id,
  dataFim: dataFim,
  itens: itensPendentesPorProfissional[profissional.id] || [],
  comissao: comissao,
  vales: dadosVales.itens || [],
  totalVales: totalValesProfissional,
  saldoAnterior: saldoAnterior,
  totalDevido: totalDevido
};


          return `

            <div
              class="card"
              style="
                padding:18px;
                border:1px solid #e5e5e5;
              "
            >

              <div style="
                display:flex;
                justify-content:space-between;
                align-items:flex-start;
                gap:10px;
              ">

                <div>

                  <h3 style="margin:0;">
                    ${
                      financeiroEscaparHTML(
                        profissional.nome
                      )
                    }
                  </h3>

                  <small>
  ${
    dadosComissao.quantidade +
    dadosVenda.quantidade
  } comissão(ões) ainda não paga(s)
</small>

                </div>

                <span style="
                  padding:5px 8px;
                  border-radius:20px;
                  background:#f3f3f3;
                  font-size:12px;
                ">
                  ${
                    financeiroEscaparHTML(
                      profissional.tipo_pagamento ||
                      "semanal"
                    )
                  }
                </span>

              </div>


              ${
                inicioPendente
                  ? `
                    <div style="
                      margin-top:12px;
                      padding:10px;
                      background:#fafafa;
                      border-radius:8px;
                      font-size:12px;
                    ">
                      Pendências consideradas desde
                      <strong>
                        ${
                          financeiroFormatarData(
                            inicioPendente
                          )
                        }
                      </strong>
                      até
                      <strong>
                        ${
                          financeiroFormatarData(
                            dataFim
                          )
                        }
                      </strong>
                    </div>
                  `
                  : ""
              }


              <div style="
                border-top:1px solid #ddd;
                margin:14px 0;
              "></div>


              <div style="
                display:grid;
                gap:10px;
              ">

                <div style="
                  display:flex;
                  justify-content:space-between;
                  gap:15px;
                ">
                  <span>Comissões pendentes</span>

                  <strong>
                    ${
                      financeiroFormatarMoeda(
                        comissao
                      )
                    }
                  </strong>
                </div>


                <div style="
                  display:flex;
                  justify-content:space-between;
                  gap:15px;
                ">

                  <span
                    style="${
                      dadosVales.quantidade > 0
                        ? "cursor:pointer;text-decoration:underline;"
                        : ""
                    }"
                    onclick="
                      ${
                        dadosVales.quantidade > 0
                          ? `
                            FinanceiroProfissionais
                              .verValesPendentes(
                                '${profissional.id}'
                              );
                          `
                          : ""
                      }
                    "
                  >
                    Vales pendentes
                    ${
                      dadosVales.quantidade > 0
                        ? `(${dadosVales.quantidade})`
                        : ""
                    }
                  </span>

                  <strong>
                    -${
                      financeiroFormatarMoeda(
                        totalValesProfissional
                      )
                    }
                  </strong>

                </div>


                <div style="
                  display:flex;
                  justify-content:space-between;
                  gap:15px;
                ">

                  <span>
                    Saldo do último pagamento
                  </span>

                  <strong>
                    ${
                      financeiroFormatarMoeda(
                        saldoAnterior
                      )
                    }
                  </strong>

                </div>

              </div>


              <div style="
                border-top:1px solid #ddd;
                margin:14px 0;
              "></div>


              <div style="
                display:flex;
                justify-content:space-between;
                align-items:flex-end;
                gap:15px;
              ">

                <div>

                  <small>
                    Total a pagar
                  </small>

                  <div style="
                    font-size:22px;
                    font-weight:700;
                    margin-top:3px;
                    ${
                      totalDevido < 0
                        ? "color:#b42318;"
                        : ""
                    }
                  ">
                    ${
                      financeiroFormatarMoeda(
                        totalDevido
                      )
                    }
                  </div>

                </div>


                ${pode("financeiro_profissionais_conferir") ? `
  <button
    type="button"
    class="principal"
    onclick="
      FinanceiroProfissionais
        .abrirPagamentoAutomatico(
          '${profissional.id}',
          '${dataFim}'
        )
    "
  >
    Conferir pagamento
  </button>
` : ""}

              </div>

            </div>

          `;

        }
      ).join("");


    container.innerHTML =
      cards ||
      `
        <div class="card">
          Nenhum profissional ativo encontrado.
        </div>
      `;


    // ==========================================
    // TOTAIS GERAIS
    // ==========================================

    if(areaTotais){

      areaTotais.innerHTML = `

        <div style="
          display:grid;
          grid-template-columns:
            repeat(auto-fit,minmax(180px,1fr));
          gap:12px;
        ">

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Comissões pendentes</small>

            <div style="
              font-size:20px;
              font-weight:700;
              margin-top:5px;
            ">
              ${
                financeiroFormatarMoeda(
                  totalComissoes
                )
              }
            </div>
          </div>


          <div
            class="card"
            style="padding:15px;"
          >
            <small>Vales pendentes</small>

            <div style="
              font-size:20px;
              font-weight:700;
              margin-top:5px;
            ">
              -${
                financeiroFormatarMoeda(
                  totalVales
                )
              }
            </div>
          </div>


          <div
            class="card"
            style="padding:15px;"
          >
            <small>Saldos anteriores</small>

            <div style="
              font-size:20px;
              font-weight:700;
              margin-top:5px;
            ">
              ${
                financeiroFormatarMoeda(
                  totalSaldos
                )
              }
            </div>
          </div>


          <div
            class="card"
            style="padding:15px;"
          >
            <small>Total previsto</small>

            <div style="
              font-size:20px;
              font-weight:700;
              margin-top:5px;
            ">
              ${
                financeiroFormatarMoeda(
                  totalPagar
                )
              }
            </div>
          </div>

        </div>
      `;

    }

  }catch(erro){

    console.error(
      "Erro ao calcular pagamentos automáticos:",
      erro
    );

    financeiroMostrarErro(
      container,
      erro?.message ||
      "Erro desconhecido."
    );

  }

}
/* =========================================================
   DETALHES DO PERÍODO
========================================================= */

window.FinanceiroProfissionais.abrirDetalhesPeriodo =
  carregarDetalhesFinanceiroProfissional;


async function carregarDetalhesFinanceiroProfissional(
  profissionalId,
  dataInicio,
  dataFim
){

  const area =
    document.getElementById(
      "conteudoFinanceiroProfissionais"
    );

  if(!area){
    return;
  }

  area.innerHTML = `
    <div class="card">

      <div
        style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:15px;
          flex-wrap:wrap;
        "
      >

        <div>
          <h2 style="margin:0;">
            Detalhes do profissional
          </h2>

          <p style="margin:5px 0 0;">
            Carregando serviços realizados...
          </p>
        </div>

        <button
          type="button"
          onclick="
            FinanceiroProfissionais
              .abrirAba('resumo')
          "
        >
          Voltar
        </button>

      </div>

      <div
        id="detalhesFinanceiroProfissional"
        style="margin-top:20px;"
      >
        Carregando...
      </div>

    </div>
  `;

  const resultado =
    document.getElementById(
      "detalhesFinanceiroProfissional"
    );

  try{

    const profissionais =
      await obterProfissionais();

    const profissional =
      (profissionais || []).find(
        item =>
          String(item.id) ===
          String(profissionalId)
      );


 /* =========================
   BUSCAR COMANDAS
========================= */

const comandasValidas =
  await buscarTodasComandasFinanceiroAte(
    dataFim
  );

const mapaComandas = {};

comandasValidas.forEach(comanda => {

  mapaComandas[comanda.id] =
    comanda;

});

    const idsComandas =
      comandasValidas.map(
        comanda => comanda.id
      );


    /* =========================
       BUSCAR CLIENTES
    ========================= */

    const idsClientes =
      [
        ...new Set(
          comandasValidas
            .map(
              comanda =>
                comanda.cliente_id
            )
            .filter(Boolean)
        )
      ];


    const mapaClientes = {};


    if(idsClientes.length > 0){

      const {
        data: clientes,
        error: erroClientes
      } =
        await supabaseClient
          .from("clientes")
          .select(`
            id,
            nome
          `)
          .in(
            "id",
            idsClientes
          );

      if(erroClientes){
        throw erroClientes;
      }

      (clientes || []).forEach(cliente => {

        mapaClientes[cliente.id] =
          cliente.nome;

      });

    }


 /* =========================
   BUSCAR ITENS DAS COMANDAS
========================= */

let itens = [];
let itensVendasServicos = [];
let itensProdutos = [];
let itensPacotes = [];

// Serviços de execução já pagos.
const idsBloqueados =
  await obterIdsItensComissaoBloqueados();

// Comissões de vendas já pagas.
const vendasBloqueadas =
  await obterComissoesVendaBloqueadas();

if(idsComandas.length > 0){

  const TAMANHO_LOTE_COMANDAS = 200;

  let todosItens = [];

  for(
    let i = 0;
    i < idsComandas.length;
    i += TAMANHO_LOTE_COMANDAS
  ){

    const loteIdsComandas =
      idsComandas.slice(
        i,
        i + TAMANHO_LOTE_COMANDAS
      );

    const {
      data: itensLote,
      error: erroItens
    } =
      await supabaseClient
      .from("comanda_itens")
.select(`
  id,
  comanda_id,
  profissional_id,
  vendedor_id,
  tipo_item,
  produto_id,
  quantidade,
  descricao,
  valor,
  comissao_percentual,
  comissao_venda_percentual,
  comissao_venda_valor
`)
        .in(
          "comanda_id",
          loteIdsComandas
        );

    if(erroItens){
      throw erroItens;
    }

    todosItens.push(
      ...(itensLote || [])
    );
  }

// Serviços executados pelo profissional.
itens =
  todosItens.filter(item => {

    const tipoItem =
      String(item.tipo_item || "")
        .trim()
        .toUpperCase();

    // Produto não pode entrar como serviço executado.
    if(tipoItem === "PRODUTO"){
      return false;
    }

    const comanda =
      mapaComandas[item.comanda_id];

    const profissionalItem =
      item.profissional_id ??
      comanda?.profissional_id;

    const pertenceAoProfissional =
      profissionalItem != null &&
      String(profissionalItem).trim() ===
        String(profissionalId).trim();

    const jaFoiPago =
      idsBloqueados.has(
        String(item.id)
      );

    return (
      pertenceAoProfissional &&
      !jaFoiPago
    );

   });


// Serviços vendidos pelo profissional.
itensVendasServicos =
  todosItens.filter(item => {

    const tipoItem =
      String(item.tipo_item || "")
        .trim()
        .toUpperCase();

    const vendedorCorreto =
      item.vendedor_id != null &&
      String(item.vendedor_id).trim() ===
        String(profissionalId).trim();

    const possuiComissao =
      Number(
        item.comissao_venda_percentual || 0
      ) > 0 ||
      Number(
        item.comissao_venda_valor || 0
      ) > 0;

    const comissaoJaPaga =
      vendasBloqueadas.servicos.has(
        String(item.id)
      );

    return (
      tipoItem !== "PRODUTO" &&
      vendedorCorreto &&
      possuiComissao &&
      !comissaoJaPaga
    );

  });


// Produtos vendidos pelo profissional.
itensProdutos =
  todosItens.filter(item => {

    const tipoItem =
      String(item.tipo_item || "")
        .trim()
        .toUpperCase();

    const vendedorCorreto =
      item.vendedor_id != null &&
      String(item.vendedor_id).trim() ===
        String(profissionalId).trim();

    const possuiComissao =
      Number(
        item.comissao_venda_percentual || 0
      ) > 0 ||
      Number(
        item.comissao_venda_valor || 0
      ) > 0;

    const comissaoJaPaga =
      vendasBloqueadas.servicos.has(
        String(item.id)
      );

    return (
      tipoItem === "PRODUTO" &&
      vendedorCorreto &&
      possuiComissao &&
      !comissaoJaPaga
    );

   });

}


// Busca pacotes vendidos pelo profissional.
const {
  data: pacotesVendidos,
  error: erroPacotesVendidos
} = await supabaseClient
  .from("pacotes_clientes")
  .select(`
    id,
    cliente_id,
    pacote_id,
    data_compra,
    vendedor_id,
    comissao_venda_percentual,
    comissao_venda_valor,
    ativo,
    status,
    clientes(nome),
    pacotes(nome, valor)
  `)
  .eq(
    "vendedor_id",
    profissionalId
  )
  .gte(
    "data_compra",
    FINANCEIRO_PROFISSIONAIS_DATA_CORTE
  )
  .lte(
    "data_compra",
    dataFim
  )
  .order(
    "data_compra",
    {
      ascending: true
    }
  );

if(erroPacotesVendidos){
  throw erroPacotesVendidos;
}

itensPacotes =
  (pacotesVendidos || []).filter(item => {

    const possuiComissao =
      Number(
        item.comissao_venda_percentual || 0
      ) > 0 ||
      Number(
        item.comissao_venda_valor || 0
      ) > 0;

    const comissaoJaPaga =
      vendasBloqueadas.pacotes.has(
        String(item.id)
      );

    const status =
      financeiroNormalizarStatus(
        item.status
      );

    const cancelado =
      [
        "cancelado",
        "cancelada"
      ].includes(status);

    return (
      possuiComissao &&
      !comissaoJaPaga &&
      !cancelado
    );

  });


    let totalServicos = 0;
    let totalComissao = 0;


    const linhas =
      itens.map(item => {

        const comanda =
          mapaComandas[item.comanda_id];

        const nomeCliente =
          mapaClientes[
            comanda?.cliente_id
          ] || "Cliente não informado";

        const valor =
          Number(item.valor || 0);

        const percentual =
          Number(
            item.comissao_percentual || 0
          );

        const valorComissao =
          valor * percentual / 100;

        totalServicos += valor;
        totalComissao += valorComissao;


        return `
          <tr
            style="
              border-top:1px solid #e5e5e5;
            "
          >

            <td style="padding:12px;">
              ${
                financeiroFormatarData(
                  comanda?.data
                )
              }
            </td>

            <td style="padding:12px;">
              ${
                financeiroEscaparHTML(
                  nomeCliente
                )
              }
            </td>

            <td style="padding:12px;">
              ${
                financeiroEscaparHTML(
                  item.descricao ||
                  "Serviço"
                )
              }
            </td>

            <td
              style="
                padding:12px;
                text-align:right;
              "
            >
              ${
                financeiroFormatarMoeda(
                  valor
                )
              }
            </td>

            <td
              style="
                padding:12px;
                text-align:center;
              "
            >
              ${
                percentual.toLocaleString(
                  "pt-BR"
                )
              }%
            </td>

            <td
              style="
                padding:12px;
                text-align:right;
                font-weight:700;
              "
            >
              ${
                financeiroFormatarMoeda(
                  valorComissao
                )
              }
            </td>

          </tr>
        `;

          }).join("");


let totalVendasServicos = 0;
let totalComissaoVendasServicos = 0;

const linhasVendasServicos =
  itensVendasServicos.map(item => {

    const comanda =
      mapaComandas[item.comanda_id];

    const nomeCliente =
      mapaClientes[
        comanda?.cliente_id
      ] || "Cliente não informado";

    const valorVenda =
      Number(item.valor || 0);

    const percentual =
      Number(
        item.comissao_venda_percentual || 0
      );

    const valorComissao =
      Number(
        item.comissao_venda_valor || 0
      ) > 0
        ? Number(
            item.comissao_venda_valor
          )
        : Number(
            (
              valorVenda *
              percentual /
              100
            ).toFixed(2)
          );

    totalVendasServicos +=
      valorVenda;

    totalComissaoVendasServicos +=
      valorComissao;

    return `
      <tr style="border-top:1px solid #e5e5e5;">

        <td style="padding:12px;">
          ${
            financeiroFormatarData(
              comanda?.data
            )
          }
        </td>

        <td style="padding:12px;">
          ${
            financeiroEscaparHTML(
              nomeCliente
            )
          }
        </td>

        <td style="padding:12px;">
          ${
            financeiroEscaparHTML(
              item.descricao ||
              "Serviço"
            )
          }
        </td>

        <td style="padding:12px;text-align:right;">
          ${
            financeiroFormatarMoeda(
              valorVenda
            )
          }
        </td>

        <td style="padding:12px;text-align:center;">
          ${
            percentual.toLocaleString(
              "pt-BR"
            )
          }%
        </td>

        <td
          style="
            padding:12px;
            text-align:right;
            font-weight:700;
          "
        >
          ${
            financeiroFormatarMoeda(
              valorComissao
            )
          }
        </td>

      </tr>
    `;

  }).join("");


let totalVendasProdutos = 0;
let totalComissaoProdutos = 0;


const linhasProdutos =
  itensProdutos.map(item => {

    const comanda =
      mapaComandas[item.comanda_id];

    const nomeCliente =
      mapaClientes[
        comanda?.cliente_id
      ] || "Cliente não informado";

    const valorVenda =
      Number(item.valor || 0);

    const percentual =
      Number(
        item.comissao_venda_percentual || 0
      );

    const valorComissao =
      Number(item.comissao_venda_valor || 0) > 0
        ? Number(item.comissao_venda_valor)
        : Number(
            (
              valorVenda *
              percentual /
              100
            ).toFixed(2)
          );

    totalVendasProdutos +=
      valorVenda;

    totalComissaoProdutos +=
      valorComissao;


    return `
      <tr
        style="
          border-top:1px solid #e5e5e5;
        "
      >

        <td style="padding:12px;">
          ${
            financeiroFormatarData(
              comanda?.data
            )
          }
        </td>

        <td style="padding:12px;">
          ${
            financeiroEscaparHTML(
              nomeCliente
            )
          }
        </td>

        <td style="padding:12px;">
          ${
            financeiroEscaparHTML(
              item.descricao ||
              "Produto"
            )
          }
        </td>

        <td
          style="
            padding:12px;
            text-align:right;
          "
        >
          ${
            financeiroFormatarMoeda(
              valorVenda
            )
          }
        </td>

        <td
          style="
            padding:12px;
            text-align:center;
          "
        >
          ${
            percentual.toLocaleString(
              "pt-BR"
            )
          }%
        </td>

        <td
          style="
            padding:12px;
            text-align:right;
            font-weight:700;
          "
        >
          ${
            financeiroFormatarMoeda(
              valorComissao
            )
          }
        </td>

      </tr>
    `;

   }).join("");


let totalVendasPacotes = 0;
let totalComissaoPacotes = 0;

const linhasPacotes =
  itensPacotes.map(item => {

    const nomeCliente =
      item.clientes?.nome ||
      "Cliente não informado";

    const nomePacote =
      item.pacotes?.nome ||
      "Pacote";

    const valorVenda =
      Number(
        item.pacotes?.valor || 0
      );

    const percentual =
      Number(
        item.comissao_venda_percentual || 0
      );

    const valorComissao =
      Number(
        item.comissao_venda_valor || 0
      ) > 0
        ? Number(
            item.comissao_venda_valor
          )
        : Number(
            (
              valorVenda *
              percentual /
              100
            ).toFixed(2)
          );

    totalVendasPacotes +=
      valorVenda;

    totalComissaoPacotes +=
      valorComissao;

    return `
      <tr style="border-top:1px solid #e5e5e5;">

        <td style="padding:12px;">
          ${
            financeiroFormatarData(
              item.data_compra
            )
          }
        </td>

        <td style="padding:12px;">
          ${
            financeiroEscaparHTML(
              nomeCliente
            )
          }
        </td>

        <td style="padding:12px;">
          ${
            financeiroEscaparHTML(
              nomePacote
            )
          }
        </td>

        <td style="padding:12px;text-align:right;">
          ${
            financeiroFormatarMoeda(
              valorVenda
            )
          }
        </td>

        <td style="padding:12px;text-align:center;">
          ${
            percentual.toLocaleString(
              "pt-BR"
            )
          }%
        </td>

        <td
          style="
            padding:12px;
            text-align:right;
            font-weight:700;
          "
        >
          ${
            financeiroFormatarMoeda(
              valorComissao
            )
          }
        </td>

      </tr>
    `;

  }).join("");


const totalComissaoPeriodo =
  totalComissao +
  totalComissaoVendasServicos +
  totalComissaoProdutos +
  totalComissaoPacotes;
// =====================================
// SALDO ANTERIOR DO PROFISSIONAL
// =====================================

const { data: pagamentosAnteriores, error: erroSaldoAnterior } =
  await supabaseClient
    .from("comissoes_pagamentos")
    .select(`
      id,
      saldo_resultante,
      data_fim,
      status,
      created_at
    `)
    .eq("profissional_id", profissionalId)
    .lte("data_fim", dataFim)
    .order("data_fim", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(50);

if(erroSaldoAnterior){
  throw erroSaldoAnterior;
}

const pagamentoAnteriorDetalhes =
  (pagamentosAnteriores || []).find(pagamento => {

    const status =
      financeiroNormalizarStatus(
        pagamento.status
      );

    return ![
      "cancelado",
      "cancelada"
    ].includes(status);

  });

const saldoAnteriorDetalhes =
  Number(
    pagamentoAnteriorDetalhes?.saldo_resultante || 0
  );


// =====================================
// VALES PENDENTES
// =====================================

const { data: valesDetalhes, error: erroValesDetalhes } =
  await supabaseClient
    .from("profissionais_vales")
    .select(`
      id,
      valor,
      status,
      pagamento_comissao_id,
      data_vale
    `)
 .eq("profissional_id", profissionalId)
.gte(
  "data_vale",
  FINANCEIRO_PROFISSIONAIS_DATA_CORTE
)
.lte("data_vale", dataFim)
.is("pagamento_comissao_id", null);

if(erroValesDetalhes){
  throw erroValesDetalhes;
}

const valesPendentesDetalhes =
  (valesDetalhes || []).filter(
    financeiroValeEstaPendente
  );

const totalValesDetalhes =
  valesPendentesDetalhes.reduce(
    (total, vale) =>
      total + Number(vale.valor || 0),
    0
  );


// =====================================
// TOTAL A PAGAR
// =====================================

const totalPagarDetalhes =
  totalComissaoPeriodo +
  saldoAnteriorDetalhes -
  totalValesDetalhes;

    /* =========================
       MONTAR TELA
    ========================= */

    resultado.innerHTML = `

      <div
  style="
    display:flex;
    justify-content:space-between;
    align-items:center;
    gap:15px;
    flex-wrap:wrap;
  "
>

  <div>

    <h2 style="margin:0;">
      ${
        financeiroEscaparHTML(
          profissional?.nome ||
          "Profissional"
        )
      }
    </h2>

    <p style="margin:5px 0 0;">
      Período de
      ${
        financeiroFormatarData(
          dataInicio
        )
      }
      até
      ${
        financeiroFormatarData(
          dataFim
        )
      }
    </p>

  </div>
${pode("financeiro_profissionais_pagar") ? `
  <button
    type="button"
    class="principal"
    onclick="
      FinanceiroProfissionais
        .abrirPagamentoPeriodo(
          '${profissionalId}',
          '${dataInicio}',
          '${dataFim}'
        )
    "
  >
    Pagar comissão
  </button>
` : ""}

</div>

      <div
        style="
          display:grid;
          grid-template-columns:repeat(
            auto-fit,
            minmax(190px, 1fr)
          );
          gap:12px;
          margin-top:20px;
        "
         >

        <div
          class="card"
          style="padding:16px;"
        >
          <small>
            Serviços realizados
          </small>

          <div
            style="
              font-size:22px;
              font-weight:700;
              margin-top:5px;
            "
          >
            ${itens.length}
          </div>
        </div>


        <div
          class="card"
          style="padding:16px;"
        >
          <small>
            Valor faturado
          </small>

          <div
            style="
              font-size:22px;
              font-weight:700;
              margin-top:5px;
            "
          >
            ${
              financeiroFormatarMoeda(
                totalServicos
              )
            }
          </div>
        </div>
        <div
  class="card"
  style="padding:16px;"
>
  <small>
    Total a pagar
  </small>

  <div
    style="
      font-size:22px;
      font-weight:700;
      margin-top:5px;
      ${
        totalPagarDetalhes < 0
          ? "color:#b42318;"
          : ""
      }
    "
  >
    ${
      financeiroFormatarMoeda(
        totalPagarDetalhes
      )
    }
  </div>

  <small
    style="
      display:block;
      margin-top:5px;
      opacity:0.7;
    "
  >
    Saldo anterior:
    ${financeiroFormatarMoeda(saldoAnteriorDetalhes)}
    •
    Vales:
    ${financeiroFormatarMoeda(totalValesDetalhes)}
  </small>
</div>


        <div
          class="card"
          style="padding:16px;"
        >
          <small>
            Comissão do período
          </small>

          <div
            style="
              font-size:22px;
              font-weight:700;
              margin-top:5px;
            "
          >
            ${
             financeiroFormatarMoeda(
  totalComissaoPeriodo
)
            }
          </div>
        </div>

      </div>


    <div
  style="
    overflow-x:auto;
    margin-top:20px;
  "
>

  <h3
    style="
      margin:0 0 12px;
      font-size:18px;
    "
  >
    Serviços realizados
  </h3>

  ${
    itens.length === 0

            ? `
              <div
                style="
                  padding:30px;
                  text-align:center;
                  border:1px solid #ddd;
                  border-radius:8px;
                "
              >
                Nenhum serviço faturado encontrado neste período.
              </div>
            `

            : `
              <table
                style="
                  width:100%;
                  border-collapse:collapse;
                "
              >

                <thead>

                  <tr>

                    <th
                      style="
                        padding:12px;
                        text-align:left;
                      "
                    >
                      Data
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:left;
                      "
                    >
                      Cliente
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:left;
                      "
                    >
                      Serviço
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:right;
                      "
                    >
                      Valor faturado
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:center;
                      "
                    >
                      Comissão
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:right;
                      "
                    >
                      Valor da comissão
                    </th>

                  </tr>

                </thead>


                <tbody>

                  ${linhas}

                </tbody>


                <tfoot>

                  <tr
                    style="
                      border-top:2px solid #222;
                    "
                  >

                    <td
                      colspan="3"
                      style="
                        padding:14px 12px;
                        font-weight:700;
                      "
                    >
                      Total
                    </td>

                    <td
                      style="
                        padding:14px 12px;
                        text-align:right;
                        font-weight:700;
                      "
                    >
                      ${
                        financeiroFormatarMoeda(
                          totalServicos
                        )
                      }
                    </td>

                    <td></td>

                    <td
                      style="
                        padding:14px 12px;
                        text-align:right;
                        font-weight:700;
                      "
                    >
                      ${
                        financeiroFormatarMoeda(
                          totalComissao
                        )
                      }
                    </td>

                  </tr>

                </tfoot>

              </table>
            `
            }


            <h3
          style="
            margin:32px 0 12px;
            padding-top:22px;
            border-top:1px solid #ddd;
            font-size:18px;
          "
        >
          Comissão pela venda de serviços
        </h3>

        ${
          itensVendasServicos.length === 0
            ? `
              <div
                style="
                  padding:25px;
                  text-align:center;
                  border:1px solid #ddd;
                  border-radius:8px;
                "
              >
                Nenhuma comissão de venda de serviço encontrada neste período.
              </div>
            `
            : `
              <div style="overflow-x:auto;">

                <table
                  style="
                    width:100%;
                    border-collapse:collapse;
                    min-width:720px;
                  "
                >

                  <thead>
                    <tr>
                      <th style="padding:12px;text-align:left;">
                        Data
                      </th>

                      <th style="padding:12px;text-align:left;">
                        Cliente
                      </th>

                      <th style="padding:12px;text-align:left;">
                        Serviço vendido
                      </th>

                      <th style="padding:12px;text-align:right;">
                        Valor da venda
                      </th>

                      <th style="padding:12px;text-align:center;">
                        Comissão
                      </th>

                      <th style="padding:12px;text-align:right;">
                        Valor da comissão
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    ${linhasVendasServicos}
                  </tbody>

                  <tfoot>
                    <tr style="border-top:2px solid #222;">

                      <td
                        colspan="3"
                        style="
                          padding:14px 12px;
                          font-weight:700;
                        "
                      >
                        Total
                      </td>

                      <td
                        style="
                          padding:14px 12px;
                          text-align:right;
                          font-weight:700;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            totalVendasServicos
                          )
                        }
                      </td>

                      <td></td>

                      <td
                        style="
                          padding:14px 12px;
                          text-align:right;
                          font-weight:700;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            totalComissaoVendasServicos
                          )
                        }
                      </td>

                    </tr>
                  </tfoot>

                </table>

              </div>
            `
        }


        <h3
          style="
            margin:32px 0 12px;
            padding-top:22px;
            border-top:1px solid #ddd;
            font-size:18px;
          "
        >
          Comissão de produtos
        </h3>


        ${
          itensProdutos.length === 0

            ? `
              <div
                style="
                  padding:25px;
                  text-align:center;
                  border:1px solid #ddd;
                  border-radius:8px;
                "
              >
                Nenhuma comissão de produto encontrada neste período.
              </div>
            `

            : `
              <table
                style="
                  width:100%;
                  border-collapse:collapse;
                "
              >

                <thead>
                  <tr>

                    <th
                      style="
                        padding:12px;
                        text-align:left;
                      "
                    >
                      Data
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:left;
                      "
                    >
                      Cliente
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:left;
                      "
                    >
                      Produto
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:right;
                      "
                    >
                      Valor da venda
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:center;
                      "
                    >
                      Comissão
                    </th>

                    <th
                      style="
                        padding:12px;
                        text-align:right;
                      "
                    >
                      Valor da comissão
                    </th>

                  </tr>
                </thead>

                <tbody>
                  ${linhasProdutos}
                </tbody>

                <tfoot>
                  <tr
                    style="
                      border-top:2px solid #222;
                    "
                  >

                    <td
                      colspan="3"
                      style="
                        padding:14px 12px;
                        font-weight:700;
                      "
                    >
                      Total
                    </td>

                    <td
                      style="
                        padding:14px 12px;
                        text-align:right;
                        font-weight:700;
                      "
                    >
                      ${
                        financeiroFormatarMoeda(
                          totalVendasProdutos
                        )
                      }
                    </td>

                    <td></td>

                    <td
                      style="
                        padding:14px 12px;
                        text-align:right;
                        font-weight:700;
                      "
                    >
                      ${
                        financeiroFormatarMoeda(
                          totalComissaoProdutos
                        )
                      }
                    </td>

                  </tr>
                </tfoot>

              </table>
            `
        }


        <h3
          style="
            margin:32px 0 12px;
            padding-top:22px;
            border-top:1px solid #ddd;
            font-size:18px;
          "
        >
          Comissão pela venda de pacotes
        </h3>

        ${
          itensPacotes.length === 0
            ? `
              <div
                style="
                  padding:25px;
                  text-align:center;
                  border:1px solid #ddd;
                  border-radius:8px;
                "
              >
                Nenhuma comissão de venda de pacote encontrada neste período.
              </div>
            `
            : `
              <div style="overflow-x:auto;">

                <table
                  style="
                    width:100%;
                    border-collapse:collapse;
                    min-width:720px;
                  "
                >

                  <thead>
                    <tr>
                      <th style="padding:12px;text-align:left;">
                        Data
                      </th>

                      <th style="padding:12px;text-align:left;">
                        Cliente
                      </th>

                      <th style="padding:12px;text-align:left;">
                        Pacote vendido
                      </th>

                      <th style="padding:12px;text-align:right;">
                        Valor da venda
                      </th>

                      <th style="padding:12px;text-align:center;">
                        Comissão
                      </th>

                      <th style="padding:12px;text-align:right;">
                        Valor da comissão
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    ${linhasPacotes}
                  </tbody>

                  <tfoot>
                    <tr style="border-top:2px solid #222;">

                      <td
                        colspan="3"
                        style="
                          padding:14px 12px;
                          font-weight:700;
                        "
                      >
                        Total
                      </td>

                      <td
                        style="
                          padding:14px 12px;
                          text-align:right;
                          font-weight:700;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            totalVendasPacotes
                          )
                        }
                      </td>

                      <td></td>

                      <td
                        style="
                          padding:14px 12px;
                          text-align:right;
                          font-weight:700;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            totalComissaoPacotes
                          )
                        }
                      </td>

                    </tr>
                  </tfoot>

                </table>

              </div>
            `
        }

      </div>
    `;

  }catch(erro){

    console.error(
      "Erro ao carregar detalhes:",
      erro
    );

    financeiroMostrarErro(
      resultado,
      erro?.message ||
      "Erro desconhecido."
    );

  }

}
/* =========================================================
   PAGAMENTO DE COMISSÃO
========================================================= */

let pagamentoComissaoAtual = null;
let assinaturaCanvas = null;
let assinaturaContexto = null;
let assinaturaDesenhando = false;
let assinaturaPossuiTraco = false;

window.FinanceiroProfissionais.abrirPagamentoPeriodo =
  abrirPagamentoComissaoPeriodo;
window.FinanceiroProfissionais.abrirPagamentoAutomatico =
  abrirPagamentoComissaoAutomatico;

window.FinanceiroProfissionais.confirmarPagamentoPeriodo =
  confirmarPagamentoComissaoPeriodo;

window.FinanceiroProfissionais.fecharModalPagamento =
  fecharModalPagamentoComissao;

window.FinanceiroProfissionais.limparAssinatura =
  limparAssinaturaPagamento;

window.FinanceiroProfissionais.visualizarRecibo =
  visualizarReciboComissao;

window.FinanceiroProfissionais.cancelarPagamento =
  cancelarPagamentoComissao;


function financeiroValorInput(valor){

  return Number(valor || 0).toFixed(2);

}

async function obterIdsItensComissaoBloqueados(){

  /*
  ==================================================
  REGRA DEFINITIVA

  PAGAMENTO ATIVO = SERVIÇO PAGO.

  A consulta dos vínculos é PAGINADA para impedir
  que o limite do Supabase deixe pagamentos de fora.
  ==================================================
  */


  /*
  ==================================================
  1. PAGAMENTOS
  ==================================================
  */

  const {
    data: pagamentos,
    error: erroPagamentos
  } =
    await supabaseClient
      .from("comissoes_pagamentos")
      .select(`
        id,
        profissional_id,
        data_inicio,
        data_fim,
        status
      `);


  if(erroPagamentos){
    throw erroPagamentos;
  }


  const pagamentosAtivos =
    (pagamentos || []).filter(
      pagamento => {

        const status =
          financeiroNormalizarStatus(
            pagamento.status
          );

        return ![
          "cancelado",
          "cancelada"
        ].includes(status);

      }
    );


  if(pagamentosAtivos.length === 0){
    return new Set();
  }


  const pagamentosIds =
    pagamentosAtivos.map(
      pagamento => pagamento.id
    );


  /*
  ==================================================
  2. BUSCA TODOS OS VÍNCULOS PAGOS

  IMPORTANTE:
  não fazemos mais uma consulta única.

  Buscamos página por página para não perder
  registros quando a tabela ficar grande.
  ==================================================
  */

  const idsPagos =
    new Set();


  const TAMANHO_PAGINA = 500;

  let inicio = 0;


  while(true){

    const {
      data: vinculos,
      error: erroVinculos
    } =
      await supabaseClient
        .from("comissoes_pagamentos_itens")
        .select(`
          pagamento_id,
          comanda_item_id
        `)
        .in(
          "pagamento_id",
          pagamentosIds
        )
        .range(
          inicio,
          inicio + TAMANHO_PAGINA - 1
        );


    if(erroVinculos){
      throw erroVinculos;
    }


    const pagina =
      vinculos || [];


    pagina.forEach(
      vinculo => {

        if(
          vinculo.comanda_item_id != null
        ){

          idsPagos.add(
            String(
              vinculo.comanda_item_id
            )
          );

        }

      }
    );


    if(
      pagina.length <
      TAMANHO_PAGINA
    ){
      break;
    }


    inicio += TAMANHO_PAGINA;

  }


  /*
  ==================================================
  3. PROTEÇÃO PARA FECHAMENTOS ANTIGOS

  Alguns fechamentos antigos foram criados antes
  de o sistema vincular corretamente cada item.

  Por isso mantemos a regra:
  profissional + período de fechamento ativo
  também significa pago.
  ==================================================
  */


  const pagamentosComPeriodo =
    pagamentosAtivos.filter(
      pagamento =>
        pagamento.profissional_id &&
        pagamento.data_inicio &&
        pagamento.data_fim
    );


  if(
    pagamentosComPeriodo.length === 0
  ){
    return idsPagos;
  }


  const datasInicio =
    pagamentosComPeriodo
      .map(
        pagamento =>
          pagamento.data_inicio
      )
      .sort();


  const datasFim =
    pagamentosComPeriodo
      .map(
        pagamento =>
          pagamento.data_fim
      )
      .sort();


  const menorData =
    datasInicio[0];


  const maiorData =
    datasFim[
      datasFim.length - 1
    ];


  /*
  ==================================================
  4. BUSCA COMANDAS DO HISTÓRICO
  ==================================================
  */

  let todasComandas = [];

  inicio = 0;


  while(true){

    const {
      data: comandas,
      error: erroComandas
    } =
      await supabaseClient
        .from("comandas")
        .select(`
          id,
          data,
          profissional_id,
          status,
          cancelada
        `)
        .gte(
          "data",
          menorData
        )
        .lte(
          "data",
          maiorData
        )
        .or(
          "cancelada.eq.false,cancelada.is.null"
        )
        .order(
          "id",
          {
            ascending:true
          }
        )
        .range(
          inicio,
          inicio + TAMANHO_PAGINA - 1
        );


    if(erroComandas){
      throw erroComandas;
    }


    const pagina =
      comandas || [];


    todasComandas.push(
      ...pagina
    );


    if(
      pagina.length <
      TAMANHO_PAGINA
    ){
      break;
    }


    inicio += TAMANHO_PAGINA;

  }
const comandasValidas =
  todasComandas.filter(
    comanda =>
      comanda.cancelada !== true
  );

if(
  comandasValidas.length === 0
){
  return idsPagos;
}


  /*
  ==================================================
  5. MAPA DAS COMANDAS
  ==================================================
  */

  const mapaComandas =
    new Map(
      comandasValidas.map(
        comanda => [
          String(comanda.id),
          comanda
        ]
      )
    );


  const idsComandas =
    comandasValidas.map(
      comanda => comanda.id
    );


/*
==================================================
6. BUSCA OS ITENS DAS COMANDAS DO HISTÓRICO
==================================================
*/

const itensHistoricos = [];

const TAMANHO_LOTE_COMANDAS = 200;

for(
  let i = 0;
  i < idsComandas.length;
  i += TAMANHO_LOTE_COMANDAS
){

  const loteComandas =
    idsComandas.slice(
      i,
      i + TAMANHO_LOTE_COMANDAS
    );

  const {
    data: itensLote,
    error: erroItensHistoricos
  } =
    await supabaseClient
      .from("comanda_itens")
      .select(`
        id,
        comanda_id,
        profissional_id
      `)
      .in(
        "comanda_id",
        loteComandas
      );

  if(erroItensHistoricos){
    throw erroItensHistoricos;
  }

  itensHistoricos.push(
    ...(itensLote || [])
  );

}


/*
==================================================
7. BLOQUEIA ITENS COBERTOS POR FECHAMENTOS ANTIGOS
==================================================
*/

itensHistoricos.forEach(item => {

  const comanda =
    mapaComandas.get(
      String(item.comanda_id)
    );

  if(!comanda){
    return;
  }

  const profissionalId =
    item.profissional_id ??
    comanda.profissional_id;

  if(!profissionalId){
    return;
  }

  const pertenceAFechamentoAtivo =
    pagamentosComPeriodo.some(
      pagamento => {

        const mesmoProfissional =
          String(
            pagamento.profissional_id
          ) ===
          String(profissionalId);

        const dentroDoPeriodo =
          comanda.data >=
            pagamento.data_inicio &&
          comanda.data <=
            pagamento.data_fim;

        return (
          mesmoProfissional &&
          dentroDoPeriodo
        );

      }
    );

  if(pertenceAFechamentoAtivo){

    idsPagos.add(
      String(item.id)
    );

  }

});


return idsPagos;

}
async function obterComissoesVendaBloqueadas(){

  const resultado = {
    servicos: new Set(),
    pacotes: new Set()
  };

  const {
    data: pagamentos,
    error: erroPagamentos
  } = await supabaseClient
    .from("comissoes_pagamentos")
    .select("id, status");

  if(erroPagamentos){
    throw erroPagamentos;
  }

  const pagamentosAtivos =
    (pagamentos || []).filter(pagamento => {

      const status =
        financeiroNormalizarStatus(
          pagamento.status
        );

      return ![
        "cancelado",
        "cancelada"
      ].includes(status);

    });

  if(pagamentosAtivos.length === 0){
    return resultado;
  }

  const pagamentosIds =
    pagamentosAtivos.map(
      pagamento => pagamento.id
    );

  const TAMANHO_PAGINA = 500;
  let inicio = 0;

  while(true){

    const {
      data: vinculos,
      error: erroVinculos
    } = await supabaseClient
      .from(
        "comissoes_vendas_pagamentos_itens"
      )
      .select(`
        pagamento_id,
        origem_tipo,
        comanda_item_id,
        pacote_cliente_id
      `)
      .in(
        "pagamento_id",
        pagamentosIds
      )
      .range(
        inicio,
        inicio + TAMANHO_PAGINA - 1
      );

    if(erroVinculos){
      throw erroVinculos;
    }

    const pagina =
      vinculos || [];

    pagina.forEach(vinculo => {

      if(
        vinculo.origem_tipo === "SERVICO" &&
        vinculo.comanda_item_id != null
      ){
        resultado.servicos.add(
          String(vinculo.comanda_item_id)
        );
      }

      if(
        vinculo.origem_tipo === "PACOTE" &&
        vinculo.pacote_cliente_id != null
      ){
        resultado.pacotes.add(
          String(vinculo.pacote_cliente_id)
        );
      }

    });

    if(pagina.length < TAMANHO_PAGINA){
      break;
    }

    inicio += TAMANHO_PAGINA;
  }

  return resultado;
}
function garantirModalPagamentoComissao(){

  let modal =
    document.getElementById(
      "modalPagamentoComissaoProfissional"
    );

  if(modal){
    return modal;
  }

  modal = document.createElement("div");

  modal.id =
    "modalPagamentoComissaoProfissional";

  modal.style.cssText = `
    display:none;
    position:fixed;
    inset:0;
    z-index:99999;
    background:rgba(0,0,0,0.48);
    align-items:center;
    justify-content:center;
    padding:20px;
  `;

  modal.innerHTML = `
    <div
      style="
        width:min(760px, 100%);
        max-height:92vh;
        overflow-y:auto;
        background:#fff;
        border-radius:14px;
        padding:24px;
        box-shadow:0 20px 50px rgba(0,0,0,0.25);
      "
    >
      <div
        style="
          display:flex;
          justify-content:space-between;
          align-items:flex-start;
          gap:15px;
        "
      >
        <div>
          <h2 style="margin:0;">
            Pagamento de comissão
          </h2>

          <p
            id="pagamentoComissaoSubtitulo"
            style="margin:5px 0 0;"
          ></p>
        </div>

        <button
          type="button"
          onclick="
            FinanceiroProfissionais
              .fecharModalPagamento()
          "
        >
          Fechar
        </button>
      </div>

      <div
        id="conteudoPagamentoComissao"
        style="margin-top:22px;"
      >
        Carregando...
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  return modal;

}


function fecharModalPagamentoComissao(){

  const modal =
    document.getElementById(
      "modalPagamentoComissaoProfissional"
    );

  if(modal){
    modal.style.display = "none";
  }

  pagamentoComissaoAtual = null;
  assinaturaCanvas = null;
  assinaturaContexto = null;
  assinaturaDesenhando = false;
  assinaturaPossuiTraco = false;

}


function prepararCanvasAssinatura(){

  assinaturaCanvas =
    document.getElementById(
      "pagamentoComissaoAssinaturaCanvas"
    );

  if(!assinaturaCanvas){
    return;
  }

  const proporcao =
    window.devicePixelRatio || 1;

  const largura =
    assinaturaCanvas.clientWidth || 600;

  const altura = 180;

  assinaturaCanvas.width =
    Math.floor(largura * proporcao);

  assinaturaCanvas.height =
    Math.floor(altura * proporcao);

  assinaturaCanvas.style.height =
    `${altura}px`;

  assinaturaContexto =
    assinaturaCanvas.getContext("2d");

  assinaturaContexto.scale(
    proporcao,
    proporcao
  );

  assinaturaContexto.lineWidth = 2;
  assinaturaContexto.lineCap = "round";
  assinaturaContexto.lineJoin = "round";
  assinaturaContexto.strokeStyle = "#111";

  assinaturaPossuiTraco = false;

  const obterPosicao = evento => {

    const retangulo =
      assinaturaCanvas
        .getBoundingClientRect();

    const toque =
      evento.touches?.[0] ||
      evento.changedTouches?.[0];

    const clienteX =
      toque?.clientX ??
      evento.clientX;

    const clienteY =
      toque?.clientY ??
      evento.clientY;

    return {
      x: clienteX - retangulo.left,
      y: clienteY - retangulo.top
    };

  };

  const iniciar = evento => {

    evento.preventDefault();

    assinaturaDesenhando = true;

    const ponto = obterPosicao(evento);

    assinaturaContexto.beginPath();

    assinaturaContexto.moveTo(
      ponto.x,
      ponto.y
    );

  };

  const desenhar = evento => {

    if(!assinaturaDesenhando){
      return;
    }

    evento.preventDefault();
const ponto = obterPosicao(evento);

    assinaturaContexto.lineTo(
      ponto.x,
      ponto.y
    );

    assinaturaContexto.stroke();

    assinaturaPossuiTraco = true;

  };

  const finalizar = evento => {

    if(evento){
      evento.preventDefault();
    }

    assinaturaDesenhando = false;

  };

  assinaturaCanvas.onmousedown = iniciar;
  assinaturaCanvas.onmousemove = desenhar;
  assinaturaCanvas.onmouseup = finalizar;
  assinaturaCanvas.onmouseleave = finalizar;

  assinaturaCanvas.ontouchstart = iniciar;
  assinaturaCanvas.ontouchmove = desenhar;
  assinaturaCanvas.ontouchend = finalizar;

}


function limparAssinaturaPagamento(){

  if(
    !assinaturaCanvas ||
    !assinaturaContexto
  ){
    return;
  }

  assinaturaContexto.clearRect(
    0,
    0,
    assinaturaCanvas.width,
    assinaturaCanvas.height
  );

  assinaturaPossuiTraco = false;

}
const FINANCEIRO_PROFISSIONAIS_DATA_CORTE = "2026-08-02";
async function abrirPagamentoComissaoAutomatico(
  profissionalId,
  dataFim
){
  if(!pode("financeiro_profissionais_conferir")){
  alert(
    "Você não tem permissão para conferir pagamentos."
  );
  return;
}

  if(!profissionalId || !dataFim){
    alert("Dados do pagamento inválidos.");
    return;
  }

  try{

  // Procura TODOS os serviços válidos até a data escolhida.

const comandasValidas =
  await buscarTodasComandasFinanceiroAte(
    dataFim
  );

const idsComandas =
  comandasValidas.map(
    comanda => comanda.id
  );


    if(idsComandas.length === 0){
      alert(
        "Não existem serviços pendentes até esta data."
      );
      return;
    }


    const mapaComandas = {};

    comandasValidas.forEach(comanda => {
      mapaComandas[comanda.id] = comanda;
    });


    const itensRecebidos = [];

const TAMANHO_LOTE_COMANDAS = 200;

for(
  let i = 0;
  i < idsComandas.length;
  i += TAMANHO_LOTE_COMANDAS
){

  const loteIdsComandas =
    idsComandas.slice(
      i,
      i + TAMANHO_LOTE_COMANDAS
    );

  const {
    data: itensLote,
    error: erroItens
  } =
    await supabaseClient
      .from("comanda_itens")
      .select(`
        id,
        comanda_id,
        profissional_id
      `)
      .in(
        "comanda_id",
        loteIdsComandas
      );

  if(erroItens){
    throw erroItens;
  }

  itensRecebidos.push(
    ...(itensLote || [])
  );

}


    const idsBloqueados =
      await obterIdsItensComissaoBloqueados();


    const itensPendentesProfissional =
      (itensRecebidos || []).filter(item => {

        const comanda =
          mapaComandas[item.comanda_id];

        const profissionalItem =
          item.profissional_id ??
          comanda?.profissional_id;

        return (
          profissionalItem != null &&
          String(profissionalItem) ===
            String(profissionalId) &&
          !idsBloqueados.has(
            String(item.id)
          )
        );

      });


    /*
      Descobre qual é o serviço pendente
      mais antigo.

      Essa data será usada somente para abrir
      a função antiga.

      A segurança real continua sendo feita
      pelos IDs dos itens já pagos.
    */

    let dataInicio = dataFim;


    if(itensPendentesProfissional.length > 0){

      const datas =
        itensPendentesProfissional
          .map(item =>
            mapaComandas[
              item.comanda_id
            ]?.data
          )
          .filter(Boolean)
          .sort();

      if(datas.length > 0){
        dataInicio = datas[0];
      }

    }else{

      /*
        Pode não haver comissão nova,
        mas ainda existir saldo anterior ou vale.
        Nesse caso usamos o último fechamento
        como referência.
      */

      const {
        data: pagamentos,
        error: erroPagamentos
      } =
        await supabaseClient
          .from("comissoes_pagamentos")
          .select(`
            data_fim,
            status
          `)
          .eq(
            "profissional_id",
            profissionalId
          )
          .lte(
            "data_fim",
            dataFim
          )
          .order(
            "data_fim",
            {
              ascending:false
            }
          )
          .limit(20);

      if(erroPagamentos){
        throw erroPagamentos;
      }


      const ultimoValido =
        (pagamentos || []).find(
          pagamento => {

            const status =
              financeiroNormalizarStatus(
                pagamento.status
              );

            return ![
              "cancelado",
              "cancelada"
            ].includes(status);

          }
        );


      if(ultimoValido?.data_fim){
        dataInicio =
          ultimoValido.data_fim;
      }

    }


 await carregarDetalhesFinanceiroProfissional(
  profissionalId,
  dataInicio,
  dataFim
);

  }catch(erro){

    console.error(
      "Erro ao preparar pagamento automático:",
      erro
    );

    alert(
      erro?.message ||
      "Não foi possível preparar o pagamento."
    );

  }

}
async function abrirPagamentoComissaoPeriodo(
  profissionalId,
  dataInicio,
  dataFim
){
  if(!pode("financeiro_profissionais_pagar")){
  alert(
    "Você não tem permissão para pagar comissões."
  );
  return;
}

  const modal =
    garantirModalPagamentoComissao();

  const conteudo =
    document.getElementById(
      "conteudoPagamentoComissao"
       );

  const subtitulo =
    document.getElementById(
      "pagamentoComissaoSubtitulo"
    );

  modal.style.display = "flex";

  conteudo.innerHTML =
    "Calculando fechamento...";

  try{

    const profissionais =
      await obterProfissionais();

    const profissional =
      (profissionais || []).find(
        item =>
          String(item.id) ===
          String(profissionalId)
      );

    if(!profissional){
      throw new Error(
        "Profissional não encontrado."
      );
    }

const comandasValidas =
  await buscarTodasComandasFinanceiroAte(
    dataFim
  );

const mapaComandas = {};

    comandasValidas.forEach(comanda => {

      mapaComandas[comanda.id] =
        comanda;

    });

    const idsComandas =
      comandasValidas.map(
        comanda => comanda.id
      );

 const idsBloqueados =
  await obterIdsItensComissaoBloqueados();

const vendasBloqueadas =
  await obterComissoesVendaBloqueadas();

let itensProfissional = [];

if(idsComandas.length > 0){

  const TAMANHO_LOTE_COMANDAS = 200;

  let todosItens = [];

  for(
    let i = 0;
    i < idsComandas.length;
    i += TAMANHO_LOTE_COMANDAS
  ){

    const loteIdsComandas =
      idsComandas.slice(
        i,
        i + TAMANHO_LOTE_COMANDAS
      );

    const {
      data: itensLote,
      error: erroItens
    } =
      await supabaseClient
        .from("comanda_itens")
        .select(`
  id,
  comanda_id,
  profissional_id,
  vendedor_id,
  tipo_item,
  produto_id,
  quantidade,
  descricao,
  valor,
  comissao_percentual,
  comissao_venda_percentual,
  comissao_venda_valor
`)
        .in(
          "comanda_id",
          loteIdsComandas
        );

    if(erroItens){
      throw erroItens;
    }

    todosItens.push(
      ...(itensLote || [])
    );
  }

const itensServicosPagamento =
  todosItens.filter(item => {

    const tipoItem =
      String(item.tipo_item || "")
        .trim()
        .toUpperCase();

    if(tipoItem === "PRODUTO"){
      return false;
    }

    const comanda =
      mapaComandas[item.comanda_id];

    const profissionalItem =
      item.profissional_id ??
      comanda?.profissional_id;

    return (
      profissionalItem != null &&
      String(profissionalItem).trim() ===
        String(profissionalId).trim() &&
      !idsBloqueados.has(
        String(item.id)
      )
    );

  });


const itensVendasPagamento =
  todosItens.filter(item => {

    const tipoItem =
      String(item.tipo_item || "")
        .trim()
        .toUpperCase();

    const vendidoPeloProfissional =
      item.vendedor_id != null &&
      String(item.vendedor_id).trim() ===
        String(profissionalId).trim();

    const possuiComissaoVenda =
      Number(
        item.comissao_venda_percentual || 0
      ) > 0 ||
      Number(
        item.comissao_venda_valor || 0
      ) > 0;

    const vendaJaPaga =
      vendasBloqueadas.servicos.has(
        String(item.id)
      );

  return (
  vendidoPeloProfissional &&
  possuiComissaoVenda &&
  !vendaJaPaga
);

  });


itensProfissional = [
  ...itensServicosPagamento.map(item => ({
    ...item,
    tipo_comissao_financeiro:
      "EXECUCAO"
  })),

  ...itensVendasPagamento.map(item => ({
    ...item,
    tipo_comissao_financeiro:
      "VENDA"
  }))
];

}


const {
  data: pacotesPagamentoResposta,
  error: erroPacotesPagamento
} = await supabaseClient
  .from("pacotes_clientes")
  .select(`
    id,
    data_compra,
    vendedor_id,
    comissao_venda_percentual,
    comissao_venda_valor,
    status,
    pacotes(valor)
  `)
  .eq(
    "vendedor_id",
    profissionalId
  )
  .gte(
    "data_compra",
    FINANCEIRO_PROFISSIONAIS_DATA_CORTE
  )
  .lte(
    "data_compra",
    dataFim
  );

if(erroPacotesPagamento){
  throw erroPacotesPagamento;
}

const pacotesPagamento =
  (pacotesPagamentoResposta || [])
    .filter(item => {

      const possuiComissao =
        Number(
          item.comissao_venda_percentual || 0
        ) > 0 ||
        Number(
          item.comissao_venda_valor || 0
        ) > 0;

      const jaFoiPago =
        vendasBloqueadas.pacotes.has(
          String(item.id)
        );

      const status =
        financeiroNormalizarStatus(
          item.status
        );

      const cancelado =
        [
          "cancelado",
          "cancelada"
        ].includes(status);

      return (
        possuiComissao &&
        !jaFoiPago &&
        !cancelado
      );

    });


if(
  itensProfissional.length === 0 &&
  pacotesPagamento.length === 0
){

  throw new Error(
    "Não existem comissões pendentes neste período."
  );

}


const comissaoItensPeriodo =
  itensProfissional.reduce(
    (total, item) => {

      const valor =
        Number(item.valor || 0);

      const tipoComissao =
        item.tipo_comissao_financeiro;

      if(tipoComissao === "VENDA"){

        const percentualVenda =
          Number(
            item.comissao_venda_percentual || 0
          );

        const valorVendaSalvo =
          Number(
            item.comissao_venda_valor || 0
          );

        const comissaoVenda =
          valorVendaSalvo > 0
            ? valorVendaSalvo
            : Number(
                (
                  valor *
                  percentualVenda /
                  100
                ).toFixed(2)
              );

        return total + comissaoVenda;
      }

      const percentualExecucao =
        Number(
          item.comissao_percentual || 0
        );

      const comissaoExecucao =
        Number(
          (
            valor *
            percentualExecucao /
            100
          ).toFixed(2)
        );

          return total + comissaoExecucao;

    },
       0
  );


const comissaoPacotesPeriodo =
  pacotesPagamento.reduce(
    (total, item) => {

      const valorVenda =
        Number(
          item.pacotes?.valor || 0
        );

      const percentual =
        Number(
          item.comissao_venda_percentual || 0
        );

      const valorSalvo =
        Number(
          item.comissao_venda_valor || 0
        );

      const valorComissao =
        valorSalvo > 0
          ? valorSalvo
          : Number(
              (
                valorVenda *
                percentual /
                100
              ).toFixed(2)
            );

      return total + valorComissao;

    },
    0
  );


const comissaoPeriodo =
  comissaoItensPeriodo +
  comissaoPacotesPeriodo;


const {
  data: ultimoPagamento,
  error: erroUltimoPagamento
} =
  await supabaseClient
    .from("comissoes_pagamentos")
    .select(`
      id,
      saldo_resultante,
      data_fim,
      data_pagamento,
      status,
      created_at
    `)
    .eq(
      "profissional_id",
      profissionalId
    )
    .order(
      "created_at",
      {
        ascending: false
      }
    )
    .limit(50);

if(erroUltimoPagamento){
  throw erroUltimoPagamento;
}

const pagamentoAnterior =
  (ultimoPagamento || []).find(
    pagamento => {

      const status =
        financeiroNormalizarStatus(
          pagamento.status
        );

      return ![
        "cancelado",
        "cancelada"
      ].includes(status);

    }
  );

const saldoAnterior =
  Number(
    pagamentoAnterior?.saldo_resultante || 0
  );

const {
  data: vales,
  error: erroVales
} =
  await supabaseClient
    .from("profissionais_vales")
    .select(`
      id,
      profissional_id,
      data_vale,
      valor,
      descricao,
      status,
      pagamento_comissao_id
    `)
    .eq(
  "profissional_id",
  profissionalId
)
.gte(
  "data_vale",
  FINANCEIRO_PROFISSIONAIS_DATA_CORTE
)
.lte(
  "data_vale",
  dataFim
)
.is(
  "pagamento_comissao_id",
  null
);

if(erroVales){
  throw erroVales;
}

    const valesPendentes =
  (vales || []).filter(
    financeiroValeEstaPendente
  );
    const totalVales =
      valesPendentes.reduce(
        (total, vale) =>
          total +
          Number(vale.valor || 0),
        0
      );

const totalDevido =
  comissaoPeriodo +
  saldoAnterior -
  totalVales;


pagamentoComissaoAtual = {
  profissionalId,

  profissionalNome:
    profissional.nome,

  unidadeId:
    profissional.unidade_id || null,

  dataInicio,
  dataFim,
  comissaoPeriodo,
  saldoAnterior,
  totalVales,
  totalDevido,

  valesIds:
    valesPendentes.map(
      vale => vale.id
    ),

  itensIds:
    itensProfissional
      .filter(item =>
        item.tipo_comissao_financeiro ===
        "EXECUCAO"
      )
      .map(item => item.id),

    vendasItensIds:
    itensProfissional
      .filter(item =>
        item.tipo_comissao_financeiro ===
        "VENDA"
      )
      .map(item => item.id),

  pacotesIds:
    pacotesPagamento.map(
      item => item.id
    )
};

    subtitulo.textContent =
      `${profissional.nome} — ${
        financeiroFormatarData(
          dataInicio
        )
      } até ${
        financeiroFormatarData(
          dataFim
        )
      }`;


    conteudo.innerHTML = `

      <div
        style="
          display:grid;
          gap:12px;
          padding:18px;
          border:1px solid #e5e5e5;
          border-radius:10px;
        "
      >
        <div
          style="
            display:flex;
            justify-content:space-between;
            gap:15px;
          "
        >
          <span>
            Comissão do período
            (${itensProfissional.length} serviço(s))
          </span>

          <strong>
            ${
              financeiroFormatarMoeda(
                comissaoPeriodo
              )
            }
          </strong>
        </div>

        <div
          style="
            display:flex;
            justify-content:space-between;
            gap:15px;
          "
        >
          <span>Saldo anterior</span>

          <strong
  style="
    ${
      saldoAnterior > 0
        ? "color:#15803d;"
        : saldoAnterior < 0
          ? "color:#b42318;"
          : ""
    }
  "
>
  ${
    financeiroFormatarMoeda(
      saldoAnterior
    )
  }
</strong>
        </div>

        <div
          style="
            display:flex;
            justify-content:space-between;
            gap:15px;
          "
        >
          <span>
             Vales descontados
            ${
              valesPendentes.length > 0
                ? `(${valesPendentes.length})`
                : ""
            }
          </span>

          <strong style="color:#b42318;">
  -${
    financeiroFormatarMoeda(
      totalVales
    )
  }
</strong>
        </div>

        <div
          style="
            border-top:2px solid #222;
            padding-top:13px;
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:15px;
          "
        >
          <strong>Total líquido</strong>

          <<strong
  style="
    font-size:23px;
    ${
      totalDevido > 0
        ? "color:#15803d;"
        : totalDevido < 0
          ? "color:#b42318;"
          : ""
    }
  "
>
            ${
              financeiroFormatarMoeda(
                totalDevido
              )
            }
          </strong>
        </div>
      </div>


      <div
        style="
          display:grid;
          grid-template-columns:
            repeat(
              auto-fit,
              minmax(220px, 1fr)
            );
          gap:15px;
          margin-top:20px;
        "
      >
        <div>
          <label
            for="pagamentoComissaoValorPago"
            style="
              display:block;
              margin-bottom:6px;
              font-weight:600;
            "
          >
            Valor pago
          </label>

          <input
            id="pagamentoComissaoValorPago"
            type="number"
            min="0"
            step="0.01"
            value="${
              financeiroValorInput(
                Math.max(
                  totalDevido,
                  0
                )
              )
            }"
            style="width:100%;"
          >
        </div>

        <div>
          <label
            for="pagamentoComissaoData"
            style="
              display:block;
              margin-bottom:6px;
              font-weight:600;
            "
          >
            Data do pagamento
          </label>

          <input
            id="pagamentoComissaoData"
            type="date"
            value="${
              financeiroDataLocalISO(
                new Date()
              )
            }"
            style="width:100%;"
          >
        </div>
      </div>


      <div style="margin-top:15px;">
        <label
          for="pagamentoComissaoObservacoes"
          style="
            display:block;
            margin-bottom:6px;
            font-weight:600;
          "
        >
          Observações
        </label>
<textarea
  id="pagamentoComissaoObservacoes"
  rows="2"
  style="
    width:100%;
    min-height:60px;
    resize:vertical;
  "
  placeholder="Observação opcional"
></textarea>
      </div>


      <div style="margin-top:18px;">
        <div
          style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:10px;
            margin-bottom:7px;
          "
        >
          <label style="font-weight:600;">
            Assinatura da profissional
          </label>

          <button
            type="button"
            onclick="
              FinanceiroProfissionais
                .limparAssinatura()
            "
          >
            Limpar assinatura
          </button>
        </div>

        <canvas
          id="pagamentoComissaoAssinaturaCanvas"
          style="
            display:block;
            width:100%;
            height:180px;
            border:1px solid #bbb;
            border-radius:8px;
            background:#fff;
            touch-action:none;
            cursor:crosshair;
          "
        ></canvas>

        <small
          style="
            display:block;
            margin-top:6px;
          "
        >
          Assine usando o mouse ou o dedo.
        </small>
      </div>


      <div style="margin-top:15px;">
        <label
          for="pagamentoComissaoAssinaturaNome"
          style="
            display:block;
            margin-bottom:6px;
            font-weight:600;
          "
        >
          Nome da profissional
        </label>

        <input
          id="pagamentoComissaoAssinaturaNome"
          type="text"
          value="${
            financeiroEscaparHTML(
              profissional.nome
            )
          }"
          style="width:100%;"
        >

        <label
          style="
            display:flex;
            align-items:flex-start;
            gap:9px;
            margin-top:12px;
            cursor:pointer;
          "
        >
          <input
            id="pagamentoComissaoConfirmarAssinatura"
            type="checkbox"
            style="margin-top:3px;"
          >

          <span>
            Confirmo que os valores foram conferidos e que o pagamento foi realizado.
          </span>
        </label>
      </div>


      <div
        style="
          display:flex;
          justify-content:flex-end;
          gap:10px;
          margin-top:22px;
        "
      >
        <button
          type="button"
          onclick="
            FinanceiroProfissionais
              .fecharModalPagamento()
          "
        >
          Cancelar
        </button>

        <button
          id="botaoConfirmarPagamentoComissao"
          type="button"
          class="principal"
          onclick="
            FinanceiroProfissionais
              .confirmarPagamentoPeriodo()
          "
        >
          Finalizar pagamento
        </button>
      </div>
    `;

    requestAnimationFrame(
      prepararCanvasAssinatura
    );

  }catch(erro){

    console.error(
      "Erro ao abrir pagamento:",
      erro
    );

    financeiroMostrarErro(
      conteudo,
      erro?.message ||
      "Erro desconhecido."
    );

  }

}


async function confirmarPagamentoComissaoPeriodo(){
  if(!pode("financeiro_profissionais_pagar")){
  alert(
    "Você não tem permissão para finalizar pagamentos de comissão."
  );
  return;
}

  if(!pagamentoComissaoAtual){

    alert(
      "Os dados do pagamento não foram carregados."
    );

    return;
  }

  const valorPago =
    Number(
      document.getElementById(
        "pagamentoComissaoValorPago"
      )?.value || 0
    );

  const dataPagamento =
    document.getElementById(
      "pagamentoComissaoData"
    )?.value;

  const observacoes =
    document.getElementById(
      "pagamentoComissaoObservacoes"
    )?.value?.trim() || null;

  const assinaturaNome =
    document.getElementById(
      "pagamentoComissaoAssinaturaNome"
    )?.value?.trim();

  const assinaturaConfirmada =
    document.getElementById(
      "pagamentoComissaoConfirmarAssinatura"
    )?.checked;

  const botao =
    document.getElementById(
      "botaoConfirmarPagamentoComissao"
    );


  if(
    !Number.isFinite(valorPago) ||
    valorPago < 0
  ){

    alert("Informe um valor pago válido.");
    return;

  }


  if(!dataPagamento){

    alert("Informe a data do pagamento.");
    return;

  }


  if(!assinaturaNome){

    alert("Informe o nome da profissional.");
    return;

  }


  if(!assinaturaPossuiTraco){

    alert(
      "A profissional precisa assinar no campo indicado."
    );

    return;

  }


  if(!assinaturaConfirmada){

    alert(
      "Confirme a conferência e a realização do pagamento."
    );

    return;

  }


  if(botao){

    botao.disabled = true;
    botao.textContent = "Finalizando...";

  }


  let pagamentoCriadoId = null;


  try{

    /*
    ==================================================
    1. CONFERE NOVAMENTE QUAIS ITENS JÁ FORAM PAGOS
    ==================================================
    */

    const idsOriginais = [
  ...new Set(
    (
      pagamentoComissaoAtual.itensIds ||
      []
    )
      .filter(Boolean)
      .map(String)
  )
];

const vendasIdsOriginais = [
  ...new Set(
    (
      pagamentoComissaoAtual.vendasItensIds ||
      []
    )
      .filter(Boolean)
      .map(String)
  )
];

const pacotesIdsOriginais = [
  ...new Set(
    (
      pagamentoComissaoAtual.pacotesIds ||
      []
    )
      .filter(Boolean)
      .map(String)
  )
];

if(
  idsOriginais.length === 0 &&
  vendasIdsOriginais.length === 0 &&
  pacotesIdsOriginais.length === 0
){
  throw new Error(
    "Não existem comissões pendentes para este pagamento."
  );
}


/*
==========================================
CONFERE SERVIÇOS JÁ PAGOS
==========================================
*/

const idsJaPagos =
  await obterIdsItensComissaoBloqueados();

const itensIdsValidos =
  idsOriginais.filter(
    id =>
      !idsJaPagos.has(
        String(id)
      )
  );

if(
  itensIdsValidos.length !==
  idsOriginais.length
){
  throw new Error(
    "Um ou mais serviços já foram pagos em outro fechamento. Feche esta tela, atualize o financeiro e confira novamente."
  );
}


/*
==========================================
CONFERE VENDAS DE PRODUTOS JÁ PAGAS
==========================================
*/

const vendasJaPagas =
  await obterComissoesVendaBloqueadas();

const vendasItensIdsValidos =
  vendasIdsOriginais.filter(
    id =>
      !vendasJaPagas.servicos.has(
        String(id)
      )
  );

if(
  vendasItensIdsValidos.length !==
  vendasIdsOriginais.length
){
  throw new Error(
    "Uma ou mais comissões de produtos já foram pagas em outro fechamento. Atualize o financeiro e confira novamente."
  );
}

const pacotesIdsValidos =
  pacotesIdsOriginais.filter(
    id =>
      !vendasJaPagas.pacotes.has(
        String(id)
      )
  );

if(
  pacotesIdsValidos.length !==
  pacotesIdsOriginais.length
){
  throw new Error(
    "Uma ou mais comissões de pacotes já foram pagas em outro fechamento. Atualize o financeiro e confira novamente."
  );
}

if(
  itensIdsValidos.length === 0 &&
  vendasItensIdsValidos.length === 0 &&
  pacotesIdsValidos.length === 0
){
  throw new Error(
    "Todas as comissões desta tela já foram incluídas em pagamentos anteriores."
  );
}
      const todosIdsValidos = [
  ...new Set([
    ...itensIdsValidos,
    ...vendasItensIdsValidos
  ])
];

const {
  data: itensValidos,
  error: erroItensValidos
} = await supabaseClient
  .from("comanda_itens")
  .select(`
    id,
    tipo_item,
    valor,
    comissao_percentual,
    comissao_venda_percentual,
    comissao_venda_valor
  `)
  .in(
    "id",
    todosIdsValidos
  );


    if(erroItensValidos){
      throw erroItensValidos;
    }


 const mapaItensValidos =
  new Map(
    (itensValidos || []).map(
      item => [
        String(item.id),
        item
      ]
    )
  );


const comissaoExecucaoReal =
  itensIdsValidos.reduce(
    (total, itemId) => {

      const item =
        mapaItensValidos.get(
          String(itemId)
        );

      if(!item){
        return total;
      }

      const valor =
        Number(item.valor || 0);

      const percentual =
        Number(
          item.comissao_percentual || 0
        );

      return total + Number(
        (
          valor *
          percentual /
          100
        ).toFixed(2)
      );

    },
    0
  );


const comissaoVendaReal =
  vendasItensIdsValidos.reduce(
    (total, itemId) => {

      const item =
        mapaItensValidos.get(
          String(itemId)
        );

      if(!item){
        return total;
      }

      const valor =
        Number(item.valor || 0);

      const percentual =
        Number(
          item.comissao_venda_percentual || 0
        );

      const valorSalvo =
        Number(
          item.comissao_venda_valor || 0
        );

      const comissao =
        valorSalvo > 0
          ? valorSalvo
          : Number(
              (
                valor *
                percentual /
                100
              ).toFixed(2)
            );

      return total + comissao;

    },
    0
  );

let pacotesValidos = [];

if(pacotesIdsValidos.length > 0){

  const {
    data: pacotesValidosResposta,
    error: erroPacotesValidos
  } = await supabaseClient
    .from("pacotes_clientes")
    .select(`
      id,
      comissao_venda_percentual,
      comissao_venda_valor,
      pacotes(valor)
    `)
    .in(
      "id",
      pacotesIdsValidos
    );

  if(erroPacotesValidos){
    throw erroPacotesValidos;
  }

  pacotesValidos =
    pacotesValidosResposta || [];
}


const comissaoPacotesReal =
  pacotesValidos.reduce(
    (total, item) => {

      const valorVenda =
        Number(
          item.pacotes?.valor || 0
        );

      const percentual =
        Number(
          item.comissao_venda_percentual || 0
        );

      const valorSalvo =
        Number(
          item.comissao_venda_valor || 0
        );

      const valorComissao =
        valorSalvo > 0
          ? valorSalvo
          : Number(
              (
                valorVenda *
                percentual /
                100
              ).toFixed(2)
            );

      return total + valorComissao;

    },
    0
  );


const comissaoReal =
  comissaoExecucaoReal +
  comissaoVendaReal +
  comissaoPacotesReal;
    /*
    ==================================================
    3. VALES

       CONFERE NOVAMENTE QUAIS AINDA ESTÃO PENDENTES.
    ==================================================
    */

    const valesIdsOriginais =
      [
        ...new Set(
          (
            pagamentoComissaoAtual.valesIds ||
            []
          )
            .filter(Boolean)
            .map(String)
        )
      ];


    let valesIdsValidos = [];
    let totalValesReal = 0;


    if(valesIdsOriginais.length > 0){

      const {
        data: valesValidos,
        error: erroValesValidos
      } =
        await supabaseClient
          .from("profissionais_vales")
          .select(`
            id,
            valor,
            status,
            pagamento_comissao_id
          `)
          .in(
            "id",
            valesIdsOriginais
          );


      if(erroValesValidos){
        throw erroValesValidos;
      }


     const valesPendentes =
  (valesValidos || []).filter(
    financeiroValeEstaPendente
  );


      valesIdsValidos =
        valesPendentes.map(
          vale => vale.id
        );


      totalValesReal =
        valesPendentes.reduce(
          (total, vale) =>
            total +
            Number(vale.valor || 0),
          0
        );

    }


   /*
==================================================
4. SALDO ANTERIOR
==================================================
*/

const saldoAnteriorReal =
  Number(
    pagamentoComissaoAtual
      .saldoAnterior || 0
  );

const totalDevidoReal =
  comissaoReal +
  saldoAnteriorReal -
  totalValesReal;

const saldoResultante =
  totalDevidoReal -
  valorPago;

const assinaturaImagem =
  assinaturaCanvas
    .toDataURL("image/png");


/*
==================================================
5. DESCOBRE A DATA REAL DO ITEM PENDENTE MAIS ANTIGO

DATA INICIAL PASSA A SER INFORMATIVA.
==================================================
*/

    const {
      data: itensComComanda,
      error: erroItensComComanda
    } =
      await supabaseClient
        .from("comanda_itens")
        .select(`
          id,
          comanda_id
        `)
        .in(
          "id",
      todosIdsValidos
        );


    if(erroItensComComanda){
      throw erroItensComComanda;
    }


    const idsComandas =
      [
        ...new Set(
          (itensComComanda || [])
            .map(item => item.comanda_id)
            .filter(Boolean)
        )
      ];


    let dataInicioReal =
      pagamentoComissaoAtual.dataFim;


    if(idsComandas.length > 0){

      const {
        data: comandasItens,
        error: erroComandasItens
      } =
        await supabaseClient
          .from("comandas")
          .select(`
            id,
            data
          `)
          .in(
            "id",
            idsComandas
          )
          .order(
            "data",
            {
              ascending:true
            }
          );


      if(erroComandasItens){
        throw erroComandasItens;
      }


      if(comandasItens?.[0]?.data){

        dataInicioReal =
          comandasItens[0].data;

      }

    }


    /*
    ==================================================
    6. CRIA O PAGAMENTO
    ==================================================
    */

    const {
      data: pagamentoCriado,
      error: erroPagamento
    } =
      await supabaseClient
        .from("comissoes_pagamentos")
        .insert({

          unidade_id:
            pagamentoComissaoAtual.unidadeId,

          profissional_id:
            pagamentoComissaoAtual.profissionalId,

          data_inicio:
            dataInicioReal,

          data_fim:
            pagamentoComissaoAtual.dataFim,

          data_pagamento:
            dataPagamento,

          comissao_periodo:
            comissaoReal,

          saldo_anterior:
            saldoAnteriorReal,

          total_vales:
            totalValesReal,

          total_devido:
            totalDevidoReal,

        valor_pago:
  valorPago,

          saldo_resultante:
            saldoResultante,

          observacoes,

          registrado_por:
            typeof usuarioLogado !==
              "undefined"
              ? usuarioLogado?.id || null
              : null,

          status:
            "ATIVO",

          assinatura:
            `Assinado por ${assinaturaNome}`,

          assinatura_data:
            new Date().toISOString(),

          assinatura_nome:
            assinaturaNome,

          assinatura_imagem:
            assinaturaImagem

        })
        .select("id")
        .single();


    if(erroPagamento){
      throw erroPagamento;
    }


    pagamentoCriadoId =
      pagamentoCriado.id;

/*
==================================================
7. VINCULA EXATAMENTE OS ITENS PAGOS
==================================================
*/

const idsParaVincular =
  [
    ...new Set(
      itensIdsValidos.map(String)
    )
  ];


/*
==================================================
VERIFICA VÍNCULOS ANTIGOS

A constraint do banco permite somente um vínculo
por comanda_item_id.

Se existir vínculo pertencente a pagamento
cancelado, removemos antes de criar o novo.

Se pertencer a pagamento ativo, interrompemos:
esse serviço já foi pago.
==================================================
*/

if(idsParaVincular.length > 0){

  const {
    data: vinculosExistentes,
    error: erroVinculosExistentes
  } =
    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .select(`
        pagamento_id,
        comanda_item_id
      `)
      .in(
        "comanda_item_id",
        idsParaVincular
      );


  if(erroVinculosExistentes){
    throw erroVinculosExistentes;
  }


  const pagamentosIdsExistentes =
    [
      ...new Set(
        (vinculosExistentes || [])
          .map(
            vinculo =>
              vinculo.pagamento_id
          )
          .filter(Boolean)
      )
    ];


  let pagamentosExistentes = [];


  if(pagamentosIdsExistentes.length > 0){

    const {
      data,
      error
    } =
      await supabaseClient
        .from("comissoes_pagamentos")
        .select(`
          id,
          status
        `)
        .in(
          "id",
          pagamentosIdsExistentes
        );


    if(error){
      throw error;
    }


    pagamentosExistentes =
      data || [];
  }


  const statusPorPagamento =
    new Map(
      pagamentosExistentes.map(
        pagamento => [
          String(pagamento.id),
          financeiroNormalizarStatus(
            pagamento.status
          )
        ]
      )
    );


  const idsComVinculoAtivo =
    new Set();


  const idsComVinculoCancelado =
    [];


  (vinculosExistentes || [])
    .forEach(vinculo => {

      const status =
        statusPorPagamento.get(
          String(vinculo.pagamento_id)
        );


      if(
        status === "cancelado" ||
        status === "cancelada"
      ){

        idsComVinculoCancelado.push(
          vinculo.comanda_item_id
        );

        return;
      }


      idsComVinculoAtivo.add(
        String(vinculo.comanda_item_id)
      );

    });


  /*
  Segurança:
  nenhum serviço deste pagamento pode estar
  vinculado a outro fechamento ativo.
  */

  const conflitoAtivo =
    idsParaVincular.some(
      id =>
        idsComVinculoAtivo.has(
          String(id)
        )
    );


  if(conflitoAtivo){

    /*
    Remove o pagamento que acabamos de criar,
    pois os itens ainda não foram vinculados.
    */

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );


    throw new Error(
      "Um ou mais serviços já pertencem a outro pagamento ativo. Atualize o financeiro e tente novamente."
    );
  }


  /*
  Libera vínculos antigos pertencentes
  exclusivamente a pagamentos cancelados.
  */

  if(idsComVinculoCancelado.length > 0){

    const {
      error: erroRemoverCancelados
    } =
      await supabaseClient
        .from("comissoes_pagamentos_itens")
        .delete()
        .in(
          "comanda_item_id",
          [
            ...new Set(
              idsComVinculoCancelado
            )
          ]
        );


    if(erroRemoverCancelados){

      await supabaseClient
        .from("comissoes_pagamentos")
        .delete()
        .eq(
          "id",
          pagamentoCriadoId
        );

      throw erroRemoverCancelados;
    }
  }


  /*
  Agora todos os itens estão livres.
  Vincula TODOS ao pagamento recém-criado.
  */

  const vinculosItens =
    idsParaVincular.map(
      itemId => ({
        pagamento_id:
          pagamentoCriadoId,

        comanda_item_id:
          itemId
      })
    );


  const {
    error: erroInserirVinculos
  } =
    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .insert(
        vinculosItens
      );


  if(erroInserirVinculos){

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );


    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );


    throw erroInserirVinculos;
  }


  /*
  Conferência final.

  Não consideramos o pagamento concluído se
  todos os serviços não estiverem efetivamente
  vinculados ao fechamento.
  */

  const {
    data: vinculosConfirmados,
    error: erroConfirmacao
  } =
    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .select("comanda_item_id")
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );


  if(erroConfirmacao){
    throw erroConfirmacao;
  }


  const idsConfirmados =
    new Set(
      (vinculosConfirmados || [])
        .map(
          item =>
            String(item.comanda_item_id)
        )
    );


  const todosVinculados =
    idsParaVincular.every(
      id =>
        idsConfirmados.has(
          String(id)
        )
    );


  if(!todosVinculados){

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );


    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );


    throw new Error(
      "O pagamento não foi concluído porque nem todos os serviços puderam ser vinculados."
    );
  }

}

   /*
==================================================
VINCULA AS COMISSÕES DE VENDAS DE PRODUTOS
==================================================
*/

if(vendasItensIdsValidos.length > 0){

  const vinculosVendas =
    vendasItensIdsValidos.map(
      itemId => ({
        pagamento_id:
          pagamentoCriadoId,

        origem_tipo:
          "SERVICO",

        comanda_item_id:
          itemId,

        pacote_cliente_id:
          null
      })
    );

  const {
    error: erroVincularVendas
  } = await supabaseClient
    .from(
      "comissoes_vendas_pagamentos_itens"
    )
    .insert(vinculosVendas);


  if(erroVincularVendas){

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_vendas_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );

    throw erroVincularVendas;
  }


  const {
    data: vendasConfirmadas,
    error: erroConfirmarVendas
  } = await supabaseClient
    .from(
      "comissoes_vendas_pagamentos_itens"
    )
    .select("comanda_item_id")
    .eq(
      "pagamento_id",
      pagamentoCriadoId
    );


  if(erroConfirmarVendas){

    await supabaseClient
      .from("comissoes_vendas_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );

    throw erroConfirmarVendas;
  }


  const idsVendasConfirmadas =
    new Set(
      (vendasConfirmadas || [])
        .map(item =>
          String(item.comanda_item_id)
        )
    );


  const todasVendasVinculadas =
    vendasItensIdsValidos.every(
      id =>
        idsVendasConfirmadas.has(
          String(id)
        )
    );


  if(!todasVendasVinculadas){

    await supabaseClient
      .from("comissoes_vendas_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );

    throw new Error(
      "O pagamento não foi concluído porque as comissões dos produtos não foram vinculadas."
    );
  }

}


/*
==================================================
VINCULA AS COMISSÕES DE VENDAS DE PACOTES
==================================================
*/

if(pacotesIdsValidos.length > 0){

  const vinculosPacotes =
    pacotesIdsValidos.map(
      pacoteClienteId => ({

        pagamento_id:
          pagamentoCriadoId,

        origem_tipo:
          "PACOTE",

        comanda_item_id:
          null,

        pacote_cliente_id:
          pacoteClienteId

      })
    );

  const {
    error: erroVincularPacotes
  } = await supabaseClient
    .from(
      "comissoes_vendas_pagamentos_itens"
    )
    .insert(
      vinculosPacotes
    );

  if(erroVincularPacotes){

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from(
        "comissoes_vendas_pagamentos_itens"
      )
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );

    throw erroVincularPacotes;
  }


  const {
    data: pacotesConfirmados,
    error: erroConfirmarPacotes
  } = await supabaseClient
    .from(
      "comissoes_vendas_pagamentos_itens"
    )
    .select("pacote_cliente_id")
    .eq(
      "pagamento_id",
      pagamentoCriadoId
    )
    .eq(
      "origem_tipo",
      "PACOTE"
    );

  if(erroConfirmarPacotes){
    throw erroConfirmarPacotes;
  }

  const idsPacotesConfirmados =
    new Set(
      (pacotesConfirmados || [])
        .map(item =>
          String(
            item.pacote_cliente_id
          )
        )
    );

  const todosPacotesVinculados =
    pacotesIdsValidos.every(
      id =>
        idsPacotesConfirmados.has(
          String(id)
        )
    );

  if(!todosPacotesVinculados){

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from(
        "comissoes_vendas_pagamentos_itens"
      )
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );

    throw new Error(
      "O pagamento não foi concluído porque as comissões dos pacotes não foram vinculadas."
    );
  }

}


/*
==================================================
VINCULA OS VALES AO PAGAMENTO
==================================================
*/
if(valesIdsValidos.length > 0){

  const {
    error: erroAtualizarVales
  } = await supabaseClient
    .from("profissionais_vales")
    .update({
      pagamento_comissao_id:
        pagamentoCriadoId,

      status:
        "DESCONTADO"
    })
    .in(
      "id",
      valesIdsValidos
    );


  if(erroAtualizarVales){

    await supabaseClient
      .from("comissoes_vendas_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .delete()
      .eq(
        "pagamento_id",
        pagamentoCriadoId
      );

    await supabaseClient
      .from("comissoes_pagamentos")
      .delete()
      .eq(
        "id",
        pagamentoCriadoId
      );

    throw erroAtualizarVales;
  }

}


    alert(
      "Pagamento de comissão finalizado com sucesso."
    );


    fecharModalPagamentoComissao();


    FinanceiroProfissionais
      .abrirAba("pagamentos");


  }catch(erro){

    console.error(
      "Erro ao finalizar pagamento:",
      erro
    );

    alert(
      erro?.message ||
      "Não foi possível finalizar o pagamento."
    );


  }finally{

    if(botao){

      botao.disabled = false;
      botao.textContent =
        "Finalizar pagamento";

    }

  }

}
async function obterDadosReciboComissao(
  pagamentoId
){

  const {
    data: pagamento,
    error: erroPagamento
  } =
    await supabaseClient
      .from("comissoes_pagamentos")
      .select("*")
      .eq("id", pagamentoId)
      .single();

  if(erroPagamento){
    throw erroPagamento;
  }

  const profissionais =
    await obterProfissionais();

  const profissional =
    (profissionais || []).find(
      item =>
        String(item.id) ===
        String(pagamento.profissional_id)
    );

  const {
    data: vinculos,
    error: erroVinculos
  } =
    await supabaseClient
      .from("comissoes_pagamentos_itens")
      .select(`
        comanda_item_id
      `)
      .eq(
        "pagamento_id",
        pagamentoId
      );

  if(erroVinculos){
    throw erroVinculos;
  }

  const {
  data: vinculosVendas,
  error: erroVinculosVendas
} = await supabaseClient
  .from(
    "comissoes_vendas_pagamentos_itens"
  )
  .select(`
    comanda_item_id
  `)
  .eq(
    "pagamento_id",
    pagamentoId
  )
  .eq(
    "origem_tipo",
    "SERVICO"
  );

if(erroVinculosVendas){
  throw erroVinculosVendas;
}

const idsItens = [
  ...new Set([
    ...(vinculos || [])
      .map(item =>
        item.comanda_item_id
      )
      .filter(Boolean),

    ...(vinculosVendas || [])
      .map(item =>
        item.comanda_item_id
      )
      .filter(Boolean)
  ])
];
  let itens = [];

  if(idsItens.length > 0){

    const {
      data: itensRecebidos,
      error: erroItens
    } =
      await supabaseClient
        .from("comanda_itens")
        .select(`
  id,
  comanda_id,
  tipo_item,
  produto_id,
  quantidade,
  descricao,
  valor,
  comissao_percentual,
  comissao_venda_percentual,
  comissao_venda_valor
`)
        .in("id", idsItens);

    if(erroItens){
      throw erroItens;
    }

    itens = itensRecebidos || [];

  }

  const idsComandas =
    [
      ...new Set(
        itens
          .map(item => item.comanda_id)
          .filter(Boolean)
      )
    ];

  const mapaComandas = {};
  const mapaClientes = {};

  if(idsComandas.length > 0){

    const {
      data: comandas,
      error: erroComandas
    } =
      await supabaseClient
        .from("comandas")
        .select(`
          id,
          data,
          cliente_id
        `)
        .in("id", idsComandas);

    if(erroComandas){
      throw erroComandas;
    }

    (comandas || []).forEach(
      comanda => {
        mapaComandas[comanda.id] =
          comanda;
      }
    );

    const idsClientes =
      [
        ...new Set(
          (comandas || [])
            .map(
              comanda =>
                comanda.cliente_id
            )
            .filter(Boolean)
        )
      ];

    if(idsClientes.length > 0){

      const {
        data: clientes,
        error: erroClientes
      } =
        await supabaseClient
          .from("clientes")
          .select("id,nome")
          .in("id", idsClientes);

      if(erroClientes){
        throw erroClientes;
      }

      (clientes || []).forEach(
        cliente => {
          mapaClientes[cliente.id] =
            cliente.nome;
        }
      );

    }

  }

  return {
    pagamento,
    profissional,
    itens,
    mapaComandas,
    mapaClientes
  };

}


async function visualizarReciboComissao(
  pagamentoId
){

  try{

    const dados =
      await obterDadosReciboComissao(
        pagamentoId
      );

    const {
      pagamento,
      profissional,
      itens,
      mapaComandas,
      mapaClientes
    } = dados;

    const linhas =
      itens.map(item => {

        const comanda =
          mapaComandas[item.comanda_id];

        const cliente =
          mapaClientes[
            comanda?.cliente_id
          ] || "Cliente não informado";

        const valor =
          Number(item.valor || 0);

const tipoItem =
  String(item.tipo_item || "")
    .trim()
    .toUpperCase();

const percentual =
  tipoItem === "PRODUTO"
    ? Number(
        item.comissao_venda_percentual || 0
      )
    : Number(
        item.comissao_percentual || 0
      );

const comissao =
  tipoItem === "PRODUTO" &&
  Number(item.comissao_venda_valor || 0) > 0
    ? Number(
        item.comissao_venda_valor
      )
    : Number(
        (
          valor *
          percentual /
          100
        ).toFixed(2)
      );

        return `
          <tr>
            <td>
              ${
                financeiroFormatarData(
                  comanda?.data
                )
              }
            </td>

            <td>
              ${
                financeiroEscaparHTML(
                  cliente
                )
              }
            </td>

            <td>
              ${
                financeiroEscaparHTML(
                  item.descricao ||
                  "Serviço"
                )
              }
            </td>

            <td class="direita">
              ${
                financeiroFormatarMoeda(
                  valor
                )
              }
            </td>

            <td class="direita">
              ${percentual.toLocaleString(
                "pt-BR"
              )}%
            </td>

            <td class="direita">
              ${
                financeiroFormatarMoeda(
                  comissao
                )
              }
            </td>
          </tr>
        `;

      }).join("");

    const janela =
      window.open(
        "",
        "_blank",
        "width=1000,height=800"
      );

    if(!janela){

      alert(
        "O navegador bloqueou a abertura do recibo."
      );

      return;
    }

    janela.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <title>
          Recibo de comissão
        </title>

        <style>
          body{
            font-family:Arial,sans-serif;
            color:#111;
            margin:35px;
          }

          h1{
            text-align:center;
            font-size:24px;
            margin:0 0 25px;
          }

          .cabecalho{
            display:grid;
            grid-template-columns:1fr 1fr;
            gap:10px 25px;
            margin-bottom:25px;
          }

          .resumo{
            width:100%;
            max-width:500px;
            margin-left:auto;
            margin-top:20px;
          }

          .linha{
            display:flex;
            justify-content:space-between;
            gap:20px;
            padding:7px 0;
          }

          .total{
            border-top:2px solid #111;
            font-size:18px;
            font-weight:700;
          }

          table{
            width:100%;
            border-collapse:collapse;
            font-size:12px;
          }

          th,
          td{
            padding:8px;
            border-bottom:1px solid #ddd;
            text-align:left;
          }

          .direita{
            text-align:right;
          }

          .assinatura{
            margin-top:45px;
            text-align:center;
          }

          .assinatura img{
            max-width:420px;
            max-height:140px;
            display:block;
            margin:0 auto 5px;
          }

          .acoes{
            display:flex;
            justify-content:center;
            gap:10px;
            margin-bottom:25px;
          }

          button{
            padding:10px 16px;
            cursor:pointer;
          }

          @media print{
            .acoes{
              display:none;
            }

            body{
              margin:15mm;
            }
          }
        </style>
      </head>

      <body>
        <div class="acoes">
          <button onclick="window.print()">
            Imprimir ou salvar em PDF
          </button>

          <button onclick="window.close()">
            Fechar
          </button>
        </div>

        <h1>
        RECIBO DE PAGAMENTO DE COMISSÃO
        </h1>

        <div class="cabecalho">
          <div>
            <strong>Profissional:</strong>
            ${
              financeiroEscaparHTML(
                profissional?.nome ||
                pagamento.assinatura_nome ||
                "Profissional"
              )
            }
          </div>

          <div>
            <strong>Data do pagamento:</strong>
            ${
              financeiroFormatarData(
                pagamento.data_pagamento
              )
            }
          </div>

          <div>
            <strong>Período:</strong>
            ${
              financeiroFormatarData(
                pagamento.data_inicio
              )
            }
            até
            ${
              financeiroFormatarData(
                pagamento.data_fim
              )
            }
          </div>

          <div>
            <strong>Status:</strong>
            ${
              financeiroEscaparHTML(
                pagamento.status ||
                "ATIVO"
              )
            }
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Cliente</th>
              <th>Serviço</th>
              <th class="direita">Valor</th>
              <th class="direita">Comissão</th>
              <th class="direita">Valor comissão</th>
            </tr>
          </thead>

          <tbody>
            ${
              linhas ||
              `
                <tr>
                  <td colspan="6">
                    Nenhum item vinculado.
                  </td>
                </tr>
              `
            }
          </tbody>
        </table>

        <div class="resumo">
          <div class="linha">
            <span>Comissão do período</span>
            <strong>
              ${
                financeiroFormatarMoeda(
                  pagamento.comissao_periodo
                )
              }
            </strong>
          </div>

          <div class="linha">
            <span>Saldo anterior</span>
            <strong>
              ${
                financeiroFormatarMoeda(
                  pagamento.saldo_anterior
                )
              }
            </strong>
          </div>

          <div class="linha">
            <span>Vales descontados</span>
            <strong>
              -${
                financeiroFormatarMoeda(
                  pagamento.total_vales
                )
              }
            </strong>
          </div>

          <div class="linha">
            <span>Total devido</span>
            <strong>
              ${
                financeiroFormatarMoeda(
                  pagamento.total_devido
                )
              }
            </strong>
          </div>

          <div class="linha">
            <span>Valor pago</span>
            <strong>
              ${
                financeiroFormatarMoeda(
                  pagamento.valor_pago
                )
              }
            </strong>
          </div>

          <div class="linha total">
            <span>Saldo resultante</span>
            <strong>
              ${
                financeiroFormatarMoeda(
                  pagamento.saldo_resultante
                )
              }
            </strong>
          </div>
        </div>

        ${
          pagamento.observacoes
            ? `
              <p style="margin-top:30px;">
                <strong>Observações:</strong>
                ${
                  financeiroEscaparHTML(
                    pagamento.observacoes
                  )
                }
              </p>
            `
            : ""
        }

        <div class="assinatura">
          ${
            pagamento.assinatura_imagem
              ? `
                <img
                  src="${
                    pagamento.assinatura_imagem
                  }"
                  alt="Assinatura"
                >
              `
              : ""
          }

          <div>
            _______________________________________
          </div>

          <strong>
            ${
              financeiroEscaparHTML(
                pagamento.assinatura_nome ||
                profissional?.nome ||
                "Profissional"
              )
            }
          </strong>

          <div>
            Assinatura da profissional
          </div>
        </div>
      </body>
      </html>
    `);

    janela.document.close();

  }catch(erro){

    console.error(
      "Erro ao abrir recibo:",
      erro
    );

    alert(
      erro?.message ||
      "Não foi possível abrir o recibo."
    );

  }

}


async function cancelarPagamentoComissao(
  pagamentoId
){

  const confirmar =
    window.confirm(
      "Deseja cancelar este pagamento? Os serviços e os vales voltarão a ficar disponíveis."
    );

  if(!confirmar){
    return;
  }

  const motivo =
    window.prompt(
      "Informe o motivo do cancelamento:"
    );

  if(!motivo?.trim()){

    alert(
      "O motivo do cancelamento é obrigatório."
    );

    return;
  }

  try{

    const {
      error: erroPagamento
    } =
      await supabaseClient
        .from("comissoes_pagamentos")
        .update({
          status:
            "CANCELADO",

          cancelado_em:
            new Date().toISOString(),

          cancelado_por:
            typeof usuarioLogado !==
              "undefined"
              ? usuarioLogado?.id || null
              : null,

          motivo_cancelamento:
            motivo.trim()
        })
        .eq("id", pagamentoId);

    if(erroPagamento){
      throw erroPagamento;
    }

    const {
      error: erroVales
    } =
      await supabaseClient
        .from("profissionais_vales")
        .update({
          pagamento_comissao_id:
            null,

          status:
            "PENDENTE"
        })
        .eq(
          "pagamento_comissao_id",
          pagamentoId
        );

    if(erroVales){
      throw erroVales;
    }

    const {
      error: erroItens
    } =
      await supabaseClient
        .from("comissoes_pagamentos_itens")
        .delete()
        .eq(
          "pagamento_id",
          pagamentoId
        );

    if(erroItens){
      throw erroItens;
    }
    const {
  error: erroVendas
} = await supabaseClient
  .from(
    "comissoes_vendas_pagamentos_itens"
  )
  .delete()
  .eq(
    "pagamento_id",
    pagamentoId
  );

if(erroVendas){
  throw erroVendas;
}

    alert(
      "Pagamento cancelado com sucesso."
    );

    await listarPagamentosFinanceiroProfissionais();

  }catch(erro){

    console.error(
      "Erro ao cancelar pagamento:",
      erro
    );

    alert(
      erro?.message ||
      "Não foi possível cancelar o pagamento."
    );

  }

}


/* =========================================================
   PAGAMENTOS
========================================================= */

async function carregarPagamentosProfissionaisNovo(){

  const area =
    document.getElementById(
      "conteudoFinanceiroProfissionais"
    );

  if(!area){
    return;
  }
const profissionaisFiltro =
  await obterProfissionais();

const opcoesProfissionaisFiltro =
  (profissionaisFiltro || [])
    .filter(
      profissional =>
        profissional.ativo !== false
    )
    .sort(
      (a, b) =>
        String(a.nome || "")
          .localeCompare(
            String(b.nome || ""),
            "pt-BR"
          )
    )
    .map(
      profissional => `
        <option value="${profissional.id}">
          ${
            financeiroEscaparHTML(
              profissional.nome
            )
          }
        </option>
      `
    )
    .join("");
  area.innerHTML = `
    <div class="card">

      <div
        style="
          display:flex;
          justify-content:space-between;
          align-items:flex-end;
          gap:15px;
          flex-wrap:wrap;
        "
      >
        <div>
          <h2 style="margin:0 0 5px;">
            Fechamentos
          </h2>

          <p style="margin:0;">
            Pagamentos realizados, recibos e cancelamentos.
          </p>
        </div>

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
    for="filtroPagamentoProfissional"
    style="
      display:block;
      margin-bottom:5px;
      font-size:13px;
    "
  >
    Profissional
  </label>

  <select id="filtroPagamentoProfissional">
    <option value="">Todos os profissionais</option>
    ${opcoesProfissionaisFiltro}
  </select>
</div>
          <div>
            <label
              for="filtroPagamentoDataInicio"
              style="
                display:block;
                margin-bottom:5px;
                font-size:13px;
              "
            >
              Data inicial
            </label>

            <input
              id="filtroPagamentoDataInicio"
              type="date"
              value="${financeiroPrimeiroDiaMes()}"
            >
          </div>

          <div>
            <label
              for="filtroPagamentoDataFim"
              style="
                display:block;
                margin-bottom:5px;
                font-size:13px;
              "
            >
              Data final
            </label>

            <input
              id="filtroPagamentoDataFim"
              type="date"
              value="${financeiroUltimoDiaMes()}"
            >
          </div>

          <button
            type="button"
            class="principal"
            onclick="
              FinanceiroProfissionais
                .atualizarPagamentos()
            "
          >
            Atualizar
          </button>
        </div>
      </div>

      <div
        id="totaisPagamentosFinanceiro"
        style="margin-top:22px;"
      ></div>

      <div
        id="listaPagamentosFinanceiroProfissionais"
        style="margin-top:20px;"
      >
        Carregando...
      </div>

    </div>
  `;

  await listarPagamentosFinanceiroProfissionais();

}


window.FinanceiroProfissionais.atualizarPagamentos =
  listarPagamentosFinanceiroProfissionais;


async function listarPagamentosFinanceiroProfissionais(){

  const area =
    document.getElementById(
      "listaPagamentosFinanceiroProfissionais"
    );

  const areaTotais =
    document.getElementById(
      "totaisPagamentosFinanceiro"
    );

  if(!area){
    return;
  }

  area.innerHTML =
    "Carregando fechamentos...";

  try{
    
const profissionalId =
  document.getElementById(
    "filtroPagamentoProfissional"
  )?.value;
    const dataInicio =
      document.getElementById(
        "filtroPagamentoDataInicio"
      )?.value;

    const dataFim =
      document.getElementById(
        "filtroPagamentoDataFim"
      )?.value;

    const profissionais =
      await obterProfissionais();

    const mapaProfissionais = {};

    (profissionais || []).forEach(
      profissional => {

        mapaProfissionais[
          profissional.id
        ] = profissional.nome;

      }
    );

    let consulta =
      supabaseClient
        .from("comissoes_pagamentos")
        .select("*")
        .order(
          "data_pagamento",
          {
            ascending: false
          }
        )
     .order(
          "created_at",
          {
            ascending: false
          }
        );

    if(profissionalId){
  consulta =
    consulta.eq(
      "profissional_id",
      profissionalId
    );
}
    if(dataInicio){
      consulta =
        consulta.gte(
          "data_pagamento",
          dataInicio
        );
    }

    if(dataFim){
      consulta =
        consulta.lte(
          "data_pagamento",
          dataFim
        );
    }

    const {
      data: pagamentos,
      error
    } = await consulta;

    if(error){
      throw error;
    }

    const lista =
      pagamentos || [];

    const ativos =
      lista.filter(
        pagamento =>
          ![
            "cancelado",
            "cancelada"
          ].includes(
            financeiroNormalizarStatus(
              pagamento.status
            )
          )
      );

    const totalPago =
      ativos.reduce(
        (total, pagamento) =>
          total +
          Number(
            pagamento.valor_pago || 0
          ),
        0
      );

    const totalComissoes =
      ativos.reduce(
        (total, pagamento) =>
          total +
          Number(
            pagamento.comissao_periodo || 0
          ),
        0
      );

    const totalVales =
      ativos.reduce(
        (total, pagamento) =>
          total +
          Number(
            pagamento.total_vales || 0
          ),
        0
      );

    const totalSaldos =
      ativos.reduce(
        (total, pagamento) =>
          total +
          Number(
            pagamento.saldo_resultante || 0
          ),
        0
      );

    if(areaTotais){

      areaTotais.innerHTML = `
        <div
          style="
            display:grid;
            grid-template-columns:repeat(
              auto-fit,
              minmax(170px, 1fr)
            );
            gap:12px;
          "
        >
          <div
            class="card"
            style="padding:15px;"
          >
            <small>Pagamentos ativos</small>

            <div
              style="
                font-size:21px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${ativos.length}
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Comissões fechadas</small>

            <div
              style="
                font-size:21px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalComissoes
                )
              }
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
             >
            <small>Vales descontados</small>

            <div
              style="
                font-size:21px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalVales
                )
              }
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Total pago</small>

            <div
              style="
                font-size:21px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalPago
                )
              }
            </div>
          </div>

          <div
            class="card"
            style="padding:15px;"
          >
            <small>Saldo resultante</small>

            <div
              style="
                font-size:21px;
                font-weight:700;
                margin-top:5px;
              "
            >
              ${
                financeiroFormatarMoeda(
                  totalSaldos
                )
              }
            </div>
          </div>
        </div>
      `;

    }

    if(lista.length === 0){

      area.innerHTML = `
        <div
          style="
            padding:25px;
            text-align:center;
            border:1px solid #ddd;
            border-radius:8px;
          "
        >
          Nenhum fechamento registrado no período.
        </div>
      `;

      return;
    }

    area.innerHTML = `
      <div style="overflow-x:auto;">

        <table
          style="
            width:100%;
            border-collapse:collapse;
            min-width:1050px;
          "
        >
          <thead>
            <tr>
              <th style="padding:12px;text-align:left;">
                Profissional
              </th>

              <th style="padding:12px;text-align:left;">
                Período
              </th>

              <th style="padding:12px;text-align:right;">
                Comissão
              </th>

              <th style="padding:12px;text-align:right;">
                Vales
              </th>

              <th style="padding:12px;text-align:right;">
                Pago
              </th>

              <th style="padding:12px;text-align:right;">
                Saldo
              </th>

              <th style="padding:12px;text-align:center;">
                Assinatura
              </th>

              <th style="padding:12px;text-align:center;">
                Status
              </th>

              <th style="padding:12px;text-align:right;">
                Ações
              </th>
            </tr>
          </thead>

          <tbody>
            ${
              lista.map(
                pagamento => {

                  const status =
                    financeiroNormalizarStatus(
                      pagamento.status
                    );

                  const cancelado =
                    status === "cancelado" ||
                    status === "cancelada";

                  return `
                    <tr
                      style="
                        border-top:1px solid #ddd;
                        ${
                          cancelado
                            ? "opacity:0.58;"
                            : ""
                        }
                      "
                    >
                      <td style="padding:12px;">
                        ${
                          financeiroEscaparHTML(
                            mapaProfissionais[
                              pagamento.profissional_id
                            ] ||
                            pagamento.assinatura_nome ||
                            "Profissional não encontrado"
                          )
                        }
                      </td>

                      <td style="padding:12px;">
                        ${
                          financeiroFormatarData(
                            pagamento.data_inicio
                          )
                        }
                        até
                        ${
                          financeiroFormatarData(
                            pagamento.data_fim
                          )
                        }
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:right;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            pagamento
                              .comissao_periodo
                          )
                        }
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:right;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            pagamento.total_vales
                          )
                        }
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:right;
                          font-weight:700;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            pagamento.valor_pago
                          )
                        }
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:right;
                          font-weight:700;
                        "
                      >
                        ${
                          financeiroFormatarMoeda(
                            pagamento.saldo_resultante
                          )
                        }
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:center;
                        "
                      >
                        ${
                          pagamento.assinatura_imagem
                            ? "Assinada"
                            : "Sem imagem"
                        }
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:center;
                        "
                      >
                        <span
                          style="
                            display:inline-block;
                            padding:5px 9px;
                            border-radius:20px;
                            font-size:12px;
                            background:${
                              cancelado
                                ? "#fde8e8"
                                : "#e8f5e9"
                            };
                          "
                        >
                          ${
                            financeiroEscaparHTML(
                              pagamento.status ||
                              "ATIVO"
                            )
                          }
                        </span>
                      </td>

                      <td
                        style="
                          padding:12px;
                          text-align:right;
                          white-space:nowrap;
                        "
                      >
                        <button
                          type="button"
                          onclick="
                            FinanceiroProfissionais
                              .visualizarRecibo(
                                '${pagamento.id}'
                              )
                          "
                        >
                          Recibo
                        </button>

                        ${
                          cancelado
                            ? ""
                            : `
                              <button
                                type="button"
                                style="
                                  margin-left:6px;
                                  color:#b42318;
                                "
                                onclick="
                                  FinanceiroProfissionais
                                    .cancelarPagamento(
                                      '${pagamento.id}'
                                    )
                                "
                              >
                                Cancelar
                              </button>
                            `
                        }
                      </td>
                    </tr>
                  `;

                }
              ).join("")
            }
          </tbody>
        </table>
      </div>
    `;

  }catch(erro){

    console.error(
      "Erro ao listar pagamentos:",
      erro
    );

    financeiroMostrarErro(
      area,
      erro?.message ||
      "Erro desconhecido."
    );

  }

}

window.FinanceiroProfissionais.verValesPendentes =
  async function(profissionalId){

    try{

      const { data: vales, error } =
        await supabaseClient
          .from("profissionais_vales")
          .select(`
            id,
            profissional_id,
            data_vale,
            valor,
            descricao,
            status,
            pagamento_comissao_id,
            created_at
          `)
         .eq("profissional_id", profissionalId)
.gte(
  "data_vale",
  FINANCEIRO_PROFISSIONAIS_DATA_CORTE
)
.is("pagamento_comissao_id", null)
          .order("data_vale", {
            ascending: false
          });

      if(error){
        throw error;
      }

      const valesPendentes =
        (vales || []).filter(vale => {

          const status =
            financeiroNormalizarStatus(
              vale.status
            );

          return (
            status === "aberto" ||
            status === "pendente"
          );

        });

      if(valesPendentes.length === 0){

        alert(
          "Nenhum vale pendente encontrado para este profissional."
        );

        return;
      }

      const total =
        valesPendentes.reduce(
          (soma, vale) =>
            soma + Number(vale.valor || 0),
          0
        );

      const texto =
        valesPendentes.map(vale => {

          const data =
            financeiroFormatarData(
              vale.data_vale
            );

          const descricao =
            vale.descricao ||
            "Sem descrição";

          return (
            data +
            " | " +
            descricao +
            " | " +
            financeiroFormatarMoeda(
              vale.valor
            ) +
            " | " +
            (vale.status || "PENDENTE")
          );

        }).join("\n");

      alert(
        "VALES SENDO DESCONTADOS\n\n" +
        texto +
        "\n\nTOTAL: " +
        financeiroFormatarMoeda(total)
      );

    }catch(erro){

      console.error(
        "Erro ao consultar vales:",
        erro
      );

      alert(
        erro?.message ||
        "Não foi possível consultar os vales."
      );

    }

  };
/* =========================================================
   VALES
========================================================= */

async function carregarValesProfissionaisNovo(){

  const area =
    document.getElementById(
      "conteudoFinanceiroProfissionais"
    );

  if(!area){
    return;
  }
   area.innerHTML = `
    <div class="card">

      <div
        style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:15px;
          flex-wrap:wrap;
        "
      >

        <div>
          <h2 style="margin:0 0 5px;">
            Vales
          </h2>

          <p style="margin:0;">
            Adiantamentos entregues aos profissionais.
          </p>
        </div>

        ${pode("financeiro_profissionais_vales") ? `
  <button
    type="button"
    class="principal"
    onclick="abrirModalNovoValeProfissional()"
  >
    Registrar novo vale
  </button>
` : ""}

      </div>

      <div
        id="listaValesProfissionais"
        style="margin-top:25px;"
      >
        Carregando...
      </div>

    </div>
  `;

  if(
    typeof listarValesProfissionais ===
    "function"
  ){

    await listarValesProfissionais();

  }else{

    financeiroMostrarErro(
      document.getElementById(
        "listaValesProfissionais"
      ),
      "A função listarValesProfissionais não foi localizada."
    );

  }

}


/* =========================================================
   EXTRATO
========================================================= */

async function carregarExtratoFinanceiroProfissionaisNovo(){

  const area =
    document.getElementById(
      "conteudoFinanceiroProfissionais"
    );

  if(!area){
    return;
  }

  const profissionais =
    await obterProfissionais();

  const profissionaisAtivos =
    (profissionais || [])
      .filter(
        profissional =>
          profissional.ativo !== false
      )
      .sort(
        (a, b) =>
          String(a.nome || "")
            .localeCompare(
              String(b.nome || ""),
              "pt-BR"
            )
      );

  area.innerHTML = `
    <div class="card">

      <div
        style="
          display:flex;
          justify-content:space-between;
          align-items:flex-end;
          gap:15px;
          flex-wrap:wrap;
        "
      >

        <div>
          <h2 style="margin:0 0 5px;">
            Extrato financeiro
          </h2>

          <p style="margin:0;">
            Consulte as movimentações de cada profissional.
          </p>
        </div>

        <div
          style="
            display:flex;
            gap:10px;
            align-items:flex-end;
            flex-wrap:wrap;
          "
        >

          <div>
            <label
              for="extratoFinanceiroProfissionalId"
              style="
                display:block;
                margin-bottom:5px;
                font-size:13px;
              "
            >
              Profissional
            </label>

            <select
              id="extratoFinanceiroProfissionalId"
            >
              <option value="">
                Selecione
              </option>

              ${
                profissionaisAtivos.map(
                  profissional => `
                    <option
                      value="${profissional.id}"
                    >
                      ${
                        financeiroEscaparHTML(
                          profissional.nome
                        )
                      }
                    </option>
                  `
                ).join("")
              }
            </select>
          </div>

          <button
            type="button"
            class="principal"
            onclick="
              FinanceiroProfissionais
                .carregarExtratoSelecionado()
            "
          >
            Consultar
          </button>

        </div>

      </div>

      <div
        id="resultadoExtratoFinanceiroProfissionais"
        style="margin-top:22px;"
      >
        Selecione um profissional.
      </div>

    </div>
  `;

}


window.FinanceiroProfissionais
  .carregarExtratoSelecionado =
    async function(){

      const profissionalId =
        document.getElementById(
          "extratoFinanceiroProfissionalId"
        )?.value;

      if(!profissionalId){

        alert(
          "Selecione um profissional."
        );

        return;
      }

      await carregarExtratoProfissional(
        profissionalId
      );

    };


window.FinanceiroProfissionais
  .abrirExtratoProfissional =
    async function(profissionalId){

      abrirAbaFinanceiroProfissionais(
        "extrato"
      );

      await new Promise(
        resolver =>
          setTimeout(
            resolver,
            50
          )
      );

      const select =
        document.getElementById(
          "extratoFinanceiroProfissionalId"
        );

      if(select){
        select.value = profissionalId;
      }

      await carregarExtratoProfissional(
        profissionalId
      );

    };


async function carregarExtratoProfissional(
  profissionalId
){

  const area =
    document.getElementById(
      "resultadoExtratoFinanceiroProfissionais"
    );

  if(!area){
    return;
  }

  area.innerHTML = "Carregando extrato...";

  try{

    const {
      data: vales,
      error: erroVales
    } =
      await supabaseClient
        .from("profissionais_vales")
        .select("*")
        .eq(
          "profissional_id",
          profissionalId
        );

    if(erroVales){
      throw erroVales;
    }

    const {
      data: pagamentos,
      error: erroPagamentos
    } =
      await supabaseClient
        .from("comissoes_pagamentos")
        .select("*")
        .eq(
          "profissional_id",
          profissionalId
        );

    if(erroPagamentos){
      throw erroPagamentos;
    }

    const movimentos = [];

    (vales || []).forEach(vale => {

      movimentos.push({
        data:
          vale.data_vale ||
          vale.created_at,
        tipo: "Vale",
        descricao:
          vale.descricao ||
          "Adiantamento",
        valor:
          -Math.abs(
            Number(vale.valor || 0)
          ),
        status:
          vale.status || "ABERTO"
      });

    });

    (pagamentos || []).forEach(
      pagamento => {

        movimentos.push({
          data:
            pagamento.data_pagamento ||
            pagamento.created_at,
          tipo: "Pagamento",
          descricao:
            `Fechamento de ${
              financeiroFormatarData(
                pagamento.data_inicio
              )
            } até ${
              financeiroFormatarData(
                pagamento.data_fim
              )
            }`,
          valor:
            -Math.abs(
              Number(
                pagamento.valor_pago || 0
              )
            ),
          status:
            pagamento.status || "ATIVO"
        });

      }
    );

    movimentos.sort(
      (a, b) =>
        new Date(b.data) -
        new Date(a.data)
    );

    if(movimentos.length === 0){

      area.innerHTML = `
        <div
          style="
            padding:25px;
            text-align:center;
            border:1px solid #ddd;
            border-radius:8px;
          "
        >
          Nenhuma movimentação encontrada.
        </div>
      `;

      return;
    }

    area.innerHTML = `
      <div style="overflow-x:auto;">

        <table
          style="
            width:100%;
            border-collapse:collapse;
          "
        >

          <thead>
            <tr>
              <th style="padding:12px;text-align:left;">
                Data
              </th>

              <th style="padding:12px;text-align:left;">
                Tipo
              </th>

              <th style="padding:12px;text-align:left;">
                Descrição
              </th>

              <th style="padding:12px;text-align:right;">
                Valor
              </th>

              <th style="padding:12px;text-align:center;">
                Status
              </th>
            </tr>
          </thead>

          <tbody>

            ${
              movimentos.map(
                movimento => `
                  <tr
                    style="
                      border-top:1px solid #ddd;
                    "
                  >
                    <td style="padding:12px;">
                      ${
                        movimento.data
                          ? new Date(
                              movimento.data
                            ).toLocaleDateString(
                              "pt-BR"
                            )
                          : "-"
                      }
                    </td>

                    <td style="padding:12px;">
                      ${
                        financeiroEscaparHTML(
                          movimento.tipo
                        )
                      }
                    </td>

                    <td style="padding:12px;">
                      ${
                        financeiroEscaparHTML(
                          movimento.descricao
                        )
                      }
                    </td>

                    <td
                      style="
                        padding:12px;
                        text-align:right;
                        font-weight:700;
                      "
                    >
                      ${
                        financeiroFormatarMoeda(
                          movimento.valor
                        )
                      }
                    </td>

                    <td
                      style="
                        padding:12px;
                        text-align:center;
                      "
                    >
                      ${
                        financeiroEscaparHTML(
                          movimento.status
                        )
                      }
                    </td>
                  </tr>
                `
              ).join("")
            }

          </tbody>

        </table>

      </div>
    `;

  }catch(erro){

    console.error(
      "Erro ao carregar extrato:",
      erro
    );

    financeiroMostrarErro(
      area,
      erro?.message ||
      "Erro desconhecido."
    );

  }

}
            
