
require("dotenv").config();

const { REST, Routes, SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");

const acoes = ["AMUMU", "Planet", "Lojinha", "Nióbio", "BC", "JOJO", "Navio", "Observatório", "FLEECA", "Banco Paleto"];
const actionChoices = acoes.map(nome => ({ name: nome, value: nome }));

const commands = [
  new SlashCommandBuilder()
    .setName("registrar_acao")
    .setDescription("Registra uma ação")
    .addStringOption(option => option.setName("acao").setDescription("Nome da ação").setRequired(true).addChoices(...actionChoices))
    .addStringOption(option => option.setName("responsavel").setDescription("Responsável pela ação").setRequired(true))
    .addStringOption(option => option.setName("data").setDescription("Data da ação. Ex: 05/06/2026").setRequired(true))
    .addStringOption(option => option.setName("escalados").setDescription("Pessoas escaladas").setRequired(true))
    .addStringOption(option => option.setName("resultado").setDescription("Resultado").setRequired(true).addChoices({ name: "Ganhou", value: "Ganhou" }, { name: "Perdeu", value: "Perdeu" }))
    .addIntegerOption(option => option.setName("dinheiro").setDescription("Quanto dinheiro conseguiu").setRequired(true)),

  new SlashCommandBuilder().setName("painel_acoes").setDescription("Cria painel com botões").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("listar_acoes").setDescription("Lista as últimas ações"),
  new SlashCommandBuilder().setName("ver_acao").setDescription("Mostra ação pelo ID").addIntegerOption(option => option.setName("id").setDescription("ID da ação").setRequired(true)),
  new SlashCommandBuilder().setName("resumo_acoes").setDescription("Resumo geral"),
  new SlashCommandBuilder().setName("ranking").setDescription("Ranking dos responsáveis"),
  new SlashCommandBuilder().setName("estatisticas").setDescription("Estatísticas por ação").addStringOption(option => option.setName("acao").setDescription("Filtrar por ação").setRequired(false).addChoices(...actionChoices)),
  new SlashCommandBuilder().setName("exportar_excel").setDescription("Exporta as ações para Excel").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("config_logs").setDescription("Define canal de logs").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(option => option.setName("canal").setDescription("Canal").setRequired(true)),
  new SlashCommandBuilder().setName("config_cargo").setDescription("Define cargo autorizado").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addRoleOption(option => option.setName("cargo").setDescription("Cargo").setRequired(true))
].map(command => command.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log("Registrando comandos no servidor...");
    await rest.put(Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID), { body: commands });
    console.log("Comandos registrados com sucesso!");
  } catch (error) {
    console.error(error);
  }
})();
