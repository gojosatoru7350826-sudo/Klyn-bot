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
  REST,
  Routes,
  AttachmentBuilder,
} = require('discord.js');
const express = require('express');
const fs = require('fs');
const { TICKET_TYPES, buildTicketPanel, commands } = require('./config');

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Klyn Multi-Server Ticket Bot is online!'));
app.listen(PORT, '0.0.0.0', () => console.log(`Keep-alive server running on port ${PORT}`));


const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel],
});

const DB_FILE = './guilds.json';
const loadDB = () => (fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {});
const saveDB = (data) => fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands.map((c) => c.toJSON()) }).catch(console.error);
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.guild) return;
  const db = loadDB();

  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket-panel') {
    const color = interaction.options.getString('color');
    db[interaction.guild.id] = {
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
    const msg = await interaction.channel.send(buildTicketPanel(interaction.guild, db[interaction.guild.id]));
    db[interaction.guild.id].panelMessageId = msg.id;
    saveDB(db);
    return interaction.reply({ content: '✅ Klyn ticket panel deployed!', ephemeral: true });
  }

  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket-status') {
    const cfg = db[interaction.guild.id];
    if (!cfg) return interaction.reply({ content: '⚠️ Run `/ticket-panel` first.', ephemeral: true });
    const status = interaction.options.getString('status');
    cfg.closedUntil = status === 'closed' ? Math.floor(Date.now() / 1000) + (interaction.options.getInteger('hours') || 8) * 3600 : null;
    saveDB(db);
    try {
      const ch = interaction.guild.channels.cache.get(cfg.panelChannelId);
      if (ch && cfg.panelMessageId) await (await ch.messages.fetch(cfg.panelMessageId)).edit(buildTicketPanel(interaction.guild, cfg));
    } catch (e) {}
    return interaction.reply({ content: status === 'closed' ? `🔒 Closed (reopening <t:${cfg.closedUntil}:R>).` : '🟢 Tickets are now **Open**!', ephemeral: true });
  }

  if (interaction.isButton()) {
    const cfg = db[interaction.guild.id];

    if (TICKET_TYPES[interaction.customId]) {
      if (!cfg) return interaction.reply({ content: '⚠️ Ticket system not set up yet.', ephemeral: true });
      if (cfg.closedUntil && Math.floor(Date.now() / 1000) < cfg.closedUntil) return interaction.reply({ content: `⏳ Closed! Back <t:${cfg.closedUntil}:R>.`, ephemeral: true });
      const existing = interaction.guild.channels.cache.find((c) => c.topic === `ticket-${interaction.user.id}`);
      if (existing) return interaction.reply({ content: `❌ You already have a ticket: ${existing}`, ephemeral: true });

      await interaction.deferReply({ ephemeral: true });
      const info = TICKET_TYPES[interaction.customId];
      const label = (cfg.buttonLabels && cfg.buttonLabels[info.key]) || info.defaultLabel;
      const clean = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '');

      const ch = await interaction.guild.channels.create({
        name: `${info.prefix}-${clean || 'user'}`,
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

      const embed = new EmbedBuilder().setTitle(`🎫 ${label}`).setDescription(`Hello ${interaction.user}, welcome to **${interaction.guild.name}**!\n\n${info.prompt}\n\n<@&${cfg.staffRoleId}> will help you soon.`).setColor(info.color).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('claim_ticket').setLabel('Claim').setEmoji('🙋‍♂️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('close_ticket').setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Danger)
      );
      await ch.send({ content: `${interaction.user} | <@&${cfg.staffRoleId}>`, embeds: [embed], components: [row] });
      return interaction.editReply({ content: `✅ Ticket created: ${ch}` });
    }

    if (interaction.customId === 'claim_ticket') {
      if (cfg && !interaction.member.roles.cache.has(cfg.staffRoleId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      }
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('claim_ticket').setLabel(`Claimed by ${interaction.user.username}`).setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(true),
        new ButtonBuilder().setCustomId('close_ticket').setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Danger)
      );
      await interaction.update({ components: [row] });
      return interaction.channel.send({ embeds: [new EmbedBuilder().setDescription(`✅ Claimed by ${interaction.user}`).setColor('#FEE75C')] });
    }

    if (interaction.customId === 'close_ticket') {
      await interaction.reply('🔒 Saving transcript and closing in 5 seconds...');
      try {
        const msgs = await interaction.channel.messages.fetch({ limit: 100 });
        const lines = Array.from(msgs.values()).reverse().map((m) => `[${new Date(m.createdTimestamp).toLocaleString()}] ${m.author.tag}: ${m.content || '[Attachment]'}`);
        const file = new AttachmentBuilder(Buffer.from(lines.join('\n') || 'No messages.', 'utf-8'), { name: `${interaction.channel.name}-transcript.txt` });
        const logCh = cfg && cfg.logChannelId ? interaction.guild.channels.cache.get(cfg.logChannelId) : null;
        if (logCh) await logCh.send({ embeds: [new EmbedBuilder().setTitle('📄 Ticket Closed').addFields({ name: 'Ticket', value: interaction.channel.name, inline: true }, { name: 'Closed By', value: interaction.user.tag, inline: true }).setColor('#ED4245').setTimestamp()], files: [file] });
      } catch (e) {}
      setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
    }
  }
});

client.login(process.env.TOKEN).catch((err) => console.error('Discord login error:', err));

