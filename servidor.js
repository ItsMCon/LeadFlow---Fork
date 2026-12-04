require("dotenv").config();
const express = require("express");
const { PrismaClient } = require("@prisma/client");
const { randomUUID } = require("crypto");
const { validarLead } = require("./validador_lead");
const {
  prepararDadosParaIA,
  salvarAnaliseIA,
  registrarErroIA,
} = require("./servico_ia");
const { executarScraping } = require("./webscraping/dist/scraper");
const { gerarRanking } = require("./ai-service/src/ranking");

const path = require("path");
const app = express();
const prisma = new PrismaClient();
app.use(express.json());

const cors = require("cors");
app.use(cors());
app.use(express.static(path.join(__dirname, "frontend")));

app.get("/", (req, res) => {
  res.redirect("/pages/dashboard.html");
});

// Garante um e-mail válido na tabela Sdr para evitar erro de chave estrangeira
async function resolverSdrEmail(valor) {
  if (!valor || !String(valor).trim()) return null;
  const texto = String(valor).trim();

  const existente = await prisma.sdr.findFirst({
    where: {
      OR: [{ email: texto }, { nome: texto }],
    },
  });

  if (existente) return existente.email;

  const emailGerado = texto.includes("@")
    ? texto
    : `${texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ".")}@leadflow.local`;

  const criado = await prisma.sdr.upsert({
    where: { email: emailGerado },
    update: {},
    create: {
      email: emailGerado,
      nome: texto,
      cargo: "SDR",
    },
  });

  return criado.email;
}

const DOMINIOS_PESSOAIS = new Set([
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "live.com",
  "bol.com.br",
  "uol.com.br",
]);

async function tentarScrapingPorEmail(email) {
  const dominio = email?.split("@")[1]?.trim().toLowerCase();
  if (!dominio || DOMINIOS_PESSOAIS.has(dominio)) {
    return null;
  }

  // Tenta primeiro sem www e, se redirecionar/falhar, tenta com www
  const urlsTentativa = dominio.startsWith("www.")
    ? [`https://${dominio}`]
    : [`https://${dominio}`, `https://www.${dominio}`];

  for (const url of urlsTentativa) {
    try {
      const resultado = await executarScraping(url);
      if (resultado) return resultado;
    } catch (err) {
      // Ignora falha individual e tenta a próxima variação ou segue sem scraping
    }
  }

  return null;
}

// Rota de entrada de leads do site - definido pelo contrato
app.post("/api/webhooks/leads", async (req, res) => {
  try {
    if (!req.is("application/json")) {
      return res.status(415).json({
        erro: "Content-Type inválido. Utilize application/json.",
      });
    }

    const {
      nome_completo,
      empresa,
      email,
      whatsapp,
      descricao,
      solucao_interesse,
    } = req.body;

    if (!email?.trim() || !whatsapp?.trim()) {
      return res.status(400).json({
        erro: "Os campos email e whatsapp são obrigatórios no contrato do webhook.",
      });
    }

    const dadosRecebidos = {
      nomePessoa: nome_completo,
      nomeEmpresa: empresa,
      email,
      whatsapp,
      descricao,
      solucaoInteresse: solucao_interesse,
      nicho: null,
      origem: "SITE",
      situacao: "Novo",
      responsavelSdr: null,
      cadastradoPor: null,
    };

    const leadValidado = validarLead(dadosRecebidos);

    const condicoesBusca = [];
    if (leadValidado.email) condicoesBusca.push({ email: leadValidado.email });
    if (leadValidado.whatsapp) condicoesBusca.push({ whatsapp: leadValidado.whatsapp });

    const leadExistente = await prisma.lead.findFirst({
      where: { OR: condicoesBusca },
    });

    if (leadExistente) {
      return res.status(409).json({
        erro: "Lead já cadastrado com este e-mail ou WhatsApp.",
        lead: leadExistente,
      });
    }

    let leadAtualizado = await prisma.lead.create({
      data: {
        id: randomUUID(),
        ...leadValidado,
      },
    });

    const dadosScraping = await tentarScrapingPorEmail(leadAtualizado.email);

    if (
  dadosScraping &&
  dadosScraping.segmento &&
  dadosScraping.segmento !== "Não identificado"
) {
  leadAtualizado = await prisma.lead.update({
    where: { id: leadAtualizado.id },
    data: { nicho: dadosScraping.segmento },
  });
}
    try {
      const oportunidadeFiltrada = prepararDadosParaIA(
        leadAtualizado,
        dadosScraping
      );
      const respostaIA = await gerarRanking([oportunidadeFiltrada]);
      const itemRanking = Array.isArray(respostaIA)
        ? respostaIA[0]
        : respostaIA?.ranking?.[0];

      if (itemRanking && typeof itemRanking.pontuacao === "number") {
        await salvarAnaliseIA(prisma, leadAtualizado.id, itemRanking);
      } else {
        await registrarErroIA(prisma, leadAtualizado.id);
      }
    } catch (erroIA) {
      console.error("Falha ao processar lead na IA:", erroIA.message);
      await registrarErroIA(prisma, leadAtualizado.id);
    }


    // Aplica dados extras enviados pelo formulário (quando não sobrescritos pelo scraping)

    const extrasFormulario = {};
    if (!leadAtualizado.nicho && (req.body.segmento || req.body.nicho)) {
      extrasFormulario.nicho = req.body.segmento || req.body.nicho;
    }
    if (req.body.origem && String(req.body.origem).toUpperCase() === "SDR") {
      extrasFormulario.origem = "SDR";
    }
    if (req.body.responsavel || req.body.responsavelSdr) {
      extrasFormulario.responsavelSdr = await resolverSdrEmail(
        req.body.responsavel || req.body.responsavelSdr
      );
    }

    if (Object.keys(extrasFormulario).length > 0) {
      leadAtualizado = await prisma.lead.update({
        where: { id: leadAtualizado.id },
        data: extrasFormulario,
      });
    }

    const leadCompleto = await prisma.lead.findUnique({
      where: { id: leadAtualizado.id },
      include: { analises: true },
    });

    return res.status(201).json({
      mensagem: "Lead recebido e processado com sucesso!",
      lead: leadCompleto,
    });
  } catch (erro) {
    if (
      erro.message.includes("obrigatório") ||
      erro.message.includes("inválido") ||
      erro.message.includes("informe ao menos") ||
      erro.message.includes("origem SITE")
    ) {
      return res.status(400).json({ erro: erro.message });
    }

    console.error("Erro interno ao salvar lead:", erro);
    return res.status(500).json({ erro: "Erro interno no servidor." });
  }
});

// Listar todos os leads (usado pelo Dashboard)
app.get("/api/leads", async (req, res) => {
  try {
    const leads = await prisma.lead.findMany({
      orderBy: { criadoEm: "desc" },
      include: {
        analises: true,
        responsavel: true,
        operacoes: true,
      },
    });
    return res.json(leads);
  } catch (erro) {
    console.error("Erro ao listar leads:", erro);
    return res.status(500).json({ erro: "Erro interno ao listar leads." });
  }
});

// Buscar 1 lead específico (usado pelos Detalhes e Edição)
app.get("/api/leads/:id", async (req, res) => {
  try {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: {
        analises: true,
        responsavel: true,
        operacoes: true,
      },
    });

    if (!lead) {
      return res.status(404).json({ erro: "Lead não encontrado." });
    }

    return res.json(lead);
  } catch (erro) {
    console.error("Erro ao buscar lead:", erro);
    return res.status(500).json({ erro: "Erro interno ao buscar lead." });
  }
});

app.patch("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const leadExiste = await prisma.lead.findUnique({ where: { id } });

    if (!leadExiste) {
      return res.status(404).json({ erro: "Lead não encontrado." });
    }

    const dados = req.body;
    const dadosAtualizacao = {};

    if (dados.nome !== undefined || dados.nomePessoa !== undefined) {
      dadosAtualizacao.nomePessoa = dados.nome ?? dados.nomePessoa;
    }
    if (dados.empresa !== undefined || dados.nomeEmpresa !== undefined) {
      dadosAtualizacao.nomeEmpresa = dados.empresa ?? dados.nomeEmpresa;
    }
    if (dados.email !== undefined) {
      dadosAtualizacao.email = dados.email;
    }
    if (dados.telefone !== undefined || dados.whatsapp !== undefined) {
      dadosAtualizacao.whatsapp = String(dados.telefone ?? dados.whatsapp).replace(/\D/g, "");
    }
    if (dados.segmento !== undefined || dados.nicho !== undefined) {
      dadosAtualizacao.nicho = dados.segmento ?? dados.nicho;
    }
    if (dados.status !== undefined || dados.situacao !== undefined) {
      dadosAtualizacao.situacao = dados.status ?? dados.situacao;
    }
    if (dados.descricao !== undefined) {
      dadosAtualizacao.descricao = dados.descricao;
    }
    if (dados.solucaoInteresse !== undefined) {
      dadosAtualizacao.solucaoInteresse = dados.solucaoInteresse;
    }
    if (dados.origem !== undefined) {
      dadosAtualizacao.origem =
        String(dados.origem).toUpperCase() === "SDR" ? "SDR" : "SITE";
    }
    if (dados.responsavel !== undefined || dados.responsavelSdr !== undefined) {
      dadosAtualizacao.responsavelSdr = await resolverSdrEmail(
        dados.responsavel ?? dados.responsavelSdr
      );
    }

    const leadAtualizado = await prisma.lead.update({
      where: { id },
      data: dadosAtualizacao,
      include: {
        analises: true,
        responsavel: true,
        operacoes: true,
      },
    });

    return res.json({
      mensagem: "Lead atualizado com sucesso!",
      lead: leadAtualizado,
    });
  } catch (erro) {
    console.error("Erro ao atualizar lead:", erro);
    return res.status(500).json({ erro: "Erro interno ao atualizar lead." });
  }
});

app.post("/api/leads/:id/contatos", async (req, res) => {
  try {
    const { id } = req.params;
    const { canal, resultado, observacao, responsavel } = req.body;

    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) {
      return res.status(404).json({ erro: "Lead não encontrado." });
    }

    const sdrEmail =
      lead.responsavelSdr ||F|
      (await resolverSdrEmail(responsavel || "sdr@leadflow.local"));

    const operacao = await prisma.operacao.upsert({
      where: {
        sdrEmail_leadId: {
          sdrEmail,
          leadId: id,
        },
      },
      update: {
        tentativasContato: { increment: 1 },
        ultimoContato: new Date(),
      },
      create: {
        sdrEmail,
        leadId: id,
        tentativasContato: 1,
        ultimoContato: new Date(),
      },
    });

    await prisma.lead.update({
      where: { id },
      data: { atualizadoEm: new Date() },
    });

    return res.status(201).json({
      id: `${sdrEmail}-${id}-${operacao.tentativasContato}`,
      numero: operacao.tentativasContato,
      data: new Date().toISOString(),
      canal,
      resultado,
      observacao: observacao?.trim() || "",
      responsavel: responsavel || sdrEmail,
    });
  } catch (erro) {
    console.error("Erro ao registrar tentativa de contato:", erro);
    return res.status(500).json({ erro: "Erro interno ao registrar contato." });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, senha } = req.body;

    if (!email || !senha) {
      return res.status(400).json({ erro: "Informe e-mail e senha." });
    }

    const sdr = await prisma.sdr.findUnique({
      where: { email: String(email).trim().toLowerCase() },
    });

    if (!sdr || (sdr.senhaHash && sdr.senhaHash !== String(senha))) {
      return res.status(401).json({ erro: "E-mail ou senha inválidos." });
    }

    return res.json({
      mensagem: "Login realizado com sucesso!",
      usuario: {
        email: sdr.email,
        nome: sdr.nome,
        cargo: sdr.cargo || "SDR",
      },
    });
  } catch (erro) {
    console.error("Erro ao realizar login:", erro);
    return res.status(500).json({ erro: "Erro interno ao autenticar." });
  }
});

app.delete("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const emailSolicitante = req.headers["x-usuario-email"];

    if (!emailSolicitante) {
      return res.status(401).json({ erro: "Usuário não autenticado." });
    }

    const sdr = await prisma.sdr.findUnique({
      where: { email: String(emailSolicitante).trim().toLowerCase() },
    });

    const cargoNormalizado = String(sdr?.cargo || "").trim().toLowerCase();
    if (!sdr || (cargoNormalizado !== "administrador" && cargoNormalizado !== "admin")) {
      return res.status(403).json({
        erro: "Acesso negado. Apenas administradores podem excluir leads.",
      });
    }

    const leadExiste = await prisma.lead.findUnique({ where: { id } });
    if (!leadExiste) {
      return res.status(404).json({ erro: "Lead não encontrado." });
    }

    await prisma.$transaction([
      prisma.operacao.deleteMany({ where: { leadId: id } }),
      prisma.ia.deleteMany({ where: { leadId: id } }),
      prisma.lead.delete({ where: { id } }),
    ]);

    return res.json({ mensagem: "Lead excluído com sucesso!" });
  } catch (erro) {
    console.error("Erro ao excluir lead:", erro);
    return res.status(500).json({ erro: "Erro interno ao excluir lead." });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor do leadflow rodando em http://localhost:${PORT}`);
});