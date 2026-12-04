// Gera um par de chaves VAPID (P-256) e um ADMIN_TOKEN aleatório.
// Uso: npm run vapid
//
// Nada é gravado em disco. A chave PRIVADA e o token devem ir só para os
// secrets da Cloudflare (`npx wrangler secret put`) e para .dev.vars local.

const toBase64Url = bytes => Buffer.from(bytes).toString('base64url')

const { publicKey, privateKey } = await crypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']
)
const rawPublic = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))
const jwkPrivate = await crypto.subtle.exportKey('jwk', privateKey)
const adminToken = toBase64Url(crypto.getRandomValues(new Uint8Array(32)))

console.log(`
VAPID_PUBLIC_KEY (pública: wrangler.jsonc "vars" e variável VAPID_PUBLIC_KEY no Netlify)
${toBase64Url(rawPublic)}

VAPID_PRIVATE_KEY (SECRETA: npx wrangler secret put VAPID_PRIVATE_KEY)
${jwkPrivate.d}

ADMIN_TOKEN (SECRETO: npx wrangler secret put ADMIN_TOKEN)
${adminToken}

Não versione a chave privada nem o token.
`)
