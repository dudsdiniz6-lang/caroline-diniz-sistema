(function(){

  function dataISO(data){
    return data.toISOString().slice(0, 10);
  }


  function primeiroDiaMesAtual(){

    const hoje = new Date();

    return dataISO(
      new Date(
        hoje.getFullYear(),
        hoje.getMonth(),
        1
      )
    );

  }

async function instalarPanoramaRelatorios(){

  const area =
    document.getElementById(
      "areaPanoramaRelatorios"
    );

  if(!area){
    return;
  }


  /*
    Evita montar a tela novamente caso
    o módulo já esteja carregado.
  */

  if(area.dataset.instalado === "true"){
    return;
  }

  area.dataset.instalado = "true";


  /*
  ==========================================
  MONTA A TELA IMEDIATAMENTE
  ==========================================
  */

  area.innerHTML = `
    <div class="relatorios-filtros">

      <div>
        <label>Data inicial</label>

        <input
          id="relatorioDataInicial"
          type="date"
          value="${primeiroDiaMesAtual()}"
        >
      </div>


      <div>
        <label>Data final</label>

        <input
          id="relatorioDataFinal"
          type="date"
          value="${dataISO(new Date())}"
        >
      </div>


      <div>
        <label>Categoria de serviço</label>

        <select id="relatorioCategoria">
          <option value="">
            Todas as categorias
          </option>
        </select>
      </div>


      <div>
        <label>Profissional</label>

        <select id="relatorioProfissional">
          <option value="">
            Todos os profissionais
          </option>
        </select>
      </div>


      <div class="relatorios-filtro-botao">

        <button
          type="button"
          class="principal"
          onclick="carregarPanoramaRelatorios()"
        >
          Aplicar filtros
        </button>

      </div>

    </div>


    <div id="relatoriosMensagem">

      <div class="card">
        Escolha o período e clique em Aplicar filtros.
      </div>

    </div>


    <div
      id="relatoriosIndicadores"
      class="relatorios-indicadores"
    ></div>


    <div
      id="relatoriosConteudo"
      class="relatorios-conteudo"
    ></div>
  `;


  /*
  ==========================================
  CARREGA AS OPÇÕES EM SEGUNDO PLANO
  ==========================================
  */

  try{

    const [
      categoriasResposta,
      profissionaisResposta
    ] = await Promise.all([

      supabaseClient
        .from("categorias_servicos")
        .select("id,nome")
        .order("nome"),

      supabaseClient
        .from("profissionais")
        .select("id,nome")
        .eq("ativo", true)
        .order("nome")

    ]);


    const campoCategoria =
      document.getElementById(
        "relatorioCategoria"
      );

    const campoProfissional =
      document.getElementById(
        "relatorioProfissional"
      );


    if(
      campoCategoria &&
      !categoriasResposta.error
    ){

      campoCategoria.innerHTML = `
        <option value="">
          Todas as categorias
        </option>

        ${(categoriasResposta.data || [])
          .map(categoria => `
            <option value="${categoria.id}">
              ${categoria.nome}
            </option>
          `)
          .join("")
        }
      `;

    }


    if(
      campoProfissional &&
      !profissionaisResposta.error
    ){

      campoProfissional.innerHTML = `
        <option value="">
          Todos os profissionais
        </option>

        ${(profissionaisResposta.data || [])
          .map(profissional => `
            <option value="${profissional.id}">
              ${profissional.nome}
            </option>
          `)
          .join("")
        }
      `;

    }


  }catch(erro){

    console.error(
      "Erro ao carregar filtros do relatório:",
      erro
    );

  }

}
function relatorioEscaparHTML(valor){

  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

}


function relatorioListaVazia(
  quantidadeColunas,
  mensagem
){

  return `
    <tr>
      <td
        colspan="${quantidadeColunas}"
        style="
          padding:30px;
          text-align:center;
          color:#777;
        "
      >
        ${mensagem}
      </td>
    </tr>
  `;

}


window.abrirAbaPanorama =
  function(aba){

    document
      .querySelectorAll(
        ".botao-aba-panorama"
      )
      .forEach(botao => {

        botao.classList.remove(
          "principal"
        );

      });


    document
      .querySelectorAll(
        ".conteudo-aba-panorama"
      )
      .forEach(conteudo => {

        conteudo.style.display =
          "none";

      });


    document
      .getElementById(
        `botaoPanorama${aba}`
      )
      ?.classList.add(
        "principal"
      );


    const conteudoAtivo =
      document.getElementById(
        `conteudoPanorama${aba}`
      );


    if(conteudoAtivo){

      conteudoAtivo.style.display =
        "block";

    }

  };

function relatorioFormatarData(valor){

  if(!valor){
    return "-";
  }

  const somenteData =
    String(valor).slice(0, 10);

  const partes =
    somenteData.split("-");

  if(partes.length !== 3){
    return somenteData;
  }

  return `${
    partes[2]
  }/${
    partes[1]
  }/${
    partes[0]
  }`;

}


window.abrirDetalhesProfissionalRelatorio =
  async function(profissionalId){

    const dataInicial =
      document.getElementById(
        "relatorioDataInicial"
      )?.value;

    const dataFinal =
      document.getElementById(
        "relatorioDataFinal"
      )?.value;


    if(
      !profissionalId ||
      !dataInicial ||
      !dataFinal
    ){

      alert(
        "Não foi possível identificar o período ou a profissional."
      );

      return;

    }


    abrirModal(`
      <div style="
        width:min(1200px, 92vw);
        padding:10px;
      ">
        <h2>Detalhes da profissional</h2>

        <div class="card">
          Carregando atendimentos...
        </div>
      </div>
    `);


    try{

      const {
        data,
        error
      } = await supabaseClient.rpc(
        "detalhes_profissional_relatorio",
        {
          p_unidade_id:
            Number(unidadeAtualId),

          p_profissional_id:
            Number(profissionalId),

          p_data_inicial:
            dataInicial,

          p_data_final:
            dataFinal
        }
      );


      if(error){
        throw error;
      }


      const resultado =
        data || {};

      const itens =
        resultado.itens || [];


      abrirModal(`
        <div style="
          width:min(1250px, 94vw);
          max-height:86vh;
          overflow-y:auto;
          padding:5px;
        ">

          <div style="
            display:flex;
            justify-content:space-between;
            align-items:flex-start;
            gap:15px;
            margin-bottom:18px;
          ">

            <div>
              <h2 style="margin:0;">
                ${
                  relatorioEscaparHTML(
                    resultado.profissional_nome ||
                    "Profissional"
                  )
                }
              </h2>

              <p style="
                margin:5px 0 0;
                color:#666;
              ">
                Período de
                ${relatorioFormatarData(dataInicial)}
                até
                ${relatorioFormatarData(dataFinal)}
              </p>
            </div>

            <button
              type="button"
              onclick="fecharModal()"
            >
              Fechar
            </button>

          </div>


          <div class="relatorios-indicadores">

            <div class="relatorio-indicador">
              <small>Clientes atendidos</small>

              <strong>
                ${
                  Number(
                    resultado.clientes_atendidos || 0
                  )
                }
              </strong>
            </div>


            <div class="relatorio-indicador">
              <small>Procedimentos</small>

              <strong>
                ${
                  Number(
                    resultado.procedimentos || 0
                  )
                }
              </strong>
            </div>


            <div class="relatorio-indicador destaque">
              <small>Valor faturado</small>

              <strong>
                ${
                  dinheiro(
                    Number(
                      resultado.valor_faturado || 0
                    )
                  )
                }
              </strong>
            </div>


            <div class="relatorio-indicador">
              <small>Comissão gerada</small>

              <strong>
                ${
                  dinheiro(
                    Number(
                      resultado.comissao_gerada || 0
                    )
                  )
                }
              </strong>
            </div>


            <div class="relatorio-indicador">
              <small>Comissão já paga</small>

              <strong style="color:#18864b;">
                ${
                  dinheiro(
                    Number(
                      resultado.comissao_paga || 0
                    )
                  )
                }
              </strong>
            </div>


            <div class="relatorio-indicador">
              <small>Comissão pendente</small>

              <strong style="color:#b42318;">
                ${
                  dinheiro(
                    Number(
                      resultado.comissao_pendente || 0
                    )
                  )
                }
              </strong>
            </div>

          </div>


          <div
            class="relatorio-bloco"
            style="margin-top:18px;"
          >

            <div class="relatorio-bloco-cabecalho">
              <h2>Clientes e procedimentos</h2>

              <small>
                ${itens.length} lançamento(s)
              </small>
            </div>


            <div class="relatorio-tabela-container">

              <table class="relatorio-tabela">

                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Cliente</th>
                    <th>Serviço</th>

                    <th class="numero">
                      Faturado
                    </th>

                    <th class="numero">
                      Comissão
                    </th>

                    <th class="numero">
                      Valor da comissão
                    </th>

                    <th>Situação</th>
                    <th>Pagamento</th>
                  </tr>
                </thead>

                <tbody>

                  ${
                    itens.length
                      ? itens.map(item => {

                          const paga =
                            item.status_comissao ===
                            "Paga";

                          return `
                            <tr>

                              <td>
                                ${
                                  relatorioFormatarData(
                                    item.data
                                  )
                                }
                              </td>

                              <td>
                                ${
                                  relatorioEscaparHTML(
                                    item.cliente_nome
                                  )
                                }
                              </td>

                              <td>
                                ${
                                  relatorioEscaparHTML(
                                    item.servico_nome
                                  )
                                }
                              </td>

                              <td class="numero">
                                ${
                                  dinheiro(
                                    Number(
                                      item.valor_faturado || 0
                                    )
                                  )
                                }
                              </td>

                              <td class="numero">
                                ${
                                  Number(
                                    item.comissao_percentual || 0
                                  ).toLocaleString(
                                    "pt-BR"
                                  )
                                }%
                              </td>

                              <td class="numero">
                                <strong>
                                  ${
                                    dinheiro(
                                      Number(
                                        item.comissao_gerada || 0
                                      )
                                    )
                                  }
                                </strong>
                              </td>

                              <td>
                                <strong style="
                                  color:${
                                    paga
                                      ? "#18864b"
                                      : "#b42318"
                                  };
                                ">
                                  ${
                                    paga
                                      ? "Paga"
                                      : "Pendente"
                                  }
                                </strong>
                              </td>

                              <td>
                                ${
                                  paga
                                    ? relatorioFormatarData(
                                        item.data_pagamento
                                      )
                                    : "-"
                                }
                              </td>

                            </tr>
                          `;

                        }).join("")
                      : relatorioListaVazia(
                          8,
                          "Nenhum atendimento encontrado para esta profissional."
                        )
                  }

                </tbody>

              </table>

            </div>

          </div>

        </div>
      `);


    }catch(erro){

      console.error(
        "Erro ao carregar detalhes da profissional:",
        erro
      );

      abrirModal(`
        <h2>Detalhes da profissional</h2>

        <div class="card">
          Não foi possível carregar os detalhes:
          <strong>
            ${
              relatorioEscaparHTML(
                erro?.message ||
                "erro desconhecido"
              )
            }
          </strong>
        </div>

        <button
          type="button"
          onclick="fecharModal()"
        >
          Fechar
        </button>
      `);

    }

  };
function montarDetalhesPanorama(
  resultado
){

  const servicos =
    resultado.servicos || [];

  const clientes =
    resultado.clientes || [];

  const pacotes =
    resultado.pacotes || [];

  const profissionais =
    resultado.profissionais || [];


  const profissionalMaisAtendeu =
    [...profissionais]
      .sort(
        (a, b) =>
          Number(b.procedimentos || 0) -
          Number(a.procedimentos || 0)
      )[0];


  const profissionalMaisFaturou =
    [...profissionais]
      .sort(
        (a, b) =>
          Number(b.valor_faturado || 0) -
          Number(a.valor_faturado || 0)
      )[0];


  return `
    <div
      style="
        display:flex;
        gap:8px;
        flex-wrap:wrap;
        margin-bottom:18px;
      "
    >

      <button
        id="botaoPanoramaServicos"
        type="button"
        class="botao-aba-panorama principal"
        onclick="abrirAbaPanorama('Servicos')"
      >
        Serviços
      </button>

      <button
        id="botaoPanoramaClientes"
        type="button"
        class="botao-aba-panorama"
        onclick="abrirAbaPanorama('Clientes')"
      >
        Clientes
      </button>

      <button
        id="botaoPanoramaPacotes"
        type="button"
        class="botao-aba-panorama"
        onclick="abrirAbaPanorama('Pacotes')"
      >
        Pacotes
      </button>

      <button
        id="botaoPanoramaProfissionais"
        type="button"
        class="botao-aba-panorama"
        onclick="abrirAbaPanorama('Profissionais')"
      >
        Profissionais
      </button>

    </div>


    <div
      id="conteudoPanoramaServicos"
      class="conteudo-aba-panorama"
    >

      <div class="relatorio-bloco">

        <div class="relatorio-bloco-cabecalho">
          <h2>Serviços mais realizados</h2>

          <small>
            Ordenados pela quantidade realizada
          </small>
        </div>


        <div class="relatorio-tabela-container">

          <table class="relatorio-tabela">

            <thead>
              <tr>
                <th>Posição</th>
                <th>Serviço</th>

                <th class="numero">
                  Quantidade
                </th>

                <th class="numero">
                  Valor bruto
                </th>

                <th class="numero">
                  Comissão
                </th>

                <th class="numero">
                  Valor líquido
                </th>
              </tr>
            </thead>

            <tbody>

              ${
                servicos.length
                  ? servicos.map(
                      (servico, indice) => `
                        <tr>
                          <td>
                            ${indice + 1}º
                          </td>

                          <td>
                            <strong>
                              ${
                                relatorioEscaparHTML(
                                  servico.servico_nome
                                )
                              }
                            </strong>
                          </td>

                          <td class="numero">
                            ${
                              Number(
                                servico.quantidade || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              dinheiro(
                                Number(
                                  servico.valor_bruto || 0
                                )
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              dinheiro(
                                Number(
                                  servico.valor_comissao || 0
                                )
                              )
                            }
                          </td>

                          <td class="numero">
                            <strong>
                              ${
                                dinheiro(
                                  Number(
                                    servico.valor_liquido || 0
                                  )
                                )
                              }
                            </strong>
                          </td>
                        </tr>
                      `
                    ).join("")
                  : relatorioListaVazia(
                      6,
                      "Nenhum serviço encontrado no período."
                    )
              }

            </tbody>

          </table>

        </div>

      </div>

    </div>


    <div
      id="conteudoPanoramaClientes"
      class="conteudo-aba-panorama"
      style="display:none;"
    >

      <div class="relatorio-bloco">

        <div class="relatorio-bloco-cabecalho">
          <h2>Clientes que mais gastaram</h2>

          <small>
            Considerando procedimentos faturados
          </small>
        </div>


        <div class="relatorio-tabela-container">

          <table class="relatorio-tabela">

            <thead>
              <tr>
                <th>Posição</th>
                <th>Cliente</th>
                <th>Serviços realizados</th>

                <th class="numero">
                  Visitas
                </th>

                <th class="numero">
                  Procedimentos
                </th>

                <th class="numero">
                  Total gasto
                </th>
              </tr>
            </thead>

            <tbody>

              ${
                clientes.length
                  ? clientes.map(
                      (cliente, indice) => `
                        <tr>
                          <td>
                            ${indice + 1}º
                          </td>

                          <td>
                            <strong>
                              ${
                                relatorioEscaparHTML(
                                  cliente.cliente_nome
                                )
                              }
                            </strong>
                          </td>

                          <td>
                            ${
                              (cliente.servicos || [])
                                .map(servico => `
                                  <div
                                    style="
                                      margin-bottom:5px;
                                    "
                                  >
                                    ${
                                      relatorioEscaparHTML(
                                        servico.servico
                                      )
                                    }

                                    · ${Number(
                                      servico.quantidade || 0
                                    )}x

                                    · ${dinheiro(
                                      Number(
                                        servico.valor || 0
                                      )
                                    )}
                                  </div>
                                `)
                                .join("")
                            }
                          </td>

                          <td class="numero">
                            ${
                              Number(
                                cliente.visitas || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              Number(
                                cliente.procedimentos || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            <strong>
                              ${
                                dinheiro(
                                  Number(
                                    cliente.total_gasto || 0
                                  )
                                )
                              }
                            </strong>
                          </td>
                        </tr>
                      `
                    ).join("")
                  : relatorioListaVazia(
                      6,
                      "Nenhuma cliente encontrada no período."
                    )
              }

            </tbody>

          </table>

        </div>

      </div>

    </div>


    <div
      id="conteudoPanoramaPacotes"
      class="conteudo-aba-panorama"
      style="display:none;"
    >

      <div class="relatorio-bloco">

        <div class="relatorio-bloco-cabecalho">
          <h2>Pacotes mais vendidos</h2>

          <small>
            Ordenados pela quantidade vendida
          </small>
        </div>


        <div class="relatorio-tabela-container">

          <table class="relatorio-tabela">

            <thead>
              <tr>
                <th>Posição</th>
                <th>Pacote</th>

                <th class="numero">
                  Quantidade
                </th>

                <th class="numero">
                  Valor vendido
                </th>

                <th class="numero">
                  Comissão
                </th>

                <th class="numero">
                  Valor líquido
                </th>
              </tr>
            </thead>

            <tbody>

              ${
                pacotes.length
                  ? pacotes.map(
                      (pacote, indice) => `
                        <tr>
                          <td>
                            ${indice + 1}º
                          </td>

                          <td>
                            <strong>
                              ${
                                relatorioEscaparHTML(
                                  pacote.pacote_nome
                                )
                              }
                            </strong>
                          </td>

                          <td class="numero">
                            ${
                              Number(
                                pacote.quantidade || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              dinheiro(
                                Number(
                                  pacote.valor_vendido || 0
                                )
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              dinheiro(
                                Number(
                                  pacote.valor_comissao || 0
                                )
                              )
                            }
                          </td>

                          <td class="numero">
                            <strong>
                              ${
                                dinheiro(
                                  Number(
                                    pacote.valor_liquido || 0
                                  )
                                )
                              }
                            </strong>
                          </td>
                        </tr>
                      `
                    ).join("")
                  : relatorioListaVazia(
                      6,
                      "Nenhum pacote vendido no período."
                    )
              }

            </tbody>

          </table>

        </div>

      </div>

    </div>


    <div
      id="conteudoPanoramaProfissionais"
      class="conteudo-aba-panorama"
      style="display:none;"
    >

      <div
        class="relatorios-indicadores"
        style="margin-bottom:18px;"
      >

        <div class="relatorio-indicador destaque">
          <small>Profissional que mais atendeu</small>

          <strong>
            ${
              relatorioEscaparHTML(
                profissionalMaisAtendeu
                  ?.profissional_nome ||
                "Sem resultado"
              )
            }
          </strong>

          <small>
            ${
              Number(
                profissionalMaisAtendeu
                  ?.procedimentos || 0
              )
            } procedimentos
          </small>
        </div>


        <div class="relatorio-indicador destaque">
          <small>Profissional que mais faturou</small>

          <strong>
            ${
              relatorioEscaparHTML(
                profissionalMaisFaturou
                  ?.profissional_nome ||
                "Sem resultado"
              )
            }
          </strong>

          <small>
            ${
              dinheiro(
                Number(
                  profissionalMaisFaturou
                    ?.valor_faturado || 0
                )
              )
            }
          </small>
        </div>

      </div>


      <div class="relatorio-bloco">

        <div class="relatorio-bloco-cabecalho">
          <h2>Desempenho dos profissionais</h2>
        </div>


        <div class="relatorio-tabela-container">

          <table class="relatorio-tabela">

            <thead>
              <tr>
                <th>Profissional</th>

                <th class="numero">
                  Clientes
                </th>

                <th class="numero">
                  Visitas
                </th>

                <th class="numero">
                  Procedimentos
                </th>

                <th class="numero">
                  Faturado
                </th>

                <th class="numero">
                  Comissão
                </th>

                <th class="numero">
                  Líquido
                </th>
              </tr>
            </thead>

            <tbody>

              ${
                profissionais.length
                  ? profissionais.map(
                      profissional => `
                        <tr>
                         <td>

  <button
    type="button"
    onclick="
      abrirDetalhesProfissionalRelatorio(
        ${Number(
          profissional.profissional_id
        )}
      )
    "
    style="
      border:none;
      background:none;
      padding:0;
      color:#e85b28;
      font-weight:700;
      text-decoration:underline;
      cursor:pointer;
    "
  >
    ${
      relatorioEscaparHTML(
        profissional.profissional_nome
      )
    }
  </button>

</td>

                          <td class="numero">
                            ${
                              Number(
                                profissional.clientes_atendidos || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              Number(
                                profissional.visitas || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              Number(
                                profissional.procedimentos || 0
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              dinheiro(
                                Number(
                                  profissional.valor_faturado || 0
                                )
                              )
                            }
                          </td>

                          <td class="numero">
                            ${
                              dinheiro(
                                Number(
                                  profissional.valor_comissao || 0
                                )
                              )
                            }
                          </td>

                          <td class="numero">
                            <strong>
                              ${
                                dinheiro(
                                  Number(
                                    profissional.valor_liquido || 0
                                  )
                                )
                              }
                            </strong>
                          </td>
                        </tr>
                      `
                    ).join("")
                  : relatorioListaVazia(
                      7,
                      "Nenhum atendimento encontrado."
                    )
              }

            </tbody>

          </table>

        </div>

      </div>

    </div>
  `;

}
  window.carregarPanoramaRelatorios =
  async function(){

    const mensagem =
      document.getElementById(
        "relatoriosMensagem"
      );

    const indicadores =
      document.getElementById(
        "relatoriosIndicadores"
      );

    const conteudo =
      document.getElementById(
        "relatoriosConteudo"
      );

    const botao =
      document.querySelector(
        '.relatorios-filtro-botao button'
      );


    if(
      !mensagem ||
      !indicadores ||
      !conteudo
    ){
      return;
    }


    const dataInicial =
      document.getElementById(
        "relatorioDataInicial"
      )?.value;

    const dataFinal =
      document.getElementById(
        "relatorioDataFinal"
      )?.value;

    const categoriaId =
      document.getElementById(
        "relatorioCategoria"
      )?.value || "";

    const profissionalId =
      document.getElementById(
        "relatorioProfissional"
      )?.value || "";


    if(!dataInicial || !dataFinal){

      alert(
        "Informe a data inicial e a data final."
      );

      return;

    }


    if(dataInicial > dataFinal){

      alert(
        "A data inicial não pode ser maior que a data final."
      );

      return;

    }


    mensagem.innerHTML = `
      <div class="card">
        Preparando o relatório...
      </div>
    `;

    indicadores.innerHTML = "";
    conteudo.innerHTML = "";


    if(botao){

      botao.disabled = true;
      botao.textContent = "Carregando...";

    }


    try{

      const {
        data,
        error
      } = await supabaseClient.rpc(
        "panorama_geral_relatorios",
        {
          p_unidade_id:
            Number(unidadeAtualId),

          p_data_inicial:
            dataInicial,

          p_data_final:
            dataFinal,

          p_categoria_id:
            categoriaId
              ? Number(categoriaId)
              : null,

          p_profissional_id:
            profissionalId
              ? Number(profissionalId)
              : null
        }
      );


      if(error){
        throw error;
      }


      const resultado =
        data || {};


      mensagem.innerHTML = "";


      indicadores.innerHTML = `

        <div class="relatorio-indicador destaque">

          <small>
            Clientes cadastrados
          </small>

          <strong>
            ${Number(
              resultado.clientes_cadastrados || 0
            )}
          </strong>

        </div>


        <div class="relatorio-indicador">

          <small>
            Clientes atendidos
          </small>

          <strong>
            ${Number(
              resultado.clientes_atendidos || 0
            )}
          </strong>

        </div>


        <div class="relatorio-indicador">

          <small>
            Visitas realizadas
          </small>

          <strong>
            ${Number(
              resultado.visitas_realizadas || 0
            )}
          </strong>

        </div>


        <div class="relatorio-indicador">

          <small>
            Procedimentos realizados
          </small>

          <strong>
            ${Number(
              resultado.procedimentos_realizados || 0
            )}
          </strong>

        </div>


        <div class="relatorio-indicador destaque">

          <small>
            Valor faturado em procedimentos
          </small>

          <strong>
            ${dinheiro(
              Number(
                resultado.valor_faturado || 0
              )
            )}
          </strong>

        </div>

      `;

if(
  !categoriaId &&
  !profissionalId
){

  conteudo.innerHTML =
    montarDetalhesPanorama(
      resultado
    );

}else{

  conteudo.innerHTML = `
    <div class="relatorio-bloco">

      <div class="relatorio-bloco-cabecalho">
        <h2>Resultado filtrado</h2>

        <small>
          De ${
            dataInicial
              .split("-")
              .reverse()
              .join("/")
          }
          até ${
            dataFinal
              .split("-")
              .reverse()
              .join("/")
          }
        </small>
      </div>

      <div class="relatorio-vazio">
        Remova os filtros de categoria e profissional
        para visualizar os rankings completos.
      </div>

    </div>
  `;

}


    }catch(erro){

      console.error(
        "Erro ao carregar o relatório:",
        erro
      );


      mensagem.innerHTML = `
        <div class="card">
          Não foi possível carregar o relatório:
          <strong>
            ${
              erro?.message ||
              "erro desconhecido"
            }
          </strong>
        </div>
      `;

    }finally{

      if(botao){

        botao.disabled = false;
        botao.textContent = "Aplicar filtros";

      }

    }

  };
    /*
  ==========================================
  ABAS DO MÓDULO DE RELATÓRIOS
  ==========================================
  */

  window.abrirAbaRelatorios =
    function(aba){
      const areaPanorama =
        document.getElementById(
          "abaRelatorioPanorama"
        );

      const areaAnalise =
        document.getElementById(
          "abaRelatorioAnalise"
        );

      const botaoPanorama =
        document.getElementById(
          "botaoRelatorioPanorama"
        );

      const botaoAnalise =
        document.getElementById(
          "botaoRelatorioAnalise"
        );


      if(
        !areaPanorama ||
        !areaAnalise
      ){
        return;
      }


      const mostrarAnalise =
        aba === "analise";


      areaPanorama.style.display =
        mostrarAnalise
          ? "none"
          : "block";


      areaAnalise.style.display =
        mostrarAnalise
          ? "block"
          : "none";


      botaoPanorama?.classList.toggle(
        "principal",
        !mostrarAnalise
      );


      botaoAnalise?.classList.toggle(
        "principal",
        mostrarAnalise
      );


          if(mostrarAnalise){

        window.carregarAnaliseNumeros();

      }else{

        instalarPanoramaRelatorios();

      }

    };
  window.instalarPanoramaRelatorios =
    instalarPanoramaRelatorios;


  if(document.readyState === "loading"){

    document.addEventListener(
      "DOMContentLoaded",
      instalarPanoramaRelatorios
    );

  }else{

    instalarPanoramaRelatorios();

  }


})();


// Análise anual: sessão isolada do login legado do salão.
(() => {
  const key = 'caroline-analise-financeira-v1';
  const pending = key + '-pending';
  const resetPedido = key + '-reset-pedido';
  const resetSessao = key + '-reset-sessao';
  const savedEmail = key + '-email';
  let client;
  let callback;
  const authClient = () => client || (client = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey: key, flowType: 'pkce', detectSessionInUrl: false,
      storage: {
        getItem: k => (k.endsWith('-code-verifier') ? localStorage : sessionStorage).getItem(k),
        setItem: (k, v) => (k.endsWith('-code-verifier') ? localStorage : sessionStorage).setItem(k, v),
        removeItem: k => (k.endsWith('-code-verifier') ? localStorage : sessionStorage).removeItem(k)
      }
    }
  }));
  const ready = () => callback || (callback = (async () => {
    const url = new URL(location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const code = url.searchParams.get('code');
    const access = fragment.get('access_token');
    const refresh = fragment.get('refresh_token');
    const failed = url.searchParams.has('error') || fragment.has('error');
    const requestedAt = Number(localStorage.getItem(pending));
    if (!requestedAt || (!code && !access && !failed)) return;
    const redefinindo = localStorage.getItem(resetPedido) === String(requestedAt);
    localStorage.removeItem(pending);
    localStorage.removeItem(resetPedido);
    for (const param of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(param);
    if (access || fragment.has('error')) url.hash = '';
    history.replaceState(history.state, '', url);
    if (failed || Date.now() - requestedAt > 3600000 || (!code && !(access && refresh))) {
      throw new Error('Retorno de acesso inválido ou expirado.');
    }
    const { error } = code
      ? await authClient().auth.exchangeCodeForSession(code)
      : await authClient().auth.setSession({ access_token: access, refresh_token: refresh });
    if (error) throw error;
    if (redefinindo) sessionStorage.setItem(resetSessao, '1');
  })());
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
  const showMoney = value => value == null ? '—' : money.format(Number(value));
  let usarLinkAnalise = false;
  const painelAnaliseOperacional = (dados,ano) => {
    const nomes=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const moedaCompacta=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1});
    const pct=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
    const ativos=dados.filter(d=>d.periodo!=='futuro');
    const grade=(min,max,rotulo,y)=>[0,.25,.5,.75,1].map(i=>{
      const v=min+(max-min)*i, p=y(v);
      return '<line x1="68" y1="'+p+'" x2="656" y2="'+p+'" stroke="#e8e5e1"/><text x="61" y="'+(p+4)+'" text-anchor="end">'+rotulo(v)+'</text>';
    }).join('');
    const x=i=>92+i*48;
    const mesesSvg=nomes.map((n,i)=>'<text x="'+x(i)+'" y="205" text-anchor="middle">'+n+'</text>').join('');
    const maxB=Math.max(1,...ativos.flatMap(d=>[Number(d.bruto),Number(d.despesas)]));
    const yB=v=>179-156*(v/maxB);
    const barras=ativos.map(d=>[['bruto','#e65f31','Faturamento bruto',-14],['despesas','#67636f','Despesas pagas',1]].map(([k,cor,label,dx])=>{
      const y=yB(Math.max(0,Number(d[k])));return '<rect x="'+(x(d.mes-1)+dx)+'" y="'+y+'" width="13" height="'+(179-y)+'" rx="3" fill="'+cor+'"><title>'+nomes[d.mes-1]+': '+label+' '+showMoney(d[k])+'</title></rect>';
    }).join('')).join('');
    const margens=ativos.filter(d=>d.margem!=null).map(d=>Number(d.margem));
    const minM=Math.min(0,...margens),maxM=Math.max(1,...margens),yM=v=>179-156*((v-minM)/(maxM-minM));
    let anterior=null, linha='';
    for(const d of dados){
      if(d.margem==null){anterior=null;continue;}
      const cx=x(d.mes-1), cy=yM(Number(d.margem));
      if(anterior)linha+='<line x1="'+anterior[0]+'" y1="'+anterior[1]+'" x2="'+cx+'" y2="'+cy+'" stroke="#db552d" stroke-width="3"/>';
      linha+='<circle cx="'+cx+'" cy="'+cy+'" r="4" fill="#db552d"><title>'+nomes[d.mes-1]+': '+pct(d.margem)+'</title></circle>';
      anterior=[cx,cy];
    }
    const svg=(nome,conteudo)=>'<div class="ao-svg"><svg viewBox="0 0 675 215" role="img" aria-label="'+nome+'" font-size="11" fill="#5f5854">'+conteudo+mesesSvg+'</svg></div>';
    const linhas=dados.map(d=>{
      const nome=month.format(new Date(Date.UTC(ano,d.mes-1,1))), detalhe=d.periodo==='parcial'?' <small>Parcial</small>':d.periodo==='futuro'?' <small>Futuro</small>':'';
      const visitas=d.visitas>0?'<small>'+Number(d.visitas)+' visitas</small>':'';
      const custos=d.despesas==null?'':'<small>Contas '+showMoney(d.operacionais)+' · Equipe '+showMoney(d.profissionais)+'</small>';
      return '<tr><th scope="row">'+nome+detalhe+'</th><td>'+showMoney(d.bruto)+'</td><td>'+showMoney(d.ticket)+visitas+'</td><td>'+showMoney(d.despesas)+custos+'</td><td class="'+(d.resultado<0?'ao-neg':d.resultado>0?'ao-pos':'')+'">'+showMoney(d.resultado)+'</td><td class="'+(d.margem<0?'ao-neg':d.margem>0?'ao-pos':'')+'">'+pct(d.margem)+'</td></tr>';
    }).join('');
    return '<section class="ao-painel"><style>.ao-painel{margin:16px 0;color:#26211e}.ao-painel h2,.ao-painel p{margin:0 0 10px}.ao-painel h2{font-size:17px}.ao-painel p{color:#625b56;font-size:13px}.ao-graficos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,450px),1fr));gap:14px;margin-bottom:14px}.ao-card{background:#fff;border:1px solid #e8e3df;border-radius:14px;padding:16px}.ao-svg{overflow:auto}.ao-svg svg{display:block;min-width:405px;width:100%;max-height:255px}.ao-card table{min-width:780px}.ao-card th,.ao-card td{vertical-align:top}.ao-card td{text-align:right;font-variant-numeric:tabular-nums}.ao-card tbody th{background:white;text-transform:capitalize}.ao-card td small{display:block;color:#655b56;font-size:11px;white-space:nowrap}.ao-card th small{color:#a34222;padding:2px 5px;border-radius:4px;background:#fff2ec}.ao-neg{color:#a83228;font-weight:700}.ao-laranja{color:#b93917}.ao-cinza{color:#514b58}</style><div class="ao-graficos"><article class="ao-card"><h2>Faturamento e despesas</h2><p><span class="ao-laranja">● Faturamento bruto</span> &nbsp; <span class="ao-cinza">● Despesas pagas</span></p>'+svg('Comparação mensal de faturamento bruto e despesas pagas',grade(0,maxB,v=>moedaCompacta.format(v),yB)+barras)+'</article><article class="ao-card"><h2>Margem operacional</h2><p>Percentual sobre o faturamento após descontos</p>'+svg('Evolução mensal da margem operacional',grade(minM,maxM,v=>Math.round(v)+"%",yM)+linha)+'</article></div><article class="ao-card"><h2>Resultado por mês</h2><p>Faturamento inclui comandas a receber; despesas entram na data do pagamento. Este resultado não é saldo de caixa.</p><div class="relatorio-tabela-container"><table class="relatorio-tabela"><thead><tr><th scope="col">Mês</th><th scope="col">Faturamento bruto</th><th scope="col">Ticket médio por visita</th><th scope="col">Despesas pagas</th><th scope="col">Resultado líquido operacional</th><th scope="col">Margem operacional</th></tr></thead><tbody>'+linhas+'</tbody></table></div><p style="margin-top:10px">Visitas: uma por cliente por dia com atendimento faturado. A venda do pacote conta como receita; as sessões de pacote identificadas não entram novamente. Recargas de crédito não entram como venda.</p></article></section>';
  };
  const montarDestaquesMensais = (area,dados,ano) => {
    const validos=dados.filter(d=>d.periodo!=='futuro');
    const bloco=document.createElement('section');bloco.className='ao-card ao-destaques';
    bloco.innerHTML='<style>.ao-destaques{margin-top:14px}.ao-destaques .ao-dh{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.ao-destaques .ao-dh select{min-width:146px}.ao-destaques .ao-dgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:10px}.ao-destaques .ao-dcard{padding:13px;border:1px solid #ece4df;background:#fdfbf9;border-radius:10px}.ao-destaques .ao-dcard h3{font-size:13px;margin:0 0 8px}.ao-destaques .ao-dcard strong{display:block;font-size:22px;margin-bottom:6px}.ao-destaques .ao-dcard p{margin:0}.ao-pos{color:#187443;font-weight:700}.ao-destaques .ao-neutro{color:#625b56}</style><div class="ao-dh"><h2>Destaques do mês</h2><label>Mês <select aria-label="Mês dos destaques"></select></label></div><p role="status"></p><div class="ao-dgrid"></div>';
    const seletor=bloco.querySelector('select'), status=bloco.querySelector('[role="status"]'), grade=bloco.querySelector('.ao-dgrid');
    area.querySelector('.ao-painel')?.append(bloco);
    const mesNome=(a,m)=>month.format(new Date(Date.UTC(a,m-1,1)));
    for(const d of validos)seletor.add(new Option(mesNome(ano,d.mes)+(d.periodo==='parcial'?' (parcial)':''),d.mes));
    if(!validos.length){seletor.disabled=true;status.textContent='Ainda não há meses disponíveis para este ano.';return;}
    seletor.value=validos.findLast?.(d=>d.periodo==='encerrado')?.mes || validos.at(-1).mes;
    const decimal=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
    const percentual=(v)=>{const n=Math.round(Number(v)*100)/100;return (n>0?'+':'')+decimal.format(n)+'%';};
    const classe=v=>v>0?'ao-pos':v<0?'ao-neg':'ao-neutro';
    const variacao=(v,b)=>v==null || b==null || Number(b)<=0 ? null : Math.round(10000*(Number(v)-Number(b))/Number(b))/100;
    const card=(titulo,valor,dica,cor='')=>{
      const a=document.createElement('article'),h=document.createElement('h3'),v=document.createElement('strong'),p=document.createElement('p');
      a.className='ao-dcard';h.textContent=titulo;v.className=cor;v.textContent=valor;p.textContent=dica;a.append(h,v,p);grade.append(a);
    };
    let versao=0;
    const carregar=async()=>{
      const id=++versao,m=Number(seletor.value),atual=validos.find(d=>d.mes===m);
      if(!atual)return;
      const baseNome=mesNome(m===1?ano-1:ano,m===1?12:m-1);
      grade.replaceChildren();status.textContent='Carregando destaques…';
      try {
        const [res,anoPassado]=await Promise.all([authClient().rpc('destaques_mensais_dona',{p_ano:ano,p_mes:m}),m===1&&ano>2000?authClient().rpc('analise_operacional_dona',{p_ano:ano-1}):null]);
        if(id!==versao || !bloco.isConnected || !loginDonaContas())return;
        if(res.error||!res.data)throw res.error||new Error();
        const base=m===1?anoPassado?.data?.find(d=>d.mes===12):validos.find(d=>d.mes===m-1);
        for(const [titulo,k] of [['Variação do faturamento bruto','bruto'],['Variação do ticket médio','ticket']]){
          const v=variacao(atual[k],base?.[k]);card(titulo,v==null?'—':percentual(v),v==null?'Sem base de comparação':'Em relação a '+baseNome,classe(v));
        }
        const d=res.data, s=d.setor;
        card('Setor que mais cresceu',s?s.nome:'—',s?percentual(s.crescimento)+' em atendimentos · '+s.antes+' → '+s.agora:'Nenhuma categoria cresceu com base no mês anterior',s?'ao-pos':'ao-neutro');
        card('Clientes novas',decimal.format(d.novas),'Cadastros criados no mês, mesmo sem atendimento');
        card('Clientes reativadas',decimal.format(d.reativadas),'Voltaram após mais de 60 dias sem atendimento');
        status.textContent=atual.periodo==='parcial'?'Mês parcial: os dados até hoje são comparados ao mês anterior completo.':'';
      }catch{if(id===versao&&bloco.isConnected)status.textContent='Não foi possível carregar os destaques.';}
    };
    seletor.onchange=carregar;carregar();
  };
  const montarPrevisaoComissoes = area => {
    const bloco=document.createElement('details');bloco.className='ao-card';bloco.style.marginTop='14px';
    bloco.innerHTML='<summary style="cursor:pointer;font-weight:700;font-size:17px">Previsão de comissões</summary><p style="margin:10px 0">Somente comissões de atendimentos. Não inclui vendas, vales nem ajustes de pagamento.</p><form class="relatorios-filtros"><label>Período <select name="periodo"><option value="semana">Semana atual</option><option value="quinzena">Quinzena atual</option><option value="mes" selected>Mês atual</option><option value="personalizado">Personalizado</option></select></label><label>De <input type="date" name="inicio" required></label><label>Até <input type="date" name="fim" required></label><button type="submit" class="principal">Calcular</button></form><p role="status"></p><div data-previsao-resultado></div>';
    area.querySelector('.ao-painel')?.append(bloco);
    const form=bloco.querySelector('form'), aviso=bloco.querySelector('[role="status"]'), resultado=bloco.querySelector('[data-previsao-resultado]');
    const {periodo,inicio,fim}=form.elements;
    const iso=d=>d.toISOString().slice(0,10);
    const somar=(d,n)=>new Date(d.getTime()+n*86400000);
    const datas=()=>{
      if(periodo.value==='personalizado')return;
      const hoje=new Date(hojeContas()+'T00:00:00Z'), a=hoje.getUTCFullYear(),m=hoje.getUTCMonth();
      let de,ate;
      if(periodo.value==='semana'){de=somar(hoje,-((hoje.getUTCDay()+6)%7));ate=somar(de,6);}
      else if(periodo.value==='quinzena'){const primeira=hoje.getUTCDate()<=15;de=new Date(Date.UTC(a,m,primeira?1:16));ate=primeira?new Date(Date.UTC(a,m,15)):new Date(Date.UTC(a,m+1,0));}
      else{de=new Date(Date.UTC(a,m,1));ate=new Date(Date.UTC(a,m+1,0));}
      inicio.value=iso(de);fim.value=iso(ate);
    };
    datas();periodo.onchange=datas;
    inicio.oninput=fim.oninput=()=>{periodo.value='personalizado';};
    let versao=0;
    const buscar=async()=>{
      const v=++versao, de=inicio.value,ate=fim.value;resultado.replaceChildren();
      if(!de||!ate||de>ate){aviso.textContent='Informe um período válido.';return;}
      if((Date.parse(ate)-Date.parse(de))/86400000>366){aviso.textContent='Escolha um período de até um ano.';return;}
      aviso.textContent='Calculando…';
      try{
        const [previsao, panorama]=await Promise.all([
          authClient().rpc('previsao_comissoes_dona',{p_inicio:de,p_fim:ate}),
          supabaseClient.rpc('panorama_geral_relatorios',{p_unidade_id:Number(unidadeAtualId),p_data_inicial:de,p_data_final:ate,p_categoria_id:null,p_profissional_id:null})
        ]);
        if(previsao.error||panorama.error)throw previsao.error||panorama.error;
        if(v!==versao||!bloco.isConnected||!loginDonaContas()||inicio.value!==de||fim.value!==ate)return;
        const centavos=x=>Math.round(Number(x||0)*100);
        const moeda=x=>showMoney(x/100);
        const mapa=new Map();
        for(const r of panorama.data?.profissionais||[]){
          const id=String(r.profissional_id);
          if(!r.profissional_id)continue;
          const anterior=mapa.get(id)?.faturada||0;
          mapa.set(id,{nome:r.profissional_nome,faturada:anterior+centavos(r.valor_comissao)});
        }
        for(const r of previsao.data||[]){
          const id=String(r.profissional_id);
          mapa.set(id,{...mapa.get(id),...r});
        }
        const dados=[...mapa.values()].sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
        if(!dados.length){aviso.textContent='Nenhuma comissão de atendimento encontrada neste período.';return;}
        aviso.textContent='Total projetado: comissão dos atendimentos faturados no período (pagos ou não) + previsão da agenda. A previsão inclui somente horários de hoje em diante ainda não faturados.';
        const totais={f:0,g:0,p:0};
        const linhas=dados.map(r=>{
          const f=r.faturada||0,g=centavos(r.gerada),p=centavos(r.prevista);
          totais.f+=f;totais.g+=g;totais.p+=p;
          return [r.nome,moeda(f),moeda(g)+' · '+(r.qtd_gerada||0)+' atendimento(s)',moeda(p)+' · '+(r.qtd_prevista||0)+' atendimento(s)'+(r.sem_valor?' · '+r.sem_valor+' sem valor-base':''),moeda(g+p),moeda(f+p)];
        });
        const {f,g,p}=totais;
        linhas.push(['Total',moeda(f),moeda(g),moeda(p),moeda(g+p),moeda(f+p)]);
        resultado.append(tabelaContas(['Profissional','Comissão dos faturados','Geradas e não pagas','Previstas pela agenda','Em aberto + previsto','Total projetado do período'],linhas));
      }catch{if(v===versao&&bloco.isConnected)aviso.textContent='Não foi possível calcular a previsão.';}
    };
    form.onsubmit=e=>{e.preventDefault();buscar();};
    bloco.addEventListener('toggle',()=>{if(bloco.open && versao===0)buscar();});
  };
  window.carregarAnaliseNumeros = async () => {
    const area = document.getElementById('areaAnaliseNumeros');
    if (!area) return;
    const current = Number(new Intl.DateTimeFormat('pt-BR', { year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date()));
    const year = Number(area.querySelector('select')?.value) || current;
    area.innerHTML = '<p role="status">Carregando análise anual…</p>';
    try {
      let callbackFailed = false;
      try { await ready(); } catch { callbackFailed = true; }
      const { data: { session } } = await authClient().auth.getSession();
      if (session && sessionStorage.getItem(resetSessao) === '1') {
        area.innerHTML = '<form class="relatorios-filtros"><div><label for="analise-reset-nova">Nova senha da análise (mínimo de 12 caracteres)</label><input id="analise-reset-nova" type="password" minlength="12" autocomplete="new-password" required></div><div><label for="analise-reset-confirma">Confirme a nova senha</label><input id="analise-reset-confirma" type="password" minlength="12" autocomplete="new-password" required></div><div><button class="principal" type="submit">Salvar nova senha</button><p role="status"></p></div></form>';
        const form = area.querySelector('form');
        const status = form.querySelector('[role="status"]');
        const button = form.querySelector('[type="submit"]');
        form.onsubmit = async event => {
          event.preventDefault();
          const nova = form.querySelector('#analise-reset-nova');
          const confirma = form.querySelector('#analise-reset-confirma');
          if (nova.value !== confirma.value) { status.textContent = 'As senhas não coincidem.'; return; }
          button.disabled = true;
          try {
            const { error } = await authClient().auth.updateUser({ password: nova.value });
            if (error) throw error;
            nova.value = confirma.value = '';
            sessionStorage.removeItem(resetSessao);
            if (session.user.email) localStorage.setItem(savedEmail, session.user.email);
            usarLinkAnalise = false;
            await window.carregarAnaliseNumeros();
          } catch (error) {
            status.textContent = error?.code === 'same_password' ? 'Escolha uma senha diferente da anterior.' : 'Não foi possível salvar a senha. Confira os requisitos ou solicite uma redefinição.';
          } finally { button.disabled = false; }
        };
        return;
      }
      if (!session) {
        const email = localStorage.getItem(savedEmail);
        if (!usarLinkAnalise) {
          area.innerHTML = '<form class="relatorios-filtros">' + (email ? '' : '<div><label for="analise-login-email">E-mail da gestora (primeiro acesso)</label><input id="analise-login-email" type="email" autocomplete="username" required></div>') + '<div><label for="analise-senha">Senha da análise</label><input id="analise-senha" type="password" autocomplete="current-password" required></div><div><button class="principal" type="submit">Entrar na análise</button> <button type="button" data-recuperar>Redefinir senha</button><p role="status"></p></div></form>';
          const form = area.querySelector('form');
          const status = form.querySelector('[role="status"]');
          if (callbackFailed) status.textContent = 'O link não confirmou o acesso. Use o link mais recente neste mesmo navegador.';
          form.querySelector('[data-recuperar]').onclick = () => { usarLinkAnalise = true; window.carregarAnaliseNumeros(); };
          form.onsubmit = async event => {
            event.preventDefault();
            const input = form.querySelector('#analise-senha');
            const loginEmail = email || form.querySelector('#analise-login-email').value.trim();
            const password = input.value;
            input.value = '';
            const button = form.querySelector('[type="submit"]');
            button.disabled = true;
            try {
              const { error } = await authClient().auth.signInWithPassword({ email: loginEmail, password });
              if (error) throw error;
              try { localStorage.setItem(savedEmail, loginEmail); } catch {}
              await window.carregarAnaliseNumeros();
            } catch { status.textContent = 'Não foi possível entrar. Confira a senha ou clique em Redefinir senha.'; }
            finally { button.disabled = false; }
          };
          return;
        }
        area.innerHTML = '<form class="relatorios-filtros"><div><label for="analise-email-gestora">E-mail da gestora</label><input id="analise-email-gestora" type="email" autocomplete="email" required></div><div><button class="principal" type="submit">Enviar link de redefinição</button> <button type="button" data-voltar-senha>Entrar com senha</button><p role="status"></p></div></form>';
        const form = area.querySelector('form');
        const message = form.querySelector('[role="status"]');
        if (email) form.querySelector('input').value = email;
        form.querySelector('[data-voltar-senha]').onclick = () => { usarLinkAnalise = false; window.carregarAnaliseNumeros(); };
        if (callbackFailed) message.textContent = 'Não foi possível confirmar o link. Peça um novo e abra neste mesmo navegador.';
        form.onsubmit = async event => {
          event.preventDefault();
          const button = form.querySelector('button');
          button.disabled = true;
          message.textContent = 'Enviando…';
          try {
            const hora = String(Date.now());
            localStorage.setItem(pending, hora);
            localStorage.setItem(resetPedido, hora);
            const { error } = await authClient().auth.resetPasswordForEmail(form.querySelector('input').value.trim(), { redirectTo: location.origin + '/' });
            if (error) throw error;
            message.textContent = 'Confira seu e-mail e abra o link neste mesmo navegador.';
          } catch (error) {
            localStorage.removeItem(pending);
            localStorage.removeItem(resetPedido);
            message.textContent = error?.status === 429 ? 'O Supabase limitou o envio de e-mails. Não solicite outro agora.' : 'Não foi possível enviar o link de redefinição.';
          } finally { button.disabled = false; }
        };
        return;
      }
      if (!loginDonaContas()) throw Object.assign(new Error('Acesso exclusivo da dona.'),{code:'42501'});
      const { data, error } = await authClient().rpc('analise_operacional_dona', { p_ano: year });
      if (error) throw error;
      const options = Array.from({ length: current - 1999 }, (_, i) => current - i).map(y => '<option value="' + y + '"' + (y === year ? ' selected' : '') + '>' + y + '</option>').join('');
      area.innerHTML = '<div class="relatorios-filtros"><div><label for="analise-ano-gestora">Ano</label><select id="analise-ano-gestora">' + options + '</select></div><div><button type="button" data-sair-analise>Sair da análise</button> <button type="button" data-senha-analise>Criar ou alterar senha da análise</button></div></div><div data-form-senha></div>' + painelAnaliseOperacional(data || [],year);
      area.querySelector('select').onchange = window.carregarAnaliseNumeros;
      montarDestaquesMensais(area,data || [],year);
      montarPrevisaoComissoes(area);
      area.querySelector('[data-senha-analise]').onclick = () => {
        const box = area.querySelector('[data-form-senha]');
        box.innerHTML = '<form class="relatorios-filtros"><div><label for="analise-nova-senha">Nova senha da análise</label><input id="analise-nova-senha" type="password" autocomplete="new-password" minlength="12" required></div><div><button class="principal" type="submit">Salvar nova senha</button><p role="status"></p></div></form>';
        const form = box.querySelector('form');
        form.onsubmit = async event => {
          event.preventDefault();
          const input = form.querySelector('input');
          const password = input.value;
          input.value = '';
          const status = form.querySelector('[role="status"]');
          const button = form.querySelector('button');
          button.disabled = true;
          try {
            const { error } = await authClient().auth.updateUser({ password });
            if (error) throw error;
            localStorage.setItem(savedEmail, session.user.email);
            status.textContent = 'Senha salva. Neste navegador, o próximo acesso pedirá só a senha.';
          } catch { status.textContent = 'Não foi possível salvar. Confirme seu acesso pelo e-mail e tente novamente.'; }
          finally { button.disabled = false; }
        };
      };
      area.querySelector('[data-sair-analise]').onclick = async () => {
        area.replaceChildren();
        await authClient().auth.signOut({ scope: 'local' });
        await window.carregarAnaliseNumeros();
      };
    } catch (error) {
      area.innerHTML = '<p role="alert"></p><button type="button" data-sair-analise>Trocar conta</button>';
      area.querySelector('p').textContent = error?.code === '42501' ? 'Acesso restrito à gestora.' : 'Não foi possível carregar a análise anual.';
      area.querySelector('button').onclick = async () => {
        await authClient().auth.signOut({ scope: 'local' });
        await window.carregarAnaliseNumeros();
      };
    }
  };
  const loginDonaContas = () => typeof usuarioLogado !== 'undefined' && String(usuarioLogado?.usuario || '').trim().toLowerCase() === 'eduarda';
  const hojeContas = () => new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
  const lerContas = async (ano, mes) => {
    if (!loginDonaContas()) throw new Error('Acesso exclusivo da dona.');
    const { data, error } = await authClient().rpc('controle_contas_dona', {p_ano:ano,p_mes:mes});
    if (error) throw error;
    return data;
  };
  const tabelaContas = (cabecalhos, linhas) => {
    const quadro=document.createElement('div'), tabela=document.createElement('table');
    quadro.className='relatorio-tabela-container'; tabela.className='relatorio-tabela'; quadro.append(tabela);
    const tr=tabela.createTHead().insertRow();
    for(const texto of cabecalhos){const th=document.createElement('th');th.scope='col';th.textContent=texto;tr.append(th);}
    const corpo=tabela.createTBody();
    for(const linha of linhas){const row=corpo.insertRow();for(const v of linha){const td=row.insertCell();if(v instanceof Node)td.append(v);else td.textContent=v??'—';}}
    return quadro;
  };
  const incluirContasNoRelatorio = async (area, ano, destino) => {
    if(!loginDonaContas()) return;
    try {
      const r=await lerContas(ano,null);
      if(!destino.isConnected || !area.contains(destino) || !loginDonaContas()) return;
      const titulo=document.createElement('h3');titulo.textContent='Despesas pagas por mês';
      const nota=document.createElement('p');nota.textContent='Pela data do pagamento. Os valores abaixo são informativos e não são descontados novamente do faturamento.';
      destino.append(titulo,nota,tabelaContas(['Mês','Despesas operacionais','Profissionais','Total pago'],r.totais.map(t=>[month.format(new Date(Date.UTC(ano,t.mes-1,1))),showMoney(t.operacionais),showMoney(t.profissionais),showMoney(Number(t.operacionais)+Number(t.profissionais))])));
    } catch { if(destino.isConnected && loginDonaContas()) destino.textContent='Não foi possível carregar as despesas da dona.'; }
  };
  const instalarControleContas = () => {
    const menu=document.getElementById('menu-relatorios'), app=document.getElementById('app');
    if(!menu || !app || document.getElementById('menu-controle-contas-dona')) return;
    const atalho=document.createElement('button');atalho.type='button';atalho.id='menu-controle-contas-dona';atalho.textContent='Controle de contas';menu.after(atalho);
    const dialog=document.createElement('dialog');dialog.style.cssText='width:min(1050px,94vw);max-width:94vw;max-height:88vh;border:1px solid #ddd;border-radius:12px;padding:18px';dialog.setAttribute('aria-labelledby','contas-dona-titulo');
    dialog.innerHTML='<div style="display:flex;justify-content:space-between;gap:12px"><h2 id="contas-dona-titulo">Controle de contas</h2><button type="button" data-fechar>Fechar</button></div><p data-aviso role="status"></p><button type="button" data-validar hidden>Validar acesso na Análise de números</button><div data-conteudo hidden><label>Mês <input type="month" data-mes min="2000-01" max="2100-12" required></label><button type="button" data-abrir-despesa>+ Nova despesa</button> <button type="button" data-abrir-categoria>+ Nova categoria</button><form data-categoria-form hidden><label>Nome da categoria <input name="nome" maxlength="80" required></label><button type="submit">Salvar categoria</button></form><form data-despesa-form class="relatorios-filtros" hidden><label>Descrição <input name="descricao" maxlength="240" required></label><label>Categoria <select name="categoria"><option>Água</option><option>Luz</option><option>Recepção</option><option>Materiais</option><option>Aluguel</option><option>Impostos</option><option>Outras</option></select></label><label>Valor em R$ <input name="valor" type="number" min="0.01" max="999999999999.99" step="0.01" required></label><label>Vencimento <input name="vencimento" type="date" required></label><label>Data do pagamento (vazio = em aberto) <input name="pagamento" type="date"></label><div><button class="principal" type="submit">Salvar despesa</button> <button type="button" data-nova>Nova despesa</button></div></form><div data-listagem></div></div>';
    dialog.classList.add('contas-dona');
    const estilo=document.createElement('style');
    estilo.textContent='.contas-dona{background:#f7f7f9;color:#23262b;box-shadow:0 20px 70px #0003}.contas-dona::backdrop{background:#16192288}.contas-dona h2,.contas-dona h3{margin:0}.contas-dona [data-fechar],.contas-dona button:not(.principal){background:white;color:#30343a;border:1px solid #dddfe5;padding:8px 12px;border-radius:8px;cursor:pointer}.contas-dona [data-conteudo]>label{display:inline-flex;gap:8px;align-items:center;margin:12px 10px 12px 0;font-weight:600}.contas-dona [data-conteudo]>form{margin:0 0 16px}.contas-dona label{font-size:13px;font-weight:600}.contas-dona .contas-painel{background:white;border:1px solid #e7e7ec;border-radius:12px;padding:14px;margin:12px 0}.contas-dona .contas-painel h3{margin-bottom:12px;font-size:16px}.contas-dona .contas-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px;margin:0 0 16px}.contas-dona .contas-card{padding:12px;border:1px solid #e7e7ec;border-radius:10px;background:white}.contas-dona .contas-card small{display:block;color:#575d69;margin-bottom:5px}.contas-dona .contas-card strong{font-size:19px}.contas-dona .contas-card:last-child{border-left:3px solid #e35f37}.contas-dona [data-categoria-form]{margin:0 0 12px;padding:12px;background:white;border-radius:10px;border:1px solid #e7e7ec}.contas-dona [data-categoria-form] input{margin:0 8px}.contas-dona [hidden]{display:none!important}';
    document.head.append(estilo);
    document.body.append(dialog);
    const el=n=>dialog.querySelector('[data-'+n+']'), aviso=el('aviso'), corpo=el('conteudo'), mes=el('mes'), lista=el('listagem'), form=el('despesa-form');
    const campos=form.elements, salvar=form.querySelector('[type="submit"]');
    let id=null, versao=0;
    const catForm=el('categoria-form');
    const carregarCategorias=async(nome=null)=>{
      const {data,error}=await authClient().rpc('controle_contas_categorias',{p_nome:nome});
      if(error)throw error;
      const antes=campos.categoria.value;
      campos.categoria.replaceChildren(...data.map(v=>new Option(v,v)));
      const alvo=nome?data.find(v=>v.toLowerCase()===nome.toLowerCase()):antes;
      if(data.includes(alvo))campos.categoria.value=alvo;
    };
    el('abrir-despesa').onclick=()=>{novo();form.hidden=!form.hidden;if(!form.hidden)campos.descricao.focus();};
    el('abrir-categoria').onclick=()=>{catForm.hidden=!catForm.hidden;if(!catForm.hidden)catForm.elements.nome.focus();};
    catForm.onsubmit=async e=>{
      e.preventDefault();if(!loginDonaContas())return;
      const nome=catForm.elements.nome.value.trim().replace(/\s+/g,' '), botao=catForm.querySelector('button');
      if(!nome||botao.disabled)return;
      botao.disabled=true;
      try{await carregarCategorias(nome);catForm.reset();catForm.hidden=true;aviso.textContent='Categoria disponível para novos lançamentos.';}
      catch{aviso.textContent='Não foi possível salvar a categoria.';}
      finally{botao.disabled=false;}
    };
    const novo=()=>{id=null;form.reset();salvar.textContent='Salvar despesa';};
    const mostrar=(e)=>{
      form.hidden=false; id=e.id; campos.descricao.value=e.descricao; campos.categoria.value=e.categoria; campos.valor.value=e.valor; campos.vencimento.value=e.vencimento; campos.pagamento.value=e.pagamento || '';salvar.textContent='Salvar alteração';campos.descricao.focus();
    };
    const titulo=(s)=>{const h=document.createElement('h3');h.textContent=s;return h;};
    const carregar=async()=>{
      const atual=++versao;lista.replaceChildren();aviso.textContent='Carregando…';
      if(!mes.value || !mes.checkValidity()){aviso.textContent='Selecione um mês válido.';return;}
      const [ano,m]=mes.value.split('-').map(Number);
      try {
        const r=await lerContas(ano,m);
        await carregarCategorias();
        if(atual!==versao || !dialog.open || !loginDonaContas())return;
        corpo.hidden=false;aviso.textContent='';el('validar').hidden=true;
        const t=r.totais[0] || {}, hoje=hojeContas();
        const abertos=r.despesas.filter(x=>!x.pagamento), somar=a=>a.reduce((s,x)=>s+Math.round(Number(x.valor)*100),0)/100;
        const resumo=document.createElement('div');resumo.className='contas-cards';
        for(const [rotulo,valor] of [['Despesas pagas',t.operacionais],['Profissionais pagos',t.profissionais],['Em aberto (inclui vencidas)',somar(abertos)],['Vencidas',somar(abertos.filter(x=>x.vencimento<hoje))]]) {
          const card=document.createElement('div'), nome=document.createElement('small'), numero=document.createElement('strong');
          card.className='contas-card';nome.textContent=rotulo;numero.textContent=showMoney(valor);card.append(nome,numero);resumo.append(card);
        }
        const painelContas=(tabelaTitulo,tabela)=>{const p=document.createElement('section');p.className='contas-painel';p.append(titulo(tabelaTitulo),tabela);return p;};
        const br=s=>s?s.split('-').reverse().join('/'):'—';
        lista.append(resumo,painelContas('Despesas do mês',tabelaContas(['Descrição','Categoria','Valor','Vencimento','Pagamento','Situação',''],r.despesas.map(x=>{
          const editar=document.createElement('button');editar.type='button';editar.textContent='Editar';editar.onclick=()=>mostrar(x);
          return [x.descricao,x.categoria,showMoney(x.valor),br(x.vencimento),br(x.pagamento),x.pagamento?'Paga':x.vencimento<hoje?'Vencida':'Em aberto',editar];
        }))),painelContas('Fechamentos pagos aos profissionais',tabelaContas(['Profissional','Pagamento','Valor'],r.fechamentos.map(x=>[x.profissional,br(x.data),showMoney(x.valor)]))));
      } catch(error) {
        if(atual!==versao || !dialog.open)return;
        if(error?.code==='42501'){corpo.hidden=true;el('validar').hidden=false;aviso.textContent='Abra a Análise de números e entre com sua senha da análise para liberar o Controle de contas nesta aba.';}
        else aviso.textContent='Não foi possível carregar o Controle de contas.';
      }
    };
    const atualizar=()=>{atalho.hidden=!loginDonaContas();atalho.style.display=atalho.hidden?'none':'';if(atalho.hidden&&dialog.open)dialog.close();};
    new MutationObserver(atualizar).observe(app,{attributes:true,attributeFilter:['style','class']});atualizar();
    atalho.onclick=()=>{if(!loginDonaContas())return;mes.value=hojeContas().slice(0,7);campos.pagamento.max=hojeContas();novo();form.hidden=true;catForm.hidden=true;corpo.hidden=true;el('validar').hidden=true;dialog.showModal();carregar();};
    el('validar').onclick=()=>{dialog.close();mostrarTela('relatorios');document.getElementById('botaoRelatorioAnalise')?.click();};
    el('fechar').onclick=()=>dialog.close();el('nova').onclick=novo;mes.onchange=()=>{novo();carregar();};
    dialog.addEventListener('close',()=>{++versao;lista.replaceChildren();novo();});
    form.onsubmit=async e=>{
      e.preventDefault();if(!loginDonaContas()||salvar.disabled)return;
      salvar.disabled=true;aviso.textContent='Salvando…';
      const pagamento=campos.pagamento.value, vencimento=campos.vencimento.value;
      try {
        const {error}=await authClient().rpc('controle_contas_salvar',{p_id:id,p_descricao:campos.descricao.value.trim(),p_categoria:campos.categoria.value,p_valor:Number(campos.valor.value),p_vencimento:vencimento,p_pagamento:pagamento||null});
        if(error)throw error;
        if(dialog.open){novo();form.hidden=true;mes.value=(pagamento||vencimento).slice(0,7);await carregar();if(dialog.open&&!aviso.textContent)aviso.textContent='Despesa salva.';}
      } catch { if(dialog.open)aviso.textContent='Não foi possível salvar a despesa. Confira os campos e o acesso.'; }
      finally {salvar.disabled=false;}
    };
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',instalarControleContas,{once:true});else instalarControleContas();
  if (localStorage.getItem(pending) && (location.search || location.hash)) ready().catch(() => {});
})();

(() => {
  const sairLegado = window.sairSistema;
  if (typeof sairLegado !== 'function') return;
  window.sairSistema = function (...args) {
    sessionStorage.removeItem('caroline-analise-financeira-v1');
    sessionStorage.removeItem('caroline-analise-financeira-v1-reset-sessao');
    localStorage.removeItem('caroline-analise-financeira-v1-reset-pedido');
    localStorage.removeItem('caroline-analise-financeira-v1-pending');
    localStorage.removeItem('caroline-analise-financeira-v1-code-verifier');
    document.getElementById('areaAnaliseNumeros')?.replaceChildren();
    return sairLegado.apply(this, args);
  };
})();
