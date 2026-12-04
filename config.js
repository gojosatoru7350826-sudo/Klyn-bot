const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
} = require('discord.js');

const TICKET_TYPES = {
  ticket_support: { prefix: 'support', key: 'support', defaultLabel: 'Support', color: '#ED4245', prompt: 'Please describe the issue or question you need help with.' },
  ticket_mod_app: { prefix: 'mod-app', key: 'modApp', defaultLabel: 'Mod Application', color: '#5865F2', prompt: 'Please share your age, timezone, past experience, and why you want to join.' },
  ticket_report: { prefix: 'report', key: 'report', defaultLabel: 'Member Report', color: '#5865F2', prompt: 'Please provide the **username/ID** of the member and any **proof/screenshots**.' },
  ticket_partnership: { prefix: 'partnership', key: 'partnership', defaultLabel: 'Partnership', color: '#57F287', prompt: 'Please send your **server invite link**, member count, and partnership ad.' },
};

function buildTicketPanel(guild, cfg) {
  const statusText = cfg.closedUntil
    ? `Closed now, back <t:${cfg.closedUntil}:R>`
    : '🟢 Tickets are currently **OPEN**';

  const embed = new EmbedBuilder()
    .setTitle(cfg.panelTitle || `${guild.name} • Support & Tickets`)
    .setDescription(cfg.panelDesc || 'Pick what you need help with and we will open a private ticket for you.')
    .addFields({ name: 'How can we help?', value: statusText })
    .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) || null)
    .setColor(cfg.embedColor || '#2B2D31')
    .setFooter({ text: `${guild.name} • Powered by Klyn`, iconURL: guild.iconURL({ dynamic: true }) || undefined });

  const labels = cfg.buttonLabels || {};
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_support').setLabel(labels.support || 'Support').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('ticket_mod_app').setLabel(labels.modApp || 'Mod application').setStyle(ButtonStyle.Secondary)
  );
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_report').setLabel(labels.report || 'Report a member').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('ticket_partnership').setLabel(labels.partnership || 'Partnership').setStyle(ButtonStyle.Success)
  );
  return { embeds: [embed], components: [row1, row2] };
}

const commands = [
  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Setup and deploy a custom Klyn ticket panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('category').setDescription('Ticket category').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    .addRoleOption((o) => o.setName('staff_role').setDescription('Staff role').setRequired(true))
    .addChannelOption((o) => o.setName('log_channel').setDescription('Transcript log channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption((o) => o.setName('title').setDescription('Custom panel title').setRequired(false))
    .addStringOption((o) => o.setName('description').setDescription('Custom panel description').setRequired(false))
    .addStringOption((o) => o.setName('color').setDescription('Hex color e.g. #5865F2').setRequired(false))
    .addStringOption((o) => o.setName('button_1').setDescription('Red button label').setRequired(false))
    .addStringOption((o) => o.setName('button_2').setDescription('Grey button label').setRequired(false))
    .addStringOption((o) => o.setName('button_3').setDescription('Blue button label').setRequired(false))
    .addStringOption((o) => o.setName('button_4').setDescription('Green button label').setRequired(false)),
  new SlashCommandBuilder()
    .setName('ticket-status')
    .setDescription('Open or close tickets on this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('status').setDescription('Open or Closed').setRequired(true).addChoices({ name: 'Open', value: 'open' }, { name: 'Closed', value: 'closed' }))
    .addIntegerOption((o) => o.setName('hours').setDescription('Hours until reopen').setRequired(false)),
];

module.exports = { TICKET_TYPES, buildTicketPanel, commands };
