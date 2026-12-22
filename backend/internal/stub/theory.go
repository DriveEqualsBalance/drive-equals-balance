package stub

import (
	"errors"
	"math/rand/v2"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
)

// stubTheory is a theory test kept in memory, with the real server's rules.
type stubTheory struct {
	id                  string
	questions           []theory.Shown
	answers             map[string]int
	flags               []string
	startedAt, deadline time.Time
	finishedAt          *time.Time
	score               int
	topics              []theory.TopicScore
}

func (t *stubTheory) attempt(now time.Time) api.TheoryAttempt {
	out := api.TheoryAttempt{ID: t.id, StartedAt: t.startedAt, Deadline: t.deadline, Now: now, PassMark: theory.PassMark,
		Answers: map[string]int{}, Flags: slices.Clone(t.flags)}
	if out.Flags == nil {
		out.Flags = []string{}
	}
	for k, v := range t.answers {
		out.Answers[k] = v
	}
	for _, q := range t.questions {
		out.Questions = append(out.Questions, api.TheoryQuestion{ID: q.ID, Topic: q.Topic, Prompt: q.Prompt, Options: q.Options, Sign: q.Sign, Alt: q.Alt})
	}
	return out
}

func (t *stubTheory) result() api.TheoryResult {
	out := api.TheoryResult{ID: t.id, Score: t.score, Total: len(t.questions), PassMark: theory.PassMark,
		Passed: t.score >= theory.PassMark, FinishedAt: *t.finishedAt, TimedOut: !t.finishedAt.Before(t.deadline), Topics: t.topics}
	for _, q := range t.questions {
		r := api.TheoryReview{Shown: q}
		if c, ok := t.answers[q.ID]; ok {
			r.Choice = &c
		}
		out.Questions = append(out.Questions, r)
	}
	return out
}

// StartTheory draws a test from the embedded bank and replaces any unfinished one.
func (s *Server) StartTheory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct{}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	bank, err := theory.Bank()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	pool := map[string][]theory.Question{}
	for _, q := range bank {
		pool[q.Topic] = append(pool[q.Topic], q)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	avoid := map[string]bool{}
	if s.theoryLast != nil {
		for _, q := range s.theoryLast.questions {
			avoid[q.ID] = true
		}
	}
	s.attemptSeq++
	id := "ta_stub" + strconv.Itoa(s.attemptSeq)
	now := s.now()
	t := &stubTheory{id: id, answers: map[string]int{}, flags: []string{}, startedAt: now, deadline: now.Add(theory.Duration)}
	for _, q := range theory.Draw(pool, avoid, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))) {
		t.questions = append(t.questions, theory.Present(id, q))
	}
	s.theoryCurrent = t
	api.WriteJSON(w, http.StatusCreated, t.attempt(now))
}

// CurrentTheory returns the unfinished test, or 404.
func (s *Server) CurrentTheory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.theoryCurrent == nil {
		api.NotFound(w)
		return
	}
	api.WriteJSON(w, http.StatusOK, s.theoryCurrent.attempt(s.now()))
}

// LatestTheory returns the last finished test, or 404.
func (s *Server) LatestTheory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.theoryLast == nil {
		api.NotFound(w)
		return
	}
	api.WriteJSON(w, http.StatusOK, s.theoryLast.result())
}

// theoryByID finds the demo member's test by id (unfinished or last finished). s.mu is held.
func (s *Server) theoryByID(id string) *stubTheory {
	for _, t := range []*stubTheory{s.theoryCurrent, s.theoryLast} {
		if t != nil && t.id == id {
			return t
		}
	}
	return nil
}

var errStubUnanswered = errors.New("unanswered")

// SaveTheoryAnswer saves a choice (or clears it) and the flag, until the deadline plus grace.
func (s *Server) SaveTheoryAnswer(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		Choice  *int `json:"choice"`
		Flagged bool `json:"flagged"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Choice != nil && (*in.Choice < 0 || *in.Choice >= quiz.Options) {
		api.InvalidRequest(w)
		return
	}
	qid := r.PathValue("question")
	s.mu.Lock()
	defer s.mu.Unlock()
	t := s.theoryByID(r.PathValue("id"))
	switch {
	case t == nil:
		api.NotFound(w)
		return
	case !slices.ContainsFunc(t.questions, func(q theory.Shown) bool { return q.ID == qid }):
		api.InvalidRequest(w)
		return
	case t.finishedAt != nil || s.now().After(t.deadline.Add(theory.Grace)):
		api.WriteError(w, http.StatusConflict, "test_over", nil)
		return
	}
	if in.Choice == nil {
		delete(t.answers, qid)
	} else {
		t.answers[qid] = *in.Choice
	}
	t.flags = slices.DeleteFunc(t.flags, func(f string) bool { return f == qid })
	if in.Flagged {
		t.flags = append(t.flags, qid)
	}
	api.NoContent(w)
}

// FinishTheory marks the test; before the deadline every question must be answered.
func (s *Server) FinishTheory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	t := s.theoryByID(r.PathValue("id"))
	if t == nil {
		api.NotFound(w)
		return
	}
	if t.finishedAt == nil {
		now := s.now()
		if len(t.answers) < len(t.questions) && now.Before(t.deadline) {
			api.WriteError(w, http.StatusConflict, errStubUnanswered.Error(), nil)
			return
		}
		t.finishedAt = &now
		t.score, t.topics = theory.Mark(t.questions, t.answers)
		s.theoryLast, s.theoryCurrent = t, nil
		s.theoryDone = append([]*stubTheory{t}, s.theoryDone...)
	}
	api.WriteJSON(w, http.StatusOK, t.result())
}

// StudyTheory returns every question in a topic from the embedded bank, with answers, in a random order.
func (s *Server) StudyTheory(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	topic := r.PathValue("topic")
	out := api.TheoryStudy{Topic: topic, Questions: []theory.Shown{}}
	for _, t := range theory.Topics() {
		if t.ID == topic {
			out.Title = t.Title
		}
	}
	if out.Title == "" {
		api.NotFound(w)
		return
	}
	bank, err := theory.Bank()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	seed := "ts_stub" + strconv.FormatUint(rand.Uint64(), 36)
	for _, q := range bank {
		if q.Topic == topic {
			out.Questions = append(out.Questions, theory.Present(seed, q))
		}
	}
	rand.Shuffle(len(out.Questions), func(i, j int) { out.Questions[i], out.Questions[j] = out.Questions[j], out.Questions[i] })
	api.WriteJSON(w, http.StatusOK, out)
}
