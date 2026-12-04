document.addEventListener("DOMContentLoaded", () => {
  const botaoMenu = document.getElementById("botaoMenu");
  const barraLateral = document.getElementById("barraLateral");

  if (!botaoMenu || !barraLateral) return;

  function alternarMenu(forcarEstado) {
    const abrir =
      typeof forcarEstado === "boolean"
        ? forcarEstado
        : !barraLateral.classList.contains("aberta");

    barraLateral.classList.toggle("aberta", abrir);
    barraLateral.classList.toggle("ativa", abrir);
    barraLateral.classList.toggle("open", abrir);
    botaoMenu.setAttribute("aria-expanded", String(abrir));

    if (abrir) {
      const estilo = window.getComputedStyle(barraLateral);
      if (estilo.display === "none") barraLateral.style.display = "flex";
      if (estilo.transform !== "none") barraLateral.style.transform = "translateX(0)";
    } else {
      barraLateral.style.display = "";
      barraLateral.style.transform = "";
    }
  }

  botaoMenu.addEventListener("click", (evento) => {
    evento.stopPropagation();
    alternarMenu();
  });

  document.addEventListener("click", (evento) => {
    if (
      barraLateral.classList.contains("aberta") &&
      !barraLateral.contains(evento.target) &&
      !botaoMenu.contains(evento.target)
    ) {
      alternarMenu(false);
    }
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && barraLateral.classList.contains("aberta")) {
      alternarMenu(false);
    }
  });
});