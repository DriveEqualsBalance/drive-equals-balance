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
	"entgo.io/ent/dialect/sql/sqljson"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/predicate"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/quizattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/quizquestion"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
)

// SeedQuiz upserts the quiz bank (internal/quiz/bank) into quiz_questions and deletes questions
// that are no longer in it, in one transaction.
func (s *Server) SeedQuiz(ctx context.Context) (int, error) {
	bank, err := quiz.Bank()
	if err != nil {
		return 0, err
	}
	now := s.now()
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		ids := make([]string, 0, len(bank))
		for _, chunk := range slices.Collect(slices.Chunk(bank, 200)) {
			creates := make([]*ent.QuizQuestionCreate, 0, len(chunk))
			for _, q := range chunk {
				ids = append(ids, q.ID)
				creates = append(creates, tx.QuizQuestion.Create().
					SetID(q.ID).SetAreas(q.Areas).SetPrompt(q.Prompt).SetOptions(q.Options).
					SetExplain(q.Explain).SetSource(q.Source).SetUpdatedAt(now))
			}
			if err := tx.QuizQuestion.CreateBulk(creates...).OnConflictColumns(quizquestion.FieldID).UpdateNewValues().Exec(ctx); err != nil {
				return err
			}
		}
		_, err := tx.QuizQuestion.Delete().Where(quizquestion.IDNotIn(ids...)).Exec(ctx)
		return err
	})
	if err != nil {
		return 0, fmt.Errorf("seed quiz: %w", err)
	}
	return len(bank), nil
}

func toQuestion(q *ent.QuizQuestion) quiz.Question {
	return quiz.Question{ID: q.ID, Areas: q.Areas, Prompt: q.Prompt, Options: q.Options, Explain: q.Explain, Source: q.Source}
}

// StartQuiz is POST /api/quiz/attempts: {"scope": "<area id>"} or {"scope": "final", "areas": [...]}.
// "set": "cbt" asks only the CBT course's questions.
// It draws the questions, replaces the member's unfinished attempt at that scope and answers 201 with
// the questions, options shuffled for this attempt and no answers.
func (s *Server) StartQuiz(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct {
		Scope string   `json:"scope"`
		Areas []string `json:"areas"`
		Set   string   `json:"set"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	areas, n, ok := quiz.Scope(in.Scope, in.Areas)
	if !ok || !quiz.IsSet(in.Set) {
		api.InvalidRequest(w)
		return
	}
	ctx := r.Context()
	preds := make([]predicate.QuizQuestion, 0, len(areas))
	for _, a := range areas {
		preds = append(preds, predicate.QuizQuestion(func(sel *sql.Selector) {
			sel.Where(sqljson.ValueContains(quizquestion.FieldAreas, a))
		}))
	}
	rows, err := s.ent.QuizQuestion.Query().Where(quizquestion.Or(preds...)).All(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	bank := make([]quiz.Question, len(rows))
	for i, row := range rows {
		bank[i] = toQuestion(row)
	}
	drawn := quiz.Draw(quiz.Pool(bank, in.Set), areas, n, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())))
	if len(drawn) < n {
		api.WriteError(w, http.StatusServiceUnavailable, "quiz_unavailable", nil)
		return
	}
	id := newID("qa")
	qids := make([]string, len(drawn))
	out := api.QuizAttempt{ID: id, Scope: in.Scope, PassMark: quiz.PassMark(n), Questions: make([]api.QuizQuestion, len(drawn))}
	for i, q := range drawn {
		qids[i] = q.ID
		out.Questions[i] = api.QuizQuestion{ID: q.ID, Prompt: q.Prompt, Options: quiz.Present(id, q)}
	}
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		// Finished attempts are kept as the member's history (GET /api/quiz/attempts); an
		// unfinished one at this scope is replaced.
		if _, err := tx.QuizAttempt.Delete().Where(quizattempt.UserID(p.UserID), quizattempt.Scope(in.Scope), quizattempt.FinishedAtIsNil()).Exec(ctx); err != nil {
			return err
		}
		return tx.QuizAttempt.Create().SetID(id).SetUserID(p.UserID).SetScope(in.Scope).
			SetQuestions(qids).SetAnswers(map[string]int{}).SetCreatedAt(s.now()).Exec(ctx)
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusCreated, out)
}

var (
	errAnswered    = errors.New("already answered")
	errQuizChanged = errors.New("question no longer in the bank")
)

// AnswerQuiz is POST /api/quiz/attempts/{id}/answers: {"question": id, "choice": 0-3}, the choice
// as shown in this attempt. Each question can be answered once.
func (s *Server) AnswerQuiz(w http.ResponseWriter, r *http.Request) {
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
	if in.Choice == nil || *in.Choice < 0 || *in.Choice >= quiz.Options {
		api.InvalidRequest(w)
		return
	}
	ctx := r.Context()
	var out api.QuizResult
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		a, err := tx.QuizAttempt.Query().
			Where(quizattempt.ID(r.PathValue("id")), quizattempt.UserID(p.UserID)).
			ForUpdate().Only(ctx)
		if err != nil {
			return err
		}
		if !slices.Contains(a.Questions, in.Question) {
			return errBadQuestion
		}
		if _, done := a.Answers[in.Question]; done {
			return errAnswered
		}
		row, err := tx.QuizQuestion.Get(ctx, in.Question)
		if ent.IsNotFound(err) {
			return errQuizChanged
		}
		if err != nil {
			return err
		}
		q := toQuestion(row)
		right := quiz.Shown(a.ID, q.ID)
		answers := maps.Clone(a.Answers)
		if answers == nil {
			answers = map[string]int{}
		}
		answers[in.Question] = *in.Choice
		score := a.Score
		if *in.Choice == right {
			score++
		}
		upd := tx.QuizAttempt.UpdateOne(a).SetAnswers(answers).SetScore(score)
		finished := len(answers) == len(a.Questions)
		if finished {
			upd.SetFinishedAt(s.now())
		}
		if err := upd.Exec(ctx); err != nil {
			return err
		}
		out = api.QuizResult{
			Correct: *in.Choice == right, Answer: right, Explain: q.Explain, Source: q.Source,
			Score: score, Answered: len(answers), Total: len(a.Questions),
			Finished: finished, Passed: finished && score >= quiz.PassMark(len(a.Questions)),
		}
		return nil
	})
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case errors.Is(err, errBadQuestion):
		api.InvalidRequest(w)
	case errors.Is(err, errAnswered):
		api.WriteError(w, http.StatusConflict, "already_answered", nil)
	case errors.Is(err, errQuizChanged):
		api.WriteError(w, http.StatusGone, "quiz_changed", nil)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, out)
	}
}

var errBadQuestion = errors.New("question not in this attempt")
