package stub

import (
	"math/rand/v2"
	"net/http"
	"strconv"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/cbt"
)

// stubCbt is the demo member's CBT rounds and explored objectives, in memory, with the real
// server's rules (internal/cbt).
type stubCbt struct {
	ids      []string
	rounds   []cbt.Round
	explored map[string]bool
}

func (s *Server) CbtProgress(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	api.WriteJSON(w, http.StatusOK, api.NewCbtProgress(cbt.History(s.cbt.rounds), s.cbt.explored, s.now()))
}

func (s *Server) ExploreCbt(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	id := r.PathValue("objective")
	if !cbt.IsObjective(id) {
		api.NotFound(w)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cbt.explored == nil {
		s.cbt.explored = map[string]bool{}
	}
	s.cbt.explored[id] = true
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) StartCbtRound(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		Section string `json:"section"`
		Kind    string `json:"kind"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Section != cbt.Current().Section || (in.Kind != cbt.Practice && in.Kind != cbt.Baseline) {
		api.InvalidRequest(w)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	answers := cbt.History(s.cbt.rounds)
	rng := rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	round := cbt.Round{Kind: in.Kind, Answers: map[string]cbt.Given{}}
	for _, q := range cbt.Draw(in.Kind, cbt.Progress(answers, s.cbt.explored, s.now()), answers, rng) {
		round.Questions = append(round.Questions, cbt.Present(q, rng))
	}
	s.attemptSeq++
	id := "cr_stub" + strconv.Itoa(s.attemptSeq)
	s.cbt.ids, s.cbt.rounds = append(s.cbt.ids, id), append(s.cbt.rounds, round)
	api.WriteJSON(w, http.StatusCreated, api.NewCbtRound(id, in.Kind, round.Questions))
}

func (s *Server) AnswerCbt(w http.ResponseWriter, r *http.Request) {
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
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, id := range s.cbt.ids {
		if id != r.PathValue("id") {
			continue
		}
		round := s.cbt.rounds[i]
		q, given, err := round.Mark(in.Question, in.Choice, s.now())
		switch err {
		case nil:
			round.Answers[q.ID] = given
			st := cbt.Progress(cbt.History(s.cbt.rounds), s.cbt.explored, s.now())
			api.WriteJSON(w, http.StatusOK, api.NewCbtResult(round, q, given, st[q.Objective]))
		case cbt.ErrAnswered:
			api.WriteError(w, http.StatusConflict, "already_answered", nil)
		default:
			api.InvalidRequest(w)
		}
		return
	}
	api.NotFound(w)
}
