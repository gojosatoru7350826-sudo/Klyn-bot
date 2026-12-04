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

// --- Keep-Alive Server for Render & UptimeRobot ---
const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Klyn Multi-Server Ticket Bot is online!'));
app.listen(PORT, () => console.log(`Keep-alive server running on port ${PORT}`));

// --- Discord Client Setup ---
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

// --- Build Per-Server Ticket Panel ---
function buildTicketPanel(guild, guildConfig) {
  const statusText = guildConfig.closedUntil
    ? `Closed now, back <t:${guildConfig.closedUntil}:R>`
    : '🟢 Tickets are currently **OPEN**';

  const embed = new EmbedBuilder()
    .setTitle(guildConfig.panelTitle || `${guild.name} • Support & Tickets`)
    .setDescription(
      guildConfig.panelDesc ||
        'Need assistance, want to apply, or need to report an issue?\nSelect the category below that best fits your request and a private ticket will be opened for you.'
    )
    .addFields({
      name: guildConfig.fieldTitle || 'Ticket Status',
      value: statusText,
    })
    .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) || null)
    .setColor(guildConfig.embedColor || '#5865F2')
    .setFooter({
      text: `${guild.name} • Powered by Klyn`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    });

  const labels = guildConfig.buttonLabels || {};

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_support')
      .setLabel(labels.support || 'Support')
      .setStyle(ButtonStyle.Danger), // Red
    new ButtonBuilder()
      .setCustomId('ticket_mod_app')
      .setLabel(labels.modApp || 'Mod application')
      .setStyle(ButtonStyle.Secondary) // Grey
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_report')
      .setLabel(labels.report || 'Report a member')
      .setStyle(ButtonStyle.Primary), // Blurple
    new ButtonBuilder()
      .setCustomId('ticket_partnership')
      .setLabel(labels.partnership || 'Partnership')
      .setStyle(ButtonStyle.Success) // Green
  );

  return { embeds: [embed], components: [row1, row2] };
}

// --- Slash Commands ---
const commands = [
  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Setup and deploy a custom Klyn ticket panel for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('category')
        .setDescription('Category where new tickets will open')
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(true)
    )
    .addRoleOption((opt) =>
      opt
        .setName('staff_role')
        .setDescription('Staff role that can view and manage tickets')
        .setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('log_channel')
        .setDescription('Channel where closed ticket transcripts are saved')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('title')
        .setDescription('Custom panel title (defaults to Server Name • Support & Tickets)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('description')
        .setDescription('Custom panel description message')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('color')
        .setDescription('Hex embed color (e.g. #5865F2, #2B2D31, #ED4245)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('button_1')
        .setDescription('Custom label for Red button (default: Support)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('button_2')
        .setDescription('Custom label for Grey button (default: Mod application)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('button_3')
        .setDescription('Custom label for Blue button (default: Report a member)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('button_4')
        .setDescription('Custom label for Green button (default: Partnership)')
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('ticket-status')
    .setDescription('Open or temporarily close tickets on this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt
        .setName('status')
        .setDescription('Set tickets to Open or Closed')
        .setRequired(true)
        .addChoices(
          { name: 'Open', value: 'open' },
          { name: 'Closed', value: 'closed' }
        )
    )
    .addIntegerOption((opt) =>
      opt
        .setName('hours')
        .setDescription('If closed, how many hours until tickets reopen? (e.g. 8)')
        .setRequired(false)
    ),
];

// --- Register Commands Globally (Works in All Servers) ---
client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag} | Active in ${client.guilds.cache.size} servers`);
  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  try {
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), {
      body: commands.map((cmd) => cmd.toJSON()),
    });
    console.log('Successfully registered Klyn global slash commands.');
  } catch (err) {
    console.error('Failed to register commands:', err);
  }
});

// --- Ticket Type Map ---
const TICKET_TYPES = {
  ticket_support: {
    prefix: 'support',
    key: 'support',
    defaultLabel: 'Support',
    color: '#ED4245',
    prompt: 'Please describe the issue or question you need help with.',
  },
  ticket_mod_app: {
    prefix: 'mod-app',
    key: 'modApp',
    defaultLabel: 'Mod Application',
    color: '#5865F2',
    prompt: 'Please share your age, timezone, past experience, and why you want to join our team.',
  },
  ticket_report: {
    prefix: 'report',
    key: 'report',
    defaultLabel: 'Member Report',
    color: '#5865F2',
    prompt: 'Please provide the **username/ID** of the member you are reporting along with any **screenshots/proof**.',
  },
  ticket_partnership: {
    prefix: 'partnership',
    key: 'partnership',
    defaultLabel: 'Partnership',
    color: '#57F287',
    prompt: 'Please send your **server invite link**, member count, and partnership advertisement.',
  },
};

// --- Interaction Handler ---
client.on('interactionCreate', async (interaction) => {
  if (!interaction.guild) return;
  const config = loadConfig();

  // 1. /ticket-panel
  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket-panel') {
    const category = interaction.options.getChannel('category');
    const staffRole = interaction.options.getRole('staff_role');
    const logChannel = interaction.options.getChannel('log_channel');

    const title = interaction.options.getString('title');
    const description = interaction.options.getString('description');
    const color = interaction.options.getString('color');

    const btn1 = interaction.options.getString('button_1');
    const btn2 = interaction.options.getString('button_2');
    const btn3 = interaction.options.getString('button_3');
    const btn4 = interaction.options.getString('button_4');

    config[interaction.guild.id] = {
      categoryId: category.id,
      staffRoleId: staffRole.id,
      logChannelId: logChannel.id,
      panelChannelId: interaction.channel.id,
      panelMessageId: null,
      closedUntil: null,
      panelTitle: title || null,
      panelDesc: description || null,
      embedColor: /^#[0-9A-F]{6}$/i.test(color || '') ? color : '#5865F2',
      buttonLabels: {
        support: btn1 || 'Support',
        modApp: btn2 || 'Mod application',
        report: btn3 || 'Report a member',
        partnership: btn4 || 'Partnership',
      },
    };

    const panelPayload = buildTicketPanel(interaction.guild, config[interaction.guild.id]);
    const sentMsg = await interaction.channel.send(panelPayload);

    config[interaction.guild.id].panelMessageId = sentMsg.id;
    saveConfig(config);

    return interaction.reply({
      content: '✅ Custom Klyn ticket panel deployed for this server!',
      ephemeral: true,
    });
  }

  // 2. /ticket-status
  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket-status') {
    const guildConfig = config[interaction.guild.id];
    if (!guildConfig) {
      return interaction.reply({
        content: '⚠️ Run `/ticket-panel` first to configure Klyn in this server.',
        ephemeral: true,
      });
    }

    const status = interaction.options.getString('status');
    const hours = interaction.options.getInteger('hours') || 8;

    if (status === 'closed') {
      guildConfig.closedUntil = Math.floor(Date.now() / 1000) + hours * 3600;
    } else {
      guildConfig.closedUntil = null;
    }
    saveConfig(config);

    try {
      const panelChannel = interaction.guild.channels.cache.get(guildConfig.panelChannelId);
      if (panelChannel && guildConfig.panelMessageId) {
              try {
        const panelChannel = interaction.guild.channels.cache.get(guildConfig.panelChannelId);
        if (panelChannel && guildConfig.panelMessageId) {
          const panelMsg = await panelChannel.messages.fetch(guildConfig.panelMessageId);
          await panelMsg.edit(buildTicketPanel(interaction.guild, guildConfig));
        }
      } catch (err) {
        console.error('Could not edit panel message:', err);
      }

      return interaction.reply({
        content:
          status === 'closed'
            ? `🔒 Tickets set to **Closed** (reopening <t:${guildConfig.closedUntil}:R>).`
            : '🟢 Tickets are now **Open**!',
        ephemeral: true,
      });
    }

    // 3. Button Clicks
    if (interaction.isButton()) {
      const guildConfig = config[interaction.guild.id];

      // --- CREATE TICKET ---
      if (TICKET_TYPES[interaction.customId]) {
        if (!guildConfig) {
          return interaction.reply({
            content: '⚠️ Ticket system is not set up in this server yet. Ask an admin to run `/ticket-panel`.',
            ephemeral: true,
          });
        }

        if (guildConfig.closedUntil && Math.floor(Date.now() / 1000) < guildConfig.closedUntil) {
          return interaction.reply({
            content: `⏳ Tickets are currently closed! Please try again <t:${guildConfig.closedUntil}:R>.`,
            ephemeral: true,
          });
        }

        const existingChannel = interaction.guild.channels.cache.find(
          (ch) => ch.topic === `ticket-${interaction.user.id}`
        );
        if (existingChannel) {
          return interaction.reply({
            content: `❌ You already have an open ticket: ${existingChannel}`,
            ephemeral: true,
          });
        }

        await interaction.deferReply({ ephemeral: true });

        const ticketInfo = TICKET_TYPES[interaction.customId];
        const customLabel =
          (guildConfig.buttonLabels && guildConfig.buttonLabels[ticketInfo.key]) ||
          ticketInfo.defaultLabel;
        const cleanName = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '');

        const ticketChannel = await interaction.guild.channels.create({
          name: `${ticketInfo.prefix}-${cleanName || 'user'}`,
          type: ChannelType.GuildText,
          parent: guildConfig.categoryId,
          topic: `ticket-${interaction.user.id}`,
          permissionOverwrites: [
            {
              id: interaction.guild.id,
              deny: [PermissionFlagsBits.ViewChannel],
            },
            {
              id: interaction.user.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.AttachFiles,
              ],
            },
            {
              id: guildConfig.staffRoleId,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.ManageMessages,
              ],
            },
            {
              id: client.user.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ManageChannels,
              ],
            },
          ],
        });

        const welcomeEmbed = new EmbedBuilder()
          .setTitle(`🎫 ${customLabel}`)
          .setDescription(
            `Hello ${interaction.user}, welcome to **${interaction.guild.name}** support!\n\n${ticketInfo.prompt}\n\nA member of <@&${guildConfig.staffRoleId}> will assist you shortly.`
          )
          .setColor(ticketInfo.color)
          .setFooter({ text: `${interaction.guild.name} • Klyn Tickets` })
          .setTimestamp();

        const ticketControls = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('claim_ticket')
            .setLabel('Claim Ticket')
            .setEmoji('🙋‍♂️')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('close_ticket')
            .setLabel('Close Ticket')
            .setEmoji('🔒')
            .setStyle(ButtonStyle.Danger)
        );

        await ticketChannel.send({
          content: `${interaction.user} | <@&${guildConfig.staffRoleId}>`,
          embeds: [welcomeEmbed],
          components: [ticketControls],
        });

        return interaction.editReply({
          content: `✅ Your **${customLabel}** ticket has been created: ${ticketChannel}`,
        });
      }

      // --- CLAIM TICKET ---
      if (interaction.customId === 'claim_ticket') {
        if (
          guildConfig &&
          !interaction.member.roles.cache.has(guildConfig.staffRoleId) &&
          !interaction.member.permissions.has(PermissionFlagsBits.Administrator)
        ) {
          return interaction.reply({
            content: '❌ Only staff members can claim tickets.',
            ephemeral: true,
          });
        }

        const claimEmbed = new EmbedBuilder()
          .setDescription(`✅ This ticket has been claimed by ${interaction.user}.`)
          .setColor('#FEE75C');

        const disabledRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('claim_ticket')
            .setLabel(`Claimed by ${interaction.user.username}`)
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success)
            .setDisabled(true),
          new ButtonBuilder()
            .setCustomId('close_ticket')
            .setLabel('Close Ticket')
            .setEmoji('🔒')
            .setStyle(ButtonStyle.Danger)
        );

        await interaction.update({ components: [disabledRow] });
        return interaction.channel.send({ embeds: [claimEmbed] });
      }

      // --- CLOSE TICKET & TRANSCRIPT ---
      if (interaction.customId === 'close_ticket') {
        await interaction.reply('🔒 Saving transcript and closing ticket in 5 seconds...');

        try {
          const messages = await interaction.channel.messages.fetch({ limit: 100 });
          const sorted = Array.from(messages.values()).reverse();
          const transcriptLines = sorted.map(
            (m) =>
              `[${new Date(m.createdTimestamp).toLocaleString()}] ${m.author.tag}: ${
                m.content || '[Embed/Attachment]'
              }`
          );

          const transcriptText =
            `Server: ${interaction.guild.name}\nTranscript for #${interaction.channel.name}\nClosed by: ${interaction.user.tag}\n----------------------------------------\n\n` +
            transcriptLines.join('\n');

          const attachment = new AttachmentBuilder(Buffer.from(transcriptText, 'utf-8'), {
            name: `${interaction.channel.name}-transcript.txt`,
          });

          if (guildConfig && guildConfig.logChannelId) {
            const logChannel = interaction.guild.channels.cache.get(guildConfig.logChannelId);
            if (logChannel) {
              const logEmbed = new EmbedBuilder()
                .setTitle('📄 Ticket Closed')
                .addFields(
                  { name: 'Ticket', value: interaction.channel.name, inline: true },
                  { name: 'Closed By', value: `${interaction.user.tag}`, inline: true }
                )
                .setColor('#ED4245')
                .setTimestamp();

              await logChannel.send({ embeds: [logEmbed], files: [attachment] });
            }
          }
        } catch (err) {
          console.error('Transcript error:', err);
        }

        setTimeout(() => {
          interaction.channel.delete().catch(() => {});
        }, 5000);
      }
    }
  });

  client.login(process.env.TOKEN);

