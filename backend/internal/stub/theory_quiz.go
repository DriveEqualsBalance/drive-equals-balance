package stub

import (
	"math/rand/v2"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
)

// stubTopicQuiz is a theory topic quiz kept in memory, with the real server's rules.
type stubTopicQuiz struct {
	id, topic  string
	questions  []theory.Shown
	answers    map[string]int
	score      int
	startedAt  time.Time
	finishedAt *time.Time
}

func (q *stubTopicQuiz) summary() (api.QuizSummary, bool) {
	passed, failed := theory.QuizOutcome(q.score, len(q.answers))
	counted := q.finishedAt != nil || failed
	return api.QuizSummary{ID: q.id, Score: q.score, Total: len(q.questions), Answered: len(q.answers), Passed: passed,
		Finished: q.finishedAt != nil, StartedAt: q.startedAt, FinishedAt: q.finishedAt}, counted
}

func stubTopicTitle(topic string) string {
	for _, t := range theory.Topics() {
		if t.ID == topic {
			return t.Title
		}
	}
	return ""
}

// StartTopicQuiz draws 10 of a topic's questions from the embedded bank.
func (s *Server) StartTopicQuiz(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		Topic string `json:"topic"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	title := stubTopicTitle(in.Topic)
	if title == "" {
		api.NotFound(w)
		return
	}
	bank, err := theory.Bank()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	var pool []theory.Question
	for _, q := range bank {
		if q.Topic == in.Topic {
			pool = append(pool, q)
		}
	}
	rand.Shuffle(len(pool), func(i, j int) { pool[i], pool[j] = pool[j], pool[i] })
	s.mu.Lock()
	defer s.mu.Unlock()
	s.attemptSeq++
	q := &stubTopicQuiz{id: "tq_stub" + strconv.Itoa(s.attemptSeq), topic: in.Topic, answers: map[string]int{}, startedAt: s.now()}
	for _, x := range pool[:theory.QuizSize] {
		q.questions = append(q.questions, theory.Present(q.id, x))
	}
	s.topicQuizzes = slices.DeleteFunc(s.topicQuizzes, func(o *stubTopicQuiz) bool {
		_, failed := theory.QuizOutcome(o.score, len(o.answers))
		return o.topic == in.Topic && o.finishedAt == nil && !failed
	})
	s.topicQuizzes = append([]*stubTopicQuiz{q}, s.topicQuizzes...)
	out := api.TheoryQuiz{ID: q.id, Topic: in.Topic, Title: title, PassMark: theory.QuizPassMark}
	for _, x := range q.questions {
		out.Questions = append(out.Questions, api.TheoryQuestion{ID: x.ID, Topic: x.Topic, Prompt: x.Prompt, Options: x.Options, Sign: x.Sign, Alt: x.Alt})
	}
	api.WriteJSON(w, http.StatusCreated, out)
}

// AnswerTopicQuiz marks one answer, with the real server's checks.
func (s *Server) AnswerTopicQuiz(w http.ResponseWriter, r *http.Request) {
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
	s.mu.Lock()
	defer s.mu.Unlock()
	i := slices.IndexFunc(s.topicQuizzes, func(q *stubTopicQuiz) bool { return q.id == r.PathValue("id") })
	if i < 0 {
		api.NotFound(w)
		return
	}
	q := s.topicQuizzes[i]
	j := slices.IndexFunc(q.questions, func(x theory.Shown) bool { return x.ID == in.Question })
	if j < 0 {
		api.InvalidRequest(w)
		return
	}
	if _, done := q.answers[in.Question]; done {
		api.WriteError(w, http.StatusConflict, "already_answered", nil)
		return
	}
	asked := q.questions[j]
	q.answers[in.Question] = *in.Choice
	if *in.Choice == asked.Answer {
		q.score++
	}
	finished := len(q.answers) == len(q.questions)
	if finished {
		now := s.now()
		q.finishedAt = &now
	}
	passed, _ := theory.QuizOutcome(q.score, len(q.answers))
	api.WriteJSON(w, http.StatusOK, api.QuizResult{Correct: *in.Choice == asked.Answer, Answer: asked.Answer, Explain: asked.Explain,
		Source: asked.Source, Score: q.score, Answered: len(q.answers), Total: len(q.questions), Finished: finished, Passed: passed})
}

// TheoryProgress returns every topic's run and quizzes, and the finished tests.
func (s *Server) TheoryProgress(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	out := api.TheoryProgress{Topics: []api.TheoryTopicProgress{}, Tests: []api.TheoryTestSummary{}}
	for _, t := range theory.Topics() {
		p := api.TheoryTopicProgress{Topic: t.ID, Title: t.Title, Target: theory.ProficientRun, Quizzes: []api.QuizSummary{}}
		var results []bool
		for _, q := range s.topicQuizzes {
			if q.topic != t.ID {
				continue
			}
			sum, counted := q.summary()
			if !counted {
				continue
			}
			results = append(results, sum.Passed)
			p.Taken++
			if sum.Passed {
				p.Passed++
			}
			if len(p.Quizzes) < 20 {
				p.Quizzes = append(p.Quizzes, sum)
			}
		}
		p.Streak = theory.Streak(results)
		p.Proficient = p.Streak >= theory.ProficientRun
		out.Topics = append(out.Topics, p)
	}
	for _, t := range s.theoryDone {
		out.Tests = append(out.Tests, api.TheoryTestSummary{ID: t.id, Score: t.score, Total: len(t.questions),
			Passed: t.score >= theory.PassMark, TimedOut: !t.finishedAt.Before(t.deadline), FinishedAt: *t.finishedAt})
	}
	api.WriteJSON(w, http.StatusOK, out)
}

// GetTheory returns one finished test, or 404.
func (s *Server) GetTheory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, t := range s.theoryDone {
		if t.id == r.PathValue("id") {
			api.WriteJSON(w, http.StatusOK, t.result())
			return
		}
	}
	api.NotFound(w)
}

// QuizHistory lists a scope's finished Pass Plan quizzes, newest first.
func (s *Server) QuizHistory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	scope := r.URL.Query().Get("scope")
	if scope != quiz.Final && !quiz.IsArea(scope) {
		api.InvalidRequest(w)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	out := api.QuizHistory{Attempts: []api.QuizSummary{}}
	for id, a := range s.attempts {
		if a.scope != scope || a.finished == nil {
			continue
		}
		n := len(a.questions)
		out.Attempts = append(out.Attempts, api.QuizSummary{ID: id, Score: a.score, Total: n, Answered: len(a.answers),
			Passed: a.score >= quiz.PassMark(n), Finished: true, StartedAt: a.startedAt, FinishedAt: a.finished})
	}
	slices.SortFunc(out.Attempts, func(x, y api.QuizSummary) int { return y.FinishedAt.Compare(*x.FinishedAt) })
	api.WriteJSON(w, http.StatusOK, out)
}
