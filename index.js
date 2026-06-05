
require("dotenv").config();

const {
  Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder
} = require("discord.js");

const express = require("express");
const XLSX = require("xlsx");
const path = require("path");
const { db, getConfig, setConfig } = require("./database");

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const ACOES = ["AMUMU", "Planet", "Lojinha", "Nióbio", "BC", "JOJO", "Navio", "Observatório", "FLEECA", "Banco Paleto"];

function formatMoney(value) { return Number(value || 0).toLocaleString("pt-BR"); }
function runQuery(sql, params = []) { return new Promise((resolve, reject) => db.run(sql, params, function(err){ err ? reject(err) : resolve(this); })); }
function getQuery(sql, params = []) { return new Promise((resolve, reject) => db.get(sql, params, (err, row) => err ? reject(err) : resolve(row))); }
function allQuery(sql, params = []) { return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows))); }

async function userCanRegister(interaction) {
  const roleId = process.env.ADMIN_ROLE_ID || await getConfig("admin_role_id");
  if (!roleId) return true;
  return interaction.member?.roles?.cache?.has(roleId);
}

async function sendLog(guild, embed) {
  const logId = process.env.LOG_CHANNEL_ID || await getConfig("log_channel_id");
  if (!logId) return;
  const channel = await guild.channels.fetch(logId).catch(() => null);
  if (channel) channel.send({ embeds: [embed] }).catch(() => null);
}

function actionEmbed(data, id) {
  return new EmbedBuilder()
    .setTitle(`Ação registrada: ${data.nome}`)
    .setColor(data.resultado === "Ganhou" ? 0x2ecc71 : 0xe74c3c)
    .addFields(
      { name: "ID", value: String(id || data.id), inline: true },
      { name: "Responsável", value: data.responsavel, inline: true },
      { name: "Data", value: data.data_acao || data.dataAcao, inline: true },
      { name: "Resultado", value: data.resultado, inline: true },
      { name: "Dinheiro", value: `$ ${formatMoney(data.dinheiro)}`, inline: true },
      { name: "Escalados", value: data.escalados || "Não informado" }
    )
    .setTimestamp();
}

async function saveAction(data) {
  const result = await runQuery(
    `INSERT INTO acoes (nome, responsavel, responsavel_id, data_acao, escalados, resultado, dinheiro, criado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.nome, data.responsavel, data.responsavelId, data.dataAcao, data.escalados, data.resultado, data.dinheiro, new Date().toISOString()]
  );
  return result.lastID;
}

client.once("clientReady", () => {
  console.log(`Bot online como ${client.user.tag}`);
  startDashboard();
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isButton() && interaction.customId.startsWith("acao_btn_")) {
      if (!(await userCanRegister(interaction))) return interaction.reply({ content: "Você não tem permissão para registrar ações.", ephemeral: true });
      const nomeAcao = interaction.customId.replace("acao_btn_", "");

      const modal = new ModalBuilder().setCustomId(`acao_modal_${nomeAcao}`).setTitle(`Registrar: ${nomeAcao}`);
      const fields = [
        ["responsavel", "Responsável pela ação", TextInputStyle.Short, "Ex: João"],
        ["data", "Data da ação", TextInputStyle.Short, "Ex: 05/06/2026"],
        ["escalados", "Escalados", TextInputStyle.Paragraph, "Ex: João, Maria, Pedro"],
        ["resultado", "Resultado: Ganhou ou Perdeu", TextInputStyle.Short, "Ganhou"],
        ["dinheiro", "Dinheiro conseguido", TextInputStyle.Short, "150000"]
      ];
      modal.addComponents(...fields.map(([id,label,style,placeholder]) =>
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setPlaceholder(placeholder).setRequired(true))
      ));
      return interaction.showModal(modal);
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith("acao_modal_")) {
      const nome = interaction.customId.replace("acao_modal_", "");
      const responsavel = interaction.fields.getTextInputValue("responsavel");
      const dataAcao = interaction.fields.getTextInputValue("data");
      const escalados = interaction.fields.getTextInputValue("escalados");
      const resultadoInput = interaction.fields.getTextInputValue("resultado").toLowerCase();
      const resultado = resultadoInput.includes("ganh") ? "Ganhou" : "Perdeu";
      const dinheiro = parseInt(interaction.fields.getTextInputValue("dinheiro").replace(/\D/g, ""), 10) || 0;

      const id = await saveAction({ nome, responsavel, responsavelId: interaction.user.id, dataAcao, escalados, resultado, dinheiro });
      const embed = actionEmbed({ nome, responsavel, dataAcao, escalados, resultado, dinheiro }, id);
      await interaction.reply({ embeds: [embed] });
      await sendLog(interaction.guild, embed);
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === "registrar_acao") {
      if (!(await userCanRegister(interaction))) return interaction.reply({ content: "Você não tem permissão para registrar ações.", ephemeral: true });
      const data = {
        nome: interaction.options.getString("acao"),
        responsavel: interaction.options.getString("responsavel"),
        responsavelId: interaction.user.id,
        dataAcao: interaction.options.getString("data"),
        escalados: interaction.options.getString("escalados"),
        resultado: interaction.options.getString("resultado"),
        dinheiro: interaction.options.getInteger("dinheiro")
      };
      const id = await saveAction(data);
      const embed = actionEmbed(data, id);
      await interaction.reply({ embeds: [embed] });
      await sendLog(interaction.guild, embed);
    }

    if (interaction.commandName === "painel_acoes") {
      const rows = [];
      for (let i = 0; i < ACOES.length; i += 5) {
        const row = new ActionRowBuilder();
        ACOES.slice(i, i + 5).forEach(acao => row.addComponents(new ButtonBuilder().setCustomId(`acao_btn_${acao}`).setLabel(acao).setStyle(ButtonStyle.Primary)));
        rows.push(row);
      }
      const embed = new EmbedBuilder().setTitle("Painel de Ações").setDescription("Clique em uma ação para registrar.").setColor(0x3498db);
      await interaction.reply({ embeds: [embed], components: rows });
    }

    if (interaction.commandName === "listar_acoes") {
      const rows = await allQuery("SELECT * FROM acoes ORDER BY id DESC LIMIT 10");
      if (!rows.length) return interaction.reply("Nenhuma ação registrada ainda.");
      const desc = rows.map(r => `**#${r.id} | ${r.nome}**\nResponsável: ${r.responsavel}\nData: ${r.data_acao} | ${r.resultado} | $ ${formatMoney(r.dinheiro)}`).join("\n\n");
      await interaction.reply({ embeds: [new EmbedBuilder().setTitle("Últimas ações").setDescription(desc).setColor(0x3498db)] });
    }

    if (interaction.commandName === "ver_acao") {
      const row = await getQuery("SELECT * FROM acoes WHERE id = ?", [interaction.options.getInteger("id")]);
      if (!row) return interaction.reply({ content: "Ação não encontrada.", ephemeral: true });
      await interaction.reply({ embeds: [actionEmbed(row)] });
    }

    if (interaction.commandName === "resumo_acoes") {
      const r = await getQuery(`SELECT COUNT(*) total, SUM(CASE WHEN resultado='Ganhou' THEN 1 ELSE 0 END) ganhou, SUM(CASE WHEN resultado='Perdeu' THEN 1 ELSE 0 END) perdeu, SUM(dinheiro) dinheiro_total FROM acoes`);
      await interaction.reply({ embeds: [new EmbedBuilder().setTitle("Resumo das ações").setColor(0xf1c40f).addFields(
        { name: "Total", value: String(r.total || 0), inline: true },
        { name: "Ganhou", value: String(r.ganhou || 0), inline: true },
        { name: "Perdeu", value: String(r.perdeu || 0), inline: true },
        { name: "Dinheiro total", value: `$ ${formatMoney(r.dinheiro_total || 0)}`, inline: true }
      )] });
    }

    if (interaction.commandName === "ranking") {
      const rows = await allQuery("SELECT responsavel, COUNT(*) total_acoes, SUM(dinheiro) dinheiro_total FROM acoes GROUP BY responsavel ORDER BY dinheiro_total DESC LIMIT 10");
      if (!rows.length) return interaction.reply("Nenhuma ação registrada ainda.");
      const desc = rows.map((r,i) => `**${i+1}. ${r.responsavel}** — $ ${formatMoney(r.dinheiro_total)} em ${r.total_acoes} ações`).join("\n");
      await interaction.reply({ embeds: [new EmbedBuilder().setTitle("Ranking").setDescription(desc).setColor(0x9b59b6)] });
    }

    if (interaction.commandName === "estatisticas") {
      const acao = interaction.options.getString("acao");
      const rows = acao
        ? await allQuery("SELECT nome, COUNT(*) total, SUM(CASE WHEN resultado='Ganhou' THEN 1 ELSE 0 END) ganhou, SUM(CASE WHEN resultado='Perdeu' THEN 1 ELSE 0 END) perdeu, SUM(dinheiro) dinheiro_total FROM acoes WHERE nome=? GROUP BY nome", [acao])
        : await allQuery("SELECT nome, COUNT(*) total, SUM(CASE WHEN resultado='Ganhou' THEN 1 ELSE 0 END) ganhou, SUM(CASE WHEN resultado='Perdeu' THEN 1 ELSE 0 END) perdeu, SUM(dinheiro) dinheiro_total FROM acoes GROUP BY nome ORDER BY dinheiro_total DESC");
      if (!rows.length) return interaction.reply("Sem estatísticas ainda.");
      const desc = rows.map(r => `**${r.nome}**\nTotal: ${r.total} | Ganhou: ${r.ganhou || 0} | Perdeu: ${r.perdeu || 0} | Dinheiro: $ ${formatMoney(r.dinheiro_total || 0)}`).join("\n\n");
      await interaction.reply({ embeds: [new EmbedBuilder().setTitle("Estatísticas").setDescription(desc).setColor(0x1abc9c)] });
    }

    if (interaction.commandName === "exportar_excel") {
      const rows = await allQuery("SELECT * FROM acoes ORDER BY id DESC");
      if (!rows.length) return interaction.reply({ content: "Nada para exportar.", ephemeral: true });
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, "Acoes");
      const filePath = path.join(__dirname, "acoes_exportadas.xlsx");
      XLSX.writeFile(wb, filePath);
      await interaction.reply({ content: "Arquivo Excel gerado:", files: [new AttachmentBuilder(filePath)] });
    }

    if (interaction.commandName === "config_logs") {
      const canal = interaction.options.getChannel("canal");
      await setConfig("log_channel_id", canal.id);
      await interaction.reply({ content: `Canal de logs configurado para ${canal}.`, ephemeral: true });
    }

    if (interaction.commandName === "config_cargo") {
      const cargo = interaction.options.getRole("cargo");
      await setConfig("admin_role_id", cargo.id);
      await interaction.reply({ content: `Cargo autorizado configurado para ${cargo}.`, ephemeral: true });
    }
  } catch (err) {
    console.error(err);
    const msg = { content: "Ocorreu um erro ao executar o comando.", ephemeral: true };
    if (interaction.replied || interaction.deferred) await interaction.followUp(msg);
    else await interaction.reply(msg);
  }
});

function startDashboard() {
  const app = express();
  const port = process.env.PORT || 3000;

  app.get("/", async (req, res) => {
    const resumo = await getQuery("SELECT COUNT(*) total, SUM(CASE WHEN resultado='Ganhou' THEN 1 ELSE 0 END) ganhou, SUM(CASE WHEN resultado='Perdeu' THEN 1 ELSE 0 END) perdeu, SUM(dinheiro) dinheiro_total FROM acoes");
    const ultimas = await allQuery("SELECT * FROM acoes ORDER BY id DESC LIMIT 20");
    const estatisticas = await allQuery("SELECT nome, COUNT(*) total, SUM(dinheiro) dinheiro_total FROM acoes GROUP BY nome ORDER BY dinheiro_total DESC");

    res.send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Dashboard de Ações</title>
    <style>body{font-family:Arial;background:#111;color:#eee;padding:30px}.cards{display:flex;gap:15px;flex-wrap:wrap}.card{background:#1e1e1e;padding:20px;border-radius:10px;min-width:160px}table{width:100%;border-collapse:collapse;margin-top:20px;background:#1e1e1e}th,td{padding:10px;border-bottom:1px solid #333;text-align:left}</style></head><body>
    <h1>Dashboard de Ações</h1><div class="cards">
    <div class="card"><b>Total</b><br>${resumo.total || 0}</div>
    <div class="card"><b>Ganhou</b><br>${resumo.ganhou || 0}</div>
    <div class="card"><b>Perdeu</b><br>${resumo.perdeu || 0}</div>
    <div class="card"><b>Dinheiro total</b><br>$ ${formatMoney(resumo.dinheiro_total || 0)}</div></div>
    <h2>Estatísticas por ação</h2><table><tr><th>Ação</th><th>Total</th><th>Dinheiro</th></tr>${estatisticas.map(e => `<tr><td>${e.nome}</td><td>${e.total}</td><td>$ ${formatMoney(e.dinheiro_total || 0)}</td></tr>`).join("")}</table>
    <h2>Últimas ações</h2><table><tr><th>ID</th><th>Ação</th><th>Responsável</th><th>Data</th><th>Resultado</th><th>Dinheiro</th></tr>${ultimas.map(a => `<tr><td>${a.id}</td><td>${a.nome}</td><td>${a.responsavel}</td><td>${a.data_acao}</td><td>${a.resultado}</td><td>$ ${formatMoney(a.dinheiro)}</td></tr>`).join("")}</table>
    </body></html>`);
  });

  app.listen(port, () => console.log(`Dashboard aberto em http://localhost:${port}`));
}

client.login(process.env.DISCORD_TOKEN);
