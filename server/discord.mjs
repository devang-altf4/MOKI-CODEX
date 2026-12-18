// Posts a new enquiry to a Discord channel webhook (e.g. #lead-alerts).
// Optional: without DISCORD_LEADS_WEBHOOK_URL nothing is sent. Never throws, so a
// Discord outage can never stop an enquiry from being saved or confirmed.

const WEBHOOK = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const serviceNames = {
  'ai-strategy': 'AI strategy', 'workflow-automation': 'Workflow automation', 'ai-agents': 'AI agents',
  'data-bi': 'Data & BI', 'crm-sales': 'CRM & sales', 'marketing-automation': 'Marketing automation',
  'industry-solutions': 'Industry solutions', 'web-development': 'Web development', seo: 'SEO',
};
const sourceNames = { 'demo-popup': 'Demo popup', 'contact-page': 'Contact page' };
const clip = (value, max) => (value.length > max ? value.slice(0, max - 1) + '…' : value);

export function buildLeadMessage(lead, siteOrigin = 'https://www.mokisystems.us') {
  const services = lead.services.length ? lead.services.map(s => serviceNames[s] || s).join(', ') : 'Not sure yet';
  return {
    username: 'MOKI Leads',
    // Visitor-written text must never ping @everyone, roles or users.
    allowed_mentions: { parse: [] },
    embeds: [{
      title: clip(`New lead: ${lead.name} (${lead.company})`, 256),
      description: clip(lead.challenge, 4000),
      color: 0x2f80ed,
      fields: [
        { name: 'Email', value: clip(lead.email, 1024), inline: true },
        { name: 'Company', value: clip(lead.company, 1024), inline: true },
        { name: 'Services', value: clip(services, 1024), inline: false },
        { name: 'Source', value: `${sourceNames[lead.source] || lead.source} · ${clip(siteOrigin + lead.page, 900)}`, inline: false },
      ],
      footer: { text: `Ref ${lead.requestId}` },
      timestamp: new Date().toISOString(),
    }],
  };
}

export async function notifyDiscordLead(lead, config, { fetch: send = globalThis.fetch, timeoutMs = 3000 } = {}) {
  const url = config.DISCORD_LEADS_WEBHOOK_URL?.trim();
  if (!url || !WEBHOOK.test(url)) return false;
  try {
    const res = await send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildLeadMessage(lead, config.PUBLIC_ORIGIN || undefined)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok;
  } catch {
    // Never log the webhook URL: it is a secret that lets anyone post to the channel.
    return false;
  }
}
