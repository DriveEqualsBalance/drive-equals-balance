package cbt

import (
	"errors"
	"slices"
	"time"
)

// Given is one answer in a round. Choice is nil for "I'm not sure yet".
type Given struct {
	Choice  *int      `json:"choice"`
	Correct bool      `json:"correct"`
	At      time.Time `json:"at"`
}

// Round is a round as stored.
type Round struct {
	Kind      string
	Questions []Shown
	Answers   map[string]Given
}

var (
	ErrBadAnswer = errors.New("question not in this round, or no such option")
	ErrAnswered  = errors.New("already answered")
)

// Mark checks one answer and returns the question with the answer as recorded. Each question is
// answered once.
func (r Round) Mark(question string, choice *int, now time.Time) (Shown, Given, error) {
	i := slices.IndexFunc(r.Questions, func(q Shown) bool { return q.ID == question })
	if i < 0 {
		return Shown{}, Given{}, ErrBadAnswer
	}
	q := r.Questions[i]
	if choice != nil && (*choice < 0 || *choice >= len(q.Options)) {
		return Shown{}, Given{}, ErrBadAnswer
	}
	if _, done := r.Answers[question]; done {
		return Shown{}, Given{}, ErrAnswered
	}
	return q, Given{Choice: choice, Correct: choice != nil && *choice == q.Answer, At: now}, nil
}

// History is every answer in these rounds, oldest first.
func History(rounds []Round) []Answer {
	var out []Answer
	for _, r := range rounds {
		for _, q := range r.Questions {
			if g, ok := r.Answers[q.ID]; ok {
				out = append(out, Answer{Question: q.ID, Objective: q.Objective, Kind: r.Kind, Correct: g.Correct, Unsure: g.Choice == nil, At: g.At})
			}
		}
	}
	slices.SortStableFunc(out, func(a, b Answer) int { return a.At.Compare(b.At) })
	return out
}
