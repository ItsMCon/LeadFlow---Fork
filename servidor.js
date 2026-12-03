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

const app = express();
const cors = require("cors");
app.use(cors());
const prisma = new PrismaClient();

app.use(express.json());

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

app.get("/api/leads", async (req, res) => {
  try {
    const leads = await prisma.lead.findMany({
      orderBy: { criadoEm: "desc" },
      include: { analises: true },
    });
    return res.json(leads);
  } catch (erro) {
    console.error("Erro ao listar leads:", erro);
    return res.status(500).json({ erro: "Erro interno ao listar leads." });
  }
});

app.patch("/api/leads/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { situacao, responsavelSdr, nicho, nomeEmpresa, descricao } = req.body;

    const leadExiste = await prisma.lead.findUnique({ where: { id } });
    if (!leadExiste) {
      return res.status(404).json({ erro: "Lead não encontrado." });
    }

    const dadosAtualizacao = {};
    if (situacao !== undefined) dadosAtualizacao.situacao = situacao;
    if (responsavelSdr !== undefined) dadosAtualizacao.responsavelSdr = responsavelSdr;
    if (nicho !== undefined) dadosAtualizacao.nicho = nicho;
    if (nomeEmpresa !== undefined) dadosAtualizacao.nomeEmpresa = nomeEmpresa;
    if (descricao !== undefined) dadosAtualizacao.descricao = descricao;

    const leadAtualizado = await prisma.lead.update({
      where: { id },
      data: dadosAtualizacao,
      include: { analises: true },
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


const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor do leadflow rodando em http://localhost:${PORT}`);
});