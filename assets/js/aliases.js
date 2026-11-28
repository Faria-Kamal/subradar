// Canonical merchant map. Only official domains are stored — no third-party
// "cancel" links, so an alert can never send you to a lookalike site.

export const CATALOG = [
  { name: 'Netflix', aliases: ['netflix'], category: 'Entertainment', domain: 'netflix.com' },
  { name: 'Spotify', aliases: ['spotify'], category: 'Music', domain: 'spotify.com' },
  { name: 'Amazon Prime', aliases: ['amazon prime', 'amzn prime', 'prime video', 'amazon.co.uk prime'], category: 'Shopping', domain: 'amazon.com' },
  { name: 'Apple iCloud+', aliases: ['icloud', 'apple.com bill', 'apple services'], category: 'Cloud', domain: 'apple.com' },
  { name: 'Google One', aliases: ['google one', 'google storage'], category: 'Cloud', domain: 'one.google.com' },
  { name: 'Microsoft 365', aliases: ['microsoft 365', 'office 365', 'ms 365'], category: 'Software', domain: 'microsoft.com' },
  { name: 'Adobe Creative Cloud', aliases: ['adobe', 'creative cloud'], category: 'Software', domain: 'adobe.com' },
  { name: 'Canva Pro', aliases: ['canva'], category: 'Software', domain: 'canva.com' },
  { name: 'ChatGPT Plus', aliases: ['chatgpt', 'openai'], category: 'Software', domain: 'openai.com' },
  { name: 'YouTube Premium', aliases: ['youtube premium', 'yt premium'], category: 'Entertainment', domain: 'youtube.com' },
  { name: 'Disney+', aliases: ['disney', 'hotstar'], category: 'Entertainment', domain: 'disneyplus.com' },
  { name: 'Dropbox', aliases: ['dropbox'], category: 'Cloud', domain: 'dropbox.com' },
  { name: 'Notion', aliases: ['notion'], category: 'Software', domain: 'notion.so' },
  { name: 'Figma', aliases: ['figma'], category: 'Software', domain: 'figma.com' },
  { name: 'GitHub', aliases: ['github'], category: 'Software', domain: 'github.com' },
  { name: 'Xbox Game Pass', aliases: ['xbox game pass', 'game pass'], category: 'Gaming', domain: 'xbox.com' },
  { name: 'PlayStation Plus', aliases: ['playstation plus', 'ps plus'], category: 'Gaming', domain: 'playstation.com' },
  { name: 'Headspace', aliases: ['headspace'], category: 'Wellness', domain: 'headspace.com' }
];

export function catalogFor(name) {
  const lower = String(name || '').toLowerCase();
  return CATALOG.find((item) =>
    item.aliases.some((alias) => lower.includes(alias)) || lower.includes(item.name.toLowerCase())
  ) || null;
}
