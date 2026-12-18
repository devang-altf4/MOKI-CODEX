import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLeadMessage, notifyDiscordLead } from './discord.mjs';

const webhook = 'https://discord.com/api/webhooks/123456789/abc-DEF_123';
const lead = () => ({ name: 'Ada', email: 'ada@example.com', company: 'Example Co', challenge: 'Hey @everyone, we need help automating our intake.', services: ['seo', 'ai-agents'], source: 'contact-page', page: '/contact', requestId: '11111111-1111-4111-8111-111111111111' });

test('builds an embed with readable services and never allows mentions', () => {
  const message = buildLeadMessage(lead());
  assert.deepEqual(message.allowed_mentions, { parse: [] });
  const [embed] = message.embeds;
  assert.equal(embed.title, 'New lead: Ada (Example Co)');
  assert.equal(embed.fields.find(f => f.name === 'Services').value, 'SEO, AI agents');
  assert.match(embed.fields.find(f => f.name === 'Source').value, /^Contact page · https:\/\/www\.mokisystems\.us\/contact$/);
  assert.match(embed.footer.text, /11111111-1111/);
  assert.equal(buildLeadMessage({ ...lead(), services: [] }).embeds[0].fields.find(f => f.name === 'Services').value, 'Not sure yet');
});

test('keeps every text inside Discord embed limits', () => {
  const [embed] = buildLeadMessage({ ...lead(), name: 'n'.repeat(120), company: 'c'.repeat(160), challenge: 'x'.repeat(4000) }).embeds;
  assert.ok(embed.title.length <= 256);
  assert.ok(embed.description.length <= 4000);
  for (const field of embed.fields) assert.ok(field.value.length <= 1024);
});

test('posts to a configured Discord webhook', async () => {
  const sent = [];
  const ok = await notifyDiscordLead(lead(), { DISCORD_LEADS_WEBHOOK_URL: webhook }, { fetch: async (url, init) => { sent.push({ url, init }); return { ok: true }; } });
  assert.equal(ok, true);
  assert.equal(sent[0].url, webhook);
  assert.equal(sent[0].init.method, 'POST');
  assert.equal(JSON.parse(sent[0].init.body).embeds[0].description, lead().challenge);
});

test('does nothing without a valid Discord webhook URL', async () => {
  let calls = 0;
  const fetch = async () => { calls++; return { ok: true }; };
  for (const value of [undefined, '', 'https://evil.test/api/webhooks/1/a', 'http://discord.com/api/webhooks/1/a']) {
    assert.equal(await notifyDiscordLead(lead(), { DISCORD_LEADS_WEBHOOK_URL: value }, { fetch }), false);
  }
  assert.equal(calls, 0);
});

test('network errors and Discord errors are swallowed', async () => {
  const config = { DISCORD_LEADS_WEBHOOK_URL: webhook };
  assert.equal(await notifyDiscordLead(lead(), config, { fetch: async () => { throw Error('offline'); } }), false);
  assert.equal(await notifyDiscordLead(lead(), config, { fetch: async () => ({ ok: false }) }), false);
});

test('gives up after the timeout instead of delaying the visitor', async () => {
  const started = Date.now();
  const fetch = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  assert.equal(await notifyDiscordLead(lead(), { DISCORD_LEADS_WEBHOOK_URL: webhook }, { fetch, timeoutMs: 50 }), false);
  assert.ok(Date.now() - started < 1000);
});
