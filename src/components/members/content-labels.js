/** Display labels for ContentSummary fields (members-api.md §2). */
export const kindLabels = { article: 'Article', video: 'Video', download: 'Guide' }

export const tierLabel = (tier) => (tier === 'premium' ? 'Premium' : tier === 'member' ? 'Member' : 'Members-only')
