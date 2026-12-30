// Package cbt is the learning engine for the CBT course's interactive lessons: the curriculum
// (curriculum.json: objectives mapped to DVSA's CBT syllabus, and the controls they teach), the
// question bank (bank.json), how a round is drawn and what a learner's answers say they know.
//
// It is a framework of its own (Framework). It knows nothing of the Pass Plan's areas, the test
// reports or the theory test, and nothing here reads or writes their records. It measures
// knowledge only: whether someone can do something on a bike is for their instructor to see, so
// every objective's practical status is PracticalNotAssessed and no answer can change it.
//
// The site imports curriculum.json too, so the lesson and the marking share one set of controls.
// It must never import bank.json, which has the answers.
package cbt

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"regexp"
	"slices"
	"strings"
	"sync"
)

// Framework is the only curriculum these objectives and answers belong to.
const Framework = "DVSA_CBT_GB"

// PracticalNotAssessed is every objective's practical status: an online answer can't change it.
const PracticalNotAssessed = "not_assessed"

const (
	// RoundSize is how many questions a round asks, each on a different objective.
	RoundSize = 5
	// MinVariations is the fewest questions an objective may have, so one can come back differently.
	MinVariations = 3
	options       = 4
)

// Kinds of round.
const (
	Baseline = "baseline" // before the lesson: what they know already. Never counts as recall.
	Practice = "practice" // on their own, without help
)

// Kinds of question.
const (
	Choice = "choice" // one of four answers
	Tap    = "tap"    // tap a control on the motorcycle
)

// Objective is one thing to know, traced to one requirement in the official syllabus.
type Objective struct {
	ID                 string   `json:"id"`
	Requirement        string   `json:"requirement"` // our mapping id (Dan's coverage matrix), not DVSA's
	Section            string   `json:"section"`
	Category           string   `json:"category"`
	OfficialItem       string   `json:"officialItem"` // the syllabus's own words for the control
	Control            string   `json:"control"`
	Title              string   `json:"title"`
	Outcome            string   `json:"outcome"`
	VehicleType        string   `json:"vehicleType"`
	Evidence           []string `json:"evidence"`
	Lesson             string   `json:"lesson"`
	Video              *string  `json:"video"`
	InstructorApproved bool     `json:"instructorApproved"`
}

// Control is one control on the motorcycle. Objective is nil for one that isn't assessed.
type Control struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Objective *string `json:"objective"`
	What      string  `json:"what"`
}

// Curriculum is curriculum.json (the parts the server needs).
type Curriculum struct {
	Framework  string      `json:"framework"`
	Version    string      `json:"version"`
	Section    string      `json:"section"`
	Objectives []Objective `json:"objectives"`
	Controls   []Control   `json:"controls"`
}

// Option is one answer; Why says why a wrong one is wrong.
type Option struct {
	Text string `json:"t"`
	Why  string `json:"why,omitempty"`
}

// Question is one question in the bank. A Choice question's first option is the right one; a Tap
// question's right answer is Control.
type Question struct {
	ID        string   `json:"id"`
	Objective string   `json:"objective"`
	Kind      string   `json:"kind"`
	Prompt    string   `json:"q"`
	Options   []Option `json:"a,omitempty"`
	Control   string   `json:"control,omitempty"`
	Explain   string   `json:"why"`
}

// Shown is a question as asked in one round, with its answer key: a copy, so a round never
// changes when the bank does. For a Tap question the options are control ids.
type Shown struct {
	ID        string   `json:"id"`
	Objective string   `json:"objective"`
	Kind      string   `json:"kind"`
	Prompt    string   `json:"prompt"`
	Options   []Option `json:"options"`
	Answer    int      `json:"answer"`
	Explain   string   `json:"explain"`
}

//go:embed curriculum.json
var curriculumJSON []byte

//go:embed bank.json
var bankJSON []byte

var load = sync.OnceValue(func() (out struct {
	cur  Curriculum
	bank []Question
}) {
	if err := json.Unmarshal(curriculumJSON, &out.cur); err != nil {
		panic(fmt.Errorf("cbt curriculum: %w", err))
	}
	dec := json.NewDecoder(bytes.NewReader(bankJSON))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&out.bank); err != nil {
		panic(fmt.Errorf("cbt bank: %w", err))
	}
	return out
})

// Current is the curriculum in this build.
func Current() Curriculum { return load().cur }

// Bank is every question in this build.
func Bank() []Question { return load().bank }

// IsObjective reports whether id is an objective in the curriculum.
func IsObjective(id string) bool {
	return slices.ContainsFunc(Current().Objectives, func(o Objective) bool { return o.ID == id })
}

var (
	objectiveID = regexp.MustCompile(`^CBT-([A-E][1-5])-[A-Z]+-\d{3}$`)
	requirement = regexp.MustCompile(`^([A-E][1-5])-[KPD]\d{2}$`)
	// Words that belong to the practical tests. None may appear in CBT material.
	testWords = regexp.MustCompile(`(?i)\b(DT1|DL25|module [12]|mod ?[12]|examiner|riding fault|serious fault|dangerous fault|pass mark)\b`)
)

// Validate checks the curriculum and bank: every objective is a CBT one, mapped to a syllabus
// section and a control; every question belongs to an objective and explains every wrong answer;
// each objective has enough variations; and nothing refers to the practical tests.
func Validate(c Curriculum, bank []Question) error {
	if c.Framework != Framework {
		return fmt.Errorf("framework %q, want %q", c.Framework, Framework)
	}
	controls := map[string]bool{}
	for _, x := range c.Controls {
		if controls[x.ID] || strings.TrimSpace(x.What) == "" {
			return fmt.Errorf("control %q: repeated or has no description", x.ID)
		}
		controls[x.ID] = true
	}
	count := map[string]int{}
	control := map[string]string{}
	for _, o := range c.Objectives {
		id, req := objectiveID.FindStringSubmatch(o.ID), requirement.FindStringSubmatch(o.Requirement)
		switch {
		case id == nil:
			return fmt.Errorf("objective %q: not a CBT objective id", o.ID)
		case req == nil || req[1] != o.Section || id[1] != o.Section:
			return fmt.Errorf("objective %q: not mapped to its syllabus section", o.ID)
		case o.OfficialItem == "" || o.Outcome == "":
			return fmt.Errorf("objective %q: no syllabus wording or outcome", o.ID)
		case !controls[o.Control]:
			return fmt.Errorf("objective %q: no control %q", o.ID, o.Control)
		case !slices.Contains(o.Evidence, "instructor_observed"):
			return fmt.Errorf("objective %q: B1 needs an instructor to see it", o.ID)
		}
		if _, dup := count[o.ID]; dup {
			return fmt.Errorf("objective %q: used twice", o.ID)
		}
		count[o.ID], control[o.ID] = 0, o.Control
	}
	for _, x := range c.Controls {
		if x.Objective != nil && control[*x.Objective] != x.ID {
			return fmt.Errorf("control %q: its objective teaches another control", x.ID)
		}
	}
	seen := map[string]bool{}
	for _, q := range bank {
		if _, ok := count[q.Objective]; !ok || seen[q.ID] || q.ID == "" {
			return fmt.Errorf("question %q: repeated, or objective %q unknown", q.ID, q.Objective)
		}
		seen[q.ID] = true
		count[q.Objective]++
		if q.Prompt == "" || q.Explain == "" {
			return fmt.Errorf("question %q: no prompt or explanation", q.ID)
		}
		text := q.Prompt + " " + q.Explain
		switch q.Kind {
		case Tap:
			if q.Control != control[q.Objective] || len(q.Options) != 0 {
				return fmt.Errorf("question %q: must be answered by its objective's control", q.ID)
			}
		case Choice:
			if len(q.Options) != options || q.Control != "" {
				return fmt.Errorf("question %q: %d options, want %d", q.ID, len(q.Options), options)
			}
			texts := map[string]bool{}
			for i, o := range q.Options {
				if o.Text == "" || texts[strings.ToLower(o.Text)] || (i > 0) != (o.Why != "") {
					return fmt.Errorf("question %q: option %d is empty, repeated or (if wrong) doesn't say why", q.ID, i+1)
				}
				texts[strings.ToLower(o.Text)] = true
				text += " " + o.Text + " " + o.Why
			}
		default:
			return fmt.Errorf("question %q: kind %q", q.ID, q.Kind)
		}
		if w := testWords.FindString(text); w != "" {
			return fmt.Errorf("question %q: refers to the practical tests (%q)", q.ID, w)
		}
	}
	for id, n := range count {
		if n < MinVariations {
			return fmt.Errorf("objective %q: %d questions, want at least %d", id, n, MinVariations)
		}
	}
	return nil
}

// Present is q as shown in a round: a Choice question's options in a random order, so the place of
// the right answer can't be learned; a Tap question's options are the controls.
func Present(q Question, rng *rand.Rand) Shown {
	s := Shown{ID: q.ID, Objective: q.Objective, Kind: q.Kind, Prompt: q.Prompt, Explain: q.Explain}
	if q.Kind == Tap {
		for i, c := range Current().Controls {
			s.Options = append(s.Options, Option{Text: c.ID, Why: fmt.Sprintf("You tapped the %s. %s", lowerFirst(c.Name), c.What)})
			if c.ID == q.Control {
				s.Answer = i
			}
		}
		return s
	}
	s.Options = slices.Clone(q.Options)
	order := rng.Perm(len(s.Options))
	for i, from := range order {
		s.Options[i] = q.Options[from]
		if from == 0 {
			s.Answer = i
		}
	}
	return s
}

func lowerFirst(s string) string { return strings.ToLower(s[:1]) + s[1:] }

// Draw picks a round: RoundSize questions on different objectives. First the ones last answered
// wrongly, then revision that's due, then objectives not asked yet, then the rest. Within an
// objective it asks the variation seen least, then longest ago, so a missed objective comes back
// as a different question. A baseline round is a random spread.
func Draw(kind string, st map[string]State, answers []Answer, rng *rand.Rand) []Question {
	type use struct{ times, last int }
	used := map[string]use{}
	for i, a := range answers {
		used[a.Question] = use{used[a.Question].times + 1, i + 1}
	}
	byObjective := map[string][]Question{}
	for _, q := range Bank() {
		byObjective[q.Objective] = append(byObjective[q.Objective], q)
	}
	objectives := slices.Clone(Current().Objectives)
	rng.Shuffle(len(objectives), func(i, j int) { objectives[i], objectives[j] = objectives[j], objectives[i] })
	if kind == Practice {
		slices.SortStableFunc(objectives, func(a, b Objective) int {
			x, y := st[a.ID], st[b.ID]
			if d := x.priority() - y.priority(); d != 0 {
				return d
			}
			return y.Misses - x.Misses
		})
	}
	var out []Question
	for _, o := range objectives[:min(RoundSize, len(objectives))] {
		qs := byObjective[o.ID]
		rng.Shuffle(len(qs), func(i, j int) { qs[i], qs[j] = qs[j], qs[i] })
		out = append(out, slices.MinFunc(qs, func(a, b Question) int {
			x, y := used[a.ID], used[b.ID]
			if x.times != y.times {
				return x.times - y.times
			}
			return x.last - y.last
		}))
	}
	return out
}
