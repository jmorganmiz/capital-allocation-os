import { createPublicKey, verify, type JsonWebKey } from 'node:crypto'

const issuer = 'https://token.actions.githubusercontent.com'
const audience = 'https://getdealstash.com/api/cron/underwriting'
const workflow = 'jmorganmiz/capital-allocation-os/.github/workflows/underwriting-recovery.yml@refs/heads/main'

export async function isGitHubRecoveryToken(token: string): Promise<boolean> {
  if (!token.startsWith('eyJ') || token.length > 12000) return false
  const parts = token.split('.')
  if (parts.length !== 3 || parts.some((part) => !/^[\w-]+$/.test(part))) return false

  try {
    const [header, payload, signature] = parts
    const { alg, kid } = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'))
    if (alg !== 'RS256' || typeof kid !== 'string') return false

    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    const now = Math.floor(Date.now() / 1000)
    if (claims.iss !== issuer || claims.aud !== audience || claims.repository_id !== '1172885962'
      || claims.workflow_ref !== workflow || claims.ref !== 'refs/heads/main'
      || !['schedule', 'workflow_dispatch'].includes(claims.event_name)
      || !Number.isInteger(claims.exp) || claims.exp <= now || claims.exp > now + 600
      || !Number.isInteger(claims.nbf) || claims.nbf > now + 30) return false

    const response = await fetch(`${issuer}/.well-known/jwks`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(5000) })
    if (!response.ok) return false
    const { keys } = await response.json() as { keys: Array<JsonWebKey & { kid?: string }> }
    const jwk = keys.find((key) => key.kid === kid && key.kty === 'RSA')
    return Boolean(jwk && verify(
      'RSA-SHA256',
      Buffer.from(`${header}.${payload}`),
      createPublicKey({ key: jwk, format: 'jwk' }),
      Buffer.from(signature, 'base64url'),
    ))
  } catch {
    return false
  }
}
