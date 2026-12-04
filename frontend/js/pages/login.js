document.addEventListener("DOMContentLoaded", () => {
  const formulario = document.getElementById("formularioLogin");
  const campoEmail = document.getElementById("emailLogin");
  const campoSenha = document.getElementById("senhaLogin");
  const botaoMostrarSenha = document.getElementById("botaoMostrarSenha");
  const botaoEntrar = document.getElementById("botaoEntrar");
  const mensagemErro = document.getElementById("mensagemErro");
  const mensagemSucesso = document.getElementById("mensagemSucesso");

  if (botaoMostrarSenha && campoSenha) {
    botaoMostrarSenha.addEventListener("click", () => {
      const exibindo = campoSenha.type === "text";
      campoSenha.type = exibindo ? "password" : "text";
      botaoMostrarSenha.textContent = exibindo ? "Mostrar" : "Ocultar";
      botaoMostrarSenha.setAttribute("aria-pressed", String(!exibindo));
    });
  }

  if (!formulario) return;

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (mensagemErro) {
      mensagemErro.textContent = "";
      mensagemErro.hidden = true;
    }
    if (mensagemSucesso) {
      mensagemSucesso.textContent = "";
      mensagemSucesso.hidden = true;
    }

    const email = campoEmail?.value.trim() || "";
    const senha = campoSenha?.value || "";

    if (!email || !senha) {
      if (mensagemErro) {
        mensagemErro.textContent = "Preencha o e-mail e a senha.";
        mensagemErro.hidden = false;
      }
      return;
    }

    if (botaoEntrar) {
      botaoEntrar.disabled = true;
      botaoEntrar.textContent = "Entrando...";
    }

    try {
      await realizarLogin(email, senha);

      if (mensagemSucesso) {
        mensagemSucesso.textContent = "Login realizado! Redirecionando...";
        mensagemSucesso.hidden = false;
      }

      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 600);
    } catch (erro) {
      if (mensagemErro) {
        mensagemErro.textContent = erro.message || "Falha ao entrar.";
        mensagemErro.hidden = false;
      }
      if (botaoEntrar) {
        botaoEntrar.disabled = false;
        botaoEntrar.textContent = "Entrar";
      }
    }
  });
});