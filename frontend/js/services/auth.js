const CHAVE_USUARIO_LOGADO = "leadflow_usuario";
const API_AUTH_URL = "http://localhost:3000/api";

function salvarUsuarioLogado(usuario) {
  localStorage.setItem(CHAVE_USUARIO_LOGADO, JSON.stringify(usuario));
}

function obterUsuarioLogado() {
  try {
    const dados = localStorage.getItem(CHAVE_USUARIO_LOGADO);
    return dados ? JSON.parse(dados) : null;
  } catch {
    return null;
  }
}

function encerrarSessao() {
  localStorage.removeItem(CHAVE_USUARIO_LOGADO);
  window.location.href = "login.html";
}

async function realizarLogin(email, senha) {
  const resposta = await fetch(`${API_AUTH_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, senha }),
  });

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    throw new Error(dados.erro || "Não foi possível realizar o login.");
  }

  salvarUsuarioLogado(dados.usuario);
  return dados.usuario;
}

function preencherDadosUsuarioInterface(usuario) {
  if (!usuario) return;

  const inicial = (usuario.nome || usuario.email || "U")
    .trim()
    .charAt(0)
    .toUpperCase();

  const nomeCabecalho = document.getElementById("nomeUsuarioCabecalho");
  const cargoCabecalho = document.getElementById("descricaoUsuarioCabecalho");
  const avatarCabecalho = document.getElementById("avatarUsuarioCabecalho");

  const nomeSidebar = document.getElementById("nomeUsuarioSidebar");
  const cargoSidebar = document.getElementById("tipoUsuarioSidebar");
  const avatarSidebar = document.getElementById("avatarUsuario");

  if (nomeCabecalho) nomeCabecalho.textContent = usuario.nome;
  if (cargoCabecalho) cargoCabecalho.textContent = usuario.cargo || "SDR";
  if (avatarCabecalho) avatarCabecalho.textContent = inicial;

  if (nomeSidebar) nomeSidebar.textContent = usuario.nome;
  if (cargoSidebar) cargoSidebar.textContent = usuario.cargo || "SDR";
  if (avatarSidebar) avatarSidebar.textContent = inicial;
}

document.addEventListener("DOMContentLoaded", () => {
  const naPaginaLogin = window.location.pathname.endsWith("login.html");
  const usuario = obterUsuarioLogado();

  if (!naPaginaLogin) {
    if (!usuario) {
      window.location.href = "login.html";
      return;
    }
    preencherDadosUsuarioInterface(usuario);
  }

  const botaoSair = document.getElementById("botaoSair");
  if (botaoSair) {
    botaoSair.addEventListener("click", encerrarSessao);
  }
});