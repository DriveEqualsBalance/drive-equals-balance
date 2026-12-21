package api

import (
	"encoding/json"
	"time"
)

// JSON shapes from members-api.md §2.

// User is the public view of an account.
type User struct {
	ID            string  `json:"id"`
	Email         string  `json:"email"`
	Name          *string `json:"name"`
	EmailVerified bool    `json:"emailVerified"`
	// Alpha: in the alpha group (Neon Auth role alpha), so the site shows Alpha features. Display only.
	Alpha     bool   `json:"alpha"`
	CreatedAt string `json:"createdAt"`
}

// ContentSummary is one catalogue entry. It never carries bodies or media keys.
type ContentSummary struct {
	Slug         string `json:"slug"`
	Title        string `json:"title"`
	Summary      string `json:"summary"`
	Kind         string `json:"kind"`
	RequiredTier string `json:"requiredTier"`
	Locked       bool   `json:"locked"`
	Completed    bool   `json:"completed"`
}

// Media describes the media of a video or download. Media hosting is deferred, so Available is false.
type Media struct {
	Type      string `json:"type"`
	Available bool   `json:"available"`
}

// ContentDetail is ContentSummary plus the body (articles) or media (video, download).
type ContentDetail struct {
	ContentSummary
	BodyHTML *string `json:"bodyHtml"`
	Media    *Media  `json:"media"`
}

// Progress is the response of PUT /api/progress/{slug}.
type Progress struct {
	Slug      string `json:"slug"`
	Completed bool   `json:"completed"`
	UpdatedAt string `json:"updatedAt"`
}

// PassPlan is the response of GET and PUT /api/pass-plan. State is the planner's saved state,
// stored as sent; State and UpdatedAt are null when the member has saved nothing yet.
type PassPlan struct {
	State     json.RawMessage `json:"state"`
	UpdatedAt *string         `json:"updatedAt"`
}

// PassPlanMaxStateBytes caps a saved Pass Plan's state (the planner's own state is under 8 KB).
const PassPlanMaxStateBytes = 12 << 10

// Time formats t as RFC 3339 UTC (seconds precision).
func Time(t time.Time) string { return t.UTC().Format(time.RFC3339) }

// TimePtr formats t, or returns nil for the zero time.
func TimePtr(t time.Time) *string {
	if t.IsZero() {
		return nil
	}
	s := Time(t)
	return &s
}

// QuizQuestion is a question as shown in an attempt: no answer.
type QuizQuestion struct {
	ID      string   `json:"id"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
}

// QuizAttempt is the response of POST /api/quiz/attempts.
type QuizAttempt struct {
	ID        string         `json:"id"`
	Scope     string         `json:"scope"`
	PassMark  int            `json:"passMark"`
	Questions []QuizQuestion `json:"questions"`
}

// QuizResult is the response of POST /api/quiz/attempts/{id}/answers: whether the answer was
// right, which option was (as shown in this attempt), why, and the attempt's running score.
type QuizResult struct {
	Correct  bool   `json:"correct"`
	Answer   int    `json:"answer"`
	Explain  string `json:"explain"`
	Source   string `json:"source"`
	Score    int    `json:"score"`
	Answered int    `json:"answered"`
	Total    int    `json:"total"`
	Finished bool   `json:"finished"`
	Passed   bool   `json:"passed"`
}
