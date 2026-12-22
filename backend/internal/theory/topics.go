package theory

// Topic is one of the 14 topics of the motorcycle theory test. The titles are DVSA's topic names;
// the ids are ours.
type Topic struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

var topics = []Topic{
	{"alertness", "Alertness"},
	{"attitude", "Attitude"},
	{"safety-motorcycle", "Safety and your motorcycle"},
	{"safety-margins", "Safety margins"},
	{"hazard-awareness", "Hazard awareness"},
	{"vulnerable-road-users", "Vulnerable road users"},
	{"other-vehicles", "Other types of vehicle"},
	{"road-conditions", "Road conditions and motorcycle handling"},
	{"motorway-rules", "Motorway rules"},
	{"rules-of-the-road", "Rules of the road"},
	{"signs", "Road and traffic signs"},
	{"documents", "Essential documents"},
	{"incidents", "Incidents, accidents and emergencies"},
	{"loading", "Motorcycle loading"},
}

// Topics returns the 14 topics in DVSA's order.
func Topics() []Topic { return append([]Topic(nil), topics...) }

// IsTopic reports whether id is a topic id.
func IsTopic(id string) bool {
	for _, t := range topics {
		if t.ID == id {
			return true
		}
	}
	return false
}
