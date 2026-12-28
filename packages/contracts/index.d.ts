export interface Readiness {
  status: 'ready' | 'unavailable'
  checks: { database: boolean; storage: boolean }
}
