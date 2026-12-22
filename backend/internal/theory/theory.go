// Package theory holds the practice theory test's question bank and the rules for drawing and
// marking a test.
//
// The bank is the JSON files in bank/, one per topic, embedded in the binary and upserted into
// theory_questions by `go run . seed-theory`. Questions are written with the right answer first;
// Present shuffles the options for each attempt (the same way as the Pass Plan quizzes). An
// attempt keeps its own copy of every question as shown (Shown), so a result never changes when
// the bank is edited later.
package theory

import (
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"math/rand/v2"
	"path"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
)

const (
	// Size is how many questions a test asks.
	Size = 50
	// PassMark is how many must be right to pass.
	PassMark = 43
	// Duration is how long a test lasts.
	Duration = 57 * time.Minute
	// Grace is how long after the deadline answers are still saved, for requests in flight.
	Grace = 30 * time.Second
	// MinPerTopic and MaxPerTopic bound each topic's bank.
	MinPerTopic = 20
	MaxPerTopic = 40
	// fours is how many topics get 4 questions in a test (the rest get 3): 8*4 + 6*3 = 50.
	fours = Size - 3*14
)

// Question is one question in the bank. Options[0] is the right answer.
type Question struct {
	ID      string   `json:"id"`
	Topic   string   `json:"topic"`
	Prompt  string   `json:"q"`
	Options []string `json:"a"`
	Explain string   `json:"why"`
	Source  string   `json:"src"`
	Sign    string   `json:"sign,omitempty"`
	// Alt describes how the sign looks, never what it means (it's read out before the answers).
	Alt string `json:"alt,omitempty"`
}

// Shown is a question as it was shown in one attempt: the options in that attempt's order and
// Answer, the index of the right one among them.
type Shown struct {
	ID      string   `json:"id"`
	Topic   string   `json:"topic"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
	Sign    string   `json:"sign,omitempty"`
	Alt     string   `json:"alt,omitempty"`
	Answer  int      `json:"answer"`
	Explain string   `json:"explain"`
	Source  string   `json:"source"`
}

// TopicScore is how many of a topic's questions were right in a test.
type TopicScore struct {
	Topic string `json:"topic"`
	Right int    `json:"right"`
	Total int    `json:"total"`
}

//go:embed bank
var files embed.FS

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
	if err := Validate(all); err != nil {
		return nil, err
	}
	return all, nil
}

// Validate checks every question's shape and that every topic has MinPerTopic to MaxPerTopic
// questions.
func Validate(qs []Question) error {
	count := map[string]int{}
	seen := map[string]bool{}
	for _, q := range qs {
		switch {
		case q.ID == "" || len(q.ID) > 40 || strings.TrimSpace(q.ID) != q.ID:
			return fmt.Errorf("question %q: bad id", q.ID)
		case seen[q.ID]:
			return fmt.Errorf("question %q: id used twice", q.ID)
		case !IsTopic(q.Topic):
			return fmt.Errorf("question %q: unknown topic %q", q.ID, q.Topic)
		case strings.TrimSpace(q.Prompt) == "":
			return fmt.Errorf("question %q: no prompt", q.ID)
		case strings.TrimSpace(q.Explain) == "":
			return fmt.Errorf("question %q: no explanation", q.ID)
		case strings.TrimSpace(q.Source) == "":
			return fmt.Errorf("question %q: no source", q.ID)
		case len(q.Options) != quiz.Options:
			return fmt.Errorf("question %q: %d options, want %d", q.ID, len(q.Options), quiz.Options)
		case q.Sign != "" && (q.Sign != path.Base(q.Sign) || strings.Contains(q.Sign, "..") || strings.HasPrefix(q.Sign, ".")):
			return fmt.Errorf("question %q: sign %q must be a plain file name", q.ID, q.Sign)
		case (q.Sign == "") != (strings.TrimSpace(q.Alt) == ""):
			return fmt.Errorf("question %q: a sign needs alt text, and alt text needs a sign", q.ID)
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
		count[q.Topic]++
	}
	for _, t := range topics {
		if n := count[t.ID]; n < MinPerTopic || n > MaxPerTopic {
			return fmt.Errorf("topic %q has %d questions, want %d to %d", t.ID, n, MinPerTopic, MaxPerTopic)
		}
	}
	return nil
}

// Draw picks a test: 4 questions from 8 random topics and 3 from the other 6, preferring
// questions not in avoid (the member's last test), in a random order. pool maps a topic to its
// questions. It returns fewer than Size only if a topic has too few questions.
func Draw(pool map[string][]Question, avoid map[string]bool, rng *rand.Rand) []Question {
	order := Topics()
	rng.Shuffle(len(order), func(i, j int) { order[i], order[j] = order[j], order[i] })
	var out []Question
	for i, t := range order {
		n := 3
		if i < fours {
			n = 4
		}
		var fresh, seen []Question
		for _, q := range pool[t.ID] {
			if avoid[q.ID] {
				seen = append(seen, q)
			} else {
				fresh = append(fresh, q)
			}
		}
		rng.Shuffle(len(fresh), func(i, j int) { fresh[i], fresh[j] = fresh[j], fresh[i] })
		rng.Shuffle(len(seen), func(i, j int) { seen[i], seen[j] = seen[j], seen[i] })
		deck := append(fresh, seen...)
		out = append(out, deck[:min(n, len(deck))]...)
	}
	rng.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	return out
}

// Present is q as shown in one attempt: its options in that attempt's order (the same every time
// for the same attempt and question).
func Present(attemptID string, q Question) Shown {
	order := quiz.Shuffle(attemptID, q.ID, len(q.Options))
	opts := make([]string, len(order))
	answer := 0
	for shown, original := range order {
		opts[shown] = q.Options[original]
		if original == 0 {
			answer = shown
		}
	}
	return Shown{ID: q.ID, Topic: q.Topic, Prompt: q.Prompt, Options: opts, Sign: q.Sign, Alt: q.Alt,
		Answer: answer, Explain: q.Explain, Source: q.Source}
}

// Mark scores a test: answers maps a question id to the option chosen, as shown. Unanswered
// questions count as wrong. Topics are listed in Topics() order, only those asked.
func Mark(qs []Shown, answers map[string]int) (score int, scores []TopicScore) {
	by := map[string]*TopicScore{}
	for _, q := range qs {
		ts := by[q.Topic]
		if ts == nil {
			ts = &TopicScore{Topic: q.Topic}
			by[q.Topic] = ts
		}
		ts.Total++
		if choice, ok := answers[q.ID]; ok && choice == q.Answer {
			ts.Right++
			score++
		}
	}
	for _, t := range topics {
		if ts := by[t.ID]; ts != nil {
			scores = append(scores, *ts)
		}
	}
	return score, slices.Clip(scores)
}
