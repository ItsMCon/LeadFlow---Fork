//dashboard

const campoPesquisa = document.getElementById("pesquisaLeads");
const filtroStatus = document.getElementById("filtroStatus");
const filtroPrioridade = document.getElementById("filtroPrioridade");
const filtroResponsavel = document.getElementById("filtroResponsavel");

const corpoTabelaLeads = document.getElementById("corpoTabelaLeads");

const mensagemCarregamento = document.getElementById("carregandoLeads");
const mensagemErro = document.getElementById("erroCarregamento");
const mensagemSemResultados = document.getElementById("semResultados");

// INDICADORES

const indicadorTotalLeads = document.getElementById("totalLeads");
const indicadorNovosLeads = document.getElementById("novosLeads");
const indicadorAltaPrioridade = document.getElementById("leadsAltaPrioridade");
const indicadorEmAcompanhamento = document.getElementById(
  "leadsEmAcompanhamento",
);

//lista dos leads

let leadsDashboard = [];

//texto normalizado

function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function obterValorLead(lead, ...campos) {
  for (const campo of campos) {
    if (lead[campo] !== undefined && lead[campo] !== null) {
      return lead[campo];
    }
  }

  return "";
}

//formatação dos dados

function formatarStatus(status) {
  const statusNormalizado = normalizarTexto(status);

  const statusConhecidos = {
    novo: "Novo",
    contato: "Em contato",
    "em contato": "Em contato",
    qualificacao: "Em qualificação",
    "em qualificacao": "Em qualificação",
    convertido: "Convertido",
    perdido: "Perdido",
  };

  return statusConhecidos[statusNormalizado] || status || "Não informado";
}

function obterClasseStatus(status) {
  const statusNormalizado = normalizarTexto(status);

  const classes = {
    novo: "badge-novo",
    contato: "badge-contato",
    "em contato": "badge-contato",
    qualificacao: "badge-qualificacao",
    "em qualificacao": "badge-qualificacao",
    convertido: "badge-convertido",
    perdido: "badge-perdido",
  };

  return classes[statusNormalizado] || "";
}

function formatarOrigem(origem) {
  const origemNormalizada = normalizarTexto(origem);

  if (origemNormalizada === "site") {
    return "Site";
  }

  if (origemNormalizada === "sdr") {
    return "SDR";
  }

  return origem || "Não informada";
}

//ordenação por prioridade

function ordenarLeadsPorPrioridade(leads) {
  const peso = { alta: 1, media: 2, baixa: 3 };

  return leads
    .map((lead, indiceOriginal) => ({
      lead,
      indiceOriginal,
      ordem: peso[normalizarTexto(obterValorLead(lead, "prioridade"))] ?? 4,
    }))
    .sort((a, b) => {
      if (a.ordem !== b.ordem) return a.ordem - b.ordem;
      return a.indiceOriginal - b.indiceOriginal;
    });
}

//atualizar indicadores

function atualizarIndicadoresDashboard(leads) {
  const total = leads.length;

  const novos = leads.filter((lead) => {
    return normalizarTexto(obterValorLead(lead, "status")) === "novo";
  }).length;

  const altaPrioridade = leads.filter((lead) => {
    return normalizarTexto(obterValorLead(lead, "prioridade")) === "alta";
  }).length;

  const emAcompanhamento = leads.filter((lead) => {
    const status = normalizarTexto(obterValorLead(lead, "status"));

    return (
      status === "contato" ||
      status === "em contato" ||
      status === "qualificacao" ||
      status === "em qualificacao"
    );
  }).length;

  indicadorTotalLeads.textContent = total;
  indicadorNovosLeads.textContent = novos;
  indicadorAltaPrioridade.textContent = altaPrioridade;
  indicadorEmAcompanhamento.textContent = emAcompanhamento;
}

function zerarIndicadoresDashboard() {
  indicadorTotalLeads.textContent = "0";
  indicadorNovosLeads.textContent = "0";
  indicadorAltaPrioridade.textContent = "0";
  indicadorEmAcompanhamento.textContent = "0";
}

//preencher filtro de responsáveis

function preencherFiltroResponsaveis(leads) {
  if (!filtroResponsavel) return;

  const responsaveis = [
    ...new Set(
      leads
        .map((lead) =>
          String(obterValorLead(lead, "responsavel", "responsavel_sdr")).trim(),
        )
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const valorAnterior = filtroResponsavel.value;

  filtroResponsavel.innerHTML = "";

  const opcaoPadrao = document.createElement("option");
  opcaoPadrao.value = "";
  opcaoPadrao.textContent = "Todos os responsáveis";

  filtroResponsavel.appendChild(opcaoPadrao);

  responsaveis.forEach((responsavel) => {
    const opcao = document.createElement("option");

    opcao.value = responsavel;
    opcao.textContent = responsavel;

    filtroResponsavel.appendChild(opcao);
  });

  if (responsaveis.includes(valorAnterior)) {
    filtroResponsavel.value = valorAnterior;
  }
}

function criarCelula(texto) {
  const celula = document.createElement("td");

  celula.textContent = texto || "Não informado";

  return celula;
}

function criarLinhaLeadDashboard(lead, posicao) {
  const linha = document.createElement("tr");

  const id = obterValorLead(lead, "id");

  const empresa = obterValorLead(lead, "empresa");

  const contato = obterValorLead(lead, "nome", "nome_completo", "contato");

  const segmento = obterValorLead(lead, "segmento", "segmento_empresa");

  const prioridade = obterValorLead(lead, "prioridade");

  const status = formatarStatus(obterValorLead(lead, "status"));

  const responsavel = obterValorLead(lead, "responsavel", "responsavel_sdr");

  const origem = formatarOrigem(obterValorLead(lead, "origem"));

  // filtros

  linha.dataset.status = normalizarTexto(status);
  linha.dataset.prioridade = normalizarTexto(prioridade);
  linha.dataset.responsavel = normalizarTexto(responsavel);
  linha.dataset.posicao = posicao;

  linha.appendChild(criarCelula(empresa));
  linha.appendChild(criarCelula(contato));
  linha.appendChild(criarCelula(segmento));

  //posição no ranking

  const celulaPrioridade = document.createElement("td");
  const badgePosicao = document.createElement("span");

  badgePosicao.className = "badge badge-ranking";
  badgePosicao.textContent = `${posicao}º`;

  badgePosicao.title =
    posicao === 1
      ? "Lead mais prioritário"
      : `${posicao}º lead mais prioritário`;

  celulaPrioridade.appendChild(badgePosicao);
  linha.appendChild(celulaPrioridade);

  // status

  const celulaStatus = document.createElement("td");
  const badgeStatus = document.createElement("span");

  badgeStatus.className = `badge ${obterClasseStatus(status)}`.trim();

  badgeStatus.textContent = status;

  celulaStatus.appendChild(badgeStatus);
  linha.appendChild(celulaStatus);

  // responsavel e origem

  linha.appendChild(criarCelula(responsavel));
  linha.appendChild(criarCelula(origem));

  // mais detalhes

  const celulaAcoes = document.createElement("td");
  const containerAcoes = document.createElement("div");
  const botaoDetalhes = document.createElement("a");

  containerAcoes.className = "acoes-tabela";
  botaoDetalhes.className = "botao-acao";

  botaoDetalhes.textContent = "Detalhes";
  botaoDetalhes.title = "Visualizar detalhes do lead";
  botaoDetalhes.setAttribute("aria-label", "Visualizar detalhes do lead");

  if (id) {
    botaoDetalhes.href = `lead_details.html?id=${encodeURIComponent(id)}`;
  } else {
    botaoDetalhes.setAttribute("aria-disabled", "true");
  }

  containerAcoes.appendChild(botaoDetalhes);
  celulaAcoes.appendChild(containerAcoes);

  linha.appendChild(celulaAcoes);

  return linha;
}

function renderizarTabelaDashboard(leads) {
  corpoTabelaLeads.innerHTML = "";

  const leadsOrdenados = ordenarLeadsPorPrioridade(leads);

  leadsOrdenados.forEach((item, indice) => {
    const posicao = indice + 1;

    const linha = criarLinhaLeadDashboard(item.lead, posicao);

    corpoTabelaLeads.appendChild(linha);
  });

  mensagemSemResultados.hidden = leadsOrdenados.length > 0;
}

//filtrar leads

function filtrarLeadsDashboard() {
  const pesquisa = normalizarTexto(campoPesquisa?.value || "");

  const statusSelecionado = normalizarTexto(filtroStatus?.value || "");

  const prioridadeSelecionada = normalizarTexto(filtroPrioridade?.value || "");

  const responsavelSelecionado = normalizarTexto(
    filtroResponsavel?.value || "",
  );

  const leadsFiltrados = leadsDashboard.filter((lead) => {
    const empresa = normalizarTexto(obterValorLead(lead, "empresa"));

    const contato = normalizarTexto(
      obterValorLead(lead, "nome", "nome_completo", "contato"),
    );

    const status = normalizarTexto(
      formatarStatus(obterValorLead(lead, "status")),
    );

    const prioridade = normalizarTexto(obterValorLead(lead, "prioridade"));

    const responsavel = normalizarTexto(
      obterValorLead(lead, "responsavel", "responsavel_sdr"),
    );

    const correspondePesquisa =
      empresa.includes(pesquisa) || contato.includes(pesquisa);

    const correspondeStatus =
      !statusSelecionado ||
      status === statusSelecionado ||
      (statusSelecionado === "contato" && status === "em contato") ||
      (statusSelecionado === "qualificacao" && status === "em qualificacao");

    const correspondePrioridade =
      !prioridadeSelecionada ||
      prioridadeSelecionada === "todas" ||
      prioridade === prioridadeSelecionada;

    const correspondeResponsavel =
      !responsavelSelecionado || responsavel === responsavelSelecionado;

    return (
      correspondePesquisa &&
      correspondeStatus &&
      correspondePrioridade &&
      correspondeResponsavel
    );
  });

  renderizarTabelaDashboard(leadsFiltrados);
}

//configurar eventos

function configurarFiltrosDashboard() {
  campoPesquisa?.addEventListener("input", filtrarLeadsDashboard);

  filtroStatus?.addEventListener("change", filtrarLeadsDashboard);

  filtroPrioridade?.addEventListener("change", filtrarLeadsDashboard);

  filtroResponsavel?.addEventListener("change", filtrarLeadsDashboard);
}

async function carregarDashboard() {
  mensagemCarregamento.hidden = false;
  mensagemErro.hidden = true;
  mensagemSemResultados.hidden = true;

  corpoTabelaLeads.innerHTML = "";

  try {
    const resposta = await buscarTodosOsLeads();

    if (!Array.isArray(resposta)) {
      throw new Error("A resposta do serviço de leads é inválida.");
    }

    leadsDashboard = resposta;

    atualizarIndicadoresDashboard(leadsDashboard);

    preencherFiltroResponsaveis(leadsDashboard);

    filtrarLeadsDashboard();
  } catch (erro) {
    console.error("Erro ao carregar o dashboard:", erro);

    leadsDashboard = [];

    zerarIndicadoresDashboard();

    mensagemErro.hidden = false;
  } finally {
    mensagemCarregamento.hidden = true;
  }
}

function iniciarDashboard() {
  configurarFiltrosDashboard();

  carregarDashboard();
}

document.addEventListener("DOMContentLoaded", iniciarDashboard);