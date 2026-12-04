
## Visão Geral

O **LeadFlow** centraliza a entrada de oportunidades comerciais (via formulário interno ou webhook) e executa automaticamente um fluxo de triagem antes mesmo do primeiro contato do SDR:

1. **Captura e Validação:** Recebe os dados do lead e valida campos obrigatórios conforme a origem (`Site`, `SDR`, entre outras).
2. **Enriquecimento por Web Scraping:** Extrai o domínio do e-mail corporativo informado, consulta o site da empresa e identifica automaticamente o segmento/nicho de atuação.
3. **Qualificação com IA (Gemini):** Analisa o perfil da empresa, o nicho e a necessidade descrita pelo cliente para definir a **prioridade** (`Alta`, `Média` ou `Baixa`), gerar uma **justificativa técnica** e escrever uma **sugestão de abordagem inicial (pitch)**.
4. **Gestão e Acompanhamento (CRM):** Organiza os leads em um dashboard ranqueado por prioridade, permitindo filtrar oportunidades, atribuir responsáveis, atualizar status e registrar o histórico de tentativas de contato.

---

## Tecnologias Utilizadas

* **Backend:** Node.js, Express
* **Banco de Dados e ORM:** MySQL, Prisma 
* **Inteligência Artificial:** Google Gemini API (`@google/generative-ai`)
* **Enriquecimento de Dados:** Módulo próprio de Web Scraping baseado em domínio corporativo
* **Frontend:** HTML5, CSS3, JavaScript (Vanilla JS modularizado)

---

## Arquitetura e Estrutura de Pastas

```text
leadflow-prisma/
├── prisma/
│   └── schema.prisma            # Modelagem das tabelas (sdr, leads, ia, operacao)
├── webscraping/                 # Módulos de extração e análise de domínio corporativo
├── frontend/
│   ├── assets/                  # Logotipos e recursos visuais
│   ├── css/
│   │   ├── global.css
│   │   ├── layout.css
│   │   ├── components.css
│   │   └── pages/               # Estilos específicos de login, dashboard, formulário e detalhes
│   ├── js/
│   │   ├── components/
│   │   │   └── sidebar.js       # Controle do menu lateral responsivo
│   │   ├── pages/
│   │   │   ├── login.js         # Lógica da tela de autenticação
│   │   │   ├── dashboard.js     # Indicadores, filtros e ranking de leads
│   │   │   ├── leads_form.js    # Cadastro e edição de leads
│   │   │   └── lead_details.js  # Visualização, status, histórico e exclusão
│   │   └── services/
│   │       ├── api.js           # Configuração base das requisições HTTP
│   │       ├── auth.js          # Sessão do usuário, controle de acesso e cabeçalho
│   │       └── leads2.js        # Integração CRUD entre frontend e API REST
│   └── pages/
│       ├── login.html           # Tela de acesso ao sistema
│       ├── dashboard.html       # Painel principal e fila priorizada
│       ├── leads_form.html      # Formulário de cadastro e edição
│       └── lead_details.html    # Diagnóstico da IA e registro de contatos
├── servidor.js                  # Servidor Express, rotas da API e arquivos estáticos
├── servico_ia.js                # Integração e prompt engineering com a API do Gemini
├── validador_lead.js            # Regras de validação dos payloads de entrada
├── package.json
└── .env                         # Variáveis de ambiente (não versionado)
```

---

## Modelagem do Banco de Dados

O banco relacional MySQL é gerenciado via Prisma e dividido em quatro entidades principais:

* **`sdr`:** Armazena os usuários do sistema (`email`, `nome`, `senha_hash` e `cargo`), diferenciando perfis operacionais (`SDR`) de perfis administrativos (`Administrador`).
* **`leads`:** Guarda os dados cadastrais do cliente (`nome_pessoa`, `nome_empresa`, `email`, `whatsapp`, `nicho`, `descricao`, `origem`, `situacao`) e o vínculo com o SDR responsável.
* **`ia`:** Armazena o diagnóstico gerado pelo Gemini vinculado ao `lead_id` (`prioridade`, `justificativa`, `abordagem` e `status_ia`).
* **`operacao`:** Registra o acompanhamento comercial (`sdr_email` + `lead_id`), contabilizando `tentativas_contato`, `ultimo_contato` e `proximo_contato`.

---

## Funcionalidades Principais

* **Autenticação e Controle de Permissões:** Login validado no banco de dados com restrição de ações críticas (apenas usuários com cargo `Administrador` visualizam e executam a exclusão de leads, validada tanto no frontend quanto na API).
* **Dashboard Inteligente:**
  * Cards de métricas em tempo real (*Total de leads*, *Novos leads*, *Alta prioridade* e *Em acompanhamento*).
  * Ordenação automática da tabela pela prioridade definida pela IA.
  * Busca textual e filtros combinados por status, prioridade e SDR responsável.
* **Detalhes do Lead e Histórico:**
  * Exibição completa da justificativa e do pitch sugerido pela IA.
  * Atualização rápida de status (`Novo`, `Em contato`, `Em qualificação`, `Convertido`, `Perdido`).
  * Registro cronológico de tentativas de contato (WhatsApp, E-mail, Ligação) com resultado e observações.

---

## Endpoints da API

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `POST` | `/api/login` | Autentica o usuário na tabela `sdr` e retorna seus dados e cargo. |
| `GET` | `/api/leads` | Lista todos os leads com suas análises da IA, responsáveis e operações. |
| `GET` | `/api/leads/:id` | Retorna os detalhes completos e o histórico de um lead específico. |
| `POST` | `/api/webhooks/leads` | Cadastra um novo lead, executa o web scraping e gera a análise via Gemini. |
| `PATCH` | `/api/leads/:id` | Atualiza dados cadastrais ou o status de acompanhamento de um lead. |
| `POST` | `/api/leads/:id/contatos` | Registra uma nova tentativa de contato na tabela `operacao`. |
| `DELETE` | `/api/leads/:id` | Exclui o lead e seus vínculos (restrito a usuários `Administrador`). |

---

## Como Executar o Projeto Localmente

### 1. Pré-requisitos
* **Node.js** 
* **MySQL** localmente
* Chave da API do **Google Gemini**, que deixei disponivel aí em cima 

### 2. Instalação
Clone o repositório e instale as dependências na raiz do projeto:

```bash
git clone este repositório
cd leadflow-prisma
npm install
```

### 3. Configuração das Variáveis de Ambiente
Crie um arquivo `.env` na raiz do projeto com as credenciais do seu banco MySQL e da API do Gemini:

```env
DATABASE_URL="por segurança, off do repositorio"
GEMINI_API_KEY="por segurança, off do repositorio"
PORT=3000
```

### 4. Sincronização do Banco de Dados
Gere o cliente do Prisma e crie as tabelas no MySQL:

```bash
npx prisma generate
npx prisma db push
```

### 5. Criação de Usuário Inicial (Administrador)
Execute o comando abaixo no terminal para cadastrar um usuário administrador de acesso:

```bash
node -e "require('dotenv').config(); const { PrismaClient } = require('@prisma/client'); const p = new PrismaClient(); p.sdr.upsert({ where: { email: 'admin@focusconsultoria.com' }, update: { nome: 'Administrador', senhaHash: '123456', cargo: 'Administrador' }, create: { email: 'admin@focusconsultoria.com', nome: 'Administrador', senhaHash: '123456', cargo: 'Administrador' } }).then(u => { console.log('Usuario criado:', u); return p.$disconnect(); });"
```

### 6. Inicialização do Servidor
Inicie a aplicação Node.js:

```bash
node servidor.js
```

Acesse a interface no navegador em:
`http://localhost:3000/pages/login.html` ou clica nos arquivos .html que têm na pasta
