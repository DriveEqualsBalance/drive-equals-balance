package server

import (
	"context"
	"errors"
	"maps"
	"math/rand/v2"
	"net/http"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/cbtexplored"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/cbtround"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/cbt"
)

func toRound(r *ent.CbtRound) cbt.Round {
	return cbt.Round{Kind: r.Kind, Questions: r.Questions, Answers: r.Answers}
}

// cbtHistory is every answer a member has given in the CBT framework (oldest first), and the
// objectives they've explored. It reads no other framework's records.
func cbtHistory(ctx context.Context, rounds *ent.CbtRoundClient, explored *ent.CbtExploredClient, userID string) ([]cbt.Answer, map[string]bool, error) {
	rows, err := rounds.Query().Where(cbtround.UserID(userID), cbtround.Framework(cbt.Framework)).
		Order(cbtround.ByStartedAt()).All(ctx)
	if err != nil {
		return nil, nil, err
	}
	all := make([]cbt.Round, len(rows))
	for i, r := range rows {
		all[i] = toRound(r)
	}
	ids, err := explored.Query().Where(cbtexplored.UserID(userID)).Select(cbtexplored.FieldObjective).Strings(ctx)
	if err != nil {
		return nil, nil, err
	}
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		seen[id] = true
	}
	return cbt.History(all), seen, nil
}

// CbtProgress is GET /api/cbt/progress: what the member's answers say about each CBT objective.
func (s *Server) CbtProgress(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	answers, explored, err := cbtHistory(r.Context(), s.ent.CbtRound, s.ent.CbtExplored, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, api.NewCbtProgress(answers, explored, s.now()))
}

// ExploreCbt is PUT /api/cbt/explored/{objective}: the member opened its explanation. Repeatable.
func (s *Server) ExploreCbt(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("objective")
	if !cbt.IsObjective(id) {
		api.NotFound(w)
		return
	}
	err := s.ent.CbtExplored.Create().SetUserID(p.UserID).SetObjective(id).SetExploredAt(s.now()).
		OnConflictColumns(cbtexplored.FieldUserID, cbtexplored.FieldObjective).Ignore().Exec(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// StartCbtRound is POST /api/cbt/rounds {"section": "B1", "kind": "practice" | "baseline"}: five
// questions chosen for this member, without answers. It replaces a round they never answered;
// any round with an answer is kept.
func (s *Server) StartCbtRound(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct {
		Section string `json:"section"`
		Kind    string `json:"kind"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	cur := cbt.Current()
	if in.Section != cur.Section || (in.Kind != cbt.Practice && in.Kind != cbt.Baseline) {
		api.InvalidRequest(w)
		return
	}
	ctx, now := r.Context(), s.now()
	id := newID("cr")
	var shown []cbt.Shown
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		answers, explored, err := cbtHistory(ctx, tx.CbtRound, tx.CbtExplored, p.UserID)
		if err != nil {
			return err
		}
		rng := rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
		for _, q := range cbt.Draw(in.Kind, cbt.Progress(answers, explored, now), answers, rng) {
			shown = append(shown, cbt.Present(q, rng))
		}
		// Locked, so an answer being saved in another tab is seen and its round kept.
		open, err := tx.CbtRound.Query().Where(cbtround.UserID(p.UserID), cbtround.FinishedAtIsNil()).ForUpdate().All(ctx)
		if err != nil {
			return err
		}
		for _, o := range open {
			if len(o.Answers) > 0 {
				continue
			}
			if err := tx.CbtRound.DeleteOne(o).Exec(ctx); err != nil {
				return err
			}
		}
		return tx.CbtRound.Create().SetID(id).SetUserID(p.UserID).SetFramework(cbt.Framework).SetCurriculumVersion(cur.Version).
			SetSection(in.Section).SetKind(in.Kind).SetQuestions(shown).SetAnswers(map[string]cbt.Given{}).SetStartedAt(now).Exec(ctx)
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusCreated, api.NewCbtRound(id, in.Kind, shown))
}

// AnswerCbt is POST /api/cbt/rounds/{id}/answers {"question", "choice": index as shown, or null for
// "I'm not sure yet"}: marks and saves one answer. Each question is answered once.
func (s *Server) AnswerCbt(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct {
		Question string `json:"question"`
		Choice   *int   `json:"choice"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	ctx, now := r.Context(), s.now()
	var out api.CbtResult
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		row, err := tx.CbtRound.Query().Where(cbtround.ID(r.PathValue("id")), cbtround.UserID(p.UserID)).ForUpdate().Only(ctx)
		if err != nil {
			return err
		}
		round := toRound(row)
		q, given, err := round.Mark(in.Question, in.Choice, now)
		if err != nil {
			return err
		}
		round.Answers = maps.Clone(round.Answers)
		if round.Answers == nil {
			round.Answers = map[string]cbt.Given{}
		}
		round.Answers[q.ID] = given
		upd := tx.CbtRound.UpdateOne(row).SetAnswers(round.Answers)
		if len(round.Answers) == len(round.Questions) {
			upd.SetFinishedAt(now)
		}
		if err := upd.Exec(ctx); err != nil {
			return err
		}
		answers, explored, err := cbtHistory(ctx, tx.CbtRound, tx.CbtExplored, p.UserID)
		if err != nil {
			return err
		}
		out = api.NewCbtResult(round, q, given, cbt.Progress(answers, explored, now)[q.Objective])
		return nil
	})
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case errors.Is(err, cbt.ErrBadAnswer):
		api.InvalidRequest(w)
	case errors.Is(err, cbt.ErrAnswered):
		api.WriteError(w, http.StatusConflict, "already_answered", nil)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, out)
	}
}
