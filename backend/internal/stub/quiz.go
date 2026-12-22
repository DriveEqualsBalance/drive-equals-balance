package stub

import (
	"math/rand/v2"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
)

// stubAttempt is a quiz attempt kept in memory.
type stubAttempt struct {
	scope     string
	questions []quiz.Question
	answers   map[string]int
	score     int
	startedAt time.Time
	finished  *time.Time
}

// StartQuiz draws from the embedded bank, with the real server's checks.
func (s *Server) StartQuiz(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		Scope string   `json:"scope"`
		Areas []string `json:"areas"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	areas, n, ok := quiz.Scope(in.Scope, in.Areas)
	if !ok {
		api.InvalidRequest(w)
		return
	}
	bank, err := quiz.Bank()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	pool := map[string][]quiz.Question{}
	for _, q := range bank {
		for _, a := range q.Areas {
			pool[a] = append(pool[a], q)
		}
	}
	drawn := quiz.Draw(pool, areas, n, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())))
	s.mu.Lock()
	s.attemptSeq++
	id := "qa_stub" + strconv.Itoa(s.attemptSeq)
	for old, a := range s.attempts { // an unfinished attempt at this scope is replaced
		if a.scope == in.Scope && a.finished == nil {
			delete(s.attempts, old)
		}
	}
	s.attempts[id] = &stubAttempt{scope: in.Scope, questions: drawn, answers: map[string]int{}, startedAt: s.now()}
	s.mu.Unlock()
	out := api.QuizAttempt{ID: id, Scope: in.Scope, PassMark: quiz.PassMark(n)}
	for _, q := range drawn {
		out.Questions = append(out.Questions, api.QuizQuestion{ID: q.ID, Prompt: q.Prompt, Options: quiz.Present(id, q)})
	}
	api.WriteJSON(w, http.StatusCreated, out)
}

// AnswerQuiz marks one answer, with the real server's checks.
func (s *Server) AnswerQuiz(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		Question string `json:"question"`
		Choice   *int   `json:"choice"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Choice == nil || *in.Choice < 0 || *in.Choice >= quiz.Options {
		api.InvalidRequest(w)
		return
	}
	id := r.PathValue("id")
	s.mu.Lock()
	defer s.mu.Unlock()
	a, ok := s.attempts[id]
	if !ok {
		api.NotFound(w)
		return
	}
	i := slices.IndexFunc(a.questions, func(q quiz.Question) bool { return q.ID == in.Question })
	if i < 0 {
		api.InvalidRequest(w)
		return
	}
	if _, done := a.answers[in.Question]; done {
		api.WriteError(w, http.StatusConflict, "already_answered", nil)
		return
	}
	q := a.questions[i]
	right := quiz.Shown(id, q.ID)
	a.answers[in.Question] = *in.Choice
	if *in.Choice == right {
		a.score++
	}
	finished := len(a.answers) == len(a.questions)
	if finished {
		now := s.now()
		a.finished = &now
	}
	api.WriteJSON(w, http.StatusOK, api.QuizResult{
		Correct: *in.Choice == right, Answer: right, Explain: q.Explain, Source: q.Source,
		Score: a.score, Answered: len(a.answers), Total: len(a.questions),
		Finished: finished, Passed: finished && a.score >= quiz.PassMark(len(a.questions)),
	})
}
