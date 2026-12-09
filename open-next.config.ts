import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import kvIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache'
import memoryQueue from '@opennextjs/cloudflare/overrides/queue/memory-queue'
import d1NextTagCache from '@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache'

/**
 * Configuration OpenNext pour Cloudflare Workers (cache activé le 2026-12-09) :
 *  - pages et requêtes déjà construites gardées dans Workers KV (binding NEXT_INC_CACHE_KV) ;
 *  - invalidation par tags dans D1 (binding NEXT_TAG_CACHE_D1) : le webhook Sanity
 *    appelle revalidateTag() et la page est reconstruite à la visite suivante ;
 *  - file de revalidation en mémoire (suffisant pour ce trafic).
 * Ressources gratuites, sans carte bancaire. Avant : ~1 à 2,7 s de réponse par page.
 */
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  tagCache: d1NextTagCache,
  queue: memoryQueue,
})
