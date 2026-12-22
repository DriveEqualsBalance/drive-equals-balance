package server

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"math/rand/v2"
	"net/http"
	"slices"

	"entgo.io/ent/dialect/sql"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryquestion"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
)

// SeedTheory upserts the theory test bank (internal/theory/bank) into theory_questions and deletes
// questions that are no longer in it, in one transaction.
func (s *Server) SeedTheory(ctx context.Context) (int, error) {
	bank, err := theory.Bank()
	if err != nil {
		return 0, err
	}
	now := s.now()
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		ids := make([]string, 0, len(bank))
		for _, chunk := range slices.Collect(slices.Chunk(bank, 200)) {
			creates := make([]*ent.TheoryQuestionCreate, 0, len(chunk))
			for _, q := range chunk {
				ids = append(ids, q.ID)
				creates = append(creates, tx.TheoryQuestion.Create().
					SetID(q.ID).SetTopic(q.Topic).SetPrompt(q.Prompt).SetOptions(q.Options).
					SetExplain(q.Explain).SetSource(q.Source).SetSign(q.Sign).SetAlt(q.Alt).SetUpdatedAt(now))
			}
			if err := tx.TheoryQuestion.CreateBulk(creates...).OnConflictColumns(theoryquestion.FieldID).UpdateNewValues().Exec(ctx); err != nil {
				return err
			}
		}
		_, err := tx.TheoryQuestion.Delete().Where(theoryquestion.IDNotIn(ids...)).Exec(ctx)
		return err
	})
	if err != nil {
		return 0, fmt.Errorf("seed theory: %w", err)
	}
	return len(bank), nil
}

func toTheoryQuestion(q *ent.TheoryQuestion) theory.Question {
	return theory.Question{ID: q.ID, Topic: q.Topic, Prompt: q.Prompt, Options: q.Options,
		Explain: q.Explain, Source: q.Source, Sign: q.Sign, Alt: q.Alt}
}

var (
	errTestOver   = errors.New("test over")
	errUnanswered = errors.New("questions unanswered")
)

func theoryQuestions(shown []theory.Shown) []api.TheoryQuestion {
	out := make([]api.TheoryQuestion, len(shown))
	for i, q := range shown {
		out[i] = api.TheoryQuestion{ID: q.ID, Topic: q.Topic, Prompt: q.Prompt, Options: q.Options, Sign: q.Sign, Alt: q.Alt}
	}
	return out
}

func (s *Server) theoryAttempt(a *ent.TheoryAttempt) api.TheoryAttempt {
	answers, flags := a.Answers, a.Flags
	if answers == nil {
		answers = map[string]int{}
	}
	if flags == nil {
		flags = []string{}
	}
	return api.TheoryAttempt{ID: a.ID, StartedAt: a.StartedAt, Deadline: a.Deadline, Now: s.now(),
		PassMark: theory.PassMark, Questions: theoryQuestions(a.Questions), Answers: answers, Flags: flags}
}

func theoryResult(a *ent.TheoryAttempt) api.TheoryResult {
	out := api.TheoryResult{ID: a.ID, Score: a.Score, Total: len(a.Questions), PassMark: theory.PassMark,
		Passed: a.Score >= theory.PassMark, Topics: a.TopicScores, Questions: make([]api.TheoryReview, len(a.Questions))}
	if a.FinishedAt != nil {
		out.FinishedAt = *a.FinishedAt
		out.TimedOut = !a.FinishedAt.Before(a.Deadline)
	}
	if out.Topics == nil {
		out.Topics = []theory.TopicScore{}
	}
	for i, q := range a.Questions {
		r := api.TheoryReview{Shown: q}
		if c, ok := a.Answers[q.ID]; ok {
			r.Choice = &c
		}
		out.Questions[i] = r
	}
	return out
}

// StartTheory is POST /api/theory/attempts: draws a 50-question test, avoiding the questions of
// the member's last finished test where it can, replaces any unfinished test and answers 201 with
// the questions (options shuffled for this attempt, no answers) and the deadline.
func (s *Server) StartTheory(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct{}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	ctx := r.Context()
	rows, err := s.ent.TheoryQuestion.Query().All(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	pool := map[string][]theory.Question{}
	for _, row := range rows {
		pool[row.Topic] = append(pool[row.Topic], toTheoryQuestion(row))
	}
	avoid := map[string]bool{}
	last, err := s.ent.TheoryAttempt.Query().
		Where(theoryattempt.UserID(p.UserID), theoryattempt.FinishedAtNotNil()).
		Order(theoryattempt.ByFinishedAt(sql.OrderDesc())).First(ctx)
	switch {
	case err == nil:
		for _, q := range last.Questions {
			avoid[q.ID] = true
		}
	case !ent.IsNotFound(err):
		s.fail(w, r, err)
		return
	}
	drawn := theory.Draw(pool, avoid, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())))
	if len(drawn) < theory.Size {
		api.WriteError(w, http.StatusServiceUnavailable, "theory_unavailable", nil)
		return
	}
	id := newID("ta")
	shown := make([]theory.Shown, len(drawn))
	for i, q := range drawn {
		shown[i] = theory.Present(id, q)
	}
	now := s.now()
	var created *ent.TheoryAttempt
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		if _, err := tx.TheoryAttempt.Delete().Where(theoryattempt.UserID(p.UserID), theoryattempt.FinishedAtIsNil()).Exec(ctx); err != nil {
			return err
		}
		created, err = tx.TheoryAttempt.Create().SetID(id).SetUserID(p.UserID).SetQuestions(shown).
			SetAnswers(map[string]int{}).SetFlags([]string{}).SetStartedAt(now).SetDeadline(now.Add(theory.Duration)).Save(ctx)
		return err
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusCreated, s.theoryAttempt(created))
}

// CurrentTheory is GET /api/theory/attempts/current: the member's unfinished test with its saved
// answers and flags (even past its deadline, so the page can finish it), or 404.
func (s *Server) CurrentTheory(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	a, err := s.ent.TheoryAttempt.Query().Where(theoryattempt.UserID(p.UserID), theoryattempt.FinishedAtIsNil()).First(r.Context())
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, s.theoryAttempt(a))
	}
}

// SaveTheoryAnswer is PUT /api/theory/attempts/{id}/answers/{question}: {"choice": 0-3 or null,
// "flagged": bool}. Saved until the deadline plus theory.Grace; 409 test_over after that or once
// the test is finished.
func (s *Server) SaveTheoryAnswer(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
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
	ctx := r.Context()
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		a, err := tx.TheoryAttempt.Query().
			Where(theoryattempt.ID(r.PathValue("id")), theoryattempt.UserID(p.UserID)).ForUpdate().Only(ctx)
		if err != nil {
			return err
		}
		if !slices.ContainsFunc(a.Questions, func(q theory.Shown) bool { return q.ID == qid }) {
			return errBadQuestion
		}
		if a.FinishedAt != nil || s.now().After(a.Deadline.Add(theory.Grace)) {
			return errTestOver
		}
		answers := maps.Clone(a.Answers)
		if answers == nil {
			answers = map[string]int{}
		}
		if in.Choice == nil {
			delete(answers, qid)
		} else {
			answers[qid] = *in.Choice
		}
		flags := slices.DeleteFunc(slices.Clone(a.Flags), func(f string) bool { return f == qid })
		if in.Flagged {
			flags = append(flags, qid)
		}
		if flags == nil {
			flags = []string{}
		}
		return tx.TheoryAttempt.UpdateOne(a).SetAnswers(answers).SetFlags(flags).Exec(ctx)
	})
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case errors.Is(err, errBadQuestion):
		api.InvalidRequest(w)
	case errors.Is(err, errTestOver):
		api.WriteError(w, http.StatusConflict, "test_over", nil)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.NoContent(w)
	}
}

// FinishTheory is POST /api/theory/attempts/{id}/finish: marks the test and answers with the
// result. Before the deadline every question must be answered (409 unanswered); after it, the
// answers saved count and the rest are wrong. Finishing a finished test returns its result.
func (s *Server) FinishTheory(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	var out api.TheoryResult
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		a, err := tx.TheoryAttempt.Query().
			Where(theoryattempt.ID(r.PathValue("id")), theoryattempt.UserID(p.UserID)).ForUpdate().Only(ctx)
		if err != nil {
			return err
		}
		if a.FinishedAt == nil {
			now := s.now()
			if len(a.Answers) < len(a.Questions) && now.Before(a.Deadline) {
				return errUnanswered
			}
			score, topics := theory.Mark(a.Questions, a.Answers)
			a, err = tx.TheoryAttempt.UpdateOne(a).SetFinishedAt(now).SetScore(score).SetTopicScores(topics).Save(ctx)
			if err != nil {
				return err
			}
		}
		out = theoryResult(a)
		return nil
	})
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case errors.Is(err, errUnanswered):
		api.WriteError(w, http.StatusConflict, "unanswered", nil)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, out)
	}
}

// LatestTheory is GET /api/theory/attempts/latest: the member's most recently finished test, or 404.
func (s *Server) LatestTheory(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	a, err := s.ent.TheoryAttempt.Query().
		Where(theoryattempt.UserID(p.UserID), theoryattempt.FinishedAtNotNil()).
		Order(theoryattempt.ByFinishedAt(sql.OrderDesc())).First(r.Context())
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, theoryResult(a))
	}
}

// StudyTheory is GET /api/theory/topics/{topic}: every question in one topic with its answer, in a
// fresh random order (questions and options) each time. 404 for a topic that doesn't exist, 503
// theory_unavailable before the bank is seeded.
func (s *Server) StudyTheory(w http.ResponseWriter, r *http.Request) {
	if _, ok := api.MustUser(w, r); !ok {
		return
	}
	topic := r.PathValue("topic")
	title := ""
	for _, t := range theory.Topics() {
		if t.ID == topic {
			title = t.Title
		}
	}
	if title == "" {
		api.NotFound(w)
		return
	}
	rows, err := s.ent.TheoryQuestion.Query().Where(theoryquestion.Topic(topic)).All(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if len(rows) == 0 { // the bank isn't seeded (seed-theory), as StartTheory says too
		api.WriteError(w, http.StatusServiceUnavailable, "theory_unavailable", nil)
		return
	}
	seed := newID("ts") // a new option order each visit
	out := api.TheoryStudy{Topic: topic, Title: title, Questions: make([]theory.Shown, 0, len(rows))}
	for _, row := range rows {
		out.Questions = append(out.Questions, theory.Present(seed, toTheoryQuestion(row)))
	}
	rand.Shuffle(len(out.Questions), func(i, j int) { out.Questions[i], out.Questions[j] = out.Questions[j], out.Questions[i] })
	api.WriteJSON(w, http.StatusOK, out)
}
