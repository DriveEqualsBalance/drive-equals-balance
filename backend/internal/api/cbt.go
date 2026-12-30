package api

import (
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/cbt"
)

// CbtQuestion is a question as asked: no answer, and no objective (its name would give it away).
// For kind "tap" the options are control ids.
type CbtQuestion struct {
	ID      string   `json:"id"`
	Kind    string   `json:"kind"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
}

// CbtRound is a round just started (POST /api/cbt/rounds).
type CbtRound struct {
	ID        string        `json:"id"`
	Kind      string        `json:"kind"`
	Questions []CbtQuestion `json:"questions"`
}

// CbtResult is one marked answer. ChosenWhy says why a wrong choice is wrong.
type CbtResult struct {
	Correct   bool         `json:"correct"`
	Unsure    bool         `json:"unsure"`
	Answer    int          `json:"answer"`
	Explain   string       `json:"explain"`
	ChosenWhy string       `json:"chosenWhy"`
	Help      string       `json:"help"` // "", "look_again" or "support"; never in a baseline round
	Objective CbtObjective `json:"objective"`
	Score     int          `json:"score"`
	Answered  int          `json:"answered"`
	Total     int          `json:"total"`
	Finished  bool         `json:"finished"`
}

// CbtObjective is what the member's answers say about one objective. Practical is always
// "not_assessed": only an instructor can judge that.
type CbtObjective struct {
	ID            string     `json:"id"`
	Status        string     `json:"status"`
	Practical     string     `json:"practical"`
	Attempts      int        `json:"attempts"`
	Correct       int        `json:"correct"`
	Incorrect     int        `json:"incorrect"`
	Unsure        int        `json:"unsure"`
	Misses        int        `json:"misses"`
	Recalls       int        `json:"recalls"`
	LastAttempt   *time.Time `json:"lastAttempt"`
	NextReview    *time.Time `json:"nextReview"`
	AskInstructor bool       `json:"askInstructor"`
}

// CbtProgress is GET /api/cbt/progress.
type CbtProgress struct {
	Framework  string         `json:"framework"`
	Baseline   bool           `json:"baseline"` // whether they've answered a baseline question
	Objectives []CbtObjective `json:"objectives"`
}

// NewCbtRound hides a round's answers.
func NewCbtRound(id, kind string, qs []cbt.Shown) CbtRound {
	out := CbtRound{ID: id, Kind: kind, Questions: make([]CbtQuestion, len(qs))}
	for i, q := range qs {
		opts := make([]string, len(q.Options))
		for j, o := range q.Options {
			opts[j] = o.Text
		}
		out.Questions[i] = CbtQuestion{ID: q.ID, Kind: q.Kind, Prompt: q.Prompt, Options: opts}
	}
	return out
}

// NewCbtObjective is an objective's state as the API sends it.
func NewCbtObjective(id string, s cbt.State) CbtObjective {
	return CbtObjective{ID: id, Status: s.Status, Practical: cbt.PracticalNotAssessed, Attempts: s.Attempts, Correct: s.Correct,
		Incorrect: s.Incorrect, Unsure: s.Unsure, Misses: s.Misses, Recalls: s.Recalls,
		LastAttempt: s.LastAttempt, NextReview: s.NextReview, AskInstructor: s.AskInstructor}
}

// NewCbtProgress is every objective's state, in the curriculum's order.
func NewCbtProgress(answers []cbt.Answer, explored map[string]bool, now time.Time) CbtProgress {
	st := cbt.Progress(answers, explored, now)
	out := CbtProgress{Framework: cbt.Framework, Objectives: []CbtObjective{}}
	for _, a := range answers {
		out.Baseline = out.Baseline || a.Kind == cbt.Baseline
	}
	for _, o := range cbt.Current().Objectives {
		out.Objectives = append(out.Objectives, NewCbtObjective(o.ID, st[o.ID]))
	}
	return out
}

// NewCbtResult is a marked answer; r already includes it, and s is the objective's state after it.
func NewCbtResult(r cbt.Round, q cbt.Shown, g cbt.Given, s cbt.State) CbtResult {
	out := CbtResult{Correct: g.Correct, Unsure: g.Choice == nil, Answer: q.Answer, Explain: q.Explain,
		Objective: NewCbtObjective(q.Objective, s), Answered: len(r.Answers), Total: len(r.Questions), Finished: len(r.Answers) == len(r.Questions)}
	if g.Choice != nil && !g.Correct {
		out.ChosenWhy = q.Options[*g.Choice].Why
	}
	if r.Kind == cbt.Practice && !g.Correct {
		out.Help = s.Help()
	}
	for _, a := range r.Answers {
		if a.Correct {
			out.Score++
		}
	}
	return out
}
