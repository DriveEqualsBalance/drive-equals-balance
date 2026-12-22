/**
 * The theory test's 14 topics: id -> DVSA's title, in DVSA's order (Go's theory.Topics in
 * backend/internal/theory/topics.go). Plain data, so server-rendered pages can import it.
 */
export const TOPIC_TITLES = {
  alertness: 'Alertness',
  attitude: 'Attitude',
  'safety-motorcycle': 'Safety and your motorcycle',
  'safety-margins': 'Safety margins',
  'hazard-awareness': 'Hazard awareness',
  'vulnerable-road-users': 'Vulnerable road users',
  'other-vehicles': 'Other types of vehicle',
  'road-conditions': 'Road conditions and motorcycle handling',
  'motorway-rules': 'Motorway rules',
  'rules-of-the-road': 'Rules of the road',
  signs: 'Road and traffic signs',
  documents: 'Essential documents',
  incidents: 'Incidents, accidents and emergencies',
  loading: 'Motorcycle loading',
}

/** The 14 topic ids, in order. */
export const TOPIC_IDS = Object.keys(TOPIC_TITLES)
