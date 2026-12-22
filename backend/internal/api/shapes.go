package api

import (
	"encoding/json"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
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

// TheoryQuestion is a theory test question as shown during a test: no answer key.
type TheoryQuestion struct {
	ID      string   `json:"id"`
	Topic   string   `json:"topic"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
	Sign    string   `json:"sign,omitempty"`
	Alt     string   `json:"alt,omitempty"`
}

// TheoryStudy is one topic to study (GET /api/theory/topics/{topic}): every question in it, in a
// random order with its options shuffled, each with its answer, why and source, so the page can
// say straight away whether a choice was right. Nothing is saved.
type TheoryStudy struct {
	Topic     string         `json:"topic"`
	Title     string         `json:"title"`
	Questions []theory.Shown `json:"questions"`
}

// TheoryAttempt is a theory test in progress (POST /api/theory/attempts, GET .../current). Now is
// the server's clock, so the browser can show the time left whatever its own clock says.
type TheoryAttempt struct {
	ID        string           `json:"id"`
	StartedAt time.Time        `json:"startedAt"`
	Deadline  time.Time        `json:"deadline"`
	Now       time.Time        `json:"now"`
	PassMark  int              `json:"passMark"`
	Questions []TheoryQuestion `json:"questions"`
	Answers   map[string]int   `json:"answers"`
	Flags     []string         `json:"flags"`
}

// TheoryReview is one question of a finished test: as shown, with the answer, why and what the
// member chose (null if unanswered).
type TheoryReview struct {
	theory.Shown
	Choice *int `json:"choice"`
}

// TheoryResult is a finished theory test (POST .../finish, GET .../latest). TimedOut: finished at
// or after the deadline.
type TheoryResult struct {
	ID         string              `json:"id"`
	Score      int                 `json:"score"`
	Total      int                 `json:"total"`
	PassMark   int                 `json:"passMark"`
	Passed     bool                `json:"passed"`
	TimedOut   bool                `json:"timedOut"`
	FinishedAt time.Time           `json:"finishedAt"`
	Topics     []theory.TopicScore `json:"topics"`
	Questions  []TheoryReview      `json:"questions"`
}

// QuizSummary is one quiz in a member's history: a Pass Plan quiz (GET /api/quiz/attempts, finished
// only) or a theory topic quiz (GET /api/theory/progress, where one left part-way that can no longer
// be passed is listed too, as a fail with Finished false).
type QuizSummary struct {
	ID         string     `json:"id"`
	Score      int        `json:"score"`
	Total      int        `json:"total"`
	Answered   int        `json:"answered"`
	Passed     bool       `json:"passed"`
	Finished   bool       `json:"finished"`
	StartedAt  time.Time  `json:"startedAt"`
	FinishedAt *time.Time `json:"finishedAt"`
}

// QuizHistory is GET /api/quiz/attempts?scope=: a scope's finished quizzes, newest first.
type QuizHistory struct {
	Attempts []QuizSummary `json:"attempts"`
}

// TheoryQuiz is a topic quiz just started (POST /api/theory/quizzes): no answers.
type TheoryQuiz struct {
	ID        string           `json:"id"`
	Topic     string           `json:"topic"`
	Title     string           `json:"title"`
	PassMark  int              `json:"passMark"`
	Questions []TheoryQuestion `json:"questions"`
}

// TheoryTopicProgress is a member's record on one topic: Streak is the quizzes passed in a row,
// newest back; Proficient once it reaches Target. Taken and Passed count every quiz; Quizzes is
// the newest few.
type TheoryTopicProgress struct {
	Topic      string        `json:"topic"`
	Title      string        `json:"title"`
	Streak     int           `json:"streak"`
	Target     int           `json:"target"`
	Proficient bool          `json:"proficient"`
	Taken      int           `json:"taken"`
	Passed     int           `json:"passed"`
	Quizzes    []QuizSummary `json:"quizzes"`
}

// TheoryTestSummary is one finished practice test in a member's history.
type TheoryTestSummary struct {
	ID         string    `json:"id"`
	Score      int       `json:"score"`
	Total      int       `json:"total"`
	Passed     bool      `json:"passed"`
	TimedOut   bool      `json:"timedOut"`
	FinishedAt time.Time `json:"finishedAt"`
}

// TheoryProgress is GET /api/theory/progress: every topic (in the DVSA's order) and the member's
// finished tests, newest first.
type TheoryProgress struct {
	Topics []TheoryTopicProgress `json:"topics"`
	Tests  []TheoryTestSummary   `json:"tests"`
}
