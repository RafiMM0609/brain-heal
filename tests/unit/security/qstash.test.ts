// @vitest-environment node
import crypto from 'node:crypto'
import { describe, it, expect } from 'vitest'
import { verifyQStashSignature } from '~/server/utils/pushScheduler'

function signQStashJwt(
  payload: Record<string, unknown>,
  key: string,
  header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }
): string {
  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url')
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sigB64 = crypto
    .createHmac('sha256', key)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url')
  return `${headerB64}.${payloadB64}.${sigB64}`
}

describe('verifyQStashSignature', () => {
  const currentKey = 'qstash_current_secret_key'
  const nextKey = 'qstash_next_secret_key'
  const rawBody = JSON.stringify({ userId: 'user_1', targetEndTimestamp: 9999999999999 })
  const bodyHash = crypto.createHash('sha256').update(rawBody).digest('base64url')
  const now = 1_800_000_000

  it('accepts a valid HS256 JWT signed with current or next key', () => {
    const token = signQStashJwt(
      {
        iss: 'Upstash',
        sub: 'https://heal.zeroman.my.id/api/push/dispatch',
        exp: now + 300,
        nbf: now - 5,
        body: bodyHash
      },
      nextKey
    )

    expect(
      verifyQStashSignature({
        signature: token,
        rawBody,
        expectedUrl: 'https://heal.zeroman.my.id/api/push/dispatch',
        signingKeys: [currentKey, nextKey],
        nowSeconds: now
      })
    ).toBe(true)
  })

  it('rejects expired tokens, tampered bodies, wrong paths, and invalid keys', () => {
    const expired = signQStashJwt(
      { iss: 'Upstash', sub: 'https://heal.zeroman.my.id/api/push/dispatch', exp: now - 1, body: bodyHash },
      currentKey
    )
    expect(
      verifyQStashSignature({ signature: expired, rawBody, signingKeys: [currentKey], nowSeconds: now })
    ).toBe(false)

    const valid = signQStashJwt(
      { iss: 'Upstash', sub: 'https://heal.zeroman.my.id/api/push/dispatch', exp: now + 300, body: bodyHash },
      currentKey
    )
    expect(
      verifyQStashSignature({
        signature: valid,
        rawBody: '{"userId":"attacker"}',
        signingKeys: [currentKey],
        nowSeconds: now
      })
    ).toBe(false)

    expect(
      verifyQStashSignature({
        signature: valid,
        rawBody,
        expectedUrl: 'https://heal.zeroman.my.id/api/other',
        signingKeys: [currentKey],
        nowSeconds: now
      })
    ).toBe(false)

    expect(
      verifyQStashSignature({
        signature: valid,
        rawBody,
        signingKeys: ['wrong_key'],
        nowSeconds: now
      })
    ).toBe(false)
  })
})
