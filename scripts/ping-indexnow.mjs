import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const HOST = 'www.mokisystems.us';
const ORIGIN = `https://${HOST}`;
const INDEXNOW_KEY = process.env.INDEXNOW_KEY || '3220fb269fdd77af11a7d01c5009cf43';
const KEY_LOCATION = `${ORIGIN}/${INDEXNOW_KEY}.txt`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';

const URL_LIST = [
  `${ORIGIN}/`,
  `${ORIGIN}/solutions`,
  `${ORIGIN}/how-it-works`,
  `${ORIGIN}/industries`,
  `${ORIGIN}/about`,
  `${ORIGIN}/contact`,
  `${ORIGIN}/privacy`,
];

const root = resolve(import.meta.dirname, '..');
const keyFilePath = resolve(root, 'public', `${INDEXNOW_KEY}.txt`);
const fileContent = (await readFile(keyFilePath, 'utf8')).trim();
if (fileContent !== INDEXNOW_KEY) {
  throw new Error(`IndexNow key file mismatch at ${keyFilePath}`);
}

const payload = {
  host: HOST,
  key: INDEXNOW_KEY,
  keyLocation: KEY_LOCATION,
  urlList: URL_LIST,
};

if (process.argv.includes('--dry-run')) {
  console.log('IndexNow dry-run payload:', JSON.stringify(payload, null, 2));
  process.exit(0);
}

const response = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(payload),
});

const body = await response.text();
if (!response.ok) {
  throw new Error(`IndexNow submission failed (${response.status}): ${body}`);
}

console.log(`IndexNow accepted (${response.status}) for ${URL_LIST.length} URLs on ${HOST}.`);
