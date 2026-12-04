//gerenciamentos dos leads

const API_BASE_URL = "http://localhost:3000/api";
const CHAVE_HISTORICO_LOCAL = "leadflow_historico_contatos";

//detalhes de contato com o lead

function obterHistoricoLocal(leadId) {
  try {
    const mapa = JSON.parse(localStorage.getItem(CHAVE_HISTORICO_LOCAL) || "{}");
    return Array.isArray(mapa[leadId]) ? mapa[leadId] : [];
  } catch {
    return [];
  }
}

function salvarTentativaLocal(leadId, tentativa) {
  try {
    const mapa = JSON.parse(localStorage.getItem(CHAVE_HISTORICO_LOCAL) || "{}");
    if (!Array.isArray(mapa[leadId])) {
      mapa[leadId] = [];
    }
    mapa[leadId].push(tentativa);
    localStorage.setItem(CHAVE_HISTORICO_LOCAL, JSON.stringify(mapa));
  } catch {
    // ignora a falha
  }
}

// converter os arquivos do prisma pro front

function formatarPrioridadeBanco(prioridade) {
  if (!prioridade) return "Média";
  if (prioridade === "Media") return "Média";
  return prioridade;
}

function adaptarLeadParaFrontend(leadBanco) {
  if (!leadBanco) return null;

  const analise =
    Array.isArray(leadBanco.analises) && leadBanco.analises.length > 0
      ? leadBanco.analises[leadBanco.analises.length - 1]
      : null;

  const historicoSalvo = obterHistoricoLocal(leadBanco.id);

  return {
    id: leadBanco.id,
    nome: leadBanco.nomePessoa || "",
    empresa: leadBanco.nomeEmpresa || "",
    email: leadBanco.email || "",
    telefone: leadBanco.whatsapp || "",
    segmento: leadBanco.nicho || "Não identificado",
    prioridade: formatarPrioridadeBanco(analise?.prioridade),
    justificativa:
      analise?.justificativa || "Aguardando classificação da IA.",
    abordagem:
      analise?.abordagem || "Aguardando sugestão de abordagem.",
    status: leadBanco.situacao || "Novo",
    responsavel:
      leadBanco.responsavel?.nome || leadBanco.responsavelSdr || "",
    origem: leadBanco.origem === "SDR" ? "SDR" : "Site",
    descricao: leadBanco.descricao || "",
    observacoes: leadBanco.descricao || "",
    dataCadastro: leadBanco.criadoEm,
    dataAtualizacao: leadBanco.atualizadoEm,
    historicoContatos: historicoSalvo,
  };
}

async function requisitarAPI(caminho, opcoes = {}) {
  const resposta = await fetch(`${API_BASE_URL}${caminho}`, {
    headers: {
      "Content-Type": "application/json",
      ...(opcoes.headers || {}),
    },
    ...opcoes,
  });

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    throw new Error(dados.erro || `Erro HTTP ${resposta.status}`);
  }

  return dados;
}

//buscar todos os leads

async function buscarTodosOsLeads() {
  const lista = await requisitarAPI("/leads");
  return Array.isArray(lista) ? lista.map(adaptarLeadParaFrontend) : [];
}

async function buscarLeads() {
  return await buscarTodosOsLeads();
}

//buscar lead pelo ID

async function buscarLeadPorId(id) {
  const lead = await requisitarAPI(`/leads/${encodeURIComponent(id)}`);
  return adaptarLeadParaFrontend(lead);
}

//cadastrar um novo lead

async function cadastrarLead(dados) {
  const descricaoCompleta = dados.observacoes
    ? `${dados.descricao}\nObservações: ${dados.observacoes}`
    : dados.descricao;

  const payloadWebhook = {
    nome_completo: dados.nome,
    empresa: dados.empresa,
    email: dados.email,
    whatsapp: String(dados.telefone || "").replace(/\D/g, ""),
    descricao: descricaoCompleta,
    solucao_interesse: dados.segmento || "Automação",
    segmento: dados.segmento,
    origem: dados.origem,
    responsavel: dados.responsavel,
  };

  const resposta = await requisitarAPI("/webhooks/leads", {
    method: "POST",
    body: JSON.stringify(payloadWebhook),
  });

  return adaptarLeadParaFrontend(resposta.lead);
}

//editar um lead

async function editarLead(id, dados) {
  const resposta = await requisitarAPI(`/leads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(dados),
  });

  return adaptarLeadParaFrontend(resposta.lead);
}

//atualizar status de um lead

async function atualizarStatusLead(id, novoStatus) {
  const resposta = await requisitarAPI(`/leads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status: novoStatus }),
  });

  return adaptarLeadParaFrontend(resposta.lead);
}

//atualizar responsável pelo lead

async function atualizarResponsavelLead(id, novoResponsavel) {
  const resposta = await requisitarAPI(`/leads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ responsavel: novoResponsavel }),
  });

  return adaptarLeadParaFrontend(resposta.lead);
}

// registrar tentativa de contato


async function registrarTentativaContato(id, dados) {
  if (!dados?.canal || !dados?.resultado) {
    throw new Error("Informe o canal e o resultado da tentativa de contato.");
  }

  const tentativa = await requisitarAPI(
    `/leads/${encodeURIComponent(id)}/contatos`,
    {
      method: "POST",
      body: JSON.stringify(dados),
    }
  );

  salvarTentativaLocal(id, tentativa);
  return tentativa;
}

//excluir um lead

async function excluirLead(id) {
  if (!id) {
    throw new Error("Identificador do lead não informado.");
  }

  let emailUsuario = "";
  for (let i = 0; i < localStorage.length; i += 1) {
    const chave = localStorage.key(i);
    try {
      const valor = JSON.parse(localStorage.getItem(chave));
      if (valor && typeof valor === "object" && valor.email) {
        emailUsuario = valor.email;
        break;
      }
    } catch (_) {}
  }

  const resposta = await fetch(
    `http://localhost:3000/api/leads/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "x-usuario-email": emailUsuario,
      },
    },
  );

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    throw new Error(dados.erro || "Não foi possível excluir o lead.");
  }

  return dados;
}