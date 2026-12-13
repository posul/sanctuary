import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider'

export interface Env {
  DB: D1Database
  FILES: R2Bucket
  KV: KVNamespace
  /** Same namespace as KV; the OAuth provider keeps Claude connector clients, grants and tokens there. */
  OAUTH_KV: KVNamespace
  /** Injected by OAuthProvider for the non-MCP handler. */
  OAUTH_PROVIDER: OAuthHelpers
  ASSETS: Fetcher
  APP_ENV?: string
  /** "on" lets connections that ticked "Allow changes" use the MCP write tools. */
  MCP_WRITES?: string
  /** Cloudflare Access: https://<team>.cloudflareaccess.com and the application's AUD tag. Both set = tokens checked. */
  ACCESS_TEAM_DOMAIN?: string
  ACCESS_AUD?: string
  /** In-app Claude features (secret). Without it those features say they are off. */
  ANTHROPIC_API_KEY?: string
}

export type AppEnv = { Bindings: Env; Variables: { personId: number; isAdmin: boolean } }
