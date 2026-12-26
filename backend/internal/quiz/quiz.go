// Package quiz holds the Pass Plan quiz bank and the rules for drawing and marking quizzes.
//
// The bank is the JSON files in bank/, embedded in the binary and upserted into quiz_questions
// by `go run . seed-quiz`. Each question lists the Pass Plan areas (report item ids, areas.json)
// it belongs to; an area's bank is every question that lists it. Questions are written with the
// correct option first: Shuffle puts the options in a different order for each attempt, so the
// stored order is never what a rider sees.
package quiz

import (
	"embed"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"io/fs"
	"math/rand/v2"
	"path"
	"slices"
	"sort"
	"strings"
)

// Options is how many answers every question offers.
const Options = 4

// AreaSize is how many questions an area quiz asks.
const AreaSize = 10

// MinPerArea and MaxPerArea bound each area's bank, so a 10-question quiz is always a draw.
const (
	MinPerArea = 20
	MaxPerArea = 50
)

// SetCBT names the CBT course's own questions: only ones from cbtSources, never from the tests'
// report or the examiners' guidance. An empty set is the ordinary bank (Pass Plan, Module 1 and 2),
// which leaves out the questions written for CBT.
const SetCBT = "cbt"

// MinPerCBTArea is the fewest questions the CBT set may have for an area its course teaches.
const MinPerCBTArea = 12

// Sources of questions written for the CBT course alone.
const (
	sourceCBTSyllabus = "CBT syllabus"
	sourceATBManual   = "ATB manual"
)

var cbtSources = []string{"The Highway Code", "National riding standard", sourceCBTSyllabus, sourceATBManual}

// IsSet reports whether a start request may name this set.
func IsSet(set string) bool { return set == "" || set == SetCBT }

// InSet reports whether q may be asked in a quiz from this set.
func InSet(q Question, set string) bool {
	if set == SetCBT {
		return slices.Contains(cbtSources, q.Source)
	}
	return q.Source != sourceCBTSyllabus && q.Source != sourceATBManual
}

// Pool sorts a set's questions by area, for Draw.
func Pool(qs []Question, set string) map[string][]Question {
	pool := map[string][]Question{}
	for _, q := range qs {
		if !InSet(q, set) {
			continue
		}
		for _, a := range q.Areas {
			pool[a] = append(pool[a], q)
		}
	}
	return pool
}

// Final is the scope of the quiz across a whole plan.
const Final = "final"

// MaxFinalAreas is the most areas a final quiz may name (a plan has at most 59).
const MaxFinalAreas = 60

// Question is one multiple-choice question. Options[0] is the correct answer.
type Question struct {
	ID      string   `json:"id"`
	Areas   []string `json:"areas"`
	Prompt  string   `json:"q"`
	Options []string `json:"a"`
	Explain string   `json:"why"`
	Source  string   `json:"src"`
}

//go:embed bank/*.json areas.json
var files embed.FS

// Areas returns the Pass Plan area ids (src/lib/test-feedback-data.js), in report order.
func Areas() []string {
	raw, err := files.ReadFile("areas.json")
	if err != nil {
		panic(err)
	}
	var ids []string
	if err := json.Unmarshal(raw, &ids); err != nil {
		panic(err)
	}
	return ids
}

// IsArea reports whether id is a Pass Plan area.
func IsArea(id string) bool { return slices.Contains(Areas(), id) }

// Bank reads and validates every question in bank/*.json.
func Bank() ([]Question, error) {
	names, err := fs.Glob(files, "bank/*.json")
	if err != nil {
		return nil, err
	}
	sort.Strings(names)
	var all []Question
	for _, name := range names {
		raw, err := files.ReadFile(name)
		if err != nil {
			return nil, err
		}
		var qs []Question
		dec := json.NewDecoder(strings.NewReader(string(raw)))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&qs); err != nil {
			return nil, fmt.Errorf("%s: %w", path.Base(name), err)
		}
		all = append(all, qs...)
	}
	if err := Validate(all, Areas()); err != nil {
		return nil, err
	}
	return all, nil
}

// Validate checks every question's shape and that every area has MinPerArea to MaxPerArea
// questions, not counting the ones only the CBT course asks.
func Validate(qs []Question, areas []string) error {
	known := map[string]int{}
	for _, a := range areas {
		known[a] = 0
	}
	seen := map[string]bool{}
	for _, q := range qs {
		switch {
		case q.ID == "" || len(q.ID) > 40 || strings.TrimSpace(q.ID) != q.ID:
			return fmt.Errorf("question %q: bad id", q.ID)
		case seen[q.ID]:
			return fmt.Errorf("question %q: id used twice", q.ID)
		case strings.TrimSpace(q.Prompt) == "":
			return fmt.Errorf("question %q: no prompt", q.ID)
		case strings.TrimSpace(q.Explain) == "":
			return fmt.Errorf("question %q: no explanation", q.ID)
		case strings.TrimSpace(q.Source) == "":
			return fmt.Errorf("question %q: no source", q.ID)
		case len(q.Options) != Options:
			return fmt.Errorf("question %q: %d options, want %d", q.ID, len(q.Options), Options)
		case len(q.Areas) == 0:
			return fmt.Errorf("question %q: no areas", q.ID)
		}
		seen[q.ID] = true
		opts := map[string]bool{}
		for _, o := range q.Options {
			o = strings.ToLower(strings.TrimSpace(o))
			if o == "" || opts[o] {
				return fmt.Errorf("question %q: options must be distinct and non-empty", q.ID)
			}
			opts[o] = true
		}
		inQ := map[string]bool{}
		for _, a := range q.Areas {
			n, ok := known[a]
			if !ok {
				return fmt.Errorf("question %q: unknown area %q", q.ID, a)
			}
			if inQ[a] {
				return fmt.Errorf("question %q: area %q listed twice", q.ID, a)
			}
			inQ[a] = true
			if InSet(q, "") {
				n++
			}
			known[a] = n
		}
	}
	for _, a := range areas {
		if n := known[a]; n < MinPerArea || n > MaxPerArea {
			return fmt.Errorf("area %q has %d questions, want %d to %d", a, n, MinPerArea, MaxPerArea)
		}
	}
	return nil
}

// FinalSize is how many questions the final quiz asks for a plan of n areas: 3 per area, at
// least 10 and at most 40.
func FinalSize(n int) int { return min(max(3*n, 10), 40) }

// PassMark is how many of n questions must be right to pass: 80%, rounded up.
func PassMark(n int) int { return (n*4 + 4) / 5 }

// Shuffle is the order a question's options are shown in for one attempt: shown[i] is the index
// into Question.Options. It's the same every time for the same attempt and question.
func Shuffle(attemptID, questionID string, n int) []int {
	h := fnv.New64a()
	h.Write([]byte(attemptID))
	h.Write([]byte{0})
	h.Write([]byte(questionID))
	seed := h.Sum64()
	rng := rand.New(rand.NewPCG(seed, seed^0x9e3779b97f4a7c15))
	return rng.Perm(n)
}

// Shown is the index the correct answer (Options[0]) is shown at in an attempt.
func Shown(attemptID, questionID string) int {
	return slices.Index(Shuffle(attemptID, questionID, Options), 0)
}

// Draw picks n distinct questions for the given areas, taking one area at a time in a random
// order so every area is asked about, and more than once each when there are few areas. pool maps
// an area to its questions. It returns fewer than n only if the pool runs out.
func Draw(pool map[string][]Question, areas []string, n int, rng *rand.Rand) []Question {
	order := slices.Clone(areas)
	rng.Shuffle(len(order), func(i, j int) { order[i], order[j] = order[j], order[i] })
	decks := map[string][]Question{}
	for _, a := range order {
		deck := slices.Clone(pool[a])
		rng.Shuffle(len(deck), func(i, j int) { deck[i], deck[j] = deck[j], deck[i] })
		decks[a] = deck
	}
	used := map[string]bool{}
	var out []Question
	for len(out) < n {
		added := false
		for _, a := range order {
			if len(out) == n {
				break
			}
			for len(decks[a]) > 0 {
				q := decks[a][0]
				decks[a] = decks[a][1:]
				if !used[q.ID] {
					used[q.ID] = true
					out = append(out, q)
					added = true
					break
				}
			}
		}
		if !added {
			break
		}
	}
	rng.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	return out
}

// Present is a question as a rider sees it in one attempt: the options in that attempt's order.
func Present(attemptID string, q Question) []string {
	order := Shuffle(attemptID, q.ID, len(q.Options))
	out := make([]string, len(order))
	for shown, original := range order {
		out[shown] = q.Options[original]
	}
	return out
}

// Scope checks a start request: an area id (areas must be empty) or Final with 1 to
// MaxFinalAreas distinct known areas. It returns the areas to draw from and how many questions
// to ask, or ok false.
func Scope(scope string, areas []string) (draw []string, n int, ok bool) {
	if scope != Final {
		if len(areas) != 0 || !IsArea(scope) {
			return nil, 0, false
		}
		return []string{scope}, AreaSize, true
	}
	if len(areas) == 0 || len(areas) > MaxFinalAreas {
		return nil, 0, false
	}
	seen := map[string]bool{}
	for _, a := range areas {
		if seen[a] || !IsArea(a) {
			return nil, 0, false
		}
		seen[a] = true
	}
	return areas, FinalSize(len(areas)), true
}
