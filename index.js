const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
  REST,
  Routes,
  AttachmentBuilder,
} = require('discord.js');
const express = require('express');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Klyn Multi-Server Ticket Bot is online!'));
app.listen(PORT, () => console.log(`Keep-alive server running on port ${PORT}`));

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

const CONFIG_FILE = './config.json';
function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return {};
  return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
}
function saveConfig(data) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(data, null, 2));
}

function buildTicketPanel(guild, cfg) {
  const statusText = cfg.closedUntil
    ? `Closed now, back <t:${cfg.closedUntil}:R>`
    : '🟢 Tickets are currently **OPEN**';

  const embed = new EmbedBuilder()
    .setTitle(cfg.panelTitle || `${guild.name} • Support & Tickets`)
    .setDescription(
      cfg.panelDesc ||
        'Pick what you need help with and we will open a private ticket for you.'
    )
    .addFields({ name: 'How can we help?', value: statusText })
    .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) || null)
    .setColor(cfg.embedColor || '#2B2D31')
    .setFooter({
      text: `${guild.name} • Powered by Klyn`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    });

  const labels = cfg.buttonLabels || {};
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_support')
      .setLabel(labels.support || 'Support')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('ticket_mod_app')
      .setLabel(labels.modApp || 'Mod application')
      .setStyle(ButtonStyle.Secondary)
  );
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_report')
      .setLabel(labels.report || 'Report a member')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('ticket_partnership')
      .setLabel(labels.partnership || 'Partnership')
      .setStyle(ButtonStyle.Success)
  );
  return { embeds: [embed], components: [row1, row2] };
}

const commands = [
  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Setup and deploy a custom Klyn ticket panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) =>
      o.setName('category').setDescription('Ticket category').addChannelTypes(ChannelType.GuildCategory).setRequired(true)
    )
    .addRoleOption((o) =>
      o.setName('staff_role').setDescription('Staff role').setRequired(true)
    )
    .addChannelOption((o) =>
      o.setName('log_channel').setDescription('Transcript log channel').addChannelTypes(ChannelType.GuildText).setRequired(true)
    )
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
    .addStringOption((o) =>
      o.setName('status').setDescription('Open or Closed').setRequired(true)
        .addChoices({ name: 'Open', value: 'open' }, { name: 'Closed', value: 'closed' })
    )
    .addIntegerOption((o) => o.setName('hours').setDescription('Hours until reopen').setRequired(false)),
];

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  try {
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), {
      body: commands.map((c) => c.toJSON()),
    });
    console.log('Slash commands registered.');
  } catch (err) {
    console.error('Command registration error:', err);
  }
});

const TICKET_TYPES = {
  ticket_support: { prefix: 'support', key: 'support', defaultLabel: 'Support', color: '#ED4245', prompt: 'Please describe the issue or question you need help with.' },
  ticket_mod_app: { prefix: 'mod-app', key: 'modApp', defaultLabel: 'Mod Application', color: '#5865F2', prompt: 'Please share your age, timezone, past experience, and why you want to join.' },
  ticket_report: { prefix: 'report', key: 'report', defaultLabel: 'Member Report', color: '#5865F2', prompt: 'Please provide the **username/ID** of the member and any **proof/screenshots**.' },
  ticket_partnership: { prefix: 'partnership', key: 'partnership', defaultLabel: 'Partnership', color: '#57F287', prompt: 'Please send your **server invite link**, member count, and partnership ad.' },
};

client.on('interactionCreate', async (interaction) => {
  if (!interaction.guild) return;
  const config = loadConfig();

  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket-panel') {
    const color = interaction.options.getString('color');
    config[interaction.guild.id] = {
      categoryId: interaction.options.getChannel('category').id,
      staffRoleId: interaction.options.getRole('staff_role').id,
      logChannelId: interaction.options.getChannel('log_channel').id,
      panelChannelId: interaction.channel.id,
      panelMessageId: null,
      closedUntil: null,
      panelTitle: interaction.options.getString('title') || null,
      panelDesc: interaction.options.getString('description') || null,
      embedColor: /^#[0-9A-F]{6}$/i.test(color || '') ? color : '#2B2D31',
      buttonLabels: {
        support: interaction.options.getString('button_1') || 'Support',
        modApp: interaction.options.getString('button_2') || 'Mod application',
        report: interaction.options.getString('button_3') || 'Report a member',
        partnership: interaction.options.getString('button_4') || 'Partnership',
      },
    };
    const sentMsg = await interaction.channel.send(buildTicketPanel(interaction.guild, config[interaction.guild.id]));
    config[interaction.guild.id].panelMessageId = sentMsg.id;
    saveConfig(config);
    return interaction.reply({ content: '✅ Klyn ticket panel deployed!', ephemeral: true });
  }

  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket-status') {
    const cfg = config[interaction.guild.id];
    if (!cfg) return interaction.reply({ content: '⚠️ Run `/ticket-panel` first.', ephemeral: true });
    const status = interaction.options.getString('status');
    const hours = interaction.options.getInteger('hours') || 8;
    cfg.closedUntil = status === 'closed' ? Math.floor(Date.now() / 1000) + hours * 3600 : null;
    saveConfig(config);
    try {
      const ch = interaction.guild.channels.cache.get(cfg.panelChannelId);
      if (ch && cfg.panelMessageId) {
        const msg = await ch.messages.fetch(cfg.panelMessageId);
        await msg.edit(buildTicketPanel(interaction.guild, cfg));
      }
    } catch (e) {}
    return interaction.reply({
      content: status === 'closed' ? `🔒 Tickets set to **Closed** (reopening <t:${cfg.closedUntil}:R>).` : '🟢 Tickets are now **Open**!',
      ephemeral: true,
    });
  }

  if (interaction.isButton()) {
    const cfg = config[interaction.guild.id];

    if (TICKET_TYPES[interaction.customId]) {
      if (!cfg) return interaction.reply({ content: '⚠️ Ticket system not set up yet.', ephemeral: true });
      if (cfg.closedUntil && Math.floor(Date.now() / 1000) < cfg.closedUntil) {
        return interaction.reply({ content: `⏳ Tickets are closed! Reopening <t:${cfg.closedUntil}:R>.`, ephemeral: true });
      }
      const existing = interaction.guild.channels.cache.find((c) => c.topic === `ticket-${interaction.user.id}`);
      if (existing) return interaction.reply({ content: `❌ You already have an open ticket: ${existing}`, ephemeral: true });

      await interaction.deferReply({ ephemeral: true });
      const info = TICKET_TYPES[interaction.customId];
      const label = (cfg.buttonLabels && cfg.buttonLabels[info.key]) || info.defaultLabel;
      const cleanName = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '');

      const ticketChannel = await interaction.guild.channels.create({
        name: `${info.prefix}-${cleanName || 'user'}`,
        type: ChannelType.GuildText,
        parent: cfg.categoryId,
        topic: `ticket-${interaction.user.id}`,
        permissionOverwrites: [
          { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
          { id: cfg.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] },
        ],
      });

